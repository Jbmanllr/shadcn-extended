// @vitest-environment jsdom
import fs from "node:fs"
import path from "node:path"
import { createElement } from "react"
import {
  renderToReadableStream,
  renderToStaticMarkup,
  renderToString,
} from "react-dom/server"
import { MemoryRouter, Route, Routes } from "react-router"
import ts from "typescript"
import { assert, describe, expect, it, vi } from "vitest"

import {
  createTestRoot,
  renderHook,
} from "../../../../tests/setup/react-client"

import { cn } from "cn"
import { buttonVariants } from "@/components/ui/button"
import { ResponsiveProvider } from "@/components/ui/shadcn-extended/responsive-provider"

import { validateImportSpecifier } from "../../../../scripts/check-registry-invariants.mjs"
import {
  extractImportSpecifiers,
  ROOT_DIR,
  toPosixPath,
} from "../../../../scripts/lib/registry-scan.mjs"
import reactRouterConfig from "../../react-router.config"
import {
  PLAYGROUND_CATALOG,
  PLAYGROUND_SLUGS,
} from "../../src/lib/catalog/playgrounds"
import { NavbarPlayground } from "../../src/playgrounds/navbar-playground"
import { SCENARIO_CATALOG } from "../../src/playgrounds/navbar/workbench-model"
import {
  buildDefaultResponsiveInput,
  CASCADE_PRESETS,
  compileCascadeInspection,
  formatResponsiveProviderSnippet,
  INITIAL_CASCADE_CONFIG,
  ResolutionCascadePlayground,
  type CascadeWorkbenchConfig,
} from "../../src/playgrounds/resolution-cascade-playground"
import { useSimulatedVirtualKeyboard } from "../../src/playgrounds/use-simulated-virtual-keyboard"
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

  it("marks both horizontally scrollable Compiled Resolution Output <pre> regions keyboard-focusable (tabIndex=0)", ({
    onTestFinished,
  }) => {
    const root = createTestRoot()
    onTestFinished(() => {
      root.unmount()
    })

    root.render(createElement(ResolutionCascadePlayground, { asMain: false }))

    const preElements = Array.from(root.container.querySelectorAll("pre"))
    expect(preElements).toHaveLength(2)
    for (const pre of preElements) {
      expect(pre.getAttribute("tabindex")).toBe("0")
    }
    expect(
      root.container
        .querySelector('[data-testid="cascade-compiled-table-json"]')
        ?.getAttribute("tabindex"),
    ).toBe("0")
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

    const sources = new Set(
      files.map((file) =>
        toPosixPath(path.relative(ROOT_DIR, path.join(playgroundsDir, file))),
      ),
    )
    for (const entry of PLAYGROUND_CATALOG) {
      const declared = entry.sourcePaths.filter((source) =>
        source.startsWith("apps/docs/src/playgrounds/"),
      )
      expect(declared, entry.slug).not.toHaveLength(0)
      for (const source of declared)
        expect(sources.has(source), source).toBe(true)
    }

    for (const file of files) {
      const absolute = path.join(playgroundsDir, file)
      const content = fs.readFileSync(absolute, "utf8")
      const relPath = toPosixPath(path.relative(ROOT_DIR, absolute))
      const owners = PLAYGROUND_CATALOG.filter((entry) =>
        entry.sourcePaths.includes(relPath),
      )
      // Only the root WebKit suite imports the experimental portal.
      if (
        relPath !==
        "apps/docs/src/playgrounds/adaptive-builder/experimental-session-portal.ts"
      ) {
        expect(owners, relPath).not.toHaveLength(0)
      }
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

  it(
    "renders the Navbar Playground 4-Edge Workbench and all 14 canonical scenarios deterministically on SSR with zero warnings",
    { timeout: 15_000 },
    () => {
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})

      try {
        const workbenchHtml = renderToString(
          createElement(
            ResponsiveProvider,
            null,
            createElement(NavbarPlayground, { onBackToShowcase: () => {} }),
          ),
        )
        expect(workbenchHtml).toContain('data-slot="navbar"')
        expect(workbenchHtml).toContain('data-dock-corner="bottom-right"')
        expect(workbenchHtml).toContain("inspector-offset-top")
        expect(workbenchHtml).not.toMatch(/placeholder="[^"]*\.\.\./)
        expect(workbenchHtml).toContain("…")
        expect(workbenchHtml).not.toContain(
          'data-testid="keyboard-accessory-unavailable"',
        )

        for (const scenario of SCENARIO_CATALOG) {
          const scenarioHtml = renderToString(
            createElement(
              ResponsiveProvider,
              null,
              createElement(NavbarPlayground, {
                initialMode: "scenarios",
                initialScenarioId: scenario.id,
                onBackToShowcase: () => {},
              }),
            ),
          )
          expect(scenarioHtml).toContain('data-slot="navbar"')
          expect(scenarioHtml).not.toMatch(/placeholder="[^"]*\.\.\./)
          if (scenario.hasInternalAccessoryInput) {
            expect(scenarioHtml).not.toContain(
              'data-testid="keyboard-accessory-unavailable"',
            )
          } else {
            expect(scenarioHtml).toContain(
              'data-testid="keyboard-accessory-unavailable"',
            )
          }
        }

        expect(warnSpy).not.toHaveBeenCalled()
        expect(errorSpy).not.toHaveBeenCalled()
      } finally {
        warnSpy.mockRestore()
        errorSpy.mockRestore()
      }
    },
  )
})

