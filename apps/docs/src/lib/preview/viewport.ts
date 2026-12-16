import type { Breakpoint } from "@/lib/responsive-config"
import type { EdgeDirection } from "@/lib/runtime-primitives"

import { BREAKPOINTS, BREAKPOINT_MIN_WIDTH_PX } from "../../shared/breakpoints"

export type PreviewHeightTier = "sm" | "md" | "lg"

export const PREVIEW_HEIGHT_TIERS: Readonly<Record<PreviewHeightTier, number>> =
  {
    sm: 360,
    md: 480,
    lg: 600,
  }

export const PREVIEW_MIN_WIDTH = 320
export const PREVIEW_MAX_WIDTH = 1440
export const STUDIO_MAX_WIDTH = 1600

const presetIds = [
  "base",
  "sm",
  "md",
  "lg",
] as const satisfies readonly Breakpoint[]

const presetWidths = { ...BREAKPOINT_MIN_WIDTH_PX, base: 375 }

const PREVIEW_SNAP_DETENTS = [
  ...presetIds.map((id) => presetWidths[id]),
  presetWidths.xl,
] as const

const PREVIEW_SNAP_THRESHOLD_PX = 12
const PREVIEW_STEP_PX = 16
const PREVIEW_SHIFT_STEP_PX = 64

export type PreviewBreakpointPresetId = "auto" | (typeof presetIds)[number]

export interface PreviewBreakpointPreset {
  readonly id: PreviewBreakpointPresetId
  readonly label: string
  readonly width: number | null
}

export const PREVIEW_BREAKPOINT_PRESETS: readonly PreviewBreakpointPreset[] = [
  { id: "auto", label: "Auto", width: null },
  ...presetIds.map((id) => ({ id, label: id, width: presetWidths[id] })),
]

export interface PreviewScaleInput {
  readonly requestedWidth: number | null
  readonly availableWidth: number
  readonly requestedHeight: number
}

export interface PreviewScaleMetrics {
  readonly requestedWidth: number
  readonly availableWidth: number
  readonly scale: number
  readonly scaledWidth: number
  readonly scaledHeight: number
  readonly zoomPercent: number
  readonly isScaled: boolean
}

function clampPreviewWidth(
  width: number,
  maxWidth = PREVIEW_MAX_WIDTH,
): number {
  if (!Number.isFinite(width)) {
    return PREVIEW_MIN_WIDTH
  }
  const rounded = Math.round(width)
  return Math.min(maxWidth, Math.max(PREVIEW_MIN_WIDTH, rounded))
}

export function snapPreviewWidth(
  width: number,
  options: {
    readonly maxWidth?: number
    readonly detents?: readonly number[] | undefined
    readonly threshold?: number | undefined
    readonly snap?: boolean | undefined
  } = {},
): number {
  const clamped = clampPreviewWidth(width, options.maxWidth)
  if (options.snap === false) {
    return clamped
  }

  const detents = options.detents ?? PREVIEW_SNAP_DETENTS
  const threshold = options.threshold ?? PREVIEW_SNAP_THRESHOLD_PX

  let nearestDetent: number | null = null
  let nearestDistance = Number.POSITIVE_INFINITY

  for (const detent of detents) {
    const distance = Math.abs(clamped - detent)
    if (distance <= threshold && distance < nearestDistance) {
      nearestDistance = distance
      nearestDetent = detent
    }
  }

  return nearestDetent !== null
    ? clampPreviewWidth(nearestDetent, options.maxWidth)
    : clamped
}

export function stepPreviewWidth(
  currentWidth: number,
  direction: -1 | 1,
  shiftKey: boolean,
  maxWidth = PREVIEW_MAX_WIDTH,
): number {
  const delta = (shiftKey ? PREVIEW_SHIFT_STEP_PX : PREVIEW_STEP_PX) * direction
  return clampPreviewWidth(currentWidth + delta, maxWidth)
}

export function resolveBreakpointFromWidth(width: number): Breakpoint {
  if (!Number.isFinite(width)) return "base"
  let active: Breakpoint = "base"
  for (const tier of BREAKPOINTS) {
    if (width < BREAKPOINT_MIN_WIDTH_PX[tier]) break
    active = tier
  }
  return active
}

export function measureUsableStageWidth(
  element: Pick<HTMLElement, "clientWidth">,
  entry?: Pick<ResizeObserverEntry, "contentBoxSize" | "contentRect">,
): number {
  if (entry) {
    const boxSize = entry.contentBoxSize
    const firstBox = Array.isArray(boxSize) ? boxSize[0] : boxSize
    if (
      firstBox &&
      typeof firstBox.inlineSize === "number" &&
      Number.isFinite(firstBox.inlineSize)
    ) {
      return Math.max(0, Math.floor(firstBox.inlineSize))
    }
    if (
      entry.contentRect &&
      typeof entry.contentRect.width === "number" &&
      Number.isFinite(entry.contentRect.width)
    ) {
      return Math.max(0, Math.floor(entry.contentRect.width))
    }
  }

  let horizontalPadding = 0
  if (typeof getComputedStyle === "function") {
    try {
      const computed = getComputedStyle(element as Element)
      const paddingLeft = Number.parseFloat(computed.paddingLeft) || 0
      const paddingRight = Number.parseFloat(computed.paddingRight) || 0
      horizontalPadding = paddingLeft + paddingRight
    } catch {
      horizontalPadding = 0
    }
  }

  const rawWidth = Number.isFinite(element.clientWidth)
    ? element.clientWidth
    : 0
  return Math.max(0, Math.floor(rawWidth - horizontalPadding))
}

export function computePreviewScale({
  requestedWidth,
  availableWidth,
  requestedHeight,
}: PreviewScaleInput): PreviewScaleMetrics {
  const safeHeight =
    Number.isFinite(requestedHeight) && requestedHeight > 0
      ? Math.round(requestedHeight)
      : PREVIEW_HEIGHT_TIERS.md
  const safeAvailable =
    Number.isFinite(availableWidth) && availableWidth > 0 ? availableWidth : 0

  if (
    requestedWidth === null ||
    safeAvailable <= 0 ||
    requestedWidth <= safeAvailable
  ) {
    return {
      requestedWidth: requestedWidth ?? safeAvailable,
      availableWidth: safeAvailable,
      scale: 1,
      scaledWidth: requestedWidth ?? safeAvailable,
      scaledHeight: safeHeight,
      zoomPercent: 100,
      isScaled: false,
    }
  }

  const scale = safeAvailable / requestedWidth
  return {
    requestedWidth,
    availableWidth: safeAvailable,
    scale,
    scaledWidth: safeAvailable,
    scaledHeight: Math.round(safeHeight * scale),
    zoomPercent: Math.round(scale * 100),
    isScaled: true,
  }
}

function formatSurfaceLabel(surface: string): string {
  if (surface === "native") return "Native Surface"
  return surface
    .split("-")
    .filter(Boolean)
    .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1))
    .join(" ")
}

export function formatPreviewTelemetry(state: {
  readonly breakpoint: Breakpoint
  readonly surface?: string | undefined
  readonly edge?: EdgeDirection | undefined
}): string {
  if (!state.surface) {
    return state.breakpoint
  }
  const surfaceLabel = formatSurfaceLabel(state.surface)
  if (state.edge) {
    return `${state.breakpoint} · ${surfaceLabel} (${state.edge})`
  }
  return `${state.breakpoint} · ${surfaceLabel}`
}
