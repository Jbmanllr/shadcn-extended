import fs from "node:fs"
import path from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  responsiveBreakpoints,
  responsiveConfig,
} from "@/lib/responsive-config"
import {
  areResponsiveInputsEqual,
  buildTransitionQueries,
  cloneAndFreezeResponsiveInput,
  compileResponsiveTable,
  getResolvedSurfaceEdge,
  resolveAdaptedSurfaceVariant,
  toDrawerSwipeDirection,
  type EdgeDirection,
  type OverlayModalMode,
  type ResolvedSurfaceVariant,
  type ResponsiveConfig,
  type ResponsiveInput,
  type ResponsiveModalProp,
  type ResponsiveOverlayInput,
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

describe("Edge Direction mappers", () => {
  it("maps EdgeDirection bijectively to Drawer swipeDirection", () => {
    const cases: ReadonlyArray<
      readonly [EdgeDirection, "down" | "up" | "left" | "right"]
    > = [
      ["bottom", "down"],
      ["top", "up"],
      ["left", "left"],
      ["right", "right"],
    ]

    for (const [edge, expectedSwipe] of cases) {
      expect(toDrawerSwipeDirection(edge)).toBe(expectedSwipe)
    }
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
        base: { surface: "drawer", edge: "left" },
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
        base: { surface: "drawer", edge: "left" },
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
        base: { surface: "drawer", edge: "bottom" },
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
        sm: { surface: "sheet", edge: "left" },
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

  it("handles 2-way ResponsiveSheet and same-Surface Edge Direction morphing", () => {
    const shorthand = compileResponsiveTable<"sheet" | "drawer">("md", "sheet")
    expect(shorthand.transitions).toEqual(["md"])
    expect(shorthand.table.base).toEqual({
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
    })
    expect(shorthand.table.md).toEqual({ surface: "sheet", edge: "right" })

    const morphInput: ResponsiveInput<"sheet" | "drawer"> = {
      base: { surface: "drawer", edge: "bottom" },
      md: { surface: "drawer", edge: "right" },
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

  it("returns referentially identical frozen tables for repeated inline object literals regardless of key order", () => {
    const first = compileResponsiveTable<"dialog" | "drawer" | "sheet">(
      { base: "drawer", sm: { surface: "sheet", edge: "left" }, lg: "dialog" },
      "dialog",
    )
    const second = compileResponsiveTable<"dialog" | "drawer" | "sheet">(
      { lg: "dialog", base: "drawer", sm: { surface: "sheet", edge: "left" } },
      "dialog",
    )

    expect(first).toBe(second)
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
  it("rejects attaching Edge Direction to non-edge Native Surfaces at compile time", () => {
    const validDialog: ResponsiveOverlayInput<"dialog"> = {
      base: { surface: "drawer", edge: "bottom" },
      sm: { surface: "sheet", edge: "left" },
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
      md: { surface: "dialog", edge: "left" },
    }
    const invalidPopoverEdge: ResponsiveOverlayInput<"popover"> = {
      // @ts-expect-error non-edge Native Surface "popover" cannot carry an edge
      md: { surface: "popover", edge: "bottom" },
    }
    const invalidDropdownEdge: ResponsiveOverlayInput<"dropdown"> = {
      // @ts-expect-error non-edge Native Surface "dropdown" cannot carry an edge
      md: { surface: "dropdown", edge: "right" },
    }

    const sampleResolved: ResolvedSurfaceVariant<
      "dialog" | "drawer" | "sheet"
    > = compileResponsiveTable(validDialog, "dialog").table.base

    expect(sampleResolved.surface).toBe("drawer")
    expect(validPopover).toBeDefined()
    expect(validDropdown).toBeDefined()
    expect(validModalScalar).toBe("trap-focus")
    expect(validModalMap.drawer).toBe(false)
    expect(modalMode).toBe(false)
    expect(invalidDialogEdge).toBeDefined()
    expect(invalidPopoverEdge).toBeDefined()
    expect(invalidDropdownEdge).toBeDefined()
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
    expect(second).toEqual(first)
    expect(getComputedStyle).toHaveBeenCalledTimes(1)
    expect(getPropertyValue).toHaveBeenCalledTimes(2)
    expect(buildTransitionQueries(["md"], responsiveBreakpoints)).toEqual([
      { tier: "md", query: "(min-width: 500px)" },
    ])
    expect(getPropertyValue).toHaveBeenCalledTimes(2)

    // Updating :root inline style invalidates the cache immediately.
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

    // Root className change MUST invalidate immediately.
    cssVars["--breakpoint-md"] = "560px"
    ;(fakeRoot as { className: string }).className = "theme-compact"
    expect(buildTransitionQueries(["md"], responsiveBreakpoints)).toEqual([
      { tier: "md", query: "(min-width: 560px)" },
    ])
    expect(getComputedStyle).toHaveBeenCalledTimes(2)

    // Stylesheet count change MUST invalidate immediately.
    cssVars["--breakpoint-md"] = "620px"
    styleSheets.length = 2
    expect(buildTransitionQueries(["md"], responsiveBreakpoints)).toEqual([
      { tier: "md", query: "(min-width: 620px)" },
    ])
    expect(getComputedStyle).toHaveBeenCalledTimes(3)

    // Updating a --breakpoint-* inline property MUST invalidate immediately.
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
})

describe("dev-only unknown Breakpoint diagnostics", () => {
  it("emits a deduplicated dev-only console.warn when responsive shorthand or map keys reference unknown Breakpoints", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    // Unknown shorthand tier
    compileResponsiveTable(
      "tablet" as unknown as ResponsiveInput<"dialog">,
      "dialog",
    )
    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain("tablet")

    // Calling again with the same unknown tier is deduplicated
    compileResponsiveTable(
      "tablet" as unknown as ResponsiveInput<"dialog">,
      "dialog",
    )
    expect(warnSpy).toHaveBeenCalledTimes(1)

    // Unknown map key (while "base" and known tiers do not warn)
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

    // Calling again with the same unknown map key is deduplicated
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

    // Repeated call is deduplicated
    compileResponsiveTable(undefined, "dialog", inheritedMdConfig)
    expect(warnSpy).toHaveBeenCalledTimes(2)

    // Map-form defaultResponsive with an unknown tier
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

    // Production mode suppresses warnings even for fresh unknown tiers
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

    // Deduplicated on repeat calls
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

    // Production mode suppresses non-ascending breakpoint warnings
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

  it("emits deduplicated dev warnings when compileResponsiveTable receives an unknown Surface string", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    compileResponsiveTable(
      {
        base: "drawer",
        md: "modal" as unknown as "dialog",
      },
      "dialog",
    )
    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain("modal")
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain("dialog")

    // Deduplicated on repeat call
    compileResponsiveTable(
      {
        base: "drawer",
        md: "modal" as unknown as "dialog",
      },
      "dialog",
    )
    expect(warnSpy).toHaveBeenCalledTimes(1)

    // Object-form unknown surface also warns
    compileResponsiveTable(
      {
        sm: { surface: "slideover" } as unknown as "sheet",
      },
      "popover",
    )
    expect(warnSpy).toHaveBeenCalledTimes(2)
    expect(String(warnSpy.mock.calls[1]?.[0])).toContain("slideover")

    // Production mode suppresses unknown Surface warnings
    vi.stubEnv("NODE_ENV", "production")
    compileResponsiveTable(
      { md: "prod-invalid-surface" as unknown as "dialog" },
      "dialog",
    )
    expect(warnSpy).toHaveBeenCalledTimes(2)
  })
})

describe("areResponsiveInputsEqual, cloneAndFreezeResponsiveInput, resolveAdaptedSurfaceVariant, and getResolvedSurfaceEdge", () => {
  it("equates shorthand strings with edge-less surface objects and ignores undefined map keys", () => {
    expect(
      areResponsiveInputsEqual(
        { base: "drawer" },
        { base: { surface: "drawer" } },
      ),
    ).toBe(true)
    expect(
      areResponsiveInputsEqual(
        { base: "drawer" },
        { base: { surface: "drawer", edge: undefined } },
      ),
    ).toBe(true)
    expect(
      areResponsiveInputsEqual(
        { base: { surface: "drawer", edge: "left" } },
        { base: { surface: "drawer", edge: "left" } },
      ),
    ).toBe(true)
    expect(
      areResponsiveInputsEqual(
        { base: "drawer" },
        { base: { surface: "drawer", edge: "left" } },
      ),
    ).toBe(false)
    expect(
      areResponsiveInputsEqual(
        { base: { surface: "sheet", edge: "left" } },
        { base: { surface: "sheet", edge: "right" } },
      ),
    ).toBe(false)

    expect(
      areResponsiveInputsEqual(
        { base: "drawer", md: "dialog" },
        { base: { surface: "drawer" }, sm: undefined, md: "dialog" },
      ),
    ).toBe(true)
    expect(
      areResponsiveInputsEqual(
        { base: { surface: "drawer", edge: "bottom" }, md: "dialog" },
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
  })

  it("resolves all 8 adapted surface variants as frozen singletons and extracts edges safely", () => {
    const edges: readonly EdgeDirection[] = ["bottom", "top", "left", "right"]
    const seen = new Set<object>()

    for (const edge of edges) {
      const drawer = resolveAdaptedSurfaceVariant({ surface: "drawer", edge })
      expect(drawer).toEqual({
        surface: "drawer",
        edge,
        swipeDirection: toDrawerSwipeDirection(edge),
      })
      expect(Object.isFrozen(drawer)).toBe(true)
      expect(resolveAdaptedSurfaceVariant({ surface: "drawer", edge })).toBe(
        drawer,
      )
      expect(getResolvedSurfaceEdge(drawer)).toBe(edge)
      seen.add(drawer)

      const sheet = resolveAdaptedSurfaceVariant({ surface: "sheet", edge })
      expect(sheet).toEqual({ surface: "sheet", edge })
      expect(Object.isFrozen(sheet)).toBe(true)
      expect(resolveAdaptedSurfaceVariant({ surface: "sheet", edge })).toBe(
        sheet,
      )
      expect(getResolvedSurfaceEdge(sheet)).toBe(edge)
      seen.add(sheet)
    }

    expect(seen.size).toBe(8)
    expect(resolveAdaptedSurfaceVariant("drawer")).toBe(
      resolveAdaptedSurfaceVariant({ surface: "drawer", edge: "bottom" }),
    )
    expect(
      resolveAdaptedSurfaceVariant("drawer", { drawer: "top", sheet: "left" }),
    ).toBe(resolveAdaptedSurfaceVariant({ surface: "drawer", edge: "top" }))
    expect(resolveAdaptedSurfaceVariant("sheet")).toBe(
      resolveAdaptedSurfaceVariant({ surface: "sheet", edge: "right" }),
    )
    expect(
      resolveAdaptedSurfaceVariant("sheet", { drawer: "top", sheet: "left" }),
    ).toBe(resolveAdaptedSurfaceVariant({ surface: "sheet", edge: "left" }))

    expect(getResolvedSurfaceEdge({ surface: "dialog" })).toBeUndefined()
    expect(getResolvedSurfaceEdge(null)).toBeUndefined()
    expect(getResolvedSurfaceEdge(undefined)).toBeUndefined()
  })

  it("clones, normalizes, and deeply freezes responsive input maps against caller mutation", () => {
    expect(cloneAndFreezeResponsiveInput(undefined)).toBeUndefined()
    expect(cloneAndFreezeResponsiveInput("md")).toBe("md")

    const mutableEntry = { surface: "sheet" as const, edge: "left" as const }
    const mutableInput = {
      base: { surface: "drawer" as const },
      sm: mutableEntry,
      lg: undefined,
      xl: "dialog" as const,
    }

    const frozen = cloneAndFreezeResponsiveInput(mutableInput)
    expect(frozen).toEqual({
      base: "drawer",
      sm: { surface: "sheet", edge: "left" },
      xl: "dialog",
    })
    expect(Object.isFrozen(frozen)).toBe(true)
    expect(Object.isFrozen(frozen.sm)).toBe(true)
    expect("lg" in frozen).toBe(false)

    // Mutating the original input must not affect the frozen snapshot
    ;(mutableEntry as { edge: string }).edge = "top"
    expect(frozen.sm).toEqual({ surface: "sheet", edge: "left" })
  })

  it("keeps areResponsiveInputsEqual idempotent with cloneAndFreezeResponsiveInput for malformed entries", () => {
    const malformedInputs = [
      { md: null },
      { base: "drawer", md: {} },
      { base: { surface: "drawer", edge: "invalid" } },
      { base: 42, lg: "dialog" },
    ] as unknown as ReadonlyArray<ResponsiveInput<"dialog">>

    for (const input of malformedInputs) {
      const normalized = cloneAndFreezeResponsiveInput(input)
      expect(areResponsiveInputsEqual(normalized, input)).toBe(true)
      expect(areResponsiveInputsEqual(input, normalized)).toBe(true)
    }
  })

  it("keeps responsive-config.ts 100% pure RSC-safe with zero client-module imports", () => {
    const configSource = fs.readFileSync(
      path.resolve("registry/base/lib/runtime/responsive-config.ts"),
      "utf8",
    )
    expect(configSource).not.toMatch(/^\s*["']use client["']/m)
    expect(configSource).not.toContain("@/lib/input-capability-context")
    expect(configSource).not.toMatch(/from\s+["']react["']/)
  })
})
