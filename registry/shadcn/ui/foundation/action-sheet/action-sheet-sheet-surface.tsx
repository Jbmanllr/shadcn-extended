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
  type KeyboardEvent,
  type ReactNode,
  type Ref,
} from "react"
import type { BaseUIEvent } from "@base-ui/react/types"
import { createPortal } from "react-dom"
import { cn } from "cn"
import { ChevronRightIcon } from "lucide-react"

import {
  ActionSheetInsideFooterContext,
  ActionSheetInsideHeaderContext,
  ActionSheetMenuProvider,
  ActionSheetSlotsProvider,
  createActionSheetChangeEventDetails,
  isEscapeDismissReason,
  isNodeInRealm,
  isVisuallyHiddenActionSheetChrome,
  syncActionSheetTitleAria,
  useActionSheetShowCloseButton,
  useActionSheetSlotActions,
  useActionSheetSlotElements,
  useActionSheetSubContainerKeyDown,
  useOptionalActionSheetMenu,
  useOptionalActionSheetMenuStable,
  useWarnStandaloneActionSheetChrome,
  type ActionSheetChromeCloseProps,
  type ActionSheetChromeDescriptionProps,
  type ActionSheetChromeFooterProps,
  type ActionSheetChromeHeaderProps,
  type ActionSheetChromeTitleProps,
  type ActionSheetSheetSurfaceAdapter,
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
  ActionSheetGroupContext,
  ActionSheetList,
  ActionSheetRow,
} from "@/components/ui/action-sheet-items"
import {
  createDrilldownStore,
  DrilldownControllerContext,
  DrilldownProvider,
  DrilldownStoreProvider,
  DrilldownSubHeader,
  useDrilldownController,
  useDrilldownSelector,
  useOptionalDrilldownStore,
  type DrilldownController,
  type DrilldownSnapshot,
  type DrilldownStore,
} from "@/components/ui/responsive-drilldown"
import { SheetTitle } from "@/components/ui/sheet"
import {
  SheetSurfaceBody,
  SheetSurfaceClose,
  SheetSurfaceContent,
  SheetSurfaceDescription,
  SheetSurfaceFooter,
  SheetSurfaceHeader,
  SheetSurfaceRoot,
  SheetSurfaceTrigger,
} from "@/components/ui/sheet-surface"
import { isEditableEventTarget, isRtlElement } from "@/lib/dom-utils"
import {
  resolveEmptyStateClassName,
  resolveOverlayShowCloseButton,
  type OverlaySheetSurfaceCloseProps,
  type OverlaySheetSurfaceContentProps,
  type OverlaySheetSurfaceDescriptionProps,
  type OverlaySheetSurfaceTriggerProps,
  type OverlaySurfaceChangeEventDetails,
  type OverlaySurfacePrimitiveActions,
} from "@/lib/overlay-surface-contract"
import {
  renderInOptionalSlot,
  scheduleDoubleAnimationFrame,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useRequiredContext,
  useSyncedFallbackRender,
  useSyncedRenderElementId,
  useTitleRegistryStore,
} from "@/lib/react-utils"
import { useResponsiveDefaultEdge } from "@/lib/responsive-config-context"
import { resolveSurfaceEdge, type EdgeDirection } from "@/lib/responsive-engine"
import { NOOP } from "@/lib/runtime-primitives"

const SHEET_ACTION_SHEET_LEADING_CLOSE_CLEARANCE_CLASS =
  "[:where(&>[data-slot=drilldown-root]:not(:has(>[data-slot=action-sheet-leading-slot]_[data-action-sheet-leading]))>[data-responsive-overlay-body]>[data-slot=action-sheet-list])]:[--action-sheet-list-pt:3rem]"

const ActionSheetSheetControllerContext =
  /*#__PURE__*/ createContext<DrilldownController | null>(null)
const ActionSheetSheetStoreContext =
  /*#__PURE__*/ createContext<DrilldownStore | null>(null)

function useResolvedSheetEdge(
  edgeProp: EdgeDirection | undefined,
): EdgeDirection {
  const defaultEdge = useResponsiveDefaultEdge()
  const menuContext = useOptionalActionSheetMenuStable()
  return resolveSurfaceEdge(
    "sheet",
    edgeProp ?? menuContext?.state.edge,
    defaultEdge,
  )
}

