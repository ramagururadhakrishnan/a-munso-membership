'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/utils/supabase/client'
import { loadAttendance, loadEvents, loadMembers, distinct } from '@/lib/data'
import { errorMessage } from '@/lib/fetch-all'
import { computeMemberStats, filterEventsByDate, type MemberStats } from '@/lib/stats'
import { downloadCsv, toCsv } from '@/lib/csv'
import { useQueryState } from '@/lib/use-query-state'
import type { Attendance, EventItem, Member } from '@/lib/types'
import { PageShell } from '@/app/components/app-shell'
import { DateRangeFilter, MemberFilters, formatRange, matchesMemberFilters } from '@/app/components/filters'
import {
  Button,
  Card,
  ErrorText,
  Field,
  Input,
  MemberTypeBadge,
  Percent,
  StatTile,
  cx,
} from '@/app/components/ui'

type SortKey = 'name' | 'department' | 'present' | 'absent' | 'excused' | 'percent'

const columns: { key: SortKey; label: string; numeric?: boolean; wideOnly?: boolean }[] = [
  { key: 'name', label: 'Member' },
  { key: 'department', label: 'Department', wideOnly: true },
  { key: 'present', label: 'Present', numeric: true },
  { key: 'absent', label: 'Absent', numeric: true, wideOnly: true },
  { key: 'excused', label: 'Excused', numeric: true, wideOnly: true },
  { key: 'percent', label: 'Attendance', numeric: true },
]

function sortValue(s: MemberStats, key: SortKey): string | number {
  switch (key) {
    case 'name':
      return s.member.name.toLowerCase()
    case 'department':
      return (s.member.department ?? '').toLowerCase()
    case 'percent':
      return s.percent ?? -1
    default:
      return s[key]
  }
}

