import { renderToString } from "react-dom/server"
import { compile } from "tailwindcss"
import { describe, expect, it } from "vitest"

import {
  Navbar,
  NavbarContent,
  NavbarInset,
  NavbarLayout,
  NavbarProvider,
} from "@/components/ui/shadcn-extended/navbar"
import type { EdgeDirection } from "@/lib/responsive-config"

function decodeHtmlEntities(raw: string): string {
  return raw
    .replaceAll("&amp;", "&")
    .replaceAll("&gt;", ">")
    .replaceAll("&lt;", "<")
    .replaceAll("&quot;", '"')
    .replaceAll("&#x27;", "'")
}

function extractNavbarTrackClass(html: string): string {
  const match = /<nav[^>]*\bclass="([^"]*)"[^>]*>/.exec(html)
  expect(match).not.toBeNull()
  return decodeHtmlEntities(match![1] ?? "")
}

function extractBackdropLayers(html: string): {
  readonly backdropClassName: string
  readonly frameClassName: string | null
  readonly hasFrameDecoration: boolean
} {
  const backdropMatch =
    /<div data-slot="navbar-backdrop" aria-hidden="true" class="([^"]*)"><\/div>(<div aria-hidden="true" class="([^"]*)"><\/div>)?/.exec(
      html,
    )
  expect(backdropMatch).not.toBeNull()
  const backdropClassName = decodeHtmlEntities(backdropMatch![1] ?? "")
  const rawFrame = backdropMatch![3]
  const frameClassName =
    rawFrame !== undefined ? decodeHtmlEntities(rawFrame) : null
  return {
    backdropClassName,
    frameClassName,
    hasFrameDecoration: frameClassName !== null,
  }
}

describe("bar-backdrop double-layer rendering via Navbar", () => {
  it("keeps constant backdrop-blur-md when tierUsesGlass is true and transitions opacity only", () => {
    const transparentHtml = renderToString(
      <NavbarProvider edge="top" preset="morph-pill">
        <NavbarLayout>
          <Navbar aria-label="Morph pill nav">
            <NavbarContent>Body</NavbarContent>
          </Navbar>
          <NavbarInset>Main</NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )
    const transparentAtTop = extractBackdropLayers(transparentHtml)

    expect(transparentAtTop.backdropClassName).toContain("backdrop-blur-md")
    expect(transparentAtTop.backdropClassName).toContain("opacity-0")
    expect(transparentAtTop.backdropClassName).toContain(
      "motion-safe:transition-opacity",
    )
    expect(transparentAtTop.backdropClassName).not.toContain("transition-all")
    expect(transparentAtTop.backdropClassName).not.toContain("scaleX")
    expect(transparentAtTop.backdropClassName).not.toContain("scaleY")
    expect(transparentAtTop.hasFrameDecoration).toBe(false)

    const glassHtml = renderToString(
      <NavbarProvider
        edge="top"
        chrome="pill"
        fill="glass"
        border="hairline"
        shadow="md"
      >
        <NavbarLayout>
          <Navbar aria-label="Glass pill nav">
            <NavbarContent>Body</NavbarContent>
          </Navbar>
          <NavbarInset>Main</NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )
    const glassScrolled = extractBackdropLayers(glassHtml)

    expect(glassScrolled.backdropClassName).toContain("backdrop-blur-md")
    expect(glassScrolled.backdropClassName).toContain("opacity-100")
    expect(glassScrolled.backdropClassName).toContain("bg-background/80")
    expect(glassScrolled.hasFrameDecoration).toBe(true)
    expect(glassScrolled.frameClassName).toContain("border border-border/60")
    expect(glassScrolled.frameClassName).toContain("shadow-md")
  })

  it("includes all four accessibility media queries (reduced-motion, contrast-more, reduced-transparency, forced-colors)", () => {
    const glassPillHtml = renderToString(
      <NavbarProvider edge="bottom" preset="floating-pill">
        <NavbarLayout>
          <Navbar aria-label="Bottom glass pill">
            <NavbarContent>Body</NavbarContent>
          </Navbar>
          <NavbarInset>Main</NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )
    const glassPill = extractBackdropLayers(glassPillHtml)

    expect(glassPill.backdropClassName).toContain(
      "motion-reduce:transition-none",
    )
    expect(glassPill.backdropClassName).toContain("contrast-more:bg-background")
    expect(glassPill.backdropClassName).toContain(
      "contrast-more:backdrop-blur-none",
    )
    expect(glassPill.backdropClassName).toContain(
      "[@media(prefers-reduced-transparency:reduce)]:bg-background",
    )
    expect(glassPill.backdropClassName).toContain(
      "[@media(prefers-reduced-transparency:reduce)]:backdrop-blur-none",
    )
    expect(glassPill.backdropClassName).toContain(
      "forced-colors:backdrop-blur-none",
    )

    expect(glassPill.frameClassName).toContain("contrast-more:border-border")
    expect(glassPill.frameClassName).toContain(
      "forced-colors:border forced-colors:border-transparent",
    )
  })

  it("emits inward physical hairline borders on chrome='full' across all 4 edges and 4-sided borders on pill/contained", () => {
    const expectedFullBorders: Readonly<Record<EdgeDirection, string>> = {
      top: "border-b",
      bottom: "border-t",
      left: "border-r",
      right: "border-l",
    }

    for (const [edge, expectedBorder] of Object.entries(
      expectedFullBorders,
    ) as [EdgeDirection, string][]) {
      const html = renderToString(
        <NavbarProvider
          edge={edge}
          preset="solid"
          chrome="full"
          fill="solid"
          border="hairline"
          shadow="none"
        >
          <NavbarLayout>
            <Navbar aria-label={`Solid ${edge}`}>
              <NavbarContent>Body</NavbarContent>
            </Navbar>
            <NavbarInset>Main</NavbarInset>
          </NavbarLayout>
        </NavbarProvider>,
      )
      const full = extractBackdropLayers(html)
      expect(full.backdropClassName).not.toContain("backdrop-blur")
      expect(full.backdropClassName).toContain("bg-background")
      expect(full.hasFrameDecoration).toBe(true)
      expect(full.frameClassName).toContain(
        `${expectedBorder} border-border/60`,
      )
      expect(full.frameClassName).not.toContain(
        "forced-colors:border-transparent",
      )
    }

    const containedHtml = renderToString(
      <NavbarProvider
        edge="top"
        chrome="contained"
        fill="solid"
        border="hairline"
        shadow="none"
        edgeOffset="sm"
      >
        <NavbarLayout>
          <Navbar aria-label="Contained top">
            <NavbarContent>Body</NavbarContent>
          </Navbar>
          <NavbarInset>Main</NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )
    const contained = extractBackdropLayers(containedHtml)
    expect(contained.frameClassName).toContain("border border-border/60")
    expect(contained.frameClassName).toContain(
      "forced-colors:border forced-colors:border-transparent",
    )
  })
})

