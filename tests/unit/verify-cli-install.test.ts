import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { assembleRegistryObject } from "../../scripts/build-registry.mjs"
import {
  collectTargetRegistryItems,
  createFixtureConfig,
  findUnrewrittenAliasImports,
  startLoopbackRegistryServer,
} from "../../scripts/verify-cli-install.mjs"

describe("verify-cli-install helpers", () => {
  it("discovers public overlays, standalone hooks, and runnable demos deterministically while excluding internal shared modules", () => {
    const registry = assembleRegistryObject()
    const targets = collectTargetRegistryItems(registry)

    expect(targets.overlays).toEqual(
      [...targets.overlays].sort((a, b) => a.localeCompare(b, "en")),
    )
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

    expect(targets.hooks).toEqual(
      expect.arrayContaining([
        "use-input-capability",
        "use-responsive-surface",
      ]),
    )
    expect(targets.demos).toEqual(
      [...targets.demos].sort((a, b) => a.localeCompare(b, "en")),
    )
    expect(targets.demos).toEqual(
      expect.arrayContaining([
        "responsive-dialog-demo",
        "responsive-dropdown-menu-demo",
        "responsive-popover-demo",
        "responsive-sheet-demo",
      ]),
    )
    expect(targets.allTargetNames).toEqual([
      ...targets.overlays,
      ...targets.hooks,
      ...targets.demos,
    ])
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
