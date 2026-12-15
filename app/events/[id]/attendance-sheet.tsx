'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import { distinct, loadAttendance } from '@/lib/data'
import { errorMessage, fetchAll } from '@/lib/fetch-all'
import { downloadCsv, slugify, toCsv } from '@/lib/csv'
import type { AttendanceStatus as Status, EventItem, Member } from '@/lib/types'
import AppShell from '@/app/components/app-shell'
import { PillSelect, SearchBox, formatDate } from '@/app/components/filters'
import {
  IconAlert,
  IconCheck,
  IconChevronLeft,
  IconDownload,
  IconPrinter,
  IconRefresh,
  IconUsers,
} from '@/app/components/icons'
import { useToast } from '@/app/components/toast'
import {
  Avatar,
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Menu,
  MemberTypeBadge,
  Skeleton,
  SkeletonRows,
  cx,
} from '@/app/components/ui'

type SheetMember = Pick<Member, 'id' | 'name' | 'roll_no' | 'member_type' | 'department' | 'is_active'>
type View = 'all' | 'unmarked' | Status
/** pending = changed here but not sent yet (bulk marks wait for the Undo window). */
type SaveState = 'pending' | 'saving' | 'saved' | 'failed'

const UNDO_MS = 5000

const statusStyle: Record<Status, { label: string; on: string }> = {
  present: { label: 'Present', on: 'border-present bg-present text-white dark:text-navy' },
  excused: { label: 'Excused', on: 'border-excused bg-excused text-white dark:text-navy' },
  absent: { label: 'Absent', on: 'border-absent bg-absent text-white dark:text-navy' },
}
// Button order on the sheet: the common case first.
const ORDER: Status[] = ['present', 'absent', 'excused']

function RowState({ state, onRetry }: { state?: SaveState; onRetry: () => void }) {
  if (!state) return null
  if (state === 'failed')
    return (
      <button onClick={onRetry} className="inline-flex items-center gap-1 text-xs font-medium text-absent hover:underline">
        <IconAlert size={13} /> Not saved · Retry
      </button>
    )
  if (state === 'pending') return <span className="text-xs text-muted">Unsaved</span>
  if (state === 'saving')
    return (
      <span className="inline-flex items-center gap-1 text-xs text-muted">
        <span className="h-3 w-3 animate-spin rounded-full border-2 border-line border-t-accent" /> Saving
      </span>
    )
  return (
    <span className="inline-flex items-center gap-1 text-xs text-present">
      <IconCheck size={13} /> Saved
    </span>
  )
}

