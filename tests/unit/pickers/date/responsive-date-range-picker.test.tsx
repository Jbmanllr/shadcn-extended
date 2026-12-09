import { createRef } from "react"
import { renderToString } from "react-dom/server"
import { subDays } from "date-fns/subDays"
import type { DateRange } from "react-day-picker"
import { fr } from "react-day-picker/locale"
import { describe, expect, it } from "vitest"

import {
  useSelectionCommitContext,
  type SelectionCommitState,
} from "@/components/ui/selection-commit"
import { Button } from "@/components/ui/button"
import {
  ResponsiveDatePickerCalendar,
  ResponsiveDatePickerPreset,
  ResponsiveDatePickerTrigger,
  ResponsiveDatePickerValue,
} from "@/components/ui/responsive-date-picker"
import {
  ResponsiveDateRangePicker,
  ResponsiveDateRangePickerApply,
  ResponsiveDateRangePickerCalendar,
  ResponsiveDateRangePickerCancel,
  ResponsiveDateRangePickerClear,
  ResponsiveDateRangePickerClose,
  ResponsiveDateRangePickerContent,
  ResponsiveDateRangePickerDescription,
  ResponsiveDateRangePickerFooter,
  ResponsiveDateRangePickerHeader,
  ResponsiveDateRangePickerPreset,
  ResponsiveDateRangePickerPresets,
  ResponsiveDateRangePickerReset,
  ResponsiveDateRangePickerTitle,
  ResponsiveDateRangePickerTrigger,
  ResponsiveDateRangePickerValue,
} from "@/components/ui/responsive-date-range-picker"
import { ResponsiveDateRangePickerDemo } from "../../../../registry/shadcn/examples/pickers/responsive-date-range-picker-demo"

