import { createElement } from "react"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  useScrollState,
  type ScrollStateSnapshot,
} from "@/hooks/use-scroll-state"
import {
  createInitialScrollSnapshot,
  createScrollStateController,
  readScrollMetrics,
  subscribeScrollProgress,
  type ScrollMetrics,
} from "@/lib/scroll-state-store"

import {
  createFakeScrollElement,
  createFakeWindow,
  createFakeStyleHost,
  installFakeIntersectionObserver,
} from "./scroll-fixtures"

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("scroll-state-store fundamentals", () => {
  it("returns zeroed metrics and no-op unsubscribe with zero server state when window is undefined", () => {
    expect(typeof window).toBe("undefined")

    const metrics = readScrollMetrics()
    expect(metrics).toEqual({ y: 0, progress: 0, maxScroll: 0, velocity: 0 })
    expect(Object.isFrozen(metrics)).toBe(true)

    const listener = vi.fn()
    const unsubscribe = subscribeScrollProgress(listener)
    unsubscribe()
    expect(listener).not.toHaveBeenCalled()
  })

  it("treats null container and unmounted ref as safely idle without falling back to window", () => {
    const { win } = createFakeWindow({
      scrollY: 400,
      scrollHeight: 2000,
      innerHeight: 800,
    })

    expect(readScrollMetrics(null)).toEqual({
      y: 0,
      progress: 0,
      maxScroll: 0,
      velocity: 0,
    })
    expect(readScrollMetrics({ current: null })).toEqual({
      y: 0,
      progress: 0,
      maxScroll: 0,
      velocity: 0,
    })

    const listenerA = vi.fn()
    const listenerB = vi.fn()
    const unsubA = subscribeScrollProgress(listenerA, { container: null })
    const unsubB = subscribeScrollProgress(listenerB, {
      container: { current: null },
    })

    expect(win.addCalls).toBe(0)
    win.dispatchScroll()
    expect(listenerA).not.toHaveBeenCalled()
    expect(listenerB).not.toHaveBeenCalled()

    unsubA()
    unsubB()
  })

  it("shares one passive scroll listener and coalesces multiple scroll events into one rAF without canceling pending frames", () => {
    const { win, raf } = createFakeWindow({
      scrollY: 0,
      scrollHeight: 2000,
      innerHeight: 800,
    })

    const callsA: ScrollMetrics[] = []
    const callsB: ScrollMetrics[] = []

    const unsubA = subscribeScrollProgress((metrics) => callsA.push(metrics), {
      range: { start: 0, end: 200 },
    })
    const unsubB = subscribeScrollProgress((metrics) => callsB.push(metrics), {
      range: { start: 0, end: 400 },
    })

    expect(win.addCalls).toBe(1)
    expect(win.lastAddOptions).toEqual({ passive: true })

    // Multiple scroll events within one frame coalesce into a single rAF without canceling it.
    win.scrollY = 50
    win.dispatchScroll()
    win.scrollY = 100
    win.dispatchScroll()
    win.scrollY = 150
    win.dispatchScroll()

    expect(raf.scheduledCount).toBe(1)
    expect(raf.canceledCount).toBe(0)
    expect(raf.pendingCount).toBe(1)

    raf.flushNext(100)
    expect(callsA).toHaveLength(1)
    expect(callsB).toHaveLength(1)
    expect(callsA[0]).toMatchObject({ y: 150, progress: 0.75, maxScroll: 1200 })
    expect(callsB[0]).toMatchObject({
      y: 150,
      progress: 0.375,
      maxScroll: 1200,
    })

    unsubA()
    unsubA() // Idempotent
    expect(win.removeCalls).toBe(0)

    win.scrollY = 200
    win.dispatchScroll()
    expect(raf.pendingCount).toBe(1)

    unsubB()
    expect(win.removeCalls).toBe(1)
    expect(win.activeListenerCount).toBe(0)
    expect(raf.canceledCount).toBe(1)
    expect(raf.pendingCount).toBe(0)
  })

  it("unconditionally clamps top and bottom overscroll rubber-banding to [0, maxScroll]", () => {
    const { raf } = createFakeWindow()
    const el = createFakeScrollElement({
      scrollTop: 0,
      scrollHeight: 1500,
      clientHeight: 500,
    })

    const received: ScrollMetrics[] = []
    const unsub = subscribeScrollProgress((metrics) => received.push(metrics), {
      container: el as unknown as HTMLElement,
    })

    // Negative top rubber-band overscroll clamps to 0.
    el.scrollTop = -45
    el.dispatchScroll()
    raf.flushNext(16)
    expect(received[0]).toEqual({
      y: 0,
      progress: 0,
      maxScroll: 1000,
      velocity: 0,
    })

    // Scroll past bottom rubber-band overscroll clamps to maxScroll (1000).
    el.scrollTop = 1080
    el.dispatchScroll()
    raf.flushNext(32)
    expect(received[1]?.y).toBe(1000)
    expect(received[1]?.progress).toBe(1)

    // Bounce back from 1080 to 1020 still clamps to 1000 with velocity === 0 (never negative!).
    el.scrollTop = 1020
    el.dispatchScroll()
    raf.flushNext(48)
    expect(received[2]?.y).toBe(1000)
    expect(received[2]?.velocity).toBe(0)

    unsub()
  })
})

