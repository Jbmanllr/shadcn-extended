"use client"

import {
  createContext,
  use,
  useCallback,
  useMemo,
  useRef,
  type ComponentProps,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from "react"
import { AlertDialog as AlertDialogPrimitive } from "@base-ui/react/alert-dialog"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { cn } from "cn"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  ResponsiveAdaptedOverlayClose,
  ResponsiveAdaptedOverlayDescription,
  ResponsiveAdaptedOverlayFooter,
  ResponsiveAdaptedOverlayHeader,
  ResponsiveAdaptedOverlayRoot,
  ResponsiveAdaptedOverlayTitle,
  ResponsiveAdaptedOverlayTrigger,
  ResponsiveDrawerContentShell,
  ResponsiveOverlayProvider,
  ResponsiveSheetContentShell,
  resolveOverlayTriggerSurface,
  useAccessibleDialogNameWarning,
  useDetachedOverlayTrigger,
  useMergedRefs,
  useOptionalResponsiveOverlayActions,
  useOptionalResponsiveOverlaySurface,
  useOverlayPrimitiveHandleBridge,
  useOverlaySurfaceHandles,
  useResponsiveOverlay,
  useResponsiveOverlayController,
  useResponsiveOverlaySurface,
  useSyncedOverlayTitleProps,
} from "@/components/ui/responsive-overlay"
import type { Breakpoint, ResponsiveInput } from "@/lib/responsive-engine"
import {
  useResponsiveOverlayHandleSurface,
  type ResponsiveOverlayHandle,
  type ResponsiveOverlayPayloadRenderFn,
} from "@/lib/responsive-overlay-handle"

export type ResponsiveAlertDialogSurface = "alert-dialog" | "drawer" | "sheet"

export type ResponsiveAlertDialogChangeEventDetails =
  | AlertDialogPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails

export interface ResponsiveAlertDialogProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> {
  readonly responsive?:
    ResponsiveInput<ResponsiveAlertDialogSurface, TBreakpoint> | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: ResponsiveAlertDialogChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<AlertDialogPrimitive.Root.Actions | null> | undefined
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly children?:
    ReactNode | ResponsiveOverlayPayloadRenderFn<Payload> | undefined
}

export type ResponsiveAlertDialogTriggerState =
  AlertDialogPrimitive.Trigger.State

export interface ResponsiveAlertDialogTriggerProps<
  Payload = unknown,
> extends Omit<AlertDialogPrimitive.Trigger.Props<Payload>, "handle"> {
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
}

export type ResponsiveAlertDialogContentState = Pick<
  AlertDialogPrimitive.Popup.State,
  "open" | "transitionStatus"
>

export type ResponsiveAlertDialogContentSize = "default" | "sm"

export interface ResponsiveAlertDialogContentProps extends Omit<
  AlertDialogPrimitive.Popup.Props,
  "className" | "render" | "style"
> {
  readonly size?: ResponsiveAlertDialogContentSize | undefined
  readonly className?: string | undefined
  readonly innerClassName?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: ResponsiveAlertDialogContentState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, ResponsiveAlertDialogContentState>
    | undefined
}

export type ResponsiveAlertDialogHeaderProps = ComponentProps<"div">

export type ResponsiveAlertDialogFooterProps = ComponentProps<"div">

export type ResponsiveAlertDialogMediaProps = ComponentProps<"div">

export type ResponsiveAlertDialogTitleProps = AlertDialogPrimitive.Title.Props

export type ResponsiveAlertDialogDescriptionProps =
  AlertDialogPrimitive.Description.Props

export type ResponsiveAlertDialogActionProps = ComponentProps<typeof Button>

export type ResponsiveAlertDialogCancelProps =
  AlertDialogPrimitive.Close.Props &
    Pick<ComponentProps<typeof Button>, "variant" | "size">

interface AlertDialogFocusContextValue {
  readonly setCancelElement: (
    node: HTMLElement | null,
    previous: HTMLElement | null,
  ) => void
  readonly setActionElement: (
    node: HTMLElement | null,
    previous: HTMLElement | null,
  ) => void
}

const AlertDialogFocusContext =
  createContext<AlertDialogFocusContextValue | null>(null)

function isResponsiveAlertDialogSurface(
  value: string | null | undefined,
): value is ResponsiveAlertDialogSurface {
  return value === "alert-dialog" || value === "drawer" || value === "sheet"
}

function isBlockedDismissReason(
  surface: ResponsiveAlertDialogSurface,
  reason: string,
): boolean {
  if (reason === "outside-press" || reason === "focus-out") {
    return true
  }
  return surface === "drawer" && reason === "swipe"
}

function isFocusableTarget(
  element: HTMLElement | null,
): element is HTMLElement {
  if (element === null || !element.isConnected) {
    return false
  }
  if (element.hasAttribute("disabled")) {
    return false
  }
  return element.getAttribute("aria-disabled") !== "true"
}

