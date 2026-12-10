"use client"

import Link from "next/link"
import { useParams } from "next/navigation"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import { ArrowLeft, FileDown, PictureInPicture2, Printer, Search } from "lucide-react"
import { AddItemDialog } from "@/components/add-item-dialog"
import { AppHeader, useMe } from "@/components/app-header"
import { ItemList, type Row } from "@/components/item-list"
import { ItemPanel, type CompletePayload } from "@/components/item-panel"
import { PipPortal, pipSupported, usePip } from "@/components/pip"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { api } from "@/lib/client"
import { exportPurchaser } from "@/lib/export"
import { searchItems } from "@/lib/search"
import type { Item } from "@/lib/types"
import { effectiveStatus, useContainer } from "@/lib/use-container"

type Filter = "todo" | "in_progress" | "done" | "mine" | "all"
const MAX_ROWS = 300

export default function WorkPage() {
  const { id } = useParams<{ id: string }>()
  const me = useMe()
  const pip = usePip()
  const c = useContainer(id, pip.win)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState<Filter>("todo")
  const [focusTick, setFocusTick] = useState(0)
  const [, setClock] = useState(0)
  const searchRef = useRef<HTMLInputElement>(null)

  // Re-evaluate claim expiry every 30s even when nothing else changes.
  useEffect(() => {
    const t = setInterval(() => setClock((n) => n + 1), 30_000)
    return () => clearInterval(t)
  }, [])

  const timeout = c.settings?.claim_timeout_min ?? 15
  const statusOf = useCallback((i: Item) => effectiveStatus(i, timeout, c.offset), [timeout, c.offset])
  const userName = useCallback((uid: string | null) => (uid ? c.users.get(uid) ?? "Someone" : ""), [c.users])

  const counts = useMemo(() => {
    const n = { todo: 0, in_progress: 0, done: 0, mine: 0, all: c.list.length }
    for (const i of c.list) {
      const s = statusOf(i)
      if (s === "pending") n.todo++
      else if (s === "in_progress") n.in_progress++
      else n.done++
      if (me && (i.done_by === me.id || (s === "in_progress" && i.claimed_by === me.id))) n.mine++
    }
    return n
  }, [c.list, statusOf, me])

  const rows: Row[] = useMemo(() => {
    const isNumber = /^#?\d+$/.test(query.trim())
    // A tape number search ignores the tab filter, so you always find the item.
    const base = isNumber
      ? c.list
      : c.list.filter((i) => {
          const s = statusOf(i)
          if (filter === "todo") return s === "pending"
          if (filter === "in_progress") return s === "in_progress"
          if (filter === "done") return s === "done"
          if (filter === "mine") return !!me && (i.done_by === me.id || (s === "in_progress" && i.claimed_by === me.id))
          return true
        })
    return searchItems(base, query, MAX_ROWS).map((item) => ({ item, status: statusOf(item) }))
  }, [c.list, query, filter, statusOf, me])

  const selected = selectedId ? c.items.get(selectedId) ?? null : null
  const selectedStatus = selected ? statusOf(selected) : null
  const holdingId = selected && selectedStatus === "in_progress" && selected.claimed_by === me?.id ? selected.id : null

  const act = useCallback(
    async (itemId: string, action: string, extra?: Record<string, unknown>) => {
      try {
        const row = await api<Item>(`/api/items/${itemId}`, { body: { action, ...extra } })
        c.merge([row])
        return row
      } catch (e) {
        toast.error((e as Error).message)
        return null
      }
    },
    [c],
  )

  const release = useCallback(
    (itemId: string | null) => {
      if (itemId) act(itemId, "release")
    },
    [act],
  )

  const select = useCallback(
    async (item: Item) => {
      if (!me) return
      if (holdingId && holdingId !== item.id) release(holdingId)
      setSelectedId(item.id)
      const s = statusOf(item)
      if (s === "pending" || (s === "in_progress" && item.claimed_by === me.id)) {
        await act(item.id, "claim")
      }
    },
    [me, holdingId, release, statusOf, act],
  )

  const close = useCallback(() => {
    release(holdingId)
    setSelectedId(null)
    setFocusTick((n) => n + 1)
  }, [holdingId, release])

  // Keep the hold alive while the item is open.
  useEffect(() => {
    if (!holdingId) return
    const w = pip.win ?? window
    const t = w.setInterval(() => act(holdingId, "heartbeat"), 60_000)
    return () => w.clearInterval(t)
  }, [holdingId, act, pip.win])

  // Release the hold if the tab is closed.
  useEffect(() => {
    if (!holdingId) return
    const onHide = () =>
      navigator.sendBeacon(`/api/items/${holdingId}`, new Blob([JSON.stringify({ action: "release" })], { type: "application/json" }))
    window.addEventListener("pagehide", onHide)
    return () => window.removeEventListener("pagehide", onHide)
  }, [holdingId])

  const sameCode = useCallback(
    (code: string, excludeId: string) => {
      const k = code.toLowerCase()
      return c.list.filter((i) => i.id !== excludeId && i.status === "done" && i.item_code?.toLowerCase() === k)
    },
    [c.list],
  )

  const complete = useCallback(
    async (p: CompletePayload) => {
      if (!selected) return false
      const row = await act(selected.id, "complete", p)
      if (!row) return false
      toast.success(`#${row.seq} done → ${row.item_code}`)
      setSelectedId(null)
      setQuery("")
      setFocusTick((n) => n + 1)
      return true
    },
    [selected, act],
  )

  const onSearchEnter = () => {
    const first = rows[0]
    if (first) select(first.item)
  }

  const exportNow = async () => {
    try {
      await exportPurchaser(id)
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  useEffect(() => {
    if (!pip.win) searchRef.current?.focus()
  }, [focusTick, pip.win])

  const pct = counts.all ? Math.round((counts.done / counts.all) * 100) : 0

  if (c.error) {
    return (
      <>
        <AppHeader me={me} />
        <main className="p-6 text-center text-muted-foreground">{c.error}</main>
      </>
    )
  }

  const panel =
    selected && me && c.settings && selectedStatus ? (
      <ItemPanel
        item={selected}
        status={selectedStatus}
        meId={me.id}
        settings={c.settings}
        userName={userName}
        suggestion={selected.supplier_sku ? c.suggestions[selected.supplier_sku] : undefined}
        sameCode={sameCode}
        onComplete={complete}
        onReopen={() => act(selected.id, "reopen")}
        onUndo={() => act(selected.id, "undo")}
        onClose={close}
        compact={!!pip.win}
      />
    ) : null

  return (
    <>
      <AppHeader me={me}>
        <Button variant="ghost" size="icon-sm" nativeButton={false} render={<Link href="/" />} aria-label="Back">
          <ArrowLeft />
        </Button>
        <span className="truncate font-medium">{c.container?.name ?? "…"}</span>
        <span className="hidden whitespace-nowrap text-sm text-muted-foreground lg:inline">
          {counts.done}/{counts.all} done
        </span>
        <Progress value={pct} className="hidden w-24 lg:flex" />
      </AppHeader>

      <main className="mx-auto grid w-full max-w-7xl flex-1 gap-4 p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <section className="flex min-h-0 flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              onClick={async () => {
                if (!pipSupported()) {
                  toast.error("Pop-out needs Chrome or Edge (version 116 or newer).")
                  return
                }
                if (!(await pip.open())) toast.error("Couldn't open the pop-out window.")
              }}
            >
              <PictureInPicture2 /> {pip.win ? "Focus mini window" : "Pop out (always on top)"}
            </Button>
            <AddItemDialog containerId={id} onAdded={(item) => {
              c.merge([item])
              setSelectedId(item.id)
            }} />
            <Button variant="outline" size="sm" onClick={exportNow}>
              <FileDown /> <span className="hidden md:inline">Purchaser Excel</span>
            </Button>
            <Button variant="outline" size="sm" nativeButton={false} render={<Link href={`/c/${id}/print`} />}>
              <Printer /> <span className="hidden md:inline">Warehouse list</span>
            </Button>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && onSearchEnter()}
              placeholder="Tape number (e.g. 245) or description words…"
              className="h-11 pl-9 text-base"
              autoFocus
            />
          </div>

          <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)}>
            <TabsList className="w-full overflow-x-auto">
              <TabsTrigger value="todo">To do {counts.todo}</TabsTrigger>
              <TabsTrigger value="in_progress">Working {counts.in_progress}</TabsTrigger>
              <TabsTrigger value="done">Done {counts.done}</TabsTrigger>
              <TabsTrigger value="mine">Mine {counts.mine}</TabsTrigger>
              <TabsTrigger value="all">All</TabsTrigger>
            </TabsList>
          </Tabs>

          <Card className="min-h-0 flex-1 py-0">
            <CardContent className="max-h-[calc(100vh-17rem)] overflow-y-auto px-0">
              {c.list.length === 0 ? (
                <p className="p-6 text-center text-sm text-muted-foreground">Loading items…</p>
              ) : rows.length === 0 ? (
                <p className="p-6 text-center text-sm text-muted-foreground">
                  No match. If the item isn&apos;t in the list, use <b>Item not in list</b>.
                </p>
              ) : (
                <ItemList rows={rows} selectedId={selectedId} meId={me?.id ?? ""} userName={userName} onSelect={select} />
              )}
              {rows.length >= MAX_ROWS && (
                <p className="border-t p-2 text-center text-xs text-muted-foreground">Showing first {MAX_ROWS}. Type to narrow.</p>
              )}
            </CardContent>
          </Card>
        </section>

        <section>
          <Card className="md:sticky md:top-18">
            <CardContent>
              {pip.win ? (
                <div className="space-y-2 py-8 text-center text-sm text-muted-foreground">
                  <PictureInPicture2 className="mx-auto size-8" />
                  <p>Working in the mini window.</p>
                  <Button variant="outline" size="sm" onClick={pip.close}>
                    Close mini window
                  </Button>
                </div>
              ) : (
                panel ?? (
                  <div className="py-10 text-center text-sm text-muted-foreground">
                    Type the tape number from the item, press <b>Enter</b>, copy the prices into the POS, then enter the item code.
                  </div>
                )
              )}
            </CardContent>
          </Card>
        </section>
      </main>

      <PipPortal win={pip.win}>
        <MiniWindow
          query={query}
          setQuery={setQuery}
          onEnter={onSearchEnter}
          rows={rows}
          selectedId={selectedId}
          meId={me?.id ?? ""}
          userName={userName}
          onSelect={select}
          panel={panel}
          focusTick={focusTick}
          progress={`${counts.done}/${counts.all}`}
        />
      </PipPortal>
    </>
  )
}

function MiniWindow(props: {
  query: string
  setQuery: (q: string) => void
  onEnter: () => void
  rows: Row[]
  selectedId: string | null
  meId: string
  userName: (id: string | null) => string
  onSelect: (i: Item) => void
  panel: React.ReactNode
  focusTick: number
  progress: string
}) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    ref.current?.focus()
  }, [props.focusTick])

  return (
    <div className="flex h-screen flex-col gap-2 p-2">
      <div className="flex items-center gap-2">
        <Input
          ref={ref}
          value={props.query}
          onChange={(e) => props.setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && props.onEnter()}
          placeholder="Tape # or words…"
          className="h-9 font-mono"
        />
        <span className="shrink-0 text-xs text-muted-foreground">{props.progress}</span>
      </div>
      {props.panel ? (
        <div className="min-h-0 flex-1 overflow-y-auto">{props.panel}</div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border">
          <ItemList
            compact
            rows={props.rows.slice(0, 60)}
            selectedId={props.selectedId}
            meId={props.meId}
            userName={props.userName}
            onSelect={props.onSelect}
          />
        </div>
      )}
    </div>
  )
}
