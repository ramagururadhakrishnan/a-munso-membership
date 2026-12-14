'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import { loadAttendance, loadEvents } from '@/lib/data'
import { errorMessage } from '@/lib/fetch-all'
import { computeMemberStats, filterEventsByDate } from '@/lib/stats'
import { downloadCsv, slugify, toCsv } from '@/lib/csv'
import { useQueryState } from '@/lib/use-query-state'
import type { Attendance, AttendanceStatus, EventItem, Member } from '@/lib/types'
import AppShell from '@/app/components/app-shell'
import { ActiveChips, DatePill, dateChip, formatDate, formatRange } from '@/app/components/filters'
import { IconAlert, IconCalendar, IconChevronLeft, IconDownload, IconPrinter } from '@/app/components/icons'
import {
  Avatar,
  Badge,
  Button,
  EmptyState,
  ErrorState,
  InfoTip,
  KpiCard,
  MemberTypeBadge,
  Percent,
  Skeleton,
  SkeletonRows,
  cx,
} from '@/app/components/ui'

const statusMeta: Record<AttendanceStatus, { label: string; tone: 'present' | 'absent' | 'excused'; dot: string }> = {
  present: { label: 'Present', tone: 'present', dot: 'bg-present' },
  absent: { label: 'Absent', tone: 'absent', dot: 'bg-absent' },
  excused: { label: 'Excused', tone: 'excused', dot: 'bg-excused' },
}

