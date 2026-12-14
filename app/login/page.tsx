'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import { Crest } from '@/app/components/app-shell'
import { Button, ErrorText, Field, Input } from '@/app/components/ui'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const router = useRouter()

  async function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    setLoading(true)

    const { error } = await createClient().auth.signInWithPassword({ email, password })

    if (error) {
      setError(error.message)
      setLoading(false)
      return
    }

    router.push('/dashboard')
    router.refresh()
  }

  return (
    <main className="grid min-h-dvh bg-canvas lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* Brand panel */}
      <section className="relative hidden flex-col justify-between overflow-hidden bg-navy p-12 text-navy-ink lg:flex">
        <div className="flex items-center gap-3">
          <Crest size={44} />
          <span className="font-serif text-2xl tracking-wide">A-MUNSO</span>
        </div>
        <div className="max-w-md">
          <div className="mb-6 h-px w-16 bg-gold" />
          <h1 className="font-serif text-5xl leading-[1.1]">
            The secretariat&rsquo;s
            <br />
            <em className="text-gold">record of attendance.</em>
          </h1>
          <p className="mt-5 text-navy-muted">
            Mark attendance at the venue, follow every delegate&rsquo;s participation, and export the year-end report.
          </p>
        </div>
        <p className="text-xs uppercase tracking-[0.2em] text-navy-muted">Model United Nations Society</p>
        {/* Quiet concentric rings, echoing the crest */}
        <svg aria-hidden className="pointer-events-none absolute -right-40 -top-40 opacity-[0.07]" width="520" height="520" viewBox="0 0 520 520">
          {[250, 200, 150, 100].map((r) => (
            <circle key={r} cx="260" cy="260" r={r} fill="none" stroke="currentColor" strokeWidth="1.5" />
          ))}
        </svg>
      </section>

      {/* Form */}
      <section className="flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 text-ink lg:hidden">
            <Crest size={40} />
            <span className="font-serif text-2xl">A-MUNSO Tracker</span>
          </div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold-ink">Admin sign-in</p>
          <h2 className="mt-1 font-serif text-4xl text-ink">Welcome back</h2>
          <p className="mt-2 text-sm text-muted">Sign in with your executive account.</p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-4">
            <Field label="Email">
              <Input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@amrita.edu"
                className="h-11"
              />
            </Field>
            <Field label="Password">
              <Input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-11"
              />
            </Field>
            <ErrorText>{error}</ErrorText>
            <Button type="submit" variant="primary" size="lg" disabled={loading} className="w-full">
              {loading ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>
          <p className="mt-8 text-xs text-muted">Accounts are created by the secretariat. Public sign-up is disabled.</p>
        </div>
      </section>
    </main>
  )
}
