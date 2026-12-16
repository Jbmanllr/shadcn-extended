import type { Breakpoint, InputCapability } from "@/lib/responsive-config"
import { isEdgeDirection, type EdgeDirection } from "@/lib/runtime-primitives"

import {
  getSafeLocalStorage,
  normalizeThemePreference,
  preferenceNormalizer,
  readPreference,
  THEME_STORAGE_KEY,
} from "../preferences"
import { BREAKPOINTS } from "../../shared/breakpoints"

const PREVIEW_SYNC_TYPE = "shadcn-extended:preview-sync" as const
const PREVIEW_READY_TYPE = "shadcn-extended:preview-ready" as const
const PREVIEW_STATE_TYPE = "shadcn-extended:preview-state" as const
const PREVIEW_CUSTOM_PAYLOAD_TYPE =
  "shadcn-extended:preview-custom-payload" as const

const PREVIEW_THEMES = ["light", "dark"] as const
export type PreviewTheme = (typeof PREVIEW_THEMES)[number]

const PREVIEW_DIRECTIONS = ["ltr", "rtl"] as const
export type PreviewDirection = (typeof PREVIEW_DIRECTIONS)[number]

const PREVIEW_INPUT_OVERRIDES = ["auto", "fine", "coarse"] as const
export type PreviewInputOverride = (typeof PREVIEW_INPUT_OVERRIDES)[number]

export type PreviewOpeningMode = "staged" | "immediate"
export type PreviewDeferredReason =
  "composition" | "gesture" | "popup" | "embed"

export interface PreviewOverrideState {
  readonly theme: PreviewTheme | null
  readonly dir: PreviewDirection
  readonly inputCapability: PreviewInputOverride
  readonly resetNonce: number
}

export const DEFAULT_PREVIEW_OVERRIDES: PreviewOverrideState = {
  theme: null,
  dir: "ltr",
  inputCapability: "auto",
  resetNonce: 0,
}

export interface PreviewSyncState {
  readonly theme: PreviewTheme
  readonly dir: PreviewDirection
  readonly inputCapability: PreviewInputOverride
  readonly resetNonce: number
}

export interface PreviewStateMessage {
  readonly type: typeof PREVIEW_STATE_TYPE
  readonly width: number
  readonly breakpoint: Breakpoint
  readonly inputCapability: InputCapability
  readonly surface?: string | undefined
  readonly edge?: EdgeDirection | undefined
  readonly openingMode?: PreviewOpeningMode | undefined
  readonly deferred?: PreviewDeferredReason | undefined
  readonly sessionNonce?: number | undefined
}

export interface PreviewViewportObservation {
  readonly width: number
  readonly breakpoint: Breakpoint
  readonly inputCapability: InputCapability
  readonly surface: string
  readonly edge?: EdgeDirection | undefined
}

export interface PreviewFrameMetadata {
  readonly sessionNonce?: number | undefined
  readonly openingMode?: PreviewOpeningMode | undefined
  readonly deferred?: PreviewDeferredReason | undefined
}

export interface PreviewRuntimeState {
  readonly theme: PreviewTheme
  readonly dir: PreviewDirection
  readonly inputOverride: PreviewInputOverride
  readonly remountKey: number
  readonly syncSeq: number
}

export const SSR_PREVIEW_STATE: PreviewRuntimeState = {
  theme: "light",
  dir: "ltr",
  inputOverride: "auto",
  remountKey: 0,
  syncSeq: 0,
}

export interface PreviewQueryParams {
  readonly theme?: PreviewTheme | undefined
  readonly dir?: PreviewDirection | undefined
  readonly input?: PreviewInputOverride | undefined
}

export interface PreviewMessageEnvelope {
  readonly origin: string
  readonly source: unknown
  readonly data: unknown
}

export interface PreviewMessageEndpoint {
  readonly origin: string
  readonly peer: () => unknown
  readonly postMessage: (message: unknown) => void
  readonly subscribe: (
    listener: (envelope: PreviewMessageEnvelope) => void,
  ) => () => void
}

export interface PreviewHostSnapshot {
  readonly ready: boolean
  readonly telemetry: PreviewStateMessage | null
}

export interface PreviewHostConfig {
  readonly sync: PreviewSyncState
  readonly customPayload?: unknown | undefined
  readonly expectedSession?: number | undefined
  readonly getExpectedWidth?: (() => number | undefined) | undefined
  readonly onTelemetryChange?:
    ((telemetry: PreviewStateMessage) => void) | undefined
}

