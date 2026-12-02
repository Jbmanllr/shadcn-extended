"use client"

import {
  useRef,
  type ComponentProps,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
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
  ResponsiveOverlayBody,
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
  type ResponsiveDrawerOptions,
  type ResponsiveSheetOptions,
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
  type ResponsiveModalProp,
  type ResponsiveOverlayInput,
} from "@/lib/responsive-engine"
import {
  useResponsiveOverlayHandleSnapshot,
  type ResponsiveOverlayHandle,
  type ResponsiveOverlayPayloadRenderFn,
} from "@/lib/responsive-overlay-handle"

export type ResponsiveDialogSurface = "dialog" | "drawer" | "sheet"

export type ResponsiveDialogChangeEventDetails =
  | DialogPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails

export type ResponsiveDialogDrawerProps = ResponsiveDrawerOptions

export type ResponsiveDialogSheetProps = ResponsiveSheetOptions

export interface ResponsiveDialogProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> {
  readonly responsive?:
    ResponsiveOverlayInput<"dialog", TBreakpoint> | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly modal?: ResponsiveModalProp<ResponsiveDialogSurface> | undefined
  readonly disablePointerDismissal?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: ResponsiveDialogChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<DialogPrimitive.Root.Actions | null> | undefined
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly drawerProps?: ResponsiveDialogDrawerProps | undefined
  readonly sheetProps?: ResponsiveDialogSheetProps | undefined
  readonly children?:
    ReactNode | ResponsiveOverlayPayloadRenderFn<Payload> | undefined
}

export type ResponsiveDialogTriggerState = DialogPrimitive.Trigger.State

export interface ResponsiveDialogTriggerProps<Payload = unknown> extends Omit<
  DialogPrimitive.Trigger.Props<Payload>,
  "handle"
> {
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
}

export type ResponsiveDialogContentState = Pick<
  DialogPrimitive.Popup.State,
  "open" | "transitionStatus"
>

export type ResponsiveDialogContentShowCloseButton =
  boolean | Partial<Record<"dialog" | "sheet", boolean>>

export interface ResponsiveDialogContentProps extends Omit<
  DialogPrimitive.Popup.Props,
  "className" | "render" | "style"
> {
  readonly showCloseButton?: ResponsiveDialogContentShowCloseButton | undefined
  readonly className?: string | undefined
  readonly innerClassName?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: ResponsiveDialogContentState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, ResponsiveDialogContentState>
    | undefined
}

export type ResponsiveDialogHeaderProps = ComponentProps<"div">

export type ResponsiveDialogBodyProps = ComponentProps<"div">

export interface ResponsiveDialogFooterProps extends ComponentProps<"div"> {
  readonly showCloseButton?: boolean | undefined
}

export type ResponsiveDialogTitleProps = DialogPrimitive.Title.Props

export type ResponsiveDialogDescriptionProps = DialogPrimitive.Description.Props

export type ResponsiveDialogCloseProps = DialogPrimitive.Close.Props

const DRAWER_UNSTRUCTURED_INNER_CLASS =
  "[&:not(:has([data-responsive-overlay-body]))]:gap-4 [&:not(:has([data-responsive-overlay-body]))>*:not([data-slot=drawer-header]):not([data-slot=drawer-footer])]:px-4 [&:not(:has([data-responsive-overlay-body]))>*:first-child:not([data-slot=drawer-header]):not([data-slot=drawer-footer])]:pt-4 [&:not(:has([data-responsive-overlay-body])):not(:has([data-slot=drawer-footer]))]:pb-4 data-[edge=bottom]:[&:not(:has([data-responsive-overlay-body])):not(:has([data-slot=drawer-footer]))]:pb-[calc(1rem+max(env(safe-area-inset-bottom,0px),var(--drawer-keyboard-inset,0px)))]"

const SHEET_UNSTRUCTURED_INNER_CLASS =
  "gap-4 [&:not(:has([data-responsive-overlay-body]))>*:not([data-slot=sheet-header]):not([data-slot=sheet-footer])]:px-4 [&:not(:has([data-responsive-overlay-body]))>*:first-child:not([data-slot=sheet-header]):not([data-slot=sheet-footer])]:pt-4 [&:not(:has([data-responsive-overlay-body])):not(:has([data-slot=sheet-footer]))]:pb-4 data-[edge=bottom]:[&:not(:has([data-responsive-overlay-body])):not(:has([data-slot=sheet-footer]))]:pb-[calc(1rem+env(safe-area-inset-bottom,0px))]"

function isResponsiveDialogSurface(
  value: string | null | undefined,
): value is ResponsiveDialogSurface {
  return value === "dialog" || value === "drawer" || value === "sheet"
}

