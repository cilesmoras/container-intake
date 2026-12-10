import { NextResponse } from "next/server"
import { db } from "@/lib/server/db"
import { dbError, handle, HttpError, requireUser } from "@/lib/server/session"
import { num } from "@/lib/server/validate"

export const GET = handle(async (req) => {
  await requireUser(req)
  const { data, error } = await db().from("settings").select("retail_factor,wholesale_factor,claim_timeout_min").eq("id", 1).single()
  dbError(error)
  return NextResponse.json(data)
})

export const PUT = handle(async (req) => {
  await requireUser(req, { admin: true })
  const b = await req.json()
  const retail = num(b.retail_factor, "Retail factor", { positive: true })!
  const wholesale = num(b.wholesale_factor, "Wholesale factor", { positive: true })!
  const timeout = num(b.claim_timeout_min, "Claim timeout", { min: 1 })!
  if (retail > 1 || wholesale > 1) throw new HttpError(400, "Factors must be between 0 and 1 (e.g. 0.55).")
  if (!Number.isInteger(timeout) || timeout > 240) throw new HttpError(400, "Claim timeout must be 1–240 minutes.")
  const { data, error } = await db()
    .from("settings")
    .update({ retail_factor: retail, wholesale_factor: wholesale, claim_timeout_min: timeout })
    .eq("id", 1)
    .select("retail_factor,wholesale_factor,claim_timeout_min")
    .single()
  dbError(error)
  return NextResponse.json(data)
})
