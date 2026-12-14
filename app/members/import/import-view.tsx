'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/utils/supabase/client'
import { loadMembers } from '@/lib/data'
import { errorMessage } from '@/lib/fetch-all'
import { downloadCsv, parseCsv } from '@/lib/csv'
import type { Member, MemberType } from '@/lib/types'
import AppShell from '@/app/components/app-shell'
import { IconAlert, IconCheck, IconChevronLeft, IconDownload, IconFile, IconUpload } from '@/app/components/icons'
import { useToast } from '@/app/components/toast'
import { Badge, Button, ErrorText, LinkButton, PageHeader, cx } from '@/app/components/ui'
import type { MemberInput } from '../member-form'

const TEMPLATE = 'name,roll_no,email,member_type,department\r\nJane Doe,CB.EN.U4CSE21001,jane@example.com,club,Tech\r\n'

/** Accepted header spellings, normalised to lowercase with no spaces/underscores. */
const HEADER_ALIASES: Record<keyof MemberInput, string[]> = {
  name: ['name', 'fullname', 'membername', 'studentname'],
  roll_no: ['rollno', 'roll', 'rollnumber', 'registerno', 'regno'],
  email: ['email', 'emailaddress', 'mail', 'emailid'],
  member_type: ['membertype', 'type', 'role'],
  department: ['department', 'dept', 'team'],
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const CHUNK = 200

type Row = {
  line: number
  values: MemberInput
  /** Cell text as it appears in the file, for showing invalid values. */
  rawType: string
  status: 'ready' | 'skip' | 'error'
  message?: string
  /** The column the error or skip reason belongs to, highlighted in the preview. */
  field?: keyof MemberInput
}

function normaliseHeader(h: string) {
  return h.toLowerCase().replace(/[\s_\-.]/g, '')
}

function parseType(raw: string): MemberType | null {
  const v = raw.trim().toLowerCase()
  if (!v || v.startsWith('club')) return 'club'
  if (v.startsWith('core')) return 'core'
  return null
}

function buildRows(text: string, existing: Member[]): { rows: Row[]; error?: string } {
  const table = parseCsv(text)
  if (table.length < 2) return { rows: [], error: 'The file has no data rows.' }

  const headers = table[0].map(normaliseHeader)
  const col = {} as Record<keyof MemberInput, number>
  for (const key of Object.keys(HEADER_ALIASES) as (keyof MemberInput)[]) {
    col[key] = headers.findIndex((h) => HEADER_ALIASES[key].includes(h))
  }
  if (col.name < 0) return { rows: [], error: 'Could not find a "name" column. Use the template headers.' }

  const takenRoll = new Set(existing.map((m) => m.roll_no?.trim().toLowerCase()).filter(Boolean))
  const takenEmail = new Set(existing.map((m) => m.email?.trim().toLowerCase()).filter(Boolean))
  const fileRoll = new Map<string, number>()
  const fileEmail = new Map<string, number>()

  const rows = table.slice(1).map((cells, i): Row => {
    const line = i + 2
    const cell = (k: keyof MemberInput) => (col[k] >= 0 ? (cells[col[k]] ?? '').trim() : '')
    const rawType = cell('member_type')
    const type = parseType(rawType)
    const values: MemberInput = {
      name: cell('name').replace(/\s+/g, ' '),
      roll_no: cell('roll_no') || null,
      email: cell('email').toLowerCase() || null,
      member_type: type ?? 'club',
      department: cell('department') || null,
    }
    const roll = values.roll_no?.toLowerCase()
    const email = values.email
    const base = { line, values, rawType }

    if (!values.name) return { ...base, status: 'error', message: 'Name is missing', field: 'name' }
    if (type === null) return { ...base, status: 'error', message: 'Type must be club or core', field: 'member_type' }
    if (email && !EMAIL_RE.test(email)) return { ...base, status: 'error', message: 'Invalid email', field: 'email' }
    if (roll && takenRoll.has(roll)) return { ...base, status: 'skip', message: 'Roll no already exists', field: 'roll_no' }
    if (email && takenEmail.has(email)) return { ...base, status: 'skip', message: 'Email already exists', field: 'email' }
    if (roll && fileRoll.has(roll))
      return { ...base, status: 'error', message: `Same roll no as line ${fileRoll.get(roll)}`, field: 'roll_no' }
    if (email && fileEmail.has(email))
      return { ...base, status: 'error', message: `Same email as line ${fileEmail.get(email)}`, field: 'email' }

    if (roll) fileRoll.set(roll, line)
    if (email) fileEmail.set(email, line)
    return { ...base, status: 'ready' }
  })

  return { rows }
}

const COLS: { key: keyof MemberInput; label: string }[] = [
  { key: 'name', label: 'Name' },
  { key: 'roll_no', label: 'Roll No' },
  { key: 'email', label: 'Email' },
  { key: 'member_type', label: 'Type' },
  { key: 'department', label: 'Department' },
]

export default function ImportView() {
  const toast = useToast()
  const inputRef = useRef<HTMLInputElement>(null)
  const [existing, setExisting] = useState<Member[] | null>(null)
  const [fileName, setFileName] = useState('')
  const [rows, setRows] = useState<Row[]>([])
  const [error, setError] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  const [result, setResult] = useState<number | null>(null)
  const [dragging, setDragging] = useState(false)
  const [show, setShow] = useState<'all' | 'error' | 'skip' | 'ready'>('all')

  useEffect(() => {
    let ignore = false
    loadMembers(createClient())
      .then((m) => !ignore && setExisting(m))
      .catch((err) => !ignore && setError(errorMessage(err)))
    return () => {
      ignore = true
    }
  }, [])

  const counts = useMemo(
    () => ({
      ready: rows.filter((r) => r.status === 'ready').length,
      skip: rows.filter((r) => r.status === 'skip').length,
      error: rows.filter((r) => r.status === 'error').length,
    }),
    [rows]
  )
  const shown = show === 'all' ? rows : rows.filter((r) => r.status === show)

  async function handleFile(file: File | undefined) {
    setError(null)
    setResult(null)
    setRows([])
    setShow('all')
    if (!file || !existing) return
    if (!/\.csv$/i.test(file.name) && file.type !== 'text/csv') {
      setError('Please choose a .csv file. In Excel or Google Sheets use File → Download → CSV.')
      return
    }
    setFileName(file.name)
    const { rows, error } = buildRows(await file.text(), existing)
    if (error) setError(error)
    setRows(rows)
  }

  async function handleImport() {
    const ready = rows.filter((r) => r.status === 'ready')
    if (ready.length === 0) return
    setImporting(true)
    setError(null)
    const supabase = createClient()
    let inserted = 0
    try {
      for (let i = 0; i < ready.length; i += CHUNK) {
        const batch = ready.slice(i, i + CHUNK).map((r) => r.values)
        const { data, error } = await supabase.from('members').insert(batch).select()
        if (error) throw new Error(`${error.message} (after ${inserted} members were imported)`)
        inserted += data?.length ?? 0
        setExisting((prev) => [...(prev ?? []), ...((data ?? []) as Member[])])
      }
      setResult(inserted)
      setRows([])
      setFileName('')
      toast({ tone: 'success', message: `Imported ${inserted} member${inserted === 1 ? '' : 's'}` })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setImporting(false)
    }
  }

  return (
    <AppShell>
      <PageHeader
        back={
          <Link href="/members" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
            <IconChevronLeft size={16} /> Members
          </Link>
        }
        eyebrow="Roster"
        title="Import members"
        description="Upload a CSV of your roster. You will see a preview before anything is saved."
        actions={
          <Button onClick={() => downloadCsv('amunso-members-template.csv', TEMPLATE)}>
            <IconDownload size={16} /> Download template
          </Button>
        }
      />

      {/* Drop zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          void handleFile(e.dataTransfer.files?.[0])
        }}
        className={cx(
          'rounded-xl border-2 border-dashed text-center transition-colors',
          fileName
            ? 'flex flex-wrap items-center gap-3 px-4 py-3 text-left'
            : 'flex flex-col items-center px-6 py-10',
          dragging ? 'border-accent bg-accent-soft' : 'border-line-strong bg-surface'
        )}
      >
        <div className={cx('rounded-full bg-sunken text-muted', fileName ? 'p-2' : 'mb-3 p-3')}>
          {fileName ? <IconFile /> : <IconUpload />}
        </div>
        {fileName ? (
          <p className="min-w-0 flex-1 truncate font-medium text-ink">{fileName}</p>
        ) : (
          <>
            <p className="font-serif text-xl text-ink">Drop a CSV file here</p>
            <p className="mt-1 max-w-md text-sm text-muted">
              Columns: <strong className="font-medium text-ink">name</strong> (required), roll_no, email, member_type
              (club or core, blank = club), department. People whose roll no or email already exists are skipped.
            </p>
          </>
        )}
        <Button
          variant={fileName ? 'secondary' : 'primary'}
          className={fileName ? undefined : 'mt-4'}
          disabled={!existing || importing}
          onClick={() => inputRef.current?.click()}
        >
          {existing ? (fileName ? 'Choose another file' : 'Choose CSV file') : 'Loading roster…'}
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => {
            void handleFile(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      </div>

      <ErrorText>{error}</ErrorText>

      {result !== null && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-xl border border-present/30 bg-present-soft px-4 py-3 text-sm text-present">
          <IconCheck size={18} />
          <span className="flex-1">
            Imported {result} member{result === 1 ? '' : 's'}.
          </span>
          <LinkButton href="/members" size="sm">
            View members
          </LinkButton>
        </div>
      )}

      {rows.length > 0 && (
        <section className="overflow-hidden rounded-xl border border-line bg-surface shadow-card">
          {/* Summary bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Show rows">
              {(
                [
                  ['all', `All ${rows.length}`],
                  ['ready', `${counts.ready} ready`],
                  ['skip', `${counts.skip} skipped`],
                  ['error', `${counts.error} with errors`],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  onClick={() => setShow(k)}
                  aria-pressed={show === k}
                  className={cx(
                    'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                    show === k ? 'border-accent bg-accent-soft text-accent' : 'border-line text-muted hover:text-ink'
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <Button variant="primary" onClick={handleImport} disabled={importing || counts.ready === 0}>
              {importing ? 'Importing…' : `Import ${counts.ready} member${counts.ready === 1 ? '' : 's'}`}
            </Button>
          </div>
          {counts.error > 0 && (
            <p className="flex items-center gap-2 border-b border-line bg-absent-soft px-4 py-2 text-xs text-absent">
              <IconAlert size={14} /> Rows with errors are not imported. Fix them in the file and upload it again.
            </p>
          )}

          <div className="max-h-[60vh] overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 z-10 bg-sunken text-xs text-muted">
                <tr>
                  <th className="px-3 py-2 font-medium">Line</th>
                  {COLS.map((c) => (
                    <th key={c.key} className="px-3 py-2 font-medium">
                      {c.label}
                    </th>
                  ))}
                  <th className="px-3 py-2 font-medium">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {shown.map((r) => (
                  <tr key={r.line} className={cx(r.status === 'skip' && 'text-muted', r.status === 'error' && 'bg-absent-soft/40')}>
                    <td className="px-3 py-2 tabular-nums text-muted">{r.line}</td>
                    {COLS.map((c) => {
                      const flagged = r.field === c.key && r.status !== 'ready'
                      const text =
                        c.key === 'member_type'
                          ? r.status === 'error' && r.field === 'member_type'
                            ? r.rawType
                            : r.values.member_type
                          : r.values[c.key]
                      return (
                        <td key={c.key} className="px-3 py-2">
                          <span
                            className={cx(
                              flagged &&
                                (r.status === 'error'
                                  ? 'rounded bg-absent-soft px-1.5 py-0.5 text-absent ring-1 ring-absent/40'
                                  : 'rounded bg-sunken px-1.5 py-0.5 ring-1 ring-line-strong')
                            )}
                          >
                            {text || (flagged ? '(empty)' : '—')}
                          </span>
                        </td>
                      )
                    })}
                    <td className="px-3 py-2 text-xs">
                      {r.status === 'ready' ? (
                        <Badge tone="present">Ready</Badge>
                      ) : r.status === 'skip' ? (
                        <span>Skipped · {r.message}</span>
                      ) : (
                        <span className="font-medium text-absent">{r.message}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </AppShell>
  )
}
