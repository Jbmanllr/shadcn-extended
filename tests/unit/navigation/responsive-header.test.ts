import { createElement } from "react"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  ResponsiveHeader,
  ResponsiveHeaderBar,
  ResponsiveHeaderProvider,
  useResponsiveHeaderLayout,
  useResponsiveHeaderScroll,
} from "@/components/ui/responsive-header-core"
import {
  compileResponsiveHeaderTable,
  getHeaderScrollPaddingTop,
  getHeaderTopOffsetValue,
  getHeaderTrackHeight,
  HEADER_PRESET_DEFINITIONS,
  resolveHeaderVisualAxes,
  type HeaderAxisConfigInput,
  type HeaderPreset,
} from "@/lib/responsive-header-engine"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { useHeaderRetractionLockContext } from "@/lib/header-retraction-lock-context"
import {
  responsiveConfig,
  type ResponsiveConfig,
} from "@/lib/responsive-config"

afterEach(() => {
  vi.restoreAllMocks()
})

describe("responsive-header-engine presets and orthogonal axes", () => {
  it("defines all 5 canonical presets with expected default axes and opt-in density omitted", () => {
    const presets: readonly HeaderPreset[] = [
      "solid",
      "glass",
      "morph-pill",
      "floating-pill",
      "minimal",
    ]
    expect(Object.keys(HEADER_PRESET_DEFINITIONS).sort()).toEqual(
      [...presets].sort(),
    )

    // Default preset is "solid"
    const defaultCompiled = compileResponsiveHeaderTable({})
    expect(defaultCompiled.transitions).toEqual([])
    expect(defaultCompiled.table.base.preset).toBe("solid")
    expect(defaultCompiled.table.base.behavior).toBe("sticky")
    expect(defaultCompiled.table.base.flow).toBe("inline")
    expect(defaultCompiled.table.base.atTop).toEqual({
      chrome: "full",
      fill: "solid",
      border: "hairline",
      shadow: "none",
      topOffset: "none",
      density: undefined,
    })
    expect(defaultCompiled.table.base.scrolled).toEqual({
      chrome: "full",
      fill: "solid",
      border: "hairline",
      shadow: "sm",
      topOffset: "none",
      density: undefined,
    })

    // "morph-pill" morphs from transparent full hero overlay to floating glass pill
    const morphCompiled = compileResponsiveHeaderTable({ preset: "morph-pill" })
    expect(morphCompiled.transitions).toEqual([])
    expect(morphCompiled.table.base.behavior).toBe("sticky")
    expect(morphCompiled.table.base.flow).toBe("overlay")
    expect(morphCompiled.table.base.tierUsesGlass).toBe(true)
    expect(morphCompiled.table.base.maxScrollTopOffset).toBe("md")
    expect(morphCompiled.table.base.atTop).toEqual({
      chrome: "full",
      fill: "transparent",
      border: "none",
      shadow: "none",
      topOffset: "none",
      density: undefined,
    })
    expect(morphCompiled.table.base.scrolled).toEqual({
      chrome: "pill",
      fill: "glass",
      border: "hairline",
      shadow: "md",
      topOffset: "md",
      density: undefined,
    })

    // "floating-pill" stays floating glass pill at top and scrolled
    const floatingCompiled = compileResponsiveHeaderTable({
      preset: "floating-pill",
    })
    expect(floatingCompiled.table.base.flow).toBe("overlay")
    expect(floatingCompiled.table.base.atTop.chrome).toBe("pill")
    expect(floatingCompiled.table.base.atTop.topOffset).toBe("md")
    expect(floatingCompiled.table.base.atTop.fill).toBe("glass")
    expect(floatingCompiled.table.base.scrolled.shadow).toBe("md")

    // "minimal" is retractable inline, transparent at top -> solid hairline on scroll
    const minimalCompiled = compileResponsiveHeaderTable({ preset: "minimal" })
    expect(minimalCompiled.table.base.behavior).toBe("retractable")
    expect(minimalCompiled.table.base.flow).toBe("inline")
    expect(minimalCompiled.table.base.tierUsesGlass).toBe(false)
    expect(minimalCompiled.table.base.atTop.fill).toBe("transparent")
    expect(minimalCompiled.table.base.scrolled.fill).toBe("solid")
  })

  it("enforces type-level invariant that behavior and flow are Breakpoint-only while visual axes accept scroll/landmark maps", () => {
    const validInput: HeaderAxisConfigInput<"base" | "md", "hero" | "pricing"> =
      {
        preset: { base: "solid", md: "morph-pill" },
        behavior: { base: "retractable", md: "sticky" },
        flow: { base: "inline", md: "overlay" },
        chrome: {
          base: "full",
          md: { atTop: "full", scrolled: "pill", landmarks: { hero: "pill" } },
        },
        fill: {
          atTop: "transparent",
          scrolled: "glass",
          landmarks: { pricing: "solid" },
        },
        density: {
          base: "sm",
          md: { atTop: "lg", scrolled: "sm", landmarks: { pricing: "xs" } },
        },
      }

    const invalidBehavior: HeaderAxisConfigInput = {
      // @ts-expect-error behavior must not accept a scroll map
      behavior: { atTop: "static", scrolled: "sticky" },
    }
    const invalidFlow: HeaderAxisConfigInput = {
      // @ts-expect-error flow must not accept a scroll map
      flow: { atTop: "overlay", scrolled: "inline" },
    }

    expect(validInput.preset).toBeDefined()
    expect(invalidBehavior).toBeDefined()
    expect(invalidFlow).toBeDefined()
  })
})

