"use client"

import {
  type ComponentProps,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from "react"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { cn } from "cn"

import {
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
  ResponsiveOverlayProvider,
  ResponsiveSheetContentShell,
  resolveOverlayTriggerSurface,
  useDetachedOverlayTrigger,
  useOptionalResponsiveOverlayActions,
  useOptionalResponsiveOverlaySurface,
  useOverlayPrimitiveHandleBridge,
  useOverlaySurfaceHandles,
  useResponsiveOverlayController,
  useResponsiveOverlaySurface,
  type ResponsiveDrawerOptions,
  type ResponsiveSheetOptions,
} from "@/components/ui/responsive-overlay"
import type {
  Breakpoint,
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

  const { drawerHandle, sheetHandle } = useOverlaySurfaceHandles({
    handle,
    bridge: primitiveHandleBridge,
    surface: resolved.surface,
  })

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
  const overlaySurface = useOptionalResponsiveOverlaySurface()
  const overlayActions = useOptionalResponsiveOverlayActions()
  const handleSnapshot = useResponsiveOverlayHandleSnapshot(handle)
  const {
    triggerId: resolvedId,
    triggerRef: setTriggerRef,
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
      "ResponsiveSheetTrigger must be used within a ResponsiveSheet or provided a `handle`.",
    )
  }

  const { surface: activeSurface, edge: activeEdge } =
    resolveOverlayTriggerSurface({
      isDetached,
      overlaySurface,
      handleSnapshot,
      isSurface: isResponsiveSheetSurface,
      fallbackSurface: "sheet",
    })

  return (
    <ResponsiveAdaptedOverlayTrigger
      surface={activeSurface}
      edge={activeEdge}
      id={resolvedId}
      ref={setTriggerRef}
      handle={handle}
      payload={payload}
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
  const { resolved, modal } =
    useResponsiveOverlaySurface<ResponsiveSheetSurface>()

  if (resolved.surface === "drawer") {
    const showDrawerCloseButton = showCloseButton === true

    return (
      <ResponsiveDrawerContentShell
        ref={ref}
        edge={resolved.edge}
        innerDataSlot="responsive-sheet-inner"
        componentName="ResponsiveSheet"
        className={className}
        {...props}
      >
        {children}
        {showDrawerCloseButton ? (
          // Extra right offset on left-swipe drawers clears stock DrawerContent's right-edge swipe handle.
          <ResponsiveOverlayCloseButton
            surface="drawer"
            closeIcon={closeIcon}
            className="group-data-[swipe-direction=left]/drawer-popup:right-5"
          />
        ) : null}
      </ResponsiveDrawerContentShell>
    )
  }

  const showSheetCloseButton = showCloseButton ?? true

  return (
    <ResponsiveSheetContentShell
      ref={ref}
      edge={resolved.edge}
      modal={modal}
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
  const { resolved } = useResponsiveOverlaySurface<ResponsiveSheetSurface>()

  return (
    <ResponsiveAdaptedOverlayHeader
      surface={resolved.surface}
      edge={resolved.edge}
      className={
        resolved.surface === "sheet" ? cn("shrink-0", className) : className
      }
      {...props}
    />
  )
}

export function ResponsiveSheetTitle(props: ResponsiveSheetTitleProps) {
  const { resolved } = useResponsiveOverlaySurface<ResponsiveSheetSurface>()

  return (
    <ResponsiveAdaptedOverlayTitle
      surface={resolved.surface}
      edge={resolved.edge}
      {...props}
    />
  )
}

export function ResponsiveSheetDescription(
  props: ResponsiveSheetDescriptionProps,
) {
  const { resolved } = useResponsiveOverlaySurface<ResponsiveSheetSurface>()

  return (
    <ResponsiveAdaptedOverlayDescription
      surface={resolved.surface}
      edge={resolved.edge}
      {...props}
    />
  )
}

export function ResponsiveSheetBody({
  className,
  ...props
}: ResponsiveSheetBodyProps) {
  const { resolved } = useResponsiveOverlaySurface<ResponsiveSheetSurface>()

  return (
    <ResponsiveOverlayBody
      dataSlot="responsive-sheet-body"
      data-surface={resolved.surface}
      data-edge={resolved.edge}
      className={cn(
        resolved.surface === "drawer"
          ? "px-4 py-4"
          : "-my-1 px-4 py-1 first:mt-0 first:pt-4 last:mb-0 last:pb-4",
        className,
      )}
      {...props}
    />
  )
}

export function ResponsiveSheetFooter({
  className,
  ...props
}: ResponsiveSheetFooterProps) {
  const { resolved } = useResponsiveOverlaySurface<ResponsiveSheetSurface>()

  return (
    <ResponsiveAdaptedOverlayFooter
      surface={resolved.surface}
      edge={resolved.edge}
      className={
        resolved.surface === "sheet" ? cn("shrink-0", className) : className
      }
      {...props}
    />
  )
}

export function ResponsiveSheetClose(props: ResponsiveSheetCloseProps) {
  const { resolved } = useResponsiveOverlaySurface<ResponsiveSheetSurface>()

  return (
    <ResponsiveAdaptedOverlayClose
      surface={resolved.surface}
      edge={resolved.edge}
      {...props}
    />
  )
}
