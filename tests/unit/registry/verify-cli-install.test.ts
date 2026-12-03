import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import ts from "typescript"
import { describe, expect, it } from "vitest"

import * as NavbarPublicExports from "@/components/ui/navbar"
import * as ResponsiveNavMenuPublicExports from "@/components/ui/responsive-navigation-menu"

import { assembleRegistryObject } from "../../../scripts/build-registry.mjs"
import {
  loadBuiltRegistryItemsMap,
  validateCapabilityIsolation,
} from "../../../scripts/lib/capability-isolation.mjs"
import {
  PRECUSTOMIZED_HOST_PRIMITIVES,
  ZERO_DEP_BAR_HOOK_SPECS,
  buildIsolatedCapabilityFixtures,
  buildNavbarNavigationMenuSmokeSource,
  buildNavbarSmokeSource,
  collectTargetRegistryItems,
  createFixtureConfig,
  findUnrewrittenAliasImports,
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
  })

  it("loads built flat JSON artifacts with loopback URLs and throws on capability-isolation violations", () => {
    const tmpDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "shadcn-extended-built-isolation-"),
    )
    try {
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
      expect(() => verifyBuiltCapabilityIsolation(tmpDir)).not.toThrow()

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

      expect(() => verifyBuiltCapabilityIsolation(tmpDir)).toThrow(/drawer/i)
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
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
    const tmpDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "shadcn-extended-alias-scan-"),
    )
    try {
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
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })

  it("serves built flat registry JSON on an ephemeral 127.0.0.1 loopback server and returns 404 for unknown paths", async () => {
    const tmpDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "shadcn-extended-loopback-"),
    )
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
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })

  it("scaffolds sentinels for every pre-customized host primitive", () => {
    const tmpDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "shadcn-extended-precustom-"),
    )
    try {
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
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })

  it("plans t2 vs multi-style isolated capability fixtures for ZERO_DEP_BAR_HOOK_SPECS, isolated navbar, and combined navbar + responsive-navigation-menu without @/ leaks", () => {
    expect(ZERO_DEP_BAR_HOOK_SPECS.map((spec) => spec.itemName)).toEqual([
      "use-scroll-state",
      "use-nav-indicator",
      "use-virtual-keyboard",
    ])

    const targets = {
      overlays: ["navbar", "responsive-navigation-menu"],
      hooks: ["use-nav-indicator", "use-scroll-state", "use-virtual-keyboard"],
      demos: ["navbar-demo", "responsive-navigation-menu-demo"],
      allTargetNames: [
        "navbar",
        "responsive-navigation-menu",
        "use-nav-indicator",
        "use-scroll-state",
        "use-virtual-keyboard",
        "navbar-demo",
        "responsive-navigation-menu-demo",
      ],
    }

    const t2Fixtures = buildIsolatedCapabilityFixtures({
      targets,
      mode: "t2",
    })

    // Zero-dep bar hooks: standard & tilde for use-scroll-state, use-nav-indicator, and use-virtual-keyboard
    for (const aliasMode of ["standard", "tilde"] as const) {
      const vkFixture = t2Fixtures.find(
        (f) => f.name === `use-virtual-keyboard-${aliasMode}`,
      )
      expect(vkFixture).toBeDefined()
      expect(vkFixture?.includeBaseShadcnDeps).toBe(false)
      expect(vkFixture?.requiredBasenames).toEqual([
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
          "navbar-parts.tsx",
          "bar-axis-engine.ts",
          "bar-backdrop.ts",
          "bar-hiding.ts",
          "bar-scroll-padding.ts",
          "navbar-handle.ts",
          "use-bar-focus-guard.ts",
          "keyboard-shortcut-store.ts",
          "responsive-engine.ts",
          "media-query-store.ts",
          "use-responsive-surface.ts",
          "use-scroll-state.ts",
          "scroll-state-store.ts",
          "bar-retraction-lock-context.ts",
          "use-nav-indicator.ts",
          "nav-indicator-engine.ts",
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
      buildIsolatedCapabilityFixtures({ targets: emptyTargets, mode: "t2" }),
    ).toEqual([])

    const multiStyleFixtures = buildIsolatedCapabilityFixtures({
      targets,
      mode: "multi-style",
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
})
