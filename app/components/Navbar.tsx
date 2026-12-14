'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'

export default function Navbar() {
  const pathname = usePathname()
  const router = useRouter()
  const supabase = createClient()

  async function handleSignOut() {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  return (
    <header className="border-b border-zinc-200 bg-white">
      <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">
        <div className="flex items-center gap-6">
          <span className="font-semibold text-zinc-900">A-MUNSO Tracker</span>
          <nav className="flex gap-4 text-sm">
            <Link
              href="/events"
              className={
                pathname.startsWith('/events')
                  ? 'font-medium text-blue-600'
                  : 'text-zinc-600 hover:text-zinc-900'
              }
            >
              Events
            </Link>
            <Link
              href="/members"
              className={
                pathname.startsWith('/members')
                  ? 'font-medium text-blue-600'
                  : 'text-zinc-600 hover:text-zinc-900'
              }
            >
              Members
            </Link>
          </nav>
        </div>

        <button
          onClick={handleSignOut}
          className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm text-zinc-700 hover:bg-zinc-100"
        >
          Sign out
        </button>
      </div>
    </header>
  )
}