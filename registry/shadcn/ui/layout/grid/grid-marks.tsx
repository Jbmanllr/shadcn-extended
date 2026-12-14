import {
  cloneElement,
  createElement,
  Fragment,
  isValidElement,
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
import {
  type GridContainerBreakpoint,
  type GridResponsiveMode,
  type GridViewportBreakpoint,
} from "@/components/ui/shadcn-extended/grid-breakpoints"
import { mapDirectTree } from "@/components/ui/shadcn-extended/grid-geometry"
import {
  GRID_DECORATION_MARKER,
  isFinitePositiveInt,
  warnGridDev,
  type GridMarkFinish,
} from "@/components/ui/shadcn-extended/grid-types"

export const GRID_CONTAINER_BREAKPOINTS = [
  "3xs",
  "2xs",
  "xs",
  "sm",
  "md",
  "lg",
  "xl",
  "2xl",
  "3xl",
  "4xl",
  "5xl",
  "6xl",
  "7xl",
] as const satisfies readonly GridContainerBreakpoint[]

export const GRID_VIEWPORT_BREAKPOINTS = [
  "sm",
  "md",
  "lg",
  "xl",
  "2xl",
] as const satisfies readonly GridViewportBreakpoint[]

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
}

export type GridMarkProps<
  M extends GridResponsiveMode | undefined = undefined,
> = Omit<ComponentProps<"span">, keyof GridMarkOwnProps<M>> &
  GridMarkOwnProps<M>

// Complete statically-discoverable Tailwind v4 container & viewport utilities
// grouped by mode so host `@theme` overrides and removed variants compile cleanly.
const MARK_X_CONTAINER_CLASSES: Readonly<
  Record<GridContainerBreakpoint, string>
> = {
  "3xs":
    "@3xs/grid-space:[--_mxc-cq:var(--_mxc-c-3xs)] @3xs/grid-space:[--_mxk-cq:var(--_mxk-c-3xs)]",
  "2xs":
    "@2xs/grid-space:[--_mxc-cq:var(--_mxc-c-2xs)] @2xs/grid-space:[--_mxk-cq:var(--_mxk-c-2xs)]",
  xs: "@xs/grid-space:[--_mxc-cq:var(--_mxc-c-xs)] @xs/grid-space:[--_mxk-cq:var(--_mxk-c-xs)]",
  sm: "@sm/grid-space:[--_mxc-cq:var(--_mxc-c-sm)] @sm/grid-space:[--_mxk-cq:var(--_mxk-c-sm)]",
  md: "@md/grid-space:[--_mxc-cq:var(--_mxc-c-md)] @md/grid-space:[--_mxk-cq:var(--_mxk-c-md)]",
  lg: "@lg/grid-space:[--_mxc-cq:var(--_mxc-c-lg)] @lg/grid-space:[--_mxk-cq:var(--_mxk-c-lg)]",
  xl: "@xl/grid-space:[--_mxc-cq:var(--_mxc-c-xl)] @xl/grid-space:[--_mxk-cq:var(--_mxk-c-xl)]",
  "2xl":
    "@2xl/grid-space:[--_mxc-cq:var(--_mxc-c-2xl)] @2xl/grid-space:[--_mxk-cq:var(--_mxk-c-2xl)]",
  "3xl":
    "@3xl/grid-space:[--_mxc-cq:var(--_mxc-c-3xl)] @3xl/grid-space:[--_mxk-cq:var(--_mxk-c-3xl)]",
  "4xl":
    "@4xl/grid-space:[--_mxc-cq:var(--_mxc-c-4xl)] @4xl/grid-space:[--_mxk-cq:var(--_mxk-c-4xl)]",
  "5xl":
    "@5xl/grid-space:[--_mxc-cq:var(--_mxc-c-5xl)] @5xl/grid-space:[--_mxk-cq:var(--_mxk-c-5xl)]",
  "6xl":
    "@6xl/grid-space:[--_mxc-cq:var(--_mxc-c-6xl)] @6xl/grid-space:[--_mxk-cq:var(--_mxk-c-6xl)]",
  "7xl":
    "@7xl/grid-space:[--_mxc-cq:var(--_mxc-c-7xl)] @7xl/grid-space:[--_mxk-cq:var(--_mxk-c-7xl)]",
}

