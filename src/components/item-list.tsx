"use client"

import { memo } from "react"
import { CheckCircle2, Lock } from "lucide-react"
import type { Item } from "@/lib/types"
import type { EffStatus } from "@/lib/use-container"
import { roundWhole } from "@/lib/pricing"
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
        const cost = Number.isFinite(Number(item.case_cost)) ? roundWhole(Number(item.case_cost)).toLocaleString("en-US") : "—"
        return (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => onSelect(item)}
              className={cn(
                "flex w-full gap-2 text-left hover:bg-muted/60",
                compact ? "items-start px-2 py-1.5" : "items-center px-3 py-2",
                selectedId === item.id && "bg-primary/10 hover:bg-primary/15",
                status === "done" && "text-muted-foreground",
              )}
            >
              <span
                className={cn(
                  "shrink-0 text-right font-mono font-semibold tabular-nums text-foreground",
                  compact ? "w-7 self-start text-xs leading-4" : "w-12 text-sm",
                )}
              >
                {item.seq}
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn("block", compact ? "text-xs leading-4 break-words" : "truncate text-sm")}>
                  {item.description}
                </span>
                {!compact && (
                  <span className="block truncate text-xs text-muted-foreground">
                    {[item.pack_text, item.qty_cases != null ? `qty ${item.qty_cases}` : null, item.supplier_sku].filter(Boolean).join(" · ")}
                  </span>
                )}
              </span>
              <span
                className={cn(
                  "shrink-0 text-right font-mono tabular-nums text-muted-foreground",
                  compact ? "w-7 self-start text-[11px] leading-4" : "w-12 text-sm",
                )}
                title="Pieces per case"
              >
                ×{item.pcs_per_case}
              </span>
              <span
                className={cn(
                  "shrink-0 text-right font-mono tabular-nums",
                  compact ? "w-11 self-start text-[11px] leading-4" : "w-16 text-sm",
                  status === "done" ? "text-muted-foreground" : "text-foreground",
                )}
                title="Cost / case (rounded)"
              >
                {cost}
              </span>
              {status === "done" && (
                <span className={cn("flex shrink-0 items-center gap-1 font-mono text-green-700", compact ? "text-[11px] leading-4" : "text-xs")}>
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
