import { renderToString } from "react-dom/server"
import { TZDate } from "react-day-picker"
import { afterEach, describe, expect, it, vi } from "vitest"

import { withMockedPopoverContent } from "../../../setup/popover-content-mock"

import * as DateTimePickerModule from "@/components/ui/shadcn-extended/date-time-picker"
import {
  DateTimePicker,
  DateTimePickerApply,
  DateTimePickerCalendar,
  DateTimePickerCancel,
  DateTimePickerClear,
  DateTimePickerClose,
  DateTimePickerContent,
  DateTimePickerDescription,
  DateTimePickerFooter,
  DateTimePickerHeader,
  DateTimePickerNow,
  DateTimePickerPanel,
  DateTimePickerPreset,
  DateTimePickerPresets,
  DateTimePickerReset,
  DateTimePickerTimeColumn,
  DateTimePickerTimeColumns,
  DateTimePickerTimeInput,
  DateTimePickerTimeList,
  DateTimePickerTimeSlot,
  DateTimePickerTimeSlots,
  DateTimePickerTitle,
  DateTimePickerTrigger,
  DateTimePickerValue,
  useDateTimePicker,
  type DateTimePickerProps,
} from "@/components/ui/shadcn-extended/date-time-picker"
import { DateTimePickerRootBase } from "@/components/ui/shadcn-extended/date-time-picker-base"
import { resolveWallDateTime } from "@shadcn-extended/time/dst"
import dateTimePickerBaseManifest from "../../../../registry/shadcn/ui/pickers/datetime/date-time-picker-base.manifest.json"
import { DateTimePickerDemo } from "../../../../registry/shadcn/examples/pickers/datetime/date-time-picker-demo"

afterEach(() => {
  vi.restoreAllMocks()
})