function ResponsiveAlertDialog<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>({
  responsive,
  open,
  defaultOpen,
  onOpenChange,
  onOpenChangeComplete,
  actionsRef,
  handle,
  triggerId,
  defaultTriggerId,
  children,
}: ResponsiveAlertDialogProps<Payload, TBreakpoint>) {
  const primitiveHandleBridge = useOverlayPrimitiveHandleBridge<Payload>(handle)

  const controller = useResponsiveOverlayController<
    ResponsiveAlertDialogSurface,
    ResponsiveAlertDialogChangeEventDetails,
    Payload,
    TBreakpoint
  >({
    responsive,
    nativeSurface: "alert-dialog",
    open,
    defaultOpen,
    onOpenChange,
    modal: true,
    defaultModal: true,
    handle,
    triggerId,
    defaultTriggerId,
    componentName: "ResponsiveAlertDialog",
    actionsRef,
    primitiveHandleAdapter: primitiveHandleBridge.adapter,
  })

  const { resolved, onOpenChange: controllerOnOpenChange } = controller
  const renderedChildren = controller.renderPayloadChildren(children)

  const alertDialogHandle =
    handle !== undefined && resolved.surface === "alert-dialog"
      ? handle.getPrimitiveHandle("alert-dialog", () =>
          AlertDialogPrimitive.createHandle(),
        )
      : undefined

  const { drawerHandle, sheetHandle } = useOverlaySurfaceHandles({
    handle,
    bridge: primitiveHandleBridge,
    surface: resolved.surface,
    nativeHandle: alertDialogHandle,
  })

  const guardedOnOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: ResponsiveAlertDialogChangeEventDetails,
    ) => {
      if (
        !nextOpen &&
        isBlockedDismissReason(resolved.surface, eventDetails.reason)
      ) {
        eventDetails.cancel()
        return
      }
      controllerOnOpenChange(nextOpen, eventDetails)
    },
    [controllerOnOpenChange, resolved.surface],
  )

  return (
    <ResponsiveOverlayProvider value={controller.contextValue}>
      {resolved.surface === "alert-dialog" ? (
        <AlertDialog
          open={controller.open}
          onOpenChange={guardedOnOpenChange}
          onOpenChangeComplete={onOpenChangeComplete}
          actionsRef={controller.actionsRef}
          handle={alertDialogHandle}
          triggerId={controller.triggerId}
          defaultTriggerId={defaultTriggerId}
        >
          {renderedChildren}
        </AlertDialog>
      ) : (
        <ResponsiveAdaptedOverlayRoot
          surface={resolved.surface}
          open={controller.open}
          modal={true}
          swipeDirection={
            resolved.surface === "drawer" ? resolved.swipeDirection : undefined
          }
          showSwipeHandle={false}
          drawerDisablePointerDismissal={true}
          sheetDisablePointerDismissal={true}
          onOpenChange={guardedOnOpenChange}
          onOpenChangeComplete={onOpenChangeComplete}
          actionsRef={controller.actionsRef}
          drawerHandle={drawerHandle}
          sheetHandle={sheetHandle}
          triggerId={controller.triggerId}
          defaultTriggerId={defaultTriggerId}
        >
          {renderedChildren}
        </ResponsiveAdaptedOverlayRoot>
      )}
    </ResponsiveOverlayProvider>
  )
}

