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

it("attributes reads before a link moves and detects an observer reused after disconnect", () => {
  const row = document.createElement("div")
  const sibling = document.createElement("div")
  const link = document.createElement("a")
  row.append(link)
  const reads = trackOverflowReads()
  const observer = new ResizeObserver(() => undefined)
  try {
    observer.observe(row)
    link.getBoundingClientRect()
    getComputedStyle(link)
    sibling.append(link)
    observer.disconnect()
    observer.observe(row)
    expect.soft(reads.counts(row).boxes.get(link)).toBe(1)
    expect.soft(reads.counts(row).styles.get(link)).toBe(1)
    expect.soft(reads.counts(sibling).boxes.size).toBe(0)
    expect.soft(reads.counts(sibling).styles.size).toBe(0)
    expect.soft(reads.remaining(row)).toBe(1)
  } finally {
    observer.disconnect()
  }
  expect(reads.remaining(row)).toBe(0)
})

it("counts a duplicate gap delivery separately from the row allocation and entry boxes", async () => {
  const row = document.createElement("div")
  const probes = document.createElement("div")
  probes.inert = true
  const gap = document.createElement("div")
  probes.append(gap)
  row.append(probes)
  document.body.append(row)
  const reads = trackOverflowReads()
  try {
    await new Promise<void>((resolve) => {
      const observer = new ResizeObserver((entries) => {
        for (const entry of entries) {
          void entry.contentBoxSize
          if (entry.target === gap) void entry.contentBoxSize
        }
        observer.disconnect()
        resolve()
      })
      observer.observe(row)
      observer.observe(gap)
    })
    const counts = reads.counts(row)
    expect(counts.boxes.size).toBe(0)
    expect(() => checkOverflow("controlled", "gap", counts)).toThrow(
      "controlled / gap / OV2 spacing measured 2, permitted 1",
    )
  } finally {
    row.remove()
  }
})
