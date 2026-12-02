import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { ALIAS_ROOTS } from "../../../vite.config"
import { assembleRegistryObject } from "../../../scripts/build-registry.mjs"
import {
  validateImportSpecifier,
  validateLayerImport,
  validateManifestDependencySync,
  validateManifestFilesCoverage,
  validateManifestRegistryDependency,
} from "../../../scripts/check-registry-invariants.mjs"
import {
  resolveTransitiveRegistryGraph,
  validateCapabilityIsolation,
} from "../../../scripts/lib/capability-isolation.mjs"
import {
  extractImportSpecifiers,
  ROOT_DIR,
} from "../../../scripts/lib/registry-scan.mjs"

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

    const itemsByName = new Map<string, Record<string, unknown>>()
    for (const item of registry.items) {
      if (typeof item.name === "string") {
        itemsByName.set(item.name, item)
      }
    }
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
      responsiveFacetedGraph.registryDependencies.has("use-async-facet-items"),
    ).toBe(false)
    expect(
      responsiveFacetedGraph.registryDependencies.has("use-virtual-facet-list"),
    ).toBe(false)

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
          e.includes("responsive-faceted-filter") &&
          e.includes("use-async-facet-items"),
      ),
    ).toBe(true)
    expect(
      errors.some(
        (e) =>
          e.includes("responsive-faceted-filter") &&
          e.includes("use-virtual-facet-list"),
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
    expect(Array.from(virtualHookGraph.registryDependencies)).toEqual([
      "facet-items",
    ])
    expect(virtualHookGraph.transitiveDependencies.has("@base-ui/react")).toBe(
      false,
    )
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
            path: "registry/base/hooks/use-virtual-facet-list.ts",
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
          (e) => e.includes("use-virtual-facet-list") && e.includes(forbidden),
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
    expect(Array.from(asyncHookGraph.registryDependencies)).toEqual([
      "facet-items",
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
            path: "registry/base/hooks/use-async-facet-items.ts",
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

  it("extracts import specifiers via TypeScript AST without false positives in comments or strings", () => {
    const source = [
      '// import { fake } from "cmdk"',
      '/* export * from "@radix-ui/react-dialog" */',
      'const doc = `import x from "vaul"`',
      'import type { Foo } from "@/lib/responsive-engine"',
      'import { cn } from "cn"',
      'export { bar } from "@base-ui/react/dialog"',
      'async function load() { return import("@/hooks/use-responsive-surface") }',
    ].join("\n")

    expect(extractImportSpecifiers(source, "sample.tsx")).toEqual([
      "@/lib/responsive-engine",
      "cn",
      "@base-ui/react/dialog",
      "@/hooks/use-responsive-surface",
    ])
  })

  it("enforces unidirectional layer boundaries and forbids relative imports in registry/base/", () => {
    const foundationUiNames = new Set(["responsive-overlay"])
    const stockUiNames = new Set(["dialog"])

    expect(
      validateLayerImport(
        "registry/base/lib/responsive-engine.ts",
        "./responsive-config",
      ),
    ).toContain("Relative import")

    expect(
      validateLayerImport(
        "registry/base/lib/responsive-engine.ts",
        "@/hooks/use-responsive-surface",
      ),
    ).toContain("Layer violation")

    expect(
      validateLayerImport(
        "registry/base/hooks/use-responsive-surface.ts",
        "@/components/ui/responsive-overlay",
      ),
    ).toContain("Layer violation")

    expect(
      validateLayerImport(
        "registry/base/hooks/use-virtual-facet-list.ts",
        "@/components/ui/faceted-filter",
      ),
    ).toContain("Layer violation")

    expect(
      validateLayerImport(
        "registry/base/hooks/use-virtual-facet-list.ts",
        "@/lib/facet-items",
      ),
    ).toBeNull()

    expect(
      validateLayerImport(
        "registry/base/hooks/use-async-facet-items.ts",
        "@/components/ui/faceted-filter",
      ),
    ).toContain("Layer violation")

    expect(
      validateLayerImport(
        "registry/base/hooks/use-async-facet-items.ts",
        "@/lib/facet-items",
      ),
    ).toBeNull()

    expect(
      validateLayerImport(
        "registry/base/ui/foundation/responsive-overlay.tsx",
        "@/components/ui/responsive-dialog",
        { foundationUiNames, stockUiNames },
      ),
    ).toContain("Layer violation")

    expect(
      validateLayerImport(
        "registry/base/ui/foundation/responsive-overlay.tsx",
        "@/components/ui/dialog",
        { foundationUiNames, stockUiNames },
      ),
    ).toBeNull()

    expect(
      validateLayerImport(
        "registry/base/ui/overlays/responsive-dialog.tsx",
        "@/components/ui/responsive-overlay",
        { foundationUiNames, stockUiNames },
      ),
    ).toBeNull()
  })

  it("detects orphan source files, missing nested UI targets, and manifest-import dependency drift", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "shadcn-inv-test-"))
    try {
      const manifestPath = path.join(
        tmpDir,
        "registry/base/ui/overlays/demo-ui.manifest.json",
      )
      const uiFilePath = path.join(
        tmpDir,
        "registry/base/ui/overlays/demo-ui.tsx",
      )
      const orphanPath = path.join(
        tmpDir,
        "registry/base/ui/overlays/orphan-helper.tsx",
      )
      fs.mkdirSync(path.dirname(manifestPath), { recursive: true })
      fs.writeFileSync(
        manifestPath,
        JSON.stringify({
          name: "demo-ui",
          files: [
            {
              path: "registry/base/ui/overlays/demo-ui.tsx",
              type: "registry:ui",
            },
          ],
        }),
      )
      fs.writeFileSync(uiFilePath, "export const x = 1\n")
      fs.writeFileSync(orphanPath, "export const y = 2\n")

      const coverageErrors = validateManifestFilesCoverage(
        [{ category: "ui", fullPath: manifestPath }],
        [manifestPath, uiFilePath, orphanPath],
        tmpDir,
      )
      expect(
        coverageErrors.some((e) => e.includes('target "@ui/demo-ui.tsx"')),
      ).toBe(true)
      expect(
        coverageErrors.some(
          (e) => e.includes("Orphan") && e.includes("orphan-helper.tsx"),
        ),
      ).toBe(true)
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }

    const syncErrors = validateManifestDependencySync(
      [
        {
          name: "base-lib",
          dependencies: [],
          registryDependencies: [],
          files: [
            {
              path: "registry/base/lib/base-lib.ts",
              content: "export const a = 1",
            },
          ],
        },
        {
          name: "consumer-ui",
          dependencies: [],
          registryDependencies: ["button", "base-lib"],
          files: [
            {
              path: "registry/base/ui/overlays/consumer-ui.tsx",
              content: [
                'import { a } from "@/lib/base-lib"',
                'import { Dialog } from "@/components/ui/dialog"',
                'import { cn } from "cn"',
                "export { a, Dialog, cn }",
              ].join("\n"),
            },
          ],
        },
      ],
      { stockUiNames: new Set(["button", "dialog"]) },
    )

    expect(
      syncErrors.some((e) => e.includes('internal item "base-lib" without')),
    ).toBe(true)
    expect(
      syncErrors.some((e) => e.includes('without declaring "dialog"')),
    ).toBe(true)
    expect(syncErrors.some((e) => e.includes('imports npm package "cn"'))).toBe(
      true,
    )
    expect(
      syncErrors.some((e) =>
        e.includes('unused host registryDependency "button"'),
      ),
    ).toBe(true)
  })

  it("rejects unused internal registryDependencies and versioned forbidden packages", () => {
    const syncErrors = validateManifestDependencySync([
      {
        name: "base-lib",
        files: [
          { path: "registry/base/lib/base-lib.ts", content: "export {}" },
        ],
      },
      {
        name: "consumer-ui",
        registryDependencies: ["Jbmanllr/shadcn-extended/base-lib"],
        files: [
          {
            path: "registry/base/ui/overlays/consumer-ui.tsx",
            content: "export const x = 1",
          },
        ],
      },
    ])
    expect(
      syncErrors.some((e) =>
        e.includes(
          'unused internal registryDependency "Jbmanllr/shadcn-extended/base-lib"',
        ),
      ),
    ).toBe(true)

    const isolationErrors = validateCapabilityIsolation([
      {
        name: "responsive-alert-dialog",
        dependencies: ["lucide-react@^1.0.0"],
        files: [],
      },
    ])
    expect(isolationErrors.some((e) => e.includes("lucide-react@^1.0.0"))).toBe(
      true,
    )
  })

  it("keeps tsconfig.json and vite.config.ts alias resolution precedence aligned", () => {
    const tsconfig = JSON.parse(
      fs.readFileSync(path.join(ROOT_DIR, "tsconfig.json"), "utf8"),
    ) as { compilerOptions: { paths: Record<string, readonly string[]> } }

    const uiPaths = tsconfig.compilerOptions.paths["@/components/ui/*"] ?? []
    expect(uiPaths[0]).toBe("./src/components/ui/*")

    const uiAlias = ALIAS_ROOTS.find(
      (entry) => entry.prefix === "@/components/ui/",
    )
    expect(uiAlias?.directories[0]).toBe(
      path.resolve(ROOT_DIR, "src/components/ui"),
    )
    expect(uiAlias?.directories[1]).toBe(
      path.resolve(ROOT_DIR, "registry/base/ui/foundation"),
    )

    const libAlias = ALIAS_ROOTS.find((entry) => entry.prefix === "@/lib/")
    expect(libAlias?.directories).toEqual([
      path.resolve(ROOT_DIR, "src/lib"),
      path.resolve(ROOT_DIR, "registry/base/lib"),
    ])
  })
})
