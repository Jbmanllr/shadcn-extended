import fs from "node:fs"
import path from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"

import { withTempDir } from "../../../setup/registry-test-helpers"
import { runRegistryBuild } from "../../../../scripts/build-registry.mjs"
import {
  analyzeWorkspaceGraph,
  buildInstallationGraph,
} from "../../../../scripts/dependency-graph.mjs"
import { validateCapabilityIsolation } from "../../../../scripts/lib/capability-isolation.mjs"
import { WEBKIT_TEST_INCLUDES } from "../../../../scripts/lib/webkit-test-includes.mjs"
import {
  classifyRegistryDependency,
  INTERNAL_GITHUB_PREFIX,
  normalizeRegistryDependencyName,
  resolvePublishedRegistryDependencyName,
  sameRegistryDependencyName,
} from "../../../../scripts/lib/registry-addressing.mjs"
import {
  buildRegistryCatalog,
  DEFAULT_REGISTRY_TIER,
  extractImportSpecifiers,
  isShadcnRegistrySchema,
  loadBuiltRegistryDirectory,
  loadBuiltRegistryItemsMap,
  resolveTransitiveRegistryGraph,
  ROOT_DIR,
  toRegistryItemsMap,
} from "../../../../scripts/lib/registry-scan.mjs"
import { renderLlmsCatalogAppendix } from "../../../../scripts/lib/llms-catalog.mjs"
import type { IsolatedCapabilityFixtureSpec } from "../../../../scripts/lib/verify-cli-fixtures.mjs"
import {
  collectTargetRegistryItems,
  verifyIsolatedInstallOutcome,
} from "../../../../scripts/verify-cli-install.mjs"

afterEach(() => {
  vi.restoreAllMocks()
})

