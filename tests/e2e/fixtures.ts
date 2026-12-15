import { expect, test as base, type APIRequestContext, type APIResponse, type BrowserContext } from '@playwright/test'

const FRONTEND_ORIGINS = new Set(['http://127.0.0.1:3000', 'http://localhost:3000'])
const FRONTEND_ORIGIN = 'http://127.0.0.1:3000'
const SAFE_SETTINGS = {
  settings: {
    onlineOrdersEnabled: true,
    deliveryEnabled: true,
    pickupEnabled: true,
    closedMessage: '',
    reopenAt: null,
    codMaxAmount: null,
  },
}

type MockResponse = { status: number; body: unknown }

function apiResponse(method: string, pathname: string): MockResponse {
  if (method === 'GET' && pathname === '/api/products') return { status: 200, body: [] }
  if (method === 'GET' && pathname === '/api/settings') return { status: 200, body: SAFE_SETTINGS }
  if (method === 'GET' && pathname === '/api/auth/me') return { status: 401, body: { message: 'Unauthorized' } }
  if (method === 'POST' && pathname === '/api/auth/otp/send') {
    return { status: 503, body: { message: 'Email delivery is disabled in isolated E2E tests.' } }
  }
  if (method === 'POST' && pathname === '/api/auth/google') {
    return { status: 503, body: { message: 'Google sign-in is disabled in isolated E2E tests.' } }
  }
  if (method === 'POST' && pathname === '/api/customer/uploads/signature') {
    return { status: 401, body: { message: 'Authentication required.' } }
  }
  if (method === 'POST' && pathname === '/api/custom-cake-requests') {
    return {
      status: 201,
      body: { request: { referenceNumber: 'CC-ISOLATED-0001', status: 'PENDING' } },
    }
  }
  return { status: 404, body: { message: 'No isolated E2E mock is configured for this API route.' } }
}

function knownStaticProviderMock(url: URL) {
  if (url.origin === 'https://accounts.google.com' && url.pathname === '/gsi/client') {
    return { contentType: 'application/javascript; charset=utf-8', body: '/* Google Identity is disabled in isolated E2E tests. */' }
  }
  if (url.origin === 'https://www.google.com' && url.pathname === '/maps') {
    return { contentType: 'text/html; charset=utf-8', body: '<!doctype html><html><body></body></html>' }
  }
  return undefined
}

const requestMethods = new Set(['fetch', 'get', 'head', 'post', 'put', 'patch', 'delete'])
const nonNetworkRequestMethods = new Set(['dispose', 'storageState'])

function assertLocalRequestTarget(target: unknown) {
  let url: URL
  try {
    if (typeof target !== 'string' && !(target instanceof URL)) throw new Error()
    url = new URL(String(target), FRONTEND_ORIGIN)
  } catch {
    throw new Error('Isolated Playwright request fixture rejected an invalid request destination.')
  }

  if (
    !FRONTEND_ORIGINS.has(url.origin) ||
    url.username ||
    url.password ||
    url.protocol !== 'http:'
  ) {
    throw new Error('Isolated Playwright request fixture permits only relative or exact frontend-origin URLs.')
  }
}

const diagnosticsByContext = new WeakMap<BrowserContext, string[]>()

export async function installBrowserNetworkIsolation(context: BrowserContext) {
  const unexpectedRequests: string[] = []
  diagnosticsByContext.set(context, unexpectedRequests)

  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    const isFrontend = FRONTEND_ORIGINS.has(url.origin)
    if (isFrontend && url.pathname.startsWith('/api/')) {
      const result = apiResponse(route.request().method(), url.pathname)
      await route.fulfill({ status: result.status, contentType: 'application/json', body: JSON.stringify(result.body) })
      return
    }
    if (isFrontend) {
      await route.continue()
      return
    }

    const providerMock = knownStaticProviderMock(url)
    if (providerMock) {
      await route.fulfill({ status: 200, ...providerMock })
      return
    }

    unexpectedRequests.push(`${url.origin}${url.pathname}`)
    await route.abort('blockedbyclient')
  })

  const FRONTEND_WS_ORIGINS = new Set(['ws://127.0.0.1:3000', 'ws://localhost:3000'])
  await context.routeWebSocket(() => true, async (webSocket) => {
    const url = new URL(webSocket.url())
    if (!FRONTEND_WS_ORIGINS.has(url.origin)) {
      unexpectedRequests.push(`WebSocket ${url.origin}${url.pathname}`)
      await webSocket.close({ code: 1008, reason: 'WebSockets are disabled in isolated E2E tests.' })
      return
    }

    // Allow only same-origin local dev WebSocket (required for Next.js dev hydration/HMR) by proxying to server.
    const server = webSocket.connectToServer()
    webSocket.onMessage((message) => {
      try {
        server.send(message)
      } catch {
        // ignore send errors during close/race
      }
    })
    server.onMessage((message) => {
      try {
        webSocket.send(message)
      } catch {
        // ignore send errors during close/race
      }
    })
    webSocket.onClose((code, reason) => {
      try {
        server.close({ code, reason })
      } catch {
        // ignore close race
      }
    })
    server.onClose((code, reason) => {
      try {
        webSocket.close({ code, reason })
      } catch {
        // ignore close race
      }
    })
  })

  return async () => {
    const requests = diagnosticsByContext.get(context) ?? []
    if (requests.length > 0) {
      throw new Error(`Isolated E2E blocked unexpected browser network request(s): ${requests.join(', ')}`)
    }
  }
}

export async function assertNoUnexpectedBrowserRequests(context: BrowserContext) {
  const requests = diagnosticsByContext.get(context) ?? []
  if (requests.length > 0) {
    throw new Error(`Isolated E2E blocked unexpected browser network request(s): ${requests.join(', ')}`)
  }
}

export { expect }
export const test = base.extend<{ isolatedBrowserNetwork: void }>({
  request: async ({ request }, use) => {
    const guardedRequest = new Proxy(request, {
      get(target: APIRequestContext, property: string | symbol) {
        const value = Reflect.get(target, property, target)
        if (typeof value !== 'function') return value
        if (typeof property === 'string' && requestMethods.has(property)) {
          return async (url: unknown, ...args: unknown[]) => {
            assertLocalRequestTarget(url)
            const providedOptions = args[0]
            const options =
              providedOptions && typeof providedOptions === 'object'
                ? { ...providedOptions, maxRedirects: 0 }
                : { maxRedirects: 0 }
            const response = (await Reflect.apply(value, target, [url, options, ...args.slice(1)])) as APIResponse
            if (response.status() >= 300 && response.status() < 400) {
              await response.dispose()
              throw new Error('Isolated Playwright request fixture rejected an HTTP redirect response.')
            }
            return response
          }
        }
        if (typeof property === 'string' && nonNetworkRequestMethods.has(property)) return value.bind(target)
        throw new Error('Isolated Playwright request fixture rejected an unsupported APIRequestContext method.')
      },
    }) as APIRequestContext
    await use(guardedRequest)
  },
  isolatedBrowserNetwork: [
    async ({ context }, use) => {
      const assertIsolated = await installBrowserNetworkIsolation(context)
      await use()
      await assertIsolated()
    },
    { auto: true },
  ],
})
