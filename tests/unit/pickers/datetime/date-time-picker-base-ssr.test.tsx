import { renderToString } from "react-dom/server"
import { TZDate } from "react-day-picker"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  DateTimePickerApplyBase,
  DateTimePickerCalendarBase,
  DateTimePickerCancelBase,
  DateTimePickerClearBase,
  DateTimePickerCloseBase,
  DateTimePickerContentBase,
  DateTimePickerDescriptionBase,
  DateTimePickerFooterBase,
  DateTimePickerHeaderBase,
  DateTimePickerNowBase,
  DateTimePickerPanelBase,
  DateTimePickerPresetBase,
  DateTimePickerPresetsBase,
  DateTimePickerResetBase,
  DateTimePickerRootBase,
  DateTimePickerTimeColumnBase,
  DateTimePickerTimeColumnsBase,
  DateTimePickerTimeInputBase,
  DateTimePickerTimeListBase,
  DateTimePickerTimeSlotBase,
  DateTimePickerTimeSlotsBase,
  DateTimePickerTitleBase,
  DateTimePickerTriggerBase,
  DateTimePickerValueBase,
  useDateTimePicker,
  type DateTimePickerRootBaseProps,
} from "@/components/ui/shadcn-extended/date-time-picker-base"

afterEach(() => {
  vi.restoreAllMocks()
})

