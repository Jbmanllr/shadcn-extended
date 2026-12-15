import { parseAbsolute } from "@internationalized/date"
import fs from "node:fs"
import path from "node:path"
import { createElement } from "react"
import { renderToReadableStream, renderToStaticMarkup } from "react-dom/server"
import { MemoryRouter, Route, Routes } from "react-router"
import ts from "typescript"
import { assert, describe, expect, it } from "vitest"

import { validateImportSpecifier } from "../../../../scripts/check-registry-invariants.mjs"
import {
  extractImportSpecifiers,
  ROOT_DIR,
  toPosixPath,
} from "../../../../scripts/lib/registry-scan.mjs"
import { cn } from "cn"
import { buttonVariants } from "@/components/ui/button"
import { formatRegistryTarget } from "../../src/lib/cli-command"
import reactRouterConfig from "../../react-router.config"
import {
  ADAPTIVE_BUILDER_PRESETS,
  BUILDER_CONTAINER_CATALOG,
  BUILDER_CONTENT_CATALOG,
  getStudioPreset,
  getEffectiveBreadcrumbCollapseMap,
  buildSimulatedBreakpoints,
  configUsesOverlay,
  configUsesBreadcrumbCollapse,
  configUsesDrilldown,
  containerHasSettings,
  containerSupportsFooterClose,
  contentHasSettings,
  createDefaultContainer,
  createDefaultContent,
  getGroupedContainersForContent,
  INITIAL_ADAPTIVE_BUILDER_CONFIG,
  isContainerCustomized,
  isContentCustomized,
  pairSupportsStaged,
  reconcileContainerEdit,
  reconcileContentEdit,
  resolveBuilderCascade,
  type AdaptiveBuilderConfig,
} from "../../src/playgrounds/adaptive-builder/adaptive-builder-model"
import { generateStudioRecipe } from "../../src/playgrounds/adaptive-builder/codegen/recipe"
import {
  formatDateRangeShort,
  formatDateShort,
  formatDateTimeShort,
} from "../../src/playgrounds/adaptive-builder/adaptive-builder-payloads"
import {
  ContainerSettingsPopover,
  ContentSettingsPopover,
} from "../../src/playgrounds/adaptive-builder/adaptive-builder-settings-popover"
import { AdaptiveBuilderStage } from "../../src/playgrounds/adaptive-builder/adaptive-builder-stage"
import { studioPresetNames } from "../../src/lib/studio-presets"
import { BREAKPOINTS } from "../../src/shared/breakpoints"
import { AdaptiveBuilderPlayground } from "../../src/playgrounds/adaptive-builder-playground"
import {
  PLAYGROUND_CATALOG,
  PLAYGROUND_SLUGS,
} from "../../src/lib/catalog/playgrounds"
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
    expect(html).toContain("0px+")
    expect(html).toContain("768px (48rem)")
    expect(html).toContain("1536px (96rem)")
    expect(html).toContain("Compiled Resolution Output")
    expect(html).toContain("Open Dialog Probe")
    expect(html).toContain("ByInput (Input Capability)")
    expect(html).not.toContain("<main")
    expect(html).not.toContain("<header")
  })
})

describe("Pure playground modules router/Fumadocs isolation", () => {
  it("isolates playground modules from routers and includes local dependencies in sitemap dates", () => {
    const playgroundsDir = path.resolve(
      import.meta.dirname,
      "../../src/playgrounds",
    )
    const files = fs
      .readdirSync(playgroundsDir, { recursive: true, encoding: "utf8" })
      .filter((name) => /\.(ts|tsx)$/.test(name))

    expect(files.length).toBeGreaterThanOrEqual(11)

    for (const file of files) {
      const absolute = path.join(playgroundsDir, file)
      const content = fs.readFileSync(absolute, "utf8")
      const relPath = toPosixPath(path.relative(ROOT_DIR, absolute))
      const owners = PLAYGROUND_CATALOG.filter((entry) =>
        entry.sourcePaths.includes(relPath),
      )
      for (const specifier of extractImportSpecifiers(content, file)) {
        expect(validateImportSpecifier(specifier, relPath), file).toBeNull()
        if (!specifier.startsWith(".")) continue
        const target = ts.resolveModuleName(
          specifier.split("?")[0],
          absolute,
          {},
          ts.sys,
        ).resolvedModule
        assert.isDefined(target, `${file} imports ${specifier}`)
        const dependency = toPosixPath(
          path.relative(ROOT_DIR, target.resolvedFileName),
        )
        if (!dependency.startsWith("apps/docs/src/playgrounds/")) continue
        for (const owner of owners) {
          expect(owner.sourcePaths, `${owner.slug} uses ${file}`).toContain(
            dependency,
          )
        }
      }
    }
  })
})

