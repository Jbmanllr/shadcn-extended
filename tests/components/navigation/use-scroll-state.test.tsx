import { useRef, useState, type RefObject } from "react"
import { hydrateRoot, type Root } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page } from "vitest/browser"

import {
  readScrollMetrics,
  subscribeScrollProgress,
  useScrollState,
  type ScrollMetrics,
  type ScrollStateSnapshot,
} from "@/hooks/use-scroll-state"
import {
  nextFrames,
  scrollElementTo,
  scrollWindowTo,
} from "../../setup/browser-helpers"

const activeHydratedRoots: Root[] = []
const activeContainers: HTMLElement[] = []

afterEach(async () => {
  vi.restoreAllMocks()

  while (activeHydratedRoots.length > 0) {
    activeHydratedRoots.pop()?.unmount()
  }
  while (activeContainers.length > 0) {
    activeContainers.pop()?.remove()
  }

  window.scrollTo({ top: 0, behavior: "instant" })
  await nextFrames(2)
})

describe("useScrollState in Chromium", () => {
  it("re-renders React strictly on discrete threshold transitions (zero per-pixel re-renders) and preserves frozen snapshot identity across parent re-renders", async () => {
    const snapshots: Array<ScrollStateSnapshot<"past200", string>> = []

    function ScrollProbe({
      containerRef,
      onSnapshot,
    }: {
      readonly containerRef: RefObject<HTMLDivElement | null>
      readonly onSnapshot: (
        snap: ScrollStateSnapshot<"past200", string>,
      ) => void
    }) {
      const state = useScrollState({
        container: containerRef,
        threshold: { enter: 24, exit: 8 },
        thresholds: { past200: { enter: 200, exit: 160 } },
      })
      onSnapshot(state)

      return (
        <output
          data-testid="discrete-output"
          data-scrolled={String(state.scrolled)}
          data-past200={String(state.thresholds.past200)}
        >
          {`${String(state.scrolled)}:${String(state.thresholds.past200)}`}
        </output>
      )
    }

    function Harness() {
      const boxRef = useRef<HTMLDivElement | null>(null)
      const [tick, setTick] = useState(0)

      return (
        <div>
          <button
            type="button"
            data-testid="bump-parent"
            onClick={() => setTick((n) => n + 1)}
          >
            Bump ({tick})
          </button>
          <ScrollProbe
            containerRef={boxRef}
            onSnapshot={(snap) => snapshots.push(snap)}
          />
          <div
            ref={boxRef}
            data-testid="scroll-box"
            style={{ height: 300, overflowY: "auto" }}
          >
            <div style={{ height: 2000 }} />
          </div>
        </div>
      )
    }

    await render(<Harness />)
    const box = page.getByTestId("scroll-box").element() as HTMLDivElement
    const output = page.getByTestId("discrete-output")

    await expect.element(output).toHaveAttribute("data-scrolled", "false")
    await expect.element(output).toHaveAttribute("data-past200", "false")
    expect(Object.isFrozen(snapshots[snapshots.length - 1])).toBe(true)

    const rendersBeforeScroll = snapshots.length

    // Scroll below enter (24px): zero re-renders.
    await scrollElementTo(box, 10)
    await scrollElementTo(box, 20)
    expect(snapshots.length).toBe(rendersBeforeScroll)

    // Cross enter (24px): exactly 1 discrete transition.
    await scrollElementTo(box, 30)
    await expect.element(output).toHaveAttribute("data-scrolled", "true")
    const rendersAfterScrolled = snapshots.length
    expect(rendersAfterScrolled).toBe(rendersBeforeScroll + 1)

    // Scroll across many intermediate pixels (40..190) and inside hysteresis band (12): ZERO re-renders!
    for (const y of [40, 75, 110, 150, 190, 140, 50, 12]) {
      await scrollElementTo(box, y)
    }
    expect(snapshots.length).toBe(rendersAfterScrolled)
    await expect.element(output).toHaveAttribute("data-scrolled", "true")

    // Cross past200 enter: exactly 1 transition.
    await scrollElementTo(box, 220)
    await expect.element(output).toHaveAttribute("data-past200", "true")
    const rendersAtPast200 = snapshots.length
    expect(rendersAtPast200).toBe(rendersAfterScrolled + 1)

    // Scroll far past 200: ZERO re-renders.
    for (const y of [260, 340, 480, 640]) {
      await scrollElementTo(box, y)
    }
    expect(snapshots.length).toBe(rendersAtPast200)

    // Parent re-render with fresh inline options preserves frozen snapshot reference.
    const snapshotBeforeBump = snapshots[snapshots.length - 1]
    await page.getByTestId("bump-parent").click()
    await expect
      .element(page.getByTestId("bump-parent"))
      .toHaveTextContent("Bump (1)")
    expect(snapshots[snapshots.length - 1]).toBe(snapshotBeforeBump)

    // Scroll back below exit (8px) resets scrolled & past200.
    await scrollElementTo(box, 4)
    await expect.element(output).toHaveAttribute("data-scrolled", "false")
    await expect.element(output).toHaveAttribute("data-past200", "false")
  })

  it("uses pure IntersectionObserver fast-path with zero scroll listeners when only landmarks are active", async () => {
    const scrollListenerTargets: EventTarget[] = []
    const origAddEventListener = EventTarget.prototype.addEventListener
    vi.spyOn(EventTarget.prototype, "addEventListener").mockImplementation(
      function (
        this: EventTarget,
        type: string,
        listener: EventListenerOrEventListenerObject | null,
        options?: boolean | AddEventListenerOptions,
      ) {
        if (type === "scroll") {
          scrollListenerTargets.push(this)
        }
        return origAddEventListener.call(this, type, listener, options)
      },
    )

    function LandmarkOnlyHarness() {
      const boxRef = useRef<HTMLDivElement | null>(null)
      const heroRef = useRef<HTMLElement | null>(null)
      const pricingRef = useRef<HTMLElement | null>(null)
      const footerRef = useRef<HTMLElement | null>(null)

      const state = useScrollState({
        container: boxRef,
        threshold: false,
        landmarks: {
          hero: heroRef,
          pricing: { element: pricingRef, offset: 40 },
          footer: footerRef,
        },
      })

      return (
        <div>
          <output
            data-testid="landmark-output"
            data-hero={state.landmarks.hero}
            data-pricing={state.landmarks.pricing}
            data-footer={state.landmarks.footer}
            data-passed={state.passedLandmarks.join(",")}
            data-active={state.activeLandmark ?? "none"}
          >
            {`${state.landmarks.hero}|${state.landmarks.pricing}|${state.landmarks.footer}`}
          </output>
          <div
            ref={boxRef}
            data-testid="landmark-box"
            style={{ height: 300, overflowY: "auto" }}
          >
            <section ref={heroRef} style={{ height: 320 }}>
              Hero
            </section>
            <section ref={pricingRef} style={{ height: 320 }}>
              Pricing
            </section>
            <section ref={footerRef} style={{ height: 500 }}>
              Footer
            </section>
          </div>
        </div>
      )
    }

    await render(<LandmarkOnlyHarness />)
    const output = page.getByTestId("landmark-output")
    const box = page.getByTestId("landmark-box").element() as HTMLDivElement

    // Assert zero scroll listeners were attached on window or the scroll container!
    expect(
      scrollListenerTargets.filter((t) => t === window || t === box),
    ).toHaveLength(0)

    await expect.element(output).toHaveAttribute("data-hero", "visible")
    await expect.element(output).toHaveAttribute("data-pricing", "upcoming")
    await expect.element(output).toHaveAttribute("data-active", "hero")
    await expect.element(output).toHaveAttribute("data-passed", "")

    // Scroll past hero into pricing
    box.scrollTop = 360
    await expect.element(output).toHaveAttribute("data-hero", "passed")
    await expect.element(output).toHaveAttribute("data-pricing", "visible")
    await expect.element(output).toHaveAttribute("data-passed", "hero")
    await expect.element(output).toHaveAttribute("data-active", "pricing")

    // Scroll past pricing into footer
    box.scrollTop = 720
    await expect.element(output).toHaveAttribute("data-pricing", "passed")
    await expect.element(output).toHaveAttribute("data-footer", "visible")
    await expect.element(output).toHaveAttribute("data-passed", "hero,pricing")
    await expect.element(output).toHaveAttribute("data-active", "footer")

    // Confirm still zero scroll listeners after scrolling.
    expect(
      scrollListenerTargets.filter((t) => t === window || t === box),
    ).toHaveLength(0)
  })

  it("isolates custom overflow-y: auto containers and keeps null / unmounted refs safely idle without falling back to window", async () => {
    const winAddSpy = vi.spyOn(window, "addEventListener")

    function ContainerIsolationHarness() {
      const boxRef = useRef<HTMLDivElement | null>(null)
      const unmountedRef = useRef<HTMLDivElement | null>(null)

      const boxState = useScrollState({ container: boxRef, threshold: 20 })
      const nullState = useScrollState({ container: null, threshold: 20 })
      const unmountedState = useScrollState({
        container: unmountedRef,
        threshold: 20,
      })

      return (
        <div style={{ height: 2200 }}>
          <output
            data-testid="isolation-output"
            data-box={String(boxState.scrolled)}
            data-null={String(nullState.scrolled)}
            data-unmounted={String(unmountedState.scrolled)}
          >
            {`${String(boxState.scrolled)}:${String(nullState.scrolled)}:${String(unmountedState.scrolled)}`}
          </output>
          <div
            ref={boxRef}
            data-testid="custom-container"
            style={{ height: 240, overflowY: "auto" }}
          >
            <div style={{ height: 1200 }} />
          </div>
        </div>
      )
    }

    await render(<ContainerIsolationHarness />)
    const output = page.getByTestId("isolation-output")
    const box = page.getByTestId("custom-container").element() as HTMLDivElement

    // No window scroll listener should be attached by any of the three hooks.
    const windowScrollCalls = winAddSpy.mock.calls.filter(
      ([type]) => type === "scroll",
    )
    expect(windowScrollCalls).toHaveLength(0)

    // Scrolling window leaves all three false.
    await scrollWindowTo(200)
    await expect.element(output).toHaveAttribute("data-box", "false")
    await expect.element(output).toHaveAttribute("data-null", "false")
    await expect.element(output).toHaveAttribute("data-unmounted", "false")

    // Scrolling custom container flips only boxState.
    await scrollElementTo(box, 80)
    await expect.element(output).toHaveAttribute("data-box", "true")
    await expect.element(output).toHaveAttribute("data-null", "false")
    await expect.element(output).toHaveAttribute("data-unmounted", "false")
  })

  it("drives cssVars (with writeY: false deduplication & removeProperty cleanup), onProgress, readScrollMetrics, and subscribeScrollProgress at zero React re-renders", async () => {
    const renders: ScrollStateSnapshot[] = []
    const progressCalls: ScrollMetrics[] = []
    const imperativeCalls: ScrollMetrics[] = []

    function ContinuousHarness({
      containerRef,
      barRef,
    }: {
      readonly containerRef: RefObject<HTMLDivElement | null>
      readonly barRef: RefObject<HTMLDivElement | null>
    }) {
      const state = useScrollState({
        container: containerRef,
        threshold: false,
        range: { start: 0, end: 200 },
        cssVars: {
          element: barRef,
          prefix: "header-scroll",
          writeY: false,
          writeProgress: true,
        },
        onProgress: (metrics) => {
          progressCalls.push(metrics)
        },
      })
      renders.push(state)

      return <div data-testid="continuous-mounted" />
    }

    function Wrapper() {
      const boxRef = useRef<HTMLDivElement | null>(null)
      const barRef = useRef<HTMLDivElement | null>(null)
      const [mounted, setMounted] = useState(true)

      return (
        <div>
          <button
            type="button"
            data-testid="toggle-mount"
            onClick={() => setMounted((v) => !v)}
          >
            Toggle
          </button>
          <div ref={barRef} data-testid="progress-bar" />
          {mounted ? (
            <ContinuousHarness containerRef={boxRef} barRef={barRef} />
          ) : null}
          <div
            ref={boxRef}
            data-testid="continuous-box"
            style={{ height: 300, overflowY: "auto" }}
          >
            <div style={{ height: 1500 }} />
          </div>
        </div>
      )
    }

    await render(<Wrapper />)
    const box = page.getByTestId("continuous-box").element() as HTMLDivElement
    const bar = page.getByTestId("progress-bar").element() as HTMLDivElement

    const unsubImperative = subscribeScrollProgress(
      (metrics) => imperativeCalls.push(metrics),
      { container: box, range: { start: 0, end: 200 } },
    )

    const initialRenderCount = renders.length
    await expect
      .poll(() => bar.style.getPropertyValue("--header-scroll-progress"))
      .toBe("0")
    expect(bar.style.getPropertyValue("--header-scroll-y")).toBe("")

    const setPropSpy = vi.spyOn(bar.style, "setProperty")

    await scrollElementTo(box, 100)
    expect(bar.style.getPropertyValue("--header-scroll-progress")).toBe("0.5")
    expect(progressCalls[progressCalls.length - 1]?.progress).toBe(0.5)
    expect(imperativeCalls[imperativeCalls.length - 1]?.progress).toBe(0.5)
    expect(readScrollMetrics(box, { start: 0, end: 200 }).progress).toBe(0.5)

    // Scroll to end (200) -> writes "1" once.
    await scrollElementTo(box, 200)
    expect(bar.style.getPropertyValue("--header-scroll-progress")).toBe("1")
    const setPropCountAtEnd = setPropSpy.mock.calls.length

    // Scroll past end (300, 500, 800) -> ZERO additional setProperty writes when writeY is false!
    await scrollElementTo(box, 300)
    await scrollElementTo(box, 500)
    await scrollElementTo(box, 800)
    expect(setPropSpy.mock.calls.length).toBe(setPropCountAtEnd)

    // ZERO React re-renders across all continuous scroll frames!
    expect(renders.length).toBe(initialRenderCount)

    // Unmounting hook cleans up --header-scroll-progress via removeProperty.
    await page.getByTestId("toggle-mount").click()
    await nextFrames(2)
    expect(bar.style.getPropertyValue("--header-scroll-progress")).toBe("")

    unsubImperative()
  })

  it("enforces cumulative retraction deadband and locked reset invariants in real Chromium scroll", async () => {
    function RetractHarness() {
      const boxRef = useRef<HTMLDivElement | null>(null)
      const [locked, setLocked] = useState(false)

      const state = useScrollState({
        container: boxRef,
        trackDirection: true,
        directionDeadband: 10,
        retract: {
          threshold: 80,
          revealAtTop: 40,
          hideDelta: 16,
          showDelta: 10,
        },
        locked,
      })

      return (
        <div>
          <button
            type="button"
            data-testid="toggle-lock"
            onClick={() => setLocked((v) => !v)}
          >
            {locked ? "Unlock" : "Lock"}
          </button>
          <output
            data-testid="retract-output"
            data-retracted={String(state.retracted)}
            data-direction={state.direction}
          >
            {`${String(state.retracted)}:${state.direction}`}
          </output>
          <div
            ref={boxRef}
            data-testid="retract-box"
            style={{ height: 300, overflowY: "auto" }}
          >
            <div style={{ height: 2000 }} />
          </div>
        </div>
      )
    }

    await render(<RetractHarness />)
    const output = page.getByTestId("retract-output")
    const box = page.getByTestId("retract-box").element() as HTMLDivElement

    // Scroll down past threshold (80) with delta >= 16 -> retracts.
    await scrollElementTo(box, 120)
    await expect.element(output).toHaveAttribute("data-retracted", "true")
    await expect.element(output).toHaveAttribute("data-direction", "down")

    // Engage Retraction Lock -> immediately reveals.
    await page.getByTestId("toggle-lock").click()
    await expect.element(output).toHaveAttribute("data-retracted", "false")
    await nextFrames(1)

    // Scroll further down while locked -> stays unretracted.
    await scrollElementTo(box, 260)
    await expect.element(output).toHaveAttribute("data-retracted", "false")

    // Release lock -> does NOT retroactively retract; small scroll < hideDelta (10 < 16) stays false.
    await page.getByTestId("toggle-lock").click()
    await expect
      .element(page.getByTestId("toggle-lock"))
      .toHaveTextContent("Lock")
    await nextFrames(1)
    await expect.element(output).toHaveAttribute("data-retracted", "false")
    await scrollElementTo(box, 270)
    await expect.element(output).toHaveAttribute("data-retracted", "false")

    // Fresh additional +8px (total 18 >= 16 after unlock) -> retracts.
    await scrollElementTo(box, 278)
    await expect.element(output).toHaveAttribute("data-retracted", "true")

    // Small upward scroll (-6 < showDelta 10) -> stays retracted.
    await scrollElementTo(box, 272)
    await expect.element(output).toHaveAttribute("data-retracted", "true")

    // Cumulative upward scroll (-6 + -6 = -12 >= 10) -> reveals and flips direction to up.
    await scrollElementTo(box, 266)
    await expect.element(output).toHaveAttribute("data-retracted", "false")
    await expect.element(output).toHaveAttribute("data-direction", "up")
  })

  it("hydrates SSR HTML into a pre-scrolled window cleanly with zero hydration errors and never starts retracted", async () => {
    function HydrationProbe() {
      const state = useScrollState({
        threshold: { enter: 8, exit: 0 },
        thresholds: { deep: 150 },
        trackDirection: true,
        retract: true,
      })

      return (
        <output
          data-testid="hydrated-scroll"
          data-scrolled={String(state.scrolled)}
          data-deep={String(state.thresholds.deep)}
          data-retracted={String(state.retracted)}
          data-direction={state.direction}
        >
          {`${String(state.scrolled)}:${String(state.thresholds.deep)}:${String(state.retracted)}:${state.direction}`}
        </output>
      )
    }

    const ssrHtml = renderToString(<HydrationProbe />)
    expect(ssrHtml).toContain('data-scrolled="false"')
    expect(ssrHtml).toContain('data-deep="false"')
    expect(ssrHtml).toContain('data-retracted="false"')
    expect(ssrHtml).toContain('data-direction="idle"')

    const spacer = document.createElement("div")
    spacer.style.height = "2400px"
    const host = document.createElement("div")
    host.innerHTML = ssrHtml
    spacer.appendChild(host)
    document.body.appendChild(spacer)
    activeContainers.push(spacer)

    // Simulate browser scrollRestoration mid-page BEFORE hydration.
    await scrollWindowTo(320)

    const errorSpy = vi.spyOn(console, "error")
    const warnSpy = vi.spyOn(console, "warn")

    const root = hydrateRoot(host, <HydrationProbe />)
    activeHydratedRoots.push(root)

    const output = page.getByTestId("hydrated-scroll")
    await expect.element(output).toHaveAttribute("data-scrolled", "true")
    await expect.element(output).toHaveAttribute("data-deep", "true")
    await expect.element(output).toHaveAttribute("data-retracted", "false")
    await expect.element(output).toHaveAttribute("data-direction", "idle")

    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()
  })

  it("retracts on the first fast downward flick after an idle reading pause when minVelocity is configured", async () => {
    function PostPauseFlickHarness() {
      const boxRef = useRef<HTMLDivElement | null>(null)
      const state = useScrollState({
        container: boxRef,
        threshold: false,
        retract: {
          threshold: 80,
          revealAtTop: 40,
          hideDelta: 12,
          showDelta: 8,
          minVelocity: 0.5,
        },
      })

      return (
        <div>
          <button
            type="button"
            data-testid="reveal-btn"
            onClick={() => state.reveal()}
          >
            Reveal
          </button>
          <output
            data-testid="flick-output"
            data-retracted={String(state.retracted)}
          >
            {String(state.retracted)}
          </output>
          <div
            ref={boxRef}
            data-testid="flick-box"
            style={{ height: 300, overflowY: "auto" }}
          >
            <div style={{ height: 2000 }} />
          </div>
        </div>
      )
    }

    await render(<PostPauseFlickHarness />)
    const output = page.getByTestId("flick-output")
    const box = page.getByTestId("flick-box").element() as HTMLDivElement

    // Scroll into active zone and reveal so retracted starts false at y = 120.
    await scrollElementTo(box, 120)
    await page.getByTestId("reveal-btn").click()
    await expect.element(output).toHaveAttribute("data-retracted", "false")

    // Pause longer than the idle-gap threshold (> 100ms), then execute a single fast downward flick.
    await new Promise((resolve) => setTimeout(resolve, 180))
    await scrollElementTo(box, 260)
    await expect.element(output).toHaveAttribute("data-retracted", "true")
  })

  it("recomputes window scroll progress immediately when document.body grows under full-height root styling", async () => {
    const prevHtmlHeight = document.documentElement.style.height
    document.documentElement.style.height = "100%"

    const spacer = document.createElement("div")
    spacer.style.height = "1600px"
    document.body.appendChild(spacer)
    activeContainers.push(spacer)

    const progressUpdates: ScrollMetrics[] = []
    let unsub: (() => void) | null = null

    try {
      await scrollWindowTo(200)
      unsub = subscribeScrollProgress((m) => progressUpdates.push(m), {
        immediate: true,
      })

      const initial = progressUpdates.at(-1)
      expect(initial).toBeDefined()
      expect(initial!.y).toBe(200)
      const initialMaxScroll = initial!.maxScroll
      const initialProgress = initial!.progress
      expect(initialMaxScroll).toBeGreaterThan(0)

      // Grow body content while <html> stays height: 100% (no scroll event fired).
      spacer.style.height = "3200px"
      await expect
        .poll(() => progressUpdates.at(-1)?.maxScroll ?? 0)
        .toBeGreaterThan(initialMaxScroll + 1000)

      const updated = progressUpdates.at(-1)!
      expect(updated.y).toBe(200)
      expect(updated.progress).toBeLessThan(initialProgress)
    } finally {
      unsub?.()
      document.documentElement.style.height = prevHtmlHeight
    }
  })
})
