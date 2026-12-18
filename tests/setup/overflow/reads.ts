import { onTestFinished, vi } from "vitest"

export const unmeasured = {
  observers: 0,
  boxes: new Map(),
  styles: new Map(),
  spacing: 0,
}

export function overflowProbes(row: Element) {
  const container = row.querySelector(":scope > [inert]")
  if (!container) throw new Error("Missing inert overflow probes")
  const [gap, trigger, ...entries] = Array.from(container.children)
  return { gap, trigger, entries }
}

// A link can leave the row between the read and the end of the update.
function readLog() {
  const sources = new Map<Element, Map<Element, number>>()
  return {
    add(source: Element) {
      for (let row: Element | null = source; row; row = row.parentElement) {
        const counts = sources.get(row) ?? new Map<Element, number>()
        counts.set(source, (counts.get(source) ?? 0) + 1)
        sources.set(row, counts)
      }
    },
    counts: (row: Element) => new Map(sources.get(row)),
    reset: () => sources.clear(),
  }
}

/**
 * Sample before test assertions request geometry. Count observers that actually
 * watch this allocation, excluding unrelated popup positioning observers.
 */
export function trackOverflowReads() {
  const boxes = readLog()
  const content = readLog()
  const styles = readLog()
  const watch = vi.spyOn(ResizeObserver.prototype, "observe")
  const stop = vi.spyOn(ResizeObserver.prototype, "disconnect")
  const getStyle = window.getComputedStyle
  const style = vi
    .spyOn(window, "getComputedStyle")
    .mockImplementation((element, pseudo) => {
      styles.add(element)
      return getStyle.call(window, element, pseudo)
    })
  // contentBoxSize on the row is the allocation supplied by the browser.
  function getter(owner: Element | ResizeObserverEntry, key: string) {
    const read = Object.getOwnPropertyDescriptor(owner, key)?.get
    if (!read) throw new Error("Missing geometry getter " + key)
    return function (this: Element | ResizeObserverEntry) {
      const log = key === "contentBoxSize" ? content : boxes
      log.add(this instanceof Element ? this : this.target)
      return read.call(this)
    }
  }
  const offset = getter(HTMLElement.prototype, "offsetWidth")
  const delivered = getter(ResizeObserverEntry.prototype, "borderBoxSize")
  const allocation = getter(ResizeObserverEntry.prototype, "contentBoxSize")
  const geometry = [
    vi
      .spyOn(ResizeObserverEntry.prototype, "contentBoxSize", "get")
      .mockImplementation(allocation),
    vi
      .spyOn(HTMLElement.prototype, "offsetWidth", "get")
      .mockImplementation(offset),
    vi
      .spyOn(ResizeObserverEntry.prototype, "borderBoxSize", "get")
      .mockImplementation(delivered),
    ...(["getBoundingClientRect", "getClientRects"] as const).map((method) => {
      const read = Element.prototype[method]
      return vi.spyOn(Element.prototype, method).mockImplementation(function (
        this: Element,
      ) {
        boxes.add(this)
        return Reflect.apply(read, this, [])
      })
    }),
    ...(["clientWidth", "scrollWidth"] as const).map((key) => {
      const track = getter(Element.prototype, key)
      return vi.spyOn(Element.prototype, key, "get").mockImplementation(track)
    }),
  ]
  const reads = [style, ...geometry]
  onTestFinished(() => {
    for (const spy of [...reads, watch, stop]) spy.mockRestore()
  })
  function observers(row: Element) {
    const targets = new Map<ResizeObserver, number>()
    watch.mock.calls.forEach(([target], index) => {
      if (target === row)
        targets.set(
          watch.mock.contexts[index] as ResizeObserver,
          watch.mock.invocationCallOrder[index],
        )
    })
    return targets
  }
  return {
    counts(row: Element) {
      const sizes = boxes.counts(row)
      for (const [target, count] of content.counts(row)) {
        if (target !== row) sizes.set(target, (sizes.get(target) ?? 0) + count)
      }
      // The first inert probe measures spacing, independently of entry boxes.
      const gap = row.querySelector(":scope > [inert] > :first-child")
      const spacing = gap ? (sizes.get(gap) ?? 0) : 0
      if (gap) sizes.delete(gap)
      return {
        observers: observers(row).size,
        boxes: sizes,
        spacing,
        styles: styles.counts(row),
      }
    },
    remaining(row: Element) {
      const active = observers(row)
      stop.mock.contexts.forEach((instance, index) => {
        const observer = instance as ResizeObserver
        const start = active.get(observer)
        if (start !== undefined && stop.mock.invocationCallOrder[index] > start)
          active.delete(observer)
      })
      return active.size
    },
    reset() {
      boxes.reset()
      content.reset()
      styles.reset()
      for (const spy of reads) spy.mockClear()
    },
  }
}
