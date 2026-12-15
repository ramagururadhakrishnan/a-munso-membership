'use client'

import { useCallback } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'

/**
 * Filter state kept in the URL query string, so filtered views survive
 * back/forward navigation and can be shared. Links stay relative.
 *
 * Components using this must sit inside a <Suspense> boundary.
 */
export function useQueryState() {
  const searchParams = useSearchParams()
  const pathname = usePathname()
  const router = useRouter()

  const get = useCallback((key: string) => searchParams.get(key) ?? '', [searchParams])

  const set = useCallback(
    (updates: Record<string, string>) => {
      const params = new URLSearchParams(searchParams.toString())
      for (const [key, value] of Object.entries(updates)) {
        if (value) params.set(key, value)
        else params.delete(key)
      }
      const qs = params.toString()
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    },
    [pathname, router, searchParams]
  )

  return { get, set, queryString: searchParams.toString() }
}
