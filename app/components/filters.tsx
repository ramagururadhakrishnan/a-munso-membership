'use client'

import { todayLocalISO } from '@/lib/dates'
import { IconCalendar, IconChevronDown, IconSearch, IconX } from './icons'
import { Button, Field, Input, Popover, cx } from './ui'

type QS = { get: (key: string) => string; set: (updates: Record<string, string>) => void }

/* -------------------------------------------------------------- Primitives */

const pillClass =
  'h-9 appearance-none rounded-full border border-line bg-surface pl-3.5 pr-8 text-sm text-ink transition-colors hover:border-line-strong focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25'

/** Native <select> styled as a pill (keeps mobile pickers and keyboard support). */
export function PillSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
}) {
  return (
    <span className="relative inline-flex">
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cx(pillClass, value && 'border-accent/60 bg-accent-soft text-accent')}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <IconChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
    </span>
  )
}

export function SearchBox({
  value,
  onChange,
  placeholder,
  className,
}: {
  value: string
  onChange: (v: string) => void
  placeholder: string
  className?: string
}) {
  return (
    <span className={cx('relative block', className)}>
      <IconSearch size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
      <input
        type="search"
        aria-label={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-9 w-full rounded-full border border-line bg-surface pl-9 pr-3 text-sm text-ink placeholder:text-muted/80 hover:border-line-strong focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
      />
    </span>
  )
}

export type Chip = { key: string; label: string; onRemove: () => void }

/** Active filters as removable chips, plus "Clear all". */
export function ActiveChips({ chips, onClearAll }: { chips: Chip[]; onClearAll?: () => void }) {
  if (chips.length === 0) return null
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Active filters">
      {chips.map((c) => (
        <span
          key={c.key}
          className="inline-flex items-center gap-1 rounded-full border border-line bg-sunken py-1 pl-3 pr-1 text-xs font-medium text-ink"
        >
          {c.label}
          <button
            onClick={c.onRemove}
            aria-label={`Remove filter: ${c.label}`}
            className="rounded-full p-1 text-muted hover:bg-line hover:text-ink"
          >
            <IconX size={12} />
          </button>
        </span>
      ))}
      {onClearAll && chips.length > 1 && (
        <button onClick={onClearAll} className="text-xs font-medium text-accent hover:underline">
          Clear all
        </button>
      )}
    </div>
  )
}

/* ------------------------------------------------------- Member filters */

export const TYPE_LABEL: Record<string, string> = { club: 'Club', core: 'Core' }
export const STATUS_LABEL: Record<string, string> = { inactive: 'Inactive', all: 'Active + inactive' }

/** Club/Core, department and status pills, stored in the URL. */
export function MemberFilterPills({ qs, departments }: { qs: QS; departments: string[] }) {
  return (
    <>
      <PillSelect
        label="Member type"
        value={qs.get('type')}
        onChange={(v) => qs.set({ type: v })}
        options={[
          { value: '', label: 'Club + Core' },
          { value: 'club', label: 'Club' },
          { value: 'core', label: 'Core' },
        ]}
      />
      <PillSelect
        label="Department"
        value={qs.get('dept')}
        onChange={(v) => qs.set({ dept: v })}
        options={[{ value: '', label: 'All departments' }, ...departments.map((d) => ({ value: d, label: d }))]}
      />
      {/* Empty value = active, so the default view hides deactivated members. */}
      <PillSelect
        label="Status"
        value={qs.get('status')}
        onChange={(v) => qs.set({ status: v })}
        options={[
          { value: '', label: 'Active' },
          { value: 'inactive', label: 'Inactive' },
          { value: 'all', label: 'Active + inactive' },
        ]}
      />
    </>
  )
}

