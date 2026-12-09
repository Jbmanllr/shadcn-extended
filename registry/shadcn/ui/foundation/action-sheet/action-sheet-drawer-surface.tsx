"use client"

import {
  createContext,
  use,
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { mergeProps } from "@base-ui/react/merge-props"
import type { BaseUIEvent, HTMLProps } from "@base-ui/react/types"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"

import {
  ActionSheetInsideFooterContext,
  ActionSheetInsideHeaderContext,
  ActionSheetMenuProvider,
  ActionSheetSlotsProvider,
  createActionSheetChangeEventDetails,
  isEscapeDismissReason,
  isNodeInRealm,
  isVisuallyHiddenActionSheetChrome,
  resolveDrawerSnapPointsForEdge,
  syncActionSheetTitleAria,
  useActionSheetShowCloseButton,
  useActionSheetSlotActions,
  useActionSheetSlotElements,
  useActionSheetSubContainerKeyDown,
  useMenuSurfaceAttrs,
  useOptionalActionSheetMenu,
  useOptionalActionSheetMenuStable,
  useWarnStandaloneActionSheetChrome,
  type ActionSheetChromeCloseProps,
  type ActionSheetChromeDescriptionProps,
  type ActionSheetChromeFooterProps,
  type ActionSheetChromeHeaderProps,
  type ActionSheetChromeTitleProps,
  type ActionSheetDrawerSurfaceAdapter,
  type ActionSheetSubChangeEventDetails,
  type ActionSheetSubContentProps,
  type ActionSheetSubContentState,
  type ActionSheetSubProps,
  type ActionSheetSubTriggerProps,
  type ActionSheetSubTriggerState,
  type ActionSheetSurfaceContentProps,
  type ActionSheetSurfaceRootProps,
  type ActionSheetSurfaceTriggerProps,
} from "@/components/ui/action-sheet-core"
import {
  ACTION_SHEET_ROW_BASE_CLASS,
  ActionSheetGroupContext,
  ActionSheetList,
  resolveActionSheetStyle,
  resolveNativeButton,
  useActionSheetRovingTabIndex,
} from "@/components/ui/action-sheet-items"
import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerClose,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  DrawerSurfaceBody,
  DrawerSurfaceClose,
  DrawerSurfaceContent,
  DrawerSurfaceDescription,
  DrawerSurfaceFooter,
  DrawerSurfaceHeader,
  DrawerSurfaceRoot,
  DrawerSurfaceTrigger,
  useNestedDrawerFinalFocus,
} from "@/components/ui/drawer-surface"
import { isEditableEventTarget, isRtlElement } from "@/lib/dom-utils"
import {
  edgeToDrawerSwipeDirection,
  resolveEmptyStateClassName,
  resolveOverlayShowCloseButton,
} from "@/lib/overlay-surface-contract"
import {
  renderInOptionalSlot,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useRequiredContext,
  useSyncedFallbackRender,
  useSyncedRenderElementId,
  useTitleRegistryStore,
} from "@/lib/react-utils"
import { useResponsiveDefaultEdge } from "@/lib/responsive-config-context"
import { resolveSurfaceEdge, type EdgeDirection } from "@/lib/responsive-engine"

const DRAWER_ACTION_SHEET_TRAILING_CLASS =
  "[:where(&:not(:has(>[data-slot=action-sheet-trailing-slot]_[data-action-sheet-trailing]))>[data-responsive-overlay-body]>[data-slot=action-sheet-list])]:[--action-sheet-list-pb:1rem]"

const DRAWER_ACTION_SHEET_LEADING_CLOSE_CLEARANCE_CLASS =
  "[:where(&:not(:has(>[data-slot=action-sheet-leading-slot]_[data-action-sheet-leading]))>[data-responsive-overlay-body]>[data-slot=action-sheet-list])]:[--action-sheet-list-pt:3rem]"

const SUB_BACK_BUTTON_CLASS =
  "relative shrink-0 after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-x-1/2 after:-translate-y-1/2 after:content-['']"

const DEFAULT_FALLBACK_SUBMENU_TITLE = "Submenu"

function useResolvedDrawerEdge(
  edgeProp: EdgeDirection | undefined,
): EdgeDirection {
  const defaultEdge = useResponsiveDefaultEdge()
  const menuContext = useOptionalActionSheetMenuStable()
  return resolveSurfaceEdge(
    "drawer",
    edgeProp ?? menuContext?.state.edge,
    defaultEdge,
  )
}

