"use client"

import { memo } from "react"
import { CheckCircle2, Lock } from "lucide-react"
import type { Item } from "@/lib/types"
import type { EffStatus } from "@/lib/use-container"
import { cn } from "@/lib/utils"

export type Row = { item: Item; status: EffStatus }

export const ItemList = memo(function ItemList({
  rows,
  selectedId,
  meId,
  userName,
  onSelect,
  compact,
}: {
  rows: Row[]
  selectedId: string | null
  meId: string
  userName: (id: string | null) => string
  onSelect: (item: Item) => void
  compact?: boolean
}) {
  return (
    <ul className="divide-y">
      {rows.map(({ item, status }) => {
        const mine = status === "in_progress" && item.claimed_by === meId
        return (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => onSelect(item)}
              className={cn(
                "flex w-full items-center gap-2 px-3 text-left hover:bg-muted/60",
                compact ? "py-1.5" : "py-2",
                selectedId === item.id && "bg-primary/10 hover:bg-primary/15",
                status === "done" && "text-muted-foreground",
              )}
            >
              <span className="w-12 shrink-0 text-right font-mono text-sm font-semibold text-foreground">{item.seq}</span>
              <span className="min-w-0 flex-1">
                <span className={cn("block truncate", compact ? "text-xs" : "text-sm")}>{item.description}</span>
                {!compact && (
                  <span className="block truncate text-xs text-muted-foreground">
                    {[item.pack_text, item.qty_cases != null ? `qty ${item.qty_cases}` : null, item.supplier_sku].filter(Boolean).join(" · ")}
                  </span>
                )}
              </span>
              {status === "done" && (
                <span className="flex shrink-0 items-center gap-1 font-mono text-xs text-green-700">
                  <CheckCircle2 className="size-3.5" />
                  {item.item_code}
                </span>
              )}
              {status === "in_progress" && (
                <span
                  className={cn(
                    "flex max-w-28 shrink-0 items-center gap-1 truncate rounded px-1.5 py-0.5 text-xs",
                    mine ? "bg-primary text-primary-foreground" : "bg-amber-100 text-amber-900",
                  )}
                >
                  <Lock className="size-3" />
                  {mine ? "You" : userName(item.claimed_by)}
                </span>
              )}
            </button>
          </li>
        )
      })}
    </ul>
  )
})
