import { NextResponse } from "next/server"
import { db, ITEM_COLUMNS } from "@/lib/server/db"
import { dbError, handle, HttpError, requireUser } from "@/lib/server/session"
import { num } from "@/lib/server/validate"
import type { Item, ItemsResponse } from "@/lib/types"

/**
 * Full load (no `since`) or delta (`since` = ISO time of last poll; we re-send a few seconds of
 * overlap so rows committed slightly out of order are never missed — the client merges by id).
 */
export const GET = handle(async (req, ctx: RouteContext<"/api/containers/[id]/items">) => {
  await requireUser(req)
  const { id } = await ctx.params
  const since = req.nextUrl.searchParams.get("since")
  const now = new Date().toISOString()

  let items: Item[] = []
  if (since) {
    const from = new Date(new Date(since).getTime() - 5000).toISOString()
    const { data, error } = await db().from("items").select(ITEM_COLUMNS).eq("container_id", id).gt("updated_at", from).limit(5000)
    dbError(error)
    items = (data ?? []) as unknown as Item[]
  } else {
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db()
        .from("items")
        .select(ITEM_COLUMNS)
        .eq("container_id", id)
        .order("seq")
        .range(from, from + 999)
      dbError(error)
      items.push(...((data ?? []) as unknown as Item[]))
      if (!data || data.length < 1000) break
    }
  }

  const [{ data: settings }, { data: users }] = await Promise.all([
    db().from("settings").select("retail_factor,wholesale_factor,claim_timeout_min").eq("id", 1).single(),
    db().from("app_users").select("id,name"),
  ])
  const res: ItemsResponse = { now, items, settings: settings!, users: users ?? [] }

  if (!since) {
    const { data: c } = await db().from("containers").select("id,name").eq("id", id).maybeSingle()
    if (!c) throw new HttpError(404, "Container not found.")
    res.container = c
    const skus = [...new Set(items.map((i) => i.supplier_sku).filter(Boolean))] as string[]
    res.suggestions = {}
    for (let i = 0; i < skus.length; i += 300) {
      const { data } = await db()
        .from("sku_map")
        .select("supplier_sku,item_code,last_retail_pc,last_wholesale_case")
        .in("supplier_sku", skus.slice(i, i + 300))
      for (const s of data ?? []) res.suggestions[s.supplier_sku] = s
    }
  }
  return NextResponse.json(res)
})

/** Add an item that was received but isn't in the list. It's claimed by the adder right away. */
export const POST = handle(async (req, ctx: RouteContext<"/api/containers/[id]/items">) => {
  const me = await requireUser(req)
  const { id } = await ctx.params
  const b = await req.json()
  const description = String(b.description ?? "").trim()
  if (!description) throw new HttpError(400, "Description is required.")
  const { data, error } = await db().rpc("add_item", {
    p_container: id,
    p_user: me.id,
    p_description: description,
    p_sku: String(b.supplier_sku ?? "").trim(),
    p_pcs: num(b.pcs_per_case, "Pieces per case", { positive: true }),
    p_qty: num(b.qty_cases, "Quantity", { optional: true, min: 0 }),
    p_case_cost: num(b.case_cost, "Cost per case", { min: 0 }),
    p_note: String(b.note ?? "").trim() || null,
  })
  dbError(error)
  return NextResponse.json((data as Item[])[0])
})
