import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { MemoryRouter } from "react-router"
import { describe, expect, it } from "vitest"

import reactRouterConfig from "../../react-router.config"
import { LandingHeroDemo } from "../../src/components/landing-hero-demo"
import { NotFoundApp } from "../../src/components/not-found-app"
import { ShowcaseShell } from "../../src/components/showcase-shell"
import {
  DEFAULT_SEARCH_DESTINATIONS,
  filterCatalogQuickMatches,
  flattenStaticSearchResults,
  SiteSearchProvider,
  SiteSearchTrigger,
} from "../../src/components/site-search"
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
        url: "/docs/components/responsive-dialog",
        content: "Responsive Dialog",
        breadcrumbs: ["Components", "Overlays"],
      },
      {
        id: "h1",
        type: "heading" as const,
        url: "/docs/components/responsive-dialog#resolution-cascade",
        content: "Resolution Cascade",
        breadcrumbs: ["Responsive Dialog"],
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
            url: "/docs/components/responsive-dialog#props",
            content: "responsive: ResponsiveOverlayInput",
            breadcrumbs: ["Responsive Dialog", "Props"],
          },
          {
            id: "r2",
            type: "text" as const,
            url: "/docs/components/responsive-dialog#props",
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
        url: "/docs/components/responsive-dialog",
        title: "Responsive Dialog",
        breadcrumbs: ["Components", "Overlays"],
      },
      {
        id: "h1",
        kind: "heading",
        url: "/docs/components/responsive-dialog#resolution-cascade",
        title: "Resolution Cascade",
        breadcrumbs: ["Responsive Dialog"],
      },
      {
        id: "r1",
        kind: "text",
        url: "/docs/components/responsive-dialog#props",
        title: "responsive: ResponsiveOverlayInput",
        breadcrumbs: ["Responsive Dialog", "Props"],
      },
    ])
  })

  it("filters 30 catalog components across title, slug, category, and adaptation", () => {
    const hybridMatches = filterCatalogQuickMatches("hybrid")
    expect(hybridMatches.map((entry) => entry.name)).toEqual(["hybrid-tooltip"])

    const dialogMatches = filterCatalogQuickMatches("responsive-dialog")
    expect(
      dialogMatches.some((entry) => entry.name === "responsive-dialog"),
    ).toBe(true)

    expect(filterCatalogQuickMatches("")).toEqual([])
    expect(DEFAULT_SEARCH_DESTINATIONS.map((d) => d.url)).toEqual([
      "/",
      "/components",
      "/families",
      "/docs",
      "/playgrounds",
    ])
  })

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
    expect(notFoundHtml).toContain('href="/docs"')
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
    expect(html).toContain('aria-label="Design style"')
    expect(html).toContain('aria-label="Theme"')
    expect(html).toContain('aria-label="Open navigation menu"')
    expect(html).toContain('href="/"')
    expect(html).toContain('href="/components"')
    expect(html).toContain(">93<")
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

  it("wraps /components in ShowcaseShell with single banner/main landmarks, 93 default cards, source & 9-family filters, and /families link", () => {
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
    expect(html.match(/data-component-card="/g) ?? []).toHaveLength(93)
    expect(html).toContain('data-component-card="responsive-dialog"')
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
    expect(hasPreviewDemo("responsive-dialog-demo")).toBe(true)
    expect(hasPreviewDemo("does-not-exist")).toBe(false)
    expect(reactRouterConfig.prerender).toContain("/preview/landing-hero")
  })

  it("renders LandingHeroDemo with 3-way ResponsiveDialog, HybridTooltip Input Capability, telemetry, and 5 styles", () => {
    const html = renderToStaticMarkup(createElement(LandingHeroDemo))
    expect(html).toContain("ResponsiveDialog")
    expect(html).toContain("HybridTooltip")
    expect(html).toContain("Fine Pointer")
    expect(html).toContain("Coarse Touch")
    expect(html).toContain("Resolution Cascade")
    expect(html).toContain("Nova")
    expect(html).toContain("Vega")
    expect(html).toContain("Maia")
    expect(html).toContain("Lyra")
    expect(html).toContain("Mira")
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
    expect(html).toContain('href="/docs"')
    expect(html).toContain("shadcn@latest add")
    expect(html).toContain('data-demo="landing-hero"')
    expect(html.match(/data-component-card=/g) ?? []).toHaveLength(6)
    expect(html).toContain("Resolution Cascade")
    expect(html).toContain("5 Base UI Styles Live")
    expect(html).toContain("Agent &amp; LLM Ready")
  })
})
