"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type Ref,
} from "react"
import { createPortal } from "react-dom"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import { ChevronRightIcon } from "lucide-react"
import { Drawer, DrawerTrigger } from "@/components/ui/drawer"
import {
  ActionSheetDrilldownProvider,
  ActionSheetSubHeader,
  useActionSheetDrilldownController,
  useNestedDrawerFinalFocus,
  useOptionalActionSheetDrilldown,
  type ActionSheetDrilldownController,
} from "@/components/ui/responsive-action-sheet"
import {
  ResponsiveDrawerContentShell,
  ResponsiveOverlayBody,
  createOverlayChangeEventDetails,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  type ResponsiveOverlayChangeEventDetails,
} from "@/components/ui/responsive-overlay"
import {
  toDrawerSwipeDirection,
  type Breakpoint,
  type EdgeDirection,
} from "@/lib/responsive-engine"
import {
  InNavigationContentContext,
  NavigationItemDisabledContext,
  NestedNavigationMenuRoot,
  ResponsiveNavigationMenuStateContext,
  ResponsiveNavigationMenuStaticContext,
  TopLevelNavigationMenuRoot,
  useAdaptedSurfaceEdge,
  useRequiredContext,
  type NavigationDrilldownStrategy,
  type NavigationRenderProp,
  type ResponsiveNavigationMenuContentProps,
  type ResponsiveNavigationMenuItemProps,
  type ResponsiveNavigationMenuProps,
  type ResponsiveNavigationMenuTriggerProps,
} from "@/components/ui/responsive-navigation-menu-core"
import { useNavigationPanelShowCloseButton } from "@/components/ui/responsive-navigation-menu-parts"

const CHEVRON_RIGHT_ICON = (
  <ChevronRightIcon
    aria-hidden="true"
    className="ml-auto size-4 shrink-0 text-muted-foreground"
  />
)

const DRILLDOWN_CONTENT_CLASS =
  "w-full max-w-full overflow-x-clip p-2 [&>*]:max-w-full"

export {
  navigationMenuTriggerStyle,
  ResponsiveNavigationMenu,
  type NavigationPresentation,
  type NavigationRenderProp,
  type NavigationRootRenderProp,
  type ResponsiveNavigationMenuChangeEventDetails,
  type ResponsiveNavigationMenuContentProps,
  type ResponsiveNavigationMenuDrawerProps,
  type ResponsiveNavigationMenuItemProps,
  type ResponsiveNavigationMenuProps,
  type ResponsiveNavigationMenuRootState,
  type ResponsiveNavigationMenuSheetProps,
  type ResponsiveNavigationMenuSurface,
  type ResponsiveNavigationMenuTriggerProps,
} from "@/components/ui/responsive-navigation-menu-core"

export {
  ResponsiveNavigationMenuContent,
  ResponsiveNavigationMenuDescription,
  ResponsiveNavigationMenuFooter,
  ResponsiveNavigationMenuHeader,
  ResponsiveNavigationMenuIndicator,
  ResponsiveNavigationMenuItem,
  ResponsiveNavigationMenuLink,
  ResponsiveNavigationMenuList,
  ResponsiveNavigationMenuMobileTrigger,
  ResponsiveNavigationMenuPanel,
  ResponsiveNavigationMenuPositioner,
  ResponsiveNavigationMenuTitle,
  ResponsiveNavigationMenuTrigger,
  type ResponsiveNavigationMenuDescriptionProps,
  type ResponsiveNavigationMenuFooterProps,
  type ResponsiveNavigationMenuHeaderProps,
  type ResponsiveNavigationMenuIndicatorProps,
  type ResponsiveNavigationMenuLinkProps,
  type ResponsiveNavigationMenuLinkState,
  type ResponsiveNavigationMenuListProps,
  type ResponsiveNavigationMenuMobileTriggerProps,
  type ResponsiveNavigationMenuPanelProps,
  type ResponsiveNavigationMenuPositionerProps,
  type ResponsiveNavigationMenuTitleProps,
} from "@/components/ui/responsive-navigation-menu-parts"

const DRILLDOWN_TRIGGER_CLASS =
  "flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-foreground outline-none transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 data-disabled:pointer-events-none data-disabled:opacity-50"

interface NavigationDrilldownItemStateValue {
  readonly itemId: string
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection
  readonly disabled: boolean
  readonly isOpen: boolean
  readonly isInPath: boolean
  readonly isActive: boolean
}

interface NavigationDrilldownItemActionsValue {
  readonly setTriggerElement: (element: HTMLElement | null) => void
  readonly getTriggerElement: () => HTMLElement | null
}

