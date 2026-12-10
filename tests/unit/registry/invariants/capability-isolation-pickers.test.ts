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

    it("enforces zero-Sheet isolation across all 15 public UI components and zero-responsive-drilldown on menus, lists, drilldown, and action-bar with negative controls", () => {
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

      const zeroDrilldownComponents = [
        "action-bar",
        "drilldown",
        "menu-list",
        "nav-list",
      ] as const

      for (const name of allPublicUiComponents) {
        const graph = resolveTransitiveRegistryGraph(
          name,
          itemsByName,
          ROOT_DIR,
        )
        expect(graph.found, `Missing ${name} in assembled registry`).toBe(true)
        for (const forbidden of [
          "sheet",
          "sheet-surface",
          "sheet-filters-surface",
          "responsive-overlay",
          "responsive-picker-shell",
        ]) {
          expect(
            graph.registryDependencies.has(forbidden),
            `${name} must not transitively depend on "${forbidden}"`,
          ).toBe(false)
        }
      }

      for (const name of zeroDrilldownComponents) {
        const graph = resolveTransitiveRegistryGraph(
          name,
          itemsByName,
          ROOT_DIR,
        )
        expect(
          graph.registryDependencies.has("responsive-drilldown"),
          `${name} must not transitively depend on "responsive-drilldown"`,
        ).toBe(false)
      }

      // Negative controls: leaking sheet or sheet-surface on ANY of the 15 public UI components
      // or responsive-drilldown on ActionBar / Drilldown / MenuList / NavList must fail loudly.
      const poisonedSheetLeak = allPublicUiComponents.map((name) => ({
        name,
        type: "registry:ui",
        dependencies: [],
        registryDependencies: ["sheet", "Jbmanllr/systheme/sheet-surface"],
        files: [],
      }))
      const sheetErrors = validateCapabilityIsolation(poisonedSheetLeak)
      for (const name of allPublicUiComponents) {
        expect(
          sheetErrors.some((e) => e.includes(name) && e.includes("sheet")),
          `Expected sheet isolation failure for ${name}`,
        ).toBe(true)
        expect(
          sheetErrors.some(
            (e) => e.includes(name) && e.includes("sheet-surface"),
          ),
          `Expected sheet-surface isolation failure for ${name}`,
        ).toBe(true)
      }

      const poisonedDrilldownLeak = zeroDrilldownComponents.map((name) => ({
        name,
        type: "registry:ui",
        dependencies: [],
        registryDependencies: ["Jbmanllr/systheme/responsive-drilldown"],
        files: [],
      }))
      const drilldownErrors = validateCapabilityIsolation(poisonedDrilldownLeak)
      for (const name of zeroDrilldownComponents) {
        expect(
          drilldownErrors.some(
            (e) => e.includes(name) && e.includes("responsive-drilldown"),
          ),
          `Expected responsive-drilldown isolation failure for ${name}`,
        ).toBe(true)
      }
    })
  },
)
