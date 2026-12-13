/** Hidden entries are [start, end). The two visible ranges flank that interval. */
export interface OverflowRange {
  readonly start: number
  readonly end: number
}

export interface OverflowLayout extends OverflowRange {
  readonly scrollable: boolean
}

/** Yield nonempty, contiguous ranges in the host's order of preference. */
export type OverflowPolicy = (count: number) => Iterable<OverflowRange>

export const SCROLLABLE_OVERFLOW: OverflowLayout = Object.freeze({
  start: 0,
  end: 0,
  scrollable: true,
})

interface OverflowSizes {
  readonly inlineSize: number
  readonly entries: readonly number[]
  readonly trigger: number
  readonly gap: number
  readonly separator?: number | undefined
  readonly policy: OverflowPolicy
}

export function fitOverflow({
  inlineSize,
  entries,
  trigger,
  gap,
  separator,
  policy,
}: OverflowSizes): OverflowLayout {
  const count = entries.length
  const boundary = separator === undefined ? gap : 2 * gap + separator
  // Prefix sums keep each policy candidate constant-time, including middle ranges.
  const sums = [0]
  let total = 0
  for (const width of entries) {
    total += width
    sums.push(total)
  }
  if (total + Math.max(0, count - 1) * boundary <= inlineSize) {
    return { start: 0, end: 0, scrollable: false }
  }
  for (const { start, end } of policy(count)) {
    const visible = count - (end - start)
    const width =
      sums[start] + (total - sums[end]) + trigger + visible * boundary
    if (width <= inlineSize) {
      return { start, end, scrollable: false }
    }
  }
  return SCROLLABLE_OVERFLOW
}

export interface OverflowSizingSource {
  readonly source: Element | null | undefined
  readonly label: HTMLElement | null
}

/**
 * Use stable inert probes in source order. Observe bare max-content wrappers
 * so changes in child padding, borders and margins resize their content boxes.
 */
export interface OverflowBoxes {
  readonly entries: readonly Element[]
  readonly sources?: readonly OverflowSizingSource[]
  readonly trigger: Element
  /** A live separator can change padding without changing its content size. */
  readonly separator?:
    { element: Element; box: ResizeObserverBoxOptions } | undefined
  /** Max-content flex with inherited column-gap and two zero-width children. */
  readonly gapProbe: Element
  readonly policy: OverflowPolicy
}

/**
 * Attach once after hydration with SCROLLABLE_OVERFLOW as the initial layout.
 * Keep probes mounted outside the flow even when their destinations move.
 * ResizeObserver batches invalidations from labels, fonts and sizing rules.
 */
export function createOverflowMeasurement(
  row: Element,
  onChange: (layout: OverflowLayout) => void,
) {
  let inputs: OverflowBoxes | undefined
  let layout = SCROLLABLE_OVERFLOW
  let order: readonly Element[] = []
  let inlineSize = 0
  let gap = NaN
  const styled = new WeakSet<HTMLElement>()
  const widths = new Map<Element, number | undefined>()

  function publish(next: OverflowLayout) {
    if (
      layout.start === next.start &&
      layout.end === next.end &&
      layout.scrollable === next.scrollable &&
      order.length === inputs?.entries.length &&
      order.every((box, i) => box === inputs?.entries[i])
    )
      return
    order = inputs?.entries ?? []
    layout = next
    onChange(layout)
  }

  function fit() {
    if (!inputs) return
    // A newly inserted probe has no width until its first observer delivery.
    // Do not request dismissal for that transient state. A delivered zero
    // still requires the scrollable fallback.
    if (inputs.entries.some((entry) => widths.get(entry) === undefined)) return
    const entries = inputs.entries.map((entry) => widths.get(entry) ?? 0)
    const trigger = widths.get(inputs.trigger) ?? 0
    const separator = inputs.separator
      ? widths.get(inputs.separator.element)
      : undefined
    if (
      !(inlineSize > 0) ||
      !Number.isFinite(gap) ||
      !(trigger > 0) ||
      entries.some((width) => !(width > 0)) ||
      (inputs.separator && !separator)
    ) {
      publish(SCROLLABLE_OVERFLOW)
      return
    }
    publish(
      fitOverflow({
        inlineSize,
        entries,
        trigger,
        separator,
        gap,
        policy: inputs.policy,
      }),
    )
  }

  function measure(changes: ResizeObserverEntry[]) {
    for (const change of changes) {
      const box = change.target
      if (box === row) {
        inlineSize = change.contentBoxSize[0]?.inlineSize ?? 0
      } else if (box === inputs?.gapProbe) {
        const value = getComputedStyle(row).columnGap
        // A computed length can differ from the gap laid out between flex
        // items. The sensor reports that spacing, except for percentages
        // whose basis would be the sensor itself instead of the row.
        gap =
          value === "normal" || value.endsWith("px")
            ? (change.contentBoxSize[0]?.inlineSize ?? NaN)
            : NaN
      } else if (widths.has(box)) {
        widths.set(box, change.borderBoxSize[0]?.inlineSize ?? 0)
      }
    }
    fit()
  }

  const observer =
    typeof ResizeObserver === "undefined"
      ? undefined
      : new ResizeObserver(measure)
  observer?.observe(row)

  function update(next: OverflowBoxes) {
    // A renderer can supply classes and inline styles only when mounted in
    // the real row. Keep that snapshot through moves, until the host replaces
    // the inert label. Never run a router for measurement.
    for (const { source, label } of next.sources ?? []) {
      if (!(source instanceof HTMLElement) || !label || styled.has(label))
        continue
      label.className = source.className
      label.style.cssText = source.style.cssText
      styled.add(label)
    }
    const boxes = new Set(next.entries)
    boxes.add(next.trigger)
    if (next.separator) boxes.add(next.separator.element)
    for (const box of widths.keys()) {
      if (!boxes.has(box)) {
        observer?.unobserve(box)
        widths.delete(box)
      }
    }
    for (const box of boxes) {
      if (widths.has(box)) continue
      widths.set(box, undefined)
      observer?.observe(
        box,
        box === next.separator?.element ? next.separator : undefined,
      )
    }
    if (inputs?.gapProbe !== next.gapProbe) {
      if (inputs) observer?.unobserve(inputs.gapProbe)
      gap = NaN
      observer?.observe(next.gapProbe)
    }
    inputs = next
    fit()
  }

  function disconnect() {
    observer?.disconnect()
    inputs = undefined
    widths.clear()
  }

  return { update, disconnect }
}
