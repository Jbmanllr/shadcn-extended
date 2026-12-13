import { Field } from "@base-ui/react/field"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { withMockedPopoverContent } from "../../../setup/popover-content-mock"

import {
  TimePicker,
  TimePickerApply,
  TimePickerCancel,
  TimePickerClear,
  TimePickerColumn,
  TimePickerColumns,
  TimePickerContent,
  TimePickerDescription,
  TimePickerFooter,
  TimePickerHeader,
  TimePickerInput,
  TimePickerList,
  TimePickerNow,
  TimePickerPanel,
  TimePickerPreset,
  TimePickerPresets,
  TimePickerReset,
  TimePickerSlot,
  TimePickerSlots,
  TimePickerTitle,
  TimePickerTrigger,
  TimePickerValue,
  useTimePicker,
  type TimeSlotDescriptor,
} from "@/components/ui/shadcn-extended/time-picker"
import {
  TimePickerActionsContext,
  TimePickerColumnsBase,
  TimePickerConfigContext,
  TimePickerDisplayContext,
  TimePickerRootBase,
  type TimePickerActionsContextValue,
  type TimePickerConfigContextValue,
  type TimePickerDisplayContextValue,
} from "@/components/ui/shadcn-extended/time-picker-base"
import {
  TimeRangePicker,
  TimeRangePickerInput,
} from "@/components/ui/shadcn-extended/time-range-picker"
import { DEFAULT_TIME_PICKER_LABELS } from "@shadcn-extended/time/format"
import { createTimeGrid } from "@shadcn-extended/time/grid"

