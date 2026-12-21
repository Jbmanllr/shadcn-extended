import { Time } from "@internationalized/date"
import { describe, expect, it, vi } from "vitest"

import {
  buildTimeWheelModel,
  compileTimeConstraint,
  createWheelFormatters,
  isTimeAllowed,
  timeOptions,
  timeToMs,
  type TimeConstraint,
  type TimeWheelModel,
  type WheelColumnKind,
} from "@/components/ui/shadcn-extended/time-picker-model"

function buildModel({
  value,
  rules,
  locale,
  locked = false,
}: {
  readonly value: Time | null
  readonly rules: TimeConstraint
  readonly locale: string
  readonly locked?: boolean
}): TimeWheelModel {
  const formatters = createWheelFormatters(rules.hourCycle, locale)
  const compiled = compileTimeConstraint(rules)
  return buildTimeWheelModel({ value, compiled, formatters, locked })
}

function getColumn(model: TimeWheelModel, column: WheelColumnKind) {
  const found = model.columns.find((spec) => spec.column === column)
  expect(found, `Missing column "${column}"`).toBeDefined()
  return found!
}

function isOptionDisabled(
  model: TimeWheelModel,
  column: WheelColumnKind,
  key: string,
) {
  const opt = getColumn(model, column).options.find((item) => item.key === key)
  expect(opt, `Missing option ${column}:${key}`).toBeDefined()
  return opt!.disabled
}

