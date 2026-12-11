import { describe, expect, it } from 'vitest'
import { createPublicSitemapEntries, CANONICAL_SITE_ORIGIN } from '../src/sitemapData.js'

describe('public sitemap data', () => {
  it('uses the approved HTTPS origin and includes verified public routes', () => {
    const entries = createPublicSitemapEntries()
    const expectedPaths = ['/', '/products', '/about', '/contact', '/custom-cake', '/track']

    expect(entries.map(({ url }) => new URL(url).pathname)).toEqual(expectedPaths)
    for (const { url } of entries) {
      expect(new URL(url).origin).toBe(CANONICAL_SITE_ORIGIN)
      expect(url).toMatch(/^https:\/\//)
    }
  })

  it('excludes private and transactional routes', () => {
    const paths = createPublicSitemapEntries().map(({ url }) => new URL(url).pathname)
    expect(paths).not.toContain('/admin')
    expect(paths).not.toContain('/account')
    expect(paths).not.toContain('/checkout')
    expect(paths).not.toContain('/cart')
    expect(paths).not.toContain('/login')
  })

  it('returns six valid absolute URLs', () => {
    const entries = createPublicSitemapEntries()
    expect(entries).toHaveLength(6)
    expect(entries.every(({ url }) => URL.canParse(url))).toBe(true)
  })
})
