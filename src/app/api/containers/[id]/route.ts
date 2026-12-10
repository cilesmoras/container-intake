import { NextResponse } from "next/server"
import { db } from "@/lib/server/db"
import { dbError, handle, HttpError, requireUser } from "@/lib/server/session"

/** Admin: rename or archive. */
export const PATCH = handle(async (req, ctx: RouteContext<"/api/containers/[id]">) => {
  await requireUser(req, { admin: true })
  const { id } = await ctx.params
  const b = await req.json()
  const patch: Record<string, unknown> = {}
  if (b.name !== undefined) {
    const name = String(b.name).trim()
    if (!name) throw new HttpError(400, "Name can't be empty.")
    patch.name = name
  }
  if (b.archived !== undefined) patch.archived = !!b.archived
  const { error } = await db().from("containers").update(patch).eq("id", id)
  dbError(error)
  return NextResponse.json({ ok: true })
})

/** Admin: delete a container and all its items (e.g. wrong file uploaded). */
export const DELETE = handle(async (req, ctx: RouteContext<"/api/containers/[id]">) => {
  await requireUser(req, { admin: true })
  const { id } = await ctx.params
  const { error } = await db().from("containers").delete().eq("id", id)
  dbError(error)
  return NextResponse.json({ ok: true })
})
