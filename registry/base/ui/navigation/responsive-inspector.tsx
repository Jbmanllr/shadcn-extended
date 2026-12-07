"use client"

import {
  createContext,
  use,
  useCallback,
  useRef,
  useSyncExternalStore,
  type ComponentProps,
  type CSSProperties,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { mergeProps } from "@base-ui/react/merge-props"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import {
  OverlaySlotsProvider,
  RESPONSIVE_OVERLAY_INNER_CLASS,
  ResponsiveAdaptedOverlayClose,
  ResponsiveAdaptedOverlayDescription,
  ResponsiveAdaptedOverlayFooter,
  ResponsiveAdaptedOverlayHeader,
  ResponsiveAdaptedOverlayRoot,
  ResponsiveAdaptedOverlayTitle,
  ResponsiveAdaptedOverlayTrigger,
  ResponsiveDrawerContentShell,
  ResponsiveOverlayBody,
  ResponsiveOverlayCloseButton,
  ResponsiveSheetContentShell,
  isVerticalEdge,
  resolveOverlayShowCloseButton,
  resolveOverlayTriggerSurface,
  useAccessibleDialogNameWarning,
  useDetachedOverlayTrigger,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useOptionalResponsiveOverlay,
  useOverlaySlots,
  useResponsiveOverlayOpen,
  useResponsiveOverlaySurface,
  useSyncedRenderElementId,
  type ResponsiveShowCloseButton,
} from "@/components/ui/responsive-overlay"
import { resolveSurfaceEdge, type EdgeDirection } from "@/lib/responsive-engine"
import {
  useResponsiveOverlayHandleSurface,
  type ResponsiveOverlayHandle,
} from "@/lib/responsive-overlay-handle"
import { subscribeNoop } from "@/lib/runtime-primitives"
import {
  EMPTY_INSPECTOR_PANEL_META_SNAPSHOT,
  getInspectorPanelMetaStore,
  type InspectorPanelMetaSnapshot,
  type ResponsiveInspectorSurface,
  ResponsiveInspectorAdaptedTriggerHandleContext,
  ResponsiveInspectorInternalActionsContext,
  ResponsiveInspectorPanelMetaContext,
  useResponsiveInspectorAdaptedRoot,
  useResponsiveInspectorInternalActions,
  useResponsiveInspectorPanelMeta,
  ResponsiveInspector,
} from "@/components/ui/responsive-inspector-root"

export {
  type ResponsiveInspectorSurface,
  type InspectorSnapPoint,
  type InspectorDismissBehavior,
  type ResponsiveInspectorChangeEventDetails,
  type ResponsiveInspectorState,
  type ResponsiveInspectorActions,
  type ResponsiveInspectorContextValue,
  type ResponsiveInspectorPanelProps,
  type ResponsiveInspectorDrawerProps,
  type ResponsiveInspectorSheetProps,
  type ResponsiveInspectorProps,
  useResponsiveInspector,
} from "@/components/ui/responsive-inspector-root"

export interface ResponsiveInspectorTriggerProps<
  Payload = unknown,
> extends Omit<DialogPrimitive.Trigger.Props<Payload>, "handle"> {
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
  readonly ref?: Ref<HTMLButtonElement> | undefined
}

export type ResponsiveInspectorContentState = Pick<
  DialogPrimitive.Popup.State,
  "open" | "transitionStatus"
>

export interface ResponsiveInspectorContentProps extends Omit<
  DialogPrimitive.Popup.Props,
  "className" | "render" | "style" | "ref"
> {
  readonly showCloseButton?:
    ResponsiveShowCloseButton<ResponsiveInspectorSurface> | undefined
  readonly closeIcon?: ReactNode | undefined
  readonly className?: string | undefined
  readonly style?: CSSProperties | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, ResponsiveInspectorContentState>
    | undefined
  readonly ref?: Ref<HTMLElement> | undefined
}

export type ResponsiveInspectorHeaderProps = ComponentProps<"div">

export interface ResponsiveInspectorTitleProps extends Omit<
  DialogPrimitive.Title.Props,
  "className"
> {
  readonly className?: string | undefined
}

export interface ResponsiveInspectorDescriptionProps extends Omit<
  DialogPrimitive.Description.Props,
  "className"
> {
  readonly className?: string | undefined
}

export type ResponsiveInspectorBodyProps = ComponentProps<"div">

export type ResponsiveInspectorFooterProps = ComponentProps<"div">

export interface ResponsiveInspectorCloseProps extends Omit<
  DialogPrimitive.Close.Props,
  "className"
> {
  readonly className?: string | undefined
}

const INSPECTOR_DRAWER_SWIPE_HANDLE_CLASS =
  "data-[swipe-axis=y]:[&_[data-slot=drawer-swipe-handle]]:forced-colors:after:border-2 data-[swipe-axis=y]:[&_[data-slot=drawer-swipe-handle]]:forced-colors:after:border-current"

const PANEL_STATE_ATTRIBUTES_MAPPING = {
  open() {
    return null
  },
  transitionStatus() {
    return null
  },
} as const

const InsideInspectorContentContext = createContext<boolean>(false)

function useInspectorSurfaceState() {
  const { resolved, surface, modal } =
    useResponsiveOverlaySurface<ResponsiveInspectorSurface>()
  const edge: EdgeDirection | undefined =
    "edge" in resolved ? resolved.edge : undefined
  return { surface, edge, modal }
}

function isResponsiveInspectorSurface(
  value: string | null | undefined,
): value is ResponsiveInspectorSurface {
  return value === "panel" || value === "drawer" || value === "sheet"
}

function ResponsiveInspectorPanelTrigger<Payload = unknown>({
  id,
  handle,
  isDetached,
  isOpen,
  ariaControls,
  onClick,
  render,
  nativeButton = true,
  disabled,
  className,
  style,
  ref,
  onPanelToggle,
  ...rest
}: Omit<ResponsiveInspectorTriggerProps<Payload>, "payload" | "handle"> & {
  readonly handle: ResponsiveOverlayHandle<Payload> | undefined
  readonly isDetached: boolean
  readonly isOpen: boolean
  readonly ariaControls: string | undefined
  readonly onPanelToggle: (event: MouseEvent<HTMLButtonElement>) => void
}) {
  const isDisabled = Boolean(disabled)
  const triggerState: DialogPrimitive.Trigger.State = {
    open: isOpen,
    disabled: isDisabled,
  }
  const resolvedClassName =
    typeof className === "function" ? className(triggerState) : className
  const resolvedStyle =
    typeof style === "function" ? style(triggerState) : style
  const resolvedRender: ButtonPrimitive.Props["render"] =
    typeof render === "function"
      ? (renderProps) => render(renderProps, triggerState)
      : render

  const handleToggleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (event.defaultPrevented) {
      return
    }
    if (isDetached && handle !== undefined) {
      const snapshot = handle.getSnapshot()
      if (
        snapshot.open &&
        id !== undefined &&
        snapshot.activeTriggerId === id
      ) {
        handle.close()
      } else {
        handle.open(id ?? null)
      }
      return
    }
    onPanelToggle(event)
  }

  const buttonProps = mergeProps<"button">(
    {
      id,
      "aria-expanded": Boolean(isOpen),
      ...(ariaControls !== undefined ? { "aria-controls": ariaControls } : {}),
      className: resolvedClassName,
      ...(resolvedStyle !== undefined ? { style: resolvedStyle } : {}),
      onClick: handleToggleClick,
    },
    { ...rest, onClick },
  )

  return (
    <ButtonPrimitive
      data-slot="responsive-inspector-trigger"
      data-surface="panel"
      data-popup-open={isOpen ? "" : undefined}
      ref={ref}
      disabled={disabled}
      nativeButton={nativeButton}
      render={resolvedRender}
      {...buttonProps}
    />
  )
}

