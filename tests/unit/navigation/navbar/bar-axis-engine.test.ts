import { afterEach, describe, expect, it, vi } from "vitest"

import {
  BAR_PRESET_DEFINITIONS,
  compileBarTable,
  getBarEdgeOffsetToken,
  getBarEdgeOffsetValue,
  getBarOrientation,
  getBarPopupSide,
  getBarTrackSize,
  getDefaultBarItemDisplay,
  resolveBarSafeArea,
  resolveBarVisualAxes,
  type BarAxisConfigInput,
  type BarPreset,
} from "@/lib/bar-axis-engine"
import {
  responsiveConfig,
  type EdgeDirection,
  type ResponsiveConfig,
} from "@/lib/responsive-config"

afterEach(() => {
  vi.restoreAllMocks()
})

describe("bar-axis-engine presets, 4-edge derivation, and compile-time narrowing", () => {
  it("defines all 6 canonical presets with pinned migration and rail defaultEdge: left", () => {
    const expectedPresets: readonly BarPreset[] = [
      "solid",
      "glass",
      "morph-pill",
      "floating-pill",
      "minimal",
      "rail",
    ]
    expect(Object.keys(BAR_PRESET_DEFINITIONS).sort()).toEqual(
      [...expectedPresets].sort(),
    )

    // Default (omitted preset + edge) -> solid on top
    const defaultTable = compileBarTable({})
    expect(defaultTable.transitions).toEqual([])
    expect(defaultTable.table.base.preset).toBe("solid")
    expect(defaultTable.table.base.edge).toBe("top")
    expect(defaultTable.table.base.orientation).toBe("horizontal")
    expect(defaultTable.table.base.popupSide).toBe("bottom")
    expect(defaultTable.table.base.behavior).toBe("pinned")
    expect(defaultTable.table.base.flow).toBe("inline")
    expect(defaultTable.table.base.railMode).toBeUndefined()
    expect(defaultTable.table.base.atTop.itemDisplay).toBe("icon-label")
    expect(defaultTable.table.base.atTop.visibility).toBe("auto")

    // preset="rail" with edge omitted defaults to left, collapsed railMode, pinned inline
    const railTable = compileBarTable({ preset: "rail" })
    expect(railTable.transitions).toEqual([])
    expect(railTable.table.base.edge).toBe("left")
    expect(railTable.table.base.orientation).toBe("vertical")
    expect(railTable.table.base.popupSide).toBe("right")
    expect(railTable.table.base.behavior).toBe("pinned")
    expect(railTable.table.base.flow).toBe("inline")
    expect(railTable.table.base.railMode).toBe("collapsed")
    expect(railTable.table.base.atTop.chrome).toBe("full")
    expect(railTable.table.base.atTop.fill).toBe("solid")
    expect(railTable.table.base.atTop.border).toBe("hairline")
    expect(railTable.table.base.atTop.shadow).toBe("none")
    expect(railTable.table.base.atTop.edgeOffset).toBe("none")
    expect(railTable.table.base.atTop.itemDisplay).toBe("stacked")

    // Explicit edge overrides rail defaultEdge
    const rightRail = compileBarTable({ preset: "rail", edge: "right" })
    expect(rightRail.table.base.edge).toBe("right")
    expect(rightRail.table.base.orientation).toBe("vertical")
    expect(rightRail.table.base.popupSide).toBe("left")

    // morph-pill, floating-pill, glass use "pinned"; minimal uses "retractable"
    expect(compileBarTable({ preset: "glass" }).table.base.behavior).toBe(
      "pinned",
    )
    expect(compileBarTable({ preset: "morph-pill" }).table.base.behavior).toBe(
      "pinned",
    )
    expect(
      compileBarTable({ preset: "floating-pill" }).table.base.behavior,
    ).toBe("pinned")
    expect(compileBarTable({ preset: "minimal" }).table.base.behavior).toBe(
      "retractable",
    )
  })

  it("derives orientation, inward popupSide, itemDisplay defaults, track size, and safeArea across all 4 edges", () => {
    expect(getBarOrientation("top")).toBe("horizontal")
    expect(getBarOrientation("bottom")).toBe("horizontal")
    expect(getBarOrientation("left")).toBe("vertical")
    expect(getBarOrientation("right")).toBe("vertical")

    expect(getBarPopupSide("top")).toBe("bottom")
    expect(getBarPopupSide("bottom")).toBe("top")
    expect(getBarPopupSide("left")).toBe("right")
    expect(getBarPopupSide("right")).toBe("left")

    expect(getDefaultBarItemDisplay("top", undefined)).toBe("icon-label")
    expect(getDefaultBarItemDisplay("bottom", undefined)).toBe("stacked")
    expect(getDefaultBarItemDisplay("left", "icon")).toBe("icon")
    expect(getDefaultBarItemDisplay("left", "collapsed")).toBe("stacked")
    expect(getDefaultBarItemDisplay("right", "expanded")).toBe("icon-label")

    expect(getBarTrackSize("top", undefined, undefined)).toBe(
      "calc(var(--spacing, 0.25rem) * 14)",
    )
    expect(getBarTrackSize("bottom", "sm", undefined)).toBe(
      "calc(var(--spacing, 0.25rem) * 12)",
    )
    expect(getBarTrackSize("left", undefined, "icon")).toBe(
      "calc(var(--spacing, 0.25rem) * 16)",
    )
    expect(getBarTrackSize("left", undefined, "collapsed")).toBe(
      "calc(var(--spacing, 0.25rem) * 20)",
    )
    expect(getBarTrackSize("right", undefined, "expanded")).toBe(
      "calc(var(--spacing, 0.25rem) * 60)",
    )

    expect(getBarEdgeOffsetValue("none")).toBe("0px")
    expect(getBarEdgeOffsetValue("sm")).toBe(
      "calc(var(--spacing, 0.25rem) * 2)",
    )
    expect(getBarEdgeOffsetValue("md")).toBe(
      "calc(var(--spacing, 0.25rem) * 3)",
    )

    expect(resolveBarSafeArea(undefined, true)).toEqual({
      top: true,
      bottom: true,
      left: true,
      right: true,
    })
    expect(resolveBarSafeArea(undefined, false)).toEqual({
      top: false,
      bottom: false,
      left: false,
      right: false,
    })
    expect(resolveBarSafeArea({ bottom: false }, true)).toEqual({
      top: true,
      bottom: false,
      left: true,
      right: true,
    })
  })

  it("compiles all 4 edges x 6 presets with silent preset coercions and zero dev warnings", async () => {
    vi.resetModules()
    const { compileBarTable: compileBarTableFresh } =
      await import("@/lib/bar-axis-engine")
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const edges: readonly EdgeDirection[] = ["top", "bottom", "left", "right"]
    const presets: readonly BarPreset[] = [
      "solid",
      "glass",
      "morph-pill",
      "floating-pill",
      "minimal",
      "rail",
    ]

    for (const edge of edges) {
      for (const preset of presets) {
        const compiled = compileBarTableFresh({ edge, preset })
        const tier = compiled.table.base
        expect(tier.edge).toBe(edge)
        expect(tier.preset).toBe(preset)

        if (edge === "bottom") {
          expect(tier.flow).toBe("overlay")
          expect(tier.behavior).not.toBe("static")
          expect(tier.atTop.chrome).not.toBe("contained")
          expect(tier.scrolled.chrome).not.toBe("contained")
          expect(tier.railMode).toBeUndefined()
        }
        if (edge === "left" || edge === "right") {
          expect(tier.atTop.chrome).not.toBe("contained")
          expect(tier.scrolled.chrome).not.toBe("contained")
          if (tier.flow === "inline") {
            expect(tier.behavior).not.toBe("retractable")
          }
          expect(tier.railMode).toBeDefined()
        }
      }
    }

    // Preset-originated coercions (e.g. solid/minimal on bottom, minimal on left) must be silent
    expect(warnSpy).not.toHaveBeenCalled()
  })

  it("emits deduplicated dev warnings on explicit contradictory props and normalizes safely", async () => {
    // Isolate module-level `warnedInvalidBarConfigs` state under Vitest `isolate: false`
    // without adding test-only reset hooks to shipped registry modules.
    vi.resetModules()
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    try {
      const { compileBarTable: compileBarTableFresh } =
        await import("@/lib/bar-axis-engine")

      const bottomInline = compileBarTableFresh({
        edge: "bottom",
        flow: "inline" as never,
        behavior: "static" as never,
        chrome: "contained" as never,
      })
      expect(bottomInline.table.base.flow).toBe("overlay")
      expect(bottomInline.table.base.behavior).toBe("pinned")
      expect(bottomInline.table.base.atTop.chrome).toBe("full")
      expect(warnSpy).toHaveBeenCalledTimes(3)

      // Repeat identical invalid config -> deduplicated (no extra warnings)
      compileBarTableFresh(
        {
          edge: "bottom",
          flow: "inline" as never,
          behavior: "static" as never,
          chrome: "contained" as never,
        },
        { ...responsiveConfig },
      )
      expect(warnSpy).toHaveBeenCalledTimes(3)

      // Left inline + explicit retractable -> normalized to pinned with warning
      const leftInlineRetract = compileBarTableFresh({
        edge: "left",
        flow: "inline",
        behavior: "retractable" as never,
      })
      expect(leftInlineRetract.table.base.behavior).toBe("pinned")
      expect(warnSpy).toHaveBeenCalledTimes(4)

      // Left overlay + explicit retractable -> valid, no warning
      const leftOverlayRetract = compileBarTableFresh({
        edge: "left",
        flow: "overlay",
        behavior: "retractable",
      })
      expect(leftOverlayRetract.table.base.behavior).toBe("retractable")
      expect(warnSpy).toHaveBeenCalledTimes(4)

      // Top + explicit minimizable / visibility="minimized" -> normalized with warnings
      const topMinimizable = compileBarTableFresh({
        edge: "top",
        behavior: "minimizable" as never,
        visibility: "minimized" as never,
      })
      expect(topMinimizable.table.base.behavior).toBe("pinned")
      expect(topMinimizable.table.base.atTop.visibility).toBe("visible")
      expect(warnSpy).toHaveBeenCalledTimes(6)

      // Left inline + explicit visibility="retracted" -> normalized to "visible"
      const leftInlineVisRetract = compileBarTableFresh({
        edge: "left",
        flow: "inline",
        visibility: "retracted",
      })
      expect(leftInlineVisRetract.table.base.atTop.visibility).toBe("visible")
      expect(warnSpy).toHaveBeenCalledTimes(7)

      // Toggleable + explicit flow="inline" -> normalized to "overlay"
      const toggleInline = compileBarTableFresh({
        edge: "top",
        behavior: "toggleable",
        flow: "inline" as never,
      })
      expect(toggleInline.table.base.flow).toBe("overlay")
      expect(warnSpy).toHaveBeenCalledTimes(8)

      // Full chrome + explicit edgeOffset="md" -> clamped to "none"
      const fullOffset = compileBarTableFresh({
        edge: "top",
        chrome: "full",
        edgeOffset: "md",
      })
      expect(fullOffset.table.base.atTop.edgeOffset).toBe("none")
      expect(warnSpy).toHaveBeenCalledTimes(9)

      // keyboardBehavior defaults to "hide" on bottom, "none" off bottom, normalizes silently across responsive bottom <-> left, and warns once on non-bottom static edges
      expect(
        compileBarTableFresh({ edge: "bottom" }).table.base.keyboardBehavior,
      ).toBe("hide")
      expect(
        compileBarTableFresh({ edge: "bottom", keyboardBehavior: "lift" }).table
          .base.keyboardBehavior,
      ).toBe("lift")
      expect(
        compileBarTableFresh({ edge: "bottom", keyboardBehavior: "none" }).table
          .base.keyboardBehavior,
      ).toBe("none")
      expect(
        compileBarTableFresh({ edge: "top" }).table.base.keyboardBehavior,
      ).toBe("none")

      const adaptiveKeyboard = compileBarTableFresh({
        edge: { base: "bottom", md: "left" },
        keyboardBehavior: "lift",
      })
      expect(adaptiveKeyboard.table.base.keyboardBehavior).toBe("lift")
      expect(adaptiveKeyboard.table.md.keyboardBehavior).toBe("none")
      expect(warnSpy).toHaveBeenCalledTimes(9)

      const invalidTopKeyboard = compileBarTableFresh({
        edge: "top",
        keyboardBehavior: "lift" as never,
      })
      expect(invalidTopKeyboard.table.base.keyboardBehavior).toBe("none")
      expect(warnSpy).toHaveBeenCalledTimes(10)
    } finally {
      // Evict the dirty module instance so later test files in the same worker see fresh warning caches.
      vi.resetModules()
    }
  })

  it("inherits valid axes across invalid literals but resets an unknown preset to solid", () => {
    const warnings = vi.spyOn(console, "warn").mockImplementation(() => {})
    const compiled = compileBarTable({
      // @ts-expect-error Prototype names are not Edge Directions.
      edge: { base: "bottom", md: "constructor", xl: "top" },
      // @ts-expect-error Only the canonical preset names are valid.
      preset: { base: "glass", md: "__proto__" },
      // @ts-expect-error A Bar Fill is not a Bar Behavior.
      behavior: { base: "retractable", md: "glass" },
      // @ts-expect-error A Bar Behavior is not a Bar Fill.
      fill: { base: "transparent", md: "pinned", xl: "solid" },
    })

    expect(compiled.table.base.preset).toBe("glass")
    expect(compiled.table.md.edge).toBe("bottom")
    expect(compiled.table.md.behavior).toBe("retractable")
    expect(compiled.table.md.atTop.fill).toBe("transparent")
    expect(compiled.table.md.preset).toBe("solid")
    expect(compiled.table.xl.edge).toBe("top")
    expect(compiled.table.xl.atTop.fill).toBe("solid")
    expect(warnings).toHaveBeenCalledTimes(1)
    expect(warnings).toHaveBeenCalledWith(
      expect.stringContaining('Unknown Navbar preset "__proto__"'),
    )
  })

  it("supports Breakpoint-mappable edge and preset on the canonical Resolution Cascade", () => {
    const compiled = compileBarTable({
      edge: { base: "bottom", md: "left", xl: "top" },
      preset: { base: "floating-pill", md: "rail", xl: "morph-pill" },
    })

    expect(compiled.transitions).toEqual(["md", "xl"])
    expect(compiled.table.base.edge).toBe("bottom")
    expect(compiled.table.base.preset).toBe("floating-pill")
    expect(compiled.table.base.flow).toBe("overlay")
    expect(compiled.table.base.popupSide).toBe("top")

    expect(compiled.table.sm.edge).toBe("bottom")
    expect(compiled.table.sm.preset).toBe("floating-pill")

    expect(compiled.table.md.edge).toBe("left")
    expect(compiled.table.md.preset).toBe("rail")
    expect(compiled.table.md.flow).toBe("inline")
    expect(compiled.table.md.railMode).toBe("collapsed")
    expect(compiled.table.md.popupSide).toBe("right")

    expect(compiled.table.lg.edge).toBe("left")
    expect(compiled.table.xl.edge).toBe("top")
    expect(compiled.table.xl.preset).toBe("morph-pill")
    expect(compiled.table.xl.flow).toBe("overlay")
    expect(compiled.table.xl.popupSide).toBe("bottom")

    // Breakpoint-mappable preset with omitted edge resolves rail tier to left!
    const presetOnlyCascade = compileBarTable({
      preset: { base: "floating-pill", md: "rail" },
    })
    expect(presetOnlyCascade.transitions).toEqual(["md"])
    expect(presetOnlyCascade.table.base.edge).toBe("top")
    expect(presetOnlyCascade.table.md.edge).toBe("left")
    expect(presetOnlyCascade.table.md.railMode).toBe("collapsed")

    // Custom breakpoints config
    const customConfig: ResponsiveConfig<{ readonly tablet: string }> = {
      breakpoints: { tablet: "48rem" },
      defaultResponsive: "tablet",
      defaultEdge: { drawer: "bottom", sheet: "right" },
      ssrBreakpoint: "base",
      ssrInputCapability: "fine",
    }
    const customCompiled = compileBarTable(
      { edge: { base: "bottom", tablet: "right" } },
      customConfig,
    )
    expect(customCompiled.transitions).toEqual(["tablet"])
    expect(customCompiled.table.base.edge).toBe("bottom")
    expect(customCompiled.table.tablet.edge).toBe("right")
  })

  it("evaluates extended BarScrollAxisMap precedence (landmarks -> thresholds -> scrollingDown/Up -> scrolled -> atTop) and auto-enables tierUsesDirection", () => {
    const compiled = compileBarTable({
      edge: "right",
      flow: "overlay",
      chrome: "pill",
      visibility: {
        atTop: "retracted",
        scrolled: "visible",
        scrollingDown: "retracted",
        scrollingUp: "visible",
        thresholds: {
          mid: "visible",
          deep: "retracted",
        },
        landmarks: {
          hero: "visible",
          footer: "retracted",
        },
      },
      fill: {
        atTop: "transparent",
        scrolled: "solid",
        scrollingUp: "glass",
        thresholds: {
          mid: "glass",
        },
        landmarks: {
          footer: "solid",
        },
      },
    })

    const tier = compiled.table.base
    expect(tier.tierUsesDirection).toBe(true)
    expect(tier.tierUsesGlass).toBe(true)
    expect(tier.hasThresholds).toBe(true)
    expect(tier.hasLandmarks).toBe(true)

    // 1. atTop (idle)
    const atTop = resolveBarVisualAxes(tier, {
      scrolled: false,
      direction: "idle",
      thresholds: { mid: false, deep: false },
      passedLandmarks: [],
    })
    expect(atTop.visibility).toBe("retracted")
    expect(atTop.fill).toBe("transparent")

    // 2. scrolled (idle direction falls back to scrolled)
    const scrolledIdle = resolveBarVisualAxes(tier, {
      scrolled: true,
      direction: "idle",
      thresholds: { mid: false, deep: false },
      passedLandmarks: [],
    })
    expect(scrolledIdle.visibility).toBe("visible")
    expect(scrolledIdle.fill).toBe("solid")

    // 3. scrollingDown overrides scrolled
    const scrollingDown = resolveBarVisualAxes(tier, {
      scrolled: true,
      direction: "down",
      thresholds: { mid: false, deep: false },
      passedLandmarks: [],
    })
    expect(scrollingDown.visibility).toBe("retracted")
    expect(scrollingDown.fill).toBe("solid")

    // 4. scrollingUp overrides scrolled
    const scrollingUp = resolveBarVisualAxes(tier, {
      scrolled: true,
      direction: "up",
      thresholds: { mid: false, deep: false },
      passedLandmarks: [],
    })
    expect(scrollingUp.visibility).toBe("visible")
    expect(scrollingUp.fill).toBe("glass")

    // 5. thresholds override scrollingDown/Up (last passed in declared order wins)
    const midThreshold = resolveBarVisualAxes(tier, {
      scrolled: true,
      direction: "down",
      thresholds: { mid: true, deep: false },
      passedLandmarks: [],
    })
    expect(midThreshold.visibility).toBe("visible")
    expect(midThreshold.fill).toBe("glass")

    const deepThreshold = resolveBarVisualAxes(tier, {
      scrolled: true,
      direction: "up",
      thresholds: { mid: true, deep: true },
      passedLandmarks: [],
    })
    expect(deepThreshold.visibility).toBe("retracted")

    // 6. landmarks override thresholds (last passed landmark wins)
    const heroLandmark = resolveBarVisualAxes(tier, {
      scrolled: true,
      direction: "down",
      thresholds: { mid: true, deep: true },
      passedLandmarks: ["hero"],
    })
    expect(heroLandmark.visibility).toBe("visible")

    const footerLandmark = resolveBarVisualAxes(tier, {
      scrolled: true,
      direction: "up",
      thresholds: { mid: true, deep: false },
      passedLandmarks: ["hero", "footer"],
    })
    expect(footerLandmark.visibility).toBe("retracted")
    expect(footerLandmark.fill).toBe("solid")

    // Non-directional config keeps tierUsesDirection: false
    const nonDirectional = compileBarTable({
      visibility: { atTop: "visible", scrolled: "retracted" },
    })
    expect(nonDirectional.table.base.tierUsesDirection).toBe(false)
  })

  it("enforces effective-edge static TypeScript narrowing including preset='rail' with omitted edge", () => {
    // Valid: preset="rail" with edge omitted -> effective edge "left" -> railMode="expanded" compiles!
    const validRailOmittedEdge: BarAxisConfigInput<
      "base" | "md",
      string,
      string,
      undefined,
      "rail"
    > = {
      preset: "rail",
      railMode: "expanded",
      flow: "inline",
      behavior: "pinned",
      chrome: "full",
    }
    expect(validRailOmittedEdge.railMode).toBe("expanded")

    // Valid: Breakpoint-mappable preset widens cleanly
    const validResponsivePreset: BarAxisConfigInput<
      "base" | "md",
      string,
      string,
      undefined,
      { readonly base: "floating-pill"; readonly md: "rail" }
    > = {
      preset: { base: "floating-pill", md: "rail" },
      railMode: "expanded",
    }
    expect(validResponsivePreset.railMode).toBe("expanded")

    // Valid: left + overlay + retractable
    const validLeftOverlayRetract: BarAxisConfigInput<
      "base" | "md",
      string,
      string,
      "left",
      undefined,
      "overlay"
    > = {
      edge: "left",
      flow: "overlay",
      behavior: "retractable",
      chrome: "pill",
    }
    expect(validLeftOverlayRetract.behavior).toBe("retractable")

    // Valid: bottom + minimizable + visibility="minimized" + keyboardBehavior="lift"
    const validBottom: BarAxisConfigInput<
      "base" | "md",
      string,
      string,
      "bottom"
    > = {
      edge: "bottom",
      flow: "overlay",
      behavior: "minimizable",
      chrome: "pill",
      visibility: "minimized",
      keyboardBehavior: "lift",
      scrollBehavior: "minimizable",
    }
    expect(validBottom.behavior).toBe("minimizable")

    // Invalid static combinations rejected at compile time:
    const invalidTopRailMode: BarAxisConfigInput<
      "base",
      string,
      string,
      "top"
    > = {
      edge: "top",
      // @ts-expect-error railMode is forbidden on static effective edge="top"
      railMode: "expanded",
    }
    expect(invalidTopRailMode.edge).toBe("top")

    const invalidDefaultOmittedRailMode: BarAxisConfigInput<
      "base",
      string,
      string,
      undefined,
      "solid"
    > = {
      preset: "solid",
      // @ts-expect-error effective edge is "top" when preset="solid" and edge is omitted
      railMode: "collapsed",
    }
    expect(invalidDefaultOmittedRailMode.preset).toBe("solid")

    const invalidBottomProps: BarAxisConfigInput<
      "base",
      string,
      string,
      "bottom"
    > = {
      edge: "bottom",
      // @ts-expect-error flow="inline" is forbidden on edge="bottom"
      flow: "inline",
      // @ts-expect-error behavior="static" is forbidden on edge="bottom"
      behavior: "static",
      // @ts-expect-error chrome="contained" is forbidden on edge="bottom"
      chrome: "contained",
      // @ts-expect-error railMode is forbidden on edge="bottom"
      railMode: "icon",
    }
    expect(invalidBottomProps.edge).toBe("bottom")

    const invalidTopBottomOnlyProps: BarAxisConfigInput<
      "base",
      string,
      string,
      "top"
    > = {
      edge: "top",
      // @ts-expect-error behavior="minimizable" is exclusive to edge="bottom"
      behavior: "minimizable",
      // @ts-expect-error visibility="minimized" is exclusive to edge="bottom"
      visibility: "minimized",
      // @ts-expect-error keyboardBehavior is exclusive to edge="bottom"
      keyboardBehavior: "hide",
      // @ts-expect-error scrollBehavior="minimizable" is exclusive to edge="bottom"
      scrollBehavior: "minimizable",
    }
    expect(invalidTopBottomOnlyProps.edge).toBe("top")

    const invalidLeftInlineProps: BarAxisConfigInput<
      "base",
      string,
      string,
      "left",
      undefined,
      "inline"
    > = {
      edge: "left",
      flow: "inline",
      // @ts-expect-error behavior="retractable" requires flow="overlay" on left/right
      behavior: "retractable",
      // @ts-expect-error chrome="contained" is forbidden on left/right
      chrome: "contained",
      // @ts-expect-error keyboardBehavior is forbidden on left/right
      keyboardBehavior: "hide",
    }
    expect(invalidLeftInlineProps.edge).toBe("left")

    const invalidToggleableInline: BarAxisConfigInput<
      "base",
      string,
      string,
      "top",
      undefined,
      undefined,
      "toggleable"
    > = {
      edge: "top",
      behavior: "toggleable",
      // @ts-expect-error flow="inline" is forbidden with behavior="toggleable"
      flow: "inline",
    }
    expect(invalidToggleableInline.behavior).toBe("toggleable")
  })

  it("computes pill --navbar-offset-* using max(edgeOffset, safe-area) without double-counting notched insets", () => {
    expect(
      getBarEdgeOffsetToken({
        edge: "bottom",
        behavior: "pinned",
        open: true,
        trackDensity: "md",
        railMode: undefined,
        maxScrollEdgeOffset: "md",
        safeArea: true,
      }),
    ).toBe(
      "calc(var(--spacing, 0.25rem) * 14 + max(calc(var(--spacing, 0.25rem) * 3), env(safe-area-inset-bottom, 0px)))",
    )

    expect(
      getBarEdgeOffsetToken({
        edge: "top",
        behavior: "pinned",
        open: true,
        trackDensity: "md",
        railMode: undefined,
        maxScrollEdgeOffset: "sm",
        safeArea: true,
      }),
    ).toBe(
      "calc(var(--spacing, 0.25rem) * 14 + max(calc(var(--spacing, 0.25rem) * 2), env(safe-area-inset-top, 0px)))",
    )

    expect(
      getBarEdgeOffsetToken({
        edge: "left",
        behavior: "retractable",
        open: true,
        trackDensity: undefined,
        railMode: "icon",
        maxScrollEdgeOffset: "sm",
        safeArea: true,
      }),
    ).toBe(
      "calc(var(--navbar-rail-icon-width, calc(var(--spacing, 0.25rem) * 16)) + max(calc(var(--spacing, 0.25rem) * 2), env(safe-area-inset-left, 0px)))",
    )

    // Non-safeArea pill retains edgeOffset directly; non-pill safeArea retains env() directly
    expect(
      getBarEdgeOffsetToken({
        edge: "bottom",
        behavior: "pinned",
        open: true,
        trackDensity: "md",
        railMode: undefined,
        maxScrollEdgeOffset: "md",
        safeArea: false,
      }),
    ).toBe("calc(var(--spacing, 0.25rem) * 14 + var(--spacing, 0.25rem) * 3)")

    expect(
      getBarEdgeOffsetToken({
        edge: "top",
        behavior: "pinned",
        open: true,
        trackDensity: "md",
        railMode: undefined,
        maxScrollEdgeOffset: "none",
        safeArea: true,
      }),
    ).toBe("calc(var(--spacing, 0.25rem) * 14 + env(safe-area-inset-top, 0px))")
  })

  it("avoids cache key collisions when landmark or threshold names contain delimiter characters", () => {
    const first = compileBarTable({
      fill: {
        landmarks: {
          a: "glass",
          b: "solid",
        },
      },
    })
    const second = compileBarTable({
      fill: {
        landmarks: {
          "a:glass,b": "solid",
        },
      },
    })

    expect(first).not.toBe(second)
    expect(
      resolveBarVisualAxes(first.table.base, {
        scrolled: false,
        direction: "idle",
        thresholds: {},
        passedLandmarks: ["a"],
      }).fill,
    ).toBe("glass")
    expect(
      resolveBarVisualAxes(second.table.base, {
        scrolled: false,
        direction: "idle",
        thresholds: {},
        passedLandmarks: ["a"],
      }).fill,
    ).toBe("solid")
  })

  it("defaults safeArea edges to false when parentOffsets already occupies that edge unless explicitly configured", () => {
    const parentOffsets = {
      top: "0px",
      bottom:
        "calc(var(--spacing, 0.25rem) * 14 + env(safe-area-inset-bottom, 0px))",
      left: "0px",
      right: "0px",
    } as const

    expect(resolveBarSafeArea(undefined, true, parentOffsets)).toEqual({
      top: true,
      bottom: false,
      left: true,
      right: true,
    })

    // Explicit boolean or per-edge object overrides the parent-offset default
    expect(resolveBarSafeArea(true, true, parentOffsets)).toEqual({
      top: true,
      bottom: true,
      left: true,
      right: true,
    })
    expect(
      resolveBarSafeArea({ bottom: true, left: false }, true, parentOffsets),
    ).toEqual({
      top: true,
      bottom: true,
      left: false,
      right: true,
    })
  })

  it("preserves Breakpoint transitions when tiers match resolved visual axes but differ in atTopExplicit / scrolledExplicit", () => {
    // At base: edgeOffset is implicit "none" (auto-promotes to "md" when landmark switches chrome to "pill").
    // At md: edgeOffset is explicit "none" (stays "none" even when landmark switches chrome to "pill").
    const compiled = compileBarTable({
      preset: "solid",
      chrome: { landmarks: { hero: "pill" } },
      edgeOffset: { md: "none" },
    })

    expect(compiled.transitions).toContain("md")
    expect(compiled.table.md).not.toBe(compiled.table.base)
    expect(compiled.table.base.atTopExplicit.edgeOffset).toBe(false)
    expect(compiled.table.md.atTopExplicit.edgeOffset).toBe(true)

    const baseHero = resolveBarVisualAxes(compiled.table.base, {
      scrolled: false,
      direction: "idle",
      thresholds: {},
      passedLandmarks: ["hero"],
    })
    const mdHero = resolveBarVisualAxes(compiled.table.md, {
      scrolled: false,
      direction: "idle",
      thresholds: {},
      passedLandmarks: ["hero"],
    })

    expect(baseHero.chrome).toBe("pill")
    expect(baseHero.edgeOffset).toBe("md")
    expect(mdHero.chrome).toBe("pill")
    expect(mdHero.edgeOffset).toBe("none")
  })

  it("warns once on explicit railMode for non-lateral edges while staying silent for preset defaults and responsive lateral maps", async () => {
    vi.resetModules()
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    try {
      const { compileBarTable: compileBarTableFresh } =
        await import("@/lib/bar-axis-engine")

      // Preset default on top/bottom stays silent
      expect(
        compileBarTableFresh({ edge: "top", preset: "rail" }).table.base
          .railMode,
      ).toBeUndefined()
      expect(
        compileBarTableFresh({ edge: "bottom", preset: "rail" }).table.base
          .railMode,
      ).toBeUndefined()
      expect(warnSpy).not.toHaveBeenCalled()

      // Responsive maps containing a lateral tier stay silent
      const responsiveEdge = compileBarTableFresh({
        edge: { base: "bottom", md: "left" },
        railMode: "expanded",
      })
      expect(responsiveEdge.table.base.railMode).toBeUndefined()
      expect(responsiveEdge.table.md.railMode).toBe("expanded")

      const responsivePreset = compileBarTableFresh({
        preset: { base: "floating-pill", md: "rail" },
        railMode: "icon",
      })
      expect(responsivePreset.table.base.railMode).toBeUndefined()
      expect(responsivePreset.table.md.railMode).toBe("icon")
      expect(warnSpy).not.toHaveBeenCalled()

      // Explicit railMode on static top warns once (deduplicated)
      const topRail = compileBarTableFresh({
        edge: "top",
        railMode: "expanded" as never,
      })
      expect(topRail.table.base.railMode).toBeUndefined()
      expect(warnSpy).toHaveBeenCalledTimes(1)
      expect(String(warnSpy.mock.calls[0]?.[0])).toContain("railMode")

      compileBarTableFresh(
        { edge: "top", railMode: "expanded" as never },
        { ...responsiveConfig },
      )
      expect(warnSpy).toHaveBeenCalledTimes(1)

      // Explicit railMode on static bottom warns once (deduplicated)
      const bottomRail = compileBarTableFresh({
        edge: "bottom",
        railMode: "icon" as never,
      })
      expect(bottomRail.table.base.railMode).toBeUndefined()
      expect(warnSpy).toHaveBeenCalledTimes(2)
      expect(String(warnSpy.mock.calls[1]?.[0])).toContain("railMode")
    } finally {
      vi.resetModules()
    }
  })

  it("normalizes explicit behavior='static' + flow='inline' + visibility='retracted' to 'visible' with a deduplicated dev warning", async () => {
    vi.resetModules()
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    try {
      const {
        compileBarTable: compileBarTableFresh,
        resolveBarVisualAxes: resolveBarVisualAxesFresh,
      } = await import("@/lib/bar-axis-engine")

      // Explicit static + inline + retracted -> normalized to visible + deduplicated warning
      const staticInline = compileBarTableFresh({
        edge: "top",
        behavior: "static",
        flow: "inline",
        visibility: { atTop: "visible", scrolled: "retracted" },
      })
      expect(staticInline.table.base.atTop.visibility).toBe("visible")
      expect(staticInline.table.base.scrolled.visibility).toBe("visible")
      expect(warnSpy).toHaveBeenCalledTimes(1)
      expect(String(warnSpy.mock.calls[0]?.[0])).toContain('behavior="static"')

      // Repeated call is deduplicated
      compileBarTableFresh(
        {
          edge: "top",
          behavior: "static",
          flow: "inline",
          visibility: "retracted",
        },
        { ...responsiveConfig },
      )
      expect(warnSpy).toHaveBeenCalledTimes(1)

      // Dynamic landmark visibility="retracted" on static inline also normalizes to "visible"
      const staticInlineLandmark = compileBarTableFresh({
        edge: "top",
        behavior: "static",
        flow: "inline",
        visibility: { landmarks: { hero: "retracted" } },
      })
      const resolvedAtHero = resolveBarVisualAxesFresh(
        staticInlineLandmark.table.base,
        {
          scrolled: true,
          direction: "down",
          thresholds: {},
          passedLandmarks: ["hero"],
        },
      )
      expect(resolvedAtHero.visibility).toBe("visible")
      expect(warnSpy).toHaveBeenCalledTimes(1)

      // Static + overlay + retracted remains allowed without warning
      const staticOverlay = compileBarTableFresh({
        edge: "top",
        behavior: "static",
        flow: "overlay",
        visibility: "retracted",
      })
      expect(staticOverlay.table.base.atTop.visibility).toBe("retracted")
      expect(warnSpy).toHaveBeenCalledTimes(1)
    } finally {
      vi.resetModules()
    }
  })

  it("suppresses scrollBehavior='minimizable' warning when any responsive tier is bottom+toggleable while still normalizing non-bottom tiers and warning when no bottom toggleable tier exists (F8)", async () => {
    vi.resetModules()
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    try {
      const { compileBarTable: compileBarTableFresh } =
        await import("@/lib/bar-axis-engine")

      // Valid responsive bottom -> top toggleable bar with scalar scrollBehavior="minimizable": zero warnings.
      const validResponsive = compileBarTableFresh({
        edge: { base: "bottom", md: "top" },
        behavior: "toggleable",
        scrollBehavior: "minimizable",
      })
      expect(validResponsive.table.base.scrollBehavior).toBe("minimizable")
      expect(validResponsive.table.md.scrollBehavior).toBe("pinned")
      expect(warnSpy).not.toHaveBeenCalled()

      // Responsive bar with a bottom tier that is NOT toggleable (no bottom+toggleable tier): warns!
      const noBottomToggleable = compileBarTableFresh({
        edge: { base: "bottom", md: "top" },
        behavior: { base: "pinned", md: "toggleable" },
        scrollBehavior: "minimizable",
      })
      expect(noBottomToggleable.table.base.scrollBehavior).toBe("pinned")
      expect(noBottomToggleable.table.md.scrollBehavior).toBe("pinned")
      expect(warnSpy).toHaveBeenCalledTimes(1)
      expect(String(warnSpy.mock.calls[0]?.[0])).toContain(
        'scrollBehavior="minimizable"',
      )

      // Static non-bottom toggleable bar still warns once.
      const staticLeft = compileBarTableFresh({
        edge: "left",
        behavior: "toggleable",
        scrollBehavior: "minimizable" as never,
      })
      expect(staticLeft.table.base.scrollBehavior).toBe("pinned")
      expect(warnSpy).toHaveBeenCalledTimes(2)
      expect(String(warnSpy.mock.calls[1]?.[0])).toContain(
        'scrollBehavior="minimizable"',
      )
    } finally {
      vi.resetModules()
    }
  })
})
