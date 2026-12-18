import { Time } from "@internationalized/date"
import { expect, it } from "vitest"

import {
  isTimeAllowed,
  timeOptions,
} from "@/components/ui/shadcn-extended/time-picker-model"

it("anchors the step at the start of the overnight window", () => {
  const rules = {
    minValue: new Time(23, 45),
    maxValue: new Time(1),
    minuteStep: 30,
  }
  expect(timeOptions(rules)).toEqual([
    new Time(23, 45),
    new Time(0, 15),
    new Time(0, 45),
  ])
  expect(isTimeAllowed(new Time(0, 15), rules)).toBe(true)
  expect(isTimeAllowed(new Time(0, 30), rules)).toBe(false)
  expect(isTimeAllowed(new Time(1, 15), rules)).toBe(false)
})

it("keeps unavailable choices visible and validates the same times for direct entry", () => {
  const rules = {
    minValue: new Time(9),
    maxValue: new Time(10),
    minuteStep: 30,
    isTimeUnavailable: (time: Time) => time.hour === 9 && time.minute === 30,
  }
  expect(timeOptions(rules).map((time) => isTimeAllowed(time, rules))).toEqual([
    true,
    false,
    true,
  ])
  expect(isTimeAllowed(new Time(8, 30), rules)).toBe(false)
  expect(isTimeAllowed(new Time(9, 0, 1), rules)).toBe(false)
})

it("keeps default slot spacing independent of keyboard precision", () => {
  expect(timeOptions({ granularity: "hour" })).toHaveLength(24)
  expect(timeOptions({ minValue: new Time(18, 30) }).at(-1)).toEqual(
    new Time(23, 45),
  )
  expect(isTimeAllowed(new Time(12, 3), {})).toBe(true)
  expect(
    timeOptions({ minValue: new Time(12), maxValue: new Time(12) }),
  ).toEqual([new Time(12)])
})

it.each([0, -5, Infinity, 1.5, NaN])(
  "rejects an invalid interval of %s minutes",
  (minuteStep) => {
    expect(timeOptions({ minuteStep })).toEqual([])
    expect(isTimeAllowed(new Time(10), { minuteStep })).toBe(false)
  },
)

it("offers distinct whole hours when a slot interval falls below the visible precision", () => {
  const limits = {
    granularity: "hour" as const,
    minValue: new Time(22, 30),
    maxValue: new Time(1),
  }
  expect(timeOptions(limits)).toEqual([new Time(23), new Time(0), new Time(1)])
  expect(timeOptions({ ...limits, minuteStep: 30 })).toEqual([
    new Time(23),
    new Time(0),
    new Time(1),
  ])
  expect(timeOptions({ ...limits, minuteStep: 45 })).toEqual([new Time(0)])
})
