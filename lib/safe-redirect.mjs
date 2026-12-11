/** @param {string | null} value @returns {string | null} */
export function safeRedirectTarget(value) {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return null
  try {
    const target = new URL(value, 'https://bluebell.local')
    if (target.origin !== 'https://bluebell.local') return null
    return `${target.pathname}${target.search}${target.hash}`
  } catch {
    return null
  }
}