"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { FileSpreadsheet, Upload } from "lucide-react"
import * as XLSX from "xlsx"
import { Alert, AlertDescription } from "@/components/ui/alert"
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { api } from "@/lib/client"
import { FIELD_LABELS, parseSheet, REQUIRED_FIELDS, type Cell, type Field, type Mapping } from "@/lib/parse"
import { computePrices, DEFAULT_SETTINGS, fmtMoney } from "@/lib/pricing"

const FIELDS: Field[] = ["seq", "sku", "description", "packText", "pcs", "qty", "caseCost"]

export function UploadDialog() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [sheet, setSheet] = useState<Cell[][] | null>(null)
  const [fileName, setFileName] = useState("")
  const [name, setName] = useState("")
  const [mapping, setMapping] = useState<Mapping | null>(null)
  const [headerRow, setHeaderRow] = useState<number | undefined>()
  const [busy, setBusy] = useState(false)

  const result = useMemo(() => {
    if (!sheet) return null
    return parseSheet(sheet, { headerRow, mapping: mapping ?? undefined })
  }, [sheet, headerRow, mapping])

  function reset() {
    setSheet(null)
    setFileName("")
    setName("")
    setMapping(null)
    setHeaderRow(undefined)
  }

  async function onFile(file: File) {
    try {
      const wb = XLSX.read(await file.arrayBuffer())
      const ws = wb.Sheets[wb.SheetNames[0]]
      const rows = XLSX.utils.sheet_to_json<Cell[]>(ws, { header: 1, raw: true, defval: null })
      const first = parseSheet(rows)
      setSheet(rows)
      setHeaderRow(first.headerRow)
      setMapping(first.mapping)
      setFileName(file.name)
      setName(file.name.replace(/\.[^.]+$/, ""))
    } catch {
      toast.error("Couldn't read that file. Use an .xls or .xlsx Excel file.")
    }
  }

  async function submit() {
    if (!result) return
    setBusy(true)
    try {
      const { id } = await api<{ id: string }>("/api/containers", {
        body: { name, source_filename: fileName, headers: result.headers, rows: result.rows },
      })
      toast.success(`Uploaded ${result.rows.length} items.`)
      setOpen(false)
      reset()
      router.push(`/c/${id}`)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const missing = result ? REQUIRED_FIELDS.filter((f) => result.mapping[f] === undefined) : []

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        if (!o) reset()
      }}
    >
      <DialogTrigger render={<Button />}>
        <Upload /> Upload costing Excel
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Upload costing file</DialogTitle>
          <DialogDescription>
            Items are sorted A→Z and numbered 1, 2, 3… for the warehouse tape. Numbers never change after upload.
          </DialogDescription>
        </DialogHeader>

        {!sheet ? (
          <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed p-10 text-center hover:bg-muted/50">
            <FileSpreadsheet className="size-8 text-muted-foreground" />
            <span className="font-medium">Choose the Excel file (.xls / .xlsx)</span>
            <input
              type="file"
              accept=".xls,.xlsx,.xlsm,.csv"
              className="sr-only"
              onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
            />
          </label>
        ) : (
          result && (
            <div className="space-y-4">
              <div className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
                <div className="space-y-1.5">
                  <Label htmlFor="cname">Container name</Label>
                  <Input id="cname" value={name} onChange={(e) => setName(e.target.value)} />
                </div>
                <p className="text-sm text-muted-foreground">
                  {fileName} · <b className="text-foreground">{result.rows.length}</b> items
                  {result.skipped > 0 && <> · {result.skipped} non-item rows skipped</>}
                </p>
              </div>

              <div>
                <p className="mb-2 text-sm font-medium">Columns (detected automatically, change if wrong)</p>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {FIELDS.map((f) => (
                    <div key={f} className="space-y-1">
                      <Label className="text-xs text-muted-foreground">{FIELD_LABELS[f]}</Label>
                      <select
                        className="h-8 w-full rounded-lg border bg-background px-2 text-sm"
                        value={result.mapping[f] ?? ""}
                        onChange={(e) => {
                          const v = e.target.value
                          setMapping((m) => {
                            const next = { ...(m ?? result.mapping) }
                            if (v === "") delete next[f]
                            else next[f] = Number(v)
                            return next
                          })
                        }}
                      >
                        <option value="">— none —</option>
                        {result.headers.map((h, i) => (
                          <option key={i} value={i}>
                            {String.fromCharCode(65 + (i % 26))}: {h}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {result.usedExistingSeq && (
                <Alert>
                  <AlertDescription>Using the sequence numbers already in your file.</AlertDescription>
                </Alert>
              )}
              {[...result.warnings].map((w) => (
                <Alert key={w} variant="destructive">
                  <AlertDescription>{w}</AlertDescription>
                </Alert>
              ))}

              <div className="rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-14">#</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>SKU</TableHead>
                      <TableHead className="text-right">Pcs</TableHead>
                      <TableHead className="text-right">Qty</TableHead>
                      <TableHead className="text-right">Cost/case</TableHead>
                      <TableHead className="text-right">Retail/pc</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {result.rows.slice(0, 8).map((r) => (
                      <TableRow key={r.source_row}>
                        <TableCell className="font-mono">{r.seq}</TableCell>
                        <TableCell className="max-w-64 truncate">{r.description}</TableCell>
                        <TableCell className="font-mono text-xs">{r.supplier_sku}</TableCell>
                        <TableCell className="text-right">{r.pcs_per_case}</TableCell>
                        <TableCell className="text-right">{r.qty_cases}</TableCell>
                        <TableCell className="text-right">{fmtMoney(r.case_cost)}</TableCell>
                        <TableCell className="text-right">
                          {computePrices(r.case_cost, r.pcs_per_case, DEFAULT_SETTINGS).retailPc}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                {result.rows.length > 8 && (
                  <p className="border-t px-3 py-2 text-xs text-muted-foreground">…and {result.rows.length - 8} more</p>
                )}
              </div>
            </div>
          )
        )}

        <DialogFooter>
          {sheet && (
            <Button variant="outline" onClick={reset}>
              Choose another file
            </Button>
          )}
          <Button
            onClick={submit}
            disabled={!result || busy || missing.length > 0 || result.rows.length === 0 || !name.trim()}
          >
            {busy ? "Uploading…" : `Upload ${result?.rows.length ?? ""} items`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
