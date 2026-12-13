import fs from "node:fs"
import path from "node:path"
import { createElement } from "react"
import { renderToReadableStream, renderToStaticMarkup } from "react-dom/server"
import { MemoryRouter, Route, Routes } from "react-router"
import { describe, expect, it } from "vitest"

import reactRouterConfig from "../../react-router.config"
import { CATALOG_COMPONENTS } from "../../src/.generated/catalog"
import {
  ExtendedDemoCanvas,
  FamilySection,
  FamilyShowcaseCard,
} from "../../src/families/family-section"
import { FAMILY_PAGE_REGISTRY } from "../../src/families/registry"
import {
  getStockDocsUrl,
  STOCK_COMPONENT_MAP,
  STOCK_COMPONENTS,
} from "../../src/families/stock-catalog"
import {
  EXTENDED_CATEGORY_LABELS,
  EXTENDED_CATEGORY_ORDER,
  FAMILY_META,
  FAMILY_ORDER,
  getAdjacentFamilies,
  isFamilySlug,
  type FamilySlug,
} from "../../src/families/taxonomy"
import {
  ALL_FAMILY_SUMMARIES,
  getFamilyItems,
  getFamilySummary,
  UNIFIED_COMPONENT_MAP,
  UNIFIED_COMPONENTS,
  UNIFIED_COUNTS,
} from "../../src/families/unified-catalog"
import { getStockCliCommand } from "../../src/families/package-manager"
import { formatUnifiedAddCommand } from "../../src/lib/cli-command"
import routeConfig from "../../src/routes"
import * as familyDetailRouteModule from "../../src/routes/families.$family"
import * as familiesIndexRouteModule from "../../src/routes/families.index"

const REPO_ROOT = path.resolve(import.meta.dirname, "../../../..")
const DOCS_SRC_DIR = path.resolve(import.meta.dirname, "../../src")
const STOCK_UI_DIR = path.join(REPO_ROOT, "src", "components", "ui")

async function renderStreamToString(
  element: React.ReactElement,
): Promise<string> {
  const stream = await renderToReadableStream(element)
  await stream.allReady
  return await new Response(stream).text()
}

describe("Unified 9-family taxonomy", () => {
  it("defines the exact 9 canonical families in order with metadata, guards, and extended category consolidation", () => {
    expect(FAMILY_ORDER).toEqual([
      "overlays",
      "menus",
      "navigation",
      "layout",
      "pickers",
      "forms",
      "data-display",
      "feedback",
      "ai",
    ])
    expect(EXTENDED_CATEGORY_ORDER).toEqual([
      "overlays",
      "menus",
      "navigation",
      "layout",
      "pickers",
    ])
    expect(EXTENDED_CATEGORY_LABELS).toEqual({
      overlays: "Overlays",
      menus: "Menus",
      navigation: "Navigation",
      layout: "Layout",
      pickers: "Pickers",
    })

    for (const [index, slug] of FAMILY_ORDER.entries()) {
      const meta = FAMILY_META[slug]
      expect(meta.slug).toBe(slug)
      expect(meta.order).toBe(index)
      expect(meta.label.trim().length).toBeGreaterThan(0)
      expect(meta.shortLabel.trim().length).toBeGreaterThan(0)
      expect(meta.description.trim().length).toBeGreaterThan(15)
      expect(isFamilySlug(slug)).toBe(true)
    }

    expect(isFamilySlug("unknown")).toBe(false)
    expect(isFamilySlug("")).toBe(false)
    expect(isFamilySlug(undefined)).toBe(false)
    expect(isFamilySlug("toString")).toBe(false)
    expect(isFamilySlug("constructor")).toBe(false)

    expect(getAdjacentFamilies("overlays")).toEqual({
      prev: null,
      next: FAMILY_META.menus,
    })
    expect(getAdjacentFamilies("layout")).toEqual({
      prev: FAMILY_META.navigation,
      next: FAMILY_META.pickers,
    })
    expect(getAdjacentFamilies("ai")).toEqual({
      prev: FAMILY_META.feedback,
      next: null,
    })
  })
})