const NavigationDrilldownItemStateContext =
  createContext<NavigationDrilldownItemStateValue | null>(null)
const NavigationDrilldownItemActionsContext =
  createContext<NavigationDrilldownItemActionsValue | null>(null)

function NavigationDrilldownSheetBody({
  leadingSlot,
  body,
  trailingSlot,
  needsSheetCloseClearance,
  controller,
}: {
  readonly controller: ActionSheetDrilldownController
  readonly leadingSlot: ReactNode
  readonly body: ReactNode
  readonly trailingSlot: ReactNode
  readonly needsSheetCloseClearance: boolean
}) {
  const { setValue } = useRequiredContext(
    ResponsiveNavigationMenuStaticContext,
    "ResponsiveNavigationMenuDrilldown",
  ).actions
  const { value } = useRequiredContext(
    ResponsiveNavigationMenuStateContext,
    "ResponsiveNavigationMenuDrilldown",
  )

  const handleRootSectionChange = useCallback(
    (
      nextSectionId: string | null,
      eventDetails?: ResponsiveOverlayChangeEventDetails,
    ) => {
      setValue(
        nextSectionId,
        eventDetails ??
          createOverlayChangeEventDetails({
            reason: nextSectionId === null ? "escape-key" : "trigger-press",
          }),
      )
    },
    [setValue],
  )

  return (
    <ActionSheetDrilldownProvider
      controller={controller}
      controlledSectionId={value}
      initialSectionId={value}
      onRootSectionChange={handleRootSectionChange}
    >
      {leadingSlot}
      <ResponsiveOverlayBody
        dataSlot="responsive-navigation-menu-body"
        className={cn(needsSheetCloseClearance && "pt-12")}
      >
        {body}
      </ResponsiveOverlayBody>
      {trailingSlot}
    </ActionSheetDrilldownProvider>
  )
}

function NavigationDrilldownItem({
  itemId,
  disabled,
  className,
  render,
  ref,
  children,
  ...restProps
}: Omit<ResponsiveNavigationMenuItemProps, "value" | "disabled"> & {
  readonly itemId: string
  readonly disabled: boolean
}) {
  const staticCtx = useRequiredContext(
    ResponsiveNavigationMenuStaticContext,
    "ResponsiveNavigationMenuItem",
  )
  const stateCtx = useRequiredContext(
    ResponsiveNavigationMenuStateContext,
    "ResponsiveNavigationMenuItem",
  )
  const drilldown = useOptionalActionSheetDrilldown()
  const { surface, edge } = useAdaptedSurfaceEdge(staticCtx.resolved)

  const drilldownRemove = drilldown?.actions.remove
  const drilldownSetTrigger = drilldown?.meta.setTriggerElement
  const triggerElementRef = useRef<HTMLElement | null>(null)
  const setTriggerElement = useCallback(
    (el: HTMLElement | null) => {
      triggerElementRef.current = el
      if (surface === "sheet") {
        drilldownSetTrigger?.(itemId, el)
      }
    },
    [drilldownSetTrigger, itemId, surface],
  )
  const getTriggerElement = useCallback(() => triggerElementRef.current, [])

  const isDrawerOpen =
    surface === "drawer" && stateCtx.open && stateCtx.value === itemId
  const sheetStackIndex =
    surface === "sheet" && drilldown !== null
      ? drilldown.state.path.findIndex((entry) => entry.id === itemId)
      : -1
  const sheetInPath = sheetStackIndex !== -1
  const sheetIsActive =
    sheetInPath &&
    drilldown !== null &&
    sheetStackIndex === drilldown.state.path.length - 1
  const isOpen = surface === "sheet" ? sheetInPath : isDrawerOpen

  useIsomorphicLayoutEffect(() => {
    if (surface !== "sheet") {
      return
    }
    if (triggerElementRef.current !== null) {
      drilldownSetTrigger?.(itemId, triggerElementRef.current)
    }
    return () => {
      drilldownRemove?.(itemId, { notify: false })
      drilldownSetTrigger?.(itemId, null)
    }
  }, [drilldownRemove, drilldownSetTrigger, itemId, surface])

  const { setValue } = staticCtx.actions
  const handleNestedDrawerOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: DrawerPrimitive.Root.ChangeEventDetails,
    ) => {
      if (disabled && nextOpen) {
        eventDetails.cancel()
        return
      }
      setValue(nextOpen ? itemId : null, eventDetails)
    },
    [disabled, itemId, setValue],
  )

  const itemStateValue = useMemo<NavigationDrilldownItemStateValue>(
    () => ({
      itemId,
      surface,
      edge,
      disabled,
      isOpen,
      isInPath: isOpen,
      isActive: surface === "sheet" ? sheetIsActive : isDrawerOpen,
    }),
    [disabled, edge, isDrawerOpen, isOpen, itemId, sheetIsActive, surface],
  )

  const itemActionsValue = useMemo<NavigationDrilldownItemActionsValue>(
    () => ({ setTriggerElement, getTriggerElement }),
    [getTriggerElement, setTriggerElement],
  )

  const content =
    surface === "drawer" ? (
      <Drawer
        open={isDrawerOpen}
        onOpenChange={handleNestedDrawerOpenChange}
        swipeDirection={toDrawerSwipeDirection(edge)}
      >
        {children}
      </Drawer>
    ) : (
      children
    )

  const listItem = useRender({
    defaultTagName: "li",
    render,
    ref,
    props: {
      "data-slot": "responsive-navigation-menu-item",
      "data-surface": surface,
      ...(disabled ? { "data-disabled": "" } : {}),
      className: cn("list-none", className),
      ...restProps,
      children: content,
    },
  })

  return (
    <NavigationItemDisabledContext value={disabled}>
      <NavigationDrilldownItemActionsContext value={itemActionsValue}>
        <NavigationDrilldownItemStateContext value={itemStateValue}>
          {listItem}
        </NavigationDrilldownItemStateContext>
      </NavigationDrilldownItemActionsContext>
    </NavigationItemDisabledContext>
  )
}

