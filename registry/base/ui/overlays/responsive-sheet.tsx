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
  resolveOverlayChildren,
  ResponsiveAdaptedOverlayClose,
  ResponsiveAdaptedOverlayContent,
  ResponsiveAdaptedOverlayDescription,
  ResponsiveAdaptedOverlayFooter,
  ResponsiveAdaptedOverlayHeader,
  ResponsiveAdaptedOverlayRoot,
  ResponsiveAdaptedOverlayTitle,
  ResponsiveAdaptedOverlayTrigger,
  ResponsiveOverlayBody,
  ResponsiveOverlayProvider,
  useResolvedOverlayTrigger,
  useResponsiveOverlaySurface,
  useUnanchoredOverlayController,
  type ResponsiveDrawerOptions,
  type ResponsiveSheetOptions,
  type ResponsiveShowCloseButton,
} from "@/components/ui/responsive-overlay"
import type {
  Breakpoint,
  ResponsiveInput,
  ResponsiveModalProp,
} from "@/lib/responsive-engine"
import type {
  ResponsiveOverlayHandle,
  ResponsiveOverlayPayloadRenderFn,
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
  readonly showCloseButton?:
    ResponsiveShowCloseButton<ResponsiveSheetSurface> | undefined
  readonly closeIcon?: ReactNode | undefined
  readonly className?: string | undefined
  readonly innerClassName?: string | undefined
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
  const { controller, drawerHandle, sheetHandle } =
    useUnanchoredOverlayController<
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
      defaultTriggerId,
      drawerSnapPoints: drawerProps,
      componentName: "ResponsiveSheet",
      actionsRef,
    })

  return (
    <ResponsiveOverlayProvider value={controller.contextValue}>
      <ResponsiveAdaptedOverlayRoot
        surface={controller.resolved.surface}
        controller={controller}
        showSwipeHandle={drawerProps?.showSwipeHandle}
        drawerDisablePointerDismissal={
          drawerProps?.disablePointerDismissal ?? disablePointerDismissal
        }
        sheetDisablePointerDismissal={
          sheetProps?.disablePointerDismissal ?? disablePointerDismissal
        }
        onOpenChangeComplete={onOpenChangeComplete}
        drawerHandle={drawerHandle}
        sheetHandle={sheetHandle}
        defaultTriggerId={defaultTriggerId}
      >
        {resolveOverlayChildren(children, controller.payload)}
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
  const { surface, edge, triggerId, triggerRef } = useResolvedOverlayTrigger<
    ResponsiveSheetSurface,
    Payload
  >({
    handle,
    id,
    payload,
    ref,
    isSurface: isResponsiveSheetSurface,
    fallbackSurface: "sheet",
    missingRootMessage:
      "ResponsiveSheetTrigger must be used within a ResponsiveSheet or provided a `handle`.",
  })

  return (
    <ResponsiveAdaptedOverlayTrigger
      surface={surface}
      edge={edge}
      id={triggerId}
      ref={triggerRef}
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
  innerClassName,
  ref,
  children,
  ...props
}: ResponsiveSheetContentProps) {
  const { resolved, modal } =
    useResponsiveOverlaySurface<ResponsiveSheetSurface>()

  return (
    <ResponsiveAdaptedOverlayContent
      surface={resolved.surface}
      edge={resolved.edge}
      modal={modal}
      ref={ref}
      showCloseButton={showCloseButton}
      closeIcon={closeIcon}
      innerDataSlot="responsive-sheet-inner"
      innerClassName={
        resolved.surface === "drawer"
          ? cn(
              "[:where(&:not(:has([data-responsive-overlay-body])))]:gap-4",
              innerClassName,
            )
          : innerClassName
      }
      componentName="ResponsiveSheet"
      className={className}
      {...props}
    >
      {children}
    </ResponsiveAdaptedOverlayContent>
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
      className={className}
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
      surface={resolved.surface}
      edge={resolved.edge}
      className={className}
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
      className={className}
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
