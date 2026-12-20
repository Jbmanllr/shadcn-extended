import { use } from "react"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  ResponsiveProvider,
  useResponsiveConfig,
  type ResponsiveProviderTier,
} from "@/components/ui/shadcn-extended/responsive-provider"
import {
  useHasAnyHover,
  useHasCoarsePointer,
  useInputCapability,
} from "@/hooks/use-input-capability"
import {
  ResponsiveDefaultResponsiveContext,
  useBreakpoint,
  useBreakpointTier,
  useCompiledBreakpointValue,
  useResponsiveBreakpointConfig,
  useResponsiveDefaultEdge,
  useResponsiveSurface,
} from "@/hooks/use-responsive-surface"
import {
  responsiveBreakpoints,
  responsiveConfig,
  type Breakpoint,
} from "@/lib/responsive-config"
import {
  compileBreakpointCascade,
  type ResolvedSurfaceVariant,
  type ResponsiveInput,
  type ResponsiveOverlayInput,
} from "@/lib/responsive-engine"

import {
  bundleFixture,
  getRenderedLength,
} from "../../../setup/rolldown-bundle-helper"

function DialogSurfaceProbe({
  responsive,
}: {
  readonly responsive?: ResponsiveOverlayInput<"dialog">
}) {
  const resolved = useResponsiveSurface(responsive, "dialog")
  const edge = "edge" in resolved ? resolved.edge : "none"
  const swipe = "swipeDirection" in resolved ? resolved.swipeDirection : "none"

  return (
    <output
      data-surface={resolved.surface}
      data-edge={edge}
      data-swipe={swipe}
    />
  )
}

function SheetSurfaceProbe({
  responsive,
}: {
  readonly responsive?: ResponsiveInput<"sheet" | "drawer">
}) {
  const resolved = useResponsiveSurface(responsive, "sheet")
  return <output data-surface={resolved.surface} data-edge={resolved.edge} />
}

function CombinedCapabilityProbe() {
  const surface = useResponsiveSurface<"dialog" | "drawer" | "sheet">(
    undefined,
    "dialog",
  )
  const capability = useInputCapability()
  const hasCoarse = useHasCoarsePointer()
  const hasAnyHover = useHasAnyHover()
  const edge = "edge" in surface ? surface.edge : "none"

  return (
    <output
      data-surface={surface.surface}
      data-edge={edge}
      data-capability={capability}
      data-coarse={String(hasCoarse)}
      data-hover={String(hasAnyHover)}
    />
  )
}

