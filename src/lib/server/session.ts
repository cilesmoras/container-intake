import "server-only"
import { SignJWT, jwtVerify } from "jose"
import { unstable_rethrow } from "next/navigation"
import { connection, NextResponse, type NextRequest } from "next/server"
import { db } from "./db"

export const SESSION_COOKIE = "ci_session"
const MAX_AGE = 60 * 60 * 14 // one long shift

export type SessionUser = { id: string; name: string; is_admin: boolean }

function secret() {
  const s = process.env.SESSION_SECRET
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set (32+ chars)")
  return new TextEncoder().encode(s)
}

export async function signSession(u: SessionUser): Promise<string> {
  return new SignJWT({ name: u.name, adm: u.is_admin })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(u.id)
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret())
}

export function setSessionCookie(res: NextResponse, token: string) {
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  })
}

export async function readSession(req: NextRequest): Promise<string | null> {
  const token = req.cookies.get(SESSION_COOKIE)?.value
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, secret())
    return payload.sub ?? null
  } catch {
    return null
  }
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

/** Verifies the cookie AND that the user is still active (admins can disable people). */
export async function requireUser(req: NextRequest, opts?: { admin?: boolean }): Promise<SessionUser> {
  const id = await readSession(req)
  if (!id) throw new HttpError(401, "Please log in.")
  const { data } = await db().from("app_users").select("id,name,is_admin,active").eq("id", id).maybeSingle()
  if (!data || !data.active) throw new HttpError(401, "Please log in.")
  if (opts?.admin && !data.is_admin) throw new HttpError(403, "Only an admin can do this.")
  return { id: data.id, name: data.name, is_admin: data.is_admin }
}

/**
 * Wraps a route handler: always runs per request (never prerendered at build — every route
 * reads live data), and turns thrown HttpErrors (and anything else) into JSON errors.
 */
export function handle<C>(fn: (req: NextRequest, ctx: C) => Promise<Response>) {
  return async (req: NextRequest, ctx: C) => {
    await connection()
    try {
      return await fn(req, ctx)
    } catch (e) {
      unstable_rethrow(e)
      if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status })
      console.error(e)
      return NextResponse.json({ error: "Something went wrong. Try again." }, { status: 500 })
    }
  }
}

export function dbError(error: { message: string } | null) {
  if (error) throw new Error(error.message)
}
