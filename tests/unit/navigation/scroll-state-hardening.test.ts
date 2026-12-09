import { afterEach, describe, expect, it, vi } from "vitest"

import { compileBarTable, resolveBarVisualAxes } from "@/lib/bar-axis-engine"
import {
  createInitialScrollSnapshot,
  createScrollStateController,
  isWindowScrollContainer,
  readScrollMetrics,
  resolveScrollContainer,
  subscribeScrollProgress,
  type ScrollMetrics,
} from "@/lib/scroll-state-store"

interface FakeWindowControls {
  readonly win: {
    scrollY: number
    innerHeight: number
    readonly document: {
      readonly documentElement: {
        scrollHeight: number
        clientHeight: number
        scrollTop: number
      }
      body: HTMLElement | null
    }
    readonly window: unknown
    readonly addCalls: number
    readonly removeCalls: number
    readonly activeListenerCount: number
    addEventListener(
      type: string,
      listener: EventListener,
      options?: AddEventListenerOptions | boolean,
    ): void
    removeEventListener(type: string, listener: EventListener): void
    dispatchScroll(): void
    requestAnimationFrame(cb: FrameRequestCallback): number
    cancelAnimationFrame(id: number): void
  }
  readonly raf: {
    readonly scheduledCount: number
    readonly pendingCount: number
    flushNext(timestamp: number): void
  }
}

