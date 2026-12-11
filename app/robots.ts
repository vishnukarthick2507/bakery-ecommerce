import type { MetadataRoute } from 'next'
import { CANONICAL_SITE_ORIGIN } from '../backend/src/sitemapData'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
    },
    sitemap: `${CANONICAL_SITE_ORIGIN}/sitemap.xml`,
  }
}