export default function AttendanceSheet() {
  const { id: eventId } = useParams<{ id: string }>()
  const toast = useToast()

  const [event, setEvent] = useState<EventItem | null>(null)
  const [members, setMembers] = useState<SheetMember[]>([])
  const [statuses, setStatuses] = useState<Record<string, Status>>({})
  const [saveState, setSaveState] = useState<Record<string, SaveState>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [search, setSearch] = useState('')
  const [dept, setDept] = useState('')
  const [view, setView] = useState<View>('all')
  // Latest write per member, so a slow failed save can't override a newer tap.
  const writeSeq = useRef<Record<string, number>>({})
  // Bulk marks waiting for the Undo window to close.
  const pendingBulk = useRef<{ ids: string[]; status: Status; timer: number } | null>(null)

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
        setError(null)
      })
      .catch((err) => !ignore && setError(errorMessage(err)))
      .finally(() => !ignore && setLoading(false))
    return () => {
      ignore = true
    }
  }, [eventId, reloadKey])

  /* ---------------------------------------------------------------- Saving */

  const saveOne = useCallback(
    async (memberId: string, status: Status) => {
      const seq = (writeSeq.current[memberId] ?? 0) + 1
      writeSeq.current[memberId] = seq
      setSaveState((p) => ({ ...p, [memberId]: 'saving' }))
      const { error } = await createClient()
        .from('attendance')
        .upsert({ event_id: eventId, member_id: memberId, status }, { onConflict: 'event_id,member_id' })
      if (writeSeq.current[memberId] !== seq) return // a newer tap owns this row now
      setSaveState((p) => ({ ...p, [memberId]: error ? 'failed' : 'saved' }))
      if (error) toast({ tone: 'error', message: `Could not save: ${error.message}` })
    },
    [eventId, toast]
  )

  const saveMany = useCallback(
    async (ids: string[], status: Status) => {
      if (ids.length === 0) return
      for (const id of ids) writeSeq.current[id] = (writeSeq.current[id] ?? 0) + 1
      const seqs = Object.fromEntries(ids.map((id) => [id, writeSeq.current[id]]))
      setSaveState((p) => ({ ...p, ...Object.fromEntries(ids.map((id) => [id, 'saving' as const])) }))
      const { error } = await createClient()
        .from('attendance')
        .upsert(
          ids.map((member_id) => ({ event_id: eventId, member_id, status })),
          { onConflict: 'event_id,member_id' }
        )
      setSaveState((p) => {
        const next = { ...p }
        for (const id of ids) if (writeSeq.current[id] === seqs[id]) next[id] = error ? 'failed' : 'saved'
        return next
      })
      if (error) toast({ tone: 'error', message: `Bulk save failed: ${error.message}` })
    },
    [eventId, toast]
  )

  const flushBulk = useCallback(() => {
    const p = pendingBulk.current
    if (!p) return
    window.clearTimeout(p.timer)
    pendingBulk.current = null
    void saveMany(p.ids, p.status)
  }, [saveMany])

  // Never lose pending bulk marks: save them if the tab is hidden or the page unmounts.
  useEffect(() => {
    const onHide = () => document.visibilityState === 'hidden' && flushBulk()
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', flushBulk)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', flushBulk)
      flushBulk()
    }
  }, [flushBulk])

  function markStatus(memberId: string, status: Status) {
    if (statuses[memberId] === status && saveState[memberId] !== 'failed') return
    // A single tap on a row that is waiting in a bulk mark takes it out of the bulk.
    const p = pendingBulk.current
    if (p?.ids.includes(memberId)) p.ids = p.ids.filter((id) => id !== memberId)
    setStatuses((prev) => ({ ...prev, [memberId]: status }))
    void saveOne(memberId, status)
  }

  function markRest(status: Status) {
    flushBulk()
    const ids = members.filter((m) => !statuses[m.id]).map((m) => m.id)
    if (ids.length === 0) return
    setStatuses((prev) => ({ ...prev, ...Object.fromEntries(ids.map((id) => [id, status])) }))
    setSaveState((prev) => ({ ...prev, ...Object.fromEntries(ids.map((id) => [id, 'pending' as const])) }))
    const timer = window.setTimeout(flushBulk, UNDO_MS)
    pendingBulk.current = { ids, status, timer }
    toast({
      tone: 'info',
      message: `Marked ${ids.length} member${ids.length === 1 ? '' : 's'} ${status}`,
      duration: UNDO_MS,
      action: {
        label: 'Undo',
        onClick: () => {
          const pb = pendingBulk.current
          if (!pb) return
          window.clearTimeout(pb.timer)
          pendingBulk.current = null
          setStatuses((prev) => {
            const next = { ...prev }
            for (const id of pb.ids) delete next[id]
            return next
          })
          setSaveState((prev) => {
            const next = { ...prev }
            for (const id of pb.ids) delete next[id]
            return next
          })
        },
      },
    })
  }

  function retryFailed() {
    for (const [id, s] of Object.entries(saveState)) if (s === 'failed' && statuses[id]) void saveOne(id, statuses[id])
  }

  /* --------------------------------------------------------------- Derived */

  const departments = useMemo(() => distinct(members, (m) => m.department), [members])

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
      if (dept && (m.department ?? '').trim() !== dept) return false
      return !q || m.name.toLowerCase().includes(q) || (m.roll_no ?? '').toLowerCase().includes(q)
    })
  }, [members, statuses, search, view, dept])

  const states = Object.values(saveState)
  const failed = states.filter((s) => s === 'failed').length
  const saving = states.filter((s) => s === 'saving').length
  const pending = states.filter((s) => s === 'pending').length
  const marked = members.length - counts.unmarked
  const progress = members.length ? (marked / members.length) * 100 : 0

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

  const tiles: { key: View; label: string; value: number; dot: string }[] = [
    { key: 'present', label: 'Present', value: counts.present, dot: 'bg-present' },
    { key: 'absent', label: 'Absent', value: counts.absent, dot: 'bg-absent' },
    { key: 'excused', label: 'Excused', value: counts.excused, dot: 'bg-excused' },
    { key: 'unmarked', label: 'Unmarked', value: counts.unmarked, dot: 'bg-line-strong' },
  ]

  /* ---------------------------------------------------------------- Render */

  return (
    <AppShell hideTabs>
      <Link href="/events" className="no-print inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <IconChevronLeft size={16} /> Events
      </Link>

      {error && (
        <ErrorState
          message={error}
          onRetry={() => {
            setLoading(true)
            setReloadKey((k) => k + 1)
          }}
        />
      )}

      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-12 w-3/4" />
          <Skeleton className="h-28 rounded-xl" />
          <div className="rounded-xl border border-line bg-surface">
            <SkeletonRows rows={6} />
          </div>
        </div>
      ) : !event ? (
        !error && (
          <EmptyState icon={<IconAlert />} title="Event not found">
            It may have been deleted.{' '}
            <Link href="/events" className="font-medium text-accent hover:underline">
              Back to events
            </Link>
          </EmptyState>
        )
      ) : (
        <>
          <header className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold-ink">Mark attendance</p>
              <h1 className="mt-1 font-serif text-2xl leading-tight sm:text-4xl">{event.title}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
                <span>{formatDate(event.event_date)}</span>
                <Badge>{event.category}</Badge>
                {event.mandatory && <Badge tone="gold">Mandatory</Badge>}
              </div>
            </div>
            <div className="no-print">
              <Menu
                label="More actions"
                items={[
                  { label: 'Export CSV', icon: <IconDownload size={16} />, onSelect: exportCsv },
                  { label: 'Print / PDF', icon: <IconPrinter size={16} />, onSelect: () => window.print() },
                  {
                    label: 'Mark rest absent',
                    icon: <span className="mx-[3px] h-2.5 w-2.5 rounded-full bg-absent" />,
                    onSelect: () => markRest('absent'),
                    disabled: counts.unmarked === 0,
                  },
                ]}
              />
            </div>
          </header>

          {/* Sticky controls: counts double as filters. */}
          <div className="no-print sticky top-14 z-20 -mx-4 space-y-3 border-b border-line bg-canvas/95 px-4 py-3 backdrop-blur-sm sm:-mx-6 sm:px-6 lg:top-0 lg:-mx-10 lg:px-10">
            <div className="grid grid-cols-4 gap-1.5 sm:gap-2" role="group" aria-label="Filter by status">
              {tiles.map((t) => {
                const active = view === t.key
                return (
                  <button
                    key={t.key}
                    onClick={() => setView(active ? 'all' : t.key)}
                    aria-pressed={active}
                    className={cx(
                      'rounded-lg border px-2 py-1.5 text-left transition-colors sm:px-3 sm:py-2',
                      active ? 'border-accent bg-accent-soft' : 'border-line bg-surface hover:border-line-strong'
                    )}
                  >
                    <span className="flex items-center gap-1.5 text-[11px] text-muted sm:text-xs">
                      <span className={cx('h-2 w-2 shrink-0 rounded-full', t.dot)} />
                      {t.label}
                    </span>
                    <span className="block font-serif text-2xl leading-tight tabular-nums text-ink">{t.value}</span>
                  </button>
                )
              })}
            </div>
            <div className="h-1 overflow-hidden rounded-full bg-sunken" aria-hidden>
              <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${progress}%` }} />
            </div>
            <div className="flex gap-2">
              <SearchBox value={search} onChange={setSearch} placeholder="Search members" className="min-w-0 flex-1" />
              {departments.length > 1 && (
                <PillSelect
                  label="Department"
                  value={dept}
                  onChange={setDept}
                  options={[{ value: '', label: 'All depts' }, ...departments.map((d) => ({ value: d, label: d }))]}
                />
              )}
            </div>
          </div>

          {members.length === 0 ? (
            <EmptyState icon={<IconUsers />} title="No active members">
              Add your roster on the{' '}
              <Link href="/members" className="font-medium text-accent hover:underline">
                Members
              </Link>{' '}
              page first.
            </EmptyState>
          ) : visible.length === 0 ? (
            <EmptyState title="Nobody here">
              {view !== 'all' || dept || search ? (
                <button
                  onClick={() => {
                    setView('all')
                    setDept('')
                    setSearch('')
                  }}
                  className="font-medium text-accent hover:underline"
                >
                  Show everyone
                </button>
              ) : null}
            </EmptyState>
          ) : (
            <ul className="space-y-2 pb-24">
              {visible.map((m) => {
                const current = statuses[m.id]
                const st = saveState[m.id]
                return (
                  <li
                    key={m.id}
                    className={cx(
                      'rounded-xl border bg-surface p-3 shadow-card sm:flex sm:items-center sm:gap-4 sm:p-4',
                      st === 'failed' ? 'border-absent/60' : 'border-line'
                    )}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <Avatar name={m.name} core={m.member_type === 'core'} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-ink">{m.name}</p>
                        <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
                          <MemberTypeBadge type={m.member_type} />
                          <span className="tabular-nums">{m.roll_no ?? 'No roll no'}</span>
                          {m.department && <span>· {m.department}</span>}
                          {!m.is_active && <span>· inactive</span>}
                          <span className="print-only">— {current ?? 'not marked'}</span>
                        </p>
                      </div>
                      <div className="no-print shrink-0 text-right sm:hidden">
                        <RowState state={st} onRetry={() => current && saveOne(m.id, current)} />
                      </div>
                    </div>
                    <div className="no-print mt-3 grid grid-cols-3 gap-2 sm:mt-0 sm:flex sm:items-center">
                      <span className="hidden w-28 text-right sm:block">
                        <RowState state={st} onRetry={() => current && saveOne(m.id, current)} />
                      </span>
                      {ORDER.map((s) => (
                        <button
                          key={s}
                          onClick={() => markStatus(m.id, s)}
                          aria-pressed={current === s}
                          aria-label={`${statusStyle[s].label}: ${m.name}`}
                          className={cx(
                            'h-12 rounded-lg border text-sm font-semibold transition active:scale-[0.97] sm:h-10 sm:w-24',
                            current === s ? statusStyle[s].on : 'border-line bg-surface text-ink hover:bg-sunken'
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

          {/* Sticky save bar */}
          {members.length > 0 && (
            <div className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm lg:left-64">
              <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-10">
                <div className="min-w-0 text-sm" aria-live="polite">
                  {failed > 0 ? (
                    <button onClick={retryFailed} className="inline-flex items-center gap-1.5 font-medium text-absent">
                      <IconRefresh size={16} /> {failed} not saved · Retry
                    </button>
                  ) : saving > 0 ? (
                    <span className="inline-flex items-center gap-2 text-muted">
                      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-line border-t-accent" />
                      Saving {saving}…
                    </span>
                  ) : pending > 0 ? (
                    <span className="text-muted">{pending} unsaved · saving in a moment</span>
                  ) : states.length > 0 ? (
                    <span className="inline-flex items-center gap-1.5 text-present">
                      <IconCheck size={16} /> All changes saved
                    </span>
                  ) : (
                    <span className="text-muted">
                      {marked} of {members.length} marked
                    </span>
                  )}
                </div>
                <Button
                  variant="primary"
                  onClick={() => markRest('present')}
                  disabled={counts.unmarked === 0}
                  className="max-sm:h-11"
                >
                  {counts.unmarked === 0 ? 'Everyone marked' : `Mark ${counts.unmarked} present`}
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </AppShell>
  )
}
