'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { toast } from 'sonner'

import { getProducts, priceCart } from '@/lib/api'
import type { CartItem, Product } from '@/lib/types'
import {
  CART_GUEST_KEY,
  CART_MAX_QTY,
  cartItemsEqual,
  cartStorageKeyForUser,
  clearPendingGuestCartMerge,
  hasPendingGuestCartMerge,
  isCatalogRenderableItem,
  mergeCartItems,
  readStoredCart,
  writeStoredCart,
} from '@/lib/cart-storage'

type CatalogStatus = 'loading' | 'loaded' | 'failed'
type CartOwner = { kind: 'guest' } | { kind: 'user'; id: string }

interface CartContextValue {
  items: CartItem[]
  hydrated: boolean
  catalogStatus: CatalogStatus
  count: number
  pricing: ReturnType<typeof priceCart>
  isOpen: boolean
  setOpen: (open: boolean) => void
  addItem: (
    item: CartItem,
    opts?: {
      silent?: boolean
      productName?: string
    },
  ) => void
  updateQuantity: (
    productId: string,
    variantId: string,
    quantity: number,
  ) => void
  removeItem: (productId: string, variantId: string) => void
  clear: () => void
}

const CartContext = createContext<CartContextValue | null>(null)

function ownerKey(owner: CartOwner): string {
  return owner.kind === 'user' ? cartStorageKeyForUser(owner.id) : CART_GUEST_KEY
}

