import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  DateTimePicker,
  DateTimePickerCalendar,
  DateTimePickerNow,
  DateTimePickerPanel,
  DateTimePickerPreset,
  DateTimePickerPresets,
  DateTimePickerTimeColumns,
  DateTimePickerTimeInput,
  DateTimePickerValue,
  useDateTimePicker,
} from "@/components/ui/shadcn-extended/date-time-picker"
import {
  getDstGapsForDay,
  getWallDateTimeParts,
  resolveWallDateTime,
} from "@shadcn-extended/time/dst"
import {
  emulateFineDesktop,
  nextFrames,
  resetEmulation,
  waitForNoEndingOverlays,
} from "../../../setup/browser-helpers"

const SPRING_2026_NY_0100 = new Date(Date.UTC(2026, 2, 8, 6, 0, 0))
const FALLBACK_2026_NY_EARLIER = new Date(Date.UTC(2026, 10, 1, 5, 30, 0))
const FALLBACK_2026_NY_LATER_MS = Date.UTC(2026, 10, 1, 6, 30, 0)

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await emulateFineDesktop(1280, 800)
  await waitForNoEndingOverlays()
})

describe("DateTimePicker WebKit parity", () => {
  it.each([
    ["en-US", "Jun 15, 2026, 10:30"],
    ["fr-FR", "15 juin 2026, 10:30"],
  ])("matches the server date-time separator for %s", async (locale, label) => {
    const view = await render(
      <DateTimePicker
        locale={locale}
        timeZone="America/New_York"
        hourCycle={24}
        defaultValue={new Date("2026-06-15T14:30:00Z")}
      >
        <DateTimePickerValue />
      </DateTimePicker>,
    )
    await expect.element(page.getByText(label, { exact: true })).toBeVisible()
    await view.unmount()
  })

  it("matches WebKit Intl and TZDate DST parity across spring-forward, fall-back, and partial-hour gaps", async () => {
    // 1. Pure WebKit Intl.DateTimeFormat DST resolution parity across tricky IANA zones
    const nySpringCompatible = resolveWallDateTime(
      { year: 2026, month: 3, day: 8, hour: 2, minute: 30, second: 0 },
      { timeZone: "America/New_York", disambiguation: "compatible" },
    )
    expect(nySpringCompatible.status).toBe("nonexistent")
    expect(nySpringCompatible.epochMs).toBe(Date.UTC(2026, 2, 8, 7, 30, 0))

    const nySpringEarlier = resolveWallDateTime(
      { year: 2026, month: 3, day: 8, hour: 2, minute: 30, second: 0 },
      { timeZone: "America/New_York", disambiguation: "earlier" },
    )
    expect(nySpringEarlier.epochMs).toBe(Date.UTC(2026, 2, 8, 6, 30, 0))

    const nySpringReject = resolveWallDateTime(
      { year: 2026, month: 3, day: 8, hour: 2, minute: 30, second: 0 },
      { timeZone: "America/New_York", disambiguation: "reject" },
    )
    expect(nySpringReject.status).toBe("nonexistent")
    expect(nySpringReject.epochMs).toBeUndefined()

    const nyFallLater = resolveWallDateTime(
      { year: 2026, month: 11, day: 1, hour: 1, minute: 30, second: 0 },
      { timeZone: "America/New_York", disambiguation: "later" },
    )
    expect(nyFallLater.status).toBe("ambiguous")
    expect(nyFallLater.epochMs).toBe(FALLBACK_2026_NY_LATER_MS)
    expect(
      getWallDateTimeParts(new Date(nyFallLater.epochMs!), "America/New_York"),
    ).toMatchObject({
      year: 2026,
      month: 11,
      day: 1,
      hour: 1,
      minute: 30,
      second: 0,
    })

    expect(
      getDstGapsForDay(
        { year: 2026, month: 10, day: 4 },
        "Australia/Lord_Howe",
      ),
    ).toEqual([{ startSecond: 7200, endSecond: 9000 }])
    expect(
      getDstGapsForDay({ year: 2026, month: 3, day: 8 }, "America/Havana"),
    ).toEqual([{ startSecond: 0, endSecond: 3600 }])
    expect(
      getDstGapsForDay({ year: 2011, month: 12, day: 30 }, "Pacific/Apia"),
    ).toEqual([{ startSecond: 0, endSecond: 86400 }])

    // 2. Live DateTimePicker TZDate emission on fall-back occurrence toggle + spring-forward disabled hour
    const onValueChange = vi.fn()

    function OccurrenceToggleButton() {
      const { state, actions } = useDateTimePicker()
      return (
        <button
          type="button"
          data-dst-status={state.dst.status}
          onClick={() => actions.setAmbiguousOccurrence("later")}
        >
          Use later occurrence
        </button>
      )
    }

    const view = await render(
      <>
        <DateTimePicker
          defaultValue={FALLBACK_2026_NY_EARLIER}
          timeZone="America/New_York"
          locale="en-US"
          onValueChange={onValueChange}
        >
          <DateTimePickerPanel>
            <OccurrenceToggleButton />
            <DateTimePickerCalendar />
            <DateTimePickerTimeColumns />
          </DateTimePickerPanel>
        </DateTimePicker>
        <DateTimePicker
          defaultValue={SPRING_2026_NY_0100}
          timeZone="America/New_York"
          locale="en-US"
          hourCycle={24}
        >
          <DateTimePickerPanel data-spring-panel="">
            <DateTimePickerTimeColumns />
          </DateTimePickerPanel>
        </DateTimePicker>
      </>,
    )

    await nextFrames(3)

    const toggleBtn = page.getByRole("button", { name: "Use later occurrence" })
    expect(toggleBtn.element().getAttribute("data-dst-status")).toBe(
      "ambiguous",
    )
    await toggleBtn.click()
    await nextFrames(2)

    expect(onValueChange).toHaveBeenCalledTimes(1)
    const emitted = onValueChange.mock.calls[0]?.[0] as Date & {
      readonly timeZone?: string
    }
    expect(emitted).toBeInstanceOf(Date)
    expect(emitted.timeZone).toBe("America/New_York")
    expect(emitted.getTime()).toBe(FALLBACK_2026_NY_LATER_MS)

    const springHour2 = document.querySelector<HTMLElement>(
      '[data-spring-panel] [data-column="hour"] [data-option-key="2"]',
    )!
    expect(springHour2.getAttribute("aria-disabled")).toBe("true")
    expect(springHour2.hasAttribute("data-dst-nonexistent")).toBe(true)

    await view.unmount()
  })

  it("enforces ADR-0014 §2 blur-discard safety on DateTimePickerNow and DateTimePickerPreset in WebKit", async () => {
    const onInvalidInput = vi.fn()
    const onValueChange = vi.fn()
    const nowInstant = new Date("2026-06-18T09:30:00.000Z")
    const presetInstant = new Date("2026-06-20T14:00:00.000Z")

    const view = await render(
      <DateTimePicker
        timeZone="UTC"
        locale="en-US"
        hourCycle={24}
        getNow={() => nowInstant}
        onInvalidInput={onInvalidInput}
        onValueChange={onValueChange}
      >
        <DateTimePickerPanel>
          <DateTimePickerPresets aria-label="WebKit blur discard presets">
            <DateTimePickerPreset
              value={presetInstant}
              data-testid="webkit-preset"
            >
              June 20
            </DateTimePickerPreset>
          </DateTimePickerPresets>
          <DateTimePickerTimeInput aria-label="WebKit time input" />
          <DateTimePickerNow data-testid="webkit-now" />
        </DateTimePickerPanel>
      </DateTimePicker>,
    )
    await nextFrames(2)

    const input = page
      .getByLabelText("WebKit time input")
      .element() as HTMLInputElement

    await userEvent.click(input)
    await userEvent.type(input, "invalid-text")
    await page.getByTestId("webkit-now").click()
    await nextFrames(2)
    expect(onInvalidInput).not.toHaveBeenCalled()
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect((onValueChange.mock.calls[0]?.[0] as Date).getTime()).toBe(
      nowInstant.getTime(),
    )

    await userEvent.click(input)
    await userEvent.clear(input)
    await userEvent.type(input, "still-invalid")
    await page.getByTestId("webkit-preset").click()
    await nextFrames(2)
    expect(onInvalidInput).not.toHaveBeenCalled()
    expect(onValueChange).toHaveBeenCalledTimes(2)
    expect((onValueChange.mock.calls[1]?.[0] as Date).getTime()).toBe(
      presetInstant.getTime(),
    )

    await view.unmount()
  })
})
