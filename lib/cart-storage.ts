import type { CartItem } from '@/lib/types'

export const CART_GUEST_KEY = 'sv-sweets-cart-v1'
export const CART_USER_KEY_PREFIX = 'sv-sweets-cart-v1:user:'
export const CART_MAX_QTY = 20
export const CART_PENDING_MERGE_KEY = 'sv-sweets-cart-v1:pending-guest-merge'

const MONGO_OBJECT_ID = /^[a-f0-9]{24}$/i

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

export function sanitizeStoredCartItem(value: unknown): CartItem | null {
  if (!isRecord(value)) return null

  const { productId, variantId, quantity, note } = value
  if (typeof productId !== 'string' || productId.length === 0) return null
  if (typeof variantId !== 'string' || variantId.length === 0) return null
  if (typeof quantity !== 'number' || !Number.isInteger(quantity)) return null
  if (quantity < 1 || quantity > CART_MAX_QTY) return null

  const item: CartItem = { productId, variantId, quantity }
  if (typeof note === 'string' && note.length > 0) {
    item.note = note
  }
  return item
}

export function parseStoredCart(raw: string | null): CartItem[] {
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .map(sanitizeStoredCartItem)
      .filter((item): item is CartItem => item !== null)
  } catch {
    return []
  }
}

export function readStoredCart(key: string): CartItem[] {
  if (typeof window === 'undefined') return []
  try {
    return parseStoredCart(window.localStorage.getItem(key))
  } catch {
    return []
  }
}

export function writeStoredCart(key: string, items: CartItem[]): void {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(key, JSON.stringify(items))
}

export function cartStorageKeyForUser(userId: string | null | undefined): string {
  if (typeof userId === 'string' && MONGO_OBJECT_ID.test(userId)) {
    return `${CART_USER_KEY_PREFIX}${userId.toLowerCase()}`
  }
  return CART_GUEST_KEY
}

export function mergeCartItems(existing: CartItem[], incoming: CartItem[]): CartItem[] {
  const merged: CartItem[] = []
  const add = (item: CartItem) => {
    const index = merged.findIndex(
      (candidate) =>
        candidate.productId === item.productId && candidate.variantId === item.variantId,
    )
    if (index === -1) {
      merged.push({ ...item })
      return
    }
    const current = merged[index]!
    merged[index] = {
      ...current,
      quantity: Math.min(CART_MAX_QTY, current.quantity + item.quantity),
      note: current.note || item.note,
    }
  }
  for (const item of existing) add(item)
  for (const item of incoming) add(item)
  return merged
}

export function cartItemsEqual(a: CartItem[], b: CartItem[]): boolean {
  if (a === b) return true
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i]
    const y = b[i]
    if (!x || !y) return false
    if (x.productId !== y.productId) return false
    if (x.variantId !== y.variantId) return false
    if (x.quantity !== y.quantity) return false
    if ((x.note ?? '') !== (y.note ?? '')) return false
  }
  return true
}

export function isCatalogRenderableItem(
  item: CartItem,
  products: Array<{ id: string; variants: Array<{ id: string }> }>,
): boolean {
  if (!MONGO_OBJECT_ID.test(item.productId)) return false
  const product = products.find((candidate) => candidate.id === item.productId)
  if (!product) return false
  return product.variants.some((variant) => variant.id === item.variantId)
}

export function markPendingGuestCartMerge(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(CART_PENDING_MERGE_KEY, '1')
  } catch {
    // ignore
  }
}

export function clearPendingGuestCartMerge(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(CART_PENDING_MERGE_KEY)
  } catch {
    // ignore
  }
}

export function hasPendingGuestCartMerge(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(CART_PENDING_MERGE_KEY) === '1'
  } catch {
    return false
  }
}

export function emitCartAuthChanged(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event('cart-auth-changed'))
}

