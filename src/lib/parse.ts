/**
 * Turns a costing sheet (array of rows from SheetJS, header:1) into intake rows.
 * Pure: no DOM, no SheetJS import, so it runs in tests and on the server.
 */

export type Cell = string | number | boolean | null | undefined
export type Field = "seq" | "sku" | "description" | "packText" | "pcs" | "qty" | "caseCost"

export const FIELD_LABELS: Record<Field, string> = {
  seq: "Sequence # (optional)",
  sku: "Supplier SKU",
  description: "Description",
  packText: "Pack text (optional)",
  pcs: "Pieces per case",
  qty: "Quantity (cases)",
  caseCost: "Landed cost per case",
}

export const REQUIRED_FIELDS: Field[] = ["description", "caseCost"]

export type Mapping = Partial<Record<Field, number>>

export type ParsedRow = {
  seq: number
  source_row: number // 1-based Excel row number
  supplier_sku: string | null
  description: string
  pack_text: string | null
  pcs_per_case: number
  qty_cases: number | null
  case_cost: number
  raw: Cell[]
}

export type ParseResult = {
  headerRow: number // 0-based index into the sheet rows
  headers: string[]
  mapping: Mapping
  rows: ParsedRow[]
  skipped: number
  usedExistingSeq: boolean
  warnings: string[]
}

const norm = (v: Cell) => String(v ?? "").trim()
const lc = (v: Cell) => norm(v).toLowerCase().replace(/\s+/g, " ")

export function toNumber(v: Cell): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null
  if (typeof v !== "string") return null
  const s = v.replace(/[,\s]/g, "").replace(/^[^\d.-]+/, "")
  if (s === "") return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

/** "1 x 6" → 6, "12 x 1" → 12, "24" → 24. */
export function pcsFromPackText(text: string | null | undefined): number | null {
  if (!text) return null
  const nums = text.match(/\d+(\.\d+)?/g)
  if (!nums || nums.length === 0) return null
  const p = nums.slice(0, 2).reduce((a, b) => a * Number(b), 1)
  return p > 0 ? p : null
}

export function findHeaderRow(sheet: Cell[][]): number {
  const limit = Math.min(sheet.length, 30)
  for (let r = 0; r < limit; r++) {
    const row = sheet[r] ?? []
    const texts = row.filter((c) => typeof c === "string" && c.trim() !== "").length
    if (texts >= 3 && row.some((c) => /desc/i.test(norm(c)))) return r
  }
  return 0
}

function columnIsNumeric(sheet: Cell[][], headerRow: number, col: number): boolean {
  let num = 0
  let seen = 0
  for (let r = headerRow + 1; r < Math.min(sheet.length, headerRow + 40); r++) {
    const v = sheet[r]?.[col]
    if (v === "" || v == null) continue
    seen++
    if (typeof v === "number") num++
  }
  return seen > 0 && num / seen > 0.8
}

export function detectMapping(sheet: Cell[][], headerRow: number): Mapping {
  const headers = (sheet[headerRow] ?? []).map(lc)
  const m: Mapping = {}
  const find = (pred: (h: string, i: number) => boolean) => {
    const i = headers.findIndex((h, i) => h !== "" && pred(h, i))
    return i >= 0 ? i : undefined
  }

  const first = headers[0] ?? ""
  if (/^(no\.?|#|seq(uence)?( ?(no|#))?\.?|item ?no\.?|s\/?n|count)$/.test(first) && columnIsNumeric(sheet, headerRow, 0)) {
    m.seq = 0
  }
  m.description =
    find((h) => /(sku|item|product) desc/.test(h)) ?? find((h) => h.includes("desc") && !h.includes("pack"))
  m.sku = find((h, i) => /\b(sku|item code|product code|barcode)\b/.test(h) && i !== m.description) ??
    find((h, i) => /\bcode\b/.test(h) && i !== m.description)

  const packCols = headers.map((h, i) => (h.includes("pack") || h.includes("pcs") || h.includes("pieces") ? i : -1)).filter((i) => i >= 0)
  m.packText = packCols.find((i) => !columnIsNumeric(sheet, headerRow, i))
  m.pcs = packCols.find((i) => columnIsNumeric(sheet, headerRow, i))
  m.qty = find((h) => /^(qty|quantity)\b/.test(h) || /\b(qty|quantity)$/.test(h))
  m.caseCost =
    find((h) => /cost (box|case|ctn|carton)/.test(h)) ??
    find((h) => h.includes("landed")) ??
    find((h) => h.includes("cost") && !h.includes("total"))
  for (const k of Object.keys(m) as Field[]) if (m[k] === undefined) delete m[k]
  return m
}

const collator = new Intl.Collator("en", { sensitivity: "base" })

export function parseSheet(sheet: Cell[][], opts?: { headerRow?: number; mapping?: Mapping }): ParseResult {
  const headerRow = opts?.headerRow ?? findHeaderRow(sheet)
  const headers = (sheet[headerRow] ?? []).map((h, i) => norm(h) || `Column ${i + 1}`)
  const mapping = opts?.mapping ?? detectMapping(sheet, headerRow)
  const warnings: string[] = []
  const get = (row: Cell[], f: Field) => (mapping[f] === undefined ? undefined : row[mapping[f]!])

  for (const f of REQUIRED_FIELDS) if (mapping[f] === undefined) warnings.push(`No column chosen for "${FIELD_LABELS[f]}".`)

  const rows: Omit<ParsedRow, "seq">[] = []
  const givenSeq: (number | null)[] = []
  let skipped = 0
  for (let r = headerRow + 1; r < sheet.length; r++) {
    const row = sheet[r] ?? []
    const description = norm(get(row, "description"))
    const caseCost = toNumber(get(row, "caseCost"))
    if (!description || caseCost == null) {
      if (row.some((c) => norm(c) !== "")) skipped++
      continue
    }
    const packText = norm(get(row, "packText")) || null
    const pcs = toNumber(get(row, "pcs")) ?? pcsFromPackText(packText) ?? 1
    const skuVal = get(row, "sku")
    const sku = typeof skuVal === "number" ? String(Math.round(skuVal)) : norm(skuVal) || null
    rows.push({
      source_row: r + 1,
      supplier_sku: sku,
      description,
      pack_text: packText,
      pcs_per_case: pcs > 0 ? pcs : 1,
      qty_cases: toNumber(get(row, "qty")),
      case_cost: caseCost,
      raw: headers.map((_, i) => row[i] ?? null),
    })
    givenSeq.push(mapping.seq === undefined ? null : toNumber(get(row, "seq")))
  }

  // Keep the user's own numbers only if every row has a unique positive integer.
  const seqOk =
    mapping.seq !== undefined &&
    givenSeq.every((n) => n != null && Number.isInteger(n) && n > 0) &&
    new Set(givenSeq).size === givenSeq.length
  if (mapping.seq !== undefined && !seqOk) {
    warnings.push("The sequence column has blanks or repeats, so items were re-numbered A→Z.")
  }

  let out: ParsedRow[]
  if (seqOk) {
    out = rows.map((row, i) => ({ ...row, seq: givenSeq[i]! })).sort((a, b) => a.seq - b.seq)
  } else {
    out = rows
      .slice()
      .sort((a, b) => collator.compare(a.description, b.description) || a.source_row - b.source_row)
      .map((row, i) => ({ ...row, seq: i + 1 }))
  }
  return { headerRow, headers, mapping, rows: out, skipped, usedExistingSeq: seqOk, warnings }
}
