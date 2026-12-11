import { afterEach, describe, expect, it, vi } from "vitest"

import {
  isWindowScrollContainer,
  resolveScrollContainer,
} from "@/hooks/use-scroll-state"
import {
  createInitialScrollSnapshot,
  createScrollStateController,
  subscribeScrollProgress,
  type ScrollMetrics,
} from "@/lib/scroll-state-store"

function createFakeScrollElement(initial?: {
  scrollTop?: number
  scrollHeight?: number
  clientHeight?: number
}) {
  const listeners = new Set<EventListener>()
  return {
    scrollTop: initial?.scrollTop ?? 0,
    scrollHeight: initial?.scrollHeight ?? 2000,
    clientHeight: initial?.clientHeight ?? 800,
    addEventListener(type: string, listener: EventListener) {
      if (type === "scroll") {
        listeners.add(listener)
      }
    },
    removeEventListener(type: string, listener: EventListener) {
      if (type === "scroll") {
        listeners.delete(listener)
      }
    },
    dispatchScroll() {
      const event = { type: "scroll" } as Event
      for (const listener of [...listeners]) {
        listener(event)
      }
    },
  }
}

function createFakeWindow(initial?: {
  scrollY?: number
  scrollHeight?: number
  innerHeight?: number
}) {
  const listeners = new Set<EventListener>()
  let nextRafId = 1
  const rafQueue = new Map<number, FrameRequestCallback>()
  let currentNow = 0

  const documentElement = {
    scrollHeight: initial?.scrollHeight ?? 2000,
    clientHeight: initial?.innerHeight ?? 800,
    scrollTop: initial?.scrollY ?? 0,
  }

  const fakeWindow = {
    scrollY: initial?.scrollY ?? 0,
    innerHeight: initial?.innerHeight ?? 800,
    document: { documentElement },
    addEventListener(type: string, listener: EventListener) {
      if (type === "scroll") {
        listeners.add(listener)
      }
    },
    removeEventListener(type: string, listener: EventListener) {
      if (type === "scroll") {
        listeners.delete(listener)
      }
    },
    dispatchScroll() {
      const event = { type: "scroll" } as Event
      for (const listener of [...listeners]) {
        listener(event)
      }
    },
    requestAnimationFrame(cb: FrameRequestCallback): number {
      const id = nextRafId++
      rafQueue.set(id, cb)
      return id
    },
    cancelAnimationFrame(id: number): void {
      rafQueue.delete(id)
    },
  }

  const raf = {
    flushNext(timestamp: number) {
      currentNow = timestamp
      const first = rafQueue.entries().next()
      if (first.done) {
        return
      }
      const [id, cb] = first.value
      rafQueue.delete(id)
      cb(timestamp)
    },
  }

  vi.stubGlobal("window", fakeWindow)
  vi.stubGlobal("document", fakeWindow.document)
  vi.stubGlobal("requestAnimationFrame", fakeWindow.requestAnimationFrame)
  vi.stubGlobal("cancelAnimationFrame", fakeWindow.cancelAnimationFrame)
  vi.stubGlobal("performance", { now: () => currentNow })

  return { win: fakeWindow, raf }
}

