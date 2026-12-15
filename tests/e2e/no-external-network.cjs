'use strict'

const net = require('node:net')
const dgram = require('node:dgram')
const dns = require('node:dns')
const dnsPromises = require('node:dns/promises')
const { syncBuiltinESMExports } = require('node:module')

const ALLOWED_LOOPBACK_HOST = '127.0.0.1'
const ALLOWED_LOOPBACK_PORTS = new Set([3000, 5001])

function assertSafeApiDestination(value, name = 'API destination') {
  let destination
  try {
    if (typeof value !== 'string' || value.length === 0) throw new Error()
    destination = new URL(value)
  } catch {
    throw new Error(`Isolated Playwright startup rejected an invalid ${name}.`)
  }

  if (
    destination.protocol !== 'http:' ||
    destination.hostname !== ALLOWED_LOOPBACK_HOST ||
    destination.port !== '5001' ||
    destination.username ||
    destination.password ||
    destination.pathname !== '/' ||
    destination.search ||
    destination.hash
  ) {
    throw new Error(`Isolated Playwright startup rejected an unsafe ${name}.`)
  }
}

function isAllowedNetworkDestination(host, port) {
  const normalizedHost = typeof host === 'string' ? host.replace(/^\[|\]$/g, '') : ''
  return normalizedHost === ALLOWED_LOOPBACK_HOST && ALLOWED_LOOPBACK_PORTS.has(Number(port))
}

function destinationFromSocketArgs(args) {
  const first = args[0]
  if (Array.isArray(first)) return destinationFromSocketArgs(first)
  if (first && typeof first === 'object') {
    if (first.path) {
      const error = new Error('Isolated Playwright network guard blocked a named-pipe or Unix-domain socket connection.')
      error.code = 'EACCES'
      throw error
    }
    return { host: first.host || first.hostname, port: first.port }
  }

  return {
    host: typeof args[1] === 'string' ? args[1] : undefined,
    port: first,
  }
}

const originalConnect = net.Socket.prototype.connect
net.Socket.prototype.connect = function guardedConnect(...args) {
  const destination = destinationFromSocketArgs(args)
  if (!isAllowedNetworkDestination(destination.host, destination.port)) {
    const error = new Error('Isolated Playwright network guard blocked an outbound socket connection.')
    error.code = 'EACCES'
    throw error
  }
  return originalConnect.apply(this, args)
}

function blockedDnsError(operation) {
  const error = new Error(`Isolated Playwright network guard blocked DNS operation ${operation}.`)
  error.code = 'EACCES'
  return error
}

function blockCallbackDnsOperation(operation) {
  return function guardedDnsOperation(...args) {
    const callback = args[args.length - 1]
    if (typeof callback !== 'function') throw blockedDnsError(operation)
    process.nextTick(() => callback(blockedDnsError(operation)))
    return undefined
  }
}

function blockPromiseDnsOperation(operation) {
  return function guardedDnsPromiseOperation() {
    return Promise.reject(blockedDnsError(operation))
  }
}

const originalLookup = dns.lookup
dns.lookup = function guardedLookup(host, ...args) {
  if (host === ALLOWED_LOOPBACK_HOST) return originalLookup.call(this, host, ...args)
  return blockCallbackDnsOperation('lookup').call(this, host, ...args)
}

const originalPromiseLookup = dnsPromises.lookup
dnsPromises.lookup = function guardedPromiseLookup(host, ...args) {
  if (host === ALLOWED_LOOPBACK_HOST) return originalPromiseLookup.call(this, host, ...args)
  return blockPromiseDnsOperation('promises.lookup').call(this, host, ...args)
}

const safeDnsUtilities = new Set([
  'Resolver',
  'promises',
  'getDefaultResultOrder',
  'getServers',
  'setDefaultResultOrder',
  'setServers',
  'lookup',
])

function blockDnsModuleOperations(moduleExports, promiseApi, prefix) {
  for (const operation of Object.getOwnPropertyNames(moduleExports)) {
    if (safeDnsUtilities.has(operation) || typeof moduleExports[operation] !== 'function') continue
    moduleExports[operation] = promiseApi
      ? blockPromiseDnsOperation(`${prefix}.${operation}`)
      : blockCallbackDnsOperation(`${prefix}.${operation}`)
  }
}

blockDnsModuleOperations(dns, false, 'dns')
blockDnsModuleOperations(dnsPromises, true, 'dns.promises')

function blockResolverPrototypeOperations(ResolverClass, prefix) {
  if (!ResolverClass?.prototype) return
  const safeResolverUtilities = new Set(['constructor', 'getServers', 'setServers'])
  for (const operation of Object.getOwnPropertyNames(ResolverClass.prototype)) {
    if (safeResolverUtilities.has(operation) || typeof ResolverClass.prototype[operation] !== 'function') continue
    ResolverClass.prototype[operation] = function blockedResolverMethod(...args) {
      const callback = args[args.length - 1]
      if (typeof callback === 'function') {
        process.nextTick(() => callback(blockedDnsError(`${prefix}.${operation}`)))
        return undefined
      }
      return Promise.reject(blockedDnsError(`${prefix}.${operation}`))
    }
  }
}

blockResolverPrototypeOperations(dns.Resolver, 'dns.Resolver')
blockResolverPrototypeOperations(dnsPromises.Resolver, 'dns.promises.Resolver')

syncBuiltinESMExports()

function blockDatagramOperation(operation) {
  return function guardedDatagramOperation() {
    const error = new Error(`Isolated Playwright network guard blocked UDP ${operation}.`)
    error.code = 'EACCES'
    throw error
  }
}

dgram.Socket.prototype.send = blockDatagramOperation('send')
dgram.Socket.prototype.connect = blockDatagramOperation('connect')

const originalFetch = globalThis.fetch
if (typeof originalFetch !== 'function') {
  throw new Error('Isolated Playwright network guard could not install its fetch policy.')
}
globalThis.fetch = function guardedFetch(input, init) {
  let url
  try {
    url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url)
  } catch {
    return Promise.reject(new Error('Isolated Playwright network guard blocked an invalid fetch destination.'))
  }

  if (!isAllowedNetworkDestination(url.hostname, url.port || (url.protocol === 'https:' ? 443 : 80))) {
    return Promise.reject(new Error('Isolated Playwright network guard blocked an outbound fetch request.'))
  }
  return originalFetch.call(this, input, init)
}

module.exports = { assertSafeApiDestination, isAllowedNetworkDestination }
