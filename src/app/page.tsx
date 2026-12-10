"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Package } from "lucide-react"
import { AppHeader, useMe } from "@/components/app-header"
import { UploadDialog } from "@/components/upload-dialog"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { api } from "@/lib/client"
import type { ContainerSummary } from "@/lib/types"

export default function HomePage() {
  const me = useMe()
  const [list, setList] = useState<ContainerSummary[] | null>(null)

  useEffect(() => {
    api<ContainerSummary[]>("/api/containers").then(setList).catch((e) => toast.error(e.message))
  }, [])

  const active = list?.filter((c) => !c.archived) ?? []
  const archived = list?.filter((c) => c.archived) ?? []

  return (
    <>
      <AppHeader me={me} />
      <main className="mx-auto w-full max-w-5xl space-y-6 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold">Containers</h1>
          {me?.is_admin && <UploadDialog />}
        </div>

        {list === null ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
          </div>
        ) : list.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-2 py-12 text-center text-muted-foreground">
              <Package className="size-8" />
              <p>No containers yet.</p>
              <p className="text-sm">{me?.is_admin ? "Upload the manager's costing Excel to start." : "Ask an admin to upload the costing file."}</p>
            </CardContent>
          </Card>
        ) : (
          <>
            <ContainerGrid items={active} />
            {archived.length > 0 && (
              <section className="space-y-2">
                <h2 className="text-sm font-medium text-muted-foreground">Archived</h2>
                <ContainerGrid items={archived} />
              </section>
            )}
          </>
        )}
      </main>
    </>
  )
}

function ContainerGrid({ items }: { items: ContainerSummary[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {items.map((c) => {
        const pct = c.total ? Math.round((c.done / c.total) * 100) : 0
        return (
          <Link key={c.id} href={`/c/${c.id}`} className="block">
            <Card className="transition-colors hover:bg-muted/40">
              <CardHeader>
                <CardTitle className="flex items-center justify-between gap-2">
                  <span className="truncate">{c.name}</span>
                  {c.done === c.total && c.total > 0 ? <Badge>Complete</Badge> : <Badge variant="secondary">{pct}%</Badge>}
                </CardTitle>
                <CardDescription>
                  {c.done} of {c.total} items encoded · uploaded {new Date(c.created_at).toLocaleDateString()}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Progress value={pct} />
              </CardContent>
            </Card>
          </Link>
        )
      })}
    </div>
  )
}
