'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { formatDate } from '@/app/components/filters'
import { cx } from '@/app/components/ui'

/* Single-series charts: one hue (the action blue), so no legend is needed —
   the card title names what is plotted. Status colours are never used here. */

export type TrendPoint = { id: string; title: string; date: string; present: number; marked: number; value: number }
export type DeptRow = { dept: string; members: number; avg: number }

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, width] as const
}

function ChartCard({
  title,
  subtitle,
  children,
  table,
}: {
  title: string
  subtitle: string
  children: ReactNode
  table: ReactNode
}) {
  return (
    <section className="flex flex-col rounded-xl border border-line bg-surface p-4 shadow-card sm:p-5">
      <h2 className="font-serif text-xl text-ink">{title}</h2>
      <p className="text-xs text-muted">{subtitle}</p>
      <div className="mt-4 flex-1">{children}</div>
      <details className="no-print mt-3 text-xs text-muted">
        <summary className="cursor-pointer select-none hover:text-ink">View as table</summary>
        <div className="mt-2 max-h-48 overflow-auto">{table}</div>
      </details>
    </section>
  )
}

function Tooltip({ x, y, children, width }: { x: number; y: number; children: ReactNode; width: number }) {
  const left = Math.min(Math.max(x - 90, 0), Math.max(width - 180, 0))
  return (
    <div
      role="status"
      className="pointer-events-none absolute z-10 w-[180px] rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-pop"
      style={{ left, top: Math.max(y - 84, 0) }}
    >
      {children}
    </div>
  )
}

/* ------------------------------------------------------------------ Trend */

