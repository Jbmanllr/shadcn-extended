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
    it("enforces strict capability isolation on systheme-date-time-picker (forbidding use-input-capability, responsive-action-sheet, systheme-command, and date-picker-base)", () => {
      const itemsByName = getAssembledRegistryMap()
      expect(ALL_CAPABILITY_ISOLATION_RULES).toHaveProperty(
        "systheme-date-time-picker",
      )

      const rdtpGraph = resolveTransitiveRegistryGraph(
        "systheme-date-time-picker",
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
          `Expected systheme-date-time-picker to include "${required}"`,
        ).toBe(true)
      }
      expect(
        rdtpGraph.transitiveDependencies.has("@systheme/time@^0.1.0"),
      ).toBe(true)

      for (const forbidden of [
        "use-input-capability",
        "responsive-action-sheet",
        "systheme-command",
        "date-picker-base",
      ]) {
        expect(rdtpGraph.registryDependencies.has(forbidden)).toBe(false)
      }

      const poisonedResponsiveDateTime = [
        {
          name: "systheme-date-time-picker",
          type: "registry:ui",
          dependencies: ["vaul"],
          registryDependencies: [
            "Jbmanllr/systheme/use-input-capability",
            "Jbmanllr/systheme/responsive-action-sheet",
            "Jbmanllr/systheme/systheme-command",
            "Jbmanllr/systheme/date-picker-base",
          ],
          files: [],
        },
      ]

      const errors = validateCapabilityIsolation(poisonedResponsiveDateTime)
      for (const forbidden of [
        "use-input-capability",
        "responsive-action-sheet",
        "systheme-command",
        "date-picker-base",
        "vaul",
      ]) {
        expect(
          errors.some(
            (e) =>
              e.includes("systheme-date-time-picker") && e.includes(forbidden),
          ),
          `Expected systheme-date-time-picker isolation error for "${forbidden}"`,
        ).toBe(true)
      }
    })

    it("enforces authored-dependency capability isolation on systheme-combobox and systheme-hover-card while stopping at external stock host items", () => {
      const itemsByName = getAssembledRegistryMap()

      const comboboxGraph = resolveTransitiveRegistryGraph(
        "systheme-combobox",
        itemsByName,
        ROOT_DIR,
      )
      expect(comboboxGraph.found).toBe(true)
      for (const forbidden of [
        "combobox",
        "responsive-action-sheet",
        "systheme-command",
        "use-async-facet-items",
        "use-virtual-facet-list",
        "dropdown-menu",
      ]) {
        expect(comboboxGraph.registryDependencies.has(forbidden)).toBe(false)
      }

      const hoverCardGraph = resolveTransitiveRegistryGraph(
        "systheme-hover-card",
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
        "systheme-command",
        "tooltip",
        "dropdown-menu",
      ]) {
        expect(hoverCardGraph.registryDependencies.has(forbidden)).toBe(false)
      }

      const poisonedItems = [
        {
          name: "systheme-combobox",
          type: "registry:ui",
          dependencies: ["cmdk"],
          registryDependencies: [
            "combobox",
            "dropdown-menu",
            "Jbmanllr/systheme/responsive-action-sheet",
            "Jbmanllr/systheme/systheme-command",
            "Jbmanllr/systheme/use-async-facet-items",
            "Jbmanllr/systheme/use-virtual-facet-list",
          ],
          files: [],
        },
        {
          name: "systheme-hover-card",
          type: "registry:ui",
          dependencies: ["lucide-react", "vaul"],
          registryDependencies: [
            "tooltip",
            "dropdown-menu",
            "Jbmanllr/systheme/responsive-action-sheet",
            "Jbmanllr/systheme/systheme-command",
          ],
          files: [],
        },
      ]

      const errors = validateCapabilityIsolation(poisonedItems)
      for (const [itemName, forbidden] of [
        ["systheme-combobox", "combobox"],
        ["systheme-combobox", "responsive-action-sheet"],
        ["systheme-combobox", "systheme-command"],
        ["systheme-combobox", "use-async-facet-items"],
        ["systheme-combobox", "use-virtual-facet-list"],
        ["systheme-combobox", "dropdown-menu"],
        ["systheme-combobox", "cmdk"],
        ["systheme-hover-card", "responsive-action-sheet"],
        ["systheme-hover-card", "systheme-command"],
        ["systheme-hover-card", "tooltip"],
        ["systheme-hover-card", "dropdown-menu"],
        ["systheme-hover-card", "lucide-react"],
        ["systheme-hover-card", "vaul"],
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
        "systheme-dialog",
        "systheme-popover",
        "systheme-alert-dialog",
        "systheme-hover-card",
        "systheme-dropdown-menu",
        "systheme-context-menu",
        "systheme-menubar",
        "systheme-breadcrumb",
        "systheme-navigation-menu",
        "systheme-action-bar",
        "systheme-inspector",
        "systheme-select",
        "systheme-combobox",
        "systheme-command-dialog",
        "systheme-faceted-filter",
        "systheme-filters",
        "systheme-date-picker",
        "systheme-date-range-picker",
        "systheme-time-picker",
        "systheme-time-range-picker",
        "systheme-date-time-picker",
      ] as const
      expect(nonSheetAdaptiveComponents).toHaveLength(21)

      const zeroDrilldownComponents = [
        "systheme-dropdown-menu",
        "systheme-context-menu",
        "systheme-menubar",
        "systheme-action-bar",
        "systheme-breadcrumb",
        "systheme-filters",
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