describe("/playgrounds/* route registration, prerendering, meta, and SSR", () => {
  it("registers and prerenders /playgrounds and all /playgrounds/<slug> routes", () => {
    const routePaths = routeConfig.map((entry) => entry.path)
    expect(routePaths).toContain("playgrounds")
    expect(routePaths).toContain("playgrounds/:slug")

    expect(reactRouterConfig.prerender).toContain("/playgrounds")
    for (const slug of PLAYGROUND_SLUGS) {
      expect(reactRouterConfig.prerender).toContain(`/playgrounds/${slug}`)
    }
  })

  it("emits WebApplication + BreadcrumbList JSON-LD meta for /playgrounds and all playground slugs, and noindex for unknown slugs", () => {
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
    "renders chromeless /playgrounds/navbar with dock theme controls and ShowcaseShell-wrapped /playgrounds/{time-pickers,faceted-filter,resolution-cascade}",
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
      expect(navbarHtml).toContain("Back to Playgrounds")
      expect(navbarHtml).not.toContain('aria-label="Design style"')
      expect(navbarHtml).toContain('aria-label="Theme"')

      const timeHtml = await renderSlug("time-pickers")
      expect(timeHtml.match(/<header\b/g) ?? []).toHaveLength(1)
      expect(timeHtml.match(/<main\b/g) ?? []).toHaveLength(1)
      expect(timeHtml).toContain('data-testid="time-pickers-playground-root"')
      expect(timeHtml).toContain("Back to Playgrounds")
      expect(timeHtml).toContain("VirtualKeyboardProvider Simulator")
      expect(timeHtml).toContain(
        'data-testid="adaptive-drawer-composition-section"',
      )
      expect(timeHtml).toContain('data-testid="adaptive-time-picker-trigger"')
      expect(timeHtml).toContain(
        'data-testid="adaptive-time-range-picker-trigger"',
      )
      expect(timeHtml).toContain(
        'data-testid="adaptive-datetime-picker-trigger"',
      )
      expect(timeHtml).toContain("Daylight saving transition")
      expect(timeHtml).toContain("Date and time fields")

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
      const smallOutline = renderToStaticMarkup(
        createElement("a", {
          className: cn(buttonVariants({ variant: "outline", size: "sm" })),
        }),
      )
      const className = /class="([^"]+)"/
      expect(backLinkTag?.match(className)?.[1]).toBe(
        smallOutline.match(className)?.[1],
      )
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

const recipeCode = (config: AdaptiveBuilderConfig) =>
  generateStudioRecipe(config, formatRegistryTarget).code

describe("AdaptiveBuilderPlayground model, codegen & SSR", () => {
  it("exports a single editable Drawer when only its direction changes before a Dialog", () => {
    const config = INITIAL_ADAPTIVE_BUILDER_CONFIG
    expect(config.content.id).toBe("form")
    expect(resolveBuilderCascade(config)).toMatchObject({
      base: { container: { value: { id: "drawer", edge: "bottom" } } },
      sm: { container: { sourceBreakpoint: "base" } },
      md: { container: { value: { id: "drawer", edge: "right" } } },
      lg: { container: { value: { id: "dialog" } } },
      xl: { container: { sourceBreakpoint: "lg" } },
      "2xl": { container: { sourceBreakpoint: "lg" } },
    })
    const code = recipeCode(config)
    expect(code.match(/<Drawer\b/g)).toHaveLength(1)
    expect(code.match(/<Dialog\b/g)).toHaveLength(1)
  })

  it("keeps presentation settings on one surface across adjacent breakpoints", () => {
    const code = recipeCode({
      content: { id: "form" },
      surfaces: {
        base: { id: "drawer-keyboard-shell", showSwipeHandle: false },
        sm: { id: "drawer-keyboard-shell", edge: "top" },
        md: { id: "sheet" },
        lg: { id: "sheet", edge: "left", showCloseButton: false },
        xl: { id: "popover" },
        "2xl": { id: "popover", edge: "right", align: "end" },
      },
      includeOverlaySync: true,
    })
    expect(code.match(/<DrawerKeyboardShell\b/g)).toHaveLength(1)
    expect(code.match(/<Sheet\b/g)).toHaveLength(1)
    expect(code.match(/<Popover\b/g)).toHaveLength(1)
  })

  it("can move the close action from the footer to the corner without repeating the form", () => {
    const code = recipeCode({
      content: { id: "form" },
      surfaces: {
        base: { id: "drawer" },
        sm: { id: "drawer", showCloseButton: true, showFooterClose: false },
        md: { id: "dialog" },
        lg: { id: "dialog", showFooterClose: false },
      },
      includeOverlaySync: true,
    })
    expect(code.match(/<Drawer\b/g)).toHaveLength(1)
    expect(code.match(/<Dialog\b/g)).toHaveLength(1)
  })

  it("groups only surfaces compatible with the selected content", () => {
    expect(BUILDER_CONTAINER_CATALOG).toHaveLength(15)
    expect(BUILDER_CONTENT_CATALOG).toHaveLength(28)
    expect(ADAPTIVE_BUILDER_PRESETS).toHaveLength(29)
    expect(ADAPTIVE_BUILDER_PRESETS.map((preset) => preset.id).sort()).toEqual(
      Object.keys(studioPresetNames).sort(),
    )
    const time = ADAPTIVE_BUILDER_PRESETS.find(
      (preset) => preset.id === "time-picker",
    )!
    expect(resolveBuilderCascade(time.config).base.effectivePair).toMatchObject(
      {
        container: { id: "drawer", staged: true },
        content: { id: "time-picker" },
      },
    )
    expect(resolveBuilderCascade(time.config).md.effectivePair).toMatchObject({
      container: { id: "popover", staged: false },
      content: { id: "time-picker" },
    })

    const grouped = getGroupedContainersForContent("faceted-filter")
    expect(grouped.recommended.map((item) => item.id)).toEqual(
      expect.arrayContaining(["drawer", "popover"]),
    )
    expect(
      [...grouped.recommended, ...grouped.compatible].map((item) => item.id),
    ).not.toContain("dropdown-menu")
    expect(
      getGroupedContainersForContent("cards-table-split").compatible.map(
        (item) => item.id,
      ),
    ).toEqual(["dialog", "none"])

    expect(containerHasSettings("drawer", "form")).toBe(true)
    expect(containerHasSettings("inline", "form")).toBe(false)
    expect(containerHasSettings("none", "form")).toBe(false)
    expect(containerHasSettings("dropdown-menu", "menu-list")).toBe(false)
    expect(containerSupportsFooterClose("popover", "form")).toBe(true)
    expect(containerSupportsFooterClose("popover", "faceted-filter")).toBe(
      false,
    )
    expect(pairSupportsStaged("drawer", "faceted-filter")).toBe(true)
    expect(pairSupportsStaged("inline", "faceted-filter")).toBe(false)

    expect(contentHasSettings("tabs", "inline")).toBe(true)
    expect(contentHasSettings("scroll-progress", "inline")).toBe(true)
    expect(contentHasSettings("breadcrumb", "drawer")).toBe(true)
    expect(contentHasSettings("menu-list", "drawer")).toBe(true)
    expect(contentHasSettings("menu-list", "dropdown-menu")).toBe(false)
    expect(contentHasSettings("nav-list", "drawer")).toBe(true)
    expect(contentHasSettings("nav-list", "navigation-menu")).toBe(false)
    expect(contentHasSettings("tabs", "none")).toBe(false)
    expect(contentHasSettings("form", "drawer")).toBe(false)

    expect(
      isContainerCustomized(
        { ...createDefaultContainer("drawer"), staged: true },
        "faceted-filter",
      ),
    ).toBe(true)
    expect(
      isContainerCustomized(createDefaultContainer("drawer"), "faceted-filter"),
    ).toBe(false)
    expect(isContentCustomized({ id: "tabs", orientation: "vertical" })).toBe(
      true,
    )
    expect(isContentCustomized({ id: "tabs", orientation: "horizontal" })).toBe(
      false,
    )
  })

  it("shares the chosen content across every surface and never changes it on a surface edit", () => {
    const { config } = reconcileContentEdit(
      getStudioPreset("drawer-sheet-dialog").config,
      "time-picker",
    )
    const updated = reconcileContainerEdit(config, "md", "popover")
    const tiers = resolveBuilderCascade(updated)
    expect(
      Object.values(tiers).map((t) => t.effectivePair?.content.id),
    ).toEqual(Array(6).fill("time-picker"))
    expect(
      Object.values(tiers).map((t) => t.effectivePair?.container.id),
    ).toEqual(["drawer", "sheet", "popover", "dialog", "dialog", "dialog"])
    expect(reconcileContainerEdit(updated, "md", "dropdown-menu")).toBe(updated)
    expect(
      resolveBuilderCascade(reconcileContainerEdit(updated, "md", null)).md
        .container.sourceBreakpoint,
    ).toBe("sm")
  })

  it("inherits surfaces mobile-first and retains the content when hidden", () => {
    const form = getStudioPreset("drawer-sheet-dialog").config
    const resolved = resolveBuilderCascade(form)
    expect(resolved.base.container.value.id).toBe("drawer")
    expect(resolved.base.container.isExplicit).toBe(true)
    expect(resolved.base.effectivePair?.content.id).toBe("form")
    expect(resolved.base.isTransition).toBe(true)

    expect(resolved.sm.container.value.id).toBe("sheet")
    expect(resolved.sm.container.isExplicit).toBe(true)
    expect(resolved.sm.effectivePair?.content.id).toBe("form")
    expect(resolved.sm.isTransition).toBe(true)

    expect(resolved.md.container.value.id).toBe("sheet")
    expect(resolved.md.container.isExplicit).toBe(false)
    expect(resolved.md.container.sourceBreakpoint).toBe("sm")
    expect(resolved.md.isTransition).toBe(false)

    expect(resolved.lg.container.value.id).toBe("dialog")
    expect(resolved.lg.container.isExplicit).toBe(true)
    expect(resolved.lg.isTransition).toBe(true)
    expect(resolved["2xl"].container.sourceBreakpoint).toBe("lg")

    const containerSwapConfig = getStudioPreset("faceted-filter-staged").config
    const containerSwap = resolveBuilderCascade(containerSwapConfig)
    expect(containerSwap.base.effectivePair?.staged).toBe(true)
    expect(containerSwap.base.effectivePair?.usesNativePopup).toBe(false)
    expect(containerSwap.sm.isTransition).toBe(false)
    expect(containerSwap.md.container.value.id).toBe("popover")
    expect(containerSwap.md.container.isExplicit).toBe(true)
    expect(containerSwap.md.effectivePair?.content.id).toBe("faceted-filter")
    expect(containerSwap.md.effectivePair?.staged).toBe(false)
    expect(containerSwap.md.effectivePair?.usesNativePopup).toBe(true)
    expect(containerSwap.md.isTransition).toBe(true)

    const projects = getStudioPreset("cards-table-split").config
    const layout = resolveBuilderCascade(projects)
    expect(configUsesOverlay(projects)).toBe(false)
    expect(layout.base.effectivePair?.content.id).toBe("card-list")
    expect(layout.sm.isTransition).toBe(false)
    expect(layout.md.container.isExplicit).toBe(false)
    expect(layout.md.effectivePair?.content.id).toBe("data-table")
    expect(layout.md.isTransition).toBe(true)
    expect(layout.lg.isTransition).toBe(false)
    expect(layout.xl.effectivePair?.content.id).toBe("split-workbench")
    expect(layout.xl.isTransition).toBe(true)

    const hiddenTierConfig = reconcileContainerEdit(form, "md", "none")
    const hiddenResolved = resolveBuilderCascade(hiddenTierConfig)
    expect(hiddenResolved.md.effectivePair).toBeNull()
    expect(hiddenResolved.lg.effectivePair?.container.id).toBe("dialog")
    expect(hiddenResolved.lg.effectivePair?.content.id).toBe("form")

    expect(Object.values(buildSimulatedBreakpoints("base"))).toEqual([
      "99991px",
      "99992px",
      "99993px",
      "99994px",
      "99995px",
    ])
    expect(Object.values(buildSimulatedBreakpoints("2xl"))).toEqual([
      "1px",
      "2px",
      "3px",
      "4px",
      "5px",
    ])
    expect(buildSimulatedBreakpoints("md")).toEqual({
      sm: "1px",
      md: "2px",
      lg: "99993px",
      xl: "99994px",
      "2xl": "99995px",
    })
  })

  it("adjusts only incompatible surfaces on content change and keeps hidden and inherited widths", () => {
    const menu = getStudioPreset("menu-list-dropdown").config
    const custom = reconcileContainerEdit(menu, "xl", "none")
    const { config, notice } = reconcileContentEdit(custom, "time-picker")
    expect(notice).toContain("md")
    expect(config.surfaces).toEqual({
      base: menu.surfaces.base,
      md: createDefaultContainer("popover", "time-picker"),
      xl: { id: "none" },
    })
    expect(resolveBuilderCascade(config).lg.effectivePair?.content.id).toBe(
      "time-picker",
    )
    expect(reconcileContainerEdit(config, "base", null)).toBe(config)
    expect(reconcileContentEdit(config, "time-picker").config).toBe(config)
    expect(menu.surfaces.md?.id).toBe("dropdown-menu")
  })

  it("applies explicit content settings globally while Auto follows the available width", () => {
    const config = getStudioPreset("breadcrumb-collapse").config
    expect(getEffectiveBreadcrumbCollapseMap(config)).toEqual({
      base: 2,
      sm: 3,
      md: 4,
      lg: Infinity,
    })
    const custom = {
      ...config,
      content: { ...config.content, breadcrumbMaxItems: 3 },
    }
    expect(getEffectiveBreadcrumbCollapseMap(custom)).toEqual({ base: 3 })
  })

  it("addresses only registry targets and includes adaptive styles once", () => {
    const config = INITIAL_ADAPTIVE_BUILDER_CONFIG
    const url = generateStudioRecipe(config, (name) =>
      formatRegistryTarget(name, {
        addressing: "url",
        registryOrigin: "https://studio.example",
      }),
    ).installCommand
    const namespace = generateStudioRecipe(config, (name) =>
      formatRegistryTarget(name, {
        addressing: "namespace",
        namespacePrefix: "@local",
      }),
    ).installCommand
    const targets = url.split(" ").slice(4)
    expect(targets).toContain("drawer")
    expect(targets).toContain("input")
    expect(targets).toContain("field")
    expect(targets).not.toContain("label")
    expect(targets).toContain("https://studio.example/r/adaptive.json")
    expect(
      targets.filter(
        (target) =>
          target === "https://studio.example/r/adaptive-overlay-css.json",
      ),
    ).toHaveLength(1)
    expect(namespace.split(" ").slice(4)).toEqual(
      targets.map((target) =>
        target.replace(
          /^https:\/\/studio\.example\/r\/(.+)\.json$/,
          "@local/$1",
        ),
      ),
    )
  })

  const namespaceCommand = (config: AdaptiveBuilderConfig) =>
    generateStudioRecipe(config, (name) =>
      formatRegistryTarget(name, {
        addressing: "namespace",
        namespacePrefix: "@shadcn-extended",
      }),
    ).installCommand

  it("only installs the breakpoint hook for a standalone Drawer with four directions and sync off", () => {
    const config: AdaptiveBuilderConfig = {
      content: { id: "form" },
      surfaces: {
        base: { id: "drawer" },
        sm: { id: "drawer", edge: "right" },
        md: { id: "drawer", edge: "left" },
        lg: { id: "drawer", edge: "top" },
      },
      includeOverlaySync: false,
    }
    expect(
      namespaceCommand(config)
        .split(" ")
        .filter((target) => target.startsWith("@shadcn-extended/")),
    ).toEqual(["@shadcn-extended/use-responsive-surface"])
    const code = recipeCode(config)
    expect(code.match(/<Drawer\b/g)).toHaveLength(1)
    expect(code).not.toMatch(/<Adaptive\b/)
  })

  it.each([
    ["navigation-menu-overflow", "navigation-menu-overflow-list", "Pricing"],
    ["breadcrumb-overflow", "breadcrumb-overflow-list", "Settings"],
  ] as const)(
    "renders %s and installs adaptive panels only when selected",
    (id, host, destination) => {
      const { config } = ADAPTIVE_BUILDER_PRESETS.find(
        (preset) => preset.id === id,
      )!
      const standalone: AdaptiveBuilderConfig = {
        ...config,
        surfaces: { ...config.surfaces, base: { id: "dropdown-menu" } },
      }
      const targets = (value: AdaptiveBuilderConfig) =>
        namespaceCommand(value).split(" ").slice(4).sort()
      expect(targets(config)).toEqual(
        ["adaptive", host, "nav-list", "use-adaptive-overlay"]
          .map((item) => "@shadcn-extended/" + item)
          .sort(),
      )
      expect(targets(standalone)).toEqual(["@shadcn-extended/" + host])
      expect(configUsesOverlay(config)).toBe(true)
      expect(configUsesOverlay(standalone)).toBe(false)
      expect(configUsesDrilldown(config)).toBe(false)
      expect(configUsesBreadcrumbCollapse(config)).toBe(false)
      for (const value of [config, standalone]) {
        const html = renderToStaticMarkup(
          createElement(AdaptiveBuilderStage, {
            config: value,
            simulationMode: "simulated",
            simulatedBreakpoint: "md",
          }),
        )
        expect(html).toContain(destination)
      }
    },
  )

  it.each([
    "date-field",
    "time-field",
    "date-picker",
    "date-range-picker",
    "date-time-picker",
    "time-picker",
    "time-range-picker",
  ])("installs and renders %s with Adobe values", (id) => {
    const { config } = ADAPTIVE_BUILDER_PRESETS.find(
      (preset) => preset.id === id,
    )!
    expect(namespaceCommand(config)).toContain("@shadcn-extended/" + id)
    expect(recipeCode(config)).toContain('from "@internationalized/date"')
    expect(
      renderToStaticMarkup(
        createElement(AdaptiveBuilderStage, {
          config,
          simulationMode: "simulated",
          simulatedBreakpoint: "md",
        }),
      ),
    ).toContain("<button")
  })

  it("installs the UI used for each effective presentation", () => {
    const targets = (config: AdaptiveBuilderConfig) =>
      namespaceCommand(config).split(" ").slice(4)
    for (const id of [
      "navbar-scroll-progress",
      "by-input-capability",
      "breadcrumb-collapse",
    ]) {
      const { config } = ADAPTIVE_BUILDER_PRESETS.find(
        (preset) => preset.id === id,
      )!
      const installed = targets(config)
      expect(installed).not.toContain("badge")
      if (id !== "by-input-capability")
        expect(installed).not.toContain("button")
    }
    const select: AdaptiveBuilderConfig = {
      content: createDefaultContent("select"),
      surfaces: {
        base: createDefaultContainer("drawer"),
      },
      includeOverlaySync: true,
    }
    expect(targets(select)).toContain("radio-group")
    expect(targets(select)).not.toContain("select")
    const popover = reconcileContainerEdit(select, "md", "popover")
    expect(targets(popover)).toContain("select")
    expect(targets(popover)).not.toContain("popover")
  })

  it.each(BREAKPOINTS.filter((tier) => /^\d/.test(tier)))(
    "copies valid TSX for a persistent Select switching at %s",
    (tier) => {
      const code = recipeCode({
        content: createDefaultContent("select"),
        surfaces: {
          base: createDefaultContainer("drawer", "select"),
          [tier]: createDefaultContainer("popover", "select"),
        },
        includeOverlaySync: true,
      })
      expect(code).toContain(tier)
      const result = ts.transpileModule(code, {
        fileName: "AdaptiveExample.tsx",
        compilerOptions: {
          jsx: ts.JsxEmit.Preserve,
          target: ts.ScriptTarget.ESNext,
        },
        reportDiagnostics: true,
      })
      expect(result.diagnostics?.map((error) => error.messageText)).toEqual([])
    },
  )

  it("generates accurate runtime TSX and CLI install commands across presets, staged pairs, menus, combobox, breadcrumb, pure layouts, and 2xl spreads", () => {
    // Cards -> Table -> Split (0 B overlay hook)
    const layoutPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "cards-table-split",
    )!
    const layoutCode = recipeCode(layoutPreset.config)
    expect(layoutCode).toContain(
      'import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"',
    )
    expect(layoutCode).not.toContain("useAdaptiveOverlay")
    expect(layoutCode).not.toContain("useAdaptiveSelection")
    expect(layoutCode).not.toContain("useStagedValue")
    const layoutCommand = namespaceCommand(layoutPreset.config).split(" ")
    expect(layoutCommand.slice(0, 4)).toEqual([
      "pnpm",
      "dlx",
      "shadcn@latest",
      "add",
    ])
    expect(layoutCommand.slice(4).sort()).toEqual([
      "@shadcn-extended/adaptive",
      "badge",
      "button",
      "card",
      "table",
    ])

    // Accordion -> Tabs (useAdaptiveSelection, 0 B overlay hook)
    const selectionPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "accordion-tabs",
    )!
    const selectionCode = recipeCode(selectionPreset.config)
    expect(selectionCode).toContain("useAdaptiveSelection")
    expect(selectionCode).toContain("<Accordion")
    expect(selectionCode).toContain("<Tabs")
    expect(selectionCode).not.toContain("useAdaptiveOverlay")
    expect(namespaceCommand(selectionPreset.config)).toContain(
      "@shadcn-extended/use-adaptive-selection",
    )

    // Drawer [staged] -> Popover [immediate]
    const stagedDatePreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "date-picker-staged",
    )!
    const stagedDateCode = recipeCode(stagedDatePreset.config)
    expect(stagedDateCode).toContain(
      'import { useStagedValue } from "@/hooks/use-staged-value"',
    )
    expect(stagedDateCode).toContain("useStagedValue(")
    expect(stagedDateCode).toContain("staged.bindOverlay(")
    expect(stagedDateCode).toContain("staged.draft")
    expect(stagedDateCode).toContain("staged.committed")
    expect(stagedDateCode).toContain("new Intl.DateTimeFormat(")
    expect(stagedDateCode).not.toContain("date-fns")
    expect(namespaceCommand(stagedDatePreset.config)).toContain(
      "@shadcn-extended/use-staged-value",
    )

    // Calendar range (Drawer -> Popover) uses Intl.DateTimeFormat with zero date-fns imports
    const calendarRangeCode = recipeCode({
      content: createDefaultContent("calendar-range"),
      surfaces: {
        base: createDefaultContainer("drawer", "calendar-range"),
        md: createDefaultContainer("popover", "calendar-range"),
      },
      includeOverlaySync: true,
    })
    expect(calendarRangeCode).toContain("new Intl.DateTimeFormat(")
    expect(calendarRangeCode).toContain("MONTH_DAY_FORMATTER.format(")
    expect(calendarRangeCode).not.toContain("date-fns")

    // FacetedFilter (Drawer [staged] -> native Popover [immediate])
    const facetedPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "faceted-filter-staged",
    )!
    const facetedCode = recipeCode(facetedPreset.config)
    expect(facetedCode).toContain("<FacetedFilterInline")
    expect(facetedCode).toContain("<FacetedFilter")
    expect(facetedCode).toContain("useStagedValue")
    expect(namespaceCommand(facetedPreset.config)).toContain(
      "@shadcn-extended/faceted-filter",
    )

    // MenuList -> DropdownMenu (strict Base UI modal={overlay.modal === true})
    const menuDropdownPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "menu-list-dropdown",
    )!
    const menuDropdownCode = recipeCode(menuDropdownPreset.config)
    expect(menuDropdownCode).toContain("<MenuList")
    expect(menuDropdownCode).toContain("<DropdownMenu")
    expect(menuDropdownCode).toContain("modal={overlay.modal === true}")
    expect(menuDropdownCode).toContain(
      'from "@/components/ui/shadcn-extended/menu-list"',
    )
    expect(menuDropdownCode).toContain("useMenuListSession(")
    expect(namespaceCommand(menuDropdownPreset.config)).toContain(
      "@shadcn-extended/menu-list",
    )

    const menuContextPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "menu-list-context",
    )!
    const menuContextCode = recipeCode(menuContextPreset.config)
    expect(menuContextCode).toContain("<ContextMenu")
    const menuContextBaseHtml = renderToStaticMarkup(
      createElement(AdaptiveBuilderStage, {
        config: menuContextPreset.config,
        simulationMode: "simulated",
        simulatedBreakpoint: "base",
      }),
    )
    expect(menuContextBaseHtml).toContain('data-slot="context-menu-trigger"')
    expect(menuContextBaseHtml).toContain("Right-click or long-press here")

    const menuMenubarPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "menu-list-menubar",
    )!
    const menuMenubarCode = recipeCode(menuMenubarPreset.config)
    expect(menuMenubarCode).toContain("<Menubar")
    const menuMenubarBaseHtml = renderToStaticMarkup(
      createElement(AdaptiveBuilderStage, {
        config: menuMenubarPreset.config,
        simulationMode: "simulated",
        simulatedBreakpoint: "base",
      }),
    )
    expect(menuMenubarBaseHtml).toContain('data-slot="menubar"')
    expect(menuMenubarBaseHtml).toContain(">File<")
    expect(menuMenubarBaseHtml).toContain(">Edit<")
    expect(menuMenubarBaseHtml).toContain(">View<")

    const persistentSelectConfig: AdaptiveBuilderConfig = {
      content: createDefaultContent("select"),
      surfaces: {
        base: createDefaultContainer("drawer", "select"),
        md: createDefaultContainer("popover", "select"),
      },
      includeOverlaySync: true,
    }
    const persistentSelectCode = recipeCode(persistentSelectConfig)
    expect(persistentSelectCode).toContain("<Select")
    expect(namespaceCommand(persistentSelectConfig).split(" ")).toContain(
      "radio-group",
    )
    const persistentSelectBaseHtml = renderToStaticMarkup(
      createElement(AdaptiveBuilderStage, {
        config: persistentSelectConfig,
        simulationMode: "simulated",
        simulatedBreakpoint: "base",
      }),
    )
    expect(persistentSelectBaseHtml).toContain('data-slot="select-trigger"')

    // NavList -> NavigationMenu
    const navPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "nav-list-navigation",
    )!
    const navCode = recipeCode(navPreset.config)
    expect(navCode).toContain("<NavList")
    expect(navCode).toContain("<NavigationMenu")
    expect(namespaceCommand(navPreset.config)).toContain(
      "@shadcn-extended/nav-list",
    )

    // Combobox Inline -> Native Popup (strict Base UI modal={false})
    const comboboxPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "combobox-inline-popup",
    )!
    const comboboxCode = recipeCode(comboboxPreset.config)
    expect(comboboxCode).toContain("<Combobox")
    expect(comboboxCode).toContain("modal={false}")
    expect(comboboxCode).toContain("<ComboboxContent")
    expect(namespaceCommand(comboboxPreset.config)).toContain("combobox")

    // Breadcrumb Collapse (Drawer -> DropdownMenu -> Inline)
    const breadcrumbPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "breadcrumb-collapse",
    )!
    expect(breadcrumbPreset.surface).toBe("Breadcrumb")
    const breadcrumbCode = recipeCode(breadcrumbPreset.config)
    expect(breadcrumbCode).toContain(
      'import { useBreadcrumbCollapse } from "@/hooks/use-breadcrumb-collapse"',
    )
    expect(breadcrumbCode).toContain('from "@/components/ui/breadcrumb"')
    expect(breadcrumbCode).toContain("<BreadcrumbEllipsis")
    expect(breadcrumbCode).toContain("useAdaptiveOverlay()")
    expect(breadcrumbCode).toContain("modal={overlay.modal === true}")
    const breadcrumbCli = namespaceCommand(breadcrumbPreset.config)
    expect(breadcrumbCli).toContain("@shadcn-extended/use-breadcrumb-collapse")
    expect(breadcrumbCli).toContain("breadcrumb")
    expect(breadcrumbCli).toContain("@shadcn-extended/menu-list")

    // ActionBar + Bulk Actions, Command Palette, Alert, Drilldown, Temporal Pickers, ByInput, Navbar/ScrollProgress
    const actionBarPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "action-bar-drawer",
    )!
    expect(recipeCode(actionBarPreset.config)).toContain("<ActionBar")
    expect(namespaceCommand(actionBarPreset.config)).toContain(
      "@shadcn-extended/action-bar",
    )

    const commandPalettePreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "command-palette",
    )!
    expect(recipeCode(commandPalettePreset.config)).toContain(
      "<DrawerKeyboardShell",
    )
    expect(namespaceCommand(commandPalettePreset.config)).toContain(
      "@shadcn-extended/drawer-keyboard-shell",
    )

    const alertPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "alert-drawer-dialog",
    )!
    const alertCode = recipeCode(alertPreset.config)
    expect(alertCode).toContain("<AlertDrawer")
    expect(alertCode).toContain("<AlertDialog")

    const drilldownPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "drilldown-drawer-sheet-dialog",
    )!
    const drilldownCode = recipeCode(drilldownPreset.config)
    expect(drilldownCode).toContain("useDrilldown(")
    expect(drilldownCode).toContain("drilldown.bindOverlay(")
    expect(drilldownCode).toContain("<Drilldown")

    const dateTimeCode = recipeCode(
      ADAPTIVE_BUILDER_PRESETS.find((p) => p.id === "date-time-picker")!.config,
    )
    expect(dateTimeCode).toContain("<DateTimePickerPanel")
    expect(dateTimeCode).toContain("<DateTimePickerTrigger")
    expect(dateTimeCode).toContain("new Intl.DateTimeFormat(")
    expect(dateTimeCode).not.toContain("date-fns")

    const timeRangeCode = recipeCode(
      ADAPTIVE_BUILDER_PRESETS.find((p) => p.id === "time-range-picker")!
        .config,
    )
    expect(timeRangeCode).toContain("<TimeRangePickerPanel")
    expect(timeRangeCode).toContain("<TimeRangePickerApply")

    const byInputPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "by-input-capability",
    )!
    expect(recipeCode(byInputPreset.config)).toContain("<ByInput")
    expect(namespaceCommand(byInputPreset.config)).toContain(
      "@shadcn-extended/by-input",
    )

    const navbarProgressPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "navbar-scroll-progress",
    )!
    const navbarProgressCode = recipeCode(navbarProgressPreset.config)
    expect(navbarProgressCode).toContain("<NavbarProvider")
    expect(navbarProgressCode).toContain("<ScrollProgress")

    // Custom 2xl spread, HoverCard, and unsynced overlay toggle
    const custom2xlConfig: AdaptiveBuilderConfig = {
      content: createDefaultContent("form"),
      surfaces: {
        base: { id: "drawer", edge: "left", showSwipeHandle: false },
        md: { id: "popover", edge: "top", align: "end" },
        "2xl": createDefaultContainer("none"),
      },
      includeOverlaySync: true,
    }
    const customCode = recipeCode(custom2xlConfig)
    expect(customCode).toContain("useAdaptiveOverlay()")
    expect(customCode).toContain('swipeDirection="left"')
    expect(customCode).toContain('side="top"')
    expect(customCode).toContain('align="end"')
    expect(customCode).toContain("overlay={overlay}")
    expect(customCode).toContain('{...{ "2xl": null }}')

    const hoverCardConfig: AdaptiveBuilderConfig = {
      content: createDefaultContent("form"),
      surfaces: {
        base: createDefaultContainer("drawer"),
        md: { id: "hover-card", edge: "top", align: "center" },
      },
      includeOverlaySync: true,
    }
    const hoverCardCode = recipeCode(hoverCardConfig)
    expect(hoverCardCode).toContain("<HoverCard")
    expect(hoverCardCode).toContain('swipeDirection="down"')
    expect(hoverCardCode).toContain("overlay.hoverCardContent")

    const unsyncedConfig: AdaptiveBuilderConfig = {
      ...custom2xlConfig,
      includeOverlaySync: false,
    }
    const unsyncedCode = recipeCode(unsyncedConfig)
    expect(unsyncedCode).not.toContain("useAdaptiveOverlay")
    expect(unsyncedCode).not.toContain("overlay={overlay}")
    expect(unsyncedCode).not.toContain("{...overlay.root}")
    expect(namespaceCommand(unsyncedConfig)).not.toContain(
      "@shadcn-extended/use-adaptive-overlay",
    )

    // Standalone inline Breadcrumb uses useBreadcrumbCollapse with 0 B overlay hook
    const standaloneBreadcrumbConfig: AdaptiveBuilderConfig = {
      content: createDefaultContent("breadcrumb"),
      surfaces: {
        base: createDefaultContainer("inline"),
      },
      includeOverlaySync: false,
    }
    const standaloneBreadcrumbCode = recipeCode(standaloneBreadcrumbConfig)
    expect(standaloneBreadcrumbCode).toContain("useBreadcrumbCollapse(")
    expect(standaloneBreadcrumbCode).not.toContain("useAdaptiveOverlay")
    expect(namespaceCommand(standaloneBreadcrumbConfig)).toContain(
      "@shadcn-extended/use-breadcrumb-collapse",
    )
  })

  it("emits @shadcn-extended/adaptive-overlay-css for multi-tier Dialog/Sheet compositions without DrawerKeyboardShell and omits duplicates", () => {
    // Multi-tier Sheet -> Dialog without DrawerKeyboardShell emits adaptive-overlay-css
    const sheetDialogConfig: AdaptiveBuilderConfig = {
      content: createDefaultContent("form"),
      surfaces: {
        base: createDefaultContainer("sheet"),
        md: createDefaultContainer("dialog"),
      },
      includeOverlaySync: true,
    }
    const sheetDialogCli = namespaceCommand(sheetDialogConfig)
    expect(sheetDialogCli).toContain("@shadcn-extended/adaptive-overlay-css")
    expect(sheetDialogCli).toContain("@shadcn-extended/use-adaptive-overlay")
    expect(sheetDialogCli).not.toContain(
      "@shadcn-extended/drawer-keyboard-shell",
    )

    // Built-in multi-tier presets using Dialog/Sheet without DrawerKeyboardShell emit adaptive-overlay-css
    const drawerDialogPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "drawer-dialog",
    )!
    expect(namespaceCommand(drawerDialogPreset.config)).toContain(
      "@shadcn-extended/adaptive-overlay-css",
    )
    const drawerSheetDialogPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "drawer-sheet-dialog",
    )!
    expect(namespaceCommand(drawerSheetDialogPreset.config)).toContain(
      "@shadcn-extended/adaptive-overlay-css",
    )

    // Multi-tier Sheet -> Inline emits adaptive-overlay-css
    const sheetInlineConfig: AdaptiveBuilderConfig = {
      content: createDefaultContent("form"),
      surfaces: {
        base: createDefaultContainer("sheet"),
        md: createDefaultContainer("inline"),
      },
      includeOverlaySync: true,
    }
    expect(namespaceCommand(sheetInlineConfig)).toContain(
      "@shadcn-extended/adaptive-overlay-css",
    )

    // Command Palette preset includes drawer-keyboard-shell (which pulls adaptive-overlay-css transitively) -> no duplicate
    const commandPalettePreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "command-palette",
    )!
    const commandPaletteCli = namespaceCommand(commandPalettePreset.config)
    expect(commandPaletteCli).toContain(
      "@shadcn-extended/drawer-keyboard-shell",
    )
    expect(commandPaletteCli).not.toContain(
      "@shadcn-extended/adaptive-overlay-css",
    )

    // AlertDrawer -> Dialog pulls drawer-keyboard-shell -> adaptive-overlay-css transitively -> no duplicate
    const alertDrawerDialogConfig: AdaptiveBuilderConfig = {
      content: createDefaultContent("alert-confirm"),
      surfaces: {
        base: createDefaultContainer("alert-drawer"),
        md: createDefaultContainer("dialog"),
      },
      includeOverlaySync: true,
    }
    const alertDrawerDialogCli = namespaceCommand(alertDrawerDialogConfig)
    expect(alertDrawerDialogCli).toContain("@shadcn-extended/alert-drawer")
    expect(alertDrawerDialogCli).not.toContain(
      "@shadcn-extended/adaptive-overlay-css",
    )

    // Single-tier modal Dialog and single-tier modal Sheet omit adaptive-overlay-css
    const singleDialogConfig: AdaptiveBuilderConfig = {
      content: createDefaultContent("form"),
      surfaces: {
        base: createDefaultContainer("dialog"),
      },
      includeOverlaySync: true,
    }
    expect(namespaceCommand(singleDialogConfig)).not.toContain(
      "@shadcn-extended/adaptive-overlay-css",
    )

    const singleSheetConfig: AdaptiveBuilderConfig = {
      content: createDefaultContent("form"),
      surfaces: {
        base: createDefaultContainer("sheet"),
      },
      includeOverlaySync: true,
    }
    expect(namespaceCommand(singleSheetConfig)).not.toContain(
      "@shadcn-extended/adaptive-overlay-css",
    )

    // Inline-only composition omits adaptive-overlay-css
    const layoutPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "cards-table-split",
    )!
    expect(namespaceCommand(layoutPreset.config)).not.toContain(
      "@shadcn-extended/adaptive-overlay-css",
    )
  })

  it("renders AdaptiveBuilderPlayground cleanly via SSR without extra landmarks", () => {
    const html = renderToStaticMarkup(
      createElement(AdaptiveBuilderPlayground, {
        formatRegistryTarget,
        onBackToShowcase: () => {},
        backLabel: "Back to Playgrounds",
        asMain: false,
      }),
    )

    expect(html).toContain("Adaptive Composer Studio")
    expect(html).toContain("Edit composition")
    expect(html).toContain('data-slot="drawer-trigger"')
    expect(html).not.toContain('id="studio-sync-overlay"')
    expect(html).toContain("View code")
    expect(html).not.toContain('data-testid="adaptive-builder-code-output"')
    expect(html).toContain('data-testid="adaptive-builder-live-output"')
    expect(html).not.toContain("<main")
    expect(html).not.toContain("<header")
    expect(html).not.toContain("Overlay Content")
  })

  it("renders ContainerSettingsPopover and ContentSettingsPopover cleanly via SSR with zero dead buttons", () => {
    // Zero dead buttons when container or content has no configurable settings
    expect(
      renderToStaticMarkup(
        createElement(ContainerSettingsPopover, {
          breakpoint: "base",
          container: createDefaultContainer("inline"),
          contentId: "form",
          isExplicit: true,
          sourceBreakpoint: "base",
          includeOverlaySync: true,
          onPatch: () => {},
          onResetDefaults: () => {},
        }),
      ),
    ).toBe("")

    expect(
      renderToStaticMarkup(
        createElement(ContentSettingsPopover, {
          content: createDefaultContent("form"),
          onPatch: () => {},
          onResetDefaults: () => {},
        }),
      ),
    ).toBe("")

    // Customized drawer trigger renders accessible settings button + indicator dot
    const customizedTriggerHtml = renderToStaticMarkup(
      createElement(ContainerSettingsPopover, {
        breakpoint: "base",
        container: { ...createDefaultContainer("drawer"), staged: true },
        contentId: "faceted-filter",
        isExplicit: true,
        sourceBreakpoint: "base",
        includeOverlaySync: true,
        onPatch: () => {},
        onResetDefaults: () => {},
      }),
    )
    expect(customizedTriggerHtml).toContain(
      "Drawer settings at base (customized)",
    )
    expect(customizedTriggerHtml).toContain("bg-primary")
    expect(customizedTriggerHtml).not.toContain("data-inherited")

    // Inherited trigger marks data-inherited and omits customized dot
    const inheritedTriggerHtml = renderToStaticMarkup(
      createElement(ContainerSettingsPopover, {
        breakpoint: "md",
        container: { ...createDefaultContainer("drawer"), staged: true },
        contentId: "faceted-filter",
        isExplicit: false,
        sourceBreakpoint: "base",
        includeOverlaySync: true,
        onPatch: () => {},
        onResetDefaults: () => {},
      }),
    )
    expect(inheritedTriggerHtml).toContain(
      "Drawer settings at md, inherited from base",
    )
    expect(inheritedTriggerHtml).toContain("data-inherited")
    expect(inheritedTriggerHtml).not.toContain("bg-primary")

    // Content settings trigger for tabs renders cleanly
    const tabsTriggerHtml = renderToStaticMarkup(
      createElement(ContentSettingsPopover, {
        content: { id: "tabs", orientation: "vertical" },
        onPatch: () => {},
        onResetDefaults: () => {},
      }),
    )
    expect(tabsTriggerHtml).toContain("Tabs settings (customized)")
    expect(tabsTriggerHtml).toContain("bg-primary")
  })

  it("server-renders every preset, container and content type", () => {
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
      const presetTsx = recipeCode(preset.config)
      expect(presetTsx).toContain("export function AdaptiveExample()")
      expect(presetTsx).not.toContain("date-fns")
    }

    for (const containerMeta of BUILDER_CONTAINER_CATALOG) {
      const config: AdaptiveBuilderConfig = {
        content: createDefaultContent(containerMeta.canonicalContent),
        surfaces: {
          base: createDefaultContainer(
            containerMeta.id,
            containerMeta.canonicalContent,
          ),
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
        `Container ${containerMeta.id} should render cleanly via SSR`,
      ).toContain('data-testid="adaptive-builder-live-output"')
      expect(recipeCode(config)).toContain("export function AdaptiveExample()")
    }

    for (const contentMeta of BUILDER_CONTENT_CATALOG) {
      const containerId = contentMeta.recommendedContainers[0]
      const config: AdaptiveBuilderConfig = {
        content: createDefaultContent(contentMeta.id),
        surfaces: {
          base: createDefaultContainer(containerId, contentMeta.id),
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
        `Content ${contentMeta.id} should render cleanly via SSR`,
      ).toContain('data-testid="adaptive-builder-live-output"')
      const contentTsx = recipeCode(config)
      expect(contentTsx).toContain("export function AdaptiveExample()")
      expect(contentTsx).not.toContain("date-fns")
    }
  })

  it("formats Adaptive Builder date, date-range, and date-time summaries deterministically without date-fns", () => {
    expect(formatDateShort(undefined)).toBe("None")
    expect(formatDateShort(new Date(2026, 4, 14))).toBe("May 14, 2026")

    expect(formatDateRangeShort(undefined)).toBe("None")
    expect(
      formatDateRangeShort({ from: new Date(2026, 4, 14), to: undefined }),
    ).toBe("May 14")
    expect(
      formatDateRangeShort({
        from: new Date(2026, 4, 14),
        to: new Date(2026, 4, 18),
      }),
    ).toBe("May 14 – May 18")

    expect(formatDateTimeShort(null)).toBe("None")
    // The Studio picker displays New York wall time across both DST offsets.
    expect(
      formatDateTimeShort(
        parseAbsolute("2026-05-14T13:05:00Z", "America/New_York"),
      ),
    ).toBe("May 14, 09:05")
    expect(
      formatDateTimeShort(
        parseAbsolute("2026-05-14T04:15:00Z", "America/New_York"),
      ),
    ).toBe("May 14, 00:15")
    expect(
      formatDateTimeShort(
        parseAbsolute("2026-01-15T04:30:00Z", "America/New_York"),
      ),
    ).toBe("Jan 14, 23:30")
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

    const smHtml = renderToStaticMarkup(
      createElement(AdaptiveBuilderStage, {
        config: breadcrumbPreset.config,
        simulationMode: "simulated",
        simulatedBreakpoint: "sm",
      }),
    )
    expect(smHtml).toContain('data-collapsed="true"')
    expect(smHtml).toContain('data-collapsed-count="2"')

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
