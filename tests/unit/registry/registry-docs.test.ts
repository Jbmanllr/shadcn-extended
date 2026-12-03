import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import { assembleRegistryObject } from "../../../scripts/build-registry.mjs"
import { validateManifestItemMetadata } from "../../../scripts/check-registry-invariants.mjs"
import {
  resolveTransitiveRegistryGraph,
  validateCapabilityIsolation,
} from "../../../scripts/lib/capability-isolation.mjs"

const rootDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../..",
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
  "facet-items",
  "keyboard-shortcut-store",
  "responsive-filters-context",
  "responsive-picker-frame",
  "selection-commit",
  "date-picker-base",
] as const

const TIER2_STANDALONE_COMPONENTS = ["faceted-filter"] as const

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

const TIER2_PUBLIC_HOOKS = [
  "use-async-facet-items",
  "use-virtual-facet-list",
] as const

const TIER2_DEMOS = [
  "faceted-filter-demo",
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
  ...TIER2_STANDALONE_COMPONENTS,
  ...TIER2_PUBLIC_OVERLAYS,
  ...TIER2_PUBLIC_HOOKS,
  ...TIER2_DEMOS,
] as const

const TIER3_INTERNAL_ITEMS = ["header-retraction-lock-context"] as const

const TIER3_PUBLIC_HOOKS = ["use-nav-indicator", "use-scroll-state"] as const

const TIER3_PUBLIC_COMPONENTS = [
  "hybrid-tooltip",
  "responsive-alert-dialog",
  "responsive-hover-card",
  "responsive-breadcrumb",
  "responsive-header",
  "responsive-navigation-menu",
  "responsive-menubar",
  "responsive-action-bar",
  "responsive-inspector",
] as const

const TIER3_DEMOS = [
  "hybrid-tooltip-demo",
  "responsive-alert-dialog-demo",
  "responsive-hover-card-demo",
  "responsive-breadcrumb-demo",
  "responsive-header-demo",
  "responsive-navigation-menu-demo",
  "responsive-menubar-demo",
  "responsive-action-bar-demo",
  "responsive-inspector-demo",
] as const

const ALL_TIER3_ITEMS = [
  ...TIER3_INTERNAL_ITEMS,
  ...TIER3_PUBLIC_HOOKS,
  ...TIER3_PUBLIC_COMPONENTS,
  ...TIER3_DEMOS,
] as const

