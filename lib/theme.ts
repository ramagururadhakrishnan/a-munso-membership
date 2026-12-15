'use client'

import { useSyncExternalStore } from 'react'

export type ThemePref = 'light' | 'dark' | 'system'

const KEY = 'theme'
const listeners = new Set<() => void>()

function read(): ThemePref {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system'
  }
}

/** Same rule as the inline script in app/layout.tsx. */
function apply(pref: ThemePref) {
  const dark = pref === 'dark' || (pref === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light')
}

export function setThemePref(pref: ThemePref) {
  try {
    if (pref === 'system') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, pref)
  } catch {}
  apply(pref)
  listeners.forEach((l) => l())
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  const mq = matchMedia('(prefers-color-scheme: dark)')
  const onSystem = () => {
    if (read() === 'system') apply('system')
    cb()
  }
  mq.addEventListener('change', onSystem)
  return () => {
    listeners.delete(cb)
    mq.removeEventListener('change', onSystem)
  }
}

/** Theme preference; 'system' during server render so hydration matches. */
export function useThemePref(): ThemePref {
  return useSyncExternalStore(subscribe, read, () => 'system')
}
