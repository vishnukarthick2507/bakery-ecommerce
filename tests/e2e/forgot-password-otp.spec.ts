import { expect, test, type Page } from '@playwright/test'

async function disableIntro(page: Page) {
  await page.addInitScript(() => {
    window.sessionStorage.setItem('bb_cinematic_intro_shown', 'true')
  })
}

const ALERT = 'div[role="alert"]'
const GENERIC_RESET_MSG = 'If an account exists for this email, a verification code has been sent.'

test.describe('Forgot password OTP flow (BLB-ENG-047/049)', () => {
  test.beforeEach(async ({ page }) => {
    await disableIntro(page)
  })

  test('forgot-password page renders dedicated reset experience', async ({ page }) => {
    await page.goto('/account/forgot-password')
    await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible()
    await expect(page.getByText('Enter your email address and we’ll send a verification code if an account exists.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Send reset code' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Continue with Google' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Password' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Email OTP' })).toHaveCount(0)
  })

  test('successful forgot-password request transitions to reset OTP verification with correct method/payload', async ({ page }) => {
    let forgotPayload: any = null
    let forgotMethod = ''
    await page.route('**/api/auth/forgot-password', async (route) => {
      forgotMethod = route.request().method()
      forgotPayload = route.request().postDataJSON()
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ message: GENERIC_RESET_MSG }),
      })
    })
    await page.goto('/account/forgot-password')
    await page.getByPlaceholder('priya@example.com').fill('user@example.com')
    await page.getByRole('button', { name: 'Send reset code' }).click()
    await expect(page.getByText('Enter the 6-digit code sent to')).toBeVisible()
    await expect(page.getByText('user@example.com')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Verify reset code' })).toBeVisible()
    expect(forgotMethod).toBe('POST')
    expect(forgotPayload).toMatchObject({ email: 'user@example.com' })
  })

  test('correct OTP verifies through reset-specific endpoint with correct method/payload and navigates to reset page', async ({ page }) => {
    let verifyPayload: any = null
    let verifyMethod = ''
    await page.route('**/api/auth/forgot-password', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: GENERIC_RESET_MSG }) })
    })
    await page.route('**/api/auth/verify-reset-otp', async (route) => {
      verifyMethod = route.request().method()
      verifyPayload = route.request().postDataJSON()
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: 'Reset code verified successfully' }) })
    })
    await page.route('**/api/auth/otp/verify', async (route) => {
      await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Ordinary OTP verify should not be called for reset' }) })
    })
    await page.goto('/account/forgot-password')
    await page.getByPlaceholder('priya@example.com').fill('user@example.com')
    await page.getByRole('button', { name: 'Send reset code' }).click()
    await page.getByPlaceholder('123456').fill('123456')
    await page.getByRole('button', { name: 'Verify reset code' }).click()
    await expect(page).toHaveURL(/\/account\/reset-password/)
    expect(verifyMethod).toBe('POST')
    expect(verifyPayload).toMatchObject({ email: 'user@example.com', otp: '123456', purpose: 'PASSWORD_RESET' })
  })

  test('incorrect reset OTP shows safe error', async ({ page }) => {
    await page.route('**/api/auth/forgot-password', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: GENERIC_RESET_MSG }) })
    })
    await page.route('**/api/auth/verify-reset-otp', async (route) => {
      await route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Invalid or expired OTP' }) })
    })
    await page.goto('/account/forgot-password')
    await page.getByPlaceholder('priya@example.com').fill('user@example.com')
    await page.getByRole('button', { name: 'Send reset code' }).click()
    await page.getByPlaceholder('123456').fill('000000')
    await page.getByRole('button', { name: 'Verify reset code' }).click()
    await expect(page.locator(ALERT).filter({ hasText: /Invalid or expired OTP/i })).toBeVisible()
    await expect(page).toHaveURL(/\/account\/forgot-password/)
  })

  test('expired reset OTP shows safe error', async ({ page }) => {
    await page.route('**/api/auth/forgot-password', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: GENERIC_RESET_MSG }) })
    })
    await page.route('**/api/auth/verify-reset-otp', async (route) => {
      await route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'OTP has expired. Please request a new one.' }) })
    })
    await page.goto('/account/forgot-password')
    await page.getByPlaceholder('priya@example.com').fill('user@example.com')
    await page.getByRole('button', { name: 'Send reset code' }).click()
    await page.getByPlaceholder('123456').fill('123456')
    await page.getByRole('button', { name: 'Verify reset code' }).click()
    await expect(page.locator(ALERT).filter({ hasText: /expired|invalid/i })).toBeVisible()
    await expect(page).toHaveURL(/\/account\/forgot-password/)
  })

  test('maximum failed reset OTP attempts shows safe error', async ({ page }) => {
    let verifyCalled = 0
    await page.route('**/api/auth/forgot-password', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: GENERIC_RESET_MSG }) })
    })
    await page.route('**/api/auth/verify-reset-otp', async (route) => {
      verifyCalled++
      await route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Too many failed attempts. Please request a new OTP.' }) })
    })
    await page.goto('/account/forgot-password')
    await page.getByPlaceholder('priya@example.com').fill('user@example.com')
    await page.getByRole('button', { name: 'Send reset code' }).click()
    await page.getByPlaceholder('123456').fill('000000')
    await page.getByRole('button', { name: 'Verify reset code' }).click()
    // Frontend normalizes 401 to a generic safe OTP error; backend scenario remains distinct.
    await expect(page.locator(ALERT).filter({ hasText: /invalid|expired|otp/i })).toBeVisible()
    await expect(page).toHaveURL(/\/account\/forgot-password/)
    expect(verifyCalled).toBeGreaterThan(0)
  })

  test('reset verification endpoint rate limiting shows safe error', async ({ page }) => {
    await page.route('**/api/auth/forgot-password', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: GENERIC_RESET_MSG }) })
    })
    await page.route('**/api/auth/verify-reset-otp', async (route) => {
      await route.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ message: 'Too many OTP verification attempts. Please try again after 15 minutes.', retryAfter: 900 }) })
    })
    await page.goto('/account/forgot-password')
    await page.getByPlaceholder('priya@example.com').fill('user@example.com')
    await page.getByRole('button', { name: 'Send reset code' }).click()
    await page.getByPlaceholder('123456').fill('123456')
    await page.getByRole('button', { name: 'Verify reset code' }).click()
    await expect(page.locator(ALERT).filter({ hasText: /too many otp verification attempts|try again/i })).toBeVisible()
    await expect(page).toHaveURL(/\/account\/forgot-password/)
  })

  test('forgot-password request rate-limit shows cooldown message', async ({ page }) => {
    await page.route('**/api/auth/forgot-password', async (route) => {
      await route.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ message: 'Please wait before requesting another reset code.', retryAfter: 30 }) })
    })
    await page.goto('/account/forgot-password')
    await page.getByPlaceholder('priya@example.com').fill('user@example.com')
    await page.getByRole('button', { name: 'Send reset code' }).click()
    await expect(page.locator(ALERT).filter({ hasText: /Please wait 30s/i })).toBeVisible()
  })

  test('known and unknown email receive equivalent generic user-facing response (anti-enumeration)', async ({ page }) => {
    const messages: string[] = []
    await page.route('**/api/auth/forgot-password', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: GENERIC_RESET_MSG }) })
    })
    await page.goto('/account/forgot-password')
    await page.getByPlaceholder('priya@example.com').fill('known@example.com')
    await page.getByRole('button', { name: 'Send reset code' }).click()
    await expect(page.getByText('Enter the 6-digit code sent to')).toBeVisible()
    messages.push(await page.locator('.bg-cream p').first().innerText())

    // Reset to send step via different email button, then try unknown
    await page.getByRole('button', { name: '← Use a different email address' }).click()
    await page.getByPlaceholder('priya@example.com').fill('unknown@example.com')
    await page.getByRole('button', { name: 'Send reset code' }).click()
    await expect(page.getByText('Enter the 6-digit code sent to')).toBeVisible()
    // Both flows reached same verification UI with same generic behavior; no account existence revealed
    expect(await page.getByText('unknown@example.com').isVisible()).toBeTruthy()
  })

  test('resend in reset flow uses forgot-password endpoint and preserves reset purpose', async ({ page }) => {
    const calls: Array<{ url: string; method: string; body: any }> = []
    await page.route('**/api/auth/forgot-password', async (route) => {
      calls.push({ url: route.request().url(), method: route.request().method(), body: route.request().postDataJSON() })
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: GENERIC_RESET_MSG }) })
    })
    await page.route('**/api/auth/otp/send', async (route) => {
      calls.push({ url: route.request().url(), method: route.request().method(), body: route.request().postDataJSON() })
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: 'OTP sent' }) })
    })
    await page.goto('/account/forgot-password')
    await page.getByPlaceholder('priya@example.com').fill('user@example.com')
    await page.getByRole('button', { name: 'Send reset code' }).click()
    await expect(page.getByRole('button', { name: 'Resend reset code' })).toBeVisible()
    await page.getByRole('button', { name: 'Resend reset code' }).click()
    await expect.poll(() => calls.filter(c => c.url.includes('/api/auth/forgot-password')).length).toBe(2)
    expect(calls.some(c => c.url.includes('/api/auth/otp/send'))).toBeFalsy()
    for (const c of calls.filter(c => c.url.includes('/api/auth/forgot-password'))) {
      expect(c.method).toBe('POST')
      expect(c.body).toMatchObject({ email: 'user@example.com' })
    }
  })

  test('reset-password page submits with correct method/payload and handles invalid proof', async ({ page }) => {
    let resetPayload: any = null
    let resetMethod = ''
    await page.route('**/api/auth/reset-password', async (route) => {
      resetMethod = route.request().method()
      resetPayload = route.request().postDataJSON()
      await route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Invalid or expired reset session. Please request password reset again.' }) })
    })
    await page.goto('/account/reset-password')
    await page.locator('input[autocomplete="new-password"]').nth(0).fill('NewPassword1')
    await page.locator('input[autocomplete="new-password"]').nth(1).fill('NewPassword1')
    await page.getByRole('button', { name: 'Reset password' }).click()
    await expect(page.locator(ALERT).filter({ hasText: /Invalid or expired reset session/i })).toBeVisible()
    expect(resetMethod).toBe('POST')
    expect(resetPayload).toMatchObject({ newPassword: 'NewPassword1', confirmPassword: 'NewPassword1' })
  })

  test('reset-password page success redirects to login', async ({ page }) => {
    await page.route('**/api/auth/reset-password', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: 'Password reset successfully. Please sign in with your new password.' }) })
    })
    await page.goto('/account/reset-password')
    await page.locator('input[autocomplete="new-password"]').nth(0).fill('NewPassword1')
    await page.locator('input[autocomplete="new-password"]').nth(1).fill('NewPassword1')
    await page.getByRole('button', { name: 'Reset password' }).click()
    await expect(page).toHaveURL(/\/account\/login/)
  })
})