describe("ResponsiveDateRangePicker SSR", () => {
  it("renders closed trigger with custom placeholder and zero hardcoded English text across all 16 parts", () => {
    const html = renderToString(
      <ResponsiveDateRangePicker>
        <ResponsiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDateRangePickerValue placeholder="Choisir une periode" />
        </ResponsiveDateRangePickerTrigger>
        <ResponsiveDateRangePickerContent>
          <ResponsiveDateRangePickerHeader>
            <ResponsiveDateRangePickerTitle>
              Periode
            </ResponsiveDateRangePickerTitle>
            <ResponsiveDateRangePickerDescription>
              Selectionner une plage de dates
            </ResponsiveDateRangePickerDescription>
          </ResponsiveDateRangePickerHeader>
          <ResponsiveDateRangePickerPresets>
            <ResponsiveDateRangePickerPreset
              value={(today) => ({ from: subDays(today, 6), to: today })}
            >
              7 derniers jours
            </ResponsiveDateRangePickerPreset>
          </ResponsiveDateRangePickerPresets>
          <ResponsiveDateRangePickerCalendar />
          <ResponsiveDateRangePickerFooter>
            <ResponsiveDateRangePickerClear>
              Effacer
            </ResponsiveDateRangePickerClear>
            <ResponsiveDateRangePickerReset>
              Reinitialiser
            </ResponsiveDateRangePickerReset>
            <ResponsiveDateRangePickerCancel>
              Annuler
            </ResponsiveDateRangePickerCancel>
            <ResponsiveDateRangePickerApply>
              Appliquer
            </ResponsiveDateRangePickerApply>
          </ResponsiveDateRangePickerFooter>
        </ResponsiveDateRangePickerContent>
      </ResponsiveDateRangePicker>,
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
      <ResponsiveDateRangePicker
        defaultValue={range}
        locale={{ code: "en-US" }}
        timeZone="Asia/Tokyo"
      >
        <ResponsiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDateRangePickerValue />
        </ResponsiveDateRangePickerTrigger>
        <ResponsiveDateRangePickerContent>
          <ResponsiveDateRangePickerCalendar />
        </ResponsiveDateRangePickerContent>
      </ResponsiveDateRangePicker>,
    )

    expect(tokyoHtml).toContain(expectedTokyo)

    const frHtml = renderToString(
      <ResponsiveDateRangePicker
        defaultValue={range}
        locale={{ code: "fr-FR" }}
        timeZone="UTC"
      >
        <ResponsiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDateRangePickerValue />
        </ResponsiveDateRangePickerTrigger>
        <ResponsiveDateRangePickerContent>
          <ResponsiveDateRangePickerCalendar />
        </ResponsiveDateRangePickerContent>
      </ResponsiveDateRangePicker>,
    )

    expect(frHtml).toContain(expectedFr)
  })

  it("supports format and children overrides, empty range fallback, and optional aria-live slot", () => {
    const range: DateRange = {
      from: new Date("2026-07-10T12:00:00.000Z"),
      to: new Date("2026-07-18T12:00:00.000Z"),
    }

    const formattedHtml = renderToString(
      <ResponsiveDateRangePicker
        defaultValue={range}
        getSelectionAnnouncement={(r) =>
          r?.from && r.to
            ? `Range:${r.from.getUTCDate()}-${r.to.getUTCDate()}`
            : ""
        }
      >
        <ResponsiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDateRangePickerValue
            format={(r) =>
              `Custom:${r.from?.getUTCDate()}-${r.to?.getUTCDate()}`
            }
          />
        </ResponsiveDateRangePickerTrigger>
        <ResponsiveDateRangePickerContent>
          <ResponsiveDateRangePickerClose />
          <ResponsiveDateRangePickerCalendar />
        </ResponsiveDateRangePickerContent>
      </ResponsiveDateRangePicker>,
    )

    expect(formattedHtml).toContain("Custom:10-18")
    expect(formattedHtml).toContain('aria-live="polite"')

    const renderPropHtml = renderToString(
      <ResponsiveDateRangePicker defaultValue={range}>
        <ResponsiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDateRangePickerValue>
            {(r) =>
              r?.from && r.to
                ? `Fn:${r.from.getUTCMonth() + 1}/${r.from.getUTCDate()}..${r.to.getUTCDate()}`
                : "Empty"
            }
          </ResponsiveDateRangePickerValue>
        </ResponsiveDateRangePickerTrigger>
        <ResponsiveDateRangePickerContent>
          <ResponsiveDateRangePickerCalendar />
        </ResponsiveDateRangePickerContent>
      </ResponsiveDateRangePicker>,
    )

    expect(renderPropHtml).toContain("Fn:7/10..18")

    const emptyObjectHtml = renderToString(
      <ResponsiveDateRangePicker
        defaultValue={{ from: undefined, to: undefined }}
      >
        <ResponsiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDateRangePickerValue placeholder="No range" />
        </ResponsiveDateRangePickerTrigger>
        <ResponsiveDateRangePickerContent>
          <ResponsiveDateRangePickerCalendar />
        </ResponsiveDateRangePickerContent>
      </ResponsiveDateRangePicker>,
    )

    expect(emptyObjectHtml).toContain("No range")
    expect(emptyObjectHtml).toContain('data-placeholder=""')
  })

  it("renders ResponsiveDateRangePickerDemo cleanly during SSR without duplicate data-date-* attributes", () => {
    const html = renderToString(<ResponsiveDateRangePickerDemo />)
    expect(html).toContain('data-date-range-picker-trigger=""')
    expect(html).not.toContain('data-date-picker-trigger=""')
    expect(html).toContain('data-slot="date-range-picker-value"')
  })

  it("renders range presets with aria-current and range calendar with ref and no dark:hover:text-foreground", () => {
    const today = new Date(2026, 6, 20)
    const range: DateRange = { from: subDays(today, 6), to: today }
    const calendarRef = createRef<HTMLDivElement>()
    const html = renderToString(
      <ResponsiveDateRangePicker
        defaultValue={range}
        defaultMonth={new Date(2026, 5, 1)}
        today={today}
      >
        <ResponsiveDateRangePickerPresets>
          <ResponsiveDateRangePickerPreset
            value={(d) => ({ from: subDays(d, 6), to: d })}
          >
            Last 7 days
          </ResponsiveDateRangePickerPreset>
        </ResponsiveDateRangePickerPresets>
        <ResponsiveDateRangePickerCalendar ref={calendarRef} />
      </ResponsiveDateRangePicker>,
    )

    expect(html).toContain('aria-label="Date presets"')
    expect(html).toContain('aria-current="true"')
    expect(html).not.toContain("aria-pressed")
    expect(html).toContain("any-pointer-coarse:min-h-11")
    expect(html).not.toContain("dark:hover:text-foreground")
  })

  it("throws when single-date sub-components are nested inside ResponsiveDateRangePicker", () => {
    expect(() =>
      renderToString(
        <ResponsiveDateRangePicker>
          <ResponsiveDatePickerValue />
        </ResponsiveDateRangePicker>,
      ),
    ).toThrow(/single.*range/i)

    expect(() =>
      renderToString(
        <ResponsiveDateRangePicker>
          <ResponsiveDatePickerTrigger />
        </ResponsiveDateRangePicker>,
      ),
    ).toThrow(/single.*range/i)

    expect(() =>
      renderToString(
        <ResponsiveDateRangePicker>
          <ResponsiveDatePickerCalendar />
        </ResponsiveDateRangePicker>,
      ),
    ).toThrow(/single.*range/i)

    expect(() =>
      renderToString(
        <ResponsiveDateRangePicker>
          <ResponsiveDatePickerPreset value={new Date(2026, 6, 15)} />
        </ResponsiveDateRangePicker>,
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
      <ResponsiveDateRangePicker
        defaultValue={range}
        defaultMonth={new Date(2026, 6, 1)}
        today={today}
        locale={fr}
      >
        <ResponsiveDateRangePickerCalendar />
      </ResponsiveDateRangePicker>,
    )

    expect(frHtml).toMatch(
      /aria-label="Aujourd(?:&#x27;|')hui, [^"]*15 juillet[^"]*"/,
    )
    expect(frHtml).toMatch(/aria-label="[^"]*18 juillet[^"]*, sélectionné"/)
    expect(frHtml).toMatch(/aria-label="[^"]*22 juillet[^"]*, sélectionné"/)
  })

  it("forwards resetValue and aligns canClear with required on ResponsiveDateRangePicker", () => {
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
      <ResponsiveDateRangePicker
        value={selected}
        resetValue={baseline}
        required
        onValueChange={() => {}}
      >
        <Probe />
      </ResponsiveDateRangePicker>,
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
      <ResponsiveDateRangePicker
        defaultValue={{ from: new Date(Number.NaN), to: new Date(Number.NaN) }}
        defaultMonth={new Date(Number.NaN)}
      >
        <ResponsiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDateRangePickerValue placeholder="Safe range empty" />
        </ResponsiveDateRangePickerTrigger>
        <ResponsiveDateRangePickerCalendar />
      </ResponsiveDateRangePicker>,
    )
    expect(invalidHtml).toContain("Safe range empty")
    expect(invalidHtml).toContain('data-placeholder=""')
  })

  it("supports layout='bottom' and omits type='button' on polymorphic non-button range presets during SSR", () => {
    const today = new Date(2026, 6, 20)
    const html = renderToString(
      <ResponsiveDateRangePicker
        defaultValue={{ from: subDays(today, 6), to: today }}
        today={today}
        commitMode="staged"
      >
        <ResponsiveDateRangePickerPresets layout="bottom">
          <ResponsiveDateRangePickerPreset
            value={(d) => ({ from: subDays(d, 6), to: d })}
            render={<div />}
            nativeButton={false}
          >
            Last 7 days chip
          </ResponsiveDateRangePickerPreset>
        </ResponsiveDateRangePickerPresets>
        <ResponsiveDateRangePickerFooter />
      </ResponsiveDateRangePicker>,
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
    const rangeMod =
      await import("@/components/ui/responsive-date-range-picker")

    const from = new Date("2026-03-15T01:30:00.000Z") // Mar 14 in America/New_York
    const to = new Date("2026-03-20T01:30:00.000Z") // Mar 19 in America/New_York

    let capturedHook: ReturnType<typeof rangeMod.useDateRangePicker> | null =
      null
    function HookProbe() {
      capturedHook = rangeMod.useDateRangePicker()
      return null
    }

    const html = renderToString(
      <ResponsiveDateRangePicker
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
        <ResponsiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDateRangePickerValue placeholder="Select range" />
        </ResponsiveDateRangePickerTrigger>
        <ResponsiveDateRangePickerCalendar />
      </ResponsiveDateRangePicker>,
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
      <ResponsiveDateRangePicker
        required
        aria-label="Stay dates"
        aria-labelledby="stay-label"
        aria-describedby="stay-hint"
        onValueChange={() => false}
      >
        <ResponsiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDateRangePickerValue placeholder="Pick range" />
        </ResponsiveDateRangePickerTrigger>
      </ResponsiveDateRangePicker>,
    )

    expect(requiredButtonHtml).toContain('data-required=""')
    expect(requiredButtonHtml).not.toContain('aria-required="true"')
    expect(requiredButtonHtml).toContain('aria-label="Stay dates"')
    expect(requiredButtonHtml).toContain('aria-labelledby="stay-label"')
    expect(requiredButtonHtml).toContain('aria-describedby="stay-hint"')

    const comboboxRoleHtml = renderToString(
      <ResponsiveDateRangePicker required>
        <ResponsiveDateRangePickerTrigger
          role="combobox"
          render={<Button variant="outline" />}
        >
          <ResponsiveDateRangePickerValue placeholder="Pick range" />
        </ResponsiveDateRangePickerTrigger>
      </ResponsiveDateRangePicker>,
    )

    expect(comboboxRoleHtml).toContain('aria-required="true"')
    expect(comboboxRoleHtml).toContain('data-required=""')

    const overrideHtml = renderToString(
      <ResponsiveDateRangePicker
        required
        aria-label="Root range label"
        aria-labelledby="root-range-labelled"
        aria-describedby="root-range-described"
      >
        <ResponsiveDateRangePickerTrigger
          role="combobox"
          render={<Button variant="outline" />}
          aria-required={false}
          aria-label="Trigger range label"
          aria-labelledby="trigger-range-labelled"
          aria-describedby="trigger-range-described"
        >
          <ResponsiveDateRangePickerValue placeholder="Pick range" />
        </ResponsiveDateRangePickerTrigger>
      </ResponsiveDateRangePicker>,
    )

    expect(overrideHtml).toContain('aria-required="false"')
    expect(overrideHtml).toContain('data-required=""')
    expect(overrideHtml).toContain('aria-label="Trigger range label"')
    expect(overrideHtml).toContain('aria-labelledby="trigger-range-labelled"')
    expect(overrideHtml).toContain('aria-describedby="trigger-range-described"')
    expect(overrideHtml).not.toContain("Root range label")
  })

  it("elides sr-only PickerFormField proxies on unowned ResponsiveDateRangePicker and mounts them when owned or partially selected", () => {
    const unownedHtml = renderToString(
      <ResponsiveDateRangePicker>
        <ResponsiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDateRangePickerValue placeholder="Pick range" />
        </ResponsiveDateRangePickerTrigger>
      </ResponsiveDateRangePicker>,
    )

    expect(unownedHtml).not.toContain(
      'data-slot="date-range-picker-field-from"',
    )
    expect(unownedHtml).not.toContain('data-slot="date-range-picker-field-to"')
    expect(unownedHtml).not.toContain("<input")

    const namedHtml = renderToString(
      <ResponsiveDateRangePicker startName="from" endName="to">
        <ResponsiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDateRangePickerValue placeholder="Pick range" />
        </ResponsiveDateRangePickerTrigger>
      </ResponsiveDateRangePicker>,
    )
    expect(namedHtml).toContain('data-slot="date-range-picker-field-from"')
    expect(namedHtml).toContain('data-slot="date-range-picker-field-to"')

    const partialHtml = renderToString(
      <ResponsiveDateRangePicker
        defaultValue={{ from: new Date(2026, 6, 10), to: undefined }}
      >
        <ResponsiveDateRangePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDateRangePickerValue placeholder="Pick range" />
        </ResponsiveDateRangePickerTrigger>
      </ResponsiveDateRangePicker>,
    )
    expect(partialHtml).toContain('data-slot="date-range-picker-field-from"')
    expect(partialHtml).toContain('data-slot="date-range-picker-field-to"')
  })
})
