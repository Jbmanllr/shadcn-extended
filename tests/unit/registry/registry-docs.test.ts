import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import { assembleRegistryObject } from "../../../scripts/build-registry.mjs"
import { validateManifestItemMetadata } from "../../../scripts/check-registry-invariants.mjs"

const rootDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../..",
)

const INTERNAL_UI_ITEMS = new Set<string>([
  "responsive-overlay",
  "responsive-action-sheet",
  "responsive-picker-frame",
  "selection-commit",
  "date-picker-base",
])

describe("Registry documentation & metadata coverage", () => {
  it("validates complete metadata across every assembled registry item", () => {
    const registry = assembleRegistryObject()
    expect(registry.items.length).toBeGreaterThan(0)

    for (const item of registry.items) {
      expect(
        validateManifestItemMetadata(
          item,
          `${String(item.name)}.manifest.json`,
        ),
      ).toEqual([])
    }
  })

  it("rejects manifests missing Base UI base-* docs or containing :root/.dark cssVars", () => {
    const violations = validateManifestItemMetadata(
      {
        name: "bad-item",
        type: "registry:ui",
        title: "Bad Item",
        description: "Missing Base UI docs and polluting theme cssVars.",
        docs: "Install and use.",
        cssVars: {
          light: { background: "white" },
          dark: { background: "black" },
        },
        categories: ["responsive"],
      },
      "bad-item.manifest.json",
    )
    expect(violations.some((msg) => /base-\*/i.test(msg))).toBe(true)
    expect(violations.some((msg) => /cssVars/i.test(msg))).toBe(true)
  })

  it("ships docs/components/<name>.md for every public registry:ui item and indexes the finalized 63 · 22 · 7 · 22 catalog and ADRs in public/llms.txt and README.md", () => {
    const registry = assembleRegistryObject()
    expect(registry.items).toHaveLength(63)

    const llmsPath = path.join(rootDir, "public", "llms.txt")
    expect(fs.existsSync(llmsPath), "Missing public/llms.txt").toBe(true)

    const llmsContent = fs.readFileSync(llmsPath, "utf8")
    const readmeContent = fs.readFileSync(
      path.join(rootDir, "README.md"),
      "utf8",
    )

    for (const item of registry.items) {
      const name = String(item.name)
      expect(llmsContent, `public/llms.txt missing item ${name}`).toContain(
        name,
      )
    }

    const publicUiItems = registry.items.filter(
      (item) =>
        item.type === "registry:ui" &&
        typeof item.name === "string" &&
        !INTERNAL_UI_ITEMS.has(item.name),
    )
    const publicHookItems = registry.items.filter(
      (item) => item.type === "registry:hook",
    )
    const demoItems = registry.items.filter(
      (item) => item.type === "registry:component",
    )
    expect(publicUiItems).toHaveLength(22)
    expect(publicHookItems).toHaveLength(7)
    expect(demoItems).toHaveLength(22)

    expect(readmeContent).toContain("63 registry items")
    expect(readmeContent).toContain("22 public UI components")
    expect(readmeContent).toContain("7 public hooks")
    expect(readmeContent).toContain("22 runnable demos")
    expect(readmeContent).toContain("use-virtual-keyboard")

    expect(llmsContent).toContain("63 Registry Items")
    expect(llmsContent).toContain("22 Public UI Components")
    expect(llmsContent).toContain("7 Public Hooks")
    expect(llmsContent).toContain("22 Runnable Demos")
    expect(llmsContent).toContain("Bar Item Display")
    expect(llmsContent).toContain("Navigation Rail")

    for (const item of publicUiItems) {
      const name = String(item.name)
      const docRelPath = `docs/components/${name}.md`
      const docAbsPath = path.join(rootDir, docRelPath)
      expect(fs.existsSync(docAbsPath), `Missing doc: ${docRelPath}`).toBe(true)
      expect(llmsContent, `public/llms.txt missing ${docRelPath}`).toContain(
        docRelPath,
      )
      expect(readmeContent, `README.md missing ${docRelPath}`).toContain(
        docRelPath,
      )
    }

    const adrDir = path.join(rootDir, "docs", "adr")
    const adrFiles = fs
      .readdirSync(adrDir)
      .filter((entry) => entry.endsWith(".md"))
      .sort()
    expect(adrFiles.length).toBeGreaterThan(0)
    for (const adrFile of adrFiles) {
      const adrRelPath = `docs/adr/${adrFile}`
      expect(llmsContent, `public/llms.txt missing ${adrRelPath}`).toContain(
        adrRelPath,
      )
    }
    const latestAdrRelPath = `docs/adr/${adrFiles[adrFiles.length - 1]}`
    expect(
      readmeContent,
      `README.md missing latest ADR ${latestAdrRelPath}`,
    ).toContain(latestAdrRelPath)
  })
})
