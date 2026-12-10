"use client"

import { Fragment, useMemo, useState, type ReactNode } from "react"
import { cn } from "cn"
import {
  ArrowLeftIcon,
  CheckIcon,
  CopyIcon,
  LayersIcon,
  RotateCcwIcon,
  TerminalIcon,
  XIcon,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useHighlightedCode } from "@/hooks/use-highlighted-code"
import type { Breakpoint } from "@/lib/responsive-config"
import type { EdgeDirection } from "@/lib/responsive-engine"

import {
  ADAPTIVE_BUILDER_PRESETS,
  BREAKPOINT_MIN_WIDTH_PX,
  BUILDER_BREAKPOINTS,
  BUILDER_COMPONENT_BY_ID,
  BUILDER_COMPONENT_CATALOG,
  BUILDER_OVERLAY_CONTENT_BY_ID,
  BUILDER_OVERLAY_CONTENT_CATALOG,
  configSupportsOverlayContent,
  configUsesBreadcrumbCollapse,
  configUsesDrilldown,
  configUsesOverlay,
  configUsesSelection,
  configUsesStagedValue,
  createDefaultAssignment,
  generateAdaptiveRuntimeCode,
  generateInstallCommand,
  INITIAL_ADAPTIVE_BUILDER_CONFIG,
  overlayContentSupportsStagedValue,
  resolveBuilderCascade,
  resolveOverlayContent,
  type AdaptiveBuilderConfig,
  type BuilderActionBarAnchor,
  type BuilderActionBarPosition,
  type BuilderComponentCategory,
  type BuilderComponentId,
  type BuilderMenuSubMode,
  type BuilderNavMode,
  type BuilderOverlayContentId,
  type BuilderPopoverAlign,
  type BuilderPresetCategory,
  type BuilderSlotAssignment,
  type BuilderTabsOrientation,
} from "./adaptive-builder/adaptive-builder-model"
import { AdaptiveBuilderStage } from "./adaptive-builder/adaptive-builder-stage"

export interface AdaptiveBuilderPreviewSlotProps {
  readonly config: AdaptiveBuilderConfig
  readonly code: string
  readonly codeBlock: ReactNode
  readonly onActiveBreakpointChange: (bp: Breakpoint) => void
}

export interface AdaptiveBuilderPlaygroundProps {
  readonly onBackToShowcase?: (() => void) | undefined
  readonly backLabel?: string | undefined
  readonly asMain?: boolean | undefined
  readonly renderPreview?:
    ((slot: AdaptiveBuilderPreviewSlotProps) => ReactNode) | undefined
}

const EDGE_SHORT_OPTIONS: ReadonlyArray<{
  readonly value: EdgeDirection
  readonly short: string
  readonly label: string
}> = [
  { value: "bottom", short: "B", label: "Bottom" },
  { value: "right", short: "R", label: "Right" },
  { value: "left", short: "L", label: "Left" },
  { value: "top", short: "T", label: "Top" },
]

const ALIGN_SHORT_OPTIONS: ReadonlyArray<{
  readonly value: BuilderPopoverAlign
  readonly short: string
  readonly label: string
}> = [
  { value: "start", short: "S", label: "Start" },
  { value: "center", short: "C", label: "Center" },
  { value: "end", short: "E", label: "End" },
]

const ORIENTATION_SHORT_OPTIONS: ReadonlyArray<{
  readonly value: BuilderTabsOrientation
  readonly short: string
  readonly label: string
}> = [
  { value: "horizontal", short: "Horiz", label: "Horizontal" },
  { value: "vertical", short: "Vert", label: "Vertical" },
]

const ACTION_BAR_POSITION_OPTIONS: ReadonlyArray<{
  readonly value: BuilderActionBarPosition
  readonly label: string
}> = [
  { value: "bottom", label: "Bottom" },
  { value: "top", label: "Top" },
]

const ACTION_BAR_ANCHOR_OPTIONS: ReadonlyArray<{
  readonly value: BuilderActionBarAnchor
  readonly short: string
  readonly label: string
}> = [
  { value: "start", short: "S", label: "Start" },
  { value: "center", short: "C", label: "Center" },
  { value: "end", short: "E", label: "End" },
]

