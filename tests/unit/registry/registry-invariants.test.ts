import { describe, expect, it } from "vitest"

import { assembleRegistryObject } from "../../../scripts/build-registry.mjs"
import {
  validateCapabilityIsolation,
  validateImportSpecifier,
  validateManifestRegistryDependency,
} from "../../../scripts/check-registry-invariants.mjs"

describe("check-registry-invariants Tier 2 static rules", () => {
  it("rejects cmdk and other forbidden packages in imports", () => {
    expect(
      validateImportSpecifier("cmdk", "registry/base/ui/foo.tsx"),
    ).toContain("cmdk")
    expect(
      validateImportSpecifier("cmdk/subpath", "registry/base/ui/foo.tsx"),
    ).toContain("cmdk")
    expect(
      validateImportSpecifier(
        "@radix-ui/react-dialog",
        "registry/base/ui/foo.tsx",
      ),
    ).toContain("@radix-ui/react-dialog")
    expect(
      validateImportSpecifier("vaul", "registry/base/ui/foo.tsx"),
    ).toContain("vaul")
    expect(
      validateImportSpecifier("motion/react", "registry/base/ui/foo.tsx"),
    ).toContain("motion/react")
  })

  it("rejects root date-fns barrel imports while allowing date-fns/* subpaths", () => {
    expect(
      validateImportSpecifier(
        "date-fns",
        "registry/base/ui/pickers/date-picker-base.tsx",
      ),
    ).toContain("date-fns")
    expect(
      validateImportSpecifier(
        "date-fns/startOfMonth",
        "registry/base/ui/pickers/date-picker-base.tsx",
      ),
    ).toBeNull()
    expect(
      validateImportSpecifier(
        "date-fns/subMonths",
        "registry/base/ui/pickers/date-picker-base.tsx",
      ),
    ).toBeNull()
  })

  it("rejects root @base-ui/react barrel imports while allowing @base-ui/react/* subpaths", () => {
    expect(
      validateImportSpecifier(
        "@base-ui/react",
        "registry/base/ui/foundation/responsive-picker-frame.tsx",
      ),
    ).toContain("@base-ui/react")
    expect(
      validateImportSpecifier(
        "@base-ui/react/autocomplete",
        "registry/base/ui/pickers/responsive-command.tsx",
      ),
    ).toBeNull()
  })

  it("rejects host shadcn command registryDependency and relative registryDependencies", () => {
    expect(
      validateManifestRegistryDependency(
        "command",
        "registry/base/ui/pickers/responsive-command.manifest.json",
      ),
    ).toContain("command")
    expect(
      validateManifestRegistryDependency(
        "./responsive-engine",
        "registry/base/ui/foo.manifest.json",
      ),
    ).toContain("./responsive-engine")
    expect(
      validateManifestRegistryDependency(
        "Jbmanllr/shadcn-extended/responsive-command",
        "registry/base/ui/pickers/responsive-filters.manifest.json",
      ),
    ).toBeNull()
    expect(
      validateManifestRegistryDependency(
        "calendar",
        "registry/base/ui/pickers/date-picker-base.manifest.json",
      ),
    ).toBeNull()
  })

  it("verifies Tier 2 capability isolation across the full transitive registry graph", () => {
    const registry = assembleRegistryObject()
    expect(validateCapabilityIsolation(registry.items)).toEqual([])

    const leakyItems = [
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
    expect(
      errors.some(
        (e) =>
          e.includes("responsive-faceted-filter") &&
          e.includes("responsive-filters"),
      ),
    ).toBe(true)
    expect(
      errors.some(
        (e) =>
          e.includes("responsive-faceted-filter") &&
          e.includes("responsive-action-sheet"),
      ),
    ).toBe(true)
    expect(
      errors.some(
        (e) =>
          e.includes("responsive-faceted-filter") &&
          e.includes("responsive-command"),
      ),
    ).toBe(true)
    expect(
      errors.some(
        (e) =>
          e.includes("responsive-command") && e.includes("selection-commit"),
      ),
    ).toBe(true)
    expect(
      errors.some(
        (e) => e.includes("responsive-command") && e.includes("cmdk"),
      ),
    ).toBe(true)
    expect(
      errors.some(
        (e) => e.includes("responsive-command") && e.includes("@radix-ui/"),
      ),
    ).toBe(true)
    expect(
      errors.some(
        (e) =>
          e.includes("responsive-context-menu") && e.includes("dropdown-menu"),
      ),
    ).toBe(true)
  })
})
