import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import {
  validateImportSpecifier,
  validateLayerImport,
  validateManifestDependencySync,
  validateManifestFilesCoverage,
  validateManifestItemMetadata,
} from "../../../../scripts/check-registry-invariants.mjs"
import { validateCapabilityIsolation } from "../../../../scripts/lib/capability-isolation.mjs"
import {
  extractImportSpecifiers,
  normalizeRegistryDependencyName,
  ROOT_DIR,
} from "../../../../scripts/lib/registry-scan.mjs"
import { withTempDir } from "../../../setup/registry-test-helpers"

describe("ImportTypeNode extraction, flat target validation, and URL registryDependency isolation", () => {
  it("extracts TypeScript ImportTypeNode specifiers and enforces forbidden packages, layer boundaries, manifest sync, and capability isolation", () => {
    const importTypeSource = [
      'export type BadPkg = import("@radix-ui/react-dialog").DialogProps',
      'export type HostDialog = import("@/components/ui/dialog").DialogProps',
      'export type LucideIcon = import("lucide-react").LucideProps',
    ].join("\n")

    const specs = extractImportSpecifiers(
      importTypeSource,
      "registry/shadcn/ui/overlays/sample.tsx",
    )
    expect(specs).toEqual([
      "@radix-ui/react-dialog",
      "@/components/ui/dialog",
      "lucide-react",
    ])

    expect(
      validateImportSpecifier(
        specs[0] ?? "",
        "registry/shadcn/ui/overlays/sample.tsx",
      ),
    ).toContain("@radix-ui/react-dialog")

    expect(
      validateLayerImport("registry/core/lib/sample.ts", specs[1] ?? ""),
    ).toContain("Layer violation")

    const syncErrors = validateManifestDependencySync(
      [
        {
          name: "sample-item",
          type: "registry:ui",
          dependencies: [],
          registryDependencies: [],
          files: [
            {
              path: "registry/shadcn/ui/overlays/sample.tsx",
              content:
                'export type Icon = import("lucide-react").LucideProps\nexport type D = import("@/components/ui/dialog").DialogProps\n',
            },
          ],
        },
      ],
      { stockUiNames: new Set(["dialog"]) },
    )
    expect(syncErrors.some((e) => e.includes("lucide-react"))).toBe(true)
    expect(syncErrors.some((e) => e.includes('"dialog"'))).toBe(true)

    const capErrors = validateCapabilityIsolation(
      [
        {
          name: "icon-free-item",
          type: "registry:ui",
          dependencies: [],
          registryDependencies: [],
          files: [
            {
              path: "registry/shadcn/ui/foundation/icon-free-item.tsx",
              content:
                'export type Icon = import("lucide-react").LucideProps\n',
            },
          ],
        },
      ],
      {
        rules: {
          "icon-free-item": {
            forbiddenTransitivePackages: ["lucide-react"],
          },
        },
      },
    )
    expect(capErrors.some((e) => e.includes("lucide-react"))).toBe(true)
  })

  it("rejects mismatched install targets on flat Core lib, Core hook, and Style Target UI entries while allowing omitted or exact matching targets", () => {
    withTempDir("shadcn-extended-flat-targets-", (tmpRoot) => {
      const write = (rel: string, content: string) => {
        const full = path.join(tmpRoot, rel)
        fs.mkdirSync(path.dirname(full), { recursive: true })
        fs.writeFileSync(full, content, "utf8")
        return full
      }

      const hookFile = write(
        "registry/core/hooks/use-sample.ts",
        "export const useSample = () => 1\n",
      )
      const hookManifest = write(
        "registry/core/hooks/use-sample.manifest.json",
        "{}\n",
      )
      const libFile = write(
        "registry/core/lib/sample-lib.ts",
        "export const sampleLib = 1\n",
      )
      const libManifest = write(
        "registry/core/lib/sample-lib.manifest.json",
        "{}\n",
      )
      const uiFile = write(
        "registry/shadcn/ui/flat-ui.tsx",
        "export const FlatUi = () => null\n",
      )
      const uiManifest = write(
        "registry/shadcn/ui/flat-ui.manifest.json",
        "{}\n",
      )

      const mismatchErrors = validateManifestFilesCoverage(
        [
          {
            category: "hooks",
            fullPath: hookManifest,
            item: {
              name: "use-sample",
              files: [
                {
                  path: "registry/core/hooks/use-sample.ts",
                  type: "registry:hook",
                  target: "@lib/use-sample.ts",
                },
              ],
            },
          },
          {
            category: "lib",
            fullPath: libManifest,
            item: {
              name: "sample-lib",
              files: [
                {
                  path: "registry/core/lib/sample-lib.ts",
                  type: "registry:lib",
                  target: "@hooks/sample-lib.ts",
                },
              ],
            },
          },
          {
            category: "ui",
            fullPath: uiManifest,
            item: {
              name: "flat-ui",
              files: [
                {
                  path: "registry/shadcn/ui/flat-ui.tsx",
                  type: "registry:ui",
                  target: "@lib/flat-ui.tsx",
                },
              ],
            },
          },
        ],
        [hookManifest, hookFile, libManifest, libFile, uiManifest, uiFile],
        tmpRoot,
      )
      expect(mismatchErrors).toHaveLength(3)
      expect(mismatchErrors[0]).toContain("@hooks/use-sample.ts")
      expect(mismatchErrors[1]).toContain("@lib/sample-lib.ts")
      expect(mismatchErrors[2]).toContain("@ui/shadcn-extended/flat-ui.tsx")

      // Omitted target and exact matching target both pass for flat entries
      const validErrors = validateManifestFilesCoverage(
        [
          {
            category: "hooks",
            fullPath: hookManifest,
            item: {
              name: "use-sample",
              files: [
                {
                  path: "registry/core/hooks/use-sample.ts",
                  type: "registry:hook",
                },
              ],
            },
          },
          {
            category: "lib",
            fullPath: libManifest,
            item: {
              name: "sample-lib",
              files: [
                {
                  path: "registry/core/lib/sample-lib.ts",
                  type: "registry:lib",
                  target: "@lib/sample-lib.ts",
                },
              ],
            },
          },
          {
            category: "ui",
            fullPath: uiManifest,
            item: {
              name: "flat-ui",
              files: [
                {
                  path: "registry/shadcn/ui/flat-ui.tsx",
                  type: "registry:ui",
                  target: "@ui/shadcn-extended/flat-ui.tsx",
                },
              ],
            },
          },
        ],
        [hookManifest, hookFile, libManifest, libFile, uiManifest, uiFile],
        tmpRoot,
      )
      expect(validErrors).toEqual([])
    })
  })

  it("keeps malformed URL references distinct from published and checked-in dependency names", () => {
    expect(
      normalizeRegistryDependencyName("Jbmanllr/shadcn-extended/grid.json"),
    ).toBe("grid")
    expect(
      normalizeRegistryDependencyName("https://example.test/r/grid.json?q=1"),
    ).toBe("grid")
    expect(
      normalizeRegistryDependencyName("https://[invalid/r/grid.json"),
    ).toBe("https://[invalid/r/grid")
  })

  it("rejects arbitrary HTTP(S) registryDependencies in checked-in source manifests while allowing matching built URL prefixes", () => {
    const syncErrors = validateManifestDependencySync([
      {
        name: "sample",
        type: "registry:ui",
        dependencies: [],
        registryDependencies: [
          "https://evil.example/r/dialog.json",
          "http://127.0.0.1:4123/r/dialog.json",
          "https://evil.example/r/responsive-engine.json",
        ],
        files: [
          {
            path: "registry/shadcn/ui/overlays/sample.tsx",
            content: "export const Sample = () => null\n",
          },
        ],
      },
    ])
    expect(
      syncErrors.some((e) => e.includes("https://evil.example/r/dialog.json")),
    ).toBe(true)
    expect(
      syncErrors.some((e) => e.includes("http://127.0.0.1:4123/r/dialog.json")),
    ).toBe(true)
    expect(
      syncErrors.some((e) =>
        e.includes("https://evil.example/r/responsive-engine.json"),
      ),
    ).toBe(true)

    const items = [
      {
        name: "responsive-engine",
        type: "registry:lib",
        dependencies: [],
        registryDependencies: [],
        files: [
          {
            path: "registry/core/lib/responsive-engine.ts",
            content: "export const x = 1\n",
          },
        ],
      },
      {
        name: "sample-core",
        type: "registry:hook",
        dependencies: [],
        registryDependencies: ["https://evil.example/r/responsive-engine.json"],
        files: [
          {
            path: "registry/core/hooks/sample-core.ts",
            content: "export const useSample = () => 1\n",
          },
        ],
      },
    ]

    // Default (source manifest mode): external HTTP(S) URLs are rejected
    const sourceCapErrors = validateCapabilityIsolation(items, {
      rootDir: ROOT_DIR,
      rules: {
        "sample-core": {
          allowedTransitiveRegistryDeps: ["responsive-engine"],
        },
      },
    })
    expect(
      sourceCapErrors.some((e) =>
        e.includes("https://evil.example/r/responsive-engine.json"),
      ),
    ).toBe(true)

    // Built-artifact mode with matching URL prefix passes
    const builtOkErrors = validateCapabilityIsolation(items, {
      rootDir: ROOT_DIR,
      allowedRegistryDepUrlPrefix: "https://evil.example/r",
      rules: {
        "sample-core": {
          allowedTransitiveRegistryDeps: ["responsive-engine"],
        },
      },
    })
    expect(builtOkErrors).toEqual([])

    // Built-artifact mode with mismatched URL prefix fails
    const builtBadPrefixErrors = validateCapabilityIsolation(items, {
      rootDir: ROOT_DIR,
      allowedRegistryDepUrlPrefix: "http://127.0.0.1:4123/r",
      rules: {
        "sample-core": {
          allowedTransitiveRegistryDeps: ["responsive-engine"],
        },
      },
    })
    expect(
      builtBadPrefixErrors.some((e) =>
        e.includes("https://evil.example/r/responsive-engine.json"),
      ),
    ).toBe(true)
  })

  it("rejects two distinct source files in the same item colliding on flat destination or consumer alias while preserving checkbox/extended-checkbox and ResponsiveProvider", () => {
    const collisionErrors = validateManifestDependencySync([
      {
        name: "panel",
        type: "registry:ui",
        files: [
          {
            path: "registry/shadcn/ui/controls/panel.tsx",
            type: "registry:ui",
            target: "@ui/shadcn-extended/panel.tsx",
            content: "export const PanelA = () => null\n",
          },
          {
            path: "registry/shadcn/ui/layout/panel.tsx",
            type: "registry:ui",
            target: "@ui/shadcn-extended/panel.tsx",
            content: "export const PanelB = () => null\n",
          },
        ],
      },
    ])
    expect(collisionErrors).toEqual(
      expect.arrayContaining([
        expect.stringMatching(
          /panel.*controls\/panel\.tsx.*layout\/panel\.tsx/i,
        ),
      ]),
    )

    // Legitimate stock/extended checkbox pair + ResponsiveProvider owned by use-responsive-surface pass cleanly
    const legitimateErrors = validateManifestDependencySync(
      [
        {
          name: "extended-checkbox",
          type: "registry:ui",
          registryDependencies: ["checkbox"],
          files: [
            {
              path: "registry/shadcn/ui/controls/checkbox.tsx",
              type: "registry:ui",
              target: "@ui/shadcn-extended/checkbox.tsx",
              content:
                'import { Checkbox as StockCheckbox } from "@/components/ui/checkbox"\nexport const Checkbox = StockCheckbox\n',
            },
          ],
        },
        {
          name: "use-responsive-surface",
          type: "registry:hook",
          files: [
            {
              path: "registry/core/hooks/use-responsive-surface.ts",
              type: "registry:hook",
              content: "export function useResponsiveSurface() { return 1 }\n",
            },
            {
              path: "registry/core/providers/responsive-provider.tsx",
              type: "registry:ui",
              target: "@ui/shadcn-extended/responsive-provider.tsx",
              content: "export function ResponsiveProvider() { return null }\n",
            },
          ],
        },
        {
          name: "consumer-panel",
          type: "registry:ui",
          registryDependencies: [
            "Jbmanllr/shadcn-extended/extended-checkbox",
            "Jbmanllr/shadcn-extended/use-responsive-surface",
          ],
          files: [
            {
              path: "registry/shadcn/ui/layout/consumer-panel.tsx",
              type: "registry:ui",
              target: "@ui/shadcn-extended/consumer-panel.tsx",
              content: [
                'import { Checkbox } from "@/components/ui/shadcn-extended/checkbox"',
                'import { ResponsiveProvider } from "@/components/ui/shadcn-extended/responsive-provider"',
                "export { Checkbox, ResponsiveProvider }",
              ].join("\n"),
            },
          ],
        },
      ],
      { stockUiNames: new Set(["checkbox"]) },
    )
    expect(legitimateErrors).toEqual([])
  })

  it("enforces bidirectional -demo naming and registry:component type consistency in validateManifestItemMetadata", () => {
    const baseMeta = {
      title: "Sample",
      description: "Sample item.",
      categories: ["layout"],
      docs: "Requires a shadcn/ui Base UI project (`base-*` style).",
      meta: { base: "base", tier: 1 },
    }
    const missingSuffixErrors = validateManifestItemMetadata(
      { ...baseMeta, name: "sample-widget", type: "registry:component" },
      "registry/shadcn/examples/sample-widget.manifest.json",
    )
    expect(missingSuffixErrors).toEqual(
      expect.arrayContaining([expect.stringMatching(/-demo/i)]),
    )

    const wrongTypeForDemoErrors = validateManifestItemMetadata(
      { ...baseMeta, name: "sample-widget-demo", type: "registry:ui" },
      "registry/shadcn/ui/layout/sample-widget-demo.manifest.json",
    )
    expect(wrongTypeForDemoErrors).toEqual(
      expect.arrayContaining([expect.stringMatching(/registry:component/i)]),
    )

    expect(
      validateManifestItemMetadata(
        { ...baseMeta, name: "sample-widget-demo", type: "registry:component" },
        "registry/shadcn/examples/sample-widget-demo.manifest.json",
      ),
    ).toEqual([])
  })
})
