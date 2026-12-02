"use client"

import {
  type ComponentProps,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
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
  getDrawerPrimitiveHandle,
  getSheetPrimitiveHandle,
  ResponsiveAdaptedOverlayRoot,
  ResponsiveDrawerContentShell,
  ResponsiveOverlayBody,
  ResponsiveOverlayProvider,
  ResponsiveSheetContentShell,
  resolveOverlayTriggerSurface,
  useDetachedOverlayTrigger,
  useOptionalResponsiveOverlay,
  useOverlayPrimitiveHandleBridge,
  useResponsiveOverlay,
  useResponsiveOverlayController,
  useSyncOverlayPrimitiveHandle,
  type ResponsiveDrawerOptions,
  type ResponsiveSheetOptions,
} from "@/components/ui/responsive-overlay"
import {
  SheetClose,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import type {
  Breakpoint,
  EdgeDirection,
  ResponsiveInput,
  ResponsiveModalProp,
} from "@/lib/responsive-engine"
import {
  useResponsiveOverlayHandleSnapshot,
  type ResponsiveOverlayHandle,
  type ResponsiveOverlayPayloadRenderFn,
} from "@/lib/responsive-overlay-handle"

export type ResponsiveSheetSurface = "sheet" | "drawer"

export type ResponsiveSheetChangeEventDetails =
  | DialogPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails

export type ResponsiveSheetPopupState = Pick<
  DialogPrimitive.Popup.State,
  "open" | "transitionStatus"
>

export type ResponsiveSheetPopupRenderProp =
  ReactElement | ComponentRenderFn<HTMLProps, ResponsiveSheetPopupState>

export type ResponsiveSheetDrawerProps = ResponsiveDrawerOptions

export type ResponsiveSheetSheetProps = ResponsiveSheetOptions

export interface ResponsiveSheetProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> {
  readonly responsive?:
    ResponsiveInput<ResponsiveSheetSurface, TBreakpoint> | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((open: boolean, eventDetails: ResponsiveSheetChangeEventDetails) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<DialogPrimitive.Root.Actions | null> | undefined
  readonly modal?: ResponsiveModalProp<ResponsiveSheetSurface> | undefined
  readonly disablePointerDismissal?: boolean | undefined
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly drawerProps?: ResponsiveSheetDrawerProps | undefined
  readonly sheetProps?: ResponsiveSheetSheetProps | undefined
  readonly children?:
    ReactNode | ResponsiveOverlayPayloadRenderFn<Payload> | undefined
}

export interface ResponsiveSheetTriggerProps<Payload = unknown> extends Omit<
  DialogPrimitive.Trigger.Props<Payload>,
  "handle"
> {
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
  readonly ref?: Ref<HTMLButtonElement> | undefined
}

export interface ResponsiveSheetContentProps extends Omit<
  DialogPrimitive.Popup.Props,
  "className" | "style" | "render"
> {
  readonly showCloseButton?: boolean | undefined
  readonly closeIcon?: ReactNode | undefined
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: ResponsiveSheetPopupState) => CSSProperties | undefined)
    | undefined
  readonly render?: ResponsiveSheetPopupRenderProp | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

export type ResponsiveSheetHeaderProps = ComponentProps<"div">
export type ResponsiveSheetTitleProps = DialogPrimitive.Title.Props
export type ResponsiveSheetDescriptionProps = DialogPrimitive.Description.Props
export type ResponsiveSheetBodyProps = ComponentProps<"div">
export type ResponsiveSheetFooterProps = ComponentProps<"div">
export type ResponsiveSheetCloseProps = DialogPrimitive.Close.Props

function isResponsiveSheetSurface(
  value: string | null | undefined,
): value is ResponsiveSheetSurface {
  return value === "sheet" || value === "drawer"
}

export function ResponsiveSheet<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>({
  responsive,
  open,
  defaultOpen,
  onOpenChange,
  onOpenChangeComplete,
  actionsRef,
  modal,
  disablePointerDismissal,
  handle,
  triggerId,
  defaultTriggerId,
  drawerProps,
  sheetProps,
  children,
}: ResponsiveSheetProps<Payload, TBreakpoint>) {
  const primitiveHandleBridge = useOverlayPrimitiveHandleBridge<Payload>(handle)

  const controller = useResponsiveOverlayController<
    ResponsiveSheetSurface,
    ResponsiveSheetChangeEventDetails,
    Payload,
    TBreakpoint
  >({
    responsive,
    nativeSurface: "sheet",
    open,
    defaultOpen,
    onOpenChange,
    modal,
    defaultModal: true,
    handle,
    triggerId,
    drawerSnapPoints: drawerProps,
    componentName: "ResponsiveSheet",
    actionsRef,
    primitiveHandleAdapter: primitiveHandleBridge.adapter,
  })

  const { resolved } = controller
  const renderedChildren = controller.renderPayloadChildren(children)

  const drawerHandle = getDrawerPrimitiveHandle(
    handle,
    resolved.surface === "drawer",
  )
  const sheetHandle = getSheetPrimitiveHandle(
    handle,
    resolved.surface === "sheet",
  )

  const activePrimitiveHandle = drawerHandle ?? sheetHandle ?? null

  useSyncOverlayPrimitiveHandle(primitiveHandleBridge, activePrimitiveHandle)

  const drawerDisablePointerDismissal =
    drawerProps?.disablePointerDismissal ?? disablePointerDismissal
  const sheetDisablePointerDismissal =
    sheetProps?.disablePointerDismissal ?? disablePointerDismissal

  return (
    <ResponsiveOverlayProvider value={controller.contextValue}>
      <ResponsiveAdaptedOverlayRoot
        surface={resolved.surface}
        open={controller.open}
        modal={controller.modal}
        swipeDirection={
          resolved.surface === "drawer" ? resolved.swipeDirection : undefined
        }
        showSwipeHandle={drawerProps?.showSwipeHandle}
        drawerDisablePointerDismissal={drawerDisablePointerDismissal}
        sheetDisablePointerDismissal={sheetDisablePointerDismissal}
        onOpenChange={controller.onOpenChange}
        onOpenChangeComplete={onOpenChangeComplete}
        actionsRef={controller.actionsRef}
        drawerHandle={drawerHandle}
        sheetHandle={sheetHandle}
        triggerId={controller.triggerId}
        defaultTriggerId={defaultTriggerId}
        snapPointsProps={controller.snapPointsProps}
      >
        {renderedChildren}
      </ResponsiveAdaptedOverlayRoot>
    </ResponsiveOverlayProvider>
  )
}

export function ResponsiveSheetTrigger<Payload = unknown>({
  handle,
  payload,
  id,
  ref,
  ...props
}: ResponsiveSheetTriggerProps<Payload>) {
  const overlayContext = useOptionalResponsiveOverlay()
  const handleSnapshot = useResponsiveOverlayHandleSnapshot(handle)
  const {
    triggerId: resolvedId,
    triggerRef: setTriggerRef,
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
      "ResponsiveSheetTrigger must be used within a ResponsiveSheet or provided a `handle`.",
    )
  }

  const { surface: activeSurface, edge: activeEdge } =
    resolveOverlayTriggerSurface({
      isDetached,
      overlayContext,
      handleSnapshot,
      isSurface: isResponsiveSheetSurface,
      fallbackSurface: "sheet",
    })

  if (activeSurface === "drawer") {
    return (
      <DrawerTrigger
        id={resolvedId}
        ref={setTriggerRef}
        handle={getDrawerPrimitiveHandle(handle, true)}
        payload={payload}
        data-surface="drawer"
        data-edge={activeEdge}
        {...props}
      />
    )
  }

  return (
    <SheetTrigger
      id={resolvedId}
      ref={setTriggerRef}
      handle={getSheetPrimitiveHandle(handle, true)}
      payload={payload}
      data-surface="sheet"
      data-edge={activeEdge}
      {...props}
    />
  )
}

