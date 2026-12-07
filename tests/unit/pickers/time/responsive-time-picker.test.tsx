import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { ResponsiveTimePickerDemo } from "../../../../registry/base/examples/pickers/time/responsive-time-picker-demo"
import {
  ResponsiveTimePicker,
  ResponsiveTimePickerApply,
  ResponsiveTimePickerCancel,
  ResponsiveTimePickerClear,
  ResponsiveTimePickerClose,
  ResponsiveTimePickerColumn,
  ResponsiveTimePickerColumns,
  ResponsiveTimePickerContent,
  ResponsiveTimePickerDescription,
  ResponsiveTimePickerFooter,
  ResponsiveTimePickerHeader,
  ResponsiveTimePickerInput,
  ResponsiveTimePickerList,
  ResponsiveTimePickerNow,
  ResponsiveTimePickerPreset,
  ResponsiveTimePickerPresets,
  ResponsiveTimePickerReset,
  ResponsiveTimePickerSlot,
  ResponsiveTimePickerSlots,
  ResponsiveTimePickerTitle,
  ResponsiveTimePickerTrigger,
  ResponsiveTimePickerValue,
  useTimePicker,
} from "@/components/ui/responsive-time-picker"

describe("ResponsiveTimePicker Node SSR & contract", () => {
  it("renders Trigger with default outline Button, Value, hidden 24h proxy, and zero data-slot clobber on Popover surface", () => {
    const html = renderToString(
      <ResponsiveTimePicker
        responsive={{ base: "drawer", lg: "popover" }}
        defaultValue="14:30"
        name="meetingTime"
        locale="en-US"
        hourCycle={12}
      >
        <ResponsiveTimePickerTrigger>
          <ResponsiveTimePickerValue placeholder="Pick time" />
        </ResponsiveTimePickerTrigger>
        <ResponsiveTimePickerContent>
          <ResponsiveTimePickerHeader>
            <ResponsiveTimePickerTitle>Meeting time</ResponsiveTimePickerTitle>
            <ResponsiveTimePickerDescription>
              Select a wall time.
            </ResponsiveTimePickerDescription>
          </ResponsiveTimePickerHeader>
          <ResponsiveTimePickerColumns />
        </ResponsiveTimePickerContent>
      </ResponsiveTimePicker>,
    )

    expect(html).toContain("02:30 PM")
    expect(html).toContain('data-time-picker-part="trigger"')
    expect(html).not.toContain('data-slot="time-picker-trigger"')
    expect(html).toContain('data-slot="time-picker-value"')
    expect(html).toContain('data-slot="time-picker-field"')
    expect(html).toContain('name="meetingTime"')
    expect(html).toContain('value="14:30"')
    expect(html).not.toContain('aria-live="polite"')
  })

  it("defaults to IMMEDIATE_COMMIT_DEFAULTS across Drawer, Sheet, and Popover surfaces and exposes useTimePicker()", () => {
    const capturedBySurface: Record<
      string,
      ReturnType<typeof useTimePicker>
    > = {}

    function Inspector({ tag }: { readonly tag: string }) {
      capturedBySurface[tag] = useTimePicker()
      return <span>{capturedBySurface[tag].state.surface}</span>
    }

    renderToString(
      <>
        <ResponsiveTimePicker
          responsive={{ base: "popover" }}
          defaultValue="09:00"
        >
          <Inspector tag="popover" />
        </ResponsiveTimePicker>
        <ResponsiveTimePicker
          responsive={{ base: { surface: "drawer", edge: "bottom" } }}
          defaultValue="09:00"
        >
          <Inspector tag="drawer" />
        </ResponsiveTimePicker>
        <ResponsiveTimePicker
          responsive={{ base: { surface: "sheet", edge: "right" } }}
          defaultValue="09:00"
        >
          <Inspector tag="sheet" />
        </ResponsiveTimePicker>
        <ResponsiveTimePicker
          responsive={{ base: { surface: "drawer", edge: "bottom" } }}
          commitMode={{ drawer: "staged", sheet: "staged" }}
          defaultValue="09:00"
        >
          <Inspector tag="drawer-staged" />
        </ResponsiveTimePicker>
      </>,
    )

    expect(capturedBySurface["popover"]?.state.surface).toBe("popover")
    expect(capturedBySurface["popover"]?.state.mode).toBe("immediate")
    expect(capturedBySurface["drawer"]?.state.surface).toBe("drawer")
    expect(capturedBySurface["drawer"]?.state.edge).toBe("bottom")
    expect(capturedBySurface["drawer"]?.state.mode).toBe("immediate")
    expect(capturedBySurface["sheet"]?.state.surface).toBe("sheet")
    expect(capturedBySurface["sheet"]?.state.edge).toBe("right")
    expect(capturedBySurface["sheet"]?.state.mode).toBe("immediate")
    expect(capturedBySurface["drawer-staged"]?.state.mode).toBe("staged")
  })

  it("injects ResponsivePickerScrollBody for adapted Slots and List while preserving Columns own scrollers with swipe-ignore=y", () => {
    const htmlSlotsAndList = renderToString(
      <ResponsiveTimePicker
        responsive={{ base: { surface: "drawer", edge: "bottom" } }}
        defaultValue="09:00"
        min="09:00"
        max="10:00"
        minuteStep={30}
        defaultOpen
      >
        <ResponsiveTimePickerTrigger>
          <ResponsiveTimePickerValue />
        </ResponsiveTimePickerTrigger>
        <ResponsiveTimePickerSlots />
        <ResponsiveTimePickerList />
        <ResponsiveTimePickerColumns>
          <ResponsiveTimePickerColumn type="hour" />
          <ResponsiveTimePickerColumn type="minute" />
        </ResponsiveTimePickerColumns>
      </ResponsiveTimePicker>,
    )

    // Adapted Slots & List each mount ResponsivePickerScrollBody (`data-slot="responsive-picker-scroll-body"`)
    const scrollBodyMatches =
      htmlSlotsAndList.match(/data-slot="responsive-picker-scroll-body"/g) ?? []
    expect(scrollBodyMatches).toHaveLength(2)

    // Columns keeps its own scrollers with data-base-ui-swipe-ignore="y"
    expect(htmlSlotsAndList).toContain('data-slot="time-picker-columns"')
    expect(htmlSlotsAndList).toContain('data-base-ui-swipe-ignore="y"')
    expect(htmlSlotsAndList).toContain('data-slot="time-picker-slots"')
    expect(htmlSlotsAndList).toContain('data-slot="time-picker-list"')
  })

  it("exposes all 22 composable parts without Panel and never invokes Preset resolveOnSelect during SSR", () => {
    const resolveOnSelectSpy = vi.fn(() => "12:00")

    const html = renderToString(
      <ResponsiveTimePicker
        responsive={{ base: "popover" }}
        defaultValue="10:00"
        commitMode={{ drawer: "staged", sheet: "staged" }}
        modal={{ popover: false, drawer: true, sheet: true }}
        drawerProps={{ showSwipeHandle: true }}
        sheetProps={{ disablePointerDismissal: false }}
        getSelectionAnnouncement={(v) => (v ? `Selected ${v}` : "Cleared")}
      >
        <ResponsiveTimePickerInput />
        <ResponsiveTimePickerTrigger
          render={(props) => <span {...props} />}
          nativeButton={false}
        >
          <ResponsiveTimePickerValue placeholder="Choose time" />
        </ResponsiveTimePickerTrigger>
        <ResponsiveTimePickerPresets aria-label="SSR Presets">
          <ResponsiveTimePickerPreset value="10:00">
            10:00
          </ResponsiveTimePickerPreset>
          <ResponsiveTimePickerPreset resolveOnSelect={resolveOnSelectSpy}>
            Dynamic
          </ResponsiveTimePickerPreset>
        </ResponsiveTimePickerPresets>
        <ResponsiveTimePickerSlots>
          <ResponsiveTimePickerSlot value="10:00" />
        </ResponsiveTimePickerSlots>
        <ResponsiveTimePickerFooter visibility="always">
          <ResponsiveTimePickerNow />
          <ResponsiveTimePickerClear />
          <ResponsiveTimePickerReset />
          <ResponsiveTimePickerCancel />
          <ResponsiveTimePickerApply />
        </ResponsiveTimePickerFooter>
        <ResponsiveTimePickerContent>
          <ResponsiveTimePickerHeader>
            <ResponsiveTimePickerTitle>Time</ResponsiveTimePickerTitle>
            <ResponsiveTimePickerDescription>
              Pick time
            </ResponsiveTimePickerDescription>
            <ResponsiveTimePickerClose />
          </ResponsiveTimePickerHeader>
        </ResponsiveTimePickerContent>
      </ResponsiveTimePicker>,
    )

    expect(resolveOnSelectSpy).not.toHaveBeenCalled()
    expect(html).toContain('role="button"')
    expect(html).toContain('data-slot="time-picker-input"')
    expect(html).toContain('data-slot="time-picker-presets"')
    expect(html).toContain('data-slot="time-picker-now"')
    expect(html).toContain('aria-live="polite"')
  })

  it("renders ResponsiveTimePickerDemo in SSR with h4 headings and zero data-testid", () => {
    const html = renderToString(<ResponsiveTimePickerDemo />)

    expect(html).toContain("<h4")
    expect(html).toContain("3-Surface Staged Columns")
    expect(html).toContain("Immediate List (15-min)")
    expect(html).toContain("09:30 AM")
    expect(html).toContain("02:00 PM")
    expect(html).not.toContain("data-testid")
  })

  it("role-gates aria-required on ResponsiveTimePickerTrigger, forwards root ARIA attributes, and preserves aria-required on ResponsiveTimePickerInput without native required on visible input", () => {
    const html = renderToString(
      <ResponsiveTimePicker
        responsive={{ base: "popover" }}
        name="meeting"
        defaultValue="09:00"
        required
        aria-label="Responsive meeting"
        aria-labelledby="resp-heading"
        aria-describedby="resp-hint"
      >
        <ResponsiveTimePickerTrigger data-case="default-trigger">
          <ResponsiveTimePickerValue />
        </ResponsiveTimePickerTrigger>
        <ResponsiveTimePickerTrigger
          role="combobox"
          data-case="combobox-trigger"
        >
          <ResponsiveTimePickerValue />
        </ResponsiveTimePickerTrigger>
        <ResponsiveTimePickerInput aria-label="Responsive meeting time" />
      </ResponsiveTimePicker>,
    )

    const triggerTag = html.match(
      /<button[^>]*data-case="default-trigger"[^>]*>/,
    )?.[0]
    expect(triggerTag).toContain('data-required=""')
    expect(triggerTag).not.toContain("aria-required=")
    expect(triggerTag).toContain('aria-label="Responsive meeting"')
    expect(triggerTag).toContain('aria-labelledby="resp-heading"')
    expect(triggerTag).toContain('aria-describedby="resp-hint"')

    const comboboxTag = html.match(
      /<button[^>]*data-case="combobox-trigger"[^>]*>/,
    )?.[0]
    expect(comboboxTag).toContain('data-required=""')
    expect(comboboxTag).toContain('aria-required="true"')

    const visibleInputTag = html.match(
      /<input[^>]*aria-label="Responsive meeting time"[^>]*>/,
    )?.[0]
    expect(visibleInputTag).toContain('aria-required="true"')
    expect(visibleInputTag).toContain('data-required=""')
    expect(visibleInputTag).not.toMatch(/\srequired(?:=|[\s/>])/)
  })
})
