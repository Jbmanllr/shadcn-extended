import { cn } from "cn"
import { useTheme } from "fumadocs-ui/provider/base"
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  CopyIcon,
  GripVerticalIcon,
  Maximize2Icon,
  Minimize2Icon,
} from "lucide-react"
import {
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"

import {
  CATALOG_COMPONENTS,
  type CatalogComponentEntry,
} from "../.generated/catalog"
import {
  buildPreviewSyncMessage,
  buildPreviewUrl,
  computePreviewScale,
  DEFAULT_PREVIEW_OVERRIDES,
  handlePreviewHostMessageEvent,
  PREVIEW_BREAKPOINT_PRESETS,
  PREVIEW_HEIGHT_TIERS,
  PREVIEW_MAX_WIDTH,
  PREVIEW_MIN_WIDTH,
  PREVIEW_SYNC_MESSAGE_TYPE,
  type PreviewAlign,
  type PreviewBreakpointPresetId,
  type PreviewHeightTier,
  type PreviewOverrideState,
  type PreviewStateMessage,
  type PreviewSyncMessage,
  type PreviewTheme,
  resetPreviewOverrides,
  resolveBreakpointFromWidth,
  resolveEffectivePreviewState,
  snapPreviewWidth,
  stepPreviewWidth,
} from "../lib/preview-protocol"
import {
  getActiveStyleSnapshot,
  getServerStyleSnapshot,
  subscribeStylePreference,
} from "../lib/style-preference"
import {
  ComponentPreviewToolbar,
  type PreviewViewMode,
} from "./component-preview-toolbar"

const subscribeNoop = () => () => {}
const getClientMounted = () => true
const getServerMounted = () => false

export interface ComponentPreviewProps {
  readonly name: string
  readonly title?: string | undefined
  readonly description?: string | undefined
  readonly code?: string | undefined
  readonly highlightedHtml?: string | undefined
  readonly codeBlock?: ReactNode | undefined
  readonly heightTier?: PreviewHeightTier | undefined
  readonly align?: PreviewAlign | "top" | undefined
  readonly inputCapabilityControl?: "primary" | "override" | undefined
  readonly showCodePeek?: boolean | undefined
  readonly eager?: boolean | undefined
  readonly className?: string | undefined
}

function findCatalogEntry(name: string): CatalogComponentEntry | undefined {
  return CATALOG_COMPONENTS.find(
    (entry) => entry.demoName === name || entry.name === name,
  )
}

async function copyText(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fallback below.
    }
  }
  if (typeof document === "undefined") {
    return false
  }
  try {
    const textarea = document.createElement("textarea")
    textarea.value = text
    textarea.setAttribute("readonly", "")
    textarea.style.position = "fixed"
    textarea.style.opacity = "0"
    document.body.appendChild(textarea)
    textarea.select()
    const copied = document.execCommand("copy")
    textarea.remove()
    return copied
  } catch {
    return false
  }
}

interface PreviewCodeSurfaceProps {
  readonly code?: string | undefined
  readonly highlightedHtml?: string | undefined
  readonly codeBlock?: ReactNode | undefined
  readonly expanded: boolean
  readonly onToggleExpand: () => void
  readonly copied: boolean
  readonly onCopy: () => void
  readonly compact?: boolean | undefined
}

