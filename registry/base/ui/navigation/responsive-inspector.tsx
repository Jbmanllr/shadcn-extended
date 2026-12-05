"use client"

import {
  createContext,
  use,
  useCallback,
  useRef,
  useSyncExternalStore,
  type ComponentProps,
  type CSSProperties,
  type FocusEvent,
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
import { Button } from "@/components/ui/button"
import {
  DEFAULT_OVERLAY_CLOSE_ICON,
  RESPONSIVE_OVERLAY_INNER_CLASS,
  ResponsiveAdaptedOverlayClose,
  ResponsiveAdaptedOverlayDescription,
  ResponsiveAdaptedOverlayFooter,
  ResponsiveAdaptedOverlayHeader,
  ResponsiveAdaptedOverlayTitle,
  ResponsiveAdaptedOverlayTrigger,
  ResponsiveDrawerContentShell,
  ResponsiveOverlayBody,
  ResponsiveOverlayCloseButton,
  ResponsiveSheetContentShell,
  isVerticalEdge,
  resolveFinalFocusTarget,
  resolveOverlayTriggerSurface,
  useAccessibleDialogNameWarning,
  useDetachedOverlayTrigger,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useOptionalResponsiveOverlay,
  useResponsiveOverlay,
  useSyncedRenderElementId,
  type ResponsiveOverlayFinalFocus,
} from "@/components/ui/responsive-overlay"
import { SheetFooter, SheetHeader } from "@/components/ui/sheet"
import { resolveSurfaceEdge } from "@/lib/responsive-engine"
import {
  useResponsiveOverlayHandleSurface,
  type ResponsiveOverlayHandle,
} from "@/lib/responsive-overlay-handle"
import {
  type ResponsiveInspectorSurface,
  ResponsiveInspectorInternalActionsContext,
  ResponsiveInspectorPanelMetaContext,
  useResponsiveInspectorSurface,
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
  readonly showCloseButton?: boolean | undefined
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
  "data-[swipe-axis=y]:[&_[data-slot=drawer-swipe-handle]]:h-5 data-[swipe-axis=y]:[&_[data-slot=drawer-swipe-handle]]:after:bg-muted-foreground/80 data-[swipe-axis=y]:[&_[data-slot=drawer-swipe-handle]]:hover:after:bg-foreground/80 data-[swipe-axis=y]:[&_[data-slot=drawer-swipe-handle]]:forced-colors:after:border-2 data-[swipe-axis=y]:[&_[data-slot=drawer-swipe-handle]]:forced-colors:after:border-current"

const PANEL_CLOSE_BUTTON_RENDER = (
  <Button
    variant="ghost"
    size="icon-sm"
    className="absolute top-3 right-3 after:content-none after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-x-1/2 after:-translate-y-1/2 pointer-coarse:after:content-['']"
  />
)

const PANEL_STATE_ATTRIBUTES_MAPPING = {
  open() {
    return null
  },
  transitionStatus() {
    return null
  },
} as const

const ResponsiveInspectorHasCloseButtonContext = createContext<boolean>(false)

function isResponsiveInspectorSurface(
  value: string | null | undefined,
): value is ResponsiveInspectorSurface {
  return value === "panel" || value === "drawer" || value === "sheet"
}

function resolveShowCloseButton(
  showCloseButton: boolean | undefined,
  surface: ResponsiveInspectorSurface,
): boolean {
  return showCloseButton ?? surface !== "drawer"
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

function noopSubscribe(): () => void {
  return () => {}
}

function getFalseSnapshot(): boolean {
  return false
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
    watchDetachedPanelExpanded ? handle.subscribeState : noopSubscribe,
    watchDetachedPanelExpanded
      ? () => {
          const state = handle.getStateSnapshot()
          return state.open && state.activeTriggerId === resolvedId
        }
      : getFalseSnapshot,
    getFalseSnapshot,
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

    const ariaControls =
      panelMeta !== null && (isExpanded || panelMeta.isPanelMounted)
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

  return (
    <ResponsiveAdaptedOverlayTrigger
      surface={surface}
      edge={edge}
      ref={mergedTriggerRef}
      id={resolvedId}
      handle={handle}
      payload={payload}
      {...props}
    />
  )
}

interface ResponsiveInspectorPanelContentProps {
  readonly isOpen: boolean
  readonly resolvedShowClose: boolean
  readonly className: string | undefined
  readonly style: CSSProperties | undefined
  readonly render: ResponsiveInspectorContentProps["render"]
  readonly contentProps: Omit<
    ResponsiveInspectorContentProps,
    | "showCloseButton"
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
  className,
  style,
  render,
  contentProps,
  mergedContentRef,
  popupElementRef,
  children,
}: ResponsiveInspectorPanelContentProps) {
  const panelMeta = useResponsiveInspectorPanelMeta()
  const { registerPanelId, setFocusInsideContent } =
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

  const handlePanelFocus = useCallback(() => {
    setFocusInsideContent(true)
  }, [setFocusInsideContent])

  const handlePanelBlur = useCallback(
    (event: FocusEvent<HTMLElement>) => {
      const nextTarget = event.relatedTarget
      if (
        !(nextTarget instanceof Node) ||
        !event.currentTarget.contains(nextTarget)
      ) {
        setFocusInsideContent(false)
      }
    },
    [setFocusInsideContent],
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
    onFocus: handlePanelFocus,
    onBlur: handlePanelBlur,
    children: (
      <ResponsiveInspectorHasCloseButtonContext value={resolvedShowClose}>
        <div
          data-slot="responsive-inspector-inner"
          data-surface="panel"
          data-edge={panelSide}
          className={cn(RESPONSIVE_OVERLAY_INNER_CLASS, "gap-4")}
        >
          {children}
        </div>
        {resolvedShowClose ? (
          <ResponsiveInspectorClose render={PANEL_CLOSE_BUTTON_RENDER}>
            {DEFAULT_OVERLAY_CLOSE_ICON}
            <span className="sr-only">Close</span>
          </ResponsiveInspectorClose>
        ) : null}
      </ResponsiveInspectorHasCloseButtonContext>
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
  initialFocus,
  finalFocus,
  className,
  style,
  render,
  children,
  ref,
  ...props
}: ResponsiveInspectorContentProps) {
  const { state: overlayState, meta } =
    useResponsiveOverlay<ResponsiveInspectorSurface>()
  const { surface, edge } = useResponsiveInspectorSurface()
  const {
    setContentElement,
    getFocusWasInsideOnClose,
    registerPanelFinalFocus,
  } = useResponsiveInspectorInternalActions()
  const panelMeta = useResponsiveInspectorPanelMeta()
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

  const { handle, resolveFinalFocus, triggerRef } = meta
  const nonModalFinalFocus = useCallback<
    Exclude<
      ResponsiveOverlayFinalFocus,
      boolean | RefObject<HTMLElement | null> | undefined
    >
  >(
    (interactionType) => {
      const popupEl = popupElementRef.current
      const doc =
        popupEl?.ownerDocument ??
        (typeof document !== "undefined" ? document : null)
      const activeEl = doc?.activeElement ?? null
      const focusInsidePopup =
        popupEl !== null && activeEl !== null && popupEl.contains(activeEl)
      const focusDroppedToDocument =
        activeEl === null ||
        activeEl === doc?.body ||
        activeEl === doc?.documentElement
      const shouldRestore =
        focusInsidePopup ||
        (focusDroppedToDocument && getFocusWasInsideOnClose())

      if (!shouldRestore) {
        return false
      }
      return resolveFinalFocusTarget(
        resolveFinalFocus(),
        handle !== undefined ? null : triggerRef.current,
        interactionType,
      )
    },
    [getFocusWasInsideOnClose, handle, resolveFinalFocus, triggerRef],
  )

  const resolvedShowClose = resolveShowCloseButton(showCloseButton, surface)

  if (surface === "panel") {
    if (!overlayState.open && !panelMeta.panelProps?.keepMounted) {
      return null
    }
    return (
      <ResponsiveInspectorPanelContent
        isOpen={overlayState.open}
        resolvedShowClose={resolvedShowClose}
        className={className}
        style={style}
        render={render}
        contentProps={props}
        mergedContentRef={mergedContentRef}
        popupElementRef={popupElementRef}
      >
        {children}
      </ResponsiveInspectorPanelContent>
    )
  }

  const isNonModal = overlayState.modal === false
  const effectiveInitialFocus = initialFocus ?? (isNonModal ? false : undefined)
  const effectiveFinalFocus =
    finalFocus ?? (isNonModal ? nonModalFinalFocus : undefined)

  if (surface === "drawer") {
    const resolvedEdge = resolveSurfaceEdge("drawer", edge)

    return (
      <ResponsiveInspectorHasCloseButtonContext value={resolvedShowClose}>
        <ResponsiveDrawerContentShell
          ref={mergedContentRef}
          edge={resolvedEdge}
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
          {resolvedShowClose ? (
            <ResponsiveOverlayCloseButton
              surface="drawer"
              className="group-data-[swipe-direction=left]/drawer-popup:right-5 after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-x-1/2 after:-translate-y-1/2 after:content-['']"
            />
          ) : null}
        </ResponsiveDrawerContentShell>
      </ResponsiveInspectorHasCloseButtonContext>
    )
  }

  const resolvedEdge = resolveSurfaceEdge("sheet", edge)

  return (
    <ResponsiveInspectorHasCloseButtonContext value={resolvedShowClose}>
      <ResponsiveSheetContentShell
        ref={mergedContentRef}
        edge={resolvedEdge}
        modal={overlayState.modal}
        showCloseButton={resolvedShowClose}
        innerDataSlot="responsive-inspector-inner"
        innerClassName="gap-4"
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
    </ResponsiveInspectorHasCloseButtonContext>
  )
}

function ResponsiveInspectorHeader({
  className,
  children,
  ...props
}: ResponsiveInspectorHeaderProps) {
  const { surface, edge } = useResponsiveInspectorSurface()
  const hasCloseButton = use(ResponsiveInspectorHasCloseButtonContext)

  if (surface === "panel") {
    return (
      <SheetHeader
        data-surface="panel"
        className={cn("shrink-0", hasCloseButton && "pe-12", className)}
        {...props}
      >
        {children}
      </SheetHeader>
    )
  }

  const resolvedEdge = resolveSurfaceEdge(surface, edge)
  const drawerCloseClearanceClass =
    surface === "drawer" && isVerticalEdge(resolvedEdge)
      ? "px-12 md:ps-4"
      : "pe-12"

  return (
    <ResponsiveAdaptedOverlayHeader
      surface={surface}
      edge={resolvedEdge}
      className={cn(hasCloseButton && drawerCloseClearanceClass, className)}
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
  const { surface, edge } = useResponsiveInspectorSurface()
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
  const { surface, edge } = useResponsiveInspectorSurface()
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
  const { surface, edge } = useResponsiveInspectorSurface()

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
  const { surface, edge } = useResponsiveInspectorSurface()

  if (surface === "panel") {
    return (
      <SheetFooter
        data-surface="panel"
        className={cn("shrink-0", className)}
        {...props}
      />
    )
  }

  return (
    <ResponsiveAdaptedOverlayFooter
      surface={surface}
      edge={edge}
      className={cn(surface === "sheet" ? "shrink-0" : "pt-2", className)}
      {...props}
    />
  )
}

function ResponsiveInspectorPanelClose({
  disabled,
  nativeButton = true,
  onClick,
  ...props
}: ResponsiveInspectorCloseProps) {
  const { setOpen } = useResponsiveInspectorInternalActions()

  const handleCloseClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (event.defaultPrevented) {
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
      data-surface="panel"
      disabled={disabled}
      nativeButton={nativeButton}
      {...props}
      onClick={mergedClick.onClick}
    />
  )
}

function ResponsiveInspectorClose(props: ResponsiveInspectorCloseProps) {
  const { surface, edge } = useResponsiveInspectorSurface()

  if (surface === "panel") {
    return <ResponsiveInspectorPanelClose {...props} />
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
