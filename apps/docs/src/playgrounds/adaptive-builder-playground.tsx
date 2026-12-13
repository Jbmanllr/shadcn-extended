"use client"

import { Fragment, useMemo, useState, type ReactNode } from "react"
import { cn } from "cn"
import {
  ArrowLeftIcon,
  CheckIcon,
  CopyIcon,
  RotateCcwIcon,
  CodeIcon,
  XIcon,
} from "lucide-react"

import { Alert } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ButtonGroup } from "@/components/ui/button-group"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import { useBreakpointValue } from "@/hooks/use-responsive-surface"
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
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import {
  defaultStudioPreset,
  isStudioPresetId,
  type StudioPresetId,
} from "../lib/studio-presets"
import { useCopyFeedback } from "../families/clipboard"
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
  getEffectiveBreadcrumbMaxItems,
  getGroupedContainersForContent,
  getStudioPreset,
  reconcileContainerEdit,
  reconcileContentEdit,
  resolveBuilderCascade,
  type AdaptiveBuilderConfig,
  type BuilderContainerAssignment,
  type BuilderContainerId,
  type BuilderContentAssignment,
  type BuilderContentId,
  type ResolvedBuilderTier,
} from "./adaptive-builder/adaptive-builder-model"
import { generateStudioRecipe } from "./adaptive-builder/adaptive-builder-codegen"
import {
  ContainerSettingsPopover,
  ContentSettingsPopover,
} from "./adaptive-builder/adaptive-builder-settings-popover"
import {
  maxListWidth,
  minListWidth,
} from "./adaptive-builder/menus-nav/overflow/policy"
import { AdaptiveBuilderStage } from "./adaptive-builder/adaptive-builder-stage"

export interface AdaptiveBuilderPreviewSlotProps {
  readonly compact: boolean
  readonly config: AdaptiveBuilderConfig
  readonly onActiveBreakpointChange: (bp: Breakpoint) => void
}

export interface AdaptiveBuilderPlaygroundProps {
  readonly initialPresetId?: StudioPresetId
  readonly unavailablePreset?: boolean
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
  nextContainer: BuilderContainerAssignment | null,
): AdaptiveBuilderConfig {
  if (bp === "base") {
    if (!nextContainer) return prev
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

function AxisLabel({
  label,
  axis,
}: {
  readonly label: string
  readonly axis:
    ResolvedBuilderTier["container"] | ResolvedBuilderTier["content"]
}) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-1">
      <span className="text-sm font-medium">{label}</span>
      <span className="text-xs text-foreground/75">
        {axis.isExplicit
          ? axis.sourceBreakpoint === "base"
            ? "Base value"
            : `Override at ${axis.sourceBreakpoint}`
          : `Inherited from ${axis.sourceBreakpoint}`}
      </span>
    </div>
  )
}

interface ReconcileNoticeState {
  readonly message: string
  readonly previousConfig: AdaptiveBuilderConfig
}

interface ContainerAxisCellProps {
  readonly bp: Breakpoint
  readonly tier: ResolvedBuilderTier
  readonly lowerTier: ResolvedBuilderTier | null
  readonly includeOverlaySync: boolean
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

