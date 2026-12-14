'use client'

import { useState } from 'react'
import type { Member, MemberType } from '@/lib/types'
import { Button, Field, Input, Select } from '@/app/components/ui'

export type MemberInput = {
  name: string
  roll_no: string | null
  email: string | null
  member_type: MemberType
  department: string | null
}

/** Add/edit form. Mount with a `key` so it resets when switching members. */
export default function MemberForm({
  initial,
  departments,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: Member
  departments: string[]
  submitLabel: string
  onSubmit: (values: MemberInput) => Promise<boolean>
  onCancel?: () => void
}) {
  const [name, setName] = useState(initial?.name ?? '')
  const [rollNo, setRollNo] = useState(initial?.roll_no ?? '')
  const [email, setEmail] = useState(initial?.email ?? '')
  const [memberType, setMemberType] = useState<MemberType>(initial?.member_type ?? 'club')
  const [department, setDepartment] = useState(initial?.department ?? '')
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault()
    setSaving(true)
    const ok = await onSubmit({
      name: name.trim(),
      roll_no: rollNo.trim() || null,
      email: email.trim().toLowerCase() || null,
      member_type: memberType,
      department: department.trim() || null,
    })
    setSaving(false)
    if (ok && !initial) {
      setName('')
      setRollNo('')
      setEmail('')
      setDepartment('')
    }
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-3 sm:grid-cols-2">
      <Field label="Full name *">
        <Input required value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Roll No">
        <Input value={rollNo} onChange={(e) => setRollNo(e.target.value)} />
      </Field>
      <Field label="Email">
        <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Field label="Department / Team">
        <Input
          list="department-options"
          placeholder="e.g. Tech, PR"
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
        />
        <datalist id="department-options">
          {departments.map((d) => (
            <option key={d} value={d} />
          ))}
        </datalist>
      </Field>
      <Field label="Type">
        <Select value={memberType} onChange={(e) => setMemberType(e.target.value as MemberType)}>
          <option value="club">Club Member</option>
          <option value="core">Core Team</option>
        </Select>
      </Field>
      <div className="flex items-end justify-end gap-2">
        {onCancel && <Button onClick={onCancel}>Cancel</Button>}
        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? 'Saving...' : submitLabel}
        </Button>
      </div>
    </form>
  )
}
