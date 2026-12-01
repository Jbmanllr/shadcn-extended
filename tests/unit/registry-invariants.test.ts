import { describe, expect, it } from "vitest"

import {
  validateImportSpecifier,
  validateManifestRegistryDependency,
} from "../../scripts/check-registry-invariants.mjs"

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
        "registry/base/ui/date-picker-base.tsx",
      ),
    ).toContain("date-fns")
    expect(
      validateImportSpecifier(
        "date-fns/startOfMonth",
        "registry/base/ui/date-picker-base.tsx",
      ),
    ).toBeNull()
    expect(
      validateImportSpecifier(
        "date-fns/subMonths",
        "registry/base/ui/date-picker-base.tsx",
      ),
    ).toBeNull()
  })

  it("rejects root @base-ui/react barrel imports while allowing @base-ui/react/* subpaths", () => {
    expect(
      validateImportSpecifier(
        "@base-ui/react",
        "registry/base/ui/responsive-picker-frame.tsx",
      ),
    ).toContain("@base-ui/react")
    expect(
      validateImportSpecifier(
        "@base-ui/react/autocomplete",
        "registry/base/ui/responsive-command.tsx",
      ),
    ).toBeNull()
  })

  it("rejects host shadcn command registryDependency and relative registryDependencies", () => {
    expect(
      validateManifestRegistryDependency(
        "command",
        "registry/base/ui/responsive-command.manifest.json",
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
        "registry/base/ui/responsive-filters.manifest.json",
      ),
    ).toBeNull()
    expect(
      validateManifestRegistryDependency(
        "calendar",
        "registry/base/ui/date-picker-base.manifest.json",
      ),
    ).toBeNull()
  })
})
