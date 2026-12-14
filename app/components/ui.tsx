'use client'

import Link from 'next/link'
import {
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react'
import type { MemberType } from '@/lib/types'
import { IconAlert, IconInfo, IconMore, IconRefresh, IconX } from './icons'

export function cx(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(' ')
}

/* ------------------------------------------------------------------ Buttons */

const buttonVariants = {
  primary: 'border-transparent bg-accent text-accent-ink hover:bg-accent-hover',
  secondary: 'border-line bg-surface text-ink hover:bg-sunken',
  ghost: 'border-transparent bg-transparent text-muted hover:bg-sunken hover:text-ink',
  danger: 'border-transparent bg-absent text-white hover:opacity-90 dark:text-navy',
}
const buttonSizes = {
  sm: 'h-8 px-2.5 text-xs gap-1.5',
  md: 'h-10 px-3.5 text-sm gap-2',
  lg: 'h-12 px-5 text-base gap-2',
}
type ButtonStyle = { variant?: keyof typeof buttonVariants; size?: keyof typeof buttonSizes }

export function buttonClass({ variant = 'secondary', size = 'md' }: ButtonStyle = {}, className?: string) {
  return cx(
    'inline-flex shrink-0 items-center justify-center rounded-md border font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50',
    buttonVariants[variant],
    buttonSizes[size],
    className
  )
}

export function Button({ variant, size, className, type = 'button', ...props }: ComponentProps<'button'> & ButtonStyle) {
  return <button type={type} className={buttonClass({ variant, size }, className)} {...props} />
}

export function LinkButton({ variant, size, className, ...props }: ComponentProps<typeof Link> & ButtonStyle) {
  return <Link className={buttonClass({ variant, size }, className)} {...props} />
}

export function IconButton({
  label,
  className,
  children,
  ...props
}: ComponentProps<'button'> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx(
        'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-sunken hover:text-ink',
        className
      )}
      {...props}
    >
      {children}
    </button>
  )
}

/* ------------------------------------------------------------------- Inputs */

export const fieldClass =
  'h-10 w-full rounded-md border border-line bg-surface px-3 text-sm text-ink placeholder:text-muted/80 transition-colors hover:border-line-strong focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25'

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cx(fieldClass, className)} {...props} />
}

export function Select({ className, ...props }: ComponentProps<'select'>) {
  return <select className={cx(fieldClass, 'pr-8', className)} {...props} />
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  const hintId = useId()
  const control =
    hint && isValidElement<{ 'aria-describedby'?: string }>(children)
      ? cloneElement(children, { 'aria-describedby': hintId })
      : children
  return (
    <div className="space-y-1.5">
      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-muted">{label}</span>
        {control}
      </label>
      {hint && (
        <p id={hintId} className="text-xs text-muted">
          {hint}
        </p>
      )}
    </div>
  )
}

/* ----------------------------------------------------------------- Surfaces */

export function Card({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cx('rounded-xl border border-line bg-surface shadow-card', className)} {...props} />
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  back,
}: {
  eyebrow?: ReactNode
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  back?: ReactNode
}) {
  return (
    <header className="space-y-3">
      {back && <div className="no-print">{back}</div>}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          {eyebrow && (
            <p className="mb-1 text-xs font-semibold uppercase tracking-[0.14em] text-gold-ink">{eyebrow}</p>
          )}
          <h1 className="font-serif text-3xl font-medium leading-tight text-ink sm:text-[2.5rem]">{title}</h1>
          {description && <div className="mt-1.5 text-sm text-muted">{description}</div>}
        </div>
        {actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  )
}

/* ------------------------------------------------------------------- Badges */

const badgeTones = {
  neutral: 'bg-sunken text-muted',
  accent: 'bg-accent-soft text-accent',
  gold: 'bg-gold-soft text-gold-ink',
  present: 'bg-present-soft text-present',
  absent: 'bg-absent-soft text-absent',
  excused: 'bg-excused-soft text-excused',
}

export function Badge({ tone = 'neutral', children }: { tone?: keyof typeof badgeTones; children: ReactNode }) {
  return (
    <span
      className={cx(
        'inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold leading-4 tracking-wide',
        badgeTones[tone]
      )}
    >
      {children}
    </span>
  )
}

export function MemberTypeBadge({ type }: { type: MemberType }) {
  return <Badge tone={type === 'core' ? 'gold' : 'accent'}>{type === 'core' ? 'Core' : 'Club'}</Badge>
}

/* --------------------------------------------------------------- Data marks */

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] ?? '?').slice(0, 2)
  return letters.toUpperCase()
}

