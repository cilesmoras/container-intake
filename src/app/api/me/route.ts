import { NextResponse } from "next/server"
import { handle, requireUser } from "@/lib/server/session"

export const GET = handle(async (req) => NextResponse.json(await requireUser(req)))