export interface PreviewHostBridge {
  readonly start: () => () => void
  readonly configure: (config: PreviewHostConfig) => void
  readonly ping: () => void
  readonly getSnapshot: () => PreviewHostSnapshot
  readonly getServerSnapshot: () => PreviewHostSnapshot
  readonly subscribe: (listener: () => void) => () => void
}

export interface PreviewFrameBridgeOptions {
  readonly resolveInitialState?: (() => PreviewRuntimeState) | undefined
}

export interface PreviewFrameBridge {
  readonly start: () => () => void
  readonly getSnapshot: () => PreviewRuntimeState
  readonly getServerSnapshot: () => PreviewRuntimeState
  readonly subscribe: (listener: () => void) => () => void
  readonly shouldSyncDocument: (runtime: PreviewRuntimeState) => boolean
  readonly syncDocument: (
    doc: Document,
    runtime: PreviewRuntimeState,
  ) => boolean
  readonly getCustomPayload: () => unknown
  readonly subscribeCustomPayload: (listener: () => void) => () => void
  readonly setMetadata: (owner: symbol, metadata: PreviewFrameMetadata) => void
  readonly clearMetadata: (owner: symbol) => void
  readonly setTelemetryReader: (
    reader: (() => PreviewViewportObservation) | null,
  ) => void
  readonly refreshTelemetry: (options?: { readonly force?: boolean }) => void
}

export interface MemoryPreviewChannelOptions {
  readonly hostOrigin?: string | undefined
  readonly frameOrigin?: string | undefined
  readonly attached?: boolean | undefined
}

export interface MemoryPreviewChannel {
  readonly hostEndpoint: PreviewMessageEndpoint
  readonly frameEndpoint: PreviewMessageEndpoint
  readonly hostOutbound: unknown[]
  readonly frameOutbound: unknown[]
  readonly deliverToHost: (
    envelope: Partial<PreviewMessageEnvelope> & { readonly data: unknown },
  ) => void
  readonly deliverToFrame: (
    envelope: Partial<PreviewMessageEnvelope> & { readonly data: unknown },
  ) => void
  readonly setFrameAttached: (attached: boolean) => void
}

interface ParsedSyncMessage {
  readonly kind: "sync"
  readonly theme?: PreviewTheme | undefined
  readonly dir?: PreviewDirection | undefined
  readonly inputCapability?: PreviewInputOverride | undefined
  readonly resetNonce?: number | undefined
  readonly ping?: boolean | undefined
}

interface ParsedCustomPayloadMessage {
  readonly kind: "custom-payload"
  readonly payload: unknown
}

type FrameInboundMessage = ParsedSyncMessage | ParsedCustomPayloadMessage

type HostInboundMessage =
  { readonly type: typeof PREVIEW_READY_TYPE } | PreviewStateMessage

const BREAKPOINT_SET = new Set<string>(BREAKPOINTS)
const EMPTY_METADATA: PreviewFrameMetadata = {}
const SERVER_HOST_SNAPSHOT: PreviewHostSnapshot = {
  ready: false,
  telemetry: null,
}

const normalizePreviewTheme = preferenceNormalizer(PREVIEW_THEMES, undefined)
const normalizePreviewDirection = preferenceNormalizer(
  PREVIEW_DIRECTIONS,
  undefined,
)
const normalizePreviewInputOverride = preferenceNormalizer(
  PREVIEW_INPUT_OVERRIDES,
  undefined,
)

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isBreakpoint(value: unknown): value is Breakpoint {
  return typeof value === "string" && BREAKPOINT_SET.has(value)
}

export function isDeferredReason(
  reason: unknown,
): reason is PreviewDeferredReason {
  return (
    reason === "composition" ||
    reason === "gesture" ||
    reason === "popup" ||
    reason === "embed"
  )
}

export function isPreviewSessionNonce(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
}

