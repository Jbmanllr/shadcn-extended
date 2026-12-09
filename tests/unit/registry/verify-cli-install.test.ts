import fs from "node:fs"
import path from "node:path"
import ts from "typescript"
import { describe, expect, it } from "vitest"

import * as DateTimePickerPublicExports from "@/components/ui/date-time-picker"
import * as NavbarPublicExports from "@/components/ui/navbar"
import * as ResponsiveDateTimePickerPublicExports from "@/components/ui/responsive-date-time-picker"
import * as ResponsiveNavMenuPublicExports from "@/components/ui/responsive-navigation-menu"
import * as ResponsiveTimePickerPublicExports from "@/components/ui/responsive-time-picker"
import * as TimePickerPublicExports from "@/components/ui/time-picker"
import * as TimeRangePickerPublicExports from "@/components/ui/time-range-picker"
import * as DateTimeHelpersPublicExports from "@shadcn-extended/time/dst"

import { withTempDir } from "../../setup/registry-test-helpers"
import { assembleRegistryObject } from "../../../scripts/build-registry.mjs"
import {
  loadBuiltRegistryItemsMap,
  validateCapabilityIsolation,
} from "../../../scripts/lib/capability-isolation.mjs"
import { ROOT_DIR } from "../../../scripts/lib/registry-scan.mjs"
import {
  PRECUSTOMIZED_HOST_PRIMITIVES,
  ZERO_DEP_BAR_HOOK_SPECS,
  buildDateTimePickerSmokeSource,
  buildIsolatedCapabilityFixtures,
  buildNavbarNavigationMenuSmokeSource,
  buildNavbarSmokeSource,
  buildResponsiveDateTimePickerSmokeSource,
  buildResponsiveTimePickerSmokeSource,
  buildTimePickerSmokeSource,
  buildTimeRangePickerSmokeSource,
  collectTargetRegistryItems,
  createFixtureConfig,
  ensureAndPackTimePackage,
  findUnrewrittenAliasImports,
  injectLocalTimePackageIntoBuiltRegistry,
  parseVerifyCliArgs,
  scaffoldPrecustomizedHostPrimitives,
  startLoopbackRegistryServer,
  verifyBuiltCapabilityIsolation,
} from "../../../scripts/verify-cli-install.mjs"