describe("responsive-header-engine anti-impossible-state guards", () => {
  it("normalizes omitted topOffset from chrome ('pill' -> 'md', otherwise 'none')", () => {
    const pillOverride = compileResponsiveHeaderTable({
      preset: "solid",
      chrome: { atTop: "contained", scrolled: "pill" },
    })
    expect(pillOverride.table.base.atTop.topOffset).toBe("none")
    expect(pillOverride.table.base.scrolled.topOffset).toBe("md")

    const containedOverride = compileResponsiveHeaderTable({
      preset: "floating-pill",
      chrome: "contained",
    })
    expect(containedOverride.table.base.atTop.topOffset).toBe("none")
    expect(containedOverride.table.base.scrolled.topOffset).toBe("none")
  })

  it("clamps explicit topOffset to 'none' on chrome='full' with a deduplicated dev warning", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    const first = compileResponsiveHeaderTable({
      preset: "solid",
      chrome: "full",
      topOffset: "md",
    })
    expect(first.table.base.atTop.topOffset).toBe("none")
    expect(first.table.base.scrolled.topOffset).toBe("none")
    expect(warnSpy).toHaveBeenCalledTimes(1)

    // Compiling a different config with the same invalid combination deduplicates the warning
    const second = compileResponsiveHeaderTable({
      preset: "glass",
      chrome: "full",
      topOffset: "md",
    })
    expect(second.table.base.atTop.topOffset).toBe("none")
    expect(warnSpy).toHaveBeenCalledTimes(1)

    // Explicit topOffset on chrome="contained" is preserved without warning
    const validContained = compileResponsiveHeaderTable({
      preset: "solid",
      chrome: "contained",
      topOffset: "sm",
    })
    expect(validContained.table.base.atTop.topOffset).toBe("sm")
    expect(warnSpy).toHaveBeenCalledTimes(1)
  })

  it("cancels preset-inherited shadows when consumer overrides fill='transparent', while honoring explicit shadow", () => {
    const canceled = compileResponsiveHeaderTable({
      preset: "solid",
      fill: "transparent",
    })
    expect(canceled.table.base.atTop.shadow).toBe("none")
    expect(canceled.table.base.scrolled.shadow).toBe("none")

    const canceledMorphScrolled = compileResponsiveHeaderTable({
      preset: "morph-pill",
      fill: { atTop: "transparent", scrolled: "transparent" },
    })
    expect(canceledMorphScrolled.table.base.scrolled.shadow).toBe("none")

    const explicitShadow = compileResponsiveHeaderTable({
      preset: "solid",
      fill: "transparent",
      shadow: "sm",
    })
    expect(explicitShadow.table.base.atTop.shadow).toBe("sm")
    expect(explicitShadow.table.base.scrolled.shadow).toBe("sm")
  })
})