describe("registry-addressing browser-safe classification & slug parsing", () => {
  it("keeps scripts/lib/registry-addressing.mjs free of Node built-in imports", () => {
    const source = fs.readFileSync(
      path.join(ROOT_DIR, "scripts/lib/registry-addressing.mjs"),
      "utf8",
    )
    const specifiers = extractImportSpecifiers(
      source,
      "scripts/lib/registry-addressing.mjs",
    )
    expect(specifiers).toEqual([])
  })

  it("classifies github, url, namespace, path, bare, and invalid registryDependency strings canonically", () => {
    expect(
      classifyRegistryDependency(`${INTERNAL_GITHUB_PREFIX}navbar`),
    ).toEqual({
      kind: "github",
      raw: `${INTERNAL_GITHUB_PREFIX}navbar`,
      rawName: "navbar",
      name: "navbar",
    })
    expect(
      classifyRegistryDependency(`${INTERNAL_GITHUB_PREFIX}grid.json`),
    ).toEqual({
      kind: "github",
      raw: `${INTERNAL_GITHUB_PREFIX}grid.json`,
      rawName: "grid.json",
      name: "grid",
    })

    const validUrl = classifyRegistryDependency(
      "https://example.test/r/grid.json?q=1",
    )
    expect(validUrl).toMatchObject({
      kind: "url",
      raw: "https://example.test/r/grid.json?q=1",
      name: "grid",
      validUrl: true,
    })

    expect(classifyRegistryDependency("https://[invalid/r/grid.json")).toEqual({
      kind: "url",
      raw: "https://[invalid/r/grid.json",
      name: "https://[invalid/r/grid",
      url: null,
      validUrl: false,
    })

    expect(classifyRegistryDependency("@shadcn-extended/menu-list")).toEqual({
      kind: "namespace",
      raw: "@shadcn-extended/menu-list",
      scope: "@shadcn-extended",
      rest: "menu-list",
      name: "menu-list",
    })

    expect(classifyRegistryDependency("/r/navbar.json")).toEqual({
      kind: "path",
      raw: "/r/navbar.json",
      name: "navbar",
    })

    expect(classifyRegistryDependency("drawer")).toEqual({
      kind: "bare",
      raw: "drawer",
      name: "drawer",
    })

    expect(classifyRegistryDependency("   ")).toEqual({
      kind: "invalid",
      raw: "   ",
      name: "",
    })
    expect(classifyRegistryDependency(null)).toEqual({
      kind: "invalid",
      raw: null,
      name: "",
    })

    expect(
      normalizeRegistryDependencyName("https://example.test/r/grid.json/"),
    ).toBe("grid")
  })

  it("resolves same-registry and published-site slugs without treating external URLs as host primitives", () => {
    const customPrefixConfig = {
      registryOrigin: "https://docs.example.test",
      registryDepPrefix: "https://cdn.example.test/registry",
    }
    expect(
      sameRegistryDependencyName(
        "https://cdn.example.test/registry/drawer-keyboard-shell.json",
        customPrefixConfig,
      ),
    ).toBe("drawer-keyboard-shell")
    expect(
      sameRegistryDependencyName(
        "https://docs.example.test/r/adaptive-overlay-css.json",
        customPrefixConfig,
      ),
    ).toBe("adaptive-overlay-css")
    expect(
      sameRegistryDependencyName(
        "https://cdn.example.test/registry/nested/item.json",
        customPrefixConfig,
      ),
    ).toBeNull()

    const nsConfig = {
      registryOrigin: "https://docs.example.test",
      registryDepPrefix: "@team",
    }
    expect(sameRegistryDependencyName("@team/navbar", nsConfig)).toBe("navbar")
    expect(() =>
      sameRegistryDependencyName("@team/nested/navbar", nsConfig),
    ).toThrow(/Invalid registry dependency/)

    expect(
      resolvePublishedRegistryDependencyName(
        "https://cdn.example.test/registry/drawer-keyboard-shell.json",
        customPrefixConfig,
      ),
    ).toBe("drawer-keyboard-shell")
    expect(
      resolvePublishedRegistryDependencyName(
        "https://other.example.test/r/alert-drawer.json",
        customPrefixConfig,
      ),
    ).toBe("alert-drawer")
    expect(
      resolvePublishedRegistryDependencyName(
        "@other/menu-list",
        customPrefixConfig,
      ),
    ).toBe("menu-list")
    expect(
      resolvePublishedRegistryDependencyName(
        "Jbmanllr/shadcn-extended/navbar",
        customPrefixConfig,
      ),
    ).toBe("navbar")
    expect(
      resolvePublishedRegistryDependencyName(
        "https://third-party.example/custom/widget.json",
        customPrefixConfig,
      ),
    ).toBeNull()
  })

  it("normalizes Map, array, and registry object inputs via toRegistryItemsMap", () => {
    const existing = new Map([["alpha", { name: "alpha" }]])
    expect(toRegistryItemsMap(existing)).toBe(existing)

    const fromArray = toRegistryItemsMap([
      { name: "alpha" },
      { name: "" },
      { name: 123 },
      { name: "beta" },
    ])
    expect([...fromArray.keys()]).toEqual(["alpha", "beta"])

    const fromObj = toRegistryItemsMap({
      items: [{ name: "gamma" }, { name: "delta" }],
    })
    expect([...fromObj.keys()]).toEqual(["gamma", "delta"])

    expect(toRegistryItemsMap(undefined).size).toBe(0)
  })
})

