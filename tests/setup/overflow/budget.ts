import { TestRunner } from "vitest"

import { overflowLimits } from "../../../scripts/quality/limits"

export interface OverflowCounts {
  /** Identify public layout and invalidation cases independently of their display names. */
  phase?: "initial" | "visible" | "hidden" | "global"
  observers?: number
  remaining?: number
  spacing?: number
  spacingChanged?: boolean
  boxes?: ReadonlyMap<unknown, number>
  styles?: ReadonlyMap<unknown, number>
  affectedBoxes?: ReadonlySet<unknown>
  affectedStyles?: ReadonlySet<unknown>
  widthOnly?: boolean
  parses?: number
  compilations?: number
  subscriptions?: number
  listeners?: number
}

export interface OverflowSample extends Pick<
  OverflowCounts,
  "phase" | "widthOnly"
> {
  list: string
  update: string
  operations: Record<string, number>
}

export function checkOverflow(
  list: string,
  update: string,
  counts: OverflowCounts,
) {
  const results: string[] = []
  const operations: Record<string, number> = {}
  function check(
    operation: string,
    measured: number | undefined,
    limit: number,
  ) {
    if (measured === undefined) return
    const result = `${operation} measured ${measured}, permitted ${limit}`
    if (!Number.isSafeInteger(measured) || measured < 0 || measured > limit) {
      throw new Error(`${list} / ${update} / ${result}`)
    }
    operations[operation] = Math.max(operations[operation] ?? 0, measured)
    results.push(result)
  }

  check("OV1 observers", counts.observers, overflowLimits.OV1)
  check("OV1 remaining", counts.remaining, 0)
  if (counts.widthOnly) check("OV4 spacing", counts.spacing, overflowLimits.OV4)
  else
    check(
      "OV2 spacing",
      counts.spacing,
      counts.affectedBoxes && !counts.spacingChanged ? 0 : overflowLimits.OV2,
    )
  for (const [operation, reads, affected, limit, widthOperation] of [
    [
      "OV2 boxes",
      counts.boxes,
      counts.affectedBoxes,
      overflowLimits.OV2,
      "OV4 geometry",
    ],
    [
      "OV3 styles",
      counts.styles,
      counts.affectedStyles,
      overflowLimits.OV3,
      "OV4 style",
    ],
  ] as const) {
    if (!reads) continue
    let total = 0
    for (const [source, count] of reads) {
      total += count
      if (!counts.widthOnly)
        check(operation, count, affected && !affected.has(source) ? 0 : limit)
    }
    if (counts.widthOnly) check(widthOperation, total, overflowLimits.OV4)
    else results.push(`${operation} total ${total}`)
  }
  check("OV5 parses", counts.parses, overflowLimits.OV5)
  check("OV5 compilations", counts.compilations, overflowLimits.OV5)
  check("OV6 subscriptions", counts.subscriptions, overflowLimits.OV6)
  check("OV6 listeners", counts.listeners, overflowLimits.OV6)
  const task = TestRunner.getCurrentTest()
  if (task) {
    const meta = task.meta as { overflow?: OverflowSample[] }
    meta.overflow ??= []
    meta.overflow.push({
      list,
      update,
      phase: counts.phase,
      widthOnly: counts.widthOnly,
      operations,
    })
  }
  console.info(`${list} / ${update} / ${results.join(", ")}`)
}
