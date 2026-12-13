import { Time } from "@internationalized/date"
import { expect, it } from "vitest"

import { resolveTimeRange } from "@/components/ui/shadcn-extended/time-range-picker"

it("distinguishes an empty range from either partial selection", () => {
  expect(resolveTimeRange({ start: null, end: null }, {})).toEqual({
    value: null,
  })
  for (const draft of [
    { start: new Time(8), end: null },
    { start: null, end: new Time(8) },
  ]) {
    expect(resolveTimeRange(draft, {}).error).toBeTruthy()
  }
})

it("allows midnight rollover by opt-in or within an overnight window, always in order", () => {
  const shift = { start: new Time(23, 45), end: new Time(1) }
  const window = { minValue: new Time(22), maxValue: new Time(2) }
  expect(resolveTimeRange(shift, {}).error).toBeTruthy()
  expect(resolveTimeRange(shift, { allowOvernight: true })).toEqual({
    value: shift,
  })
  expect(resolveTimeRange(shift, window)).toEqual({ value: shift })
  expect(
    resolveTimeRange(
      { start: shift.end, end: shift.start },
      { ...window, allowOvernight: true },
    ).error,
  ).toBeTruthy()
  expect(
    resolveTimeRange({ ...shift, end: new Time(3) }, window).error,
  ).toBeTruthy()
})

it("treats identical times as zero seconds and compares duration to the second", () => {
  const empty = { start: new Time(9), end: new Time(9) }
  expect(resolveTimeRange(empty, {}).error).toBeTruthy()
  expect(resolveTimeRange(empty, { minDurationSeconds: 0 })).toEqual({
    value: empty,
  })
  const rules = { minDurationSeconds: 15, maxDurationSeconds: 30 }
  expect(
    resolveTimeRange({ ...empty, end: new Time(9, 0, 14) }, rules).error,
  ).toBeTruthy()
  expect(
    resolveTimeRange({ ...empty, end: new Time(9, 0, 15) }, rules).error,
  ).toBeUndefined()
  expect(
    resolveTimeRange({ ...empty, end: new Time(9, 0, 30) }, rules).error,
  ).toBeUndefined()
  expect(
    resolveTimeRange({ ...empty, end: new Time(9, 0, 31) }, rules).error,
  ).toBeTruthy()
})
