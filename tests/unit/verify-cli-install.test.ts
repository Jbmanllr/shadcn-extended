import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { assembleRegistryObject } from "../../scripts/build-registry.mjs"
import {
  loadBuiltRegistryItemsMap,
  validateCapabilityIsolation,
} from "../../scripts/lib/capability-isolation.mjs"
import {
  collectTargetRegistryItems,
  createFixtureConfig,
  findUnrewrittenAliasImports,
  parseVerifyCliArgs,
  PRECUSTOMIZED_HOST_PRIMITIVES,
  startLoopbackRegistryServer,
} from "../../scripts/verify-cli-install.mjs"

describe("verify-cli-install helpers", () => {
  it("discovers public overlays, standalone hooks, and runnable demos deterministically", () => {
    const registry = assembleRegistryObject()
    const targets = collectTargetRegistryItems(registry)

    expect(targets.overlays).toEqual(
      expect.arrayContaining([
        "responsive-dialog",
        "responsive-dropdown-menu",
        "responsive-popover",
        "responsive-sheet",
      ]),
    )
    expect(targets.overlays).not.toContain("responsive-overlay")
    expect(targets.overlays).not.toContain("responsive-action-sheet")
    expect(targets.overlays).toEqual(
      [...targets.overlays].sort((a, b) => a.localeCompare(b, "en")),
    )

    expect(targets.hooks).toEqual([
      "use-input-capability",
      "use-responsive-surface",
    ])

    expect(targets.demos).toEqual(
      expect.arrayContaining([
        "responsive-dialog-demo",
        "responsive-dropdown-menu-demo",
        "responsive-popover-demo",
        "responsive-sheet-demo",
      ]),
    )
    expect(targets.demos).toEqual(
      [...targets.demos].sort((a, b) => a.localeCompare(b, "en")),
    )

    expect(targets.allTargetNames).toEqual([
      ...targets.overlays,
      ...targets.hooks,
      ...targets.demos,
    ])
  })

  it("supports optional --tier filtering and pre-customizes all 11 host primitives", () => {
    const registry = assembleRegistryObject()
    const tier3Targets = collectTargetRegistryItems(registry, { tier: 3 })

    expect(tier3Targets.overlays).toEqual([
      "hybrid-tooltip",
      "responsive-action-bar",
      "responsive-alert-dialog",
      "responsive-breadcrumb",
      "responsive-hover-card",
      "responsive-inspector",
      "responsive-menubar",
      "responsive-navigation-menu",
    ])
    expect(tier3Targets.hooks).toEqual([])
    expect(tier3Targets.demos).toEqual([
      "hybrid-tooltip-demo",
      "responsive-action-bar-demo",
      "responsive-alert-dialog-demo",
      "responsive-breadcrumb-demo",
      "responsive-hover-card-demo",
      "responsive-inspector-demo",
      "responsive-menubar-demo",
      "responsive-navigation-menu-demo",
    ])
    expect(tier3Targets.allTargetNames).toHaveLength(16)

    expect(parseVerifyCliArgs([])).toEqual({ mode: "t2", tier: undefined })
    expect(parseVerifyCliArgs(["--multi-style", "--tier", "3"])).toEqual({
      mode: "multi-style",
      tier: 3,
    })
    expect(parseVerifyCliArgs(["--tier=3"])).toEqual({
      mode: "t2",
      tier: 3,
    })

    expect(PRECUSTOMIZED_HOST_PRIMITIVES).toEqual(
      expect.arrayContaining([
        "tooltip",
        "popover",
        "alert-dialog",
        "hover-card",
        "breadcrumb",
        "navigation-menu",
        "accordion",
        "menubar",
        "badge",
        "drawer",
        "sheet",
      ]),
    )
    expect(PRECUSTOMIZED_HOST_PRIMITIVES).toHaveLength(11)
  })

  it("loads built flat JSON artifacts and enforces capability isolation across loopback-rewritten URLs", () => {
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
})
