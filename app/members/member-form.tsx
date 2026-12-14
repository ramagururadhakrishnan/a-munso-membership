'use client'

import { useState } from 'react'
import type { Member, MemberType } from '@/lib/types'
import { Button, Field, Input, cx } from '@/app/components/ui'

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
    <form onSubmit={handleSubmit} className="space-y-4">
      <Field label="Full name">
        <Input required autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <fieldset>
        <legend className="mb-1.5 text-xs font-medium text-muted">Member type</legend>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ['club', 'Club member'],
              ['core', 'Core team'],
            ] as const
          ).map(([value, label]) => (
            <label
              key={value}
              className={cx(
                'flex h-10 cursor-pointer items-center justify-center rounded-md border text-sm font-medium transition-colors',
                memberType === value ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-surface text-ink hover:bg-sunken'
              )}
            >
              <input
                type="radio"
                name="member_type"
                value={value}
                checked={memberType === value}
                onChange={() => setMemberType(value as MemberType)}
                className="sr-only"
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Roll No">
          <Input value={rollNo} onChange={(e) => setRollNo(e.target.value)} />
        </Field>
        <Field label="Department / team">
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
      </div>
      <Field label="Email" hint="Optional. Roll no and email must be unique.">
        <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <div className="flex gap-2 pt-2">
        {onCancel && (
          <Button onClick={onCancel} className="flex-1">
            Cancel
          </Button>
        )}
        <Button type="submit" variant="primary" disabled={saving} className="flex-1">
          {saving ? 'Saving…' : submitLabel}
        </Button>
      </div>
    </form>
  )
}
