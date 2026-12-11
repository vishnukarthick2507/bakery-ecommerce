'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

type SavedAddress = {
  id: string
  label: string
  addressLine: string
  city: string
  pincode: string
  isDefault: boolean
}

export default function SavedAddressesPage() {
  const router = useRouter()
  const [addresses, setAddresses] = useState<SavedAddress[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [label, setLabel] = useState('Home')
  const [addressLine, setAddressLine] = useState('')
  const [city, setCity] = useState('')
  const [pincode, setPincode] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)

  async function loadAddresses() {
    const response = await fetch('/api/auth/addresses', {
      credentials: 'include',
      cache: 'no-store',
    })
    const data = await response.json()
    if (response.status === 401) {
      router.replace('/account/login')
      return
    }
    if (!response.ok) {
      throw new Error(data.message || 'Unable to load addresses.')
    }
    setAddresses(Array.isArray(data.addresses) ? data.addresses : [])
  }

  useEffect(() => {
    void loadAddresses()
      .catch((requestError) => {
        setError(requestError instanceof Error ? requestError.message : 'Unable to load addresses.')
      })
      .finally(() => setLoading(false))
  }, [])

  function resetForm() {
    setLabel('Home')
    setAddressLine('')
    setCity('')
    setPincode('')
    setEditingId(null)
  }

  function startEditing(address: SavedAddress) {
    setEditingId(address.id)
    setLabel(address.label)
    setAddressLine(address.addressLine)
    setCity(address.city)
    setPincode(address.pincode)
  }

  async function addAddress(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSaving(true)
    try {
      const response = await fetch(
        editingId ? `/api/auth/addresses/${editingId}` : '/api/auth/addresses',
        {
          method: editingId ? 'PATCH' : 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label: label.trim() || 'Address',
          addressLine: addressLine.trim(),
          city: city.trim(),
          pincode: pincode.trim(),
          isDefault: addresses.length === 0,
        }),
        },
      )
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.message || 'Unable to save address.')
      }
      await loadAddresses()
      resetForm()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to save address.')
    } finally {
      setSaving(false)
    }
  }

  async function setDefault(addressId: string) {
    setError('')
    try {
      const response = await fetch(`/api/auth/addresses/${addressId}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isDefault: true }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.message || 'Unable to update address.')
      await loadAddresses()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update address.')
    }
  }

  async function deleteAddress(addressId: string) {
    setError('')
    try {
      const response = await fetch(`/api/auth/addresses/${addressId}`, {
        method: 'DELETE',
        credentials: 'include',
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.message || 'Unable to delete address.')
      await loadAddresses()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to delete address.')
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-16 sm:px-6 lg:px-8">
      <Link href="/account" className="text-sm text-muted-foreground hover:underline">
        ← My account
      </Link>
      <h1 className="mt-3 text-3xl font-semibold text-primary">Saved addresses</h1>
      <p className="mt-2 text-muted-foreground">Save delivery locations for faster checkout.</p>

      {error && (
        <div role="alert" className="mt-6 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          {error}
        </div>
      )}

      <form onSubmit={addAddress} className="mt-8 grid gap-4 rounded-[2rem] border border-border bg-card p-6 sm:grid-cols-2">
        <div>
          <label htmlFor="saved-address-label" className="mb-2 block text-sm font-medium">Label</label>
          <input
            id="saved-address-label"
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            maxLength={30}
            className="w-full rounded-xl border border-border px-4 py-3"
          />
        </div>
        <div>
          <label htmlFor="saved-address-city" className="mb-2 block text-sm font-medium">City</label>
          <input
            id="saved-address-city"
            value={city}
            onChange={(event) => setCity(event.target.value)}
            required
            minLength={2}
            maxLength={100}
            className="w-full rounded-xl border border-border px-4 py-3"
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="saved-address-line" className="mb-2 block text-sm font-medium">Address</label>
          <textarea
            id="saved-address-line"
            value={addressLine}
            onChange={(event) => setAddressLine(event.target.value)}
            required
            minLength={3}
            maxLength={300}
            rows={3}
            className="w-full rounded-xl border border-border px-4 py-3"
          />
        </div>
        <div>
          <label htmlFor="saved-address-pincode" className="mb-2 block text-sm font-medium">Pincode</label>
          <input
            id="saved-address-pincode"
            value={pincode}
            onChange={(event) => setPincode(event.target.value)}
            required
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            className="w-full rounded-xl border border-border px-4 py-3"
          />
        </div>
        <div className="flex items-end">
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-caramel px-5 py-3 text-sm font-semibold text-caramel-foreground disabled:opacity-60"
          >
            {saving ? 'Saving…' : editingId ? 'Update address' : 'Save address'}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="ml-2 rounded-xl border border-border px-4 py-3 text-sm"
            >
              Cancel
            </button>
          )}
        </div>
      </form>

      <section className="mt-8 space-y-4">
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading addresses…</p>
        ) : addresses.length === 0 ? (
          <p className="rounded-xl border border-border p-6 text-sm text-muted-foreground">No saved addresses yet.</p>
        ) : (
          addresses.map((address) => (
            <article key={address.id} className="rounded-xl border border-border bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-semibold text-primary">{address.label}</h2>
                    {address.isDefault && (
                      <span className="rounded-full bg-champagne-gold/30 px-2 py-0.5 text-xs font-semibold">Default</span>
                    )}
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {address.addressLine}, {address.city} - {address.pincode}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => startEditing(address)}
                    className="rounded-lg border border-border px-3 py-2 text-sm"
                  >
                    Edit
                  </button>
                  {!address.isDefault && (
                    <button
                      type="button"
                      onClick={() => void setDefault(address.id)}
                      className="rounded-lg border border-border px-3 py-2 text-sm"
                    >
                      Make default
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void deleteAddress(address.id)}
                    className="rounded-lg border border-destructive/30 px-3 py-2 text-sm text-destructive"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </article>
          ))
        )}
      </section>
    </main>
  )
}
