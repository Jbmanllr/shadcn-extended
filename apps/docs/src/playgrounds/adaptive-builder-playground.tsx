"use client"

import { Fragment, useMemo, useState, type ReactNode } from "react"
import { cn } from "cn"
import {
  ArrowLeftIcon,
  CheckIcon,
  CopyIcon,
  RotateCcwIcon,
  TerminalIcon,
  XIcon,
} from "lucide-react"

import { Alert } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ButtonGroup } from "@/components/ui/button-group"
import { Label } from "@/components/ui/label"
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
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useHighlightedCode } from "@/hooks/use-highlighted-code"
import type { Breakpoint } from "@/lib/responsive-config"

import {
  ADAPTIVE_BUILDER_PRESET_CATEGORIES,
  ADAPTIVE_BUILDER_PRESETS,
  BREAKPOINT_MIN_WIDTH_PX,
  BUILDER_BREAKPOINTS,
  BUILDER_CONTAINER_BY_ID,
  BUILDER_CONTAINER_CATALOG,
  BUILDER_CONTENT_BY_ID,
  BUILDER_CONTENT_CATALOG,
  BUILDER_CONTENT_CATEGORIES,
  configUsesBreadcrumbCollapse,
  configUsesDrilldown,
  configUsesOverlay,
  configUsesSelection,
  configUsesStagedValue,
  containerHasSettings,
  contentHasSettings,
  createDefaultContainer,
  createDefaultContent,
  generateAdaptiveRuntimeCode,
  generateInstallCommand,
  getEffectiveBreadcrumbMaxItems,
  getGroupedContainersForContent,
  INITIAL_ADAPTIVE_BUILDER_CONFIG,
  reconcileContainerEdit,
  reconcileContentEdit,
  resolveBuilderCascade,
  type AdaptiveBuilderConfig,
  type BuilderContainerAssignment,
  type BuilderContainerId,
  type BuilderContentAssignment,
  type BuilderContentId,
  type BuilderPresetCategory,
  type ResolvedBuilderTier,
} from "./adaptive-builder/adaptive-builder-model"
import {
  ContainerSettingsPopover,
  ContentSettingsPopover,
} from "./adaptive-builder/adaptive-builder-settings-popover"
import { AdaptiveBuilderStage } from "./adaptive-builder/adaptive-builder-stage"

export interface AdaptiveBuilderPreviewSlotProps {
  readonly config: AdaptiveBuilderConfig
  readonly code: string
  readonly codeBlock: ReactNode
  readonly onActiveBreakpointChange: (bp: Breakpoint) => void
}

export interface AdaptiveBuilderPlaygroundProps {
  readonly formatRegistryTarget: (name: string) => string
  readonly onBackToShowcase?: (() => void) | undefined
  readonly backLabel?: string | undefined
  readonly asMain?: boolean | undefined
  readonly renderPreview?:
    ((slot: AdaptiveBuilderPreviewSlotProps) => ReactNode) | undefined
}

const INHERIT_VALUE = "__inherit__"

const CONTENT_GROUPS = BUILDER_CONTENT_CATEGORIES.map((category) => ({
  ...category,
  items: BUILDER_CONTENT_CATALOG.filter(
    (item) => item.category === category.id,
  ),
}))

function isBuilderContainerId(value: string): value is BuilderContainerId {
  return Object.hasOwn(BUILDER_CONTAINER_BY_ID, value)
}

function isBuilderContentId(value: string): value is BuilderContentId {
  return Object.hasOwn(BUILDER_CONTENT_BY_ID, value)
}

function updateTierContainer(
  prev: AdaptiveBuilderConfig,
  bp: Breakpoint,
  nextContainer: BuilderContainerAssignment,
): AdaptiveBuilderConfig {
  if (bp === "base") {
    return {
      ...prev,
      tiers: {
        ...prev.tiers,
        base: {
          ...prev.tiers.base,
          container: nextContainer,
        },
      },
    }
  }
  return {
    ...prev,
    tiers: {
      ...prev.tiers,
      [bp]: {
        ...prev.tiers[bp],
        container: nextContainer,
      },
    },
  }
}

