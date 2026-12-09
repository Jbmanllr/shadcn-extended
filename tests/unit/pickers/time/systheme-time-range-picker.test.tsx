import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { SysthemeTimeRangePickerDemo } from "../../../../registry/shadcn/examples/pickers/time/systheme-time-range-picker-demo"
import systhemeTimeRangePickerManifest from "../../../../registry/shadcn/ui/pickers/time/systheme-time-range-picker.manifest.json"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  SysthemeTimeRangePicker,
  SysthemeTimeRangePickerApply,
  SysthemeTimeRangePickerCancel,
  SysthemeTimeRangePickerClear,
  SysthemeTimeRangePickerClose,
  SysthemeTimeRangePickerColumn,
  SysthemeTimeRangePickerColumns,
  SysthemeTimeRangePickerContent,
  SysthemeTimeRangePickerDescription,
  SysthemeTimeRangePickerDuration,
  SysthemeTimeRangePickerDurationPreset,
  SysthemeTimeRangePickerFooter,
  SysthemeTimeRangePickerHeader,
  SysthemeTimeRangePickerInput,
  SysthemeTimeRangePickerList,
  SysthemeTimeRangePickerNow,
  SysthemeTimeRangePickerPreset,
  SysthemeTimeRangePickerPresets,
  SysthemeTimeRangePickerReset,
  SysthemeTimeRangePickerSlot,
  SysthemeTimeRangePickerSlots,
  SysthemeTimeRangePickerTab,
  SysthemeTimeRangePickerTabPanel,
  SysthemeTimeRangePickerTabs,
  SysthemeTimeRangePickerTabsList,
  SysthemeTimeRangePickerTitle,
  SysthemeTimeRangePickerTrigger,
  SysthemeTimeRangePickerValue,
  useTimeRangePicker,
} from "@/components/ui/systheme-time-range-picker"

