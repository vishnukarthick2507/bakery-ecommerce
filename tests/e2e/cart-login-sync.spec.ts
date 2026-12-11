import { expect, test } from './fixtures'
import type { Page, Route } from '@playwright/test'

const CART_GUEST_KEY = 'sv-sweets-cart-v1'
const CART_PENDING_MERGE_KEY = 'sv-sweets-cart-v1:pending-guest-merge'
const userCartKey = (id: string) => `sv-sweets-cart-v1:user:${id}`

const PRODUCTS = [
  {
    _id: '6afccbda175fa4fb28f69450',
    name: 'Classic Chocolate Cake',
    slug: 'classic-chocolate-cake',
    description: 'Rich chocolate cake',
    price: 650,
    category: 'cakes',
    images: ['/placeholder.svg'],
    stock: 20,
    availability: 'AVAILABLE_NOW',
    active: true,
  },
  {
    _id: '6afccbda175fa4fb28f69453',
    name: 'Chocolate Brownie',
    slug: 'chocolate-brownie',
    description: 'Fudgy brownie',
    price: 120,
    category: 'brownies',
    images: ['/placeholder.svg'],
    stock: 20,
    availability: 'AVAILABLE_NOW',
    active: true,
  },
]

async function mockProducts(page: Page) {
  await page.route('**/api/products', async (route: Route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(PRODUCTS) })
  })
}

async function seedLocalStorage(page: Page, entries: Record<string, unknown>) {
  // Set once on the current origin (tests already navigated to / in beforeEach).
  // Do NOT use addInitScript here: it would re-seed on every navigation/reload
  // and erase merge/logout state transitions under test.
  await page.evaluate((pairs) => {
    for (const [key, value] of Object.entries(pairs as Record<string, unknown>)) {
      window.localStorage.setItem(key, JSON.stringify(value))
    }
  }, entries)
}

function classic(q = 1) {
  return { productId: '6afccbda175fa4fb28f69450', variantId: '6afccbda175fa4fb28f69450-default', quantity: q }
}
function brownie(q = 1) {
  return { productId: '6afccbda175fa4fb28f69453', variantId: '6afccbda175fa4fb28f69453-default', quantity: q }
}

