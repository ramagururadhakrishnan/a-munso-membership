'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import { loadAttendance, loadEvents, loadMembers, distinct } from '@/lib/data'
import { errorMessage } from '@/lib/fetch-all'
import { computeMemberStats, filterEventsByDate, type MemberStats } from '@/lib/stats'
import { downloadCsv, toCsv } from '@/lib/csv'
import { useQueryState } from '@/lib/use-query-state'
import type { Attendance, EventItem, Member } from '@/lib/types'
import AppShell from '@/app/components/app-shell'
import {
  ActiveChips,
  DatePill,
  MemberFilterPills,
  SearchBox,
  dateChip,
  formatRange,
  matchesMemberFilters,
  memberFilterChips,
} from '@/app/components/filters'
import { IconArrowDown, IconArrowUp, IconDownload, IconPrinter, IconUsers } from '@/app/components/icons'
import {
  Avatar,
  Button,
  EmptyState,
  ErrorState,
  InfoTip,
  KpiCard,
  MemberTypeBadge,
  PageHeader,
  Percent,
  ProgressBar,
  Skeleton,
  SkeletonRows,
  cx,
} from '@/app/components/ui'
import { DeptBars, TrendChart, type DeptRow, type TrendPoint } from './charts'

type SortKey = 'name' | 'department' | 'present' | 'absent' | 'excused' | 'percent'