function SheetDrilldownTriggerElement({
  triggerRef,
  disabled,
  nativeButton,
  expanded,
  className,
  render,
  onClick,
  children,
  restProps,
}: {
  readonly triggerRef: Ref<HTMLElement>
  readonly disabled: boolean
  readonly nativeButton: boolean | undefined
  readonly expanded: boolean
  readonly className: string | undefined
  readonly render: NavigationRenderProp
  readonly onClick: (event: MouseEvent<HTMLButtonElement>) => void
  readonly children: ReactNode
  readonly restProps: Omit<
    ResponsiveNavigationMenuTriggerProps,
    | "disabled"
    | "nativeButton"
    | "className"
    | "render"
    | "onClick"
    | "ref"
    | "children"
  >
}) {
  return (
    <ButtonPrimitive
      ref={triggerRef}
      disabled={disabled}
      nativeButton={nativeButton}
      render={render}
      aria-expanded={expanded}
      data-slot="responsive-navigation-menu-trigger"
      data-navigation-menu-part="trigger"
      data-surface="sheet"
      className={cn(DRILLDOWN_TRIGGER_CLASS, className)}
      onClick={onClick}
      {...restProps}
    >
      <span className="min-w-0 truncate">{children}</span>
      {CHEVRON_RIGHT_ICON}
    </ButtonPrimitive>
  )
}

function NavigationDrilldownTrigger({
  disabled,
  nativeButton,
  className,
  render,
  onClick,
  ref,
  children,
  ...restProps
}: Omit<ResponsiveNavigationMenuTriggerProps, "disabled"> & {
  readonly disabled: boolean
}) {
  const staticCtx = useRequiredContext(
    ResponsiveNavigationMenuStaticContext,
    "ResponsiveNavigationMenuTrigger",
  )
  const itemState = useRequiredContext(
    NavigationDrilldownItemStateContext,
    "ResponsiveNavigationMenuTrigger",
    "ResponsiveNavigationMenuItem",
  )
  const itemActions = useRequiredContext(
    NavigationDrilldownItemActionsContext,
    "ResponsiveNavigationMenuTrigger",
    "ResponsiveNavigationMenuItem",
  )
  const drilldown = useOptionalActionSheetDrilldown()

  const effectiveDisabled = Boolean(disabled || itemState.disabled)
  const { setTriggerElement } = itemActions
  const mergedTriggerRef = useMergedRefs<HTMLElement>(
    setTriggerElement,
    ref as Ref<HTMLElement> | undefined,
  )

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (effectiveDisabled) {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    const label = event.currentTarget.textContent?.trim() ?? ""
    onClick?.(event)
    if (event.defaultPrevented) {
      return
    }
    if (itemState.surface === "sheet" && drilldown !== null) {
      if (!staticCtx.isNested) {
        drilldown.actions.push({
          id: itemState.itemId,
          title: label,
          triggerElement: event.currentTarget,
        })
        return
      }
      const openDetails = createOverlayChangeEventDetails({
        reason: "trigger-press",
        event: event.nativeEvent,
      })
      staticCtx.actions.setValue(itemState.itemId, openDetails)
      if (openDetails.isCanceled) {
        return
      }
      drilldown.actions.push({
        id: itemState.itemId,
        title: label,
        triggerElement: event.currentTarget,
        onRequestClose: (closeDetails, context) => {
          staticCtx.actions.setValue(null, closeDetails)
          if (!closeDetails.isCanceled && !context?.isReset) {
            drilldown.actions.remove(itemState.itemId)
          }
        },
      })
    }
  }

  if (itemState.surface === "drawer") {
    return (
      <DrawerTrigger
        ref={mergedTriggerRef}
        type={
          render === undefined && nativeButton !== false ? "button" : undefined
        }
        disabled={effectiveDisabled}
        nativeButton={nativeButton}
        aria-expanded={itemState.isOpen}
        data-navigation-menu-part="trigger"
        data-surface="drawer"
        {...(effectiveDisabled ? { "data-disabled": "" } : {})}
        render={render}
        className={cn(DRILLDOWN_TRIGGER_CLASS, className)}
        onClick={handleClick}
        {...restProps}
      >
        <span className="min-w-0 truncate">{children}</span>
        {CHEVRON_RIGHT_ICON}
      </DrawerTrigger>
    )
  }

  return (
    <SheetDrilldownTriggerElement
      triggerRef={mergedTriggerRef}
      disabled={effectiveDisabled}
      nativeButton={nativeButton}
      expanded={itemState.isInPath}
      className={className}
      render={render}
      onClick={handleClick}
      restProps={restProps}
    >
      {children}
    </SheetDrilldownTriggerElement>
  )
}