describe("scroll-state-store discrete engine (thresholds, direction, retraction, locked)", () => {
  it("applies hysteresis on primary threshold (default { enter: 8, exit: 0 }) and named thresholds without redundant notifications", () => {
    const { win, raf } = createFakeWindow({
      scrollY: 0,
      scrollHeight: 3000,
      innerHeight: 800,
    })

    const initial = createInitialScrollSnapshot(["hero", "compact"], [])
    const controller = createScrollStateController(initial)
    const onChange = vi.fn()
    const unsubReact = controller.subscribe(onChange)

    controller.sync({
      enabled: true,
      thresholds: {
        hero: { enter: 200, exit: 140 },
        compact: 100,
      },
    })

    expect(controller.getSnapshot().scrolled).toBe(false)
    expect(controller.getSnapshot().thresholds).toEqual({
      hero: false,
      compact: false,
    })
    expect(Object.isFrozen(controller.getSnapshot())).toBe(true)
    expect(Object.isFrozen(controller.getSnapshot().thresholds)).toBe(true)

    const snap0 = controller.getSnapshot()
    win.scrollY = 7
    win.dispatchScroll()
    raf.flushNext(16)
    expect(controller.getSnapshot()).toBe(snap0)
    expect(onChange).toHaveBeenCalledTimes(0)

    win.scrollY = 8
    win.dispatchScroll()
    raf.flushNext(32)
    expect(controller.getSnapshot().scrolled).toBe(true)
    expect(onChange).toHaveBeenCalledTimes(1)

    const snapScrolled = controller.getSnapshot()
    win.scrollY = 4
    win.dispatchScroll()
    raf.flushNext(48)
    expect(controller.getSnapshot()).toBe(snapScrolled)
    expect(onChange).toHaveBeenCalledTimes(1)

    win.scrollY = 0
    win.dispatchScroll()
    raf.flushNext(64)
    expect(controller.getSnapshot().scrolled).toBe(false)
    expect(onChange).toHaveBeenCalledTimes(2)

    win.scrollY = 100
    win.dispatchScroll()
    raf.flushNext(80)
    expect(controller.getSnapshot().scrolled).toBe(true)
    expect(controller.getSnapshot().thresholds).toEqual({
      hero: false,
      compact: true,
    })
    expect(onChange).toHaveBeenCalledTimes(3)

    win.scrollY = 200
    win.dispatchScroll()
    raf.flushNext(96)
    expect(controller.getSnapshot().thresholds).toEqual({
      hero: true,
      compact: true,
    })
    expect(onChange).toHaveBeenCalledTimes(4)

    const snapHero = controller.getSnapshot()
    win.scrollY = 150
    win.dispatchScroll()
    raf.flushNext(112)
    expect(controller.getSnapshot()).toBe(snapHero)
    expect(onChange).toHaveBeenCalledTimes(4)

    win.scrollY = 140
    win.dispatchScroll()
    raf.flushNext(128)
    expect(controller.getSnapshot().thresholds).toEqual({
      hero: false,
      compact: true,
    })
    expect(onChange).toHaveBeenCalledTimes(5)

    win.scrollY = 99
    win.dispatchScroll()
    raf.flushNext(144)
    expect(controller.getSnapshot().thresholds).toEqual({
      hero: false,
      compact: false,
    })
    expect(onChange).toHaveBeenCalledTimes(6)

    unsubReact()
    controller.dispose()
  })

  it("tracks scroll direction with cumulative deadband and resets to idle at y = 0", () => {
    const { win, raf } = createFakeWindow({
      scrollY: 0,
      scrollHeight: 3000,
      innerHeight: 800,
    })

    const controller = createScrollStateController(
      createInitialScrollSnapshot([], []),
    )
    const onChange = vi.fn()
    controller.subscribe(onChange)
    controller.sync({
      enabled: true,
      threshold: false,
      trackDirection: true,
      directionDeadband: 8,
    })

    // Small 120Hz trackpad ticks accumulate: +3, +3 (still < 8 -> idle), +2 (= 8 -> down).
    win.scrollY = 3
    win.dispatchScroll()
    raf.flushNext(16)
    expect(controller.getSnapshot().direction).toBe("idle")

    win.scrollY = 6
    win.dispatchScroll()
    raf.flushNext(32)
    expect(controller.getSnapshot().direction).toBe("idle")

    win.scrollY = 8
    win.dispatchScroll()
    raf.flushNext(48)
    expect(controller.getSnapshot().direction).toBe("down")
    expect(onChange).toHaveBeenCalledTimes(1)

    // Micro-oscillation (-4 then +4) resets accumulator and never flips direction.
    win.scrollY = 4
    win.dispatchScroll()
    raf.flushNext(64)
    win.scrollY = 8
    win.dispatchScroll()
    raf.flushNext(80)
    expect(controller.getSnapshot().direction).toBe("down")
    expect(onChange).toHaveBeenCalledTimes(1)

    // Scroll further down to 100, then accumulate upward -5, -4 (= -9 >= 8 -> up).
    win.scrollY = 100
    win.dispatchScroll()
    raf.flushNext(96)
    expect(controller.getSnapshot().direction).toBe("down")

    win.scrollY = 95
    win.dispatchScroll()
    raf.flushNext(112)
    expect(controller.getSnapshot().direction).toBe("down")

    win.scrollY = 91
    win.dispatchScroll()
    raf.flushNext(128)
    expect(controller.getSnapshot().direction).toBe("up")
    expect(onChange).toHaveBeenCalledTimes(2)

    win.scrollY = 0
    win.dispatchScroll()
    raf.flushNext(144)
    expect(controller.getSnapshot().direction).toBe("idle")
    expect(onChange).toHaveBeenCalledTimes(3)

    controller.dispose()
  })

  it("handles retraction thresholds, cumulative hideDelta/showDelta, revealAtTop, showOnScrollUp, monotonic minVelocity, bottom overscroll, and locked reset invariant", () => {
    const { win, raf } = createFakeWindow({
      scrollY: 0,
      scrollHeight: 2000,
      innerHeight: 800,
    })

    // Spy on Date.now to verify monotonic timestamps are used instead of wall-clock Date.now().
    const dateNowSpy = vi.spyOn(Date, "now")

    const controller = createScrollStateController(
      createInitialScrollSnapshot([], []),
    )
    const onChange = vi.fn()
    controller.subscribe(onChange)
    controller.sync({
      enabled: true,
      threshold: false,
      retract: {
        threshold: 80,
        revealAtTop: 40,
        hideDelta: 12,
        showDelta: 8,
        minVelocity: 0.5, // px/ms
        showOnScrollUp: true,
      },
    })

    // Scroll down to 100 slowly across consecutive frames: 4px per 16ms -> 0.25 px/ms (< 0.5 minVelocity) -> does not retract.
    win.scrollY = 0
    win.dispatchScroll()
    raf.flushNext(1000)

    let t = 1000
    for (let y = 4; y <= 100; y += 4) {
      t += 16
      win.scrollY = y
      win.dispatchScroll()
      raf.flushNext(t)
    }
    expect(controller.getSnapshot().retracted).toBe(false)

    // Scroll down by 16px over 16ms -> 1.0 px/ms (>= 0.5) and delta >= 12 -> retracts!
    win.scrollY = 116
    win.dispatchScroll()
    raf.flushNext(t + 16)
    expect(controller.getSnapshot().retracted).toBe(true)
    expect(dateNowSpy).not.toHaveBeenCalled()

    // Bottom overscroll rubber-band (maxScroll = 1200): scroll to 1250 -> bounce to 1210 -> stays retracted!
    win.scrollY = 1250
    win.dispatchScroll()
    raf.flushNext(2032)
    win.scrollY = 1210
    win.dispatchScroll()
    raf.flushNext(2048)
    expect(controller.getSnapshot().retracted).toBe(true)

    // Scroll up by 6px (< showDelta 8) -> stays retracted.
    win.scrollY = 1194
    win.dispatchScroll()
    raf.flushNext(2064)
    expect(controller.getSnapshot().retracted).toBe(true)

    // Scroll up by 3px more (cumulative 9px >= showDelta 8) -> reveals!
    win.scrollY = 1191
    win.dispatchScroll()
    raf.flushNext(2080)
    expect(controller.getSnapshot().retracted).toBe(false)

    win.scrollY = 1200
    win.dispatchScroll()
    raf.flushNext(2090)
    // Scroll up to 500 and then fast down to 540 to retract cleanly.
    win.scrollY = 500
    win.dispatchScroll()
    raf.flushNext(2106)
    win.scrollY = 540
    win.dispatchScroll()
    raf.flushNext(2122)
    expect(controller.getSnapshot().retracted).toBe(true)

    controller.sync({
      enabled: true,
      threshold: false,
      locked: true,
      retract: {
        threshold: 80,
        revealAtTop: 40,
        hideDelta: 12,
        showDelta: 8,
        minVelocity: 0,
        showOnScrollUp: true,
      },
    })
    expect(controller.getSnapshot().retracted).toBe(false)

    win.scrollY = 640
    win.dispatchScroll()
    raf.flushNext(2138)
    expect(controller.getSnapshot().retracted).toBe(false)

    // Unlocking does NOT retroactively retract; a fresh < hideDelta move (6px) still stays unretracted.
    controller.sync({
      enabled: true,
      threshold: false,
      locked: false,
      retract: {
        threshold: 80,
        revealAtTop: 40,
        hideDelta: 12,
        showDelta: 8,
        minVelocity: 0,
        showOnScrollUp: true,
      },
    })
    expect(controller.getSnapshot().retracted).toBe(false)

    win.scrollY = 646
    win.dispatchScroll()
    raf.flushNext(2154)
    expect(controller.getSnapshot().retracted).toBe(false)

    // Fresh +6px more (total +12px after unlock) retracts.
    win.scrollY = 652
    win.dispatchScroll()
    raf.flushNext(2170)
    expect(controller.getSnapshot().retracted).toBe(true)

    // With showOnScrollUp: false, scrolling up above revealAtTop stays retracted,
    // and reaching y <= revealAtTop (40) forces reveal.
    controller.sync({
      enabled: true,
      threshold: false,
      locked: false,
      retract: {
        threshold: 80,
        revealAtTop: 40,
        hideDelta: 12,
        showDelta: 8,
        minVelocity: 0,
        showOnScrollUp: false,
      },
    })
    win.scrollY = 60
    win.dispatchScroll()
    raf.flushNext(2186)
    expect(controller.getSnapshot().retracted).toBe(true)

    win.scrollY = 40
    win.dispatchScroll()
    raf.flushNext(2202)
    expect(controller.getSnapshot().retracted).toBe(false)

    controller.dispose()
  })

  it("bounds elapsed dt across scroll idle gaps so post-pause fast flicks trigger minVelocity on the first gesture while slow multi-frame scrolling and zero-displacement frames stay accurate", () => {
    const { win, raf } = createFakeWindow({
      scrollY: 0,
      scrollHeight: 2000,
      innerHeight: 800,
    })

    const received: ScrollMetrics[] = []
    const controller = createScrollStateController(
      createInitialScrollSnapshot([], []),
    )
    controller.sync({
      enabled: true,
      threshold: false,
      retract: {
        threshold: 80,
        revealAtTop: 40,
        hideDelta: 12,
        showDelta: 8,
        minVelocity: 0.5, // px/ms
        showOnScrollUp: true,
      },
      onProgress: (metrics) => received.push(metrics),
    })

    expect(received[0]?.velocity).toBe(0)

    // Scroll slowly down to y = 100 across 16ms frames (4px/frame = 0.25 px/ms < 0.5) -> stays revealed.
    let t = 100
    for (let y = 4; y <= 100; y += 4) {
      t += 16
      win.scrollY = y
      win.dispatchScroll()
      raf.flushNext(t)
    }
    expect(controller.getSnapshot().retracted).toBe(false)

    t += 16
    win.dispatchScroll()
    raf.flushNext(t)
    expect(received[received.length - 1]?.velocity).toBe(0)

    // Pause reading for 1500ms, then execute a single fast downward flick of 120px ->
    // bounded dt produces realistic velocity (>= 0.5 px/ms) and retracts on the FIRST gesture!
    t += 1500
    win.scrollY = 220
    win.dispatchScroll()
    raf.flushNext(t)
    expect(received[received.length - 1]?.velocity).toBeGreaterThanOrEqual(5)
    expect(controller.getSnapshot().retracted).toBe(true)

    // Reveal again, pause 1500ms, then scroll slowly (2px/frame over 16ms = 0.125 px/ms < 0.5) -> stays revealed.
    controller.getSnapshot().reveal()
    expect(controller.getSnapshot().retracted).toBe(false)

    t += 1500
    for (let step = 1; step <= 10; step += 1) {
      win.scrollY = 220 + step * 2
      win.dispatchScroll()
      raf.flushNext(t)
      t += 16
    }
    expect(controller.getSnapshot().retracted).toBe(false)

    controller.dispose()
  })
})