export function Avatar({ name, core, size = 'md' }: { name: string; core?: boolean; size?: 'sm' | 'md' | 'lg' }) {
  const sizes = { sm: 'h-7 w-7 text-[10px]', md: 'h-9 w-9 text-xs', lg: 'h-14 w-14 text-lg' }
  return (
    <span
      aria-hidden
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-full bg-navy font-semibold tracking-wide text-navy-ink dark:bg-line',
        core && 'ring-2 ring-gold ring-offset-2 ring-offset-surface',
        sizes[size]
      )}
    >
      {initials(name)}
    </span>
  )
}

/** Attendance tone: ≥75 good, ≥50 watch, below needs follow-up. */
export function percentTone(value: number | null) {
  if (value === null) return 'none' as const
  return value >= 75 ? ('present' as const) : value >= 50 ? ('excused' as const) : ('absent' as const)
}

const toneText = { present: 'text-present', excused: 'text-excused', absent: 'text-absent', none: 'text-muted' }
const toneFill = { present: 'bg-present', excused: 'bg-excused', absent: 'bg-absent', none: 'bg-line' }

export function Percent({ value }: { value: number | null }) {
  if (value === null) return <span className="text-muted">—</span>
  return <span className={cx('font-semibold tabular-nums', toneText[percentTone(value)])}>{value}%</span>
}

/** Percentage with a thin bar. The number is always shown, so colour is never the only cue. */
export function ProgressBar({ value, className }: { value: number | null; className?: string }) {
  const tone = percentTone(value)
  return (
    <div className={cx('flex items-center gap-3', className)}>
      <div
        className="h-1.5 min-w-12 flex-1 overflow-hidden rounded-full bg-sunken"
        role="progressbar"
        aria-valuenow={value ?? 0}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className={cx('h-full rounded-full', toneFill[tone])} style={{ width: `${value ?? 0}%` }} />
      </div>
      <span className="w-12 text-right text-sm">
        <Percent value={value} />
      </span>
    </div>
  )
}

/** Stacked present / excused / absent / unmarked bar with 2px gaps. */
export function StatusBar({
  present,
  absent,
  excused,
  total,
  className,
}: {
  present: number
  absent: number
  excused: number
  /** Roster size; anything unmarked shows as the empty track. */
  total?: number
  className?: string
}) {
  const sum = Math.max(total ?? 0, present + absent + excused)
  const label = `${present} present, ${excused} excused, ${absent} absent${
    sum > present + absent + excused ? `, ${sum - present - absent - excused} not marked` : ''
  }`
  if (sum === 0) return <div className={cx('h-2 rounded-full bg-sunken', className)} aria-label="No attendance yet" />
  const seg = (n: number, cls: string) =>
    n > 0 && <div className={cx('h-full rounded-[3px]', cls)} style={{ flexGrow: n, flexBasis: 0 }} />
  return (
    <div className={cx('flex h-2 gap-[2px] overflow-hidden rounded-full bg-sunken', className)} role="img" aria-label={label} title={label}>
      {seg(present, 'bg-present')}
      {seg(excused, 'bg-excused')}
      {seg(absent, 'bg-absent')}
      {sum > present + absent + excused && (
        <div className="h-full" style={{ flexGrow: sum - present - absent - excused, flexBasis: 0 }} />
      )}
    </div>
  )
}

export function KpiCard({
  label,
  value,
  hint,
  onClick,
  active,
  emphasis,
}: {
  label: string
  value: ReactNode
  hint?: ReactNode
  onClick?: () => void
  active?: boolean
  emphasis?: boolean
}) {
  const body = (
    <>
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className={cx('mt-1 font-serif font-medium leading-none tabular-nums text-ink', emphasis ? 'text-5xl' : 'text-4xl')}>
        {value}
      </p>
      {hint && <p className="mt-2 text-xs text-muted">{hint}</p>}
    </>
  )
  const cls = cx(
    'flex flex-col items-start justify-start rounded-xl border bg-surface p-4 text-left shadow-card sm:p-5',
    active ? 'border-accent ring-2 ring-accent/20' : 'border-line',
    emphasis && 'border-t-2 border-t-gold'
  )
  return onClick ? (
    <button onClick={onClick} aria-pressed={active} className={cx(cls, 'transition-colors hover:border-accent')}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  )
}