function DrilldownContentElement({
  surface,
  className,
  render,
  children,
  restProps,
}: {
  readonly surface: "drawer" | "sheet"
  readonly className: string | undefined
  readonly render: NavigationRenderProp
  readonly children: ReactNode
  readonly restProps: Omit<
    ResponsiveNavigationMenuContentProps,
    "title" | "backLabel" | "keepMounted" | "className" | "render" | "children"
  >
}) {
  return useRender({
    defaultTagName: "div",
    render,
    props: {
      "data-slot": "responsive-navigation-menu-content",
      "data-surface": surface,
      className: cn(DRILLDOWN_CONTENT_CLASS, className),
      ...restProps,
      children,
    },
  })
}

function NavigationDrilldownContent({
  title: titleProp,
  backLabel,
  className,
  render,
  children,
  ...restProps
}: Omit<ResponsiveNavigationMenuContentProps, "backLabel" | "keepMounted"> & {
  readonly backLabel: string
}) {
  const staticCtx = useRequiredContext(
    ResponsiveNavigationMenuStaticContext,
    "ResponsiveNavigationMenuContent",
  )
  const stateCtx = useRequiredContext(
    ResponsiveNavigationMenuStateContext,
    "ResponsiveNavigationMenuContent",
  )
  const itemState = useRequiredContext(
    NavigationDrilldownItemStateContext,
    "ResponsiveNavigationMenuContent",
    "ResponsiveNavigationMenuItem",
  )
  const itemActions = useRequiredContext(
    NavigationDrilldownItemActionsContext,
    "ResponsiveNavigationMenuContent",
    "ResponsiveNavigationMenuItem",
  )
  const drilldown = useOptionalActionSheetDrilldown()
  const showCloseButton = useNavigationPanelShowCloseButton()
  const titleId = useId()

  const stackEntry =
    itemState.surface === "sheet" && drilldown !== null
      ? drilldown.state.path.find((entry) => entry.id === itemState.itemId)
      : undefined
  const hasStackTitle =
    stackEntry?.title !== undefined && stackEntry.title.length > 0

  const [lazyFallbackTitle, setLazyFallbackTitle] = useState<string>("")
  const needsFallbackTitle =
    itemState.isOpen && titleProp === undefined && !hasStackTitle

  useIsomorphicLayoutEffect(() => {
    if (!needsFallbackTitle) {
      return
    }
    const label = itemActions.getTriggerElement()?.textContent?.trim() ?? ""
    if (label.length > 0) {
      setLazyFallbackTitle(label)
    }
  }, [itemActions, needsFallbackTitle])

  let resolvedTitle: ReactNode | undefined = titleProp
  if (resolvedTitle === undefined) {
    if (hasStackTitle) {
      resolvedTitle = stackEntry.title
    } else if (lazyFallbackTitle.length > 0) {
      resolvedTitle = lazyFallbackTitle
    }
  }

  const resolvedFinalFocus = useNestedDrawerFinalFocus({
    parentOpen: stateCtx.open,
    getTriggerElement: itemActions.getTriggerElement,
    closingAllRef: staticCtx.closingAllRef,
  })

  const setBackButtonElement = drilldown?.meta.setBackButtonElement
  const itemId = itemState.itemId
  const attachSheetBackButtonRef = useCallback(
    (node: HTMLButtonElement | null) => {
      setBackButtonElement?.(itemId, node)
    },
    [itemId, setBackButtonElement],
  )
  const handleSheetBack = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      drilldown?.actions.pop(
        createOverlayChangeEventDetails({
          reason: "close-press",
          event: event.nativeEvent,
          trigger: event.currentTarget,
        }),
      )
    },
    [drilldown?.actions],
  )

  const bodyNode = (
    <ResponsiveOverlayBody dataSlot="responsive-navigation-menu-drilldown-body">
      <InNavigationContentContext value={true}>
        <DrilldownContentElement
          surface={itemState.surface}
          className={className}
          render={render}
          restProps={restProps}
        >
          {children}
        </DrilldownContentElement>
      </InNavigationContentContext>
    </ResponsiveOverlayBody>
  )

  if (itemState.surface === "drawer") {
    return (
      <ResponsiveDrawerContentShell
        edge={itemState.edge}
        open={itemState.isOpen}
        finalFocus={resolvedFinalFocus}
        componentName="ResponsiveNavigationMenuDrilldown"
        innerDataSlot="responsive-navigation-menu-drilldown-inner"
      >
        <ActionSheetSubHeader
          surface="drawer"
          title={resolvedTitle}
          titleId={titleId}
          backLabel={backLabel}
          data-navigation-menu-part="drilldown-header"
        />
        {bodyNode}
      </ResponsiveDrawerContentShell>
    )
  }

  if (
    drilldown === null ||
    !itemState.isInPath ||
    drilldown.meta.slotElement === null
  ) {
    return null
  }

  return createPortal(
    <div
      role="region"
      aria-labelledby={titleId}
      data-slot="responsive-navigation-menu-drilldown-panel"
      data-surface="sheet"
      data-state={itemState.isActive ? "active" : "inactive"}
      hidden={!itemState.isActive}
      className="flex min-h-0 flex-1 flex-col transition duration-150 ease-out starting:translate-x-2 starting:opacity-0 motion-reduce:transition-none motion-reduce:starting:translate-x-0"
    >
      <ActionSheetSubHeader
        surface="sheet"
        title={resolvedTitle}
        titleId={titleId}
        backLabel={backLabel}
        clearSheetCloseButton={showCloseButton}
        onBack={handleSheetBack}
        backButtonRef={attachSheetBackButtonRef}
        data-navigation-menu-part="drilldown-header"
      />
      {bodyNode}
    </div>,
    drilldown.meta.slotElement,
  )
}