function getFalseSnapshot(): boolean {
  return false
}

function getEmptyPanelMetaSnapshot(): InspectorPanelMetaSnapshot {
  return EMPTY_INSPECTOR_PANEL_META_SNAPSHOT
}

function ResponsiveInspectorTrigger<Payload = unknown>({
  handle,
  id,
  payload,
  ref,
  ...props
}: ResponsiveInspectorTriggerProps<Payload>) {
  const overlayContext = useOptionalResponsiveOverlay()
  const internalActions = use(ResponsiveInspectorInternalActionsContext)
  const panelMeta = use(ResponsiveInspectorPanelMetaContext)
  const adaptedTriggerHandle = use(
    ResponsiveInspectorAdaptedTriggerHandleContext,
  )
  const handleSnapshot = useResponsiveOverlayHandleSurface(handle)
  const {
    triggerId: resolvedId,
    triggerRef: mergedTriggerRef,
    isDetached,
  } = useDetachedOverlayTrigger<Payload, HTMLButtonElement>({
    handle,
    id,
    payload,
    overlayContext,
    userRef: ref,
  })

  if (overlayContext === null && handle === undefined) {
    throw new Error(
      "ResponsiveInspectorTrigger must be used within a ResponsiveInspector or provided a handle prop.",
    )
  }

  const { surface, edge } = resolveOverlayTriggerSurface({
    isDetached,
    overlayContext,
    handleSnapshot,
    isSurface: isResponsiveInspectorSurface,
    fallbackSurface: "panel",
  })

  const watchDetachedPanelExpanded =
    isDetached &&
    surface === "panel" &&
    handle !== undefined &&
    resolvedId !== undefined

  const detachedPanelExpanded = useSyncExternalStore(
    watchDetachedPanelExpanded ? handle.subscribeState : subscribeNoop,
    watchDetachedPanelExpanded
      ? () => {
          const state = handle.getStateSnapshot()
          return state.open && state.activeTriggerId === resolvedId
        }
      : getFalseSnapshot,
    getFalseSnapshot,
  )

  const watchDetachedPanelMeta =
    isDetached && surface === "panel" && handle !== undefined
  const detachedPanelMetaStore = watchDetachedPanelMeta
    ? getInspectorPanelMetaStore(handle)
    : null
  const detachedPanelMeta = useSyncExternalStore(
    detachedPanelMetaStore !== null
      ? detachedPanelMetaStore.subscribe
      : subscribeNoop,
    detachedPanelMetaStore !== null
      ? detachedPanelMetaStore.getSnapshot
      : getEmptyPanelMetaSnapshot,
    detachedPanelMetaStore !== null
      ? detachedPanelMetaStore.getServerSnapshot
      : getEmptyPanelMetaSnapshot,
  )

  const inlineOpen = overlayContext?.state.open ?? false
  const overlaySetOpen = overlayContext?.actions.setOpen
  const overlaySetTriggerElement = overlayContext?.actions.setTriggerElement
  const internalSetOpen = internalActions?.setOpen

  const handlePanelToggle = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      if (!inlineOpen) {
        overlaySetTriggerElement?.(event.currentTarget)
      }
      if (internalSetOpen !== undefined) {
        internalSetOpen(!inlineOpen, "trigger-press", event.nativeEvent)
        return
      }
      overlaySetOpen?.(!inlineOpen)
    },
    [inlineOpen, internalSetOpen, overlaySetOpen, overlaySetTriggerElement],
  )

  if (surface === "panel") {
    const isExpanded = isDetached ? detachedPanelExpanded : inlineOpen

    const ariaControls = isDetached
      ? detachedPanelMeta.panelId !== null &&
        (isExpanded || detachedPanelMeta.isPanelMounted)
        ? detachedPanelMeta.panelId
        : undefined
      : panelMeta !== null && (isExpanded || panelMeta.isPanelMounted)
        ? panelMeta.panelId
        : undefined

    return (
      <ResponsiveInspectorPanelTrigger
        id={resolvedId}
        ref={mergedTriggerRef}
        handle={handle}
        isDetached={isDetached}
        isOpen={isExpanded}
        ariaControls={ariaControls}
        onPanelToggle={handlePanelToggle}
        {...props}
      />
    )
  }

  const resolvedAdaptedHandle =
    handle ??
    ((adaptedTriggerHandle ?? undefined) as
      ResponsiveOverlayHandle<Payload> | undefined)

  return (
    <ResponsiveAdaptedOverlayTrigger
      surface={surface}
      edge={edge}
      ref={mergedTriggerRef}
      id={resolvedId}
      handle={resolvedAdaptedHandle}
      payload={payload}
      {...props}
    />
  )
}

