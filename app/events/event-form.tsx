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
    <form onSubmit={handleSubmit} className="space-y-4">
      <Field label="Title">
        <Input required placeholder="e.g. Mock MUN: Security Council" value={title} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date">
          <Input type="date" required value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
        </Field>
        <Field label="Category">
          <Input
            list="category-options"
            placeholder="Session, Workshop…"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          />
          <datalist id="category-options">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
      </div>
      <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-line bg-sunken/50 p-3">
        <input
          type="checkbox"
          className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
          checked={mandatory}
          onChange={(e) => setMandatory(e.target.checked)}
        />
        <span>
          <span className="block text-sm font-medium text-ink">Mandatory event</span>
          <span className="block text-xs text-muted">Shown with a gold badge on the events list.</span>
        </span>
      </label>
      <div className="flex gap-2 pt-2">
        <Button onClick={onCancel} className="flex-1">
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={saving} className="flex-1">
          {saving ? 'Saving…' : submitLabel}
        </Button>
      </div>
    </form>
  )
}