describe("use-responsive-surface and ResponsiveProvider SSR", () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it("renders deterministic SSR snapshots with zero Provider using ssrBreakpoint 'md'", () => {
    const defaultHtml = renderToString(<DialogSurfaceProbe />)
    expect(defaultHtml).toContain('data-surface="dialog"')
    expect(defaultHtml).toContain('data-edge="none"')

    const lgHtml = renderToString(<DialogSurfaceProbe responsive="lg" />)
    expect(lgHtml).toContain('data-surface="drawer"')
    expect(lgHtml).toContain('data-edge="bottom"')
    expect(lgHtml).toContain('data-swipe="down"')

    const baseHtml = renderToString(<DialogSurfaceProbe responsive="base" />)
    expect(baseHtml).toContain('data-surface="dialog"')

    const emptyMapHtml = renderToString(<DialogSurfaceProbe responsive={{}} />)
    expect(emptyMapHtml).toContain('data-surface="drawer"')
    expect(emptyMapHtml).toContain('data-edge="bottom"')

    const sheetHtml = renderToString(<SheetSurfaceProbe responsive="md" />)
    expect(sheetHtml).toContain('data-surface="sheet"')
    expect(sheetHtml).toContain('data-edge="right"')
  })

  it("merges partial ResponsiveProvider overrides and populates InputCapabilityContext without mutating global config", () => {
    const snapshotBefore = structuredClone(responsiveConfig)

    const html = renderToString(
      <ResponsiveProvider
        defaultResponsive="lg"
        defaultEdge={{ drawer: "top" }}
        ssrBreakpoint="sm"
        inputCapability="coarse"
      >
        <CombinedCapabilityProbe />
        <ResponsiveProvider defaultEdge={{ sheet: "left" }}>
          <DialogSurfaceProbe responsive={{ base: "sheet" }} />
        </ResponsiveProvider>
      </ResponsiveProvider>,
    )

    expect(html).toContain('data-surface="drawer"')
    expect(html).toContain('data-edge="top"')
    expect(html).toContain('data-capability="coarse"')
    expect(html).toContain('data-coarse="true"')
    expect(html).toContain('data-hover="false"')
    expect(html).toContain('data-surface="sheet"')
    expect(html).toContain('data-edge="left"')

    // Global responsiveConfig must remain untouched.
    expect(responsiveConfig).toEqual(snapshotBefore)
  })

  it("supports custom Breakpoints via ResponsiveProvider during SSR", () => {
    const html = renderToString(
      <ResponsiveProvider
        breakpoints={{ xs: "30rem", md: "48rem" } as const}
        defaultResponsive="md"
        ssrBreakpoint="xs"
        defaultEdge={{ drawer: "left", sheet: "right" }}
      >
        <DialogSurfaceProbe />
      </ResponsiveProvider>,
    )

    expect(html).toContain('data-surface="drawer"')
    expect(html).toContain('data-edge="left"')
    expect(html).toContain('data-swipe="left"')
  })

  it("includes 'sheet' in useResponsiveSurface return type when input can be undefined and preserves parent config for structurally equal inline props", () => {
    function ConfigAndSheetProbe() {
      const config = useResponsiveConfig()
      const maybeInput: ResponsiveInput<"dialog"> | undefined = undefined
      const resolved = useResponsiveSurface(maybeInput, "dialog")
      return (
        <output
          data-surface={resolved.surface}
          data-same-config={String(config === responsiveConfig)}
        />
      )
    }

    const html = renderToString(
      <ResponsiveProvider
        breakpoints={{ ...responsiveConfig.breakpoints }}
        defaultResponsive="md"
      >
        <ConfigAndSheetProbe />
      </ResponsiveProvider>,
    )

    expect(html).toContain('data-surface="dialog"')
    expect(html).toContain('data-same-config="true"')
  })

  it("preserves parentConfig reference for structurally equal ResponsiveProvider maps", () => {
    const captured: Array<ReturnType<typeof useResponsiveConfig>> = []

    function CaptureConfig({
      onConfig,
    }: {
      readonly onConfig: (
        config: ReturnType<typeof useResponsiveConfig>,
      ) => void
    }) {
      onConfig(useResponsiveConfig())
      return null
    }

    renderToString(
      <ResponsiveProvider
        breakpoints={{ xs: "30rem", md: "48rem" } as const}
        defaultResponsive={{ base: "drawer", md: "native" }}
        ssrBreakpoint="md"
      >
        <CaptureConfig
          onConfig={(config) => {
            captured.push(config)
          }}
        />
        <ResponsiveProvider
          breakpoints={{ xs: "30rem", md: "48rem" } as const}
          defaultResponsive={{ md: "native", base: "drawer" }}
          ssrBreakpoint="md"
        >
          <CaptureConfig
            onConfig={(config) => {
              captured.push(config)
            }}
          />
        </ResponsiveProvider>
      </ResponsiveProvider>,
    )

    expect(captured).toHaveLength(2)
    expect(captured[1]).toBe(captured[0])
  })

  it("emits deduplicated dev-only console.warn when ResponsiveProvider references unknown Breakpoints (including inherited 'md')", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    // Custom breakpoints without "md" inherits defaultResponsive="md" and ssrBreakpoint="md"
    renderToString(
      <ResponsiveProvider
        breakpoints={{ tiny: "24rem", wide: "90rem" } as const}
      >
        <span />
      </ResponsiveProvider>,
    )

    expect(warnSpy).toHaveBeenCalledTimes(2)
    const inheritedMessages = warnSpy.mock.calls.map((call) => String(call[0]))
    expect(
      inheritedMessages.some(
        (m) => m.includes("defaultResponsive") && m.includes("md"),
      ),
    ).toBe(true)
    expect(
      inheritedMessages.some(
        (m) => m.includes("ssrBreakpoint") && m.includes("md"),
      ),
    ).toBe(true)

    renderToString(
      <ResponsiveProvider
        breakpoints={{ tiny: "24rem", wide: "90rem" } as const}
      >
        <span />
      </ResponsiveProvider>,
    )
    expect(warnSpy).toHaveBeenCalledTimes(2)

    renderToString(
      <ResponsiveProvider
        breakpoints={{ tiny: "24rem", wide: "90rem" } as const}
        defaultResponsive={{ base: "drawer", wide: "native" }}
        ssrBreakpoint="base"
      >
        <span />
      </ResponsiveProvider>,
    )
    expect(warnSpy).toHaveBeenCalledTimes(2)

    renderToString(
      <ResponsiveProvider
        defaultResponsive={
          { base: "drawer", bogusProviderTier: "native" } as unknown as "md"
        }
        ssrBreakpoint={"bogusSsrTier" as unknown as "md"}
      >
        <span />
      </ResponsiveProvider>,
    )
    expect(warnSpy).toHaveBeenCalledTimes(4)

    warnSpy.mockClear()
    vi.stubEnv("NODE_ENV", "production")
    renderToString(
      <ResponsiveProvider
        breakpoints={{ prodOnly: "20rem" } as const}
        ssrBreakpoint={"prodUnknown" as unknown as "prodOnly"}
      >
        <span />
      </ResponsiveProvider>,
    )
    expect(warnSpy).not.toHaveBeenCalled()
  })

  it("does not enter an infinite render loop when ResponsiveProvider receives malformed defaultResponsive entries and emits single deduplicated dev warnings", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const malformed = {
      base: "drawer",
      md: 777,
      lg: { surface: "provider-legacy", edge: "bogus" },
      xl: "sheet-bad-provider",
      "2xl": "native",
    } as unknown as "md"

    const mdHtml = renderToString(
      <ResponsiveProvider defaultResponsive={malformed} ssrBreakpoint="md">
        <DialogSurfaceProbe />
      </ResponsiveProvider>,
    )
    expect(mdHtml).toContain('data-surface="drawer"')

    const lgHtml = renderToString(
      <ResponsiveProvider defaultResponsive={malformed} ssrBreakpoint="lg">
        <DialogSurfaceProbe />
      </ResponsiveProvider>,
    )
    expect(lgHtml).toContain('data-surface="drawer"')

    const xlHtml = renderToString(
      <ResponsiveProvider defaultResponsive={malformed} ssrBreakpoint="xl">
        <DialogSurfaceProbe />
      </ResponsiveProvider>,
    )
    expect(xlHtml).toContain('data-surface="drawer"')

    const twoXlHtml = renderToString(
      <ResponsiveProvider defaultResponsive={malformed} ssrBreakpoint="2xl">
        <DialogSurfaceProbe />
      </ResponsiveProvider>,
    )
    expect(twoXlHtml).toContain('data-surface="dialog"')

    // Exactly 3 warnings total across all 4 renders (md: null, lg: legacy object, xl: invalid edge)
    expect(warnSpy).toHaveBeenCalledTimes(3)
    expect(
      warnSpy.mock.calls.every((call) =>
        String(call[0]).includes("[shadcn-extended]"),
      ),
    ).toBe(true)
  })

  it("emits a single deduplicated warning when ResponsiveProvider has an invalid defaultResponsive surface consumed by multiple components and normalizes inline useResponsiveSurface", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    function PopoverSurfaceProbe() {
      const resolved = useResponsiveSurface(undefined, "popover")
      return <output data-popover-surface={resolved.surface} />
    }

    function InlineHyphenatedProbe() {
      const resolved = useResponsiveSurface(
        { base: "drawer", sm: "sheet-left", lg: "dialog" },
        "dialog",
      )
      const typed: ResolvedSurfaceVariant<"dialog" | "drawer" | "sheet"> =
        resolved
      return <output data-inline-surface={typed.surface} />
    }

    const html = renderToString(
      <ResponsiveProvider
        defaultResponsive={
          { base: "provider-unknown-surface" } as unknown as "md"
        }
        ssrBreakpoint="md"
      >
        <DialogSurfaceProbe />
        <PopoverSurfaceProbe />
        <InlineHyphenatedProbe />
      </ResponsiveProvider>,
    )

    expect(html).toContain('data-surface="drawer"')
    expect(html).toContain('data-popover-surface="drawer"')
    expect(html).toContain('data-inline-surface="sheet"')
    // Single warning across ResponsiveProvider + DialogSurfaceProbe + PopoverSurfaceProbe
    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain(
      "provider-unknown-surface",
    )
  })

  it("returns undefined from useCompiledBreakpointValue when disabled is true and disabledValue is explicitly undefined", () => {
    const compiled = compileBreakpointCascade<string | undefined>({
      allTiers: ["base", "sm", "md", "lg", "xl", "2xl"],
      fallbackValue: "mobile",
      getExplicitValue: (tier) => (tier === "md" ? "desktop" : undefined),
      getValueKey: (value) => String(value),
    })

    const observed: {
      disabled: string | undefined
      enabled: string | undefined
    } = {
      disabled: "sentinel",
      enabled: "sentinel",
    }

    function DisabledProbe({
      onObserve,
    }: {
      readonly onObserve: (
        disabledVal: string | undefined,
        enabledVal: string | undefined,
      ) => void
    }) {
      const disabledVal = useCompiledBreakpointValue(compiled, {
        disabled: true,
        disabledValue: undefined,
      })
      const enabledVal = useCompiledBreakpointValue(compiled, {
        disabled: false,
        disabledValue: undefined,
      })
      onObserve(disabledVal, enabledVal)
      return (
        <output
          data-disabled={String(disabledVal)}
          data-enabled={String(enabledVal)}
        />
      )
    }

    const html = renderToString(
      <DisabledProbe
        onObserve={(disabledVal, enabledVal) => {
          observed.disabled = disabledVal
          observed.enabled = enabledVal
        }}
      />,
    )
    expect(observed.disabled).toBeUndefined()
    expect(observed.enabled).toBe("desktop")
    expect(html).toContain('data-disabled="undefined"')
    expect(html).toContain('data-enabled="desktop"')
  })

  it("exposes narrow config contexts on ResponsiveProvider with shared stabilized references across defaultResponsive overrides", () => {
    const snapshots: Array<{
      readonly bp: ReturnType<typeof useResponsiveBreakpointConfig>
      readonly edge: ReturnType<typeof useResponsiveDefaultEdge>
      readonly defResp: unknown
    }> = []

    function NarrowSliceProbe() {
      const bp = useResponsiveBreakpointConfig()
      const edge = useResponsiveDefaultEdge()
      const defResp = use(ResponsiveDefaultResponsiveContext)
      snapshots.push({ bp, edge, defResp })
      return (
        <output
          data-ssr={bp.ssrBreakpoint}
          data-drawer-edge={edge.drawer}
          data-default-responsive={String(defResp)}
        />
      )
    }

    const html = renderToString(
      <ResponsiveProvider
        breakpoints={{ xs: "30rem", md: "48rem" } as const}
        defaultEdge={{ drawer: "top", sheet: "left" }}
        defaultResponsive="md"
        ssrBreakpoint="xs"
      >
        <NarrowSliceProbe />
        <ResponsiveProvider defaultResponsive="xs">
          <NarrowSliceProbe />
        </ResponsiveProvider>
      </ResponsiveProvider>,
    )

    expect(html).toContain('data-ssr="xs"')
    expect(html).toContain('data-drawer-edge="top"')
    expect(snapshots).toHaveLength(2)
    expect(snapshots[1]!.bp).toBe(snapshots[0]!.bp)
    expect(snapshots[1]!.edge).toBe(snapshots[0]!.edge)
    expect(snapshots[0]!.defResp).toBe("md")
    expect(snapshots[1]!.defResp).toBe("xs")
  })

  it("emits deduplicated dev warning when ResponsiveProvider custom breakpoints are out of order", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    renderToString(
      <ResponsiveProvider
        breakpoints={{ wide: "90rem", narrow: "24rem" } as const}
        defaultResponsive="wide"
        ssrBreakpoint="narrow"
      >
        <span />
      </ResponsiveProvider>,
    )
    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain("ascending")

    renderToString(
      <ResponsiveProvider
        breakpoints={{ wide: "90rem", narrow: "24rem" } as const}
        defaultResponsive="wide"
        ssrBreakpoint="narrow"
      >
        <span />
      </ResponsiveProvider>,
    )
    expect(warnSpy).toHaveBeenCalledTimes(1)
  })

  it("falls back to table.base when ssrBreakpoint is an Object.prototype key such as toString or constructor", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const html = renderToString(
      <ResponsiveProvider
        ssrBreakpoint={"toString" as unknown as "md"}
        defaultResponsive="md"
      >
        <DialogSurfaceProbe />
      </ResponsiveProvider>,
    )
    expect(html).toContain('data-surface="drawer"')
    expect(html).toContain('data-edge="bottom"')

    // Also guard plain-object tables passed directly to useCompiledBreakpointValue
    const plainCompiled = {
      table: { base: "fallback-base", md: "desktop-md" } as Record<
        string,
        string
      > & { readonly base: string },
      transitions: ["md"] as const,
    }
    const observed: { value: unknown } = { value: undefined }
    function PlainTableProbe({
      onObserve,
    }: {
      readonly onObserve: (value: unknown) => void
    }) {
      const value = useCompiledBreakpointValue(plainCompiled, {
        breakpointConfig: {
          breakpoints: { md: "48rem" },
          ssrBreakpoint: "toString",
        },
      })
      onObserve(value)
      return <span>{String(value)}</span>
    }

    const plainHtml = renderToString(
      <PlainTableProbe
        onObserve={(value) => {
          observed.value = value
        }}
      />,
    )
    expect(observed.value).toBe("fallback-base")
    expect(plainHtml).toContain("fallback-base")
    expect(warnSpy).toHaveBeenCalled()
  })

  it("resolves useBreakpoint and useBreakpointTier deterministically in SSR across default, custom, and prototype ssrBreakpoint configs", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    function DefaultTierProbe() {
      const bp = useBreakpoint()
      const inherited = useBreakpointTier({ base: 1, lg: 2 })
      const belowLowest = useBreakpointTier({ lg: 2 })
      const explicitFalse = useBreakpointTier({ base: 1, md: false })
      const explicitNull = useBreakpointTier({ base: 1, md: null })
      const explicitUndefined = useBreakpointTier({ base: 1, md: undefined })
      return (
        <output
          data-bp={bp}
          data-inherited={String(inherited)}
          data-below={String(belowLowest)}
          data-false={String(explicitFalse)}
          data-null={String(explicitNull)}
          data-undef={String(explicitUndefined)}
        />
      )
    }

    const defaultHtml = renderToString(<DefaultTierProbe />)
    expect(defaultHtml).toContain('data-bp="md"')
    expect(defaultHtml).toContain('data-inherited="base"')
    expect(defaultHtml).toContain('data-below="null"')
    expect(defaultHtml).toContain('data-false="md"')
    expect(defaultHtml).toContain('data-null="md"')
    expect(defaultHtml).toContain('data-undef="base"')

    // Custom Breakpoints on ResponsiveProvider
    const customBreakpoints = { xs: "30rem", wide: "80rem" } as const
    type CustomTier = "base" | keyof typeof customBreakpoints

    function CustomTierProbe() {
      const bp = useBreakpoint<CustomTier>()
      const active = useBreakpointTier<CustomTier>({
        base: "compact",
        wide: "expanded",
      })
      const desktopOnly = useBreakpointTier<CustomTier>({ wide: true })
      return (
        <output
          data-bp={bp}
          data-active={String(active)}
          data-desktop={String(desktopOnly)}
        />
      )
    }

    const customXsHtml = renderToString(
      <ResponsiveProvider
        breakpoints={customBreakpoints}
        defaultResponsive="wide"
        ssrBreakpoint="xs"
      >
        <CustomTierProbe />
      </ResponsiveProvider>,
    )
    expect(customXsHtml).toContain('data-bp="xs"')
    expect(customXsHtml).toContain('data-active="base"')
    expect(customXsHtml).toContain('data-desktop="null"')

    const customWideHtml = renderToString(
      <ResponsiveProvider
        breakpoints={customBreakpoints}
        defaultResponsive="wide"
        ssrBreakpoint="wide"
      >
        <CustomTierProbe />
      </ResponsiveProvider>,
    )
    expect(customWideHtml).toContain('data-bp="wide"')
    expect(customWideHtml).toContain('data-active="wide"')
    expect(customWideHtml).toContain('data-desktop="wide"')

    // Prototype ssrBreakpoint="constructor" falls back cleanly to "base" / null
    const protoHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint={"constructor" as unknown as "md"}>
        <DefaultTierProbe />
      </ResponsiveProvider>,
    )
    expect(protoHtml).toContain('data-bp="base"')
    expect(protoHtml).toContain('data-inherited="base"')
    expect(protoHtml).toContain('data-below="null"')
    expect(protoHtml).toContain('data-false="base"')
    expect(warnSpy).toHaveBeenCalled()
  })

  it("merges partial ResponsiveProvider overrides into parent ascending order with per-key provenance, sibling TS compatibility, and ascending-order diagnostics", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const snapshots: Array<ReturnType<typeof useResponsiveBreakpointConfig>> =
      []

    function CaptureBreakpointConfig() {
      snapshots.push(useResponsiveBreakpointConfig())
      return null
    }

    // 1. Single-key partial override preserves all sibling tiers in parent order, emits 0 warnings, and typechecks with sibling defaultResponsive/ssrBreakpoint
    const singleOverrideHtml = renderToString(
      <ResponsiveProvider
        breakpoints={{ md: "816px" }}
        defaultResponsive="lg"
        ssrBreakpoint="sm"
      >
        <CaptureBreakpointConfig />
        <DialogSurfaceProbe />
      </ResponsiveProvider>,
    )
    expect(singleOverrideHtml).toContain('data-surface="drawer"')
    expect(warnSpy).not.toHaveBeenCalled()
    expect(snapshots[0]?.breakpoints).toEqual({
      sm: "40rem",
      md: "816px",
      lg: "64rem",
      xl: "80rem",
      "2xl": "96rem",
    })
    expect(Object.keys(snapshots[0]?.breakpoints ?? {})).toEqual([
      "sm",
      "md",
      "lg",
      "xl",
      "2xl",
    ])
    expect([...(snapshots[0]?.overriddenBreakpoints ?? [])]).toEqual(["md"])

    // 2. Multi-key partial override (even passed out of key order) preserves parent ascending order and marks only provided keys
    renderToString(
      <ResponsiveProvider
        breakpoints={{ lg: "60rem", sm: "32rem", md: "40rem" }}
        defaultResponsive="xl"
        ssrBreakpoint="2xl"
      >
        <CaptureBreakpointConfig />
      </ResponsiveProvider>,
    )
    expect(warnSpy).not.toHaveBeenCalled()
    expect(snapshots[1]?.breakpoints).toEqual({
      sm: "32rem",
      md: "40rem",
      lg: "60rem",
      xl: "80rem",
      "2xl": "96rem",
    })
    expect(Object.keys(snapshots[1]?.breakpoints ?? {})).toEqual([
      "sm",
      "md",
      "lg",
      "xl",
      "2xl",
    ])
    expect(new Set(snapshots[1]?.overriddenBreakpoints)).toEqual(
      new Set(["sm", "md", "lg"]),
    )

    // 3. Empty object and undefined values do not delete siblings or mark omitted keys as overridden
    renderToString(
      <ResponsiveProvider breakpoints={{}} ssrBreakpoint="lg">
        <CaptureBreakpointConfig />
      </ResponsiveProvider>,
    )
    renderToString(
      <ResponsiveProvider
        breakpoints={{ md: "816px", lg: undefined }}
        ssrBreakpoint="lg"
      >
        <CaptureBreakpointConfig />
      </ResponsiveProvider>,
    )
    expect(warnSpy).not.toHaveBeenCalled()
    expect(snapshots[2]?.breakpoints).toBe(responsiveConfig.breakpoints)
    expect(snapshots[2]?.overriddenBreakpoints?.size ?? 0).toBe(0)
    expect([...(snapshots[3]?.overriddenBreakpoints ?? [])]).toEqual(["md"])

    // 4. Explicit override back to static default width still records explicit provenance (beating :root)
    renderToString(
      <ResponsiveProvider breakpoints={{ md: "48rem" }}>
        <CaptureBreakpointConfig />
      </ResponsiveProvider>,
    )
    renderToString(
      <ResponsiveProvider breakpoints={{ ...responsiveConfig.breakpoints }}>
        <CaptureBreakpointConfig />
      </ResponsiveProvider>,
    )
    expect(snapshots[4]?.breakpoints).toBe(responsiveConfig.breakpoints)
    expect([...(snapshots[4]?.overriddenBreakpoints ?? [])]).toEqual(["md"])
    expect(snapshots[5]?.breakpoints).toBe(responsiveConfig.breakpoints)
    expect(new Set(snapshots[5]?.overriddenBreakpoints)).toEqual(
      new Set(["sm", "md", "lg", "xl", "2xl"]),
    )

    // 5. Partial override inverting ascending order against a preserved sibling emits a deduplicated dev warning
    renderToString(
      <ResponsiveProvider breakpoints={{ md: "80rem" }}>
        <span />
      </ResponsiveProvider>,
    )
    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain("ascending")
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain("md")
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain("lg")

    renderToString(
      <ResponsiveProvider breakpoints={{ md: "80rem" }}>
        <span />
      </ResponsiveProvider>,
    )
    expect(warnSpy).toHaveBeenCalledTimes(1)

    // 6. TypeScript contract: partial overrides (including strictly-undefined novel keys) widen to Breakpoint,
    // custom scales narrow away omitted default tiers, and union scales intersect member tiers distributively
    type AssertExact<A, B> = [A] extends [B]
      ? [B] extends [A]
        ? true
        : never
      : never

    const exactTierChecks: readonly true[] = [
      true satisfies AssertExact<
        ResponsiveProviderTier<Record<never, string>>,
        Breakpoint
      >,
      true satisfies AssertExact<
        ResponsiveProviderTier<{ readonly md: "816px" }>,
        Breakpoint
      >,
      true satisfies AssertExact<
        ResponsiveProviderTier<{
          readonly md: "816px"
          readonly xs: undefined
        }>,
        Breakpoint
      >,
      true satisfies AssertExact<
        ResponsiveProviderTier<{ readonly xs: undefined }>,
        Breakpoint
      >,
      true satisfies AssertExact<
        ResponsiveProviderTier<
          { readonly sm: "32rem" } | { readonly md: "55rem" }
        >,
        Breakpoint
      >,
      true satisfies AssertExact<
        ResponsiveProviderTier<
          | { readonly xs: "30rem"; readonly wide: "80rem" }
          | { readonly tiny: "24rem"; readonly huge: "100rem" }
        >,
        "base"
      >,
      true satisfies AssertExact<
        ResponsiveProviderTier<
          | { readonly xs: "30rem"; readonly md: "48rem" }
          | { readonly md: "55rem" }
        >,
        "base" | "md"
      >,
      true satisfies AssertExact<
        ResponsiveProviderTier<Record<string, string>>,
        string
      >,
      true satisfies AssertExact<
        ResponsiveProviderTier<Record<string, string | undefined>>,
        string
      >,
      true satisfies AssertExact<
        ResponsiveProviderTier<typeof responsiveBreakpoints>,
        Breakpoint
      >,
    ]
    expect(exactTierChecks).toHaveLength(10)

    const asUnion = <T,>(value: T): T => value
    const partialUnion = asUnion<
      { readonly sm: "32rem" } | { readonly md: "55rem" }
    >({ md: "55rem" })
    const disjointCustomUnion = asUnion<
      | { readonly xs: "30rem"; readonly wide: "80rem" }
      | { readonly tiny: "24rem"; readonly huge: "100rem" }
    >({
      xs: "30rem",
      wide: "80rem",
    })
    const mixedCustomPartialUnion = asUnion<
      { readonly xs: "30rem"; readonly md: "48rem" } | { readonly md: "55rem" }
    >({
      xs: "30rem",
      md: "48rem",
    })

    const typeChecks = [
      <ResponsiveProvider
        key="partial-undefined-novel-accept"
        breakpoints={{ md: "816px", xs: undefined }}
        defaultResponsive="lg"
        ssrBreakpoint="sm"
      >
        <span />
      </ResponsiveProvider>,
      <ResponsiveProvider
        key="partial-undefined-novel-reject"
        breakpoints={{ md: "816px", xs: undefined }}
        // @ts-expect-error strictly undefined novel key xs is excluded from ResponsiveProviderTier
        ssrBreakpoint="xs"
      >
        <span />
      </ResponsiveProvider>,
      <ResponsiveProvider
        key="only-undefined-novel-accept"
        breakpoints={{ xs: undefined }}
        defaultResponsive="lg"
        ssrBreakpoint="md"
      >
        <span />
      </ResponsiveProvider>,
      <ResponsiveProvider
        key="partial-union-accept"
        breakpoints={partialUnion}
        defaultResponsive="lg"
        ssrBreakpoint="xl"
      >
        <span />
      </ResponsiveProvider>,
      <ResponsiveProvider
        key="disjoint-union-accept-base"
        breakpoints={disjointCustomUnion}
        defaultResponsive="base"
        ssrBreakpoint="base"
      >
        <span />
      </ResponsiveProvider>,
      <ResponsiveProvider
        key="disjoint-union-reject-lg"
        breakpoints={disjointCustomUnion}
        // @ts-expect-error disjoint custom union only permits shared base tier, rejecting lg
        ssrBreakpoint="lg"
      >
        <span />
      </ResponsiveProvider>,
      <ResponsiveProvider
        key="disjoint-union-reject-md"
        breakpoints={disjointCustomUnion}
        // @ts-expect-error disjoint custom union only permits shared base tier, rejecting md
        defaultResponsive="md"
      >
        <span />
      </ResponsiveProvider>,
      <ResponsiveProvider
        key="disjoint-union-reject-xs"
        breakpoints={disjointCustomUnion}
        // @ts-expect-error disjoint custom union only permits shared base tier, rejecting xs
        ssrBreakpoint="xs"
      >
        <span />
      </ResponsiveProvider>,
      <ResponsiveProvider
        key="mixed-union-accept-md"
        breakpoints={mixedCustomPartialUnion}
        defaultResponsive="md"
        ssrBreakpoint="base"
      >
        <span />
      </ResponsiveProvider>,
      <ResponsiveProvider
        key="mixed-union-reject-lg"
        breakpoints={mixedCustomPartialUnion}
        // @ts-expect-error mixed custom and partial union intersects to base | md, rejecting lg
        ssrBreakpoint="lg"
      >
        <span />
      </ResponsiveProvider>,
      <ResponsiveProvider
        key="mixed-union-reject-xs"
        breakpoints={mixedCustomPartialUnion}
        // @ts-expect-error mixed custom and partial union intersects to base | md, rejecting xs
        defaultResponsive="xs"
      >
        <span />
      </ResponsiveProvider>,
      <ResponsiveProvider
        key="partial-reject"
        breakpoints={{ md: "816px" }}
        // @ts-expect-error unknown Breakpoint rejected on partial override
        ssrBreakpoint="bogus"
      >
        <span />
      </ResponsiveProvider>,
      <ResponsiveProvider
        key="custom-reject-md"
        breakpoints={{ tiny: "24rem", wide: "90rem" } as const}
        // @ts-expect-error omitted default tier md rejected on full custom scale
        ssrBreakpoint="md"
      >
        <span />
      </ResponsiveProvider>,
      <ResponsiveProvider
        key="custom-reject-lg"
        breakpoints={{ xs: "30rem", md: "48rem" } as const}
        // @ts-expect-error omitted default tier lg rejected on full custom scale
        defaultResponsive="lg"
      >
        <span />
      </ResponsiveProvider>,
    ]
    expect(typeChecks).toHaveLength(14)
  })

  it("propagates per-key provenance across nested providers and keeps full custom scales isolated", () => {
    const captured: Array<ReturnType<typeof useResponsiveBreakpointConfig>> = []

    function CaptureBreakpointConfig() {
      captured.push(useResponsiveBreakpointConfig())
      return null
    }

    renderToString(
      <ResponsiveProvider breakpoints={{ md: "55rem" }}>
        <CaptureBreakpointConfig />
        <ResponsiveProvider breakpoints={{ lg: "72rem" }}>
          <CaptureBreakpointConfig />
          <ResponsiveProvider breakpoints={{ md: "48rem" }}>
            <CaptureBreakpointConfig />
          </ResponsiveProvider>
        </ResponsiveProvider>
        <ResponsiveProvider breakpoints={{ md: "55rem" }}>
          <CaptureBreakpointConfig />
        </ResponsiveProvider>
      </ResponsiveProvider>,
    )

    // Outer { md: "55rem" }
    expect(captured[0]?.breakpoints).toEqual({
      sm: "40rem",
      md: "55rem",
      lg: "64rem",
      xl: "80rem",
      "2xl": "96rem",
    })
    expect(new Set(captured[0]?.overriddenBreakpoints)).toEqual(new Set(["md"]))

    // Inner { lg: "72rem" } inherits outer md override and leaves sm/xl/2xl un-overridden
    expect(captured[1]?.breakpoints).toEqual({
      sm: "40rem",
      md: "55rem",
      lg: "72rem",
      xl: "80rem",
      "2xl": "96rem",
    })
    expect(new Set(captured[1]?.overriddenBreakpoints)).toEqual(
      new Set(["md", "lg"]),
    )

    // Deepest { md: "48rem" } overrides outer md back to static default while keeping md & lg overridden
    expect(captured[2]?.breakpoints.md).toBe("48rem")
    expect(captured[2]?.breakpoints.lg).toBe("72rem")
    expect(new Set(captured[2]?.overriddenBreakpoints)).toEqual(
      new Set(["md", "lg"]),
    )

    // Structurally equal nested override reuses parent ResponsiveBreakpointConfig reference verbatim
    expect(captured[3]).toBe(captured[0])

    // Full custom scale replaces wholesale and marks all supplied keys overridden;
    // a subset override inside that custom parent preserves sibling custom tiers;
    // a novel custom scale inside it replaces wholesale without leaking stale keys.
    const customCaptured: Array<
      ReturnType<typeof useResponsiveBreakpointConfig>
    > = []
    function CaptureCustom() {
      customCaptured.push(useResponsiveBreakpointConfig())
      return null
    }

    renderToString(
      <ResponsiveProvider
        breakpoints={{ xs: "30rem", md: "48rem", wide: "90rem" } as const}
        defaultResponsive="md"
        ssrBreakpoint="md"
      >
        <CaptureCustom />
        <ResponsiveProvider breakpoints={{ wide: "100rem" }}>
          <CaptureCustom />
        </ResponsiveProvider>
        <ResponsiveProvider
          breakpoints={{ sm: "40rem", xl: "80rem" } as const}
          defaultResponsive="xl"
          ssrBreakpoint="sm"
        >
          <CaptureCustom />
        </ResponsiveProvider>
      </ResponsiveProvider>,
    )

    expect(customCaptured[0]?.breakpoints).toEqual({
      xs: "30rem",
      md: "48rem",
      wide: "90rem",
    })
    expect(new Set(customCaptured[0]?.overriddenBreakpoints)).toEqual(
      new Set(["xs", "md", "wide"]),
    )
    expect(customCaptured[1]?.breakpoints).toEqual({
      xs: "30rem",
      md: "48rem",
      wide: "100rem",
    })
    expect(new Set(customCaptured[1]?.overriddenBreakpoints)).toEqual(
      new Set(["xs", "md", "wide"]),
    )
    expect(customCaptured[2]?.breakpoints).toEqual({
      sm: "40rem",
      xl: "80rem",
    })
    expect(new Set(customCaptured[2]?.overriddenBreakpoints)).toEqual(
      new Set(["sm", "xl"]),
    )
  })

  it(
    "bundles literal 0 B of media-query-store.ts in Rolldown when importing ResponsiveProvider without surface hooks",
    { timeout: 15_000 },
    async () => {
      const [providerOnly, withSurfaceHook] = await Promise.all([
        bundleFixture(`
import { ResponsiveProvider } from "@/components/ui/shadcn-extended/responsive-provider"

export function App() {
  return (
    <ResponsiveProvider defaultResponsive="lg">
      <div data-testid="provider-only">Ready</div>
    </ResponsiveProvider>
  )
}
`),
        bundleFixture(`
import { useResponsiveSurface } from "@/hooks/use-responsive-surface"

export function App() {
  const resolved = useResponsiveSurface("md", "dialog")
  return <div data-surface={resolved.surface} />
}
`),
      ])

      expect(
        getRenderedLength(
          providerOnly,
          "registry/core/providers/responsive-provider.tsx",
        ),
      ).toBeGreaterThan(0)
      expect(
        getRenderedLength(
          providerOnly,
          "registry/core/lib/runtime/media-query-store.ts",
        ),
      ).toBe(0)
      expect(
        getRenderedLength(
          withSurfaceHook,
          "registry/core/lib/runtime/media-query-store.ts",
        ),
      ).toBeGreaterThan(0)
    },
  )
})
