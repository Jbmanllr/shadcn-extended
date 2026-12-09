import { describe, expect, it } from "vitest"

import { getAssembledRegistryMap } from "../../../setup/registry-test-helpers"
import {
  ALL_CAPABILITY_ISOLATION_RULES,
  resolveTransitiveRegistryGraph,
  validateCapabilityIsolation,
} from "../../../../scripts/lib/capability-isolation.mjs"
import { ROOT_DIR } from "../../../../scripts/lib/registry-scan.mjs"

describe(
  "capability-isolation transitive dependency rules (pickers & hover-card)",
  { timeout: 15_000 },
  () => {
    it("enforces strict capability isolation on adaptive-date-time-picker (forbidding use-input-capability, responsive-action-sheet, command-panel, and date-picker-base)", () => {
      const itemsByName = getAssembledRegistryMap()
      expect(ALL_CAPABILITY_ISOLATION_RULES).toHaveProperty(
        "adaptive-date-time-picker",
      )

      const rdtpGraph = resolveTransitiveRegistryGraph(
        "adaptive-date-time-picker",
        itemsByName,
        ROOT_DIR,
      )
      expect(rdtpGraph.found).toBe(true)

      for (const required of [
        "calendar-adapter",
        "calendar-date-helpers",
        "date-time-picker-base",
        "picker-shell",
        "picker-tabs",
        "tabs",
      ]) {
        expect(
          rdtpGraph.registryDependencies.has(required),
          `Expected adaptive-date-time-picker to include "${required}"`,
        ).toBe(true)
      }
      expect(
        rdtpGraph.transitiveDependencies.has("@systheme/time@^0.1.0"),
      ).toBe(true)

      for (const forbidden of [
        "use-input-capability",
        "responsive-action-sheet",
        "command-panel",
        "date-picker-base",
      ]) {
        expect(rdtpGraph.registryDependencies.has(forbidden)).toBe(false)
      }

      const poisonedResponsiveDateTime = [
        {
          name: "adaptive-date-time-picker",
          type: "registry:ui",
          dependencies: ["vaul"],
          registryDependencies: [
            "Jbmanllr/systheme/use-input-capability",
            "Jbmanllr/systheme/responsive-action-sheet",
            "Jbmanllr/systheme/command-panel",
            "Jbmanllr/systheme/date-picker-base",
          ],
          files: [],
        },
      ]

      const errors = validateCapabilityIsolation(poisonedResponsiveDateTime)
      for (const forbidden of [
        "use-input-capability",
        "responsive-action-sheet",
        "command-panel",
        "date-picker-base",
        "vaul",
      ]) {
        expect(
          errors.some(
            (e) =>
              e.includes("adaptive-date-time-picker") && e.includes(forbidden),
          ),
          `Expected adaptive-date-time-picker isolation error for "${forbidden}"`,
        ).toBe(true)
      }
    })

    it("enforces authored-dependency capability isolation on adaptive-combobox and adaptive-hover-card while stopping at external stock host items", () => {
      const itemsByName = getAssembledRegistryMap()

      const comboboxGraph = resolveTransitiveRegistryGraph(
        "adaptive-combobox",
        itemsByName,
        ROOT_DIR,
      )
      expect(comboboxGraph.found).toBe(true)
      for (const forbidden of [
        "combobox",
        "responsive-action-sheet",
        "command-panel",
        "use-async-facet-items",
        "use-virtual-facet-list",
        "dropdown-menu",
      ]) {
        expect(comboboxGraph.registryDependencies.has(forbidden)).toBe(false)
      }

      const hoverCardGraph = resolveTransitiveRegistryGraph(
        "adaptive-hover-card",
        itemsByName,
        ROOT_DIR,
      )
      expect(hoverCardGraph.found).toBe(true)
      expect(hoverCardGraph.registryDependencies.has("sheet")).toBe(false)
      expect(hoverCardGraph.registryDependencies.has("sheet-surface")).toBe(
        false,
      )
      expect(hoverCardGraph.registryDependencies.has("drawer")).toBe(true)
      expect(hoverCardGraph.transitiveDependencies.has("lucide-react")).toBe(
        false,
      )
      for (const forbidden of [
        "responsive-action-sheet",
        "command-panel",
        "tooltip",
        "dropdown-menu",
      ]) {
        expect(hoverCardGraph.registryDependencies.has(forbidden)).toBe(false)
      }

      const poisonedItems = [
        {
          name: "adaptive-combobox",
          type: "registry:ui",
          dependencies: ["cmdk"],
          registryDependencies: [
            "combobox",
            "dropdown-menu",
            "Jbmanllr/systheme/responsive-action-sheet",
            "Jbmanllr/systheme/command-panel",
            "Jbmanllr/systheme/use-async-facet-items",
            "Jbmanllr/systheme/use-virtual-facet-list",
          ],
          files: [],
        },
        {
          name: "adaptive-hover-card",
          type: "registry:ui",
          dependencies: ["lucide-react", "vaul"],
          registryDependencies: [
            "tooltip",
            "dropdown-menu",
            "Jbmanllr/systheme/responsive-action-sheet",
            "Jbmanllr/systheme/command-panel",
          ],
          files: [],
        },
      ]

      const errors = validateCapabilityIsolation(poisonedItems)
      for (const [itemName, forbidden] of [
        ["adaptive-combobox", "combobox"],
        ["adaptive-combobox", "responsive-action-sheet"],
        ["adaptive-combobox", "command-panel"],
        ["adaptive-combobox", "use-async-facet-items"],
        ["adaptive-combobox", "use-virtual-facet-list"],
        ["adaptive-combobox", "dropdown-menu"],
        ["adaptive-combobox", "cmdk"],
        ["adaptive-hover-card", "responsive-action-sheet"],
        ["adaptive-hover-card", "command-panel"],
        ["adaptive-hover-card", "tooltip"],
        ["adaptive-hover-card", "dropdown-menu"],
        ["adaptive-hover-card", "lucide-react"],
        ["adaptive-hover-card", "vaul"],
      ] as const) {
        expect(
          errors.some((e) => e.includes(itemName) && e.includes(forbidden)),
          `Expected ${itemName} isolation error for "${forbidden}"`,
        ).toBe(true)
      }
    })

    it("enforces zero-Sheet isolation on all 21 non-Sheet default adaptive components and zero-drilldown on default menus and Drawer Filters with negative controls", () => {
      const itemsByName = getAssembledRegistryMap()
      const nonSheetAdaptiveComponents = [
        "adaptive-dialog",
        "adaptive-popover",
        "adaptive-alert-dialog",
        "adaptive-hover-card",
        "adaptive-dropdown-menu",
        "adaptive-context-menu",
        "adaptive-menubar",
        "adaptive-breadcrumb",
        "adaptive-navigation-menu",
        "adaptive-action-bar",
        "adaptive-inspector",
        "adaptive-select",
        "adaptive-combobox",
        "adaptive-command-dialog",
        "adaptive-faceted-filter",
        "adaptive-filters",
        "adaptive-date-picker",
        "adaptive-date-range-picker",
        "adaptive-time-picker",
        "adaptive-time-range-picker",
        "adaptive-date-time-picker",
      ] as const
      expect(nonSheetAdaptiveComponents).toHaveLength(21)

      const zeroDrilldownComponents = [
        "adaptive-dropdown-menu",
        "adaptive-context-menu",
        "adaptive-menubar",
        "adaptive-action-bar",
        "adaptive-breadcrumb",
        "adaptive-filters",
      ] as const

      for (const name of nonSheetAdaptiveComponents) {
        const graph = resolveTransitiveRegistryGraph(
          name,
          itemsByName,
          ROOT_DIR,
        )
        expect(graph.found, `Missing ${name} in assembled registry`).toBe(true)
        for (const forbidden of [
          "sheet",
          "sheet-surface",
          "action-sheet-sheet-surface",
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

      // Negative controls: leaking sheet-surface on any of the 21 non-Sheet components
      // or responsive-drilldown on default menus / Drawer Filters must fail loudly.
      const poisonedSheetLeak = nonSheetAdaptiveComponents.map((name) => ({
        name,
        type: "registry:ui",
        dependencies: [],
        registryDependencies: ["sheet", "Jbmanllr/systheme/sheet-surface"],
        files: [],
      }))
      const sheetErrors = validateCapabilityIsolation(poisonedSheetLeak)
      for (const name of nonSheetAdaptiveComponents) {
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
