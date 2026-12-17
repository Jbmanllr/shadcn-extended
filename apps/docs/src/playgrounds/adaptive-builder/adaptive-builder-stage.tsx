"use client"

import { useMemo, useState, type ReactNode } from "react"
import { ArchiveIcon, ShieldAlertIcon, Trash2Icon, XIcon } from "lucide-react"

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
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  ActionBar,
  ActionBarAction,
  ActionBarClear,
  ActionBarContent,
  ActionBarCount,
  ActionBarGroup,
  ActionBarSeparator,
} from "@/components/ui/shadcn-extended/action-bar"
import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import {
  DrawerKeyboardShell,
  DrawerKeyboardShellBody,
} from "@/components/ui/shadcn-extended/drawer-keyboard-shell"
import { MenuItem, MenuList } from "@/components/ui/shadcn-extended/menu-list"
import { NavList } from "@/components/ui/shadcn-extended/nav-list"
import { ResponsiveProvider } from "@/components/ui/shadcn-extended/responsive-provider"
import {
  TimeRangePicker,
  TimeRangePickerApply,
  TimeRangePickerCancel,
  TimeRangePickerValue,
} from "@/components/ui/shadcn-extended/time-range-picker"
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
import { useBreakpoint } from "@/hooks/use-responsive-surface"
import type { Breakpoint } from "@/lib/responsive-config"
import { edgeToDrawerSwipeDirection } from "@/lib/runtime-primitives"

import {
  usePreviewCustomPayload,
  usePreviewFrameMetadata,
} from "../../lib/preview/react"
import {
  BUILDER_CONTENT_BY_ID,
  buildSimulatedBreakpoints,
  FRAMEWORK_OPTIONS,
  INITIAL_ADAPTIVE_BUILDER_CONFIG,
  isAdaptiveBuilderConfig,
  isLayoutContainer,
  resolveStudio,
  SECONDARY_MENUS,
  type BuilderContainerId,
  type PersistentTriggerHostKind,
  type ResolvedStudio,
  type ResolvedStudioBranch,
  type StudioPairPlan,
} from "./adaptive-builder-model"
import { renderContentBody } from "./adaptive-builder-payloads"
import {
  FRAMEWORK_SELECT_ITEMS,
  menuStatusLabel,
  type StudioBreadcrumbSegment,
  type StudioSession,
} from "./adaptive-builder-session"
import {
  secondaryMenuItems,
  SharedMenuItems,
  SharedNavItems,
  StageBadgeFrame,
  StagedActionButtons,
  StudioBreadcrumbTrailHost,
  StudioCollapsedBreadcrumbMenuList,
  StudioReadoutFrame,
  StudioSelectableRows,
  StudioTimeRangePanel,
  useStudioSession,
} from "./adaptive-builder-session-ui"
import {
  renderNativePopoverFastPath,
  StudioAlertSurface,
} from "./adaptive-builder-stage-surfaces"
import { STUDIO_TIMES } from "./adaptive-builder-temporal"
import { OverflowStage } from "./menus-nav/overflow/stage"

interface OverlayShellOverrides {
  readonly triggerRender?: React.ReactElement | undefined
  readonly triggerChildren?: ReactNode | undefined
  readonly bodyOverride?: ReactNode | undefined
  readonly hideTrigger?: boolean | undefined
  readonly titleOverride?: string | undefined
  readonly descriptionOverride?: string | undefined
}