describe("responsive-header-engine Breakpoint cascade, caching, and multi-landmark resolution", () => {
  it("produces zero transitions when no Breakpoint map is passed and caches frozen tables by config", () => {
    const first = compileResponsiveHeaderTable({
      preset: "morph-pill",
      density: { atTop: "lg", scrolled: "sm" },
    })
    const second = compileResponsiveHeaderTable({
      preset: "morph-pill",
      density: { atTop: "lg", scrolled: "sm" },
    })

    expect(first).toBe(second)
    expect(first.transitions).toEqual([])
    expect(Object.isFrozen(first)).toBe(true)
    expect(Object.isFrozen(first.table)).toBe(true)
    expect(Object.isFrozen(first.table.base)).toBe(true)
    expect(first.table.base).toBe(first.table.md)
    expect(first.table.base).toBe(first.table["2xl"])
  })

  it("compiles mobile-first Breakpoint cascades cleanly and records only real transition tiers", () => {
    const compiled = compileResponsiveHeaderTable({
      preset: { base: "solid", md: "morph-pill" },
      behavior: { base: "retractable", lg: "sticky" },
      density: { base: "sm", md: { atTop: "lg", scrolled: "sm" } },
    })

    expect(compiled.transitions).toEqual(["md", "lg"])
    expect(compiled.table.base.preset).toBe("solid")
    expect(compiled.table.sm).toBe(compiled.table.base)
    expect(compiled.table.base.behavior).toBe("retractable")
    expect(compiled.table.base.flow).toBe("inline")
    expect(compiled.table.base.atTop.density).toBe("sm")
    expect(compiled.table.base.trackHeightDensity).toBe("sm")

    expect(compiled.table.md.preset).toBe("morph-pill")
    expect(compiled.table.md.behavior).toBe("retractable")
    expect(compiled.table.md.flow).toBe("overlay")
    expect(compiled.table.md.atTop.density).toBe("lg")
    expect(compiled.table.md.scrolled.density).toBe("sm")
    expect(compiled.table.md.trackHeightDensity).toBe("lg")

    expect(compiled.table.lg.behavior).toBe("sticky")
    expect(compiled.table.xl).toBe(compiled.table.lg)
    expect(compiled.table["2xl"]).toBe(compiled.table.lg)
  })

  it("respects custom ResponsiveConfig breakpoints", () => {
    const customConfig: ResponsiveConfig<{
      readonly tablet: string
      readonly desktop: string
    }> = {
      ...responsiveConfig,
      breakpoints: { tablet: "48rem", desktop: "80rem" },
      defaultResponsive: "desktop",
      ssrBreakpoint: "tablet",
    }

    const compiled = compileResponsiveHeaderTable(
      {
        preset: { base: "solid", desktop: "floating-pill" },
      },
      customConfig,
    )

    expect(compiled.transitions).toEqual(["desktop"])
    expect(compiled.table.base.preset).toBe("solid")
    expect(compiled.table.tablet.preset).toBe("solid")
    expect(compiled.table.desktop.preset).toBe("floating-pill")
  })

  it("resolves passedLandmarks in reverse declaration order (lowest passed landmark wins) before falling back to scrolled/atTop", () => {
    const compiled = compileResponsiveHeaderTable({
      preset: "morph-pill",
      chrome: {
        atTop: "full",
        scrolled: "contained",
        landmarks: {
          hero: "pill",
        },
      },
      fill: {
        atTop: "transparent",
        scrolled: "glass",
        landmarks: {
          hero: "glass",
          pricing: "solid",
        },
      },
      density: {
        atTop: "lg",
        scrolled: "md",
        landmarks: {
          pricing: "sm",
        },
      },
    })

    const tier = compiled.table.base

    // At top with no passed landmarks
    expect(resolveHeaderVisualAxes(tier, false, [])).toEqual({
      chrome: "full",
      fill: "transparent",
      border: "none",
      shadow: "none",
      topOffset: "none",
      density: "lg",
    })

    // Scrolled with no passed landmarks
    expect(resolveHeaderVisualAxes(tier, true, [])).toEqual({
      chrome: "contained",
      fill: "glass",
      border: "hairline",
      shadow: "md",
      topOffset: "none",
      density: "md",
    })

    // Passed hero only -> hero sets chrome="pill" (normalizes topOffset="md") and fill="glass"
    expect(resolveHeaderVisualAxes(tier, true, ["hero"])).toEqual({
      chrome: "pill",
      fill: "glass",
      border: "hairline",
      shadow: "md",
      topOffset: "md",
      density: "md",
    })

    // Passed hero AND pricing (in declaration order ["hero", "pricing"]) ->
    // pricing wins on fill ("solid") and density ("sm"), hero still wins on chrome ("pill")
    expect(resolveHeaderVisualAxes(tier, true, ["hero", "pricing"])).toEqual({
      chrome: "pill",
      fill: "solid",
      border: "hairline",
      shadow: "md",
      topOffset: "md",
      density: "sm",
    })
  })

  it("applies anti-impossible-state guards during landmark resolution (shadow cancel on transparent landmark)", () => {
    const compiled = compileResponsiveHeaderTable({
      preset: "solid",
      fill: {
        atTop: "solid",
        scrolled: "solid",
        landmarks: {
          showcase: "transparent",
        },
      },
    })

    const resolved = resolveHeaderVisualAxes(compiled.table.base, true, [
      "showcase",
    ])
    expect(resolved.fill).toBe("transparent")
    expect(resolved.shadow).toBe("none")
  })
})