describe("SysthemeTimeRangePicker Node SSR & contract", () => {
  it("renders Trigger with outline Button, Value, Duration, dual 24h proxies, and zero data-slot clobber", () => {
    const html = renderToString(
      <SysthemeTimeRangePicker
        responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
        sheetSurface={sheetSurface}
        defaultValue={{ from: "09:00", to: "11:30" }}
        startName="shiftStart"
        endName="shiftEnd"
        locale="en-US"
        hourCycle={12}
      >
        <SysthemeTimeRangePickerTrigger>
          <SysthemeTimeRangePickerValue placeholder="Pick shift" />
          <SysthemeTimeRangePickerDuration />
        </SysthemeTimeRangePickerTrigger>
        <SysthemeTimeRangePickerContent>
          <SysthemeTimeRangePickerHeader>
            <SysthemeTimeRangePickerTitle>
              Shift window
            </SysthemeTimeRangePickerTitle>
            <SysthemeTimeRangePickerDescription>
              Pick start and end times.
            </SysthemeTimeRangePickerDescription>
          </SysthemeTimeRangePickerHeader>
          <SysthemeTimeRangePickerColumns />
        </SysthemeTimeRangePickerContent>
      </SysthemeTimeRangePicker>,
    )

    expect(html).toContain("09:00 AM")
    expect(html).toContain("11:30 AM")
    expect(html).toContain("2 h 30 min")
    expect(html).toContain('data-time-range-picker-part="trigger"')
    expect(html).not.toContain('data-slot="time-range-picker-trigger"')
    expect(html).toContain('data-slot="time-range-picker-value"')
    expect(html).toContain('data-slot="time-range-picker-duration"')
    expect(html).toContain('data-slot="time-range-picker-field-from"')
    expect(html).toContain('data-slot="time-range-picker-field-to"')
    expect(html).toContain('name="shiftStart"')
    expect(html).toContain('name="shiftEnd"')
    expect(html).toContain('value="09:00"')
    expect(html).toContain('value="11:30"')
    expect(html).not.toContain('aria-live="polite"')
  })

  it("defaults to STAGED_ADAPTED_COMMIT_DEFAULTS across Popover, Drawer, and Sheet and exposes useTimeRangePicker()", () => {
    const capturedBySurface: Record<
      string,
      ReturnType<typeof useTimeRangePicker>
    > = {}

    function Inspector({ tag }: { readonly tag: string }) {
      capturedBySurface[tag] = useTimeRangePicker()
      return <span>{capturedBySurface[tag].state.surface}</span>
    }

    renderToString(
      <>
        <SysthemeTimeRangePicker
          responsive={{ base: "popover" }}
          defaultValue={{ from: "09:00", to: "10:00" }}
        >
          <Inspector tag="popover" />
        </SysthemeTimeRangePicker>
        <SysthemeTimeRangePicker
          responsive={{ base: "drawer-bottom" }}
          defaultValue={{ from: "09:00", to: "10:00" }}
        >
          <Inspector tag="drawer" />
        </SysthemeTimeRangePicker>
        <SysthemeTimeRangePicker
          responsive={{ base: "sheet-right" }}
          sheetSurface={sheetSurface}
          defaultValue={{ from: "09:00", to: "10:00" }}
        >
          <Inspector tag="sheet" />
        </SysthemeTimeRangePicker>
        <SysthemeTimeRangePicker
          responsive={{ base: "drawer-bottom" }}
          commitMode="immediate"
          defaultValue={{ from: "09:00", to: "10:00" }}
        >
          <Inspector tag="drawer-immediate" />
        </SysthemeTimeRangePicker>
      </>,
    )

    expect(capturedBySurface["popover"]?.state.surface).toBe("popover")
    expect(capturedBySurface["popover"]?.state.mode).toBe("immediate")
    expect(capturedBySurface["drawer"]?.state.surface).toBe("drawer")
    expect(capturedBySurface["drawer"]?.state.edge).toBe("bottom")
    expect(capturedBySurface["drawer"]?.state.mode).toBe("staged")
    expect(capturedBySurface["sheet"]?.state.surface).toBe("sheet")
    expect(capturedBySurface["sheet"]?.state.edge).toBe("right")
    expect(capturedBySurface["sheet"]?.state.mode).toBe("staged")
    expect(capturedBySurface["drawer-immediate"]?.state.mode).toBe("immediate")
  })

  it("injects ResponsivePickerScrollBody for adapted Slots and List while preserving Columns own scrollers with swipe-ignore=y", () => {
    const html = renderToString(
      <SysthemeTimeRangePicker
        responsive={{ base: "drawer-bottom" }}
        defaultValue={{ from: "09:00", to: "10:00" }}
        min="09:00"
        max="10:30"
        minuteStep={30}
        defaultOpen
      >
        <SysthemeTimeRangePickerTrigger bound="from">
          <SysthemeTimeRangePickerValue bound="from" />
        </SysthemeTimeRangePickerTrigger>
        <SysthemeTimeRangePickerTrigger bound="to">
          <SysthemeTimeRangePickerValue bound="to" />
        </SysthemeTimeRangePickerTrigger>
        <SysthemeTimeRangePickerSlots />
        <SysthemeTimeRangePickerList />
        <SysthemeTimeRangePickerColumns>
          <SysthemeTimeRangePickerColumn type="hour" />
          <SysthemeTimeRangePickerColumn type="minute" />
        </SysthemeTimeRangePickerColumns>
      </SysthemeTimeRangePicker>,
    )

    const scrollBodyMatches =
      html.match(/data-slot="responsive-picker-scroll-body"/g) ?? []
    expect(scrollBodyMatches).toHaveLength(2)
    expect(html).toContain('data-slot="time-range-picker-columns"')
    expect(html).toContain('data-base-ui-swipe-ignore="y"')
    expect(html).toContain('data-slot="time-range-picker-slots"')
    expect(html).toContain('data-slot="time-range-picker-list"')
  })

  it("exposes all 28 composable parts without Panel, renders overnight +1d badge, and never invokes Preset resolveOnSelect during SSR", () => {
    const resolveOnSelectSpy = vi.fn(() => ({ from: "12:00", to: "13:00" }))

    const html = renderToString(
      <SysthemeTimeRangePicker
        responsive={{ base: "popover" }}
        sheetSurface={sheetSurface}
        defaultValue={{ from: "22:00", to: "02:00" }}
        allowOvernight
        durationPolicy="preserve"
        modal={{ popover: false, drawer: true, sheet: true }}
        drawerProps={{ showSwipeHandle: true }}
        sheetProps={{ disablePointerDismissal: false }}
        triggerId="overnight-from"
      >
        <SysthemeTimeRangePickerInput bound="from" />
        <SysthemeTimeRangePickerInput bound="to" />
        <SysthemeTimeRangePickerTrigger
          id="overnight-from"
          bound="from"
          render={(props) => <span {...props} />}
          nativeButton={false}
        >
          <SysthemeTimeRangePickerValue placeholder="Choose range" />
        </SysthemeTimeRangePickerTrigger>
        <SysthemeTimeRangePickerPresets aria-label="SSR Range Presets">
          <SysthemeTimeRangePickerPreset value={{ from: "22:00", to: "02:00" }}>
            Night shift
          </SysthemeTimeRangePickerPreset>
          <SysthemeTimeRangePickerPreset resolveOnSelect={resolveOnSelectSpy}>
            Dynamic shift
          </SysthemeTimeRangePickerPreset>
          <SysthemeTimeRangePickerDurationPreset durationSeconds={3600}>
            1h
          </SysthemeTimeRangePickerDurationPreset>
        </SysthemeTimeRangePickerPresets>
        <SysthemeTimeRangePickerTabs>
          <SysthemeTimeRangePickerTabsList>
            <SysthemeTimeRangePickerTab bound="from" />
            <SysthemeTimeRangePickerTab bound="to" />
          </SysthemeTimeRangePickerTabsList>
          <SysthemeTimeRangePickerTabPanel bound="from">
            <SysthemeTimeRangePickerSlots>
              <SysthemeTimeRangePickerSlot value="22:00" />
            </SysthemeTimeRangePickerSlots>
          </SysthemeTimeRangePickerTabPanel>
          <SysthemeTimeRangePickerTabPanel bound="to">
            <SysthemeTimeRangePickerList />
          </SysthemeTimeRangePickerTabPanel>
        </SysthemeTimeRangePickerTabs>
        <SysthemeTimeRangePickerFooter visibility="always">
          <SysthemeTimeRangePickerNow />
          <SysthemeTimeRangePickerClear />
          <SysthemeTimeRangePickerReset />
          <SysthemeTimeRangePickerCancel />
          <SysthemeTimeRangePickerApply />
        </SysthemeTimeRangePickerFooter>
        <SysthemeTimeRangePickerContent>
          <SysthemeTimeRangePickerHeader>
            <SysthemeTimeRangePickerTitle>Shift</SysthemeTimeRangePickerTitle>
            <SysthemeTimeRangePickerDescription>
              Overnight shift
            </SysthemeTimeRangePickerDescription>
            <SysthemeTimeRangePickerClose />
          </SysthemeTimeRangePickerHeader>
        </SysthemeTimeRangePickerContent>
      </SysthemeTimeRangePicker>,
    )

    expect(resolveOnSelectSpy).not.toHaveBeenCalled()
    expect(html).toContain('role="button"')
    expect(html).toContain("+1d")
    expect(html).toContain('data-next-day=""')
    expect(html).toContain('data-slot="time-range-picker-tabs"')
    expect(html).toContain('data-slot="time-range-picker-duration-preset"')
    expect(html).toContain('aria-live="polite"')
  })

  it("renders SysthemeTimeRangePickerDemo in SSR with h4 headings, overnight +1d badge, and zero data-testid", () => {
    const html = renderToString(<SysthemeTimeRangePickerDemo />)

    expect(html).toContain("<h4")
    expect(html).toContain("3-Surface Tabbed List with Duration Hints")
    expect(html).toContain("Overnight Shift (+1d)")
    expect(html).toContain("09:00")
    expect(html).toContain("10:30")
    expect(html).toContain("22:00")
    expect(html).toContain("02:00")
    expect(html).toContain("+1d")
    expect(html).not.toContain("data-testid")
  })

  it("exposes data-required, role-gated aria-required, root ARIA forwarding, and distinct Start/End inline trigger names on SysthemeTimeRangePicker", () => {
    const html = renderToString(
      <SysthemeTimeRangePicker
        defaultValue={{ from: "09:00", to: "10:30" }}
        required
        aria-label="Shift window"
        aria-labelledby="shift-label"
      >
        <SysthemeTimeRangePickerTrigger>
          <SysthemeTimeRangePickerValue />
        </SysthemeTimeRangePickerTrigger>
        <SysthemeTimeRangePickerTrigger
          bound="to"
          role="combobox"
          aria-label="Custom end trigger"
        >
          <SysthemeTimeRangePickerValue bound="to" />
        </SysthemeTimeRangePickerTrigger>
        <SysthemeTimeRangePickerInput bound="from" />
        <SysthemeTimeRangePickerInput bound="to" />
        <SysthemeTimeRangePickerContent>
          <SysthemeTimeRangePickerSlots />
        </SysthemeTimeRangePickerContent>
      </SysthemeTimeRangePicker>,
    )

    const defaultTrigger = html.match(
      /<button[^>]*data-time-range-picker-part="trigger"(?![^>]*role="combobox")[^>]*>/,
    )?.[0]
    expect(defaultTrigger).toBeDefined()
    expect(defaultTrigger).toContain('data-required=""')
    expect(defaultTrigger).not.toContain("aria-required=")
    expect(defaultTrigger).toContain('aria-label="Shift window"')
    expect(defaultTrigger).toContain('aria-labelledby="shift-label"')

    const comboboxTrigger = html.match(/<button[^>]*role="combobox"[^>]*>/)?.[0]
    expect(comboboxTrigger).toBeDefined()
    expect(comboboxTrigger).toContain('data-required=""')
    expect(comboboxTrigger).toContain('aria-required="true"')
    expect(comboboxTrigger).toContain('aria-label="Custom end trigger"')

    const fromClockTrigger = html.match(
      /<button[^>]*data-slot="time-range-picker-input-trigger"[^>]*data-bound="from"[^>]*>/,
    )?.[0]
    const toClockTrigger = html.match(
      /<button[^>]*data-slot="time-range-picker-input-trigger"[^>]*data-bound="to"[^>]*>/,
    )?.[0]
    expect(fromClockTrigger).toContain('aria-label="Open time picker (Start)"')
    expect(toClockTrigger).toContain('aria-label="Open time picker (End)"')
  })

  it("enforces default 0 B Sheet with opt-in sheetSurface narrowing, runtime sheet->drawer fallback, and zero responsive-picker-shell manifest deps", () => {
    expect(systhemeTimeRangePickerManifest.registryDependencies).not.toContain(
      "Jbmanllr/systheme/responsive-picker-shell",
    )
    expect(systhemeTimeRangePickerManifest.registryDependencies).not.toContain(
      "Jbmanllr/systheme/sheet-surface",
    )
    expect(systhemeTimeRangePickerManifest.registryDependencies).not.toContain(
      "sheet",
    )

    const _rejectsSheetWithoutSurface = (
      // @ts-expect-error "sheet" requires explicit sheetSurface opt-in
      <SysthemeTimeRangePicker responsive={{ base: "sheet" }} />
    )
    const _rejectsSheetPropsWithoutSurface = (
      // @ts-expect-error sheetProps requires explicit sheetSurface opt-in
      <SysthemeTimeRangePicker sheetProps={{ disablePointerDismissal: true }} />
    )
    expect(_rejectsSheetWithoutSurface).toBeDefined()
    expect(_rejectsSheetPropsWithoutSurface).toBeDefined()

    let fallbackSurface: string | undefined
    function Probe() {
      fallbackSurface = useTimeRangePicker().state.surface
      return null
    }
    renderToString(
      <ResponsiveProvider defaultResponsive={{ base: "sheet" }}>
        <SysthemeTimeRangePicker>
          <Probe />
        </SysthemeTimeRangePicker>
      </ResponsiveProvider>,
    )
    expect(fallbackSurface).toBe("drawer")
  })
})
