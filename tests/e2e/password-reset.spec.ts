/**
 * P0-1 customer password reset journey — UI tests with a MOCKED API.
 *
 * These tests prove the frontend contract: fields, validation, state machine,
 * pending/disabled states, safe error copy and navigation. They do NOT prove
 * backend integration; the real controller chain is covered by
 * backend/tests/otp.test.ts (verify-reset-otp -> reset-password -> login).
 */
import { expect, test } from './fixtures'
import type { Page } from '@playwright/test'

const JSON_HEADERS = { 'content-type': 'application/json' }

function countApi(page: Page, path: string) {
  const seen: number[] = []
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === path) seen.push(Date.now())
  })
  return seen
}

async function mockForgotPassword(page: Page, status = 200, body: unknown = {
  message: 'If an account exists for this email, a verification code has been sent.',
}) {
  await page.route('**/api/auth/forgot-password', async (route) => {
    await route.fulfill({ status, headers: JSON_HEADERS, body: JSON.stringify(body) })
  })
}

async function mockVerifyResetOtp(page: Page, status: number, body: unknown) {
  await page.route('**/api/auth/verify-reset-otp', async (route) => {
    await route.fulfill({ status, headers: JSON_HEADERS, body: JSON.stringify(body) })
  })
}

/** Opens a step and waits until React has hydrated the form, so clicks submit. */
async function openStep(page: Page, path: string) {
  await page.goto(path, { waitUntil: 'domcontentloaded' })
  await page.locator('form[data-hydrated="true"]').waitFor()
}

test.describe('Customer password reset: request and OTP verification (mocked API)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    await page.evaluate(() => sessionStorage.setItem('bb_cinematic_intro_shown', 'true'))
  })

  test('renders step 1 with an email field and no OTP field', async ({ page }) => {
    await openStep(page, '/account/forgot-password')

    await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible()
    await expect(page.getByLabel('Email address')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Send reset code' })).toBeEnabled()
    await expect(page.getByLabel('6-digit code')).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/account/login')
  })

  test('rejects an invalid email locally without calling the API', async ({ page }) => {
    const requests = countApi(page, '/api/auth/forgot-password')
    await openStep(page, '/account/forgot-password')

    await page.getByLabel('Email address').fill('not-an-email')
    await page.getByRole('button', { name: 'Send reset code' }).click()

    await expect(page.getByText('Enter a valid email address.')).toBeVisible()
    expect(requests).toHaveLength(0)
  })

  test('sends the code and shows the generic confirmation', async ({ page }) => {
    await mockForgotPassword(page)
    await openStep(page, '/account/forgot-password')

    await page.getByLabel('Email address').fill('priya@example.com')
    await page.getByRole('button', { name: 'Send reset code' }).click()

    await expect(
      page.getByText('If an account exists for this email, a verification code has been sent.'),
    ).toBeVisible()
    await expect(page.getByLabel('6-digit code')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Verify code' })).toBeEnabled()
  })

  test('handles a cooldown response and lets the customer retry', async ({ page }) => {
    await mockForgotPassword(page, 429, {
      message: 'Please wait before requesting another reset code.',
      retryAfter: 45,
    })
    await openStep(page, '/account/forgot-password')

    await page.getByLabel('Email address').fill('priya@example.com')
    await page.getByRole('button', { name: 'Send reset code' }).click()

    await expect(page.getByRole('alert').first()).toContainText(
      'Please wait before requesting another reset code.',
    )
    await expect(page.getByLabel('6-digit code')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Send reset code' })).toBeEnabled()
  })

  test('rejects an invalid OTP', async ({ page }) => {
    await mockForgotPassword(page)
    await mockVerifyResetOtp(page, 401, { message: 'Invalid or expired OTP' })
    await openStep(page, '/account/forgot-password')

    await page.getByLabel('Email address').fill('priya@example.com')
    await page.getByRole('button', { name: 'Send reset code' }).click()
    await page.getByLabel('6-digit code').fill('000000')
    await page.getByRole('button', { name: 'Verify code' }).click()

    await expect(page.getByText('That code is not valid or has expired. Request a new code.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Verify code' })).toBeEnabled()
  })

  test('handles an expired OTP without revealing whether the account exists', async ({ page }) => {
    await mockForgotPassword(page)
    await mockVerifyResetOtp(page, 401, { message: 'Invalid or expired OTP' })
    await openStep(page, '/account/forgot-password')

    await page.getByLabel('Email address').fill('unknown@example.com')
    await page.getByRole('button', { name: 'Send reset code' }).click()
    await page.getByLabel('6-digit code').fill('123456')
    await page.getByRole('button', { name: 'Verify code' }).click()

    await expect(page.getByRole('alert').first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Send a new code' })).toBeDisabled()
    const body = (await page.locator('body').innerText()).toLowerCase()
    expect(body).not.toContain('not registered')
    expect(body).not.toContain('no account')
    expect(body).not.toContain('unknown user')
  })

  test('rejects an incomplete OTP locally', async ({ page }) => {
    const requests = countApi(page, '/api/auth/verify-reset-otp')
    await mockForgotPassword(page)
    await openStep(page, '/account/forgot-password')

    await page.getByLabel('Email address').fill('priya@example.com')
    await page.getByRole('button', { name: 'Send reset code' }).click()
    await page.getByLabel('6-digit code').fill('12')
    await page.getByRole('button', { name: 'Verify code' }).click()

    await expect(page.getByText('Enter the 6-digit code from your email.')).toBeVisible()
    expect(requests).toHaveLength(0)
  })

  test('prevents duplicate OTP verification submissions', async ({ page }) => {
    const requests = countApi(page, '/api/auth/verify-reset-otp')
    await mockForgotPassword(page)
    await page.route('**/api/auth/verify-reset-otp', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 800))
      await route.fulfill({
        status: 200,
        headers: JSON_HEADERS,
        body: JSON.stringify({ message: 'Reset code verified successfully' }),
      })
    })
    await openStep(page, '/account/forgot-password')

    await page.getByLabel('Email address').fill('priya@example.com')
    await page.getByRole('button', { name: 'Send reset code' }).click()
    await page.getByLabel('6-digit code').fill('123456')
    await page.getByRole('button', { name: 'Verify code' }).click()
    await expect(page.getByRole('button', { name: 'Verifying…' })).toBeDisabled()
    await page.getByRole('button', { name: 'Verifying…' }).click({ force: true })

    expect(requests).toHaveLength(1)
  })

  test('completes the whole journey and lands on the new-password step', async ({ page }) => {
    await mockForgotPassword(page)
    await mockVerifyResetOtp(page, 200, { message: 'Reset code verified successfully' })
    await openStep(page, '/account/forgot-password')

    await page.getByLabel('Email address').fill('priya@example.com')
    await page.getByRole('button', { name: 'Send reset code' }).click()
    await page.getByLabel('6-digit code').fill('123456')
    await page.getByRole('button', { name: 'Verify code' }).click()

    await page.waitForURL('**/account/reset-password')
    await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible()
    await expect(page.getByLabel('New password')).toBeVisible()
  })
})