export default function MemberDetail() {
  const { id } = useParams<{ id: string }>()
  const qs = useQueryState()
  const [member, setMember] = useState<Member | null>(null)
  const [events, setEvents] = useState<EventItem[]>([])
  const [attendance, setAttendance] = useState<Attendance[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let ignore = false
    const supabase = createClient()
    Promise.all([
      supabase.from('members').select('*').eq('id', id).maybeSingle(),
      loadEvents(supabase),
      loadAttendance(supabase, { memberId: id }),
    ])
      .then(([m, e, a]) => {
        if (ignore) return
        if (m.error) throw new Error(m.error.message)
        setMember(m.data)
        setEvents(e)
        setAttendance(a)
        setError(null)
      })
      .catch((err) => !ignore && setError(errorMessage(err)))
      .finally(() => !ignore && setLoading(false))
    return () => {
      ignore = true
    }
  }, [id, reloadKey])

  const retry = useCallback(() => {
    setLoading(true)
    setReloadKey((k) => k + 1)
  }, [])

  const from = qs.get('from')
  const to = qs.get('to')
  const eventsInRange = useMemo(() => filterEventsByDate(events, from, to), [events, from, to])
  const statusByEvent = useMemo(() => new Map(attendance.map((a) => [a.event_id, a.status])), [attendance])
  const stats = useMemo(
    () => (member ? computeMemberStats([member], eventsInRange, attendance)[0] : null),
    [member, eventsInRange, attendance]
  )

  function exportCsv() {
    if (!member) return
    const csv = toCsv(eventsInRange, [
      { header: 'Date', value: (e) => e.event_date },
      { header: 'Event', value: (e) => e.title },
      { header: 'Category', value: (e) => e.category },
      { header: 'Mandatory', value: (e) => (e.mandatory ? 'yes' : 'no') },
      { header: 'Status', value: (e) => statusByEvent.get(e.id) ?? 'not marked' },
    ])
    downloadCsv(`amunso-${slugify(member.name)}-history.csv`, csv)
  }

  const backHref = qs.queryString ? `/dashboard?${qs.queryString}` : '/dashboard'

  return (
    <AppShell>
      <Link href={backHref} className="no-print inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <IconChevronLeft size={16} /> Dashboard
      </Link>

      {error && <ErrorState message={error} onRetry={retry} />}

      {loading ? (
        <div className="space-y-4">
          <div className="flex items-center gap-4">
            <Skeleton className="h-14 w-14 rounded-full" />
            <Skeleton className="h-10 w-64" />
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-[118px] rounded-xl" />
            ))}
          </div>
          <div className="rounded-xl border border-line bg-surface">
            <SkeletonRows />
          </div>
        </div>
      ) : !member ? (
        !error && (
          <EmptyState icon={<IconAlert />} title="Member not found">
            They may have been removed.{' '}
            <Link href="/members" className="font-medium text-accent hover:underline">
              Back to members
            </Link>
          </EmptyState>
        )
      ) : (
        <>
          <header className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex min-w-0 items-center gap-4">
              <Avatar name={member.name} core={member.member_type === 'core'} size="lg" />
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold-ink">Member history</p>
                <h1 className="font-serif text-3xl leading-tight sm:text-4xl">{member.name}</h1>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
                  <MemberTypeBadge type={member.member_type} />
                  {!member.is_active && <Badge>Inactive</Badge>}
                  {member.department && <span>{member.department}</span>}
                  {member.roll_no && <span className="tabular-nums">· {member.roll_no}</span>}
                  {member.email && <span>· {member.email}</span>}
                </div>
              </div>
            </div>
            <div className="no-print flex flex-wrap gap-2">
              <Button onClick={exportCsv}>
                <IconDownload size={16} /> Export CSV
              </Button>
              <Button onClick={() => window.print()}>
                <IconPrinter size={16} /> Print / PDF
              </Button>
            </div>
          </header>
          <p className="print-only text-sm">Period: {formatRange(from, to)}</p>

          <div className="no-print flex flex-wrap items-center gap-2">
            <DatePill qs={qs} />
            <ActiveChips chips={dateChip(qs)} />
          </div>

          {stats && (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <KpiCard emphasis label="Attendance" value={<Percent value={stats.percent} />} hint={formatRange(from, to)} />
              <KpiCard label="Attended" value={stats.present} hint={`of ${stats.eventsHeld} events held`} />
              <KpiCard label="Absent" value={stats.absent} />
              <KpiCard label="Excused · not marked" value={`${stats.excused} · ${stats.unmarked}`} />
            </div>
          )}

          <section className="overflow-hidden rounded-xl border border-line bg-surface shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
              <h2 className="font-serif text-xl">Event history</h2>
              <InfoTip label="How is this calculated?">
                Attendance is the number of events attended divided by the number of events held in the selected
                period. Excused and unmarked events count as not attended.
              </InfoTip>
            </div>
            {eventsInRange.length === 0 ? (
              <EmptyState icon={<IconCalendar />} title="No events in this period">
                Choose a wider date range.
              </EmptyState>
            ) : (
              <ol className="relative">
                {eventsInRange.map((e, i) => {
                  const status = statusByEvent.get(e.id)
                  const meta = status ? statusMeta[status] : null
                  return (
                    <li key={e.id} className="relative flex gap-4 px-4 py-3">
                      {/* Timeline rail */}
                      <div className="relative flex w-3 shrink-0 justify-center" aria-hidden>
                        <span
                          className={cx(
                            'absolute w-px bg-line',
                            i === 0 ? 'top-1/2' : 'top-0',
                            i === eventsInRange.length - 1 ? 'bottom-1/2' : '-bottom-3'
                          )}
                        />
                        <span
                          className={cx(
                            'relative mt-1.5 h-3 w-3 rounded-full ring-4 ring-surface',
                            meta ? meta.dot : 'border-2 border-line-strong bg-surface'
                          )}
                        />
                      </div>
                      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-1">
                        <div className="min-w-0">
                          <Link href={`/events/${e.id}`} className="font-medium text-ink hover:text-accent hover:underline">
                            {e.title}
                          </Link>
                          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                            <span className="tabular-nums">{formatDate(e.event_date)}</span>
                            <span>· {e.category}</span>
                            {e.mandatory && <Badge tone="gold">Mandatory</Badge>}
                          </p>
                        </div>
                        {meta ? <Badge tone={meta.tone}>{meta.label}</Badge> : <span className="text-xs text-muted">Not marked</span>}
                      </div>
                    </li>
                  )
                })}
              </ol>
            )}
          </section>
        </>
      )}
    </AppShell>
  )
}