const MENU_SUB_MODE_OPTIONS: ReadonlyArray<{
  readonly value: BuilderMenuSubMode
  readonly label: string
}> = [
  { value: "drilldown", label: "Drilldown" },
  { value: "nested-drawer", label: "Nested Drawer" },
]

const NAV_MODE_OPTIONS: ReadonlyArray<{
  readonly value: BuilderNavMode
  readonly label: string
}> = [
  { value: "accordion", label: "Accordion" },
  { value: "drilldown", label: "Drilldown" },
  { value: "nested-drawer", label: "Nested Drawer" },
]

const PRESET_CATEGORIES: ReadonlyArray<{
  readonly id: BuilderPresetCategory
  readonly label: string
}> = [
  { id: "all", label: "All" },
  { id: "overlays", label: "Overlays" },
  { id: "menus-nav", label: "Menus & Nav" },
  { id: "pickers", label: "Pickers" },
  { id: "layout", label: "Layout" },
]

const COMPONENT_GROUPS: ReadonlyArray<{
  readonly category: BuilderComponentCategory
  readonly label: string
}> = [
  { category: "overlay", label: "Overlays" },
  { category: "menus", label: "Menus" },
  { category: "navigation", label: "Navigation" },
  { category: "pickers", label: "Pickers" },
  { category: "selection", label: "Selection" },
  { category: "layout", label: "Layout" },
  { category: "special", label: "Special" },
]

const INHERIT_VALUE = "__inherit__"