test.describe('Customer password reset: set new password (mocked API)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    await page.evaluate(() => sessionStorage.setItem('bb_cinematic_intro_shown', 'true'))
    await openStep(page, '/account/reset-password')
  })

  test('rejects a mismatched confirmation locally', async ({ page }) => {
    const requests = countApi(page, '/api/auth/reset-password')
    await page.getByLabel('New password').fill('Bluebell123')
    await page.getByLabel('Confirm password').fill('Bluebell124')
    await page.getByRole('button', { name: 'Reset password' }).click()

    await expect(page.getByText('The two passwords do not match.')).toBeVisible()
    expect(requests).toHaveLength(0)
  })

  test('rejects a password that misses the backend policy', async ({ page }) => {
    const requests = countApi(page, '/api/auth/reset-password')
    await page.getByLabel('New password').fill('onlyletters')
    await page.getByLabel('Confirm password').fill('onlyletters')
    await page.getByRole('button', { name: 'Reset password' }).click()

    await expect(page.getByText('Include at least one letter and one number.')).toBeVisible()
    expect(requests).toHaveLength(0)
  })

  test('resets the password and offers a way back to sign in', async ({ page }) => {
    await page.route('**/api/auth/reset-password', async (route) => {
      await route.fulfill({
        status: 200,
        headers: JSON_HEADERS,
        body: JSON.stringify({
          message: 'Password reset successfully. Please sign in with your new password.',
        }),
      })
    })

    await page.getByLabel('New password').fill('Bluebell123')
    await page.getByLabel('Confirm password').fill('Bluebell123')
    await page.getByRole('button', { name: 'Reset password' }).click()

    await expect(page.getByRole('heading', { name: 'Password updated' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/account/login')
  })

  test('shows a safe message when the reset session has expired', async ({ page }) => {
    await page.route('**/api/auth/reset-password', async (route) => {
      await route.fulfill({
        status: 401,
        headers: JSON_HEADERS,
        body: JSON.stringify({
          message: 'Invalid or expired reset session. Please request password reset again.',
        }),
      })
    })

    await page.getByLabel('New password').fill('Bluebell123')
    await page.getByLabel('Confirm password').fill('Bluebell123')
    await page.getByRole('button', { name: 'Reset password' }).click()

    await expect(page.getByRole('alert').first()).toContainText('Invalid or expired reset session')
    await expect(page.getByRole('link', { name: 'Request a new code' })).toHaveAttribute(
      'href',
      '/account/forgot-password',
    )
    await expect(page.getByText('Unable to reset password', { exact: true })).toHaveCount(0)
  })

  test('prevents duplicate reset submissions', async ({ page }) => {
    const requests = countApi(page, '/api/auth/reset-password')
    await page.route('**/api/auth/reset-password', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 800))
      await route.fulfill({
        status: 200,
        headers: JSON_HEADERS,
        body: JSON.stringify({ message: 'Password reset successfully.' }),
      })
    })

    await page.getByLabel('New password').fill('Bluebell123')
    await page.getByLabel('Confirm password').fill('Bluebell123')
    await page.getByRole('button', { name: 'Reset password' }).click()
    await expect(page.getByRole('button', { name: 'Resetting…' })).toBeDisabled()
    await page.getByRole('button', { name: 'Resetting…' }).click({ force: true })

    expect(requests).toHaveLength(1)
  })
})