export function TrendChart({ points }: { points: TrendPoint[] }) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const H = 200
  const pad = { top: 12, right: 16, bottom: 28, left: 36 }
  const innerW = Math.max(width - pad.left - pad.right, 0)
  const innerH = H - pad.top - pad.bottom
  const n = points.length
  const x = (i: number) => pad.left + (n === 1 ? innerW / 2 : (i / (n - 1)) * innerW)
  const y = (v: number) => pad.top + innerH - (v / 100) * innerH
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.value)}`).join(' ')
  const area = n > 1 ? `${line} L${x(n - 1)},${y(0)} L${x(0)},${y(0)} Z` : ''
  // Thin the x labels so they never collide (~70px each).
  const every = Math.max(1, Math.ceil((n * 70) / Math.max(innerW, 1)))
  const hp = hover !== null ? points[hover] : null

  const table = (
    <table className="w-full text-left">
      <thead>
        <tr className="text-muted">
          <th className="py-1 font-medium">Event</th>
          <th className="py-1 font-medium">Date</th>
          <th className="py-1 text-right font-medium">Present</th>
        </tr>
      </thead>
      <tbody className="text-ink">
        {points.map((p) => (
          <tr key={p.id} className="border-t border-line">
            <td className="py-1 pr-2">{p.title}</td>
            <td className="py-1 pr-2 tabular-nums">{formatDate(p.date)}</td>
            <td className="py-1 text-right tabular-nums">
              {p.present}/{p.marked} · {p.value}%
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )

  return (
    <ChartCard
      title="Attendance by event"
      subtitle="Share of marked members who were present"
      table={points.length ? table : <p>No events with attendance yet.</p>}
    >
      <div ref={ref} className="relative" onPointerLeave={() => setHover(null)}>
        {points.length === 0 ? (
          <div className="flex h-[200px] items-center justify-center rounded-lg bg-sunken text-sm text-muted">
            No attendance marked in this period yet
          </div>
        ) : (
          width > 0 && (
            <svg width={width} height={H} role="img" aria-label={`Attendance across ${n} events`}>
              {[0, 25, 50, 75, 100].map((t) => (
                <g key={t}>
                  <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
                  <text x={pad.left - 8} y={y(t) + 4} textAnchor="end" fontSize={11} fill="var(--muted)">
                    {t}%
                  </text>
                </g>
              ))}
              {area && <path d={area} fill="var(--accent)" opacity={0.1} />}
              {n > 1 && (
                <path d={line} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
              )}
              {n === 1 && (
                // One event: a single column reads better than a lone dot.
                <rect
                  x={x(0) - 12}
                  y={y(points[0].value)}
                  width={24}
                  height={Math.max(y(0) - y(points[0].value), 0)}
                  rx={4}
                  fill="var(--accent)"
                />
              )}
              {hp && hover !== null && (
                <line x1={x(hover)} x2={x(hover)} y1={pad.top} y2={y(0)} stroke="var(--muted)" strokeWidth={1} />
              )}
              {n > 1 &&
                points.map((p, i) => (
                  <circle
                    key={p.id}
                    cx={x(i)}
                    cy={y(p.value)}
                    r={hover === i ? 5.5 : 4}
                    fill="var(--accent)"
                    stroke="var(--surface)"
                    strokeWidth={2}
                  />
                ))}
              {points.map((p, i) =>
                i % every === 0 || i === n - 1 ? (
                  <text key={p.id} x={x(i)} y={H - 8} textAnchor="middle" fontSize={11} fill="var(--muted)">
                    {formatDate(p.date, false)}
                  </text>
                ) : null
              )}
              {/* Hit areas: full-height columns, bigger than the marks, focusable. */}
              {points.map((p, i) => {
                const w = n === 1 ? 48 : innerW / Math.max(n - 1, 1)
                return (
                  <rect
                    key={p.id}
                    x={x(i) - w / 2}
                    y={pad.top}
                    width={w}
                    height={innerH}
                    fill="transparent"
                    tabIndex={0}
                    aria-label={`${p.title}, ${formatDate(p.date)}: ${p.present} of ${p.marked} present, ${p.value}%`}
                    onPointerEnter={() => setHover(i)}
                    onFocus={() => setHover(i)}
                    onBlur={() => setHover(null)}
                    className="focus:outline-none"
                  />
                )
              })}
            </svg>
          )
        )}
        {hp && hover !== null && (
          <Tooltip x={x(hover)} y={y(hp.value)} width={width}>
            <p className="text-base font-semibold tabular-nums text-ink">{hp.value}%</p>
            <p className="text-muted">
              {hp.present} of {hp.marked} present
            </p>
            <p className="mt-1 truncate font-medium text-ink">{hp.title}</p>
            <p className="text-muted">{formatDate(hp.date)}</p>
          </Tooltip>
        )}
      </div>
      {points.length === 1 && (
        <p className="mt-2 text-xs text-muted">The trend line appears once two or more events have attendance.</p>
      )}
    </ChartCard>
  )
}

/* ------------------------------------------------------------- Departments */

export function DeptBars({ rows }: { rows: DeptRow[] }) {
  const [hover, setHover] = useState<string | null>(null)
  const table = (
    <table className="w-full text-left">
      <thead>
        <tr className="text-muted">
          <th className="py-1 font-medium">Department</th>
          <th className="py-1 text-right font-medium">Members</th>
          <th className="py-1 text-right font-medium">Avg</th>
        </tr>
      </thead>
      <tbody className="text-ink">
        {rows.map((r) => (
          <tr key={r.dept} className="border-t border-line">
            <td className="py-1">{r.dept}</td>
            <td className="py-1 text-right tabular-nums">{r.members}</td>
            <td className="py-1 text-right tabular-nums">{r.avg}%</td>
          </tr>
        ))}
      </tbody>
    </table>
  )

  return (
    <ChartCard
      title="By department"
      subtitle="Average attendance of members in each department"
      table={rows.length ? table : <p>No departments yet.</p>}
    >
      {rows.length === 0 ? (
        <div className="flex h-[200px] items-center justify-center rounded-lg bg-sunken text-sm text-muted">
          No department data in this period
        </div>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li
              key={r.dept}
              tabIndex={0}
              onPointerEnter={() => setHover(r.dept)}
              onPointerLeave={() => setHover(null)}
              onFocus={() => setHover(r.dept)}
              onBlur={() => setHover(null)}
              aria-label={`${r.dept}: ${r.avg}% average across ${r.members} member${r.members === 1 ? '' : 's'}`}
              className="group rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              <div className="mb-1 flex items-baseline justify-between gap-3 text-xs">
                <span className="truncate font-medium text-ink">{r.dept}</span>
                <span className="shrink-0 text-muted">
                  {hover === r.dept ? `${r.members} member${r.members === 1 ? '' : 's'}` : ''}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-3 flex-1">
                  <div
                    className={cx('h-full rounded-r-[4px] bg-accent transition-opacity', hover && hover !== r.dept && 'opacity-50')}
                    style={{ width: `${Math.max(r.avg, 0.5)}%` }}
                  />
                </div>
                <span className="w-12 text-right text-sm font-semibold tabular-nums text-ink">{r.avg}%</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </ChartCard>
  )
}