const MARK_Y_CONTAINER_CLASSES: Readonly<
  Record<GridContainerBreakpoint, string>
> = {
  "3xs":
    "@3xs/grid-space:[--_myc-cq:var(--_myc-c-3xs)] @3xs/grid-space:[--_myk-cq:var(--_myk-c-3xs)]",
  "2xs":
    "@2xs/grid-space:[--_myc-cq:var(--_myc-c-2xs)] @2xs/grid-space:[--_myk-cq:var(--_myk-c-2xs)]",
  xs: "@xs/grid-space:[--_myc-cq:var(--_myc-c-xs)] @xs/grid-space:[--_myk-cq:var(--_myk-c-xs)]",
  sm: "@sm/grid-space:[--_myc-cq:var(--_myc-c-sm)] @sm/grid-space:[--_myk-cq:var(--_myk-c-sm)]",
  md: "@md/grid-space:[--_myc-cq:var(--_myc-c-md)] @md/grid-space:[--_myk-cq:var(--_myk-c-md)]",
  lg: "@lg/grid-space:[--_myc-cq:var(--_myc-c-lg)] @lg/grid-space:[--_myk-cq:var(--_myk-c-lg)]",
  xl: "@xl/grid-space:[--_myc-cq:var(--_myc-c-xl)] @xl/grid-space:[--_myk-cq:var(--_myk-c-xl)]",
  "2xl":
    "@2xl/grid-space:[--_myc-cq:var(--_myc-c-2xl)] @2xl/grid-space:[--_myk-cq:var(--_myk-c-2xl)]",
  "3xl":
    "@3xl/grid-space:[--_myc-cq:var(--_myc-c-3xl)] @3xl/grid-space:[--_myk-cq:var(--_myk-c-3xl)]",
  "4xl":
    "@4xl/grid-space:[--_myc-cq:var(--_myc-c-4xl)] @4xl/grid-space:[--_myk-cq:var(--_myk-c-4xl)]",
  "5xl":
    "@5xl/grid-space:[--_myc-cq:var(--_myc-c-5xl)] @5xl/grid-space:[--_myk-cq:var(--_myk-c-5xl)]",
  "6xl":
    "@6xl/grid-space:[--_myc-cq:var(--_myc-c-6xl)] @6xl/grid-space:[--_myk-cq:var(--_myk-c-6xl)]",
  "7xl":
    "@7xl/grid-space:[--_myc-cq:var(--_myc-c-7xl)] @7xl/grid-space:[--_myk-cq:var(--_myk-c-7xl)]",
}

const MARK_X_VIEWPORT_CLASSES: Readonly<
  Record<GridViewportBreakpoint, string>
> = {
  sm: "sm:[--_mxc-vp:var(--_mxc-v-sm)] sm:[--_mxk-vp:var(--_mxk-v-sm)]",
  md: "md:[--_mxc-vp:var(--_mxc-v-md)] md:[--_mxk-vp:var(--_mxk-v-md)]",
  lg: "lg:[--_mxc-vp:var(--_mxc-v-lg)] lg:[--_mxk-vp:var(--_mxk-v-lg)]",
  xl: "xl:[--_mxc-vp:var(--_mxc-v-xl)] xl:[--_mxk-vp:var(--_mxk-v-xl)]",
  "2xl": "2xl:[--_mxc-vp:var(--_mxc-v-2xl)] 2xl:[--_mxk-vp:var(--_mxk-v-2xl)]",
}

const MARK_Y_VIEWPORT_CLASSES: Readonly<
  Record<GridViewportBreakpoint, string>
> = {
  sm: "sm:[--_myc-vp:var(--_myc-v-sm)] sm:[--_myk-vp:var(--_myk-v-sm)]",
  md: "md:[--_myc-vp:var(--_myc-v-md)] md:[--_myk-vp:var(--_myk-v-md)]",
  lg: "lg:[--_myc-vp:var(--_myc-v-lg)] lg:[--_myk-vp:var(--_myk-v-lg)]",
  xl: "xl:[--_myc-vp:var(--_myc-v-xl)] xl:[--_myk-vp:var(--_myk-v-xl)]",
  "2xl": "2xl:[--_myc-vp:var(--_myc-v-2xl)] 2xl:[--_myk-vp:var(--_myk-v-2xl)]",
}

