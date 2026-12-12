import {
  normalizeStyleName,
  STYLE_NAMES,
  type StyleName,
} from "./style-preference"

export const PREVIEW_SYNC_MESSAGE_TYPE = "systheme:preview-sync" as const
export const PREVIEW_READY_MESSAGE_TYPE = "systheme:preview-ready" as const
export const PREVIEW_STATE_MESSAGE_TYPE = "systheme:preview-state" as const

export const PREVIEW_THEMES = ["light", "dark"] as const
export type PreviewTheme = (typeof PREVIEW_THEMES)[number]

export const PREVIEW_DIRECTIONS = ["ltr", "rtl"] as const
export type PreviewDirection = (typeof PREVIEW_DIRECTIONS)[number]

export const PREVIEW_INPUT_OVERRIDES = ["auto", "fine", "coarse"] as const
export type PreviewInputOverride = (typeof PREVIEW_INPUT_OVERRIDES)[number]

export type InputCapability = "fine" | "coarse"

export const BREAKPOINTS = ["base", "sm", "md", "lg", "xl", "2xl"] as const
export type Breakpoint = (typeof BREAKPOINTS)[number]

export const EDGE_DIRECTIONS = ["top", "bottom", "left", "right"] as const
export type EdgeDirection = (typeof EDGE_DIRECTIONS)[number]

export type PreviewHeightTier = "sm" | "md" | "lg"
export type PreviewAlign = "center" | "start" | "flush"

export const PREVIEW_HEIGHT_TIERS: Readonly<Record<PreviewHeightTier, number>> =
  {
    sm: 360,
    md: 480,
    lg: 600,
  }

export const PREVIEW_MIN_WIDTH = 320
export const PREVIEW_MAX_WIDTH = 1440
export const STUDIO_MAX_WIDTH = 1600
export const PREVIEW_SNAP_DETENTS = [375, 640, 768, 1024, 1280] as const
export const PREVIEW_SNAP_THRESHOLD_PX = 12
export const PREVIEW_STEP_PX = 16
export const PREVIEW_SHIFT_STEP_PX = 64

export type PreviewBreakpointPresetId = "auto" | "base" | "sm" | "md" | "lg"

export interface PreviewBreakpointPreset {
  readonly id: PreviewBreakpointPresetId
  readonly label: string
  readonly width: number | null
}

export const PREVIEW_BREAKPOINT_PRESETS: readonly PreviewBreakpointPreset[] = [
  { id: "auto", label: "Auto", width: null },
  { id: "base", label: "base", width: 375 },
  { id: "sm", label: "sm", width: 640 },
  { id: "md", label: "md", width: 768 },
  { id: "lg", label: "lg", width: 1024 },
]

export interface PreviewSyncMessage {
  readonly type: typeof PREVIEW_SYNC_MESSAGE_TYPE
  readonly style?: StyleName | undefined
  readonly theme?: PreviewTheme | undefined
  readonly dir?: PreviewDirection | undefined
  readonly inputCapability?: PreviewInputOverride | undefined
  readonly resetNonce?: number | undefined
  readonly ping?: boolean | undefined
}

export interface PreviewReadyMessage {
  readonly type: typeof PREVIEW_READY_MESSAGE_TYPE
}

export interface PreviewStateMessage {
  readonly type: typeof PREVIEW_STATE_MESSAGE_TYPE
  readonly width: number
  readonly breakpoint: Breakpoint
  readonly inputCapability: InputCapability
  readonly surface?: string | undefined
  readonly edge?: EdgeDirection | undefined
  readonly openingMode?: "staged" | "immediate"
  readonly deferred?: "composition" | "gesture" | "popup" | "embed"
  readonly sessionNonce?: number
}

export function isDeferredReason(
  reason: unknown,
): reason is NonNullable<PreviewStateMessage["deferred"]> {
  return (
    reason === "composition" ||
    reason === "gesture" ||
    reason === "popup" ||
    reason === "embed"
  )
}

export type PreviewHostMessage = PreviewReadyMessage | PreviewStateMessage

export interface PreviewQueryParams {
  readonly style?: StyleName | undefined
  readonly theme?: PreviewTheme | undefined
  readonly dir?: PreviewDirection | undefined
  readonly input?: PreviewInputOverride | undefined
}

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

export interface PreviewOverrideState {
  readonly style: StyleName | null
  readonly theme: PreviewTheme | null
  readonly dir: PreviewDirection
  readonly inputCapability: PreviewInputOverride
  readonly resetNonce: number
}

