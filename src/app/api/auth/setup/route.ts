import bcrypt from "bcryptjs"
import { NextResponse } from "next/server"
import { db } from "@/lib/server/db"
import { HttpError, handle, setSessionCookie, signSession } from "@/lib/server/session"
import { cleanName, cleanPin } from "@/lib/server/validate"

/** Creates the first admin. Refuses once any user exists. */
export const POST = handle(async (req) => {
  const body = await req.json()
  const name = cleanName(body.name)
  const pin = cleanPin(body.pin)
  const { count } = await db().from("app_users").select("id", { count: "exact", head: true })
  if ((count ?? 0) > 0) throw new HttpError(409, "Setup is already done. Log in instead.")
  const { data, error } = await db()
    .from("app_users")
    .insert({ name, pin_hash: await bcrypt.hash(pin, 10), is_admin: true })
    .select("id,name,is_admin")
    .single()
  if (error) throw new HttpError(400, error.message)
  const res = NextResponse.json({ ok: true })
  setSessionCookie(res, await signSession(data))
  return res
})
