export interface GridIntersectionsReadSnapshot {
  /** Live ResizeObservers currently watching this Grid or any target inside it. */
  readonly liveResizeObservers: number
  /** Live ResizeObservers watching ONLY cell(s) of this Grid (never gridEl). */
  readonly cellOwnedObservers: number
  /** Live MutationObservers currently watching this Grid or its subtree. */
  readonly liveMutationObservers: number
  /** New ResizeObserver or MutationObserver instances constructed since last reset(). */
  readonly newObserversCreated: number
  /** Geometry/style reads on gridEl itself since last reset(). */
  readonly gridReads: number
  /** Geometry/style reads on mark elements ([data-slot="grid-mark"] or [data-slot="grid-intersection-mark"]) since last reset(). */
  readonly markReads: number
  /** Geometry/style reads per direct [data-slot="grid-cell"] since last reset(). */
  readonly cellReads: ReadonlyMap<Element, number>
  /** Max reads on any cell inside `affectedCells` (0 if none). */
  readonly maxAffectedCellReads: number
  /** Max reads on any cell NOT inside `affectedCells` (0 if none). */
  readonly maxUnaffectedCellReads: number
  /** Total geometry/style reads attributed strictly to this Grid since last reset(). */
  readonly totalReads: number
  /** Total requestAnimationFrame callbacks scheduled since last reset(). */
  readonly rafScheduled: number
  /** Total requestAnimationFrame callbacks executed since last reset(). */
  readonly rafExecuted: number
  /** Total requestAnimationFrame callbacks cancelled since last reset(). */
  readonly rafCancelled: number
  /** Peak rAF callbacks executed within a single animation frame timestamp since last reset(). */
  readonly maxRafCallbacksPerFrame: number
}

export interface GridIntersectionsReadsTracker {
  snapshot(
    gridEl: Element,
    affectedCells?: ReadonlySet<Element>,
  ): GridIntersectionsReadSnapshot
  reset(): void
  pause(): void
  resume(): void
  whilePaused<T>(fn: () => T): T
  /** Wait for `count` animation frames using the unpatched native rAF so test waits do not count as detector work. */
  waitFrames(count?: number): Promise<void>
  restore(): void
}

function patchGetter<T extends object>(
  proto: T,
  prop: keyof T & string,
  onRead: (target: unknown) => void,
): () => void {
  const desc = Object.getOwnPropertyDescriptor(proto, prop)
  if (!desc?.get) {
    return () => {}
  }
  const orig = desc.get
  Object.defineProperty(proto, prop, {
    ...desc,
    get(this: unknown) {
      onRead(this)
      return orig.call(this)
    },
  })
  return () => {
    Object.defineProperty(proto, prop, desc)
  }
}

function owningGridOf(node: unknown): Element | null {
  if (!(node instanceof Element)) {
    return null
  }
  return node.closest('[data-slot="grid"]')
}

/**
 * Per-Grid isolated browser runtime instrumentation for `GridIntersections`
 * (ADR-0036). Strictly attributes every read and observer to its immediate
 * enclosing `[data-slot="grid"]` so nested and sibling Grids never bleed into
 * each other's counts. Call `whilePaused()` around test oracle reads.
 */
