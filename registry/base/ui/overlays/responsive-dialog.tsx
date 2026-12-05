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
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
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
  ResponsiveAdaptedOverlayClose,
  ResponsiveAdaptedOverlayDescription,
  ResponsiveAdaptedOverlayFooter,
  ResponsiveAdaptedOverlayHeader,
  ResponsiveAdaptedOverlayRoot,
  ResponsiveAdaptedOverlayTitle,
  ResponsiveAdaptedOverlayTrigger,
  ResponsiveDrawerContentShell,
  ResponsiveOverlayBody,
  ResponsiveOverlayProvider,
  ResponsiveSheetContentShell,
  resolveOverlayShowCloseButton,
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
  type ResponsiveDrawerOptions,
  type ResponsiveSheetOptions,
  type ResponsiveShowCloseButton,
} from "@/components/ui/responsive-overlay"
import type {
  Breakpoint,
  ResponsiveModalProp,
  ResponsiveOverlayInput,
} from "@/lib/responsive-engine"
import {
  useResponsiveOverlayHandleSurface,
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

export interface ResponsiveDialogContentProps extends Omit<
  DialogPrimitive.Popup.Props,
  "className" | "render" | "style"
> {
  readonly showCloseButton?:
    ResponsiveShowCloseButton<ResponsiveDialogSurface> | undefined
  readonly closeIcon?: ReactNode | undefined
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

const DIALOG_RTL_CLOSE_FLIP_CLASS =
  "rtl:[&>:where([data-slot=dialog-close].right-2)]:right-auto rtl:[&>:where([data-slot=dialog-close].right-2)]:left-2 rtl:[&>:where([data-slot=dialog-close].right-4)]:right-auto rtl:[&>:where([data-slot=dialog-close].right-4)]:left-4"

const DIALOG_CUSTOM_CLOSE_BUTTON_RENDER = (
  <Button variant="ghost" size="icon-sm" className="absolute top-2 end-2" />
)

function isResponsiveDialogSurface(
  value: string | null | undefined,
): value is ResponsiveDialogSurface {
  return value === "dialog" || value === "drawer" || value === "sheet"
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
    defaultTriggerId,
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

  const { drawerHandle, sheetHandle } = useOverlaySurfaceHandles({
    handle,
    bridge: primitiveHandleBridge,
    surface: resolved.surface,
    nativeHandle: dialogHandle,
  })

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
      ) : (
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
      "ResponsiveDialogTrigger must be used within a ResponsiveDialog or provided a handle prop.",
    )
  }

  const { surface, edge } = resolveOverlayTriggerSurface({
    isDetached,
    overlaySurface,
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

function ResponsiveDialogContent({
  showCloseButton,
  closeIcon,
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
    open: state.open && state.resolved.surface === "dialog",
    popupRef: dialogPopupRef,
    componentName: "ResponsiveDialog",
  })

  if (state.resolved.surface === "dialog") {
    const resolvedDialogShowClose = resolveOverlayShowCloseButton(
      showCloseButton,
      "dialog",
    )
    const hasCustomCloseControl = closeIcon !== undefined
    return (
      <DialogContent
        ref={mergedDialogRef}
        data-surface="dialog"
        showCloseButton={
          hasCustomCloseControl ? false : resolvedDialogShowClose
        }
        finalFocus={meta.resolveFinalFocus(finalFocus)}
        className={cn(
          "flex max-h-[calc(100dvh-2rem)] flex-col motion-reduce:transition-none motion-reduce:duration-0 motion-reduce:animate-none",
          !hasCustomCloseControl && DIALOG_RTL_CLOSE_FLIP_CLASS,
          className,
        )}
        {...props}
      >
        {children}
        {hasCustomCloseControl && resolvedDialogShowClose ? (
          <DialogClose render={DIALOG_CUSTOM_CLOSE_BUTTON_RENDER}>
            {closeIcon}
            <span className="sr-only">Close</span>
          </DialogClose>
        ) : null}
      </DialogContent>
    )
  }

  if (state.resolved.surface === "drawer") {
    return (
      <ResponsiveDrawerContentShell
        ref={ref}
        edge={state.resolved.edge}
        showCloseButton={resolveOverlayShowCloseButton(
          showCloseButton,
          "drawer",
        )}
        closeIcon={closeIcon}
        innerDataSlot="responsive-dialog-inner"
        padUnstructured
        innerClassName={innerClassName}
        finalFocus={finalFocus}
        componentName="ResponsiveDialog"
        className={className}
        {...props}
      >
        {children}
      </ResponsiveDrawerContentShell>
    )
  }

  return (
    <ResponsiveSheetContentShell
      ref={ref}
      edge={state.resolved.edge}
      modal={state.modal}
      showCloseButton={resolveOverlayShowCloseButton(showCloseButton, "sheet")}
      closeIcon={closeIcon}
      innerDataSlot="responsive-dialog-inner"
      padUnstructured
      innerClassName={cn("gap-4", innerClassName)}
      finalFocus={finalFocus}
      componentName="ResponsiveDialog"
      className={className}
      {...props}
    >
      {children}
    </ResponsiveSheetContentShell>
  )
}

function ResponsiveDialogHeader({
  className,
  ...props
}: ResponsiveDialogHeaderProps) {
  const { resolved } = useResponsiveOverlaySurface<ResponsiveDialogSurface>()

  if (resolved.surface === "dialog") {
    return (
      <DialogHeader
        data-surface="dialog"
        className={cn("shrink-0", className)}
        {...props}
      />
    )
  }
  return (
    <ResponsiveAdaptedOverlayHeader
      surface={resolved.surface}
      edge={resolved.edge}
      className={className}
      {...props}
    />
  )
}

function ResponsiveDialogBody({
  className,
  ...props
}: ResponsiveDialogBodyProps) {
  const { resolved } = useResponsiveOverlaySurface<ResponsiveDialogSurface>()

  if (resolved.surface === "dialog") {
    return (
      <div
        data-slot="responsive-dialog-body"
        data-surface="dialog"
        className={cn(
          "-mx-4 -my-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-1",
          className,
        )}
        {...props}
      />
    )
  }

  return (
    <ResponsiveOverlayBody
      dataSlot="responsive-dialog-body"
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

function ResponsiveDialogFooter({
  showCloseButton = false,
  className,
  children,
  ...props
}: ResponsiveDialogFooterProps) {
  const { resolved } = useResponsiveOverlaySurface<ResponsiveDialogSurface>()

  if (resolved.surface === "dialog") {
    return (
      <DialogFooter
        data-surface="dialog"
        showCloseButton={showCloseButton}
        className={cn("shrink-0", className)}
        {...props}
      >
        {children}
      </DialogFooter>
    )
  }

  return (
    <ResponsiveAdaptedOverlayFooter
      surface={resolved.surface}
      edge={resolved.edge}
      showCloseButton={showCloseButton}
      className={className}
      {...props}
    >
      {children}
    </ResponsiveAdaptedOverlayFooter>
  )
}

function ResponsiveDialogTitle({
  id,
  render,
  ref,
  ...props
}: ResponsiveDialogTitleProps) {
  const { resolved } = useResponsiveOverlaySurface<ResponsiveDialogSurface>()
  const syncedTitleProps = useSyncedOverlayTitleProps({ render, id, ref })

  if (resolved.surface === "dialog") {
    return (
      <DialogTitle data-surface="dialog" {...props} {...syncedTitleProps} />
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

function ResponsiveDialogDescription(props: ResponsiveDialogDescriptionProps) {
  const { resolved } = useResponsiveOverlaySurface<ResponsiveDialogSurface>()

  if (resolved.surface === "dialog") {
    return <DialogDescription data-surface="dialog" {...props} />
  }
  return (
    <ResponsiveAdaptedOverlayDescription
      surface={resolved.surface}
      edge={resolved.edge}
      {...props}
    />
  )
}

function ResponsiveDialogClose(props: ResponsiveDialogCloseProps) {
  const { resolved } = useResponsiveOverlaySurface<ResponsiveDialogSurface>()

  if (resolved.surface === "dialog") {
    return <DialogClose data-surface="dialog" {...props} />
  }
  return (
    <ResponsiveAdaptedOverlayClose
      surface={resolved.surface}
      edge={resolved.edge}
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
