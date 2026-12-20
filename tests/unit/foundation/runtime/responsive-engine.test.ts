import fs from "node:fs"
import path from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  responsiveBreakpoints,
  responsiveConfig,
  type AdaptedSurface,
  type AdaptedSurfaceSpec,
  type AdaptedSurfaceWithEdge,
  type DefaultResponsiveInput,
  type DefaultResponsiveSurfaceSpec,
} from "@/lib/responsive-config"
import {
  areResponsiveInputsEqual,
  buildTransitionQueries,
  cloneAndFreezeResponsiveInput,
  compileBreakpointTierTable,
  compileResponsiveTable,
  getResolvedSurfaceEdge,
  warnUnknownResponsiveConfig,
  type AdaptedSurface as EngineAdaptedSurface,
  type AdaptedSurfaceSpec as EngineAdaptedSurfaceSpec,
  type AdaptedSurfaceWithEdge as EngineAdaptedSurfaceWithEdge,
  type DefaultResponsiveInput as EngineDefaultResponsiveInput,
  type DefaultResponsiveSurfaceSpec as EngineDefaultResponsiveSurfaceSpec,
  type EdgeDirection,
  type OverlayModalMode,
  type ResolvedSurfaceVariant,
  type ResponsiveConfig,
  type ResponsiveInput,
  type ResponsiveModalProp,
  type ResponsiveOverlayInput,
  type ResponsiveSurfaceSpec,
} from "@/lib/responsive-engine"

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("responsive-config defaults", () => {
  it("exports canonical Tailwind v4 breakpoints and zero-Provider defaults", () => {
    expect(responsiveBreakpoints).toEqual({
      sm: "40rem",
      md: "48rem",
      lg: "64rem",
      xl: "80rem",
      "2xl": "96rem",
    })
    expect(responsiveConfig).toEqual({
      breakpoints: responsiveBreakpoints,
      defaultResponsive: "md",
      defaultEdge: {
        drawer: "bottom",
        sheet: "right",
      },
      ssrBreakpoint: "md",
      ssrInputCapability: "fine",
    })
  })
})

describe("compileResponsiveTable Resolution Cascade", () => {
  it("resolves Breakpoint shorthand 'md' to Drawer below md and Native Surface at md+", () => {
    const compiled = compileResponsiveTable<"dialog" | "drawer" | "sheet">(
      "md",
      "dialog",
    )

    expect(compiled.transitions).toEqual(["md"])
    expect(compiled.table.base).toEqual({
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
    })
    expect(compiled.table.sm).toBe(compiled.table.base)
    expect(compiled.table.md).toEqual({ surface: "dialog" })
    expect(compiled.table.lg).toBe(compiled.table.md)
    expect(compiled.table.xl).toBe(compiled.table.md)
    expect(compiled.table["2xl"]).toBe(compiled.table.md)
  })

  it("resolves Breakpoint shorthand 'base' to Native Surface everywhere with empty transitions", () => {
    const compiled = compileResponsiveTable<"dialog" | "drawer" | "sheet">(
      "base",
      "dialog",
    )

    expect(compiled.transitions).toEqual([])
    expect(compiled.table.base).toEqual({ surface: "dialog" })
    expect(compiled.table.sm).toBe(compiled.table.base)
    expect(compiled.table.md).toBe(compiled.table.base)
    expect(compiled.table.lg).toBe(compiled.table.base)
    expect(compiled.table.xl).toBe(compiled.table.base)
    expect(compiled.table["2xl"]).toBe(compiled.table.base)
  })

  it("resolves explicit empty map {} to Default Fallback Surface everywhere with empty transitions", () => {
    const compiled = compileResponsiveTable<"dialog" | "drawer" | "sheet">(
      {},
      "dialog",
    )

    expect(compiled.transitions).toEqual([])
    expect(compiled.table.base).toEqual({
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
    })
    expect(compiled.table.sm).toBe(compiled.table.base)
    expect(compiled.table.md).toBe(compiled.table.base)
    expect(compiled.table.lg).toBe(compiled.table.base)
    expect(compiled.table.xl).toBe(compiled.table.base)
    expect(compiled.table["2xl"]).toBe(compiled.table.base)
  })

  it("applies mobile-first cascade without cross-Surface edge bleed", () => {
    const input: ResponsiveOverlayInput<"dialog"> = {
      base: "drawer",
      sm: "sheet",
      md: "drawer",
      lg: "dialog",
    }
    const compiled = compileResponsiveTable(input, "dialog")

    expect(compiled.transitions).toEqual(["sm", "md", "lg"])
    expect(compiled.table.base).toEqual({
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
    })
    expect(compiled.table.sm).toEqual({
      surface: "sheet",
      edge: "right",
    })
    expect(compiled.table.md).toEqual({
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
    })
    expect(compiled.table.lg).toEqual({ surface: "dialog" })
    expect(compiled.table.xl).toBe(compiled.table.lg)
    expect(compiled.table["2xl"]).toBe(compiled.table.lg)
  })

  it("inherits complete Surface and Edge Direction across unspecified Breakpoints", () => {
    const compiled = compileResponsiveTable<"dialog" | "drawer" | "sheet">(
      {
        base: "drawer-left",
        lg: "dialog",
      },
      "dialog",
    )

    expect(compiled.transitions).toEqual(["lg"])
    expect(compiled.table.base).toEqual({
      surface: "drawer",
      edge: "left",
      swipeDirection: "left",
    })
    expect(compiled.table.sm).toBe(compiled.table.base)
    expect(compiled.table.md).toBe(compiled.table.base)
    expect(compiled.table.lg).toEqual({ surface: "dialog" })
  })

  it("falls back to Default Fallback Surface below lowest configured tier", () => {
    const compiled = compileResponsiveTable<"dialog" | "drawer" | "sheet">(
      {
        sm: "sheet",
        lg: "dialog",
      },
      "dialog",
    )

    expect(compiled.transitions).toEqual(["sm", "lg"])
    expect(compiled.table.base).toEqual({
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
    })
    expect(compiled.table.sm).toEqual({ surface: "sheet", edge: "right" })
    expect(compiled.table.md).toBe(compiled.table.sm)
    expect(compiled.table.lg).toEqual({ surface: "dialog" })
  })

  it("resets Edge Direction to the Surface default when a Surface is re-specified without edge", () => {
    const compiled = compileResponsiveTable<"dialog" | "drawer" | "sheet">(
      {
        base: "drawer-left",
        sm: "drawer",
      },
      "dialog",
    )

    expect(compiled.transitions).toEqual(["sm"])
    expect(compiled.table.base).toEqual({
      surface: "drawer",
      edge: "left",
      swipeDirection: "left",
    })
    expect(compiled.table.sm).toEqual({
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
    })
  })

  it("omits transitions when an explicit tier resolves to the same Surface and Edge Direction", () => {
    const compiled = compileResponsiveTable<"dialog" | "drawer" | "sheet">(
      {
        base: "drawer-bottom",
        sm: "drawer",
      },
      "dialog",
    )

    expect(compiled.transitions).toEqual([])
    expect(compiled.table.sm).toBe(compiled.table.base)
  })

  it("substitutes 'native' in global config.defaultResponsive with the concrete Native Surface", () => {
    const customConfig: ResponsiveConfig = {
      ...responsiveConfig,
      defaultResponsive: {
        base: "drawer",
        sm: "sheet-left",
        lg: "native",
      },
    }

    const compiled = compileResponsiveTable<"popover" | "drawer" | "sheet">(
      undefined,
      "popover",
      customConfig,
    )

    expect(compiled.transitions).toEqual(["sm", "lg"])
    expect(compiled.table.base).toEqual({
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
    })
    expect(compiled.table.sm).toEqual({ surface: "sheet", edge: "left" })
    expect(compiled.table.md).toBe(compiled.table.sm)
    expect(compiled.table.lg).toEqual({ surface: "popover" })
  })

  it("handles 2-way sheet-native and same-Surface Edge Direction morphing", () => {
    const shorthand = compileResponsiveTable<"sheet" | "drawer">("md", "sheet")
    expect(shorthand.transitions).toEqual(["md"])
    expect(shorthand.table.base).toEqual({
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
    })
    expect(shorthand.table.md).toEqual({ surface: "sheet", edge: "right" })

    const morphInput: ResponsiveInput<"sheet" | "drawer"> = {
      base: "drawer-bottom",
      md: "drawer-right",
    }
    const morph = compileResponsiveTable(morphInput, "sheet")
    expect(morph.transitions).toEqual(["md"])
    expect(morph.table.base).toEqual({
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
    })
    expect(morph.table.md).toEqual({
      surface: "drawer",
      edge: "right",
      swipeDirection: "right",
    })
  })

  it("protects all four hyphenated Native Surfaces and hyphenated custom Breakpoints without hyphen splitting", () => {
    const hyphenatedNativeSurfaces = [
      "hover-card",
      "alert-dialog",
      "context-menu",
      "navigation-menu",
    ] as const

    for (const nativeSurface of hyphenatedNativeSurfaces) {
      const compiled = compileResponsiveTable(
        { base: "drawer-top", sm: "sheet-left", lg: nativeSurface },
        nativeSurface,
      )
      expect(compiled.table.base).toEqual({
        surface: "drawer",
        edge: "top",
        swipeDirection: "up",
      })
      expect(compiled.table.sm).toEqual({ surface: "sheet", edge: "left" })
      expect(compiled.table.lg).toEqual({ surface: nativeSurface })
      expect(compiled.transitions).toEqual(["sm", "lg"])
    }

    const customBreakpoints = {
      "phone-lg": "30rem",
      "tablet-md": "48rem",
    } as const
    const customConfig = {
      breakpoints: customBreakpoints,
      defaultResponsive: "tablet-md",
      defaultEdge: { drawer: "bottom", sheet: "right" },
      ssrBreakpoint: "tablet-md",
      ssrInputCapability: "fine",
    } as const satisfies ResponsiveConfig<typeof customBreakpoints>

    const customCompiled = compileResponsiveTable(
      { "phone-lg": "sheet-top", "tablet-md": "alert-dialog" },
      "alert-dialog",
      customConfig,
    )
    expect(customCompiled.table.base).toEqual({
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
    })
    expect(customCompiled.table["phone-lg"]).toEqual({
      surface: "sheet",
      edge: "top",
    })
    expect(customCompiled.table["tablet-md"]).toEqual({
      surface: "alert-dialog",
    })
  })
})

