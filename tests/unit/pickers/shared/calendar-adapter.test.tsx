import fs from "node:fs"
import path from "node:path"
import { renderToString } from "react-dom/server"
import {
  CalendarDay,
  TZDate,
  getDefaultClassNames,
  type ClassNames,
} from "react-day-picker"
import { fr } from "react-day-picker/locale"
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest"

import {
  CalendarAdapter,
  STABLE_CALENDAR_COMPONENTS,
  type DatePickerCalendarBaseProps,
} from "@/components/ui/shadcn-extended/calendar-adapter"
import { ROOT_DIR } from "../../../../scripts/lib/registry-scan.mjs"

afterEach(() => {
  vi.restoreAllMocks()
})

describe("CalendarAdapter", () => {
  it("renders standalone via props without DatePickerBase context or ResponsivePickerScrollBody", () => {
    const html = renderToString(
      <CalendarAdapter
        month={new TZDate(2026, 6, 1, "UTC")}
        timeZone="UTC"
        selection={{
          mode: "single",
          required: false,
          selected: new TZDate(2026, 6, 15, "UTC"),
          onSelect: () => {},
        }}
      />,
    )

    expect(html).toContain('data-slot="calendar"')
    expect(html).toContain('data-selected-single="true"')
    expect(html).not.toContain('data-slot="date-picker-calendar"')
    expect(html).not.toContain('data-responsive-overlay-body=""')
    expect(html).not.toContain("dark:hover:text-foreground")
    expect(STABLE_CALENDAR_COMPONENTS.DayButton).toBeDefined()
    expect(Object.isFrozen(STABLE_CALENDAR_COMPONENTS)).toBe(true)
    expect(typeof STABLE_CALENDAR_COMPONENTS.DayButton).toBe("object")
  })

  it("emits uniform 44 px adapted day_button classes and branches left selection radius on showWeekNumber while preserving aspect-square on Native Surface", () => {
    const defaultClasses = getDefaultClassNames()

    // 1. Native Surface (adapted=false): preserves aspect-square on day & day_button
    const nativeHtml = renderToString(
      <CalendarAdapter
        adapted={false}
        month={new TZDate(2026, 6, 1, "UTC")}
        timeZone="UTC"
        selection={{
          mode: "single",
          required: false,
          selected: new TZDate(2026, 6, 15, "UTC"),
          onSelect: () => {},
        }}
      />,
    )
    const nativeDayCell = nativeHtml.match(
      new RegExp(`<td[^>]*${defaultClasses.day}[^>]*>`),
    )?.[0]
    const nativeDayButton = nativeHtml.match(
      new RegExp(`<button[^>]*${defaultClasses.day_button}[^>]*>`),
    )?.[0]
    expect(nativeDayCell).toContain("aspect-square")
    expect(nativeDayCell).toContain(
      "[&amp;:first-child[data-selected=true]_button]:rounded-l-(--cell-radius)",
    )
    expect(nativeDayButton).toContain("aspect-square")
    expect(nativeDayButton).not.toContain("aspect-auto")

    // 2. Adapted 7-column (showWeekNumber=false): aspect-auto h-(--cell-size) min-h-11 + :first-child left radius
    const adapted7Html = renderToString(
      <CalendarAdapter
        adapted
        month={new TZDate(2026, 6, 1, "UTC")}
        timeZone="UTC"
        selection={{
          mode: "single",
          required: false,
          selected: new TZDate(2026, 6, 15, "UTC"),
          onSelect: () => {},
        }}
      />,
    )
    const adapted7DayCell = adapted7Html.match(
      new RegExp(`<td[^>]*${defaultClasses.day}[^>]*>`),
    )?.[0]
    const adapted7DayButton = adapted7Html.match(
      new RegExp(`<button[^>]*${defaultClasses.day_button}[^>]*>`),
    )?.[0]
    expect(adapted7DayCell).toContain("aspect-auto")
    expect(adapted7DayCell).toContain(
      "[&amp;:first-child[data-selected=true]_button]:rounded-l-(--cell-radius)",
    )
    expect(adapted7DayCell).not.toContain(":nth-child(2)")
    expect(adapted7DayButton).toContain("aspect-auto")
    expect(adapted7DayButton).toContain("h-(--cell-size)")
    expect(adapted7DayButton).toContain("min-h-11")
    expect(adapted7DayButton).not.toContain("aspect-square")

    // 3. Adapted 8-column (showWeekNumber=true): aspect-auto h-(--cell-size) min-h-11 + :nth-child(2) left radius
    const adapted8Html = renderToString(
      <CalendarAdapter
        adapted
        showWeekNumber
        month={new TZDate(2026, 6, 1, "UTC")}
        timeZone="UTC"
        selection={{
          mode: "single",
          required: false,
          selected: new TZDate(2026, 6, 15, "UTC"),
          onSelect: () => {},
        }}
      />,
    )
    const adapted8DayCell = adapted8Html.match(
      new RegExp(`<td[^>]*${defaultClasses.day}[^>]*>`),
    )?.[0]
    const adapted8DayButton = adapted8Html.match(
      new RegExp(`<button[^>]*${defaultClasses.day_button}[^>]*>`),
    )?.[0]
    expect(adapted8DayCell).toContain("aspect-auto")
    expect(adapted8DayCell).toContain(
      "[&amp;:nth-child(2)[data-selected=true]_button]:rounded-l-(--cell-radius)",
    )
    expect(adapted8DayCell).not.toContain(":first-child")
    expect(adapted8DayButton).toContain("aspect-auto")
    expect(adapted8DayButton).toContain("h-(--cell-size)")
    expect(adapted8DayButton).toContain("min-h-11")
    expect(adapted8DayButton).not.toContain("aspect-square")
  })

  it("guards invalid startMonth, invalid timeZone, and extracts timezone-aware years for defaultEndMonth", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {})

    // 2026-12-31T23:30:00Z is 2027-01-01 08:30 in Asia/Tokyo -> defaultEndMonth must reach 2037 (2027 + 10)
    const yearBoundaryInstant = new Date("2026-12-31T23:30:00.000Z")
    const tokyoDropdownHtml = renderToString(
      <CalendarAdapter
        captionLayout="dropdown"
        timeZone="Asia/Tokyo"
        today={yearBoundaryInstant}
        month={yearBoundaryInstant}
        startMonth={new Date(Number.NaN)}
        selection={{
          mode: "single",
          required: false,
          selected: undefined,
          onSelect: () => {},
        }}
      />,
    )
    expect(tokyoDropdownHtml).toContain('value="2037"')

    // Explicit future startMonth beyond anchorYear + 10 in resolvedTimeZone extends endYear safely
    const futureStartHtml = renderToString(
      <CalendarAdapter
        captionLayout="dropdown"
        timeZone="Asia/Tokyo"
        today={new Date("2026-07-15T12:00:00.000Z")}
        month={new Date("2040-12-31T23:30:00.000Z")}
        startMonth={new Date("2040-12-31T23:30:00.000Z")}
        selection={{
          mode: "single",
          required: false,
          selected: undefined,
          onSelect: () => {},
        }}
      />,
    )
    // 2040-12-31T23:30Z is 2041-01-01 in Asia/Tokyo
    expect(futureStartHtml).toContain('value="2041"')

    // Invalid month, today, selected, and timeZone never throw RangeError
    expect(() =>
      renderToString(
        <CalendarAdapter
          captionLayout="dropdown"
          timeZone="UTC+2"
          today={new Date(Number.NaN)}
          month={new Date(Number.NaN)}
          startMonth={new Date(Number.NaN)}
          endMonth={new Date(Number.NaN)}
          selection={{
            mode: "single",
            required: false,
            selected: new Date(Number.NaN),
            onSelect: () => {},
          }}
        />,
      ),
    ).not.toThrow()
  })

  it("omits defaultMonth and exposes no public cellAspect prop on DatePickerCalendarBaseProps", () => {
    expectTypeOf<"defaultMonth">().not.toExtend<
      keyof DatePickerCalendarBaseProps
    >()
    expectTypeOf<"cellAspect">().not.toExtend<
      keyof DatePickerCalendarBaseProps
    >()
  })

  it("omits dropdown_root override when consumer omits classNames.dropdown_root and merges consumer dropdown_root when provided", async () => {
    const defaultClasses = getDefaultClassNames()
    const capturedCalendarClassNames: Array<Partial<ClassNames> | undefined> =
      []

    vi.resetModules()
    vi.doMock("@/components/ui/calendar", async (importOriginal) => {
      const actual =
        await importOriginal<typeof import("@/components/ui/calendar")>()
      return {
        ...actual,
        Calendar: (props: React.ComponentProps<typeof actual.Calendar>) => {
          capturedCalendarClassNames.push(props.classNames)
          return actual.Calendar(props)
        },
      }
    })

    try {
      const { CalendarAdapter: IsolatedCalendarAdapter } =
        await import("@/components/ui/shadcn-extended/calendar-adapter")

      // 1. Omitted classNames.dropdown_root -> key omitted so stock Calendar preserves preset dropdown_root styling
      capturedCalendarClassNames.length = 0
      renderToString(
        <IsolatedCalendarAdapter
          captionLayout="dropdown"
          month={new TZDate(2026, 6, 1, "UTC")}
          timeZone="UTC"
          selection={{
            mode: "single",
            required: false,
            selected: undefined,
            onSelect: () => {},
          }}
        />,
      )
      expect(capturedCalendarClassNames).toHaveLength(1)
      expect(
        Object.hasOwn(capturedCalendarClassNames[0] ?? {}, "dropdown_root"),
      ).toBe(false)

      // 2. Explicit { dropdown_root: undefined } -> also omits key so stock Calendar's dropdown_root is never wiped
      capturedCalendarClassNames.length = 0
      const explicitUndefinedHtml = renderToString(
        <IsolatedCalendarAdapter
          captionLayout="dropdown"
          month={new TZDate(2026, 6, 1, "UTC")}
          timeZone="UTC"
          classNames={{ dropdown_root: undefined }}
          selection={{
            mode: "single",
            required: false,
            selected: undefined,
            onSelect: () => {},
          }}
        />,
      )
      expect(
        Object.hasOwn(capturedCalendarClassNames[0] ?? {}, "dropdown_root"),
      ).toBe(false)
      expect(explicitUndefinedHtml).toContain(defaultClasses.dropdown_root)
      expect(explicitUndefinedHtml).toContain(
        "relative rounded-(--cell-radius)",
      )

      // 3. Consumer classNames.dropdown_root -> merged cleanly with base classes and defaultClasses.dropdown_root
      capturedCalendarClassNames.length = 0
      const customHtml = renderToString(
        <IsolatedCalendarAdapter
          captionLayout="dropdown"
          month={new TZDate(2026, 6, 1, "UTC")}
          timeZone="UTC"
          classNames={{ dropdown_root: "ring-2 border-input" }}
          selection={{
            mode: "single",
            required: false,
            selected: undefined,
            onSelect: () => {},
          }}
        />,
      )
      expect(capturedCalendarClassNames[0]?.dropdown_root).toContain("ring-2")
      expect(capturedCalendarClassNames[0]?.dropdown_root).toContain(
        "border-input",
      )
      expect(capturedCalendarClassNames[0]?.dropdown_root).toContain(
        defaultClasses.dropdown_root,
      )
      expect(customHtml).toContain("ring-2")
      expect(customHtml).toContain("border-input")
    } finally {
      vi.doUnmock("@/components/ui/calendar")
      vi.resetModules()
    }
  })

  it("formats captions and cardinal day labels via react-day-picker DateLib with zero direct date-fns imports or dependencies", () => {
    const adapterSource = fs.readFileSync(
      path.join(
        ROOT_DIR,
        "registry/shadcn/ui/pickers/shared/calendar-adapter.tsx",
      ),
      "utf8",
    )
    expect(adapterSource).not.toMatch(/from\s+["']date-fns/)

    const adapterManifest = JSON.parse(
      fs.readFileSync(
        path.join(
          ROOT_DIR,
          "registry/shadcn/ui/pickers/shared/calendar-adapter.manifest.json",
        ),
        "utf8",
      ),
    ) as { readonly dependencies?: readonly string[] }
    expect(
      (adapterManifest.dependencies ?? []).some((dep) =>
        dep.startsWith("date-fns"),
      ),
    ).toBe(false)

    // Non-PPPP captions honor react-day-picker locale via DateLib while PPPP stays cardinal
    const enHtml = renderToString(
      <CalendarAdapter
        month={new TZDate(2026, 6, 1, "UTC")}
        timeZone="UTC"
        selection={{
          mode: "single",
          required: false,
          selected: new TZDate(2026, 6, 15, "UTC"),
          onSelect: () => {},
        }}
      />,
    )
    expect(enHtml).toContain("July 2026")
    expect(enHtml).toContain("Wednesday, July 15, 2026")
    expect(enHtml).not.toContain("15th")

    const frHtml = renderToString(
      <CalendarAdapter
        month={new TZDate(2026, 6, 1, "UTC")}
        timeZone="UTC"
        locale={fr}
        selection={{
          mode: "single",
          required: false,
          selected: new TZDate(2026, 6, 15, "UTC"),
          onSelect: () => {},
        }}
      />,
    )
    expect(frHtml.toLowerCase()).toContain("juillet 2026")
    expect(frHtml.toLowerCase()).toContain("15 juillet 2026")
  })

  it("decouples StableCalendarDayButton from useDayPicker, preserves memo stability across volatile handlers, and formats data-day identically to toLocaleDateString via cached Intl.DateTimeFormat", () => {
    // StableCalendarDayButton must render without DayPickerProvider context (proving zero useDayPicker() subscription),
    // whereas StableCalendarDropdown intentionally reads DayPicker context and throws when rendered standalone.
    const DayButton = STABLE_CALENDAR_COMPONENTS.DayButton!
    const Dropdown = STABLE_CALENDAR_COMPONENTS.Dropdown!
    const sampleDate = new TZDate(2026, 6, 15, "Asia/Tokyo")
    const displayMonth = new TZDate(2026, 6, 1, "Asia/Tokyo")
    const expectedEnUs = sampleDate.toLocaleDateString("en-US")
    const expectedFr = sampleDate.toLocaleDateString("fr-FR")

    const toLocaleSpy = vi.spyOn(Date.prototype, "toLocaleDateString")

    let standaloneHtml = ""
    expect(() => {
      standaloneHtml = renderToString(
        <DayButton
          day={new CalendarDay(sampleDate, displayMonth)}
          modifiers={{}}
        >
          15
        </DayButton>,
      )
    }).not.toThrow()
    expect(standaloneHtml).toContain("data-day=")
    expect(() => renderToString(<Dropdown options={[]} />)).toThrow()

    // Custom memo comparator skips re-renders when only volatile event handler identities change,
    // while invalidating on semantic day or modifier changes.
    const memoCompare = (
      DayButton as unknown as {
        readonly compare?: (
          prev: Record<string, unknown>,
          next: Record<string, unknown>,
        ) => boolean
      }
    ).compare
    expect(typeof memoCompare).toBe("function")
    const baseDayA = new CalendarDay(sampleDate, displayMonth)
    const baseDayB = new CalendarDay(
      new TZDate(2026, 6, 15, "Asia/Tokyo"),
      displayMonth,
    )
    const otherDay = new CalendarDay(
      new TZDate(2026, 6, 16, "Asia/Tokyo"),
      displayMonth,
    )
    expect(
      memoCompare!(
        { day: baseDayA, modifiers: { selected: false }, onClick: () => {} },
        { day: baseDayB, modifiers: { selected: false }, onClick: () => {} },
      ),
    ).toBe(true)
    expect(
      memoCompare!(
        { day: baseDayA, modifiers: { selected: false }, onClick: () => {} },
        { day: baseDayB, modifiers: { selected: true }, onClick: () => {} },
      ),
    ).toBe(false)
    expect(
      memoCompare!(
        { day: baseDayA, modifiers: { selected: false }, onClick: () => {} },
        { day: otherDay, modifiers: { selected: false }, onClick: () => {} },
      ),
    ).toBe(false)

    const enHtml = renderToString(
      <CalendarAdapter
        month={displayMonth}
        timeZone="Asia/Tokyo"
        locale={{ code: "en-US" }}
        selection={{
          mode: "single",
          required: false,
          selected: sampleDate,
          onSelect: () => {},
        }}
      />,
    )
    expect(enHtml).toContain(`data-day="${expectedEnUs}"`)

    const frHtml = renderToString(
      <CalendarAdapter
        month={displayMonth}
        timeZone="Asia/Tokyo"
        locale={{ code: "fr-FR" }}
        selection={{
          mode: "single",
          required: false,
          selected: sampleDate,
          onSelect: () => {},
        }}
      />,
    )
    expect(frHtml).toContain(`data-day="${expectedFr}"`)
    expect(toLocaleSpy).not.toHaveBeenCalled()
  })
})
