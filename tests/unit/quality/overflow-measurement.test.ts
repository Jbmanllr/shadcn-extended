import { expect, it } from "vitest"

import { overflowLimits } from "../../../scripts/quality/limits"
import { checkOverflow, type OverflowCounts } from "../../setup/overflow-budget"

const extraBoxes = new Map([["trigger", overflowLimits.OV2 + 1]])
const extraStyles = new Map([["trigger", overflowLimits.OV3 + 1]])
const extraWidth = new Map([["trigger", overflowLimits.OV4 + 1]])
const once = new Map([["trigger", 1]])
const cases: [string, OverflowCounts, number, number][] = [
  [
    "OV1 observers",
    { observers: overflowLimits.OV1 + 1 },
    overflowLimits.OV1 + 1,
    overflowLimits.OV1,
  ],
  ["OV1 remaining", { remaining: 1 }, 1, 0],
  [
    "OV2 spacing",
    { spacing: overflowLimits.OV2 + 1 },
    overflowLimits.OV2 + 1,
    overflowLimits.OV2,
  ],
  ["OV2 spacing", { spacing: 1, affectedBoxes: new Set() }, 1, 0],
  [
    "OV4 spacing",
    { spacing: overflowLimits.OV4 + 1, widthOnly: true },
    overflowLimits.OV4 + 1,
    overflowLimits.OV4,
  ],
  [
    "OV2 boxes",
    { boxes: extraBoxes },
    overflowLimits.OV2 + 1,
    overflowLimits.OV2,
  ],
  ["OV2 boxes", { boxes: once, affectedBoxes: new Set() }, 1, 0],
  [
    "OV3 styles",
    { styles: extraStyles },
    overflowLimits.OV3 + 1,
    overflowLimits.OV3,
  ],
  ["OV3 styles", { styles: once, affectedStyles: new Set() }, 1, 0],
  [
    "OV4 geometry",
    { widthOnly: true, boxes: extraWidth },
    overflowLimits.OV4 + 1,
    overflowLimits.OV4,
  ],
  [
    "OV4 style",
    { widthOnly: true, styles: extraWidth },
    overflowLimits.OV4 + 1,
    overflowLimits.OV4,
  ],
  [
    "OV5 parses",
    { parses: overflowLimits.OV5 + 1 },
    overflowLimits.OV5 + 1,
    overflowLimits.OV5,
  ],
  [
    "OV5 compilations",
    { compilations: overflowLimits.OV5 + 1 },
    overflowLimits.OV5 + 1,
    overflowLimits.OV5,
  ],
  [
    "OV6 subscriptions",
    { subscriptions: overflowLimits.OV6 + 1 },
    overflowLimits.OV6 + 1,
    overflowLimits.OV6,
  ],
  [
    "OV6 listeners",
    { listeners: overflowLimits.OV6 + 1 },
    overflowLimits.OV6 + 1,
    overflowLimits.OV6,
  ],
]

it.each(cases)(
  "detects an extra operation for $0 (limit $3)",
  (operation, counts, measured, limit) => {
    expect(() => checkOverflow("controlled", "second shrink", counts)).toThrow(
      `controlled / second shrink / ${operation} measured ${measured}, permitted ${limit}`,
    )
  },
)
