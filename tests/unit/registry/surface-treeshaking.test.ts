import { describe, expect, it } from "vitest"

import {
  bundleFixture,
  findActiveModulesMatching,
  getRenderedLength,
} from "../../setup/rolldown-bundle-helper"

const SURFACE_SPLIT_FIXTURES = {
  dialogDefault: `
import {
  AdaptiveDialog,
  AdaptiveDialogBody,
  AdaptiveDialogClose,
  AdaptiveDialogContent,
  AdaptiveDialogDescription,
  AdaptiveDialogFooter,
  AdaptiveDialogHeader,
  AdaptiveDialogTitle,
  AdaptiveDialogTrigger,
} from "@/components/ui/adaptive-dialog"

export function App() {
  return (
    <AdaptiveDialog>
      <AdaptiveDialogTrigger>Open</AdaptiveDialogTrigger>
      <AdaptiveDialogContent>
        <AdaptiveDialogHeader>
          <AdaptiveDialogTitle>Profile</AdaptiveDialogTitle>
          <AdaptiveDialogDescription>Update settings</AdaptiveDialogDescription>
        </AdaptiveDialogHeader>
        <AdaptiveDialogBody>Body</AdaptiveDialogBody>
        <AdaptiveDialogFooter>
          <AdaptiveDialogClose>Close</AdaptiveDialogClose>
        </AdaptiveDialogFooter>
      </AdaptiveDialogContent>
    </AdaptiveDialog>
  )
}
`,
  dialogWithSheet: `
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  AdaptiveDialog,
  AdaptiveDialogContent,
  AdaptiveDialogHeader,
  AdaptiveDialogTitle,
  AdaptiveDialogTrigger,
} from "@/components/ui/adaptive-dialog"

export function App() {
  return (
    <AdaptiveDialog
      responsive={{ base: "drawer", sm: "sheet", lg: "dialog" }}
      sheetSurface={sheetSurface}
    >
      <AdaptiveDialogTrigger>Open</AdaptiveDialogTrigger>
      <AdaptiveDialogContent>
        <AdaptiveDialogHeader>
          <AdaptiveDialogTitle>Profile</AdaptiveDialogTitle>
        </AdaptiveDialogHeader>
      </AdaptiveDialogContent>
    </AdaptiveDialog>
  )
}
`,
  dialogWithHandle: `
import { useState } from "react"
import {
  AdaptiveDialog,
  AdaptiveDialogContent,
  AdaptiveDialogHeader,
  AdaptiveDialogTitle,
  AdaptiveDialogTrigger,
} from "@/components/ui/adaptive-dialog"
import { createAdaptiveOverlayHandle } from "@/lib/adaptive-handle"

export function App() {
  const [handle] = useState(() => createAdaptiveOverlayHandle<string>())
  return (
    <AdaptiveDialog handle={handle}>
      <AdaptiveDialogTrigger handle={handle} payload="row-1">
        Open
      </AdaptiveDialogTrigger>
      <AdaptiveDialogContent>
        {({ payload }) => (
          <AdaptiveDialogHeader>
            <AdaptiveDialogTitle>{payload ?? "Item"}</AdaptiveDialogTitle>
          </AdaptiveDialogHeader>
        )}
      </AdaptiveDialogContent>
    </AdaptiveDialog>
  )
}
`,
  popoverDefault: `
import {
  AdaptivePopover,
  AdaptivePopoverBody,
  AdaptivePopoverClose,
  AdaptivePopoverContent,
  AdaptivePopoverDescription,
  AdaptivePopoverFooter,
  AdaptivePopoverHeader,
  AdaptivePopoverTitle,
  AdaptivePopoverTrigger,
} from "@/components/ui/adaptive-popover"

export function App() {
  return (
    <AdaptivePopover>
      <AdaptivePopoverTrigger>Dimensions</AdaptivePopoverTrigger>
      <AdaptivePopoverContent>
        <AdaptivePopoverHeader>
          <AdaptivePopoverTitle>Dimensions</AdaptivePopoverTitle>
          <AdaptivePopoverDescription>Size</AdaptivePopoverDescription>
        </AdaptivePopoverHeader>
        <AdaptivePopoverBody>Width 100%</AdaptivePopoverBody>
        <AdaptivePopoverFooter>
          <AdaptivePopoverClose>Done</AdaptivePopoverClose>
        </AdaptivePopoverFooter>
      </AdaptivePopoverContent>
    </AdaptivePopover>
  )
}
`,
  alertDialogDefault: `
import {
  AdaptiveAlertDialog,
  AdaptiveAlertDialogAction,
  AdaptiveAlertDialogCancel,
  AdaptiveAlertDialogContent,
  AdaptiveAlertDialogDescription,
  AdaptiveAlertDialogFooter,
  AdaptiveAlertDialogHeader,
  AdaptiveAlertDialogTitle,
  AdaptiveAlertDialogTrigger,
} from "@/components/ui/adaptive-alert-dialog"

export function App() {
  return (
    <AdaptiveAlertDialog>
      <AdaptiveAlertDialogTrigger>Delete</AdaptiveAlertDialogTrigger>
      <AdaptiveAlertDialogContent>
        <AdaptiveAlertDialogHeader>
          <AdaptiveAlertDialogTitle>Delete project</AdaptiveAlertDialogTitle>
          <AdaptiveAlertDialogDescription>Irreversible</AdaptiveAlertDialogDescription>
        </AdaptiveAlertDialogHeader>
        <AdaptiveAlertDialogFooter>
          <AdaptiveAlertDialogCancel>Cancel</AdaptiveAlertDialogCancel>
          <AdaptiveAlertDialogAction>Delete</AdaptiveAlertDialogAction>
        </AdaptiveAlertDialogFooter>
      </AdaptiveAlertDialogContent>
    </AdaptiveAlertDialog>
  )
}
`,
  sheetDefault: `
import {
  AdaptiveSheet,
  AdaptiveSheetBody,
  AdaptiveSheetClose,
  AdaptiveSheetContent,
  AdaptiveSheetDescription,
  AdaptiveSheetFooter,
  AdaptiveSheetHeader,
  AdaptiveSheetTitle,
  AdaptiveSheetTrigger,
} from "@/components/ui/adaptive-sheet"

export function App() {
  return (
    <AdaptiveSheet>
      <AdaptiveSheetTrigger>Open sheet</AdaptiveSheetTrigger>
      <AdaptiveSheetContent>
        <AdaptiveSheetHeader>
          <AdaptiveSheetTitle>Settings</AdaptiveSheetTitle>
          <AdaptiveSheetDescription>Configure</AdaptiveSheetDescription>
        </AdaptiveSheetHeader>
        <AdaptiveSheetBody>Fields</AdaptiveSheetBody>
        <AdaptiveSheetFooter>
          <AdaptiveSheetClose>Done</AdaptiveSheetClose>
        </AdaptiveSheetFooter>
      </AdaptiveSheetContent>
    </AdaptiveSheet>
  )
}
`,
  selectDefault: `
import {
  AdaptiveSelect,
  AdaptiveSelectContent,
  AdaptiveSelectItem,
  AdaptiveSelectTrigger,
  AdaptiveSelectValue,
} from "@/components/ui/adaptive-select"

export function App() {
  return (
    <AdaptiveSelect defaultValue="us-east-1">
      <AdaptiveSelectTrigger>
        <AdaptiveSelectValue placeholder="Region" />
      </AdaptiveSelectTrigger>
      <AdaptiveSelectContent>
        <AdaptiveSelectItem value="us-east-1">US East</AdaptiveSelectItem>
        <AdaptiveSelectItem value="eu-west-1">EU West</AdaptiveSelectItem>
      </AdaptiveSelectContent>
    </AdaptiveSelect>
  )
}
`,
  comboboxDefault: `
import {
  AdaptiveCombobox,
  AdaptiveComboboxContent,
  AdaptiveComboboxEmpty,
  AdaptiveComboboxInput,
  AdaptiveComboboxItem,
  AdaptiveComboboxList,
  createComboboxItems,
} from "@/components/ui/adaptive-combobox"

const ITEMS = createComboboxItems(
  [
    { id: "next", name: "Next.js" },
    { id: "vite", name: "Vite" },
  ],
  { getValue: (item) => item.id, getLabel: (item) => item.name },
)

export function App() {
  return (
    <AdaptiveCombobox items={ITEMS}>
      <AdaptiveComboboxInput placeholder="Framework" />
      <AdaptiveComboboxContent>
        <AdaptiveComboboxList>
          {(item) => (
            <AdaptiveComboboxItem key={item.value} value={item.value}>
              {item.label}
            </AdaptiveComboboxItem>
          )}
        </AdaptiveComboboxList>
        <AdaptiveComboboxEmpty>No matches</AdaptiveComboboxEmpty>
      </AdaptiveComboboxContent>
    </AdaptiveCombobox>
  )
}
`,
  datePickerDefault: `
import {
  AdaptiveDatePicker,
  AdaptiveDatePickerCalendar,
  AdaptiveDatePickerContent,
  AdaptiveDatePickerHeader,
  AdaptiveDatePickerTitle,
  AdaptiveDatePickerTrigger,
  AdaptiveDatePickerValue,
} from "@/components/ui/adaptive-date-picker"

export function App() {
  return (
    <AdaptiveDatePicker>
      <AdaptiveDatePickerTrigger>
        <AdaptiveDatePickerValue placeholder="Pick date" />
      </AdaptiveDatePickerTrigger>
      <AdaptiveDatePickerContent>
        <AdaptiveDatePickerHeader>
          <AdaptiveDatePickerTitle>Date</AdaptiveDatePickerTitle>
        </AdaptiveDatePickerHeader>
        <AdaptiveDatePickerCalendar />
      </AdaptiveDatePickerContent>
    </AdaptiveDatePicker>
  )
}
`,
  filtersDefault: `
import {
  AdaptiveFacetedFilter,
  AdaptiveFacetedFilterContent,
  AdaptiveFacetedFilterItem,
  AdaptiveFacetedFilterList,
  AdaptiveFacetedFilterTrigger,
  createFacetItems,
} from "@/components/ui/adaptive-faceted-filter"
import {
  AdaptiveFilters,
  AdaptiveFiltersContent,
  AdaptiveFiltersFooter,
  AdaptiveFiltersHeader,
  AdaptiveFiltersList,
  AdaptiveFiltersTitle,
  AdaptiveFiltersTrigger,
} from "@/components/ui/adaptive-filters"

const STATUS_ITEMS = createFacetItems([
  { value: "todo", label: "Todo" },
  { value: "done", label: "Done" },
])

export function App() {
  return (
    <AdaptiveFilters defaultValue={{ status: [] }}>
      <AdaptiveFiltersTrigger />
      <AdaptiveFiltersContent>
        <AdaptiveFiltersHeader>
          <AdaptiveFiltersTitle>Filters</AdaptiveFiltersTitle>
        </AdaptiveFiltersHeader>
        <AdaptiveFiltersList>
          <AdaptiveFacetedFilter name="status" title="Status" items={STATUS_ITEMS}>
            <AdaptiveFacetedFilterTrigger />
            <AdaptiveFacetedFilterContent>
              <AdaptiveFacetedFilterList>
                {(item) => (
                  <AdaptiveFacetedFilterItem key={item.value} value={item.value}>
                    {item.label}
                  </AdaptiveFacetedFilterItem>
                )}
              </AdaptiveFacetedFilterList>
            </AdaptiveFacetedFilterContent>
          </AdaptiveFacetedFilter>
        </AdaptiveFiltersList>
        <AdaptiveFiltersFooter />
      </AdaptiveFiltersContent>
    </AdaptiveFilters>
  )
}
`,
  filtersWithSheet: `
import { sheetFiltersSurface } from "@/components/ui/sheet-filters-surface"
import {
  AdaptiveFacetedFilter,
  AdaptiveFacetedFilterContent,
  AdaptiveFacetedFilterItem,
  AdaptiveFacetedFilterList,
  AdaptiveFacetedFilterTrigger,
  createFacetItems,
} from "@/components/ui/adaptive-faceted-filter"
import {
  AdaptiveFilters,
  AdaptiveFiltersContent,
  AdaptiveFiltersFooter,
  AdaptiveFiltersHeader,
  AdaptiveFiltersList,
  AdaptiveFiltersTitle,
  AdaptiveFiltersTrigger,
} from "@/components/ui/adaptive-filters"

const STATUS_ITEMS = createFacetItems([
  { value: "todo", label: "Todo" },
  { value: "done", label: "Done" },
])

export function App() {
  return (
    <AdaptiveFilters
      defaultValue={{ status: [] }}
      responsive={{ base: "drawer", sm: "sheet", lg: "bar" }}
      sheetSurface={sheetFiltersSurface}
    >
      <AdaptiveFiltersTrigger />
      <AdaptiveFiltersContent>
        <AdaptiveFiltersHeader>
          <AdaptiveFiltersTitle>Filters</AdaptiveFiltersTitle>
        </AdaptiveFiltersHeader>
        <AdaptiveFiltersList>
          <AdaptiveFacetedFilter name="status" title="Status" items={STATUS_ITEMS}>
            <AdaptiveFacetedFilterTrigger />
            <AdaptiveFacetedFilterContent>
              <AdaptiveFacetedFilterList>
                {(item) => (
                  <AdaptiveFacetedFilterItem key={item.value} value={item.value}>
                    {item.label}
                  </AdaptiveFacetedFilterItem>
                )}
              </AdaptiveFacetedFilterList>
            </AdaptiveFacetedFilterContent>
          </AdaptiveFacetedFilter>
        </AdaptiveFiltersList>
        <AdaptiveFiltersFooter />
      </AdaptiveFiltersContent>
    </AdaptiveFilters>
  )
}
`,
  adaptiveBranch: `
import { Adaptive } from "@/components/ui/adaptive"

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
import { ByInput } from "@/components/ui/by-input"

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

describe("surface-split overlay, picker, and Brick 1 Rolldown 0 B multi-chunk bundle gate (T1)", () => {
  it(
    "enforces literal 0 B Sheet, Dialog, drill-down, handle, and Brick 1 isolation across all reachable chunks with positive opt-in controls",
    { timeout: 30_000 },
    async () => {
      const [
        dialogDefault,
        dialogWithSheet,
        dialogWithHandle,
        popoverDefault,
        alertDialogDefault,
        sheetDefault,
        selectDefault,
        comboboxDefault,
        datePickerDefault,
        filtersDefault,
        filtersWithSheet,
        adaptiveBranch,
        byInputBranch,
      ] = await Promise.all([
        bundleFixture(SURFACE_SPLIT_FIXTURES.dialogDefault, {
          multiChunk: true,
        }),
        bundleFixture(SURFACE_SPLIT_FIXTURES.dialogWithSheet, {
          multiChunk: true,
        }),
        bundleFixture(SURFACE_SPLIT_FIXTURES.dialogWithHandle, {
          multiChunk: true,
        }),
        bundleFixture(SURFACE_SPLIT_FIXTURES.popoverDefault, {
          multiChunk: true,
        }),
        bundleFixture(SURFACE_SPLIT_FIXTURES.alertDialogDefault, {
          multiChunk: true,
        }),
        bundleFixture(SURFACE_SPLIT_FIXTURES.sheetDefault, {
          multiChunk: true,
        }),
        bundleFixture(SURFACE_SPLIT_FIXTURES.selectDefault, {
          multiChunk: true,
        }),
        bundleFixture(SURFACE_SPLIT_FIXTURES.comboboxDefault, {
          multiChunk: true,
        }),
        bundleFixture(SURFACE_SPLIT_FIXTURES.datePickerDefault, {
          multiChunk: true,
        }),
        bundleFixture(SURFACE_SPLIT_FIXTURES.filtersDefault, {
          multiChunk: true,
        }),
        bundleFixture(SURFACE_SPLIT_FIXTURES.filtersWithSheet, {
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
        ["dialog-default", dialogDefault, ["adaptive-dialog"]],
        ["dialog-with-sheet", dialogWithSheet, ["adaptive-dialog"]],
        ["dialog-with-handle", dialogWithHandle, ["adaptive-dialog"]],
        ["popover-default", popoverDefault, ["adaptive-popover"]],
        ["alert-dialog-default", alertDialogDefault, ["adaptive-alert-dialog"]],
        ["sheet-default", sheetDefault, ["adaptive-sheet"]],
        ["select-default", selectDefault, ["adaptive-select"]],
        ["combobox-default", comboboxDefault, ["adaptive-combobox"]],
        ["date-picker-default", datePickerDefault, ["adaptive-date-picker"]],
        ["filters-default", filtersDefault, ["adaptive-filters"]],
        ["filters-with-sheet", filtersWithSheet, ["adaptive-filters"]],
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

      // Default overlays & pickers: literal 0 B stock sheet.tsx, 0 B sheet-surface.tsx, 0 B adaptive-handle.ts
      for (const [name, bundle] of [
        ["dialog-default", dialogDefault],
        ["popover-default", popoverDefault],
        ["alert-dialog-default", alertDialogDefault],
        ["select-default", selectDefault],
        ["combobox-default", comboboxDefault],
        ["date-picker-default", datePickerDefault],
        ["filters-default", filtersDefault],
      ] as const) {
        expect(
          getRenderedLength(bundle, "src/components/ui/sheet.tsx"),
          `${name}: stock sheet.tsx must be literal 0 B`,
        ).toBe(0)
        expect(
          getRenderedLength(
            bundle,
            "registry/shadcn/ui/foundation/surfaces/sheet-surface.tsx",
          ),
          `${name}: sheet-surface.tsx must be literal 0 B`,
        ).toBe(0)
        expect(
          getRenderedLength(
            bundle,
            "registry/core/lib/overlay/adaptive-handle.ts",
          ),
          `${name}: adaptive-handle.ts must be literal 0 B when handle is omitted`,
        ).toBe(0)
      }

      // Default Drawer AdaptiveFilters additionally stays literal 0 B responsive-drilldown.tsx and 0 B sheet-filters-surface.tsx
      expect(
        getRenderedLength(
          filtersDefault,
          "registry/shadcn/ui/foundation/responsive-drilldown.tsx",
        ),
        "filters-default: responsive-drilldown.tsx must be literal 0 B",
      ).toBe(0)
      expect(
        getRenderedLength(
          filtersDefault,
          "registry/shadcn/ui/pickers/facets/sheet-filters-surface.tsx",
        ),
        "filters-default: sheet-filters-surface.tsx must be literal 0 B",
      ).toBe(0)

      // AdaptiveSheet: literal 0 B stock dialog.tsx, 0 B dialog-surface.tsx, 0 B adaptive-handle.ts,
      // and positive retained stock sheet.tsx + sheet-surface.tsx
      expect(
        getRenderedLength(sheetDefault, "src/components/ui/dialog.tsx"),
        "sheet-default: stock dialog.tsx must be literal 0 B",
      ).toBe(0)
      expect(
        getRenderedLength(
          sheetDefault,
          "registry/shadcn/ui/foundation/surfaces/dialog-surface.tsx",
        ),
        "sheet-default: dialog-surface.tsx must be literal 0 B",
      ).toBe(0)
      expect(
        getRenderedLength(
          sheetDefault,
          "registry/core/lib/overlay/adaptive-handle.ts",
        ),
        "sheet-default: adaptive-handle.ts must be literal 0 B when handle is omitted",
      ).toBe(0)
      expect(
        getRenderedLength(sheetDefault, "src/components/ui/sheet.tsx"),
        "sheet-default: must retain stock sheet.tsx",
      ).toBeGreaterThan(0)
      expect(
        getRenderedLength(
          sheetDefault,
          "registry/shadcn/ui/foundation/surfaces/sheet-surface.tsx",
        ),
        "sheet-default: must retain sheet-surface.tsx",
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
          "registry/core/lib/input-capability-context.ts",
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

      // Paired positive opt-in controls visibly retain their respective modules
      expect(
        getRenderedLength(dialogWithSheet, "src/components/ui/sheet.tsx"),
        "dialog-with-sheet: opt-in sheetSurface must retain stock sheet.tsx",
      ).toBeGreaterThan(0)
      expect(
        getRenderedLength(
          dialogWithSheet,
          "registry/shadcn/ui/foundation/surfaces/sheet-surface.tsx",
        ),
        "dialog-with-sheet: opt-in sheetSurface must retain sheet-surface.tsx",
      ).toBeGreaterThan(0)
      expect(
        getRenderedLength(
          dialogWithSheet,
          "registry/core/lib/overlay/adaptive-handle.ts",
        ),
        "dialog-with-sheet: adaptive-handle.ts remains literal 0 B without handle",
      ).toBe(0)

      expect(
        getRenderedLength(
          dialogWithHandle,
          "registry/core/lib/overlay/adaptive-handle.ts",
        ),
        "dialog-with-handle: opt-in createAdaptiveOverlayHandle must retain adaptive-handle.ts",
      ).toBeGreaterThan(0)
      expect(
        getRenderedLength(dialogWithHandle, "src/components/ui/sheet.tsx"),
        "dialog-with-handle: stock sheet.tsx remains literal 0 B without sheetSurface",
      ).toBe(0)
      expect(
        getRenderedLength(
          dialogWithHandle,
          "registry/shadcn/ui/foundation/surfaces/sheet-surface.tsx",
        ),
        "dialog-with-handle: sheet-surface.tsx remains literal 0 B without sheetSurface",
      ).toBe(0)

      expect(
        getRenderedLength(filtersWithSheet, "src/components/ui/sheet.tsx"),
        "filters-with-sheet: opt-in sheetFiltersSurface must retain stock sheet.tsx",
      ).toBeGreaterThan(0)
      expect(
        getRenderedLength(
          filtersWithSheet,
          "registry/shadcn/ui/foundation/surfaces/sheet-surface.tsx",
        ),
        "filters-with-sheet: opt-in sheetFiltersSurface must retain sheet-surface.tsx",
      ).toBeGreaterThan(0)
      expect(
        getRenderedLength(
          filtersWithSheet,
          "registry/shadcn/ui/pickers/facets/sheet-filters-surface.tsx",
        ),
        "filters-with-sheet: opt-in sheetFiltersSurface must retain sheet-filters-surface.tsx",
      ).toBeGreaterThan(0)
      expect(
        getRenderedLength(
          filtersWithSheet,
          "registry/shadcn/ui/foundation/responsive-drilldown.tsx",
        ),
        "filters-with-sheet: opt-in sheetFiltersSurface must retain responsive-drilldown.tsx",
      ).toBeGreaterThan(0)
    },
  )
})