function renderOverlayShell(
  plan: StudioPairPlan,
  stagedActive: boolean,
  session: StudioSession,
  overrides: OverlayShellOverrides = {},
): ReactNode {
  const { pair, footer } = plan
  const { container, content } = pair
  const rootProps = session.getOverlayRootProps(plan)
  const triggerProps = session.getTriggerProps()
  const noSelection =
    content.id === "bulk-actions" && !session.state.selectedDocIds.length
  const contentProps = session.getOverlayContentProps(plan, {
    focusSelectAll: noSelection,
  })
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
      <StudioTimeRangePanel />
    ) : session.syncOverlay && plan.sessionChannel === "nav" ? (
      <NavList {...session.nav.list} />
    ) : session.syncOverlay && plan.sessionChannel === "menu" ? (
      <MenuList {...session.menu.list} />
    ) : (
      renderContentBody(plan, stagedActive, session, "overlay")
    ))

  const { applyStaged, cancelStaged } = session.getStagedHandlers(content.id)
  const confirmDelete = () => {
    session.patch((p) => ({ confirmedCount: p.confirmedCount + 1 }))
    session.closeOverlay()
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
          ? ` (${session.state.selectedDocIds.length})`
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
          session.overlay.commitMode === "staged" ? (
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
              form={session.projectFormId}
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
      const range = session.bindStaged("time-range-picker", false)
      return (
        <TimeRangePicker
          {...STUDIO_TIMES["time-range-picker"]}
          value={range.committed}
          onValueChange={range.onChange}
          open={session.overlayOpen}
          onOpenChange={(next) => {
            if (!next) session.closeOverlay()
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
            state={session.state}
            patch={session.patch}
            selectAllRef={session.setSelectAllButton}
          />
          {shell}
        </div>
      )
    }
    if (isConfirm) {
      return (
        <div className="flex flex-col items-center gap-2">
          {shell}
          {session.state.confirmedCount > 0 && (
            <output>Confirmed ({session.state.confirmedCount})</output>
          )}
        </div>
      )
    }
    if (content.id === "menu-list")
      return (
        <StageBadgeFrame badge={menuStatusLabel(session.state)}>
          {shell}
        </StageBadgeFrame>
      )
    if (content.id === "nav-list")
      return (
        <StageBadgeFrame badge={`Active route: ${session.state.activeRoute}`}>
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
          onClick={session.closeOverlay}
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
        <HoverCard {...session.getNoModalOverlayRootProps(plan)}>
          <HoverCardTrigger {...triggerProps} render={triggerRender}>
            {makeTriggerLabel(`Hover ${side}/${align}`)}
          </HoverCardTrigger>
          <HoverCardContent
            {...(session.syncOverlay ? session.overlay.hoverCardContent : {})}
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
  plan,
  session,
  triggerRender,
  triggerChildren,
  contentClassName,
  menuItems = false,
  children,
}: {
  readonly plan: StudioPairPlan
  readonly session: StudioSession
  readonly triggerRender: React.ReactElement
  readonly triggerChildren: ReactNode
  readonly menuItems?: boolean
  readonly contentClassName: string
  readonly children: ReactNode
}) {
  return (
    <DropdownMenu
      {...session.getBooleanModalRootProps(plan, {
        modal: session.overlay.modal === true,
      })}
    >
      <DropdownMenuTrigger
        {...session.getTriggerProps()}
        render={triggerRender}
      >
        {triggerChildren}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        {...(session.syncOverlay
          ? menuItems
            ? session.menu.nativeContent
            : session.overlay.content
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
  session: StudioSession,
): ReactNode {
  return (
    <StudioBreadcrumbTrailHost
      session={session}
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
            plan,
            session,
            triggerRender: triggerButton,
            triggerChildren: <BreadcrumbEllipsis />,
            contentClassName: "w-52",
            children: collapsed.map((item) => (
              <MenuItem
                key={item.id}
                onClick={() => {
                  session.patch({ activeBreadcrumbId: item.id })
                  session.closeOverlay()
                }}
              >
                <span>{item.label}</span>
                {item.id === session.state.activeBreadcrumbId ? (
                  <Badge variant="secondary" className="ms-auto">
                    Current
                  </Badge>
                ) : null}
              </MenuItem>
            )),
          })
        }
        return renderOverlayShell(plan, stagedActive, session, {
          triggerRender: triggerButton,
          triggerChildren: <BreadcrumbEllipsis />,
          bodyOverride: (
            <StudioCollapsedBreadcrumbMenuList
              collapsed={collapsed}
              session={session}
            />
          ),
        })
      }}
    />
  )
}

