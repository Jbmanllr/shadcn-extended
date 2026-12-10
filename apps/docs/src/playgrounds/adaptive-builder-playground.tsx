"use client"

import { useMemo, useState } from "react"
import { cn } from "cn"
import {
  ArrowLeftIcon,
  CheckIcon,
  CopyIcon,
  LayersIcon,
  MonitorIcon,
  RotateCcwIcon,
  SmartphoneIcon,
  TabletIcon,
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
  BREAKPOINT_PREVIEW_WIDTH_PX,
  BUILDER_BREAKPOINTS,
  BUILDER_COMPONENT_BY_ID,
  BUILDER_COMPONENT_CATALOG,
  configUsesOverlay,
  configUsesSelection,
  createDefaultAssignment,
  formatAssignmentSummary,
  generateAdaptiveRuntimeCode,
  generateInstallCommand,
  INITIAL_ADAPTIVE_BUILDER_CONFIG,
  resolveBuilderCascade,
  widthPxToBreakpoint,
  type AdaptiveBuilderConfig,
  type BuilderComponentId,
  type BuilderPopoverAlign,
  type BuilderSlotAssignment,
  type BuilderTabsOrientation,
} from "./adaptive-builder/adaptive-builder-model"
import { AdaptiveBuilderStage } from "./adaptive-builder/adaptive-builder-stage"

export interface AdaptiveBuilderPlaygroundProps {
  readonly onBackToShowcase?: (() => void) | undefined
  readonly backLabel?: string | undefined
  readonly asMain?: boolean | undefined
}

const EDGE_OPTIONS: readonly EdgeDirection[] = [
  "bottom",
  "right",
  "left",
  "top",
] as const

const ALIGN_OPTIONS: readonly BuilderPopoverAlign[] = [
  "start",
  "center",
  "end",
] as const

const ORIENTATION_OPTIONS: readonly BuilderTabsOrientation[] = [
  "horizontal",
  "vertical",
] as const

const INHERIT_VALUE = "__inherit__"

const OVERLAY_COMPONENTS = BUILDER_COMPONENT_CATALOG.filter(
  (c) => c.category === "overlay",
)
const SELECTION_COMPONENTS = BUILDER_COMPONENT_CATALOG.filter(
  (c) => c.category === "selection",
)
const LAYOUT_COMPONENTS = BUILDER_COMPONENT_CATALOG.filter(
  (c) => c.category === "layout",
)
const SPECIAL_COMPONENTS = BUILDER_COMPONENT_CATALOG.filter(
  (c) => c.category === "special",
)

const PREVIEW_FRAME_WIDTH_CLASS: Readonly<Record<Breakpoint, string>> =
  Object.freeze({
    base: "max-w-sm",
    sm: "max-w-md",
    md: "max-w-lg",
    lg: "max-w-xl",
    xl: "max-w-2xl",
    "2xl": "max-w-3xl",
  })

function ViewportIcon({ bp }: { readonly bp: Breakpoint }) {
  if (bp === "base") {
    return <SmartphoneIcon aria-hidden="true" className="size-3.5" />
  }
  if (bp === "sm" || bp === "md") {
    return <TabletIcon aria-hidden="true" className="size-3.5" />
  }
  return <MonitorIcon aria-hidden="true" className="size-3.5" />
}