export function ActionSheetSheetRoot<Payload = unknown>({
  open,
  defaultOpen,
  modal,
  disabled = false,
  isOpenControlled,
  sheetProps,
  onOpenChange,
  onOpenChangeComplete,
  actionsRef,
  handle,
  triggerId,
  defaultTriggerId,
  children,
}: ActionSheetSurfaceRootProps<Payload>) {
  const drilldownController = useDrilldownController()
  const [drilldownStore] = useState<DrilldownStore>(() =>
    createDrilldownStore(),
  )
  const prevControlledOpenRef = useRef<boolean | undefined>(open)
  const prevDisabledRef = useRef<boolean>(disabled)

  useIsomorphicLayoutEffect(() => {
    const wasOpen = prevControlledOpenRef.current
    const wasDisabled = prevDisabledRef.current
    prevControlledOpenRef.current = open
    prevDisabledRef.current = disabled
    if (
      (isOpenControlled === true && wasOpen === true && open === false) ||
      (!wasDisabled && disabled)
    ) {
      drilldownController.reset(undefined, { notify: false })
    }
  }, [disabled, drilldownController, isOpenControlled, open])

  const handleOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: OverlaySurfaceChangeEventDetails) => {
      if (disabled && nextOpen) {
        eventDetails.cancel()
        return
      }
      // Delegate through drilldownController so active Sheet submenus enforce
      // Escape level-pop interception, closeParentOnEsc, and atomic vetoes.
      drilldownController.handleSheetOpenChange(
        nextOpen,
        eventDetails,
        onOpenChange,
        { isOpenControlled: isOpenControlled === true },
      )
    },
    [disabled, drilldownController, isOpenControlled, onOpenChange],
  )

  return (
    <ActionSheetSheetControllerContext value={drilldownController}>
      <ActionSheetSheetStoreContext value={drilldownStore}>
        <DrilldownControllerContext value={drilldownController}>
          <DrilldownStoreProvider store={drilldownStore}>
            <SheetSurfaceRoot<Payload>
              open={open}
              defaultOpen={defaultOpen}
              modal={modal}
              disablePointerDismissal={sheetProps?.disablePointerDismissal}
              onOpenChange={handleOpenChange}
              onOpenChangeComplete={onOpenChangeComplete}
              actionsRef={actionsRef}
              handle={handle}
              triggerId={triggerId}
              defaultTriggerId={defaultTriggerId}
            >
              {children}
            </SheetSurfaceRoot>
          </DrilldownStoreProvider>
        </DrilldownControllerContext>
      </ActionSheetSheetStoreContext>
    </ActionSheetSheetControllerContext>
  )
}

export function ActionSheetSheetTrigger<Payload = unknown>({
  edge,
  handle,
  ...props
}: ActionSheetSurfaceTriggerProps<Payload>) {
  const resolvedEdge = useResolvedSheetEdge(edge)
  return (
    <SheetSurfaceTrigger<Payload>
      edge={resolvedEdge}
      handle={handle}
      {...(props as Omit<
        OverlaySheetSurfaceTriggerProps<Payload>,
        "edge" | "handle"
      >)}
    />
  )
}

export function ActionSheetSheetContent({
  edge: edgeProp,
  open: openProp,
  modal: modalProp,
  showCloseButton,
  closeIcon,
  defaultAriaLabel = "Menu",
  loopFocus: loopFocusProp,
  componentName = "ActionSheet",
  innerDataSlot = "action-sheet-inner",
  bodyDataSlot = "action-sheet-body",
  initialFocus,
  finalFocus,
  disablePointerDismissal,
  onOutsideDismissOpenChange,
  outsideDismissHandle,
  getDismissTriggerElement,
  leadingSlotRef,
  trailingSlotRef,
  titleStore: titleStoreProp,
  rovingStore,
  listRuntimeRef,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  style,
  render,
  ref,
  children,
  ...props
}: ActionSheetSurfaceContentProps) {
  const menuContext = useOptionalActionSheetMenu()
  const sheetController = use(ActionSheetSheetControllerContext)
  const sheetStore = use(ActionSheetSheetStoreContext)
  const resolvedEdge = useResolvedSheetEdge(edgeProp)
  const resolvedOpen = openProp ?? menuContext?.state.open ?? true
  const resolvedModal = modalProp ?? menuContext?.state.modal ?? true
  const resolvedLoopFocus =
    loopFocusProp ?? menuContext?.state.loopFocus ?? true
  const resolvedShowCloseButton = resolveOverlayShowCloseButton(
    showCloseButton,
    "sheet",
  )

  const ownTitleStore = useTitleRegistryStore()
  const titleStore = titleStoreProp ?? ownTitleStore
  const popupRef = useRef<HTMLDivElement | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)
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

  const syncTitleAria = useCallback(() => {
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
  }, [ariaLabel, ariaLabelledBy, fallbackAriaLabel, titleStore])

  const syncTitleAriaRef = useRef(syncTitleAria)
  useIsomorphicLayoutEffect(() => {
    syncTitleAriaRef.current = syncTitleAria
  }, [syncTitleAria])

  const attachPopupRef = useCallback((node: HTMLDivElement | null) => {
    popupRef.current = node
    if (node !== null) {
      syncTitleAriaRef.current()
    }
  }, [])

  const attachListRef = useCallback((node: HTMLDivElement | null) => {
    listRef.current = node
    if (node !== null) {
      syncTitleAriaRef.current()
    }
  }, [])

  const mergedPopupRef = useMergedRefs<HTMLDivElement>(attachPopupRef, ref)

  useIsomorphicLayoutEffect(() => {
    syncTitleAria()
    return titleStore.subscribe(syncTitleAria)
  }, [resolvedOpen, syncTitleAria, titleStore])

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

  const surfaceContent = (
    <ActionSheetSlotsProvider
      leadingSlot={leadingSlot}
      trailingSlot={trailingSlot}
      showCloseButton={resolvedShowCloseButton}
      registerTitle={titleStore.registerTitle}
    >
      <SheetSurfaceContent
        ref={mergedPopupRef}
        edge={resolvedEdge}
        modal={resolvedModal}
        showCloseButton={resolvedShowCloseButton}
        closeIcon={closeIcon}
        open={resolvedOpen}
        disablePointerDismissal={disablePointerDismissal}
        onOutsideDismissOpenChange={onOutsideDismissOpenChange}
        outsideDismissHandle={outsideDismissHandle}
        getDismissTriggerElement={
          getDismissTriggerElement ?? menuContext?.meta.getTriggerElement
        }
        componentName={componentName}
        warnMissingAccessibleName={false}
        innerDataSlot={innerDataSlot}
        initialFocus={
          initialFocus as OverlaySheetSurfaceContentProps["initialFocus"]
        }
        finalFocus={
          finalFocus ?? menuContext?.meta.resolveFinalFocus(undefined)
        }
        className={className}
        style={style as OverlaySheetSurfaceContentProps["style"]}
        render={render as OverlaySheetSurfaceContentProps["render"]}
        {...popupAriaProps}
        {...props}
      >
        <DrilldownProvider
          store={sheetStore ?? undefined}
          controller={sheetController ?? undefined}
          className={
            resolvedShowCloseButton
              ? SHEET_ACTION_SHEET_LEADING_CLOSE_CLEARANCE_CLASS
              : undefined
          }
        >
          <div
            ref={mergedLeadingSlotRef}
            data-slot="action-sheet-leading-slot"
            className="contents"
          />
          <SheetSurfaceBody dataSlot={bodyDataSlot} edge={resolvedEdge}>
            <ActionSheetList
              ref={attachListRef}
              loopFocus={resolvedLoopFocus}
              rovingStore={rovingStore}
              listRuntimeRef={listRuntimeRef}
              {...listAriaProps}
              className="p-2 pt-(--action-sheet-list-pt,0.5rem) pb-(--action-sheet-list-pb,0.5rem)"
            >
              {children}
            </ActionSheetList>
          </SheetSurfaceBody>
          <div
            ref={mergedTrailingSlotRef}
            data-slot="action-sheet-trailing-slot"
            className="contents"
          />
        </DrilldownProvider>
      </SheetSurfaceContent>
    </ActionSheetSlotsProvider>
  )

  return menuContext === null ? (
    <ActionSheetMenuProvider
      surface="sheet"
      edge={resolvedEdge}
      open={resolvedOpen}
      modal={resolvedModal}
      loopFocus={resolvedLoopFocus}
    >
      {surfaceContent}
    </ActionSheetMenuProvider>
  ) : (
    surfaceContent
  )
}

