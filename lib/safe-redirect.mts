/** Return a normalized same-origin path, rejecting absolute and protocol-relative URLs. */
export function safeRedirectTarget(value: string | null): string | null {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return null
  try {
    const target = new URL(value, 'https://bluebell.local')
    if (target.origin !== 'https://bluebell.local') return null
    return `${target.pathname}${target.search}${target.hash}`
  } catch {
    return null
  }
}
