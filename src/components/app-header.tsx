"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { LogOut, Settings } from "lucide-react"
import { Button } from "@/components/ui/button"
import { api } from "@/lib/client"

export type Me = { id: string; name: string; is_admin: boolean }

export function useMe() {
  const [me, setMe] = useState<Me | null>(null)
  useEffect(() => {
    api<Me>("/api/me").then(setMe).catch(() => {})
  }, [])
  return me
}

export async function logout() {
  await api("/api/auth/logout", { body: {} }).catch(() => {})
  window.location.href = "/login"
}

export function AppHeader({ me, children }: { me: Me | null; children?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4">
        <Link href="/" className="font-semibold whitespace-nowrap">
          Container Intake
        </Link>
        <div className="flex min-w-0 flex-1 items-center gap-2">{children}</div>
        {me?.is_admin && (
          <Button variant="ghost" size="sm" nativeButton={false} render={<Link href="/settings" />}>
            <Settings /> <span className="hidden sm:inline">Settings</span>
          </Button>
        )}
        <span className="hidden text-sm text-muted-foreground sm:inline">{me?.name}</span>
        <Button variant="ghost" size="icon-sm" onClick={logout} aria-label="Log out">
          <LogOut />
        </Button>
      </div>
    </header>
  )
}