export const DEFAULT_PREVIEW_OVERRIDES: PreviewOverrideState = {
  style: null,
  theme: null,
  dir: "ltr",
  inputCapability: "auto",
  resetNonce: 0,
}

export function resetPreviewOverrides(
  prev: PreviewOverrideState,
): PreviewOverrideState {
  return {
    style: null,
    theme: null,
    dir: "ltr",
    inputCapability: "auto",
    resetNonce: prev.resetNonce + 1,
  }
}

export function resolveEffectivePreviewState(
  overrides: PreviewOverrideState,
  globalPrefs: {
    readonly style: StyleName
    readonly theme: PreviewTheme
  },
): {
  readonly style: StyleName
  readonly theme: PreviewTheme
  readonly dir: PreviewDirection
  readonly inputCapability: PreviewInputOverride
  readonly resetNonce: number
} {
  return {
    style: overrides.style ?? globalPrefs.style,
    theme: overrides.theme ?? globalPrefs.theme,
    dir: overrides.dir,
    inputCapability: overrides.inputCapability,
    resetNonce: overrides.resetNonce,
  }
}

export function buildPreviewSyncMessage(
  overrides: PreviewOverrideState,
  globalPrefs: {
    readonly style: StyleName
    readonly theme: PreviewTheme
  },
): PreviewSyncMessage {
  const effective = resolveEffectivePreviewState(overrides, globalPrefs)
  return {
    type: PREVIEW_SYNC_MESSAGE_TYPE,
    style: effective.style,
    theme: effective.theme,
    dir: effective.dir,
    inputCapability: effective.inputCapability,
    resetNonce: effective.resetNonce,
  }
}

export interface PreviewHostMessageCallbacks {
  readonly expectedSession?: number | undefined
  readonly expectedWidth?: number | undefined
  readonly iframeWindow: unknown
  readonly expectedOrigin: string
  readonly getLatestSyncMessage: () => PreviewSyncMessage
  readonly onReady: () => void
  readonly onState: (message: PreviewStateMessage) => void
  readonly postSync: (message: PreviewSyncMessage) => void
}

export function handlePreviewHostMessageEvent(
  event: {
    readonly origin: string
    readonly source: unknown
    readonly data: unknown
  },
  callbacks: PreviewHostMessageCallbacks,
): PreviewHostMessage | null {
  if (!callbacks.iframeWindow || event.source !== callbacks.iframeWindow) {
    return null
  }
  const msg = readPreviewHostEvent(event, callbacks.expectedOrigin)
  if (!msg) {
    return null
  }
  if (msg.type === PREVIEW_READY_MESSAGE_TYPE) {
    callbacks.onReady()
    callbacks.postSync(callbacks.getLatestSyncMessage())
    return msg
  }
  if (msg.type === PREVIEW_STATE_MESSAGE_TYPE) {
    if (
      (callbacks.expectedSession !== undefined &&
        msg.sessionNonce !== callbacks.expectedSession) ||
      (callbacks.expectedWidth !== undefined &&
        msg.width !== callbacks.expectedWidth)
    )
      return null
    callbacks.onReady()
    callbacks.onState(msg)
    return msg
  }
  return null
}

export function hasActivePopoverOverrides(
  overrides: PreviewOverrideState,
  inputCapabilityControl: "primary" | "override",
): boolean {
  return (
    overrides.style !== null ||
    overrides.theme !== null ||
    overrides.dir !== "ltr" ||
    (inputCapabilityControl === "override" &&
      overrides.inputCapability !== "auto")
  )
}

const STYLE_SET = new Set<string>(STYLE_NAMES)
const THEME_SET = new Set<string>(PREVIEW_THEMES)
const DIR_SET = new Set<string>(PREVIEW_DIRECTIONS)
const INPUT_OVERRIDE_SET = new Set<string>(PREVIEW_INPUT_OVERRIDES)
const BREAKPOINT_SET = new Set<string>(BREAKPOINTS)
const EDGE_SET = new Set<string>(EDGE_DIRECTIONS)

