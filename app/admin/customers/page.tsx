'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { withAdminAuth } from '@/components/admin/admin-auth'
import AdminLayout from '@/components/admin/admin-layout'

type Customer = {
  id: string
  name: string
  email?: string
  phone?: string
  active: boolean
  createdAt: string
  updatedAt: string
}

type Pagination = {
  page: number
  limit: number
  total: number
  totalPages: number
}

function AdminCustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([])
  const [loading, setLoading] = useState(true)
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  })

  async function fetchCustomers() {
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '20',
      })
      if (search.trim()) params.set('search', search.trim())

      const response = await fetch(`/api/admin/customers?${params.toString()}`, {
        cache: 'no-store',
        credentials: 'include',
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.message || 'Unable to fetch customers')
      }
      setCustomers(Array.isArray(data.customers) ? data.customers : [])
      setPagination(data.pagination ?? {
        page,
        limit: 20,
        total: Array.isArray(data.customers) ? data.customers.length : 0,
        totalPages: 1,
      })
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load customers')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchCustomers()
    }, search ? 300 : 0)
    return () => window.clearTimeout(timer)
  }, [page, search])

  async function toggleActive(customer: Customer) {
    setUpdatingId(customer.id)
    setError('')
    try {
      const response = await fetch(`/api/admin/customers/${customer.id}/active`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !customer.active }),
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.message || 'Unable to update customer')
      }
      setCustomers((current) =>
        current.map((item) =>
          item.id === customer.id
            ? { ...item, active: data.customer.active }
            : item,
        ),
      )
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update customer')
    } finally {
      setUpdatingId(null)
    }
  }

  function submitSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPage(1)
  }

  return (
    <AdminLayout>
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <p className="text-sm font-medium text-primary">Bluebell Bakehouse Admin</p>
        <Link href="/admin" className="mt-2 inline-block text-sm text-muted-foreground hover:underline">
          ← Back to Dashboard
        </Link>
        <div className="mt-3 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-3xl font-bold text-primary">Customers</h1>
            <p className="mt-2 text-muted-foreground">
              Search registered customers and control account access.
            </p>
          </div>
          <form onSubmit={submitSearch} className="grid gap-1.5 text-sm font-medium sm:w-80">
            <label htmlFor="admin-customer-search">Search customers</label>
            <div className="flex gap-2">
              <input
                id="admin-customer-search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Name, email or phone"
                className="h-11 min-w-0 flex-1 rounded-lg border border-border bg-white px-3 font-normal outline-none focus:ring-2 focus:ring-primary"
              />
              <button type="submit" className="rounded-lg border border-border px-3 text-sm">
                Search
              </button>
            </div>
          </form>
          <Link
            href="/"
            className="rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-muted sm:ml-4"
          >
            View Store
          </Link>
        </div>

        {error && (
          <div role="alert" className="mt-6 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            {error}
          </div>
        )}

        {loading ? (
          <div className="mt-8 rounded-xl border border-border p-10 text-center">
            Loading customers...
          </div>
        ) : customers.length === 0 ? (
          <div className="mt-8 rounded-xl border border-border p-10 text-center shadow-sm">
            <h2 className="text-xl font-semibold text-primary">
              {pagination.total === 0 ? 'No customers yet' : 'No matching customers'}
            </h2>
            <p className="mt-2 text-muted-foreground">
              {pagination.total === 0
                ? 'Registered customer accounts will appear here.'
                : 'Try a different name, email or phone number.'}
            </p>
          </div>
        ) : (
          <div className="mt-8 divide-y divide-border rounded-xl border border-border bg-white shadow-sm">
            {customers.map((customer) => (
              <article key={customer.id} className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-5">
                <div className="lg:col-span-2">
                  <h2 className="font-semibold text-primary">{customer.name}</h2>
                  {customer.email && (
                    <a className="mt-1 block text-sm text-muted-foreground hover:underline" href={`mailto:${customer.email}`}>
                      {customer.email}
                    </a>
                  )}
                  {customer.phone && (
                    <a className="mt-1 block text-sm text-muted-foreground hover:underline" href={`tel:${customer.phone}`}>
                      {customer.phone}
                    </a>
                  )}
                </div>
                <div className="text-sm">
                  <span className="block text-muted-foreground">Status</span>
                  <span className={`mt-1 inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${customer.active ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
                    {customer.active ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <div className="text-sm">
                  <span className="block text-muted-foreground">Joined</span>
                  <span className="mt-1 block font-medium text-primary">
                    {new Date(customer.createdAt).toLocaleDateString('en-IN')}
                  </span>
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    disabled={updatingId === customer.id}
                    onClick={() => void toggleActive(customer)}
                    className={`rounded-lg border px-3 py-2 text-sm font-medium disabled:opacity-60 ${customer.active ? 'border-destructive/30 text-destructive' : 'border-green-300 text-green-700'}`}
                  >
                    {updatingId === customer.id
                      ? 'Saving…'
                      : customer.active
                        ? 'Deactivate'
                        : 'Activate'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}

        {!loading && pagination.totalPages > 1 && (
          <div className="mt-6 flex items-center justify-between">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              className="rounded-lg border border-border px-4 py-2 text-sm disabled:opacity-50"
            >
              Previous
            </button>
            <span className="text-sm text-muted-foreground">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <button
              type="button"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((current) => current + 1)}
              className="rounded-lg border border-border px-4 py-2 text-sm disabled:opacity-50"
            >
              Next
            </button>
          </div>
        )}
      </div>
    </AdminLayout>
  )
}

export default withAdminAuth(AdminCustomersPage)
