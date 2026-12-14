export interface GridIntersectionArms {
  readonly top: boolean
  readonly right: boolean
  readonly bottom: boolean
  readonly left: boolean
}

export interface GridIntersectionExposed {
  readonly top: boolean
  readonly right: boolean
  readonly bottom: boolean
  readonly left: boolean
}

export interface DetectedIntersection {
  /** Logical 1-based line key `"${colLine}:${rowLine}"`. */
  readonly key: string
  /** 1-based logical column line index (`1..colCount + 1`). */
  readonly colLine: number
  /** 1-based logical row line index (`1..rowCount + 1`). */
  readonly rowLine: number
  /** Physical X coordinate in CSS pixels relative to the Grid padding box. */
  readonly x: number
  /** Physical Y coordinate in CSS pixels relative to the Grid padding box. */
  readonly y: number
  /** Physical surviving arms meeting at this point. */
  readonly arms: GridIntersectionArms
  /** Outward perimeter directions eligible for `extend` / `crop`. */
  readonly exposed: GridIntersectionExposed
}

export interface GridInsetSpec {
  readonly px: number
  readonly ratio: number
}

export interface GridVisibilityFlags {
  readonly frameBlockStartHidden: boolean
  readonly frameBlockEndHidden: boolean
  readonly frameInlineStartHidden: boolean
  readonly frameInlineEndHidden: boolean
  readonly guideHorizontalHidden: boolean
  readonly guideVerticalHidden: boolean
  readonly cutHorizontalSuspended: boolean
  readonly cutVerticalSuspended: boolean
}

export type GridFrameAttribute = "all" | "horizontal" | "vertical" | "none"
export type GridGuidesAttribute = "both" | "horizontal" | "vertical" | "none"
export type GridSolidMode = "both" | "horizontal" | "vertical"

export interface GridSolidRect {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
  readonly mode: GridSolidMode
}

export interface GridGeometryInput {
  readonly colTrackSizes: readonly number[]
  readonly rowTrackSizes: readonly number[]
  readonly colGap: number
  readonly rowGap: number
  readonly paddingLeft: number
  readonly paddingRight: number
  readonly paddingTop: number
  readonly paddingBottom: number
  readonly boxWidth: number
  readonly boxHeight: number
  readonly frameWidth: number
  readonly dir: "ltr" | "rtl"
  readonly declaredCols: number
  readonly frame: GridFrameAttribute
  readonly guides: GridGuidesAttribute
  readonly segmentedGuides: GridGuidesAttribute
  readonly visibility: GridVisibilityFlags
  readonly insets: {
    readonly hStart: GridInsetSpec
    readonly hEnd: GridInsetSpec
    readonly vStart: GridInsetSpec
    readonly vEnd: GridInsetSpec
  }
  readonly solidRects: readonly GridSolidRect[]
}

export interface GridIntersectionSnapshot {
  readonly colCount: number
  readonly rowCount: number
  readonly dir: "ltr" | "rtl"
  readonly points: readonly DetectedIntersection[]
  readonly signature: string
}

export interface GridIntersectionsState {
  readonly active: boolean
  readonly snapshot: GridIntersectionSnapshot | null
  readonly reservedKeys: ReadonlySet<string>
}

export interface GridDetectorHandle {
  readonly anchorEl: HTMLElement
  onState: (state: GridIntersectionsState) => void
}

declare const process: { readonly env: { readonly NODE_ENV?: string } }

const EPS = 0.25
const ZERO_INSET: GridInsetSpec = { px: 0, ratio: 0 }

const DEFAULT_VISIBILITY: GridVisibilityFlags = {
  frameBlockStartHidden: false,
  frameBlockEndHidden: false,
  frameInlineStartHidden: false,
  frameInlineEndHidden: false,
  guideHorizontalHidden: false,
  guideVerticalHidden: false,
  cutHorizontalSuspended: false,
  cutVerticalSuspended: false,
}

const CONTAINER_BREAKPOINT_PX: Readonly<Record<string, number>> = {
  "3xs": 256,
  "2xs": 288,
  xs: 320,
  sm: 384,
  md: 448,
  lg: 512,
  xl: 576,
  "2xl": 672,
  "3xl": 768,
  "4xl": 896,
  "5xl": 1024,
  "6xl": 1152,
  "7xl": 1280,
}

const VIEWPORT_BREAKPOINT_PX: Readonly<Record<string, number>> = {
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280,
  "2xl": 1536,
}

const CONTAINER_TIER_ORDER = [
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
] as const

const VIEWPORT_TIER_ORDER = ["sm", "md", "lg", "xl", "2xl"] as const

function isDevEnvironment(): boolean {
  try {
    return process.env.NODE_ENV !== "production"
  } catch {
    return false
  }
}

function warnDuplicateDetector(): void {
  if (isDevEnvironment()) {
    console.warn(
      "[GridIntersections] Duplicate <GridIntersections /> detected inside the same <Grid>. Only the first detector in JSX order is active; ignoring this duplicate.",
    )
  }
}

function roundCoord(value: number): number {
  return Math.round(value * 100) / 100
}

function parsePx(raw: string | null | undefined): number {
  if (!raw || raw === "normal" || raw === "none" || raw === "auto") {
    return 0
  }
  const value = Number.parseFloat(raw)
  return Number.isFinite(value) ? value : 0
}

function parseTrackSizes(raw: string): number[] {
  if (!raw || raw === "none") {
    return []
  }
  const parts = raw.trim().split(/\s+/)
  const out: number[] = []
  for (let i = 0; i < parts.length; i += 1) {
    const val = Number.parseFloat(parts[i])
    if (Number.isFinite(val)) {
      out.push(val)
    }
  }
  return out
}

function parseInsetFallback(raw: string): GridInsetSpec {
  const trimmed = raw.trim()
  if (!trimmed || trimmed === "0" || trimmed === "0px") {
    return ZERO_INSET
  }
  if (trimmed.endsWith("%")) {
    const pct = Number.parseFloat(trimmed)
    return Number.isFinite(pct) && pct > 0
      ? { px: 0, ratio: pct / 100 }
      : ZERO_INSET
  }
  const px = Number.parseFloat(trimmed)
  return Number.isFinite(px) && px > 0 ? { px, ratio: 0 } : ZERO_INSET
}

function resolveInsetLength(spec: GridInsetSpec, length: number): number {
  const value = spec.px + spec.ratio * length
  return value > 0 ? value : 0
}

function parseFrameAttribute(value: string | null): GridFrameAttribute {
  if (value === "all" || value === "horizontal" || value === "vertical") {
    return value
  }
  return "none"
}

function parseGuidesAttribute(value: string | null): GridGuidesAttribute {
  if (value === "both" || value === "horizontal" || value === "vertical") {
    return value
  }
  return "none"
}

function parseSolidMode(value: string | null): GridSolidMode | null {
  if (value === null || value === "false" || value === "none") {
    return null
  }
  if (value === "horizontal" || value === "vertical") {
    return value
  }
  return "both"
}

function buildArmsSignature(arms: GridIntersectionArms): string {
  return (
    (arms.top ? "t" : "") +
    (arms.right ? "r" : "") +
    (arms.bottom ? "b" : "") +
    (arms.left ? "l" : "")
  )
}

function buildExposedSignature(exposed: GridIntersectionExposed): string {
  return (
    (exposed.top ? "t" : "") +
    (exposed.right ? "r" : "") +
    (exposed.bottom ? "b" : "") +
    (exposed.left ? "l" : "")
  )
}

/**
 * Pure deterministic geometry engine that computes every eligible visible
 * Grid intersection (coordinates, surviving physical arms, and outward
 * exposed perimeter directions) independently of `finish` and mark priority.
 */