describe("TimePicker Node SSR & contract", () => {
  it("renders Trigger, Value, hidden form proxy, and locale formatting without warnings or DOM access", () => {
    const html24 = renderToString(
      <TimePicker defaultValue="14:30" name="appointment">
        <TimePickerTrigger>
          <TimePickerValue placeholder="Pick time" />
        </TimePickerTrigger>
        <TimePickerContent>
          <TimePickerColumns />
        </TimePickerContent>
      </TimePicker>,
    )

    expect(html24).toContain("14:30")
    expect(html24).toContain('data-time-picker-part="trigger"')
    expect(html24).not.toContain('data-slot="time-picker-trigger"')
    expect(html24).toContain('data-slot="time-picker-value"')
    expect(html24).toContain('data-slot="time-picker-field"')
    expect(html24).toContain('name="appointment"')
    expect(html24).toContain('value="14:30"')
    expect(html24).not.toContain('aria-live="polite"')

    const html12 = renderToString(
      <TimePicker
        name="meeting"
        defaultValue="14:30"
        locale="en-US"
        hourCycle={12}
      >
        <TimePickerTrigger>
          <TimePickerValue />
        </TimePickerTrigger>
      </TimePicker>,
    )

    expect(html12).toContain("02:30 PM")
    // Hidden proxy always keeps canonical 24h wall time regardless of hourCycle
    expect(html12).toContain('value="14:30"')

    // Unowned TimePicker emits zero sr-only <input> DOM nodes
    const unownedHtml = renderToString(
      <TimePicker defaultValue="14:30" locale="en-US" hourCycle={12}>
        <TimePickerTrigger>
          <TimePickerValue />
        </TimePickerTrigger>
      </TimePicker>,
    )
    expect(unownedHtml).toContain("02:30 PM")
    expect(unownedHtml).not.toContain("<input")
  })

  it("renders empty Value as placeholder ?? null with data-placeholder", () => {
    const emptyNoPlaceholder = renderToString(
      <TimePicker defaultValue={null}>
        <TimePickerTrigger>
          <TimePickerValue />
        </TimePickerTrigger>
      </TimePicker>,
    )
    expect(emptyNoPlaceholder).toContain('data-placeholder=""')
    expect(emptyNoPlaceholder).not.toContain("<input")

    const emptyNamed = renderToString(
      <TimePicker name="emptyTime" defaultValue={null}>
        <TimePickerTrigger>
          <TimePickerValue />
        </TimePickerTrigger>
      </TimePicker>,
    )
    expect(emptyNamed).toContain('data-placeholder=""')
    expect(emptyNamed).toContain('value=""')

    const emptyWithPlaceholder = renderToString(
      <TimePicker defaultValue={null}>
        <TimePickerTrigger>
          <TimePickerValue placeholder="Select time" />
        </TimePickerTrigger>
      </TimePicker>,
    )
    expect(emptyWithPlaceholder).toContain("Select time")
    expect(emptyWithPlaceholder).toContain('data-placeholder=""')
  })

  it("renders inline Panel with Columns, Presets, Now, Input, Footer, and never invokes Preset resolveOnSelect during SSR", () => {
    const resolveOnSelectSpy = vi.fn(() => "12:00")

    const html = renderToString(
      <TimePicker
        defaultValue="09:00"
        locale="ko-KR"
        hourCycle={12}
        commitMode="staged"
        getSelectionAnnouncement={(value) =>
          value ? `Selected ${value}` : "Cleared"
        }
      >
        <TimePickerInput />
        <TimePickerPanel>
          <TimePickerHeader>
            <TimePickerTitle>Meeting time</TimePickerTitle>
            <TimePickerDescription>Choose a time.</TimePickerDescription>
          </TimePickerHeader>
          <TimePickerPresets aria-label="Quick times">
            <TimePickerPreset value="09:00">Morning</TimePickerPreset>
            <TimePickerPreset value="23:00">Late</TimePickerPreset>
            <TimePickerPreset resolveOnSelect={resolveOnSelectSpy}>
              Dynamic
            </TimePickerPreset>
          </TimePickerPresets>
          <TimePickerColumns />
          <TimePickerFooter>
            <TimePickerNow />
            <TimePickerClear />
            <TimePickerReset />
            <TimePickerCancel />
            <TimePickerApply />
          </TimePickerFooter>
        </TimePickerPanel>
      </TimePicker>,
    )

    expect(resolveOnSelectSpy).not.toHaveBeenCalled()
    expect(html).toContain('data-slot="time-picker-panel"')
    expect(html).toContain('role="group"')
    expect(html).toContain('data-slot="time-picker-columns"')
    expect(html).toContain('dir="ltr"')
    expect(html).toContain('data-base-ui-swipe-ignore="y"')
    expect(html).toContain('data-slot="time-picker-input"')
    expect(html).toContain('data-base-ui-swipe-ignore=""')
    expect(html).toContain('data-slot="time-picker-now"')
    expect(html).toContain('aria-current="true"')
    expect(html).toContain('aria-live="polite"')
    expect(html).toContain('data-slot="time-picker-live-region"')

    // ko-KR places period before hour
    const periodIdx = html.indexOf('data-column="period"')
    const hourIdx = html.indexOf('data-column="hour"')
    expect(periodIdx).toBeGreaterThan(-1)
    expect(hourIdx).toBeGreaterThan(-1)
    expect(periodIdx).toBeLessThan(hourIdx)
  })

  it("hides excluded columns per granularity and hourCycle and respects readOnly on inline Panel", () => {
    const html = renderToString(
      <TimePicker
        defaultValue="10:00"
        granularity="hour"
        hourCycle={24}
        readOnly
      >
        <TimePickerPanel>
          <TimePickerColumns>
            <TimePickerColumn type="hour" />
            <TimePickerColumn type="minute" />
            <TimePickerColumn type="second" />
            <TimePickerColumn type="period" />
          </TimePickerColumns>
        </TimePickerPanel>
      </TimePicker>,
    )

    expect(html).toContain('data-column="hour"')
    expect(html).not.toContain('data-column="minute"')
    expect(html).not.toContain('data-column="second"')
    expect(html).not.toContain('data-column="period"')
    expect(html).toContain('aria-readonly="true"')
    expect(html).toContain('data-readonly=""')
  })

  it("exposes { state, actions, meta } via useTimePicker()", () => {
    let captured: ReturnType<typeof useTimePicker> | null = null

    function Inspector() {
      captured = useTimePicker()
      return <span>{captured.meta.format(captured.state.value)}</span>
    }

    const html = renderToString(
      <TimePicker
        id="meeting-time"
        defaultValue="15:45"
        granularity="minute"
        hourCycle={12}
        locale="en-US"
        required
        aria-invalid={true}
      >
        <Inspector />
      </TimePicker>,
    )

    expect(html).toContain("03:45 PM")
    expect(captured).not.toBeNull()
    expect(captured!.state).toEqual({
      value: "15:45",
      committedValue: "15:45",
      parts: { hour: 15, minute: 45, second: 0 },
      committedParts: { hour: 15, minute: 45, second: 0 },
      open: false,
      surface: "popover",
      edge: undefined,
      mode: "immediate",
      isDirty: false,
      isEmpty: false,
      canCommit: true,
      canClear: false,
      canReset: false,
      disabled: false,
      readOnly: false,
      required: true,
      invalid: true,
    })
    expect(captured!.meta.id).toBe("meeting-time")
    expect(captured!.meta.granularity).toBe("minute")
    expect(captured!.meta.hourCycle).toBe(12)
    expect(captured!.meta.periodPosition).toBe("end")
    expect(typeof captured!.meta.format).toBe("function")
    expect(typeof captured!.actions.select).toBe("function")
    expect(typeof captured!.actions.setValue).toBe("function")
    expect(typeof captured!.actions.now).toBe("function")
    expect(typeof captured!.actions.clear).toBe("function")
    expect(typeof captured!.actions.reset).toBe("function")
    expect(typeof captured!.actions.commit).toBe("function")
    expect(typeof captured!.actions.discard).toBe("function")
    expect(typeof captured!.actions.cancel).toBe("function")
    expect(typeof captured!.actions.setOpen).toBe("function")
  })

  it("renders Slots Time View in SSR with default grid, children(slot), explicit Slot, disabledBehavior, and render/nativeButton parity", () => {
    const descriptors: TimeSlotDescriptor[] = []
    const htmlGenerated = renderToString(
      <TimePicker
        defaultValue="23:30"
        min="23:00"
        max="00:30"
        minuteStep={30}
        isTimeDisabled={(parts) => parts.hour === 0 && parts.minute === 0}
      >
        <TimePickerPanel>
          <TimePickerSlots className="grid-cols-2" disabledBehavior="focusable">
            {(slot) => {
              descriptors.push(slot)
              return (
                <TimePickerSlot key={slot.value} value={slot.value}>
                  {`${slot.label}${slot.isNextDay ? " (+1d)" : ""}`}
                </TimePickerSlot>
              )
            }}
          </TimePickerSlots>
        </TimePickerPanel>
      </TimePicker>,
    )

    expect(htmlGenerated).toContain('data-slot="time-picker-slots"')
    expect(htmlGenerated).toContain('role="group"')
    expect(htmlGenerated).not.toContain("data-base-ui-swipe-ignore")
    expect(htmlGenerated).toContain('data-slot="time-picker-slot"')
    expect(htmlGenerated).toContain('aria-pressed="true"')
    expect(htmlGenerated).toContain('aria-disabled="true"')
    expect(htmlGenerated).toContain("00:30 (+1d)")
    expect(descriptors.map((d) => d.value)).toEqual([
      "23:00",
      "23:30",
      "00:00",
      "00:30",
    ])
    expect(descriptors[1]).toMatchObject({
      value: "23:30",
      parts: { hour: 23, minute: 30, second: 0 },
      selected: true,
      disabled: false,
      isNextDay: false,
    })
    expect(descriptors[2]).toMatchObject({
      value: "00:00",
      disabled: true,
      isNextDay: true,
    })

    const htmlExplicit = renderToString(
      <TimePicker defaultValue="09:00" min="09:00" max="11:00" minuteStep={30}>
        <TimePickerPanel>
          <TimePickerSlots disabledBehavior="hide">
            <TimePickerSlot value="09:00" />
            <TimePickerSlot value="09:15" />
            <TimePickerSlot value="not-a-time" />
            <TimePickerSlot
              value="10:00"
              render={(props) => <span {...props} />}
              nativeButton={false}
            />
          </TimePickerSlots>
        </TimePickerPanel>
      </TimePicker>,
    )

    expect(htmlExplicit).toContain('data-slot-value="09:00"')
    expect(htmlExplicit).not.toContain('data-slot-value="09:15"')
    expect(htmlExplicit).not.toContain('data-slot-value="not-a-time"')
    expect(htmlExplicit).toContain('role="button"')
    expect(htmlExplicit).toContain('data-slot-value="10:00"')
  })

  it("renders List Time View in SSR with listbox/option, CheckIcon, disabledBehavior, maxItems cap, and adapted scroll-body adapter", () => {
    const htmlList = renderToString(
      <TimePicker
        defaultValue="09:30"
        min="09:00"
        max="10:30"
        minuteStep={30}
        isTimeDisabled={(parts) => parts.hour === 10 && parts.minute === 0}
      >
        <TimePickerPanel>
          <TimePickerList>
            {(slot) => (
              <>
                <span>{slot.label}</span>
                <span>Available</span>
              </>
            )}
          </TimePickerList>
        </TimePickerPanel>
      </TimePicker>,
    )

    expect(htmlList).toContain('data-slot="time-picker-list"')
    expect(htmlList).toContain('role="listbox"')
    expect(htmlList).toContain('role="option"')
    expect(htmlList).toContain('aria-selected="true"')
    expect(htmlList).toContain('aria-disabled="true"')
    expect(htmlList).toContain('aria-hidden="true"')
    expect(htmlList).toContain("<svg")
    expect(htmlList).not.toContain("data-base-ui-swipe-ignore")
    expect(htmlList).not.toContain("content-visibility")
    expect(htmlList).not.toContain("contain-intrinsic-size")

    const htmlHidden = renderToString(
      <TimePicker
        defaultValue="09:00"
        min="09:00"
        max="10:00"
        minuteStep={30}
        isTimeDisabled={(parts) => parts.hour === 9 && parts.minute === 30}
      >
        <TimePickerPanel>
          <TimePickerList disabledBehavior="hide" />
        </TimePickerPanel>
      </TimePicker>,
    )
    expect(htmlHidden).toContain('data-list-value="09:00"')
    expect(htmlHidden).not.toContain('data-list-value="09:30"')
    expect(htmlHidden).toContain('data-list-value="10:00"')

    // Default maxItems caps at 1440 for high-density grids (2880 items at secondStep=30)
    const htmlCapped = renderToString(
      <TimePicker defaultValue="00:00:00" granularity="second" secondStep={30}>
        <TimePickerPanel>
          <TimePickerList />
        </TimePickerPanel>
      </TimePicker>,
    )
    const cappedCount = (
      htmlCapped.match(/data-slot="time-picker-list-item"/g) ?? []
    ).length
    expect(cappedCount).toBe(1440)

    // Adapted surface wraps Slots and List in injected scrollBodyAdapter without swipe-ignore
    const htmlAdapted = renderToString(
      <TimePickerRootBase
        defaultValue="09:00"
        min="09:00"
        max="10:00"
        minuteStep={30}
        surface="drawer"
        edge="bottom"
        scrollBodyAdapter={({ children }) => (
          <div data-test-scroll-body="">{children}</div>
        )}
      >
        <TimePickerPanel>
          <TimePickerSlots />
          <TimePickerList />
        </TimePickerPanel>
      </TimePickerRootBase>,
    )
    const scrollBodies = (htmlAdapted.match(/data-test-scroll-body=""/g) ?? [])
      .length
    expect(scrollBodies).toBe(2)
    expect(htmlAdapted).not.toContain("data-base-ui-swipe-ignore")

    // S5: drawer max-h-72 uses standard utility so consumer className overrides cleanly
    expect(htmlAdapted).toContain("max-h-72")
    expect(htmlAdapted).not.toContain("data-[surface=drawer]:max-h-72")
    const htmlListOverride = renderToString(
      <TimePickerRootBase
        defaultValue="09:00"
        min="09:00"
        max="10:00"
        minuteStep={30}
        surface="drawer"
        edge="bottom"
      >
        <TimePickerPanel>
          <TimePickerList className="max-h-96" />
        </TimePickerPanel>
      </TimePickerRootBase>,
    )
    expect(htmlListOverride).toContain("max-h-96")
    expect(htmlListOverride).not.toContain("max-h-72")
  })

  it("omits type='button' on TimePickerNow when rendered non-natively and lets ancestor --time-picker-rows cascade (P4, P7)", () => {
    const html = renderToString(
      <TimePicker defaultValue="09:00">
        <TimePickerPanel>
          <TimePickerColumns />
          <TimePickerNow render={<a href="#now" />} nativeButton={false}>
            Now link
          </TimePickerNow>
        </TimePickerPanel>
      </TimePicker>,
    )

    const nowAnchor = html.match(/<a[^>]*href="#now"[^>]*>/)?.[0]
    expect(nowAnchor).toBeDefined()
    expect(nowAnchor).not.toContain('type="button"')

    // P7: *-columns must not shadow ancestor --time-picker-rows; column-list uses var(--time-picker-rows,5)
    expect(html).not.toContain("[--time-picker-rows:5]")
    expect(html).toContain("var(--time-picker-rows,5)")
  })

  it("uses flex-safe Columns sizing, justify-start trigger alignment, and RTL logical List padding/check positioning (QA-T2, QA-D9, QA-T8, QA-J7)", () => {
    const html = renderToString(
      <TimePicker defaultValue="09:00" minuteStep={30}>
        <TimePickerTrigger>
          <TimePickerValue />
        </TimePickerTrigger>
        <TimePickerPanel>
          <TimePickerColumns />
          <TimePickerList />
        </TimePickerPanel>
      </TimePicker>,
    )
    expect(html).toContain("justify-start")
    expect(html).not.toContain("justify-between")
    expect(html).toContain(
      "max-h-[calc(var(--time-picker-option-height)*var(--time-picker-rows,5))]",
    )
    expect(html).not.toContain("data-[surface=sheet]:flex-1")
    expect(html).toContain("pe-9 ps-3")
    expect(html).toContain("end-3")
    expect(html).not.toContain("pr-9 pl-3")
    expect(html).not.toContain("right-3")
  })

  it("survives malformed locale='fr_FR' on SSR, forwards form to non-overlay inputs, adds ADR-0014 blur-discard attributes on Now/Preset, and narrows TimePickerProps API", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    let html: string
    try {
      html = renderToString(
        <TimePicker
          form="schedule-form"
          name="meetingTime"
          locale="fr_FR"
          defaultValue="09:00"
        >
          <TimePickerInput />
          <TimePickerPanel>
            <TimePickerColumns />
            <TimePickerList />
            <TimePickerPresets>
              <TimePickerPreset value="10:00">10:00</TimePickerPreset>
            </TimePickerPresets>
            <TimePickerNow />
          </TimePickerPanel>
        </TimePicker>,
      )
    } finally {
      warnSpy.mockRestore()
    }

    // Non-overlay TimePickerInput forwards root form without name
    expect(html).toContain('form="schedule-form"')
    const visibleInput = html.match(
      /<input[^>]*data-slot="input-group-control"[^>]*>/,
    )?.[0]
    expect(visibleInput).toBeDefined()
    expect(visibleInput).toContain('form="schedule-form"')
    expect(visibleInput).not.toContain('name="meetingTime"')

    // ADR-0014 §2 blur-discard attribute present on TimePickerNow & TimePickerPreset
    const nowTag = html.match(
      /<button[^>]*data-slot="time-picker-now"[^>]*>/,
    )?.[0]
    expect(nowTag).toContain('data-selection-commit-discard-input=""')
    const presetTag = html.match(
      /<button[^>]*data-slot="time-picker-preset"[^>]*>/,
    )?.[0]
    expect(presetTag).toContain('data-selection-commit-discard-input=""')
  })

  it("propagates root disabled to TimePickerColumnsBase, column listboxes, and every column option", () => {
    const html = renderToString(
      <TimePicker disabled defaultValue="09:30" hourCycle={12} locale="en-US">
        <TimePickerPanel>
          <TimePickerColumns />
        </TimePickerPanel>
      </TimePicker>,
    )

    const columnsTag = html.match(
      /<div[^>]*data-slot="time-picker-columns"[^>]*>/,
    )?.[0]
    expect(columnsTag).toBeDefined()
    expect(columnsTag).toContain('aria-disabled="true"')
    expect(columnsTag).toContain('data-disabled=""')

    const listTags =
      html.match(/<div[^>]*data-slot="time-picker-column-list"[^>]*>/g) ?? []
    expect(listTags.length).toBeGreaterThanOrEqual(3)
    for (const listTag of listTags) {
      expect(listTag).toContain('aria-disabled="true"')
      expect(listTag).toContain('data-disabled=""')
      expect(listTag).toContain('tabindex="-1"')
    }

    const optionTags =
      html.match(/<div[^>]*data-slot="time-picker-option"[^>]*>/g) ?? []
    expect(optionTags.length).toBeGreaterThan(0)
    for (const optionTag of optionTags) {
      expect(optionTag).toContain('aria-disabled="true"')
      expect(optionTag).toContain('data-disabled=""')
      expect(optionTag).toContain('tabindex="-1"')
    }
  })

  it("gates TimePickerSlot focusableWhenDisabled on isDisabled, uses stock Button size=lg and semantic range-middle tokens, and prevents coarse InputGroup overflow", () => {
    const slotsHtml = renderToString(
      <TimePicker defaultValue="09:00" min="09:00" max="10:00" minuteStep={30}>
        <TimePickerPanel>
          <TimePickerSlots>
            <TimePickerSlot value="09:00" focusableWhenDisabled />
            <TimePickerSlot value="11:00" focusableWhenDisabled />
          </TimePickerSlots>
        </TimePickerPanel>
      </TimePicker>,
    )

    const enabledSlot = slotsHtml.match(
      /<button[^>]*data-slot-value="09:00"[^>]*>/,
    )?.[0]
    expect(enabledSlot).toBeDefined()
    expect(enabledSlot).not.toContain('aria-disabled="true"')
    expect(enabledSlot).not.toContain('data-disabled=""')
    expect(enabledSlot).toContain("h-9")
    expect(enabledSlot).not.toContain("min-h-9")
    expect(enabledSlot).toContain("any-pointer-coarse:min-h-11")

    const disabledSlot = slotsHtml.match(
      /<button[^>]*data-slot-value="11:00"[^>]*>/,
    )?.[0]
    expect(disabledSlot).toBeDefined()
    expect(disabledSlot).toContain('aria-disabled="true"')
    expect(disabledSlot).toContain('data-disabled=""')
    expect(disabledSlot).not.toMatch(/\sdisabled(?:=""|\s|>)/)

    // Generated Slots & semantic range-middle tokens (zero dark:bg-primary or min-h-9)
    const generatedSlotsHtml = renderToString(
      <TimePicker defaultValue="09:00" min="09:00" max="10:00" minuteStep={30}>
        <TimePickerPanel>
          <TimePickerSlots
            decorateEntry={(entry) =>
              entry.value === "09:30" ? { isRangeMiddle: true } : {}
            }
          />
        </TimePickerPanel>
      </TimePicker>,
    )
    expect(generatedSlotsHtml).not.toContain("min-h-9")
    expect(generatedSlotsHtml).not.toContain("dark:bg-primary")
    expect(generatedSlotsHtml).not.toContain("border-primary/30")
    const rangeMiddleSlot = generatedSlotsHtml.match(
      /<button[^>]*data-range-middle=""[^>]*>/,
    )?.[0]
    expect(rangeMiddleSlot).toBeDefined()
    expect(rangeMiddleSlot).toContain("h-9")
    expect(rangeMiddleSlot).toContain("bg-primary/15")
    expect(rangeMiddleSlot).toContain("border-primary/25")
    expect(rangeMiddleSlot).toContain("text-foreground")
    expect(rangeMiddleSlot).toContain("hover:bg-primary/20")

    // Coarse-pointer TimePickerInput framing (h-auto + min-h-11 + addon py-0)
    const inputHtml = renderToString(
      <TimePicker defaultValue="09:00">
        <TimePickerInput />
      </TimePicker>,
    )
    const groupTag = inputHtml.match(
      /<div[^>]*data-slot="time-picker-input"[^>]*>/,
    )?.[0]
    expect(groupTag).toBeDefined()
    expect(groupTag).toContain("any-pointer-coarse:h-auto")
    expect(groupTag).toContain("any-pointer-coarse:min-h-11")
    expect(groupTag).not.toMatch(/(?<![:\w-])any-pointer-coarse:h-11(?![:\w-])/)
    const addonTag = inputHtml.match(
      /<div[^>]*data-slot="input-group-addon"[^>]*>/,
    )?.[0]
    expect(addonTag).toBeDefined()
    expect(addonTag).toContain("any-pointer-coarse:py-0")
  })

  it("evaluates isColumnOptionNonexistent in bounded O(1) per option without 86,400-iteration scans", () => {
    const isTimeNonexistent = vi.fn(
      (parts: {
        readonly hour: number
        readonly minute: number
        readonly second: number
      }) => parts.hour === 2,
    )
    const grid = createTimeGrid({
      granularity: "second",
      hourStep: 1,
      minuteStep: 1,
      secondStep: 1,
      isTimeDisabled: (parts) => parts.hour === 2,
    })

    const noop = () => {}
    const config: TimePickerConfigContextValue = {
      id: undefined,
      surface: "popover",
      edge: undefined,
      granularity: "second",
      hourCycle: 24,
      intlHourCycle: "h23",
      periodPosition: "end",
      locale: undefined,
      localeCode: undefined,
      labels: DEFAULT_TIME_PICKER_LABELS,
      grid,
      firstEnabled: { hour: 0, minute: 0, second: 0 },
      disabled: false,
      readOnly: false,
      required: false,
      ariaInvalid: false,
      closeOnSelect: false,
      hasLiveRegion: false,
      format: () => "00:00:00",
      formatSegment: (_kind, value) => String(value).padStart(2, "0"),
      getNow: undefined,
      onInvalidInput: undefined,
      onResolveTypedWallTime: undefined,
      scrollBodyAdapter: ({ children }) => <>{children}</>,
      componentName: "TimePicker",
      isTimeNonexistent,
    }
    const actions: TimePickerActionsContextValue = {
      select: noop,
      setValue: noop,
      commitExternalValue: noop,
      now: noop,
      clear: noop,
      reset: noop,
      commit: () => true,
      discard: noop,
      cancel: noop,
      setOpen: noop,
      requestClose: noop,
      announceValue: noop,
      announceText: noop,
      getColumnGoal: () => null,
      setColumnGoal: noop,
      resetColumnGoal: noop,
      registerPendingInput: () => noop,
      flushPendingInputs: () => true,
      discardPendingInputs: noop,
      registerFocusTarget: () => noop,
      syncProxyDomValue: noop,
    }
    const display: TimePickerDisplayContextValue = {
      displayValue: "00:00:00",
      displayParts: { hour: 0, minute: 0, second: 0 },
      mode: "immediate",
      isDirty: false,
      isEmpty: false,
      canCommit: true,
      canClear: true,
      canReset: false,
    }

    const html = renderToString(
      <TimePickerConfigContext value={config}>
        <TimePickerActionsContext value={actions}>
          <TimePickerDisplayContext value={display}>
            <TimePickerColumnsBase />
          </TimePickerDisplayContext>
        </TimePickerActionsContext>
      </TimePickerConfigContext>,
    )

    const hour2Tag = html.match(/<div[^>]*data-option-key="2"[^>]*>/)?.[0]
    expect(hour2Tag).toBeDefined()
    expect(hour2Tag).toContain('data-dst-nonexistent=""')
    // Previously ran 3,600 iterations for hour 2 alone; bounded probe must stay <= 12 calls!
    expect(isTimeNonexistent.mock.calls.length).toBeLessThanOrEqual(12)

    // Partial-hour gap + consumer-disabled remainder (e.g. Lord Howe 02:00..02:29 gap + 02:30..02:59 disabled)
    // must NOT falsely flag hour 2 as entirely DST-nonexistent.
    const partialGapNonexistent = vi.fn(
      (parts: {
        readonly hour: number
        readonly minute: number
        readonly second: number
      }) => parts.hour === 2 && parts.minute < 30,
    )
    const partialHtml = renderToString(
      <TimePickerConfigContext
        value={{ ...config, isTimeNonexistent: partialGapNonexistent }}
      >
        <TimePickerActionsContext value={actions}>
          <TimePickerDisplayContext value={display}>
            <TimePickerColumnsBase />
          </TimePickerDisplayContext>
        </TimePickerActionsContext>
      </TimePickerConfigContext>,
    )
    const partialHour2Tag = partialHtml.match(
      /<div[^>]*data-option-key="2"[^>]*>/,
    )?.[0]
    expect(partialHour2Tag).toBeDefined()
    expect(partialHour2Tag).not.toContain("data-dst-nonexistent")
    expect(partialGapNonexistent.mock.calls.length).toBeLessThanOrEqual(12)
  })

  it("enforces cancelable veto ordering in commitExternalValue before mutating state or announcing", () => {
    const events: string[] = []
    let capturedSetValue: ((next: string | null) => void) | undefined

    function CaptureActions() {
      const picker = useTimePicker()
      capturedSetValue = picker.actions.setValue
      return null
    }

    renderToString(
      <TimePickerRootBase
        defaultValue="09:00"
        onValueChange={(next) => {
          events.push(`onValueChange:${String(next)}`)
          return false
        }}
        getSelectionAnnouncement={(next) => {
          events.push(`announce:${String(next)}`)
          return `Selected ${String(next)}`
        }}
      >
        <CaptureActions />
      </TimePickerRootBase>,
    )

    expect(capturedSetValue).toBeTypeOf("function")
    capturedSetValue!("11:00")
    // Vetoed commit must invoke onValueChange first and MUST NOT announce or mutate state
    expect(events).toEqual(["onValueChange:11:00"])
  })

  it("drops px-3 override on adapted TimePickerNow while preserving WCAG min-h-11", () => {
    const html = renderToString(
      <TimePickerRootBase defaultValue="09:00" surface="drawer" edge="bottom">
        <TimePickerPanel>
          <TimePickerNow />
        </TimePickerPanel>
      </TimePickerRootBase>,
    )
    const nowTag = html.match(
      /<button[^>]*data-slot="time-picker-now"[^>]*>/,
    )?.[0]
    expect(nowTag).toBeDefined()
    expect(nowTag).toContain("min-h-11")
    expect(nowTag).not.toMatch(/(?<![:\w-])px-3(?![:\w-])/)
  })

  it("propagates Field.Root name, disabled, and invalid onto single TimePickerFormField with overflow-safe sr-only sizing", () => {
    const invalidHtml = renderToString(
      <Field.Root name="meetingTime" invalid>
        <TimePicker defaultValue="09:00" />
      </Field.Root>,
    )

    const invalidFieldTag =
      invalidHtml.match(
        /<input[^>]*data-slot="time-picker-field"[^>]*>/,
      )?.[0] ?? ""
    expect(invalidFieldTag).toBeTruthy()
    expect(invalidFieldTag).toContain('name="meetingTime"')
    expect(invalidFieldTag).toContain('aria-invalid="true"')
    expect(invalidFieldTag).toContain('data-invalid=""')
    expect(invalidFieldTag).toContain("top-0 left-0 size-px border-0 p-0")
    expect(invalidFieldTag).not.toMatch(/\bw-full\b/)

    const disabledHtml = renderToString(
      <Field.Root name="meetingTime" disabled>
        <TimePicker defaultValue="09:00" />
      </Field.Root>,
    )
    const disabledFieldTag =
      disabledHtml.match(
        /<input[^>]*data-slot="time-picker-field"[^>]*>/,
      )?.[0] ?? ""
    expect(disabledFieldTag).toContain('name="meetingTime"')
    expect(disabledFieldTag).toContain('disabled=""')
    expect(disabledFieldTag).toContain('data-disabled=""')
  })

  it("defaults type=button on native TimePickerNow, omits type on custom non-button render, and recognizes aria-invalid grammar/spelling", () => {
    const html = renderToString(
      <TimePicker defaultValue="09:00" aria-invalid="grammar">
        <TimePickerTrigger>Pick time</TimePickerTrigger>
        <TimePickerPanel>
          <TimePickerNow />
          <TimePickerNow render={<button data-kind="custom-btn" />} />
          <TimePickerNow
            render={<span data-kind="custom-span" />}
            nativeButton={false}
          />
          <TimePickerNow
            render={(props) => <a href="#now" data-kind="fn-link" {...props} />}
            nativeButton={false}
          />
        </TimePickerPanel>
      </TimePicker>,
    )

    const defaultNowTag = html.match(
      /<button[^>]*data-slot="time-picker-now"[^>]*>/,
    )?.[0]
    expect(defaultNowTag).toContain('type="button"')

    const customBtnTag = html.match(
      /<button[^>]*data-kind="custom-btn"[^>]*>/,
    )?.[0]
    expect(customBtnTag).toContain('type="button"')

    const customSpanTag = html.match(
      /<span[^>]*data-kind="custom-span"[^>]*>/,
    )?.[0]
    expect(customSpanTag).toBeDefined()
    expect(customSpanTag).not.toContain("type=")

    const fnLinkTag = html.match(/<a[^>]*data-kind="fn-link"[^>]*>/)?.[0]
    expect(fnLinkTag).toBeDefined()
    expect(fnLinkTag).not.toContain("type=")

    const triggerTag = html.match(
      /<button[^>]*data-time-picker-part="trigger"[^>]*>/,
    )?.[0]
    expect(triggerTag).toContain('data-invalid=""')
    expect(triggerTag).toContain('aria-invalid="true"')

    // Shallow record stabilization must not rely on JSON.stringify / JSON.parse
    const stringifySpy = vi.spyOn(JSON, "stringify")
    const parseSpy = vi.spyOn(JSON, "parse")
    try {
      renderToString(
        <TimePicker
          defaultValue="09:00"
          labels={{ now: "Current", apply: "OK" }}
        >
          <TimePickerPanel>
            <TimePickerNow />
          </TimePickerPanel>
        </TimePicker>,
      )
      expect(stringifySpy).not.toHaveBeenCalled()
      expect(parseSpy).not.toHaveBeenCalled()
    } finally {
      stringifySpy.mockRestore()
      parseSpy.mockRestore()
    }
  })

  it("preserves Base UI function-form className on TimePickerContent without cn() silent drop", async () => {
    await withMockedPopoverContent(async ({ renderedPopups }) => {
      const {
        TimePicker: IsolatedTimePicker,
        TimePickerContent: IsolatedTimePickerContent,
      } = await import("@/components/ui/shadcn-extended/time-picker")
      renderToString(
        <IsolatedTimePicker defaultValue="09:00" defaultOpen>
          <IsolatedTimePickerContent
            className={(state) => (state.open ? "tp-fn-open" : "")}
          >
            Body
          </IsolatedTimePickerContent>
        </IsolatedTimePicker>,
      )
      expect(renderedPopups).toHaveLength(1)
      expect(renderedPopups[0]).toContain("overflow-x-auto")
      expect(renderedPopups[0]).toContain("tp-fn-open")
    })
  })

  it("keeps PickerFormField as sole native required owner while role-gating aria-required on Trigger, forwarding root ARIA attributes, and preserving aria-required on Input", () => {
    const html = renderToString(
      <TimePicker
        name="meeting"
        defaultValue="09:00"
        required
        aria-label="Meeting time"
        aria-describedby="meeting-hint"
      >
        <TimePickerTrigger data-case="default-trigger">
          <TimePickerValue />
        </TimePickerTrigger>
        <TimePickerTrigger role="combobox" data-case="combobox-trigger">
          <TimePickerValue />
        </TimePickerTrigger>
        <TimePickerTrigger
          aria-required={true}
          aria-label="Custom trigger label"
          data-case="override-trigger"
        >
          <TimePickerValue />
        </TimePickerTrigger>
        <TimePickerInput aria-label="Meeting time input" />
      </TimePicker>,
    )

    const defaultTriggerTag = html.match(
      /<button[^>]*data-case="default-trigger"[^>]*>/,
    )?.[0]
    expect(defaultTriggerTag).toBeDefined()
    expect(defaultTriggerTag).toContain('data-required=""')
    expect(defaultTriggerTag).not.toContain("aria-required=")
    expect(defaultTriggerTag).toContain('aria-label="Meeting time"')
    expect(defaultTriggerTag).toContain('aria-describedby="meeting-hint"')

    const comboboxTriggerTag = html.match(
      /<button[^>]*data-case="combobox-trigger"[^>]*>/,
    )?.[0]
    expect(comboboxTriggerTag).toBeDefined()
    expect(comboboxTriggerTag).toContain('data-required=""')
    expect(comboboxTriggerTag).toContain('aria-required="true"')

    const overrideTriggerTag = html.match(
      /<button[^>]*data-case="override-trigger"[^>]*>/,
    )?.[0]
    expect(overrideTriggerTag).toBeDefined()
    expect(overrideTriggerTag).toContain('aria-required="true"')
    expect(overrideTriggerTag).toContain('aria-label="Custom trigger label"')

    const visibleInputTag = html.match(
      /<input[^>]*aria-label="Meeting time input"[^>]*>/,
    )?.[0]
    expect(visibleInputTag).toBeDefined()
    expect(visibleInputTag).toContain('aria-required="true"')
    expect(visibleInputTag).toContain('data-required=""')
    expect(visibleInputTag).not.toMatch(/\srequired(?:=|[\s/>])/)

    const proxyFieldTag = html.match(
      /<input[^>]*data-slot="time-picker-field"[^>]*>/,
    )?.[0]
    expect(proxyFieldTag).toBeDefined()
    expect(proxyFieldTag).toMatch(/\srequired(?:=|[\s/>])/)

    // Standalone inline TimePickerPanel receives root ARIA attributes
    const panelHtml = renderToString(
      <TimePicker
        defaultValue="09:00"
        aria-label="Inline schedule time"
        aria-labelledby="inline-heading"
        aria-describedby="inline-hint"
      >
        <TimePickerPanel>
          <TimePickerColumns />
        </TimePickerPanel>
      </TimePicker>,
    )
    const panelTag = panelHtml.match(
      /<div[^>]*data-slot="time-picker-panel"[^>]*>/,
    )?.[0]
    expect(panelTag).toContain('aria-label="Inline schedule time"')
    expect(panelTag).toContain('aria-labelledby="inline-heading"')
    expect(panelTag).toContain('aria-describedby="inline-hint"')
  })

  it("gates aria-keyshortcuts=Alt+ArrowDown strictly to closed external TimePickerInput", () => {
    const closedExternalHtml = renderToString(
      <TimePicker defaultValue="09:00">
        <TimePickerInput aria-label="Closed external" />
        <TimePickerContent>
          <TimePickerColumns />
        </TimePickerContent>
      </TimePicker>,
    )
    const closedExternalTag = closedExternalHtml.match(
      /<input[^>]*aria-label="Closed external"[^>]*>/,
    )?.[0]
    expect(closedExternalTag).toContain('aria-keyshortcuts="Alt+ArrowDown"')

    const openExternalHtml = renderToString(
      <TimePicker defaultValue="09:00" defaultOpen>
        <TimePickerInput aria-label="Open external" />
        <TimePickerContent>
          <TimePickerColumns />
        </TimePickerContent>
      </TimePicker>,
    )
    const openExternalTag = openExternalHtml.match(
      /<input[^>]*aria-label="Open external"[^>]*>/,
    )?.[0]
    expect(openExternalTag).not.toContain("aria-keyshortcuts")

    const inlineHtml = renderToString(
      <TimePicker defaultValue="09:00">
        <TimePickerPanel>
          <TimePickerInput aria-label="Inline input" />
        </TimePickerPanel>
      </TimePicker>,
    )
    const inlineTag = inlineHtml.match(
      /<input[^>]*aria-label="Inline input"[^>]*>/,
    )?.[0]
    expect(inlineTag).not.toContain("aria-keyshortcuts")
  })
})

