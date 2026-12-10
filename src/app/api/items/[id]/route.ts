import { NextResponse } from "next/server"
import { db } from "@/lib/server/db"
import { dbError, handle, HttpError, requireUser } from "@/lib/server/session"
import { num } from "@/lib/server/validate"
import type { Item } from "@/lib/types"

type Action = "claim" | "reopen" | "release" | "heartbeat" | "complete" | "undo"

/**
 * One endpoint for every state change. Each maps to an atomic Postgres function so two
 * encoders can never both hold the same item. Empty result = someone else got there first.
 */
export const POST = handle(async (req, ctx: RouteContext<"/api/items/[id]">) => {
  const me = await requireUser(req)
  const { id } = await ctx.params
  const b = (await req.json()) as { action: Action } & Record<string, unknown>
  const base = { p_item: id, p_user: me.id }

  let call
  switch (b.action) {
    case "claim":
      call = db().rpc("claim_item", { ...base, p_reopen: false })
      break
    case "reopen":
      call = db().rpc("claim_item", { ...base, p_reopen: true })
      break
    case "release":
      call = db().rpc("release_item", base)
      break
    case "heartbeat":
      call = db().rpc("heartbeat_item", base)
      break
    case "undo":
      call = db().rpc("undo_item", base)
      break
    case "complete": {
      const code = String(b.item_code ?? "").trim()
      if (!code) throw new HttpError(400, "Enter the item code.")
      if (code.length > 40) throw new HttpError(400, "Item code is too long.")
      call = db().rpc("complete_item", {
        ...base,
        p_code: code,
        p_pcs: num(b.pcs_per_case, "Pieces per case", { positive: true }),
        p_cost_pc: num(b.cost_pc, "Cost per piece", { min: 0 }),
        p_retail_pc: num(b.retail_pc, "Retail price", { positive: true }),
        p_wholesale_case: num(b.wholesale_case, "Wholesale price", { positive: true }),
      })
      break
    }
    default:
      throw new HttpError(400, "Unknown action.")
  }
  const { data, error } = await call
  dbError(error)
  const row = (data as Item[] | null)?.[0]
  if (!row) {
    const { data: cur } = await db().from("items").select("status,claimed_by").eq("id", id).maybeSingle()
    let msg = "This item changed. Refresh and try again."
    if (cur?.status === "in_progress" && cur.claimed_by !== me.id) {
      const { data: u } = await db().from("app_users").select("name").eq("id", cur.claimed_by).maybeSingle()
      msg = `${u?.name ?? "Someone"} is working on this item.`
    } else if (b.action === "complete" || b.action === "heartbeat") {
      msg = "Your hold on this item expired. Open it again."
    }
    throw new HttpError(409, msg)
  }
  return NextResponse.json(row)
})
