import { describe, expect, it } from "vitest"

import {
  formatTimeValue,
  SECONDS_PER_DAY,
  secondsToTimeParts,
  timePartsToSeconds,
  type TimeParts,
} from "@shadcn-extended/time/format"
import {
  countGridTimes,
  createTimeGrid,
  enumerateGridTimes,
  firstEnabledTime,
  hasEnabledTime,
  isTimeEnabled,
  isTimeInWindow,
  isTimeOnGrid,
  lastEnabledTime,
  nearestEnabledTime,
  resolveColumnPick,
  stepEnabledTime,
  updateColumnGoal,
  type ColumnGoal,
  type TimeGrid,
  type TimeGridFilter,
} from "@shadcn-extended/time/grid"

/**
 * Independent brute-force reference oracle that scans every second of the
 * 24-hour clock in chronological window order without sharing any carry/borrow
 * arithmetic with `hasEnabledTime`, `firstEnabledTime`, or `lastEnabledTime`.
 */
function bruteForceOracle(
  grid: TimeGrid,
  filter?: TimeGridFilter,
): {
  readonly hasEnabled: boolean
  readonly first: TimeParts | null
  readonly last: TimeParts | null
} {
  let firstSec = -1
  let lastSec = -1

  const checkRange = (startSec: number, endSec: number) => {
    for (let sec = startSec; sec <= endSec; sec += 1) {
      const hour = (sec / 3_600) | 0
      if (hour % grid.hourStep !== 0) continue
      if (filter?.period === "am" && hour >= 12) continue
      if (filter?.period === "pm" && hour < 12) continue
      if (filter?.hour !== undefined && hour !== filter.hour) continue

      const rem = sec - hour * 3_600
      const minute = (rem / 60) | 0
      const second = rem - minute * 60

      if (grid.granularity === "hour") {
        if (minute !== 0 || second !== 0) continue
      } else if (grid.granularity === "minute") {
        if (second !== 0 || minute % grid.minuteStep !== 0) continue
      } else {
        if (minute % grid.minuteStep !== 0 || second % grid.secondStep !== 0) {
          continue
        }
      }

      if (filter?.minute !== undefined && minute !== filter.minute) continue
      if (filter?.second !== undefined && second !== filter.second) continue

      if (grid.isTimeDisabled !== undefined) {
        const parts: TimeParts = { hour, minute, second }
        if (
          grid.isTimeDisabled(parts, formatTimeValue(parts, grid.granularity))
        ) {
          continue
        }
      }

      if (firstSec === -1) {
        firstSec = sec
      }
      lastSec = sec
    }
  }

  if (grid.isOvernight) {
    checkRange(grid.minSeconds, SECONDS_PER_DAY - 1)
    checkRange(0, grid.maxSeconds)
  } else {
    checkRange(grid.minSeconds, grid.maxSeconds)
  }

  return {
    hasEnabled: firstSec !== -1,
    first: firstSec === -1 ? null : secondsToTimeParts(firstSec),
    last: lastSec === -1 ? null : secondsToTimeParts(lastSec),
  }
}

