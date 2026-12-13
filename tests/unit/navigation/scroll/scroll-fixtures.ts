import { vi } from "vitest"

function scrollEvents() {
  const listeners = new Set<EventListener>()
  let addCalls = 0
  let removeCalls = 0
  let lastAddOptions: AddEventListenerOptions | boolean | undefined

  return {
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
}

export function createFakeScrollElement(initial?: {
  scrollTop?: number
  scrollHeight?: number
  clientHeight?: number
}) {
  return Object.assign(scrollEvents(), {
    scrollTop: initial?.scrollTop ?? 0,
    scrollHeight: initial?.scrollHeight ?? 2000,
    clientHeight: initial?.clientHeight ?? 800,
  })
}

export function createFakeWindow(initial?: {
  scrollY?: number
  scrollHeight?: number
  innerHeight?: number
}) {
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

  const fakeWindow = Object.assign(scrollEvents(), {
    scrollY: initial?.scrollY ?? 0,
    innerHeight: initial?.innerHeight ?? 800,
    document: { documentElement, body: null as HTMLElement | null },
    window: null as unknown,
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
  })
  fakeWindow.window = fakeWindow

  const raf = {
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

export function createFakeIntersectionObserverClass() {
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

export function installFakeIntersectionObserver() {
  const { FakeIntersectionObserver, instances } =
    createFakeIntersectionObserverClass()
  vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver)
  return { instances }
}

export function createFakeStyleHost() {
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
