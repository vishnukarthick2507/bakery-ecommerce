import { expect, test } from './fixtures'
import type { Page } from '@playwright/test'

const CART_KEY = 'sv-sweets-cart-v1'
const PRODUCT_ID = '6afccbda175fa4fb28f69450'
const VARIANT_ID = `${PRODUCT_ID}-default`

const PRODUCT = {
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
}

const SETTINGS = {
  settings: {
    onlineOrdersEnabled: true,
    deliveryEnabled: true,
    pickupEnabled: true,
    closedMessage: '',
    reopenAt: null,
    codMaxAmount: null,
  },
}

async function seedCart(page: Page, quantity = 1) {
  await page.addInitScript(
    ({ key, item }) => window.localStorage.setItem(key, JSON.stringify([item])),
    { key: CART_KEY, item: { productId: PRODUCT_ID, variantId: VARIANT_ID, quantity } },
  )
}

async function mockBase(page: Page, opts?: { authenticated?: boolean; products?: unknown[] }) {
  const products = opts?.products ?? [PRODUCT]
  await page.route('**/api/products**', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(products) })
  })
  await page.route('**/api/settings**', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(SETTINGS) })
  })
  await page.route('**/api/auth/me**', async (route) => {
    if (opts?.authenticated) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ user: { id: '507f1f77bcf86cd799439011', name: 'Priya', email: 'priya@example.com', phone: '9840916058', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() } }),
      })
      return
    }
    await route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Unauthorized' }) })
  })
  await page.route('**/api/auth/addresses**', async (route) => {
    if (!opts?.authenticated) {
      await route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Unauthorized' }) })
      return
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        addresses: [{ id: 'addr1', label: 'Home', addressLine: '12 Baker St', city: 'Chennai', pincode: '600001', isDefault: true }],
      }),
    })
  })
}

function tomorrowIso() {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  return d.toISOString().split('T')[0]
}

async function fillGuestDetails(page: Page) {
  await page.getByPlaceholder('Enter your name').fill('Test Customer')
  await page.getByPlaceholder('Enter your email address').fill('test@example.com')
  await page.getByPlaceholder('Enter your phone number').fill('9876543210')
  await page.getByRole('button', { name: /Continue/ }).click()
}

async function fillDeliveryAddress(page: Page) {
  await page.getByRole('button', { name: /Delivery/i }).first().click()
  await page.getByPlaceholder('Enter your complete delivery address').fill('123 Test Street')
  await page.getByPlaceholder('City').fill('Chennai')
  await page.getByPlaceholder('Pincode').fill('600044')
  await page.getByRole('button', { name: /Continue/ }).click()
}

async function selectSchedule(page: Page) {
  await expect(page.getByRole('heading', { name: 'Schedule your order' })).toBeVisible()
  await page.getByLabel('Date').fill(tomorrowIso())
  await page.getByRole('button', { name: /Continue/ }).click()
  await expect(page.getByRole('heading', { name: 'Payment method' })).toBeVisible()
}