describe("scroll-state-store landmarks pooling, pure IO fast-path, cssVars, and SSR", () => {
  it("pools ref-counted IntersectionObservers by (root, rootMargin, threshold) and uses pure IO fast-path with zero scroll listeners and zero rAF", () => {
    const { win, raf } = createFakeWindow({
      scrollY: 0,
      scrollHeight: 3000,
      innerHeight: 800,
    })
    const io = installFakeIntersectionObserver()

    const heroEl = { nodeType: 1, id: "hero" } as unknown as Element
    const pricingEl = { nodeType: 1, id: "pricing" } as unknown as Element
    const footerEl = { nodeType: 1, id: "footer" } as unknown as Element

    const controllerA = createScrollStateController(
      createInitialScrollSnapshot([], ["hero", "pricing", "footer"]),
    )
    const controllerB = createScrollStateController(
      createInitialScrollSnapshot([], ["hero"]),
    )

    // Both controllers observe only landmarks with threshold: false -> pure IO fast-path!
    controllerA.sync({
      enabled: true,
      threshold: false,
      landmarks: {
        hero: { current: heroEl },
        pricing: { element: { current: pricingEl }, offset: 64 },
        footer: { element: footerEl, rootMargin: "-64px 0px 0px 0px" },
      },
    })
    controllerB.sync({
      enabled: true,
      threshold: false,
      landmarks: {
        hero: { current: heroEl },
      },
    })

    // ZERO scroll listeners and ZERO rAF calls!
    expect(win.addCalls).toBe(0)
    expect(raf.scheduledCount).toBe(0)

    // Two pooled observer pairs (primary + companion passed-zone):
    // (null, "0px 0px 0px 0px", 0) for hero (shared by A & B),
    // and (null, "-64px 0px 0px 0px", 0) for pricing & footer!
    expect(io.instances).toHaveLength(4)
    const defaultPool = io.instances.find(
      (i) => i.rootMargin === "0px 0px 0px 0px",
    )!
    const offsetPool = io.instances.find(
      (i) => i.rootMargin === "-64px 0px 0px 0px",
    )!
    expect(defaultPool.observed.size).toBe(1)
    expect(defaultPool.observed.has(heroEl)).toBe(true)
    expect(offsetPool.observed.size).toBe(2)
    expect(offsetPool.observed.has(pricingEl)).toBe(true)
    expect(offsetPool.observed.has(footerEl)).toBe(true)

    // Hero visible -> both controllers see hero: "visible", activeLandmark: "hero", passedLandmarks: [].
    defaultPool.trigger([
      {
        target: heroEl,
        isIntersecting: true,
        boundingClientRect: { top: 0, bottom: 500 },
      },
    ])
    expect(controllerA.getSnapshot().landmarks.hero).toBe("visible")
    expect(controllerA.getSnapshot().activeLandmark).toBe("hero")
    expect(controllerA.getSnapshot().passedLandmarks).toEqual([])
    expect(controllerB.getSnapshot().landmarks.hero).toBe("visible")

    // Hero scrolled past top, pricing visible -> activeLandmark: "pricing", passedLandmarks: ["hero"].
    defaultPool.trigger([
      {
        target: heroEl,
        isIntersecting: false,
        boundingClientRect: { top: -600, bottom: -100 },
      },
    ])
    offsetPool.trigger([
      {
        target: pricingEl,
        isIntersecting: true,
        boundingClientRect: { top: 100, bottom: 600 },
        rootBounds: { top: 64, bottom: 800 },
      },
    ])
    expect(controllerA.getSnapshot().landmarks).toEqual({
      hero: "passed",
      pricing: "visible",
      footer: "upcoming",
    })
    expect(controllerA.getSnapshot().passedLandmarks).toEqual(["hero"])
    expect(controllerA.getSnapshot().activeLandmark).toBe("pricing")

    // Pricing also passes, footer still upcoming -> activeLandmark falls back to last passed ("pricing").
    offsetPool.trigger([
      {
        target: pricingEl,
        isIntersecting: false,
        boundingClientRect: { top: -200, bottom: 40 },
        rootBounds: { top: 64, bottom: 800 },
      },
    ])
    expect(controllerA.getSnapshot().passedLandmarks).toEqual([
      "hero",
      "pricing",
    ])
    expect(controllerA.getSnapshot().activeLandmark).toBe("pricing")

    controllerA.dispose()
    expect(offsetPool.disconnected).toBe(true)
    expect(defaultPool.disconnected).toBe(false)
    expect(defaultPool.observed.has(heroEl)).toBe(true)

    controllerB.dispose()
    expect(defaultPool.disconnected).toBe(true)
  })

  it("writes deduplicated cssVars, performs zero DOM writes past range.end when writeY is false, and cleans up via removeProperty", () => {
    const { win, raf } = createFakeWindow({
      scrollY: 0,
      scrollHeight: 2000,
      innerHeight: 800,
    })
    const host = createFakeStyleHost()
    const controller = createScrollStateController(
      createInitialScrollSnapshot([], []),
    )
    const onChange = vi.fn()
    controller.subscribe(onChange)

    controller.sync({
      enabled: true,
      threshold: false,
      range: { start: 0, end: 200 },
      cssVars: {
        element: { current: host.element },
        prefix: "header-scroll",
        writeY: false,
        writeProgress: true,
      },
    })

    expect(host.props.get("--header-scroll-progress")).toBe("0")
    expect(host.props.has("--header-scroll-y")).toBe(false)
    expect(host.setCalls).toHaveLength(1)
    expect(onChange).toHaveBeenCalledTimes(0)

    win.scrollY = 100
    win.dispatchScroll()
    raf.flushNext(16)
    expect(host.props.get("--header-scroll-progress")).toBe("0.5")
    expect(host.setCalls).toHaveLength(2)

    win.scrollY = 200
    win.dispatchScroll()
    raf.flushNext(32)
    expect(host.props.get("--header-scroll-progress")).toBe("1")
    expect(host.setCalls).toHaveLength(3)

    // Scroll past end (250, 400, 800) -> progress stays "1" -> ZERO additional DOM writes and ZERO React notifications!
    win.scrollY = 250
    win.dispatchScroll()
    raf.flushNext(48)
    win.scrollY = 400
    win.dispatchScroll()
    raf.flushNext(64)
    win.scrollY = 800
    win.dispatchScroll()
    raf.flushNext(80)
    expect(host.setCalls).toHaveLength(3)
    expect(onChange).toHaveBeenCalledTimes(0)

    controller.dispose()
    expect(host.removeCalls).toContain("--header-scroll-progress")
    expect(host.props.size).toBe(0)
  })

  it("syncs scrollRestoration on initial attachment while keeping retracted: false and direction: idle", () => {
    createFakeWindow({
      scrollY: 320,
      scrollHeight: 2000,
      innerHeight: 800,
    })
    const host = createFakeStyleHost()
    const onProgress = vi.fn()
    const controller = createScrollStateController(
      createInitialScrollSnapshot(["pastHero"], []),
    )

    controller.sync({
      enabled: true,
      threshold: { enter: 8, exit: 0 },
      thresholds: { pastHero: 200 },
      trackDirection: true,
      retract: true,
      range: { start: 0, end: 640 },
      cssVars: { element: host.element },
      onProgress,
    })

    const snap = controller.getSnapshot()
    expect(snap.scrolled).toBe(true)
    expect(snap.thresholds.pastHero).toBe(true)
    expect(snap.retracted).toBe(false)
    expect(snap.direction).toBe("idle")
    expect(host.props.get("--scroll-y")).toBe("320px")
    expect(host.props.get("--scroll-progress")).toBe("0.5")
    expect(onProgress).toHaveBeenCalledTimes(1)
    expect(onProgress).toHaveBeenCalledWith({
      y: 320,
      progress: 0.5,
      maxScroll: 1200,
      velocity: 0,
    })

    controller.dispose()
  })

  it("renders deterministically via renderToString on the server with zero mutable server state", () => {
    expect(typeof window).toBe("undefined")

    let captured: ScrollStateSnapshot<"compact", "hero" | "pricing"> | null =
      null

    function Probe() {
      const state = useScrollState({
        thresholds: { compact: 100 },
        landmarks: {
          hero: { current: null },
          pricing: { element: { current: null }, offset: 64 },
        },
        retract: true,
        trackDirection: true,
      })
      captured = state
      return createElement(
        "output",
        {
          "data-scrolled": String(state.scrolled),
          "data-retracted": String(state.retracted),
          "data-direction": state.direction,
          "data-compact": String(state.thresholds.compact),
          "data-hero": state.landmarks.hero,
          "data-pricing": state.landmarks.pricing,
        },
        `${state.scrolled}:${state.retracted}:${state.direction}`,
      )
    }

    const html = renderToString(createElement(Probe))
    expect(html).toContain('data-scrolled="false"')
    expect(html).toContain('data-retracted="false"')
    expect(html).toContain('data-direction="idle"')
    expect(html).toContain('data-compact="false"')
    expect(html).toContain('data-hero="upcoming"')
    expect(html).toContain('data-pricing="upcoming"')
    expect(captured).not.toBeNull()
    expect(Object.isFrozen(captured)).toBe(true)
    expect(Object.isFrozen(captured!.thresholds)).toBe(true)
    expect(Object.isFrozen(captured!.landmarks)).toBe(true)
    expect(Object.isFrozen(captured!.passedLandmarks)).toBe(true)
    expect(captured!.passedLandmarks).toEqual([])
    expect(captured!.activeLandmark).toBeNull()
    expect(typeof captured!.reveal).toBe("function")
    expect(typeof captured!.retract).toBe("function")
    expect(() => captured!.reveal()).not.toThrow()
    expect(() => captured!.retract()).not.toThrow()
  })
})

