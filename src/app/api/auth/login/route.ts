import bcrypt from "bcryptjs"
import { NextResponse } from "next/server"
import { db } from "@/lib/server/db"
import { HttpError, handle, setSessionCookie, signSession } from "@/lib/server/session"

const MAX_FAILS = 5
const LOCK_MIN = 5

export const POST = handle(async (req) => {
  const { userId, pin } = (await req.json()) as { userId?: string; pin?: string }
  if (!userId || !pin) throw new HttpError(400, "Pick your name and enter your PIN.")
  const { data: u } = await db()
    .from("app_users")
    .select("id,name,pin_hash,is_admin,active,failed_attempts,locked_until")
    .eq("id", userId)
    .maybeSingle()
  if (!u || !u.active) throw new HttpError(401, "Wrong name or PIN.")
  if (u.locked_until && new Date(u.locked_until) > new Date()) {
    throw new HttpError(429, `Too many wrong PINs. Try again in ${LOCK_MIN} minutes or ask an admin.`)
  }
  const ok = await bcrypt.compare(String(pin), u.pin_hash)
  if (!ok) {
    const fails = (u.failed_attempts ?? 0) + 1
    await db()
      .from("app_users")
      .update({
        failed_attempts: fails >= MAX_FAILS ? 0 : fails,
        locked_until: fails >= MAX_FAILS ? new Date(Date.now() + LOCK_MIN * 60_000).toISOString() : null,
      })
      .eq("id", u.id)
    throw new HttpError(401, "Wrong name or PIN.")
  }
  await db().from("app_users").update({ failed_attempts: 0, locked_until: null }).eq("id", u.id)
  const res = NextResponse.json({ ok: true })
  setSessionCookie(res, await signSession({ id: u.id, name: u.name, is_admin: u.is_admin }))
  return res
})
