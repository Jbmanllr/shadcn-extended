import type { EdgeDirection } from "@/lib/responsive-config"

export interface ScrollPaddingStyleTarget {
  scrollPaddingTop: string
  scrollPaddingBottom: string
  scrollPaddingLeft: string
  scrollPaddingRight: string
}

export interface ScrollPaddingElementLike {
  readonly style: ScrollPaddingStyleTarget
}

type ScrollPaddingPropertyName = keyof ScrollPaddingStyleTarget

const EDGE_SCROLL_PADDING_PROP: Readonly<
  Record<EdgeDirection, ScrollPaddingPropertyName>
> = Object.freeze({
  top: "scrollPaddingTop",
  bottom: "scrollPaddingBottom",
  left: "scrollPaddingLeft",
  right: "scrollPaddingRight",
})

interface EdgeScrollPaddingBucket {
  readonly originalValue: string
  readonly entries: Map<symbol, string>
}

const registriesByElement = new WeakMap<
  ScrollPaddingElementLike,
  Map<EdgeDirection, EdgeScrollPaddingBucket>
>()

function combineScrollPaddingOffsets(offsets: Iterable<string>): string {
  const active: string[] = []
  for (const offset of offsets) {
    if (offset !== "0px" && offset.trim().length > 0) {
      active.push(offset)
    }
  }
  if (active.length === 0) {
    return "0px"
  }
  if (active.length === 1) {
    return active[0] ?? "0px"
  }
  return `calc(${active.join(" + ")})`
}

const NOOP_RELEASE = (): void => {}

/**
 * Synchronizes active-edge `scrollPadding*` on `target` (`document.documentElement`
 * for `window` scrolling or a custom scroll container element) with per-edge
 * reference counting, additive stacked same-edge `calc(...)` accumulation, and
 * clean restoration of any pre-existing inline `scrollPadding*` value on unmount,
 * edge switch, or bar closure (WCAG 2.2 SC 2.4.11).
 */
export function syncElementScrollPadding(
  target: ScrollPaddingElementLike,
  edge: EdgeDirection,
  offset: string,
): () => void {
  if (offset === "0px" || offset.trim().length === 0) {
    return NOOP_RELEASE
  }

  const prop = EDGE_SCROLL_PADDING_PROP[edge]
  let edgeMap = registriesByElement.get(target)
  if (edgeMap === undefined) {
    edgeMap = new Map<EdgeDirection, EdgeScrollPaddingBucket>()
    registriesByElement.set(target, edgeMap)
  }

  let bucket = edgeMap.get(edge)
  if (bucket === undefined) {
    bucket = {
      originalValue: target.style[prop],
      entries: new Map<symbol, string>(),
    }
    edgeMap.set(edge, bucket)
  }

  const token = Symbol("navbar-scroll-padding")
  bucket.entries.set(token, offset)
  target.style[prop] = combineScrollPaddingOffsets(bucket.entries.values())

  let released = false
  return () => {
    if (released) {
      return
    }
    released = true

    const currentBucket = edgeMap.get(edge)
    if (currentBucket === undefined) {
      return
    }
    currentBucket.entries.delete(token)
    if (currentBucket.entries.size === 0) {
      target.style[prop] = currentBucket.originalValue
      edgeMap.delete(edge)
    } else {
      target.style[prop] = combineScrollPaddingOffsets(
        currentBucket.entries.values(),
      )
    }
  }
}
