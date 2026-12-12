import { onTestFinished, vi } from "vitest"

function countWithin(row: Element, sources: readonly Element[]) {
  const counts = new Map<Element, number>()
  for (const source of sources) {
    if (row.contains(source)) counts.set(source, (counts.get(source) ?? 0) + 1)
  }
  return counts
}

/**
 * Sample before test assertions request geometry. Count observers that actually
 * watch this allocation, excluding unrelated popup positioning observers.
 */
export function trackOverflowReads() {
  const watch = vi.spyOn(ResizeObserver.prototype, "observe")
  const stop = vi.spyOn(ResizeObserver.prototype, "disconnect")
  const style = vi.spyOn(window, "getComputedStyle")
  const delivered = vi.spyOn(
    ResizeObserverEntry.prototype,
    "borderBoxSize",
    "get",
  )
  const geometry = [
    vi.spyOn(Element.prototype, "getBoundingClientRect"),
    vi.spyOn(Element.prototype, "getClientRects"),
    vi.spyOn(Element.prototype, "clientWidth", "get"),
    vi.spyOn(Element.prototype, "scrollWidth", "get"),
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get"),
  ]
  const reads = [style, delivered, ...geometry]
  onTestFinished(() => {
    for (const spy of [...reads, watch, stop]) spy.mockRestore()
  })
  function observers(row: Element) {
    const targets = new Set<ResizeObserver>()
    watch.mock.calls.forEach(([target], index) => {
      if (target === row)
        targets.add(watch.mock.contexts[index] as ResizeObserver)
    })
    return targets
  }
  return {
    counts(row: Element) {
      // contentBoxSize on the row is the allocation supplied by the browser.
      const sizes = (delivered.mock.contexts as ResizeObserverEntry[]).map(
        (entry) => entry.target,
      )
      const boxes = geometry.flatMap((spy) => spy.mock.contexts as Element[])
      return {
        observers: observers(row).size,
        boxes: countWithin(row, [...sizes, ...boxes]),
        styles: countWithin(
          row,
          style.mock.calls.map(([element]) => element),
        ),
      }
    },
    remaining(row: Element) {
      const active = observers(row)
      for (const instance of stop.mock.contexts)
        active.delete(instance as ResizeObserver)
      return active.size
    },
    reset() {
      for (const spy of reads) spy.mockClear()
    },
  }
}
