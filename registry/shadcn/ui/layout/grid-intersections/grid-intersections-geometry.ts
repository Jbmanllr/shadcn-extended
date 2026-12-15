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
  /** Other logical lines that meet at this same physical point. */
  readonly aliases?: readonly string[]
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
}

export type GridFrameAttribute = "all" | "horizontal" | "vertical" | "none"
export type GridGuidesAttribute = "both" | "horizontal" | "vertical" | "none"

/** An interval collapsed by the guide's own CSS, expressed in 1-based lines. */
export interface GridGuideCut {
  readonly vertical: boolean
  readonly line: number
  readonly start: number
  readonly end: number | null
}

export interface GridGeometryInput {
  readonly colTrackSizes: readonly number[]
  readonly rowTrackSizes: readonly number[]
  readonly columnEnds?: readonly number[]
  readonly rowEnds?: readonly number[]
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
  readonly cuts: readonly GridGuideCut[]
}

// A frame edge and the outermost track can share a line number but be
// separated by padding or unused space. CornerMarks stay on the box.
const INLINE_START = 1
const INLINE_END = 2
const BLOCK_START = 4
const BLOCK_END = 8

export interface GridIntersectionSnapshot {
  readonly detachedEdges: number
  readonly colCount: number
  readonly rowCount: number
  readonly dir: "ltr" | "rtl"
  readonly points: readonly DetectedIntersection[]
  readonly signature: string
}

const EPS = 0.25

export const ZERO_INSET: GridInsetSpec = { px: 0, ratio: 0 }

export const DEFAULT_VISIBILITY: GridVisibilityFlags = {
  frameBlockStartHidden: false,
  frameBlockEndHidden: false,
  frameInlineStartHidden: false,
  frameInlineEndHidden: false,
  guideHorizontalHidden: false,
  guideVerticalHidden: false,
}

export function encodeArms(arms: GridIntersectionArms): string {
  return (
    (arms.top ? "t" : "") +
    (arms.right ? "r" : "") +
    (arms.bottom ? "b" : "") +
    (arms.left ? "l" : "")
  )
}

function coincidentLines(positions: Float64Array, size: number): number[] {
  // The frame paints inward. A zero-sized outer track can place a guide
  // on the exact box edge. Merge only that line at the stroke center.
  const last = positions.length - 1
  for (let i = 2; i < last; i++) {
    const pos = positions[i]
    if (pos === 0) positions[i] = positions[1]
    else if (pos === size) positions[i] = positions[last]
  }
  const aliases: number[] = []
  for (let i = 2; i < positions.length; i++) {
    if (positions[i] === positions[i - 1]) aliases[i] = aliases[i - 1] ?? i - 1
  }
  return aliases
}

function trackLines(
  ends: readonly number[] | undefined,
  size: number,
  stops: Float64Array,
  padding: number,
  fallbackGap: number,
  startInset: number,
  endInset: number,
) {
  const count = stops.length
  const positions = new Float64Array(count + 2)
  positions[1] = startInset
  positions[count + 1] = Math.max(0, size - endInset)
  // Two observations give the start offset and the actual gutter, including
  // space distributed by alignment. Both axes share the same observations.
  const measured = ends?.[0] !== undefined && ends[1] !== undefined
  const gap = measured ? size - ends[0] - ends[1] : fallbackGap
  const first = measured ? ends[1] - stops[0] : padding
  const stop = (track: number) =>
    ends?.[track + 1] ?? first + stops[track] + track * (gap - fallbackGap)
  for (let line = 2; line <= count; line++) {
    positions[line] = stop(line - 2) + gap / 2
  }
  const last = stop(count - 1)
  return {
    positions,
    detachedStart: Math.abs(first) > startInset + EPS,
    detachedEnd: Math.abs(size - last) > endInset + EPS,
  }
}

function roundCoord(value: number): number {
  return Math.round(value * 100) / 100
}

export function parsePx(raw: string | null | undefined): number {
  if (!raw || raw === "normal" || raw === "none" || raw === "auto") {
    return 0
  }
  const value = Number.parseFloat(raw)
  return Number.isFinite(value) ? value : 0
}

