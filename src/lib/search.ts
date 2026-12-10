export type Searchable = { seq: number; description: string; supplier_sku: string | null; item_code: string | null }

const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9.£$%]+/g, " ").trim()

/**
 * A bare number matches seq exactly first (tape labels), then SKU / item code.
 * Otherwise every word must appear somewhere in description, SKU or item code (any order).
 */
export function searchItems<T extends Searchable>(items: T[], query: string, limit = 200): T[] {
  const q = query.trim()
  if (!q) return items.slice(0, limit)
  if (/^#?\d+$/.test(q)) {
    const n = Number(q.replace("#", ""))
    const exact = items.filter((i) => i.seq === n)
    const others = items.filter(
      (i) => i.seq !== n && (i.supplier_sku?.includes(q) || i.item_code?.includes(q) || clean(i.description).includes(q)),
    )
    return [...exact, ...others].slice(0, limit)
  }
  const words = clean(q).split(" ").filter(Boolean)
  const out: T[] = []
  for (const i of items) {
    const hay = clean(`${i.description} ${i.supplier_sku ?? ""} ${i.item_code ?? ""}`)
    if (words.every((w) => hay.includes(w))) {
      out.push(i)
      if (out.length >= limit) break
    }
  }
  return out
}