export function ActionSheetDrawerRoot<Payload = unknown>({
  open,
  defaultOpen,
  edge,
  modal,
  swipeDirection,
  disabled = false,
  drawerProps,
  onOpenChange,
  onOpenChangeComplete,
  actionsRef,
  handle,
  triggerId,
  defaultTriggerId,
  children,
}: ActionSheetSurfaceRootProps<Payload>) {
  const resolvedEdge = useResolvedDrawerEdge(edge)
  const snapPointsProps = resolveDrawerSnapPointsForEdge(
    drawerProps,
    resolvedEdge,
  )

  const handleOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: DrawerPrimitive.Root.ChangeEventDetails,
    ) => {
      if (disabled && nextOpen) {
        eventDetails.cancel()
        return
      }
      onOpenChange?.(nextOpen, eventDetails)
    },
    [disabled, onOpenChange],
  )

  return (
    <DrawerSurfaceRoot<Payload>
      open={open}
      defaultOpen={defaultOpen}
      edge={resolvedEdge}
      modal={modal}
      swipeDirection={swipeDirection}
      showSwipeHandle={drawerProps?.showSwipeHandle}
      disablePointerDismissal={drawerProps?.disablePointerDismissal}
      onOpenChange={handleOpenChange}
      onOpenChangeComplete={onOpenChangeComplete}
      actionsRef={actionsRef}
      handle={handle as DrawerPrimitive.Handle<Payload> | undefined}
      triggerId={triggerId}
      defaultTriggerId={defaultTriggerId}
      snapPoints={snapPointsProps.snapPoints}
      snapPoint={snapPointsProps.snapPoint}
      defaultSnapPoint={snapPointsProps.defaultSnapPoint}
      onSnapPointChange={snapPointsProps.onSnapPointChange}
      snapToSequentialPoints={snapPointsProps.snapToSequentialPoints}
    >
      {children}
    </DrawerSurfaceRoot>
  )
}

export function ActionSheetDrawerTrigger<Payload = unknown>({
  edge,
  handle,
  ...props
}: ActionSheetSurfaceTriggerProps<Payload>) {
  const resolvedEdge = useResolvedDrawerEdge(edge)
  return (
    <DrawerSurfaceTrigger<Payload>
      edge={resolvedEdge}
      handle={handle as DrawerPrimitive.Handle<Payload> | undefined}
      {...(props as Omit<DrawerPrimitive.Trigger.Props<Payload>, "handle">)}
    />
  )
}

export function ActionSheetDrawerContent({
  edge: edgeProp,
  open: openProp,
  showCloseButton,
  closeIcon,
  defaultAriaLabel = "Menu",
  loopFocus: loopFocusProp,
  componentName = "ActionSheet",
  innerDataSlot = "action-sheet-inner",
  bodyDataSlot = "action-sheet-body",
  initialFocus,
  finalFocus,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  style,
  render,
  ref,
  children,
  // Strip Sheet-only outside-dismiss props so they never reach the Drawer DOM node.
  modal: _modal,
  disablePointerDismissal: _disablePointerDismissal,
  onOutsideDismissOpenChange: _onOutsideDismissOpenChange,
  outsideDismissHandle: _outsideDismissHandle,
  getDismissTriggerElement: _getDismissTriggerElement,
  leadingSlotRef,
  trailingSlotRef,
  titleStore: titleStoreProp,
  rovingStore,
  listRuntimeRef,
  ...props
}: ActionSheetSurfaceContentProps) {
  const menuContext = useOptionalActionSheetMenu()
  const resolvedEdge = useResolvedDrawerEdge(edgeProp)
  const resolvedOpen = openProp ?? menuContext?.state.open ?? true
  const resolvedLoopFocus =
    loopFocusProp ?? menuContext?.state.loopFocus ?? true
  const resolvedShowCloseButton = resolveOverlayShowCloseButton(
    showCloseButton,
    "drawer",
  )

  const ownTitleStore = useTitleRegistryStore()
  const titleStore = titleStoreProp ?? ownTitleStore
  const popupRef = useRef<HTMLDivElement | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)
  const mergedPopupRef = useMergedRefs<HTMLDivElement>(popupRef, ref)
  const [leadingSlot, setLeadingSlot] = useState<HTMLDivElement | null>(null)
  const [trailingSlot, setTrailingSlot] = useState<HTMLDivElement | null>(null)
  const mergedLeadingSlotRef = useMergedRefs<HTMLDivElement>(
    setLeadingSlot,
    leadingSlotRef,
  )
  const mergedTrailingSlotRef = useMergedRefs<HTMLDivElement>(
    setTrailingSlot,
    trailingSlotRef,
  )

  const fallbackAriaLabel =
    defaultAriaLabel !== undefined && defaultAriaLabel.trim().length > 0
      ? defaultAriaLabel
      : undefined

  useIsomorphicLayoutEffect(() => {
    const syncTitleAria = () => {
      const snapshot = titleStore.getSnapshot()
      syncActionSheetTitleAria({
        popup: popupRef.current,
        list: listRef.current,
        hasMountedTitle: snapshot.hasMountedTitle,
        titleId: snapshot.titleId,
        ariaLabel,
        ariaLabelledBy,
        fallbackAriaLabel,
      })
    }

    syncTitleAria()
    return titleStore.subscribe(syncTitleAria)
  }, [ariaLabel, ariaLabelledBy, fallbackAriaLabel, resolvedOpen, titleStore])

  const initialPopupAriaLabel =
    ariaLabel ?? (ariaLabelledBy === undefined ? fallbackAriaLabel : undefined)
  const popupAriaProps = {
    ...(initialPopupAriaLabel !== undefined
      ? { "aria-label": initialPopupAriaLabel }
      : {}),
    ...(ariaLabelledBy !== undefined
      ? { "aria-labelledby": ariaLabelledBy }
      : {}),
  }

  let listAriaProps: {
    readonly "aria-labelledby"?: string
    readonly "aria-label"?: string
  } = {}
  if (ariaLabelledBy !== undefined) {
    listAriaProps = {
      "aria-labelledby": ariaLabelledBy,
      ...(ariaLabel !== undefined ? { "aria-label": ariaLabel } : {}),
    }
  } else if (ariaLabel !== undefined) {
    listAriaProps = { "aria-label": ariaLabel }
  } else if (fallbackAriaLabel !== undefined) {
    listAriaProps = { "aria-label": fallbackAriaLabel }
  }

  return (
    <ActionSheetSlotsProvider
      leadingSlot={leadingSlot}
      trailingSlot={trailingSlot}
      showCloseButton={resolvedShowCloseButton}
      registerTitle={titleStore.registerTitle}
    >
      <DrawerSurfaceContent
        ref={mergedPopupRef}
        edge={resolvedEdge}
        open={resolvedOpen}
        showCloseButton={resolvedShowCloseButton}
        closeIcon={closeIcon}
        componentName={componentName}
        warnMissingAccessibleName={false}
        innerDataSlot={innerDataSlot}
        innerClassName={cn(
          DRAWER_ACTION_SHEET_TRAILING_CLASS,
          resolvedShowCloseButton &&
            DRAWER_ACTION_SHEET_LEADING_CLOSE_CLEARANCE_CLASS,
        )}
        initialFocus={initialFocus}
        finalFocus={
          finalFocus ?? menuContext?.meta.resolveFinalFocus(undefined)
        }
        className={className}
        style={style as DrawerPrimitive.Popup.Props["style"]}
        render={render as DrawerPrimitive.Popup.Props["render"]}
        {...popupAriaProps}
        {...props}
      >
        <div
          ref={mergedLeadingSlotRef}
          data-slot="action-sheet-leading-slot"
          className="contents"
        />
        <DrawerSurfaceBody dataSlot={bodyDataSlot} edge={resolvedEdge}>
          <ActionSheetList
            ref={listRef}
            loopFocus={resolvedLoopFocus}
            rovingStore={rovingStore}
            listRuntimeRef={listRuntimeRef}
            {...listAriaProps}
            className="p-2 pt-(--action-sheet-list-pt,0.5rem) pb-(--action-sheet-list-pb,0.5rem)"
          >
            {children}
          </ActionSheetList>
        </DrawerSurfaceBody>
        <div
          ref={mergedTrailingSlotRef}
          data-slot="action-sheet-trailing-slot"
          className="contents"
        />
      </DrawerSurfaceContent>
    </ActionSheetSlotsProvider>
  )
}

