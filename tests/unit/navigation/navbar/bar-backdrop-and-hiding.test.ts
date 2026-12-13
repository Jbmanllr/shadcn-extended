import { compile } from "tailwindcss"
import { describe, expect, it } from "vitest"

import {
  getBarBackdropClasses,
  getNavbarTrackLayoutClasses,
} from "@/components/ui/shadcn-extended/navbar-backdrop"
import { parseTransformTransitionMs } from "@/lib/bar-hiding"
import type { EdgeDirection } from "@/lib/responsive-config"

describe("bar-backdrop double-layer class generator", () => {
  it("keeps constant backdrop-blur-md when tierUsesGlass is true and transitions opacity only", () => {
    const transparentAtTop = getBarBackdropClasses({
      edge: "top",
      chrome: "full",
      fill: "transparent",
      border: "none",
      shadow: "none",
      tierUsesGlass: true,
      radiusClass: "rounded-none",
    })

    expect(transparentAtTop.backdropClassName).toContain("backdrop-blur-md")
    expect(transparentAtTop.backdropClassName).toContain("opacity-0")
    expect(transparentAtTop.backdropClassName).toContain(
      "motion-safe:transition-opacity",
    )
    expect(transparentAtTop.backdropClassName).not.toContain("transition-all")
    expect(transparentAtTop.backdropClassName).not.toContain("scaleX")
    expect(transparentAtTop.backdropClassName).not.toContain("scaleY")

    const glassScrolled = getBarBackdropClasses({
      edge: "top",
      chrome: "pill",
      fill: "glass",
      border: "hairline",
      shadow: "md",
      tierUsesGlass: true,
      radiusClass: "rounded-(--navbar-pill-radius)",
    })

    expect(glassScrolled.backdropClassName).toContain("backdrop-blur-md")
    expect(glassScrolled.backdropClassName).toContain("opacity-100")
    expect(glassScrolled.backdropClassName).toContain("bg-background/80")
    expect(glassScrolled.hasFrameDecoration).toBe(true)
    expect(glassScrolled.frameClassName).toContain("border border-border/60")
    expect(glassScrolled.frameClassName).toContain("shadow-md")
  })

  it("includes all four accessibility media queries (reduced-motion, contrast-more, reduced-transparency, forced-colors)", () => {
    const glassPill = getBarBackdropClasses({
      edge: "bottom",
      chrome: "pill",
      fill: "glass",
      border: "hairline",
      shadow: "sm",
      tierUsesGlass: true,
      radiusClass: "rounded-(--navbar-pill-radius)",
    })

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
      const full = getBarBackdropClasses({
        edge,
        chrome: "full",
        fill: "solid",
        border: "hairline",
        shadow: "none",
        tierUsesGlass: false,
        radiusClass: "rounded-none",
      })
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

    const contained = getBarBackdropClasses({
      edge: "top",
      chrome: "contained",
      fill: "solid",
      border: "hairline",
      shadow: "none",
      tierUsesGlass: false,
      radiusClass: "rounded-xl",
    })
    expect(contained.frameClassName).toContain("border border-border/60")
    expect(contained.frameClassName).toContain(
      "forced-colors:border forced-colors:border-transparent",
    )
  })
})

describe("bar-hiding transition duration parser", () => {
  it("parses transform duration + delay across single and multi-property transition lists", () => {
    expect(
      parseTransformTransitionMs({
        transitionProperty: "max-width, border-radius, height, transform",
        transitionDuration: "0.3s, 0.3s, 0.3s, 0.25s",
        transitionDelay: "0s, 0s, 0s, 50ms",
      }),
    ).toBe(300)

    expect(
      parseTransformTransitionMs({
        transitionProperty: "width, max-height, border-radius, transform",
        transitionDuration: "300ms",
        transitionDelay: "0s",
      }),
    ).toBe(300)

    expect(
      parseTransformTransitionMs({
        transitionProperty: "none",
        transitionDuration: "0.3s",
        transitionDelay: "0s",
      }),
    ).toBe(0)

    expect(
      parseTransformTransitionMs({
        transitionProperty: "opacity",
        transitionDuration: "0.2s",
        transitionDelay: "0s",
      }),
    ).toBe(0)

    expect(
      parseTransformTransitionMs({
        transitionProperty: "transform",
        transitionDuration: "0s",
        transitionDelay: "0s",
      }),
    ).toBe(0)
  })
})

