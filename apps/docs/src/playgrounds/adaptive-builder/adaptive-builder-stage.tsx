"use client"

import {
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"

import { OverflowStage } from "./menus-nav/overflow/stage"
import { isDeferredReason } from "../../lib/preview/bridge"
import {
  usePreviewCustomPayload,
  usePreviewFrameMetadata,
} from "../../lib/preview/react"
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
import { STUDIO_TIMES } from "./adaptive-builder-temporal"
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
import { useBreakpoint } from "@/hooks/use-responsive-surface"
import { useStagedValue } from "@/hooks/use-staged-value"
import { type Breakpoint } from "@/lib/responsive-config"
import { edgeToDrawerSwipeDirection } from "@/lib/runtime-primitives"
import type { CalendarDate, Time, ZonedDateTime } from "@internationalized/date"
import {
  BUILDER_CONTENT_BY_ID,
  isAdaptiveBuilderConfig,
  buildSimulatedBreakpoints,
  isLayoutContainer,
  INITIAL_ADAPTIVE_BUILDER_CONFIG,
  pairSupportsStaged,
  resolveStudio,
  STUDIO_SEEDS,
  type ResolvedStudio,
  type ResolvedStudioBranch,
  type BuilderContainerId,
  type StagedStateKey,
  SECONDARY_MENUS,
  FRAMEWORK_OPTIONS,
  type PersistentTriggerHostKind,
  type StudioPairPlan,
} from "./adaptive-builder-model"
import {
  FRAMEWORK_SELECT_ITEMS,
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
  summarizeStagedState,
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
  stagedHandlers,
  StudioAlertSurface,
  renderNativePopoverFastPath,
  type StageRenderContext,
} from "./adaptive-builder-stage-surfaces"

interface OverlayShellOverrides {
  readonly triggerRender?: React.ReactElement | undefined
  readonly triggerChildren?: ReactNode | undefined
  readonly bodyOverride?: ReactNode | undefined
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

function isStagedActive(
  plan: StudioPairPlan,
  ctx: StageRenderContext,
): boolean {
  const { pair } = plan
  return ctx.syncOverlay &&
    ctx.activeOverlay.isSwapActive &&
    pairSupportsStaged(pair.container.id, pair.content.id)
    ? ctx.activeOverlay.commitMode === "staged"
    : pair.staged
}

function resolveSession(plan: StudioPairPlan, ctx: StageRenderContext) {
  return plan.sessionChannel === "nav"
    ? ctx.nav
    : plan.sessionChannel === "menu"
      ? ctx.menu
      : ctx.activeOverlay
}

function resolveOverlayRootProps(
  plan: StudioPairPlan,
  ctx: StageRenderContext,
): Partial<AdaptiveOverlayRootProps> {
  const base = ctx.syncOverlay
    ? resolveSession(plan, ctx).root
    : plan.needsLocalOpen
      ? ctx.localPicker
      : {}
  return plan.bindDrilldown ? ctx.contentCtx.drilldown.bindOverlay(base) : base
}

function renderOverlayShell(
  plan: StudioPairPlan,
  stagedActive: boolean,
  ctx: StageRenderContext,
  overrides: OverlayShellOverrides = {},
): ReactNode {
  const { contentCtx, activeOverlay, syncOverlay } = ctx
  const { pair, footer } = plan
  const { container, content } = pair
  const rootProps = resolveOverlayRootProps(plan, ctx)
  const triggerProps = syncOverlay ? activeOverlay.trigger : {}
  const noSelection =
    content.id === "bulk-actions" && !contentCtx.state.selectedDocIds.length
  const sessionContent = syncOverlay ? resolveSession(plan, ctx).content : {}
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
  const baseHeaderCopy = BUILDER_CONTENT_BY_ID[content.id].overlay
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
  const isConfirm = content.id === "alert-confirm"
  const localRange = footer.kind === "native-range" && !footer.dynamicStaged
  const body =
    overrides.bodyOverride ??
    (localRange ? (
      <RangePanel />
    ) : syncOverlay && plan.sessionChannel === "nav" ? (
      <NavList {...ctx.nav.list} />
    ) : syncOverlay && plan.sessionChannel === "menu" ? (
      <MenuList {...ctx.menu.list} />
    ) : (
      renderContentBody(plan, stagedActive, contentCtx, "overlay")
    ))

  const { applyStaged, cancelStaged } = stagedHandlers(content.id, contentCtx)
  const confirmDelete = () => {
    contentCtx.patch((p) => ({ confirmedCount: p.confirmedCount + 1 }))
    contentCtx.onCloseOverlay()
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
    switch (footer.kind) {
      case "none":
        return null
      case "native-range":
        return !footer.dynamicStaged ||
          activeOverlay.commitMode === "staged" ? (
          <>
            <TimeRangePickerCancel />
            <TimeRangePickerApply />
          </>
        ) : null
      case "staged":
        if (!footer.dynamicStaged || stagedActive) {
          return (
            <StagedActionButtons
              size={size}
              onCancel={cancelStaged}
              onApply={applyStaged}
            />
          )
        }
        return footer.immediateFallback === "close" && footer.showClose
          ? closeButton
          : null
      case "confirm":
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
      case "save":
        return (
          <>
            {footer.showClose ? closeButton : null}
            <Button
              data-adaptive-focus="save"
              size={size}
              type="submit"
              form={contentCtx.projectFormId}
            >
              Save changes
            </Button>
          </>
        )
      case "close":
        return footer.showClose ? closeButton : null
      default: {
        const _exhaustive: never = footer.kind
        return _exhaustive
      }
    }
  }

  const wrapHost = (shell: ReactNode): ReactNode => {
    if (localRange) {
      const range = contentCtx.staged["time-range-picker"]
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
      const edge = container.edge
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
          showSwipeHandle={container.showSwipeHandle}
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
      const side = container.edge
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
            showCloseButton={container.showCloseButton}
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
            showCloseButton={container.showCloseButton}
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
      const side = container.edge
      const align = container.align
      const footerNodes = buildFooter(
        <Button
          data-adaptive-focus={isConfirm ? "cancel" : "close"}
          size="sm"
          variant="outline"
          onClick={contentCtx.onCloseOverlay}
        >
          {isConfirm ? "Cancel" : "Close"}
        </Button>,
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
      const side = container.edge
      const align = container.align
      return wrapHost(
        <HoverCard {...toNoModalRootProps(rootProps)}>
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
  plan: StudioPairPlan,
  stagedActive: boolean,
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
        if (plan.pair.container.id === "dropdown-menu") {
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
        return renderOverlayShell(plan, stagedActive, ctx, {
          triggerRender: triggerButton,
          triggerChildren: <BreadcrumbEllipsis />,
          bodyOverride: (
            <StudioCollapsedBreadcrumbMenuList
              collapsed={collapsed}
              ctx={contentCtx}
            />
          ),
        })
      }}
    />
  )
}

function renderTierPair(
  plan: StudioPairPlan,
  ctx: StageRenderContext,
): ReactNode {
  const { pair } = plan
  const stagedActive = isStagedActive(plan, ctx)
  const { contentCtx } = ctx
  const containerId: BuilderContainerId = pair.container.id
  if (
    ctx.syncOverlay &&
    ctx.activeOverlay.isSwapActive &&
    isLayoutContainer(containerId)
  )
    return null
  if (ctx.sharedRange) {
    if (containerId === "inline") return <RangePanel />
    return renderOverlayShell(plan, stagedActive, ctx, {
      triggerChildren: <TimeRangePickerValue placeholder="Pick range" />,
      bodyOverride: <RangePanel />,
    })
  }
  if (pair.content.id === "breadcrumb" && containerId !== "inline") {
    return containerId === "none"
      ? null
      : renderBreadcrumbOverlayPair(plan, stagedActive, ctx)
  }

  switch (containerId) {
    case "none":
      return null
    case "inline":
      return renderContentBody(plan, stagedActive, contentCtx, "inline")
    case "popover":
      return pair.usesNativePopup
        ? renderNativePopoverFastPath(plan, stagedActive, ctx)
        : renderOverlayShell(plan, stagedActive, ctx)
    case "drawer":
    case "drawer-keyboard-shell":
    case "sheet":
    case "dialog":
    case "hover-card":
      return renderOverlayShell(plan, stagedActive, ctx)
    case "alert-dialog":
    case "alert-drawer":
      return <StudioAlertSurface plan={plan} ctx={ctx} />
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
            {SECONDARY_MENUS.map((menu) => (
              <MenubarMenu key={menu.id}>
                <MenubarTrigger>{menu.label}</MenubarTrigger>
                <MenubarContent className="w-44">
                  {secondaryMenuItems(menu.items, contentCtx)}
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
            position={pair.container.actionBarPosition}
            anchor={pair.container.actionBarAnchor}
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
  const calendar = useLocalStaged<Date | undefined>(
    INITIAL_STUDIO_DATE,
    sameDate,
  )
  const calendarRange = useLocalStaged<DateRange | undefined>(
    INITIAL_STUDIO_DATE_RANGE,
    (a, b) => sameDate(a?.from, b?.from) && sameDate(a?.to, b?.to),
  )
  const datePicker = useLocalStaged<CalendarDate | null>(INITIAL_PICKER_DATE)
  const dateRangePicker = useLocalStaged<typeof INITIAL_PICKER_DATES | null>(
    INITIAL_PICKER_DATES,
  )
  const timePicker = useLocalStaged<Time | null>(INITIAL_STUDIO_TIME)
  const timeRangePicker = useLocalStaged<
    typeof INITIAL_STUDIO_TIME_RANGE | null
  >(INITIAL_STUDIO_TIME_RANGE)
  const dateTimePicker = useLocalStaged<ZonedDateTime | null>(
    INITIAL_STUDIO_DATE_TIME,
  )
  const facetedFilter = useLocalStaged<readonly string[]>(
    STUDIO_SEEDS["faceted-filter"],
    (a, b) => a.length === b.length && a.every((v, i) => v === b[i]),
  )
  const framework = useLocalStaged<string | null>(STUDIO_SEEDS.framework)
  return {
    calendar,
    "calendar-range": calendarRange,
    "date-picker": datePicker,
    "date-range-picker": dateRangePicker,
    "time-picker": timePicker,
    "time-range-picker": timeRangePicker,
    "date-time-picker": dateTimePicker,
    "faceted-filter": facetedFilter,
    framework,
  }
}

interface AdaptiveBuilderInnerStageProps {
  readonly studio: ResolvedStudio
}

function secondaryMenuItems(
  items: readonly string[],
  ctx: StudioContentContext,
) {
  return items.map((label) => (
    <MenuItem key={label} onClick={() => ctx.patch({ lastMenuAction: label })}>
      {label}
    </MenuItem>
  ))
}

function renderPersistentTriggerHostStage({
  hostKind,
  branches,
  activePlan,
  stageCtx,
}: {
  readonly hostKind: PersistentTriggerHostKind
  readonly branches: readonly ResolvedStudioBranch[]
  readonly activePlan: StudioPairPlan | null
  readonly stageCtx: StageRenderContext
}): ReactNode {
  const { contentCtx, activeOverlay } = stageCtx
  const activePair = activePlan?.pair ?? null
  const isWithdrawing = activeOverlay.swapPhase === "withdrawing"

  if (hostKind === "menubar") {
    const isMenubarActive =
      !isWithdrawing && activePair?.container.id === "menubar"
    const activeSlot = activeOverlay.activeTriggerId ?? "file"
    const activeMenuMeta = SECONDARY_MENUS.find(
      (menu) => menu.id === activeSlot,
    )

    const buildMenuBranchProps = (
      renderNative: (plan: StudioPairPlan) => ReactNode,
    ): Partial<Record<Breakpoint, ReactNode>> => {
      const menuBranches: Partial<Record<Breakpoint, ReactNode>> = {}
      for (const branch of branches) {
        menuBranches[branch.breakpoint] =
          branch.plan?.pair.container.id === "menubar"
            ? renderNative(branch.plan)
            : null
      }
      return menuBranches
    }

    const adaptedBranches: Partial<Record<Breakpoint, ReactNode>> = {}
    for (const branch of branches) {
      const bp = branch.breakpoint
      const plan = branch.plan
      if (plan === null || plan.pair.container.id === "menubar") {
        adaptedBranches[bp] = null
        continue
      }
      const subMode = plan.pair.content.menuSubMode ?? "drilldown"
      const bodyOverride =
        activeMenuMeta !== undefined ? (
          <div className="flex flex-col gap-2 py-1">
            <MenuList subMode={subMode} onClose={contentCtx.onCloseOverlay}>
              {secondaryMenuItems(activeMenuMeta.items, contentCtx)}
            </MenuList>
          </div>
        ) : undefined
      adaptedBranches[bp] = renderOverlayShell(
        plan,
        isStagedActive(plan, stageCtx),
        stageCtx,
        {
          hideTrigger: true,
          titleOverride: activeMenuMeta?.label ?? "File",
          descriptionOverride:
            activeMenuMeta !== undefined
              ? `${activeMenuMeta.label} actions synced with stock Menubar.`
              : "File actions synced with stock Menubar.",
          bodyOverride,
        },
      )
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
            {SECONDARY_MENUS.map((menu) => (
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
                      {secondaryMenuItems(menu.items, contentCtx)}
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
    for (const branch of branches) {
      const bp = branch.breakpoint
      const plan = branch.plan
      if (plan === null) {
        nativeBranches[bp] = null
        adaptedBranches[bp] = null
      } else if (plan.pair.container.id === "context-menu") {
        nativeBranches[bp] = (
          <ContextMenuContent {...stageCtx.menu.nativeContent} className="w-56">
            {stageCtx.menu.nativeItems}
          </ContextMenuContent>
        )
        adaptedBranches[bp] = null
      } else {
        nativeBranches[bp] = null
        adaptedBranches[bp] = renderOverlayShell(
          plan,
          isStagedActive(plan, stageCtx),
          stageCtx,
          {
            hideTrigger: true,
          },
        )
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

  const isNativeSelectActive =
    !isWithdrawing && activePair?.usesNativePopup === true
  const ctrl = contentCtx.staged.framework
  const activeStaged = activeOverlay.commitMode === "staged"
  const nativeBranches: Partial<Record<Breakpoint, ReactNode>> = {}
  const adaptedBranches: Partial<Record<Breakpoint, ReactNode>> = {}
  for (const branch of branches) {
    const bp = branch.breakpoint
    const plan = branch.plan
    if (plan === null) {
      nativeBranches[bp] = null
      adaptedBranches[bp] = null
    } else {
      const stagedActive = isStagedActive(plan, stageCtx)
      if (plan.pair.usesNativePopup) {
        nativeBranches[bp] = (
          <SelectContent
            alignItemWithTrigger={false}
            {...activeOverlay.content}
            side={plan.pair.container.edge}
            align={plan.pair.container.align}
          >
            <SelectGroup>
              {FRAMEWORK_OPTIONS.map((option) => (
                <SelectItem key={option} value={option}>
                  {option}
                </SelectItem>
              ))}
            </SelectGroup>
            {plan.stagedBinding === "hook" && stagedActive ? (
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
        adaptedBranches[bp] = renderOverlayShell(plan, stagedActive, stageCtx, {
          hideTrigger: true,
        })
      }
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

function AdaptiveBuilderInnerStage({ studio }: AdaptiveBuilderInnerStageProps) {
  return studio.overflow !== null ? (
    <OverflowStage
      overflow={studio.overflow}
      sessionNonce={studio.config.sessionNonce}
    />
  ) : (
    <CompositionStage studio={studio} />
  )
}

function CompositionStage({ studio }: AdaptiveBuilderInnerStageProps) {
  const liveBreakpoint = useBreakpoint()
  const {
    branchesByBreakpoint,
    activeBranchByBreakpoint,
    config,
    breadcrumbCollapseMap,
    stagedStateKey,
    syncOverlay,
    sharedRange,
    persistentHost,
  } = studio
  const branches = branchesByBreakpoint[liveBreakpoint]
  const activeBranch = activeBranchByBreakpoint[liveBreakpoint]
  const activePlan = activeBranch.plan
  const activePair = activePlan?.pair ?? null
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

  const controller =
    syncOverlay && stagedStateKey ? staged[stagedStateKey] : null
  const activeOverlay = controller ? controller.bindOverlay(overlay) : overlay

  const openingTier = activeBranch.openingBreakpoint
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
    sharedRange,
  }
  const branchProps: Partial<Record<Breakpoint, ReactNode>> = {}
  if (persistentHost === null) {
    for (const branch of branches) {
      branchProps[branch.breakpoint] =
        branch.plan === null ? null : renderTierPair(branch.plan, stageCtx)
    }
  }
  const summaryKey: StagedStateKey | undefined =
    activePair?.content.id === "time-range-picker" &&
    (sharedRange || activePair.staged)
      ? "time-range-picker"
      : stagedStateKey
  const stagedSummary =
    summaryKey !== undefined ? summarizeStagedState(summaryKey, staged) : null
  const openingMode =
    syncOverlay &&
    overlay.open &&
    activePair &&
    pairSupportsStaged(activePair.container.id, activePair.content.id) &&
    overlay.commitMode !== nextMode
      ? overlay.commitMode
      : undefined
  const rawDeferred = syncOverlay
    ? overlay.content["data-adaptive-deferred"]
    : undefined
  const deferred = isDeferredReason(rawDeferred) ? rawDeferred : undefined

  usePreviewFrameMetadata({
    sessionNonce: config.sessionNonce ?? 0,
    openingMode,
    deferred,
  })

  return (
    <div
      data-testid="adaptive-builder-live-output"
      data-preview-session={config.sessionNonce ?? 0}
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
              value={staged["time-range-picker"].committed}
              onValueChange={(value) =>
                staged["time-range-picker"].commit(value)
              }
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
            activePlan,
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
  readonly studio: ResolvedStudio
  readonly simulatedBreakpoint: Breakpoint
}

export function AdaptiveBuilderPreviewFrame() {
  const payload = usePreviewCustomPayload()
  const [studio, setStudio] = useState(() =>
    resolveStudio(
      isAdaptiveBuilderConfig(payload)
        ? payload
        : INITIAL_ADAPTIVE_BUILDER_CONFIG,
    ),
  )
  const [lastPayload, setLastPayload] = useState<unknown>(payload)

  if (!Object.is(payload, lastPayload)) {
    setLastPayload(payload)
    if (isAdaptiveBuilderConfig(payload)) {
      setStudio(resolveStudio(payload))
    }
  }

  return (
    <AdaptiveBuilderInnerStage
      key={studio.config.sessionNonce ?? 0}
      studio={studio}
    />
  )
}

export function AdaptiveBuilderStage({
  studio,
  simulatedBreakpoint,
}: AdaptiveBuilderStageProps) {
  const providerBreakpoints = useMemo(
    () => buildSimulatedBreakpoints(simulatedBreakpoint),
    [simulatedBreakpoint],
  )
  return (
    <ResponsiveProvider
      breakpoints={providerBreakpoints}
      ssrBreakpoint={simulatedBreakpoint}
    >
      <AdaptiveBuilderInnerStage
        key={studio.config.sessionNonce ?? 0}
        studio={studio}
      />
    </ResponsiveProvider>
  )
}
