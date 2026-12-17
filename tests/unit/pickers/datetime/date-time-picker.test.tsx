// @vitest-environment jsdom
import { act } from "react"
import { parseZonedDateTime, Time } from "@internationalized/date"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import * as dateTimeBase from "@/components/ui/shadcn-extended/date-time-picker-base"
import {
  DateTimePicker,
  DateTimePickerDateField,
  DateTimePickerOccurrence,
  DateTimePickerPanel,
  DateTimePickerTimeField,
  DateTimePickerTimeWheel,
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

  it("keeps DateTimePickerTimeWheel bounded under granularity=second on normal and DST days", () => {
    const resolveSpy = vi.spyOn(dateTimeBase, "resolveDateTime")
    const userUnavailable = vi.fn((_time: Time) => false)
    try {
      // Same-day instant bounds on a non-DST day: must narrow to intervals instead of scanning 86,400 seconds.
      const htmlNormal = renderToString(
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
      expect(htmlNormal).toContain('data-slot="time-wheel"')
      // resolveDateTime is only called for draft resolution, never per-second during wheel build.
      expect(resolveSpy.mock.calls.length).toBeLessThanOrEqual(4)
      expect(userUnavailable.mock.calls.length).toBeLessThan(300)

      resolveSpy.mockClear()

      // DST spring-forward gap day (2026-03-29 02:00..02:59 skipped in Europe/Paris).
      const htmlSpringGap = renderToString(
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
      expect(htmlSpringGap).toContain('data-adaptive-focus="time-wheel-hour-2"')
      expect(resolveSpy.mock.calls.length).toBeLessThanOrEqual(4)

      resolveSpy.mockClear()

      // 30-min spring-forward gap (Australia/Lord_Howe 2026-10-04: 02:00..02:29 skipped, 02:30+ valid).
      const htmlLordHowe = renderToString(
        <DateTimePicker
          locale="en-GB"
          timeZone="Australia/Lord_Howe"
          hourCycle={24}
          granularity="second"
          value={parseZonedDateTime(
            "2026-10-04T02:30+11:00[Australia/Lord_Howe]",
          )}
        >
          <DateTimePickerPanel>
            <DateTimePickerTimeWheel aria-label="Lord Howe wheel" />
          </DateTimePickerPanel>
        </DateTimePicker>,
      )
      expect(htmlLordHowe).toContain(
        'data-adaptive-focus="time-wheel-minute-15"',
      )
      expect(resolveSpy.mock.calls.length).toBeLessThanOrEqual(4)

      resolveSpy.mockClear()

      // Midnight spring-forward gap (America/Sao_Paulo 2018-11-04: 00:00..00:59 skipped).
      const htmlSaoPaulo = renderToString(
        <DateTimePicker
          locale="en-GB"
          timeZone="America/Sao_Paulo"
          hourCycle={24}
          granularity="second"
          value={parseZonedDateTime(
            "2018-11-04T01:00-02:00[America/Sao_Paulo]",
          )}
        >
          <DateTimePickerPanel>
            <DateTimePickerTimeWheel aria-label="Sao Paulo wheel" />
          </DateTimePickerPanel>
        </DateTimePicker>,
      )
      expect(htmlSaoPaulo).toContain('data-adaptive-focus="time-wheel-hour-0"')
      expect(resolveSpy.mock.calls.length).toBeLessThanOrEqual(4)

      resolveSpy.mockClear()

      // Fall-back day with interior instant bounds spanning both occurrences of 02:xx:
      // 02:30+02:00 (00:30Z) .. 02:15+01:00 (01:15Z) -> valid wall times [02:00..02:15] U [02:30..02:59].
      const htmlFallBack = renderToString(
        <DateTimePicker
          locale="en-GB"
          timeZone="Europe/Paris"
          hourCycle={24}
          granularity="second"
          value={parseZonedDateTime("2026-10-25T02:30+02:00[Europe/Paris]")}
          minValue={parseZonedDateTime("2026-10-25T02:30+02:00[Europe/Paris]")}
          maxValue={parseZonedDateTime("2026-10-25T02:15+01:00[Europe/Paris]")}
        >
          <DateTimePickerPanel>
            <DateTimePickerTimeWheel aria-label="Fall-back wheel" />
          </DateTimePickerPanel>
        </DateTimePicker>,
      )
      expect(htmlFallBack).toContain(
        'data-adaptive-focus="time-wheel-minute-20"',
      )
      expect(resolveSpy.mock.calls.length).toBeLessThanOrEqual(4)
    } finally {
      resolveSpy.mockRestore()
    }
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
})