/**
 * Default Drawer Action Sheet surface adapter (`0 B` Sheet, `0 B` drill-down).
 * Optional chrome and nested Drawer submenu components are exported separately
 * as named exports so Rolldown eliminates them to `0 B` on flat menus.
 */
export const actionSheetDrawerSurface: ActionSheetDrawerSurfaceAdapter =
  /*#__PURE__*/ Object.freeze({
    kind: "drawer" as const,
    Root: ActionSheetDrawerRoot,
    Trigger: ActionSheetDrawerTrigger,
    Content: ActionSheetDrawerContent,
  })

// ---------------------------------------------------------------------------
// Separate named Drawer Action Sheet chrome parts (tree-shaken on flat menus)
// ---------------------------------------------------------------------------

export function ActionSheetDrawerHeader({
  edge: edgeProp,
  clearSheetCloseButton: clearCloseButtonProp,
  className,
  children,
  ...props
}: ActionSheetChromeHeaderProps) {
  const edge = useResolvedDrawerEdge(edgeProp)
  const slotElements = useActionSheetSlotElements()
  const slotActions = useActionSheetSlotActions()
  const slotShowClose = useActionSheetShowCloseButton()
  const registerLeading = slotActions?.registerLeading

  useIsomorphicLayoutEffect(() => {
    if (registerLeading === undefined) {
      return
    }
    return registerLeading()
  }, [registerLeading])

  const content = (
    <ActionSheetInsideHeaderContext value={true}>
      <DrawerSurfaceHeader
        edge={edge}
        clearCloseButton={clearCloseButtonProp ?? slotShowClose}
        data-action-sheet-leading=""
        className={className}
        {...props}
      >
        {children}
      </DrawerSurfaceHeader>
    </ActionSheetInsideHeaderContext>
  )

  return renderInOptionalSlot(
    content,
    slotElements !== null,
    slotElements?.leadingSlot,
  )
}

