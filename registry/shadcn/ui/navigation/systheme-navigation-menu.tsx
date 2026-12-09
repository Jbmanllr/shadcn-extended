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
  useSyncExternalStore,
  type MouseEvent,
  type ReactNode,
  type Ref,
} from "react"
import { createPortal } from "react-dom"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import { ChevronRightIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Drawer, DrawerTrigger } from "@/components/ui/drawer"
import {
  DrawerSurfaceContent,
  useNestedDrawerFinalFocus,
} from "@/components/ui/drawer-surface"
import {
  DrilldownProvider,
  DrilldownSubHeader,
  useDrilldownController,
  useDrilldownSelector,
  useOptionalDrilldownStore,
  type DrilldownController,
  type DrilldownSnapshot,
} from "@/components/ui/responsive-drilldown"
import {
  createNavigationChangeEventDetails,
  InNavigationContentContext,
  NavigationItemDisabledContext,
  NavigationScrollBody,
  NestedNavigationMenuRoot,
  SysthemeNavigationMenuStateContext,
  SysthemeNavigationMenuStaticContext,
  TopLevelNavigationMenuRoot,
  useAdaptedSurfaceEdge,
  useNavigationOverlayShowCloseButton,
  type NavigationDrilldownStrategy,
  type SysthemeNavigationMenuContentProps,
  type SysthemeNavigationMenuItemProps,
  type SysthemeNavigationMenuProps,
  type SysthemeNavigationMenuTriggerProps,
} from "@/components/ui/systheme-navigation-menu-core"
import type { OverlaySurfaceChangeEventDetails } from "@/lib/overlay-surface-contract"
import {
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useRequiredContext,
} from "@/lib/react-utils"
import {
  toDrawerSwipeDirection,
  type Breakpoint,
  type EdgeDirection,
} from "@/lib/responsive-engine"

const GHOST_BUTTON_RENDER = <Button variant="ghost" />

const CHEVRON_RIGHT_ICON = (
  <ChevronRightIcon
    aria-hidden="true"
    data-icon="inline-end"
    className="ms-auto text-muted-foreground rtl:rotate-180"
  />
)

const DRILLDOWN_TRIGGER_LAYOUT_CLASS =
  "h-auto min-h-11 w-full justify-between px-3 py-2 text-start whitespace-normal data-disabled:pointer-events-none data-disabled:opacity-50"

const DRILLDOWN_CONTENT_CLASS =
  "w-full max-w-full overflow-x-clip p-2 [&>*]:max-w-full"

export {
  navigationMenuTriggerStyle,
  SysthemeNavigationMenu,
  type NavigationPresentation,
  type NavigationRenderProp,
  type NavigationRootRenderProp,
  type SysthemeNavigationMenuChangeEventDetails,
  type SysthemeNavigationMenuContentProps,
  type SysthemeNavigationMenuDrawerProps,
  type SysthemeNavigationMenuItemProps,
  type SysthemeNavigationMenuProps,
  type SysthemeNavigationMenuRootState,
  type SysthemeNavigationMenuSheetProps,
  type SysthemeNavigationMenuSurface,
  type SysthemeNavigationMenuTriggerProps,
} from "@/components/ui/systheme-navigation-menu-core"

export {
  SysthemeNavigationMenuContent,
  SysthemeNavigationMenuDescription,
  SysthemeNavigationMenuFooter,
  SysthemeNavigationMenuHeader,
  SysthemeNavigationMenuIndicator,
  SysthemeNavigationMenuItem,
  SysthemeNavigationMenuLink,
  SysthemeNavigationMenuList,
  SysthemeNavigationMenuMobileTrigger,
  SysthemeNavigationMenuPanel,
  SysthemeNavigationMenuPositioner,
  SysthemeNavigationMenuTitle,
  SysthemeNavigationMenuTrigger,
  type SysthemeNavigationMenuDescriptionProps,
  type SysthemeNavigationMenuFooterProps,
  type SysthemeNavigationMenuHeaderProps,
  type SysthemeNavigationMenuIndicatorProps,
  type SysthemeNavigationMenuLinkProps,
  type SysthemeNavigationMenuLinkState,
  type SysthemeNavigationMenuListProps,
  type SysthemeNavigationMenuMobileTriggerProps,
  type SysthemeNavigationMenuPanelProps,
  type SysthemeNavigationMenuPositionerProps,
  type SysthemeNavigationMenuTitleProps,
} from "@/components/ui/systheme-navigation-menu-parts"

