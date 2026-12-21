import type { Breakpoint } from "@/lib/responsive-config"
import type { EdgeDirection } from "@/lib/runtime-primitives"

import { BREAKPOINTS, BREAKPOINT_MIN_WIDTH_PX } from "../../shared/breakpoints"
import {
  DEFAULT_PREVIEW_OVERRIDES,
  resetPreviewOverrides,
  type PreviewDeferredReason,
  type PreviewOpeningMode,
  type PreviewOverrideState,
  type PreviewStateMessage,
} from "./bridge"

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
  const safeRequestedWidth =
    requestedWidth !== null &&
    Number.isFinite(requestedWidth) &&
    requestedWidth > 0
      ? requestedWidth
      : null

  if (
    safeRequestedWidth === null ||
    safeAvailable <= 0 ||
    safeRequestedWidth <= safeAvailable
  ) {
    return {
      requestedWidth: safeRequestedWidth ?? safeAvailable,
      availableWidth: safeAvailable,
      scale: 1,
      scaledWidth: safeRequestedWidth ?? safeAvailable,
      scaledHeight: safeHeight,
      zoomPercent: 100,
      isScaled: false,
    }
  }

  const scale = safeAvailable / safeRequestedWidth
  return {
    requestedWidth: safeRequestedWidth,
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

export type PreviewStageMode = "standard" | "studio"

export type PreviewResetPolicy = "remount-frame" | "clear-overrides"

export type PreviewTelemetryDisplay = "badge" | "status"

export interface PreviewResetButtonSpec {
  readonly visibility: "always" | "when-overridden"
  readonly label: string
  readonly ariaLabel: string
}

export interface PreviewStageProfile {
  readonly mode: PreviewStageMode
  readonly maxWidth: number
  readonly matchFrameWidth: boolean
  readonly resetPolicy: PreviewResetPolicy
  readonly allowExactWidthInput: boolean
  readonly telemetryDisplay: PreviewTelemetryDisplay
  readonly showOpenInNewTab: boolean
  readonly showPresetIcons: boolean
  readonly resetButton: PreviewResetButtonSpec
}

const PREVIEW_STAGE_PROFILES: Readonly<
  Record<PreviewStageMode, PreviewStageProfile>
> = {
  standard: {
    mode: "standard",
    maxWidth: PREVIEW_MAX_WIDTH,
    matchFrameWidth: false,
    resetPolicy: "remount-frame",
    allowExactWidthInput: false,
    telemetryDisplay: "badge",
    showOpenInNewTab: true,
    showPresetIcons: true,
    resetButton: {
      visibility: "always",
      label: "Reset",
      ariaLabel: "Reset preview",
    },
  },
  studio: {
    mode: "studio",
    maxWidth: STUDIO_MAX_WIDTH,
    matchFrameWidth: true,
    resetPolicy: "clear-overrides",
    allowExactWidthInput: true,
    telemetryDisplay: "status",
    showOpenInNewTab: false,
    showPresetIcons: false,
    resetButton: {
      visibility: "when-overridden",
      label: "Clear overrides",
      ariaLabel: "Clear overrides",
    },
  },
}

export function resolvePreviewStageProfile(
  mode: PreviewStageMode = "standard",
): PreviewStageProfile {
  return PREVIEW_STAGE_PROFILES[mode]
}

function formatOpeningModeMessage(mode: PreviewOpeningMode): string {
  switch (mode) {
    case "staged":
      return "Apply required now. Next opening saves immediately."
    case "immediate":
      return "Changes save immediately. Next opening requires Apply."
    default: {
      const _exhaustive: never = mode
      return _exhaustive
    }
  }
}

function formatDeferredSurfaceMessage(reason: PreviewDeferredReason): string {
  switch (reason) {
    case "composition":
      return "Finish composing text to change the Surface."
    case "popup":
      return "Close the nested popup to change the Surface."
    case "gesture":
      return "Release the pointer to change the Surface."
    case "embed":
      return "The Surface will change when the embedded content closes."
    default: {
      const _exhaustive: never = reason
      return _exhaustive
    }
  }
}

export type PreviewTelemetryReadout =
  | {
      readonly kind: "badge"
      readonly text: string
      readonly widthLabel: string
    }
  | {
      readonly kind: "status"
      readonly headline: string
      readonly openingModeNote: string | null
      readonly deferredNote: string | null
    }

export function formatPreviewTelemetryReadout({
  profile,
  telemetry,
  previewReady,
  requestedWidth = null,
}: {
  readonly profile: PreviewStageProfile
  readonly telemetry: PreviewStateMessage | null
  readonly previewReady: boolean
  readonly requestedWidth?: number | null | undefined
}): PreviewTelemetryReadout {
  const telemetryText = telemetry
    ? formatPreviewTelemetry(telemetry)
    : previewReady
      ? "ready"
      : "connecting…"

  switch (profile.telemetryDisplay) {
    case "status":
      return {
        kind: "status",
        headline: telemetry
          ? `${telemetry.width} px · ${telemetryText}`
          : "connecting…",
        openingModeNote: telemetry?.openingMode
          ? formatOpeningModeMessage(telemetry.openingMode)
          : null,
        deferredNote: telemetry?.deferred
          ? formatDeferredSurfaceMessage(telemetry.deferred)
          : null,
      }
    case "badge":
      return {
        kind: "badge",
        text: telemetryText,
        widthLabel:
          requestedWidth !== null
            ? `${requestedWidth}px`
            : telemetry
              ? `${telemetry.width}px`
              : "Auto",
      }
    default: {
      const _exhaustive: never = profile.telemetryDisplay
      return _exhaustive
    }
  }
}

export interface PreviewViewportSelection {
  readonly selectedPreset: PreviewBreakpointPresetId
  readonly customWidth: number | null
}

export const INITIAL_PREVIEW_VIEWPORT: PreviewViewportSelection = {
  selectedPreset: "auto",
  customWidth: null,
}

export interface PreviewViewportMetrics {
  readonly requestedWidth: number | null
  readonly scaleMetrics: PreviewScaleMetrics
  readonly effectiveWidthPx: number
  readonly activeBreakpoint: Breakpoint
  readonly activePreset: PreviewBreakpointPresetId | "custom"
  readonly frameBoxWidth: string
}

export function resolvePreviewViewportMetrics({
  selection,
  availableWidth,
  tierHeight,
  telemetry,
}: {
  readonly selection: PreviewViewportSelection
  readonly availableWidth: number
  readonly tierHeight: number
  readonly telemetry: Pick<PreviewStateMessage, "breakpoint"> | null
}): PreviewViewportMetrics {
  const presetEntry = PREVIEW_BREAKPOINT_PRESETS.find(
    (item) => item.id === selection.selectedPreset,
  )
  const requestedWidth =
    selection.customWidth !== null
      ? selection.customWidth
      : (presetEntry?.width ?? null)

  const scaleMetrics = computePreviewScale({
    requestedWidth,
    availableWidth,
    requestedHeight: tierHeight,
  })

  const effectiveWidthPx =
    requestedWidth ?? (availableWidth > 0 ? availableWidth : 768)
  const activeBreakpoint =
    telemetry?.breakpoint ?? resolveBreakpointFromWidth(effectiveWidthPx)
  const activePreset: PreviewBreakpointPresetId | "custom" =
    selection.customWidth !== null ? "custom" : selection.selectedPreset
  const frameBoxWidth =
    requestedWidth === null || scaleMetrics.isScaled
      ? "100%"
      : `${requestedWidth}px`

  return {
    requestedWidth,
    scaleMetrics,
    effectiveWidthPx,
    activeBreakpoint,
    activePreset,
    frameBoxWidth,
  }
}

export function selectPreviewPreset(
  presetId: PreviewBreakpointPresetId,
): PreviewViewportSelection {
  return {
    selectedPreset: presetId,
    customWidth: null,
  }
}

export function setExactPreviewWidth(
  state: PreviewViewportSelection,
  width: number,
  profile: PreviewStageProfile,
): PreviewViewportSelection {
  if (!profile.allowExactWidthInput || !Number.isFinite(width)) {
    return state
  }
  return {
    ...state,
    customWidth: clampPreviewWidth(width, profile.maxWidth),
  }
}

export interface PreviewDragSession {
  readonly pointerX: number
  readonly startWidth: number
  readonly isCentered: boolean
}

export function beginPreviewDragSession({
  pointerX,
  requestedWidth,
  availableWidth,
  profile,
}: {
  readonly pointerX: number
  readonly requestedWidth: number | null
  readonly availableWidth: number
  readonly profile: PreviewStageProfile
}): PreviewDragSession {
  const startWidth =
    requestedWidth ?? clampPreviewWidth(availableWidth || 768, profile.maxWidth)
  return {
    pointerX,
    startWidth,
    isCentered: startWidth <= (availableWidth || startWidth),
  }
}

export function applyPreviewDragDelta(
  state: PreviewViewportSelection,
  session: PreviewDragSession,
  {
    pointerX,
    altKey = false,
    profile,
  }: {
    readonly pointerX: number
    readonly altKey?: boolean | undefined
    readonly profile: PreviewStageProfile
  },
): PreviewViewportSelection {
  const deltaX = pointerX - session.pointerX
  const deltaWidth = session.isCentered ? deltaX * 2 : deltaX
  const nextWidth = snapPreviewWidth(session.startWidth + deltaWidth, {
    snap: !altKey,
    maxWidth: profile.maxWidth,
  })
  return {
    ...state,
    customWidth: nextWidth,
  }
}

export function applyPreviewResizeKey(
  state: PreviewViewportSelection,
  {
    key,
    shiftKey = false,
    effectiveWidthPx,
    profile,
  }: {
    readonly key: string
    readonly shiftKey?: boolean | undefined
    readonly effectiveWidthPx: number
    readonly profile: PreviewStageProfile
  },
): PreviewViewportSelection | null {
  let nextWidth: number | null = null
  if (key === "ArrowLeft" || key === "ArrowDown") {
    nextWidth = stepPreviewWidth(
      effectiveWidthPx,
      -1,
      shiftKey,
      profile.maxWidth,
    )
  } else if (key === "ArrowRight" || key === "ArrowUp") {
    nextWidth = stepPreviewWidth(
      effectiveWidthPx,
      1,
      shiftKey,
      profile.maxWidth,
    )
  } else if (key === "Home") {
    nextWidth = PREVIEW_MIN_WIDTH
  } else if (key === "End") {
    nextWidth = profile.maxWidth
  }

  if (nextWidth === null) {
    return null
  }

  return {
    ...state,
    customWidth: nextWidth,
  }
}

export function applyPreviewOverrideReset(
  overrides: PreviewOverrideState,
  profile: PreviewStageProfile,
): PreviewOverrideState {
  switch (profile.resetPolicy) {
    case "remount-frame":
      return resetPreviewOverrides(overrides)
    case "clear-overrides":
      return {
        ...DEFAULT_PREVIEW_OVERRIDES,
        resetNonce: overrides.resetNonce,
      }
    default: {
      const _exhaustive: never = profile.resetPolicy
      return _exhaustive
    }
  }
}
