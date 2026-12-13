import { describe, expect, it } from "vitest"

import {
  bundleFixture,
  findActiveModulesMatching,
  getRenderedLength,
} from "../../setup/rolldown-bundle-helper"

const SURFACE_SPLIT_FIXTURES = {
  adaptiveOverlayComposition: `
import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"

export function App() {
  const overlay = useAdaptiveOverlay()
  return (
    <Adaptive
      overlay={overlay}
      base={
        <Drawer {...overlay.root}>
          <DrawerTrigger {...overlay.trigger}>Open</DrawerTrigger>
          <DrawerContent {...overlay.content} data-testid="adaptive-overlay-drawer">
            <DrawerHeader>
              <DrawerTitle>Profile</DrawerTitle>
              <DrawerDescription>Update settings</DrawerDescription>
            </DrawerHeader>
            <DrawerFooter>Done</DrawerFooter>
          </DrawerContent>
        </Drawer>
      }
      md={
        <Dialog {...overlay.root}>
          <DialogTrigger {...overlay.trigger}>Open</DialogTrigger>
          <DialogContent {...overlay.content} data-testid="adaptive-overlay-dialog">
            <DialogHeader>
              <DialogTitle>Profile</DialogTitle>
              <DialogDescription>Update settings</DialogDescription>
            </DialogHeader>
            <DialogFooter>Done</DialogFooter>
          </DialogContent>
        </Dialog>
      }
    />
  )
}
`,
  adaptiveOverlayWithHandle: `
import { useState } from "react"
import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { createAdaptiveOverlayHandle } from "@/lib/adaptive-handle"

export function App() {
  const [handle] = useState(() => createAdaptiveOverlayHandle<string>())
  const overlay = useAdaptiveOverlay({ handle })
  return (
    <Adaptive
      overlay={overlay}
      base={
        <Drawer {...overlay.root}>
          <DrawerTrigger {...overlay.getTriggerProps({ payload: "row-1" })}>
            Open
          </DrawerTrigger>
          <DrawerContent {...overlay.content} data-testid="adaptive-overlay-handle-drawer">
            <DrawerHeader>
              <DrawerTitle>{overlay.payload ?? "Item"}</DrawerTitle>
            </DrawerHeader>
          </DrawerContent>
        </Drawer>
      }
      md={
        <Dialog {...overlay.root}>
          <DialogTrigger {...overlay.getTriggerProps({ payload: "row-1" })}>
            Open
          </DialogTrigger>
          <DialogContent {...overlay.content} data-testid="adaptive-overlay-handle-dialog">
            <DialogHeader>
              <DialogTitle>{overlay.payload ?? "Item"}</DialogTitle>
            </DialogHeader>
          </DialogContent>
        </Dialog>
      }
    />
  )
}
`,
  useStagedValueStandalone: `
import { useState } from "react"
import { useStagedValue } from "@/hooks/use-staged-value"

export function App() {
  const [committed, setCommitted] = useState("us-east-1")
  const [open, setOpen] = useState(false)
  const staged = useStagedValue({
    value: committed,
    onCommit: setCommitted,
    open,
  })
  return (
    <section data-testid="staged-value-standalone">
      <span>{staged.draft}</span>
      <button type="button" onClick={() => setOpen((prev) => !prev)}>
        Toggle
      </button>
      <button type="button" onClick={() => staged.commit()}>
        Apply
      </button>
    </section>
  )
}
`,
  useBreadcrumbCollapseStandalone: `
import { useBreadcrumbCollapse } from "@/hooks/use-breadcrumb-collapse"

const TRAIL = [
  { id: "home", label: "Home" },
  { id: "org", label: "Org" },
  { id: "team", label: "Team" },
  { id: "project", label: "Project" },
  { id: "settings", label: "Settings" },
] as const

export function App() {
  const { head, collapsed, tail, isCollapsed } = useBreadcrumbCollapse(TRAIL, {
    base: 2,
    md: 4,
    lg: Infinity,
  })
  return (
    <nav aria-label="Trail" data-testid="breadcrumb-collapse-standalone">
      <span>{head.map((item) => item.label).join("/")}</span>
      {isCollapsed ? <span>+{collapsed.length}</span> : null}
      <span>{tail.map((item) => item.label).join("/")}</span>
    </nav>
  )
}
`,
  adaptiveOverlayWithStagedValue: `
import { useState } from "react"
import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { useStagedValue } from "@/hooks/use-staged-value"

export function App() {
  const [committed, setCommitted] = useState("draft")
  const overlay = useAdaptiveOverlay()
  const staged = useStagedValue({
    value: committed,
    onCommit: setCommitted,
    overlay,
  })
  return (
    <Adaptive
      overlay={overlay}
      base={
        <Drawer {...overlay.root}>
          <DrawerTrigger {...overlay.trigger}>Open</DrawerTrigger>
          <DrawerContent {...overlay.content} data-testid="staged-overlay-drawer">
            <DrawerHeader>
              <DrawerTitle>{staged.draft}</DrawerTitle>
            </DrawerHeader>
          </DrawerContent>
        </Drawer>
      }
      md={
        <Dialog {...overlay.root}>
          <DialogTrigger {...overlay.trigger}>Open</DialogTrigger>
          <DialogContent {...overlay.content} data-testid="staged-overlay-dialog">
            <DialogHeader>
              <DialogTitle>{staged.draft}</DialogTitle>
            </DialogHeader>
          </DialogContent>
        </Dialog>
      }
    />
  )
}
`,
  commandPanelStandalone: `
import {
  CommandPanel,
  CommandPanelEmpty,
  CommandPanelInput,
  CommandPanelItem,
  CommandPanelList,
} from "@/components/ui/shadcn-extended/command-panel"

const ITEMS = [
  { value: "docs", label: "Documentation" },
  { value: "api", label: "API Reference" },
]

export function App() {
  return (
    <CommandPanel items={ITEMS}>
      <CommandPanelInput placeholder="Search..." />
      <CommandPanelList>
        {(item) => (
          <CommandPanelItem key={item.value} value={item.value}>
            {item.label}
          </CommandPanelItem>
        )}
      </CommandPanelList>
      <CommandPanelEmpty>No matches</CommandPanelEmpty>
    </CommandPanel>
  )
}
`,
  facetedFilterStandalone: `
import {
  createFacetItems,
  FacetedFilter,
  FacetedFilterContent,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterTrigger,
} from "@/components/ui/shadcn-extended/faceted-filter"

const STATUS_ITEMS = createFacetItems([
  { value: "todo", label: "Todo" },
  { value: "done", label: "Done" },
])

export function App() {
  return (
    <FacetedFilter title="Status" items={STATUS_ITEMS}>
      <FacetedFilterTrigger />
      <FacetedFilterContent>
        <FacetedFilterList>
          {(item) => (
            <FacetedFilterItem key={item.value} value={item.value}>
              {item.label}
            </FacetedFilterItem>
          )}
        </FacetedFilterList>
      </FacetedFilterContent>
    </FacetedFilter>
  )
}
`,
  timePickerStandalone: `
import {
  TimePicker,
  TimePickerColumns,
  TimePickerContent,
  TimePickerTrigger,
  TimePickerValue,
} from "@/components/ui/shadcn-extended/time-picker"

export function App() {
  return (
    <TimePicker defaultValue="09:30">
      <TimePickerTrigger>
        <TimePickerValue placeholder="Pick time" />
      </TimePickerTrigger>
      <TimePickerContent>
        <TimePickerColumns />
      </TimePickerContent>
    </TimePicker>
  )
}
`,
  dateTimePickerStandalone: `
import {
  DateTimePicker,
  DateTimePickerCalendar,
  DateTimePickerContent,
  DateTimePickerTimeColumns,
  DateTimePickerTrigger,
  DateTimePickerValue,
} from "@/components/ui/shadcn-extended/date-time-picker"

export function App() {
  return (
    <DateTimePicker>
      <DateTimePickerTrigger>
        <DateTimePickerValue placeholder="Pick date and time" />
      </DateTimePickerTrigger>
      <DateTimePickerContent>
        <DateTimePickerCalendar />
        <DateTimePickerTimeColumns />
      </DateTimePickerContent>
    </DateTimePicker>
  )
}
`,
  adaptiveBranch: `
import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"

export function App() {
  return (
    <Adaptive
      base={<section data-testid="mobile-branch">Mobile</section>}
      md={<section data-testid="desktop-branch">Desktop</section>}
    />
  )
}
`,
  byInputBranch: `
import { ByInput } from "@/components/ui/shadcn-extended/by-input"

export function App() {
  return (
    <ByInput
      fine={<span data-testid="fine-branch">Mouse</span>}
      coarse={<span data-testid="coarse-branch">Touch</span>}
    />
  )
}
`,
} as const

