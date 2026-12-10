import fs from "node:fs"
import path from "node:path"
import { createElement } from "react"
import { renderToReadableStream, renderToStaticMarkup } from "react-dom/server"
import { MemoryRouter, Route, Routes } from "react-router"
import { describe, expect, it } from "vitest"

import reactRouterConfig from "../../react-router.config"
import {
  ADAPTIVE_BUILDER_PRESETS,
  BUILDER_COMPONENT_CATALOG,
  BUILDER_OVERLAY_CONTENT_CATALOG,
  buildSimulatedBreakpoints,
  createDefaultAssignment,
  generateAdaptiveRuntimeCode,
  generateInstallCommand,
  INITIAL_ADAPTIVE_BUILDER_CONFIG,
  resolveBuilderCascade,
  resolveOverlayContent,
  widthPxToBreakpoint,
  type AdaptiveBuilderConfig,
} from "../../src/playgrounds/adaptive-builder/adaptive-builder-model"
import { AdaptiveBuilderStage } from "../../src/playgrounds/adaptive-builder/adaptive-builder-stage"
import { AdaptiveBuilderPlayground } from "../../src/playgrounds/adaptive-builder-playground"
import {
  PLAYGROUND_CATALOG,
  PLAYGROUND_SLUGS,
} from "../../src/playgrounds/playground-catalog"
import {
  buildDefaultResponsiveInput,
  CASCADE_PRESETS,
  compileCascadeInspection,
  formatResponsiveProviderSnippet,
  INITIAL_CASCADE_CONFIG,
  ResolutionCascadePlayground,
  type CascadeWorkbenchConfig,
} from "../../src/playgrounds/resolution-cascade-playground"
import routeConfig from "../../src/routes"
import PlaygroundSlugPage, {
  meta as playgroundSlugMeta,
} from "../../src/routes/playgrounds.$slug"
import PlaygroundsIndexPage, {
  meta as playgroundsIndexMeta,
} from "../../src/routes/playgrounds.index"

async function renderStreamToString(
  element: React.ReactElement,
): Promise<string> {
  const stream = await renderToReadableStream(element)
  await stream.allReady
  return await new Response(stream).text()
}

describe("ResolutionCascadePlayground pure engine & SSR", () => {
  it("builds mobile-first ascending Resolution Cascade maps and resets Edge Direction across Surface changes", () => {
    const baseInput = buildDefaultResponsiveInput(INITIAL_CASCADE_CONFIG)
    expect(baseInput).toEqual({ md: "native" })

    const inspection = compileCascadeInspection(INITIAL_CASCADE_CONFIG)
    expect(inspection.compiled.table.base).toEqual({
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
    })
    expect(inspection.compiled.table.sm).toEqual({
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
    })
    expect(inspection.compiled.table.md).toEqual({ surface: "dialog" })
    expect(inspection.compiled.transitions).toEqual(["md"])

    // Switching Surface to Sheet without an explicit Edge Direction uses Sheet's defaultEdge ("right"),
    // rather than inheriting Drawer's "bottom" edge.
    const threeWay = CASCADE_PRESETS.find((p) => p.id === "three-way")!
    const threeWayInspection = compileCascadeInspection(threeWay.config)
    expect(threeWayInspection.compiled.table.base).toEqual({
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
    })
    expect(threeWayInspection.compiled.table.sm).toEqual({
      surface: "sheet",
      edge: "right",
    })
    expect(threeWayInspection.compiled.table.md).toEqual({
      surface: "sheet",
      edge: "right",
    })
    expect(threeWayInspection.compiled.table.lg).toEqual({ surface: "dialog" })
    expect(threeWayInspection.compiled.transitions).toEqual(["sm", "lg"])
  })

  it("emits canonical hyphenated literals from buildDefaultResponsiveInput and formats idiomatic JSX provider snippets including empty-object formatting", () => {
    const explicitEdgesConfig: CascadeWorkbenchConfig = {
      ...INITIAL_CASCADE_CONFIG,
      tiers: {
        base: { surface: "drawer", edge: "top" },
        sm: { surface: "sheet", edge: "left" },
        md: { surface: "inherit", edge: "default" },
        lg: { surface: "sheet", edge: "default" },
        xl: { surface: "inherit", edge: "default" },
        "2xl": { surface: "native", edge: "default" },
      },
      inputCapability: "coarse",
    }

    const built = buildDefaultResponsiveInput(explicitEdgesConfig)
    expect(built).toEqual({
      base: "drawer-top",
      sm: "sheet-left",
      lg: "sheet",
      "2xl": "native",
    })

    const inspection = compileCascadeInspection(explicitEdgesConfig)
    expect(
      formatResponsiveProviderSnippet({
        defaultResponsive: inspection.defaultResponsive,
        defaultEdge: inspection.defaultEdge,
        inputCapability: explicitEdgesConfig.inputCapability,
      }),
    ).toBe(
      [
        "<ResponsiveProvider",
        '  defaultResponsive={{ base: "drawer-top", sm: "sheet-left", lg: "sheet", "2xl": "native" }}',
        '  defaultEdge={{ drawer: "bottom", sheet: "right" }}',
        '  inputCapability="coarse"',
        "/>",
      ].join("\n"),
    )

    // All-inherit produces an empty map formatted cleanly as defaultResponsive={{}}
    const allInheritConfig: CascadeWorkbenchConfig = {
      ...INITIAL_CASCADE_CONFIG,
      tiers: {
        base: { surface: "inherit", edge: "default" },
        sm: { surface: "inherit", edge: "default" },
        md: { surface: "inherit", edge: "default" },
        lg: { surface: "inherit", edge: "default" },
        xl: { surface: "inherit", edge: "default" },
        "2xl": { surface: "inherit", edge: "default" },
      },
    }
    expect(buildDefaultResponsiveInput(allInheritConfig)).toEqual({})
    expect(
      formatResponsiveProviderSnippet({
        defaultResponsive: buildDefaultResponsiveInput(allInheritConfig),
        defaultEdge: { drawer: "bottom", sheet: "right" },
        inputCapability: "auto",
      }),
    ).toBe(
      [
        "<ResponsiveProvider",
        "  defaultResponsive={{}}",
        '  defaultEdge={{ drawer: "bottom", sheet: "right" }}',
        "/>",
      ].join("\n"),
    )

    // String breakpoint shorthand formats cleanly too
    expect(
      formatResponsiveProviderSnippet({
        defaultResponsive: "md",
        defaultEdge: { drawer: "top", sheet: "left" },
        inputCapability: "auto",
      }),
    ).toBe(
      [
        "<ResponsiveProvider",
        '  defaultResponsive="md"',
        '  defaultEdge={{ drawer: "top", sheet: "left" }}',
        "/>",
      ].join("\n"),
    )
  })

  it("renders ResolutionCascadePlayground cleanly without router context", () => {
    const html = renderToStaticMarkup(
      createElement(ResolutionCascadePlayground, {
        onBackToShowcase: () => {},
        backLabel: "Back to Playgrounds",
        asMain: false,
      }),
    )

    expect(html).toContain("Resolution Cascade Workbench")
    expect(html).toContain("Back to Playgrounds")
    expect(html).toContain("Default Fallback Surface")
    expect(html).toContain("Compiled Resolution Output")
    expect(html).toContain("Open Dialog Probe")
    expect(html).toContain("ByInput (Input Capability)")
    expect(html).not.toContain("<main")
    expect(html).not.toContain("<header")
  })
})

