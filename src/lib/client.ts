"use client"

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

export async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(path, {
    method: init?.method ?? (init?.body !== undefined ? "POST" : "GET"),
    headers: init?.body !== undefined ? { "content-type": "application/json" } : undefined,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  })
  const data = await res.json().catch(() => ({}))
  if (res.status === 401 && !path.startsWith("/api/auth/")) {
    window.location.href = "/login"
  }
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? `Request failed (${res.status})`)
  return data as T
}

/**
 * Copies using the clipboard of the window the click happened in. The pop-out window has its
 * own document focus, so using the main window's clipboard from there would be rejected.
 */
export async function copyText(text: string, from?: EventTarget | null): Promise<boolean> {
  // Not `instanceof Node`: elements in the pop-out belong to another window, whose Node class
  // differs from this one's, so that check is always false there.
  const win = (from as { ownerDocument?: Document | null } | null)?.ownerDocument?.defaultView ?? window
  try {
    await win.navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const doc = win.document
      const ta = doc.createElement("textarea")
      ta.value = text
      ta.style.position = "fixed"
      ta.style.opacity = "0"
      doc.body.appendChild(ta)
      ta.select()
      const ok = doc.execCommand("copy")
      ta.remove()
      return ok
    } catch {
      return false
    }
  }
}
