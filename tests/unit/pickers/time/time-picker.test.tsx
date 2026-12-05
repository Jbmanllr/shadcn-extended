import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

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
} from "@/components/ui/time-picker"
import { TimePickerRootBase } from "@/components/ui/time-picker-base"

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
      <TimePicker defaultValue="14:30" locale="en-US" hourCycle={12}>
        <TimePickerTrigger>
          <TimePickerValue />
        </TimePickerTrigger>
      </TimePicker>,
    )

    expect(html12).toContain("02:30 PM")
    // Hidden proxy always keeps canonical 24h wall time regardless of hourCycle
    expect(html12).toContain('value="14:30"')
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
    expect(emptyNoPlaceholder).toContain('value=""')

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
    const html = renderToString(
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
    warnSpy.mockRestore()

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
    expect(nowTag).toContain('data-time-picker-discard-input=""')
    const presetTag = html.match(
      /<button[^>]*data-slot="time-picker-preset"[^>]*>/,
    )?.[0]
    expect(presetTag).toContain('data-time-picker-discard-input=""')
  })
})