describe("useSimulatedVirtualKeyboard descriptor and CSS cleanup", () => {
  it("defines navigator.virtualKeyboard while active and deletes it on cleanup when absent originally", ({
    onTestFinished,
  }) => {
    const initialDescriptor = Object.getOwnPropertyDescriptor(
      window.navigator,
      "virtualKeyboard",
    )
    Reflect.deleteProperty(window.navigator, "virtualKeyboard")
    const onResize = vi.fn()
    window.addEventListener("resize", onResize)
    onTestFinished(() => {
      window.removeEventListener("resize", onResize)
      if (initialDescriptor !== undefined) {
        Object.defineProperty(
          window.navigator,
          "virtualKeyboard",
          initialDescriptor,
        )
      } else {
        Reflect.deleteProperty(window.navigator, "virtualKeyboard")
      }
    })

    const hook = renderHook(
      ({ insetPx }: { readonly insetPx: number }) =>
        useSimulatedVirtualKeyboard(insetPx),
      { insetPx: 280 },
    )

    expect(
      (
        window.navigator as Navigator & {
          virtualKeyboard?: { boundingRect: { height: number } }
        }
      ).virtualKeyboard,
    ).toEqual({ boundingRect: { height: 280 } })
    expect(onResize).toHaveBeenCalledTimes(1)

    hook.rerender({ insetPx: 0 })
    expect(
      Object.getOwnPropertyDescriptor(window.navigator, "virtualKeyboard"),
    ).toBeUndefined()
    expect(onResize).toHaveBeenCalledTimes(2)
  })

  it("restores an existing navigator.virtualKeyboard descriptor and cleans up drawer CSS vars and style tag on unmount", ({
    onTestFinished,
  }) => {
    const initialDescriptor = Object.getOwnPropertyDescriptor(
      window.navigator,
      "virtualKeyboard",
    )
    const preexisting = {
      configurable: true,
      enumerable: true,
      writable: false,
      value: { boundingRect: { height: 12 }, overlaysContent: true },
    } satisfies PropertyDescriptor
    Object.defineProperty(window.navigator, "virtualKeyboard", preexisting)
    onTestFinished(() => {
      if (initialDescriptor !== undefined) {
        Object.defineProperty(
          window.navigator,
          "virtualKeyboard",
          initialDescriptor,
        )
      } else {
        Reflect.deleteProperty(window.navigator, "virtualKeyboard")
      }
    })

    function KeyboardProbe({ insetPx }: { readonly insetPx: number }) {
      useSimulatedVirtualKeyboard(insetPx, { syncDrawerCssVar: true })
      return null
    }

    const root = createTestRoot()
    root.render(createElement(KeyboardProbe, { insetPx: 320 }))

    expect(document.documentElement.dataset.playgroundOskActive).toBe("true")
    expect(
      document.documentElement.style.getPropertyValue(
        "--drawer-keyboard-inset",
      ),
    ).toBe("320px")
    expect(
      document.head.querySelector("style[data-playground-osk-style]"),
    ).not.toBeNull()

    root.unmount()

    expect(
      Object.getOwnPropertyDescriptor(window.navigator, "virtualKeyboard"),
    ).toEqual(preexisting)
    expect(document.documentElement.dataset.playgroundOskActive).toBeUndefined()
    expect(
      document.documentElement.style.getPropertyValue(
        "--drawer-keyboard-inset",
      ),
    ).toBe("")
    expect(
      document.head.querySelector("style[data-playground-osk-style]"),
    ).toBeNull()
  })
})
