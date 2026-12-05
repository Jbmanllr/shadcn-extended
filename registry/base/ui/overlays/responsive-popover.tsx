"use client"

import {
  useRef,
  type ComponentProps,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from "react"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { cn } from "cn"

import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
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
  useAnchoredOverlayController,
  useDetachedOverlayTrigger,
  useDevModalPopoverCloseWarning,
  useMergedRefs,
  useOptionalResponsiveOverlayActions,
  useOptionalResponsiveOverlaySurface,
  useResponsiveOverlay,
  useResponsiveOverlaySurface,
  useSyncedOverlayTitleProps,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayPrimitiveActions,
  type ResponsiveSheetOptions,
  type ResponsiveShowCloseButton,
} from "@/components/ui/responsive-overlay"
import type {
  Breakpoint,
  OverlayModalMode,
  ResponsiveModalProp,
  ResponsiveOverlayInput,
} from "@/lib/responsive-engine"
import {
  useResponsiveOverlayHandleSurface,
  type ResponsiveOverlayHandle,
  type ResponsiveOverlayPayloadRenderFn,
} from "@/lib/responsive-overlay-handle"

export type ResponsivePopoverSurface = "popover" | "drawer" | "sheet"

function isResponsivePopoverSurface(
  value: string | null | undefined,
): value is ResponsivePopoverSurface {
  return value === "popover" || value === "drawer" || value === "sheet"
}

const RESPONSIVE_POPOVER_DEFAULT_MODAL: Readonly<
  Record<ResponsivePopoverSurface, OverlayModalMode>
> = Object.freeze({
  popover: false,
  drawer: true,
  sheet: true,
})

export type ResponsivePopoverChangeEventDetails =
  | PopoverPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails

export type ResponsivePopoverActions = ResponsiveOverlayPrimitiveActions

export type ResponsivePopoverDrawerProps = ResponsiveDrawerOptions

export type ResponsivePopoverSheetProps = ResponsiveSheetOptions

export type ResponsivePopoverPopupState = Pick<
  PopoverPrimitive.Popup.State,
  "open" | "transitionStatus"
>

export type ResponsivePopoverTriggerState = PopoverPrimitive.Trigger.State

export type ResponsivePopoverPositioningProps = Pick<
  PopoverPrimitive.Positioner.Props,
  "align" | "alignOffset" | "side" | "sideOffset"
>

export interface ResponsivePopoverProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> {
  readonly responsive?:
    ResponsiveOverlayInput<"popover", TBreakpoint> | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: ResponsivePopoverChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?: RefObject<ResponsivePopoverActions | null> | undefined
  readonly modal?: ResponsiveModalProp<ResponsivePopoverSurface> | undefined
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly drawerProps?: ResponsivePopoverDrawerProps | undefined
  readonly sheetProps?: ResponsivePopoverSheetProps | undefined
  readonly children?:
    ReactNode | ResponsiveOverlayPayloadRenderFn<Payload> | undefined
}