describe("Pure playground modules router/Fumadocs isolation", () => {
  it("contains zero react-router or fumadocs-* imports inside apps/docs/src/playgrounds/", () => {
    const playgroundsDir = path.resolve(
      import.meta.dirname,
      "../../src/playgrounds",
    )
    const files = fs
      .readdirSync(playgroundsDir)
      .filter((name) => /\.(ts|tsx)$/.test(name))

    expect(files.length).toBeGreaterThanOrEqual(11)

    for (const file of files) {
      const content = fs.readFileSync(path.join(playgroundsDir, file), "utf8")
      expect(content, `${file} must not import react-router`).not.toMatch(
        /from\s+["']react-router(?:\/[^"']*)?["']/,
      )
      expect(content, `${file} must not import fumadocs-*`).not.toMatch(
        /from\s+["'](?:fumadocs-|@fumadocs\/)[^"']*["']/,
      )
    }
  })
})

describe("/playgrounds/* route registration, prerendering, meta, and SSR", () => {
  it("registers and prerenders /playgrounds and all 4 /playgrounds/<slug> routes", () => {
    const routePaths = routeConfig.map((entry) => entry.path)
    expect(routePaths).toContain("playgrounds")
    expect(routePaths).toContain("playgrounds/:slug")

    expect(reactRouterConfig.prerender).toContain("/playgrounds")
    for (const slug of PLAYGROUND_SLUGS) {
      expect(reactRouterConfig.prerender).toContain(`/playgrounds/${slug}`)
    }
  })

  it("emits WebApplication + BreadcrumbList JSON-LD meta for /playgrounds and all 4 playground slugs, and noindex for unknown slugs", () => {
    const indexMeta = playgroundsIndexMeta()
    const indexLd = indexMeta.filter(
      (entry): entry is { "script:ld+json": Record<string, unknown> } =>
        typeof entry === "object" &&
        entry !== null &&
        "script:ld+json" in entry,
    )
    expect(indexLd).toHaveLength(2)
    expect(indexLd[0]?.["script:ld+json"]["@type"]).toBe("WebApplication")
    expect(indexLd[1]?.["script:ld+json"]["@type"]).toBe("BreadcrumbList")

    for (const slug of PLAYGROUND_SLUGS) {
      const slugMeta = playgroundSlugMeta({
        params: { slug },
        loaderData: undefined,
        matches: [],
        location: {
          pathname: `/playgrounds/${slug}`,
          search: "",
          hash: "",
          state: null,
          key: "",
        },
      } as never)
      const slugLd = slugMeta.filter(
        (entry): entry is { "script:ld+json": Record<string, unknown> } =>
          typeof entry === "object" &&
          entry !== null &&
          "script:ld+json" in entry,
      )
      expect(slugLd).toHaveLength(2)
      expect(slugLd[0]?.["script:ld+json"]["@type"]).toBe("WebApplication")
      expect(slugLd[1]?.["script:ld+json"]["@type"]).toBe("BreadcrumbList")
    }

    const notFoundMeta = playgroundSlugMeta({
      params: { slug: "unknown-lab" },
      loaderData: undefined,
      matches: [],
      location: {
        pathname: "/playgrounds/unknown-lab",
        search: "",
        hash: "",
        state: null,
        key: "",
      },
    } as never)
    const robots = notFoundMeta.find(
      (entry): entry is { name: string; content: string } =>
        typeof entry === "object" &&
        entry !== null &&
        "name" in entry &&
        entry.name === "robots",
    )
    expect(robots?.content).toBe("noindex, nofollow")
  })

  it("renders /playgrounds index wrapped in ShowcaseShell linking to all 5 playgrounds", () => {
    expect(PLAYGROUND_CATALOG).toHaveLength(5)

    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ["/playgrounds"] },
        createElement(PlaygroundsIndexPage),
      ),
    )

    expect(html).toContain('data-slot="navbar"')
    expect(html.match(/<header\b/g) ?? []).toHaveLength(1)
    expect(html.match(/<main\b/g) ?? []).toHaveLength(1)
    expect(html).toContain("<h1")
    expect(html).toContain("<h2")
    for (const slug of PLAYGROUND_SLUGS) {
      expect(html).toContain(`href="/playgrounds/${slug}"`)
    }
  })

  it(
    "renders chromeless /playgrounds/navbar with dock style/theme controls and ShowcaseShell-wrapped /playgrounds/{time-pickers,faceted-filter,resolution-cascade}",
    { timeout: 15_000 },
    async () => {
      const renderSlug = (slug: string) =>
        renderStreamToString(
          createElement(
            MemoryRouter,
            { initialEntries: [`/playgrounds/${slug}`] },
            createElement(
              Routes,
              null,
              createElement(Route, {
                path: "/playgrounds/:slug",
                element: createElement(PlaygroundSlugPage),
              }),
            ),
          ),
        )

      const navbarHtml = await renderSlug("navbar")
      expect(navbarHtml.match(/<header\b/g) ?? []).toHaveLength(0)
      expect(navbarHtml.match(/<main\b/g) ?? []).toHaveLength(1)
      expect(navbarHtml).toContain('data-testid="playground-control-dock"')
      expect(navbarHtml).toContain(
        'data-testid="navbar-playground-style-controls"',
      )
      expect(navbarHtml).toContain("Back to Playgrounds")
      expect(navbarHtml).toContain('aria-label="Design style"')
      expect(navbarHtml).toContain('aria-label="Theme"')

      const timeHtml = await renderSlug("time-pickers")
      expect(timeHtml.match(/<header\b/g) ?? []).toHaveLength(1)
      expect(timeHtml.match(/<main\b/g) ?? []).toHaveLength(1)
      expect(timeHtml).toContain('data-testid="time-pickers-playground-root"')
      expect(timeHtml).toContain("Back to Playgrounds")
      expect(timeHtml).toContain("VirtualKeyboardProvider Simulator")
      expect(timeHtml).toContain("DST Disambiguation")

      const facetHtml = await renderSlug("faceted-filter")
      expect(facetHtml.match(/<header\b/g) ?? []).toHaveLength(1)
      expect(facetHtml.match(/<main\b/g) ?? []).toHaveLength(1)
      expect(facetHtml).toContain(
        'data-testid="faceted-filter-playground-root"',
      )
      expect(facetHtml).toContain("Back to Playgrounds")
      const playgroundBody = facetHtml.slice(
        facetHtml.indexOf('data-testid="faceted-filter-playground-root"'),
      )
      const backLinkTag = /<a\b[^>]*href="\/playgrounds"[^>]*>/.exec(
        playgroundBody,
      )?.[0]
      expect(backLinkTag).toBeDefined()
      expect(backLinkTag).toContain("cn-button-variant-outline")
      expect(backLinkTag).toContain("cn-button-size-sm")
      expect(backLinkTag).not.toContain('role="button"')
      expect(backLinkTag).not.toContain('type="button"')
      expect(facetHtml).toContain("<h1")
      expect(facetHtml).toContain("<h2")
      expect(facetHtml).toContain("<h3")
      expect(facetHtml).toContain("<h4")
      expect(facetHtml).toContain("1,200 flat items")

      const adaptiveHtml = await renderSlug("adaptive")
      expect(adaptiveHtml.match(/<header\b/g) ?? []).toHaveLength(1)
      expect(adaptiveHtml.match(/<main\b/g) ?? []).toHaveLength(1)
      expect(adaptiveHtml).toContain(
        'data-testid="adaptive-builder-playground-root"',
      )
      expect(adaptiveHtml).toContain("Adaptive Composer Studio")
      expect(adaptiveHtml).toContain("Back to Playgrounds")
      expect(adaptiveHtml).toContain('data-slot="component-preview"')
      expect(adaptiveHtml).toContain("adaptive-builder")

      const cascadeHtml = await renderSlug("resolution-cascade")
      expect(cascadeHtml.match(/<header\b/g) ?? []).toHaveLength(1)
      expect(cascadeHtml.match(/<main\b/g) ?? []).toHaveLength(1)
      expect(cascadeHtml).toContain(
        'data-testid="resolution-cascade-playground-root"',
      )
      expect(cascadeHtml).toContain("Back to Playgrounds")
      expect(cascadeHtml).toContain("Compiled Resolution Output")

      const unknownHtml = await renderSlug("does-not-exist")
      expect(unknownHtml).toContain("Page not found")
    },
  )
})

