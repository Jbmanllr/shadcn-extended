import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import responsiveDateTimePickerManifest from "../../../../registry/base/ui/pickers/datetime/responsive-date-time-picker.manifest.json"
import { ResponsiveDateTimePickerDemo } from "../../../../registry/base/examples/pickers/datetime/responsive-date-time-picker-demo"
import {
  ResponsiveDateTimePicker,
  type ResponsiveDateTimePickerProps,
  ResponsiveDateTimePickerApply,
  ResponsiveDateTimePickerCalendar,
  ResponsiveDateTimePickerCancel,
  ResponsiveDateTimePickerClear,
  ResponsiveDateTimePickerClose,
  ResponsiveDateTimePickerContent,
  ResponsiveDateTimePickerDescription,
  ResponsiveDateTimePickerFooter,
  ResponsiveDateTimePickerHeader,
  ResponsiveDateTimePickerNow,
  ResponsiveDateTimePickerPreset,
  ResponsiveDateTimePickerPresets,
  ResponsiveDateTimePickerReset,
  ResponsiveDateTimePickerTab,
  ResponsiveDateTimePickerTabPanel,
  ResponsiveDateTimePickerTabs,
  ResponsiveDateTimePickerTabsList,
  ResponsiveDateTimePickerTimeColumn,
  ResponsiveDateTimePickerTimeColumns,
  ResponsiveDateTimePickerTimeInput,
  ResponsiveDateTimePickerTimeList,
  ResponsiveDateTimePickerTimeSlot,
  ResponsiveDateTimePickerTimeSlots,
  ResponsiveDateTimePickerTitle,
  ResponsiveDateTimePickerTrigger,
  ResponsiveDateTimePickerValue,
  useDateTimePicker,
} from "@/components/ui/responsive-date-time-picker"
import { resolveWallDateTime } from "@shadcn-extended/time/dst"

const SAMPLE_UTC = new Date(Date.UTC(2026, 6, 15, 13, 30, 0)) // 2026-07-15 09:30 EDT in America/New_York

