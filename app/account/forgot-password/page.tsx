import { Suspense } from 'react'
import { CustomerAuthForm } from '@/components/customer/auth-form'

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={<div aria-busy="true" />}>
      <CustomerAuthForm mode="login" />
    </Suspense>
  )
}
