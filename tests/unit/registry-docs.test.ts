import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import { assembleRegistryObject } from "../../scripts/build-registry.mjs"
import { validateManifestItemMetadata } from "../../scripts/check-registry-invariants.mjs"

const rootDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
)

const TIER1_INTERNAL_ITEMS = [
  "input-capability-context",
  "media-query-store",
  "responsive-engine",
  "use-input-capability",
  "use-responsive-surface",
  "responsive-overlay",
  "responsive-action-sheet",
] as const

const TIER1_PUBLIC_OVERLAYS = [
  "responsive-dialog",
  "responsive-popover",
  "responsive-dropdown-menu",
  "responsive-sheet",
] as const

const TIER1_DEMOS = [
  "responsive-dialog-demo",
  "responsive-popover-demo",
  "responsive-dropdown-menu-demo",
  "responsive-sheet-demo",
] as const

const ALL_TIER1_ITEMS = [
  ...TIER1_INTERNAL_ITEMS,
  ...TIER1_PUBLIC_OVERLAYS,
  ...TIER1_DEMOS,
] as const

const TIER2_INTERNAL_ITEMS = [
  "keyboard-shortcut-store",
  "responsive-filters-context",
  "responsive-picker-frame",
  "selection-commit",
  "date-picker-base",
] as const

const TIER2_PUBLIC_OVERLAYS = [
  "responsive-combobox",
  "responsive-command",
  "responsive-date-picker",
  "responsive-date-range-picker",
  "responsive-select",
  "responsive-context-menu",
  "responsive-faceted-filter",
  "responsive-filters",
] as const

const TIER2_DEMOS = [
  "responsive-combobox-demo",
  "responsive-command-demo",
  "responsive-date-picker-demo",
  "responsive-date-range-picker-demo",
  "responsive-select-demo",
  "responsive-context-menu-demo",
  "responsive-faceted-filter-demo",
  "responsive-filters-demo",
] as const

const ALL_TIER2_ITEMS = [
  ...TIER2_INTERNAL_ITEMS,
  ...TIER2_PUBLIC_OVERLAYS,
  ...TIER2_DEMOS,
] as const

describe("Tier 1 registry metadata invariants", () => {
  it("contains all 15 Tier 1 items with complete metadata, base-* docs, and zero :root/.dark cssVars", () => {
    const registry = assembleRegistryObject()
    const itemByName = new Map(registry.items.map((item) => [item.name, item]))

    for (const name of ALL_TIER1_ITEMS) {
      const item = itemByName.get(name)
      expect(item, `Missing Tier 1 registry item "${name}"`).toBeDefined()
      if (!item) {
        continue
      }

      const errors = validateManifestItemMetadata(item, `${name}.manifest.json`)
      expect(errors, `Metadata errors for "${name}"`).toEqual([])
    }
  })

  it("rejects manifests missing Base UI base-* docs or containing :root/.dark cssVars", () => {
    const badItem = {
      name: "bad-item",
      type: "registry:ui",
      title: "",
      description: "",
      categories: [],
      docs: "A component without mentioning the primitive requirement.",
      cssVars: {
        light: { "--custom": "1" },
        dark: { "--custom": "2" },
      },
      meta: { base: "radix" },
    }

    const errors = validateManifestItemMetadata(
      badItem,
      "bad-item.manifest.json",
    )
    expect(errors.length).toBeGreaterThanOrEqual(5)
    expect(errors.some((err) => err.includes("title"))).toBe(true)
    expect(errors.some((err) => err.includes("description"))).toBe(true)
    expect(errors.some((err) => err.includes("categories"))).toBe(true)
    expect(errors.some((err) => err.includes("base-*"))).toBe(true)
    expect(errors.some((err) => err.includes("cssVars"))).toBe(true)
    expect(errors.some((err) => err.includes("meta"))).toBe(true)
  })
})

