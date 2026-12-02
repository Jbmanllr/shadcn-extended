"use client"

import {
  createContext,
  use,
  useCallback,
  useId,
  useRef,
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
  DrawerClose,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  DEFAULT_OVERLAY_CLOSE_ICON,
  RESPONSIVE_OVERLAY_INNER_CLASS,
  ResponsiveDrawerContentShell,
  ResponsiveOverlayBody,
  ResponsiveSheetContentShell,
  getDrawerPrimitiveHandle,
  getSheetPrimitiveHandle,
  resolveFinalFocusTarget,
  resolveOverlayTriggerSurface,
  useAccessibleDialogNameWarning,
  useDetachedOverlayTrigger,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useOptionalResponsiveOverlay,
  useResponsiveOverlay,
  type ResponsiveOverlayFinalFocus,
} from "@/components/ui/responsive-overlay"
import {
  SheetClose,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import {
  useResponsiveOverlayHandleSnapshot,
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
  type InspectorSnapPointValidationResult,
  isValidInspectorSnapPoint,
  validateInspectorSnapPoints,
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

const PANEL_CLOSE_BUTTON_RENDER = (
  <Button
    variant="ghost"
    size="icon-sm"
    className="absolute top-3 right-3 pointer-coarse:after:absolute pointer-coarse:after:-inset-2"
  />
)

const DRAWER_CLOSE_BUTTON_RENDER = (
  <Button
    variant="ghost"
    size="icon-sm"
    className="absolute top-3 right-3 group-data-[swipe-direction=left]/drawer-popup:right-5 after:absolute after:-inset-2"
  />
)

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
      "aria-expanded": isOpen,
      "aria-controls": ariaControls,
      className: resolvedClassName,
      style: resolvedStyle,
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
  const handleSnapshot = useResponsiveOverlayHandleSnapshot(handle)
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
    const isExpanded = isDetached
      ? handleSnapshot.open &&
        resolvedId !== undefined &&
        handleSnapshot.activeTriggerId === resolvedId
      : inlineOpen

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

  if (surface === "drawer") {
    return (
      <DrawerTrigger
        ref={mergedTriggerRef}
        id={resolvedId}
        handle={getDrawerPrimitiveHandle(handle, true)}
        payload={payload}
        data-surface="drawer"
        data-edge={edge}
        {...props}
      />
    )
  }

  return (
    <SheetTrigger
      ref={mergedTriggerRef}
      id={resolvedId}
      handle={getSheetPrimitiveHandle(handle, true)}
      payload={payload}
      data-surface="sheet"
      data-edge={edge}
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
    ref: panelRef,
    id: panelPropId,
    ...restPanelProps
  } = panelMeta.panelProps ?? {}

  const {
    id: contentIdProp,
    "aria-labelledby": ariaLabelledByProp,
    "aria-describedby": ariaDescribedByProp,
    ...restHtmlProps
  } = contentProps

  useIsomorphicLayoutEffect(() => {
    if (contentIdProp === undefined) {
      return
    }
    return registerPanelId(contentIdProp)
  }, [contentIdProp, registerPanelId])

  useAccessibleDialogNameWarning({
    open: isOpen,
    popupRef: popupElementRef,
    componentName: "ResponsiveInspector",
    requireDialogRole: false,
    warningMessage:
      "[shadcn-extended] ResponsiveInspector: Open panel `<aside>` is missing an accessible name. Render `<ResponsiveInspectorTitle>` or provide `aria-label` / `aria-labelledby` on `<ResponsiveInspectorContent>`.",
  })

  const combinedPanelRef = useMergedRefs<HTMLElement>(
    mergedContentRef,
    panelRef,
  )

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
  const resolvedRender: useRender.RenderProp | undefined =
    typeof render === "function"
      ? (renderProps) => render(renderProps, panelState)
      : render

  const resolvedId = contentIdProp ?? panelPropId ?? panelMeta.panelId
  const resolvedAriaLabelledBy =
    ariaLabelledByProp ??
    restPanelProps["aria-labelledby"] ??
    panelMeta.panelTitleId ??
    undefined
  const resolvedAriaDescribedBy =
    ariaDescribedByProp ??
    restPanelProps["aria-describedby"] ??
    panelMeta.panelDescriptionId ??
    undefined

  const baseProps: ComponentProps<"div"> = {
    id: resolvedId,
    hidden: !isOpen,
    "aria-hidden": !isOpen ? true : undefined,
    "aria-labelledby": resolvedAriaLabelledBy,
    "aria-describedby": resolvedAriaDescribedBy,
    className: cn(
      "relative flex min-h-0 w-80 shrink-0 flex-col border-border bg-popover text-sm text-popover-foreground data-[side=left]:border-r data-[side=right]:border-l",
      panelClassName,
      className,
    ),
    style,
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

  return useRender({
    defaultTagName: "aside",
    render: resolvedRender,
    ref: combinedPanelRef,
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
  const { setContentElement, getFocusWasInsideOnClose } =
    useResponsiveInspectorInternalActions()
  const panelMeta = useResponsiveInspectorPanelMeta()
  const popupElementRef = useRef<HTMLElement | null>(null)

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

  if (surface === "drawer") {
    const resolvedEdge = edge ?? "bottom"
    const effectiveInitialFocus =
      initialFocus ?? (isNonModal ? false : undefined)
    const effectiveFinalFocus =
      finalFocus ?? (isNonModal ? nonModalFinalFocus : undefined)

    return (
      <ResponsiveInspectorHasCloseButtonContext value={resolvedShowClose}>
        <ResponsiveDrawerContentShell
          ref={mergedContentRef}
          edge={resolvedEdge}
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
          {resolvedShowClose ? (
            <DrawerClose render={DRAWER_CLOSE_BUTTON_RENDER}>
              {DEFAULT_OVERLAY_CLOSE_ICON}
              <span className="sr-only">Close</span>
            </DrawerClose>
          ) : null}
        </ResponsiveDrawerContentShell>
      </ResponsiveInspectorHasCloseButtonContext>
    )
  }

  const resolvedEdge = edge ?? "right"
  const effectiveInitialFocus = initialFocus ?? (isNonModal ? false : undefined)
  const effectiveFinalFocus =
    finalFocus ?? (isNonModal ? nonModalFinalFocus : undefined)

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

  const clearanceChildren = hasCloseButton ? (
    <div className="flex flex-col gap-0.5 pe-8">{children}</div>
  ) : (
    children
  )

  if (surface === "panel") {
    return (
      <SheetHeader
        data-surface="panel"
        className={cn("shrink-0", className)}
        {...props}
      >
        {clearanceChildren}
      </SheetHeader>
    )
  }

  if (surface === "drawer") {
    return (
      <DrawerHeader
        data-surface="drawer"
        data-edge={edge ?? "bottom"}
        className={className}
        {...props}
      >
        {clearanceChildren}
      </DrawerHeader>
    )
  }

  return (
    <SheetHeader
      data-surface="sheet"
      data-edge={edge ?? "right"}
      className={cn("shrink-0", className)}
      {...props}
    >
      {clearanceChildren}
    </SheetHeader>
  )
}

function ResponsiveInspectorPanelTitle({
  id: idProp,
  render,
  className,
  style,
  ...props
}: ResponsiveInspectorTitleProps) {
  const generatedId = useId()
  const resolvedId = idProp ?? generatedId
  const { registerPanelTitleId } = useResponsiveInspectorInternalActions()

  useIsomorphicLayoutEffect(() => {
    return registerPanelTitleId(resolvedId)
  }, [registerPanelTitleId, resolvedId])

  const resolvedStyle =
    typeof style === "function" ? style({}) : (style ?? undefined)

  return useRender({
    defaultTagName: "h2",
    render,
    props: {
      id: resolvedId,
      "data-slot": "responsive-inspector-title",
      "data-surface": "panel",
      className: cn(
        "font-heading text-base font-medium text-foreground",
        className,
      ),
      style: resolvedStyle,
      ...props,
    },
  })
}

function ResponsiveInspectorTitle(props: ResponsiveInspectorTitleProps) {
  const { surface, edge } = useResponsiveInspectorSurface()

  if (surface === "panel") {
    return <ResponsiveInspectorPanelTitle {...props} />
  }

  if (surface === "drawer") {
    return (
      <DrawerTitle
        data-surface="drawer"
        data-edge={edge ?? "bottom"}
        {...props}
      />
    )
  }

  return (
    <SheetTitle data-surface="sheet" data-edge={edge ?? "right"} {...props} />
  )
}

function ResponsiveInspectorPanelDescription({
  id: idProp,
  render,
  className,
  style,
  ...props
}: ResponsiveInspectorDescriptionProps) {
  const generatedId = useId()
  const resolvedId = idProp ?? generatedId
  const { registerPanelDescriptionId } = useResponsiveInspectorInternalActions()

  useIsomorphicLayoutEffect(() => {
    return registerPanelDescriptionId(resolvedId)
  }, [registerPanelDescriptionId, resolvedId])

  const resolvedStyle =
    typeof style === "function" ? style({}) : (style ?? undefined)

  return useRender({
    defaultTagName: "p",
    render,
    props: {
      id: resolvedId,
      "data-slot": "responsive-inspector-description",
      "data-surface": "panel",
      className: cn("text-sm text-muted-foreground", className),
      style: resolvedStyle,
      ...props,
    },
  })
}

function ResponsiveInspectorDescription(
  props: ResponsiveInspectorDescriptionProps,
) {
  const { surface, edge } = useResponsiveInspectorSurface()

  if (surface === "panel") {
    return <ResponsiveInspectorPanelDescription {...props} />
  }

  if (surface === "drawer") {
    return (
      <DrawerDescription
        data-surface="drawer"
        data-edge={edge ?? "bottom"}
        {...props}
      />
    )
  }

  return (
    <SheetDescription
      data-surface="sheet"
      data-edge={edge ?? "right"}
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

  if (surface === "drawer") {
    return (
      <ResponsiveOverlayBody
        dataSlot="responsive-inspector-body"
        data-surface="drawer"
        data-edge={edge ?? "bottom"}
        className={cn("px-4 py-2", className)}
        {...props}
      />
    )
  }

  return (
    <ResponsiveOverlayBody
      dataSlot="responsive-inspector-body"
      data-surface="sheet"
      data-edge={edge ?? "right"}
      className={cn(
        "-my-1 px-4 py-1 first:mt-0 first:pt-4 last:mb-0 last:pb-4",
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

  if (surface === "drawer") {
    return (
      <DrawerFooter
        data-surface="drawer"
        data-edge={edge ?? "bottom"}
        className={className}
        {...props}
      />
    )
  }

  return (
    <SheetFooter
      data-surface="sheet"
      data-edge={edge ?? "right"}
      className={cn("shrink-0", className)}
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

  if (surface === "drawer") {
    return (
      <DrawerClose
        data-surface="drawer"
        data-edge={edge ?? "bottom"}
        {...props}
      />
    )
  }

  return (
    <SheetClose data-surface="sheet" data-edge={edge ?? "right"} {...props} />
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