describe("custom Breakpoint configs, freezing, and WeakMap cache", () => {
  it("supports custom ascending Breakpoints and custom defaultEdge without module augmentation", () => {
    const customBreakpoints = {
      xs: "30rem",
      sm: "40rem",
      md: "48rem",
      "3xl": "112rem",
    } as const

    const customConfig = {
      breakpoints: customBreakpoints,
      defaultResponsive: "md",
      defaultEdge: {
        drawer: "top",
        sheet: "left",
      },
      ssrBreakpoint: "md",
      ssrInputCapability: "fine",
    } as const satisfies ResponsiveConfig<typeof customBreakpoints>

    const compiled = compileResponsiveTable<
      "dialog" | "drawer" | "sheet",
      typeof customBreakpoints
    >(
      {
        xs: "sheet",
        "3xl": "dialog",
      },
      "dialog",
      customConfig,
    )

    expect(compiled.transitions).toEqual(["xs", "3xl"])
    expect(compiled.table.base).toEqual({
      surface: "drawer",
      edge: "top",
      swipeDirection: "up",
    })
    expect(compiled.table.xs).toEqual({
      surface: "sheet",
      edge: "left",
    })
    expect(compiled.table.sm).toBe(compiled.table.xs)
    expect(compiled.table.md).toBe(compiled.table.xs)
    expect(compiled.table["3xl"]).toEqual({ surface: "dialog" })
  })

  it("returns referentially identical frozen tables for repeated inline object literals regardless of key order or bare vs matching default edge", () => {
    const first = compileResponsiveTable<"dialog" | "drawer" | "sheet">(
      { base: "drawer", sm: "sheet-left", lg: "dialog" },
      "dialog",
    )
    const second = compileResponsiveTable<"dialog" | "drawer" | "sheet">(
      { lg: "dialog", base: "drawer", sm: "sheet-left" },
      "dialog",
    )
    const matchingDefaultEdge = compileResponsiveTable<
      "dialog" | "drawer" | "sheet"
    >({ base: "drawer-bottom", sm: "sheet-left", lg: "dialog" }, "dialog")

    expect(first).toBe(second)
    expect(first).toBe(matchingDefaultEdge)
    expect(Object.isFrozen(first)).toBe(true)
    expect(Object.isFrozen(first.table)).toBe(true)
    expect(Object.isFrozen(first.transitions)).toBe(true)
    expect(Object.isFrozen(first.table.base)).toBe(true)
    expect(Object.isFrozen(first.table.sm)).toBe(true)
    expect(Object.isFrozen(first.table.lg)).toBe(true)
  })

  it("isolates WeakMap cache entries across distinct ResponsiveConfig objects", () => {
    const configA: ResponsiveConfig = {
      ...responsiveConfig,
      defaultEdge: { drawer: "bottom", sheet: "right" },
    }
    const configB: ResponsiveConfig = {
      ...responsiveConfig,
      defaultEdge: { drawer: "top", sheet: "left" },
    }

    const compiledA = compileResponsiveTable<"dialog" | "drawer" | "sheet">(
      "md",
      "dialog",
      configA,
    )
    const compiledB = compileResponsiveTable<"dialog" | "drawer" | "sheet">(
      "md",
      "dialog",
      configB,
    )

    expect(compiledA).not.toBe(compiledB)
    expect(compiledA.table.base).toEqual({
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
    })
    expect(compiledB.table.base).toEqual({
      surface: "drawer",
      edge: "top",
      swipeDirection: "up",
    })
  })

  it("handles more than 512 distinct inputs cleanly under bounded cache eviction", () => {
    const isolatedConfig: ResponsiveConfig = {
      ...responsiveConfig,
    }

    let lastCompiled
    for (let i = 0; i < 550; i += 1) {
      const surfaceName = `custom-${i}`
      lastCompiled = compileResponsiveTable(
        { md: surfaceName },
        surfaceName,
        isolatedConfig,
      )
    }

    expect(lastCompiled?.table.md).toEqual({ surface: "custom-549" })
    expect(Object.isFrozen(lastCompiled)).toBe(true)
  })
})

