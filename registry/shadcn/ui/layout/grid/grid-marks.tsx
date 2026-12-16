import {
  cloneElement,
  createElement,
  type ComponentProps,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
} from "react"
import { cn } from "cn"

import {
  CornerMarks,
  type CornerMarksFinish,
} from "@/components/ui/shadcn-extended/corner-marks"
import type {
  GridModeBreakpoint,
  GridResponsiveMode,
  GridResponsiveValue,
} from "@/components/ui/shadcn-extended/grid-breakpoints"
import {
  getBreakpointEntry,
  getModeBreakpointKeys,
  isFinitePositiveInt,
  resolveResponsiveProp,
  warnGridDev,
  type ResolvedResponsive,
} from "@/components/ui/shadcn-extended/grid-responsive"

export type GridMarkFinish = "crosshair" | "dots"

/**
 * Public decoration marker symbol used by optional out-of-flow Grid children
 * (such as `GridIntersections`) so `Grid` skips them when estimating row
 * boundaries without importing detector code.
 */
export const GRID_DECORATION_MARKER: unique symbol = Symbol.for(
  "shadcn-extended.grid.decoration",
) as typeof GRID_DECORATION_MARKER

export type GridMarkCoord = number | "start" | "end"

export type GridMarkResponsiveCoord<
  M extends GridResponsiveMode = GridResponsiveMode,
> = GridResponsiveValue<GridMarkCoord, GridModeBreakpoint<NoInfer<M>>>

type GridMarkOwnProps<M extends GridResponsiveMode = GridResponsiveMode> = {
  /** 1-based column line number, `"start"`, `"end"`, or responsive coordinate map requiring `base`. */
  readonly x: GridMarkResponsiveCoord<M>
  /** 1-based row line number, `"start"`, `"end"`, or responsive coordinate map requiring `base`. */
  readonly y: GridMarkResponsiveCoord<M>
  /** Built-in symbol drawn when no custom decorative `children` are supplied. Defaults to `"crosshair"`. */
  readonly finish?: GridMarkFinish | undefined
  /** Optional inline styles merged with `GridMark`'s private placement custom properties. */
  readonly style?: CSSProperties | undefined
  /** Optional custom decorative content centered on `(x, y)`. */
  readonly children?: ReactNode
  /** Omitted in V1 per ADR-0032. */
  readonly render?: never
  /** Omitted in V1 per ADR-0032. */
  readonly asChild?: never
  /** Reserved public slot attribute managed by `GridMark`. */
  readonly "data-slot"?: never
  /** Reserved symbol finish attribute managed by `GridMark`. */
  readonly "data-finish"?: never
  readonly "data-grid-mark-sized"?: never
  /** Reserved decorative accessibility attribute managed by `GridMark`. */
  readonly "aria-hidden"?: never
  readonly tabIndex?: never
  readonly inert?: never
}

export type GridMarkProps<M extends GridResponsiveMode = GridResponsiveMode> =
  Omit<ComponentProps<"span">, keyof GridMarkOwnProps<M>> & GridMarkOwnProps<M>

type MarkCoordKind = 0 | 1 | 2 | 3

interface EncodedScalarCoord {
  readonly col: string
  readonly kind: MarkCoordKind
}

const INVALID_MARK_COORD: EncodedScalarCoord = { col: "auto", kind: 0 }

// Zero denotes an invalid tier. The end line follows all existing numeric lines.
const END = Infinity

interface EncodedMarkElementAxis {
  readonly vars: Record<string, string>
  readonly classes: readonly string[]
  readonly hasAnyValid: boolean
}

interface EncodedAxis {
  readonly vars: Record<string, string>
  readonly classes: readonly string[]
  readonly lines: readonly number[]
  readonly keys: string
  readonly hasEnd: boolean
  readonly hasNumericGe2: boolean
  readonly hasAnyValid: boolean
  readonly isStaticStart: boolean
  readonly isStaticEnd: boolean
}

type MarkCssStyle = CSSProperties & Record<`--_${string}`, string | undefined>

interface MarkRuntimeBinding {
  readonly showExpr: string
}

const INTERNAL_BINDING_PROP = "__gridMarkBinding"
const VALID_MARK_BINDINGS = new WeakSet<MarkRuntimeBinding>()

function encodeScalarCoord(
  value: unknown,
  axis: "x" | "y",
  tier: string | undefined,
  silent: boolean,
): EncodedScalarCoord {
  if (value === "start" || value === 1) {
    return { col: "1", kind: 1 }
  }
  if (value === "end") {
    return { col: "auto", kind: 2 }
  }
  if (isFinitePositiveInt(value)) {
    return { col: String(value), kind: 3 }
  }
  if (!silent) {
    const label = tier ? `GridMark.${axis}.${tier}` : `GridMark.${axis}`
    warnGridDev(
      `Invalid \`${label}\` value (${String(value)}); expected a finite positive integer, "start", or "end". Hiding mark until valid.`,
    )
  }
  return INVALID_MARK_COORD
}