describe("unified resolveTransitiveRegistryGraph", () => {
  it("resolves post-order internal dependencies, sorted host/npm deps, multi-root closures, and excludeNames pruning", () => {
    const items = [
      {
        name: "leaf",
        type: "registry:lib",
        dependencies: ["zeta-pkg"],
        registryDependencies: [],
      },
      {
        name: "surface",
        type: "registry:hook",
        dependencies: ["alpha-pkg"],
        registryDependencies: [`${INTERNAL_GITHUB_PREFIX}leaf`],
      },
      {
        name: "input",
        type: "registry:hook",
        dependencies: [],
        registryDependencies: [`${INTERNAL_GITHUB_PREFIX}leaf`],
      },
      {
        name: "widget",
        type: "registry:ui",
        dependencies: ["beta-pkg"],
        devDependencies: ["dev-only-pkg"],
        registryDependencies: [
          "popover",
          "button",
          `${INTERNAL_GITHUB_PREFIX}surface`,
        ],
      },
      {
        name: "combo",
        type: "registry:ui",
        dependencies: [],
        registryDependencies: [
          "drawer",
          `${INTERNAL_GITHUB_PREFIX}surface`,
          `${INTERNAL_GITHUB_PREFIX}input`,
        ],
      },
    ]

    const widgetGraph = resolveTransitiveRegistryGraph("widget", items, {
      includeSourceSpecifiers: false,
    })
    expect(widgetGraph.found).toBe(true)
    expect(widgetGraph.internalDependencies).toEqual(["leaf", "surface"])
    expect(widgetGraph.orderedInternal).toEqual(["leaf", "surface", "widget"])
    expect(widgetGraph.hostDependencies).toEqual(["button", "popover"])
    expect(widgetGraph.npmDependencies).toEqual([
      "alpha-pkg",
      "beta-pkg",
      "zeta-pkg",
    ])
    expect([...widgetGraph.visitedInternal].sort()).toEqual([
      "leaf",
      "surface",
      "widget",
    ])
    expect([...widgetGraph.directDependencies].sort()).toEqual([
      "beta-pkg",
      "dev-only-pkg",
    ])
    expect([...widgetGraph.transitiveDependencies].sort()).toEqual([
      "alpha-pkg",
      "beta-pkg",
      "dev-only-pkg",
      "zeta-pkg",
    ])

    const prunedWidget = resolveTransitiveRegistryGraph("widget", items, {
      excludeNames: new Set(["surface"]),
      includeSourceSpecifiers: false,
    })
    expect(prunedWidget.internalDependencies).toEqual([])
    expect(prunedWidget.hostDependencies).toEqual(["button", "popover"])

    const prunedCombo = resolveTransitiveRegistryGraph("combo", items, {
      excludeNames: new Set(["surface"]),
      includeSourceSpecifiers: false,
    })
    expect(prunedCombo.internalDependencies).toEqual(["leaf", "input"])

    const multiRoot = resolveTransitiveRegistryGraph(
      ["widget", "combo"],
      { items },
      { includeSourceSpecifiers: false },
    )
    expect(multiRoot.found).toBe(true)
    expect(multiRoot.internalDependencies).toEqual(["leaf", "surface", "input"])
    expect(multiRoot.orderedInternal).toEqual([
      "leaf",
      "surface",
      "widget",
      "input",
      "combo",
    ])
    expect(multiRoot.hostDependencies).toEqual(["button", "drawer", "popover"])

    const missing = resolveTransitiveRegistryGraph("nonexistent", items)
    expect(missing.found).toBe(false)
    expect(missing.internalDependencies).toEqual([])
    expect(missing.orderedInternal).toEqual([])
    expect(missing.hostDependencies).toEqual([])
    expect(missing.npmDependencies).toEqual([])
  })

  it("applies publishedSite slug resolution, URL allowlists, cycle safety, and optional source-specifier inspection", () => {
    const publishedSite = {
      registryOrigin: "https://docs.example.test",
      registryDepPrefix: "https://cdn.example.test/registry",
    }
    const items = new Map([
      [
        "a",
        {
          name: "a",
          dependencies: [],
          registryDependencies: [
            "https://cdn.example.test/registry/b.json",
            "https://third-party.example/custom/other.json",
            "dialog",
          ],
          files: [{ content: 'import "inline-a"\n' }],
        },
      ],
      [
        "b",
        {
          name: "b",
          dependencies: ["pkg-b"],
          registryDependencies: ["https://other.example/r/a.json", "button"],
          files: [{ content: 'import "inline-b"\n' }],
        },
      ],
    ])

    const published = resolveTransitiveRegistryGraph("a", items, {
      publishedSite,
      includeSourceSpecifiers: false,
    })
    expect(published.internalDependencies).toEqual(["b"])
    expect(published.hostDependencies).toEqual(["button", "dialog"])
    expect(published.npmDependencies).toEqual(["pkg-b"])
    expect([...published.directDependencies]).toEqual([])
    expect([...published.transitiveDependencies]).toEqual(["pkg-b"])

    const specifierCache = new Map()
    const inspected = resolveTransitiveRegistryGraph("a", items, {
      allowedRegistryDepUrlPrefix: "https://cdn.example.test/registry",
      specifierCache,
    })
    expect([...inspected.directDependencies]).toEqual(["inline-a"])
    expect([...inspected.transitiveDependencies].sort()).toEqual([
      "inline-a",
      "inline-b",
      "pkg-b",
    ])
    expect(inspected.disallowedUrlRegistryDeps).toEqual([
      { owner: "a", dep: "https://third-party.example/custom/other.json" },
      { owner: "b", dep: "https://other.example/r/a.json" },
    ])
    expect(specifierCache.size).toBe(2)
  })
})

