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
  DrawerHeader,
  DrawerFooter,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import { useBreakpointValue } from "@/hooks/use-responsive-surface"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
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
import {
  maxListWidth,
  minListWidth,
} from "./adaptive-builder/menus-nav/overflow/policy"
import { groupRecipesBySurface } from "../lib/catalog/recipes"
import { useCopyFeedback } from "../shared/clipboard"
import { useHighlightedCode } from "@/hooks/use-highlighted-code"
import type { Breakpoint } from "@/lib/responsive-config"

import {
  ADAPTIVE_BUILDER_PRESETS,
  BREAKPOINT_MIN_WIDTH_PX,
  BUILDER_BREAKPOINTS,
  BUILDER_CONTAINER_BY_ID,
  STUDIO_LAYOUTS,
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
  createStudioContent,
  isBuilderContainerId,
  isStudioContentId,
  studioContentLabel,
  getGroupedContainersForContent,
  getStudioPreset,
  reconcileContainerEdit,
  reconcileContentEdit,
  resolveBuilderCascade,
  type AdaptiveBuilderConfig,
  type BuilderContainerAssignment,
  type StudioLayoutId,
  type GroupedBuilderContainers,
  type BuilderContentAssignment,
  type ResolvedBuilderTier,
} from "./adaptive-builder/adaptive-builder-model"
import {
  ContainerSettingsPopover,
  ContentSettingsPopover,
} from "./adaptive-builder/adaptive-builder-settings-popover"
import { generateStudioRecipe } from "./adaptive-builder/codegen/recipe"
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

const RECIPE_GROUPS = groupRecipesBySurface(ADAPTIVE_BUILDER_PRESETS)

const CONTENT_GROUPS = BUILDER_CONTENT_CATEGORIES.map((category) => ({
  ...category,
  items: BUILDER_CONTENT_CATALOG.filter(
    (item) => item.category === category.id,
  ),
}))

const LAYOUT_IDS = Object.keys(STUDIO_LAYOUTS) as StudioLayoutId[]

interface ReconcileNoticeState {
  readonly message: string
  readonly previousConfig: AdaptiveBuilderConfig
}

