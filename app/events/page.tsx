import { Suspense } from 'react'
import type { Metadata } from 'next'
import { LoadingFallback } from '@/app/components/ui'
import EventsView from './events-view'

export const metadata: Metadata = { title: 'Events' }

// EventsView reads filters from the URL, which needs a Suspense boundary.
export default function EventsPage() {
  return (
    <Suspense fallback={<LoadingFallback label="Loading events..." />}>
      <EventsView />
    </Suspense>
  )
}