describe("built-artifact directory loading and single-scan CLI verification", () => {
  it("loads built JSON artifacts once and shares the map across leak validation, capability isolation, and manual CSS parity with zero repeat disk reads", () => {
    withTempDir("shadcn-extended-built-single-scan-", (builtDir) => {
      fs.writeFileSync(
        path.join(builtDir, "registry.json"),
        JSON.stringify({
          $schema: "https://ui.shadcn.com/schema/registry.json",
          name: "shadcn-extended",
          items: [
            {
              name: "patterns",
              registryDependencies: [],
            },
            {
              name: "grid",
              registryDependencies: [
                "http://127.0.0.1:4321/r/patterns.json",
                "http://127.0.0.1:4321/r/corner-marks.json",
              ],
            },
          ],
        }),
        "utf8",
      )
      fs.writeFileSync(
        path.join(builtDir, "patterns.json"),
        JSON.stringify({
          $schema: "https://ui.shadcn.com/schema/registry-item.json",
          name: "patterns",
          type: "registry:style",
          dependencies: [],
          registryDependencies: [],
          files: [],
          css: {
            ".pattern-dots": {
              display: "block",
            },
          },
        }),
        "utf8",
      )
      fs.writeFileSync(
        path.join(builtDir, "corner-marks.json"),
        JSON.stringify({
          $schema: "https://ui.shadcn.com/schema/registry-item.json",
          name: "corner-marks",
          type: "registry:ui",
          dependencies: [],
          registryDependencies: [],
          files: [],
          css: {
            ".corner-mark": {
              position: "absolute",
            },
          },
        }),
        "utf8",
      )
      fs.writeFileSync(
        path.join(builtDir, "grid.json"),
        JSON.stringify({
          $schema: "https://ui.shadcn.com/schema/registry-item.json",
          name: "grid",
          type: "registry:ui",
          dependencies: [],
          registryDependencies: [
            "http://127.0.0.1:4321/r/patterns.json",
            "http://127.0.0.1:4321/r/corner-marks.json",
          ],
          files: [],
          css: {
            ".grid-frame": {
              display: "grid",
            },
          },
        }),
        "utf8",
      )
      fs.writeFileSync(
        path.join(builtDir, "notes.json"),
        JSON.stringify({ custom: true }),
        "utf8",
      )

      expect(
        isShadcnRegistrySchema({
          $schema: "https://ui.shadcn.com/schema/registry-item.json",
        }),
      ).toBe(true)
      expect(isShadcnRegistrySchema({ custom: true })).toBe(false)

      const readdirSpy = vi.spyOn(fs, "readdirSync")
      const readFileSpy = vi.spyOn(fs, "readFileSync")

      const built = loadBuiltRegistryDirectory(builtDir)
      expect(readdirSpy).toHaveBeenCalledTimes(1)
      expect(readFileSpy).toHaveBeenCalledTimes(5)
      expect([...built.itemsByName.keys()].sort()).toEqual([
        "corner-marks",
        "grid",
        "patterns",
      ])
      expect(built.registryIndex).toMatchObject({ name: "shadcn-extended" })

      readdirSpy.mockClear()
      readFileSpy.mockClear()

      expect(
        validateCapabilityIsolation(built.itemsByName, {
          strictRuleKeys: false,
          allowedRegistryDepUrlPrefix: "http://127.0.0.1:4321/r",
        }),
      ).toEqual([])
      expect(built.itemsByName.size).toBe(3)

      const consumerCss = [
        ".pattern-dots { display: block; }",
        ".corner-mark { position: absolute; }",
        ".grid-frame { display: grid; }",
      ].join("\n")
      const fixtureDir = path.join(builtDir, "fixture")
      fs.mkdirSync(path.join(fixtureDir, "src"), { recursive: true })
      const cssPath = path.join(fixtureDir, "src", "index.css")
      fs.writeFileSync(cssPath, consumerCss, "utf8")
      const gridParityFixture: IsolatedCapabilityFixtureSpec = {
        name: "grid-parity",
        installSteps: [["grid"]],
        pairedBasenames: new Set<string>(),
        requiredBasenames: [],
        forbiddenBasenames: [],
        initialCss: "",
        expectManualCssParity: true,
        requiredCssRules: [
          { selector: ".pattern-dots", declarations: { display: "block" } },
          { selector: ".corner-mark", declarations: { position: "absolute" } },
          { selector: ".grid-frame", declarations: { display: "grid" } },
        ],
        forbiddenCssSelectors: [],
      }
      const componentsJson = { aliases: { ui: "@/components/ui" } }

      readdirSpy.mockClear()
      readFileSpy.mockClear()
      verifyIsolatedInstallOutcome({
        fixture: gridParityFixture,
        fixtureDir,
        componentsJson,
        builtItemsByName: built.itemsByName,
      })
      // Zero repeat disk reads of builtDir artifacts; only fixtureDir's src/index.css is read
      expect(
        readFileSpy.mock.calls.every(([target]) => String(target) === cssPath),
      ).toBe(true)

      // Staging leak detection in runRegistryBuild rejects unrewritten GitHub deps before publishing
      const stagingPublishDir = path.join(builtDir, "published")
      expect(() =>
        runRegistryBuild({
          serialized: JSON.stringify({
            name: "shadcn-extended",
            items: [],
          }),
          outputDir: stagingPublishDir,
          noSync: true,
          depPrefix: "http://127.0.0.1:4321/r",
          runCommand: (_cmd, args) => {
            const outDir = args[args.indexOf("--output") + 1]
            fs.mkdirSync(outDir, { recursive: true })
            fs.writeFileSync(
              path.join(outDir, "registry.json"),
              JSON.stringify({
                items: [
                  {
                    name: "grid",
                    registryDependencies: [`${INTERNAL_GITHUB_PREFIX}patterns`],
                  },
                ],
              }),
              "utf8",
            )
            return { status: 0 }
          },
        }),
      ).toThrow(/Unrewritten GitHub registryDependency/)
      expect(fs.existsSync(stagingPublishDir)).toBe(false)

      // Manual CSS parity reports unexpected @theme blocks and cssVars through verifyIsolatedInstallOutcome
      fs.writeFileSync(
        cssPath,
        `@theme { --color-x: red; }\n${consumerCss}`,
        "utf8",
      )
      expect(() =>
        verifyIsolatedInstallOutcome({
          fixture: { ...gridParityFixture, requiredCssRules: [] },
          fixtureDir,
          componentsJson,
          builtItemsByName: new Map([
            ...built.itemsByName.entries(),
            [
              "patterns",
              {
                ...built.itemsByName.get("patterns"),
                cssVars: { theme: { "--foo": "1" } },
              },
            ],
          ]),
        }),
      ).toThrow(/@theme[\s\S]*cssVars/)
      fs.rmSync(fixtureDir, { recursive: true, force: true })

      // loadBuiltRegistryDirectory respects ignoreInvalidJson + requireSchema
      fs.writeFileSync(path.join(builtDir, "broken.json"), "{not-json", "utf8")
      const schemaOnly = loadBuiltRegistryDirectory(builtDir, {
        ignoreInvalidJson: true,
        requireSchema: true,
      })
      expect([...schemaOnly.itemsByName.keys()].sort()).toEqual([
        "corner-marks",
        "grid",
        "patterns",
      ])
      expect(schemaOnly.files.map((f) => f.fileName).sort()).toEqual([
        "corner-marks.json",
        "grid.json",
        "patterns.json",
        "registry.json",
      ])

      fs.rmSync(path.join(builtDir, "broken.json"))
      expect([...loadBuiltRegistryItemsMap(builtDir).keys()].sort()).toEqual([
        "corner-marks",
        "grid",
        "patterns",
      ])
    })
  })
})