export function parseTrackSizes(raw: string): number[] {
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

export function parseInsetFallback(raw: string): GridInsetSpec {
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

export function parseFrameAttribute(value: string | null): GridFrameAttribute {
  if (value === "all" || value === "horizontal" || value === "vertical") {
    return value
  }
  return "none"
}

export function parseGuidesAttribute(
  value: string | null,
): GridGuidesAttribute {
  if (value === "both" || value === "horizontal" || value === "vertical") {
    return value
  }
  return "none"
}

export function decodeVisibilityMask(mask: number): GridVisibilityFlags {
  const safe = mask < 0 ? 0 : mask
  return {
    frameBlockStartHidden: (safe & 1) !== 0,
    frameBlockEndHidden: (safe & 2) !== 0,
    frameInlineStartHidden: (safe & 4) !== 0,
    frameInlineEndHidden: (safe & 8) !== 0,
    guideHorizontalHidden: (safe & 16) !== 0,
    guideVerticalHidden: (safe & 32) !== 0,
  }
}

export function visibilityEquals(
  a: GridVisibilityFlags,
  b: GridVisibilityFlags,
): boolean {
  return (
    a.frameBlockStartHidden === b.frameBlockStartHidden &&
    a.frameBlockEndHidden === b.frameBlockEndHidden &&
    a.frameInlineStartHidden === b.frameInlineStartHidden &&
    a.frameInlineEndHidden === b.frameInlineEndHidden &&
    a.guideHorizontalHidden === b.guideHorizontalHidden &&
    a.guideVerticalHidden === b.guideVerticalHidden
  )
}

export function insetEquals(a: GridInsetSpec, b: GridInsetSpec): boolean {
  return Math.abs(a.px - b.px) <= 0.01 && Math.abs(a.ratio - b.ratio) <= 0.0001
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
  // An empty box with height has two frame edges joined by the vertical
  // guides. Use one interval for the arms, but create no numeric CSS line.
  const rowCount = input.rowTrackSizes.length || (input.boxHeight > 0 ? 1 : 0)
  if (colCount === 0 || rowCount === 0) {
    return {
      colCount,
      rowCount,
      dir: input.dir,
      points: [],
      detachedEdges: 0,
      signature: `${colCount}x${rowCount}:${input.dir}:`,
    }
  }

  const colTrackEnds = new Float64Array(colCount)
  let cursor = 0
  for (let c = 0; c < colCount; c += 1) {
    cursor += input.colTrackSizes[c]
    colTrackEnds[c] = cursor
    cursor += input.colGap
  }
  const contentWidth = colTrackEnds[colCount - 1]

  const rowTrackEnds = new Float64Array(rowCount)
  cursor = 0
  for (let r = 0; r < rowCount; r += 1) {
    cursor += input.rowTrackSizes[r] ?? input.boxHeight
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
  const inline = trackLines(
    input.columnEnds,
    boxW,
    colTrackEnds,
    inlineStartPad,
    input.colGap,
    isInset,
    ieInset,
  )
  const block = trackLines(
    input.rowEnds,
    boxH,
    rowTrackEnds,
    input.paddingTop,
    input.rowGap,
    bsInset,
    beInset,
  )
  const inlinePos = inline.positions
  const blockPos = block.positions
  const detachedEdges =
    (inline.detachedStart ? INLINE_START : 0) |
    (inline.detachedEnd ? INLINE_END : 0) |
    (block.detachedStart ? BLOCK_START : 0) |
    (block.detachedEnd ? BLOCK_END : 0)

  // The guide intervals are already partitioned. A collapsed interval
  // removes just the corresponding run of arms on its own line.
  const vStride = rowCount + 1
  const hStride = colCount + 1
  const vCut = new Uint8Array((colCount + 2) * vStride)
  const hCut = new Uint8Array((rowCount + 2) * hStride)
  for (const cut of input.cuts) {
    if (cut.line > (cut.vertical ? colCount : rowCount)) continue
    const stride = cut.vertical ? vStride : hStride
    const base = cut.line * stride
    const end = Math.min(cut.end ?? stride, stride)
    if (cut.start < end) {
      const mask = cut.vertical ? vCut : hCut
      mask.fill(1, base + cut.start - 1, base + end - 1)
    }
  }

  // Vertex arm bitmask array: index = rowLine * (colCount + 2) + colLine
  // Bits: 1 = blockStart (top), 2 = blockEnd (bottom), 4 = inlineStart, 8 = inlineEnd
  const rowWidth = colCount + 2
  const vertexArms = new Uint8Array((rowCount + 2) * rowWidth)

  // Merge arms before checking eligibility. A crossing split across a
  // zero-size track can otherwise become two distinct T junctions.
  const columns = coincidentLines(inlinePos, boxW)
  const rows = coincidentLines(blockPos, boxH)
  const markArm = (colLine: number, rowLine: number, bit: number): void => {
    const column = columns[colLine] ?? colLine
    const row = rows[rowLine] ?? rowLine
    vertexArms[row * rowWidth + column] |= bit
  }

  // 1. Frame edges (never clipped or inset-trimmed)
  for (let c = 1; c <= colCount; c++) {
    if (columns[c + 1]) continue
    if (frameBSActive) {
      markArm(c, 1, 8)
      markArm(c + 1, 1, 4)
    }
    if (frameBEActive) {
      markArm(c, rowCount + 1, 8)
      markArm(c + 1, rowCount + 1, 4)
    }
  }
  for (let r = 1; r <= rowCount; r++) {
    if (rows[r + 1]) continue
    if (frameISActive) {
      markArm(1, r, 2)
      markArm(1, r + 1, 1)
    }
    if (frameIEActive) {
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

  const aliases = new Map<number, string[]>()
  if (columns.length || rows.length) {
    for (let r = 1; r <= rowCount + 1; r++) {
      for (let c = 1; c <= colCount + 1; c++) {
        if (!columns[c] && !rows[r]) continue
        const index = (rows[r] ?? r) * rowWidth + (columns[c] ?? c)
        const keys = aliases.get(index) ?? []
        keys.push(`${c}:${r}`)
        aliases.set(index, keys)
      }
    }
  }

  // 4. Collect eligible intersections in deterministic row-major order.
  const lastColumn = columns[colCount + 1] ?? colCount + 1
  const lastRow = rows[rowCount + 1] ?? rowCount + 1
  const points: DetectedIntersection[] = []
  const sigParts: string[] = [
    `${colCount}x${input.rowTrackSizes.length}:${input.dir}`,
  ]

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
        bottom: rowLine === lastRow && top,
        left:
          (input.dir === "ltr" ? colLine === 1 : colLine === lastColumn) &&
          right,
        right:
          (input.dir === "ltr" ? colLine === lastColumn : colLine === 1) &&
          left,
      }

      const physX = roundCoord(
        input.dir === "ltr" ? inlinePos[colLine] : boxW - inlinePos[colLine],
      )
      const key = `${colLine}:${rowLine}`
      const otherKeys = aliases.get(rowLine * rowWidth + colLine)
      if (otherKeys) sigParts.push(otherKeys.join(","))
      points.push({
        key,
        aliases: otherKeys,
        colLine,
        rowLine,
        x: physX,
        y,
        arms,
        exposed,
      })
      sigParts.push(
        `${key}@${physX},${y}:${encodeArms(arms)}:${encodeArms(exposed)}`,
      )
    }
  }

  return {
    colCount,
    rowCount: input.rowTrackSizes.length,
    detachedEdges,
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

function decodeEncodedMarkCoord(
  kind: string,
  col: string,
  maxLine: number,
): number | null {
  if (kind === "1") return maxLine >= 1 ? 1 : null
  if (kind === "2") return Math.max(2, maxLine)
  return kind === "3" ? parseSingleMarkCoord(col, maxLine) : null
}

type SelectMarkTier = (
  mode: "container" | "viewport",
  keys: readonly string[],
) => string

function resolveMarkAxis(
  el: Element,
  axis: "x" | "y",
  maxLine: number,
  mode: "container" | "viewport",
  selectTier?: SelectMarkTier,
): number | null {
  const style = (el as HTMLElement).style
  const col = `--_m${axis}c-`
  const kind = `--_m${axis}k-`
  const suffix = mode === "viewport" ? "vp" : "cq"
  const direct = style.getPropertyValue(kind + suffix)
  if (direct) {
    return decodeEncodedMarkCoord(
      direct.trim(),
      style.getPropertyValue(col + suffix),
      maxLine,
    )
  }
  let tier = "base"
  if (selectTier) {
    const prefix = kind + (mode === "viewport" ? "v-" : "c-")
    const keys = Array.from(style)
      .filter((name) => name.startsWith(prefix))
      .map((name) => name.slice(prefix.length))
    if (keys.length) tier = selectTier(mode, keys.sort())
  }
  return decodeEncodedMarkCoord(
    style.getPropertyValue(kind + tier).trim(),
    style.getPropertyValue(col + tier),
    maxLine,
  )
}

/** Resolve priority from declarations and the Grid's cached CSS tiers. */
export function resolveReservedIntersections(
  gridEl: HTMLElement,
  colCount: number,
  rowCount: number,
  selectTier?: SelectMarkTier,
  detachedEdges = 0,
): ReadonlySet<string> {
  const reserved = new Set<string>()
  if (colCount === 0) return reserved
  const maxColLine = colCount + 1
  const maxRowLine = Math.max(2, rowCount + 1)
  const mode: "container" | "viewport" =
    gridEl.getAttribute("data-responsive") === "viewport"
      ? "viewport"
      : "container"

  // 1. Explicit GridMarks (direct children of this Grid only; CSS-hidden valid marks still reserve).
  for (let i = 0; i < gridEl.children.length; i += 1) {
    const child = gridEl.children[i]
    if (child.getAttribute("data-slot") !== "grid-mark") continue
    const x = resolveMarkAxis(child, "x", maxColLine, mode, selectTier)
    const y = resolveMarkAxis(child, "y", rowCount + 1, mode, selectTier)
    if (x === null || y === null) continue
    if (
      (x === 1 && detachedEdges & INLINE_START) ||
      (x === maxColLine && detachedEdges & INLINE_END) ||
      (y === 1 && detachedEdges & BLOCK_START) ||
      (y === maxRowLine && detachedEdges & BLOCK_END)
    )
      continue
    reserved.add(`${x}:${y}`)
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

export function serializeReservedKeys(keys: ReadonlySet<string>): string {
  if (keys.size === 0) return ""
  return Array.from(keys).sort().join(",")
}
