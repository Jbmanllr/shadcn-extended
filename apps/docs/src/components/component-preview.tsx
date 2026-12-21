import { Input } from "@/components/ui/input"
import { Popover } from "@base-ui/react/popover"
import { cn } from "cn"
import { useTheme } from "fumadocs-ui/provider/base"
import {
  Code2Icon,
  ExternalLinkIcon,
  EyeIcon,
  GripVerticalIcon,
  MonitorIcon,
  MoonIcon,
  MousePointerIcon,
  RotateCcwIcon,
  SlidersHorizontalIcon,
  SmartphoneIcon,
  SunIcon,
  TabletIcon,
} from "lucide-react"
import {
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"

import {
  CATALOG_COMPONENTS,
  type CatalogComponentEntry,
} from "../.generated/catalog"
import {
  buildPreviewUrl,
  DEFAULT_PREVIEW_OVERRIDES,
  hasActivePopoverOverrides,
  type PreviewDirection,
  type PreviewInputOverride,
  type PreviewOverrideState,
  type PreviewStateMessage,
  type PreviewTheme,
  resolvePreviewSyncState,
} from "../lib/preview/bridge"
import { usePreviewHostBridge } from "../lib/preview/react"
import {
  applyPreviewDragDelta,
  applyPreviewOverrideReset,
  applyPreviewResizeKey,
  beginPreviewDragSession,
  formatPreviewTelemetryReadout,
  INITIAL_PREVIEW_VIEWPORT,
  measureUsableStageWidth,
  PREVIEW_BREAKPOINT_PRESETS,
  PREVIEW_HEIGHT_TIERS,
  PREVIEW_MIN_WIDTH,
  type PreviewBreakpointPresetId,
  type PreviewDragSession,
  type PreviewHeightTier,
  type PreviewStageMode,
  type PreviewStageProfile,
  type PreviewTelemetryReadout,
  type PreviewViewportMetrics,
  type PreviewViewportSelection,
  resolvePreviewStageProfile,
  resolvePreviewViewportMetrics,
  selectPreviewPreset,
  setExactPreviewWidth,
} from "../lib/preview/viewport"
import { useCopyFeedback } from "../shared/clipboard"
import {
  SourceCode,
  SourceCodeActions,
  type SourceExpansion,
} from "./source-code"

type PreviewViewMode = "preview" | "code"

const subscribeNoop = () => () => {}
const getClientMounted = () => true
const getServerMounted = () => false

export interface ComponentPreviewProps {
  readonly name: string
  readonly mode?: PreviewStageMode | undefined
  readonly title?: string | undefined
  readonly code?: string | undefined
  readonly highlightedHtml?: string | undefined
  readonly heightTier?: PreviewHeightTier | undefined
  readonly inputCapabilityControl?: "primary" | "override" | undefined
  readonly eager?: boolean | undefined
  readonly className?: string | undefined
  readonly sessionNonce?: number | undefined
  readonly customPayload?: unknown | undefined
  readonly onTelemetryChange?:
    ((telemetry: PreviewStateMessage) => void) | undefined
}

function findCatalogEntry(name: string): CatalogComponentEntry | undefined {
  return CATALOG_COMPONENTS.find(
    (entry) => entry.demoName === name || entry.name === name,
  )
}

function getPresetIcon(id: PreviewBreakpointPresetId) {
  switch (id) {
    case "base":
      return SmartphoneIcon
    case "sm":
    case "md":
      return TabletIcon
    case "auto":
    case "lg":
      return MonitorIcon
  }
}

function ExactWidth({
  width,
  maxWidth,
  onChange,
}: {
  readonly width: number
  readonly maxWidth: number
  readonly onChange: (width: number) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <label className="flex items-center gap-1 text-xs">
      <Input
        aria-label="Preview width in pixels"
        type="number"
        inputMode="numeric"
        min={PREVIEW_MIN_WIDTH}
        max={maxWidth}
        className="w-21 tabular-nums"
        value={draft ?? String(width)}
        onChange={(event) => {
          const input = event.currentTarget
          setDraft(input.value)
          if (input.validity.valid && Number.isInteger(input.valueAsNumber))
            onChange(input.valueAsNumber)
        }}
        onBlur={() => setDraft(null)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === "Escape") setDraft(null)
        }}
      />
      px
    </label>
  )
}

