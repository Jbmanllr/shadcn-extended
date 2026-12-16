// @vitest-environment jsdom
import { act, createElement, useState, type ReactNode } from "react"
import { describe, expect, it, vi } from "vitest"

import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import { ByInput } from "@/components/ui/shadcn-extended/by-input"
import { useBreakpointValue } from "@/hooks/use-responsive-surface"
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
})
