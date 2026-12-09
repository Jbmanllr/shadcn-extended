import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { AdaptiveTimePickerDemo } from "../../../../registry/shadcn/examples/pickers/time/adaptive-time-picker-demo"
import systhemeTimePickerManifest from "../../../../registry/shadcn/ui/pickers/time/adaptive-time-picker.manifest.json"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  AdaptiveTimePicker,
  AdaptiveTimePickerApply,
  AdaptiveTimePickerCancel,
  AdaptiveTimePickerClear,
  AdaptiveTimePickerClose,
  AdaptiveTimePickerColumn,
  AdaptiveTimePickerColumns,
  AdaptiveTimePickerContent,
  AdaptiveTimePickerDescription,
  AdaptiveTimePickerFooter,
  AdaptiveTimePickerHeader,
  AdaptiveTimePickerInput,
  AdaptiveTimePickerList,
  AdaptiveTimePickerNow,
  AdaptiveTimePickerPreset,
  AdaptiveTimePickerPresets,
  AdaptiveTimePickerReset,
  AdaptiveTimePickerSlot,
  AdaptiveTimePickerSlots,
  AdaptiveTimePickerTitle,
  AdaptiveTimePickerTrigger,
  AdaptiveTimePickerValue,
  useTimePicker,
} from "@/components/ui/adaptive-time-picker"

