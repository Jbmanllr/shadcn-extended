"use client"

import { useId } from "react"
import { RotateCcwIcon, SlidersHorizontalIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { Breakpoint } from "@/lib/responsive-config"
import type { EdgeDirection } from "@/lib/responsive-engine"

import {
  BUILDER_CONTAINER_BY_ID,
  BUILDER_CONTENT_BY_ID,
  containerHasSettings,
  containerSupportsFooterClose,
  isContainerCustomized,
  isContentCustomized,
  isNativeMenuContainer,
  pairSupportsStaged,
  summarizeContainerSettings,
  summarizeContentSettings,
  type BuilderActionBarAnchor,
  type BuilderActionBarPosition,
  type BuilderContainerAssignment,
  type BuilderContainerId,
  type BuilderContentAssignment,
  type BuilderContentId,
  type BuilderMenuSubMode,
  type BuilderNavMode,
  type BuilderPopoverAlign,
  type BuilderTabsOrientation,
} from "./adaptive-builder-model"

interface ToggleOption<TValue extends string> {
  readonly value: TValue
  readonly label: string
}

const EDGE_OPTIONS: readonly ToggleOption<EdgeDirection>[] = [
  { value: "bottom", label: "Bottom" },
  { value: "right", label: "Right" },
  { value: "left", label: "Left" },
  { value: "top", label: "Top" },
]

const SCROLL_EDGE_OPTIONS: readonly ToggleOption<EdgeDirection>[] = [
  { value: "top", label: "Top" },
  { value: "bottom", label: "Bottom" },
  { value: "left", label: "Left" },
  { value: "right", label: "Right" },
]

const ALIGN_OPTIONS: readonly ToggleOption<BuilderPopoverAlign>[] = [
  { value: "start", label: "Start" },
  { value: "center", label: "Center" },
  { value: "end", label: "End" },
]

const ACTION_BAR_POSITION_OPTIONS: readonly ToggleOption<BuilderActionBarPosition>[] =
  [
    { value: "bottom", label: "Bottom" },
    { value: "top", label: "Top" },
  ]

const ACTION_BAR_ANCHOR_OPTIONS: readonly ToggleOption<BuilderActionBarAnchor>[] =
  [
    { value: "start", label: "Start" },
    { value: "center", label: "Center" },
    { value: "end", label: "End" },
  ]

const TABS_ORIENTATION_OPTIONS: readonly ToggleOption<BuilderTabsOrientation>[] =
  [
    { value: "horizontal", label: "Horizontal" },
    { value: "vertical", label: "Vertical" },
  ]

const MENU_SUB_MODE_OPTIONS: readonly ToggleOption<BuilderMenuSubMode>[] = [
  { value: "drilldown", label: "Drilldown" },
  { value: "nested-drawer", label: "Nested Drawer" },
]

const NAV_MODE_OPTIONS: readonly ToggleOption<BuilderNavMode>[] = [
  { value: "accordion", label: "Accordion" },
  { value: "drilldown", label: "Drilldown" },
  { value: "nested-drawer", label: "Nested Drawer" },
]

type BreadcrumbMaxOptionValue = "2" | "3" | "4" | "all"

const BREADCRUMB_MAX_OPTIONS: readonly ToggleOption<BreadcrumbMaxOptionValue>[] =
  [
    { value: "2", label: "2" },
    { value: "3", label: "3" },
    { value: "4", label: "4" },
    { value: "all", label: "All" },
  ]

function toBreadcrumbMaxOptionValue(
  maxItems: number,
): BreadcrumbMaxOptionValue {
  if (maxItems === 2) return "2"
  if (maxItems === 3) return "3"
  if (maxItems === 4) return "4"
  return "all"
}

function fromBreadcrumbMaxOptionValue(value: BreadcrumbMaxOptionValue): number {
  switch (value) {
    case "2":
      return 2
    case "3":
      return 3
    case "4":
      return 4
    case "all":
      return Infinity
    default: {
      const _exhaustive: never = value
      return _exhaustive
    }
  }
}

interface SegmentedSettingProps<TValue extends string> {
  readonly label: string
  readonly ariaLabel: string
  readonly value: TValue
  readonly options: readonly ToggleOption<TValue>[]
  readonly onValueChange: (next: TValue) => void
}

function SegmentedSetting<TValue extends string>({
  label,
  ariaLabel,
  value,
  options,
  onValueChange,
}: SegmentedSettingProps<TValue>) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-foreground">{label}</span>
      <ToggleGroup
        variant="outline"
        size="sm"
        spacing={0}
        aria-label={ariaLabel}
        value={[value]}
        className="w-full"
        onValueChange={(next) => {
          const picked = next[0]
          if (picked === undefined) {
            return
          }
          const matched = options.find((opt) => opt.value === picked)
          if (matched !== undefined) {
            onValueChange(matched.value)
          }
        }}
      >
        {options.map((opt) => (
          <ToggleGroupItem
            key={opt.value}
            value={opt.value}
            className="flex-auto"
          >
            {opt.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  )
}

interface SwitchSettingRowProps {
  readonly id: string
  readonly label: string
  readonly description?: string | undefined
  readonly checked: boolean
  readonly onCheckedChange: (checked: boolean) => void
}

function SwitchSettingRow({
  id,
  label,
  description,
  checked,
  onCheckedChange,
}: SwitchSettingRowProps) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <Label htmlFor={id} className="cursor-pointer">
          {label}
        </Label>
        {description !== undefined ? (
          <p className="text-xs text-muted-foreground">{description}</p>
        ) : null}
      </div>
      <Switch
        id={id}
        size="sm"
        checked={checked}
        onCheckedChange={onCheckedChange}
      />
    </div>
  )
}

interface SettingsTriggerButtonProps {
  readonly ariaLabel: string
  readonly title: string
  readonly showDot: boolean
  readonly isExplicit: boolean
}

function SettingsTriggerButton({
  ariaLabel,
  title,
  showDot,
  isExplicit,
}: SettingsTriggerButtonProps) {
  return (
    <PopoverTrigger
      render={
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          aria-label={ariaLabel}
          title={title}
          data-inherited={isExplicit ? undefined : ""}
          className="relative shrink-0"
        />
      }
    >
      <SlidersHorizontalIcon aria-hidden="true" className="size-3.5" />
      {showDot ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1 end-1 size-1.5 rounded-full bg-primary ring-1 ring-background"
        />
      ) : null}
    </PopoverTrigger>
  )
}

