import { NextResponse } from "next/server"
import { db } from "@/lib/server/db"
import { dbError, handle } from "@/lib/server/session"

/** Names for the login screen. needsSetup = no users yet → first visitor creates the admin. */
export const GET = handle(async () => {
  const { data, error } = await db().from("app_users").select("id,name").eq("active", true).order("name")
  dbError(error)
  const { count } = await db().from("app_users").select("id", { count: "exact", head: true })
  return NextResponse.json({ needsSetup: (count ?? 0) === 0, users: data ?? [] })
})
