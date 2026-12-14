export interface LayoutRuntimeCounts {
  readonly geometryReads: number
  readonly observers: number
  readonly subscriptions: number
}

export interface LayoutRuntimeCounter {
  snapshot(): LayoutRuntimeCounts
  reset(): void
  pause(): void
  resume(): void
  whilePaused<T>(fn: () => T): T
  restore(): void
}

function patchPrototypeGetter<T extends object>(
  proto: T,
  prop: keyof T & string,
  onRead: () => void,
): () => void {
  const desc = Object.getOwnPropertyDescriptor(proto, prop)
  if (!desc?.get) {
    return () => {}
  }
  const origGet = desc.get
  Object.defineProperty(proto, prop, {
    ...desc,
    get(this: unknown) {
      onRead()
      return origGet.call(this)
    },
  })
  return () => {
    Object.defineProperty(proto, prop, desc)
  }
}

/**
 * Shared browser runtime counter for layout primitives (`CornerMarks`,
 * `Section`, `Container`, `Grid`). Counts geometry/style reads, observer
 * creation/subscriptions, and media/resize listeners across mount, update,
 * and resize cycles while letting test assertions pause counting around their
 * own DOM inspection.
 */
export function createLayoutRuntimeCounter(): LayoutRuntimeCounter {
  let geometryReads = 0
  let observers = 0
  let subscriptions = 0
  let active = true
  let countedObservers = new WeakSet<object>()

  const recordGeometryRead = () => {
    if (active) geometryReads += 1
  }
  const recordObserver = (instance: object) => {
    if (active && !countedObservers.has(instance)) {
      countedObservers.add(instance)
      observers += 1
    }
  }
  const recordSubscription = () => {
    if (active) subscriptions += 1
  }

  const origGetBoundingClientRect = Element.prototype.getBoundingClientRect
  const origGetClientRects = Element.prototype.getClientRects
  const origGetComputedStyle = window.getComputedStyle
  const origMatchMedia = window.matchMedia
  const origAddEventListener = window.addEventListener
  const OrigResizeObserver = window.ResizeObserver
  const OrigMutationObserver = window.MutationObserver
  const OrigIntersectionObserver = window.IntersectionObserver
  const origResizeObserve = OrigResizeObserver.prototype.observe
  const origMutationObserve = OrigMutationObserver.prototype.observe
  const origIntersectionObserve = OrigIntersectionObserver.prototype.observe

  Element.prototype.getBoundingClientRect = function (this: Element): DOMRect {
    recordGeometryRead()
    return origGetBoundingClientRect.call(this)
  }
  Element.prototype.getClientRects = function (this: Element): DOMRectList {
    recordGeometryRead()
    return origGetClientRects.call(this)
  }
  window.getComputedStyle = function (
    elt: Element,
    pseudoElt?: string | null,
  ): CSSStyleDeclaration {
    recordGeometryRead()
    return origGetComputedStyle.call(window, elt, pseudoElt)
  }
  window.matchMedia = function (query: string): MediaQueryList {
    recordSubscription()
    return origMatchMedia.call(window, query)
  }
  window.addEventListener = function (
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | AddEventListenerOptions,
  ) {
    if (type === "resize") {
      recordSubscription()
    }
    return origAddEventListener.call(window, type, listener, options)
  } as typeof window.addEventListener

  OrigResizeObserver.prototype.observe = function (
    this: ResizeObserver,
    target: Element,
    options?: ResizeObserverOptions,
  ) {
    recordObserver(this)
    return origResizeObserve.call(this, target, options)
  }
  OrigMutationObserver.prototype.observe = function (
    this: MutationObserver,
    target: Node,
    options?: MutationObserverInit,
  ) {
    recordObserver(this)
    return origMutationObserve.call(this, target, options)
  }
  OrigIntersectionObserver.prototype.observe = function (
    this: IntersectionObserver,
    target: Element,
  ) {
    recordObserver(this)
    return origIntersectionObserve.call(this, target)
  }

  class TrackedResizeObserver extends OrigResizeObserver {
    constructor(callback: ResizeObserverCallback) {
      super(callback)
      recordObserver(this)
    }
  }
  class TrackedMutationObserver extends OrigMutationObserver {
    constructor(callback: MutationCallback) {
      super(callback)
      recordObserver(this)
    }
  }
  class TrackedIntersectionObserver extends OrigIntersectionObserver {
    constructor(
      callback: IntersectionObserverCallback,
      options?: IntersectionObserverInit,
    ) {
      super(callback, options)
      recordObserver(this)
    }
  }

  window.ResizeObserver = TrackedResizeObserver
  window.MutationObserver = TrackedMutationObserver
  window.IntersectionObserver = TrackedIntersectionObserver

  const restoreGetters = [
    patchPrototypeGetter(
      HTMLElement.prototype,
      "offsetWidth",
      recordGeometryRead,
    ),
    patchPrototypeGetter(
      HTMLElement.prototype,
      "offsetHeight",
      recordGeometryRead,
    ),
    patchPrototypeGetter(Element.prototype, "clientWidth", recordGeometryRead),
    patchPrototypeGetter(Element.prototype, "clientHeight", recordGeometryRead),
    patchPrototypeGetter(Element.prototype, "scrollWidth", recordGeometryRead),
    patchPrototypeGetter(Element.prototype, "scrollHeight", recordGeometryRead),
  ]

  let restored = false

  return {
    snapshot(): LayoutRuntimeCounts {
      return { geometryReads, observers, subscriptions }
    },
    reset() {
      geometryReads = 0
      observers = 0
      subscriptions = 0
      countedObservers = new WeakSet<object>()
    },
    pause() {
      active = false
    },
    resume() {
      active = true
    },
    whilePaused<T>(fn: () => T): T {
      const prev = active
      active = false
      try {
        return fn()
      } finally {
        active = prev
      }
    },
    restore() {
      if (restored) return
      restored = true
      active = false
      for (let i = restoreGetters.length - 1; i >= 0; i -= 1) {
        restoreGetters[i]?.()
      }
      Element.prototype.getBoundingClientRect = origGetBoundingClientRect
      Element.prototype.getClientRects = origGetClientRects
      window.getComputedStyle = origGetComputedStyle
      window.matchMedia = origMatchMedia
      window.addEventListener = origAddEventListener
      OrigResizeObserver.prototype.observe = origResizeObserve
      OrigMutationObserver.prototype.observe = origMutationObserve
      OrigIntersectionObserver.prototype.observe = origIntersectionObserve
      window.ResizeObserver = OrigResizeObserver
      window.MutationObserver = OrigMutationObserver
      window.IntersectionObserver = OrigIntersectionObserver
    },
  }
}
