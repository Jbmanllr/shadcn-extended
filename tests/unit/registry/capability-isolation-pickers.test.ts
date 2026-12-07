import { describe, expect, it } from "vitest"

import { getAssembledRegistryMap } from "../../setup/registry-test-helpers"
import {
  ALL_CAPABILITY_ISOLATION_RULES,
  resolveTransitiveRegistryGraph,
  validateCapabilityIsolation,
} from "../../../scripts/lib/capability-isolation.mjs"
import { ROOT_DIR } from "../../../scripts/lib/registry-scan.mjs"

describe(
  "capability-isolation transitive dependency rules (pickers & hover-card)",
  { timeout: 15_000 },
  () => {
    it("enforces strict capability isolation on responsive-date-time-picker (forbidding use-input-capability, responsive-action-sheet, responsive-command, and date-picker-base)", () => {
      const itemsByName = getAssembledRegistryMap()
      expect(ALL_CAPABILITY_ISOLATION_RULES).toHaveProperty(
        "responsive-date-time-picker",
      )

      const rdtpGraph = resolveTransitiveRegistryGraph(
        "responsive-date-time-picker",
        itemsByName,
        ROOT_DIR,
      )
      expect(rdtpGraph.found).toBe(true)

      for (const required of [
        "calendar-adapter",
        "calendar-date-helpers",
        "date-time-picker-base",
        "responsive-picker-shell",
        "picker-tabs",
        "tabs",
      ]) {
        expect(
          rdtpGraph.registryDependencies.has(required),
          `Expected responsive-date-time-picker to include "${required}"`,
        ).toBe(true)
      }
      expect(
        rdtpGraph.transitiveDependencies.has("@shadcn-extended/time@^0.1.0"),
      ).toBe(true)

      for (const forbidden of [
        "use-input-capability",
        "responsive-action-sheet",
        "responsive-command",
        "date-picker-base",
      ]) {
        expect(rdtpGraph.registryDependencies.has(forbidden)).toBe(false)
      }

      const poisonedResponsiveDateTime = [
        {
          name: "responsive-date-time-picker",
          type: "registry:ui",
          dependencies: ["vaul"],
          registryDependencies: [
            "Jbmanllr/shadcn-extended/use-input-capability",
            "Jbmanllr/shadcn-extended/responsive-action-sheet",
            "Jbmanllr/shadcn-extended/responsive-command",
            "Jbmanllr/shadcn-extended/date-picker-base",
          ],
          files: [],
        },
      ]

      const errors = validateCapabilityIsolation(poisonedResponsiveDateTime)
      for (const forbidden of [
        "use-input-capability",
        "responsive-action-sheet",
        "responsive-command",
        "date-picker-base",
        "vaul",
      ]) {
        expect(
          errors.some(
            (e) =>
              e.includes("responsive-date-time-picker") &&
              e.includes(forbidden),
          ),
          `Expected responsive-date-time-picker isolation error for "${forbidden}"`,
        ).toBe(true)
      }
    })

    it("enforces authored-dependency capability isolation on responsive-combobox and responsive-hover-card while stopping at external stock host items", () => {
      const itemsByName = getAssembledRegistryMap()

      const comboboxGraph = resolveTransitiveRegistryGraph(
        "responsive-combobox",
        itemsByName,
        ROOT_DIR,
      )
      expect(comboboxGraph.found).toBe(true)
      for (const forbidden of [
        "combobox",
        "responsive-action-sheet",
        "responsive-command",
        "use-async-facet-items",
        "use-virtual-facet-list",
        "dropdown-menu",
      ]) {
        expect(comboboxGraph.registryDependencies.has(forbidden)).toBe(false)
      }

      const hoverCardGraph = resolveTransitiveRegistryGraph(
        "responsive-hover-card",
        itemsByName,
        ROOT_DIR,
      )
      expect(hoverCardGraph.found).toBe(true)
      expect(hoverCardGraph.registryDependencies.has("sheet")).toBe(true)
      // Stock "sheet" imports lucide-react, but traversal stops at external stock host items.
      expect(hoverCardGraph.transitiveDependencies.has("lucide-react")).toBe(
        false,
      )
      for (const forbidden of [
        "responsive-action-sheet",
        "responsive-command",
        "tooltip",
        "dropdown-menu",
      ]) {
        expect(hoverCardGraph.registryDependencies.has(forbidden)).toBe(false)
      }

      const poisonedItems = [
        {
          name: "responsive-combobox",
          type: "registry:ui",
          dependencies: ["cmdk"],
          registryDependencies: [
            "combobox",
            "dropdown-menu",
            "Jbmanllr/shadcn-extended/responsive-action-sheet",
            "Jbmanllr/shadcn-extended/responsive-command",
            "Jbmanllr/shadcn-extended/use-async-facet-items",
            "Jbmanllr/shadcn-extended/use-virtual-facet-list",
          ],
          files: [],
        },
        {
          name: "responsive-hover-card",
          type: "registry:ui",
          dependencies: ["lucide-react", "vaul"],
          registryDependencies: [
            "tooltip",
            "dropdown-menu",
            "Jbmanllr/shadcn-extended/responsive-action-sheet",
            "Jbmanllr/shadcn-extended/responsive-command",
          ],
          files: [],
        },
      ]

      const errors = validateCapabilityIsolation(poisonedItems)
      for (const [itemName, forbidden] of [
        ["responsive-combobox", "combobox"],
        ["responsive-combobox", "responsive-action-sheet"],
        ["responsive-combobox", "responsive-command"],
        ["responsive-combobox", "use-async-facet-items"],
        ["responsive-combobox", "use-virtual-facet-list"],
        ["responsive-combobox", "dropdown-menu"],
        ["responsive-combobox", "cmdk"],
        ["responsive-hover-card", "responsive-action-sheet"],
        ["responsive-hover-card", "responsive-command"],
        ["responsive-hover-card", "tooltip"],
        ["responsive-hover-card", "dropdown-menu"],
        ["responsive-hover-card", "lucide-react"],
        ["responsive-hover-card", "vaul"],
      ] as const) {
        expect(
          errors.some((e) => e.includes(itemName) && e.includes(forbidden)),
          `Expected ${itemName} isolation error for "${forbidden}"`,
        ).toBe(true)
      }
    })
  },
)
