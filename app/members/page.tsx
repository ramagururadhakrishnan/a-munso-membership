import { Suspense } from 'react'
import type { Metadata } from 'next'
import { LoadingFallback } from '@/app/components/ui'
import MembersView from './members-view'

export const metadata: Metadata = { title: 'Members' }

// MembersView reads filters from the URL, which needs a Suspense boundary.
export default function MembersPage() {
  return (
    <Suspense fallback={<LoadingFallback label="Loading members..." />}>
      <MembersView />
    </Suspense>
  )
}
