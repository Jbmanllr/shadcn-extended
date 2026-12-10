"use client"

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import { cn } from "cn"
import {
  ArchiveIcon,
  CalendarClockIcon,
  CheckIcon,
  ClockIcon,
  ShieldAlertIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react"
import type { DateRange } from "react-day-picker"

import {
  ActionBar,
  ActionBarAction,
  ActionBarClear,
  ActionBarContent,
  ActionBarCount,
  ActionBarGroup,
  ActionBarSeparator,
} from "@/components/ui/action-bar"
import { Adaptive } from "@/components/ui/adaptive"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import {
  AlertDrawer,
  AlertDrawerAction,
  AlertDrawerCancel,
  AlertDrawerContent,
  AlertDrawerDescription,
  AlertDrawerFooter,
  AlertDrawerHeader,
  AlertDrawerTitle,
  AlertDrawerTrigger,
} from "@/components/ui/alert-drawer"
import { Badge } from "@/components/ui/badge"
import { BreadcrumbEllipsis } from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
} from "@/components/ui/context-menu"
import {
  DateTimePicker,
  DateTimePickerApply,
  DateTimePickerCalendar,
  DateTimePickerCancel,
  DateTimePickerContent,
  DateTimePickerFooter,
  DateTimePickerNow,
  DateTimePickerTimeColumns,
  DateTimePickerTrigger,
  DateTimePickerValue,
} from "@/components/ui/date-time-picker"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  DrawerKeyboardShell,
  DrawerKeyboardShellBody,
} from "@/components/ui/drawer-keyboard-shell"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  FacetedFilter,
  FacetedFilterClear,
  FacetedFilterContent,
  FacetedFilterEmpty,
  FacetedFilterFooter,
  FacetedFilterInput,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterSelectAll,
  FacetedFilterTrigger,
} from "@/components/ui/faceted-filter"
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card"
import { MenuItem } from "@/components/ui/menu-list"
import {
  Menubar,
  MenubarContent,
  MenubarMenu,
  MenubarTrigger,
} from "@/components/ui/menubar"
import {
  NavigationMenu,
  NavigationMenuList,
} from "@/components/ui/navigation-menu"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  TimePicker,
  TimePickerApply,
  TimePickerCancel,
  TimePickerColumns,
  TimePickerContent,
  TimePickerFooter,
  TimePickerHeader,
  TimePickerNow,
  TimePickerTitle,
  TimePickerTrigger,
  TimePickerValue,
} from "@/components/ui/time-picker"
import {
  TimeRangePicker,
  TimeRangePickerApply,
  TimeRangePickerCancel,
  TimeRangePickerContent,
  TimeRangePickerDuration,
  TimeRangePickerFooter,
  TimeRangePickerHeader,
  TimeRangePickerSlots,
  TimeRangePickerTitle,
  TimeRangePickerTrigger,
  TimeRangePickerValue,
} from "@/components/ui/time-range-picker"
import {
  useAdaptiveOverlay,
  type AdaptiveOverlayRootProps,
} from "@/hooks/use-adaptive-overlay"
import { useAdaptiveSelection } from "@/hooks/use-adaptive-selection"
import { useDrilldown } from "@/hooks/use-drilldown"
import { useBreakpointValue } from "@/hooks/use-responsive-surface"
import { useStagedValue } from "@/hooks/use-staged-value"
import type { Breakpoint } from "@/lib/responsive-config"
import type { EdgeDirection } from "@/lib/responsive-engine"
import type { TimeValue } from "@systheme/time/format"
import type { CompleteTimeRange } from "@systheme/time/range"

import {
  BUILDER_BREAKPOINTS,
  BUILDER_CONTAINER_BY_ID,
  BUILDER_CONTENT_BY_ID,
  BUILDER_OVERRIDE_BREAKPOINTS,
  buildSimulatedBreakpoints,
  configUsesDrilldown,
  configUsesOverlay,
  configUsesSelection,
  configUsesStagedValue,
  edgeToSwipeDirection,
  getEffectiveBreadcrumbCollapseMap,
  getRealBreakpoints,
  INITIAL_ADAPTIVE_BUILDER_CONFIG,
  pairUsesDrilldown,
  pairUsesStagedValueHook,
  resolveBuilderCascade,
  type AdaptiveBuilderConfig,
  type BuilderContainerId,
  type BuilderContentId,
  type EffectiveBuilderPair,
} from "./adaptive-builder-model"
import {
  BreakpointSwapper,
  FACET_ITEMS,
  formatDateTimeShort,
  formatTimeRangeShort,
  FRAMEWORK_OPTIONS,
  FRAMEWORK_SELECT_ITEMS,
  getContentHeaderCopy,
  getStagedSummaryForContent,
  INITIAL_STUDIO_DATE,
  INITIAL_STUDIO_DATE_RANGE,
  INITIAL_STUDIO_DATE_TIME,
  INITIAL_STUDIO_DOMAIN_STATE,
  INITIAL_STUDIO_TIME,
  INITIAL_STUDIO_TIME_RANGE,
  renderPayloadContentBody,
  SAMPLE_PROJECTS,
  SharedMenuItems,
  SharedNavItems,
  StagedDraftBanner,
  STUDIO_TIME_ZONE,
  StudioBreadcrumbTrailHost,
  StudioCollapsedBreadcrumbMenuList,
  StudioSelectableRows,
  type BuilderDrilldownView,
  type StudioBreadcrumbSegment,
  type StudioContentContext,
  type StudioDomainPatch,
  type StudioDomainState,
  type StudioStagedControllers,
} from "./adaptive-builder-payloads"

const LIVE_BREAKPOINT_MAP = Object.freeze(
  Object.fromEntries(BUILDER_BREAKPOINTS.map((bp) => [bp, bp])),
) as Readonly<Record<Breakpoint, Breakpoint>>

function StageBadgeFrame({
  badge,
  children,
}: {
  readonly badge: string
  readonly children: ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-2.5">
      {children}
      <Badge variant="outline">{badge}</Badge>
    </div>
  )
}

function menuStatusLabel(ctx: StudioContentContext): string {
  return `Last: ${ctx.state.lastMenuAction} · ${ctx.state.density}${ctx.state.showGrid ? " · grid" : ""}`
}

function StagedActionButtons({
  size = "xs",
  onCancel,
  onApply,
}: {
  readonly size?: "xs" | "sm" | "default"
  readonly onCancel: () => void
  readonly onApply: () => void
}) {
  return (
    <>
      <Button type="button" size={size} variant="outline" onClick={onCancel}>
        Cancel
      </Button>
      <Button type="button" size={size} onClick={onApply}>
        Apply
      </Button>
    </>
  )
}

function PickerReadoutFrame({
  label,
  value,
  mono = false,
  maxWidth = false,
  children,
}: {
  readonly label: string
  readonly value: string
  readonly mono?: boolean
  readonly maxWidth?: boolean
  readonly children: ReactNode
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-2",
        maxWidth ? "w-full max-w-xs" : "items-center",
      )}
    >
      {children}
      <p
        className={cn("text-xs text-muted-foreground", mono ? "font-mono" : "")}
      >
        {label}: <span className="font-medium text-foreground">{value}</span>
      </p>
    </div>
  )
}

