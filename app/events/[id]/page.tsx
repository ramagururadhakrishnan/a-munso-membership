'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import Navbar from '@/app/components/Navbar'

type Status = 'present' | 'absent' | 'excused'

type Member = {
  id: string
  name: string
  roll_no: string | null
  member_type: 'club' | 'core'
}

type EventInfo = {
  id: string
  title: string
  event_date: string
  category: string
}

export default function EventAttendancePage() {
  const { id: eventId } = useParams<{ id: string }>()
  const supabase = createClient()

  const [event, setEvent] = useState<EventInfo | null>(null)
  const [members, setMembers] = useState<Member[]>([])
  const [statuses, setStatuses] = useState<Record<string, Status>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let ignore = false
    async function load() {
      const [evRes, memRes, attRes] = await Promise.all([
        supabase.from('events').select('*').eq('id', eventId).single(),
        supabase
          .from('members')
          .select('id, name, roll_no, member_type')
          .eq('is_active', true)
          .order('name'),
        supabase
          .from('attendance')
          .select('member_id, status')
          .eq('event_id', eventId),
      ])

      if (!ignore) {
        if (evRes.error) setError(evRes.error.message)
        else setEvent(evRes.data)

        if (memRes.error) setError(memRes.error.message)
        else setMembers(memRes.data ?? [])

        const map: Record<string, Status> = {}
        for (const row of attRes.data ?? []) {
          map[row.member_id] = row.status as Status
        }
        setStatuses(map)
        setLoading(false)
      }
    }
    load()
    return () => {
      ignore = true
    }
  }, [eventId, supabase])

  async function markStatus(memberId: string, status: Status) {
    setError(null)
    setStatuses((prev) => ({ ...prev, [memberId]: status }))

    const { error } = await supabase.from('attendance').upsert(
      { event_id: eventId, member_id: memberId, status },
      { onConflict: 'event_id,member_id' }
    )

    if (error) setError(error.message)
  }

  const presentCount = Object.values(statuses).filter((s) => s === 'present').length

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900">
      <Navbar />
      <main className="mx-auto max-w-4xl space-y-5 px-4 py-6">
        <Link href="/events" className="text-sm text-blue-600 hover:underline">
          ← Back to Events
        </Link>

        {loading ? (
          <p className="text-sm text-zinc-500">Loading attendance sheet...</p>
        ) : !event ? (
          <p className="text-sm text-red-600">Event not found.</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h1 className="text-2xl font-semibold">{event.title}</h1>
                <p className="text-sm text-zinc-500">
                  {event.event_date} • {event.category}
                </p>
              </div>
              <span className="rounded-md bg-emerald-100 px-3 py-1 text-sm font-medium text-emerald-800">
                Present: {presentCount} / {members.length}
              </span>
            </div>

            {error && <p className="text-sm text-red-600">{error}</p>}

            {members.length === 0 ? (
              <p className="text-sm text-zinc-500">
                No members yet. Add some on the{' '}
                <Link href="/members" className="text-blue-600 underline">
                  Members
                </Link>{' '}
                page first.
              </p>
            ) : (
              <div className="divide-y divide-zinc-100 rounded-lg border border-zinc-200 bg-white">
                {members.map((m) => {
                  const current = statuses[m.id]
                  return (
                    <div
                      key={m.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                    >
                      <div>
                        <p className="font-medium">{m.name}</p>
                        <p className="text-xs text-zinc-500">
                          {m.roll_no ?? 'No roll no'} • {m.member_type}
                        </p>
                      </div>

                      <div className="flex gap-1.5">
                        {(['present', 'absent', 'excused'] as Status[]).map((s) => {
                          const active = current === s
                          const activeColor =
                            s === 'present'
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : s === 'absent'
                              ? 'bg-red-600 text-white border-red-600'
                              : 'bg-amber-500 text-white border-amber-500'

                          return (
                            <button
                              key={s}
                              onClick={() => markStatus(m.id, s)}
                              className={`rounded-md border px-3 py-1 text-xs font-medium capitalize transition ${
                                active
                                  ? activeColor
                                  : 'border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100'
                              }`}
                            >
                              {s}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  )
}