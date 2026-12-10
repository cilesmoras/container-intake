import { describe, expect, it } from "vitest"
import { computePrices, DEFAULT_SETTINGS, round5 } from "./pricing"

describe("round5", () => {
  it.each([
    [18.18, 20],
    [21.4, 20],
    [33, 35],
    [22.5, 25],
    [22.49, 20],
    [369.23, 370],
    [1.82, 5],
    [0, 5],
    [102.5, 105],
  ])("%d → %d", (x, want) => expect(round5(x)).toBe(want))
})

describe("computePrices", () => {
  it("matches the spec example (case 240, 24 pcs)", () => {
    const p = computePrices(240, 24, DEFAULT_SETTINGS)
    expect(p.costPc).toBe(10)
    expect(p.retailPc).toBe(20)
    expect(p.wholesaleCase).toBe(370)
  })
  it("matches the manager's sheet raw values", () => {
    const p = computePrices(493.3352339999999, 1, DEFAULT_SETTINGS)
    expect(p.retailRaw).toBeCloseTo(896.9731527272725, 6)
    expect(p.wholesaleRaw).toBeCloseTo(758.9772830769228, 6)
    expect(p.retailPc).toBe(895)
    expect(p.wholesaleCase).toBe(760)
  })
  it("treats pcs <= 0 as 1", () => {
    expect(computePrices(100, 0, DEFAULT_SETTINGS).costPc).toBe(100)
  })
})
