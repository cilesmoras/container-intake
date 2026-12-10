"use client"

import { useState } from "react"
import { toast } from "sonner"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { api } from "@/lib/client"
import type { Item } from "@/lib/types"

const EMPTY = { description: "", supplier_sku: "", pcs_per_case: "1", qty_cases: "", case_cost: "", note: "" }

export function AddItemDialog({ containerId, onAdded }: { containerId: string; onAdded: (item: Item) => void }) {
  const [open, setOpen] = useState(false)
  const [f, setF] = useState(EMPTY)
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      const item = await api<Item>(`/api/containers/${containerId}/items`, { body: f })
      toast.success(`Added as #${item.seq}. Write ${item.seq} on the item.`)
      onAdded(item)
      setF(EMPTY)
      setOpen(false)
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        <Plus /> <span className="hidden md:inline">Item not in list</span>
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Add an item that isn&apos;t in the list</DialogTitle>
            <DialogDescription>It gets the next sequence number and opens for you to encode.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="a-desc">Description</Label>
            <Input id="a-desc" value={f.description} onChange={set("description")} required autoFocus />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="a-cost">Landed cost per case</Label>
              <Input id="a-cost" inputMode="decimal" value={f.case_cost} onChange={set("case_cost")} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="a-pcs">Pcs per case</Label>
              <Input id="a-pcs" inputMode="decimal" value={f.pcs_per_case} onChange={set("pcs_per_case")} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="a-qty">Qty (cases)</Label>
              <Input id="a-qty" inputMode="decimal" value={f.qty_cases} onChange={set("qty_cases")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="a-sku">Supplier SKU (optional)</Label>
              <Input id="a-sku" value={f.supplier_sku} onChange={set("supplier_sku")} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="a-note">Note (optional)</Label>
            <Input id="a-note" value={f.note} onChange={set("note")} placeholder="e.g. found on pallet 3, cost from manager" />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={busy}>
              {busy ? "Adding…" : "Add & open"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
