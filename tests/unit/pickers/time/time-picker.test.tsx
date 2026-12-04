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
  TimePickerNow,
  TimePickerPanel,
  TimePickerPreset,
  TimePickerPresets,
  TimePickerReset,
  TimePickerTitle,
  TimePickerTrigger,
  TimePickerValue,
  useTimePicker,
} from "@/components/ui/time-picker"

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
})
