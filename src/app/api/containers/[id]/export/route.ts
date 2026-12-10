import { NextResponse } from "next/server"
import { db } from "@/lib/server/db"
import { dbError, handle, HttpError, requireUser } from "@/lib/server/session"

/** Everything needed to rebuild the purchaser's Excel: original headers + raw row values + results. */
export const GET = handle(async (req, ctx: RouteContext<"/api/containers/[id]/export">) => {
  await requireUser(req)
  const { id } = await ctx.params
  const { data: c } = await db().from("containers").select("id,name,headers,source_filename").eq("id", id).maybeSingle()
  if (!c) throw new HttpError(404, "Container not found.")
  const items: unknown[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db()
      .from("items")
      .select("seq,supplier_sku,description,pack_text,pcs_per_case,qty_cases,case_cost,raw,is_added,note,status,item_code,cost_pc,retail_pc,wholesale_case,done_by,done_at")
      .eq("container_id", id)
      .order("seq")
      .range(from, from + 999)
    dbError(error)
    items.push(...(data ?? []))
    if (!data || data.length < 1000) break
  }
  const { data: users } = await db().from("app_users").select("id,name")
  return NextResponse.json({ container: c, items, users: users ?? [] })
})
