"use client"

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { maxListWidth, minListWidth } from "./menus-nav/overflow/policy"
import { OverflowStage } from "./menus-nav/overflow/stage"
import { PREVIEW_READY_MESSAGE_TYPE } from "../../lib/preview-protocol"
import { ArchiveIcon, ShieldAlertIcon, Trash2Icon, XIcon } from "lucide-react"
import type { DateRange } from "react-day-picker"
import {
  ActionBar,
  ActionBarAction,
  ActionBarClear,
  ActionBarContent,
  ActionBarCount,
  ActionBarGroup,
  ActionBarSeparator,
} from "@/components/ui/shadcn-extended/action-bar"
import {
  sharesTimeRangePicker,
  STUDIO_TIMES,
} from "./adaptive-builder-temporal"
import {
  TimeRangePicker,
  TimeRangePickerPanel,
  TimeRangePickerField,
  TimeRangePickerSlots,
  TimeRangePickerCancel,
  TimeRangePickerApply,
  TimeRangePickerValue,
} from "@/components/ui/shadcn-extended/time-range-picker"
import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import { Badge } from "@/components/ui/badge"
import { BreadcrumbEllipsis } from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
} from "@/components/ui/context-menu"
import {
  Dialog,
  DialogClose,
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
} from "@/components/ui/shadcn-extended/drawer-keyboard-shell"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card"
import {
  NavList,
  useNavListSession,
} from "@/components/ui/shadcn-extended/nav-list"
import {
  MenuItem,
  MenuList,
  useMenuListSession,
} from "@/components/ui/shadcn-extended/menu-list"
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
import { ResponsiveProvider } from "@/components/ui/shadcn-extended/responsive-provider"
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
  useAdaptiveOverlay,
  type AdaptiveOverlayRootProps,
} from "@/hooks/use-adaptive-overlay"
import { useAdaptiveSelection } from "@/hooks/use-adaptive-selection"
import { useDrilldown } from "@/hooks/use-drilldown"
import { useBreakpointValue } from "@/hooks/use-responsive-surface"
import { useStagedValue } from "@/hooks/use-staged-value"
import type { Breakpoint } from "@/lib/responsive-config"
import { edgeToDrawerSwipeDirection } from "@/lib/runtime-primitives"
import type { CalendarDate, Time, ZonedDateTime } from "@internationalized/date"
import {
  BUILDER_BREAKPOINTS,
  isBuilderContainerId,
  isPairCompatible,
  isStudioContentId,
  buildSimulatedBreakpoints,
  configUsesOverlay,
  isLayoutContainer,
  getEffectiveBreadcrumbCollapseMap,
  getRealBreakpoints,
  groupSurfaceTiers,
  INITIAL_ADAPTIVE_BUILDER_CONFIG,
  pairSupportsStaged,
  pairUsesNativeStaging,
  pairUsesStagedValueHook,
  resolveBuilderCascade,
  resolvePersistentTriggerHost,
  type AdaptiveBuilderConfig,
  type BuilderContainerId,
  type BuilderContentId,
  FRAMEWORK_OPTIONS,
  type EffectiveBuilderPair,
  type PersistentTriggerHostKind,
  type ResolvedBuilderTier,
} from "./adaptive-builder-model"
import {
  BreakpointSwapper,
  FRAMEWORK_SELECT_ITEMS,
  getContentHeaderCopy,
  getStagedSummaryForContent,
  INITIAL_STUDIO_DATE,
  INITIAL_STUDIO_DATE_RANGE,
  INITIAL_STUDIO_DATE_TIME,
  INITIAL_STUDIO_DOMAIN_STATE,
  INITIAL_PICKER_DATE,
  INITIAL_PICKER_DATES,
  INITIAL_STUDIO_TIME,
  INITIAL_STUDIO_TIME_RANGE,
  SharedMenuItems,
  SharedNavItems,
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

import {
  StageBadgeFrame,
  menuStatusLabel,
  StagedActionButtons,
  renderContentBody,
  toNoModalRootProps,
  toBooleanModalRootProps,
  getStagedActions,
  resolveDrilldownRootProps,
  StudioAlertSurface,
  renderNativePopoverFastPath,
  type StageRenderContext,
} from "./adaptive-builder-stage-surfaces"

const LIVE_BREAKPOINT_MAP = Object.freeze(
  Object.fromEntries(BUILDER_BREAKPOINTS.map((bp) => [bp, bp])),
) as Readonly<Record<Breakpoint, Breakpoint>>

interface OverlayShellOverrides {
  readonly triggerRender?: React.ReactElement | undefined
  readonly triggerChildren?: ReactNode | undefined
  readonly bodyOverride?: ReactNode | undefined
  readonly hideFooter?: boolean | undefined
  readonly hideTrigger?: boolean | undefined
  readonly titleOverride?: string | undefined
  readonly descriptionOverride?: string | undefined
}

function RangePanel() {
  return (
    <TimeRangePickerPanel>
      <TimeRangePickerField bound="start" aria-label="Start time" />
      <TimeRangePickerSlots
        bound="start"
        aria-label="Start options"
        className="max-h-36 grid-cols-3"
      />
      <TimeRangePickerField bound="end" aria-label="End time" />
      <TimeRangePickerSlots
        bound="end"
        aria-label="End options"
        className="max-h-36 grid-cols-3"
      />
    </TimeRangePickerPanel>
  )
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
  const noSelection =
    content.id === "bulk-actions" && !contentCtx.state.selectedDocIds.length
  const session =
    content.id === "nav-list"
      ? ctx.nav
      : content.id === "menu-list"
        ? ctx.menu
        : activeOverlay
  const sessionContent = syncOverlay ? session.content : {}
  const focusAfterAction = { finalFocus: ctx.getSelectAllButton }
  const contentProps = {
    ...(noSelection
      ? syncOverlay
        ? activeOverlay.getContentProps(focusAfterAction)
        : focusAfterAction
      : sessionContent),
    "data-surface": container.id,
    "data-edge": container.edge,
  }
  const baseHeaderCopy = getContentHeaderCopy(content.id)
  const headerCopy = {
    ...baseHeaderCopy,
    ...(overrides.titleOverride !== undefined
      ? { title: overrides.titleOverride }
      : {}),
    ...(overrides.descriptionOverride !== undefined
      ? { description: overrides.descriptionOverride }
      : {}),
  }
  const isCalendar =
    content.id === "calendar" || content.id === "calendar-range"
  const isFormLike = content.id === "form" || content.id === "drilldown"
  const isConfirm = content.id === "alert-confirm"
  const showFooterClose = container.showFooterClose ?? true
  const localRange =
    content.id === "time-range-picker" &&
    pairUsesNativeStaging(pair) &&
    !overrides.bodyOverride
  const rangeActions =
    content.id === "time-range-picker" &&
    (localRange ||
      (overrides.bodyOverride && activeOverlay.commitMode === "staged")) ? (
      <>
        <TimeRangePickerCancel />
        <TimeRangePickerApply />
      </>
    ) : null
  const hideFooter = overrides.hideFooter || pairUsesNativeStaging(pair)
  const body =
    overrides.bodyOverride ??
    (localRange ? (
      <RangePanel />
    ) : syncOverlay && content.id === "nav-list" ? (
      <NavList {...ctx.nav.list} />
    ) : syncOverlay && content.id === "menu-list" ? (
      <MenuList {...ctx.menu.list} />
    ) : (
      renderContentBody(pair, contentCtx, "overlay")
    ))

  const stagedActions = getStagedActions(content.id, contentCtx.staged)
  const applyStaged = () => {
    stagedActions?.commit()
    contentCtx.onCloseOverlay()
  }
  const cancelStaged = () => {
    stagedActions?.discard()
    contentCtx.onCloseOverlay()
  }
  const confirmDelete = () => {
    contentCtx.patch((p) => ({ confirmedCount: p.confirmedCount + 1 }))
    contentCtx.onCloseOverlay()
  }
  const saveProps =
    content.id === "form"
      ? { type: "submit" as const, form: contentCtx.projectFormId }
      : {
          onClick: () =>
            contentCtx.patch((p) => ({ savedCount: p.savedCount + 1 })),
        }

  const triggerRender = overrides.triggerRender ?? (
    <Button
      variant={isConfirm ? "destructive" : "outline"}
      disabled={noSelection}
    />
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
    if (rangeActions) return rangeActions
    if (hideFooter) return null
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
          <Button
            data-adaptive-focus="delete"
            size={size}
            variant="destructive"
            onClick={confirmDelete}
          >
            Delete
          </Button>
        </>
      )
    }
    if (isFormLike) {
      return (
        <>
          {showFooterClose ? closeButton : null}
          <Button data-adaptive-focus="save" size={size} {...saveProps}>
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
    if (localRange) {
      const range = contentCtx.staged.timeRange
      return (
        <TimeRangePicker
          {...STUDIO_TIMES["time-range-picker"]}
          value={range.committed}
          onValueChange={(next) => range.commit(next)}
          open={contentCtx.overlayOpen}
          onOpenChange={(next) => {
            if (!next) contentCtx.onCloseOverlay()
          }}
          commitMode="staged"
        >
          {shell}
        </TimeRangePicker>
      )
    }
    if (overrides.triggerChildren !== undefined || overrides.hideTrigger)
      return shell
    if (content.id === "bulk-actions") {
      return (
        <div className="flex w-full flex-col items-center gap-3">
          <StudioSelectableRows
            ctx={contentCtx}
            selectAllRef={ctx.setSelectAllButton}
          />
          {shell}
        </div>
      )
    }
    if (isConfirm) {
      return (
        <div className="flex flex-col items-center gap-2">
          {shell}
          {contentCtx.state.confirmedCount > 0 && (
            <output>Confirmed ({contentCtx.state.confirmedCount})</output>
          )}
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
        <DrawerClose
          data-adaptive-focus={isConfirm ? "cancel" : "close"}
          render={<Button variant="outline" />}
        >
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
            <DrawerKeyboardShellBody className="flex flex-col scroll-py-4">
              {body}
            </DrawerKeyboardShellBody>
          ) : (
            <div className="flex min-h-0 flex-col scroll-py-4 overflow-y-auto overscroll-contain px-4 pt-2 pb-4">
              {body}
            </div>
          )}
          {footerNodes !== null ? (
            <DrawerFooter
              className={
                content.id === "form"
                  ? "shrink-0 *:min-h-11 [@media(max-height:24rem)]:flex-row [@media(max-height:24rem)]:flex-wrap [@media(max-height:24rem)]:*:flex-auto"
                  : "*:min-h-11"
              }
            >
              {footerNodes}
            </DrawerFooter>
          ) : null}
        </>
      )
      return wrapHost(
        <Drawer
          {...rootProps}
          swipeDirection={edgeToDrawerSwipeDirection(edge)}
          showSwipeHandle={container.showSwipeHandle ?? true}
        >
          {overrides.hideTrigger ? null : (
            <DrawerTrigger {...triggerProps} render={triggerRender}>
              {makeTriggerLabel(isKb ? `${edge} KB Drawer` : `${edge} Drawer`)}
            </DrawerTrigger>
          )}
          {isKb ? (
            <DrawerKeyboardShell
              {...contentProps}
              edge={edge}
              className="data-[swipe-axis=y]:max-h-[calc(100dvh-1rem)]"
            >
              {inner}
            </DrawerKeyboardShell>
          ) : (
            <DrawerContent
              {...contentProps}
              className="data-[swipe-axis=y]:max-h-[calc(100dvh-1rem)]"
            >
              {inner}
            </DrawerContent>
          )}
        </Drawer>,
      )
    }

    case "sheet": {
      const side = container.edge ?? "right"
      const footerNodes = buildFooter(
        <SheetClose
          data-adaptive-focus={isConfirm ? "cancel" : "close"}
          render={<Button variant="outline" />}
        >
          {isConfirm ? "Cancel" : "Close"}
        </SheetClose>,
      )
      return wrapHost(
        <Sheet {...rootProps}>
          {overrides.hideTrigger ? null : (
            <SheetTrigger {...triggerProps} render={triggerRender}>
              {makeTriggerLabel(`${side} Sheet`)}
            </SheetTrigger>
          )}
          <SheetContent
            {...contentProps}
            side={side}
            className="max-h-dvh"
            showCloseButton={container.showCloseButton ?? true}
          >
            <SheetHeader>
              <SheetTitle>{headerCopy.title}</SheetTitle>
              <SheetDescription>{headerCopy.description}</SheetDescription>
            </SheetHeader>
            <div className="flex min-h-0 flex-col scroll-py-4 overflow-y-auto overscroll-contain px-4 py-1">
              {body}
            </div>
            {footerNodes !== null ? (
              <SheetFooter className="shrink-0 *:min-h-11">
                {footerNodes}
              </SheetFooter>
            ) : null}
          </SheetContent>
        </Sheet>,
      )
    }

    case "dialog": {
      const footerNodes = buildFooter(
        <DialogClose
          data-adaptive-focus={isConfirm ? "cancel" : "close"}
          render={<Button variant="outline" />}
        >
          {isConfirm ? "Cancel" : "Close"}
        </DialogClose>,
      )
      return wrapHost(
        <Dialog {...rootProps}>
          {overrides.hideTrigger ? null : (
            <DialogTrigger {...triggerProps} render={triggerRender}>
              {makeTriggerLabel("Dialog")}
            </DialogTrigger>
          )}
          <DialogContent
            {...contentProps}
            className="max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)_auto]"
            showCloseButton={container.showCloseButton ?? true}
          >
            <DialogHeader>
              <DialogTitle>{headerCopy.title}</DialogTitle>
              <DialogDescription>{headerCopy.description}</DialogDescription>
            </DialogHeader>
            <div className="-m-1 flex min-h-0 min-w-0 flex-col scroll-py-4 overflow-y-auto overscroll-contain p-1">
              {body}
            </div>
            {footerNodes !== null ? (
              <DialogFooter>{footerNodes}</DialogFooter>
            ) : null}
          </DialogContent>
        </Dialog>,
      )
    }

    case "popover": {
      const side = container.edge ?? "bottom"
      const align = container.align ?? "start"
      const footerNodes = buildFooter(
        syncOverlay || isConfirm ? (
          <Button
            data-adaptive-focus={isConfirm ? "cancel" : "close"}
            size="sm"
            variant="outline"
            onClick={contentCtx.onCloseOverlay}
          >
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
              overrides.triggerChildren !== undefined &&
              content.id !== "time-range-picker"
                ? "w-64"
                : isCalendar
                  ? "max-h-[var(--available-height)] w-auto"
                  : "w-80"
            }
          >
            <PopoverHeader>
              <PopoverTitle>{headerCopy.title}</PopoverTitle>
              <PopoverDescription>{headerCopy.description}</PopoverDescription>
            </PopoverHeader>
            {isCalendar ? (
              <div className="overflow-auto" data-adaptive-scroll="calendar">
                {body}
              </div>
            ) : (
              body
            )}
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
  menuItems = false,
  children,
}: {
  readonly ctx: StageRenderContext
  readonly triggerRender: React.ReactElement
  readonly triggerChildren: ReactNode
  readonly menuItems?: boolean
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
        {...(syncOverlay
          ? menuItems
            ? ctx.menu.nativeContent
            : activeOverlay.content
          : {})}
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

function openingPair(pair: EffectiveBuilderPair, ctx: StageRenderContext) {
  return ctx.syncOverlay &&
    ctx.activeOverlay.isSwapActive &&
    pairSupportsStaged(pair.container.id, pair.content.id)
    ? { ...pair, staged: ctx.activeOverlay.commitMode === "staged" }
    : pair
}

function renderTierPair(
  configuredPair: EffectiveBuilderPair,
  ctx: StageRenderContext,
): ReactNode {
  const pair = openingPair(configuredPair, ctx)
  const { contentCtx } = ctx
  const containerId: BuilderContainerId = pair.container.id
  if (
    ctx.syncOverlay &&
    ctx.activeOverlay.isSwapActive &&
    isLayoutContainer(containerId)
  )
    return null
  if (pair.content.id === "breadcrumb" && containerId !== "inline") {
    return containerId === "none"
      ? null
      : renderBreadcrumbOverlayPair(pair, ctx)
  }

  switch (containerId) {
    case "none":
      return null
    case "inline":
      return renderContentBody(pair, contentCtx, "inline")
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
            menuItems: true,
            children: ctx.syncOverlay ? (
              ctx.menu.nativeItems
            ) : (
              <SharedMenuItems ctx={contentCtx} />
            ),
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
    case "navigation-menu": {
      const native = ctx.syncOverlay ? ctx.nav.native : {}
      return (
        native && (
          <StageBadgeFrame
            badge={`Active route: ${contentCtx.state.activeRoute}`}
          >
            <NavigationMenu {...native} aria-label="Workspace navigation">
              <NavigationMenuList>
                {ctx.syncOverlay ? (
                  ctx.nav.nativeItems
                ) : (
                  <SharedNavItems ctx={contentCtx} />
                )}
              </NavigationMenuList>
            </NavigationMenu>
          </StageBadgeFrame>
        )
      )
    }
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
  const pickerDate = useLocalStaged<CalendarDate | null>(INITIAL_PICKER_DATE)
  const pickerDates = useLocalStaged<typeof INITIAL_PICKER_DATES | null>(
    INITIAL_PICKER_DATES,
  )
  const time = useLocalStaged<Time | null>(INITIAL_STUDIO_TIME)
  const timeRange = useLocalStaged<typeof INITIAL_STUDIO_TIME_RANGE | null>(
    INITIAL_STUDIO_TIME_RANGE,
  )
  const dateTime = useLocalStaged<ZonedDateTime | null>(
    INITIAL_STUDIO_DATE_TIME,
  )
  const facets = useLocalStaged<readonly string[]>(
    ["todo"],
    (a, b) => a.length === b.length && a.every((v, i) => v === b[i]),
  )
  const framework = useLocalStaged<string | null>("React Router")
  return {
    date,
    dateRange,
    pickerDate,
    pickerDates,
    time,
    timeRange,
    dateTime,
    facets,
    framework,
  }
}

interface AdaptiveBuilderInnerStageProps {
  readonly config: AdaptiveBuilderConfig
  readonly activeBreakpoint: Breakpoint
  readonly onSwitchBreakpoint?: ((bp: Breakpoint) => void) | undefined
}

const STUDIO_MENUBAR_SECONDARY_MENUS = [
  { id: "edit", label: "Edit", items: ["Undo", "Redo"] },
  { id: "view", label: "View", items: ["Zoom in", "Reset zoom"] },
] as const

function renderPersistentTriggerHostStage({
  hostKind,
  branches,
  activePair,
  stageCtx,
}: {
  readonly hostKind: PersistentTriggerHostKind
  readonly branches: readonly ResolvedBuilderTier[]
  readonly activePair: EffectiveBuilderPair | null
  readonly stageCtx: StageRenderContext
}): ReactNode {
  const { contentCtx, activeOverlay } = stageCtx
  const isWithdrawing = activeOverlay.swapPhase === "withdrawing"

  if (hostKind === "menubar") {
    const isMenubarActive =
      !isWithdrawing && activePair?.container.id === "menubar"
    const activeSlot = activeOverlay.activeTriggerId ?? "file"
    const activeMenuMeta = STUDIO_MENUBAR_SECONDARY_MENUS.find(
      (menu) => menu.id === activeSlot,
    )

    const buildMenuBranchProps = (
      renderNative: (pair: EffectiveBuilderPair) => ReactNode,
    ): Partial<Record<Breakpoint, ReactNode>> => {
      const menuBranches: Partial<Record<Breakpoint, ReactNode>> = {}
      for (const tier of branches) {
        const bp = tier.breakpoint
        menuBranches[bp] =
          tier.effectivePair?.container.id === "menubar"
            ? renderNative(tier.effectivePair)
            : null
      }
      return menuBranches
    }

    const adaptedBranches: Partial<Record<Breakpoint, ReactNode>> = {}
    for (const tier of branches) {
      const bp = tier.breakpoint
      const pair = tier.effectivePair
      if (pair === null || pair.container.id === "menubar") {
        adaptedBranches[bp] = null
        continue
      }
      const subMode = pair.content.menuSubMode ?? "drilldown"
      const bodyOverride =
        activeMenuMeta !== undefined ? (
          <div className="flex flex-col gap-2 py-1">
            <MenuList subMode={subMode} onClose={contentCtx.onCloseOverlay}>
              {activeMenuMeta.items.map((label) => (
                <MenuItem
                  key={label}
                  onClick={() => contentCtx.patch({ lastMenuAction: label })}
                >
                  {label}
                </MenuItem>
              ))}
            </MenuList>
            <BreakpointSwapper ctx={contentCtx} />
          </div>
        ) : undefined
      adaptedBranches[bp] = renderOverlayShell(pair, stageCtx, {
        hideTrigger: true,
        titleOverride: activeMenuMeta?.label ?? "File",
        descriptionOverride:
          activeMenuMeta !== undefined
            ? `${activeMenuMeta.label} actions synced with stock Menubar.`
            : "File actions synced with stock Menubar.",
        bodyOverride,
      })
    }

    return (
      <StageBadgeFrame badge={menuStatusLabel(contentCtx)}>
        {activePair !== null && (
          <Menubar>
            <MenubarMenu
              {...activeOverlay.getNativeRootProps({
                slotId: "file",
                active: isMenubarActive,
              })}
            >
              <MenubarTrigger>File</MenubarTrigger>
              <Adaptive
                overlay={activeOverlay}
                {...buildMenuBranchProps(() => (
                  <MenubarContent
                    {...stageCtx.menu.nativeContent}
                    className="w-56"
                  >
                    {stageCtx.menu.nativeItems}
                  </MenubarContent>
                ))}
              />
            </MenubarMenu>
            {STUDIO_MENUBAR_SECONDARY_MENUS.map((menu) => (
              <MenubarMenu
                key={menu.id}
                {...activeOverlay.getNativeRootProps({
                  slotId: menu.id,
                  active: isMenubarActive,
                })}
              >
                <MenubarTrigger>{menu.label}</MenubarTrigger>
                <Adaptive
                  overlay={activeOverlay}
                  {...buildMenuBranchProps(() => (
                    <MenubarContent {...activeOverlay.content} className="w-44">
                      {menu.items.map((label) => (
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
                  ))}
                />
              </MenubarMenu>
            ))}
          </Menubar>
        )}
        <Adaptive overlay={activeOverlay} {...adaptedBranches} />
      </StageBadgeFrame>
    )
  }

  if (hostKind === "context-menu") {
    const isContextActive =
      !isWithdrawing && activePair?.container.id === "context-menu"
    const nativeBranches: Partial<Record<Breakpoint, ReactNode>> = {}
    const adaptedBranches: Partial<Record<Breakpoint, ReactNode>> = {}
    for (const tier of branches) {
      const bp = tier.breakpoint
      const pair = tier.effectivePair
      if (pair === null) {
        nativeBranches[bp] = null
        adaptedBranches[bp] = null
      } else if (pair.container.id === "context-menu") {
        nativeBranches[bp] = (
          <ContextMenuContent {...stageCtx.menu.nativeContent} className="w-56">
            {stageCtx.menu.nativeItems}
          </ContextMenuContent>
        )
        adaptedBranches[bp] = null
      } else {
        nativeBranches[bp] = null
        adaptedBranches[bp] = renderOverlayShell(pair, stageCtx, {
          hideTrigger: true,
        })
      }
    }

    return (
      <StageBadgeFrame badge={menuStatusLabel(contentCtx)}>
        {activePair !== null && (
          <ContextMenu
            {...activeOverlay.getNativeRootProps({ active: isContextActive })}
          >
            <ContextMenuTrigger>
              <div className="flex h-28 w-64 items-center justify-center rounded-xl border border-dashed border-border bg-muted/30 px-3 text-center text-xs font-medium text-muted-foreground">
                Right-click or long-press here
              </div>
            </ContextMenuTrigger>
            <Adaptive overlay={activeOverlay} {...nativeBranches} />
          </ContextMenu>
        )}
        <Adaptive overlay={activeOverlay} {...adaptedBranches} />
      </StageBadgeFrame>
    )
  }

  // Persistent stock Select host
  const isNativeSelectActive =
    !isWithdrawing && activePair?.usesNativePopup === true
  const ctrl = contentCtx.staged.framework
  const activeStaged = activeOverlay.commitMode === "staged"
  const nativeBranches: Partial<Record<Breakpoint, ReactNode>> = {}
  const adaptedBranches: Partial<Record<Breakpoint, ReactNode>> = {}
  for (const tier of branches) {
    const bp = tier.breakpoint
    const pair = tier.effectivePair && openingPair(tier.effectivePair, stageCtx)
    if (pair === null) {
      nativeBranches[bp] = null
      adaptedBranches[bp] = null
    } else if (pair.usesNativePopup) {
      nativeBranches[bp] = (
        <SelectContent
          alignItemWithTrigger={false}
          {...activeOverlay.content}
          side={pair.container.edge ?? "bottom"}
          align={pair.container.align ?? "start"}
        >
          <SelectGroup>
            {FRAMEWORK_OPTIONS.map((option) => (
              <SelectItem key={option} value={option}>
                {option}
              </SelectItem>
            ))}
          </SelectGroup>
          {pair.staged ? (
            <div className="flex items-center justify-end gap-1.5 border-t border-border p-1.5">
              <StagedActionButtons
                onCancel={() => {
                  ctrl.discard()
                  activeOverlay.close()
                }}
                onApply={() => {
                  ctrl.commit()
                  activeOverlay.close()
                }}
              />
            </div>
          ) : null}
        </SelectContent>
      )
      adaptedBranches[bp] = null
    } else {
      nativeBranches[bp] = null
      adaptedBranches[bp] = renderOverlayShell(pair, stageCtx, {
        hideTrigger: true,
      })
    }
  }

  const nativeSelectRootProps = activeOverlay.getNativeRootProps({
    active: isNativeSelectActive,
    onOpenChange: activeStaged
      ? (nextOpen, details) => {
          if (!nextOpen && details.reason === "item-press") {
            details.cancel()
          }
        }
      : undefined,
  })

  return (
    <div className="flex w-full max-w-xs flex-col gap-2">
      {activePair !== null && (
        <Select
          {...nativeSelectRootProps}
          items={FRAMEWORK_SELECT_ITEMS}
          value={
            (activeStaged ? ctrl.draft : ctrl.committed) ??
            FRAMEWORK_OPTIONS[0]!
          }
          onValueChange={(next) => {
            if (typeof next !== "string") return
            if (activeStaged) ctrl.setDraft(next)
            else ctrl.commit(next)
          }}
        >
          <SelectTrigger aria-label="Target framework" className="w-full">
            <SelectValue placeholder="Choose framework" />
          </SelectTrigger>
          <Adaptive overlay={activeOverlay} {...nativeBranches} />
        </Select>
      )}
      <Adaptive overlay={activeOverlay} {...adaptedBranches} />
      <p className="text-xs text-muted-foreground">
        Selected:{" "}
        <span className="font-medium text-foreground">
          {ctrl.committed ?? "None"}
        </span>
      </p>
    </div>
  )
}

function AdaptiveBuilderInnerStage(props: AdaptiveBuilderInnerStageProps) {
  const { config } = props
  return config.overflowWidth !== undefined ? (
    <OverflowStage config={config} />
  ) : (
    <CompositionStage {...props} />
  )
}

function CompositionStage({
  config,
  activeBreakpoint,
  onSwitchBreakpoint,
}: AdaptiveBuilderInnerStageProps) {
  const liveBreakpoint =
    useBreakpointValue(LIVE_BREAKPOINT_MAP) ?? activeBreakpoint
  const resolved = useMemo(() => resolveBuilderCascade(config), [config])
  const groups = useMemo(() => groupSurfaceTiers(resolved), [resolved])
  const branches = groups.map(([first, ...changes]) => {
    let current = first
    for (const tier of changes) {
      if (
        BUILDER_BREAKPOINTS.indexOf(tier.breakpoint) >
        BUILDER_BREAKPOINTS.indexOf(liveBreakpoint)
      )
        break
      current = tier
    }
    return { ...current, breakpoint: first.breakpoint }
  })
  const activePair = resolved[liveBreakpoint].effectivePair
  const nextMode = activePair?.staged ? "staged" : "immediate"
  const selectAllRef = useRef<HTMLButtonElement>(null)
  const setSelectAllButton = useCallback((button: HTMLButtonElement | null) => {
    selectAllRef.current = button
  }, [])
  const [commandQuery, setCommandQuery] = useState("")
  const [facetQuery, setFacetQuery] = useState("")
  const [frameworkQuery, setFrameworkQuery] = useState<string | null>(null)
  const overlay = useAdaptiveOverlay({
    commitMode: nextMode,
    onOpenChangeComplete(open) {
      if (!open) {
        setCommandQuery("")
        setFacetQuery("")
        setFrameworkQuery(null)
      }
    },
  })
  const drilldown = useDrilldown<BuilderDrilldownView>({ defaultView: "root" })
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
  const sharedRange = syncOverlay && sharesTimeRangePicker(branches)
  let activeOverlay = overlay
  if (syncOverlay && !sharedRange && externalStagedContentIds.size > 0) {
    const bound = new Set<object>()
    for (const id of externalStagedContentIds) {
      const ctrl = getStagedActions(id, staged)
      if (ctrl !== null && !bound.has(ctrl)) {
        bound.add(ctrl)
        activeOverlay = ctrl.bindOverlay(activeOverlay)
      }
    }
  }

  const openingTier =
    useBreakpointValue<Breakpoint>(
      Object.fromEntries(
        branches.map(({ breakpoint }) => [breakpoint, breakpoint]),
      ),
    ) ?? "base"
  const [openedAt, setOpenedAt] = useState<Breakpoint | null>(null)
  if (openedAt !== null && (openedAt !== openingTier || syncOverlay))
    setOpenedAt(null)
  const localPicker: StageRenderContext["localPicker"] = {
    open: openedAt === openingTier,
    onOpenChange(next, details) {
      if (!next && activePair?.staged && details?.reason === "item-press") {
        details.cancel()
        return
      }
      if (next && activePair)
        getStagedActions(activePair.content.id, staged)?.discard()
      setOpenedAt(next ? openingTier : null)
    },
  }

  const contentCtx: StudioContentContext = {
    commandQuery,
    setCommandQuery,
    facetQuery,
    setFacetQuery,
    frameworkQuery,
    setFrameworkQuery,
    projectFormId: useId(),
    syncOverlay,
    overlayOpen: syncOverlay ? overlay.open : localPicker.open,
    onCloseOverlay: syncOverlay ? overlay.close : () => setOpenedAt(null),
    state: domainState,
    patch: patchDomainState,
    drilldown,
    breadcrumbCollapseMap,
    staged,
    section,
    activeBreakpoint: liveBreakpoint,
    transitionBreakpoints,
    onSwitchBreakpoint,
  }
  const nav = useNavListSession(
    activeOverlay,
    <SharedNavItems ctx={contentCtx} />,
    {
      entry: "menu",
      mode: activePair?.content.navMode ?? "drilldown",
    },
  )
  const menu = useMenuListSession(
    activeOverlay,
    <SharedMenuItems ctx={contentCtx} />,
    activePair?.content.menuSubMode,
  )
  const stageCtx: StageRenderContext = {
    setSelectAllButton,
    getSelectAllButton: () => selectAllRef.current,
    menu,
    nav,
    localPicker,
    contentCtx,
    activeOverlay,
    syncOverlay,
    externalStagedContentIds,
  }
  const persistentHost = useMemo(
    () => resolvePersistentTriggerHost(config, resolved),
    [config, resolved],
  )
  const branchProps: Partial<Record<Breakpoint, ReactNode>> = {}
  if (persistentHost === null) {
    for (const tier of branches) {
      const bp = tier.breakpoint
      branchProps[bp] =
        tier.effectivePair === null
          ? null
          : sharedRange
            ? renderOverlayShell(tier.effectivePair, stageCtx, {
                titleOverride: "Focus block",
                descriptionOverride: "Select a start and end time.",
                triggerChildren: (
                  <TimeRangePickerValue placeholder="Pick range" />
                ),
                hideFooter: true,
                bodyOverride: <RangePanel />,
              })
            : renderTierPair(tier.effectivePair, stageCtx)
    }
  }
  const stagedContentId =
    activePair !== null &&
    (externalStagedContentIds.has(activePair.content.id) ||
      (activePair.content.id === "time-range-picker" &&
        (sharedRange || activePair.staged)))
      ? activePair.content.id
      : ([...externalStagedContentIds][0] ?? null)
  const stagedSummary =
    stagedContentId !== null
      ? getStagedSummaryForContent(stagedContentId, staged)
      : null

  return (
    <div
      data-testid="adaptive-builder-live-output"
      data-preview-session={config.sessionNonce ?? 0}
      data-opening-mode={
        syncOverlay &&
        overlay.open &&
        activePair &&
        pairSupportsStaged(activePair.container.id, activePair.content.id) &&
        overlay.commitMode !== nextMode
          ? overlay.commitMode
          : undefined
      }
      data-adaptive-deferred={
        syncOverlay ? overlay.content["data-adaptive-deferred"] : undefined
      }
      data-surface={
        activePair?.usesNativePopup && !sharedRange
          ? activePair.content.id
          : (activePair?.container.id ?? "hidden")
      }
      data-edge={activePair?.container.edge}
      className="flex min-h-56 w-full flex-col items-center justify-center gap-4 p-5"
    >
      <div className="flex w-full items-center justify-center">
        {sharedRange ? (
          <form onSubmit={(event) => event.preventDefault()}>
            <TimeRangePicker
              value={staged.timeRange.committed}
              onValueChange={(value) => staged.timeRange.commit(value)}
              startName="start"
              endName="end"
              {...STUDIO_TIMES["time-range-picker"]}
              open={overlay.open}
              onOpenChange={(next) => {
                if (!next) overlay.close()
              }}
              commitMode={overlay.commitMode}
            >
              <Adaptive overlay={overlay} {...branchProps} />
            </TimeRangePicker>
          </form>
        ) : persistentHost !== null ? (
          renderPersistentTriggerHostStage({
            hostKind: persistentHost,
            branches,
            activePair,
            stageCtx,
          })
        ) : (
          <Adaptive
            key={syncOverlay ? "synced" : "stateless"}
            overlay={syncOverlay ? activeOverlay : undefined}
            {...branchProps}
          />
        )}
      </div>
      {activePair === null ? (
        <div className="rounded-lg border border-dashed border-border px-4 py-3 text-center text-xs text-muted-foreground">
          Hidden at {liveBreakpoint}. Choose another surface to show this
          content.
        </div>
      ) : null}
      {stagedSummary && (
        <p className="text-sm text-foreground/75">
          {stagedSummary.isDirty && (syncOverlay || localPicker.open)
            ? "Edits pending. "
            : ""}
          Saved value · {stagedSummary.committedLabel}
        </p>
      )}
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
  if (!isObj(value) || typeof value.includeOverlaySync !== "boolean")
    return false
  if (
    value.sessionNonce !== undefined &&
    (typeof value.sessionNonce !== "number" ||
      !Number.isFinite(value.sessionNonce))
  )
    return false
  const { content, surfaces } = value
  if (!isObj(content) || !isObj(surfaces)) return false
  const id = content.id
  if (typeof id !== "string" || !isStudioContentId(id)) return false
  const width = value.overflowWidth
  if (
    width !== undefined &&
    ((id !== "nav-list" && id !== "breadcrumb") ||
      typeof width !== "number" ||
      !Number.isInteger(width) ||
      width < minListWidth(id) ||
      width > maxListWidth)
  )
    return false
  return BUILDER_BREAKPOINTS.every((bp) => {
    const surface = surfaces[bp]
    if (width !== undefined && surface !== undefined)
      return (
        isObj(surface) &&
        (surface.id === "drawer" || surface.id === "dropdown-menu")
      )
    if (surface === undefined) return bp !== "base"
    return (
      isObj(surface) &&
      typeof surface.id === "string" &&
      isBuilderContainerId(surface.id) &&
      isPairCompatible(surface.id, id)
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
        data?.type === "shadcn-extended:preview-custom-payload" &&
        isAdaptiveBuilderConfig(data.payload)
      ) {
        setConfig(data.payload)
      }
    }
    window.addEventListener("message", handleMessage)
    // The preview route may announce readiness before this lazy stage mounts.
    if (window.parent !== window)
      window.parent.postMessage(
        { type: PREVIEW_READY_MESSAGE_TYPE },
        window.location.origin,
      )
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