describe("TimeGrid creation, step anchoring, and overnight window detection", () => {
  it("clamps non-finite or < 1 step values to 1 and anchors steps at 00:00:00 regardless of min", () => {
    const clamped = createTimeGrid({
      granularity: "second",
      hourStep: 0,
      minuteStep: Number.NaN,
      secondStep: -15,
    })
    expect(clamped.hourStep).toBe(1)
    expect(clamped.minuteStep).toBe(1)
    expect(clamped.secondStep).toBe(1)

    const infClamped = createTimeGrid({
      granularity: "second",
      hourStep: Number.POSITIVE_INFINITY,
      minuteStep: Number.NEGATIVE_INFINITY,
      secondStep: 0.4,
    })
    expect(infClamped.hourStep).toBe(1)
    expect(infClamped.minuteStep).toBe(1)
    expect(infClamped.secondStep).toBe(1)

    const anchored = createTimeGrid({
      granularity: "minute",
      minuteStep: 15,
      min: "08:30",
      max: "10:10",
    })
    expect(anchored.minutes).toEqual([0, 15, 30, 45])
    expect(anchored.seconds).toEqual([0])
    expect(anchored.isOvernight).toBe(false)
    expect(isTimeOnGrid(anchored, { hour: 8, minute: 30, second: 0 })).toBe(
      true,
    )
    expect(isTimeOnGrid(anchored, { hour: 8, minute: 35, second: 0 })).toBe(
      false,
    )
    expect(isTimeInWindow(anchored, { hour: 8, minute: 15, second: 0 })).toBe(
      false,
    )
    expect(isTimeInWindow(anchored, { hour: 8, minute: 30, second: 0 })).toBe(
      true,
    )
    expect(isTimeEnabled(anchored, { hour: 8, minute: 30, second: 0 })).toBe(
      true,
    )
    expect(isTimeEnabled(anchored, { hour: 8, minute: 15, second: 0 })).toBe(
      false,
    )
  })

  it("detects overnight windows when min > max and computes window bounds accurately", () => {
    const overnight = createTimeGrid({
      min: "22:00",
      max: "02:00",
      minuteStep: 30,
    })
    expect(overnight.isOvernight).toBe(true)
    expect(overnight.windowLengthSeconds).toBe(4 * 3_600)
    expect(isTimeInWindow(overnight, { hour: 23, minute: 30, second: 0 })).toBe(
      true,
    )
    expect(isTimeInWindow(overnight, { hour: 0, minute: 30, second: 0 })).toBe(
      true,
    )
    expect(isTimeInWindow(overnight, { hour: 12, minute: 0, second: 0 })).toBe(
      false,
    )

    // Single-bound min or max does NOT create an overnight window.
    expect(createTimeGrid({ min: "22:00" }).isOvernight).toBe(false)
    expect(createTimeGrid({ max: "02:00" }).isOvernight).toBe(false)
    expect(createTimeGrid({ min: "09:00", max: "09:00" }).isOvernight).toBe(
      false,
    )
  })
})

