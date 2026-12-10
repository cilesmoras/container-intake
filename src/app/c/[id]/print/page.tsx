"use client"

import Link from "next/link"
import { useParams } from "next/navigation"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { ArrowLeft, FileDown, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { api } from "@/lib/client"
import { exportWarehouse } from "@/lib/export"

type Row = { seq: number; description: string; pack_text: string | null; qty_cases: number | null }

export default function PrintPage() {
  const { id } = useParams<{ id: string }>()
  const [data, setData] = useState<{ name: string; items: Row[] } | null>(null)

  useEffect(() => {
    api<{ container: { name: string }; items: Row[] }>(`/api/containers/${id}/export`)
      .then((d) => setData({ name: d.container.name, items: d.items }))
      .catch((e) => toast.error(e.message))
  }, [id])

  return (
    <main className="mx-auto w-full max-w-4xl bg-background p-4 print:max-w-none print:p-0">
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        <Button variant="ghost" size="sm" nativeButton={false} render={<Link href={`/c/${id}`} />}>
          <ArrowLeft /> Back
        </Button>
        <div className="flex-1" />
        <Button variant="outline" size="sm" onClick={() => exportWarehouse(id).catch((e) => toast.error(e.message))}>
          <FileDown /> Excel
        </Button>
        <Button size="sm" onClick={() => window.print()}>
          <Printer /> Print
        </Button>
      </div>
      <h1 className="mb-1 text-xl font-semibold">{data?.name ?? "…"} · Warehouse list</h1>
      <p className="mb-3 text-sm text-muted-foreground print:hidden">Write the # on tape and stick it on each item after checking.</p>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b-2 text-left">
            <th className="w-14 py-1 pr-2 text-right">#</th>
            <th className="py-1">Description</th>
            <th className="w-20 py-1">Pack</th>
            <th className="w-14 py-1 text-right">Qty</th>
            <th className="w-16 py-1 text-center">✓</th>
          </tr>
        </thead>
        <tbody>
          {data?.items.map((r) => (
            <tr key={r.seq} className="break-inside-avoid border-b">
              <td className="py-0.5 pr-2 text-right font-mono font-semibold">{r.seq}</td>
              <td className="py-0.5">{r.description}</td>
              <td className="py-0.5">{r.pack_text}</td>
              <td className="py-0.5 text-right">{r.qty_cases}</td>
              <td className="py-0.5 text-center">☐</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  )
}
