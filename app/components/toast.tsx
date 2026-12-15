'use client'

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { IconAlert, IconCheck, IconInfo, IconX } from './icons'

type Tone = 'success' | 'error' | 'info'
type ToastInput = {
  message: string
  tone?: Tone
  action?: { label: string; onClick: () => void }
  /** ms; errors stay longer by default. */
  duration?: number
}
type ToastItem = ToastInput & { id: number }

const ToastContext = createContext<(t: ToastInput) => void>(() => {})

/** Show a short message: `const toast = useToast(); toast({ message: 'Saved' })` */
export function useToast() {
  return useContext(ToastContext)
}

const toneStyle: Record<Tone, { icon: ReactNode; className: string }> = {
  success: { icon: <IconCheck size={16} />, className: 'text-present' },
  error: { icon: <IconAlert size={16} />, className: 'text-absent' },
  info: { icon: <IconInfo size={16} />, className: 'text-accent' },
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const nextId = useRef(1)

  const dismiss = useCallback((id: number) => setItems((prev) => prev.filter((t) => t.id !== id)), [])

  const show = useCallback(
    (t: ToastInput) => {
      const id = nextId.current++
      setItems((prev) => [...prev.slice(-2), { ...t, id }])
      const ms = t.duration ?? (t.tone === 'error' ? 7000 : t.action ? 6000 : 3500)
      window.setTimeout(() => dismiss(id), ms)
    },
    [dismiss]
  )

  const value = useMemo(() => show, [show])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="no-print pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-20 lg:items-end lg:px-6"
      >
        {items.map((t) => {
          const tone = toneStyle[t.tone ?? 'info']
          return (
            <div
              key={t.id}
              role={t.tone === 'error' ? 'alert' : 'status'}
              className="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-lg border border-line bg-surface px-4 py-3 text-sm text-ink shadow-pop"
            >
              <span className={tone.className}>{tone.icon}</span>
              <span className="min-w-0 flex-1">{t.message}</span>
              {t.action && (
                <button
                  onClick={() => {
                    t.action?.onClick()
                    dismiss(t.id)
                  }}
                  className="shrink-0 rounded-md px-2 py-1 font-semibold text-accent hover:bg-accent-soft"
                >
                  {t.action.label}
                </button>
              )}
              <button
                onClick={() => dismiss(t.id)}
                aria-label="Dismiss"
                className="shrink-0 rounded p-1 text-muted hover:bg-sunken hover:text-ink"
              >
                <IconX size={14} />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}
