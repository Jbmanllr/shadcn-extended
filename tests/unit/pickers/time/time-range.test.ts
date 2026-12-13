import { describe, expect, it, vi } from "vitest"

import {
  createTimeGrid,
  enumerateGridTimes,
  firstEnabledTime,
  hasEnabledTime,
  isTimeEnabled,
  lastEnabledTime,
  nearestEnabledTime,
  stepEnabledTime,
} from "@shadcn-extended/time/grid"
import {
  computeAppliedDurationRange,
  computeStickyDurationTarget,
  createMemoizedRangeFromDisabledChecker,
  createTimeRangeGridSet,
  deriveTimeRangeToGrid,
  evaluateTimeRangeSlotState,
  parseTimeRangeParts,
  resolveTwoClickSlotTransition,
  type TimeRangeValidationRules,
} from "@shadcn-extended/time/range"

describe("@shadcn-extended/time/range hardening", () => {
  const morning = {
    granularity: "second",
    secondStep: 1,
    minKey: "09:00:00",
    maxKey: "09:30:00",
    minDurationSeconds: 3600,
    maxDurationSeconds: 7200,
    allowOvernight: true,
  } as const

  it("rejects all 1,801 starts before scanning a one-second overnight duration gap", () => {
    const isTimeDisabled = vi.fn(() => false)
    const { rules } = createTimeRangeGridSet({ ...morning, isTimeDisabled })
    // Off-window probes never reach the user predicate. Count bound reads
    // on the public descriptor to include those rejected candidates too.
    let boundReads = 0
    const baseGrid = new Proxy(rules.baseGrid, {
      get(grid, key, receiver) {
        if (key === "minSeconds") boundReads++
        return Reflect.get(grid, key, receiver)
      },
    })
    const disabled = createMemoizedRangeFromDisabledChecker({
      ...rules,
      baseGrid,
    })
    const starts = enumerateGridTimes(rules.baseGrid)
    expect(starts).toHaveLength(1801)
    isTimeDisabled.mockClear()
    expect(starts.every((start) => disabled(start.parts))).toBe(true)
    expect(boundReads).toBeLessThan(starts.length * 8)
    expect(isTimeDisabled).not.toHaveBeenCalled()
  })

  it("clips both ends inclusively and honors the disabled next-day endpoint", () => {
    const exact = {
      ...morning,
      minDurationSeconds: 84600,
      maxDurationSeconds: 84600,
    }
    expect(firstEnabledTime(createTimeRangeGridSet(exact).fromGrid)).toEqual({
      hour: 9,
      minute: 30,
      second: 0,
    })
    expect(
      firstEnabledTime(
        createTimeRangeGridSet({ ...exact, allowOvernight: false }).fromGrid,
      ),
    ).toBeNull()
    expect(
      firstEnabledTime(
        createTimeRangeGridSet({
          ...exact,
          isTimeDisabled: (_, key) => key === "09:00:00",
        }).fromGrid,
      ),
    ).toBeNull()
    const sameDay = {
      ...morning,
      minDurationSeconds: 1800,
      maxDurationSeconds: 1800,
    }
    expect(lastEnabledTime(createTimeRangeGridSet(sameDay).fromGrid)).toEqual({
      hour: 9,
      minute: 0,
      second: 0,
    })
  })

  it("searches disjoint portions of a stepped window when the same-day portion is disabled", () => {
    const set = createTimeRangeGridSet({
      ...morning,
      secondStep: 7,
      minuteStep: 13,
      minDurationSeconds: 1,
      maxDurationSeconds: 86399,
      isTimeDisabled: (parts) =>
        parts.minute > 13 || (parts.minute === 13 && parts.second > 0),
    })
    const from = { hour: 9, minute: 13, second: 0 }
    expect(set.isRangeDisabled(from)).toBe(false)
    expect(
      firstEnabledTime(deriveTimeRangeToGrid(set.rules, from, true)),
    ).toBeNull()
    expect(firstEnabledTime(deriveTimeRangeToGrid(set.rules, from))).toEqual({
      hour: 9,
      minute: 0,
      second: 0,
    })
  })

  it("short-circuits impossible range starts in O(1) with zero predicate or grid scans", () => {
    const isTimeDisabled = vi.fn(() => false)
    const baseGrid = createTimeGrid({
      granularity: "second",
      isTimeDisabled,
    })
    const rules: TimeRangeValidationRules = {
      baseGrid,
      minDurationSeconds: 3_600,
      maxDurationSeconds: undefined,
      effectiveAllowOvernight: false,
    }

    const isRangeDisabled = createMemoizedRangeFromDisabledChecker(rules)
    expect(isRangeDisabled({ hour: 23, minute: 59, second: 59 })).toBe(true)
    expect(isRangeDisabled({ hour: 23, minute: 30, second: 0 })).toBe(true)
    expect(isTimeDisabled).toHaveBeenCalledTimes(0)

    const emptyToGrid = deriveTimeRangeToGrid(rules, {
      hour: 23,
      minute: 59,
      second: 59,
    })
    const padStartSpy = vi.spyOn(String.prototype, "padStart")
    try {
      expect(hasEnabledTime(emptyToGrid)).toBe(false)
      expect(firstEnabledTime(emptyToGrid)).toBeNull()
      expect(lastEnabledTime(emptyToGrid)).toBeNull()
      expect(nearestEnabledTime(emptyToGrid, "12:00:00")).toBeNull()
      expect(stepEnabledTime(emptyToGrid, "12:00:00", 1)).toBeNull()
      expect(isTimeEnabled(emptyToGrid, "12:00:00")).toBe(false)
      expect(
        enumerateGridTimes(emptyToGrid, { includeDisabled: false }),
      ).toEqual([])
      expect(padStartSpy).toHaveBeenCalledTimes(0)
    } finally {
      padStartSpy.mockRestore()
    }
    expect(isTimeDisabled).toHaveBeenCalledTimes(0)
  })

  it("picks the closest elapsed duration under Sticky Duration on overnight grids instead of circular clock proximity", () => {
    const overnightAllowed = createTimeRangeGridSet({
      granularity: "minute",
      minuteStep: 50,
      minDurationSeconds: 1,
      allowOvernight: true,
    })
    // Shifting 09:50-10:00 (10m) to from=10:00 seeks 10:10; 10:50 (50m) is much
    // closer in elapsed duration than 09:50 (+1d, 23h50m).
    expect(
      computeStickyDurationTarget(
        overnightAllowed.rules,
        { hour: 10, minute: 0, second: 0 },
        600,
      ),
    ).toEqual({ hour: 10, minute: 50, second: 0 })

    // Crossing midnight picks 00:00 (+10m duration) over 00:50 (+60m duration) when seeking 00:10 (+20m).
    expect(
      computeStickyDurationTarget(
        overnightAllowed.rules,
        { hour: 23, minute: 50, second: 0 },
        1_200,
      ),
    ).toEqual({ hour: 0, minute: 0, second: 0 })

    // Explicit Overnight Window (22:00..21:50) also minimizes elapsed duration, not circular distance.
    const overnightWindow = createTimeRangeGridSet({
      granularity: "minute",
      minuteStep: 50,
      minKey: "22:00",
      maxKey: "21:50",
      minDurationSeconds: 1,
    })
    expect(
      computeStickyDurationTarget(
        overnightWindow.rules,
        { hour: 22, minute: 0, second: 0 },
        600,
      ),
    ).toEqual({ hour: 22, minute: 50, second: 0 })

    // Equal elapsed duration ties break toward the shorter duration (10:00 [0m] over 10:50 [50m]).
    const zeroMinAllowed = createTimeRangeGridSet({
      granularity: "minute",
      minuteStep: 50,
      minDurationSeconds: 0,
      allowOvernight: true,
    })
    expect(
      computeStickyDurationTarget(
        zeroMinAllowed.rules,
        { hour: 10, minute: 0, second: 0 },
        1_500,
      ),
    ).toEqual({ hour: 10, minute: 0, second: 0 })
  })

  it("does not conflate off-grid and on-grid times in createMemoizedRangeFromDisabledChecker regardless of query order", () => {
    const baseGrid = createTimeGrid({
      granularity: "minute",
      minuteStep: 15,
      min: "09:00",
      max: "17:00",
    })
    const rules: TimeRangeValidationRules = {
      baseGrid,
      minDurationSeconds: 900,
      maxDurationSeconds: undefined,
      effectiveAllowOvernight: false,
    }

    // Order 1: off-grid first must NOT poison on-grid 09:00 as disabled
    const checkerOffFirst = createMemoizedRangeFromDisabledChecker(rules)
    expect(checkerOffFirst({ hour: 9, minute: 0, second: 1 })).toBe(true)
    expect(checkerOffFirst({ hour: 9, minute: 0, second: 0 })).toBe(false)

    // Order 2: on-grid first must NOT report off-grid 09:00:01 as enabled
    const checkerOnFirst = createMemoizedRangeFromDisabledChecker(rules)
    expect(checkerOnFirst({ hour: 9, minute: 0, second: 0 })).toBe(false)
    expect(checkerOnFirst({ hour: 9, minute: 0, second: 1 })).toBe(true)

    // Hour-granularity grid: 09:30:00 (off-grid) vs 09:00:00 (on-grid)
    const hourRules: TimeRangeValidationRules = {
      baseGrid: createTimeGrid({
        granularity: "hour",
        min: "09:00",
        max: "17:00",
      }),
      minDurationSeconds: 3_600,
      maxDurationSeconds: undefined,
      effectiveAllowOvernight: false,
    }
    const hourChecker = createMemoizedRangeFromDisabledChecker(hourRules)
    expect(hourChecker({ hour: 9, minute: 30, second: 0 })).toBe(true)
    expect(hourChecker({ hour: 9, minute: 0, second: 0 })).toBe(false)
  })

  it("returns an all-disabled grid from deriveTimeRangeToGrid when fromParts lies outside a same-day baseGrid window", () => {
    const baseGrid = createTimeGrid({
      granularity: "minute",
      minuteStep: 15,
      min: "09:00",
      max: "17:00",
    })
    const sameDayRules: TimeRangeValidationRules = {
      baseGrid,
      minDurationSeconds: 900,
      maxDurationSeconds: undefined,
      effectiveAllowOvernight: false,
    }
    const derivedSameDay = deriveTimeRangeToGrid(sameDayRules, {
      hour: 7,
      minute: 0,
      second: 0,
    })
    expect(hasEnabledTime(derivedSameDay)).toBe(false)
    expect(isTimeEnabled(derivedSameDay, "07:15")).toBe(false)
    expect(isTimeEnabled(derivedSameDay, "09:00")).toBe(false)

    const overnightAllowedRules: TimeRangeValidationRules = {
      ...sameDayRules,
      effectiveAllowOvernight: true,
    }
    const derivedOvernight = deriveTimeRangeToGrid(overnightAllowedRules, {
      hour: 7,
      minute: 0,
      second: 0,
    })
    expect(hasEnabledTime(derivedOvernight)).toBe(false)
    expect(isTimeEnabled(derivedOvernight, "09:00")).toBe(false)
  })

  it("allows zero-duration presets in computeAppliedDurationRange when minDurationSeconds === 0 and rejects them when minDurationSeconds > 0", () => {
    const zeroMinSet = createTimeRangeGridSet({
      granularity: "minute",
      minuteStep: 15,
      minKey: "09:00",
      maxKey: "17:00",
      minDurationSeconds: 0,
    })
    expect(
      computeAppliedDurationRange({
        currentRange: { from: "09:00", to: null },
        durationSeconds: 0,
        rules: zeroMinSet.rules,
        granularity: "minute",
      }),
    ).toEqual({ from: "09:00", to: "09:00" })
    // Negative durations are still rejected even with minDurationSeconds === 0.
    expect(
      computeAppliedDurationRange({
        currentRange: { from: "09:00", to: null },
        durationSeconds: -60,
        rules: zeroMinSet.rules,
        granularity: "minute",
      }),
    ).toBeNull()

    const positiveMinSet = createTimeRangeGridSet({
      granularity: "minute",
      minuteStep: 15,
      minKey: "09:00",
      maxKey: "17:00",
      minDurationSeconds: 1,
    })
    expect(
      computeAppliedDurationRange({
        currentRange: { from: "09:00", to: null },
        durationSeconds: 0,
        rules: positiveMinSet.rules,
        granularity: "minute",
      }),
    ).toBeNull()
  })

  it("restarts within an overnight window only when the earlier slot can start a range", () => {
    const { rules, isRangeDisabled } = createTimeRangeGridSet({
      granularity: "minute",
      minuteStep: 30,
      minKey: "22:00",
      maxKey: "03:00",
      allowOvernight: true,
      minDurationSeconds: 3600,
    })
    const currentRange = { from: "01:00", to: null }
    const select = (clickedValue: string) =>
      resolveTwoClickSlotTransition({
        currentRange,
        clickedValue,
        rules,
        isRangeDisabled,
      })

    expect(select("23:00")).toEqual({
      handled: true,
      nextRange: { from: "23:00", to: null },
      completed: false,
      resetStickyDuration: false,
    })
    // An end can be valid even when it cannot start another full range.
    expect(select("02:30")).toEqual({
      handled: true,
      nextRange: { from: "01:00", to: "02:30" },
      completed: true,
      resetStickyDuration: false,
    })
    expect(
      resolveTwoClickSlotTransition({
        currentRange: { from: "03:00", to: null },
        clickedValue: "02:30",
        rules,
        isRangeDisabled,
      }),
    ).toEqual({
      handled: false,
      nextRange: { from: "03:00", to: null },
      completed: false,
      resetStickyDuration: false,
    })
  })

  it("handles malformed controlled from without throwing and compares equivalent wall-time spellings in slot transitions and slot state", () => {
    const set = createTimeRangeGridSet({
      granularity: "minute",
      minuteStep: 30,
      minKey: "09:00",
      maxKey: "12:00",
      minDurationSeconds: 1_800,
    })

    // Malformed controlled from must not throw; clicking an enabled slot starts a fresh partial range.
    expect(
      resolveTwoClickSlotTransition({
        currentRange: { from: "invalid", to: null },
        clickedValue: "09:00",
        rules: set.rules,
        isRangeDisabled: set.isRangeDisabled,
      }),
    ).toEqual({
      handled: true,
      nextRange: { from: "09:00", to: null },
      completed: false,
      resetStickyDuration: true,
    })

    // Equivalent spelling ("09:00:00" vs minute slot "09:00") triggers same-slot clear when minDuration > 0.
    expect(
      resolveTwoClickSlotTransition({
        currentRange: { from: "09:00:00", to: null },
        clickedValue: "09:00",
        rules: set.rules,
        isRangeDisabled: set.isRangeDisabled,
      }),
    ).toEqual({
      handled: true,
      nextRange: null,
      completed: false,
      resetStickyDuration: false,
    })

    // Equivalent spelling completes zero-duration range when minDurationSeconds === 0.
    const zeroSet = createTimeRangeGridSet({
      granularity: "minute",
      minuteStep: 30,
      minKey: "09:00",
      maxKey: "12:00",
      minDurationSeconds: 0,
    })
    expect(
      resolveTwoClickSlotTransition({
        currentRange: { from: "09:00:00", to: null },
        clickedValue: "09:00",
        rules: zeroSet.rules,
        isRangeDisabled: zeroSet.isRangeDisabled,
      }),
    ).toEqual({
      handled: true,
      nextRange: { from: "09:00", to: "09:00" },
      completed: true,
      resetStickyDuration: false,
    })

    // evaluateTimeRangeSlotState matches equivalent spellings for isRangeStart / isRangeEnd / ariaPressed.
    const completeRange = { from: "09:00:00", to: "11:00:00" }
    const completeParts = parseTimeRangeParts(completeRange)
    const derivedTo = deriveTimeRangeToGrid(
      set.rules,
      completeParts?.from ?? null,
    )
    const startState = evaluateTimeRangeSlotState({
      value: "09:00",
      parts: { hour: 9, minute: 0, second: 0 },
      entryIsNextDay: false,
      range: completeRange,
      rangeParts: completeParts,
      isOvernight: false,
      derivedToGrid: derivedTo,
      rules: set.rules,
      isRangeDisabled: set.isRangeDisabled,
      mode: "standalone",
    })
    expect(startState.isRangeStart).toBe(true)
    expect(startState.selected).toBe(true)
    expect(startState.ariaPressed).toBe(true)

    const endState = evaluateTimeRangeSlotState({
      value: "11:00",
      parts: { hour: 11, minute: 0, second: 0 },
      entryIsNextDay: false,
      range: completeRange,
      rangeParts: completeParts,
      isOvernight: false,
      derivedToGrid: derivedTo,
      rules: set.rules,
      isRangeDisabled: set.isRangeDisabled,
      mode: "standalone",
    })
    expect(endState.isRangeEnd).toBe(true)
    expect(endState.selected).toBe(true)
    expect(endState.ariaPressed).toBe(true)

    // Open-start with equivalent spelling on an unreachable tail slot still allows same-slot deselect (derivedDisabled: false).
    const tailRange = { from: "12:00:00", to: null }
    const tailParts = parseTimeRangeParts(tailRange)
    const tailState = evaluateTimeRangeSlotState({
      value: "12:00",
      parts: { hour: 12, minute: 0, second: 0 },
      entryIsNextDay: false,
      range: tailRange,
      rangeParts: tailParts,
      isOvernight: false,
      derivedToGrid: deriveTimeRangeToGrid(set.rules, tailParts?.from ?? null),
      rules: set.rules,
      isRangeDisabled: set.isRangeDisabled,
      mode: "standalone",
    })
    expect(tailState.isRangeStart).toBe(true)
    expect(tailState.derivedDisabled).toBe(false)
  })

  it("marks base-disabled slots as derivedDisabled with null durationSeconds and keeps strict parity with resolveTwoClickSlotTransition", () => {
    const set = createTimeRangeGridSet({
      granularity: "minute",
      minuteStep: 60,
      minKey: "09:00",
      maxKey: "15:00",
      minDurationSeconds: 3_600,
      maxDurationSeconds: 7_200,
      isTimeDisabled: (parts) => parts.hour === 11,
    })

    const allEntries = enumerateGridTimes(set.baseGrid, {
      includeDisabled: true,
    })
    const openFroms = ["09:00", "10:00", "11:00", "14:00", "15:00"]
    for (const from of openFroms) {
      const range = { from, to: null }
      const rangeParts = parseTimeRangeParts(range)
      const derivedToGrid = deriveTimeRangeToGrid(
        set.rules,
        rangeParts?.from ?? null,
      )
      for (const entry of allEntries) {
        const standaloneState = evaluateTimeRangeSlotState({
          value: entry.value,
          parts: entry.parts,
          entryIsNextDay: entry.isNextDay,
          range,
          rangeParts,
          isOvernight: false,
          derivedToGrid,
          rules: set.rules,
          isRangeDisabled: set.isRangeDisabled,
          mode: "standalone",
        })
        const transition = resolveTwoClickSlotTransition({
          currentRange: range,
          clickedValue: entry.value,
          rules: set.rules,
          isRangeDisabled: set.isRangeDisabled,
        })
        expect(
          standaloneState.derivedDisabled,
          `parity mismatch for from=${from}, slot=${entry.value}`,
        ).toBe(!transition.handled)

        if (entry.disabled) {
          expect(standaloneState.derivedDisabled).toBe(true)
          expect(standaloneState.durationSeconds).toBeNull()

          const toState = evaluateTimeRangeSlotState({
            value: entry.value,
            parts: entry.parts,
            entryIsNextDay: entry.isNextDay,
            range,
            rangeParts,
            isOvernight: false,
            derivedToGrid,
            rules: set.rules,
            isRangeDisabled: set.isRangeDisabled,
            mode: "to",
          })
          expect(toState.derivedDisabled).toBe(true)
          expect(toState.durationSeconds).toBeNull()
        }
      }
    }
  })
})