export function computeGridIntersections(
  input: GridGeometryInput,
): GridIntersectionSnapshot {
  const colCount = input.colTrackSizes.length
  const rowCount = input.rowTrackSizes.length
  if (colCount === 0 || rowCount === 0) {
    return {
      colCount,
      rowCount,
      dir: input.dir,
      points: [],
      signature: `${colCount}x${rowCount}:${input.dir}:`,
    }
  }

  const colTrackStarts = new Float64Array(colCount)
  const colTrackEnds = new Float64Array(colCount)
  let cursor = 0
  for (let c = 0; c < colCount; c += 1) {
    colTrackStarts[c] = cursor
    cursor += input.colTrackSizes[c]
    colTrackEnds[c] = cursor
    cursor += input.colGap
  }
  const contentWidth = colTrackEnds[colCount - 1]

  const rowTrackStarts = new Float64Array(rowCount)
  const rowTrackEnds = new Float64Array(rowCount)
  cursor = 0
  for (let r = 0; r < rowCount; r += 1) {
    rowTrackStarts[r] = cursor
    cursor += input.rowTrackSizes[r]
    rowTrackEnds[r] = cursor
    cursor += input.rowGap
  }
  const contentHeight = rowTrackEnds[rowCount - 1]

  const boxW =
    input.boxWidth > 0
      ? input.boxWidth
      : input.paddingLeft + contentWidth + input.paddingRight
  const boxH =
    input.boxHeight > 0
      ? input.boxHeight
      : input.paddingTop + contentHeight + input.paddingBottom

  const inlineStartPad =
    input.dir === "ltr" ? input.paddingLeft : input.paddingRight

  const frameHasHorizontal =
    input.frame === "all" || input.frame === "horizontal"
  const frameHasVertical = input.frame === "all" || input.frame === "vertical"

  const frameBSActive =
    frameHasHorizontal && !input.visibility.frameBlockStartHidden
  const frameBEActive =
    frameHasHorizontal && !input.visibility.frameBlockEndHidden
  const frameISActive =
    frameHasVertical && !input.visibility.frameInlineStartHidden
  const frameIEActive =
    frameHasVertical && !input.visibility.frameInlineEndHidden

  const halfFrame = input.frameWidth > 0 ? input.frameWidth / 2 : 0
  const isInset = frameISActive ? halfFrame : 0
  const ieInset = frameIEActive ? halfFrame : 0
  const bsInset = frameBSActive ? halfFrame : 0
  const beInset = frameBEActive ? halfFrame : 0

  // 1-based logical line positions along inline [0..boxW] and block [0..boxH].
  const inlinePos = new Float64Array(colCount + 2)
  inlinePos[1] = isInset
  for (let c = 2; c <= colCount; c += 1) {
    inlinePos[c] =
      inlineStartPad + (colTrackEnds[c - 2] + colTrackStarts[c - 1]) / 2
  }
  inlinePos[colCount + 1] = Math.max(0, boxW - ieInset)

  const blockPos = new Float64Array(rowCount + 2)
  blockPos[1] = bsInset
  for (let r = 2; r <= rowCount; r += 1) {
    blockPos[r] =
      input.paddingTop + (rowTrackEnds[r - 2] + rowTrackStarts[r - 1]) / 2
  }
  blockPos[rowCount + 1] = Math.max(0, boxH - beInset)

  // 2D difference masks for solid-cell clipping: O(S + C*R).
  // vCut[colLine * (rowCount + 1) + rowSeg] > 0 means vertical guide `colLine` is clipped in row segment `rowSeg` (0..rowCount-1).
  // hCut[rowLine * (colCount + 1) + colSeg] > 0 means horizontal guide `rowLine` is clipped in col segment `colSeg` (0..colCount-1).
  const vStride = rowCount + 1
  const hStride = colCount + 1
  const vCut = new Int32Array((colCount + 2) * vStride)
  const hCut = new Int32Array((rowCount + 2) * hStride)

  for (let i = 0; i < input.solidRects.length; i += 1) {
    const rect = input.solidRects[i]
    if (rect.right - rect.left <= 0.5 || rect.bottom - rect.top <= 0.5) {
      continue
    }
    const relInlineStart =
      input.dir === "ltr"
        ? rect.left - input.paddingLeft
        : boxW - input.paddingRight - rect.right
    const relInlineEnd =
      input.dir === "ltr"
        ? rect.right - input.paddingLeft
        : boxW - input.paddingRight - rect.left
    const relBlockStart = rect.top - input.paddingTop
    const relBlockEnd = rect.bottom - input.paddingTop

    let cStart = colCount
    let cEnd = 0
    for (let c = 0; c < colCount; c += 1) {
      if (
        relInlineStart < colTrackEnds[c] - 0.5 &&
        relInlineEnd > colTrackStarts[c] + 0.5
      ) {
        if (c < cStart) cStart = c
        if (c + 1 > cEnd) cEnd = c + 1
      }
    }

    let rStart = rowCount
    let rEnd = 0
    for (let r = 0; r < rowCount; r += 1) {
      if (
        relBlockStart < rowTrackEnds[r] - 0.5 &&
        relBlockEnd > rowTrackStarts[r] + 0.5
      ) {
        if (r < rStart) rStart = r
        if (r + 1 > rEnd) rEnd = r + 1
      }
    }

    if (cStart >= cEnd || rStart >= rEnd) {
      continue
    }

    if (
      !input.visibility.cutVerticalSuspended &&
      (rect.mode === "both" || rect.mode === "vertical") &&
      cEnd - cStart > 1
    ) {
      for (let line = cStart + 2; line <= cEnd; line += 1) {
        const base = line * vStride
        vCut[base + rStart] += 1
        vCut[base + rEnd] -= 1
      }
    }

    if (
      !input.visibility.cutHorizontalSuspended &&
      (rect.mode === "both" || rect.mode === "horizontal") &&
      rEnd - rStart > 1
    ) {
      for (let line = rStart + 2; line <= rEnd; line += 1) {
        const base = line * hStride
        hCut[base + cStart] += 1
        hCut[base + cEnd] -= 1
      }
    }
  }

  for (let line = 2; line <= colCount; line += 1) {
    const base = line * vStride
    let acc = 0
    for (let r = 0; r < rowCount; r += 1) {
      acc += vCut[base + r]
      vCut[base + r] = acc
    }
  }

  for (let line = 2; line <= rowCount; line += 1) {
    const base = line * hStride
    let acc = 0
    for (let c = 0; c < colCount; c += 1) {
      acc += hCut[base + c]
      hCut[base + c] = acc
    }
  }

  // Vertex arm bitmask array: index = rowLine * (colCount + 2) + colLine
  // Bits: 1 = blockStart (top), 2 = blockEnd (bottom), 4 = inlineStart, 8 = inlineEnd
  const rowWidth = colCount + 2
  const vertexArms = new Uint8Array((rowCount + 2) * rowWidth)

  const markArm = (colLine: number, rowLine: number, bit: number): void => {
    vertexArms[rowLine * rowWidth + colLine] |= bit
  }

  // 1. Frame edges (never clipped or inset-trimmed)
  if (frameBSActive) {
    for (let c = 1; c <= colCount; c += 1) {
      markArm(c, 1, 8)
      markArm(c + 1, 1, 4)
    }
  }
  if (frameBEActive) {
    for (let c = 1; c <= colCount; c += 1) {
      markArm(c, rowCount + 1, 8)
      markArm(c + 1, rowCount + 1, 4)
    }
  }
  if (frameISActive) {
    for (let r = 1; r <= rowCount; r += 1) {
      markArm(1, r, 2)
      markArm(1, r + 1, 1)
    }
  }
  if (frameIEActive) {
    for (let r = 1; r <= rowCount; r += 1) {
      markArm(colCount + 1, r, 2)
      markArm(colCount + 1, r + 1, 1)
    }
  }

  // 2. Interior horizontal guides (rowLine = 2..rowCount)
  const guideHActive =
    (input.guides === "both" || input.guides === "horizontal") &&
    !input.visibility.guideHorizontalHidden
  const hSegmented =
    input.segmentedGuides === "both" || input.segmentedGuides === "horizontal"

  if (guideHActive && rowCount >= 2) {
    const fullStart = inlinePos[1]
    const fullEnd = inlinePos[colCount + 1]
    const fullLen = Math.max(0, fullEnd - fullStart)
    const wholeA = fullStart + resolveInsetLength(input.insets.hStart, fullLen)
    const wholeB = fullEnd - resolveInsetLength(input.insets.hEnd, fullLen)

    for (let rowLine = 2; rowLine <= rowCount; rowLine += 1) {
      const cutBase = rowLine * hStride
      for (let s = 0; s < colCount; s += 1) {
        if (hCut[cutBase + s] > 0) {
          continue
        }
        const u = inlinePos[s + 1]
        const v = inlinePos[s + 2]
        const segLen = v - u
        if (segLen <= EPS) {
          continue
        }
        if (hSegmented) {
          const inStart = resolveInsetLength(input.insets.hStart, segLen)
          const inEnd = resolveInsetLength(input.insets.hEnd, segLen)
          if (inStart < segLen - inEnd - EPS) {
            if (inStart <= EPS) {
              markArm(s + 1, rowLine, 8)
            }
            if (inEnd <= EPS) {
              markArm(s + 2, rowLine, 4)
            }
          }
        } else {
          const visA = Math.max(u, wholeA)
          const visB = Math.min(v, wholeB)
          if (visA < visB - EPS) {
            if (wholeA <= u + EPS) {
              markArm(s + 1, rowLine, 8)
            }
            if (wholeB >= v - EPS) {
              markArm(s + 2, rowLine, 4)
            }
          }
        }
      }
    }
  }

  // 3. Interior vertical guides (colLine = 2..min(declaredCols, colCount))
  const guideVActive =
    (input.guides === "both" || input.guides === "vertical") &&
    !input.visibility.guideVerticalHidden
  const vSegmented =
    input.segmentedGuides === "both" || input.segmentedGuides === "vertical"
  const maxVerticalGuideLine = Math.min(
    Math.max(1, input.declaredCols),
    colCount,
  )

  if (guideVActive && maxVerticalGuideLine >= 2) {
    const fullStart = blockPos[1]
    const fullEnd = blockPos[rowCount + 1]
    const fullLen = Math.max(0, fullEnd - fullStart)
    const wholeA = fullStart + resolveInsetLength(input.insets.vStart, fullLen)
    const wholeB = fullEnd - resolveInsetLength(input.insets.vEnd, fullLen)

    for (let colLine = 2; colLine <= maxVerticalGuideLine; colLine += 1) {
      const cutBase = colLine * vStride
      for (let s = 0; s < rowCount; s += 1) {
        if (vCut[cutBase + s] > 0) {
          continue
        }
        const u = blockPos[s + 1]
        const v = blockPos[s + 2]
        const segLen = v - u
        if (segLen <= EPS) {
          continue
        }
        if (vSegmented) {
          const inStart = resolveInsetLength(input.insets.vStart, segLen)
          const inEnd = resolveInsetLength(input.insets.vEnd, segLen)
          if (inStart < segLen - inEnd - EPS) {
            if (inStart <= EPS) {
              markArm(colLine, s + 1, 2)
            }
            if (inEnd <= EPS) {
              markArm(colLine, s + 2, 1)
            }
          }
        } else {
          const visA = Math.max(u, wholeA)
          const visB = Math.min(v, wholeB)
          if (visA < visB - EPS) {
            if (wholeA <= u + EPS) {
              markArm(colLine, s + 1, 2)
            }
            if (wholeB >= v - EPS) {
              markArm(colLine, s + 2, 1)
            }
          }
        }
      }
    }
  }

  // 4. Collect eligible intersections in deterministic row-major order.
  const points: DetectedIntersection[] = []
  const sigParts: string[] = [`${colCount}x${rowCount}:${input.dir}`]

  for (let rowLine = 1; rowLine <= rowCount + 1; rowLine += 1) {
    const y = roundCoord(blockPos[rowLine])
    for (let colLine = 1; colLine <= colCount + 1; colLine += 1) {
      const mask = vertexArms[rowLine * rowWidth + colLine]
      const top = (mask & 1) !== 0
      const bottom = (mask & 2) !== 0
      const inlineStart = (mask & 4) !== 0
      const inlineEnd = (mask & 8) !== 0
      if (!(top || bottom) || !(inlineStart || inlineEnd)) {
        continue
      }

      const left = input.dir === "ltr" ? inlineStart : inlineEnd
      const right = input.dir === "ltr" ? inlineEnd : inlineStart
      const arms: GridIntersectionArms = { top, right, bottom, left }

      const exposed: GridIntersectionExposed = {
        top: rowLine === 1 && bottom,
        bottom: rowLine === rowCount + 1 && top,
        left:
          (input.dir === "ltr" ? colLine === 1 : colLine === colCount + 1) &&
          right,
        right:
          (input.dir === "ltr" ? colLine === colCount + 1 : colLine === 1) &&
          left,
      }

      const physX = roundCoord(
        input.dir === "ltr" ? inlinePos[colLine] : boxW - inlinePos[colLine],
      )
      const key = `${colLine}:${rowLine}`
      points.push({
        key,
        colLine,
        rowLine,
        x: physX,
        y,
        arms,
        exposed,
      })
      sigParts.push(
        `${key}@${physX},${y}:${buildArmsSignature(arms)}:${buildExposedSignature(exposed)}`,
      )
    }
  }

  return {
    colCount,
    rowCount,
    dir: input.dir,
    points,
    signature: sigParts.join("|"),
  }
}