describe("TimeGrid O(1) hasEnabledTime, firstEnabledTime, lastEnabledTime, and countGridTimes", () => {
  it("matches the brute-force reference oracle across daytime, overnight, stepped, and filtered edge cases", () => {
    const grids: readonly TimeGrid[] = [
      // Daytime narrow windows where no step tick lands inside [min, max]
      createTimeGrid({
        granularity: "minute",
        minuteStep: 15,
        min: "08:31",
        max: "08:44",
      }),
      createTimeGrid({
        granularity: "minute",
        minuteStep: 15,
        min: "08:31",
        max: "08:45",
      }),
      createTimeGrid({
        granularity: "hour",
        hourStep: 3,
        min: "01:00",
        max: "02:59",
      }),
      createTimeGrid({
        granularity: "hour",
        hourStep: 3,
        min: "01:00",
        max: "03:00",
      }),
      // Minute/second carry across hour boundary
      createTimeGrid({
        granularity: "second",
        hourStep: 2,
        minuteStep: 25,
        secondStep: 40,
        min: "00:50:41",
        max: "01:59:59",
      }),
      createTimeGrid({
        granularity: "second",
        hourStep: 2,
        minuteStep: 25,
        secondStep: 40,
        min: "00:50:41",
        max: "02:00:00",
      }),
      // Non-divisor steps (7, 13, 17, 25, 45)
      createTimeGrid({
        granularity: "second",
        hourStep: 7,
        minuteStep: 17,
        secondStep: 29,
        min: "06:55:30",
        max: "14:16:28",
      }),
      // Overnight windows: empty evening + valid morning, valid evening + empty morning, both empty, both valid
      createTimeGrid({
        granularity: "minute",
        minuteStep: 30,
        min: "23:31",
        max: "00:15",
      }),
      createTimeGrid({
        granularity: "minute",
        minuteStep: 30,
        min: "23:31",
        max: "00:00",
      }),
      createTimeGrid({
        granularity: "hour",
        hourStep: 4,
        min: "21:00",
        max: "03:59",
      }),
      createTimeGrid({
        granularity: "hour",
        hourStep: 4,
        min: "21:00",
        max: "20:00",
      }),
      createTimeGrid({
        granularity: "second",
        hourStep: 5,
        minuteStep: 20,
        secondStep: 35,
        min: "20:40:36",
        max: "00:19:59",
      }),
      // Exact point window
      createTimeGrid({
        granularity: "minute",
        minuteStep: 15,
        min: "12:15",
        max: "12:15",
      }),
      createTimeGrid({
        granularity: "minute",
        minuteStep: 15,
        min: "12:10",
        max: "12:10",
      }),
      // Step >= 60 or >= 24 (only 0 allowed)
      createTimeGrid({
        granularity: "minute",
        hourStep: 24,
        minuteStep: 60,
        min: "00:00",
        max: "23:59",
      }),
      createTimeGrid({
        granularity: "minute",
        hourStep: 24,
        minuteStep: 60,
        min: "01:00",
        max: "23:59",
      }),
    ]

    const filters: ReadonlyArray<TimeGridFilter | undefined> = [
      undefined,
      { period: "am" },
      { period: "pm" },
      { hour: 0 },
      { hour: 8 },
      { hour: 12 },
      { hour: 14 },
      { hour: 20 },
      { hour: 23 },
      { minute: 0 },
      { minute: 15 },
      { minute: 30 },
      { minute: 50 },
      { hour: 8, minute: 45 },
      { hour: 0, minute: 0, second: 0 },
      { second: 29 },
      { second: 35 },
    ]

    for (const grid of grids) {
      for (const filter of filters) {
        const expected = bruteForceOracle(grid, filter)
        expect(
          hasEnabledTime(grid, filter),
          `hasEnabledTime mismatch for min=${grid.minSeconds}, max=${grid.maxSeconds}, steps=${grid.hourStep}/${grid.minuteStep}/${grid.secondStep}, filter=${JSON.stringify(filter)}`,
        ).toBe(expected.hasEnabled)
        expect(firstEnabledTime(grid, filter)).toEqual(expected.first)
        expect(lastEnabledTime(grid, filter)).toEqual(expected.last)
      }
    }
  })

  it("handles custom isTimeDisabled predicates and computes exact O(1) countGridTimes", () => {
    const grid = createTimeGrid({
      min: "09:00",
      max: "10:00",
      minuteStep: 15,
      isTimeDisabled: (_parts, value) => value === "09:00" || value === "10:00",
    })
    expect(countGridTimes(grid)).toBe(5)
    expect(hasEnabledTime(grid)).toBe(true)
    expect(firstEnabledTime(grid)).toEqual({ hour: 9, minute: 15, second: 0 })
    expect(lastEnabledTime(grid)).toEqual({ hour: 9, minute: 45, second: 0 })
    expect(hasEnabledTime(grid, { hour: 10 })).toBe(false)

    const allDisabled = createTimeGrid({
      min: "09:00",
      max: "09:30",
      minuteStep: 15,
      isTimeDisabled: () => true,
    })
    expect(hasEnabledTime(allDisabled)).toBe(false)
    expect(firstEnabledTime(allDisabled)).toBeNull()
    expect(lastEnabledTime(allDisabled)).toBeNull()

    const fullSecondGrid = createTimeGrid({ granularity: "second" })
    expect(countGridTimes(fullSecondGrid)).toBe(86_400)
    expect(timePartsToSeconds(firstEnabledTime(fullSecondGrid)!)).toBe(0)
    expect(timePartsToSeconds(lastEnabledTime(fullSecondGrid)!)).toBe(86_399)
  })
})

function bruteForceNearestEnabled(
  grid: TimeGrid,
  target: TimeParts,
  filter?: TimeGridFilter,
): TimeParts | null {
  const targetSec = timePartsToSeconds(target)
  let bestParts: TimeParts | null = null
  let bestDist = Number.POSITIVE_INFINITY
  let bestOffset = Number.POSITIVE_INFINITY

  const orderedSeconds: number[] = []
  if (grid.isOvernight) {
    for (let s = grid.minSeconds; s < SECONDS_PER_DAY; s += 1) {
      orderedSeconds.push(s)
    }
    for (let s = 0; s <= grid.maxSeconds; s += 1) {
      orderedSeconds.push(s)
    }
  } else {
    for (let s = grid.minSeconds; s <= grid.maxSeconds; s += 1) {
      orderedSeconds.push(s)
    }
  }

  for (let offset = 0; offset < orderedSeconds.length; offset += 1) {
    const sec = orderedSeconds[offset]
    const parts = secondsToTimeParts(sec)
    if (!isTimeOnGrid(grid, parts)) continue
    if (filter?.period === "am" && parts.hour >= 12) continue
    if (filter?.period === "pm" && parts.hour < 12) continue
    if (filter?.hour !== undefined && parts.hour !== filter.hour) continue
    if (filter?.minute !== undefined && parts.minute !== filter.minute) continue
    if (filter?.second !== undefined && parts.second !== filter.second) continue
    if (
      grid.isTimeDisabled !== undefined &&
      grid.isTimeDisabled(parts, formatTimeValue(parts, grid.granularity))
    ) {
      continue
    }
    const linear = Math.abs(sec - targetSec)
    const dist = grid.isOvernight
      ? Math.min(linear, SECONDS_PER_DAY - linear)
      : linear
    if (dist < bestDist || (dist === bestDist && offset < bestOffset)) {
      bestDist = dist
      bestOffset = offset
      bestParts = parts
    }
  }

  return bestParts
}

