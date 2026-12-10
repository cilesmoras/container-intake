export type PriceSettings = {
  retail_factor: number
  wholesale_factor: number
}

export const DEFAULT_SETTINGS: PriceSettings = { retail_factor: 0.55, wholesale_factor: 0.65 }

/** Nearest multiple of 5 (half rounds up), never below 5. 18.18→20, 21.4→20, 33→35, 22.5→25. */
export function round5(x: number): number {
  if (!Number.isFinite(x)) return 5
  // Small epsilon so values like 22.4999999999 (float noise from 22.5) still round up.
  const n = Math.floor(x / 5 + 0.5 + 1e-9) * 5
  return Math.max(5, n)
}

export function round2(x: number): number {
  return Math.round((x + Number.EPSILON) * 100) / 100
}

export type Prices = {
  costPc: number
  retailRaw: number
  retailPc: number
  wholesaleRaw: number
  wholesaleCase: number
  /** Gross margin after rounding, as a fraction (0.45 = 45%). */
  retailMargin: number
  wholesaleMargin: number
}

export function computePrices(caseCost: number, pcsPerCase: number, s: PriceSettings): Prices {
  const pcs = pcsPerCase > 0 ? pcsPerCase : 1
  const costPc = caseCost / pcs
  const retailRaw = costPc / s.retail_factor
  const wholesaleRaw = caseCost / s.wholesale_factor
  const retailPc = round5(retailRaw)
  const wholesaleCase = round5(wholesaleRaw)
  return {
    costPc: round2(costPc),
    retailRaw,
    retailPc,
    wholesaleRaw,
    wholesaleCase,
    retailMargin: retailPc > 0 ? 1 - costPc / retailPc : 0,
    wholesaleMargin: wholesaleCase > 0 ? 1 - caseCost / wholesaleCase : 0,
  }
}

export function fmtMoney(x: number | null | undefined): string {
  if (x == null || !Number.isFinite(x)) return "—"
  return x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function fmtPct(x: number): string {
  return `${(x * 100).toFixed(1)}%`
}

/** Plain value pasted into the POS: no thousands separators. */
export function clipValue(x: number, decimals = 2): string {
  return x.toFixed(decimals)
}

/** Original case cost as shown/copied: nearest whole number (half rounds up). */
export function roundWhole(x: number): number {
  return Math.round(x + 1e-9)
}
