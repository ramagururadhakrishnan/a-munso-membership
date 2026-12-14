'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/utils/supabase/client'
import { loadMembers } from '@/lib/data'
import { errorMessage } from '@/lib/fetch-all'
import { downloadCsv, parseCsv } from '@/lib/csv'
import type { Member, MemberType } from '@/lib/types'
import { Badge, Button, Card, ErrorText, MemberTypeBadge, } from '@/app/components/ui'
import { PageShell } from '@/app/components/app-shell'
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
  status: 'ready' | 'skip' | 'error'
  message?: string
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
    const type = parseType(cell('member_type'))
    const values: MemberInput = {
      name: cell('name').replace(/\s+/g, ' '),
      roll_no: cell('roll_no') || null,
      email: cell('email').toLowerCase() || null,
      member_type: type ?? 'club',
      department: cell('department') || null,
    }
    const roll = values.roll_no?.toLowerCase()
    const email = values.email

    if (!values.name) return { line, values, status: 'error', message: 'Name is missing' }
    if (type === null) return { line, values, status: 'error', message: `Type "${cell('member_type')}" must be club or core` }
    if (email && !EMAIL_RE.test(email)) return { line, values, status: 'error', message: 'Invalid email' }
    if (roll && takenRoll.has(roll)) return { line, values, status: 'skip', message: 'Roll no already exists' }
    if (email && takenEmail.has(email)) return { line, values, status: 'skip', message: 'Email already exists' }
    if (roll && fileRoll.has(roll))
      return { line, values, status: 'error', message: `Same roll no as line ${fileRoll.get(roll)}` }
    if (email && fileEmail.has(email))
      return { line, values, status: 'error', message: `Same email as line ${fileEmail.get(email)}` }

    if (roll) fileRoll.set(roll, line)
    if (email) fileEmail.set(email, line)
    return { line, values, status: 'ready' }
  })

  return { rows }
}

export default function ImportView() {
  const [existing, setExisting] = useState<Member[] | null>(null)
  const [fileName, setFileName] = useState('')
  const [rows, setRows] = useState<Row[]>([])
  const [error, setError] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  const [result, setResult] = useState<string | null>(null)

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

  async function handleFile(file: File | undefined) {
    setError(null)
    setResult(null)
    setRows([])
    if (!file || !existing) return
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
      setResult(`Imported ${inserted} member${inserted === 1 ? '' : 's'}.`)
      setRows([])
      setFileName('')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setImporting(false)
    }
  }

  return (
    <PageShell title="Import members from CSV">
      <Link href="/members" className="text-sm text-blue-600 hover:underline">
        ← Back to Members
      </Link>

      <Card className="space-y-3 p-4 text-sm">
        <p>
          Columns: <code className="rounded bg-zinc-100 px-1">name</code> (required),{' '}
          <code className="rounded bg-zinc-100 px-1">roll_no</code>,{' '}
          <code className="rounded bg-zinc-100 px-1">email</code>,{' '}
          <code className="rounded bg-zinc-100 px-1">member_type</code> (club or core, blank = club),{' '}
          <code className="rounded bg-zinc-100 px-1">department</code>. Members whose roll no or email already exists
          are skipped.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => downloadCsv('amunso-members-template.csv', TEMPLATE)}>Download template</Button>
          <label className="inline-flex cursor-pointer items-center rounded-md border border-blue-600 bg-blue-600 px-3 py-2 font-medium text-white hover:bg-blue-700">
            {existing ? 'Choose CSV file' : 'Loading...'}
            <input
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              disabled={!existing || importing}
              onChange={(e) => {
                handleFile(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </label>
          {fileName && <span className="text-zinc-500">{fileName}</span>}
        </div>
      </Card>

      <ErrorText>{error}</ErrorText>
      {result && (
        <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {result}{' '}
          <Link href="/members" className="font-medium underline">
            View members
          </Link>
        </p>
      )}

      {rows.length > 0 && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2 text-sm">
              <Badge tone="present">{counts.ready} ready</Badge>
              <Badge tone="neutral">{counts.skip} skipped</Badge>
              <Badge tone="absent">{counts.error} with errors</Badge>
            </div>
            <Button variant="primary" onClick={handleImport} disabled={importing || counts.ready === 0}>
              {importing ? 'Importing...' : `Import ${counts.ready} member${counts.ready === 1 ? '' : 's'}`}
            </Button>
          </div>
          {counts.error > 0 && (
            <p className="text-xs text-zinc-500">Rows with errors are not imported. Fix them in the file and re-upload.</p>
          )}

          <Card className="max-h-[60vh] overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 border-b border-zinc-200 bg-zinc-50 text-zinc-600">
                <tr>
                  <th className="px-3 py-2 font-medium">Line</th>
                  <th className="px-3 py-2 font-medium">Name</th>
                  <th className="px-3 py-2 font-medium">Roll No</th>
                  <th className="px-3 py-2 font-medium">Type</th>
                  <th className="px-3 py-2 font-medium">Department</th>
                  <th className="px-3 py-2 font-medium">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {rows.map((r) => (
                  <tr key={r.line} className={r.status === 'error' ? 'bg-red-50' : r.status === 'skip' ? 'text-zinc-400' : ''}>
                    <td className="px-3 py-2 tabular-nums text-zinc-500">{r.line}</td>
                    <td className="px-3 py-2">
                      {r.values.name || '—'}
                      {r.values.email && <div className="text-xs text-zinc-500">{r.values.email}</div>}
                    </td>
                    <td className="px-3 py-2">{r.values.roll_no ?? '—'}</td>
                    <td className="px-3 py-2">
                      <MemberTypeBadge type={r.values.member_type} />
                    </td>
                    <td className="px-3 py-2">{r.values.department ?? '—'}</td>
                    <td className="px-3 py-2 text-xs">
                      {r.status === 'ready' ? (
                        <span className="text-emerald-700">Ready</span>
                      ) : (
                        <span className={r.status === 'error' ? 'text-red-700' : ''}>{r.message}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}
    </PageShell>
  )
}
