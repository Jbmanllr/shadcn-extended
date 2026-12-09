import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { SysthemeTimePickerDemo } from "../../../../registry/shadcn/examples/pickers/time/systheme-time-picker-demo"
import systhemeTimePickerManifest from "../../../../registry/shadcn/ui/pickers/time/systheme-time-picker.manifest.json"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  SysthemeTimePicker,
  SysthemeTimePickerApply,
  SysthemeTimePickerCancel,
  SysthemeTimePickerClear,
  SysthemeTimePickerClose,
  SysthemeTimePickerColumn,
  SysthemeTimePickerColumns,
  SysthemeTimePickerContent,
  SysthemeTimePickerDescription,
  SysthemeTimePickerFooter,
  SysthemeTimePickerHeader,
  SysthemeTimePickerInput,
  SysthemeTimePickerList,
  SysthemeTimePickerNow,
  SysthemeTimePickerPreset,
  SysthemeTimePickerPresets,
  SysthemeTimePickerReset,
  SysthemeTimePickerSlot,
  SysthemeTimePickerSlots,
  SysthemeTimePickerTitle,
  SysthemeTimePickerTrigger,
  SysthemeTimePickerValue,
  useTimePicker,
} from "@/components/ui/systheme-time-picker"

describe("SysthemeTimePicker Node SSR & contract", () => {
  it("renders Trigger with default outline Button, Value, hidden 24h proxy, and zero data-slot clobber on Popover surface", () => {
    const html = renderToString(
      <SysthemeTimePicker
        responsive={{ base: "drawer", lg: "popover" }}
        defaultValue="14:30"
        name="meetingTime"
        locale="en-US"
        hourCycle={12}
      >
        <SysthemeTimePickerTrigger>
          <SysthemeTimePickerValue placeholder="Pick time" />
        </SysthemeTimePickerTrigger>
        <SysthemeTimePickerContent>
          <SysthemeTimePickerHeader>
            <SysthemeTimePickerTitle>Meeting time</SysthemeTimePickerTitle>
            <SysthemeTimePickerDescription>
              Select a wall time.
            </SysthemeTimePickerDescription>
          </SysthemeTimePickerHeader>
          <SysthemeTimePickerColumns />
        </SysthemeTimePickerContent>
      </SysthemeTimePicker>,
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
        <SysthemeTimePicker
          responsive={{ base: "popover" }}
          defaultValue="09:00"
        >
          <Inspector tag="popover" />
        </SysthemeTimePicker>
        <SysthemeTimePicker
          responsive={{ base: "drawer-bottom" }}
          defaultValue="09:00"
        >
          <Inspector tag="drawer" />
        </SysthemeTimePicker>
        <SysthemeTimePicker
          responsive={{ base: "sheet-right" }}
          sheetSurface={sheetSurface}
          defaultValue="09:00"
        >
          <Inspector tag="sheet" />
        </SysthemeTimePicker>
        <SysthemeTimePicker
          responsive={{ base: "drawer-bottom" }}
          commitMode={{ drawer: "staged", sheet: "staged" }}
          defaultValue="09:00"
        >
          <Inspector tag="drawer-staged" />
        </SysthemeTimePicker>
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
      <SysthemeTimePicker
        responsive={{ base: "drawer-bottom" }}
        defaultValue="09:00"
        min="09:00"
        max="10:00"
        minuteStep={30}
        defaultOpen
      >
        <SysthemeTimePickerTrigger>
          <SysthemeTimePickerValue />
        </SysthemeTimePickerTrigger>
        <SysthemeTimePickerSlots />
        <SysthemeTimePickerList />
        <SysthemeTimePickerColumns>
          <SysthemeTimePickerColumn type="hour" />
          <SysthemeTimePickerColumn type="minute" />
        </SysthemeTimePickerColumns>
      </SysthemeTimePicker>,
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
      <SysthemeTimePicker
        responsive={{ base: "popover" }}
        sheetSurface={sheetSurface}
        defaultValue="10:00"
        commitMode={{ drawer: "staged", sheet: "staged" }}
        modal={{ popover: false, drawer: true, sheet: true }}
        drawerProps={{ showSwipeHandle: true }}
        sheetProps={{ disablePointerDismissal: false }}
        getSelectionAnnouncement={(v) => (v ? `Selected ${v}` : "Cleared")}
      >
        <SysthemeTimePickerInput />
        <SysthemeTimePickerTrigger
          render={(props) => <span {...props} />}
          nativeButton={false}
        >
          <SysthemeTimePickerValue placeholder="Choose time" />
        </SysthemeTimePickerTrigger>
        <SysthemeTimePickerPresets aria-label="SSR Presets">
          <SysthemeTimePickerPreset value="10:00">
            10:00
          </SysthemeTimePickerPreset>
          <SysthemeTimePickerPreset resolveOnSelect={resolveOnSelectSpy}>
            Dynamic
          </SysthemeTimePickerPreset>
        </SysthemeTimePickerPresets>
        <SysthemeTimePickerSlots>
          <SysthemeTimePickerSlot value="10:00" />
        </SysthemeTimePickerSlots>
        <SysthemeTimePickerFooter visibility="always">
          <SysthemeTimePickerNow />
          <SysthemeTimePickerClear />
          <SysthemeTimePickerReset />
          <SysthemeTimePickerCancel />
          <SysthemeTimePickerApply />
        </SysthemeTimePickerFooter>
        <SysthemeTimePickerContent>
          <SysthemeTimePickerHeader>
            <SysthemeTimePickerTitle>Time</SysthemeTimePickerTitle>
            <SysthemeTimePickerDescription>
              Pick time
            </SysthemeTimePickerDescription>
            <SysthemeTimePickerClose />
          </SysthemeTimePickerHeader>
        </SysthemeTimePickerContent>
      </SysthemeTimePicker>,
    )

    expect(resolveOnSelectSpy).not.toHaveBeenCalled()
    expect(html).toContain('role="button"')
    expect(html).toContain('data-slot="time-picker-input"')
    expect(html).toContain('data-slot="time-picker-presets"')
    expect(html).toContain('data-slot="time-picker-now"')
    expect(html).toContain('aria-live="polite"')
  })

  it("renders SysthemeTimePickerDemo in SSR with h4 headings and zero data-testid", () => {
    const html = renderToString(<SysthemeTimePickerDemo />)

    expect(html).toContain("<h4")
    expect(html).toContain("3-Surface Staged Columns")
    expect(html).toContain("Immediate List (15-min)")
    expect(html).toContain("09:30 AM")
    expect(html).toContain("02:00 PM")
    expect(html).not.toContain("data-testid")
  })

  it("role-gates aria-required on SysthemeTimePickerTrigger, forwards root ARIA attributes, and preserves aria-required on SysthemeTimePickerInput without native required on visible input", () => {
    const html = renderToString(
      <SysthemeTimePicker
        responsive={{ base: "popover" }}
        name="meeting"
        defaultValue="09:00"
        required
        aria-label="Responsive meeting"
        aria-labelledby="resp-heading"
        aria-describedby="resp-hint"
      >
        <SysthemeTimePickerTrigger data-case="default-trigger">
          <SysthemeTimePickerValue />
        </SysthemeTimePickerTrigger>
        <SysthemeTimePickerTrigger role="combobox" data-case="combobox-trigger">
          <SysthemeTimePickerValue />
        </SysthemeTimePickerTrigger>
        <SysthemeTimePickerInput aria-label="Responsive meeting time" />
      </SysthemeTimePicker>,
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
      <SysthemeTimePicker responsive={{ base: "sheet" }} />
    )
    const _rejectsSheetPropsWithoutSurface = (
      // @ts-expect-error sheetProps requires explicit sheetSurface opt-in
      <SysthemeTimePicker sheetProps={{ disablePointerDismissal: true }} />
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
        <SysthemeTimePicker>
          <Probe />
        </SysthemeTimePicker>
      </ResponsiveProvider>,
    )
    expect(fallbackSurface).toBe("drawer")
  })
})