describe("bar-backdrop horizontal pill grid track morphing", () => {
  it("keeps grid track at minmax(0,1fr) when chrome='pill' has no horizontal sibling accessories so max-width transitions smoothly in both directions", () => {
    const fullClasses = extractNavbarTrackClass(
      renderToString(
        <NavbarProvider
          edge="top"
          behavior="pinned"
          flow="overlay"
          chrome="full"
          safeArea
        >
          <NavbarLayout>
            <Navbar aria-label="Top full">
              <NavbarContent>Body</NavbarContent>
            </Navbar>
            <NavbarInset>Main</NavbarInset>
          </NavbarLayout>
        </NavbarProvider>,
      ),
    )
    const pillClasses = extractNavbarTrackClass(
      renderToString(
        <NavbarProvider
          edge="top"
          behavior="pinned"
          flow="overlay"
          chrome="pill"
          safeArea
        >
          <NavbarLayout>
            <Navbar aria-label="Top pill">
              <NavbarContent>Body</NavbarContent>
            </Navbar>
            <NavbarInset>Main</NavbarInset>
          </NavbarLayout>
        </NavbarProvider>,
      ),
    )

    // Unconditional grid track stays minmax(0,1fr) without snapping px-(--navbar-pill-gutter)
    expect(fullClasses).toContain("grid-cols-[auto_minmax(0,1fr)_0px_auto]")
    const pillTokens = pillClasses.split(/\s+/)
    expect(pillTokens).toContain(
      "[:where(&)]:grid-cols-[auto_minmax(0,1fr)_0px_auto]",
    )
    expect(pillTokens).not.toContain("grid-cols-[auto_minmax(0,1fr)_0px_auto]")
    expect(pillTokens).not.toContain(
      "grid-cols-[auto_minmax(0,var(--navbar-pill-max-width))_0px_auto]",
    )
    expect(pillTokens).not.toContain("px-(--navbar-pill-gutter)")
    // Horizontal sibling accessories engage paired pill-hugging track sizing via
    // a compact 4-clause pure-CSS zero-specificity `:where(&:has(...:is(...)))`
    // variant (0 SSR CLS, no JS ref callback, and consumer `cn()` utilities win).
    const horizontalAccessoryVariant =
      "[:where(&:has(>[data-slot=navbar-accessory]:is([data-placement=leading],[data-placement=trailing])))]"
    expect(pillTokens).toContain(
      `${horizontalAccessoryVariant}:px-(--navbar-pill-gutter)`,
    )
    expect(pillTokens).toContain(`${horizontalAccessoryVariant}:justify-center`)
    expect(pillTokens).toContain(
      `${horizontalAccessoryVariant}:grid-cols-[auto_minmax(0,var(--navbar-pill-max-width))_0px_auto]`,
    )
    expect(pillTokens).toContain(
      `${horizontalAccessoryVariant}:[--navbar-pill-content-gutter:0px]`,
    )
    expect(pillClasses).not.toContain("data-[has-horizontal-accessory]")
    expect(pillClasses).not.toContain(
      "has-[>[data-slot=navbar-accessory][data-placement=",
    )

    const bottomPillClasses = extractNavbarTrackClass(
      renderToString(
        <NavbarProvider
          edge="bottom"
          behavior="pinned"
          flow="overlay"
          chrome="pill"
          safeArea
        >
          <NavbarLayout>
            <Navbar aria-label="Bottom pill">
              <NavbarContent>Body</NavbarContent>
            </Navbar>
            <NavbarInset>Main</NavbarInset>
          </NavbarLayout>
        </NavbarProvider>,
      ),
    )
    expect(bottomPillClasses.split(/\s+/)).toContain(
      `${horizontalAccessoryVariant}:grid-cols-[auto_minmax(0,var(--navbar-pill-max-width))_0px_auto]`,
    )

    const bottomMinimizedClasses = extractNavbarTrackClass(
      renderToString(
        <NavbarProvider
          edge="bottom"
          behavior="minimizable"
          visibility="minimized"
          flow="overlay"
          chrome="pill"
          safeArea
        >
          <NavbarLayout>
            <Navbar aria-label="Bottom minimized">
              <NavbarContent>Body</NavbarContent>
            </Navbar>
            <NavbarInset>Main</NavbarInset>
          </NavbarLayout>
        </NavbarProvider>,
      ),
    )
    expect(bottomMinimizedClasses).toContain(
      "has-[>[data-slot=navbar-accessory]]:grid-cols-[auto_auto_auto_auto]",
    )
    expect(bottomMinimizedClasses).toContain(
      "has-[>[data-slot=navbar-accessory]]:px-(--navbar-pill-gutter)",
    )
    expect(bottomMinimizedClasses).toContain(
      "has-[>[data-slot=navbar-accessory]]:justify-center",
    )
    expect(bottomMinimizedClasses).toContain(
      "has-[>[data-slot=navbar-accessory]]:[--navbar-pill-content-gutter:0px]",
    )
  })

  it("compiles horizontal pill accessory grid rules at (0,0,0) specificity in deterministic Tailwind v4 cascade order below consumer utilities", async () => {
    const pillTokens = extractNavbarTrackClass(
      renderToString(
        <NavbarProvider
          edge="bottom"
          behavior="pinned"
          flow="overlay"
          chrome="pill"
          safeArea={false}
        >
          <NavbarLayout>
            <Navbar aria-label="Bottom pill specificity">
              <NavbarContent>Body</NavbarContent>
            </Navbar>
            <NavbarInset>Main</NavbarInset>
          </NavbarLayout>
        </NavbarProvider>,
      ),
    ).split(/\s+/)
    const consumerOverrides = [
      "px-6",
      "justify-between",
      "grid-cols-2",
      "[--navbar-pill-content-gutter:12px]",
    ]
    const compiler = await compile(
      "@theme { --spacing: 0.25rem; } @tailwind utilities;",
    )
    const forwardCss = compiler.build([...pillTokens, ...consumerOverrides])
    const reversedCss = compiler.build(
      [...pillTokens, ...consumerOverrides].reverse(),
    )

    for (const css of [forwardCss, reversedCss]) {
      const baseGridMatch =
        /:where\([^{]*grid-cols-\\\[auto_minmax\\\(0\\,1fr\\\)_0px_auto\\\]\)\s*\{/.exec(
          css,
        )
      const accessoryGridMatch =
        /:where\([^{]*grid-cols-\\\[auto_minmax\\\(0\\,var\\\(--navbar-pill-max-width\\\)\\\)_0px_auto\\\]:has\(\s*>\s*\[data-slot=navbar-accessory\]:is\(\[data-placement=leading\],\s*\[data-placement=trailing\]\)\)\)\s*\{/.exec(
          css,
        )
      expect(baseGridMatch).not.toBeNull()
      expect(accessoryGridMatch).not.toBeNull()
      expect(accessoryGridMatch!.index).toBeGreaterThan(baseGridMatch!.index)

      // All four accessory overrides are wrapped in :where(...) => (0,0,0) specificity
      expect(css).toMatch(
        /:where\([^{]*px-\\\(--navbar-pill-gutter\\\):has\([^)]*:is\(\[data-placement=leading\],\s*\[data-placement=trailing\]\)\)\)\s*\{/,
      )
      expect(css).toMatch(
        /:where\([^{]*justify-center:has\([^)]*:is\(\[data-placement=leading\],\s*\[data-placement=trailing\]\)\)\)\s*\{/,
      )
      expect(css).toMatch(
        /:where\([^{]*--navbar-pill-content-gutter\\:0px\\\]:has\([^)]*:is\(\[data-placement=leading\],\s*\[data-placement=trailing\]\)\)\)\s*\{/,
      )

      // Consumer single-class overrides stay at (0,1,0) specificity outside :where(...)
      expect(css).toMatch(/^\.px-6\s*\{/m)
      expect(css).toMatch(/^\.justify-between\s*\{/m)
      expect(css).toMatch(/^\.grid-cols-2\s*\{/m)
      expect(css).toMatch(
        /^\.\\\[--navbar-pill-content-gutter\\:12px\\\]\s*\{/m,
      )
    }
  })

  it("emits static Tailwind v4 safe-area track-width utilities on inline left and right rails", () => {
    const leftRail = extractNavbarTrackClass(
      renderToString(
        <NavbarProvider
          edge="left"
          behavior="pinned"
          flow="inline"
          chrome="full"
          safeArea
        >
          <NavbarLayout>
            <Navbar aria-label="Left rail">
              <NavbarContent>Body</NavbarContent>
            </Navbar>
            <NavbarInset>Main</NavbarInset>
          </NavbarLayout>
        </NavbarProvider>,
      ),
    )
    const rightRail = extractNavbarTrackClass(
      renderToString(
        <NavbarProvider
          edge="right"
          behavior="pinned"
          flow="inline"
          chrome="full"
          safeArea
        >
          <NavbarLayout>
            <Navbar aria-label="Right rail">
              <NavbarContent>Body</NavbarContent>
            </Navbar>
            <NavbarInset>Main</NavbarInset>
          </NavbarLayout>
        </NavbarProvider>,
      ),
    )
    expect(leftRail).toContain(
      "w-[calc(var(--navbar-track-width)+var(--navbar-safe-area-left))]",
    )
    expect(rightRail).toContain(
      "w-[calc(var(--navbar-track-width)+var(--navbar-safe-area-right))]",
    )
  })

  it("mirrors lateral inline and overlay track grid/justify classes in RTL so edge='left' and edge='right' stay on their physical edges", async () => {
    const leftInline = extractNavbarTrackClass(
      renderToString(
        <NavbarProvider
          edge="left"
          behavior="pinned"
          flow="inline"
          chrome="full"
          safeArea={false}
        >
          <NavbarLayout>
            <Navbar aria-label="Left inline">
              <NavbarContent>Body</NavbarContent>
            </Navbar>
            <NavbarInset>Main</NavbarInset>
          </NavbarLayout>
        </NavbarProvider>,
      ),
    )
    const rightInline = extractNavbarTrackClass(
      renderToString(
        <NavbarProvider
          edge="right"
          behavior="pinned"
          flow="inline"
          chrome="full"
          safeArea={false}
        >
          <NavbarLayout>
            <Navbar aria-label="Right inline">
              <NavbarContent>Body</NavbarContent>
            </Navbar>
            <NavbarInset>Main</NavbarInset>
          </NavbarLayout>
        </NavbarProvider>,
      ),
    )

    expect(leftInline).toContain("col-start-1 row-start-1 rtl:col-start-2")
    expect(rightInline).toContain("col-start-2 row-start-1 rtl:col-start-1")

    const leftCustomOverlay = extractNavbarTrackClass(
      renderToString(
        <NavbarProvider
          edge="left"
          behavior="pinned"
          flow="overlay"
          chrome="pill"
          container={null}
          safeArea={false}
        >
          <NavbarLayout>
            <Navbar aria-label="Left custom overlay">
              <NavbarContent>Body</NavbarContent>
            </Navbar>
            <NavbarInset>Main</NavbarInset>
          </NavbarLayout>
        </NavbarProvider>,
      ),
    )
    const rightCustomOverlay = extractNavbarTrackClass(
      renderToString(
        <NavbarProvider
          edge="right"
          behavior="pinned"
          flow="overlay"
          chrome="pill"
          container={null}
          safeArea={false}
        >
          <NavbarLayout>
            <Navbar aria-label="Right custom overlay">
              <NavbarContent>Body</NavbarContent>
            </Navbar>
            <NavbarInset>Main</NavbarInset>
          </NavbarLayout>
        </NavbarProvider>,
      ),
    )

    expect(leftCustomOverlay).toContain("justify-self-start")
    expect(leftCustomOverlay).toContain("rtl:justify-self-end")
    expect(leftCustomOverlay).toContain("justify-start")
    expect(leftCustomOverlay).toContain("rtl:justify-end")

    expect(rightCustomOverlay).toContain("justify-self-end")
    expect(rightCustomOverlay).toContain("rtl:justify-self-start")
    expect(rightCustomOverlay).toContain("justify-end")
    expect(rightCustomOverlay).toContain("rtl:justify-start")

    const leftFixedOverlay = extractNavbarTrackClass(
      renderToString(
        <NavbarProvider
          edge="left"
          behavior="pinned"
          flow="overlay"
          chrome="pill"
          safeArea={false}
        >
          <Navbar aria-label="Left fixed overlay">
            <NavbarContent>Body</NavbarContent>
          </Navbar>
        </NavbarProvider>,
      ),
    )
    const rightFixedOverlay = extractNavbarTrackClass(
      renderToString(
        <NavbarProvider
          edge="right"
          behavior="pinned"
          flow="overlay"
          chrome="pill"
          safeArea={false}
        >
          <Navbar aria-label="Right fixed overlay">
            <NavbarContent>Body</NavbarContent>
          </Navbar>
        </NavbarProvider>,
      ),
    )

    expect(leftFixedOverlay).toContain("justify-start")
    expect(leftFixedOverlay).toContain("rtl:justify-end")
    expect(rightFixedOverlay).toContain("justify-end")
    expect(rightFixedOverlay).toContain("rtl:justify-start")

    const leftFullOverlay = extractNavbarTrackClass(
      renderToString(
        <NavbarProvider
          edge="left"
          behavior="pinned"
          flow="overlay"
          chrome="full"
          safeArea={false}
        >
          <Navbar aria-label="Left full overlay">
            <NavbarContent>Body</NavbarContent>
          </Navbar>
        </NavbarProvider>,
      ),
    )
    expect(leftFullOverlay).toContain(
      "grid-rows-[auto_minmax(0,1fr)_auto] content-stretch",
    )
    expect(leftFullOverlay).not.toContain("content-center")

    // Verify Tailwind v4 emits rtl:* override rules after their LTR counterparts
    const compiler = await compile("@tailwind utilities;")
    const css = compiler.build([
      "grid-cols-[auto_minmax(0,1fr)]",
      "rtl:grid-cols-[minmax(0,1fr)_auto]",
      "col-start-1",
      "rtl:col-start-2",
      "justify-start",
      "rtl:justify-end",
      "justify-self-start",
      "rtl:justify-self-end",
    ])
    expect(css.indexOf("rtl\\:grid-cols-")).toBeGreaterThan(
      css.indexOf(".grid-cols-"),
    )
    expect(css.indexOf("rtl\\:col-start-2")).toBeGreaterThan(
      css.indexOf(".col-start-1"),
    )
    expect(css.indexOf("rtl\\:justify-end")).toBeGreaterThan(
      css.indexOf(".justify-start"),
    )
    expect(css.indexOf("rtl\\:justify-self-end")).toBeGreaterThan(
      css.indexOf(".justify-self-start"),
    )
  })
})