export function AdaptiveBuilderPlayground({
  onBackToShowcase,
  backLabel = "Back to Playgrounds",
  asMain = true,
}: AdaptiveBuilderPlaygroundProps) {
  const [config, setConfig] = useState<AdaptiveBuilderConfig>(
    INITIAL_ADAPTIVE_BUILDER_CONFIG,
  )
  const [simulationMode, setSimulationMode] = useState<"simulated" | "window">(
    "simulated",
  )
  const [simulatedWidthPx, setSimulatedWidthPx] = useState<number>(
    BREAKPOINT_PREVIEW_WIDTH_PX.base,
  )
  const [copiedTarget, setCopiedTarget] = useState<"code" | "cli" | null>(null)

  const activeBreakpoint = widthPxToBreakpoint(simulatedWidthPx)
  const cascade = useMemo(() => resolveBuilderCascade(config), [config])
  const generatedCode = useMemo(
    () => generateAdaptiveRuntimeCode(config),
    [config],
  )
  const installCommand = useMemo(() => generateInstallCommand(config), [config])
  const highlightedLines = useHighlightedCode(generatedCode, "tsx")

  const hasOverlay = configUsesOverlay(config)
  const hasSelection = configUsesSelection(config)
  const activeTier = cascade[activeBreakpoint]

  const handleTierComponentChange = (
    bp: Breakpoint,
    nextValue: string | null,
  ) => {
    if (nextValue === null) {
      return
    }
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

  const handleCopy = (target: "code" | "cli", value: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard !== undefined) {
      void navigator.clipboard.writeText(value).catch(() => {})
    }
    setCopiedTarget(target)
    window.setTimeout(() => {
      setCopiedTarget((prev) => (prev === target ? null : prev))
    }, 1800)
  }

  const Wrapper = asMain ? "main" : "div"

  return (
    <Wrapper
      data-testid="adaptive-builder-playground-root"
      className="min-h-dvh bg-background text-foreground"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-5 p-4 sm:p-6">
        {/* Studio Header */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {onBackToShowcase !== undefined ? (
              <Button variant="outline" size="sm" onClick={onBackToShowcase}>
                <ArrowLeftIcon aria-hidden="true" data-icon="inline-start" />
                {backLabel}
              </Button>
            ) : (
              <div />
            )}

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setConfig(INITIAL_ADAPTIVE_BUILDER_CONFIG)
                  setSimulationMode("simulated")
                  setSimulatedWidthPx(BREAKPOINT_PREVIEW_WIDTH_PX.base)
                }}
              >
                <RotateCcwIcon aria-hidden="true" data-icon="inline-start" />
                Reset
              </Button>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Adaptive Composer Studio
            </h1>
            <p className="max-w-3xl text-sm text-muted-foreground">
              Assign any component and edge position to any breakpoint, scrub
              across viewport widths live (even while an overlay is open), and
              copy the generated runtime TSX.
            </p>
          </div>

          {/* Preset Bar */}
          <div
            role="group"
            aria-label="Quick presets"
            className="flex flex-wrap items-center gap-1.5"
          >
            {ADAPTIVE_BUILDER_PRESETS.map((preset) => (
              <Button
                key={preset.id}
                variant="outline"
                size="xs"
                title={preset.summary}
                onClick={() => {
                  setConfig(preset.config)
                }}
              >
                {preset.label}
              </Button>
            ))}
          </div>
        </div>

        {/* Viewport Scrubber Bar */}
        <section
          aria-label="Viewport simulator"
          className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3.5 shadow-2xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
                <ViewportIcon bp={activeBreakpoint} />
                <span>
                  {simulationMode === "simulated"
                    ? `${activeBreakpoint} · ${simulatedWidthPx}px`
                    : "Live browser window"}
                </span>
              </span>
              <span className="text-xs text-muted-foreground">→</span>
              <Badge variant="secondary">
                {formatAssignmentSummary(activeTier.assignment)}
              </Badge>
              {activeTier.sourceBreakpoint !== null &&
              !activeTier.isExplicit ? (
                <span className="text-xs text-muted-foreground">
                  inherited from{" "}
                  <code className="font-mono text-foreground">
                    {activeTier.sourceBreakpoint}
                  </code>
                </span>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {hasOverlay ? (
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-background px-2 py-1 text-xs text-muted-foreground select-none">
                  <input
                    type="checkbox"
                    checked={config.includeOverlaySync}
                    onChange={(event) => {
                      const checked = event.target.checked
                      setConfig((prev) => ({
                        ...prev,
                        includeOverlaySync: checked,
                      }))
                    }}
                    className="size-3.5 accent-primary"
                  />
                  <span className="text-xs text-foreground">
                    Sync open state (
                    <code className="font-mono">useAdaptiveOverlay</code>)
                  </span>
                </label>
              ) : null}

              <div
                role="group"
                aria-label="Viewport source"
                className="inline-flex rounded-lg border border-border bg-muted/50 p-0.5"
              >
                <button
                  type="button"
                  onClick={() => {
                    setSimulationMode("simulated")
                  }}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                    simulationMode === "simulated"
                      ? "bg-background text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  Simulated
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSimulationMode("window")
                  }}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                    simulationMode === "window"
                      ? "bg-background text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  Live window
                </button>
              </div>
            </div>
          </div>

          {simulationMode === "simulated" ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  aria-label="Simulated viewport width in pixels"
                  min={360}
                  max={1600}
                  step={10}
                  value={simulatedWidthPx}
                  onChange={(event) => {
                    setSimulatedWidthPx(Number(event.target.value))
                  }}
                  className="h-1.5 flex-1 cursor-pointer accent-primary"
                />
                <span className="w-16 text-right font-mono text-xs tabular-nums text-muted-foreground">
                  {simulatedWidthPx}px
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                {BUILDER_BREAKPOINTS.map((bp) => {
                  const tier = cascade[bp]
                  const isActive = bp === activeBreakpoint
                  return (
                    <button
                      key={bp}
                      type="button"
                      onClick={() => {
                        setSimulatedWidthPx(BREAKPOINT_PREVIEW_WIDTH_PX[bp])
                      }}
                      className={cn(
                        "flex items-center justify-between gap-1 rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors",
                        isActive
                          ? "border-primary bg-primary/8 text-foreground"
                          : "border-border bg-background/60 text-muted-foreground hover:border-foreground/30 hover:text-foreground",
                      )}
                    >
                      <span className="font-mono font-medium">{bp}</span>
                      <span className="truncate font-mono text-xs opacity-75">
                        {tier.isExplicit ? "set" : "↳"}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}
        </section>

        {/* Breakpoint Matrix: Assign Any Component + Position to Any Breakpoint */}
        <section
          aria-labelledby="adaptive-builder-matrix-heading"
          className="flex flex-col gap-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2
              id="adaptive-builder-matrix-heading"
              className="text-sm font-semibold text-foreground"
            >
              Breakpoint assignments
            </h2>
            <span className="text-xs text-muted-foreground">
              Unset breakpoints inherit from the nearest lower tier
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {BUILDER_BREAKPOINTS.map((bp) => {
              const explicit = config.tiers[bp]
              const resolved = cascade[bp]
              const isCurrent =
                simulationMode === "simulated" && bp === activeBreakpoint
              const meta =
                explicit !== null
                  ? BUILDER_COMPONENT_BY_ID[explicit.component]
                  : null

              return (
                <div
                  key={bp}
                  data-builder-tier={bp}
                  className={cn(
                    "flex flex-col gap-2.5 rounded-xl border p-3 transition-colors",
                    isCurrent
                      ? "border-primary bg-card shadow-xs ring-1 ring-primary/20"
                      : explicit !== null
                        ? "border-border bg-card"
                        : "border-dashed border-border/80 bg-muted/20",
                  )}
                >
                  <div className="flex h-5 items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSimulationMode("simulated")
                        setSimulatedWidthPx(BREAKPOINT_PREVIEW_WIDTH_PX[bp])
                      }}
                      className="inline-flex items-baseline gap-1.5 text-left"
                    >
                      <span className="font-mono text-xs font-semibold text-foreground">
                        {bp}
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {BREAKPOINT_MIN_WIDTH_PX[bp]}px+
                      </span>
                    </button>

                    {explicit !== null ? (
                      <button
                        type="button"
                        aria-label={`Reset ${bp} to inherit`}
                        onClick={() => {
                          handleTierComponentChange(bp, INHERIT_VALUE)
                        }}
                        className="inline-flex size-5 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      >
                        <XIcon aria-hidden="true" className="size-3" />
                      </button>
                    ) : (
                      <span className="font-mono text-xs text-muted-foreground">
                        {resolved.sourceBreakpoint !== null
                          ? `↳ ${resolved.sourceBreakpoint}`
                          : "empty"}
                      </span>
                    )}
                  </div>

                  {/* Component Picker */}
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
                            ? `Inherit (${BUILDER_COMPONENT_BY_ID[resolved.assignment.component].shortLabel})`
                            : "Inherit (empty)"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent align="start">
                      <SelectItem value={INHERIT_VALUE}>
                        Inherit lower breakpoint
                      </SelectItem>
                      <SelectSeparator />
                      <SelectGroup>
                        <SelectLabel>Overlays</SelectLabel>
                        {OVERLAY_COMPONENTS.map((item) => (
                          <SelectItem key={item.id} value={item.id}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                      <SelectSeparator />
                      <SelectGroup>
                        <SelectLabel>Selection</SelectLabel>
                        {SELECTION_COMPONENTS.map((item) => (
                          <SelectItem key={item.id} value={item.id}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                      <SelectSeparator />
                      <SelectGroup>
                        <SelectLabel>Layout &amp; Inline</SelectLabel>
                        {LAYOUT_COMPONENTS.map((item) => (
                          <SelectItem key={item.id} value={item.id}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                      <SelectSeparator />
                      <SelectGroup>
                        <SelectLabel>Visibility</SelectLabel>
                        {SPECIAL_COMPONENTS.map((item) => (
                          <SelectItem key={item.id} value={item.id}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>

                  {/* Position / Edge Controls (shown inline whenever supported) */}
                  {explicit !== null && meta !== null && meta.supportsEdge ? (
                    <div className="flex flex-col gap-1">
                      <span className="text-xs text-muted-foreground">
                        {explicit.component === "popover" ? "Side" : "Position"}
                      </span>
                      <div className="grid grid-cols-2 gap-1">
                        {EDGE_OPTIONS.map((edge) => {
                          const activeEdge =
                            explicit.edge ?? meta.defaultEdge ?? "bottom"
                          const selected = activeEdge === edge
                          return (
                            <button
                              key={edge}
                              type="button"
                              onClick={() => {
                                handleTierPatch(bp, { edge })
                              }}
                              className={cn(
                                "rounded-md border px-1.5 py-0.5 font-mono text-xs capitalize transition-colors",
                                selected
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-border bg-background text-muted-foreground hover:text-foreground",
                              )}
                            >
                              {edge}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  ) : null}

                  {explicit !== null && meta?.supportsAlign ? (
                    <div className="flex flex-col gap-1">
                      <span className="text-xs text-muted-foreground">
                        Align
                      </span>
                      <div className="grid grid-cols-3 gap-1">
                        {ALIGN_OPTIONS.map((align) => {
                          const selected = (explicit.align ?? "start") === align
                          return (
                            <button
                              key={align}
                              type="button"
                              onClick={() => {
                                handleTierPatch(bp, { align })
                              }}
                              className={cn(
                                "rounded-md border px-1 py-0.5 font-mono text-xs transition-colors",
                                selected
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-border bg-background text-muted-foreground hover:text-foreground",
                              )}
                            >
                              {align}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  ) : null}

                  {explicit !== null && meta?.supportsSwipeHandle ? (
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground select-none">
                      <input
                        type="checkbox"
                        checked={explicit.showSwipeHandle ?? true}
                        onChange={(event) => {
                          handleTierPatch(bp, {
                            showSwipeHandle: event.target.checked,
                          })
                        }}
                        className="size-3.5 accent-primary"
                      />
                      <span>Swipe handle</span>
                    </label>
                  ) : null}

                  {explicit !== null && meta?.supportsOrientation ? (
                    <div className="flex flex-col gap-1">
                      <span className="text-xs text-muted-foreground">
                        Orientation
                      </span>
                      <div className="grid grid-cols-2 gap-1">
                        {ORIENTATION_OPTIONS.map((orientation) => {
                          const selected =
                            (explicit.orientation ?? "horizontal") ===
                            orientation
                          return (
                            <button
                              key={orientation}
                              type="button"
                              onClick={() => {
                                handleTierPatch(bp, { orientation })
                              }}
                              className={cn(
                                "rounded-md border px-1.5 py-0.5 font-mono text-xs transition-colors",
                                selected
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-border bg-background text-muted-foreground hover:text-foreground",
                              )}
                            >
                              {orientation}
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

        {/* Live Workspace: Stage (left) + Runtime Generated Code (right) */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Live Interactive Preview */}
          <section
            aria-labelledby="adaptive-builder-stage-heading"
            className="flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/30 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <LayersIcon
                  aria-hidden="true"
                  className="size-3.5 text-muted-foreground"
                />
                <h2
                  id="adaptive-builder-stage-heading"
                  className="text-xs font-semibold text-foreground"
                >
                  Live preview
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(!hasOverlay || !config.includeOverlaySync) &&
                !hasSelection ? (
                  <Badge variant="outline">0 B overlay hook · stateless</Badge>
                ) : null}
                {hasOverlay && config.includeOverlaySync ? (
                  <Badge variant="secondary">useAdaptiveOverlay()</Badge>
                ) : null}
                {hasSelection ? (
                  <Badge variant="secondary">useAdaptiveSelection()</Badge>
                ) : null}
              </div>
            </div>

            <div className="flex flex-1 flex-col items-center justify-start bg-muted/30 p-5">
              <div
                className={cn(
                  "w-full rounded-xl border border-border/80 bg-background/95 shadow-xs transition-all duration-200",
                  simulationMode === "simulated"
                    ? PREVIEW_FRAME_WIDTH_CLASS[activeBreakpoint]
                    : undefined,
                )}
              >
                <AdaptiveBuilderStage
                  config={config}
                  simulationMode={simulationMode}
                  simulatedBreakpoint={activeBreakpoint}
                  onSwitchBreakpoint={(bp) => {
                    setSimulatedWidthPx(BREAKPOINT_PREVIEW_WIDTH_PX[bp])
                  }}
                />
              </div>
            </div>
          </section>

          {/* Runtime Generated Code + Install CLI */}
          <section
            aria-labelledby="adaptive-builder-code-heading"
            className="flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xs"
          >
            <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/30 px-4 py-2.5">
              <h2
                id="adaptive-builder-code-heading"
                className="text-xs font-semibold text-foreground"
              >
                Generated runtime TSX
              </h2>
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
                    Copied
                  </>
                ) : (
                  <>
                    <CopyIcon aria-hidden="true" data-icon="inline-start" />
                    Copy code
                  </>
                )}
              </Button>
            </div>

            {/* Dynamic Install CLI */}
            <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/20 px-4 py-2">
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
              <Button
                variant="ghost"
                size="xs"
                className="shrink-0"
                onClick={() => {
                  handleCopy("cli", installCommand)
                }}
              >
                {copiedTarget === "cli" ? (
                  <CheckIcon aria-hidden="true" className="size-3.5" />
                ) : (
                  <CopyIcon aria-hidden="true" className="size-3.5" />
                )}
                <span className="sr-only">Copy install command</span>
              </Button>
            </div>

            {/* Highlighted TSX Output */}
            <div className="max-h-130 flex-1 overflow-auto bg-background p-4">
              <pre
                data-testid="adaptive-builder-code-output"
                className="font-mono text-xs leading-relaxed text-foreground"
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
            </div>
          </section>
        </div>
      </div>
    </Wrapper>
  )
}
