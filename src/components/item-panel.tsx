"use client"

import { useMemo, useState } from "react"
import { AlertTriangle, CheckCircle2, Lock, Pencil, Undo2, X } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { CopyField } from "@/components/copy-field"
import { clipValue, computePrices, fmtMoney, fmtPct, roundWhole } from "@/lib/pricing"
import type { Item, Settings } from "@/lib/types"
import type { EffStatus, Suggestion } from "@/lib/use-container"
import { cn } from "@/lib/utils"

export type CompletePayload = {
  item_code: string
  pcs_per_case: number
  cost_pc: number
  retail_pc: number
  wholesale_case: number
}

type Props = {
  item: Item
  status: EffStatus
  meId: string
  settings: Settings
  userName: (id: string | null) => string
  suggestion?: Suggestion
  sameCode: (code: string, excludeId: string) => Item[]
  onComplete: (p: CompletePayload) => Promise<boolean>
  onReopen: () => void
  onUndo: () => void
  onClose: () => void
  compact?: boolean
}

export function ItemPanel(props: Props) {
  const { item, status, meId, compact } = props
  const mine = status === "in_progress" && item.claimed_by === meId
  const lockedByOther = status === "in_progress" && !mine

  return (
    <div className={cn("space-y-3", compact && "space-y-2")}>
      <div className="flex items-start gap-2">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary font-mono text-lg font-bold text-primary-foreground">
          {item.seq}
        </div>
        <div className="min-w-0 flex-1">
          <div className={cn("font-semibold leading-tight", compact ? "text-sm" : "text-lg")}>{item.description}</div>
          <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
            {item.supplier_sku && <span>SKU {item.supplier_sku}</span>}
            {item.pack_text && <span>Pack {item.pack_text}</span>}
            {item.qty_cases != null && <span>Qty {item.qty_cases}</span>}
            <span>Cost/case {fmtMoney(item.case_cost)}</span>
            {item.is_added && <span className="text-amber-600">Added (not in list)</span>}
          </div>
          {item.note && <div className="mt-1 text-xs italic text-muted-foreground">Note: {item.note}</div>}
        </div>
        <Button variant="ghost" size="icon-sm" onClick={props.onClose} aria-label="Close item">
          <X />
        </Button>
      </div>

      {lockedByOther && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          <Lock className="size-4 shrink-0" />
          {props.userName(item.claimed_by)} is working on this item.
        </div>
      )}

      {status === "done" && <DoneView {...props} />}
      {mine && <EditView key={item.id} {...props} />}
    </div>
  )
}

function DoneView({ item, userName, onReopen, onUndo, compact }: Props) {
  const [confirmUndo, setConfirmUndo] = useState(false)
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 rounded-lg border border-green-300 bg-green-50 p-3 dark:bg-green-950">
        <CheckCircle2 className="size-5 shrink-0 text-green-700" />
        <div className="min-w-0 flex-1 text-sm">
          <div>
            Item code <b className="font-mono text-base">{item.item_code}</b>
          </div>
          <div className="text-xs text-muted-foreground">
            by {userName(item.done_by)} · {item.done_at ? new Date(item.done_at).toLocaleString() : ""}
          </div>
        </div>
      </div>
      <div className={cn("grid gap-2", compact ? "grid-cols-1" : "grid-cols-2")}>
        <CopyField compact label="1. Cost / case (original)" value={clipValue(roundWhole(Number(item.case_cost)), 0)} display={roundWhole(Number(item.case_cost)).toLocaleString("en-US")} />
        <CopyField compact label="2. Wholesale / case" value={clipValue(item.wholesale_case ?? 0, 0)} display={fmtMoney(item.wholesale_case)} />
        <CopyField compact label="3. Cost / pc" value={clipValue(item.cost_pc ?? 0)} display={fmtMoney(item.cost_pc)} />
        <CopyField compact label="4. Retail / pc" value={clipValue(item.retail_pc ?? 0, 0)} display={fmtMoney(item.retail_pc)} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={onReopen}>
          <Pencil /> Edit
        </Button>
        {confirmUndo ? (
          <>
            <Button variant="destructive" size="sm" onClick={onUndo}>
              Yes, clear the code
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirmUndo(false)}>
              Cancel
            </Button>
          </>
        ) : (
          <Button variant="ghost" size="sm" onClick={() => setConfirmUndo(true)}>
            <Undo2 /> Undo
          </Button>
        )}
      </div>
    </div>
  )
}

