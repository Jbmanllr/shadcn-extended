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
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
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
  Drawer,
  DrawerClose,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  ResponsiveDrawerContentShell,
  ResponsiveOverlayProvider,
  ResponsiveSheetContentShell,
  resolveOverlayTriggerSurface,
  useAccessibleDialogNameWarning,
  useDetachedOverlayTrigger,
  useMergedRefs,
  useOptionalResponsiveOverlay,
  useOverlayPrimitiveHandleBridge,
  useResponsiveOverlay,
  useResponsiveOverlayController,
  useSyncOverlayPrimitiveHandle,
} from "@/components/ui/responsive-overlay"
import {
  Sheet,
  SheetClose,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import {
  toSheetSide,
  type Breakpoint,
  type ResponsiveInput,
} from "@/lib/responsive-engine"
import {
  useResponsiveOverlayHandleSnapshot,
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

const DRAWER_INNER_CLASS =
  "gap-4 [&>*:not([data-slot=drawer-header]):not([data-slot=drawer-footer])]:px-4 [&>*:first-child:not([data-slot=drawer-header]):not([data-slot=drawer-footer])]:pt-4 [&:not(:has([data-slot=drawer-footer]))]:pb-4 data-[edge=bottom]:[&:not(:has([data-slot=drawer-footer]))]:pb-[calc(1rem+max(env(safe-area-inset-bottom,0px),var(--drawer-keyboard-inset,0px)))]"

const SHEET_INNER_CLASS =
  "gap-4 [&>*:not([data-slot=sheet-header]):not([data-slot=sheet-footer])]:px-4 [&>*:first-child:not([data-slot=sheet-header]):not([data-slot=sheet-footer])]:pt-4 [&:not(:has([data-slot=sheet-footer]))]:pb-4 data-[edge=bottom]:[&:not(:has([data-slot=sheet-footer]))]:pb-[calc(1rem+env(safe-area-inset-bottom,0px))]"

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

  const drawerHandle =
    handle !== undefined && resolved.surface === "drawer"
      ? handle.getPrimitiveHandle("drawer", () =>
          DrawerPrimitive.createHandle(),
        )
      : undefined

  const sheetHandle =
    handle !== undefined && resolved.surface === "sheet"
      ? handle.getPrimitiveHandle("sheet", () => DialogPrimitive.createHandle())
      : undefined

  const activePrimitiveHandle =
    alertDialogHandle ?? drawerHandle ?? sheetHandle ?? null

  useSyncOverlayPrimitiveHandle(primitiveHandleBridge, activePrimitiveHandle)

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
      ) : resolved.surface === "drawer" ? (
        <Drawer
          open={controller.open}
          modal={true}
          swipeDirection={resolved.swipeDirection}
          showSwipeHandle={false}
          disablePointerDismissal={true}
          onOpenChange={guardedOnOpenChange}
          onOpenChangeComplete={onOpenChangeComplete}
          actionsRef={controller.actionsRef}
          handle={drawerHandle}
          triggerId={controller.triggerId}
          defaultTriggerId={defaultTriggerId}
        >
          {renderedChildren}
        </Drawer>
      ) : (
        <Sheet
          open={controller.open}
          modal={true}
          disablePointerDismissal={true}
          onOpenChange={guardedOnOpenChange}
          onOpenChangeComplete={onOpenChangeComplete}
          actionsRef={controller.actionsRef}
          handle={sheetHandle}
          triggerId={controller.triggerId}
          defaultTriggerId={defaultTriggerId}
        >
          {renderedChildren}
        </Sheet>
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
  const overlayContext = useOptionalResponsiveOverlay()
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
      "ResponsiveAlertDialogTrigger must be used within a ResponsiveAlertDialog or provided a handle prop.",
    )
  }

  const { surface, edge } = resolveOverlayTriggerSurface({
    isDetached,
    overlayContext,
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

function ResponsiveAlertDialogContent({
  size = "default",
  initialFocus,
  finalFocus,
  className,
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
    open: state.open && state.surface === "alert-dialog",
    popupRef,
    componentName: "ResponsiveAlertDialog",
  })

  if (state.surface === "alert-dialog") {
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

  if (state.surface === "drawer") {
    const edge = state.edge ?? "bottom"
    return (
      <ResponsiveDrawerContentShell
        ref={mergedPopupRef}
        edge={edge}
        innerDataSlot="responsive-alert-dialog-inner"
        innerClassName={DRAWER_INNER_CLASS}
        initialFocus={resolvedInitialFocus}
        finalFocus={finalFocus}
        componentName="ResponsiveAlertDialog"
        data-size={size}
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

  const edge = state.edge ?? "right"
  return (
    <ResponsiveSheetContentShell
      ref={mergedPopupRef}
      edge={toSheetSide(edge)}
      modal={true}
      showCloseButton={false}
      innerDataSlot="responsive-alert-dialog-inner"
      innerClassName={SHEET_INNER_CLASS}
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
  const { state } = useResponsiveOverlay<ResponsiveAlertDialogSurface>()

  if (state.surface === "alert-dialog") {
    return <AlertDialogHeader data-surface="alert-dialog" {...props} />
  }
  if (state.surface === "drawer") {
    return (
      <DrawerHeader
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        {...props}
      />
    )
  }
  return (
    <SheetHeader
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      {...props}
    />
  )
}

function ResponsiveAlertDialogFooter({
  className,
  ...props
}: ResponsiveAlertDialogFooterProps) {
  const { state } = useResponsiveOverlay<ResponsiveAlertDialogSurface>()

  if (state.surface === "alert-dialog") {
    return (
      <AlertDialogFooter
        data-surface="alert-dialog"
        className={className}
        {...props}
      />
    )
  }
  if (state.surface === "drawer") {
    return (
      <DrawerFooter
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        className={cn("flex-col-reverse", className)}
        {...props}
      />
    )
  }
  return (
    <SheetFooter
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      className={cn("flex-col-reverse", className)}
      {...props}
    />
  )
}

function ResponsiveAlertDialogMedia({
  className,
  ...props
}: ResponsiveAlertDialogMediaProps) {
  const { state } = useResponsiveOverlay<ResponsiveAlertDialogSurface>()

  if (state.surface === "drawer") {
    return (
      <AlertDialogMedia
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        className={cn(
          "group-data-[swipe-axis=y]/drawer-popup:mx-auto",
          className,
        )}
        {...props}
      />
    )
  }

  if (state.surface === "sheet") {
    return (
      <AlertDialogMedia
        data-surface="sheet"
        data-edge={state.edge ?? "right"}
        className={className}
        {...props}
      />
    )
  }

  return (
    <AlertDialogMedia
      data-surface="alert-dialog"
      className={className}
      {...props}
    />
  )
}

function ResponsiveAlertDialogTitle(props: ResponsiveAlertDialogTitleProps) {
  const { state } = useResponsiveOverlay<ResponsiveAlertDialogSurface>()

  if (state.surface === "alert-dialog") {
    return <AlertDialogTitle data-surface="alert-dialog" {...props} />
  }
  if (state.surface === "drawer") {
    return (
      <DrawerTitle
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        {...props}
      />
    )
  }
  return (
    <SheetTitle
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      {...props}
    />
  )
}

function ResponsiveAlertDialogDescription(
  props: ResponsiveAlertDialogDescriptionProps,
) {
  const { state } = useResponsiveOverlay<ResponsiveAlertDialogSurface>()

  if (state.surface === "alert-dialog") {
    return <AlertDialogDescription data-surface="alert-dialog" {...props} />
  }
  if (state.surface === "drawer") {
    return (
      <DrawerDescription
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        {...props}
      />
    )
  }
  return (
    <SheetDescription
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      {...props}
    />
  )
}

function ResponsiveAlertDialogAction({
  ref,
  ...props
}: ResponsiveAlertDialogActionProps) {
  const { state } = useResponsiveOverlay<ResponsiveAlertDialogSurface>()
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
  const edge =
    state.surface === "drawer"
      ? (state.edge ?? "bottom")
      : state.surface === "sheet"
        ? (state.edge ?? "right")
        : undefined

  return (
    <AlertDialogAction
      ref={mergedRef}
      data-surface={state.surface}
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
  const { state } = useResponsiveOverlay<ResponsiveAlertDialogSurface>()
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

  if (state.surface === "alert-dialog") {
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

  if (state.surface === "drawer") {
    return (
      <DrawerClose
        ref={mergedRef}
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        render={<Button variant={variant} size={size} />}
        className={className}
        {...props}
      />
    )
  }

  return (
    <SheetClose
      ref={mergedRef}
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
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