interface ResponsiveInspectorPanelContentProps {
  readonly isOpen: boolean
  readonly resolvedShowClose: boolean
  readonly closeIcon: ReactNode | undefined
  readonly className: string | undefined
  readonly style: CSSProperties | undefined
  readonly render: ResponsiveInspectorContentProps["render"]
  readonly contentProps: Omit<
    ResponsiveInspectorContentProps,
    | "showCloseButton"
    | "closeIcon"
    | "initialFocus"
    | "finalFocus"
    | "className"
    | "style"
    | "render"
    | "children"
    | "ref"
  >
  readonly mergedContentRef: (value: HTMLElement | null) => () => void
  readonly popupElementRef: RefObject<HTMLElement | null>
  readonly children: ReactNode
}

function ResponsiveInspectorPanelContent({
  isOpen,
  resolvedShowClose,
  closeIcon,
  className,
  style,
  render,
  contentProps,
  mergedContentRef,
  popupElementRef,
  children,
}: ResponsiveInspectorPanelContentProps) {
  const panelMeta = useResponsiveInspectorPanelMeta()
  const { getOpen, registerPanelId, setOpen } =
    useResponsiveInspectorInternalActions()

  const {
    side: panelSide = "right",
    keepMounted: _keepMounted,
    className: panelClassName,
    style: panelStyle,
    ref: panelRef,
    id: panelPropId,
    "aria-labelledby": panelAriaLabelledBy,
    "aria-describedby": panelAriaDescribedBy,
    children: _ignoredPanelChildren,
    ...restPanelProps
  } = (panelMeta.panelProps ?? {}) as NonNullable<
    typeof panelMeta.panelProps
  > & {
    readonly children?: unknown
  }

  const {
    id: contentIdProp,
    "aria-labelledby": ariaLabelledByProp,
    "aria-describedby": ariaDescribedByProp,
    ...restHtmlProps
  } = contentProps

  const combinedPanelRef = useMergedRefs<HTMLElement>(
    mergedContentRef,
    panelRef,
  )

  const {
    fallbackId: resolvedFallbackId,
    syncedId: syncedPanelId,
    ref: syncedPanelRef,
  } = useSyncedRenderElementId<HTMLElement>({
    render,
    id: contentIdProp ?? panelPropId,
    fallbackId: panelMeta.defaultPanelId,
    ref: combinedPanelRef,
  })

  useIsomorphicLayoutEffect(() => {
    return registerPanelId(syncedPanelId)
  }, [registerPanelId, syncedPanelId])

  useAccessibleDialogNameWarning({
    open: isOpen,
    popupRef: popupElementRef,
    componentName: "ResponsiveInspector",
    requireDialogRole: false,
    warningMessage:
      "[shadcn-extended] ResponsiveInspector: Open panel `<aside>` is missing an accessible name. Render `<ResponsiveInspectorTitle>` or provide `aria-label` / `aria-labelledby` on `<ResponsiveInspectorContent>`.",
  })

  const handlePanelCloseClick = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      if (event.defaultPrevented || !getOpen()) {
        return
      }
      setOpen(false, "close-press", event.nativeEvent)
    },
    [getOpen, setOpen],
  )

  const panelState: ResponsiveInspectorContentState = {
    open: isOpen,
    transitionStatus: undefined,
  }

  const resolvedAriaLabelledBy =
    ariaLabelledByProp ??
    panelAriaLabelledBy ??
    panelMeta.panelTitleId ??
    undefined
  const resolvedAriaDescribedBy =
    ariaDescribedByProp ??
    panelAriaDescribedBy ??
    panelMeta.panelDescriptionId ??
    undefined

  const mergedStyle: CSSProperties | undefined =
    panelStyle !== undefined || style !== undefined
      ? { ...panelStyle, ...style }
      : undefined

  const baseProps: ComponentProps<"div"> = {
    id: resolvedFallbackId,
    hidden: !isOpen,
    ...(!isOpen ? { "aria-hidden": true as const } : {}),
    ...(resolvedAriaLabelledBy !== undefined
      ? { "aria-labelledby": resolvedAriaLabelledBy }
      : {}),
    ...(resolvedAriaDescribedBy !== undefined
      ? { "aria-describedby": resolvedAriaDescribedBy }
      : {}),
    className: cn(
      "relative flex min-h-0 w-80 shrink-0 flex-col border-border bg-popover text-sm text-popover-foreground data-[side=left]:border-r data-[side=right]:border-l",
      panelClassName,
      className,
    ),
    ...(mergedStyle !== undefined ? { style: mergedStyle } : {}),
    children: (
      <OverlaySlotsProvider showCloseButton={resolvedShowClose}>
        <div
          data-slot="responsive-inspector-inner"
          data-surface="panel"
          data-edge={panelSide}
          className={cn(RESPONSIVE_OVERLAY_INNER_CLASS, "gap-4")}
        >
          {children}
        </div>
        {resolvedShowClose ? (
          <ResponsiveOverlayCloseButton
            surface="panel"
            closeIcon={closeIcon}
            data-slot="responsive-inspector-close"
            data-surface="panel"
            onClick={handlePanelCloseClick}
          />
        ) : null}
      </OverlaySlotsProvider>
    ),
  }

  const mergedAsideProps = mergeProps<"div">(
    baseProps,
    restPanelProps,
    restHtmlProps,
  )

  return useRender<ResponsiveInspectorContentState, HTMLElement>({
    defaultTagName: "aside",
    render,
    state: panelState,
    stateAttributesMapping: PANEL_STATE_ATTRIBUTES_MAPPING,
    ref: syncedPanelRef,
    props: {
      "data-slot": "responsive-inspector-panel",
      "data-surface": "panel",
      "data-edge": panelSide,
      "data-side": panelSide,
      "data-open": isOpen ? "" : undefined,
      "data-closed": !isOpen ? "" : undefined,
      ...mergedAsideProps,
    },
  })
}