describe("scroll-state-store pipeline ordering, custom IO roots, and StrictMode remount", () => {
  it("executes strict pipeline order: Read -> Discrete Compute -> Imperative Progress Write -> Notify", () => {
    const { win, raf } = createFakeWindow({
      scrollY: 0,
      scrollHeight: 2000,
      innerHeight: 800,
    })

    const events: string[] = []
    const host = createFakeStyleHost()
    const origSetProperty = host.element.style.setProperty
    host.element.style.setProperty = (name: string, value: string) => {
      events.push(`cssVar:${name}=${value}`)
      origSetProperty(name, value)
    }

    const controller = createScrollStateController(
      createInitialScrollSnapshot([], []),
    )
    controller.subscribe(() => {
      events.push(
        `notify:scrolled=${String(controller.getSnapshot().scrolled)}`,
      )
    })

    controller.sync({
      enabled: true,
      threshold: 20,
      range: { start: 0, end: 100 },
      cssVars: { element: host.element, writeY: false, writeProgress: true },
      onProgress: (metrics) => {
        events.push(`onProgress:y=${metrics.y},p=${metrics.progress}`)
      },
    })

    events.length = 0
    win.scrollY = 50
    win.dispatchScroll()
    raf.flushNext(16)

    // Progress write (cssVars + onProgress) runs BEFORE React notify,
    // and discrete state was already computed before notify.
    expect(events).toEqual([
      "cssVar:--scroll-progress=0.5",
      "onProgress:y=50,p=0.5",
      "notify:scrolled=true",
    ])
    expect(readScrollMetrics().y).toBe(50)

    controller.dispose()
  })

  it("scopes pooled IntersectionObservers per custom container root, delivers cached phase to late joiners, and attaches zero observers for null container", () => {
    createFakeWindow()
    const io = installFakeIntersectionObserver()

    const containerA = createFakeScrollElement() as unknown as HTMLElement
    const containerB = createFakeScrollElement() as unknown as HTMLElement
    const sectionA = { nodeType: 1, id: "sec-a" } as unknown as Element
    const sectionB = { nodeType: 1, id: "sec-b" } as unknown as Element

    const ctrlNull = createScrollStateController(
      createInitialScrollSnapshot([], ["hero"]),
    )
    ctrlNull.sync({
      enabled: true,
      container: null,
      threshold: false,
      landmarks: { hero: sectionA },
    })
    expect(io.instances).toHaveLength(0)

    const ctrlA1 = createScrollStateController(
      createInitialScrollSnapshot([], ["sec"]),
    )
    ctrlA1.sync({
      enabled: true,
      container: containerA,
      threshold: false,
      landmarks: { sec: { element: sectionA, threshold: [0, 0.5] } },
    })

    const ctrlB = createScrollStateController(
      createInitialScrollSnapshot([], ["sec"]),
    )
    ctrlB.sync({
      enabled: true,
      container: containerB,
      threshold: false,
      landmarks: { sec: { element: sectionB, threshold: [0, 0.5] } },
    })

    // Distinct container roots produce distinct pooled observer pairs (primary + companion).
    expect(io.instances).toHaveLength(4)
    expect(io.instances[0]!.root).toBe(containerA)
    expect(io.instances[2]!.root).toBe(containerB)

    // Deliver "passed" to containerA's observer, then attach a late joiner on the same element & pool.
    io.instances[0]!.trigger([
      {
        target: sectionA,
        isIntersecting: false,
        boundingClientRect: { top: -120, bottom: -20 },
      },
    ])
    expect(ctrlA1.getSnapshot().landmarks.sec).toBe("passed")

    const ctrlA2 = createScrollStateController(
      createInitialScrollSnapshot([], ["sec"]),
    )
    ctrlA2.sync({
      enabled: true,
      container: containerA,
      threshold: false,
      landmarks: { sec: { element: sectionA, threshold: [0, 0.5] } },
    })
    // Still only 2 pooled observer pairs (4 instances), and late joiner immediately received cached "passed" phase!
    expect(io.instances).toHaveLength(4)
    expect(ctrlA2.getSnapshot().landmarks.sec).toBe("passed")

    ctrlNull.dispose()
    ctrlA1.dispose()
    expect(io.instances[0]!.disconnected).toBe(false)
    ctrlA2.dispose()
    expect(io.instances[0]!.disconnected).toBe(true)
    expect(io.instances[1]!.disconnected).toBe(true)
    ctrlB.dispose()
    expect(io.instances[2]!.disconnected).toBe(true)
    expect(io.instances[3]!.disconnected).toBe(true)
  })

  it("cleanly tears down and re-attaches across StrictMode dispose -> sync remount cycle", () => {
    const { win, raf } = createFakeWindow({
      scrollY: 0,
      scrollHeight: 2000,
      innerHeight: 800,
    })
    const host = createFakeStyleHost()
    const controller = createScrollStateController(
      createInitialScrollSnapshot([], []),
    )

    const opts = {
      enabled: true,
      threshold: 10,
      range: { start: 0, end: 100 },
      cssVars: { element: host.element },
    }

    controller.sync(opts)
    expect(win.activeListenerCount).toBe(1)
    expect(host.props.get("--scroll-y")).toBe("0px")

    // Simulated StrictMode unmount
    controller.dispose()
    expect(win.activeListenerCount).toBe(0)
    expect(host.props.size).toBe(0)

    // Simulated StrictMode remount
    controller.sync(opts)
    expect(win.activeListenerCount).toBe(1)
    expect(host.props.get("--scroll-y")).toBe("0px")

    win.scrollY = 50
    win.dispatchScroll()
    raf.flushNext(16)
    expect(controller.getSnapshot().scrolled).toBe(true)
    expect(host.props.get("--scroll-y")).toBe("50px")
    expect(host.props.get("--scroll-progress")).toBe("0.5")

    controller.dispose()
    expect(win.activeListenerCount).toBe(0)
    expect(host.props.size).toBe(0)
  })

  it("batches multi-landmark IntersectionObserver updates into a single React notification per controller and avoids torn mid-sync replays", () => {
    const { win } = createFakeWindow({ scrollY: 40, scrollHeight: 2000 })
    const io = installFakeIntersectionObserver()
    const elA = { id: "a" } as unknown as Element
    const elB = { id: "b" } as unknown as Element

    const ctrl = createScrollStateController<never, "a" | "b">(
      createInitialScrollSnapshot([], ["a", "b"]),
    )
    const notifications: Array<{
      readonly scrolled: boolean
      readonly a: string
      readonly b: string
    }> = []
    ctrl.subscribe(() => {
      const snap = ctrl.getSnapshot()
      notifications.push({
        scrolled: snap.scrolled,
        a: snap.landmarks.a,
        b: snap.landmarks.b,
      })
    })

    ctrl.sync({
      enabled: true,
      threshold: false,
      landmarks: { a: elA, b: elB },
    })
    expect(io.instances).toHaveLength(2)
    notifications.length = 0

    // Both landmarks change in the same IntersectionObserver batch -> exactly 1 notification
    io.instances[0]!.trigger([
      {
        target: elA,
        isIntersecting: false,
        boundingClientRect: { top: -100, bottom: -10 },
        rootBounds: { top: 0, bottom: 800 },
      },
      {
        target: elB,
        isIntersecting: true,
        boundingClientRect: { top: 100, bottom: 500 },
        rootBounds: { top: 0, bottom: 800 },
      },
    ])
    expect(notifications).toHaveLength(1)
    expect(notifications[0]).toEqual({
      scrolled: false,
      a: "passed",
      b: "visible",
    })

    // Late joiner syncing into already-observed pooled landmarks + scrolled window ->
    // exactly 1 post-reconciliation notification with both landmarks AND scrolled settled
    win.scrollY = 40
    const lateCtrl = createScrollStateController<never, "a" | "b">(
      createInitialScrollSnapshot([], ["a", "b"]),
    )
    const lateNotifications: Array<{
      readonly scrolled: boolean
      readonly a: string
      readonly b: string
    }> = []
    lateCtrl.subscribe(() => {
      const snap = lateCtrl.getSnapshot()
      lateNotifications.push({
        scrolled: snap.scrolled,
        a: snap.landmarks.a,
        b: snap.landmarks.b,
      })
    })

    lateCtrl.sync({
      enabled: true,
      threshold: 10,
      landmarks: { a: elA, b: elB },
    })

    expect(lateNotifications).toHaveLength(1)
    expect(lateNotifications[0]).toEqual({
      scrolled: true,
      a: "passed",
      b: "visible",
    })

    ctrl.dispose()
    lateCtrl.dispose()
  })

  it("continues flushing consecutive scroll events when requestAnimationFrame is unavailable", () => {
    const { win } = createFakeWindow({ scrollHeight: 2000, innerHeight: 800 })
    const noRafWin = Object.assign(Object.create(null), win, {
      requestAnimationFrame: undefined,
      cancelAnimationFrame: undefined,
    }) as typeof win
    vi.stubGlobal("window", noRafWin)
    vi.stubGlobal("requestAnimationFrame", undefined)
    vi.stubGlobal("cancelAnimationFrame", undefined)

    const ctrl = createScrollStateController<never, never>(
      createInitialScrollSnapshot([], []),
    )
    ctrl.sync({ enabled: true, threshold: { enter: 10, exit: 2 } })
    expect(ctrl.getSnapshot().scrolled).toBe(false)

    noRafWin.scrollY = 25
    noRafWin.dispatchScroll()
    expect(ctrl.getSnapshot().scrolled).toBe(true)

    // Subsequent scroll event must still flush rather than stalling on a stale rafId
    noRafWin.scrollY = 0
    noRafWin.dispatchScroll()
    expect(ctrl.getSnapshot().scrolled).toBe(false)

    ctrl.dispose()
  })

  it("skips queued discrete and pooled landmark notifications when a subscriber is unsubscribed mid-flush", () => {
    const { win, raf } = createFakeWindow({
      scrollY: 0,
      scrollHeight: 2000,
      innerHeight: 800,
    })
    const io = installFakeIntersectionObserver()

    // 1. Progress callback (loop 2) disposes discrete controller B before loop 3 runs.
    const ctrlB1 = createScrollStateController(
      createInitialScrollSnapshot([], []),
    )
    const notifyB1 = vi.fn()
    ctrlB1.subscribe(notifyB1)
    ctrlB1.sync({ enabled: true, threshold: 10 })

    const unsubProgress = subscribeScrollProgress(() => {
      ctrlB1.dispose()
    })

    win.scrollY = 50
    win.dispatchScroll()
    raf.flushNext(16)
    expect(notifyB1).toHaveBeenCalledTimes(0)
    unsubProgress()

    // 2. Discrete controller A's notification (loop 3) disposes discrete controller B before B's notification runs.
    win.scrollY = 0
    const ctrlA2 = createScrollStateController(
      createInitialScrollSnapshot([], []),
    )
    const ctrlB2 = createScrollStateController(
      createInitialScrollSnapshot([], []),
    )
    const notifyB2 = vi.fn()
    ctrlA2.subscribe(() => {
      ctrlB2.dispose()
    })
    ctrlB2.subscribe(notifyB2)
    ctrlA2.sync({ enabled: true, threshold: 10 })
    ctrlB2.sync({ enabled: true, threshold: 10 })

    win.scrollY = 50
    win.dispatchScroll()
    raf.flushNext(32)
    expect(notifyB2).toHaveBeenCalledTimes(0)
    ctrlA2.dispose()

    // 3. Pooled landmark primary & companion IO: controller A's listener disposes controller B mid-flush.
    const el = { nodeType: 1, id: "shared-sec" } as unknown as Element
    const landmarkA = createScrollStateController(
      createInitialScrollSnapshot([], ["sec"]),
    )
    const landmarkB = createScrollStateController(
      createInitialScrollSnapshot([], ["sec"]),
    )
    const notifyLandmarkB = vi.fn()
    landmarkA.subscribe(() => {
      landmarkB.dispose()
    })
    landmarkB.subscribe(notifyLandmarkB)

    landmarkA.sync({ enabled: true, threshold: false, landmarks: { sec: el } })
    landmarkB.sync({ enabled: true, threshold: false, landmarks: { sec: el } })

    const primaryIo = io.instances.find(
      (i) => i.rootMargin === "0px 0px 0px 0px",
    )!
    const companionIo = io.instances.find((i) =>
      i.rootMargin.startsWith("1000000px"),
    )!

    primaryIo.trigger([
      {
        target: el,
        isIntersecting: true,
        boundingClientRect: { top: 100, bottom: 400 },
        rootBounds: { top: 0, bottom: 800 },
      },
    ])
    expect(notifyLandmarkB).toHaveBeenCalledTimes(0)

    // Re-attach landmarkB and verify companion IO mid-flush disposal also skips landmarkB
    landmarkA.dispose()
    const landmarkA2 = createScrollStateController(
      createInitialScrollSnapshot([], ["sec"]),
    )
    const landmarkB2 = createScrollStateController(
      createInitialScrollSnapshot([], ["sec"]),
    )
    const notifyLandmarkB2 = vi.fn()
    landmarkA2.subscribe(() => {
      landmarkB2.dispose()
    })
    landmarkB2.subscribe(notifyLandmarkB2)

    landmarkA2.sync({ enabled: true, threshold: false, landmarks: { sec: el } })
    landmarkB2.sync({ enabled: true, threshold: false, landmarks: { sec: el } })

    const companionIo2 = io.instances
      .filter((i) => !i.disconnected)
      .find((i) => i.rootMargin.startsWith("1000000px"))!
    companionIo2.trigger([
      {
        target: el,
        isIntersecting: true,
        boundingClientRect: { top: -400, bottom: -100 },
        rootBounds: { top: -1000000, bottom: 800 },
      },
    ])
    expect(companionIo.disconnected).toBe(true)
    expect(notifyLandmarkB2).toHaveBeenCalledTimes(0)
    landmarkA2.dispose()
  })

  it("reconciles jump-scrolled landmarks into the [0, offset] band when both pixel offset > 0 and threshold > 0 using W3C-valid rootMargin without scroll listeners", () => {
    const { win, raf } = createFakeWindow({
      scrollY: 0,
      scrollHeight: 4000,
      innerHeight: 500,
    })

    // Spec-faithful W3C IntersectionObserver simulator:
    // - Rejects any rootMargin token that is not strictly <number>px or <number>% (e.g. calc()).
    // - Computes real rootBounds from viewport [0, viewportWidth] x [0, viewportHeight] + rootMargin.
    // - Tracks W3C threshold-bucket transitions across number or number[] thresholds.
    let viewportHeight = 500
    const viewportWidth = 1000
    const rects = new Map<
      Element,
      { top: number; bottom: number; left?: number; right?: number }
    >()
    const marginTokenRe = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:px|%)$/i

    function parseSpecMargin(token: string, referenceSize: number): number {
      if (!marginTokenRe.test(token)) {
        throw new SyntaxError(
          `rootMargin must be specified in pixels or percent: ${token}`,
        )
      }
      if (token.toLowerCase().endsWith("px")) {
        return Number.parseFloat(token.slice(0, -2))
      }
      return (Number.parseFloat(token.slice(0, -1)) / 100) * referenceSize
    }

    interface SpecObserverInstance {
      readonly rootMargin: string
      readonly thresholds: readonly number[]
      evaluateAll(initial?: boolean): void
    }
    const specObservers: SpecObserverInstance[] = []

    class SpecIntersectionObserver {
      readonly rootMargin: string
      readonly thresholds: readonly number[]
      private readonly callback: IntersectionObserverCallback
      private readonly targets = new Map<Element, number | null>()
      private readonly topToken: string
      private readonly rightToken: string
      private readonly bottomToken: string
      private readonly leftToken: string

      constructor(
        callback: IntersectionObserverCallback,
        options?: IntersectionObserverInit,
      ) {
        this.callback = callback
        this.rootMargin = options?.rootMargin ?? "0px 0px 0px 0px"
        const rawTokens = this.rootMargin.trim().split(/\s+/)
        for (const token of rawTokens) {
          parseSpecMargin(token, viewportHeight)
        }
        const [top = "0px", right = top, bottom = top, left = right] = rawTokens
        this.topToken = top
        this.rightToken = right
        this.bottomToken = bottom
        this.leftToken = left
        const rawThreshold = options?.threshold ?? 0
        const unsorted = Array.isArray(rawThreshold)
          ? [...rawThreshold]
          : [rawThreshold]
        this.thresholds =
          unsorted.length > 0 ? unsorted.sort((a, b) => a - b) : [0]
        specObservers.push(this)
      }

      observe(target: Element): void {
        this.targets.set(target, null)
      }

      unobserve(target: Element): void {
        this.targets.delete(target)
      }

      disconnect(): void {
        this.targets.clear()
      }

      takeRecords(): IntersectionObserverEntry[] {
        return []
      }

      evaluateAll(initial = false): void {
        const rootTop = 0 - parseSpecMargin(this.topToken, viewportHeight)
        const rootBottom =
          viewportHeight + parseSpecMargin(this.bottomToken, viewportHeight)
        const rootLeft = 0 - parseSpecMargin(this.leftToken, viewportWidth)
        const rootRight =
          viewportWidth + parseSpecMargin(this.rightToken, viewportWidth)
        const minThreshold = this.thresholds[0] ?? 0
        const entries: IntersectionObserverEntry[] = []

        for (const [target, prevBucket] of this.targets.entries()) {
          const rect = rects.get(target)
          if (rect === undefined) continue
          const left = rect.left ?? 0
          const right = rect.right ?? viewportWidth
          const height = Math.max(0, rect.bottom - rect.top)
          const width = Math.max(0, right - left)
          const touches =
            rect.bottom >= rootTop &&
            rect.top <= rootBottom &&
            right >= rootLeft &&
            left <= rootRight
          const vOverlap = Math.max(
            0,
            Math.min(rect.bottom, rootBottom) - Math.max(rect.top, rootTop),
          )
          const hOverlap = Math.max(
            0,
            Math.min(right, rootRight) - Math.max(left, rootLeft),
          )
          const area = height * width
          const ratio = !touches
            ? 0
            : area > 0
              ? (vOverlap * hOverlap) / area
              : 1
          const intersecting =
            minThreshold === 0 ? touches : touches && ratio >= minThreshold
          let bucket = 0
          if (intersecting) {
            for (const threshold of this.thresholds) {
              if (threshold === 0 ? touches : ratio >= threshold) {
                bucket += 1
              }
            }
          }

          if (initial || prevBucket === null || prevBucket !== bucket) {
            this.targets.set(target, bucket)
            entries.push({
              target,
              isIntersecting: intersecting,
              intersectionRatio: ratio,
              boundingClientRect: {
                top: rect.top,
                bottom: rect.bottom,
                left,
                right,
                width,
                height,
              } as DOMRectReadOnly,
              rootBounds: {
                top: rootTop,
                bottom: rootBottom,
                left: rootLeft,
                right: rootRight,
                width: rootRight - rootLeft,
                height: rootBottom - rootTop,
              } as DOMRectReadOnly,
            } as unknown as IntersectionObserverEntry)
          }
        }

        if (entries.length > 0) {
          this.callback(entries, this as unknown as IntersectionObserver)
        }
      }
    }

    vi.stubGlobal("IntersectionObserver", SpecIntersectionObserver)

    const flushObservers = (initial = false) => {
      for (const obs of specObservers) {
        obs.evaluateAll(initial)
      }
    }

    const offsetThresholdEl = { nodeType: 1, id: "sec-a" } as unknown as Element
    const multiThresholdEl = { nodeType: 1, id: "sec-b" } as unknown as Element
    const positiveMarginEl = { nodeType: 1, id: "sec-c" } as unknown as Element
    const tallSectionEl = { nodeType: 1, id: "sec-tall" } as unknown as Element
    const horizMarginEl = { nodeType: 1, id: "sec-horiz" } as unknown as Element
    rects.set(offsetThresholdEl, { top: 600, bottom: 640 })
    rects.set(multiThresholdEl, { top: 600, bottom: 640 })
    rects.set(positiveMarginEl, { top: 600, bottom: 640 })
    rects.set(tallSectionEl, { top: 600, bottom: 1600 })
    rects.set(horizMarginEl, { top: 600, bottom: 800, left: 0, right: 1000 })

    const ctrl = createScrollStateController<
      never,
      "secA" | "secB" | "secC" | "tall" | "horiz"
    >(
      createInitialScrollSnapshot(
        [],
        ["secA", "secB", "secC", "tall", "horiz"],
      ),
    )

    ctrl.sync({
      enabled: true,
      threshold: false,
      landmarks: {
        secA: { element: offsetThresholdEl, offset: 64, threshold: 0.5 },
        secB: {
          element: multiThresholdEl,
          offset: 64,
          threshold: [0.25, 0.75],
        },
        secC: {
          element: positiveMarginEl,
          rootMargin: "64px 0px 0px 0px",
          threshold: 0.5,
        },
        tall: { element: tallSectionEl, offset: 64, threshold: 0.5 },
        horiz: {
          element: horizMarginEl,
          rootMargin: "-64px -50px 0px -50px",
          threshold: 0.5,
        },
      },
    })

    // ADR-0010 pure IO fast-path preserved: zero scroll listeners and zero rAF calls.
    expect(win.addCalls).toBe(0)
    expect(raf.scheduledCount).toBe(0)

    // Initial delivery: all below viewport -> "upcoming".
    flushObservers(true)
    expect(ctrl.getSnapshot().landmarks).toEqual({
      secA: "upcoming",
      secB: "upcoming",
      secC: "upcoming",
      tall: "upcoming",
      horiz: "upcoming",
    })

    // Scroll partially into bottom edge (< threshold) -> still "upcoming".
    rects.set(offsetThresholdEl, { top: 490, bottom: 530 })
    flushObservers()
    expect(ctrl.getSnapshot().landmarks.secA).toBe("upcoming")

    // Fast jump directly into the [0, 64] band ([10, 50], strictly above effectiveRootTop = 64) -> MUST transition to "passed"!
    rects.set(offsetThresholdEl, { top: 10, bottom: 50 })
    rects.set(multiThresholdEl, { top: 10, bottom: 50 })
    rects.set(positiveMarginEl, { top: -120, bottom: -80 })
    flushObservers()
    expect(ctrl.getSnapshot().landmarks).toMatchObject({
      secA: "passed",
      secB: "passed",
      secC: "passed",
    })

    // Fast jump back to below viewport -> MUST transition back to "upcoming"!
    rects.set(offsetThresholdEl, { top: 600, bottom: 640 })
    rects.set(multiThresholdEl, { top: 600, bottom: 640 })
    rects.set(positiveMarginEl, { top: 600, bottom: 640 })
    flushObservers()
    expect(ctrl.getSnapshot().landmarks).toMatchObject({
      secA: "upcoming",
      secB: "upcoming",
      secC: "upcoming",
    })

    // (a) Straddling "passed" ([-40, 160], h = 200: 96/200 = 0.48 < 0.5) jumping directly to top ([600, 800]):
    //     companion (mode: "below") must fire on threshold 1 and recover from "passed" -> "upcoming".
    rects.set(offsetThresholdEl, { top: 100, bottom: 300 })
    flushObservers()
    expect(ctrl.getSnapshot().landmarks.secA).toBe("visible")
    rects.set(offsetThresholdEl, { top: -40, bottom: 160 })
    flushObservers()
    expect(ctrl.getSnapshot().landmarks.secA).toBe("passed")
    rects.set(offsetThresholdEl, { top: 600, bottom: 800 })
    flushObservers()
    expect(ctrl.getSnapshot().landmarks.secA).toBe("upcoming")

    // (b) Smooth tall-section (h = 1000, offset = 64, threshold = 0.5) scrolling down past viewport
    //     and smoothly back up without ever reaching primary threshold 0.5 (436/1000 < 0.5):
    //     companion threshold 1 fires the instant top >= effectiveRootTop (64) -> "upcoming".
    rects.set(tallSectionEl, { top: -400, bottom: 600 })
    flushObservers()
    rects.set(tallSectionEl, { top: -1100, bottom: -100 })
    flushObservers()
    expect(ctrl.getSnapshot().landmarks.tall).toBe("passed")
    rects.set(tallSectionEl, { top: -900, bottom: 100 })
    flushObservers()
    expect(ctrl.getSnapshot().landmarks.tall).toBe("passed")
    rects.set(tallSectionEl, { top: -200, bottom: 800 })
    flushObservers()
    expect(ctrl.getSnapshot().landmarks.tall).toBe("passed")
    rects.set(tallSectionEl, { top: 64, bottom: 1064 })
    flushObservers()
    expect(ctrl.getSnapshot().landmarks.tall).toBe("upcoming")

    // (c) Negative horizontal rootMargin (-64px -50px 0px -50px) must not cap companion
    //     intersectionRatio < 1 or block upward recovery from straddling "passed" -> "upcoming".
    rects.set(horizMarginEl, { top: 100, bottom: 300, left: 0, right: 1000 })
    flushObservers()
    expect(ctrl.getSnapshot().landmarks.horiz).toBe("visible")
    rects.set(horizMarginEl, { top: -40, bottom: 160, left: 0, right: 1000 })
    flushObservers()
    expect(ctrl.getSnapshot().landmarks.horiz).toBe("passed")
    rects.set(horizMarginEl, { top: 600, bottom: 800, left: 0, right: 1000 })
    flushObservers()
    expect(ctrl.getSnapshot().landmarks.horiz).toBe("upcoming")

    // After dynamic viewport height resize (500 -> 900), jumping into [10, 50] still transitions to "passed" without observer drift.
    viewportHeight = 900
    rects.set(offsetThresholdEl, { top: 10, bottom: 50 })
    flushObservers()
    expect(ctrl.getSnapshot().landmarks.secA).toBe("passed")

    ctrl.dispose()
  })

  it("resets stale landmark phases across dispose() -> sync() remounts when binding a new element or scroll container while atomically applying pooled cache", () => {
    createFakeWindow({ scrollY: 0, scrollHeight: 2000, innerHeight: 800 })
    const io = installFakeIntersectionObserver()

    const el1 = { nodeType: 1, id: "hero-1" } as unknown as Element
    const el2 = { nodeType: 1, id: "hero-2" } as unknown as Element
    const el3 = { nodeType: 1, id: "hero-3" } as unknown as Element
    const customRoot = createFakeScrollElement() as unknown as HTMLElement

    // Pre-populate el3 as "visible" in the shared viewport pool via another controller.
    const otherCtrl = createScrollStateController(
      createInitialScrollSnapshot([], ["other"]),
    )
    otherCtrl.sync({
      enabled: true,
      threshold: false,
      landmarks: { other: el3 },
    })

    const ctrl = createScrollStateController<never, "hero">(
      createInitialScrollSnapshot([], ["hero"]),
    )
    const phases: string[] = []
    ctrl.subscribe(() => {
      phases.push(ctrl.getSnapshot().landmarks.hero)
    })

    ctrl.sync({
      enabled: true,
      threshold: false,
      landmarks: { hero: el1 },
    })

    const primaryIo = io.instances.find(
      (i) => i.root === null && i.rootMargin === "0px 0px 0px 0px",
    )!
    primaryIo.trigger([
      {
        target: el1,
        isIntersecting: false,
        boundingClientRect: { top: -200, bottom: -100 },
        rootBounds: { top: 0, bottom: 800 },
      },
      {
        target: el3,
        isIntersecting: true,
        boundingClientRect: { top: 100, bottom: 300 },
        rootBounds: { top: 0, bottom: 800 },
      },
    ])
    expect(ctrl.getSnapshot().landmarks.hero).toBe("passed")
    expect(ctrl.getSnapshot().passedLandmarks).toEqual(["hero"])
    expect(ctrl.getSnapshot().activeLandmark).toBe("hero")

    // 1. dispose() -> sync() with a brand-new element el2 must reset stale "passed" to "upcoming" immediately.
    phases.length = 0
    ctrl.dispose()
    ctrl.sync({
      enabled: true,
      threshold: false,
      landmarks: { hero: el2 },
    })
    expect(ctrl.getSnapshot().landmarks.hero).toBe("upcoming")
    expect(ctrl.getSnapshot().passedLandmarks).toEqual([])
    expect(ctrl.getSnapshot().activeLandmark).toBeNull()
    expect(phases).toEqual(["upcoming"])

    // 2. Mark el2 "passed", dispose(), then sync() with already-pooled el3 ("visible") -> atomic single notification.
    primaryIo.trigger([
      {
        target: el2,
        isIntersecting: false,
        boundingClientRect: { top: -300, bottom: -200 },
        rootBounds: { top: 0, bottom: 800 },
      },
    ])
    expect(ctrl.getSnapshot().landmarks.hero).toBe("passed")
    phases.length = 0
    ctrl.dispose()
    ctrl.sync({
      enabled: true,
      threshold: false,
      landmarks: { hero: el3 },
    })
    expect(ctrl.getSnapshot().landmarks.hero).toBe("visible")
    expect(phases).toEqual(["visible"])

    // 3. dispose() -> sync() with a different scroll container resets stale "visible" to "upcoming".
    phases.length = 0
    ctrl.dispose()
    ctrl.sync({
      enabled: true,
      container: customRoot,
      threshold: false,
      landmarks: { hero: el3 },
    })
    expect(ctrl.getSnapshot().landmarks.hero).toBe("upcoming")
    expect(phases).toEqual(["upcoming"])

    ctrl.dispose()
    otherCtrl.dispose()
  })
})