test.describe('Cart and login synchronization', () => {
  test.beforeEach(async ({ page }) => {
    await mockProducts(page)
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    await page.evaluate(() => sessionStorage.setItem('bb_cinematic_intro_shown', 'true'))
  })

  test('guest cart persists across reload', async ({ page }) => {
    await seedLocalStorage(page, { [CART_GUEST_KEY]: [classic(2)] })
    await page.goto('/cart')
    await expect(page.getByText('2 items in your cart.')).toBeVisible()
    await page.reload()
    await expect(page.getByText('2 items in your cart.')).toBeVisible()
    const stored = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), CART_GUEST_KEY)
    expect(stored).toEqual([classic(2)])
  })

  test('guest cart merges into existing customer cart on login without losing either side', async ({ page }) => {
    const user = { id: '507f1f77bcf86cd799439011', name: 'Priya', email: 'priya@example.com', phone: '9840916058', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }
    let loggedIn = false

    await seedLocalStorage(page, {
      [CART_GUEST_KEY]: [classic(2), brownie(1)],
      [userCartKey(user.id)]: [brownie(2)],
    })

    await page.route('**/api/auth/me', async (route) => {
      if (!loggedIn) return route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Unauthorized' }) })
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user }) })
    })
    await page.route('**/api/auth/customer/login', async (route) => {
      loggedIn = true
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user, redirectTo: '/account' }) })
    })
    await page.route('**/api/auth/addresses', async (route) => {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ addresses: [] }) })
    })

    await page.goto('/account/login')
    await page.waitForTimeout(1500) // allow client hydration in isolated Next dev server
    await page.locator('input[type="email"]').fill('priya@example.com')
    await page.locator('input[autocomplete="current-password"]').fill('Password123!')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await page.waitForURL('**/account')

    await page.goto('/cart')
    await expect(page.getByText('5 items in your cart.')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Classic Chocolate Cake' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Chocolate Brownie' })).toBeVisible()

    const guestStored = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), CART_GUEST_KEY)
    const userStored = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), userCartKey(user.id))
    const pending = await page.evaluate((k) => localStorage.getItem(k), CART_PENDING_MERGE_KEY)
    expect(guestStored).toEqual([])
    expect(pending).toBeNull()
    expect(userStored).toEqual(expect.arrayContaining([classic(2), { ...brownie(3) }]))
    const brownieLine = userStored.find((i: any) => i.productId === brownie().productId)
    expect(brownieLine.quantity).toBe(3)
  })

  test('login with no guest cart keeps existing customer cart intact', async ({ page }) => {
    const user = { id: '507f1f77bcf86cd799439012', name: 'Asha', email: 'asha@example.com', phone: '9840916059', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }
    let loggedIn = false

    await seedLocalStorage(page, { [userCartKey(user.id)]: [classic(1)] })
    await page.route('**/api/auth/me', async (route) => {
      if (!loggedIn) return route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Unauthorized' }) })
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user }) })
    })
    await page.route('**/api/auth/customer/login', async (route) => {
      loggedIn = true
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user, redirectTo: '/account' }) })
    })
    await page.route('**/api/auth/addresses', async (route) => {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ addresses: [] }) })
    })

    await page.goto('/account/login')
    await page.waitForTimeout(1500) // allow client hydration in isolated Next dev server
    await page.locator('input[type="email"]').fill('asha@example.com')
    await page.locator('input[autocomplete="current-password"]').fill('Password123!')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await page.waitForURL('**/account')
    await page.goto('/cart')
    await expect(page.getByText('1 item in your cart.')).toBeVisible()
    const userStored = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), userCartKey(user.id))
    expect(userStored).toEqual([classic(1)])
  })

  test('unsafe backslash next target falls back to the local account route', async ({ page }) => {
    const user = { id: '507f1f77bcf86cd799439015', name: 'Safe Redirect User', email: 'safe@example.com', phone: '9840916062', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }
    let loggedIn = false

    await page.route('**/api/auth/me', async (route) => {
      if (!loggedIn) return route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Unauthorized' }) })
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user }) })
    })
    await page.route('**/api/auth/customer/login', async (route) => {
      loggedIn = true
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user, redirectTo: '/account' }) })
    })
    await page.route('**/api/auth/addresses', async (route) => {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ addresses: [] }) })
    })

    const unsafeTarget = encodeURIComponent('/\\\\evil.example')
    await page.goto(`/account/login?next=${unsafeTarget}`)
    await page.locator('input[type="email"]').fill(user.email)
    await page.locator('input[autocomplete="current-password"]').fill('Password123!')
    await page.getByRole('button', { name: 'Sign in' }).click()

    await expect(page).toHaveURL('http://127.0.0.1:3000/account')
    expect(new URL(page.url()).origin).toBe('http://127.0.0.1:3000')
  })

  test('logout switches back to guest cart and account switch isolates carts', async ({ page }) => {
    const userA = { id: '507f1f77bcf86cd799439013', name: 'User A', email: 'a@example.com', phone: '9840916060', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }
    const userB = { id: '507f1f77bcf86cd799439014', name: 'User B', email: 'b@example.com', phone: '9840916061', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }
    let currentUser: typeof userA | null = userA

    await seedLocalStorage(page, {
      [CART_GUEST_KEY]: [brownie(1)],
      [userCartKey(userA.id)]: [classic(1)],
      [userCartKey(userB.id)]: [classic(2), brownie(2)],
    })

    await page.route('**/api/auth/me', async (route) => {
      if (!currentUser) return route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Unauthorized' }) })
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: currentUser }) })
    })
    await page.route('**/api/auth/logout', async (route) => {
      currentUser = null
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) })
    })
    await page.route('**/api/auth/customer/login', async (route) => {
      currentUser = userB
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: userB, redirectTo: '/account' }) })
    })
    await page.route('**/api/auth/addresses', async (route) => {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ addresses: [] }) })
    })

    await page.goto('/account')
    await expect(page.getByText('My account')).toBeVisible()
    await page.goto('/cart')
    await expect(page.getByText('1 item in your cart.')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Classic Chocolate Cake' })).toBeVisible()

    await page.goto('/account')
    await page.getByRole('button', { name: 'Sign out' }).click()
    await page.waitForURL('**/account/login')
    await page.goto('/cart')
    await expect(page.getByText('1 item in your cart.')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Chocolate Brownie' })).toBeVisible()

    await page.goto('/account/login')
    await page.waitForTimeout(1500) // allow client hydration in isolated Next dev server
    await page.locator('input[type="email"]').fill('b@example.com')
    await page.locator('input[autocomplete="current-password"]').fill('Password123!')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await page.waitForURL('**/account')
    await page.goto('/cart')
    await expect(page.getByText('5 items in your cart.')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Classic Chocolate Cake' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Chocolate Brownie' })).toBeVisible()
    const userBStored = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), userCartKey(userB.id))
    const brownieLine = userBStored.find((i: any) => i.productId === brownie().productId)
    const classicLine = userBStored.find((i: any) => i.productId === classic().productId)
    expect(brownieLine.quantity).toBe(3) // 2 existing + 1 guest
    expect(classicLine.quantity).toBe(2)
  })
})