export function ActionSheetDrawerTitle({
  edge: edgeProp,
  id: idProp,
  className,
  render,
  ref,
  ...props
}: ActionSheetChromeTitleProps) {
  const edge = useResolvedDrawerEdge(edgeProp)
  const insideHeader = use(ActionSheetInsideHeaderContext)
  const slotActions = useActionSheetSlotActions()
  const slotElements = useActionSheetSlotElements(!insideHeader)
  const localRef = useRef<HTMLHeadingElement | null>(null)

  const registerTitle = slotActions?.registerTitle
  const registerLeading = slotActions?.registerLeading
  const needsSlotPortal = !insideHeader && slotElements !== null
  const canRender = !needsSlotPortal || slotElements.leadingSlot !== null
  const {
    fallbackId,
    syncedId,
    ref: syncedRef,
  } = useSyncedRenderElementId<HTMLHeadingElement>({
    render,
    id: idProp,
    ref,
    ready: canRender,
  })
  const mergedRef = useMergedRefs<HTMLHeadingElement>(localRef, syncedRef)
  const effectiveRender = useSyncedFallbackRender(render, fallbackId, syncedId)
  const resolvedClassName = resolveEmptyStateClassName(className)
  const isStandaloneVisuallyHidden =
    !insideHeader &&
    isVisuallyHiddenActionSheetChrome(
      null,
      resolvedClassName,
      props.hidden,
      render,
    )

  useIsomorphicLayoutEffect(() => {
    if (registerTitle === undefined) {
      return
    }
    return registerTitle(syncedId)
  }, [registerTitle, syncedId])

  useIsomorphicLayoutEffect(() => {
    if (insideHeader || !canRender) {
      return
    }
    const element = localRef.current
    const hiddenChrome = isVisuallyHiddenActionSheetChrome(
      element,
      resolvedClassName,
      props.hidden,
      render,
    )
    if (element !== null) {
      if (hiddenChrome) {
        element.removeAttribute("data-action-sheet-leading")
      } else {
        element.setAttribute("data-action-sheet-leading", "")
      }
    }
    if (registerLeading === undefined || hiddenChrome) {
      return
    }
    return registerLeading()
  }, [
    canRender,
    insideHeader,
    props.hidden,
    registerLeading,
    render,
    resolvedClassName,
  ])

  useWarnStandaloneActionSheetChrome(
    "ActionSheetTitle",
    insideHeader,
    canRender,
    localRef,
    resolvedClassName,
  )

  const leadingAttr =
    !insideHeader && !isStandaloneVisuallyHidden ? "" : undefined
  const content = (
    <DrawerTitle
      ref={mergedRef}
      id={render === undefined ? fallbackId : syncedId}
      render={effectiveRender}
      {...(resolvedClassName !== undefined
        ? { className: resolvedClassName }
        : {})}
      data-surface="drawer"
      data-edge={edge}
      data-action-sheet-leading={leadingAttr}
      {...props}
    />
  )

  return renderInOptionalSlot(
    content,
    needsSlotPortal,
    slotElements?.leadingSlot,
  )
}

export function ActionSheetDrawerDescription({
  edge: edgeProp,
  className,
  render,
  ref,
  ...props
}: ActionSheetChromeDescriptionProps) {
  const edge = useResolvedDrawerEdge(edgeProp)
  const insideHeader = use(ActionSheetInsideHeaderContext)
  const slotActions = useActionSheetSlotActions()
  const slotElements = useActionSheetSlotElements(!insideHeader)
  const localRef = useRef<HTMLParagraphElement | null>(null)
  const mergedRef = useMergedRefs<HTMLParagraphElement>(localRef, ref)
  const registerLeading = slotActions?.registerLeading
  const needsSlotPortal = !insideHeader && slotElements !== null
  const canRender = !needsSlotPortal || slotElements.leadingSlot !== null
  const resolvedClassName = resolveEmptyStateClassName(className)
  const isStandaloneVisuallyHidden =
    !insideHeader &&
    isVisuallyHiddenActionSheetChrome(
      null,
      resolvedClassName,
      props.hidden,
      render,
    )

  useIsomorphicLayoutEffect(() => {
    if (insideHeader || !canRender) {
      return
    }
    const element = localRef.current
    const hiddenChrome = isVisuallyHiddenActionSheetChrome(
      element,
      resolvedClassName,
      props.hidden,
      render,
    )
    if (element !== null) {
      if (hiddenChrome) {
        element.removeAttribute("data-action-sheet-leading")
      } else {
        element.setAttribute("data-action-sheet-leading", "")
      }
    }
    if (registerLeading === undefined || hiddenChrome) {
      return
    }
    return registerLeading()
  }, [
    canRender,
    insideHeader,
    props.hidden,
    registerLeading,
    render,
    resolvedClassName,
  ])

  useWarnStandaloneActionSheetChrome(
    "ActionSheetDescription",
    insideHeader,
    canRender,
    localRef,
    resolvedClassName,
  )

  const content = (
    <DrawerSurfaceDescription
      ref={mergedRef}
      edge={edge}
      render={render}
      className={className}
      data-action-sheet-leading={
        !insideHeader && !isStandaloneVisuallyHidden ? "" : undefined
      }
      {...props}
    />
  )

  return renderInOptionalSlot(
    content,
    needsSlotPortal,
    slotElements?.leadingSlot,
  )
}

export function ActionSheetDrawerFooter({
  edge: edgeProp,
  className,
  children,
  ...props
}: ActionSheetChromeFooterProps) {
  const edge = useResolvedDrawerEdge(edgeProp)
  const slotElements = useActionSheetSlotElements()
  const slotActions = useActionSheetSlotActions()
  const registerTrailing = slotActions?.registerTrailing

  useIsomorphicLayoutEffect(() => {
    if (registerTrailing === undefined) {
      return
    }
    return registerTrailing()
  }, [registerTrailing])

  const content = (
    <ActionSheetInsideFooterContext value={true}>
      <DrawerSurfaceFooter
        edge={edge}
        data-action-sheet-trailing=""
        className={className}
        {...props}
      >
        {children}
      </DrawerSurfaceFooter>
    </ActionSheetInsideFooterContext>
  )

  return renderInOptionalSlot(
    content,
    slotElements !== null,
    slotElements?.trailingSlot,
  )
}

