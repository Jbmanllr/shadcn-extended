import { expect, it } from "vitest"

import { checkOverflow } from "../../setup/overflow-budget"

it("controlled overflow measurement", () => {
  const box = document.createElement("div")
  document.body.append(box)
  try {
    const boxes = new Map<Element, number>()
    const styles = new Map<Element, number>()
    const measure = () => {
      if (box.getBoundingClientRect().width > 0)
        boxes.set(box, (boxes.get(box) ?? 0) + 1)
      if (getComputedStyle(box).display === "block")
        styles.set(box, (styles.get(box) ?? 0) + 1)
    }
    measure()
    expect(boxes.get(box)).toBe(1)
    expect(styles.get(box)).toBe(1)
    checkOverflow("controlled", "mount", { boxes, styles })
    measure()
    expect(() => checkOverflow("controlled", "extra read", { boxes })).toThrow(
      "OV2 boxes measured 2",
    )
    expect(() => checkOverflow("controlled", "extra read", { styles })).toThrow(
      "OV3 styles measured 2",
    )
  } finally {
    box.remove()
  }
})
