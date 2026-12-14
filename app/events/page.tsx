'use client'

import { startTransition, useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/utils/supabase/client'
import Navbar from '@/app/components/Navbar'
import type { EventItem } from '@/lib/types'
import { todayLocalISO } from '@/lib/dates'

export default function EventsPage() {
  const supabase = createClient()
  const [events, setEvents] = useState<EventItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [title, setTitle] = useState('')
  // Filled in after mount: reading the clock during render breaks prerendering.
  const [eventDate, setEventDate] = useState('')
  const [category, setCategory] = useState('General')
  const [mandatory, setMandatory] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    startTransition(() => {
      setEventDate((current) => current || todayLocalISO())
    })
  }, [])

  useEffect(() => {
    let ignore = false
    async function load() {
      const { data, error } = await supabase
        .from('events')
        .select('*')
        .order('event_date', { ascending: false })

      if (!ignore) {
        if (error) setError(error.message)
        else setEvents(data ?? [])
        setLoading(false)
      }
    }
    load()
    return () => {
      ignore = true
    }
  }, [supabase])

  async function handleCreateEvent(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setSaving(true)

    const { data, error } = await supabase
      .from('events')
      .insert({
        title: title.trim(),
        event_date: eventDate,
        category: category.trim() || 'General',
        mandatory,
      })
      .select()
      .single()

    setSaving(false)

    if (error) {
      setError(error.message)
      return
    }

    if (data) setEvents((prev) => [data, ...prev])
    setTitle('')
    setMandatory(false)
  }

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900">
      <Navbar />
      <main className="mx-auto max-w-4xl space-y-6 px-4 py-6">
        <h1 className="text-2xl font-semibold">Events</h1>

        <form
          onSubmit={handleCreateEvent}
          className="grid gap-3 rounded-lg border border-zinc-200 bg-white p-4 sm:grid-cols-2"
        >
          <input
            required
            placeholder="Event title (e.g., Weekly Mock MUN) *"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
          />
          <input
            type="date"
            required
            value={eventDate}
            onChange={(e) => setEventDate(e.target.value)}
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
          />
          <input
            placeholder="Category (Session, Meeting, Workshop)"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
          />
          <div className="flex items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-sm text-zinc-700">
              <input
                type="checkbox"
                checked={mandatory}
                onChange={(e) => setMandatory(e.target.checked)}
              />
              Mandatory
            </label>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? 'Creating...' : 'Create Event'}
            </button>
          </div>
        </form>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="space-y-2">
          {loading ? (
            <p className="text-sm text-zinc-500">Loading events...</p>
          ) : events.length === 0 ? (
            <p className="text-sm text-zinc-500">No events yet. Create one above!</p>
          ) : (
            events.map((ev) => (
              <Link
                key={ev.id}
                href={`/events/${ev.id}`}
                className="flex items-center justify-between rounded-lg border border-zinc-200 bg-white p-4 transition hover:border-blue-400"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{ev.title}</span>
                    {ev.mandatory && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                        Mandatory
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {ev.event_date} • {ev.category}
                  </p>
                </div>
                <span className="text-sm font-medium text-blue-600">
                  Mark Attendance →
                </span>
              </Link>
            ))
          )}
        </div>
      </main>
    </div>
  )
}