async function readCurrentCustomerId(): Promise<string | null> {
  try {
    const response = await fetch('/api/auth/me', {
      credentials: 'include',
      cache: 'no-store',
    })
    if (!response.ok) return null
    const data = (await response.json()) as { user?: { id?: string } | null }
    const id = data?.user?.id
    return typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id) ? id : null
  } catch {
    return null
  }
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [hydrated, setHydrated] = useState(false)
  const [catalogStatus, setCatalogStatus] = useState<CatalogStatus>('loading')
  const [isOpen, setOpen] = useState(false)
  const [owner, setOwner] = useState<CartOwner>({ kind: 'guest' })
  const ownerRef = useRef<CartOwner>({ kind: 'guest' })

  useEffect(() => {
    ownerRef.current = owner
  }, [owner])

  const syncFromStorage = useCallback((nextOwner: CartOwner) => {
    const nextItems = readStoredCart(ownerKey(nextOwner))
    setOwner(nextOwner)
    setItems(nextItems)
    setHydrated(true)
  }, [])

  const syncWithSession = useCallback(async () => {
    const currentOwner = ownerRef.current
    const userId = await readCurrentCustomerId()

    if (!userId) {
      if (currentOwner.kind !== 'guest') {
        syncFromStorage({ kind: 'guest' })
      } else if (!hydrated) {
        syncFromStorage({ kind: 'guest' })
      }
      return
    }

    const nextOwner: CartOwner = { kind: 'user', id: userId }
    const guestItems = readStoredCart(CART_GUEST_KEY)
    const userItems = readStoredCart(ownerKey(nextOwner))
    const pendingMerge = hasPendingGuestCartMerge()
    // Only merge when an explicit login/register transition marked guest cart for merge.
    // This prevents stale guest-browser items from being merged into an already-authenticated session on fresh load.
    const shouldMergeGuest = pendingMerge

    let nextItems = userItems
    if (shouldMergeGuest && guestItems.length > 0) {
      nextItems = mergeCartItems(userItems, guestItems)
      writeStoredCart(ownerKey(nextOwner), nextItems)
      writeStoredCart(CART_GUEST_KEY, [])
      clearPendingGuestCartMerge()
    } else if (pendingMerge) {
      clearPendingGuestCartMerge()
    }

    // Account switch: never carry previous in-memory items into another user's cart.
    setOwner(nextOwner)
    setItems(nextItems)
    setHydrated(true)
  }, [hydrated, syncFromStorage])

  // Initial load: guest cart first for responsiveness, then reconcile with auth session.
  useEffect(() => {
    syncFromStorage({ kind: 'guest' })
    void syncWithSession()
  }, [syncFromStorage, syncWithSession])

  // Re-sync when auth flow signals login/logout/registration completion.
  useEffect(() => {
    const handleAuthChanged = () => {
      void syncWithSession()
    }
    window.addEventListener('cart-auth-changed', handleAuthChanged)
    window.addEventListener('focus', handleAuthChanged)
    return () => {
      window.removeEventListener('cart-auth-changed', handleAuthChanged)
      window.removeEventListener('focus', handleAuthChanged)
    }
  }, [syncWithSession])

  // Load real products from backend
  useEffect(() => {
    let cancelled = false

    getProducts()
      .then((data) => {
        if (cancelled) return
        setProducts(data)
        setCatalogStatus('loaded')
      })
      .catch(() => {
        if (cancelled) return
        // Keep any stored cart entries intact on catalogue failure.
        setCatalogStatus('failed')
      })

    return () => {
      cancelled = true
    }
  }, [])

  // Reconcile stored cart entries against the actual catalogue only after a
  // successful load. Never guess identity (e.g. legacy variantId "default").
  useEffect(() => {
    if (!hydrated || catalogStatus !== 'loaded') return

    setItems((previousItems) => {
      const reconciled = previousItems.filter((item) =>
        isCatalogRenderableItem(item, products),
      )
      return cartItemsEqual(previousItems, reconciled) ? previousItems : reconciled
    })
  }, [hydrated, catalogStatus, products])

  // Save cart to localStorage (hydration-gated to avoid clobbering stored data).
  useEffect(() => {
    if (!hydrated) return
    try {
      writeStoredCart(ownerKey(owner), items)
    } catch {
      // Ignore storage write failures (private mode/quota); keep in-memory cart.
    }
  }, [items, hydrated, owner])

  // Add item
  const addItem = useCallback<CartContextValue['addItem']>(
    (item, opts) => {
      if (!Number.isInteger(item.quantity) || item.quantity < 1) {
        return
      }

      const product = products.find((candidate) => candidate.id === item.productId)
      const variantExists = product
        ? product.variants.some((variant) => variant.id === item.variantId)
        : false

      // When catalogue is loaded, only accept positively-verified product/variant pairs.
      if (catalogStatus === 'loaded' && (!product || !variantExists)) {
        toast.error('This item is currently unavailable')
        return
      }

      const knownStock = product && typeof product.stock === 'number' ? product.stock : null
      const maxQuantity =
        knownStock !== null ? Math.min(CART_MAX_QTY, Math.max(0, knownStock)) : CART_MAX_QTY

      if (product && knownStock === 0) {
        toast.error(`${product.name} is currently unavailable`)
        return
      }

      setItems((previousItems) => {
        const existingItem = previousItems.find(
          (existing) =>
            existing.productId === item.productId &&
            existing.variantId === item.variantId,
        )

        if (existingItem) {
          return previousItems.map((existing) =>
            existing === existingItem
              ? {
                  ...existing,
                  quantity: Math.min(maxQuantity, existing.quantity + item.quantity),
                }
              : existing,
          )
        }

        const nextItem: CartItem = {
          productId: item.productId,
          variantId: item.variantId,
          quantity: Math.min(maxQuantity, item.quantity),
        }
        if (typeof item.note === 'string' && item.note.length > 0) {
          nextItem.note = item.note
        }

        return [...previousItems, nextItem]
      })

      if (!opts?.silent) {
        toast.success(
          opts?.productName ? `${opts.productName} added to cart` : 'Added to cart',
          {
            action: {
              label: 'View cart',
              onClick: () => setOpen(true),
            },
          },
        )
      }
    },
    [products, catalogStatus],
  )

  // Update quantity
  const updateQuantity = useCallback(
    (productId: string, variantId: string, quantity: number) => {
      const product = products.find((candidate) => candidate.id === productId)
      const knownStock = product && typeof product.stock === 'number' ? product.stock : null
      const maxQuantity =
        knownStock !== null ? Math.min(CART_MAX_QTY, Math.max(0, knownStock)) : CART_MAX_QTY

      setItems((previousItems) => {
        if (!Number.isInteger(quantity)) {
          return previousItems
        }

        if (product && knownStock === 0) {
          return previousItems.filter(
            (item) =>
              !(item.productId === productId && item.variantId === variantId),
          )
        }

        return previousItems.map((item) =>
          item.productId === productId && item.variantId === variantId
            ? {
                ...item,
                quantity: Math.max(1, Math.min(maxQuantity, quantity)),
              }
            : item,
        )
      })
    },
    [products],
  )

  // Remove item
  const removeItem = useCallback((productId: string, variantId: string) => {
    setItems((previousItems) =>
      previousItems.filter(
        (item) =>
          !(item.productId === productId && item.variantId === variantId),
      ),
    )
  }, [])

  // Clear entire cart
  const clear = useCallback(() => {
    setItems([])
    try {
      writeStoredCart(ownerKey(ownerRef.current), [])
    } catch {
      // Ignore storage write failures (private mode/quota); in-memory cart is already cleared.
    }
  }, [])

  // Cart values: when catalogue is loaded, expose only renderable lines/count to
  // keep badge, rows, and totals consistent. While loading/failed, do not discard
  // stored entries; pricing resolves only against known products.
  const pricing = useMemo(
    () => priceCart(items, products),
    [items, products],
  )

  const displayPricing = useMemo(() => {
    if (catalogStatus !== 'loaded') {
      return { lines: [], subtotal: 0, savings: 0 }
    }
    return pricing
  }, [catalogStatus, pricing])

  const count = useMemo(() => {
    if (catalogStatus !== 'loaded') {
      return 0
    }
    return displayPricing.lines.reduce((total, line) => total + line.item.quantity, 0)
  }, [catalogStatus, displayPricing])

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      hydrated,
      catalogStatus,
      count,
      pricing: displayPricing,

      isOpen,
      setOpen,

      addItem,
      updateQuantity,
      removeItem,
      clear,
    }),
    [
      items,
      hydrated,
      catalogStatus,
      count,
      displayPricing,
      isOpen,
      addItem,
      updateQuantity,
      removeItem,
      clear,
    ],
  )

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

// Cart hook
export function useCart() {
  const context = useContext(CartContext)

  if (!context) {
    throw new Error('useCart must be used within CartProvider')
  }

  return context
}

// Maximum quantity allowed
export { CART_MAX_QTY }
