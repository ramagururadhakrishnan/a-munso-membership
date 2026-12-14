'use client'

import { startTransition, useCallback, useEffect, useMemo, useState } from 'react'
import { createClient } from '@/utils/supabase/client'
import { assertWritten, distinct, loadAttendance, loadEvents } from '@/lib/data'
import { errorMessage } from '@/lib/fetch-all'
import { downloadCsv, toCsv } from '@/lib/csv'
import { todayLocalISO } from '@/lib/dates'
import { filterEventsByDate } from '@/lib/stats'
import { useQueryState } from '@/lib/use-query-state'
import type { Attendance, AttendanceStatus, EventItem } from '@/lib/types'
import AppShell from '@/app/components/app-shell'
import { ActiveChips, DatePill, PillSelect, SearchBox, dateChip } from '@/app/components/filters'
import { IconCalendar, IconDownload, IconEdit, IconPlus, IconTrash } from '@/app/components/icons'
import { useToast } from '@/app/components/toast'
import {
  Badge,
  Button,
  Drawer,
  EmptyState,
  ErrorState,
  LinkButton,
  Menu,
  PageHeader,
  Skeleton,
  StatusBar,
  useConfirm,
} from '@/app/components/ui'
import EventForm, { type EventInput } from './event-form'

type Counts = Record<AttendanceStatus, number>

const byDateDesc = (a: EventItem, b: EventItem) =>
  b.event_date.localeCompare(a.event_date) || a.title.localeCompare(b.title)

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function DateBlock({ iso }: { iso: string }) {
  const [y, m, d] = iso.split('-').map(Number)
  // Weekday from parts (local), avoiding UTC parsing of the ISO string.
  const weekday = WEEKDAYS[new Date(y, m - 1, d).getDay()]
  return (
    <div className="flex w-16 shrink-0 flex-col items-center justify-center self-start rounded-lg border border-line bg-sunken py-2 text-center">
      <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-gold-ink">{MONTHS[m - 1]}</span>
      <span className="font-serif text-3xl leading-none text-ink">{d}</span>
      <span className="mt-0.5 text-[10px] text-muted">
        {weekday} &rsquo;{String(y).slice(2)}
      </span>
    </div>
  )
}

function EventCard({
  ev,
  counts,
  onEdit,
  onDelete,
}: {
  ev: EventItem
  counts?: Counts
  onEdit: () => void
  onDelete: () => void
}) {
  const marked = counts ? counts.present + counts.absent + counts.excused : 0
  return (
    <article className="flex gap-4 rounded-xl border border-line bg-surface p-4 shadow-card">
      <DateBlock iso={ev.event_date} />
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-medium leading-snug text-ink">{ev.title}</h3>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <Badge>{ev.category}</Badge>
              {ev.mandatory && <Badge tone="gold">Mandatory</Badge>}
            </div>
          </div>
          <Menu
            label={`Actions for ${ev.title}`}
            items={[
              { label: 'Edit', icon: <IconEdit size={16} />, onSelect: onEdit },
              { label: 'Delete', icon: <IconTrash size={16} />, onSelect: onDelete, danger: true },
            ]}
          />
        </div>
        <div className="space-y-1.5">
          <StatusBar present={counts?.present ?? 0} absent={counts?.absent ?? 0} excused={counts?.excused ?? 0} />
          <p className="flex flex-wrap gap-x-3 text-xs text-muted">
            {marked === 0 || !counts ? (
              'Not marked yet'
            ) : (
              <>
                <span>
                  <span className="mr-1 inline-block h-2 w-2 rounded-full bg-present" />
                  {counts.present} present
                </span>
                <span>
                  <span className="mr-1 inline-block h-2 w-2 rounded-full bg-excused" />
                  {counts.excused} excused
                </span>
                <span>
                  <span className="mr-1 inline-block h-2 w-2 rounded-full bg-absent" />
                  {counts.absent} absent
                </span>
              </>
            )}
          </p>
        </div>
        <LinkButton href={`/events/${ev.id}`} variant="primary" className="self-start max-sm:w-full">
          Mark attendance
        </LinkButton>
      </div>
    </article>
  )
}