export function ResponsiveSheetContent({
  showCloseButton,
  closeIcon,
  className,
  ref,
  children,
  ...props
}: ResponsiveSheetContentProps) {
  const { state } = useResponsiveOverlay<ResponsiveSheetSurface>()

  if (state.surface === "drawer") {
    const edge = state.edge ?? "bottom"
    const showDrawerCloseButton = showCloseButton === true

    return (
      <ResponsiveDrawerContentShell
        ref={ref}
        edge={edge}
        innerDataSlot="responsive-sheet-inner"
        innerClassName="gap-4"
        componentName="ResponsiveSheet"
        className={className}
        {...props}
      >
        {children}
        {showDrawerCloseButton ? (
          <DrawerClose
            render={
              // Extra right offset on left-swipe drawers clears stock DrawerContent's right-edge swipe handle.
              <Button
                variant="ghost"
                size="icon-sm"
                className="absolute top-3 right-3 group-data-[swipe-direction=left]/drawer-popup:right-5"
              />
            }
          >
            {closeIcon ?? DEFAULT_OVERLAY_CLOSE_ICON}
            <span className="sr-only">Close</span>
          </DrawerClose>
        ) : null}
      </ResponsiveDrawerContentShell>
    )
  }

  const edge = state.edge ?? "right"
  const showSheetCloseButton = showCloseButton ?? true

  return (
    <ResponsiveSheetContentShell
      ref={ref}
      edge={edge}
      modal={state.modal}
      showCloseButton={showSheetCloseButton}
      closeIcon={closeIcon}
      innerDataSlot="responsive-sheet-inner"
      innerClassName="gap-4"
      componentName="ResponsiveSheet"
      className={className}
      {...props}
    >
      {children}
    </ResponsiveSheetContentShell>
  )
}

