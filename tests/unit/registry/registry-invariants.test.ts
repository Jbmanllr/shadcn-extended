import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import viteConfig, { ALIAS_ROOTS } from "../../../vite.config"
import { withTempDir } from "../../setup/registry-test-helpers"
import {
  ADR_0012_BAR_INDICATOR_FILES,
  validateBarAndIndicatorCssInvariants,
  validateImportSpecifier,
  validateLayerImport,
  validateManifestDependencySync,
  validateManifestFilesCoverage,
  validateManifestItemMetadata,
  validateManifestRegistryDependency,
  validateNoAsNever,
  validateNoBaseUiDataSelectedVariant,
  validateNoDirectMatchMedia,
  validateNoMergePropsUndefinedKeys,
  validateNonModalHasCssSync,
  validateNoOverlayShellDataSlotOverride,
  validateNoStaticJsxInspection,
  validateNoTestId,
  validateOverflowXAutoClearance,
  validateOverflowYAutoHorizontalClearance,
  validatePickerZoneNoInsetOverride,
  validateSingleInsetPaddingOwner,
  validateVerticalSeparatorAlignment,
} from "../../../scripts/check-registry-invariants.mjs"
import { validateCapabilityIsolation } from "../../../scripts/lib/capability-isolation.mjs"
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
      withTempDir("shadcn-inv-test-", (tmpDir) => {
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
      })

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

    it("keeps tsconfig.json and vite.config.ts alias resolution precedence and picker chunking aligned", () => {
      const tsconfig = JSON.parse(
        fs.readFileSync(path.join(ROOT_DIR, "tsconfig.json"), "utf8"),
      ) as { compilerOptions: { paths: Record<string, readonly string[]> } }

      const uiPaths = tsconfig.compilerOptions.paths["@/components/ui/*"] ?? []
      expect(uiPaths[0]).toBe("./src/components/ui/*")
      expect(uiPaths).toEqual([
        "./src/components/ui/*",
        "./registry/base/ui/foundation/*",
        "./registry/base/ui/overlays/*",
        "./registry/base/ui/menus/*",
        "./registry/base/ui/pickers/*",
        "./registry/base/ui/pickers/date/*",
        "./registry/base/ui/pickers/facets/*",
        "./registry/base/ui/pickers/shared/*",
        "./registry/base/ui/pickers/time/*",
        "./registry/base/ui/pickers/datetime/*",
        "./registry/base/ui/navigation/*",
      ])

      const uiAlias = ALIAS_ROOTS.find(
        (entry) => entry.prefix === "@/components/ui/",
      )
      expect(uiAlias?.directories).toEqual(
        uiPaths.map((target) =>
          path.resolve(ROOT_DIR, target.replace(/\/\*$/, "")),
        ),
      )

      const libPaths = tsconfig.compilerOptions.paths["@/lib/*"] ?? []
      expect(libPaths).toEqual([
        "./src/lib/*",
        "./registry/base/lib/*",
        "./registry/base/lib/navigation/*",
        "./registry/base/lib/pickers/*",
        "./registry/base/lib/runtime/*",
      ])

      const libAlias = ALIAS_ROOTS.find((entry) => entry.prefix === "@/lib/")
      expect(libAlias?.directories).toEqual([
        path.resolve(ROOT_DIR, "src/lib"),
        path.resolve(ROOT_DIR, "registry/base/lib"),
        path.resolve(ROOT_DIR, "registry/base/lib/navigation"),
        path.resolve(ROOT_DIR, "registry/base/lib/pickers"),
        path.resolve(ROOT_DIR, "registry/base/lib/runtime"),
      ])

      const rolldownOutput = viteConfig.build?.rolldownOptions?.output
      const singleOutput = Array.isArray(rolldownOutput)
        ? rolldownOutput[0]
        : rolldownOutput
      const codeSplitting =
        singleOutput && typeof singleOutput.codeSplitting === "object"
          ? singleOutput.codeSplitting
          : undefined
      const groups = codeSplitting?.groups ?? []
      const resolveChunk = (moduleId: string) =>
        groups.find((group) =>
          group.test instanceof RegExp ? group.test.test(moduleId) : false,
        )?.name

      expect(
        resolveChunk("registry/base/lib/pickers/calendar-date-helpers.ts"),
      ).toBe("registry-pickers")
      expect(
        resolveChunk("registry/base/ui/pickers/time/time-picker.tsx"),
      ).toBe("registry-pickers")
      expect(resolveChunk("registry/base/lib/runtime/react-utils.ts")).toBe(
        "registry-foundation",
      )
      expect(
        resolveChunk("registry/base/lib/navigation/bar-axis-engine.ts"),
      ).toBe("registry-navigation")
    })

    it("forbids Base UI data-selected Tailwind variants in registry/base/ui/ while exempting calendar-adapter.tsx", () => {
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

      // calendar-adapter.tsx is explicitly exempted because react-day-picker emits data-selected="true".
      expect(
        validateNoBaseUiDataSelectedVariant(
          badSource,
          "registry/base/ui/pickers/shared/calendar-adapter.tsx",
        ),
      ).toEqual([])

      // date-picker-base.tsx is no longer exempted once host Calendar moves to calendar-adapter.tsx.
      expect(
        validateNoBaseUiDataSelectedVariant(
          badSource,
          "registry/base/ui/pickers/date/date-picker-base.tsx",
        ),
      ).toHaveLength(4)

      // Examples and hooks under registry/base/ are also scanned (stock src/components/ui/ is outside scope).
      expect(
        validateNoBaseUiDataSelectedVariant(
          badSource,
          "registry/base/examples/pickers/demo.tsx",
        ),
      ).toHaveLength(4)
      expect(
        validateNoBaseUiDataSelectedVariant(
          badSource,
          "src/components/ui/select.tsx",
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

    it("enforces hardened overlay shell patterns, vertical SeparatorPrimitive/NavbarSeparator, overflow-y-scroll/overflow-auto, and dynamic ADR-0012 navigation CSS rules", () => {
      // 1. Pattern-matched overlay shells catch all wrapper Content/Shell tags & dev/ while excluding NavbarContent & ResponsiveSelectItemContent
      const wrapperShellBad = `
      export function Shells() {
        return (
          <>
            <TooltipContent data-slot="bad-tip" />
            <SelectContent data-slot="bad-select" />
            <DropdownMenuSubContent data-slot="bad-dd-sub" />
            <ContextMenuSubContent data-slot="bad-cm-sub" />
            <MenubarSubContent data-slot="bad-mb-sub" />
            <ActionSheetSurfaceContent data-slot="bad-as" />
            <ActionSheetSubContent data-slot="bad-sub" />
            <HybridTooltipContent data-slot="bad-ht" />
            <FacetedFilterContent data-slot="bad-ff" />
            <ResponsiveHoverCardContent data-slot="bad-hc" />
            <ResponsiveDropdownMenuSubContent data-slot="bad-dd" />
            <ResponsiveCommandDialogContent data-slot="bad-cmd" />
            <ResponsiveInspectorContent data-slot="bad-insp" />
            <NavbarContent data-slot="navbar-content" />
            <ResponsiveSelectItemContent data-slot="select-item-content" />
          </>
        )
      }
    `
      const shellErrors = validateNoOverlayShellDataSlotOverride(
        wrapperShellBad,
        "registry/base/ui/overlays/sample.tsx",
      )
      expect(shellErrors).toHaveLength(13)
      expect(shellErrors.some((e) => e.includes("NavbarContent"))).toBe(false)
      expect(
        shellErrors.some((e) => e.includes("ResponsiveSelectItemContent")),
      ).toBe(false)
      expect(
        validateNoOverlayShellDataSlotOverride(
          `export const D = <ResponsiveDialogContent data-slot="bad" />`,
          "dev/sample.tsx",
        ),
      ).toHaveLength(1)

      // 2. Vertical SeparatorPrimitive and NavbarSeparator require vertical centering on fixed height (including const + arrow-function className)
      const sepBad = `
      const UNCENTERED_SEP_CLASS = "shrink-0 data-vertical:h-5 data-vertical:w-px"
      const CENTERED_SEP_CLASS = "shrink-0 data-vertical:h-5 data-vertical:w-px data-vertical:self-center"

      export function Dividers({ className }: { className?: ((s: unknown) => string) | string }) {
        return (
          <>
            <SeparatorPrimitive orientation="vertical" className="h-4" />
            <NavbarSeparator orientation="vertical" className="h-5" />
            <SeparatorPrimitive
              orientation="vertical"
              className={
                typeof className === "function"
                  ? (state) => cn(UNCENTERED_SEP_CLASS, className(state))
                  : cn(UNCENTERED_SEP_CLASS, className)
              }
            />
            <SeparatorPrimitive
              orientation="vertical"
              className={
                typeof className === "function"
                  ? (state) => cn(CENTERED_SEP_CLASS, className(state))
                  : cn(CENTERED_SEP_CLASS, className)
              }
            />
            <SeparatorPrimitive orientation="vertical" className="h-4 data-vertical:self-center" />
            <NavbarSeparator orientation="vertical" className="h-5 my-auto" />
          </>
        )
      }
    `
      expect(
        validateVerticalSeparatorAlignment(
          sepBad,
          "registry/base/ui/navigation/sample.tsx",
        ),
      ).toHaveLength(3)

      // 3. overflow-y-scroll and overflow-auto also require horizontal padding or comment
      const scrollBad = `
      export function ScrollBoxes() {
        return (
          <>
            <div className="min-h-0 overflow-y-scroll" />
            <div className="min-h-0 overflow-auto" />
            <div className="min-h-0 overflow-y-scroll px-2" />
            <div className="min-h-0 overflow-auto p-1" />
          </>
        )
      }
    `
      const scrollErrors = validateOverflowYAutoHorizontalClearance(
        scrollBad,
        "registry/base/ui/overlays/sample.tsx",
      )
      expect(scrollErrors).toHaveLength(2)
      expect(scrollErrors[0]).toContain("overflow-y-scroll")
      expect(scrollErrors[1]).toContain("overflow-auto")

      // 4. ADR_0012_BAR_INDICATOR_FILES dynamically includes navbar & use-nav-indicator hooks and bans transition-all on all navigation/* while allowing scale on scroll-progress.tsx
      for (const hookFile of [
        "registry/base/hooks/use-bar-focus-guard.ts",
        "registry/base/hooks/use-bar-keyboard-behavior.ts",
        "registry/base/hooks/use-navbar-toggleable.ts",
        "registry/base/hooks/use-nav-indicator.ts",
        "registry/base/ui/navigation/navbar-content.tsx",
      ]) {
        expect(ADR_0012_BAR_INDICATOR_FILES.has(hookFile), hookFile).toBe(true)
      }
      expect(
        validateBarAndIndicatorCssInvariants(
          'export const BAD = "transition-all"',
          "registry/base/ui/navigation/scroll-progress.tsx",
        ),
      ).toHaveLength(1)
      expect(
        validateBarAndIndicatorCssInvariants(
          'export const OK = "scale-x-0 scaleX(0.5) scaleY(0.5)"',
          "registry/base/ui/navigation/scroll-progress.tsx",
        ),
      ).toEqual([])
      expect(
        validateBarAndIndicatorCssInvariants(
          'export const BAD = "transition-all"',
          "registry/base/hooks/use-bar-keyboard-behavior.ts",
        ),
      ).toHaveLength(1)

      // 5. dev/ files are scanned for data-selected: variant
      expect(
        validateNoBaseUiDataSelectedVariant(
          'export const BAD = "data-selected:bg-primary"',
          "dev/sample.tsx",
        ),
      ).toHaveLength(1)
    })

    it("enforces [no-static-jsx-inspection], [single-inset-padding-owner], [no-direct-match-media], [no-as-never], and [non-modal-has-css-sync]", () => {
      // 1. [no-static-jsx-inspection]
      const jsxBad = `
      import { Children } from "react"
      import { containsElementOfType, partitionElementChildren } from "@/lib/responsive-overlay-helpers"
      export function Bad(props: { children: unknown }) {
        containsElementOfType(props.children, "div")
        partitionElementChildren(props.children, {})
        Children.toArray(props.children)
        React.Children.map(props.children, (x) => x)
        return null
      }
    `
      const jsxErrors = validateNoStaticJsxInspection(
        jsxBad,
        "registry/base/ui/overlays/bad.tsx",
      )
      expect(jsxErrors.length).toBeGreaterThanOrEqual(4)
      expect(jsxErrors[0]).toContain("[no-static-jsx-inspection]")
      expect(
        validateNoStaticJsxInspection(
          `// Children.toArray and containsElementOfType in comment\nexport function Good() { return <div /> }`,
          "registry/base/ui/overlays/good.tsx",
        ),
      ).toEqual([])
      expect(
        validateNoStaticJsxInspection(jsxBad, "registry/base/lib/not-ui.ts"),
      ).toEqual([])

      // 2. [single-inset-padding-owner]
      const missingTokenOverlay = `
      export function ResponsiveDrawerContentShell() { return <div className="data-[edge=bottom]:pb-4" /> }
      export function ResponsiveSheetContentShell() { return <div className="data-[edge=bottom]:pb-4" /> }
    `
      const overlayShellErrors = validateSingleInsetPaddingOwner(
        missingTokenOverlay,
        "registry/base/ui/foundation/responsive-overlay.tsx",
      )
      expect(overlayShellErrors).toHaveLength(2)
      expect(overlayShellErrors[0]).toContain("[single-inset-padding-owner]")

      const realOverlaySource = fs.readFileSync(
        path.join(
          ROOT_DIR,
          "registry/base/ui/foundation/responsive-overlay.tsx",
        ),
        "utf8",
      )
      expect(
        validateSingleInsetPaddingOwner(
          realOverlaySource,
          "registry/base/ui/foundation/responsive-overlay.tsx",
        ),
      ).toEqual([])

      const pickerBad = `
      export function Picker() {
        const pickerFrame = <ResponsivePickerFrame surface="drawer" />
        return (
          <>
            <ResponsivePopoverContent innerClassName="pb-0">
              <ResponsivePickerFrame surface="drawer" />
            </ResponsivePopoverContent>
            <ResponsiveDialogContent innerClassName={cn("gap-0", "data-[edge=bottom]:pb-0")}>
              <ResponsivePickerFrame surface="sheet" />
            </ResponsiveDialogContent>
            <ResponsiveDrawerContentShell edge="bottom" innerClassName="data-[surface=drawer]:pb-0">
              {pickerFrame}
            </ResponsiveDrawerContentShell>
            <ResponsiveSheetContentShell edge="bottom" innerClassName="data-[surface=sheet]:data-[edge=bottom]:pb-0">
              {pickerFrame}
            </ResponsiveSheetContentShell>
          </>
        )
      }
    `
      const pickerErrors = validateSingleInsetPaddingOwner(
        pickerBad,
        "registry/base/ui/pickers/bad-picker.tsx",
      )
      expect(pickerErrors).toHaveLength(4)
      expect(pickerErrors[0]).toContain("[single-inset-padding-owner]")
      expect(
        pickerErrors.some((e) => e.includes("data-[surface=drawer]:pb-0")),
      ).toBe(true)
      expect(
        pickerErrors.some((e) =>
          e.includes("data-[surface=sheet]:data-[edge=bottom]:pb-0"),
        ),
      ).toBe(true)

      const pickerGood = `
      export function Picker() {
        return (
          <ResponsiveDialogContent innerClassName={cn("gap-0", innerClassName)}>
            <ResponsivePickerFrame surface="drawer" />
          </ResponsiveDialogContent>
        )
      }
    `
      expect(
        validateSingleInsetPaddingOwner(
          pickerGood,
          "registry/base/ui/pickers/good-picker.tsx",
        ),
      ).toEqual([])

      // 3. [no-direct-match-media]
      const matchMediaBad = `
      export function probe() {
        return window.matchMedia("(min-width: 768px)").matches || globalThis.matchMedia("(hover: hover)").matches
      }
    `
      const mmErrors = validateNoDirectMatchMedia(
        matchMediaBad,
        "registry/base/hooks/use-bad.ts",
      )
      expect(mmErrors).toHaveLength(2)
      expect(mmErrors[0]).toContain("[no-direct-match-media]")
      expect(
        validateNoDirectMatchMedia(
          matchMediaBad,
          "registry/base/lib/media-query-store.ts",
        ),
      ).toEqual([])

      // 4. [no-as-never]
      const asNeverBad = `export const x = ({} as never)`
      const asNeverErrors = validateNoAsNever(
        asNeverBad,
        "registry/base/ui/overlays/bad.tsx",
      )
      expect(asNeverErrors).toHaveLength(1)
      expect(asNeverErrors[0]).toContain("[no-as-never]")
      expect(
        validateNoAsNever(
          `// as never in comment\nexport type Empty = Record<string, never>`,
          "registry/base/ui/overlays/good.tsx",
        ),
      ).toEqual([])

      // 4b. [no-testid]
      const testIdBad = `
        export function Demo() {
          const obj = { "data-testid": "x", ["data-testid"]: "y" }
          return <div data-testid="demo" {...obj} />
        }
      `
      const testIdErrors = validateNoTestId(
        testIdBad,
        "registry/base/examples/navigation/bad-demo.tsx",
      )
      expect(testIdErrors).toHaveLength(3)
      expect(testIdErrors[0]).toContain("[no-testid]")
      expect(
        validateNoTestId(
          `// data-testid in comment\nexport interface Props { readonly "data-testid"?: string }\nexport function Ok(props: Props) { return <div {...props} /> }`,
          "registry/base/ui/overlays/good.tsx",
        ),
      ).toEqual([])
      expect(validateNoTestId(testIdBad, "dev/playground.tsx")).toEqual([])

      // 5. [non-modal-has-css-sync]
      const realOverlayManifest = JSON.parse(
        fs.readFileSync(
          path.join(
            ROOT_DIR,
            "registry/base/ui/foundation/responsive-overlay.manifest.json",
          ),
          "utf8",
        ),
      )
      const realDialogSource = fs.readFileSync(
        path.join(ROOT_DIR, "registry/base/ui/overlays/responsive-dialog.tsx"),
        "utf8",
      )
      const realIndexCssSource = fs.readFileSync(
        path.join(ROOT_DIR, "src/index.css"),
        "utf8",
      )
      expect(
        validateNonModalHasCssSync(
          realOverlayManifest,
          realOverlaySource,
          realDialogSource,
          realIndexCssSource,
        ),
      ).toEqual([])

      // Rejects adjacent sibling '+' combinator (breaks across Base UI FocusGuard)
      const adjacentCombinatorErrors = validateNonModalHasCssSync(
        {
          css: {
            '[data-slot="sheet-overlay"]:has(+ [data-slot="sheet-content"][data-non-modal])':
              { display: "none" },
          },
        },
        realOverlaySource,
        realDialogSource,
        realIndexCssSource,
      )
      expect(
        adjacentCombinatorErrors.some((e) =>
          e.includes("[non-modal-has-css-sync]"),
        ),
      ).toBe(true)

      // Rejects missing manifest "css" block
      const missingCssErrors = validateNonModalHasCssSync(
        {},
        realOverlaySource,
        realDialogSource,
        realIndexCssSource,
      )
      expect(
        missingCssErrors.some((e) => e.includes("[non-modal-has-css-sync]")),
      ).toBe(true)

      // Rejects raw DialogPrimitive.Popup fallback fork
      const rawPopupForkErrors = validateNonModalHasCssSync(
        realOverlayManifest,
        `import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"\n${realOverlaySource}\nfunction Fork() { return <DialogPrimitive.Popup /> }`,
        realDialogSource,
        realIndexCssSource,
      )
      expect(
        rawPopupForkErrors.some((e) => e.includes("[non-modal-has-css-sync]")),
      ).toBe(true)
    })

    it("enforces hardened manifest coverage, metadata shape, layer direction, non-entry UI bans, unknown host deps, and dependency cycles", () => {
      // 1. validateManifestFilesCoverage: unknown @alias/, examples target/demo category, nested hooks target
      withTempDir("shadcn-cov-hardened-", (tmpDir) => {
        const exManifest = path.join(
          tmpDir,
          "registry/base/examples/nav/sample-demo.manifest.json",
        )
        const exFile = path.join(
          tmpDir,
          "registry/base/examples/nav/sample-demo.tsx",
        )
        const hookManifest = path.join(
          tmpDir,
          "registry/base/hooks/sub/use-nested.manifest.json",
        )
        const hookFile = path.join(
          tmpDir,
          "registry/base/hooks/sub/use-nested.ts",
        )
        fs.mkdirSync(path.dirname(exManifest), { recursive: true })
        fs.mkdirSync(path.dirname(hookManifest), { recursive: true })
        fs.writeFileSync(
          exManifest,
          JSON.stringify({
            name: "sample-demo",
            categories: ["example"],
            files: [
              {
                path: "registry/base/examples/nav/sample-demo.tsx",
                type: "registry:component",
                target: "@examples/sample-demo.tsx",
              },
            ],
          }),
        )
        fs.writeFileSync(
          hookManifest,
          JSON.stringify({
            name: "use-nested",
            categories: ["hooks"],
            files: [
              {
                path: "registry/base/hooks/sub/use-nested.ts",
                type: "registry:hook",
              },
            ],
          }),
        )
        fs.writeFileSync(exFile, "export const A = 1\n")
        fs.writeFileSync(hookFile, "export const B = 2\n")

        const covErrors = validateManifestFilesCoverage(
          [
            { category: "examples", fullPath: exManifest },
            { category: "hooks", fullPath: hookManifest },
          ],
          [exManifest, exFile, hookManifest, hookFile],
          tmpDir,
        )
        expect(covErrors.some((e) => e.includes("@examples/"))).toBe(true)
        expect(covErrors.some((e) => e.includes('"demo"'))).toBe(true)
        expect(covErrors.some((e) => e.includes("@hooks/use-nested.ts"))).toBe(
          true,
        )
      })

      // 2. validateManifestItemMetadata: name === filename, tier 1|2|3, valid item.type
      const metaErrors = validateManifestItemMetadata(
        {
          name: "wrong-name",
          type: "registry:block",
          title: "T",
          description: "D",
          categories: ["responsive"],
          docs: "Requires Base UI base-* style.",
          meta: { base: "base", tier: 9 },
        },
        "registry/base/ui/overlays/expected-name.manifest.json",
      )
      expect(metaErrors.some((e) => e.includes("expected-name"))).toBe(true)
      expect(metaErrors.some((e) => e.includes("tier"))).toBe(true)
      expect(metaErrors.some((e) => e.includes("registry:block"))).toBe(true)

      // 3. validateManifestDependencySync: layer direction, non-entry UI ban (with allowlist), unknown host dep, DFS cycle
      const depErrors = validateManifestDependencySync(
        [
          {
            name: "bad-lib",
            type: "registry:lib",
            registryDependencies: [
              "Jbmanllr/shadcn-extended/some-ui",
              "button",
            ],
            files: [
              {
                path: "registry/base/lib/bad-lib.ts",
                content:
                  'import { A } from "@/components/ui/some-ui"\nimport { B } from "@/components/ui/button"\nexport { A, B }',
              },
            ],
          },
          {
            name: "bad-hook",
            type: "registry:hook",
            registryDependencies: ["Jbmanllr/shadcn-extended/some-ui"],
            files: [
              {
                path: "registry/base/hooks/bad-hook.ts",
                content:
                  'import { A } from "@/components/ui/some-ui"\nexport { A }',
              },
            ],
          },
          {
            name: "some-ui",
            type: "registry:ui",
            registryDependencies: ["dialogg"],
            files: [
              {
                path: "registry/base/ui/overlays/some-ui.tsx",
                content: "export const A = 1",
              },
              {
                path: "registry/base/ui/overlays/some-ui-content.tsx",
                content: "export const Private = 2",
              },
            ],
          },
          {
            name: "other-ui",
            type: "registry:ui",
            registryDependencies: [
              "Jbmanllr/shadcn-extended/some-ui",
              "Jbmanllr/shadcn-extended/cycle-b",
            ],
            files: [
              {
                path: "registry/base/ui/overlays/other-ui.tsx",
                content:
                  'import { Private } from "@/components/ui/some-ui-content"\nimport { CB } from "@/components/ui/cycle-b"\nexport { Private, CB }',
              },
            ],
          },
          {
            name: "cycle-b",
            type: "registry:ui",
            registryDependencies: ["Jbmanllr/shadcn-extended/other-ui"],
            files: [
              {
                path: "registry/base/ui/overlays/cycle-b.tsx",
                content:
                  'import { Private } from "@/components/ui/other-ui"\nexport const CB = Private',
              },
            ],
          },
        ],
        { stockUiNames: new Set(["button", "dialog"]) },
      )
      expect(
        depErrors.some(
          (e) => e.includes("bad-lib") && e.includes("registry:ui"),
        ),
      ).toBe(true)
      expect(
        depErrors.some((e) => e.includes("bad-lib") && e.includes("button")),
      ).toBe(true)
      expect(
        depErrors.some(
          (e) => e.includes("bad-hook") && e.includes("registry:ui"),
        ),
      ).toBe(true)
      expect(depErrors.some((e) => e.includes("some-ui-content"))).toBe(true)
      expect(
        depErrors.some(
          (e) => e.includes("unknown host") && e.includes("dialogg"),
        ),
      ).toBe(true)
      expect(
        depErrors.some(
          (e) =>
            /cycle/i.test(e) && e.includes("other-ui") && e.includes("cycle-b"),
        ),
      ).toBe(true)

      // Allowlisted shared internals (responsive-menu-parts) are allowed for UI, banned for examples
      const sharedAllowErrors = validateManifestDependencySync(
        [
          {
            name: "responsive-action-sheet",
            type: "registry:ui",
            files: [
              {
                path: "registry/base/ui/foundation/responsive-action-sheet.tsx",
                content: "export const AS = 1",
              },
              {
                path: "registry/base/ui/foundation/responsive-menu-parts.tsx",
                content: "export const MP = 2",
              },
            ],
          },
          {
            name: "menu-ui",
            type: "registry:ui",
            registryDependencies: [
              "Jbmanllr/shadcn-extended/responsive-action-sheet",
            ],
            files: [
              {
                path: "registry/base/ui/menus/menu-ui.tsx",
                content:
                  'import { MP } from "@/components/ui/responsive-menu-parts"\nexport { MP }',
              },
            ],
          },
          {
            name: "menu-demo",
            type: "registry:component",
            registryDependencies: [
              "Jbmanllr/shadcn-extended/responsive-action-sheet",
            ],
            files: [
              {
                path: "registry/base/examples/menus/menu-demo.tsx",
                content:
                  'import { MP } from "@/components/ui/responsive-menu-parts"\nexport { MP }',
              },
            ],
          },
        ],
        { stockUiNames: new Set() },
      )
      expect(sharedAllowErrors.some((e) => e.includes("menu-ui"))).toBe(false)
      expect(
        sharedAllowErrors.some(
          (e) => e.includes("menu-demo") && e.includes("responsive-menu-parts"),
        ),
      ).toBe(true)

      // 4. INTERNAL_SPLIT_UI_MODULE_RE covers -content and -controls in validateLayerImport
      expect(
        validateLayerImport(
          "registry/base/examples/navigation/navbar-demo.tsx",
          "@/components/ui/navbar-content",
        ),
      ).toContain("internal split module")
      expect(
        validateLayerImport(
          "registry/base/examples/navigation/navbar-demo.tsx",
          "@/components/ui/navbar-controls",
        ),
      ).toContain("internal split module")
    })

    it("rejects unconditional potentially-undefined style, aria-*, and href keys in mergeProps/mergePropsN while allowing guarded spreads and statically defined values", () => {
      const badDirect = `
        import { mergeProps } from "@base-ui/react/merge-props"
        export const out = mergeProps<"div">({
          id: "x",
          style: resolvedStyle,
          "aria-disabled": isDisabled || undefined,
          href: maybeHref,
        }, props)
      `
      const badShorthands = `
        import { mergeProps } from "@base-ui/react/merge-props"
        export const a = mergeProps<"div">({ style }, props)
        export const b = mergeProps<"a">({ href }, props)
      `
      const badHoistedAndJsx = `
        import { mergeProps } from "@base-ui/react/merge-props"
        const baseProps = { className: "a", style, "aria-controls": maybeControls }
        const hoistedLink = <a {...mergeProps<"a">({ href }, rest)} />
        export const out = mergeProps<"div">(baseProps, rest)
        export const view = hoistedLink
      `
      const goodGuardedAndStatic = `
        import { mergeProps } from "@base-ui/react/merge-props"
        const isSelected = listbox?.isSelected(value) ?? false
        export const a = mergeProps<"a">({
          id: "x",
          "aria-selected": isSelected,
          "aria-expanded": Boolean(isOpen),
          "aria-hidden": "true",
          href: "/docs",
          ...(resolvedStyle !== undefined ? { style: resolvedStyle } : {}),
          ...(isDisabled ? { "aria-disabled": true } : {}),
          ...(maybeHref !== undefined ? { href: maybeHref } : {}),
        }, props)
        export const b = mergeProps<"div">({ style: { color: "red" } }, props)
      `
      const goodScopedNonCollision = `
        import { mergeProps } from "@base-ui/react/merge-props"
        const props = { style, href, "aria-disabled": maybeDisabled }
        export function ComponentA() {
          const baseProps = { style, "aria-labelledby": maybeId }
          return <div {...baseProps} />
        }
        export function ComponentB(props: Record<string, unknown>) {
          const baseProps = { id: "safe", "aria-selected": true }
          return mergeProps<"div">(baseProps, props)
        }
      `
      const badCastComputedAndMergePropsN = `
        import { mergeProps, mergePropsN } from "@base-ui/react/merge-props"
        const ARIA_KEY = "aria-labelledby"
        const bag = [{ ["href"]: maybeHref } satisfies Record<string, unknown>]
        export const c = mergeProps<"div">({ style } as Record<string, unknown>, rest)
        export const d = mergeProps<"div">({ ["aria-disabled" as const]: maybeDisabled, [ARIA_KEY]: maybeLabel }, rest)
        export const e = mergePropsN([{ style }, rest])
        export const f = mergePropsN(bag)
      `

      expect(
        validateNoMergePropsUndefinedKeys(
          badDirect,
          "registry/base/ui/pickers/example.tsx",
        ),
      ).toHaveLength(3)
      expect(
        validateNoMergePropsUndefinedKeys(
          badShorthands,
          "registry/base/ui/pickers/example.tsx",
        ),
      ).toHaveLength(2)
      expect(
        validateNoMergePropsUndefinedKeys(
          badHoistedAndJsx,
          "registry/base/ui/navigation/example.tsx",
        ),
      ).toHaveLength(3)
      expect(
        validateNoMergePropsUndefinedKeys(
          goodGuardedAndStatic,
          "registry/base/ui/pickers/example.tsx",
        ),
      ).toEqual([])
      expect(
        validateNoMergePropsUndefinedKeys(
          goodScopedNonCollision,
          "registry/base/ui/navigation/example.tsx",
        ),
      ).toEqual([])
      expect(
        validateNoMergePropsUndefinedKeys(
          badCastComputedAndMergePropsN,
          "registry/base/ui/pickers/example.tsx",
        ),
      ).toHaveLength(5)

      const devHelperFiles = [
        "registry/base/lib/runtime/runtime-primitives.ts",
        "packages/time/src/dst.ts",
      ] as const
      for (const relPath of devHelperFiles) {
        const source = fs.readFileSync(path.join(ROOT_DIR, relPath), "utf8")
        expect(source).toContain(
          "declare const process: { readonly env: { readonly NODE_ENV?: string } }",
        )
        expect(source).toContain(
          "Must read `process.env.NODE_ENV` directly (not behind `typeof process`)",
        )
        expect(source).toMatch(
          /function isDevEnvironment\(\): boolean \{\s*try \{\s*return process\.env\.NODE_ENV !== "production"\s*\} catch \{\s*return false\s*\}\s*\}/,
        )
        expect(source).not.toContain('typeof process !== "undefined"')
      }
    })

    it("forbids safe-area/keyboard pb-[...] inset rules in picker zone constants, picker zones, and footers (including const bindings, as/satisfies, computed keys, hoisted JSX, shadowing, and duplicates)", () => {
      // 1. Direct violations in PICKER_*_CLASS constants & duplicate violations in one file
      const badConstantsAndFooters = `
        export const PICKER_SCROLL_BODY_CLASS =
          "min-h-0 flex-1 group-[[data-surface=drawer][data-edge=bottom]:not(:has([data-picker-zone=footer]))]/picker-frame:pb-[max(env(safe-area-inset-bottom,0px),var(--drawer-keyboard-inset,0px))] group-[[data-surface=sheet]:not(:has([data-picker-zone=footer]))]/picker-frame:pb-[env(safe-area-inset-bottom,0px)]"
        export const PICKER_FOOTER_CLASS =
          "shrink-0 group-data-[surface=sheet]/picker-frame:pb-[env(safe-area-inset-bottom,0px)]"
        export function Footer() {
          return (
            <>
              <SelectionCommitFooter className="data-[surface=drawer]:data-[edge=bottom]:pb-[calc(0.625rem+max(env(safe-area-inset-bottom,0px),var(--drawer-keyboard-inset,0px)))]" />
              <ResponsiveCommandFooter className="data-[surface=sheet]:pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]" />
            </>
          )
        }
      `
      const directErrors = validatePickerZoneNoInsetOverride(
        badConstantsAndFooters,
        "registry/base/ui/foundation/responsive-picker-frame.tsx",
      )
      expect(directErrors).toHaveLength(5)
      expect(directErrors[0]).toContain("[picker-zone-no-inset-override]")

      // 2. Same-file const bindings, as/satisfies unwrapping, computed keys, hoisted JSX variables, and same-const duplicate sites
      const badIndirect = `
        const SHEET_INSET =
          "group-data-[surface=sheet]/picker-frame:pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]" as const
        const ZONE_PROPS = {
          ["data-picker-zone"]: "footer" as const,
          ["className"]: (
            "data-[surface=drawer]:pb-[var(--drawer-keyboard-inset,0px)]" satisfies string
          ),
        }
        export function Picker() {
          const hoistedFooter = <div {...ZONE_PROPS} />
          const hoistedBody = <ResponsivePickerScrollBody className={cn("p-2", SHEET_INSET)} />
          const secondBody = <ResponsivePickerScrollBody className={cn("p-2", SHEET_INSET)} />
          return (
            <ResponsivePickerFrame
              surface="drawer"
              className="data-[surface=drawer]:pb-[var(--drawer-keyboard-inset,0px)]"
            >
              {hoistedBody}
              {secondBody}
              {hoistedFooter}
            </ResponsivePickerFrame>
          )
        }
      `
      const indirectErrors = validatePickerZoneNoInsetOverride(
        badIndirect,
        "registry/base/ui/pickers/bad-picker.tsx",
      )
      expect(indirectErrors).toHaveLength(4)
      expect(
        indirectErrors.every((e) =>
          e.includes("[picker-zone-no-inset-override]"),
        ),
      ).toBe(true)

      // 3. Cross-function non-interference (parameter & local shadowing) and allowed frame-owned CSS variable pattern
      const goodSource = `
        const ZONE_CLASS = "data-[surface=sheet]:pb-[env(safe-area-inset-bottom,0px)]"
        export function ShadowedParam(ZONE_CLASS: string) {
          return <ResponsivePickerFooter className={cn("px-3 py-2", ZONE_CLASS)} />
        }
        export function ShadowedLocal() {
          const ZONE_CLASS = "px-3 py-2"
          return <SelectionCommitFooter className={ZONE_CLASS} />
        }
        export function FrameOwned() {
          return (
            <ResponsivePickerFrame
              surface="drawer"
              edge="bottom"
              className="data-[surface=drawer]:data-[edge=bottom]:[--picker-bottom-inset:max(env(safe-area-inset-bottom,0px),var(--drawer-keyboard-inset,0px))] pb-[var(--picker-bottom-inset,0px)]"
            >
              <ResponsivePickerScrollBody className="p-4" />
              <ResponsivePickerFooter className="px-3 py-2" />
            </ResponsivePickerFrame>
          )
        }
      `
      expect(
        validatePickerZoneNoInsetOverride(
          goodSource,
          "registry/base/ui/foundation/responsive-picker-frame.tsx",
        ),
      ).toEqual([])

      // 4. Non-UI registry files are ignored; real shipped picker files pass cleanly
      expect(
        validatePickerZoneNoInsetOverride(
          badConstantsAndFooters,
          "registry/base/examples/pickers/demo.tsx",
        ),
      ).toEqual([])
      for (const realRelPath of [
        "registry/base/ui/foundation/responsive-picker-frame.tsx",
        "registry/base/ui/foundation/selection-commit.tsx",
        "registry/base/ui/pickers/responsive-command.tsx",
      ]) {
        const realSource = fs.readFileSync(
          path.join(ROOT_DIR, realRelPath),
          "utf8",
        )
        expect(
          validatePickerZoneNoInsetOverride(realSource, realRelPath),
          realRelPath,
        ).toEqual([])
      }
    })

    it("requires both vertical and horizontal focus-ring clearance (or // overflow-x-auto: comment) on overflow-x-auto/scroll in registry/base/ui/", () => {
      const badDirectAndDuplicates = `
        export function Strip() {
          return (
            <>
              <div className="flex overflow-x-auto" />
              <div className="flex overflow-x-auto px-2" />
              <div className="flex overflow-x-scroll py-1" />
              <div className="flex overflow-x-auto p-0" />
              <div className="flex overflow-x-auto px-0 py-0" />
              <div className="flex overflow-x-auto md:px-2 md:py-1" />
              <div className="flex overflow-x-auto" />
            </>
          )
        }
      `
      const directErrors = validateOverflowXAutoClearance(
        badDirectAndDuplicates,
        "registry/base/ui/navigation/sample.tsx",
      )
      expect(directErrors).toHaveLength(7)
      expect(directErrors[0]).toContain("[overflow-x-auto-clearance]")
      expect(directErrors[0]).toContain("// overflow-x-auto:")
      expect(directErrors[2]).toContain("overflow-x-scroll")

      // Same-file const bindings, hoisted JSX variables, TS casts/satisfies, computed keys, and conditional && non-pairing
      const badIndirect = `
        const UNPADDED_CONST = "flex overflow-x-auto px-1" as const
        const BARE_SCROLL = "flex overflow-x-scroll" satisfies string
        const hoistedStrip = <div className="flex overflow-x-auto py-1" />

        export function UsesBindings({ condA, condB }: { condA: boolean; condB: boolean }) {
          const computedProps = { ["className"]: ("flex overflow-x-auto px-2" as string) }
          return (
            <>
              {hoistedStrip}
              <div className={UNPADDED_CONST} />
              <div className={cn(BARE_SCROLL, "px-1")} />
              <div {...computedProps} />
              <div className={cn(condA && "overflow-x-auto", condB && "px-1 py-1")} />
            </>
          )
        }
      `
      const indirectErrors = validateOverflowXAutoClearance(
        badIndirect,
        "registry/base/ui/navigation/sample.tsx",
      )
      expect(indirectErrors).toHaveLength(5)
      expect(
        indirectErrors.every((e) => e.includes("[overflow-x-auto-clearance]")),
      ).toBe(true)

      // Lexical parameter shadowing & cross-function non-interference
      const scopingSource = `
        const SHARED_PAD = "px-2 py-1"
        const SHARED_SCROLL = "flex overflow-x-auto"

        export function SafeUsesOuterPad() {
          return <div className={cn(SHARED_SCROLL, SHARED_PAD)} />
        }

        export function BadShadowedParam(SHARED_PAD: string) {
          return <div className={cn(SHARED_SCROLL, SHARED_PAD)} />
        }

        export function BadShadowedLocal() {
          const SHARED_PAD = "px-2"
          return <div className={cn(SHARED_SCROLL, SHARED_PAD)} />
        }
      `
      const scopingErrors = validateOverflowXAutoClearance(
        scopingSource,
        "registry/base/ui/navigation/sample.tsx",
      )
      expect(scopingErrors).toHaveLength(2)

      // Exported unconsumed const without padding or comment fails too
      const exportedUnconsumed = `
        export const ORPHAN_SCROLL = "flex overflow-x-auto px-2"
      `
      expect(
        validateOverflowXAutoClearance(
          exportedUnconsumed,
          "registry/base/ui/navigation/sample.tsx",
        ),
      ).toHaveLength(1)

      // Valid patterns: px+py, p-*, pl+pr+pt+pb, ps+pe+pt+pb, useRender props, const composed in cn(), and documented // overflow-x-auto: comment
      const goodSource = `
        const X_STRIP = "flex overflow-x-auto" as const
        // overflow-x-auto: shared helper; callers own focus-ring padding
        export const DOCUMENTED_STRIP = "flex overflow-x-auto"

        export function ValidStrips({ isTop }: { isTop: boolean }) {
          const rendered = useRender({
            props: {
              className: cn(
                "m-0 flex",
                isTop ? "min-w-0 overflow-x-auto -mx-1 -my-1 px-1 py-1" : "p-0",
              ),
            },
          })
          return (
            <>
              {rendered}
              <div className="flex overflow-x-auto -mx-1 -my-1 px-1 py-1" />
              <div className="flex overflow-x-scroll p-1" />
              <div className="flex overflow-x-auto pl-1 pr-1 pt-1 pb-1" />
              <div className="flex overflow-x-auto ps-1 pe-1 pt-1 pb-1" />
              <div className={cn(X_STRIP, "px-2 py-1")} />
              <div
                // overflow-x-auto: inner wrapper owns horizontal and vertical clearance
                className="flex overflow-x-auto"
              />
            </>
          )
        }
      `
      expect(
        validateOverflowXAutoClearance(
          goodSource,
          "registry/base/ui/navigation/sample.tsx",
        ),
      ).toEqual([])

      // Non-registry/base/ui/ paths are ignored
      expect(
        validateOverflowXAutoClearance(
          badDirectAndDuplicates,
          "registry/base/examples/navigation/sample-demo.tsx",
        ),
      ).toEqual([])
      expect(
        validateOverflowXAutoClearance(
          badDirectAndDuplicates,
          "dev/sample.tsx",
        ),
      ).toEqual([])
    })

    it("hardens [non-modal-has-css-sync] with lexical @base-ui/react/dialog resolution, shadowing, computed keys, duplicates, and comment-stripped CSS display: none checks", () => {
      const validManifest = {
        css: {
          '[data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal]), [data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal])':
            { display: "none" },
        },
      }
      const validIndexCss = [
        '/* Avoid [data-slot="sheet-overlay"]:has(+ ...) adjacent combinator */',
        '[data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal]),',
        '[data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal]) { display: none; }',
      ].join("\n")
      const cleanSource = [
        'import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"',
        "export const handle = DialogPrimitive.createHandle()",
        "export function Clean() { return <div /> }",
      ].join("\n")

      // 1. Valid CSS with comment mentioning forbidden '+' passes cleanly
      expect(
        validateNonModalHasCssSync(
          validManifest,
          cleanSource,
          cleanSource,
          validIndexCss,
        ),
      ).toEqual([])

      // 2. Rejects commented-out index.css rules and missing/partial display: none declarations
      for (const badCss of [
        '/* [data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal]), [data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal]) { display: none; } */',
        '[data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal]), [data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal]) { /* display: none; */ visibility: hidden; }',
        '[data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal]) { display: none; }\n[data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal]) { opacity: 0; }',
      ]) {
        const cssErrors = validateNonModalHasCssSync(
          validManifest,
          cleanSource,
          cleanSource,
          badCss,
        )
        expect(
          cssErrors.some((e) => e.includes("[non-modal-has-css-sync]")),
          badCss,
        ).toBe(true)
      }

      // 3. Rejects aliased named/namespace imports, local const bindings, destructuring, as/satisfies, computed keys, hoisted JSX, and same-file duplicate violations
      const badAliasedAndBindings = `
        import { Dialog as D } from "@base-ui/react/dialog"
        import * as BaseDialog from "@base-ui/react/dialog"
        const PORTAL_KEY = "Portal" as const
        const RawPopup = (D as typeof D)["Popup" satisfies string]
        const RawPortal = D[PORTAL_KEY]
        const { Popup: DestructuredPopup } = D
        const { Dialog: { Portal: NsPortal } } = BaseDialog
        const hoisted = <RawPopup />
        export function Bad() {
          return (
            <>
              {hoisted}<D.Portal /><D.Popup /><BaseDialog.Dialog.Popup />
              <RawPortal /><DestructuredPopup /><NsPortal />
            </>
          )
        }
      `
      const aliasedErrors = validateNonModalHasCssSync(
        validManifest,
        badAliasedAndBindings,
        cleanSource,
        validIndexCss,
      )
      expect(aliasedErrors).toHaveLength(7)
      expect(
        aliasedErrors.every((e) => e.includes("[non-modal-has-css-sync]")),
      ).toBe(true)

      // 4. Respects parameter shadowing, destructured param shadowing, local shadowing, type-only imports, and cross-function non-interference
      const shadowedAndSafeSource = `
        import { Dialog as D } from "@base-ui/react/dialog"
        import type { Dialog as TypeOnlyDialog } from "@base-ui/react/dialog"
        const OuterPopup = D.Popup
        export function ParamShadow(D: { Popup: React.ComponentType; Portal: React.ComponentType }) {
          return <D.Portal><D.Popup /></D.Portal>
        }
        export function DestructuredParam({ OuterPopup }: { OuterPopup: React.ComponentType }) {
          return <OuterPopup />
        }
        export function LocalShadow() {
          const D = { Popup: CustomPopup, Portal: CustomPortal }
          const OuterPopup = CustomPopup
          return <D.Portal><D.Popup /><OuterPopup /></D.Portal>
        }
        export function UnrelatedA() { const Comp = D.Popup; return null }
        export function UnrelatedB() { const Comp = CustomPopup; return <Comp /> }
        export function LocalDialog() { const DialogPrimitive = CustomLocalDialog; return <DialogPrimitive.Popup /> }
        export function TypeOnlyShadow(TypeOnlyDialog: { Popup: React.ComponentType }) {
          return <TypeOnlyDialog.Popup />
        }
      `
      expect(
        validateNonModalHasCssSync(
          validManifest,
          shadowedAndSafeSource,
          shadowedAndSafeSource,
          validIndexCss,
        ),
      ).toEqual([])
    })
  },
)