describe("responsive-header-engine track height and scroll-padding-top helpers", () => {
  it("computes deterministic track heights and top offsets on the Tailwind v4 spacing scale", () => {
    expect(getHeaderTrackHeight(undefined)).toBe("calc(var(--spacing) * 14)")
    expect(getHeaderTrackHeight("xs")).toBe("calc(var(--spacing) * 11)")
    expect(getHeaderTrackHeight("sm")).toBe("calc(var(--spacing) * 12)")
    expect(getHeaderTrackHeight("md")).toBe("calc(var(--spacing) * 14)")
    expect(getHeaderTrackHeight("lg")).toBe("calc(var(--spacing) * 16)")

    expect(getHeaderTopOffsetValue("none")).toBe("0px")
    expect(getHeaderTopOffsetValue("sm")).toBe("calc(var(--spacing) * 2)")
    expect(getHeaderTopOffsetValue("md")).toBe("calc(var(--spacing) * 3)")
  })

  it("computes local --header-scroll-padding-top for static, sticky, pill topOffset, and safeAreaTop", () => {
    expect(
      getHeaderScrollPaddingTop({
        behavior: "static",
        trackHeightDensity: "lg",
        maxScrollTopOffset: "md",
        safeAreaTop: true,
      }),
    ).toBe("0px")

    expect(
      getHeaderScrollPaddingTop({
        behavior: "sticky",
        trackHeightDensity: undefined,
        maxScrollTopOffset: "none",
        safeAreaTop: false,
      }),
    ).toBe("calc(var(--spacing) * 14)")

    expect(
      getHeaderScrollPaddingTop({
        behavior: "sticky",
        trackHeightDensity: "lg",
        maxScrollTopOffset: "md",
        safeAreaTop: false,
      }),
    ).toBe("calc(var(--spacing) * 16 + var(--spacing) * 3)")

    expect(
      getHeaderScrollPaddingTop({
        behavior: "retractable",
        trackHeightDensity: "sm",
        maxScrollTopOffset: "md",
        safeAreaTop: true,
      }),
    ).toBe(
      "calc(var(--spacing) * 12 + var(--spacing) * 3 + env(safe-area-inset-top, 0px))",
    )
  })
})

