import type { MetadataRoute } from 'next'
import { createPublicSitemapEntries } from '../backend/src/sitemapData'

export default function sitemap(): MetadataRoute.Sitemap {
  return createPublicSitemapEntries()
}
