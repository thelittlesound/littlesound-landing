// Supabase returns at most 1,000 rows per request and doesn't say when it cut
// the rest. Read a whole table through this so nothing goes missing quietly.

export const PAGE = 1000;

/** `page` must use a stable order (e.g. by id) and .range(from, to). */
export async function allRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>
): Promise<{ data: T[]; error: { message: string } | null }> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) return { data: out, error };
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < PAGE) return { data: out, error: null };
  }
}