describe("discriminated TypeScript contract", () => {
  it("exports canonical surface spec types from config and engine, normalizes ResolvedSurfaceVariant, and rejects invalid specs at compile time", () => {
    const adaptedSurface: AdaptedSurface = "drawer"
    const engineAdaptedSurface: EngineAdaptedSurface = adaptedSurface
    const adaptedWithEdge: AdaptedSurfaceWithEdge = "sheet-left"
    const engineAdaptedWithEdge: EngineAdaptedSurfaceWithEdge = adaptedWithEdge
    const adaptedSpec: AdaptedSurfaceSpec = "drawer-top"
    const engineAdaptedSpec: EngineAdaptedSurfaceSpec = adaptedSpec
    const defaultSpec: DefaultResponsiveSurfaceSpec = "native"
    const engineDefaultSpec: EngineDefaultResponsiveSurfaceSpec = defaultSpec
    const defaultInput: DefaultResponsiveInput = {
      base: "drawer-bottom",
      sm: undefined,
      lg: "native",
    }
    const engineDefaultInput: EngineDefaultResponsiveInput = defaultInput
    const hoverCardSpec: ResponsiveSurfaceSpec<
      "hover-card" | "popover" | "drawer" | "sheet"
    > = "sheet-left"

    const maybeSheet: AdaptedSurfaceSpec | undefined = undefined
    const validDialog: ResponsiveOverlayInput<"dialog"> = {
      base: "drawer-bottom",
      sm: maybeSheet,
      md: "dialog",
    }
    const validPopover: ResponsiveOverlayInput<"popover"> = {
      base: "drawer",
      md: "popover",
    }
    const validDropdown: ResponsiveOverlayInput<"dropdown"> = {
      base: "drawer",
      md: "dropdown",
    }
    const validModalScalar: ResponsiveModalProp<"dialog" | "drawer" | "sheet"> =
      "trap-focus"
    const validModalMap: ResponsiveModalProp<"dialog" | "drawer" | "sheet"> = {
      dialog: true,
      drawer: false,
      sheet: "trap-focus",
    }
    const modalMode: OverlayModalMode = false

    const invalidDialogEdge: ResponsiveOverlayInput<"dialog"> = {
      // @ts-expect-error non-edge Native Surface "dialog" cannot carry an edge
      md: "dialog-left",
    }
    const invalidPopoverEdge: ResponsiveOverlayInput<"popover"> = {
      // @ts-expect-error non-edge Native Surface "popover" cannot carry an edge
      md: "popover-bottom",
    }
    const invalidDropdownEdge: ResponsiveOverlayInput<"dropdown"> = {
      // @ts-expect-error non-edge Native Surface "dropdown" cannot carry an edge
      md: "dropdown-right",
    }
    const invalidLegacyObject: ResponsiveOverlayInput<"dialog"> = {
      // @ts-expect-error legacy { surface, edge } object syntax is removed in place
      base: { surface: "drawer", edge: "bottom" },
    }
    const invalidSwipeWord: ResponsiveOverlayInput<"dialog"> = {
      // @ts-expect-error swipe direction "down" is not a valid Edge Direction
      base: "drawer-down",
    }

    // Inline call without explicit generic arguments normalizes hyphenated adapted literals
    // back to canonical "drawer" | "sheet" surface names in ResolvedSurfaceVariant.
    const inlineResolved: ResolvedSurfaceVariant<
      "dialog" | "drawer" | "sheet"
    > = compileResponsiveTable(
      { base: "drawer-bottom", sm: "sheet-left", lg: "dialog" },
      "dialog",
    ).table.sm

    const sampleResolved: ResolvedSurfaceVariant<
      "dialog" | "drawer" | "sheet"
    > = compileResponsiveTable(validDialog, "dialog").table.base

    expect(sampleResolved.surface).toBe("drawer")
    expect(inlineResolved).toEqual({ surface: "sheet", edge: "left" })
    expect([
      engineAdaptedSurface,
      engineAdaptedWithEdge,
      engineAdaptedSpec,
      engineDefaultSpec,
      engineDefaultInput,
      hoverCardSpec,
      validPopover,
      validDropdown,
      validModalScalar,
      validModalMap.drawer,
      modalMode,
      invalidDialogEdge,
      invalidPopoverEdge,
      invalidDropdownEdge,
      invalidLegacyObject,
      invalidSwipeWord,
    ]).toBeDefined()
  })

  it("includes 'sheet' in compileResponsiveTable return type when input can be undefined", () => {
    const customConfig: ResponsiveConfig = {
      ...responsiveConfig,
      defaultResponsive: { base: "drawer", sm: "sheet", md: "native" },
    }
    const maybeInput: ResponsiveInput<"dialog"> | undefined = undefined
    const compiled = compileResponsiveTable(maybeInput, "dialog", customConfig)
    const variant: ResolvedSurfaceVariant<"dialog" | "drawer" | "sheet"> =
      compiled.table.sm

    expect(variant).toEqual({ surface: "sheet", edge: "right" })
  })
})