/* ------------------------------------------------------------------- States */

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('skeleton', className)} aria-hidden />
}

export function SkeletonRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="divide-y divide-line" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3.5">
          <Skeleton className="h-9 w-9 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-40" />
            <Skeleton className="h-3 w-24" />
          </div>
          <Skeleton className="h-3 w-24" />
        </div>
      ))}
    </div>
  )
}

export function EmptyState({
  icon,
  title,
  children,
  action,
}: {
  icon?: ReactNode
  title: string
  children?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      {icon && <div className="mb-3 rounded-full bg-sunken p-3 text-muted">{icon}</div>}
      <p className="font-serif text-xl text-ink">{title}</p>
      {children && <div className="mt-1 max-w-sm text-sm text-muted">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-xl border border-absent/30 bg-absent-soft px-4 py-3 text-sm text-absent">
      <IconAlert size={18} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="font-medium">Something went wrong</p>
        <p className="mt-0.5 break-words opacity-90">{message}</p>
      </div>
      {onRetry && (
        <Button size="sm" onClick={onRetry} className="text-ink">
          <IconRefresh size={14} /> Retry
        </Button>
      )}
    </div>
  )
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null
  return (
    <p role="alert" className="flex items-start gap-2 rounded-md bg-absent-soft px-3 py-2 text-sm text-absent">
      <IconAlert size={16} className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  )
}

/* ------------------------------------------------------- Tooltip & popovers */

/** Close a popover on outside pointer-down or Escape. */
function useDismiss(open: boolean, close: () => void, ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close()
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, close, ref])
}