function ResponsiveInspectorContent({
  showCloseButton,
  closeIcon,
  initialFocus,
  finalFocus,
  className,
  style,
  render,
  children,
  ref,
  ...props
}: ResponsiveInspectorContentProps) {
  const isOpen = useResponsiveOverlayOpen()
  const { surface, edge, modal } = useInspectorSurfaceState()
  const { nonModalFinalFocus, registerPanelFinalFocus, setContentElement } =
    useResponsiveInspectorInternalActions()
  const panelMeta = useResponsiveInspectorPanelMeta()
  const adaptedRoot = useResponsiveInspectorAdaptedRoot()
  const popupElementRef = useRef<HTMLElement | null>(null)

  useIsomorphicLayoutEffect(() => {
    if (surface !== "panel") {
      return
    }
    return registerPanelFinalFocus(finalFocus)
  }, [finalFocus, registerPanelFinalFocus, surface])

  const handlePopupRef = useCallback(
    (node: HTMLElement | null) => {
      popupElementRef.current = node
      setContentElement(node)
    },
    [setContentElement],
  )

  const mergedContentRef = useMergedRefs<HTMLElement>(handlePopupRef, ref)

  const resolvedShowClose = resolveOverlayShowCloseButton(
    showCloseButton,
    surface,
  )

  if (surface === "panel") {
    if (!isOpen && !panelMeta.panelProps?.keepMounted) {
      return null
    }
    return (
      <InsideInspectorContentContext value={true}>
        <ResponsiveInspectorPanelContent
          isOpen={isOpen}
          resolvedShowClose={resolvedShowClose}
          closeIcon={closeIcon}
          className={className}
          style={style}
          render={render}
          contentProps={props}
          mergedContentRef={mergedContentRef}
          popupElementRef={popupElementRef}
        >
          {children}
        </ResponsiveInspectorPanelContent>
      </InsideInspectorContentContext>
    )
  }

  const isNonModal = modal === false
  const effectiveInitialFocus = initialFocus ?? (isNonModal ? false : undefined)
  const effectiveFinalFocus =
    finalFocus ?? (isNonModal ? nonModalFinalFocus : undefined)

  const resolvedEdge = resolveSurfaceEdge(surface, edge)

  return (
    <ResponsiveAdaptedOverlayRoot
      surface={surface}
      open={adaptedRoot.open}
      modal={adaptedRoot.modal}
      swipeDirection={adaptedRoot.swipeDirection}
      showSwipeHandle={adaptedRoot.showSwipeHandle}
      drawerDisablePointerDismissal={adaptedRoot.drawerDisablePointerDismissal}
      sheetDisablePointerDismissal={adaptedRoot.sheetDisablePointerDismissal}
      onOpenChange={adaptedRoot.onOpenChange}
      onOpenChangeComplete={adaptedRoot.onOpenChangeComplete}
      actionsRef={adaptedRoot.actionsRef}
      drawerHandle={adaptedRoot.drawerHandle}
      sheetHandle={adaptedRoot.sheetHandle}
      triggerId={adaptedRoot.triggerId}
      defaultTriggerId={adaptedRoot.defaultTriggerId}
      snapPointsProps={adaptedRoot.snapPointsProps}
    >
      <InsideInspectorContentContext value={true}>
        <OverlaySlotsProvider showCloseButton={resolvedShowClose}>
          {surface === "drawer" ? (
            <ResponsiveDrawerContentShell
              ref={mergedContentRef}
              edge={resolvedEdge}
              showCloseButton={resolvedShowClose}
              closeIcon={closeIcon}
              innerDataSlot="responsive-inspector-inner"
              initialFocus={effectiveInitialFocus}
              finalFocus={effectiveFinalFocus}
              componentName="ResponsiveInspector"
              className={cn(INSPECTOR_DRAWER_SWIPE_HANDLE_CLASS, className)}
              style={style}
              render={render}
              {...props}
            >
              {children}
            </ResponsiveDrawerContentShell>
          ) : (
            <ResponsiveSheetContentShell
              ref={mergedContentRef}
              edge={resolvedEdge}
              modal={modal}
              showCloseButton={resolvedShowClose}
              closeIcon={closeIcon}
              innerDataSlot="responsive-inspector-inner"
              initialFocus={effectiveInitialFocus}
              finalFocus={effectiveFinalFocus}
              componentName="ResponsiveInspector"
              className={className}
              style={style}
              render={render}
              {...props}
            >
              {children}
            </ResponsiveSheetContentShell>
          )}
        </OverlaySlotsProvider>
      </InsideInspectorContentContext>
    </ResponsiveAdaptedOverlayRoot>
  )
}

