export const CANONICAL_SITE_ORIGIN = 'https://bakery-ecommerce-topaz.vercel.app'

export const PUBLIC_SITEMAP_PATHS = [
  '/',
  '/products',
  '/about',
  '/contact',
  '/custom-cake',
  '/track',
] as const

export function createPublicSitemapEntries() {
  return PUBLIC_SITEMAP_PATHS.map((path) => ({
    url: new URL(path, CANONICAL_SITE_ORIGIN).toString(),
  }))
}
