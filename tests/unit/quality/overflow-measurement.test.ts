import { expect, it } from "vitest"

import { checkOverflow, type OverflowCounts } from "../../setup/overflow-budget"

const extra = new Map([["trigger", 2]])
const once = new Map([["trigger", 1]])
const cases: [string, OverflowCounts, number, number][] = [
  ["OV1 observers", { observers: 2 }, 2, 1],
  ["OV1 remaining", { remaining: 1 }, 1, 0],
  ["OV2 spacing", { spacing: 2 }, 2, 1],
  ["OV2 spacing", { spacing: 1, affectedBoxes: new Set() }, 1, 0],
  ["OV4 spacing", { spacing: 1, widthOnly: true }, 1, 0],
  ["OV2 boxes", { boxes: extra }, 2, 1],
  ["OV2 boxes", { boxes: once, affectedBoxes: new Set() }, 1, 0],
  ["OV3 styles", { styles: extra }, 2, 1],
  ["OV3 styles", { styles: once, affectedStyles: new Set() }, 1, 0],
  ["OV4 geometry", { widthOnly: true, boxes: once }, 1, 0],
  ["OV4 style", { widthOnly: true, styles: once }, 1, 0],
  ["OV5 parses", { parses: 1 }, 1, 0],
  ["OV5 compilations", { compilations: 1 }, 1, 0],
  ["OV6 subscriptions", { subscriptions: 1 }, 1, 0],
  ["OV6 listeners", { listeners: 1 }, 1, 0],
]

it.each(cases)(
  "detects an extra operation for $0 (limit $3)",
  (operation, counts, measured, limit) => {
    expect(() => checkOverflow("controlled", "second shrink", counts)).toThrow(
      `controlled / second shrink / ${operation} measured ${measured}, permitted ${limit}`,
    )
  },
)