export function ActionSheetDrawerClose({
  edge: edgeProp,
  disabled,
  onClick,
  render,
  nativeButton,
  type,
  ref,
  ...props
}: ActionSheetChromeCloseProps) {
  const edge = useResolvedDrawerEdge(edgeProp)
  const insideHeader = use(ActionSheetInsideHeaderContext)
  const insideFooter = use(ActionSheetInsideFooterContext)
  const insideGroup = use(ActionSheetGroupContext) !== null
  const slotElements = useActionSheetSlotElements(
    !insideHeader && !insideFooter && !insideGroup,
  )

  const content = (
    <DrawerSurfaceClose
      edge={edge}
      ref={ref}
      disabled={disabled}
      onClick={onClick}
      render={render}
      nativeButton={nativeButton}
      type={type}
      {...props}
    />
  )

  const needsSlotPortal =
    !insideHeader && !insideFooter && !insideGroup && slotElements !== null

  return renderInOptionalSlot(
    content,
    needsSlotPortal,
    slotElements?.trailingSlot,
  )
}

// ---------------------------------------------------------------------------
// Separate named nested Drawer submenu exports (Spike 1 Constraints #1 & #2:
// 0 B Sheet, 0 B responsive-drilldown.tsx, 0 B on flat menus)
// ---------------------------------------------------------------------------

interface DrawerSubStateValue {
  readonly open: boolean
  readonly disabled: boolean
  readonly title: ReactNode | undefined
  readonly capturedTitle: string
}

interface DrawerSubActionsValue {
  readonly setCapturedTitle: (title: string) => void
  readonly setTriggerElement: (element: HTMLElement | null) => void
  readonly getTriggerElement: () => HTMLElement | null
  readonly closingAllRef: RefObject<boolean>
  readonly markClosingAll: () => void
  readonly openSub: (
    capturedLabel: string,
    triggerElement: HTMLElement | null,
    nativeEvent?: Event,
  ) => void
  readonly closeSub: (eventDetails?: ActionSheetSubChangeEventDetails) => void
}

interface DrawerSubMetaValue {
  readonly edge: EdgeDirection
  readonly loopFocus: boolean | undefined
  readonly closeParentOnEsc: boolean
}

const DrawerSubStateContext =
  /*#__PURE__*/ createContext<DrawerSubStateValue | null>(null)
const DrawerSubActionsContext =
  /*#__PURE__*/ createContext<DrawerSubActionsValue | null>(null)
const DrawerSubMetaContext =
  /*#__PURE__*/ createContext<DrawerSubMetaValue | null>(null)

function useDrawerSubState(): DrawerSubStateValue {
  return useRequiredContext(
    DrawerSubStateContext,
    "ActionSheetDrawerSubTrigger and ActionSheetDrawerSubContent",
    "an ActionSheetDrawerSub",
  )
}

function useDrawerSubActions(): DrawerSubActionsValue {
  return useRequiredContext(
    DrawerSubActionsContext,
    "ActionSheetDrawerSubTrigger and ActionSheetDrawerSubContent",
    "an ActionSheetDrawerSub",
  )
}

function useDrawerSubMeta(): DrawerSubMetaValue {
  return useRequiredContext(
    DrawerSubMetaContext,
    "ActionSheetDrawerSubTrigger and ActionSheetDrawerSubContent",
    "an ActionSheetDrawerSub",
  )
}

const DRAWER_SUB_TRIGGER_STATE_MAPPING = {
  open(value: boolean) {
    return value ? { "data-popup-open": "" } : null
  },
  disabled(value: boolean) {
    return value ? { "data-disabled": "" } : null
  },
}

