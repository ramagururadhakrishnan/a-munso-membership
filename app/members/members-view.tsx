'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/utils/supabase/client'
import { assertWritten, distinct, loadMembers } from '@/lib/data'
import { errorMessage } from '@/lib/fetch-all'
import { downloadCsv, toCsv } from '@/lib/csv'
import { useQueryState } from '@/lib/use-query-state'
import type { Member } from '@/lib/types'
import { MemberFilters, matchesMemberFilters } from '@/app/components/filters'
import { Badge, Button, Card, ErrorText, Field, Input, MemberTypeBadge, Modal, } from '@/app/components/ui'
import { PageShell } from '@/app/components/app-shell'
import MemberForm, { type MemberInput } from './member-form'

const byName = (a: Member, b: Member) => a.name.localeCompare(b.name)

export default function MembersView() {
  const qs = useQueryState()
  const [members, setMembers] = useState<Member[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Member | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  useEffect(() => {
    let ignore = false
    loadMembers(createClient())
      .then((m) => !ignore && setMembers(m))
      .catch((err) => !ignore && setError(errorMessage(err)))
      .finally(() => !ignore && setLoading(false))
    return () => {
      ignore = true
    }
  }, [])

  const departments = useMemo(() => distinct(members, (m) => m.department), [members])

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return members.filter(
      (m) =>
        matchesMemberFilters(m, qs.get) &&
        (!q ||
          m.name.toLowerCase().includes(q) ||
          (m.roll_no ?? '').toLowerCase().includes(q) ||
          (m.email ?? '').toLowerCase().includes(q) ||
          (m.department ?? '').toLowerCase().includes(q))
    )
  }, [members, qs.get, search])

  async function addMember(values: MemberInput) {
    setError(null)
    const { data, error } = await createClient().from('members').insert(values).select().single()
    if (error) {
      setError(error.message)
      return false
    }
    setMembers((prev) => [...prev, data].sort(byName))
    setAdding(false)
    return true
  }

  async function updateMember(id: string, values: Partial<Member>) {
    setError(null)
    setBusyId(id)
    try {
      const { data, error } = await createClient().from('members').update(values).eq('id', id).select()
      if (error) throw new Error(error.message)
      assertWritten(data, 'update member')
      setMembers((prev) => prev.map((m) => (m.id === id ? (data[0] as Member) : m)).sort(byName))
      return true
    } catch (err) {
      setError(errorMessage(err))
      return false
    } finally {
      setBusyId(null)
    }
  }

  async function toggleActive(m: Member) {
    const verb = m.is_active ? 'Deactivate' : 'Reactivate'
    const note = m.is_active
      ? '\n\nThey will be hidden from attendance sheets. Their attendance history is kept.'
      : ''
    if (!window.confirm(`${verb} ${m.name}?${note}`)) return
    await updateMember(m.id, { is_active: !m.is_active })
  }

  function exportCsv() {
    const csv = toCsv(visible, [
      { header: 'name', value: (m) => m.name },
      { header: 'roll_no', value: (m) => m.roll_no },
      { header: 'email', value: (m) => m.email },
      { header: 'member_type', value: (m) => m.member_type },
      { header: 'department', value: (m) => m.department },
      { header: 'is_active', value: (m) => m.is_active },
    ])
    downloadCsv('amunso-members.csv', csv)
  }

  return (
    <PageShell
      wide
      title="Members"
      actions={
        <>
          <Button variant="primary" onClick={() => { setError(null); setAdding(true) }}>
            + Add member
          </Button>
          <Link
            href="/members/import"
            className="inline-flex items-center rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100"
          >
            Import CSV
          </Link>
          <Button onClick={exportCsv} disabled={loading || visible.length === 0}>
            Export CSV
          </Button>
        </>
      }
    >
      <Card className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Search">
          <Input placeholder="Name, roll no, email" value={search} onChange={(e) => setSearch(e.target.value)} />
        </Field>
        <MemberFilters qs={qs} departments={departments} />
      </Card>

      <ErrorText>{error}</ErrorText>

      <p className="text-sm text-zinc-500">
        {loading ? 'Loading...' : `Showing ${visible.length} of ${members.length} members`}
      </p>

      <Card className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-600">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="hidden px-4 py-3 font-medium md:table-cell">Roll No</th>
              <th className="hidden px-4 py-3 font-medium lg:table-cell">Email</th>
              <th className="px-4 py-3 font-medium">Department</th>
              <th className="px-4 py-3 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-zinc-500">
                  Loading members...
                </td>
              </tr>
            ) : visible.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-zinc-500">
                  {members.length === 0 ? 'No members added yet.' : 'No members match these filters.'}
                </td>
              </tr>
            ) : (
              visible.map((m) => (
                <tr key={m.id} className={m.is_active ? '' : 'bg-zinc-50 text-zinc-500'}>
                  <td className="px-4 py-3">
                    <Link href={`/members/${m.id}`} className="font-medium hover:underline">
                      {m.name}
                    </Link>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                      <MemberTypeBadge type={m.member_type} />
                      {!m.is_active && <Badge>Inactive</Badge>}
                      <span className="text-xs text-zinc-500 md:hidden">{m.roll_no}</span>
                    </div>
                  </td>
                  <td className="hidden px-4 py-3 text-zinc-600 md:table-cell">{m.roll_no ?? '—'}</td>
                  <td className="hidden px-4 py-3 text-zinc-600 lg:table-cell">{m.email ?? '—'}</td>
                  <td className="px-4 py-3 text-zinc-600">{m.department ?? '—'}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1.5">
                      <Button className="px-2.5 py-1 text-xs" onClick={() => { setError(null); setEditing(m) }} disabled={busyId === m.id}>
                        Edit
                      </Button>
                      <Button
                        className="px-2.5 py-1 text-xs"
                        onClick={() => toggleActive(m)}
                        disabled={busyId === m.id}
                      >
                        {m.is_active ? 'Deactivate' : 'Reactivate'}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>

      <Modal open={adding} onClose={() => setAdding(false)} title="Add member" error={error}>
        <MemberForm
          departments={departments}
          submitLabel="Add member"
          onSubmit={addMember}
          onCancel={() => setAdding(false)}
        />
      </Modal>

      <Modal open={editing !== null} onClose={() => setEditing(null)} title="Edit member" error={error}>
        {editing && (
          <MemberForm
            key={editing.id}
            initial={editing}
            departments={departments}
            submitLabel="Save changes"
            onSubmit={async (values) => {
              const ok = await updateMember(editing.id, values)
              if (ok) setEditing(null)
              return ok
            }}
            onCancel={() => setEditing(null)}
          />
        )}
      </Modal>
    </PageShell>
  )
}