describe("responsive-header-core SSR parity and context isolation", () => {
  function LockScopeProbe({ label }: { readonly label: string }) {
    const lock = useHeaderRetractionLockContext()
    return createElement("span", {
      "data-probe": label,
      "data-has-lock": String(lock !== null),
      "data-position-method": lock?.positionMethod ?? "none",
    })
  }

  function ContextProbe() {
    const layout = useResponsiveHeaderLayout()
    const scroll = useResponsiveHeaderScroll()
    return createElement("span", {
      "data-layout-behavior": layout.behavior,
      "data-layout-flow": layout.flow,
      "data-layout-safe-area": String(layout.safeAreaTop),
      "data-scroll-preset": scroll.preset,
      "data-scroll-chrome": scroll.chrome,
      "data-scroll-scrolled": String(scroll.scrolled),
    })
  }

  it("renders identical deterministic SSR markup for standalone <ResponsiveHeader> vs explicit <ResponsiveHeaderProvider>", () => {
    const standaloneHtml = renderToString(
      createElement(
        ResponsiveHeader,
        { preset: "morph-pill" },
        createElement(ResponsiveHeaderBar, null, "Brand"),
      ),
    )

    const providerHtml = renderToString(
      createElement(
        ResponsiveHeaderProvider,
        { preset: "morph-pill" },
        createElement(
          ResponsiveHeader,
          null,
          createElement(ResponsiveHeaderBar, null, "Brand"),
        ),
      ),
    )

    expect(standaloneHtml).toBe(providerHtml)
    expect(standaloneHtml).toContain('data-slot="responsive-header"')
    expect(standaloneHtml).toContain('data-preset="morph-pill"')
    expect(standaloneHtml).toContain('data-behavior="sticky"')
    expect(standaloneHtml).toContain('data-flow="overlay"')
    expect(standaloneHtml).toContain('data-chrome="full"')
    expect(standaloneHtml).toContain('data-fill="transparent"')
    expect(standaloneHtml).toContain('data-border="none"')
    expect(standaloneHtml).toContain('data-shadow="none"')
    expect(standaloneHtml).toContain('data-top-offset="none"')
    expect(standaloneHtml).toContain('data-slot="responsive-header-bar"')
    expect(standaloneHtml).toContain('data-slot="responsive-header-backdrop"')
    expect(standaloneHtml).toContain('aria-hidden="true"')
    expect(standaloneHtml).not.toContain("data-density=")
    expect(standaloneHtml).not.toContain("data-scrolled")
    expect(standaloneHtml).not.toContain("data-retracted")
    expect(standaloneHtml).not.toContain("data-locked")
    expect(standaloneHtml).not.toContain("aria-label=")
  })

  it("respects ssrBreakpoint from ResponsiveProvider for Breakpoint-mapped presets and density", () => {
    const mobileHtml = renderToString(
      createElement(ResponsiveProvider, {
        ssrBreakpoint: "base",
        children: createElement(
          ResponsiveHeader,
          {
            preset: { base: "solid", md: "morph-pill" },
            density: { base: "sm", md: "lg" },
          },
          createElement(ResponsiveHeaderBar, null, createElement(ContextProbe)),
        ),
      }),
    )

    expect(mobileHtml).toContain('data-preset="solid"')
    expect(mobileHtml).toContain('data-flow="inline"')
    expect(mobileHtml).toContain('data-density="sm"')
    expect(mobileHtml).toContain('data-layout-flow="inline"')

    const desktopHtml = renderToString(
      createElement(ResponsiveProvider, {
        ssrBreakpoint: "md",
        children: createElement(
          ResponsiveHeader,
          {
            preset: { base: "solid", md: "morph-pill" },
            density: { base: "sm", md: "lg" },
          },
          createElement(ResponsiveHeaderBar, null, createElement(ContextProbe)),
        ),
      }),
    )

    expect(desktopHtml).toContain('data-preset="morph-pill"')
    expect(desktopHtml).toContain('data-flow="overlay"')
    expect(desktopHtml).toContain('data-density="lg"')
    expect(desktopHtml).toContain('data-layout-flow="overlay"')
  })

  it("provides HeaderRetractionLockContext ONLY to <ResponsiveHeader> subtree (never provider siblings) and sets positionMethod from Header Behavior", () => {
    const stickyHtml = renderToString(
      createElement(
        ResponsiveHeaderProvider,
        { behavior: "sticky" },
        createElement(
          ResponsiveHeader,
          null,
          createElement(
            ResponsiveHeaderBar,
            null,
            createElement(LockScopeProbe, { label: "inside" }),
          ),
        ),
        createElement(LockScopeProbe, { label: "sibling" }),
      ),
    )

    expect(stickyHtml).toContain(
      'data-probe="inside" data-has-lock="true" data-position-method="fixed"',
    )
    expect(stickyHtml).toContain(
      'data-probe="sibling" data-has-lock="false" data-position-method="none"',
    )

    const staticHtml = renderToString(
      createElement(
        ResponsiveHeader,
        { behavior: "static" },
        createElement(
          ResponsiveHeaderBar,
          null,
          createElement(LockScopeProbe, { label: "static-inside" }),
        ),
      ),
    )

    expect(staticHtml).toContain(
      'data-probe="static-inside" data-has-lock="true" data-position-method="absolute"',
    )
  })

  it("defaults safeAreaTop to true on window and false on custom scroll containers", () => {
    const windowHtml = renderToString(
      createElement(
        ResponsiveHeader,
        null,
        createElement(ResponsiveHeaderBar, null, createElement(ContextProbe)),
      ),
    )
    expect(windowHtml).toContain('data-layout-safe-area="true"')

    const customContainerHtml = renderToString(
      createElement(
        ResponsiveHeader,
        { container: { current: null } },
        createElement(ResponsiveHeaderBar, null, createElement(ContextProbe)),
      ),
    )
    expect(customContainerHtml).toContain('data-layout-safe-area="false"')
  })

  it("emits canonical engine-computed CSS custom properties on header, bar, and inset while preserving consumer style", async () => {
    const { ResponsiveHeaderInset } =
      await import("@/components/ui/responsive-header")

    const html = renderToString(
      createElement(
        ResponsiveHeaderProvider,
        {
          preset: "floating-pill",
          density: "lg",
          safeAreaTop: false,
        },
        createElement(
          ResponsiveHeader,
          { style: { zIndex: 42 } },
          createElement(
            ResponsiveHeaderBar,
            { style: { opacity: 0.95 } },
            "Brand",
          ),
        ),
        createElement(ResponsiveHeaderInset, { style: { minHeight: 120 } }),
      ),
    )

    expect(html).toContain(
      `--header-track-height:${getHeaderTrackHeight("lg")}`,
    )
    expect(html).toContain(
      `--header-scroll-padding-top:${getHeaderScrollPaddingTop({
        behavior: "sticky",
        trackHeightDensity: "lg",
        maxScrollTopOffset: "md",
        safeAreaTop: false,
      })}`,
    )
    expect(html).toContain(`--header-offset-y:${getHeaderTopOffsetValue("md")}`)
    expect(html).toContain("z-index:42")
    expect(html).toContain("opacity:0.95")
    expect(html).toContain("min-height:120px")
  })

  it("keeps constant backdrop-blur-md with opacity-0 at top even when transparent glass header has border or shadow, and uses scoped transitions", async () => {
    const {
      ResponsiveHeaderNav,
      ResponsiveHeaderNavIndicator,
      ResponsiveHeaderNavList,
    } = await import("@/components/ui/responsive-header")

    const html = renderToString(
      createElement(
        ResponsiveHeader,
        {
          fill: { atTop: "transparent", scrolled: "glass" },
          border: "hairline",
          shadow: "sm",
        },
        createElement(
          ResponsiveHeaderBar,
          null,
          createElement(
            ResponsiveHeaderNav,
            { "aria-label": "Main" },
            createElement(ResponsiveHeaderNavList, null),
            createElement(ResponsiveHeaderNavIndicator, null),
          ),
        ),
      ),
    )

    const backdropMatch = html.match(
      /<div data-slot="responsive-header-backdrop"[^>]*>/,
    )
    expect(backdropMatch).not.toBeNull()
    expect(backdropMatch?.[0]).toContain("backdrop-blur-md")
    expect(backdropMatch?.[0]).toContain("opacity-0")
    expect(backdropMatch?.[0]).not.toContain("border-b")
    expect(backdropMatch?.[0]).not.toContain("shadow-sm")

    // Border and shadow render on a decoupled aria-hidden overlay layer
    expect(html).toContain("border-b border-border/60 shadow-sm")

    // Scoped transitions (no over-broad transition-all on bar or custom indicator)
    expect(html).toContain(
      "motion-safe:transition-[max-width,border-radius,height,transform]",
    )
    expect(html).toContain(
      "motion-safe:transition-[transform,width,height,opacity]",
    )
    expect(html).not.toContain("motion-safe:transition-all")
  })

  it("emits a deduplicated dev warning when <ResponsiveHeader> inside <ResponsiveHeaderProvider> receives ignored config props", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    // No config props on nested <ResponsiveHeader> -> zero warnings
    renderToString(
      createElement(
        ResponsiveHeaderProvider,
        { preset: "morph-pill" },
        createElement(
          ResponsiveHeader,
          { className: "custom-header" },
          createElement(ResponsiveHeaderBar, null, "Brand"),
        ),
      ),
    )
    expect(warnSpy).not.toHaveBeenCalled()

    // Config props on nested <ResponsiveHeader> -> warns once per unique prop combination
    renderToString(
      createElement(
        ResponsiveHeaderProvider,
        { preset: "morph-pill" },
        createElement(
          ResponsiveHeader,
          { preset: "solid", density: "sm" },
          createElement(ResponsiveHeaderBar, null, "Brand"),
        ),
      ),
    )
    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(warnSpy.mock.calls[0]?.[0]).toContain("ResponsiveHeaderProvider")
    expect(warnSpy.mock.calls[0]?.[0]).toContain("preset")
    expect(warnSpy.mock.calls[0]?.[0]).toContain("density")

    // Re-rendering with the same ignored prop set deduplicates the warning
    renderToString(
      createElement(
        ResponsiveHeaderProvider,
        { preset: "glass" },
        createElement(
          ResponsiveHeader,
          { preset: "minimal", density: "lg" },
          createElement(ResponsiveHeaderBar, null, "Brand"),
        ),
      ),
    )
    expect(warnSpy).toHaveBeenCalledTimes(1)
  })
})

