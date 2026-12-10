import "server-only"
import { HttpError } from "./session"

export function cleanName(v: unknown): string {
  const name = String(v ?? "").trim().replace(/\s+/g, " ")
  if (name.length < 1 || name.length > 40) throw new HttpError(400, "Name must be 1–40 characters.")
  return name
}

export function cleanPin(v: unknown): string {
  const pin = String(v ?? "").trim()
  if (!/^\d{4,8}$/.test(pin)) throw new HttpError(400, "PIN must be 4–8 digits.")
  return pin
}

export function num(v: unknown, label: string, opts?: { min?: number; positive?: boolean; optional?: boolean }): number | null {
  if (v === null || v === undefined || v === "") {
    if (opts?.optional) return null
    throw new HttpError(400, `${label} is required.`)
  }
  const n = Number(v)
  if (!Number.isFinite(n)) throw new HttpError(400, `${label} must be a number.`)
  if (opts?.positive && n <= 0) throw new HttpError(400, `${label} must be more than 0.`)
  if (opts?.min !== undefined && n < opts.min) throw new HttpError(400, `${label} must be at least ${opts.min}.`)
  return n
}