function updateTierContent(
  prev: AdaptiveBuilderConfig,
  bp: Breakpoint,
  nextContent: BuilderContentAssignment,
): AdaptiveBuilderConfig {
  if (bp === "base") {
    return {
      ...prev,
      tiers: {
        ...prev.tiers,
        base: {
          ...prev.tiers.base,
          content: nextContent,
        },
      },
    }
  }
  return {
    ...prev,
    tiers: {
      ...prev.tiers,
      [bp]: {
        ...prev.tiers[bp],
        content: nextContent,
      },
    },
  }
}

interface ReconcileNoticeState {
  readonly message: string
  readonly previousConfig: AdaptiveBuilderConfig
  readonly previousPresetId: string | null
}

interface ContainerAxisCellProps {
  readonly bp: Breakpoint
  readonly tier: ResolvedBuilderTier
  readonly lowerTier: ResolvedBuilderTier | null
  readonly includeOverlaySync: boolean
  readonly compact: boolean
  readonly onSelect: (bp: Breakpoint, nextValue: string | null) => void
  readonly onPatch: (
    bp: Breakpoint,
    patch: Partial<BuilderContainerAssignment>,
  ) => void
  readonly onResetDefaults: (bp: Breakpoint) => void
  readonly onClear: (bp: Breakpoint) => void
}

