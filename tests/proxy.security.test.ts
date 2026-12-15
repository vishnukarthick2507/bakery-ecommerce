import { afterEach, beforeEach, describe, expect, it, vi } from '../backend/node_modules/vitest'
import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server'
import { NextRequest } from 'next/server'
import { config, proxy } from '../proxy.js'

describe('admin route proxy session verification', () => {
  const originalJwtSecret = process.env.JWT_SECRET
  const originalBackendUrl = process.env.BACKEND_INTERNAL_URL
  const originalPublicApiUrl = process.env.NEXT_PUBLIC_API_URL

  beforeEach(() => {
    delete process.env.JWT_SECRET
    delete process.env.BACKEND_INTERNAL_URL
    delete process.env.NEXT_PUBLIC_API_URL
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    if (originalJwtSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = originalJwtSecret
    if (originalBackendUrl === undefined) delete process.env.BACKEND_INTERNAL_URL
    else process.env.BACKEND_INTERNAL_URL = originalBackendUrl
    if (originalPublicApiUrl === undefined) delete process.env.NEXT_PUBLIC_API_URL
    else process.env.NEXT_PUBLIC_API_URL = originalPublicApiUrl
  })

  it('fails closed on an admin prefetch when backend verification is unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('backend unavailable')))
    const request = new NextRequest('http://localhost/admin/orders', {
      headers: {
        cookie: 'admin-token=opaque-session',
        'Next-Router-Prefetch': '1',
      },
    })

    const response = await proxy(request)

    expect(response?.status).toBe(307)
    expect(response?.headers.get('location')).toBe('http://localhost/admin/login')
  })

  it('keeps the public admin login accessible without backend verification', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    const response = await proxy(new NextRequest('http://localhost/admin/login'))

    expect(response?.headers.get('x-middleware-next')).toBe('1')
    expect(fetchMock).toHaveBeenCalledTimes(0)
  })

  it('redirects protected admin routes when the session cookie is missing', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    const response = await proxy(new NextRequest('http://localhost/admin'))

    expect(response?.status).toBe(307)
    expect(response?.headers.get('location')).toBe('http://localhost/admin/login')
    expect(fetchMock).toHaveBeenCalledTimes(0)
  })

  it('allows a session only after backend verification succeeds', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 200 })))
    const request = new NextRequest('http://localhost/admin/orders', {
      headers: { cookie: 'admin-token=opaque-session' },
    })

    const response = await proxy(request)

    expect(response?.headers.get('x-middleware-next')).toBe('1')
  })

  it('matches admin pages only and leaves customer and API routes outside the proxy', () => {
    // Next 16.4.5 retains the helper's middleware-era name in this build.
    expect(unstable_doesMiddlewareMatch({ config, url: '/admin' })).toBe(true)
    expect(unstable_doesMiddlewareMatch({ config, url: '/admin/orders' })).toBe(true)
    expect(unstable_doesMiddlewareMatch({ config, url: '/admin/login' })).toBe(true)
    expect(unstable_doesMiddlewareMatch({ config, url: '/account/orders' })).toBe(false)
    expect(unstable_doesMiddlewareMatch({ config, url: '/api/auth/me' })).toBe(false)
  })
})
