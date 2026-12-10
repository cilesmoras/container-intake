"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { AppHeader, useMe } from "@/components/app-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { api } from "@/lib/client"
import { computePrices } from "@/lib/pricing"
import type { Settings } from "@/lib/types"

type U = { id: string; name: string; is_admin: boolean; active: boolean }

export default function SettingsPage() {
  const me = useMe()
  return (
    <>
      <AppHeader me={me} />
      <main className="mx-auto w-full max-w-3xl space-y-6 p-4">
        <h1 className="text-2xl font-semibold">Settings</h1>
        <PricingCard />
        {me && <UsersCard meId={me.id} />}
      </main>
    </>
  )
}

function PricingCard() {
  const [s, setS] = useState<Record<keyof Settings, string> | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api<Settings>("/api/settings")
      .then((d) => setS({ retail_factor: String(d.retail_factor), wholesale_factor: String(d.wholesale_factor), claim_timeout_min: String(d.claim_timeout_min) }))
      .catch((e) => toast.error(e.message))
  }, [])

  if (!s) return null
  const r = Number(s.retail_factor)
  const w = Number(s.wholesale_factor)
  const example = r > 0 && w > 0 ? computePrices(240, 24, { retail_factor: r, wholesale_factor: w }) : null

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      await api("/api/settings", { method: "PUT", body: s })
      toast.success("Saved. Applies to items not yet done.")
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Pricing</CardTitle>
        <CardDescription>Retail/pc = cost per piece ÷ retail factor. Wholesale/case = cost per case ÷ wholesale factor. Rounded to the nearest 5 (minimum 5).</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={save} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="rf">Retail factor</Label>
              <Input id="rf" inputMode="decimal" value={s.retail_factor} onChange={(e) => setS({ ...s, retail_factor: e.target.value })} />
              {r > 0 && r <= 1 && <p className="text-xs text-muted-foreground">{((1 - r) * 100).toFixed(0)}% gross margin</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wf">Wholesale factor</Label>
              <Input id="wf" inputMode="decimal" value={s.wholesale_factor} onChange={(e) => setS({ ...s, wholesale_factor: e.target.value })} />
              {w > 0 && w <= 1 && <p className="text-xs text-muted-foreground">{((1 - w) * 100).toFixed(0)}% gross margin</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="to">Release idle items after (min)</Label>
              <Input id="to" inputMode="numeric" value={s.claim_timeout_min} onChange={(e) => setS({ ...s, claim_timeout_min: e.target.value })} />
            </div>
          </div>
          {example && (
            <p className="rounded-lg bg-muted p-3 text-sm">
              Example: case cost 240, 24 pcs → cost/pc <b>{example.costPc}</b>, retail/pc <b>{example.retailPc}</b>, wholesale/case <b>{example.wholesaleCase}</b>
            </p>
          )}
          <Button type="submit" disabled={busy}>
            Save
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}

function UsersCard({ meId }: { meId: string }) {
  const [users, setUsers] = useState<U[]>([])
  const [name, setName] = useState("")
  const [pin, setPin] = useState("")
  const [admin, setAdmin] = useState(false)

  useEffect(() => {
    api<U[]>("/api/users").then(setUsers).catch((e) => toast.error(e.message))
  }, [])

  async function add(e: React.FormEvent) {
    e.preventDefault()
    try {
      const u = await api<U>("/api/users", { body: { name, pin, is_admin: admin } })
      setUsers((l) => [...l, u].sort((a, b) => a.name.localeCompare(b.name)))
      setName("")
      setPin("")
      setAdmin(false)
      toast.success(`${u.name} added.`)
    } catch (err) {
      toast.error((err as Error).message)
    }
  }

  async function patch(u: U, body: Record<string, unknown>, msg: string) {
    try {
      const nu = await api<U>(`/api/users/${u.id}`, { method: "PATCH", body })
      setUsers((l) => l.map((x) => (x.id === u.id ? nu : x)))
      toast.success(msg)
    } catch (err) {
      toast.error((err as Error).message)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>People</CardTitle>
        <CardDescription>Each person logs in with their name and a 4–8 digit PIN.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Role</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((u) => (
              <TableRow key={u.id} className={u.active ? "" : "opacity-50"}>
                <TableCell>{u.name}</TableCell>
                <TableCell>
                  {u.is_admin ? <Badge>Admin</Badge> : <Badge variant="secondary">Encoder</Badge>}
                  {!u.active && <Badge variant="outline" className="ml-1">Disabled</Badge>}
                </TableCell>
                <TableCell className="space-x-1 text-right">
                  <Button
                    variant="outline"
                    size="xs"
                    onClick={() => {
                      const p = window.prompt(`New PIN for ${u.name} (4–8 digits):`)
                      if (p) patch(u, { pin: p }, "PIN changed.")
                    }}
                  >
                    Reset PIN
                  </Button>
                  {u.id !== meId && (
                    <>
                      <Button variant="ghost" size="xs" onClick={() => patch(u, { is_admin: !u.is_admin }, "Role changed.")}>
                        {u.is_admin ? "Make encoder" : "Make admin"}
                      </Button>
                      <Button variant="ghost" size="xs" onClick={() => patch(u, { active: !u.active }, u.active ? "Disabled." : "Enabled.")}>
                        {u.active ? "Disable" : "Enable"}
                      </Button>
                    </>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <form onSubmit={add} className="grid gap-2 sm:grid-cols-[1fr_8rem_auto_auto] sm:items-end">
          <div className="space-y-1.5">
            <Label htmlFor="nu-name">Name</Label>
            <Input id="nu-name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="nu-pin">PIN</Label>
            <Input id="nu-pin" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} required />
          </div>
          <label className="flex h-8 items-center gap-2 text-sm">
            <Checkbox checked={admin} onCheckedChange={(v) => setAdmin(!!v)} /> Admin
          </label>
          <Button type="submit">Add person</Button>
        </form>
      </CardContent>
    </Card>
  )
}
