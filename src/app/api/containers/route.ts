import { NextResponse } from "next/server"
import { db } from "@/lib/server/db"
import { dbError, handle, HttpError, requireUser } from "@/lib/server/session"
import type { ParsedRow } from "@/lib/parse"

export const GET = handle(async (req) => {
  await requireUser(req)
  const { data, error } = await db().from("container_stats").select("*").order("created_at", { ascending: false })
  dbError(error)
  return NextResponse.json(data)
})

type Body = { name?: string; source_filename?: string; headers?: string[]; rows?: ParsedRow[] }

export const POST = handle(async (req) => {
  const me = await requireUser(req, { admin: true })
  const b = (await req.json()) as Body
  const name = String(b.name ?? "").trim()
  if (!name) throw new HttpError(400, "Give the container a name.")
  const rows = Array.isArray(b.rows) ? b.rows : []
  if (rows.length === 0) throw new HttpError(400, "No items found in the file.")
  if (rows.length > 20000) throw new HttpError(400, "File is too large (max 20,000 rows).")

  const seqs = new Set<number>()
  for (const r of rows) {
    if (!Number.isInteger(r.seq) || r.seq <= 0 || seqs.has(r.seq)) throw new HttpError(400, `Bad or repeated sequence number: ${r.seq}`)
    seqs.add(r.seq)
    if (!String(r.description ?? "").trim()) throw new HttpError(400, `Row ${r.source_row}: missing description.`)
    if (!Number.isFinite(Number(r.case_cost)) || Number(r.case_cost) < 0) throw new HttpError(400, `Row ${r.source_row}: bad cost.`)
    if (!(Number(r.pcs_per_case) > 0)) throw new HttpError(400, `Row ${r.source_row}: pieces per case must be more than 0.`)
  }

  const { data: c, error } = await db()
    .from("containers")
    .insert({ name, source_filename: b.source_filename ?? null, headers: b.headers ?? [], uploaded_by: me.id })
    .select("id")
    .single()
  dbError(error)

  const payload = rows.map((r) => ({
    container_id: c!.id,
    seq: r.seq,
    source_row: r.source_row ?? null,
    supplier_sku: r.supplier_sku ? String(r.supplier_sku) : null,
    description: String(r.description).trim(),
    pack_text: r.pack_text ?? null,
    pcs_per_case: Number(r.pcs_per_case),
    qty_cases: r.qty_cases == null ? null : Number(r.qty_cases),
    case_cost: Number(r.case_cost),
    raw: r.raw ?? null,
  }))
  for (let i = 0; i < payload.length; i += 500) {
    const { error: e } = await db().from("items").insert(payload.slice(i, i + 500))
    if (e) {
      await db().from("containers").delete().eq("id", c!.id)
      throw new HttpError(400, `Upload failed: ${e.message}`)
    }
  }
  return NextResponse.json({ id: c!.id })
})
