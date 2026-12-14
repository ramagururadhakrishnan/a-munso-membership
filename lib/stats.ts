import type { Attendance, AttendanceStatus, EventItem, Member } from './types'

export type MemberStats = {
  member: Member
  present: number
  absent: number
  excused: number
  /** Events in range with no attendance record for this member. */
  unmarked: number
  /** Events in the selected range. */
  eventsHeld: number
  /**
   * present / events held, to one decimal. Matches the attendance_pct column
   * of the member_attendance_summary view in Supabase. Null if no events.
   */
  percent: number | null
}

export function attendancePercent(present: number, eventsHeld: number): number | null {
  return eventsHeld === 0 ? null : Math.round((present / eventsHeld) * 1000) / 10
}

/** Key attendance rows by `${event_id}:${member_id}` for quick lookup. */
export function indexAttendance(rows: Attendance[]): Map<string, AttendanceStatus> {
  const map = new Map<string, AttendanceStatus>()
  for (const r of rows) map.set(`${r.event_id}:${r.member_id}`, r.status)
  return map
}

export function computeMemberStats(
  members: Member[],
  events: EventItem[],
  attendance: Attendance[]
): MemberStats[] {
  const eventIds = new Set(events.map((e) => e.id))
  const counts = new Map<string, { present: number; absent: number; excused: number }>()

  for (const row of attendance) {
    if (!eventIds.has(row.event_id)) continue
    let c = counts.get(row.member_id)
    if (!c) {
      c = { present: 0, absent: 0, excused: 0 }
      counts.set(row.member_id, c)
    }
    c[row.status]++
  }

  return members.map((member) => {
    const c = counts.get(member.id) ?? { present: 0, absent: 0, excused: 0 }
    const marked = c.present + c.absent + c.excused
    return {
      member,
      ...c,
      unmarked: Math.max(events.length - marked, 0),
      eventsHeld: events.length,
      percent: attendancePercent(c.present, events.length),
    }
  })
}

/** Keep events whose date falls in [from, to]; empty bounds are open. */
export function filterEventsByDate<T extends { event_date: string }>(
  events: T[],
  from: string,
  to: string
): T[] {
  return events.filter((e) => (!from || e.event_date >= from) && (!to || e.event_date <= to))
}
