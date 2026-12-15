import fs from "node:fs"
import path from "node:path"
import ts from "typescript"
import { describe, expect, it, vi } from "vitest"

import { makeTempDir } from "./infra/temp-directory"

import {
  CATALOG_COMPONENTS,
  CATALOG_HOOKS,
  CATALOG_ITEMS,
  CATALOG_ITEMS_BY_NAME,
  CATALOG_STATS,
} from "../../src/.generated/catalog"
import { REGISTRY_SOURCES } from "../../src/.generated/sources"
import {
  finalizeStatic404,
  stampStatic404Html,
} from "../../src/build/finalize-static-404"
import { formatRegistryAddCommand } from "../../src/lib/cli-command"
import {
  formatPackageInstallCommand,
  formatShadcnAddCommand,
} from "../../src/shared/package-manager"
import { resolveSiteConfig } from "../../src/lib/site-config"

it.each([
  ["pnpm", "pnpm dlx"],
  ["npm", "npx"],
  ["yarn", "yarn dlx"],
  ["bun", "bunx --bun"],
] as const)(
  "formats one %s command for ordered stock and registry targets",
  (pm, runner) => {
    expect(
      formatShadcnAddCommand(["button", "@custom/menu-list", "separator"], pm),
    ).toBe(`${runner} shadcn@latest add button @custom/menu-list separator`)
  },
)

