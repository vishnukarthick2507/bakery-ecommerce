import { expect, test } from './fixtures'
import type { Page } from '@playwright/test'

const CART_KEY = 'sv-sweets-cart-v1'
const PRODUCT_ID = '6afccbda175fa4fb28f69450'
const VARIANT_ID = `${PRODUCT_ID}-default`

const MOCK_PRODUCTS = [
  {
    _id: PRODUCT_ID,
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
]

async function seedCart(page: Page) {
  await page.addInitScript(
    ([key, productId, variantId]) => {
      window.localStorage.setItem(
        key,
        JSON.stringify([{ productId, variantId, quantity: 1 }]),
      )
    },
    [CART_KEY, PRODUCT_ID, VARIANT_ID],
  )
}

async function mockCheckoutApis(page: Page) {
  await page.route('**/api/products**', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_PRODUCTS) })
  })
  await page.route('**/api/settings**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        settings: {
          onlineOrdersEnabled: true,
          deliveryEnabled: true,
          pickupEnabled: true,
          closedMessage: '',
          reopenAt: null,
          codMaxAmount: null,
        },
      }),
    })
  })
  await page.route('**/api/auth/me**', async (route) => {
    await route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Unauthorized' }) })
  })
}

async function enterDetailsAndFulfilment(
  page: Page,
  fulfilment: 'delivery' | 'pickup',
) {
  await seedCart(page)
  await mockCheckoutApis(page)
  await page.goto('/checkout')
  await page.getByPlaceholder('Enter your name').fill('Test Customer')
  await page.getByPlaceholder('Enter your email address').fill('test@example.com')
  await page.getByPlaceholder('Enter your phone number').fill('9876543210')
  await page.getByRole('button', { name: /Continue/ }).click()

  if (fulfilment === 'delivery') {
    await page.getByRole('button', { name: /Delivery/i }).first().click()
    await page.getByPlaceholder('Enter your complete delivery address').fill('123 Test Street')
    await page.getByPlaceholder('City').fill('Chennai')
    await page.getByPlaceholder('Pincode').fill('600044')
  } else {
    await page.getByRole('button', { name: /Pickup/i }).first().click()
  }

  await page.getByRole('button', { name: /Continue/ }).click()
  await expect(page.getByRole('heading', { name: 'Schedule your order' })).toBeVisible()

  const date = new Date()
  date.setDate(date.getDate() + 1)
  await page.getByLabel('Date').fill(date.toISOString().split('T')[0])
  await page.getByRole('button', { name: /Continue/ }).click()
  await expect(page.getByRole('heading', { name: 'Payment method' })).toBeVisible()
}

test.describe('Full mocked checkout payment flows', () => {
  test('Cash on Delivery places a delivery order', async ({ page }) => {
    let orderBody: unknown
    await page.route('**/api/orders', async (route) => {
      if (route.request().method() === 'POST') {
        orderBody = route.request().postDataJSON()
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({
            order: {
              orderNumber: 'SV-COD-0001',
              status: 'PLACED',
              paymentStatus: 'PENDING',
              totalAmount: 650,
            },
          }),
        })
        return
      }
      await route.continue()
    })

    await enterDetailsAndFulfilment(page, 'delivery')
    await page.getByRole('button', { name: 'Cash on Delivery' }).click()
    await page.getByRole('button', { name: /Continue/ }).click()
    await page.getByRole('button', { name: 'Place Order' }).filter({ visible: true }).first().click()

    await expect(page).toHaveURL(/\/track\?order=SV-COD-0001/)
    expect(orderBody).toMatchObject({
      fulfillmentType: 'DELIVERY',
      paymentMethod: 'COD',
    })
  })

  test('Pay at Store places a pickup order', async ({ page }) => {
    let orderBody: unknown
    await page.route('**/api/orders', async (route) => {
      if (route.request().method() === 'POST') {
        orderBody = route.request().postDataJSON()
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({
            order: {
              orderNumber: 'SV-PICKUP-0001',
              status: 'PLACED',
              paymentStatus: 'PENDING',
              totalAmount: 650,
            },
          }),
        })
        return
      }
      await route.continue()
    })

    await enterDetailsAndFulfilment(page, 'pickup')
    await page.getByRole('button', { name: 'Pay at Store' }).click()
    await page.getByRole('button', { name: /Continue/ }).click()
    await page.getByRole('button', { name: 'Place Order' }).filter({ visible: true }).first().click()

    await expect(page).toHaveURL(/\/track\?order=SV-PICKUP-0001/)
    expect(orderBody).toMatchObject({
      fulfillmentType: 'PICKUP',
      paymentMethod: 'PAY_AT_STORE',
    })
  })

  test('Online Payment starts Razorpay and verifies a successful mock payment', async ({ page }) => {
    await page.addInitScript(() => {
      class MockRazorpay {
        private options: any
        constructor(options: any) {
          this.options = options
        }
        on() {}
        open() {
          this.options.handler({
            razorpay_order_id: 'rzp_mock_order_123',
            razorpay_payment_id: 'rzp_mock_payment_456',
            razorpay_signature: 'mock-signature',
          })
        }
      }
      ;(window as any).Razorpay = MockRazorpay
    })

    await page.route('**/api/orders', async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({
            order: {
              orderNumber: 'SV-ONLINE-0001',
              status: 'PLACED',
              paymentStatus: 'PENDING',
              totalAmount: 650,
            },
          }),
        })
        return
      }
      await route.continue()
    })
    await page.route('**/api/payments/create-order', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          keyId: 'rzp_test_mock',
          amount: 65000,
          currency: 'INR',
          orderNumber: 'SV-ONLINE-0001',
          razorpayOrderId: 'rzp_mock_order_123',
        }),
      })
    })
    let verifyBody: unknown
    await page.route('**/api/payments/verify', async (route) => {
      verifyBody = route.request().postDataJSON()
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          order: {
            orderNumber: 'SV-ONLINE-0001',
            paymentStatus: 'PAID',
            orderStatus: 'PAYMENT_CONFIRMED',
          },
        }),
      })
    })

    await enterDetailsAndFulfilment(page, 'pickup')
    await page.getByRole('button', { name: 'Online Payment' }).click()
    await page.getByRole('button', { name: /Continue/ }).click()
    await page.getByRole('button', { name: 'Place Order & Pay Online' }).filter({ visible: true }).first().click()

    await expect(page).toHaveURL(/\/track\?order=SV-ONLINE-0001/)
    expect(verifyBody).toEqual({
      razorpay_order_id: 'rzp_mock_order_123',
      razorpay_payment_id: 'rzp_mock_payment_456',
      razorpay_signature: 'mock-signature',
    })
  })
})
