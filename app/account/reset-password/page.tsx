'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { cn } from '@/lib/utils'

const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d).+$/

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

export default function ResetPasswordPage() {
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [fieldError, setFieldError] = useState('')
  const [sessionExpired, setSessionExpired] = useState(false)
  const [done, setDone] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    setHydrated(true)
  }, [])

  async function handleReset(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    setError('')
    setFieldError('')

    if (newPassword.length < 8 || newPassword.length > 72) {
      setFieldError('Use 8 to 72 characters.')
      return
    }

    if (!PASSWORD_PATTERN.test(newPassword)) {
      setFieldError('Include at least one letter and one number.')
      return
    }

    if (newPassword !== confirmPassword) {
      setFieldError('The two passwords do not match.')
      return
    }

    setSubmitting(true)
    try {
      const response = await fetch('/api/auth/reset-password', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newPassword, confirmPassword }),
      })
      const data = await readJsonSafe(response)

      if (response.ok) {
        setNewPassword('')
        setConfirmPassword('')
        setDone(true)
        return
      }

      if (response.status === 401) {
        setSessionExpired(true)
        setError(
          messageFrom(
            data,
            'Your reset session has expired. Please request a new code.',
          ),
        )
        return
      }

      if (response.status === 429) {
        setError(messageFrom(data, 'Too many attempts. Please wait and try again.'))
        return
      }

      if (response.status === 400) {
        setFieldError(
          messageFrom(data, 'Please provide a valid password.'),
        )
        return
      }

      setError('We could not reset your password. Please try again.')
    } catch {
      setError('We could not reach the server. Check your connection and try again.')
    } finally {
      setSubmitting(false)
    }
  }

  if (done) {
    return (
      <main className="mx-auto max-w-lg px-4 py-12 sm:px-6">
        <section className="rounded-[2rem] border border-border bg-card p-8 sm:p-10 shadow-sm">
          <p className="text-sm font-semibold text-primary tracking-wide uppercase">
            Bluebell Bakehouse
          </p>
          <h1 className="mt-2 text-3xl font-semibold text-primary tracking-tight">
            Password updated
          </h1>
          <p role="status" className="mt-3 text-sm text-muted-foreground leading-relaxed">
            Your password has been changed. Any other signed-in sessions were ended. You can now
            sign in with your new password.
          </p>
          <Link
            href="/account/login"
            className="mt-8 inline-flex w-full items-center justify-center rounded-xl bg-caramel px-6 py-4 font-semibold text-caramel-foreground shadow-sm transition-colors hover:bg-caramel/90"
          >
            Sign in
          </Link>
        </section>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-lg px-4 py-12 sm:px-6">
      <section className="rounded-[2rem] border border-border bg-card p-8 sm:p-10 shadow-sm">
        <p className="text-sm font-semibold text-primary tracking-wide uppercase">
          Bluebell Bakehouse
        </p>
        <h1 className="mt-2 text-3xl font-semibold text-primary tracking-tight">
          Reset your password
        </h1>
        <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
          Choose a new password. Your reset code has already been verified.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-6 rounded-xl border border-destructive/30 bg-destructive/5 p-5 text-sm text-destructive shadow-sm"
          >
            <p>{error}</p>
            {sessionExpired && (
              <Link
                href="/account/forgot-password"
                className="mt-3 inline-block font-medium text-caramel underline underline-offset-4"
              >
                Request a new code
              </Link>
            )}
          </div>
        )}

        <form
          onSubmit={handleReset}
          className="mt-8 space-y-6"
          noValidate
          data-hydrated={hydrated ? 'true' : 'false'}
        >
          <div>
            <label htmlFor="new-password" className="mb-2 block text-sm font-medium text-foreground">
              New password
            </label>
            <div className="relative">
              <input
                id="new-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                minLength={8}
                maxLength={72}
                value={newPassword}
                disabled={submitting}
                aria-invalid={fieldError ? true : undefined}
                aria-describedby={fieldError ? 'new-password-error' : 'new-password-hint'}
                onChange={(event) => setNewPassword(event.target.value)}
                placeholder="••••••••"
                className={cn(
                  'mt-2 w-full rounded-xl border px-4 py-3.5 pr-16 outline-none focus:ring-2',
                  fieldError ? 'border-destructive focus:ring-destructive' : 'border-border focus:ring-caramel',
                )}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-3.5 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
            <p id="new-password-hint" className="mt-2 text-xs text-muted-foreground">
              8 to 72 characters, with at least one letter and one number.
            </p>
          </div>

          <div>
            <label htmlFor="confirm-password" className="mb-2 block text-sm font-medium text-foreground">
              Confirm password
            </label>
            <input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              maxLength={72}
              value={confirmPassword}
              disabled={submitting}
              aria-invalid={fieldError ? true : undefined}
              aria-describedby={fieldError ? 'new-password-error' : undefined}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="••••••••"
              className={cn(
                'mt-2 w-full rounded-xl border px-4 py-3.5 outline-none focus:ring-2',
                fieldError ? 'border-destructive focus:ring-destructive' : 'border-border focus:ring-caramel',
              )}
            />
            {fieldError && (
              <p id="new-password-error" role="alert" className="mt-2 text-sm text-destructive">
                {fieldError}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            aria-busy={submitting}
            className="w-full rounded-xl bg-caramel px-6 py-4 font-semibold text-caramel-foreground shadow-sm hover:bg-caramel/90 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
          >
            {submitting ? 'Resetting…' : 'Reset password'}
          </button>
        </form>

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