function parseSingleMarkCoord(raw: string, maxLine: number): number | null {
  const value = raw.trim()
  if (!value || value === "invalid") {
    return null
  }
  if (value === "start") {
    return maxLine >= 1 ? 1 : null
  }
  if (value === "end") {
    return maxLine >= 1 ? maxLine : null
  }
  if (!/^\d+$/.test(value)) {
    return null
  }
  const num = Number.parseInt(value, 10)
  return num >= 1 && num <= maxLine ? num : null
}

function resolveResponsiveMarkCoord(
  raw: string | null,
  maxLine: number,
  responsiveMode: "container" | "viewport",
  scopeWidth: number,
  viewportWidth: number,
): number | null {
  if (!raw) {
    return null
  }
  const trimmed = raw.trim()
  if (!trimmed) {
    return null
  }
  if (!trimmed.startsWith("{") && !trimmed.includes(":")) {
    return parseSingleMarkCoord(trimmed, maxLine)
  }

  let map: Record<string, unknown> | null = null
  if (trimmed.startsWith("{")) {
    try {
      const parsed: unknown = JSON.parse(trimmed)
      if (typeof parsed === "object" && parsed !== null) {
        map = parsed as Record<string, unknown>
      }
    } catch {
      return null
    }
  } else {
    map = {}
    for (const pair of trimmed.split(",")) {
      const idx = pair.indexOf(":")
      if (idx > 0) {
        map[pair.slice(0, idx).trim()] = pair.slice(idx + 1).trim()
      }
    }
  }
  if (!map) {
    return null
  }

  const width = responsiveMode === "viewport" ? viewportWidth : scopeWidth
  const table =
    responsiveMode === "viewport"
      ? VIEWPORT_BREAKPOINT_PX
      : CONTAINER_BREAKPOINT_PX
  const order =
    responsiveMode === "viewport" ? VIEWPORT_TIER_ORDER : CONTAINER_TIER_ORDER

  let resolved: unknown = map.base
  for (let i = 0; i < order.length; i += 1) {
    const tier = order[i]
    if (Object.hasOwn(map, tier) && width >= table[tier]) {
      resolved = map[tier]
    }
  }

  if (typeof resolved === "number") {
    return Number.isInteger(resolved) && resolved >= 1 && resolved <= maxLine
      ? resolved
      : null
  }
  if (typeof resolved === "string") {
    return parseSingleMarkCoord(resolved, maxLine)
  }
  return null
}

