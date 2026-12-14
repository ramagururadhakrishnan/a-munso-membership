import { Suspense } from 'react'
import type { Metadata } from 'next'
import AttendanceSheet from './attendance-sheet'

export const metadata: Metadata = { title: 'Mark Attendance' }

// AttendanceSheet reads the route param with useParams(), which is only known at
// request time, so it needs a Suspense boundary for the route to prerender.
export default function EventAttendancePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-zinc-50 px-4 py-6 text-sm text-zinc-500">
          Loading attendance sheet...
        </div>
      }
    >
      <AttendanceSheet />
    </Suspense>
  )
}