export function ResponsiveSheetHeader({
  className,
  ...props
}: ResponsiveSheetHeaderProps) {
  const { state } = useResponsiveOverlay<ResponsiveSheetSurface>()

  if (state.surface === "drawer") {
    return (
      <DrawerHeader
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        className={className}
        {...props}
      />
    )
  }

  return (
    <SheetHeader
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      className={cn("shrink-0", className)}
      {...props}
    />
  )
}

export function ResponsiveSheetTitle(props: ResponsiveSheetTitleProps) {
  const { state } = useResponsiveOverlay<ResponsiveSheetSurface>()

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

export function ResponsiveSheetDescription(
  props: ResponsiveSheetDescriptionProps,
) {
  const { state } = useResponsiveOverlay<ResponsiveSheetSurface>()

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

export function ResponsiveSheetBody({
  className,
  ...props
}: ResponsiveSheetBodyProps) {
  const { state } = useResponsiveOverlay<ResponsiveSheetSurface>()
  const edge: EdgeDirection =
    state.edge ?? (state.surface === "drawer" ? "bottom" : "right")

  return (
    <ResponsiveOverlayBody
      dataSlot="responsive-sheet-body"
      data-surface={state.surface}
      data-edge={edge}
      className={cn("-my-1 px-4 py-1", className)}
      {...props}
    />
  )
}

export function ResponsiveSheetFooter({
  className,
  ...props
}: ResponsiveSheetFooterProps) {
  const { state } = useResponsiveOverlay<ResponsiveSheetSurface>()

  if (state.surface === "drawer") {
    return (
      <DrawerFooter
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        className={className}
        {...props}
      />
    )
  }

  return (
    <SheetFooter
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      className={cn("shrink-0", className)}
      {...props}
    />
  )
}

export function ResponsiveSheetClose(props: ResponsiveSheetCloseProps) {
  const { state } = useResponsiveOverlay<ResponsiveSheetSurface>()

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
