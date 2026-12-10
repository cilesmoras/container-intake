"use client"

import { useCallback, useEffect, useState } from "react"
import { createPortal } from "react-dom"

type DocumentPiP = {
  requestWindow(opts?: { width?: number; height?: number }): Promise<Window>
  window: Window | null
}

export function pipSupported(): boolean {
  return typeof window !== "undefined" && "documentPictureInPicture" in window
}

/**
 * Document Picture-in-Picture: a small always-on-top window (Chrome/Edge 116+) that shares
 * this page's React state. Must be opened from a click.
 */
export function usePip() {
  const [win, setWin] = useState<Window | null>(null)

  const open = useCallback(async () => {
    const dpip = (window as unknown as { documentPictureInPicture?: DocumentPiP }).documentPictureInPicture
    if (!dpip) return false
    if (dpip.window) {
      dpip.window.focus()
      return true
    }
    const w = await dpip.requestWindow({ width: 400, height: 620 })
    // Resolve relative URLs (e.g. /_next/static/media/*.woff2 for Geist) against this site.
    const base = w.document.createElement("base")
    base.href = location.origin + "/"
    w.document.head.appendChild(base)
    for (const sheet of Array.from(document.styleSheets)) {
      if (sheet.href) {
        // Linked sheets keep their own URL, so font files inside resolve correctly.
        const link = w.document.createElement("link")
        link.rel = "stylesheet"
        link.href = sheet.href
        w.document.head.appendChild(link)
        continue
      }
      try {
        const style = w.document.createElement("style")
        style.textContent = Array.from(sheet.cssRules)
          .map((r) => r.cssText)
          .join("\n")
        w.document.head.appendChild(style)
      } catch {
        /* unreadable inline sheet: skip */
      }
    }
    w.document.title = "Intake"
    w.document.documentElement.className = document.documentElement.className
    w.document.body.className = "bg-background text-foreground antialiased"
    w.addEventListener("pagehide", () => setWin(null), { once: true })
    setWin(w)
    return true
  }, [])

  const close = useCallback(() => win?.close(), [win])

  useEffect(() => () => win?.close(), [win])

  return { win, open, close }
}

export function PipPortal({ win, children }: { win: Window | null; children: React.ReactNode }) {
  if (!win) return null
  return createPortal(children, win.document.body)
}