const SURFACE_LABELS: Readonly<Record<string, string>> = {
  drawer: "Drawer",
  sheet: "Sheet",
  native: "Native Surface",
  dialog: "Dialog",
  "alert-dialog": "Alert Dialog",
  popover: "Popover",
  "hover-card": "Hover Card",
  tooltip: "Tooltip",
  dropdown: "Dropdown",
  "context-menu": "Context Menu",
  menubar: "Menubar",
  "navigation-menu": "Navigation Menu",
  select: "Select",
  combobox: "Combobox",
  panel: "Panel",
  bar: "Bar",
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export function normalizePreviewTheme(
  raw: string | null | undefined,
): PreviewTheme | undefined {
  if (typeof raw !== "string") {
    return undefined
  }
  const normalized = raw.trim().toLowerCase()
  return THEME_SET.has(normalized) ? (normalized as PreviewTheme) : undefined
}

export function normalizePreviewDirection(
  raw: string | null | undefined,
): PreviewDirection | undefined {
  if (typeof raw !== "string") {
    return undefined
  }
  const normalized = raw.trim().toLowerCase()
  return DIR_SET.has(normalized) ? (normalized as PreviewDirection) : undefined
}

export function normalizePreviewInputOverride(
  raw: string | null | undefined,
): PreviewInputOverride | undefined {
  if (typeof raw !== "string") {
    return undefined
  }
  const normalized = raw.trim().toLowerCase()
  return INPUT_OVERRIDE_SET.has(normalized)
    ? (normalized as PreviewInputOverride)
    : undefined
}

export function isAllowedPreviewOrigin(
  origin: string,
  expectedOrigin: string | undefined = typeof window !== "undefined"
    ? window.location.origin
    : undefined,
): boolean {
  if (
    typeof origin !== "string" ||
    origin.length === 0 ||
    origin === "null" ||
    typeof expectedOrigin !== "string" ||
    expectedOrigin.length === 0 ||
    expectedOrigin === "null"
  ) {
    return false
  }
  return origin === expectedOrigin
}

export function parsePreviewSyncMessage(
  data: unknown,
): PreviewSyncMessage | null {
  if (!isRecord(data) || data.type !== PREVIEW_SYNC_MESSAGE_TYPE) {
    return null
  }

  let style: StyleName | undefined
  if (data.style !== undefined) {
    if (typeof data.style !== "string" || !STYLE_SET.has(data.style)) {
      return null
    }
    style = data.style as StyleName
  }

  let theme: PreviewTheme | undefined
  if (data.theme !== undefined) {
    if (typeof data.theme !== "string" || !THEME_SET.has(data.theme)) {
      return null
    }
    theme = data.theme as PreviewTheme
  }

  let dir: PreviewDirection | undefined
  if (data.dir !== undefined) {
    if (typeof data.dir !== "string" || !DIR_SET.has(data.dir)) {
      return null
    }
    dir = data.dir as PreviewDirection
  }

  let inputCapability: PreviewInputOverride | undefined
  if (data.inputCapability !== undefined) {
    if (
      typeof data.inputCapability !== "string" ||
      !INPUT_OVERRIDE_SET.has(data.inputCapability)
    ) {
      return null
    }
    inputCapability = data.inputCapability as PreviewInputOverride
  }

  let resetNonce: number | undefined
  if (data.resetNonce !== undefined) {
    if (
      typeof data.resetNonce !== "number" ||
      !Number.isInteger(data.resetNonce) ||
      data.resetNonce < 0
    ) {
      return null
    }
    resetNonce = data.resetNonce
  }

  let ping: boolean | undefined
  if (data.ping !== undefined) {
    if (typeof data.ping !== "boolean") {
      return null
    }
    ping = data.ping
  }

  return {
    type: PREVIEW_SYNC_MESSAGE_TYPE,
    ...(style !== undefined ? { style } : {}),
    ...(theme !== undefined ? { theme } : {}),
    ...(dir !== undefined ? { dir } : {}),
    ...(inputCapability !== undefined ? { inputCapability } : {}),
    ...(resetNonce !== undefined ? { resetNonce } : {}),
    ...(ping !== undefined ? { ping } : {}),
  }
}

export function parsePreviewHostMessage(
  data: unknown,
): PreviewHostMessage | null {
  if (!isRecord(data) || typeof data.type !== "string") {
    return null
  }

  if (data.type === PREVIEW_READY_MESSAGE_TYPE) {
    return { type: PREVIEW_READY_MESSAGE_TYPE }
  }

  if (data.type !== PREVIEW_STATE_MESSAGE_TYPE) {
    return null
  }

  if (
    typeof data.width !== "number" ||
    !Number.isFinite(data.width) ||
    data.width < 0
  ) {
    return null
  }

  if (
    typeof data.breakpoint !== "string" ||
    !BREAKPOINT_SET.has(data.breakpoint)
  ) {
    return null
  }

  if (data.inputCapability !== "fine" && data.inputCapability !== "coarse") {
    return null
  }

  let surface: string | undefined
  if (data.surface !== undefined) {
    if (typeof data.surface !== "string" || data.surface.trim().length === 0) {
      return null
    }
    surface = data.surface
  }

  let edge: EdgeDirection | undefined
  if (data.edge !== undefined) {
    if (typeof data.edge !== "string" || !EDGE_SET.has(data.edge)) {
      return null
    }
    edge = data.edge as EdgeDirection
  }

  const { deferred, sessionNonce, openingMode } = data
  if (
    openingMode !== undefined &&
    openingMode !== "staged" &&
    openingMode !== "immediate"
  )
    return null
  if (deferred !== undefined && !isDeferredReason(deferred)) return null
  if (
    sessionNonce !== undefined &&
    (typeof sessionNonce !== "number" ||
      !Number.isSafeInteger(sessionNonce) ||
      sessionNonce < 0)
  )
    return null
  return {
    type: PREVIEW_STATE_MESSAGE_TYPE,
    ...(openingMode ? { openingMode } : {}),
    ...(deferred !== undefined ? { deferred } : {}),
    ...(sessionNonce !== undefined ? { sessionNonce } : {}),
    width: Math.round(data.width),
    breakpoint: data.breakpoint as Breakpoint,
    inputCapability: data.inputCapability,
    ...(surface !== undefined ? { surface } : {}),
    ...(edge !== undefined ? { edge } : {}),
  }
}

export function readPreviewSyncEvent(
  event: {
    readonly origin: string
    readonly source?: unknown
    readonly data: unknown
  },
  expectedOrigin?: string,
  expectedSource?: unknown,
): PreviewSyncMessage | null {
  if (expectedSource !== undefined && event.source !== expectedSource) {
    return null
  }
  if (!isAllowedPreviewOrigin(event.origin, expectedOrigin)) {
    return null
  }
  return parsePreviewSyncMessage(event.data)
}

export function readPreviewHostEvent(
  event: { readonly origin: string; readonly data: unknown },
  expectedOrigin?: string,
): PreviewHostMessage | null {
  if (!isAllowedPreviewOrigin(event.origin, expectedOrigin)) {
    return null
  }
  return parsePreviewHostMessage(event.data)
}

export function buildPreviewUrl(
  demoName: string,
  params: PreviewQueryParams = {},
): string {
  const searchParams = new URLSearchParams()
  if (params.style !== undefined) {
    searchParams.set("style", params.style)
  }
  if (params.theme !== undefined) {
    searchParams.set("theme", params.theme)
  }
  if (params.dir !== undefined) {
    searchParams.set("dir", params.dir)
  }
  if (params.input !== undefined) {
    searchParams.set("input", params.input)
  }

  const query = searchParams.toString()
  const encodedDemo = encodeURIComponent(demoName)
  return `/preview/${encodedDemo}${query.length > 0 ? `?${query}` : ""}`
}

export function parsePreviewQueryParams(search: string): PreviewQueryParams {
  const params = new URLSearchParams(search)
  const style = normalizeStyleName(params.get("style")) ?? undefined
  const theme = normalizePreviewTheme(params.get("theme"))
  const dir = normalizePreviewDirection(params.get("dir"))
  const input = normalizePreviewInputOverride(params.get("input"))

  return {
    ...(style !== undefined ? { style } : {}),
    ...(theme !== undefined ? { theme } : {}),
    ...(dir !== undefined ? { dir } : {}),
    ...(input !== undefined ? { input } : {}),
  }
}

export function clampPreviewWidth(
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
  if (!Number.isFinite(width) || width < 640) {
    return "base"
  }
  if (width < 768) {
    return "sm"
  }
  if (width < 1024) {
    return "md"
  }
  if (width < 1280) {
    return "lg"
  }
  if (width < 1536) {
    return "xl"
  }
  return "2xl"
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

  if (requestedWidth === null || safeAvailable <= 0) {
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

  if (requestedWidth <= safeAvailable) {
    return {
      requestedWidth,
      availableWidth: safeAvailable,
      scale: 1,
      scaledWidth: requestedWidth,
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

export function formatSurfaceLabel(surface: string): string {
  const mapped = SURFACE_LABELS[surface]
  if (mapped !== undefined) {
    return mapped
  }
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