function resolveMarkAxis(
  value: unknown,
  axis: "x" | "y",
  mode: GridResponsiveMode | undefined,
  silent: boolean,
): ResolvedResponsive<EncodedScalarCoord> {
  return resolveResponsiveProp({
    input: value,
    propName: `GridMark.${axis}`,
    mode,
    missingBaseFallback: INVALID_MARK_COORD,
    normalize: (raw, tier) => encodeScalarCoord(raw, axis, tier, silent),
    silent,
  })
}

function coordToLine(coord: EncodedScalarCoord): number {
  if (coord.kind === 2) return END
  return coord.kind === 0 ? 0 : Number(coord.col)
}

function encodeMarkElementAxis(
  value: unknown,
  axis: "x" | "y",
): EncodedMarkElementAxis {
  const resolved = resolveMarkAxis(value, axis, undefined, false)
  const slot = axis === "x" ? "markX" : "markY"
  const vars: Record<string, string> = {
    [`--_m${axis}c-base`]: resolved.base.col,
    [`--_m${axis}k-base`]: String(resolved.base.kind),
  }
  const classes: string[] = []
  let hasAnyValid = resolved.base.kind !== 0

  for (let i = 0; i < resolved.tierKeys.length; i += 1) {
    const tier = resolved.tierKeys[i]!
    const coord = resolved.tiers[tier]!
    if (coord.kind !== 0) {
      hasAnyValid = true
    }
    const containerEntry = getBreakpointEntry("container", tier)
    if (containerEntry) {
      vars[`--_m${axis}c-c-${tier}`] = coord.col
      vars[`--_m${axis}k-c-${tier}`] = String(coord.kind)
      classes.push(containerEntry[slot])
    }
    const viewportEntry = getBreakpointEntry("viewport", tier)
    if (viewportEntry) {
      vars[`--_m${axis}c-v-${tier}`] = coord.col
      vars[`--_m${axis}k-v-${tier}`] = String(coord.kind)
      classes.push(viewportEntry[slot])
    }
  }

  return { vars, classes, hasAnyValid }
}

function encodeMarkProbeAxis(
  value: unknown,
  axis: "x" | "y",
  mode: GridResponsiveMode,
): EncodedAxis {
  const resolved = resolveMarkAxis(value, axis, mode, true)
  const slot = axis === "x" ? "markX" : "markY"
  const modePrefix = mode === "container" ? "c" : "v"
  const vars: Record<string, string> = {}
  const classes: string[] = []
  const keys: string[] = ["base"]
  const lines: number[] = [coordToLine(resolved.base)]

  const writeProbeVars = (suffix: string, coord: EncodedScalarCoord) => {
    // Probe arithmetic needs a number even on invalid and end tiers.
    // Their kind suppresses the numeric measurement in both cases.
    vars[`--_m${axis}c-${suffix}`] = coord.col === "auto" ? "1" : coord.col
    vars[`--_m${axis}k-${suffix}`] = String(coord.kind)
  }

  writeProbeVars("base", resolved.base)

  for (let i = 0; i < resolved.tierKeys.length; i += 1) {
    const tier = resolved.tierKeys[i]!
    const entry = getBreakpointEntry(mode, tier)
    if (!entry) continue
    const coord = resolved.tiers[tier]!
    writeProbeVars(`${modePrefix}-${tier}`, coord)
    classes.push(entry[slot])
    keys.push(tier)
    lines.push(coordToLine(coord))
  }

  return {
    vars,
    classes,
    keys: keys.join(","),
    lines,
    hasEnd: lines.includes(END),
    hasNumericGe2: lines.some((line) => line >= 2 && line !== END),
    hasAnyValid: lines.some(Boolean),
    isStaticStart: lines.every((line) => line === 1),
    isStaticEnd: lines.every((line) => line === END),
  }
}

function hasCustomChildren(children: ReactNode): boolean {
  return children !== undefined && children !== null && children !== false
}

function resolveGridMarkFinish(
  finish: unknown,
  children: ReactNode,
): "crosshair" | "dots" | "custom" {
  if (hasCustomChildren(children)) {
    return "custom"
  }
  if (finish === "dots") {
    return "dots"
  }
  return "crosshair"
}

