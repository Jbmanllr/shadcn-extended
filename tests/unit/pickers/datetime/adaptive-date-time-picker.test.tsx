import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import responsiveDateTimePickerManifest from "../../../../registry/shadcn/ui/pickers/datetime/adaptive-date-time-picker.manifest.json"
import { AdaptiveDateTimePickerDemo } from "../../../../registry/shadcn/examples/pickers/datetime/adaptive-date-time-picker-demo"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  AdaptiveDateTimePicker,
  type AdaptiveDateTimePickerProps,
  AdaptiveDateTimePickerApply,
  AdaptiveDateTimePickerCalendar,
  AdaptiveDateTimePickerCancel,
  AdaptiveDateTimePickerClear,
  AdaptiveDateTimePickerClose,
  AdaptiveDateTimePickerContent,
  AdaptiveDateTimePickerDescription,
  AdaptiveDateTimePickerFooter,
  AdaptiveDateTimePickerHeader,
  AdaptiveDateTimePickerNow,
  AdaptiveDateTimePickerPreset,
  AdaptiveDateTimePickerPresets,
  AdaptiveDateTimePickerReset,
  AdaptiveDateTimePickerTab,
  AdaptiveDateTimePickerTabPanel,
  AdaptiveDateTimePickerTabs,
  AdaptiveDateTimePickerTabsList,
  AdaptiveDateTimePickerTimeColumn,
  AdaptiveDateTimePickerTimeColumns,
  AdaptiveDateTimePickerTimeInput,
  AdaptiveDateTimePickerTimeList,
  AdaptiveDateTimePickerTimeSlot,
  AdaptiveDateTimePickerTimeSlots,
  AdaptiveDateTimePickerTitle,
  AdaptiveDateTimePickerTrigger,
  AdaptiveDateTimePickerValue,
  useDateTimePicker,
} from "@/components/ui/adaptive-date-time-picker"
import { resolveWallDateTime } from "@systheme/time/dst"

const SAMPLE_UTC = new Date(Date.UTC(2026, 6, 15, 13, 30, 0)) // 2026-07-15 09:30 EDT in America/New_York