export function ActionSheetDrawerSub({
  title,
  open: openProp,
  defaultOpen = false,
  disabled = false,
  loopFocus,
  closeParentOnEsc: closeParentOnEscProp,
  onOpenChange,
  onOpenChangeComplete,
  actionsRef,
  children,
}: ActionSheetSubProps) {
  const menuContext = useOptionalActionSheetMenuStable()
  const resolvedEdge = useResolvedDrawerEdge(undefined)
  const resolvedCloseParentOnEsc =
    closeParentOnEscProp ?? menuContext?.state.closeParentOnEsc ?? false

  const isControlled = openProp !== undefined
  const [uncontrolledOpen, setUncontrolledOpen] = useState<boolean>(
    () => defaultOpen && !disabled,
  )
  const [prevDisabled, setPrevDisabled] = useState<boolean>(disabled)
  if (prevDisabled !== disabled) {
    setPrevDisabled(disabled)
    if (disabled && !isControlled && uncontrolledOpen) {
      setUncontrolledOpen(false)
    }
  }
  const drawerOpen = isControlled ? openProp : uncontrolledOpen

  const [capturedTitle, setCapturedTitle] = useState<string>("")
  const triggerElementRef = useRef<HTMLElement | null>(null)
  const closingAllRef = useRef(false)
  const onOpenChangeRef = useRef(onOpenChange)
  const onOpenChangeCompleteRef = useRef(onOpenChangeComplete)
  const closeAllRef = useRef(menuContext?.actions.closeAll)
  const closeParentOnEscRef = useRef(resolvedCloseParentOnEsc)

  useIsomorphicLayoutEffect(() => {
    onOpenChangeRef.current = onOpenChange
    onOpenChangeCompleteRef.current = onOpenChangeComplete
    closeAllRef.current = menuContext?.actions.closeAll
    closeParentOnEscRef.current = resolvedCloseParentOnEsc
  }, [
    menuContext?.actions.closeAll,
    onOpenChange,
    onOpenChangeComplete,
    resolvedCloseParentOnEsc,
  ])

  const markClosingAll = useCallback(() => {
    closingAllRef.current = true
  }, [])

  const setTriggerElement = useCallback((element: HTMLElement | null) => {
    triggerElementRef.current = element
  }, [])

  const getTriggerElement = useCallback(() => triggerElementRef.current, [])

  const handleDrawerOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: ActionSheetSubChangeEventDetails) => {
      if (disabled && nextOpen) {
        eventDetails.cancel()
        return
      }
      if (nextOpen) {
        closingAllRef.current = false
      }
      const shouldCloseParentOnEsc =
        !nextOpen &&
        closeParentOnEscRef.current &&
        isEscapeDismissReason(eventDetails.reason)
      // Check child cancelable veto BEFORE closing parent so a vetoed child
      // never leaves an uncontrolled parent closed.
      onOpenChangeRef.current?.(nextOpen, eventDetails)
      if (eventDetails.isCanceled) {
        return
      }
      if (shouldCloseParentOnEsc) {
        const closedRoot = closeAllRef.current?.()
        if (closedRoot === false) {
          eventDetails.cancel()
          return
        }
        closingAllRef.current = true
      }
      if (!isControlled) {
        setUncontrolledOpen(nextOpen)
      }
    },
    [disabled, isControlled],
  )

  const handleDrawerOpenChangeComplete = useCallback((nextOpen: boolean) => {
    if (!nextOpen) {
      closingAllRef.current = false
    }
    onOpenChangeCompleteRef.current?.(nextOpen)
  }, [])

  const openSub = useCallback(
    (
      _capturedLabel: string,
      triggerElement: HTMLElement | null,
      nativeEvent?: Event,
    ) => {
      if (disabled) {
        return
      }
      closingAllRef.current = false
      const eventDetails = createActionSheetChangeEventDetails({
        reason: "trigger-press",
        event: nativeEvent,
        trigger: triggerElement ?? undefined,
      })
      handleDrawerOpenChange(true, eventDetails)
    },
    [disabled, handleDrawerOpenChange],
  )

  const closeSub = useCallback(
    (eventDetails?: ActionSheetSubChangeEventDetails) => {
      const closeDetails =
        eventDetails ??
        createActionSheetChangeEventDetails({ reason: "close-press" })
      handleDrawerOpenChange(false, closeDetails)
    },
    [handleDrawerOpenChange],
  )

  const subOpen = drawerOpen && !disabled

  const stateValue = useMemo<DrawerSubStateValue>(
    () => ({
      open: subOpen,
      disabled,
      title,
      capturedTitle,
    }),
    [capturedTitle, disabled, subOpen, title],
  )

  const actionsValue = useMemo<DrawerSubActionsValue>(
    () => ({
      setCapturedTitle,
      setTriggerElement,
      getTriggerElement,
      closingAllRef,
      markClosingAll,
      openSub,
      closeSub,
    }),
    [closeSub, getTriggerElement, markClosingAll, openSub, setTriggerElement],
  )

  const metaValue = useMemo<DrawerSubMetaValue>(
    () => ({
      edge: resolvedEdge,
      loopFocus,
      closeParentOnEsc: resolvedCloseParentOnEsc,
    }),
    [loopFocus, resolvedCloseParentOnEsc, resolvedEdge],
  )

  return (
    <DrawerSubMetaContext value={metaValue}>
      <DrawerSubActionsContext value={actionsValue}>
        <DrawerSubStateContext value={stateValue}>
          <Drawer
            open={subOpen}
            onOpenChange={handleDrawerOpenChange}
            onOpenChangeComplete={handleDrawerOpenChangeComplete}
            actionsRef={actionsRef}
            swipeDirection={edgeToDrawerSwipeDirection(resolvedEdge)}
          >
            {children}
          </Drawer>
        </DrawerSubStateContext>
      </DrawerSubActionsContext>
    </DrawerSubMetaContext>
  )
}

interface ActionSheetDrawerSubTriggerRowProps {
  readonly triggerProps: HTMLProps
  readonly render: ActionSheetSubTriggerProps["render"]
  readonly state: ActionSheetSubTriggerState
  readonly inset: boolean
  readonly disabled: boolean
  readonly itemId: string
  readonly tabIndex: number | undefined
  readonly type: ActionSheetSubTriggerProps["type"]
  readonly role: string | undefined
  readonly surfaceAttrs: {
    readonly "data-surface"?: string | undefined
    readonly "data-edge"?: EdgeDirection | undefined
  }
  readonly className: string | undefined
  readonly style: ActionSheetSubTriggerProps["style"]
  readonly onClick: ActionSheetSubTriggerProps["onClick"]
  readonly onKeyDown: ActionSheetSubTriggerProps["onKeyDown"]
  readonly onRowClick: (event: BaseUIEvent<MouseEvent<HTMLElement>>) => void
  readonly onRowKeyDown: (
    event: BaseUIEvent<KeyboardEvent<HTMLElement>>,
  ) => void
  readonly rowRestProps: Record<string, unknown>
  readonly children: ReactNode
}

