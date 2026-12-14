'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/utils/supabase/client'
import { assertWritten, distinct, loadAttendance, loadEvents, loadMembers } from '@/lib/data'
import { errorMessage } from '@/lib/fetch-all'
import { downloadCsv, toCsv } from '@/lib/csv'
import { computeMemberStats } from '@/lib/stats'
import { useQueryState } from '@/lib/use-query-state'
import type { Attendance, EventItem, Member } from '@/lib/types'
import AppShell from '@/app/components/app-shell'
import { ActiveChips, MemberFilterPills, SearchBox, matchesMemberFilters, memberFilterChips } from '@/app/components/filters'
import { IconDownload, IconEdit, IconPlus, IconRefresh, IconUpload, IconUsers, IconX } from '@/app/components/icons'
import { useToast } from '@/app/components/toast'
import {
  Avatar,
  Badge,
  Button,
  Drawer,
  EmptyState,
  ErrorState,
  LinkButton,
  Menu,
  MemberTypeBadge,
  PageHeader,
  Percent,
  ProgressBar,
  SkeletonRows,
  cx,
  useConfirm,
} from '@/app/components/ui'
import MemberForm, { type MemberInput } from './member-form'

const byName = (a: Member, b: Member) => a.name.localeCompare(b.name)

export default function MembersView() {
  const qs = useQueryState()
  const toast = useToast()
  const [confirm, confirmDialog] = useConfirm()
  const [members, setMembers] = useState<Member[]>([])
  const [events, setEvents] = useState<EventItem[]>([])
  const [attendance, setAttendance] = useState<Attendance[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [search, setSearch] = useState('')
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Member | null>(null)

  useEffect(() => {
    let ignore = false
    const supabase = createClient()
    Promise.all([loadMembers(supabase), loadEvents(supabase), loadAttendance(supabase)])
      .then(([m, e, a]) => {
        if (ignore) return
        setMembers(m)
        setEvents(e)
        setAttendance(a)
        setError(null)
      })
      .catch((err) => !ignore && setError(errorMessage(err)))
      .finally(() => !ignore && setLoading(false))
    return () => {
      ignore = true
    }
  }, [reloadKey])

  const retry = useCallback(() => {
    setLoading(true)
    setReloadKey((k) => k + 1)
  }, [])

  const departments = useMemo(() => distinct(members, (m) => m.department), [members])

  // All-time attendance %, same calculation as the dashboard.
  const percentById = useMemo(() => {
    const map = new Map<string, number | null>()
    for (const s of computeMemberStats(members, events, attendance)) map.set(s.member.id, s.percent)
    return map
  }, [members, events, attendance])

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
    setFormError(null)
    const { data, error } = await createClient().from('members').insert(values).select().single()
    if (error) {
      setFormError(error.message)
      return false
    }
    setMembers((prev) => [...prev, data].sort(byName))
    setAdding(false)
    toast({ tone: 'success', message: `Added ${data.name}` })
    return true
  }

  async function updateMember(id: string, values: Partial<Member>) {
    const { data, error } = await createClient().from('members').update(values).eq('id', id).select()
    if (error) throw new Error(error.message)
    assertWritten(data, 'update member')
    setMembers((prev) => prev.map((m) => (m.id === id ? (data[0] as Member) : m)).sort(byName))
  }

  async function saveEdit(id: string, values: MemberInput) {
    setFormError(null)
    try {
      await updateMember(id, values)
      setEditing(null)
      toast({ tone: 'success', message: 'Member updated' })
      return true
    } catch (err) {
      setFormError(errorMessage(err))
      return false
    }
  }

  async function toggleActive(m: Member) {
    if (m.is_active) {
      const ok = await confirm({
        title: `Deactivate ${m.name}?`,
        body: 'They will be hidden from attendance sheets and the default member list. Their attendance history is kept, and you can reactivate them at any time.',
        confirmLabel: 'Deactivate',
      })
      if (!ok) return
    }
    try {
      await updateMember(m.id, { is_active: !m.is_active })
      toast({
        tone: 'success',
        message: m.is_active ? `${m.name} deactivated` : `${m.name} reactivated`,
      })
    } catch (err) {
      toast({ tone: 'error', message: errorMessage(err) })
    }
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

  const chips = [
    ...(search ? [{ key: 'q', label: `“${search}”`, onRemove: () => setSearch('') }] : []),
    ...memberFilterChips(qs),
  ]
  const clearAll = () => {
    setSearch('')
    qs.set({ type: '', dept: '', status: '' })
  }

  const menuFor = (m: Member) => (
    <Menu
      label={`Actions for ${m.name}`}
      items={[
        {
          label: 'Edit',
          icon: <IconEdit size={16} />,
          onSelect: () => {
            setFormError(null)
            setEditing(m)
          },
        },
        m.is_active
          ? { label: 'Deactivate', icon: <IconX size={16} />, onSelect: () => toggleActive(m), danger: true }
          : { label: 'Reactivate', icon: <IconRefresh size={16} />, onSelect: () => toggleActive(m) },
      ]}
    />
  )

  return (
    <AppShell>
      <PageHeader
        eyebrow="Roster"
        title="Members"
        description={loading ? 'Loading…' : `${visible.length} of ${members.length} members shown`}
        actions={
          <>
            <Button
              variant="primary"
              onClick={() => {
                setFormError(null)
                setAdding(true)
              }}
            >
              <IconPlus size={16} /> Add<span className="hidden sm:inline">&nbsp;member</span>
            </Button>
            <LinkButton href="/members/import">
              <IconUpload size={16} /> Import<span className="hidden sm:inline">&nbsp;CSV</span>
            </LinkButton>
            <Button onClick={exportCsv} disabled={loading || visible.length === 0}>
              <IconDownload size={16} /> Export
            </Button>
          </>
        }
      />

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <SearchBox value={search} onChange={setSearch} placeholder="Search name, roll no, email" className="w-full sm:w-72" />
          <MemberFilterPills qs={qs} departments={departments} />
        </div>
        <ActiveChips chips={chips} onClearAll={clearAll} />
      </div>

      {error && <ErrorState message={error} onRetry={retry} />}

      <section className="overflow-hidden rounded-xl border border-line bg-surface shadow-card">
        {loading ? (
          <SkeletonRows rows={6} />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={<IconUsers />}
            title={members.length ? 'No members match' : 'No members yet'}
            action={
              members.length ? (
                <Button onClick={clearAll}>Clear filters</Button>
              ) : (
                <div className="flex flex-wrap justify-center gap-2">
                  <Button variant="primary" onClick={() => setAdding(true)}>
                    <IconPlus size={16} /> Add member
                  </Button>
                  <LinkButton href="/members/import">
                    <IconUpload size={16} /> Import CSV
                  </LinkButton>
                </div>
              )
            }
          >
            {members.length ? 'Try a different search or remove a filter.' : 'Add members one by one or import your roster from a CSV file.'}
          </EmptyState>
        ) : (
          <>
            {/* Desktop table */}
            <table className="hidden w-full text-left text-sm md:table">
              <thead className="bg-sunken text-xs text-muted">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Member</th>
                  <th className="px-4 py-2.5 font-medium">Department</th>
                  <th className="hidden px-4 py-2.5 font-medium lg:table-cell">Email</th>
                  <th className="w-52 px-4 py-2.5 text-right font-medium">Attendance</th>
                  <th className="w-12 px-2 py-2.5">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {visible.map((m) => (
                  <tr key={m.id} className={cx('transition-colors hover:bg-sunken/60', !m.is_active && 'opacity-70')}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={m.name} core={m.member_type === 'core'} />
                        <div className="min-w-0">
                          <Link href={`/members/${m.id}`} className="font-medium text-ink hover:text-accent hover:underline">
                            {m.name}
                          </Link>
                          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                            <MemberTypeBadge type={m.member_type} />
                            <span className="tabular-nums">{m.roll_no ?? 'No roll no'}</span>
                            {!m.is_active && <Badge>Inactive</Badge>}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-muted">{m.department ?? '—'}</td>
                    <td className="hidden px-4 py-3 text-muted lg:table-cell">{m.email ?? '—'}</td>
                    <td className="px-4 py-3">
                      <ProgressBar value={percentById.get(m.id) ?? null} />
                    </td>
                    <td className="px-2 py-3">{menuFor(m)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Phone cards */}
            <ul className="divide-y divide-line md:hidden">
              {visible.map((m) => (
                <li key={m.id} className={cx('flex items-center gap-3 px-4 py-3', !m.is_active && 'opacity-70')}>
                  <Avatar name={m.name} core={m.member_type === 'core'} />
                  <Link href={`/members/${m.id}`} className="min-w-0 flex-1">
                    <p className="truncate font-medium text-ink">{m.name}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                      <MemberTypeBadge type={m.member_type} />
                      {m.department && <span>{m.department}</span>}
                      {!m.is_active && <Badge>Inactive</Badge>}
                    </p>
                  </Link>
                  <span className="text-sm">
                    <Percent value={percentById.get(m.id) ?? null} />
                  </span>
                  {menuFor(m)}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <Drawer
        open={adding}
        onClose={() => setAdding(false)}
        title="Add member"
        description="New members are active and appear on attendance sheets."
        error={formError}
      >
        {adding && (
          <MemberForm departments={departments} submitLabel="Add member" onSubmit={addMember} onCancel={() => setAdding(false)} />
        )}
      </Drawer>

      <Drawer open={editing !== null} onClose={() => setEditing(null)} title="Edit member" error={formError}>
        {editing && (
          <MemberForm
            key={editing.id}
            initial={editing}
            departments={departments}
            submitLabel="Save changes"
            onSubmit={(values) => saveEdit(editing.id, values)}
            onCancel={() => setEditing(null)}
          />
        )}
      </Drawer>

      {confirmDialog}
    </AppShell>
  )
}