function PreviewCodeSurface({
  code,
  highlightedHtml,
  codeBlock,
  expanded,
  onToggleExpand,
  copied,
  onCopy,
  compact = false,
}: PreviewCodeSurfaceProps) {
  const canCopy = typeof code === "string" && code.length > 0

  return (
    <div
      data-slot="component-preview-code"
      className="relative bg-background text-foreground"
    >
      <div className="flex items-center justify-end gap-1.5 border-b border-border bg-muted/30 px-3 py-1.5">
        {!compact && (
          <button
            type="button"
            onClick={onToggleExpand}
            aria-expanded={expanded}
            className="inline-flex h-6 items-center gap-1 rounded-md border border-border bg-background px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
          >
            {expanded ? (
              <>
                <Minimize2Icon aria-hidden="true" className="size-3" />
                <span>Collapse</span>
              </>
            ) : (
              <>
                <Maximize2Icon aria-hidden="true" className="size-3" />
                <span>Expand</span>
              </>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={onCopy}
          disabled={!canCopy}
          aria-label="Copy demo source code"
          className="inline-flex h-6 items-center gap-1 rounded-md border border-border bg-background px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-45"
        >
          {copied ? (
            <>
              <CheckIcon
                aria-hidden="true"
                className="size-3 text-emerald-600 dark:text-emerald-400"
              />
              <span>Copied</span>
            </>
          ) : (
            <>
              <CopyIcon aria-hidden="true" className="size-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>

      <div
        className={cn(
          "overflow-auto text-xs",
          compact ? "max-h-56" : expanded ? "max-h-[42rem]" : "max-h-80",
        )}
      >
        {codeBlock ? (
          codeBlock
        ) : highlightedHtml ? (
          <div
            className="[&_pre]:m-0 [&_pre]:overflow-x-auto [&_pre]:bg-transparent [&_pre]:p-4 [&_pre]:font-mono [&_pre]:text-xs [&_pre]:leading-relaxed"
            dangerouslySetInnerHTML={{ __html: highlightedHtml }}
          />
        ) : code ? (
          <pre
            tabIndex={0}
            className="m-0 overflow-x-auto p-4 font-mono text-xs leading-relaxed text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
          >
            <code>{code}</code>
          </pre>
        ) : (
          <div className="p-4 text-xs text-muted-foreground">
            Verbatim source code is provided at MDX compile time.
          </div>
        )}
      </div>
    </div>
  )
}

export function ComponentPreview({
  name,
  title,
  code,
  highlightedHtml,
  codeBlock,
  heightTier,
  align,
  inputCapabilityControl,
  showCodePeek = false,
  eager = false,
  className,
}: ComponentPreviewProps) {
  const catalogEntry = findCatalogEntry(name)
  const demoName = catalogEntry?.demoName ?? name
  const displayTitle = title ?? catalogEntry?.title ?? demoName
  const resolvedHeightTier =
    heightTier ?? catalogEntry?.preview.heightTier ?? "md"
  const tierHeight = PREVIEW_HEIGHT_TIERS[resolvedHeightTier]
  const resolvedAlign = align ?? catalogEntry?.preview.align ?? "center"
  const resolvedInputControl =
    inputCapabilityControl ??
    (catalogEntry?.preview.inputCapabilityControl ? "primary" : "override")

  const globalStyle = useSyncExternalStore(
    subscribeStylePreference,
    getActiveStyleSnapshot,
    getServerStyleSnapshot,
  )
  const { resolvedTheme } = useTheme()
  const mounted = useSyncExternalStore(
    subscribeNoop,
    getClientMounted,
    getServerMounted,
  )
  const globalTheme: PreviewTheme =
    mounted && resolvedTheme === "dark" ? "dark" : "light"

  const [view, setView] = useState<PreviewViewMode>("preview")
  const [selectedPreset, setSelectedPreset] =
    useState<PreviewBreakpointPresetId>("auto")
  const [customWidth, setCustomWidth] = useState<number | null>(null)
  const [overrides, setOverrides] = useState<PreviewOverrideState>(
    DEFAULT_PREVIEW_OVERRIDES,
  )
  const [availableWidth, setAvailableWidth] = useState<number>(0)
  const [isDragging, setIsDragging] = useState<boolean>(false)
  const [previewReady, setPreviewReady] = useState<boolean>(false)
  const [telemetry, setTelemetry] = useState<PreviewStateMessage | null>(null)
  const [isCodeExpanded, setIsCodeExpanded] = useState<boolean>(false)
  const [isPeekOpen, setIsPeekOpen] = useState<boolean>(false)
  const [copied, setCopied] = useState<boolean>(false)

  const {
    style: effectiveStyle,
    theme: effectiveTheme,
    dir: localDir,
    inputCapability: localInput,
    resetNonce,
  } = resolveEffectivePreviewState(overrides, {
    style: globalStyle,
    theme: globalTheme,
  })
  const localStyle = overrides.style
  const localTheme = overrides.theme

  const [frozenIframeSrc, setFrozenIframeSrc] = useState<string | null>(() =>
    eager
      ? buildPreviewUrl(demoName, {
          style: effectiveStyle,
          theme: effectiveTheme,
          dir: localDir,
          input: localInput,
        })
      : null,
  )

  const containerRef = useRef<HTMLDivElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latestSyncMessageRef = useRef<PreviewSyncMessage>(
    buildPreviewSyncMessage(overrides, {
      style: globalStyle,
      theme: globalTheme,
    }),
  )
  const dragSessionRef = useRef<{
    readonly pointerX: number
    readonly startWidth: number
    readonly isCentered: boolean
  } | null>(null)

  const latestInitialUrlRef = useRef<string>(
    buildPreviewUrl(demoName, {
      style: effectiveStyle,
      theme: effectiveTheme,
      dir: localDir,
      input: localInput,
    }),
  )

  useEffect(() => {
    latestInitialUrlRef.current = buildPreviewUrl(demoName, {
      style: effectiveStyle,
      theme: effectiveTheme,
      dir: localDir,
      input: localInput,
    })
  }, [demoName, effectiveStyle, effectiveTheme, localDir, localInput])

  const postSyncToIframe = useCallback((message: PreviewSyncMessage) => {
    const win = iframeRef.current?.contentWindow
    if (!win || typeof window === "undefined") {
      return
    }
    win.postMessage(message, window.location.origin)
  }, [])

  // Lazy mount via IntersectionObserver (rootMargin: "400px 0px") unless eager
  useEffect(() => {
    if (frozenIframeSrc !== null) {
      return
    }
    const target = containerRef.current
    if (!target) {
      return
    }

    if (typeof IntersectionObserver === "undefined") {
      const timer = setTimeout(() => {
        setFrozenIframeSrc((prev) => prev ?? latestInitialUrlRef.current)
      }, 0)
      return () => clearTimeout(timer)
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setFrozenIframeSrc((prev) => prev ?? latestInitialUrlRef.current)
            observer.disconnect()
            break
          }
        }
      },
      { rootMargin: "400px 0px" },
    )
    observer.observe(target)
    return () => {
      observer.disconnect()
    }
  }, [frozenIframeSrc])

  // Measure available stage width for proportional narrow-column scaling
  useEffect(() => {
    const stage = stageRef.current
    if (!stage) {
      return
    }
    const updateWidth = () => {
      const next = Math.round(stage.clientWidth)
      setAvailableWidth((prev) => (prev === next ? prev : next))
    }
    updateWidth()

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateWidth)
      return () => window.removeEventListener("resize", updateWidth)
    }

    const observer = new ResizeObserver(() => {
      updateWidth()
    })
    observer.observe(stage)
    return () => {
      observer.disconnect()
    }
  }, [])

  // Receive discrete PreviewHostMessage events strictly from this preview's iframe
  useEffect(() => {
    latestSyncMessageRef.current = {
      type: PREVIEW_SYNC_MESSAGE_TYPE,
      style: effectiveStyle,
      theme: effectiveTheme,
      dir: localDir,
      inputCapability: localInput,
      resetNonce,
    }
  }, [effectiveStyle, effectiveTheme, localDir, localInput, resetNonce])

  useEffect(() => {
    if (typeof window === "undefined") {
      return
    }
    const handleMessage = (event: MessageEvent) => {
      handlePreviewHostMessageEvent(event, {
        iframeWindow: iframeRef.current?.contentWindow,
        expectedOrigin: window.location.origin,
        getLatestSyncMessage: () => latestSyncMessageRef.current,
        onReady: () => setPreviewReady(true),
        onState: (stateMsg) => setTelemetry(stateMsg),
        postSync: postSyncToIframe,
      })
    }

    window.addEventListener("message", handleMessage)
    return () => {
      window.removeEventListener("message", handleMessage)
    }
  }, [postSyncToIframe])

  // Push live style/theme/dir/input/reset changes over postMessage without mutating iframe.src
  useEffect(() => {
    if (!previewReady) {
      return
    }
    postSyncToIframe({
      type: PREVIEW_SYNC_MESSAGE_TYPE,
      style: effectiveStyle,
      theme: effectiveTheme,
      dir: localDir,
      inputCapability: localInput,
      resetNonce,
    })
  }, [
    effectiveStyle,
    effectiveTheme,
    localDir,
    localInput,
    postSyncToIframe,
    previewReady,
    resetNonce,
  ])

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  const presetEntry = PREVIEW_BREAKPOINT_PRESETS.find(
    (item) => item.id === selectedPreset,
  )
  const requestedWidth =
    customWidth !== null ? customWidth : (presetEntry?.width ?? null)

  const scaleMetrics = computePreviewScale({
    requestedWidth,
    availableWidth,
    requestedHeight: tierHeight,
  })

  const effectiveWidthPx =
    requestedWidth ?? (availableWidth > 0 ? availableWidth : 768)
  const activeBreakpoint = resolveBreakpointFromWidth(effectiveWidthPx)
  const activePresetKey: PreviewBreakpointPresetId | "custom" =
    customWidth !== null ? "custom" : selectedPreset

  const handleSelectPreset = (presetId: PreviewBreakpointPresetId) => {
    setSelectedPreset(presetId)
    setCustomWidth(null)
  }

  const handleReset = () => {
    setOverrides(resetPreviewOverrides)
  }

  const handleCopyCode = () => {
    if (!code) {
      return
    }
    void copyText(code).finally(() => {
      setCopied(true)
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current)
      }
      copyTimerRef.current = setTimeout(() => {
        setCopied(false)
        copyTimerRef.current = null
      }, 1800)
    })
  }

  const handleResizePointerDown = (
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    const startWidth =
      requestedWidth ??
      Math.max(
        PREVIEW_MIN_WIDTH,
        Math.min(PREVIEW_MAX_WIDTH, availableWidth || 768),
      )
    dragSessionRef.current = {
      pointerX: event.clientX,
      startWidth,
      isCentered: startWidth <= (availableWidth || startWidth),
    }
    setIsDragging(true)
  }

  const handleResizePointerMove = (
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    const session = dragSessionRef.current
    if (!session) {
      return
    }
    const deltaX = event.clientX - session.pointerX
    const deltaWidth = session.isCentered ? deltaX * 2 : deltaX
    const nextWidth = snapPreviewWidth(session.startWidth + deltaWidth, {
      snap: !event.altKey,
    })
    setCustomWidth(nextWidth)
  }

  const handleResizePointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dragSessionRef.current === null) {
      return
    }
    dragSessionRef.current = null
    setIsDragging(false)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  const handleResizeKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    let nextWidth: number | null = null
    if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
      nextWidth = stepPreviewWidth(effectiveWidthPx, -1, event.shiftKey)
    } else if (event.key === "ArrowRight" || event.key === "ArrowUp") {
      nextWidth = stepPreviewWidth(effectiveWidthPx, 1, event.shiftKey)
    } else if (event.key === "Home") {
      nextWidth = PREVIEW_MIN_WIDTH
    } else if (event.key === "End") {
      nextWidth = PREVIEW_MAX_WIDTH
    }

    if (nextWidth !== null) {
      event.preventDefault()
      setCustomWidth(nextWidth)
    }
  }

  const hasCode = Boolean(code || highlightedHtml || codeBlock)
  const openInNewTabUrl = buildPreviewUrl(demoName, {
    style: effectiveStyle,
    theme: effectiveTheme,
    dir: localDir,
    input: localInput,
  })

  const frameBoxWidth =
    requestedWidth === null
      ? "100%"
      : scaleMetrics.isScaled
        ? "100%"
        : `${requestedWidth}px`

  return (
    <figure
      ref={containerRef}
      data-slot="component-preview"
      data-demo={demoName}
      data-height-tier={resolvedHeightTier}
      data-align={resolvedAlign}
      className={cn(
        "my-6 overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xs",
        className,
      )}
    >
      <ComponentPreviewToolbar
        view={view}
        onViewChange={setView}
        activePreset={activePresetKey}
        onSelectPreset={handleSelectPreset}
        requestedWidth={requestedWidth}
        zoomPercent={scaleMetrics.zoomPercent}
        isScaled={scaleMetrics.isScaled}
        telemetry={telemetry}
        previewReady={previewReady}
        openInNewTabUrl={openInNewTabUrl}
        inputCapabilityControl={resolvedInputControl}
        localStyle={localStyle}
        globalStyle={globalStyle}
        onLocalStyleChange={(style) =>
          setOverrides((prev) => ({ ...prev, style }))
        }
        localTheme={localTheme}
        globalTheme={globalTheme}
        onLocalThemeChange={(theme) =>
          setOverrides((prev) => ({ ...prev, theme }))
        }
        localDir={localDir}
        onLocalDirChange={(dir) => setOverrides((prev) => ({ ...prev, dir }))}
        localInput={localInput}
        onLocalInputChange={(inputCapability) =>
          setOverrides((prev) => ({ ...prev, inputCapability }))
        }
        onReset={handleReset}
        hasCode={hasCode}
      />

      {/* Preview Stage (hidden via CSS when viewing Code so mounted iframe state survives) */}
      <div
        ref={stageRef}
        data-slot="component-preview-stage"
        className={cn(
          "relative flex w-full justify-center overflow-hidden bg-muted/25",
          resolvedAlign === "flush" ? "p-0" : "px-2 py-0 sm:px-3",
          view === "code" && "hidden",
        )}
      >
        <div
          style={{
            width: frameBoxWidth,
            height: `${scaleMetrics.scaledHeight}px`,
          }}
          className="relative flex max-w-full justify-center"
        >
          <div
            data-slot="component-preview-viewport"
            style={{
              height: `${scaleMetrics.scaledHeight}px`,
            }}
            className={cn(
              "relative flex w-full items-start justify-center overflow-hidden bg-background",
              requestedWidth !== null &&
                !scaleMetrics.isScaled &&
                "border-x border-border shadow-xs",
            )}
          >
            <div
              style={{
                width: requestedWidth !== null ? `${requestedWidth}px` : "100%",
                height: `${tierHeight}px`,
                flexShrink: 0,
                ...(scaleMetrics.isScaled
                  ? {
                      transform: `scale(${scaleMetrics.scale})`,
                      transformOrigin: "top center",
                    }
                  : {}),
              }}
              className="relative"
            >
              {frozenIframeSrc !== null ? (
                <iframe
                  ref={iframeRef}
                  title={`${displayTitle} interactive preview`}
                  src={frozenIframeSrc}
                  data-slot="component-preview-iframe"
                  className="block size-full border-0 bg-background"
                />
              ) : (
                <div
                  aria-busy="true"
                  className="flex size-full items-center justify-center bg-muted/20 text-xs text-muted-foreground"
                >
                  Preparing interactive preview…
                </div>
              )}
            </div>

            {isDragging && (
              <div
                aria-hidden="true"
                data-slot="preview-pointer-shield"
                className="absolute inset-0 z-20 cursor-ew-resize"
              />
            )}
          </div>

          {/* Vertical drag & keyboard resize separator */}
          <div
            role="separator"
            tabIndex={0}
            aria-label="Resize preview width"
            aria-orientation="vertical"
            aria-valuemin={PREVIEW_MIN_WIDTH}
            aria-valuemax={PREVIEW_MAX_WIDTH}
            aria-valuenow={effectiveWidthPx}
            aria-valuetext={`${effectiveWidthPx} pixels (${activeBreakpoint})`}
            data-slot="preview-resize-handle"
            onPointerDown={handleResizePointerDown}
            onPointerMove={handleResizePointerMove}
            onPointerUp={handleResizePointerEnd}
            onPointerCancel={handleResizePointerEnd}
            onKeyDown={handleResizeKeyDown}
            className="group absolute top-0 right-0 z-30 flex h-full w-3 translate-x-1/2 cursor-ew-resize touch-none items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span
              aria-hidden="true"
              className={cn(
                "flex h-10 w-2.5 items-center justify-center rounded-full border border-border bg-background/95 text-muted-foreground shadow-xs transition-colors group-hover:border-foreground/40 group-hover:text-foreground",
                isDragging && "border-primary text-primary",
              )}
            >
              <GripVerticalIcon className="size-3" />
            </span>
          </div>
        </div>
      </div>

      {/* Full Code Panel (visible when view === "code") */}
      {view === "code" && (
        <PreviewCodeSurface
          code={code}
          highlightedHtml={highlightedHtml}
          codeBlock={codeBlock}
          expanded={isCodeExpanded}
          onToggleExpand={() => setIsCodeExpanded((prev) => !prev)}
          copied={copied}
          onCopy={handleCopyCode}
        />
      )}

      {/* Optional collapsible Show code peek strip */}
      {showCodePeek && view === "preview" && hasCode && (
        <div className="border-t border-border">
          <button
            type="button"
            aria-expanded={isPeekOpen}
            onClick={() => setIsPeekOpen((prev) => !prev)}
            className="flex w-full items-center justify-between bg-muted/30 px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
          >
            <span>{isPeekOpen ? "Hide code" : "Show code"}</span>
            {isPeekOpen ? (
              <ChevronUpIcon aria-hidden="true" className="size-3.5" />
            ) : (
              <ChevronDownIcon aria-hidden="true" className="size-3.5" />
            )}
          </button>
          {isPeekOpen && (
            <PreviewCodeSurface
              code={code}
              highlightedHtml={highlightedHtml}
              codeBlock={codeBlock}
              expanded={false}
              onToggleExpand={() => {}}
              copied={copied}
              onCopy={handleCopyCode}
              compact
            />
          )}
        </div>
      )}
    </figure>
  )
}
