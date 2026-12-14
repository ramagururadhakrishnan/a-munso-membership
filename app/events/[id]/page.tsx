import { Suspense } from 'react'
import type { Metadata } from 'next'
import { LoadingFallback } from '@/app/components/ui'
import AttendanceSheet from './attendance-sheet'

export const metadata: Metadata = { title: 'Mark Attendance' }

// AttendanceSheet reads the route param with useParams(), which is only known at
// request time, so it needs a Suspense boundary for the route to prerender.
export default function EventAttendancePage() {
  return (
    <Suspense fallback={<LoadingFallback label="Loading attendance sheet" />}>
      <AttendanceSheet />
    </Suspense>
  )
}
