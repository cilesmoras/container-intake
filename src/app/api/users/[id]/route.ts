import bcrypt from "bcryptjs"
import { NextResponse } from "next/server"
import { db } from "@/lib/server/db"
import { handle, HttpError, requireUser } from "@/lib/server/session"
import { cleanPin } from "@/lib/server/validate"

/** Admin: reset PIN, enable/disable, make admin. */
export const PATCH = handle(async (req, ctx: RouteContext<"/api/users/[id]">) => {
  const me = await requireUser(req, { admin: true })
  const { id } = await ctx.params
  const b = await req.json()
  const patch: Record<string, unknown> = {}
  if (b.pin !== undefined) {
    patch.pin_hash = await bcrypt.hash(cleanPin(b.pin), 10)
    patch.failed_attempts = 0
    patch.locked_until = null
  }
  if (b.active !== undefined) patch.active = !!b.active
  if (b.is_admin !== undefined) patch.is_admin = !!b.is_admin
  if (id === me.id && (patch.active === false || patch.is_admin === false)) {
    throw new HttpError(400, "You can't disable or demote yourself.")
  }
  const { data, error } = await db().from("app_users").update(patch).eq("id", id).select("id,name,is_admin,active,created_at").single()
  if (error) throw new HttpError(400, error.message)
  return NextResponse.json(data)
})