function axisExistsExpr(
  p: "x" | "y",
  remaining: string,
  leading: string | undefined,
) {
  if (!leading) return `sign(var(--_m${p}-kind))`
  // A zero-size grid makes every pair of spans equal. Keep explicit
  // lines alive there using the active CSS track count. For implicit
  // lines compare with the containing block, independent of frame width.
  const tracks = p === "x" ? "var(--_grid-cols)" : "var(--_grid-rows, 0)"
  const explicit = `sign(max(0, ${tracks} + 2 - var(--_m${p}-col)))`
  return `(var(--_m${p}-is-start) + var(--_m${p}-is-end) + var(--_m${p}-is-num) * max(${explicit}, sign(max(0px, 100% - min(${remaining}, ${leading}) - 0.05px))))`
}

// A probe spans from the line to the outer edge, including trailing padding.
// Reserve zero for absent coordinates by adding 1px to valid measurements.
function probeSizeExpr(
  p: "x" | "y",
  remaining: string,
  leading: string | undefined,
): string {
  const exists = axisExistsExpr(p, remaining, leading)
  const end = `var(--_m-pad-${p})`
  return `calc(${exists} * (1px + var(--_m${p}-is-end) * ${end} + (1 - var(--_m${p}-is-end)) * ${remaining}))`
}

interface Point {
  readonly x: string
  readonly y: string
}

function distance(a: Point, b: Point): string {
  const x = `abs(${a.x} - ${b.x})`
  const y = `abs(${a.y} - ${b.y})`
  return a.x === b.x ? y : a.y === b.y ? x : `${x} + ${y}`
}

function unclaimed(
  point: Point,
  prior: readonly Point[],
  alive?: string,
): string {
  const terms = prior.map((other) => distance(point, other))
  if (alive) terms.push(alive)
  return terms.length ? `sign(min(${terms.join(", ")}))` : "1"
}

function lastGuaranteedLine(
  tracks: ResolvedResponsive<number | undefined>,
): number {
  let count = tracks.base ?? 0
  for (const key of tracks.tierKeys) {
    count = Math.min(count, tracks.tiers[key] ?? 0)
  }
  return count + 1
}

type Rows = Map<number, Map<number, Point>>

// A nearer occupied point inside the rectangle to an earlier one always
// coincides if that earlier one does. Walk outwards in each direction,
// narrowing the horizontal range on each row (including collapsed tracks).
// Keep end separate from uncertain numeric lines: an absent line between
// the target and end cannot establish a claim.
function collectNearest(
  rows: Rows,
  x: number,
  y: number,
  lastX: number,
  lastY: number,
  candidates: Set<Point>,
) {
  const match = rows.get(y)?.get(x)
  if (match) {
    candidates.add(match)
    return
  }
  const above = { left: 0, right: END }
  const below = { ...above }
  for (const row of [...rows.keys()].sort((a, b) =>
    y === END ? b - a : Math.abs(a - y) - Math.abs(b - y),
  )) {
    const independent = row === END || (y === END && row > lastY)
    const range = independent
      ? { left: 0, right: END }
      : row < y
        ? above
        : below
    const columns = rows.get(row)!
    if (range.left === range.right) continue
    const exact = columns.get(x)
    if (exact) {
      candidates.add(exact)
      range.left = range.right = x
      continue
    }
    let left = range.left
    let right = range.right
    for (const [col, point] of columns) {
      if (col === END || (x === END && col > lastX)) {
        candidates.add(point)
      } else if (col < x) {
        left = Math.max(left, col)
      } else {
        right = Math.min(right, col)
      }
    }
    if (left > range.left) candidates.add(columns.get(left)!)
    if (right < range.right) candidates.add(columns.get(right)!)
    range.left = left
    range.right = right
    if (row === y) Object.assign(above, range)
  }
}

type TierAxis = Pick<EncodedAxis, "keys" | "lines">

interface Selection {
  readonly tiers: Map<string, number>
  readonly rows: Rows
}