describe("AdaptiveDateTimePicker Node SSR & contract", () => {
  it("renders deterministic SSR with explicit timeZone, default outline trigger, iso-utc proxy, and zero data-slot clobber", () => {
    const html = renderToString(
      <AdaptiveDateTimePicker
        responsive={{ base: "drawer", lg: "popover" }}
        defaultValue={SAMPLE_UTC}
        timeZone="America/New_York"
        locale="en-US"
        hourCycle={12}
        name="scheduledAt"
      >
        <AdaptiveDateTimePickerTrigger>
          <AdaptiveDateTimePickerValue placeholder="Pick date & time" />
        </AdaptiveDateTimePickerTrigger>
        <AdaptiveDateTimePickerContent>
          <AdaptiveDateTimePickerHeader>
            <AdaptiveDateTimePickerTitle>
              Schedule event
            </AdaptiveDateTimePickerTitle>
            <AdaptiveDateTimePickerDescription>
              Pick date and time.
            </AdaptiveDateTimePickerDescription>
          </AdaptiveDateTimePickerHeader>
          <AdaptiveDateTimePickerTabs>
            <AdaptiveDateTimePickerTabsList>
              <AdaptiveDateTimePickerTab value="date" />
              <AdaptiveDateTimePickerTab value="time" />
            </AdaptiveDateTimePickerTabsList>
            <AdaptiveDateTimePickerTabPanel value="date">
              <AdaptiveDateTimePickerCalendar />
            </AdaptiveDateTimePickerTabPanel>
            <AdaptiveDateTimePickerTabPanel value="time">
              <AdaptiveDateTimePickerTimeColumns />
            </AdaptiveDateTimePickerTabPanel>
          </AdaptiveDateTimePickerTabs>
          <AdaptiveDateTimePickerFooter />
        </AdaptiveDateTimePickerContent>
      </AdaptiveDateTimePicker>,
    )

    expect(html).toContain("Jul 15, 2026")
    expect(html).toContain("9:30")
    expect(html).toContain('data-date-time-picker-part="trigger"')
    expect(html).not.toContain('data-slot="date-time-picker-trigger"')
    expect(html).toContain('data-slot="date-time-picker-value"')
    expect(html).toContain('data-slot="date-time-picker-field"')
    expect(html).toContain('name="scheduledAt"')
    expect(html).toContain('value="2026-07-15T13:30:00.000Z"')
    expect(html).not.toContain('aria-live="polite"')
  })

  it("defaults to STAGED_ADAPTED_COMMIT_DEFAULTS across Popover, Drawer, and Sheet via useDateTimePicker()", () => {
    const captured: Record<string, ReturnType<typeof useDateTimePicker>> = {}

    function Inspector({ tag }: { readonly tag: string }) {
      captured[tag] = useDateTimePicker()
      return <span>{captured[tag].state.surface}</span>
    }

    renderToString(
      <>
        <AdaptiveDateTimePicker
          responsive={{ base: "popover" }}
          defaultValue={SAMPLE_UTC}
          timeZone="America/New_York"
        >
          <Inspector tag="popover" />
        </AdaptiveDateTimePicker>
        <AdaptiveDateTimePicker
          responsive={{ base: "drawer-bottom" }}
          defaultValue={SAMPLE_UTC}
          timeZone="America/New_York"
        >
          <Inspector tag="drawer" />
        </AdaptiveDateTimePicker>
        <AdaptiveDateTimePicker
          responsive={{ base: "sheet-right" }}
          sheetSurface={sheetSurface}
          defaultValue={SAMPLE_UTC}
          timeZone="America/New_York"
        >
          <Inspector tag="sheet" />
        </AdaptiveDateTimePicker>
      </>,
    )

    expect(captured["popover"]?.state.surface).toBe("popover")
    expect(captured["popover"]?.state.mode).toBe("immediate")
    expect(captured["drawer"]?.state.surface).toBe("drawer")
    expect(captured["drawer"]?.state.edge).toBe("bottom")
    expect(captured["drawer"]?.state.mode).toBe("staged")
    expect(captured["sheet"]?.state.surface).toBe("sheet")
    expect(captured["sheet"]?.state.edge).toBe("right")
    expect(captured["sheet"]?.state.mode).toBe("staged")
  })

  it("resolves AdaptiveDateTimePickerTabs layout synchronously in render (side-by-side on Popover without TabsList, tabs on Drawer/Sheet with hidden={false} Date panel)", () => {
    const popoverHtml = renderToString(
      <AdaptiveDateTimePicker
        responsive={{ base: "popover" }}
        defaultValue={SAMPLE_UTC}
        timeZone="America/New_York"
      >
        <AdaptiveDateTimePickerTabs>
          <AdaptiveDateTimePickerTabsList>
            <AdaptiveDateTimePickerTab value="date" />
            <AdaptiveDateTimePickerTab value="time" />
          </AdaptiveDateTimePickerTabsList>
          <AdaptiveDateTimePickerTabPanel value="date">
            <AdaptiveDateTimePickerCalendar />
          </AdaptiveDateTimePickerTabPanel>
          <AdaptiveDateTimePickerTabPanel value="time">
            <AdaptiveDateTimePickerTimeColumns />
          </AdaptiveDateTimePickerTabPanel>
        </AdaptiveDateTimePickerTabs>
      </AdaptiveDateTimePicker>,
    )

    expect(popoverHtml).toContain('data-slot="date-time-picker-tabs"')
    expect(popoverHtml).toContain('data-layout="side-by-side"')
    expect(popoverHtml).not.toContain('role="tablist"')
    expect(popoverHtml).not.toContain('role="tabpanel"')

    const drawerHtml = renderToString(
      <AdaptiveDateTimePicker
        responsive={{ base: "drawer-bottom" }}
        defaultActiveTab="time"
        defaultValue={SAMPLE_UTC}
        timeZone="America/New_York"
      >
        <AdaptiveDateTimePickerTabs>
          <AdaptiveDateTimePickerTabsList>
            <AdaptiveDateTimePickerTab value="date" />
            <AdaptiveDateTimePickerTab value="time" />
          </AdaptiveDateTimePickerTabsList>
          <AdaptiveDateTimePickerTabPanel value="date">
            <AdaptiveDateTimePickerCalendar />
          </AdaptiveDateTimePickerTabPanel>
          <AdaptiveDateTimePickerTabPanel value="time">
            <AdaptiveDateTimePickerTimeColumns />
          </AdaptiveDateTimePickerTabPanel>
        </AdaptiveDateTimePickerTabs>
      </AdaptiveDateTimePicker>,
    )

    expect(drawerHtml).toContain('data-slot="date-time-picker-tabs"')
    expect(drawerHtml).toContain('data-layout="tabs"')
    expect(drawerHtml).toContain('role="tablist"')
    expect(drawerHtml).toContain('role="tabpanel"')
    // Date panel stays in-flow (`hidden={false}`) with `data-hidden=""` when Time tab is active
    expect(drawerHtml).toMatch(
      /data-tab-value="date"[^>]*data-hidden=""|data-hidden=""[^>]*data-tab-value="date"/,
    )
    expect(drawerHtml).not.toMatch(/data-tab-value="date"[^>]*\bhidden=""/)
  })

  it("exports all AdaptiveDateTimePicker counterparts without Panel, supports render/nativeButton parity, and never invokes resolveOnSelect during SSR", () => {
    const resolveOnSelectSpy = vi.fn(() => SAMPLE_UTC)
    const resolved = resolveWallDateTime(
      { year: 2026, month: 7, day: 15, hour: 9, minute: 30, second: 0 },
      { timeZone: "America/New_York" },
    )
    expect(resolved.epochMs).toBe(SAMPLE_UTC.getTime())

    const html = renderToString(
      <AdaptiveDateTimePicker
        responsive={{ base: "popover" }}
        sheetSurface={sheetSurface}
        defaultValue={SAMPLE_UTC}
        timeZone="America/New_York"
        modal={{ popover: false, drawer: true, sheet: true }}
        drawerProps={{ showSwipeHandle: true }}
        sheetProps={{ disablePointerDismissal: false }}
        getSelectionAnnouncement={(d) => (d ? d.toISOString() : "Cleared")}
      >
        <AdaptiveDateTimePickerTrigger
          render={(props) => <span {...props} />}
          nativeButton={false}
        >
          <AdaptiveDateTimePickerValue placeholder="Choose" />
        </AdaptiveDateTimePickerTrigger>
        <AdaptiveDateTimePickerPresets aria-label="SSR DateTime Presets">
          <AdaptiveDateTimePickerPreset value={SAMPLE_UTC}>
            Static
          </AdaptiveDateTimePickerPreset>
          <AdaptiveDateTimePickerPreset resolveOnSelect={resolveOnSelectSpy}>
            Relative
          </AdaptiveDateTimePickerPreset>
        </AdaptiveDateTimePickerPresets>
        <AdaptiveDateTimePickerTimeColumns>
          <AdaptiveDateTimePickerTimeColumn type="hour" />
          <AdaptiveDateTimePickerTimeColumn type="minute" />
        </AdaptiveDateTimePickerTimeColumns>
        <AdaptiveDateTimePickerTimeSlots>
          <AdaptiveDateTimePickerTimeSlot value="09:30" />
        </AdaptiveDateTimePickerTimeSlots>
        <AdaptiveDateTimePickerTimeList />
        <AdaptiveDateTimePickerFooter visibility="always">
          <AdaptiveDateTimePickerNow />
          <AdaptiveDateTimePickerClear />
          <AdaptiveDateTimePickerReset />
          <AdaptiveDateTimePickerCancel />
          <AdaptiveDateTimePickerApply />
        </AdaptiveDateTimePickerFooter>
        <AdaptiveDateTimePickerContent>
          <AdaptiveDateTimePickerHeader>
            <AdaptiveDateTimePickerTitle>Title</AdaptiveDateTimePickerTitle>
            <AdaptiveDateTimePickerDescription>
              Desc
            </AdaptiveDateTimePickerDescription>
            <AdaptiveDateTimePickerClose />
          </AdaptiveDateTimePickerHeader>
          <AdaptiveDateTimePickerTimeInput />
        </AdaptiveDateTimePickerContent>
      </AdaptiveDateTimePicker>,
    )

    expect(resolveOnSelectSpy).not.toHaveBeenCalled()
    expect(html).toContain('role="button"')
    expect(html).toContain('data-slot="date-time-picker-presets"')
    expect(html).toContain('data-slot="date-time-picker-now"')
    expect(html).toContain('aria-live="polite"')
  })

  it("renders AdaptiveDateTimePickerDemo deterministically in SSR with h4 headings, America/New_York DST value, and zero data-testid", () => {
    const html = renderToString(<AdaptiveDateTimePickerDemo />)

    expect(html).toContain("<h4")
    expect(html).toContain("3-Surface Tabs &amp; America/New_York DST")
    expect(html).toContain("Bounded Scheduling Window (min/max)")
    expect(html).toContain("Nov 1, 2026")
    expect(html).toContain("Jul 15, 2026")
    expect(html).toContain("2026-11-01T05:30:00.000Z")
    expect(html).toContain("2026-07-15T14:00:00.000Z")
    expect(html).not.toContain("data-testid")
  })

  it("forwards ...props on side-by-side TabPanel and lets consumer className override Header py-2.5 on adapted surfaces (S5, S7a)", () => {
    const sideBySideHtml = renderToString(
      <AdaptiveDateTimePicker
        responsive={{ base: "popover" }}
        defaultValue={SAMPLE_UTC}
        timeZone="America/New_York"
        open
      >
        <AdaptiveDateTimePickerTabs layout="side-by-side">
          <AdaptiveDateTimePickerTabPanel
            value="date"
            id="custom-date-panel"
            aria-label="Custom date pane"
            data-custom-panel="date"
          >
            <AdaptiveDateTimePickerCalendar />
          </AdaptiveDateTimePickerTabPanel>
          <AdaptiveDateTimePickerTabPanel
            value="time"
            id="custom-time-panel"
            aria-label="Custom time pane"
            data-custom-panel="time"
          >
            <AdaptiveDateTimePickerTimeColumns />
          </AdaptiveDateTimePickerTabPanel>
        </AdaptiveDateTimePickerTabs>
      </AdaptiveDateTimePicker>,
    )

    expect(sideBySideHtml).toContain('id="custom-date-panel"')
    expect(sideBySideHtml).toContain('aria-label="Custom date pane"')
    expect(sideBySideHtml).toContain('data-custom-panel="date"')
    expect(sideBySideHtml).toContain('id="custom-time-panel"')
    expect(sideBySideHtml).toContain('aria-label="Custom time pane"')
    expect(sideBySideHtml).toContain('data-custom-panel="time"')

    const drawerHeaderHtml = renderToString(
      <AdaptiveDateTimePicker
        responsive={{ base: "drawer" }}
        defaultValue={SAMPLE_UTC}
        timeZone="America/New_York"
        open
      >
        <AdaptiveDateTimePickerHeader className="py-6">
          <AdaptiveDateTimePickerTitle>Title</AdaptiveDateTimePickerTitle>
        </AdaptiveDateTimePickerHeader>
      </AdaptiveDateTimePicker>,
    )

    expect(drawerHeaderHtml).toContain("py-6")
    expect(drawerHeaderHtml).not.toContain("data-[surface=drawer]:py-2.5")
    expect(drawerHeaderHtml).not.toContain("data-[surface=sheet]:py-2.5")
    expect(drawerHeaderHtml).not.toMatch(/(?<![:\w-])py-2\.5(?![:\w-])/)
  })

  it("honors element-form and function-form custom render on side-by-side TabPanel, omits leaked onDaySelect, and declares @base-ui/react on manifest", () => {
    const _omitsOnDaySelect: AdaptiveDateTimePickerProps = {
      // @ts-expect-error internal onDaySelect must be omitted from public AdaptiveDateTimePickerProps
      onDaySelect: () => {},
    }
    expect(_omitsOnDaySelect).toBeDefined()
    expect(responsiveDateTimePickerManifest.dependencies).toContain(
      "@base-ui/react",
    )

    const html = renderToString(
      <AdaptiveDateTimePicker
        responsive={{ base: "popover" }}
        defaultValue={SAMPLE_UTC}
        timeZone="America/New_York"
        open
      >
        <AdaptiveDateTimePickerTabs layout="side-by-side">
          <AdaptiveDateTimePickerTabPanel
            value="date"
            render={<section data-el-render="date-pane" />}
          >
            <AdaptiveDateTimePickerCalendar />
          </AdaptiveDateTimePickerTabPanel>
          <AdaptiveDateTimePickerTabPanel
            value="time"
            render={(props) => (
              <article data-fn-render="time-pane" {...props} />
            )}
          >
            <AdaptiveDateTimePickerTimeColumns />
          </AdaptiveDateTimePickerTabPanel>
        </AdaptiveDateTimePickerTabs>
      </AdaptiveDateTimePicker>,
    )

    expect(html).toContain("<section")
    expect(html).toContain('data-el-render="date-pane"')
    expect(html).toContain('data-tab-value="date"')
    expect(html).toContain("<article")
    expect(html).toContain('data-fn-render="time-pane"')
    expect(html).toContain('data-tab-value="time"')
  })

  it("enforces default 0 B Sheet with opt-in sheetSurface narrowing, runtime sheet->drawer fallback, and zero responsive-picker-shell manifest deps", () => {
    expect(responsiveDateTimePickerManifest.registryDependencies).not.toContain(
      "Jbmanllr/systheme/responsive-picker-shell",
    )
    expect(responsiveDateTimePickerManifest.registryDependencies).not.toContain(
      "Jbmanllr/systheme/sheet-surface",
    )
    expect(responsiveDateTimePickerManifest.registryDependencies).not.toContain(
      "sheet",
    )

    const _rejectsSheetWithoutSurface = (
      // @ts-expect-error "sheet" requires explicit sheetSurface opt-in
      <AdaptiveDateTimePicker responsive={{ base: "sheet" }} />
    )
    const _rejectsSheetPropsWithoutSurface = (
      // @ts-expect-error sheetProps requires explicit sheetSurface opt-in
      <AdaptiveDateTimePicker sheetProps={{ disablePointerDismissal: true }} />
    )
    expect(_rejectsSheetWithoutSurface).toBeDefined()
    expect(_rejectsSheetPropsWithoutSurface).toBeDefined()

    let fallbackSurface: string | undefined
    function Probe() {
      fallbackSurface = useDateTimePicker().state.surface
      return null
    }
    renderToString(
      <ResponsiveProvider defaultResponsive={{ base: "sheet" }}>
        <AdaptiveDateTimePicker>
          <Probe />
        </AdaptiveDateTimePicker>
      </ResponsiveProvider>,
    )
    expect(fallbackSurface).toBe("drawer")
  })
})