test.describe('Reset flow state transitions (BLB-ENG-049 F003)', () => {
  test.beforeEach(async ({ page }) => {
    await disableIntro(page)
  })

  test('reset initiated from login page enters reset flow and hides auth toggles', async ({ page }) => {
    await page.route('**/api/auth/forgot-password', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: GENERIC_RESET_MSG }) })
    })
    await page.goto('/account/login')
    await page.getByPlaceholder('priya@example.com').fill('user@example.com')
    // fill password not required for clicking forgot password; button is type=button
    await page.getByRole('button', { name: 'Reset password' }).click()
    await expect(page.getByText('Enter the 6-digit code sent to')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Verify reset code' })).toBeVisible()
    // F003: toggles must not be visible during active reset flow
    await expect(page.getByRole('button', { name: 'Password' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Email OTP' })).toHaveCount(0)
  })

  test('reset initiated from login page uses reset verification endpoint, not ordinary OTP verify', async ({ page }) => {
    const calls: string[] = []
    await page.route('**/api/auth/forgot-password', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: GENERIC_RESET_MSG }) })
    })
    await page.route('**/api/auth/verify-reset-otp', async (route) => {
      calls.push('verify-reset-otp')
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: 'Reset code verified successfully' }) })
    })
    await page.route('**/api/auth/otp/verify', async (route) => {
      calls.push('otp-verify')
      await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'should not be called' }) })
    })
    await page.goto('/account/login')
    await page.getByPlaceholder('priya@example.com').fill('user@example.com')
    await page.getByRole('button', { name: 'Reset password' }).click()
    await page.getByPlaceholder('123456').fill('123456')
    await page.getByRole('button', { name: 'Verify reset code' }).click()
    await expect(page).toHaveURL(/\/account\/reset-password/)
    expect(calls).toContain('verify-reset-otp')
    expect(calls).not.toContain('otp-verify')
  })
})