// The same breakpoint names select the same active tier, independent of
// the host's widths, their order, and any variants removed by its theme.
// Index the possible selections together up to the cost of one fully
// responsive x/y pair. Further groups are queried independently so the
// number of combinations never grows exponentially with the mark count.
function priorityIndex(
  marks: readonly CollectedMark[],
  mode: GridResponsiveMode,
  lastX: number,
  lastY: number,
) {
  const capacity = (getModeBreakpointKeys(mode).length + 1) ** 2
  interface Claim {
    point: Point
    mark: CollectedMark
  }
  interface Group {
    size: number
    axes: Map<string, number>
    states: Selection[]
    claims: Claim[]
  }
  const groups: Group[] = []
  let allTiersValid = true
  const owners = marks.map(({ x, y, isAlwaysInvalid }) => {
    if (isAlwaysInvalid) return
    if (x.lines.includes(0) || y.lines.includes(0)) allTiersValid = false
    const axes = new Map([
      [x.keys, x.lines.length],
      [y.keys, y.lines.length],
    ])
    const fixed = x.lines.length === 1 && y.lines.length === 1
    let group = groups.find(({ size, axes: known }) => {
      // Fixed points need only one index, regardless of responsive tiers.
      if (fixed !== (size === 1)) return false
      for (const [key, count] of axes) if (!known.has(key)) size *= count
      return size <= capacity
    })
    if (!group) {
      group = { size: 1, axes: new Map(), states: [], claims: [] }
      groups.push(group)
    }
    for (const [key, count] of axes) {
      if (group.axes.has(key)) continue
      group.axes.set(key, count)
      group.size *= count
    }
    return group
  })

  const register = (states: Selection[], { point, mark: { x, y } }: Claim) => {
    for (const { tiers, rows } of states) {
      const col = x.lines[tiers.get(x.keys)!]
      const row = y.lines[tiers.get(y.keys)!]
      if (!col || !row) continue
      const columns = rows.get(row) ?? new Map<number, Point>()
      if (!columns.has(col)) columns.set(col, point)
      rows.set(row, columns)
    }
  }

  // Most groups with independent thresholds are only compared directly.
  // Build their index on the first search and replay earlier claims once.
  const selectionsFor = (group: Group) => {
    if (group.states.length) return group.states
    group.states = [{ tiers: new Map(), rows: new Map() }]
    for (const [key, count] of group.axes) {
      group.states = group.states.flatMap(({ tiers }) =>
        Array.from({ length: count }, (_, i) => ({
          tiers: new Map(tiers).set(key, i),
          rows: new Map(),
        })),
      )
    }
    for (const claim of group.claims) register(group.states, claim)
    return group.states
  }

  const candidatesFor = (x: TierAxis, y: TierAxis) => {
    const candidates = new Set<Point>()
    for (const group of groups) {
      if (!group.claims.length) continue
      // Bound the search across unrelated breakpoints too. Beyond one
      // full x/y selection table, compare the rendered points directly.
      const visits =
        group.size *
        (group.axes.has(x.keys) ? 1 : x.lines.length) *
        (group.axes.has(y.keys) ? 1 : y.lines.length)
      // A single prior point needs no index unless some selections
      // can exclude it because a coordinate is invalid.
      if (visits > capacity || (allTiersValid && group.claims.length === 1)) {
        for (const { point } of group.claims) candidates.add(point)
        continue
      }
      for (const { tiers, rows } of selectionsFor(group)) {
        if (!rows.size) continue
        const options = ({ keys, lines }: TierAxis) => {
          const index = tiers.get(keys)
          return index === undefined ? lines : [lines[index]]
        }
        for (const col of options(x)) {
          for (const row of options(y)) {
            if (col && row)
              collectNearest(rows, col, row, lastX, lastY, candidates)
          }
        }
      }
    }
    return [...candidates]
  }

  const claim = (index: number, point: Point) => {
    const group = owners[index]!
    const entry = { point, mark: marks[index] }
    group.claims.push(entry)
    if (group.states.length) register(group.states, entry)
  }
  return { candidatesFor, claim }
}

/**
 * Explicit decorative mark placed on real CSS Grid lines (including implicit
 * and collapsed tracks) independently of guide, cut, or frame visibility.
 *
 * Always renders an `aria-hidden="true"` `<span data-slot="grid-mark">` outside
 * tab order and the accessibility tree, with pointer events transparent so links
 * and controls underneath remain operable.
 */