interface NavigationDrilldownItemStateValue {
  readonly itemId: string
  readonly stackEntryId: string
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection
  readonly disabled: boolean
  readonly isOpen: boolean
  readonly isInPath: boolean
  readonly isActive: boolean
}

interface TriggerLabelStore {
  readonly subscribe: (listener: () => void) => () => void
  readonly getLabel: () => string
  readonly setLabel: (nextLabel: string) => void
}

const NOOP = () => {}

function subscribeNoop(): () => void {
  return NOOP
}

function getEmptyString(): string {
  return ""
}

function createTriggerLabelStore(): TriggerLabelStore {
  let label = ""
  const listeners = new Set<() => void>()
  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getLabel() {
      return label
    },
    setLabel(nextLabel) {
      if (nextLabel === label) {
        return
      }
      label = nextLabel
      for (const listener of [...listeners]) {
        if (listeners.has(listener)) {
          listener()
        }
      }
    },
  }
}

interface NavigationDrilldownItemActionsValue {
  readonly setTriggerElement: (element: HTMLElement | null) => void
  readonly getTriggerElement: () => HTMLElement | null
  readonly triggerLabelStore: TriggerLabelStore
}

const NavigationDrilldownItemStateContext =
  createContext<NavigationDrilldownItemStateValue | null>(null)
const NavigationDrilldownItemActionsContext =
  createContext<NavigationDrilldownItemActionsValue | null>(null)

interface SheetItemDrilldownSlice {
  readonly inPath: boolean
  readonly isActive: boolean
}

const INACTIVE_ITEM_SLICE: SheetItemDrilldownSlice = Object.freeze({
  inPath: false,
  isActive: false,
})

function areItemSlicesEqual(
  a: SheetItemDrilldownSlice,
  b: SheetItemDrilldownSlice,
): boolean {
  return a.inPath === b.inPath && a.isActive === b.isActive
}

interface SheetContentDrilldownSlice {
  readonly stackTitle: string
  readonly slotElement: HTMLDivElement | null
}

const EMPTY_CONTENT_SLICE: SheetContentDrilldownSlice = Object.freeze({
  stackTitle: "",
  slotElement: null,
})

function areContentSlicesEqual(
  a: SheetContentDrilldownSlice,
  b: SheetContentDrilldownSlice,
): boolean {
  return (
    a.stackTitle === b.stackTitle && Object.is(a.slotElement, b.slotElement)
  )
}

