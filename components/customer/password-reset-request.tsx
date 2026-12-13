'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'

/**
 * Customer password reset, steps 1 and 2:
 *   1. Request a reset OTP by email  -> POST /api/auth/forgot-password
 *   2. Verify the OTP               -> POST /api/auth/verify-reset-otp
 *
 * Step 2 also proves ownership: the backend sets an httpOnly, single-use
 * `otp-reset-token` cookie. Step 3 (choosing the new password) lives on
 * /account/reset-password, which posts to POST /api/auth/reset-password and
 * relies on that cookie. No OTP, token or password is kept in browser storage.
 */

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const OTP_LENGTH = 6
const RESEND_COOLDOWN_SECONDS = 60 // matches backend OTP_RESEND_COOLDOWN_MS
const GENERIC_SENT_MESSAGE =
  'If an account exists for this email, a verification code has been sent.'

type Step = 'email' | 'otp'

async function readJsonSafe(response: Response): Promise<unknown> {
  try {
    return await response.json()
  } catch {
    return null
  }
}

function messageFrom(data: unknown, fallback: string): string {
  const message = (data as { message?: unknown } | null)?.message
  return typeof message === 'string' && message.trim() ? message : fallback
}

export function PasswordResetRequest() {
  const router = useRouter()
  const [step, setStep] = useState<Step>('email')
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [emailError, setEmailError] = useState('')
  const [otpError, setOtpError] = useState('')
  const [notice, setNotice] = useState('')
  const [resendIn, setResendIn] = useState(0)
  const [hydrated, setHydrated] = useState(false)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    setHydrated(true)
    return () => {
      if (timer.current) clearInterval(timer.current)
    }
  }, [])

  function startResendCooldown(seconds: number) {
    const safe = Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : RESEND_COOLDOWN_SECONDS
    setResendIn(safe)
    if (timer.current) clearInterval(timer.current)
    timer.current = setInterval(() => {
      setResendIn((current) => {
        if (current <= 1) {
          if (timer.current) clearInterval(timer.current)
          timer.current = null
          return 0
        }
        return current - 1
      })
    }, 1000)
  }

  async function requestCode(target: string): Promise<boolean> {
    setError('')
    setEmailError('')

    const normalized = target.trim().toLowerCase()
    if (!EMAIL_PATTERN.test(normalized) || normalized.length > 254) {
      setEmailError('Enter a valid email address.')
      return false
    }

    setSubmitting(true)
    try {
      const response = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: normalized }),
      })
      const data = await readJsonSafe(response)

      if (response.status === 429) {
        const retryAfter = (data as { retryAfter?: unknown } | null)?.retryAfter
        if (typeof retryAfter === 'number' && retryAfter > 0) startResendCooldown(retryAfter)
        setError(
          messageFrom(data, 'Please wait before requesting another reset code.'),
        )
        return false
      }

      if (!response.ok) {
        // Never surface internal detail. The backend answers 200 for every
        // account state, so this branch is transport or server failure only.
        setError('We could not send the code. Please try again.')
        return false
      }

      setEmail(normalized)
      setNotice(messageFrom(data, GENERIC_SENT_MESSAGE))
      setStep('otp')
      setOtp('')
      setOtpError('')
      startResendCooldown(RESEND_COOLDOWN_SECONDS)
      return true
    } catch {
      setError('We could not reach the server. Check your connection and try again.')
      return false
    } finally {
      setSubmitting(false)
    }
  }

  async function handleRequestSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    await requestCode(email)
  }

  async function handleVerifySubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    setError('')
    setOtpError('')

    const code = otp.replace(/\D/g, '')
    if (code.length !== OTP_LENGTH) {
      setOtpError(`Enter the ${OTP_LENGTH}-digit code from your email.`)
      return
    }

    setSubmitting(true)
    try {
      const response = await fetch('/api/auth/verify-reset-otp', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otp: code }),
      })
      const data = await readJsonSafe(response)

      if (response.ok) {
        router.push('/account/reset-password')
        return
      }

      if (response.status === 401) {
        setOtpError('That code is not valid or has expired. Request a new code.')
        return
      }

      if (response.status === 429) {
        setError(messageFrom(data, 'Too many attempts. Please wait and try again.'))
        return
      }

      if (response.status === 400) {
        setOtpError('Enter the 6-digit code from your email.')
        return
      }

      setError('We could not verify the code. Please try again.')
    } catch {
      setError('We could not reach the server. Check your connection and try again.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleResend() {
    if (submitting || resendIn > 0) return
    const sent = await requestCode(email)
    if (sent) setOtpError('')
  }

  function changeEmail() {
    setStep('email')
    setOtp('')
    setOtpError('')
    setError('')
    setNotice('')
  }

  const busy = submitting

  return (
    <main className="mx-auto max-w-lg px-4 py-12 sm:px-6">
      <section className="rounded-[2rem] border border-border bg-card p-8 sm:p-10 shadow-sm">
        <p className="text-sm font-semibold text-primary tracking-wide uppercase">
          Bluebell Bakehouse
        </p>
        <h1 className="mt-2 text-3xl font-semibold text-primary tracking-tight">
          Reset your password
        </h1>

        <ol className="mt-5 flex items-center gap-3 text-xs font-medium text-muted-foreground">
          <li aria-current={step === 'email' ? 'step' : undefined} className={cn(step === 'email' && 'text-primary')}>
            1. Email
          </li>
          <li aria-hidden="true" className="h-px w-6 bg-border" />
          <li aria-current={step === 'otp' ? 'step' : undefined} className={cn(step === 'otp' && 'text-primary')}>
            2. Verify code
          </li>
          <li aria-hidden="true" className="h-px w-6 bg-border" />
          <li>3. New password</li>
        </ol>

        {step === 'email' ? (
          <>
            <p className="mt-4 text-sm text-muted-foreground leading-relaxed">
              Enter the email address on your account. We will send a 6-digit code to reset
              your password.
            </p>

            {error && (
              <div
                role="alert"
                className="mt-6 rounded-xl border border-destructive/30 bg-destructive/5 p-5 text-sm text-destructive shadow-sm"
              >
                {error}
              </div>
            )}

            <form
              onSubmit={handleRequestSubmit}
              className="mt-6 space-y-6"
              noValidate
              data-hydrated={hydrated ? 'true' : 'false'}
            >
              <div>
                <label htmlFor="reset-email" className="mb-2 block text-sm font-medium text-foreground">
                  Email address
                </label>
                <input
                  id="reset-email"
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  required
                  maxLength={254}
                  value={email}
                  disabled={busy}
                  aria-invalid={emailError ? true : undefined}
                  aria-describedby={emailError ? 'reset-email-error' : undefined}
                  onChange={(event) => {
                    setEmail(event.target.value)
                    if (emailError) setEmailError('')
                  }}
                  placeholder="you@example.com"
                  className={cn(
                    'mt-2 w-full rounded-xl border px-4 py-3.5 outline-none focus:ring-2',
                    emailError ? 'border-destructive focus:ring-destructive' : 'border-border focus:ring-caramel',
                  )}
                />
                {emailError && (
                  <p id="reset-email-error" className="mt-2 text-sm text-destructive">
                    {emailError}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={busy}
                aria-busy={busy}
                className="w-full rounded-xl bg-caramel px-6 py-4 font-semibold text-caramel-foreground shadow-sm hover:bg-caramel/90 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
              >
                {busy ? 'Sending…' : 'Send reset code'}
              </button>
            </form>
          </>
        ) : (
          <>
            <p className="mt-4 text-sm text-muted-foreground leading-relaxed">
              {notice}
            </p>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              Enter the code we sent to <span className="font-medium text-foreground">{email}</span>.
              The code expires shortly, so use it now.
            </p>

            {error && (
              <div
                role="alert"
                className="mt-6 rounded-xl border border-destructive/30 bg-destructive/5 p-5 text-sm text-destructive shadow-sm"
              >
                {error}
              </div>
            )}

            <form
              onSubmit={handleVerifySubmit}
              className="mt-6 space-y-6"
              noValidate
              data-hydrated={hydrated ? 'true' : 'false'}
            >
              <div>
                <label htmlFor="reset-otp" className="mb-2 block text-sm font-medium text-foreground">
                  6-digit code
                </label>
                <input
                  id="reset-otp"
                  name="otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]*"
                  maxLength={OTP_LENGTH}
                  required
                  value={otp}
                  disabled={busy}
                  aria-invalid={otpError ? true : undefined}
                  aria-describedby={otpError ? 'reset-otp-error' : undefined}
                  onChange={(event) => {
                    setOtp(event.target.value.replace(/\D/g, '').slice(0, OTP_LENGTH))
                    if (otpError) setOtpError('')
                  }}
                  placeholder="123456"
                  className={cn(
                    'mt-2 w-full rounded-xl border px-4 py-3.5 tracking-[0.4em] outline-none focus:ring-2',
                    otpError ? 'border-destructive focus:ring-destructive' : 'border-border focus:ring-caramel',
                  )}
                />
                {otpError && (
                  <p id="reset-otp-error" role="alert" className="mt-2 text-sm text-destructive">
                    {otpError}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={busy}
                aria-busy={busy}
                className="w-full rounded-xl bg-caramel px-6 py-4 font-semibold text-caramel-foreground shadow-sm hover:bg-caramel/90 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
              >
                {busy ? 'Verifying…' : 'Verify code'}
              </button>

              <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={busy || resendIn > 0}
                  className="font-medium text-caramel underline-offset-4 hover:underline disabled:opacity-60 disabled:no-underline disabled:cursor-not-allowed"
                >
                  {resendIn > 0 ? `Send a new code in ${resendIn}s` : 'Send a new code'}
                </button>
                <button
                  type="button"
                  onClick={changeEmail}
                  disabled={busy}
                  className="font-medium text-muted-foreground underline-offset-4 hover:underline disabled:opacity-60"
                >
                  Use a different email
                </button>
              </div>
            </form>
          </>
        )}

        <p className="mt-8 text-sm text-muted-foreground text-center">
          Remember your password?{' '}
          <Link
            className="font-medium text-caramel underline-offset-4 hover:underline"
            href="/account/login"
          >
            Sign in
          </Link>
        </p>
      </section>
    </main>
  )
}
