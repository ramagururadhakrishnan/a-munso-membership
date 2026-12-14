'use client'

import { useState } from 'react'
import type { EventItem } from '@/lib/types'
import { Button, Field, Input } from '@/app/components/ui'

export type EventInput = Pick<EventItem, 'title' | 'event_date' | 'category' | 'mandatory'>

/** Add/edit event form. Mount with a `key` so it resets when switching events. */
export default function EventForm({
  initial,
  categories,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: EventInput
  categories: string[]
  submitLabel: string
  onSubmit: (values: EventInput) => Promise<boolean>
  onCancel: () => void
}) {
  const [title, setTitle] = useState(initial.title)
  const [eventDate, setEventDate] = useState(initial.event_date)
  const [category, setCategory] = useState(initial.category)
  const [mandatory, setMandatory] = useState(initial.mandatory)
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault()
    setSaving(true)
    await onSubmit({
      title: title.trim(),
      event_date: eventDate,
      category: category.trim() || 'General',
      mandatory,
    })
    setSaving(false)
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-3 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <Field label="Title *">
          <Input
            required
            placeholder="e.g. Weekly Mock MUN"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </Field>
      </div>
      <Field label="Date *">
        <Input type="date" required value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
      </Field>
      <Field label="Category">
        <Input
          list="category-options"
          placeholder="Session, Meeting, Workshop"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        />
        <datalist id="category-options">
          {categories.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </Field>
      <label className="flex items-center gap-2 text-sm text-zinc-700">
        <input
          type="checkbox"
          className="h-4 w-4"
          checked={mandatory}
          onChange={(e) => setMandatory(e.target.checked)}
        />
        Mandatory event
      </label>
      <div className="flex justify-end gap-2">
        <Button onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? 'Saving...' : submitLabel}
        </Button>
      </div>
    </form>
  )
}
