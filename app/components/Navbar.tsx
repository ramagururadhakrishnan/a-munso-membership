'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'

const links = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/events', label: 'Events' },
  { href: '/members', label: 'Members' },
]

export default function Navbar() {
  const pathname = usePathname()
  const router = useRouter()

  async function handleSignOut() {
    await createClient().auth.signOut()
    router.push('/login')
    router.refresh()
  }

  return (
    <header className="no-print sticky top-0 z-20 border-b border-zinc-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-4 sm:gap-6">
          <Link href="/dashboard" className="shrink-0 font-semibold text-zinc-900">
            A-MUNSO<span className="hidden sm:inline"> Tracker</span>
          </Link>
          <nav className="flex gap-1 overflow-x-auto text-sm">
            {links.map((l) => {
              const active = pathname === l.href || pathname.startsWith(`${l.href}/`)
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  className={
                    active
                      ? 'rounded-md bg-blue-50 px-2.5 py-1.5 font-medium text-blue-700'
                      : 'rounded-md px-2.5 py-1.5 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
                  }
                >
                  {l.label}
                </Link>
              )
            })}
          </nav>
        </div>

        <button
          onClick={handleSignOut}
          className="shrink-0 rounded-md border border-zinc-300 px-3 py-1.5 text-sm text-zinc-700 hover:bg-zinc-100"
        >
          Sign out
        </button>
      </div>
    </header>
  )
}