export default function DashboardView() {
  const qs = useQueryState()
  const [members, setMembers] = useState<Member[]>([])
  const [events, setEvents] = useState<EventItem[]>([])
  const [attendance, setAttendance] = useState<Attendance[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'percent', desc: true })

  useEffect(() => {
    let ignore = false
    const supabase = createClient()
    Promise.all([loadMembers(supabase), loadEvents(supabase), loadAttendance(supabase)])
      .then(([m, e, a]) => {
        if (ignore) return
        setMembers(m)
        setEvents(e)
        setAttendance(a)
      })
      .catch((err) => !ignore && setError(errorMessage(err)))
      .finally(() => !ignore && setLoading(false))
    return () => {
      ignore = true
    }
  }, [])

  const from = qs.get('from')
  const to = qs.get('to')
  const departments = useMemo(() => distinct(members, (m) => m.department), [members])
  const eventsInRange = useMemo(() => filterEventsByDate(events, from, to), [events, from, to])

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase()
    return members.filter(
      (m) =>
        matchesMemberFilters(m, qs.get) &&
        (!q ||
          m.name.toLowerCase().includes(q) ||
          (m.roll_no ?? '').toLowerCase().includes(q) ||
          (m.email ?? '').toLowerCase().includes(q))
    )
  }, [members, qs.get, search])

  const stats = useMemo(() => {
    const rows = computeMemberStats(filteredMembers, eventsInRange, attendance)
    const dir = sort.desc ? -1 : 1
    return rows.sort((a, b) => {
      const av = sortValue(a, sort.key)
      const bv = sortValue(b, sort.key)
      if (av < bv) return -1 * dir
      if (av > bv) return 1 * dir
      return a.member.name.localeCompare(b.member.name)
    })
  }, [filteredMembers, eventsInRange, attendance, sort])

  const totals = useMemo(() => {
    const withPct = stats.filter((s) => s.percent !== null)
    const avg = withPct.length
      ? Math.round((withPct.reduce((sum, s) => sum + (s.percent ?? 0), 0) / withPct.length) * 10) / 10
      : null
    const atRisk = withPct.filter((s) => (s.percent ?? 0) < 50).length
    return { avg, atRisk, present: stats.reduce((n, s) => n + s.present, 0) }
  }, [stats])

  function toggleSort(key: SortKey) {
    setSort((s) => (s.key === key ? { key, desc: !s.desc } : { key, desc: key !== 'name' && key !== 'department' }))
  }

  function exportCsv() {
    const csv = toCsv(stats, [
      { header: 'Name', value: (s) => s.member.name },
      { header: 'Roll No', value: (s) => s.member.roll_no },
      { header: 'Email', value: (s) => s.member.email },
      { header: 'Type', value: (s) => s.member.member_type },
      { header: 'Department', value: (s) => s.member.department },
      { header: 'Active', value: (s) => (s.member.is_active ? 'yes' : 'no') },
      { header: 'Events Held', value: (s) => s.eventsHeld },
      { header: 'Present', value: (s) => s.present },
      { header: 'Absent', value: (s) => s.absent },
      { header: 'Excused', value: (s) => s.excused },
      { header: 'Not Marked', value: (s) => s.unmarked },
      { header: 'Attendance %', value: (s) => s.percent ?? '' },
    ])
    const range = from || to ? `_${from || 'start'}_to_${to || 'now'}` : ''
    downloadCsv(`amunso-performance${range}.csv`, csv)
  }

  const memberLink = (id: string) => {
    const params = new URLSearchParams()
    if (from) params.set('from', from)
    if (to) params.set('to', to)
    const q = params.toString()
    return q ? `/members/${id}?${q}` : `/members/${id}`
  }

  return (
    <PageShell
      wide
      title="Performance Dashboard"
      actions={
        <>
          <Button onClick={exportCsv} disabled={loading || stats.length === 0}>
            Export CSV
          </Button>
          <Button onClick={() => window.print()} disabled={loading}>
            Print / PDF
          </Button>
        </>
      }
    >
      <p className="print-only text-sm text-zinc-600">
        A-MUNSO attendance report: {formatRange(from, to)} · {stats.length} members
      </p>

      <Card className="no-print grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <Field label="Search">
          <Input placeholder="Name, roll no, email" value={search} onChange={(e) => setSearch(e.target.value)} />
        </Field>
        <MemberFilters qs={qs} departments={departments} />
        <div className="hidden lg:block" />
        <DateRangeFilter qs={qs} />
      </Card>

      <ErrorText>{error}</ErrorText>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Members" value={loading ? '…' : stats.length} hint="matching filters" />
        <StatTile label="Events held" value={loading ? '…' : eventsInRange.length} hint={formatRange(from, to)} />
        <StatTile
          label="Avg attendance"
          value={loading ? '…' : <Percent value={totals.avg} />}
          hint="present ÷ events held"
        />
        <StatTile label="Below 50%" value={loading ? '…' : totals.atRisk} hint="members needing follow-up" />
      </div>

      <Card className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-600">
            <tr>
              {columns.map((c) => (
                <th key={c.key} className={cx('px-4 py-3 font-medium', c.numeric && 'text-right', c.wideOnly && 'hidden sm:table-cell')}>
                  <button
                    onClick={() => toggleSort(c.key)}
                    className={cx('inline-flex items-center gap-1 hover:text-zinc-900', c.numeric && 'flex-row-reverse')}
                  >
                    {c.label}
                    <span className="text-xs text-zinc-400">
                      {sort.key === c.key ? (sort.desc ? '▼' : '▲') : ''}
                    </span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {loading ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-6 text-center text-zinc-500">
                  Loading attendance data...
                </td>
              </tr>
            ) : stats.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-6 text-center text-zinc-500">
                  No members match these filters.
                </td>
              </tr>
            ) : (
              stats.map((s) => (
                <tr key={s.member.id} className="hover:bg-zinc-50">
                  <td className="px-4 py-3">
                    <Link href={memberLink(s.member.id)} className="font-medium text-blue-700 hover:underline">
                      {s.member.name}
                    </Link>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-zinc-500">
                      <MemberTypeBadge type={s.member.member_type} />
                      {s.member.roll_no}
                      {!s.member.is_active && <span className="text-zinc-400">(inactive)</span>}
                    </div>
                  </td>
                  <td className="hidden px-4 py-3 text-zinc-600 sm:table-cell">{s.member.department ?? '—'}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{s.present}</td>
                  <td className="hidden px-4 py-3 text-right tabular-nums sm:table-cell">{s.absent}</td>
                  <td className="hidden px-4 py-3 text-right tabular-nums sm:table-cell">{s.excused}</td>
                  <td className="px-4 py-3 text-right">
                    <Percent value={s.percent} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>

      <p className="text-xs text-zinc-500">
        Attendance % = events attended ÷ events held in the selected range (same as the member_attendance_summary
        view). Excused and unmarked events count as not attended.
      </p>
    </PageShell>
  )
}
