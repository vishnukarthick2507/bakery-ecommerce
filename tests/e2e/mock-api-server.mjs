import http from 'node:http'

const HOST = '127.0.0.1'
const PORT = 5001

const settings = {
  settings: {
    onlineOrdersEnabled: true,
    deliveryEnabled: true,
    pickupEnabled: true,
    closedMessage: '',
    reopenAt: null,
    codMaxAmount: null,
  },
}

function sendJson(response, status, body) {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    'access-control-allow-headers': 'content-type,authorization,x-csrf-token',
  })
  response.end(JSON.stringify(body))
}

function routeApi(request, response, pathname) {
  if (request.method === 'GET' && pathname === '/api/products') {
    sendJson(response, 200, [])
    return
  }
  if (request.method === 'GET' && pathname === '/api/settings') {
    sendJson(response, 200, settings)
    return
  }
  if (request.method === 'GET' && pathname === '/api/auth/me') {
    sendJson(response, 401, { message: 'Unauthorized' })
    return
  }
  if (request.method === 'POST' && pathname === '/api/auth/otp/send') {
    sendJson(response, 503, { message: 'Email delivery is disabled in isolated E2E tests.' })
    return
  }
  if (request.method === 'POST' && pathname === '/api/auth/google') {
    sendJson(response, 503, { message: 'Google sign-in is disabled in isolated E2E tests.' })
    return
  }
  if (request.method === 'POST' && pathname === '/api/customer/uploads/signature') {
    sendJson(response, 401, { message: 'Authentication required.' })
    return
  }
  if (request.method === 'POST' && pathname === '/api/custom-cake-requests') {
    sendJson(response, 400, { message: 'Custom cake requests are mocked in isolated E2E tests.' })
    return
  }

  sendJson(response, 404, { message: 'No isolated E2E mock is configured for this API route.' })
}

const server = http.createServer((request, response) => {
  const url = new URL(request.url || '/', `http://${HOST}:${PORT}`)
  if (request.method === 'OPTIONS') {
    response.writeHead(204, {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
      'access-control-allow-headers': 'content-type,authorization,x-csrf-token',
    })
    response.end()
    return
  }
  if (request.method === 'GET' && url.pathname === '/__health') {
    sendJson(response, 200, { ok: true })
    return
  }
  if (url.pathname.startsWith('/api/')) {
    routeApi(request, response, url.pathname)
    return
  }
  sendJson(response, 404, { message: 'Not found.' })
})

server.listen(PORT, HOST)

function close() {
  server.close(() => process.exit(0))
}

process.on('SIGINT', close)
process.on('SIGTERM', close)
