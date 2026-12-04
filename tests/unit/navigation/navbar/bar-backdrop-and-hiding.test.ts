import { describe, expect, it } from "vitest"

import {
  getBarBackdropClasses,
  getNavbarTrackLayoutClasses,
} from "@/lib/bar-backdrop"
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
    expect(pillClasses).toContain("grid-cols-[auto_minmax(0,1fr)_0px_auto]")
    expect(pillClasses.split(/\s+/)).not.toContain(
      "grid-cols-[auto_minmax(0,var(--navbar-pill-max-width))_0px_auto]",
    )
    expect(pillClasses.split(/\s+/)).not.toContain("px-(--navbar-pill-gutter)")
    // Horizontal sibling accessories still engage paired pill-hugging track sizing via :has()
    expect(pillClasses).toContain(
      "has-[>[data-slot=navbar-accessory][data-placement=trailing]]:grid-cols-[auto_minmax(0,var(--navbar-pill-max-width))_0px_auto]",
    )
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
})