describe("DateTimePickerBase composable parts & deterministic Node SSR", () => {
  it("renders Trigger, Value (granularity/hourCycle/timeZone/placeholder/format/children), and single sr-only PickerFormField across formValueFormat modes", () => {
    const instant = new Date("2026-06-15T18:30:45.000Z") // 14:30:45 EDT in America/New_York

    const htmlUtc = renderToString(
      <DateTimePickerRootBase
        defaultValue={instant}
        timeZone="America/New_York"
        locale="en-US"
        hourCycle={24}
        granularity="minute"
        name="meetingAt"
        form="schedule-form"
        readOnly
        aria-label="Meeting date and time"
        aria-invalid={true}
      >
        <DateTimePickerTriggerBase>
          <DateTimePickerValueBase placeholder="Pick date and time" />
        </DateTimePickerTriggerBase>
        <DateTimePickerContentBase>
          <DateTimePickerCalendarBase />
        </DateTimePickerContentBase>
      </DateTimePickerRootBase>,
    )

    expect(htmlUtc).toContain('data-date-time-picker-part="trigger"')
    expect(htmlUtc).not.toContain('data-slot="date-time-picker-trigger"')
    expect(htmlUtc).toContain('data-slot="date-time-picker-value"')
    expect(htmlUtc).toContain("14:30")
    expect(htmlUtc).not.toContain("14:30:45")
    expect(htmlUtc).toContain('data-slot="date-time-picker-field"')
    expect(htmlUtc).toContain('name="meetingAt"')
    expect(htmlUtc).toContain('form="schedule-form"')
    expect(htmlUtc).toContain('value="2026-06-15T18:30:45.000Z"')
    expect(htmlUtc).toContain("readonly")
    expect(htmlUtc).toContain('aria-invalid="true"')
    expect(htmlUtc).not.toContain('aria-live="polite"')

    // Single sr-only form proxy
    expect(
      (htmlUtc.match(/data-slot="date-time-picker-field"/g) ?? []).length,
    ).toBe(1)

    // iso-offset & granularity="second" & 12-hour cycle
    const htmlOffset = renderToString(
      <DateTimePickerRootBase
        defaultValue={instant}
        timeZone="America/New_York"
        locale="en-US"
        hourCycle={12}
        granularity="second"
        name="meetingOffset"
        formValueFormat="iso-offset"
      >
        <DateTimePickerTriggerBase>
          <DateTimePickerValueBase />
        </DateTimePickerTriggerBase>
      </DateTimePickerRootBase>,
    )
    expect(htmlOffset).toContain("02:30:45")
    expect(htmlOffset).toContain("PM")
    expect(htmlOffset).toContain('value="2026-06-15T14:30:45-04:00"')

    // Custom pure formValueFormat + empty placeholder ?? null
    const htmlEmpty = renderToString(
      <DateTimePickerRootBase
        timeZone="UTC"
        name="emptyAt"
        formValueFormat={(d) => `epoch:${d.getTime()}`}
      >
        <DateTimePickerTriggerBase>
          <DateTimePickerValueBase placeholder="Select schedule" />
        </DateTimePickerTriggerBase>
      </DateTimePickerRootBase>,
    )
    expect(htmlEmpty).toContain("Select schedule")
    expect(htmlEmpty).toContain('data-placeholder=""')
    expect(htmlEmpty).toContain('value=""')

    // children(value) render prop receives TZDate when timeZone active
    let capturedValue: Date | undefined
    const htmlFn = renderToString(
      <DateTimePickerRootBase
        defaultValue={instant}
        timeZone="America/New_York"
      >
        <DateTimePickerTriggerBase>
          <DateTimePickerValueBase>
            {(val) => {
              capturedValue = val
              return "CUSTOM_VALUE"
            }}
          </DateTimePickerValueBase>
        </DateTimePickerTriggerBase>
      </DateTimePickerRootBase>,
    )
    expect(htmlFn).toContain("CUSTOM_VALUE")
    expect(capturedValue).toBeInstanceOf(TZDate)
    expect(capturedValue?.getTime()).toBe(instant.getTime())
  })

  it("renders inline Panel with Calendar, all 4 Time* views, Presets (static vs click-only resolveOnSelect), Now, Footer, and suppresses external TimeInput", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const resolveOnSelectSpy = vi.fn(() => new Date("2026-06-20T10:00:00.000Z"))
    const getNowSpy = vi.fn(() => new Date("2026-06-15T12:00:00.000Z"))
    const selected = new Date("2026-06-15T14:00:00.000Z")
    const outOfBounds = new Date("2026-06-01T10:00:00.000Z")

    const html = renderToString(
      <DateTimePickerRootBase
        defaultValue={selected}
        timeZone="UTC"
        locale="en-US"
        hourCycle={24}
        minuteStep={30}
        minDateTime={new Date("2026-06-10T09:00:00.000Z")}
        maxDateTime={new Date("2026-06-25T18:00:00.000Z")}
        getNow={getNowSpy}
        commitMode="staged"
        getSelectionAnnouncement={(v) => (v ? "Selected" : "Cleared")}
      >
        {/* External TimeInput is not supported in v1 and must return null with warnDevOnce */}
        <DateTimePickerTimeInputBase />
        <DateTimePickerPanelBase>
          <DateTimePickerHeaderBase>
            <DateTimePickerTitleBase>Schedule event</DateTimePickerTitleBase>
            <DateTimePickerDescriptionBase>
              Pick date and time
            </DateTimePickerDescriptionBase>
            <DateTimePickerCloseBase />
          </DateTimePickerHeaderBase>
          <DateTimePickerPresetsBase aria-label="Quick schedules">
            <DateTimePickerPresetBase value={selected}>
              Selected Preset
            </DateTimePickerPresetBase>
            <DateTimePickerPresetBase value={outOfBounds}>
              Expired Preset
            </DateTimePickerPresetBase>
            <DateTimePickerPresetBase resolveOnSelect={resolveOnSelectSpy}>
              Relative Preset
            </DateTimePickerPresetBase>
          </DateTimePickerPresetsBase>
          <DateTimePickerCalendarBase />
          <DateTimePickerTimeColumnsBase>
            <DateTimePickerTimeColumnBase type="hour" />
            <DateTimePickerTimeColumnBase type="minute" />
          </DateTimePickerTimeColumnsBase>
          <DateTimePickerTimeSlotsBase>
            <DateTimePickerTimeSlotBase value="14:00" />
          </DateTimePickerTimeSlotsBase>
          <DateTimePickerTimeListBase />
          <DateTimePickerTimeInputBase />
          <DateTimePickerFooterBase>
            <DateTimePickerNowBase
              render={(props) => <span {...props} />}
              nativeButton={false}
            />
            <DateTimePickerClearBase />
            <DateTimePickerResetBase />
            <DateTimePickerCancelBase />
            <DateTimePickerApplyBase />
          </DateTimePickerFooterBase>
        </DateTimePickerPanelBase>
      </DateTimePickerRootBase>,
    )

    expect(resolveOnSelectSpy).not.toHaveBeenCalled()
    expect(getNowSpy).not.toHaveBeenCalled()
    expect(warnSpy).toHaveBeenCalledTimes(1)

    expect(html).toContain('data-slot="date-time-picker-panel"')
    expect(html).toContain('role="group"')
    expect(html).toContain('data-slot="calendar"')
    expect(html).toContain('data-slot="date-time-picker-time-columns"')
    expect(html).toContain('data-slot="date-time-picker-time-column"')
    expect(html).toContain('data-slot="date-time-picker-time-slots"')
    expect(html).toContain('data-slot="date-time-picker-time-slot"')
    expect(html).toContain('data-slot="date-time-picker-time-list"')
    expect(html).toContain('data-slot="date-time-picker-time-list-item"')
    // Only the inline Panel TimeInput rendered (not the external one)
    expect(
      (html.match(/data-slot="date-time-picker-time-input"/g) ?? []).length,
    ).toBe(1)
    expect(html).toContain('data-slot="date-time-picker-presets"')
    expect(html).toContain('data-slot="date-time-picker-preset"')
    expect(html).toContain('aria-current="true"')
    // Out-of-bounds static preset is auto-disabled
    expect(html).toMatch(/disabled=""[^>]*>Expired Preset/)
    expect(html).toContain('data-slot="date-time-picker-now"')
    // Function-form render on Now does not forward type="button" onto <span>
    expect(html).not.toMatch(
      /<span[^>]*data-slot="date-time-picker-now"[^>]*type="button"/,
    )
    // Inline Panel omits Close button
    expect(html).not.toContain('data-date-time-picker-part="close"')
    // Single opt-in aria-live region
    expect(html).toContain('data-slot="date-time-picker-live-region"')
    expect(html).toContain('aria-live="polite"')
  })

  it("marks Australia/Lord_Howe nonexistent minutes, slots, and list options with aria-disabled='true' and data-dst-nonexistent='' while keeping hour 02 enabled", () => {
    // 2026-10-04 02:30 +11:00 in Australia/Lord_Howe = 2026-10-03T15:30:00.000Z
    const lordHoweSpringForward = new Date("2026-10-03T15:30:00.000Z")

    const html = renderToString(
      <DateTimePickerRootBase
        defaultValue={lordHoweSpringForward}
        timeZone="Australia/Lord_Howe"
        locale="en-US"
        hourCycle={24}
        minuteStep={15}
      >
        <DateTimePickerPanelBase>
          <DateTimePickerTimeColumnsBase />
          <DateTimePickerTimeSlotsBase />
          <DateTimePickerTimeListBase />
        </DateTimePickerPanelBase>
      </DateTimePickerRootBase>,
    )

    // Hour 02 must be ENABLED (no aria-disabled / no data-dst-nonexistent on option key "2")
    const hour2Match = html.match(/<div[^>]*data-option-key="2"[^>]*>/)
    expect(hour2Match).not.toBeNull()
    expect(hour2Match![0]).not.toContain('aria-disabled="true"')
    expect(hour2Match![0]).not.toContain("data-dst-nonexistent")

    // Minute 15 in hour 02 is nonexistent (02:15 in [02:00, 02:30))
    const minuteColIdx = html.indexOf('data-column="minute"')
    expect(minuteColIdx).toBeGreaterThan(-1)
    const minuteColHtml = html.slice(minuteColIdx)
    const min15Match = minuteColHtml.match(
      /<div[^>]*data-option-key="15"[^>]*>/,
    )
    expect(min15Match).not.toBeNull()
    expect(min15Match![0]).toContain('aria-disabled="true"')
    expect(min15Match![0]).toContain('data-dst-nonexistent=""')

    // Slot 02:15 is nonexistent with aria-disabled="true" + data-dst-nonexistent=""
    const slot0215Match = html.match(
      /<button[^>]*data-slot-value="02:15"[^>]*>/,
    )
    expect(slot0215Match).not.toBeNull()
    expect(slot0215Match![0]).toContain('aria-disabled="true"')
    expect(slot0215Match![0]).toContain('data-dst-nonexistent=""')

    // Slot 02:30 is valid & selected
    const slot0230Match = html.match(
      /<button[^>]*data-slot-value="02:30"[^>]*>/,
    )
    expect(slot0230Match).not.toBeNull()
    expect(slot0230Match![0]).not.toContain("data-dst-nonexistent")
    expect(slot0230Match![0]).toContain('aria-pressed="true"')

    // List option 02:00 is nonexistent with aria-disabled="true" + data-dst-nonexistent=""
    const list0200Match = html.match(/<div[^>]*data-list-value="02:00"[^>]*>/)
    expect(list0200Match).not.toBeNull()
    expect(list0200Match![0]).toContain('aria-disabled="true"')
    expect(list0200Match![0]).toContain('data-dst-nonexistent=""')
  })

  it("exposes useDateTimePicker() with compact state.dst, ambiguousCandidates, setAmbiguousOccurrence, and setValue", () => {
    // 2026-11-01 01:30 EDT in America/New_York = 2026-11-01T05:30:00.000Z
    const ambiguousInstant = new Date("2026-11-01T05:30:00.000Z")
    let captured: ReturnType<typeof useDateTimePicker> | null = null

    function Inspector() {
      captured = useDateTimePicker()
      return <span>{captured.state.dst.status}</span>
    }

    const html = renderToString(
      <DateTimePickerRootBase
        id="meeting-dt"
        defaultValue={ambiguousInstant}
        timeZone="America/New_York"
        locale="en-US"
        hourCycle={12}
        granularity="minute"
        required
        aria-invalid={true}
      >
        <Inspector />
      </DateTimePickerRootBase>,
    )

    expect(html).toContain("ambiguous")
    expect(captured).not.toBeNull()
    expect(captured!.state.dst.status).toBe("ambiguous")
    expect(captured!.state.dst.ambiguousCandidates).toHaveLength(2)
    expect(
      Date.prototype.toISOString.call(
        captured!.state.dst.ambiguousCandidates![0],
      ),
    ).toBe("2026-11-01T05:30:00.000Z")
    expect(
      Date.prototype.toISOString.call(
        captured!.state.dst.ambiguousCandidates![1],
      ),
    ).toBe("2026-11-01T06:30:00.000Z")
    expect(captured!.state.isPartial).toBe(false)
    expect(captured!.state.ymd).toEqual({ year: 2026, month: 11, day: 1 })
    expect(captured!.state.wallTime).toEqual({ hour: 1, minute: 30, second: 0 })
    expect(captured!.state.invalid).toBe(true)
    expect(captured!.state.required).toBe(true)
    expect(captured!.meta.timeZone).toBe("America/New_York")
    expect(captured!.meta.dstDisambiguation).toBe("compatible")
    expect(typeof captured!.actions.setAmbiguousOccurrence).toBe("function")
    expect(typeof captured!.actions.setValue).toBe("function")
    expect(typeof captured!.actions.select).toBe("function")
    expect(typeof captured!.actions.now).toBe("function")
    expect(typeof captured!.actions.clear).toBe("function")
    expect(typeof captured!.actions.reset).toBe("function")

    // Compile-time guard: zero boolean `invalid` prop on root props
    const _validProps: DateTimePickerRootBaseProps = {
      "aria-invalid": true,
      // @ts-expect-error boolean `invalid` prop is forbidden; use `aria-invalid`
      invalid: true,
    }
    expect(_validProps).toBeDefined()
  })
})