/** Chips for whichever member filters are set. */
export function memberFilterChips(qs: QS): Chip[] {
  const chips: Chip[] = []
  const type = qs.get('type')
  const dept = qs.get('dept')
  const status = qs.get('status')
  if (type) chips.push({ key: 'type', label: TYPE_LABEL[type] ?? type, onRemove: () => qs.set({ type: '' }) })
  if (dept) chips.push({ key: 'dept', label: dept, onRemove: () => qs.set({ dept: '' }) })
  if (status) chips.push({ key: 'status', label: STATUS_LABEL[status] ?? status, onRemove: () => qs.set({ status: '' }) })
  return chips
}

/** Apply the URL member filters to a list of members. */
export function matchesMemberFilters(
  m: { member_type: string; department: string | null; is_active: boolean },
  get: (key: string) => string
) {
  const type = get('type')
  const dept = get('dept')
  const status = get('status')
  if (type && m.member_type !== type) return false
  if (dept && (m.department ?? '').trim() !== dept) return false
  if (status === '' && !m.is_active) return false
  if (status === 'inactive' && m.is_active) return false
  return true
}

/* ------------------------------------------------------------ Date range */

function shiftDays(iso: string, days: number) {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(y, m - 1, d + days)
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "2026-10-12" → "12 Oct 2026" (no Date parsing, so no timezone drift). */
export function formatDate(iso: string, withYear = true) {
  const [y, m, d] = iso.split('-').map(Number)
  if (!y || !m || !d) return iso
  return `${d} ${MONTHS[m - 1]}${withYear ? ` ${y}` : ''}`
}

export function formatRange(from: string, to: string) {
  if (!from && !to) return 'All time'
  if (from && to) return `${formatDate(from)} – ${formatDate(to)}`
  return from ? `From ${formatDate(from)}` : `Until ${formatDate(to)}`
}

/** Date-range pill with a popover holding presets and from/to inputs. */
export function DatePill({ qs }: { qs: QS }) {
  const from = qs.get('from')
  const to = qs.get('to')
  const set = Boolean(from || to)

  // Dates are computed in click handlers, not during render, so prerendering stays deterministic.
  function preset(kind: '30d' | 'year' | 'all') {
    const today = todayLocalISO()
    if (kind === 'all') qs.set({ from: '', to: '' })
    else if (kind === '30d') qs.set({ from: shiftDays(today, -30), to: today })
    else qs.set({ from: `${today.slice(0, 4)}-01-01`, to: `${today.slice(0, 4)}-12-31` })
  }

  return (
    <Popover
      label="Date range"
      trigger={({ open, toggle }) => (
        <button
          onClick={toggle}
          aria-expanded={open}
          className={cx(
            'inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-sm transition-colors',
            set ? 'border-accent/60 bg-accent-soft text-accent' : 'border-line bg-surface text-ink hover:border-line-strong'
          )}
        >
          <IconCalendar size={15} />
          {formatRange(from, to)}
          <IconChevronDown size={14} className="text-muted" />
        </button>
      )}
    >
      {(close) => (
        <div className="w-72 space-y-3 p-2">
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                ['30d', 'Last 30 days'],
                ['year', 'This year'],
                ['all', 'All time'],
              ] as const
            ).map(([k, label]) => (
              <Button
                key={k}
                size="sm"
                onClick={() => {
                  preset(k)
                  close()
                }}
              >
                {label}
              </Button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="From">
              <Input type="date" value={from} max={to || undefined} onChange={(e) => qs.set({ from: e.target.value })} />
            </Field>
            <Field label="To">
              <Input type="date" value={to} min={from || undefined} onChange={(e) => qs.set({ to: e.target.value })} />
            </Field>
          </div>
        </div>
      )}
    </Popover>
  )
}

export function dateChip(qs: QS): Chip[] {
  const from = qs.get('from')
  const to = qs.get('to')
  return from || to ? [{ key: 'date', label: formatRange(from, to), onRemove: () => qs.set({ from: '', to: '' }) }] : []
}

/* Temporary aliases while pages move over (removed at the end). */
export const MemberFilters = MemberFilterPills
export const DateRangeFilter = DatePill
