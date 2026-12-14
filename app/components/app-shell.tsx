'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import type { ReactNode } from 'react'
import { createClient } from '@/utils/supabase/client'
import { setThemePref, useThemePref, type ThemePref } from '@/lib/theme'
import { IconCalendar, IconDashboard, IconLogout, IconMonitor, IconMoon, IconSun, IconUsers } from './icons'
import { cx } from './ui'

const NAV = [
  { href: '/dashboard', label: 'Dashboard', icon: IconDashboard },
  { href: '/events', label: 'Events', icon: IconCalendar },
  { href: '/members', label: 'Members', icon: IconUsers },
]

const THEMES: { value: ThemePref; label: string; icon: typeof IconSun }[] = [
  { value: 'light', label: 'Light', icon: IconSun },
  { value: 'dark', label: 'Dark', icon: IconMoon },
  { value: 'system', label: 'System', icon: IconMonitor },
]

/** The A-MUNSO roundel: a gold ring around a serif initial. */
export function Crest({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden className="shrink-0">
      <circle cx="20" cy="20" r="18.5" fill="none" stroke="var(--gold)" strokeWidth="1.5" />
      <circle cx="20" cy="20" r="15" fill="none" stroke="var(--gold)" strokeWidth="0.75" opacity="0.6" />
      <text x="20" y="26.5" textAnchor="middle" fontFamily="var(--font-serif)" fontSize="19" fill="currentColor">
        A
      </text>
    </svg>
  )
}

function useSignOut() {
  const router = useRouter()
  return async () => {
    await createClient().auth.signOut()
    router.push('/login')
    router.refresh()
  }
}

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`)
}

function ThemeSwitch() {
  const pref = useThemePref()
  return (
    <div role="radiogroup" aria-label="Colour theme" className="flex rounded-lg bg-white/5 p-1">
      {THEMES.map((t) => (
        <button
          key={t.value}
          role="radio"
          aria-checked={pref === t.value}
          title={t.label}
          onClick={() => setThemePref(t.value)}
          className={cx(
            'flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs transition-colors',
            pref === t.value ? 'bg-white/10 text-navy-ink' : 'text-navy-muted hover:text-navy-ink'
          )}
        >
          <t.icon size={14} />
          <span className="sr-only sm:not-sr-only">{t.label}</span>
        </button>
      ))}
    </div>
  )
}

/** Mobile: one button cycling light → dark → system. */
function ThemeCycle() {
  const pref = useThemePref()
  const i = THEMES.findIndex((t) => t.value === pref)
  const current = THEMES[i]
  const next = THEMES[(i + 1) % THEMES.length]
  return (
    <button
      onClick={() => setThemePref(next.value)}
      aria-label={`Theme: ${current.label}. Switch to ${next.label}`}
      className="inline-flex h-9 w-9 items-center justify-center rounded-md text-muted hover:bg-sunken hover:text-ink"
    >
      <current.icon size={18} />
    </button>
  )
}

export default function AppShell({
  children,
  hideTabs = false,
}: {
  children: ReactNode
  /** Hide the phone tab bar, e.g. on the attendance sheet, which has its own sticky bar. */
  hideTabs?: boolean
}) {
  const pathname = usePathname()
  const signOut = useSignOut()

  return (
    <div className="min-h-dvh bg-canvas lg:pl-64">
      {/* Desktop sidebar */}
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-navy text-navy-ink lg:flex">
        <Link href="/dashboard" className="flex items-center gap-3 px-6 pb-8 pt-7">
          <Crest />
          <span className="leading-tight">
            <span className="block font-serif text-xl tracking-wide">A-MUNSO</span>
            <span className="block text-[11px] font-medium uppercase tracking-[0.2em] text-navy-muted">Tracker</span>
          </span>
        </Link>
        <nav aria-label="Main" className="flex-1 space-y-1 px-3">
          {NAV.map((item) => {
            const active = isActive(pathname, item.href)
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cx(
                  'relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors',
                  active ? 'bg-white/10 font-medium text-navy-ink' : 'text-navy-muted hover:bg-white/5 hover:text-navy-ink'
                )}
              >
                {active && <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-gold" aria-hidden />}
                <item.icon size={18} />
                {item.label}
              </Link>
            )
          })}
        </nav>
        <div className="space-y-3 border-t border-white/10 p-4">
          <ThemeSwitch />
          <button
            onClick={signOut}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-navy-muted hover:bg-white/5 hover:text-navy-ink"
          >
            <IconLogout size={18} /> Sign out
          </button>
        </div>
      </aside>

      {/* Phone top bar */}
      <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-canvas/95 px-4 backdrop-blur-sm lg:hidden">
        <Link href="/dashboard" className="flex items-center gap-2 text-ink">
          <Crest size={28} />
          <span className="font-serif text-lg">A-MUNSO</span>
        </Link>
        <div className="flex items-center gap-1">
          <ThemeCycle />
          <button
            onClick={signOut}
            aria-label="Sign out"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md text-muted hover:bg-sunken hover:text-ink"
          >
            <IconLogout size={18} />
          </button>
        </div>
      </header>

      <main className={cx('mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 lg:px-10 lg:py-10', !hideTabs && 'pb-28 lg:pb-10')}>
        {children}
      </main>

      {/* Phone tab bar */}
      {!hideTabs && (
        <nav
          aria-label="Main"
          className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
        >
          {NAV.map((item) => {
            const active = isActive(pathname, item.href)
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cx(
                  'relative flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium',
                  active ? 'text-accent' : 'text-muted'
                )}
              >
                {active && <span className="absolute inset-x-8 top-0 h-0.5 rounded-full bg-gold" aria-hidden />}
                <item.icon size={22} />
                {item.label}
              </Link>
            )
          })}
        </nav>
      )}
    </div>
  )
}

/** Temporary wrapper matching the old PageShell API (removed at the end). */
export function PageShell({
  title,
  actions,
  children,
}: {
  title?: ReactNode
  actions?: ReactNode
  children: ReactNode
  wide?: boolean
}) {
  return (
    <AppShell>
      {(title || actions) && (
        <div className="flex flex-wrap items-end justify-between gap-3">
          {title && <h1 className="font-serif text-3xl font-medium sm:text-[2.5rem]">{title}</h1>}
          {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </AppShell>
  )
}