describe("TimePicker hardening regressions", () => {
  it("neon:F1 — isolates TimePickerInputBase from enclosing Field.Root name and disabled", () => {
    const namedHtml = renderToString(
      <Field.Root name="meetingTime">
        <TimePicker defaultValue="14:30" hourCycle={12} locale="en-US">
          <TimePickerInput aria-label="Meeting time input" />
        </TimePicker>
      </Field.Root>,
    )

    const visibleInput = namedHtml.match(
      /<input[^>]*aria-label="Meeting time input"[^>]*>/,
    )?.[0]
    expect(visibleInput).toBeDefined()
    expect(visibleInput).not.toContain('name="meetingTime"')
    expect(visibleInput).not.toMatch(/\sname=/)

    const proxyInput = namedHtml.match(
      /<input[^>]*data-slot="time-picker-field"[^>]*>/,
    )?.[0]
    expect(proxyInput).toBeDefined()
    expect(proxyInput).toContain('name="meetingTime"')
    expect(proxyInput).toContain('value="14:30"')

    const disabledFieldHtml = renderToString(
      <Field.Root name="meetingTime" disabled>
        <TimePicker defaultValue="14:30">
          <TimePickerInput aria-label="Isolated disabled input" />
        </TimePicker>
      </Field.Root>,
    )
    const isolatedVisible = disabledFieldHtml.match(
      /<input[^>]*aria-label="Isolated disabled input"[^>]*>/,
    )?.[0]
    expect(isolatedVisible).toBeDefined()
    expect(isolatedVisible).not.toContain('disabled=""')
    expect(isolatedVisible).not.toContain('name="meetingTime"')

    const rangeFieldHtml = renderToString(
      <Field.Root name="shiftRange">
        <TimeRangePicker
          startName="shiftStart"
          endName="shiftEnd"
          defaultValue={{ from: "09:00", to: "17:00" }}
        >
          <TimeRangePickerInput bound="from" aria-label="Shift start" />
          <TimeRangePickerInput bound="to" aria-label="Shift end" />
        </TimeRangePicker>
      </Field.Root>,
    )
    const startInput = rangeFieldHtml.match(
      /<input[^>]*aria-label="Shift start"[^>]*>/,
    )?.[0]
    const endInput = rangeFieldHtml.match(
      /<input[^>]*aria-label="Shift end"[^>]*>/,
    )?.[0]
    expect(startInput).toBeDefined()
    expect(endInput).toBeDefined()
    expect(startInput).not.toContain('name="shiftRange"')
    expect(endInput).not.toContain('name="shiftRange"')

    // Outside Field.Root, TimePickerInput preserves exact explicit SSR id without Field.Root wrapping
    const standaloneHtml = renderToString(
      <TimePicker defaultValue="14:30">
        <TimePickerInput id="standalone-ssr-time" />
      </TimePicker>,
    )
    const standaloneInput = standaloneHtml.match(
      /<input[^>]*data-slot="input-group-control"[^>]*>/,
    )?.[0]
    expect(standaloneInput).toBeDefined()
    expect(standaloneInput).toContain('id="standalone-ssr-time"')
  })

  it("enforces out-of-bounds Slot disabling in server markup", () => {
    const html = renderToString(
      <TimePicker min="09:00" max="17:00" minuteStep={60}>
        <TimePickerPanel>
          <TimePickerSlots>
            <TimePickerSlot value="08:00" disabled={false} />
            <TimePickerSlot value="10:00" disabled={false} />
          </TimePickerSlots>
        </TimePickerPanel>
      </TimePicker>,
    )
    const outOfBoundsSlot = html.match(
      /<button[^>]*data-slot-value="08:00"[^>]*>/,
    )?.[0]
    expect(outOfBoundsSlot).toBeDefined()
    expect(outOfBoundsSlot).toMatch(/\sdisabled(?:=""|\s|>)/)
  })
  it("renders one default Slot tab stop on the server", () => {
    const defaultSsr = renderToString(
      <TimePicker min="09:00" max="11:00" minuteStep={60}>
        <TimePickerPanel>
          <TimePickerSlots />
        </TimePickerPanel>
      </TimePicker>,
    )
    const defaultButtons =
      defaultSsr.match(/<button[^>]*data-slot="time-picker-slot"[^>]*>/g) ?? []
    expect(defaultButtons).toHaveLength(3)
    expect(
      defaultButtons.filter((tag) => tag.includes('tabindex="0"')),
    ).toHaveLength(1)
  })
  it("marks all server-rendered Time View options for pointer-only discard", () => {
    const html = renderToString(
      <TimePicker defaultValue="09:00" min="09:00" max="11:00" minuteStep={60}>
        <TimePickerPanel>
          <TimePickerSlots />
          <TimePickerList />
          <TimePickerColumns />
        </TimePickerPanel>
      </TimePicker>,
    )
    const slotTag = html.match(
      /<button[^>]*data-slot="time-picker-slot"[^>]*data-slot-value="11:00"[^>]*>/,
    )?.[0]
    const listTag = html.match(
      /<div[^>]*data-slot="time-picker-list-item"[^>]*data-list-value="11:00"[^>]*>/,
    )?.[0]
    const colTag = html.match(
      /<div[^>]*data-slot="time-picker-option"[^>]*data-option-key="11"[^>]*>/,
    )?.[0]
    expect(slotTag).toContain('data-selection-commit-discard-input="pointer"')
    expect(listTag).toContain('data-selection-commit-discard-input="pointer"')
    expect(colTag).toContain('data-selection-commit-discard-input="pointer"')
  })
  it("astra:F27 — removes disabled TimePickerList from tab order and exposes aria-disabled", () => {
    const disabledHtml = renderToString(
      <TimePicker disabled min="09:00" max="11:00" minuteStep={60}>
        <TimePickerPanel>
          <TimePickerList />
        </TimePickerPanel>
      </TimePicker>,
    )
    const disabledListTag = disabledHtml.match(
      /<div[^>]*data-slot="time-picker-list"[^>]*>/,
    )?.[0]
    expect(disabledListTag).toBeDefined()
    expect(disabledListTag).toContain('aria-disabled="true"')
    expect(disabledListTag).toContain('tabindex="-1"')

    const emptyEnabledHtml = renderToString(
      <TimePicker
        min="09:00"
        max="11:00"
        minuteStep={60}
        isTimeDisabled={() => true}
      >
        <TimePickerPanel>
          <TimePickerList />
        </TimePickerPanel>
      </TimePicker>,
    )
    const emptyListTag = emptyEnabledHtml.match(
      /<div[^>]*data-slot="time-picker-list"[^>]*>/,
    )?.[0]
    expect(emptyListTag).toBeDefined()
    expect(emptyListTag).not.toContain("aria-disabled=")
    expect(emptyListTag).toContain('tabindex="0"')
  })
})