function createFakeStyleHost() {
  const props = new Map<string, string>()
  const setCalls: Array<[string, string]> = []

  const element = {
    nodeType: 1,
    style: {
      setProperty(name: string, value: string) {
        props.set(name, value)
        setCalls.push([name, value])
      },
      removeProperty(name: string) {
        props.delete(name)
        return ""
      },
      getPropertyValue(name: string) {
        return props.get(name) ?? ""
      },
    },
  }

  return {
    element: element as unknown as HTMLElement,
    props,
    setCalls,
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("scroll-state-store imperative reveal() and retract()", () => {
  it("binds stable reveal() and retract() on the initial client snapshot at y = 0 before any scroll event, clears retractAccum on reveal(), and preserves referential identity", () => {
    const { win, raf } = createFakeWindow({
      scrollY: 0,
      scrollHeight: 2000,
      innerHeight: 800,
    })

    const initial = createInitialScrollSnapshot([], [])
    expect(typeof initial.reveal).toBe("function")
    expect(typeof initial.retract).toBe("function")

    const controller = createScrollStateController(initial)
    const onChange = vi.fn()
    controller.subscribe(onChange)

    controller.sync({
      enabled: true,
      threshold: { enter: 8, exit: 0 },
      retract: {
        threshold: 80,
        revealAtTop: 40,
        hideDelta: 12,
        showDelta: 8,
        minVelocity: 0,
        showOnScrollUp: true,
      },
    })

    // Initial client snapshot at y = 0 has bound methods distinct from SSR no-ops before any scroll event.
    const snap0 = controller.getSnapshot()
    expect(snap0.scrolled).toBe(false)
    expect(snap0.retracted).toBe(false)
    expect(snap0.reveal).not.toBe(initial.reveal)
    expect(snap0.retract).not.toBe(initial.retract)
    expect(onChange).toHaveBeenCalledTimes(0)

    // Immediate y = 0 retract() works before any scroll event occurs.
    snap0.retract()
    const snap1 = controller.getSnapshot()
    expect(snap1.retracted).toBe(true)
    expect(snap1.reveal).toBe(snap0.reveal)
    expect(snap1.retract).toBe(snap0.retract)
    expect(onChange).toHaveBeenCalledTimes(1)

    // Calling retract() when already retracted does not redundantly notify.
    snap1.retract()
    expect(controller.getSnapshot()).toBe(snap1)
    expect(onChange).toHaveBeenCalledTimes(1)

    // Calling reveal() transitions retracted true -> false and notifies once.
    snap1.reveal()
    const snap2 = controller.getSnapshot()
    expect(snap2.retracted).toBe(false)
    expect(snap2.reveal).toBe(snap0.reveal)
    expect(snap2.retract).toBe(snap0.retract)
    expect(onChange).toHaveBeenCalledTimes(2)

    // Calling reveal() while already false does NOT notify subscribers.
    snap2.reveal()
    expect(controller.getSnapshot()).toBe(snap2)
    expect(onChange).toHaveBeenCalledTimes(2)

    // Scroll into active retraction band and accumulate partial downward delta (+6 < hideDelta 12).
    win.scrollY = 100
    win.dispatchScroll()
    raf.flushNext(16)
    expect(controller.getSnapshot().scrolled).toBe(true)
    expect(controller.getSnapshot().retracted).toBe(true)

    // Reveal via snapshot method, then verify referential identity across scroll transitions.
    const snapScrolled = controller.getSnapshot()
    expect(snapScrolled.reveal).toBe(snap0.reveal)
    expect(snapScrolled.retract).toBe(snap0.retract)
    snapScrolled.reveal()
    expect(controller.getSnapshot().retracted).toBe(false)
    const callsAfterReveal = onChange.mock.calls.length

    // Partial downward scroll (+6 < 12), then reveal() resets retractAccum without notifying.
    win.scrollY = 106
    win.dispatchScroll()
    raf.flushNext(32)
    expect(controller.getSnapshot().retracted).toBe(false)

    controller.getSnapshot().reveal()
    expect(onChange).toHaveBeenCalledTimes(callsAfterReveal)

    // Another +6px downward scroll must NOT retract because reveal() cleared retractAccum to 0.
    win.scrollY = 112
    win.dispatchScroll()
    raf.flushNext(48)
    expect(controller.getSnapshot().retracted).toBe(false)

    // Reaching full fresh hideDelta (+6px more = 12px since reveal()) retracts.
    win.scrollY = 118
    win.dispatchScroll()
    raf.flushNext(64)
    expect(controller.getSnapshot().retracted).toBe(true)

    controller.dispose()
  })

  it("guards retract() against locked, disabled, retract-off, null-container, and disposed configurations", () => {
    createFakeWindow({
      scrollY: 0,
      scrollHeight: 2000,
      innerHeight: 800,
    })

    const controller = createScrollStateController(
      createInitialScrollSnapshot([], []),
    )
    const onChange = vi.fn()
    controller.subscribe(onChange)

    // Before sync (retractConfig === null)
    controller.getSnapshot().retract()
    expect(controller.getSnapshot().retracted).toBe(false)
    expect(onChange).toHaveBeenCalledTimes(0)

    // retract: false
    controller.sync({ enabled: true, retract: false })
    controller.getSnapshot().retract()
    expect(controller.getSnapshot().retracted).toBe(false)
    expect(onChange).toHaveBeenCalledTimes(0)

    // locked: true with retract: true
    controller.sync({ enabled: true, retract: true, locked: true })
    controller.getSnapshot().retract()
    expect(controller.getSnapshot().retracted).toBe(false)
    expect(onChange).toHaveBeenCalledTimes(0)

    // enabled: false with retract: true
    controller.sync({ enabled: false, retract: true, locked: false })
    controller.getSnapshot().retract()
    expect(controller.getSnapshot().retracted).toBe(false)
    expect(onChange).toHaveBeenCalledTimes(0)

    // container: null with retract: true
    controller.sync({
      enabled: true,
      container: null,
      retract: true,
      locked: false,
    })
    controller.getSnapshot().retract()
    expect(controller.getSnapshot().retracted).toBe(false)
    expect(onChange).toHaveBeenCalledTimes(0)

    // Enabled + unlocked + retract: true -> works, then after dispose() retract() is guarded.
    controller.sync({ enabled: true, retract: true, locked: false })
    controller.getSnapshot().retract()
    expect(controller.getSnapshot().retracted).toBe(true)
    expect(onChange).toHaveBeenCalledTimes(1)

    controller.getSnapshot().reveal()
    expect(controller.getSnapshot().retracted).toBe(false)
    expect(onChange).toHaveBeenCalledTimes(2)

    controller.dispose()
    controller.getSnapshot().retract()
    expect(controller.getSnapshot().retracted).toBe(false)
    expect(onChange).toHaveBeenCalledTimes(2)
  })

  it("observes all direct children of a multi-section custom scroll container for progress ResizeObserver updates and exports canonical container helpers", () => {
    const { win } = createFakeWindow()
    const observed: unknown[] = []
    class FakeResizeObserver {
      readonly callback: ResizeObserverCallback
      constructor(cb: ResizeObserverCallback) {
        this.callback = cb
      }
      observe(target: Element) {
        observed.push(target)
      }
      unobserve() {}
      disconnect() {}
    }
    vi.stubGlobal("ResizeObserver", FakeResizeObserver)

    const childA = { id: "section-a" } as unknown as Element
    const childB = { id: "section-b" } as unknown as Element
    const containerEl = Object.assign(
      createFakeScrollElement({ scrollHeight: 1600, clientHeight: 400 }),
      {
        firstElementChild: childA,
        children: [childA, childB],
      },
    ) as unknown as HTMLElement

    expect(isWindowScrollContainer(undefined)).toBe(true)
    expect(isWindowScrollContainer(win as unknown as Window)).toBe(true)
    expect(isWindowScrollContainer(containerEl)).toBe(false)
    expect(resolveScrollContainer(undefined)).toBe(win)
    expect(resolveScrollContainer(null)).toBeNull()
    expect(resolveScrollContainer({ current: containerEl })).toBe(containerEl)
    expect(resolveScrollContainer({ current: null })).toBeNull()

    const unsubscribe = subscribeScrollProgress(vi.fn(), {
      container: containerEl,
    })
    expect(observed).toContain(containerEl)
    expect(observed).toContain(childA)
    expect(observed).toContain(childB)
    unsubscribe()
  })

  it("keeps ScrollStateController.sync fast-path active when landmarks refs are unchanged while still detecting late ref mounts", () => {
    createFakeWindow()
    let observeCalls = 0
    let unobserveCalls = 0
    class CountingIntersectionObserver {
      readonly callback: IntersectionObserverCallback
      constructor(cb: IntersectionObserverCallback) {
        this.callback = cb
      }
      observe() {
        observeCalls += 1
      }
      unobserve() {
        unobserveCalls += 1
      }
      disconnect() {}
    }
    vi.stubGlobal("IntersectionObserver", CountingIntersectionObserver)

    const heroRef: { current: Element | null } = { current: null }
    const landmarks = { hero: heroRef } as const
    const controller = createScrollStateController(
      createInitialScrollSnapshot([], ["hero"]),
    )

    // Initial sync with unmounted ref: no observer yet.
    controller.sync({ enabled: true, landmarks })
    expect(observeCalls).toBe(0)

    // Repeat sync while still null -> fast-path skips without errors.
    controller.sync({ enabled: true, landmarks })
    expect(observeCalls).toBe(0)

    // Late ref mount with the SAME landmarks object identity -> must detect and observe (primary + companion).
    const heroEl = {
      getBoundingClientRect: () => ({ top: 200, bottom: 400 }),
    } as unknown as Element
    heroRef.current = heroEl
    controller.sync({ enabled: true, landmarks })
    expect(observeCalls).toBe(2)

    // Repeat sync with unchanged mounted element -> fast-path skips re-observing.
    controller.sync({ enabled: true, landmarks })
    expect(observeCalls).toBe(2)
    expect(unobserveCalls).toBe(0)

    // Unmount ref -> must detect and unobserve.
    heroRef.current = null
    controller.sync({ enabled: true, landmarks })
    expect(unobserveCalls).toBe(2)

    // In-place key mutation on the same landmarks object -> must detect added & deleted keys.
    const mutableLandmarks = landmarks as Record<
      string,
      { current: Element | null }
    >
    const footerEl = {
      getBoundingClientRect: () => ({ top: 800, bottom: 1000 }),
    } as unknown as Element
    mutableLandmarks.footer = { current: footerEl }
    controller.sync({ enabled: true, landmarks: mutableLandmarks })
    expect(observeCalls).toBe(4)
    expect(Object.keys(controller.getSnapshot().landmarks)).toEqual([
      "hero",
      "footer",
    ])

    // Deleting a null-ref key in place removes it from snapshot.landmarks.
    delete mutableLandmarks.hero
    controller.sync({ enabled: true, landmarks: mutableLandmarks })
    expect(Object.keys(controller.getSnapshot().landmarks)).toEqual(["footer"])

    controller.dispose()
  })

  it("detects in-place thresholds record mutations, additions, and deletions without stale fast-path skips", () => {
    const { win } = createFakeWindow({
      scrollY: 60,
      scrollHeight: 2000,
      innerHeight: 800,
    })
    const thresholds: Record<string, number> = { hero: 50 }
    const controller = createScrollStateController(
      createInitialScrollSnapshot(["hero"], []),
    )

    controller.sync({ enabled: true, thresholds })
    expect(controller.getSnapshot().thresholds).toEqual({ hero: true })

    // Mutate hero value in place and add footer on the SAME object reference
    thresholds.hero = 100
    thresholds.footer = 20
    controller.sync({ enabled: true, thresholds })
    expect(controller.getSnapshot().thresholds).toEqual({
      hero: false,
      footer: true,
    })

    // Delete hero in place -> zero phantom key in snapshot.thresholds
    delete thresholds.hero
    win.scrollY = 60
    controller.sync({ enabled: true, thresholds })
    expect(controller.getSnapshot().thresholds).toEqual({ footer: true })
    expect(Object.keys(controller.getSnapshot().thresholds)).toEqual(["footer"])

    controller.dispose()
  })

  it("detects in-place threshold, retract, range, and cssVars mutations while taking the fast-path on unchanged inline object literals", () => {
    const { win, raf } = createFakeWindow({
      scrollY: 60,
      scrollHeight: 2000,
      innerHeight: 800,
    })
    const host = createFakeStyleHost()
    const onProgress = vi.fn()
    const controller = createScrollStateController(
      createInitialScrollSnapshot([], []),
    )

    const mutableThreshold = { enter: 100, exit: 50 }
    const mutableRetract = { threshold: 50, hideDelta: 40, showDelta: 8 }
    const mutableRange = { start: 0, end: 600 }
    const mutableCssVars = {
      element: host.element,
      prefix: "scroll",
    }

    controller.sync({
      enabled: true,
      threshold: mutableThreshold,
      retract: mutableRetract,
      range: mutableRange,
      cssVars: mutableCssVars,
      onProgress,
    })
    expect(controller.getSnapshot().scrolled).toBe(false)
    expect(host.props.get("--scroll-y")).toBe("60px")
    expect(host.props.get("--scroll-progress")).toBe("0.1")
    expect(onProgress).toHaveBeenCalledTimes(1)

    // 1. Mutate primary threshold in place on the SAME object reference
    mutableThreshold.enter = 50
    controller.sync({
      enabled: true,
      threshold: mutableThreshold,
      retract: mutableRetract,
      range: mutableRange,
      cssVars: mutableCssVars,
      onProgress,
    })
    expect(controller.getSnapshot().scrolled).toBe(true)

    // 2. Mutate cssVars.prefix and range.end in place on the SAME object references
    mutableCssVars.prefix = "nav"
    mutableRange.end = 120
    controller.sync({
      enabled: true,
      threshold: mutableThreshold,
      retract: mutableRetract,
      range: mutableRange,
      cssVars: mutableCssVars,
      onProgress,
    })
    expect(host.props.has("--scroll-y")).toBe(false)
    expect(host.props.get("--nav-y")).toBe("60px")
    expect(host.props.get("--nav-progress")).toBe("0.5")
    expect(onProgress).toHaveBeenCalledTimes(2)

    // 3. Mutate retract.hideDelta in place from 40 -> 10 on the SAME object reference
    mutableRetract.hideDelta = 10
    controller.sync({
      enabled: true,
      threshold: mutableThreshold,
      retract: mutableRetract,
      range: mutableRange,
      cssVars: mutableCssVars,
      onProgress,
    })
    win.scrollY = 75
    win.dispatchScroll()
    raf.flushNext(16)
    expect(controller.getSnapshot().retracted).toBe(true)

    // 4. Fresh inline React literals with identical normalized values hit the fast-path (no redundant DOM writes or onProgress re-fires)
    const setCallsBefore = host.setCalls.length
    const progressCallsBefore = onProgress.mock.calls.length
    controller.sync({
      enabled: true,
      threshold: { enter: 50, exit: 50 },
      retract: { threshold: 50, hideDelta: 10, showDelta: 8 },
      range: { start: 0, end: 120 },
      cssVars: { element: host.element, prefix: "nav" },
      onProgress,
    })
    expect(host.setCalls.length).toBe(setCallsBefore)
    expect(onProgress.mock.calls.length).toBe(progressCallsBefore)

    controller.dispose()
  })

  it("observes both documentElement and document.body for window progress ResizeObserver updates and disconnects cleanly", () => {
    const { win, raf } = createFakeWindow({
      scrollY: 300,
      scrollHeight: 1400,
      innerHeight: 800,
    })
    const fakeBody = { id: "doc-body" } as unknown as HTMLElement
    ;(win.document as unknown as { body: HTMLElement | null }).body = fakeBody

    const observed = new Set<unknown>()
    let disconnected = false
    const resizeCallbacks: ResizeObserverCallback[] = []
    class FakeResizeObserver {
      constructor(cb: ResizeObserverCallback) {
        resizeCallbacks.push(cb)
      }
      observe(target: Element) {
        observed.add(target)
      }
      unobserve(target: Element) {
        observed.delete(target)
      }
      disconnect() {
        observed.clear()
        disconnected = true
      }
    }
    vi.stubGlobal("ResizeObserver", FakeResizeObserver)

    const received: ScrollMetrics[] = []
    const unsubscribe = subscribeScrollProgress((m) => received.push(m))

    expect(observed.has(win.document.documentElement)).toBe(true)
    expect(observed.has(fakeBody)).toBe(true)

    // Document body grows under full-height root styling -> scrollHeight increases from 1400 to 2000 (maxScroll 600 -> 1200)
    win.document.documentElement.scrollHeight = 2000
    for (const cb of resizeCallbacks) {
      cb([], {} as ResizeObserver)
    }
    raf.flushNext(16)

    expect(received).toHaveLength(1)
    expect(received[0]).toMatchObject({
      y: 300,
      maxScroll: 1200,
      progress: 0.25,
    })

    unsubscribe()
    expect(disconnected).toBe(true)
    expect(observed.size).toBe(0)
  })

  it("reuses the acquired container store initial position and maxScroll in subscribeScrollProgress({ immediate: true }) without a duplicate layout read", () => {
    createFakeWindow()
    let scrollHeightReads = 0
    const baseEl = createFakeScrollElement({
      scrollTop: 250,
      scrollHeight: 1500,
      clientHeight: 500,
    })
    Object.defineProperty(baseEl, "scrollHeight", {
      get() {
        scrollHeightReads += 1
        return 1500
      },
      configurable: true,
    })

    const receivedA: ScrollMetrics[] = []
    const unsubA = subscribeScrollProgress((m) => receivedA.push(m), {
      container: baseEl as unknown as HTMLElement,
      immediate: true,
    })

    expect(scrollHeightReads).toBe(1)
    expect(receivedA).toEqual([
      { y: 250, maxScroll: 1000, progress: 0.25, velocity: 0 },
    ])

    const receivedB: ScrollMetrics[] = []
    const unsubB = subscribeScrollProgress((m) => receivedB.push(m), {
      container: baseEl as unknown as HTMLElement,
      range: { start: 0, end: 500 },
      immediate: true,
    })

    expect(scrollHeightReads).toBe(1)
    expect(receivedB).toEqual([
      { y: 250, maxScroll: 1000, progress: 0.5, velocity: 0 },
    ])

    unsubA()
    unsubB()
  })
})