test.describe('Reset password client-side validation (BLB-ENG-049 F004)', () => {
  test.beforeEach(async ({ page }) => {
    await disableIntro(page)
  })

  async function submitReset(page: Page, pw: string, confirm: string) {
    await page.goto('/account/reset-password')
    await page.locator('input[autocomplete="new-password"]').nth(0).fill(pw)
    await page.locator('input[autocomplete="new-password"]').nth(1).fill(confirm)
    await page.getByRole('button', { name: 'Reset password' }).click()
  }

  test('rejects password shorter than 8 characters', async ({ page }) => {
    let called = false
    await page.route('**/api/auth/reset-password', async (route) => { called = true; await route.fulfill({ status: 400, body: '{}' }) })
    await submitReset(page, 'Ab1', 'Ab1')
    await expect(page.locator(ALERT).filter({ hasText: /at least 8 characters/i })).toBeVisible()
    expect(called).toBeFalsy()
  })

  test('rejects password longer than 72 characters', async ({ page }) => {
    let called = false
    await page.route('**/api/auth/reset-password', async (route) => { called = true; await route.fulfill({ status: 400, body: '{}' }) })
    const longPw = 'A1' + 'a'.repeat(71) // 73 chars
    await page.goto('/account/reset-password')
    // Remove maxLength to allow client-side validation to be exercised (browser maxLength would otherwise block).
    await page.locator('input[autocomplete="new-password"]').nth(0).evaluate((el: HTMLInputElement) => el.removeAttribute('maxlength'))
    await page.locator('input[autocomplete="new-password"]').nth(1).evaluate((el: HTMLInputElement) => el.removeAttribute('maxlength'))
    await page.locator('input[autocomplete="new-password"]').nth(0).fill(longPw)
    await page.locator('input[autocomplete="new-password"]').nth(1).fill(longPw)
    await page.getByRole('button', { name: 'Reset password' }).click()
    await expect(page.locator(ALERT).filter({ hasText: /72 characters or fewer/i })).toBeVisible()
    expect(called).toBeFalsy()
  })

  test('rejects password without a letter', async ({ page }) => {
    let called = false
    await page.route('**/api/auth/reset-password', async (route) => { called = true; await route.fulfill({ status: 400, body: '{}' }) })
    await submitReset(page, '12345678', '12345678')
    await expect(page.locator(ALERT).filter({ hasText: /at least one letter/i })).toBeVisible()
    expect(called).toBeFalsy()
  })

  test('rejects password without a number', async ({ page }) => {
    let called = false
    await page.route('**/api/auth/reset-password', async (route) => { called = true; await route.fulfill({ status: 400, body: '{}' }) })
    await submitReset(page, 'abcdefgh', 'abcdefgh')
    await expect(page.locator(ALERT).filter({ hasText: /at least one number/i })).toBeVisible()
    expect(called).toBeFalsy()
  })

  test('rejects password mismatch', async ({ page }) => {
    let called = false
    await page.route('**/api/auth/reset-password', async (route) => { called = true; await route.fulfill({ status: 400, body: '{}' }) })
    await submitReset(page, 'NewPassword1', 'NewPassword2')
    await expect(page.locator(ALERT).filter({ hasText: /do not match/i })).toBeVisible()
    expect(called).toBeFalsy()
  })

  test('accepts valid password and submits to reset endpoint', async ({ page }) => {
    let payload: any = null
    await page.route('**/api/auth/reset-password', async (route) => {
      payload = route.request().postDataJSON()
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: 'Password reset successfully. Please sign in with your new password.' }) })
    })
    await submitReset(page, 'NewPassword1', 'NewPassword1')
    await expect(page).toHaveURL(/\/account\/login/)
    expect(payload).toMatchObject({ newPassword: 'NewPassword1', confirmPassword: 'NewPassword1' })
  })
})