function resolveEncodedMarkAxisFromStyle(
  style: CSSStyleDeclaration | undefined,
  axis: "x" | "y",
  maxLine: number,
  responsiveMode: "container" | "viewport",
  scopeWidth: number,
  viewportWidth: number,
): number | null {
  if (!style || typeof style.getPropertyValue !== "function") return null
  const cPre = axis === "x" ? "--_mxc" : "--_myc"
  const kPre = axis === "x" ? "--_mxk" : "--_myk"
  let kind =
    style.getPropertyValue(`${kPre}-base`).trim() ||
    style.getPropertyValue(`${kPre}-cq`).trim()
  let col =
    style.getPropertyValue(`${cPre}-base`).trim() ||
    style.getPropertyValue(`${cPre}-cq`).trim()
  const isVp = responsiveMode === "viewport"
  const width = isVp ? viewportWidth : scopeWidth
  const table = isVp ? VIEWPORT_BREAKPOINT_PX : CONTAINER_BREAKPOINT_PX
  const order = isVp ? VIEWPORT_TIER_ORDER : CONTAINER_TIER_ORDER
  const tag = isVp ? "v" : "c"
  for (let i = 0; i < order.length; i += 1) {
    const tier = order[i]
    if (width >= table[tier]) {
      const tk = style.getPropertyValue(`${kPre}-${tag}-${tier}`).trim()
      if (tk) {
        kind = tk
        col = style.getPropertyValue(`${cPre}-${tag}-${tier}`).trim()
      }
    }
  }
  if (kind === "1") return maxLine >= 1 ? 1 : null
  if (kind === "2") return maxLine >= 1 ? maxLine : null
  return kind === "3" ? parseSingleMarkCoord(col, maxLine) : null
}

/**
 * Pure DOM-attribute priority resolver (`GridMark` > `cornerMarks` > automatic).
 * Performs zero geometry or computed-style reads so priority changes incur
 * zero measurement cost per ADR-0036.
 */
export function resolveReservedIntersections(
  gridEl: HTMLElement,
  colCount: number,
  rowCount: number,
  scopeWidth: number,
  viewportWidth: number,
): ReadonlySet<string> {
  const reserved = new Set<string>()
  if (colCount === 0 || rowCount === 0) return reserved
  const maxColLine = colCount + 1
  const maxRowLine = rowCount + 1
  const mode: "container" | "viewport" =
    gridEl.getAttribute("data-responsive") === "viewport"
      ? "viewport"
      : "container"
  // 1. Explicit GridMarks (direct children of this Grid only; CSS-hidden valid marks still reserve).
  for (let i = 0; i < gridEl.children.length; i += 1) {
    const child = gridEl.children[i]
    if (child.getAttribute("data-slot") !== "grid-mark") continue
    const rawX = child.getAttribute("data-mark-x")
    const rawY = child.getAttribute("data-mark-y")
    const st = (child as Partial<HTMLElement>).style
    const x =
      rawX !== null
        ? resolveResponsiveMarkCoord(
            rawX,
            maxColLine,
            mode,
            scopeWidth,
            viewportWidth,
          )
        : resolveEncodedMarkAxisFromStyle(
            st,
            "x",
            maxColLine,
            mode,
            scopeWidth,
            viewportWidth,
          )
    const y =
      rawY !== null
        ? resolveResponsiveMarkCoord(
            rawY,
            maxRowLine,
            mode,
            scopeWidth,
            viewportWidth,
          )
        : resolveEncodedMarkAxisFromStyle(
            st,
            "y",
            maxRowLine,
            mode,
            scopeWidth,
            viewportWidth,
          )
    if (x !== null && y !== null) reserved.add(`${x}:${y}`)
  }

  // 2. CornerMarks (all 4 corners reserved whenever cornerMarks is enabled,
  // including CSS-suppressed corners per ADR-0032).
  const cornerMarks = gridEl.getAttribute("data-corner-marks")
  if (cornerMarks && cornerMarks !== "none") {
    reserved.add("1:1")
    reserved.add(`${maxColLine}:1`)
    reserved.add(`1:${maxRowLine}`)
    reserved.add(`${maxColLine}:${maxRowLine}`)
  }

  return reserved
}

function serializeReservedKeys(keys: ReadonlySet<string>): string {
  if (keys.size === 0) return ""
  return Array.from(keys).sort().join(",")
}

function compareHandlesInDomOrder(
  a: GridDetectorHandle,
  b: GridDetectorHandle,
): number {
  if (a === b) return 0
  const pos = a.anchorEl.compareDocumentPosition(b.anchorEl)
  if ((pos & Node.DOCUMENT_POSITION_FOLLOWING) !== 0) return -1
  if ((pos & Node.DOCUMENT_POSITION_PRECEDING) !== 0) return 1
  return 0
}

function readBorderBoxSize(
  entry: ResizeObserverEntry,
): { readonly width: number; readonly height: number } | null {
  const box = entry.borderBoxSize
  if (box && box.length > 0) {
    return {
      width: box[0].inlineSize,
      height: box[0].blockSize,
    }
  }
  return null
}

function decodeVisibilityMask(mask: number): GridVisibilityFlags {
  const safe = mask < 0 ? 0 : mask
  return {
    frameBlockStartHidden: (safe & 1) !== 0,
    frameBlockEndHidden: (safe & 2) !== 0,
    frameInlineStartHidden: (safe & 4) !== 0,
    frameInlineEndHidden: (safe & 8) !== 0,
    guideHorizontalHidden: (safe & 16) !== 0,
    guideVerticalHidden: (safe & 32) !== 0,
    cutHorizontalSuspended: (safe & 64) !== 0,
    cutVerticalSuspended: (safe & 128) !== 0,
  }
}

function visibilityEquals(
  a: GridVisibilityFlags,
  b: GridVisibilityFlags,
): boolean {
  return (
    a.frameBlockStartHidden === b.frameBlockStartHidden &&
    a.frameBlockEndHidden === b.frameBlockEndHidden &&
    a.frameInlineStartHidden === b.frameInlineStartHidden &&
    a.frameInlineEndHidden === b.frameInlineEndHidden &&
    a.guideHorizontalHidden === b.guideHorizontalHidden &&
    a.guideVerticalHidden === b.guideVerticalHidden &&
    a.cutHorizontalSuspended === b.cutHorizontalSuspended &&
    a.cutVerticalSuspended === b.cutVerticalSuspended
  )
}

function insetEquals(a: GridInsetSpec, b: GridInsetSpec): boolean {
  return Math.abs(a.px - b.px) <= 0.01 && Math.abs(a.ratio - b.ratio) <= 0.0001
}

function supportsAnchorPositioning(): boolean {
  return (
    typeof CSS !== "undefined" &&
    typeof CSS.supports === "function" &&
    CSS.supports("right", "anchor(--a right)")
  )
}

function readInlineLayoutStyleKey(el: HTMLElement): string {
  const s = el.style
  return [
    s.gap,
    s.columnGap,
    s.rowGap,
    s.gridTemplateColumns,
    s.gridTemplateRows,
    s.padding,
    s.paddingLeft,
    s.paddingRight,
    s.paddingTop,
    s.paddingBottom,
    s.direction,
    s.getPropertyValue("--_grid-cols"),
    s.getPropertyValue("--_grid-rows"),
  ].join("|")
}

function readCellInlineLayoutStyleKey(el: HTMLElement): string {
  const s = el.style
  return [
    s.gridColumn,
    s.gridColumnStart,
    s.gridColumnEnd,
    s.gridRow,
    s.gridRowStart,
    s.gridRowEnd,
    s.gridArea,
    s.order,
    s.display,
    s.getPropertyValue("--_c-start"),
    s.getPropertyValue("--_c-span"),
    s.getPropertyValue("--_r-start"),
    s.getPropertyValue("--_r-span"),
    s.getPropertyValue("--grid-cut"),
    s.getPropertyValue("--grid-cut-horizontal"),
    s.getPropertyValue("--grid-cut-vertical"),
  ].join("|")
}

