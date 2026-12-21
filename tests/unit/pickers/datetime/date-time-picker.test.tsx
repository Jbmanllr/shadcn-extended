// @vitest-environment jsdom
import { act } from "react"
import { parseDate, parseZonedDateTime, Time } from "@internationalized/date"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import * as dateTimeBase from "@/components/ui/shadcn-extended/date-time-picker-base"
import {
  DateTimePicker,
  DateTimePickerCalendar,
  DateTimePickerDateField,
  DateTimePickerOccurrence,
  DateTimePickerPanel,
  DateTimePickerTimeField,
  DateTimePickerTimeSlots,
  DateTimePickerTimeWheel,
  DateTimePickerValue,
} from "@/components/ui/shadcn-extended/date-time-picker"
import { createTestRoot } from "../../../setup/react-client"

describe("repeated appointment times", () => {
  const holiday = parseZonedDateTime("2026-10-25T02:30+01:00[Europe/Paris]")

  it("only offers offset choices for available dates and times", () => {
    const appointment = (minuteStep: number, closed = false) =>
      renderToString(
        <DateTimePicker
          locale="en-GB"
          timeZone="Europe/Paris"
          value={holiday}
          minuteStep={minuteStep}
          isDateUnavailable={() => closed}
        >
          <DateTimePickerPanel>
            <DateTimePickerOccurrence />
          </DateTimePickerPanel>
        </DateTimePicker>,
      )
    expect(appointment(30).match(/aria-pressed=/g)).toHaveLength(2)
    expect(appointment(60)).not.toContain("aria-pressed")
    expect(appointment(30, true)).not.toContain("aria-pressed")
  })

  it("wires projected Wall Time intervals into DateTimePickerTimeWheel under granularity=second without per-second resolveDateTime scans", () => {
    const resolveSpy = vi.spyOn(dateTimeBase, "resolveDateTime")
    const userUnavailable = vi.fn((_time: Time) => false)
    try {
      // Same-day instant bounds on a normal day narrow to projected intervals instead of scanning 86,400 seconds.
      const normalRoot = createTestRoot()
      normalRoot.render(
        <DateTimePicker
          locale="en-GB"
          timeZone="Europe/Paris"
          hourCycle={24}
          granularity="second"
          value={parseZonedDateTime("2026-06-15T15:00+02:00[Europe/Paris]")}
          minValue={parseZonedDateTime("2026-06-15T14:00+02:00[Europe/Paris]")}
          maxValue={parseZonedDateTime("2026-06-15T16:00+02:00[Europe/Paris]")}
          isTimeUnavailable={userUnavailable}
        >
          <DateTimePickerPanel>
            <DateTimePickerTimeWheel aria-label="Normal day wheel" />
          </DateTimePickerPanel>
        </DateTimePicker>,
      )
      const normalHour = (hour: number) =>
        normalRoot.container.querySelector<HTMLElement>(
          `[data-adaptive-focus="time-wheel-hour-${hour}"]`,
        )
      expect(normalHour(13)?.getAttribute("aria-disabled")).toBe("true")
      expect(normalHour(14)?.getAttribute("aria-disabled")).toBeNull()
      expect(normalHour(15)?.getAttribute("aria-disabled")).toBeNull()
      expect(normalHour(16)?.getAttribute("aria-disabled")).toBeNull()
      expect(normalHour(17)?.getAttribute("aria-disabled")).toBe("true")
      // resolveDateTime is only called for the active draft time, never per-second during wheel build.
      expect(resolveSpy.mock.calls.length).toBeLessThan(20)
      expect(
        resolveSpy.mock.calls.every(
          ([, time]) => time.compare(new Time(15, 0)) === 0,
        ),
      ).toBe(true)
      expect(userUnavailable.mock.calls.length).toBeLessThan(300)

      resolveSpy.mockClear()

      // Interior spring-forward gap under granularity=second still disables the skipped hour via projected intervals.
      const springRoot = createTestRoot()
      springRoot.render(
        <DateTimePicker
          locale="en-GB"
          timeZone="Europe/Paris"
          hourCycle={24}
          granularity="second"
          value={parseZonedDateTime("2026-03-29T01:30+01:00[Europe/Paris]")}
        >
          <DateTimePickerPanel>
            <DateTimePickerTimeWheel aria-label="Spring gap wheel" />
          </DateTimePickerPanel>
        </DateTimePicker>,
      )
      const springHour = (hour: number) =>
        springRoot.container.querySelector<HTMLElement>(
          `[data-adaptive-focus="time-wheel-hour-${hour}"]`,
        )
      expect(springHour(1)?.getAttribute("aria-disabled")).toBeNull()
      expect(springHour(2)?.getAttribute("aria-disabled")).toBe("true")
      expect(springHour(3)?.getAttribute("aria-disabled")).toBeNull()
      expect(resolveSpy.mock.calls.length).toBeLessThan(20)
      expect(
        resolveSpy.mock.calls.every(
          ([, time]) => time.compare(new Time(1, 30)) === 0,
        ),
      ).toBe(true)
    } finally {
      resolveSpy.mockRestore()
    }
  })

  it("composes fallback DST predicates and disallowed dates with consumer isTimeUnavailable in DateTimePickerTimeWheel", () => {
    // America/Scoresbysund 2026-03-28 skips 23:00..23:59 (end-of-day gap -> predicate projection).
    const fallbackRoot = createTestRoot()
    fallbackRoot.render(
      <DateTimePicker
        locale="en-GB"
        timeZone="America/Scoresbysund"
        hourCycle={24}
        minuteStep={30}
        value={parseZonedDateTime(
          "2026-03-28T22:00-02:00[America/Scoresbysund]",
        )}
        isTimeUnavailable={(time) => time.hour === 12}
      >
        <DateTimePickerPanel>
          <DateTimePickerTimeWheel aria-label="Scoresbysund wheel" />
        </DateTimePickerPanel>
      </DateTimePicker>,
    )
    const fallbackHour = (hour: number) =>
      fallbackRoot.container.querySelector<HTMLElement>(
        `[data-adaptive-focus="time-wheel-hour-${hour}"]`,
      )
    expect(fallbackHour(12)?.getAttribute("aria-disabled")).toBe("true")
    expect(fallbackHour(22)?.getAttribute("aria-disabled")).toBeNull()
    expect(fallbackHour(23)?.getAttribute("aria-disabled")).toBe("true")

    // Disallowed dates disable all time options without delegating to DST projection.
    const closedRoot = createTestRoot()
    closedRoot.render(
      <DateTimePicker
        locale="en-GB"
        timeZone="Europe/Paris"
        hourCycle={24}
        minuteStep={30}
        value={parseZonedDateTime("2026-06-15T10:00+02:00[Europe/Paris]")}
        isDateUnavailable={() => true}
      >
        <DateTimePickerPanel>
          <DateTimePickerTimeWheel aria-label="Closed date wheel" />
        </DateTimePickerPanel>
      </DateTimePicker>,
    )
    const closedHour = (hour: number) =>
      closedRoot.container.querySelector<HTMLElement>(
        `[data-adaptive-focus="time-wheel-hour-${hour}"]`,
      )
    expect(closedHour(10)?.getAttribute("aria-disabled")).toBe("true")
    expect(closedHour(14)?.getAttribute("aria-disabled")).toBe("true")
  })

  it("keeps untouched time controls non-invalid while typing an incomplete date or submitting empty required, while marking invalid complete date+time invalid", () => {
    const root = createTestRoot()
    root.render(
      <DateTimePicker
        locale="en-US"
        timeZone="Europe/Paris"
        hourCycle={24}
        required
      >
        <DateTimePickerPanel>
          <DateTimePickerDateField aria-label="Appointment date" />
          <DateTimePickerTimeField aria-label="Appointment time" />
          <DateTimePickerTimeWheel aria-label="Appointment wheel" />
        </DateTimePickerPanel>
      </DateTimePicker>,
    )

    const timeField = root.container.querySelector<HTMLElement>(
      '[data-slot="time-field"]',
    )
    const timeWheel = root.container.querySelector<HTMLElement>(
      '[data-slot="time-wheel"]',
    )
    const monthSpinbutton = root.container.querySelector<HTMLElement>(
      '[data-slot="date-field"] [role="spinbutton"][data-type="month"]',
    )
    expect(timeField).not.toBeNull()
    expect(timeWheel).not.toBeNull()
    expect(monthSpinbutton).not.toBeNull()

    // Initial empty state: time controls are not invalid.
    expect(timeField!.hasAttribute("data-invalid")).toBe(false)
    expect(timeField!.querySelector('[aria-invalid="true"]')).toBeNull()
    expect(timeWheel!.hasAttribute("data-invalid")).toBe(false)

    // Typing an incomplete date (only month filled via ArrowUp) raises picker.error
    // ("Complete all segments.") while both draft.date and draft.time are still null.
    act(() => {
      monthSpinbutton!.focus()
      monthSpinbutton!.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "ArrowUp",
          bubbles: true,
          cancelable: true,
        }),
      )
    })

    const alert = root.container.querySelector('[role="alert"]')
    expect(alert?.textContent).toBe("Complete all segments.")
    expect(timeField!.hasAttribute("data-invalid")).toBe(false)
    expect(timeField!.querySelector('[aria-invalid="true"]')).toBeNull()
    expect(timeWheel!.hasAttribute("data-invalid")).toBe(false)

    // Empty required submission (proxy focus triggers reportValidity) keeps untouched time controls non-invalid.
    const requiredRoot = createTestRoot()
    requiredRoot.render(
      <form>
        <DateTimePicker
          locale="en-US"
          timeZone="Europe/Paris"
          hourCycle={24}
          required
        >
          <DateTimePickerPanel>
            <DateTimePickerDateField aria-label="Required date" />
            <DateTimePickerTimeField aria-label="Required time" />
            <DateTimePickerTimeWheel aria-label="Required wheel" />
          </DateTimePickerPanel>
        </DateTimePicker>
      </form>,
    )
    const proxy = requiredRoot.container.querySelector<HTMLInputElement>(
      '[data-slot="picker-form-field"]',
    )
    expect(proxy).not.toBeNull()
    act(() => {
      proxy!.focus()
    })
    const requiredAlert = requiredRoot.container.querySelector('[role="alert"]')
    expect(requiredAlert?.textContent).toBe("Choose a value.")
    const requiredTimeField = requiredRoot.container.querySelector<HTMLElement>(
      '[data-slot="time-field"]',
    )!
    const requiredTimeWheel = requiredRoot.container.querySelector<HTMLElement>(
      '[data-slot="time-wheel"]',
    )!
    expect(requiredTimeField.hasAttribute("data-invalid")).toBe(false)
    expect(requiredTimeField.querySelector('[aria-invalid="true"]')).toBeNull()
    expect(requiredTimeWheel.hasAttribute("data-invalid")).toBe(false)

    // A complete date + time that violates instant bounds still marks both time controls invalid.
    const invalidRoot = createTestRoot()
    invalidRoot.render(
      <DateTimePicker
        locale="en-US"
        timeZone="Europe/Paris"
        hourCycle={24}
        value={parseZonedDateTime("2026-06-15T12:00+02:00[Europe/Paris]")}
        minValue={parseZonedDateTime("2026-06-15T14:00+02:00[Europe/Paris]")}
      >
        <DateTimePickerPanel>
          <DateTimePickerDateField aria-label="Bounded date" />
          <DateTimePickerTimeField aria-label="Bounded time" />
          <DateTimePickerTimeWheel aria-label="Bounded wheel" />
        </DateTimePickerPanel>
      </DateTimePicker>,
    )
    const invalidTimeField = invalidRoot.container.querySelector<HTMLElement>(
      '[data-slot="time-field"]',
    )!
    const invalidTimeWheel = invalidRoot.container.querySelector<HTMLElement>(
      '[data-slot="time-wheel"]',
    )!
    expect(invalidTimeField.hasAttribute("data-invalid")).toBe(true)
    expect(
      invalidTimeField.querySelector('[aria-invalid="true"]'),
    ).not.toBeNull()
    expect(invalidTimeWheel.hasAttribute("data-invalid")).toBe(true)
  })

  it("renders a single validation alert without duplicate React Aria date field errors for unavailable or out-of-bounds dates", () => {
    const unavailableRoot = createTestRoot()
    unavailableRoot.render(
      <DateTimePicker
        locale="en-US"
        timeZone="Europe/Paris"
        hourCycle={24}
        value={parseZonedDateTime("2026-07-15T10:00+02:00[Europe/Paris]")}
        isDateUnavailable={(date) => date.day === 15}
      >
        <DateTimePickerPanel>
          <DateTimePickerDateField aria-label="Appointment date" />
          <DateTimePickerTimeField aria-label="Appointment time" />
        </DateTimePickerPanel>
      </DateTimePicker>,
    )

    const unavailableDateField =
      unavailableRoot.container.querySelector<HTMLElement>(
        '[data-slot="date-field"]',
      )
    expect(unavailableDateField?.hasAttribute("data-invalid")).toBe(true)
    expect(
      unavailableRoot.container.querySelectorAll('[slot="errorMessage"]'),
    ).toHaveLength(0)
    const unavailableAlerts =
      unavailableRoot.container.querySelectorAll('[role="alert"]')
    expect(unavailableAlerts).toHaveLength(1)
    expect(unavailableAlerts[0]?.textContent).toBe("Choose an available date.")

    const outOfBoundsRoot = createTestRoot()
    outOfBoundsRoot.render(
      <DateTimePicker
        locale="en-US"
        timeZone="Europe/Paris"
        hourCycle={24}
        value={parseZonedDateTime("2026-07-10T10:00+02:00[Europe/Paris]")}
        minValue={parseZonedDateTime("2026-07-14T09:00+02:00[Europe/Paris]")}
      >
        <DateTimePickerPanel>
          <DateTimePickerDateField aria-label="Bounded date" />
          <DateTimePickerTimeField aria-label="Bounded time" />
        </DateTimePickerPanel>
      </DateTimePicker>,
    )

    const boundedDateField =
      outOfBoundsRoot.container.querySelector<HTMLElement>(
        '[data-slot="date-field"]',
      )
    expect(boundedDateField?.hasAttribute("data-invalid")).toBe(true)
    expect(
      outOfBoundsRoot.container.querySelectorAll('[slot="errorMessage"]'),
    ).toHaveLength(0)
    const boundedAlerts =
      outOfBoundsRoot.container.querySelectorAll('[role="alert"]')
    expect(boundedAlerts).toHaveLength(1)
    expect(boundedAlerts[0]?.textContent).toBe("Choose an available date.")
  })

  it("composes date and time updates made in the same React batch without clobbering the first field", () => {
    const onValueChange = vi.fn()
    const root = createTestRoot()
    root.render(
      <DateTimePicker
        locale="en-GB"
        timeZone="Europe/Paris"
        hourCycle={24}
        minuteStep={60}
        minTime={new Time(9, 0)}
        maxTime={new Time(12, 0)}
        commitMode="immediate"
        onValueChange={onValueChange}
      >
        <DateTimePickerPanel>
          <DateTimePickerCalendar
            defaultFocusedValue={parseDate("2026-06-15")}
          />
          <DateTimePickerTimeSlots aria-label="Times" />
        </DateTimePickerPanel>
      </DateTimePicker>,
    )

    const dayCell = root.container.querySelector<HTMLElement>(
      '[data-adaptive-focus="calendar-2026-06-15"]',
    )!
    const slot10 = Array.from(
      root.container.querySelectorAll<HTMLElement>('[role="option"]'),
    ).find((el) => el.textContent === "10:00")!

    act(() => {
      dayCell.click()
      slot10.click()
    })

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith(
      parseZonedDateTime("2026-06-15T10:00+02:00[Europe/Paris]"),
    )
    expect(dayCell.getAttribute("data-selected")).toBe("true")
    expect(slot10.getAttribute("aria-selected")).toBe("true")
  })

  it("hydrates DateTimePickerValue without React 19 mismatch errors when server V8 ICU and client Apple ICU differ in date-time separator", () => {
    const firstOccurrence = parseZonedDateTime(
      "2026-10-25T02:30+02:00[Europe/Paris]",
    )
    const nextValue = parseZonedDateTime("2026-10-25T04:00+01:00[Europe/Paris]")

    const renderPicker = (
      value: typeof firstOccurrence,
      suppressHydrationWarning?: boolean,
    ) => (
      <DateTimePicker
        locale="en-GB"
        timeZone="Europe/Paris"
        hourCycle={24}
        value={value}
      >
        <DateTimePickerValue
          suppressHydrationWarning={suppressHydrationWarning}
        />
      </DateTimePicker>
    )

    const clientHtml = renderToString(renderPicker(firstOccurrence))
    // Simulate Node V8 ICU (", ") vs WebKit Apple ICU (" at ") divergence.
    const divergedServerHtml = clientHtml.includes(", ")
      ? clientHtml.replace(", ", " at ")
      : clientHtml.replace(" at ", ", ")
    expect(divergedServerHtml).not.toBe(clientHtml)

    const hydrateWithHtml = (
      html: string,
      suppressHydrationWarning?: boolean,
    ) => {
      const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
      const previousActEnv = env.IS_REACT_ACT_ENVIRONMENT
      env.IS_REACT_ACT_ENVIRONMENT = true
      const recoverableErrors: string[] = []
      const consoleErrors: string[] = []
      const consoleSpy = vi
        .spyOn(console, "error")
        .mockImplementation((...args: unknown[]) => {
          consoleErrors.push(args.map(String).join(" "))
        })
      const container = document.createElement("div")
      container.innerHTML = html
      document.body.appendChild(container)
      let root: ReturnType<typeof hydrateRoot> | null = null
      try {
        act(() => {
          root = hydrateRoot(
            container,
            renderPicker(firstOccurrence, suppressHydrationWarning),
            {
              onRecoverableError(error) {
                recoverableErrors.push(
                  error instanceof Error ? error.message : String(error),
                )
              },
            },
          )
        })
        if (suppressHydrationWarning === undefined && root) {
          act(() => {
            root!.render(renderPicker(nextValue))
          })
          expect(
            container.querySelector('[data-slot="date-time-picker-value"]')
              ?.textContent,
          ).toContain("04:00")
        }
      } finally {
        if (root) {
          act(() => {
            root!.unmount()
          })
        }
        container.remove()
        consoleSpy.mockRestore()
        if (previousActEnv === undefined) delete env.IS_REACT_ACT_ENVIRONMENT
        else env.IS_REACT_ACT_ENVIRONMENT = previousActEnv
      }
      return { recoverableErrors, consoleErrors }
    }

    // Default DateTimePickerValue hydrates cleanly across ICU separator differences.
    expect(hydrateWithHtml(divergedServerHtml)).toEqual({
      recoverableErrors: [],
      consoleErrors: [],
    })

    // Explicit opt-out proves the test genuinely exercises React 19 hydration mismatch detection.
    const strictResult = hydrateWithHtml(divergedServerHtml, false)
    expect(strictResult.recoverableErrors.length).toBeGreaterThan(0)
  })

  it("memoizes today(timeZone) across unrelated re-renders while updating when timeZone changes", () => {
    vi.useFakeTimers()
    try {
      vi.setSystemTime(new Date("2026-06-30T23:59:59Z"))
      const pressMonthUp = (container: HTMLElement) => {
        const month = container.querySelector<HTMLElement>(
          '[role="spinbutton"][data-type="month"]',
        )!
        act(() => {
          month.focus()
          month.dispatchEvent(
            new KeyboardEvent("keydown", {
              key: "ArrowUp",
              bubbles: true,
              cancelable: true,
            }),
          )
        })
        return month.getAttribute("aria-valuenow")
      }

      // 1. Advancing past midnight UTC and re-rendering with the same timeZone keeps placeholderValue stable at June.
      const stableRoot = createTestRoot()
      const renderStable = (tick: number) =>
        stableRoot.render(
          <div data-tick={tick}>
            <DateTimePicker locale="en-GB" timeZone="UTC" hourCycle={24}>
              <DateTimePickerPanel>
                <DateTimePickerDateField aria-label="Appointment date" />
              </DateTimePickerPanel>
            </DateTimePicker>
          </div>,
        )
      renderStable(0)
      vi.setSystemTime(new Date("2026-07-01T00:00:01Z"))
      renderStable(1)
      expect(pressMonthUp(stableRoot.container)).toBe("6")

      // 2. Changing timeZone dynamically recomputes todayInZone (at 2026-06-30T18:00Z: Honolulu is Jun 30, Kiritimati is Jul 1).
      vi.setSystemTime(new Date("2026-06-30T18:00:00Z"))
      const zoneRoot = createTestRoot()
      const renderZone = (timeZone: string) =>
        zoneRoot.render(
          <DateTimePicker locale="en-GB" timeZone={timeZone} hourCycle={24}>
            <DateTimePickerPanel>
              <DateTimePickerDateField aria-label="Zone date" />
            </DateTimePickerPanel>
          </DateTimePicker>,
        )
      renderZone("Pacific/Honolulu")
      renderZone("Pacific/Kiritimati")
      expect(pressMonthUp(zoneRoot.container)).toBe("7")
    } finally {
      vi.useRealTimers()
    }
  })
})
