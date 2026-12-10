import { describe, expect, it, vi } from "vitest"
import { copyText } from "./client"

describe("copyText", () => {
  it("uses the clipboard of the window the clicked element lives in (pop-out window)", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    // An element from another window: a plain object, not an instance of this realm's Node.
    const otherWindow = { navigator: { clipboard: { writeText } } }
    const el = { ownerDocument: { defaultView: otherWindow } }
    expect(await copyText("370", el as unknown as EventTarget)).toBe(true)
    expect(writeText).toHaveBeenCalledWith("370")
  })
})
