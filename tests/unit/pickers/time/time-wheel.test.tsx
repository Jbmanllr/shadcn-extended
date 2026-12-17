// @vitest-environment jsdom
import { act } from "react"
import { renderToString } from "react-dom/server"
import {
  parseZonedDateTime,
  Time,
  type ZonedDateTime,
} from "@internationalized/date"
import { describe, expect, it, vi } from "vitest"

import {
  DateTimePicker,
  DateTimePickerApply,
  DateTimePickerOccurrence,
  DateTimePickerPanel,
  DateTimePickerTimeWheel,
} from "@/components/ui/shadcn-extended/date-time-picker"
import {
  TimePicker,
  TimePickerApply,
  TimePickerCancel,
  TimePickerContent,
  TimePickerFooter,
  TimePickerPanel,
  TimePickerTrigger,
  TimePickerValue,
  TimePickerWheel,
} from "@/components/ui/shadcn-extended/time-picker"
import {
  TimeRangePicker,
  TimeRangePickerField,
  TimeRangePickerPanel,
  TimeRangePickerWheel,
  type TimeRange,
} from "@/components/ui/shadcn-extended/time-range-picker"
import { createTestRoot } from "../../../setup/react-client"

function getWheelColumn(
  container: HTMLElement,
  column: "hour" | "minute" | "second" | "period",
  focusKey = "time",
): HTMLElement {
  const el = container.querySelector<HTMLElement>(
    `[data-slot="time-wheel-column"][data-column="${column}"][data-focus-key="${focusKey}"]`,
  )
  expect(el, `Missing wheel column "${column}" (${focusKey})`).not.toBeNull()
  return el!
}

function getWheelOption(
  container: HTMLElement,
  column: "hour" | "minute" | "second" | "period",
  key: string,
  focusKey = "time",
): HTMLElement {
  const el = container.querySelector<HTMLElement>(
    `[data-adaptive-focus="${focusKey}-wheel-${column}-${key}"]`,
  )
  expect(
    el,
    `Missing wheel option ${column}:${key} (${focusKey})`,
  ).not.toBeNull()
  return el!
}

function clickWheelOption(
  container: HTMLElement,
  column: "hour" | "minute" | "second" | "period",
  key: string,
  focusKey = "time",
) {
  const option = getWheelOption(container, column, key, focusKey)
  act(() => {
    option.dispatchEvent(
      new MouseEvent("mousedown", { bubbles: true, cancelable: true }),
    )
    option.dispatchEvent(
      new MouseEvent("mouseup", { bubbles: true, cancelable: true }),
    )
    option.click()
  })
  return option
}

