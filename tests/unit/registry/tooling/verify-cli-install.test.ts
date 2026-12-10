import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"
import ts from "typescript"
import { describe, expect, it } from "vitest"

import * as DateTimePickerPublicExports from "@/components/ui/date-time-picker"
import * as MenuListPublicExports from "@/components/ui/menu-list"
import * as NavListPublicExports from "@/components/ui/nav-list"
import * as NavbarPublicExports from "@/components/ui/navbar"
import * as AdaptiveDateTimePickerPublicExports from "@/components/ui/adaptive-date-time-picker"
import * as AdaptiveTimePickerPublicExports from "@/components/ui/adaptive-time-picker"
import * as TimePickerPublicExports from "@/components/ui/time-picker"
import * as TimeRangePickerPublicExports from "@/components/ui/time-range-picker"
import * as DateTimeHelpersPublicExports from "@systheme/time/dst"

import { withTempDir } from "../../../setup/registry-test-helpers"
import { assembleRegistryObject } from "../../../../scripts/build-registry.mjs"
import {
  loadBuiltRegistryItemsMap,
  validateCapabilityIsolation,
} from "../../../../scripts/lib/capability-isolation.mjs"
import { ROOT_DIR } from "../../../../scripts/lib/registry-scan.mjs"
import {
  buildDateTimePickerSmokeSource,
  buildIsolatedCapabilityFixtures,
  buildMenuListSmokeSource,
  buildNavbarNavListSmokeSource,
  buildNavbarSmokeSource,
  buildNavListSmokeSource,
  buildAdaptiveDateTimePickerSmokeSource,
  buildAdaptiveTimePickerSmokeSource,
  buildTimePickerSmokeSource,
  buildTimeRangePickerSmokeSource,
  collectPrecustomizedHostPrimitives,
  collectTargetRegistryItems,
  createFixtureConfig,
  ensureAndPackTimePackage,
  findForbiddenInstalledPackages,
  findUnrewrittenAliasImports,
  getZeroDepBarHookSpecs,
  injectLocalTimePackageIntoBuiltRegistry,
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
        { name: "adaptive-sheet", type: "registry:ui", meta: { tier: 1 } },
        { name: "adaptive-dialog", type: "registry:ui", meta: { tier: 1 } },
        { name: "drawer-surface", type: "registry:ui", meta: { tier: 1 } },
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
          name: "adaptive-dialog-demo",
          type: "registry:component",
          meta: { tier: 1 },
        },
      ],
    }

    const allTargets = collectTargetRegistryItems(syntheticRegistry)
    expect(allTargets.overlays).toEqual([
      "adaptive-dialog",
      "adaptive-sheet",
      "navbar",
    ])
    expect(allTargets.hooks).toEqual([
      "use-responsive-surface",
      "use-scroll-state",
      "use-virtual-keyboard",
    ])
    expect(allTargets.demos).toEqual(["adaptive-dialog-demo", "navbar-demo"])
    expect(allTargets.allTargetNames).toEqual([
      ...allTargets.overlays,
      ...allTargets.hooks,
      ...allTargets.demos,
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

    expect(parseVerifyCliArgs([])).toEqual({ mode: "t2", tier: undefined })
    expect(parseVerifyCliArgs(["--multi-style", "--tier", "3"])).toEqual({
      mode: "multi-style",
      tier: 3,
    })
    expect(parseVerifyCliArgs(["--tier=3"])).toEqual({
      mode: "t2",
      tier: 3,
    })

    // Strict argument validation (astra:F39)
    expect(() => parseVerifyCliArgs(["--tier=2x"])).toThrow(/tier/i)
    expect(() => parseVerifyCliArgs(["--tier"])).toThrow(/tier/i)
    expect(() => parseVerifyCliArgs(["--tier", ""])).toThrow(/tier/i)
    expect(() => parseVerifyCliArgs(["--tier", "--multi-style"])).toThrow(
      /tier/i,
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
    expect(allPrimitives).toContain("tabs")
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
    withTempDir("systheme-built-isolation-", (tmpDir) => {
      fs.writeFileSync(
        path.join(tmpDir, "registry.json"),
        JSON.stringify({
          $schema: "https://ui.shadcn.com/schema/registry.json",
          name: "systheme",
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
    withTempDir("systheme-alias-scan-", (tmpDir) => {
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
    await withTempDir("systheme-loopback-", async (tmpDir) => {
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
    withTempDir("systheme-precustom-", (tmpDir) => {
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

  it("plans t2 vs multi-style isolated capability fixtures for ZERO_DEP_BAR_HOOK_SPECS, isolated menu-list/nav-list/navbar, and combined navbar + nav-list without @/ leaks", () => {
    expect(getZeroDepBarHookSpecs().map((spec) => spec.itemName)).toEqual([
      "use-scroll-state",
      "use-nav-indicator",
      "use-virtual-keyboard",
    ])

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
      targets,
      mode: "t2",
      tier: 3,
    })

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
          "adaptive-action-bar.tsx",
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
          "responsive-overlay.tsx",
          "responsive-action-sheet.tsx",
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
          "responsive-overlay.tsx",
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
      expect(combined?.itemNames).toEqual(["navbar", "nav-list"])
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
        targets: emptyTargets,
        mode: "t2",
        tier: 1,
      }),
    ).toEqual([])

    const multiStyleFixtures = buildIsolatedCapabilityFixtures({
      targets,
      mode: "multi-style",
      tier: 3,
    })
    expect(multiStyleFixtures.map((f) => f.style)).toEqual([
      "base-nova",
      "base-vega",
    ])
    for (const fixture of multiStyleFixtures) {
      expect(fixture.itemNames).toEqual(["navbar", "nav-list"])
      expect(fixture.forbiddenBasenames).toEqual(
        expect.arrayContaining(["use-input-capability.ts", "sidebar.tsx"]),
      )
    }

    const tildeConfig = createFixtureConfig({
      style: "base-vega",
      aliasMode: "tilde",
    }).componentsJson
    const navbarSmoke = buildNavbarSmokeSource(tildeConfig)
    expect(navbarSmoke).toContain(`from "${tildeConfig.aliases.ui}/navbar"`)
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
      `from "${tildeConfig.aliases.ui}/menu-list"`,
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
    expect(navListSmoke).toContain(`from "${tildeConfig.aliases.ui}/nav-list"`)
    expect(navListSmoke).not.toContain("@/")
    for (const requiredSymbol of ["NavList", "NavSection", "NavLink"]) {
      expect(navListSmoke).toContain(requiredSymbol)
      expect(NavListPublicExports).toHaveProperty(requiredSymbol)
    }

    const combinedSmoke = buildNavbarNavListSmokeSource(tildeConfig)
    expect(combinedSmoke).toContain(`from "${tildeConfig.aliases.ui}/navbar"`)
    expect(combinedSmoke).toContain(`from "${tildeConfig.aliases.ui}/nav-list"`)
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

    const pickerTargets = {
      overlays: [
        "time-picker",
        "time-range-picker",
        "adaptive-time-picker",
        "date-time-picker",
        "adaptive-date-time-picker",
      ],
      hooks: [],
      demos: [],
      allTargetNames: [
        "time-picker",
        "time-range-picker",
        "adaptive-time-picker",
        "date-time-picker",
        "adaptive-date-time-picker",
      ],
    }

    const t2Fixtures = buildIsolatedCapabilityFixtures({
      targets: pickerTargets,
      mode: "t2",
      tier: 2,
    })

    // Spec 1: time-picker (base-nova @/ and ~/)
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
          "picker-roving-navigation.ts",
          "react-utils.ts",
          "selection-commit.tsx",
        ]),
      )
      expect(tp?.forbiddenBasenames).toEqual(
        expect.arrayContaining([
          "tabs.tsx",
          "picker-tabs.tsx",
          "drawer.tsx",
          "sheet.tsx",
          "responsive-overlay.tsx",
          "responsive-picker-shell.tsx",
          "calendar.tsx",
          "date-picker-base.tsx",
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
        "picker-tabs.tsx",
        "tabs.tsx",
      ]),
    )
    expect(trp?.forbiddenBasenames).toEqual(
      expect.arrayContaining([
        "drawer.tsx",
        "sheet.tsx",
        "responsive-overlay.tsx",
        "responsive-picker-shell.tsx",
        "calendar.tsx",
        "date-picker-base.tsx",
      ]),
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
          "calendar-date-helpers.ts",
          "picker-shell.tsx",
          "time-picker-base.tsx",
          "picker-roving-navigation.ts",
          "react-utils.ts",
          "selection-commit.tsx",
        ]),
      )
      expect(dtp?.forbiddenBasenames).toEqual(
        expect.arrayContaining([
          "drawer.tsx",
          "sheet.tsx",
          "responsive-overlay.tsx",
          "responsive-picker-shell.tsx",
          "date-picker-base.tsx",
          "picker-tabs.tsx",
          "tabs.tsx",
          "use-input-capability.ts",
        ]),
      )
    }

    // T3 multi-style: adaptive-time-picker & adaptive-date-time-picker (base-vega)
    const t3Fixtures = buildIsolatedCapabilityFixtures({
      targets: pickerTargets,
      mode: "multi-style",
      tier: 2,
    })
    const rtp = t3Fixtures.find(
      (f) => f.name === "adaptive-time-picker-multi-style-base-vega",
    )
    expect(rtp).toBeDefined()
    expect(rtp?.style).toBe("base-vega")
    expect(rtp?.forbiddenBasenames).toEqual(
      expect.arrayContaining([
        "tabs.tsx",
        "picker-tabs.tsx",
        "calendar.tsx",
        "date-picker-base.tsx",
        "use-input-capability.ts",
      ]),
    )
    expect(rtp?.forbidPackageJsonDeps).toEqual(
      expect.arrayContaining(["date-fns", "react-day-picker"]),
    )

    const rdtp = t3Fixtures.find(
      (f) => f.name === "adaptive-date-time-picker-multi-style-base-vega",
    )
    expect(rdtp).toBeDefined()
    expect(rdtp?.style).toBe("base-vega")
    expect(rdtp?.requiredBasenames).toEqual(
      expect.arrayContaining([
        "adaptive-date-time-picker.tsx",
        "calendar-adapter.tsx",
        "calendar-date-helpers.ts",
        "picker-shell.tsx",
        "drawer-surface.tsx",
        "picker-tabs.tsx",
        "tabs.tsx",
      ]),
    )
    expect(rdtp?.forbiddenBasenames).toEqual(
      expect.arrayContaining([
        "date-picker-base.tsx",
        "use-input-capability.ts",
      ]),
    )

    // Verify all 5 picker consumer smoke sources under custom ~/ aliases and real public exports
    const tildeConfig = createFixtureConfig({
      style: "base-vega",
      aliasMode: "tilde",
    }).componentsJson

    const tpSmoke = buildTimePickerSmokeSource(tildeConfig)
    expect(tpSmoke).toContain(`from "${tildeConfig.aliases.ui}/time-picker"`)
    expect(tpSmoke).not.toContain("@/")
    for (const sym of [
      "TimePicker",
      "TimePickerContent",
      "TimePickerPanel",
      "TimePickerColumns",
      "TimePickerInput",
      "TimePickerList",
      "TimePickerSlots",
    ]) {
      expect(tpSmoke).toContain(sym)
      expect(TimePickerPublicExports).toHaveProperty(sym)
    }

    const trpSmoke = buildTimeRangePickerSmokeSource(tildeConfig)
    expect(trpSmoke).toContain(
      `from "${tildeConfig.aliases.ui}/time-range-picker"`,
    )
    expect(trpSmoke).not.toContain("@/")
    for (const sym of [
      "TimeRangePicker",
      "TimeRangePickerTabs",
      "TimeRangePickerDuration",
      "TimeRangePickerDurationPreset",
      "TimeRangePickerList",
    ]) {
      expect(trpSmoke).toContain(sym)
      expect(TimeRangePickerPublicExports).toHaveProperty(sym)
    }

    const rtpSmoke = buildAdaptiveTimePickerSmokeSource(tildeConfig)
    expect(rtpSmoke).toContain(
      `from "${tildeConfig.aliases.ui}/adaptive-time-picker"`,
    )
    expect(rtpSmoke).not.toContain("@/")
    for (const sym of [
      "AdaptiveTimePicker",
      "AdaptiveTimePickerColumns",
      "AdaptiveTimePickerList",
      "AdaptiveTimePickerInput",
    ]) {
      expect(rtpSmoke).toContain(sym)
      expect(AdaptiveTimePickerPublicExports).toHaveProperty(sym)
    }

    const dtpSmoke = buildDateTimePickerSmokeSource(tildeConfig)
    expect(dtpSmoke).toContain(
      `from "${tildeConfig.aliases.ui}/date-time-picker"`,
    )
    expect(dtpSmoke).toContain(`from "@systheme/time/dst"`)
    expect(dtpSmoke).not.toContain("@/")
    for (const sym of [
      "DateTimePicker",
      "DateTimePickerContent",
      "DateTimePickerPanel",
      "DateTimePickerCalendar",
      "DateTimePickerTimeColumns",
      "DateTimePickerTimeInput",
    ]) {
      expect(dtpSmoke).toContain(sym)
      expect(DateTimePickerPublicExports).toHaveProperty(sym)
    }
    expect(dtpSmoke).toContain("resolveWallDateTime")
    expect(DateTimeHelpersPublicExports).toHaveProperty("resolveWallDateTime")

    const rdtpSmoke = buildAdaptiveDateTimePickerSmokeSource(tildeConfig)
    expect(rdtpSmoke).toContain(
      `from "${tildeConfig.aliases.ui}/adaptive-date-time-picker"`,
    )
    expect(rdtpSmoke).not.toContain("@/")
    for (const sym of [
      "AdaptiveDateTimePicker",
      "AdaptiveDateTimePickerTabs",
      "AdaptiveDateTimePickerCalendar",
      "AdaptiveDateTimePickerTimeColumns",
    ]) {
      expect(rdtpSmoke).toContain(sym)
      expect(AdaptiveDateTimePickerPublicExports).toHaveProperty(sym)
    }
    expect(rdtpSmoke).toContain(
      `import { resolveWallDateTime } from "@systheme/time/dst"`,
    )
    expect(AdaptiveDateTimePickerPublicExports).not.toHaveProperty(
      "resolveWallDateTime",
    )

    for (const source of [tpSmoke, trpSmoke, rtpSmoke, dtpSmoke, rdtpSmoke]) {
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

  it("plans isolated CLI capability fixtures for adaptive-combobox and navbar", () => {
    const targets = collectTargetRegistryItems(assembleRegistryObject())
    const fixtures = buildIsolatedCapabilityFixtures({
      targets,
      mode: "t2",
    })

    const comboboxFixture = fixtures.find((f) => f.name === "adaptive-combobox")
    expect(comboboxFixture).toBeDefined()
    expect(comboboxFixture?.requiredBasenames).toEqual(
      expect.arrayContaining([
        "adaptive-combobox.tsx",
        "adaptive-combobox-core.tsx",
      ]),
    )
    expect(comboboxFixture?.forbiddenBasenames).toEqual(
      expect.arrayContaining([
        "combobox.tsx",
        "responsive-action-sheet.tsx",
        "command-panel.tsx",
        "use-async-facet-items.ts",
        "use-virtual-facet-list.ts",
        "dropdown-menu.tsx",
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

  it("enforces non-tiered isolated target completeness and filters fixtures by tier when tier is specified", () => {
    const registryObj = assembleRegistryObject()
    const allTargets = collectTargetRegistryItems(registryObj)

    // Non-tiered runs succeed on the complete assembled registry in both modes.
    const fullT2 = buildIsolatedCapabilityFixtures({
      targets: allTargets,
      mode: "t2",
      registryObj,
    })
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
          overlays: allTargets.overlays.filter(
            (name) => name !== "adaptive-combobox",
          ),
        },
        mode: "t2",
        registryObj,
      }),
    ).toThrow(/adaptive-combobox/)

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
            (name) => name !== "adaptive-time-picker",
          ),
        },
        mode: "multi-style",
        registryObj,
      }),
    ).toThrow(/adaptive-time-picker/)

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
      "menu-list-standard",
      "menu-list-tilde",
      "nav-list-standard",
      "nav-list-tilde",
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
      }),
    ).toEqual([])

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
    expect(tier2T2FromAll.some((f) => f.name === "adaptive-combobox")).toBe(
      true,
    )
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

  it("packs @systheme/time offline into a temp .tgz (rebuilding when dist exports are missing or stale) and rewrites built registry dependencies to file:<tgz>", async () => {
    await withTempDir("verify-cli-time-pack-real-", async (packDir) => {
      const packed = await ensureAndPackTimePackage(packDir)
      expect(packed.packageName).toBe("@systheme/time")
      expect(packed.version).toBe("0.1.0")
      expect(packed.expectedSpecifier).toBe("@systheme/time@^0.1.0")
      expect(fs.existsSync(packed.tarballPath)).toBe(true)
      expect(packed.tarballPath.endsWith(".tgz")).toBe(true)
      expect(packed.fileSpecifier).toMatch(/^@systheme\/time@file:.*\.tgz$/)

      await withTempDir("verify-cli-time-built-", async (builtDir) => {
        const timePickerBasePath = path.join(builtDir, "time-picker-base.json")
        const navbarPath = path.join(builtDir, "navbar.json")
        fs.writeFileSync(
          timePickerBasePath,
          JSON.stringify({
            name: "time-picker-base",
            dependencies: ["@base-ui/react", "@systheme/time@^0.1.0"],
          }),
          "utf8",
        )
        fs.writeFileSync(
          navbarPath,
          JSON.stringify({
            name: "navbar",
            dependencies: ["@base-ui/react"],
          }),
          "utf8",
        )

        const rewrittenCount = injectLocalTimePackageIntoBuiltRegistry(
          builtDir,
          packed,
        )
        expect(rewrittenCount).toBe(1)

        const rewrittenTime = JSON.parse(
          fs.readFileSync(timePickerBasePath, "utf8"),
        ) as { dependencies: string[] }
        expect(rewrittenTime.dependencies).toEqual([
          "@base-ui/react",
          packed.fileSpecifier,
        ])

        const untouchedNavbar = JSON.parse(
          fs.readFileSync(navbarPath, "utf8"),
        ) as { dependencies: string[] }
        expect(untouchedNavbar.dependencies).toEqual(["@base-ui/react"])

        // Mismatched semver specifiers fail loudly instead of silently rewriting drift
        fs.writeFileSync(
          path.join(builtDir, "bad-drift.json"),
          JSON.stringify({
            name: "bad-drift",
            dependencies: ["@systheme/time@^0.2.0"],
          }),
          "utf8",
        )
        expect(() =>
          injectLocalTimePackageIntoBuiltRegistry(builtDir, packed),
        ).toThrow(/expected "@systheme\/time@\^0\.1\.0"/)
      })
    })

    // Builds dist/ automatically when any exported artifact is missing
    await withTempDir("verify-cli-time-missing-dist-", async (fakeRoot) => {
      const fakePkgDir = path.join(fakeRoot, "packages", "time")
      const fakePackDir = path.join(fakeRoot, "pack-out")
      fs.mkdirSync(fakePkgDir, { recursive: true })
      fs.writeFileSync(
        path.join(fakePkgDir, "package.json"),
        JSON.stringify({
          name: "@systheme/time",
          version: "0.1.0",
          exports: {
            "./dst": { types: "./dist/dst.d.ts", import: "./dist/dst.js" },
          },
        }),
        "utf8",
      )

      const calls: Array<{ command: string; args: readonly string[] }> = []
      const result = await ensureAndPackTimePackage(fakePackDir, {
        rootDir: fakeRoot,
        runCommand: async (command: string, args: readonly string[]) => {
          calls.push({ command, args })
          if (args.includes("pack")) {
            fs.writeFileSync(
              path.join(fakePackDir, "systheme-time-0.1.0.tgz"),
              "fake-tgz",
              "utf8",
            )
          }
          return { status: 0, stdout: "", stderr: "" }
        },
      })

      expect(calls).toEqual([
        {
          command: "pnpm",
          args: ["--filter", "@systheme/time", "build"],
        },
        {
          command: "pnpm",
          args: [
            "--filter",
            "@systheme/time",
            "pack",
            "--pack-destination",
            fakePackDir,
          ],
        },
      ])
      expect(result.tarballPath).toBe(
        path.join(fakePackDir, "systheme-time-0.1.0.tgz"),
      )
    })

    // Skips rebuild when dist/ exports are newer than src/**, tsconfig.json, and package.json;
    // rebuilds automatically when any source/config file has mtimeMs > oldest export target mtimeMs.
    await withTempDir("verify-cli-time-freshness-", async (fakeRoot) => {
      const fakePkgDir = path.join(fakeRoot, "packages", "time")
      const fakeSrcDir = path.join(fakePkgDir, "src", "_internal")
      const fakeDistDir = path.join(fakePkgDir, "dist")
      const fakePackDir = path.join(fakeRoot, "pack-out")
      fs.mkdirSync(fakeSrcDir, { recursive: true })
      fs.mkdirSync(fakeDistDir, { recursive: true })

      const pkgJsonPath = path.join(fakePkgDir, "package.json")
      const tsconfigPath = path.join(fakePkgDir, "tsconfig.json")
      const srcDstPath = path.join(fakePkgDir, "src", "dst.ts")
      const srcCachePath = path.join(fakeSrcDir, "cache.ts")
      const distJsPath = path.join(fakeDistDir, "dst.js")
      const distDtsPath = path.join(fakeDistDir, "dst.d.ts")

      fs.writeFileSync(
        pkgJsonPath,
        JSON.stringify({
          name: "@systheme/time",
          version: "0.1.0",
          exports: {
            "./dst": { types: "./dist/dst.d.ts", import: "./dist/dst.js" },
          },
        }),
        "utf8",
      )
      fs.writeFileSync(tsconfigPath, "{}", "utf8")
      fs.writeFileSync(srcDstPath, "export const x = 1\n", "utf8")
      fs.writeFileSync(srcCachePath, "export const c = 1\n", "utf8")
      fs.writeFileSync(distJsPath, "export const x = 1\n", "utf8")
      fs.writeFileSync(distDtsPath, "export declare const x: number\n", "utf8")

      const tOld = new Date(1_700_000_000_000)
      const tDistOldest = new Date(1_700_000_010_000)
      const tDistNewer = new Date(1_700_000_020_000)
      const tStaleInput = new Date(1_700_000_015_000)

      for (const p of [pkgJsonPath, tsconfigPath, srcDstPath, srcCachePath]) {
        fs.utimesSync(p, tOld, tOld)
      }
      fs.utimesSync(distJsPath, tDistOldest, tDistOldest)
      fs.utimesSync(distDtsPath, tDistNewer, tDistNewer)

      const runFakePack = async () => {
        fs.rmSync(fakePackDir, { recursive: true, force: true })
        const calls: Array<{ command: string; args: readonly string[] }> = []
        await ensureAndPackTimePackage(fakePackDir, {
          rootDir: fakeRoot,
          runCommand: async (command: string, args: readonly string[]) => {
            calls.push({ command, args })
            if (args.includes("pack")) {
              fs.writeFileSync(
                path.join(fakePackDir, "systheme-time-0.1.0.tgz"),
                "fake-tgz",
                "utf8",
              )
            }
            return { status: 0, stdout: "", stderr: "" }
          },
        })
        return calls.map((call) => call.args)
      }

      // Warm and fresh dist/ skips build
      expect(await runFakePack()).toEqual([
        [
          "--filter",
          "@systheme/time",
          "pack",
          "--pack-destination",
          fakePackDir,
        ],
      ])

      // Any newer input (top-level src, nested src, tsconfig.json, package.json) triggers rebuild
      for (const touchedPath of [
        srcDstPath,
        srcCachePath,
        tsconfigPath,
        pkgJsonPath,
      ]) {
        fs.utimesSync(touchedPath, tStaleInput, tStaleInput)
        expect(
          await runFakePack(),
          `Expected rebuild for ${touchedPath}`,
        ).toEqual([
          ["--filter", "@systheme/time", "build"],
          [
            "--filter",
            "@systheme/time",
            "pack",
            "--pack-destination",
            fakePackDir,
          ],
        ])
        fs.utimesSync(touchedPath, tOld, tOld)
      }
    })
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
    await withTempDir("systheme-timeout-tree-", async (tmpDir) => {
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
})
