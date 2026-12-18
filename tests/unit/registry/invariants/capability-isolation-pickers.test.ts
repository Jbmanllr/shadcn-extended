import { describe, expect, it } from "vitest"

import { getAssembledRegistryMap } from "../../../setup/registry-test-helpers"
import {
  ALL_CAPABILITY_ISOLATION_RULES,
  validateCapabilityIsolation,
} from "../../../../scripts/lib/capability-isolation.mjs"
import { validateManifestDependencySync } from "../../../../scripts/check-registry-invariants.mjs"
import {
  INTERNAL_UI_ITEMS,
  ROOT_DIR,
  readRegistryFileSpecifiers,
  resolveTransitiveRegistryGraph,
} from "../../../../scripts/lib/registry-scan.mjs"

describe(
  "capability-isolation transitive dependency rules (pickers & non-Sheet isolation)",
  { timeout: 15_000 },
  () => {
    it("enforces strict capability isolation on command-panel (forbidding cmdk, Radix, overlay surfaces, and temporal-picker)", () => {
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
        "react-utils",
        "runtime-primitives",
        "separator",
      ])

      for (const forbidden of [
        "button",
        "command",
        "dialog",
        "drawer",
        "picker-value-utils",
        "sheet",
        "responsive-engine",
        "temporal-picker",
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
            "Jbmanllr/shadcn-extended/temporal-picker",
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
        "temporal-picker",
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

    it("enforces zero-Sheet isolation across all public UI components and zero-Drilldown on action-bar with negative controls", () => {
      const itemsByName = getAssembledRegistryMap()
      const allPublicUiComponents = [
        "action-bar",
        "adaptive",
        "alert-drawer",
        "breadcrumb-overflow-list",
        "by-input",
        "command-panel",
        "container",
        "corner-marks",
        "date-time-picker",
        "date-picker",
        "date-range-picker",
        "date-field",
        "time-field",
        "drawer-keyboard-shell",
        "drilldown",
        "extended-checkbox",
        "faceted-filter",
        "grid",
        "grid-intersections",
        "menu-list",
        "nav-entries",
        "nav-list",
        "navbar",
        "navigation-menu-overflow-list",
        "scroll-progress",
        "section",
        "time-picker",
        "time-range-picker",
      ] as const
      expect(allPublicUiComponents).toHaveLength(28)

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
      expect(
        facetedGraph.transitiveDependencies.has("@tanstack/react-virtual"),
      ).toBe(false)
      expect(facetedGraph.registryDependencies.has("facet-items")).toBe(true)
      expect(facetedGraph.registryDependencies.has("popover")).toBe(true)
      expect(facetedGraph.registryDependencies.has("drawer")).toBe(false)
      expect(facetedGraph.registryDependencies.has("sheet")).toBe(false)
      expect(facetedGraph.registryDependencies.has("responsive-engine")).toBe(
        false,
      )
      expect(facetedGraph.registryDependencies.has("temporal-picker")).toBe(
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
          registryDependencies: ["Jbmanllr/shadcn-extended/temporal-picker"],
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
        ["command-panel", "temporal-picker"],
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
            "Jbmanllr/shadcn-extended/temporal-picker",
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
        "temporal-picker",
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
      expect(
        virtualHookGraph.transitiveDependencies.has("@tanstack/react-virtual"),
      ).toBe(true)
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
          dependencies: [
            "@tanstack/react-virtual",
            "@tanstack/react-query",
            "swr",
          ],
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
      expect(
        virtualHookErrors.some((e) => e.includes("@tanstack/react-virtual")),
      ).toBe(false)
      for (const forbidden of [
        "faceted-filter",
        "responsive-engine",
        "use-async-facet-items",
        "custom-ui-widget",
        "@base-ui/react/combobox",
        "lucide-react",
        "@tanstack/react-query",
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
      expect(
        asyncHookGraph.transitiveDependencies.has("@tanstack/react-virtual"),
      ).toBe(false)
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
            "Jbmanllr/shadcn-extended/temporal-picker",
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
        "temporal-picker",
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

    it("registers the exact 5 kept internal UI items in INTERNAL_UI_ITEMS and unconditionally rejects cross-item non-entry internal UI imports", () => {
      const itemsByName = getAssembledRegistryMap()
      expect(Array.from(INTERNAL_UI_ITEMS).sort()).toEqual([
        "calendar-adapter",
        "overflow-list",
        "temporal-picker",
        "temporal-segments",
        "time-picker-base",
      ])
      for (const retired of [
        "adaptive-picker-overlay",
        "date-picker-base",
        "date-time-picker-base",
        "drawer-surface",
        "nav-indicator-classes",
        "picker-form-field",
        "picker-shell",
        "responsive-drilldown",
        "responsive-picker-frame",
        "selection-commit",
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

      const temporalPickerGraph = resolveTransitiveRegistryGraph(
        "temporal-picker",
        itemsByName,
        ROOT_DIR,
      )
      expect(temporalPickerGraph.found).toBe(true)
      for (const forbidden of [
        "drawer",
        "sheet",
        "tabs",
        "calendar",
        "responsive-engine",
        "responsive-config",
        "input-capability-context",
      ]) {
        expect(temporalPickerGraph.registryDependencies.has(forbidden)).toBe(
          false,
        )
      }

      for (const nonResponsivePicker of [
        "temporal-picker",
        "time-picker-base",
        "time-picker",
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

      for (const retired of [
        "picker-tabs",
        "picker-roving-navigation",
        "calendar-date-helpers",
        "time-range-picker-base",
        "selection-commit",
        "selection-commit-core",
        "picker-form-field",
        "picker-shell",
      ]) {
        expect(itemsByName.has(retired)).toBe(false)
      }
    })

    it.each([
      "date-field",
      "time-field",
      "date-picker",
      "time-picker",
      "date-range-picker",
      "time-range-picker",
      "date-time-picker",
    ])(
      "isolates %s from stock calendars, tabs and adaptive surfaces",
      (name) => {
        const graph = resolveTransitiveRegistryGraph(
          name,
          getAssembledRegistryMap(),
          ROOT_DIR,
        )
        expect(graph.found).toBe(true)
        const dependencies = graph.registryDependencies
        expect(dependencies.has("temporal-segments")).toBe(true)
        expect(graph.transitiveDependencies.has("@base-ui/react")).toBe(true)
        expect(graph.transitiveDependencies.has("react-aria-components")).toBe(
          true,
        )
        expect(dependencies.has("temporal-picker")).toBe(
          name.endsWith("picker"),
        )
        expect(dependencies.has("calendar-adapter")).toBe(
          name.startsWith("date-") && name.endsWith("picker"),
        )
        expect(dependencies.has("time-picker-base")).toBe(
          name.includes("time") && name.endsWith("picker"),
        )
        expect(
          graph.transitiveDependencies.has("@internationalized/date"),
        ).toBe(true)
        for (const forbidden of [
          "tabs",
          "calendar",
          "drawer",
          "sheet",
          "responsive-engine",
          "input-capability-context",
        ]) {
          expect(dependencies.has(forbidden)).toBe(false)
        }
        const errors = validateCapabilityIsolation([
          {
            name,
            type: "registry:ui",
            files: [],
            registryDependencies: [
              "tabs",
              "calendar",
              "drawer",
              "sheet",
              "Jbmanllr/shadcn-extended/responsive-engine",
            ],
            dependencies: [
              "vaul",
              "@radix-ui/react-popover",
              "date-fns",
              "react-day-picker",
            ],
          },
        ])
        for (const forbidden of [
          "tabs",
          "calendar",
          "drawer",
          "sheet",
          "responsive-engine",
          "vaul",
          "@radix-ui/react-popover",
          "date-fns",
          "react-day-picker",
        ]) {
          expect(
            errors.some((message) => message.includes(forbidden)),
            forbidden,
          ).toBe(true)
        }
      },
    )

    it("keeps date-time arithmetic independent of UI and calendar rendering", () => {
      const itemsByName = getAssembledRegistryMap()
      expect(itemsByName.has("date-time-picker-base")).toBe(false)
      const dateTimePickerItem = itemsByName.get("date-time-picker")
      const dateTimePickerFiles = Array.isArray(dateTimePickerItem?.files)
        ? dateTimePickerItem.files
        : []
      expect(
        dateTimePickerFiles.some(
          (file: unknown) =>
            typeof file === "object" &&
            file !== null &&
            "path" in file &&
            file.path ===
              "registry/shadcn/ui/pickers/datetime/date-time-picker-base.ts",
        ),
      ).toBe(true)
      expect(
        readRegistryFileSpecifiers(
          {
            path: "registry/shadcn/ui/pickers/datetime/date-time-picker-base.ts",
          },
          { rootDir: ROOT_DIR },
        ),
      ).toEqual(["@internationalized/date"])
      const calendar = resolveTransitiveRegistryGraph(
        "calendar-adapter",
        getAssembledRegistryMap(),
        ROOT_DIR,
      )
      expect(calendar.found).toBe(true)
      expect(calendar.registryDependencies.has("button")).toBe(true)
      expect(calendar.registryDependencies.has("popover")).toBe(false)
      expect(calendar.registryDependencies.has("time-picker-base")).toBe(false)
    })

    it("rejects react-aria-components, @internationalized/date, and forbidden packages in command-panel and faceted-filter", () => {
      const errors = validateCapabilityIsolation([
        {
          name: "command-panel",
          type: "registry:ui",
          files: [],
          dependencies: [
            "react-aria-components",
            "@internationalized/date",
            "vaul",
            "framer-motion",
          ],
          registryDependencies: [],
        },
        {
          name: "faceted-filter",
          type: "registry:ui",
          files: [],
          dependencies: ["react-aria-components", "@internationalized/date"],
          registryDependencies: [],
        },
      ])
      for (const pkg of [
        "react-aria-components",
        "@internationalized/date",
        "vaul",
        "framer-motion",
      ]) {
        expect(
          errors.some((e) => e.includes('"command-panel"') && e.includes(pkg)),
          `Expected command-panel violation for ${pkg}`,
        ).toBe(true)
      }
      for (const pkg of ["react-aria-components", "@internationalized/date"]) {
        expect(
          errors.some((e) => e.includes('"faceted-filter"') && e.includes(pkg)),
          `Expected faceted-filter violation for ${pkg}`,
        ).toBe(true)
      }
    })
  },
)