function ResponsiveInspectorHeader({
  className,
  children,
  ...props
}: ResponsiveInspectorHeaderProps) {
  const { surface, edge } = useInspectorSurfaceState()
  const hasCloseButton = useOverlaySlots()?.showCloseButton ?? false

  if (surface === "panel") {
    return (
      <ResponsiveAdaptedOverlayHeader
        surface="sheet"
        edge={undefined}
        clearCloseButton={hasCloseButton}
        data-surface="panel"
        data-edge={undefined}
        className={className}
        {...props}
      >
        {children}
      </ResponsiveAdaptedOverlayHeader>
    )
  }

  const resolvedEdge = resolveSurfaceEdge(surface, edge)
  const needsCenteredMobileSymmetry =
    hasCloseButton && surface === "drawer" && isVerticalEdge(resolvedEdge)

  return (
    <ResponsiveAdaptedOverlayHeader
      surface={surface}
      edge={resolvedEdge}
      clearCloseButton={hasCloseButton}
      className={cn(needsCenteredMobileSymmetry && "max-md:ps-12", className)}
      {...props}
    >
      {children}
    </ResponsiveAdaptedOverlayHeader>
  )
}

function ResponsiveInspectorPanelText({
  defaultTagName,
  dataSlot,
  baseClassName,
  registerId,
  id: idProp,
  render,
  className,
  style,
  ref,
  ...props
}: ResponsiveInspectorTitleProps & {
  readonly defaultTagName: "h2" | "p"
  readonly dataSlot: string
  readonly baseClassName: string
  readonly registerId: (id: string) => () => void
}) {
  const {
    fallbackId,
    syncedId,
    ref: syncedRef,
  } = useSyncedRenderElementId<HTMLElement>({
    render,
    id: idProp,
    ref: ref as Ref<HTMLElement> | undefined,
  })

  useIsomorphicLayoutEffect(() => {
    return registerId(syncedId)
  }, [registerId, syncedId])

  const resolvedStyle =
    typeof style === "function" ? style({}) : (style ?? undefined)

  return useRender({
    defaultTagName,
    render,
    ref: syncedRef,
    props: {
      id: fallbackId,
      "data-slot": dataSlot,
      "data-surface": "panel",
      className: cn(baseClassName, className),
      style: resolvedStyle,
      ...props,
    },
  })
}