function renderTierPair(
  plan: StudioPairPlan,
  session: StudioSession,
): ReactNode {
  const { pair } = plan
  const stagedActive = session.isStagedActive(plan)
  const containerId: BuilderContainerId = pair.container.id
  if (
    session.syncOverlay &&
    session.overlay.isSwapActive &&
    isLayoutContainer(containerId)
  )
    return null
  if (session.sharedRange) {
    if (containerId === "inline") return <StudioTimeRangePanel />
    return renderOverlayShell(plan, stagedActive, session, {
      triggerChildren: <TimeRangePickerValue placeholder="Pick range" />,
      bodyOverride: <StudioTimeRangePanel />,
    })
  }
  if (pair.content.id === "breadcrumb" && containerId !== "inline") {
    return containerId === "none"
      ? null
      : renderBreadcrumbOverlayPair(plan, stagedActive, session)
  }

  switch (containerId) {
    case "none":
      return null
    case "inline":
      return renderContentBody(plan, stagedActive, session, "inline")
    case "popover":
      return pair.usesNativePopup
        ? renderNativePopoverFastPath(plan, stagedActive, session)
        : renderOverlayShell(plan, stagedActive, session)
    case "drawer":
    case "drawer-keyboard-shell":
    case "sheet":
    case "dialog":
    case "hover-card":
      return renderOverlayShell(plan, stagedActive, session)
    case "alert-dialog":
    case "alert-drawer":
      return <StudioAlertSurface plan={plan} session={session} />
    case "dropdown-menu":
      return (
        <StageBadgeFrame badge={menuStatusLabel(session.state)}>
          {renderSyncedDropdownMenu({
            plan,
            session,
            triggerRender: <Button variant="outline" />,
            triggerChildren: "Document actions (DropdownMenu)",
            contentClassName: "w-56",
            menuItems: true,
            children: session.syncOverlay ? (
              session.menu.nativeItems
            ) : (
              <SharedMenuItems state={session.state} patch={session.patch} />
            ),
          })}
        </StageBadgeFrame>
      )
    case "context-menu":
      return (
        <StageBadgeFrame badge={menuStatusLabel(session.state)}>
          <ContextMenu>
            <ContextMenuTrigger>
              <div className="flex h-28 w-64 items-center justify-center rounded-xl border border-dashed border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                Right-click here (ContextMenu)
              </div>
            </ContextMenuTrigger>
            <ContextMenuContent className="w-56">
              <SharedMenuItems state={session.state} patch={session.patch} />
            </ContextMenuContent>
          </ContextMenu>
        </StageBadgeFrame>
      )
    case "menubar":
      return (
        <StageBadgeFrame badge={menuStatusLabel(session.state)}>
          <Menubar>
            <MenubarMenu>
              <MenubarTrigger>File</MenubarTrigger>
              <MenubarContent className="w-56">
                <SharedMenuItems state={session.state} patch={session.patch} />
              </MenubarContent>
            </MenubarMenu>
            {SECONDARY_MENUS.map((menu) => (
              <MenubarMenu key={menu.id}>
                <MenubarTrigger>{menu.label}</MenubarTrigger>
                <MenubarContent className="w-44">
                  {secondaryMenuItems(menu.items, session.patch)}
                </MenubarContent>
              </MenubarMenu>
            ))}
          </Menubar>
        </StageBadgeFrame>
      )
    case "navigation-menu": {
      const native = session.syncOverlay ? session.nav.native : {}
      return (
        native && (
          <StageBadgeFrame badge={`Active route: ${session.state.activeRoute}`}>
            <NavigationMenu {...native} aria-label="Workspace navigation">
              <NavigationMenuList>
                {session.syncOverlay ? (
                  session.nav.nativeItems
                ) : (
                  <SharedNavItems state={session.state} patch={session.patch} />
                )}
              </NavigationMenuList>
            </NavigationMenu>
          </StageBadgeFrame>
        )
      )
    }
    case "action-bar": {
      const selectedCount = session.state.selectedDocIds.length
      const runBulk = (label: string) =>
        session.patch((p) => ({
          lastBulkAction: `${label} (${p.selectedDocIds.length})`,
          selectedDocIds: [],
        }))
      return (
        <div className="flex w-full flex-col items-center gap-3">
          <StudioSelectableRows state={session.state} patch={session.patch} />
          <ActionBar
            open={selectedCount > 0}
            onOpenChange={(nextOpen) => {
              if (!nextOpen) session.patch({ selectedDocIds: [] })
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

function renderPersistentTriggerHostStage({
  hostKind,
  branches,
  activePlan,
  session,
}: {
  readonly hostKind: PersistentTriggerHostKind
  readonly branches: readonly ResolvedStudioBranch[]
  readonly activePlan: StudioPairPlan | null
  readonly session: StudioSession
}): ReactNode {
  const { overlay } = session
  const activePair = activePlan?.pair ?? null
  const isWithdrawing = overlay.swapPhase === "withdrawing"

  if (hostKind === "menubar") {
    const isMenubarActive =
      !isWithdrawing && activePair?.container.id === "menubar"
    const activeSlot = overlay.activeTriggerId ?? "file"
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
            <MenuList subMode={subMode} onClose={session.closeOverlay}>
              {secondaryMenuItems(activeMenuMeta.items, session.patch)}
            </MenuList>
          </div>
        ) : undefined
      adaptedBranches[bp] = renderOverlayShell(
        plan,
        session.isStagedActive(plan),
        session,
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
      <StageBadgeFrame badge={menuStatusLabel(session.state)}>
        {activePair !== null && (
          <Menubar>
            <MenubarMenu
              {...overlay.getNativeRootProps({
                slotId: "file",
                active: isMenubarActive,
              })}
            >
              <MenubarTrigger>File</MenubarTrigger>
              <Adaptive
                overlay={overlay}
                {...buildMenuBranchProps(() => (
                  <MenubarContent
                    {...session.menu.nativeContent}
                    className="w-56"
                  >
                    {session.menu.nativeItems}
                  </MenubarContent>
                ))}
              />
            </MenubarMenu>
            {SECONDARY_MENUS.map((menu) => (
              <MenubarMenu
                key={menu.id}
                {...overlay.getNativeRootProps({
                  slotId: menu.id,
                  active: isMenubarActive,
                })}
              >
                <MenubarTrigger>{menu.label}</MenubarTrigger>
                <Adaptive
                  overlay={overlay}
                  {...buildMenuBranchProps(() => (
                    <MenubarContent {...overlay.content} className="w-44">
                      {secondaryMenuItems(menu.items, session.patch)}
                    </MenubarContent>
                  ))}
                />
              </MenubarMenu>
            ))}
          </Menubar>
        )}
        <Adaptive overlay={overlay} {...adaptedBranches} />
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
          <ContextMenuContent {...session.menu.nativeContent} className="w-56">
            {session.menu.nativeItems}
          </ContextMenuContent>
        )
        adaptedBranches[bp] = null
      } else {
        nativeBranches[bp] = null
        adaptedBranches[bp] = renderOverlayShell(
          plan,
          session.isStagedActive(plan),
          session,
          { hideTrigger: true },
        )
      }
    }

    return (
      <StageBadgeFrame badge={menuStatusLabel(session.state)}>
        {activePair !== null && (
          <ContextMenu
            {...overlay.getNativeRootProps({ active: isContextActive })}
          >
            <ContextMenuTrigger>
              <div className="flex h-28 w-64 items-center justify-center rounded-xl border border-dashed border-border bg-muted/30 px-3 text-center text-xs font-medium text-muted-foreground">
                Right-click or long-press here
              </div>
            </ContextMenuTrigger>
            <Adaptive overlay={overlay} {...nativeBranches} />
          </ContextMenu>
        )}
        <Adaptive overlay={overlay} {...adaptedBranches} />
      </StageBadgeFrame>
    )
  }

  const isNativeSelectActive =
    !isWithdrawing && activePair?.usesNativePopup === true
  const activeStaged = overlay.commitMode === "staged"
  const framework = session.bindStaged("framework", activeStaged)
  const { applyStaged, cancelStaged } = session.getStagedHandlers("select")
  const nativeBranches: Partial<Record<Breakpoint, ReactNode>> = {}
  const adaptedBranches: Partial<Record<Breakpoint, ReactNode>> = {}
  for (const branch of branches) {
    const bp = branch.breakpoint
    const plan = branch.plan
    if (plan === null) {
      nativeBranches[bp] = null
      adaptedBranches[bp] = null
    } else {
      const stagedActive = session.isStagedActive(plan)
      if (plan.pair.usesNativePopup) {
        nativeBranches[bp] = (
          <SelectContent
            alignItemWithTrigger={false}
            {...overlay.content}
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
                  onCancel={cancelStaged}
                  onApply={applyStaged}
                />
              </div>
            ) : null}
          </SelectContent>
        )
        adaptedBranches[bp] = null
      } else {
        nativeBranches[bp] = null
        adaptedBranches[bp] = renderOverlayShell(plan, stagedActive, session, {
          hideTrigger: true,
        })
      }
    }
  }

  const nativeSelectRootProps = overlay.getNativeRootProps({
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
    <StudioReadoutFrame
      className="w-full max-w-xs"
      label="Selected"
      value={framework.committed ?? "None"}
    >
      {activePair !== null && (
        <Select
          {...nativeSelectRootProps}
          items={FRAMEWORK_SELECT_ITEMS}
          value={framework.value ?? FRAMEWORK_OPTIONS[0]!}
          onValueChange={(next) => {
            if (typeof next !== "string") return
            framework.onChange(next)
          }}
        >
          <SelectTrigger aria-label="Target framework" className="w-full">
            <SelectValue placeholder="Choose framework" />
          </SelectTrigger>
          <Adaptive overlay={overlay} {...nativeBranches} />
        </Select>
      )}
      <Adaptive overlay={overlay} {...adaptedBranches} />
    </StudioReadoutFrame>
  )
}

interface AdaptiveBuilderInnerStageProps {
  readonly studio: ResolvedStudio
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
  const session = useStudioSession(studio, liveBreakpoint)
  const {
    branchesByBreakpoint,
    activeBranchByBreakpoint,
    config,
    sharedRange,
    persistentHost,
  } = studio
  const branches = branchesByBreakpoint[liveBreakpoint]
  const activePlan = activeBranchByBreakpoint[liveBreakpoint].plan
  const activePair = activePlan?.pair ?? null

  const branchProps: Partial<Record<Breakpoint, ReactNode>> = {}
  if (persistentHost === null) {
    for (const branch of branches) {
      branchProps[branch.breakpoint] =
        branch.plan === null ? null : renderTierPair(branch.plan, session)
    }
  }

  usePreviewFrameMetadata({
    sessionNonce: config.sessionNonce ?? 0,
    openingMode: session.openingMode,
    deferred: session.deferred,
  })

  const timeRange = session.bindStaged("time-range-picker", false)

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
              value={timeRange.committed}
              onValueChange={timeRange.onChange}
              startName="start"
              endName="end"
              {...STUDIO_TIMES["time-range-picker"]}
              open={session.overlay.open}
              onOpenChange={(next) => {
                if (!next) session.overlay.close()
              }}
              commitMode={session.overlay.commitMode}
            >
              <Adaptive overlay={session.overlay} {...branchProps} />
            </TimeRangePicker>
          </form>
        ) : persistentHost !== null ? (
          renderPersistentTriggerHostStage({
            hostKind: persistentHost,
            branches,
            activePlan,
            session,
          })
        ) : (
          <Adaptive
            key={session.syncOverlay ? "synced" : "stateless"}
            overlay={session.syncOverlay ? session.overlay : undefined}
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
      {session.stagedSummary && (
        <p className="text-sm text-foreground/75">
          {session.showPendingEdits ? "Edits pending. " : ""}
          Saved value · {session.stagedSummary.committedLabel}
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
