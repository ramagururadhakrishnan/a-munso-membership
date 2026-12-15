export type MemberType = 'club' | 'core'
export type AttendanceStatus = 'present' | 'absent' | 'excused'

export const ATTENDANCE_STATUSES: AttendanceStatus[] = ['present', 'absent', 'excused']

export type Member = {
  id: string
  name: string
  roll_no: string | null
  email: string | null
  member_type: MemberType
  department: string | null
  is_active: boolean
  created_at?: string
}

export type EventItem = {
  id: string
  title: string
  event_date: string
  category: string
  mandatory: boolean
  created_at?: string
}

export type Attendance = {
  event_id: string
  member_id: string
  status: AttendanceStatus
}