export default function EventsView() {
  const qs = useQueryState()
  const toast = useToast()
  const [confirm, confirmDialog] = useConfirm()
  const [events, setEvents] = useState<EventItem[]>([])
  const [attendance, setAttendance] = useState<Attendance[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [search, setSearch] = useState('')
  const [today, setToday] = useState('')
  // Holds the default date for a new event; set in the click handler, not during render.
  const [addingDate, setAddingDate] = useState<string | null>(null)
  const [editing, setEditing] = useState<EventItem | null>(null)

  // Reading the clock during render breaks prerendering, so do it after mount.
  useEffect(() => startTransition(() => setToday(todayLocalISO())), [])

  useEffect(() => {
    let ignore = false
    const supabase = createClient()
    Promise.all([loadEvents(supabase), loadAttendance(supabase)])
      .then(([e, a]) => {
        if (ignore) return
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

  const countsByEvent = useMemo(() => {
    const map = new Map<string, Counts>()
    for (const a of attendance) {
      let c = map.get(a.event_id)
      if (!c) {
        c = { present: 0, absent: 0, excused: 0 }
        map.set(a.event_id, c)
      }
      c[a.status]++
    }
    return map
  }, [attendance])

  const categories = useMemo(() => distinct(events, (e) => e.category), [events])
  const category = qs.get('category')
  const mandatory = qs.get('mandatory')

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return filterEventsByDate(events, qs.get('from'), qs.get('to')).filter(
      (e) =>
        (!category || e.category === category) &&
        (!mandatory || String(e.mandatory) === mandatory) &&
        (!q || e.title.toLowerCase().includes(q))
    )
  }, [events, qs, category, mandatory, search])

  const upcoming = useMemo(
    () => (today ? visible.filter((e) => e.event_date >= today).sort((a, b) => a.event_date.localeCompare(b.event_date)) : []),
    [visible, today]
  )
  const past = useMemo(() => (today ? visible.filter((e) => e.event_date < today) : visible), [visible, today])

  async function createEvent(values: EventInput) {
    setFormError(null)
    const { data, error } = await createClient().from('events').insert(values).select().single()
    if (error) {
      setFormError(error.message)
      return false
    }
    setEvents((prev) => [...prev, data].sort(byDateDesc))
    setAddingDate(null)
    toast({ tone: 'success', message: `Created “${data.title}”` })
    return true
  }

  async function updateEvent(id: string, values: EventInput) {
    setFormError(null)
    try {
      const { data, error } = await createClient().from('events').update(values).eq('id', id).select()
      if (error) throw new Error(error.message)
      assertWritten(data, 'update event')
      setEvents((prev) => prev.map((e) => (e.id === id ? (data[0] as EventItem) : e)).sort(byDateDesc))
      setEditing(null)
      toast({ tone: 'success', message: 'Event updated' })
      return true
    } catch (err) {
      setFormError(errorMessage(err))
      return false
    }
  }

  async function deleteEvent(ev: EventItem) {
    const c = countsByEvent.get(ev.id)
    const marked = c ? c.present + c.absent + c.excused : 0
    const ok = await confirm({
      title: 'Delete this event?',
      body: (
        <>
          <strong className="text-ink">{ev.title}</strong> on {ev.event_date} will be removed
          {marked ? (
            <>
              , along with <strong className="text-ink">{marked}</strong> attendance record{marked === 1 ? '' : 's'}
            </>
          ) : null}
          . This cannot be undone.
        </>
      ),
      confirmLabel: 'Delete event',
      danger: true,
    })
    if (!ok) return

    try {
      const { data, error } = await createClient().from('events').delete().eq('id', ev.id).select('id')
      if (error) throw new Error(error.message)
      assertWritten(data, 'delete event')
      setEvents((prev) => prev.filter((e) => e.id !== ev.id))
      setAttendance((prev) => prev.filter((a) => a.event_id !== ev.id))
      toast({ tone: 'success', message: `Deleted “${ev.title}”` })
    } catch (err) {
      toast({ tone: 'error', message: errorMessage(err) })
    }
  }

  function exportCsv() {
    const csv = toCsv(visible, [
      { header: 'Date', value: (e) => e.event_date },
      { header: 'Title', value: (e) => e.title },
      { header: 'Category', value: (e) => e.category },
      { header: 'Mandatory', value: (e) => (e.mandatory ? 'yes' : 'no') },
      { header: 'Present', value: (e) => countsByEvent.get(e.id)?.present ?? 0 },
      { header: 'Absent', value: (e) => countsByEvent.get(e.id)?.absent ?? 0 },
      { header: 'Excused', value: (e) => countsByEvent.get(e.id)?.excused ?? 0 },
    ])
    downloadCsv('amunso-events.csv', csv)
  }

  const chips = [
    ...(search ? [{ key: 'q', label: `“${search}”`, onRemove: () => setSearch('') }] : []),
    ...(category ? [{ key: 'category', label: category, onRemove: () => qs.set({ category: '' }) }] : []),
    ...(mandatory
      ? [{ key: 'mandatory', label: mandatory === 'true' ? 'Mandatory' : 'Optional', onRemove: () => qs.set({ mandatory: '' }) }]
      : []),
    ...dateChip(qs),
  ]
  const clearAll = () => {
    setSearch('')
    qs.set({ category: '', mandatory: '', from: '', to: '' })
  }

  const openNew = () => {
    setFormError(null)
    setAddingDate(todayLocalISO())
  }

  const renderList = (list: EventItem[]) => (
    <div className="grid gap-3 md:grid-cols-2">
      {list.map((ev) => (
        <EventCard
          key={ev.id}
          ev={ev}
          counts={countsByEvent.get(ev.id)}
          onEdit={() => {
            setFormError(null)
            setEditing(ev)
          }}
          onDelete={() => deleteEvent(ev)}
        />
      ))}
    </div>
  )

  return (
    <AppShell>
      <PageHeader
        eyebrow="Calendar"
        title="Events"
        description="Sessions, workshops and meetings. Open one to mark attendance."
        actions={
          <>
            <Button variant="primary" onClick={openNew}>
              <IconPlus size={16} /> New event
            </Button>
            <Button onClick={exportCsv} disabled={loading || visible.length === 0}>
              <IconDownload size={16} /> Export CSV
            </Button>
          </>
        }
      />

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <SearchBox value={search} onChange={setSearch} placeholder="Search events" className="w-full sm:w-60" />
          <PillSelect
            label="Category"
            value={category}
            onChange={(v) => qs.set({ category: v })}
            options={[{ value: '', label: 'All categories' }, ...categories.map((c) => ({ value: c, label: c }))]}
          />
          <PillSelect
            label="Mandatory"
            value={mandatory}
            onChange={(v) => qs.set({ mandatory: v })}
            options={[
              { value: '', label: 'Mandatory + optional' },
              { value: 'true', label: 'Mandatory' },
              { value: 'false', label: 'Optional' },
            ]}
          />
          <DatePill qs={qs} />
        </div>
        <ActiveChips chips={chips} onClearAll={clearAll} />
      </div>

      {error && <ErrorState message={error} onRetry={retry} />}

      {loading ? (
        <div className="grid gap-3 md:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-44 rounded-xl" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line-strong bg-surface">
          <EmptyState
            icon={<IconCalendar />}
            title={events.length ? 'No events match' : 'No events yet'}
            action={
              events.length ? (
                <Button onClick={clearAll}>Clear filters</Button>
              ) : (
                <Button variant="primary" onClick={openNew}>
                  <IconPlus size={16} /> Create the first event
                </Button>
              )
            }
          >
            {events.length ? 'Try a different search or remove a filter.' : 'Create an event, then mark attendance from it.'}
          </EmptyState>
        </div>
      ) : (
        <>
          {upcoming.length > 0 && (
            <section className="space-y-3">
              <h2 className="flex items-baseline gap-2 font-serif text-2xl">
                Upcoming <span className="font-sans text-sm text-muted">{upcoming.length}</span>
              </h2>
              {renderList(upcoming)}
            </section>
          )}
          {past.length > 0 && (
            <section className="space-y-3">
              <h2 className="flex items-baseline gap-2 font-serif text-2xl">
                {today ? 'Past' : 'All events'} <span className="font-sans text-sm text-muted">{past.length}</span>
              </h2>
              {renderList(past)}
            </section>
          )}
        </>
      )}

      <Drawer
        open={addingDate !== null}
        onClose={() => setAddingDate(null)}
        title="New event"
        description="Members can be marked once it is created."
        error={formError}
      >
        {addingDate !== null && (
          <EventForm
            initial={{ title: '', event_date: addingDate, category: 'General', mandatory: false }}
            categories={categories}
            submitLabel="Create event"
            onSubmit={createEvent}
            onCancel={() => setAddingDate(null)}
          />
        )}
      </Drawer>

      <Drawer open={editing !== null} onClose={() => setEditing(null)} title="Edit event" error={formError}>
        {editing && (
          <EventForm
            key={editing.id}
            initial={editing}
            categories={categories}
            submitLabel="Save changes"
            onSubmit={(values) => updateEvent(editing.id, values)}
            onCancel={() => setEditing(null)}
          />
        )}
      </Drawer>

      {confirmDialog}
    </AppShell>
  )
}
