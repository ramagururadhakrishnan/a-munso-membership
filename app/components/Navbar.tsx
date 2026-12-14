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
    <header className="no-print border-b border-zinc-200 bg-white">
      {/* Phones: brand + sign out on top, tabs on a full-width second row. */}
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2.5">
        <Link href="/dashboard" className="shrink-0 font-semibold text-zinc-900">
          A-MUNSO Tracker
        </Link>
        <nav className="order-last flex w-full gap-1 text-sm sm:order-none sm:w-auto sm:flex-1">
          {links.map((l) => {
            const active = pathname === l.href || pathname.startsWith(`${l.href}/`)
            return (
              <Link
                key={l.href}
                href={l.href}
                className={
                  'flex-1 rounded-md px-2.5 py-1.5 text-center sm:flex-none ' +
                  (active
                    ? 'bg-blue-50 font-medium text-blue-700'
                    : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900')
                }
              >
                {l.label}
              </Link>
            )
          })}
        </nav>

        <button
          onClick={handleSignOut}
          className="ml-auto shrink-0 rounded-md border border-zinc-300 px-3 py-1.5 text-sm text-zinc-700 hover:bg-zinc-100"
        >
          Sign out
        </button>
      </div>
    </header>
  )
}
