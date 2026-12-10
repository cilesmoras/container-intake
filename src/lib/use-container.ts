"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { api } from "@/lib/client"
import type { Item, ItemsResponse, Settings, UserLite } from "@/lib/types"

const POLL_MS = 3000

export type Suggestion = NonNullable<ItemsResponse["suggestions"]>[string]

/**
 * Loads a container's items once, then polls for changes. `timerWin` lets the caller run the
 * poll timer in the pop-out window: when the main tab is minimized Chrome throttles its timers,
 * but the always-on-top window stays visible and keeps polling at full speed.
 */
export function useContainer(id: string, timerWin: Window | null) {
  const [items, setItems] = useState<Map<string, Item>>(new Map())
  const [settings, setSettings] = useState<Settings | null>(null)
  const [users, setUsers] = useState<Map<string, string>>(new Map())
  const [suggestions, setSuggestions] = useState<Record<string, Suggestion>>({})
  const [container, setContainer] = useState<{ id: string; name: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [offset, setOffset] = useState(0) // serverNow - clientNow
  const since = useRef<string | null>(null)

  const merge = useCallback((rows: Item[]) => {
    if (rows.length === 0) return
    setItems((prev) => {
      const next = new Map(prev)
      for (const r of rows) {
        const old = next.get(r.id)
        // Ignore stale copies from the overlap window.
        if (!old || old.updated_at <= r.updated_at) next.set(r.id, r)
      }
      return next
    })
  }, [])

  const apply = useCallback((res: ItemsResponse) => {
    setOffset(new Date(res.now).getTime() - Date.now())
    setSettings(res.settings)
    setUsers(new Map(res.users.map((u: UserLite) => [u.id, u.name])))
    if (res.container) setContainer(res.container)
    if (res.suggestions) setSuggestions(res.suggestions)
    since.current = res.now
  }, [])

  useEffect(() => {
    let cancelled = false
    since.current = null
    api<ItemsResponse>(`/api/containers/${id}/items`)
      .then((res) => {
        if (cancelled) return
        setItems(new Map(res.items.map((i) => [i.id, i])))
        apply(res)
      })
      .catch((e) => !cancelled && setError(e.message))
    return () => {
      cancelled = true
    }
  }, [id, apply])

  useEffect(() => {
    const w = timerWin ?? window
    let handle: number
    let stopped = false
    const tick = async () => {
      if (since.current && (!document.hidden || timerWin)) {
        try {
          const res = await api<ItemsResponse>(`/api/containers/${id}/items?since=${encodeURIComponent(since.current)}`)
          merge(res.items)
          apply(res)
        } catch {
          /* transient network error: try again next tick */
        }
      }
      if (!stopped) handle = w.setTimeout(tick, POLL_MS)
    }
    handle = w.setTimeout(tick, POLL_MS)
    return () => {
      stopped = true
      w.clearTimeout(handle)
    }
  }, [id, timerWin, merge, apply])

  const list = useMemo(() => [...items.values()].sort((a, b) => a.seq - b.seq), [items])
  return { list, items, settings, users, suggestions, container, error, offset, merge }
}

export type EffStatus = "pending" | "in_progress" | "done"

/** Treat an expired claim as free again (or done, if it was a reopened done item). */
export function effectiveStatus(item: Item, timeoutMin: number, offset: number): EffStatus {
  if (item.status !== "in_progress") return item.status
  const age = Date.now() + offset - new Date(item.claimed_at ?? 0).getTime()
  if (age > timeoutMin * 60_000) return item.item_code ? "done" : "pending"
  return "in_progress"
}
