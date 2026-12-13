import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { createMemoryRouter, MemoryRouter, RouterProvider } from "react-router"
import { describe, expect, it } from "vitest"

import reactRouterConfig from "../../react-router.config"
import { LandingHeroDemo } from "../../src/components/landing-hero-demo"
import { NotFoundApp } from "../../src/components/not-found-app"
import { ShowcaseShell } from "../../src/components/showcase-shell"
import {
  DEFAULT_SEARCH_DESTINATIONS,
  FAMILY_SEARCH_DESTINATIONS,
  filterCatalogQuickMatches,
  filterFamilyQuickMatches,
  flattenStaticSearchResults,
  getCatalogMatchHref,
  SITE_SEARCH_DESCRIPTION,
  SiteSearchProvider,
  SiteSearchTrigger,
} from "../../src/components/site-search"
import {
  UNIFIED_COMPONENT_MAP,
  type UnifiedCatalogItem,
} from "../../src/families/unified-catalog"
import App from "../../src/root"
import NotFoundRoute from "../../src/routes/404"
import ComponentsCatalogPage from "../../src/routes/components"
import HomePage, {
  CURATED_LANDING_SLUGS,
  meta as homeMeta,
} from "../../src/routes/home"
import { hasPreviewDemo } from "../../src/routes/preview.$demo"

