'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/utils/supabase/client'
import Navbar from '@/app/components/Navbar'

type Member = {
  id: string
  name: string
  roll_no: string | null
  email: string | null
  member_type: 'club' | 'core'
  department: string | null
  is_active: boolean
}

export default function MembersPage() {
  const supabase = createClient()
  const [members, setMembers] = useState<Member[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [name, setName] = useState('')
  const [rollNo, setRollNo] = useState('')
  const [email, setEmail] = useState('')
  const [memberType, setMemberType] = useState<'club' | 'core'>('club')
  const [department, setDepartment] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let ignore = false
    async function load() {
      const { data, error } = await supabase
        .from('members')
        .select('*')
        .order('created_at', { ascending: false })

      if (!ignore) {
        if (error) setError(error.message)
        else setMembers(data ?? [])
        setLoading(false)
      }
    }
    load()
    return () => {
      ignore = true
    }
  }, [supabase])

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setSaving(true)

    const { data, error } = await supabase
      .from('members')
      .insert({
        name: name.trim(),
        roll_no: rollNo.trim() || null,
        email: email.trim() || null,
        member_type: memberType,
        department: department.trim() || null,
      })
      .select()
      .single()

    setSaving(false)

    if (error) {
      setError(error.message)
      return
    }

    if (data) setMembers((prev) => [data, ...prev])
    setName('')
    setRollNo('')
    setEmail('')
    setDepartment('')
  }

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900">
      <Navbar />
      <main className="mx-auto max-w-4xl space-y-6 px-4 py-6">
        <h1 className="text-2xl font-semibold">Members</h1>

        <form
          onSubmit={handleAddMember}
          className="grid gap-3 rounded-lg border border-zinc-200 bg-white p-4 sm:grid-cols-2"
        >
          <input
            required
            placeholder="Full name *"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
          />
          <input
            placeholder="Roll No (optional)"
            value={rollNo}
            onChange={(e) => setRollNo(e.target.value)}
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
          />
          <input
            type="email"
            placeholder="Email (optional)"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
          />
          <input
            placeholder="Department / Team (e.g., Tech, PR)"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
          />
          <select
            value={memberType}
            onChange={(e) => setMemberType(e.target.value as 'club' | 'core')}
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
          >
            <option value="club">Club Member</option>
            <option value="core">Core Team</option>
          </select>
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? 'Adding...' : 'Add Member'}
          </button>
        </form>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-600">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Roll No</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Department</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-zinc-500">
                    Loading members...
                  </td>
                </tr>
              ) : members.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-zinc-500">
                    No members added yet.
                  </td>
                </tr>
              ) : (
                members.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3 font-medium">{m.name}</td>
                    <td className="px-4 py-3 text-zinc-600">{m.roll_no ?? '—'}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          m.member_type === 'core'
                            ? 'bg-purple-100 text-purple-700'
                            : 'bg-blue-100 text-blue-700'
                        }`}
                      >
                        {m.member_type}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-zinc-600">{m.department ?? '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  )
}