interface SettingsPopoverChromeProps {
  readonly breakpoint: Breakpoint
  readonly title: string
  readonly axisLabel: "Container" | "Content"
  readonly isExplicit: boolean
  readonly sourceBreakpoint: Breakpoint
  readonly showResetDefaults: boolean
  readonly onResetDefaults: () => void
  readonly onResetToInherit?: (() => void) | undefined
}

function SettingsPopoverHeader({
  breakpoint,
  title,
  axisLabel,
  isExplicit,
  sourceBreakpoint,
  showResetDefaults,
  onResetDefaults,
}: Omit<SettingsPopoverChromeProps, "onResetToInherit">) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-start justify-between gap-2">
        <PopoverHeader className="min-w-0">
          <PopoverTitle>
            <span className="block truncate text-xs font-semibold">
              <span className="font-mono text-muted-foreground">
                {breakpoint}
              </span>{" "}
              · {title}
            </span>
          </PopoverTitle>
          <span className="text-xs text-muted-foreground">{axisLabel}</span>
        </PopoverHeader>

        {showResetDefaults ? (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={onResetDefaults}
          >
            <RotateCcwIcon aria-hidden="true" data-icon="inline-start" />
            Reset defaults
          </Button>
        ) : null}
      </div>

      {!isExplicit ? (
        <p className="rounded-md border border-dashed border-border bg-muted/30 px-2 py-1.5 text-xs text-muted-foreground">
          Inherited from{" "}
          <span className="font-mono font-medium text-foreground">
            {sourceBreakpoint}
          </span>{" "}
          — changing any option creates an override at{" "}
          <span className="font-mono font-medium text-foreground">
            {breakpoint}
          </span>
        </p>
      ) : null}
    </div>
  )
}