function isAllowedPreviewOrigin(
  origin: string,
  expectedOrigin: string,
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

function parseFrameInboundMessage(data: unknown): FrameInboundMessage | null {
  if (!isRecord(data) || typeof data.type !== "string") {
    return null
  }

  if (data.type === PREVIEW_CUSTOM_PAYLOAD_TYPE) {
    return { kind: "custom-payload", payload: data.payload }
  }

  if (data.type !== PREVIEW_SYNC_TYPE) {
    return null
  }

  const theme = PREVIEW_THEMES.find((value) => value === data.theme)
  const dir = PREVIEW_DIRECTIONS.find((value) => value === data.dir)
  const inputCapability = PREVIEW_INPUT_OVERRIDES.find(
    (value) => value === data.inputCapability,
  )
  if (
    (data.theme !== undefined && !theme) ||
    (data.dir !== undefined && !dir) ||
    (data.inputCapability !== undefined && !inputCapability)
  ) {
    return null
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
    kind: "sync",
    ...(theme !== undefined ? { theme } : {}),
    ...(dir !== undefined ? { dir } : {}),
    ...(inputCapability !== undefined ? { inputCapability } : {}),
    ...(resetNonce !== undefined ? { resetNonce } : {}),
    ...(ping !== undefined ? { ping } : {}),
  }
}

function parseHostInboundMessage(data: unknown): HostInboundMessage | null {
  if (!isRecord(data) || typeof data.type !== "string") {
    return null
  }

  if (data.type === PREVIEW_READY_TYPE) {
    return { type: PREVIEW_READY_TYPE }
  }

  if (data.type !== PREVIEW_STATE_TYPE) {
    return null
  }

  if (
    typeof data.width !== "number" ||
    !Number.isFinite(data.width) ||
    data.width < 0
  ) {
    return null
  }

  if (!isBreakpoint(data.breakpoint)) {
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

  const { edge, deferred, sessionNonce, openingMode } = data
  if (edge !== undefined && !isEdgeDirection(edge)) {
    return null
  }
  if (
    openingMode !== undefined &&
    openingMode !== "staged" &&
    openingMode !== "immediate"
  ) {
    return null
  }
  if (deferred !== undefined && !isDeferredReason(deferred)) {
    return null
  }
  if (sessionNonce !== undefined && !isPreviewSessionNonce(sessionNonce)) {
    return null
  }

  return {
    type: PREVIEW_STATE_TYPE,
    width: Math.round(data.width),
    breakpoint: data.breakpoint,
    inputCapability: data.inputCapability,
    ...(surface !== undefined ? { surface } : {}),
    ...(edge !== undefined ? { edge } : {}),
    ...(openingMode !== undefined ? { openingMode } : {}),
    ...(deferred !== undefined ? { deferred } : {}),
    ...(sessionNonce !== undefined ? { sessionNonce } : {}),
  }
}

export function resetPreviewOverrides(
  prev: PreviewOverrideState,
): PreviewOverrideState {
  return {
    ...DEFAULT_PREVIEW_OVERRIDES,
    resetNonce: prev.resetNonce + 1,
  }
}

export function resolvePreviewSyncState(
  overrides: PreviewOverrideState,
  globalTheme: PreviewTheme,
): PreviewSyncState {
  return {
    theme: overrides.theme ?? globalTheme,
    dir: overrides.dir,
    inputCapability: overrides.inputCapability,
    resetNonce: overrides.resetNonce,
  }
}

export function hasActivePopoverOverrides(
  overrides: PreviewOverrideState,
  inputCapabilityControl: "primary" | "override",
): boolean {
  return (
    overrides.theme !== null ||
    overrides.dir !== "ltr" ||
    (inputCapabilityControl === "override" &&
      overrides.inputCapability !== "auto")
  )
}

export function buildPreviewUrl(
  demoName: string,
  params: PreviewQueryParams = {},
): string {
  const searchParams = new URLSearchParams()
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
  const theme = normalizePreviewTheme(params.get("theme"))
  const dir = normalizePreviewDirection(params.get("dir"))
  const input = normalizePreviewInputOverride(params.get("input"))

  return {
    ...(theme !== undefined ? { theme } : {}),
    ...(dir !== undefined ? { dir } : {}),
    ...(input !== undefined ? { input } : {}),
  }
}

function sameSyncState(a: PreviewSyncState, b: PreviewSyncState): boolean {
  return (
    a.theme === b.theme &&
    a.dir === b.dir &&
    a.inputCapability === b.inputCapability &&
    a.resetNonce === b.resetNonce
  )
}

function normalizeMetadata(input: PreviewFrameMetadata): PreviewFrameMetadata {
  const sessionNonce =
    input.sessionNonce !== undefined &&
    isPreviewSessionNonce(input.sessionNonce)
      ? input.sessionNonce
      : undefined
  const openingMode =
    input.openingMode === "staged" || input.openingMode === "immediate"
      ? input.openingMode
      : undefined
  const deferred = isDeferredReason(input.deferred) ? input.deferred : undefined

  return {
    ...(sessionNonce !== undefined ? { sessionNonce } : {}),
    ...(openingMode !== undefined ? { openingMode } : {}),
    ...(deferred !== undefined ? { deferred } : {}),
  }
}

function sameMetadata(
  a: PreviewFrameMetadata,
  b: PreviewFrameMetadata,
): boolean {
  return (
    a.sessionNonce === b.sessionNonce &&
    a.openingMode === b.openingMode &&
    a.deferred === b.deferred
  )
}

function readReadonlyInitialTheme(): PreviewTheme {
  if (typeof window === "undefined") {
    return "light"
  }
  const stored = normalizeThemePreference(
    readPreference(getSafeLocalStorage(), THEME_STORAGE_KEY),
  )
  if (stored === "light" || stored === "dark") return stored
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light"
}

function defaultResolveInitialState(): PreviewRuntimeState {
  if (typeof window === "undefined") {
    return SSR_PREVIEW_STATE
  }
  const query = parsePreviewQueryParams(window.location.search)
  return {
    theme: query.theme ?? readReadonlyInitialTheme(),
    dir: query.dir ?? "ltr",
    inputOverride: query.input ?? "auto",
    remountKey: 0,
    syncSeq: 0,
  }
}

type WindowPostTarget = Pick<Window, "postMessage">

type WindowEndpointHost = Pick<
  Window,
  "location" | "addEventListener" | "removeEventListener"
>

type WindowEndpointFrame = WindowEndpointHost & {
  readonly parent: WindowPostTarget | null
}

function subscribeWindowMessages(
  resolveWindow: () => WindowEndpointHost | undefined,
  listener: (envelope: PreviewMessageEnvelope) => void,
): () => void {
  const win = resolveWindow()
  if (!win) {
    return () => {}
  }
  const handleMessage = (event: MessageEvent) => {
    listener({
      origin: event.origin,
      source: event.source,
      data: event.data,
    })
  }
  win.addEventListener("message", handleMessage)
  return () => {
    win.removeEventListener("message", handleMessage)
  }
}

export function createWindowHostEndpoint(
  getIframeWindow: () => WindowPostTarget | null | undefined,
  hostWindow?: WindowEndpointHost,
): PreviewMessageEndpoint {
  const resolveWindow = (): WindowEndpointHost | undefined =>
    hostWindow ?? (typeof window !== "undefined" ? window : undefined)

  return {
    get origin() {
      return resolveWindow()?.location.origin ?? ""
    },
    peer: () => getIframeWindow() ?? null,
    postMessage(message) {
      const win = resolveWindow()
      const target = getIframeWindow()
      if (!win || !target) {
        return
      }
      target.postMessage(message, win.location.origin)
    },
    subscribe(listener) {
      return subscribeWindowMessages(resolveWindow, listener)
    },
  }
}

export function createWindowFrameEndpoint(
  frameWindow?: WindowEndpointFrame,
): PreviewMessageEndpoint {
  const resolveWindow = (): WindowEndpointFrame | undefined =>
    frameWindow ?? (typeof window !== "undefined" ? window : undefined)

  return {
    get origin() {
      return resolveWindow()?.location.origin ?? ""
    },
    peer: () => resolveWindow()?.parent ?? null,
    postMessage(message) {
      const win = resolveWindow()
      if (!win || !win.parent || Object.is(win.parent, win)) {
        return
      }
      win.parent.postMessage(message, win.location.origin)
    },
    subscribe(listener) {
      return subscribeWindowMessages(resolveWindow, listener)
    },
  }
}

function cloneWireData(value: unknown): unknown {
  return structuredClone(value)
}

export function createMemoryPreviewChannel(
  options: MemoryPreviewChannelOptions = {},
): MemoryPreviewChannel {
  const hostOrigin = options.hostOrigin ?? "https://docs.shadcn-extended.dev"
  const frameOrigin = options.frameOrigin ?? hostOrigin
  const hostToken = { role: "host" } as const
  const frameToken = { role: "frame" } as const
  let frameAttached = options.attached ?? true
  const hostListeners = new Set<(envelope: PreviewMessageEnvelope) => void>()
  const frameListeners = new Set<(envelope: PreviewMessageEnvelope) => void>()
  const hostOutbound: unknown[] = []
  const frameOutbound: unknown[] = []

  const deliverToHost: MemoryPreviewChannel["deliverToHost"] = (envelope) => {
    const message: PreviewMessageEnvelope = {
      origin: envelope.origin ?? frameOrigin,
      source: "source" in envelope ? envelope.source : frameToken,
      data: envelope.data,
    }
    for (const listener of [...hostListeners]) {
      listener(message)
    }
  }

  const deliverToFrame: MemoryPreviewChannel["deliverToFrame"] = (envelope) => {
    const message: PreviewMessageEnvelope = {
      origin: envelope.origin ?? hostOrigin,
      source: "source" in envelope ? envelope.source : hostToken,
      data: envelope.data,
    }
    for (const listener of [...frameListeners]) {
      listener(message)
    }
  }

  const hostEndpoint: PreviewMessageEndpoint = {
    origin: hostOrigin,
    peer: () => (frameAttached ? frameToken : null),
    postMessage(message) {
      if (!frameAttached) {
        return
      }
      const cloned = cloneWireData(message)
      hostOutbound.push(cloned)
      deliverToFrame({
        origin: hostOrigin,
        source: hostToken,
        data: cloneWireData(cloned),
      })
    },
    subscribe(listener) {
      hostListeners.add(listener)
      return () => {
        hostListeners.delete(listener)
      }
    },
  }

  const frameEndpoint: PreviewMessageEndpoint = {
    origin: frameOrigin,
    peer: () => hostToken,
    postMessage(message) {
      const cloned = cloneWireData(message)
      frameOutbound.push(cloned)
      deliverToHost({
        origin: frameOrigin,
        source: frameToken,
        data: cloneWireData(cloned),
      })
    },
    subscribe(listener) {
      frameListeners.add(listener)
      return () => {
        frameListeners.delete(listener)
      }
    },
  }

  return {
    hostEndpoint,
    frameEndpoint,
    hostOutbound,
    frameOutbound,
    deliverToHost,
    deliverToFrame,
    setFrameAttached(attached: boolean) {
      frameAttached = attached
    },
  }
}

export function createPreviewHostBridge(
  endpoint: PreviewMessageEndpoint,
  initialConfig: PreviewHostConfig,
): PreviewHostBridge {
  let config: PreviewHostConfig = initialConfig
  let snapshot: PreviewHostSnapshot = { ready: false, telemetry: null }
  let started = false
  let unsubscribeEndpoint: (() => void) | null = null
  let hasDeliveredPayload = false
  let lastDeliveredPayload: unknown = undefined
  const listeners = new Set<() => void>()

  const notify = () => {
    for (const listener of [...listeners]) {
      listener()
    }
  }

  const updateSnapshot = (next: PreviewHostSnapshot) => {
    if (
      next.ready === snapshot.ready &&
      next.telemetry === snapshot.telemetry
    ) {
      return
    }
    snapshot = next
    notify()
  }

  const postSync = (ping?: boolean) => {
    const { theme, dir, inputCapability, resetNonce } = config.sync
    endpoint.postMessage({
      type: PREVIEW_SYNC_TYPE,
      theme,
      dir,
      inputCapability,
      resetNonce,
      ...(ping ? { ping: true } : {}),
    })
  }

  const deliverCustomPayload = (force = false) => {
    if (config.customPayload === undefined) {
      return
    }
    if (
      !force &&
      hasDeliveredPayload &&
      Object.is(lastDeliveredPayload, config.customPayload)
    ) {
      return
    }
    hasDeliveredPayload = true
    lastDeliveredPayload = config.customPayload
    endpoint.postMessage({
      type: PREVIEW_CUSTOM_PAYLOAD_TYPE,
      payload: config.customPayload,
    })
  }

  const handleEnvelope = (envelope: PreviewMessageEnvelope) => {
    const peer = endpoint.peer()
    if (!peer || envelope.source !== peer) {
      return
    }
    if (!isAllowedPreviewOrigin(envelope.origin, endpoint.origin)) {
      return
    }
    const msg = parseHostInboundMessage(envelope.data)
    if (!msg) {
      return
    }

    if (msg.type === PREVIEW_READY_TYPE) {
      updateSnapshot({ ...snapshot, ready: true })
      postSync()
      deliverCustomPayload(true)
      return
    }

    const markReadyWithoutTelemetry = () => {
      if (!snapshot.ready) {
        updateSnapshot({ ...snapshot, ready: true })
        deliverCustomPayload(false)
      }
    }

    if (
      config.expectedSession !== undefined &&
      msg.sessionNonce !== config.expectedSession
    ) {
      markReadyWithoutTelemetry()
      return
    }
    const expectedWidth = config.getExpectedWidth?.()
    if (expectedWidth !== undefined && msg.width !== expectedWidth) {
      markReadyWithoutTelemetry()
      return
    }

    const wasReady = snapshot.ready
    updateSnapshot({ ready: true, telemetry: msg })
    if (!wasReady) {
      deliverCustomPayload(false)
    }
    config.onTelemetryChange?.(msg)
  }

  const ping = () => {
    if (!endpoint.peer()) {
      return
    }
    postSync(true)
    deliverCustomPayload(true)
  }

  const stop = () => {
    if (!started) {
      return
    }
    started = false
    unsubscribeEndpoint?.()
    unsubscribeEndpoint = null
  }

  return {
    start() {
      if (started) {
        return stop
      }
      started = true
      unsubscribeEndpoint = endpoint.subscribe(handleEnvelope)
      ping()
      return stop
    },
    configure(nextConfig) {
      const prevConfig = config
      config = nextConfig

      if (
        snapshot.telemetry !== null &&
        nextConfig.expectedSession !== undefined &&
        snapshot.telemetry.sessionNonce !== nextConfig.expectedSession
      ) {
        updateSnapshot({ ...snapshot, telemetry: null })
      }

      if (!sameSyncState(prevConfig.sync, nextConfig.sync) && snapshot.ready) {
        postSync()
      }

      if (!Object.is(prevConfig.customPayload, nextConfig.customPayload)) {
        hasDeliveredPayload = false
        if (snapshot.ready && nextConfig.customPayload !== undefined) {
          deliverCustomPayload(true)
        }
      }
    },
    ping,
    getSnapshot: () => snapshot,
    getServerSnapshot: () => SERVER_HOST_SNAPSHOT,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

export function createPreviewFrameBridge(
  endpoint: PreviewMessageEndpoint,
  options: PreviewFrameBridgeOptions = {},
): PreviewFrameBridge {
  const resolveInitialState =
    options.resolveInitialState ?? defaultResolveInitialState

  let runtimeState: PreviewRuntimeState | null = null
  let lastResetNonce = 0
  let customPayload: unknown = undefined
  let hasCustomPayload = false
  let metadataOwner: symbol | null = null
  let metadata: PreviewFrameMetadata = EMPTY_METADATA
  let metadataPendingClear = false
  let telemetryReader: (() => PreviewViewportObservation) | null = null
  let lastSentSignature: string | null = null
  let needsForceEmit = false
  let started = false
  let unsubscribeEndpoint: (() => void) | null = null

  const runtimeListeners = new Set<() => void>()
  const customPayloadListeners = new Set<() => void>()

  const getSnapshot = (): PreviewRuntimeState => {
    if (runtimeState === null) {
      runtimeState = resolveInitialState()
    }
    return runtimeState
  }

  const notifyRuntime = () => {
    for (const listener of [...runtimeListeners]) {
      listener()
    }
  }

  const notifyCustomPayload = () => {
    for (const listener of [...customPayloadListeners]) {
      listener()
    }
  }

  const emitTelemetry = (force = false) => {
    if (!started || !telemetryReader) {
      return
    }
    const observation = telemetryReader()
    const width = Math.max(
      0,
      Math.round(Number.isFinite(observation.width) ? observation.width : 0),
    )
    const shouldForce = force || needsForceEmit
    const signature = `${width}|${observation.breakpoint}|${observation.inputCapability}|${observation.surface}|${observation.edge ?? ""}|${metadata.openingMode ?? ""}|${metadata.deferred ?? ""}|${metadata.sessionNonce ?? ""}`
    metadataPendingClear = false
    if (!shouldForce && signature === lastSentSignature) {
      return
    }
    lastSentSignature = signature
    needsForceEmit = false

    endpoint.postMessage({
      type: PREVIEW_STATE_TYPE,
      width,
      breakpoint: observation.breakpoint,
      inputCapability: observation.inputCapability,
      surface: observation.surface,
      ...(observation.edge !== undefined ? { edge: observation.edge } : {}),
      ...(metadata.openingMode !== undefined
        ? { openingMode: metadata.openingMode }
        : {}),
      ...(metadata.deferred !== undefined
        ? { deferred: metadata.deferred }
        : {}),
      ...(metadata.sessionNonce !== undefined
        ? { sessionNonce: metadata.sessionNonce }
        : {}),
    } satisfies PreviewStateMessage)
  }

  const handleEnvelope = (envelope: PreviewMessageEnvelope) => {
    const peer = endpoint.peer()
    if (!peer || envelope.source !== peer) {
      return
    }
    if (!isAllowedPreviewOrigin(envelope.origin, endpoint.origin)) {
      return
    }
    const msg = parseFrameInboundMessage(envelope.data)
    if (!msg) {
      return
    }

    if (msg.kind === "custom-payload") {
      if (hasCustomPayload && Object.is(customPayload, msg.payload)) {
        return
      }
      hasCustomPayload = true
      customPayload = msg.payload
      notifyCustomPayload()
      return
    }

    const prev = getSnapshot()
    let nextRemountKey = prev.remountKey
    if (msg.resetNonce !== undefined && msg.resetNonce !== lastResetNonce) {
      lastResetNonce = msg.resetNonce
      nextRemountKey = msg.resetNonce
    }

    const next: PreviewRuntimeState = {
      theme: msg.theme ?? prev.theme,
      dir: msg.dir ?? prev.dir,
      inputOverride: msg.inputCapability ?? prev.inputOverride,
      remountKey: nextRemountKey,
      syncSeq: prev.syncSeq + 1,
    }
    runtimeState = next
    needsForceEmit = true
    notifyRuntime()

    if (
      msg.ping === true &&
      next.inputOverride === prev.inputOverride &&
      next.remountKey === prev.remountKey
    ) {
      emitTelemetry(true)
    }
  }

  const shouldSyncDocument = (runtime: PreviewRuntimeState): boolean =>
    runtime === getSnapshot()

  const stop = () => {
    if (!started) {
      return
    }
    started = false
    unsubscribeEndpoint?.()
    unsubscribeEndpoint = null
  }

  return {
    start() {
      if (started) {
        return stop
      }
      started = true
      unsubscribeEndpoint = endpoint.subscribe(handleEnvelope)
      endpoint.postMessage({ type: PREVIEW_READY_TYPE })
      emitTelemetry(needsForceEmit)
      return stop
    },
    getSnapshot,
    getServerSnapshot: () => SSR_PREVIEW_STATE,
    subscribe(listener) {
      runtimeListeners.add(listener)
      return () => {
        runtimeListeners.delete(listener)
      }
    },
    shouldSyncDocument,
    syncDocument(doc, runtime) {
      if (!shouldSyncDocument(runtime)) {
        return false
      }
      const root = doc.documentElement
      root.setAttribute("dir", runtime.dir)
      root.classList.remove("light", "dark")
      root.classList.add(runtime.theme)
      root.style.colorScheme = runtime.theme

      if (runtime.inputOverride === "auto") {
        root.removeAttribute("data-simulated-input")
      } else {
        root.setAttribute("data-simulated-input", runtime.inputOverride)
      }
      return true
    },
    getCustomPayload: () => customPayload,
    subscribeCustomPayload(listener) {
      customPayloadListeners.add(listener)
      return () => {
        customPayloadListeners.delete(listener)
      }
    },
    setMetadata(owner, nextRaw) {
      const next = normalizeMetadata(nextRaw)
      metadataOwner = owner
      if (!metadataPendingClear && sameMetadata(metadata, next)) {
        return
      }
      metadata = next
      emitTelemetry(false)
    },
    clearMetadata(owner) {
      if (metadataOwner !== owner) {
        return
      }
      metadataOwner = null
      if (sameMetadata(metadata, EMPTY_METADATA)) {
        return
      }
      metadata = EMPTY_METADATA
      metadataPendingClear = true
      queueMicrotask(() => {
        if (metadataOwner === null && started) {
          emitTelemetry(false)
        }
      })
    },
    setTelemetryReader(reader) {
      telemetryReader = reader
    },
    refreshTelemetry(refreshOptions) {
      emitTelemetry(refreshOptions?.force === true)
    },
  }
}