const CONTAINER_BP_SET: ReadonlySet<string> = new Set(
  GRID_CONTAINER_BREAKPOINTS,
)
const VIEWPORT_BP_SET: ReadonlySet<string> = new Set(GRID_VIEWPORT_BREAKPOINTS)

type MarkCoordKind = 0 | 1 | 2 | 3

interface EncodedScalarCoord {
  readonly col: string
  readonly kind: MarkCoordKind
}

interface EncodedAxis {
  readonly vars: Record<string, string>
  readonly classes: readonly string[]
  readonly baseKind: MarkCoordKind
  readonly isResponsive: boolean
  readonly hasContainerKey: boolean
  readonly hasStart: boolean
  readonly hasNumericGe2: boolean
  readonly hasAnyValid: boolean
  readonly isStaticStart: boolean
  readonly isStaticEnd: boolean
}

type MarkCssStyle = CSSProperties &
  Record<`--_${string}`, string | undefined> & {
    anchorName?: string
  }

interface MarkRuntimeBinding {
  readonly showExpr?: string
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
  const containerClassMap =
    axis === "x" ? MARK_X_CONTAINER_CLASSES : MARK_Y_CONTAINER_CLASSES
  const viewportClassMap =
    axis === "x" ? MARK_X_VIEWPORT_CLASSES : MARK_Y_VIEWPORT_CLASSES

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

    vars[`${cPrefix}-cq`] = base.col
    vars[`${kPrefix}-cq`] = String(base.kind)
    vars[`${cPrefix}-vp`] = base.col
    vars[`${kPrefix}-vp`] = String(base.kind)

    let hasContainerKey = false
    let hasStart = base.kind === 1
    let hasNumericGe2 = base.kind === 3
    let hasAnyValid = base.kind > 0
    let hasAnyTier = false

    for (const key of Object.keys(record)) {
      if (key === "base") continue
      const tierVal = record[key]
      if (tierVal === undefined) continue
      const isContainer = CONTAINER_BP_SET.has(key)
      const isViewport = VIEWPORT_BP_SET.has(key)
      if (!isContainer && !isViewport) {
        if (!silent) {
          warnGridDev(
            `Unknown breakpoint key "${key}" on \`GridMark.${axis}\`; ignoring unregistered key.`,
          )
        }
        continue
      }
      hasAnyTier = true
      const encoded = encodeScalarCoord(tierVal, axis, key, silent)
      if (encoded.kind === 1) hasStart = true
      if (encoded.kind === 3) hasNumericGe2 = true
      if (encoded.kind > 0) hasAnyValid = true
      if (isContainer) {
        hasContainerKey = true
        const bp = key as GridContainerBreakpoint
        vars[`${cPrefix}-c-${bp}`] = encoded.col
        vars[`${kPrefix}-c-${bp}`] = String(encoded.kind)
        classes.push(containerClassMap[bp])
      }
      if (isViewport) {
        const bp = key as GridViewportBreakpoint
        vars[`${cPrefix}-v-${bp}`] = encoded.col
        vars[`${kPrefix}-v-${bp}`] = String(encoded.kind)
        classes.push(viewportClassMap[bp])
      }
    }

