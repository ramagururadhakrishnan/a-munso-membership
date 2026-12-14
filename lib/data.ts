import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAll } from './fetch-all'
import type { Attendance, EventItem, Member } from './types'

export function loadMembers(supabase: SupabaseClient): Promise<Member[]> {
  return fetchAll<Member>((from, to) =>
    supabase
      .from('members')
      .select('id, name, roll_no, email, member_type, department, is_active, created_at')
      .order('name')
      .order('id')
      .range(from, to)
  )
}

export function loadEvents(supabase: SupabaseClient): Promise<EventItem[]> {
  return fetchAll<EventItem>((from, to) =>
    supabase
      .from('events')
      .select('id, title, event_date, category, mandatory, created_at')
      .order('event_date', { ascending: false })
      .order('id')
      .range(from, to)
  )
}

export function loadAttendance(
  supabase: SupabaseClient,
  filter?: { memberId?: string; eventId?: string }
): Promise<Attendance[]> {
  return fetchAll<Attendance>((from, to) => {
    let q = supabase.from('attendance').select('event_id, member_id, status')
    if (filter?.memberId) q = q.eq('member_id', filter.memberId)
    if (filter?.eventId) q = q.eq('event_id', filter.eventId)
    return q.order('event_id').order('member_id').range(from, to)
  })
}

/** Distinct non-empty values of a field, sorted, for filter dropdowns. */
export function distinct<T>(rows: T[], pick: (row: T) => string | null | undefined): string[] {
  const set = new Set<string>()
  for (const r of rows) {
    const v = pick(r)?.trim()
    if (v) set.add(v)
  }
  return [...set].sort((a, b) => a.localeCompare(b))
}

/**
 * RLS can silently block an update/delete: no error, zero rows touched.
 * Call with the rows returned by `.select()` after the write.
 */
export function assertWritten(rows: unknown[] | null, action: string) {
  if (!rows || rows.length === 0) {
    throw new Error(
      `Could not ${action}: no rows were changed. Your account may not have permission (check RLS policies in Supabase).`
    )
  }
}
