import { expect, it } from "vitest"

import { checkOverflow } from "../../setup/overflow-budget"
import { trackOverflowReads } from "../../setup/overflow-reads"

it("controlled overflow measurement", () => {
  const box = document.createElement("div")
  document.body.append(box)
  const reads = trackOverflowReads()
  const observer = new ResizeObserver(() => undefined)
  const extra = new ResizeObserver(() => undefined)
  try {
    observer.observe(box)
    box.getBoundingClientRect()
    getComputedStyle(box)
    const initial = reads.counts(box)
    expect(initial.observers).toBe(1)
    expect(initial.boxes.get(box)).toBe(1)
    expect(initial.styles.get(box)).toBe(1)
    checkOverflow("controlled", "mount", initial)

    extra.observe(box)
    box.getBoundingClientRect()
    getComputedStyle(box)
    const { observers, boxes, styles } = reads.counts(box)
    expect(() =>
      checkOverflow("controlled", "extra observer", { observers }),
    ).toThrow("OV1 observers measured 2")
    expect(() => checkOverflow("controlled", "extra read", { boxes })).toThrow(
      "OV2 boxes measured 2",
    )
    expect(() => checkOverflow("controlled", "extra read", { styles })).toThrow(
      "OV3 styles measured 2",
    )
    reads.reset()
    box.getClientRects()
    getComputedStyle(box)
    const resized = reads.counts(box)
    expect(() =>
      checkOverflow("controlled", "shrink", {
        widthOnly: true,
        boxes: resized.boxes,
      }),
    ).toThrow("OV4 geometry measured 1")
    expect(() =>
      checkOverflow("controlled", "shrink", {
        widthOnly: true,
        styles: resized.styles,
      }),
    ).toThrow("OV4 style measured 1")
    extra.disconnect()
    expect(() =>
      checkOverflow("controlled", "leak", { remaining: reads.remaining(box) }),
    ).toThrow("OV1 remaining measured 1")
  } finally {
    observer.disconnect()
    extra.disconnect()
    box.remove()
  }
  checkOverflow("controlled", "teardown", { remaining: reads.remaining(box) })
})