export function GridMark<M extends GridResponsiveMode = GridResponsiveMode>({
  x,
  y,
  finish,
  className,
  style,
  children,
  render: _ignoredRender,
  asChild: _ignoredAsChild,
  "data-slot": _ignoredSlot,
  "data-finish": _ignoredFinish,
  "data-grid-mark-sized": _ignoredSizing,
  "aria-hidden": _ignoredAriaHidden,
  tabIndex: _ignoredTabIndex,
  ...rawRest
}: GridMarkProps<M>) {
  const restRecord = rawRest as Record<string, unknown>
  const rawBinding = restRecord[INTERNAL_BINDING_PROP]
  const binding =
    typeof rawBinding === "object" &&
    rawBinding !== null &&
    VALID_MARK_BINDINGS.has(rawBinding as MarkRuntimeBinding)
      ? (rawBinding as MarkRuntimeBinding)
      : undefined

  let cleanProps: Record<string, unknown>
  if (Object.hasOwn(restRecord, INTERNAL_BINDING_PROP)) {
    const copy = { ...restRecord }
    delete copy[INTERNAL_BINDING_PROP]
    cleanProps = copy
  } else {
    cleanProps = restRecord
  }

  const encodedX = encodeMarkElementAxis(x, "x")
  const encodedY = encodeMarkElementAxis(y, "y")
  const resolvedFinish = resolveGridMarkFinish(finish, children)

  const markStyle: MarkCssStyle = {
    ...encodedX.vars,
    ...encodedY.vars,
  }

  if (!encodedX.hasAnyValid || !encodedY.hasAnyValid) {
    markStyle["--_m-show"] = "0"
  } else if (binding?.showExpr !== undefined) {
    markStyle["--_m-show"] = binding.showExpr
  }

  const mergedStyle = style ? { ...markStyle, ...style } : markStyle
  const mergedClassName = cn(
    ...encodedX.classes,
    ...encodedY.classes,
    className,
  )

  return createElement(
    "span",
    {
      ...cleanProps,
      inert: true,
      "aria-hidden": "true",
      "data-slot": "grid-mark",
      "data-finish": resolvedFinish,
      // Authored styles can set one dimension independently of the other.
      "data-grid-mark-sized": className || style ? "" : undefined,
      ...(mergedClassName ? { className: mergedClassName } : {}),
      style: mergedStyle,
    },
    children,
  )
}

Object.assign(GridMark, { [GRID_DECORATION_MARKER]: true })

interface CollectedMark {
  readonly x: EncodedAxis
  readonly y: EncodedAxis
  readonly isAlwaysInvalid: boolean
  readonly staticCorner: "ss" | "se" | "es" | "ee" | null
}

const COLLECTED_MARKS_BRAND = Symbol("shadcn-extended.grid.collected-marks")

/**
 * Opaque summary of direct `GridMark` children collected during declaration
 * traversal. Encoded axes remain private to this module.
 */
export interface GridCollectedMarks {
  readonly [COLLECTED_MARKS_BRAND]: true
  readonly count: number
  readonly followsEndY: boolean
}

export interface GridMarkCollector {
  add(node: ReactElement): void
  finish(): GridCollectedMarks
}

const COLLECTED_MARKS_STORAGE = new WeakMap<
  GridCollectedMarks,
  readonly CollectedMark[]
>()

export const EMPTY_COLLECTED_MARKS: GridCollectedMarks =
  Object.freeze<GridCollectedMarks>({
    [COLLECTED_MARKS_BRAND]: true,
    count: 0,
    followsEndY: false,
  })

function detectStaticCorner(
  x: EncodedAxis,
  y: EncodedAxis,
): "ss" | "se" | "es" | "ee" | null {
  if (x.isStaticStart && y.isStaticStart) return "ss"
  if (x.isStaticEnd && y.isStaticStart) return "se"
  if (x.isStaticStart && y.isStaticEnd) return "es"
  if (x.isStaticEnd && y.isStaticEnd) return "ee"
  return null
}

function encodeCollectedMark(
  node: ReactElement,
  mode: GridResponsiveMode,
): CollectedMark {
  const props = node.props as {
    readonly x?: unknown
    readonly y?: unknown
  }
  const x = encodeMarkProbeAxis(props.x, "x", mode)
  const y = encodeMarkProbeAxis(props.y, "y", mode)
  const isAlwaysInvalid = !x.hasAnyValid || !y.hasAnyValid
  return {
    x,
    y,
    isAlwaysInvalid,
    staticCorner: isAlwaysInvalid ? null : detectStaticCorner(x, y),
  }
}

export function createGridMarkCollector(
  mode: GridResponsiveMode,
): GridMarkCollector {
  let items: CollectedMark[] | null = []
  let followsEndY = false
  let finished: GridCollectedMarks | undefined

  return {
    add(node) {
      if (items === null) return
      const mark = encodeCollectedMark(node, mode)
      items.push(mark)
      if (!mark.isAlwaysInvalid && mark.y.hasEnd) {
        followsEndY = true
      }
    },
    finish() {
      if (finished !== undefined) return finished
      const collected = items
      items = null
      if (!collected || collected.length === 0) {
        finished = EMPTY_COLLECTED_MARKS
        return finished
      }
      const handle: GridCollectedMarks = Object.freeze<GridCollectedMarks>({
        [COLLECTED_MARKS_BRAND]: true,
        count: collected.length,
        followsEndY,
      })
      COLLECTED_MARKS_STORAGE.set(handle, collected)
      finished = handle
      return handle
    },
  }
}

