const PAGE_SIZE = 1000

type PageResult<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>

/**
 * Supabase caps a single select at 1000 rows by default. Fetch every page so
 * stats stay correct once attendance grows past that.
 *
 * `page(from, to)` must build a fresh query with `.range(from, to)` and a
 * stable `.order(...)`, otherwise pages can overlap or skip rows.
 */
export async function fetchAll<T>(page: (from: number, to: number) => PageResult<T>): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1)
    if (error) throw new Error(error.message)
    const batch = data ?? []
    rows.push(...batch)
    if (batch.length < PAGE_SIZE) return rows
  }
}

/** Turn an unknown thrown value into a message for the UI. */
export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}