describe("resolveBreakpointValue and buildTransitionQueries caching", () => {
  it("caches :root --breakpoint-* CSS reads and invalidates when :root inline style changes", () => {
    const cssVars: Record<string, string> = { "--breakpoint-md": "500px" }
    const rootStyleObj = { cssText: "--breakpoint-md: 500px;" }
    const fakeRoot = { style: rootStyleObj } as unknown as HTMLElement

    const getPropertyValue = vi.fn((prop: string) => cssVars[prop] ?? "")
    const getComputedStyle = vi.fn(
      () => ({ getPropertyValue }) as unknown as CSSStyleDeclaration,
    )

    vi.stubGlobal("window", { getComputedStyle })
    vi.stubGlobal("document", {
      documentElement: fakeRoot,
      styleSheets: { length: 1 },
    })

    const first = buildTransitionQueries(["md", "lg"], responsiveBreakpoints)
    expect(first).toEqual([
      { tier: "md", query: "(min-width: 500px)" },
      { tier: "lg", query: "(min-width: 64rem)" },
    ])
    expect(getComputedStyle).toHaveBeenCalledTimes(1)
    expect(getPropertyValue).toHaveBeenCalledTimes(2)

    // Repeated call reuses cached :root values with zero additional getComputedStyle / getPropertyValue calls.
    const second = buildTransitionQueries(["md", "lg"], responsiveBreakpoints)
    expect(second).toBe(first)
    expect(Object.isFrozen(first)).toBe(true)
    expect(getComputedStyle).toHaveBeenCalledTimes(1)
    expect(getPropertyValue).toHaveBeenCalledTimes(2)
    expect(buildTransitionQueries(["md"], responsiveBreakpoints)).toEqual([
      { tier: "md", query: "(min-width: 500px)" },
    ])
    expect(getPropertyValue).toHaveBeenCalledTimes(2)

    cssVars["--breakpoint-md"] = "600px"
    rootStyleObj.cssText = "--breakpoint-md: 600px;"
    expect(buildTransitionQueries(["md"], responsiveBreakpoints)).toEqual([
      { tier: "md", query: "(min-width: 600px)" },
    ])
    expect(getComputedStyle).toHaveBeenCalledTimes(2)
  })

  it("ignores unrelated scroll-lock inline styles on :root while invalidating on --breakpoint-*, className, and stylesheet count changes", () => {
    const cssVars: Record<string, string> = { "--breakpoint-md": "500px" }
    const inlineProps = new Map<string, string>([["--breakpoint-md", "500px"]])

    const buildStyleMock = (): CSSStyleDeclaration => {
      const entries = [...inlineProps.keys()]
      const styleObj: Record<number | string, unknown> = {
        get length() {
          return entries.length
        },
        getPropertyValue: (prop: string) => inlineProps.get(prop) ?? "",
      }
      entries.forEach((key, index) => {
        styleObj[index] = key
      })
      return styleObj as unknown as CSSStyleDeclaration
    }

    const fakeRoot = {
      className: "",
      style: buildStyleMock(),
    } as unknown as HTMLElement

    const styleSheets = { length: 1 }
    const getPropertyValue = vi.fn((prop: string) => cssVars[prop] ?? "")
    const getComputedStyle = vi.fn(
      () => ({ getPropertyValue }) as unknown as CSSStyleDeclaration,
    )

    vi.stubGlobal("window", { getComputedStyle })
    vi.stubGlobal("document", {
      documentElement: fakeRoot,
      styleSheets,
    })

    expect(buildTransitionQueries(["md"], responsiveBreakpoints)).toEqual([
      { tier: "md", query: "(min-width: 500px)" },
    ])
    expect(getComputedStyle).toHaveBeenCalledTimes(1)

    // Scroll-lock mutations (overflow, padding-right) must NOT bust the cache.
    inlineProps.set("overflow", "hidden")
    inlineProps.set("padding-right", "15px")
    ;(fakeRoot as { style: CSSStyleDeclaration }).style = buildStyleMock()

    expect(buildTransitionQueries(["md"], responsiveBreakpoints)).toEqual([
      { tier: "md", query: "(min-width: 500px)" },
    ])
    expect(getComputedStyle).toHaveBeenCalledTimes(1)

    cssVars["--breakpoint-md"] = "560px"
    ;(fakeRoot as { className: string }).className = "theme-compact"
    expect(buildTransitionQueries(["md"], responsiveBreakpoints)).toEqual([
      { tier: "md", query: "(min-width: 560px)" },
    ])
    expect(getComputedStyle).toHaveBeenCalledTimes(2)

    cssVars["--breakpoint-md"] = "620px"
    styleSheets.length = 2
    expect(buildTransitionQueries(["md"], responsiveBreakpoints)).toEqual([
      { tier: "md", query: "(min-width: 620px)" },
    ])
    expect(getComputedStyle).toHaveBeenCalledTimes(3)

    cssVars["--breakpoint-md"] = "700px"
    inlineProps.set("--breakpoint-md", "700px")
    ;(fakeRoot as { style: CSSStyleDeclaration }).style = buildStyleMock()
    expect(buildTransitionQueries(["md"], responsiveBreakpoints)).toEqual([
      { tier: "md", query: "(min-width: 700px)" },
    ])
    expect(getComputedStyle).toHaveBeenCalledTimes(4)
  })

  it("ignores unrelated scroll-lock declarations in cssText-only mocks", () => {
    const cssVars: Record<string, string> = { "--breakpoint-md": "520px" }
    const rootStyleObj = { cssText: "--breakpoint-md: 520px;" }
    const fakeRoot = { style: rootStyleObj } as unknown as HTMLElement

    const getPropertyValue = vi.fn((prop: string) => cssVars[prop] ?? "")
    const getComputedStyle = vi.fn(
      () => ({ getPropertyValue }) as unknown as CSSStyleDeclaration,
    )

    vi.stubGlobal("window", { getComputedStyle })
    vi.stubGlobal("document", {
      documentElement: fakeRoot,
      styleSheets: { length: 1 },
    })

    expect(buildTransitionQueries(["md"], responsiveBreakpoints)).toEqual([
      { tier: "md", query: "(min-width: 520px)" },
    ])
    expect(getComputedStyle).toHaveBeenCalledTimes(1)

    // Scroll-lock declarations appended to cssText must NOT invalidate cache.
    rootStyleObj.cssText =
      "--breakpoint-md: 520px; overflow: hidden; padding-right: 16px;"
    expect(buildTransitionQueries(["md"], responsiveBreakpoints)).toEqual([
      { tier: "md", query: "(min-width: 520px)" },
    ])
    expect(getComputedStyle).toHaveBeenCalledTimes(1)
  })

  it("lets explicitly overridden Breakpoints beat :root tokens per key while keeping non-overridden tiers on :root > static defaults and isolating query caches by provenance", () => {
    const cssVars: Record<string, string> = {
      "--breakpoint-sm": "36rem",
      "--breakpoint-md": "51rem",
    }
    const rootStyleObj = {
      cssText: "--breakpoint-sm: 36rem; --breakpoint-md: 51rem;",
    }
    const fakeRoot = { style: rootStyleObj } as unknown as HTMLElement

    const getPropertyValue = vi.fn((prop: string) => cssVars[prop] ?? "")
    const getComputedStyle = vi.fn(
      () => ({ getPropertyValue }) as unknown as CSSStyleDeclaration,
    )

    vi.stubGlobal("window", { getComputedStyle })
    vi.stubGlobal("document", {
      documentElement: fakeRoot,
      styleSheets: { length: 1 },
    })

    // All requested transitions overridden -> bypasses :root completely (even when matching static default 48rem)
    const mdOverriddenSet = new Set(["md"])
    const overriddenToDefault = buildTransitionQueries(
      ["md"],
      responsiveBreakpoints,
      mdOverriddenSet,
    )
    expect(overriddenToDefault).toEqual([
      { tier: "md", query: "(min-width: 48rem)" },
    ])
    expect(Object.isFrozen(overriddenToDefault)).toBe(true)
    expect(getComputedStyle).toHaveBeenCalledTimes(0)
    expect(getPropertyValue).toHaveBeenCalledTimes(0)

    // Same breakpoints object without override provenance reads :root --breakpoint-md (cache isolated!)
    const fromRoot = buildTransitionQueries(["md"], responsiveBreakpoints)
    expect(fromRoot).toEqual([{ tier: "md", query: "(min-width: 51rem)" }])
    expect(fromRoot).not.toBe(overriddenToDefault)
    expect(getComputedStyle).toHaveBeenCalledTimes(1)
    expect(getPropertyValue).toHaveBeenCalledTimes(1)

    // Equivalent provenance Set reuses the exact cached frozen array
    expect(
      buildTransitionQueries(["md"], responsiveBreakpoints, new Set(["md"])),
    ).toBe(overriddenToDefault)
    expect(
      buildTransitionQueries(["md"], responsiveBreakpoints, new Set()),
    ).toBe(fromRoot)

    // Mixed transitions: sm (not overridden) reads :root 36rem, md (overridden) uses 55rem, lg (not overridden, unemitted) uses static 64rem
    const customMdBreakpoints = Object.freeze({
      ...responsiveBreakpoints,
      md: "55rem",
    })
    const mixed = buildTransitionQueries(
      ["sm", "md", "lg"],
      customMdBreakpoints,
      mdOverriddenSet,
    )
    expect(mixed).toEqual([
      { tier: "sm", query: "(min-width: 36rem)" },
      { tier: "md", query: "(min-width: 55rem)" },
      { tier: "lg", query: "(min-width: 64rem)" },
    ])
    // getPropertyValue consulted only for sm and lg (md bypassed :root)
    expect(getPropertyValue).toHaveBeenCalledWith("--breakpoint-sm")
    expect(getPropertyValue).toHaveBeenCalledWith("--breakpoint-lg")
    expect(getPropertyValue).toHaveBeenCalledTimes(3)

    // Updating :root --breakpoint-sm updates non-overridden sm while preserving overridden md
    cssVars["--breakpoint-sm"] = "38rem"
    cssVars["--breakpoint-md"] = "60rem"
    rootStyleObj.cssText = "--breakpoint-sm: 38rem; --breakpoint-md: 60rem;"
    expect(
      buildTransitionQueries(
        ["sm", "md", "lg"],
        customMdBreakpoints,
        mdOverriddenSet,
      ),
    ).toEqual([
      { tier: "sm", query: "(min-width: 38rem)" },
      { tier: "md", query: "(min-width: 55rem)" },
      { tier: "lg", query: "(min-width: 64rem)" },
    ])
    // All-overridden cache entry stays warm and unaffected by :root mutations
    expect(
      buildTransitionQueries(["md"], responsiveBreakpoints, mdOverriddenSet),
    ).toBe(overriddenToDefault)
  })
})