describe("responsive-header public compound parts SSR and useRender parity", () => {
  it("exports all 11 sub-components and both context hooks and renders uniform data-slot, data-*, and useRender element/function forms", async () => {
    const mod = await import("@/components/ui/responsive-header")

    expect(typeof mod.ResponsiveHeaderProvider).toBe("function")
    expect(typeof mod.ResponsiveHeader).toBe("function")
    expect(typeof mod.ResponsiveHeaderBar).toBe("function")
    expect(typeof mod.ResponsiveHeaderBrand).toBe("function")
    expect(typeof mod.ResponsiveHeaderNav).toBe("function")
    expect(typeof mod.ResponsiveHeaderNavList).toBe("function")
    expect(typeof mod.ResponsiveHeaderNavItem).toBe("function")
    expect(typeof mod.ResponsiveHeaderNavLink).toBe("function")
    expect(typeof mod.ResponsiveHeaderNavIndicator).toBe("function")
    expect(typeof mod.ResponsiveHeaderActions).toBe("function")
    expect(typeof mod.ResponsiveHeaderInset).toBe("function")
    expect(typeof mod.useResponsiveHeaderLayout).toBe("function")
    expect(typeof mod.useResponsiveHeaderScroll).toBe("function")

    const html = renderToString(
      createElement(
        mod.ResponsiveHeaderProvider,
        { preset: "morph-pill", density: "sm" },
        createElement(
          mod.ResponsiveHeader,
          null,
          createElement(
            mod.ResponsiveHeaderBar,
            null,
            createElement(
              mod.ResponsiveHeaderBrand,
              { render: createElement("a", { href: "/" }) },
              "Acme",
            ),
            createElement(
              mod.ResponsiveHeaderNav,
              { "aria-label": "Main" },
              createElement(
                mod.ResponsiveHeaderNavList,
                null,
                createElement(
                  mod.ResponsiveHeaderNavItem,
                  null,
                  createElement(
                    mod.ResponsiveHeaderNavLink,
                    {
                      href: "/docs",
                      active: true,
                      render: (props, state) =>
                        createElement("a", {
                          ...props,
                          "data-custom-active": String(state.active),
                        }),
                    },
                    "Docs",
                  ),
                ),
                createElement(
                  mod.ResponsiveHeaderNavItem,
                  null,
                  createElement(
                    mod.ResponsiveHeaderNavLink,
                    { href: "/pricing" },
                    "Pricing",
                  ),
                ),
              ),
              createElement(mod.ResponsiveHeaderNavIndicator, {
                render: (props, state) =>
                  createElement("span", {
                    ...props,
                    "data-custom-reason": state.reason,
                  }),
              }),
            ),
            createElement(mod.ResponsiveHeaderActions, null, "Sign in"),
          ),
        ),
        createElement(
          mod.ResponsiveHeaderInset,
          {
            render: (props, state) =>
              createElement("main", {
                ...props,
                "data-inset-check": `${state.behavior}:${state.flow}`,
              }),
          },
          "Body",
        ),
      ),
    )

    expect(html).toContain('data-slot="responsive-header"')
    expect(html).toContain('data-slot="responsive-header-bar"')
    expect(html).toContain('data-slot="responsive-header-brand"')
    expect(html).toContain("<a ")
    expect(html).toContain('href="/"')
    expect(html).toContain('data-slot="responsive-header-nav"')
    expect(html).toContain('data-slot="responsive-header-nav-list"')
    expect(html).toContain('data-slot="responsive-header-nav-item"')
    expect(html).toContain('data-slot="responsive-header-nav-link"')
    expect(html).toContain('data-active=""')
    expect(html).toContain('aria-current="page"')
    expect(html).toContain('data-custom-active="true"')
    expect(html).toContain('data-slot="responsive-header-nav-indicator"')
    expect(html).toContain('aria-hidden="true"')
    expect(html).toContain('data-custom-reason="idle"')
    expect(html).not.toContain("data-visible")
    expect(html).not.toContain("data-rect=")
    expect(html).toContain('data-slot="responsive-header-actions"')
    expect(html).toContain('data-slot="responsive-header-inset"')
    expect(html).toContain('data-header-behavior="sticky"')
    expect(html).toContain('data-header-flow="overlay"')
    expect(html).toContain('data-inset-check="sticky:overlay"')
    expect(html).toContain("<main ")
  })

  it("falls back safely to the solid preset when given an invalid runtime preset string", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const compiled = compileResponsiveHeaderTable(
      { preset: "not-a-real-preset" as unknown as "solid" },
      responsiveConfig,
    )

    expect(compiled.table.base.preset).toBe("solid")
    expect(compiled.table.base.behavior).toBe("sticky")
    expect(warnSpy).toHaveBeenCalledTimes(1)
    warnSpy.mockRestore()
  })
})
