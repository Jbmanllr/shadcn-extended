// @vitest-environment jsdom
import { act } from "react"
import { Time } from "@internationalized/date"
import { describe, expect, it, vi } from "vitest"

import {
  TimeRangePicker,
  TimeRangePickerPanel,
  TimeRangePickerSlots,
  TimeRangePickerValue,
  type TimeRange,
  type TimeRangePickerProps,
} from "@/components/ui/shadcn-extended/time-range-picker"
import { createTestRoot } from "../../../setup/react-client"

function clickSlot(container: HTMLElement, bound: "start" | "end", time: Time) {
  const option = container.querySelector<HTMLElement>(
    `[data-adaptive-focus="time-${bound}-slot-${time.toString()}"]`,
  )
  expect(option).not.toBeNull()
  act(() => {
    option!.dispatchEvent(
      new MouseEvent("mousedown", { bubbles: true, cancelable: true }),
    )
    option!.dispatchEvent(
      new MouseEvent("mouseup", { bubbles: true, cancelable: true }),
    )
    option!.click()
  })
  return option!
}

function getAlertText(container: HTMLElement): string | null {
  return container.querySelector('[role="alert"]')?.textContent ?? null
}

function renderRangePicker(
  items: readonly Time[],
  props: Omit<TimeRangePickerProps, "children"> = {},
) {
  const onValueChange = vi.fn<(value: TimeRange | null) => void>()
  const root = createTestRoot()
  root.render(
    <TimeRangePicker
      locale="en-GB"
      hourCycle={24}
      onValueChange={onValueChange}
      {...props}
    >
      <TimeRangePickerValue placeholder="Empty" />
      <TimeRangePickerPanel>
        <TimeRangePickerSlots bound="start" items={items} />
        <TimeRangePickerSlots bound="end" items={items} />
      </TimeRangePickerPanel>
    </TimeRangePicker>,
  )
  return { root, onValueChange }
}