  const triggerText = containerMeta.shortLabel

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
          "**:data-[inherited]:border-dashed **:data-[inherited]:bg-muted/20",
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
              <span className="truncate">{triggerText}</span>
            </SelectValue>
          </SelectTrigger>
          <SelectContent
            align="start"
            alignItemWithTrigger={false}
            className="w-auto min-w-60"
          >
            {bp !== "base" ? (
              <>
                <SelectGroup>
                  <SelectItem value={INHERIT_VALUE}>
                    ↳ Inherit from {lowerSourceBp} ({lowerLabel})
                  </SelectItem>
                </SelectGroup>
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
                  <SelectLabel>Requires different Content</SelectLabel>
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

  const triggerText = contentMeta.shortLabel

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
        !isExplicit &&
          "**:data-[inherited]:border-dashed **:data-[inherited]:bg-muted/20",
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
            data-inherited={!isExplicit ? "" : undefined}
            className="min-w-0 flex-1"
          >
            <SelectValue>
              <span className="truncate">{triggerText}</span>
            </SelectValue>
          </SelectTrigger>
          <SelectContent
            align="start"
            alignItemWithTrigger={false}
            className="w-auto min-w-56"
          >
            {bp !== "base" ? (
              <>
                <SelectGroup>
                  <SelectItem value={INHERIT_VALUE}>
                    ↳ Inherit from {lowerSourceBp} ({lowerLabel})
                  </SelectItem>
                </SelectGroup>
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
  initialPresetId = defaultStudioPreset,
  unavailablePreset = false,
  onBackToShowcase,
  backLabel = "Back to Playgrounds",
  asMain = true,
  renderPreview,
}: AdaptiveBuilderPlaygroundProps) {
  const [preset, setPreset] = useState(() => getStudioPreset(initialPresetId))
  const [config, setConfig] = useState<AdaptiveBuilderConfig>(() => ({
    ...preset.config,
    sessionNonce: 1,
  }))
  const [showFallback, setShowFallback] = useState(unavailablePreset)
  const [liveBreakpoint, setLiveBreakpoint] = useState<Breakpoint>("base")
  const [pinnedBreakpoint, setPinnedBreakpoint] = useState<Breakpoint | null>(
    null,
  )
  const editedBreakpoint = pinnedBreakpoint ?? liveBreakpoint
  const [reconcileNotice, setReconcileNotice] =
    useState<ReconcileNoticeState | null>(null)

  const cascade = useMemo(() => resolveBuilderCascade(config), [config])
  const {
    code: generatedCode,
    installCommand,
    requiresTimePackage,
  } = useMemo(
    () => generateStudioRecipe(config, formatRegistryTarget),
    [config, formatRegistryTarget],
  )

  const hasOverlay = configUsesOverlay(config)
  const syncOverlay = hasOverlay && config.includeOverlaySync
  const useDrilldownFlow = configUsesDrilldown(config)
  const useStagedFlow = configUsesStagedValue(config)
  const hasSelection = configUsesSelection(config)
  const usesBreadcrumbCollapse = configUsesBreadcrumbCollapse(config)
  const navigationOverflow =
    config.overflowWidth !== undefined &&
    config.tiers.base.content.id === "nav-list"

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
    setReconcileNotice(
      result.notice !== null
        ? {
            message: result.notice,
            previousConfig: config,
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
    setReconcileNotice(
      result.notice !== null
        ? {
            message: result.notice,
            previousConfig: config,
          }
        : null,
    )
  }

  const handleContainerPatch = (
    bp: Breakpoint,
    patch: Partial<BuilderContainerAssignment>,
  ) => {
    setReconcileNotice(null)
    setConfig((prev) => {
      const resolved = resolveBuilderCascade(prev)[bp].container.value
      return updateTierContainer(prev, bp, { ...resolved, ...patch })
    })
  }

  const handleContainerResetDefaults = (bp: Breakpoint) => {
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
    setReconcileNotice(null)
    setConfig((prev) => {
      const resolved = resolveBuilderCascade(prev)[bp].content.value
      return updateTierContent(prev, bp, { ...resolved, ...patch })
    })
  }

  const handleContentResetDefaults = (bp: Breakpoint) => {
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
    setReconcileNotice(null)
    setConfig((prev) => ({
      ...prev,
      includeOverlaySync: checked,
    }))
  }

  const handleSelectPreset = (id: StudioPresetId) => {
    const next = getStudioPreset(id)
    setConfig((prev) => ({
      ...next.config,
      sessionNonce: (prev.sessionNonce ?? 0) + 1,
    }))
    setPinnedBreakpoint(null)
    setPreset(next)
    setShowFallback(false)
    setReconcileNotice(null)
  }

  const handleUndoReconcile = () => {
    if (reconcileNotice === null) {
      return
    }
    setConfig(reconcileNotice.previousConfig)
    setReconcileNotice(null)
  }

  const renderTier = (bp: Breakpoint) => {
    const index = BUILDER_BREAKPOINTS.indexOf(bp)
    const tier = cascade[bp]
    const lowerTier =
      index > 0 ? cascade[BUILDER_BREAKPOINTS[index - 1]!] : null
    if (config.overflowWidth !== undefined) {
      const current = config.tiers[bp].container?.id ?? INHERIT_VALUE
      const inherit =
        lowerTier?.container.value.id === "drawer" ? "Drawer" : "Dropdown Menu"
      const options = {
        ...(bp === "base" ? {} : { [INHERIT_VALUE]: `Inherit · ${inherit}` }),
        "dropdown-menu": "Dropdown Menu",
        drawer: "Drawer",
      }
      return (
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">Overflow Surface</span>
          <Select
            value={current}
            items={options}
            onValueChange={(id) => {
              if (id === "drawer" || id === "dropdown-menu")
                setConfig((prev) => updateTierContainer(prev, bp, { id }))
              else if (id === INHERIT_VALUE)
                setConfig((prev) => updateTierContainer(prev, bp, null))
            }}
          >
            <SelectTrigger
              aria-label={`Overflow Surface at ${bp}`}
              className="w-full"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false}>
              <SelectGroup>
                {Object.entries(options).map(([id, label]) => (
                  <SelectItem key={id} value={id}>
                    {label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
      )
    }
    return (
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <AxisLabel label="Container" axis={tier.container} />
          <ContainerAxisCell
            bp={bp}
            tier={tier}
            lowerTier={lowerTier}
            includeOverlaySync={config.includeOverlaySync}
            onSelect={handleContainerSelect}
            onPatch={handleContainerPatch}
            onResetDefaults={handleContainerResetDefaults}
            onClear={(targetBp) =>
              handleContainerSelect(targetBp, INHERIT_VALUE)
            }
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <AxisLabel label="Content" axis={tier.content} />
          {tier.effectivePair === null && (
            <p className="text-xs text-foreground/75">
              Hidden here. Wider Breakpoints can still inherit this Content.
            </p>
          )}
          <ContentAxisCell
            bp={bp}
            tier={tier}
            lowerTier={lowerTier}
            effectiveBreadcrumbMaxItems={getEffectiveBreadcrumbMaxItems(
              config,
              bp,
            )}
            onSelect={handleContentSelect}
            onPatch={handleContentPatch}
            onResetDefaults={handleContentResetDefaults}
            onClear={(targetBp) => handleContentSelect(targetBp, INHERIT_VALUE)}
          />
        </div>
      </div>
    )
  }

  const inlineInspector = useBreakpointValue({ base: false, lg: true })
  const notice =
    reconcileNotice !== null ? (
      <Alert data-testid="adaptive-builder-reconcile-banner" className="mb-2">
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
    ) : null
  const inspector = (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-2">
        {" "}
        <Select
          value={pinnedBreakpoint ?? "preview"}
          onValueChange={(id) => {
            if (id === "preview") setPinnedBreakpoint(null)
            else {
              const bp = BUILDER_BREAKPOINTS.find((value) => value === id)
              if (bp) setPinnedBreakpoint(bp)
            }
          }}
        >
          <SelectTrigger
            aria-label={`Edit Breakpoint, ${pinnedBreakpoint ?? "follow preview"}`}
            className="w-full"
          >
            <SelectValue>
              {pinnedBreakpoint
                ? `${editedBreakpoint} · ${BREAKPOINT_MIN_WIDTH_PX[editedBreakpoint]} px and up`
                : "Follow preview"}
            </SelectValue>
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false}>
            <SelectGroup>
              <SelectItem value="preview">Follow preview</SelectItem>
              {BUILDER_BREAKPOINTS.map((bp) => (
                <SelectItem key={bp} value={bp}>
                  {bp} · {BREAKPOINT_MIN_WIDTH_PX[bp]} px and up
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        {editedBreakpoint !== liveBreakpoint && (
          <p className="text-sm text-foreground/75">
            Previewing {liveBreakpoint}
          </p>
        )}
      </div>
      {config.overflowWidth !== undefined && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="studio-list-width" className="justify-between">
            List width{" "}
            <span className="tabular-nums">{config.overflowWidth} px</span>
          </Label>
          <input
            type="range"
            id="studio-list-width"
            aria-label="List width"
            className="h-6 w-full cursor-pointer accent-primary"
            min={minListWidth(config.tiers.base.content.id)}
            max={maxListWidth}
            value={config.overflowWidth}
            onChange={(event) => {
              const overflowWidth = event.currentTarget.valueAsNumber
              setConfig((prev) => ({ ...prev, overflowWidth }))
            }}
          />
          <p className="text-sm text-foreground/75">
            Limit the row width at every Breakpoint. Use the preview toolbar to
            resize the viewport.
          </p>
        </div>
      )}
      {renderTier(editedBreakpoint)}
      {notice}
      {config.overflowWidth !== undefined && (
        <p className="text-sm text-foreground/75">
          {hasOverlay
            ? "Choose Dropdown Menu at base and inherit it everywhere for a standalone install."
            : "Standalone dropdown. Choose Drawer at any Breakpoint to include the adaptive panel."}
        </p>
      )}
      {config.overflowWidth === undefined && hasOverlay && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="studio-sync-overlay">Sync overlay</Label>
            <Switch
              id="studio-sync-overlay"
              aria-describedby="studio-sync-help"
              checked={config.includeOverlaySync}
              onCheckedChange={handleOverlaySyncChange}
            />
          </div>
          <p id="studio-sync-help" className="text-sm text-foreground/75">
            {syncOverlay
              ? "Keep the current interaction open across widths."
              : "Reopen after resizing to another Surface. Only saved choices carry over."}
          </p>
        </div>
      )}
      <details>
        <summary className="cursor-pointer text-sm font-medium">
          Hook diagnostics
        </summary>
        <div className="flex flex-wrap gap-2 py-2">
          {navigationOverflow && (
            <Badge variant="secondary">useNavigationMenuOverflow()</Badge>
          )}
          {navigationOverflow && syncOverlay && (
            <Badge variant="secondary">useNavListOverflow()</Badge>
          )}
          {!syncOverlay &&
            !navigationOverflow &&
            !useDrilldownFlow &&
            !useStagedFlow &&
            !hasSelection &&
            !usesBreadcrumbCollapse && (
              <span className="text-sm">No shared state hooks</span>
            )}
          {syncOverlay && (
            <Badge variant="secondary">useAdaptiveOverlay()</Badge>
          )}
          {usesBreadcrumbCollapse && (
            <Badge variant="secondary">useBreadcrumbCollapse()</Badge>
          )}
          {useDrilldownFlow && (
            <Badge variant="secondary">useDrilldown()</Badge>
          )}
          {useStagedFlow && <Badge variant="secondary">useStagedValue()</Badge>}
          {hasSelection && (
            <Badge variant="secondary">useAdaptiveSelection()</Badge>
          )}
        </div>
      </details>
    </div>
  )
  const Wrapper = asMain ? "main" : "div"
  return (
    <Wrapper
      data-testid="adaptive-builder-playground-root"
      className="min-w-0 bg-background text-foreground"
    >
      <div className="mx-auto flex max-w-[96rem] flex-col gap-4 px-3 py-4 sm:px-6 lg:gap-6 lg:py-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {onBackToShowcase && (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={backLabel}
                onClick={onBackToShowcase}
              >
                <ArrowLeftIcon aria-hidden="true" />
              </Button>
            )}
            <h1 className="text-lg font-semibold tracking-tight sm:text-xl">
              Adaptive Composer Studio
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => handleSelectPreset(preset.id)}
            >
              <RotateCcwIcon aria-hidden="true" data-icon="inline-start" />{" "}
              Reset
            </Button>
            <Dialog>
              <DialogTrigger render={<Button size="sm" variant="outline" />}>
                <CodeIcon aria-hidden="true" data-icon="inline-start" /> View
                code
              </DialogTrigger>
              <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
                <DialogHeader>
                  <DialogTitle>{preset.label}</DialogTitle>
                  <DialogDescription>
                    Install the dependencies, then paste the editable TSX into a
                    local file.
                  </DialogDescription>
                </DialogHeader>
                <div className="flex min-w-0 flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-medium">
                      Install dependencies
                    </h3>
                    <StudioCopyButton target="command" value={installCommand} />
                  </div>
                  {requiresTimePackage && (
                    <p className="text-sm text-muted-foreground">
                      The picker requires <code>@systheme/time</code>.{" "}
                      <a
                        className="font-medium text-foreground underline underline-offset-4"
                        href="/docs/guides/installation#standalone-systhemetime-package"
                      >
                        Configure the local package
                      </a>{" "}
                      before running the command during the preview.
                    </p>
                  )}
                  <code
                    className="rounded-md bg-muted p-3 font-mono text-xs wrap-anywhere"
                    data-testid="adaptive-builder-install-cmd"
                  >
                    {installCommand}
                  </code>
                </div>
                <div className="flex min-w-0 flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-medium">Recipe TSX</h3>
                    <StudioCopyButton target="recipe" value={generatedCode} />
                  </div>
                  <RecipeSource code={generatedCode} />
                </div>
              </DialogContent>
            </Dialog>
            <StudioCopyButton target="recipe" value={generatedCode} primary />
          </div>
        </div>
        {showFallback && (
          <Alert>
            This recipe is unavailable. Studio opened {preset.label} instead.
          </Alert>
        )}
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 lg:flex lg:gap-4">
          <Select
            value={preset.id}
            onValueChange={(id) => {
              if (id && isStudioPresetId(id)) handleSelectPreset(id)
            }}
          >
            <SelectTrigger
              aria-label={`Starting recipe, ${preset.label}`}
              className="w-full min-w-0 lg:w-auto lg:max-w-full"
            >
              <SelectValue>
                <span className="truncate">{preset.label}</span>
              </SelectValue>
            </SelectTrigger>
            <SelectContent
              align="start"
              alignItemWithTrigger={false}
              className="w-auto max-w-(--available-width) min-w-(--anchor-width)"
            >
              {ADAPTIVE_BUILDER_PRESET_CATEGORIES.map((group) => (
                <SelectGroup key={group.id}>
                  <SelectLabel>{group.label}</SelectLabel>
                  {ADAPTIVE_BUILDER_PRESETS.filter(
                    (item) => item.category === group.id,
                  ).map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
          {!inlineInspector && (
            <Drawer showSwipeHandle>
              <DrawerTrigger render={<Button variant="outline" />}>
                Edit {editedBreakpoint}
              </DrawerTrigger>
              <DrawerContent className="max-h-[92dvh]">
                <div className="flex items-center justify-between gap-3 p-4 pt-2">
                  <DrawerTitle>Editing {editedBreakpoint}</DrawerTitle>
                  <DrawerClose render={<Button size="sm" />}>Done</DrawerClose>
                </div>
                <div className="overflow-y-auto overscroll-contain px-4 pb-6">
                  {inspector}
                </div>
              </DrawerContent>
            </Drawer>
          )}
          <p className="col-span-full max-w-prose text-sm text-foreground/75">
            {config.overflowWidth === preset.config.overflowWidth &&
            config.tiers === preset.config.tiers &&
            config.includeOverlaySync === preset.config.includeOverlaySync
              ? preset.summary
              : "Custom settings. Reset restores this starting recipe."}
          </p>
        </div>
        {!inlineInspector && notice}
        <div className="grid min-w-0 grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-6">
          <section aria-label="Live adaptive preview" className="min-w-0">
            {renderPreview ? (
              renderPreview({
                compact: !inlineInspector,
                config,
                onActiveBreakpointChange: setLiveBreakpoint,
              })
            ) : (
              <AdaptiveBuilderStage
                config={config}
                simulationMode="simulated"
                simulatedBreakpoint={liveBreakpoint}
              />
            )}
          </section>
          {inlineInspector && (
            <section
              aria-label="Inspector"
              className="flex min-w-0 flex-col gap-3"
            >
              <h2 className="text-base font-semibold">
                Editing {editedBreakpoint}
              </h2>
              {inspector}
            </section>
          )}
        </div>
        <details className="border-t pt-4">
          <summary className="cursor-pointer text-sm font-medium">
            Compare all Breakpoints
          </summary>
          <p className="py-2 text-sm text-foreground/75">
            {config.overflowWidth !== undefined
              ? "Each Surface applies until the next override."
              : `${BUILDER_CONTAINER_CATALOG.length} containers · ${BUILDER_CONTENT_CATALOG.length} contents`}
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {BUILDER_BREAKPOINTS.map((bp) => (
              <section
                key={bp}
                aria-label={`Compare ${bp}`}
                aria-current={bp === liveBreakpoint ? "true" : undefined}
                className="flex min-w-0 flex-col gap-2 border-t pt-3"
              >
                <h3 className="text-sm font-semibold">
                  {bp} · {BREAKPOINT_MIN_WIDTH_PX[bp]}{" "}
                  {bp === liveBreakpoint && "(preview)"}
                </h3>
                {renderTier(bp)}
              </section>
            ))}
          </div>
        </details>
      </div>
    </Wrapper>
  )
}

function StudioCopyButton({
  target,
  value,
  primary = false,
}: {
  readonly target: "command" | "recipe"
  readonly value: string
  readonly primary?: boolean
}) {
  const { copy, copiedValue } = useCopyFeedback()
  const [failedValue, setFailedValue] = useState<string | null>(null)
  const [announcement, setAnnouncement] = useState(0)
  const failed = failedValue === value
  const copied = !failed && copiedValue === value
  const Icon = copied ? CheckIcon : CopyIcon
  return (
    <>
      <Button
        size="sm"
        variant={target === "command" ? "outline" : "default"}
        onClick={async () => {
          const success = await copy(value)
          setFailedValue(success ? null : value)
          // A new outcome already inserts a message. Refresh only repeats.
          if (success ? copied : failed)
            setAnnouncement((previous) => previous + 1)
        }}
      >
        {primary && <Icon aria-hidden="true" data-icon="inline-start" />}
        {copied ? `Copied ${target}` : `Copy ${target}`}
      </Button>
      <span role="status" className="sr-only">
        {copied && (
          <span key={announcement}>Copied {target} to clipboard.</span>
        )}
      </span>
      {failed && (
        <p role="alert" className="basis-full text-sm text-destructive">
          <span key={announcement}>
            Couldn’t copy the {target}.{" "}
            {primary
              ? "Open View code to select the text and copy it manually."
              : "Select the text and copy it manually."}
          </span>
        </p>
      )}
    </>
  )
}

function RecipeSource({ code }: { readonly code: string }) {
  const lines = useHighlightedCode(code, "tsx")
  return (
    <pre
      data-testid="adaptive-builder-code-output"
      tabIndex={0}
      className="max-h-[45dvh] overflow-auto rounded-md border p-4 font-mono text-xs leading-relaxed"
    >
      <code>
        {lines.length > 0
          ? lines.map((line, idx) => (
              <Fragment key={idx}>
                {idx > 0 && "\n"}
                {line}
              </Fragment>
            ))
          : code}
      </code>
    </pre>
  )
}