export function trackGridIntersectionsReads(): GridIntersectionsReadsTracker {
  let active = true
  let restored = false

  // Live observer target registries (survive reset() so live counts stay exact).
  const liveResizeTargets = new Map<ResizeObserver, Set<Element>>()
  const liveMutationTargets = new Map<MutationObserver, Set<Node>>()

  // Per-update counters (cleared on reset()).
  let newObserversCreated = 0
  let rafScheduled = 0
  let rafExecuted = 0
  let rafCancelled = 0
  const rafPerFrame = new Map<number, number>()
  let maxRafCallbacksPerFrame = 0

  const gridReadsByGrid = new Map<Element, number>()
  const markReadsByGrid = new Map<Element, number>()
  const cellReadsByGrid = new Map<Element, Map<Element, number>>()
  const totalReadsByGrid = new Map<Element, number>()

  const recordElementRead = (el: unknown): void => {
    if (!active || !(el instanceof Element)) return
    const grid = owningGridOf(el)
    if (!grid) return

    totalReadsByGrid.set(grid, (totalReadsByGrid.get(grid) ?? 0) + 1)

    if (el === grid) {
      gridReadsByGrid.set(grid, (gridReadsByGrid.get(grid) ?? 0) + 1)
      return
    }

    const slot = el.getAttribute("data-slot")
    if (slot === "grid-mark" || slot === "grid-intersection-mark") {
      markReadsByGrid.set(grid, (markReadsByGrid.get(grid) ?? 0) + 1)
      return
    }

    if (slot === "grid-cell" && el.parentElement === grid) {
      let map = cellReadsByGrid.get(grid)
      if (!map) {
        map = new Map<Element, number>()
        cellReadsByGrid.set(grid, map)
      }
      map.set(el, (map.get(el) ?? 0) + 1)
    }
  }

  const origGetBoundingClientRect = Element.prototype.getBoundingClientRect
  const origGetClientRects = Element.prototype.getClientRects
  const origGetComputedStyle = window.getComputedStyle
  const OrigResizeObserver = window.ResizeObserver
  const OrigMutationObserver = window.MutationObserver
  const origRoObserve = OrigResizeObserver.prototype.observe
  const origRoUnobserve = OrigResizeObserver.prototype.unobserve
  const origRoDisconnect = OrigResizeObserver.prototype.disconnect
  const origMoObserve = OrigMutationObserver.prototype.observe
  const origMoDisconnect = OrigMutationObserver.prototype.disconnect
  const origRaf = window.requestAnimationFrame
  const origCancelRaf = window.cancelAnimationFrame

  Element.prototype.getBoundingClientRect = function (this: Element): DOMRect {
    recordElementRead(this)
    return origGetBoundingClientRect.call(this)
  }
  Element.prototype.getClientRects = function (this: Element): DOMRectList {
    recordElementRead(this)
    return origGetClientRects.call(this)
  }
  window.getComputedStyle = function (
    elt: Element,
    pseudoElt?: string | null,
  ): CSSStyleDeclaration {
    recordElementRead(elt)
    return origGetComputedStyle.call(window, elt, pseudoElt)
  }

  OrigResizeObserver.prototype.observe = function (
    this: ResizeObserver,
    target: Element,
    options?: ResizeObserverOptions,
  ) {
    let set = liveResizeTargets.get(this)
    if (!set) {
      set = new Set<Element>()
      liveResizeTargets.set(this, set)
    }
    set.add(target)
    return origRoObserve.call(this, target, options)
  }
  OrigResizeObserver.prototype.unobserve = function (
    this: ResizeObserver,
    target: Element,
  ) {
    const set = liveResizeTargets.get(this)
    if (set) {
      set.delete(target)
      if (set.size === 0) {
        liveResizeTargets.delete(this)
      }
    }
    return origRoUnobserve.call(this, target)
  }
  OrigResizeObserver.prototype.disconnect = function (this: ResizeObserver) {
    liveResizeTargets.delete(this)
    return origRoDisconnect.call(this)
  }

  OrigMutationObserver.prototype.observe = function (
    this: MutationObserver,
    target: Node,
    options?: MutationObserverInit,
  ) {
    let set = liveMutationTargets.get(this)
    if (!set) {
      set = new Set<Node>()
      liveMutationTargets.set(this, set)
    }
    set.add(target)
    return origMoObserve.call(this, target, options)
  }
  OrigMutationObserver.prototype.disconnect = function (
    this: MutationObserver,
  ) {
    liveMutationTargets.delete(this)
    return origMoDisconnect.call(this)
  }

  class TrackedResizeObserver extends OrigResizeObserver {
    constructor(callback: ResizeObserverCallback) {
      super(callback)
      if (active) {
        newObserversCreated += 1
      }
    }
  }
  class TrackedMutationObserver extends OrigMutationObserver {
    constructor(callback: MutationCallback) {
      super(callback)
      if (active) {
        newObserversCreated += 1
      }
    }
  }

  window.ResizeObserver = TrackedResizeObserver
  window.MutationObserver = TrackedMutationObserver

  const activeRafIds = new Set<number>()
  window.requestAnimationFrame = function (callback: FrameRequestCallback) {
    const wasActive = active
    if (wasActive) {
      rafScheduled += 1
    }
    let id = 0
    id = origRaf.call(window, (timestamp) => {
      activeRafIds.delete(id)
      if (active) {
        rafExecuted += 1
        const bucket = Math.round(timestamp * 10)
        const nextCount = (rafPerFrame.get(bucket) ?? 0) + 1
        rafPerFrame.set(bucket, nextCount)
        if (nextCount > maxRafCallbacksPerFrame) {
          maxRafCallbacksPerFrame = nextCount
        }
      }
      callback(timestamp)
    })
    activeRafIds.add(id)
    return id
  }
  window.cancelAnimationFrame = function (handle: number) {
    if (active && activeRafIds.has(handle)) {
      rafCancelled += 1
    }
    activeRafIds.delete(handle)
    return origCancelRaf.call(window, handle)
  }

  const restoreGetters = [
    patchGetter(HTMLElement.prototype, "offsetWidth", recordElementRead),
    patchGetter(HTMLElement.prototype, "offsetHeight", recordElementRead),
    patchGetter(HTMLElement.prototype, "offsetLeft", recordElementRead),
    patchGetter(HTMLElement.prototype, "offsetTop", recordElementRead),
    patchGetter(Element.prototype, "clientWidth", recordElementRead),
    patchGetter(Element.prototype, "clientHeight", recordElementRead),
    patchGetter(Element.prototype, "scrollWidth", recordElementRead),
    patchGetter(Element.prototype, "scrollHeight", recordElementRead),
  ]

  return {
    snapshot(
      gridEl: Element,
      affectedCells?: ReadonlySet<Element>,
    ): GridIntersectionsReadSnapshot {
      let liveResizeObservers = 0
      let cellOwnedObservers = 0
      for (const targets of liveResizeTargets.values()) {
        let watchesGrid = false
        let watchesOtherGrid = false
        let watchesOwnCell = false
        let watchesOtherInside = false
        for (const t of targets) {
          if (t === gridEl) {
            watchesGrid = true
          } else if (t.getAttribute("data-slot") === "grid") {
            watchesOtherGrid = true
          } else if (owningGridOf(t) === gridEl) {
            if (
              t.getAttribute("data-slot") === "grid-cell" &&
              t.parentElement === gridEl
            ) {
              watchesOwnCell = true
            } else {
              watchesOtherInside = true
            }
          }
        }
        if (watchesOtherGrid && !watchesGrid) {
          continue
        }
        if (watchesGrid || watchesOwnCell || watchesOtherInside) {
          liveResizeObservers += 1
          if (watchesOwnCell && !watchesGrid && !watchesOtherInside) {
            cellOwnedObservers += 1
          }
        }
      }

      let liveMutationObservers = 0
      for (const targets of liveMutationTargets.values()) {
        for (const t of targets) {
          if (t === gridEl || owningGridOf(t) === gridEl) {
            liveMutationObservers += 1
            break
          }
        }
      }

      const cellMap = new Map(cellReadsByGrid.get(gridEl) ?? [])
      let maxAffectedCellReads = 0
      let maxUnaffectedCellReads = 0
      for (const [cell, count] of cellMap) {
        if (!affectedCells || affectedCells.has(cell)) {
          if (count > maxAffectedCellReads) maxAffectedCellReads = count
        } else if (count > maxUnaffectedCellReads) {
          maxUnaffectedCellReads = count
        }
      }

      return {
        liveResizeObservers,
        cellOwnedObservers,
        liveMutationObservers,
        newObserversCreated,
        gridReads: gridReadsByGrid.get(gridEl) ?? 0,
        markReads: markReadsByGrid.get(gridEl) ?? 0,
        cellReads: cellMap,
        maxAffectedCellReads,
        maxUnaffectedCellReads,
        totalReads: totalReadsByGrid.get(gridEl) ?? 0,
        rafScheduled,
        rafExecuted,
        rafCancelled,
        maxRafCallbacksPerFrame,
      }
    },
    reset() {
      newObserversCreated = 0
      rafScheduled = 0
      rafExecuted = 0
      rafCancelled = 0
      rafPerFrame.clear()
      maxRafCallbacksPerFrame = 0
      gridReadsByGrid.clear()
      markReadsByGrid.clear()
      cellReadsByGrid.clear()
      totalReadsByGrid.clear()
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
    waitFrames(count = 3): Promise<void> {
      return new Promise((resolve) => {
        let remaining = count
        const step = () => {
          remaining -= 1
          if (remaining <= 0) {
            resolve()
          } else {
            origRaf.call(window, step)
          }
        }
        origRaf.call(window, step)
      })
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
      OrigResizeObserver.prototype.observe = origRoObserve
      OrigResizeObserver.prototype.unobserve = origRoUnobserve
      OrigResizeObserver.prototype.disconnect = origRoDisconnect
      OrigMutationObserver.prototype.observe = origMoObserve
      OrigMutationObserver.prototype.disconnect = origMoDisconnect
      window.ResizeObserver = OrigResizeObserver
      window.MutationObserver = OrigMutationObserver
      window.requestAnimationFrame = origRaf
      window.cancelAnimationFrame = origCancelRaf
    },
  }
}