describe("Tier 1 agent-first component documentation and llms.txt", () => {
  it("ships complete Markdown docs for all 4 public Tier 1 overlays", () => {
    for (const componentName of TIER1_PUBLIC_OVERLAYS) {
      const docPath = path.join(
        rootDir,
        "docs",
        "components",
        `${componentName}.md`,
      )
      expect(fs.existsSync(docPath), `Missing doc: ${docPath}`).toBe(true)

      const content = fs.readFileSync(docPath, "utf8")
      expect(content).toContain("responsive")
      expect(content).toContain("Resolution Cascade")
      expect(content).toContain("Edge Direction")
      expect(content).toContain("Surface")
      expect(content).toMatch(/body\s*\{\s*position:\s*relative;\s*\}/)
      expect(content).toMatch(/\.root\s*\{\s*isolation:\s*isolate;\s*\}/)
      expect(content).toMatch(/base-\*/)
      expect(content).toMatch(/host primitive/i)
      // Enforce GLOSSARY.md avoided terms are not used as primary labels.
      expect(content).not.toMatch(/\bbottom sheet\b/i)
      expect(content).not.toMatch(/\bslide-over\b/i)
    }
  })

  it("publishes public/llms.txt indexing all 4 component docs and all 15 Tier 1 registry items", () => {
    const llmsPath = path.join(rootDir, "public", "llms.txt")
    expect(fs.existsSync(llmsPath), `Missing public/llms.txt`).toBe(true)

    const content = fs.readFileSync(llmsPath, "utf8")
    expect(content).toMatch(/^# shadcn-extended/m)
    expect(content).toMatch(/base-\*/)
    expect(content).toContain("@base-ui/react")

    for (const componentName of TIER1_PUBLIC_OVERLAYS) {
      expect(content).toContain(`docs/components/${componentName}.md`)
    }

    for (const itemName of ALL_TIER1_ITEMS) {
      expect(content).toContain(itemName)
    }
  })
})

describe("Tier 2 registry metadata invariants", () => {
  it("contains all 21 Tier 2 items (5 internal + 8 public + 8 demos) with complete tier-2 metadata", () => {
    const registry = assembleRegistryObject()
    const itemByName = new Map(registry.items.map((item) => [item.name, item]))

    expect(ALL_TIER2_ITEMS).toHaveLength(21)

    for (const name of ALL_TIER2_ITEMS) {
      const item = itemByName.get(name)
      expect(item, `Missing Tier 2 registry item "${name}"`).toBeDefined()
      if (!item) {
        continue
      }

      const errors = validateManifestItemMetadata(item, `${name}.manifest.json`)
      expect(errors, `Metadata errors for "${name}"`).toEqual([])
      expect(item.meta).toEqual({ base: "base", tier: 2 })
    }
  })
})

describe("Tier 2 agent-first component documentation and llms.txt", () => {
  it("ships complete Markdown docs for all 8 public Tier 2 component families using GLOSSARY vocabulary", () => {
    for (const componentName of TIER2_PUBLIC_OVERLAYS) {
      const docPath = path.join(
        rootDir,
        "docs",
        "components",
        `${componentName}.md`,
      )
      expect(fs.existsSync(docPath), `Missing doc: ${docPath}`).toBe(true)

      const content = fs.readFileSync(docPath, "utf8")
      expect(content).toContain("responsive")
      expect(content).toContain("Resolution Cascade")
      expect(content).toContain("Edge Direction")
      expect(content).toContain("Surface")
      expect(content).toMatch(/body\s*\{\s*position:\s*relative;\s*\}/)
      expect(content).toMatch(/\.root\s*\{\s*isolation:\s*isolate;\s*\}/)
      expect(content).toMatch(/base-\*/)
      expect(content).toMatch(/host primitive/i)
      // Enforce GLOSSARY.md avoided terms are not used as primary labels.
      expect(content).not.toMatch(/\bbottom sheet\b/i)
      expect(content).not.toMatch(/\bslide-over\b/i)
      expect(content).not.toMatch(/\bsave mode\b/i)
      expect(content).not.toMatch(/\bconfirmation mode\b/i)
      expect(content).not.toMatch(/\bpending mode\b/i)
      expect(content).not.toMatch(/\bmobile menu\b/i)
    }

    const commandDoc = fs.readFileSync(
      path.join(rootDir, "docs", "components", "responsive-command.md"),
      "utf8",
    )
    expect(commandDoc).toContain("ResponsiveCommand")
    expect(commandDoc).toContain("ResponsiveCommandDialog")
    expect(commandDoc).toContain("ADR-0007")
    expect(commandDoc).toContain("@base-ui/react/autocomplete")
    expect(commandDoc).toContain("cmdk")

    const selectDoc = fs.readFileSync(
      path.join(rootDir, "docs", "components", "responsive-select.md"),
      "utf8",
    )
    expect(selectDoc).toContain("ADR-0008")
    expect(selectDoc).toMatch(/2[–-]4/)
    expect(selectDoc).toMatch(/30[–-]50/)
    expect(selectDoc).toContain("ResponsiveCombobox")
  })

  it("publishes public/llms.txt indexing all 8 Tier 2 component docs and all 21 Tier 2 registry items", () => {
    const llmsPath = path.join(rootDir, "public", "llms.txt")
    const content = fs.readFileSync(llmsPath, "utf8")

    for (const componentName of TIER2_PUBLIC_OVERLAYS) {
      expect(content).toContain(`docs/components/${componentName}.md`)
    }

    for (const itemName of ALL_TIER2_ITEMS) {
      expect(content).toContain(itemName)
    }
  })
})