interface PreviewToolbarActions {
  readonly onViewChange: (view: PreviewViewMode) => void
  readonly onSelectPreset: (presetId: PreviewBreakpointPresetId) => void
  readonly onExactWidth: (width: number) => void
  readonly onLocalThemeChange: (theme: PreviewTheme | null) => void
  readonly onLocalDirChange: (dir: PreviewDirection) => void
  readonly onLocalInputChange: (input: PreviewInputOverride) => void
  readonly onReset: () => void
}

function PreviewToolbar({
  profile,
  view,
  viewport,
  telemetry,
  telemetryReadout,
  openInNewTabUrl,
  inputCapabilityControl,
  overrides,
  globalTheme,
  hasCode,
  actions,
}: {
  readonly profile: PreviewStageProfile
  readonly view: PreviewViewMode
  readonly viewport: PreviewViewportMetrics
  readonly telemetry: PreviewStateMessage | null
  readonly telemetryReadout: PreviewTelemetryReadout
  readonly openInNewTabUrl: string
  readonly inputCapabilityControl: "primary" | "override"
  readonly overrides: PreviewOverrideState
  readonly globalTheme: PreviewTheme
  readonly hasCode: boolean
  readonly actions: PreviewToolbarActions
}) {
  const {
    theme: localTheme,
    dir: localDir,
    inputCapability: localInput,
  } = overrides
  const hasPopoverOverrides = hasActivePopoverOverrides(
    overrides,
    inputCapabilityControl,
  )
  const showResetButton =
    profile.resetButton.visibility === "always" || hasPopoverOverrides

  return (
    <div
      data-slot="component-preview-toolbar"
      className="flex flex-col gap-2 border-b border-border bg-muted/40 px-3 py-2 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 lg:justify-start">
        {hasCode && (
          <div
            role="group"
            aria-label="Preview view"
            className="inline-flex items-center gap-0.5 rounded-lg border border-border bg-background p-0.5"
          >
            <button
              type="button"
              aria-pressed={view === "preview"}
              onClick={() => actions.onViewChange("preview")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/60",
                view === "preview"
                  ? "bg-muted text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <EyeIcon aria-hidden="true" className="size-3.5" />
              <span>Preview</span>
            </button>
            <button
              type="button"
              aria-pressed={view === "code"}
              onClick={() => actions.onViewChange("code")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/60 disabled:pointer-events-none disabled:opacity-45",
                view === "code"
                  ? "bg-muted text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Code2Icon aria-hidden="true" className="size-3.5" />
              <span>Code</span>
            </button>
          </div>
        )}

        <div
          className={cn(
            "flex min-w-0 items-center gap-1.5",
            telemetryReadout.kind === "badge" && "flex-wrap",
          )}
        >
          {telemetryReadout.kind === "status" ? (
            <div
              data-slot="preview-telemetry"
              role="status"
              className="text-sm font-medium tabular-nums"
            >
              {telemetryReadout.headline}
              {telemetryReadout.openingModeNote && (
                <p className="text-xs text-foreground/75">
                  {telemetryReadout.openingModeNote}
                </p>
              )}
              {telemetryReadout.deferredNote && (
                <p className="text-xs text-foreground/75">
                  {telemetryReadout.deferredNote}
                </p>
              )}
            </div>
          ) : (
            <>
              {/* Reserve the longest initial label (base · Drawer (bottom)) and a four-digit width before the iframe connects. */}
              <span
                data-slot="preview-telemetry"
                aria-live="polite"
                className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-1 font-mono text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
              >
                <span
                  aria-hidden="true"
                  className="size-1.5 shrink-0 rounded-full bg-emerald-500"
                />
                <span className="w-[22ch] min-w-0 wrap-anywhere">
                  {telemetryReadout.text}
                </span>
              </span>

              <span
                data-slot="preview-width-badge"
                className="hidden box-content w-[6ch] items-center justify-center rounded-md border border-border bg-background px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground sm:inline-flex"
              >
                {telemetryReadout.widthLabel}
              </span>
            </>
          )}
          {viewport.scaleMetrics.isScaled && (
            <span
              data-slot="preview-zoom-badge"
              aria-label={`Scaled to ${viewport.scaleMetrics.zoomPercent}%`}
              className="inline-flex items-center rounded-md border border-border bg-background px-1.5 py-0.5 font-mono text-[11px] font-medium text-foreground"
            >
              {viewport.scaleMetrics.zoomPercent}%
            </span>
          )}

          {profile.showOpenInNewTab && (
            <a
              href={openInNewTabUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open preview in new tab"
              title="Open preview in new tab"
              className="inline-flex size-7 shrink-0 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
            >
              <ExternalLinkIcon aria-hidden="true" className="size-3.5" />
            </a>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 lg:justify-end">
        <div
          role="group"
          aria-label="Breakpoint presets"
          className="inline-flex flex-wrap items-center gap-0.5 rounded-lg border border-border bg-background p-0.5"
        >
          {PREVIEW_BREAKPOINT_PRESETS.map((preset) => {
            const Icon = getPresetIcon(preset.id)
            const isActive = viewport.activePreset === preset.id
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={isActive}
                data-breakpoint-preset={preset.id}
                title={
                  preset.width !== null
                    ? `${preset.label} (${preset.width}px)`
                    : "Auto width"
                }
                onClick={() => actions.onSelectPreset(preset.id)}
                className={cn(
                  "inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium transition-colors outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/60",
                  isActive
                    ? "bg-muted text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon
                  aria-hidden="true"
                  className={cn(
                    "hidden size-3",
                    profile.showPresetIcons && "sm:inline-block",
                  )}
                />
                <span>{preset.label}</span>
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-1.5">
          {profile.allowExactWidthInput && (
            <ExactWidth
              width={
                viewport.requestedWidth ?? telemetry?.width ?? PREVIEW_MIN_WIDTH
              }
              maxWidth={profile.maxWidth}
              onChange={actions.onExactWidth}
            />
          )}
          {inputCapabilityControl === "primary" && (
            <div
              role="group"
              aria-label="Input Capability"
              data-slot="primary-input-capability-control"
              className="inline-flex items-center gap-0.5 rounded-lg border border-border bg-background p-0.5"
            >
              {(["auto", "fine", "coarse"] as const).map((inputMode) => {
                const isActive = localInput === inputMode
                const label =
                  inputMode === "auto"
                    ? "Auto"
                    : inputMode === "fine"
                      ? "Fine"
                      : "Coarse"
                return (
                  <button
                    key={inputMode}
                    type="button"
                    aria-pressed={isActive}
                    data-input-option={inputMode}
                    onClick={() => actions.onLocalInputChange(inputMode)}
                    className={cn(
                      "inline-flex h-7 items-center rounded-md px-2 text-xs font-medium transition-colors outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/60",
                      isActive
                        ? "bg-muted text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          )}

          <Popover.Root>
            <Popover.Trigger
              aria-label="Preview overrides"
              data-slot="preview-overrides-trigger"
              data-active-override={hasPopoverOverrides ? "true" : "false"}
              className="relative inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors outline-none select-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60"
            >
              <SlidersHorizontalIcon aria-hidden="true" className="size-3.5" />
              <span className="hidden sm:inline">Overrides</span>
              {hasPopoverOverrides && (
                <span
                  aria-label="Active overrides"
                  data-slot="override-indicator-dot"
                  className="size-2 rounded-full bg-blue-500"
                />
              )}
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner sideOffset={8} align="end" className="z-50">
                <Popover.Popup
                  data-slot="preview-overrides-popover"
                  className="w-72 rounded-xl border border-border bg-popover p-3.5 text-popover-foreground shadow-lg outline-none"
                >
                  <div className="flex flex-col gap-3.5">
                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-foreground">
                        <span>Theme</span>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {localTheme ?? `Global (${globalTheme})`}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        <button
                          type="button"
                          aria-pressed={localTheme === null}
                          onClick={() => actions.onLocalThemeChange(null)}
                          className={cn(
                            "h-7 rounded-md border px-2 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                            localTheme === null
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-background text-muted-foreground hover:text-foreground",
                          )}
                        >
                          Global
                        </button>
                        <button
                          type="button"
                          aria-pressed={localTheme === "light"}
                          data-override-theme="light"
                          onClick={() => actions.onLocalThemeChange("light")}
                          className={cn(
                            "inline-flex h-7 items-center justify-center gap-1 rounded-md border px-2 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                            localTheme === "light"
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-background text-muted-foreground hover:text-foreground",
                          )}
                        >
                          <SunIcon aria-hidden="true" className="size-3" />
                          <span>Light</span>
                        </button>
                        <button
                          type="button"
                          aria-pressed={localTheme === "dark"}
                          data-override-theme="dark"
                          onClick={() => actions.onLocalThemeChange("dark")}
                          className={cn(
                            "inline-flex h-7 items-center justify-center gap-1 rounded-md border px-2 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                            localTheme === "dark"
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-background text-muted-foreground hover:text-foreground",
                          )}
                        >
                          <MoonIcon aria-hidden="true" className="size-3" />
                          <span>Dark</span>
                        </button>
                      </div>
                    </div>

                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-foreground">
                        <span>Direction</span>
                        <span className="font-mono text-[11px] uppercase text-muted-foreground">
                          {localDir}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        {(["ltr", "rtl"] as const).map((dirOption) => (
                          <button
                            key={dirOption}
                            type="button"
                            aria-pressed={localDir === dirOption}
                            data-override-dir={dirOption}
                            onClick={() => actions.onLocalDirChange(dirOption)}
                            className={cn(
                              "h-7 rounded-md border px-2 text-xs font-medium uppercase transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                              localDir === dirOption
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border bg-background text-muted-foreground hover:text-foreground",
                            )}
                          >
                            {dirOption}
                          </button>
                        ))}
                      </div>
                    </div>

                    {inputCapabilityControl === "override" && (
                      <div>
                        <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-foreground">
                          <span className="inline-flex items-center gap-1">
                            <MousePointerIcon
                              aria-hidden="true"
                              className="size-3"
                            />
                            <span>Input Capability</span>
                          </span>
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {localInput}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {(["auto", "fine", "coarse"] as const).map(
                            (inputMode) => (
                              <button
                                key={inputMode}
                                type="button"
                                aria-pressed={localInput === inputMode}
                                data-override-input={inputMode}
                                onClick={() =>
                                  actions.onLocalInputChange(inputMode)
                                }
                                className={cn(
                                  "h-7 rounded-md border px-2 text-xs font-medium capitalize transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                                  localInput === inputMode
                                    ? "border-primary bg-primary text-primary-foreground"
                                    : "border-border bg-background text-muted-foreground hover:text-foreground",
                                )}
                              >
                                {inputMode}
                              </button>
                            ),
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>

          {showResetButton && (
            <button
              type="button"
              onClick={actions.onReset}
              aria-label={profile.resetButton.ariaLabel}
              title={profile.resetButton.ariaLabel}
              data-slot="reset-preview-button"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-background px-2 text-xs font-medium text-muted-foreground transition-colors outline-none select-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
            >
              <RotateCcwIcon aria-hidden="true" className="size-3.5" />
              <span className="sr-only sm:not-sr-only">
                {profile.resetButton.label}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

interface PreviewCodeSurfaceProps {
  readonly code?: string | undefined
  readonly highlightedHtml?: string | undefined
  readonly expansion: SourceExpansion
  readonly copied: boolean
  readonly onCopy: () => void
}

function PreviewCodeSurface({
  code,
  highlightedHtml,
  expansion,
  copied,
  onCopy,
}: PreviewCodeSurfaceProps) {
  const canCopy = typeof code === "string" && code.length > 0

  return (
    <div
      data-slot="component-preview-code"
      className="not-prose relative bg-background text-foreground"
    >
      <div className="flex items-center justify-end gap-1.5 border-b border-border px-3 py-1.5">
        <SourceCodeActions
          expansion={expansion}
          copied={copied}
          onCopy={onCopy}
          copyDisabled={!canCopy}
          copyLabel="Copy demo source code"
        />
      </div>

      <div
        className={cn(
          "overflow-auto text-xs",
          expansion.expanded ? "max-h-[42rem]" : "max-h-80",
        )}
      >
        {highlightedHtml || code ? (
          <SourceCode code={code ?? ""} highlightedHtml={highlightedHtml} />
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
  mode = "standard",
  title,
  code,
  highlightedHtml,
  heightTier,
  inputCapabilityControl,
  eager = false,
  className,
  customPayload,
  sessionNonce,
  onTelemetryChange,
}: ComponentPreviewProps) {
  const profile = resolvePreviewStageProfile(mode)
  const catalogEntry = findCatalogEntry(name)
  const demoName = catalogEntry?.demoName ?? name
  const displayTitle = title ?? catalogEntry?.title ?? demoName
  const resolvedHeightTier =
    heightTier ?? catalogEntry?.preview.heightTier ?? "md"
  const tierHeight = PREVIEW_HEIGHT_TIERS[resolvedHeightTier]
  const resolvedAlign = catalogEntry?.preview.align ?? "center"
  const resolvedInputControl =
    inputCapabilityControl ??
    (catalogEntry?.preview.inputCapabilityControl ? "primary" : "override")

  const { resolvedTheme } = useTheme()
  const mounted = useSyncExternalStore(
    subscribeNoop,
    getClientMounted,
    getServerMounted,
  )
  const globalTheme: PreviewTheme =
    mounted && resolvedTheme === "dark" ? "dark" : "light"

  const [view, setView] = useState<PreviewViewMode>("preview")
  const [viewportSelection, setViewportSelection] =
    useState<PreviewViewportSelection>(INITIAL_PREVIEW_VIEWPORT)
  const [overrides, setOverrides] = useState<PreviewOverrideState>(
    DEFAULT_PREVIEW_OVERRIDES,
  )
  const [availableWidth, setAvailableWidth] = useState<number>(0)
  const [isDragging, setIsDragging] = useState<boolean>(false)
  const [isCodeExpanded, setIsCodeExpanded] = useState<boolean>(false)
  const { copied, copy: copyCode } = useCopyFeedback()

  const syncState = useMemo(
    () => resolvePreviewSyncState(overrides, globalTheme),
    [overrides, globalTheme],
  )
  const openInNewTabUrl = buildPreviewUrl(demoName, {
    theme: syncState.theme,
    dir: syncState.dir,
    input: syncState.inputCapability,
  })
  const [frozenPreview, setFrozenPreview] = useState<{
    readonly demoName: string
    readonly src: string
  } | null>(() => (eager ? { demoName, src: openInNewTabUrl } : null))

  if (
    (eager && frozenPreview === null) ||
    (frozenPreview !== null && frozenPreview.demoName !== demoName)
  ) {
    setFrozenPreview({ demoName, src: openInNewTabUrl })
  }
  const frozenIframeSrc =
    frozenPreview !== null && frozenPreview.demoName === demoName
      ? frozenPreview.src
      : null

  const containerRef = useRef<HTMLDivElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const resizeHandleRef = useRef<HTMLDivElement | null>(null)
  const dragSessionRef = useRef<PreviewDragSession | null>(null)
  const activeDragPointerIdRef = useRef<number | null>(null)

  const freezeInitialPreviewUrl = useEffectEvent(() => {
    setFrozenPreview((prev) =>
      prev !== null && prev.demoName === demoName
        ? prev
        : { demoName, src: openInNewTabUrl },
    )
  })

  const {
    iframeRef,
    ready: previewReady,
    telemetry,
    handleLoad: handleIframeLoad,
  } = usePreviewHostBridge({
    sync: syncState,
    customPayload,
    expectedSession: sessionNonce,
    matchFrameWidth: profile.matchFrameWidth,
    onTelemetryChange,
  })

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
        freezeInitialPreviewUrl()
      }, 0)
      return () => clearTimeout(timer)
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            freezeInitialPreviewUrl()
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

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) {
      return
    }
    const updateWidth = (entry?: ResizeObserverEntry) => {
      const next = measureUsableStageWidth(stage, entry)
      setAvailableWidth((prev) => (prev === next ? prev : next))
    }
    updateWidth()

    if (typeof ResizeObserver === "undefined") {
      const handleResize = () => updateWidth()
      window.addEventListener("resize", handleResize)
      return () => window.removeEventListener("resize", handleResize)
    }

    const observer = new ResizeObserver((entries) => {
      updateWidth(entries[0])
    })
    observer.observe(stage)
    return () => {
      observer.disconnect()
    }
  }, [])

  useEffect(() => {
    if (!isDragging) {
      return
    }
    const handleWindowBlur = () => {
      const pointerId = activeDragPointerIdRef.current
      const handle = resizeHandleRef.current
      dragSessionRef.current = null
      activeDragPointerIdRef.current = null
      setIsDragging(false)
      if (
        pointerId !== null &&
        handle !== null &&
        typeof handle.hasPointerCapture === "function" &&
        handle.hasPointerCapture(pointerId)
      ) {
        handle.releasePointerCapture(pointerId)
      }
    }
    window.addEventListener("blur", handleWindowBlur)
    return () => {
      window.removeEventListener("blur", handleWindowBlur)
    }
  }, [isDragging])

  const viewport = resolvePreviewViewportMetrics({
    selection: viewportSelection,
    availableWidth,
    tierHeight,
    telemetry,
  })

  const telemetryReadout = formatPreviewTelemetryReadout({
    profile,
    telemetry,
    previewReady,
    requestedWidth: viewport.requestedWidth,
  })

  const handleSelectPreset = (presetId: PreviewBreakpointPresetId) => {
    setViewportSelection(selectPreviewPreset(presetId))
  }

  const handleExactWidth = (width: number) => {
    setViewportSelection((prev) => setExactPreviewWidth(prev, width, profile))
  }

  const handleReset = () => {
    setOverrides((prev) => applyPreviewOverrideReset(prev, profile))
  }

  const handleCopyCode = () => {
    if (!code) {
      return
    }
    void copyCode(code)
  }

  const handleResizePointerDown = (
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    if (event.button !== 0 || event.isPrimary === false) {
      return
    }
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    activeDragPointerIdRef.current = event.pointerId
    dragSessionRef.current = beginPreviewDragSession({
      pointerX: event.clientX,
      requestedWidth: viewport.requestedWidth,
      availableWidth,
      profile,
    })
    setIsDragging(true)
  }

  const handleResizePointerMove = (
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    const session = dragSessionRef.current
    if (
      !session ||
      (activeDragPointerIdRef.current !== null &&
        event.pointerId !== activeDragPointerIdRef.current)
    ) {
      return
    }
    setViewportSelection((prev) =>
      applyPreviewDragDelta(prev, session, {
        pointerX: event.clientX,
        altKey: event.altKey,
        profile,
      }),
    )
  }

  const handleResizePointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (
      dragSessionRef.current === null ||
      (activeDragPointerIdRef.current !== null &&
        event.pointerId !== activeDragPointerIdRef.current)
    ) {
      return
    }
    dragSessionRef.current = null
    activeDragPointerIdRef.current = null
    setIsDragging(false)
    if (
      typeof event.currentTarget.hasPointerCapture === "function" &&
      event.currentTarget.hasPointerCapture(event.pointerId)
    ) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  const handleResizeKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const nextSelection = applyPreviewResizeKey(viewportSelection, {
      key: event.key,
      shiftKey: event.shiftKey,
      effectiveWidthPx: viewport.effectiveWidthPx,
      profile,
    })

    if (nextSelection !== null) {
      event.preventDefault()
      setViewportSelection(nextSelection)
    }
  }

  const hasCode = Boolean(code || highlightedHtml)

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
      <PreviewToolbar
        profile={profile}
        view={view}
        viewport={viewport}
        telemetry={telemetry}
        telemetryReadout={telemetryReadout}
        openInNewTabUrl={openInNewTabUrl}
        inputCapabilityControl={resolvedInputControl}
        overrides={overrides}
        globalTheme={globalTheme}
        hasCode={hasCode}
        actions={{
          onViewChange: setView,
          onSelectPreset: handleSelectPreset,
          onExactWidth: handleExactWidth,
          onLocalThemeChange: (theme) =>
            setOverrides((prev) => ({ ...prev, theme })),
          onLocalDirChange: (dir) => setOverrides((prev) => ({ ...prev, dir })),
          onLocalInputChange: (inputCapability) =>
            setOverrides((prev) => ({ ...prev, inputCapability })),
          onReset: handleReset,
        }}
      />

      {/* Preview Stage (hidden via CSS when viewing Code so mounted iframe state survives) */}
      <div
        ref={stageRef}
        data-slot="component-preview-stage"
        className={cn(
          "relative flex w-full justify-center overflow-hidden bg-muted/25",
          "px-2 py-0 sm:px-3",
          view === "code" && "hidden",
        )}
      >
        <div
          style={{
            width: viewport.frameBoxWidth,
            height: `${viewport.scaleMetrics.scaledHeight}px`,
          }}
          className="relative flex max-w-full justify-center"
        >
          <div
            data-slot="component-preview-viewport"
            style={{
              height: `${viewport.scaleMetrics.scaledHeight}px`,
            }}
            className={cn(
              "relative flex w-full items-start justify-center overflow-hidden bg-background",
              viewport.requestedWidth !== null &&
                !viewport.scaleMetrics.isScaled &&
                "border-x border-border shadow-xs",
            )}
          >
            <div
              style={{
                width:
                  viewport.requestedWidth !== null
                    ? `${viewport.requestedWidth}px`
                    : "100%",
                height: `${tierHeight}px`,
                flexShrink: 0,
                ...(viewport.scaleMetrics.isScaled
                  ? {
                      transform: `scale(${viewport.scaleMetrics.scale})`,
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
                  onLoad={handleIframeLoad}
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

          <div
            ref={resizeHandleRef}
            role="separator"
            tabIndex={0}
            aria-label="Resize preview width"
            aria-orientation="vertical"
            aria-valuemin={PREVIEW_MIN_WIDTH}
            aria-valuemax={profile.maxWidth}
            aria-valuenow={viewport.effectiveWidthPx}
            aria-valuetext={`${viewport.effectiveWidthPx} pixels (${viewport.activeBreakpoint})`}
            data-slot="preview-resize-handle"
            onPointerDown={handleResizePointerDown}
            onPointerMove={handleResizePointerMove}
            onPointerUp={handleResizePointerEnd}
            onPointerCancel={handleResizePointerEnd}
            onLostPointerCapture={handleResizePointerEnd}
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

      {view === "code" && (
        <PreviewCodeSurface
          code={code}
          highlightedHtml={highlightedHtml}
          expansion={{
            expanded: isCodeExpanded,
            toggle: () => setIsCodeExpanded((prev) => !prev),
          }}
          copied={copied}
          onCopy={handleCopyCode}
        />
      )}
    </figure>
  )
}
