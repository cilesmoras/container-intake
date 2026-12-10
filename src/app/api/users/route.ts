import bcrypt from "bcryptjs"
import { NextResponse } from "next/server"
import { db } from "@/lib/server/db"
import { dbError, handle, HttpError, requireUser } from "@/lib/server/session"
import { cleanName, cleanPin } from "@/lib/server/validate"

export const GET = handle(async (req) => {
  await requireUser(req, { admin: true })
  const { data, error } = await db().from("app_users").select("id,name,is_admin,active,created_at").order("name")
  dbError(error)
  return NextResponse.json(data)
})

export const POST = handle(async (req) => {
  await requireUser(req, { admin: true })
  const b = await req.json()
  const name = cleanName(b.name)
  const pin = cleanPin(b.pin)
  const { data, error } = await db()
    .from("app_users")
    .insert({ name, pin_hash: await bcrypt.hash(pin, 10), is_admin: !!b.is_admin })
    .select("id,name,is_admin,active,created_at")
    .single()
  if (error) throw new HttpError(400, error.code === "23505" ? "That name is already used." : error.message)
  return NextResponse.json(data)
})
