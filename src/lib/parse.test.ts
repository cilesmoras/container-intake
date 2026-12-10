import { readFileSync, existsSync } from "node:fs"
import { describe, expect, it } from "vitest"
import * as XLSX from "xlsx"
import { parseSheet, pcsFromPackText, type Cell } from "./parse"
import { searchItems } from "./search"

const SAMPLE = "data/BESTWAY FINAL INVOICE 2.xls"

function load(path: string): Cell[][] {
  const wb = XLSX.read(readFileSync(path), { type: "buffer" })
  return XLSX.utils.sheet_to_json<Cell[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: null })
}

describe("pcsFromPackText", () => {
  it.each([
    ["1 x 6", 6],
    ["12 x 1", 12],
    ["24", 24],
    ["", null],
  ])("%s → %s", (t, want) => expect(pcsFromPackText(t)).toBe(want))
})

describe.skipIf(!existsSync(SAMPLE))("Bestway sample invoice", () => {
  const res = parseSheet(load(SAMPLE))

  it("detects the columns", () => {
    expect(res.headerRow).toBe(0)
    expect(res.mapping).toMatchObject({ sku: 0, description: 1, packText: 2, pcs: 3, qty: 4, caseCost: 12 })
    expect(res.mapping.seq).toBeUndefined()
    expect(res.warnings).toEqual([])
  })

  it("keeps all 862 item rows and skips the totals", () => {
    expect(res.rows).toHaveLength(862)
    expect(res.skipped).toBe(3)
  })

  it("numbers rows 1..N sorted A→Z", () => {
    expect(res.rows.map((r) => r.seq)).toEqual(res.rows.map((_, i) => i + 1))
    const descs = res.rows.map((r) => r.description)
    const sorted = [...descs].sort(new Intl.Collator("en", { sensitivity: "base" }).compare)
    expect(descs).toEqual(sorted)
  })

  it("reads SKU, pcs and cost", () => {
    const pb = res.rows.find((r) => r.description.startsWith("A/F PEANUT BUTTER NAS"))!
    expect(pb.supplier_sku).toBe("821870")
    expect(pb.pcs_per_case).toBe(12)
    expect(pb.qty_cases).toBe(2)
    expect(pb.case_cost).toBeCloseTo(1187.03529, 4)
  })

  it("keeps an existing sequence column", () => {
    const sheet = load(SAMPLE)
    const withSeq = sheet.map((row, i) => (i === 0 ? ["No.", ...row] : [row[1] ? 1000 - i : "", ...row]))
    const r2 = parseSheet(withSeq)
    expect(r2.mapping.seq).toBe(0)
    expect(r2.usedExistingSeq).toBe(true)
    expect(r2.rows[0].seq).toBe(1000 - 862)
  })

  it("finds an item by tape number", () => {
    const hit = searchItems(res.rows.map((r) => ({ ...r, item_code: null })), "245")[0]
    expect(hit.seq).toBe(245)
  })
})
