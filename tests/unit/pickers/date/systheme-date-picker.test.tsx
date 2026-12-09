import { createRef } from "react"
import { renderToString } from "react-dom/server"
import { getDefaultClassNames } from "react-day-picker"
import { fr } from "react-day-picker/locale"
import { describe, expect, it, vi } from "vitest"

import { Button } from "@/components/ui/button"
import {
  useDatePickerBase,
  type DatePickerBaseContextValue,
} from "@/components/ui/date-picker-base"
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
})