function NavigationDrilldownSheetBody({
  leadingSlot,
  body,
  trailingSlot,
  needsSheetCloseClearance,
  controller,
}: {
  readonly controller: DrilldownController
  readonly leadingSlot: ReactNode
  readonly body: ReactNode
  readonly trailingSlot: ReactNode
  readonly needsSheetCloseClearance: boolean
}) {
  const { setValue } = useRequiredContext(
    SysthemeNavigationMenuStaticContext,
    "SysthemeNavigationMenuDrilldown",
  ).actions
  const { value } = useRequiredContext(
    SysthemeNavigationMenuStateContext,
    "SysthemeNavigationMenuDrilldown",
  )

  const handleRootSectionChange = useCallback(
    (
      nextSectionId: string | null,
      eventDetails?: OverlaySurfaceChangeEventDetails,
    ) => {
      setValue(
        nextSectionId,
        eventDetails ??
          createNavigationChangeEventDetails({
            reason: nextSectionId === null ? "escape-key" : "trigger-press",
          }),
      )
    },
    [setValue],
  )

  return (
    <DrilldownProvider
      controller={controller}
      controlledSectionId={value}
      initialSectionId={value}
      onRootSectionChange={handleRootSectionChange}
    >
      {leadingSlot}
      <NavigationScrollBody
        dataSlot="systheme-navigation-menu-body"
        className={cn(needsSheetCloseClearance && "pt-12")}
      >
        {body}
      </NavigationScrollBody>
      {trailingSlot}
    </DrilldownProvider>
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
}: Omit<SysthemeNavigationMenuItemProps, "value" | "disabled"> & {
  readonly itemId: string
  readonly disabled: boolean
}) {
  const staticCtx = useRequiredContext(
    SysthemeNavigationMenuStaticContext,
    "SysthemeNavigationMenuItem",
  )
  const stateCtx = useRequiredContext(
    SysthemeNavigationMenuStateContext,
    "SysthemeNavigationMenuItem",
  )
  const drilldownStore = useOptionalDrilldownStore()
  const { surface, edge } = useAdaptedSurfaceEdge(staticCtx.resolved)
  const stackEntryId =
    staticCtx.drilldownScopeId !== null
      ? `${staticCtx.drilldownScopeId}::${itemId}`
      : itemId

  const selectItemSlice = useCallback(
    (snapshot: DrilldownSnapshot): SheetItemDrilldownSlice => {
      if (surface !== "sheet") {
        return INACTIVE_ITEM_SLICE
      }
      const index = snapshot.path.findIndex(
        (entry) => entry.id === stackEntryId,
      )
      if (index === -1) {
        return INACTIVE_ITEM_SLICE
      }
      return {
        inPath: true,
        isActive: index === snapshot.path.length - 1,
      }
    },
    [stackEntryId, surface],
  )
  const sheetSlice = useDrilldownSelector(selectItemSlice, areItemSlicesEqual)

  const drilldownRemove = drilldownStore?.actions.remove
  const drilldownSetTrigger = drilldownStore?.meta.setTriggerElement
  const triggerElementRef = useRef<HTMLElement | null>(null)
  const [triggerLabelStore] = useState(createTriggerLabelStore)
  const setTriggerElement = useCallback(
    (el: HTMLElement | null) => {
      triggerElementRef.current = el
      if (el !== null) {
        const text = el.textContent?.trim() ?? ""
        if (text.length > 0) {
          triggerLabelStore.setLabel(text)
        }
      }
      if (surface === "sheet") {
        drilldownSetTrigger?.(stackEntryId, el)
      }
    },
    [drilldownSetTrigger, stackEntryId, surface, triggerLabelStore],
  )
  const getTriggerElement = useCallback(() => triggerElementRef.current, [])

  const isDrawerOpen =
    surface === "drawer" && stateCtx.open && stateCtx.value === itemId
  const sheetInPath = sheetSlice.inPath
  const sheetIsActive = sheetSlice.isActive
  const isOpen = surface === "sheet" ? sheetInPath : isDrawerOpen

  useIsomorphicLayoutEffect(() => {
    if (surface !== "sheet") {
      return
    }
    if (triggerElementRef.current !== null) {
      drilldownSetTrigger?.(stackEntryId, triggerElementRef.current)
    }
    return () => {
      drilldownRemove?.(stackEntryId, { notify: false })
      drilldownSetTrigger?.(stackEntryId, null)
    }
  }, [drilldownRemove, drilldownSetTrigger, stackEntryId, surface])

  const { setValue } = staticCtx.actions
  const shouldBeInControlledNestedSheetPath =
    surface === "sheet" &&
    staticCtx.isNested &&
    staticCtx.isValueControlled &&
    stateCtx.open &&
    !disabled &&
    stateCtx.value === itemId

  useIsomorphicLayoutEffect(() => {
    if (!shouldBeInControlledNestedSheetPath || drilldownStore === null) {
      return
    }
    drilldownStore.actions.push({
      id: stackEntryId,
      title:
        triggerLabelStore.getLabel() ||
        triggerElementRef.current?.textContent?.trim() ||
        "",
      triggerElement: triggerElementRef.current,
      onRequestClose: (closeDetails) => {
        setValue(null, closeDetails)
      },
    })
    return () => {
      drilldownStore.actions.remove(stackEntryId, { notify: false })
    }
  }, [
    drilldownStore,
    setValue,
    shouldBeInControlledNestedSheetPath,
    stackEntryId,
    triggerLabelStore,
  ])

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
      stackEntryId,
      surface,
      edge,
      disabled,
      isOpen,
      isInPath: isOpen,
      isActive: surface === "sheet" ? sheetIsActive : isDrawerOpen,
    }),
    [
      disabled,
      edge,
      isDrawerOpen,
      isOpen,
      itemId,
      sheetIsActive,
      stackEntryId,
      surface,
    ],
  )

  const itemActionsValue = useMemo<NavigationDrilldownItemActionsValue>(
    () => ({ setTriggerElement, getTriggerElement, triggerLabelStore }),
    [getTriggerElement, setTriggerElement, triggerLabelStore],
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
      "data-slot": "systheme-navigation-menu-item",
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

function NavigationDrilldownTrigger({
  disabled,
  nativeButton,
  className,
  render,
  onClick,
  ref,
  children,
  ...restProps
}: Omit<SysthemeNavigationMenuTriggerProps, "disabled"> & {
  readonly disabled: boolean
}) {
  const staticCtx = useRequiredContext(
    SysthemeNavigationMenuStaticContext,
    "SysthemeNavigationMenuTrigger",
  )
  const itemState = useRequiredContext(
    NavigationDrilldownItemStateContext,
    "SysthemeNavigationMenuTrigger",
    "SysthemeNavigationMenuItem",
  )
  const itemActions = useRequiredContext(
    NavigationDrilldownItemActionsContext,
    "SysthemeNavigationMenuTrigger",
    "SysthemeNavigationMenuItem",
  )
  const drilldownStore = useOptionalDrilldownStore()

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
    if (label.length > 0) {
      itemActions.triggerLabelStore.setLabel(label)
    }
    onClick?.(event)
    if (event.defaultPrevented) {
      return
    }
    if (itemState.surface === "sheet" && drilldownStore !== null) {
      if (!staticCtx.isNested) {
        drilldownStore.actions.push({
          id: itemState.stackEntryId,
          title: label,
          triggerElement: event.currentTarget,
        })
        return
      }
      const openDetails = createNavigationChangeEventDetails({
        reason: "trigger-press",
        event: event.nativeEvent,
      })
      staticCtx.actions.setValue(itemState.itemId, openDetails)
      if (openDetails.isCanceled || staticCtx.isValueControlled) {
        return
      }
      drilldownStore.actions.push({
        id: itemState.stackEntryId,
        title: label,
        triggerElement: event.currentTarget,
        onRequestClose: (closeDetails, context) => {
          staticCtx.actions.setValue(null, closeDetails)
          if (!closeDetails.isCanceled && !context?.isReset) {
            drilldownStore.actions.remove(itemState.stackEntryId)
          }
        },
      })
    }
  }

  if (itemState.surface === "drawer") {
    const drawerRender =
      render === undefined && nativeButton === undefined ? (
        GHOST_BUTTON_RENDER
      ) : (
        <Button variant="ghost" nativeButton={nativeButton} render={render} />
      )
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
        render={drawerRender}
        className={cn(DRILLDOWN_TRIGGER_LAYOUT_CLASS, className)}
        onClick={handleClick}
        {...restProps}
      >
        <span className="min-w-0 truncate">{children}</span>
        {CHEVRON_RIGHT_ICON}
      </DrawerTrigger>
    )
  }

  return (
    <Button
      variant="ghost"
      ref={mergedTriggerRef as Ref<HTMLButtonElement>}
      disabled={effectiveDisabled}
      nativeButton={nativeButton}
      render={render}
      aria-expanded={itemState.isInPath}
      data-slot="systheme-navigation-menu-trigger"
      data-navigation-menu-part="trigger"
      data-surface="sheet"
      className={cn(DRILLDOWN_TRIGGER_LAYOUT_CLASS, className)}
      onClick={handleClick}
      {...restProps}
    >
      <span className="min-w-0 truncate">{children}</span>
      {CHEVRON_RIGHT_ICON}
    </Button>
  )
}