export function bindGridMark(
  element: ReactElement,
  binding: MarkRuntimeBinding,
) {
  const updates: Record<string, unknown> = { [INTERNAL_BINDING_PROP]: binding }
  return cloneElement(element, updates)
}

export interface PreparedGridMarks {
  readonly bindings: readonly (MarkRuntimeBinding | undefined)[]
  readonly needsDecorationCount: boolean
  readonly markProbeNodes: readonly ReactNode[]
  readonly cornerMarksNode: ReactNode
  readonly needsGutterForMarks: boolean
  readonly needsContainerQueryOnGrid: boolean
}

export interface PrepareGridMarksOptions {
  readonly marks: GridCollectedMarks
  readonly cornerMarks: CornerMarksFinish | undefined
  readonly responsive: GridResponsiveMode
  readonly columns: ResolvedResponsive<number>
  readonly rows: ResolvedResponsive<number | undefined>
  readonly cellCount: number
  readonly rowEnds: ReadonlySet<number> | undefined
  readonly hasOpaqueChildren: boolean
  readonly rowAnchor?: ((line: number) => string | undefined) | undefined
}

const EMPTY_BINDINGS: readonly (MarkRuntimeBinding | undefined)[] =
  Object.freeze([])
const EMPTY_PROBE_NODES: readonly ReactNode[] = Object.freeze([])
const EMPTY_PREPARED_GRID_MARKS: PreparedGridMarks = Object.freeze({
  bindings: EMPTY_BINDINGS,
  needsDecorationCount: false,
  markProbeNodes: EMPTY_PROBE_NODES,
  cornerMarksNode: null,
  needsGutterForMarks: false,
  needsContainerQueryOnGrid: false,
})

/**
 * Resolves script-free mark placement probes, arbitrary JSX-order priority,
 * and 1-span `CornerMarks` precedence for all direct `GridMark` children.
 */