describe("site-config and CLI addressing guards", () => {
  it("defaults to development localhost URL addressing with zero-config /r suffix", () => {
    const cfg = resolveSiteConfig({})
    expect(cfg).toEqual({
      siteEnv: "development",
      siteUrl: "http://localhost:5173",
      registryOrigin: "http://localhost:5173",
      registryCliAddressing: "url",
      registryDepPrefix: "http://localhost:5173/r",
    })
  })

  it("strips trailing slashes and supports explicit namespace cutover", () => {
    const urlCfg = resolveSiteConfig({
      SITE_ENV: "production",
      SITE_URL: "https://shadcn-extended.dev///",
      REGISTRY_ORIGIN: "https://cdn.shadcn-extended.dev/",
    })
    expect(urlCfg).toEqual({
      siteEnv: "production",
      siteUrl: "https://shadcn-extended.dev",
      registryOrigin: "https://cdn.shadcn-extended.dev",
      registryCliAddressing: "url",
      registryDepPrefix: "https://cdn.shadcn-extended.dev/r",
    })

    const nsCfg = resolveSiteConfig({
      SITE_ENV: "production",
      SITE_URL: "https://shadcn-extended.dev",
      REGISTRY_CLI_ADDRESSING: "namespace",
    })
    expect(nsCfg.registryCliAddressing).toBe("namespace")
    expect(nsCfg.registryDepPrefix).toBe("@shadcn-extended")

    const customNsCfg = resolveSiteConfig({
      SITE_ENV: "production",
      SITE_URL: "https://shadcn-extended.dev",
      REGISTRY_CLI_ADDRESSING: "namespace",
      REGISTRY_DEP_PREFIX: "@custom",
    })
    expect(customNsCfg.registryCliAddressing).toBe("namespace")
    expect(customNsCfg.registryDepPrefix).toBe("@custom")
    expect(
      formatRegistryAddCommand("alert-drawer", "pnpm", {}, customNsCfg),
    ).toBe("pnpm dlx shadcn@latest add @custom/alert-drawer")
    expect(
      formatRegistryAddCommand("alert-drawer", "npm", {}, customNsCfg),
    ).toBe("npx shadcn@latest add @custom/alert-drawer")
  })

  it("exposes every SiteConfig environment key (including REGISTRY_DEP_PREFIX) in Vite client define", () => {
    const viteConfigPath = path.resolve(__dirname, "../../vite.config.ts")
    const viteConfigSource = fs.readFileSync(viteConfigPath, "utf8")
    const sourceFile = ts.createSourceFile(
      viteConfigPath,
      viteConfigSource,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TS,
    )

    const definedKeys = new Set<string>()
    const visit = (node: ts.Node) => {
      if (
        ts.isPropertyAssignment(node) &&
        ((ts.isIdentifier(node.name) && node.name.text === "define") ||
          (ts.isStringLiteral(node.name) && node.name.text === "define")) &&
        ts.isObjectLiteralExpression(node.initializer)
      ) {
        for (const prop of node.initializer.properties) {
          if (ts.isPropertyAssignment(prop)) {
            if (ts.isStringLiteral(prop.name)) {
              definedKeys.add(prop.name.text)
            } else if (ts.isIdentifier(prop.name)) {
              definedKeys.add(prop.name.text)
            }
          }
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(sourceFile)

    const requiredDefineKeys = [
      "import.meta.env.SITE_ENV",
      "import.meta.env.SITE_URL",
      "import.meta.env.REGISTRY_ORIGIN",
      "import.meta.env.REGISTRY_CLI_ADDRESSING",
      "import.meta.env.REGISTRY_DEP_PREFIX",
    ]
    for (const key of requiredDefineKeys) {
      expect(
        definedKeys.has(key),
        `apps/docs/vite.config.ts define must expose ${key} for SSR/client SiteConfig parity`,
      ).toBe(true)
    }
  })

  it("normalizes query/hash/path inputs to pure origin and rejects invalid schemes", () => {
    const cfg = resolveSiteConfig({
      SITE_ENV: "production",
      SITE_URL: "https://shadcn-extended.dev/docs?utm=1#top",
      REGISTRY_ORIGIN: "https://cdn.shadcn-extended.dev/r/?v=2#cdn",
    })
    expect(cfg).toEqual({
      siteEnv: "production",
      siteUrl: "https://shadcn-extended.dev",
      registryOrigin: "https://cdn.shadcn-extended.dev",
      registryCliAddressing: "url",
      registryDepPrefix: "https://cdn.shadcn-extended.dev/r",
    })
    expect(formatRegistryAddCommand("alert-drawer", "pnpm", {}, cfg)).toBe(
      "pnpm dlx shadcn@latest add https://cdn.shadcn-extended.dev/r/alert-drawer.json",
    )

    expect(() => resolveSiteConfig({ SITE_URL: "ftp://bad.example" })).toThrow(
      /http: or https:/,
    )
    expect(() =>
      resolveSiteConfig({ REGISTRY_ORIGIN: "ftp://bad.example" }),
    ).toThrow(/http: or https:/)
    expect(() => resolveSiteConfig({ SITE_URL: "not-a-valid-url" })).toThrow(
      /valid http\(s\) URL/i,
    )
  })

  it("fails fast on pre-directory @shadcn-extended under url mode, missing/relative prefix, or invalid addressing", () => {
    expect(() =>
      resolveSiteConfig({
        REGISTRY_CLI_ADDRESSING: "url",
        REGISTRY_DEP_PREFIX: "@shadcn-extended",
      }),
    ).toThrow(/@namespace/i)

    expect(() =>
      resolveSiteConfig({
        REGISTRY_DEP_PREFIX: "   ",
      }),
    ).toThrow(/empty/i)

    expect(() =>
      resolveSiteConfig({
        REGISTRY_DEP_PREFIX: "./public/r",
      }),
    ).toThrow(/absolute/i)

    expect(() =>
      resolveSiteConfig({
        REGISTRY_DEP_PREFIX: "../r",
      }),
    ).toThrow(/absolute/i)

    expect(() =>
      resolveSiteConfig({
        REGISTRY_CLI_ADDRESSING: "namespace",
        REGISTRY_DEP_PREFIX: "https://shadcn-extended.dev/r",
      }),
    ).toThrow(/@/)

    expect(() =>
      resolveSiteConfig({
        REGISTRY_CLI_ADDRESSING: "github",
      }),
    ).toThrow(/Invalid REGISTRY_CLI_ADDRESSING/)
  })

  it("formats CLI add and package install commands across all 4 package managers", () => {
    const urlCfg = resolveSiteConfig({
      SITE_URL: "https://docs.example.com",
    })
    expect(formatRegistryAddCommand("alert-drawer", "pnpm", {}, urlCfg)).toBe(
      "pnpm dlx shadcn@latest add https://docs.example.com/r/alert-drawer.json",
    )
    expect(formatRegistryAddCommand("alert-drawer", "npm", {}, urlCfg)).toBe(
      "npx shadcn@latest add https://docs.example.com/r/alert-drawer.json",
    )
    expect(formatRegistryAddCommand("alert-drawer", "yarn", {}, urlCfg)).toBe(
      "yarn dlx shadcn@latest add https://docs.example.com/r/alert-drawer.json",
    )
    expect(formatRegistryAddCommand("alert-drawer", "bun", {}, urlCfg)).toBe(
      "bunx --bun shadcn@latest add https://docs.example.com/r/alert-drawer.json",
    )

    const nsCfg = resolveSiteConfig({
      REGISTRY_CLI_ADDRESSING: "namespace",
    })
    expect(formatRegistryAddCommand("alert-drawer", "pnpm", {}, nsCfg)).toBe(
      "pnpm dlx shadcn@latest add @shadcn-extended/alert-drawer",
    )

    expect(formatPackageInstallCommand("@internationalized/date", "pnpm")).toBe(
      "pnpm add @internationalized/date",
    )
    expect(formatPackageInstallCommand("@internationalized/date", "npm")).toBe(
      "npm install @internationalized/date",
    )
    expect(formatPackageInstallCommand("@internationalized/date", "yarn")).toBe(
      "yarn add @internationalized/date",
    )
    expect(formatPackageInstallCommand("@internationalized/date", "bun")).toBe(
      "bun add @internationalized/date",
    )
  })
})

describe("finalize-static-404", () => {
  it("relocates 404/index.html to 404.html, stamps data-static-404, and cleans temp artifacts", () => {
    const buildDir = makeTempDir("docs-404-")
    const clientDir = path.join(buildDir, "client")
    const dir404 = path.join(clientDir, "404")
    fs.mkdirSync(dir404, { recursive: true })
    fs.writeFileSync(
      path.join(dir404, "index.html"),
      '<!doctype html><html lang="en"><body>404</body></html>',
      "utf8",
    )
    fs.writeFileSync(path.join(clientDir, "404.data"), "[]", "utf8")
    fs.writeFileSync(
      path.join(clientDir, "__spa-fallback.html"),
      "<html></html>",
      "utf8",
    )

    const result = finalizeStatic404({ buildDirectory: buildDir })
    expect(result.htmlPath).toBe(path.join(clientDir, "404.html"))
    expect(fs.existsSync(dir404)).toBe(false)
    expect(fs.existsSync(path.join(clientDir, "404.data"))).toBe(false)
    expect(fs.existsSync(path.join(clientDir, "__spa-fallback.html"))).toBe(
      false,
    )

    const outHtml = fs.readFileSync(result.htmlPath, "utf8")
    expect(outHtml).toContain('<html lang="en" data-static-404="true">')
    expect(stampStatic404Html(outHtml)).toBe(outHtml)
  })
})

describe("prepare-registry single-pass orchestrator", () => {
  it("performs O(1) parses per item, derives primaryCategory from /<name>.tsx (not files[0]), mirrors registry.json, and emits typed artifacts", async () => {
    const { prepareRegistry } =
      await import("../../scripts/prepare-registry.mjs")
    const { rewriteBuiltOutput } =
      await import("../../../../scripts/build-registry.mjs")

    const rootDir = makeTempDir("docs-prep-root-")
    const docsDir = path.join(rootDir, "apps", "docs")
    const componentDocsDir = path.join(rootDir, "docs", "components")
    fs.mkdirSync(componentDocsDir, { recursive: true })
    fs.mkdirSync(docsDir, { recursive: true })

    // Catalog metadata comes from MDX. Legacy Markdown is ignored.
    fs.writeFileSync(
      path.join(componentDocsDir, "navbar.mdx"),
      [
        "---",
        "title: Navbar",
        "description: Responsive navigation bar.",
        "component: navbar",
        "related:",
        "  - drilldown",
        "playground: /playgrounds/navbar",
        "status: stable",
        "---",
        "",
        "Body",
        "",
      ].join("\n"),
      "utf8",
    )
    fs.writeFileSync(
      path.join(componentDocsDir, "hybrid-tooltip.md"),
      "# Hybrid Tooltip\nLegacy markdown without YAML frontmatter\n",
      "utf8",
    )

    fs.writeFileSync(
      path.join(componentDocsDir, "custom-picker.mdx"),
      [
        "---",
        "title: Custom Picker",
        'component: ""',
        "related: [menu-list, false, 3, null, drilldown]",
        "playground: false",
        "status: draft",
        "---",
        "",
      ].join("\n"),
      "utf8",
    )

    const syntheticRegistry = {
      $schema: "https://ui.shadcn.com/schema/registry.json",
      name: "shadcn-extended",
      homepage: "https://docs.example.test",
      items: [
        {
          name: "use-responsive-surface",
          type: "registry:hook",
          title: "useResponsiveSurface",
          description: "Hook",
          categories: ["responsive", "foundation"],
          dependencies: [],
          registryDependencies: [
            "Jbmanllr/shadcn-extended/input-capability-context",
          ],
          files: [
            {
              path: "registry/core/lib/runtime/responsive-config-context.ts",
              type: "registry:lib",
              content: "export const ResponsiveConfigContext = null\n",
            },
            {
              path: "registry/core/hooks/use-responsive-surface.ts",
              type: "registry:hook",
              content: "export function useResponsiveSurface() {}\n",
            },
          ],
          meta: { base: "base", tier: 1 },
        },
        {
          name: "use-input-capability",
          type: "registry:hook",
          title: "useInputCapability",
          description: "Input capability hook",
          categories: ["responsive", "foundation"],
          dependencies: [],
          registryDependencies: [
            "Jbmanllr/shadcn-extended/input-capability-context",
          ],
          files: [
            {
              path: "registry/core/hooks/use-input-capability.ts",
              type: "registry:hook",
              content: "export function useInputCapability() {}\n",
            },
          ],
          meta: { base: "base", tier: 1 },
        },
        {
          name: "input-capability-context",
          type: "registry:lib",
          title: "Input Capability Context",
          description: "Leaf context",
          categories: ["responsive", "foundation"],
          dependencies: [],
          registryDependencies: [],
          files: [
            {
              path: "registry/core/lib/runtime/input-capability-context.ts",
              type: "registry:lib",
              target: "@lib/input-capability-context.ts",
              content: "export const InputCapabilityContext = null\n",
            },
          ],
          css: {
            '[data-slot="dialog-overlay"]': {
              display: "none",
            },
          },
          meta: { base: "base", tier: 1 },
        },
        // files[0] is a lib module; /navbar.tsx is later in files[]
        {
          name: "navbar",
          type: "registry:ui",
          title: "Navbar",
          description: "Adaptive 4-edge navbar",
          categories: ["responsive", "navigation"],
          dependencies: ["@base-ui/react"],
          registryDependencies: [
            "button",
            "Jbmanllr/shadcn-extended/use-responsive-surface",
          ],
          files: [
            {
              path: "registry/core/lib/navigation/bar-axis-engine.ts",
              type: "registry:lib",
              target: "@lib/bar-axis-engine.ts",
              content: "export const axis = 1\n",
            },
            {
              path: "registry/shadcn/ui/navigation/navbar/navbar.tsx",
              type: "registry:ui",
              target: "@ui/shadcn-extended/navbar.tsx",
              content: "export function Navbar() { return null }\n",
            },
          ],
          meta: { base: "base", tier: 3 },
        },
        {
          name: "hybrid-tooltip",
          type: "registry:ui",
          title: "Hybrid Tooltip",
          description: "Input-capability tooltip",
          categories: ["overlays"],
          dependencies: ["@base-ui/react"],
          registryDependencies: [
            "tooltip",
            "popover",
            "Jbmanllr/shadcn-extended/use-input-capability",
          ],
          files: [
            {
              path: "registry/shadcn/ui/overlays/hybrid-tooltip.tsx",
              type: "registry:ui",
              target: "@ui/shadcn-extended/hybrid-tooltip.tsx",
              content: "export function HybridTooltip() { return null }\n",
            },
          ],
          meta: { base: "base", tier: 1 },
        },
        {
          name: "custom-picker",
          type: "registry:ui",
          title: "Custom Picker",
          description: "Picker with both breakpoint and input capability",
          categories: ["picker"],
          dependencies: ["@base-ui/react"],
          registryDependencies: [
            "popover",
            "Jbmanllr/shadcn-extended/use-responsive-surface",
            "Jbmanllr/shadcn-extended/use-input-capability",
          ],
          files: [
            {
              path: "registry/shadcn/ui/pickers/custom/custom-picker-core.tsx",
              type: "registry:ui",
              target: "@ui/shadcn-extended/custom-picker-core.tsx",
              content: "export const core = 1\n",
            },
            {
              path: "registry/shadcn/ui/pickers/custom/custom-picker.tsx",
              type: "registry:ui",
              target: "@ui/shadcn-extended/custom-picker.tsx",
              content: "export function CustomPicker() { return null }\n",
            },
          ],
          meta: { base: "base", tier: 2 },
        },
        {
          name: "navbar-demo",
          type: "registry:component",
          title: "Navbar Demo",
          description: "Demo",
          categories: ["demo"],
          dependencies: [],
          registryDependencies: ["Jbmanllr/shadcn-extended/navbar"],
          files: [
            {
              path: "registry/shadcn/examples/navigation/navbar-demo.tsx",
              type: "registry:component",
              content: "export function NavbarDemo() { return null }\n",
            },
          ],
          meta: { base: "base", tier: 3 },
        },
        {
          name: "hybrid-tooltip-demo",
          type: "registry:component",
          title: "Hybrid Tooltip Demo",
          description: "Demo",
          categories: ["demo"],
          dependencies: [],
          registryDependencies: ["Jbmanllr/shadcn-extended/hybrid-tooltip"],
          files: [
            {
              path: "registry/shadcn/examples/overlays/hybrid-tooltip-demo.tsx",
              type: "registry:component",
              content: "export const HybridTooltipDemo = () => null\n",
            },
          ],
          meta: { base: "base", tier: 1 },
        },
        {
          name: "custom-picker-demo",
          type: "registry:component",
          title: "Custom Picker Demo",
          description: "Demo",
          categories: ["demo"],
          dependencies: [],
          registryDependencies: ["Jbmanllr/shadcn-extended/custom-picker"],
          files: [
            {
              path: "registry/shadcn/examples/pickers/custom-picker-demo.tsx",
              type: "registry:component",
              content: "export function CustomPickerDemo() { return null }\n",
            },
          ],
          meta: { base: "base", tier: 2 },
        },
      ],
    }

    const assembleRegistry = vi.fn(() => syntheticRegistry)
    const runBuild = vi.fn(({ outputDir, serialized }) => {
      fs.mkdirSync(outputDir, { recursive: true })
      const parsed = JSON.parse(serialized)
      fs.writeFileSync(
        path.join(outputDir, "registry.json"),
        `${JSON.stringify(parsed, null, 2)}\n`,
        "utf8",
      )
      for (const item of parsed.items) {
        fs.writeFileSync(
          path.join(outputDir, `${item.name}.json`),
          `${JSON.stringify(
            {
              $schema: "https://ui.shadcn.com/schema/registry-item.json",
              ...item,
            },
            null,
            2,
          )}\n`,
          "utf8",
        )
      }
      return 0
    })

    const parseSpy = vi.spyOn(JSON, "parse")
    const rewriteOutput = vi.fn((outputDir, prefix) =>
      rewriteBuiltOutput(outputDir, prefix),
    )

    const result = prepareRegistry({
      rootDir,
      docsDir,
      componentDocsDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://docs.example.test",
      },
      previewTiers: {
        topAligned: ["navbar"],
        smallHeight: ["hybrid-tooltip"],
        largeHeight: ["navbar"],
      },
      assembleRegistry,
      runBuild,
      rewriteOutput,
    })

    expect(assembleRegistry).toHaveBeenCalledTimes(1)
    expect(runBuild).toHaveBeenCalledTimes(1)
    expect(rewriteOutput).toHaveBeenCalledTimes(1)

    // 1 JSON.parse in mock runBuild + (9 items + 1 registry.json) inside rewriteBuiltOutput
    // + 0 extra item JSON parses by prepareRegistry itself.
    expect(parseSpy).toHaveBeenCalledTimes(
      1 + syntheticRegistry.items.length + 1,
    )
    parseSpy.mockRestore()

    const publicDir = path.join(docsDir, "public")
    const rIndexRaw = fs.readFileSync(
      path.join(publicDir, "r", "registry.json"),
      "utf8",
    )
    const rootIndexRaw = fs.readFileSync(
      path.join(publicDir, "registry.json"),
      "utf8",
    )
    expect(rootIndexRaw).toBe(rIndexRaw)
    expect(rIndexRaw).not.toContain("Jbmanllr/systheme/")
    expect(rIndexRaw).not.toContain("Jbmanllr/shadcn-extended/")

    const navbarEntry = result.catalogComponents.find(
      (c) => c.name === "navbar",
    )
    expect(navbarEntry).toMatchObject({
      name: "navbar",
      primaryCategory: "navigation",
      entryFilePath: "registry/shadcn/ui/navigation/navbar/navbar.tsx",
      adaptation: "breakpoint",
      usesInputCapability: false,
      demoName: "navbar-demo",
      demoExportName: "NavbarDemo",
      related: ["drilldown"],
      playground: "/playgrounds/navbar",
      status: "stable",
    })

    const tooltipEntry = result.catalogComponents.find(
      (c) => c.name === "hybrid-tooltip",
    )
    expect(tooltipEntry).toMatchObject({
      primaryCategory: "overlays",
      adaptation: "hybrid",
      usesInputCapability: true,
      demoExportName: "HybridTooltipDemo",
      related: [],
    })

    const customPickerEntry = result.catalogComponents.find(
      (c) => c.name === "custom-picker",
    )
    expect(customPickerEntry).toMatchObject({
      primaryCategory: "pickers",
      entryFilePath: "registry/shadcn/ui/pickers/custom/custom-picker.tsx",
      adaptation: "breakpoint",
      usesInputCapability: true,
      demoExportName: "CustomPickerDemo",
      related: ["menu-list", "drilldown"],
    })
    expect(customPickerEntry).not.toHaveProperty("status")
    expect(customPickerEntry).not.toHaveProperty("playground")

    const generatedDir = path.join(docsDir, "src", ".generated")
    expect(fs.existsSync(path.join(generatedDir, "catalog.ts"))).toBe(true)
    expect(fs.existsSync(path.join(generatedDir, "demos.ts"))).toBe(true)
    expect(fs.existsSync(path.join(generatedDir, "sources.ts"))).toBe(true)
    const generatedCatalogTs = fs.readFileSync(
      path.join(generatedDir, "catalog.ts"),
      "utf8",
    )
    expect(generatedCatalogTs).not.toContain("React.lazy")
    expect(generatedCatalogTs).toContain("export const CATALOG_ITEMS_BY_NAME")

    const hookEntry = result.catalogHooks.find(
      (h) => h.name === "use-responsive-surface",
    )
    expect(hookEntry?.entryFilePath).toBe(
      "registry/core/hooks/use-responsive-surface.ts",
    )

    const hookItemSummary = result.catalogItems.find(
      (i) => i.name === "use-responsive-surface",
    )
    expect(hookItemSummary?.internalDependencies).toEqual([
      "input-capability-context",
    ])
    expect(hookItemSummary?.hostDependencies).toEqual([])
    expect(hookItemSummary?.npmDependencies).toEqual([])

    const demoItemSummary = result.catalogItems.find(
      (i) => i.name === "navbar-demo",
    )
    expect(demoItemSummary?.internalDependencies).toEqual([
      "input-capability-context",
      "use-responsive-surface",
      "navbar",
    ])
    expect(demoItemSummary?.hostDependencies).toEqual(["button"])
    expect(demoItemSummary?.npmDependencies).toEqual(["@base-ui/react"])

    const cssItemSummary = result.catalogItems.find(
      (i) => i.name === "input-capability-context",
    )
    expect(cssItemSummary?.css).toEqual({
      '[data-slot="dialog-overlay"]': { display: "none" },
    })
    const generatedSourcesTs = fs.readFileSync(
      path.join(generatedDir, "sources.ts"),
      "utf8",
    )
    expect(generatedSourcesTs).toContain('[data-slot=\\"dialog-overlay\\"]')
  })

  it("keeps the Checkbox extension installable alongside its stock primitive", () => {
    const checkbox = CATALOG_COMPONENTS.find(
      (item) => item.name === "extended-checkbox",
    )
    expect(checkbox).toMatchObject({
      primaryCategory: "controls",
      entryFilePath: "registry/shadcn/ui/controls/checkbox.tsx",
      importPath: "@/components/ui/shadcn-extended/checkbox",
      demoName: "extended-checkbox-demo",
      hostDependencies: ["checkbox"],
    })
    expect(REGISTRY_SOURCES["extended-checkbox"]?.files).toContainEqual(
      expect.objectContaining({ target: "@ui/shadcn-extended/checkbox.tsx" }),
    )
    expect(
      CATALOG_ITEMS_BY_NAME["faceted-filter"]?.internalDependencies,
    ).toContain("extended-checkbox")
  })

  it("confirms live prepared catalog invariants (2 Breakpoint-adaptive, 28 extended across 6 categories, 13 hooks, 2 styles, 97 total items, transitive item deps & manifest CSS)", () => {
    expect(CATALOG_STATS.publicComponents).toBe(28)
    expect(CATALOG_STATS.hooks).toBe(13)
    expect(CATALOG_STATS.styles).toBe(2)
    expect(CATALOG_STATS.totalItems).toBe(97)
    expect(CATALOG_STATS.categories).toEqual({
      overlays: 3,
      menus: 1,
      navigation: 7,
      layout: 7,
      pickers: 9,
      controls: 1,
    })
    expect(CATALOG_COMPONENTS).toHaveLength(28)
    expect(CATALOG_HOOKS).toHaveLength(13)
    expect(CATALOG_ITEMS).toHaveLength(97)
    expect(
      CATALOG_COMPONENTS.filter((c) => c.adaptation === "breakpoint"),
    ).toHaveLength(2)
    expect(
      CATALOG_COMPONENTS.filter((c) => c.name.startsWith("adaptive-")),
    ).toHaveLength(0)
    expect(CATALOG_COMPONENTS.some((c) => c.name === "action-bar")).toBe(true)
    expect(CATALOG_COMPONENTS.some((c) => c.name === "command-panel")).toBe(
      true,
    )
    expect(CATALOG_COMPONENTS.some((c) => c.name.startsWith("systheme-"))).toBe(
      false,
    )
    expect(
      CATALOG_COMPONENTS.some((c) => c.name.startsWith("responsive-")),
    ).toBe(false)

    // Brick 1 core providers classify under the 5th extended primaryCategory ("layout")
    const adaptiveEntry = CATALOG_COMPONENTS.find((c) => c.name === "adaptive")
    expect(adaptiveEntry?.primaryCategory).toBe("layout")
    expect(adaptiveEntry?.entryFilePath).toBe(
      "registry/core/providers/adaptive.tsx",
    )
    expect(adaptiveEntry?.adaptation).toBe("breakpoint")
    expect(adaptiveEntry?.usesInputCapability).toBe(false)

    const byInputEntry = CATALOG_COMPONENTS.find((c) => c.name === "by-input")
    expect(byInputEntry?.primaryCategory).toBe("layout")
    expect(byInputEntry?.entryFilePath).toBe(
      "registry/core/providers/by-input.tsx",
    )
    expect(byInputEntry?.adaptation).toBe("hybrid")
    expect(byInputEntry?.usesInputCapability).toBe(true)

    // F35: Every hook points to its registry/core/hooks/(navigation/)?<name>.ts entrypoint, never a helper lib.
    for (const hook of CATALOG_HOOKS) {
      expect(hook.entryFilePath).toMatch(
        new RegExp(`^registry/core/hooks/(?:navigation/)?${hook.name}\\.ts$`),
      )
    }

    // F8: Non-component items (standalone hooks, demos) expose transitive dependencies and manifest CSS.
    const surfaceHookItem = CATALOG_ITEMS_BY_NAME["use-responsive-surface"]
    expect(surfaceHookItem?.internalDependencies.length).toBeGreaterThanOrEqual(
      4,
    )
    expect(surfaceHookItem?.internalDependencies).toContain("responsive-engine")

    const actionBarDemoItem = CATALOG_ITEMS_BY_NAME["action-bar-demo"]
    expect(actionBarDemoItem?.internalDependencies).toContain("action-bar")
    expect(actionBarDemoItem?.internalDependencies).toContain("adaptive")
    expect(actionBarDemoItem?.internalDependencies).toContain("menu-list")
    expect(actionBarDemoItem?.internalDependencies).toContain(
      "use-adaptive-overlay",
    )
    expect(actionBarDemoItem?.hostDependencies).toContain("button")
    expect(actionBarDemoItem?.hostDependencies).toContain("drawer")
    expect(actionBarDemoItem?.hostDependencies).toContain("dropdown-menu")

    const adaptiveOverlayCssItem = CATALOG_ITEMS_BY_NAME["adaptive-overlay-css"]
    expect(adaptiveOverlayCssItem?.type).toBe("registry:style")
    expect(adaptiveOverlayCssItem?.css).toBeDefined()
    expect(
      Object.keys(adaptiveOverlayCssItem?.css ?? {}).length,
    ).toBeGreaterThan(0)
    expect(REGISTRY_SOURCES["adaptive-overlay-css"]?.files).toEqual([])
    expect(REGISTRY_SOURCES["adaptive-overlay-css"]?.css).toEqual(
      adaptiveOverlayCssItem?.css,
    )

    const keyboardShellItem = CATALOG_ITEMS_BY_NAME["drawer-keyboard-shell"]
    expect(keyboardShellItem?.internalDependencies).toContain(
      "adaptive-overlay-css",
    )
    expect(keyboardShellItem?.css).toBeDefined()
    expect(Object.keys(keyboardShellItem?.css ?? {}).length).toBeGreaterThan(0)
    expect(REGISTRY_SOURCES["drawer-keyboard-shell"]?.css).toEqual(
      keyboardShellItem?.css,
    )
    expect(REGISTRY_SOURCES["navbar"]?.css).toBeDefined()
    expect(REGISTRY_SOURCES["use-responsive-surface"]?.css).toBeUndefined()
  })

  it("rewrites registry dependencies with a custom REGISTRY_DEP_PREFIX namespace in prepareRegistry", async () => {
    const { prepareRegistry } =
      await import("../../scripts/prepare-registry.mjs")
    const { rewriteBuiltOutput } =
      await import("../../../../scripts/build-registry.mjs")

    const rootDir = makeTempDir("docs-custom-ns-root-")
    const docsDir = path.join(rootDir, "apps", "docs")
    const componentDocsDir = path.join(rootDir, "docs", "components")
    fs.mkdirSync(componentDocsDir, { recursive: true })
    fs.mkdirSync(docsDir, { recursive: true })

    const result = prepareRegistry({
      rootDir,
      docsDir,
      componentDocsDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://shadcn-extended.dev",
        REGISTRY_CLI_ADDRESSING: "namespace",
        REGISTRY_DEP_PREFIX: "@custom",
      },
      previewTiers: { topAligned: [], smallHeight: [], largeHeight: [] },
      assembleRegistry: () => ({
        $schema: "https://ui.shadcn.com/schema/registry.json",
        name: "shadcn-extended",
        homepage: "https://shadcn-extended.dev",
        items: [
          {
            name: "runtime-primitives",
            type: "registry:lib",
            title: "Runtime Primitives",
            description: "Runtime helpers",
            categories: ["foundation"],
            dependencies: [],
            registryDependencies: [],
            files: [
              {
                path: "registry/core/lib/runtime-primitives.ts",
                type: "registry:lib",
                content: "export const ok = true\n",
              },
            ],
            meta: { base: "base", tier: 1 },
          },
          {
            name: "use-custom-hook",
            type: "registry:hook",
            title: "useCustomHook",
            description: "Custom hook",
            categories: ["foundation"],
            dependencies: [],
            registryDependencies: [
              "Jbmanllr/shadcn-extended/runtime-primitives",
            ],
            files: [
              {
                path: "registry/core/hooks/use-custom-hook.ts",
                type: "registry:hook",
                content: "export function useCustomHook() {}\n",
              },
            ],
            meta: { base: "base", tier: 1 },
          },
        ],
      }),
      runBuild: ({ outputDir, serialized }) => {
        fs.mkdirSync(outputDir, { recursive: true })
        const parsed = JSON.parse(serialized)
        fs.writeFileSync(
          path.join(outputDir, "registry.json"),
          `${JSON.stringify(parsed, null, 2)}\n`,
          "utf8",
        )
        for (const item of parsed.items) {
          fs.writeFileSync(
            path.join(outputDir, `${item.name}.json`),
            `${JSON.stringify(
              {
                $schema: "https://ui.shadcn.com/schema/registry-item.json",
                ...item,
              },
              null,
              2,
            )}\n`,
            "utf8",
          )
        }
        return 0
      },
      rewriteOutput: (outputDir, prefix) =>
        rewriteBuiltOutput(outputDir, prefix),
    })

    expect(result.config.registryCliAddressing).toBe("namespace")
    expect(result.config.registryDepPrefix).toBe("@custom")
    const hookJson = JSON.parse(
      fs.readFileSync(
        path.join(docsDir, "public", "r", "use-custom-hook.json"),
        "utf8",
      ),
    ) as { readonly registryDependencies?: readonly string[] }
    expect(hookJson.registryDependencies).toEqual([
      "@custom/runtime-primitives",
    ])
  })

  it("rejects malformed http(s) URLs, query/fragment strings, and invalid @ namespaces in REGISTRY_DEP_PREFIX", async () => {
    const { prepareRegistry } =
      await import("../../scripts/prepare-registry.mjs")
    const rootDir = makeTempDir("docs-bad-prefix-root-")
    const docsDir = path.join(rootDir, "apps", "docs")
    const componentDocsDir = path.join(rootDir, "docs", "components")
    fs.mkdirSync(componentDocsDir, { recursive: true })
    fs.mkdirSync(docsDir, { recursive: true })

    const invalidCases: Array<{
      readonly label: string
      readonly env: Record<string, string>
    }> = [
      {
        label: "malformed host with space",
        env: { REGISTRY_DEP_PREFIX: "https://bad host/r" },
      },
      {
        label: "query string in URL prefix",
        env: { REGISTRY_DEP_PREFIX: "https://example.com/r?build=one" },
      },
      {
        label: "empty trailing query marker",
        env: { REGISTRY_DEP_PREFIX: "https://example.com/r?" },
      },
      {
        label: "hash fragment in URL prefix",
        env: { REGISTRY_DEP_PREFIX: "https://example.com/r#frag" },
      },
      {
        label: "bare @ namespace",
        env: {
          REGISTRY_CLI_ADDRESSING: "namespace",
          REGISTRY_DEP_PREFIX: "@",
        },
      },
      {
        label: "hyphen-leading @ namespace",
        env: {
          REGISTRY_CLI_ADDRESSING: "namespace",
          REGISTRY_DEP_PREFIX: "@-invalid",
        },
      },
      {
        label: "slash-bearing @ namespace",
        env: {
          REGISTRY_CLI_ADDRESSING: "namespace",
          REGISTRY_DEP_PREFIX: "@team/sub",
        },
      },
      {
        label: "whitespace-bearing @ namespace",
        env: {
          REGISTRY_CLI_ADDRESSING: "namespace",
          REGISTRY_DEP_PREFIX: "@team bad",
        },
      },
    ]

    for (const testCase of invalidCases) {
      expect(
        () =>
          prepareRegistry({
            rootDir,
            docsDir,
            componentDocsDir,
            env: testCase.env,
            previewTiers: { topAligned: [], smallHeight: [], largeHeight: [] },
            assembleRegistry: () => ({
              $schema: "https://ui.shadcn.com/schema/registry.json",
              name: "shadcn-extended",
              homepage: "http://localhost:5173",
              items: [],
            }),
            runBuild: ({ outputDir }) => {
              fs.mkdirSync(outputDir, { recursive: true })
              fs.writeFileSync(
                path.join(outputDir, "registry.json"),
                '{"items":[]}\n',
                "utf8",
              )
              return 0
            },
            rewriteOutput: () => new Map(),
          }),
        `expected prepareRegistry to reject ${testCase.label}`,
      ).toThrow(/REGISTRY_DEP_PREFIX/i)
    }
  })

  it("throws if a GitHub prefix leaks inside hosted item file contents or serialized /r/<item>.json", async () => {
    const { prepareRegistry } =
      await import("../../scripts/prepare-registry.mjs")
    const rootDir = makeTempDir("docs-content-leak-root-")
    const docsDir = path.join(rootDir, "apps", "docs")
    const componentDocsDir = path.join(rootDir, "docs", "components")
    fs.mkdirSync(componentDocsDir, { recursive: true })
    fs.mkdirSync(docsDir, { recursive: true })

    for (const leakedPrefix of [
      "Jbmanllr/systheme/",
      "Jbmanllr/shadcn-extended/",
    ]) {
      const leakedItems = new Map([
        [
          "runtime-primitives",
          {
            name: "runtime-primitives",
            type: "registry:lib",
            title: "Runtime Primitives",
            description: "Clean description",
            categories: ["foundation"],
            registryDependencies: [],
            files: [
              {
                path: "registry/core/lib/runtime-primitives.ts",
                type: "registry:lib",
                content: `// Install via ${leakedPrefix}runtime-primitives\nexport const x = 1\n`,
              },
            ],
            meta: { base: "base", tier: 1 },
          },
        ],
      ])

      expect(() =>
        prepareRegistry({
          rootDir,
          docsDir,
          componentDocsDir,
          env: { SITE_URL: "https://docs.example.test" },
          previewTiers: { topAligned: [], smallHeight: [], largeHeight: [] },
          assembleRegistry: () => ({
            $schema: "https://ui.shadcn.com/schema/registry.json",
            name: "shadcn-extended",
            homepage: "https://docs.example.test",
            items: [],
          }),
          runBuild: ({ outputDir }) => {
            fs.mkdirSync(outputDir, { recursive: true })
            fs.writeFileSync(
              path.join(outputDir, "registry.json"),
              '{"items":[]}\n',
              "utf8",
            )
            return 0
          },
          rewriteOutput: () => leakedItems,
        }),
      ).toThrow(new RegExp(leakedPrefix.replace(/\//g, "\\/")))
    }
  })

  it("throws when a registry:hook item is missing or has ambiguous /<name>.ts entry files", async () => {
    const { prepareRegistry } =
      await import("../../scripts/prepare-registry.mjs")
    const rootDir = makeTempDir("docs-hook-entry-root-")
    const docsDir = path.join(rootDir, "apps", "docs")
    const componentDocsDir = path.join(rootDir, "docs", "components")
    fs.mkdirSync(componentDocsDir, { recursive: true })
    fs.mkdirSync(docsDir, { recursive: true })

    const runWithHookFiles = (
      files: ReadonlyArray<{
        readonly path: string
        readonly type: string
        readonly content: string
      }>,
    ) =>
      prepareRegistry({
        rootDir,
        docsDir,
        componentDocsDir,
        env: { SITE_URL: "https://docs.example.test" },
        previewTiers: { topAligned: [], smallHeight: [], largeHeight: [] },
        assembleRegistry: () => ({
          $schema: "https://ui.shadcn.com/schema/registry.json",
          name: "shadcn-extended",
          homepage: "https://docs.example.test",
          items: [],
        }),
        runBuild: ({ outputDir }) => {
          fs.mkdirSync(outputDir, { recursive: true })
          fs.writeFileSync(
            path.join(outputDir, "registry.json"),
            '{"items":[]}\n',
            "utf8",
          )
          return 0
        },
        rewriteOutput: () =>
          new Map([
            [
              "use-sample",
              {
                name: "use-sample",
                type: "registry:hook",
                title: "useSample",
                description: "Hook",
                categories: ["foundation"],
                registryDependencies: [],
                files,
                meta: { base: "base", tier: 1 },
              },
            ],
          ]),
      })

    expect(() =>
      runWithHookFiles([
        {
          path: "registry/core/lib/sample-helper.ts",
          type: "registry:lib",
          content: "export const helper = 1\n",
        },
      ]),
    ).toThrow(/use-sample.*\/use-sample\.ts/i)

    expect(() =>
      runWithHookFiles([
        {
          path: "registry/core/hooks/use-sample.ts",
          type: "registry:hook",
          content: "export function useSample() {}\n",
        },
        {
          path: "registry/core/hooks/alt/use-sample.ts",
          type: "registry:hook",
          content: "export function useSample() {}\n",
        },
      ]),
    ).toThrow(/ambiguous.*use-sample/i)
  })

  it("classifies default-exported demos as 'default' instead of misreporting their local function name", async () => {
    const { extractDemoExportName } =
      await import("../../scripts/prepare-registry.mjs")

    expect(
      extractDemoExportName(
        "export default function SampleDemo() { return null }\n",
        "sample-demo.tsx",
      ),
    ).toBe("default")

    expect(
      extractDemoExportName(
        "export default function () { return null }\n",
        "anon-demo.tsx",
      ),
    ).toBe("default")

    expect(
      extractDemoExportName(
        "const SampleDemo = () => null\nexport default SampleDemo\n",
        "assign-demo.tsx",
      ),
    ).toBe("default")

    expect(
      extractDemoExportName(
        "export function SampleDemo() { return null }\nexport default SampleDemo\n",
        "both-demo.tsx",
      ),
    ).toBe("SampleDemo")

    expect(() =>
      extractDemoExportName(
        "function InternalHelper() { return null }\n",
        "no-export-demo.tsx",
      ),
    ).toThrow(/Could not extract exported demo symbol/)
  })

  it("throws if any Jbmanllr/shadcn-extended/ or legacy Jbmanllr/systheme/ leak survives rewriting", async () => {
    const { prepareRegistry } =
      await import("../../scripts/prepare-registry.mjs")
    const rootDir = makeTempDir("docs-leak-root-")
    const docsDir = path.join(rootDir, "apps", "docs")
    const componentDocsDir = path.join(rootDir, "docs", "components")
    fs.mkdirSync(componentDocsDir, { recursive: true })
    fs.mkdirSync(docsDir, { recursive: true })

    for (const leakedPrefix of [
      "Jbmanllr/systheme/",
      "Jbmanllr/shadcn-extended/",
    ]) {
      const leakedItems = new Map([
        [
          "navbar",
          {
            name: "navbar",
            type: "registry:ui",
            title: "Navbar",
            description: "Navbar",
            categories: ["navigation"],
            registryDependencies: [`${leakedPrefix}responsive-engine`],
            files: [
              {
                path: "registry/shadcn/ui/navigation/navbar/navbar.tsx",
                type: "registry:ui",
                content: "export function Navbar() { return null }\n",
              },
            ],
            meta: { base: "base", tier: 3 },
          },
        ],
      ])

      expect(() =>
        prepareRegistry({
          rootDir,
          docsDir,
          componentDocsDir,
          env: { SITE_URL: "https://docs.example.test" },
          assembleRegistry: () => ({
            $schema: "https://ui.shadcn.com/schema/registry.json",
            name: "shadcn-extended",
            homepage: "https://docs.example.test",
            items: [],
          }),
          runBuild: ({ outputDir }) => {
            fs.mkdirSync(outputDir, { recursive: true })
            fs.writeFileSync(
              path.join(outputDir, "registry.json"),
              '{"items":[]}\n',
              "utf8",
            )
            return 0
          },
          rewriteOutput: () => leakedItems,
        }),
      ).toThrow(new RegExp(leakedPrefix.replace(/\//g, "\\/")))
    }
  })

  it("normalizes SITE_URL query/hash/path to origin and rejects invalid origin schemes in prepareRegistry", async () => {
    const { prepareRegistry } =
      await import("../../scripts/prepare-registry.mjs")
    const rootDir = makeTempDir("docs-origin-root-")
    const docsDir = path.join(rootDir, "apps", "docs")
    const componentDocsDir = path.join(rootDir, "docs", "components")
    fs.mkdirSync(componentDocsDir, { recursive: true })
    fs.mkdirSync(docsDir, { recursive: true })

    expect(() =>
      prepareRegistry({
        rootDir,
        docsDir,
        componentDocsDir,
        env: { SITE_URL: "ftp://bad.example" },
      }),
    ).toThrow(/http: or https:/)

    const capturedHomepages: string[] = []
    const capturedPrefixes: string[] = []
    const result = prepareRegistry({
      rootDir,
      docsDir,
      componentDocsDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://shadcn-extended.dev/docs?utm=1#top",
      },
      previewTiers: {
        topAligned: [],
        smallHeight: [],
        largeHeight: [],
      },
      assembleRegistry: (options) => {
        const homepage = options?.homepage ?? ""
        capturedHomepages.push(homepage)
        return {
          $schema: "https://ui.shadcn.com/schema/registry.json",
          name: "shadcn-extended",
          homepage,
          items: [],
        }
      },
      runBuild: ({ outputDir }) => {
        fs.mkdirSync(outputDir, { recursive: true })
        fs.writeFileSync(
          path.join(outputDir, "registry.json"),
          '{"items":[]}\n',
          "utf8",
        )
        return 0
      },
      rewriteOutput: (_outputDir, prefix) => {
        capturedPrefixes.push(prefix)
        return new Map()
      },
    })

    expect(result.config.siteUrl).toBe("https://shadcn-extended.dev")
    expect(result.config.registryDepPrefix).toBe(
      "https://shadcn-extended.dev/r",
    )
    expect(capturedHomepages).toEqual(["https://shadcn-extended.dev"])
    expect(capturedPrefixes).toEqual(["https://shadcn-extended.dev/r"])
  })

  it("throws before emitting generated files if any preview-tier entry references a stale or unmapped component slug", async () => {
    const { prepareRegistry } =
      await import("../../scripts/prepare-registry.mjs")
    const rootDir = makeTempDir("docs-preview-tiers-root-")
    const docsDir = path.join(rootDir, "apps", "docs")
    const componentDocsDir = path.join(rootDir, "docs", "components")
    const generatedDir = path.join(docsDir, "src", ".generated")
    fs.mkdirSync(componentDocsDir, { recursive: true })
    fs.mkdirSync(docsDir, { recursive: true })

    const baseOptions = {
      rootDir,
      docsDir,
      componentDocsDir,
      generatedDir,
      env: { SITE_URL: "https://docs.example.test" },
      assembleRegistry: () => ({
        $schema: "https://ui.shadcn.com/schema/registry.json",
        name: "shadcn-extended",
        homepage: "https://docs.example.test",
        items: [],
      }),
      runBuild: ({ outputDir }: { readonly outputDir: string }) => {
        fs.mkdirSync(outputDir, { recursive: true })
        fs.writeFileSync(
          path.join(outputDir, "registry.json"),
          '{"items":[]}\n',
          "utf8",
        )
        return 0
      },
      rewriteOutput: () => new Map(),
    }

    // Default preview-tier sets reject when expected public components are absent.
    expect(() => prepareRegistry(baseOptions)).toThrow(
      /Stale or unmapped preview-tier.*TOP_ALIGNED_COMPONENTS/i,
    )
    expect(fs.existsSync(path.join(generatedDir, "catalog.ts"))).toBe(false)

    // Explicit stale slugs in each preview-tier set fail loudly with set + slug context.
    expect(() =>
      prepareRegistry({
        ...baseOptions,
        previewTiers: {
          topAligned: ["stale-top-slug"],
          smallHeight: [],
          largeHeight: [],
        },
      }),
    ).toThrow(/TOP_ALIGNED_COMPONENTS.*stale-top-slug/)

    expect(() =>
      prepareRegistry({
        ...baseOptions,
        previewTiers: {
          topAligned: [],
          smallHeight: ["stale-small-slug"],
          largeHeight: [],
        },
      }),
    ).toThrow(/SMALL_HEIGHT_COMPONENTS.*stale-small-slug/)

    expect(() =>
      prepareRegistry({
        ...baseOptions,
        previewTiers: {
          topAligned: [],
          smallHeight: [],
          largeHeight: ["stale-large-slug"],
        },
      }),
    ).toThrow(/LARGE_HEIGHT_COMPONENTS.*stale-large-slug/)
    expect(fs.existsSync(path.join(generatedDir, "catalog.ts"))).toBe(false)
  })
})
