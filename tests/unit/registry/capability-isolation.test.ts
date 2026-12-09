import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { getAssembledRegistryMap } from "../../setup/registry-test-helpers"
import { assembleRegistryObject } from "../../../scripts/build-registry.mjs"
import {
  ALL_CAPABILITY_ISOLATION_RULES,
  resolveTransitiveRegistryGraph,
  TIER1_CAPABILITY_ISOLATION_RULES,
  validateCapabilityIsolation,
} from "../../../scripts/lib/capability-isolation.mjs"
import {
  INTERNAL_UI_ITEMS,
  ROOT_DIR,
} from "../../../scripts/lib/registry-scan.mjs"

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
        "responsive-faceted-filter",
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
        "responsive-filters",
        itemsByName,
        ROOT_DIR,
      )
      expect(responsiveFiltersGraph.found).toBe(true)
      expect(
        responsiveFiltersGraph.registryDependencies.has("responsive-drilldown"),
      ).toBe(true)
      expect(
        responsiveFiltersGraph.registryDependencies.has(
          "responsive-action-sheet",
        ),
      ).toBe(false)

      const leakyItems = [
        {
          name: "responsive-filters",
          dependencies: [],
          registryDependencies: [
            "Jbmanllr/shadcn-extended/responsive-action-sheet",
          ],
        },
        {
          name: "responsive-faceted-filter",
          dependencies: [],
          registryDependencies: ["Jbmanllr/shadcn-extended/helper-a"],
        },
        {
          name: "helper-a",
          dependencies: [],
          registryDependencies: [
            "Jbmanllr/shadcn-extended/responsive-filters",
            "Jbmanllr/shadcn-extended/responsive-action-sheet",
            "Jbmanllr/shadcn-extended/responsive-command",
            "Jbmanllr/shadcn-extended/use-async-facet-items",
            "Jbmanllr/shadcn-extended/use-virtual-facet-list",
          ],
        },
        {
          name: "responsive-command",
          dependencies: ["cmdk", "@radix-ui/react-dialog"],
          registryDependencies: ["Jbmanllr/shadcn-extended/selection-commit"],
        },
        {
          name: "responsive-context-menu",
          dependencies: [],
          registryDependencies: ["dropdown-menu"],
        },
      ]

      const errors = validateCapabilityIsolation(leakyItems)
      for (const [itemName, forbidden] of [
        ["responsive-filters", "responsive-action-sheet"],
        ["responsive-faceted-filter", "responsive-filters"],
        ["responsive-faceted-filter", "responsive-action-sheet"],
        ["responsive-faceted-filter", "responsive-command"],
        ["responsive-faceted-filter", "use-async-facet-items"],
        ["responsive-faceted-filter", "use-virtual-facet-list"],
        ["responsive-command", "selection-commit"],
        ["responsive-command", "cmdk"],
        ["responsive-command", "@radix-ui/"],
        ["responsive-context-menu", "dropdown-menu"],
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
            "Jbmanllr/shadcn-extended/responsive-overlay",
            "Jbmanllr/shadcn-extended/selection-commit",
            "Jbmanllr/shadcn-extended/responsive-filters-context",
            "Jbmanllr/shadcn-extended/use-async-facet-items",
            "Jbmanllr/shadcn-extended/use-virtual-facet-list",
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
            "Jbmanllr/shadcn-extended/facet-items",
            "Jbmanllr/shadcn-extended/use-async-facet-items",
            "Jbmanllr/shadcn-extended/faceted-filter",
            "Jbmanllr/shadcn-extended/responsive-faceted-filter",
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
        "responsive-faceted-filter",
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
            "Jbmanllr/shadcn-extended/responsive-faceted-filter",
            "Jbmanllr/shadcn-extended/responsive-overlay",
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
        "responsive-faceted-filter",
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
            "Jbmanllr/shadcn-extended/responsive-engine",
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

    it("enforces Tier 3 capability isolation for use-scroll-state, use-nav-indicator, navbar, and tightened responsive-navigation-menu", () => {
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

      const navMenuGraph = resolveTransitiveRegistryGraph(
        "responsive-navigation-menu",
        itemsByName,
        ROOT_DIR,
      )
      expect(navMenuGraph.found).toBe(true)
      expect(
        navMenuGraph.registryDependencies.has("bar-retraction-lock-context"),
      ).toBe(true)
      expect(navMenuGraph.registryDependencies.has("use-nav-indicator")).toBe(
        true,
      )
      expect(
        navMenuGraph.registryDependencies.has("nav-indicator-classes"),
      ).toBe(true)
      expect(navMenuGraph.registryDependencies.has("navbar")).toBe(false)
      expect(navMenuGraph.registryDependencies.has("use-scroll-state")).toBe(
        false,
      )
      expect(
        navMenuGraph.registryDependencies.has("use-virtual-keyboard"),
      ).toBe(false)
      expect(
        navMenuGraph.registryDependencies.has("use-input-capability"),
      ).toBe(false)
      expect(
        navMenuGraph.registryDependencies.has("responsive-action-sheet"),
      ).toBe(false)

      const cleanNavbarGraph = [
        {
          name: "navbar",
          type: "registry:ui",
          dependencies: ["@base-ui/react", "cn"],
          registryDependencies: [
            "Jbmanllr/shadcn-extended/responsive-engine",
            "Jbmanllr/shadcn-extended/use-responsive-surface",
            "Jbmanllr/shadcn-extended/use-scroll-state",
            "Jbmanllr/shadcn-extended/bar-retraction-lock-context",
            "Jbmanllr/shadcn-extended/use-nav-indicator",
            "Jbmanllr/shadcn-extended/use-virtual-keyboard",
            "Jbmanllr/shadcn-extended/keyboard-shortcut-store",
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
          registryDependencies: ["Jbmanllr/shadcn-extended/responsive-engine"],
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
            "Jbmanllr/shadcn-extended/navbar",
            "Jbmanllr/shadcn-extended/responsive-navigation-menu",
            "Jbmanllr/shadcn-extended/use-nav-indicator",
            "Jbmanllr/shadcn-extended/bar-retraction-lock-context",
            "Jbmanllr/shadcn-extended/sample-ui",
          ],
          files: [],
        },
        {
          name: "use-nav-indicator",
          type: "registry:hook",
          dependencies: ["@base-ui/react", "cn", "motion"],
          registryDependencies: [
            "navigation-menu",
            "Jbmanllr/shadcn-extended/navbar",
            "Jbmanllr/shadcn-extended/responsive-navigation-menu",
            "Jbmanllr/shadcn-extended/use-scroll-state",
            "Jbmanllr/shadcn-extended/bar-retraction-lock-context",
            "Jbmanllr/shadcn-extended/sample-ui",
          ],
          files: [],
        },
        {
          name: "responsive-navigation-menu",
          type: "registry:ui",
          dependencies: [],
          registryDependencies: [
            "Jbmanllr/shadcn-extended/use-input-capability",
            "Jbmanllr/shadcn-extended/responsive-action-sheet",
            "Jbmanllr/shadcn-extended/navbar",
            "Jbmanllr/shadcn-extended/use-scroll-state",
            "Jbmanllr/shadcn-extended/use-virtual-keyboard",
          ],
          files: [],
        },
        {
          name: "nav-indicator-classes",
          type: "registry:ui",
          dependencies: ["react", "cn", "@base-ui/react"],
          registryDependencies: [
            "Jbmanllr/shadcn-extended/use-nav-indicator",
            "Jbmanllr/shadcn-extended/navbar",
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
        ["use-scroll-state", "responsive-navigation-menu"],
        ["use-scroll-state", "use-nav-indicator"],
        ["use-scroll-state", "bar-retraction-lock-context"],
        ["use-scroll-state", "sample-ui"],
        ["use-scroll-state", "@base-ui/react"],
        ["use-scroll-state", "cn"],
        ["use-scroll-state", "lucide-react"],
        ["use-nav-indicator", "navigation-menu"],
        ["use-nav-indicator", "navbar"],
        ["use-nav-indicator", "responsive-navigation-menu"],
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
        ["responsive-navigation-menu", "use-input-capability"],
        ["responsive-navigation-menu", "responsive-action-sheet"],
        ["responsive-navigation-menu", "navbar"],
        ["responsive-navigation-menu", "use-scroll-state"],
        ["responsive-navigation-menu", "use-virtual-keyboard"],
      ] as const) {
        expect(
          errors.some((e) => e.includes(itemName) && e.includes(forbidden)),
          `Expected ${itemName} isolation error for "${forbidden}"`,
        ).toBe(true)
      }
    })

    it("enforces zero-dependency capability isolation on use-virtual-keyboard and tightened boundaries on responsive-action-bar", () => {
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
        "responsive-action-bar",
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
            "Jbmanllr/shadcn-extended/responsive-engine",
            "Jbmanllr/shadcn-extended/responsive-action-bar",
          ],
          files: [],
        },
        {
          name: "responsive-action-bar",
          type: "registry:ui",
          dependencies: [],
          registryDependencies: [
            "Jbmanllr/shadcn-extended/navbar",
            "Jbmanllr/shadcn-extended/use-scroll-state",
            "Jbmanllr/shadcn-extended/bar-retraction-lock-context",
            "Jbmanllr/shadcn-extended/use-nav-indicator",
            "Jbmanllr/shadcn-extended/nav-indicator-classes",
          ],
          files: [],
        },
      ]

      const errors = validateCapabilityIsolation(poisonedItems)
      for (const [itemName, forbidden] of [
        ["use-virtual-keyboard", "drawer"],
        ["use-virtual-keyboard", "responsive-engine"],
        ["use-virtual-keyboard", "responsive-action-bar"],
        ["use-virtual-keyboard", "@base-ui/react"],
        ["use-virtual-keyboard", "cn"],
        ["use-virtual-keyboard", "lucide-react"],
        ["responsive-action-bar", "navbar"],
        ["responsive-action-bar", "use-scroll-state"],
        ["responsive-action-bar", "bar-retraction-lock-context"],
        ["responsive-action-bar", "use-nav-indicator"],
        ["responsive-action-bar", "nav-indicator-classes"],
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
        "responsive-navigation-menu",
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
            "Jbmanllr/shadcn-extended/responsive-overlay",
            "Jbmanllr/shadcn-extended/responsive-action-sheet",
            "Jbmanllr/shadcn-extended/responsive-navigation-menu",
            "Jbmanllr/shadcn-extended/use-input-capability",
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
        "responsive-navigation-menu",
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
        "responsive-overlay",
        "responsive-drilldown",
        "responsive-action-sheet",
        "responsive-dialog",
        "responsive-popover",
        "responsive-sheet",
        "responsive-dropdown-menu",
      ]) {
        expect(TIER1_CAPABILITY_ISOLATION_RULES).toHaveProperty(tier1Key)
        expect(ALL_CAPABILITY_ISOLATION_RULES).toHaveProperty(tier1Key)
      }

      for (const tier2Key of [
        "keyboard-shortcut-store",
        "picker-roving-navigation",
        "responsive-picker-frame",
        "selection-commit",
        "date-picker-base",
        "responsive-date-picker",
        "responsive-date-range-picker",
        "responsive-select",
      ]) {
        expect(ALL_CAPABILITY_ISOLATION_RULES).toHaveProperty(tier2Key)
      }

      expect(
        ALL_CAPABILITY_ISOLATION_RULES["scroll-progress"]
          ?.allowedTransitiveRegistryDeps,
      ).toEqual(["use-scroll-state", "button"])

      const overlayGraph = resolveTransitiveRegistryGraph(
        "responsive-overlay",
        itemsByName,
        ROOT_DIR,
      )
      expect(overlayGraph.found).toBe(true)
      expect(overlayGraph.registryDependencies.has("dialog")).toBe(false)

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

      const sheetGraph = resolveTransitiveRegistryGraph(
        "responsive-sheet",
        itemsByName,
        ROOT_DIR,
      )
      expect(sheetGraph.found).toBe(true)
      expect(sheetGraph.registryDependencies.has("dialog")).toBe(false)

      const dialogGraph = resolveTransitiveRegistryGraph(
        "responsive-dialog",
        itemsByName,
        ROOT_DIR,
      )
      expect(dialogGraph.found).toBe(true)
      expect(dialogGraph.registryDependencies.has("button")).toBe(true)
      expect(dialogGraph.registryDependencies.has("dialog")).toBe(true)

      const dropdownGraph = resolveTransitiveRegistryGraph(
        "responsive-dropdown-menu",
        itemsByName,
        ROOT_DIR,
      )
      expect(dropdownGraph.found).toBe(true)
      expect(
        dropdownGraph.registryDependencies.has("use-input-capability"),
      ).toBe(false)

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
            "Jbmanllr/shadcn-extended/input-capability-context",
            "Jbmanllr/shadcn-extended/media-query-store",
          ],
          files: [],
        },
        {
          name: "use-input-capability",
          dependencies: ["cn"],
          registryDependencies: ["Jbmanllr/shadcn-extended/responsive-engine"],
          files: [],
        },
        {
          name: "use-responsive-surface",
          dependencies: [],
          registryDependencies: [
            "Jbmanllr/shadcn-extended/use-input-capability",
          ],
          files: [],
        },
        {
          name: "responsive-dialog",
          dependencies: ["lucide-react"],
          registryDependencies: [
            "Jbmanllr/shadcn-extended/use-input-capability",
          ],
          files: [],
        },
        {
          name: "responsive-popover",
          dependencies: ["lucide-react"],
          registryDependencies: [
            "Jbmanllr/shadcn-extended/use-input-capability",
          ],
          files: [],
        },
        {
          name: "responsive-sheet",
          dependencies: ["lucide-react"],
          registryDependencies: [
            "Jbmanllr/shadcn-extended/use-input-capability",
          ],
          files: [],
        },
        {
          name: "responsive-dropdown-menu",
          dependencies: [],
          registryDependencies: [
            "Jbmanllr/shadcn-extended/use-input-capability",
          ],
          files: [],
        },
        {
          name: "keyboard-shortcut-store",
          dependencies: ["cn"],
          registryDependencies: ["Jbmanllr/shadcn-extended/responsive-engine"],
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
            "Jbmanllr/shadcn-extended/responsive-engine",
            "Jbmanllr/shadcn-extended/responsive-config",
            "Jbmanllr/shadcn-extended/input-capability-context",
          ],
          files: [],
        },
        {
          name: "responsive-drilldown",
          dependencies: ["vaul"],
          registryDependencies: [
            "separator",
            "dialog",
            "Jbmanllr/shadcn-extended/use-input-capability",
            "Jbmanllr/shadcn-extended/responsive-action-sheet",
          ],
          files: [],
        },
        {
          name: "picker-shell",
          dependencies: [],
          registryDependencies: ["Jbmanllr/shadcn-extended/responsive-engine"],
          files: [],
        },
        {
          name: "time-picker",
          dependencies: [],
          registryDependencies: ["Jbmanllr/shadcn-extended/responsive-engine"],
          files: [],
        },
        {
          name: "time-range-picker",
          dependencies: [],
          registryDependencies: [
            "Jbmanllr/shadcn-extended/responsive-engine",
            "Jbmanllr/shadcn-extended/responsive-config",
            "Jbmanllr/shadcn-extended/input-capability-context",
          ],
          files: [],
        },
        {
          name: "time-range-picker-base",
          dependencies: [],
          registryDependencies: [
            "Jbmanllr/shadcn-extended/responsive-config",
            "Jbmanllr/shadcn-extended/input-capability-context",
          ],
          files: [],
        },
        {
          name: "responsive-filters-context",
          dependencies: [],
          registryDependencies: ["Jbmanllr/shadcn-extended/responsive-engine"],
          files: [],
        },
        {
          name: "responsive-select",
          dependencies: [],
          registryDependencies: [
            "Jbmanllr/shadcn-extended/use-input-capability",
          ],
          files: [],
        },
        {
          name: "responsive-date-picker",
          dependencies: [],
          registryDependencies: [
            "Jbmanllr/shadcn-extended/use-input-capability",
          ],
          files: [],
        },
        {
          name: "responsive-date-range-picker",
          dependencies: [],
          registryDependencies: [
            "Jbmanllr/shadcn-extended/use-input-capability",
          ],
          files: [],
        },
        {
          name: "scroll-progress",
          dependencies: ["lucide-react"],
          registryDependencies: [
            "Jbmanllr/shadcn-extended/use-scroll-state",
            "Jbmanllr/shadcn-extended/use-responsive-surface",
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
            "Jbmanllr/shadcn-extended/responsive-engine",
          ],
          files: [],
        },
        {
          name: "picker-roving-navigation",
          type: "registry:lib",
          dependencies: ["cn", "@base-ui/react"],
          registryDependencies: [
            "button",
            "Jbmanllr/shadcn-extended/responsive-engine",
          ],
          files: [],
        },
        {
          name: "runtime-primitives",
          type: "registry:lib",
          dependencies: ["react", "cn"],
          registryDependencies: ["Jbmanllr/shadcn-extended/responsive-config"],
          files: [],
        },
        {
          name: "dom-utils",
          type: "registry:lib",
          dependencies: ["react-dom", "cn"],
          registryDependencies: ["Jbmanllr/shadcn-extended/runtime-primitives"],
          files: [],
        },
        {
          name: "roving-core",
          type: "registry:lib",
          dependencies: ["react", "cn"],
          registryDependencies: ["Jbmanllr/shadcn-extended/runtime-primitives"],
          files: [],
        },
        {
          name: "selection-commit-core",
          type: "registry:lib",
          dependencies: ["react"],
          registryDependencies: ["Jbmanllr/shadcn-extended/responsive-engine"],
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
        ["responsive-dialog", "lucide-react"],
        ["responsive-dialog", "use-input-capability"],
        ["responsive-popover", "lucide-react"],
        ["responsive-popover", "use-input-capability"],
        ["responsive-sheet", "lucide-react"],
        ["responsive-sheet", "use-input-capability"],
        ["responsive-dropdown-menu", "use-input-capability"],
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
        ["responsive-select", "use-input-capability"],
        ["responsive-date-picker", "use-input-capability"],
        ["responsive-date-range-picker", "use-input-capability"],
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

    it("registers picker-shell, responsive-picker-shell, and picker-tabs in INTERNAL_UI_ITEMS with strict isolation and zero widening of SHARED_INTERNAL_UI_ALLOWLIST", () => {
      const itemsByName = getAssembledRegistryMap()
      expect(INTERNAL_UI_ITEMS.has("picker-shell")).toBe(true)
      expect(INTERNAL_UI_ITEMS.has("responsive-picker-shell")).toBe(true)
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
      expect(entries).toEqual(["responsive-menu-parts", "faceted-filter-core"])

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
        "responsive-popover",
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

      const responsivePickerShellGraph = resolveTransitiveRegistryGraph(
        "responsive-picker-shell",
        itemsByName,
        ROOT_DIR,
      )
      expect(responsivePickerShellGraph.found).toBe(true)
      expect(
        responsivePickerShellGraph.registryDependencies.has("picker-shell"),
      ).toBe(true)
      expect(responsivePickerShellGraph.registryDependencies.has("tabs")).toBe(
        false,
      )
      expect(
        responsivePickerShellGraph.registryDependencies.has("calendar"),
      ).toBe(false)

      const responsiveTimePickerGraph = resolveTransitiveRegistryGraph(
        "responsive-time-picker",
        itemsByName,
        ROOT_DIR,
      )
      expect(responsiveTimePickerGraph.found).toBe(true)
      expect(
        responsiveTimePickerGraph.registryDependencies.has("time-picker-base"),
      ).toBe(true)
      expect(
        responsiveTimePickerGraph.registryDependencies.has(
          "responsive-picker-shell",
        ),
      ).toBe(true)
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
        "responsive-command",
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
          name: "responsive-time-picker",
          type: "registry:ui",
          dependencies: ["date-fns", "react-day-picker"],
          registryDependencies: [
            "tabs",
            "Jbmanllr/shadcn-extended/picker-tabs",
            "calendar",
            "Jbmanllr/shadcn-extended/date-picker-base",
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
            (e) =>
              e.includes("responsive-time-picker") && e.includes(forbidden),
          ),
          `Expected responsive-time-picker isolation error for "${forbidden}"`,
        ).toBe(true)
      }

      const responsiveTimeRangePickerGraph = resolveTransitiveRegistryGraph(
        "responsive-time-range-picker",
        itemsByName,
        ROOT_DIR,
      )
      expect(responsiveTimeRangePickerGraph.found).toBe(true)
      for (const expectedDep of [
        "time-range-picker-base",
        "responsive-picker-shell",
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
        "use-input-capability",
        "responsive-action-sheet",
        "responsive-command",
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
          name: "responsive-time-range-picker",
          type: "registry:ui",
          dependencies: ["date-fns", "react-day-picker"],
          registryDependencies: [
            "calendar",
            "Jbmanllr/shadcn-extended/date-picker-base",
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
              e.includes("responsive-time-range-picker") &&
              e.includes(forbidden),
          ),
          `Expected responsive-time-range-picker isolation error for "${forbidden}"`,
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
        "Jbmanllr/shadcn-extended/calendar-adapter",
      )
      expect(datePickerBase?.registryDependencies ?? []).toContain(
        "Jbmanllr/shadcn-extended/calendar-date-helpers",
      )

      const poisonedCalendarItems = [
        {
          name: "calendar-date-helpers",
          type: "registry:lib",
          dependencies: ["lucide-react", "date-fns"],
          registryDependencies: [
            "Jbmanllr/shadcn-extended/responsive-engine",
            "Jbmanllr/shadcn-extended/calendar-adapter",
            "Jbmanllr/shadcn-extended/date-picker-base",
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
            "Jbmanllr/shadcn-extended/date-picker-base",
            "Jbmanllr/shadcn-extended/responsive-picker-frame",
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
        "responsive-popover",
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
            "Jbmanllr/shadcn-extended/picker-tabs",
            "Jbmanllr/shadcn-extended/responsive-picker-shell",
            "Jbmanllr/shadcn-extended/date-picker-base",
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
        "responsive-popover",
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
            "Jbmanllr/shadcn-extended/responsive-overlay",
            "Jbmanllr/shadcn-extended/responsive-popover",
            "Jbmanllr/shadcn-extended/responsive-picker-frame",
            "Jbmanllr/shadcn-extended/responsive-picker-shell",
            "Jbmanllr/shadcn-extended/responsive-engine",
            "Jbmanllr/shadcn-extended/responsive-config",
            "Jbmanllr/shadcn-extended/input-capability-context",
            "Jbmanllr/shadcn-extended/date-picker-base",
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
