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

export type SysthemeSheetSurface = "sheet" | "drawer"

export type SysthemeSheetChangeEventDetails =
  | DialogPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails

export type SysthemeSheetPopupState = Pick<
  DialogPrimitive.Popup.State,
  "open" | "transitionStatus"
>

export type SysthemeSheetPopupRenderProp =
  ReactElement | ComponentRenderFn<HTMLProps, SysthemeSheetPopupState>

export type SysthemeSheetDrawerProps = ResponsiveDrawerOptions

export type SysthemeSheetSheetProps = ResponsiveSheetOptions

export interface SysthemeSheetProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> {
  readonly responsive?:
    ResponsiveInput<SysthemeSheetSurface, TBreakpoint> | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((open: boolean, eventDetails: SysthemeSheetChangeEventDetails) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<DialogPrimitive.Root.Actions | null> | undefined
  readonly modal?: ResponsiveModalProp<SysthemeSheetSurface> | undefined
  readonly disablePointerDismissal?: boolean | undefined
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  /** Options applied exclusively when resolved to the `"drawer"` **Surface**. */
  readonly drawerProps?: SysthemeSheetDrawerProps | undefined
  /** Options applied exclusively when resolved to the `"sheet"` **Surface**. */
  readonly sheetProps?: SysthemeSheetSheetProps | undefined
  readonly children?:
    ReactNode | ResponsiveOverlayPayloadRenderFn<Payload> | undefined
}

export interface SysthemeSheetTriggerProps<Payload = unknown> extends Omit<
  DialogPrimitive.Trigger.Props<Payload>,
  "handle"
> {
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
}

export interface SysthemeSheetContentProps extends Omit<
  DialogPrimitive.Popup.Props,
  "className" | "style" | "render"
> {
  /**
   * Controls corner close-button visibility per **Surface** (`true` on `"sheet"`,
   * `false` on `"drawer"` by default).
   */
  readonly showCloseButton?:
    ResponsiveShowCloseButton<SysthemeSheetSurface> | undefined
  /** Custom icon rendered inside the corner close button on `"sheet"` and `"drawer"`. */
  readonly closeIcon?: ReactNode | undefined
  /**
   * String-only CSS classes forwarded to unmodified stock `SheetContent` or
   * `DrawerContent` (ADR-0002; function-form `className` is intentionally
   * omitted to avoid forking host primitives).
   */
  readonly className?: string | undefined
  /**
   * CSS classes applied to the adapted inner layout shell
   * (`[data-slot="systheme-sheet-inner"]`) on `"sheet"` and `"drawer"`.
   */
  readonly innerClassName?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: SysthemeSheetPopupState) => CSSProperties | undefined)
    | undefined
  readonly render?: SysthemeSheetPopupRenderProp | undefined
}

export type SysthemeSheetHeaderProps = ComponentProps<"div">
export type SysthemeSheetTitleProps = DialogPrimitive.Title.Props
export type SysthemeSheetDescriptionProps = DialogPrimitive.Description.Props
export type SysthemeSheetBodyProps = ComponentProps<"div">
export interface SysthemeSheetFooterProps extends ComponentProps<"div"> {
  /**
   * Renders a built-in `"Close"` action button with `>= 44×44 px` coarse-pointer
   * touch-target sizing on both `"sheet"` and `"drawer"`. Defaults to `false`.
   */
  readonly showCloseButton?: boolean | undefined
}
export type SysthemeSheetCloseProps = DialogPrimitive.Close.Props

function isResponsiveSheetSurface(
  value: string | null | undefined,
): value is SysthemeSheetSurface {
  return value === "sheet" || value === "drawer"
}

export function SysthemeSheet<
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
}: SysthemeSheetProps<Payload, TBreakpoint>) {
  const { controller, drawerHandle, sheetHandle } =
    useUnanchoredOverlayController<
      SysthemeSheetSurface,
      SysthemeSheetChangeEventDetails,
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
      componentName: "SysthemeSheet",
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

export function SysthemeSheetTrigger<Payload = unknown>({
  handle,
  payload,
  id,
  ref,
  ...props
}: SysthemeSheetTriggerProps<Payload>) {
  const { surface, edge, triggerId, triggerRef } = useResolvedOverlayTrigger<
    SysthemeSheetSurface,
    Payload
  >({
    handle,
    id,
    payload,
    ref,
    isSurface: isResponsiveSheetSurface,
    fallbackSurface: "sheet",
    missingRootMessage:
      "SysthemeSheetTrigger must be used within a SysthemeSheet or provided a `handle`.",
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

export function SysthemeSheetContent({
  showCloseButton,
  closeIcon,
  className,
  innerClassName,
  ref,
  children,
  ...props
}: SysthemeSheetContentProps) {
  const { resolved, modal } =
    useResponsiveOverlaySurface<SysthemeSheetSurface>()

  return (
    <ResponsiveAdaptedOverlayContent
      surface={resolved.surface}
      edge={resolved.edge}
      modal={modal}
      ref={ref}
      showCloseButton={showCloseButton}
      closeIcon={closeIcon}
      innerDataSlot="systheme-sheet-inner"
      padUnstructured
      innerClassName={innerClassName}
      componentName="SysthemeSheet"
      className={className}
      {...props}
    >
      {children}
    </ResponsiveAdaptedOverlayContent>
  )
}

export function SysthemeSheetHeader({
  className,
  ...props
}: SysthemeSheetHeaderProps) {
  const { resolved } = useResponsiveOverlaySurface<SysthemeSheetSurface>()

  return (
    <ResponsiveAdaptedOverlayHeader
      surface={resolved.surface}
      edge={resolved.edge}
      className={className}
      {...props}
    />
  )
}

export function SysthemeSheetTitle(props: SysthemeSheetTitleProps) {
  const { resolved } = useResponsiveOverlaySurface<SysthemeSheetSurface>()

  return (
    <ResponsiveAdaptedOverlayTitle
      surface={resolved.surface}
      edge={resolved.edge}
      {...props}
    />
  )
}

export function SysthemeSheetDescription(props: SysthemeSheetDescriptionProps) {
  const { resolved } = useResponsiveOverlaySurface<SysthemeSheetSurface>()

  return (
    <ResponsiveAdaptedOverlayDescription
      surface={resolved.surface}
      edge={resolved.edge}
      {...props}
    />
  )
}

export function SysthemeSheetBody({
  className,
  ...props
}: SysthemeSheetBodyProps) {
  const { resolved } = useResponsiveOverlaySurface<SysthemeSheetSurface>()

  return (
    <ResponsiveOverlayBody
      dataSlot="systheme-sheet-body"
      surface={resolved.surface}
      edge={resolved.edge}
      className={className}
      {...props}
    />
  )
}

export function SysthemeSheetFooter({
  showCloseButton = false,
  className,
  children,
  ...props
}: SysthemeSheetFooterProps) {
  const { resolved } = useResponsiveOverlaySurface<SysthemeSheetSurface>()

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

export function SysthemeSheetClose(props: SysthemeSheetCloseProps) {
  const { resolved } = useResponsiveOverlaySurface<SysthemeSheetSurface>()

  return (
    <ResponsiveAdaptedOverlayClose
      surface={resolved.surface}
      edge={resolved.edge}
      {...props}
    />
  )
}