function ResponsiveAlertDialogTrigger<Payload = unknown>({
  handle,
  id,
  payload,
  ref,
  ...props
}: ResponsiveAlertDialogTriggerProps<Payload>) {
  const overlaySurface = useOptionalResponsiveOverlaySurface()
  const overlayActions = useOptionalResponsiveOverlayActions()
  const handleSnapshot = useResponsiveOverlayHandleSurface(handle)
  const {
    triggerId: resolvedId,
    triggerRef: mergedTriggerRef,
    isDetached,
  } = useDetachedOverlayTrigger<Payload, HTMLButtonElement>({
    handle,
    id,
    payload,
    overlayActions,
    userRef: ref,
  })

  if (overlaySurface === null && handle === undefined) {
    throw new Error(
      "ResponsiveAlertDialogTrigger must be used within a ResponsiveAlertDialog or provided a handle prop.",
    )
  }

  const { surface, edge } = resolveOverlayTriggerSurface({
    isDetached,
    overlaySurface,
    handleSnapshot,
    isSurface: isResponsiveAlertDialogSurface,
    fallbackSurface: "alert-dialog",
  })

  if (surface === "alert-dialog") {
    const alertDialogHandle =
      handle !== undefined
        ? handle.getPrimitiveHandle("alert-dialog", () =>
            AlertDialogPrimitive.createHandle(),
          )
        : undefined
    return (
      <AlertDialogTrigger
        ref={mergedTriggerRef}
        id={resolvedId}
        handle={alertDialogHandle}
        payload={payload}
        data-surface="alert-dialog"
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

function ResponsiveAlertDialogContent({
  size = "default",
  initialFocus,
  finalFocus,
  className,
  innerClassName,
  children,
  ref,
  ...props
}: ResponsiveAlertDialogContentProps) {
  const { state, meta } = useResponsiveOverlay<ResponsiveAlertDialogSurface>()
  const popupRef = useRef<HTMLDivElement | null>(null)
  const mergedPopupRef = useMergedRefs(popupRef, ref)
  const cancelRef = useRef<HTMLElement | null>(null)
  const actionRef = useRef<HTMLElement | null>(null)

  const setCancelElement = useCallback(
    (node: HTMLElement | null, previous: HTMLElement | null) => {
      if (node !== null) {
        cancelRef.current = node
      } else if (cancelRef.current === previous) {
        cancelRef.current = null
      }
    },
    [],
  )

  const setActionElement = useCallback(
    (node: HTMLElement | null, previous: HTMLElement | null) => {
      if (node !== null) {
        actionRef.current = node
      } else if (actionRef.current === previous) {
        actionRef.current = null
      }
    },
    [],
  )

  const focusContextValue = useMemo<AlertDialogFocusContextValue>(
    () => ({ setCancelElement, setActionElement }),
    [setActionElement, setCancelElement],
  )

  const defaultInitialFocus = useCallback((openType: string) => {
    if (openType === "touch") {
      return popupRef.current ?? true
    }
    if (isFocusableTarget(cancelRef.current)) {
      return cancelRef.current
    }
    if (isFocusableTarget(actionRef.current)) {
      return actionRef.current
    }
    return true
  }, [])

  const resolvedInitialFocus = initialFocus ?? defaultInitialFocus

  useAccessibleDialogNameWarning({
    open: state.open && state.resolved.surface === "alert-dialog",
    popupRef,
    componentName: "ResponsiveAlertDialog",
  })

  if (state.resolved.surface === "alert-dialog") {
    return (
      <AlertDialogContent
        ref={mergedPopupRef}
        size={size}
        data-surface="alert-dialog"
        initialFocus={resolvedInitialFocus}
        finalFocus={meta.resolveFinalFocus(finalFocus)}
        className={className}
        {...props}
      >
        <AlertDialogFocusContext value={focusContextValue}>
          {children}
        </AlertDialogFocusContext>
      </AlertDialogContent>
    )
  }

  if (state.resolved.surface === "drawer") {
    return (
      <ResponsiveDrawerContentShell
        ref={mergedPopupRef}
        edge={state.resolved.edge}
        innerDataSlot="responsive-alert-dialog-inner"
        padUnstructured
        innerClassName={innerClassName}
        initialFocus={resolvedInitialFocus}
        finalFocus={finalFocus}
        componentName="ResponsiveAlertDialog"
        data-size={size}
        // Suppress Base UI Drawer swipe gestures; post-spread role enforces alertdialog semantics.
        data-base-ui-swipe-ignore=""
        className={cn("group/alert-dialog-content", className)}
        {...props}
        role="alertdialog"
      >
        <AlertDialogFocusContext value={focusContextValue}>
          {children}
        </AlertDialogFocusContext>
      </ResponsiveDrawerContentShell>
    )
  }

  return (
    <ResponsiveSheetContentShell
      ref={mergedPopupRef}
      edge={state.resolved.edge}
      modal={true}
      showCloseButton={false}
      innerDataSlot="responsive-alert-dialog-inner"
      padUnstructured
      innerClassName={innerClassName}
      data-size={size}
      initialFocus={resolvedInitialFocus}
      finalFocus={finalFocus}
      componentName="ResponsiveAlertDialog"
      className={cn("group/alert-dialog-content", className)}
      {...props}
      role="alertdialog"
    >
      <AlertDialogFocusContext value={focusContextValue}>
        {children}
      </AlertDialogFocusContext>
    </ResponsiveSheetContentShell>
  )
}

function ResponsiveAlertDialogHeader(props: ResponsiveAlertDialogHeaderProps) {
  const { resolved } =
    useResponsiveOverlaySurface<ResponsiveAlertDialogSurface>()

  if (resolved.surface === "alert-dialog") {
    return <AlertDialogHeader data-surface="alert-dialog" {...props} />
  }
  return (
    <ResponsiveAdaptedOverlayHeader
      surface={resolved.surface}
      edge={resolved.edge}
      {...props}
    />
  )
}

function ResponsiveAlertDialogFooter({
  className,
  ...props
}: ResponsiveAlertDialogFooterProps) {
  const { resolved } =
    useResponsiveOverlaySurface<ResponsiveAlertDialogSurface>()

  if (resolved.surface === "alert-dialog") {
    return (
      <AlertDialogFooter
        data-surface="alert-dialog"
        className={className}
        {...props}
      />
    )
  }
  return (
    <ResponsiveAdaptedOverlayFooter
      surface={resolved.surface}
      edge={resolved.edge}
      className={cn("flex-col-reverse", className)}
      {...props}
    />
  )
}

function ResponsiveAlertDialogMedia({
  className,
  ...props
}: ResponsiveAlertDialogMediaProps) {
  const { resolved } =
    useResponsiveOverlaySurface<ResponsiveAlertDialogSurface>()
  const edge = resolved.surface === "alert-dialog" ? undefined : resolved.edge

  return (
    <AlertDialogMedia
      data-surface={resolved.surface}
      data-edge={edge}
      className={cn(
        resolved.surface === "drawer" &&
          "group-data-[swipe-axis=y]/drawer-popup:mx-auto",
        className,
      )}
      {...props}
    />
  )
}

function ResponsiveAlertDialogTitle({
  id,
  render,
  ref,
  ...props
}: ResponsiveAlertDialogTitleProps) {
  const { resolved } =
    useResponsiveOverlaySurface<ResponsiveAlertDialogSurface>()
  const syncedTitleProps = useSyncedOverlayTitleProps({ render, id, ref })

  if (resolved.surface === "alert-dialog") {
    return (
      <AlertDialogTitle
        data-surface="alert-dialog"
        {...props}
        {...syncedTitleProps}
      />
    )
  }
  return (
    <ResponsiveAdaptedOverlayTitle
      surface={resolved.surface}
      edge={resolved.edge}
      id={id}
      render={render}
      ref={ref}
      {...props}
    />
  )
}

function ResponsiveAlertDialogDescription(
  props: ResponsiveAlertDialogDescriptionProps,
) {
  const { resolved } =
    useResponsiveOverlaySurface<ResponsiveAlertDialogSurface>()

  if (resolved.surface === "alert-dialog") {
    return <AlertDialogDescription data-surface="alert-dialog" {...props} />
  }
  return (
    <ResponsiveAdaptedOverlayDescription
      surface={resolved.surface}
      edge={resolved.edge}
      {...props}
    />
  )
}

function ResponsiveAlertDialogAction({
  ref,
  ...props
}: ResponsiveAlertDialogActionProps) {
  const { resolved } =
    useResponsiveOverlaySurface<ResponsiveAlertDialogSurface>()
  const focusContext = use(AlertDialogFocusContext)
  const nodeRef = useRef<HTMLElement | null>(null)

  const attachActionRef = useCallback(
    (node: HTMLElement | null) => {
      focusContext?.setActionElement(node, nodeRef.current)
      nodeRef.current = node
    },
    [focusContext],
  )

  const mergedRef = useMergedRefs(attachActionRef, ref)
  const edge = resolved.surface === "alert-dialog" ? undefined : resolved.edge

  return (
    <AlertDialogAction
      ref={mergedRef}
      data-surface={resolved.surface}
      data-edge={edge}
      {...props}
    />
  )
}

function ResponsiveAlertDialogCancel({
  variant = "outline",
  size = "default",
  className,
  ref,
  ...props
}: ResponsiveAlertDialogCancelProps) {
  const { resolved } =
    useResponsiveOverlaySurface<ResponsiveAlertDialogSurface>()
  const focusContext = use(AlertDialogFocusContext)
  const nodeRef = useRef<HTMLElement | null>(null)

  const attachCancelRef = useCallback(
    (node: HTMLElement | null) => {
      focusContext?.setCancelElement(node, nodeRef.current)
      nodeRef.current = node
    },
    [focusContext],
  )

  const mergedRef = useMergedRefs(attachCancelRef, ref)

  if (resolved.surface === "alert-dialog") {
    return (
      <AlertDialogCancel
        ref={mergedRef}
        data-surface="alert-dialog"
        variant={variant}
        size={size}
        className={className}
        {...props}
      />
    )
  }

  return (
    <ResponsiveAdaptedOverlayClose
      surface={resolved.surface}
      edge={resolved.edge}
      ref={mergedRef}
      render={<Button variant={variant} size={size} />}
      className={className}
      {...props}
    />
  )
}

export {
  ResponsiveAlertDialog,
  ResponsiveAlertDialogAction,
  ResponsiveAlertDialogCancel,
  ResponsiveAlertDialogContent,
  ResponsiveAlertDialogDescription,
  ResponsiveAlertDialogFooter,
  ResponsiveAlertDialogHeader,
  ResponsiveAlertDialogMedia,
  ResponsiveAlertDialogTitle,
  ResponsiveAlertDialogTrigger,
}