describe("63-item stock @shadcn Base UI catalog", () => {
  it("matches every file in src/components/ui/*.tsx with zero missing and zero extra entries", () => {
    const stockFilesOnDisk = fs
      .readdirSync(STOCK_UI_DIR)
      .filter((file) => file.endsWith(".tsx"))
      .map((file) => file.slice(0, -".tsx".length))
      .sort((a, b) => a.localeCompare(b, "en"))

    const stockSlugs = STOCK_COMPONENTS.map((entry) => entry.name).sort(
      (a, b) => a.localeCompare(b, "en"),
    )

    expect(stockFilesOnDisk).toHaveLength(63)
    expect(STOCK_COMPONENTS).toHaveLength(63)
    expect(STOCK_COMPONENT_MAP.size).toBe(63)
    expect(stockSlugs).toEqual(stockFilesOnDisk)

    const countsByFamily: Record<FamilySlug, number> = {
      overlays: 0,
      menus: 0,
      navigation: 0,
      layout: 0,
      pickers: 0,
      forms: 0,
      "data-display": 0,
      feedback: 0,
      ai: 0,
    }

    for (const item of STOCK_COMPONENTS) {
      expect(item.source).toBe("stock")
      expect(item.title.trim().length).toBeGreaterThan(0)
      expect(item.description.trim().length).toBeGreaterThan(15)
      expect(item.familyHref).toBe(`/families/${item.family}#${item.name}`)
      expect(STOCK_COMPONENT_MAP.get(item.name)).toBe(item)
      countsByFamily[item.family] += 1
    }

    expect(countsByFamily).toEqual({
      overlays: 7,
      menus: 3,
      navigation: 5,
      layout: 8,
      pickers: 4,
      forms: 14,
      "data-display": 7,
      feedback: 7,
      ai: 8,
    })
  })

  it("assigns verified upstream Base UI docs URLs with the sonner Radix exception and formats stock CLI commands per package manager", () => {
    for (const item of STOCK_COMPONENTS) {
      if (item.name === "sonner") {
        expect(item.docsUrl).toBe(
          "https://ui.shadcn.com/docs/components/radix/sonner",
        )
      } else {
        expect(item.docsUrl).toBe(
          `https://ui.shadcn.com/docs/components/base/${item.name}`,
        )
      }
      expect(getStockDocsUrl(item.name)).toBe(item.docsUrl)
    }

    expect(STOCK_COMPONENT_MAP.get("toast")?.docsUrl).toBe(
      "https://ui.shadcn.com/docs/components/base/toast",
    )
    expect(STOCK_COMPONENT_MAP.get("code-block")?.docsUrl).toBe(
      "https://ui.shadcn.com/docs/components/base/code-block",
    )

    expect(getStockCliCommand("dialog", "pnpm")).toBe(
      "pnpm dlx shadcn@latest add dialog",
    )
    expect(getStockCliCommand("dialog", "npm")).toBe(
      "npx shadcn@latest add dialog",
    )
    expect(getStockCliCommand("dialog", "yarn")).toBe(
      "yarn dlx shadcn@latest add dialog",
    )
    expect(getStockCliCommand("dialog", "bun")).toBe(
      "bunx --bun shadcn@latest add dialog",
    )
    expect(getStockCliCommand("code-block", "pnpm")).toBe(
      "pnpm dlx shadcn@latest add code-block",
    )
    expect(getStockCliCommand("code-block", "npm")).toBe(
      "npx shadcn@latest add code-block",
    )
    expect(() => getStockCliCommand("   ")).toThrow(/empty/i)

    const stockDialog = UNIFIED_COMPONENT_MAP.get("dialog")!
    expect(formatUnifiedAddCommand(stockDialog, "npm")).toBe(
      "npx shadcn@latest add dialog",
    )
    expect(formatUnifiedAddCommand(stockDialog, "bun")).toBe(
      "bunx --bun shadcn@latest add dialog",
    )
  })
})