describe("DateTimePickerRootBase hardening — docs, month, bounds, zone, intent, clock", () => {
  it("projects the root month into a westward Calendar time zone during server rendering", () => {
    // Westward Calendar timeZone override projects root June 2026 (UTC) into America/New_York without slipping back to May 2026
    const westwardHtml = renderToString(
      <DateTimePickerRootBase
        timeZone="UTC"
        defaultMonth={new Date("2026-06-01T00:00:00.000Z")}
      >
        <DateTimePickerPanelBase>
          <DateTimePickerCalendarBase timeZone="America/New_York" />
        </DateTimePickerPanelBase>
      </DateTimePickerRootBase>,
    )
    expect(westwardHtml).toContain("June 2026")
    expect(westwardHtml).not.toContain("May 2026")
  })
  it("astra:F30 — Calendar-level today override controls the default year-dropdown horizon", () => {
    const html = renderToString(
      <DateTimePickerRootBase
        timeZone="UTC"
        today={new Date("2026-06-15T12:00:00.000Z")}
        defaultMonth={new Date("2040-06-01T00:00:00.000Z")}
      >
        <DateTimePickerPanelBase>
          <DateTimePickerCalendarBase
            today={new Date("2040-06-15T12:00:00.000Z")}
            captionLayout="dropdown-years"
          />
        </DateTimePickerPanelBase>
      </DateTimePickerRootBase>,
    )
    // With Calendar today=2040, default endMonth horizon is 2040 + 10 = 2050 (not 2026 + 10 = 2036).
    expect(html).toContain(">2050</option>")
  })
})