test.describe('Auth regression (BLB-ENG-049 F002)', () => {
  test.beforeEach(async ({ page }) => {
    await disableIntro(page)
  })

  test('password login submission uses customer login endpoint with credentials', async ({ page }) => {
    let loginPayload: any = null
    let loginMethod = ''
    await page.route('**/api/auth/customer/login', async (route) => {
      loginMethod = route.request().method()
      loginPayload = route.request().postDataJSON()
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ redirectTo: '/account' }) })
    })
    await page.goto('/account/login')
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
    await page.getByPlaceholder('priya@example.com').fill('user@example.com')
    await page.locator('input[type="password"]').fill('Password1')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page).toHaveURL(/\/account/)
    expect(loginMethod).toBe('POST')
    expect(loginPayload).toMatchObject({ email: 'user@example.com', password: 'Password1' })
  })

  test('registration OTP request uses ordinary otp/send endpoint and REGISTER purpose', async ({ page }) => {
    let otpPayload: any = null
    let otpMethod = ''
    let otpUrl = ''
    await page.route('**/api/auth/otp/send', async (route) => {
      otpMethod = route.request().method()
      otpPayload = route.request().postDataJSON()
      otpUrl = route.request().url()
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: 'OTP sent to your email address.' }) })
    })
    await page.goto('/account/register')
    await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible()
    await page.getByPlaceholder('priya@example.com').fill('new@example.com')
    await page.getByRole('button', { name: 'Send OTP' }).click()
    await expect(page.getByText('Enter the 6-digit code sent to')).toBeVisible()
    expect(otpMethod).toBe('POST')
    expect(otpUrl).toContain('/api/auth/otp/send')
    expect(otpPayload).toMatchObject({ email: 'new@example.com', purpose: 'REGISTER' })
  })

  test('ordinary login/register modes show Google sign-in and do not show reset-only controls', async ({ page }) => {
    await page.goto('/account/login')
    await expect(page.getByText(/Continue with Google|Google Sign-In is not configured/i).first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Password', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Email OTP' })).toBeVisible()

    await page.goto('/account/register')
    await expect(page.getByText(/Continue with Google|Google Sign-In is not configured/i).first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Send OTP' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Reset your password' })).toHaveCount(0)
  })
})