export function ActionSheetSheetHeader({
  edge: edgeProp,
  clearSheetCloseButton: clearCloseButtonProp,
  className,
  children,
  ...props
}: ActionSheetChromeHeaderProps) {
  const edge = useResolvedSheetEdge(edgeProp)
  const slotElements = useActionSheetSlotElements()
  const slotShowClose = useActionSheetShowCloseButton()

  const content = (
    <ActionSheetInsideHeaderContext value={true}>
      <SheetSurfaceHeader
        edge={edge}
        clearCloseButton={clearCloseButtonProp ?? slotShowClose ?? true}
        data-action-sheet-leading=""
        className={className}
        {...props}
      >
        {children}
      </SheetSurfaceHeader>
    </ActionSheetInsideHeaderContext>
  )

  return renderInOptionalSlot(
    content,
    slotElements !== null,
    slotElements?.leadingSlot,
  )
}

export function ActionSheetSheetTitle({
  edge: edgeProp,
  id: idProp,
  className,
  render,
  ref,
  ...props
}: ActionSheetChromeTitleProps) {
  const edge = useResolvedSheetEdge(edgeProp)
  const insideHeader = use(ActionSheetInsideHeaderContext)
  const slotActions = useActionSheetSlotActions()
  const slotElements = useActionSheetSlotElements(!insideHeader)
  const localRef = useRef<HTMLHeadingElement | null>(null)

  const registerTitle = slotActions?.registerTitle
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
  }, [canRender, insideHeader, props.hidden, render, resolvedClassName])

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
    <SheetTitle
      ref={mergedRef}
      id={render === undefined ? fallbackId : syncedId}
      render={effectiveRender}
      {...(resolvedClassName !== undefined
        ? { className: resolvedClassName }
        : {})}
      data-surface="sheet"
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

export function ActionSheetSheetDescription({
  edge: edgeProp,
  className,
  render,
  ref,
  ...props
}: ActionSheetChromeDescriptionProps) {
  const edge = useResolvedSheetEdge(edgeProp)
  const insideHeader = use(ActionSheetInsideHeaderContext)
  const slotElements = useActionSheetSlotElements(!insideHeader)
  const localRef = useRef<HTMLParagraphElement | null>(null)
  const mergedRef = useMergedRefs<HTMLParagraphElement>(localRef, ref)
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
  }, [canRender, insideHeader, props.hidden, render, resolvedClassName])

  useWarnStandaloneActionSheetChrome(
    "ActionSheetDescription",
    insideHeader,
    canRender,
    localRef,
    resolvedClassName,
  )

  const content = (
    <SheetSurfaceDescription
      ref={mergedRef}
      edge={edge}
      render={render as OverlaySheetSurfaceDescriptionProps["render"]}
      {...(resolvedClassName !== undefined
        ? { className: resolvedClassName }
        : {})}
      data-action-sheet-leading={
        !insideHeader && !isStandaloneVisuallyHidden ? "" : undefined
      }
      {...(props as Omit<
        OverlaySheetSurfaceDescriptionProps,
        "edge" | "render" | "className" | "ref"
      >)}
    />
  )

  return renderInOptionalSlot(
    content,
    needsSlotPortal,
    slotElements?.leadingSlot,
  )
}