describe("AdaptiveTimePicker Node SSR & contract", () => {
  it("renders Trigger with default outline Button, Value, hidden 24h proxy, and zero data-slot clobber on Popover surface", () => {
    const html = renderToString(
      <AdaptiveTimePicker
        responsive={{ base: "drawer", lg: "popover" }}
        defaultValue="14:30"
        name="meetingTime"
        locale="en-US"
        hourCycle={12}
      >
        <AdaptiveTimePickerTrigger>
          <AdaptiveTimePickerValue placeholder="Pick time" />
        </AdaptiveTimePickerTrigger>
        <AdaptiveTimePickerContent>
          <AdaptiveTimePickerHeader>
            <AdaptiveTimePickerTitle>Meeting time</AdaptiveTimePickerTitle>
            <AdaptiveTimePickerDescription>
              Select a wall time.
            </AdaptiveTimePickerDescription>
          </AdaptiveTimePickerHeader>
          <AdaptiveTimePickerColumns />
        </AdaptiveTimePickerContent>
      </AdaptiveTimePicker>,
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
        <AdaptiveTimePicker
          responsive={{ base: "popover" }}
          defaultValue="09:00"
        >
          <Inspector tag="popover" />
        </AdaptiveTimePicker>
        <AdaptiveTimePicker
          responsive={{ base: "drawer-bottom" }}
          defaultValue="09:00"
        >
          <Inspector tag="drawer" />
        </AdaptiveTimePicker>
        <AdaptiveTimePicker
          responsive={{ base: "sheet-right" }}
          sheetSurface={sheetSurface}
          defaultValue="09:00"
        >
          <Inspector tag="sheet" />
        </AdaptiveTimePicker>
        <AdaptiveTimePicker
          responsive={{ base: "drawer-bottom" }}
          commitMode={{ drawer: "staged", sheet: "staged" }}
          defaultValue="09:00"
        >
          <Inspector tag="drawer-staged" />
        </AdaptiveTimePicker>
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
      <AdaptiveTimePicker
        responsive={{ base: "drawer-bottom" }}
        defaultValue="09:00"
        min="09:00"
        max="10:00"
        minuteStep={30}
        defaultOpen
      >
        <AdaptiveTimePickerTrigger>
          <AdaptiveTimePickerValue />
        </AdaptiveTimePickerTrigger>
        <AdaptiveTimePickerSlots />
        <AdaptiveTimePickerList />
        <AdaptiveTimePickerColumns>
          <AdaptiveTimePickerColumn type="hour" />
          <AdaptiveTimePickerColumn type="minute" />
        </AdaptiveTimePickerColumns>
      </AdaptiveTimePicker>,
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
      <AdaptiveTimePicker
        responsive={{ base: "popover" }}
        sheetSurface={sheetSurface}
        defaultValue="10:00"
        commitMode={{ drawer: "staged", sheet: "staged" }}
        modal={{ popover: false, drawer: true, sheet: true }}
        drawerProps={{ showSwipeHandle: true }}
        sheetProps={{ disablePointerDismissal: false }}
        getSelectionAnnouncement={(v) => (v ? `Selected ${v}` : "Cleared")}
      >
        <AdaptiveTimePickerInput />
        <AdaptiveTimePickerTrigger
          render={(props) => <span {...props} />}
          nativeButton={false}
        >
          <AdaptiveTimePickerValue placeholder="Choose time" />
        </AdaptiveTimePickerTrigger>
        <AdaptiveTimePickerPresets aria-label="SSR Presets">
          <AdaptiveTimePickerPreset value="10:00">
            10:00
          </AdaptiveTimePickerPreset>
          <AdaptiveTimePickerPreset resolveOnSelect={resolveOnSelectSpy}>
            Dynamic
          </AdaptiveTimePickerPreset>
        </AdaptiveTimePickerPresets>
        <AdaptiveTimePickerSlots>
          <AdaptiveTimePickerSlot value="10:00" />
        </AdaptiveTimePickerSlots>
        <AdaptiveTimePickerFooter visibility="always">
          <AdaptiveTimePickerNow />
          <AdaptiveTimePickerClear />
          <AdaptiveTimePickerReset />
          <AdaptiveTimePickerCancel />
          <AdaptiveTimePickerApply />
        </AdaptiveTimePickerFooter>
        <AdaptiveTimePickerContent>
          <AdaptiveTimePickerHeader>
            <AdaptiveTimePickerTitle>Time</AdaptiveTimePickerTitle>
            <AdaptiveTimePickerDescription>
              Pick time
            </AdaptiveTimePickerDescription>
            <AdaptiveTimePickerClose />
          </AdaptiveTimePickerHeader>
        </AdaptiveTimePickerContent>
      </AdaptiveTimePicker>,
    )

    expect(resolveOnSelectSpy).not.toHaveBeenCalled()
    expect(html).toContain('role="button"')
    expect(html).toContain('data-slot="time-picker-input"')
    expect(html).toContain('data-slot="time-picker-presets"')
    expect(html).toContain('data-slot="time-picker-now"')
    expect(html).toContain('aria-live="polite"')
  })

  it("renders AdaptiveTimePickerDemo in SSR with h4 headings and zero data-testid", () => {
    const html = renderToString(<AdaptiveTimePickerDemo />)

    expect(html).toContain("<h4")
    expect(html).toContain("3-Surface Staged Columns")
    expect(html).toContain("Immediate List (15-min)")
    expect(html).toContain("09:30 AM")
    expect(html).toContain("02:00 PM")
    expect(html).not.toContain("data-testid")
  })

  it("role-gates aria-required on AdaptiveTimePickerTrigger, forwards root ARIA attributes, and preserves aria-required on AdaptiveTimePickerInput without native required on visible input", () => {
    const html = renderToString(
      <AdaptiveTimePicker
        responsive={{ base: "popover" }}
        name="meeting"
        defaultValue="09:00"
        required
        aria-label="Responsive meeting"
        aria-labelledby="resp-heading"
        aria-describedby="resp-hint"
      >
        <AdaptiveTimePickerTrigger data-case="default-trigger">
          <AdaptiveTimePickerValue />
        </AdaptiveTimePickerTrigger>
        <AdaptiveTimePickerTrigger role="combobox" data-case="combobox-trigger">
          <AdaptiveTimePickerValue />
        </AdaptiveTimePickerTrigger>
        <AdaptiveTimePickerInput aria-label="Responsive meeting time" />
      </AdaptiveTimePicker>,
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

  it("enforces default 0 B Sheet with opt-in sheetSurface narrowing, runtime sheet->drawer fallback, and zero responsive-picker-shell manifest deps", () => {
    expect(systhemeTimePickerManifest.registryDependencies).not.toContain(
      "Jbmanllr/systheme/responsive-picker-shell",
    )
    expect(systhemeTimePickerManifest.registryDependencies).not.toContain(
      "Jbmanllr/systheme/sheet-surface",
    )
    expect(systhemeTimePickerManifest.registryDependencies).not.toContain(
      "sheet",
    )

    const _rejectsSheetWithoutSurface = (
      // @ts-expect-error "sheet" requires explicit sheetSurface opt-in
      <AdaptiveTimePicker responsive={{ base: "sheet" }} />
    )
    const _rejectsSheetPropsWithoutSurface = (
      // @ts-expect-error sheetProps requires explicit sheetSurface opt-in
      <AdaptiveTimePicker sheetProps={{ disablePointerDismissal: true }} />
    )
    expect(_rejectsSheetWithoutSurface).toBeDefined()
    expect(_rejectsSheetPropsWithoutSurface).toBeDefined()

    let fallbackSurface: string | undefined
    function Probe() {
      fallbackSurface = useTimePicker().state.surface
      return null
    }
    renderToString(
      <ResponsiveProvider defaultResponsive={{ base: "sheet" }}>
        <AdaptiveTimePicker>
          <Probe />
        </AdaptiveTimePicker>
      </ResponsiveProvider>,
    )
    expect(fallbackSurface).toBe("drawer")
  })
})