function SettingsPopoverFooter({
  breakpoint,
  isExplicit,
  onResetToInherit,
}: Pick<
  SettingsPopoverChromeProps,
  "breakpoint" | "isExplicit" | "onResetToInherit"
>) {
  if (!isExplicit || breakpoint === "base" || onResetToInherit === undefined) {
    return null
  }
  return (
    <>
      <Separator />
      <div className="flex justify-end">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={onResetToInherit}
        >
          Reset to inherit
        </Button>
      </div>
    </>
  )
}

export interface ContainerSettingsPopoverProps {
  readonly breakpoint: Breakpoint
  readonly container: BuilderContainerAssignment
  readonly contentId: BuilderContentId
  readonly isExplicit: boolean
  readonly sourceBreakpoint: Breakpoint
  readonly includeOverlaySync: boolean
  readonly onPatch: (patch: Partial<BuilderContainerAssignment>) => void
  readonly onResetDefaults: () => void
  readonly onResetToInherit?: (() => void) | undefined
}

export function ContainerSettingsPopover({
  breakpoint,
  container,
  contentId,
  isExplicit,
  sourceBreakpoint,
  includeOverlaySync,
  onPatch,
  onResetDefaults,
  onResetToInherit,
}: ContainerSettingsPopoverProps) {
  const idPrefix = useId()

  if (!containerHasSettings(container.id, contentId)) {
    return null
  }

  const meta = BUILDER_CONTAINER_BY_ID[container.id]
  const contentMeta = BUILDER_CONTENT_BY_ID[contentId]
  const customized = isContainerCustomized(container, contentId)
  const summary = summarizeContainerSettings(container, contentId)
  const supportsFooterClose = containerSupportsFooterClose(
    container.id,
    contentId,
  )
  const supportsStaged = pairSupportsStaged(container.id, contentId)
  const isNativePopupPopover =
    container.id === "popover" && contentMeta.supportsNativePopup

  const hasPlacementControls =
    meta.supportsEdge || meta.supportsAlign || meta.supportsActionBarLayout
  const hasSwitchControls =
    meta.supportsSwipeHandle ||
    meta.supportsCloseButton ||
    supportsFooterClose ||
    supportsStaged

  const ariaLabel = isExplicit
    ? `${meta.label} settings at ${breakpoint}${customized ? " (customized)" : ""}${summary ? `: ${summary}` : ""}`
    : `${meta.label} settings at ${breakpoint}, inherited from ${sourceBreakpoint}${summary ? `: ${summary}` : ""}`

  const title = isExplicit
    ? `${meta.label} settings${customized ? " (customized)" : ""}${summary ? ` · ${summary}` : ""}`
    : `${meta.label} settings (inherited from ${sourceBreakpoint})${summary ? ` · ${summary}` : ""}`

  return (
    <Popover>
      <SettingsTriggerButton
        ariaLabel={ariaLabel}
        title={title}
        showDot={isExplicit && customized}
        isExplicit={isExplicit}
      />
      <PopoverContent align="end" side="bottom" sideOffset={6} className="w-72">
        <SettingsPopoverHeader
          breakpoint={breakpoint}
          title={meta.label}
          axisLabel="Container"
          isExplicit={isExplicit}
          sourceBreakpoint={sourceBreakpoint}
          showResetDefaults={isExplicit && customized}
          onResetDefaults={onResetDefaults}
        />

        <Separator />

        <div className="flex flex-col gap-3">
          {meta.supportsEdge ? (
            <SegmentedSetting
              label={
                container.id === "popover" || container.id === "hover-card"
                  ? "Side"
                  : "Edge"
              }
              ariaLabel={`${meta.label} edge at ${breakpoint}`}
              value={container.edge ?? meta.defaultEdge ?? "bottom"}
              options={EDGE_OPTIONS}
              onValueChange={(edge) => {
                onPatch({ edge })
              }}
            />
          ) : null}

          {meta.supportsAlign ? (
            <SegmentedSetting
              label="Align"
              ariaLabel={`${meta.label} align at ${breakpoint}`}
              value={container.align ?? "start"}
              options={ALIGN_OPTIONS}
              onValueChange={(align) => {
                onPatch({ align })
              }}
            />
          ) : null}

          {meta.supportsActionBarLayout ? (
            <>
              <SegmentedSetting
                label="ActionBar Position"
                ariaLabel={`ActionBar position at ${breakpoint}`}
                value={container.actionBarPosition ?? "bottom"}
                options={ACTION_BAR_POSITION_OPTIONS}
                onValueChange={(actionBarPosition) => {
                  onPatch({ actionBarPosition })
                }}
              />
              <SegmentedSetting
                label="Anchor"
                ariaLabel={`ActionBar anchor at ${breakpoint}`}
                value={container.actionBarAnchor ?? "center"}
                options={ACTION_BAR_ANCHOR_OPTIONS}
                onValueChange={(actionBarAnchor) => {
                  onPatch({ actionBarAnchor })
                }}
              />
            </>
          ) : null}

          {hasPlacementControls && hasSwitchControls ? <Separator /> : null}

          {meta.supportsSwipeHandle ? (
            <SwitchSettingRow
              id={`${idPrefix}-swipe-handle`}
              label="Swipe handle"
              checked={container.showSwipeHandle ?? true}
              onCheckedChange={(showSwipeHandle) => {
                onPatch({ showSwipeHandle })
              }}
            />
          ) : null}

          {meta.supportsCloseButton ? (
            <SwitchSettingRow
              id={`${idPrefix}-corner-close`}
              label="Corner close (×)"
              checked={
                container.showCloseButton ?? meta.defaultShowCloseButton ?? true
              }
              onCheckedChange={(showCloseButton) => {
                onPatch({ showCloseButton })
              }}
            />
          ) : null}

          {supportsFooterClose ? (
            <SwitchSettingRow
              id={`${idPrefix}-footer-close`}
              label="Footer Close"
              description={
                container.id === "popover" && !includeOverlaySync
                  ? "Requires Sync overlay"
                  : undefined
              }
              checked={container.showFooterClose ?? true}
              onCheckedChange={(showFooterClose) => {
                onPatch({ showFooterClose })
              }}
            />
          ) : null}

          {supportsStaged ? (
            <SwitchSettingRow
              id={`${idPrefix}-staged-draft`}
              label="Staged draft (Apply / Cancel)"
              description="Wait for Apply before saving. Cancel discards the draft."
              checked={Boolean(container.staged)}
              onCheckedChange={(staged) => {
                onPatch({ staged })
              }}
            />
          ) : null}

          {container.id === "drawer-keyboard-shell" ? (
            <p className="text-xs text-muted-foreground">
              Wraps body in DrawerKeyboardShell for virtual keyboards.
            </p>
          ) : null}

          {isNativePopupPopover ? (
            <p className="text-xs text-muted-foreground">
              Renders native {contentMeta.shortLabel} popup.
            </p>
          ) : null}
        </div>

        <SettingsPopoverFooter
          breakpoint={breakpoint}
          isExplicit={isExplicit}
          onResetToInherit={onResetToInherit}
        />
      </PopoverContent>
    </Popover>
  )
}