function ResponsiveInspectorTitle(props: ResponsiveInspectorTitleProps) {
  const { surface, edge } = useInspectorSurfaceState()
  const { registerPanelTitleId } = useResponsiveInspectorInternalActions()

  if (surface === "panel") {
    return (
      <ResponsiveInspectorPanelText
        defaultTagName="h2"
        dataSlot="responsive-inspector-title"
        baseClassName="font-heading text-base font-medium text-foreground"
        registerId={registerPanelTitleId}
        {...props}
      />
    )
  }

  return (
    <ResponsiveAdaptedOverlayTitle surface={surface} edge={edge} {...props} />
  )
}

function ResponsiveInspectorDescription(
  props: ResponsiveInspectorDescriptionProps,
) {
  const { surface, edge } = useInspectorSurfaceState()
  const { registerPanelDescriptionId } = useResponsiveInspectorInternalActions()

  if (surface === "panel") {
    return (
      <ResponsiveInspectorPanelText
        defaultTagName="p"
        dataSlot="responsive-inspector-description"
        baseClassName="text-sm text-muted-foreground"
        registerId={registerPanelDescriptionId}
        {...props}
      />
    )
  }

  return (
    <ResponsiveAdaptedOverlayDescription
      surface={surface}
      edge={edge}
      {...props}
    />
  )
}