describe("ResponsiveDateTimePicker Node SSR & contract", () => {
  it("renders deterministic SSR with explicit timeZone, default outline trigger, iso-utc proxy, and zero data-slot clobber", () => {
    const html = renderToString(
      <ResponsiveDateTimePicker
        responsive={{ base: "drawer", lg: "popover" }}
        defaultValue={SAMPLE_UTC}
        timeZone="America/New_York"
        locale="en-US"
        hourCycle={12}
        name="scheduledAt"
      >
        <ResponsiveDateTimePickerTrigger>
          <ResponsiveDateTimePickerValue placeholder="Pick date & time" />
        </ResponsiveDateTimePickerTrigger>
        <ResponsiveDateTimePickerContent>
          <ResponsiveDateTimePickerHeader>
            <ResponsiveDateTimePickerTitle>
              Schedule event
            </ResponsiveDateTimePickerTitle>
            <ResponsiveDateTimePickerDescription>
              Pick date and time.
            </ResponsiveDateTimePickerDescription>
          </ResponsiveDateTimePickerHeader>
          <ResponsiveDateTimePickerTabs>
            <ResponsiveDateTimePickerTabsList>
              <ResponsiveDateTimePickerTab value="date" />
              <ResponsiveDateTimePickerTab value="time" />
            </ResponsiveDateTimePickerTabsList>
            <ResponsiveDateTimePickerTabPanel value="date">
              <ResponsiveDateTimePickerCalendar />
            </ResponsiveDateTimePickerTabPanel>
            <ResponsiveDateTimePickerTabPanel value="time">
              <ResponsiveDateTimePickerTimeColumns />
            </ResponsiveDateTimePickerTabPanel>
          </ResponsiveDateTimePickerTabs>
          <ResponsiveDateTimePickerFooter />
        </ResponsiveDateTimePickerContent>
      </ResponsiveDateTimePicker>,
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
        <ResponsiveDateTimePicker
          responsive={{ base: "popover" }}
          defaultValue={SAMPLE_UTC}
          timeZone="America/New_York"
        >
          <Inspector tag="popover" />
        </ResponsiveDateTimePicker>
        <ResponsiveDateTimePicker
          responsive={{ base: { surface: "drawer", edge: "bottom" } }}
          defaultValue={SAMPLE_UTC}
          timeZone="America/New_York"
        >
          <Inspector tag="drawer" />
        </ResponsiveDateTimePicker>
        <ResponsiveDateTimePicker
          responsive={{ base: { surface: "sheet", edge: "right" } }}
          defaultValue={SAMPLE_UTC}
          timeZone="America/New_York"
        >
          <Inspector tag="sheet" />
        </ResponsiveDateTimePicker>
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

  it("resolves ResponsiveDateTimePickerTabs layout synchronously in render (side-by-side on Popover without TabsList, tabs on Drawer/Sheet with hidden={false} Date panel)", () => {
    const popoverHtml = renderToString(
      <ResponsiveDateTimePicker
        responsive={{ base: "popover" }}
        defaultValue={SAMPLE_UTC}
        timeZone="America/New_York"
      >
        <ResponsiveDateTimePickerTabs>
          <ResponsiveDateTimePickerTabsList>
            <ResponsiveDateTimePickerTab value="date" />
            <ResponsiveDateTimePickerTab value="time" />
          </ResponsiveDateTimePickerTabsList>
          <ResponsiveDateTimePickerTabPanel value="date">
            <ResponsiveDateTimePickerCalendar />
          </ResponsiveDateTimePickerTabPanel>
          <ResponsiveDateTimePickerTabPanel value="time">
            <ResponsiveDateTimePickerTimeColumns />
          </ResponsiveDateTimePickerTabPanel>
        </ResponsiveDateTimePickerTabs>
      </ResponsiveDateTimePicker>,
    )

    expect(popoverHtml).toContain('data-slot="date-time-picker-tabs"')
    expect(popoverHtml).toContain('data-layout="side-by-side"')
    expect(popoverHtml).not.toContain('role="tablist"')
    expect(popoverHtml).not.toContain('role="tabpanel"')

    const drawerHtml = renderToString(
      <ResponsiveDateTimePicker
        responsive={{ base: { surface: "drawer", edge: "bottom" } }}
        defaultActiveTab="time"
        defaultValue={SAMPLE_UTC}
        timeZone="America/New_York"
      >
        <ResponsiveDateTimePickerTabs>
          <ResponsiveDateTimePickerTabsList>
            <ResponsiveDateTimePickerTab value="date" />
            <ResponsiveDateTimePickerTab value="time" />
          </ResponsiveDateTimePickerTabsList>
          <ResponsiveDateTimePickerTabPanel value="date">
            <ResponsiveDateTimePickerCalendar />
          </ResponsiveDateTimePickerTabPanel>
          <ResponsiveDateTimePickerTabPanel value="time">
            <ResponsiveDateTimePickerTimeColumns />
          </ResponsiveDateTimePickerTabPanel>
        </ResponsiveDateTimePickerTabs>
      </ResponsiveDateTimePicker>,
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

  it("exports all ResponsiveDateTimePicker counterparts without Panel, supports render/nativeButton parity, and never invokes resolveOnSelect during SSR", () => {
    const resolveOnSelectSpy = vi.fn(() => SAMPLE_UTC)
    const resolved = resolveWallDateTime(
      { year: 2026, month: 7, day: 15, hour: 9, minute: 30, second: 0 },
      { timeZone: "America/New_York" },
    )
    expect(resolved.epochMs).toBe(SAMPLE_UTC.getTime())

    const html = renderToString(
      <ResponsiveDateTimePicker
        responsive={{ base: "popover" }}
        defaultValue={SAMPLE_UTC}
        timeZone="America/New_York"
        modal={{ popover: false, drawer: true, sheet: true }}
        drawerProps={{ showSwipeHandle: true }}
        sheetProps={{ disablePointerDismissal: false }}
        getSelectionAnnouncement={(d) => (d ? d.toISOString() : "Cleared")}
      >
        <ResponsiveDateTimePickerTrigger
          render={(props) => <span {...props} />}
          nativeButton={false}
        >
          <ResponsiveDateTimePickerValue placeholder="Choose" />
        </ResponsiveDateTimePickerTrigger>
        <ResponsiveDateTimePickerPresets aria-label="SSR DateTime Presets">
          <ResponsiveDateTimePickerPreset value={SAMPLE_UTC}>
            Static
          </ResponsiveDateTimePickerPreset>
          <ResponsiveDateTimePickerPreset resolveOnSelect={resolveOnSelectSpy}>
            Relative
          </ResponsiveDateTimePickerPreset>
        </ResponsiveDateTimePickerPresets>
        <ResponsiveDateTimePickerTimeColumns>
          <ResponsiveDateTimePickerTimeColumn type="hour" />
          <ResponsiveDateTimePickerTimeColumn type="minute" />
        </ResponsiveDateTimePickerTimeColumns>
        <ResponsiveDateTimePickerTimeSlots>
          <ResponsiveDateTimePickerTimeSlot value="09:30" />
        </ResponsiveDateTimePickerTimeSlots>
        <ResponsiveDateTimePickerTimeList />
        <ResponsiveDateTimePickerFooter visibility="always">
          <ResponsiveDateTimePickerNow />
          <ResponsiveDateTimePickerClear />
          <ResponsiveDateTimePickerReset />
          <ResponsiveDateTimePickerCancel />
          <ResponsiveDateTimePickerApply />
        </ResponsiveDateTimePickerFooter>
        <ResponsiveDateTimePickerContent>
          <ResponsiveDateTimePickerHeader>
            <ResponsiveDateTimePickerTitle>Title</ResponsiveDateTimePickerTitle>
            <ResponsiveDateTimePickerDescription>
              Desc
            </ResponsiveDateTimePickerDescription>
            <ResponsiveDateTimePickerClose />
          </ResponsiveDateTimePickerHeader>
          <ResponsiveDateTimePickerTimeInput />
        </ResponsiveDateTimePickerContent>
      </ResponsiveDateTimePicker>,
    )

    expect(resolveOnSelectSpy).not.toHaveBeenCalled()
    expect(html).toContain('role="button"')
    expect(html).toContain('data-slot="date-time-picker-presets"')
    expect(html).toContain('data-slot="date-time-picker-now"')
    expect(html).toContain('aria-live="polite"')
  })

  it("renders ResponsiveDateTimePickerDemo deterministically in SSR with h4 headings, America/New_York DST value, and zero data-testid", () => {
    const html = renderToString(<ResponsiveDateTimePickerDemo />)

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
      <ResponsiveDateTimePicker
        responsive={{ base: "popover" }}
        defaultValue={SAMPLE_UTC}
        timeZone="America/New_York"
        open
      >
        <ResponsiveDateTimePickerTabs layout="side-by-side">
          <ResponsiveDateTimePickerTabPanel
            value="date"
            id="custom-date-panel"
            aria-label="Custom date pane"
            data-custom-panel="date"
          >
            <ResponsiveDateTimePickerCalendar />
          </ResponsiveDateTimePickerTabPanel>
          <ResponsiveDateTimePickerTabPanel
            value="time"
            id="custom-time-panel"
            aria-label="Custom time pane"
            data-custom-panel="time"
          >
            <ResponsiveDateTimePickerTimeColumns />
          </ResponsiveDateTimePickerTabPanel>
        </ResponsiveDateTimePickerTabs>
      </ResponsiveDateTimePicker>,
    )

    expect(sideBySideHtml).toContain('id="custom-date-panel"')
    expect(sideBySideHtml).toContain('aria-label="Custom date pane"')
    expect(sideBySideHtml).toContain('data-custom-panel="date"')
    expect(sideBySideHtml).toContain('id="custom-time-panel"')
    expect(sideBySideHtml).toContain('aria-label="Custom time pane"')
    expect(sideBySideHtml).toContain('data-custom-panel="time"')

    const drawerHeaderHtml = renderToString(
      <ResponsiveDateTimePicker
        responsive={{ base: "drawer" }}
        defaultValue={SAMPLE_UTC}
        timeZone="America/New_York"
        open
      >
        <ResponsiveDateTimePickerHeader className="py-6">
          <ResponsiveDateTimePickerTitle>Title</ResponsiveDateTimePickerTitle>
        </ResponsiveDateTimePickerHeader>
      </ResponsiveDateTimePicker>,
    )

    expect(drawerHeaderHtml).toContain("py-6")
    expect(drawerHeaderHtml).not.toContain("data-[surface=drawer]:py-2.5")
    expect(drawerHeaderHtml).not.toContain("data-[surface=sheet]:py-2.5")
    expect(drawerHeaderHtml).not.toMatch(/(?<![:\w-])py-2\.5(?![:\w-])/)
  })

  it("honors element-form and function-form custom render on side-by-side TabPanel, omits leaked onDaySelect, and declares @base-ui/react on manifest", () => {
    const _omitsOnDaySelect: ResponsiveDateTimePickerProps = {
      // @ts-expect-error internal onDaySelect must be omitted from public ResponsiveDateTimePickerProps
      onDaySelect: () => {},
    }
    expect(_omitsOnDaySelect).toBeDefined()
    expect(responsiveDateTimePickerManifest.dependencies).toContain(
      "@base-ui/react",
    )

    const html = renderToString(
      <ResponsiveDateTimePicker
        responsive={{ base: "popover" }}
        defaultValue={SAMPLE_UTC}
        timeZone="America/New_York"
        open
      >
        <ResponsiveDateTimePickerTabs layout="side-by-side">
          <ResponsiveDateTimePickerTabPanel
            value="date"
            render={<section data-el-render="date-pane" />}
          >
            <ResponsiveDateTimePickerCalendar />
          </ResponsiveDateTimePickerTabPanel>
          <ResponsiveDateTimePickerTabPanel
            value="time"
            render={(props) => (
              <article data-fn-render="time-pane" {...props} />
            )}
          >
            <ResponsiveDateTimePickerTimeColumns />
          </ResponsiveDateTimePickerTabPanel>
        </ResponsiveDateTimePickerTabs>
      </ResponsiveDateTimePicker>,
    )

    expect(html).toContain("<section")
    expect(html).toContain('data-el-render="date-pane"')
    expect(html).toContain('data-tab-value="date"')
    expect(html).toContain("<article")
    expect(html).toContain('data-fn-render="time-pane"')
    expect(html).toContain('data-tab-value="time"')
  })
})
