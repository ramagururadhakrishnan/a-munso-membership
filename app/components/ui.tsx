'use client'

import { useEffect, useRef, type ComponentProps, type ReactNode } from 'react'
import Navbar from './Navbar'

export function cx(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(' ')
}

export function PageShell({
  title,
  actions,
  children,
  wide,
}: {
  title?: ReactNode
  actions?: ReactNode
  children: ReactNode
  wide?: boolean
}) {
  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900">
      <Navbar />
      <main className={cx('mx-auto space-y-5 px-4 py-6', wide ? 'max-w-6xl' : 'max-w-4xl')}>
        {(title || actions) && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            {title && <h1 className="text-2xl font-semibold">{title}</h1>}
            {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
          </div>
        )}
        {children}
      </main>
    </div>
  )
}

const buttonVariants = {
  primary: 'border-blue-600 bg-blue-600 text-white hover:bg-blue-700',
  secondary: 'border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100',
  danger: 'border-red-600 bg-red-600 text-white hover:bg-red-700',
  ghost: 'border-transparent bg-transparent text-zinc-600 hover:bg-zinc-100',
}

export function Button({
  variant = 'secondary',
  className,
  type = 'button',
  ...props
}: ComponentProps<'button'> & { variant?: keyof typeof buttonVariants }) {
  return (
    <button
      type={type}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50',
        buttonVariants[variant],
        className
      )}
      {...props}
    />
  )
}

const fieldClass =
  'w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20'

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cx(fieldClass, className)} {...props} />
}

export function Select({ className, ...props }: ComponentProps<'select'>) {
  return <select className={cx(fieldClass, className)} {...props} />
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-zinc-600">{label}</span>
      {children}
    </label>
  )
}

export function Card({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cx('rounded-lg border border-zinc-200 bg-white', className)} {...props} />
}

export function Badge({ tone = 'zinc', children }: { tone?: 'zinc' | 'blue' | 'purple' | 'amber' | 'emerald' | 'red'; children: ReactNode }) {
  const tones = {
    zinc: 'bg-zinc-100 text-zinc-700',
    blue: 'bg-blue-100 text-blue-700',
    purple: 'bg-purple-100 text-purple-700',
    amber: 'bg-amber-100 text-amber-800',
    emerald: 'bg-emerald-100 text-emerald-800',
    red: 'bg-red-100 text-red-700',
  }
  return <span className={cx('inline-block rounded-full px-2 py-0.5 text-xs font-medium', tones[tone])}>{children}</span>
}

export function MemberTypeBadge({ type }: { type: 'club' | 'core' }) {
  return <Badge tone={type === 'core' ? 'purple' : 'blue'}>{type === 'core' ? 'Core' : 'Club'}</Badge>
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null
  return (
    <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
      {children}
    </p>
  )
}

export function StatTile({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <Card className="p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-zinc-500">{hint}</p>}
    </Card>
  )
}

/** Percentage with a colour cue: green ≥ 75, amber ≥ 50, red below. */
export function Percent({ value }: { value: number | null }) {
  if (value === null) return <span className="text-zinc-400">—</span>
  const tone = value >= 75 ? 'text-emerald-700' : value >= 50 ? 'text-amber-700' : 'text-red-700'
  return <span className={cx('font-medium tabular-nums', tone)}>{value}%</span>
}

/** Modal built on <dialog>, which handles focus trapping and Esc for free. */
export function Modal({
  open,
  onClose,
  title,
  error,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  /** Shown inside the dialog: the page behind it is covered while it is open. */
  error?: string | null
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-lg p-0 shadow-xl backdrop:bg-black/40"
    >
      {open && (
        <div className="space-y-4 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">{title}</h2>
            <Button variant="ghost" onClick={onClose} aria-label="Close" className="px-2 py-1">
              ✕
            </Button>
          </div>
          <ErrorText>{error}</ErrorText>
          {children}
        </div>
      )}
    </dialog>
  )
}

export function LoadingFallback({ label = 'Loading...' }: { label?: string }) {
  return <div className="min-h-screen bg-zinc-50 px-4 py-6 text-sm text-zinc-500">{label}</div>
}
