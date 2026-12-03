import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { assembleRegistryObject } from "../../../scripts/build-registry.mjs"
import {
  loadBuiltRegistryItemsMap,
  validateCapabilityIsolation,
} from "../../../scripts/lib/capability-isolation.mjs"
import {
  PRECUSTOMIZED_HOST_PRIMITIVES,
  buildIsolatedCapabilityFixtures,
  buildResponsiveHeaderNavigationMenuSmokeSource,
  buildResponsiveHeaderSmokeSource,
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
        { name: "responsive-header", type: "registry:ui", meta: { tier: 3 } },
        { name: "use-scroll-state", type: "registry:hook", meta: { tier: 3 } },
        {
          name: "use-responsive-surface",
          type: "registry:hook",
          meta: { tier: 1 },
        },
        {
          name: "responsive-header-demo",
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
      "responsive-dialog",
      "responsive-header",
      "responsive-sheet",
    ])
    expect(allTargets.hooks).toEqual([
      "use-responsive-surface",
      "use-scroll-state",
    ])
    expect(allTargets.demos).toEqual([
      "responsive-dialog-demo",
      "responsive-header-demo",
    ])
    expect(allTargets.allTargetNames).toEqual([
      ...allTargets.overlays,
      ...allTargets.hooks,
      ...allTargets.demos,
    ])

    const tier3Targets = collectTargetRegistryItems(syntheticRegistry, {
      tier: 3,
    })
    expect(tier3Targets.overlays).toEqual(["responsive-header"])
    expect(tier3Targets.hooks).toEqual(["use-scroll-state"])
    expect(tier3Targets.demos).toEqual(["responsive-header-demo"])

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

  it("plans t2 vs multi-style isolated capability fixtures and interpolates custom ~/ aliases without @/ leaks", () => {
    const targets = {
      overlays: ["responsive-header", "responsive-navigation-menu"],
      hooks: ["use-nav-indicator", "use-scroll-state"],
      demos: ["responsive-header-demo", "responsive-navigation-menu-demo"],
      allTargetNames: [
        "responsive-header",
        "responsive-navigation-menu",
        "use-nav-indicator",
        "use-scroll-state",
        "responsive-header-demo",
        "responsive-navigation-menu-demo",
      ],
    }

    const t2Fixtures = buildIsolatedCapabilityFixtures({
      targets,
      mode: "t2",
    })
    expect(t2Fixtures.some((f) => f.aliasMode === "tilde")).toBe(true)
    expect(t2Fixtures.some((f) => f.itemName === "use-scroll-state")).toBe(true)
    expect(t2Fixtures.some((f) => f.itemName === "responsive-header")).toBe(
      true,
    )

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

    const tildeConfig = createFixtureConfig({
      style: "base-vega",
      aliasMode: "tilde",
    }).componentsJson
    const headerSmoke = buildResponsiveHeaderSmokeSource(tildeConfig)
    expect(headerSmoke).toContain(
      `from "${tildeConfig.aliases.ui}/responsive-header"`,
    )
    expect(headerSmoke).not.toContain("@/")

    const combinedSmoke =
      buildResponsiveHeaderNavigationMenuSmokeSource(tildeConfig)
    expect(combinedSmoke).toContain(
      `from "${tildeConfig.aliases.ui}/responsive-header"`,
    )
    expect(combinedSmoke).toContain(
      `from "${tildeConfig.aliases.ui}/responsive-navigation-menu"`,
    )
    expect(combinedSmoke).not.toContain("@/")
  })
})
