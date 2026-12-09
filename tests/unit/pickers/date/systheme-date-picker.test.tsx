import { createRef, type ComponentProps, type MouseEvent } from "react"
import { renderToString } from "react-dom/server"
import { getDefaultClassNames } from "react-day-picker"
import { fr } from "react-day-picker/locale"
import { describe, expect, it, vi } from "vitest"

import { Button } from "@/components/ui/button"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  useDatePickerBase,
  type DatePickerBaseContextValue,
} from "@/components/ui/date-picker-base"
import datePickerBaseManifest from "../../../../registry/shadcn/ui/pickers/date/date-picker-base.manifest.json"
import systhemeDatePickerManifest from "../../../../registry/shadcn/ui/pickers/date/systheme-date-picker.manifest.json"
import {
  usePickerShellChrome,
  type PickerShellFamilyConfig,
} from "@/components/ui/picker-shell"
import {
  useSelectionCommitContext,
  type SelectionCommitState,
} from "@/components/ui/selection-commit"
import {
  SysthemeDatePicker,
  SysthemeDatePickerApply,
  SysthemeDatePickerCalendar,
  SysthemeDatePickerCancel,
  SysthemeDatePickerClear,
  SysthemeDatePickerClose,
  SysthemeDatePickerContent,
  SysthemeDatePickerDescription,
  SysthemeDatePickerFooter,
  SysthemeDatePickerHeader,
  SysthemeDatePickerPreset,
  SysthemeDatePickerPresets,
  SysthemeDatePickerReset,
  SysthemeDatePickerTitle,
  SysthemeDatePickerTrigger,
  SysthemeDatePickerValue,
  useDatePicker,
  type UseDatePickerResult,
} from "@/components/ui/systheme-date-picker"
import {
  SysthemeDateRangePickerCalendar,
  SysthemeDateRangePickerPreset,
  SysthemeDateRangePickerTrigger,
  SysthemeDateRangePickerValue,
} from "@/components/ui/systheme-date-range-picker"
import { SysthemeDatePickerDemo } from "../../../../registry/shadcn/examples/pickers/systheme-date-picker-demo"