describe("TimeGrid nearestEnabledTime, stepEnabledTime, resolveColumnPick, and enumerateGridTimes", () => {
  it("breaks ties to earlier time in daytime windows and uses circular mod 86,400 s distance breaking ties to min in overnight windows", () => {
    const daytime = createTimeGrid({
      min: "09:00",
      max: "17:00",
      minuteStep: 30,
    })
    // Midpoint between 09:00 and 09:30 -> ties break earlier (09:00)
    expect(
      nearestEnabledTime(daytime, { hour: 9, minute: 15, second: 0 }),
    ).toEqual({ hour: 9, minute: 0, second: 0 })
    // Closer to 09:30 -> 09:30
    expect(
      nearestEnabledTime(daytime, { hour: 9, minute: 16, second: 0 }),
    ).toEqual({ hour: 9, minute: 30, second: 0 })
    // Out of bounds clamps to nearest boundary
    expect(
      nearestEnabledTime(daytime, { hour: 7, minute: 0, second: 0 }),
    ).toEqual({ hour: 9, minute: 0, second: 0 })
    expect(
      nearestEnabledTime(daytime, { hour: 23, minute: 0, second: 0 }),
    ).toEqual({ hour: 17, minute: 0, second: 0 })

    const overnight = createTimeGrid({
      min: "22:00",
      max: "02:00",
      minuteStep: 30,
    })
    // 12:00 is equidistant (10 h) from 22:00 (min) and 02:00 (max) -> breaks tie to min (22:00)
    expect(
      nearestEnabledTime(overnight, { hour: 12, minute: 0, second: 0 }),
    ).toEqual({ hour: 22, minute: 0, second: 0 })
    // 11:00 is 9 h from 02:00 vs 11 h from 22:00 -> 02:00
    expect(
      nearestEnabledTime(overnight, { hour: 11, minute: 0, second: 0 }),
    ).toEqual({ hour: 2, minute: 0, second: 0 })
    // 13:00 is 9 h from 22:00 vs 11 h from 02:00 -> 22:00
    expect(
      nearestEnabledTime(overnight, { hour: 13, minute: 0, second: 0 }),
    ).toEqual({ hour: 22, minute: 0, second: 0 })
    // 23:45 is equidistant (15 min) from 23:30 and 00:00 -> closer to min (23:30)
    expect(
      nearestEnabledTime(overnight, { hour: 23, minute: 45, second: 0 }),
    ).toEqual({ hour: 23, minute: 30, second: 0 })
    // 23:50 is 10 min from 00:00 across midnight vs 20 min from 23:30 -> 00:00
    expect(
      nearestEnabledTime(overnight, { hour: 23, minute: 50, second: 0 }),
    ).toEqual({ hour: 0, minute: 0, second: 0 })

    // Verify nearestEnabledTime against brute-force oracle across daytime, overnight, stepped, and disabled grids.
    const oracleGrids: readonly TimeGrid[] = [
      daytime,
      overnight,
      createTimeGrid({
        min: "22:15",
        max: "01:45",
        minuteStep: 30,
        isTimeDisabled: (_p, v) => v === "23:30" || v === "00:00",
      }),
      createTimeGrid({
        min: "08:30",
        max: "12:00",
        minuteStep: 20,
        isTimeDisabled: (_p, v) => v === "10:00",
      }),
    ]
    const probeTargets: readonly TimeParts[] = [
      { hour: 0, minute: 0, second: 0 },
      { hour: 0, minute: 15, second: 0 },
      { hour: 1, minute: 50, second: 0 },
      { hour: 9, minute: 15, second: 0 },
      { hour: 10, minute: 0, second: 0 },
      { hour: 11, minute: 30, second: 0 },
      { hour: 12, minute: 0, second: 0 },
      { hour: 22, minute: 10, second: 0 },
      { hour: 23, minute: 45, second: 0 },
      { hour: 23, minute: 59, second: 0 },
    ]
    for (const grid of oracleGrids) {
      for (const target of probeTargets) {
        expect(nearestEnabledTime(grid, target)).toEqual(
          bruteForceNearestEnabled(grid, target),
        )
      }
    }
  })

  it("steps chronologically across daytime, overnight, disabled, off-grid, and looping boundaries", () => {
    const overnight = createTimeGrid({
      min: "23:00",
      max: "01:00",
      minuteStep: 30,
      isTimeDisabled: (_p, v) => v === "00:00",
    })
    // Enabled sequence: 23:00, 23:30, 00:30, 01:00
    expect(stepEnabledTime(overnight, null, 1)).toEqual({
      hour: 23,
      minute: 0,
      second: 0,
    })
    expect(stepEnabledTime(overnight, null, -1)).toEqual({
      hour: 1,
      minute: 0,
      second: 0,
    })
    // Crosses midnight while skipping disabled 00:00
    expect(
      stepEnabledTime(overnight, { hour: 23, minute: 30, second: 0 }, 1),
    ).toEqual({ hour: 0, minute: 30, second: 0 })
    expect(
      stepEnabledTime(overnight, { hour: 0, minute: 30, second: 0 }, -1),
    ).toEqual({ hour: 23, minute: 30, second: 0 })
    // Clamps at endpoints when loop is false (default)
    expect(
      stepEnabledTime(overnight, { hour: 1, minute: 0, second: 0 }, 1),
    ).toEqual({ hour: 1, minute: 0, second: 0 })
    expect(
      stepEnabledTime(overnight, { hour: 23, minute: 0, second: 0 }, -1),
    ).toEqual({ hour: 23, minute: 0, second: 0 })
    // Wraps when loop is true
    expect(
      stepEnabledTime(overnight, { hour: 1, minute: 0, second: 0 }, 1, {
        loop: true,
      }),
    ).toEqual({ hour: 23, minute: 0, second: 0 })
    expect(
      stepEnabledTime(overnight, { hour: 23, minute: 0, second: 0 }, -1, {
        loop: true,
      }),
    ).toEqual({ hour: 1, minute: 0, second: 0 })
    // Multi-step jump & off-grid start
    expect(
      stepEnabledTime(overnight, { hour: 23, minute: 0, second: 0 }, 2),
    ).toEqual({ hour: 0, minute: 30, second: 0 })
    expect(
      stepEnabledTime(overnight, { hour: 23, minute: 10, second: 0 }, 1),
    ).toEqual({ hour: 23, minute: 30, second: 0 })
    expect(
      stepEnabledTime(overnight, { hour: 23, minute: 10, second: 0 }, -1),
    ).toEqual({ hour: 23, minute: 0, second: 0 })
  })

  it("resolves column picks with ColumnGoal intent preservation and null seeding", () => {
    const grid = createTimeGrid({
      min: "08:30",
      max: "17:15",
      minuteStep: 15,
    })

    // First pick from null seeds unset fields to 0 then snaps via nearestEnabledTime
    expect(resolveColumnPick(grid, null, { column: "hour", value: 8 })).toEqual(
      { hour: 8, minute: 30, second: 0 },
    )
    expect(
      resolveColumnPick(grid, null, { column: "minute", value: 15 }),
    ).toEqual({ hour: 9, minute: 15, second: 0 })
    expect(
      resolveColumnPick(grid, null, { column: "period", value: "pm" }),
    ).toEqual({ hour: 12, minute: 0, second: 0 })

    // Preserves ColumnGoal minute when moving through constrained hour 08 and back to 09
    let current: TimeParts | null = { hour: 9, minute: 0, second: 0 }
    let goal: ColumnGoal = {
      hour: 9,
      hour12: 9,
      minute: 0,
      second: 0,
      period: "am",
    }

    current = resolveColumnPick(
      grid,
      current,
      { column: "hour", value: 8 },
      goal,
    )
    goal = updateColumnGoal(goal, { column: "hour", value: 8 }, current)
    expect(current).toEqual({ hour: 8, minute: 30, second: 0 })
    expect(goal.minute).toBe(0)

    current = resolveColumnPick(
      grid,
      current,
      { column: "hour", value: 9 },
      goal,
    )
    goal = updateColumnGoal(goal, { column: "hour", value: 9 }, current)
    expect(current).toEqual({ hour: 9, minute: 0, second: 0 })

    // Switching AM -> PM snaps 9 PM to 17:15, then PM -> AM restores 09:00 via ColumnGoal
    current = resolveColumnPick(
      grid,
      current,
      { column: "period", value: "pm" },
      goal,
    )
    goal = updateColumnGoal(goal, { column: "period", value: "pm" }, current)
    expect(current).toEqual({ hour: 17, minute: 15, second: 0 })

    current = resolveColumnPick(
      grid,
      current,
      { column: "period", value: "am" },
      goal,
    )
    expect(current).toEqual({ hour: 9, minute: 0, second: 0 })

    // Disabled hour returns null
    expect(
      resolveColumnPick(grid, current, { column: "hour", value: 20 }, goal),
    ).toBeNull()
  })

  it("enumerates grid times in exact chronological order with isNextDay flags and maxCount cap", () => {
    const overnight = createTimeGrid({
      min: "23:00",
      max: "01:00",
      minuteStep: 30,
      isTimeDisabled: (_p, v) => v === "00:00",
    })

    const all = enumerateGridTimes(overnight)
    expect(all.map((e) => [e.value, e.isNextDay, e.disabled])).toEqual([
      ["23:00", false, false],
      ["23:30", false, false],
      ["00:00", true, true],
      ["00:30", true, false],
      ["01:00", true, false],
    ])

    const enabledOnly = enumerateGridTimes(overnight, {
      includeDisabled: false,
    })
    expect(enabledOnly.map((e) => e.value)).toEqual([
      "23:00",
      "23:30",
      "00:30",
      "01:00",
    ])

    const capped = enumerateGridTimes(overnight, { maxCount: 3 })
    expect(capped.map((e) => e.value)).toEqual(["23:00", "23:30", "00:00"])
    expect(enumerateGridTimes(overnight, { maxCount: 0 })).toEqual([])

    const daytime = createTimeGrid({
      min: "09:00",
      max: "10:00",
      minuteStep: 30,
    })
    expect(
      enumerateGridTimes(daytime).map((e) => [e.value, e.isNextDay]),
    ).toEqual([
      ["09:00", false],
      ["09:30", false],
      ["10:00", false],
    ])
  })

  it("extracts disambiguateBare12HourParts enforcing amEnabled !== pmEnabled and amInWindow !== pmInWindow", async () => {
    const mod = await import("@shadcn-extended/time/grid")
    const afternoonGrid = createTimeGrid({
      min: "13:00",
      max: "17:00",
      minuteStep: 15,
    })
    expect(
      mod.disambiguateBare12HourParts(
        { hour: 2, minute: 30, second: 0 },
        { grid: afternoonGrid },
      ),
    ).toEqual({ hour: 14, minute: 30, second: 0 })

    // When AM is disabled (e.g. DST gap at 02:30) and PM (14:30) is enabled -> picks PM
    const gapGrid = createTimeGrid({
      min: "00:00",
      max: "23:59",
      minuteStep: 15,
      isTimeDisabled: (parts) => parts.hour === 2,
    })
    expect(
      mod.disambiguateBare12HourParts(
        { hour: 2, minute: 30, second: 0 },
        { grid: gapGrid },
      ),
    ).toEqual({ hour: 14, minute: 30, second: 0 })

    // When neither AM nor PM is in window -> returns null
    const narrowGrid = createTimeGrid({
      min: "09:00",
      max: "11:00",
      minuteStep: 15,
    })
    expect(
      mod.disambiguateBare12HourParts(
        { hour: 5, minute: 0, second: 0 },
        { grid: narrowGrid },
      ),
    ).toBeNull()
  })
})
