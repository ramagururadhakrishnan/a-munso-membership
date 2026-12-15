import { Suspense } from 'react'
import type { Metadata } from 'next'
import { LoadingFallback } from '@/app/components/ui'
import DashboardView from './dashboard-view'

export const metadata: Metadata = { title: 'Performance Dashboard' }

// DashboardView reads filters from the URL, which needs a Suspense boundary.
export default function DashboardPage() {
  return (
    <Suspense fallback={<LoadingFallback label="Loading dashboard..." />}>
      <DashboardView />
    </Suspense>
  )
}