describe("verify-cli-install helpers", () => {
  it("classifies, sorts, and filters target registry items while excluding internal shared modules", () => {
    const syntheticRegistry = {
      items: [
        { name: "responsive-sheet", type: "registry:ui", meta: { tier: 1 } },
        { name: "responsive-dialog", type: "registry:ui", meta: { tier: 1 } },
        { name: "responsive-overlay", type: "registry:ui", meta: { tier: 1 } },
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
          name: "responsive-dialog-demo",
          type: "registry:component",
          meta: { tier: 1 },
        },
      ],
    }

    const allTargets = collectTargetRegistryItems(syntheticRegistry)
    expect(allTargets.overlays).toEqual([
      "navbar",
      "responsive-dialog",
      "responsive-sheet",
    ])
    expect(allTargets.hooks).toEqual([
      "use-responsive-surface",
      "use-scroll-state",
      "use-virtual-keyboard",
    ])
    expect(allTargets.demos).toEqual(["navbar-demo", "responsive-dialog-demo"])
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
  })

  it("derives PRECUSTOMIZED_HOST_PRIMITIVES from every bare shadcn host dependency plus command", () => {
    const registry = assembleRegistryObject()
    const itemNames = new Set(registry.items.map((item) => String(item.name)))
    const expectedHosts = new Set<string>(["command"])

    for (const item of registry.items) {
      if (
        item.type !== "registry:ui" ||
        !Array.isArray(item.registryDependencies)
      ) {
        continue
      }
      for (const dep of item.registryDependencies) {
        if (
          typeof dep === "string" &&
          !dep.includes("/") &&
          !itemNames.has(dep)
        ) {
          expectedHosts.add(dep)
        }
      }
    }

    expect(PRECUSTOMIZED_HOST_PRIMITIVES).toEqual(
      Array.from(expectedHosts).sort((a, b) => a.localeCompare(b, "en")),
    )
    expect(PRECUSTOMIZED_HOST_PRIMITIVES).toContain("tabs")
  })

  it("loads built flat JSON artifacts with loopback URLs, enforces strictRuleKeys by default, and throws on capability-isolation violations", () => {
    withTempDir("shadcn-extended-built-isolation-", (tmpDir) => {
      fs.writeFileSync(
        path.join(tmpDir, "hybrid-tooltip.json"),
        JSON.stringify({
          name: "hybrid-tooltip",
          dependencies: ["@base-ui/react", "cn"],
          registryDependencies: [
            "tooltip",
            "popover",
            "http://127.0.0.1:4321/r/use-input-capability.json",
          ],
          files: [],
        }),
        "utf8",
      )
      fs.writeFileSync(
        path.join(tmpDir, "use-input-capability.json"),
        JSON.stringify({
          name: "use-input-capability",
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
          name: "input-capability-context",
          dependencies: [],
          registryDependencies: [],
          files: [],
        }),
        "utf8",
      )

      const builtMap = loadBuiltRegistryItemsMap(tmpDir)
      expect(validateCapabilityIsolation(builtMap)).toEqual([])
      // Default strictRuleKeys: true fails when expected catalog items are missing from builtDir.
      expect(() => verifyBuiltCapabilityIsolation(tmpDir)).toThrow(
        /unknown registry item/i,
      )
      expect(() =>
        verifyBuiltCapabilityIsolation(tmpDir, { strictRuleKeys: false }),
      ).not.toThrow()

      // Poison hybrid-tooltip with forbidden drawer dependency
      fs.writeFileSync(
        path.join(tmpDir, "hybrid-tooltip.json"),
        JSON.stringify({
          name: "hybrid-tooltip",
          dependencies: ["@base-ui/react", "cn"],
          registryDependencies: ["tooltip", "popover", "drawer"],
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
      const sentinels = scaffoldPrecustomizedHostPrimitives(uiDir)

      for (const primitive of PRECUSTOMIZED_HOST_PRIMITIVES) {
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

  it("plans t2 vs multi-style isolated capability fixtures for ZERO_DEP_BAR_HOOK_SPECS, isolated navbar, and combined navbar + responsive-navigation-menu without @/ leaks", () => {
    expect(ZERO_DEP_BAR_HOOK_SPECS.map((spec) => spec.itemName)).toEqual([
      "use-scroll-state",
      "use-nav-indicator",
      "use-virtual-keyboard",
    ])

    const targets = {
      overlays: ["navbar", "responsive-navigation-menu", "scroll-progress"],
      hooks: ["use-nav-indicator", "use-scroll-state", "use-virtual-keyboard"],
      demos: [
        "navbar-demo",
        "responsive-navigation-menu-demo",
        "scroll-progress-demo",
      ],
      allTargetNames: [
        "navbar",
        "responsive-navigation-menu",
        "scroll-progress",
        "use-nav-indicator",
        "use-scroll-state",
        "use-virtual-keyboard",
        "navbar-demo",
        "responsive-navigation-menu-demo",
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
          "responsive-action-bar.tsx",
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
          "responsive-navigation-menu.tsx",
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

    // Combined navbar + responsive-navigation-menu across T2 (base-nova standard/tilde + base-vega standard)
    for (const expectedCombinedName of [
      "navbar-nav-menu-base-nova-standard",
      "navbar-nav-menu-base-nova-tilde",
      "navbar-nav-menu-base-vega-standard",
    ]) {
      const combined = t2Fixtures.find((f) => f.name === expectedCombinedName)
      expect(combined, `Missing ${expectedCombinedName}`).toBeDefined()
      expect(combined?.itemNames).toEqual([
        "navbar",
        "responsive-navigation-menu",
      ])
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
      expect(fixture.itemNames).toEqual([
        "navbar",
        "responsive-navigation-menu",
      ])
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

    const combinedSmoke = buildNavbarNavigationMenuSmokeSource(tildeConfig)
    expect(combinedSmoke).toContain(`from "${tildeConfig.aliases.ui}/navbar"`)
    expect(combinedSmoke).toContain(
      `from "${tildeConfig.aliases.ui}/responsive-navigation-menu"`,
    )
    expect(combinedSmoke).not.toContain("@/")
    expect(ResponsiveNavMenuPublicExports).toHaveProperty(
      "ResponsiveNavigationMenu",
    )

    for (const source of [navbarSmoke, combinedSmoke]) {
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
        "responsive-time-picker",
        "date-time-picker",
        "responsive-date-time-picker",
      ],
      hooks: [],
      demos: [],
      allTargetNames: [
        "time-picker",
        "time-range-picker",
        "responsive-time-picker",
        "date-time-picker",
        "responsive-date-time-picker",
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

    // T3 multi-style: responsive-time-picker & responsive-date-time-picker (base-vega)
    const t3Fixtures = buildIsolatedCapabilityFixtures({
      targets: pickerTargets,
      mode: "multi-style",
      tier: 2,
    })
    const rtp = t3Fixtures.find(
      (f) => f.name === "responsive-time-picker-multi-style-base-vega",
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
      (f) => f.name === "responsive-date-time-picker-multi-style-base-vega",
    )
    expect(rdtp).toBeDefined()
    expect(rdtp?.style).toBe("base-vega")
    expect(rdtp?.requiredBasenames).toEqual(
      expect.arrayContaining([
        "responsive-date-time-picker.tsx",
        "calendar-adapter.tsx",
        "calendar-date-helpers.ts",
        "responsive-picker-shell.tsx",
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

    const rtpSmoke = buildResponsiveTimePickerSmokeSource(tildeConfig)
    expect(rtpSmoke).toContain(
      `from "${tildeConfig.aliases.ui}/responsive-time-picker"`,
    )
    expect(rtpSmoke).not.toContain("@/")
    for (const sym of [
      "ResponsiveTimePicker",
      "ResponsiveTimePickerColumns",
      "ResponsiveTimePickerList",
      "ResponsiveTimePickerInput",
    ]) {
      expect(rtpSmoke).toContain(sym)
      expect(ResponsiveTimePickerPublicExports).toHaveProperty(sym)
    }

    const dtpSmoke = buildDateTimePickerSmokeSource(tildeConfig)
    expect(dtpSmoke).toContain(
      `from "${tildeConfig.aliases.ui}/date-time-picker"`,
    )
    expect(dtpSmoke).toContain(`from "@shadcn-extended/time/dst"`)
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

    const rdtpSmoke = buildResponsiveDateTimePickerSmokeSource(tildeConfig)
    expect(rdtpSmoke).toContain(
      `from "${tildeConfig.aliases.ui}/responsive-date-time-picker"`,
    )
    expect(rdtpSmoke).not.toContain("@/")
    for (const sym of [
      "ResponsiveDateTimePicker",
      "ResponsiveDateTimePickerTabs",
      "ResponsiveDateTimePickerCalendar",
      "ResponsiveDateTimePickerTimeColumns",
    ]) {
      expect(rdtpSmoke).toContain(sym)
      expect(ResponsiveDateTimePickerPublicExports).toHaveProperty(sym)
    }
    expect(rdtpSmoke).toContain(
      `import { resolveWallDateTime } from "@shadcn-extended/time/dst"`,
    )
    expect(ResponsiveDateTimePickerPublicExports).not.toHaveProperty(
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

  it("plans isolated CLI capability fixtures for responsive-combobox and responsive-hover-card", () => {
    const targets = collectTargetRegistryItems(assembleRegistryObject())
    const fixtures = buildIsolatedCapabilityFixtures({
      targets,
      mode: "t2",
      authoredBasenames: [
        "responsive-hover-card.tsx",
        "responsive-overlay.tsx",
      ],
    })

    const comboboxFixture = fixtures.find(
      (f) => f.name === "responsive-combobox",
    )
    expect(comboboxFixture).toBeDefined()
    expect(comboboxFixture?.requiredBasenames).toEqual(
      expect.arrayContaining([
        "responsive-combobox.tsx",
        "responsive-combobox-core.tsx",
      ]),
    )
    expect(comboboxFixture?.forbiddenBasenames).toEqual(
      expect.arrayContaining([
        "combobox.tsx",
        "responsive-action-sheet.tsx",
        "responsive-command.tsx",
        "use-async-facet-items.ts",
        "use-virtual-facet-list.ts",
        "dropdown-menu.tsx",
      ]),
    )

    const hoverCardFixture = fixtures.find(
      (f) => f.name === "responsive-hover-card",
    )
    expect(hoverCardFixture).toBeDefined()
    expect(hoverCardFixture?.requiredBasenames).toEqual(
      expect.arrayContaining([
        "responsive-hover-card.tsx",
        "responsive-overlay.tsx",
      ]),
    )
    expect(hoverCardFixture?.forbiddenBasenames).toEqual(
      expect.arrayContaining([
        "responsive-action-sheet.tsx",
        "responsive-command.tsx",
        "tooltip.tsx",
        "dropdown-menu.tsx",
      ]),
    )
    expect(hoverCardFixture?.forbidPackageJsonDeps).toEqual(
      expect.arrayContaining(["lucide-react", "vaul"]),
    )
    expect(hoverCardFixture?.installHostIconLibraryForTypecheck).toBe(true)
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
            (name) => name !== "responsive-combobox",
          ),
        },
        mode: "t2",
        registryObj,
      }),
    ).toThrow(/responsive-combobox/)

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
            (name) => name !== "responsive-time-picker",
          ),
        },
        mode: "multi-style",
        registryObj,
      }),
    ).toThrow(/responsive-time-picker/)

    // Tiered selection scopes fixtures cleanly without throwing on other-tier items.
    expect(
      buildIsolatedCapabilityFixtures({
        targets: allTargets,
        mode: "t2",
        tier: 1,
        registryObj,
      }),
    ).toEqual([])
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
    expect(tier2T2FromAll.some((f) => f.name === "responsive-combobox")).toBe(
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
      "navbar-nav-menu-multi-style-base-nova",
      "navbar-nav-menu-multi-style-base-vega",
    ])
  })

  it("packs @shadcn-extended/time offline into a temp .tgz (rebuilding when dist exports are missing or stale) and rewrites built registry dependencies to file:<tgz>", async () => {
    await withTempDir("verify-cli-time-pack-real-", async (packDir) => {
      const packed = await ensureAndPackTimePackage(packDir)
      expect(packed.packageName).toBe("@shadcn-extended/time")
      expect(packed.version).toBe("0.1.0")
      expect(packed.expectedSpecifier).toBe("@shadcn-extended/time@^0.1.0")
      expect(fs.existsSync(packed.tarballPath)).toBe(true)
      expect(packed.tarballPath.endsWith(".tgz")).toBe(true)
      expect(packed.fileSpecifier).toMatch(
        /^@shadcn-extended\/time@file:.*\.tgz$/,
      )

      await withTempDir("verify-cli-time-built-", async (builtDir) => {
        const timePickerBasePath = path.join(builtDir, "time-picker-base.json")
        const navbarPath = path.join(builtDir, "navbar.json")
        fs.writeFileSync(
          timePickerBasePath,
          JSON.stringify({
            name: "time-picker-base",
            dependencies: ["@base-ui/react", "@shadcn-extended/time@^0.1.0"],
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
            dependencies: ["@shadcn-extended/time@^0.2.0"],
          }),
          "utf8",
        )
        expect(() =>
          injectLocalTimePackageIntoBuiltRegistry(builtDir, packed),
        ).toThrow(/expected "@shadcn-extended\/time@\^0\.1\.0"/)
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
          name: "@shadcn-extended/time",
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
              path.join(fakePackDir, "shadcn-extended-time-0.1.0.tgz"),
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
          args: ["--filter", "@shadcn-extended/time", "build"],
        },
        {
          command: "pnpm",
          args: [
            "--filter",
            "@shadcn-extended/time",
            "pack",
            "--pack-destination",
            fakePackDir,
          ],
        },
      ])
      expect(result.tarballPath).toBe(
        path.join(fakePackDir, "shadcn-extended-time-0.1.0.tgz"),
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
          name: "@shadcn-extended/time",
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
                path.join(fakePackDir, "shadcn-extended-time-0.1.0.tgz"),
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
          "@shadcn-extended/time",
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
          ["--filter", "@shadcn-extended/time", "build"],
          [
            "--filter",
            "@shadcn-extended/time",
            "pack",
            "--pack-destination",
            fakePackDir,
          ],
        ])
        fs.utimesSync(touchedPath, tOld, tOld)
      }
    })
  })
})