interface SurfaceControlProps {
  readonly bp: Breakpoint
  readonly grouped: GroupedBuilderContainers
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

function SurfaceControl({
  grouped,
  bp,
  tier,
  lowerTier,
  includeOverlaySync,
  onSelect,
  onPatch,
  onResetDefaults,
  onClear,
}: SurfaceControlProps) {
  const { value: container, isExplicit, sourceBreakpoint } = tier.container
  const content = tier.effectivePair?.content
  const containerMeta = BUILDER_CONTAINER_BY_ID[container.id]
  const canClear = isExplicit && bp !== "base"
  const lowerSourceBp = lowerTier?.container.sourceBreakpoint ?? "base"
  const lowerLabel =
    lowerTier !== null
      ? BUILDER_CONTAINER_BY_ID[lowerTier.container.value.id].shortLabel
      : containerMeta.shortLabel

  const triggerText = containerMeta.shortLabel

  const triggerAriaLabel = isExplicit
    ? `Surface at ${bp}: ${containerMeta.label}`
    : `Surface at ${bp}: inherited from ${sourceBreakpoint} (${containerMeta.label})`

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
      <ButtonGroup aria-label={`Surface controls at ${bp}`} className="w-full">
        <Select
          value={isExplicit ? container.id : INHERIT_VALUE}
          onValueChange={(nextValue) => {
            onSelect(bp, nextValue)
          }}
        >
          <SelectTrigger
            size="sm"
            id={`studio-surface-${bp}`}
            aria-label={triggerAriaLabel}
            title={triggerTitle}
            data-inherited={isExplicit ? undefined : ""}
            className="min-h-10 min-w-0 flex-1 lg:min-h-8"
          >
            <SelectValue>
              <span className="truncate">{triggerText}</span>
            </SelectValue>
          </SelectTrigger>
          <SelectContent
            align="start"
            alignItemWithTrigger={false}
            className="w-auto max-w-(--available-width) min-w-60"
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
              <SelectLabel>Recommended</SelectLabel>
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
          </SelectContent>
        </Select>

        {content && containerHasSettings(container.id, content.id) ? (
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
            aria-label={`Clear surface override at ${bp} and inherit from ${lowerSourceBp}`}
            title={`Clear surface override (inherit from ${lowerSourceBp})`}
            className="min-h-10 shrink-0 lg:min-h-8"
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

  const grouped = getGroupedContainersForContent(config.content.id)
  const contentLabel = studioContentLabel(config.content.id)
  const settings = Object.values(cascade).find(
    ({ effectivePair: pair }) =>
      pair && contentHasSettings(pair.content.id, pair.container.id),
  )?.effectivePair
  const navigationOverflow =
    config.overflowWidth !== undefined && config.content.id === "nav-list"
  const isOriginal =
    config.overflowWidth === preset.config.overflowWidth &&
    config.surfaces === preset.config.surfaces &&
    config.content === preset.config.content &&
    config.includeOverlaySync === preset.config.includeOverlaySync

  const handleContainerSelect = (bp: Breakpoint, value: string | null) => {
    if (
      value === null ||
      (value !== INHERIT_VALUE && !isBuilderContainerId(value))
    )
      return
    setReconcileNotice(null)
    setConfig((prev) =>
      reconcileContainerEdit(prev, bp, value === INHERIT_VALUE ? null : value),
    )
  }

  const handleContentSelect = (value: string | null) => {
    if (!value || !isStudioContentId(value)) return
    const result = reconcileContentEdit(config, value)
    setReconcileNotice(
      result.notice ? { message: result.notice, previousConfig: config } : null,
    )
    setConfig(result.config)
  }

  const handleContainerPatch = (
    bp: Breakpoint,
    patch?: Partial<BuilderContainerAssignment>,
  ) => {
    setReconcileNotice(null)
    setConfig((prev) => {
      const pair = resolveBuilderCascade(prev)[bp].effectivePair
      if (!pair) return prev
      const surface = patch
        ? { ...pair.container, ...patch }
        : createDefaultContainer(pair.container.id, pair.content.id)
      return { ...prev, surfaces: { ...prev.surfaces, [bp]: surface } }
    })
  }

  const handleContentPatch = (
    patch?: Partial<Omit<BuilderContentAssignment, "id">>,
  ) => {
    setReconcileNotice(null)
    setConfig((prev) => ({
      ...prev,
      content: patch
        ? { ...prev.content, ...patch }
        : createStudioContent(prev.content.id),
    }))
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

  const inlineInspector = useBreakpointValue({ base: false, lg: true })
  const notice =
    reconcileNotice !== null ? (
      <Alert data-testid="adaptive-builder-reconcile-banner" className="block">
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
  const composition = (
    <FieldGroup className="min-w-0">
      <Field className="min-w-0">
        <h2>
          <FieldLabel htmlFor="studio-content">Content</FieldLabel>
        </h2>
        <ButtonGroup aria-label="Content controls" className="w-full">
          <Select value={config.content.id} onValueChange={handleContentSelect}>
            <SelectTrigger
              id="studio-content"
              aria-label={`Content, ${contentLabel}`}
              className="min-h-10 min-w-0 flex-1 lg:min-h-8"
            >
              <SelectValue>
                <span className="truncate">{contentLabel}</span>
              </SelectValue>
            </SelectTrigger>
            <SelectContent
              align="start"
              alignItemWithTrigger={false}
              className="w-auto max-w-(--available-width) min-w-(--anchor-width)"
            >
              {CONTENT_GROUPS.map((group, index) => (
                <Fragment key={group.id}>
                  {index > 0 && <SelectSeparator />}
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
              <SelectSeparator />
              <SelectGroup>
                <SelectLabel>Adaptive layouts</SelectLabel>
                {LAYOUT_IDS.map((id) => (
                  <SelectItem key={id} value={id}>
                    {studioContentLabel(id)}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          {settings && (
            <ContentSettingsPopover
              content={settings.content}
              onPatch={handleContentPatch}
              onResetDefaults={() => handleContentPatch()}
            />
          )}
        </ButtonGroup>
      </Field>
      {notice}
      {/* Reset the Select item lists when a content change removes an option.
          Otherwise a previously opened Select can restore its initial value. */}
      <div key={config.content.id} className="flex min-w-0 flex-col gap-2">
        <h2 className="text-sm font-medium">Surface by breakpoint</h2>
        {BUILDER_BREAKPOINTS.map((bp, index) => {
          const active = bp === liveBreakpoint
          return (
            <Field
              key={bp}
              orientation="horizontal"
              aria-current={active ? "true" : undefined}
              className="grid min-w-0 grid-cols-[5.5rem_minmax(0,1fr)] items-center"
            >
              <FieldLabel
                htmlFor={`studio-surface-${bp}`}
                className="w-full justify-between"
              >
                <span
                  className={cn(
                    "font-mono text-xs font-medium",
                    active &&
                      "-mx-1 rounded bg-primary px-1 py-0.5 text-primary-foreground",
                  )}
                >
                  {bp}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {BREAKPOINT_MIN_WIDTH_PX[bp]} px
                </span>
              </FieldLabel>
              <SurfaceControl
                bp={bp}
                grouped={grouped}
                tier={cascade[bp]}
                lowerTier={
                  index > 0 ? cascade[BUILDER_BREAKPOINTS[index - 1]!] : null
                }
                includeOverlaySync={config.includeOverlaySync}
                onSelect={handleContainerSelect}
                onPatch={handleContainerPatch}
                onResetDefaults={handleContainerPatch}
                onClear={(target) =>
                  handleContainerSelect(target, INHERIT_VALUE)
                }
              />
            </Field>
          )
        })}
        <FieldDescription>
          Dashed fields inherit the surface above.
        </FieldDescription>
      </div>
    </FieldGroup>
  )
  const inspector = (
    <div className="flex min-w-0 flex-col gap-5">
      {config.overflowWidth === undefined ? (
        composition
      ) : (
        <>
          <Field>
            <FieldLabel htmlFor="studio-list-width" className="justify-between">
              List width{" "}
              <span className="tabular-nums">{config.overflowWidth} px</span>
            </FieldLabel>
            <input
              aria-describedby="studio-width-help"
              type="range"
              id="studio-list-width"
              aria-label="List width"
              className="h-6 w-full cursor-pointer accent-primary"
              min={minListWidth(config.content.id)}
              max={maxListWidth}
              value={config.overflowWidth}
              onChange={(event) => {
                const overflowWidth = event.currentTarget.valueAsNumber
                setConfig((prev) => ({ ...prev, overflowWidth }))
              }}
            />
            <FieldDescription id="studio-width-help">
              Limit the row width at every Breakpoint. Use the preview toolbar
              to resize the viewport.
            </FieldDescription>
          </Field>
          <FieldGroup>
            <h2 className="text-sm font-medium">Overflow Surface</h2>
            {BUILDER_BREAKPOINTS.map((bp, index) => {
              const lowerTier =
                index > 0 ? cascade[BUILDER_BREAKPOINTS[index - 1]!] : null
              const current = config.surfaces[bp]?.id ?? INHERIT_VALUE
              const inherit =
                lowerTier?.container.value.id === "drawer"
                  ? "Drawer"
                  : "Dropdown Menu"
              const options = {
                ...(bp === "base"
                  ? {}
                  : { [INHERIT_VALUE]: `Inherit · ${inherit}` }),
                "dropdown-menu": "Dropdown Menu",
                drawer: "Drawer",
              }
              return (
                <Field
                  key={bp}
                  orientation="horizontal"
                  className="grid grid-cols-[3rem_minmax(0,1fr)]"
                >
                  <FieldLabel htmlFor={`studio-overflow-${bp}`}>
                    {bp}
                  </FieldLabel>
                  <Select
                    value={current}
                    items={options}
                    onValueChange={(id) => {
                      if (!id) return
                      setConfig((prev) => {
                        const surfaces = { ...prev.surfaces }
                        if (id === "drawer" || id === "dropdown-menu")
                          surfaces[bp] = { id }
                        else if (id === INHERIT_VALUE && bp !== "base")
                          delete surfaces[bp]
                        return { ...prev, surfaces }
                      })
                    }}
                  >
                    <SelectTrigger
                      id={`studio-overflow-${bp}`}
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
                </Field>
              )
            })}
          </FieldGroup>
          <FieldDescription>
            {hasOverlay
              ? "Choose Dropdown Menu at base and inherit it everywhere for a standalone install."
              : "Standalone dropdown. Choose Drawer at any Breakpoint to include the adaptive panel."}
          </FieldDescription>
        </>
      )}
      {config.overflowWidth === undefined && hasOverlay && (
        <Field orientation="horizontal">
          <FieldContent>
            <FieldLabel htmlFor="studio-sync-overlay">Sync overlay</FieldLabel>
            <FieldDescription id="studio-sync-help">
              {syncOverlay
                ? "Keep the current interaction open across widths."
                : "Reopen after resizing to another Surface. Only saved choices carry over."}
            </FieldDescription>
          </FieldContent>
          <Switch
            id="studio-sync-overlay"
            aria-describedby="studio-sync-help"
            checked={config.includeOverlaySync}
            onCheckedChange={handleOverlaySyncChange}
          />
        </Field>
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
                  <DialogTitle>
                    {isOriginal ? preset.label : contentLabel}
                  </DialogTitle>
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
                      The picker requires <code>@shadcn-extended/time</code>.{" "}
                      <a
                        className="font-medium text-foreground underline underline-offset-4"
                        href="/docs/guides/installation#standalone-shadcn-extendedtime-package"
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
              <span className="text-muted-foreground">Recipe</span>
              <SelectValue className="min-w-0">
                <span className="truncate">{preset.label}</span>
              </SelectValue>
            </SelectTrigger>
            <SelectContent
              align="start"
              alignItemWithTrigger={false}
              className="w-auto max-w-(--available-width) min-w-(--anchor-width)"
            >
              {RECIPE_GROUPS.map(({ surface, entries }) => (
                <SelectGroup key={surface}>
                  <SelectLabel>{surface}</SelectLabel>
                  {entries.map((item) => (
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
                Edit composition
              </DrawerTrigger>
              <DrawerContent className="max-h-[92dvh]">
                <DrawerHeader className="mb-3">
                  <DrawerTitle>Edit composition</DrawerTitle>
                </DrawerHeader>
                <div className="mb-3 min-h-0 overflow-y-auto overscroll-contain px-4 pb-1">
                  {inspector}
                </div>
                <DrawerFooter>
                  <DrawerClose render={<Button className="min-h-10" />}>
                    Done
                  </DrawerClose>
                </DrawerFooter>
              </DrawerContent>
            </Drawer>
          )}
          <p className="col-span-full max-w-prose text-sm text-foreground/75">
            {isOriginal
              ? preset.summary
              : "Custom settings. Reset restores this starting recipe."}
          </p>
        </div>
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
              {inspector}
            </section>
          )}
        </div>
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