const OBSERVED_MUTATION_ATTRIBUTES = [
  "data-frame",
  "data-guides",
  "data-segmented-guides",
  "data-corner-marks",
  "data-declared-columns",
  "data-responsive",
  "dir",
  "data-solid",
  "data-mark-x",
  "data-mark-y",
  "style",
]

interface CachedTracks {
  readonly colTrackSizes: readonly number[]
  readonly rowTrackSizes: readonly number[]
  readonly colGap: number
  readonly rowGap: number
  readonly paddingLeft: number
  readonly paddingRight: number
  readonly paddingTop: number
  readonly paddingBottom: number
  readonly boxWidth: number
  readonly boxHeight: number
  readonly frameWidth: number
  readonly dir: "ltr" | "rtl"
  readonly declaredCols: number
}

interface AnchorProbeRecord {
  readonly cell: HTMLElement
  readonly probeEl: HTMLSpanElement
  readonly ownsCustomAnchor: boolean
  lastWidth: number
  lastHeight: number
}

let nextAnchorId = 1

class GridDetectorCoordinator {
  private readonly gridEl: HTMLElement
  private readonly handles: GridDetectorHandle[] = []
  private activeHandle: GridDetectorHandle | null = null

  private ro: ResizeObserver | null = null
  private mo: MutationObserver | null = null
  private rafId: number | null = null
  private disposed = false

  private probeHost: HTMLSpanElement | null = null
  private visProbe: HTMLSpanElement | null = null
  private insetProbes: {
    hStart: HTMLSpanElement
    hEnd: HTMLSpanElement
    vStart: HTMLSpanElement
    vEnd: HTMLSpanElement
  } | null = null
  private scopeEl: Element | null = null
  private viewportObserved = false

  private readonly anchorSupported: boolean
  private readonly observedCells = new Set<HTMLElement>()
  private readonly solidAnchorProbes = new Map<HTMLElement, AnchorProbeRecord>()
  private readonly probeToCell = new Map<Element, AnchorProbeRecord>()
  private readonly cachedSolidRects = new Map<HTMLElement, GridSolidRect>()
  private readonly dirtyCells = new Set<HTMLElement>()
  private readonly cellInlineStyleKeys = new WeakMap<HTMLElement, string>()
  private gridInlineStyleKey = ""

  private tracksDirty = true
  private configDirty = true
  private priorityDirty = true

  private visProbeReady = false
  private insetProbeReady = {
    hStart: false,
    hEnd: false,
    vStart: false,
    vEnd: false,
  }
  private visibility: GridVisibilityFlags = DEFAULT_VISIBILITY
  private probeDir: "ltr" | "rtl" | null = null
  private insets: {
    hStart: GridInsetSpec
    hEnd: GridInsetSpec
    vStart: GridInsetSpec
    vEnd: GridInsetSpec
  } = {
    hStart: ZERO_INSET,
    hEnd: ZERO_INSET,
    vStart: ZERO_INSET,
    vEnd: ZERO_INSET,
  }

  private gridBoxWidth = 0
  private gridBoxHeight = 0
  private scopeWidth = 0
  private viewportWidth = 0
  private cachedTracks: CachedTracks | null = null
  private cachedSnapshot: GridIntersectionSnapshot | null = null
  private cachedReservedKeys: ReadonlySet<string> = new Set<string>()
  private cachedReservedSignature = ""
  private lastPublishedSignature = ""

  constructor(gridEl: HTMLElement) {
    this.gridEl = gridEl
    this.anchorSupported = supportsAnchorPositioning()
    this.gridInlineStyleKey = readInlineLayoutStyleKey(gridEl)
    this.viewportWidth = typeof window !== "undefined" ? window.innerWidth : 0
  }

  register(handle: GridDetectorHandle): void {
    const alreadyHasActive = this.handles.length > 0
    this.handles.push(handle)
    this.handles.sort(compareHandlesInDomOrder)

    const nextActive = this.handles[0]
    if (alreadyHasActive) {
      if (handle !== nextActive) {
        warnDuplicateDetector()
        handle.onState({
          active: false,
          snapshot: null,
          reservedKeys: this.cachedReservedKeys,
        })
        return
      }
      // New handle mounted ahead of the previous active handle: transfer ownership.
      warnDuplicateDetector()
      const prev = this.activeHandle
      this.activeHandle = nextActive
      if (prev && prev !== nextActive) {
        prev.onState({
          active: false,
          snapshot: null,
          reservedKeys: this.cachedReservedKeys,
        })
      }
      this.attachProbeHostTo(nextActive.anchorEl)
      this.publishCurrentToActive(true)
      return
    }

    this.activeHandle = nextActive
    this.startEngine(nextActive.anchorEl)
  }

  unregister(handle: GridDetectorHandle): boolean {
    const idx = this.handles.indexOf(handle)
    if (idx !== -1) {
      this.handles.splice(idx, 1)
    }

    if (this.handles.length === 0) {
      this.dispose()
      return true
    }

    if (this.activeHandle === handle) {
      const nextActive = this.handles[0]
      this.activeHandle = nextActive
      this.attachProbeHostTo(nextActive.anchorEl)
      this.publishCurrentToActive(true)
    }
    return false
  }

  private startEngine(anchorEl: HTMLElement): void {
    if (typeof ResizeObserver === "undefined") {
      this.scheduleFlush()
      return
    }

    this.ro = new ResizeObserver((entries) => {
      this.onResize(entries)
    })

    // Create probe DOM tree inside the active detector span (never inside gridEl directly).
    const host = document.createElement("span")
    host.setAttribute("aria-hidden", "true")
    host.setAttribute("data-grid-probes", "")

    const visProbe = document.createElement("span")
    visProbe.setAttribute("aria-hidden", "true")
    visProbe.setAttribute("data-grid-vis-probe", "")
    host.appendChild(visProbe)

    const insetBox = document.createElement("span")
    insetBox.setAttribute("aria-hidden", "true")
    insetBox.setAttribute("data-grid-inset-box", "")

    const makeInsetProbe = (which: string): HTMLSpanElement => {
      const el = document.createElement("span")
      el.setAttribute("aria-hidden", "true")
      el.setAttribute("data-grid-inset-probe", which)
      insetBox.appendChild(el)
      return el
    }

    const insetProbes = {
      hStart: makeInsetProbe("h-start"),
      hEnd: makeInsetProbe("h-end"),
      vStart: makeInsetProbe("v-start"),
      vEnd: makeInsetProbe("v-end"),
    }
    host.appendChild(insetBox)

    this.probeHost = host
    this.visProbe = visProbe
    this.insetProbes = insetProbes
    anchorEl.appendChild(host)

    // Single ResizeObserver watches gridEl, scope, probes, and direct cells.
    this.ro.observe(this.gridEl)
    this.ro.observe(visProbe)
    this.ro.observe(insetProbes.hStart)
    this.ro.observe(insetProbes.hEnd)
    this.ro.observe(insetProbes.vStart)
    this.ro.observe(insetProbes.vEnd)

    this.attachScopeObserver()
    this.syncDirectCells(true)

    if (typeof MutationObserver !== "undefined") {
      this.mo = new MutationObserver((records) => {
        this.onMutations(records)
      })
      this.mo.observe(this.gridEl, {
        childList: true,
        attributes: true,
        subtree: true,
        attributeFilter: OBSERVED_MUTATION_ATTRIBUTES,
      })
    }

    this.scheduleFlush()
  }

  private attachProbeHostTo(anchorEl: HTMLElement): void {
    if (this.probeHost && this.probeHost.parentElement !== anchorEl) {
      anchorEl.appendChild(this.probeHost)
    }
  }