function ContainerAxisCell({
  bp,
  tier,
  lowerTier,
  includeOverlaySync,
  compact,
  onSelect,
  onPatch,
  onResetDefaults,
  onClear,
}: ContainerAxisCellProps) {
  const { value: container, isExplicit, sourceBreakpoint } = tier.container
  const content = tier.content.value
  const containerMeta = BUILDER_CONTAINER_BY_ID[container.id]
  const contentMeta = BUILDER_CONTENT_BY_ID[content.id]
  const grouped = getGroupedContainersForContent(content.id)
  const showSettings = containerHasSettings(container.id, content.id)
  const canClear = isExplicit && bp !== "base"
  const lowerSourceBp = lowerTier?.container.sourceBreakpoint ?? "base"
  const lowerLabel =
    lowerTier !== null
      ? BUILDER_CONTAINER_BY_ID[lowerTier.container.value.id].shortLabel
      : containerMeta.shortLabel

  const triggerText = isExplicit
    ? containerMeta.shortLabel
    : compact
      ? `↳ ${sourceBreakpoint}`
      : `↳ ${sourceBreakpoint} (${containerMeta.shortLabel})`

  const triggerAriaLabel = isExplicit
    ? `Container at ${bp}: ${containerMeta.label}`
    : `Container at ${bp}: inherited from ${sourceBreakpoint} (${containerMeta.label})`

  const triggerTitle = isExplicit
    ? `${containerMeta.label} at ${bp}`
    : `Inherited from ${sourceBreakpoint}: ${containerMeta.label}`

  return (
    <div
      className={cn(
        "min-w-0 **:data-popup-open:bg-accent **:data-popup-open:text-accent-foreground",
        !isExplicit &&
          "**:data-[inherited]:border-dashed **:data-[inherited]:bg-muted/20 **:data-[inherited]:text-muted-foreground",
      )}
    >
      <ButtonGroup
        aria-label={`Container controls at ${bp}`}
        className="w-full"
      >
        <Select
          value={isExplicit ? container.id : INHERIT_VALUE}
          onValueChange={(nextValue) => {
            onSelect(bp, nextValue)
          }}
        >
          <SelectTrigger
            size="sm"
            aria-label={triggerAriaLabel}
            title={triggerTitle}
            data-inherited={isExplicit ? undefined : ""}
            className="min-w-0 flex-1"
          >
            <SelectValue>
              <span
                className={cn(
                  "truncate",
                  !isExplicit && "font-mono text-xs text-muted-foreground",
                )}
              >
                {triggerText}
              </span>
            </SelectValue>
          </SelectTrigger>
          <SelectContent
            align="start"
            alignItemWithTrigger={false}
            className="w-auto min-w-60"
          >
            {bp !== "base" ? (
              <>
                <SelectItem value={INHERIT_VALUE}>
                  ↳ Inherit from {lowerSourceBp} ({lowerLabel})
                </SelectItem>
                <SelectSeparator />
              </>
            ) : null}

            <SelectGroup>
              <SelectLabel>
                Recommended for {contentMeta.shortLabel}
              </SelectLabel>
              {grouped.recommended.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectGroup>

            {grouped.compatible.length > 0 ? (
              <>
                <SelectSeparator />
                <SelectGroup>
                  <SelectLabel>Also compatible</SelectLabel>
                  {grouped.compatible.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </>
            ) : null}

            {grouped.switchesContent.length > 0 ? (
              <>
                <SelectSeparator />
                <SelectGroup>
                  <SelectLabel>Switches content…</SelectLabel>
                  {grouped.switchesContent.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.label} ·{" "}
                      {BUILDER_CONTENT_BY_ID[item.canonicalContent].shortLabel}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </>
            ) : null}
          </SelectContent>
        </Select>

        {showSettings ? (
          <ContainerSettingsPopover
            breakpoint={bp}
            container={container}
            contentId={content.id}
            isExplicit={isExplicit}
            sourceBreakpoint={sourceBreakpoint}
            includeOverlaySync={includeOverlaySync}
            onPatch={(patch) => {
              onPatch(bp, patch)
            }}
            onResetDefaults={() => {
              onResetDefaults(bp)
            }}
            onResetToInherit={
              canClear
                ? () => {
                    onClear(bp)
                  }
                : undefined
            }
          />
        ) : null}

        {canClear ? (
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label={`Clear Container override at ${bp} and inherit from ${lowerSourceBp}`}
            title={`Clear Container override (inherit from ${lowerSourceBp})`}
            className="shrink-0"
            onClick={() => {
              onClear(bp)
            }}
          >
            <XIcon aria-hidden="true" />
          </Button>
        ) : null}
      </ButtonGroup>
    </div>
  )
}

interface ContentAxisCellProps {
  readonly bp: Breakpoint
  readonly tier: ResolvedBuilderTier
  readonly lowerTier: ResolvedBuilderTier | null
  readonly effectiveBreadcrumbMaxItems: number
  readonly compact: boolean
  readonly onSelect: (bp: Breakpoint, nextValue: string | null) => void
  readonly onPatch: (
    bp: Breakpoint,
    patch: Partial<BuilderContentAssignment>,
  ) => void
  readonly onResetDefaults: (bp: Breakpoint) => void
  readonly onClear: (bp: Breakpoint) => void
}

function ContentAxisCell({
  bp,
  tier,
  lowerTier,
  effectiveBreadcrumbMaxItems,
  compact,
  onSelect,
  onPatch,
  onResetDefaults,
  onClear,
}: ContentAxisCellProps) {
  const { value: content, isExplicit, sourceBreakpoint } = tier.content
  const containerId = tier.container.value.id
  const isHidden = containerId === "none"
  const contentMeta = BUILDER_CONTENT_BY_ID[content.id]
  const showSettings = contentHasSettings(content.id, containerId)
  const canClear = isExplicit && bp !== "base"
  const lowerSourceBp = lowerTier?.content.sourceBreakpoint ?? "base"
  const lowerLabel =
    lowerTier !== null
      ? BUILDER_CONTENT_BY_ID[lowerTier.content.value.id].shortLabel
      : contentMeta.shortLabel

  const triggerText = isHidden
    ? "— hidden"
    : isExplicit
      ? contentMeta.shortLabel
      : compact
        ? `↳ ${sourceBreakpoint}`
        : `↳ ${sourceBreakpoint} (${contentMeta.shortLabel})`

  const triggerAriaLabel = isHidden
    ? `Content at ${bp}: Container is Hidden at this breakpoint (cascade resolves to ${contentMeta.label})`
    : isExplicit
      ? `Content at ${bp}: ${contentMeta.label}`
      : `Content at ${bp}: inherited from ${sourceBreakpoint} (${contentMeta.label})`

  const triggerTitle = isHidden
    ? `Container is Hidden at this breakpoint (${contentMeta.label} preserved for higher breakpoints)`
    : isExplicit
      ? `${contentMeta.label} at ${bp}`
      : `Inherited from ${sourceBreakpoint}: ${contentMeta.label}`

  return (
    <div
      className={cn(
        "min-w-0 **:data-popup-open:bg-accent **:data-popup-open:text-accent-foreground",
        isHidden && "opacity-50",
        (!isExplicit || isHidden) &&
          "**:data-[inherited]:border-dashed **:data-[inherited]:bg-muted/20 **:data-[inherited]:text-muted-foreground",
      )}
    >
      <ButtonGroup aria-label={`Content controls at ${bp}`} className="w-full">
        <Select
          value={isExplicit ? content.id : INHERIT_VALUE}
          onValueChange={(nextValue) => {
            onSelect(bp, nextValue)
          }}
        >
          <SelectTrigger
            size="sm"
            aria-label={triggerAriaLabel}
            title={triggerTitle}
            data-inherited={!isExplicit || isHidden ? "" : undefined}
            className="min-w-0 flex-1"
          >
            <SelectValue>
              <span
                className={cn(
                  "truncate",
                  (!isExplicit || isHidden) &&
                    "font-mono text-xs text-muted-foreground",
                )}
              >
                {triggerText}
              </span>
            </SelectValue>
          </SelectTrigger>
          <SelectContent
            align="start"
            alignItemWithTrigger={false}
            className="w-auto min-w-56"
          >
            {bp !== "base" ? (
              <>
                <SelectItem value={INHERIT_VALUE}>
                  ↳ Inherit from {lowerSourceBp} ({lowerLabel})
                </SelectItem>
                <SelectSeparator />
              </>
            ) : null}

            {CONTENT_GROUPS.map((group, idx) => (
              <Fragment key={group.id}>
                {idx > 0 ? <SelectSeparator /> : null}
                <SelectGroup>
                  <SelectLabel>{group.label}</SelectLabel>
                  {group.items.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </Fragment>
            ))}
          </SelectContent>
        </Select>

        {showSettings ? (
          <ContentSettingsPopover
            breakpoint={bp}
            content={content}
            containerId={containerId}
            effectiveBreadcrumbMaxItems={effectiveBreadcrumbMaxItems}
            isExplicit={isExplicit}
            sourceBreakpoint={sourceBreakpoint}
            onPatch={(patch) => {
              onPatch(bp, patch)
            }}
            onResetDefaults={() => {
              onResetDefaults(bp)
            }}
            onResetToInherit={
              canClear
                ? () => {
                    onClear(bp)
                  }
                : undefined
            }
          />
        ) : null}

        {canClear ? (
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label={`Clear Content override at ${bp} and inherit from ${lowerSourceBp}`}
            title={`Clear Content override (inherit from ${lowerSourceBp})`}
            className="shrink-0"
            onClick={() => {
              onClear(bp)
            }}
          >
            <XIcon aria-hidden="true" />
          </Button>
        ) : null}
      </ButtonGroup>
    </div>
  )
}

export function AdaptiveBuilderPlayground({
  formatRegistryTarget,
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
  const [reconcileNotice, setReconcileNotice] =
    useState<ReconcileNoticeState | null>(null)

  const cascade = useMemo(() => resolveBuilderCascade(config), [config])
  const generatedCode = useMemo(
    () => generateAdaptiveRuntimeCode(config),
    [config],
  )
  const installCommand = useMemo(
    () => generateInstallCommand(config, formatRegistryTarget),
    [config, formatRegistryTarget],
  )
  const highlightedLines = useHighlightedCode(generatedCode, "tsx")

  const hasOverlay = configUsesOverlay(config)
  const syncOverlay = hasOverlay && config.includeOverlaySync
  const useDrilldownFlow = configUsesDrilldown(config)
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

  const handleContainerSelect = (bp: Breakpoint, nextValue: string | null) => {
    if (nextValue === null) {
      return
    }
    let nextContainerId: BuilderContainerId | null
    if (nextValue === INHERIT_VALUE) {
      if (bp === "base") {
        return
      }
      nextContainerId = null
    } else if (isBuilderContainerId(nextValue)) {
      nextContainerId = nextValue
    } else {
      return
    }

    const result = reconcileContainerEdit(config, bp, nextContainerId)
    setConfig(result.config)
    setActivePresetId(null)
    setReconcileNotice(
      result.notice !== null
        ? {
            message: result.notice,
            previousConfig: config,
            previousPresetId: activePresetId,
          }
        : null,
    )
  }

  const handleContentSelect = (bp: Breakpoint, nextValue: string | null) => {
    if (nextValue === null) {
      return
    }
    let nextContentId: BuilderContentId | null
    if (nextValue === INHERIT_VALUE) {
      if (bp === "base") {
        return
      }
      nextContentId = null
    } else if (isBuilderContentId(nextValue)) {
      nextContentId = nextValue
    } else {
      return
    }

    const result = reconcileContentEdit(config, bp, nextContentId)
    setConfig(result.config)
    setActivePresetId(null)
    setReconcileNotice(
      result.notice !== null
        ? {
            message: result.notice,
            previousConfig: config,
            previousPresetId: activePresetId,
          }
        : null,
    )
  }

  const handleContainerPatch = (
    bp: Breakpoint,
    patch: Partial<BuilderContainerAssignment>,
  ) => {
    setActivePresetId(null)
    setReconcileNotice(null)
    setConfig((prev) => {
      const resolved = resolveBuilderCascade(prev)[bp].container.value
      return updateTierContainer(prev, bp, { ...resolved, ...patch })
    })
  }

  const handleContainerResetDefaults = (bp: Breakpoint) => {
    setActivePresetId(null)
    setReconcileNotice(null)
    setConfig((prev) => {
      const tier = resolveBuilderCascade(prev)[bp]
      return updateTierContainer(
        prev,
        bp,
        createDefaultContainer(tier.container.value.id, tier.content.value.id),
      )
    })
  }

  const handleContentPatch = (
    bp: Breakpoint,
    patch: Partial<BuilderContentAssignment>,
  ) => {
    setActivePresetId(null)
    setReconcileNotice(null)
    setConfig((prev) => {
      const resolved = resolveBuilderCascade(prev)[bp].content.value
      return updateTierContent(prev, bp, { ...resolved, ...patch })
    })
  }

  const handleContentResetDefaults = (bp: Breakpoint) => {
    setActivePresetId(null)
    setReconcileNotice(null)
    setConfig((prev) => {
      const tier = resolveBuilderCascade(prev)[bp]
      return updateTierContent(
        prev,
        bp,
        createDefaultContent(tier.content.value.id, bp),
      )
    })
  }

  const handleOverlaySyncChange = (checked: boolean) => {
    setActivePresetId(null)
    setConfig((prev) => ({
      ...prev,
      includeOverlaySync: checked,
    }))
  }

  const handleSelectPreset = (
    presetId: string,
    presetConfig: AdaptiveBuilderConfig,
  ) => {
    setConfig((prev) => ({
      ...presetConfig,
      sessionNonce: (prev.sessionNonce ?? 0) + 1,
    }))
    setActivePresetId(presetId)
    setReconcileNotice(null)
  }

  const handleResetStudio = () => {
    setConfig((prev) => ({
      ...INITIAL_ADAPTIVE_BUILDER_CONFIG,
      sessionNonce: (prev.sessionNonce ?? 0) + 1,
    }))
    setActivePresetId("drawer-sheet-dialog")
    setReconcileNotice(null)
  }

  const handleUndoReconcile = () => {
    if (reconcileNotice === null) {
      return
    }
    setConfig(reconcileNotice.previousConfig)
    setActivePresetId(reconcileNotice.previousPresetId)
    setReconcileNotice(null)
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

            <Button variant="outline" size="xs" onClick={handleResetStudio}>
              <RotateCcwIcon aria-hidden="true" data-icon="inline-start" />
              Reset
            </Button>
          </div>

          {/* Preset Filter Pills + Matching Presets */}
          <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-2.5 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <ToggleGroup
                variant="default"
                size="sm"
                spacing={1}
                aria-label="Filter presets by category"
                value={[presetCategory]}
                className="flex-wrap"
                onValueChange={(next) => {
                  const picked = next[0]
                  if (picked === undefined) {
                    return
                  }
                  const matched = ADAPTIVE_BUILDER_PRESET_CATEGORIES.find(
                    (cat) => cat.id === picked,
                  )
                  if (matched !== undefined) {
                    setPresetCategory(matched.id)
                  }
                }}
              >
                {ADAPTIVE_BUILDER_PRESET_CATEGORIES.map((cat) => (
                  <ToggleGroupItem key={cat.id} value={cat.id}>
                    {cat.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              <span className="text-xs text-muted-foreground">
                {BUILDER_CONTAINER_CATALOG.length} containers ·{" "}
                {BUILDER_CONTENT_CATALOG.length} contents
              </span>
            </div>

            <div
              role="group"
              aria-label="Quick presets"
              className="flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0"
            >
              {visiblePresets.map((preset) => (
                <Button
                  key={preset.id}
                  type="button"
                  variant={activePresetId === preset.id ? "default" : "outline"}
                  size="xs"
                  title={preset.summary}
                  className="shrink-0"
                  onClick={() => {
                    handleSelectPreset(preset.id, preset.config)
                  }}
                >
                  {preset.label}
                </Button>
              ))}
            </div>
          </div>
        </div>

        {/* 2-Axis Breakpoints Cascade Matrix (Desktop lg+) & Responsive Cards (< lg) */}
        <section
          aria-labelledby="adaptive-builder-matrix-heading"
          className="rounded-xl border border-border bg-card p-2.5 shadow-2xs"
        >
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-0.5">
            <div className="flex flex-wrap items-baseline gap-2">
              <h2
                id="adaptive-builder-matrix-heading"
                className="text-xs font-semibold text-foreground"
              >
                Breakpoints
              </h2>
              <span className="text-xs text-muted-foreground">
                Solid = override · ↳ = inherited
              </span>
            </div>

            {hasOverlay ? (
              <div className="flex items-center gap-2">
                <Switch
                  id="studio-sync-overlay"
                  size="sm"
                  checked={config.includeOverlaySync}
                  onCheckedChange={handleOverlaySyncChange}
                />
                <Label htmlFor="studio-sync-overlay" className="cursor-pointer">
                  Sync overlay
                </Label>
                <span className="hidden font-mono text-xs text-muted-foreground sm:inline">
                  (useAdaptiveOverlay)
                </span>
              </div>
            ) : null}
          </div>

          {reconcileNotice !== null ? (
            <Alert
              data-testid="adaptive-builder-reconcile-banner"
              className="mb-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 flex-1 text-xs">
                  {reconcileNotice.message}
                </span>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={handleUndoReconcile}
                  >
                    Undo
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label="Dismiss adjustment notice"
                    onClick={() => {
                      setReconcileNotice(null)
                    }}
                  >
                    <XIcon aria-hidden="true" />
                  </Button>
                </div>
              </div>
            </Alert>
          ) : null}

          {/* Desktop Aligned 2-Row Cascade Matrix (lg+) */}
          <div className="hidden lg:grid lg:grid-cols-[4.5rem_repeat(6,minmax(0,1fr))] xl:grid-cols-[5rem_repeat(6,minmax(0,1fr))]">
            {/* Row 0: Breakpoint Headers */}
            <div aria-hidden="true" className="border-b border-border pb-1.5" />
            {BUILDER_BREAKPOINTS.map((bp) => {
              const isCurrent = bp === liveBreakpoint
              return (
                <div
                  key={`header-${bp}`}
                  data-builder-tier={bp}
                  aria-current={isCurrent ? "true" : undefined}
                  className={cn(
                    "flex items-center gap-1.5 rounded-t-md border-t-2 border-b border-b-border px-1.5 py-1.5 transition-colors",
                    isCurrent
                      ? "border-t-primary bg-primary/5"
                      : "border-t-transparent",
                  )}
                >
                  {isCurrent ? (
                    <span
                      aria-hidden="true"
                      className="size-1.5 shrink-0 rounded-full bg-primary"
                    />
                  ) : null}
                  <span className="font-mono text-xs font-semibold text-foreground">
                    {bp}
                  </span>
                  <span className="font-mono text-xs text-muted-foreground">
                    {BREAKPOINT_MIN_WIDTH_PX[bp]}
                  </span>
                  {isCurrent ? (
                    <span className="sr-only"> (active preview)</span>
                  ) : null}
                </div>
              )
            })}

            {/* Row 1: Container Axis */}
            <div className="flex items-center pe-2 pt-2 pb-1 text-xs font-medium text-muted-foreground">
              Container
            </div>
            {BUILDER_BREAKPOINTS.map((bp, idx) => {
              const tier = cascade[bp]
              const lowerTier =
                idx > 0 ? cascade[BUILDER_BREAKPOINTS[idx - 1]!] : null
              const isCurrent = bp === liveBreakpoint
              return (
                <div
                  key={`container-${bp}`}
                  className={cn(
                    "px-1 pt-2 pb-1 transition-colors",
                    isCurrent && "bg-primary/5",
                  )}
                >
                  <ContainerAxisCell
                    bp={bp}
                    tier={tier}
                    lowerTier={lowerTier}
                    includeOverlaySync={config.includeOverlaySync}
                    compact
                    onSelect={handleContainerSelect}
                    onPatch={handleContainerPatch}
                    onResetDefaults={handleContainerResetDefaults}
                    onClear={(targetBp) => {
                      handleContainerSelect(targetBp, INHERIT_VALUE)
                    }}
                  />
                </div>
              )
            })}

            {/* Row 2: Content Axis */}
            <div className="flex items-center pe-2 pt-1 pb-2 text-xs font-medium text-muted-foreground">
              Content
            </div>
            {BUILDER_BREAKPOINTS.map((bp, idx) => {
              const tier = cascade[bp]
              const lowerTier =
                idx > 0 ? cascade[BUILDER_BREAKPOINTS[idx - 1]!] : null
              const isCurrent = bp === liveBreakpoint
              const effectiveMax = getEffectiveBreadcrumbMaxItems(config, bp)
              return (
                <div
                  key={`content-${bp}`}
                  className={cn(
                    "rounded-b-md px-1 pt-1 pb-2 transition-colors",
                    isCurrent && "bg-primary/5",
                  )}
                >
                  <ContentAxisCell
                    bp={bp}
                    tier={tier}
                    lowerTier={lowerTier}
                    effectiveBreadcrumbMaxItems={effectiveMax}
                    compact
                    onSelect={handleContentSelect}
                    onPatch={handleContentPatch}
                    onResetDefaults={handleContentResetDefaults}
                    onClear={(targetBp) => {
                      handleContentSelect(targetBp, INHERIT_VALUE)
                    }}
                  />
                </div>
              )
            })}
          </div>

          {/* Mobile / Tablet Responsive Cards (< lg) */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3 lg:hidden">
            {BUILDER_BREAKPOINTS.map((bp, idx) => {
              const tier = cascade[bp]
              const lowerTier =
                idx > 0 ? cascade[BUILDER_BREAKPOINTS[idx - 1]!] : null
              const isCurrent = bp === liveBreakpoint
              const effectiveMax = getEffectiveBreadcrumbMaxItems(config, bp)
              const tierStatus =
                bp === "base"
                  ? "root"
                  : tier.hasExplicitChange
                    ? "overridden"
                    : "inherited"

              return (
                <div
                  key={`card-${bp}`}
                  aria-current={isCurrent ? "true" : undefined}
                  className={cn(
                    "flex flex-col gap-2 rounded-lg border p-2.5 transition-colors",
                    isCurrent
                      ? "border-primary bg-primary/5 ring-1 ring-primary/20"
                      : tier.hasExplicitChange
                        ? "border-border bg-background"
                        : "border-dashed border-border/80 bg-muted/20",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5">
                      {isCurrent ? (
                        <span
                          aria-hidden="true"
                          className="size-1.5 rounded-full bg-primary"
                        />
                      ) : null}
                      <span className="font-mono text-xs font-semibold text-foreground">
                        {bp}
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {BREAKPOINT_MIN_WIDTH_PX[bp]}
                      </span>
                      {isCurrent ? (
                        <span className="sr-only"> (active preview)</span>
                      ) : null}
                    </span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {tierStatus}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="w-16 shrink-0 text-xs font-medium text-muted-foreground">
                      Container
                    </span>
                    <div className="min-w-0 flex-1">
                      <ContainerAxisCell
                        bp={bp}
                        tier={tier}
                        lowerTier={lowerTier}
                        includeOverlaySync={config.includeOverlaySync}
                        compact={false}
                        onSelect={handleContainerSelect}
                        onPatch={handleContainerPatch}
                        onResetDefaults={handleContainerResetDefaults}
                        onClear={(targetBp) => {
                          handleContainerSelect(targetBp, INHERIT_VALUE)
                        }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="w-16 shrink-0 text-xs font-medium text-muted-foreground">
                      Content
                    </span>
                    <div className="min-w-0 flex-1">
                      <ContentAxisCell
                        bp={bp}
                        tier={tier}
                        lowerTier={lowerTier}
                        effectiveBreadcrumbMaxItems={effectiveMax}
                        compact={false}
                        onSelect={handleContentSelect}
                        onPatch={handleContentPatch}
                        onResetDefaults={handleContentResetDefaults}
                        onClear={(targetBp) => {
                          handleContentSelect(targetBp, INHERIT_VALUE)
                        }}
                      />
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        {/* Real Resizable ComponentPreview Frame */}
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