function resolveContentShowCloseButton(
  showCloseButton: ResponsiveDialogContentShowCloseButton | undefined,
  surface: "dialog" | "sheet",
): boolean {
  if (showCloseButton === undefined) {
    return true
  }
  if (typeof showCloseButton === "boolean") {
    return showCloseButton
  }
  return showCloseButton[surface] ?? true
}

function ResponsiveDialog<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>({
  responsive,
  open,
  defaultOpen,
  modal,
  disablePointerDismissal,
  onOpenChange,
  onOpenChangeComplete,
  actionsRef,
  handle,
  triggerId,
  defaultTriggerId,
  drawerProps,
  sheetProps,
  children,
}: ResponsiveDialogProps<Payload, TBreakpoint>) {
  const primitiveHandleBridge = useOverlayPrimitiveHandleBridge<Payload>(handle)

  const controller = useResponsiveOverlayController<
    ResponsiveDialogSurface,
    ResponsiveDialogChangeEventDetails,
    Payload,
    TBreakpoint
  >({
    responsive,
    nativeSurface: "dialog",
    open,
    defaultOpen,
    onOpenChange,
    modal,
    defaultModal: true,
    handle,
    triggerId,
    drawerSnapPoints: drawerProps,
    componentName: "ResponsiveDialog",
    actionsRef,
    primitiveHandleAdapter: primitiveHandleBridge.adapter,
  })

  const { resolved } = controller
  const renderedChildren = controller.renderPayloadChildren(children)

  const dialogHandle =
    handle !== undefined && resolved.surface === "dialog"
      ? handle.getPrimitiveHandle("dialog", () =>
          DialogPrimitive.createHandle(),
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
    dialogHandle ?? drawerHandle ?? sheetHandle ?? null

  useSyncOverlayPrimitiveHandle(primitiveHandleBridge, activePrimitiveHandle)

  const drawerDisablePointerDismissal =
    drawerProps?.disablePointerDismissal ?? disablePointerDismissal
  const sheetDisablePointerDismissal =
    sheetProps?.disablePointerDismissal ?? disablePointerDismissal

  return (
    <ResponsiveOverlayProvider value={controller.contextValue}>
      {resolved.surface === "dialog" ? (
        <Dialog
          open={controller.open}
          modal={controller.modal}
          disablePointerDismissal={disablePointerDismissal}
          onOpenChange={controller.onOpenChange}
          onOpenChangeComplete={onOpenChangeComplete}
          actionsRef={controller.actionsRef}
          handle={dialogHandle}
          triggerId={controller.triggerId}
          defaultTriggerId={defaultTriggerId}
        >
          {renderedChildren}
        </Dialog>
      ) : resolved.surface === "drawer" ? (
        <Drawer
          open={controller.open}
          modal={controller.modal}
          swipeDirection={resolved.swipeDirection}
          showSwipeHandle={drawerProps?.showSwipeHandle}
          disablePointerDismissal={drawerDisablePointerDismissal}
          onOpenChange={controller.onOpenChange}
          onOpenChangeComplete={onOpenChangeComplete}
          actionsRef={controller.actionsRef}
          handle={drawerHandle}
          triggerId={controller.triggerId}
          defaultTriggerId={defaultTriggerId}
          {...controller.snapPointsProps}
        >
          {renderedChildren}
        </Drawer>
      ) : (
        <Sheet
          open={controller.open}
          modal={controller.modal}
          disablePointerDismissal={sheetDisablePointerDismissal}
          onOpenChange={controller.onOpenChange}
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

function ResponsiveDialogTrigger<Payload = unknown>({
  handle,
  id,
  payload,
  ref,
  ...props
}: ResponsiveDialogTriggerProps<Payload>) {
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
      "ResponsiveDialogTrigger must be used within a ResponsiveDialog or provided a handle prop.",
    )
  }

  const { surface, edge } = resolveOverlayTriggerSurface({
    isDetached,
    overlayContext,
    handleSnapshot,
    isSurface: isResponsiveDialogSurface,
    fallbackSurface: "dialog",
  })

  if (surface === "dialog") {
    const dialogHandle =
      handle !== undefined
        ? handle.getPrimitiveHandle("dialog", () =>
            DialogPrimitive.createHandle(),
          )
        : undefined
    return (
      <DialogTrigger
        ref={mergedTriggerRef}
        id={resolvedId}
        handle={dialogHandle}
        payload={payload}
        data-surface="dialog"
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

function ResponsiveDialogContent({
  showCloseButton,
  finalFocus,
  className,
  innerClassName,
  children,
  ref,
  ...props
}: ResponsiveDialogContentProps) {
  const { state, meta } = useResponsiveOverlay<ResponsiveDialogSurface>()
  const dialogPopupRef = useRef<HTMLDivElement | null>(null)
  const mergedDialogRef = useMergedRefs(dialogPopupRef, ref)

  useAccessibleDialogNameWarning({
    open: state.open && state.surface === "dialog",
    popupRef: dialogPopupRef,
    componentName: "ResponsiveDialog",
  })

  if (state.surface === "dialog") {
    return (
      <DialogContent
        ref={mergedDialogRef}
        data-surface="dialog"
        showCloseButton={resolveContentShowCloseButton(
          showCloseButton,
          "dialog",
        )}
        finalFocus={meta.resolveFinalFocus(finalFocus)}
        className={className}
        {...props}
      >
        {children}
      </DialogContent>
    )
  }

  if (state.surface === "drawer") {
    const edge = state.edge ?? "bottom"
    return (
      <ResponsiveDrawerContentShell
        ref={ref}
        edge={edge}
        innerDataSlot="responsive-dialog-inner"
        innerClassName={cn(DRAWER_UNSTRUCTURED_INNER_CLASS, innerClassName)}
        finalFocus={finalFocus}
        componentName="ResponsiveDialog"
        className={className}
        {...props}
      >
        {children}
      </ResponsiveDrawerContentShell>
    )
  }

  const edge = state.edge ?? "right"
  return (
    <ResponsiveSheetContentShell
      ref={ref}
      edge={toSheetSide(edge)}
      modal={state.modal}
      showCloseButton={resolveContentShowCloseButton(showCloseButton, "sheet")}
      innerDataSlot="responsive-dialog-inner"
      innerClassName={cn(SHEET_UNSTRUCTURED_INNER_CLASS, innerClassName)}
      finalFocus={finalFocus}
      componentName="ResponsiveDialog"
      className={className}
      {...props}
    >
      {children}
    </ResponsiveSheetContentShell>
  )
}

function ResponsiveDialogHeader(props: ResponsiveDialogHeaderProps) {
  const { state } = useResponsiveOverlay<ResponsiveDialogSurface>()

  if (state.surface === "dialog") {
    return <DialogHeader data-surface="dialog" {...props} />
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

function ResponsiveDialogBody({
  className,
  ...props
}: ResponsiveDialogBodyProps) {
  const { state } = useResponsiveOverlay<ResponsiveDialogSurface>()

  if (state.surface === "dialog") {
    return (
      <div
        data-slot="responsive-dialog-body"
        data-surface="dialog"
        className={cn("min-h-0 overflow-y-auto overscroll-contain", className)}
        {...props}
      />
    )
  }

  if (state.surface === "drawer") {
    return (
      <ResponsiveOverlayBody
        dataSlot="responsive-dialog-body"
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        className={cn("px-4 py-4", className)}
        {...props}
      />
    )
  }

  return (
    <ResponsiveOverlayBody
      dataSlot="responsive-dialog-body"
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      className={cn("px-4 first:pt-4 last:pb-4", className)}
      {...props}
    />
  )
}

function ResponsiveDialogFooter({
  showCloseButton = false,
  children,
  ...props
}: ResponsiveDialogFooterProps) {
  const { state } = useResponsiveOverlay<ResponsiveDialogSurface>()

  if (state.surface === "dialog") {
    return (
      <DialogFooter
        data-surface="dialog"
        showCloseButton={showCloseButton}
        {...props}
      >
        {children}
      </DialogFooter>
    )
  }

  if (state.surface === "drawer") {
    return (
      <DrawerFooter
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        {...props}
      >
        {children}
        {showCloseButton ? (
          <DrawerClose render={<Button variant="outline" />}>Close</DrawerClose>
        ) : null}
      </DrawerFooter>
    )
  }

  return (
    <SheetFooter
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      {...props}
    >
      {children}
      {showCloseButton ? (
        <SheetClose render={<Button variant="outline" />}>Close</SheetClose>
      ) : null}
    </SheetFooter>
  )
}

function ResponsiveDialogTitle(props: ResponsiveDialogTitleProps) {
  const { state } = useResponsiveOverlay<ResponsiveDialogSurface>()

  if (state.surface === "dialog") {
    return <DialogTitle data-surface="dialog" {...props} />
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

function ResponsiveDialogDescription(props: ResponsiveDialogDescriptionProps) {
  const { state } = useResponsiveOverlay<ResponsiveDialogSurface>()

  if (state.surface === "dialog") {
    return <DialogDescription data-surface="dialog" {...props} />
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

function ResponsiveDialogClose(props: ResponsiveDialogCloseProps) {
  const { state } = useResponsiveOverlay<ResponsiveDialogSurface>()

  if (state.surface === "dialog") {
    return <DialogClose data-surface="dialog" {...props} />
  }
  if (state.surface === "drawer") {
    return (
      <DrawerClose
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        {...props}
      />
    )
  }
  return (
    <SheetClose
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      {...props}
    />
  )
}

export {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogClose,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
  ResponsiveDialogTrigger,
}