describe("dev-only unknown Breakpoint diagnostics", () => {
  it("emits a deduplicated dev-only console.warn when responsive shorthand or map keys reference unknown Breakpoints", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    compileResponsiveTable(
      "tablet" as unknown as ResponsiveInput<"dialog">,
      "dialog",
    )
    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain("tablet")

    compileResponsiveTable(
      "tablet" as unknown as ResponsiveInput<"dialog">,
      "dialog",
    )
    expect(warnSpy).toHaveBeenCalledTimes(1)

    compileResponsiveTable(
      {
        base: "drawer",
        phablet: "sheet",
        md: "dialog",
      } as unknown as ResponsiveOverlayInput<"dialog">,
      "dialog",
    )
    expect(warnSpy).toHaveBeenCalledTimes(2)
    expect(String(warnSpy.mock.calls[1]?.[0])).toContain("phablet")

    compileResponsiveTable(
      {
        base: "drawer",
        phablet: "sheet",
      } as unknown as ResponsiveOverlayInput<"dialog">,
      "dialog",
    )
    expect(warnSpy).toHaveBeenCalledTimes(2)
  })

  it("emits deduplicated warnings when defaultResponsive or ssrBreakpoint references a tier absent from custom breakpoints (including inherited 'md')", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    const customBreakpoints = { xs: "30rem", xl: "80rem" } as const
    const inheritedMdConfig = {
      ...responsiveConfig,
      breakpoints: customBreakpoints,
    } as unknown as ResponsiveConfig<typeof customBreakpoints>

    compileResponsiveTable(undefined, "dialog", inheritedMdConfig)
    expect(warnSpy).toHaveBeenCalledTimes(2)
    const messages = warnSpy.mock.calls.map((call) => String(call[0]))
    expect(
      messages.some((m) => m.includes("defaultResponsive") && m.includes("md")),
    ).toBe(true)
    expect(
      messages.some((m) => m.includes("ssrBreakpoint") && m.includes("md")),
    ).toBe(true)

    compileResponsiveTable(undefined, "dialog", inheritedMdConfig)
    expect(warnSpy).toHaveBeenCalledTimes(2)

    const mapConfig = {
      ...responsiveConfig,
      breakpoints: customBreakpoints,
      defaultResponsive: { base: "drawer", missingTier: "native" },
      ssrBreakpoint: "xs",
    } as unknown as ResponsiveConfig<typeof customBreakpoints>

    compileResponsiveTable(undefined, "dialog", mapConfig)
    expect(warnSpy).toHaveBeenCalledTimes(3)
    expect(String(warnSpy.mock.calls[2]?.[0])).toContain("missingTier")
  })

  it("emits zero warnings when all tiers exist or use 'base', and suppresses all warnings in production", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    const validCustomBreakpoints = { xs: "30rem", wide: "90rem" } as const
    const validCustomConfig: ResponsiveConfig<typeof validCustomBreakpoints> = {
      breakpoints: validCustomBreakpoints,
      defaultResponsive: { base: "drawer", xs: "sheet", wide: "native" },
      defaultEdge: { drawer: "bottom", sheet: "right" },
      ssrBreakpoint: "base",
      ssrInputCapability: "fine",
    }

    compileResponsiveTable(undefined, "dialog", validCustomConfig)
    compileResponsiveTable("base", "dialog", validCustomConfig)
    compileResponsiveTable("xs", "dialog", validCustomConfig)
    compileResponsiveTable(
      { base: "drawer", wide: "dialog" },
      "dialog",
      validCustomConfig,
    )
    compileResponsiveTable("md", "dialog")
    expect(warnSpy).not.toHaveBeenCalled()

    vi.stubEnv("NODE_ENV", "production")
    compileResponsiveTable(
      "unknown-prod-tier" as unknown as ResponsiveInput<"dialog">,
      "dialog",
    )
    expect(warnSpy).not.toHaveBeenCalled()
  })

  it("emits deduplicated dev warnings when custom breakpoints are not strictly ascending", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    const descendingConfig: ResponsiveConfig<{
      readonly md: string
      readonly sm: string
    }> = {
      breakpoints: { md: "48rem", sm: "40rem" },
      defaultResponsive: "md",
      defaultEdge: { drawer: "bottom", sheet: "right" },
      ssrBreakpoint: "md",
      ssrInputCapability: "fine",
    }

    compileResponsiveTable("md", "dialog", descendingConfig)
    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain("ascending")
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain("md")
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain("sm")

    compileResponsiveTable("sm", "dialog", descendingConfig)
    expect(warnSpy).toHaveBeenCalledTimes(1)

    // Equal mixed units (640px === 40rem) also trigger a warning
    const equalMixedConfig: ResponsiveConfig<{
      readonly a: string
      readonly b: string
    }> = {
      breakpoints: { a: "640px", b: "40rem" },
      defaultResponsive: "a",
      defaultEdge: { drawer: "bottom", sheet: "right" },
      ssrBreakpoint: "a",
      ssrInputCapability: "fine",
    }
    compileResponsiveTable("a", "dialog", equalMixedConfig)
    expect(warnSpy).toHaveBeenCalledTimes(2)

    // Non-comparable calc() value between ascending px/rem tiers does not cause false positives
    const withNonComparableConfig: ResponsiveConfig<{
      readonly sm: string
      readonly custom: string
      readonly lg: string
    }> = {
      breakpoints: { sm: "40rem", custom: "calc(50vw + 2rem)", lg: "1024px" },
      defaultResponsive: "lg",
      defaultEdge: { drawer: "bottom", sheet: "right" },
      ssrBreakpoint: "lg",
      ssrInputCapability: "fine",
    }
    compileResponsiveTable("lg", "dialog", withNonComparableConfig)
    expect(warnSpy).toHaveBeenCalledTimes(2)

    vi.stubEnv("NODE_ENV", "production")
    compileResponsiveTable("a", "dialog", {
      breakpoints: { a: "900px", b: "300px" },
      defaultResponsive: "a",
      defaultEdge: { drawer: "bottom", sheet: "right" },
      ssrBreakpoint: "a",
      ssrInputCapability: "fine",
    })
    expect(warnSpy).toHaveBeenCalledTimes(2)
  })

  it("emits deduplicated dev warnings for unknown Surface strings, malformed Edge Direction literals, prototype keys, and legacy non-string values while falling back cleanly", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    // Unknown surface string is rejected (omitted so tier cascades from base)
    const unknownCompiled = compileResponsiveTable(
      {
        base: "drawer",
        md: "modal" as unknown as "dialog",
      },
      "dialog",
    )
    expect(unknownCompiled.table.md).toEqual({
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
    })
    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain("[shadcn-extended]")
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain("modal")
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain("dialog")

    compileResponsiveTable(
      {
        base: "drawer",
        md: "modal" as unknown as "dialog",
      },
      "dialog",
    )
    expect(warnSpy).toHaveBeenCalledTimes(1)

    // Explicit "native" in a component responsive map warns and is rejected
    const explicitNativeCompiled = compileResponsiveTable(
      {
        base: "sheet-left",
        lg: "native" as unknown as "dialog",
      },
      "dialog",
    )
    expect(explicitNativeCompiled.table.lg).toEqual({
      surface: "sheet",
      edge: "left",
    })
    expect(warnSpy).toHaveBeenCalledTimes(2)
    expect(String(warnSpy.mock.calls[1]?.[0])).toContain("native")

    const malformedEdges = [
      "drawer-",
      "sheet-foo",
      "drawer-down",
      "sheet-LEFT",
      "drawer-bottom-extra",
    ] as const
    for (const badEdge of malformedEdges) {
      const callsBefore = warnSpy.mock.calls.length
      const res = compileResponsiveTable(
        {
          base: "sheet-left",
          md: badEdge as unknown as "sheet",
        },
        "dialog",
      )
      expect(res.table.md).toEqual({ surface: "sheet", edge: "left" })
      expect(warnSpy).toHaveBeenCalledTimes(callsBefore + 1)
      const msg = String(warnSpy.mock.calls[callsBefore]?.[0])
      expect(msg).toContain("[shadcn-extended]")
      expect(msg).toContain(badEdge)
      expect(msg).toContain("Edge Direction")
      expect(msg).toContain('"bottom"')
      expect(msg).toContain('"top"')
      expect(msg).toContain('"left"')
      expect(msg).toContain('"right"')

      compileResponsiveTable(
        { base: "sheet-left", md: badEdge as unknown as "sheet" },
        "dialog",
      )
      expect(warnSpy).toHaveBeenCalledTimes(callsBefore + 1)
    }

    // Prototype keys are rejected safely without leaking Object.prototype members
    for (const protoKey of [
      "toString",
      "constructor",
      "__proto__",
      "valueOf",
      "hasOwnProperty",
    ]) {
      const callsBefore = warnSpy.mock.calls.length
      const protoCompiled = compileResponsiveTable(
        { base: protoKey as unknown as "dialog" },
        "dialog",
      )
      expect(protoCompiled.table.base).toEqual({
        surface: "drawer",
        edge: "bottom",
        swipeDirection: "down",
      })
      expect(warnSpy).toHaveBeenCalledTimes(callsBefore + 1)
    }

    // Legacy object-form entry warns as non-string and falls back cleanly
    const callsBeforeLegacy = warnSpy.mock.calls.length
    const legacyCompiled = compileResponsiveTable(
      {
        sm: { surface: "slideover" } as unknown as "sheet",
      },
      "popover",
    )
    expect(legacyCompiled.table.sm).toEqual({
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
    })
    expect(warnSpy).toHaveBeenCalledTimes(callsBeforeLegacy + 1)
    expect(String(warnSpy.mock.calls[callsBeforeLegacy]?.[0])).toContain(
      "slideover",
    )

    const callsBeforeProd = warnSpy.mock.calls.length
    vi.stubEnv("NODE_ENV", "production")
    compileResponsiveTable(
      {
        md: "prod-invalid-surface" as unknown as "dialog",
        lg: "sheet-prod-bad" as unknown as "sheet",
      },
      "dialog",
    )
    expect(warnSpy).toHaveBeenCalledTimes(callsBeforeProd)
  })

  it("emits a single deduplicated dev warning for invalid defaultResponsive entries across warnUnknownResponsiveConfig and compileResponsiveTable", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    const badSurfaceConfig: ResponsiveConfig = {
      ...responsiveConfig,
      defaultResponsive: {
        base: "modal-default-dedup" as unknown as "drawer",
        sm: "sheet-bad-default" as unknown as "sheet",
        md: {
          surface: "sheet",
          edge: "left",
        } as unknown as "sheet",
      },
    }

    warnUnknownResponsiveConfig(badSurfaceConfig)
    expect(warnSpy).toHaveBeenCalledTimes(3)
    expect(
      warnSpy.mock.calls.every((c) =>
        String(c[0]).includes("[shadcn-extended]"),
      ),
    ).toBe(true)

    // Subsequent compilations across different components must emit zero duplicate warnings
    compileResponsiveTable(undefined, "dialog", badSurfaceConfig)
    compileResponsiveTable(undefined, "popover", badSurfaceConfig)
    compileResponsiveTable(undefined, "dropdown", badSurfaceConfig)
    expect(warnSpy).toHaveBeenCalledTimes(3)
  })

  it("rejects component-specific Native Surface literals in defaultResponsive consistently across components with one deduplicated warning while keeping bare drawer/sheet valid", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const fallbackDrawer = {
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
    }

    const componentSpecificDefaultConfig: ResponsiveConfig = {
      ...responsiveConfig,
      defaultResponsive: {
        md: "dialog" as unknown as "native",
      },
    }

    const dialogCompiled = compileResponsiveTable(
      undefined,
      "dialog",
      componentSpecificDefaultConfig,
    )
    const popoverCompiled = compileResponsiveTable(
      undefined,
      "popover",
      componentSpecificDefaultConfig,
    )

    expect(dialogCompiled.table.md).toEqual(fallbackDrawer)
    expect(popoverCompiled.table.md).toEqual(fallbackDrawer)
    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain("defaultResponsive")
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain('"dialog"')

    // Bare "drawer" and "sheet" remain valid in defaultResponsive even when nativeSurface is "sheet"
    const adaptedDefaultConfig: ResponsiveConfig = {
      ...responsiveConfig,
      defaultResponsive: { base: "drawer", sm: "sheet", md: "native" },
    }
    const sheetCompiled = compileResponsiveTable(
      undefined,
      "sheet",
      adaptedDefaultConfig,
    )
    expect(sheetCompiled.table.base).toEqual(fallbackDrawer)
    expect(sheetCompiled.table.sm).toEqual({ surface: "sheet", edge: "right" })
    expect(sheetCompiled.table.md).toEqual({ surface: "sheet", edge: "right" })
    expect(warnSpy).toHaveBeenCalledTimes(1)
  })
})

