"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useRef,
  type ComponentProps,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type RefObject,
  type SyntheticEvent,
} from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { mergeProps } from "@base-ui/react/merge-props"
import type { BaseUIEvent } from "@base-ui/react/types"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import { XIcon } from "lucide-react"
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
  RESPONSIVE_OVERLAY_INNER_CLASS,
  ResponsiveDrawerContentShell,
  ResponsiveOverlayBody,
  ResponsiveSheetContentShell,
  hasAccessibleDialogName,
  isDevEnvironment,
  resolveOverlayTriggerSurface,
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
  type ResponsiveInspectorTriggerProps,
  type ResponsiveInspectorContentState,
  type ResponsiveInspectorContentProps,
  type ResponsiveInspectorHeaderProps,
  type ResponsiveInspectorTitleProps,
  type ResponsiveInspectorDescriptionProps,
  type ResponsiveInspectorBodyProps,
  type ResponsiveInspectorFooterProps,
  type ResponsiveInspectorCloseProps,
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
  type ResponsiveInspectorTriggerProps,
  type ResponsiveInspectorContentState,
  type ResponsiveInspectorContentProps,
  type ResponsiveInspectorHeaderProps,
  type ResponsiveInspectorTitleProps,
  type ResponsiveInspectorDescriptionProps,
  type ResponsiveInspectorBodyProps,
  type ResponsiveInspectorFooterProps,
  type ResponsiveInspectorCloseProps,
  type InspectorSnapPointValidationResult,
  isValidInspectorSnapPoint,
  validateInspectorSnapPoints,
  useResponsiveInspector,
} from "@/components/ui/responsive-inspector-root"

const CLOSE_ICON = <XIcon aria-hidden="true" />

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

function invokeBaseUIEventHandler<TEvent extends SyntheticEvent>(
  handler: ((event: BaseUIEvent<TEvent>) => void) | undefined,
  event: TEvent,
): boolean {
  if (handler === undefined) {
    return event.defaultPrevented
  }
  let prevented = false
  const baseUIEvent: BaseUIEvent<TEvent> = Object.create(event, {
    preventBaseUIHandler: {
      value: () => {
        prevented = true
      },
    },
    baseUIHandlerPrevented: {
      get: () => prevented,
    },
  })
  handler(baseUIEvent)
  return prevented || baseUIEvent.isDefaultPrevented() || event.defaultPrevented
}

function buildPanelButtonProps({
  nativeButton,
  render,
  disabled,
  type,
  tabIndex,
}: {
  readonly nativeButton: boolean | undefined
  readonly render: unknown
  readonly disabled: boolean | undefined
  readonly type: ComponentProps<"button">["type"]
  readonly tabIndex: number | undefined
}): {
  readonly htmlProps: ComponentProps<"button">
  readonly dataDisabled: "" | undefined
} {
  if (nativeButton === false) {
    return {
      htmlProps: {
        role: "button",
        tabIndex: disabled ? -1 : (tabIndex ?? 0),
        "aria-disabled": disabled ? "true" : undefined,
      },
      dataDisabled: disabled ? "" : undefined,
    }
  }
  if (render === undefined) {
    return {
      htmlProps: {
        type: type ?? "button",
        disabled,
        ...(tabIndex !== undefined ? { tabIndex } : {}),
      },
      dataDisabled: undefined,
    }
  }
  return {
    htmlProps: {
      ...(type !== undefined ? { type } : {}),
      ...(disabled !== undefined ? { disabled } : {}),
      ...(tabIndex !== undefined ? { tabIndex } : {}),
    },
    dataDisabled: undefined,
  }
}

function handleNonNativeButtonKeyDown(
  event: KeyboardEvent<HTMLButtonElement>,
  disabled: boolean,
): void {
  if (disabled) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault()
    }
    return
  }
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault()
    event.currentTarget.click()
  }
}

