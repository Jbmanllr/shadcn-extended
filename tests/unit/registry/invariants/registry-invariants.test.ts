import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import {
  loadOverlayManifests,
  withTempDir,
} from "../../../setup/registry-test-helpers"
import {
  validateImportSpecifier,
  validateLayerImport,
  validateManifestDependencySync,
  validateManifestFilesCoverage,
  validateManifestItemMetadata,
} from "../../../../scripts/check-registry-invariants.mjs"
import { validateCapabilityIsolation } from "../../../../scripts/lib/capability-isolation.mjs"
import { collectAdr0012BarIndicatorFiles } from "../../../../scripts/lib/invariants/css-invariants.mjs"
import { validateSplitSurfaceCssGovernance } from "../../../../scripts/lib/invariants/manifest-css-governance.mjs"
import {
  inspectPlaygroundSourceFile,
  inspectRegistrySourceFile,
} from "../../../../scripts/lib/invariants/source-inspection.mjs"
import {
  extractImportSpecifiers,
  ROOT_DIR,
} from "../../../../scripts/lib/registry-scan.mjs"

describe(
  "check-registry-invariants Tier 2 static rules",
  { timeout: 15_000 },
  () => {
    it("rejects cmdk and other forbidden packages in imports", () => {
      expect(
        validateImportSpecifier("cmdk", "registry/shadcn/ui/foo.tsx"),
      ).toContain("cmdk")
      expect(
        validateImportSpecifier("cmdk/subpath", "registry/shadcn/ui/foo.tsx"),
      ).toContain("cmdk")
      expect(
        validateImportSpecifier(
          "@radix-ui/react-dialog",
          "registry/shadcn/ui/foo.tsx",
        ),
      ).toContain("@radix-ui/react-dialog")
      expect(
        validateImportSpecifier("vaul", "registry/shadcn/ui/foo.tsx"),
      ).toContain("vaul")
      expect(
        validateImportSpecifier("motion/react", "registry/shadcn/ui/foo.tsx"),
      ).toContain("motion/react")
    })

    it("rejects root date-fns barrel imports while allowing date-fns/* subpaths", () => {
      expect(
        validateImportSpecifier(
          "date-fns",
          "registry/shadcn/ui/pickers/datetime/calendar-adapter.tsx",
        ),
      ).toContain("date-fns")
      expect(
        validateImportSpecifier(
          "date-fns/startOfMonth",
          "registry/shadcn/ui/pickers/datetime/calendar-adapter.tsx",
        ),
      ).toBeNull()
      expect(
        validateImportSpecifier(
          "date-fns/subMonths",
          "registry/shadcn/ui/pickers/datetime/calendar-adapter.tsx",
        ),
      ).toBeNull()
    })

    it("rejects root @base-ui/react barrel imports while allowing @base-ui/react/* subpaths", () => {
      expect(
        validateImportSpecifier(
          "@base-ui/react",
          "registry/shadcn/ui/pickers/shared/temporal-picker.tsx",
        ),
      ).toContain("@base-ui/react")
      expect(
        validateImportSpecifier(
          "@base-ui/react/autocomplete",
          "registry/shadcn/ui/pickers/command-panel.tsx",
        ),
      ).toBeNull()
    })

    it("rejects host shadcn command registryDependency and relative registryDependencies", () => {
      const badDepErrors = validateManifestDependencySync(
        [
          {
            name: "command-panel",
            type: "registry:ui",
            registryDependencies: ["command"],
            files: [
              {
                path: "registry/shadcn/ui/pickers/command-panel.tsx",
                content: "export const CommandPanel = () => null\n",
              },
            ],
          },
          {
            name: "foo",
            type: "registry:ui",
            registryDependencies: ["./responsive-engine"],
            files: [
              {
                path: "registry/shadcn/ui/foo.tsx",
                content: "export const Foo = () => null\n",
              },
            ],
          },
        ],
        { stockUiNames: new Set(["command"]) },
      )
      expect(badDepErrors).toHaveLength(2)
      expect(
        badDepErrors.some(
          (e) => e.includes("command-panel") && e.includes("command"),
        ),
      ).toBe(true)
      expect(
        badDepErrors.some(
          (e) => e.includes("foo") && e.includes("./responsive-engine"),
        ),
      ).toBe(true)

      const goodDepErrors = validateManifestDependencySync(
        [
          {
            name: "command-panel",
            type: "registry:ui",
            files: [
              {
                path: "registry/shadcn/ui/pickers/command-panel.tsx",
                content: "export const CommandPanel = () => null\n",
              },
            ],
          },
          {
            name: "faceted-filter",
            type: "registry:ui",
            registryDependencies: ["Jbmanllr/shadcn-extended/command-panel"],
            files: [
              {
                path: "registry/shadcn/ui/pickers/faceted-filter.tsx",
                content:
                  'import { CommandPanel } from "@/components/ui/shadcn-extended/command-panel"\nexport { CommandPanel }\n',
              },
            ],
          },
          {
            name: "calendar-adapter",
            type: "registry:ui",
            registryDependencies: ["calendar"],
            files: [
              {
                path: "registry/shadcn/ui/pickers/datetime/calendar-adapter.tsx",
                content:
                  'import { Calendar } from "@/components/ui/calendar"\nexport { Calendar }\n',
              },
            ],
          },
        ],
        { stockUiNames: new Set(["calendar"]) },
      )
      expect(goodDepErrors).toEqual([])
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

    it("enforces unidirectional layer boundaries and forbids relative imports in registry/", () => {
      expect(
        validateLayerImport(
          "registry/core/lib/responsive-engine.ts",
          "./responsive-config",
        ),
      ).toContain("Relative import")

      expect(
        validateLayerImport(
          "registry/core/lib/responsive-engine.ts",
          "@/hooks/use-responsive-surface",
        ),
      ).toContain("Layer violation")

      expect(
        validateLayerImport(
          "registry/core/hooks/use-responsive-surface.ts",
          "@/components/ui/shadcn-extended/responsive-overlay",
        ),
      ).toContain("Layer violation")

      expect(
        validateLayerImport(
          "registry/core/hooks/use-virtual-facet-list.ts",
          "@/components/ui/shadcn-extended/faceted-filter",
        ),
      ).toContain("Layer violation")

      expect(
        validateLayerImport(
          "registry/core/hooks/use-virtual-facet-list.ts",
          "@/lib/facet-items",
        ),
      ).toBeNull()

      expect(
        validateLayerImport(
          "registry/core/hooks/use-async-facet-items.ts",
          "@/components/ui/shadcn-extended/faceted-filter",
        ),
      ).toContain("Layer violation")

      expect(
        validateLayerImport(
          "registry/core/hooks/use-async-facet-items.ts",
          "@/lib/facet-items",
        ),
      ).toBeNull()

      expect(
        validateLayerImport(
          "registry/shadcn/ui/overlays/alert-drawer.tsx",
          "@/components/alert-drawer-demo",
        ),
      ).toContain("Layer violation")

      expect(
        validateLayerImport(
          "registry/shadcn/ui/overlays/alert-drawer.tsx",
          "@/components/ui/dialog",
        ),
      ).toBeNull()

      expect(
        validateLayerImport(
          "registry/shadcn/ui/overlays/alert-drawer.tsx",
          "@/components/ui/shadcn-extended/responsive-provider",
        ),
      ).toBeNull()
    })

    it("detects orphan source files, missing nested UI targets, and manifest-import dependency drift", () => {
      withTempDir("shadcn-inv-test-", (tmpDir) => {
        const manifestPath = path.join(
          tmpDir,
          "registry/shadcn/ui/overlays/demo-ui.manifest.json",
        )
        const uiFilePath = path.join(
          tmpDir,
          "registry/shadcn/ui/overlays/demo-ui.tsx",
        )
        const orphanPath = path.join(
          tmpDir,
          "registry/shadcn/ui/overlays/orphan-helper.tsx",
        )
        fs.mkdirSync(path.dirname(manifestPath), { recursive: true })
        fs.writeFileSync(
          manifestPath,
          JSON.stringify({
            name: "demo-ui",
            files: [
              {
                path: "registry/shadcn/ui/overlays/demo-ui.tsx",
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
          coverageErrors.some((e) =>
            e.includes('target "@ui/shadcn-extended/demo-ui.tsx"'),
          ),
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
                path: "registry/core/lib/base-lib.ts",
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
                path: "registry/shadcn/ui/overlays/consumer-ui.tsx",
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
            { path: "registry/core/lib/base-lib.ts", content: "export {}" },
          ],
        },
        {
          name: "consumer-ui",
          registryDependencies: ["Jbmanllr/shadcn-extended/base-lib"],
          files: [
            {
              path: "registry/shadcn/ui/overlays/consumer-ui.tsx",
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
          name: "alert-drawer",
          dependencies: ["lucide-react@^1.0.0"],
          files: [],
        },
      ])
      expect(
        isolationErrors.some((e) => e.includes("lucide-react@^1.0.0")),
      ).toBe(true)
    })

    it("forbids Base UI data-selected Tailwind variants in registry/shadcn/ui/ including the calendar adapter", () => {
      const badSource = `
      // Comment mentioning data-selected: should not trigger
      export function Item() {
        return (
          <div className="data-selected:bg-primary group-data-selected/row:text-white group-not-data-selected:opacity-0 not-data-selected:hidden" />
        )
      }
    `
      const errors = inspectRegistrySourceFile(
        badSource,
        "registry/shadcn/ui/pickers/faceted-filter-parts.tsx",
      ).errors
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
        inspectRegistrySourceFile(
          goodSource,
          "registry/shadcn/ui/pickers/faceted-filter-parts.tsx",
        ).errors,
      ).toEqual([])

      // All picker controls use attribute presence selectors.
      expect(
        inspectRegistrySourceFile(
          badSource,
          "registry/shadcn/ui/pickers/datetime/calendar-adapter.tsx",
        ).errors,
      ).toHaveLength(4)

      // Non-calendar picker files are not exempted from data-selected bans.
      expect(
        inspectRegistrySourceFile(
          badSource,
          "registry/shadcn/ui/pickers/datetime/date-time-picker-base.tsx",
        ).errors,
      ).toHaveLength(4)

      // Examples and hooks under registry/ are also scanned (stock src/components/ui/ is outside scope).
      expect(
        inspectRegistrySourceFile(
          badSource,
          "registry/shadcn/examples/pickers/demo.tsx",
        ).errors,
      ).toHaveLength(4)
      expect(
        inspectRegistrySourceFile(badSource, "src/components/ui/select.tsx")
          .errors,
      ).toEqual([])
    })

    it("forbids passing data-slot directly on overlay content shells in registry/", () => {
      const badSource = `
      export function Demo() {
        return (
          <>
            <DrawerContent data-slot="custom-drawer">A</DrawerContent>
            <SheetContent data-slot="custom-sheet">B</SheetContent>
            <DialogContent data-slot="custom-dialog">C</DialogContent>
            <PopoverContent data-slot="custom-popover">D</PopoverContent>
            <DrawerKeyboardShell data-slot="custom-shell">E</DrawerKeyboardShell>
            <AlertDrawerContent data-slot="custom-alert-drawer">F</AlertDrawerContent>
            <PickerShellContent data-slot="custom-picker">G</PickerShellContent>
            <FacetedFilterContent data-slot="custom-ff">H</FacetedFilterContent>
            <TimePickerContent data-slot="custom-tp">I</TimePickerContent>
            <DateTimePickerContent data-slot="custom-dtp">J</DateTimePickerContent>
          </>
        )
      }
    `
      const errors = inspectRegistrySourceFile(
        badSource,
        "registry/shadcn/ui/pickers/faceted-filter.tsx",
      ).errors
      expect(errors).toHaveLength(10)
      expect(errors[0]).toContain("no-overlay-shell-data-slot-override")
      expect(errors[0]).toContain("DrawerContent")
      expect(errors[0]).toContain("data-<feature>-part")
      expect(errors[0]).toContain("12665")

      const goodSource = `
      export function Demo() {
        return (
          <FacetedFilterContent data-faceted-filter-part="content">
            <div data-slot="inner-frame" />
          </FacetedFilterContent>
        )
      }
    `
      expect(
        inspectRegistrySourceFile(
          goodSource,
          "registry/shadcn/ui/pickers/faceted-filter.tsx",
        ).errors,
      ).toEqual([])
    })

    it("requires data-vertical:self-center or my-auto on vertical Separators with fixed height in registry/ and apps/docs/src/playgrounds/", () => {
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
      const errors = inspectRegistrySourceFile(
        badSource,
        "registry/shadcn/ui/pickers/faceted-filter.tsx",
      ).errors
      expect(errors).toHaveLength(3)
      expect(errors[0]).toContain("vertical-separator-alignment")
      expect(errors[0]).toContain("data-vertical:self-center")
      expect(errors[0]).toContain("my-auto")

      // Applies to relocated apps/docs/src/playgrounds/ files (legacy dev/ shims retired).
      const devErrors = inspectPlaygroundSourceFile(
        `export const x = <Separator orientation="vertical" className="h-4" />`,
        "dev/faceted-filter-showcase.tsx",
      ).errors
      expect(devErrors).toEqual([])
      expect(
        inspectPlaygroundSourceFile(
          `export const x = <Separator orientation="vertical" className="h-4" />`,
          "apps/docs/src/playgrounds/faceted-filter-showcase.tsx",
        ).errors,
      ).toHaveLength(1)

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
        inspectRegistrySourceFile(
          goodSource,
          "registry/shadcn/ui/pickers/faceted-filter.tsx",
        ).errors,
      ).toEqual([])
    })

    it("requires horizontal padding or an explicit // overflow-y-auto: reason comment on overflow-y-auto in registry/shadcn/ui/", () => {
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
      const errors = inspectRegistrySourceFile(
        badSource,
        "registry/shadcn/ui/overlays/adaptive-dialog.tsx",
      ).errors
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
        inspectRegistrySourceFile(
          goodSource,
          "registry/shadcn/ui/overlays/adaptive-dialog.tsx",
        ).errors,
      ).toEqual([])
    })

    it("enforces unused npm dependencies, examples internal-module boundaries, lib data-selected ban, expanded overlay shells, ADR-0012 bar/indicator CSS guard, facet-items/faceted-filter isolation, and strictRuleKeys", () => {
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
                path: "registry/core/lib/sample-item.ts",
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

      // 2. Examples layer must reject non-registry aliases and allow public entry points
      expect(
        validateLayerImport(
          "registry/shadcn/examples/navigation/navbar-demo.tsx",
          "@/dev/playground",
        ),
      ).toContain("Layer violation")
      expect(
        validateLayerImport(
          "registry/shadcn/examples/navigation/navbar-demo.tsx",
          "@/components/ui/shadcn-extended/navbar",
        ),
      ).toBeNull()

      // 3. registry/core/lib/ is scanned for forbidden data-selected: variant
      expect(
        inspectRegistrySourceFile(
          'export const X = "data-selected:bg-accent"',
          "registry/core/lib/navigation/nav-indicator-engine.ts",
        ).errors.filter((e) =>
          e.includes("[no-base-ui-data-selected-variant]"),
        ),
      ).toHaveLength(1)

      // 4. Expanded overlay shell tags reject direct data-slot overrides
      expect(
        inspectRegistrySourceFile(
          'export function Demo() { return <NavigationMenuContent data-slot="custom" /> }',
          "registry/shadcn/ui/navigation/demo.tsx",
        ).errors,
      ).toHaveLength(1)
      expect(
        inspectRegistrySourceFile(
          'export function Demo() { return <TimeRangePickerContent data-slot="custom" /> }',
          "registry/shadcn/ui/navigation/demo.tsx",
        ).errors,
      ).toHaveLength(1)

      // 5. ADR-0012 static CSS guard bans transition-all and scaleX/scaleY across bar & nav-indicator modules
      const barIndicatorFiles = collectAdr0012BarIndicatorFiles((relPath) => {
        const absPath = path.join(ROOT_DIR, relPath)
        return fs.existsSync(absPath)
          ? (JSON.parse(fs.readFileSync(absPath, "utf8")) as {
              readonly files?: readonly { readonly path?: string }[]
            })
          : undefined
      })
      for (const requiredModule of [
        "registry/shadcn/ui/navigation/navbar/navbar.tsx",
        "registry/shadcn/ui/navigation/navbar/navbar-core.tsx",
        "registry/shadcn/ui/navigation/navbar/navbar-parts.tsx",
        "registry/shadcn/ui/navigation/navbar/navbar-content.tsx",
        "registry/core/hooks/navigation/use-bar-disclosure.ts",
        "registry/core/lib/navigation/bar-axis-engine.ts",
        "registry/core/lib/navigation/nav-indicator-engine.ts",
      ]) {
        expect(barIndicatorFiles.has(requiredModule)).toBe(true)
      }
      expect(
        barIndicatorFiles.has(
          "registry/shadcn/ui/navigation/nav-indicator-classes.ts",
        ),
      ).toBe(false)

      const navIndicatorErrors = inspectRegistrySourceFile(
        'export const BAD = "transition-all scaleX(1.2)"',
        "registry/core/lib/navigation/nav-indicator-engine.ts",
        { barIndicatorFiles },
      ).errors
      expect(navIndicatorErrors).toHaveLength(2)
      expect(navIndicatorErrors[0]).toContain("[adr-0012-bar-css]")
      expect(navIndicatorErrors[0]).toContain("ADR-0012")

      expect(
        inspectRegistrySourceFile(
          'export const BAD = "transition-all scaleY(0.8)"',
          "registry/shadcn/ui/navigation/navbar/navbar-core.tsx",
          { barIndicatorFiles },
        ).errors,
      ).toHaveLength(2)
      expect(
        inspectRegistrySourceFile(
          'export const BAD = "transition-all"',
          "registry/shadcn/ui/navigation/navbar/navbar-parts.tsx",
          { barIndicatorFiles },
        ).errors,
      ).toHaveLength(1)
      expect(
        inspectRegistrySourceFile(
          'export const BAD = "transition-all"',
          "registry/shadcn/ui/navigation/navbar/navbar.tsx",
          { barIndicatorFiles },
        ).errors,
      ).toHaveLength(1)
      expect(
        inspectRegistrySourceFile(
          'export const BAD = "scaleX(1.1)"',
          "registry/core/lib/navigation/bar-axis-engine.ts",
          { barIndicatorFiles },
        ).errors,
      ).toHaveLength(1)
      expect(
        inspectRegistrySourceFile(
          'export const BAD = "scaleX(1.1)"',
          "registry/shadcn/ui/navigation/navbar/navbar-content.tsx",
          { barIndicatorFiles },
        ).errors,
      ).toHaveLength(1)
      expect(
        inspectRegistrySourceFile(
          'export const BAD = "transition-all scaleX(1.1)"',
          "registry/core/hooks/navigation/use-bar-disclosure.ts",
          { barIndicatorFiles },
        ).errors,
      ).toHaveLength(2)
      expect(
        inspectRegistrySourceFile(
          'export const OK = "transition-all scaleX(1)"',
          "registry/shadcn/ui/overlays/alert-drawer.tsx",
          { barIndicatorFiles },
        ).errors,
      ).toEqual([])

      // 6. facet-items and faceted-filter isolation + strictRuleKeys
      const poisonedFacetItems = [
        {
          name: "facet-items",
          type: "registry:lib",
          dependencies: ["cn"],
          registryDependencies: ["badge"],
          files: [],
        },
        {
          name: "faceted-filter",
          type: "registry:ui",
          dependencies: ["@tanstack/react-query"],
          registryDependencies: [
            "Jbmanllr/shadcn-extended/use-input-capability",
            "Jbmanllr/shadcn-extended/use-async-facet-items",
          ],
          files: [],
        },
      ]
      const facetErrors = validateCapabilityIsolation(poisonedFacetItems)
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
            e.includes("faceted-filter") && e.includes("use-input-capability"),
        ),
      ).toBe(true)
      expect(
        facetErrors.some(
          (e) =>
            e.includes("faceted-filter") && e.includes("@tanstack/react-query"),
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
      // 1. Pattern-matched overlay shells catch all wrapper Content/Shell tags & apps/docs/src/playgrounds/ while excluding NavbarContent
      const wrapperShellBad = `
      export function Shells() {
        return (
          <>
            <TooltipContent data-slot="bad-tip" />
            <SelectContent data-slot="bad-select" />
            <DropdownMenuSubContent data-slot="bad-dd-sub" />
            <ContextMenuSubContent data-slot="bad-cm-sub" />
            <MenubarSubContent data-slot="bad-mb-sub" />
            <DrawerKeyboardShell data-slot="bad-ks" />
            <AlertDrawerContent data-slot="bad-ad" />
            <FacetedFilterContent data-slot="bad-ff" />
            <TimePickerContent data-slot="bad-tp" />
            <TimeRangePickerContent data-slot="bad-trp" />
            <DateTimePickerContent data-slot="bad-dtp" />
            <PickerShell data-slot="bad-ps" />
            <PickerShellContent data-slot="bad-psc" />
            <NavbarContent data-slot="navbar-content" />
          </>
        )
      }
    `
      const shellErrors = inspectRegistrySourceFile(
        wrapperShellBad,
        "registry/shadcn/ui/overlays/sample.tsx",
      ).errors
      expect(shellErrors).toHaveLength(13)
      expect(shellErrors.some((e) => e.includes("NavbarContent"))).toBe(false)
      expect(
        inspectPlaygroundSourceFile(
          `export const D = <DrawerKeyboardShell data-slot="bad" />`,
          "dev/sample.tsx",
        ).errors,
      ).toEqual([])
      expect(
        inspectPlaygroundSourceFile(
          `export const D = <DrawerKeyboardShell data-slot="bad" />`,
          "apps/docs/src/playgrounds/sample.tsx",
        ).errors,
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
        inspectRegistrySourceFile(
          sepBad,
          "registry/shadcn/ui/navigation/sample.tsx",
        ).errors,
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
      const scrollErrors = inspectRegistrySourceFile(
        scrollBad,
        "registry/shadcn/ui/overlays/sample.tsx",
      ).errors
      expect(scrollErrors).toHaveLength(2)
      expect(scrollErrors[0]).toContain("overflow-y-scroll")
      expect(scrollErrors[1]).toContain("overflow-auto")

      // 4. collectAdr0012BarIndicatorFiles dynamically includes navbar & use-nav-indicator hooks and bans transition-all on all navigation/* while allowing scale on scroll-progress.tsx
      const barIndicatorFiles = collectAdr0012BarIndicatorFiles((relPath) => {
        const absPath = path.join(ROOT_DIR, relPath)
        return fs.existsSync(absPath)
          ? (JSON.parse(fs.readFileSync(absPath, "utf8")) as {
              readonly files?: readonly { readonly path?: string }[]
            })
          : undefined
      })
      for (const hookFile of [
        "registry/core/hooks/navigation/use-bar-disclosure.ts",
        "registry/core/hooks/navigation/use-bar-runtime.ts",
        "registry/core/hooks/navigation/use-nav-indicator.ts",
        "registry/shadcn/ui/navigation/navbar/navbar-content.tsx",
      ]) {
        expect(barIndicatorFiles.has(hookFile), hookFile).toBe(true)
      }
      expect(
        inspectRegistrySourceFile(
          'export const BAD = "transition-all"',
          "registry/shadcn/ui/navigation/scroll-progress.tsx",
          { barIndicatorFiles },
        ).errors,
      ).toHaveLength(1)
      expect(
        inspectRegistrySourceFile(
          'export const OK = "scale-x-0 scaleX(0.5) scaleY(0.5)"',
          "registry/shadcn/ui/navigation/scroll-progress.tsx",
          { barIndicatorFiles },
        ).errors,
      ).toEqual([])
      expect(
        inspectRegistrySourceFile(
          'export const BAD = "transition-all"',
          "registry/core/hooks/navigation/use-bar-runtime.ts",
          { barIndicatorFiles },
        ).errors,
      ).toHaveLength(1)

      // 5. apps/docs/src/playgrounds/ files are scanned for data-selected: variant (legacy dev/ shims retired)
      expect(
        inspectPlaygroundSourceFile(
          'export const BAD = "data-selected:bg-primary"',
          "dev/sample.tsx",
        ).errors,
      ).toEqual([])
      expect(
        inspectPlaygroundSourceFile(
          'export const BAD = "data-selected:bg-primary"',
          "apps/docs/src/playgrounds/sample.tsx",
        ).errors,
      ).toHaveLength(1)
    })

    it("enforces [no-static-jsx-inspection], [no-direct-match-media], [no-as-never], and [non-modal-has-css-sync]", () => {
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
      const jsxErrors = inspectRegistrySourceFile(
        jsxBad,
        "registry/shadcn/ui/overlays/bad.tsx",
      ).errors
      expect(jsxErrors.length).toBeGreaterThanOrEqual(4)
      expect(jsxErrors[0]).toContain("[no-static-jsx-inspection]")
      expect(
        inspectRegistrySourceFile(
          `// Children.toArray and containsElementOfType in comment\nexport function Good() { return <div /> }`,
          "registry/shadcn/ui/overlays/good.tsx",
        ).errors,
      ).toEqual([])
      expect(
        inspectRegistrySourceFile(jsxBad, "registry/core/lib/not-ui.ts").errors,
      ).toEqual([])

      // 2. [no-direct-match-media]
      const matchMediaBad = `
      export function probe() {
        return window.matchMedia("(min-width: 768px)").matches || globalThis.matchMedia("(hover: hover)").matches
      }
    `
      const mmErrors = inspectRegistrySourceFile(
        matchMediaBad,
        "registry/core/hooks/use-bad.ts",
      ).errors
      expect(mmErrors).toHaveLength(2)
      expect(mmErrors[0]).toContain("[no-direct-match-media]")
      expect(
        inspectRegistrySourceFile(
          matchMediaBad,
          "registry/core/lib/media-query-store.ts",
        ).errors,
      ).toEqual([])

      // 4. [no-as-never]
      const asNeverBad = `export const x = ({} as never)`
      const asNeverErrors = inspectRegistrySourceFile(
        asNeverBad,
        "registry/shadcn/ui/overlays/bad.tsx",
      ).errors
      expect(asNeverErrors).toHaveLength(1)
      expect(asNeverErrors[0]).toContain("[no-as-never]")
      expect(
        inspectRegistrySourceFile(
          `// as never in comment\nexport type Empty = Record<string, never>`,
          "registry/shadcn/ui/overlays/good.tsx",
        ).errors,
      ).toEqual([])

      // 4b. [no-testid]
      const testIdBad = `
        export function Demo() {
          const obj = { "data-testid": "x", ["data-testid"]: "y" }
          return <div data-testid="demo" {...obj} />
        }
      `
      const testIdErrors = inspectRegistrySourceFile(
        testIdBad,
        "registry/shadcn/examples/navigation/bad-demo.tsx",
      ).errors
      expect(testIdErrors).toHaveLength(3)
      expect(testIdErrors[0]).toContain("[no-testid]")
      expect(
        inspectRegistrySourceFile(
          `// data-testid in comment\nexport interface Props { readonly "data-testid"?: string }\nexport function Ok(props: Props) { return <div {...props} /> }`,
          "registry/shadcn/ui/overlays/good.tsx",
        ).errors,
      ).toEqual([])
      expect(
        inspectPlaygroundSourceFile(
          testIdBad,
          "apps/docs/src/playgrounds/navbar-playground.tsx",
        ).errors,
      ).toEqual([])

      // 5. [non-modal-has-css-sync] & overlay CSS governance
      const overlayManifests = loadOverlayManifests()
      const realIndexCssSource = fs.readFileSync(
        path.join(ROOT_DIR, "src/index.css"),
        "utf8",
      )
      expect(
        validateSplitSurfaceCssGovernance({
          ...overlayManifests,
          indexCssSource: realIndexCssSource,
        }),
      ).toEqual([])

      // Rejects adjacent sibling '+' combinator (breaks across Base UI FocusGuard)
      const adjacentCombinatorErrors = validateSplitSurfaceCssGovernance({
        ...overlayManifests,
        adaptiveOverlayCssManifest: {
          ...overlayManifests.adaptiveOverlayCssManifest,
          css: {
            '[data-slot="sheet-overlay"]:has(+ [data-slot="sheet-content"][data-non-modal])':
              { display: "none" },
          },
        },
        indexCssSource: realIndexCssSource,
      })
      expect(
        adjacentCombinatorErrors.some((e) =>
          e.includes("[non-modal-has-css-sync]"),
        ),
      ).toBe(true)

      // Rejects missing manifest "css" block
      const missingCssErrors = validateSplitSurfaceCssGovernance({
        ...overlayManifests,
        adaptiveOverlayCssManifest: {},
        indexCssSource: realIndexCssSource,
      })
      expect(
        missingCssErrors.some((e) => e.includes("[non-modal-has-css-sync]")),
      ).toBe(true)
    })

    it("enforces hardened manifest coverage, metadata shape, layer direction, non-entry UI bans, unknown host deps, and dependency cycles", () => {
      // 1. validateManifestFilesCoverage: unknown @alias/, examples target/demo category, nested hooks target
      withTempDir("shadcn-cov-hardened-", (tmpDir) => {
        const exManifest = path.join(
          tmpDir,
          "registry/shadcn/examples/nav/sample-demo.manifest.json",
        )
        const exFile = path.join(
          tmpDir,
          "registry/shadcn/examples/nav/sample-demo.tsx",
        )
        const hookManifest = path.join(
          tmpDir,
          "registry/core/hooks/sub/use-nested.manifest.json",
        )
        const hookFile = path.join(
          tmpDir,
          "registry/core/hooks/sub/use-nested.ts",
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
                path: "registry/shadcn/examples/nav/sample-demo.tsx",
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
                path: "registry/core/hooks/sub/use-nested.ts",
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
        "registry/shadcn/ui/overlays/expected-name.manifest.json",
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
                path: "registry/core/lib/bad-lib.ts",
                content:
                  'import { A } from "@/components/ui/shadcn-extended/some-ui"\nimport { B } from "@/components/ui/button"\nexport { A, B }',
              },
            ],
          },
          {
            name: "bad-hook",
            type: "registry:hook",
            registryDependencies: ["Jbmanllr/shadcn-extended/some-ui"],
            files: [
              {
                path: "registry/core/hooks/bad-hook.ts",
                content:
                  'import { A } from "@/components/ui/shadcn-extended/some-ui"\nexport { A }',
              },
            ],
          },
          {
            name: "some-ui",
            type: "registry:ui",
            registryDependencies: ["dialogg"],
            files: [
              {
                path: "registry/shadcn/ui/overlays/some-ui.tsx",
                content: "export const A = 1",
              },
              {
                path: "registry/shadcn/ui/overlays/some-ui-content.tsx",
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
                path: "registry/shadcn/ui/overlays/other-ui.tsx",
                content:
                  'import { Private } from "@/components/ui/shadcn-extended/some-ui-content"\nimport { CB } from "@/components/ui/shadcn-extended/cycle-b"\nexport { Private, CB }',
              },
            ],
          },
          {
            name: "cycle-b",
            type: "registry:ui",
            registryDependencies: ["Jbmanllr/shadcn-extended/other-ui"],
            files: [
              {
                path: "registry/shadcn/ui/overlays/cycle-b.tsx",
                content:
                  'import { Private } from "@/components/ui/shadcn-extended/other-ui"\nexport const CB = Private',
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

      // Non-entry internal UI modules (including faceted-filter-core) are banned across other manifests and examples
      const sharedAllowErrors = validateManifestDependencySync(
        [
          {
            name: "faceted-filter",
            type: "registry:ui",
            files: [
              {
                path: "registry/shadcn/ui/pickers/facets/faceted-filter.tsx",
                content: "export const FF = 1",
              },
              {
                path: "registry/shadcn/ui/pickers/facets/faceted-filter-core.tsx",
                content: "export const FC = 2",
              },
            ],
          },
          {
            name: "filter-ui",
            type: "registry:ui",
            registryDependencies: ["Jbmanllr/shadcn-extended/faceted-filter"],
            files: [
              {
                path: "registry/shadcn/ui/pickers/facets/filter-ui.tsx",
                content:
                  'import { FC } from "@/components/ui/shadcn-extended/faceted-filter-core"\nexport { FC }',
              },
            ],
          },
          {
            name: "filter-demo",
            type: "registry:component",
            registryDependencies: ["Jbmanllr/shadcn-extended/faceted-filter"],
            files: [
              {
                path: "registry/shadcn/examples/pickers/filter-demo.tsx",
                content:
                  'import { FC } from "@/components/ui/shadcn-extended/faceted-filter-core"\nexport { FC }',
              },
            ],
          },
        ],
        { stockUiNames: new Set() },
      )
      expect(
        sharedAllowErrors.some(
          (e) => e.includes("filter-ui") && e.includes("faceted-filter-core"),
        ),
      ).toBe(true)
      expect(
        sharedAllowErrors.some(
          (e) => e.includes("filter-demo") && e.includes("faceted-filter-core"),
        ),
      ).toBe(true)

      // 4. Authoritative catalog.nonEntryUiAliases rejects split modules with or without legacy suffixes
      // (including non-suffix split files like grid-geometry as well as navbar-content / navbar-controls)
      const nonSuffixErrors = validateManifestDependencySync(
        [
          {
            name: "grid",
            type: "registry:ui",
            files: [
              {
                path: "registry/shadcn/ui/layout/grid/grid.tsx",
                content: "export const Grid = 1",
              },
              {
                path: "registry/shadcn/ui/layout/grid/grid-geometry.ts",
                content: "export const geom = 2",
              },
            ],
          },
          {
            name: "navbar",
            type: "registry:ui",
            files: [
              {
                path: "registry/shadcn/ui/navigation/navbar/navbar.tsx",
                content: "export const Navbar = 1",
              },
              {
                path: "registry/shadcn/ui/navigation/navbar/navbar-content.tsx",
                content: "export const NavbarContent = 2",
              },
              {
                path: "registry/shadcn/ui/navigation/navbar/navbar-controls.tsx",
                content: "export const NavbarControls = 3",
              },
            ],
          },
          {
            name: "grid-demo",
            type: "registry:component",
            registryDependencies: ["Jbmanllr/shadcn-extended/grid"],
            files: [
              {
                path: "registry/shadcn/examples/layout/grid-demo.tsx",
                content:
                  'import { geom } from "@/components/ui/shadcn-extended/grid-geometry"\nexport { geom }',
              },
            ],
          },
          {
            name: "navbar-demo",
            type: "registry:component",
            registryDependencies: ["Jbmanllr/shadcn-extended/navbar"],
            files: [
              {
                path: "registry/shadcn/examples/navigation/navbar-demo.tsx",
                content: [
                  'import { NavbarContent } from "@/components/ui/shadcn-extended/navbar-content"',
                  'import { NavbarControls } from "@/components/ui/shadcn-extended/navbar-controls"',
                  "export { NavbarContent, NavbarControls }",
                ].join("\n"),
              },
            ],
          },
        ],
        { stockUiNames: new Set() },
      )
      expect(
        nonSuffixErrors.some(
          (e) =>
            e.includes("grid-demo") &&
            e.includes("grid-geometry") &&
            e.includes("non-entry internal UI module"),
        ),
      ).toBe(true)
      expect(
        nonSuffixErrors.some(
          (e) =>
            e.includes("navbar-demo") &&
            e.includes("navbar-content") &&
            e.includes("non-entry internal UI module"),
        ),
      ).toBe(true)
      expect(
        nonSuffixErrors.some(
          (e) =>
            e.includes("navbar-demo") &&
            e.includes("navbar-controls") &&
            e.includes("non-entry internal UI module"),
        ),
      ).toBe(true)
      expect(
        validateLayerImport(
          "registry/shadcn/examples/navigation/navbar-demo.tsx",
          "@/components/ui/shadcn-extended/navbar-content",
        ),
      ).toBeNull()
      expect(
        validateLayerImport(
          "registry/shadcn/examples/navigation/navbar-demo.tsx",
          "@/components/ui/shadcn-extended/navbar-controls",
        ),
      ).toBeNull()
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
        inspectRegistrySourceFile(
          badDirect,
          "registry/shadcn/ui/pickers/example.tsx",
        ).errors,
      ).toHaveLength(3)
      expect(
        inspectRegistrySourceFile(
          badShorthands,
          "registry/shadcn/ui/pickers/example.tsx",
        ).errors,
      ).toHaveLength(2)
      expect(
        inspectRegistrySourceFile(
          badHoistedAndJsx,
          "registry/shadcn/ui/navigation/example.tsx",
        ).errors,
      ).toHaveLength(3)
      expect(
        inspectRegistrySourceFile(
          goodGuardedAndStatic,
          "registry/shadcn/ui/pickers/example.tsx",
        ).errors,
      ).toEqual([])
      expect(
        inspectRegistrySourceFile(
          goodScopedNonCollision,
          "registry/shadcn/ui/navigation/example.tsx",
        ).errors,
      ).toEqual([])
      expect(
        inspectRegistrySourceFile(
          badCastComputedAndMergePropsN,
          "registry/shadcn/ui/pickers/example.tsx",
        ).errors,
      ).toHaveLength(5)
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
              <CommandPanelFooter className="data-[surface=sheet]:pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]" />
            </>
          )
        }
      `
      const directErrors = inspectRegistrySourceFile(
        badConstantsAndFooters,
        "registry/shadcn/ui/pickers/shared/temporal-picker.tsx",
      ).errors
      expect(directErrors).toHaveLength(5)
      expect(directErrors[0]).toContain("[picker-zone-no-inset-override]")

      // 2. Same-file const bindings, as/satisfies unwrapping, computed keys, hoisted JSX variables, and same-const duplicate sites
      const badIndirect = `
        const SHEET_INSET =
          "data-[surface=sheet]:pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]" as const
        const ZONE_PROPS = {
          ["data-picker-zone"]: "footer" as const,
          ["className"]: (
            "data-[surface=drawer]:pb-[var(--drawer-keyboard-inset,0px)]" satisfies string
          ),
        }
        export function Picker() {
          const hoistedFooter = <div {...ZONE_PROPS} />
          const hoistedBody = <PickerFooter className={cn("p-2", SHEET_INSET)} />
          const secondBody = <PickerFooter className={cn("p-2", SHEET_INSET)} />
          return (
            <div>
              {hoistedBody}
              {secondBody}
              {hoistedFooter}
            </div>
          )
        }
      `
      const indirectErrors = inspectRegistrySourceFile(
        badIndirect,
        "registry/shadcn/ui/pickers/bad-picker.tsx",
      ).errors
      expect(indirectErrors).toHaveLength(3)
      expect(
        indirectErrors.every((e) =>
          e.includes("[picker-zone-no-inset-override]"),
        ),
      ).toBe(true)

      // 3. Cross-function non-interference (parameter & local shadowing) and clean design padding
      const goodSource = `
        const ZONE_CLASS = "data-[surface=sheet]:pb-[env(safe-area-inset-bottom,0px)]"
        export function ShadowedParam(ZONE_CLASS: string) {
          return <PickerFooter className={cn("px-3 py-2", ZONE_CLASS)} />
        }
        export function ShadowedLocal() {
          const ZONE_CLASS = "px-3 py-2"
          return <SelectionCommitFooter className={ZONE_CLASS} />
        }
        export function CleanZones() {
          return (
            <div data-picker-zone="body" className="p-4">
              <PickerFooter className="px-3 py-2" />
            </div>
          )
        }
      `
      expect(
        inspectRegistrySourceFile(
          goodSource,
          "registry/shadcn/ui/pickers/shared/temporal-picker.tsx",
        ).errors,
      ).toEqual([])

      // 4. Non-UI registry files are ignored; real shipped picker files pass cleanly
      expect(
        inspectRegistrySourceFile(
          badConstantsAndFooters,
          "registry/shadcn/examples/pickers/demo.tsx",
        ).errors,
      ).toEqual([])
      for (const realRelPath of [
        "registry/shadcn/ui/pickers/shared/temporal-picker.tsx",
        "registry/shadcn/ui/pickers/shared/temporal-picker-core.tsx",
        "registry/shadcn/ui/pickers/command-panel.tsx",
      ]) {
        const realSource = fs.readFileSync(
          path.join(ROOT_DIR, realRelPath),
          "utf8",
        )
        expect(
          inspectRegistrySourceFile(realSource, realRelPath).errors,
          realRelPath,
        ).toEqual([])
      }
    })

    it("requires both vertical and horizontal focus-ring clearance (or // overflow-x-auto: comment) on overflow-x-auto/scroll in registry/shadcn/ui/", () => {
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
      const directErrors = inspectRegistrySourceFile(
        badDirectAndDuplicates,
        "registry/shadcn/ui/navigation/sample.tsx",
      ).errors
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
      const indirectErrors = inspectRegistrySourceFile(
        badIndirect,
        "registry/shadcn/ui/navigation/sample.tsx",
      ).errors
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
      const scopingErrors = inspectRegistrySourceFile(
        scopingSource,
        "registry/shadcn/ui/navigation/sample.tsx",
      ).errors
      expect(scopingErrors).toHaveLength(2)

      // Exported unconsumed const without padding or comment fails too
      const exportedUnconsumed = `
        export const ORPHAN_SCROLL = "flex overflow-x-auto px-2"
      `
      expect(
        inspectRegistrySourceFile(
          exportedUnconsumed,
          "registry/shadcn/ui/navigation/sample.tsx",
        ).errors,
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
        inspectRegistrySourceFile(
          goodSource,
          "registry/shadcn/ui/navigation/sample.tsx",
        ).errors,
      ).toEqual([])

      // Non-registry/shadcn/ui/ paths are ignored
      expect(
        inspectRegistrySourceFile(
          badDirectAndDuplicates,
          "registry/shadcn/examples/navigation/sample-demo.tsx",
        ).errors,
      ).toEqual([])
      expect(
        inspectPlaygroundSourceFile(
          badDirectAndDuplicates,
          "apps/docs/src/playgrounds/sample.tsx",
        ).errors,
      ).toEqual([])
    })

    it("hardens [non-modal-has-css-sync] with comment-stripped CSS display: none and adjacent combinator checks", () => {
      const overlayManifests = loadOverlayManifests()
      const validIndexCss = [
        '/* Avoid [data-slot="sheet-overlay"]:has(+ ...) adjacent combinator */',
        '[data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal]),',
        '[data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal]) { display: none; }',
      ].join("\n")

      // 1. Valid CSS with comment mentioning forbidden '+' passes cleanly
      expect(
        validateSplitSurfaceCssGovernance({
          ...overlayManifests,
          indexCssSource: validIndexCss,
        }),
      ).toEqual([])

      // 2. Rejects commented-out index.css rules and missing/partial display: none declarations
      for (const badCss of [
        '/* [data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal]), [data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal]) { display: none; } */',
        '[data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal]), [data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal]) { /* display: none; */ visibility: hidden; }',
        '[data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal]) { display: none; }\n[data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal]) { opacity: 0; }',
      ]) {
        const cssErrors = validateSplitSurfaceCssGovernance({
          ...overlayManifests,
          indexCssSource: badCss,
        })
        expect(
          cssErrors.some((e) => e.includes("[non-modal-has-css-sync]")),
          badCss,
        ).toBe(true)
      }
    })
  },
)