describe("surface-split overlay, hook, picker, and Brick 1 Rolldown 0 B multi-chunk bundle gate (T1)", () => {
  it(
    "enforces literal 0 B Sheet, overlay, calendar, handle, and Brick 1 isolation across all reachable chunks with positive retention controls",
    { timeout: 30_000 },
    async () => {
      const [
        adaptiveOverlayComposition,
        adaptiveOverlayWithHandle,
        useStagedValueStandalone,
        useBreadcrumbCollapseStandalone,
        adaptiveOverlayWithStagedValue,
        commandPanelStandalone,
        facetedFilterStandalone,
        timePickerStandalone,
        dateTimePickerStandalone,
        adaptiveBranch,
        byInputBranch,
      ] = await Promise.all([
        bundleFixture(SURFACE_SPLIT_FIXTURES.adaptiveOverlayComposition, {
          multiChunk: true,
        }),
        bundleFixture(SURFACE_SPLIT_FIXTURES.adaptiveOverlayWithHandle, {
          multiChunk: true,
        }),
        bundleFixture(SURFACE_SPLIT_FIXTURES.useStagedValueStandalone, {
          multiChunk: true,
        }),
        bundleFixture(SURFACE_SPLIT_FIXTURES.useBreadcrumbCollapseStandalone, {
          multiChunk: true,
        }),
        bundleFixture(SURFACE_SPLIT_FIXTURES.adaptiveOverlayWithStagedValue, {
          multiChunk: true,
        }),
        bundleFixture(SURFACE_SPLIT_FIXTURES.commandPanelStandalone, {
          multiChunk: true,
        }),
        bundleFixture(SURFACE_SPLIT_FIXTURES.facetedFilterStandalone, {
          multiChunk: true,
        }),
        bundleFixture(SURFACE_SPLIT_FIXTURES.timePickerStandalone, {
          multiChunk: true,
        }),
        bundleFixture(SURFACE_SPLIT_FIXTURES.dateTimePickerStandalone, {
          multiChunk: true,
        }),
        bundleFixture(SURFACE_SPLIT_FIXTURES.adaptiveBranch, {
          multiChunk: true,
        }),
        bundleFixture(SURFACE_SPLIT_FIXTURES.byInputBranch, {
          multiChunk: true,
        }),
      ])

      // Anti-vacuous entry export, multi-chunk split, and positive marker checks
      for (const [name, bundle, markers] of [
        [
          "adaptive-overlay-composition",
          adaptiveOverlayComposition,
          ["adaptive-overlay-drawer", "adaptive-overlay-dialog"],
        ],
        [
          "adaptive-overlay-with-handle",
          adaptiveOverlayWithHandle,
          ["adaptive-overlay-handle-drawer", "adaptive-overlay-handle-dialog"],
        ],
        [
          "use-staged-value-standalone",
          useStagedValueStandalone,
          ["staged-value-standalone"],
        ],
        [
          "use-breadcrumb-collapse-standalone",
          useBreadcrumbCollapseStandalone,
          ["breadcrumb-collapse-standalone"],
        ],
        [
          "adaptive-overlay-with-staged-value",
          adaptiveOverlayWithStagedValue,
          ["staged-overlay-drawer", "staged-overlay-dialog"],
        ],
        ["command-panel-standalone", commandPanelStandalone, ["command-panel"]],
        [
          "faceted-filter-standalone",
          facetedFilterStandalone,
          ["faceted-filter"],
        ],
        ["time-picker-standalone", timePickerStandalone, ["time-picker"]],
        [
          "date-time-picker-standalone",
          dateTimePickerStandalone,
          ["date-time-picker"],
        ],
        [
          "adaptive-branch",
          adaptiveBranch,
          ["mobile-branch", "desktop-branch"],
        ],
        ["by-input-branch", byInputBranch, ["fine-branch", "coarse-branch"]],
      ] as const) {
        expect(bundle.exports, `${name}: missing strict App export`).toContain(
          "App",
        )
        expect(
          bundle.chunkCount,
          `${name}: multi-chunk build must emit >= 2 chunks`,
        ).toBeGreaterThanOrEqual(2)
        for (const marker of markers) {
          expect(
            bundle.code,
            `${name}: missing positive retained marker "${marker}"`,
          ).toContain(marker)
        }
      }

      // Default overlay compositions & pickers: literal 0 B stock sheet.tsx and 0 B adaptive-handle.ts (except handle opt-in)
      for (const [name, bundle] of [
        ["adaptive-overlay-composition", adaptiveOverlayComposition],
        ["adaptive-overlay-with-staged-value", adaptiveOverlayWithStagedValue],
        ["command-panel-standalone", commandPanelStandalone],
        ["faceted-filter-standalone", facetedFilterStandalone],
        ["time-picker-standalone", timePickerStandalone],
        ["date-time-picker-standalone", dateTimePickerStandalone],
      ] as const) {
        expect(
          getRenderedLength(bundle, "src/components/ui/sheet.tsx"),
          `${name}: stock sheet.tsx must be literal 0 B`,
        ).toBe(0)
        expect(
          getRenderedLength(
            bundle,
            "registry/core/lib/overlay/adaptive-handle.ts",
          ),
          `${name}: adaptive-handle.ts must be literal 0 B when handle is omitted`,
        ).toBe(0)
      }

      // Positive retention checks for <Adaptive overlay={overlay} /> + stock Dialog/Drawer composition
      expect(
        getRenderedLength(
          adaptiveOverlayComposition,
          "registry/core/providers/adaptive.tsx",
        ),
      ).toBeGreaterThan(0)
      expect(
        getRenderedLength(
          adaptiveOverlayComposition,
          "registry/core/hooks/use-adaptive-overlay.ts",
        ),
      ).toBeGreaterThan(0)
      expect(
        getRenderedLength(
          adaptiveOverlayComposition,
          "src/components/ui/dialog.tsx",
        ),
      ).toBeGreaterThan(0)
      expect(
        getRenderedLength(
          adaptiveOverlayComposition,
          "src/components/ui/drawer.tsx",
        ),
      ).toBeGreaterThan(0)

      // Zero-dep useStagedValue standalone: literal 0 B UI / shadcn / responsive-engine / overlay runtime
      expect(
        findActiveModulesMatching(
          useStagedValueStandalone,
          /^src\/components\/ui\//,
        ),
        "use-staged-value-standalone: stock UI modules must be literal 0 B",
      ).toEqual([])
      expect(
        findActiveModulesMatching(
          useStagedValueStandalone,
          /^registry\/shadcn\//,
        ),
        "use-staged-value-standalone: shadcn target modules must be literal 0 B",
      ).toEqual([])
      for (const forbidden of [
        "registry/core/lib/responsive-engine.ts",
        "registry/core/hooks/use-adaptive-overlay.ts",
        "registry/core/lib/overlay/adaptive-handle.ts",
        "registry/core/hooks/use-input-capability.ts",
      ] as const) {
        expect(
          getRenderedLength(useStagedValueStandalone, forbidden),
          `use-staged-value-standalone: ${forbidden} must be literal 0 B`,
        ).toBe(0)
      }
      expect(
        getRenderedLength(
          useStagedValueStandalone,
          "registry/core/hooks/use-staged-value.ts",
        ),
      ).toBeGreaterThan(0)
      expect(
        getRenderedLength(
          adaptiveOverlayWithStagedValue,
          "registry/core/hooks/use-staged-value.ts",
        ),
      ).toBeGreaterThan(0)

      // Headless useBreadcrumbCollapse standalone: literal 0 B UI / overlays / sheets / menus / icons / @base-ui
      expect(
        findActiveModulesMatching(
          useBreadcrumbCollapseStandalone,
          /^src\/components\/ui\//,
        ),
        "use-breadcrumb-collapse-standalone: stock UI modules must be literal 0 B",
      ).toEqual([])
      expect(
        findActiveModulesMatching(
          useBreadcrumbCollapseStandalone,
          /^registry\/shadcn\//,
        ),
        "use-breadcrumb-collapse-standalone: shadcn target modules must be literal 0 B",
      ).toEqual([])
      expect(
        findActiveModulesMatching(
          useBreadcrumbCollapseStandalone,
          /(?:^|\/)(?:lucide-react|@base-ui)\//,
        ),
        "use-breadcrumb-collapse-standalone: icon libraries and @base-ui must be literal 0 B",
      ).toEqual([])
      for (const forbidden of [
        "registry/core/hooks/use-adaptive-overlay.ts",
        "registry/core/lib/overlay/adaptive-handle.ts",
        "registry/core/hooks/use-input-capability.ts",
        "registry/core/lib/runtime/input-capability-context.ts",
        "registry/core/providers/adaptive.tsx",
      ] as const) {
        expect(
          getRenderedLength(useBreadcrumbCollapseStandalone, forbidden),
          `use-breadcrumb-collapse-standalone: ${forbidden} must be literal 0 B`,
        ).toBe(0)
      }
      expect(
        getRenderedLength(
          useBreadcrumbCollapseStandalone,
          "registry/core/hooks/use-breadcrumb-collapse.ts",
        ),
        "use-breadcrumb-collapse-standalone: must retain use-breadcrumb-collapse.ts",
      ).toBeGreaterThan(0)
      expect(
        getRenderedLength(
          useBreadcrumbCollapseStandalone,
          "registry/core/lib/responsive-engine.ts",
        ),
        "use-breadcrumb-collapse-standalone: must retain responsive-engine.ts",
      ).toBeGreaterThan(0)
      expect(
        getRenderedLength(
          useBreadcrumbCollapseStandalone,
          "registry/core/hooks/use-responsive-surface.ts",
        ),
        "use-breadcrumb-collapse-standalone: must retain use-responsive-surface.ts",
      ).toBeGreaterThan(0)

      // Standalone pickers & command-panel stay literal 0 B drawer.tsx, responsive-engine.ts, use-input-capability.ts
      for (const [name, bundle, expectedModule] of [
        [
          "command-panel-standalone",
          commandPanelStandalone,
          "registry/shadcn/ui/pickers/command-panel.tsx",
        ],
        [
          "faceted-filter-standalone",
          facetedFilterStandalone,
          "registry/shadcn/ui/pickers/facets/faceted-filter.tsx",
        ],
        [
          "time-picker-standalone",
          timePickerStandalone,
          "registry/shadcn/ui/pickers/time/time-picker.tsx",
        ],
        [
          "date-time-picker-standalone",
          dateTimePickerStandalone,
          "registry/shadcn/ui/pickers/datetime/date-time-picker.tsx",
        ],
      ] as const) {
        expect(
          getRenderedLength(bundle, expectedModule),
          `${name}: must retain ${expectedModule}`,
        ).toBeGreaterThan(0)
        for (const forbidden of [
          "src/components/ui/drawer.tsx",
          "src/components/ui/sheet.tsx",
          "registry/core/lib/responsive-engine.ts",
          "registry/core/hooks/use-responsive-surface.ts",
          "registry/core/hooks/use-input-capability.ts",
        ] as const) {
          expect(
            getRenderedLength(bundle, forbidden),
            `${name}: ${forbidden} must be literal 0 B`,
          ).toBe(0)
        }
      }

      // TimePicker stays literal 0 B calendar, picker-tabs, tabs, date-fns, react-day-picker
      for (const forbidden of [
        "src/components/ui/calendar.tsx",
        "src/components/ui/tabs.tsx",
        "registry/shadcn/ui/pickers/shared/calendar-adapter.tsx",
        "registry/shadcn/ui/pickers/shared/picker-tabs.tsx",
      ] as const) {
        expect(
          getRenderedLength(timePickerStandalone, forbidden),
          `time-picker-standalone: ${forbidden} must be literal 0 B`,
        ).toBe(0)
      }
      expect(
        findActiveModulesMatching(
          timePickerStandalone,
          /(?:^|\/)(?:date-fns|react-day-picker)\//,
        ),
        "time-picker-standalone: date-fns and react-day-picker must be literal 0 B",
      ).toEqual([])
      expect(
        getRenderedLength(
          dateTimePickerStandalone,
          "registry/shadcn/ui/pickers/shared/calendar-adapter.tsx",
        ),
        "date-time-picker-standalone: positive control must retain calendar-adapter.tsx",
      ).toBeGreaterThan(0)

      // Brick 1 <Adaptive>: literal 0 B UI / shadcn / use-input-capability / adaptive-handle
      expect(
        findActiveModulesMatching(adaptiveBranch, /^src\/components\/ui\//),
        "adaptive-branch: stock UI modules must be literal 0 B",
      ).toEqual([])
      expect(
        findActiveModulesMatching(adaptiveBranch, /^registry\/shadcn\//),
        "adaptive-branch: shadcn target modules must be literal 0 B",
      ).toEqual([])
      expect(
        getRenderedLength(
          adaptiveBranch,
          "registry/core/hooks/use-input-capability.ts",
        ),
        "adaptive-branch: use-input-capability.ts must be literal 0 B",
      ).toBe(0)
      expect(
        getRenderedLength(
          adaptiveBranch,
          "registry/core/lib/runtime/input-capability-context.ts",
        ),
        "adaptive-branch: input-capability-context.ts must be literal 0 B",
      ).toBe(0)
      expect(
        getRenderedLength(
          adaptiveBranch,
          "registry/core/lib/overlay/adaptive-handle.ts",
        ),
        "adaptive-branch: adaptive-handle.ts must be literal 0 B",
      ).toBe(0)
      expect(
        getRenderedLength(
          adaptiveBranch,
          "registry/core/providers/adaptive.tsx",
        ),
        "adaptive-branch: must retain adaptive.tsx",
      ).toBeGreaterThan(0)
      expect(
        getRenderedLength(
          adaptiveBranch,
          "registry/core/lib/responsive-engine.ts",
        ),
        "adaptive-branch: must retain responsive-engine.ts",
      ).toBeGreaterThan(0)

      // Brick 1 <ByInput>: literal 0 B UI / shadcn / responsive-engine / use-responsive-surface / adaptive-handle
      expect(
        findActiveModulesMatching(byInputBranch, /^src\/components\/ui\//),
        "by-input-branch: stock UI modules must be literal 0 B",
      ).toEqual([])
      expect(
        findActiveModulesMatching(byInputBranch, /^registry\/shadcn\//),
        "by-input-branch: shadcn target modules must be literal 0 B",
      ).toEqual([])
      expect(
        getRenderedLength(
          byInputBranch,
          "registry/core/lib/responsive-engine.ts",
        ),
        "by-input-branch: responsive-engine.ts must be literal 0 B",
      ).toBe(0)
      expect(
        getRenderedLength(
          byInputBranch,
          "registry/core/hooks/use-responsive-surface.ts",
        ),
        "by-input-branch: use-responsive-surface.ts must be literal 0 B",
      ).toBe(0)
      expect(
        getRenderedLength(
          byInputBranch,
          "registry/core/providers/adaptive.tsx",
        ),
        "by-input-branch: adaptive.tsx must be literal 0 B",
      ).toBe(0)
      expect(
        getRenderedLength(
          byInputBranch,
          "registry/core/lib/overlay/adaptive-handle.ts",
        ),
        "by-input-branch: adaptive-handle.ts must be literal 0 B",
      ).toBe(0)
      expect(
        getRenderedLength(
          byInputBranch,
          "registry/core/providers/by-input.tsx",
        ),
        "by-input-branch: must retain by-input.tsx",
      ).toBeGreaterThan(0)
      expect(
        getRenderedLength(
          byInputBranch,
          "registry/core/hooks/use-input-capability.ts",
        ),
        "by-input-branch: must retain use-input-capability.ts",
      ).toBeGreaterThan(0)

      // Paired positive opt-in control: createAdaptiveOverlayHandle visibly retains adaptive-handle.ts while keeping Sheet 0 B
      expect(
        getRenderedLength(
          adaptiveOverlayWithHandle,
          "registry/core/lib/overlay/adaptive-handle.ts",
        ),
        "adaptive-overlay-with-handle: opt-in createAdaptiveOverlayHandle must retain adaptive-handle.ts",
      ).toBeGreaterThan(0)
      expect(
        getRenderedLength(
          adaptiveOverlayWithHandle,
          "src/components/ui/sheet.tsx",
        ),
        "adaptive-overlay-with-handle: stock sheet.tsx remains literal 0 B",
      ).toBe(0)
    },
  )
})

describe("useAdaptiveOverlay", () => {
  it(
    "bundles literal 0 B of adaptive-handle.ts in Rolldown when createAdaptiveOverlayHandle is not imported (with positive opt-in control)",
    { timeout: 15_000 },
    async () => {
      const withoutHandle = await bundleFixture(`
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"

export function App() {
  const overlay = useAdaptiveOverlay({
    nativeSurface: "dialog",
    responsive: { base: "drawer", md: "dialog" },
  })
  return overlay.surface
}
`)

      const withHandle = await bundleFixture(`
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { createAdaptiveOverlayHandle } from "@/lib/adaptive-handle"

const handle = createAdaptiveOverlayHandle<{ id: string }>()

export function App() {
  const overlay = useAdaptiveOverlay({
    nativeSurface: "dialog",
    responsive: { base: "drawer", md: "dialog" },
    handle,
  })
  return overlay.surface + String(overlay.payload?.id ?? "")
}
`)

      // Negative assertion: 0 B of adaptive-handle.ts when handle creator is not imported
      expect(
        getRenderedLength(
          withoutHandle,
          "registry/core/lib/overlay/adaptive-handle.ts",
        ),
      ).toBe(0)
      // Anti-vacuous positive control: importing createAdaptiveOverlayHandle visibly retains > 0 B
      expect(
        getRenderedLength(
          withHandle,
          "registry/core/lib/overlay/adaptive-handle.ts",
        ),
      ).toBeGreaterThan(0)
    },
  )
})
