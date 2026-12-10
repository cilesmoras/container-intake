import { NextResponse, type NextRequest } from "next/server"

// Cheap gate for pages only: no cookie → login. API routes verify the session themselves.
export function proxy(req: NextRequest) {
  if (!req.cookies.has("ci_session")) {
    return NextResponse.redirect(new URL("/login", req.url))
  }
  return NextResponse.next()
}

export const config = {
  matcher: ["/((?!login|api|_next|favicon.ico).*)"],
}