function TopLevelNavigationMenuDrilldown<
  TBreakpoint extends string = Breakpoint,
>(props: ResponsiveNavigationMenuProps<TBreakpoint>) {
  const controller = useActionSheetDrilldownController()
  const strategy = useMemo<NavigationDrilldownStrategy>(
    () => ({
      controller,
      SheetBody: NavigationDrilldownSheetBody,
      Item: NavigationDrilldownItem,
      Trigger: NavigationDrilldownTrigger,
      Content: NavigationDrilldownContent,
    }),
    [controller],
  )

  return (
    <TopLevelNavigationMenuRoot
      {...props}
      presentation="drilldown"
      drilldown={strategy}
    />
  )
}

export function ResponsiveNavigationMenuDrilldown<
  TBreakpoint extends string = Breakpoint,
>(props: ResponsiveNavigationMenuProps<TBreakpoint>) {
  const parentStatic = use(ResponsiveNavigationMenuStaticContext)
  const parentState = use(ResponsiveNavigationMenuStateContext)
  const isNestedInAccordion =
    parentStatic !== null && parentStatic.presentation === "accordion"
  const warnDrilldownInAccordion = parentStatic?.warnDrilldownInAccordion

  useEffect(() => {
    if (!isNestedInAccordion || warnDrilldownInAccordion === undefined) {
      return
    }
    warnDrilldownInAccordion()
  }, [isNestedInAccordion, warnDrilldownInAccordion])

  if (parentStatic !== null && parentState !== null) {
    return (
      <NestedNavigationMenuRoot
        {...props}
        parentStatic={parentStatic}
        parentState={parentState}
      />
    )
  }

  return <TopLevelNavigationMenuDrilldown {...props} />
}
