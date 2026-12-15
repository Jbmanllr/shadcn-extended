import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"
import ts from "typescript"
import { describe, expect, it } from "vitest"

import * as ActionBarPublicExports from "@/components/ui/shadcn-extended/action-bar"
import * as AdaptivePublicExports from "@/components/ui/shadcn-extended/adaptive"
import * as DateTimePickerPublicExports from "@/components/ui/shadcn-extended/date-time-picker"
import * as DrawerKeyboardShellPublicExports from "@/components/ui/shadcn-extended/drawer-keyboard-shell"
import * as MenuListPublicExports from "@/components/ui/shadcn-extended/menu-list"
import * as NavListPublicExports from "@/components/ui/shadcn-extended/nav-list"
import * as NavbarPublicExports from "@/components/ui/shadcn-extended/navbar"
import * as TimePickerPublicExports from "@/components/ui/shadcn-extended/time-picker"
import * as TimeRangePickerPublicExports from "@/components/ui/shadcn-extended/time-range-picker"
import * as UseAdaptiveOverlayPublicExports from "@/hooks/use-adaptive-overlay"
import * as DateTimeHelpersPublicExports from "@internationalized/date"

import { withTempDir } from "../../../setup/registry-test-helpers"
import { assembleRegistryObject } from "../../../../scripts/build-registry.mjs"
import {
  loadBuiltRegistryItemsMap,
  validateCapabilityIsolation,
} from "../../../../scripts/lib/capability-isolation.mjs"
import { serializeManifestCssTree } from "../../../../scripts/lib/css-syntax.mjs"
import {
  ROOT_DIR,
  extractImportSpecifiers,
} from "../../../../scripts/lib/registry-scan.mjs"
import {
  buildActionBarSmokeSource,
  buildAdaptiveDialogSheetCssSmokeSource,
  buildDateTimePickerSmokeSource,
  buildDrawerKeyboardShellSmokeSource,
  buildMenuListSmokeSource,
  buildNavbarNavListSmokeSource,
  buildNavbarSmokeSource,
  buildNavListSmokeSource,
  buildTimePickerSmokeSource,
  buildTimeRangePickerSmokeSource,
} from "../../../../scripts/lib/verify-cli-smoke-sources.mjs"
import {
  buildIsolatedCapabilityFixtures,
  validateInstalledConsumerCss,
} from "../../../../scripts/lib/verify-cli-fixtures.mjs"
import {
  collectAllowedHostExtendedBasenames,
  collectPrecustomizedHostPrimitives,
  collectTargetRegistryItems,
  createFixtureConfig,
  findForbiddenInstalledPackages,
  findUnrewrittenAliasImports,
  indexInstalledFilesByBasename,
  parseVerifyCliArgs,
  runCommandOrThrow,
  scaffoldPrecustomizedHostPrimitives,
  startLoopbackRegistryServer,
  verifyBuiltCapabilityIsolation,
} from "../../../../scripts/verify-cli-install.mjs"