function ActionSheetDrawerSubTriggerRow({
  triggerProps,
  render,
  state,
  inset,
  disabled,
  itemId,
  tabIndex,
  type,
  role,
  surfaceAttrs,
  className,
  style,
  onClick,
  onKeyDown,
  onRowClick,
  onRowKeyDown,
  rowRestProps,
  children,
}: ActionSheetDrawerSubTriggerRowProps) {
  const { ref: triggerRef, ...restTriggerProps } = triggerProps as HTMLProps & {
    readonly ref?: Ref<HTMLElement> | undefined
  }

  const rowProps: HTMLProps & Record<string, unknown> = {
    role: role ?? "menuitem",
    "aria-haspopup": "menu",
    ...(state.open
      ? { "aria-expanded": true as const }
      : { "aria-expanded": false as const }),
    ...(disabled ? { "aria-disabled": "true" as const } : {}),
    "data-slot": "action-sheet-sub-trigger",
    "data-action-sheet-item-id": itemId,
    ...surfaceAttrs,
    ...(inset ? { "data-inset": "" } : {}),
    ...(disabled ? { "data-disabled": "" } : {}),
    ...(state.open ? { "data-popup-open": "" } : {}),
    ...(tabIndex !== undefined ? { tabIndex } : {}),
    ...(type !== undefined ? { type } : {}),
    onClick: onRowClick,
    onKeyDown: onRowKeyDown,
  }

  const guardedConsumerOnClick =
    onClick !== undefined
      ? (event: BaseUIEvent<MouseEvent<HTMLElement>>) => {
          if (
            !isNodeInRealm(event.target, event.currentTarget.ownerDocument) ||
            !event.currentTarget.contains(event.target)
          ) {
            event.preventBaseUIHandler()
            return
          }
          if (disabled) {
            event.preventDefault()
            event.stopPropagation()
            event.preventBaseUIHandler()
            return
          }
          onClick(event as BaseUIEvent<MouseEvent<HTMLButtonElement>>)
        }
      : undefined

  const consumerProps: HTMLProps = {
    ...(rowRestProps as HTMLProps),
    ...(guardedConsumerOnClick !== undefined
      ? { onClick: guardedConsumerOnClick }
      : {}),
    ...(onKeyDown !== undefined
      ? { onKeyDown: onKeyDown as HTMLProps["onKeyDown"] }
      : {}),
  }

  const resolvedStyle = resolveActionSheetStyle(style, state)
  const mergedProps = mergeProps(
    { "data-slot": "action-sheet-sub-trigger" } as HTMLProps,
    restTriggerProps,
    rowProps,
    consumerProps,
    resolvedStyle !== undefined ? { style: resolvedStyle } : undefined,
  )

  return useRender<ActionSheetSubTriggerState, HTMLElement>({
    defaultTagName: "button",
    render,
    ref: triggerRef,
    state,
    stateAttributesMapping: DRAWER_SUB_TRIGGER_STATE_MAPPING,
    props: {
      ...mergedProps,
      className: cn(ACTION_SHEET_ROW_BASE_CLASS, className),
      children,
    },
  })
}

export function ActionSheetDrawerSubTrigger({
  render,
  className,
  style,
  children,
  inset = false,
  disabled = false,
  nativeButton,
  type,
  role: roleProp,
  onClick,
  onKeyDown,
  tabIndex: tabIndexProp,
  ref,
  ...props
}: ActionSheetSubTriggerProps) {
  const menuContext = useOptionalActionSheetMenuStable()
  const subState = useDrawerSubState()
  const subActions = useDrawerSubActions()
  const surfaceAttrs = useMenuSurfaceAttrs(menuContext)

  const isDisabled = disabled || subState.disabled
  const { itemId, tabIndex } = useActionSheetRovingTabIndex(
    isDisabled,
    tabIndexProp,
  )

  const { setTriggerElement, setCapturedTitle, openSub } = subActions
  const mergedRef = useMergedRefs<HTMLButtonElement>(ref, setTriggerElement)
  const resolvedNativeButton = resolveNativeButton(render, nativeButton)

  const handleRowKeyDown = (event: BaseUIEvent<KeyboardEvent<HTMLElement>>) => {
    if (
      event.defaultPrevented ||
      !isNodeInRealm(event.target, event.currentTarget.ownerDocument) ||
      !event.currentTarget.contains(event.target) ||
      isEditableEventTarget(event.target)
    ) {
      return
    }

    const openKey = isRtlElement(event.currentTarget)
      ? "ArrowLeft"
      : "ArrowRight"

    if (event.key === openKey && !isDisabled) {
      event.preventDefault()
      event.preventBaseUIHandler()
      const label = event.currentTarget.textContent?.trim() ?? ""
      setCapturedTitle(label)
      openSub(label, event.currentTarget, event.nativeEvent)
    }
  }

  const handleDrawerRowClick = (
    event: BaseUIEvent<MouseEvent<HTMLElement>>,
  ) => {
    if (
      !isNodeInRealm(event.target, event.currentTarget.ownerDocument) ||
      !event.currentTarget.contains(event.target)
    ) {
      event.preventBaseUIHandler()
      return
    }
    if (isDisabled) {
      event.preventDefault()
      event.stopPropagation()
      event.preventBaseUIHandler()
      return
    }
    const label = event.currentTarget.textContent?.trim() ?? ""
    setCapturedTitle(label)
  }

  const triggerState: ActionSheetSubTriggerState = {
    open: subState.open,
    disabled: isDisabled,
  }

  return (
    <DrawerTrigger
      ref={mergedRef}
      disabled={isDisabled}
      nativeButton={resolvedNativeButton}
      render={(triggerProps) => (
        <ActionSheetDrawerSubTriggerRow
          triggerProps={triggerProps}
          render={render}
          state={triggerState}
          inset={inset}
          disabled={isDisabled}
          itemId={itemId}
          tabIndex={tabIndex}
          type={type}
          role={roleProp}
          surfaceAttrs={surfaceAttrs}
          className={className}
          style={style}
          onClick={onClick}
          onKeyDown={onKeyDown}
          onRowClick={handleDrawerRowClick}
          onRowKeyDown={handleRowKeyDown}
          rowRestProps={props}
        >
          {children}
          <ChevronRightIcon
            aria-hidden="true"
            className="ms-auto rtl:rotate-180"
          />
        </ActionSheetDrawerSubTriggerRow>
      )}
    />
  )
}

