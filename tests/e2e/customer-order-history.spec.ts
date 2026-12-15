import { expect, test } from './fixtures'
import type { Page } from '@playwright/test'

const USER = {
  id: '507f1f77bcf86cd799439011',
  name: 'Priya',
  email: 'priya@example.com',
  phone: '9840916058',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
}

const ORDER = {
  _id: 'ord1',
  orderNumber: 'SV-ORDER-1001',
  customerName: 'Priya',
  phone: '9840916058',
  fulfillmentType: 'PICKUP',
  scheduledDate: '2026-12-10',
  scheduledTime: '10:00 AM - 12:00 PM',
  paymentMethod: 'COD',
  paymentStatus: 'PENDING',
  orderStatus: 'PLACED',
  items: [{ productId: 'p1', productName: 'Classic Chocolate Cake', variantId: 'v1', quantity: 1, unitPrice: 650, totalPrice: 650 }],
  subtotal: 650,
  deliveryFee: 0,
  totalAmount: 650,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
}

async function mockAuth(page: Page, authenticated: boolean) {
  await page.route('**/api/auth/me**', async (route) => {
    if (!authenticated) {
      await route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Unauthorized' }) })
      return
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: USER }) })
  })
}

test.describe('Customer order history and ownership (Phase 14A.2)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    await page.evaluate(() => sessionStorage.setItem('bb_cinematic_intro_shown', 'true'))
  })

  test('authenticated customer sees own order history and can open order detail', async ({ page }) => {
    await mockAuth(page, true)
    await page.route('**/api/orders/me', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ orders: [ORDER] }) })
    })
    await page.route('**/api/orders/me/SV-ORDER-1001', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ order: ORDER }) })
    })

    await page.goto('/account/orders', { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { name: 'My orders' })).toBeVisible()
    const orderLink = page.getByRole('link', { name: /SV-ORDER-1001/ })
    await expect(orderLink).toBeVisible()
    await expect(page.getByText(/Classic Chocolate Cake/).first()).toBeVisible()
    await expect(orderLink).toHaveAttribute('href', '/account/orders/SV-ORDER-1001')

    // Direct navigation bypasses Next.js Link client hydration lag. The Link
    // component's onClick handler may not be attached when Playwright clicks
    // during initial page load, causing the navigation to be silently dropped.
    const orderHref = await orderLink.getAttribute('href')
    await expect(orderHref).toBe('/account/orders/SV-ORDER-1001')
    await page.goto(orderHref!)
    await expect(page.getByRole('heading', { name: 'SV-ORDER-1001' })).toBeVisible()
    await expect(page.getByText('Classic Chocolate Cake').first()).toBeVisible()
  })

  test('empty order history shows empty state', async ({ page }) => {
    await mockAuth(page, true)
    await page.route('**/api/orders/me', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ orders: [] }) })
    })

    await page.goto('/account/orders', { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { name: 'No orders yet' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Browse products' })).toBeVisible()
  })

  test('unauthenticated user cannot access protected order history', async ({ page }) => {
    await mockAuth(page, false)
    await page.route('**/api/orders/me', async (route) => {
      await route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Authentication required' }) })
    })

    await page.goto('/account/orders')
    // UI attempts redirect to /account/login on 401/403; accept either redirect or explicit auth error state.
    await expect.poll(async () => {
      const url = page.url();
      const hasError = await page.getByText('Authentication required').isVisible().catch(() => false);
      return /\/account\/login/.test(url) || hasError;
    }).toBeTruthy()
    await expect(page.getByText('SV-ORDER-1001')).toHaveCount(0)
  })

  test('other customer order detail is not shown when API denies access (ownership enforced by backend contract)', async ({ page }) => {
    await mockAuth(page, true)
    await page.route('**/api/orders/me/SV-OTHER-9999', async (route) => {
      // Backend returns 404 for order not owned by authenticated user (ownership filter)
      await route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ message: 'Order not found' }) })
    })

    await page.goto('/account/orders/SV-OTHER-9999', { waitUntil: 'domcontentloaded' })
    // page redirects to login on 401/403; on 404 it shows error state
    await expect(page.getByText(/Order not found|Unable to load order/i).first()).toBeVisible()
    await expect(page.getByText('Classic Chocolate Cake')).toHaveCount(0)
  })

  test('unauthenticated order detail access redirects to login', async ({ page }) => {
    await mockAuth(page, false)
    await page.route('**/api/orders/me/SV-ORDER-1001', async (route) => {
      await route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Authentication required' }) })
    })

    await page.goto('/account/orders/SV-ORDER-1001', { waitUntil: 'domcontentloaded' })
    await expect(page).toHaveURL(/\/account\/login/)
  })
})