function ProjectSummaryCard({
  project,
  badgeVariant,
  description,
  body,
  action,
}: {
  readonly project: (typeof SAMPLE_PROJECTS)[number]
  readonly badgeVariant: "default" | "secondary" | "outline"
  readonly description: string
  readonly body?: string | undefined
  readonly action: ReactNode
}) {
  return (
    <Card size="sm">
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle>{project.name}</CardTitle>
          <Badge variant={badgeVariant}>{project.status}</Badge>
        </div>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      {body !== undefined ? (
        <CardContent>
          <p className="text-xs text-muted-foreground">{body}</p>
        </CardContent>
      ) : null}
      <CardFooter>
        <div className="flex w-full items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>Updated {project.updated}</span>
          {action}
        </div>
      </CardFooter>
    </Card>
  )
}

function StudioProjectView({
  kind,
  ctx,
  isInline,
  swapper,
}: {
  readonly kind: "card-list" | "data-table" | "split-workbench"
  readonly ctx: StudioContentContext
  readonly isInline: boolean
  readonly swapper: ReactNode
}) {
  const selectProject = (id: string) => ctx.patch({ selectedProject: id })
  const save = () => ctx.patch((p) => ({ savedCount: p.savedCount + 1 }))

  if (kind === "card-list") {
    return (
      <div
        className={cn("grid w-full gap-2.5", isInline ? "max-w-md" : "py-1")}
      >
        {SAMPLE_PROJECTS.map((project) => {
          const selected = project.id === ctx.state.selectedProject
          return (
            <ProjectSummaryCard
              key={project.id}
              project={project}
              badgeVariant={selected ? "default" : "secondary"}
              description={project.owner}
              action={
                <Button
                  size="xs"
                  variant={selected ? "secondary" : "ghost"}
                  onClick={() => selectProject(project.id)}
                >
                  {selected ? "Selected" : "Select"}
                </Button>
              }
            />
          )
        })}
        {isInline ? null : swapper}
      </div>
    )
  }

  if (kind === "data-table") {
    return (
      <div className="flex w-full flex-col gap-2.5">
        <div className="w-full overflow-x-auto rounded-xl border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                {["Project", "Owner", "Status", "Updated"].map((heading) => (
                  <TableHead key={heading}>{heading}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {SAMPLE_PROJECTS.map((project) => {
                const selected = project.id === ctx.state.selectedProject
                return (
                  <TableRow
                    key={project.id}
                    data-state={selected ? "selected" : undefined}
                  >
                    <TableCell>
                      <Button
                        type="button"
                        size="xs"
                        variant={selected ? "secondary" : "ghost"}
                        onClick={() => selectProject(project.id)}
                      >
                        {selected ? (
                          <CheckIcon
                            aria-hidden="true"
                            data-icon="inline-start"
                          />
                        ) : null}
                        {project.name}
                      </Button>
                    </TableCell>
                    <TableCell>{project.owner}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">{project.status}</Badge>
                    </TableCell>
                    <TableCell>{project.updated}</TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
        {isInline ? null : swapper}
      </div>
    )
  }

  const active =
    SAMPLE_PROJECTS.find((item) => item.id === ctx.state.selectedProject) ??
    SAMPLE_PROJECTS[0]!
  return (
    <div className="flex w-full flex-col gap-2.5">
      <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-12">
        <div className="flex flex-col gap-1 rounded-xl border border-border bg-card p-2 sm:col-span-5">
          {SAMPLE_PROJECTS.map((project) => {
            const selected = project.id === active.id
            return (
              <Button
                key={project.id}
                type="button"
                size="sm"
                variant={selected ? "secondary" : "ghost"}
                onClick={() => selectProject(project.id)}
                className="w-full justify-between"
              >
                <span className="truncate">{project.name}</span>
                <Badge variant={selected ? "default" : "outline"}>
                  {project.status}
                </Badge>
              </Button>
            )
          })}
        </div>
        <div className="sm:col-span-7">
          <ProjectSummaryCard
            project={active}
            badgeVariant="outline"
            description={`Owned by ${active.owner} · Updated ${active.updated}`}
            body="Two-pane workbench sharing selected project across Card List and Data Table."
            action={
              <Button size="xs" variant="outline" onClick={save}>
                Save changes
              </Button>
            }
          />
        </div>
      </div>
      {isInline ? null : swapper}
    </div>
  )
}

function renderContentBody(
  pair: EffectiveBuilderPair,
  ctx: StudioContentContext,
  presentation: "overlay" | "inline",
  supportsDrilldown: boolean,
): ReactNode {
  const isInline = presentation === "inline"
  const contentId = pair.content.id
  if (
    contentId === "card-list" ||
    contentId === "data-table" ||
    contentId === "split-workbench"
  ) {
    return (
      <StudioProjectView
        kind={contentId}
        ctx={ctx}
        isInline={isInline}
        swapper={isInline ? null : <BreakpointSwapper ctx={ctx} />}
      />
    )
  }
  return renderPayloadContentBody({
    contentId,
    pair,
    ctx,
    presentation,
    supportsDrilldown,
  })
}

interface StageRenderContext {
  readonly contentCtx: StudioContentContext
  readonly activeOverlay: ReturnType<typeof useAdaptiveOverlay>
  readonly syncOverlay: boolean
  readonly externalStagedContentIds: ReadonlySet<BuilderContentId>
}

function toNoModalRootProps(
  root: AdaptiveOverlayRootProps,
): Omit<AdaptiveOverlayRootProps, "modal"> {
  const { modal: _, ...rest } = root
  return rest
}

function toBooleanModalRootProps(
  root: AdaptiveOverlayRootProps,
  modal: boolean,
  vetoItemPress = false,
): Omit<AdaptiveOverlayRootProps, "modal"> & { readonly modal: boolean } {
  const base = { ...toNoModalRootProps(root), modal }
  if (!vetoItemPress) return base
  return {
    ...base,
    onOpenChange: (nextOpen, details) => {
      if (!nextOpen && details?.reason === "item-press") {
        details.cancel()
        return
      }
      root.onOpenChange(nextOpen, details)
    },
  }
}

function getStagedActions(
  contentId: BuilderContentId,
  staged: StudioStagedControllers,
) {
  const map: Partial<
    Record<
      BuilderContentId,
      {
        readonly commit: () => void
        readonly discard: () => void
        readonly bindOverlay: typeof staged.date.bindOverlay
      }
    >
  > = {
    calendar: staged.date,
    "calendar-range": staged.dateRange,
    "time-picker": staged.time,
    "time-range-picker": staged.timeRange,
    "date-time-picker": staged.dateTime,
    "faceted-filter": staged.facets,
    combobox: staged.framework,
    select: staged.framework,
  }
  return map[contentId] ?? null
}

function resolveDrilldownRootProps(
  pair: EffectiveBuilderPair,
  ctx: StageRenderContext,
): Partial<AdaptiveOverlayRootProps> {
  if (!ctx.syncOverlay) return {}
  const baseRoot = ctx.activeOverlay.root
  if (!pairUsesDrilldown(pair)) return baseRoot
  const { drilldown, menuDrilldown, navDrilldown } = ctx.contentCtx
  const controller =
    pair.content.id === "menu-list"
      ? menuDrilldown
      : pair.content.id === "nav-list"
        ? navDrilldown
        : pair.content.id === "drilldown"
          ? drilldown
          : null
  return controller !== null ? controller.bindOverlay(baseRoot) : baseRoot
}

function StudioAlertSurface({
  kind,
  edge,
  ctx,
}: {
  readonly kind: "alert-dialog" | "alert-drawer"
  readonly edge: EdgeDirection
  readonly ctx: StageRenderContext
}) {
  const [localOpen, setLocalOpen] = useState(false)
  const { syncOverlay, activeOverlay, contentCtx } = ctx
  const { projectName, confirmedCount } = contentCtx.state
  const open = syncOverlay ? activeOverlay.root.open : localOpen
  const onOpenChange: AdaptiveOverlayRootProps["onOpenChange"] = (
    nextOpen,
    details,
  ) => {
    if (syncOverlay) activeOverlay.root.onOpenChange(nextOpen, details)
    else setLocalOpen(nextOpen)
  }
  const syncExtra = syncOverlay
    ? {
        actionsRef: activeOverlay.root.actionsRef,
        onOpenChangeComplete: activeOverlay.root.onOpenChangeComplete,
      }
    : {}
  const triggerProps = syncOverlay ? activeOverlay.trigger : {}
  const contentProps = syncOverlay ? activeOverlay.content : {}
  const handleConfirm = () => {
    contentCtx.patch((p) => ({ confirmedCount: p.confirmedCount + 1 }))
    if (syncOverlay) activeOverlay.close()
    else setLocalOpen(false)
  }

  const titleText = `Delete “${projectName}”?`
  const triggerBody = (label: string) => (
    <>
      <ShieldAlertIcon aria-hidden="true" data-icon="inline-start" />
      {label}
    </>
  )
  const triggerRender = <Button variant="destructive" />

  return (
    <div className="flex flex-col items-center gap-2">
      {kind === "alert-dialog" ? (
        <AlertDialog open={open} onOpenChange={onOpenChange} {...syncExtra}>
          <AlertDialogTrigger {...triggerProps} render={triggerRender}>
            {triggerBody("Delete project (AlertDialog)")}
          </AlertDialogTrigger>
          <AlertDialogContent {...contentProps}>
            <AlertDialogHeader>
              <AlertDialogTitle>{titleText}</AlertDialogTitle>
              <AlertDialogDescription>
                This permanently removes the project and its deployments.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={handleConfirm}>
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : (
        <AlertDrawer
          open={open}
          onOpenChange={onOpenChange}
          {...syncExtra}
          edge={edge}
        >
          <AlertDrawerTrigger {...triggerProps} render={triggerRender}>
            {triggerBody(`Delete project (${edge} AlertDrawer)`)}
          </AlertDrawerTrigger>
          <AlertDrawerContent {...contentProps} edge={edge}>
            <AlertDrawerHeader>
              <AlertDrawerTitle>{titleText}</AlertDrawerTitle>
              <AlertDrawerDescription>
                Non-dismissible AlertDrawer ({edge} edge) with Cancel-first
                focus.
              </AlertDrawerDescription>
            </AlertDrawerHeader>
            <AlertDrawerFooter>
              <AlertDrawerCancel>Cancel</AlertDrawerCancel>
              <AlertDrawerAction variant="destructive" onClick={handleConfirm}>
                Delete
              </AlertDrawerAction>
            </AlertDrawerFooter>
          </AlertDrawerContent>
        </AlertDrawer>
      )}
      {confirmedCount > 0 ? (
        <Badge variant="outline">Confirmed ({confirmedCount})</Badge>
      ) : null}
    </div>
  )
}

function renderNativePopoverFastPath(
  pair: EffectiveBuilderPair,
  ctx: StageRenderContext,
): ReactNode {
  const { contentCtx, activeOverlay, syncOverlay, externalStagedContentIds } =
    ctx
  const side = pair.container.edge ?? "bottom"
  const align = pair.container.align ?? "start"
  const rootProps = syncOverlay ? activeOverlay.root : {}
  const triggerProps = syncOverlay ? activeOverlay.trigger : {}
  const contentProps = syncOverlay ? activeOverlay.content : {}
  const stagedSummary = pair.staged
    ? getStagedSummaryForContent(pair.content.id, contentCtx.staged)
    : null
  const stagedBanner =
    stagedSummary !== null ? (
      <StagedDraftBanner summary={stagedSummary} />
    ) : null
  const stagedActions = getStagedActions(pair.content.id, contentCtx.staged)
  const applyStaged = () => {
    stagedActions?.commit()
    activeOverlay.close()
  }
  const cancelStaged = () => {
    stagedActions?.discard()
    activeOverlay.close()
  }
  const popupStagedFooter = pair.staged ? (
    <div className="flex items-center justify-end gap-1.5 border-t border-border p-1.5">
      <StagedActionButtons onCancel={cancelStaged} onApply={applyStaged} />
    </div>
  ) : null

  switch (pair.content.id) {
    case "faceted-filter": {
      const ctrl = contentCtx.staged.facets
      return (
        <PickerReadoutFrame
          label="Active"
          value={ctrl.committed.join(", ") || "None"}
        >
          <FacetedFilter
            {...rootProps}
            title="Status"
            items={FACET_ITEMS}
            value={pair.staged ? ctrl.draft : ctrl.committed}
            onValueChange={(next) =>
              pair.staged ? ctrl.setDraft(next) : ctrl.commit(next)
            }
          >
            <FacetedFilterTrigger {...triggerProps} />
            <FacetedFilterContent
              {...contentProps}
              side={side}
              align={align}
              className="w-64"
            >
              {stagedBanner}
              <FacetedFilterInput placeholder="Filter status…" />
              <FacetedFilterSelectAll />
              <FacetedFilterList>
                {(item) => (
                  <FacetedFilterItem
                    key={item.value}
                    value={item.value}
                    count={item.count}
                  >
                    {item.label}
                  </FacetedFilterItem>
                )}
              </FacetedFilterList>
              <FacetedFilterEmpty>No matching status.</FacetedFilterEmpty>
              <FacetedFilterFooter>
                <FacetedFilterClear />
                {pair.staged ? (
                  <div className="ms-auto flex items-center gap-1.5">
                    <StagedActionButtons
                      onCancel={cancelStaged}
                      onApply={applyStaged}
                    />
                  </div>
                ) : null}
              </FacetedFilterFooter>
            </FacetedFilterContent>
          </FacetedFilter>
        </PickerReadoutFrame>
      )
    }

    case "combobox": {
      const ctrl = contentCtx.staged.framework
      return (
        <PickerReadoutFrame
          maxWidth
          label="Selected"
          value={ctrl.committed ?? "None"}
        >
          <Combobox
            {...(syncOverlay
              ? toBooleanModalRootProps(activeOverlay.root, false, pair.staged)
              : { modal: false as const })}
            items={FRAMEWORK_OPTIONS}
            value={pair.staged ? ctrl.draft : ctrl.committed}
            onValueChange={(next) => {
              const resolved = typeof next === "string" ? next : null
              if (pair.staged) ctrl.setDraft(resolved)
              else ctrl.commit(resolved)
            }}
          >
            <ComboboxInput
              {...triggerProps}
              placeholder="Search frameworks…"
              className="w-full"
            />
            <ComboboxContent {...contentProps} side={side} align={align}>
              {stagedBanner !== null ? (
                <div className="p-1.5">{stagedBanner}</div>
              ) : null}
              <ComboboxEmpty>No frameworks found.</ComboboxEmpty>
              <ComboboxList>
                {(item: string) => (
                  <ComboboxItem key={item} value={item}>
                    {item}
                  </ComboboxItem>
                )}
              </ComboboxList>
              {popupStagedFooter}
            </ComboboxContent>
          </Combobox>
        </PickerReadoutFrame>
      )
    }

    case "select": {
      const ctrl = contentCtx.staged.framework
      return (
        <PickerReadoutFrame
          maxWidth
          label="Selected"
          value={ctrl.committed ?? "None"}
        >
          <Select
            {...(syncOverlay
              ? toBooleanModalRootProps(
                  activeOverlay.root,
                  activeOverlay.modal === true,
                  pair.staged,
                )
              : {})}
            items={FRAMEWORK_SELECT_ITEMS}
            value={
              (pair.staged ? ctrl.draft : ctrl.committed) ??
              FRAMEWORK_OPTIONS[0]!
            }
            onValueChange={(next) =>
              pair.staged ? ctrl.setDraft(next) : ctrl.commit(next)
            }
          >
            <SelectTrigger
              {...triggerProps}
              aria-label="Target framework"
              className="w-full"
            >
              <SelectValue placeholder="Choose framework" />
            </SelectTrigger>
            <SelectContent {...contentProps} side={side} align={align}>
              {stagedBanner !== null ? (
                <div className="p-1.5">{stagedBanner}</div>
              ) : null}
              <SelectGroup>
                {FRAMEWORK_OPTIONS.map((option) => (
                  <SelectItem key={option} value={option}>
                    {option}
                  </SelectItem>
                ))}
              </SelectGroup>
              {popupStagedFooter}
            </SelectContent>
          </Select>
        </PickerReadoutFrame>
      )
    }

    case "time-picker":
    case "time-range-picker":
    case "date-time-picker": {
      const useExternal =
        pair.staged && externalStagedContentIds.has(pair.content.id)
      const useNative = pair.staged && !useExternal
      const temporalProps = <T,>(ctrl: {
        readonly draft: T
        readonly committed: T
        readonly setDraft: (next: T) => void
        readonly commit: (next: T) => void
      }) => ({
        ...rootProps,
        commitMode: (useNative ? "staged" : "immediate") as
          "staged" | "immediate",
        closeOnSelect: !useExternal,
        value: useExternal ? ctrl.draft : ctrl.committed,
        onValueChange: (next: T) =>
          useExternal ? ctrl.setDraft(next) : ctrl.commit(next),
      })
      const footerActions = (nativeButtons: ReactNode) =>
        useNative ? (
          nativeButtons
        ) : useExternal ? (
          <StagedActionButtons onCancel={cancelStaged} onApply={applyStaged} />
        ) : null
      const externalBanner = useExternal ? stagedBanner : null

      if (pair.content.id === "time-picker") {
        const ctrl = contentCtx.staged.time
        return (
          <PickerReadoutFrame
            mono
            label="Committed"
            value={ctrl.committed ?? "None"}
          >
            <TimePicker
              {...temporalProps(ctrl)}
              locale="en-US"
              hourCycle={12}
              minuteStep={5}
            >
              <TimePickerTrigger {...triggerProps} className="w-44">
                <ClockIcon data-icon="inline-start" aria-hidden="true" />
                <TimePickerValue placeholder="Pick a time" />
              </TimePickerTrigger>
              <TimePickerContent {...contentProps} side={side} align={align}>
                <TimePickerHeader>
                  <TimePickerTitle>Meeting time</TimePickerTitle>
                </TimePickerHeader>
                {externalBanner}
                <TimePickerColumns />
                <TimePickerFooter visibility="always">
                  <TimePickerNow className="me-auto" />
                  {footerActions(
                    <>
                      <TimePickerCancel />
                      <TimePickerApply />
                    </>,
                  )}
                </TimePickerFooter>
              </TimePickerContent>
            </TimePicker>
          </PickerReadoutFrame>
        )
      }

      if (pair.content.id === "time-range-picker") {
        const ctrl = contentCtx.staged.timeRange
        return (
          <PickerReadoutFrame
            mono
            label="Committed"
            value={formatTimeRangeShort(ctrl.committed)}
          >
            <TimeRangePicker
              {...temporalProps(ctrl)}
              min="08:00"
              max="18:00"
              minuteStep={30}
            >
              <TimeRangePickerTrigger {...triggerProps} className="w-56">
                <ClockIcon data-icon="inline-start" aria-hidden="true" />
                <TimeRangePickerValue placeholder="Pick a time range" />
              </TimeRangePickerTrigger>
              <TimeRangePickerContent
                {...contentProps}
                side={side}
                align={align}
              >
                <TimeRangePickerHeader>
                  <TimeRangePickerTitle>Focus block</TimeRangePickerTitle>
                </TimeRangePickerHeader>
                {externalBanner}
                <TimeRangePickerSlots
                  aria-label="Popover time range slots"
                  className="grid-cols-3"
                />
                <TimeRangePickerFooter visibility="always">
                  <TimeRangePickerDuration className="me-auto" />
                  {footerActions(
                    <>
                      <TimeRangePickerCancel />
                      <TimeRangePickerApply />
                    </>,
                  )}
                </TimeRangePickerFooter>
              </TimeRangePickerContent>
            </TimeRangePicker>
          </PickerReadoutFrame>
        )
      }

      const ctrl = contentCtx.staged.dateTime
      return (
        <PickerReadoutFrame
          mono
          label="Committed"
          value={formatDateTimeShort(ctrl.committed)}
        >
          <DateTimePicker
            {...temporalProps(ctrl)}
            timeZone={STUDIO_TIME_ZONE}
            locale="en-US"
            hourCycle={12}
            minuteStep={15}
          >
            <DateTimePickerTrigger {...triggerProps} className="w-60">
              <CalendarClockIcon data-icon="inline-start" aria-hidden="true" />
              <DateTimePickerValue placeholder="Pick date & time" />
            </DateTimePickerTrigger>
            <DateTimePickerContent {...contentProps} side={side} align={align}>
              {externalBanner}
              <div className="flex flex-col sm:flex-row">
                <DateTimePickerCalendar className="mx-auto sm:mx-0" />
                <div className="border-t border-border p-2 sm:border-t-0 sm:border-s">
                  <DateTimePickerTimeColumns />
                </div>
              </div>
              <DateTimePickerFooter visibility="always">
                <DateTimePickerNow className="me-auto" />
                {footerActions(
                  <>
                    <DateTimePickerCancel />
                    <DateTimePickerApply />
                  </>,
                )}
              </DateTimePickerFooter>
            </DateTimePickerContent>
          </DateTimePicker>
        </PickerReadoutFrame>
      )
    }

    default:
      return null
  }
}

interface OverlayShellOverrides {
  readonly triggerRender?: React.ReactElement | undefined
  readonly triggerChildren?: ReactNode | undefined
  readonly bodyOverride?: ReactNode | undefined
  readonly hideFooter?: boolean | undefined
}

function renderOverlayShell(
  pair: EffectiveBuilderPair,
  ctx: StageRenderContext,
  overrides: OverlayShellOverrides = {},
): ReactNode {
  const { contentCtx, activeOverlay, syncOverlay } = ctx
  const { container, content } = pair
  const rootProps = resolveDrilldownRootProps(pair, ctx)
  const triggerProps = syncOverlay ? activeOverlay.trigger : {}
  const contentProps = syncOverlay ? activeOverlay.content : {}
  const headerCopy = getContentHeaderCopy(content.id)
  const isCalendar =
    content.id === "calendar" || content.id === "calendar-range"
  const isFormLike = content.id === "form" || content.id === "drilldown"
  const isConfirm = content.id === "alert-confirm"
  const showFooterClose = container.showFooterClose ?? true
  const body =
    overrides.bodyOverride ??
    renderContentBody(pair, contentCtx, "overlay", pairUsesDrilldown(pair))

  const stagedActions = getStagedActions(content.id, contentCtx.staged)
  const applyStaged = () => {
    stagedActions?.commit()
    activeOverlay.close()
  }
  const cancelStaged = () => {
    stagedActions?.discard()
    activeOverlay.close()
  }
  const confirmDelete = () => {
    contentCtx.patch((p) => ({ confirmedCount: p.confirmedCount + 1 }))
    activeOverlay.close()
  }
  const saveChanges = () =>
    contentCtx.patch((p) => ({ savedCount: p.savedCount + 1 }))

  const triggerRender = overrides.triggerRender ?? (
    <Button variant={isConfirm ? "destructive" : "outline"} />
  )
  const makeTriggerLabel = (suffix: string): ReactNode =>
    overrides.triggerChildren ?? (
      <>
        {isConfirm ? (
          <ShieldAlertIcon aria-hidden="true" data-icon="inline-start" />
        ) : null}
        {headerCopy.triggerLabel}
        {content.id === "bulk-actions"
          ? ` (${contentCtx.state.selectedDocIds.length})`
          : ""}{" "}
        ({suffix})
      </>
    )

  const buildFooter = (
    closeButton: ReactNode,
    size: "default" | "sm" = "default",
  ): ReactNode => {
    if (overrides.hideFooter) return null
    if (pair.staged)
      return (
        <StagedActionButtons
          size={size}
          onCancel={cancelStaged}
          onApply={applyStaged}
        />
      )
    if (isConfirm) {
      return (
        <>
          {closeButton}
          <Button size={size} variant="destructive" onClick={confirmDelete}>
            Delete
          </Button>
        </>
      )
    }
    if (isFormLike) {
      return (
        <>
          {showFooterClose ? closeButton : null}
          <Button size={size} onClick={saveChanges}>
            Save changes
          </Button>
        </>
      )
    }
    return container.id === "popover" && isCalendar
      ? null
      : showFooterClose
        ? closeButton
        : null
  }

  const wrapHost = (shell: ReactNode): ReactNode => {
    if (overrides.triggerChildren !== undefined) return shell
    if (content.id === "bulk-actions") {
      return (
        <div className="flex w-full flex-col items-center gap-3">
          <StudioSelectableRows ctx={contentCtx} />
          {shell}
        </div>
      )
    }
    if (content.id === "menu-list")
      return (
        <StageBadgeFrame badge={menuStatusLabel(contentCtx)}>
          {shell}
        </StageBadgeFrame>
      )
    if (content.id === "nav-list")
      return (
        <StageBadgeFrame
          badge={`Active route: ${contentCtx.state.activeRoute}`}
        >
          {shell}
        </StageBadgeFrame>
      )
    return shell
  }

  switch (container.id) {
    case "drawer":
    case "drawer-keyboard-shell": {
      const edge = container.edge ?? "bottom"
      const isKb = container.id === "drawer-keyboard-shell"
      const footerNodes = buildFooter(
        <DrawerClose render={<Button variant="outline" />}>
          {isConfirm ? "Cancel" : "Close"}
        </DrawerClose>,
      )
      const inner = (
        <>
          {container.showCloseButton === true ? (
            <DrawerClose
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="absolute top-3 end-3"
                />
              }
            >
              <XIcon aria-hidden="true" />
              <span className="sr-only">Close</span>
            </DrawerClose>
          ) : null}
          <DrawerHeader>
            <DrawerTitle>{headerCopy.title}</DrawerTitle>
            <DrawerDescription>{headerCopy.description}</DrawerDescription>
          </DrawerHeader>
          {isKb ? (
            <DrawerKeyboardShellBody>{body}</DrawerKeyboardShellBody>
          ) : (
            <div className="overflow-y-auto px-4 pb-4">{body}</div>
          )}
          {footerNodes !== null ? (
            <DrawerFooter>{footerNodes}</DrawerFooter>
          ) : null}
        </>
      )
      return wrapHost(
        <Drawer
          {...rootProps}
          swipeDirection={edgeToSwipeDirection(edge)}
          showSwipeHandle={container.showSwipeHandle ?? true}
        >
          <DrawerTrigger {...triggerProps} render={triggerRender}>
            {makeTriggerLabel(isKb ? `${edge} KB Drawer` : `${edge} Drawer`)}
          </DrawerTrigger>
          {isKb ? (
            <DrawerKeyboardShell {...contentProps} edge={edge}>
              {inner}
            </DrawerKeyboardShell>
          ) : (
            <DrawerContent {...contentProps}>{inner}</DrawerContent>
          )}
        </Drawer>,
      )
    }

    case "sheet": {
      const side = container.edge ?? "right"
      const footerNodes = buildFooter(
        <SheetClose render={<Button variant="outline" />}>
          {isConfirm ? "Cancel" : "Close"}
        </SheetClose>,
      )
      return wrapHost(
        <Sheet {...rootProps}>
          <SheetTrigger {...triggerProps} render={triggerRender}>
            {makeTriggerLabel(`${side} Sheet`)}
          </SheetTrigger>
          <SheetContent
            {...contentProps}
            side={side}
            showCloseButton={container.showCloseButton ?? true}
          >
            <SheetHeader>
              <SheetTitle>{headerCopy.title}</SheetTitle>
              <SheetDescription>{headerCopy.description}</SheetDescription>
            </SheetHeader>
            <div className="overflow-y-auto px-4 pb-4">{body}</div>
            {footerNodes !== null ? (
              <SheetFooter>{footerNodes}</SheetFooter>
            ) : null}
          </SheetContent>
        </Sheet>,
      )
    }

    case "dialog": {
      const hasFooter =
        !overrides.hideFooter &&
        (pair.staged || isConfirm || isFormLike || showFooterClose)
      return wrapHost(
        <Dialog {...rootProps}>
          <DialogTrigger {...triggerProps} render={triggerRender}>
            {makeTriggerLabel("Dialog")}
          </DialogTrigger>
          <DialogContent
            {...contentProps}
            showCloseButton={container.showCloseButton ?? true}
          >
            <DialogHeader>
              <DialogTitle>{headerCopy.title}</DialogTitle>
              <DialogDescription>{headerCopy.description}</DialogDescription>
            </DialogHeader>
            {body}
            {hasFooter ? (
              <DialogFooter
                showCloseButton={!pair.staged && (isConfirm || showFooterClose)}
              >
                {pair.staged ? (
                  <StagedActionButtons
                    size="default"
                    onCancel={cancelStaged}
                    onApply={applyStaged}
                  />
                ) : isConfirm ? (
                  <Button variant="destructive" onClick={confirmDelete}>
                    Delete
                  </Button>
                ) : isFormLike ? (
                  <Button onClick={saveChanges}>Save changes</Button>
                ) : null}
              </DialogFooter>
            ) : null}
          </DialogContent>
        </Dialog>,
      )
    }

    case "popover": {
      const side = container.edge ?? "bottom"
      const align = container.align ?? "start"
      const footerNodes = buildFooter(
        syncOverlay ? (
          <Button size="sm" variant="outline" onClick={activeOverlay.close}>
            {isConfirm ? "Cancel" : "Close"}
          </Button>
        ) : null,
        "sm",
      )
      return wrapHost(
        <Popover {...rootProps}>
          <PopoverTrigger {...triggerProps} render={triggerRender}>
            {makeTriggerLabel(`${side}/${align}`)}
          </PopoverTrigger>
          <PopoverContent
            {...contentProps}
            side={side}
            align={align}
            className={
              overrides.triggerChildren !== undefined
                ? "w-64"
                : isCalendar
                  ? "w-auto"
                  : "w-80"
            }
          >
            {!isCalendar ? (
              <PopoverHeader>
                <PopoverTitle>{headerCopy.title}</PopoverTitle>
                <PopoverDescription>
                  {headerCopy.description}
                </PopoverDescription>
              </PopoverHeader>
            ) : null}
            {body}
            {footerNodes !== null ? (
              <div className="mt-2 flex items-center justify-end gap-2 border-t border-border pt-3">
                {footerNodes}
              </div>
            ) : null}
          </PopoverContent>
        </Popover>,
      )
    }

    case "hover-card": {
      const side = container.edge ?? "bottom"
      const align = container.align ?? "start"
      return wrapHost(
        <HoverCard
          {...(syncOverlay
            ? toNoModalRootProps(rootProps as AdaptiveOverlayRootProps)
            : {})}
        >
          <HoverCardTrigger {...triggerProps} render={triggerRender}>
            {makeTriggerLabel(`Hover ${side}/${align}`)}
          </HoverCardTrigger>
          <HoverCardContent
            {...(syncOverlay ? activeOverlay.hoverCardContent : {})}
            side={side}
            align={align}
            className="w-80"
          >
            <div className="flex flex-col gap-1">
              <p className="text-sm font-medium text-foreground">
                {headerCopy.title}
              </p>
              <p className="text-xs text-muted-foreground">
                {headerCopy.description}
              </p>
            </div>
            {body}
          </HoverCardContent>
        </HoverCard>,
      )
    }

    default:
      return body
  }
}

function renderSyncedDropdownMenu({
  ctx,
  triggerRender,
  triggerChildren,
  contentClassName,
  children,
}: {
  readonly ctx: StageRenderContext
  readonly triggerRender: React.ReactElement
  readonly triggerChildren: ReactNode
  readonly contentClassName: string
  readonly children: ReactNode
}) {
  const { syncOverlay, activeOverlay } = ctx
  return (
    <DropdownMenu
      {...(syncOverlay
        ? toBooleanModalRootProps(
            activeOverlay.root,
            activeOverlay.modal === true,
          )
        : {})}
    >
      <DropdownMenuTrigger
        {...(syncOverlay ? activeOverlay.trigger : {})}
        render={triggerRender}
      >
        {triggerChildren}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        {...(syncOverlay ? activeOverlay.content : {})}
        align="start"
        className={contentClassName}
      >
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function renderBreadcrumbOverlayPair(
  pair: EffectiveBuilderPair,
  ctx: StageRenderContext,
): ReactNode {
  const { contentCtx } = ctx
  return (
    <StudioBreadcrumbTrailHost
      ctx={contentCtx}
      renderEllipsisOverlay={(
        collapsed: readonly StudioBreadcrumbSegment[],
      ) => {
        const triggerButton = (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Show ${collapsed.length} collapsed breadcrumb${collapsed.length === 1 ? "" : "s"}`}
          />
        )
        if (pair.container.id === "dropdown-menu") {
          return renderSyncedDropdownMenu({
            ctx,
            triggerRender: triggerButton,
            triggerChildren: <BreadcrumbEllipsis />,
            contentClassName: "w-52",
            children: collapsed.map((item) => (
              <MenuItem
                key={item.id}
                onClick={() => {
                  contentCtx.patch({ activeBreadcrumbId: item.id })
                  contentCtx.onCloseOverlay()
                }}
              >
                <span>{item.label}</span>
                {item.id === contentCtx.state.activeBreadcrumbId ? (
                  <Badge variant="secondary" className="ms-auto">
                    Current
                  </Badge>
                ) : null}
              </MenuItem>
            )),
          })
        }
        return renderOverlayShell(pair, ctx, {
          triggerRender: triggerButton,
          triggerChildren: <BreadcrumbEllipsis />,
          bodyOverride: (
            <StudioCollapsedBreadcrumbMenuList
              collapsed={collapsed}
              ctx={contentCtx}
              swapper={<BreakpointSwapper ctx={contentCtx} />}
            />
          ),
          hideFooter: true,
        })
      }}
    />
  )
}

function renderTierPair(
  pair: EffectiveBuilderPair,
  ctx: StageRenderContext,
): ReactNode {
  const { contentCtx } = ctx
  const containerId: BuilderContainerId = pair.container.id
  if (pair.content.id === "breadcrumb" && containerId !== "inline") {
    return containerId === "none"
      ? null
      : renderBreadcrumbOverlayPair(pair, ctx)
  }

  switch (containerId) {
    case "none":
      return null
    case "inline":
      return renderContentBody(
        pair,
        contentCtx,
        "inline",
        pairUsesDrilldown(pair),
      )
    case "popover":
      return pair.usesNativePopup
        ? renderNativePopoverFastPath(pair, ctx)
        : renderOverlayShell(pair, ctx)
    case "drawer":
    case "drawer-keyboard-shell":
    case "sheet":
    case "dialog":
    case "hover-card":
      return renderOverlayShell(pair, ctx)
    case "alert-dialog":
    case "alert-drawer":
      return (
        <StudioAlertSurface
          kind={containerId}
          edge={pair.container.edge ?? "bottom"}
          ctx={ctx}
        />
      )
    case "dropdown-menu":
      return (
        <StageBadgeFrame badge={menuStatusLabel(contentCtx)}>
          {renderSyncedDropdownMenu({
            ctx,
            triggerRender: <Button variant="outline" />,
            triggerChildren: "Document actions (DropdownMenu)",
            contentClassName: "w-56",
            children: <SharedMenuItems ctx={contentCtx} />,
          })}
        </StageBadgeFrame>
      )
    case "context-menu":
      return (
        <StageBadgeFrame badge={menuStatusLabel(contentCtx)}>
          <ContextMenu>
            <ContextMenuTrigger>
              <div className="flex h-28 w-64 items-center justify-center rounded-xl border border-dashed border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                Right-click here (ContextMenu)
              </div>
            </ContextMenuTrigger>
            <ContextMenuContent className="w-56">
              <SharedMenuItems ctx={contentCtx} />
            </ContextMenuContent>
          </ContextMenu>
        </StageBadgeFrame>
      )
    case "menubar":
      return (
        <StageBadgeFrame badge={menuStatusLabel(contentCtx)}>
          <Menubar>
            <MenubarMenu>
              <MenubarTrigger>File</MenubarTrigger>
              <MenubarContent className="w-56">
                <SharedMenuItems ctx={contentCtx} />
              </MenubarContent>
            </MenubarMenu>
            {(
              [
                ["Edit", ["Undo", "Redo"]],
                ["View", ["Zoom in", "Reset zoom"]],
              ] as const
            ).map(([title, items]) => (
              <MenubarMenu key={title}>
                <MenubarTrigger>{title}</MenubarTrigger>
                <MenubarContent className="w-44">
                  {items.map((label) => (
                    <MenuItem
                      key={label}
                      onClick={() =>
                        contentCtx.patch({ lastMenuAction: label })
                      }
                    >
                      {label}
                    </MenuItem>
                  ))}
                </MenubarContent>
              </MenubarMenu>
            ))}
          </Menubar>
        </StageBadgeFrame>
      )
    case "navigation-menu":
      return (
        <StageBadgeFrame
          badge={`Active route: ${contentCtx.state.activeRoute}`}
        >
          <NavigationMenu aria-label="Adaptive studio desktop navigation">
            <NavigationMenuList>
              <SharedNavItems ctx={contentCtx} />
            </NavigationMenuList>
          </NavigationMenu>
        </StageBadgeFrame>
      )
    case "action-bar": {
      const selectedCount = contentCtx.state.selectedDocIds.length
      const runBulk = (label: string) =>
        contentCtx.patch((p) => ({
          lastBulkAction: `${label} (${p.selectedDocIds.length})`,
          selectedDocIds: [],
        }))
      return (
        <div className="flex w-full flex-col items-center gap-3">
          <StudioSelectableRows ctx={contentCtx} />
          <ActionBar
            open={selectedCount > 0}
            onOpenChange={(nextOpen) => {
              if (!nextOpen) contentCtx.patch({ selectedDocIds: [] })
            }}
            position={pair.container.actionBarPosition ?? "bottom"}
            anchor={pair.container.actionBarAnchor ?? "center"}
          >
            <ActionBarContent aria-label="Studio selection actions">
              <ActionBarCount count={selectedCount}>
                {selectedCount} selected
              </ActionBarCount>
              <ActionBarSeparator />
              <ActionBarGroup>
                <ActionBarAction onClick={() => runBulk("Archived")}>
                  <ArchiveIcon aria-hidden="true" />
                  Archive
                </ActionBarAction>
                <ActionBarAction onClick={() => runBulk("Deleted")}>
                  <Trash2Icon aria-hidden="true" />
                  Delete
                </ActionBarAction>
              </ActionBarGroup>
              <ActionBarSeparator />
              <ActionBarClear />
            </ActionBarContent>
          </ActionBar>
        </div>
      )
    }
    default: {
      const _exhaustive: never = containerId
      return _exhaustive
    }
  }
}

const sameDate = (a: Date | undefined, b: Date | undefined): boolean =>
  a?.getTime() === b?.getTime()

function useLocalStaged<T>(
  initialValue: T,
  isEqual?: ((a: T, b: T) => boolean) | undefined,
) {
  const [value, setValue] = useState<T>(initialValue)
  return useStagedValue({ value, onValueChange: setValue, isEqual })
}

function useStudioStagedPickers(): StudioStagedControllers {
  const date = useLocalStaged<Date | undefined>(INITIAL_STUDIO_DATE, sameDate)
  const dateRange = useLocalStaged<DateRange | undefined>(
    INITIAL_STUDIO_DATE_RANGE,
    (a, b) => sameDate(a?.from, b?.from) && sameDate(a?.to, b?.to),
  )
  const time = useLocalStaged<TimeValue>(INITIAL_STUDIO_TIME)
  const timeRange = useLocalStaged<CompleteTimeRange | null>(
    INITIAL_STUDIO_TIME_RANGE,
    (a, b) => a?.from === b?.from && a?.to === b?.to,
  )
  const dateTime = useLocalStaged<Date | undefined>(
    INITIAL_STUDIO_DATE_TIME,
    sameDate,
  )
  const facets = useLocalStaged<readonly string[]>(
    ["todo"],
    (a, b) => a.length === b.length && a.every((v, i) => v === b[i]),
  )
  const framework = useLocalStaged<string | null>("React Router")
  return { date, dateRange, time, timeRange, dateTime, facets, framework }
}

interface AdaptiveBuilderInnerStageProps {
  readonly config: AdaptiveBuilderConfig
  readonly activeBreakpoint: Breakpoint
  readonly onSwitchBreakpoint?: ((bp: Breakpoint) => void) | undefined
}

function AdaptiveBuilderInnerStage({
  config,
  activeBreakpoint,
  onSwitchBreakpoint,
}: AdaptiveBuilderInnerStageProps) {
  const liveBreakpoint =
    useBreakpointValue(LIVE_BREAKPOINT_MAP) ?? activeBreakpoint
  const overlay = useAdaptiveOverlay()
  const drilldown = useDrilldown<BuilderDrilldownView>({ defaultView: "root" })
  const menuDrilldown = useDrilldown<string>({ defaultView: "root" })
  const navDrilldown = useDrilldown<string>({ defaultView: "root" })
  const section = useAdaptiveSelection<string>("overview")
  const staged = useStudioStagedPickers()
  const [domainState, setDomainState] = useState<StudioDomainState>(
    INITIAL_STUDIO_DOMAIN_STATE,
  )
  const patchDomainState = useCallback((update: StudioDomainPatch) => {
    setDomainState((prev) => ({
      ...prev,
      ...(typeof update === "function" ? update(prev) : update),
    }))
  }, [])

  const resolved = useMemo(() => resolveBuilderCascade(config), [config])
  const breadcrumbCollapseMap = useMemo(
    () => getEffectiveBreadcrumbCollapseMap(config),
    [config],
  )
  const transitionBreakpoints = useMemo(
    () => BUILDER_BREAKPOINTS.filter((bp) => resolved[bp].isTransition),
    [resolved],
  )
  const externalStagedContentIds = useMemo(() => {
    const ids = new Set<BuilderContentId>()
    for (const bp of BUILDER_BREAKPOINTS) {
      const pair = resolved[bp].effectivePair
      if (pair !== null && pairUsesStagedValueHook(pair))
        ids.add(pair.content.id)
    }
    return ids
  }, [resolved])

  const syncOverlay = configUsesOverlay(config) && config.includeOverlaySync
  let activeOverlay = overlay
  if (syncOverlay && externalStagedContentIds.size > 0) {
    const bound = new Set<object>()
    for (const id of externalStagedContentIds) {
      const ctrl = getStagedActions(id, staged)
      if (ctrl !== null && !bound.has(ctrl)) {
        bound.add(ctrl)
        activeOverlay = ctrl.bindOverlay(activeOverlay)
      }
    }
  }

  const contentCtx: StudioContentContext = {
    syncOverlay,
    onCloseOverlay: overlay.close,
    state: domainState,
    patch: patchDomainState,
    drilldown,
    menuDrilldown,
    navDrilldown,
    breadcrumbCollapseMap,
    staged,
    section,
    activeBreakpoint: liveBreakpoint,
    transitionBreakpoints,
    onSwitchBreakpoint,
  }
  const stageCtx: StageRenderContext = {
    contentCtx,
    activeOverlay,
    syncOverlay,
    externalStagedContentIds,
  }
  const branchProps: Partial<Record<Breakpoint, ReactNode>> = {}
  for (const bp of BUILDER_BREAKPOINTS) {
    const tier = resolved[bp]
    if (!tier.isTransition) continue
    branchProps[bp] =
      tier.effectivePair === null
        ? null
        : renderTierPair(tier.effectivePair, stageCtx)
  }

  const activePair = resolved[liveBreakpoint].effectivePair
  const drilldownPair =
    activePair !== null && pairUsesDrilldown(activePair)
      ? activePair
      : (BUILDER_BREAKPOINTS.map((bp) => resolved[bp].effectivePair).find(
          (pair): pair is EffectiveBuilderPair =>
            pair !== null && pairUsesDrilldown(pair),
        ) ?? null)
  const activeDrilldownStatus =
    drilldownPair?.content.id === "menu-list"
      ? menuDrilldown
      : drilldownPair?.content.id === "nav-list"
        ? navDrilldown
        : drilldown
  const stagedContentId =
    activePair !== null && externalStagedContentIds.has(activePair.content.id)
      ? activePair.content.id
      : ([...externalStagedContentIds][0] ?? null)
  const stagedSummary =
    stagedContentId !== null
      ? getStagedSummaryForContent(stagedContentId, staged)
      : null

  const visibleStatusChips = [
    syncOverlay ? `overlay.open: ${String(overlay.open)}` : null,
    configUsesDrilldown(config)
      ? `drilldown: ${activeDrilldownStatus.currentView} (depth ${activeDrilldownStatus.depth})`
      : null,
    configUsesStagedValue(config) && stagedSummary !== null
      ? `staged: ${stagedSummary.isDirty ? "dirty draft" : "synced"} (${stagedSummary.committedLabel})`
      : null,
    configUsesSelection(config)
      ? `section.value: "${String(section.value)}"`
      : null,
  ].filter((chip): chip is string => chip !== null)

  return (
    <div
      data-testid="adaptive-builder-live-output"
      className="flex min-h-56 w-full flex-col items-center justify-center gap-4 p-5"
    >
      <div className="flex w-full items-center justify-center">
        <Adaptive
          key={syncOverlay ? "synced" : "stateless"}
          overlay={syncOverlay ? activeOverlay : undefined}
          {...branchProps}
        />
      </div>
      {activePair === null ? (
        <div className="rounded-lg border border-dashed border-border px-4 py-3 text-center text-xs text-muted-foreground">
          Renders <code className="font-mono text-foreground">null</code> at{" "}
          <code className="font-mono text-foreground">{liveBreakpoint}</code>
        </div>
      ) : null}
      {visibleStatusChips.length > 0 ? (
        <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-muted-foreground">
          {visibleStatusChips.map((chip) => (
            <span
              key={chip}
              className="rounded-md border border-border bg-background px-2 py-0.5 font-mono"
            >
              {chip}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  )
}

export interface AdaptiveBuilderStageProps {
  readonly config: AdaptiveBuilderConfig
  readonly simulationMode: "simulated" | "window"
  readonly simulatedBreakpoint: Breakpoint
  readonly onSwitchBreakpoint?: ((bp: Breakpoint) => void) | undefined
}

function isAdaptiveBuilderConfig(
  value: unknown,
): value is AdaptiveBuilderConfig {
  const isObj = (v: unknown): v is Record<string, unknown> =>
    typeof v === "object" && v !== null && !Array.isArray(v)
  const isId = (v: unknown, cat: Readonly<Record<string, unknown>>) =>
    isObj(v) && typeof v.id === "string" && Object.hasOwn(cat, v.id)
  if (!isObj(value) || typeof value.includeOverlaySync !== "boolean")
    return false
  if (
    value.sessionNonce !== undefined &&
    (typeof value.sessionNonce !== "number" ||
      !Number.isFinite(value.sessionNonce))
  )
    return false
  if (!isObj(value.tiers)) return false
  const tiers = value.tiers
  if (!isObj(tiers.base)) return false
  if (
    !isId(tiers.base.container, BUILDER_CONTAINER_BY_ID) ||
    !isId(tiers.base.content, BUILDER_CONTENT_BY_ID)
  )
    return false
  return BUILDER_OVERRIDE_BREAKPOINTS.every((bp) => {
    const slot = tiers[bp]
    return (
      isObj(slot) &&
      (slot.container == null ||
        isId(slot.container, BUILDER_CONTAINER_BY_ID)) &&
      (slot.content == null || isId(slot.content, BUILDER_CONTENT_BY_ID))
    )
  })
}

/**
 * Live iframe stage rendered at `/preview/adaptive-builder`.
 * Uses the real iframe viewport (`window.matchMedia` via parent `ResponsiveProvider`)
 * and syncs `AdaptiveBuilderConfig` live over same-origin `postMessage`.
 */
export function AdaptiveBuilderPreviewFrame() {
  const [config, setConfig] = useState<AdaptiveBuilderConfig>(
    INITIAL_ADAPTIVE_BUILDER_CONFIG,
  )

  useEffect(() => {
    if (typeof window === "undefined") return
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return
      if (window.parent !== window && event.source !== window.parent) return
      const data = event.data as
        | { readonly type?: unknown; readonly payload?: unknown }
        | null
        | undefined
      if (
        data?.type === "systheme:preview-custom-payload" &&
        isAdaptiveBuilderConfig(data.payload)
      ) {
        setConfig(data.payload)
      }
    }
    window.addEventListener("message", handleMessage)
    return () => window.removeEventListener("message", handleMessage)
  }, [])

  return (
    <AdaptiveBuilderInnerStage
      key={config.sessionNonce ?? 0}
      config={config}
      activeBreakpoint="base"
      onSwitchBreakpoint={undefined}
    />
  )
}

export function AdaptiveBuilderStage({
  config,
  simulationMode,
  simulatedBreakpoint,
  onSwitchBreakpoint,
}: AdaptiveBuilderStageProps) {
  const providerBreakpoints = useMemo(
    () =>
      simulationMode === "simulated"
        ? buildSimulatedBreakpoints(simulatedBreakpoint)
        : getRealBreakpoints(),
    [simulatedBreakpoint, simulationMode],
  )

  return (
    <ResponsiveProvider
      breakpoints={providerBreakpoints}
      ssrBreakpoint={simulatedBreakpoint}
    >
      <AdaptiveBuilderInnerStage
        key={config.sessionNonce ?? 0}
        config={config}
        activeBreakpoint={simulatedBreakpoint}
        onSwitchBreakpoint={
          simulationMode === "simulated" ? onSwitchBreakpoint : undefined
        }
      />
    </ResponsiveProvider>
  )
}
