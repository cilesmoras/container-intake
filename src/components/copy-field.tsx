"use client"

import { useState } from "react"
import { Check, Copy } from "lucide-react"
import { copyText } from "@/lib/client"
import { cn } from "@/lib/utils"

/** One big click target: label, value, copies the plain value. Feedback is inline so it also works in the pop-out window. */
export function CopyField({
  label,
  value,
  display,
  hint,
  compact,
  className,
}: {
  label: string
  value: string
  display?: string
  hint?: string
  compact?: boolean
  className?: string
}) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      onClick={async (e) => {
        const ok = await copyText(value, e.currentTarget)
        if (ok) {
          setCopied(true)
          setTimeout(() => setCopied(false), 1200)
        }
      }}
      className={cn(
        "group flex w-full items-center gap-3 rounded-lg border bg-background text-left transition-colors hover:border-primary hover:bg-primary/5 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none active:translate-y-px",
        compact ? "px-3 py-1.5" : "px-4 py-2.5",
        copied && "border-green-600 bg-green-50 dark:bg-green-950",
        className,
      )}
    >
      <div className="min-w-0 flex-1">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className={cn("truncate font-mono font-semibold", compact ? "text-base" : "text-xl")}>{display ?? value}</div>
        {hint && <div className="truncate text-xs text-muted-foreground">{hint}</div>}
      </div>
      <span
        className={cn(
          "flex shrink-0 items-center gap-1 text-xs font-medium",
          copied ? "text-green-700 dark:text-green-400" : "text-muted-foreground group-hover:text-primary",
        )}
      >
        {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
        {copied ? "Copied" : "Copy"}
      </span>
    </button>
  )
}
