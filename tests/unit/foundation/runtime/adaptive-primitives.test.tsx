// @vitest-environment jsdom
import { act, createElement, useState, type ReactNode } from "react"
import { describe, expect, it, vi } from "vitest"

import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import { ByInput } from "@/components/ui/shadcn-extended/by-input"
import {
  ResponsiveProvider,
  useResponsiveConfig,
} from "@/components/ui/shadcn-extended/responsive-provider"
import {
  useBreakpoint,
  useBreakpointTier,
  useBreakpointValue,
  useResponsiveBreakpointConfig,
  useResponsiveSurface,
} from "@/hooks/use-responsive-surface"
import * as mediaQueryStore from "@/lib/media-query-store"
import * as responsiveEngine from "@/lib/responsive-engine"

import { installMediaQueries } from "../../../setup/media-queries"
import { createTestRoot } from "../../../setup/react-client"

describe("Brick 1 zero-churn client subscriptions & live viewport/pointer transitions", () => {
  it("incurs 1 mount subscription and 0 post-mount matchMedia / listener / store re-subscribes across 20 parent re-renders and N concurrent instances", async () => {
    const media = installMediaQueries({ "(min-width: 48rem)": false })
    const subscribeSpy = vi.spyOn(mediaQueryStore, "subscribeMediaQuery")
    const compileSpy = vi.spyOn(responsiveEngine, "compileBreakpointCascade")
    const buildQueriesSpy = vi.spyOn(responsiveEngine, "buildTransitionQueries")

    const INSTANCE_COUNT = 12
    const RERENDER_COUNT = 20
    let triggerParentRerender: (() => void) | null = null

    function Row({
      index,
      tick,
    }: {
      readonly index: number
      readonly tick: number
    }) {
      const cols = useBreakpointValue({ base: 1, md: 3 })
      return (
        <Adaptive
          base={<span>{`row-${index}-mobile-c${cols}-t${tick}`}</span>}
          md={<span>{`row-${index}-desktop-c${cols}-t${tick}`}</span>}
        />
      )
    }

    function Harness() {
      const [tick, setTick] = useState(0)
      triggerParentRerender = () => setTick((n) => n + 1)
      return (
        <div>
          {Array.from({ length: INSTANCE_COUNT }, (_, index) => (
            <Row key={index} index={index} tick={tick} />
          ))}
        </div>
      )
    }

    const root = createTestRoot()
    root.render(createElement(Harness))

    expect(root.container.textContent).toContain("row-0-mobile-c1-t0")
    expect(root.container.textContent).toContain("row-11-mobile-c1-t0")

    // Across 24 mounted consumers (12 <Adaptive> + 12 useBreakpointValue) sharing
    // the same (breakpoints, presentTiersKey), only 1 DOM change listener is
    // registered on mount via MediaQueryStore's singleton MediaQueryList.
    expect(media.addEventListenerSpy).toHaveBeenCalledTimes(1)
    expect(media.removeEventListenerSpy).toHaveBeenCalledTimes(0)

    const mountMatchMediaCalls = media.matchMedia.mock.calls.length
    const mountSubscribeCalls = subscribeSpy.mock.calls.length
    const mountCompileCalls = compileSpy.mock.calls.length
    const mountBuildQueriesCalls = buildQueriesSpy.mock.calls.length
    expect(mountMatchMediaCalls).toBeGreaterThanOrEqual(1)
    expect(mountSubscribeCalls).toBe(INSTANCE_COUNT * 2)
    expect(mountCompileCalls).toBeLessThanOrEqual(1)

    for (let i = 0; i < RERENDER_COUNT; i += 1) {
      await act(async () => {
        triggerParentRerender?.()
      })
    }

    expect(root.container.textContent).toContain(
      `row-0-mobile-c1-t${RERENDER_COUNT}`,
    )
    expect(root.container.textContent).toContain(
      `row-11-mobile-c1-t${RERENDER_COUNT}`,
    )

    expect(media.matchMedia).toHaveBeenCalledTimes(mountMatchMediaCalls)
    expect(media.addEventListenerSpy).toHaveBeenCalledTimes(1)
    expect(media.removeEventListenerSpy).toHaveBeenCalledTimes(0)
    expect(subscribeSpy).toHaveBeenCalledTimes(mountSubscribeCalls)
    expect(compileSpy).toHaveBeenCalledTimes(mountCompileCalls)
    expect(buildQueriesSpy).toHaveBeenCalledTimes(mountBuildQueriesCalls)

    await act(async () => {
      media.setMatches("(min-width: 48rem)", true)
    })
    expect(root.container.textContent).toContain(
      `row-0-desktop-c3-t${RERENDER_COUNT}`,
    )
    expect(root.container.textContent).toContain(
      `row-11-desktop-c3-t${RERENDER_COUNT}`,
    )
    expect(media.matchMedia).toHaveBeenCalledTimes(mountMatchMediaCalls)
    expect(media.addEventListenerSpy).toHaveBeenCalledTimes(1)
    expect(media.removeEventListenerSpy).toHaveBeenCalledTimes(0)
    expect(subscribeSpy).toHaveBeenCalledTimes(mountSubscribeCalls)

    root.unmount()
    expect(media.removeEventListenerSpy).toHaveBeenCalledTimes(1)
  })

  it("updates <ByInput> live on (hover: hover) and (pointer: fine) transitions with 0 post-mount re-subscribes", async () => {
    const FINE_QUERY = "(hover: hover) and (pointer: fine)"
    const media = installMediaQueries({ [FINE_QUERY]: true })
    const subscribeSpy = vi.spyOn(mediaQueryStore, "subscribeMediaQuery")
    let triggerRerender: (() => void) | null = null

    function Harness() {
      const [tick, setTick] = useState(0)
      triggerRerender = () => setTick((n) => n + 1)
      return (
        <ByInput
          fine={<span>{`fine-view-${tick}`}</span>}
          coarse={<span>{`coarse-view-${tick}`}</span>}
        />
      )
    }

    const root = createTestRoot()
    root.render(createElement(Harness))
    expect(root.container.textContent).toBe("fine-view-0")
    const mountMatchMediaCalls = media.matchMedia.mock.calls.length
    expect(media.addEventListenerSpy).toHaveBeenCalledTimes(1)
    expect(subscribeSpy).toHaveBeenCalledTimes(1)

    for (let i = 0; i < 10; i += 1) {
      await act(async () => {
        triggerRerender?.()
      })
    }
    expect(root.container.textContent).toBe("fine-view-10")
    expect(media.matchMedia).toHaveBeenCalledTimes(mountMatchMediaCalls)
    expect(media.addEventListenerSpy).toHaveBeenCalledTimes(1)
    expect(media.removeEventListenerSpy).toHaveBeenCalledTimes(0)
    expect(subscribeSpy).toHaveBeenCalledTimes(1)

    await act(async () => {
      media.setMatches(FINE_QUERY, false)
    })
    expect(root.container.textContent).toBe("coarse-view-10")

    root.unmount()
    expect(media.removeEventListenerSpy).toHaveBeenCalledTimes(1)
  })

  it("delegates to overlay.renderBranch without unknown-breakpoint warnings or re-subscribe churn across withdrawals and swaps", async () => {
    const media = installMediaQueries({ "(min-width: 48rem)": false })
    const subscribeSpy = vi.spyOn(mediaQueryStore, "subscribeMediaQuery")
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    let setPhase: ((phase: "idle" | "withdrawing") => void) | null = null
    let setTick: ((fn: (n: number) => number) => void) | null = null

    function ControlledBranch({
      withdrawing,
      tier,
      branches,
    }: {
      readonly withdrawing: boolean
      readonly tier: string | null
      readonly branches: Readonly<Record<string, ReactNode>>
    }) {
      const [held, setHeld] = useState(tier)
      if (!withdrawing && held !== tier) setHeld(tier)
      return held !== null && Object.hasOwn(branches, held)
        ? (branches[held] ?? null)
        : null
    }

    function OverlaySwapHarness() {
      const [swapPhase, setSwapPhase] = useState<"idle" | "withdrawing">("idle")
      const [tick, setTickState] = useState(0)
      setPhase = setSwapPhase
      setTick = setTickState
      const overlay = {
        renderBranch(
          tier: string | null,
          branches: Readonly<Record<string, ReactNode>>,
        ) {
          return (
            <ControlledBranch
              withdrawing={swapPhase === "withdrawing"}
              tier={tier}
              branches={branches}
            />
          )
        },
      }

      return (
        <Adaptive
          overlay={overlay}
          base={<span>{`drawer-branch-phase:${swapPhase}-tick:${tick}`}</span>}
          md={<span>{`dialog-branch-phase:${swapPhase}-tick:${tick}`}</span>}
        />
      )
    }

    const root = createTestRoot()
    root.render(createElement(OverlaySwapHarness))

    expect(root.container.textContent).toBe("drawer-branch-phase:idle-tick:0")
    // `overlay` must never be treated as an unknown Breakpoint prop
    expect(warnSpy).not.toHaveBeenCalled()
    expect(media.addEventListenerSpy).toHaveBeenCalledTimes(1)
    expect(subscribeSpy).toHaveBeenCalledTimes(1)
    const mountMatchMediaCalls = media.matchMedia.mock.calls.length

    for (let i = 0; i < 5; i += 1) {
      await act(async () => {
        setTick?.((n) => n + 1)
      })
    }
    expect(root.container.textContent).toBe("drawer-branch-phase:idle-tick:5")
    expect(media.matchMedia).toHaveBeenCalledTimes(mountMatchMediaCalls)
    expect(subscribeSpy).toHaveBeenCalledTimes(1)

    // Viewport crosses to md while overlay enters Phase 1 withdrawal:
    // departing `base` branch stays mounted with fresh props (`phase:withdrawing`)
    await act(async () => {
      setPhase?.("withdrawing")
      media.setMatches("(min-width: 48rem)", true)
    })
    expect(root.container.textContent).toBe(
      "drawer-branch-phase:withdrawing-tick:5",
    )

    // Phase 2 completes (`idle`): swaps cleanly to `md` branch
    await act(async () => {
      setPhase?.("idle")
    })
    expect(root.container.textContent).toBe("dialog-branch-phase:idle-tick:5")

    // Reverse swap (md -> base) while withdrawing holds `md`, then swaps to `base`
    await act(async () => {
      setPhase?.("withdrawing")
      media.setMatches("(min-width: 48rem)", false)
    })
    expect(root.container.textContent).toBe(
      "dialog-branch-phase:withdrawing-tick:5",
    )

    await act(async () => {
      setPhase?.("idle")
    })
    expect(root.container.textContent).toBe("drawer-branch-phase:idle-tick:5")

    expect(warnSpy).not.toHaveBeenCalled()
    expect(media.matchMedia).toHaveBeenCalledTimes(mountMatchMediaCalls)
    expect(media.addEventListenerSpy).toHaveBeenCalledTimes(1)
    expect(subscribeSpy).toHaveBeenCalledTimes(1)

    root.unmount()
    expect(media.removeEventListenerSpy).toHaveBeenCalledTimes(1)
  })

  it("updates useBreakpoint and useBreakpointTier across live viewport transitions with 0 post-mount subscription churn", async () => {
    const media = installMediaQueries({
      "(min-width: 40rem)": false,
      "(min-width: 48rem)": false,
      "(min-width: 64rem)": false,
      "(min-width: 80rem)": false,
      "(min-width: 96rem)": false,
    })
    const subscribeSpy = vi.spyOn(mediaQueryStore, "subscribeMediaQuery")
    const compileSpy = vi.spyOn(responsiveEngine, "compileBreakpointCascade")
    const buildQueriesSpy = vi.spyOn(responsiveEngine, "buildTransitionQueries")

    let triggerRerender: (() => void) | null = null

    function TierHarness() {
      const [tick, setTick] = useState(0)
      triggerRerender = () => setTick((n) => n + 1)
      const activeBp = useBreakpoint()
      const sparseTier = useBreakpointTier({ base: true, lg: true })
      const desktopTier = useBreakpointTier({ md: true, xl: true })
      return (
        <output>{`${activeBp}|${String(sparseTier)}|${String(desktopTier)}|t${tick}`}</output>
      )
    }

    const root = createTestRoot()
    root.render(createElement(TierHarness))

    expect(root.container.textContent).toBe("base|base|null|t0")
    // 5 distinct named Breakpoint queries shared across all 3 hooks (5 + 1 + 2 = 8 store subscriptions)
    expect(media.addEventListenerSpy).toHaveBeenCalledTimes(5)
    expect(media.removeEventListenerSpy).toHaveBeenCalledTimes(0)
    expect(subscribeSpy).toHaveBeenCalledTimes(8)

    const mountMatchMediaCalls = media.matchMedia.mock.calls.length
    const mountCompileCalls = compileSpy.mock.calls.length
    const mountBuildQueriesCalls = buildQueriesSpy.mock.calls.length

    for (let i = 0; i < 10; i += 1) {
      await act(async () => {
        triggerRerender?.()
      })
    }

    expect(root.container.textContent).toBe("base|base|null|t10")
    expect(media.matchMedia).toHaveBeenCalledTimes(mountMatchMediaCalls)
    expect(media.addEventListenerSpy).toHaveBeenCalledTimes(5)
    expect(media.removeEventListenerSpy).toHaveBeenCalledTimes(0)
    expect(subscribeSpy).toHaveBeenCalledTimes(8)
    expect(compileSpy).toHaveBeenCalledTimes(mountCompileCalls)
    expect(buildQueriesSpy).toHaveBeenCalledTimes(mountBuildQueriesCalls)

    await act(async () => {
      media.setMatches("(min-width: 40rem)", true)
    })
    expect(root.container.textContent).toBe("sm|base|null|t10")

    await act(async () => {
      media.setMatches("(min-width: 48rem)", true)
    })
    expect(root.container.textContent).toBe("md|base|md|t10")

    await act(async () => {
      media.setMatches("(min-width: 64rem)", true)
    })
    expect(root.container.textContent).toBe("lg|lg|md|t10")

    await act(async () => {
      media.setMatches("(min-width: 80rem)", true)
    })
    expect(root.container.textContent).toBe("xl|lg|xl|t10")

    await act(async () => {
      media.setMatches("(min-width: 96rem)", true)
    })
    expect(root.container.textContent).toBe("2xl|lg|xl|t10")

    expect(media.matchMedia).toHaveBeenCalledTimes(mountMatchMediaCalls)
    expect(media.addEventListenerSpy).toHaveBeenCalledTimes(5)
    expect(media.removeEventListenerSpy).toHaveBeenCalledTimes(0)
    expect(subscribeSpy).toHaveBeenCalledTimes(8)

    root.unmount()
    expect(media.removeEventListenerSpy).toHaveBeenCalledTimes(5)
  })

  it("honors custom <ResponsiveProvider> Breakpoints in useBreakpoint and useBreakpointTier on the client", async () => {
    const customBreakpoints = { xs: "30rem", wide: "80rem" } as const
    type CustomTier = "base" | keyof typeof customBreakpoints
    const media = installMediaQueries({
      "(min-width: 30rem)": false,
      "(min-width: 80rem)": false,
    })

    function CustomProbe() {
      const bp = useBreakpoint<CustomTier>()
      const tier = useBreakpointTier<CustomTier>({ wide: true })
      return <output>{`${bp}|${String(tier)}`}</output>
    }

    const root = createTestRoot()
    root.render(
      <ResponsiveProvider
        breakpoints={customBreakpoints}
        defaultResponsive="wide"
        ssrBreakpoint="base"
      >
        <CustomProbe />
      </ResponsiveProvider>,
    )

    expect(root.container.textContent).toBe("base|null")
    expect(media.addEventListenerSpy).toHaveBeenCalledTimes(2)

    await act(async () => {
      media.setMatches("(min-width: 30rem)", true)
    })
    expect(root.container.textContent).toBe("xs|null")

    await act(async () => {
      media.setMatches("(min-width: 80rem)", true)
    })
    expect(root.container.textContent).toBe("wide|wide")

    root.unmount()
    expect(media.removeEventListenerSpy).toHaveBeenCalledTimes(2)
  })

  it("keeps breakpoints and overriddenBreakpoints identity with 0 matchMedia churn when toggling ssrBreakpoint on self or parent", async () => {
    const media = installMediaQueries({ "(min-width: 55rem)": false })
    const subscribeSpy = vi.spyOn(mediaQueryStore, "subscribeMediaQuery")
    const buildQueriesSpy = vi.spyOn(responsiveEngine, "buildTransitionQueries")

    let setParentSsr: ((next: "base" | "sm" | "md" | "lg") => void) | null =
      null
    let setInnerSsr: ((next: "base" | "sm" | "md" | "lg") => void) | null = null
    const observed: Array<{
      readonly bpConfig: ReturnType<typeof useResponsiveBreakpointConfig>
      readonly config: ReturnType<typeof useResponsiveConfig>
    }> = []

    function Probe() {
      const bpConfig = useResponsiveBreakpointConfig()
      const config = useResponsiveConfig()
      const surface = useResponsiveSurface("md", "dialog")
      observed.push({ bpConfig, config })
      return <output>{`${bpConfig.ssrBreakpoint}:${surface.surface}`}</output>
    }

    function Harness() {
      const [parentSsr, setParent] = useState<"base" | "sm" | "md" | "lg">("sm")
      const [innerSsr, setInner] = useState<"base" | "sm" | "md" | "lg">("md")
      setParentSsr = setParent
      setInnerSsr = setInner
      return (
        <ResponsiveProvider ssrBreakpoint={parentSsr}>
          <ResponsiveProvider
            breakpoints={{ md: "55rem" }}
            ssrBreakpoint={innerSsr}
          >
            <Probe />
          </ResponsiveProvider>
        </ResponsiveProvider>
      )
    }

    const root = createTestRoot()
    root.render(createElement(Harness))

    expect(root.container.textContent).toBe("md:drawer")
    const initial = observed[observed.length - 1]!
    const mountAddCalls = media.addEventListenerSpy.mock.calls.length
    const mountSubCalls = subscribeSpy.mock.calls.length
    const mountBuildCalls = buildQueriesSpy.mock.calls.length
    expect(mountAddCalls).toBe(1)
    expect(media.removeEventListenerSpy).toHaveBeenCalledTimes(0)

    // Toggle inner ssrBreakpoint -> breakpoints & overriddenBreakpoints references stay identical with 0 matchMedia churn
    await act(async () => {
      setInnerSsr?.("sm")
    })
    await act(async () => {
      setInnerSsr?.("lg")
    })
    const afterInnerToggle = observed[observed.length - 1]!
    expect(afterInnerToggle.bpConfig.ssrBreakpoint).toBe("lg")
    expect(afterInnerToggle.bpConfig.breakpoints).toBe(
      initial.bpConfig.breakpoints,
    )
    expect(afterInnerToggle.bpConfig.overriddenBreakpoints).toBe(
      initial.bpConfig.overriddenBreakpoints,
    )
    expect(media.addEventListenerSpy).toHaveBeenCalledTimes(mountAddCalls)
    expect(media.removeEventListenerSpy).toHaveBeenCalledTimes(0)
    expect(subscribeSpy).toHaveBeenCalledTimes(mountSubCalls)
    expect(buildQueriesSpy).toHaveBeenCalledTimes(mountBuildCalls)

    // Pin inner ssrBreakpoint="md" and toggle parent ssrBreakpoint -> inner mergedBreakpointConfig and mergedConfig stay referentially identical
    await act(async () => {
      setInnerSsr?.("md")
    })
    const pinned = observed[observed.length - 1]!
    await act(async () => {
      setParentSsr?.("lg")
    })
    await act(async () => {
      setParentSsr?.("base")
    })
    const afterParentToggle = observed[observed.length - 1]!
    expect(afterParentToggle.bpConfig).toBe(pinned.bpConfig)
    expect(afterParentToggle.config).toBe(pinned.config)
    expect(afterParentToggle.bpConfig.breakpoints).toBe(
      initial.bpConfig.breakpoints,
    )
    expect(afterParentToggle.bpConfig.overriddenBreakpoints).toBe(
      initial.bpConfig.overriddenBreakpoints,
    )
    expect(media.addEventListenerSpy).toHaveBeenCalledTimes(mountAddCalls)
    expect(media.removeEventListenerSpy).toHaveBeenCalledTimes(0)
    expect(subscribeSpy).toHaveBeenCalledTimes(mountSubCalls)
    expect(buildQueriesSpy).toHaveBeenCalledTimes(mountBuildCalls)

    root.unmount()
    expect(media.removeEventListenerSpy).toHaveBeenCalledTimes(mountAddCalls)
  })

  it("preserves merged breakpoint references with 0 matchMedia churn across reordered partial keys while keeping full custom scales order-sensitive", async () => {
    const media = installMediaQueries({
      "(min-width: 32rem)": false,
      "(min-width: 40rem)": false,
    })
    const subscribeSpy = vi.spyOn(mediaQueryStore, "subscribeMediaQuery")
    const buildQueriesSpy = vi.spyOn(responsiveEngine, "buildTransitionQueries")

    let setReversed: ((next: boolean) => void) | null = null
    const observed: Array<{
      readonly bpConfig: ReturnType<typeof useResponsiveBreakpointConfig>
      readonly config: ReturnType<typeof useResponsiveConfig>
    }> = []

    function PartialProbe() {
      const bpConfig = useResponsiveBreakpointConfig()
      const config = useResponsiveConfig()
      const tier = useBreakpointValue({ base: "base", sm: "sm", md: "md" })
      observed.push({ bpConfig, config })
      return <output>{tier}</output>
    }

    function PartialHarness() {
      const [reversed, setReversedState] = useState(false)
      setReversed = setReversedState
      return (
        <ResponsiveProvider
          breakpoints={
            reversed
              ? { md: "40rem", sm: "32rem" }
              : { sm: "32rem", md: "40rem" }
          }
        >
          <PartialProbe />
        </ResponsiveProvider>
      )
    }

    const root = createTestRoot()
    root.render(createElement(PartialHarness))

    const initial = observed[observed.length - 1]!
    const mountAddCalls = media.addEventListenerSpy.mock.calls.length
    const mountSubCalls = subscribeSpy.mock.calls.length
    const mountBuildCalls = buildQueriesSpy.mock.calls.length
    expect(mountAddCalls).toBe(2)

    await act(async () => {
      setReversed?.(true)
    })
    await act(async () => {
      setReversed?.(false)
    })
    const afterReorder = observed[observed.length - 1]!
    expect(afterReorder.bpConfig).toBe(initial.bpConfig)
    expect(afterReorder.bpConfig.breakpoints).toBe(initial.bpConfig.breakpoints)
    expect(afterReorder.bpConfig.overriddenBreakpoints).toBe(
      initial.bpConfig.overriddenBreakpoints,
    )
    expect(afterReorder.config).toBe(initial.config)
    expect(media.addEventListenerSpy).toHaveBeenCalledTimes(mountAddCalls)
    expect(media.removeEventListenerSpy).toHaveBeenCalledTimes(0)
    expect(subscribeSpy).toHaveBeenCalledTimes(mountSubCalls)
    expect(buildQueriesSpy).toHaveBeenCalledTimes(mountBuildCalls)
    root.unmount()

    // Full custom scales remain order-sensitive when key order changes
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    let setCustomReversed: ((next: boolean) => void) | null = null
    const customObserved: Array<
      ReturnType<typeof useResponsiveBreakpointConfig>
    > = []

    function CustomOrderProbe() {
      customObserved.push(useResponsiveBreakpointConfig())
      return null
    }

    function CustomOrderHarness() {
      const [reversed, setReversedState] = useState(false)
      setCustomReversed = setReversedState
      return (
        <ResponsiveProvider
          breakpoints={
            reversed
              ? ({ wide: "80rem", xs: "30rem" } as const)
              : ({ xs: "30rem", wide: "80rem" } as const)
          }
          defaultResponsive="base"
          ssrBreakpoint="base"
        >
          <CustomOrderProbe />
        </ResponsiveProvider>
      )
    }

    const customRoot = createTestRoot()
    customRoot.render(createElement(CustomOrderHarness))
    const initialCustom = customObserved[customObserved.length - 1]!
    expect(Object.keys(initialCustom.breakpoints)).toEqual(["xs", "wide"])

    await act(async () => {
      setCustomReversed?.(true)
    })
    const reorderedCustom = customObserved[customObserved.length - 1]!
    expect(Object.keys(reorderedCustom.breakpoints)).toEqual(["wide", "xs"])
    expect(reorderedCustom).not.toBe(initialCustom)
    expect(warnSpy).toHaveBeenCalled()
    customRoot.unmount()
  })
})
