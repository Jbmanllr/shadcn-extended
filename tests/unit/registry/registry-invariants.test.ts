import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { ALIAS_ROOTS } from "../../../vite.config"
import { assembleRegistryObject } from "../../../scripts/build-registry.mjs"
import {
  ADR_0012_BAR_INDICATOR_FILES,
  validateBarAndIndicatorCssInvariants,
  validateImportSpecifier,
  validateLayerImport,
  validateManifestDependencySync,
  validateManifestFilesCoverage,
  validateManifestRegistryDependency,
  validateNoBaseUiDataSelectedVariant,
  validateNoOverlayShellDataSlotOverride,
  validateOverflowYAutoHorizontalClearance,
  validateVerticalSeparatorAlignment,
} from "../../../scripts/check-registry-invariants.mjs"
import {
  resolveTransitiveRegistryGraph,
  validateCapabilityIsolation,
} from "../../../scripts/lib/capability-isolation.mjs"
import {
  extractImportSpecifiers,
  ROOT_DIR,
} from "../../../scripts/lib/registry-scan.mjs"

describe(
  "check-registry-invariants Tier 2 static rules",
  { timeout: 15_000 },
  () => {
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
            e.includes("responsive-context-menu") &&
            e.includes("dropdown-menu"),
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
      expect(
        syncErrors.some((e) => e.includes('imports npm package "cn"')),
      ).toBe(true)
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
      expect(
        isolationErrors.some((e) => e.includes("lucide-react@^1.0.0")),
      ).toBe(true)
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
        path.resolve(ROOT_DIR, "registry/base/lib/navigation"),
      ])
    })

    it("forbids Base UI data-selected Tailwind variants in registry/base/ui/ while exempting date-picker-base.tsx", () => {
      const badSource = `
      // Comment mentioning data-selected: should not trigger
      export function Item() {
        return (
          <div className="data-selected:bg-primary group-data-selected/row:text-white group-not-data-selected:opacity-0 not-data-selected:hidden" />
        )
      }
    `
      const errors = validateNoBaseUiDataSelectedVariant(
        badSource,
        "registry/base/ui/pickers/faceted-filter-parts.tsx",
      )
      expect(errors).toHaveLength(4)
      expect(errors[0]).toContain("no-base-ui-data-selected-variant")
      expect(errors[0]).toContain('data-selected="true"')
      expect(errors[0]).toContain("aria-selected:")
      expect(errors[0]).toContain("data-[selected]:")
      expect(errors.some((e) => e.includes("group-data-selected/row:"))).toBe(
        true,
      )
      expect(errors.some((e) => e.includes("group-not-data-selected:"))).toBe(
        true,
      )
      expect(errors.some((e) => e.includes("not-data-selected:"))).toBe(true)

      // Valid Base UI variants and attribute props pass cleanly.
      const goodSource = `
      export function Item({ isSelected }: { isSelected: boolean }) {
        return (
          <div
            data-selected={isSelected ? "" : undefined}
            className="aria-selected:bg-primary data-[selected]:text-primary-foreground group-aria-selected:opacity-100"
          />
        )
      }
    `
      expect(
        validateNoBaseUiDataSelectedVariant(
          goodSource,
          "registry/base/ui/pickers/faceted-filter-parts.tsx",
        ),
      ).toEqual([])

      // date-picker-base.tsx is explicitly exempted because react-day-picker emits data-selected="true".
      expect(
        validateNoBaseUiDataSelectedVariant(
          badSource,
          "registry/base/ui/pickers/date-picker-base.tsx",
        ),
      ).toEqual([])

      // Non-UI registry files (e.g. examples) are outside registry/base/ui/.
      expect(
        validateNoBaseUiDataSelectedVariant(
          badSource,
          "registry/base/examples/pickers/demo.tsx",
        ),
      ).toEqual([])
    })

    it("forbids passing data-slot directly on overlay content shells in registry/base/", () => {
      const badSource = `
      export function Demo() {
        return (
          <>
            <DrawerContent data-slot="custom-drawer">A</DrawerContent>
            <SheetContent data-slot="custom-sheet">B</SheetContent>
            <DialogContent data-slot="custom-dialog">C</DialogContent>
            <PopoverContent data-slot="custom-popover">D</PopoverContent>
            <ResponsiveDrawerContentShell data-slot="custom-shell">E</ResponsiveDrawerContentShell>
            <ResponsiveSheetContentShell data-slot="custom-sheet-shell">F</ResponsiveSheetContentShell>
            <ResponsivePopoverContent data-slot="custom-rpop">G</ResponsivePopoverContent>
            <ResponsiveDialogContent data-slot="custom-rdlg">H</ResponsiveDialogContent>
            <ResponsiveAlertDialogContent data-slot="custom-ralert">I</ResponsiveAlertDialogContent>
            <ResponsiveSheetContent data-slot="custom-rsheet">J</ResponsiveSheetContent>
          </>
        )
      }
    `
      const errors = validateNoOverlayShellDataSlotOverride(
        badSource,
        "registry/base/ui/pickers/responsive-faceted-filter.tsx",
      )
      expect(errors).toHaveLength(10)
      expect(errors[0]).toContain("no-overlay-shell-data-slot-override")
      expect(errors[0]).toContain("DrawerContent")
      expect(errors[0]).toContain("data-<feature>-part")
      expect(errors[0]).toContain("12665")

      const goodSource = `
      export function Demo() {
        return (
          <ResponsivePopoverContent data-faceted-filter-part="content">
            <div data-slot="inner-frame" />
          </ResponsivePopoverContent>
        )
      }
    `
      expect(
        validateNoOverlayShellDataSlotOverride(
          goodSource,
          "registry/base/ui/pickers/responsive-faceted-filter.tsx",
        ),
      ).toEqual([])
    })

    it("requires data-vertical:self-center or my-auto on vertical Separators with fixed height in registry/base/ and dev/", () => {
      const badSource = `
      export function Trigger() {
        const dynamicDir = "vertical" as const
        return (
          <div>
            <Separator orientation="vertical" className="mx-1 h-4" />
            <Separator orientation="vertical" className="mx-1 h-[18px] self-center" />
            <Separator orientation={dynamicDir} className={cn(true ? "mx-1 h-5" : "my-1")} />
          </div>
        )
      }
    `
      const errors = validateVerticalSeparatorAlignment(
        badSource,
        "registry/base/ui/pickers/faceted-filter.tsx",
      )
      expect(errors).toHaveLength(3)
      expect(errors[0]).toContain("vertical-separator-alignment")
      expect(errors[0]).toContain("data-vertical:self-center")
      expect(errors[0]).toContain("my-auto")

      // Also applies to dev/ files.
      const devErrors = validateVerticalSeparatorAlignment(
        `export const x = <Separator orientation="vertical" className="h-4" />`,
        "dev/faceted-filter-showcase.tsx",
      )
      expect(devErrors).toHaveLength(1)

      // Valid vertical separators and non-vertical separators pass.
      const goodSource = `
      export function Trigger() {
        return (
          <div>
            <Separator orientation="vertical" className="mx-1 h-4 data-vertical:self-center" />
            <Separator orientation="vertical" className="mx-1 h-4 my-auto" />
            <Separator orientation="vertical" className="mx-1" />
            <Separator orientation="horizontal" className="h-2" />
            <Separator className="my-1" />
          </div>
        )
      }
    `
      expect(
        validateVerticalSeparatorAlignment(
          goodSource,
          "registry/base/ui/pickers/faceted-filter.tsx",
        ),
      ).toEqual([])
    })

    it("requires horizontal padding or an explicit // overflow-y-auto: reason comment on overflow-y-auto in registry/base/ui/", () => {
      const badSource = `
      export function Body() {
        return (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain" />
            <div className="overflow-y-auto p-0" />
            <div className="overflow-y-auto py-2" />
          </>
        )
      }
    `
      const errors = validateOverflowYAutoHorizontalClearance(
        badSource,
        "registry/base/ui/overlays/responsive-dialog.tsx",
      )
      expect(errors).toHaveLength(3)
      expect(errors[0]).toContain("overflow-y-auto-horizontal-clearance")
      expect(errors[0]).toContain("// overflow-y-auto:")

      const goodSource = `
      // overflow-y-auto: shared scroll body; callers supply px-4
      export const SHARED_SCROLL = "min-h-0 flex-1 overflow-y-auto"

      export function Body() {
        return (
          <>
            <div className="-mx-4 min-h-0 overflow-y-auto px-4 py-1" />
            <div className="min-h-0 overflow-y-auto p-1" />
            <div className={cn("min-h-0 overflow-y-auto", "px-2")} />
            <div
              // overflow-y-auto: inner list supplies p-1 horizontal padding
              className="min-h-0 flex-1 overflow-y-auto"
            />
          </>
        )
      }
    `
      expect(
        validateOverflowYAutoHorizontalClearance(
          goodSource,
          "registry/base/ui/overlays/responsive-dialog.tsx",
        ),
      ).toEqual([])
    })

    it("enforces zero-dependency capability isolation on bar-retraction-lock-context", () => {
      const registry = assembleRegistryObject()
      const itemsByName = new Map<string, Record<string, unknown>>()
      for (const item of registry.items) {
        if (typeof item.name === "string") {
          itemsByName.set(item.name, item)
        }
      }

      const lockGraph = resolveTransitiveRegistryGraph(
        "bar-retraction-lock-context",
        itemsByName,
        ROOT_DIR,
      )
      expect(lockGraph.found).toBe(true)
      expect(Array.from(lockGraph.registryDependencies)).toEqual([])
      expect(Array.from(lockGraph.transitiveDependencies)).toEqual(["react"])
      expect(
        validateCapabilityIsolation(registry.items, {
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
              path: "registry/base/lib/navigation/bar-retraction-lock-context.ts",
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

      // react, react/*, react-dom, react-dom/*, and internal @/ aliases stay allowed under forbidAllNonReactPackages
      const cleanWithReactAndInternalAlias = [
        {
          name: "custom-zero-dep-hook",
          type: "registry:hook",
          dependencies: [],
          registryDependencies: [],
          files: [
            {
              path: "registry/base/hooks/custom-zero-dep-hook.ts",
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
      const registry = assembleRegistryObject()
      expect(registry.items).toHaveLength(66)
      const itemsByName = new Map<string, Record<string, unknown>>()
      for (const item of registry.items) {
        if (typeof item.name === "string") {
          itemsByName.set(item.name, item)
        }
      }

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

      // Clean synthetic navbar graph passes all capability isolation rules.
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
              path: "registry/base/ui/navigation/navbar.tsx",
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
            "Jbmanllr/shadcn-extended/navbar",
            "Jbmanllr/shadcn-extended/use-scroll-state",
            "Jbmanllr/shadcn-extended/use-virtual-keyboard",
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
        ["responsive-navigation-menu", "use-input-capability"],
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

    it("enforces unused npm dependencies, examples internal-module boundaries, lib data-selected ban, expanded overlay shells, ADR-0012 bar/indicator CSS guard, facet-items/responsive-filters isolation, and strictRuleKeys", () => {
      // 1. Unused npm dependency detection in validateManifestDependencySync
      const unusedNpmErrors = validateManifestDependencySync(
        [
          {
            name: "sample-item",
            type: "registry:lib",
            dependencies: ["cn", "lucide-react"],
            registryDependencies: [],
            files: [
              {
                path: "registry/base/lib/sample-item.ts",
                content: 'import { cn } from "cn"\nexport { cn }\n',
              },
            ],
          },
        ],
        { stockUiNames: new Set() },
      )
      expect(
        unusedNpmErrors.some(
          (e) =>
            e.includes("sample-item") &&
            e.includes("unused npm dependency") &&
            e.includes("lucide-react"),
        ),
      ).toBe(true)

      // 2. Examples layer must not import internal split modules (*-core, *-parts, *-root) or non-registry aliases
      expect(
        validateLayerImport(
          "registry/base/examples/pickers/faceted-filter-demo.tsx",
          "@/components/ui/faceted-filter-core",
        ),
      ).toContain("internal split module")
      expect(
        validateLayerImport(
          "registry/base/examples/navigation/navbar-demo.tsx",
          "@/components/ui/navbar-core",
        ),
      ).toContain("internal split module")
      expect(
        validateLayerImport(
          "registry/base/examples/navigation/navbar-demo.tsx",
          "@/components/ui/navbar-parts",
        ),
      ).toContain("internal split module")
      expect(
        validateLayerImport(
          "registry/base/examples/navigation/navbar-demo.tsx",
          "@/dev/playground",
        ),
      ).toContain("Layer violation")
      expect(
        validateLayerImport(
          "registry/base/examples/navigation/navbar-demo.tsx",
          "@/components/ui/navbar",
        ),
      ).toBeNull()

      // 3. registry/base/lib/ is scanned for forbidden data-selected: variant
      expect(
        validateNoBaseUiDataSelectedVariant(
          'export const X = "data-selected:bg-accent"',
          "registry/base/lib/navigation/nav-indicator-engine.ts",
        ),
      ).toHaveLength(1)

      // 4. Expanded overlay shell tags reject direct data-slot overrides
      expect(
        validateNoOverlayShellDataSlotOverride(
          'export function Demo() { return <NavigationMenuContent data-slot="custom" /> }',
          "registry/base/ui/navigation/demo.tsx",
        ),
      ).toHaveLength(1)
      expect(
        validateNoOverlayShellDataSlotOverride(
          'export function Demo() { return <ResponsiveNonModalSheetContent data-slot="custom" /> }',
          "registry/base/ui/navigation/demo.tsx",
        ),
      ).toHaveLength(1)

      // 5. ADR-0012 static CSS guard bans transition-all and scaleX/scaleY across bar & nav-indicator modules
      for (const requiredModule of [
        "registry/base/ui/navigation/navbar.tsx",
        "registry/base/ui/navigation/navbar-core.tsx",
        "registry/base/ui/navigation/navbar-parts.tsx",
        "registry/base/lib/navigation/bar-axis-engine.ts",
        "registry/base/lib/navigation/bar-backdrop.ts",
        "registry/base/lib/navigation/nav-indicator-engine.ts",
      ]) {
        expect(ADR_0012_BAR_INDICATOR_FILES.has(requiredModule)).toBe(true)
      }

      const navIndicatorErrors = validateBarAndIndicatorCssInvariants(
        'export const BAD = "transition-all scaleX(1.2)"',
        "registry/base/lib/navigation/nav-indicator-engine.ts",
      )
      expect(navIndicatorErrors).toHaveLength(2)
      expect(navIndicatorErrors[0]).toContain("[adr-0012-bar-css]")
      expect(navIndicatorErrors[0]).toContain("ADR-0012")

      expect(
        validateBarAndIndicatorCssInvariants(
          'export const BAD = "transition-all scaleY(0.8)"',
          "registry/base/ui/navigation/navbar-core.tsx",
        ),
      ).toHaveLength(2)
      expect(
        validateBarAndIndicatorCssInvariants(
          'export const BAD = "transition-all"',
          "registry/base/ui/navigation/navbar-parts.tsx",
        ),
      ).toHaveLength(1)
      expect(
        validateBarAndIndicatorCssInvariants(
          'export const BAD = "transition-all"',
          "registry/base/ui/navigation/navbar.tsx",
        ),
      ).toHaveLength(1)
      expect(
        validateBarAndIndicatorCssInvariants(
          'export const BAD = "scaleX(1.1)"',
          "registry/base/lib/navigation/bar-axis-engine.ts",
        ),
      ).toHaveLength(1)
      expect(
        validateBarAndIndicatorCssInvariants(
          'export const BAD = "scaleX(1.1)"',
          "registry/base/lib/navigation/bar-backdrop.ts",
        ),
      ).toHaveLength(1)
      expect(
        validateBarAndIndicatorCssInvariants(
          'export const OK = "transition-all scaleX(1)"',
          "registry/base/ui/overlays/responsive-dialog.tsx",
        ),
      ).toEqual([])

      // 6. facet-items and responsive-filters isolation + strictRuleKeys
      const poisonedFacetAndFilters = [
        {
          name: "facet-items",
          type: "registry:lib",
          dependencies: ["cn"],
          registryDependencies: ["badge"],
          files: [],
        },
        {
          name: "responsive-filters",
          type: "registry:ui",
          dependencies: ["@tanstack/react-query"],
          registryDependencies: [
            "Jbmanllr/shadcn-extended/use-input-capability",
            "Jbmanllr/shadcn-extended/use-async-facet-items",
          ],
          files: [],
        },
      ]
      const facetErrors = validateCapabilityIsolation(poisonedFacetAndFilters)
      expect(
        facetErrors.some(
          (e) => e.includes("facet-items") && e.includes("badge"),
        ),
      ).toBe(true)
      expect(
        facetErrors.some((e) => e.includes("facet-items") && e.includes("cn")),
      ).toBe(true)
      expect(
        facetErrors.some(
          (e) =>
            e.includes("responsive-filters") &&
            e.includes("use-input-capability"),
        ),
      ).toBe(true)
      expect(
        facetErrors.some(
          (e) =>
            e.includes("responsive-filters") &&
            e.includes("@tanstack/react-query"),
        ),
      ).toBe(true)

      const strictKeyErrors = validateCapabilityIsolation([], {
        rules: { "non-existent-item": { forbidAllRegistryDeps: true } },
        strictRuleKeys: true,
      })
      expect(strictKeyErrors).toHaveLength(1)
      expect(strictKeyErrors[0]).toContain("non-existent-item")
    })

    it("enforces zero-dependency capability isolation on use-virtual-keyboard and tightened boundaries on responsive-action-bar", () => {
      const registry = assembleRegistryObject()
      const itemsByName = new Map<string, Record<string, unknown>>()
      for (const item of registry.items) {
        if (typeof item.name === "string") {
          itemsByName.set(item.name, item)
        }
      }

      const vkGraph = resolveTransitiveRegistryGraph(
        "use-virtual-keyboard",
        itemsByName,
        ROOT_DIR,
      )
      expect(vkGraph.found).toBe(true)
      expect(Array.from(vkGraph.registryDependencies)).toEqual([])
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
      ]) {
        expect(actionBarGraph.registryDependencies.has(forbidden)).toBe(false)
      }

      expect(
        validateCapabilityIsolation(registry.items, {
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
      ] as const) {
        expect(
          errors.some((e) => e.includes(itemName) && e.includes(forbidden)),
          `Expected ${itemName} isolation error for "${forbidden}"`,
        ).toBe(true)
      }
    })

    it("enforces Tier 3 capability isolation on navbar (forbidding overlays, menus, sidebar, input-capability, and icon libraries)", () => {
      const assembled = assembleRegistryObject()
      const itemsByName = new Map(
        assembled.items.map((item) => [String(item.name), item]),
      )
      const navbarGraph = resolveTransitiveRegistryGraph(
        "navbar",
        itemsByName,
        ROOT_DIR,
      )
      expect(navbarGraph.found).toBe(true)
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
  },
)