export interface ContentSettingsPopoverProps {
  readonly breakpoint: Breakpoint
  readonly content: BuilderContentAssignment
  readonly containerId: BuilderContainerId
  readonly effectiveBreadcrumbMaxItems: number
  readonly isExplicit: boolean
  readonly sourceBreakpoint: Breakpoint
  readonly onPatch: (patch: Partial<BuilderContentAssignment>) => void
  readonly onResetDefaults: () => void
  readonly onResetToInherit?: (() => void) | undefined
}

export function ContentSettingsPopover({
  breakpoint,
  content,
  containerId,
  effectiveBreadcrumbMaxItems,
  isExplicit,
  sourceBreakpoint,
  onPatch,
  onResetDefaults,
  onResetToInherit,
}: ContentSettingsPopoverProps) {
  if (containerId === "none") {
    return null
  }

  const meta = BUILDER_CONTENT_BY_ID[content.id]
  const hasAnyContentControl =
    meta.supportsTabsOrientation ||
    meta.supportsMenuSubMode ||
    meta.supportsNavMode ||
    meta.supportsBreadcrumbMaxItems ||
    meta.supportsScrollProgressEdge

  if (!hasAnyContentControl) {
    return null
  }

  const customized = isContentCustomized(content, breakpoint, containerId)
  const summary = summarizeContentSettings(content)
  const isNativeMenu =
    meta.supportsMenuSubMode && isNativeMenuContainer(containerId)
  const isNativeNav = meta.supportsNavMode && containerId === "navigation-menu"

  const ariaLabel = isExplicit
    ? `${meta.label} settings at ${breakpoint}${customized ? " (customized)" : ""}${summary ? `: ${summary}` : ""}`
    : `${meta.label} settings at ${breakpoint}, inherited from ${sourceBreakpoint}${summary ? `: ${summary}` : ""}`

  const title = isExplicit
    ? `${meta.label} settings${customized ? " (customized)" : ""}${summary ? ` · ${summary}` : ""}`
    : `${meta.label} settings (inherited from ${sourceBreakpoint})${summary ? ` · ${summary}` : ""}`

  return (
    <Popover>
      <SettingsTriggerButton
        ariaLabel={ariaLabel}
        title={title}
        showDot={isExplicit && customized}
        isExplicit={isExplicit}
      />
      <PopoverContent align="end" side="bottom" sideOffset={6} className="w-72">
        <SettingsPopoverHeader
          breakpoint={breakpoint}
          title={meta.label}
          axisLabel="Content"
          isExplicit={isExplicit}
          sourceBreakpoint={sourceBreakpoint}
          showResetDefaults={isExplicit && customized}
          onResetDefaults={onResetDefaults}
        />

        <Separator />

        <div className="flex flex-col gap-3">
          {meta.supportsTabsOrientation ? (
            <SegmentedSetting
              label="Tabs orientation"
              ariaLabel={`Tabs orientation at ${breakpoint}`}
              value={content.orientation ?? "horizontal"}
              options={TABS_ORIENTATION_OPTIONS}
              onValueChange={(orientation) => {
                onPatch({ orientation })
              }}
            />
          ) : null}

          {meta.supportsMenuSubMode ? (
            isNativeMenu ? (
              <p className="text-xs text-muted-foreground">
                Native desktop menu active.
              </p>
            ) : (
              <SegmentedSetting
                label="Submenu navigation"
                ariaLabel={`MenuList submenu navigation at ${breakpoint}`}
                value={content.menuSubMode ?? "drilldown"}
                options={MENU_SUB_MODE_OPTIONS}
                onValueChange={(menuSubMode) => {
                  onPatch({ menuSubMode })
                }}
              />
            )
          ) : null}

          {meta.supportsNavMode ? (
            isNativeNav ? (
              <p className="text-xs text-muted-foreground">
                Native NavigationMenu active.
              </p>
            ) : (
              <SegmentedSetting
                label="Navigation mode"
                ariaLabel={`NavList navigation mode at ${breakpoint}`}
                value={content.navMode ?? "drilldown"}
                options={NAV_MODE_OPTIONS}
                onValueChange={(navMode) => {
                  onPatch({ navMode })
                }}
              />
            )
          ) : null}

          {meta.supportsBreadcrumbMaxItems ? (
            <SegmentedSetting
              label="Max visible items"
              ariaLabel={`Breadcrumb max visible items at ${breakpoint}`}
              value={toBreadcrumbMaxOptionValue(effectiveBreadcrumbMaxItems)}
              options={BREADCRUMB_MAX_OPTIONS}
              onValueChange={(nextValue) => {
                onPatch({
                  breadcrumbMaxItems: fromBreadcrumbMaxOptionValue(nextValue),
                })
              }}
            />
          ) : null}

          {meta.supportsScrollProgressEdge ? (
            <SegmentedSetting
              label="Track edge"
              ariaLabel={`ScrollProgress track edge at ${breakpoint}`}
              value={content.scrollProgressEdge ?? "top"}
              options={SCROLL_EDGE_OPTIONS}
              onValueChange={(scrollProgressEdge) => {
                onPatch({ scrollProgressEdge })
              }}
            />
          ) : null}
        </div>

        <SettingsPopoverFooter
          breakpoint={breakpoint}
          isExplicit={isExplicit}
          onResetToInherit={onResetToInherit}
        />
      </PopoverContent>
    </Popover>
  )
}
