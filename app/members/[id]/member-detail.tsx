'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import { loadAttendance, loadEvents } from '@/lib/data'
import { errorMessage } from '@/lib/fetch-all'
import { computeMemberStats, filterEventsByDate } from '@/lib/stats'
import { downloadCsv, slugify, toCsv } from '@/lib/csv'
import { useQueryState } from '@/lib/use-query-state'
import type { Attendance, AttendanceStatus, EventItem, Member } from '@/lib/types'
import { DateRangeFilter, formatRange } from '@/app/components/filters'
import { Badge, Button, Card, ErrorText, MemberTypeBadge, Percent, StatTile } from '@/app/components/ui'
import { PageShell } from '@/app/components/app-shell'

const statusTone: Record<AttendanceStatus, 'present' | 'absent' | 'excused'> = {
  present: 'present',
  absent: 'absent',
  excused: 'excused',
}

export default function MemberDetail() {
  const { id } = useParams<{ id: string }>()
  const qs = useQueryState()
  const [member, setMember] = useState<Member | null>(null)
  const [events, setEvents] = useState<EventItem[]>([])
  const [attendance, setAttendance] = useState<Attendance[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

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
      })
      .catch((err) => !ignore && setError(errorMessage(err)))
      .finally(() => !ignore && setLoading(false))
    return () => {
      ignore = true
    }
  }, [id])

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
    <PageShell
      actions={
        member && (
          <>
            <Button onClick={exportCsv}>Export CSV</Button>
            <Button onClick={() => window.print()}>Print / PDF</Button>
          </>
        )
      }
    >
      <Link href={backHref} className="no-print text-sm text-blue-600 hover:underline">
        ← Back to Dashboard
      </Link>

      <ErrorText>{error}</ErrorText>

      {loading ? (
        <p className="text-sm text-zinc-500">Loading member...</p>
      ) : !member ? (
        <p className="text-sm text-red-600">Member not found.</p>
      ) : (
        <>
          <div>
            <h1 className="text-2xl font-semibold">{member.name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-zinc-500">
              <MemberTypeBadge type={member.member_type} />
              {member.department && <span>{member.department}</span>}
              {member.roll_no && <span>· {member.roll_no}</span>}
              {member.email && <span>· {member.email}</span>}
              {!member.is_active && <Badge>Inactive</Badge>}
            </div>
            <p className="print-only mt-1 text-sm text-zinc-600">Period: {formatRange(from, to)}</p>
          </div>

          <Card className="no-print grid gap-3 p-4 sm:grid-cols-2">
            <DateRangeFilter qs={qs} />
          </Card>

          {stats && (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatTile label="Attendance" value={<Percent value={stats.percent} />} hint={formatRange(from, to)} />
              <StatTile label="Present" value={stats.present} hint={`of ${stats.eventsHeld} events`} />
              <StatTile label="Absent" value={stats.absent} />
              <StatTile label="Excused / not marked" value={`${stats.excused} / ${stats.unmarked}`} />
            </div>
          )}

          <Card className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-600">
                <tr>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Event</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {eventsInRange.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-zinc-500">
                      No events in this period.
                    </td>
                  </tr>
                ) : (
                  eventsInRange.map((e) => {
                    const status = statusByEvent.get(e.id)
                    return (
                      <tr key={e.id}>
                        <td className="whitespace-nowrap px-4 py-3 tabular-nums text-zinc-600">{e.event_date}</td>
                        <td className="px-4 py-3">
                          <Link href={`/events/${e.id}`} className="font-medium hover:underline">
                            {e.title}
                          </Link>
                          {e.mandatory && (
                            <span className="ml-2">
                              <Badge tone="gold">Mandatory</Badge>
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-zinc-600">{e.category}</td>
                        <td className="px-4 py-3">
                          {status ? (
                            <Badge tone={statusTone[status]}>{status}</Badge>
                          ) : (
                            <span className="text-xs text-zinc-400">Not marked</span>
                          )}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </Card>
        </>
      )}
    </PageShell>
  )
}