/** "?"-style help: opens on hover, focus or tap. */
export function InfoTip({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLSpanElement>(null)
  const id = useId()
  const close = useCallback(() => setOpen(false), [])
  useDismiss(open, close, ref)
  return (
    <span ref={ref} className="relative inline-flex" onMouseEnter={() => setOpen(true)} onMouseLeave={close}>
      <button
        type="button"
        aria-describedby={open ? id : undefined}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        onFocus={() => setOpen(true)}
        onBlur={close}
        className="inline-flex items-center gap-1 rounded text-xs text-muted underline decoration-dotted underline-offset-4 hover:text-ink"
      >
        <IconInfo size={14} /> {label}
      </button>
      {open && (
        <span
          id={id}
          role="tooltip"
          className="absolute bottom-full left-0 z-40 mb-2 w-72 rounded-lg border border-line bg-surface p-3 text-xs leading-relaxed text-ink shadow-pop"
        >
          {children}
        </span>
      )}
    </span>
  )
}

export function Popover({
  trigger,
  children,
  align = 'left',
  label,
}: {
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode
  children: (close: () => void) => ReactNode
  align?: 'left' | 'right'
  label: string
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const close = useCallback(() => setOpen(false), [])
  useDismiss(open, close, ref)
  return (
    <div ref={ref} className="relative">
      {trigger({ open, toggle: () => setOpen((o) => !o) })}
      {open && (
        <div
          role="dialog"
          aria-label={label}
          className={cx(
            'absolute top-full z-40 mt-2 min-w-56 rounded-xl border border-line bg-surface p-2 shadow-pop',
            align === 'right' ? 'right-0' : 'left-0'
          )}
        >
          {children(close)}
        </div>
      )}
    </div>
  )
}

export type MenuItem = { label: string; icon?: ReactNode; onSelect: () => void; danger?: boolean; disabled?: boolean }

/** ⋯ overflow menu. Arrow keys move between items, Escape closes. */
export function Menu({ label, items }: { label: string; items: MenuItem[] }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const close = useCallback(() => setOpen(false), [])
  useDismiss(open, close, ref)

  useEffect(() => {
    if (open) ref.current?.querySelector<HTMLButtonElement>('[role=menuitem]')?.focus()
  }, [open])

  const focusTrigger = () => ref.current?.querySelector<HTMLButtonElement>('button[aria-haspopup]')?.focus()

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape' && open) {
      focusTrigger()
      close()
      return
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const els = [...(ref.current?.querySelectorAll<HTMLButtonElement>('[role=menuitem]:not(:disabled)') ?? [])]
    const i = els.indexOf(document.activeElement as HTMLButtonElement)
    els[(i + (e.key === 'ArrowDown' ? 1 : -1) + els.length) % els.length]?.focus()
  }

  return (
    <div ref={ref} className="relative" onKeyDown={onKeyDown}>
      <IconButton label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <IconMore />
      </IconButton>
      {open && (
        <div role="menu" className="absolute right-0 top-full z-40 mt-1 w-44 rounded-lg border border-line bg-surface p-1 shadow-pop">
          {items.map((item) => (
            <button
              key={item.label}
              role="menuitem"
              disabled={item.disabled}
              onClick={() => {
                // Return focus to the trigger first so any dialog opened by the
                // item hands focus back here when it closes.
                focusTrigger()
                close()
                item.onSelect()
              }}
              className={cx(
                'flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm hover:bg-sunken focus:bg-sunken focus:outline-none disabled:opacity-50',
                item.danger ? 'text-absent' : 'text-ink'
              )}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------- Drawer & dialogs */

function useDialog(open: boolean) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return ref
}

/** Side drawer (full width on phones). Built on <dialog> for focus trap + Esc. */
export function Drawer({
  open,
  onClose,
  title,
  description,
  error,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  error?: string | null
  children: ReactNode
}) {
  const ref = useDialog(open)
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="drawer m-0 ml-auto h-dvh max-h-dvh w-full max-w-md border-l border-line bg-surface p-0 text-ink shadow-pop backdrop:bg-navy/40"
    >
      {open && (
        <div className="flex h-full flex-col">
          <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <h2 className="font-serif text-2xl">{title}</h2>
              {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
            </div>
            <IconButton label="Close" onClick={onClose}>
              <IconX />
            </IconButton>
          </div>
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
            <ErrorText>{error}</ErrorText>
            {children}
          </div>
        </div>
      )}
    </dialog>
  )
}

type ConfirmOptions = { title: string; body?: ReactNode; confirmLabel?: string; danger?: boolean }

/**
 * Promise-based confirmation dialog.
 * `const [confirm, dialog] = useConfirm()` → render {dialog}, then `if (await confirm({...}))`.
 */
export function useConfirm(): [(o: ConfirmOptions) => Promise<boolean>, ReactNode] {
  const [state, setState] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null)
  const ref = useDialog(state !== null)

  const confirm = useCallback(
    (o: ConfirmOptions) => new Promise<boolean>((resolve) => setState({ ...o, resolve })),
    []
  )
  const finish = (v: boolean) => {
    state?.resolve(v)
    setState(null)
  }

  const dialog = (
    <dialog
      ref={ref}
      onClose={() => state && finish(false)}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-line bg-surface p-0 text-ink shadow-pop backdrop:bg-navy/40"
    >
      {state && (
        <div className="space-y-4 p-6">
          <h2 className="font-serif text-2xl">{state.title}</h2>
          {state.body && <div className="text-sm text-muted">{state.body}</div>}
          <div className="flex justify-end gap-2 pt-2">
            <Button onClick={() => finish(false)} autoFocus>
              Cancel
            </Button>
            <Button variant={state.danger ? 'danger' : 'primary'} onClick={() => finish(true)}>
              {state.confirmLabel ?? 'Confirm'}
            </Button>
          </div>
        </div>
      )}
    </dialog>
  )
  return [confirm, dialog]
}

/* ------------------------------------------------------------------ Shells */

/** Static placeholder shown while a page's client view loads (no hooks). */
export function ShellSkeleton({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="min-h-dvh bg-canvas lg:pl-64" aria-busy="true" aria-label={label}>
      <div className="fixed inset-y-0 left-0 hidden w-64 bg-navy lg:block" />
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-10">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-72 rounded-xl" />
      </div>
    </div>
  )
}

export const LoadingFallback = ShellSkeleton