describe("DateTimePicker Node SSR & public contract", () => {
  it("exports all 24 composable parts plus useDateTimePicker() and strictly omits DateTimePickerTabs", () => {
    expect(typeof DateTimePicker).toBe("function")
    expect(typeof DateTimePickerTrigger).toBe("function")
    expect(typeof DateTimePickerValue).toBe("function")
    expect(typeof DateTimePickerContent).toBe("function")
    expect(typeof DateTimePickerPanel).toBe("function")
    expect(typeof DateTimePickerHeader).toBe("function")
    expect(typeof DateTimePickerTitle).toBe("function")
    expect(typeof DateTimePickerDescription).toBe("function")
    expect(typeof DateTimePickerClose).toBe("function")
    expect(typeof DateTimePickerCalendar).toBe("function")
    expect(typeof DateTimePickerTimeColumns).toBe("function")
    expect(typeof DateTimePickerTimeColumn).toBe("function")
    expect(typeof DateTimePickerTimeSlots).toBe("function")
    expect(typeof DateTimePickerTimeSlot).toBe("function")
    expect(typeof DateTimePickerTimeList).toBe("function")
    expect(typeof DateTimePickerTimeInput).toBe("function")
    expect(typeof DateTimePickerPresets).toBe("function")
    expect(typeof DateTimePickerPreset).toBe("function")
    expect(typeof DateTimePickerFooter).toBe("function")
    expect(typeof DateTimePickerNow).toBe("function")
    expect(typeof DateTimePickerApply).toBe("function")
    expect(typeof DateTimePickerClear).toBe("function")
    expect(typeof DateTimePickerReset).toBe("function")
    expect(typeof DateTimePickerCancel).toBe("function")
    expect(typeof useDateTimePicker).toBe("function")

    expect("DateTimePickerTabs" in DateTimePickerModule).toBe(false)
    expect("DateTimePickerTabsList" in DateTimePickerModule).toBe(false)
    expect("DateTimePickerTab" in DateTimePickerModule).toBe(false)
    expect("DateTimePickerTabPanel" in DateTimePickerModule).toBe(false)

    // Compile-time guard: zero boolean `invalid` prop and narrowed scalar `commitMode` on DateTimePickerProps
    const _validProps: DateTimePickerProps = {
      "aria-invalid": true,
      commitMode: "staged",
      // @ts-expect-error boolean `invalid` prop is forbidden; use `aria-invalid`
      invalid: true,
    }
    const _invalidCommitModeProps: DateTimePickerProps = {
      // @ts-expect-error constant-Surface DateTimePicker narrows commitMode to SelectionCommitMode
      commitMode: { native: "immediate", drawer: "staged" },
    }
    expect(_validProps).toBeDefined()
    expect(_invalidCommitModeProps).toBeDefined()

    // DateTimePickerBase manifest pins react-day-picker@^10.0.0
    expect(dateTimePickerBaseManifest.dependencies).toContain(
      "react-day-picker@^10.0.0",
    )
  })

  it("renders deterministic SSR output with explicit timeZone, Popover Trigger/Value, and formValueFormat modes", () => {
    const instant = new Date("2026-06-15T18:30:00.000Z") // 14:30 EDT in America/New_York

    const htmlUtc = renderToString(
      <DateTimePicker
        defaultValue={instant}
        timeZone="America/New_York"
        locale="en-US"
        hourCycle={24}
        name="scheduledAt"
        form="event-form"
        aria-label="Event date and time"
      >
        <DateTimePickerTrigger>
          <DateTimePickerValue placeholder="Pick date & time" />
        </DateTimePickerTrigger>
        <DateTimePickerContent>
          <DateTimePickerHeader>
            <DateTimePickerTitle>Event schedule</DateTimePickerTitle>
            <DateTimePickerDescription>
              Choose a date and time.
            </DateTimePickerDescription>
            <DateTimePickerClose />
          </DateTimePickerHeader>
          <DateTimePickerCalendar />
          <DateTimePickerTimeColumns />
        </DateTimePickerContent>
      </DateTimePicker>,
    )

    expect(htmlUtc).toContain('data-date-time-picker-part="trigger"')
    expect(htmlUtc).not.toContain('data-slot="date-time-picker-trigger"')
    expect(htmlUtc).toContain('data-slot="date-time-picker-value"')
    expect(htmlUtc).toContain("14:30")
    expect(htmlUtc).toContain('data-slot="date-time-picker-field"')
    expect(htmlUtc).toContain('name="scheduledAt"')
    expect(htmlUtc).toContain('form="event-form"')
    expect(htmlUtc).toContain('value="2026-06-15T18:30:00.000Z"')
    expect(htmlUtc).not.toContain('aria-live="polite"')

    const htmlOffset = renderToString(
      <DateTimePicker
        defaultValue={instant}
        timeZone="America/New_York"
        locale="en-US"
        hourCycle={12}
        granularity="second"
        name="scheduledOffset"
        formValueFormat="iso-offset"
      >
        <DateTimePickerTrigger>
          <DateTimePickerValue />
        </DateTimePickerTrigger>
      </DateTimePicker>,
    )

    expect(htmlOffset).toContain("02:30:00")
    expect(htmlOffset).toContain("PM")
    expect(htmlOffset).toContain('value="2026-06-15T14:30:00-04:00"')

    // Custom pure formatter + children(value) receives TZDate when timeZone is set
    let emittedValue: Date | undefined
    const htmlCustom = renderToString(
      <DateTimePicker
        defaultValue={instant}
        timeZone="America/New_York"
        name="scheduledEpoch"
        formValueFormat={(d, ctx) =>
          `${ctx.timeZone ?? "local"}:${d.getTime()}`
        }
      >
        <DateTimePickerTrigger>
          <DateTimePickerValue>
            {(val) => {
              emittedValue = val
              return "RENDERED_VALUE"
            }}
          </DateTimePickerValue>
        </DateTimePickerTrigger>
      </DateTimePicker>,
    )

    expect(htmlCustom).toContain("RENDERED_VALUE")
    expect(htmlCustom).toContain(
      `value="America/New_York:${instant.getTime()}"`,
    )
    expect(emittedValue).toBeInstanceOf(TZDate)
    expect(emittedValue?.getTime()).toBe(instant.getTime())
  })

  it("renders inline DateTimePickerPanel with all 4 Time* views, pure static & click-only resolveOnSelect presets, Now, and immediate vs staged Footer", () => {
    const resolveOnSelectSpy = vi.fn(() => new Date("2026-06-20T14:00:00.000Z"))
    const getNowSpy = vi.fn(() => new Date("2026-06-15T12:00:00.000Z"))
    const resolved = resolveWallDateTime(
      { year: 2026, month: 6, day: 15, hour: 10, minute: 30, second: 0 },
      { timeZone: "UTC" },
    )
    const selected = new Date(resolved.epochMs!)

    const captured: { current: ReturnType<typeof useDateTimePicker> | null } = {
      current: null,
    }
    function StateProbe() {
      captured.current = useDateTimePicker()
      return null
    }

    const html = renderToString(
      <DateTimePicker
        defaultValue={selected}
        timeZone="UTC"
        locale="en-US"
        hourCycle={24}
        minuteStep={30}
        getNow={getNowSpy}
        commitMode="immediate"
      >
        <StateProbe />
        <DateTimePickerPanel>
          <DateTimePickerHeader>
            <DateTimePickerTitle render={<h4 />}>
              Inline schedule
            </DateTimePickerTitle>
            <DateTimePickerDescription>
              Pick date and time inline.
            </DateTimePickerDescription>
            <DateTimePickerClose />
          </DateTimePickerHeader>
          <DateTimePickerPresets aria-label="Inline SSR presets">
            <DateTimePickerPreset value={selected}>
              Selected slot
            </DateTimePickerPreset>
            <DateTimePickerPreset resolveOnSelect={resolveOnSelectSpy}>
              Tomorrow 09:00
            </DateTimePickerPreset>
          </DateTimePickerPresets>
          <DateTimePickerCalendar />
          <DateTimePickerTimeColumns>
            <DateTimePickerTimeColumn type="hour" />
            <DateTimePickerTimeColumn type="minute" />
          </DateTimePickerTimeColumns>
          <DateTimePickerTimeSlots>
            <DateTimePickerTimeSlot value="10:30" />
          </DateTimePickerTimeSlots>
          <DateTimePickerTimeList />
          <DateTimePickerTimeInput />
          <DateTimePickerFooter visibility="always">
            <DateTimePickerNow />
            <DateTimePickerClear />
            <DateTimePickerReset />
            <DateTimePickerCancel />
            <DateTimePickerApply />
          </DateTimePickerFooter>
        </DateTimePickerPanel>
      </DateTimePicker>,
    )

    expect(resolveOnSelectSpy).not.toHaveBeenCalled()
    expect(getNowSpy).not.toHaveBeenCalled()
    expect(captured.current?.state.mode).toBe("immediate")
    expect(captured.current?.state.surface).toBe("popover")
    expect(html).toContain('data-slot="date-time-picker-panel"')
    expect(html).toContain('role="group"')
    expect(html).not.toContain('data-date-time-picker-part="close"')
    expect(html).toContain('data-slot="date-time-picker-time-columns"')
    expect(html).toContain('data-slot="date-time-picker-time-slots"')
    expect(html).toContain('data-slot="date-time-picker-time-list"')
    expect(html).toContain('data-slot="date-time-picker-time-input"')
    expect(html).toContain('aria-current="true"')
    expect(html).toContain('data-slot="date-time-picker-now"')
    expect(html).toMatch(
      /data-slot="date-time-picker-now"[^>]*data-selection-commit-discard-input=""|data-selection-commit-discard-input=""[^>]*data-slot="date-time-picker-now"/,
    )
    expect(html).toMatch(
      /data-slot="date-time-picker-preset"[^>]*data-selection-commit-discard-input=""|data-selection-commit-discard-input=""[^>]*data-slot="date-time-picker-preset"/,
    )
  })

  it.each([
    ["vi-VN", "14:30 15 thg 6, 2026"],
    ["ja-JP", "2026年6月15日 14:30"],
    ["ar-EG", "١٥ يونيو ٢٠٢٦، ١٤:٣٠"],
  ])("retains %s date and time order and punctuation", (locale, label) => {
    const html = renderToString(
      <DateTimePicker
        locale={locale}
        timeZone="UTC"
        hourCycle={24}
        defaultValue={new Date("2026-06-15T14:30:00Z")}
      >
        <DateTimePickerValue />
      </DateTimePicker>,
    )
    expect(html).toContain(label)
  })

  it("renders DateTimePickerDemo deterministically in Node SSR with explicit timeZone and iso-utc form value", () => {
    const html = renderToString(<DateTimePickerDemo />)

    expect(html).toContain("Side-by-Side Popover")
    expect(html).toContain("Inline DateTimePickerPanel")
    expect(html).toContain('name="publishAt"')
    expect(html).toContain('value="2026-06-18T18:00:00.000Z"')
    expect(html).toContain('data-slot="date-time-picker-panel"')
    expect(html).toContain('data-slot="date-time-picker-time-slots"')
    expect(html).not.toContain("data-testid")
  })

  it("aligns DateTimePickerTrigger to justify-start, drops px-3 on adapted DateTimePickerNow, omits type on non-button render, and recognizes aria-invalid grammar", () => {
    const html = renderToString(
      <DateTimePickerRootBase
        defaultValue={new Date("2026-06-15T18:30:00.000Z")}
        timeZone="UTC"
        surface="drawer"
        edge="bottom"
        aria-invalid="grammar"
      >
        <DateTimePickerTrigger>
          <DateTimePickerValue />
        </DateTimePickerTrigger>
        <DateTimePickerPanel>
          <DateTimePickerNow />
          <DateTimePickerNow
            render={<span data-kind="dt-span" />}
            nativeButton={false}
          />
        </DateTimePickerPanel>
      </DateTimePickerRootBase>,
    )

    const triggerTag = html.match(
      /<button[^>]*data-date-time-picker-part="trigger"[^>]*>/,
    )?.[0]
    expect(triggerTag).toContain("justify-start")
    expect(triggerTag).not.toContain("justify-between")
    expect(triggerTag).toContain('data-invalid=""')
    expect(triggerTag).toContain('aria-invalid="true"')

    const nowTag = html.match(
      /<button[^>]*data-slot="date-time-picker-now"[^>]*>/,
    )?.[0]
    expect(nowTag).toContain("min-h-11")
    expect(nowTag).not.toMatch(/(?<![:\w-])px-3(?![:\w-])/)
    expect(nowTag).toContain('type="button"')

    const spanTag = html.match(/<span[^>]*data-kind="dt-span"[^>]*>/)?.[0]
    expect(spanTag).toBeDefined()
    expect(spanTag).not.toContain("type=")
  })

  it("preserves Base UI function-form className on DateTimePickerContent without cn() silent drop", async () => {
    await withMockedPopoverContent(async ({ renderedPopups }) => {
      const {
        DateTimePicker: IsolatedDtPicker,
        DateTimePickerContent: IsolatedDtContent,
      } = await import("@/components/ui/shadcn-extended/date-time-picker")
      renderToString(
        <IsolatedDtPicker defaultOpen>
          <IsolatedDtContent
            className={(state) => (state.open ? "dtp-fn-open" : "")}
          >
            Body
          </IsolatedDtContent>
        </IsolatedDtPicker>,
      )
      expect(renderedPopups).toHaveLength(1)
      expect(renderedPopups[0]).toContain("overflow-auto")
      expect(renderedPopups[0]).toContain("dtp-fn-open")
    })
  })

  it("emits data-required on default button trigger without invalid aria-required, and emits both aria-required and data-required on allowed ARIA roles or explicit override", () => {
    const html = renderToString(
      <>
        <DateTimePicker required>
          <DateTimePickerTrigger data-kind="default-button">
            <DateTimePickerValue placeholder="Pick" />
          </DateTimePickerTrigger>
        </DateTimePicker>
        <DateTimePicker required>
          <DateTimePickerTrigger role="combobox" data-kind="combobox-trigger">
            <DateTimePickerValue placeholder="Pick" />
          </DateTimePickerTrigger>
        </DateTimePicker>
        <DateTimePicker required>
          <DateTimePickerTrigger
            aria-required={true}
            data-kind="explicit-required"
          >
            <DateTimePickerValue placeholder="Pick" />
          </DateTimePickerTrigger>
        </DateTimePicker>
      </>,
    )

    const defaultBtn = html.match(
      /<button[^>]*data-kind="default-button"[^>]*>/,
    )?.[0]
    expect(defaultBtn).toContain('data-required=""')
    expect(defaultBtn).not.toContain("aria-required=")

    const comboboxBtn = html.match(
      /<button[^>]*data-kind="combobox-trigger"[^>]*>/,
    )?.[0]
    expect(comboboxBtn).toContain('data-required=""')
    expect(comboboxBtn).toContain('aria-required="true"')

    const explicitBtn = html.match(
      /<button[^>]*data-kind="explicit-required"[^>]*>/,
    )?.[0]
    expect(explicitBtn).toContain('data-required=""')
    expect(explicitBtn).toContain('aria-required="true"')
  })
})