export function AdaptiveBuilderPlayground({
  onBackToShowcase,
  backLabel = "Back to Playgrounds",
  asMain = true,
  renderPreview,
}: AdaptiveBuilderPlaygroundProps) {
  const [config, setConfig] = useState<AdaptiveBuilderConfig>(
    INITIAL_ADAPTIVE_BUILDER_CONFIG,
  )
  const [activePresetId, setActivePresetId] = useState<string | null>(
    "drawer-sheet-dialog",
  )
  const [presetCategory, setPresetCategory] =
    useState<BuilderPresetCategory>("all")
  const [liveBreakpoint, setLiveBreakpoint] = useState<Breakpoint>("base")
  const [copiedTarget, setCopiedTarget] = useState<"code" | "cli" | null>(null)

  const cascade = useMemo(() => resolveBuilderCascade(config), [config])
  const generatedCode = useMemo(
    () => generateAdaptiveRuntimeCode(config),
    [config],
  )
  const installCommand = useMemo(() => generateInstallCommand(config), [config])
  const highlightedLines = useHighlightedCode(generatedCode, "tsx")

  const hasOverlay = configUsesOverlay(config)
  const syncOverlay = hasOverlay && config.includeOverlaySync
  const supportsOverlayContent = configSupportsOverlayContent(config)
  const overlayContent = resolveOverlayContent(config)
  const useDrilldownFlow = configUsesDrilldown(config)
  const supportsStagedValue =
    supportsOverlayContent && overlayContentSupportsStagedValue(overlayContent)
  const useStagedFlow = configUsesStagedValue(config)
  const hasSelection = configUsesSelection(config)
  const usesBreadcrumbCollapse = configUsesBreadcrumbCollapse(config)

  const visiblePresets = useMemo(
    () =>
      presetCategory === "all"
        ? ADAPTIVE_BUILDER_PRESETS
        : ADAPTIVE_BUILDER_PRESETS.filter(
            (preset) => preset.category === presetCategory,
          ),
    [presetCategory],
  )

  const handleTierComponentChange = (
    bp: Breakpoint,
    nextValue: string | null,
  ) => {
    if (nextValue === null) {
      return
    }
    setActivePresetId(null)
    setConfig((prev) => ({
      ...prev,
      tiers: {
        ...prev.tiers,
        [bp]:
          nextValue === INHERIT_VALUE
            ? null
            : createDefaultAssignment(nextValue as BuilderComponentId),
      },
    }))
  }

  const handleTierPatch = (
    bp: Breakpoint,
    patch: Partial<BuilderSlotAssignment>,
  ) => {
    setActivePresetId(null)
    setConfig((prev) => {
      const current = prev.tiers[bp]
      if (current === null) {
        return prev
      }
      return {
        ...prev,
        tiers: {
          ...prev.tiers,
          [bp]: { ...current, ...patch },
        },
      }
    })
  }

  const handleOverlayContentChange = (nextValue: string | null) => {
    if (nextValue === null) {
      return
    }
    const nextContent = nextValue as BuilderOverlayContentId
    setActivePresetId(null)
    setConfig((prev) => ({
      ...prev,
      overlayContent: nextContent,
      includeDrilldown: nextContent === "drilldown",
      includeStagedValue: overlayContentSupportsStagedValue(nextContent)
        ? Boolean(prev.includeStagedValue)
        : false,
    }))
  }

  const handleCopy = (target: "code" | "cli", value: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard !== undefined) {
      void navigator.clipboard.writeText(value).catch(() => {})
    }
    setCopiedTarget(target)
    window.setTimeout(() => {
      setCopiedTarget((prev) => (prev === target ? null : prev))
    }, 1800)
  }

  const highlightedCodeBlock = (
    <pre
      data-testid="adaptive-builder-code-output"
      className="m-0 overflow-x-auto p-4 font-mono text-xs leading-relaxed text-foreground"
    >
      <code>
        {highlightedLines.length > 0
          ? highlightedLines.map((line, idx) => (
              <span key={idx} className="block">
                {line}
              </span>
            ))
          : generatedCode}
      </code>
    </pre>
  )

  const Wrapper = asMain ? "main" : "div"

  return (
    <Wrapper
      data-testid="adaptive-builder-playground-root"
      className="min-h-dvh bg-background text-foreground"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-3.5 p-4 sm:p-5">
        {/* Compact Studio Header + Categorized Presets */}
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {onBackToShowcase !== undefined ? (
                <Button variant="outline" size="xs" onClick={onBackToShowcase}>
                  <ArrowLeftIcon aria-hidden="true" data-icon="inline-start" />
                  {backLabel}
                </Button>
              ) : null}
              <h1 className="text-lg font-semibold tracking-tight text-foreground sm:text-xl">
                Adaptive Composer Studio
              </h1>
              {!syncOverlay &&
              !useDrilldownFlow &&
              !useStagedFlow &&
              !hasSelection &&
              !usesBreadcrumbCollapse ? (
                <Badge variant="outline">0 B overlay hook</Badge>
              ) : null}
              {syncOverlay ? (
                <Badge variant="secondary">useAdaptiveOverlay()</Badge>
              ) : null}
              {usesBreadcrumbCollapse ? (
                <Badge variant="secondary">useBreadcrumbCollapse()</Badge>
              ) : null}
              {useDrilldownFlow ? (
                <Badge variant="secondary">useDrilldown()</Badge>
              ) : null}
              {useStagedFlow ? (
                <Badge variant="secondary">useStagedValue()</Badge>
              ) : null}
              {hasSelection ? (
                <Badge variant="secondary">useAdaptiveSelection()</Badge>
              ) : null}
            </div>

            <Button
              variant="outline"
              size="xs"
              onClick={() => {
                setConfig(INITIAL_ADAPTIVE_BUILDER_CONFIG)
                setActivePresetId("drawer-sheet-dialog")
              }}
            >
              <RotateCcwIcon aria-hidden="true" data-icon="inline-start" />
              Reset
            </Button>
          </div>

          {/* Preset Filter Pills + Matching Presets */}
          <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-2.5 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="group"
                aria-label="Filter presets by category"
                className="flex flex-wrap items-center gap-1"
              >
                {PRESET_CATEGORIES.map((cat) => (
                  <Button
                    key={cat.id}
                    type="button"
                    size="xs"
                    variant={presetCategory === cat.id ? "secondary" : "ghost"}
                    aria-pressed={presetCategory === cat.id}
                    onClick={() => {
                      setPresetCategory(cat.id)
                    }}
                  >
                    {cat.label}
                  </Button>
                ))}
              </div>
              <span className="text-xs text-muted-foreground">
                {BUILDER_COMPONENT_CATALOG.length} components ·{" "}
                {BUILDER_OVERLAY_CONTENT_CATALOG.length} overlay payloads
              </span>
            </div>

            <div
              role="group"
              aria-label="Quick presets"
              className="flex flex-wrap items-center gap-1.5"
            >
              {visiblePresets.map((preset) => (
                <Button
                  key={preset.id}
                  variant={activePresetId === preset.id ? "default" : "outline"}
                  size="xs"
                  title={preset.summary}
                  onClick={() => {
                    setConfig(preset.config)
                    setActivePresetId(preset.id)
                  }}
                >
                  {preset.label}
                </Button>
              ))}
            </div>
          </div>
        </div>

        {/* Ultra-Compact 6-Breakpoint Assignment Strip */}
        <section
          aria-labelledby="adaptive-builder-matrix-heading"
          className="rounded-xl border border-border bg-card p-2.5 shadow-2xs"
        >
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-0.5">
            <h2
              id="adaptive-builder-matrix-heading"
              className="text-xs font-semibold text-foreground"
            >
              Breakpoints
            </h2>
            <span className="text-xs text-muted-foreground">
              Unset tiers inherit from the nearest lower breakpoint
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6">
            {BUILDER_BREAKPOINTS.map((bp) => {
              const explicit = config.tiers[bp]
              const resolved = cascade[bp]
              const isCurrent = bp === liveBreakpoint
              const meta =
                explicit !== null
                  ? BUILDER_COMPONENT_BY_ID[explicit.component]
                  : null

              return (
                <div
                  key={bp}
                  data-builder-tier={bp}
                  className={cn(
                    "flex flex-col gap-1.5 rounded-lg border p-2 transition-colors",
                    isCurrent
                      ? "border-primary bg-background ring-1 ring-primary/20"
                      : explicit !== null
                        ? "border-border bg-background"
                        : "border-dashed border-border/80 bg-muted/20",
                  )}
                >
                  <div className="flex h-4 items-center justify-between gap-1">
                    <span className="inline-flex items-baseline gap-1">
                      <span className="font-mono text-xs font-semibold text-foreground">
                        {bp}
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {BREAKPOINT_MIN_WIDTH_PX[bp]}
                      </span>
                    </span>

                    {explicit !== null ? (
                      <button
                        type="button"
                        aria-label={`Reset ${bp} to inherit`}
                        onClick={() => {
                          handleTierComponentChange(bp, INHERIT_VALUE)
                        }}
                        className="inline-flex size-4 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      >
                        <XIcon aria-hidden="true" className="size-3" />
                      </button>
                    ) : (
                      <span className="font-mono text-xs text-muted-foreground">
                        {resolved.sourceBreakpoint !== null
                          ? `↳ ${resolved.sourceBreakpoint}`
                          : "—"}
                      </span>
                    )}
                  </div>

                  <Select
                    value={explicit?.component ?? INHERIT_VALUE}
                    onValueChange={(value) => {
                      handleTierComponentChange(bp, value)
                    }}
                  >
                    <SelectTrigger
                      aria-label={`Component at ${bp}`}
                      size="sm"
                      className="w-full"
                    >
                      <SelectValue>
                        {explicit !== null
                          ? BUILDER_COMPONENT_BY_ID[explicit.component]
                              .shortLabel
                          : resolved.assignment !== null
                            ? `↳ ${BUILDER_COMPONENT_BY_ID[resolved.assignment.component].shortLabel}`
                            : "Inherit"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent align="start">
                      <SelectItem value={INHERIT_VALUE}>
                        Inherit lower breakpoint
                      </SelectItem>
                      {COMPONENT_GROUPS.map((group) => (
                        <Fragment key={group.category}>
                          <SelectSeparator />
                          <SelectGroup>
                            <SelectLabel>{group.label}</SelectLabel>
                            {BUILDER_COMPONENT_CATALOG.filter(
                              (item) => item.category === group.category,
                            ).map((item) => (
                              <SelectItem key={item.id} value={item.id}>
                                {item.label}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </Fragment>
                      ))}
                    </SelectContent>
                  </Select>

                  {/* Compact contextual tier controls */}
                  {explicit !== null && meta !== null && meta.supportsEdge ? (
                    <div className="flex items-center justify-between gap-1">
                      <div
                        role="group"
                        aria-label={`Position at ${bp}`}
                        className="grid flex-1 grid-cols-4 gap-0.5"
                      >
                        {EDGE_SHORT_OPTIONS.map((opt) => {
                          const activeEdge =
                            explicit.edge ?? meta.defaultEdge ?? "bottom"
                          const selected = activeEdge === opt.value
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              title={opt.label}
                              aria-label={`${opt.label} position at ${bp}`}
                              aria-pressed={selected}
                              onClick={() => {
                                handleTierPatch(bp, { edge: opt.value })
                              }}
                              className={cn(
                                "rounded border py-0.5 font-mono text-xs transition-colors",
                                selected
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-border bg-card text-muted-foreground hover:text-foreground",
                              )}
                            >
                              {opt.short}
                            </button>
                          )
                        })}
                      </div>
                      {meta.supportsSwipeHandle ? (
                        <button
                          type="button"
                          title="Toggle swipe handle"
                          aria-label={`Swipe handle at ${bp}`}
                          aria-pressed={explicit.showSwipeHandle ?? true}
                          onClick={() => {
                            handleTierPatch(bp, {
                              showSwipeHandle: !(
                                explicit.showSwipeHandle ?? true
                              ),
                            })
                          }}
                          className={cn(
                            "rounded border px-1.5 py-0.5 font-mono text-xs transition-colors",
                            (explicit.showSwipeHandle ?? true)
                              ? "border-primary/60 bg-primary/10 text-foreground"
                              : "border-border bg-card text-muted-foreground",
                          )}
                        >
                          ≡
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  {explicit !== null && meta?.supportsAlign ? (
                    <div
                      role="group"
                      aria-label={`Align at ${bp}`}
                      className="grid grid-cols-3 gap-0.5"
                    >
                      {ALIGN_SHORT_OPTIONS.map((opt) => {
                        const selected =
                          (explicit.align ?? "start") === opt.value
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            title={`Align ${opt.label}`}
                            aria-label={`Align ${opt.label} at ${bp}`}
                            aria-pressed={selected}
                            onClick={() => {
                              handleTierPatch(bp, { align: opt.value })
                            }}
                            className={cn(
                              "rounded border py-0.5 font-mono text-xs transition-colors",
                              selected
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border bg-card text-muted-foreground hover:text-foreground",
                            )}
                          >
                            {opt.short}
                          </button>
                        )
                      })}
                    </div>
                  ) : null}

                  {explicit !== null &&
                  (meta?.supportsCloseButton || meta?.supportsFooterClose) ? (
                    <div
                      role="group"
                      aria-label={`Close controls at ${bp}`}
                      className="flex flex-wrap gap-0.5"
                    >
                      {meta.supportsCloseButton ? (
                        <button
                          type="button"
                          title={
                            explicit.component === "drawer" ||
                            explicit.component === "drawer-keyboard-shell"
                              ? "Toggle corner close button (DrawerClose)"
                              : "Toggle corner close button (showCloseButton)"
                          }
                          aria-label={`Corner close button at ${bp}`}
                          aria-pressed={
                            explicit.showCloseButton ??
                            meta.defaultShowCloseButton ??
                            true
                          }
                          onClick={() => {
                            handleTierPatch(bp, {
                              showCloseButton: !(
                                explicit.showCloseButton ??
                                meta.defaultShowCloseButton ??
                                true
                              ),
                            })
                          }}
                          className={cn(
                            "flex-1 rounded border px-1.5 py-0.5 font-mono text-xs transition-colors",
                            (explicit.showCloseButton ??
                              meta.defaultShowCloseButton ??
                              true)
                              ? "border-primary/60 bg-primary/10 text-foreground"
                              : "border-border bg-card text-muted-foreground hover:text-foreground",
                          )}
                        >
                          × Top
                        </button>
                      ) : null}
                      {meta.supportsFooterClose ? (
                        <button
                          type="button"
                          title={
                            explicit.component === "dialog"
                              ? "Toggle DialogFooter showCloseButton"
                              : explicit.component === "popover"
                                ? "Toggle Popover footer Close button (requires overlay sync)"
                                : `Toggle stock ${meta.shortLabel}Close footer button`
                          }
                          aria-label={`Footer close button at ${bp}`}
                          aria-pressed={explicit.showFooterClose ?? true}
                          onClick={() => {
                            handleTierPatch(bp, {
                              showFooterClose: !(
                                explicit.showFooterClose ?? true
                              ),
                            })
                          }}
                          className={cn(
                            "flex-1 rounded border px-1.5 py-0.5 font-mono text-xs transition-colors",
                            (explicit.showFooterClose ?? true)
                              ? "border-primary/60 bg-primary/10 text-foreground"
                              : "border-border bg-card text-muted-foreground hover:text-foreground",
                          )}
                        >
                          Close
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  {explicit !== null && meta?.supportsOrientation ? (
                    <div
                      role="group"
                      aria-label={`Orientation at ${bp}`}
                      className="grid grid-cols-2 gap-0.5"
                    >
                      {ORIENTATION_SHORT_OPTIONS.map((opt) => {
                        const selected =
                          (explicit.orientation ?? "horizontal") === opt.value
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            title={opt.label}
                            aria-pressed={selected}
                            onClick={() => {
                              handleTierPatch(bp, { orientation: opt.value })
                            }}
                            className={cn(
                              "rounded border py-0.5 font-mono text-xs transition-colors",
                              selected
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border bg-card text-muted-foreground hover:text-foreground",
                            )}
                          >
                            {opt.short}
                          </button>
                        )
                      })}
                    </div>
                  ) : null}

                  {explicit !== null && meta?.supportsActionBarPlacement ? (
                    <div className="flex flex-col gap-1">
                      <div
                        role="group"
                        aria-label={`ActionBar position at ${bp}`}
                        className="grid grid-cols-2 gap-0.5"
                      >
                        {ACTION_BAR_POSITION_OPTIONS.map((opt) => {
                          const selected =
                            (explicit.actionBarPosition ?? "bottom") ===
                            opt.value
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              aria-pressed={selected}
                              onClick={() => {
                                handleTierPatch(bp, {
                                  actionBarPosition: opt.value,
                                })
                              }}
                              className={cn(
                                "rounded border py-0.5 font-mono text-xs transition-colors",
                                selected
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-border bg-card text-muted-foreground hover:text-foreground",
                              )}
                            >
                              {opt.label}
                            </button>
                          )
                        })}
                      </div>
                      <div
                        role="group"
                        aria-label={`ActionBar anchor at ${bp}`}
                        className="grid grid-cols-3 gap-0.5"
                      >
                        {ACTION_BAR_ANCHOR_OPTIONS.map((opt) => {
                          const selected =
                            (explicit.actionBarAnchor ?? "center") === opt.value
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              title={`Anchor ${opt.label}`}
                              aria-label={`Anchor ${opt.label} at ${bp}`}
                              aria-pressed={selected}
                              onClick={() => {
                                handleTierPatch(bp, {
                                  actionBarAnchor: opt.value,
                                })
                              }}
                              className={cn(
                                "rounded border py-0.5 font-mono text-xs transition-colors",
                                selected
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-border bg-card text-muted-foreground hover:text-foreground",
                              )}
                            >
                              {opt.short}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  ) : null}
                </div>
              )
            })}
          </div>
        </section>

        {/* Contextual Overlay Content & Behavior Bar */}
        {hasOverlay ? (
          <section
            aria-label="Overlay content and behavior"
            className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-border bg-card px-3 py-2 shadow-2xs"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <LayersIcon
                  aria-hidden="true"
                  className="size-3.5 text-muted-foreground"
                />
                Overlay Content
              </span>

              {supportsOverlayContent ? (
                <Select
                  value={overlayContent}
                  onValueChange={handleOverlayContentChange}
                >
                  <SelectTrigger
                    aria-label="Overlay content payload"
                    size="sm"
                    className="min-w-60 max-w-80"
                  >
                    <SelectValue>
                      {BUILDER_OVERLAY_CONTENT_BY_ID[overlayContent].label}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent align="start">
                    {BUILDER_OVERLAY_CONTENT_CATALOG.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <span className="text-xs text-muted-foreground">
                  Alert confirmation dialog/drawer
                </span>
              )}

              {supportsOverlayContent && overlayContent === "menu-list" ? (
                <div
                  role="group"
                  aria-label="MenuList submenu mode"
                  className="flex items-center gap-1"
                >
                  {MENU_SUB_MODE_OPTIONS.map((opt) => {
                    const active =
                      (config.menuSubMode ?? "drilldown") === opt.value
                    return (
                      <Button
                        key={opt.value}
                        type="button"
                        size="xs"
                        variant={active ? "secondary" : "outline"}
                        aria-pressed={active}
                        onClick={() => {
                          setActivePresetId(null)
                          setConfig((prev) => ({
                            ...prev,
                            menuSubMode: opt.value,
                          }))
                        }}
                      >
                        {opt.label}
                      </Button>
                    )
                  })}
                </div>
              ) : null}

              {supportsOverlayContent && overlayContent === "nav-list" ? (
                <div
                  role="group"
                  aria-label="NavList mobile mode"
                  className="flex items-center gap-1"
                >
                  {NAV_MODE_OPTIONS.map((opt) => {
                    const active = (config.navMode ?? "drilldown") === opt.value
                    return (
                      <Button
                        key={opt.value}
                        type="button"
                        size="xs"
                        variant={active ? "secondary" : "outline"}
                        aria-pressed={active}
                        onClick={() => {
                          setActivePresetId(null)
                          setConfig((prev) => ({
                            ...prev,
                            navMode: opt.value,
                          }))
                        }}
                      >
                        {opt.label}
                      </Button>
                    )
                  })}
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground select-none">
                <input
                  type="checkbox"
                  checked={config.includeOverlaySync}
                  onChange={(event) => {
                    const checked = event.target.checked
                    setActivePresetId(null)
                    setConfig((prev) => ({
                      ...prev,
                      includeOverlaySync: checked,
                    }))
                  }}
                  className="size-3.5 accent-primary"
                />
                <span>
                  Sync (<code className="font-mono">overlay</code>)
                </span>
              </label>

              {supportsStagedValue ? (
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground select-none">
                  <input
                    type="checkbox"
                    checked={Boolean(config.includeStagedValue)}
                    onChange={(event) => {
                      const checked = event.target.checked
                      setActivePresetId(null)
                      setConfig((prev) => ({
                        ...prev,
                        includeStagedValue: checked,
                      }))
                    }}
                    className="size-3.5 accent-primary"
                  />
                  <span>
                    Staged draft (
                    <code className="font-mono">useStagedValue</code>)
                  </span>
                </label>
              ) : null}
            </div>
          </section>
        ) : null}

        {/* Real Resizable ComponentPreview Frame (with Auto/base/sm/md/lg + Overrides + Drag Handle + Preview/Code tabs) */}
        <section aria-label="Live adaptive preview">
          {renderPreview !== undefined ? (
            renderPreview({
              config,
              code: generatedCode,
              codeBlock: highlightedCodeBlock,
              onActiveBreakpointChange: setLiveBreakpoint,
            })
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="overflow-hidden rounded-xl border border-border bg-card">
                <AdaptiveBuilderStage
                  config={config}
                  simulationMode="simulated"
                  simulatedBreakpoint={liveBreakpoint}
                />
              </div>
              <div className="overflow-hidden rounded-xl border border-border bg-card">
                <div className="border-b border-border bg-muted/30 px-4 py-2 text-xs font-semibold text-foreground">
                  Generated runtime TSX
                </div>
                {highlightedCodeBlock}
              </div>
            </div>
          )}
        </section>

        {/* Compact Dynamic Install CLI Bar + Always-Available Runtime Code Copy */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-3.5 py-2 shadow-2xs">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <TerminalIcon
              aria-hidden="true"
              className="size-3.5 shrink-0 text-muted-foreground"
            />
            <code
              data-testid="adaptive-builder-install-cmd"
              title={installCommand}
              className="truncate font-mono text-xs text-foreground"
            >
              {installCommand}
            </code>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              variant="outline"
              size="xs"
              onClick={() => {
                handleCopy("cli", installCommand)
              }}
            >
              {copiedTarget === "cli" ? (
                <>
                  <CheckIcon aria-hidden="true" data-icon="inline-start" />
                  Copied CLI
                </>
              ) : (
                <>
                  <CopyIcon aria-hidden="true" data-icon="inline-start" />
                  Copy CLI
                </>
              )}
            </Button>
            <Button
              variant="outline"
              size="xs"
              onClick={() => {
                handleCopy("code", generatedCode)
              }}
            >
              {copiedTarget === "code" ? (
                <>
                  <CheckIcon aria-hidden="true" data-icon="inline-start" />
                  Copied TSX
                </>
              ) : (
                <>
                  <CopyIcon aria-hidden="true" data-icon="inline-start" />
                  Copy TSX
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </Wrapper>
  )
}