const columns: { key: SortKey; label: string; numeric?: boolean; cls?: string }[] = [
  { key: 'name', label: 'Member' },
  { key: 'department', label: 'Department', cls: 'hidden lg:table-cell' },
  { key: 'present', label: 'Present', numeric: true, cls: 'hidden md:table-cell' },
  { key: 'absent', label: 'Absent', numeric: true, cls: 'hidden md:table-cell' },
  { key: 'excused', label: 'Excused', numeric: true, cls: 'hidden md:table-cell' },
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
  const router = useRouter()
  const tableRef = useRef<HTMLElement>(null)
  const [members, setMembers] = useState<Member[]>([])
  const [events, setEvents] = useState<EventItem[]>([])
  const [attendance, setAttendance] = useState<Attendance[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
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
        setError(null)
      })
      .catch((err) => !ignore && setError(errorMessage(err)))
      .finally(() => !ignore && setLoading(false))
    return () => {
      ignore = true
    }
  }, [reloadKey])

  const retry = useCallback(() => {
    setLoading(true)
    setReloadKey((k) => k + 1)
  }, [])

  const from = qs.get('from')
  const to = qs.get('to')
  const below = qs.get('below') === '50'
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

  // Stats for everyone matching the filters (KPIs and charts use this).
  const allStats = useMemo(
    () => computeMemberStats(filteredMembers, eventsInRange, attendance),
    [filteredMembers, eventsInRange, attendance]
  )

  // Table rows: optionally only those below 50%, then sorted.
  const stats = useMemo(() => {
    const rows = below ? allStats.filter((s) => s.percent !== null && s.percent < 50) : [...allStats]
    const dir = sort.desc ? -1 : 1
    return rows.sort((a, b) => {
      const av = sortValue(a, sort.key)
      const bv = sortValue(b, sort.key)
      if (av < bv) return -1 * dir
      if (av > bv) return 1 * dir
      return a.member.name.localeCompare(b.member.name)
    })
  }, [allStats, below, sort])

  const totals = useMemo(() => {
    const withPct = allStats.filter((s) => s.percent !== null)
    const avg = withPct.length
      ? Math.round((withPct.reduce((sum, s) => sum + (s.percent ?? 0), 0) / withPct.length) * 10) / 10
      : null
    const atRisk = withPct.filter((s) => (s.percent ?? 0) < 50).length
    return { avg, atRisk }
  }, [allStats])

  // Chart data, scoped to the same filtered members and date range.
  const trend = useMemo<TrendPoint[]>(() => {
    const ids = new Set(filteredMembers.map((m) => m.id))
    const byEvent = new Map<string, { present: number; marked: number }>()
    for (const a of attendance) {
      if (!ids.has(a.member_id)) continue
      const c = byEvent.get(a.event_id) ?? { present: 0, marked: 0 }
      c.marked++
      if (a.status === 'present') c.present++
      byEvent.set(a.event_id, c)
    }
    return [...eventsInRange]
      .filter((e) => byEvent.has(e.id))
      .sort((a, b) => a.event_date.localeCompare(b.event_date))
      .map((e) => {
        const c = byEvent.get(e.id)!
        return { id: e.id, title: e.title, date: e.event_date, ...c, value: Math.round((c.present / c.marked) * 1000) / 10 }
      })
  }, [attendance, eventsInRange, filteredMembers])

  const deptRows = useMemo<DeptRow[]>(() => {
    const groups = new Map<string, number[]>()
    for (const s of allStats) {
      if (s.percent === null) continue
      const d = s.member.department?.trim() || 'No department'
      groups.set(d, [...(groups.get(d) ?? []), s.percent])
    }
    return [...groups.entries()]
      .map(([dept, v]) => ({ dept, members: v.length, avg: Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 }))
      .sort((a, b) => b.avg - a.avg || a.dept.localeCompare(b.dept))
  }, [allStats])

  function toggleSort(key: SortKey) {
    setSort((s) => (s.key === key ? { key, desc: !s.desc } : { key, desc: key !== 'name' && key !== 'department' }))
  }

  function toggleBelow() {
    qs.set({ below: below ? '' : '50' })
    if (!below) tableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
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

  const chips = [
    ...(search ? [{ key: 'q', label: `“${search}”`, onRemove: () => setSearch('') }] : []),
    ...memberFilterChips(qs),
    ...dateChip(qs),
    ...(below ? [{ key: 'below', label: 'Below 50%', onRemove: () => qs.set({ below: '' }) }] : []),
  ]
  const clearAll = () => {
    setSearch('')
    qs.set({ type: '', dept: '', status: '', from: '', to: '', below: '' })
  }

  return (
    <AppShell>
      <PageHeader
        eyebrow="Performance"
        title="Dashboard"
        description={
          <>
            <span className="no-print">Attendance for {formatRange(from, to).toLowerCase()}</span>
            <span className="print-only">
              A-MUNSO attendance report · {formatRange(from, to)} · {stats.length} members
            </span>
          </>
        }
        actions={
          <>
            <Button onClick={exportCsv} disabled={loading || stats.length === 0}>
              <IconDownload size={16} /> Export CSV
            </Button>
            <Button onClick={() => window.print()} disabled={loading}>
              <IconPrinter size={16} /> Print / PDF
            </Button>
          </>
        }
      />

      {/* Compact filter bar */}
      <div className="no-print space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <SearchBox value={search} onChange={setSearch} placeholder="Search members" className="w-full sm:w-60" />
          <MemberFilterPills qs={qs} departments={departments} />
          <DatePill qs={qs} />
        </div>
        <ActiveChips chips={chips} onClearAll={clearAll} />
      </div>

      {error && <ErrorState message={error} onRetry={retry} />}

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {loading ? (
          Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-[118px] rounded-xl" />)
        ) : (
          <>
            <KpiCard
              emphasis
              label="Average attendance"
              value={<Percent value={totals.avg} />}
              hint={`${allStats.length} member${allStats.length === 1 ? '' : 's'}`}
            />
            <KpiCard label="Events held" value={eventsInRange.length} hint={formatRange(from, to)} />
            <KpiCard label="Members" value={allStats.length} hint="matching filters" />
            <KpiCard
              label="Below 50%"
              value={totals.atRisk}
              hint={below ? 'Showing these members · tap to clear' : 'Tap to see who needs follow-up'}
              onClick={toggleBelow}
              active={below}
            />
          </>
        )}
      </div>

      {/* Charts */}
      <div className="grid gap-3 lg:grid-cols-5">
        {loading ? (
          <>
            <Skeleton className="h-[300px] rounded-xl lg:col-span-3" />
            <Skeleton className="h-[300px] rounded-xl lg:col-span-2" />
          </>
        ) : (
          <>
            <div className="lg:col-span-3">
              <TrendChart points={trend} />
            </div>
            <div className="lg:col-span-2">
              <DeptBars rows={deptRows} />
            </div>
          </>
        )}
      </div>

      {/* Members table */}
      <section ref={tableRef} className="scroll-mt-20 overflow-hidden rounded-xl border border-line bg-surface shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <h2 className="font-serif text-xl">{below ? 'Members below 50%' : 'Members'}</h2>
          <InfoTip label="How is this calculated?">
            A member&rsquo;s attendance is the number of events they attended divided by the number of events held in
            the selected period. Excused and unmarked events count as not attended.
          </InfoTip>
        </div>
        {loading ? (
          <SkeletonRows />
        ) : stats.length === 0 ? (
          <EmptyState icon={<IconUsers />} title={members.length ? 'No members match' : 'No members yet'}>
            {members.length ? (
              <>
                Try removing a filter.{' '}
                <button onClick={clearAll} className="font-medium text-accent hover:underline">
                  Clear filters
                </button>
              </>
            ) : (
              <>
                Add your roster on the{' '}
                <Link href="/members" className="font-medium text-accent hover:underline">
                  Members
                </Link>{' '}
                page.
              </>
            )}
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-sunken text-xs text-muted">
                <tr>
                  {columns.map((c) => {
                    const active = sort.key === c.key
                    return (
                      <th
                        key={c.key}
                        aria-sort={active ? (sort.desc ? 'descending' : 'ascending') : undefined}
                        className={cx('px-4 py-2.5 font-medium', c.numeric && 'text-right', c.cls)}
                      >
                        <button
                          onClick={() => toggleSort(c.key)}
                          className={cx('inline-flex items-center gap-1 hover:text-ink', active && 'text-ink')}
                        >
                          {c.label}
                          {active && (sort.desc ? <IconArrowDown size={12} /> : <IconArrowUp size={12} />)}
                        </button>
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {stats.map((s) => (
                  <tr
                    key={s.member.id}
                    onClick={(e) => {
                      if (!(e.target as HTMLElement).closest('a')) router.push(memberLink(s.member.id))
                    }}
                    className="cursor-pointer transition-colors hover:bg-sunken/60"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={s.member.name} core={s.member.member_type === 'core'} />
                        <div className="min-w-0">
                          <Link href={memberLink(s.member.id)} className="font-medium text-ink hover:text-accent hover:underline">
                            {s.member.name}
                          </Link>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                            <MemberTypeBadge type={s.member.member_type} />
                            <span className="tabular-nums">{s.member.roll_no}</span>
                            {!s.member.is_active && <span>· inactive</span>}
                          </div>
                          <p className="mt-0.5 text-xs text-muted md:hidden">
                            {s.present} of {s.eventsHeld} attended
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="hidden px-4 py-3 text-muted lg:table-cell">{s.member.department ?? '—'}</td>
                    <td className="hidden px-4 py-3 text-right tabular-nums md:table-cell">{s.present}</td>
                    <td className="hidden px-4 py-3 text-right tabular-nums md:table-cell">{s.absent}</td>
                    <td className="hidden px-4 py-3 text-right tabular-nums md:table-cell">{s.excused}</td>
                    <td className="w-32 px-4 py-3 sm:w-52">
                      <ProgressBar value={s.percent} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AppShell>
  )
}
