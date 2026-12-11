import { Suspense } from 'react'
import { CustomerAuthForm } from '@/components/customer/auth-form'

export default function CustomerRegisterPage() {
  return (
    <Suspense fallback={<div aria-busy="true" />}>
      <CustomerAuthForm mode="register" />
    </Suspense>
  )
}