export function ActionSheetSheetFooter({
  edge: edgeProp,
  className,
  children,
  ...props
}: ActionSheetChromeFooterProps) {
  const edge = useResolvedSheetEdge(edgeProp)
  const slotElements = useActionSheetSlotElements()

  const content = (
    <ActionSheetInsideFooterContext value={true}>
      <SheetSurfaceFooter
        edge={edge}
        data-action-sheet-trailing=""
        className={className}
        {...props}
      >
        {children}
      </SheetSurfaceFooter>
    </ActionSheetInsideFooterContext>
  )

  return renderInOptionalSlot(
    content,
    slotElements !== null,
    slotElements?.trailingSlot,
  )
}

export function ActionSheetSheetClose({
  edge: edgeProp,
  disabled,
  onClick,
  render,
  nativeButton,
  type,
  ref,
  className,
  ...props
}: ActionSheetChromeCloseProps) {
  const edge = useResolvedSheetEdge(edgeProp)
  const insideHeader = use(ActionSheetInsideHeaderContext)
  const insideFooter = use(ActionSheetInsideFooterContext)
  const insideGroup = use(ActionSheetGroupContext) !== null
  const slotElements = useActionSheetSlotElements(
    !insideHeader && !insideFooter && !insideGroup,
  )
  const resolvedClassName = resolveEmptyStateClassName(className)

  const content = (
    <SheetSurfaceClose
      edge={edge}
      ref={ref}
      disabled={disabled}
      onClick={onClick}
      render={render as OverlaySheetSurfaceCloseProps["render"]}
      nativeButton={nativeButton}
      type={type}
      {...(resolvedClassName !== undefined
        ? { className: resolvedClassName }
        : {})}
      {...(props as Omit<
        OverlaySheetSurfaceCloseProps,
        | "edge"
        | "disabled"
        | "onClick"
        | "render"
        | "nativeButton"
        | "type"
        | "ref"
        | "className"
      >)}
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
// Single-portal Sheet Drill-Down Submenu (owns responsive-drilldown.tsx)
// ---------------------------------------------------------------------------

interface SheetSubDrilldownSlice {
  readonly inPath: boolean
  readonly isActive: boolean
}

const EMPTY_SUB_DRILLDOWN_SLICE: SheetSubDrilldownSlice =
  /*#__PURE__*/ Object.freeze({
    inPath: false,
    isActive: false,
  })

function areSubDrilldownSlicesEqual(
  a: SheetSubDrilldownSlice,
  b: SheetSubDrilldownSlice,
): boolean {
  return a.inPath === b.inPath && a.isActive === b.isActive
}

interface SheetSubContentDrilldownSlice {
  readonly slotElement: HTMLDivElement | null
  readonly entryTitle: string
}

const EMPTY_SUB_CONTENT_DRILLDOWN_SLICE: SheetSubContentDrilldownSlice =
  /*#__PURE__*/ Object.freeze({
    slotElement: null,
    entryTitle: "",
  })

function areSubContentDrilldownSlicesEqual(
  a: SheetSubContentDrilldownSlice,
  b: SheetSubContentDrilldownSlice,
): boolean {
  return a.slotElement === b.slotElement && a.entryTitle === b.entryTitle
}

interface SheetSubStateValue {
  readonly open: boolean
  readonly isActive: boolean
  readonly disabled: boolean
  readonly title: ReactNode | undefined
  readonly capturedTitle: string
}

interface SheetSubActionsValue {
  readonly setCapturedTitle: (title: string) => void
  readonly setTriggerElement: (element: HTMLElement | null) => void
  readonly openSub: (
    capturedLabel: string,
    triggerElement: HTMLElement | null,
    nativeEvent?: Event,
  ) => void
  readonly closeSub: (eventDetails?: ActionSheetSubChangeEventDetails) => void
}

interface SheetSubMetaValue {
  readonly id: string
  readonly edge: EdgeDirection
  readonly loopFocus: boolean | undefined
  readonly closeParentOnEsc: boolean
}

const SheetSubStateContext =
  /*#__PURE__*/ createContext<SheetSubStateValue | null>(null)
const SheetSubActionsContext =
  /*#__PURE__*/ createContext<SheetSubActionsValue | null>(null)
const SheetSubMetaContext =
  /*#__PURE__*/ createContext<SheetSubMetaValue | null>(null)

function useSheetSubState(): SheetSubStateValue {
  return useRequiredContext(
    SheetSubStateContext,
    "ActionSheetSheetSubTrigger and ActionSheetSheetSubContent",
    "an ActionSheetSheetSub",
  )
}

function useSheetSubActions(): SheetSubActionsValue {
  return useRequiredContext(
    SheetSubActionsContext,
    "ActionSheetSheetSubTrigger and ActionSheetSheetSubContent",
    "an ActionSheetSheetSub",
  )
}

function useSheetSubMeta(): SheetSubMetaValue {
  return useRequiredContext(
    SheetSubMetaContext,
    "ActionSheetSheetSubTrigger and ActionSheetSheetSubContent",
    "an ActionSheetSheetSub",
  )
}

export function ActionSheetSheetSub({
  id: idProp,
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
  const drilldownStore = useOptionalDrilldownStore()
  const generatedId = useId()
  const subId = idProp ?? generatedId
  const resolvedEdge = useResolvedSheetEdge(undefined)
  const resolvedCloseParentOnEsc =
    closeParentOnEscProp ?? menuContext?.state.closeParentOnEsc ?? false

  const selectSubSlice = useCallback(
    (snapshot: DrilldownSnapshot): SheetSubDrilldownSlice => {
      const index = snapshot.path.findIndex((entry) => entry.id === subId)
      if (index === -1) {
        return EMPTY_SUB_DRILLDOWN_SLICE
      }
      return {
        inPath: true,
        isActive: index === snapshot.path.length - 1,
      }
    },
    [subId],
  )
  const { inPath: sheetInPath, isActive: sheetIsActive } = useDrilldownSelector(
    selectSubSlice,
    areSubDrilldownSlicesEqual,
  )

  const isControlled = openProp !== undefined
  const [sheetDefaultDismissed, setSheetDefaultDismissed] = useState<boolean>(
    () => disabled,
  )
  const [prevDisabled, setPrevDisabled] = useState<boolean>(disabled)
  if (prevDisabled !== disabled) {
    setPrevDisabled(disabled)
    if (disabled && !isControlled && !sheetDefaultDismissed) {
      setSheetDefaultDismissed(true)
    }
  }

  const [capturedTitle, setCapturedTitle] = useState<string>("")
  const triggerElementRef = useRef<HTMLElement | null>(null)
  const onOpenChangeRef = useRef(onOpenChange)
  const onOpenChangeCompleteRef = useRef(onOpenChangeComplete)
  const titleRef = useRef(title)
  const capturedTitleRef = useRef(capturedTitle)
  const closeAllRef = useRef(menuContext?.actions.closeAll)
  const closeParentOnEscRef = useRef(resolvedCloseParentOnEsc)

  useIsomorphicLayoutEffect(() => {
    onOpenChangeRef.current = onOpenChange
    onOpenChangeCompleteRef.current = onOpenChangeComplete
    titleRef.current = title
    capturedTitleRef.current = capturedTitle
    closeAllRef.current = menuContext?.actions.closeAll
    closeParentOnEscRef.current = resolvedCloseParentOnEsc
  }, [
    capturedTitle,
    menuContext?.actions.closeAll,
    onOpenChange,
    onOpenChangeComplete,
    resolvedCloseParentOnEsc,
    title,
  ])

  const drilldownSetTrigger = drilldownStore?.meta.setTriggerElement
  const drilldownPush = drilldownStore?.actions.push
  const drilldownPop = drilldownStore?.actions.pop
  const drilldownRemove = drilldownStore?.actions.remove

  const setTriggerElement = useCallback(
    (element: HTMLElement | null) => {
      triggerElementRef.current = element
      drilldownSetTrigger?.(subId, element)
    },
    [drilldownSetTrigger, subId],
  )

  const closingFromEscapeRef = useRef(false)
  const commitGenRef = useRef(0)
  const pendingControlledEscapeCloseParentRef = useRef<{
    cancel: () => void
  } | null>(null)

  const clearPendingControlledEscapeCloseParent = useCallback(() => {
    const pending = pendingControlledEscapeCloseParentRef.current
    if (pending !== null) {
      pending.cancel()
      pendingControlledEscapeCloseParentRef.current = null
    }
  }, [])

  const armPendingControlledEscapeCloseParent = useCallback(() => {
    clearPendingControlledEscapeCloseParent()
    const scheduledAtCommitGen = commitGenRef.current
    const record = { cancel: NOOP }
    pendingControlledEscapeCloseParentRef.current = record
    record.cancel = scheduleDoubleAnimationFrame(
      () => {
        if (pendingControlledEscapeCloseParentRef.current === record) {
          pendingControlledEscapeCloseParentRef.current = null
        }
      },
      () => commitGenRef.current > scheduledAtCommitGen,
    )
    return record
  }, [clearPendingControlledEscapeCloseParent])

  useIsomorphicLayoutEffect(
    () => () => {
      clearPendingControlledEscapeCloseParent()
    },
    [clearPendingControlledEscapeCloseParent],
  )

  const handleUncontrolledSheetBeforeClose = useCallback(
    (closeDetails: OverlaySurfaceChangeEventDetails) => {
      if (closingFromEscapeRef.current) {
        return
      }
      onOpenChangeRef.current?.(
        false,
        closeDetails as ActionSheetSubChangeEventDetails,
      )
      if (closeDetails.isCanceled) {
        return
      }
      if (
        closeParentOnEscRef.current &&
        isEscapeDismissReason(closeDetails.reason)
      ) {
        closingFromEscapeRef.current = true
        try {
          const closedRoot = closeAllRef.current?.()
          if (closedRoot === false) {
            closeDetails.cancel()
          }
        } finally {
          closingFromEscapeRef.current = false
        }
      }
    },
    [],
  )

  const handleUncontrolledSheetAfterClose = useCallback(() => {
    setSheetDefaultDismissed(true)
  }, [])

  const handleControlledSheetRequestClose = useCallback(
    (
      closeDetails: OverlaySurfaceChangeEventDetails,
      context?: { readonly isReset?: boolean },
    ) => {
      if (closingFromEscapeRef.current) {
        return
      }
      const shouldCloseParent =
        !context?.isReset &&
        closeParentOnEscRef.current &&
        isEscapeDismissReason(closeDetails.reason)
      const armed = shouldCloseParent
        ? armPendingControlledEscapeCloseParent()
        : null
      try {
        onOpenChangeRef.current?.(
          false,
          closeDetails as ActionSheetSubChangeEventDetails,
        )
      } catch (error) {
        if (
          armed !== null &&
          pendingControlledEscapeCloseParentRef.current === armed
        ) {
          clearPendingControlledEscapeCloseParent()
        }
        throw error
      }
      if (
        closeDetails.isCanceled &&
        armed !== null &&
        pendingControlledEscapeCloseParentRef.current === armed
      ) {
        clearPendingControlledEscapeCloseParent()
      }
    },
    [
      armPendingControlledEscapeCloseParent,
      clearPendingControlledEscapeCloseParent,
    ],
  )

  const resolveSheetEntryTitle = useCallback((fallbackLabel?: string) => {
    const currentTitle = titleRef.current
    if (typeof currentTitle === "string" && currentTitle.length > 0) {
      return currentTitle
    }
    if (fallbackLabel !== undefined && fallbackLabel.length > 0) {
      return fallbackLabel
    }
    if (capturedTitleRef.current.length > 0) {
      return capturedTitleRef.current
    }
    return triggerElementRef.current?.textContent?.trim() ?? ""
  }, [])

  // Unmount cleanup: remove subId so unmounting an open submenu never strands
  // the Sheet on a blank hidden root panel.
  useIsomorphicLayoutEffect(() => {
    if (drilldownRemove === undefined) {
      return
    }
    return () => {
      drilldownRemove(subId, { notify: false })
      drilldownSetTrigger?.(subId, null)
    }
  }, [drilldownRemove, drilldownSetTrigger, subId])

  useIsomorphicLayoutEffect(() => {
    if (
      drilldownPush === undefined ||
      isControlled ||
      !defaultOpen ||
      disabled ||
      sheetDefaultDismissed ||
      sheetInPath
    ) {
      return
    }
    drilldownPush({
      id: subId,
      title: resolveSheetEntryTitle(),
      triggerElement: triggerElementRef.current,
      onBeforeClose: handleUncontrolledSheetBeforeClose,
      onAfterClose: handleUncontrolledSheetAfterClose,
    })
  }, [
    defaultOpen,
    disabled,
    drilldownPush,
    handleUncontrolledSheetAfterClose,
    handleUncontrolledSheetBeforeClose,
    isControlled,
    resolveSheetEntryTitle,
    sheetDefaultDismissed,
    sheetInPath,
    subId,
  ])

  useIsomorphicLayoutEffect(() => {
    if (drilldownRemove === undefined || !disabled || !sheetInPath) {
      return
    }
    drilldownRemove(subId, { notify: false })
  }, [disabled, drilldownRemove, sheetInPath, subId])

  useIsomorphicLayoutEffect(() => {
    commitGenRef.current += 1
    if (
      drilldownPush === undefined ||
      drilldownRemove === undefined ||
      !isControlled
    ) {
      return
    }
    if (openProp && !disabled && !sheetInPath) {
      clearPendingControlledEscapeCloseParent()
      drilldownPush({
        id: subId,
        title: resolveSheetEntryTitle(),
        triggerElement: triggerElementRef.current,
        onRequestClose: handleControlledSheetRequestClose,
      })
    } else if (!openProp && sheetInPath) {
      const shouldCloseParent =
        pendingControlledEscapeCloseParentRef.current !== null
      clearPendingControlledEscapeCloseParent()
      drilldownRemove(subId, { notify: false })
      if (shouldCloseParent) {
        closingFromEscapeRef.current = true
        try {
          closeAllRef.current?.()
        } finally {
          closingFromEscapeRef.current = false
        }
      }
    }
  }, [
    clearPendingControlledEscapeCloseParent,
    disabled,
    drilldownPush,
    drilldownRemove,
    handleControlledSheetRequestClose,
    isControlled,
    openProp,
    resolveSheetEntryTitle,
    sheetInPath,
    subId,
  ])

  const openSub = useCallback(
    (
      capturedLabel: string,
      triggerElement: HTMLElement | null,
      nativeEvent?: Event,
    ) => {
      if (disabled) {
        return
      }
      const eventDetails = createActionSheetChangeEventDetails({
        reason: "trigger-press",
        event: nativeEvent,
        trigger: triggerElement ?? undefined,
      })
      onOpenChangeRef.current?.(true, eventDetails)
      if (isControlled || eventDetails.isCanceled) {
        return
      }
      const entryTitle =
        typeof titleRef.current === "string" && titleRef.current.length > 0
          ? titleRef.current
          : capturedLabel
      drilldownPush?.({
        id: subId,
        title: entryTitle,
        triggerElement,
        onBeforeClose: handleUncontrolledSheetBeforeClose,
        onAfterClose: handleUncontrolledSheetAfterClose,
      })
    },
    [
      disabled,
      drilldownPush,
      handleUncontrolledSheetAfterClose,
      handleUncontrolledSheetBeforeClose,
      isControlled,
      subId,
    ],
  )

  const closeSub = useCallback(
    (eventDetails?: ActionSheetSubChangeEventDetails) => {
      const closeDetails =
        eventDetails ??
        createActionSheetChangeEventDetails({ reason: "close-press" })
      if (isControlled) {
        handleControlledSheetRequestClose(closeDetails)
        return
      }
      if (sheetIsActive) {
        drilldownPop?.(closeDetails)
      } else if (sheetInPath) {
        drilldownRemove?.(subId)
      }
    },
    [
      drilldownPop,
      drilldownRemove,
      handleControlledSheetRequestClose,
      isControlled,
      sheetInPath,
      sheetIsActive,
      subId,
    ],
  )

  const allowed = !disabled && (!isControlled || Boolean(openProp))
  const subOpen = allowed && sheetInPath
  const subIsActive = allowed && sheetIsActive

  useIsomorphicLayoutEffect(() => {
    if (actionsRef === undefined) {
      return
    }
    const actions: OverlaySurfacePrimitiveActions = {
      unmount: NOOP,
      close() {
        closeSub(
          createActionSheetChangeEventDetails({ reason: "imperative-action" }),
        )
      },
    }
    actionsRef.current = actions
    return () => {
      if (actionsRef.current === actions) {
        actionsRef.current = null
      }
    }
  }, [actionsRef, closeSub])

  const prevSheetSubOpenRef = useRef<boolean>(subOpen)
  useEffect(() => {
    if (prevSheetSubOpenRef.current === subOpen) {
      return
    }
    prevSheetSubOpenRef.current = subOpen
    onOpenChangeCompleteRef.current?.(subOpen)
  }, [subOpen])

  const stateValue = useMemo<SheetSubStateValue>(
    () => ({
      open: subOpen,
      isActive: subIsActive,
      disabled,
      title,
      capturedTitle,
    }),
    [capturedTitle, disabled, subIsActive, subOpen, title],
  )

  const actionsValue = useMemo<SheetSubActionsValue>(
    () => ({
      setCapturedTitle,
      setTriggerElement,
      openSub,
      closeSub,
    }),
    [closeSub, openSub, setTriggerElement],
  )

  const metaValue = useMemo<SheetSubMetaValue>(
    () => ({
      id: subId,
      edge: resolvedEdge,
      loopFocus,
      closeParentOnEsc: resolvedCloseParentOnEsc,
    }),
    [loopFocus, resolvedCloseParentOnEsc, resolvedEdge, subId],
  )

  return (
    <SheetSubMetaContext value={metaValue}>
      <SheetSubActionsContext value={actionsValue}>
        <SheetSubStateContext value={stateValue}>
          {children}
        </SheetSubStateContext>
      </SheetSubActionsContext>
    </SheetSubMetaContext>
  )
}

export function ActionSheetSheetSubTrigger({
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
  const subState = useSheetSubState()
  const subActions = useSheetSubActions()
  const isDisabled = disabled || subState.disabled

  const { setTriggerElement, setCapturedTitle, openSub } = subActions
  const mergedRef = useMergedRefs<HTMLButtonElement>(ref, setTriggerElement)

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

  const triggerState: ActionSheetSubTriggerState = {
    open: subState.open,
    disabled: isDisabled,
  }

  return (
    <ActionSheetRow
      render={render}
      state={triggerState}
      ref={mergedRef as Ref<HTMLElement>}
      role={roleProp ?? "menuitem"}
      dataSlot="action-sheet-sub-trigger"
      disabled={isDisabled}
      inset={inset}
      nativeButton={nativeButton}
      type={type}
      tabIndex={tabIndexProp}
      className={className}
      style={style}
      rowAttrs={{
        "aria-haspopup": "menu",
        "aria-expanded": subState.open,
        ...(subState.open ? { "data-popup-open": "" } : {}),
      }}
      onActivate={(event) => {
        const label = event.currentTarget.textContent?.trim() ?? ""
        setCapturedTitle(label)
        openSub(label, event.currentTarget, event.nativeEvent)
      }}
      onRowKeyDown={handleRowKeyDown}
      onClick={onClick}
      onKeyDown={onKeyDown}
      restProps={props}
    >
      {children}
      <ChevronRightIcon aria-hidden="true" className="ms-auto rtl:rotate-180" />
    </ActionSheetRow>
  )
}

export function ActionSheetSheetSubContent({
  render,
  className,
  style,
  children,
  title: titleProp,
  backLabel = "Back",
  loopFocus: loopFocusProp,
  ...props
}: ActionSheetSubContentProps) {
  const subState = useSheetSubState()
  const subActions = useSheetSubActions()
  const subMeta = useSheetSubMeta()
  const menuContext = useOptionalActionSheetMenu()
  const drilldownStore = useOptionalDrilldownStore()
  const titleId = useId()

  const flushPendingPopFocus = drilldownStore?.meta.flushPendingPopFocus
  useIsomorphicLayoutEffect(() => {
    if (subState.isActive) {
      flushPendingPopFocus?.()
    }
  }, [flushPendingPopFocus, subState.isActive])

  const parentCloseAll = menuContext?.actions.closeAll
  const isOpenControlled = menuContext?.state.isOpenControlled ?? false
  const drilldownReset = drilldownStore?.actions.reset
  const { closeSub } = subActions
  const {
    id: subId,
    edge: subEdge,
    closeParentOnEsc: subCloseParentOnEsc,
  } = subMeta

  const selectSubContentSlice = useCallback(
    (snapshot: DrilldownSnapshot): SheetSubContentDrilldownSlice => {
      if (!subState.open) {
        return EMPTY_SUB_CONTENT_DRILLDOWN_SLICE
      }
      const entry = snapshot.path.find((item) => item.id === subId)
      return {
        slotElement: snapshot.slotElement,
        entryTitle: entry?.title ?? "",
      }
    },
    [subId, subState.open],
  )
  const { slotElement, entryTitle } = useDrilldownSelector(
    selectSubContentSlice,
    areSubContentDrilldownSlicesEqual,
  )

  const closeAllFromSub = useCallback((): boolean => {
    const parentResult = parentCloseAll?.()
    if (parentResult === false) {
      return false
    }
    if (isOpenControlled) {
      return true
    }
    drilldownReset?.(
      createActionSheetChangeEventDetails({ reason: "item-press" }),
    )
    return true
  }, [drilldownReset, isOpenControlled, parentCloseAll])

  const setBackButtonElement = drilldownStore?.meta.setBackButtonElement
  const attachSheetBackButtonRef = useCallback(
    (node: HTMLButtonElement | null) => {
      setBackButtonElement?.(subId, node)
    },
    [setBackButtonElement, subId],
  )

  const handleSheetBackClick = (event: MouseEvent<HTMLButtonElement>) => {
    closeSub(
      createActionSheetChangeEventDetails({
        reason: "close-press",
        event: event.nativeEvent,
        trigger: event.currentTarget,
      }),
    )
  }

  const handleSubContainerKeyDown = useActionSheetSubContainerKeyDown(closeSub)

  let resolvedTitle: ReactNode | undefined = titleProp ?? subState.title
  if (resolvedTitle === undefined) {
    if (subState.capturedTitle.length > 0) {
      resolvedTitle = subState.capturedTitle
    } else if (entryTitle.length > 0) {
      resolvedTitle = entryTitle
    }
  }

  const resolvedLoopFocus =
    loopFocusProp ?? subMeta.loopFocus ?? menuContext?.state.loopFocus

  const subContentState: ActionSheetSubContentState = {
    open: subState.open,
    nested: true,
  }
  const showCloseButton = useActionSheetShowCloseButton() ?? true

  if (drilldownStore === null || !subState.open || slotElement === null) {
    return null
  }

  return createPortal(
    <ActionSheetMenuProvider
      surface="sheet"
      edge={subEdge}
      isSubmenu
      open={subState.open}
      loopFocus={resolvedLoopFocus}
      closeParentOnEsc={subCloseParentOnEsc}
      closeCurrent={closeSub}
      closeAll={closeAllFromSub}
    >
      <div
        role="region"
        aria-labelledby={titleId}
        data-slot="action-sheet-sub-content"
        data-active={subState.isActive ? "" : undefined}
        hidden={!subState.isActive}
        // eslint-disable-next-line shadcn/no-arbitrary-values -- ActionSheetSheetSubContent narrows Sheet drill-down transitions explicitly to translate,opacity
        className="flex min-h-0 flex-1 flex-col transition-[translate,opacity] duration-150 ease-out starting:translate-x-2 rtl:starting:-translate-x-2 starting:opacity-0 motion-reduce:transition-none motion-reduce:starting:translate-x-0"
        onKeyDown={handleSubContainerKeyDown}
      >
        <DrilldownSubHeader
          surface="sheet"
          title={resolvedTitle}
          titleId={titleId}
          backLabel={backLabel}
          clearSheetCloseButton={showCloseButton}
          onBack={handleSheetBackClick}
          backButtonRef={attachSheetBackButtonRef}
        />
        <SheetSurfaceBody dataSlot="action-sheet-sub-body" edge={subEdge}>
          <ActionSheetList<ActionSheetSubContentState>
            aria-labelledby={titleId}
            loopFocus={resolvedLoopFocus}
            render={render}
            renderState={subContentState}
            style={style}
            className={cn("p-2", className)}
            {...props}
          >
            {children}
          </ActionSheetList>
        </SheetSurfaceBody>
      </div>
    </ActionSheetMenuProvider>,
    slotElement,
  )
}

/**
 * Opt-in Sheet Action Sheet surface adapter (`sheetSurface={actionSheetSheetSurface}`)
 * owning stock `Sheet`, `responsive-drilldown`, and `Escape` level-pop
 * interception with zero cross-imports from `action-sheet-drawer-surface`.
 */
export const actionSheetSheetSurface: ActionSheetSheetSurfaceAdapter =
  /*#__PURE__*/ Object.freeze({
    kind: "sheet" as const,
    Root: ActionSheetSheetRoot,
    Trigger: ActionSheetSheetTrigger,
    Content: ActionSheetSheetContent,
    Header: ActionSheetSheetHeader,
    Title: ActionSheetSheetTitle,
    Description: ActionSheetSheetDescription,
    Footer: ActionSheetSheetFooter,
    Close: ActionSheetSheetClose,
    Sub: ActionSheetSheetSub,
    SubTrigger: ActionSheetSheetSubTrigger,
    SubContent: ActionSheetSheetSubContent,
  })
