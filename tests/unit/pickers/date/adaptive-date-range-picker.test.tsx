import { createRef, type ComponentProps, type MouseEvent } from "react"
import { renderToString } from "react-dom/server"
import { subDays } from "date-fns/subDays"
import type { DateRange } from "react-day-picker"
import { fr } from "react-day-picker/locale"
import { describe, expect, it, vi } from "vitest"

import {
  useDatePickerBase,
  type DatePickerBaseContextValue,
} from "@/components/ui/date-picker-base"
import {
  useSelectionCommitContext,
  type SelectionCommitState,
} from "@/components/ui/selection-commit"
import { Button } from "@/components/ui/button"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { sheetSurface } from "@/components/ui/sheet-surface"
import systhemeDateRangePickerManifest from "../../../../registry/shadcn/ui/pickers/date/adaptive-date-range-picker.manifest.json"
import {
  AdaptiveDatePickerCalendar,
  AdaptiveDatePickerPreset,
  AdaptiveDatePickerTrigger,
  AdaptiveDatePickerValue,
} from "@/components/ui/adaptive-date-picker"
import {
  AdaptiveDateRangePicker,
  AdaptiveDateRangePickerApply,
  AdaptiveDateRangePickerCalendar,
  AdaptiveDateRangePickerCancel,
  AdaptiveDateRangePickerClear,
  AdaptiveDateRangePickerClose,
  AdaptiveDateRangePickerContent,
  AdaptiveDateRangePickerDescription,
  AdaptiveDateRangePickerFooter,
  AdaptiveDateRangePickerHeader,
  AdaptiveDateRangePickerPreset,
  AdaptiveDateRangePickerPresets,
  AdaptiveDateRangePickerReset,
  AdaptiveDateRangePickerTitle,
  AdaptiveDateRangePickerTrigger,
  AdaptiveDateRangePickerValue,
  useDateRangePicker,
  type UseDateRangePickerResult,
} from "@/components/ui/adaptive-date-range-picker"
import { AdaptiveDateRangePickerDemo } from "../../../../registry/shadcn/examples/pickers/adaptive-date-range-picker-demo"

