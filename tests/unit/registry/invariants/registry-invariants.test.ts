import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { withTempDir } from "../../../setup/registry-test-helpers"
import {
  validateImportSpecifier,
  validateLayerImport,
  validateManifestDependencySync,
  validateManifestFilesCoverage,
  validateManifestItemMetadata,
} from "../../../../scripts/check-registry-invariants.mjs"
import { validateCapabilityIsolation } from "../../../../scripts/lib/capability-isolation.mjs"
import { extractImportSpecifiers } from "../../../../scripts/lib/registry-scan.mjs"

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

    it("enforces unused npm dependencies, examples internal-module boundaries, facet-items/faceted-filter isolation, and strictRuleKeys", () => {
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

      // 3. facet-items and faceted-filter isolation + strictRuleKeys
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
  },
)
