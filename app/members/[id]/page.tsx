import { Suspense } from 'react'
import type { Metadata } from 'next'
import { LoadingFallback } from '@/app/components/ui'
import MemberDetail from './member-detail'

export const metadata: Metadata = { title: 'Member History' }

// MemberDetail reads the route param and date filters at request time.
export default function MemberPage() {
  return (
    <Suspense fallback={<LoadingFallback label="Loading member..." />}>
      <MemberDetail />
    </Suspense>
  )
}
