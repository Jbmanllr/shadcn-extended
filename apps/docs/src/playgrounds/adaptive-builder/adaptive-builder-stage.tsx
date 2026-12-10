"use client"

import { useEffect, useMemo, useState, type ReactNode } from "react"
import {
  ArchiveIcon,
  CalendarClockIcon,
  ClockIcon,
  ShieldAlertIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react"
import type { DateRange } from "react-day-picker"

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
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
import { Calendar } from "@/components/ui/calendar"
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
  DateTimePickerCalendar,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  TimePicker,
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
  TimeRangePickerContent,
  TimeRangePickerDuration,
  TimeRangePickerFooter,
  TimeRangePickerHeader,
  TimeRangePickerSlots,
  TimeRangePickerTitle,
  TimeRangePickerTrigger,
  TimeRangePickerValue,
} from "@/components/ui/time-range-picker"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { useAdaptiveSelection } from "@/hooks/use-adaptive-selection"
import { useDrilldown } from "@/hooks/use-drilldown"
import { useStagedValue } from "@/hooks/use-staged-value"
import type { Breakpoint } from "@/lib/responsive-config"
import type { TimeValue } from "@systheme/time/format"
import type { CompleteTimeRange } from "@systheme/time/range"

import {
  BUILDER_BREAKPOINTS,
  buildSimulatedBreakpoints,
  componentSupportsBreadcrumbTrail,
  componentSupportsDrilldown,
  configUsesDrilldown,
  configUsesOverlay,
  configUsesSelection,
  configUsesStagedValue,
  edgeToSwipeDirection,
  getRealBreakpoints,
  INITIAL_ADAPTIVE_BUILDER_CONFIG,
  resolveOverlayContent,
  type AdaptiveBuilderConfig,
  type BuilderSlotAssignment,
} from "./adaptive-builder-model"
import {
  BreakpointSwapper,
  FACET_ITEMS,
  formatDateRangeShort,
  formatDateShort,
  formatDateTimeShort,
  FRAMEWORK_OPTIONS,
  getOverlayHeaderCopy,
  INITIAL_STUDIO_DATE,
  INITIAL_STUDIO_DATE_RANGE,
  INITIAL_STUDIO_DATE_TIME,
  INITIAL_STUDIO_TIME,
  INITIAL_STUDIO_TIME_RANGE,
  NavbarMiniPreview,
  ScrollProgressMiniPreview,
  SELECTABLE_DOCS,
  SharedMenuItems,
  SharedNavItems,
  STUDIO_TIME_ZONE,
  StudioBreadcrumbTrailHost,
  StudioCollapsedBreadcrumbMenuList,
  StudioLayoutView,
  StudioOverlayPayloadBody,
  StudioSelectableRows,
  type BuilderDrilldownView,
  type StagedDraftSummary,
  type StudioBreadcrumbSegment,
  type StudioPayloadContext,
} from "./adaptive-builder-payloads"

interface StageRenderContext {
  readonly payload: StudioPayloadContext
  readonly overlay: ReturnType<typeof useAdaptiveOverlay>
  readonly activeOverlay: ReturnType<typeof useAdaptiveOverlay>
  readonly useDrilldownFlow: boolean
  readonly section: ReturnType<typeof useAdaptiveSelection<string>>
  readonly selectedProject: string
  readonly onSelectProject: (id: string) => void
  readonly committedDate: Date | undefined
  readonly onCommittedDateChange: (value: Date | undefined) => void
  readonly committedTime: TimeValue
  readonly onCommittedTimeChange: (value: TimeValue) => void
  readonly committedTimeRange: CompleteTimeRange | null
  readonly onCommittedTimeRangeChange: (value: CompleteTimeRange | null) => void
  readonly committedDateTime: Date | undefined
  readonly onCommittedDateTimeChange: (value: Date | undefined) => void
  readonly committedFacets: readonly string[]
  readonly onCommittedFacetsChange: (value: readonly string[]) => void
  readonly committedFramework: string | null
  readonly onCommittedFrameworkChange: (value: string | null) => void
  readonly byInputCount: number
  readonly onByInputSave: () => void
}

