import { createElement } from "react"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  isWindowScrollContainer,
  resolveScrollContainer,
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

interface FakeScrollContainer {
  scrollTop: number
  scrollHeight: number
  clientHeight: number
  readonly addCalls: number
  readonly removeCalls: number
  readonly activeListenerCount: number
  readonly lastAddOptions: AddEventListenerOptions | boolean | undefined
  addEventListener(
    type: string,
    listener: EventListener,
    options?: AddEventListenerOptions | boolean,
  ): void
  removeEventListener(type: string, listener: EventListener): void
  dispatchScroll(): void
}

function createFakeScrollElement(initial?: {
  scrollTop?: number
  scrollHeight?: number
  clientHeight?: number
}): FakeScrollContainer {
  const listeners = new Set<EventListener>()
  let addCalls = 0
  let removeCalls = 0
  let lastAddOptions: AddEventListenerOptions | boolean | undefined

  const el: FakeScrollContainer = {
    scrollTop: initial?.scrollTop ?? 0,
    scrollHeight: initial?.scrollHeight ?? 2000,
    clientHeight: initial?.clientHeight ?? 800,
    get addCalls() {
      return addCalls
    },
    get removeCalls() {
      return removeCalls
    },
    get activeListenerCount() {
      return listeners.size
    },
    get lastAddOptions() {
      return lastAddOptions
    },
    addEventListener(
      type: string,
      listener: EventListener,
      options?: AddEventListenerOptions | boolean,
    ) {
      if (type === "scroll") {
        addCalls += 1
        lastAddOptions = options
        listeners.add(listener)
      }
    },
    removeEventListener(type: string, listener: EventListener) {
      if (type === "scroll") {
        removeCalls += 1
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

  return el
}

interface FakeRafController {
  readonly scheduledCount: number
  readonly canceledCount: number
  readonly pendingCount: number
  flushNext(timestamp: number): void
  flushAll(timestamp: number): void
}

function createFakeWindow(initial?: {
  scrollY?: number
  scrollHeight?: number
  innerHeight?: number
}) {
  const listeners = new Set<EventListener>()
  let addCalls = 0
  let removeCalls = 0
  let lastAddOptions: AddEventListenerOptions | boolean | undefined
  let nextRafId = 1
  const rafQueue = new Map<number, FrameRequestCallback>()
  let scheduledCount = 0
  let canceledCount = 0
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
    get addCalls() {
      return addCalls
    },
    get removeCalls() {
      return removeCalls
    },
    get activeListenerCount() {
      return listeners.size
    },
    get lastAddOptions() {
      return lastAddOptions
    },
    addEventListener(
      type: string,
      listener: EventListener,
      options?: AddEventListenerOptions | boolean,
    ) {
      if (type === "scroll") {
        addCalls += 1
        lastAddOptions = options
        listeners.add(listener)
      }
    },
    removeEventListener(type: string, listener: EventListener) {
      if (type === "scroll") {
        removeCalls += 1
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
      scheduledCount += 1
      const id = nextRafId++
      rafQueue.set(id, cb)
      return id
    },
    cancelAnimationFrame(id: number): void {
      if (rafQueue.delete(id)) {
        canceledCount += 1
      }
    },
  }

  const raf: FakeRafController = {
    get scheduledCount() {
      return scheduledCount
    },
    get canceledCount() {
      return canceledCount
    },
    get pendingCount() {
      return rafQueue.size
    },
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
    flushAll(timestamp: number) {
      currentNow = timestamp
      const pending = [...rafQueue.entries()]
      rafQueue.clear()
      for (const [, cb] of pending) {
        cb(timestamp)
      }
    },
  }

  vi.stubGlobal("window", fakeWindow)
  vi.stubGlobal("document", fakeWindow.document)
  vi.stubGlobal("requestAnimationFrame", fakeWindow.requestAnimationFrame)
  vi.stubGlobal("cancelAnimationFrame", fakeWindow.cancelAnimationFrame)
  vi.stubGlobal("performance", { now: () => currentNow })

  return {
    win: fakeWindow,
    raf,
    setNow(ms: number) {
      currentNow = ms
    },
  }
}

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

    // Teardown only after the last subscriber unsubscribes.
    unsubA()
    unsubA() // Idempotent
    expect(win.removeCalls).toBe(0)

    win.scrollY = 200
    win.dispatchScroll()
    expect(raf.pendingCount).toBe(1)

    // Unsubscribing last subscriber cancels pending rAF and removes listener.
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

    // Scroll to 7px -> below enter (8) -> no transition, no notification.
    const snap0 = controller.getSnapshot()
    win.scrollY = 7
    win.dispatchScroll()
    raf.flushNext(16)
    expect(controller.getSnapshot()).toBe(snap0)
    expect(onChange).toHaveBeenCalledTimes(0)

    // Scroll to 8px -> primary scrolled enters true.
    win.scrollY = 8
    win.dispatchScroll()
    raf.flushNext(32)
    expect(controller.getSnapshot().scrolled).toBe(true)
    expect(onChange).toHaveBeenCalledTimes(1)

    // Scroll back to 4px -> inside hysteresis band (0, 8) -> stays scrolled true, zero re-renders.
    const snapScrolled = controller.getSnapshot()
    win.scrollY = 4
    win.dispatchScroll()
    raf.flushNext(48)
    expect(controller.getSnapshot()).toBe(snapScrolled)
    expect(onChange).toHaveBeenCalledTimes(1)

    // Scroll back to 0px -> exits primary threshold to false.
    win.scrollY = 0
    win.dispatchScroll()
    raf.flushNext(64)
    expect(controller.getSnapshot().scrolled).toBe(false)
    expect(onChange).toHaveBeenCalledTimes(2)

    // Scroll to 100px -> scrolled & compact enter true; hero remains false.
    win.scrollY = 100
    win.dispatchScroll()
    raf.flushNext(80)
    expect(controller.getSnapshot().scrolled).toBe(true)
    expect(controller.getSnapshot().thresholds).toEqual({
      hero: false,
      compact: true,
    })
    expect(onChange).toHaveBeenCalledTimes(3)

    // Scroll to 200px -> hero enters true.
    win.scrollY = 200
    win.dispatchScroll()
    raf.flushNext(96)
    expect(controller.getSnapshot().thresholds).toEqual({
      hero: true,
      compact: true,
    })
    expect(onChange).toHaveBeenCalledTimes(4)

    // Scroll back to 150px -> hero stays true (above exit 140), compact stays true (>= 100).
    const snapHero = controller.getSnapshot()
    win.scrollY = 150
    win.dispatchScroll()
    raf.flushNext(112)
    expect(controller.getSnapshot()).toBe(snapHero)
    expect(onChange).toHaveBeenCalledTimes(4)

    // Scroll back to 140px -> hero exits false.
    win.scrollY = 140
    win.dispatchScroll()
    raf.flushNext(128)
    expect(controller.getSnapshot().thresholds).toEqual({
      hero: false,
      compact: true,
    })
    expect(onChange).toHaveBeenCalledTimes(5)

    // Scroll to 99px -> numeric threshold compact exits false.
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

    // Reaching y = 0 resets direction to idle.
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

    // Retract again with fast downward scroll, then engage locked: true.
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

    // Locking immediately forces retracted: false and resets accumulators.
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

    // Scrolling down 100px while locked stays unretracted and does not accumulate pending delta.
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

    // Initial sync reports velocity === 0.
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

    // Zero-displacement frame reports velocity === 0.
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

interface FakeIntersectionObserverRecord {
  readonly root: Element | Document | null
  readonly rootMargin: string
  readonly thresholds: readonly number[]
  readonly observed: Set<Element>
  disconnected: boolean
  trigger(
    entries: Array<{
      target: Element
      isIntersecting: boolean
      boundingClientRect: { top: number; bottom: number }
      rootBounds?: { top: number; bottom: number } | null
    }>,
  ): void
}

function installFakeIntersectionObserver() {
  const instances: FakeIntersectionObserverRecord[] = []

  class FakeIntersectionObserver {
    readonly root: Element | Document | null
    readonly rootMargin: string
    readonly thresholds: readonly number[]
    private readonly callback: IntersectionObserverCallback
    private readonly record: FakeIntersectionObserverRecord

    constructor(
      callback: IntersectionObserverCallback,
      options?: IntersectionObserverInit,
    ) {
      this.callback = callback
      this.root = options?.root ?? null
      this.rootMargin = options?.rootMargin ?? "0px 0px 0px 0px"
      const rawThreshold = options?.threshold ?? 0
      this.thresholds = Array.isArray(rawThreshold)
        ? [...rawThreshold]
        : [rawThreshold]

      const observed = new Set<Element>()
      this.record = {
        root: this.root,
        rootMargin: this.rootMargin,
        thresholds: this.thresholds,
        observed,
        disconnected: false,
        trigger: (entries) => {
          const ioEntries = entries.map((entry) => ({
            target: entry.target,
            isIntersecting: entry.isIntersecting,
            boundingClientRect: entry.boundingClientRect as DOMRectReadOnly,
            rootBounds: (entry.rootBounds === undefined
              ? { top: 0, bottom: 800 }
              : entry.rootBounds) as DOMRectReadOnly | null,
          })) as unknown as IntersectionObserverEntry[]
          this.callback(ioEntries, this as unknown as IntersectionObserver)
        },
      }
      instances.push(this.record)
    }

    observe(element: Element): void {
      this.record.observed.add(element)
    }

    unobserve(element: Element): void {
      this.record.observed.delete(element)
    }

    disconnect(): void {
      this.record.observed.clear()
      this.record.disconnected = true
    }

    takeRecords(): IntersectionObserverEntry[] {
      return []
    }
  }

  vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver)
  return { instances }
}

function createFakeStyleHost() {
  const props = new Map<string, string>()
  const setCalls: Array<[string, string]> = []
  const removeCalls: string[] = []

  const element = {
    nodeType: 1,
    style: {
      setProperty(name: string, value: string) {
        props.set(name, value)
        setCalls.push([name, value])
      },
      removeProperty(name: string) {
        props.delete(name)
        removeCalls.push(name)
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
    removeCalls,
  }
}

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

    // Disposing controllerA keeps defaultPool alive for controllerB, but disconnects offsetPool.
    controllerA.dispose()
    expect(offsetPool.disconnected).toBe(true)
    expect(defaultPool.disconnected).toBe(false)
    expect(defaultPool.observed.has(heroEl)).toBe(true)

    // Disposing controllerB disconnects defaultPool cleanly.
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

    // Initial attachment writes --header-scroll-progress: "0" once and never writes --header-scroll-y.
    expect(host.props.get("--header-scroll-progress")).toBe("0")
    expect(host.props.has("--header-scroll-y")).toBe(false)
    expect(host.setCalls).toHaveLength(1)
    expect(onChange).toHaveBeenCalledTimes(0)

    // Scroll to 100 -> progress 0.5
    win.scrollY = 100
    win.dispatchScroll()
    raf.flushNext(16)
    expect(host.props.get("--header-scroll-progress")).toBe("0.5")
    expect(host.setCalls).toHaveLength(2)

    // Scroll to 200 (end) -> progress 1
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

    // Dispose removes written property cleanly via removeProperty.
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