describe("TimeRangePicker range resolution and duration boundaries", () => {
  it("distinguishes an empty range from either partial selection", () => {
    const items = [new Time(8), new Time(9)]

    // 1. Empty range has no error and renders placeholder.
    const empty = renderRangePicker(items)
    expect(getAlertText(empty.root.container)).toBeNull()
    expect(
      empty.root.container.querySelector(
        '[data-slot="time-range-picker-value"]',
      )?.textContent,
    ).toBe("Empty")

    // 2. Partial start only reports an error and does not commit.
    const startOnly = renderRangePicker(items)
    clickSlot(startOnly.root.container, "start", new Time(8))
    expect(startOnly.onValueChange).not.toHaveBeenCalled()
    expect(getAlertText(startOnly.root.container)).toBe("Choose an end time.")

    // 3. Partial end only reports an error and does not commit.
    const endOnly = renderRangePicker(items)
    clickSlot(endOnly.root.container, "end", new Time(8))
    expect(endOnly.onValueChange).not.toHaveBeenCalled()
    expect(getAlertText(endOnly.root.container)).toBe("Choose a start time.")
  })

  it("allows midnight rollover by opt-in or within an overnight window, always in order", () => {
    const start = new Time(23, 45)
    const end = new Time(1)
    const outOfWindow = new Time(3)
    const items = [end, outOfWindow, start]
    const windowRules = { minValue: new Time(22), maxValue: new Time(2) }

    // 4. Default rules reject midnight rollover.
    const defaultRejected = renderRangePicker(items)
    clickSlot(defaultRejected.root.container, "end", end)
    clickSlot(defaultRejected.root.container, "start", start)
    expect(defaultRejected.onValueChange).not.toHaveBeenCalled()
    expect(getAlertText(defaultRejected.root.container)).toBe(
      "Choose an end time after the start.",
    )

    // 5. allowOvernight opts in to midnight rollover.
    const optIn = renderRangePicker(items, { allowOvernight: true })
    clickSlot(optIn.root.container, "start", start)
    clickSlot(optIn.root.container, "end", end)
    expect(optIn.onValueChange).toHaveBeenCalledExactlyOnceWith({ start, end })
    expect(getAlertText(optIn.root.container)).toBeNull()

    // 6. Overnight window (minValue > maxValue) allows ordered midnight rollover.
    const overnightWindow = renderRangePicker(items, windowRules)
    clickSlot(overnightWindow.root.container, "start", start)
    clickSlot(overnightWindow.root.container, "end", end)
    expect(overnightWindow.onValueChange).toHaveBeenCalledExactlyOnceWith({
      start,
      end,
    })
    expect(getAlertText(overnightWindow.root.container)).toBeNull()

    // 7. Reversed endpoints inside an overnight window are still rejected even with allowOvernight.
    const reversedOvernight = renderRangePicker(items, {
      ...windowRules,
      allowOvernight: true,
    })
    clickSlot(reversedOvernight.root.container, "end", start)
    clickSlot(reversedOvernight.root.container, "start", end)
    expect(reversedOvernight.onValueChange).not.toHaveBeenCalled()
    expect(getAlertText(reversedOvernight.root.container)).toBe(
      "Choose an end time after the start.",
    )

    // 8. Endpoint outside the overnight window is disabled in slots and rejected as unavailable.
    const outsideWindow = renderRangePicker(items, {
      ...windowRules,
      defaultValue: { start, end: outOfWindow },
    })
    const disabledOption =
      outsideWindow.root.container.querySelector<HTMLElement>(
        `[data-adaptive-focus="time-end-slot-${outOfWindow.toString()}"]`,
      )
    expect(disabledOption?.getAttribute("aria-disabled")).toBe("true")
    expect(getAlertText(outsideWindow.root.container)).toBe(
      "Choose available start and end times.",
    )
  })

  it("treats identical times as zero seconds and compares duration to the second", () => {
    const nine = new Time(9)
    const fourteen = new Time(9, 0, 14)
    const fifteen = new Time(9, 0, 15)
    const thirty = new Time(9, 0, 30)
    const thirtyOne = new Time(9, 0, 31)
    const items = [nine, fourteen, fifteen, thirty, thirtyOne]

    // 9. Identical times are rejected by default (minDurationSeconds defaults to 1).
    const zeroRejected = renderRangePicker(items, { granularity: "second" })
    clickSlot(zeroRejected.root.container, "end", nine)
    clickSlot(zeroRejected.root.container, "start", nine)
    expect(zeroRejected.onValueChange).not.toHaveBeenCalled()
    expect(getAlertText(zeroRejected.root.container)).toBe(
      "Choose a longer time range.",
    )

    // 10. Identical times are permitted when minDurationSeconds is 0.
    const zeroAllowed = renderRangePicker(items, {
      granularity: "second",
      minDurationSeconds: 0,
    })
    clickSlot(zeroAllowed.root.container, "start", nine)
    clickSlot(zeroAllowed.root.container, "end", nine)
    expect(zeroAllowed.onValueChange).toHaveBeenCalledExactlyOnceWith({
      start: nine,
      end: nine,
    })
    expect(getAlertText(zeroAllowed.root.container)).toBeNull()

    const durationRules = {
      granularity: "second" as const,
      minDurationSeconds: 15,
      maxDurationSeconds: 30,
    }

    // 11. 14s is below the 15s minimum.
    const tooShort = renderRangePicker(items, durationRules)
    clickSlot(tooShort.root.container, "end", fourteen)
    clickSlot(tooShort.root.container, "start", nine)
    expect(tooShort.onValueChange).not.toHaveBeenCalled()
    expect(getAlertText(tooShort.root.container)).toBe(
      "Choose a longer time range.",
    )

    // 12. 15s satisfies the exact minimum boundary.
    const exactMin = renderRangePicker(items, durationRules)
    clickSlot(exactMin.root.container, "start", nine)
    clickSlot(exactMin.root.container, "end", fifteen)
    expect(exactMin.onValueChange).toHaveBeenCalledExactlyOnceWith({
      start: nine,
      end: fifteen,
    })
    expect(getAlertText(exactMin.root.container)).toBeNull()

    // 13. 30s satisfies the exact maximum boundary.
    const exactMax = renderRangePicker(items, durationRules)
    clickSlot(exactMax.root.container, "start", nine)
    clickSlot(exactMax.root.container, "end", thirty)
    expect(exactMax.onValueChange).toHaveBeenCalledExactlyOnceWith({
      start: nine,
      end: thirty,
    })
    expect(getAlertText(exactMax.root.container)).toBeNull()

    // 14. 31s exceeds the 30s maximum.
    const tooLong = renderRangePicker(items, durationRules)
    clickSlot(tooLong.root.container, "end", thirtyOne)
    clickSlot(tooLong.root.container, "start", nine)
    expect(tooLong.onValueChange).not.toHaveBeenCalled()
    expect(getAlertText(tooLong.root.container)).toBe(
      "Choose a shorter time range.",
    )
  })

  it("intersects allowOvernight duration windows with non-wrapping bounds and preserves minValue step anchor", () => {
    // Non-wrapping [01:00, 23:00] with allowOvernight, start=22:00, duration 30m..6h
    // yields two disjoint allowed end intervals: [22:30, 23:00] and [01:00, 04:00].
    const items = [
      new Time(0, 30),
      new Time(1, 0),
      new Time(4, 0),
      new Time(4, 30),
      new Time(22, 0),
      new Time(22, 30),
      new Time(23, 0),
    ]
    const split = renderRangePicker(items, {
      minValue: new Time(1, 0),
      maxValue: new Time(23, 0),
      allowOvernight: true,
      minDurationSeconds: 1800,
      maxDurationSeconds: 21_600,
    })
    clickSlot(split.root.container, "start", new Time(22, 0))

    const isEndDisabled = (time: Time) =>
      split.root.container
        .querySelector<HTMLElement>(
          `[data-adaptive-focus="time-end-slot-${time.toString()}"]`,
        )
        ?.getAttribute("aria-disabled") === "true"

    expect(isEndDisabled(new Time(22, 0))).toBe(true)
    expect(isEndDisabled(new Time(22, 30))).toBe(false)
    expect(isEndDisabled(new Time(23, 0))).toBe(false)
    expect(isEndDisabled(new Time(0, 30))).toBe(true)
    expect(isEndDisabled(new Time(1, 0))).toBe(false)
    expect(isEndDisabled(new Time(4, 0))).toBe(false)
    expect(isEndDisabled(new Time(4, 30))).toBe(true)

    clickSlot(split.root.container, "end", new Time(4, 0))
    expect(split.onValueChange).toHaveBeenCalledExactlyOnceWith({
      start: new Time(22, 0),
      end: new Time(4, 0),
    })

    // Narrowing bound="end" via start + minDurationSeconds must preserve minValue's step anchor (:15/:45).
    const stepItems = [
      new Time(9, 45),
      new Time(10, 0),
      new Time(10, 15),
      new Time(10, 30),
      new Time(10, 45),
    ]
    const anchored = renderRangePicker(stepItems, {
      minValue: new Time(9, 15),
      maxValue: new Time(17, 0),
      minuteStep: 30,
      minDurationSeconds: 900,
    })
    clickSlot(anchored.root.container, "start", new Time(9, 45))
    const isAnchoredEndDisabled = (time: Time) =>
      anchored.root.container
        .querySelector<HTMLElement>(
          `[data-adaptive-focus="time-end-slot-${time.toString()}"]`,
        )
        ?.getAttribute("aria-disabled") === "true"
    expect(isAnchoredEndDisabled(new Time(10, 0))).toBe(true)
    expect(isAnchoredEndDisabled(new Time(10, 15))).toBe(false)
    expect(isAnchoredEndDisabled(new Time(10, 30))).toBe(true)
    expect(isAnchoredEndDisabled(new Time(10, 45))).toBe(false)
  })
})