describe("buildInstallationGraph strict internal dependency addressing", () => {
  it("rejects trailing or leading whitespace on INTERNAL_GITHUB_PREFIX registryDependencies while accepting exact matches", () => {
    const items = [
      {
        name: "b",
        type: "registry:lib",
        dependencies: [],
        registryDependencies: [],
      },
      {
        name: "exact-ok",
        type: "registry:ui",
        dependencies: [],
        registryDependencies: [`${INTERNAL_GITHUB_PREFIX}b`],
      },
      {
        name: "trailing-space",
        type: "registry:ui",
        dependencies: [],
        registryDependencies: [`${INTERNAL_GITHUB_PREFIX}b   `],
      },
      {
        name: "leading-space",
        type: "registry:ui",
        dependencies: [],
        registryDependencies: [`  ${INTERNAL_GITHUB_PREFIX}b`],
      },
    ]

    const result = buildInstallationGraph(items, new Set<string>())
    expect([...(result.edges.get("exact-ok")?.internal ?? [])]).toEqual(["b"])
    expect([...(result.edges.get("trailing-space")?.internal ?? [])]).toEqual(
      [],
    )
    expect([...(result.edges.get("leading-space")?.internal ?? [])]).toEqual([])
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining(
          `Manifest "trailing-space" declares unknown host registryDependency "${INTERNAL_GITHUB_PREFIX}b   "`,
        ),
        expect.stringContaining(
          `Manifest "leading-space" declares unknown host registryDependency "  ${INTERNAL_GITHUB_PREFIX}b"`,
        ),
      ]),
    )
  })
})