function NavigationDrilldownContent({
  title: titleProp,
  backLabel,
  className,
  render,
  children,
  ...restProps
}: Omit<SysthemeNavigationMenuContentProps, "backLabel" | "keepMounted"> & {
  readonly backLabel: string
}) {
  const staticCtx = useRequiredContext(
    SysthemeNavigationMenuStaticContext,
    "SysthemeNavigationMenuContent",
  )
  const stateCtx = useRequiredContext(
    SysthemeNavigationMenuStateContext,
    "SysthemeNavigationMenuContent",
  )
  const itemState = useRequiredContext(
    NavigationDrilldownItemStateContext,
    "SysthemeNavigationMenuContent",
    "SysthemeNavigationMenuItem",
  )
  const itemActions = useRequiredContext(
    NavigationDrilldownItemActionsContext,
    "SysthemeNavigationMenuContent",
    "SysthemeNavigationMenuItem",
  )
  const drilldownStore = useOptionalDrilldownStore()
  const showCloseButton = useNavigationOverlayShowCloseButton() ?? true
  const titleId = useId()

  const selectContentSlice = useCallback(
    (snapshot: DrilldownSnapshot): SheetContentDrilldownSlice => {
      if (itemState.surface !== "sheet" || !itemState.isInPath) {
        return EMPTY_CONTENT_SLICE
      }
      const entry = snapshot.path.find(
        (item) => item.id === itemState.stackEntryId,
      )
      return {
        stackTitle: entry?.title ?? "",
        slotElement: snapshot.slotElement,
      }
    },
    [itemState.isInPath, itemState.stackEntryId, itemState.surface],
  )
  const { stackTitle, slotElement } = useDrilldownSelector(
    selectContentSlice,
    areContentSlicesEqual,
  )
  const hasStackTitle = stackTitle.length > 0

  const needsFallbackTitle =
    itemState.isOpen && titleProp === undefined && !hasStackTitle
  const { triggerLabelStore } = itemActions
  const lazyFallbackTitle = useSyncExternalStore(
    needsFallbackTitle ? triggerLabelStore.subscribe : subscribeNoop,
    needsFallbackTitle ? triggerLabelStore.getLabel : getEmptyString,
    getEmptyString,
  )

  useIsomorphicLayoutEffect(() => {
    if (!needsFallbackTitle) {
      return
    }
    const label = itemActions.getTriggerElement()?.textContent?.trim() ?? ""
    if (label.length > 0) {
      triggerLabelStore.setLabel(label)
    }
  }, [itemActions, needsFallbackTitle, triggerLabelStore])

  let resolvedTitle: ReactNode | undefined = titleProp
  if (resolvedTitle === undefined) {
    if (hasStackTitle) {
      resolvedTitle = stackTitle
    } else if (lazyFallbackTitle.length > 0) {
      resolvedTitle = lazyFallbackTitle
    }
  }

  const resolvedFinalFocus = useNestedDrawerFinalFocus({
    parentOpen: stateCtx.open,
    getTriggerElement: itemActions.getTriggerElement,
    closingAllRef: staticCtx.closingAllRef,
  })

  const setBackButtonElement = drilldownStore?.meta.setBackButtonElement
  const stackEntryId = itemState.stackEntryId
  const attachSheetBackButtonRef = useCallback(
    (node: HTMLButtonElement | null) => {
      setBackButtonElement?.(stackEntryId, node)
    },
    [setBackButtonElement, stackEntryId],
  )
  const handleSheetBack = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      drilldownStore?.actions.pop(
        createNavigationChangeEventDetails({
          reason: "close-press",
          event: event.nativeEvent,
          trigger: event.currentTarget,
        }),
      )
    },
    [drilldownStore?.actions],
  )

  const shouldRenderContent =
    itemState.surface === "drawer" ||
    (drilldownStore !== null && itemState.isInPath && slotElement !== null)
  const contentElement = useRender({
    defaultTagName: "div",
    enabled: shouldRenderContent,
    render,
    props: {
      "data-slot": "systheme-navigation-menu-content",
      "data-surface": itemState.surface,
      className: cn(DRILLDOWN_CONTENT_CLASS, className),
      ...restProps,
      children,
    },
  })

  if (!shouldRenderContent) {
    return null
  }

  const bodyNode = (
    <NavigationScrollBody dataSlot="systheme-navigation-menu-drilldown-body">
      <InNavigationContentContext value={true}>
        {contentElement}
      </InNavigationContentContext>
    </NavigationScrollBody>
  )

  if (itemState.surface === "drawer") {
    return (
      <DrawerSurfaceContent
        edge={itemState.edge}
        open={itemState.isOpen}
        finalFocus={resolvedFinalFocus}
        componentName="SysthemeNavigationMenuDrilldown"
        innerDataSlot="systheme-navigation-menu-drilldown-inner"
      >
        <DrilldownSubHeader
          surface="drawer"
          edge={itemState.edge}
          title={resolvedTitle}
          titleId={titleId}
          backLabel={backLabel}
          data-navigation-menu-part="drilldown-header"
        />
        {bodyNode}
      </DrawerSurfaceContent>
    )
  }

  if (drilldownStore === null || !itemState.isInPath || slotElement === null) {
    return null
  }

  return createPortal(
    <div
      role="region"
      aria-labelledby={titleId}
      data-slot="systheme-navigation-menu-drilldown-panel"
      data-surface="sheet"
      data-state={itemState.isActive ? "active" : "inactive"}
      hidden={!itemState.isActive}
      className="flex min-h-0 flex-1 flex-col transition duration-150 ease-out motion-safe:starting:translate-x-2 motion-safe:rtl:starting:-translate-x-2 starting:opacity-0 motion-reduce:transition-none"
    >
      <DrilldownSubHeader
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
    slotElement,
  )
}

function TopLevelNavigationMenuDrilldown<
  TBreakpoint extends string = Breakpoint,
>(props: SysthemeNavigationMenuProps<TBreakpoint>) {
  const controller = useDrilldownController()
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

/** Props for `<SysthemeNavigationMenuDrilldown>`. */
export type SysthemeNavigationMenuDrilldownProps<
  TBreakpoint extends string = Breakpoint,
> = SysthemeNavigationMenuProps<TBreakpoint>

export function SysthemeNavigationMenuDrilldown<
  TBreakpoint extends string = Breakpoint,
>(props: SysthemeNavigationMenuDrilldownProps<TBreakpoint>) {
  const parentStatic = use(SysthemeNavigationMenuStaticContext)
  const parentState = use(SysthemeNavigationMenuStateContext)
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
