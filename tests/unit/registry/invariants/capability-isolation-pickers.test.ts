import { describe, expect, it } from "vitest"

import { getAssembledRegistryMap } from "../../../setup/registry-test-helpers"
import {
  ALL_CAPABILITY_ISOLATION_RULES,
  resolveTransitiveRegistryGraph,
  validateCapabilityIsolation,
} from "../../../../scripts/lib/capability-isolation.mjs"
import { ROOT_DIR } from "../../../../scripts/lib/registry-scan.mjs"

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
            "Jbmanllr/systheme/responsive-engine",
            "Jbmanllr/systheme/selection-commit",
            "Jbmanllr/systheme/use-input-capability",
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

    it("enforces zero-Sheet isolation across all 15 public UI components and zero-Drilldown on action-bar with negative controls", () => {
      const itemsByName = getAssembledRegistryMap()
      const allPublicUiComponents = [
        "action-bar",
        "adaptive",
        "alert-drawer",
        "by-input",
        "command-panel",
        "date-time-picker",
        "drawer-keyboard-shell",
        "drilldown",
        "faceted-filter",
        "menu-list",
        "nav-list",
        "navbar",
        "scroll-progress",
        "time-picker",
        "time-range-picker",
      ] as const
      expect(allPublicUiComponents).toHaveLength(15)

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

      // Negative controls: leaking sheet on ANY of the 15 public UI components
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
            "Jbmanllr/systheme/drilldown",
            "Jbmanllr/systheme/use-drilldown",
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
          registryDependencies: ["Jbmanllr/systheme/runtime-primitives"],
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
          registryDependencies: ["Jbmanllr/systheme/runtime-primitives"],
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
  },
)