describe("unified buildRegistryCatalog classification, tier validation, and ownership", () => {
  it("classifies all 6 item kinds, unifies default tier, rejects invalid tiers and -demo mismatches, and detects same-item collisions", () => {
    const valid = buildRegistryCatalog([
      {
        name: "alert-drawer",
        type: "registry:ui",
        files: [
          {
            path: "registry/shadcn/ui/overlays/alert-drawer.tsx",
            type: "registry:ui",
            target: "@ui/shadcn-extended/alert-drawer.tsx",
          },
        ],
      },
      {
        name: "overflow-list",
        type: "registry:ui",
        meta: { tier: 2 },
        files: [
          {
            path: "registry/shadcn/ui/navigation/overflow-list.tsx",
            type: "registry:ui",
            target: "@ui/shadcn-extended/overflow-list.tsx",
          },
        ],
      },
      {
        name: "use-staged-value",
        type: "registry:hook",
        meta: { tier: 1 },
        files: [
          {
            path: "registry/core/hooks/use-staged-value.ts",
            type: "registry:hook",
          },
        ],
      },
      {
        name: "patterns",
        type: "registry:style",
        meta: { tier: 1 },
      },
      {
        name: "dom-utils",
        type: "registry:lib",
        meta: { tier: 1 },
        files: [
          {
            path: "registry/core/lib/runtime/dom-utils.ts",
            type: "registry:lib",
            target: "@lib/dom-utils.ts",
          },
        ],
      },
      {
        name: "alert-drawer-demo",
        type: "registry:component",
        meta: { tier: 1 },
        files: [
          {
            path: "registry/shadcn/examples/overlays/alert-drawer-demo.tsx",
            type: "registry:component",
          },
        ],
      },
    ])

    expect(valid.validationErrors).toEqual([])
    expect(valid.ownershipErrors).toEqual([])
    expect(valid.byKind["public-ui"].map((e) => e.name)).toEqual([
      "alert-drawer",
    ])
    expect(valid.byKind["internal-ui"].map((e) => e.name)).toEqual([
      "overflow-list",
    ])
    expect(valid.byKind.hook.map((e) => e.name)).toEqual(["use-staged-value"])
    expect(valid.byKind.style.map((e) => e.name)).toEqual(["patterns"])
    expect(valid.byKind.lib.map((e) => e.name)).toEqual(["dom-utils"])
    expect(valid.byKind.demo.map((e) => e.name)).toEqual(["alert-drawer-demo"])
    // Omitted tier resolves to unified DEFAULT_REGISTRY_TIER (1) while raw tier stays null
    expect(valid.entriesByName.get("alert-drawer")?.tier).toBeNull()
    expect(valid.entriesByName.get("alert-drawer")?.effectiveTier).toBe(
      DEFAULT_REGISTRY_TIER,
    )
    expect(valid.entriesByName.get("alert-drawer")?.entryFilePath).toBe(
      "registry/shadcn/ui/overlays/alert-drawer.tsx",
    )
    expect(valid.entriesByName.get("alert-drawer")?.importPath).toBe(
      "@/components/ui/shadcn-extended/alert-drawer",
    )

    // Invalid tier and -demo naming mismatches are rejected consistently across catalog consumers
    const invalidCatalog = buildRegistryCatalog([
      { name: "bad-tier", type: "registry:lib", meta: { tier: 9 } },
      { name: "missing-suffix", type: "registry:component", meta: { tier: 1 } },
      { name: "wrong-demo", type: "registry:ui", meta: { tier: 1 } },
    ])
    expect(invalidCatalog.validationErrors).toHaveLength(3)
    expect(() =>
      renderLlmsCatalogAppendix({
        registry: {
          items: [
            { name: "bad-tier", type: "registry:lib", meta: { tier: 9 } },
          ],
        },
      }),
    ).toThrow(/meta\.tier/i)
    expect(() =>
      collectTargetRegistryItems({
        items: [{ name: "missing-suffix", type: "registry:component" }],
      }),
    ).toThrow(/-demo/i)

    // Same-item collisions on both consumer alias and explicit destination are rejected
    const colliding = buildRegistryCatalog([
      {
        name: "panel",
        type: "registry:ui",
        meta: { tier: 1 },
        files: [
          {
            path: "registry/shadcn/ui/controls/panel.tsx",
            type: "registry:ui",
            target: "@ui/shadcn-extended/panel.tsx",
          },
          {
            path: "registry/shadcn/ui/layout/panel.tsx",
            type: "registry:ui",
            target: "@ui/shadcn-extended/panel.tsx",
          },
          {
            path: "registry/core/lib/a.ts",
            type: "registry:lib",
            target: "@lib/shared.ts",
          },
          {
            path: "registry/core/lib/b.ts",
            type: "registry:lib",
            target: "@lib/shared.ts",
          },
        ],
      },
    ])
    expect(colliding.ownershipErrors).toHaveLength(2)
    expect(colliding.ownershipErrors[0]).toContain("controls/panel.tsx")
    expect(colliding.ownershipErrors[0]).toContain("layout/panel.tsx")
    expect(colliding.ownershipErrors[1]).toContain("@lib/shared.ts")
  })

  it("keeps ci.yml webkit_parity filters aligned with every transitive local dependency of WEBKIT_TEST_INCLUDES", () => {
    const ciYml = fs.readFileSync(
      path.join(ROOT_DIR, ".github/workflows/ci.yml"),
      "utf8",
    )
    expect(ciYml).not.toContain("docs/(components|guides|packages)/")

    const webkitRegexes: RegExp[] = []
    const lines = ciYml.split("\n")
    for (let i = 0; i < lines.length; i += 1) {
      const match = /if \[\[ "\$file" =~ (\S+) \]\]; then/.exec(lines[i] ?? "")
      if (!match) continue
      let setsWebkitParity = false
      for (let j = i + 1; j < lines.length; j += 1) {
        const bodyLine = (lines[j] ?? "").trim()
        if (bodyLine === "fi") break
        if (bodyLine === 'webkit_parity="true"') {
          setsWebkitParity = true
          break
        }
      }
      if (setsWebkitParity) {
        webkitRegexes.push(new RegExp(match[1]))
      }
    }
    expect(webkitRegexes.length).toBeGreaterThanOrEqual(2)

    const matchesWebkitParity = (relPath: string) =>
      webkitRegexes.some((re) => re.test(relPath))

    // Stock UI and FacetedFilter sources are exercised by WEBKIT_TEST_INCLUDES; non-WebKit stock hooks and Chromium-only facet tests remain excluded
    expect(matchesWebkitParity("src/components/ui/dialog.tsx")).toBe(true)
    expect(
      matchesWebkitParity(
        "registry/shadcn/ui/pickers/facets/faceted-filter.tsx",
      ),
    ).toBe(true)
    expect(matchesWebkitParity("src/hooks/use-highlighted-code.ts")).toBe(false)
    expect(
      matchesWebkitParity(
        "tests/components/pickers/facets/faceted-filter.test.tsx",
      ),
    ).toBe(false)

    const {
      report: { imports },
    } = analyzeWorkspaceGraph({ rootDir: ROOT_DIR })
    const roots = [
      ...new Set(
        WEBKIT_TEST_INCLUDES.flatMap((glob) =>
          fs
            .globSync(glob, { cwd: ROOT_DIR })
            .map((entry) => entry.replaceAll("\\", "/"))
            .filter((entry) => Object.hasOwn(imports, entry)),
        ),
      ),
    ].sort()
    expect(roots.length).toBeGreaterThan(0)

    const reachable = new Set<string>(roots)
    const queue = [...roots]
    while (queue.length > 0) {
      const current = queue.shift()!
      for (const dep of imports[current] ?? []) {
        if (Object.hasOwn(imports, dep) && !reachable.has(dep)) {
          reachable.add(dep)
          queue.push(dep)
        }
      }
    }

    // Also include direct local dependencies of vitest.config.ts and root tsconfig.json
    for (const dep of imports["vitest.config.ts"] ?? []) {
      if (Object.hasOwn(imports, dep)) {
        reachable.add(dep)
      }
    }
    reachable.add("tsconfig.json")

    const uncovered = [...reachable]
      .filter((relPath) => !matchesWebkitParity(relPath))
      .sort()
    expect(
      uncovered,
      `Uncovered WEBKIT_TEST_INCLUDES dependencies missing from .github/workflows/ci.yml webkit_parity: ${uncovered.join(", ")}`,
    ).toEqual([])
  }, 15_000)
})
