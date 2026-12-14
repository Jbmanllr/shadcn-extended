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
  /** Optional per-cell horizontal cut override (`true` suspends, `false` restores, `undefined` inherits grid). */
  readonly cutHorizontalSuspended?: boolean | undefined
  /** Optional per-cell vertical cut override (`true` suspends, `false` restores, `undefined` inherits grid). */
  readonly cutVerticalSuspended?: boolean | undefined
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

const EPS = 0.25

export const ZERO_INSET: GridInsetSpec = { px: 0, ratio: 0 }

export const DEFAULT_VISIBILITY: GridVisibilityFlags = {
  frameBlockStartHidden: false,
  frameBlockEndHidden: false,
  frameInlineStartHidden: false,
  frameInlineEndHidden: false,
  guideHorizontalHidden: false,
  guideVerticalHidden: false,
  cutHorizontalSuspended: false,
  cutVerticalSuspended: false,
}

export function encodeArms(arms: GridIntersectionArms): string {
  return (
    (arms.top ? "t" : "") +
    (arms.right ? "r" : "") +
    (arms.bottom ? "b" : "") +
    (arms.left ? "l" : "")
  )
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

export function parseSolidMode(value: string | null): GridSolidMode | null {
  if (value === null || value === "false" || value === "none") {
    return null
  }
  if (value === "horizontal" || value === "vertical") {
    return value
  }
  return "both"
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
    cutHorizontalSuspended: (safe & 64) !== 0,
    cutVerticalSuspended: (safe & 128) !== 0,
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
    a.guideVerticalHidden === b.guideVerticalHidden &&
    a.cutHorizontalSuspended === b.cutHorizontalSuspended &&
    a.cutVerticalSuspended === b.cutVerticalSuspended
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

    const vSuspended =
      rect.cutVerticalSuspended ?? input.visibility.cutVerticalSuspended
    if (
      !vSuspended &&
      (rect.mode === "both" || rect.mode === "vertical") &&
      cEnd - cStart > 1
    ) {
      for (let line = cStart + 2; line <= cEnd; line += 1) {
        const base = line * vStride
        vCut[base + rStart] += 1
        vCut[base + rEnd] -= 1
      }
    }

    const hSuspended =
      rect.cutHorizontalSuspended ?? input.visibility.cutHorizontalSuspended
    if (
      !hSuspended &&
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
        `${key}@${physX},${y}:${encodeArms(arms)}:${encodeArms(exposed)}`,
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

function decodeEncodedMarkCoord(
  kind: string,
  col: string,
  maxLine: number,
): number | null {
  if (kind === "1") return maxLine >= 1 ? 1 : null
  if (kind === "2") return maxLine >= 1 ? maxLine : null
  return kind === "3" ? parseSingleMarkCoord(col, maxLine) : null
}

function hasResponsiveMarkAxis(
  el: Element,
  axis: "x" | "y",
  mode: "container" | "viewport",
): boolean {
  const kPre = axis === "x" ? "--_mxk" : "--_myk"
  const suffix = mode === "viewport" ? "vp" : "cq"
  const cls = typeof el.className === "string" ? el.className : ""
  if (cls.includes(`[${kPre}-${suffix}:`)) {
    return true
  }
  const st = (el as Partial<HTMLElement>).style
  const cssText = typeof st?.cssText === "string" ? st.cssText : ""
  const tag = mode === "viewport" ? "v" : "c"
  return cssText.includes(`${kPre}-${tag}-`)
}

function resolveMarkAxis(
  el: Element,
  axis: "x" | "y",
  maxLine: number,
  mode: "container" | "viewport",
): number | null {
  const st = (el as Partial<HTMLElement>).style
  const cPre = axis === "x" ? "--_mxc" : "--_myc"
  const kPre = axis === "x" ? "--_mxk" : "--_myk"
  const resolvedKindVar = axis === "x" ? "--_mx-kind" : "--_my-kind"
  const resolvedColVar = axis === "x" ? "--_mx-col" : "--_my-col"
  const modeSuffix = mode === "viewport" ? "vp" : "cq"

  if (st && typeof st.getPropertyValue === "function") {
    const directKind =
      st.getPropertyValue(resolvedKindVar).trim() ||
      st.getPropertyValue(`${kPre}-${modeSuffix}`).trim()
    if (directKind) {
      const directCol =
        st.getPropertyValue(resolvedColVar).trim() ||
        st.getPropertyValue(`${cPre}-${modeSuffix}`).trim()
      return decodeEncodedMarkCoord(directKind, directCol, maxLine)
    }

    if (!hasResponsiveMarkAxis(el, axis, mode)) {
      const baseKind = st.getPropertyValue(`${kPre}-base`).trim()
      const baseCol = st.getPropertyValue(`${cPre}-base`).trim()
      return decodeEncodedMarkCoord(baseKind, baseCol, maxLine)
    }
  }

  if (
    typeof window !== "undefined" &&
    typeof window.getComputedStyle === "function" &&
    el instanceof Element
  ) {
    const cs = window.getComputedStyle(el)
    const kind =
      cs.getPropertyValue(resolvedKindVar).trim() ||
      cs.getPropertyValue(`${kPre}-${modeSuffix}`).trim() ||
      cs.getPropertyValue(`${kPre}-base`).trim()
    const col =
      cs.getPropertyValue(resolvedColVar).trim() ||
      cs.getPropertyValue(`${cPre}-${modeSuffix}`).trim() ||
      cs.getPropertyValue(`${cPre}-base`).trim()
    return decodeEncodedMarkCoord(kind, col, maxLine)
  }

  if (st && typeof st.getPropertyValue === "function") {
    const baseKind = st.getPropertyValue(`${kPre}-base`).trim()
    const baseCol = st.getPropertyValue(`${cPre}-base`).trim()
    return decodeEncodedMarkCoord(baseKind, baseCol, maxLine)
  }

  return null
}

/**
 * Priority resolver (`GridMark` > `cornerMarks` > automatic).
 * Reads static inline style vars directly (0 geometry/style reads on static
 * priority changes per ADR-0036) and resolves responsive `GridMark` coordinates
 * from the active CSS custom properties without hardcoded breakpoint widths.
 */
export function resolveReservedIntersections(
  gridEl: HTMLElement,
  colCount: number,
  rowCount: number,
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
    const x = resolveMarkAxis(child, "x", maxColLine, mode)
    const y = resolveMarkAxis(child, "y", maxRowLine, mode)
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

export function serializeReservedKeys(keys: ReadonlySet<string>): string {
  if (keys.size === 0) return ""
  return Array.from(keys).sort().join(",")
}
