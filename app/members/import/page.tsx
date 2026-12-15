import type { Metadata } from 'next'
import ImportView from './import-view'

export const metadata: Metadata = { title: 'Import Members' }

export default function ImportMembersPage() {
  return <ImportView />
}