describe("81-item unified catalog partition", () => {
  it("partitions all 18 extended and 63 stock components across 9 families with zero orphans and zero duplicates", () => {
    // Generated extended catalog holds 18 public components across 5 extended categories.
    expect(CATALOG_COMPONENTS).toHaveLength(18)

    expect(UNIFIED_COUNTS).toEqual({ total: 81, extended: 18, stock: 63 })
    expect(UNIFIED_COMPONENTS).toHaveLength(81)
    expect(UNIFIED_COMPONENT_MAP.size).toBe(81)

    const seenNames = new Set<string>()
    for (const item of UNIFIED_COMPONENTS) {
      expect(seenNames.has(item.name)).toBe(false)
      seenNames.add(item.name)
      expect(UNIFIED_COMPONENT_MAP.get(item.name)).toBe(item)
      expect(item.familyHref).toBe(`/families/${item.family}#${item.name}`)
      if (item.source === "extended") {
        expect(item.docsHref).toBe(`/docs/components/${item.name}`)
        expect(formatUnifiedAddCommand(item, "pnpm")).toContain(
          `/r/${item.name}.json`,
        )
      } else {
        expect(item.docsUrl).toMatch(/^https:\/\/ui\.shadcn\.com\/docs\//)
        expect(formatUnifiedAddCommand(item, "pnpm")).toBe(
          `pnpm dlx shadcn@latest add ${item.name}`,
        )
      }
    }

    // Command components remain in pickers (1:1 embedding with zero registry/shadcn churn).
    expect(UNIFIED_COMPONENT_MAP.get("command-panel")?.family).toBe("pickers")
    expect(UNIFIED_COMPONENT_MAP.get("action-bar")?.family).toBe("navigation")

    expect(ALL_FAMILY_SUMMARIES).toHaveLength(9)
    expect(
      ALL_FAMILY_SUMMARIES.map((summary) => ({
        slug: summary.meta.slug,
        extended: summary.extendedCount,
        stock: summary.stockCount,
        total: summary.total,
      })),
    ).toEqual([
      { slug: "overlays", extended: 3, stock: 7, total: 10 },
      { slug: "menus", extended: 1, stock: 3, total: 4 },
      { slug: "navigation", extended: 7, stock: 5, total: 12 },
      { slug: "layout", extended: 2, stock: 8, total: 10 },
      { slug: "pickers", extended: 5, stock: 4, total: 9 },
      { slug: "forms", extended: 0, stock: 14, total: 14 },
      { slug: "data-display", extended: 0, stock: 7, total: 7 },
      { slug: "feedback", extended: 0, stock: 7, total: 7 },
      { slug: "ai", extended: 0, stock: 8, total: 8 },
    ])

    const totalFromSummaries = ALL_FAMILY_SUMMARIES.reduce(
      (sum, summary) => sum + summary.total,
      0,
    )
    expect(totalFromSummaries).toBe(81)

    for (const slug of FAMILY_ORDER) {
      const summary = getFamilySummary(slug)
      const items = getFamilyItems(slug)
      expect(items).toEqual(summary.items)
      expect(summary.total).toBe(summary.extendedCount + summary.stockCount)
      expect(summary.items).toHaveLength(summary.total)
    }
  })
})

describe("/families and /families/:family routes, lazy registry, and SSR chrome", () => {
  it("registers loader-free /families and /families/:family routes and prerenders all 10 family paths", () => {
    const routePaths = routeConfig.map((entry) => entry.path)
    expect(routePaths).toContain("families")
    expect(routePaths).toContain("families/:family")

    expect(reactRouterConfig.prerender).toContain("/families")
    for (const slug of FAMILY_ORDER) {
      expect(reactRouterConfig.prerender).toContain(`/families/${slug}`)
    }

    // The family index and detail pages must remain free of loader data.
    expect("loader" in familiesIndexRouteModule).toBe(false)
    expect("clientLoader" in familiesIndexRouteModule).toBe(false)
    expect("loader" in familyDetailRouteModule).toBe(false)
    expect("clientLoader" in familyDetailRouteModule).toBe(false)

    // Lazy boundary invariant: routes do not eagerly import family page implementations or heavy vendor deps
    const indexSource = fs.readFileSync(
      path.join(DOCS_SRC_DIR, "routes", "families.index.tsx"),
      "utf8",
    )
    const detailSource = fs.readFileSync(
      path.join(DOCS_SRC_DIR, "routes", "families.$family.tsx"),
      "utf8",
    )
    for (const [label, sourceText] of [
      ["families.index.tsx", indexSource],
      ["families.$family.tsx", detailSource],
    ] as const) {
      expect(
        sourceText,
        `${label} must not statically import pages/`,
      ).not.toMatch(/from\s+["'][^"']*families\/pages/)
      expect(
        sourceText,
        `${label} must not import recharts or shiki`,
      ).not.toMatch(
        /from\s+["'](?:recharts|shiki|embla-carousel-react|react-resizable-panels)/,
      )
    }
  })

  it("emits CollectionPage + BreadcrumbList JSON-LD meta for /families and all 9 families, and noindex for unknown slugs", () => {
    const indexMeta = familiesIndexRouteModule.meta({
      loaderData: undefined,
      params: {},
      matches: [],
      location: {
        pathname: "/families",
        search: "",
        hash: "",
        state: null,
        key: "",
      },
    } as never)
    const indexLd = indexMeta.filter(
      (entry): entry is { "script:ld+json": Record<string, unknown> } =>
        typeof entry === "object" &&
        entry !== null &&
        "script:ld+json" in entry,
    )
    expect(indexLd).toHaveLength(2)
    expect(indexLd[0]?.["script:ld+json"]["@type"]).toBe("CollectionPage")
    expect(indexLd[1]?.["script:ld+json"]["@type"]).toBe("BreadcrumbList")

    for (const slug of FAMILY_ORDER) {
      const detailMeta = familyDetailRouteModule.meta({
        params: { family: slug },
        loaderData: undefined,
        matches: [],
        location: {
          pathname: `/families/${slug}`,
          search: "",
          hash: "",
          state: null,
          key: "",
        },
      } as never)
      const detailLd = detailMeta.filter(
        (entry): entry is { "script:ld+json": Record<string, unknown> } =>
          typeof entry === "object" &&
          entry !== null &&
          "script:ld+json" in entry,
      )
      expect(detailLd).toHaveLength(2)
      expect(detailLd[0]?.["script:ld+json"]["@type"]).toBe("CollectionPage")
      expect(detailLd[1]?.["script:ld+json"]["@type"]).toBe("BreadcrumbList")
    }

    const notFoundMeta = familyDetailRouteModule.meta({
      params: { family: "does-not-exist" },
      loaderData: undefined,
      matches: [],
      location: {
        pathname: "/families/does-not-exist",
        search: "",
        hash: "",
        state: null,
        key: "",
      },
    } as never)
    expect(notFoundMeta).toContainEqual({
      name: "robots",
      content: "noindex, nofollow",
    })
  })

  it("renders /families overview with ShowcaseShell and links to all 9 family pages", () => {
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ["/families"] },
        createElement(familiesIndexRouteModule.default),
      ),
    )

    expect(html).toContain('data-slot="navbar"')
    expect(html.match(/<header\b/g) ?? []).toHaveLength(1)
    expect(html.match(/<main\b/g) ?? []).toHaveLength(1)
    expect(html).toContain("<h1")
    expect(html).toContain("<h2")
    expect(html).toContain("81")
    for (const slug of FAMILY_ORDER) {
      expect(html).toContain(`href="/families/${slug}"`)
      expect(html).toContain(`data-family-overview-card="${slug}"`)
    }
  })

  it(
    "lazy-renders all 9 /families/:family pages with anchors, CLI copy, docs links, jump pills, and prev/next navigation, plus 404 fallback",
    { timeout: 30_000 },
    async () => {
      for (const slug of FAMILY_ORDER) {
        expect(Object.hasOwn(FAMILY_PAGE_REGISTRY, slug)).toBe(true)
        expect(FAMILY_PAGE_REGISTRY[slug]).toBeDefined()

        const html = await renderStreamToString(
          createElement(
            MemoryRouter,
            { initialEntries: [`/families/${slug}`] },
            createElement(
              Routes,
              null,
              createElement(Route, {
                path: "/families/:family",
                element: createElement(familyDetailRouteModule.default),
              }),
            ),
          ),
        )

        const summary = getFamilySummary(slug)
        expect(html.match(/<header\b/g) ?? []).toHaveLength(1)
        expect(html.match(/<main\b/g) ?? []).toHaveLength(1)
        expect(html).toContain("<h1")
        expect(html).toContain("<h2")
        expect(html).toContain("<h3")
        expect(html).toContain('data-slot="family-card-canvas"')

        for (const item of summary.items) {
          expect(html).toContain(`id="${item.name}"`)
          expect(html).toContain(`href="#${item.name}"`)
          expect(html).toContain(`data-family-card="${item.name}"`)
          if (item.source === "extended") {
            expect(html).toContain(`href="/docs/components/${item.name}"`)
          } else {
            expect(html).toContain(`href="${item.docsUrl}"`)
          }
        }

        if (slug === "overlays") {
          expect(html).toContain('href="/recipes/archive-project"')
        }
        const adjacent = getAdjacentFamilies(slug)
        if (adjacent.prev) {
          expect(html).toContain(`href="/families/${adjacent.prev.slug}"`)
        }
        if (adjacent.next) {
          expect(html).toContain(`href="/families/${adjacent.next.slug}"`)
        }
      }

      const unknownHtml = await renderStreamToString(
        createElement(
          MemoryRouter,
          { initialEntries: ["/families/unknown-family"] },
          createElement(
            Routes,
            null,
            createElement(Route, {
              path: "/families/:family",
              element: createElement(familyDetailRouteModule.default),
            }),
          ),
        ),
      )
      expect(unknownHtml).toContain("Page not found")
    },
  )

  it("renders FamilySection, FamilyShowcaseCard, and ExtendedDemoCanvas cleanly", async () => {
    const html = await renderStreamToString(
      createElement(
        MemoryRouter,
        { initialEntries: ["/families/overlays"] },
        createElement(
          FamilySection,
          {
            title: "Extended Components",
            count: 1,
            description: "Adaptive components.",
          },
          createElement(
            FamilyShowcaseCard,
            { slug: "alert-drawer", fullWidth: true },
            createElement(ExtendedDemoCanvas, { name: "alert-drawer" }),
          ),
        ),
      ),
    )

    expect(html).toContain("<h2")
    expect(html).toContain("<h3")
    expect(html).toContain('id="alert-drawer"')
    expect(html).toContain('data-action="copy-cli"')
    expect(html).toContain('href="/docs/components/alert-drawer"')
    expect(html).not.toContain('href="/recipes/archive-project"')
    expect(html).toContain('data-extended-demo="alert-drawer-demo"')
    expect(html).toContain('data-slot="family-card-canvas"')
  })
})