describe("areResponsiveInputsEqual, cloneAndFreezeResponsiveInput, and getResolvedSurfaceEdge", () => {
  it("compares flat string inputs strictly, ignores undefined and non-string entries, and guards null/non-object inputs", () => {
    expect(
      areResponsiveInputsEqual({ base: "drawer" }, { base: "drawer" }),
    ).toBe(true)
    expect(
      areResponsiveInputsEqual(
        { base: "drawer-left" },
        { base: "drawer-left" },
      ),
    ).toBe(true)
    expect(
      areResponsiveInputsEqual({ base: "drawer" }, { base: "drawer-left" }),
    ).toBe(false)
    expect(
      areResponsiveInputsEqual({ base: "drawer" }, { base: "drawer-bottom" }),
    ).toBe(false)
    expect(
      areResponsiveInputsEqual({ base: "sheet-left" }, { base: "sheet-right" }),
    ).toBe(false)

    expect(
      areResponsiveInputsEqual(
        { base: "drawer", md: "dialog" },
        { base: "drawer", sm: undefined, md: "dialog" },
      ),
    ).toBe(true)
    expect(
      areResponsiveInputsEqual(
        { base: "drawer-bottom", md: "dialog" },
        { base: "drawer", md: "dialog" },
      ),
    ).toBe(false)
    expect(areResponsiveInputsEqual("md", "md")).toBe(true)
    expect(areResponsiveInputsEqual("md", "lg")).toBe(false)
    expect(areResponsiveInputsEqual("md", { md: "dialog" })).toBe(false)
    expect(areResponsiveInputsEqual(undefined, undefined)).toBe(true)
    expect(areResponsiveInputsEqual(undefined, "md")).toBe(false)
    expect(
      areResponsiveInputsEqual(
        { base: "drawer", md: "dialog" },
        { base: "drawer", sm: "sheet", md: "dialog" },
      ),
    ).toBe(false)

    // Runtime null and non-object inputs must never throw TypeError
    const nullInput = null as unknown as ResponsiveInput<"dialog">
    const numInput = 42 as unknown as ResponsiveInput<"dialog">
    expect(areResponsiveInputsEqual({ base: "drawer" }, nullInput)).toBe(false)
    expect(areResponsiveInputsEqual(nullInput, { base: "drawer" })).toBe(false)
    expect(areResponsiveInputsEqual(nullInput, nullInput)).toBe(true)
    expect(areResponsiveInputsEqual({ base: "drawer" }, numInput)).toBe(false)
    expect(areResponsiveInputsEqual(undefined, nullInput)).toBe(false)
  })

  it("resolves all 8 adapted surface literals as frozen singletons and extracts edges safely", () => {
    const edgeSwipeMap: Readonly<
      Record<EdgeDirection, "down" | "up" | "left" | "right">
    > = {
      bottom: "down",
      top: "up",
      left: "left",
      right: "right",
    }
    const edges: readonly EdgeDirection[] = ["bottom", "top", "left", "right"]
    const seen = new Set<object>()

    for (const edge of edges) {
      const drawer = compileResponsiveTable(
        { base: `drawer-${edge}` },
        "dialog",
      ).table.base
      expect(drawer).toEqual({
        surface: "drawer",
        edge,
        swipeDirection: edgeSwipeMap[edge],
      })
      expect(Object.isFrozen(drawer)).toBe(true)
      expect(getResolvedSurfaceEdge(drawer)).toBe(edge)
      seen.add(drawer)

      const sheet = compileResponsiveTable({ base: `sheet-${edge}` }, "dialog")
        .table.base
      expect(sheet).toEqual({ surface: "sheet", edge })
      expect(Object.isFrozen(sheet)).toBe(true)
      expect(getResolvedSurfaceEdge(sheet)).toBe(edge)
      seen.add(sheet)
    }

    expect(seen.size).toBe(8)
    expect(getResolvedSurfaceEdge({ surface: "dialog" })).toBeUndefined()
    expect(getResolvedSurfaceEdge(null)).toBeUndefined()
    expect(getResolvedSurfaceEdge(undefined)).toBeUndefined()
  })

  it("clones and freezes responsive input maps as readonly, preserves string entries verbatim, guards null/non-objects, and emits deduplicated non-string warnings", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    expect(cloneAndFreezeResponsiveInput(undefined)).toBeUndefined()
    expect(cloneAndFreezeResponsiveInput("md")).toBe("md")
    expect(
      cloneAndFreezeResponsiveInput(
        null as unknown as ResponsiveInput<"dialog">,
      ),
    ).toBeNull()
    expect(
      cloneAndFreezeResponsiveInput(42 as unknown as ResponsiveInput<"dialog">),
    ).toBe(42)

    const mutableInput: {
      base: "drawer"
      sm: AdaptedSurfaceSpec
      lg: undefined
      xl: "dialog"
    } = {
      base: "drawer",
      sm: "sheet-left",
      lg: undefined,
      xl: "dialog",
    }

    const frozen = cloneAndFreezeResponsiveInput(mutableInput)
    expect(frozen).toEqual({
      base: "drawer",
      sm: "sheet-left",
      xl: "dialog",
    })
    expect(Object.isFrozen(frozen)).toBe(true)
    expect("lg" in frozen).toBe(false)

    expect(() => {
      // @ts-expect-error frozen snapshot properties are readonly
      frozen.sm = "sheet-top"
    }).toThrow(TypeError)

    mutableInput.sm = "sheet-top"
    expect(frozen.sm).toBe("sheet-left")
    expect(warnSpy).not.toHaveBeenCalled()

    // Invalid string literals survive stabilization verbatim so validation warns downstream
    const invalidStringInput = {
      base: "drawer",
      md: "sheet-invalid-kept",
    } as unknown as ResponsiveInput<"dialog">
    const frozenInvalidStr = cloneAndFreezeResponsiveInput(invalidStringInput)
    expect(frozenInvalidStr).toEqual({
      base: "drawer",
      md: "sheet-invalid-kept",
    })
    expect(areResponsiveInputsEqual(frozenInvalidStr, invalidStringInput)).toBe(
      true,
    )
    expect(warnSpy).not.toHaveBeenCalled()

    // Non-string / legacy object entries emit deduplicated dev warnings inside the stabilizer
    const legacyInput = {
      base: "drawer",
      xl: { surface: "drawer", edge: "top" },
    } as unknown as ResponsiveInput<"dialog">
    const frozenLegacy = cloneAndFreezeResponsiveInput(legacyInput)
    expect(frozenLegacy).toEqual({ base: "drawer" })
    expect(areResponsiveInputsEqual(frozenLegacy, legacyInput)).toBe(true)
    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain("[shadcn-extended]")
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain("xl")

    cloneAndFreezeResponsiveInput(legacyInput)
    expect(warnSpy).toHaveBeenCalledTimes(1)
  })

  it("keeps areResponsiveInputsEqual idempotent with cloneAndFreezeResponsiveInput for malformed entries", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const malformedInputs = [
      { sm: null },
      { base: "drawer", md: {} },
      { base: { surface: "drawer", edge: "invalid-idempotent" } },
      { base: 4242, lg: "dialog" },
      { base: "sheet-foo", lg: "dialog" },
    ] as unknown as ReadonlyArray<ResponsiveInput<"dialog">>

    for (const input of malformedInputs) {
      const normalized = cloneAndFreezeResponsiveInput(input)
      expect(areResponsiveInputsEqual(normalized, input)).toBe(true)
      expect(areResponsiveInputsEqual(input, normalized)).toBe(true)
    }
    expect(warnSpy).toHaveBeenCalled()
  })

  it("handles prototype-named Breakpoints (__proto__ and Object.prototype keys) safely without corrupting dictionaries", () => {
    const protoInput = Object.defineProperty({ base: "drawer" }, "__proto__", {
      value: "dialog",
      enumerable: true,
      configurable: true,
      writable: true,
    }) as unknown as ResponsiveInput<"dialog", string>

    const frozen = cloneAndFreezeResponsiveInput(protoInput)
    expect(Object.hasOwn(frozen as object, "__proto__")).toBe(true)
    expect((frozen as Record<string, string>)["__proto__"]).toBe("dialog")
    expect(Object.getPrototypeOf(frozen)).toBeNull()
    expect((frozen as Record<string, unknown>)["toString"]).toBeUndefined()

    const customBreakpoints = Object.defineProperty(
      { sm: "40rem" },
      "__proto__",
      { value: "60rem", enumerable: true, configurable: true, writable: true },
    ) as Readonly<Record<string, string>>

    const compiled = compileResponsiveTable(protoInput, "dialog", {
      breakpoints: customBreakpoints,
      defaultEdge: { drawer: "bottom", sheet: "right" },
    })

    expect(Object.getPrototypeOf(compiled.table)).toBeNull()
    expect(Object.hasOwn(compiled.table, "__proto__")).toBe(true)
    expect(compiled.table["__proto__"]).toEqual({ surface: "dialog" })
    expect(
      (compiled.table as Record<string, unknown>)["toString"],
    ).toBeUndefined()
    expect(compiled.transitions).toEqual(["__proto__"])

    // Prototype keys must not leak from plain breakpoints objects into buildTransitionQueries
    const queries = buildTransitionQueries(["toString"], { sm: "40rem" })
    expect(queries).toEqual([{ tier: "toString", query: "(min-width: 0px)" }])
  })

  it("compiles and caches shared frozen tier-name tables via compileBreakpointTierTable (undefined inherits, null is explicit, below lowest is null)", () => {
    const first = compileBreakpointTierTable({ base: "cards", md: "table" })
    const second = compileBreakpointTierTable({
      base: 1,
      sm: undefined,
      md: null,
    })

    // Same present tiers share one frozen table object regardless of values
    expect(second).toBe(first)
    expect(Object.isFrozen(first)).toBe(true)
    expect(Object.isFrozen(first.table)).toBe(true)
    expect(Object.isFrozen(first.transitions)).toBe(true)
    expect(first.transitions).toEqual(["md"])
    expect(first.table).toEqual({
      base: "base",
      sm: "base",
      md: "md",
      lg: "md",
      xl: "md",
      "2xl": "md",
    })

    // Below lowest configured Breakpoint resolves to null (no Drawer fallback)
    const desktopOnly = compileBreakpointTierTable({
      md: "desktop",
      xl: "wide",
    })
    expect(desktopOnly.transitions).toEqual(["md", "xl"])
    expect(desktopOnly.table).toEqual({
      base: null,
      sm: null,
      md: "md",
      lg: "md",
      xl: "xl",
      "2xl": "xl",
    })

    const empty = compileBreakpointTierTable({})
    expect(empty.transitions).toEqual([])
    expect(empty.table).toEqual({
      base: null,
      sm: null,
      md: null,
      lg: null,
      xl: null,
      "2xl": null,
    })

    // Custom Breakpoints cache independently per breakpoints config object
    const customBreakpoints = Object.freeze({ xs: "30rem", wide: "80rem" })
    const customFirst = compileBreakpointTierTable(
      { base: "compact", wide: "full" },
      customBreakpoints,
    )
    const customSecond = compileBreakpointTierTable(
      { base: "other", xs: undefined, wide: null },
      customBreakpoints,
    )
    expect(customSecond).toBe(customFirst)
    expect(customFirst.transitions).toEqual(["wide"])
    expect(customFirst.table).toEqual({
      base: "base",
      xs: "base",
      wide: "wide",
    })

    // SSR buildTransitionQueries caches frozen results by (breakpoints, transitions)
    const ssrFirst = buildTransitionQueries(
      customFirst.transitions,
      customBreakpoints,
    )
    const ssrSecond = buildTransitionQueries(["wide"], customBreakpoints)
    expect(ssrSecond).toBe(ssrFirst)
    expect(Object.isFrozen(ssrFirst)).toBe(true)
    expect(ssrFirst).toEqual([{ tier: "wide", query: "(min-width: 80rem)" }])

    // Unknown Breakpoint keys emit a deduplicated dev warning and are ignored
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    compileBreakpointTierTable({ base: "ok", bogusTier: "ignored" })
    compileBreakpointTierTable({ base: "ok", bogusTier: "ignored" })
    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain("bogusTier")

    warnSpy.mockClear()
    vi.stubEnv("NODE_ENV", "production")
    compileBreakpointTierTable({ base: "ok", prodBogusTier: "ignored" })
    expect(warnSpy).not.toHaveBeenCalled()
  })

  it("compiles and caches an identity all-tiers table when compileBreakpointTierTable omits map", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const first = compileBreakpointTierTable()
    const second = compileBreakpointTierTable(undefined)

    expect(second).toBe(first)
    expect(Object.isFrozen(first)).toBe(true)
    expect(Object.isFrozen(first.table)).toBe(true)
    expect(Object.isFrozen(first.transitions)).toBe(true)
    expect(Object.getPrototypeOf(first.table)).toBeNull()
    expect(first.transitions).toEqual(["sm", "md", "lg", "xl", "2xl"])
    expect(first.table).toEqual({
      base: "base",
      sm: "sm",
      md: "md",
      lg: "lg",
      xl: "xl",
      "2xl": "2xl",
    })

    // Never collides with empty-map cache entry ("")
    const empty = compileBreakpointTierTable({})
    expect(empty).not.toBe(first)
    expect(empty.table.base).toBeNull()

    // Explicit false counts as a present tier (does not inherit lower tier)
    const falseStop = compileBreakpointTierTable({ base: "a", md: false })
    expect(falseStop.transitions).toEqual(["md"])
    expect(falseStop.table.base).toBe("base")
    expect(falseStop.table.sm).toBe("base")
    expect(falseStop.table.md).toBe("md")
    expect(falseStop.table.lg).toBe("md")

    // Custom Breakpoints cache independently and support empty Breakpoints
    const customBreakpoints = Object.freeze({ xs: "30rem", wide: "80rem" })
    const customFirst = compileBreakpointTierTable(undefined, customBreakpoints)
    const customSecond = compileBreakpointTierTable(
      undefined,
      customBreakpoints,
    )
    expect(customSecond).toBe(customFirst)
    expect(customFirst.transitions).toEqual(["xs", "wide"])
    expect(customFirst.table).toEqual({
      base: "base",
      xs: "xs",
      wide: "wide",
    })

    const baseOnly = compileBreakpointTierTable(undefined, Object.freeze({}))
    expect(baseOnly.transitions).toEqual([])
    expect(baseOnly.table).toEqual({ base: "base" })
    expect(warnSpy).not.toHaveBeenCalled()
  })

  it("keeps responsive-config.ts 100% pure RSC-safe with zero client-module imports", () => {
    const configSource = fs.readFileSync(
      path.resolve("registry/core/lib/runtime/responsive-config.ts"),
      "utf8",
    )
    expect(configSource).not.toMatch(/^\s*["']use client["']/m)
    expect(configSource).not.toContain("@/lib/input-capability-context")
    expect(configSource).not.toMatch(/from\s+["']react["']/)
  })
})