function ResponsiveInspectorPanelTrigger<Payload = unknown>({
  id,
  handle,
  isDetached,
  isOpen,
  ariaControls,
  onClick,
  onKeyDown,
  render,
  nativeButton,
  disabled,
  type,
  tabIndex,
  className,
  style,
  ref,
  children,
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
  const isNonNativeButton = nativeButton === false
  const triggerState: DialogPrimitive.Trigger.State = {
    open: isOpen,
    disabled: isDisabled,
  }
  const resolvedClassName =
    typeof className === "function" ? className(triggerState) : className
  const resolvedStyle =
    typeof style === "function" ? style(triggerState) : style
  const resolvedRender: useRender.RenderProp | undefined =
    typeof render === "function"
      ? (renderProps) => render(renderProps, triggerState)
      : render

  const { htmlProps: buttonAccessibilityProps, dataDisabled } =
    buildPanelButtonProps({
      nativeButton,
      render,
      disabled,
      type,
      tabIndex,
    })

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (isDisabled) {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    if (invokeBaseUIEventHandler(onClick, event)) {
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

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (invokeBaseUIEventHandler(onKeyDown, event) || !isNonNativeButton) {
      return
    }
    handleNonNativeButtonKeyDown(event, isDisabled)
  }

  const mergedButtonProps = mergeProps<"button">(
    {
      id,
      "aria-expanded": isOpen,
      "aria-controls": ariaControls,
      ...buttonAccessibilityProps,
      className: resolvedClassName,
      style: resolvedStyle,
      onClick: handleClick,
      onKeyDown: handleKeyDown,
      children,
    },
    rest,
  )

  return useRender({
    defaultTagName: "button",
    render: resolvedRender,
    ref,
    props: {
      "data-slot": "responsive-inspector-trigger",
      "data-surface": "panel",
      "data-open": isOpen ? "" : undefined,
      "data-closed": !isOpen ? "" : undefined,
      "data-disabled": dataDisabled,
      ...mergedButtonProps,
    },
  })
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
  const internalSetOpen = internalActions?.setOpen

  const handlePanelToggle = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      if (internalSetOpen !== undefined) {
        internalSetOpen(!inlineOpen, "trigger-press", event.nativeEvent)
        return
      }
      overlaySetOpen?.(!inlineOpen)
    },
    [inlineOpen, internalSetOpen, overlaySetOpen],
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
    const drawerHandle =
      handle !== undefined
        ? handle.getPrimitiveHandle("drawer", () =>
            DrawerPrimitive.createHandle(),
          )
        : undefined
    return (
      <DrawerTrigger
        ref={mergedTriggerRef}
        id={resolvedId}
        handle={drawerHandle}
        payload={payload}
        data-surface="drawer"
        data-edge={edge}
        {...props}
      />
    )
  }

  const sheetHandle =
    handle !== undefined
      ? handle.getPrimitiveHandle("sheet", () => DialogPrimitive.createHandle())
      : undefined
  return (
    <SheetTrigger
      ref={mergedTriggerRef}
      id={resolvedId}
      handle={sheetHandle}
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
  const warnedMissingNameRef = useRef(false)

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

  useEffect(() => {
    if (!isDevEnvironment() || !isOpen || warnedMissingNameRef.current) {
      return
    }

    const check = () => {
      if (warnedMissingNameRef.current) {
        return
      }
      const element = popupElementRef.current
      if (element === null) {
        return
      }
      if (!hasAccessibleDialogName(element)) {
        warnedMissingNameRef.current = true
        console.warn(
          "[shadcn-extended] ResponsiveInspector: Open panel `<aside>` is missing an accessible name. Render `<ResponsiveInspectorTitle>` or provide `aria-label` / `aria-labelledby` on `<ResponsiveInspectorContent>`.",
        )
      }
    }

    if (typeof requestAnimationFrame === "function") {
      const frameId = requestAnimationFrame(check)
      return () => {
        cancelAnimationFrame(frameId)
      }
    }

    check()
    return undefined
  }, [isOpen, popupElementRef])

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
            {CLOSE_ICON}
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

  const { resolveFinalFocus, triggerRef } = meta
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
      const fallback = resolveFinalFocus()
      if (typeof fallback === "function") {
        return fallback(interactionType)
      }
      if (typeof fallback === "boolean") {
        return fallback
      }
      if (
        fallback !== undefined &&
        fallback !== null &&
        "current" in fallback
      ) {
        return fallback.current
      }
      const triggerEl = triggerRef.current
      if (triggerEl !== null && triggerEl.isConnected) {
        return triggerEl
      }
      return true
    },
    [getFocusWasInsideOnClose, resolveFinalFocus, triggerRef],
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
      initialFocus ??
      panelMeta.drawerInitialFocus ??
      (isNonModal ? false : undefined)
    const effectiveFinalFocus =
      finalFocus ??
      panelMeta.drawerFinalFocus ??
      (isNonModal ? nonModalFinalFocus : undefined)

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
              {CLOSE_ICON}
              <span className="sr-only">Close</span>
            </DrawerClose>
          ) : null}
        </ResponsiveDrawerContentShell>
      </ResponsiveInspectorHasCloseButtonContext>
    )
  }

  const resolvedEdge = edge ?? "right"
  const effectiveInitialFocus =
    initialFocus ??
    panelMeta.sheetInitialFocus ??
    (isNonModal ? false : undefined)
  const effectiveFinalFocus =
    finalFocus ??
    panelMeta.sheetFinalFocus ??
    (isNonModal ? nonModalFinalFocus : undefined)

  return (
    <ResponsiveInspectorHasCloseButtonContext value={resolvedShowClose}>
      <ResponsiveSheetContentShell
        ref={mergedContentRef}
        edge={resolvedEdge}
        modal={overlayState.modal}
        showCloseButton={resolvedShowClose}
        closeIcon={CLOSE_ICON}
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
      <div
        data-slot="responsive-inspector-header"
        data-surface="panel"
        className={cn(
          "flex shrink-0 flex-col gap-0.5 p-4",
          hasCloseButton && "pe-12",
          className,
        )}
        {...props}
      >
        {children}
      </div>
    )
  }

  const clearanceChildren = hasCloseButton ? (
    <div className="flex flex-col gap-0.5 pe-8">{children}</div>
  ) : (
    children
  )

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
        className={cn("px-4 first:pt-4 last:pb-4", className)}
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
      className={cn("px-4 first:pt-4 last:pb-4", className)}
      {...props}
    />
  )
}