describe("time-picker-model pure Wall Time constraint engine", () => {
  it("handles step-anchored granularity=second when minValue has non-zero seconds across hours and overnight windows", () => {
    const model = buildModel({
      value: new Time(9, 15, 30),
      locale: "en-GB",
      rules: {
        hourCycle: 24,
        granularity: "second",
        minValue: new Time(9, 15, 30),
        maxValue: new Time(12, 0, 0),
        minuteStep: 15,
      },
    })

    expect(isOptionDisabled(model, "hour", "8")).toBe(true)
    expect(isOptionDisabled(model, "hour", "9")).toBe(false)
    expect(isOptionDisabled(model, "hour", "10")).toBe(false)
    expect(isOptionDisabled(model, "hour", "11")).toBe(false)
    // 12:00:30 exceeds maxValue 12:00:00.
    expect(isOptionDisabled(model, "hour", "12")).toBe(true)

    expect(isOptionDisabled(model, "minute", "0")).toBe(true)
    expect(isOptionDisabled(model, "minute", "15")).toBe(false)
    expect(isOptionDisabled(model, "minute", "30")).toBe(false)
    expect(isOptionDisabled(model, "minute", "45")).toBe(false)

    // Only second 30 is valid on the step anchor.
    expect(isOptionDisabled(model, "second", "0")).toBe(true)
    expect(isOptionDisabled(model, "second", "30")).toBe(false)
    expect(isOptionDisabled(model, "second", "59")).toBe(true)

    expect(model.resolvePick("hour", "10")).toEqual(new Time(10, 15, 30))

    // Overnight window with non-divisor minuteStep=7 and non-zero anchor second:
    // 23:55:30 + 7m = 00:02:30, + 14m = 00:09:30, + 21m = 00:16:30.
    const overnight = buildModel({
      value: null,
      locale: "en-GB",
      rules: {
        hourCycle: 24,
        granularity: "second",
        minValue: new Time(23, 55, 30),
        maxValue: new Time(0, 20, 0),
        minuteStep: 7,
      },
    })
    expect(overnight.resolvePick("hour", "23")).toEqual(new Time(23, 55, 30))
    expect(isOptionDisabled(overnight, "hour", "23")).toBe(false)
    expect(isOptionDisabled(overnight, "hour", "0")).toBe(false)
    expect(isOptionDisabled(overnight, "hour", "1")).toBe(true)
    expect(overnight.resolvePick("hour", "0")).toEqual(new Time(0, 16, 30))
  })

  it("preserves step anchor from minValue when allowedIntervals narrows the effective window", () => {
    // Grid is anchored at 09:15 (:15 and :45), while allowedIntervals narrows to [10:00, 11:00].
    const rules: TimeConstraint = {
      hourCycle: 24,
      granularity: "minute",
      minValue: new Time(9, 15),
      maxValue: new Time(17, 0),
      minuteStep: 30,
      allowedIntervals: [
        {
          startMs: timeToMs(new Time(10, 0)),
          endMs: timeToMs(new Time(11, 0)),
        },
      ],
    }

    expect(isTimeAllowed(new Time(10, 0), rules)).toBe(false)
    expect(isTimeAllowed(new Time(10, 15), rules)).toBe(true)
    expect(isTimeAllowed(new Time(10, 30), rules)).toBe(false)
    expect(isTimeAllowed(new Time(10, 45), rules)).toBe(true)
    expect(isTimeAllowed(new Time(11, 15), rules)).toBe(false)

    const model = buildModel({ value: null, locale: "en-GB", rules })
    expect(model.resolvePick("hour", "10")).toEqual(new Time(10, 15))
    expect(isOptionDisabled(model, "hour", "9")).toBe(true)
    expect(isOptionDisabled(model, "hour", "10")).toBe(false)
    expect(isOptionDisabled(model, "hour", "11")).toBe(true)
    expect(model.resolvePick("minute", "45")).toEqual(new Time(10, 45))
  })

  it("computes fallback time once and breaks nearest-allowed ties in favor of the earlier time", () => {
    const unavailable = vi.fn(
      (time: Time) => time.hour === 10 && time.minute === 30,
    )
    const model = buildModel({
      value: null,
      locale: "en-GB",
      rules: {
        hourCycle: 24,
        granularity: "minute",
        minValue: new Time(10, 0),
        maxValue: new Time(11, 0),
        minuteStep: 15,
        isTimeUnavailable: unavailable,
      },
    })

    const callsAfterBuild = unavailable.mock.calls.length
    // Resolving picks from null reuses the precomputed 10:00 fallback without rescanning.
    expect(model.resolvePick("hour", "10")).toEqual(new Time(10, 0))
    expect(model.resolvePick("hour", "11")).toEqual(new Time(11, 0))
    expect(unavailable.mock.calls.length - callsAfterBuild).toBeLessThanOrEqual(
      3,
    )

    // Exact tie: target 10:30 (unavailable), both 10:15 and 10:45 are 15m away -> earlier (10:15) wins.
    const tieModel = buildModel({
      value: new Time(11, 30),
      locale: "en-GB",
      rules: {
        hourCycle: 24,
        granularity: "minute",
        minValue: new Time(10, 0),
        maxValue: new Time(12, 0),
        minuteStep: 15,
        isTimeUnavailable: (time) => time.hour === 10 && time.minute === 30,
      },
    })
    expect(tieModel.resolvePick("hour", "10")).toEqual(new Time(10, 15))
  })

  it("prunes out-of-window hours before invoking isTimeUnavailable under granularity=second", () => {
    const unavailable = vi.fn((_time: Time) => false)
    const model = buildModel({
      value: new Time(15, 0, 0),
      locale: "en-GB",
      rules: {
        hourCycle: 24,
        granularity: "second",
        minValue: new Time(8, 0, 0),
        maxValue: new Time(20, 0, 0),
        allowedIntervals: [
          {
            startMs: timeToMs(new Time(15, 0, 0)),
            endMs: timeToMs(new Time(15, 59, 59)),
          },
        ],
        isTimeUnavailable: unavailable,
      },
    })

    expect(isOptionDisabled(model, "hour", "14")).toBe(true)
    expect(isOptionDisabled(model, "hour", "15")).toBe(false)
    expect(isOptionDisabled(model, "hour", "16")).toBe(true)
    // Out-of-window hours (0..14, 16..23) never invoke isTimeUnavailable:
    // 1 call for hour 15 + 60 calls for minutes + 60 calls for seconds = 121.
    expect(unavailable.mock.calls.length).toBeLessThan(200)
  })

  it("reuses one compiled constraint across locales, hour cycles, and value transitions", () => {
    const compiled = compileTimeConstraint({
      granularity: "minute",
      minValue: new Time(9, 0),
      maxValue: new Time(17, 0),
      minuteStep: 30,
    })
    const formatters12 = createWheelFormatters(12, "en-US")
    const formatters24 = createWheelFormatters(24, "en-GB")

    const amModel = buildTimeWheelModel({
      value: new Time(9, 30),
      compiled,
      formatters: formatters12,
    })
    expect(amModel.columns.map((c) => c.column)).toEqual([
      "hour",
      "minute",
      "period",
    ])
    const pmPick = amModel.resolvePick("period", "pm")
    expect(pmPick).toEqual(new Time(17, 0))

    const model24 = buildTimeWheelModel({
      value: pmPick,
      compiled,
      formatters: formatters24,
    })
    expect(model24.columns.map((c) => c.column)).toEqual(["hour", "minute"])
    expect(getColumn(model24, "hour").selectedKey).toBe("17")
    expect(getColumn(model24, "minute").selectedKey).toBe("0")
    expect(isOptionDisabled(model24, "minute", "30")).toBe(true)
  })

  it("handles hour granularity with stepped overnight windows, locale meridiem ordering, and empty intervals", () => {
    // Overnight 22:30..01:00 with minuteStep=45 and granularity="hour": only 00:00 is allowed (90m elapsed).
    const hourStepped = buildModel({
      value: null,
      locale: "en-GB",
      rules: {
        hourCycle: 24,
        granularity: "hour",
        minValue: new Time(22, 30),
        maxValue: new Time(1, 0),
        minuteStep: 45,
      },
    })
    expect(hourStepped.resolvePick("hour", "0")).toEqual(new Time(0, 0))
    expect(isOptionDisabled(hourStepped, "hour", "23")).toBe(true)
    expect(isOptionDisabled(hourStepped, "hour", "0")).toBe(false)
    expect(isOptionDisabled(hourStepped, "hour", "1")).toBe(true)

    // Locale period ordering: ko-KR puts period before hour; en-US puts period last.
    const ko = buildModel({
      value: new Time(9, 30),
      locale: "ko-KR",
      rules: { hourCycle: 12 },
    })
    expect(ko.columns.map((c) => c.column)).toEqual([
      "period",
      "hour",
      "minute",
    ])
    const us = buildModel({
      value: new Time(9, 30),
      locale: "en-US",
      rules: { hourCycle: 12 },
    })
    expect(us.columns.map((c) => c.column)).toEqual([
      "hour",
      "minute",
      "period",
    ])

    // Empty allowedIntervals disables all options with zero isTimeUnavailable calls.
    const spy = vi.fn((_time: Time) => false)
    const empty = buildModel({
      value: null,
      locale: "en-GB",
      rules: {
        hourCycle: 24,
        granularity: "second",
        allowedIntervals: [],
        isTimeUnavailable: spy,
      },
    })
    expect(empty.resolvePick("hour", "0")).toBeNull()
    expect(getColumn(empty, "hour").options.every((opt) => opt.disabled)).toBe(
      true,
    )
    expect(spy).not.toHaveBeenCalled()
  })

  it("anchors fallback discovery at stepAnchorMs in mid-hour overnight windows in parity with timeOptions[0]", () => {
    const rules: TimeConstraint = {
      hourCycle: 24,
      granularity: "minute",
      minValue: new Time(22, 30),
      maxValue: new Time(22, 15),
      minuteStep: 15,
    }
    const firstOption = timeOptions(rules)[0]
    expect(firstOption).toEqual(new Time(22, 30))

    const model = buildModel({ value: null, locale: "en-GB", rules })
    expect(model.resolvePick("hour", "22")).toEqual(firstOption)
    expect(model.resolvePick("hour", "23")).toEqual(new Time(23, 30))

    // When all times at or after 22:30 are unavailable, wraparound starts at 00:00 (not 22:00).
    const wrapped = buildModel({
      value: null,
      locale: "en-GB",
      rules: {
        ...rules,
        isTimeUnavailable: (time) =>
          time.hour > 22 || (time.hour === 22 && time.minute >= 30),
      },
    })
    expect(wrapped.resolvePick("hour", "0")).toEqual(new Time(0, 0))
    expect(wrapped.resolvePick("minute", "0")).toEqual(new Time(0, 0))
  })
})