function ResponsiveInspectorBody({
  className,
  ...props
}: ResponsiveInspectorBodyProps) {
  const { surface, edge } = useInspectorSurfaceState()

  if (surface === "panel") {
    return (
      <ResponsiveOverlayBody
        dataSlot="responsive-inspector-body"
        data-surface="panel"
        className={cn(
          "-my-1 px-4 py-1 first:mt-0 first:pt-4 last:mb-0 last:pb-4",
          className,
        )}
        {...props}
      />
    )
  }

  return (
    <ResponsiveOverlayBody
      dataSlot="responsive-inspector-body"
      data-surface={surface}
      data-edge={resolveSurfaceEdge(surface, edge)}
      className={cn(
        surface === "drawer"
          ? "px-4 py-2 last:pb-4"
          : "-my-1 px-4 py-1 first:mt-0 first:pt-4 last:mb-0 last:pb-4",
        className,
      )}
      {...props}
    />
  )
}

function ResponsiveInspectorFooter({
  className,
  ...props
}: ResponsiveInspectorFooterProps) {
  const { surface, edge } = useInspectorSurfaceState()

  if (surface === "panel") {
    return (
      <ResponsiveAdaptedOverlayFooter
        surface="sheet"
        edge={undefined}
        data-surface="panel"
        data-edge={undefined}
        className={className}
        {...props}
      />
    )
  }

  return (
    <ResponsiveAdaptedOverlayFooter
      surface={surface}
      edge={edge}
      className={cn(surface === "drawer" && "pt-2", className)}
      {...props}
    />
  )
}

function ResponsiveInspectorPanelClose({
  surface,
  edge,
  disabled,
  nativeButton = true,
  onClick,
  ...props
}: ResponsiveInspectorCloseProps & {
  readonly surface: ResponsiveInspectorSurface
  readonly edge?: EdgeDirection | undefined
}) {
  const { getOpen, setOpen } = useResponsiveInspectorInternalActions()

  const handleCloseClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (event.defaultPrevented || !getOpen()) {
      return
    }
    setOpen(false, "close-press", event.nativeEvent)
  }

  const mergedClick = mergeProps<"button">(
    { onClick: handleCloseClick },
    { onClick },
  )

  return (
    <ButtonPrimitive
      data-slot="responsive-inspector-close"
      data-surface={surface}
      data-edge={edge}
      disabled={disabled}
      nativeButton={nativeButton}
      {...props}
      onClick={mergedClick.onClick}
    />
  )
}

function ResponsiveInspectorClose(props: ResponsiveInspectorCloseProps) {
  const { surface, edge } = useInspectorSurfaceState()
  const insideContent = use(InsideInspectorContentContext)

  if (surface === "panel" || !insideContent) {
    return (
      <ResponsiveInspectorPanelClose
        surface={surface}
        edge={
          surface === "panel" ? undefined : resolveSurfaceEdge(surface, edge)
        }
        {...props}
      />
    )
  }

  return (
    <ResponsiveAdaptedOverlayClose surface={surface} edge={edge} {...props} />
  )
}

export {
  ResponsiveInspector,
  ResponsiveInspectorBody,
  ResponsiveInspectorClose,
  ResponsiveInspectorContent,
  ResponsiveInspectorDescription,
  ResponsiveInspectorFooter,
  ResponsiveInspectorHeader,
  ResponsiveInspectorTitle,
  ResponsiveInspectorTrigger,
}