function renderBreadcrumbTrailBranch(
  assignment: BuilderSlotAssignment,
  ctx: StageRenderContext,
): ReactNode {
  const { payload, activeOverlay } = ctx
  const syncOverlay = payload.syncOverlay
  const rootProps = syncOverlay ? activeOverlay.root : {}
  const triggerProps = syncOverlay ? activeOverlay.trigger : {}
  const contentProps = syncOverlay ? activeOverlay.content : {}
  const headerCopy = getOverlayHeaderCopy("breadcrumb-trail")
  const swapper = (
    <BreakpointSwapper
      syncOverlay={syncOverlay}
      activeBreakpoint={payload.activeBreakpoint}
      explicitOverlayBreakpoints={payload.explicitOverlayBreakpoints}
      onSwitchBreakpoint={payload.onSwitchBreakpoint}
    />
  )

  return (
    <StudioBreadcrumbTrailHost
      activeId={payload.activeBreadcrumbId}
      onSelectSegment={payload.onSelectBreadcrumb}
      renderEllipsisOverlay={(
        collapsed: readonly StudioBreadcrumbSegment[],
      ) => {
        const triggerButton = (
          <button
            type="button"
            aria-label={`Show ${collapsed.length} collapsed breadcrumb${collapsed.length === 1 ? "" : "s"}`}
            className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
          />
        )
        const listNode = (
          <StudioCollapsedBreadcrumbMenuList
            collapsed={collapsed}
            activeId={payload.activeBreadcrumbId}
            onSelectSegment={payload.onSelectBreadcrumb}
            onCloseOverlay={payload.onCloseOverlay}
            swapper={swapper}
          />
        )

        switch (assignment.component) {
          case "drawer": {
            const edge = assignment.edge ?? "bottom"
            return (
              <Drawer
                {...rootProps}
                swipeDirection={edgeToSwipeDirection(edge)}
                showSwipeHandle={assignment.showSwipeHandle ?? true}
              >
                <DrawerTrigger {...triggerProps} render={triggerButton}>
                  <BreadcrumbEllipsis />
                </DrawerTrigger>
                <DrawerContent {...contentProps}>
                  <DrawerHeader>
                    <DrawerTitle>{headerCopy.title}</DrawerTitle>
                    <DrawerDescription>
                      {headerCopy.description}
                    </DrawerDescription>
                  </DrawerHeader>
                  <div className="overflow-y-auto px-4 pb-4">{listNode}</div>
                </DrawerContent>
              </Drawer>
            )
          }
          case "drawer-keyboard-shell": {
            const edge = assignment.edge ?? "bottom"
            return (
              <Drawer
                {...rootProps}
                swipeDirection={edgeToSwipeDirection(edge)}
                showSwipeHandle={assignment.showSwipeHandle ?? true}
              >
                <DrawerTrigger {...triggerProps} render={triggerButton}>
                  <BreadcrumbEllipsis />
                </DrawerTrigger>
                <DrawerKeyboardShell {...contentProps} edge={edge}>
                  <DrawerHeader>
                    <DrawerTitle>{headerCopy.title}</DrawerTitle>
                    <DrawerDescription>
                      {headerCopy.description}
                    </DrawerDescription>
                  </DrawerHeader>
                  <DrawerKeyboardShellBody>{listNode}</DrawerKeyboardShellBody>
                </DrawerKeyboardShell>
              </Drawer>
            )
          }
          case "sheet": {
            const side = assignment.edge ?? "right"
            return (
              <Sheet {...rootProps}>
                <SheetTrigger {...triggerProps} render={triggerButton}>
                  <BreadcrumbEllipsis />
                </SheetTrigger>
                <SheetContent
                  {...contentProps}
                  side={side}
                  showCloseButton={assignment.showCloseButton ?? true}
                >
                  <SheetHeader>
                    <SheetTitle>{headerCopy.title}</SheetTitle>
                    <SheetDescription>
                      {headerCopy.description}
                    </SheetDescription>
                  </SheetHeader>
                  <div className="overflow-y-auto px-4 pb-4">{listNode}</div>
                </SheetContent>
              </Sheet>
            )
          }
          case "dialog":
            return (
              <Dialog {...rootProps}>
                <DialogTrigger {...triggerProps} render={triggerButton}>
                  <BreadcrumbEllipsis />
                </DialogTrigger>
                <DialogContent
                  {...contentProps}
                  showCloseButton={assignment.showCloseButton ?? true}
                >
                  <DialogHeader>
                    <DialogTitle>{headerCopy.title}</DialogTitle>
                    <DialogDescription>
                      {headerCopy.description}
                    </DialogDescription>
                  </DialogHeader>
                  {listNode}
                </DialogContent>
              </Dialog>
            )
          case "popover": {
            const side = assignment.edge ?? "bottom"
            const align = assignment.align ?? "start"
            return (
              <Popover {...rootProps}>
                <PopoverTrigger {...triggerProps} render={triggerButton}>
                  <BreadcrumbEllipsis />
                </PopoverTrigger>
                <PopoverContent
                  {...contentProps}
                  side={side}
                  align={align}
                  className="w-64"
                >
                  <PopoverHeader>
                    <PopoverTitle>{headerCopy.title}</PopoverTitle>
                    <PopoverDescription>
                      {headerCopy.description}
                    </PopoverDescription>
                  </PopoverHeader>
                  {listNode}
                </PopoverContent>
              </Popover>
            )
          }
          case "dropdown-menu":
            return (
              <DropdownMenu {...rootProps}>
                <DropdownMenuTrigger {...triggerProps} render={triggerButton}>
                  <BreadcrumbEllipsis />
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  {...contentProps}
                  align="start"
                  className="w-52"
                >
                  {collapsed.map((item) => (
                    <MenuItem
                      key={item.id}
                      onClick={() => {
                        payload.onSelectBreadcrumb(item.id)
                        payload.onCloseOverlay()
                      }}
                    >
                      <span>{item.label}</span>
                      {item.id === payload.activeBreadcrumbId ? (
                        <Badge variant="secondary" className="ms-auto">
                          Current
                        </Badge>
                      ) : null}
                    </MenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )
          default:
            return <BreadcrumbEllipsis />
        }
      }}
    />
  )
}

function renderStageBranch(
  assignment: BuilderSlotAssignment,
  ctx: StageRenderContext,
): ReactNode {
  const { payload, activeOverlay, useDrilldownFlow, section } = ctx
  if (
    payload.overlayContent === "breadcrumb-trail" &&
    componentSupportsBreadcrumbTrail(assignment.component)
  ) {
    return renderBreadcrumbTrailBranch(assignment, ctx)
  }
  const syncOverlay = payload.syncOverlay
  const rootProps = syncOverlay ? activeOverlay.root : {}
  const activeDrilldown =
    payload.overlayContent === "menu-list"
      ? payload.menuDrilldown
      : payload.overlayContent === "nav-list"
        ? payload.navDrilldown
        : payload.drilldown
  const supportsDrilldown = componentSupportsDrilldown(assignment.component)
  const drilldownRootProps =
    useDrilldownFlow && supportsDrilldown
      ? activeDrilldown.bindOverlay(rootProps)
      : rootProps
  const triggerProps = syncOverlay ? activeOverlay.trigger : {}
  const contentProps = syncOverlay ? activeOverlay.content : {}
  const hoverCardContentProps = syncOverlay
    ? activeOverlay.hoverCardContent
    : {}
  const headerCopy = getOverlayHeaderCopy(payload.overlayContent)

  const overlayBody = (
    <StudioOverlayPayloadBody
      ctx={payload}
      supportsDrilldown={supportsDrilldown}
    />
  )

  const wrapBulkHost = (triggerNode: ReactNode): ReactNode =>
    payload.overlayContent === "bulk-actions" ? (
      <div className="flex w-full flex-col items-center gap-3">
        <StudioSelectableRows
          selectedDocIds={payload.selectedDocIds}
          onToggleDoc={payload.onToggleDoc}
          onToggleAllDocs={payload.onToggleAllDocs}
          lastBulkAction={payload.lastBulkAction}
        />
        {triggerNode}
      </div>
    ) : (
      triggerNode
    )

  const sharedMenuNode = (
    <SharedMenuItems
      pinned={payload.pinned}
      onPinnedChange={payload.onPinnedChange}
      density={payload.density}
      onDensityChange={payload.onDensityChange}
      onAction={payload.onMenuAction}
    />
  )

  const sharedNavNode = (
    <SharedNavItems
      activePath={payload.activePath}
      onSelectPath={payload.onActivePathChange}
    />
  )

  switch (assignment.component) {
    case "drawer": {
      const edge = assignment.edge ?? "bottom"
      const swipeDirection = edgeToSwipeDirection(edge)
      return wrapBulkHost(
        <Drawer
          {...drilldownRootProps}
          swipeDirection={swipeDirection}
          showSwipeHandle={assignment.showSwipeHandle ?? true}
        >
          <DrawerTrigger
            {...triggerProps}
            render={<Button variant="outline" />}
          >
            {headerCopy.triggerLabel} ({edge} Drawer)
          </DrawerTrigger>
          <DrawerContent {...contentProps}>
            {assignment.showCloseButton === true ? (
              <DrawerClose
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="absolute top-3 right-3"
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
            <div className="overflow-y-auto px-4">{overlayBody}</div>
            <DrawerFooter>
              {payload.useStagedFlow ? (
                <>
                  <Button variant="outline" onClick={payload.onDiscardStaged}>
                    Cancel
                  </Button>
                  <Button onClick={payload.onCommitStaged}>Apply</Button>
                </>
              ) : (
                <>
                  {(assignment.showFooterClose ?? true) ? (
                    <DrawerClose render={<Button variant="outline" />}>
                      Close
                    </DrawerClose>
                  ) : null}
                  <Button onClick={payload.onSave}>Save changes</Button>
                </>
              )}
            </DrawerFooter>
          </DrawerContent>
        </Drawer>,
      )
    }

    case "drawer-keyboard-shell": {
      const edge = assignment.edge ?? "bottom"
      const swipeDirection = edgeToSwipeDirection(edge)
      return wrapBulkHost(
        <Drawer
          {...drilldownRootProps}
          swipeDirection={swipeDirection}
          showSwipeHandle={assignment.showSwipeHandle ?? true}
        >
          <DrawerTrigger
            {...triggerProps}
            render={<Button variant="outline" />}
          >
            {headerCopy.triggerLabel} ({edge} KB Drawer)
          </DrawerTrigger>
          <DrawerKeyboardShell {...contentProps} edge={edge}>
            {assignment.showCloseButton === true ? (
              <DrawerClose
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="absolute top-3 right-3"
                  />
                }
              >
                <XIcon aria-hidden="true" />
                <span className="sr-only">Close</span>
              </DrawerClose>
            ) : null}
            <DrawerHeader>
              <DrawerTitle>{headerCopy.title}</DrawerTitle>
              <DrawerDescription>
                Virtual-keyboard safe DrawerKeyboardShell ({edge} edge).
              </DrawerDescription>
            </DrawerHeader>
            <DrawerKeyboardShellBody>{overlayBody}</DrawerKeyboardShellBody>
            <DrawerFooter>
              {payload.useStagedFlow ? (
                <>
                  <Button variant="outline" onClick={payload.onDiscardStaged}>
                    Cancel
                  </Button>
                  <Button onClick={payload.onCommitStaged}>Apply</Button>
                </>
              ) : (
                <>
                  {(assignment.showFooterClose ?? true) ? (
                    <DrawerClose render={<Button variant="outline" />}>
                      Close
                    </DrawerClose>
                  ) : null}
                  <Button onClick={payload.onSave}>Save changes</Button>
                </>
              )}
            </DrawerFooter>
          </DrawerKeyboardShell>
        </Drawer>,
      )
    }

    case "sheet": {
      const side = assignment.edge ?? "right"
      return wrapBulkHost(
        <Sheet {...drilldownRootProps}>
          <SheetTrigger {...triggerProps} render={<Button variant="outline" />}>
            {headerCopy.triggerLabel} ({side} Sheet)
          </SheetTrigger>
          <SheetContent
            {...contentProps}
            side={side}
            showCloseButton={assignment.showCloseButton ?? true}
          >
            <SheetHeader>
              <SheetTitle>{headerCopy.title}</SheetTitle>
              <SheetDescription>{headerCopy.description}</SheetDescription>
            </SheetHeader>
            <div className="overflow-y-auto px-4">{overlayBody}</div>
            <SheetFooter>
              {payload.useStagedFlow ? (
                <>
                  <Button variant="outline" onClick={payload.onDiscardStaged}>
                    Cancel
                  </Button>
                  <Button onClick={payload.onCommitStaged}>Apply</Button>
                </>
              ) : (
                <>
                  {(assignment.showFooterClose ?? true) ? (
                    <SheetClose render={<Button variant="outline" />}>
                      Close
                    </SheetClose>
                  ) : null}
                  <Button onClick={payload.onSave}>Save changes</Button>
                </>
              )}
            </SheetFooter>
          </SheetContent>
        </Sheet>,
      )
    }

    case "dialog":
      return wrapBulkHost(
        <Dialog {...drilldownRootProps}>
          <DialogTrigger
            {...triggerProps}
            render={<Button variant="outline" />}
          >
            {headerCopy.triggerLabel} (Dialog)
          </DialogTrigger>
          <DialogContent
            {...contentProps}
            showCloseButton={assignment.showCloseButton ?? true}
          >
            <DialogHeader>
              <DialogTitle>{headerCopy.title}</DialogTitle>
              <DialogDescription>{headerCopy.description}</DialogDescription>
            </DialogHeader>
            {overlayBody}
            <DialogFooter
              showCloseButton={
                !payload.useStagedFlow && (assignment.showFooterClose ?? true)
              }
            >
              {payload.useStagedFlow ? (
                <>
                  <Button variant="outline" onClick={payload.onDiscardStaged}>
                    Cancel
                  </Button>
                  <Button onClick={payload.onCommitStaged}>Apply</Button>
                </>
              ) : (
                <Button onClick={payload.onSave}>Save changes</Button>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>,
      )

    case "popover": {
      const side = assignment.edge ?? "bottom"
      const align = assignment.align ?? "start"
      return wrapBulkHost(
        <Popover {...rootProps}>
          <PopoverTrigger
            {...triggerProps}
            render={<Button variant="outline" />}
          >
            {headerCopy.triggerLabel} ({side}/{align})
          </PopoverTrigger>
          <PopoverContent
            {...contentProps}
            side={side}
            align={align}
            className="w-80"
          >
            <PopoverHeader>
              <PopoverTitle>{headerCopy.title}</PopoverTitle>
              <PopoverDescription>
                Stock Popover positioned at side=&quot;{side}&quot;,
                align=&quot;{align}&quot;.
              </PopoverDescription>
            </PopoverHeader>
            {overlayBody}
            <div className="mt-2 flex items-center justify-end gap-2 border-t border-border pt-3">
              {payload.useStagedFlow ? (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={payload.onDiscardStaged}
                  >
                    Cancel
                  </Button>
                  <Button size="sm" onClick={payload.onCommitStaged}>
                    Apply
                  </Button>
                </>
              ) : (
                <>
                  {syncOverlay && (assignment.showFooterClose ?? true) ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={activeOverlay.close}
                    >
                      Close
                    </Button>
                  ) : null}
                  <Button size="sm" onClick={payload.onSave}>
                    Save changes
                  </Button>
                </>
              )}
            </div>
          </PopoverContent>
        </Popover>,
      )
    }

    case "hover-card": {
      const side = assignment.edge ?? "bottom"
      const align = assignment.align ?? "start"
      return wrapBulkHost(
        <HoverCard {...rootProps}>
          <HoverCardTrigger
            {...triggerProps}
            render={<Button variant="outline" />}
          >
            Preview project ({side}/{align})
          </HoverCardTrigger>
          <HoverCardContent
            {...hoverCardContentProps}
            side={side}
            align={align}
            className="w-80"
          >
            <div className="flex flex-col gap-1">
              <p className="text-sm font-medium text-foreground">
                {payload.projectName}
              </p>
              <p className="text-xs text-muted-foreground">
                Stock HoverCard positioned at side=&quot;{side}&quot;,
                align=&quot;{align}&quot;.
              </p>
            </div>
            {overlayBody}
          </HoverCardContent>
        </HoverCard>,
      )
    }

    case "alert-dialog":
      return (
        <AlertDialog {...rootProps}>
          <AlertDialogTrigger
            {...triggerProps}
            render={<Button variant="destructive" />}
          >
            <ShieldAlertIcon aria-hidden="true" data-icon="inline-start" />
            Delete project (AlertDialog)
          </AlertDialogTrigger>
          <AlertDialogContent {...contentProps}>
            <AlertDialogHeader>
              <AlertDialogTitle>
                Delete &ldquo;{payload.projectName}&rdquo;?
              </AlertDialogTitle>
              <AlertDialogDescription>
                This permanently removes the project and its deployments.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={payload.onSave}>
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )

    case "alert-drawer": {
      const edge = assignment.edge ?? "bottom"
      return (
        <AlertDrawer {...rootProps} edge={edge}>
          <AlertDrawerTrigger
            {...triggerProps}
            render={<Button variant="destructive" />}
          >
            <ShieldAlertIcon aria-hidden="true" data-icon="inline-start" />
            Delete project ({edge} AlertDrawer)
          </AlertDrawerTrigger>
          <AlertDrawerContent {...contentProps} edge={edge}>
            <AlertDrawerHeader>
              <AlertDrawerTitle>
                Delete &ldquo;{payload.projectName}&rdquo;?
              </AlertDrawerTitle>
              <AlertDrawerDescription>
                Non-dismissible AlertDrawer ({edge} edge) with Cancel-first
                focus.
              </AlertDrawerDescription>
            </AlertDrawerHeader>
            <AlertDrawerFooter>
              <AlertDrawerCancel>Cancel</AlertDrawerCancel>
              <AlertDrawerAction onClick={payload.onSave}>
                Delete
              </AlertDrawerAction>
            </AlertDrawerFooter>
          </AlertDrawerContent>
        </AlertDrawer>
      )
    }

    case "dropdown-menu":
      return (
        <div className="flex flex-col items-center gap-2.5">
          <DropdownMenu {...rootProps}>
            <DropdownMenuTrigger
              {...triggerProps}
              render={<Button variant="outline" />}
            >
              Document actions (DropdownMenu)
            </DropdownMenuTrigger>
            <DropdownMenuContent
              {...contentProps}
              align="start"
              className="w-56"
            >
              {sharedMenuNode}
            </DropdownMenuContent>
          </DropdownMenu>
          <Badge variant="outline">
            Last: {payload.lastMenuAction} · {payload.density}
            {payload.pinned ? " · pinned" : ""}
          </Badge>
        </div>
      )

    case "context-menu":
      return (
        <div className="flex flex-col items-center gap-2.5">
          <ContextMenu>
            <ContextMenuTrigger>
              <div className="flex h-28 w-64 items-center justify-center rounded-xl border border-dashed border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                Right-click here (ContextMenu)
              </div>
            </ContextMenuTrigger>
            <ContextMenuContent className="w-56">
              {sharedMenuNode}
            </ContextMenuContent>
          </ContextMenu>
          <Badge variant="outline">
            Last: {payload.lastMenuAction} · {payload.density}
            {payload.pinned ? " · pinned" : ""}
          </Badge>
        </div>
      )

    case "menubar":
      return (
        <div className="flex flex-col items-center gap-2.5">
          <Menubar>
            <MenubarMenu>
              <MenubarTrigger>File</MenubarTrigger>
              <MenubarContent className="w-56">{sharedMenuNode}</MenubarContent>
            </MenubarMenu>
            <MenubarMenu>
              <MenubarTrigger>Edit</MenubarTrigger>
              <MenubarContent className="w-44">
                <MenuItem
                  onClick={() => {
                    payload.onMenuAction("Undo")
                  }}
                >
                  Undo
                </MenuItem>
                <MenuItem
                  onClick={() => {
                    payload.onMenuAction("Redo")
                  }}
                >
                  Redo
                </MenuItem>
              </MenubarContent>
            </MenubarMenu>
            <MenubarMenu>
              <MenubarTrigger>View</MenubarTrigger>
              <MenubarContent className="w-44">
                <MenuItem
                  onClick={() => {
                    payload.onMenuAction("Zoom in")
                  }}
                >
                  Zoom in
                </MenuItem>
                <MenuItem
                  onClick={() => {
                    payload.onMenuAction("Reset zoom")
                  }}
                >
                  Reset zoom
                </MenuItem>
              </MenubarContent>
            </MenubarMenu>
          </Menubar>
          <Badge variant="outline">
            Last: {payload.lastMenuAction} · {payload.density}
            {payload.pinned ? " · pinned" : ""}
          </Badge>
        </div>
      )

    case "navigation-menu":
      return (
        <div className="flex flex-col items-center gap-2.5">
          <NavigationMenu aria-label="Adaptive studio desktop navigation">
            <NavigationMenuList>{sharedNavNode}</NavigationMenuList>
          </NavigationMenu>
          <Badge variant="outline">Active route: {payload.activePath}</Badge>
        </div>
      )

    case "breadcrumb":
      return (
        <StudioBreadcrumbTrailHost
          activeId={payload.activeBreadcrumbId}
          onSelectSegment={payload.onSelectBreadcrumb}
        />
      )

    case "action-bar": {
      const position = assignment.actionBarPosition ?? "bottom"
      const anchor = assignment.actionBarAnchor ?? "center"
      const selectedCount = payload.selectedDocIds.length
      return (
        <div className="flex w-full flex-col items-center gap-3">
          <StudioSelectableRows
            selectedDocIds={payload.selectedDocIds}
            onToggleDoc={payload.onToggleDoc}
            onToggleAllDocs={payload.onToggleAllDocs}
            lastBulkAction={payload.lastBulkAction}
          />
          <ActionBar
            open={selectedCount > 0}
            onOpenChange={(nextOpen) => {
              if (!nextOpen) {
                payload.onClearDocs()
              }
            }}
            position={position}
            anchor={anchor}
          >
            <ActionBarContent aria-label="Studio selection actions">
              <ActionBarCount count={selectedCount}>
                {selectedCount} selected
              </ActionBarCount>
              <ActionBarSeparator />
              <ActionBarGroup>
                <ActionBarAction
                  onClick={() => {
                    payload.onRunBulkAction("Archived")
                  }}
                >
                  <ArchiveIcon aria-hidden="true" />
                  Archive
                </ActionBarAction>
                <ActionBarAction
                  onClick={() => {
                    payload.onRunBulkAction("Deleted")
                  }}
                >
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

    case "navbar":
      return <NavbarMiniPreview />

    case "scroll-progress":
      return <ScrollProgressMiniPreview edge={assignment.edge ?? "top"} />

    case "combobox":
      return (
        <div className="flex w-full max-w-xs flex-col gap-2">
          <Combobox
            items={FRAMEWORK_OPTIONS}
            value={ctx.committedFramework}
            onValueChange={(next) => {
              ctx.onCommittedFrameworkChange(
                typeof next === "string" ? next : null,
              )
            }}
          >
            <ComboboxInput
              placeholder="Search frameworks…"
              className="w-full"
            />
            <ComboboxContent>
              <ComboboxEmpty>No framework found.</ComboboxEmpty>
              <ComboboxList>
                {(item: string) => (
                  <ComboboxItem key={item} value={item}>
                    {item}
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ComboboxContent>
          </Combobox>
          <p className="text-xs text-muted-foreground">
            Selected:{" "}
            <span className="font-medium text-foreground">
              {ctx.committedFramework ?? "None"}
            </span>
          </p>
        </div>
      )

    case "select":
      return (
        <div className="flex w-full max-w-xs flex-col gap-2">
          <Select
            value={ctx.committedFramework ?? "React Router"}
            onValueChange={(next) => {
              ctx.onCommittedFrameworkChange(next)
            }}
          >
            <SelectTrigger aria-label="Target framework" className="w-full">
              <SelectValue placeholder="Choose framework" />
            </SelectTrigger>
            <SelectContent>
              {FRAMEWORK_OPTIONS.map((option) => (
                <SelectItem key={option} value={option}>
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            Selected:{" "}
            <span className="font-medium text-foreground">
              {ctx.committedFramework ?? "None"}
            </span>
          </p>
        </div>
      )

    case "calendar":
      return (
        <div className="flex flex-col items-center gap-2">
          <div
            data-slot="card-content"
            className="rounded-xl border border-border bg-card p-1"
          >
            <Calendar
              mode="single"
              selected={ctx.committedDate}
              onSelect={ctx.onCommittedDateChange}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Selected:{" "}
            <span className="font-medium text-foreground">
              {formatDateShort(ctx.committedDate)}
            </span>
          </p>
        </div>
      )

    case "time-picker":
      return (
        <div className="flex flex-col items-center gap-2">
          <TimePicker
            value={ctx.committedTime}
            onValueChange={ctx.onCommittedTimeChange}
            locale="en-US"
            hourCycle={12}
            minuteStep={5}
          >
            <TimePickerTrigger className="w-44">
              <ClockIcon data-icon="inline-start" aria-hidden="true" />
              <TimePickerValue placeholder="Pick a time" />
            </TimePickerTrigger>
            <TimePickerContent align="start">
              <TimePickerHeader>
                <TimePickerTitle>Meeting time</TimePickerTitle>
              </TimePickerHeader>
              <TimePickerColumns />
              <TimePickerFooter visibility="always">
                <TimePickerNow className="me-auto" />
              </TimePickerFooter>
            </TimePickerContent>
          </TimePicker>
          <span className="font-mono text-xs text-muted-foreground">
            Committed: {ctx.committedTime ?? "empty"}
          </span>
        </div>
      )

    case "time-range-picker":
      return (
        <div className="flex flex-col items-center gap-2">
          <TimeRangePicker
            value={ctx.committedTimeRange}
            onValueChange={ctx.onCommittedTimeRangeChange}
            min="08:00"
            max="18:00"
            minuteStep={30}
          >
            <TimeRangePickerTrigger className="w-56">
              <ClockIcon data-icon="inline-start" aria-hidden="true" />
              <TimeRangePickerValue placeholder="Pick a time range" />
            </TimeRangePickerTrigger>
            <TimeRangePickerContent align="start">
              <TimeRangePickerHeader>
                <TimeRangePickerTitle>Focus block</TimeRangePickerTitle>
              </TimeRangePickerHeader>
              <TimeRangePickerSlots
                aria-label="Standalone time range slots"
                className="grid-cols-3"
              />
              <TimeRangePickerFooter visibility="always">
                <TimeRangePickerDuration />
              </TimeRangePickerFooter>
            </TimeRangePickerContent>
          </TimeRangePicker>
          <span className="font-mono text-xs text-muted-foreground">
            Committed:{" "}
            {ctx.committedTimeRange !== null
              ? `${ctx.committedTimeRange.from} – ${ctx.committedTimeRange.to}`
              : "empty"}
          </span>
        </div>
      )

    case "date-time-picker":
      return (
        <div className="flex flex-col items-center gap-2">
          <DateTimePicker
            value={ctx.committedDateTime}
            onValueChange={ctx.onCommittedDateTimeChange}
            timeZone={STUDIO_TIME_ZONE}
            locale="en-US"
            hourCycle={12}
            minuteStep={15}
          >
            <DateTimePickerTrigger className="w-60">
              <CalendarClockIcon data-icon="inline-start" aria-hidden="true" />
              <DateTimePickerValue placeholder="Pick date & time" />
            </DateTimePickerTrigger>
            <DateTimePickerContent align="start">
              <div className="flex flex-col sm:flex-row">
                <DateTimePickerCalendar className="mx-auto sm:mx-0" />
                <div className="border-t border-border p-2 sm:border-t-0 sm:border-s">
                  <DateTimePickerTimeColumns />
                </div>
              </div>
              <DateTimePickerFooter visibility="always">
                <DateTimePickerNow className="me-auto" />
              </DateTimePickerFooter>
            </DateTimePickerContent>
          </DateTimePicker>
          <span className="font-mono text-xs text-muted-foreground">
            Committed: {formatDateTimeShort(ctx.committedDateTime)}
          </span>
        </div>
      )

    case "faceted-filter":
      return (
        <div className="flex flex-col items-center gap-2">
          <FacetedFilter
            title="Status"
            items={FACET_ITEMS}
            value={ctx.committedFacets}
            onValueChange={ctx.onCommittedFacetsChange}
          >
            <FacetedFilterTrigger />
            <FacetedFilterContent className="w-64">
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
              </FacetedFilterFooter>
            </FacetedFilterContent>
          </FacetedFilter>
          <span className="text-xs text-muted-foreground">
            Active: {ctx.committedFacets.join(", ") || "None"}
          </span>
        </div>
      )

    case "accordion":
      return (
        <div className="w-full max-w-md rounded-xl border border-border bg-card p-3">
          <Accordion {...section.accordion}>
            <AccordionItem value="overview">
              <AccordionTrigger>Overview</AccordionTrigger>
              <AccordionContent>
                Workspace <strong>{payload.projectName}</strong> ships 15
                adaptive components with 0 B unused overlay defaults.
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="members">
              <AccordionTrigger>Members (3)</AccordionTrigger>
              <AccordionContent>
                Clara Moreau, Nadia Benali, and Liam Chen have maintain access.
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="billing">
              <AccordionTrigger>Billing</AccordionTrigger>
              <AccordionContent>
                Open-source workspace — active selection syncs seamlessly when
                switching to Tabs.
              </AccordionContent>
            </AccordionItem>
          </Accordion>
          <div className="mt-2 flex items-center justify-between border-t border-border pt-2.5 text-xs text-muted-foreground">
            <span>
              Active:{" "}
              <strong className="text-foreground">
                {String(section.value)}
              </strong>
            </span>
            <Button
              size="xs"
              variant="outline"
              onClick={() => {
                section.setValue(
                  section.value === "overview"
                    ? "members"
                    : section.value === "members"
                      ? "billing"
                      : "overview",
                )
              }}
            >
              Next section
            </Button>
          </div>
        </div>
      )

    case "tabs": {
      const orientation = assignment.orientation ?? "horizontal"
      return (
        <div className="w-full max-w-lg rounded-xl border border-border bg-card p-4">
          <Tabs {...section.tabs} orientation={orientation}>
            <TabsList>
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="members">Members</TabsTrigger>
              <TabsTrigger value="billing">Billing</TabsTrigger>
            </TabsList>
            <TabsContent value="overview">
              <div className="rounded-lg border border-border/60 bg-muted/30 p-3 text-sm text-muted-foreground">
                Workspace{" "}
                <span className="font-medium text-foreground">
                  {payload.projectName}
                </span>{" "}
                ships 15 adaptive components with 0 B unused overlay defaults.
              </div>
            </TabsContent>
            <TabsContent value="members">
              <div className="rounded-lg border border-border/60 bg-muted/30 p-3 text-sm text-muted-foreground">
                Clara Moreau, Nadia Benali, and Liam Chen have maintain access.
              </div>
            </TabsContent>
            <TabsContent value="billing">
              <div className="rounded-lg border border-border/60 bg-muted/30 p-3 text-sm text-muted-foreground">
                Open-source workspace — switch back to Accordion to verify the
                active tab stays preserved.
              </div>
            </TabsContent>
          </Tabs>
          <div className="mt-3 flex items-center justify-between border-t border-border pt-2.5 text-xs text-muted-foreground">
            <span>
              Active:{" "}
              <strong className="text-foreground">
                {String(section.value)}
              </strong>
            </span>
            <Button
              size="xs"
              variant="outline"
              onClick={() => {
                section.setValue(
                  section.value === "overview"
                    ? "members"
                    : section.value === "members"
                      ? "billing"
                      : "overview",
                )
              }}
            >
              Next tab
            </Button>
          </div>
        </div>
      )
    }

    case "card-list":
    case "data-table":
    case "split-workbench":
    case "inline-panel":
    case "command-panel":
    case "by-input":
      return (
        <StudioLayoutView
          kind={assignment.component}
          payload={payload}
          selectedProject={ctx.selectedProject}
          onSelectProject={ctx.onSelectProject}
          byInputCount={ctx.byInputCount}
          onByInputSave={ctx.onByInputSave}
        />
      )

    case "none":
      return null
  }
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
  const overlay = useAdaptiveOverlay()
  const drilldown = useDrilldown<BuilderDrilldownView>({ defaultView: "root" })
  const menuDrilldown = useDrilldown<string>({ defaultView: "root" })
  const navDrilldown = useDrilldown<string>({ defaultView: "root" })
  const section = useAdaptiveSelection<string>("overview")

  // Form & layout state
  const [projectName, setProjectName] = useState("Systheme Studio")
  const [projectRole, setProjectRole] = useState("Design Systems Lead")
  const [savedCount, setSavedCount] = useState(0)
  const [pushEnabled, setPushEnabled] = useState(true)
  const [quietEnabled, setQuietEnabled] = useState(true)
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(true)
  const [selectedProject, setSelectedProject] = useState("systheme-core")
  const [lastCommand, setLastCommand] = useState<string | null>(null)
  const [byInputCount, setByInputCount] = useState(0)

  // Shared Menu & Nav state
  const [pinned, setPinned] = useState(true)
  const [density, setDensity] = useState("comfortable")
  const [lastMenuAction, setLastMenuAction] = useState("None")
  const [activePath, setActivePath] = useState("#analytics")
  const [activeBreadcrumbId, setActiveBreadcrumbId] = useState("breadcrumb")

  // Shared Bulk selection state
  const [selectedDocIds, setSelectedDocIds] = useState<readonly string[]>([
    "doc-1",
    "doc-2",
  ])
  const [lastBulkAction, setLastBulkAction] = useState("None")

  // Shared Picker committed state
  const [committedDate, setCommittedDate] = useState<Date | undefined>(
    INITIAL_STUDIO_DATE,
  )
  const [committedDateRange, setCommittedDateRange] = useState<
    DateRange | undefined
  >(INITIAL_STUDIO_DATE_RANGE)
  const [committedTime, setCommittedTime] =
    useState<TimeValue>(INITIAL_STUDIO_TIME)
  const [committedTimeRange, setCommittedTimeRange] =
    useState<CompleteTimeRange | null>(INITIAL_STUDIO_TIME_RANGE)
  const [committedDateTime, setCommittedDateTime] = useState<Date | undefined>(
    INITIAL_STUDIO_DATE_TIME,
  )
  const [committedFacets, setCommittedFacets] = useState<readonly string[]>([
    "todo",
  ])
  const [committedFramework, setCommittedFramework] = useState<string | null>(
    "React Router",
  )

  // Staged draft controllers (for useStagedValue toggle)
  const stagedDate = useStagedValue<Date | undefined>({
    value: committedDate,
    onValueChange: setCommittedDate,
    isEqual: (a, b) => a?.getTime() === b?.getTime(),
  })
  const stagedDateRange = useStagedValue<DateRange | undefined>({
    value: committedDateRange,
    onValueChange: setCommittedDateRange,
    isEqual: (a, b) =>
      a?.from?.getTime() === b?.from?.getTime() &&
      a?.to?.getTime() === b?.to?.getTime(),
  })
  const stagedTime = useStagedValue<TimeValue>({
    value: committedTime,
    onValueChange: setCommittedTime,
  })
  const stagedTimeRange = useStagedValue<CompleteTimeRange | null>({
    value: committedTimeRange,
    onValueChange: setCommittedTimeRange,
    isEqual: (a, b) => a?.from === b?.from && a?.to === b?.to,
  })
  const stagedDateTime = useStagedValue<Date | undefined>({
    value: committedDateTime,
    onValueChange: setCommittedDateTime,
    isEqual: (a, b) => a?.getTime() === b?.getTime(),
  })
  const stagedFacets = useStagedValue<readonly string[]>({
    value: committedFacets,
    onValueChange: setCommittedFacets,
    isEqual: (a, b) =>
      a.length === b.length && a.every((item, idx) => item === b[idx]),
  })
  const stagedFramework = useStagedValue<string | null>({
    value: committedFramework,
    onValueChange: setCommittedFramework,
  })

  const hasOverlay = configUsesOverlay(config)
  const syncOverlay = hasOverlay && config.includeOverlaySync
  const overlayContent = resolveOverlayContent(config)
  const useDrilldownFlow = configUsesDrilldown(config)
  const useStagedFlow = configUsesStagedValue(config)
  const hasSelection = configUsesSelection(config)

  // Bind active staged controller to overlay so dismissing discards uncommitted drafts
  const activeStagedHandle = useMemo(() => {
    if (!useStagedFlow) {
      return null
    }
    switch (overlayContent) {
      case "calendar":
        return {
          bindOverlay: stagedDate.bindOverlay,
          commit: () => {
            stagedDate.commit()
          },
          discard: () => {
            stagedDate.discard()
          },
          summary: {
            isDirty: stagedDate.isDirty,
            draftLabel: formatDateShort(stagedDate.draft),
            committedLabel: formatDateShort(stagedDate.committed),
          } satisfies StagedDraftSummary,
        }
      case "calendar-range":
        return {
          bindOverlay: stagedDateRange.bindOverlay,
          commit: () => {
            stagedDateRange.commit()
          },
          discard: () => {
            stagedDateRange.discard()
          },
          summary: {
            isDirty: stagedDateRange.isDirty,
            draftLabel: formatDateRangeShort(stagedDateRange.draft),
            committedLabel: formatDateRangeShort(stagedDateRange.committed),
          } satisfies StagedDraftSummary,
        }
      case "time-picker":
        return {
          bindOverlay: stagedTime.bindOverlay,
          commit: () => {
            stagedTime.commit()
          },
          discard: () => {
            stagedTime.discard()
          },
          summary: {
            isDirty: stagedTime.isDirty,
            draftLabel: stagedTime.draft ?? "None",
            committedLabel: stagedTime.committed ?? "None",
          } satisfies StagedDraftSummary,
        }
      case "time-range-picker":
        return {
          bindOverlay: stagedTimeRange.bindOverlay,
          commit: () => {
            stagedTimeRange.commit()
          },
          discard: () => {
            stagedTimeRange.discard()
          },
          summary: {
            isDirty: stagedTimeRange.isDirty,
            draftLabel:
              stagedTimeRange.draft !== null
                ? `${stagedTimeRange.draft.from} – ${stagedTimeRange.draft.to}`
                : "None",
            committedLabel:
              stagedTimeRange.committed !== null
                ? `${stagedTimeRange.committed.from} – ${stagedTimeRange.committed.to}`
                : "None",
          } satisfies StagedDraftSummary,
        }
      case "date-time-picker":
        return {
          bindOverlay: stagedDateTime.bindOverlay,
          commit: () => {
            stagedDateTime.commit()
          },
          discard: () => {
            stagedDateTime.discard()
          },
          summary: {
            isDirty: stagedDateTime.isDirty,
            draftLabel: formatDateTimeShort(stagedDateTime.draft),
            committedLabel: formatDateTimeShort(stagedDateTime.committed),
          } satisfies StagedDraftSummary,
        }
      case "faceted-filter":
        return {
          bindOverlay: stagedFacets.bindOverlay,
          commit: () => {
            stagedFacets.commit()
          },
          discard: () => {
            stagedFacets.discard()
          },
          summary: {
            isDirty: stagedFacets.isDirty,
            draftLabel: stagedFacets.draft.join(", ") || "None",
            committedLabel: stagedFacets.committed.join(", ") || "None",
          } satisfies StagedDraftSummary,
        }
      case "combobox-inline":
        return {
          bindOverlay: stagedFramework.bindOverlay,
          commit: () => {
            stagedFramework.commit()
          },
          discard: () => {
            stagedFramework.discard()
          },
          summary: {
            isDirty: stagedFramework.isDirty,
            draftLabel: stagedFramework.draft ?? "None",
            committedLabel: stagedFramework.committed ?? "None",
          } satisfies StagedDraftSummary,
        }
      default:
        return null
    }
  }, [
    overlayContent,
    stagedDate,
    stagedDateRange,
    stagedDateTime,
    stagedFacets,
    stagedFramework,
    stagedTime,
    stagedTimeRange,
    useStagedFlow,
  ])

  const activeOverlay =
    activeStagedHandle !== null && syncOverlay
      ? activeStagedHandle.bindOverlay(overlay)
      : overlay

  const explicitOverlayBreakpoints = useMemo(
    () => BUILDER_BREAKPOINTS.filter((bp) => config.tiers[bp] !== null),
    [config.tiers],
  )

  const payload: StudioPayloadContext = {
    overlayContent,
    syncOverlay,
    useStagedFlow,
    stagedSummary: activeStagedHandle?.summary ?? null,
    onCommitStaged: () => {
      activeStagedHandle?.commit()
      overlay.close()
    },
    onDiscardStaged: () => {
      activeStagedHandle?.discard()
      overlay.close()
    },
    onCloseOverlay: overlay.close,
    projectName,
    onProjectNameChange: setProjectName,
    projectRole,
    onProjectRoleChange: setProjectRole,
    savedCount,
    onSave: () => {
      setSavedCount((prev) => prev + 1)
    },
    drilldown,
    menuDrilldown,
    navDrilldown,
    pushEnabled,
    onPushEnabledChange: setPushEnabled,
    quietEnabled,
    onQuietEnabledChange: setQuietEnabled,
    twoFactorEnabled,
    onTwoFactorEnabledChange: setTwoFactorEnabled,
    menuSubMode: config.menuSubMode ?? "drilldown",
    pinned,
    onPinnedChange: setPinned,
    density,
    onDensityChange: setDensity,
    lastMenuAction,
    onMenuAction: setLastMenuAction,
    navMode: config.navMode ?? "drilldown",
    activePath,
    onActivePathChange: setActivePath,
    activeBreadcrumbId,
    onSelectBreadcrumb: setActiveBreadcrumbId,
    lastCommand,
    onSelectCommand: setLastCommand,
    overlayDate: useStagedFlow ? stagedDate.draft : committedDate,
    onOverlayDateChange: useStagedFlow ? stagedDate.setDraft : setCommittedDate,
    overlayDateRange: useStagedFlow
      ? stagedDateRange.draft
      : committedDateRange,
    onOverlayDateRangeChange: useStagedFlow
      ? stagedDateRange.setDraft
      : setCommittedDateRange,
    overlayTime: useStagedFlow ? stagedTime.draft : committedTime,
    onOverlayTimeChange: useStagedFlow ? stagedTime.setDraft : setCommittedTime,
    overlayTimeRange: useStagedFlow
      ? stagedTimeRange.draft
      : committedTimeRange,
    onOverlayTimeRangeChange: useStagedFlow
      ? stagedTimeRange.setDraft
      : setCommittedTimeRange,
    overlayDateTime: useStagedFlow ? stagedDateTime.draft : committedDateTime,
    onOverlayDateTimeChange: useStagedFlow
      ? stagedDateTime.setDraft
      : setCommittedDateTime,
    overlayFacets: useStagedFlow ? stagedFacets.draft : committedFacets,
    onOverlayFacetsChange: useStagedFlow
      ? stagedFacets.setDraft
      : setCommittedFacets,
    overlayFramework: useStagedFlow
      ? stagedFramework.draft
      : committedFramework,
    onOverlayFrameworkChange: useStagedFlow
      ? stagedFramework.setDraft
      : setCommittedFramework,
    selectedDocIds,
    onToggleDoc: (id) => {
      setSelectedDocIds((prev) =>
        prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
      )
    },
    onToggleAllDocs: () => {
      setSelectedDocIds((prev) =>
        prev.length === SELECTABLE_DOCS.length
          ? []
          : SELECTABLE_DOCS.map((doc) => doc.id),
      )
    },
    onClearDocs: () => {
      setSelectedDocIds([])
    },
    onRunBulkAction: (action) => {
      setLastBulkAction(`${action} (${selectedDocIds.length})`)
      setSelectedDocIds([])
    },
    lastBulkAction,
    activeBreakpoint,
    explicitOverlayBreakpoints,
    onSwitchBreakpoint,
  }

  const stageCtx: StageRenderContext = {
    payload,
    overlay,
    activeOverlay,
    useDrilldownFlow,
    section,
    selectedProject,
    onSelectProject: setSelectedProject,
    committedDate,
    onCommittedDateChange: setCommittedDate,
    committedTime,
    onCommittedTimeChange: setCommittedTime,
    committedTimeRange,
    onCommittedTimeRangeChange: setCommittedTimeRange,
    committedDateTime,
    onCommittedDateTimeChange: setCommittedDateTime,
    committedFacets,
    onCommittedFacetsChange: setCommittedFacets,
    committedFramework,
    onCommittedFrameworkChange: setCommittedFramework,
    byInputCount,
    onByInputSave: () => {
      setByInputCount((prev) => prev + 1)
    },
  }

  const branchProps: Partial<Record<Breakpoint, ReactNode>> = {}
  for (const bp of BUILDER_BREAKPOINTS) {
    const entry = config.tiers[bp]
    if (entry !== null) {
      branchProps[bp] = renderStageBranch(entry, stageCtx)
    }
  }

  const rendered = (
    <Adaptive
      key={syncOverlay ? "synced" : "stateless"}
      overlay={syncOverlay ? activeOverlay : undefined}
      base={branchProps.base}
      sm={branchProps.sm}
      md={branchProps.md}
      lg={branchProps.lg}
      xl={branchProps.xl}
      {...(branchProps["2xl"] !== undefined
        ? { "2xl": branchProps["2xl"] }
        : {})}
    />
  )

  const activeDrilldownStatus =
    overlayContent === "menu-list"
      ? menuDrilldown
      : overlayContent === "nav-list"
        ? navDrilldown
        : drilldown

  return (
    <div
      data-testid="adaptive-builder-live-output"
      className="flex min-h-56 w-full flex-col items-center justify-center gap-4 p-5"
    >
      <div className="flex w-full items-center justify-center">
        {rendered === null ? (
          <div className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-xs text-muted-foreground">
            Renders <code className="font-mono text-foreground">null</code> at
            this breakpoint
          </div>
        ) : (
          rendered
        )}
      </div>

      {syncOverlay || useDrilldownFlow || useStagedFlow || hasSelection ? (
        <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-muted-foreground">
          {syncOverlay ? (
            <span className="rounded-md border border-border bg-background px-2 py-0.5 font-mono">
              overlay.open: {String(overlay.open)}
            </span>
          ) : null}
          {useDrilldownFlow ? (
            <span className="rounded-md border border-border bg-background px-2 py-0.5 font-mono">
              drilldown: {activeDrilldownStatus.currentView} (depth{" "}
              {activeDrilldownStatus.depth})
            </span>
          ) : null}
          {useStagedFlow && activeStagedHandle !== null ? (
            <span className="rounded-md border border-border bg-background px-2 py-0.5 font-mono">
              staged:{" "}
              {activeStagedHandle.summary.isDirty ? "dirty draft" : "synced"} (
              {activeStagedHandle.summary.committedLabel})
            </span>
          ) : null}
          {hasSelection ? (
            <span className="rounded-md border border-border bg-background px-2 py-0.5 font-mono">
              section.value: &quot;{String(section.value)}&quot;
            </span>
          ) : null}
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
  if (typeof value !== "object" || value === null) {
    return false
  }
  const candidate = value as Record<string, unknown>
  return (
    typeof candidate.includeOverlaySync === "boolean" &&
    (candidate.includeDrilldown === undefined ||
      typeof candidate.includeDrilldown === "boolean") &&
    (candidate.overlayContent === undefined ||
      typeof candidate.overlayContent === "string") &&
    (candidate.includeStagedValue === undefined ||
      typeof candidate.includeStagedValue === "boolean") &&
    (candidate.menuSubMode === undefined ||
      typeof candidate.menuSubMode === "string") &&
    (candidate.navMode === undefined ||
      typeof candidate.navMode === "string") &&
    typeof candidate.tiers === "object" &&
    candidate.tiers !== null
  )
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
    if (typeof window === "undefined") {
      return
    }
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) {
        return
      }
      if (window.parent !== window && event.source !== window.parent) {
        return
      }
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
    return () => {
      window.removeEventListener("message", handleMessage)
    }
  }, [])

  return (
    <AdaptiveBuilderInnerStage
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
        config={config}
        activeBreakpoint={simulatedBreakpoint}
        onSwitchBreakpoint={
          simulationMode === "simulated" ? onSwitchBreakpoint : undefined
        }
      />
    </ResponsiveProvider>
  )
}