describe("SysthemeDatePicker SSR", () => {
  it("renders closed trigger with custom placeholder and zero hardcoded English text", () => {
    const html = renderToString(
      <SysthemeDatePicker>
        <SysthemeDatePickerTrigger render={<Button variant="outline" />}>
          <SysthemeDatePickerValue placeholder="Choisir une date" />
        </SysthemeDatePickerTrigger>
        <SysthemeDatePickerContent>
          <SysthemeDatePickerHeader>
            <SysthemeDatePickerTitle>Date</SysthemeDatePickerTitle>
            <SysthemeDatePickerDescription>
              Selectionner un jour
            </SysthemeDatePickerDescription>
          </SysthemeDatePickerHeader>
          <SysthemeDatePickerPresets>
            <SysthemeDatePickerPreset value={(today) => today}>
              Aujourd&apos;hui
            </SysthemeDatePickerPreset>
          </SysthemeDatePickerPresets>
          <SysthemeDatePickerCalendar />
          <SysthemeDatePickerFooter>
            <SysthemeDatePickerClear>Effacer</SysthemeDatePickerClear>
            <SysthemeDatePickerReset>Reinitialiser</SysthemeDatePickerReset>
            <SysthemeDatePickerCancel>Annuler</SysthemeDatePickerCancel>
            <SysthemeDatePickerApply>Appliquer</SysthemeDatePickerApply>
          </SysthemeDatePickerFooter>
        </SysthemeDatePickerContent>
      </SysthemeDatePicker>,
    )

    expect(html).toContain("Choisir une date")
    expect(html).toContain('data-placeholder=""')
    expect(html).not.toContain("Pick a date")
    expect(html).not.toContain("Select a date")
  })

  it("renders formatted committed Date honoring locale and IANA timeZone on SSR", () => {
    const fixedDate = new Date("2026-07-15T23:30:00.000Z")
    const expectedTokyo = new Intl.DateTimeFormat("en-US", {
      dateStyle: "medium",
      timeZone: "Asia/Tokyo",
    }).format(fixedDate)
    const expectedFr = new Intl.DateTimeFormat("fr-FR", {
      dateStyle: "medium",
      timeZone: "UTC",
    }).format(fixedDate)

    const tokyoHtml = renderToString(
      <SysthemeDatePicker
        defaultValue={fixedDate}
        locale={{ code: "en-US" }}
        timeZone="Asia/Tokyo"
      >
        <SysthemeDatePickerTrigger render={<Button variant="outline" />}>
          <SysthemeDatePickerValue />
        </SysthemeDatePickerTrigger>
        <SysthemeDatePickerContent>
          <SysthemeDatePickerCalendar />
        </SysthemeDatePickerContent>
      </SysthemeDatePicker>,
    )

    expect(tokyoHtml).toContain(expectedTokyo)

    const frHtml = renderToString(
      <SysthemeDatePicker
        defaultValue={fixedDate}
        locale={{ code: "fr-FR" }}
        timeZone="UTC"
      >
        <SysthemeDatePickerTrigger render={<Button variant="outline" />}>
          <SysthemeDatePickerValue />
        </SysthemeDatePickerTrigger>
        <SysthemeDatePickerContent>
          <SysthemeDatePickerCalendar />
        </SysthemeDatePickerContent>
      </SysthemeDatePicker>,
    )

    expect(frHtml).toContain(expectedFr)
  })

  it("supports format and children overrides on SysthemeDatePickerValue plus optional aria-live slot", () => {
    const fixedDate = new Date("2026-07-15T12:00:00.000Z")

    const formattedHtml = renderToString(
      <SysthemeDatePicker
        defaultValue={fixedDate}
        getSelectionAnnouncement={(d) => (d ? `ISO:${d.toISOString()}` : "")}
      >
        <SysthemeDatePickerTrigger render={<Button variant="outline" />}>
          <SysthemeDatePickerValue
            format={(d) => `Custom:${d.getUTCFullYear()}`}
          />
        </SysthemeDatePickerTrigger>
        <SysthemeDatePickerContent>
          <SysthemeDatePickerClose />
          <SysthemeDatePickerCalendar />
        </SysthemeDatePickerContent>
      </SysthemeDatePicker>,
    )

    expect(formattedHtml).toContain("Custom:2026")
    expect(formattedHtml).toContain('aria-live="polite"')

    const renderPropHtml = renderToString(
      <SysthemeDatePicker defaultValue={fixedDate}>
        <SysthemeDatePickerTrigger render={<Button variant="outline" />}>
          <SysthemeDatePickerValue>
            {(d) => (d ? `Fn:${d.getUTCMonth() + 1}` : "Empty")}
          </SysthemeDatePickerValue>
        </SysthemeDatePickerTrigger>
        <SysthemeDatePickerContent>
          <SysthemeDatePickerCalendar />
        </SysthemeDatePickerContent>
      </SysthemeDatePicker>,
    )

    expect(renderPropHtml).toContain("Fn:7")
  })

  it("renders SysthemeDatePickerDemo cleanly during SSR", () => {
    const html = renderToString(<SysthemeDatePickerDemo />)
    expect(html).toContain('data-date-picker-trigger=""')
    expect(html).toContain('data-slot="date-picker-value"')
  })

  it("renders presets with default aria-label, aria-current (not aria-pressed), and coarse 44px touch sizing", () => {
    const fixedDate = new Date(2026, 6, 15)
    const html = renderToString(
      <SysthemeDatePicker
        defaultValue={fixedDate}
        today={fixedDate}
        getSelectionAnnouncement={(d) => (d ? d.toISOString() : "Cleared")}
      >
        <SysthemeDatePickerPresets>
          <SysthemeDatePickerPreset value={(today) => today}>
            Today
          </SysthemeDatePickerPreset>
          <SysthemeDatePickerPreset value={new Date(2026, 6, 16)}>
            Tomorrow
          </SysthemeDatePickerPreset>
        </SysthemeDatePickerPresets>
      </SysthemeDatePicker>,
    )

    expect(html).toContain('aria-label="Date presets"')
    expect(html).toContain('aria-current="true"')
    expect(html).not.toContain("aria-pressed")
    expect(html).toContain("any-pointer-coarse:min-h-11")
    expect(html).toContain('data-announcement-seq="0"')
  })

  it("renders calendar adapter without dark:hover:text-foreground, nav p-0, or rdp-day on day_button and supports ref", () => {
    const defaultClasses = getDefaultClassNames()
    const calendarRef = createRef<HTMLDivElement>()
    const html = renderToString(
      <SysthemeDatePicker
        defaultValue={new Date(2026, 6, 15)}
        defaultMonth={new Date(2026, 6, 1)}
      >
        <SysthemeDatePickerCalendar
          ref={calendarRef}
          captionLayout="dropdown"
          startMonth={new Date(2025, 0, 1)}
          endMonth={new Date(2027, 11, 1)}
        />
      </SysthemeDatePicker>,
    )

    expect(html).not.toContain("dark:hover:text-foreground")
    expect(html).toContain(defaultClasses.day_button)
    // Prev/next buttons use size="icon" without manual p-0 override.
    const prevButtonMatch = html.match(
      new RegExp(`<button[^>]*${defaultClasses.button_previous}[^>]*>`),
    )
    expect(prevButtonMatch?.[0]).toBeDefined()
    expect(prevButtonMatch?.[0]).not.toContain(" p-0")
    // day_button should not duplicate rdp-day from td.
    const dayButtonMatch = html.match(
      new RegExp(`<button[^>]*${defaultClasses.day_button}[^>]*>`),
    )
    expect(dayButtonMatch?.[0]).toBeDefined()
    expect(dayButtonMatch?.[0]).not.toMatch(
      new RegExp(`\\b${defaultClasses.day}\\b`),
    )
  })

  it("exposes discriminated mode='single' on DatePickerBaseMeta and throws on cross-nesting range parts", () => {
    let captured: DatePickerBaseContextValue<
      Date | undefined,
      "single"
    > | null = null

    function Probe() {
      captured = useDatePickerBase("single")
      return null
    }

    renderToString(
      <SysthemeDatePicker
        month={new Date(2026, 6, 15)}
        today={new Date(2026, 6, 15)}
      >
        <Probe />
      </SysthemeDatePicker>,
    )

    expect(captured).not.toBeNull()
    expect(captured!.meta.mode).toBe("single")
    expect(captured!.state.month.getFullYear()).toBe(2026)
    expect(captured!.state.month.getMonth()).toBe(6)
    expect(captured!.state.month.getDate()).toBe(1)
    expect(captured!.state.resolvedToday.getHours()).toBe(0)

    expect(() =>
      renderToString(
        <SysthemeDatePicker>
          <SysthemeDateRangePickerValue />
        </SysthemeDatePicker>,
      ),
    ).toThrow(/range.*single/i)

    expect(() =>
      renderToString(
        <SysthemeDatePicker>
          <SysthemeDateRangePickerTrigger />
        </SysthemeDatePicker>,
      ),
    ).toThrow(/range.*single/i)

    expect(() =>
      renderToString(
        <SysthemeDatePicker>
          <SysthemeDateRangePickerCalendar />
        </SysthemeDatePicker>,
      ),
    ).toThrow(/range.*single/i)

    expect(() =>
      renderToString(
        <SysthemeDatePicker>
          <SysthemeDateRangePickerPreset
            value={{ from: new Date(2026, 6, 1), to: new Date(2026, 6, 5) }}
          />
        </SysthemeDatePicker>,
      ),
    ).toThrow(/range.*single/i)
  })

  it("preserves react-day-picker v10 Today/selected day labels and locale translations while honoring explicit consumer labels", () => {
    const today = new Date(2026, 6, 15)
    const selected = new Date(2026, 6, 20)

    const defaultHtml = renderToString(
      <SysthemeDatePicker
        defaultValue={selected}
        defaultMonth={new Date(2026, 6, 1)}
        today={today}
      >
        <SysthemeDatePickerCalendar />
      </SysthemeDatePicker>,
    )

    expect(defaultHtml).toMatch(/aria-label="Today, [^"]*July 15[^"]*"/)
    expect(defaultHtml).toMatch(/aria-label="[^"]*July 20[^"]*, selected"/)

    const frHtml = renderToString(
      <SysthemeDatePicker
        defaultValue={selected}
        defaultMonth={new Date(2026, 6, 1)}
        today={today}
        locale={fr}
      >
        <SysthemeDatePickerCalendar />
      </SysthemeDatePicker>,
    )

    expect(frHtml).toMatch(
      /aria-label="Aujourd(?:&#x27;|')hui, [^"]*15 juillet[^"]*"/,
    )
    expect(frHtml).toMatch(/aria-label="[^"]*20 juillet[^"]*, sélectionné"/)

    const customHtml = renderToString(
      <SysthemeDatePicker
        defaultValue={selected}
        defaultMonth={new Date(2026, 6, 1)}
        today={today}
        locale={fr}
      >
        <SysthemeDatePickerCalendar
          labels={{
            labelDayButton: (date, modifiers) =>
              `Custom:${date.getDate()}${modifiers.selected ? ":sel" : ""}`,
          }}
        />
      </SysthemeDatePicker>,
    )

    expect(customHtml).toContain('aria-label="Custom:15"')
    expect(customHtml).toContain('aria-label="Custom:20:sel"')
  })

  it("forwards resetValue, aligns canClear with required, and exposes announceReset on DatePickerBaseActions", () => {
    const selected = new Date(2026, 6, 20)
    const baseline = new Date(2026, 6, 10)
    let capturedCommit: SelectionCommitState<Date | undefined> | null = null
    let capturedBase: DatePickerBaseContextValue<
      Date | undefined,
      "single"
    > | null = null

    function Probe() {
      capturedCommit = useSelectionCommitContext<Date | undefined>().state
      capturedBase = useDatePickerBase("single")
      return null
    }

    renderToString(
      <SysthemeDatePicker
        value={selected}
        resetValue={baseline}
        required
        onValueChange={() => {}}
      >
        <Probe />
      </SysthemeDatePicker>,
    )

    expect(capturedCommit!.resetValue?.getTime()).toBe(baseline.getTime())
    expect(capturedCommit!.canClear).toBe(false)
    expect(capturedCommit!.canReset).toBe(true)
    expect(typeof capturedBase!.actions.announceReset).toBe("function")
  })

  it("re-zones uncontrolledMonth in resolvedTimeZone and guards invalid Date/timeZone inputs on SSR", () => {
    // 2026-12-01T00:00:00.000Z is Dec 1 in Asia/Tokyo and Nov 30 in America/New_York
    const boundary = new Date("2026-12-01T00:00:00.000Z")

    let tokyoMonth: Date | undefined
    let nyMonth: Date | undefined

    function MonthProbe({
      onRead,
    }: {
      readonly onRead: (month: Date) => void
    }) {
      const { state } = useDatePickerBase("single")
      onRead(state.month)
      return null
    }

    renderToString(
      <SysthemeDatePicker defaultValue={boundary} timeZone="Asia/Tokyo">
        <MonthProbe onRead={(m) => (tokyoMonth = m)} />
      </SysthemeDatePicker>,
    )
    renderToString(
      <SysthemeDatePicker defaultValue={boundary} timeZone="America/New_York">
        <MonthProbe onRead={(m) => (nyMonth = m)} />
      </SysthemeDatePicker>,
    )

    expect(tokyoMonth?.getFullYear()).toBe(2026)
    expect(tokyoMonth?.getMonth()).toBe(11)
    expect(nyMonth?.getFullYear()).toBe(2026)
    expect(nyMonth?.getMonth()).toBe(10)

    // Invalid defaultValue and defaultMonth fall back safely without RangeError
    const invalidHtml = renderToString(
      <SysthemeDatePicker
        defaultValue={new Date(Number.NaN)}
        defaultMonth={new Date(Number.NaN)}
      >
        <SysthemeDatePickerTrigger render={<Button variant="outline" />}>
          <SysthemeDatePickerValue placeholder="Safe empty" />
        </SysthemeDatePickerTrigger>
        <SysthemeDatePickerCalendar />
      </SysthemeDatePicker>,
    )
    expect(invalidHtml).toContain("Safe empty")
    expect(invalidHtml).toContain('data-placeholder=""')
  })

  it("supports layout='bottom', logical RTL me-auto default footer, and omits type='button' on polymorphic non-button presets during SSR", () => {
    const fixedDate = new Date(2026, 6, 15)
    const html = renderToString(
      <SysthemeDatePicker
        defaultValue={fixedDate}
        today={fixedDate}
        commitMode="staged"
      >
        <SysthemeDatePickerPresets layout="bottom">
          <SysthemeDatePickerPreset
            value={(today) => today}
            render={<div />}
            nativeButton={false}
          >
            Today chip
          </SysthemeDatePickerPreset>
        </SysthemeDatePickerPresets>
        <SysthemeDatePickerFooter />
      </SysthemeDatePicker>,
    )

    expect(html).toContain('data-presets-layout="bottom"')
    expect(html).toContain("me-auto")
    expect(html).not.toContain("mr-auto")
    const presetTagMatch = html.match(
      /<div[^>]*data-slot="date-picker-preset"[^>]*>/,
    )
    expect(presetTagMatch?.[0]).toBeDefined()
    expect(presetTagMatch?.[0]).not.toContain('type="button"')
  })

  it("serializes iso-date in active timeZone (without UTC drift), supports root control props, BCP 47 string locale, and public useDatePicker() while keeping enableLiveRegion internal", async () => {
    const pickerMod = await import("@/components/ui/systheme-date-picker")
    const helpersMod = await import("@/lib/date-picker-helpers")

    // 2026-03-15T01:30:00.000Z is Mar 14 in America/New_York and Mar 15 in UTC
    const utcBoundary = new Date("2026-03-15T01:30:00.000Z")
    expect(
      helpersMod.formatDateFormValue(
        utcBoundary,
        "iso-date",
        "America/New_York",
      ),
    ).toBe("2026-03-14")
    expect(
      helpersMod.formatDateFormValue(utcBoundary, "iso-date", "Asia/Tokyo"),
    ).toBe("2026-03-15")
    expect(
      helpersMod.formatDateFormValue(
        utcBoundary,
        "iso-utc",
        "America/New_York",
      ),
    ).toBe("2026-03-15T01:30:00.000Z")
    expect(
      helpersMod.formatDateFormValue(
        utcBoundary,
        (d, { timeZone }) => `${timeZone ?? "local"}:${d.getUTCDate()}`,
        "America/New_York",
      ),
    ).toBe("America/New_York:15")

    let capturedHook: ReturnType<typeof pickerMod.useDatePicker> | null = null
    function HookProbe() {
      capturedHook = pickerMod.useDatePicker()
      return null
    }

    const html = renderToString(
      <SysthemeDatePicker
        id="booking-date"
        name="bookingDate"
        form="checkout-form"
        defaultValue={utcBoundary}
        timeZone="America/New_York"
        locale="fr-FR"
        disabled
        readOnly
        aria-invalid
        closeOnCommit={false}
      >
        <HookProbe />
        <SysthemeDatePickerTrigger render={<Button variant="outline" />}>
          <SysthemeDatePickerValue placeholder="Pick date" />
        </SysthemeDatePickerTrigger>
        <SysthemeDatePickerCalendar />
      </SysthemeDatePicker>,
    )

    // Hidden proxy serializes iso-date in America/New_York -> 2026-03-14 (not 2026-03-15!)
    expect(html).toContain('name="bookingDate"')
    expect(html).toContain('form="checkout-form"')
    expect(html).toContain('value="2026-03-14"')
    expect(html).toContain('aria-invalid="true"')
    expect(html).toContain('data-readonly=""')
    // BCP 47 string locale formats trigger value in French without crashing CalendarAdapter
    expect(html).toContain("mars")

    expect(capturedHook).not.toBeNull()
    expect(capturedHook!.state.disabled).toBe(true)
    expect(capturedHook!.state.readOnly).toBe(true)
    expect(capturedHook!.state.invalid).toBe(true)
    expect(capturedHook!.meta.id).toBe("booking-date")
    expect(capturedHook!.meta.timeZone).toBe("America/New_York")
    expect(typeof capturedHook!.actions.select).toBe("function")
    expect(typeof capturedHook!.actions.setValue).toBe("function")
    expect(typeof capturedHook!.actions.setMonth).toBe("function")
    expect(typeof capturedHook!.actions.commit).toBe("function")
    expect(typeof capturedHook!.actions.clear).toBe("function")
    expect(typeof capturedHook!.actions.reset).toBe("function")
    expect(typeof capturedHook!.actions.cancel).toBe("function")
    expect(typeof capturedHook!.actions.discard).toBe("function")
    expect(typeof capturedHook!.actions.setOpen).toBe("function")
  })

  it("aligns calendar-level timeZone overrides both eastward (Next Month) and westward without month stall or drift", () => {
    // 1. Eastward calendar override: root America/Los_Angeles (UTC-7), calendar Asia/Tokyo (UTC+9).
    // 2026-07-01T00:00:00+09:00 is 2026-06-30T15:00:00Z (June 30 in LA, July 1 in Tokyo).
    const onMonthChange = vi.fn<(nextMonth: Date) => void>()
    let capturedEast: DatePickerBaseContextValue<
      Date | undefined,
      "single"
    > | null = null
    function EastProbe() {
      capturedEast = useDatePickerBase("single")
      return null
    }
    renderToString(
      <SysthemeDatePicker
        timeZone="America/Los_Angeles"
        defaultMonth={new Date("2026-06-15T12:00:00.000Z")}
        onMonthChange={onMonthChange}
      >
        <EastProbe />
        <SysthemeDatePickerCalendar timeZone="Asia/Tokyo" />
      </SysthemeDatePicker>,
    )

    expect(capturedEast).not.toBeNull()
    capturedEast!.actions.setMonth(
      new Date("2026-06-30T15:00:00.000Z"),
      "Asia/Tokyo",
    )
    expect(onMonthChange).toHaveBeenCalledTimes(1)
    const emitted = onMonthChange.mock.calls[0]![0]
    expect(emitted.getFullYear()).toBe(2026)
    expect(emitted.getMonth()).toBe(6) // July (0-indexed), NOT stalled on June (5)!

    // 2. Westward calendar override: root Asia/Tokyo (UTC+9), calendar America/Los_Angeles (UTC-7).
    // Root state.month is 2026-06-01T00:00+09:00 (2026-05-31T15:00Z); calendar must still render June 2026, not May 2026.
    const westHtml = renderToString(
      <SysthemeDatePicker
        timeZone="Asia/Tokyo"
        defaultMonth={new Date("2026-06-15T12:00:00.000Z")}
      >
        <SysthemeDatePickerCalendar timeZone="America/Los_Angeles" />
      </SysthemeDatePicker>,
    )
    expect(westHtml).toContain("June 2026")
    expect(westHtml).not.toContain("May 2026")
  })

  it("projects single-date calendar selection and selected highlight across calendar timeZone overrides", () => {
    // Root UTC, Calendar Asia/Tokyo (+09:00): clicking June 12 in Tokyo produces
    // 2026-06-11T15:00:00.000Z in DayPicker, which must project to June 12 in root UTC.
    const onValueChange = vi.fn<(next: Date | undefined) => void>()
    const capturedDayButtons = new Map<
      string,
      NonNullable<ComponentProps<"button">["onClick"]>
    >()

    renderToString(
      <SysthemeDatePicker
        timeZone="UTC"
        defaultMonth={new Date("2026-06-01T00:00:00.000Z")}
        onValueChange={onValueChange}
      >
        <SysthemeDatePickerCalendar
          timeZone="Asia/Tokyo"
          components={{
            DayButton: ({ day, modifiers: _modifiers, onClick, ...rest }) => {
              if (onClick !== undefined) {
                capturedDayButtons.set(day.isoDate, onClick)
              }
              return <button type="button" {...rest} />
            },
          }}
        />
      </SysthemeDatePicker>,
    )

    const clickJune12 = capturedDayButtons.get("2026-06-12")
    expect(clickJune12).toBeDefined()
    clickJune12!({
      preventDefault() {},
      stopPropagation() {},
    } as MouseEvent<HTMLButtonElement>)

    expect(onValueChange).toHaveBeenCalledTimes(1)
    const emitted = onValueChange.mock.calls[0]![0]
    expect(emitted).toBeInstanceOf(Date)
    expect(emitted!.getUTCFullYear()).toBe(2026)
    expect(emitted!.getUTCMonth()).toBe(5)
    expect(emitted!.getUTCDate()).toBe(12)

    // Symmetric display direction: root Asia/Tokyo with Tokyo June 12 (2026-06-11T15:00Z),
    // Calendar UTC must highlight June 12 (not June 11).
    const tokyoJune12 = new Date("2026-06-11T15:00:00.000Z")
    const utcCalendarHtml = renderToString(
      <SysthemeDatePicker
        timeZone="Asia/Tokyo"
        defaultValue={tokyoJune12}
        defaultMonth={new Date("2026-06-15T00:00:00.000Z")}
      >
        <SysthemeDatePickerCalendar timeZone="UTC" />
      </SysthemeDatePicker>,
    )
    expect(utcCalendarHtml).toMatch(/aria-label="[^"]*June 12[^"]*, selected"/)
    expect(utcCalendarHtml).not.toMatch(
      /aria-label="[^"]*June 11[^"]*, selected"/,
    )
  })

  it("emits data-required on button Trigger (avoiding invalid aria-required on role=button), emits aria-required on combobox-role Trigger, forwards root ARIA attributes with trigger precedence, and accepts cancelable onValueChange", () => {
    const requiredButtonHtml = renderToString(
      <SysthemeDatePicker
        required
        aria-label="Appointment date"
        aria-labelledby="appt-label"
        aria-describedby="appt-hint"
        onValueChange={() => false}
      >
        <SysthemeDatePickerTrigger render={<Button variant="outline" />}>
          <SysthemeDatePickerValue placeholder="Pick date" />
        </SysthemeDatePickerTrigger>
      </SysthemeDatePicker>,
    )

    expect(requiredButtonHtml).toContain('data-required=""')
    expect(requiredButtonHtml).not.toContain('aria-required="true"')
    expect(requiredButtonHtml).toContain('aria-label="Appointment date"')
    expect(requiredButtonHtml).toContain('aria-labelledby="appt-label"')
    expect(requiredButtonHtml).toContain('aria-describedby="appt-hint"')

    const comboboxRoleHtml = renderToString(
      <SysthemeDatePicker required>
        <SysthemeDatePickerTrigger
          role="combobox"
          render={<Button variant="outline" />}
        >
          <SysthemeDatePickerValue placeholder="Pick date" />
        </SysthemeDatePickerTrigger>
      </SysthemeDatePicker>,
    )

    expect(comboboxRoleHtml).toContain('aria-required="true"')
    expect(comboboxRoleHtml).toContain('data-required=""')

    const overrideHtml = renderToString(
      <SysthemeDatePicker
        required
        aria-label="Root label"
        aria-labelledby="root-labelled"
        aria-describedby="root-described"
      >
        <SysthemeDatePickerTrigger
          role="combobox"
          render={<Button variant="outline" />}
          aria-required={false}
          aria-label="Trigger label"
          aria-labelledby="trigger-labelled"
          aria-describedby="trigger-described"
        >
          <SysthemeDatePickerValue placeholder="Pick date" />
        </SysthemeDatePickerTrigger>
      </SysthemeDatePicker>,
    )

    expect(overrideHtml).toContain('aria-required="false"')
    expect(overrideHtml).toContain('data-required=""')
    expect(overrideHtml).toContain('aria-label="Trigger label"')
    expect(overrideHtml).toContain('aria-labelledby="trigger-labelled"')
    expect(overrideHtml).toContain('aria-describedby="trigger-described"')
    expect(overrideHtml).not.toContain("Root label")
  })

  it("enforces readOnly and disabled locks across canClear, family commit actions, Preset, and Trigger even with explicit disabled={false}", () => {
    const selected = new Date("2026-06-15T00:00:00.000Z")
    const baseline = new Date("2026-06-10T00:00:00.000Z")
    const onValueChange = vi.fn<(next: Date | undefined) => void>()
    const announceSpy = vi.fn<(next: Date | undefined) => string>(() => "ok")

    let readOnlyCommit: SelectionCommitState<Date | undefined> | null = null
    let readOnlyFamily: PickerShellFamilyConfig | undefined

    function ReadOnlyProbe() {
      readOnlyCommit = useSelectionCommitContext<Date | undefined>().state
      readOnlyFamily = usePickerShellChrome().family
      return null
    }

    const readOnlyHtml = renderToString(
      <SysthemeDatePicker
        defaultValue={selected}
        resetValue={baseline}
        readOnly
        onValueChange={onValueChange}
        getSelectionAnnouncement={announceSpy}
      >
        <ReadOnlyProbe />
        <SysthemeDatePickerTrigger disabled={false}>
          Open
        </SysthemeDatePickerTrigger>
        <SysthemeDatePickerPresets>
          <SysthemeDatePickerPreset value={baseline} disabled={false}>
            Baseline
          </SysthemeDatePickerPreset>
        </SysthemeDatePickerPresets>
        <SysthemeDatePickerFooter>
          <SysthemeDatePickerClear disabled={false}>
            Clear
          </SysthemeDatePickerClear>
          <SysthemeDatePickerReset disabled={false}>
            Reset
          </SysthemeDatePickerReset>
          <SysthemeDatePickerApply disabled={false}>
            Apply
          </SysthemeDatePickerApply>
        </SysthemeDatePickerFooter>
      </SysthemeDatePicker>,
    )

    expect(readOnlyCommit!.canClear).toBe(false)
    // Preset button must stay disabled on readOnly even with disabled={false}
    const presetMatch = readOnlyHtml.match(
      /<button[^>]*data-slot="date-picker-preset"[^>]*>/,
    )
    expect(presetMatch?.[0]).toContain('disabled=""')

    // Direct family commit handlers must guard on readOnly and never emit or announce
    readOnlyFamily?.onClear?.()
    readOnlyFamily?.onReset?.()
    readOnlyFamily?.onApply?.()
    expect(onValueChange).not.toHaveBeenCalled()
    expect(announceSpy).not.toHaveBeenCalled()

    // Root disabled must also lock canClear, Trigger, Preset, and family handlers even with disabled={false}
    let disabledCommit: SelectionCommitState<Date | undefined> | null = null
    let disabledFamily: PickerShellFamilyConfig | undefined

    function DisabledProbe() {
      disabledCommit = useSelectionCommitContext<Date | undefined>().state
      disabledFamily = usePickerShellChrome().family
      return null
    }

    const disabledHtml = renderToString(
      <SysthemeDatePicker
        defaultValue={selected}
        resetValue={baseline}
        disabled
        onValueChange={onValueChange}
        getSelectionAnnouncement={announceSpy}
      >
        <DisabledProbe />
        <SysthemeDatePickerTrigger disabled={false}>
          Open
        </SysthemeDatePickerTrigger>
        <SysthemeDatePickerPresets>
          <SysthemeDatePickerPreset value={baseline} disabled={false}>
            Baseline
          </SysthemeDatePickerPreset>
        </SysthemeDatePickerPresets>
      </SysthemeDatePicker>,
    )

    expect(disabledCommit!.canClear).toBe(false)
    const triggerMatch = disabledHtml.match(
      /<button[^>]*data-date-picker-trigger=""[^>]*>/,
    )
    expect(triggerMatch?.[0]).toContain('disabled=""')
    const disabledPresetMatch = disabledHtml.match(
      /<button[^>]*data-slot="date-picker-preset"[^>]*>/,
    )
    expect(disabledPresetMatch?.[0]).toContain('disabled=""')

    disabledFamily?.onClear?.()
    disabledFamily?.onReset?.()
    disabledFamily?.onApply?.()
    expect(onValueChange).not.toHaveBeenCalled()
    expect(announceSpy).not.toHaveBeenCalled()
  })

  it("rejects Invalid Date in optional setValue and select while allowing undefined as the empty sentinel", () => {
    const initial = new Date("2026-06-15T00:00:00.000Z")
    const onValueChange = vi.fn<(next: Date | undefined) => void>()
    const announceSpy = vi.fn<(next: Date | undefined) => string>(() => "ok")
    let hook: UseDatePickerResult | null = null

    function Probe() {
      hook = useDatePicker()
      return null
    }

    renderToString(
      <SysthemeDatePicker
        defaultValue={initial}
        onValueChange={onValueChange}
        getSelectionAnnouncement={announceSpy}
      >
        <Probe />
      </SysthemeDatePicker>,
    )

    hook!.actions.setValue(new Date(Number.NaN))
    hook!.actions.select(new Date(Number.NaN))
    expect(onValueChange).not.toHaveBeenCalled()
    expect(announceSpy).not.toHaveBeenCalled()

    // Explicit `undefined` remains the valid empty sentinel on an optional picker.
    hook!.actions.setValue(undefined)
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenCalledWith(undefined)
  })

  it("suppresses preset month navigation and live announcements when onValueChange vetoes, and returns select acceptance", () => {
    const june15 = new Date("2026-06-15T00:00:00.000Z")
    const june10 = new Date("2026-06-10T00:00:00.000Z")
    const august10 = new Date("2026-08-10T00:00:00.000Z")

    const vetoingOnChange = vi.fn<(next: Date | undefined) => boolean | void>(
      () => false,
    )
    const vetoedMonthChange = vi.fn<(nextMonth: Date) => void>()
    const vetoedAnnounce = vi.fn<(next: Date | undefined) => string>(
      (d) => d?.toISOString() ?? "Cleared",
    )

    let vetoedBase: DatePickerBaseContextValue<
      Date | undefined,
      "single"
    > | null = null
    let vetoedFamily: PickerShellFamilyConfig | undefined

    function VetoProbe() {
      vetoedBase = useDatePickerBase("single")
      vetoedFamily = usePickerShellChrome().family
      return null
    }

    renderToString(
      <SysthemeDatePicker
        timeZone="UTC"
        defaultValue={june15}
        resetValue={june10}
        defaultMonth={new Date("2026-06-01T00:00:00.000Z")}
        onValueChange={vetoingOnChange}
        onMonthChange={vetoedMonthChange}
        getSelectionAnnouncement={vetoedAnnounce}
      >
        <VetoProbe />
      </SysthemeDatePicker>,
    )

    // Vetoed select returns false and does not announce
    expect(vetoedBase!.actions.select(august10)).toBe(false)
    expect(vetoingOnChange).toHaveBeenCalledTimes(1)
    expect(vetoedAnnounce).not.toHaveBeenCalled()

    // Vetoed preset skips month navigation and announcement
    vetoedBase!.actions.applyPreset(august10)
    expect(vetoingOnChange).toHaveBeenCalledTimes(2)
    expect(vetoedMonthChange).not.toHaveBeenCalled()
    expect(vetoedAnnounce).not.toHaveBeenCalled()

    // Vetoed family Clear and Reset run commit action first and never announce
    vetoedFamily?.onClear?.()
    vetoedFamily?.onReset?.()
    expect(vetoingOnChange).toHaveBeenCalledTimes(4)
    expect(vetoedAnnounce).not.toHaveBeenCalled()

    // Accepted select returns true and accepted preset aligns visible month
    const acceptingOnChange = vi.fn<(next: Date | undefined) => void>()
    const acceptedMonthChange = vi.fn<(nextMonth: Date) => void>()
    let acceptedBase: DatePickerBaseContextValue<
      Date | undefined,
      "single"
    > | null = null

    function AcceptProbe() {
      acceptedBase = useDatePickerBase("single")
      return null
    }

    renderToString(
      <SysthemeDatePicker
        timeZone="UTC"
        defaultValue={june15}
        defaultMonth={new Date("2026-06-01T00:00:00.000Z")}
        onValueChange={acceptingOnChange}
        onMonthChange={acceptedMonthChange}
      >
        <AcceptProbe />
      </SysthemeDatePicker>,
    )

    expect(acceptedBase!.actions.select(june10)).toBe(true)
    acceptedBase!.actions.applyPreset(august10)
    expect(acceptingOnChange).toHaveBeenCalledTimes(2)
    expect(acceptedMonthChange).toHaveBeenCalledTimes(1)
    expect(acceptedMonthChange.mock.calls[0]![0].getUTCMonth()).toBe(7)

    // Staged family Clear and Reset announce post-action without calling onValueChange
    const stagedAnnounce = vi.fn<(next: Date | undefined) => string>(
      (d) => d?.toISOString() ?? "Cleared",
    )
    let stagedFamily: PickerShellFamilyConfig | undefined

    function StagedProbe() {
      stagedFamily = usePickerShellChrome().family
      return null
    }

    renderToString(
      <SysthemeDatePicker
        timeZone="UTC"
        commitMode="staged"
        defaultValue={june15}
        resetValue={june10}
        getSelectionAnnouncement={stagedAnnounce}
      >
        <StagedProbe />
      </SysthemeDatePicker>,
    )

    stagedFamily?.onClear?.()
    stagedFamily?.onReset?.()
    expect(stagedAnnounce).toHaveBeenCalledTimes(2)
    expect(stagedAnnounce).toHaveBeenNthCalledWith(1, undefined)
    expect(stagedAnnounce).toHaveBeenNthCalledWith(2, june10)
  })

  it("tracks multiple mounted triggers with per-trigger cleanup so unmounting one trigger preserves validation focus on a surviving trigger", async () => {
    const baseMod = await import("@/components/ui/date-picker-base")

    // Unit-level contract on the trigger focus registry backing DatePickerBaseBridge
    const registry = baseMod.createTriggerFocusRegistry()
    const triggerA = { isConnected: true } as unknown as HTMLElement
    const triggerB = { isConnected: true } as unknown as HTMLElement
    const detachedTrigger = { isConnected: false } as unknown as HTMLElement

    const cleanupA = registry.register(triggerA)
    expect(registry.focusTargetRef.current).toBe(triggerA)

    const cleanupB = registry.register(triggerB)
    expect(registry.focusTargetRef.current).toBe(triggerB)

    // Calling register(null) must not wipe surviving mounted triggers
    registry.register(null)
    expect(registry.focusTargetRef.current).toBe(triggerB)

    // Unmounting latest trigger falls back to surviving connected trigger A
    cleanupB()
    expect(registry.focusTargetRef.current).toBe(triggerA)
    // Repeated cleanup is idempotent and must not clear trigger A
    cleanupB()
    expect(registry.focusTargetRef.current).toBe(triggerA)

    // Skips disconnected triggers when resolving fallback target
    const cleanupDetached = registry.register(detachedTrigger)
    const triggerC = { isConnected: true } as unknown as HTMLElement
    const cleanupC = registry.register(triggerC)
    expect(registry.focusTargetRef.current).toBe(triggerC)
    cleanupA()
    cleanupC()
    expect(registry.focusTargetRef.current).toBeNull()
    cleanupDetached()

    // Integration check: DatePickerBaseMeta exposes cleanup-returning registerTriggerElement
    let capturedMeta:
      DatePickerBaseContextValue<Date | undefined, "single">["meta"] | null =
      null
    function MetaProbe() {
      capturedMeta = useDatePickerBase("single").meta
      return null
    }

    renderToString(
      <SysthemeDatePicker required name="appt">
        <MetaProbe />
        <SysthemeDatePickerTrigger>Trigger 1</SysthemeDatePickerTrigger>
        <SysthemeDatePickerTrigger>Trigger 2</SysthemeDatePickerTrigger>
      </SysthemeDatePicker>,
    )

    expect(capturedMeta).not.toBeNull()
    const cleanupMetaA = capturedMeta!.registerTriggerElement(triggerA)
    const cleanupMetaB = capturedMeta!.registerTriggerElement(triggerB)
    expect(typeof cleanupMetaA).toBe("function")
    expect(typeof cleanupMetaB).toBe("function")
    cleanupMetaB()
    cleanupMetaA()
  })

  it("enforces default 0 B Sheet with opt-in sheetSurface narrowing, runtime sheet->drawer fallback, and zero responsive-picker-shell manifest deps", () => {
    expect(datePickerBaseManifest.registryDependencies).not.toContain(
      "Jbmanllr/systheme/responsive-picker-shell",
    )
    expect(datePickerBaseManifest.registryDependencies).not.toContain(
      "Jbmanllr/systheme/responsive-overlay",
    )
    expect(systhemeDatePickerManifest.registryDependencies).not.toContain(
      "Jbmanllr/systheme/responsive-picker-shell",
    )
    expect(systhemeDatePickerManifest.registryDependencies).not.toContain(
      "Jbmanllr/systheme/sheet-surface",
    )
    expect(systhemeDatePickerManifest.registryDependencies).not.toContain(
      "sheet",
    )

    // Compile-time SheetSurfaceOptInProps narrowing
    const _rejectsSheetWithoutSurface = (
      // @ts-expect-error "sheet" requires explicit sheetSurface opt-in
      <SysthemeDatePicker responsive={{ base: "sheet" }} />
    )
    const _rejectsSheetPropsWithoutSurface = (
      // @ts-expect-error sheetProps requires explicit sheetSurface opt-in
      <SysthemeDatePicker sheetProps={{ disablePointerDismissal: true }} />
    )
    expect(_rejectsSheetWithoutSurface).toBeDefined()
    expect(_rejectsSheetPropsWithoutSurface).toBeDefined()

    // Runtime fallback when ResponsiveProvider requests "sheet" without sheetSurface
    let fallbackState: UseDatePickerResult["state"] | null = null
    let optedInState: UseDatePickerResult["state"] | null = null
    function SurfaceProbe({
      onRead,
    }: {
      readonly onRead: (s: UseDatePickerResult["state"]) => void
    }) {
      onRead(useDatePicker().state)
      return null
    }

    renderToString(
      <ResponsiveProvider defaultResponsive={{ base: "sheet" }}>
        <SysthemeDatePicker>
          <SurfaceProbe
            onRead={(s) => {
              fallbackState = s
            }}
          />
        </SysthemeDatePicker>
        <SysthemeDatePicker
          responsive={{ base: "sheet-right" }}
          sheetSurface={sheetSurface}
          sheetProps={{ disablePointerDismissal: true }}
        >
          <SurfaceProbe
            onRead={(s) => {
              optedInState = s
            }}
          />
        </SysthemeDatePicker>
      </ResponsiveProvider>,
    )

    expect(fallbackState!.surface).toBe("drawer")
    expect(fallbackState!.edge).toBe("bottom")
    expect(optedInState!.surface).toBe("sheet")
    expect(optedInState!.edge).toBe("right")
  })
})