describe("verify-cli-install helpers", () => {
  it("classifies, sorts, and filters target registry items while excluding internal shared modules", () => {
    const syntheticRegistry = {
      items: [
        { name: "alert-drawer", type: "registry:ui", meta: { tier: 1 } },
        { name: "action-bar", type: "registry:ui", meta: { tier: 1 } },
        { name: "picker-shell", type: "registry:ui", meta: { tier: 2 } },
        { name: "selection-commit", type: "registry:ui", meta: { tier: 2 } },
        { name: "navbar", type: "registry:ui", meta: { tier: 3 } },
        { name: "use-scroll-state", type: "registry:hook", meta: { tier: 3 } },
        {
          name: "use-virtual-keyboard",
          type: "registry:hook",
          meta: { tier: 3 },
        },
        {
          name: "use-responsive-surface",
          type: "registry:hook",
          meta: { tier: 1 },
        },
        {
          name: "navbar-demo",
          type: "registry:component",
          meta: { tier: 3 },
        },
        {
          name: "alert-drawer-demo",
          type: "registry:component",
          meta: { tier: 1 },
        },
        {
          name: "adaptive-overlay-css",
          type: "registry:style",
          meta: { tier: 1 },
        },
      ],
    }

    const allTargets = collectTargetRegistryItems(syntheticRegistry)
    expect(allTargets.overlays).toEqual([
      "action-bar",
      "alert-drawer",
      "navbar",
    ])
    expect(allTargets.hooks).toEqual([
      "use-responsive-surface",
      "use-scroll-state",
      "use-virtual-keyboard",
    ])
    expect(allTargets.demos).toEqual(["alert-drawer-demo", "navbar-demo"])
    expect(allTargets.styles).toEqual(["adaptive-overlay-css"])
    expect(allTargets.allTargetNames).toEqual([
      ...allTargets.overlays,
      ...allTargets.hooks,
      ...allTargets.demos,
      ...allTargets.styles,
    ])

    const tier3Targets = collectTargetRegistryItems(syntheticRegistry, {
      tier: 3,
    })
    expect(tier3Targets.overlays).toEqual(["navbar"])
    expect(tier3Targets.hooks).toEqual([
      "use-scroll-state",
      "use-virtual-keyboard",
    ])
    expect(tier3Targets.demos).toEqual(["navbar-demo"])
    expect(tier3Targets.styles).toEqual([])

    expect(parseVerifyCliArgs([])).toEqual({
      mode: "t2",
      tier: undefined,
      fixtures: [],
    })
    expect(parseVerifyCliArgs(["--multi-style", "--tier", "3"])).toEqual({
      mode: "multi-style",
      tier: 3,
      fixtures: [],
    })
    expect(parseVerifyCliArgs(["--tier=3"])).toEqual({
      mode: "t2",
      tier: 3,
      fixtures: [],
    })
    expect(
      parseVerifyCliArgs([
        "--fixture",
        "adaptive-dialog-sheet-css-standard",
        "--fixture=drawer-keyboard-shell-standard",
      ]),
    ).toEqual({
      mode: "t2",
      tier: undefined,
      fixtures: [
        "adaptive-dialog-sheet-css-standard",
        "drawer-keyboard-shell-standard",
      ],
    })

    // Strict argument validation (astra:F39)
    expect(() => parseVerifyCliArgs(["--tier=2x"])).toThrow(/tier/i)
    expect(() => parseVerifyCliArgs(["--tier"])).toThrow(/tier/i)
    expect(() => parseVerifyCliArgs(["--tier", ""])).toThrow(/tier/i)
    expect(() => parseVerifyCliArgs(["--tier", "--multi-style"])).toThrow(
      /tier/i,
    )
    expect(() => parseVerifyCliArgs(["--fixture"])).toThrow(/fixture/i)
    expect(() => parseVerifyCliArgs(["--fixture", ""])).toThrow(/fixture/i)
    expect(() => parseVerifyCliArgs(["--fixture="])).toThrow(/fixture/i)
    expect(() => parseVerifyCliArgs(["--fixture", "--tier"])).toThrow(
      /fixture/i,
    )
    expect(() => parseVerifyCliArgs(["--multistyle"])).toThrow(/unknown/i)
  })

  it("derives pre-customized host primitives dynamically from selected targets (including demos) and excludes higher-tier primitives like calendar on --tier 1", () => {
    const registry = assembleRegistryObject()
    const itemNames = new Set(registry.items.map((item) => String(item.name)))
    const expectedAllHosts = new Set<string>(["command"])

    for (const item of registry.items) {
      if (!Array.isArray(item.registryDependencies)) {
        continue
      }
      for (const dep of item.registryDependencies) {
        if (
          typeof dep === "string" &&
          !dep.includes("/") &&
          !dep.startsWith("@") &&
          !itemNames.has(dep)
        ) {
          expectedAllHosts.add(dep)
        }
      }
    }

    const allPrimitives = collectPrecustomizedHostPrimitives(registry)
    expect(allPrimitives).toEqual(
      Array.from(expectedAllHosts).sort((a, b) => a.localeCompare(b, "en")),
    )
    expect(allPrimitives).toContain("input-group")
    expect(allPrimitives).not.toContain("calendar")
    expect(allPrimitives).not.toContain("tabs")
    expect(allPrimitives).toContain("card")

    const tier1Targets = collectTargetRegistryItems(registry, { tier: 1 })
    const tier1Primitives = collectPrecustomizedHostPrimitives(
      registry,
      tier1Targets,
    )
    expect(tier1Primitives).not.toContain("calendar")
    expect(tier1Primitives).toContain("sheet")
    expect(tier1Primitives).toContain("drawer")
    expect(tier1Primitives).toContain("button")
    expect(tier1Primitives).toContain("command")
  })

  it("loads built flat JSON artifacts with loopback URLs, skips top-level registry.json, rejects duplicates, enforces strictRuleKeys, and throws on capability-isolation violations", () => {
    withTempDir("shadcn-extended-built-isolation-", (tmpDir) => {
      fs.writeFileSync(
        path.join(tmpDir, "registry.json"),
        JSON.stringify({
          $schema: "https://ui.shadcn.com/schema/registry.json",
          name: "shadcn-extended",
          items: [{ name: "by-input" }],
        }),
        "utf8",
      )
      fs.writeFileSync(
        path.join(tmpDir, "unrelated.json"),
        JSON.stringify({ name: "unrelated", hello: "world" }),
        "utf8",
      )
      fs.writeFileSync(
        path.join(tmpDir, "by-input.json"),
        JSON.stringify({
          $schema: "https://ui.shadcn.com/schema/registry-item.json",
          name: "by-input",
          type: "registry:ui",
          dependencies: [],
          registryDependencies: [
            "http://127.0.0.1:4321/r/use-input-capability.json",
          ],
          files: [],
        }),
        "utf8",
      )
      fs.writeFileSync(
        path.join(tmpDir, "use-input-capability.json"),
        JSON.stringify({
          $schema: "https://ui.shadcn.com/schema/registry-item.json",
          name: "use-input-capability",
          type: "registry:hook",
          dependencies: [],
          registryDependencies: [
            "http://127.0.0.1:4321/r/input-capability-context.json",
          ],
          files: [],
        }),
        "utf8",
      )
      fs.writeFileSync(
        path.join(tmpDir, "input-capability-context.json"),
        JSON.stringify({
          $schema: "https://ui.shadcn.com/schema/registry-item.json",
          name: "input-capability-context",
          type: "registry:lib",
          dependencies: [],
          registryDependencies: [],
          files: [],
        }),
        "utf8",
      )

      const builtMap = loadBuiltRegistryItemsMap(tmpDir)
      expect([...builtMap.keys()].sort()).toEqual([
        "by-input",
        "input-capability-context",
        "use-input-capability",
      ])
      expect(
        validateCapabilityIsolation(builtMap, {
          allowedRegistryDepUrlPrefix: "http://127.0.0.1:4321/r",
        }),
      ).toEqual([])
      // Default strictRuleKeys: true fails when expected catalog items are missing from builtDir.
      expect(() =>
        verifyBuiltCapabilityIsolation(tmpDir, {
          allowedRegistryDepUrlPrefix: "http://127.0.0.1:4321/r",
        }),
      ).toThrow(/unknown registry item/i)
      expect(() =>
        verifyBuiltCapabilityIsolation(tmpDir, {
          strictRuleKeys: false,
          allowedRegistryDepUrlPrefix: "http://127.0.0.1:4321/r",
        }),
      ).not.toThrow()
      // Mismatched URL prefix fails
      expect(() =>
        verifyBuiltCapabilityIsolation(tmpDir, {
          strictRuleKeys: false,
          allowedRegistryDepUrlPrefix: "http://127.0.0.1:9999/r",
        }),
      ).toThrow(/disallowed URL/i)

      // Duplicate built item names throw
      fs.writeFileSync(
        path.join(tmpDir, "duplicate-copy.json"),
        JSON.stringify({
          $schema: "https://ui.shadcn.com/schema/registry-item.json",
          name: "by-input",
          type: "registry:ui",
          files: [],
        }),
        "utf8",
      )
      expect(() => loadBuiltRegistryItemsMap(tmpDir)).toThrow(/duplicate/i)
      fs.rmSync(path.join(tmpDir, "duplicate-copy.json"))

      // Poison by-input with forbidden drawer dependency
      fs.writeFileSync(
        path.join(tmpDir, "by-input.json"),
        JSON.stringify({
          $schema: "https://ui.shadcn.com/schema/registry-item.json",
          name: "by-input",
          type: "registry:ui",
          dependencies: [],
          registryDependencies: ["drawer"],
          files: [],
        }),
        "utf8",
      )

      expect(() =>
        verifyBuiltCapabilityIsolation(tmpDir, { strictRuleKeys: false }),
      ).toThrow(/drawer/i)
    })
  })

  it("builds standard @/ and custom ~/ fixture configs without leaking @/ into ~/ tsconfig", () => {
    const standard = createFixtureConfig({
      style: "base-nova",
      aliasMode: "standard",
    })
    expect(standard.componentsJson.style).toBe("base-nova")
    expect(standard.componentsJson.aliases.ui).toBe("@/components/ui")
    expect(standard.tsconfigJson.compilerOptions.paths).toHaveProperty("@/*")

    const custom = createFixtureConfig({
      style: "base-vega",
      aliasMode: "tilde",
    })
    expect(custom.componentsJson.style).toBe("base-vega")
    expect(custom.componentsJson.aliases.ui).toBe("~/ui-kit/primitives")
    expect(custom.componentsJson.aliases.lib).toBe("~/shared")
    expect(custom.componentsJson.aliases.hooks).toBe("~/composables")
    expect(custom.tsconfigJson.compilerOptions.paths).toHaveProperty("~/*")
    expect(custom.tsconfigJson.compilerOptions.paths).not.toHaveProperty("@/*")
  })

  it("detects unrewritten @/ imports in custom-alias fixtures", () => {
    withTempDir("shadcn-extended-alias-scan-", (tmpDir) => {
      const srcDir = path.join(tmpDir, "src")
      fs.mkdirSync(srcDir, { recursive: true })
      fs.writeFileSync(
        path.join(srcDir, "good.tsx"),
        `import { Button } from "~/ui-kit/primitives/button"\nexport const x = Button\n`,
        "utf8",
      )
      fs.writeFileSync(
        path.join(srcDir, "bad.tsx"),
        `import { Drawer } from "@/components/ui/drawer"\nexport const y = Drawer\n`,
        "utf8",
      )

      const violations = findUnrewrittenAliasImports(srcDir, "@/")
      expect(violations).toEqual([
        { file: "bad.tsx", specifier: "@/components/ui/drawer" },
      ])
    })
  })

  it("serves built flat registry JSON on an ephemeral 127.0.0.1 loopback server and returns 404 for unknown paths", async () => {
    await withTempDir("shadcn-extended-loopback-", async (tmpDir) => {
      const server = await startLoopbackRegistryServer(tmpDir)
      try {
        expect(server.urlPrefix).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/r$/)

        fs.writeFileSync(
          path.join(tmpDir, "sample.json"),
          JSON.stringify({ name: "sample", ok: true }),
          "utf8",
        )

        const okRes = await fetch(`${server.urlPrefix}/sample.json`)
        expect(okRes.status).toBe(200)
        expect(await okRes.json()).toEqual({ name: "sample", ok: true })

        const missingRes = await fetch(`${server.urlPrefix}/missing.json`)
        expect(missingRes.status).toBe(404)
      } finally {
        await server.close()
      }
    })
  })

  it("scaffolds sentinels for every pre-customized host primitive", () => {
    withTempDir("shadcn-extended-precustom-", (tmpDir) => {
      const uiDir = path.join(tmpDir, "ui")
      const primitives = collectPrecustomizedHostPrimitives()
      const sentinels = scaffoldPrecustomizedHostPrimitives(uiDir, primitives)

      for (const primitive of primitives) {
        const filePath = path.join(uiDir, `${primitive}.tsx`)
        expect(fs.existsSync(filePath), `Missing ${primitive}.tsx`).toBe(true)
        const expected = sentinels.get(filePath)
        expect(expected).toContain(
          `CUSTOM_HOST_${primitive.toUpperCase().replaceAll("-", "_")}_SENTINEL`,
        )
        expect(fs.readFileSync(filePath, "utf8")).toBe(expected)
      }
    })
  })

  it("plans t2 vs multi-style isolated capability fixtures for zero-dependency bar hooks, isolated menu-list/nav-list/navbar, and combined navbar + nav-list without @/ leaks", () => {
    const registryObj = assembleRegistryObject()
    const targets = {
      overlays: ["menu-list", "nav-list", "navbar", "scroll-progress"],
      hooks: ["use-nav-indicator", "use-scroll-state", "use-virtual-keyboard"],
      demos: [
        "menu-list-demo",
        "nav-list-demo",
        "navbar-demo",
        "scroll-progress-demo",
      ],
      allTargetNames: [
        "menu-list",
        "nav-list",
        "navbar",
        "scroll-progress",
        "use-nav-indicator",
        "use-scroll-state",
        "use-virtual-keyboard",
        "menu-list-demo",
        "nav-list-demo",
        "navbar-demo",
        "scroll-progress-demo",
      ],
    }

    const t2Fixtures = buildIsolatedCapabilityFixtures({
      registryObj,
      targets,
      mode: "t2",
      tier: 3,
    })

    expect(
      t2Fixtures
        .filter((f) => f.itemKind === "hook" && f.aliasMode === "standard")
        .map((f) => f.installSteps[0][0]),
    ).toEqual(["use-scroll-state", "use-nav-indicator", "use-virtual-keyboard"])

    // Zero-dep bar hooks: standard & tilde for use-scroll-state, use-nav-indicator, and use-virtual-keyboard
    for (const aliasMode of ["standard", "tilde"] as const) {
      const vkFixture = t2Fixtures.find(
        (f) => f.name === `use-virtual-keyboard-${aliasMode}`,
      )
      expect(vkFixture).toBeDefined()
      expect(vkFixture?.includeBaseShadcnDeps).toBe(false)
      expect(vkFixture?.requiredBasenames).toEqual([
        "dom-utils.ts",
        "use-virtual-keyboard.ts",
        "virtual-keyboard.ts",
      ])
      expect(vkFixture?.forbiddenBasenames).toEqual(
        expect.arrayContaining([
          "navbar.tsx",
          "navbar-core.tsx",
          "action-bar.tsx",
          "use-scroll-state.ts",
          "use-nav-indicator.ts",
        ]),
      )

      // Isolated navbar (@/ and ~/)
      const navbarFixture = t2Fixtures.find(
        (f) => f.name === `navbar-${aliasMode}`,
      )
      expect(navbarFixture).toBeDefined()
      expect(navbarFixture?.requiredBasenames).toEqual(
        expect.arrayContaining([
          "navbar.tsx",
          "navbar-core.tsx",
          "navbar-content.tsx",
          "navbar-parts.tsx",
          "bar-axis-engine.ts",
          "navbar-backdrop.ts",
          "bar-hiding.ts",
          "bar-scroll-padding.ts",
          "navbar-handle.ts",
          "use-bar-focus-guard.ts",
          "use-bar-keyboard-behavior.ts",
          "use-navbar-toggleable.ts",
          "keyboard-shortcut-store.ts",
          "responsive-engine.ts",
          "media-query-store.ts",
          "use-responsive-surface.ts",
          "use-scroll-state.ts",
          "scroll-state-runtime.ts",
          "scroll-state-store.ts",
          "bar-retraction-lock-context.ts",
          "use-nav-indicator.ts",
          "nav-indicator-engine.ts",
          "nav-indicator-classes.ts",
          "use-virtual-keyboard.ts",
          "virtual-keyboard.ts",
        ]),
      )
      expect(navbarFixture?.forbiddenBasenames).toEqual(
        expect.arrayContaining([
          "drawer.tsx",
          "sheet.tsx",
          "sidebar.tsx",
          "navigation-menu.tsx",
          "accordion.tsx",
          "nav-list.tsx",
          "use-input-capability.ts",
        ]),
      )
      expect(navbarFixture?.forbidPackageJsonDeps).toContain("lucide-react")

      // Isolated scroll-progress (@/ and ~/)
      const spFixture = t2Fixtures.find(
        (f) => f.name === `scroll-progress-${aliasMode}`,
      )
      expect(spFixture, `Missing scroll-progress-${aliasMode}`).toBeDefined()
      expect(spFixture?.requiredBasenames).toEqual([
        "button.tsx",
        "scroll-progress.tsx",
        "scroll-state-runtime.ts",
        "scroll-state-store.ts",
        "use-scroll-state.ts",
      ])
      expect(spFixture?.forbiddenBasenames).toEqual(
        expect.arrayContaining([
          "navbar.tsx",
          "drawer.tsx",
          "sheet.tsx",
          "responsive-engine.ts",
          "use-responsive-surface.ts",
          "use-nav-indicator.ts",
        ]),
      )
      expect(spFixture?.forbidPackageJsonDeps).toContain("lucide-react")
    }

    // Combined navbar + nav-list across T2 (base-nova standard/tilde + base-vega standard)
    for (const expectedCombinedName of [
      "navbar-nav-list-base-nova-standard",
      "navbar-nav-list-base-nova-tilde",
      "navbar-nav-list-base-vega-standard",
    ]) {
      const combined = t2Fixtures.find((f) => f.name === expectedCombinedName)
      expect(combined, `Missing ${expectedCombinedName}`).toBeDefined()
      expect(combined?.installSteps).toEqual([["navbar", "nav-list"]])
      expect(combined?.forbiddenBasenames).toEqual(
        expect.arrayContaining(["use-input-capability.ts", "sidebar.tsx"]),
      )
    }

    const emptyTargets = {
      overlays: [],
      hooks: [],
      demos: [],
      allTargetNames: [],
    }
    expect(
      buildIsolatedCapabilityFixtures({
        registryObj,
        targets: emptyTargets,
        mode: "t2",
        tier: 1,
      }),
    ).toEqual([])

    const multiStyleFixtures = buildIsolatedCapabilityFixtures({
      registryObj,
      targets,
      mode: "multi-style",
      tier: 3,
    })
    expect(multiStyleFixtures.map((f) => f.style)).toEqual([
      "base-nova",
      "base-vega",
    ])
    for (const fixture of multiStyleFixtures) {
      expect(fixture.installSteps).toEqual([["navbar", "nav-list"]])
      expect(fixture.forbiddenBasenames).toEqual(
        expect.arrayContaining(["use-input-capability.ts", "sidebar.tsx"]),
      )
    }

    const tildeConfig = createFixtureConfig({
      style: "base-vega",
      aliasMode: "tilde",
    }).componentsJson
    const navbarSmoke = buildNavbarSmokeSource(tildeConfig)
    expect(navbarSmoke).toContain(
      `from "${tildeConfig.aliases.ui}/shadcn-extended/navbar"`,
    )
    for (const requiredSymbol of [
      "NavbarProvider",
      "NavbarLayout",
      "Navbar",
      "NavbarContent",
      "NavbarLabel",
      "NavbarBadge",
      "NavbarSeparator",
      "NavbarAccessory",
      "NavbarTrigger",
      "createNavbarHandle",
      "NavbarInset",
    ]) {
      expect(navbarSmoke).toContain(requiredSymbol)
      expect(NavbarPublicExports).toHaveProperty(requiredSymbol)
    }
    expect(navbarSmoke).not.toContain("@/")

    const menuListSmoke = buildMenuListSmokeSource(tildeConfig)
    expect(menuListSmoke).toContain(
      `from "${tildeConfig.aliases.ui}/shadcn-extended/menu-list"`,
    )
    expect(menuListSmoke).not.toContain("@/")
    for (const requiredSymbol of [
      "MenuList",
      "MenuGroup",
      "MenuLabel",
      "MenuItem",
      "MenuCheckboxItem",
      "MenuRadioGroup",
      "MenuRadioItem",
      "MenuSeparator",
      "MenuShortcut",
      "MenuSub",
      "MenuSubTrigger",
      "MenuSubContent",
    ]) {
      expect(menuListSmoke).toContain(requiredSymbol)
      expect(MenuListPublicExports).toHaveProperty(requiredSymbol)
    }

    const navListSmoke = buildNavListSmokeSource(tildeConfig)
    expect(navListSmoke).toContain(
      `from "${tildeConfig.aliases.ui}/shadcn-extended/nav-list"`,
    )
    expect(navListSmoke).not.toContain("@/")
    for (const requiredSymbol of ["NavList", "NavSection", "NavLink"]) {
      expect(navListSmoke).toContain(requiredSymbol)
      expect(NavListPublicExports).toHaveProperty(requiredSymbol)
    }

    const combinedSmoke = buildNavbarNavListSmokeSource(tildeConfig)
    expect(combinedSmoke).toContain(
      `from "${tildeConfig.aliases.ui}/shadcn-extended/navbar"`,
    )
    expect(combinedSmoke).toContain(
      `from "${tildeConfig.aliases.ui}/shadcn-extended/nav-list"`,
    )
    expect(combinedSmoke).not.toContain("@/")

    for (const source of [
      navbarSmoke,
      menuListSmoke,
      navListSmoke,
      combinedSmoke,
    ]) {
      const transpiled = ts.transpileModule(source, {
        reportDiagnostics: true,
        compilerOptions: {
          jsx: ts.JsxEmit.ReactJSX,
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2022,
        },
      })
      expect(transpiled.diagnostics ?? []).toEqual([])
    }
  })

  it("keeps verify-cli-install runner and companion fixtures module well under 1,500 lines and plans isolated Spec 1 + Spec 2 T2/T3 fixtures", () => {
    for (const relPath of [
      "scripts/verify-cli-install.mjs",
      "scripts/lib/verify-cli-fixtures.mjs",
    ]) {
      const lineCount = fs
        .readFileSync(path.join(ROOT_DIR, relPath), "utf8")
        .split("\n").length
      expect(lineCount, `${relPath} exceeded 1,500 lines`).toBeLessThan(1500)
    }

    const registryObj = assembleRegistryObject()
    const pickerTargets = {
      overlays: [
        "time-picker",
        "time-range-picker",
        "date-time-picker",
        "date-field",
        "time-field",
        "date-picker",
        "date-range-picker",
      ],
      hooks: [],
      demos: [],
      allTargetNames: [
        "time-picker",
        "time-range-picker",
        "date-time-picker",
        "date-field",
        "time-field",
        "date-picker",
        "date-range-picker",
      ],
    }

    const t2Fixtures = buildIsolatedCapabilityFixtures({
      registryObj,
      targets: pickerTargets,
      mode: "t2",
      tier: 2,
    })

    for (const item of [
      "time-field",
      "date-field",
      "date-picker",
      "date-range-picker",
    ]) {
      const fixture = t2Fixtures.find(
        (f) =>
          f.installSteps.length === 1 &&
          f.installSteps[0].length === 1 &&
          f.installSteps[0][0] === item,
      )
      expect(fixture?.requiredBasenames).toContain(item + ".tsx")
      expect(fixture?.forbidPackageJsonDeps).toContain("react-day-picker")
    }
    // Time picker in both supported alias modes.
    for (const aliasMode of ["standard", "tilde"] as const) {
      const tp = t2Fixtures.find((f) => f.name === `time-picker-${aliasMode}`)
      expect(tp, `Missing time-picker-${aliasMode}`).toBeDefined()
      expect(tp?.style).toBe("base-nova")
      expect(tp?.aliasMode).toBe(aliasMode)
      expect(tp?.requiredBasenames).toEqual(
        expect.arrayContaining([
          "time-picker.tsx",
          "time-picker-base.tsx",
          "picker-shell.tsx",
          "temporal-segments.tsx",
          "react-utils.ts",
          "selection-commit.tsx",
        ]),
      )
      expect(tp?.forbiddenBasenames).toEqual(
        expect.arrayContaining([
          "tabs.tsx",
          "calendar.tsx",
          "drawer.tsx",
          "sheet.tsx",
        ]),
      )
      expect(tp?.forbidPackageJsonDeps).toEqual(
        expect.arrayContaining(["date-fns", "react-day-picker"]),
      )
    }

    // Spec 1: time-range-picker (base-nova ~/)
    const trp = t2Fixtures.find((f) => f.name === "time-range-picker-tilde")
    expect(trp).toBeDefined()
    expect(trp?.style).toBe("base-nova")
    expect(trp?.aliasMode).toBe("tilde")
    expect(trp?.requiredBasenames).toEqual(
      expect.arrayContaining([
        "time-range-picker.tsx",
        "time-field.tsx",
        "temporal-picker.tsx",
      ]),
    )
    expect(trp?.forbiddenBasenames).toEqual(
      expect.arrayContaining(["drawer.tsx", "sheet.tsx", "calendar.tsx"]),
    )
    expect(trp?.forbidPackageJsonDeps).toEqual(
      expect.arrayContaining(["date-fns", "react-day-picker"]),
    )

    // Spec 2: date-time-picker (base-nova @/ and ~/)
    for (const aliasMode of ["standard", "tilde"] as const) {
      const dtp = t2Fixtures.find(
        (f) => f.name === `date-time-picker-${aliasMode}`,
      )
      expect(dtp, `Missing date-time-picker-${aliasMode}`).toBeDefined()
      expect(dtp?.style).toBe("base-nova")
      expect(dtp?.aliasMode).toBe(aliasMode)
      expect(dtp?.requiredBasenames).toEqual(
        expect.arrayContaining([
          "date-time-picker.tsx",
          "calendar-adapter.tsx",
          "date-time-picker-base.ts",
          "picker-shell.tsx",
          "time-picker-base.tsx",
          "temporal-segments.tsx",
          "react-utils.ts",
          "selection-commit.tsx",
        ]),
      )
      expect(dtp?.forbiddenBasenames).toEqual(
        expect.arrayContaining([
          "drawer.tsx",
          "sheet.tsx",
          "calendar.tsx",
          "tabs.tsx",
          "use-input-capability.ts",
        ]),
      )
    }

    // T3 multi-style: time-picker & date-time-picker (base-vega)
    const t3Fixtures = buildIsolatedCapabilityFixtures({
      registryObj,
      targets: pickerTargets,
      mode: "multi-style",
      tier: 2,
    })
    const tpMulti = t3Fixtures.find(
      (f) => f.name === "time-picker-multi-style-base-vega",
    )
    expect(tpMulti).toBeDefined()
    expect(tpMulti?.style).toBe("base-vega")
    expect(tpMulti?.forbiddenBasenames).toEqual(
      expect.arrayContaining([
        "tabs.tsx",
        "calendar.tsx",
        "drawer.tsx",
        "sheet.tsx",
      ]),
    )
    expect(tpMulti?.forbidPackageJsonDeps).toEqual(
      expect.arrayContaining(["date-fns", "react-day-picker"]),
    )

    const dtpMulti = t3Fixtures.find(
      (f) => f.name === "date-time-picker-multi-style-base-vega",
    )
    expect(dtpMulti).toBeDefined()
    expect(dtpMulti?.style).toBe("base-vega")
    expect(dtpMulti?.requiredBasenames).toEqual(
      expect.arrayContaining([
        "date-time-picker.tsx",
        "calendar-adapter.tsx",
        "date-time-picker-base.ts",
        "picker-shell.tsx",
        "time-picker-base.tsx",
      ]),
    )
    expect(dtpMulti?.forbiddenBasenames).toEqual(
      expect.arrayContaining([
        "drawer.tsx",
        "sheet.tsx",
        "calendar.tsx",
        "tabs.tsx",
        "use-input-capability.ts",
      ]),
    )

    // Verify picker & action-bar consumer smoke sources under custom ~/ aliases and real public exports
    const tildeConfig = createFixtureConfig({
      style: "base-vega",
      aliasMode: "tilde",
    }).componentsJson

    const tpSmoke = buildTimePickerSmokeSource(tildeConfig)
    expect(tpSmoke).toContain(
      `from "${tildeConfig.aliases.ui}/shadcn-extended/time-picker"`,
    )
    expect(tpSmoke).not.toContain("@/")
    for (const sym of [
      "TimePicker",
      "TimePickerContent",
      "TimePickerPanel",
      "TimePickerField",
      "TimePickerList",
      "TimePickerSlots",
    ]) {
      expect(tpSmoke).toContain(sym)
      expect(TimePickerPublicExports).toHaveProperty(sym)
    }

    const trpSmoke = buildTimeRangePickerSmokeSource(tildeConfig)
    expect(trpSmoke).toContain(
      `from "${tildeConfig.aliases.ui}/shadcn-extended/time-range-picker"`,
    )
    expect(trpSmoke).not.toContain("@/")
    for (const sym of [
      "TimeRangePicker",
      "TimeRangePickerField",
      "TimeRangePickerList",
    ]) {
      expect(trpSmoke).toContain(sym)
      expect(TimeRangePickerPublicExports).toHaveProperty(sym)
    }

    const actionBarSmoke = buildActionBarSmokeSource(tildeConfig)
    expect(actionBarSmoke).toContain(
      `from "${tildeConfig.aliases.ui}/shadcn-extended/action-bar"`,
    )
    expect(actionBarSmoke).not.toContain("@/")
    for (const sym of [
      "ActionBar",
      "ActionBarAction",
      "ActionBarClear",
      "ActionBarContent",
      "ActionBarCount",
      "ActionBarGroup",
      "ActionBarInput",
      "ActionBarLink",
      "ActionBarSeparator",
    ]) {
      expect(actionBarSmoke).toContain(sym)
      expect(ActionBarPublicExports).toHaveProperty(sym)
    }

    const dtpSmoke = buildDateTimePickerSmokeSource(tildeConfig)
    expect(dtpSmoke).toContain(
      `from "${tildeConfig.aliases.ui}/shadcn-extended/date-time-picker"`,
    )
    expect(dtpSmoke).toContain(`from "@internationalized/date"`)
    expect(dtpSmoke).not.toContain("@/")
    for (const sym of [
      "DateTimePicker",
      "DateTimePickerContent",
      "DateTimePickerPanel",
      "DateTimePickerCalendar",
      "DateTimePickerDateField",
      "DateTimePickerTimeField",
    ]) {
      expect(dtpSmoke).toContain(sym)
      expect(DateTimePickerPublicExports).toHaveProperty(sym)
    }
    expect(dtpSmoke).toContain("parseZonedDateTime")
    expect(DateTimeHelpersPublicExports).toHaveProperty("parseZonedDateTime")

    for (const source of [tpSmoke, trpSmoke, actionBarSmoke, dtpSmoke]) {
      const transpiled = ts.transpileModule(source, {
        reportDiagnostics: true,
        compilerOptions: {
          jsx: ts.JsxEmit.ReactJSX,
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2022,
        },
      })
      expect(transpiled.diagnostics ?? []).toEqual([])
    }
  })

  it("plans isolated CLI capability fixtures for action-bar, use-staged-value, and navbar", () => {
    const registryObj = assembleRegistryObject()
    const targets = collectTargetRegistryItems(registryObj)
    const fixtures = buildIsolatedCapabilityFixtures({
      registryObj,
      targets,
      mode: "t2",
    })

    const actionBarFixture = fixtures.find(
      (f) => f.name === "action-bar-standard",
    )
    expect(actionBarFixture).toBeDefined()
    expect(actionBarFixture?.requiredBasenames).toEqual(
      expect.arrayContaining([
        "action-bar.tsx",
        "badge.tsx",
        "button.tsx",
        "input.tsx",
        "use-virtual-keyboard.ts",
      ]),
    )
    expect(actionBarFixture?.forbiddenBasenames).toEqual(
      expect.arrayContaining([
        "drawer.tsx",
        "sheet.tsx",
        "dropdown-menu.tsx",
        "menu-list.tsx",
        "use-input-capability.ts",
        "navbar.tsx",
      ]),
    )
    expect(actionBarFixture?.forbidPackageJsonDeps).toEqual(
      expect.arrayContaining(["lucide-react", "vaul"]),
    )

    const stagedValueFixture = fixtures.find(
      (f) => f.name === "use-staged-value-standard",
    )
    expect(stagedValueFixture).toBeDefined()
    expect(stagedValueFixture?.includeBaseShadcnDeps).toBe(false)
    expect(stagedValueFixture?.requiredBasenames).toEqual([
      "use-staged-value.ts",
    ])
    expect(stagedValueFixture?.forbiddenBasenames).toEqual(
      expect.arrayContaining([
        "utils.ts",
        "drawer.tsx",
        "sheet.tsx",
        "action-bar.tsx",
      ]),
    )

    const navbarFixture = fixtures.find((f) => f.name === "navbar-standard")
    expect(navbarFixture).toBeDefined()
    expect(navbarFixture?.requiredBasenames).toEqual(
      expect.arrayContaining(["navbar.tsx", "nav-indicator-classes.ts"]),
    )
    expect(navbarFixture?.forbiddenBasenames).toEqual(
      expect.arrayContaining([
        "drawer.tsx",
        "sheet.tsx",
        "navigation-menu.tsx",
        "nav-list.tsx",
      ]),
    )
    expect(navbarFixture?.forbidPackageJsonDeps).toEqual(
      expect.arrayContaining(["lucide-react", "vaul"]),
    )
  })

  it("checks both Checkbox entry points when installing FacetedFilter alone", () => {
    const registryObj = assembleRegistryObject()
    const fixtures = buildIsolatedCapabilityFixtures({
      targets: collectTargetRegistryItems(registryObj, { tier: 2 }),
      mode: "t2",
      tier: 2,
      registryObj,
    })
    for (const aliasMode of ["standard", "tilde"] as const) {
      const { componentsJson } = createFixtureConfig({
        style: "base-nova",
        aliasMode,
      })
      const fixture = fixtures.find(
        (item) => item.name === `faceted-filter-base-nova-${aliasMode}`,
      )
      const smoke = fixture?.smokeSourceFactory?.(componentsJson) ?? ""
      const ui = componentsJson.aliases.ui
      expect(extractImportSpecifiers(smoke, "consumer.tsx")).toEqual(
        expect.arrayContaining([
          `${ui}/checkbox`,
          `${ui}/shadcn-extended/checkbox`,
          `${ui}/shadcn-extended/faceted-filter`,
        ]),
      )
    }
  })

  it("enforces non-tiered isolated target completeness and filters fixtures by tier when tier is specified", () => {
    const registryObj = assembleRegistryObject()
    const allTargets = collectTargetRegistryItems(registryObj)

    // Non-tiered runs succeed on the complete assembled registry in both modes.
    const fullT2 = buildIsolatedCapabilityFixtures({
      targets: allTargets,
      mode: "t2",
      registryObj,
    })
    for (const alias of ["standard", "tilde"]) {
      const crumb = fullT2.find(
        (item) => item.name === `breadcrumb-overflow-list-${alias}`,
      )
      expect(crumb?.requiredBasenames).toEqual([
        "bar-retraction-lock-context.ts",
        "breadcrumb-overflow-list.tsx",
        "breadcrumb.tsx",
        "button.tsx",
        "dom-utils.ts",
        "dropdown-menu.tsx",
        "overflow-list.tsx",
        "overflow-measurement.ts",
        "react-utils.ts",
        "runtime-primitives.ts",
      ])
      expect(crumb?.forbiddenBasenames).toEqual(
        expect.arrayContaining([
          "navigation-menu.tsx",
          "drawer.tsx",
          "drilldown.tsx",
          "adaptive.tsx",
          "use-adaptive-overlay.ts",
          "use-breadcrumb-collapse.ts",
        ]),
      )
      const overflow = fullT2.find(
        (item) => item.name === `navigation-menu-overflow-list-${alias}`,
      )
      expect(overflow?.requiredBasenames).toEqual([
        "bar-retraction-lock-context.ts",
        "button.tsx",
        "dom-utils.ts",
        "dropdown-menu.tsx",
        "nav-entries.tsx",
        "navigation-menu-overflow-list.tsx",
        "navigation-menu.tsx",
        "overflow-list.tsx",
        "overflow-measurement.ts",
        "react-utils.ts",
        "runtime-primitives.ts",
      ])
      expect(overflow?.forbiddenBasenames).toEqual(
        expect.arrayContaining([
          "breadcrumb.tsx",
          "drawer.tsx",
          "drilldown.tsx",
          "nav-list.tsx",
          "adaptive.tsx",
          "use-adaptive-overlay.ts",
        ]),
      )
      const fixture = fullT2.find(
        (item) => item.name === `nav-entries-${alias}`,
      )
      expect(fixture?.requiredBasenames).toEqual([
        "dom-utils.ts",
        "nav-entries.tsx",
        "navigation-menu.tsx",
      ])
      expect(fixture?.forbiddenBasenames).toEqual(
        expect.arrayContaining([
          "accordion.tsx",
          "drawer.tsx",
          "drilldown.tsx",
          "nav-list.tsx",
          "adaptive.tsx",
          "use-adaptive-overlay.ts",
        ]),
      )
    }
    expect(fullT2.length).toBeGreaterThan(0)

    const fullMultiStyle = buildIsolatedCapabilityFixtures({
      targets: allTargets,
      mode: "multi-style",
      registryObj,
    })
    expect(fullMultiStyle.length).toBeGreaterThan(0)

    // Non-tiered runs throw loudly if any isolated fixture overlay or hook target is missing.
    expect(() =>
      buildIsolatedCapabilityFixtures({
        targets: {
          ...allTargets,
          overlays: allTargets.overlays.filter((name) => name !== "action-bar"),
        },
        mode: "t2",
        registryObj,
      }),
    ).toThrow(/action-bar/)

    expect(() =>
      buildIsolatedCapabilityFixtures({
        targets: {
          ...allTargets,
          hooks: allTargets.hooks.filter(
            (name) => name !== "use-nav-indicator",
          ),
        },
        mode: "t2",
        registryObj,
      }),
    ).toThrow(/use-nav-indicator/)

    expect(() =>
      buildIsolatedCapabilityFixtures({
        targets: {
          ...allTargets,
          overlays: allTargets.overlays.filter(
            (name) => name !== "time-picker",
          ),
        },
        mode: "multi-style",
        registryObj,
      }),
    ).toThrow(/time-picker/)

    // Tiered selection scopes fixtures cleanly without throwing on other-tier items.
    const tier1T2FromAll = buildIsolatedCapabilityFixtures({
      targets: allTargets,
      mode: "t2",
      tier: 1,
      registryObj,
    })
    const tier1T2FromFiltered = buildIsolatedCapabilityFixtures({
      targets: collectTargetRegistryItems(registryObj, { tier: 1 }),
      mode: "t2",
      tier: 1,
      registryObj,
    })
    expect(tier1T2FromAll.map((f) => f.name)).toEqual([
      "patterns-standard",
      "adaptive-dialog-sheet-css-standard",
      "adaptive-dialog-sheet-css-tilde",
      "container-standard",
      "container-tilde",
      "corner-marks-then-container-standard",
      "container-then-corner-marks-standard",
      "section-standard",
      "section-tilde",
      "grid-standard",
      "grid-tilde",
      "grid-patterns-then-grid",
      "grid-grid-then-patterns",
      "corner-container-grid-standard",
      "corner-container-grid-tilde",
      "grid-container-corner-standard",
      "grid-container-corner-tilde",
      "grid-intersections-standard",
      "grid-intersections-tilde",
      "grid-then-grid-intersections",
      "drawer-keyboard-shell-standard",
      "drawer-keyboard-shell-tilde",
      "action-bar-standard",
      "action-bar-tilde",
      "use-staged-value-standard",
      "use-staged-value-tilde",
      "menu-list-standard",
      "menu-list-tilde",
      "nav-entries-standard",
      "nav-entries-tilde",
      "navigation-menu-overflow-list-standard",
      "navigation-menu-overflow-list-tilde",
      "nav-list-standard",
      "nav-list-tilde",
      "breadcrumb-overflow-list-standard",
      "breadcrumb-overflow-list-tilde",
      "corner-marks-standard",
      "corner-marks-tilde",
    ])
    expect(tier1T2FromFiltered.map((f) => f.name)).toEqual(
      tier1T2FromAll.map((f) => f.name),
    )
    expect(
      buildIsolatedCapabilityFixtures({
        targets: allTargets,
        mode: "multi-style",
        tier: 1,
        registryObj,
      }).map((f) => f.name),
    ).toEqual([
      "grid-multi-style-base-vega",
      "corner-container-grid-multi-style-base-vega",
      "grid-container-corner-multi-style-base-vega",
    ])

    const tier2T2FromAll = buildIsolatedCapabilityFixtures({
      targets: allTargets,
      mode: "t2",
      tier: 2,
      registryObj,
    })
    const tier2T2FromFiltered = buildIsolatedCapabilityFixtures({
      targets: collectTargetRegistryItems(registryObj, { tier: 2 }),
      mode: "t2",
      tier: 2,
      registryObj,
    })
    expect(tier2T2FromAll.map((f) => f.name)).toEqual(
      tier2T2FromFiltered.map((f) => f.name),
    )
    expect(
      tier2T2FromAll.some(
        (f) => f.name === "faceted-filter-base-nova-standard",
      ),
    ).toBe(true)
    expect(tier2T2FromAll.some((f) => f.name === "navbar-standard")).toBe(false)

    const tier3MultiStyleFromAll = buildIsolatedCapabilityFixtures({
      targets: allTargets,
      mode: "multi-style",
      tier: 3,
      registryObj,
    })
    expect(tier3MultiStyleFromAll.map((f) => f.name)).toEqual([
      "navbar-nav-list-multi-style-base-nova",
      "navbar-nav-list-multi-style-base-vega",
    ])
  })

  it("retains @radix-ui/ scope in forbidden installed-package isolation checks and flags @radix-ui/react-slot", () => {
    const registry = assembleRegistryObject()
    const targets = collectTargetRegistryItems(registry)
    const fixtures = buildIsolatedCapabilityFixtures({
      targets,
      mode: "t2",
      registryObj: registry,
    })
    expect(fixtures.length).toBeGreaterThan(0)
    const fixturesWithForbiddenDeps = fixtures.filter(
      (f) => (f.forbidPackageJsonDeps?.length ?? 0) > 0,
    )
    expect(fixturesWithForbiddenDeps.length).toBeGreaterThan(0)
    for (const fixture of fixturesWithForbiddenDeps) {
      expect(fixture.forbidPackageJsonDeps).toContain("@radix-ui/")
    }

    const hits = findForbiddenInstalledPackages(
      new Set(["react", "@radix-ui/react-slot", "@base-ui/react"]),
      ["@radix-ui/", "vaul"],
    )
    expect(hits).toEqual([
      { installedDep: "@radix-ui/react-slot", forbiddenPkg: "@radix-ui/" },
    ])
  })

  it("performs zero manifest reads on module import (lazy assembly)", () => {
    const scriptUrl = pathToFileURL(
      path.join(ROOT_DIR, "scripts", "verify-cli-install.mjs"),
    ).href
    const probe = [
      'import fs from "node:fs";',
      "let manifestReads = 0;",
      "const origRead = fs.readFileSync;",
      "fs.readFileSync = function patchedRead(target, ...rest) {",
      '  if (String(target).endsWith(".manifest.json")) manifestReads += 1;',
      "  return origRead.call(this, target, ...rest);",
      "};",
      `await import(${JSON.stringify(scriptUrl)});`,
      "process.stdout.write(String(manifestReads));",
    ].join(" ")
    const out = execFileSync(
      process.execPath,
      ["--input-type=module", "-e", probe],
      { cwd: ROOT_DIR, encoding: "utf8" },
    )
    expect(out.trim()).toBe("0")
  })

  it("terminates descendant process trees on timeout in runCommandOrThrow", async () => {
    await withTempDir("shadcn-extended-timeout-tree-", async (tmpDir) => {
      const grandPidFile = path.join(tmpDir, "grandchild.pid")
      const parentScript = [
        'const { spawn } = require("node:child_process");',
        'const fs = require("node:fs");',
        "const grand = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 30000)'], { stdio: ['ignore', 'pipe', 'pipe'] });",
        "fs.writeFileSync(process.argv[1], String(grand.pid));",
        "setTimeout(() => {}, 30000);",
      ].join(" ")

      await expect(
        runCommandOrThrow(
          process.execPath,
          ["-e", parentScript, grandPidFile],
          {
            cwd: tmpDir,
            timeout: 400,
          },
        ),
      ).rejects.toThrow(/timed out/i)

      const rawPid = fs.existsSync(grandPidFile)
        ? fs.readFileSync(grandPidFile, "utf8").trim()
        : ""
      const grandPid = Number.parseInt(rawPid, 10)
      expect(Number.isInteger(grandPid) && grandPid > 0).toBe(true)

      // Allow brief OS reap window then assert grandchild is dead
      let alive = true
      for (let i = 0; i < 20; i += 1) {
        try {
          process.kill(grandPid, 0)
          await new Promise((r) => setTimeout(r, 25))
        } catch {
          alive = false
          break
        }
      }
      if (alive) {
        try {
          process.kill(grandPid, "SIGKILL")
        } catch {
          // Ignore already-dead race.
        }
      }
      expect(alive).toBe(false)
    })
  })

  it("plans zero-Drawer adaptive-dialog-sheet-css and transitive drawer-keyboard-shell CLI fixtures with CSS rule validation (#372)", () => {
    const registryObj = assembleRegistryObject()
    const targets = collectTargetRegistryItems(registryObj)
    expect(targets.styles).toContain("adaptive-overlay-css")

    const fixtures = buildIsolatedCapabilityFixtures({
      targets,
      mode: "t2",
      registryObj,
    })

    for (const aliasMode of ["standard", "tilde"] as const) {
      const zeroDrawerFixture = fixtures.find(
        (f) => f.name === `adaptive-dialog-sheet-css-${aliasMode}`,
      )
      expect(
        zeroDrawerFixture,
        `Missing adaptive-dialog-sheet-css-${aliasMode}`,
      ).toBeDefined()
      expect(zeroDrawerFixture?.installSteps).toEqual([
        ["adaptive", "use-adaptive-overlay", "adaptive-overlay-css"],
      ])
      expect(zeroDrawerFixture?.includeBaseShadcnDeps).toBe(false)
      expect(zeroDrawerFixture?.requiredBasenames).toEqual(
        expect.arrayContaining(["adaptive.tsx", "use-adaptive-overlay.ts"]),
      )
      expect(zeroDrawerFixture?.forbiddenBasenames).toEqual(
        expect.arrayContaining([
          "drawer.tsx",
          "drawer-keyboard-shell.tsx",
          "alert-drawer.tsx",
          "sheet.tsx",
          "dialog.tsx",
          "utils.ts",
        ]),
      )
      expect(zeroDrawerFixture?.forbidPackageJsonDeps).toEqual(
        expect.arrayContaining([
          "@base-ui/react",
          "cn",
          "lucide-react",
          "vaul",
        ]),
      )
      expect(
        zeroDrawerFixture?.requiredCssRules?.length,
      ).toBeGreaterThanOrEqual(7)
      expect(zeroDrawerFixture?.forbiddenCssSelectors).toEqual([
        '[data-slot="drawer-popup"][data-ending-style]',
      ])

      const drawerShellFixture = fixtures.find(
        (f) => f.name === `drawer-keyboard-shell-${aliasMode}`,
      )
      expect(
        drawerShellFixture,
        `Missing drawer-keyboard-shell-${aliasMode}`,
      ).toBeDefined()
      expect(drawerShellFixture?.installSteps[0]).toEqual([
        "drawer-keyboard-shell",
      ])
      expect(drawerShellFixture?.installSteps).toHaveLength(1)
      expect(drawerShellFixture?.requiredBasenames).toEqual(
        expect.arrayContaining([
          "drawer-keyboard-shell.tsx",
          "drawer.tsx",
          "runtime-primitives.ts",
        ]),
      )
      expect(drawerShellFixture?.forbiddenBasenames).toEqual(
        expect.arrayContaining([
          "sheet.tsx",
          "dialog.tsx",
          "popover.tsx",
          "responsive-engine.ts",
        ]),
      )
      expect(drawerShellFixture?.requiredCssRules?.length).toBe(
        (zeroDrawerFixture?.requiredCssRules?.length ?? 0) + 1,
      )
    }

    // Missing adaptive-overlay-css style target throws on non-tiered T2 runs
    expect(() =>
      buildIsolatedCapabilityFixtures({
        targets: {
          ...targets,
          styles: targets.styles.filter(
            (name: string) => name !== "adaptive-overlay-css",
          ),
        },
        mode: "t2",
        registryObj,
      }),
    ).toThrow(/adaptive-overlay-css/)

    // Verify smoke sources under tilde aliases against real public exports
    const tildeConfig = createFixtureConfig({
      style: "base-nova",
      aliasMode: "tilde",
    }).componentsJson
    const zeroDrawerSmoke = buildAdaptiveDialogSheetCssSmokeSource(tildeConfig)
    expect(zeroDrawerSmoke).toContain(
      `from "${tildeConfig.aliases.ui}/shadcn-extended/adaptive"`,
    )
    expect(zeroDrawerSmoke).toContain(
      `from "${tildeConfig.aliases.hooks}/use-adaptive-overlay"`,
    )
    expect(zeroDrawerSmoke).not.toContain("@/")
    expect(zeroDrawerSmoke).not.toContain("drawer")
    expect(AdaptivePublicExports).toHaveProperty("Adaptive")
    expect(UseAdaptiveOverlayPublicExports).toHaveProperty("useAdaptiveOverlay")

    const drawerShellSmoke = buildDrawerKeyboardShellSmokeSource(tildeConfig)
    expect(drawerShellSmoke).toContain(
      `from "${tildeConfig.aliases.ui}/shadcn-extended/drawer-keyboard-shell"`,
    )
    expect(drawerShellSmoke).toContain(
      `from "${tildeConfig.aliases.ui}/drawer"`,
    )
    expect(drawerShellSmoke).not.toContain("@/")
    expect(DrawerKeyboardShellPublicExports).toHaveProperty(
      "DrawerKeyboardShell",
    )
    expect(DrawerKeyboardShellPublicExports).toHaveProperty(
      "DrawerKeyboardShellBody",
    )

    for (const source of [zeroDrawerSmoke, drawerShellSmoke]) {
      const transpiled = ts.transpileModule(source, {
        reportDiagnostics: true,
        compilerOptions: {
          jsx: ts.JsxEmit.ReactJSX,
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2022,
        },
      })
      expect(transpiled.diagnostics ?? []).toEqual([])
    }

    // Validate consumer CSS rule matcher (passes full shared CSS, rejects missing/commented/forbidden rules)
    const zeroDrawerFixture = fixtures.find(
      (f) => f.name === "adaptive-dialog-sheet-css-standard",
    )!
    const drawerShellFixture = fixtures.find(
      (f) => f.name === "drawer-keyboard-shell-standard",
    )!
    const sharedOverlayCss = [
      '@import "tailwindcss";',
      '@import "tw-animate-css";',
      '[data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal]) { display: none; }',
      "[data-slot='sheet-overlay']:has(~ [data-slot='sheet-content'][data-non-modal]) { display: none; }",
      "@media (any-pointer: coarse) {",
      '  :where([data-slot="dialog-content"] > [data-slot="dialog-close"])::after { content: ""; position: absolute; min-width: 2.75rem; min-height: 2.75rem; }',
      '  :where([data-slot="sheet-content"] > [data-slot="sheet-close"])::after { content: ""; position: absolute; min-width: 2.75rem; min-height: 2.75rem; }',
      "}",
      "@media (prefers-reduced-motion: reduce) {",
      '  [data-slot="dialog-overlay"] { animation: none; animation-duration: 0s; transition: none; transition-duration: 0s; }',
      "}",
      "[data-adaptive-swapped][data-open], [data-adaptive-swapped][data-starting-style] { animation: none; animation-duration: 0s; transition-duration: 0s; }",
    ].join("\n")

    expect(
      validateInstalledConsumerCss(sharedOverlayCss, {
        requiredCssRules: zeroDrawerFixture.requiredCssRules,
        forbiddenCssSelectors: zeroDrawerFixture.forbiddenCssSelectors,
      }),
    ).toEqual([])

    // Adding drawer-popup ending-style violates zero-Drawer fixture, satisfies drawer-keyboard-shell fixture
    const withDrawerEndingCss = `${sharedOverlayCss}\n[data-slot="drawer-popup"][data-ending-style] { transition-property: transform, opacity, filter; }\n`
    expect(
      validateInstalledConsumerCss(withDrawerEndingCss, {
        requiredCssRules: zeroDrawerFixture.requiredCssRules,
        forbiddenCssSelectors: zeroDrawerFixture.forbiddenCssSelectors,
      }),
    ).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/forbidden.*drawer-popup/i),
      ]),
    )
    expect(
      validateInstalledConsumerCss(withDrawerEndingCss, {
        requiredCssRules: drawerShellFixture.requiredCssRules,
      }),
    ).toEqual([])

    // Missing drawer-popup ending-style fails drawer-keyboard-shell fixture
    expect(
      validateInstalledConsumerCss(sharedOverlayCss, {
        requiredCssRules: drawerShellFixture.requiredCssRules,
      }),
    ).toEqual(expect.arrayContaining([expect.stringMatching(/drawer-popup/i)]))

    // Commented-out or adjacent '+' rule fails zero-Drawer fixture
    const brokenCss = sharedOverlayCss.replace(
      '[data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal])',
      '[data-slot="dialog-overlay"]:has(+ [data-slot="dialog-content"][data-non-modal])',
    )
    expect(
      validateInstalledConsumerCss(brokenCss, {
        requiredCssRules: zeroDrawerFixture.requiredCssRules,
      }),
    ).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/dialog-overlay.*non-modal/i),
      ]),
    )

    // Quoted semicolons, quote normalization, and !important spacing parse via shared CSS declaration parser
    expect(
      validateInstalledConsumerCss(
        `[data-slot="dialog-close"]::after { content: ';'; display: none!important; transition-property: transform,  opacity; }`,
        {
          requiredCssRules: [
            {
              selector: '[data-slot="dialog-close"]::after',
              declarations: {
                content: '";"',
                display: "none !important",
                "transition-property": "transform, opacity",
              },
            },
          ],
        },
      ),
    ).toEqual([])
  })

  it("validates every selector in top-level comma-separated manifest and required CSS rules including nested @container style()", () => {
    const registryObj = assembleRegistryObject()
    const targets = collectTargetRegistryItems(registryObj)
    const fixtures = buildIsolatedCapabilityFixtures({
      targets,
      mode: "t2",
      registryObj,
    })
    const gridFixture = fixtures.find((f) => f.name === "grid-standard")
    expect(gridFixture).toBeDefined()

    const itemsByName = new Map(
      registryObj.items.map((item) => [item.name, item]),
    )
    const combinedGridCss = [
      gridFixture!.initialCss ?? "",
      serializeManifestCssTree(itemsByName.get("patterns")?.css),
      serializeManifestCssTree(itemsByName.get("corner-marks")?.css),
      serializeManifestCssTree(itemsByName.get("grid")?.css),
    ].join("\n")

    expect(
      validateInstalledConsumerCss(combinedGridCss, {
        requiredCssRules: gridFixture!.requiredCssRules,
      }),
    ).toEqual([])

    const verticalStroke =
      ':where([data-slot="grid-guide"][data-axis="vertical"])::before'
    const missingVerticalDashDotCss = combinedGridCss.replaceAll(
      verticalStroke,
      ".missing::before",
    )
    expect(
      validateInstalledConsumerCss(missingVerticalDashDotCss, {
        requiredCssRules: gridFixture!.requiredCssRules,
      }),
    ).toEqual(
      expect.arrayContaining([
        expect.stringMatching(
          /missing required selector.*data-axis="vertical".*@container style\(--_g-style: dash-dot\)/i,
        ),
      ]),
    )

    const duplicatedDashDotCss = `${combinedGridCss}\n@layer components { @container style(--_g-style: dash-dot) { ${verticalStroke} { border-inline-start: none; } } }\n`
    expect(
      validateInstalledConsumerCss(duplicatedDashDotCss, {
        requiredCssRules: gridFixture!.requiredCssRules,
      }),
    ).toEqual(
      expect.arrayContaining([
        expect.stringMatching(
          /duplicate rule.*data-axis="vertical".*@container style\(--_g-style: dash-dot\)/i,
        ),
      ]),
    )

    const directCommaRule = [
      {
        atRules: ["@container style(--flag: on)"],
        selector: ".alpha::before, .beta::before",
        declarations: { opacity: "0" },
      },
    ]
    expect(
      validateInstalledConsumerCss(
        `@container style(--flag: on) { .alpha::before, .beta::before { opacity: 0; } }`,
        { requiredCssRules: directCommaRule },
      ),
    ).toEqual([])
    expect(
      validateInstalledConsumerCss(
        `@container style(--flag: on) { .alpha::before { opacity: 0; } }`,
        { requiredCssRules: directCommaRule },
      ),
    ).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/missing required selector "\.beta::before"/i),
      ]),
    )
  })

  it("allows expected host/extended UI basename coexistence while rejecting duplicate layout or nested extended copies", () => {
    const registryObj = assembleRegistryObject()
    const facetedCoexistence = collectAllowedHostExtendedBasenames(
      ["faceted-filter"],
      registryObj,
    )
    expect([...facetedCoexistence]).toEqual(["checkbox.tsx"])

    const layoutCoexistence = collectAllowedHostExtendedBasenames(
      ["corner-marks", "container", "grid"],
      registryObj,
    )
    expect([...layoutCoexistence]).toEqual([])

    // Standard @/ alias: stock ui/checkbox.tsx + ui/shadcn-extended/checkbox.tsx coexist cleanly.
    const standardUiDir = "/tmp/fixture-std/src/components/ui"
    const standardIndexed = indexInstalledFilesByBasename({
      installedFiles: [
        "/tmp/fixture-std/src/index.css",
        `${standardUiDir}/checkbox.tsx`,
        `${standardUiDir}/shadcn-extended/checkbox.tsx`,
        `${standardUiDir}/shadcn-extended/faceted-filter.tsx`,
      ],
      uiDir: standardUiDir,
      itemLabel: "faceted-filter",
      allowedHostExtendedBasenames: facetedCoexistence,
    })
    expect(standardIndexed.get("checkbox.tsx")).toEqual([
      `${standardUiDir}/checkbox.tsx`,
      `${standardUiDir}/shadcn-extended/checkbox.tsx`,
    ])

    // Custom ~/ alias: stock ui-kit/primitives/checkbox.tsx + shadcn-extended/checkbox.tsx coexist cleanly.
    const tildeUiDir = "/tmp/fixture-tilde/src/ui-kit/primitives"
    const tildeIndexed = indexInstalledFilesByBasename({
      installedFiles: [
        `${tildeUiDir}/checkbox.tsx`,
        `${tildeUiDir}/shadcn-extended/checkbox.tsx`,
      ],
      uiDir: tildeUiDir,
      itemLabel: "faceted-filter",
      allowedHostExtendedBasenames: facetedCoexistence,
    })
    expect(tildeIndexed.get("checkbox.tsx")).toEqual([
      `${tildeUiDir}/checkbox.tsx`,
      `${tildeUiDir}/shadcn-extended/checkbox.tsx`,
    ])

    // True duplicate layout file inside shadcn-extended/ subdirectories still fails loud.
    expect(() =>
      indexInstalledFilesByBasename({
        installedFiles: [
          `${standardUiDir}/shadcn-extended/corner-marks.tsx`,
          `${standardUiDir}/shadcn-extended/layout/corner-marks.tsx`,
        ],
        uiDir: standardUiDir,
        itemLabel: "corner-marks + container + grid",
        allowedHostExtendedBasenames: layoutCoexistence,
      }),
    ).toThrow(/created duplicate file copies for "corner-marks\.tsx"/)

    // Unexpected stock + extended duplicate for a non-coexisting layout file fails loud.
    expect(() =>
      indexInstalledFilesByBasename({
        installedFiles: [
          `${standardUiDir}/corner-marks.tsx`,
          `${standardUiDir}/shadcn-extended/corner-marks.tsx`,
        ],
        uiDir: standardUiDir,
        itemLabel: "grid",
        allowedHostExtendedBasenames: layoutCoexistence,
      }),
    ).toThrow(/created duplicate file copies for "corner-marks\.tsx"/)

    // Duplicate copies inside shadcn-extended/ fail even for an allowed coexistence basename.
    expect(() =>
      indexInstalledFilesByBasename({
        installedFiles: [
          `${standardUiDir}/shadcn-extended/checkbox.tsx`,
          `${standardUiDir}/shadcn-extended/controls/checkbox.tsx`,
        ],
        uiDir: standardUiDir,
        itemLabel: "faceted-filter",
        allowedHostExtendedBasenames: facetedCoexistence,
      }),
    ).toThrow(/created duplicate file copies for "checkbox\.tsx"/)

    // A third unexpected copy fails even when stock + extended copies are both present.
    expect(() =>
      indexInstalledFilesByBasename({
        installedFiles: [
          `${standardUiDir}/checkbox.tsx`,
          `${standardUiDir}/shadcn-extended/checkbox.tsx`,
          `${standardUiDir}/shadcn-extended/controls/checkbox.tsx`,
        ],
        uiDir: standardUiDir,
        itemLabel: "faceted-filter",
        allowedHostExtendedBasenames: facetedCoexistence,
      }),
    ).toThrow(/created duplicate file copies for "checkbox\.tsx"/)
  })
})