test.describe('Customer checkout journey (Phase 14A)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    await page.evaluate(() => sessionStorage.setItem('bb_cinematic_intro_shown', 'true'))
  })

  test('guest can browse products and add to cart', async ({ page }) => {
    // Product detail page is server-rendered (getProductBySlug uses server-side backend URL).
    // Isolated browser-network tests mock client-side APIs; use catalogue add-to-cart flow.
    await mockBase(page)

    await page.goto('/products')
    await expect(page.getByRole('heading', { name: 'Classic Chocolate Cake' })).toBeVisible()
    await page.getByRole('button', { name: /Add Classic Chocolate Cake.*to cart/i }).click()
    await page.getByRole('button', { name: /Open cart/i }).click()
    await expect(page.getByRole('dialog')).toContainText('Classic Chocolate Cake')
  })

  test('guest checkout COD creates order and shows confirmation; cart cleared', async ({ page }) => {
    let orderPosts = 0
    let orderBody: any
    await mockBase(page)
    await seedCart(page, 2)
    await page.route('**/api/orders', async (route) => {
      if (route.request().method() === 'POST') {
        orderPosts += 1
        orderBody = route.request().postDataJSON()
        await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ order: { orderNumber: 'SV-COD-2001', status: 'PLACED', paymentStatus: 'PENDING', totalAmount: 1300 } }) })
        return
      }
      await route.continue()
    })
    await page.route('**/api/orders/SV-COD-2001', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ order: { id: 'o1', orderNumber: 'SV-COD-2001', customerName: 'Test Customer', phone: '9876543210', fulfillmentType: 'DELIVERY', address: { addressLine: '123 Test Street', city: 'Chennai', pincode: '600044' }, scheduledDate: tomorrowIso(), scheduledTime: '10:00 AM - 12:00 PM', paymentMethod: 'COD', paymentStatus: 'PENDING', orderStatus: 'PLACED', items: [{ productId: PRODUCT_ID, productName: 'Classic Chocolate Cake', variantId: VARIANT_ID, quantity: 2, unitPrice: 650, totalPrice: 1300 }], subtotal: 1300, deliveryFee: 0, totalAmount: 1300, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() } }) })
    })

    await page.goto('/checkout')
    await fillGuestDetails(page)
    await fillDeliveryAddress(page)
    await selectSchedule(page)
    await page.getByRole('button', { name: /Cash on Delivery/i }).first().click()
    await page.getByRole('button', { name: /Continue/ }).click()
    const placeBtn = page.getByRole('button', { name: 'Place Order' }).filter({ visible: true }).last()
    await expect(placeBtn).toBeVisible()
    await expect(page.getByText('1,300').first()).toBeVisible()
    await placeBtn.click()

    await expect(page).toHaveURL(/\/track\?order=SV-COD-2001/)
    await expect(page.getByRole('heading', { name: 'Order Confirmed' })).toBeVisible()
    expect(orderPosts).toBe(1)
    expect(orderBody.fulfillmentType).toBe('DELIVERY')
    expect(orderBody.paymentMethod).toBe('COD')
    expect(orderBody.items).toEqual([{ productId: PRODUCT_ID, productName: 'Classic Chocolate Cake', variantId: VARIANT_ID, quantity: 2 }])
    expect(orderBody.address).toMatchObject({ addressLine: '123 Test Street', city: 'Chennai', pincode: '600044' })

    const cart = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), CART_KEY)
    expect(cart).toEqual([])
  })

  test('authenticated checkout pre-fills details and uses selected saved address', async ({ page }) => {
    let orderBody: any
    await mockBase(page, { authenticated: true })
    // Authenticated sessions read the per-user cart key (no guest-merge without pending marker).
    await page.addInitScript(
      ({ key, item }) => window.localStorage.setItem(key, JSON.stringify([item])),
      { key: 'sv-sweets-cart-v1:user:507f1f77bcf86cd799439011', item: { productId: PRODUCT_ID, variantId: VARIANT_ID, quantity: 1 } },
    )
    await page.route('**/api/orders', async (route) => {
      if (route.request().method() === 'POST') {
        orderBody = route.request().postDataJSON()
        await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ order: { orderNumber: 'SV-AUTH-2002', status: 'PLACED', paymentStatus: 'PENDING', totalAmount: 650 } }) })
        return
      }
      await route.continue()
    })
    await page.route('**/api/orders/SV-AUTH-2002', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ order: { id: 'o2', orderNumber: 'SV-AUTH-2002', customerName: 'Priya', phone: '9840916058', fulfillmentType: 'DELIVERY', address: { addressLine: '12 Baker St', city: 'Chennai', pincode: '600001' }, scheduledDate: tomorrowIso(), scheduledTime: '10:00 AM - 12:00 PM', paymentMethod: 'COD', paymentStatus: 'PENDING', orderStatus: 'PLACED', items: [{ productId: PRODUCT_ID, productName: 'Classic Chocolate Cake', variantId: VARIANT_ID, quantity: 1, unitPrice: 650, totalPrice: 650 }], subtotal: 650, deliveryFee: 0, totalAmount: 650, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() } }) })
    })

    await page.goto('/checkout')
    await expect(page.getByPlaceholder('Enter your name')).toHaveValue('Priya')
    await expect(page.getByPlaceholder('Enter your email address')).toHaveValue('priya@example.com')
    await expect(page.getByPlaceholder('Enter your phone number')).toHaveValue('9840916058')
    await page.getByRole('button', { name: /Continue/ }).click()

    await page.getByRole('button', { name: /Delivery/i }).first().click()
    await page.getByRole('combobox').selectOption('addr1')
    await expect(page.getByPlaceholder('Enter your complete delivery address')).toHaveValue('12 Baker St')
    await expect(page.getByPlaceholder('City')).toHaveValue('Chennai')
    await expect(page.getByPlaceholder('Pincode')).toHaveValue('600001')
    await page.getByRole('button', { name: /Continue/ }).click()

    await selectSchedule(page)
    await page.getByRole('button', { name: /Cash on Delivery/i }).first().click()
    await page.getByRole('button', { name: /Continue/ }).click()
    await page.getByRole('button', { name: 'Place Order' }).filter({ visible: true }).first().click()

    await expect(page).toHaveURL(/\/track\?order=SV-AUTH-2002/)
    expect(orderBody.customerName).toBe('Priya')
    expect(orderBody.address).toMatchObject({ addressLine: '12 Baker St', city: 'Chennai', pincode: '600001' })
  })

  test('invalid online payment verification is rejected and cart is not cleared', async ({ page }) => {
    let verifyCalled = 0
    await page.addInitScript(() => {
      class MockRazorpay {
        private options: any
        constructor(options: any) { this.options = options }
        on() {}
        open() {
          this.options.handler({ razorpay_order_id: 'rzp_mock_order_bad', razorpay_payment_id: 'rzp_mock_payment_bad', razorpay_signature: 'bad-signature' })
        }
      }
      ;(window as any).Razorpay = MockRazorpay
    })
    await mockBase(page)
    await seedCart(page, 1)
    await page.route('**/api/orders', async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ order: { orderNumber: 'SV-ONLINE-BAD', status: 'PLACED', paymentStatus: 'PENDING', totalAmount: 650 } }) })
        return
      }
      await route.continue()
    })
    await page.route('**/api/payments/create-order', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ keyId: 'rzp_test_mock', amount: 65000, currency: 'INR', orderNumber: 'SV-ONLINE-BAD', razorpayOrderId: 'rzp_mock_order_bad' }) })
    })
    await page.route('**/api/payments/verify', async (route) => {
      verifyCalled += 1
      await route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ message: 'Payment verification failed.' }) })
    })

    await page.goto('/checkout')
    await fillGuestDetails(page)
    await page.getByRole('button', { name: /Pickup/i }).first().click()
    await page.getByRole('button', { name: /Continue/ }).click()
    await selectSchedule(page)
    await page.getByRole('button', { name: /Online Payment/i }).first().click()
    await page.getByRole('button', { name: /Continue/ }).click()
    await page.getByRole('button', { name: 'Place Order & Pay Online' }).filter({ visible: true }).first().click()

    await expect(page.getByText(/Payment verification failed/i).first()).toBeVisible()
    expect(verifyCalled).toBe(1)
    const cart = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), CART_KEY)
    expect(cart).toHaveLength(1)
  })

  test('unavailable product is rejected by server during checkout and shown to user', async ({ page }) => {
    let orderPosts = 0
    await mockBase(page)
    await seedCart(page, 1)
    await page.route('**/api/orders', async (route) => {
      if (route.request().method() === 'POST') {
        orderPosts += 1
        await route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ message: 'Classic Chocolate Cake is currently unavailable' }) })
        return
      }
      await route.continue()
    })

    await page.goto('/checkout')
    await fillGuestDetails(page)
    await page.getByRole('button', { name: /Pickup/i }).first().click()
    await page.getByRole('button', { name: /Continue/ }).click()
    await selectSchedule(page)
    await page.getByRole('button', { name: /Pay at Store/i }).first().click()
    await page.getByRole('button', { name: /Continue/ }).click()
    await page.getByRole('button', { name: 'Place Order' }).filter({ visible: true }).first().click()

    await expect(page.getByText('Classic Chocolate Cake is currently unavailable').first()).toBeVisible()
    expect(orderPosts).toBe(1)
    const cart = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), CART_KEY)
    expect(cart).toHaveLength(1)
  })

  test('duplicate submit is guarded by disabled button while request is in flight', async ({ page }) => {
    let orderPosts = 0
    await mockBase(page)
    await seedCart(page, 1)
    await page.route('**/api/orders', async (route) => {
      if (route.request().method() === 'POST') {
        orderPosts += 1
        await new Promise((r) => setTimeout(r, 800))
        await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ order: { orderNumber: 'SV-COD-SLOW', status: 'PLACED', paymentStatus: 'PENDING', totalAmount: 650 } }) })
        return
      }
      await route.continue()
    })
    await page.route('**/api/orders/SV-COD-SLOW', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ order: { id: 'o3', orderNumber: 'SV-COD-SLOW', customerName: 'Test Customer', phone: '9876543210', fulfillmentType: 'PICKUP', scheduledDate: tomorrowIso(), scheduledTime: '10:00 AM - 12:00 PM', paymentMethod: 'COD', paymentStatus: 'PENDING', orderStatus: 'PLACED', items: [{ productId: PRODUCT_ID, productName: 'Classic Chocolate Cake', variantId: VARIANT_ID, quantity: 1, unitPrice: 650, totalPrice: 650 }], subtotal: 650, deliveryFee: 0, totalAmount: 650, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() } }) })
    })

    await page.goto('/checkout')
    await fillGuestDetails(page)
    await page.getByRole('button', { name: /Pickup/i }).first().click()
    await page.getByRole('button', { name: /Continue/ }).click()
    await selectSchedule(page)
    await page.getByRole('button', { name: /Pay at Store/i }).first().click()
    await page.getByRole('button', { name: /Continue/ }).click()
    const place = page.getByRole('button', { name: 'Place Order' }).filter({ visible: true }).last()
    await place.click()
    await expect(page.getByRole('button', { name: /Placing Order/ }).last()).toBeDisabled()
    await expect(page).toHaveURL(/\/track\?order=SV-COD-SLOW/)
    expect(orderPosts).toBe(1)
  })

  test('guest cart -> sign in with next redirect -> returns to checkout and merges cart (no stale leak)', async ({ page }) => {
    let loggedIn = false;
    const user = { id: '507f1f77bcf86cd799439011', name: 'Priya', email: 'priya@example.com', phone: '9840916058', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    await mockBase(page);
    await page.unroute('**/api/auth/me**');
    await page.route('**/api/auth/me**', async (route) => {
      if (!loggedIn) return route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Unauthorized' }) });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user }) });
    });
    await page.unroute('**/api/auth/addresses**');
    await page.route('**/api/auth/addresses**', async (route) => {
      if (!loggedIn) return route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Unauthorized' }) });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ addresses: [] }) });
    });
    await page.route('**/api/auth/customer/login', async (route) => {
      loggedIn = true;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user, redirectTo: '/checkout' }) });
    });

    // Seed existing user cart + another account cart (must remain isolated). One-time seed.
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      sessionStorage.setItem('bb_cinematic_intro_shown', 'true');
      window.localStorage.setItem('sv-sweets-cart-v1:user:507f1f77bcf86cd799439099', JSON.stringify([{ productId: '6afccbda175fa4fb28f69453', variantId: '6afccbda175fa4fb28f69453-default', quantity: 9 }]));
      window.localStorage.setItem('sv-sweets-cart-v1:user:507f1f77bcf86cd799439011', JSON.stringify([{ productId: '6afccbda175fa4fb28f69450', variantId: '6afccbda175fa4fb28f69450-default', quantity: 1 }]));
    });

    await page.goto('/products', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Classic Chocolate Cake' })).toBeVisible();
    await page.getByRole('button', { name: /Add Classic Chocolate Cake.*to cart/i }).click();

    await page.goto('/checkout', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Already have an account?')).toBeVisible();
    await page.getByRole('link', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/account\/login\?next=%2Fcheckout/);

    await page.waitForTimeout(1500);
    await page.locator('input[type="email"]').fill('priya@example.com');
    await page.locator('input[autocomplete="current-password"]').fill('Password123!');
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page).toHaveURL(/\/checkout/);
    await expect(page.getByPlaceholder('Enter your name')).toHaveValue('Priya');
    await expect(page.getByText('Classic Chocolate Cake')).toBeVisible();
    const merged = await page.evaluate(() => JSON.parse(localStorage.getItem('sv-sweets-cart-v1:user:507f1f77bcf86cd799439011') || '[]'));
    expect(merged).toEqual([{ productId: PRODUCT_ID, variantId: VARIANT_ID, quantity: 2 }]);
    const guest = await page.evaluate(() => JSON.parse(localStorage.getItem('sv-sweets-cart-v1') || '[]'));
    expect(guest).toEqual([]);
    const other = await page.evaluate(() => JSON.parse(localStorage.getItem('sv-sweets-cart-v1:user:507f1f77bcf86cd799439099') || '[]'));
    expect(other).toEqual([{ productId: '6afccbda175fa4fb28f69453', variantId: '6afccbda175fa4fb28f69453-default', quantity: 9 }]);
    const pending = await page.evaluate(() => localStorage.getItem('sv-sweets-cart-v1:pending-guest-merge'));
    expect(pending).toBeNull();
  });

  test('order confirmation refresh/revisit does not create duplicate order POST and keeps order/cart state stable', async ({ page }) => {
    let orderPosts = 0;
    await mockBase(page);
    // Seed once (not addInitScript) so reload assertions observe real post-checkout state.
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.evaluate(({ key, item }) => {
      sessionStorage.setItem('bb_cinematic_intro_shown', 'true');
      window.localStorage.setItem(key, JSON.stringify([item]));
    }, { key: CART_KEY, item: { productId: PRODUCT_ID, variantId: VARIANT_ID, quantity: 1 } });
    await page.route('**/api/orders', async (route) => {
      if (route.request().method() === 'POST') {
        orderPosts += 1;
        await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ order: { orderNumber: 'SV-REFRESH-1', status: 'PLACED', paymentStatus: 'PENDING', totalAmount: 650 } }) });
        return;
      }
      await route.continue();
    });
    await page.route('**/api/orders/SV-REFRESH-1', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ order: { id: 'o4', orderNumber: 'SV-REFRESH-1', customerName: 'Test Customer', phone: '9876543210', fulfillmentType: 'PICKUP', scheduledDate: tomorrowIso(), scheduledTime: '10:00 AM - 12:00 PM', paymentMethod: 'COD', paymentStatus: 'PENDING', orderStatus: 'PLACED', items: [{ productId: PRODUCT_ID, productName: 'Classic Chocolate Cake', variantId: VARIANT_ID, quantity: 1, unitPrice: 650, totalPrice: 650 }], subtotal: 650, deliveryFee: 0, totalAmount: 650, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() } }) });
    });

    await page.goto('/checkout', { waitUntil: 'domcontentloaded' });
    await fillGuestDetails(page);
    await page.getByRole('button', { name: /Pickup/i }).first().click();
    await page.getByRole('button', { name: /Continue/ }).click();
    await selectSchedule(page);
    await page.getByRole('button', { name: /Pay at Store/i }).first().click();
    await page.getByRole('button', { name: /Continue/ }).click();
    await page.getByRole('button', { name: 'Place Order' }).filter({ visible: true }).last().click();

    await expect(page).toHaveURL(/\/track\?order=SV-REFRESH-1/);
    await expect(page.getByRole('heading', { name: 'Order Confirmed' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'SV-REFRESH-1' })).toBeVisible();
    expect(orderPosts).toBe(1);

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Order Confirmed' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'SV-REFRESH-1' })).toBeVisible();
    expect(orderPosts).toBe(1);

    await page.goto('/track?order=SV-REFRESH-1', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Order Confirmed' })).toBeVisible();
    expect(orderPosts).toBe(1);
    const cart = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), CART_KEY);
    expect(cart).toEqual([]);
  });

  test('unavailable product rejection keeps cart intact so customer can recover (no false success)', async ({ page }) => {
    let orderPosts = 0;
    const brownie = { _id: '6afccbda175fa4fb28f69453', name: 'Chocolate Brownie', slug: 'chocolate-brownie', description: 'Fudgy brownie', price: 120, category: 'brownies', images: ['/placeholder.svg'], stock: 20, availability: 'AVAILABLE_NOW', active: true };
    await mockBase(page, { products: [PRODUCT, brownie] });
    // Seed once (not addInitScript) so post-rejection cart state is observable.
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.evaluate(({ key }) => {
      sessionStorage.setItem('bb_cinematic_intro_shown', 'true');
      window.localStorage.setItem(key, JSON.stringify([
        { productId: '6afccbda175fa4fb28f69450', variantId: '6afccbda175fa4fb28f69450-default', quantity: 1 },
        { productId: '6afccbda175fa4fb28f69453', variantId: '6afccbda175fa4fb28f69453-default', quantity: 1 },
      ]));
    }, { key: CART_KEY });
    await page.route('**/api/orders', async (route) => {
      if (route.request().method() === 'POST') {
        orderPosts += 1;
        await route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ message: 'Classic Chocolate Cake is currently unavailable' }) });
        return;
      }
      await route.continue();
    });

    await page.goto('/checkout', { waitUntil: 'domcontentloaded' });
    await fillGuestDetails(page);
    await page.getByRole('button', { name: /Pickup/i }).first().click();
    await page.getByRole('button', { name: /Continue/ }).click();
    await selectSchedule(page);
    await page.getByRole('button', { name: /Pay at Store/i }).first().click();
    await page.getByRole('button', { name: /Continue/ }).click();
    await page.getByRole('button', { name: 'Place Order' }).filter({ visible: true }).last().click();

    await expect(page.getByText('Classic Chocolate Cake is currently unavailable').first()).toBeVisible();
    expect(orderPosts).toBe(1);
    const cart = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), CART_KEY);
    expect(cart).toEqual([
      { productId: '6afccbda175fa4fb28f69450', variantId: '6afccbda175fa4fb28f69450-default', quantity: 1 },
      { productId: '6afccbda175fa4fb28f69453', variantId: '6afccbda175fa4fb28f69453-default', quantity: 1 },
    ]);
    await page.goto('/cart', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('link', { name: 'Classic Chocolate Cake' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Chocolate Brownie' })).toBeVisible();
    await page.getByRole('button', { name: 'Remove Classic Chocolate Cake from cart' }).click();
    await expect(page.getByRole('link', { name: 'Classic Chocolate Cake' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Chocolate Brownie' })).toBeVisible();
  });
});






