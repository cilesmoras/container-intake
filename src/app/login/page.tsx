"use client"

import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { api } from "@/lib/client"
import type { UserLite } from "@/lib/types"

export default function LoginPage() {
  const [users, setUsers] = useState<UserLite[] | null>(null)
  const [needsSetup, setNeedsSetup] = useState(false)
  const [selected, setSelected] = useState<UserLite | null>(null)
  const [name, setName] = useState("")
  const [pin, setPin] = useState("")
  const [busy, setBusy] = useState(false)
  const pinRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    api<{ needsSetup: boolean; users: UserLite[] }>("/api/auth/users")
      .then((r) => {
        setUsers(r.users)
        setNeedsSetup(r.needsSetup)
      })
      .catch((e) => toast.error(e.message))
  }, [])

  useEffect(() => {
    if (selected) pinRef.current?.focus()
  }, [selected])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      if (needsSetup) await api("/api/auth/setup", { body: { name, pin } })
      else await api("/api/auth/login", { body: { userId: selected?.id, pin } })
      window.location.href = "/"
    } catch (err) {
      toast.error((err as Error).message)
      setPin("")
      setBusy(false)
    }
  }

  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-xl">Container Intake</CardTitle>
          <CardDescription>
            {needsSetup ? "First time here. Create the admin account." : "Tap your name, then enter your PIN."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-4">
            {needsSetup ? (
              <div className="space-y-2">
                <Label htmlFor="name">Your name</Label>
                <Input id="name" value={name} onChange={(e) => setName(e.target.value)} autoFocus required />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {users === null && <p className="col-span-2 text-sm text-muted-foreground">Loading…</p>}
                {users?.map((u) => (
                  <Button
                    key={u.id}
                    type="button"
                    variant={selected?.id === u.id ? "default" : "outline"}
                    size="lg"
                    className="h-11"
                    onClick={() => setSelected(u)}
                  >
                    {u.name}
                  </Button>
                ))}
              </div>
            )}
            {(needsSetup || selected) && (
              <div className="space-y-2">
                <Label htmlFor="pin">{needsSetup ? "Choose a PIN (4–8 digits)" : `PIN for ${selected?.name}`}</Label>
                <Input
                  id="pin"
                  ref={pinRef}
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  pattern="\d{4,8}"
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                  required
                  className="text-lg tracking-widest"
                />
              </div>
            )}
            <Button type="submit" className="w-full h-10" disabled={busy || (!needsSetup && !selected) || pin.length < 4}>
              {needsSetup ? "Create admin & log in" : "Log in"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  )
}