function createFakeWindow(initial?: {
  scrollY?: number
  scrollHeight?: number
  innerHeight?: number
}): FakeWindowControls {
  const listeners = new Set<EventListener>()
  let addCalls = 0
  let removeCalls = 0
  let nextRafId = 1
  const rafQueue = new Map<number, FrameRequestCallback>()
  let scheduledCount = 0
  let currentNow = 0

  const documentElement = {
    scrollHeight: initial?.scrollHeight ?? 2000,
    clientHeight: initial?.innerHeight ?? 800,
    scrollTop: initial?.scrollY ?? 0,
  }

  const fakeWindow = {
    scrollY: initial?.scrollY ?? 0,
    innerHeight: initial?.innerHeight ?? 800,
    document: { documentElement, body: null as HTMLElement | null },
    window: null as unknown,
    get addCalls() {
      return addCalls
    },
    get removeCalls() {
      return removeCalls
    },
    get activeListenerCount() {
      return listeners.size
    },
    addEventListener(type: string, listener: EventListener) {
      if (type === "scroll") {
        addCalls += 1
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
      rafQueue.delete(id)
    },
  }
  fakeWindow.window = fakeWindow

  const raf = {
    get scheduledCount() {
      return scheduledCount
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
  }

  vi.stubGlobal("window", fakeWindow)
  vi.stubGlobal("document", fakeWindow.document)
  vi.stubGlobal("requestAnimationFrame", fakeWindow.requestAnimationFrame)
  vi.stubGlobal("cancelAnimationFrame", fakeWindow.cancelAnimationFrame)
  vi.stubGlobal("performance", { now: () => currentNow })

  return { win: fakeWindow, raf }
}

interface FakeIoRecord {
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

function createFakeIntersectionObserverClass() {
  const instances: FakeIoRecord[] = []

  class FakeIntersectionObserver {
    readonly root: Element | Document | null
    readonly rootMargin: string
    readonly thresholds: readonly number[]
    private readonly callback: IntersectionObserverCallback
    private readonly record: FakeIoRecord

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

  return { FakeIntersectionObserver, instances }
}

function installFakeIntersectionObserver() {
  const { FakeIntersectionObserver, instances } =
    createFakeIntersectionObserverClass()
  vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver)
  return { instances }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("scroll-state hardening (F24, F25, F26, F27, F7)", () => {
  it("updates snapshot threshold key order when already-passed thresholds are reordered (F24)", () => {
    createFakeWindow({ scrollY: 100, scrollHeight: 2000, innerHeight: 800 })
    const controller = createScrollStateController<"hero" | "footer", never>(
      createInitialScrollSnapshot(["hero", "footer"], []),
    )
    const onChange = vi.fn()
    controller.subscribe(onChange)

    controller.sync({
      enabled: true,
      thresholds: { hero: 20, footer: 40 },
    })
    expect(controller.getSnapshot().thresholds).toEqual({
      hero: true,
      footer: true,
    })
    expect(Object.keys(controller.getSnapshot().thresholds)).toEqual([
      "hero",
      "footer",
    ])
    const prevThresholdsRef = controller.getSnapshot().thresholds
    onChange.mockClear()

    // Reorder thresholds while both remain passed -> snapshot.thresholds must rebuild with new key order
    controller.sync({
      enabled: true,
      thresholds: { footer: 40, hero: 20 },
    })

    const nextSnap = controller.getSnapshot()
    expect(nextSnap.thresholds).not.toBe(prevThresholdsRef)
    expect(Object.keys(nextSnap.thresholds)).toEqual(["footer", "hero"])
    expect(onChange).toHaveBeenCalledTimes(1)

    // Verify Navbar threshold resolution picks the newly last-declared winner ("hero")
    const compiled = compileBarTable({
      preset: "solid",
      fill: { thresholds: { hero: "glass", footer: "transparent" } },
    })
    const resolved = resolveBarVisualAxes(compiled.table.base, {
      scrolled: nextSnap.scrolled,
      direction: nextSnap.direction,
      thresholds: nextSnap.thresholds,
      passedLandmarks: nextSnap.passedLandmarks,
    })
    expect(resolved.fill).toBe("glass")

    controller.dispose()
  })

  it("preserves pending scroll delta, direction, velocity, and retraction when an immediate progress subscriber attaches before rAF flushes (F25)", () => {
    const { win, raf } = createFakeWindow({
      scrollY: 0,
      scrollHeight: 2000,
      innerHeight: 800,
    })

    const discrete = createScrollStateController(
      createInitialScrollSnapshot([], []),
    )
    discrete.sync({
      enabled: true,
      threshold: 8,
      trackDirection: true,
      directionDeadband: 8,
      retract: {
        threshold: 80,
        hideDelta: 12,
        minVelocity: 0.5,
      },
    })

    // User scrolls 0 -> 200; rAF is queued but has not flushed yet.
    win.scrollY = 200
    win.dispatchScroll()
    expect(raf.pendingCount).toBe(1)

    // ScrollProgress mounts with immediate: true before the pending rAF runs.
    const progressCalls: ScrollMetrics[] = []
    const unsubProgress = subscribeScrollProgress(
      (metrics) => progressCalls.push(metrics),
      { immediate: true },
    )

    // Immediate callback gets fresh position (200) without clobbering store.lastY (0).
    expect(progressCalls).toHaveLength(1)
    expect(progressCalls[0]).toEqual({
      y: 200,
      maxScroll: 1200,
      progress: 200 / 1200,
      velocity: 0,
    })

    // Pending rAF flushes: discrete subscriber must receive the full 200px delta!
    raf.flushNext(16)

    const snap = discrete.getSnapshot()
    expect(snap.scrolled).toBe(true)
    expect(snap.direction).toBe("down")
    expect(snap.retracted).toBe(true)
    expect(progressCalls).toHaveLength(2)
    expect(progressCalls[1]?.velocity).toBeGreaterThan(0)

    unsubProgress()
    discrete.dispose()
  })

  it("resets stale landmark phase immediately on direct element swap or scroll-root swap while applying cached pooled phase atomically (F7)", () => {
    createFakeWindow({ scrollY: 0, scrollHeight: 2000, innerHeight: 800 })
    const io = installFakeIntersectionObserver()

    const elA = { nodeType: 1, id: "hero-a" } as unknown as Element
    const elB = { nodeType: 1, id: "hero-b" } as unknown as Element
    const elC = { nodeType: 1, id: "hero-c" } as unknown as Element
    const customRoot = {
      nodeType: 1,
      scrollTop: 0,
      scrollHeight: 1500,
      clientHeight: 500,
      addEventListener() {},
      removeEventListener() {},
    } as unknown as HTMLElement

    // Pre-populate elC in the viewport pool with cached phase "visible" via another controller.
    const otherCtrl = createScrollStateController(
      createInitialScrollSnapshot([], ["other"]),
    )
    otherCtrl.sync({
      enabled: true,
      threshold: false,
      landmarks: { other: elC },
    })

    const ctrl = createScrollStateController(
      createInitialScrollSnapshot([], ["hero"]),
    )
    ctrl.sync({
      enabled: true,
      threshold: false,
      landmarks: { hero: elA },
    })

    const viewportPrimary = io.instances.find(
      (i) => i.root === null && i.rootMargin === "0px 0px 0px 0px",
    )!
    viewportPrimary.trigger([
      {
        target: elA,
        isIntersecting: false,
        boundingClientRect: { top: -200, bottom: -100 },
      },
      {
        target: elC,
        isIntersecting: true,
        boundingClientRect: { top: 50, bottom: 250 },
      },
    ])

    expect(ctrl.getSnapshot().landmarks.hero).toBe("passed")
    expect(ctrl.getSnapshot().passedLandmarks).toEqual(["hero"])
    expect(ctrl.getSnapshot().activeLandmark).toBe("hero")

    // 1. Direct swap elA -> fresh elB (never null in between) must immediately reset to "upcoming".
    const notifications: string[] = []
    ctrl.subscribe(() => {
      notifications.push(ctrl.getSnapshot().landmarks.hero)
    })
    ctrl.sync({
      enabled: true,
      threshold: false,
      landmarks: { hero: elB },
    })
    expect(ctrl.getSnapshot().landmarks.hero).toBe("upcoming")
    expect(ctrl.getSnapshot().passedLandmarks).toEqual([])
    expect(ctrl.getSnapshot().activeLandmark).toBeNull()
    expect(notifications).toEqual(["upcoming"])

    // Mark elB "passed", then swap directly to already-pooled elC ("visible") -> atomic single notification.
    viewportPrimary.trigger([
      {
        target: elB,
        isIntersecting: false,
        boundingClientRect: { top: -300, bottom: -200 },
      },
    ])
    expect(ctrl.getSnapshot().landmarks.hero).toBe("passed")
    notifications.length = 0

    ctrl.sync({
      enabled: true,
      threshold: false,
      landmarks: { hero: elC },
    })
    expect(ctrl.getSnapshot().landmarks.hero).toBe("visible")
    expect(notifications).toEqual(["visible"])

    // 2. Swap scroll container root (window -> customRoot) keeping same element elC -> resets to "upcoming".
    notifications.length = 0
    ctrl.sync({
      enabled: true,
      container: customRoot,
      threshold: false,
      landmarks: { hero: elC },
    })
    expect(ctrl.getSnapshot().landmarks.hero).toBe("upcoming")
    expect(notifications).toEqual(["upcoming"])

    ctrl.dispose()
    otherCtrl.dispose()
  })

  it("recognizes cross-realm iframe Window containers, reads their own document metrics, and uses their realm IntersectionObserver and document root (F27)", () => {
    // Host window has completely different dimensions and scroll position.
    createFakeWindow({ scrollY: 900, scrollHeight: 5000, innerHeight: 1000 })
    const hostIo = installFakeIntersectionObserver()
    const iframeIo = createFakeIntersectionObserverClass()

    const iframeListeners = new Map<string, Set<EventListener>>()
    const iframeResizeObserved: Element[] = []
    class FakeIframeResizeObserver {
      constructor(_cb: ResizeObserverCallback) {}
      observe(target: Element) {
        iframeResizeObserved.push(target)
      }
      unobserve() {}
      disconnect() {}
    }

    const iframeDocEl = {
      nodeType: 1,
      scrollHeight: 1600,
      clientHeight: 400,
      scrollTop: 240,
    }
    const iframeBody = {
      nodeType: 1,
      id: "iframe-body",
    } as unknown as HTMLElement
    const iframeDoc = {
      nodeType: 9,
      documentElement: iframeDocEl,
      body: iframeBody,
      defaultView: null as unknown,
    }
    const iframeWin = {
      scrollY: 240,
      innerHeight: 400,
      document: iframeDoc,
      window: null as unknown,
      IntersectionObserver: iframeIo.FakeIntersectionObserver,
      ResizeObserver: FakeIframeResizeObserver,
      addEventListener(type: string, listener: EventListener) {
        let set = iframeListeners.get(type)
        if (set === undefined) {
          set = new Set()
          iframeListeners.set(type, set)
        }
        set.add(listener)
      },
      removeEventListener(type: string, listener: EventListener) {
        iframeListeners.get(type)?.delete(listener)
      },
      dispatchScroll() {
        const set = iframeListeners.get("scroll")
        if (set === undefined) {
          return
        }
        for (const listener of [...set]) {
          listener({ type: "scroll" } as Event)
        }
      },
    }
    iframeWin.window = iframeWin
    iframeDoc.defaultView = iframeWin

    const typedIframeWin = iframeWin as unknown as Window

    expect(isWindowScrollContainer(typedIframeWin)).toBe(true)
    expect(resolveScrollContainer(typedIframeWin)).toBe(typedIframeWin)

    // Metrics must come from iframeWin & iframeDocEl (maxScroll = 1600 - 400 = 1200, progress = 240/1200 = 0.2), NOT host window (900 / 4000)!
    expect(readScrollMetrics(typedIframeWin)).toEqual({
      y: 240,
      maxScroll: 1200,
      progress: 0.2,
      velocity: 0,
    })

    // Progress subscription attaches ResizeObserver from iframe realm onto iframe documentElement + body.
    const progressMetrics: ScrollMetrics[] = []
    const unsubProgress = subscribeScrollProgress(
      (metrics) => progressMetrics.push(metrics),
      { container: typedIframeWin, immediate: true },
    )
    expect(progressMetrics).toEqual([
      { y: 240, maxScroll: 1200, progress: 0.2, velocity: 0 },
    ])
    expect(iframeResizeObserved).toContain(iframeDocEl)
    expect(iframeResizeObserved).toContain(iframeBody)

    // Landmarks on iframeWin must use iframeWin.IntersectionObserver with root === iframeDoc (not iframeWin and not host IO!).
    const iframeSection = {
      nodeType: 1,
      id: "iframe-sec",
    } as unknown as Element
    const ctrl = createScrollStateController<"past200", "sec">(
      createInitialScrollSnapshot(["past200"], ["sec"]),
    )
    ctrl.sync({
      enabled: true,
      container: typedIframeWin,
      thresholds: { past200: 200 },
      landmarks: { sec: iframeSection },
    })

    expect(ctrl.getSnapshot().thresholds.past200).toBe(true)
    expect(hostIo.instances).toHaveLength(0)
    expect(iframeIo.instances.length).toBeGreaterThanOrEqual(1)
    expect(iframeIo.instances[0]!.root).toBe(iframeDoc)

    iframeIo.instances[0]!.trigger([
      {
        target: iframeSection,
        isIntersecting: true,
        boundingClientRect: { top: 20, bottom: 200 },
        rootBounds: { top: 0, bottom: 400 },
      },
    ])
    expect(ctrl.getSnapshot().landmarks.sec).toBe("visible")

    ctrl.dispose()
    unsubProgress()
    expect(iframeListeners.get("scroll")?.size ?? 0).toBe(0)
    expect(iframeListeners.get("resize")?.size ?? 0).toBe(0)
  })

  it("reconciles jump-scrolled landmarks via a pooled companion passed-zone IntersectionObserver without adding scroll listeners (F26)", () => {
    const { win, raf } = createFakeWindow({
      scrollY: 0,
      scrollHeight: 4000,
      innerHeight: 800,
    })
    const io = installFakeIntersectionObserver()

    const shortHero = { nodeType: 1, id: "short-hero" } as unknown as Element
    const offsetSection = {
      nodeType: 1,
      id: "offset-section",
    } as unknown as Element
    const partialSection = {
      nodeType: 1,
      id: "partial-section",
    } as unknown as Element

    const ctrl = createScrollStateController<
      never,
      "hero" | "offsetSec" | "partial"
    >(createInitialScrollSnapshot([], ["hero", "offsetSec", "partial"]))

    ctrl.sync({
      enabled: true,
      threshold: false,
      landmarks: {
        hero: shortHero,
        offsetSec: { element: offsetSection, offset: 64 },
        partial: { element: partialSection, threshold: 0.5 },
      },
    })

    // ADR-0010 fast-path: zero scroll listeners and zero rAF calls.
    expect(win.addCalls).toBe(0)
    expect(raf.scheduledCount).toBe(0)

    const heroPrimary = io.instances.find(
      (i) =>
        i.rootMargin === "0px 0px 0px 0px" &&
        i.thresholds[0] === 0 &&
        i.observed.has(shortHero),
    )
    const heroCompanion = io.instances.find(
      (i) => i.rootMargin.startsWith("1000000px") && i.observed.has(shortHero),
    )
    const offsetPrimary = io.instances.find(
      (i) =>
        i.rootMargin === "-64px 0px 0px 0px" && i.observed.has(offsetSection),
    )
    const offsetCompanion = io.instances.find(
      (i) =>
        i.rootMargin.startsWith("1000000px") && i.observed.has(offsetSection),
    )
    const partialCompanion = io.instances.find(
      (i) =>
        i.rootMargin === "1000000px 0px -100% 0px" &&
        i.observed.has(partialSection),
    )

    expect(heroPrimary).toBeDefined()
    expect(heroCompanion).toBeDefined()
    expect(offsetPrimary).toBeDefined()
    expect(offsetCompanion).toBeDefined()
    expect(partialCompanion).toBeDefined()

    // Initial delivery: all below viewport -> "upcoming".
    heroPrimary!.trigger([
      {
        target: shortHero,
        isIntersecting: false,
        boundingClientRect: { top: 1200, bottom: 1240 },
        rootBounds: { top: 0, bottom: 800 },
      },
    ])
    offsetPrimary!.trigger([
      {
        target: offsetSection,
        isIntersecting: false,
        boundingClientRect: { top: 1500, bottom: 1540 },
        rootBounds: { top: 64, bottom: 800 },
      },
    ])
    expect(ctrl.getSnapshot().landmarks).toEqual({
      hero: "upcoming",
      offsetSec: "upcoming",
      partial: "upcoming",
    })

    // 1. Straddling top edge ([-20, 20]) delivered by companion before primary must NOT falsely emit "passed".
    heroCompanion!.trigger([
      {
        target: shortHero,
        isIntersecting: true,
        boundingClientRect: { top: -20, bottom: 20 },
        rootBounds: { top: -1000000, bottom: 800 },
      },
    ])
    expect(ctrl.getSnapshot().landmarks.hero).toBe("upcoming")

    // 2. Jump scroll past shortHero directly from below viewport to [-800, -760] (primary does NOT fire!).
    heroCompanion!.trigger([
      {
        target: shortHero,
        isIntersecting: true,
        boundingClientRect: { top: -800, bottom: -760 },
        rootBounds: { top: -1000000, bottom: 800 },
      },
    ])
    expect(ctrl.getSnapshot().landmarks.hero).toBe("passed")
    expect(ctrl.getSnapshot().passedLandmarks).toEqual(["hero"])
    expect(ctrl.getSnapshot().activeLandmark).toBe("hero")

    // 3. Jump scroll offsetSection into [10, 50] (strictly above effective rootTop = 64, primary does NOT fire!).
    offsetCompanion!.trigger([
      {
        target: offsetSection,
        isIntersecting: true,
        boundingClientRect: { top: 10, bottom: 50 },
        rootBounds: { top: -1000000, bottom: 800 },
      },
    ])
    expect(ctrl.getSnapshot().landmarks.offsetSec).toBe("passed")
    expect(ctrl.getSnapshot().passedLandmarks).toEqual(["hero", "offsetSec"])
    expect(ctrl.getSnapshot().activeLandmark).toBe("offsetSec")

    // 4. Jump scroll back to top: shortHero moves from [-800, -760] directly to [1200, 1240] (primary does NOT fire!).
    heroCompanion!.trigger([
      {
        target: shortHero,
        isIntersecting: false,
        boundingClientRect: { top: 1200, bottom: 1240 },
        rootBounds: { top: -1000000, bottom: 800 },
      },
    ])
    expect(ctrl.getSnapshot().landmarks.hero).toBe("upcoming")
    expect(ctrl.getSnapshot().passedLandmarks).toEqual(["offsetSec"])

    // 5. While primary reports "visible", companion firing must NOT downgrade phase to "passed".
    heroPrimary!.trigger([
      {
        target: shortHero,
        isIntersecting: true,
        boundingClientRect: { top: 0, bottom: 40 },
        rootBounds: { top: 0, bottom: 800 },
      },
    ])
    expect(ctrl.getSnapshot().landmarks.hero).toBe("visible")
    heroCompanion!.trigger([
      {
        target: shortHero,
        isIntersecting: true,
        boundingClientRect: { top: -5, bottom: 35 },
        rootBounds: { top: -1000000, bottom: 800 },
      },
    ])
    expect(ctrl.getSnapshot().landmarks.hero).toBe("visible")

    // Dispose cleans up BOTH primary and companion observers.
    ctrl.dispose()
    for (const instance of io.instances) {
      expect(instance.disconnected).toBe(true)
      expect(instance.observed.size).toBe(0)
    }
  })
})
