import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react"

import {
  createPreviewHostBridge,
  createWindowHostEndpoint,
  DEFAULT_PREVIEW_OVERRIDES,
  resolvePreviewSyncState,
  type PreviewFrameBridge,
  type PreviewFrameMetadata,
  type PreviewStateMessage,
  type PreviewSyncState,
} from "./bridge"

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect

const subscribeNoop = () => () => {}
const getUndefined = (): unknown => undefined

const PreviewFrameBridgeContext = createContext<PreviewFrameBridge | null>(null)

export interface PreviewFrameBridgeProviderProps {
  readonly bridge: PreviewFrameBridge
  readonly children: ReactNode
}

export function PreviewFrameBridgeProvider({
  bridge,
  children,
}: PreviewFrameBridgeProviderProps) {
  return (
    <PreviewFrameBridgeContext.Provider value={bridge}>
      {children}
    </PreviewFrameBridgeContext.Provider>
  )
}

export function usePreviewCustomPayload(): unknown {
  const bridge = useContext(PreviewFrameBridgeContext)
  return useSyncExternalStore(
    bridge ? bridge.subscribeCustomPayload : subscribeNoop,
    bridge ? bridge.getCustomPayload : getUndefined,
    getUndefined,
  )
}

export function usePreviewFrameMetadata({
  sessionNonce,
  openingMode,
  deferred,
}: PreviewFrameMetadata): void {
  const bridge = useContext(PreviewFrameBridgeContext)
  const ownerRef = useRef<symbol | null>(null)

  useIsomorphicLayoutEffect(() => {
    if (!bridge) {
      return
    }
    const owner = (ownerRef.current ??= Symbol("preview-frame-metadata"))
    bridge.setMetadata(owner, {
      ...(sessionNonce !== undefined ? { sessionNonce } : {}),
      ...(openingMode !== undefined ? { openingMode } : {}),
      ...(deferred !== undefined ? { deferred } : {}),
    })
  }, [bridge, sessionNonce, openingMode, deferred])

  useIsomorphicLayoutEffect(() => {
    if (!bridge) {
      return
    }
    const owner = (ownerRef.current ??= Symbol("preview-frame-metadata"))
    return () => {
      bridge.clearMetadata(owner)
    }
  }, [bridge])
}

export interface UsePreviewHostBridgeOptions {
  readonly sync: PreviewSyncState
  readonly customPayload?: unknown | undefined
  readonly expectedSession?: number | undefined
  readonly matchFrameWidth?: boolean | undefined
  readonly onTelemetryChange?:
    ((telemetry: PreviewStateMessage) => void) | undefined
}

export interface UsePreviewHostBridgeResult {
  readonly iframeRef: (node: HTMLIFrameElement | null) => void
  readonly ready: boolean
  readonly telemetry: PreviewStateMessage | null
  readonly handleLoad: () => void
}

const INITIAL_HOST_SYNC = resolvePreviewSyncState(
  DEFAULT_PREVIEW_OVERRIDES,
  "light",
)

export function usePreviewHostBridge({
  sync,
  customPayload,
  expectedSession,
  matchFrameWidth = false,
  onTelemetryChange,
}: UsePreviewHostBridgeOptions): UsePreviewHostBridgeResult {
  const [{ bridge, iframeRef, getFrameWidth }] = useState(() => {
    let iframe: HTMLIFrameElement | null = null
    return {
      bridge: createPreviewHostBridge(
        createWindowHostEndpoint(() => iframe?.contentWindow),
        { sync: INITIAL_HOST_SYNC },
      ),
      iframeRef: (node: HTMLIFrameElement | null) => {
        iframe = node
      },
      getFrameWidth: () => iframe?.clientWidth,
    }
  })

  const snapshot = useSyncExternalStore(
    bridge.subscribe,
    bridge.getSnapshot,
    bridge.getServerSnapshot,
  )

  useEffect(() => {
    bridge.configure({
      sync,
      customPayload,
      expectedSession,
      getExpectedWidth: matchFrameWidth ? getFrameWidth : undefined,
      onTelemetryChange,
    })
  }, [
    bridge,
    sync,
    customPayload,
    expectedSession,
    matchFrameWidth,
    getFrameWidth,
    onTelemetryChange,
  ])

  useEffect(() => bridge.start(), [bridge])

  const handleLoad = useCallback(() => {
    bridge.ping()
  }, [bridge])

  const telemetry =
    expectedSession === undefined ||
    snapshot.telemetry?.sessionNonce === expectedSession
      ? snapshot.telemetry
      : null

  return {
    iframeRef,
    ready: snapshot.ready,
    telemetry,
    handleLoad,
  }
}