    return {
      vars,
      classes,
      baseKind: base.kind,
      isResponsive: hasAnyTier,
      hasContainerKey,
      hasStart,
      hasNumericGe2,
      hasAnyValid,
      isStaticStart: !hasAnyTier && base.kind === 1,
      isStaticEnd: !hasAnyTier && base.kind === 2,
    }
  }

  const scalar = encodeScalarCoord(value, axis, undefined, silent)
  vars[`${cPrefix}-cq`] = scalar.col
  vars[`${kPrefix}-cq`] = String(scalar.kind)

  return {
    vars,
    classes,
    baseKind: scalar.kind,
    isResponsive: false,
    hasContainerKey: false,
    hasStart: scalar.kind === 1,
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

function probeSizeExpr(
  axis: "inline" | "block",
  index: number,
  hasNumericGe2: boolean,
  hasMeasureR: boolean,
): string {
  const p = axis === "inline" ? "x" : "y"
  const host = `anchor-size(--_grid-host ${axis})`
  const exists = axisExistsExpr(axis, index, hasNumericGe2)
  const pos = hasMeasureR
    ? `(var(--_m${p}-is-end) * ${host} + (1 - var(--_m${p}-is-end)) * max(0px, ${host} - anchor-size(--_mpr${index} ${axis}, 0px)))`
    : `(var(--_m${p}-is-end) * ${host})`
  return `calc(${exists} * (0.5 * ${pos} + 1px))`
}

function buildTieShowExpr(
  index: number,
  priorProbeIndices: readonly number[],
): string {
  const wi = `anchor-size(--_mp${index} inline, 0px)`
  const hi = `anchor-size(--_mp${index} block, 0px)`
  const aliveSelf = `min(sign(${wi}), sign(${hi}))`
  if (priorProbeIndices.length === 0) {
    return `calc(${aliveSelf})`
  }
  const losses = priorProbeIndices.map((j) => {
    const wj = `anchor-size(--_mp${j} inline, 0px)`
    const hj = `anchor-size(--_mp${j} block, 0px)`
    const aliveJ = `min(sign(${wj}), sign(${hj}))`
    const coincides = `(1 - sign(max(0px, abs(${wj} - ${wi}) + abs(${hj} - ${hi}) - 0.25px)))`
    return `(${aliveJ} * ${coincides})`
  })
  return `calc(max(0, ${aliveSelf} - (${losses.join(" + ")})))`
}

function buildCornerClaimSum(
  probeIndices: readonly number[],
  xTarget: "start" | "end",
  yTarget: "start" | "end",
  staticClaimed: boolean,
): string {
  if (staticClaimed) {
    return "1"
  }
  if (probeIndices.length === 0) {
    return "0"
  }
  const xRef =
    xTarget === "start"
      ? "1px"
      : "(0.5 * anchor-size(--_grid-host inline) + 1px)"
  const yRef =
    yTarget === "start"
      ? "1px"
      : "(0.5 * anchor-size(--_grid-host block) + 1px)"
  const terms = probeIndices.map((j) => {
    const wj = `anchor-size(--_mp${j} inline, 0px)`
    const hj = `anchor-size(--_mp${j} block, 0px)`
    const aliveJ = `min(sign(${wj}), sign(${hj}))`
    const matchX = `(1 - sign(max(0px, abs(${wj} - ${xRef}) - 0.25px)))`
    const matchY = `(1 - sign(max(0px, abs(${hj} - ${yRef}) - 0.25px)))`
    return `(${aliveJ} * ${matchX} * ${matchY})`
  })
  return `min(1, ${terms.join(" + ")})`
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
  readonly element: ReactElement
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

  const visit = (node: ReactNode): void => {
    if (node === null || node === undefined || typeof node === "boolean") {
      return
    }
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i += 1) {
        visit(node[i])
      }
      return
    }
    if (!isValidElement(node)) {
      return
    }
    if (node.type === Fragment) {
      const props = node.props as { readonly children?: ReactNode }
      visit(props.children)
      return
    }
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
        element: node,
        x,
        y,
        isAlwaysInvalid,
        needsMeasure,
        staticCorner: isAlwaysInvalid ? null : detectStaticCorner(x, y),
      })
    }
  }

  visit(children)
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
  const bindingsByElement = new Map<ReactElement, MarkRuntimeBinding>()
  const priorProbeIndices: number[] = []
  let probeCounter = 0

  for (let i = 0; i < marks.length; i += 1) {
    const m = marks[i]
    if (m.isAlwaysInvalid) {
      continue
    }
    const probeClassName = cn(...m.x.classes, ...m.y.classes) || undefined
    const coordVars: Record<string, string> = { ...m.x.vars, ...m.y.vars }

    if (needsEncodedProbes) {
      const idx = probeCounter
      probeCounter += 1
      const emitR = m.needsMeasure || m.x.hasStart || m.y.hasStart
      if (emitR) {
        const rStyle: MarkCssStyle = {
          ...coordVars,
          anchorName: `--_mpr${idx}`,
        }
        markProbeNodes.push(
          createElement("span", {
            key: `grid-mark-r-${idx}`,
            "aria-hidden": "true",
            "data-grid-mark-probe": "r",
            ...(probeClassName ? { className: probeClassName } : {}),
            style: rStyle,
          }),
        )
      }
      if (m.needsMeasure) {
        const lStyle: MarkCssStyle = {
          ...coordVars,
          anchorName: `--_mpl${idx}`,
        }
        markProbeNodes.push(
          createElement("span", {
            key: `grid-mark-l-${idx}`,
            "aria-hidden": "true",
            "data-grid-mark-probe": "l",
            ...(probeClassName ? { className: probeClassName } : {}),
            style: lStyle,
          }),
        )
      }
      const pStyle: MarkCssStyle = {
        ...coordVars,
        anchorName: `--_mp${idx}`,
        inlineSize: probeSizeExpr("inline", idx, m.x.hasNumericGe2, emitR),
        blockSize: probeSizeExpr("block", idx, m.y.hasNumericGe2, emitR),
      }
      markProbeNodes.push(
        createElement("span", {
          key: `grid-mark-p-${idx}`,
          "aria-hidden": "true",
          "data-grid-mark-probe": "p",
          ...(probeClassName ? { className: probeClassName } : {}),
          style: pStyle,
        }),
      )

      const binding: MarkRuntimeBinding = {
        showExpr: buildTieShowExpr(idx, priorProbeIndices),
      }
      VALID_MARK_BINDINGS.add(binding)
      bindingsByElement.set(m.element, binding)
      priorProbeIndices.push(idx)
    } else if (m.needsMeasure) {
      // Single numeric mark without dynamic corner gate: only emit r + l measure probes.
      const idx = probeCounter
      probeCounter += 1
      const rStyle: MarkCssStyle = {
        ...coordVars,
        anchorName: `--_mpr${idx}`,
      }
      const lStyle: MarkCssStyle = {
        ...coordVars,
        anchorName: `--_mpl${idx}`,
      }
      markProbeNodes.push(
        createElement("span", {
          key: `grid-mark-r-${idx}`,
          "aria-hidden": "true",
          "data-grid-mark-probe": "r",
          ...(probeClassName ? { className: probeClassName } : {}),
          style: rStyle,
        }),
        createElement("span", {
          key: `grid-mark-l-${idx}`,
          "aria-hidden": "true",
          "data-grid-mark-probe": "l",
          ...(probeClassName ? { className: probeClassName } : {}),
          style: lStyle,
        }),
      )
      const exX = axisExistsExpr("inline", idx, m.x.hasNumericGe2)
      const exY = axisExistsExpr("block", idx, m.y.hasNumericGe2)
      const binding: MarkRuntimeBinding = {
        showExpr: `calc(min(${exX}, ${exY}))`,
      }
      VALID_MARK_BINDINGS.add(binding)
      bindingsByElement.set(m.element, binding)
    }
  }

  let cornerMarksNode: ReactNode = null
  if (cornerMarks !== undefined && !allFourStaticClaimed) {
    if (needsCornerGate) {
      const ssSum = buildCornerClaimSum(
        priorProbeIndices,
        "start",
        "start",
        staticClaimed.ss,
      )
      const seSum = buildCornerClaimSum(
        priorProbeIndices,
        "end",
        "start",
        staticClaimed.se,
      )
      const esSum = buildCornerClaimSum(
        priorProbeIndices,
        "start",
        "end",
        staticClaimed.es,
      )
      const eeSum = buildCornerClaimSum(
        priorProbeIndices,
        "end",
        "end",
        staticClaimed.ee,
      )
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

  const renderedChildren =
    bindingsByElement.size > 0
      ? mapDirectTree(children, (el) => {
          const binding = bindingsByElement.get(el)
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
