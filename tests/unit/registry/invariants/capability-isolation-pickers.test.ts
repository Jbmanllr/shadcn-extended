import { describe, expect, it } from "vitest"

import { getAssembledRegistryMap } from "../../../setup/registry-test-helpers"
import {
  ALL_CAPABILITY_ISOLATION_RULES,
  resolveTransitiveRegistryGraph,
  validateCapabilityIsolation,
} from "../../../../scripts/lib/capability-isolation.mjs"
import { validateManifestDependencySync } from "../../../../scripts/check-registry-invariants.mjs"
import {
  INTERNAL_UI_ITEMS,
  ROOT_DIR,
} from "../../../../scripts/lib/registry-scan.mjs"

describe(
  "capability-isolation transitive dependency rules (pickers & non-Sheet isolation)",
  { timeout: 15_000 },
  () => {
    it("enforces strict capability isolation on command-panel (forbidding cmdk, Radix, overlay surfaces, and selection-commit)", () => {
      const itemsByName = getAssembledRegistryMap()
      expect(ALL_CAPABILITY_ISOLATION_RULES).toHaveProperty("command-panel")

      const cmdGraph = resolveTransitiveRegistryGraph(
        "command-panel",
        itemsByName,
        ROOT_DIR,
      )
      expect(cmdGraph.found).toBe(true)
      expect(Array.from(cmdGraph.registryDependencies).sort()).toEqual([
        "dom-utils",
        "input-group",
        "kbd",
        "picker-value-utils",
        "react-utils",
        "runtime-primitives",
        "separator",
      ])

      for (const forbidden of [
        "button",
        "command",
        "dialog",
        "drawer",
        "sheet",
        "responsive-engine",
        "selection-commit",
        "use-input-capability",
      ]) {
        expect(cmdGraph.registryDependencies.has(forbidden)).toBe(false)
      }

      const poisonedCommandPanel = [
        {
          name: "command-panel",
          type: "registry:ui",
          dependencies: ["cmdk", "@radix-ui/react-dialog"],
          registryDependencies: [
            "dialog",
            "drawer",
            "sheet",
            "Jbmanllr/shadcn-extended/responsive-engine",
            "Jbmanllr/shadcn-extended/selection-commit",
            "Jbmanllr/shadcn-extended/use-input-capability",
          ],
          files: [],
        },
      ]

      const errors = validateCapabilityIsolation(poisonedCommandPanel)
      for (const forbidden of [
        "dialog",
        "drawer",
        "sheet",
        "responsive-engine",
        "selection-commit",
        "use-input-capability",
        "cmdk",
        "@radix-ui/",
      ]) {
        expect(
          errors.some(
            (e) => e.includes("command-panel") && e.includes(forbidden),
          ),
          `Expected command-panel isolation error for "${forbidden}"`,
        ).toBe(true)
      }
    })

    it("enforces zero-Sheet isolation across all 19 public UI components and zero-Drilldown on action-bar with negative controls", () => {
      const itemsByName = getAssembledRegistryMap()
      const allPublicUiComponents = [
        "action-bar",
        "adaptive",
        "alert-drawer",
        "breadcrumb-overflow-list",
        "by-input",
        "command-panel",
        "date-time-picker",
        "drawer-keyboard-shell",
        "drilldown",
        "extended-checkbox",
        "faceted-filter",
        "menu-list",
        "nav-entries",
        "nav-list",
        "navbar",
        "navigation-menu-overflow-list",
        "scroll-progress",
        "time-picker",
        "time-range-picker",
      ] as const
      expect(allPublicUiComponents).toHaveLength(19)

      for (const name of allPublicUiComponents) {
        const graph = resolveTransitiveRegistryGraph(
          name,
          itemsByName,
          ROOT_DIR,
        )
        expect(graph.found, `Missing ${name} in assembled registry`).toBe(true)
        expect(
          graph.registryDependencies.has("sheet"),
          `${name} must not transitively depend on "sheet"`,
        ).toBe(false)
      }

      const actionBarGraph = resolveTransitiveRegistryGraph(
        "action-bar",
        itemsByName,
        ROOT_DIR,
      )
      for (const forbidden of ["drilldown", "use-drilldown"]) {
        expect(
          actionBarGraph.registryDependencies.has(forbidden),
          `action-bar must not transitively depend on "${forbidden}"`,
        ).toBe(false)
      }

      // Negative controls: leaking sheet on ANY of the 19 public UI components
      // or drilldown/use-drilldown on ActionBar must fail loudly.
      const poisonedSheetLeak = allPublicUiComponents.map((name) => ({
        name,
        type: "registry:ui",
        dependencies: [],
        registryDependencies: ["sheet"],
        files: [],
      }))
      const sheetErrors = validateCapabilityIsolation(poisonedSheetLeak)
      for (const name of allPublicUiComponents) {
        expect(
          sheetErrors.some((e) => e.includes(name) && e.includes("sheet")),
          `Expected sheet isolation failure for ${name}`,
        ).toBe(true)
      }

      const poisonedDrilldownLeak = [
        {
          name: "action-bar",
          type: "registry:ui",
          dependencies: [],
          registryDependencies: [
            "Jbmanllr/shadcn-extended/drilldown",
            "Jbmanllr/shadcn-extended/use-drilldown",
          ],
          files: [],
        },
      ]
      const drilldownErrors = validateCapabilityIsolation(poisonedDrilldownLeak)
      for (const forbidden of ["drilldown", "use-drilldown"]) {
        expect(
          drilldownErrors.some(
            (e) => e.includes("action-bar") && e.includes(forbidden),
          ),
          `Expected ${forbidden} isolation failure for action-bar`,
        ).toBe(true)
      }
    })

    it("enforces zero-React pure RSC capability isolation on adaptive-handle", () => {
      const itemsByName = getAssembledRegistryMap()
      expect(ALL_CAPABILITY_ISOLATION_RULES).toHaveProperty("adaptive-handle")

      const handleGraph = resolveTransitiveRegistryGraph(
        "adaptive-handle",
        itemsByName,
        ROOT_DIR,
      )
      expect(handleGraph.found).toBe(true)
      expect(Array.from(handleGraph.registryDependencies)).toEqual([
        "runtime-primitives",
      ])
      expect(
        Array.from(handleGraph.transitiveDependencies).filter(
          (dep) => !dep.startsWith("@/"),
        ),
      ).toEqual([])

      const poisonedDirectReact = [
        {
          name: "adaptive-handle",
          type: "registry:lib",
          dependencies: [],
          registryDependencies: ["Jbmanllr/shadcn-extended/runtime-primitives"],
          files: [
            {
              path: "registry/core/lib/overlay/adaptive-handle.ts",
              content: [
                'import { useState } from "react"',
                "export const leak = useState",
              ].join("\n"),
            },
          ],
        },
        {
          name: "runtime-primitives",
          type: "registry:lib",
          dependencies: [],
          registryDependencies: [],
          files: [],
        },
      ]
      const directErrors = validateCapabilityIsolation(poisonedDirectReact)
      expect(
        directErrors.some(
          (e) => e.includes("adaptive-handle") && e.includes('"react"'),
        ),
        `Expected adaptive-handle isolation error for "react", got: ${directErrors.join("; ")}`,
      ).toBe(true)

      const poisonedTransitiveReactDom = [
        {
          name: "adaptive-handle",
          type: "registry:lib",
          dependencies: [],
          registryDependencies: ["Jbmanllr/shadcn-extended/runtime-primitives"],
          files: [],
        },
        {
          name: "runtime-primitives",
          type: "registry:lib",
          dependencies: [],
          registryDependencies: [],
          files: [
            {
              path: "registry/core/lib/runtime/runtime-primitives.ts",
              content: [
                'import { flushSync } from "react-dom"',
                "export const leak = flushSync",
              ].join("\n"),
            },
          ],
        },
      ]
      const transitiveErrors = validateCapabilityIsolation(
        poisonedTransitiveReactDom,
      )
      expect(
        transitiveErrors.some(
          (e) => e.includes("adaptive-handle") && e.includes('"react-dom"'),
        ),
        `Expected adaptive-handle isolation error for "react-dom", got: ${transitiveErrors.join("; ")}`,
      ).toBe(true)
    })

    it("verifies Tier 2 capability isolation across the full transitive registry graph", () => {
      const itemsByName = getAssembledRegistryMap()
      expect(validateCapabilityIsolation(itemsByName)).toEqual([])

      const facetedGraph = resolveTransitiveRegistryGraph(
        "faceted-filter",
        itemsByName,
        ROOT_DIR,
      )
      expect(facetedGraph.found).toBe(true)
      expect(facetedGraph.registryDependencies.has("facet-items")).toBe(true)
      expect(facetedGraph.registryDependencies.has("popover")).toBe(true)
      expect(facetedGraph.registryDependencies.has("drawer")).toBe(false)
      expect(facetedGraph.registryDependencies.has("sheet")).toBe(false)
      expect(facetedGraph.registryDependencies.has("responsive-engine")).toBe(
        false,
      )
      expect(facetedGraph.registryDependencies.has("selection-commit")).toBe(
        false,
      )
      expect(
        facetedGraph.registryDependencies.has("use-responsive-surface"),
      ).toBe(false)

      const scrollProgressDemo = itemsByName.get("scroll-progress-demo") as
        | {
            readonly categories?: readonly string[]
            readonly files?: ReadonlyArray<{ readonly target?: string }>
          }
        | undefined
      expect(scrollProgressDemo).toBeDefined()
      expect(scrollProgressDemo?.categories).toContain("demo")
      expect(scrollProgressDemo?.files?.[0]?.target).toBeUndefined()

      const leakyItems = [
        {
          name: "command-panel",
          dependencies: ["cmdk", "@radix-ui/react-dialog"],
          registryDependencies: ["Jbmanllr/shadcn-extended/selection-commit"],
        },
        {
          name: "faceted-filter",
          dependencies: [],
          registryDependencies: ["Jbmanllr/shadcn-extended/helper-a"],
        },
        {
          name: "helper-a",
          dependencies: [],
          registryDependencies: [
            "Jbmanllr/shadcn-extended/responsive-engine",
            "Jbmanllr/shadcn-extended/use-async-facet-items",
            "Jbmanllr/shadcn-extended/use-virtual-facet-list",
          ],
        },
      ]

      const errors = validateCapabilityIsolation(leakyItems)
      for (const [itemName, forbidden] of [
        ["faceted-filter", "responsive-engine"],
        ["faceted-filter", "use-async-facet-items"],
        ["faceted-filter", "use-virtual-facet-list"],
        ["command-panel", "selection-commit"],
        ["command-panel", "cmdk"],
        ["command-panel", "@radix-ui/"],
      ] as const) {
        expect(
          errors.some((e) => e.includes(itemName) && e.includes(forbidden)),
          `Expected ${itemName} isolation error for "${forbidden}"`,
        ).toBe(true)
      }

      const poisonedFacetedFilter = [
        {
          name: "faceted-filter",
          dependencies: ["@tanstack/react-query", "swr"],
          registryDependencies: [
            "drawer",
            "sheet",
            "Jbmanllr/shadcn-extended/responsive-engine",
            "Jbmanllr/shadcn-extended/selection-commit",
            "Jbmanllr/shadcn-extended/use-responsive-surface",
            "Jbmanllr/shadcn-extended/use-async-facet-items",
            "Jbmanllr/shadcn-extended/use-virtual-facet-list",
          ],
        },
      ]

      const ffErrors = validateCapabilityIsolation(poisonedFacetedFilter)
      for (const forbidden of [
        "drawer",
        "sheet",
        "responsive-engine",
        "selection-commit",
        "use-responsive-surface",
        "use-async-facet-items",
        "use-virtual-facet-list",
        "@tanstack/react-query",
        "swr",
      ]) {
        expect(
          ffErrors.some(
            (e) => e.includes("faceted-filter") && e.includes(forbidden),
          ),
          `Expected faceted-filter isolation error for "${forbidden}"`,
        ).toBe(true)
      }

      const virtualHookGraph = resolveTransitiveRegistryGraph(
        "use-virtual-facet-list",
        itemsByName,
        ROOT_DIR,
      )
      expect(virtualHookGraph.found).toBe(true)
      expect(Array.from(virtualHookGraph.registryDependencies).sort()).toEqual([
        "facet-items",
        "runtime-primitives",
      ])
      expect(
        virtualHookGraph.transitiveDependencies.has("@base-ui/react"),
      ).toBe(false)
      expect(virtualHookGraph.transitiveDependencies.has("lucide-react")).toBe(
        false,
      )

      const poisonedVirtualHook = [
        {
          name: "use-virtual-facet-list",
          type: "registry:hook",
          dependencies: ["@tanstack/react-virtual", "swr"],
          registryDependencies: [
            "Jbmanllr/shadcn-extended/facet-items",
            "Jbmanllr/shadcn-extended/use-async-facet-items",
            "Jbmanllr/shadcn-extended/faceted-filter",
            "Jbmanllr/shadcn-extended/responsive-engine",
            "Jbmanllr/shadcn-extended/custom-ui-widget",
          ],
          files: [
            {
              path: "registry/core/hooks/use-virtual-facet-list.ts",
              content: [
                'import { Combobox } from "@base-ui/react/combobox"',
                'import { Check } from "lucide-react"',
                "export { Combobox, Check }",
              ].join("\n"),
            },
          ],
        },
        {
          name: "custom-ui-widget",
          type: "registry:ui",
          dependencies: [],
          registryDependencies: [],
          files: [],
        },
      ]

      const virtualHookErrors = validateCapabilityIsolation(poisonedVirtualHook)
      for (const forbidden of [
        "faceted-filter",
        "responsive-engine",
        "use-async-facet-items",
        "custom-ui-widget",
        "@base-ui/react/combobox",
        "lucide-react",
        "@tanstack/react-virtual",
        "swr",
      ]) {
        expect(
          virtualHookErrors.some(
            (e) =>
              e.includes("use-virtual-facet-list") && e.includes(forbidden),
          ),
          `Expected capability isolation error for "${forbidden}"`,
        ).toBe(true)
      }

      const asyncHookGraph = resolveTransitiveRegistryGraph(
        "use-async-facet-items",
        itemsByName,
        ROOT_DIR,
      )
      expect(asyncHookGraph.found).toBe(true)
      expect(Array.from(asyncHookGraph.registryDependencies).sort()).toEqual([
        "facet-items",
        "react-utils",
        "runtime-primitives",
      ])
      expect(asyncHookGraph.transitiveDependencies.has("@base-ui/react")).toBe(
        false,
      )
      expect(asyncHookGraph.transitiveDependencies.has("lucide-react")).toBe(
        false,
      )

      const poisonedAsyncHook = [
        {
          name: "use-async-facet-items",
          type: "registry:hook",
          dependencies: ["@tanstack/react-query", "swr"],
          registryDependencies: [
            "Jbmanllr/shadcn-extended/facet-items",
            "Jbmanllr/shadcn-extended/use-virtual-facet-list",
            "Jbmanllr/shadcn-extended/faceted-filter",
            "Jbmanllr/shadcn-extended/selection-commit",
            "Jbmanllr/shadcn-extended/responsive-engine",
            "Jbmanllr/shadcn-extended/custom-ui-widget",
          ],
          files: [
            {
              path: "registry/core/hooks/use-async-facet-items.ts",
              content: [
                'import { Combobox } from "@base-ui/react/combobox"',
                'import { Search } from "lucide-react"',
                "export { Combobox, Search }",
              ].join("\n"),
            },
          ],
        },
        {
          name: "custom-ui-widget",
          type: "registry:ui",
          dependencies: [],
          registryDependencies: [],
          files: [],
        },
      ]

      const asyncHookErrors = validateCapabilityIsolation(poisonedAsyncHook)
      for (const forbidden of [
        "faceted-filter",
        "selection-commit",
        "use-virtual-facet-list",
        "responsive-engine",
        "custom-ui-widget",
        "@base-ui/react/combobox",
        "lucide-react",
        "@tanstack/react-query",
        "swr",
      ]) {
        expect(
          asyncHookErrors.some(
            (e) => e.includes("use-async-facet-items") && e.includes(forbidden),
          ),
          `Expected capability isolation error for "${forbidden}"`,
        ).toBe(true)
      }
    })

    it("registers the exact 10 kept internal UI items in INTERNAL_UI_ITEMS and unconditionally rejects cross-item non-entry internal UI imports", () => {
      const itemsByName = getAssembledRegistryMap()
      expect(Array.from(INTERNAL_UI_ITEMS).sort()).toEqual([
        "calendar-adapter",
        "date-time-picker-base",
        "nav-indicator-classes",
        "overflow-list",
        "picker-form-field",
        "picker-shell",
        "picker-tabs",
        "selection-commit",
        "time-picker-base",
        "time-range-picker-base",
      ])
      for (const retired of [
        "adaptive-picker-overlay",
        "date-picker-base",
        "drawer-surface",
        "responsive-drilldown",
        "responsive-picker-frame",
        "sheet-filters-surface",
        "sheet-surface",
        "dialog-surface",
        "popover-surface",
        "alert-drawer-surface",
        "responsive-picker-shell",
        "responsive-overlay",
      ]) {
        expect(INTERNAL_UI_ITEMS.has(retired)).toBe(false)
      }

      const nonEntryErrors = validateManifestDependencySync([
        {
          name: "faceted-filter",
          type: "registry:ui",
          files: [
            {
              path: "registry/shadcn/ui/pickers/facets/faceted-filter.tsx",
              content: "export const FacetedFilter = () => null\n",
            },
            {
              path: "registry/shadcn/ui/pickers/facets/faceted-filter-core.tsx",
              content: "export const coreHelper = 1\n",
            },
          ],
          dependencies: [],
          registryDependencies: [],
        },
        {
          name: "consumer-ui",
          type: "registry:ui",
          files: [
            {
              path: "registry/shadcn/ui/pickers/consumer-ui.tsx",
              content:
                'import { coreHelper } from "@/components/ui/shadcn-extended/faceted-filter-core"\nexport { coreHelper }\n',
            },
          ],
          dependencies: [],
          registryDependencies: ["Jbmanllr/shadcn-extended/faceted-filter"],
        },
      ])
      expect(
        nonEntryErrors.some((e) =>
          e.includes(
            'imports non-entry internal UI module "@/components/ui/shadcn-extended/faceted-filter-core"',
          ),
        ),
        `Expected unconditional non-entry internal UI rejection, got: ${nonEntryErrors.join("; ")}`,
      ).toBe(true)

      const pickerShellGraph = resolveTransitiveRegistryGraph(
        "picker-shell",
        itemsByName,
        ROOT_DIR,
      )
      expect(pickerShellGraph.found).toBe(true)
      for (const forbidden of [
        "drawer",
        "sheet",
        "tabs",
        "calendar",
        "responsive-engine",
        "responsive-config",
        "input-capability-context",
      ]) {
        expect(pickerShellGraph.registryDependencies.has(forbidden)).toBe(false)
      }

      for (const nonResponsivePicker of [
        "selection-commit",
        "time-picker-base",
        "time-picker",
        "time-range-picker-base",
        "time-range-picker",
      ] as const) {
        const graph = resolveTransitiveRegistryGraph(
          nonResponsivePicker,
          itemsByName,
          ROOT_DIR,
        )
        expect(graph.found).toBe(true)
        expect(graph.registryDependencies.has("responsive-engine")).toBe(false)
        expect(graph.registryDependencies.has("responsive-config")).toBe(false)
        expect(graph.registryDependencies.has("input-capability-context")).toBe(
          false,
        )
      }

      const pickerTabsGraph = resolveTransitiveRegistryGraph(
        "picker-tabs",
        itemsByName,
        ROOT_DIR,
      )
      expect(pickerTabsGraph.found).toBe(true)
      expect(Array.from(pickerTabsGraph.registryDependencies).sort()).toEqual([
        "react-utils",
        "tabs",
      ])

      expect(itemsByName.has("responsive-picker-shell")).toBe(false)

      const timePickerGraph = resolveTransitiveRegistryGraph(
        "time-picker",
        itemsByName,
        ROOT_DIR,
      )
      expect(timePickerGraph.found).toBe(true)
      expect(timePickerGraph.registryDependencies.has("time-picker-base")).toBe(
        true,
      )
      expect(timePickerGraph.registryDependencies.has("picker-shell")).toBe(
        true,
      )
      for (const forbidden of [
        "tabs",
        "picker-tabs",
        "calendar",
        "drawer",
        "sheet",
        "responsive-engine",
      ]) {
        expect(timePickerGraph.registryDependencies.has(forbidden)).toBe(false)
      }
      for (const forbiddenPkg of ["date-fns", "react-day-picker"]) {
        expect(
          Array.from(timePickerGraph.transitiveDependencies).some(
            (dep) => dep === forbiddenPkg || dep.startsWith(`${forbiddenPkg}/`),
          ),
        ).toBe(false)
      }

      const poisonedTimePicker = [
        {
          name: "time-picker",
          type: "registry:ui",
          dependencies: ["date-fns", "react-day-picker"],
          registryDependencies: [
            "tabs",
            "Jbmanllr/shadcn-extended/picker-tabs",
            "calendar",
          ],
          files: [],
        },
      ]
      const tpErrors = validateCapabilityIsolation(poisonedTimePicker)
      for (const forbidden of [
        "tabs",
        "picker-tabs",
        "calendar",
        "date-fns",
        "react-day-picker",
      ]) {
        expect(
          tpErrors.some(
            (e) => e.includes("time-picker") && e.includes(forbidden),
          ),
          `Expected time-picker isolation error for "${forbidden}"`,
        ).toBe(true)
      }

      const timeRangePickerGraph = resolveTransitiveRegistryGraph(
        "time-range-picker",
        itemsByName,
        ROOT_DIR,
      )
      expect(timeRangePickerGraph.found).toBe(true)
      for (const expectedDep of [
        "time-range-picker-base",
        "picker-shell",
        "picker-tabs",
        "tabs",
      ]) {
        expect(timeRangePickerGraph.registryDependencies.has(expectedDep)).toBe(
          true,
        )
      }
      for (const forbidden of [
        "calendar",
        "drawer",
        "sheet",
        "responsive-engine",
      ]) {
        expect(timeRangePickerGraph.registryDependencies.has(forbidden)).toBe(
          false,
        )
      }
      for (const forbiddenPkg of ["date-fns", "react-day-picker"]) {
        expect(
          Array.from(timeRangePickerGraph.transitiveDependencies).some(
            (dep) => dep === forbiddenPkg || dep.startsWith(`${forbiddenPkg}/`),
          ),
        ).toBe(false)
      }

      const poisonedTimeRangePicker = [
        {
          name: "time-range-picker",
          type: "registry:ui",
          dependencies: ["date-fns", "react-day-picker"],
          registryDependencies: ["calendar"],
          files: [],
        },
      ]
      const trpErrors = validateCapabilityIsolation(poisonedTimeRangePicker)
      for (const forbidden of ["calendar", "date-fns", "react-day-picker"]) {
        expect(
          trpErrors.some(
            (e) => e.includes("time-range-picker") && e.includes(forbidden),
          ),
          `Expected time-range-picker isolation error for "${forbidden}"`,
        ).toBe(true)
      }
    })

    it("enforces strict capability isolation on calendar-date-helpers and calendar-adapter (INTERNAL_UI_ITEMS)", () => {
      const itemsByName = getAssembledRegistryMap()
      expect(INTERNAL_UI_ITEMS.has("calendar-adapter")).toBe(true)
      expect(ALL_CAPABILITY_ISOLATION_RULES).toHaveProperty(
        "calendar-date-helpers",
      )
      expect(ALL_CAPABILITY_ISOLATION_RULES).toHaveProperty("calendar-adapter")

      const calDateHelpersGraph = resolveTransitiveRegistryGraph(
        "calendar-date-helpers",
        itemsByName,
        ROOT_DIR,
      )
      expect(calDateHelpersGraph.found).toBe(true)
      expect(
        Array.from(calDateHelpersGraph.registryDependencies).sort(),
      ).toEqual(["runtime-primitives"])
      expect(
        Array.from(calDateHelpersGraph.directDependencies).some(
          (dep) => dep === "date-fns" || dep.startsWith("date-fns/"),
        ),
      ).toBe(false)
      expect(
        Array.from(calDateHelpersGraph.transitiveDependencies).some(
          (dep) => dep === "date-fns" || dep.startsWith("date-fns/"),
        ),
      ).toBe(false)

      const calAdapterGraph = resolveTransitiveRegistryGraph(
        "calendar-adapter",
        itemsByName,
        ROOT_DIR,
      )
      expect(calAdapterGraph.found).toBe(true)
      expect(Array.from(calAdapterGraph.registryDependencies).sort()).toEqual([
        "button",
        "calendar",
        "calendar-date-helpers",
        "react-utils",
        "runtime-primitives",
      ])

      const poisonedCalendarItems = [
        {
          name: "calendar-date-helpers",
          type: "registry:lib",
          dependencies: ["lucide-react", "date-fns"],
          registryDependencies: [
            "Jbmanllr/shadcn-extended/responsive-engine",
            "Jbmanllr/shadcn-extended/calendar-adapter",
            "drawer",
            "calendar",
            "button",
            "tabs",
          ],
          files: [
            {
              path: "registry/core/lib/pickers/calendar-date-helpers.ts",
              content:
                'import { startOfDay } from "date-fns/startOfDay"\nexport { startOfDay }',
            },
          ],
        },
        {
          name: "calendar-adapter",
          type: "registry:ui",
          dependencies: ["vaul"],
          registryDependencies: [
            "calendar",
            "button",
            "drawer",
            "sheet",
            "popover",
            "Jbmanllr/shadcn-extended/responsive-engine",
            "Jbmanllr/shadcn-extended/selection-commit",
            "Jbmanllr/shadcn-extended/picker-shell",
            "Jbmanllr/shadcn-extended/picker-tabs",
            "Jbmanllr/shadcn-extended/use-input-capability",
          ],
          files: [],
        },
      ]

      const errors = validateCapabilityIsolation(poisonedCalendarItems)
      for (const [itemName, forbidden] of [
        ["calendar-date-helpers", "responsive-engine"],
        ["calendar-date-helpers", "calendar-adapter"],
        ["calendar-date-helpers", "drawer"],
        ["calendar-date-helpers", "calendar"],
        ["calendar-date-helpers", "button"],
        ["calendar-date-helpers", "tabs"],
        ["calendar-date-helpers", "lucide-react"],
        ["calendar-date-helpers", "date-fns"],
        ["calendar-date-helpers", "date-fns/startOfDay"],
        ["calendar-adapter", "drawer"],
        ["calendar-adapter", "sheet"],
        ["calendar-adapter", "popover"],
        ["calendar-adapter", "responsive-engine"],
        ["calendar-adapter", "selection-commit"],
        ["calendar-adapter", "picker-shell"],
        ["calendar-adapter", "picker-tabs"],
        ["calendar-adapter", "use-input-capability"],
        ["calendar-adapter", "vaul"],
      ] as const) {
        expect(
          errors.some((e) => e.includes(itemName) && e.includes(forbidden)),
          `Expected ${itemName} isolation error for "${forbidden}"`,
        ).toBe(true)
      }
    })

    it("enforces strict capability isolation and INTERNAL_UI_ITEMS registration on date-time-picker-base", () => {
      const itemsByName = getAssembledRegistryMap()
      expect(INTERNAL_UI_ITEMS.has("date-time-picker-base")).toBe(true)
      expect(ALL_CAPABILITY_ISOLATION_RULES).toHaveProperty(
        "date-time-picker-base",
      )

      const dtpBaseGraph = resolveTransitiveRegistryGraph(
        "date-time-picker-base",
        itemsByName,
        ROOT_DIR,
      )
      expect(dtpBaseGraph.found).toBe(true)
      expect(Array.from(dtpBaseGraph.registryDependencies).sort()).toEqual([
        "button",
        "calendar",
        "calendar-adapter",
        "calendar-date-helpers",
        "dom-utils",
        "input",
        "input-group",
        "picker-form-field",
        "picker-roving-navigation",
        "picker-shell",
        "popover",
        "react-utils",
        "roving-core",
        "runtime-primitives",
        "selection-commit",
        "selection-commit-core",
        "time-picker-base",
      ])

      for (const forbidden of [
        "drawer",
        "sheet",
        "tabs",
        "picker-tabs",
        "responsive-engine",
        "responsive-config",
        "input-capability-context",
        "use-responsive-surface",
        "use-input-capability",
      ]) {
        expect(dtpBaseGraph.registryDependencies.has(forbidden)).toBe(false)
      }

      const poisonedDateTimeBase = [
        {
          name: "date-time-picker-base",
          type: "registry:ui",
          dependencies: ["vaul"],
          registryDependencies: [
            "drawer",
            "sheet",
            "tabs",
            "Jbmanllr/shadcn-extended/picker-tabs",
            "Jbmanllr/shadcn-extended/use-input-capability",
          ],
          files: [],
        },
      ]

      const errors = validateCapabilityIsolation(poisonedDateTimeBase)
      for (const forbidden of [
        "drawer",
        "sheet",
        "tabs",
        "picker-tabs",
        "use-input-capability",
        "vaul",
      ]) {
        expect(
          errors.some(
            (e) => e.includes("date-time-picker-base") && e.includes(forbidden),
          ),
          `Expected date-time-picker-base isolation error for "${forbidden}"`,
        ).toBe(true)
      }
    })

    it("locks public date-time-picker to its exact closed allowedTransitiveRegistryDeps and forbids responsive/tab/date-picker runtimes", () => {
      const itemsByName = getAssembledRegistryMap()
      expect(INTERNAL_UI_ITEMS.has("date-time-picker")).toBe(false)
      expect(ALL_CAPABILITY_ISOLATION_RULES).toHaveProperty("date-time-picker")

      expect(
        validateCapabilityIsolation(itemsByName, {
          rootDir: ROOT_DIR,
          strictRuleKeys: true,
        }),
      ).toEqual([])

      const dtpGraph = resolveTransitiveRegistryGraph(
        "date-time-picker",
        itemsByName,
        ROOT_DIR,
      )
      expect(dtpGraph.found).toBe(true)
      expect(Array.from(dtpGraph.registryDependencies).sort()).toEqual([
        "button",
        "calendar",
        "calendar-adapter",
        "calendar-date-helpers",
        "date-time-picker-base",
        "dom-utils",
        "input",
        "input-group",
        "picker-form-field",
        "picker-roving-navigation",
        "picker-shell",
        "popover",
        "react-utils",
        "roving-core",
        "runtime-primitives",
        "selection-commit",
        "selection-commit-core",
        "time-picker-base",
      ])

      const forbiddenDeps = [
        "drawer",
        "sheet",
        "responsive-engine",
        "responsive-config",
        "input-capability-context",
        "picker-tabs",
        "tabs",
        "use-responsive-surface",
        "use-input-capability",
      ] as const
      for (const forbidden of forbiddenDeps) {
        expect(dtpGraph.registryDependencies.has(forbidden)).toBe(false)
      }

      const poisonedDateTimePicker = [
        {
          name: "date-time-picker",
          type: "registry:ui",
          dependencies: ["vaul", "@radix-ui/react-popover"],
          registryDependencies: [
            "drawer",
            "sheet",
            "tabs",
            "Jbmanllr/shadcn-extended/responsive-engine",
            "Jbmanllr/shadcn-extended/responsive-config",
            "Jbmanllr/shadcn-extended/input-capability-context",
            "Jbmanllr/shadcn-extended/picker-tabs",
            "Jbmanllr/shadcn-extended/use-responsive-surface",
            "Jbmanllr/shadcn-extended/use-input-capability",
          ],
          files: [],
        },
      ]

      const errors = validateCapabilityIsolation(poisonedDateTimePicker)
      for (const forbidden of [
        ...forbiddenDeps,
        "vaul",
        "@radix-ui/react-popover",
      ]) {
        expect(
          errors.some(
            (e) => e.includes("date-time-picker") && e.includes(forbidden),
          ),
          `Expected date-time-picker isolation error for "${forbidden}"`,
        ).toBe(true)
      }
    })
  },
)