describe("site-search static ZBSearch helpers & SSR seams", () => {
  it("flattens ZBSearch page, heading, prose, and table results cleanly", () => {
    const items = [
      {
        id: "p1",
        type: "page" as const,
        url: "/docs/components/adaptive-dialog",
        content: "Adaptive Dialog",
        breadcrumbs: ["Components", "Overlays"],
      },
      {
        id: "h1",
        type: "heading" as const,
        url: "/docs/components/adaptive-dialog#resolution-cascade",
        content: "Resolution Cascade",
        breadcrumbs: ["Adaptive Dialog"],
      },
      {
        id: "t1",
        type: "table" as const,
        id2: "ignored",
        columns: 2,
        rows: [
          {
            id: "r1",
            type: "text" as const,
            url: "/docs/components/adaptive-dialog#props",
            content: "responsive: ResponsiveOverlayInput",
            breadcrumbs: ["Adaptive Dialog", "Props"],
          },
          {
            id: "r2",
            type: "text" as const,
            url: "/docs/components/adaptive-dialog#props",
            content: "duplicate url row should be skipped",
          },
        ],
      },
    ]

    const flattened = flattenStaticSearchResults(items)
    expect(flattened).toEqual([
      {
        id: "p1",
        kind: "page",
        url: "/docs/components/adaptive-dialog",
        title: "Adaptive Dialog",
        breadcrumbs: ["Components", "Overlays"],
      },
      {
        id: "h1",
        kind: "heading",
        url: "/docs/components/adaptive-dialog#resolution-cascade",
        title: "Resolution Cascade",
        breadcrumbs: ["Adaptive Dialog"],
      },
      {
        id: "r1",
        kind: "text",
        url: "/docs/components/adaptive-dialog#props",
        title: "responsive: ResponsiveOverlayInput",
        breadcrumbs: ["Adaptive Dialog", "Props"],
      },
    ])
  })

  it("filters all 81 unified components and all 9 individual families with accurate hrefs and zero stale 30 copy", () => {
    const hybridMatches = filterCatalogQuickMatches("hybrid")
    expect(hybridMatches.map((entry) => entry.name).sort()).toEqual([
      "by-input",
    ])
    const byInputMatch = hybridMatches.find(
      (entry) => entry.name === "by-input",
    )!
    expect(getCatalogMatchHref(byInputMatch)).toBe("/docs/components/by-input")

    const menuMatches = filterCatalogQuickMatches("menu-list")
    expect(menuMatches.some((entry) => entry.name === "menu-list")).toBe(true)

    const codeBlockMatches = filterCatalogQuickMatches("code-block")
    expect(codeBlockMatches[0]?.name).toBe("code-block")
    expect(codeBlockMatches[0]?.source).toBe("stock")
    expect(getCatalogMatchHref(codeBlockMatches[0]!)).toBe(
      "/families/ai#code-block",
    )

    const carouselMatches = filterCatalogQuickMatches("carousel")
    expect(carouselMatches[0]?.name).toBe("carousel")
    expect(carouselMatches[0]?.source).toBe("stock")
    expect(getCatalogMatchHref(carouselMatches[0]!)).toBe(
      "/families/data-display#carousel",
    )

    expect(filterCatalogQuickMatches("")).toEqual([])
    expect(DEFAULT_SEARCH_DESTINATIONS.map((d) => d.url)).toEqual([
      "/",
      "/components",
      "/recipes",
      "/families",
      "/docs",
      "/playgrounds",
    ])

    const componentsDest = DEFAULT_SEARCH_DESTINATIONS.find(
      (d) => d.url === "/components",
    )
    expect(componentsDest?.subtitle).toContain("81")
    expect(componentsDest?.subtitle).toContain("9")
    expect(componentsDest?.subtitle).not.toMatch(/^30\b/)
    expect(SITE_SEARCH_DESCRIPTION).toContain("81")
    expect(SITE_SEARCH_DESCRIPTION).toContain("9")
    expect(SITE_SEARCH_DESCRIPTION).not.toContain("all 30")

    expect(FAMILY_SEARCH_DESTINATIONS.map((d) => d.url)).toEqual([
      "/families/overlays",
      "/families/menus",
      "/families/navigation",
      "/families/layout",
      "/families/pickers",
      "/families/forms",
      "/families/data-display",
      "/families/feedback",
      "/families/ai",
    ])
    expect(filterFamilyQuickMatches("AI").map((d) => d.url)).toContain(
      "/families/ai",
    )
    expect(filterFamilyQuickMatches("AI")[0]?.url).toBe("/families/ai")
    expect(filterFamilyQuickMatches("Forms").map((d) => d.url)).toContain(
      "/families/forms",
    )
    expect(filterFamilyQuickMatches("Feedback").map((d) => d.url)).toContain(
      "/families/feedback",
    )
    expect(filterFamilyQuickMatches("")).toEqual([])
  })

  it("matches space-separated multi-token queries across intervening words and fields in live quick-match site search", () => {
    const actionBar = UNIFIED_COMPONENT_MAP.get("action-bar")!
    const stockButton = UNIFIED_COMPONENT_MAP.get("button")!
    if (actionBar.source !== "extended") {
      throw new Error("Expected action-bar to be an extended catalog item")
    }

    const items: readonly UnifiedCatalogItem[] = [actionBar, stockButton]

    // Space-separated tokens match live descriptions with intervening words.
    expect(
      filterCatalogQuickMatches("floating toolbar", items).map((i) => i.name),
    ).toEqual(["action-bar"])
    expect(filterCatalogQuickMatches("floating action")[0]?.name).toBe(
      "action-bar",
    )
    expect(filterCatalogQuickMatches("adaptive")[0]?.name).toBe("adaptive")
    expect(filterCatalogQuickMatches("by-input")[0]?.name).toBe("by-input")
    expect(filterCatalogQuickMatches("by input")[0]?.name).toBe("by-input")
    expect(filterCatalogQuickMatches("menu list")[0]?.name).toBe("menu-list")
    expect(filterCatalogQuickMatches("action bar")[0]?.name).toBe("action-bar")
    expect(filterCatalogQuickMatches("command panel")[0]?.name).toBe(
      "command-panel",
    )
    expect(
      filterCatalogQuickMatches("  action   bar  ", items).map((i) => i.name),
    ).toEqual(["action-bar"])
    // Tokens spanning title/name + description match cleanly.
    expect(
      filterCatalogQuickMatches("action selection", items).map((i) => i.name),
    ).toEqual(["action-bar"])
    // All tokens must match (no partial OR matches) and whitespace-only queries return empty.
    expect(filterCatalogQuickMatches("action nonexistent", items)).toEqual([])
    expect(filterCatalogQuickMatches("   ", items)).toEqual([])

    // Live multi-token family quick matches work cleanly as well.
    expect(filterFamilyQuickMatches("ai chat").map((d) => d.url)).toContain(
      "/families/ai",
    )
    expect(filterFamilyQuickMatches("data display").map((d) => d.url)).toEqual([
      "/families/data-display",
    ])
  })

  it.each(["/404", "/404/"])(
    "prerenders %s with the same search subtree that hydrates standalone",
    (path) => {
      const router = createMemoryRouter(
        [
          {
            Component: App,
            children: [{ path: "/404", Component: NotFoundRoute }],
          },
        ],
        { initialEntries: [path] },
      )
      const html = renderToStaticMarkup(
        createElement(RouterProvider, { router }),
      )
      expect(html).toContain(renderToStaticMarkup(createElement(NotFoundRoute)))
    },
  )

  it("renders SiteSearchTrigger and NotFoundApp cleanly without router context", () => {
    const html = renderToStaticMarkup(
      createElement(
        SiteSearchProvider,
        null,
        createElement(SiteSearchTrigger, { label: "Search docs" }),
      ),
    )
    expect(html).toContain("Search docs")
    expect(html).toContain("⌘K")
    expect(html).toContain('data-slot="site-search-trigger"')

    const notFoundHtml = renderToStaticMarkup(createElement(NotFoundApp))
    expect(notFoundHtml).toContain("Page not found")
    expect(notFoundHtml).toContain('data-slot="site-search-trigger"')
    expect(notFoundHtml).toContain('href="/"')
    expect(notFoundHtml).toContain('href="/components"')
    expect(notFoundHtml).toContain('href="/families"')
    expect(notFoundHtml).toContain('href="/docs"')
    expect(notFoundHtml).toContain('href="/playgrounds"')
  })
})