const TIER3_DRAWER_COMPONENTS = [
  "responsive-alert-dialog",
  "responsive-hover-card",
  "responsive-breadcrumb",
  "responsive-navigation-menu",
  "responsive-menubar",
  "responsive-action-bar",
  "responsive-inspector",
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
  it("contains all Tier 2 items with complete tier-2 metadata", () => {
    const registry = assembleRegistryObject()
    const itemByName = new Map(registry.items.map((item) => [item.name, item]))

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

  it("ships Markdown docs for Tier 2 standalone non-responsive components using GLOSSARY vocabulary", () => {
    for (const componentName of TIER2_STANDALONE_COMPONENTS) {
      const docPath = path.join(
        rootDir,
        "docs",
        "components",
        `${componentName}.md`,
      )
      expect(fs.existsSync(docPath), `Missing doc: ${docPath}`).toBe(true)

      const content = fs.readFileSync(docPath, "utf8")
      expect(content).toMatch(/base-\*/)
      expect(content).toMatch(/host primitive/i)
      expect(content).toContain("FacetedFilter")
      expect(content).toContain("FacetedFilterInline")
      expect(content).toContain("useAsyncFacetItems")
      expect(content).toContain("useVirtualFacetList")
      expect(content).toContain("@tanstack/react-query")
      expect(content).toContain("useInfiniteQuery")
      expect(content).toContain("@tanstack/react-virtual")
      expect(content).toContain("FacetedFilterLoadMore")
      expect(content).toContain("resetValue")
      expect(content).not.toMatch(/\bbottom sheet\b/i)
      expect(content).not.toMatch(/\bslide-over\b/i)
      expect(content).not.toMatch(/\bsave mode\b/i)
      expect(content).not.toMatch(/\bconfirmation mode\b/i)
      expect(content).not.toMatch(/\bpending mode\b/i)
      expect(content).not.toMatch(/\bmobile menu\b/i)
    }
  })

  it("publishes public/llms.txt indexing all Tier 2 component docs and all 26 Tier 2 registry items", () => {
    const llmsPath = path.join(rootDir, "public", "llms.txt")
    const content = fs.readFileSync(llmsPath, "utf8")
    expect(ALL_TIER2_ITEMS).toHaveLength(26)

    for (const componentName of [
      ...TIER2_STANDALONE_COMPONENTS,
      ...TIER2_PUBLIC_OVERLAYS,
    ]) {
      expect(content).toContain(`docs/components/${componentName}.md`)
    }

    for (const itemName of ALL_TIER2_ITEMS) {
      expect(content).toContain(itemName)
    }
  })
})

describe("Tier 3 registry metadata and capability isolation invariants", () => {
  it("contains all 21 Tier 3 items with complete metadata, tier: 3, base-* docs, and zero :root/.dark cssVars", () => {
    const registry = assembleRegistryObject()
    const itemByName = new Map(registry.items.map((item) => [item.name, item]))

    expect(ALL_TIER3_ITEMS).toHaveLength(21)

    for (const name of ALL_TIER3_ITEMS) {
      const item = itemByName.get(name)
      expect(item, `Missing Tier 3 registry item "${name}"`).toBeDefined()
      if (!item) {
        continue
      }

      const errors = validateManifestItemMetadata(item, `${name}.manifest.json`)
      expect(errors, `Metadata errors for "${name}"`).toEqual([])
      expect(item.meta).toEqual({ base: "base", tier: 3 })
    }
  })

  it("enforces strict Tier 3 capability isolation while permitting zero-dep leaf contexts and hooks", () => {
    const registry = assembleRegistryObject()
    const itemByName = new Map<string, Record<string, unknown>>()
    for (const item of registry.items) {
      if (typeof item.name === "string") {
        itemByName.set(item.name, item)
      }
    }

    expect(validateCapabilityIsolation(itemByName, { rootDir })).toEqual([])

    const hybridGraph = resolveTransitiveRegistryGraph(
      "hybrid-tooltip",
      itemByName,
      rootDir,
    )
    expect(hybridGraph.found).toBe(true)
    expect(
      hybridGraph.registryDependencies.has("input-capability-context"),
    ).toBe(true)
    expect(hybridGraph.registryDependencies.has("drawer")).toBe(false)
    expect(hybridGraph.registryDependencies.has("sheet")).toBe(false)
    expect(hybridGraph.registryDependencies.has("responsive-engine")).toBe(
      false,
    )
    expect(hybridGraph.registryDependencies.has("use-responsive-surface")).toBe(
      false,
    )
    expect(hybridGraph.registryDependencies.has("responsive-overlay")).toBe(
      false,
    )

    const alertDialogGraph = resolveTransitiveRegistryGraph(
      "responsive-alert-dialog",
      itemByName,
      rootDir,
    )
    expect(
      alertDialogGraph.registryDependencies.has("input-capability-context"),
    ).toBe(true)
    expect(
      alertDialogGraph.registryDependencies.has("use-input-capability"),
    ).toBe(false)
    expect(alertDialogGraph.transitiveDependencies.has("lucide-react")).toBe(
      false,
    )

    const breadcrumbGraph = resolveTransitiveRegistryGraph(
      "responsive-breadcrumb",
      itemByName,
      rootDir,
    )
    expect(
      breadcrumbGraph.registryDependencies.has("use-input-capability"),
    ).toBe(false)
    expect(breadcrumbGraph.directDependencies.has("lucide-react")).toBe(false)

    const scrollGraph = resolveTransitiveRegistryGraph(
      "use-scroll-state",
      itemByName,
      rootDir,
    )
    expect(scrollGraph.found).toBe(true)
    expect(Array.from(scrollGraph.registryDependencies)).toEqual([])

    const navIndicatorGraph = resolveTransitiveRegistryGraph(
      "use-nav-indicator",
      itemByName,
      rootDir,
    )
    expect(navIndicatorGraph.found).toBe(true)
    expect(Array.from(navIndicatorGraph.registryDependencies)).toEqual([])

    const headerGraph = resolveTransitiveRegistryGraph(
      "responsive-header",
      itemByName,
      rootDir,
    )
    expect(headerGraph.found).toBe(true)
    expect(headerGraph.registryDependencies.has("use-scroll-state")).toBe(true)
    expect(
      headerGraph.registryDependencies.has("header-retraction-lock-context"),
    ).toBe(true)
    expect(headerGraph.registryDependencies.has("use-nav-indicator")).toBe(true)
    expect(headerGraph.registryDependencies.has("drawer")).toBe(false)
    expect(headerGraph.registryDependencies.has("sheet")).toBe(false)
    expect(headerGraph.registryDependencies.has("navigation-menu")).toBe(false)
    expect(headerGraph.registryDependencies.has("responsive-overlay")).toBe(
      false,
    )
    expect(
      headerGraph.registryDependencies.has("responsive-action-sheet"),
    ).toBe(false)
    expect(
      headerGraph.registryDependencies.has("responsive-navigation-menu"),
    ).toBe(false)
    expect(headerGraph.registryDependencies.has("use-input-capability")).toBe(
      false,
    )
    expect(headerGraph.transitiveDependencies.has("lucide-react")).toBe(false)

    const navMenuGraph = resolveTransitiveRegistryGraph(
      "responsive-navigation-menu",
      itemByName,
      rootDir,
    )
    expect(navMenuGraph.found).toBe(true)
    expect(
      navMenuGraph.registryDependencies.has("header-retraction-lock-context"),
    ).toBe(true)
    expect(navMenuGraph.registryDependencies.has("use-nav-indicator")).toBe(
      true,
    )
    expect(navMenuGraph.registryDependencies.has("responsive-header")).toBe(
      false,
    )
    expect(navMenuGraph.registryDependencies.has("use-scroll-state")).toBe(
      false,
    )
    expect(navMenuGraph.registryDependencies.has("use-input-capability")).toBe(
      false,
    )
  })

  it("rejects capability-isolation regressions in synthetic dependency graphs", () => {
    const poisoned = new Map([
      [
        "hybrid-tooltip",
        {
          name: "hybrid-tooltip",
          dependencies: ["@base-ui/react"],
          registryDependencies: ["tooltip", "popover", "drawer"],
          files: [],
        },
      ],
      [
        "responsive-alert-dialog",
        {
          name: "responsive-alert-dialog",
          dependencies: ["@base-ui/react"],
          registryDependencies: ["http://127.0.0.1:4000/r/helper.json"],
          files: [],
        },
      ],
      [
        "helper",
        {
          name: "helper",
          dependencies: ["lucide-react"],
          registryDependencies: [
            "Jbmanllr/shadcn-extended/use-input-capability",
          ],
          files: [],
        },
      ],
      [
        "responsive-action-bar",
        {
          name: "responsive-action-bar",
          dependencies: [],
          registryDependencies: ["toolbar", "responsive-dropdown-menu"],
          files: [],
        },
      ],
      [
        "responsive-inspector",
        {
          name: "responsive-inspector",
          dependencies: [],
          registryDependencies: ["responsive-action-sheet"],
          files: [],
        },
      ],
      [
        "use-scroll-state",
        {
          name: "use-scroll-state",
          dependencies: ["cn"],
          registryDependencies: ["Jbmanllr/shadcn-extended/responsive-header"],
          files: [],
        },
      ],
      [
        "use-nav-indicator",
        {
          name: "use-nav-indicator",
          dependencies: ["@base-ui/react"],
          registryDependencies: ["Jbmanllr/shadcn-extended/use-scroll-state"],
          files: [],
        },
      ],
      [
        "responsive-header",
        {
          name: "responsive-header",
          dependencies: ["lucide-react"],
          registryDependencies: ["drawer", "responsive-navigation-menu"],
          files: [],
        },
      ],
      [
        "responsive-navigation-menu",
        {
          name: "responsive-navigation-menu",
          dependencies: [],
          registryDependencies: [
            "Jbmanllr/shadcn-extended/responsive-header",
            "Jbmanllr/shadcn-extended/use-scroll-state",
          ],
          files: [],
        },
      ],
    ])

    const errors = validateCapabilityIsolation(poisoned)
    expect(
      errors.some(
        (err) => err.includes("hybrid-tooltip") && err.includes("drawer"),
      ),
    ).toBe(true)
    expect(
      errors.some(
        (err) =>
          err.includes("responsive-alert-dialog") &&
          err.includes("use-input-capability"),
      ),
    ).toBe(true)
    expect(
      errors.some(
        (err) =>
          err.includes("responsive-alert-dialog") &&
          err.includes("lucide-react"),
      ),
    ).toBe(true)
    expect(
      errors.some(
        (err) =>
          err.includes("responsive-action-bar") && err.includes("toolbar"),
      ),
    ).toBe(true)
    expect(
      errors.some(
        (err) =>
          err.includes("responsive-action-bar") &&
          err.includes("responsive-dropdown-menu"),
      ),
    ).toBe(true)
    expect(
      errors.some(
        (err) =>
          err.includes("responsive-inspector") &&
          err.includes("responsive-action-sheet"),
      ),
    ).toBe(true)
    expect(
      errors.some(
        (err) =>
          err.includes("use-scroll-state") && err.includes("responsive-header"),
      ),
    ).toBe(true)
    expect(
      errors.some(
        (err) =>
          err.includes("use-nav-indicator") && err.includes("@base-ui/react"),
      ),
    ).toBe(true)
    expect(
      errors.some(
        (err) => err.includes("responsive-header") && err.includes("drawer"),
      ),
    ).toBe(true)
    expect(
      errors.some(
        (err) =>
          err.includes("responsive-header") && err.includes("lucide-react"),
      ),
    ).toBe(true)
    expect(
      errors.some(
        (err) =>
          err.includes("responsive-navigation-menu") &&
          err.includes("responsive-header"),
      ),
    ).toBe(true)
    expect(
      errors.some(
        (err) =>
          err.includes("responsive-navigation-menu") &&
          err.includes("use-scroll-state"),
      ),
    ).toBe(true)
  })
})

describe("Tier 3 agent-first component documentation and llms.txt", () => {
  it("ships complete Markdown docs for all 9 public Tier 3 families with platform guidance and GLOSSARY.md vocabulary", () => {
    for (const componentName of TIER3_PUBLIC_COMPONENTS) {
      const docPath = path.join(
        rootDir,
        "docs",
        "components",
        `${componentName}.md`,
      )
      expect(fs.existsSync(docPath), `Missing doc: ${docPath}`).toBe(true)

      const content = fs.readFileSync(docPath, "utf8")
      expect(content).toMatch(/base-\*/)
      expect(content).toMatch(/host primitive/i)
      expect(content).toContain("Surface")
      // Enforce GLOSSARY.md avoided terms are not used as primary labels.
      expect(content).not.toMatch(/\bbottom sheet\b/i)
      expect(content).not.toMatch(/\bslide-over\b/i)
    }

    for (const drawerComponent of TIER3_DRAWER_COMPONENTS) {
      const docPath = path.join(
        rootDir,
        "docs",
        "components",
        `${drawerComponent}.md`,
      )
      const content = fs.readFileSync(docPath, "utf8")
      expect(content).toMatch(/body\s*\{\s*position:\s*relative;\s*\}/)
      expect(content).toMatch(/\.root\s*\{\s*isolation:\s*isolate;\s*\}/)
      expect(content).toContain("viewport-fit=cover")
    }

    // Specific platform & ergonomics guidance checks per #65.
    const hybridDoc = fs.readFileSync(
      path.join(rootDir, "docs", "components", "hybrid-tooltip.md"),
      "utf8",
    )
    expect(hybridDoc).toContain("HybridActionTooltip")
    expect(hybridDoc).toContain("Input Capability")
    expect(hybridDoc).toContain("Hybrid Component")

    const alertDialogDoc = fs.readFileSync(
      path.join(rootDir, "docs", "components", "responsive-alert-dialog.md"),
      "utf8",
    )
    expect(alertDialogDoc).toContain("CloseWatcher")
    expect(alertDialogDoc).toContain("data-base-ui-swipe-ignore")

    const actionBarDoc = fs.readFileSync(
      path.join(rootDir, "docs", "components", "responsive-action-bar.md"),
      "utf8",
    )
    expect(actionBarDoc).toContain("touchmove")
    expect(actionBarDoc).toMatch(/conditional/i)
    expect(actionBarDoc).not.toMatch(/`Home`\s*\/\s*`End`/)

    const inspectorDoc = fs.readFileSync(
      path.join(rootDir, "docs", "components", "responsive-inspector.md"),
      "utf8",
    )
    expect(inspectorDoc).toContain("touchmove")
    expect(inspectorDoc).toContain('data-base-ui-swipe-ignore=""')
    expect(inspectorDoc).toContain("CloseWatcher")

    const headerDoc = fs.readFileSync(
      path.join(rootDir, "docs", "components", "responsive-header.md"),
      "utf8",
    )
    expect(headerDoc).toMatch(/body\s*\{\s*position:\s*relative;\s*\}/)
    expect(headerDoc).toMatch(/\.root\s*\{\s*isolation:\s*isolate;\s*\}/)
    expect(headerDoc).toContain("viewport-fit=cover")
    for (const token of [
      "ResponsiveHeaderProvider",
      "ResponsiveHeader",
      "ResponsiveHeaderBar",
      "ResponsiveHeaderBrand",
      "ResponsiveHeaderNav",
      "ResponsiveHeaderNavList",
      "ResponsiveHeaderNavItem",
      "ResponsiveHeaderNavLink",
      "ResponsiveHeaderNavIndicator",
      "ResponsiveHeaderActions",
      "ResponsiveHeaderInset",
      "useResponsiveHeaderLayout",
      "useResponsiveHeaderScroll",
      "useScrollState",
      "useNavIndicator",
      "ResponsiveNavigationMenu",
      "Header Behavior",
      "Header Flow",
      "Header Chrome",
      "Header Fill",
      "Header Density",
      "Scroll Landmark",
      "Nav Indicator",
      "Retraction Lock",
      "--header-scroll-padding-top",
    ]) {
      expect(headerDoc, `responsive-header.md missing "${token}"`).toContain(
        token,
      )
    }
    for (const avoided of [
      /\bmobile menu\b/i,
      /\bscroll mode\b/i,
      /\bauto-hide mode\b/i,
      /\bhero mode\b/i,
      /\bcompact mode\b/i,
      /\bhover pill\b/i,
      /\bmagic line\b/i,
      /\bsliding tab\b/i,
      /\bwaypoint\b/i,
      /\bsentinel\b/i,
    ]) {
      expect(
        headerDoc,
        `responsive-header.md must avoid ${String(avoided)}`,
      ).not.toMatch(avoided)
    }

    const adr10Path = path.join(
      rootDir,
      "docs",
      "adr",
      "0010-responsive-header-morphing-and-leaf-boundaries.md",
    )
    expect(fs.existsSync(adr10Path), `Missing ADR-0010: ${adr10Path}`).toBe(
      true,
    )
  })

  it("publishes public/llms.txt indexing all 9 Tier 3 docs, ADR-0010, and all 21 Tier 3 registry items", () => {
    const llmsPath = path.join(rootDir, "public", "llms.txt")
    expect(fs.existsSync(llmsPath), `Missing public/llms.txt`).toBe(true)

    const content = fs.readFileSync(llmsPath, "utf8")
    for (const componentName of TIER3_PUBLIC_COMPONENTS) {
      expect(content).toContain(`docs/components/${componentName}.md`)
    }

    for (const itemName of ALL_TIER3_ITEMS) {
      expect(content).toContain(itemName)
    }

    expect(content).toContain(
      "docs/adr/0010-responsive-header-morphing-and-leaf-boundaries.md",
    )
  })
})

describe("Dynamic registry documentation coverage (all public registry:ui items)", () => {
  it("verifies every public registry:ui manifest has docs/components/<name>.md and is indexed in public/llms.txt and README.md", () => {
    const registry = assembleRegistryObject()
    const internalItems = new Set<string>([
      ...TIER1_INTERNAL_ITEMS,
      ...TIER2_INTERNAL_ITEMS,
      ...TIER3_INTERNAL_ITEMS,
    ])
    const llmsContent = fs.readFileSync(
      path.join(rootDir, "public", "llms.txt"),
      "utf8",
    )
    const readmeContent = fs.readFileSync(
      path.join(rootDir, "README.md"),
      "utf8",
    )

    const publicUiItems = registry.items.filter(
      (item) =>
        item.type === "registry:ui" &&
        typeof item.name === "string" &&
        !internalItems.has(item.name),
    )

    expect(registry.items).toHaveLength(62)
    expect(publicUiItems.length).toBeGreaterThanOrEqual(22)
    expect(readmeContent).toContain(
      "docs/adr/0010-responsive-header-morphing-and-leaf-boundaries.md",
    )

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
  })
})
