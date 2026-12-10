import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { getAssembledRegistryMap } from "../../../setup/registry-test-helpers"
import { assembleRegistryObject } from "../../../../scripts/build-registry.mjs"
import {
  ALL_CAPABILITY_ISOLATION_RULES,
  resolveTransitiveRegistryGraph,
  TIER1_CAPABILITY_ISOLATION_RULES,
  validateCapabilityIsolation,
} from "../../../../scripts/lib/capability-isolation.mjs"
import {
  INTERNAL_UI_ITEMS,
  ROOT_DIR,
} from "../../../../scripts/lib/registry-scan.mjs"

describe(
  "capability-isolation transitive dependency rules",
  { timeout: 15_000 },
  () => {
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
      expect(facetedGraph.registryDependencies.has("responsive-overlay")).toBe(
        false,
      )
      expect(facetedGraph.registryDependencies.has("selection-commit")).toBe(
        false,
      )
      expect(
        facetedGraph.registryDependencies.has("responsive-filters-context"),
      ).toBe(false)

      const filtersContextGraph = resolveTransitiveRegistryGraph(
        "responsive-filters-context",
        itemsByName,
        ROOT_DIR,
      )
      expect(filtersContextGraph.found).toBe(true)
      expect(
        filtersContextGraph.registryDependencies.has("selection-commit-core"),
      ).toBe(true)
      expect(
        filtersContextGraph.registryDependencies.has("responsive-engine"),
      ).toBe(false)
      expect(
        filtersContextGraph.registryDependencies.has("selection-commit"),
      ).toBe(false)
      expect(filtersContextGraph.registryDependencies.has("button")).toBe(false)
      expect(filtersContextGraph.transitiveDependencies.has("cn")).toBe(false)

      const scrollProgressDemo = itemsByName.get("scroll-progress-demo") as
        | {
            readonly categories?: readonly string[]
            readonly files?: ReadonlyArray<{ readonly target?: string }>
          }
        | undefined
      expect(scrollProgressDemo).toBeDefined()
      expect(scrollProgressDemo?.categories).toContain("demo")
      expect(scrollProgressDemo?.files?.[0]?.target).toBeUndefined()

      const responsiveFacetedGraph = resolveTransitiveRegistryGraph(
        "adaptive-faceted-filter",
        itemsByName,
        ROOT_DIR,
      )
      expect(responsiveFacetedGraph.found).toBe(true)
      expect(
        responsiveFacetedGraph.registryDependencies.has("faceted-filter"),
      ).toBe(true)
      expect(
        responsiveFacetedGraph.registryDependencies.has(
          "use-async-facet-items",
        ),
      ).toBe(false)
      expect(
        responsiveFacetedGraph.registryDependencies.has(
          "use-virtual-facet-list",
        ),
      ).toBe(false)

      const responsiveFiltersGraph = resolveTransitiveRegistryGraph(
        "adaptive-filters",
        itemsByName,
        ROOT_DIR,
      )
      expect(responsiveFiltersGraph.found).toBe(true)
      expect(
        responsiveFiltersGraph.registryDependencies.has("responsive-drilldown"),
      ).toBe(false)
      expect(responsiveFiltersGraph.registryDependencies.has("sheet")).toBe(
        false,
      )
      expect(
        responsiveFiltersGraph.registryDependencies.has(
          "responsive-action-sheet",
        ),
      ).toBe(false)

      const leakyItems = [
        {
          name: "adaptive-filters",
          dependencies: [],
          registryDependencies: ["Jbmanllr/systheme/responsive-action-sheet"],
        },
        {
          name: "adaptive-faceted-filter",
          dependencies: [],
          registryDependencies: ["Jbmanllr/systheme/helper-a"],
        },
        {
          name: "helper-a",
          dependencies: [],
          registryDependencies: [
            "Jbmanllr/systheme/adaptive-filters",
            "Jbmanllr/systheme/responsive-action-sheet",
            "Jbmanllr/systheme/command-panel",
            "Jbmanllr/systheme/use-async-facet-items",
            "Jbmanllr/systheme/use-virtual-facet-list",
          ],
        },
        {
          name: "command-panel",
          dependencies: ["cmdk", "@radix-ui/react-dialog"],
          registryDependencies: ["Jbmanllr/systheme/selection-commit"],
        },
      ]

      const errors = validateCapabilityIsolation(leakyItems)
      for (const [itemName, forbidden] of [
        ["adaptive-filters", "responsive-action-sheet"],
        ["adaptive-faceted-filter", "adaptive-filters"],
        ["adaptive-faceted-filter", "responsive-action-sheet"],
        ["adaptive-faceted-filter", "command-panel"],
        ["adaptive-faceted-filter", "use-async-facet-items"],
        ["adaptive-faceted-filter", "use-virtual-facet-list"],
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
            "Jbmanllr/systheme/responsive-overlay",
            "Jbmanllr/systheme/selection-commit",
            "Jbmanllr/systheme/responsive-filters-context",
            "Jbmanllr/systheme/use-async-facet-items",
            "Jbmanllr/systheme/use-virtual-facet-list",
          ],
        },
      ]

      const ffErrors = validateCapabilityIsolation(poisonedFacetedFilter)
      for (const forbidden of [
        "drawer",
        "sheet",
        "responsive-overlay",
        "selection-commit",
        "responsive-filters-context",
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
            "Jbmanllr/systheme/facet-items",
            "Jbmanllr/systheme/use-async-facet-items",
            "Jbmanllr/systheme/faceted-filter",
            "Jbmanllr/systheme/adaptive-faceted-filter",
            "Jbmanllr/systheme/custom-ui-widget",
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
        "adaptive-faceted-filter",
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
            "Jbmanllr/systheme/facet-items",
            "Jbmanllr/systheme/use-virtual-facet-list",
            "Jbmanllr/systheme/faceted-filter",
            "Jbmanllr/systheme/adaptive-faceted-filter",
            "Jbmanllr/systheme/responsive-overlay",
            "Jbmanllr/systheme/custom-ui-widget",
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
        "adaptive-faceted-filter",
        "use-virtual-facet-list",
        "responsive-overlay",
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

    it("enforces zero-dependency capability isolation on bar-retraction-lock-context", () => {
      const itemsByName = getAssembledRegistryMap()

      const lockGraph = resolveTransitiveRegistryGraph(
        "bar-retraction-lock-context",
        itemsByName,
        ROOT_DIR,
      )
      expect(lockGraph.found).toBe(true)
      expect(Array.from(lockGraph.registryDependencies)).toEqual([])
      expect(Array.from(lockGraph.transitiveDependencies)).toEqual(["react"])
      expect(
        validateCapabilityIsolation(itemsByName, {
          rootDir: ROOT_DIR,
          strictRuleKeys: true,
        }),
      ).toEqual([])

      const poisonedLockItems = [
        {
          name: "bar-retraction-lock-context",
          type: "registry:lib",
          dependencies: ["cn", "lucide-react@^1.0.0"],
          devDependencies: ["clsx"],
          registryDependencies: [
            "drawer",
            "Jbmanllr/systheme/responsive-engine",
          ],
          files: [
            {
              path: "registry/core/lib/navigation/bar-retraction-lock-context.ts",
              content: [
                'import { createContext } from "react"',
                'import { flushSync } from "react-dom"',
                'import { useRender } from "@base-ui/react/use-render"',
                'import { FiLock } from "react-icons/fi"',
                "export { createContext, flushSync, useRender, FiLock }",
              ].join("\n"),
            },
          ],
        },
      ]

      const errors = validateCapabilityIsolation(poisonedLockItems)
      for (const forbidden of [
        "drawer",
        "responsive-engine",
        "cn",
        "lucide-react@^1.0.0",
        "clsx",
        "@base-ui/react/use-render",
        "react-icons/fi",
      ]) {
        expect(
          errors.some(
            (e) =>
              e.includes("bar-retraction-lock-context") &&
              e.includes(forbidden),
          ),
          `Expected bar-retraction-lock-context isolation error for "${forbidden}"`,
        ).toBe(true)
      }

      const cleanWithReactAndInternalAlias = [
        {
          name: "custom-zero-dep-hook",
          type: "registry:hook",
          dependencies: [],
          registryDependencies: [],
          files: [
            {
              path: "registry/core/hooks/custom-zero-dep-hook.ts",
              content: [
                'import { useEffect } from "react"',
                'import { jsx } from "react/jsx-runtime"',
                'import { createPortal } from "react-dom"',
                'import { createRoot } from "react-dom/client"',
                'import { helper } from "@/lib/bundled-helper"',
                "export { useEffect, jsx, createPortal, createRoot, helper }",
              ].join("\n"),
            },
          ],
        },
      ]

      expect(
        validateCapabilityIsolation(cleanWithReactAndInternalAlias, {
          rules: {
            "custom-zero-dep-hook": {
              forbidAllRegistryDeps: true,
              forbidAllNonReactPackages: true,
            },
          },
        }),
      ).toEqual([])
    })

    it("enforces Tier 3 capability isolation for use-scroll-state, use-nav-indicator, navbar, and Tier 1 nav-list", () => {
      const itemsByName = getAssembledRegistryMap()
      expect(itemsByName.size).toBe(assembleRegistryObject().items.length)

      const scrollGraph = resolveTransitiveRegistryGraph(
        "use-scroll-state",
        itemsByName,
        ROOT_DIR,
      )
      expect(scrollGraph.found).toBe(true)
      expect(Array.from(scrollGraph.registryDependencies)).toEqual([])
      expect(
        Array.from(scrollGraph.transitiveDependencies).filter(
          (dep) => !dep.startsWith("@/"),
        ),
      ).toEqual(["react"])

      const indicatorGraph = resolveTransitiveRegistryGraph(
        "use-nav-indicator",
        itemsByName,
        ROOT_DIR,
      )
      expect(indicatorGraph.found).toBe(true)
      expect(Array.from(indicatorGraph.registryDependencies)).toEqual([])
      expect(
        Array.from(indicatorGraph.transitiveDependencies).filter(
          (dep) => !dep.startsWith("@/"),
        ),
      ).toEqual(["react"])

      expect(INTERNAL_UI_ITEMS.has("nav-indicator-classes")).toBe(true)

      const indicatorClassesGraph = resolveTransitiveRegistryGraph(
        "nav-indicator-classes",
        itemsByName,
        ROOT_DIR,
      )
      expect(indicatorClassesGraph.found).toBe(true)
      expect(Array.from(indicatorClassesGraph.registryDependencies)).toEqual([])
      expect(Array.from(indicatorClassesGraph.transitiveDependencies)).toEqual(
        [],
      )

      const navListGraph = resolveTransitiveRegistryGraph(
        "nav-list",
        itemsByName,
        ROOT_DIR,
      )
      expect(navListGraph.found).toBe(true)
      for (const required of [
        "accordion",
        "button",
        "drawer",
        "drilldown",
        "navigation-menu",
        "react-utils",
        "use-drilldown",
      ]) {
        expect(navListGraph.registryDependencies.has(required)).toBe(true)
      }
      for (const forbidden of [
        "sheet",
        "sheet-surface",
        "adaptive-handle",
        "use-input-capability",
        "navbar",
        "use-scroll-state",
        "use-virtual-keyboard",
        "responsive-drilldown",
      ]) {
        expect(navListGraph.registryDependencies.has(forbidden)).toBe(false)
      }

      const cleanNavbarGraph = [
        {
          name: "navbar",
          type: "registry:ui",
          dependencies: ["@base-ui/react", "cn"],
          registryDependencies: [
            "Jbmanllr/systheme/responsive-engine",
            "Jbmanllr/systheme/use-responsive-surface",
            "Jbmanllr/systheme/use-scroll-state",
            "Jbmanllr/systheme/bar-retraction-lock-context",
            "Jbmanllr/systheme/use-nav-indicator",
            "Jbmanllr/systheme/use-virtual-keyboard",
            "Jbmanllr/systheme/keyboard-shortcut-store",
          ],
          files: [
            {
              path: "registry/shadcn/ui/navigation/navbar/navbar.tsx",
              content: [
                'import { useRender } from "@base-ui/react/use-render"',
                'import { cn } from "cn"',
                "export { useRender, cn }",
              ].join("\n"),
            },
          ],
        },
        {
          name: "responsive-engine",
          type: "registry:lib",
          dependencies: [],
          registryDependencies: [],
          files: [],
        },
        {
          name: "use-responsive-surface",
          type: "registry:hook",
          dependencies: [],
          registryDependencies: ["Jbmanllr/systheme/responsive-engine"],
          files: [],
        },
        {
          name: "use-scroll-state",
          type: "registry:hook",
          dependencies: [],
          registryDependencies: [],
          files: [],
        },
        {
          name: "bar-retraction-lock-context",
          type: "registry:lib",
          dependencies: [],
          registryDependencies: [],
          files: [],
        },
        {
          name: "use-nav-indicator",
          type: "registry:hook",
          dependencies: [],
          registryDependencies: [],
          files: [],
        },
        {
          name: "use-virtual-keyboard",
          type: "registry:hook",
          dependencies: [],
          registryDependencies: [],
          files: [],
        },
        {
          name: "keyboard-shortcut-store",
          type: "registry:lib",
          dependencies: [],
          registryDependencies: [],
          files: [],
        },
      ]
      expect(validateCapabilityIsolation(cleanNavbarGraph)).toEqual([])

      const poisonedTier3 = [
        {
          name: "use-scroll-state",
          type: "registry:hook",
          dependencies: ["@base-ui/react", "cn", "lucide-react"],
          registryDependencies: [
            "navigation-menu",
            "Jbmanllr/systheme/navbar",
            "Jbmanllr/systheme/nav-list",
            "Jbmanllr/systheme/use-nav-indicator",
            "Jbmanllr/systheme/bar-retraction-lock-context",
            "Jbmanllr/systheme/sample-ui",
          ],
          files: [],
        },
        {
          name: "use-nav-indicator",
          type: "registry:hook",
          dependencies: ["@base-ui/react", "cn", "motion"],
          registryDependencies: [
            "navigation-menu",
            "Jbmanllr/systheme/navbar",
            "Jbmanllr/systheme/nav-list",
            "Jbmanllr/systheme/use-scroll-state",
            "Jbmanllr/systheme/bar-retraction-lock-context",
            "Jbmanllr/systheme/sample-ui",
          ],
          files: [],
        },
        {
          name: "nav-list",
          type: "registry:ui",
          dependencies: ["lucide-react"],
          registryDependencies: [
            "sheet",
            "Jbmanllr/systheme/sheet-surface",
            "Jbmanllr/systheme/adaptive-handle",
            "Jbmanllr/systheme/use-input-capability",
            "Jbmanllr/systheme/navbar",
            "Jbmanllr/systheme/use-scroll-state",
            "Jbmanllr/systheme/use-virtual-keyboard",
            "Jbmanllr/systheme/responsive-drilldown",
          ],
          files: [],
        },
        {
          name: "nav-indicator-classes",
          type: "registry:ui",
          dependencies: ["react", "cn", "@base-ui/react"],
          registryDependencies: [
            "Jbmanllr/systheme/use-nav-indicator",
            "Jbmanllr/systheme/navbar",
          ],
          files: [],
        },
        {
          name: "sample-ui",
          type: "registry:ui",
          dependencies: [],
          registryDependencies: [],
          files: [],
        },
      ]

      const errors = validateCapabilityIsolation(poisonedTier3)
      for (const [itemName, forbidden] of [
        ["use-scroll-state", "navigation-menu"],
        ["use-scroll-state", "navbar"],
        ["use-scroll-state", "nav-list"],
        ["use-scroll-state", "use-nav-indicator"],
        ["use-scroll-state", "bar-retraction-lock-context"],
        ["use-scroll-state", "sample-ui"],
        ["use-scroll-state", "@base-ui/react"],
        ["use-scroll-state", "cn"],
        ["use-scroll-state", "lucide-react"],
        ["use-nav-indicator", "navigation-menu"],
        ["use-nav-indicator", "navbar"],
        ["use-nav-indicator", "nav-list"],
        ["use-nav-indicator", "use-scroll-state"],
        ["use-nav-indicator", "bar-retraction-lock-context"],
        ["use-nav-indicator", "sample-ui"],
        ["use-nav-indicator", "@base-ui/react"],
        ["use-nav-indicator", "cn"],
        ["use-nav-indicator", "motion"],
        ["nav-indicator-classes", "use-nav-indicator"],
        ["nav-indicator-classes", "navbar"],
        ["nav-indicator-classes", "react"],
        ["nav-indicator-classes", "cn"],
        ["nav-indicator-classes", "@base-ui/react"],
        ["nav-list", "lucide-react"],
        ["nav-list", "sheet"],
        ["nav-list", "sheet-surface"],
        ["nav-list", "adaptive-handle"],
        ["nav-list", "use-input-capability"],
        ["nav-list", "navbar"],
        ["nav-list", "use-scroll-state"],
        ["nav-list", "use-virtual-keyboard"],
        ["nav-list", "responsive-drilldown"],
      ] as const) {
        expect(
          errors.some((e) => e.includes(itemName) && e.includes(forbidden)),
          `Expected ${itemName} isolation error for "${forbidden}"`,
        ).toBe(true)
      }
    })

    it("enforces zero-dependency capability isolation on use-virtual-keyboard and tightened boundaries on adaptive-action-bar", () => {
      const itemsByName = getAssembledRegistryMap()

      const vkGraph = resolveTransitiveRegistryGraph(
        "use-virtual-keyboard",
        itemsByName,
        ROOT_DIR,
      )
      expect(vkGraph.found).toBe(true)
      expect(Array.from(vkGraph.registryDependencies)).toEqual(["dom-utils"])
      expect(
        Array.from(vkGraph.transitiveDependencies).filter(
          (dep) => !dep.startsWith("@/"),
        ),
      ).toEqual(["react"])

      const actionBarGraph = resolveTransitiveRegistryGraph(
        "adaptive-action-bar",
        itemsByName,
        ROOT_DIR,
      )
      expect(actionBarGraph.found).toBe(true)
      expect(
        actionBarGraph.registryDependencies.has("use-virtual-keyboard"),
      ).toBe(true)
      for (const forbidden of [
        "navbar",
        "use-scroll-state",
        "bar-retraction-lock-context",
        "use-nav-indicator",
        "nav-indicator-classes",
      ]) {
        expect(actionBarGraph.registryDependencies.has(forbidden)).toBe(false)
      }

      expect(
        validateCapabilityIsolation(itemsByName, {
          rootDir: ROOT_DIR,
          strictRuleKeys: true,
        }),
      ).toEqual([])

      const poisonedItems = [
        {
          name: "use-virtual-keyboard",
          type: "registry:hook",
          dependencies: ["@base-ui/react", "cn", "lucide-react"],
          registryDependencies: [
            "drawer",
            "Jbmanllr/systheme/responsive-engine",
            "Jbmanllr/systheme/adaptive-action-bar",
          ],
          files: [],
        },
        {
          name: "adaptive-action-bar",
          type: "registry:ui",
          dependencies: [],
          registryDependencies: [
            "Jbmanllr/systheme/navbar",
            "Jbmanllr/systheme/use-scroll-state",
            "Jbmanllr/systheme/bar-retraction-lock-context",
            "Jbmanllr/systheme/use-nav-indicator",
            "Jbmanllr/systheme/nav-indicator-classes",
          ],
          files: [],
        },
      ]

      const errors = validateCapabilityIsolation(poisonedItems)
      for (const [itemName, forbidden] of [
        ["use-virtual-keyboard", "drawer"],
        ["use-virtual-keyboard", "responsive-engine"],
        ["use-virtual-keyboard", "adaptive-action-bar"],
        ["use-virtual-keyboard", "@base-ui/react"],
        ["use-virtual-keyboard", "cn"],
        ["use-virtual-keyboard", "lucide-react"],
        ["adaptive-action-bar", "navbar"],
        ["adaptive-action-bar", "use-scroll-state"],
        ["adaptive-action-bar", "bar-retraction-lock-context"],
        ["adaptive-action-bar", "use-nav-indicator"],
        ["adaptive-action-bar", "nav-indicator-classes"],
      ] as const) {
        expect(
          errors.some((e) => e.includes(itemName) && e.includes(forbidden)),
          `Expected ${itemName} isolation error for "${forbidden}"`,
        ).toBe(true)
      }
    })

    it("enforces Tier 3 capability isolation on navbar (forbidding overlays, menus, sidebar, input-capability, and icon libraries)", () => {
      const itemsByName = getAssembledRegistryMap()
      const navbarGraph = resolveTransitiveRegistryGraph(
        "navbar",
        itemsByName,
        ROOT_DIR,
      )
      expect(navbarGraph.found).toBe(true)
      expect(
        navbarGraph.registryDependencies.has("nav-indicator-classes"),
      ).toBe(true)
      for (const forbidden of [
        "drawer",
        "sheet",
        "sidebar",
        "navigation-menu",
        "accordion",
        "responsive-overlay",
        "responsive-action-sheet",
        "nav-list",
        "use-input-capability",
      ]) {
        expect(navbarGraph.registryDependencies.has(forbidden)).toBe(false)
      }

      const poisonedNavbar = [
        {
          name: "navbar",
          type: "registry:ui",
          dependencies: ["lucide-react", "vaul", "motion"],
          registryDependencies: [
            "drawer",
            "sheet",
            "sidebar",
            "navigation-menu",
            "accordion",
            "Jbmanllr/systheme/responsive-overlay",
            "Jbmanllr/systheme/responsive-action-sheet",
            "Jbmanllr/systheme/nav-list",
            "Jbmanllr/systheme/use-input-capability",
          ],
          files: [],
        },
      ]

      const errors = validateCapabilityIsolation(poisonedNavbar)
      for (const forbidden of [
        "drawer",
        "sheet",
        "sidebar",
        "navigation-menu",
        "accordion",
        "responsive-overlay",
        "responsive-action-sheet",
        "nav-list",
        "use-input-capability",
        "lucide-react",
        "vaul",
        "motion",
      ]) {
        expect(
          errors.some((e) => e.includes("navbar") && e.includes(forbidden)),
          `Expected navbar isolation error for "${forbidden}"`,
        ).toBe(true)
      }
    })

    it("enforces allowedTransitiveRegistryDeps, TIER1_CAPABILITY_ISOLATION_RULES, expanded Tier 2 rules, and strict scroll-progress isolation", () => {
      const itemsByName = getAssembledRegistryMap()
      expect(
        validateCapabilityIsolation(itemsByName, {
          rootDir: ROOT_DIR,
          strictRuleKeys: true,
        }),
      ).toEqual([])

      for (const tier1Key of [
        "runtime-primitives",
        "dom-utils",
        "roving-core",
        "input-capability-context",
        "media-query-store",
        "react-utils",
        "responsive-engine",
        "use-responsive-surface",
        "use-input-capability",
        "adaptive",
        "by-input",
        "adaptive-handle",
        "use-adaptive-overlay",
        "use-adaptive-selection",
        "use-overlay-outside-dismiss",
        "use-drilldown",
        "drilldown",
        "drawer-keyboard-shell",
        "alert-drawer",
        "drawer-surface",
        "sheet-surface",
        "responsive-drilldown",
        "menu-list",
        "nav-list",
      ]) {
        expect(TIER1_CAPABILITY_ISOLATION_RULES).toHaveProperty(tier1Key)
        expect(ALL_CAPABILITY_ISOLATION_RULES).toHaveProperty(tier1Key)
      }

      for (const tier2Key of [
        "adaptive-picker-overlay",
        "keyboard-shortcut-store",
        "picker-roving-navigation",
        "responsive-picker-frame",
        "selection-commit",
        "date-picker-base",
        "adaptive-date-picker",
        "adaptive-date-range-picker",
        "adaptive-select",
      ]) {
        expect(ALL_CAPABILITY_ISOLATION_RULES).toHaveProperty(tier2Key)
      }

      expect(
        ALL_CAPABILITY_ISOLATION_RULES["scroll-progress"]
          ?.allowedTransitiveRegistryDeps,
      ).toEqual(["use-scroll-state", "button"])

      const drawerSurfaceGraph = resolveTransitiveRegistryGraph(
        "drawer-surface",
        itemsByName,
        ROOT_DIR,
      )
      expect(drawerSurfaceGraph.found).toBe(true)
      expect(drawerSurfaceGraph.registryDependencies.has("dialog")).toBe(false)
      expect(drawerSurfaceGraph.registryDependencies.has("sheet")).toBe(false)
      expect(itemsByName.has("responsive-overlay")).toBe(false)
      expect(itemsByName.has("responsive-picker-shell")).toBe(false)

      const drilldownGraph = resolveTransitiveRegistryGraph(
        "responsive-drilldown",
        itemsByName,
        ROOT_DIR,
      )
      expect(drilldownGraph.found).toBe(true)
      for (const forbidden of [
        "use-input-capability",
        "responsive-action-sheet",
        "separator",
        "dialog",
      ]) {
        expect(drilldownGraph.registryDependencies.has(forbidden)).toBe(false)
      }

      const pickerOverlayGraph = resolveTransitiveRegistryGraph(
        "adaptive-picker-overlay",
        itemsByName,
        ROOT_DIR,
      )
      expect(pickerOverlayGraph.found).toBe(true)
      expect(pickerOverlayGraph.registryDependencies.has("sheet")).toBe(false)
      expect(pickerOverlayGraph.registryDependencies.has("sheet-surface")).toBe(
        false,
      )
      expect(
        pickerOverlayGraph.registryDependencies.has("adaptive-handle"),
      ).toBe(false)
      expect(pickerOverlayGraph.registryDependencies.has("dialog")).toBe(false)

      const menuListGraph = resolveTransitiveRegistryGraph(
        "menu-list",
        itemsByName,
        ROOT_DIR,
      )
      expect(menuListGraph.found).toBe(true)
      for (const required of [
        "button",
        "dom-utils",
        "drawer",
        "drilldown",
        "dropdown-menu",
        "react-utils",
        "roving-core",
        "separator",
        "use-drilldown",
      ]) {
        expect(menuListGraph.registryDependencies.has(required)).toBe(true)
      }
      for (const forbidden of [
        "sheet",
        "sheet-surface",
        "adaptive-handle",
        "use-input-capability",
        "responsive-drilldown",
      ]) {
        expect(menuListGraph.registryDependencies.has(forbidden)).toBe(false)
      }

      const datePickerBaseItem = itemsByName.get("date-picker-base") as
        { readonly dependencies?: readonly string[] } | undefined
      expect(datePickerBaseItem?.dependencies).not.toContain("date-fns@^4.0.0")
      expect(datePickerBaseItem?.dependencies).not.toContain("date-fns")
      expect(datePickerBaseItem?.dependencies).toContain(
        "react-day-picker@^10.0.0",
      )

      const poisoned = [
        {
          name: "input-capability-context",
          dependencies: ["cn"],
          registryDependencies: ["media-query-store"],
          files: [],
        },
        {
          name: "responsive-engine",
          dependencies: [],
          registryDependencies: [
            "Jbmanllr/systheme/input-capability-context",
            "Jbmanllr/systheme/media-query-store",
          ],
          files: [],
        },
        {
          name: "use-input-capability",
          dependencies: ["cn"],
          registryDependencies: ["Jbmanllr/systheme/responsive-engine"],
          files: [],
        },
        {
          name: "use-responsive-surface",
          dependencies: [],
          registryDependencies: ["Jbmanllr/systheme/use-input-capability"],
          files: [],
        },
        {
          name: "adaptive-picker-overlay",
          dependencies: ["lucide-react"],
          registryDependencies: [
            "sheet",
            "Jbmanllr/systheme/sheet-surface",
            "Jbmanllr/systheme/adaptive-handle",
            "Jbmanllr/systheme/use-input-capability",
          ],
          files: [],
        },
        {
          name: "menu-list",
          dependencies: ["lucide-react"],
          registryDependencies: [
            "sheet",
            "Jbmanllr/systheme/sheet-surface",
            "Jbmanllr/systheme/adaptive-handle",
            "Jbmanllr/systheme/use-input-capability",
            "Jbmanllr/systheme/responsive-drilldown",
          ],
          files: [],
        },
        {
          name: "keyboard-shortcut-store",
          dependencies: ["cn"],
          registryDependencies: ["Jbmanllr/systheme/responsive-engine"],
          files: [],
        },
        {
          name: "responsive-picker-frame",
          dependencies: ["lucide-react"],
          registryDependencies: ["drawer"],
          files: [],
        },
        {
          name: "selection-commit",
          dependencies: ["lucide-react"],
          registryDependencies: [
            "popover",
            "Jbmanllr/systheme/responsive-engine",
            "Jbmanllr/systheme/responsive-config",
            "Jbmanllr/systheme/input-capability-context",
          ],
          files: [],
        },
        {
          name: "responsive-drilldown",
          dependencies: ["vaul"],
          registryDependencies: [
            "separator",
            "dialog",
            "Jbmanllr/systheme/use-input-capability",
            "Jbmanllr/systheme/responsive-action-sheet",
          ],
          files: [],
        },
        {
          name: "picker-shell",
          dependencies: [],
          registryDependencies: ["Jbmanllr/systheme/responsive-engine"],
          files: [],
        },
        {
          name: "time-picker",
          dependencies: [],
          registryDependencies: ["Jbmanllr/systheme/responsive-engine"],
          files: [],
        },
        {
          name: "time-range-picker",
          dependencies: [],
          registryDependencies: [
            "Jbmanllr/systheme/responsive-engine",
            "Jbmanllr/systheme/responsive-config",
            "Jbmanllr/systheme/input-capability-context",
          ],
          files: [],
        },
        {
          name: "time-range-picker-base",
          dependencies: [],
          registryDependencies: [
            "Jbmanllr/systheme/responsive-config",
            "Jbmanllr/systheme/input-capability-context",
          ],
          files: [],
        },
        {
          name: "responsive-filters-context",
          dependencies: [],
          registryDependencies: ["Jbmanllr/systheme/responsive-engine"],
          files: [],
        },
        {
          name: "adaptive-select",
          dependencies: [],
          registryDependencies: ["Jbmanllr/systheme/use-input-capability"],
          files: [],
        },
        {
          name: "adaptive-date-picker",
          dependencies: [],
          registryDependencies: ["Jbmanllr/systheme/use-input-capability"],
          files: [],
        },
        {
          name: "adaptive-date-range-picker",
          dependencies: [],
          registryDependencies: ["Jbmanllr/systheme/use-input-capability"],
          files: [],
        },
        {
          name: "scroll-progress",
          dependencies: ["lucide-react"],
          registryDependencies: [
            "Jbmanllr/systheme/use-scroll-state",
            "Jbmanllr/systheme/use-responsive-surface",
            "popover",
          ],
          files: [],
        },
        {
          name: "react-utils",
          type: "registry:lib",
          dependencies: ["cn", "@base-ui/react"],
          registryDependencies: [
            "button",
            "Jbmanllr/systheme/responsive-engine",
          ],
          files: [],
        },
        {
          name: "picker-roving-navigation",
          type: "registry:lib",
          dependencies: ["cn", "@base-ui/react"],
          registryDependencies: [
            "button",
            "Jbmanllr/systheme/responsive-engine",
          ],
          files: [],
        },
        {
          name: "runtime-primitives",
          type: "registry:lib",
          dependencies: ["react", "cn"],
          registryDependencies: ["Jbmanllr/systheme/responsive-config"],
          files: [],
        },
        {
          name: "dom-utils",
          type: "registry:lib",
          dependencies: ["react-dom", "cn"],
          registryDependencies: ["Jbmanllr/systheme/runtime-primitives"],
          files: [],
        },
        {
          name: "roving-core",
          type: "registry:lib",
          dependencies: ["react", "cn"],
          registryDependencies: ["Jbmanllr/systheme/runtime-primitives"],
          files: [],
        },
        {
          name: "selection-commit-core",
          type: "registry:lib",
          dependencies: ["react"],
          registryDependencies: ["Jbmanllr/systheme/responsive-engine"],
          files: [],
        },
      ]

      for (const leafName of [
        "runtime-primitives",
        "dom-utils",
        "roving-core",
      ] as const) {
        const leafGraph = resolveTransitiveRegistryGraph(
          leafName,
          itemsByName,
          ROOT_DIR,
        )
        expect(leafGraph.found).toBe(true)
        expect(Array.from(leafGraph.registryDependencies)).toEqual([])
        expect(Array.from(leafGraph.transitiveDependencies)).toEqual([])
      }

      const selectionCommitCoreGraph = resolveTransitiveRegistryGraph(
        "selection-commit-core",
        itemsByName,
        ROOT_DIR,
      )
      expect(selectionCommitCoreGraph.found).toBe(true)
      expect(Array.from(selectionCommitCoreGraph.registryDependencies)).toEqual(
        ["runtime-primitives"],
      )
      expect(
        selectionCommitCoreGraph.registryDependencies.has("responsive-engine"),
      ).toBe(false)

      const reactUtilsGraph = resolveTransitiveRegistryGraph(
        "react-utils",
        itemsByName,
        ROOT_DIR,
      )
      expect(reactUtilsGraph.found).toBe(true)
      expect(Array.from(reactUtilsGraph.registryDependencies)).toEqual([])
      expect(Array.from(reactUtilsGraph.transitiveDependencies).sort()).toEqual(
        ["react", "react-dom"],
      )

      const pickerRovingGraph = resolveTransitiveRegistryGraph(
        "picker-roving-navigation",
        itemsByName,
        ROOT_DIR,
      )
      expect(pickerRovingGraph.found).toBe(true)
      expect(Array.from(pickerRovingGraph.registryDependencies)).toEqual([
        "roving-core",
      ])
      expect(
        Array.from(pickerRovingGraph.transitiveDependencies).filter(
          (spec) => !spec.startsWith("@/"),
        ),
      ).toEqual([])

      const errors = validateCapabilityIsolation(poisoned)
      for (const [itemName, forbidden] of [
        ["input-capability-context", "cn"],
        ["input-capability-context", "media-query-store"],
        ["react-utils", "cn"],
        ["react-utils", "@base-ui/react"],
        ["react-utils", "button"],
        ["react-utils", "responsive-engine"],
        ["picker-roving-navigation", "cn"],
        ["picker-roving-navigation", "@base-ui/react"],
        ["picker-roving-navigation", "button"],
        ["picker-roving-navigation", "responsive-engine"],
        ["responsive-engine", "media-query-store"],
        ["use-input-capability", "responsive-engine"],
        ["use-input-capability", "cn"],
        ["use-responsive-surface", "use-input-capability"],
        ["adaptive-picker-overlay", "lucide-react"],
        ["adaptive-picker-overlay", "sheet"],
        ["adaptive-picker-overlay", "sheet-surface"],
        ["adaptive-picker-overlay", "adaptive-handle"],
        ["adaptive-picker-overlay", "use-input-capability"],
        ["menu-list", "lucide-react"],
        ["menu-list", "sheet"],
        ["menu-list", "sheet-surface"],
        ["menu-list", "adaptive-handle"],
        ["menu-list", "use-input-capability"],
        ["menu-list", "responsive-drilldown"],
        ["keyboard-shortcut-store", "cn"],
        ["keyboard-shortcut-store", "responsive-engine"],
        ["responsive-picker-frame", "drawer"],
        ["responsive-picker-frame", "lucide-react"],
        ["selection-commit", "popover"],
        ["selection-commit", "lucide-react"],
        ["selection-commit", "responsive-engine"],
        ["selection-commit", "responsive-config"],
        ["selection-commit", "input-capability-context"],
        ["responsive-drilldown", "vaul"],
        ["responsive-drilldown", "separator"],
        ["responsive-drilldown", "dialog"],
        ["responsive-drilldown", "use-input-capability"],
        ["responsive-drilldown", "responsive-action-sheet"],
        ["picker-shell", "responsive-engine"],
        ["time-picker", "responsive-engine"],
        ["time-range-picker", "responsive-engine"],
        ["time-range-picker", "responsive-config"],
        ["time-range-picker", "input-capability-context"],
        ["time-range-picker-base", "responsive-config"],
        ["time-range-picker-base", "input-capability-context"],
        ["responsive-filters-context", "responsive-engine"],
        ["adaptive-select", "use-input-capability"],
        ["adaptive-date-picker", "use-input-capability"],
        ["adaptive-date-range-picker", "use-input-capability"],
        ["scroll-progress", "use-responsive-surface"],
        ["scroll-progress", "popover"],
        ["scroll-progress", "lucide-react"],
        ["runtime-primitives", "react"],
        ["runtime-primitives", "responsive-config"],
        ["dom-utils", "react-dom"],
        ["dom-utils", "runtime-primitives"],
        ["roving-core", "react"],
        ["roving-core", "runtime-primitives"],
        ["selection-commit-core", "react"],
        ["selection-commit-core", "responsive-engine"],
      ] as const) {
        expect(
          errors.some((e) => e.includes(itemName) && e.includes(forbidden)),
          `Expected ${itemName} isolation error for "${forbidden}"`,
        ).toBe(true)
      }

      for (const itemName of [
        "time-range-picker-base",
        "time-range-picker",
      ] as const) {
        for (const forbidden of [
          "responsive-config",
          "input-capability-context",
        ] as const) {
          expect(errors).toContain(
            `Capability isolation violation: "${itemName}" transitively depends on forbidden registry item "${forbidden}"`,
          )
          expect(
            errors.some((e) =>
              e.startsWith(
                `Capability isolation violation: "${itemName}" transitively depends on disallowed registry item "${forbidden}"`,
              ),
            ),
            `Expected ${itemName} disallowed-list error for "${forbidden}"`,
          ).toBe(true)
        }
      }
    })

    it("registers picker-shell and picker-tabs in INTERNAL_UI_ITEMS (with responsive-picker-shell retired) and enforces strict isolation with zero widening of SHARED_INTERNAL_UI_ALLOWLIST", () => {
      const itemsByName = getAssembledRegistryMap()
      expect(INTERNAL_UI_ITEMS.has("picker-shell")).toBe(true)
      expect(INTERNAL_UI_ITEMS.has("adaptive-picker-overlay")).toBe(true)
      expect(INTERNAL_UI_ITEMS.has("dialog-surface")).toBe(false)
      expect(INTERNAL_UI_ITEMS.has("popover-surface")).toBe(false)
      expect(INTERNAL_UI_ITEMS.has("alert-drawer-surface")).toBe(false)
      expect(INTERNAL_UI_ITEMS.has("responsive-picker-shell")).toBe(false)
      expect(INTERNAL_UI_ITEMS.has("responsive-overlay")).toBe(false)
      expect(INTERNAL_UI_ITEMS.has("picker-tabs")).toBe(true)

      const invariantsSource = fs.readFileSync(
        path.join(ROOT_DIR, "scripts", "check-registry-invariants.mjs"),
        "utf8",
      )
      const allowlistMatch = invariantsSource.match(
        /const SHARED_INTERNAL_UI_ALLOWLIST = new Set\(\[([\s\S]*?)\]\)/,
      )
      expect(allowlistMatch).not.toBeNull()
      const entries = [
        ...(allowlistMatch?.[1].matchAll(/"([^"]+)"/g) ?? []),
      ].map((m) => m[1])
      expect(entries).toEqual(["faceted-filter-core"])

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
        "responsive-overlay",
        "adaptive-picker-overlay",
        "responsive-picker-frame",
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

      const responsiveTimePickerGraph = resolveTransitiveRegistryGraph(
        "adaptive-time-picker",
        itemsByName,
        ROOT_DIR,
      )
      expect(responsiveTimePickerGraph.found).toBe(true)
      expect(
        responsiveTimePickerGraph.registryDependencies.has("time-picker-base"),
      ).toBe(true)
      expect(
        responsiveTimePickerGraph.registryDependencies.has("picker-shell"),
      ).toBe(true)
      expect(
        responsiveTimePickerGraph.registryDependencies.has(
          "responsive-picker-shell",
        ),
      ).toBe(false)
      expect(
        responsiveTimePickerGraph.registryDependencies.has(
          "responsive-picker-frame",
        ),
      ).toBe(true)
      for (const forbidden of [
        "tabs",
        "picker-tabs",
        "calendar",
        "date-picker-base",
        "use-input-capability",
        "responsive-action-sheet",
        "command-panel",
      ]) {
        expect(
          responsiveTimePickerGraph.registryDependencies.has(forbidden),
        ).toBe(false)
      }
      for (const forbiddenPkg of ["date-fns", "react-day-picker"]) {
        expect(
          Array.from(responsiveTimePickerGraph.transitiveDependencies).some(
            (dep) => dep === forbiddenPkg || dep.startsWith(`${forbiddenPkg}/`),
          ),
        ).toBe(false)
      }

      const poisonedResponsiveTimePicker = [
        {
          name: "adaptive-time-picker",
          type: "registry:ui",
          dependencies: ["date-fns", "react-day-picker"],
          registryDependencies: [
            "tabs",
            "Jbmanllr/systheme/picker-tabs",
            "calendar",
            "Jbmanllr/systheme/date-picker-base",
          ],
          files: [],
        },
      ]
      const rtpErrors = validateCapabilityIsolation(
        poisonedResponsiveTimePicker,
      )
      for (const forbidden of [
        "tabs",
        "picker-tabs",
        "calendar",
        "date-picker-base",
        "date-fns",
        "react-day-picker",
      ]) {
        expect(
          rtpErrors.some(
            (e) => e.includes("adaptive-time-picker") && e.includes(forbidden),
          ),
          `Expected adaptive-time-picker isolation error for "${forbidden}"`,
        ).toBe(true)
      }

      const responsiveTimeRangePickerGraph = resolveTransitiveRegistryGraph(
        "adaptive-time-range-picker",
        itemsByName,
        ROOT_DIR,
      )
      expect(responsiveTimeRangePickerGraph.found).toBe(true)
      for (const expectedDep of [
        "time-range-picker-base",
        "picker-shell",
        "responsive-picker-frame",
        "picker-tabs",
        "tabs",
      ]) {
        expect(
          responsiveTimeRangePickerGraph.registryDependencies.has(expectedDep),
        ).toBe(true)
      }
      for (const forbidden of [
        "calendar",
        "date-picker-base",
        "responsive-picker-shell",
        "sheet",
        "sheet-surface",
        "use-input-capability",
        "responsive-action-sheet",
        "command-panel",
      ]) {
        expect(
          responsiveTimeRangePickerGraph.registryDependencies.has(forbidden),
        ).toBe(false)
      }
      for (const forbiddenPkg of ["date-fns", "react-day-picker"]) {
        expect(
          Array.from(
            responsiveTimeRangePickerGraph.transitiveDependencies,
          ).some(
            (dep) => dep === forbiddenPkg || dep.startsWith(`${forbiddenPkg}/`),
          ),
        ).toBe(false)
      }

      const poisonedResponsiveTimeRangePicker = [
        {
          name: "adaptive-time-range-picker",
          type: "registry:ui",
          dependencies: ["date-fns", "react-day-picker"],
          registryDependencies: [
            "calendar",
            "Jbmanllr/systheme/date-picker-base",
          ],
          files: [],
        },
      ]
      const rtrpErrors = validateCapabilityIsolation(
        poisonedResponsiveTimeRangePicker,
      )
      for (const forbidden of [
        "calendar",
        "date-picker-base",
        "date-fns",
        "react-day-picker",
      ]) {
        expect(
          rtrpErrors.some(
            (e) =>
              e.includes("adaptive-time-range-picker") && e.includes(forbidden),
          ),
          `Expected adaptive-time-range-picker isolation error for "${forbidden}"`,
        ).toBe(true)
      }
    })

    it("enforces strict capability isolation on calendar-date-helpers, calendar-adapter (INTERNAL_UI_ITEMS), and trimmed date-picker-base", () => {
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

      const datePickerBase = itemsByName.get("date-picker-base") as
        | {
            readonly dependencies?: readonly string[]
            readonly registryDependencies?: readonly string[]
          }
        | undefined
      expect(datePickerBase).toBeDefined()
      expect(datePickerBase?.dependencies ?? []).not.toContain("lucide-react")
      expect(datePickerBase?.registryDependencies ?? []).not.toContain(
        "calendar",
      )
      expect(datePickerBase?.registryDependencies ?? []).not.toContain("button")
      expect(datePickerBase?.registryDependencies ?? []).toContain(
        "Jbmanllr/systheme/calendar-adapter",
      )
      expect(datePickerBase?.registryDependencies ?? []).toContain(
        "Jbmanllr/systheme/calendar-date-helpers",
      )

      const poisonedCalendarItems = [
        {
          name: "calendar-date-helpers",
          type: "registry:lib",
          dependencies: ["lucide-react", "date-fns"],
          registryDependencies: [
            "Jbmanllr/systheme/responsive-engine",
            "Jbmanllr/systheme/calendar-adapter",
            "Jbmanllr/systheme/date-picker-base",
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
            "Jbmanllr/systheme/date-picker-base",
            "Jbmanllr/systheme/responsive-picker-frame",
            "Jbmanllr/systheme/responsive-engine",
            "Jbmanllr/systheme/selection-commit",
            "Jbmanllr/systheme/picker-shell",
            "Jbmanllr/systheme/picker-tabs",
            "Jbmanllr/systheme/use-input-capability",
          ],
          files: [],
        },
      ]

      const errors = validateCapabilityIsolation(poisonedCalendarItems)
      for (const [itemName, forbidden] of [
        ["calendar-date-helpers", "responsive-engine"],
        ["calendar-date-helpers", "calendar-adapter"],
        ["calendar-date-helpers", "date-picker-base"],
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
        ["calendar-adapter", "date-picker-base"],
        ["calendar-adapter", "responsive-picker-frame"],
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
        "responsive-overlay",
        "adaptive-picker-overlay",
        "responsive-picker-frame",
        "responsive-picker-shell",
        "responsive-engine",
        "responsive-config",
        "input-capability-context",
        "date-picker-base",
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
            "Jbmanllr/systheme/picker-tabs",
            "Jbmanllr/systheme/responsive-picker-shell",
            "Jbmanllr/systheme/date-picker-base",
            "Jbmanllr/systheme/use-input-capability",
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
        "responsive-picker-shell",
        "date-picker-base",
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
        "responsive-overlay",
        "adaptive-picker-overlay",
        "responsive-picker-frame",
        "responsive-picker-shell",
        "responsive-engine",
        "responsive-config",
        "input-capability-context",
        "date-picker-base",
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
            "Jbmanllr/systheme/responsive-overlay",
            "Jbmanllr/systheme/adaptive-picker-overlay",
            "Jbmanllr/systheme/responsive-picker-frame",
            "Jbmanllr/systheme/responsive-picker-shell",
            "Jbmanllr/systheme/responsive-engine",
            "Jbmanllr/systheme/responsive-config",
            "Jbmanllr/systheme/input-capability-context",
            "Jbmanllr/systheme/date-picker-base",
            "Jbmanllr/systheme/picker-tabs",
            "Jbmanllr/systheme/use-responsive-surface",
            "Jbmanllr/systheme/use-input-capability",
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

    it("enforces Tier 1 overlay-agnostic isolation for use-drilldown and drilldown", () => {
      const itemsByName = getAssembledRegistryMap()
      expect(INTERNAL_UI_ITEMS.has("drilldown")).toBe(false)
      expect(TIER1_CAPABILITY_ISOLATION_RULES).toHaveProperty("use-drilldown")
      expect(TIER1_CAPABILITY_ISOLATION_RULES).toHaveProperty("drilldown")

      expect(
        validateCapabilityIsolation(itemsByName, {
          rootDir: ROOT_DIR,
          strictRuleKeys: true,
        }),
      ).toEqual([])

      const hookGraph = resolveTransitiveRegistryGraph(
        "use-drilldown",
        itemsByName,
        ROOT_DIR,
      )
      expect(hookGraph.found).toBe(true)
      expect(Array.from(hookGraph.registryDependencies).sort()).toEqual([
        "react-utils",
      ])
      expect(
        Array.from(hookGraph.transitiveDependencies).filter(
          (dep) => !dep.startsWith("@/"),
        ),
      ).toEqual(["react", "react-dom"])

      const uiGraph = resolveTransitiveRegistryGraph(
        "drilldown",
        itemsByName,
        ROOT_DIR,
      )
      expect(uiGraph.found).toBe(true)
      expect(Array.from(uiGraph.registryDependencies).sort()).toEqual([
        "button",
        "react-utils",
        "use-drilldown",
      ])
      for (const forbidden of [
        "dialog",
        "drawer",
        "sheet",
        "alert-dialog",
        "responsive-engine",
        "use-adaptive-overlay",
        "use-input-capability",
      ]) {
        expect(uiGraph.registryDependencies.has(forbidden)).toBe(false)
      }
      expect(uiGraph.transitiveDependencies.has("lucide-react")).toBe(false)

      const poisoned = [
        {
          name: "use-drilldown",
          type: "registry:hook",
          dependencies: ["cn", "@base-ui/react"],
          registryDependencies: [
            "dialog",
            "Jbmanllr/systheme/use-adaptive-overlay",
            "Jbmanllr/systheme/responsive-engine",
          ],
          files: [],
        },
        {
          name: "drilldown",
          type: "registry:ui",
          dependencies: ["lucide-react", "vaul"],
          registryDependencies: [
            "dialog",
            "drawer",
            "sheet",
            "alert-dialog",
            "Jbmanllr/systheme/use-adaptive-overlay",
            "Jbmanllr/systheme/responsive-engine",
            "Jbmanllr/systheme/use-input-capability",
          ],
          files: [],
        },
      ]
      const errors = validateCapabilityIsolation(poisoned)
      for (const [itemName, forbidden] of [
        ["use-drilldown", "cn"],
        ["use-drilldown", "@base-ui/react"],
        ["use-drilldown", "dialog"],
        ["use-drilldown", "use-adaptive-overlay"],
        ["use-drilldown", "responsive-engine"],
        ["drilldown", "lucide-react"],
        ["drilldown", "vaul"],
        ["drilldown", "dialog"],
        ["drilldown", "drawer"],
        ["drilldown", "sheet"],
        ["drilldown", "alert-dialog"],
        ["drilldown", "use-adaptive-overlay"],
        ["drilldown", "responsive-engine"],
        ["drilldown", "use-input-capability"],
      ] as const) {
        expect(
          errors.some((e) => e.includes(itemName) && e.includes(forbidden)),
          `Expected ${itemName} isolation error for "${forbidden}"`,
        ).toBe(true)
      }
    })
  },
)
