import {
  cloneElement,
  createElement,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from "react"
import { cn } from "cn"

import {
  CornerMarks,
  type CornerMarksFinish,
} from "@/components/ui/shadcn-extended/corner-marks"
import {
  getBreakpointEntry,
  type GridContainerBreakpoint,
  type GridResponsiveMode,
  type GridViewportBreakpoint,
  type ResolvedResponsive,
} from "@/components/ui/shadcn-extended/grid-breakpoints"
import { mapDirectTree } from "@/components/ui/shadcn-extended/grid-geometry"
import {
  GRID_DECORATION_MARKER,
  isFinitePositiveInt,
  warnGridDev,
  type GridMarkFinish,
} from "@/components/ui/shadcn-extended/grid-types"

export type GridRegisteredBreakpoint =
  GridContainerBreakpoint | GridViewportBreakpoint

export type GridMarkCoord = number | "start" | "end"

type ModeBreakpointKey<M extends GridResponsiveMode | undefined> =
  M extends "viewport"
    ? GridViewportBreakpoint
    : M extends "container"
      ? GridContainerBreakpoint
      : GridRegisteredBreakpoint

export type GridMarkResponsiveCoord<
  M extends GridResponsiveMode | undefined = undefined,
> =
  | GridMarkCoord
  | ({ readonly base: GridMarkCoord } & Partial<
      Record<ModeBreakpointKey<M>, GridMarkCoord>
    >)

type GridMarkOwnProps<M extends GridResponsiveMode | undefined = undefined> = {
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
  /** Reserved decorative accessibility attribute managed by `GridMark`. */
  readonly "aria-hidden"?: never
  readonly tabIndex?: never
  readonly inert?: never
}

export type GridMarkProps<
  M extends GridResponsiveMode | undefined = undefined,
> = Omit<ComponentProps<"span">, keyof GridMarkOwnProps<M>> &
  GridMarkOwnProps<M>

type MarkCoordKind = 0 | 1 | 2 | 3

interface EncodedScalarCoord {
  readonly col: string
  readonly kind: MarkCoordKind
}

const NO_LINES: readonly number[] = []

interface EncodedAxis {
  readonly vars: Record<string, string>
  readonly classes: readonly string[]
  readonly lines: readonly number[]
  readonly fixedLine: number | undefined
  readonly hasContainerKey: boolean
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
  return { col: "auto", kind: 0 }
}

function encodeAxis(
  value: unknown,
  axis: "x" | "y",
  silent: boolean,
): EncodedAxis {
  const vars: Record<string, string> = {}
  const classes: string[] = []
  const cPrefix = axis === "x" ? "--_mxc" : "--_myc"
  const kPrefix = axis === "x" ? "--_mxk" : "--_myk"
  const markSlot = axis === "x" ? "markX" : "markY"

  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    const record = value as Record<string, unknown>
    const hasBase = Object.hasOwn(record, "base")
    if (!hasBase && !silent) {
      warnGridDev(
        `Responsive \`GridMark.${axis}\` object is missing required \`base\` entry. Hiding mark below first valid breakpoint.`,
      )
    }
    const base = hasBase
      ? encodeScalarCoord(record.base, axis, "base", silent)
      : { col: "auto", kind: 0 as MarkCoordKind }

    vars[`${cPrefix}-base`] = base.col
    vars[`${kPrefix}-base`] = String(base.kind)

    const lines = silent ? [Number(base.col) || Infinity] : undefined
    let hasContainerKey = false
    let hasEnd = base.kind === 2
    let hasNumericGe2 = base.kind === 3
    let hasAnyValid = base.kind > 0
    let hasAnyTier = false

    for (const key of Object.keys(record)) {
      if (key === "base") continue
      const tierVal = record[key]
      if (tierVal === undefined) continue
      const cqEntry = getBreakpointEntry("container", key)
      const vpEntry = getBreakpointEntry("viewport", key)
      if (cqEntry === undefined && vpEntry === undefined) {
        if (!silent) {
          warnGridDev(
            `Unknown breakpoint key "${key}" on \`GridMark.${axis}\`; ignoring unregistered key.`,
          )
        }
        continue
      }
      hasAnyTier = true
      const encoded = encodeScalarCoord(tierVal, axis, key, silent)
      lines?.push(Number(encoded.col) || Infinity)
      if (encoded.kind === 2) hasEnd = true
      if (encoded.kind === 3) hasNumericGe2 = true
      if (encoded.kind > 0) hasAnyValid = true
      if (cqEntry !== undefined) {
        hasContainerKey = true
        vars[`${cPrefix}-c-${key}`] = encoded.col
        vars[`${kPrefix}-c-${key}`] = String(encoded.kind)
        classes.push(cqEntry[markSlot])
      }
      if (vpEntry !== undefined) {
        vars[`${cPrefix}-v-${key}`] = encoded.col
        vars[`${kPrefix}-v-${key}`] = String(encoded.kind)
        classes.push(vpEntry[markSlot])
      }
    }

    return {
      vars,
      classes,
      lines: lines ?? NO_LINES,
      fixedLine:
        !hasAnyTier && base.col !== "auto" ? Number(base.col) : undefined,
      hasContainerKey,
      hasEnd,
      hasNumericGe2,
      hasAnyValid,
      isStaticStart: !hasAnyTier && base.kind === 1,
      isStaticEnd: !hasAnyTier && base.kind === 2,
    }
  }

  const scalar = encodeScalarCoord(value, axis, undefined, silent)
  vars[`${cPrefix}-base`] = scalar.col
  vars[`${kPrefix}-base`] = String(scalar.kind)

  return {
    vars,
    classes,
    lines: silent ? [Number(scalar.col) || Infinity] : NO_LINES,
    fixedLine: scalar.col !== "auto" ? Number(scalar.col) : undefined,
    hasContainerKey: false,
    hasEnd: scalar.kind === 2,
    hasNumericGe2: scalar.kind === 3,
    hasAnyValid: scalar.kind > 0,
    isStaticStart: scalar.kind === 1,
    isStaticEnd: scalar.kind === 2,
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
  axis: "inline" | "block",
  index: number,
  hasNumericGe2: boolean,
): string {
  const p = axis === "inline" ? "x" : "y"
  if (!hasNumericGe2) {
    return `(var(--_m${p}-is-start) + var(--_m${p}-is-end))`
  }
  const host = `anchor-size(--_grid-host ${axis})`
  const r = `anchor-size(--_mpr${index} ${axis}, 0px)`
  const l = `anchor-size(--_mpl${index} ${axis}, 0px)`
  return `(var(--_m${p}-is-start) + var(--_m${p}-is-end) + var(--_m${p}-is-num) * min(1, sign(max(0px, ${host} - ${r} - 0.05px)) + sign(max(0px, ${host} - ${l} - 0.05px))))`
}

// A probe spans from the line to the outer edge, including trailing padding.
// Reserve zero for absent coordinates by adding 1px to valid measurements.
function probeSizeExpr(
  axis: "inline" | "block",
  index: number,
  hasNumericGe2: boolean,
): string {
  const p = axis === "inline" ? "x" : "y"
  const exists = axisExistsExpr(axis, index, hasNumericGe2)
  const end = `var(--_m-pad-${p})`
  const remaining = `anchor-size(--_mpr${index} ${axis}, 0px)`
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

type FixedRows = Map<number, Map<number, Point>>

// Line positions are monotonic even if some tracks collapse. Of earlier
// marks on each row, only the closest on either side can win. An exact
// column match also rules out all rows beyond it in the same direction.
function fixedCandidates(rows: FixedRows, x: number, y: number): Point[] {
  const match = rows.get(y)?.get(x)
  if (match) return [match]
  const candidates: Point[] = []
  let above = -Infinity
  let below = Infinity
  for (const [row, columns] of rows) {
    if (!columns.has(x)) continue
    if (row < y) above = Math.max(above, row)
    if (row > y) below = Math.min(below, row)
  }
  for (const [row, columns] of rows) {
    if (row < above || row > below) continue
    const exact = columns.get(x)
    if (exact) {
      candidates.push(exact)
      continue
    }
    let left = -Infinity
    let right = Infinity
    for (const column of columns.keys()) {
      if (column < x) left = Math.max(left, column)
      if (column > x) right = Math.min(right, column)
    }
    if (columns.has(left)) candidates.push(columns.get(left)!)
    if (columns.has(right)) candidates.push(columns.get(right)!)
  }
  return candidates
}

/**
 * Explicit decorative mark placed on real CSS Grid lines (including implicit
 * and collapsed tracks) independently of guide, cut, or frame visibility.
 *
 * Always renders an `aria-hidden="true"` `<span data-slot="grid-mark">` outside
 * tab order and the accessibility tree, with pointer events transparent so links
 * and controls underneath remain operable.
 */
export function GridMark<M extends GridResponsiveMode | undefined = undefined>({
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

  const encodedX = encodeAxis(x, "x", false)
  const encodedY = encodeAxis(y, "y", false)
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
  readonly needsMeasure: boolean
  readonly staticCorner: "ss" | "se" | "es" | "ee" | null
}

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

function collectDirectGridMarks(children: ReactNode): CollectedMark[] {
  const marks: CollectedMark[] = []

  mapDirectTree(children, (node) => {
    if (node.type === GridMark) {
      const props = node.props as {
        readonly x?: unknown
        readonly y?: unknown
      }
      const x = encodeAxis(props.x, "x", true)
      const y = encodeAxis(props.y, "y", true)
      const isAlwaysInvalid = !x.hasAnyValid || !y.hasAnyValid
      const needsMeasure =
        !isAlwaysInvalid && (x.hasNumericGe2 || y.hasNumericGe2)
      marks.push({
        x,
        y,
        isAlwaysInvalid,
        needsMeasure,
        staticCorner: isAlwaysInvalid ? null : detectStaticCorner(x, y),
      })
    }
    return node
  })
  return marks
}

export interface PreparedGridMarks {
  readonly renderedChildren: ReactNode
  readonly markProbeNodes: readonly ReactNode[]
  readonly cornerMarksNode: ReactNode
  readonly needsGutterForMarks: boolean
  readonly needsContainerQueryOnGrid: boolean
}

/**
 * Resolves script-free mark placement probes, arbitrary JSX-order priority,
 * and 1-span `CornerMarks` precedence for all direct `GridMark` children.
 */
export function prepareGridMarks(
  children: ReactNode,
  cornerMarks: CornerMarksFinish | undefined,
  responsive: GridResponsiveMode,
  columns: ResolvedResponsive<number>,
  rows: ResolvedResponsive<number | undefined>,
  cellCount: number,
  rowCeiling: number,
): PreparedGridMarks {
  const marks = collectDirectGridMarks(children)
  if (marks.length === 0) {
    return {
      renderedChildren: children,
      markProbeNodes: [],
      cornerMarksNode:
        cornerMarks !== undefined
          ? createElement(CornerMarks, {
              key: "grid-corners",
              finish: cornerMarks,
            })
          : null,
      needsGutterForMarks: false,
      needsContainerQueryOnGrid: false,
    }
  }

  let needsGutterForMarks = false
  let needsContainerQueryOnGrid = false
  let activeValidCount = 0
  let hasDynamicCornerCandidate = false
  const staticClaimed = { ss: false, se: false, es: false, ee: false }

  for (let i = 0; i < marks.length; i += 1) {
    const m = marks[i]
    if (
      responsive === "container" &&
      (m.x.hasContainerKey || m.y.hasContainerKey)
    ) {
      needsContainerQueryOnGrid = true
    }
    if (m.isAlwaysInvalid) {
      continue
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
  }

  const allFourStaticClaimed =
    staticClaimed.ss && staticClaimed.se && staticClaimed.es && staticClaimed.ee
  const needsCornerGate =
    cornerMarks !== undefined &&
    !allFourStaticClaimed &&
    hasDynamicCornerCandidate
  const needsEncodedProbes = activeValidCount >= 2 || needsCornerGate

  const markProbeNodes: ReactNode[] = []
  // The explicit -1 line gives the actual trailing space, even with percentage
  // padding. Where tracks continue past -1, use the inherited end padding.
  if (
    needsGutterForMarks ||
    marks.some(
      ({ x, y, isAlwaysInvalid }) => !isAlwaysInvalid && (x.hasEnd || y.hasEnd),
    )
  ) {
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
  const bindings: (MarkRuntimeBinding | undefined)[] = []
  const flexible: Point[] = []
  const fixed: FixedRows = new Map()
  const lastX = lastGuaranteedLine(columns)
  const lastY = lastGuaranteedLine(rows)
  const lines = new Map<number, string>()
  const lineAnchor = (line: number) => {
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
  const endpoint = (axis: "x" | "y", last: number) => {
    const candidates = new Set<number>()
    let followsEnd = false
    for (const mark of marks) {
      if (mark.isAlwaysInvalid) continue
      if (mark[axis].hasEnd) followsEnd = true
      for (const line of mark[axis].lines) {
        if (Number.isFinite(line) && line > last) candidates.add(line)
      }
    }
    if (followsEnd && cellCount > 0) {
      candidates.add(last + 1)
      if (axis === "y") {
        const row = rowCeiling || Math.ceil(cellCount / columns.base)
        if (row >= last) candidates.add(row + 1)
      }
    }
    if (!candidates.size) return "0px"
    const size = axis === "x" ? "inline" : "block"
    const remaining = (line: number) =>
      `anchor-size(${lineAnchor(line)} ${size})`
    const terms = Array.from(
      candidates,
      (line) => `${remaining(line + 1)} - ${remaining(line)}`,
    )
    return `max(0px, ${terms.join(", ")})`
  }
  const endX = endpoint("x", lastX)
  const endY = endpoint("y", lastY)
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

  const candidatesFor = (xs: readonly number[], ys: readonly number[]) => {
    const candidates = new Set(flexible)
    for (const x of xs) {
      for (const y of ys) {
        for (const point of fixedCandidates(fixed, x, y)) candidates.add(point)
      }
    }
    return [...candidates]
  }

  for (let i = 0; i < marks.length; i++) {
    const m = marks[i]
    if (m.isAlwaysInvalid) continue
    const x = m.x.fixedLine
    const y = m.y.fixedLine
    let showExpr: string
    if (x !== undefined && y !== undefined && x <= lastX && y <= lastY) {
      if (!needsEncodedProbes) continue
      const row = fixed.get(y) ?? new Map<number, Point>()
      if (row.has(x)) {
        showExpr = "0"
      } else {
        const point = {
          x: `anchor-size(${lineAnchor(x)} inline)`,
          y: `anchor-size(${lineAnchor(y)} block)`,
        }
        showExpr = unclaimed(point, [
          ...fixedCandidates(fixed, x, y),
          ...flexible,
        ])
        row.set(x, point)
        fixed.set(y, row)
      }
    } else {
      const className = cn(...m.x.classes, ...m.y.classes) || undefined
      const coordVars = { ...m.x.vars, ...m.y.vars }
      const probe = (
        kind: "r" | "l" | "p",
        name: string,
        sizes?: MarkCssStyle,
      ) => {
        markProbeNodes.push(
          createElement("span", {
            key: `grid-mark-${kind}-${i}`,
            "data-grid-mark-probe": kind,
            "aria-hidden": "true",
            className,
            style: { ...coordVars, "--_m-anchor-name": name, ...sizes },
          }),
        )
      }
      if (m.needsMeasure || needsEncodedProbes) {
        probe("r", `--_mpr${i}`)
      }
      if (m.needsMeasure) probe("l", `--_mpl${i}`)
      if (needsEncodedProbes) {
        probe("p", `--_md${i}`, {
          "--_m-w": probeSizeExpr("inline", i, m.x.hasNumericGe2),
          "--_m-h": probeSizeExpr("block", i, m.y.hasNumericGe2),
        })
        const width = `anchor-size(--_md${i} inline, 0px)`
        const height = `anchor-size(--_md${i} block, 0px)`
        const point = { x: `(${width} - 1px)`, y: `(${height} - 1px)` }
        showExpr = unclaimed(
          point,
          candidatesFor(m.x.lines, m.y.lines),
          `min(${width}, ${height})`,
        )
        flexible.push(point)
      } else {
        if (!m.needsMeasure) continue
        const exX = axisExistsExpr("inline", i, m.x.hasNumericGe2)
        const exY = axisExistsExpr("block", i, m.y.hasNumericGe2)
        showExpr = `min(${exX}, ${exY})`
      }
    }
    if (showExpr !== "1") {
      const binding = { showExpr }
      VALID_MARK_BINDINGS.add(binding)
      bindings[i] = binding
    }
  }

  let cornerMarksNode: ReactNode = null
  if (cornerMarks !== undefined && !allFourStaticClaimed) {
    if (needsCornerGate) {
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
        return `(1 - ${unclaimed(point, candidatesFor([x], [y]))})`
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

  let markIndex = 0
  const renderedChildren =
    bindings.length > 0
      ? mapDirectTree(children, (el) => {
          if (el.type !== GridMark) return el
          const binding = bindings[markIndex++]
          if (!binding) {
            return el
          }
          return cloneElement(el, {
            [INTERNAL_BINDING_PROP]: binding,
          } as Record<string, unknown>)
        })
      : children

  return {
    renderedChildren,
    markProbeNodes,
    cornerMarksNode,
    needsGutterForMarks,
    needsContainerQueryOnGrid,
  }
}