function ActionSheetDrawerSubHeader({
  edge,
  title,
  titleId,
  backLabel,
}: {
  readonly edge: EdgeDirection
  readonly title: ReactNode | undefined
  readonly titleId: string
  readonly backLabel: string
}) {
  const hasVisibleTitle =
    title !== undefined &&
    title !== null &&
    (typeof title !== "string" || title.trim().length > 0)
  const titleContent = hasVisibleTitle ? (
    title
  ) : (
    <span className="sr-only">{DEFAULT_FALLBACK_SUBMENU_TITLE}</span>
  )

  return (
    <DrawerSurfaceHeader
      edge={edge}
      clearCloseButton={false}
      data-drilldown-part="sub-header"
      className="flex-row items-center gap-1 border-b px-2 py-1 text-start group-data-[swipe-axis=y]/drawer-popup:text-start md:gap-1 md:text-start"
    >
      <DrawerClose
        data-drilldown-part="sub-back"
        aria-label={backLabel}
        render={
          <Button
            type="button"
            variant="ghost"
            size="lg"
            className={SUB_BACK_BUTTON_CLASS}
          />
        }
      >
        <ChevronLeftIcon
          aria-hidden="true"
          data-icon="inline-start"
          className="rtl:rotate-180"
        />
        <span>{backLabel}</span>
      </DrawerClose>
      <DrawerTitle
        id={titleId}
        data-drilldown-part="sub-title"
        className="min-w-0 flex-1 truncate pe-2"
      >
        {titleContent}
      </DrawerTitle>
    </DrawerSurfaceHeader>
  )
}

export function ActionSheetDrawerSubContent({
  render,
  className,
  style,
  children,
  title: titleProp,
  backLabel = "Back",
  loopFocus: loopFocusProp,
  finalFocus: finalFocusProp,
  ...props
}: ActionSheetSubContentProps) {
  const subState = useDrawerSubState()
  const subActions = useDrawerSubActions()
  const subMeta = useDrawerSubMeta()
  const menuContext = useOptionalActionSheetMenu()
  const titleId = useId()

  const parentCloseAll = menuContext?.actions.closeAll
  const isOpenControlled = menuContext?.state.isOpenControlled ?? false
  const { closeSub, getTriggerElement, closingAllRef, markClosingAll } =
    subActions
  const { edge: subEdge, closeParentOnEsc: subCloseParentOnEsc } = subMeta

  const closeAllFromSub = useCallback((): boolean => {
    const parentResult = parentCloseAll?.()
    if (parentResult === false) {
      return false
    }
    if (isOpenControlled) {
      return true
    }
    markClosingAll()
    closeSub(createActionSheetChangeEventDetails({ reason: "item-press" }))
    return true
  }, [closeSub, isOpenControlled, markClosingAll, parentCloseAll])

  const resolvedFinalFocus = useNestedDrawerFinalFocus({
    parentOpen: menuContext?.state.open ?? true,
    getTriggerElement,
    closingAllRef,
    userFinalFocus: finalFocusProp,
  })

  const handleSubContainerKeyDown = useActionSheetSubContainerKeyDown(closeSub)

  let resolvedTitle: ReactNode | undefined = titleProp ?? subState.title
  if (resolvedTitle === undefined && subState.capturedTitle.length > 0) {
    resolvedTitle = subState.capturedTitle
  }

  const resolvedLoopFocus =
    loopFocusProp ?? subMeta.loopFocus ?? menuContext?.state.loopFocus

  const subContentState: ActionSheetSubContentState = {
    open: subState.open,
    nested: true,
  }

  return (
    <DrawerSurfaceContent
      edge={subEdge}
      open={subState.open}
      finalFocus={resolvedFinalFocus}
      componentName="ActionSheetSub"
    >
      <ActionSheetMenuProvider
        surface="drawer"
        edge={subEdge}
        isSubmenu
        open={subState.open}
        loopFocus={resolvedLoopFocus}
        closeParentOnEsc={subCloseParentOnEsc}
        closeCurrent={closeSub}
        closeAll={closeAllFromSub}
      >
        <div
          data-slot="action-sheet-sub-panel"
          className="flex min-h-0 flex-1 flex-col"
          onKeyDown={handleSubContainerKeyDown}
        >
          <ActionSheetDrawerSubHeader
            edge={subEdge}
            title={resolvedTitle}
            titleId={titleId}
            backLabel={backLabel}
          />
          <DrawerSurfaceBody dataSlot="action-sheet-sub-body" edge={subEdge}>
            <ActionSheetList<ActionSheetSubContentState>
              aria-labelledby={titleId}
              loopFocus={resolvedLoopFocus}
              render={render}
              renderState={subContentState}
              style={style}
              className={cn("p-2 pb-4", className)}
              {...props}
            >
              {children}
            </ActionSheetList>
          </DrawerSurfaceBody>
        </div>
      </ActionSheetMenuProvider>
    </DrawerSurfaceContent>
  )
}
