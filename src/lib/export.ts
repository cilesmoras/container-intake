"use client"

import * as XLSX from "xlsx"
import { api } from "@/lib/client"
import { detectMapping, type Cell } from "@/lib/parse"

type ExportItem = {
  seq: number
  supplier_sku: string | null
  description: string
  pack_text: string | null
  pcs_per_case: number
  qty_cases: number | null
  case_cost: number
  raw: Cell[] | null
  is_added: boolean
  note: string | null
  status: string
  item_code: string | null
  cost_pc: number | null
  retail_pc: number | null
  wholesale_case: number | null
  done_by: string | null
  done_at: string | null
}
type ExportData = {
  container: { name: string; headers: string[] }
  items: ExportItem[]
  users: { id: string; name: string }[]
}

const safeName = (s: string) => s.replace(/[\\/:*?"<>|]+/g, " ").trim() || "container"

/** Original sheet (sorted by seq) with Seq in front and the encoding results appended. */
export async function exportPurchaser(containerId: string) {
  const d = await api<ExportData>(`/api/containers/${containerId}/export`)
  const names = new Map(d.users.map((u) => [u.id, u.name]))
  const headers = d.container.headers
  const m = detectMapping([headers], 0)
  const extra = ["Item Code", "Pcs/Case Used", "Cost/pc", "Retail/pc", "Wholesale/case", "Status", "Encoded By", "Encoded At", "Note"]
  const aoa: Cell[][] = [["Seq", ...headers, ...extra]]
  for (const it of d.items) {
    let orig: Cell[] = it.raw ?? headers.map(() => null)
    if (!it.raw) {
      orig = [...orig]
      if (m.description !== undefined) orig[m.description] = it.description
      if (m.sku !== undefined) orig[m.sku] = it.supplier_sku
      if (m.qty !== undefined) orig[m.qty] = it.qty_cases
      if (m.caseCost !== undefined) orig[m.caseCost] = it.case_cost
      if (headers.length === 0) orig = []
    }
    aoa.push([
      it.seq,
      ...orig,
      it.item_code,
      it.pcs_per_case,
      it.cost_pc,
      it.retail_pc,
      it.wholesale_case,
      it.status === "done" ? "Done" : "Not done",
      it.done_by ? names.get(it.done_by) ?? "" : "",
      it.done_at ? new Date(it.done_at).toLocaleString() : "",
      [it.is_added ? "ADDED (not in original list)" : "", it.note ?? ""].filter(Boolean).join(" · "),
    ])
  }
  const ws = XLSX.utils.aoa_to_sheet(aoa)
  ws["!freeze"] = { xSplit: 0, ySplit: 1 }
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, "Encoded")
  XLSX.writeFile(wb, `${safeName(d.container.name)} - encoded.xlsx`)
}

export async function exportWarehouse(containerId: string) {
  const d = await api<ExportData>(`/api/containers/${containerId}/export`)
  const aoa: Cell[][] = [["Seq", "Description", "Pack", "Qty (cases)", "Checked"]]
  for (const it of d.items) aoa.push([it.seq, it.description, it.pack_text, it.qty_cases, ""])
  const ws = XLSX.utils.aoa_to_sheet(aoa)
  ws["!cols"] = [{ wch: 6 }, { wch: 42 }, { wch: 10 }, { wch: 11 }, { wch: 9 }]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, "Warehouse list")
  XLSX.writeFile(wb, `${safeName(d.container.name)} - warehouse list.xlsx`)
}