describe("TimeWheel public picker contracts (SSR, constraints, cross-column snapping, range, DST)", () => {
  it("renders SSR-safe wheel columns matching locale hourCycle, granularity, and anchored minuteStep", () => {
    const html24 = renderToString(
      <TimePicker locale="fr-FR" defaultValue={new Time(14, 30)}>
        <TimePickerPanel>
          <TimePickerWheel aria-label="Heure" />
        </TimePickerPanel>
      </TimePicker>,
    )
    expect(html24).toContain('data-slot="time-wheel"')
    expect(html24).toContain('data-base-ui-swipe-ignore="y"')
    expect(html24).toContain('data-column="hour"')
    expect(html24).toContain('data-column="minute"')
    expect(html24).not.toContain('data-column="second"')
    expect(html24).not.toContain('data-column="period"')

    const html12 = renderToString(
      <TimePicker locale="en-US" hourCycle={12} defaultValue={new Time(14, 30)}>
        <TimePickerPanel>
          <TimePickerWheel aria-label="Time" />
        </TimePickerPanel>
      </TimePicker>,
    )
    expect(html12).toContain('data-column="hour"')
    expect(html12).toContain('data-column="minute"')
    expect(html12).toContain('data-column="period"')

    const htmlHourOnly = renderToString(
      <TimePicker
        locale="en-GB"
        hourCycle={24}
        granularity="hour"
        defaultValue={new Time(9)}
      >
        <TimePickerPanel>
          <TimePickerWheel aria-label="Hour" />
        </TimePickerPanel>
      </TimePicker>,
    )
    expect(htmlHourOnly).toContain('data-column="hour"')
    expect(htmlHourOnly).not.toContain('data-column="minute"')

    const htmlSecondsAnchored = renderToString(
      <TimePicker
        locale="en-GB"
        hourCycle={24}
        granularity="second"
        minValue={new Time(9, 15)}
        minuteStep={30}
        defaultValue={new Time(9, 15, 30)}
      >
        <TimePickerPanel>
          <TimePickerWheel aria-label="Precise time" />
        </TimePickerPanel>
      </TimePicker>,
    )
    expect(htmlSecondsAnchored).toContain('data-column="second"')
    expect(htmlSecondsAnchored).toContain(
      'data-adaptive-focus="time-wheel-minute-15"',
    )
    expect(htmlSecondsAnchored).toContain(
      'data-adaptive-focus="time-wheel-minute-45"',
    )
    expect(htmlSecondsAnchored).not.toContain(
      'data-adaptive-focus="time-wheel-minute-0"',
    )
    expect(htmlSecondsAnchored).not.toContain(
      'data-adaptive-focus="time-wheel-minute-30"',
    )
  })

  it("updates TimePicker across hour/minute/period picks, keeps popovers open while adjusting columns, and snaps to nearest allowed value", () => {
    const onValueChange = vi.fn<(value: Time | null) => void>()
    const onOpenChange = vi.fn<(open: boolean) => void>()
    const root = createTestRoot()
    root.render(
      <TimePicker
        locale="en-GB"
        hourCycle={24}
        defaultOpen
        defaultValue={new Time(10, 0)}
        minValue={new Time(9, 30)}
        maxValue={new Time(17, 0)}
        minuteStep={15}
        isTimeUnavailable={(time) => time.hour === 12}
        onValueChange={onValueChange}
        onOpenChange={onOpenChange}
      >
        <TimePickerTrigger>
          <TimePickerValue placeholder="Choose time" />
        </TimePickerTrigger>
        <TimePickerContent>
          <TimePickerWheel aria-label="Meeting time" />
        </TimePickerContent>
      </TimePicker>,
    )

    // Popover renders in a portal inside document.body.
    const scope = document.body

    // Hour 12 is unavailable; hour 08 is before minValue.
    expect(
      getWheelOption(scope, "hour", "12").getAttribute("aria-disabled"),
    ).toBe("true")
    expect(
      getWheelOption(scope, "hour", "8").getAttribute("aria-disabled"),
    ).toBe("true")

    // Picking hour 9 while minute is 00 snaps to nearest allowed minute (09:30) and keeps popover open.
    clickWheelOption(scope, "hour", "9")
    expect(onValueChange).toHaveBeenLastCalledWith(new Time(9, 30))
    expect(onOpenChange).not.toHaveBeenCalled()

    // At 09:xx, minutes 00 and 15 are disabled; 30 and 45 are enabled.
    expect(
      getWheelOption(scope, "minute", "0").getAttribute("aria-disabled"),
    ).toBe("true")
    expect(
      getWheelOption(scope, "minute", "15").getAttribute("aria-disabled"),
    ).toBe("true")
    expect(
      getWheelOption(scope, "minute", "45").getAttribute("aria-disabled"),
    ).toBeNull()

    clickWheelOption(scope, "minute", "45")
    expect(onValueChange).toHaveBeenLastCalledWith(new Time(9, 45))
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it("handles 12-hour AM/PM switching with nearest-allowed PM fallback and overnight windows", () => {
    const onValueChange = vi.fn<(value: Time | null) => void>()
    const root = createTestRoot()
    root.render(
      <TimePicker
        locale="en-US"
        hourCycle={12}
        defaultValue={new Time(9, 0)}
        minValue={new Time(9, 0)}
        maxValue={new Time(17, 0)}
        minuteStep={30}
        onValueChange={onValueChange}
      >
        <TimePickerPanel>
          <TimePickerWheel aria-label="Business hours" />
        </TimePickerPanel>
      </TimePicker>,
    )

    // 9:00 AM -> switching to PM (21:00 is out of 09:00-17:00) snaps to nearest allowed PM time (17:00 / 5:00 PM).
    clickWheelOption(root.container, "period", "pm")
    expect(onValueChange).toHaveBeenLastCalledWith(new Time(17, 0))

    // Overnight window: 22:00 to 03:00 enables 22, 23, 0, 1, 2, 3 and disables 4..21.
    const overnightRoot = createTestRoot()
    const onOvernight = vi.fn<(value: Time | null) => void>()
    overnightRoot.render(
      <TimePicker
        locale="en-GB"
        hourCycle={24}
        defaultValue={new Time(23, 0)}
        minValue={new Time(22, 0)}
        maxValue={new Time(3, 0)}
        minuteStep={30}
        onValueChange={onOvernight}
      >
        <TimePickerPanel>
          <TimePickerWheel aria-label="Night watch" />
        </TimePickerPanel>
      </TimePicker>,
    )
    expect(
      getWheelOption(overnightRoot.container, "hour", "22").getAttribute(
        "aria-disabled",
      ),
    ).toBeNull()
    expect(
      getWheelOption(overnightRoot.container, "hour", "1").getAttribute(
        "aria-disabled",
      ),
    ).toBeNull()
    expect(
      getWheelOption(overnightRoot.container, "hour", "12").getAttribute(
        "aria-disabled",
      ),
    ).toBe("true")
    clickWheelOption(overnightRoot.container, "hour", "1")
    expect(onOvernight).toHaveBeenLastCalledWith(new Time(1, 0))
  })

  it("honors staged commitMode, disabled, and readOnly on TimePickerWheel", () => {
    const onValueChange = vi.fn<(value: Time | null) => void>()
    const root = createTestRoot()
    root.render(
      <TimePicker
        locale="en-GB"
        hourCycle={24}
        commitMode="staged"
        defaultValue={new Time(10, 0)}
        minuteStep={15}
        onValueChange={onValueChange}
      >
        <TimePickerPanel>
          <TimePickerWheel aria-label="Staged wheel" />
          <TimePickerFooter visibility="always">
            <TimePickerCancel>Cancel</TimePickerCancel>
            <TimePickerApply>Apply</TimePickerApply>
          </TimePickerFooter>
        </TimePickerPanel>
      </TimePicker>,
    )

    clickWheelOption(root.container, "hour", "14")
    clickWheelOption(root.container, "minute", "30")
    expect(onValueChange).not.toHaveBeenCalled()

    const applyBtn = root.container.querySelector<HTMLButtonElement>(
      '[data-slot="selection-commit-apply"]',
    )
    expect(applyBtn).not.toBeNull()
    act(() => {
      applyBtn!.click()
    })
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith(new Time(14, 30))

    // Read-only blocks edits cleanly.
    const roChange = vi.fn<(value: Time | null) => void>()
    const roRoot = createTestRoot()
    roRoot.render(
      <TimePicker
        locale="en-GB"
        hourCycle={24}
        readOnly
        defaultValue={new Time(10, 0)}
        minuteStep={15}
        onValueChange={roChange}
      >
        <TimePickerPanel>
          <TimePickerWheel aria-label="Read only wheel" />
        </TimePickerPanel>
      </TimePicker>,
    )
    expect(
      getWheelColumn(roRoot.container, "hour").getAttribute("data-readonly"),
    ).toBe("")
    expect(
      getWheelOption(roRoot.container, "hour", "11").getAttribute(
        "aria-disabled",
      ),
    ).toBe("true")
    clickWheelOption(roRoot.container, "hour", "11")
    expect(roChange).not.toHaveBeenCalled()
  })

  it("coordinates start and end bounds in TimeRangePickerWheel and respects DST gaps/occurrences in DateTimePickerTimeWheel", () => {
    const onRangeChange = vi.fn<(value: TimeRange | null) => void>()
    const rangeRoot = createTestRoot()
    rangeRoot.render(
      <TimeRangePicker
        locale="en-GB"
        hourCycle={24}
        minValue={new Time(9, 0)}
        maxValue={new Time(14, 0)}
        minuteStep={60}
        minDurationSeconds={3600}
        maxDurationSeconds={7200}
        onValueChange={onRangeChange}
      >
        <TimeRangePickerPanel>
          <TimeRangePickerWheel bound="start" aria-label="Start wheel" />
          <TimeRangePickerWheel bound="end" aria-label="End wheel" />
        </TimeRangePickerPanel>
      </TimeRangePicker>,
    )

    clickWheelOption(rangeRoot.container, "hour", "10", "time-start")
    expect(onRangeChange).not.toHaveBeenCalled()
    // With start=10:00 and duration 1h..2h, end=10 and end=13 are disabled; end=11 and end=12 are enabled.
    expect(
      getWheelOption(
        rangeRoot.container,
        "hour",
        "10",
        "time-end",
      ).getAttribute("aria-disabled"),
    ).toBe("true")
    expect(
      getWheelOption(
        rangeRoot.container,
        "hour",
        "13",
        "time-end",
      ).getAttribute("aria-disabled"),
    ).toBe("true")
    clickWheelOption(rangeRoot.container, "hour", "12", "time-end")
    expect(onRangeChange).toHaveBeenLastCalledWith({
      start: new Time(10, 0),
      end: new Time(12, 0),
    })

    // DST fall-back day in Europe/Paris: 2026-10-25 02:30 occurs twice.
    const onDateTimeChange = vi.fn<(value: ZonedDateTime | null) => void>()
    const dtRoot = createTestRoot()
    dtRoot.render(
      <DateTimePicker
        locale="en-GB"
        timeZone="Europe/Paris"
        hourCycle={24}
        commitMode="staged"
        minTime={new Time(1, 0)}
        maxTime={new Time(4, 0)}
        minuteStep={30}
        defaultValue={parseZonedDateTime(
          "2026-10-25T01:30+02:00[Europe/Paris]",
        )}
        onValueChange={onDateTimeChange}
      >
        <DateTimePickerPanel>
          <DateTimePickerTimeWheel aria-label="Paris wheel" />
          <DateTimePickerOccurrence />
          <DateTimePickerApply>Apply</DateTimePickerApply>
        </DateTimePickerPanel>
      </DateTimePicker>,
    )

    clickWheelOption(dtRoot.container, "hour", "2")
    const occurrenceBtns = dtRoot.container.querySelectorAll<HTMLButtonElement>(
      '[data-adaptive-focus^="occurrence-"]',
    )
    expect(occurrenceBtns).toHaveLength(2)

    // DST spring-forward gap day in Europe/Paris: 2026-03-29 02:00..02:59 does not exist.
    const gapRoot = createTestRoot()
    gapRoot.render(
      <DateTimePicker
        locale="en-GB"
        timeZone="Europe/Paris"
        hourCycle={24}
        minTime={new Time(1, 0)}
        maxTime={new Time(4, 0)}
        minuteStep={30}
        defaultValue={parseZonedDateTime(
          "2026-03-29T01:30+01:00[Europe/Paris]",
        )}
      >
        <DateTimePickerPanel>
          <DateTimePickerTimeWheel aria-label="Spring gap wheel" />
        </DateTimePickerPanel>
      </DateTimePicker>,
    )
    expect(
      getWheelOption(gapRoot.container, "hour", "2").getAttribute(
        "aria-disabled",
      ),
    ).toBe("true")
  })

  it("orders meridiem by locale, snaps seconds to nearest allowed bound, and propagates TimeRangePicker aria-invalid", () => {
    const htmlKo = renderToString(
      <TimePicker locale="ko-KR" hourCycle={12} defaultValue={new Time(9, 30)}>
        <TimePickerPanel>
          <TimePickerWheel aria-label="시간" />
        </TimePickerPanel>
      </TimePicker>,
    )
    expect(htmlKo.indexOf('data-column="period"')).toBeLessThan(
      htmlKo.indexOf('data-column="hour"'),
    )

    const htmlUs = renderToString(
      <TimePicker locale="en-US" hourCycle={12} defaultValue={new Time(9, 30)}>
        <TimePickerPanel>
          <TimePickerWheel aria-label="Time" />
        </TimePickerPanel>
      </TimePicker>,
    )
    expect(htmlUs.indexOf('data-column="minute"')).toBeLessThan(
      htmlUs.indexOf('data-column="period"'),
    )

    // Under granularity="second", picking minute 12 from 09:11:50 with maxValue 09:12:20
    // snaps to the nearest allowed second (20), not the first second (00).
    const onSecondChange = vi.fn<(value: Time | null) => void>()
    const secRoot = createTestRoot()
    secRoot.render(
      <TimePicker
        hourCycle={24}
        granularity="second"
        minValue={new Time(9, 10, 0)}
        maxValue={new Time(9, 12, 20)}
        defaultValue={new Time(9, 11, 50)}
        onValueChange={onSecondChange}
      >
        <TimePickerPanel>
          <TimePickerWheel aria-label="Seconds wheel" />
        </TimePickerPanel>
      </TimePicker>,
    )
    clickWheelOption(secRoot.container, "minute", "12")
    expect(onSecondChange).toHaveBeenLastCalledWith(new Time(9, 12, 20))

    // TimeRangePicker propagates invalid state to fields and wheel columns while range is invalid.
    const invalidRangeRoot = createTestRoot()
    invalidRangeRoot.render(
      <TimeRangePicker
        defaultValue={{ start: new Time(9, 0), end: new Time(10, 0) }}
        hourCycle={24}
        minuteStep={30}
      >
        <TimeRangePickerPanel>
          <TimeRangePickerField bound="start" aria-label="Start field" />
          <TimeRangePickerWheel bound="start" aria-label="Start" />
          <TimeRangePickerWheel bound="end" aria-label="End" />
        </TimeRangePickerPanel>
      </TimeRangePicker>,
    )
    const startWheel = invalidRangeRoot.container.querySelector<HTMLElement>(
      '[data-slot="time-wheel"][aria-label="Start"]',
    )!
    const startField = invalidRangeRoot.container.querySelector<HTMLElement>(
      '[role="group"][aria-label="Start field"]',
    )!
    expect(startWheel.hasAttribute("data-invalid")).toBe(false)
    expect(startField.hasAttribute("data-invalid")).toBe(false)
    clickWheelOption(invalidRangeRoot.container, "hour", "11", "time-start")
    expect(startWheel.hasAttribute("data-invalid")).toBe(true)
    expect(startField.hasAttribute("data-invalid")).toBe(true)
    clickWheelOption(invalidRangeRoot.container, "hour", "12", "time-end")
    expect(startWheel.hasAttribute("data-invalid")).toBe(false)
    expect(startField.hasAttribute("data-invalid")).toBe(false)
  })

  it("enables step-anchored hours and minutes under granularity=second when minValue has non-zero seconds", () => {
    const onValueChange = vi.fn<(value: Time | null) => void>()
    const root = createTestRoot()
    root.render(
      <TimePicker
        locale="en-GB"
        hourCycle={24}
        granularity="second"
        minValue={new Time(9, 15, 30)}
        maxValue={new Time(12, 0, 0)}
        minuteStep={15}
        defaultValue={new Time(9, 15, 30)}
        onValueChange={onValueChange}
      >
        <TimePickerPanel>
          <TimePickerWheel aria-label="Step-anchored seconds wheel" />
        </TimePickerPanel>
      </TimePicker>,
    )

    // Hours 9, 10, 11 each contain valid step-anchored times (e.g. 10:00:30, 11:00:30);
    // hours 8 and 12 (max is 12:00:00, step lands on 12:00:30) are disabled.
    expect(
      getWheelOption(root.container, "hour", "8").getAttribute("aria-disabled"),
    ).toBe("true")
    expect(
      getWheelOption(root.container, "hour", "9").getAttribute("aria-disabled"),
    ).toBeNull()
    expect(
      getWheelOption(root.container, "hour", "10").getAttribute(
        "aria-disabled",
      ),
    ).toBeNull()
    expect(
      getWheelOption(root.container, "hour", "11").getAttribute(
        "aria-disabled",
      ),
    ).toBeNull()
    expect(
      getWheelOption(root.container, "hour", "12").getAttribute(
        "aria-disabled",
      ),
    ).toBe("true")

    // Within hour 9, minutes 30 and 45 are valid (09:30:30, 09:45:30).
    expect(
      getWheelOption(root.container, "minute", "30").getAttribute(
        "aria-disabled",
      ),
    ).toBeNull()
    expect(
      getWheelOption(root.container, "minute", "45").getAttribute(
        "aria-disabled",
      ),
    ).toBeNull()

    // Picking hour 10 selects 10:15:30.
    clickWheelOption(root.container, "hour", "10")
    expect(onValueChange).toHaveBeenLastCalledWith(new Time(10, 15, 30))
  })

  it("keeps granularity=second bounded in TimeRangePickerWheel without scanning 86,400 seconds", () => {
    const compareSpy = vi.spyOn(Time.prototype, "compare")
    const userUnavailable = vi.fn((_time: Time) => false)
    try {
      const root = createTestRoot()
      root.render(
        <TimeRangePicker
          locale="en-GB"
          hourCycle={24}
          granularity="second"
          minValue={new Time(8, 0, 0)}
          maxValue={new Time(20, 0, 0)}
          defaultValue={{ start: new Time(14, 0, 0), end: new Time(15, 0, 0) }}
          minDurationSeconds={3600}
          maxDurationSeconds={7200}
        >
          <TimeRangePickerPanel>
            <TimeRangePickerWheel bound="start" aria-label="Start wheel" />
            <TimeRangePickerWheel bound="end" aria-label="End wheel" />
          </TimeRangePickerPanel>
        </TimeRangePicker>,
      )

      expect(
        getWheelOption(root.container, "hour", "14", "time-end").getAttribute(
          "aria-disabled",
        ),
      ).toBe("true")
      expect(
        getWheelOption(root.container, "hour", "15", "time-end").getAttribute(
          "aria-disabled",
        ),
      ).toBeNull()
      expect(
        getWheelOption(root.container, "hour", "16", "time-end").getAttribute(
          "aria-disabled",
        ),
      ).toBeNull()
      expect(
        getWheelOption(root.container, "hour", "17", "time-end").getAttribute(
          "aria-disabled",
        ),
      ).toBe("true")
      // Without brute-force second scanning, Time.compare stays O(1) per visible option (< 500 vs ~200,000+).
      expect(compareSpy.mock.calls.length).toBeLessThan(500)

      // Even with a user-supplied isTimeUnavailable predicate, narrowed duration bounds
      // skip out-of-window hours before invoking the predicate.
      const predRoot = createTestRoot()
      predRoot.render(
        <TimeRangePicker
          locale="en-GB"
          hourCycle={24}
          granularity="second"
          minValue={new Time(8, 0, 0)}
          maxValue={new Time(20, 0, 0)}
          defaultValue={{ start: new Time(14, 0, 0), end: new Time(15, 0, 0) }}
          minDurationSeconds={3600}
          maxDurationSeconds={7200}
          isTimeUnavailable={userUnavailable}
        >
          <TimeRangePickerPanel>
            <TimeRangePickerWheel bound="end" aria-label="End wheel" />
          </TimeRangePickerPanel>
        </TimeRangePicker>,
      )
      expect(userUnavailable.mock.calls.length).toBeLessThan(300)
    } finally {
      compareSpy.mockRestore()
    }
  })

  it("enforces exact option availability across 30-min, midnight, and interior-bounded fall-back DST transitions", () => {
    // Australia/Lord_Howe 2026-10-04: 02:00..02:29 skipped, 02:30+ valid.
    const lordHoweRoot = createTestRoot()
    lordHoweRoot.render(
      <DateTimePicker
        locale="en-GB"
        timeZone="Australia/Lord_Howe"
        hourCycle={24}
        minuteStep={15}
        defaultValue={parseZonedDateTime(
          "2026-10-04T02:30+11:00[Australia/Lord_Howe]",
        )}
      >
        <DateTimePickerPanel>
          <DateTimePickerTimeWheel aria-label="Lord Howe wheel" />
        </DateTimePickerPanel>
      </DateTimePicker>,
    )
    expect(
      getWheelOption(lordHoweRoot.container, "hour", "2").getAttribute(
        "aria-disabled",
      ),
    ).toBeNull()
    expect(
      getWheelOption(lordHoweRoot.container, "minute", "15").getAttribute(
        "aria-disabled",
      ),
    ).toBe("true")
    expect(
      getWheelOption(lordHoweRoot.container, "minute", "30").getAttribute(
        "aria-disabled",
      ),
    ).toBeNull()

    // America/Sao_Paulo 2018-11-04: 00:00..00:59 skipped.
    const saoPauloRoot = createTestRoot()
    saoPauloRoot.render(
      <DateTimePicker
        locale="en-GB"
        timeZone="America/Sao_Paulo"
        hourCycle={24}
        minuteStep={30}
        defaultValue={parseZonedDateTime(
          "2018-11-04T01:00-02:00[America/Sao_Paulo]",
        )}
      >
        <DateTimePickerPanel>
          <DateTimePickerTimeWheel aria-label="Sao Paulo wheel" />
        </DateTimePickerPanel>
      </DateTimePicker>,
    )
    expect(
      getWheelOption(saoPauloRoot.container, "hour", "0").getAttribute(
        "aria-disabled",
      ),
    ).toBe("true")
    expect(
      getWheelOption(saoPauloRoot.container, "hour", "1").getAttribute(
        "aria-disabled",
      ),
    ).toBeNull()

    // Europe/Paris 2026-10-25 fall-back with min=02:30+02:00 (00:30Z), max=02:15+01:00 (01:15Z):
    // valid wall times are [02:00..02:15] (second pass) U [02:30..02:59] (first pass).
    const fallBackRoot = createTestRoot()
    fallBackRoot.render(
      <DateTimePicker
        locale="en-GB"
        timeZone="Europe/Paris"
        hourCycle={24}
        minuteStep={5}
        defaultValue={parseZonedDateTime(
          "2026-10-25T02:30+02:00[Europe/Paris]",
        )}
        minValue={parseZonedDateTime("2026-10-25T02:30+02:00[Europe/Paris]")}
        maxValue={parseZonedDateTime("2026-10-25T02:15+01:00[Europe/Paris]")}
      >
        <DateTimePickerPanel>
          <DateTimePickerTimeWheel aria-label="Fall-back wheel" />
        </DateTimePickerPanel>
      </DateTimePicker>,
    )
    expect(
      getWheelOption(fallBackRoot.container, "hour", "1").getAttribute(
        "aria-disabled",
      ),
    ).toBe("true")
    expect(
      getWheelOption(fallBackRoot.container, "hour", "2").getAttribute(
        "aria-disabled",
      ),
    ).toBeNull()
    expect(
      getWheelOption(fallBackRoot.container, "hour", "3").getAttribute(
        "aria-disabled",
      ),
    ).toBe("true")
    expect(
      getWheelOption(fallBackRoot.container, "minute", "15").getAttribute(
        "aria-disabled",
      ),
    ).toBeNull()
    expect(
      getWheelOption(fallBackRoot.container, "minute", "20").getAttribute(
        "aria-disabled",
      ),
    ).toBe("true")
    expect(
      getWheelOption(fallBackRoot.container, "minute", "25").getAttribute(
        "aria-disabled",
      ),
    ).toBe("true")
    expect(
      getWheelOption(fallBackRoot.container, "minute", "30").getAttribute(
        "aria-disabled",
      ),
    ).toBeNull()
  })
})