function ResponsiveInspectorFooter({
  className,
  ...props
}: ResponsiveInspectorFooterProps) {
  const { surface, edge } = useResponsiveInspectorSurface()
  const { registerFooter } = useResponsiveInspectorInternalActions()

  useIsomorphicLayoutEffect(() => {
    return registerFooter()
  }, [registerFooter])

  if (surface === "panel") {
    return (
      <div
        data-slot="responsive-inspector-footer"
        data-surface="panel"
        className={cn("mt-auto flex shrink-0 flex-col gap-2 p-4", className)}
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
  render,
  nativeButton,
  onClick,
  onKeyDown,
  disabled,
  type,
  tabIndex,
  className,
  style,
  children,
  ...props
}: ResponsiveInspectorCloseProps) {
  const { setOpen } = useResponsiveInspectorInternalActions()
  const isDisabled = Boolean(disabled)
  const isNonNativeButton = nativeButton === false
  const closeState: DialogPrimitive.Close.State = {
    disabled: isDisabled,
  }
  const resolvedStyle =
    typeof style === "function" ? style(closeState) : (style ?? undefined)
  const resolvedRender: useRender.RenderProp | undefined =
    typeof render === "function"
      ? (renderProps) => render(renderProps, closeState)
      : render

  const { htmlProps: buttonAccessibilityProps, dataDisabled } =
    buildPanelButtonProps({
      nativeButton,
      render,
      disabled,
      type,
      tabIndex,
    })

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (isDisabled) {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    if (invokeBaseUIEventHandler(onClick, event)) {
      return
    }
    setOpen(false, "close-press", event.nativeEvent)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (invokeBaseUIEventHandler(onKeyDown, event) || !isNonNativeButton) {
      return
    }
    handleNonNativeButtonKeyDown(event, isDisabled)
  }

  const mergedCloseProps = mergeProps<"button">(
    {
      ...buttonAccessibilityProps,
      className,
      style: resolvedStyle,
      onClick: handleClick,
      onKeyDown: handleKeyDown,
      children,
    },
    props,
  )

  return useRender({
    defaultTagName: "button",
    render: resolvedRender,
    props: {
      "data-slot": "responsive-inspector-close",
      "data-surface": "panel",
      "data-disabled": dataDisabled,
      ...mergedCloseProps,
    },
  })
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