export function ResponsivePopover<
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
  handle,
  triggerId,
  defaultTriggerId,
  drawerProps,
  sheetProps,
  children,
}: ResponsivePopoverProps<Payload, TBreakpoint>) {
  const {
    controller,
    nativeHandle: popoverHandle,
    drawerHandle,
    sheetHandle,
    anchoredOpen: popoverOpen,
    anchoredTriggerId: popoverTriggerId,
  } = useAnchoredOverlayController<
    ResponsivePopoverSurface,
    ResponsivePopoverChangeEventDetails,
    Payload,
    TBreakpoint,
    ResponsivePopoverSurface,
    PopoverPrimitive.Handle<Payload>
  >({
    responsive,
    nativeSurface: "popover",
    open,
    defaultOpen,
    onOpenChange,
    modal,
    defaultModal: RESPONSIVE_POPOVER_DEFAULT_MODAL,
    handle,
    triggerId,
    defaultTriggerId,
    drawerSnapPoints: drawerProps,
    componentName: "ResponsivePopover",
    actionsRef,
    getNativeHandle: (overlayHandle) =>
      overlayHandle.getPrimitiveHandle("popover", () =>
        PopoverPrimitive.createHandle<Payload>(),
      ),
  })

  const { resolved } = controller
  const renderedChildren = controller.renderPayloadChildren(children)

  return (
    <ResponsiveOverlayProvider value={controller.contextValue}>
      {resolved.surface === "popover" ? (
        <Popover
          open={popoverOpen}
          modal={controller.modal}
          onOpenChange={controller.onOpenChange}
          onOpenChangeComplete={onOpenChangeComplete}
          actionsRef={controller.actionsRef}
          handle={popoverHandle}
          triggerId={popoverTriggerId}
          defaultTriggerId={defaultTriggerId}
        >
          {renderedChildren}
        </Popover>
      ) : (
        <ResponsiveAdaptedOverlayRoot
          surface={resolved.surface}
          open={controller.open}
          modal={controller.modal}
          swipeDirection={
            resolved.surface === "drawer" ? resolved.swipeDirection : undefined
          }
          showSwipeHandle={drawerProps?.showSwipeHandle}
          drawerDisablePointerDismissal={drawerProps?.disablePointerDismissal}
          sheetDisablePointerDismissal={sheetProps?.disablePointerDismissal}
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

export interface ResponsivePopoverTriggerProps<Payload = unknown> extends Omit<
  PopoverPrimitive.Trigger.Props<Payload>,
  "handle"
> {
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
}

export function ResponsivePopoverTrigger<Payload = unknown>({
  handle: handleProp,
  id: idProp,
  payload,
  openOnHover,
  delay,
  closeDelay,
  ref,
  ...props
}: ResponsivePopoverTriggerProps<Payload>) {
  const overlaySurface = useOptionalResponsiveOverlaySurface()
  const overlayActions = useOptionalResponsiveOverlayActions()
  const detachedSnapshot = useResponsiveOverlayHandleSurface(handleProp)
  const {
    triggerId: effectiveId,
    triggerRef: mergedRef,
    isDetached,
  } = useDetachedOverlayTrigger<Payload, HTMLButtonElement>({
    handle: handleProp,
    id: idProp,
    payload,
    overlayActions,
    userRef: ref,
  })

  if (overlaySurface === null && handleProp === undefined) {
    throw new Error(
      "ResponsivePopoverTrigger must be used within ResponsivePopover or provided with a handle.",
    )
  }

  const { surface: activeSurface, edge: activeEdge } =
    resolveOverlayTriggerSurface({
      isDetached,
      overlaySurface,
      handleSnapshot: detachedSnapshot,
      isSurface: isResponsivePopoverSurface,
      fallbackSurface: "popover",
    })

  if (activeSurface === "popover") {
    const popoverHandle =
      handleProp !== undefined
        ? handleProp.getPrimitiveHandle("popover", () =>
            PopoverPrimitive.createHandle<Payload>(),
          )
        : undefined

    return (
      <PopoverTrigger
        ref={mergedRef}
        id={effectiveId}
        handle={popoverHandle}
        payload={payload}
        openOnHover={openOnHover}
        delay={delay}
        closeDelay={closeDelay}
        data-surface="popover"
        {...props}
      />
    )
  }

  return (
    <ResponsiveAdaptedOverlayTrigger
      surface={activeSurface}
      edge={activeEdge}
      ref={mergedRef}
      id={effectiveId}
      handle={handleProp}
      payload={payload}
      {...props}
    />
  )
}

export interface ResponsivePopoverContentProps
  extends
    Omit<PopoverPrimitive.Popup.Props, "className" | "style" | "render">,
    ResponsivePopoverPositioningProps {
  readonly showCloseButton?:
    ResponsiveShowCloseButton<"drawer" | "sheet"> | undefined
  readonly closeIcon?: ReactNode | undefined
  readonly className?: string | undefined
  readonly innerClassName?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: ResponsivePopoverPopupState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, ResponsivePopoverPopupState>
    | undefined
}

export function ResponsivePopoverContent({
  align = "center",
  alignOffset = 0,
  side = "bottom",
  sideOffset = 4,
  showCloseButton,
  closeIcon,
  initialFocus,
  finalFocus,
  className,
  innerClassName,
  style,
  render,
  ref,
  children,
  ...props
}: ResponsivePopoverContentProps) {
  const { state, meta } = useResponsiveOverlay<ResponsivePopoverSurface>()
  const popoverPopupRef = useRef<HTMLDivElement | null>(null)
  const mergedPopoverRef = useMergedRefs(popoverPopupRef, ref)

  useDevModalPopoverCloseWarning({
    open: state.open,
    surface: state.surface,
    modal: state.modal,
    popupRef: popoverPopupRef,
    componentName: "ResponsivePopover",
    closeComponentName: "ResponsivePopoverClose",
    contentComponentName: "ResponsivePopoverContent",
  })

  if (state.resolved.surface === "popover") {
    return (
      <PopoverContent
        ref={mergedPopoverRef}
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        initialFocus={initialFocus}
        finalFocus={meta.resolveFinalFocus(finalFocus)}
        data-surface="popover"
        className={cn(
          "motion-reduce:transition-none motion-reduce:duration-0 motion-reduce:animate-none",
          className,
        )}
        style={style}
        render={render}
        {...props}
      >
        {children}
      </PopoverContent>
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
        componentName="ResponsivePopover"
        innerDataSlot="responsive-popover-inner"
        padUnstructured
        innerClassName={innerClassName}
        initialFocus={initialFocus}
        finalFocus={finalFocus}
        className={className}
        style={style}
        render={render}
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
      componentName="ResponsivePopover"
      innerDataSlot="responsive-popover-inner"
      padUnstructured
      innerClassName={cn("gap-4", innerClassName)}
      initialFocus={initialFocus}
      finalFocus={finalFocus}
      className={className}
      style={style}
      render={render}
      {...props}
    >
      {children}
    </ResponsiveSheetContentShell>
  )
}

export type ResponsivePopoverHeaderProps = ComponentProps<"div">

export function ResponsivePopoverHeader({
  className,
  ...props
}: ResponsivePopoverHeaderProps) {
  const { resolved } = useResponsiveOverlaySurface<ResponsivePopoverSurface>()

  if (resolved.surface === "popover") {
    return (
      <PopoverHeader data-surface="popover" className={className} {...props} />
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

export type ResponsivePopoverTitleProps = PopoverPrimitive.Title.Props

export function ResponsivePopoverTitle({
  className,
  id,
  render,
  ref,
  ...props
}: ResponsivePopoverTitleProps) {
  const { resolved } = useResponsiveOverlaySurface<ResponsivePopoverSurface>()
  const syncedTitleProps = useSyncedOverlayTitleProps({ render, id, ref })

  if (resolved.surface === "popover") {
    return (
      <PopoverTitle
        data-surface="popover"
        className={className}
        {...props}
        {...syncedTitleProps}
      />
    )
  }

  return (
    <ResponsiveAdaptedOverlayTitle
      surface={resolved.surface}
      edge={resolved.edge}
      className={className}
      id={id}
      render={render}
      ref={ref}
      {...props}
    />
  )
}

export type ResponsivePopoverDescriptionProps =
  PopoverPrimitive.Description.Props

export function ResponsivePopoverDescription({
  className,
  ...props
}: ResponsivePopoverDescriptionProps) {
  const { resolved } = useResponsiveOverlaySurface<ResponsivePopoverSurface>()

  if (resolved.surface === "popover") {
    return (
      <PopoverDescription
        data-surface="popover"
        className={className}
        {...props}
      />
    )
  }

  return (
    <ResponsiveAdaptedOverlayDescription
      surface={resolved.surface}
      edge={resolved.edge}
      className={className}
      {...props}
    />
  )
}

export type ResponsivePopoverBodyProps = ComponentProps<"div">

export function ResponsivePopoverBody({
  className,
  ...props
}: ResponsivePopoverBodyProps) {
  const { resolved } = useResponsiveOverlaySurface<ResponsivePopoverSurface>()

  if (resolved.surface === "popover") {
    return (
      <div
        data-slot="responsive-popover-body"
        data-surface="popover"
        className={cn(
          "-mx-2.5 -my-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 py-1",
          className,
        )}
        {...props}
      />
    )
  }

  return (
    <ResponsiveOverlayBody
      dataSlot="responsive-popover-body"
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

export type ResponsivePopoverFooterProps = ComponentProps<"div">

export function ResponsivePopoverFooter({
  className,
  ...props
}: ResponsivePopoverFooterProps) {
  const { resolved } = useResponsiveOverlaySurface<ResponsivePopoverSurface>()

  if (resolved.surface === "popover") {
    return (
      <div
        data-slot="responsive-popover-footer"
        data-surface="popover"
        className={cn("flex items-center justify-end gap-2 pt-2", className)}
        {...props}
      />
    )
  }

  return (
    <ResponsiveAdaptedOverlayFooter
      surface={resolved.surface}
      edge={resolved.edge}
      className={className}
      {...props}
    />
  )
}

export type ResponsivePopoverCloseProps = PopoverPrimitive.Close.Props

export function ResponsivePopoverClose({
  ...props
}: ResponsivePopoverCloseProps) {
  const { resolved } = useResponsiveOverlaySurface<ResponsivePopoverSurface>()

  if (resolved.surface === "popover") {
    return (
      <PopoverPrimitive.Close
        data-slot="popover-close"
        data-surface="popover"
        {...props}
      />
    )
  }

  return (
    <ResponsiveAdaptedOverlayClose
      surface={resolved.surface}
      edge={resolved.edge}
      {...props}
    />
  )
}