describe("bar-backdrop horizontal pill grid track morphing", () => {
  it("keeps grid track at minmax(0,1fr) when chrome='pill' has no horizontal sibling accessories so max-width transitions smoothly in both directions", () => {
    const safeArea = { top: true, bottom: true, left: true, right: true }
    const fullClasses = getNavbarTrackLayoutClasses(
      {
        edge: "top",
        behavior: "pinned",
        flow: "overlay",
        isCustomScrollContainer: false,
        safeArea,
        parentTopOffset: undefined,
      },
      "full",
      false,
      true,
    )
    const pillClasses = getNavbarTrackLayoutClasses(
      {
        edge: "top",
        behavior: "pinned",
        flow: "overlay",
        isCustomScrollContainer: false,
        safeArea,
        parentTopOffset: undefined,
      },
      "pill",
      false,
      true,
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

    const bottomPillClasses = getNavbarTrackLayoutClasses(
      {
        edge: "bottom",
        behavior: "pinned",
        flow: "overlay",
        isCustomScrollContainer: false,
        safeArea,
        parentTopOffset: undefined,
      },
      "pill",
      false,
      true,
    )
    expect(bottomPillClasses.split(/\s+/)).toContain(
      `${horizontalAccessoryVariant}:grid-cols-[auto_minmax(0,var(--navbar-pill-max-width))_0px_auto]`,
    )

    const bottomMinimizedClasses = getNavbarTrackLayoutClasses(
      {
        edge: "bottom",
        behavior: "minimizable",
        flow: "overlay",
        isCustomScrollContainer: false,
        safeArea,
        parentTopOffset: undefined,
      },
      "pill",
      true,
      true,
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
    const safeArea = { top: false, bottom: false, left: false, right: false }
    const pillTokens = getNavbarTrackLayoutClasses(
      {
        edge: "bottom",
        behavior: "pinned",
        flow: "overlay",
        isCustomScrollContainer: false,
        safeArea,
        parentTopOffset: undefined,
      },
      "pill",
      false,
      true,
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
    const safeArea = { top: true, bottom: true, left: true, right: true }
    const leftRail = getNavbarTrackLayoutClasses(
      {
        edge: "left",
        behavior: "pinned",
        flow: "inline",
        isCustomScrollContainer: false,
        safeArea,
        parentTopOffset: undefined,
      },
      "full",
      false,
      true,
    )
    const rightRail = getNavbarTrackLayoutClasses(
      {
        edge: "right",
        behavior: "pinned",
        flow: "inline",
        isCustomScrollContainer: false,
        safeArea,
        parentTopOffset: undefined,
      },
      "full",
      false,
      true,
    )
    expect(leftRail).toContain(
      "w-[calc(var(--navbar-track-width)+var(--navbar-safe-area-left))]",
    )
    expect(rightRail).toContain(
      "w-[calc(var(--navbar-track-width)+var(--navbar-safe-area-right))]",
    )
  })

  it("mirrors lateral inline and overlay track grid/justify classes in RTL so edge='left' and edge='right' stay on their physical edges", async () => {
    const safeArea = { top: false, bottom: false, left: false, right: false }

    const leftInline = getNavbarTrackLayoutClasses(
      {
        edge: "left",
        behavior: "pinned",
        flow: "inline",
        isCustomScrollContainer: false,
        safeArea,
        parentTopOffset: undefined,
      },
      "full",
      false,
      true,
    )
    const rightInline = getNavbarTrackLayoutClasses(
      {
        edge: "right",
        behavior: "pinned",
        flow: "inline",
        isCustomScrollContainer: false,
        safeArea,
        parentTopOffset: undefined,
      },
      "full",
      false,
      true,
    )

    expect(leftInline).toContain("col-start-1 row-start-1 rtl:col-start-2")
    expect(rightInline).toContain("col-start-2 row-start-1 rtl:col-start-1")

    const leftCustomOverlay = getNavbarTrackLayoutClasses(
      {
        edge: "left",
        behavior: "pinned",
        flow: "overlay",
        isCustomScrollContainer: true,
        safeArea,
        parentTopOffset: undefined,
      },
      "pill",
      false,
      true,
    )
    const rightCustomOverlay = getNavbarTrackLayoutClasses(
      {
        edge: "right",
        behavior: "pinned",
        flow: "overlay",
        isCustomScrollContainer: true,
        safeArea,
        parentTopOffset: undefined,
      },
      "pill",
      false,
      true,
    )

    expect(leftCustomOverlay).toContain("justify-self-start")
    expect(leftCustomOverlay).toContain("rtl:justify-self-end")
    expect(leftCustomOverlay).toContain("justify-start")
    expect(leftCustomOverlay).toContain("rtl:justify-end")

    expect(rightCustomOverlay).toContain("justify-self-end")
    expect(rightCustomOverlay).toContain("rtl:justify-self-start")
    expect(rightCustomOverlay).toContain("justify-end")
    expect(rightCustomOverlay).toContain("rtl:justify-start")

    const leftFixedOverlay = getNavbarTrackLayoutClasses(
      {
        edge: "left",
        behavior: "pinned",
        flow: "overlay",
        isCustomScrollContainer: false,
        safeArea,
        parentTopOffset: undefined,
      },
      "pill",
      false,
      false,
    )
    const rightFixedOverlay = getNavbarTrackLayoutClasses(
      {
        edge: "right",
        behavior: "pinned",
        flow: "overlay",
        isCustomScrollContainer: false,
        safeArea,
        parentTopOffset: undefined,
      },
      "pill",
      false,
      false,
    )

    expect(leftFixedOverlay).toContain("justify-start")
    expect(leftFixedOverlay).toContain("rtl:justify-end")
    expect(rightFixedOverlay).toContain("justify-end")
    expect(rightFixedOverlay).toContain("rtl:justify-start")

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