describe("ShowcaseShell dogfooded Navbar & /components wrapping", () => {
  it("renders dogfooded contained glass Navbar with Nav Indicator, top-bar parity, and mobile drawer trigger", () => {
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ["/"] },
        createElement(
          ShowcaseShell,
          { activeNav: "home" },
          createElement("h1", null, "Landing"),
        ),
      ),
    )

    expect(html).toContain('data-slot="navbar"')
    expect(html).toContain('data-edge="top"')
    expect(html).toContain('data-chrome="contained"')
    expect(html).toContain('data-fill="glass"')
    expect(html).toContain('data-slot="navbar-nav"')
    expect(html).toContain('data-slot="site-search-trigger"')
    expect(html).not.toContain('aria-label="Design style"')
    expect(html).toContain('aria-label="Theme"')
    expect(html).toContain('aria-label="Open navigation menu"')
    expect(html).toContain('href="/"')
    expect(html).toContain('href="/components"')
    expect(html).toContain(">81<")
    expect(html).toContain('href="/families"')
    expect(html).toContain('href="/docs"')
    expect(html).toContain('href="/playgrounds"')
    expect(html).toContain("https://github.com/Jbmanllr/shadcn-extended")

    const headerMatches = html.match(/<header\b/g) ?? []
    const mainMatches = html.match(/<main\b/g) ?? []
    const navMatches = html.match(/<nav\b/g) ?? []
    expect(headerMatches).toHaveLength(1)
    expect(mainMatches).toHaveLength(1)
    expect(navMatches).toHaveLength(1)
  })

  it("wraps /components in ShowcaseShell with single banner/main landmarks, 81 default cards, source & 9-family filters, and /families link", () => {
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ["/components"] },
        createElement(ComponentsCatalogPage),
      ),
    )

    expect(html).toContain('data-slot="navbar"')
    expect(html).toContain('aria-current="page"')
    expect(html.match(/<header\b/g) ?? []).toHaveLength(1)
    expect(html.match(/<main\b/g) ?? []).toHaveLength(1)
    expect(html).toContain("<h1")
    expect(html).toContain("<h2")
    expect(html.match(/data-component-card="/g) ?? []).toHaveLength(81)
    expect(html).toContain('data-component-card="alert-drawer"')
    expect(html).toContain('data-component-card="code-block"')
    expect(html).toContain('href="/families"')
    expect(html).toContain("Extended")
    expect(html).toContain("Stock")
    expect(html).toContain("All")
    expect(html).toContain("Overlays")
    expect(html).toContain("Menus")
    expect(html).toContain("Navigation")
    expect(html).toContain("Layout")
    expect(html).toContain("Pickers")
    expect(html).toContain("Forms")
    expect(html).toContain("Data Display")
    expect(html).toContain("Feedback")
    expect(html).toContain("AI, Chat &amp; Code")
  })
})

describe("landing-hero preview registration & flagship Landing (/) showcase", () => {
  it("registers and prerenders /preview/landing-hero", () => {
    expect(hasPreviewDemo("landing-hero")).toBe(true)
    expect(hasPreviewDemo("menu-list-demo")).toBe(true)
    expect(hasPreviewDemo("does-not-exist")).toBe(false)
    expect(reactRouterConfig.prerender).toContain("/preview/landing-hero")
  })

  it("renders LandingHeroDemo with 3-way Adaptive overlay, ByInput Input Capability, and telemetry without a style selector", () => {
    const html = renderToStaticMarkup(createElement(LandingHeroDemo))
    expect(html).toContain("Adaptive Overlay")
    expect(html).toContain("ByInput")
    expect(html).toContain("Fine Pointer")
    expect(html).toContain("Coarse Touch")
    expect(html).toContain("Resolution Cascade")
    expect(html).not.toContain("Simulator Base UI style")
    expect(html).toContain('aria-label="Input Capability"')
    expect(html).toContain("data-surface=")
    expect(html).toContain(
      'aria-label="Hover info: Resolution Cascade details"',
    )
  })

  it("renders Landing (/) with ShowcaseShell, CLI pill, landing-hero preview, 6 vignettes, 3 pillars, and JSON-LD meta", () => {
    expect(CURATED_LANDING_SLUGS).toHaveLength(6)

    const metaList = homeMeta({
      loaderData: undefined,
      params: {},
      matches: [],
      location: { pathname: "/", search: "", hash: "", state: null, key: "" },
    } as never)
    const ldJson = metaList.filter(
      (entry) =>
        typeof entry === "object" &&
        entry !== null &&
        "script:ld+json" in entry,
    )
    expect(ldJson).toHaveLength(2)

    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ["/"] },
        createElement(HomePage),
      ),
    )

    expect(html).toContain('data-slot="navbar"')
    expect(html).toContain("<h1")
    expect(html).toContain('href="/components"')
    expect(html).toContain("Explore 81 Components")
    expect(html).toContain('href="/families"')
    expect(html).toContain('href="/docs"')
    expect(html).toContain("shadcn@latest add")
    expect(html).toContain('data-demo="landing-hero"')
    expect(html.match(/data-component-card=/g) ?? []).toHaveLength(6)
    expect(html).toContain('aria-label="Package manager"')
    expect(html).not.toContain('aria-label="Design style"')
    const pillars = html
      .split('aria-label="Architecture pillars"')[1]
      ?.split("</section>")[0]
    expect(pillars?.match(/<article\b/g)).toHaveLength(3)
  })
})
