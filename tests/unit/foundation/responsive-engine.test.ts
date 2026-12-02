import { afterEach, describe, expect, it, vi } from "vitest"

import {
  responsiveBreakpoints,
  responsiveConfig,
} from "@/lib/responsive-config"
import {
  buildTransitionQueries,
  compileResponsiveTable,
  resolveBreakpointValue,
  toDrawerSwipeDirection,
  toSheetSide,
  type EdgeDirection,
  type OverlayModalMode,
  type ResolvedSurfaceVariant,
  type ResponsiveConfig,
  type ResponsiveInput,
  type ResponsiveModalProp,
  type ResponsiveOverlayInput,
} from "@/lib/responsive-engine"

afterEach(() => {
  vi.unstubAllGlobals()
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
  it("maps EdgeDirection bijectively to Drawer swipeDirection and Sheet side", () => {
    const cases: ReadonlyArray<
      readonly [EdgeDirection, "down" | "up" | "left" | "right", EdgeDirection]
    > = [
      ["bottom", "down", "bottom"],
      ["top", "up", "top"],
      ["left", "left", "left"],
      ["right", "right", "right"],
    ]

    for (const [edge, expectedSwipe, expectedSide] of cases) {
      expect(toDrawerSwipeDirection(edge)).toBe(expectedSwipe)
      expect(toSheetSide(edge)).toBe(expectedSide)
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
    expect(resolveBreakpointValue("md", "48rem")).toBe("500px")
    expect(getPropertyValue).toHaveBeenCalledTimes(2)

    // Updating :root inline style invalidates the cache immediately.
    cssVars["--breakpoint-md"] = "600px"
    rootStyleObj.cssText = "--breakpoint-md: 600px;"
    expect(resolveBreakpointValue("md", "48rem")).toBe("600px")
    expect(getComputedStyle).toHaveBeenCalledTimes(2)
  })
})