function EditView({ item, settings, suggestion, sameCode, onComplete, compact }: Props) {
  const [pcsText, setPcsText] = useState(String(item.pcs_per_case))
  const [code, setCode] = useState(item.item_code ?? "")
  const [busy, setBusy] = useState(false)
  const [confirmDup, setConfirmDup] = useState(false)

  const pcs = Number(pcsText)
  const pcsValid = Number.isFinite(pcs) && pcs > 0
  const prices = useMemo(
    () => computePrices(Number(item.case_cost), pcsValid ? pcs : 1, settings),
    [item.case_cost, pcs, pcsValid, settings],
  )

  const trimmed = code.trim()
  const dups = trimmed ? sameCode(trimmed, item.id) : []
  const conflicting = dups.filter((d) => d.retail_pc !== prices.retailPc || d.wholesale_case !== prices.wholesaleCase)

  async function save() {
    if (!trimmed || !pcsValid || busy) return
    if (conflicting.length > 0 && !confirmDup) {
      setConfirmDup(true)
      return
    }
    setBusy(true)
    const ok = await onComplete({
      item_code: trimmed,
      pcs_per_case: pcs,
      cost_pc: prices.costPc,
      retail_pc: prices.retailPc,
      wholesale_case: prices.wholesaleCase,
    })
    if (!ok) setBusy(false)
  }

  return (
    <form
      className={cn("space-y-3", compact && "space-y-2")}
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <div className="flex items-end gap-2">
        <label className="w-28 shrink-0 space-y-1">
          <span className="text-xs text-muted-foreground">Pcs per case</span>
          <Input
            inputMode="decimal"
            value={pcsText}
            onChange={(e) => setPcsText(e.target.value)}
            aria-invalid={!pcsValid}
            className="font-mono"
          />
        </label>
        <p className="pb-1.5 text-xs text-muted-foreground">Check the actual item. Cost per case is divided by this.</p>
      </div>

      <div className="space-y-2">
        <CopyField compact={compact} label="Description" value={item.description} />
        <div className={cn("grid gap-2", compact ? "grid-cols-1" : "sm:grid-cols-2")}>
          <CopyField
            compact={compact}
            label="1. Cost / case (original)"
            value={clipValue(roundWhole(Number(item.case_cost)), 0)}
            display={roundWhole(Number(item.case_cost)).toLocaleString("en-US")}
            hint={item.pack_text ? `Pack ${item.pack_text}` : undefined}
          />
          <CopyField
            compact={compact}
            label="2. Wholesale / case"
            value={clipValue(prices.wholesaleCase, 0)}
            display={fmtMoney(prices.wholesaleCase)}
            hint={`raw ${fmtMoney(prices.wholesaleRaw)} · margin ${fmtPct(prices.wholesaleMargin)}`}
          />
          <CopyField
            compact={compact}
            label="3. Cost / pc"
            value={clipValue(prices.costPc)}
            display={fmtMoney(prices.costPc)}
            hint={`${fmtMoney(item.case_cost)} ÷ ${pcsValid ? pcs : "?"}`}
          />
          <CopyField
            compact={compact}
            label="4. Retail / pc"
            value={clipValue(prices.retailPc, 0)}
            display={fmtMoney(prices.retailPc)}
            hint={`raw ${fmtMoney(prices.retailRaw)} · margin ${fmtPct(prices.retailMargin)}`}
          />
        </div>
      </div>

      {suggestion && suggestion.item_code !== trimmed && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-300 bg-blue-50 p-2 text-sm dark:bg-blue-950">
          <div className="min-w-0 flex-1">
            Used before: <b className="font-mono">{suggestion.item_code}</b>
            {suggestion.last_retail_pc != null && (
              <span className="text-xs text-muted-foreground">
                {" "}
                (retail {fmtMoney(suggestion.last_retail_pc)}, wholesale {fmtMoney(suggestion.last_wholesale_case)})
              </span>
            )}
          </div>
          <Button type="button" size="xs" variant="secondary" onClick={() => setCode(suggestion.item_code)}>
            Use
          </Button>
        </div>
      )}

      <div className="flex items-end gap-2">
        <label className="min-w-0 flex-1 space-y-1">
          <span className="text-xs text-muted-foreground">POS item code (new or existing)</span>
          <Input
            value={code}
            onChange={(e) => {
              setCode(e.target.value)
              setConfirmDup(false)
            }}
            placeholder="Paste or type the code"
            className="h-10 font-mono text-lg"
            autoComplete="off"
          />
        </label>
        <Button type="submit" className="h-10 px-5" disabled={!trimmed || !pcsValid || busy}>
          {busy ? "Saving…" : confirmDup ? "Save anyway" : "Done"}
        </Button>
      </div>

      {dups.length > 0 && (
        <div
          className={cn(
            "space-y-1 rounded-lg border p-2 text-sm",
            conflicting.length > 0 ? "border-amber-400 bg-amber-50 dark:bg-amber-950" : "bg-muted/50",
          )}
        >
          <div className="flex items-center gap-1.5 font-medium">
            {conflicting.length > 0 && <AlertTriangle className="size-4 text-amber-600" />}
            Code {trimmed} is already used in this container
            {conflicting.length > 0 ? " at a different price:" : " (same price):"}
          </div>
          {dups.map((d) => (
            <div key={d.id} className="flex flex-wrap items-center gap-x-2 text-xs">
              <Badge variant="outline" className="font-mono">
                #{d.seq}
              </Badge>
              <span className="truncate">{d.description}</span>
              <span className="font-mono">
                retail {fmtMoney(d.retail_pc)} · wholesale {fmtMoney(d.wholesale_case)}
              </span>
            </div>
          ))}
          {conflicting.length > 0 && (
            <div className="text-xs">
              This item: retail <b>{fmtMoney(prices.retailPc)}</b> · wholesale <b>{fmtMoney(prices.wholesaleCase)}</b>. The POS keeps
              only one price, so decide which one to enter. Press <b>Save anyway</b> to continue.
            </div>
          )}
        </div>
      )}
    </form>
  )
}
