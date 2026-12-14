'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/utils/supabase/client'
import { assertWritten, distinct, loadAttendance, loadEvents } from '@/lib/data'
import { errorMessage } from '@/lib/fetch-all'
import { downloadCsv, toCsv } from '@/lib/csv'
import { todayLocalISO } from '@/lib/dates'
import { filterEventsByDate } from '@/lib/stats'
import { useQueryState } from '@/lib/use-query-state'
import type { Attendance, AttendanceStatus, EventItem } from '@/lib/types'
import { DateRangeFilter } from '@/app/components/filters'
import { Badge, Button, Card, ErrorText, Field, Input, Modal, Select } from '@/app/components/ui'
import { PageShell } from '@/app/components/app-shell'
import EventForm, { type EventInput } from './event-form'

type Counts = Record<AttendanceStatus, number>

const byDateDesc = (a: EventItem, b: EventItem) =>
  b.event_date.localeCompare(a.event_date) || a.title.localeCompare(b.title)

export default function EventsView() {
  const qs = useQueryState()
  const [events, setEvents] = useState<EventItem[]>([])
  const [attendance, setAttendance] = useState<Attendance[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  // Holds the default date for a new event; set in the click handler, not during render.
  const [addingDate, setAddingDate] = useState<string | null>(null)
  const [editing, setEditing] = useState<EventItem | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  useEffect(() => {
    let ignore = false
    const supabase = createClient()
    Promise.all([loadEvents(supabase), loadAttendance(supabase)])
      .then(([e, a]) => {
        if (ignore) return
        setEvents(e)
        setAttendance(a)
      })
      .catch((err) => !ignore && setError(errorMessage(err)))
      .finally(() => !ignore && setLoading(false))
    return () => {
      ignore = true
    }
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

  async function createEvent(values: EventInput) {
    setError(null)
    const { data, error } = await createClient().from('events').insert(values).select().single()
    if (error) {
      setError(error.message)
      return false
    }
    setEvents((prev) => [...prev, data].sort(byDateDesc))
    setAddingDate(null)
    return true
  }

  async function updateEvent(id: string, values: EventInput) {
    setError(null)
    try {
      const { data, error } = await createClient().from('events').update(values).eq('id', id).select()
      if (error) throw new Error(error.message)
      assertWritten(data, 'update event')
      setEvents((prev) => prev.map((e) => (e.id === id ? (data[0] as EventItem) : e)).sort(byDateDesc))
      setEditing(null)
      return true
    } catch (err) {
      setError(errorMessage(err))
      return false
    }
  }

  async function deleteEvent(ev: EventItem) {
    const c = countsByEvent.get(ev.id)
    const marked = c ? c.present + c.absent + c.excused : 0
    const warning = marked ? `\n\nThis also deletes ${marked} attendance record${marked === 1 ? '' : 's'}.` : ''
    if (!window.confirm(`Delete "${ev.title}" (${ev.event_date})?${warning}\n\nThis cannot be undone.`)) return

    setError(null)
    setBusyId(ev.id)
    try {
      const { data, error } = await createClient().from('events').delete().eq('id', ev.id).select('id')
      if (error) throw new Error(error.message)
      assertWritten(data, 'delete event')
      setEvents((prev) => prev.filter((e) => e.id !== ev.id))
      setAttendance((prev) => prev.filter((a) => a.event_id !== ev.id))
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusyId(null)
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

  return (
    <PageShell
      title="Events"
      actions={
        <>
          <Button variant="primary" onClick={() => { setError(null); setAddingDate(todayLocalISO()) }}>
            + New event
          </Button>
          <Button onClick={exportCsv} disabled={loading || visible.length === 0}>
            Export CSV
          </Button>
        </>
      }
    >
      <Card className="grid gap-3 p-4 sm:grid-cols-2">
        <Field label="Search">
          <Input placeholder="Event title" value={search} onChange={(e) => setSearch(e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Category">
            <Select value={category} onChange={(e) => qs.set({ category: e.target.value })}>
              <option value="">All</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Mandatory">
            <Select value={mandatory} onChange={(e) => qs.set({ mandatory: e.target.value })}>
              <option value="">All</option>
              <option value="true">Mandatory</option>
              <option value="false">Optional</option>
            </Select>
          </Field>
        </div>
        <DateRangeFilter qs={qs} />
      </Card>

      <ErrorText>{error}</ErrorText>

      <div className="space-y-2">
        {loading ? (
          <p className="text-sm text-zinc-500">Loading events...</p>
        ) : visible.length === 0 ? (
          <p className="text-sm text-zinc-500">
            {events.length === 0 ? 'No events yet. Create one with "New event".' : 'No events match these filters.'}
          </p>
        ) : (
          visible.map((ev) => {
            const c = countsByEvent.get(ev.id)
            return (
              <Card key={ev.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <Link href={`/events/${ev.id}`} className="min-w-0 flex-1 hover:text-blue-700">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{ev.title}</span>
                    {ev.mandatory && <Badge tone="gold">Mandatory</Badge>}
                  </div>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {ev.event_date} • {ev.category}
                    {c && (
                      <>
                        {' '}
                        • <span className="text-emerald-700">{c.present} present</span>, {c.absent} absent,{' '}
                        {c.excused} excused
                      </>
                    )}
                  </p>
                </Link>
                <div className="flex gap-1.5">
                  <Link
                    href={`/events/${ev.id}`}
                    className="inline-flex items-center rounded-md border border-blue-600 bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                  >
                    Mark attendance
                  </Link>
                  <Button className="px-2.5 py-1 text-xs" onClick={() => { setError(null); setEditing(ev) }} disabled={busyId === ev.id}>
                    Edit
                  </Button>
                  <Button
                    className="px-2.5 py-1 text-xs text-red-700"
                    onClick={() => deleteEvent(ev)}
                    disabled={busyId === ev.id}
                  >
                    Delete
                  </Button>
                </div>
              </Card>
            )
          })
        )}
      </div>

      <Modal open={addingDate !== null} onClose={() => setAddingDate(null)} title="New event" error={error}>
        {addingDate !== null && (
          <EventForm
            initial={{ title: '', event_date: addingDate, category: 'General', mandatory: false }}
            categories={categories}
            submitLabel="Create event"
            onSubmit={createEvent}
            onCancel={() => setAddingDate(null)}
          />
        )}
      </Modal>

      <Modal open={editing !== null} onClose={() => setEditing(null)} title="Edit event" error={error}>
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
      </Modal>
    </PageShell>
  )
}