export function prepareGridMarks({
  marks,
  cornerMarks,
  responsive,
  columns,
  rows,
  cellCount,
  rowEnds,
  hasOpaqueChildren,
  rowAnchor,
}: PrepareGridMarksOptions): PreparedGridMarks {
  const items = marks.count > 0 ? COLLECTED_MARKS_STORAGE.get(marks) : undefined
  if (!items || items.length === 0) {
    if (cornerMarks === undefined) {
      return EMPTY_PREPARED_GRID_MARKS
    }
    return {
      bindings: EMPTY_BINDINGS,
      needsDecorationCount: false,
      markProbeNodes: EMPTY_PROBE_NODES,
      cornerMarksNode: createElement(CornerMarks, {
        key: "grid-corners",
        finish: cornerMarks,
      }),
      needsGutterForMarks: false,
      needsContainerQueryOnGrid: false,
    }
  }

  const lastX = lastGuaranteedLine(columns)
  const lastY = lastGuaranteedLine(rows)

  let needsGutterForMarks = false
  let needsContainerQueryOnGrid = false
  let activeValidCount = 0
  let hasDynamicCornerCandidate = false
  let hasEndX = false
  let hasEndY = false
  const staticClaimed = { ss: false, se: false, es: false, ee: false }
  let endXCandidates: Set<number> | undefined
  let endYCandidates: Set<number> | undefined

  for (let i = 0; i < items.length; i += 1) {
    const m = items[i]
    if (m.isAlwaysInvalid) {
      continue
    }
    if (
      responsive === "container" &&
      (m.x.lines.length > 1 || m.y.lines.length > 1)
    ) {
      needsContainerQueryOnGrid = true
    }
    activeValidCount += 1
    if (m.x.hasNumericGe2 || m.y.hasNumericGe2) {
      needsGutterForMarks = true
    }
    if (m.staticCorner !== null) {
      staticClaimed[m.staticCorner] = true
    } else {
      hasDynamicCornerCandidate = true
    }
    if (m.x.hasEnd) {
      hasEndX = true
    }
    if (m.y.hasEnd) {
      hasEndY = true
    }
    for (let j = 0; j < m.x.lines.length; j += 1) {
      const line = m.x.lines[j]
      if (Number.isFinite(line) && line > lastX) {
        endXCandidates ??= new Set<number>()
        endXCandidates.add(line)
      }
    }
    for (let j = 0; j < m.y.lines.length; j += 1) {
      const line = m.y.lines[j]
      if (Number.isFinite(line) && line > lastY) {
        endYCandidates ??= new Set<number>()
        endYCandidates.add(line)
      }
    }
  }

  const allFourStaticClaimed =
    staticClaimed.ss && staticClaimed.se && staticClaimed.es && staticClaimed.ee
  const needsCornerGate =
    cornerMarks !== undefined &&
    !allFourStaticClaimed &&
    hasDynamicCornerCandidate
  const needsPriority = activeValidCount >= 2 || needsCornerGate

  const markProbeNodes: ReactNode[] = []
  const bindings: (MarkRuntimeBinding | undefined)[] = []
  let needsDecorationCount = false
  const lines = new Map<number | string, string>()
  const lineAnchor = (line: number | string) => {
    const existing = lines.get(line)
    if (existing) return existing
    const name = `--_mp${lines.size}`
    markProbeNodes.push(
      <span
        key={name}
        data-grid-mark-probe="r"
        aria-hidden="true"
        style={
          {
            "--_mxc-base": line,
            "--_myc-base": line,
            "--_m-anchor-name": name,
          } as CSSProperties
        }
      />,
    )
    lines.set(line, name)
    return name
  }

  // Absolute positioning treats a missing line as auto (the whole box).
  // Remaining space decreases through real lines. Only at the last one
  // does it jump back to the full extent, so the difference gives the
  // endpoint even with percentage padding or unfilled implicit tracks.
  const endpoint = (
    axis: "x" | "y",
    last: number,
    followsEnd: boolean,
    candidates: Set<number> | undefined,
  ) => {
    if (followsEnd && cellCount > 0) {
      candidates ??= new Set<number>()
      candidates.add(last + 1)
      if (axis === "x" && cellCount >= last) candidates.add(cellCount + 1)
      if (axis === "y" && rowEnds) {
        for (const row of rowEnds) {
          if (row >= last) candidates.add(row + 1)
        }
      }
    }
    if (!candidates || candidates.size === 0) return "0px"
    const size = axis === "x" ? "inline" : "block"
    const remaining = (line: number | string) => {
      const shared =
        axis === "y" && typeof line === "number" ? rowAnchor?.(line) : undefined
      return `anchor-size(${shared ?? lineAnchor(line)} ${size})`
    }
    const terms = Array.from(
      candidates,
      (line) => `${remaining(line + 1)} - ${remaining(line)}`,
    )
    if (
      followsEnd &&
      axis === "y" &&
      (hasOpaqueChildren || columns.isResponsive)
    ) {
      // The active column count and the children of opaque components
      // are only known to CSS. Check the native flow endpoint as well.
      needsDecorationCount = true
      terms.push(
        `${remaining("calc(2 + var(--_g-flow-rows))")} - ${remaining("calc(1 + var(--_g-flow-rows))")}`,
      )
    }
    return `max(0px, ${terms.join(", ")})`
  }
  const endX = endpoint("x", lastX, hasEndX, endXCandidates)
  const endY = endpoint("y", lastY, hasEndY, endYCandidates)
  if (endX !== "0px" || endY !== "0px") {
    markProbeNodes.push(
      <span
        key="grid-mark-end"
        data-grid-mark-probe="end"
        aria-hidden="true"
        style={{ "--_m-w": endX, "--_m-h": endY } as CSSProperties}
      />,
    )
  }

  // Resolve the trailing space once, after the optional endpoint anchor
  // is available and before any responsive probes or marks consume it.
  if (needsGutterForMarks || hasEndX || hasEndY) {
    markProbeNodes.push(
      <span
        key="grid-mark-padding"
        aria-hidden="true"
        data-grid-mark-probe="padding"
      >
        <span />
      </span>,
    )
  }

  const priority = needsPriority
    ? priorityIndex(items, responsive, lastX, lastY)
    : undefined
  // Coordinates that move together share their CSS measurements. An
  // explicit line needs only its trailing span. A potentially missing one
  // also needs its leading span to distinguish a real line from auto.
  const measurements = new Map<string, { position: string; valid?: string }>()
  const measure = (axis: "x" | "y", coord: EncodedAxis, last: number) => {
    const size = axis === "x" ? "inline" : "block"
    if (coord.isStaticEnd) return { position: `var(--_m-pad-${axis})` }
    if (coord.lines.length === 1 && coord.lines[0] <= last) {
      return { position: `anchor-size(${lineAnchor(coord.lines[0])} ${size})` }
    }
    const key = axis + coord.keys + "/" + coord.lines.join(",")
    const known = measurements.get(key)
    if (known) return known
    const index = measurements.size
    const uncertain = coord.lines.some((line) => line > last && line !== END)
    const probe = (
      kind: "r" | "l" | "p",
      name: string,
      sizes?: MarkCssStyle,
    ) => {
      markProbeNodes.push(
        createElement("span", {
          key: name,
          "data-grid-mark-probe": kind,
          "aria-hidden": true,
          className: coord.classes.join(" ") || undefined,
          style: { ...coord.vars, "--_m-anchor-name": name, ...sizes },
        }),
      )
    }
    const fixed = coord.lines.length === 1
    const name = fixed ? lineAnchor(coord.lines[0]) : `--_mpr${index}`
    if (!fixed) probe("r", name)
    const remaining = `anchor-size(${name} ${size})`
    if (uncertain) probe("l", `--_mpl${index}`)
    const encoded = uncertain || coord.hasEnd || coord.lines.includes(0)
    const valid = `anchor-size(--_md${index} ${size}, 0px)`
    if (encoded) {
      const leading = uncertain
        ? `anchor-size(--_mpl${index} ${size})`
        : undefined
      const expr = probeSizeExpr(axis, remaining, leading)
      probe("p", `--_md${index}`, {
        "--_m-w": axis === "x" ? expr : "0px",
        "--_m-h": axis === "y" ? expr : "0px",
      })
    }
    const measurement = encoded
      ? { position: `(${valid} - 1px)`, valid }
      : { position: remaining }
    measurements.set(key, measurement)
    return measurement
  }

  for (let i = 0; i < items.length; i++) {
    const mark = items[i]
    if (mark.isAlwaysInvalid) continue
    if (
      !needsPriority &&
      !mark.x.lines.some((line) => line !== END && line > lastX) &&
      !mark.y.lines.some((line) => line !== END && line > lastY)
    )
      continue
    const x = measure("x", mark.x, lastX)
    const y = measure("y", mark.y, lastY)
    const point = { x: x.position, y: y.position }
    const prior = priority?.candidatesFor(mark.x, mark.y) ?? []
    const alive =
      x.valid && y.valid ? `min(${x.valid}, ${y.valid})` : (x.valid ?? y.valid)
    const showExpr = prior.some((p) => p.x === point.x && p.y === point.y)
      ? "0"
      : unclaimed(point, prior, alive)
    priority?.claim(i, point)
    if (showExpr !== "1") {
      const binding = { showExpr }
      VALID_MARK_BINDINGS.add(binding)
      bindings[i] = binding
    }
  }

  let cornerMarksNode: ReactNode = null
  if (cornerMarks !== undefined && !allFourStaticClaimed) {
    if (needsCornerGate && priority) {
      const cornerClaim = (x: number, y: number, claimed: boolean) => {
        if (claimed) return "1"
        const point = {
          x:
            x === 1
              ? `anchor-size(${lineAnchor(1)} inline, 0px)`
              : "var(--_m-pad-x)",
          y:
            y === 1
              ? `anchor-size(${lineAnchor(1)} block, 0px)`
              : "var(--_m-pad-y)",
        }
        const candidates = priority.candidatesFor(
          { keys: "base", lines: [x] },
          { keys: "base", lines: [y] },
        )
        return `(1 - ${unclaimed(point, candidates)})`
      }
      const ssSum = cornerClaim(1, 1, staticClaimed.ss)
      const seSum = cornerClaim(Infinity, 1, staticClaimed.se)
      const esSum = cornerClaim(1, Infinity, staticClaimed.es)
      const eeSum = cornerClaim(Infinity, Infinity, staticClaimed.ee)
      const gateStyle: CSSProperties = {
        inlineSize: `calc(2px + 2px * ${ssSum} + 4px * ${seSum})`,
        blockSize: `calc(2px + 2px * ${esSum} + 4px * ${eeSum})`,
      }
      cornerMarksNode = createElement(
        "span",
        {
          key: "grid-corner-gate",
          "aria-hidden": "true",
          "data-grid-corner-gate": "",
          style: gateStyle,
        },
        createElement(CornerMarks, { finish: cornerMarks }),
      )
    } else {
      const staticStyle: MarkCssStyle = {}
      let hasStaticHide = false
      if (staticClaimed.ss) {
        staticStyle["--_corner-start-start"] = "transparent"
        hasStaticHide = true
      }
      if (staticClaimed.se) {
        staticStyle["--_corner-start-end"] = "transparent"
        hasStaticHide = true
      }
      if (staticClaimed.es) {
        staticStyle["--_corner-end-start"] = "transparent"
        hasStaticHide = true
      }
      if (staticClaimed.ee) {
        staticStyle["--_corner-end-end"] = "transparent"
        hasStaticHide = true
      }
      cornerMarksNode = createElement(CornerMarks, {
        key: "grid-corners",
        finish: cornerMarks,
        ...(hasStaticHide ? { style: staticStyle } : {}),
      })
    }
  }

  return {
    bindings,
    needsDecorationCount,
    markProbeNodes,
    cornerMarksNode,
    needsGutterForMarks,
    needsContainerQueryOnGrid,
  }
}