  private attachScopeObserver(): void {
    if (!this.ro) return
    const scope = this.gridEl.closest('[data-slot="grid-scope"]')
    if (scope && scope !== this.gridEl) {
      this.scopeEl = scope
      this.ro.observe(scope)
    }
    if (
      this.gridEl.getAttribute("data-responsive") === "viewport" &&
      document.documentElement !== this.gridEl &&
      document.documentElement !== this.scopeEl
    ) {
      this.viewportObserved = true
      this.ro.observe(document.documentElement)
    }
  }

  private syncDirectCells(initial: boolean): void {
    const currentCells = new Set<HTMLElement>()
    const children = this.gridEl.children
    for (let i = 0; i < children.length; i += 1) {
      const child = children[i]
      if (
        child instanceof HTMLElement &&
        child.getAttribute("data-slot") === "grid-cell"
      ) {
        currentCells.add(child)
      }
    }

    // Remove departed cells
    for (const cell of this.observedCells) {
      if (!currentCells.has(cell)) {
        this.ro?.unobserve(cell)
        this.observedCells.delete(cell)
        this.cachedSolidRects.delete(cell)
        this.dirtyCells.delete(cell)
        this.removeAnchorProbe(cell)
      }
    }

    // Add newly mounted cells and sync solid anchor probes
    for (const cell of currentCells) {
      if (!this.observedCells.has(cell)) {
        this.observedCells.add(cell)
        this.ro?.observe(cell)
        this.cellInlineStyleKeys.set(cell, readCellInlineLayoutStyleKey(cell))
        if (!initial) {
          this.tracksDirty = true
        }
      }
      const solidMode = parseSolidMode(cell.getAttribute("data-solid"))
      if (solidMode !== null) {
        if (!this.cachedSolidRects.has(cell)) {
          this.dirtyCells.add(cell)
        }
        this.ensureAnchorProbe(cell)
      } else if (this.solidAnchorProbes.has(cell)) {
        this.removeAnchorProbe(cell)
        this.cachedSolidRects.delete(cell)
        this.configDirty = true
      }
    }
  }

  private ensureAnchorProbe(cell: HTMLElement): void {
    if (!this.anchorSupported || !this.probeHost || !this.ro) {
      return
    }
    if (this.solidAnchorProbes.has(cell)) {
      return
    }
    const externalAnchor = cell.getAttribute("data-cut-anchor")?.trim()
    let anchorName: string
    let ownsCustomAnchor = false
    if (externalAnchor && externalAnchor.startsWith("--")) {
      anchorName = externalAnchor
    } else {
      anchorName = `--_gi-c-${nextAnchorId}`
      nextAnchorId += 1
      cell.setAttribute("data-gi-anchor", "")
      cell.style.setProperty("--_gi-anchor", anchorName)
      ownsCustomAnchor = true
    }

    const probeEl = document.createElement("span")
    probeEl.setAttribute("aria-hidden", "true")
    probeEl.setAttribute("data-grid-anchor-probe", "")
    probeEl.style.setProperty("right", `anchor(${anchorName} right, 0px)`)
    probeEl.style.setProperty("bottom", `anchor(${anchorName} bottom, 0px)`)
    this.probeHost.appendChild(probeEl)

    const record: AnchorProbeRecord = {
      cell,
      probeEl,
      ownsCustomAnchor,
      lastWidth: -1,
      lastHeight: -1,
    }
    this.solidAnchorProbes.set(cell, record)
    this.probeToCell.set(probeEl, record)
    this.ro.observe(probeEl)
  }

  private removeAnchorProbe(cell: HTMLElement): void {
    const record = this.solidAnchorProbes.get(cell)
    if (!record) return
    this.ro?.unobserve(record.probeEl)
    record.probeEl.remove()
    if (record.ownsCustomAnchor) {
      cell.removeAttribute("data-gi-anchor")
      cell.style.removeProperty("--_gi-anchor")
    }
    this.probeToCell.delete(record.probeEl)
    this.solidAnchorProbes.delete(cell)
  }

  private onResize(entries: ResizeObserverEntry[]): void {
    if (this.disposed) return

    let needsFlush = false

    for (let i = 0; i < entries.length; i += 1) {
      const entry = entries[i]
      const target = entry.target

      if (target === this.gridEl) {
        const size = readBorderBoxSize(entry)
        if (
          size &&
          (Math.abs(size.width - this.gridBoxWidth) > 0.01 ||
            Math.abs(size.height - this.gridBoxHeight) > 0.01)
        ) {
          this.gridBoxWidth = size.width
          this.gridBoxHeight = size.height
          this.tracksDirty = true
          // Grid size changed: solid cells may have resized or shifted.
          for (const solidCell of this.solidAnchorProbes.keys()) {
            this.dirtyCells.add(solidCell)
          }
          if (!this.anchorSupported) {
            for (const cell of this.observedCells) {
              if (parseSolidMode(cell.getAttribute("data-solid")) !== null) {
                this.dirtyCells.add(cell)
              }
            }
          }
          needsFlush = true
        }
        continue
      }

      if (target === this.scopeEl) {
        const size = readBorderBoxSize(entry)
        if (size && Math.abs(size.width - this.scopeWidth) > 0.01) {
          this.scopeWidth = size.width
          this.tracksDirty = true
          this.priorityDirty = true
          for (const cell of this.observedCells) {
            if (parseSolidMode(cell.getAttribute("data-solid")) !== null) {
              this.dirtyCells.add(cell)
            }
          }
          needsFlush = true
        }
        continue
      }

      if (this.viewportObserved && target === document.documentElement) {
        const size = readBorderBoxSize(entry)
        if (size && Math.abs(size.width - this.viewportWidth) > 0.01) {
          this.viewportWidth = size.width
          this.tracksDirty = true
          this.priorityDirty = true
          needsFlush = true
        }
        continue
      }

      if (target === this.visProbe) {
        const size = readBorderBoxSize(entry)
        if (size) {
          const nextVis = decodeVisibilityMask(Math.round(size.width) - 1)
          const nextDir: "ltr" | "rtl" =
            Math.round(size.height) >= 2 ? "rtl" : "ltr"
          const changed =
            !this.visProbeReady ||
            !visibilityEquals(this.visibility, nextVis) ||
            this.probeDir !== nextDir
          this.visProbeReady = true
          if (changed) {
            if (this.probeDir !== null && this.probeDir !== nextDir) {
              this.tracksDirty = true
            }
            this.visibility = nextVis
            this.probeDir = nextDir
            this.configDirty = true
            needsFlush = true
          }
        }
        continue
      }

      if (this.insetProbes) {
        const insetKey =
          target === this.insetProbes.hStart
            ? "hStart"
            : target === this.insetProbes.hEnd
              ? "hEnd"
              : target === this.insetProbes.vStart
                ? "vStart"
                : target === this.insetProbes.vEnd
                  ? "vEnd"
                  : null
        if (insetKey !== null) {
          const size = readBorderBoxSize(entry)
          if (size) {
            const px = Math.max(0, size.width - 1)
            const ratio = Math.max(0, (size.height - size.width) / 1000)
            const nextSpec: GridInsetSpec = { px, ratio }
            if (
              !this.insetProbeReady[insetKey] ||
              !insetEquals(this.insets[insetKey], nextSpec)
            ) {
              this.insetProbeReady[insetKey] = true
              this.insets[insetKey] = nextSpec
              this.configDirty = true
              needsFlush = true
            }
          }
          continue
        }
      }

      const anchorRecord = this.probeToCell.get(target)
      if (anchorRecord) {
        const size = readBorderBoxSize(entry)
        if (size) {
          const moved =
            anchorRecord.lastWidth < 0 ||
            Math.abs(size.width - anchorRecord.lastWidth) > 0.25 ||
            Math.abs(size.height - anchorRecord.lastHeight) > 0.25
          anchorRecord.lastWidth = size.width
          anchorRecord.lastHeight = size.height
          if (moved) {
            this.dirtyCells.add(anchorRecord.cell)
            needsFlush = true
          }
        }
        continue
      }

      // Direct [data-slot="grid-cell"] resized or toggled display:none <-> visible.
      // Do NOT read entry.borderBoxSize on the cell so affected-cell read count stays <= 1.
      if (target instanceof HTMLElement && this.observedCells.has(target)) {
        this.tracksDirty = true
        if (parseSolidMode(target.getAttribute("data-solid")) !== null) {
          this.dirtyCells.add(target)
        }
        needsFlush = true
      }
    }

    if (needsFlush) {
      this.scheduleFlush()
    }
  }

