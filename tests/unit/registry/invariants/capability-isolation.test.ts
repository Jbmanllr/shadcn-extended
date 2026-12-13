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
    it("installs the overlay surface contract without a breakpoint engine or config", () => {
      const graph = resolveTransitiveRegistryGraph(
        "overlay-surface-contract",
        getAssembledRegistryMap(),
        ROOT_DIR,
      )
      expect([...graph.registryDependencies]).toEqual(["runtime-primitives"])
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

    it("keeps the shared overflow interaction independent of both lists and mobile presentations", () => {
      const graph = resolveTransitiveRegistryGraph(
        "overflow-list",
        getAssembledRegistryMap(),
        ROOT_DIR,
      )
      expect(graph.found).toBe(true)
      expect([...graph.registryDependencies].sort()).toEqual([
        "bar-retraction-lock-context",
        "button",
        "dom-utils",
        "dropdown-menu",
        "overflow-measurement",
        "runtime-primitives",
      ])
      for (const dependency of [
        "breadcrumb",
        "navigation-menu",
        "nav-entries",
        "drawer",
        "drilldown",
        "adaptive",
        "use-adaptive-overlay",
        "nav-list",
      ]) {
        const errors = validateCapabilityIsolation([
          {
            name: "overflow-list",
            type: "registry:ui",
            files: [],
            registryDependencies: [dependency],
          },
        ])
        expect(
          errors.some(
            (error) =>
              error.includes("overflow-list") && error.includes(dependency),
          ),
        ).toBe(true)
      }
    })

    it("keeps the standalone navigation entries independent of mobile presentations", () => {
      const items = getAssembledRegistryMap()
      const graph = resolveTransitiveRegistryGraph(
        "nav-entries",
        items,
        ROOT_DIR,
      )
      expect(graph.found).toBe(true)
      expect([...graph.registryDependencies].sort()).toEqual([
        "dom-utils",
        "navigation-menu",
      ])
      for (const dependency of [
        "drawer",
        "accordion",
        "drilldown",
        "adaptive",
        "use-adaptive-overlay",
        "nav-list",
      ]) {
        const errors = validateCapabilityIsolation([
          {
            name: "nav-entries",
            type: "registry:ui",
            files: [],
            registryDependencies: [dependency],
          },
        ])
        expect(
          errors.some(
            (error) =>
              error.includes("nav-entries") && error.includes(dependency),
          ),
        ).toBe(true)
      }
    })

    it("keeps the navigation overflow independent of breadcrumb and mobile presentations", () => {
      const items = getAssembledRegistryMap()
      const graph = resolveTransitiveRegistryGraph(
        "navigation-menu-overflow-list",
        items,
        ROOT_DIR,
      )
      expect(graph.found).toBe(true)
      expect([...graph.registryDependencies].sort()).toEqual([
        "bar-retraction-lock-context",
        "button",
        "dom-utils",
        "dropdown-menu",
        "nav-entries",
        "navigation-menu",
        "overflow-list",
        "overflow-measurement",
        "react-utils",
        "runtime-primitives",
      ])
      for (const dependency of [
        "breadcrumb",
        "drawer",
        "accordion",
        "drilldown",
        "adaptive",
        "use-adaptive-overlay",
        "nav-list",
      ]) {
        const errors = validateCapabilityIsolation([
          {
            name: "navigation-menu-overflow-list",
            type: "registry:ui",
            files: [],
            registryDependencies: [dependency],
          },
        ])
        expect(
          errors.some(
            (error) =>
              error.includes("navigation-menu-overflow-list") &&
              error.includes(dependency),
          ),
        ).toBe(true)
      }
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
        "nav-entries",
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
            "Jbmanllr/shadcn-extended/nav-list",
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
            "Jbmanllr/shadcn-extended/nav-list",
            "Jbmanllr/shadcn-extended/use-scroll-state",
            "Jbmanllr/shadcn-extended/bar-retraction-lock-context",
            "Jbmanllr/shadcn-extended/sample-ui",
          ],
          files: [],
        },
        {
          name: "nav-list",
          type: "registry:ui",
          dependencies: ["lucide-react"],
          registryDependencies: [
            "sheet",
            "Jbmanllr/shadcn-extended/sheet-surface",
            "Jbmanllr/shadcn-extended/adaptive-handle",
            "Jbmanllr/shadcn-extended/use-input-capability",
            "Jbmanllr/shadcn-extended/navbar",
            "Jbmanllr/shadcn-extended/use-scroll-state",
            "Jbmanllr/shadcn-extended/use-virtual-keyboard",
            "Jbmanllr/shadcn-extended/responsive-drilldown",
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

    it("enforces zero-dependency capability isolation on use-virtual-keyboard, use-staged-value, and tightened boundaries on action-bar", () => {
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

      const stagedGraph = resolveTransitiveRegistryGraph(
        "use-staged-value",
        itemsByName,
        ROOT_DIR,
      )
      expect(stagedGraph.found).toBe(true)
      expect(Array.from(stagedGraph.registryDependencies)).toEqual([])
      expect(
        Array.from(stagedGraph.transitiveDependencies).filter(
          (dep) => !dep.startsWith("@/"),
        ),
      ).toEqual(["react"])

      const actionBarGraph = resolveTransitiveRegistryGraph(
        "action-bar",
        itemsByName,
        ROOT_DIR,
      )
      expect(actionBarGraph.found).toBe(true)
      expect(Array.from(actionBarGraph.registryDependencies).sort()).toEqual([
        "badge",
        "button",
        "dom-utils",
        "input",
        "keyboard-shortcut-store",
        "react-utils",
        "runtime-primitives",
        "use-virtual-keyboard",
      ])
      for (const forbidden of [
        "drawer",
        "sheet",
        "sheet-surface",
        "drawer-surface",
        "dropdown-menu",
        "menu-list",
        "drilldown",
        "responsive-drilldown",
        "use-input-capability",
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
            "Jbmanllr/shadcn-extended/action-bar",
          ],
          files: [],
        },
        {
          name: "use-staged-value",
          type: "registry:hook",
          dependencies: ["@base-ui/react", "cn", "lucide-react"],
          registryDependencies: [
            "drawer",
            "Jbmanllr/shadcn-extended/responsive-engine",
          ],
          files: [],
        },
        {
          name: "action-bar",
          type: "registry:ui",
          dependencies: ["lucide-react", "class-variance-authority"],
          registryDependencies: [
            "drawer",
            "sheet",
            "dropdown-menu",
            "Jbmanllr/shadcn-extended/sheet-surface",
            "Jbmanllr/shadcn-extended/drawer-surface",
            "Jbmanllr/shadcn-extended/menu-list",
            "Jbmanllr/shadcn-extended/responsive-drilldown",
            "Jbmanllr/shadcn-extended/use-input-capability",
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
        ["use-virtual-keyboard", "action-bar"],
        ["use-virtual-keyboard", "@base-ui/react"],
        ["use-virtual-keyboard", "cn"],
        ["use-virtual-keyboard", "lucide-react"],
        ["use-staged-value", "drawer"],
        ["use-staged-value", "responsive-engine"],
        ["use-staged-value", "@base-ui/react"],
        ["use-staged-value", "cn"],
        ["use-staged-value", "lucide-react"],
        ["action-bar", "drawer"],
        ["action-bar", "sheet"],
        ["action-bar", "sheet-surface"],
        ["action-bar", "drawer-surface"],
        ["action-bar", "dropdown-menu"],
        ["action-bar", "menu-list"],
        ["action-bar", "responsive-drilldown"],
        ["action-bar", "use-input-capability"],
        ["action-bar", "navbar"],
        ["action-bar", "use-scroll-state"],
        ["action-bar", "bar-retraction-lock-context"],
        ["action-bar", "use-nav-indicator"],
        ["action-bar", "nav-indicator-classes"],
        ["action-bar", "lucide-react"],
        ["action-bar", "class-variance-authority"],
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
            "Jbmanllr/shadcn-extended/nav-list",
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
        "use-breadcrumb-collapse",
        "drilldown",
        "drawer-keyboard-shell",
        "alert-drawer",
        "use-staged-value",
        "action-bar",
        "menu-list",
        "nav-list",
      ]) {
        expect(TIER1_CAPABILITY_ISOLATION_RULES).toHaveProperty(tier1Key)
        expect(ALL_CAPABILITY_ISOLATION_RULES).toHaveProperty(tier1Key)
      }

      for (const tier2Key of [
        "calendar-date-helpers",
        "calendar-adapter",
        "facet-items",
        "keyboard-shortcut-store",
        "picker-value-utils",
        "picker-roving-navigation",
        "selection-commit",
        "picker-form-field",
        "picker-shell",
        "picker-tabs",
        "time-picker-base",
        "time-picker",
        "time-range-picker-base",
        "time-range-picker",
        "date-time-picker-base",
        "date-time-picker",
        "selection-commit-core",
        "faceted-filter",
        "command-panel",
      ]) {
        expect(ALL_CAPABILITY_ISOLATION_RULES).toHaveProperty(tier2Key)
      }

      expect(
        ALL_CAPABILITY_ISOLATION_RULES["scroll-progress"]
          ?.allowedTransitiveRegistryDeps,
      ).toEqual(["use-scroll-state", "button"])

      const drawerShellGraph = resolveTransitiveRegistryGraph(
        "drawer-keyboard-shell",
        itemsByName,
        ROOT_DIR,
      )
      expect(drawerShellGraph.found).toBe(true)
      expect(drawerShellGraph.registryDependencies.has("dialog")).toBe(false)
      expect(drawerShellGraph.registryDependencies.has("sheet")).toBe(false)
      expect(itemsByName.has("responsive-overlay")).toBe(false)
      expect(itemsByName.has("responsive-picker-shell")).toBe(false)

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
          name: "menu-list",
          dependencies: ["lucide-react"],
          registryDependencies: [
            "sheet",
            "Jbmanllr/shadcn-extended/sheet-surface",
            "Jbmanllr/shadcn-extended/adaptive-handle",
            "Jbmanllr/shadcn-extended/use-input-capability",
            "Jbmanllr/shadcn-extended/responsive-drilldown",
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
        ["react"],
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
        ["menu-list", "lucide-react"],
        ["menu-list", "sheet"],
        ["menu-list", "sheet-surface"],
        ["menu-list", "adaptive-handle"],
        ["menu-list", "use-input-capability"],
        ["menu-list", "responsive-drilldown"],
        ["keyboard-shortcut-store", "cn"],
        ["keyboard-shortcut-store", "responsive-engine"],
        ["selection-commit", "popover"],
        ["selection-commit", "lucide-react"],
        ["selection-commit", "responsive-engine"],
        ["selection-commit", "responsive-config"],
        ["selection-commit", "input-capability-context"],
        ["picker-shell", "responsive-engine"],
        ["time-picker", "responsive-engine"],
        ["time-range-picker", "responsive-engine"],
        ["time-range-picker", "responsive-config"],
        ["time-range-picker", "input-capability-context"],
        ["time-range-picker-base", "responsive-config"],
        ["time-range-picker-base", "input-capability-context"],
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
      ).toEqual(["react"])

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
            "Jbmanllr/shadcn-extended/use-adaptive-overlay",
            "Jbmanllr/shadcn-extended/responsive-engine",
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
            "Jbmanllr/shadcn-extended/use-adaptive-overlay",
            "Jbmanllr/shadcn-extended/responsive-engine",
            "Jbmanllr/shadcn-extended/use-input-capability",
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

    it("enforces Tier 1 isolation for use-breadcrumb-collapse", () => {
      const itemsByName = getAssembledRegistryMap()
      expect(TIER1_CAPABILITY_ISOLATION_RULES).toHaveProperty(
        "use-breadcrumb-collapse",
      )

      expect(
        validateCapabilityIsolation(itemsByName, {
          rootDir: ROOT_DIR,
          strictRuleKeys: true,
        }),
      ).toEqual([])

      const hookGraph = resolveTransitiveRegistryGraph(
        "use-breadcrumb-collapse",
        itemsByName,
        ROOT_DIR,
      )
      expect(hookGraph.found).toBe(true)
      expect(Array.from(hookGraph.registryDependencies).sort()).toEqual([
        "input-capability-context",
        "media-query-store",
        "responsive-config",
        "responsive-engine",
        "runtime-primitives",
        "use-responsive-surface",
      ])
      expect(
        Array.from(hookGraph.transitiveDependencies)
          .filter((dep) => !dep.startsWith("@/"))
          .sort(),
      ).toEqual(["react"])
      for (const forbidden of [
        "adaptive",
        "adaptive-handle",
        "breadcrumb",
        "dialog",
        "drawer",
        "sheet",
        "popover",
        "dropdown-menu",
        "menu-list",
        "use-adaptive-overlay",
        "use-input-capability",
      ]) {
        expect(hookGraph.registryDependencies.has(forbidden)).toBe(false)
      }

      const poisoned = [
        {
          name: "use-breadcrumb-collapse",
          type: "registry:hook",
          dependencies: ["cn", "@base-ui/react", "lucide-react"],
          registryDependencies: [
            "breadcrumb",
            "dialog",
            "drawer",
            "sheet",
            "dropdown-menu",
            "Jbmanllr/shadcn-extended/menu-list",
            "Jbmanllr/shadcn-extended/use-adaptive-overlay",
            "Jbmanllr/shadcn-extended/use-input-capability",
          ],
          files: [],
        },
      ]
      const errors = validateCapabilityIsolation(poisoned)
      for (const forbidden of [
        "cn",
        "@base-ui/react",
        "lucide-react",
        "breadcrumb",
        "dialog",
        "drawer",
        "sheet",
        "dropdown-menu",
        "menu-list",
        "use-adaptive-overlay",
        "use-input-capability",
      ]) {
        expect(
          errors.some(
            (e) =>
              e.includes("use-breadcrumb-collapse") && e.includes(forbidden),
          ),
          `Expected use-breadcrumb-collapse isolation error for "${forbidden}"`,
        ).toBe(true)
      }
    })
  },
)

it("isolates Breadcrumb Overflow List from navigation and adaptive presentations", () => {
  const name = "breadcrumb-overflow-list"
  const graph = resolveTransitiveRegistryGraph(
    name,
    getAssembledRegistryMap(),
    ROOT_DIR,
  )
  expect(graph.found).toBe(true)
  expect([...graph.registryDependencies].sort()).toEqual([
    "bar-retraction-lock-context",
    "breadcrumb",
    "button",
    "dom-utils",
    "dropdown-menu",
    "overflow-list",
    "overflow-measurement",
    "react-utils",
    "runtime-primitives",
  ])
  for (const dependency of [
    "navigation-menu",
    "nav-entries",
    "nav-list",
    "drawer",
    "drilldown",
    "adaptive",
    "use-adaptive-overlay",
    "use-breadcrumb-collapse",
  ]) {
    const errors = validateCapabilityIsolation([
      {
        name,
        type: "registry:ui",
        files: [],
        registryDependencies: [dependency],
      },
    ])
    expect(
      errors.some(
        (error) => error.includes(name) && error.includes(dependency),
      ),
    ).toBe(true)
  }
})
