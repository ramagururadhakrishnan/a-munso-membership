'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import { loadAttendance } from '@/lib/data'
import { errorMessage, fetchAll } from '@/lib/fetch-all'
import { downloadCsv, slugify, toCsv } from '@/lib/csv'
import { ATTENDANCE_STATUSES, type AttendanceStatus as Status, type EventItem, type Member } from '@/lib/types'
import { Badge, Button, ErrorText, MemberTypeBadge, cx } from '@/app/components/ui'
import { PageShell } from '@/app/components/app-shell'

type SheetMember = Pick<Member, 'id' | 'name' | 'roll_no' | 'member_type' | 'department' | 'is_active'>
type View = 'all' | 'unmarked' | Status

const statusStyle: Record<Status, { active: string; label: string }> = {
  present: { active: 'border-emerald-600 bg-emerald-600 text-white', label: 'Present' },
  absent: { active: 'border-red-600 bg-red-600 text-white', label: 'Absent' },
  excused: { active: 'border-amber-500 bg-amber-500 text-white', label: 'Excused' },
}

export default function AttendanceSheet() {
  const { id: eventId } = useParams<{ id: string }>()

  const [event, setEvent] = useState<EventItem | null>(null)
  const [members, setMembers] = useState<SheetMember[]>([])
  const [statuses, setStatuses] = useState<Record<string, Status>>({})
  const [saving, setSaving] = useState<Record<string, boolean>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [view, setView] = useState<View>('all')
  const [bulkBusy, setBulkBusy] = useState(false)
  // Latest write per member, so a slow failed save can't undo a newer tap.
  const writeSeq = useRef<Record<string, number>>({})

  useEffect(() => {
    let ignore = false
    const supabase = createClient()
    Promise.all([
      supabase.from('events').select('*').eq('id', eventId).maybeSingle(),
      fetchAll<SheetMember>((from, to) =>
        supabase
          .from('members')
          .select('id, name, roll_no, member_type, department, is_active')
          .order('name')
          .order('id')
          .range(from, to)
      ),
      loadAttendance(supabase, { eventId }),
    ])
      .then(([ev, allMembers, att]) => {
        if (ignore) return
        if (ev.error) throw new Error(ev.error.message)
        const map: Record<string, Status> = {}
        for (const row of att) map[row.member_id] = row.status
        setEvent(ev.data)
        // Active members, plus inactive ones who already have a record for this event.
        setMembers(allMembers.filter((m) => m.is_active || map[m.id]))
        setStatuses(map)
      })
      .catch((err) => !ignore && setError(errorMessage(err)))
      .finally(() => !ignore && setLoading(false))
    return () => {
      ignore = true
    }
  }, [eventId])

  const counts = useMemo(() => {
    const c = { present: 0, absent: 0, excused: 0, unmarked: 0 }
    for (const m of members) {
      const s = statuses[m.id]
      if (s) c[s]++
      else c.unmarked++
    }
    return c
  }, [members, statuses])

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return members.filter((m) => {
      const s = statuses[m.id]
      if (view === 'unmarked' ? s : view !== 'all' && s !== view) return false
      return !q || m.name.toLowerCase().includes(q) || (m.roll_no ?? '').toLowerCase().includes(q)
    })
  }, [members, statuses, search, view])

  async function markStatus(memberId: string, status: Status) {
    const previous = statuses[memberId]
    if (previous === status) return
    const seq = (writeSeq.current[memberId] ?? 0) + 1
    writeSeq.current[memberId] = seq

    setError(null)
    setStatuses((prev) => ({ ...prev, [memberId]: status }))
    setSaving((prev) => ({ ...prev, [memberId]: true }))

    const { error } = await createClient()
      .from('attendance')
      .upsert({ event_id: eventId, member_id: memberId, status }, { onConflict: 'event_id,member_id' })

    if (writeSeq.current[memberId] !== seq) return // a newer tap owns this row now
    setSaving((prev) => ({ ...prev, [memberId]: false }))
    if (error) {
      const name = members.find((m) => m.id === memberId)?.name ?? 'member'
      setError(`Could not save ${name}: ${error.message}`)
      setStatuses((prev) => {
        const next = { ...prev }
        if (previous) next[memberId] = previous
        else delete next[memberId]
        return next
      })
    }
  }

  async function markRemaining(status: Status) {
    const targets = members.filter((m) => !statuses[m.id])
    if (targets.length === 0) return
    if (!window.confirm(`Mark ${targets.length} unmarked member${targets.length === 1 ? '' : 's'} as ${status}?`)) return

    setBulkBusy(true)
    setError(null)
    const { error } = await createClient()
      .from('attendance')
      .upsert(
        targets.map((m) => ({ event_id: eventId, member_id: m.id, status })),
        { onConflict: 'event_id,member_id' }
      )
    setBulkBusy(false)
    if (error) {
      setError(`Bulk update failed, nothing was changed: ${error.message}`)
      return
    }
    setStatuses((prev) => {
      const next = { ...prev }
      for (const m of targets) next[m.id] = status
      return next
    })
  }

  function exportCsv() {
    if (!event) return
    const csv = toCsv(members, [
      { header: 'Name', value: (m) => m.name },
      { header: 'Roll No', value: (m) => m.roll_no },
      { header: 'Type', value: (m) => m.member_type },
      { header: 'Department', value: (m) => m.department },
      { header: 'Status', value: (m) => statuses[m.id] ?? 'not marked' },
    ])
    downloadCsv(`amunso-${event.event_date}-${slugify(event.title)}-attendance.csv`, csv)
  }

  const chips: { key: View; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: members.length },
    { key: 'unmarked', label: 'Unmarked', count: counts.unmarked },
    { key: 'present', label: 'Present', count: counts.present },
    { key: 'absent', label: 'Absent', count: counts.absent },
    { key: 'excused', label: 'Excused', count: counts.excused },
  ]
  const progress = members.length ? Math.round(((members.length - counts.unmarked) / members.length) * 100) : 0

  return (
    <PageShell>
      <Link href="/events" className="no-print text-sm text-blue-600 hover:underline">
        ← Back to Events
      </Link>

      {loading ? (
        <p className="text-sm text-zinc-500">Loading attendance sheet...</p>
      ) : !event ? (
        <>
          <ErrorText>{error}</ErrorText>
          <p className="text-sm text-red-600">Event not found.</p>
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-xl font-semibold sm:text-2xl">{event.title}</h1>
              <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-zinc-500">
                {event.event_date} • {event.category}
                {event.mandatory && <Badge tone="gold">Mandatory</Badge>}
              </p>
            </div>
            <div className="no-print flex gap-2">
              <Button onClick={exportCsv} className="px-2.5 py-1.5 text-xs">
                Export CSV
              </Button>
              <Button onClick={() => window.print()} className="px-2.5 py-1.5 text-xs">
                Print / PDF
              </Button>
            </div>
          </div>

          {/* Sticky controls: stay visible while scrolling a long roster on a phone. */}
          <div className="no-print sticky top-0 z-10 -mx-4 space-y-2 border-b border-zinc-200 bg-zinc-50/95 px-4 py-3 backdrop-blur">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium">
                <span className="text-emerald-700">{counts.present}</span> present ·{' '}
                <span className="text-red-700">{counts.absent}</span> absent ·{' '}
                <span className="text-amber-700">{counts.excused}</span> excused
              </span>
              <span className="text-xs text-zinc-500 tabular-nums">
                {members.length - counts.unmarked}/{members.length} marked
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-zinc-200">
              <div className="h-full bg-emerald-500 transition-all" style={{ width: `${progress}%` }} />
            </div>
            <input
              type="search"
              inputMode="search"
              placeholder="Search name or roll no"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2.5 text-base focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
            <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5">
              {chips.map((c) => (
                <button
                  key={c.key}
                  onClick={() => setView(c.key)}
                  className={cx(
                    'shrink-0 rounded-full border px-3 py-1 text-xs font-medium',
                    view === c.key ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-zinc-300 bg-white text-zinc-700'
                  )}
                >
                  {c.label} {c.count}
                </button>
              ))}
            </div>
          </div>

          <ErrorText>{error}</ErrorText>

          {members.length === 0 ? (
            <p className="text-sm text-zinc-500">
              No active members. Add some on the{' '}
              <Link href="/members" className="text-blue-600 underline">
                Members
              </Link>{' '}
              page first.
            </p>
          ) : visible.length === 0 ? (
            <p className="py-6 text-center text-sm text-zinc-500">No members in this view.</p>
          ) : (
            <ul className="divide-y divide-zinc-100 rounded-lg border border-zinc-200 bg-white">
              {visible.map((m) => {
                const current = statuses[m.id]
                return (
                  <li key={m.id} className="flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
                    <div className="min-w-0">
                      <p className="truncate font-medium">
                        {m.name}
                        {saving[m.id] && <span className="ml-2 text-xs font-normal text-zinc-400">saving…</span>}
                      </p>
                      <p className="flex items-center gap-1.5 text-xs text-zinc-500">
                        <MemberTypeBadge type={m.member_type} />
                        {m.roll_no ?? 'No roll no'}
                        {!m.is_active && <span>(inactive)</span>}
                        <span className="print-only">— {current ?? 'not marked'}</span>
                      </p>
                    </div>

                    <div className="no-print grid grid-cols-3 gap-1.5 sm:flex">
                      {ATTENDANCE_STATUSES.map((s) => (
                        <button
                          key={s}
                          onClick={() => markStatus(m.id, s)}
                          aria-pressed={current === s}
                          className={cx(
                            'min-h-11 rounded-md border px-3 text-sm font-medium transition active:scale-95 sm:min-h-9 sm:text-xs',
                            current === s ? statusStyle[s].active : 'border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100'
                          )}
                        >
                          {statusStyle[s].label}
                        </button>
                      ))}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}

          {counts.unmarked > 0 && (
            <div className="no-print flex flex-wrap items-center justify-end gap-2 text-sm">
              <span className="text-zinc-500">{counts.unmarked} unmarked:</span>
              <Button onClick={() => markRemaining('absent')} disabled={bulkBusy}>
                Mark rest absent
              </Button>
              <Button onClick={() => markRemaining('present')} disabled={bulkBusy}>
                Mark rest present
              </Button>
            </div>
          )}
        </>
      )}
    </PageShell>
  )
}