  private onMutations(records: MutationRecord[]): void {
    if (this.disposed) return

    let geometryDirty = false
    let priorityOnlyDirty = false
    let cellsChanged = false

    for (let i = 0; i < records.length; i += 1) {
      const record = records[i]
      const target = record.target
      if (!(target instanceof Element)) continue
      // Strictly isolate nested Grids: ignore mutations owned by any inner Grid.
      if (target.closest('[data-slot="grid"]') !== this.gridEl) {
        continue
      }

      if (record.type === "childList") {
        if (target !== this.gridEl) {
          continue
        }
        const nodes = [
          ...Array.from(record.addedNodes),
          ...Array.from(record.removedNodes),
        ]
        for (let j = 0; j < nodes.length; j += 1) {
          const node = nodes[j]
          if (!(node instanceof Element)) continue
          const slot = node.getAttribute("data-slot")
          if (
            slot === "grid-mark" ||
            slot === "corner-marks" ||
            slot === "grid-corner-gate" ||
            node.hasAttribute("data-grid-corner-gate") ||
            node.hasAttribute("data-grid-mark-probe")
          ) {
            priorityOnlyDirty = true
          } else if (
            slot === "grid-intersections" ||
            slot === "grid-guide" ||
            node.hasAttribute("data-grid-gutter")
          ) {
            // Ignored decorative mutations handled elsewhere.
          } else {
            cellsChanged = true
            geometryDirty = true
          }
        }
        continue
      }

      if (record.type === "attributes") {
        const attr = record.attributeName
        if (!attr) continue

        if (target === this.gridEl) {
          if (attr === "data-corner-marks") {
            priorityOnlyDirty = true
          } else if (
            attr === "data-frame" ||
            attr === "data-guides" ||
            attr === "data-segmented-guides"
          ) {
            this.configDirty = true
            geometryDirty = true
          } else if (
            attr === "data-declared-columns" ||
            attr === "data-responsive" ||
            attr === "dir"
          ) {
            this.tracksDirty = true
            if (attr === "data-responsive") {
              this.priorityDirty = true
              if (
                this.gridEl.getAttribute("data-responsive") === "viewport" &&
                !this.viewportObserved &&
                this.ro
              ) {
                this.viewportObserved = true
                this.ro.observe(document.documentElement)
              }
            }
            geometryDirty = true
          } else if (attr === "style") {
            const nextKey = readInlineLayoutStyleKey(this.gridEl)
            if (nextKey !== this.gridInlineStyleKey) {
              this.gridInlineStyleKey = nextKey
              this.tracksDirty = true
              geometryDirty = true
            }
          }
          continue
        }

        if (target.parentElement !== this.gridEl) {
          continue
        }

        const slot = target.getAttribute("data-slot")
        if (slot === "grid-mark") {
          if (
            attr === "data-mark-x" ||
            attr === "data-mark-y" ||
            attr === "style"
          ) {
            priorityOnlyDirty = true
          }
          continue
        }

        if (slot === "grid-cell" && target instanceof HTMLElement) {
          if (attr === "data-solid") {
            cellsChanged = true
            this.dirtyCells.add(target)
            this.configDirty = true
            geometryDirty = true
          } else if (attr === "style") {
            const nextKey = readCellInlineLayoutStyleKey(target)
            const prevKey = this.cellInlineStyleKeys.get(target) ?? ""
            if (nextKey !== prevKey) {
              this.cellInlineStyleKeys.set(target, nextKey)
              this.tracksDirty = true
              if (parseSolidMode(target.getAttribute("data-solid")) !== null) {
                this.dirtyCells.add(target)
              }
              geometryDirty = true
            }
          }
        }
      }
    }

    if (cellsChanged) {
      this.syncDirectCells(false)
    }

    if (geometryDirty) {
      if (priorityOnlyDirty) {
        this.priorityDirty = true
      }
      this.scheduleFlush()
      return
    }

    // Pure priority-only update: zero geometry reads, zero recalculations, zero rAF.
    if (priorityOnlyDirty && this.cachedSnapshot) {
      this.refreshPriorityOnly()
    }
  }

  private refreshPriorityOnly(): void {
    const snap = this.cachedSnapshot
    if (!snap) return
    const nextReserved = resolveReservedIntersections(
      this.gridEl,
      snap.colCount,
      snap.rowCount,
      this.scopeWidth || this.gridBoxWidth,
      this.viewportWidth,
    )
    const nextSig = serializeReservedKeys(nextReserved)
    if (nextSig === this.cachedReservedSignature) {
      return
    }
    this.cachedReservedKeys = nextReserved
    this.cachedReservedSignature = nextSig
    this.publishCurrentToActive(false)
  }

  private scheduleFlush(): void {
    if (this.disposed || this.rafId !== null) {
      return
    }
    if (typeof requestAnimationFrame === "undefined") {
      this.flush()
      return
    }
    this.rafId = requestAnimationFrame(() => {
      this.rafId = null
      this.flush()
    })
  }