describe("AdaptiveDateRangePicker SSR", () => {
  it("renders closed trigger with custom placeholder and zero hardcoded English text across all 16 parts", () => {
    const html = renderToString(
      <AdaptiveDateRangePicker>
        <AdaptiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <AdaptiveDateRangePickerValue placeholder="Choisir une periode" />
        </AdaptiveDateRangePickerTrigger>
        <AdaptiveDateRangePickerContent>
          <AdaptiveDateRangePickerHeader>
            <AdaptiveDateRangePickerTitle>Periode</AdaptiveDateRangePickerTitle>
            <AdaptiveDateRangePickerDescription>
              Selectionner une plage de dates
            </AdaptiveDateRangePickerDescription>
          </AdaptiveDateRangePickerHeader>
          <AdaptiveDateRangePickerPresets>
            <AdaptiveDateRangePickerPreset
              value={(today) => ({ from: subDays(today, 6), to: today })}
            >
              7 derniers jours
            </AdaptiveDateRangePickerPreset>
          </AdaptiveDateRangePickerPresets>
          <AdaptiveDateRangePickerCalendar />
          <AdaptiveDateRangePickerFooter>
            <AdaptiveDateRangePickerClear>Effacer</AdaptiveDateRangePickerClear>
            <AdaptiveDateRangePickerReset>
              Reinitialiser
            </AdaptiveDateRangePickerReset>
            <AdaptiveDateRangePickerCancel>
              Annuler
            </AdaptiveDateRangePickerCancel>
            <AdaptiveDateRangePickerApply>
              Appliquer
            </AdaptiveDateRangePickerApply>
          </AdaptiveDateRangePickerFooter>
        </AdaptiveDateRangePickerContent>
      </AdaptiveDateRangePicker>,
    )

    expect(html).toContain("Choisir une periode")
    expect(html).toContain('data-placeholder=""')
    expect(html).not.toContain("Pick a date")
    expect(html).not.toContain("Select a date")
    expect(html).not.toContain("Apply")
    expect(html).not.toContain("Clear")
  })

  it("formats committed DateRange via cached Intl.DateTimeFormat.formatRange honoring locale and IANA timeZone on SSR", () => {
    // 2026-07-15T23:30:00Z is July 16 in Asia/Tokyo (+09:00) and July 15 in UTC
    const range: DateRange = {
      from: new Date("2026-07-15T23:30:00.000Z"),
      to: new Date("2026-07-20T23:30:00.000Z"),
    }
    const expectedTokyo = new Intl.DateTimeFormat("en-US", {
      dateStyle: "medium",
      timeZone: "Asia/Tokyo",
    }).formatRange(range.from!, range.to!)
    const expectedFr = new Intl.DateTimeFormat("fr-FR", {
      dateStyle: "medium",
      timeZone: "UTC",
    }).formatRange(range.from!, range.to!)

    const tokyoHtml = renderToString(
      <AdaptiveDateRangePicker
        defaultValue={range}
        locale={{ code: "en-US" }}
        timeZone="Asia/Tokyo"
      >
        <AdaptiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <AdaptiveDateRangePickerValue />
        </AdaptiveDateRangePickerTrigger>
        <AdaptiveDateRangePickerContent>
          <AdaptiveDateRangePickerCalendar />
        </AdaptiveDateRangePickerContent>
      </AdaptiveDateRangePicker>,
    )

    expect(tokyoHtml).toContain(expectedTokyo)

    const frHtml = renderToString(
      <AdaptiveDateRangePicker
        defaultValue={range}
        locale={{ code: "fr-FR" }}
        timeZone="UTC"
      >
        <AdaptiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <AdaptiveDateRangePickerValue />
        </AdaptiveDateRangePickerTrigger>
        <AdaptiveDateRangePickerContent>
          <AdaptiveDateRangePickerCalendar />
        </AdaptiveDateRangePickerContent>
      </AdaptiveDateRangePicker>,
    )

    expect(frHtml).toContain(expectedFr)
  })

  it("supports format and children overrides, empty range fallback, and optional aria-live slot", () => {
    const range: DateRange = {
      from: new Date("2026-07-10T12:00:00.000Z"),
      to: new Date("2026-07-18T12:00:00.000Z"),
    }

    const formattedHtml = renderToString(
      <AdaptiveDateRangePicker
        defaultValue={range}
        getSelectionAnnouncement={(r) =>
          r?.from && r.to
            ? `Range:${r.from.getUTCDate()}-${r.to.getUTCDate()}`
            : ""
        }
      >
        <AdaptiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <AdaptiveDateRangePickerValue
            format={(r) =>
              `Custom:${r.from?.getUTCDate()}-${r.to?.getUTCDate()}`
            }
          />
        </AdaptiveDateRangePickerTrigger>
        <AdaptiveDateRangePickerContent>
          <AdaptiveDateRangePickerClose />
          <AdaptiveDateRangePickerCalendar />
        </AdaptiveDateRangePickerContent>
      </AdaptiveDateRangePicker>,
    )

    expect(formattedHtml).toContain("Custom:10-18")
    expect(formattedHtml).toContain('aria-live="polite"')

    const renderPropHtml = renderToString(
      <AdaptiveDateRangePicker defaultValue={range}>
        <AdaptiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <AdaptiveDateRangePickerValue>
            {(r) =>
              r?.from && r.to
                ? `Fn:${r.from.getUTCMonth() + 1}/${r.from.getUTCDate()}..${r.to.getUTCDate()}`
                : "Empty"
            }
          </AdaptiveDateRangePickerValue>
        </AdaptiveDateRangePickerTrigger>
        <AdaptiveDateRangePickerContent>
          <AdaptiveDateRangePickerCalendar />
        </AdaptiveDateRangePickerContent>
      </AdaptiveDateRangePicker>,
    )

    expect(renderPropHtml).toContain("Fn:7/10..18")

    const emptyObjectHtml = renderToString(
      <AdaptiveDateRangePicker
        defaultValue={{ from: undefined, to: undefined }}
      >
        <AdaptiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <AdaptiveDateRangePickerValue placeholder="No range" />
        </AdaptiveDateRangePickerTrigger>
        <AdaptiveDateRangePickerContent>
          <AdaptiveDateRangePickerCalendar />
        </AdaptiveDateRangePickerContent>
      </AdaptiveDateRangePicker>,
    )

    expect(emptyObjectHtml).toContain("No range")
    expect(emptyObjectHtml).toContain('data-placeholder=""')
  })

  it("renders AdaptiveDateRangePickerDemo cleanly during SSR without duplicate data-date-* attributes", () => {
    const html = renderToString(<AdaptiveDateRangePickerDemo />)
    expect(html).toContain('data-date-range-picker-trigger=""')
    expect(html).not.toContain('data-date-picker-trigger=""')
    expect(html).toContain('data-slot="date-range-picker-value"')
  })

  it("renders range presets with aria-current and range calendar with ref and no dark:hover:text-foreground", () => {
    const today = new Date(2026, 6, 20)
    const range: DateRange = { from: subDays(today, 6), to: today }
    const calendarRef = createRef<HTMLDivElement>()
    const html = renderToString(
      <AdaptiveDateRangePicker
        defaultValue={range}
        defaultMonth={new Date(2026, 5, 1)}
        today={today}
      >
        <AdaptiveDateRangePickerPresets>
          <AdaptiveDateRangePickerPreset
            value={(d) => ({ from: subDays(d, 6), to: d })}
          >
            Last 7 days
          </AdaptiveDateRangePickerPreset>
        </AdaptiveDateRangePickerPresets>
        <AdaptiveDateRangePickerCalendar ref={calendarRef} />
      </AdaptiveDateRangePicker>,
    )

    expect(html).toContain('aria-label="Date presets"')
    expect(html).toContain('aria-current="true"')
    expect(html).not.toContain("aria-pressed")
    expect(html).toContain("any-pointer-coarse:min-h-11")
    expect(html).not.toContain("dark:hover:text-foreground")
  })

  it("throws when single-date sub-components are nested inside AdaptiveDateRangePicker", () => {
    expect(() =>
      renderToString(
        <AdaptiveDateRangePicker>
          <AdaptiveDatePickerValue />
        </AdaptiveDateRangePicker>,
      ),
    ).toThrow(/single.*range/i)

    expect(() =>
      renderToString(
        <AdaptiveDateRangePicker>
          <AdaptiveDatePickerTrigger />
        </AdaptiveDateRangePicker>,
      ),
    ).toThrow(/single.*range/i)

    expect(() =>
      renderToString(
        <AdaptiveDateRangePicker>
          <AdaptiveDatePickerCalendar />
        </AdaptiveDateRangePicker>,
      ),
    ).toThrow(/single.*range/i)

    expect(() =>
      renderToString(
        <AdaptiveDateRangePicker>
          <AdaptiveDatePickerPreset value={new Date(2026, 6, 15)} />
        </AdaptiveDateRangePicker>,
      ),
    ).toThrow(/single.*range/i)
  })

  it("preserves react-day-picker v10 Today/selected day labels and locale translations on range calendars", () => {
    const today = new Date(2026, 6, 15)
    const range: DateRange = {
      from: new Date(2026, 6, 18),
      to: new Date(2026, 6, 22),
    }

    const frHtml = renderToString(
      <AdaptiveDateRangePicker
        defaultValue={range}
        defaultMonth={new Date(2026, 6, 1)}
        today={today}
        locale={fr}
      >
        <AdaptiveDateRangePickerCalendar />
      </AdaptiveDateRangePicker>,
    )

    expect(frHtml).toMatch(
      /aria-label="Aujourd(?:&#x27;|')hui, [^"]*15 juillet[^"]*"/,
    )
    expect(frHtml).toMatch(/aria-label="[^"]*18 juillet[^"]*, sélectionné"/)
    expect(frHtml).toMatch(/aria-label="[^"]*22 juillet[^"]*, sélectionné"/)
  })

  it("forwards resetValue and aligns canClear with required on AdaptiveDateRangePicker", () => {
    const selected: DateRange = {
      from: new Date(2026, 6, 18),
      to: new Date(2026, 6, 22),
    }
    const baseline: DateRange = {
      from: new Date(2026, 6, 5),
      to: new Date(2026, 6, 8),
    }
    let capturedCommit: SelectionCommitState<DateRange | undefined> | null =
      null

    function Probe() {
      capturedCommit = useSelectionCommitContext<DateRange | undefined>().state
      return null
    }

    renderToString(
      <AdaptiveDateRangePicker
        value={selected}
        resetValue={baseline}
        required
        onValueChange={() => {}}
      >
        <Probe />
      </AdaptiveDateRangePicker>,
    )

    expect(capturedCommit!.resetValue?.from?.getTime()).toBe(
      baseline.from?.getTime(),
    )
    expect(capturedCommit!.resetValue?.to?.getTime()).toBe(
      baseline.to?.getTime(),
    )
    expect(capturedCommit!.canClear).toBe(false)
    expect(capturedCommit!.canReset).toBe(true)
  })

  it("guards invalid DateRange dates upstream on SSR without throwing RangeError", () => {
    const invalidHtml = renderToString(
      <AdaptiveDateRangePicker
        defaultValue={{ from: new Date(Number.NaN), to: new Date(Number.NaN) }}
        defaultMonth={new Date(Number.NaN)}
      >
        <AdaptiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <AdaptiveDateRangePickerValue placeholder="Safe range empty" />
        </AdaptiveDateRangePickerTrigger>
        <AdaptiveDateRangePickerCalendar />
      </AdaptiveDateRangePicker>,
    )
    expect(invalidHtml).toContain("Safe range empty")
    expect(invalidHtml).toContain('data-placeholder=""')
  })

  it("supports layout='bottom' and omits type='button' on polymorphic non-button range presets during SSR", () => {
    const today = new Date(2026, 6, 20)
    const html = renderToString(
      <AdaptiveDateRangePicker
        defaultValue={{ from: subDays(today, 6), to: today }}
        today={today}
        commitMode="staged"
      >
        <AdaptiveDateRangePickerPresets layout="bottom">
          <AdaptiveDateRangePickerPreset
            value={(d) => ({ from: subDays(d, 6), to: d })}
            render={<div />}
            nativeButton={false}
          >
            Last 7 days chip
          </AdaptiveDateRangePickerPreset>
        </AdaptiveDateRangePickerPresets>
        <AdaptiveDateRangePickerFooter />
      </AdaptiveDateRangePicker>,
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

  it("wires dual PickerFormField proxies, iso-date serialization, BCP 47 string locale, root control props, and public useDateRangePicker()", async () => {
    const rangeMod = await import("@/components/ui/adaptive-date-range-picker")

    const from = new Date("2026-03-15T01:30:00.000Z") // Mar 14 in America/New_York
    const to = new Date("2026-03-20T01:30:00.000Z") // Mar 19 in America/New_York

    let capturedHook: ReturnType<typeof rangeMod.useDateRangePicker> | null =
      null
    function HookProbe() {
      capturedHook = rangeMod.useDateRangePicker()
      return null
    }

    const html = renderToString(
      <AdaptiveDateRangePicker
        id="trip-range"
        startName="startDate"
        endName="endDate"
        form="trip-form"
        defaultValue={{ from, to }}
        timeZone="America/New_York"
        locale="fr-FR"
        readOnly
        aria-invalid
      >
        <HookProbe />
        <AdaptiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <AdaptiveDateRangePickerValue placeholder="Select range" />
        </AdaptiveDateRangePickerTrigger>
        <AdaptiveDateRangePickerCalendar />
      </AdaptiveDateRangePicker>,
    )

    expect(html).toContain('name="startDate"')
    expect(html).toContain('name="endDate"')
    expect(html).toContain('form="trip-form"')
    expect(html).toContain('value="2026-03-14"')
    expect(html).toContain('value="2026-03-19"')
    expect(html).toContain('aria-invalid="true"')
    expect(html).toContain('data-readonly=""')

    expect(capturedHook).not.toBeNull()
    expect(capturedHook!.state.isPartial).toBe(false)
    expect(capturedHook!.state.readOnly).toBe(true)
    expect(capturedHook!.state.invalid).toBe(true)
    expect(capturedHook!.meta.id).toBe("trip-range")
    expect(typeof capturedHook!.actions.commit).toBe("function")
    expect(typeof capturedHook!.actions.setMonth).toBe("function")
  })

  it("emits data-required on button Trigger (avoiding invalid aria-required on role=button), emits aria-required on combobox-role Trigger, forwards root ARIA attributes with trigger precedence, and accepts cancelable onValueChange", () => {
    const requiredButtonHtml = renderToString(
      <AdaptiveDateRangePicker
        required
        aria-label="Stay dates"
        aria-labelledby="stay-label"
        aria-describedby="stay-hint"
        onValueChange={() => false}
      >
        <AdaptiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <AdaptiveDateRangePickerValue placeholder="Pick range" />
        </AdaptiveDateRangePickerTrigger>
      </AdaptiveDateRangePicker>,
    )

    expect(requiredButtonHtml).toContain('data-required=""')
    expect(requiredButtonHtml).not.toContain('aria-required="true"')
    expect(requiredButtonHtml).toContain('aria-label="Stay dates"')
    expect(requiredButtonHtml).toContain('aria-labelledby="stay-label"')
    expect(requiredButtonHtml).toContain('aria-describedby="stay-hint"')

    const comboboxRoleHtml = renderToString(
      <AdaptiveDateRangePicker required>
        <AdaptiveDateRangePickerTrigger
          role="combobox"
          render={<Button variant="outline" />}
        >
          <AdaptiveDateRangePickerValue placeholder="Pick range" />
        </AdaptiveDateRangePickerTrigger>
      </AdaptiveDateRangePicker>,
    )

    expect(comboboxRoleHtml).toContain('aria-required="true"')
    expect(comboboxRoleHtml).toContain('data-required=""')

    const overrideHtml = renderToString(
      <AdaptiveDateRangePicker
        required
        aria-label="Root range label"
        aria-labelledby="root-range-labelled"
        aria-describedby="root-range-described"
      >
        <AdaptiveDateRangePickerTrigger
          role="combobox"
          render={<Button variant="outline" />}
          aria-required={false}
          aria-label="Trigger range label"
          aria-labelledby="trigger-range-labelled"
          aria-describedby="trigger-range-described"
        >
          <AdaptiveDateRangePickerValue placeholder="Pick range" />
        </AdaptiveDateRangePickerTrigger>
      </AdaptiveDateRangePicker>,
    )

    expect(overrideHtml).toContain('aria-required="false"')
    expect(overrideHtml).toContain('data-required=""')
    expect(overrideHtml).toContain('aria-label="Trigger range label"')
    expect(overrideHtml).toContain('aria-labelledby="trigger-range-labelled"')
    expect(overrideHtml).toContain('aria-describedby="trigger-range-described"')
    expect(overrideHtml).not.toContain("Root range label")
  })

  it("elides sr-only PickerFormField proxies on unowned AdaptiveDateRangePicker and mounts them when owned or partially selected", () => {
    const unownedHtml = renderToString(
      <AdaptiveDateRangePicker>
        <AdaptiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <AdaptiveDateRangePickerValue placeholder="Pick range" />
        </AdaptiveDateRangePickerTrigger>
      </AdaptiveDateRangePicker>,
    )

    expect(unownedHtml).not.toContain(
      'data-slot="date-range-picker-field-from"',
    )
    expect(unownedHtml).not.toContain('data-slot="date-range-picker-field-to"')
    expect(unownedHtml).not.toContain("<input")

    const namedHtml = renderToString(
      <AdaptiveDateRangePicker startName="from" endName="to">
        <AdaptiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <AdaptiveDateRangePickerValue placeholder="Pick range" />
        </AdaptiveDateRangePickerTrigger>
      </AdaptiveDateRangePicker>,
    )
    expect(namedHtml).toContain('data-slot="date-range-picker-field-from"')
    expect(namedHtml).toContain('data-slot="date-range-picker-field-to"')

    const partialHtml = renderToString(
      <AdaptiveDateRangePicker
        defaultValue={{ from: new Date(2026, 6, 10), to: undefined }}
      >
        <AdaptiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <AdaptiveDateRangePickerValue placeholder="Pick range" />
        </AdaptiveDateRangePickerTrigger>
      </AdaptiveDateRangePicker>,
    )
    expect(partialHtml).toContain('data-slot="date-range-picker-field-from"')
    expect(partialHtml).toContain('data-slot="date-range-picker-field-to"')
  })

  it("projects date-range calendar selection and selected highlight across calendar timeZone overrides", () => {
    // Root UTC with June 12 already started (partial range) and Calendar Asia/Tokyo (+09:00):
    // clicking June 15 in Tokyo produces 2026-06-14T15:00Z, which must project to June 15 in UTC.
    const onValueChange = vi.fn<(next: DateRange | undefined) => void>()
    const capturedDayButtons = new Map<
      string,
      NonNullable<ComponentProps<"button">["onClick"]>
    >()

    renderToString(
      <AdaptiveDateRangePicker
        timeZone="UTC"
        defaultValue={{
          from: new Date("2026-06-12T00:00:00.000Z"),
          to: undefined,
        }}
        defaultMonth={new Date("2026-06-01T00:00:00.000Z")}
        onValueChange={onValueChange}
      >
        <AdaptiveDateRangePickerCalendar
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
      </AdaptiveDateRangePicker>,
    )

    const clickJune15 = capturedDayButtons.get("2026-06-15")
    expect(clickJune15).toBeDefined()
    clickJune15!({
      preventDefault() {},
      stopPropagation() {},
    } as MouseEvent<HTMLButtonElement>)

    expect(onValueChange).toHaveBeenCalledTimes(1)
    const emitted = onValueChange.mock.calls[0]![0]
    expect(emitted?.from?.getUTCFullYear()).toBe(2026)
    expect(emitted?.from?.getUTCMonth()).toBe(5)
    expect(emitted?.from?.getUTCDate()).toBe(12)
    expect(emitted?.to?.getUTCFullYear()).toBe(2026)
    expect(emitted?.to?.getUTCMonth()).toBe(5)
    expect(emitted?.to?.getUTCDate()).toBe(15)

    // Symmetric display direction: root Asia/Tokyo with Tokyo June 12..June 15,
    // Calendar UTC must highlight June 12 and June 15 (not June 11 and June 14).
    const utcRangeHtml = renderToString(
      <AdaptiveDateRangePicker
        timeZone="Asia/Tokyo"
        defaultValue={{
          from: new Date("2026-06-11T15:00:00.000Z"),
          to: new Date("2026-06-14T15:00:00.000Z"),
        }}
        defaultMonth={new Date("2026-06-15T00:00:00.000Z")}
      >
        <AdaptiveDateRangePickerCalendar timeZone="UTC" />
      </AdaptiveDateRangePicker>,
    )
    expect(utcRangeHtml).toMatch(
      /aria-label="[^"]*June 12[^"]*, selected"[^>]*data-range-start="true"/,
    )
    expect(utcRangeHtml).toMatch(
      /aria-label="[^"]*June 15[^"]*, selected"[^>]*data-range-end="true"/,
    )
    expect(utcRangeHtml).not.toMatch(/aria-label="[^"]*June 11[^"]*, selected"/)
    expect(utcRangeHtml).not.toMatch(/aria-label="[^"]*June 16[^"]*, selected"/)
  })

  it("rejects reversed and Invalid Date ranges in actions and form serialization while respecting zone-aware civil-day order", () => {
    const june4 = new Date("2026-06-04T00:00:00.000Z")
    const june7 = new Date("2026-06-07T00:00:00.000Z")
    const onValueChange = vi.fn<(next: DateRange | undefined) => void>()
    const announceSpy = vi.fn<(next: DateRange | undefined) => string>(
      () => "ok",
    )
    let utcHook: UseDateRangePickerResult | null = null

    function UtcProbe() {
      utcHook = useDateRangePicker()
      return null
    }

    renderToString(
      <AdaptiveDateRangePicker
        timeZone="UTC"
        onValueChange={onValueChange}
        getSelectionAnnouncement={announceSpy}
      >
        <UtcProbe />
      </AdaptiveDateRangePicker>,
    )

    // Reversed range and Invalid Date endpoints must be rejected
    utcHook!.actions.setValue({ from: june7, to: june4 })
    utcHook!.actions.select({ from: june7, to: june4 })
    utcHook!.actions.setValue({ from: new Date(Number.NaN), to: undefined })
    utcHook!.actions.setValue({
      from: new Date(Number.NaN),
      to: new Date(Number.NaN),
    })
    utcHook!.actions.select({ from: june4, to: new Date(Number.NaN) })
    expect(onValueChange).not.toHaveBeenCalled()
    expect(announceSpy).not.toHaveBeenCalled()

    // Ordered range and same-civil-day range (even with different wall times) succeed
    utcHook!.actions.setValue({ from: june4, to: june7 })
    expect(onValueChange).toHaveBeenCalledTimes(1)

    utcHook!.actions.setValue({
      from: new Date("2026-06-07T18:00:00.000Z"),
      to: new Date("2026-06-07T08:00:00.000Z"),
    })
    expect(onValueChange).toHaveBeenCalledTimes(2)

    // Zone-aware civil order in America/New_York (UTC-4):
    // 2026-06-07T05:00Z is June 7 NY; 2026-06-07T03:00Z is June 6 NY -> reversed in NY!
    // 2026-06-07T02:00Z is June 6 NY; 2026-06-06T22:00Z is June 6 NY -> same civil day in NY!
    const nyOnChange = vi.fn<(next: DateRange | undefined) => void>()
    let nyHook: UseDateRangePickerResult | null = null
    function NyProbe() {
      nyHook = useDateRangePicker()
      return null
    }

    renderToString(
      <AdaptiveDateRangePicker
        timeZone="America/New_York"
        onValueChange={nyOnChange}
      >
        <NyProbe />
      </AdaptiveDateRangePicker>,
    )

    nyHook!.actions.setValue({
      from: new Date("2026-06-07T05:00:00.000Z"),
      to: new Date("2026-06-07T03:00:00.000Z"),
    })
    expect(nyOnChange).not.toHaveBeenCalled()

    nyHook!.actions.setValue({
      from: new Date("2026-06-07T02:00:00.000Z"),
      to: new Date("2026-06-06T22:00:00.000Z"),
    })
    expect(nyOnChange).toHaveBeenCalledTimes(1)

    // Form serialization must emit empty values rather than start > end for reversed ranges
    const reversedFormHtml = renderToString(
      <AdaptiveDateRangePicker
        timeZone="UTC"
        startName="startDate"
        endName="endDate"
        defaultValue={{ from: june7, to: june4 }}
      >
        <AdaptiveDateRangePickerTrigger>Open</AdaptiveDateRangePickerTrigger>
      </AdaptiveDateRangePicker>,
    )
    const fromProxy =
      reversedFormHtml.match(
        /<input[^>]*data-slot="date-range-picker-field-from"[^>]*>/,
      )?.[0] ?? ""
    const toProxy =
      reversedFormHtml.match(
        /<input[^>]*data-slot="date-range-picker-field-to"[^>]*>/,
      )?.[0] ?? ""
    expect(fromProxy).toContain('value=""')
    expect(toProxy).toContain('value=""')
    expect(reversedFormHtml).not.toContain('value="2026-06-07"')
    expect(reversedFormHtml).not.toContain('value="2026-06-04"')
  })

  it("skips preset month navigation when onValueChange vetoes a date-range preset", () => {
    const juneRange: DateRange = {
      from: new Date("2026-06-01T00:00:00.000Z"),
      to: new Date("2026-06-05T00:00:00.000Z"),
    }
    const augRange: DateRange = {
      from: new Date("2026-08-01T00:00:00.000Z"),
      to: new Date("2026-08-07T00:00:00.000Z"),
    }
    const onMonthChange = vi.fn<(month: Date) => void>()
    const onValueChange = vi.fn<(next: DateRange | undefined) => boolean>(
      () => false,
    )
    let capturedBase: DatePickerBaseContextValue<
      DateRange | undefined,
      "range"
    > | null = null

    function Probe() {
      capturedBase = useDatePickerBase("range")
      return null
    }

    renderToString(
      <AdaptiveDateRangePicker
        timeZone="UTC"
        defaultValue={juneRange}
        defaultMonth={new Date("2026-06-01T00:00:00.000Z")}
        onValueChange={onValueChange}
        onMonthChange={onMonthChange}
      >
        <Probe />
      </AdaptiveDateRangePicker>,
    )

    capturedBase!.actions.applyPreset(augRange)
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onMonthChange).not.toHaveBeenCalled()
  })

  it("enforces default 0 B Sheet with opt-in sheetSurface narrowing, runtime sheet->drawer fallback, and zero responsive-picker-shell manifest deps", () => {
    expect(systhemeDateRangePickerManifest.registryDependencies).not.toContain(
      "Jbmanllr/systheme/responsive-picker-shell",
    )
    expect(systhemeDateRangePickerManifest.registryDependencies).not.toContain(
      "Jbmanllr/systheme/sheet-surface",
    )
    expect(systhemeDateRangePickerManifest.registryDependencies).not.toContain(
      "sheet",
    )

    const _rejectsSheetWithoutSurface = (
      // @ts-expect-error "sheet" requires explicit sheetSurface opt-in
      <AdaptiveDateRangePicker responsive={{ base: "sheet" }} />
    )
    const _rejectsSheetPropsWithoutSurface = (
      // @ts-expect-error sheetProps requires explicit sheetSurface opt-in
      <AdaptiveDateRangePicker sheetProps={{ disablePointerDismissal: true }} />
    )
    expect(_rejectsSheetWithoutSurface).toBeDefined()
    expect(_rejectsSheetPropsWithoutSurface).toBeDefined()

    let fallbackState: UseDateRangePickerResult["state"] | null = null
    let optedInState: UseDateRangePickerResult["state"] | null = null
    function SurfaceProbe({
      onRead,
    }: {
      readonly onRead: (s: UseDateRangePickerResult["state"]) => void
    }) {
      onRead(useDateRangePicker().state)
      return null
    }

    renderToString(
      <ResponsiveProvider defaultResponsive={{ base: "sheet" }}>
        <AdaptiveDateRangePicker>
          <SurfaceProbe
            onRead={(s) => {
              fallbackState = s
            }}
          />
        </AdaptiveDateRangePicker>
        <AdaptiveDateRangePicker
          responsive={{ base: "sheet-right" }}
          sheetSurface={sheetSurface}
          sheetProps={{ disablePointerDismissal: true }}
        >
          <SurfaceProbe
            onRead={(s) => {
              optedInState = s
            }}
          />
        </AdaptiveDateRangePicker>
      </ResponsiveProvider>,
    )

    expect(fallbackState!.surface).toBe("drawer")
    expect(fallbackState!.edge).toBe("bottom")
    expect(optedInState!.surface).toBe("sheet")
    expect(optedInState!.edge).toBe("right")
  })
})
