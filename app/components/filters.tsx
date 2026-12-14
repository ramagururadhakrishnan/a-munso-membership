'use client'

import { todayLocalISO } from '@/lib/dates'
import { Button, Field, Input, Select } from './ui'

type QS = { get: (key: string) => string; set: (updates: Record<string, string>) => void }

/** Club/Core, department and active-status filters, stored in the URL. */
export function MemberFilters({ qs, departments }: { qs: QS; departments: string[] }) {
  return (
    <>
      <Field label="Type">
        <Select value={qs.get('type')} onChange={(e) => qs.set({ type: e.target.value })}>
          <option value="">Club + Core</option>
          <option value="club">Club</option>
          <option value="core">Core</option>
        </Select>
      </Field>
      <Field label="Department">
        <Select value={qs.get('dept')} onChange={(e) => qs.set({ dept: e.target.value })}>
          <option value="">All departments</option>
          {departments.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Status">
        {/* Empty value = active, so the default view hides deactivated members. */}
        <Select value={qs.get('status')} onChange={(e) => qs.set({ status: e.target.value })}>
          <option value="">Active</option>
          <option value="inactive">Inactive</option>
          <option value="all">All</option>
        </Select>
      </Field>
    </>
  )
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

function shiftDays(iso: string, days: number) {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(y, m - 1, d + days)
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

/** From / To date inputs plus quick presets, stored in the URL. */
export function DateRangeFilter({ qs }: { qs: QS }) {
  const from = qs.get('from')
  const to = qs.get('to')

  // Dates are computed in click handlers (not during render) so prerendering stays deterministic.
  function preset(kind: '30d' | 'year' | 'all') {
    const today = todayLocalISO()
    if (kind === 'all') qs.set({ from: '', to: '' })
    else if (kind === '30d') qs.set({ from: shiftDays(today, -30), to: today })
    else qs.set({ from: `${today.slice(0, 4)}-01-01`, to: `${today.slice(0, 4)}-12-31` })
  }

  return (
    <>
      <Field label="From">
        <Input type="date" value={from} max={to || undefined} onChange={(e) => qs.set({ from: e.target.value })} />
      </Field>
      <Field label="To">
        <Input type="date" value={to} min={from || undefined} onChange={(e) => qs.set({ to: e.target.value })} />
      </Field>
      <div className="col-span-full flex flex-wrap gap-2">
        <Button className="px-2.5 py-1 text-xs" onClick={() => preset('30d')}>
          Last 30 days
        </Button>
        <Button className="px-2.5 py-1 text-xs" onClick={() => preset('year')}>
          This calendar year
        </Button>
        <Button className="px-2.5 py-1 text-xs" onClick={() => preset('all')}>
          All time
        </Button>
      </div>
    </>
  )
}

export function formatRange(from: string, to: string) {
  if (!from && !to) return 'All time'
  if (from && to) return `${from} to ${to}`
  return from ? `From ${from}` : `Up to ${to}`
}