describe("AdaptiveBuilderPlayground model, codegen & SSR", () => {
  it("resolves mobile-first breakpoint inheritance, width mapping, and simulated breakpoints", () => {
    const resolved = resolveBuilderCascade(INITIAL_ADAPTIVE_BUILDER_CONFIG)
    expect(resolved.base.assignment?.component).toBe("drawer")
    expect(resolved.base.isExplicit).toBe(true)
    expect(resolved.sm.assignment?.component).toBe("sheet")
    expect(resolved.md.assignment?.component).toBe("sheet")
    expect(resolved.md.isExplicit).toBe(false)
    expect(resolved.md.sourceBreakpoint).toBe("sm")
    expect(resolved.lg.assignment?.component).toBe("dialog")
    expect(resolved["2xl"].sourceBreakpoint).toBe("lg")

    expect(widthPxToBreakpoint(375)).toBe("base")
    expect(widthPxToBreakpoint(640)).toBe("sm")
    expect(widthPxToBreakpoint(768)).toBe("md")
    expect(widthPxToBreakpoint(1024)).toBe("lg")
    expect(widthPxToBreakpoint(1280)).toBe("xl")
    expect(widthPxToBreakpoint(1536)).toBe("2xl")

    expect(buildSimulatedBreakpoints("md")).toEqual({
      sm: "1px",
      md: "2px",
      lg: "99993px",
      xl: "99994px",
      "2xl": "99995px",
    })
  })

  it("generates minimal runtime TSX and CLI install commands for pure layouts, overlays, selection, and 2xl spreads", () => {
    const layoutPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "cards-table-split",
    )!
    const layoutCode = generateAdaptiveRuntimeCode(layoutPreset.config)
    expect(layoutCode).toContain(
      'import { Adaptive } from "@/components/ui/adaptive"',
    )
    expect(layoutCode).not.toContain("useAdaptiveOverlay")
    expect(layoutCode).not.toContain("useAdaptiveSelection")
    expect(generateInstallCommand(layoutPreset.config)).toBe(
      "pnpm dlx shadcn@latest add @systheme/adaptive card badge",
    )

    const selectionPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "accordion-tabs",
    )!
    const selectionCode = generateAdaptiveRuntimeCode(selectionPreset.config)
    expect(selectionCode).toContain(
      'const section = useAdaptiveSelection("overview")',
    )
    expect(selectionCode).toContain("<Accordion {...section.accordion}>")
    expect(selectionCode).toContain("<Tabs {...section.tabs}>")

    const custom2xlConfig: AdaptiveBuilderConfig = {
      tiers: {
        base: { component: "drawer", edge: "left", showSwipeHandle: false },
        sm: null,
        md: { component: "popover", edge: "top", align: "end" },
        lg: null,
        xl: null,
        "2xl": { component: "none" },
      },
      includeOverlaySync: true,
    }
    const customCode = generateAdaptiveRuntimeCode(custom2xlConfig)
    expect(customCode).toContain("const overlay = useAdaptiveOverlay()")
    expect(customCode).toContain('swipeDirection="left"')
    expect(customCode).toContain('side="top" align="end"')
    expect(customCode).toContain("overlay={overlay}")
    expect(customCode).toContain('{...{ "2xl": null }}')

    const alertPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "alert-drawer-dialog",
    )!
    const alertCode = generateAdaptiveRuntimeCode(alertPreset.config)
    expect(alertCode).toContain("const overlay = useAdaptiveOverlay()")
    expect(alertCode).toContain('<AlertDrawer {...overlay.root} edge="bottom">')
    expect(alertCode).toContain("<AlertDialog {...overlay.root}>")

    const hoverCardConfig: AdaptiveBuilderConfig = {
      tiers: {
        base: { component: "drawer", edge: "bottom", showSwipeHandle: true },
        sm: null,
        md: { component: "hover-card", edge: "top", align: "center" },
        lg: null,
        xl: null,
        "2xl": null,
      },
      includeOverlaySync: true,
    }
    const hoverCardCode = generateAdaptiveRuntimeCode(hoverCardConfig)
    expect(hoverCardCode).toContain("<HoverCard {...overlay.root}>")
    expect(hoverCardCode).toContain(
      '<HoverCardContent {...overlay.hoverCardContent} side="top" align="center">',
    )

    const unsyncedConfig: AdaptiveBuilderConfig = {
      ...custom2xlConfig,
      includeOverlaySync: false,
    }
    const unsyncedCode = generateAdaptiveRuntimeCode(unsyncedConfig)
    expect(unsyncedCode).not.toContain("useAdaptiveOverlay")
    expect(unsyncedCode).not.toContain("overlay={overlay}")
    expect(unsyncedCode).not.toContain("{...overlay.root}")
    expect(generateInstallCommand(unsyncedConfig)).not.toContain(
      "@systheme/use-adaptive-overlay",
    )

    const closeOptionsConfig: AdaptiveBuilderConfig = {
      tiers: {
        base: {
          component: "drawer",
          edge: "bottom",
          showSwipeHandle: true,
          showFooterClose: false,
        },
        sm: {
          component: "sheet",
          edge: "right",
          showCloseButton: false,
          showFooterClose: false,
        },
        md: null,
        lg: {
          component: "dialog",
          showCloseButton: false,
          showFooterClose: false,
        },
        xl: null,
        "2xl": null,
      },
      includeOverlaySync: true,
    }
    const closeOptionsCode = generateAdaptiveRuntimeCode(closeOptionsConfig)
    expect(closeOptionsCode).not.toContain("DrawerClose")
    expect(closeOptionsCode).not.toContain("SheetClose")
    expect(closeOptionsCode).toContain(
      '<SheetContent {...overlay.content} side="right" showCloseButton={false}>',
    )
    expect(closeOptionsCode).toContain(
      "<DialogContent {...overlay.content} showCloseButton={false}>",
    )
    expect(closeOptionsCode).toContain("<DialogFooter>")
    expect(closeOptionsCode).not.toContain("<DialogFooter showCloseButton>")
    expect(closeOptionsCode).not.toContain("XIcon")

    // Drawer corner X toggle (showCloseButton: true) emits XIcon + DrawerClose
    const drawerCornerCloseConfig: AdaptiveBuilderConfig = {
      tiers: {
        base: {
          component: "drawer",
          edge: "bottom",
          showSwipeHandle: true,
          showCloseButton: true,
          showFooterClose: false,
        },
        sm: null,
        md: null,
        lg: null,
        xl: null,
        "2xl": null,
      },
      includeOverlaySync: true,
    }
    const drawerCornerCloseCode = generateAdaptiveRuntimeCode(
      drawerCornerCloseConfig,
    )
    expect(drawerCornerCloseCode).toContain(
      'import { XIcon } from "lucide-react"',
    )
    expect(drawerCornerCloseCode).toContain("DrawerClose")
    expect(drawerCornerCloseCode).toContain(
      '<DrawerClose render={<Button variant="ghost" size="icon-sm" className="absolute top-3 right-3" />}><XIcon /><span className="sr-only">Close</span></DrawerClose>',
    )

    // Multi-view Drilldown preset & codegen
    const drilldownPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "drilldown-drawer-sheet-dialog",
    )!
    expect(drilldownPreset).toBeDefined()
    expect(drilldownPreset.label).toBe("Drilldown (Drawer → Sheet → Dialog)")
    expect(drilldownPreset.config.includeOverlaySync).toBe(true)
    expect(drilldownPreset.config.includeDrilldown).toBe(true)

    const drilldownCode = generateAdaptiveRuntimeCode(drilldownPreset.config)
    expect(drilldownCode).toContain(
      'import { useDrilldown } from "@/hooks/use-drilldown"',
    )
    expect(drilldownCode).toContain("useDrilldown(")
    expect(drilldownCode).toContain("{...drilldown.bindOverlay(overlay.root)}")
    expect(drilldownCode).toContain("<Drilldown controller={drilldown}>")
    expect(drilldownCode).toContain('<DrilldownView id="root">')
    expect(drilldownCode).toContain(
      '<DrilldownTrigger to="notifications">Notifications</DrilldownTrigger>',
    )
    expect(drilldownCode).toContain(
      '<DrilldownTrigger to="quiet-hours">Quiet hours</DrilldownTrigger>',
    )
    expect(generateInstallCommand(drilldownPreset.config)).toContain(
      "@systheme/drilldown",
    )

    // AlertDialog & AlertDrawer are NEVER bound to drilldown even when includeDrilldown is true
    const mixedAlertDrilldownConfig: AdaptiveBuilderConfig = {
      tiers: {
        base: { component: "alert-drawer", edge: "bottom" },
        sm: { component: "drawer", edge: "bottom", showSwipeHandle: true },
        md: { component: "alert-dialog" },
        lg: null,
        xl: null,
        "2xl": null,
      },
      includeOverlaySync: true,
      includeDrilldown: true,
    }
    const mixedAlertCode = generateAdaptiveRuntimeCode(
      mixedAlertDrilldownConfig,
    )
    expect(mixedAlertCode).toContain(
      '<Drawer {...drilldown.bindOverlay(overlay.root)} swipeDirection="down" showSwipeHandle>',
    )
    expect(mixedAlertCode).toContain(
      '<AlertDrawer {...overlay.root} edge="bottom">',
    )
    expect(mixedAlertCode).toContain("<AlertDialog {...overlay.root}>")
    expect(mixedAlertCode).not.toContain("<AlertDrawer {...drilldown.")
    expect(mixedAlertCode).not.toContain("<AlertDialog {...drilldown.")
  })

  it("renders AdaptiveBuilderPlayground cleanly without router context and without extra landmarks", () => {
    const html = renderToStaticMarkup(
      createElement(AdaptiveBuilderPlayground, {
        onBackToShowcase: () => {},
        backLabel: "Back to Playgrounds",
        asMain: false,
      }),
    )

    expect(html).toContain("Adaptive Composer Studio")
    expect(html).toContain("Generated runtime TSX")
    expect(html).toContain('data-testid="adaptive-builder-live-output"')
    expect(html).not.toContain("<main")
    expect(html).not.toContain("<header")
  })

  it("exposes all 32 catalog components, 14 overlay payloads, 21 presets, and generates accurate TSX + CLI for menus, nav, breadcrumb collapse, action-bar, pickers, staged drafts, and ByInput", () => {
    expect(BUILDER_COMPONENT_CATALOG).toHaveLength(32)
    expect(BUILDER_OVERLAY_CONTENT_CATALOG).toHaveLength(14)
    expect(ADAPTIVE_BUILDER_PRESETS).toHaveLength(21)

    // MenuList -> DropdownMenu / ContextMenu / Menubar
    const menuDropdownPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "menu-list-dropdown",
    )!
    const menuDropdownCode = generateAdaptiveRuntimeCode(
      menuDropdownPreset.config,
    )
    expect(menuDropdownCode).toContain("<MenuList")
    expect(menuDropdownCode).toContain("<DropdownMenu")
    expect(menuDropdownCode).toContain('from "@/components/ui/menu-list"')
    expect(menuDropdownCode).toContain("useDrilldown(")
    expect(generateInstallCommand(menuDropdownPreset.config)).toContain(
      "@systheme/menu-list",
    )

    const menuContextCode = generateAdaptiveRuntimeCode(
      ADAPTIVE_BUILDER_PRESETS.find((p) => p.id === "menu-list-context")!
        .config,
    )
    expect(menuContextCode).toContain("<ContextMenu>")
    expect(menuContextCode).toContain("{menuItems}")

    const menuMenubarCode = generateAdaptiveRuntimeCode(
      ADAPTIVE_BUILDER_PRESETS.find((p) => p.id === "menu-list-menubar")!
        .config,
    )
    expect(menuMenubarCode).toContain("<Menubar>")
    expect(menuMenubarCode).toContain("<MenubarTrigger>File</MenubarTrigger>")

    // NavList -> NavigationMenu
    const navPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "nav-list-navigation",
    )!
    const navCode = generateAdaptiveRuntimeCode(navPreset.config)
    expect(navCode).toContain('<NavList mode="drilldown"')
    expect(navCode).toContain("<NavigationMenu")
    expect(navCode).toContain(
      "<NavigationMenuList>{navItems}</NavigationMenuList>",
    )
    expect(generateInstallCommand(navPreset.config)).toContain(
      "@systheme/nav-list",
    )

    // ActionBar + Bulk actions
    const actionBarPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "action-bar-drawer",
    )!
    const actionBarCode = generateAdaptiveRuntimeCode(actionBarPreset.config)
    expect(actionBarCode).toContain("<ActionBar")
    expect(actionBarCode).toContain('position="bottom" anchor="center"')
    expect(actionBarCode).toContain("{bulkActionsContent}")
    expect(generateInstallCommand(actionBarPreset.config)).toContain(
      "@systheme/action-bar",
    )

    // DrawerKeyboardShell + CommandPanel
    const commandPalettePreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "command-palette",
    )!
    const commandPaletteCode = generateAdaptiveRuntimeCode(
      commandPalettePreset.config,
    )
    expect(commandPaletteCode).toContain("<DrawerKeyboardShell")
    expect(commandPaletteCode).toContain("<DrawerKeyboardShellBody>")
    expect(commandPaletteCode).toContain("{commandPalette}")
    expect(generateInstallCommand(commandPalettePreset.config)).toContain(
      "@systheme/drawer-keyboard-shell",
    )

    // useStagedValue with Date Picker, DateTimePicker, TimeRangePicker, FacetedFilter, Combobox
    const stagedDatePreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "date-picker-staged",
    )!
    const stagedDateCode = generateAdaptiveRuntimeCode(stagedDatePreset.config)
    expect(stagedDateCode).toContain(
      'import { useStagedValue } from "@/hooks/use-staged-value"',
    )
    expect(stagedDateCode).toContain("const staged = useStagedValue(")
    expect(stagedDateCode).toContain(
      "const stagedOverlay = staged.bindOverlay(overlay)",
    )
    expect(stagedDateCode).toContain("overlay={stagedOverlay}")
    expect(stagedDateCode).toContain("staged.discard()")
    expect(stagedDateCode).toContain("staged.commit()")
    expect(generateInstallCommand(stagedDatePreset.config)).toContain(
      "@systheme/use-staged-value",
    )

    const comboboxPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "combobox-inline-popup",
    )!
    const comboboxCode = generateAdaptiveRuntimeCode(comboboxPreset.config)
    expect(comboboxCode).toContain("<Combobox inline open")
    expect(comboboxCode).toContain("<ComboboxContent>")

    const facetedPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "faceted-filter-staged",
    )!
    const facetedCode = generateAdaptiveRuntimeCode(facetedPreset.config)
    expect(facetedCode).toContain("<FacetedFilterInline")
    expect(facetedCode).toContain("<FacetedFilter ")

    const dateTimeCode = generateAdaptiveRuntimeCode(
      ADAPTIVE_BUILDER_PRESETS.find((p) => p.id === "date-time-picker")!.config,
    )
    expect(dateTimeCode).toContain("<DateTimePickerPanel>")
    expect(dateTimeCode).toContain("<DateTimePickerTrigger")

    const timeRangeCode = generateAdaptiveRuntimeCode(
      ADAPTIVE_BUILDER_PRESETS.find((p) => p.id === "time-range-picker")!
        .config,
    )
    expect(timeRangeCode).toContain("<TimeRangePickerPanel>")
    expect(timeRangeCode).toContain("<TimeRangePickerTrigger")

    // ByInput & Navbar / ScrollProgress
    const byInputPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "by-input-capability",
    )!
    const byInputCode = generateAdaptiveRuntimeCode(byInputPreset.config)
    expect(byInputCode).toContain("<ByInput")
    expect(generateInstallCommand(byInputPreset.config)).toContain(
      "@systheme/by-input",
    )

    const navbarProgressPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "navbar-scroll-progress",
    )!
    const navbarProgressCode = generateAdaptiveRuntimeCode(
      navbarProgressPreset.config,
    )
    expect(navbarProgressCode).toContain("<NavbarProvider")
    expect(navbarProgressCode).toContain("<ScrollProgress ")

    // Responsive Breadcrumb Collapse preset (Drawer -> DropdownMenu -> standalone Breadcrumb)
    const breadcrumbPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "breadcrumb-collapse",
    )!
    expect(breadcrumbPreset).toBeDefined()
    expect(breadcrumbPreset.category).toBe("menus-nav")
    expect(breadcrumbPreset.config.overlayContent).toBe("breadcrumb-trail")
    expect(breadcrumbPreset.config.includeOverlaySync).toBe(true)

    const breadcrumbCode = generateAdaptiveRuntimeCode(breadcrumbPreset.config)
    expect(breadcrumbCode).toContain(
      'import { useBreadcrumbCollapse } from "@/hooks/use-breadcrumb-collapse"',
    )
    expect(breadcrumbCode).toContain('from "@/components/ui/breadcrumb"')
    expect(breadcrumbCode).toContain("<BreadcrumbEllipsis />")
    expect(breadcrumbCode).toContain("useAdaptiveOverlay()")
    expect(breadcrumbCode).toContain("<Drawer {...overlay.root}")
    expect(breadcrumbCode).toContain("<DropdownMenu {...overlay.root}>")
    expect(breadcrumbCode).toContain("<MenuList onClose={overlay.close}>")
    expect(breadcrumbCode).toContain(
      "lg={\n        renderBreadcrumbTrail()\n      }",
    )

    const breadcrumbCli = generateInstallCommand(breadcrumbPreset.config)
    expect(breadcrumbCli).toContain("@systheme/use-breadcrumb-collapse")
    expect(breadcrumbCli).toContain("breadcrumb")
    expect(breadcrumbCli).toContain("@systheme/menu-list")

    const standaloneBreadcrumbConfig: AdaptiveBuilderConfig = {
      tiers: {
        base: createDefaultAssignment("breadcrumb"),
        sm: null,
        md: null,
        lg: null,
        xl: null,
        "2xl": null,
      },
      includeOverlaySync: false,
    }
    const standaloneBreadcrumbCode = generateAdaptiveRuntimeCode(
      standaloneBreadcrumbConfig,
    )
    expect(standaloneBreadcrumbCode).toContain("useBreadcrumbCollapse(")
    expect(standaloneBreadcrumbCode).not.toContain("useAdaptiveOverlay")
    expect(generateInstallCommand(standaloneBreadcrumbConfig)).toContain(
      "@systheme/use-breadcrumb-collapse",
    )
    expect(generateInstallCommand(standaloneBreadcrumbConfig)).toContain(
      "breadcrumb",
    )

    // Backward-compat: includeDrilldown: true resolves overlayContent to "drilldown"
    expect(
      resolveOverlayContent({
        tiers: INITIAL_ADAPTIVE_BUILDER_CONFIG.tiers,
        includeOverlaySync: true,
        includeDrilldown: true,
      }),
    ).toBe("drilldown")
  })

  it("renders every preset and every catalog component cleanly via renderToStaticMarkup without SSR errors", () => {
    for (const preset of ADAPTIVE_BUILDER_PRESETS) {
      for (const bp of ["base", "md", "lg"] as const) {
        const html = renderToStaticMarkup(
          createElement(AdaptiveBuilderStage, {
            config: preset.config,
            simulationMode: "simulated",
            simulatedBreakpoint: bp,
          }),
        )
        expect(
          html,
          `Preset ${preset.id} at ${bp} should render live output`,
        ).toContain('data-testid="adaptive-builder-live-output"')
      }
    }

    for (const meta of BUILDER_COMPONENT_CATALOG) {
      const config: AdaptiveBuilderConfig = {
        tiers: {
          base: createDefaultAssignment(meta.id),
          sm: null,
          md: null,
          lg: null,
          xl: null,
          "2xl": null,
        },
        includeOverlaySync: true,
      }
      const html = renderToStaticMarkup(
        createElement(AdaptiveBuilderStage, {
          config,
          simulationMode: "simulated",
          simulatedBreakpoint: "base",
        }),
      )
      expect(
        html,
        `Component ${meta.id} should render cleanly via SSR`,
      ).toContain('data-testid="adaptive-builder-live-output"')
      const tsx = generateAdaptiveRuntimeCode(config)
      expect(tsx).toContain("export function AdaptiveExample()")
    }

    for (const payloadMeta of BUILDER_OVERLAY_CONTENT_CATALOG) {
      const config: AdaptiveBuilderConfig = {
        tiers: {
          base: createDefaultAssignment("drawer"),
          sm: null,
          md: createDefaultAssignment("dialog"),
          lg: null,
          xl: null,
          "2xl": null,
        },
        includeOverlaySync: true,
        overlayContent: payloadMeta.id,
        includeStagedValue: payloadMeta.supportsStagedValue,
      }
      const html = renderToStaticMarkup(
        createElement(AdaptiveBuilderStage, {
          config,
          simulationMode: "simulated",
          simulatedBreakpoint: "base",
        }),
      )
      expect(
        html,
        `Overlay payload ${payloadMeta.id} should render cleanly via SSR`,
      ).toContain('data-testid="adaptive-builder-live-output"')
    }
  })

  it("renders live Breadcrumb Collapse preset across base, sm, md, and lg breakpoints with real useBreadcrumbCollapse slicing", () => {
    const breadcrumbPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "breadcrumb-collapse",
    )!

    const baseHtml = renderToStaticMarkup(
      createElement(AdaptiveBuilderStage, {
        config: breadcrumbPreset.config,
        simulationMode: "simulated",
        simulatedBreakpoint: "base",
      }),
    )
    expect(baseHtml).toContain('data-testid="studio-breadcrumb-trail"')
    expect(baseHtml).toContain('data-collapsed="true"')
    expect(baseHtml).toContain('data-collapsed-count="3"')
    expect(baseHtml).toContain('data-slot="breadcrumb-ellipsis"')
    expect(baseHtml).toContain("3 segments collapsed in …")

    const smHtml = renderToStaticMarkup(
      createElement(AdaptiveBuilderStage, {
        config: breadcrumbPreset.config,
        simulationMode: "simulated",
        simulatedBreakpoint: "sm",
      }),
    )
    expect(smHtml).toContain('data-collapsed="true"')
    expect(smHtml).toContain('data-collapsed-count="2"')
    expect(smHtml).toContain("2 segments collapsed in …")

    const mdHtml = renderToStaticMarkup(
      createElement(AdaptiveBuilderStage, {
        config: breadcrumbPreset.config,
        simulationMode: "simulated",
        simulatedBreakpoint: "md",
      }),
    )
    expect(mdHtml).toContain('data-collapsed="true"')
    expect(mdHtml).toContain('data-collapsed-count="1"')
    expect(mdHtml).toContain('data-slot="breadcrumb-ellipsis"')
    expect(mdHtml).toContain("1 segment collapsed in …")

    const lgHtml = renderToStaticMarkup(
      createElement(AdaptiveBuilderStage, {
        config: breadcrumbPreset.config,
        simulationMode: "simulated",
        simulatedBreakpoint: "lg",
      }),
    )
    expect(lgHtml).toContain('data-collapsed="false"')
    expect(lgHtml).toContain('data-collapsed-count="0"')
    expect(lgHtml).not.toContain('data-slot="breadcrumb-ellipsis"')
    expect(lgHtml).toContain(
      "All 5 segments fit at lg — resize to md/sm/base to collapse middle items into …",
    )
    for (const label of [
      "Home",
      "Workspace",
      "Design System",
      "Components",
      "Breadcrumb",
    ]) {
      expect(lgHtml).toContain(label)
    }
  })
})