  private flush(): void {
    if (this.disposed || !this.activeHandle) {
      return
    }

    const hadTracksDirty = this.tracksDirty
    const hadConfigDirty = this.configDirty
    const hadDirtyCells = this.dirtyCells.size > 0
    const hadPriorityDirty = this.priorityDirty

    if (
      !hadTracksDirty &&
      !hadConfigDirty &&
      !hadDirtyCells &&
      !hadPriorityDirty &&
      this.cachedSnapshot
    ) {
      return
    }

    // 1. Read grid tracks once only when tracksDirty (or before first measurement).
    if (hadTracksDirty || !this.cachedTracks) {
      const cs = window.getComputedStyle(this.gridEl)
      const colTrackSizes = parseTrackSizes(cs.gridTemplateColumns)
      const rowTrackSizes = parseTrackSizes(cs.gridTemplateRows)
      const colGap = parsePx(cs.columnGap)
      const rowGap = parsePx(cs.rowGap)
      const paddingLeft = parsePx(cs.paddingLeft)
      const paddingRight = parsePx(cs.paddingRight)
      const paddingTop = parsePx(cs.paddingTop)
      const paddingBottom = parsePx(cs.paddingBottom)
      const frameWidth = parsePx(cs.getPropertyValue("--_frame-width") || "1px")
      const dir: "ltr" | "rtl" = cs.direction === "rtl" ? "rtl" : "ltr"

      const declaredAttr = this.gridEl.getAttribute("data-declared-columns")
      const declaredFromAttr = declaredAttr
        ? Number.parseInt(declaredAttr, 10)
        : Number.NaN
      const declaredFromVar = Number.parseInt(
        cs.getPropertyValue("--_grid-cols"),
        10,
      )
      const declaredCols =
        Number.isInteger(declaredFromAttr) && declaredFromAttr >= 1
          ? declaredFromAttr
          : Number.isInteger(declaredFromVar) && declaredFromVar >= 1
            ? declaredFromVar
            : Math.max(1, colTrackSizes.length)

      // Fallback visibility / inset resolution before ResizeObserver probes deliver first frame.
      if (!this.visProbeReady) {
        const readVis = (specific: string, fallback: string): boolean => {
          const val = (
            cs.getPropertyValue(specific) || cs.getPropertyValue(fallback)
          ).trim()
          return val === "hidden"
        }
        const readCut = (specific: string): boolean => {
          const val = (
            cs.getPropertyValue(specific) || cs.getPropertyValue("--grid-cut")
          ).trim()
          return val === "off" || val === "none"
        }
        this.visibility = {
          frameBlockStartHidden: readVis(
            "--frame-block-start-visibility",
            "--frame-visibility",
          ),
          frameBlockEndHidden: readVis(
            "--frame-block-end-visibility",
            "--frame-visibility",
          ),
          frameInlineStartHidden: readVis(
            "--frame-inline-start-visibility",
            "--frame-visibility",
          ),
          frameInlineEndHidden: readVis(
            "--frame-inline-end-visibility",
            "--frame-visibility",
          ),
          guideHorizontalHidden: readVis(
            "--guide-horizontal-visibility",
            "--guide-visibility",
          ),
          guideVerticalHidden: readVis(
            "--guide-vertical-visibility",
            "--guide-visibility",
          ),
          cutHorizontalSuspended: readCut("--grid-cut-horizontal"),
          cutVerticalSuspended: readCut("--grid-cut-vertical"),
        }
      }

      if (
        !this.insetProbeReady.hStart ||
        !this.insetProbeReady.hEnd ||
        !this.insetProbeReady.vStart ||
        !this.insetProbeReady.vEnd
      ) {
        const readInset = (
          endProp: string,
          axisProp: string,
        ): GridInsetSpec => {
          const raw =
            cs.getPropertyValue(endProp) ||
            cs.getPropertyValue(axisProp) ||
            cs.getPropertyValue("--guide-inset")
          return parseInsetFallback(raw)
        }
        if (!this.insetProbeReady.hStart) {
          this.insets.hStart = readInset(
            "--guide-horizontal-inset-start",
            "--guide-horizontal-inset",
          )
        }
        if (!this.insetProbeReady.hEnd) {
          this.insets.hEnd = readInset(
            "--guide-horizontal-inset-end",
            "--guide-horizontal-inset",
          )
        }
        if (!this.insetProbeReady.vStart) {
          this.insets.vStart = readInset(
            "--guide-vertical-inset-start",
            "--guide-vertical-inset",
          )
        }
        if (!this.insetProbeReady.vEnd) {
          this.insets.vEnd = readInset(
            "--guide-vertical-inset-end",
            "--guide-vertical-inset",
          )
        }
      }

      this.cachedTracks = {
        colTrackSizes,
        rowTrackSizes,
        colGap,
        rowGap,
        paddingLeft,
        paddingRight,
        paddingTop,
        paddingBottom,
        boxWidth: this.gridBoxWidth,
        boxHeight: this.gridBoxHeight,
        frameWidth,
        dir,
        declaredCols,
      }
      this.tracksDirty = false
    }

    // 2. Read at most once per affected solid cell (0 reads on unaffected cells).
    if (hadDirtyCells) {
      const gridRect = this.gridEl.getBoundingClientRect()
      for (const cell of this.dirtyCells) {
        const mode = parseSolidMode(cell.getAttribute("data-solid"))
        if (mode === null || !cell.isConnected) {
          this.cachedSolidRects.delete(cell)
          continue
        }
        const rect = cell.getBoundingClientRect()
        if (rect.width <= 0.5 || rect.height <= 0.5) {
          this.cachedSolidRects.delete(cell)
        } else {
          this.cachedSolidRects.set(cell, {
            left: rect.left - gridRect.left,
            top: rect.top - gridRect.top,
            right: rect.right - gridRect.left,
            bottom: rect.bottom - gridRect.top,
            mode,
          })
        }
      }
      this.dirtyCells.clear()
    }

    // 3. Recompute intersection geometry from cached inputs.
    const tracks = this.cachedTracks
    const nextSnapshot = computeGridIntersections({
      colTrackSizes: tracks.colTrackSizes,
      rowTrackSizes: tracks.rowTrackSizes,
      colGap: tracks.colGap,
      rowGap: tracks.rowGap,
      paddingLeft: tracks.paddingLeft,
      paddingRight: tracks.paddingRight,
      paddingTop: tracks.paddingTop,
      paddingBottom: tracks.paddingBottom,
      boxWidth: tracks.boxWidth,
      boxHeight: tracks.boxHeight,
      frameWidth: tracks.frameWidth,
      dir: this.probeDir ?? tracks.dir,
      declaredCols: tracks.declaredCols,
      frame: parseFrameAttribute(this.gridEl.getAttribute("data-frame")),
      guides: parseGuidesAttribute(this.gridEl.getAttribute("data-guides")),
      segmentedGuides: parseGuidesAttribute(
        this.gridEl.getAttribute("data-segmented-guides"),
      ),
      visibility: this.visibility,
      insets: this.insets,
      solidRects: Array.from(this.cachedSolidRects.values()),
    })

    this.configDirty = false

    const nextReserved = resolveReservedIntersections(
      this.gridEl,
      nextSnapshot.colCount,
      nextSnapshot.rowCount,
      this.scopeWidth || tracks.boxWidth,
      this.viewportWidth,
    )
    const nextReservedSig = serializeReservedKeys(nextReserved)
    this.priorityDirty = false

    const snapshotChanged =
      this.cachedSnapshot === null ||
      this.cachedSnapshot.signature !== nextSnapshot.signature
    const reservedChanged = nextReservedSig !== this.cachedReservedSignature

    if (snapshotChanged) {
      this.cachedSnapshot = nextSnapshot
    }
    if (reservedChanged) {
      this.cachedReservedKeys = nextReserved
      this.cachedReservedSignature = nextReservedSig
    }

    if (snapshotChanged || reservedChanged) {
      this.publishCurrentToActive(false)
    }
  }

  private publishCurrentToActive(force: boolean): void {
    const active = this.activeHandle
    if (!active) return
    const combinedSig = `${this.cachedSnapshot?.signature ?? "null"}##${this.cachedReservedSignature}`
    if (!force && combinedSig === this.lastPublishedSignature) {
      return
    }
    this.lastPublishedSignature = combinedSig
    active.onState({
      active: true,
      snapshot: this.cachedSnapshot,
      reservedKeys: this.cachedReservedKeys,
    })
  }

  private dispose(): void {
    this.disposed = true
    if (this.rafId !== null) {
      if (typeof cancelAnimationFrame !== "undefined") {
        cancelAnimationFrame(this.rafId)
      }
      this.rafId = null
    }
    if (this.ro) {
      this.ro.disconnect()
      this.ro = null
    }
    if (this.mo) {
      this.mo.disconnect()
      this.mo = null
    }
    for (const [cell, record] of this.solidAnchorProbes) {
      if (record.ownsCustomAnchor) {
        cell.removeAttribute("data-gi-anchor")
        cell.style.removeProperty("--_gi-anchor")
      }
    }
    this.solidAnchorProbes.clear()
    this.probeToCell.clear()
    this.observedCells.clear()
    this.cachedSolidRects.clear()
    this.dirtyCells.clear()
    if (this.probeHost) {
      this.probeHost.remove()
      this.probeHost = null
    }
    this.visProbe = null
    this.insetProbes = null
    this.activeHandle = null
  }
}

const coordinators = new WeakMap<HTMLElement, GridDetectorCoordinator>()

export function registerGridDetector(
  gridEl: HTMLElement,
  handle: GridDetectorHandle,
): () => void {
  let coordinator = coordinators.get(gridEl)
  if (!coordinator) {
    coordinator = new GridDetectorCoordinator(gridEl)
    coordinators.set(gridEl, coordinator)
  }
  coordinator.register(handle)

  let unregistered = false
  return () => {
    if (unregistered) return
    unregistered = true
    const current = coordinators.get(gridEl)
    if (!current) return
    const empty = current.unregister(handle)
    if (empty) {
      coordinators.delete(gridEl)
    }
  }
}
