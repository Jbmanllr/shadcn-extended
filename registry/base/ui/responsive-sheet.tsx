"use client"

import {
  useCallback,
  useMemo,
  useRef,
  type ComponentProps,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { cn } from "cn"
import { XIcon } from "lucide-react"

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
  RESPONSIVE_OVERLAY_INNER_CLASS,
  ResponsiveDrawerContentShell,
  ResponsiveNonModalSheetContent,
  ResponsiveOverlayBody,
  ResponsiveOverlayProvider,
  useDetachedOverlayTrigger,
  useIsomorphicLayoutEffect,
  useOptionalResponsiveOverlay,
  useResponsiveOverlay,
  useResponsiveOverlayController,
  type DrawerSnapPointsConfig,
  type ResponsiveOverlayPrimitiveActions,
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

type PopupRenderHtmlProps = Parameters<
  Extract<DialogPrimitive.Popup.Props["render"], (...args: never[]) => unknown>
>[0]

export type ResponsiveSheetPopupRenderProp =
  | ReactElement
  | ((
      props: PopupRenderHtmlProps,
      state: ResponsiveSheetPopupState,
    ) => ReactElement)

export type ResponsiveSheetDrawerProps = Omit<
  ComponentProps<typeof Drawer>,
  | "open"
  | "defaultOpen"
  | "onOpenChange"
  | "modal"
  | "swipeDirection"
  | "handle"
  | "triggerId"
  | "children"
>

export type ResponsiveSheetSheetProps = Omit<
  ComponentProps<typeof Sheet>,
  | "open"
  | "defaultOpen"
  | "onOpenChange"
  | "modal"
  | "handle"
  | "triggerId"
  | "children"
>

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
  readonly modal?: ResponsiveModalProp<ResponsiveSheetSurface> | undefined
  readonly disablePointerDismissal?: boolean | undefined
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
  readonly triggerId?: string | null | undefined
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

export function ResponsiveSheet<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>({
  responsive,
  open,
  defaultOpen,
  onOpenChange,
  onOpenChangeComplete,
  modal,
  disablePointerDismissal,
  handle,
  triggerId,
  drawerProps,
  sheetProps,
  children,
}: ResponsiveSheetProps<Payload, TBreakpoint>) {
  const primitiveHandleRef = useRef<
    DialogPrimitive.Handle<Payload> | DrawerPrimitive.Handle<Payload> | null
  >(null)

  const primitiveHandleAdapter = useMemo(
    () => ({
      open(nextTriggerId: string | null) {
        const current = primitiveHandleRef.current
        if (!current) {
          return false
        }
        current.open(nextTriggerId)
        return true
      },
      openWithPayload(nextPayload: Payload) {
        const current = primitiveHandleRef.current
        if (!current) {
          return false
        }
        current.openWithPayload(nextPayload)
        return true
      },
      close() {
        const current = primitiveHandleRef.current
        if (!current) {
          return false
        }
        current.close()
        return true
      },
    }),
    [],
  )

  const {
    snapPoints,
    snapPoint,
    defaultSnapPoint,
    onSnapPointChange,
    snapToSequentialPoints,
    disablePointerDismissal: drawerDisablePointerDismissal,
    onOpenChangeComplete: drawerOnOpenChangeComplete,
    actionsRef: drawerActionsRefProp,
    ...restDrawerProps
  } = drawerProps ?? {}

  const {
    disablePointerDismissal: sheetDisablePointerDismissal,
    onOpenChangeComplete: sheetOnOpenChangeComplete,
    actionsRef: sheetActionsRefProp,
    ...restSheetProps
  } = sheetProps ?? {}

  const internalActionsRef = useRef<ResponsiveOverlayPrimitiveActions | null>(
    null,
  )
  const effectiveDrawerActionsRef = drawerActionsRefProp ?? internalActionsRef
  const effectiveSheetActionsRef = sheetActionsRefProp ?? internalActionsRef
  const activeActionsRefHolder =
    useRef<RefObject<ResponsiveOverlayPrimitiveActions | null>>(
      internalActionsRef,
    )

  const closePrimitive = useCallback(() => {
    const current = activeActionsRefHolder.current.current
    if (current === null) {
      return false
    }
    current.close()
    return true
  }, [])

  const drawerSnapPoints: DrawerSnapPointsConfig | undefined =
    snapPoints !== undefined ||
    snapPoint !== undefined ||
    defaultSnapPoint !== undefined ||
    onSnapPointChange !== undefined ||
    snapToSequentialPoints !== undefined
      ? {
          snapPoints,
          snapPoint,
          defaultSnapPoint,
          onSnapPointChange,
          snapToSequentialPoints,
        }
      : undefined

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
    drawerSnapPoints,
    componentName: "ResponsiveSheet",
    closePrimitive,
    primitiveHandleAdapter: handle ? primitiveHandleAdapter : undefined,
  })

  const { resolved } = controller
  const renderedChildren = controller.renderPayloadChildren(children)

  const drawerHandle =
    handle && resolved.surface === "drawer"
      ? handle.getPrimitiveHandle("drawer", () =>
          DrawerPrimitive.createHandle<Payload>(),
        )
      : undefined

  const sheetHandle =
    handle && resolved.surface === "sheet"
      ? handle.getPrimitiveHandle("sheet", () =>
          DialogPrimitive.createHandle<Payload>(),
        )
      : undefined

  const activePrimitiveHandle = drawerHandle ?? sheetHandle ?? null

  useIsomorphicLayoutEffect(() => {
    primitiveHandleRef.current = activePrimitiveHandle
    activeActionsRefHolder.current =
      resolved.surface === "drawer"
        ? effectiveDrawerActionsRef
        : effectiveSheetActionsRef
  }, [
    activePrimitiveHandle,
    effectiveDrawerActionsRef,
    effectiveSheetActionsRef,
    resolved.surface,
  ])

  return (
    <ResponsiveOverlayProvider value={controller.contextValue}>
      {resolved.surface === "drawer" ? (
        <Drawer
          {...restDrawerProps}
          open={controller.open}
          modal={controller.modal}
          disablePointerDismissal={
            drawerDisablePointerDismissal ?? disablePointerDismissal
          }
          onOpenChangeComplete={
            drawerOnOpenChangeComplete ?? onOpenChangeComplete
          }
          actionsRef={effectiveDrawerActionsRef}
          swipeDirection={resolved.swipeDirection}
          onOpenChange={controller.onOpenChange}
          handle={drawerHandle as DrawerPrimitive.Handle<unknown> | undefined}
          triggerId={controller.triggerId}
          {...controller.snapPointsProps}
        >
          {renderedChildren}
        </Drawer>
      ) : (
        <Sheet
          {...restSheetProps}
          open={controller.open}
          modal={controller.modal}
          disablePointerDismissal={
            sheetDisablePointerDismissal ?? disablePointerDismissal
          }
          onOpenChangeComplete={
            sheetOnOpenChangeComplete ?? onOpenChangeComplete
          }
          actionsRef={effectiveSheetActionsRef}
          onOpenChange={controller.onOpenChange}
          handle={sheetHandle as DialogPrimitive.Handle<unknown> | undefined}
          triggerId={controller.triggerId}
        >
          {renderedChildren}
        </Sheet>
      )}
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

  const activeSurface: ResponsiveSheetSurface =
    !isDetached && overlayContext !== null
      ? overlayContext.state.surface === "drawer"
        ? "drawer"
        : "sheet"
      : handleSnapshot.activeSurface === "drawer"
        ? "drawer"
        : "sheet"

  const activeEdge: EdgeDirection | undefined =
    !isDetached && overlayContext !== null
      ? overlayContext.state.edge
      : undefined

  if (activeSurface === "drawer") {
    const drawerHandle = handle?.getPrimitiveHandle("drawer", () =>
      DrawerPrimitive.createHandle<Payload>(),
    )
    return (
      <DrawerTrigger
        id={resolvedId}
        ref={setTriggerRef}
        handle={drawerHandle as DrawerPrimitive.Handle<unknown> | undefined}
        payload={payload}
        data-surface="drawer"
        data-edge={activeEdge}
        {...props}
      />
    )
  }

  const sheetHandle = handle?.getPrimitiveHandle("sheet", () =>
    DialogPrimitive.createHandle<Payload>(),
  )
  return (
    <SheetTrigger
      id={resolvedId}
      ref={setTriggerRef}
      handle={sheetHandle as DialogPrimitive.Handle<unknown> | undefined}
      payload={payload}
      data-surface="sheet"
      data-edge={activeEdge}
      {...props}
    />
  )
}

export function ResponsiveSheetContent({
  showCloseButton,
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
              <Button
                variant="ghost"
                size="icon-sm"
                className="absolute top-3 right-3 group-data-[swipe-direction=left]/drawer-popup:right-5"
              />
            }
          >
            <XIcon />
            <span className="sr-only">Close</span>
          </DrawerClose>
        ) : null}
      </ResponsiveDrawerContentShell>
    )
  }

  const edge = state.edge ?? "right"
  const showSheetCloseButton = showCloseButton ?? true

  return (
    <ResponsiveNonModalSheetContent
      ref={ref}
      side={edge}
      modal={state.modal}
      showCloseButton={showSheetCloseButton}
      closeIcon={<XIcon />}
      data-surface="sheet"
      data-edge={edge}
      componentName="ResponsiveSheet"
      className={cn(
        "data-[side=bottom]:max-h-dvh data-[side=top]:max-h-dvh",
        className,
      )}
      {...props}
    >
      <div
        data-slot="responsive-sheet-inner"
        data-edge={edge}
        className={cn(RESPONSIVE_OVERLAY_INNER_CLASS, "gap-4")}
      >
        {children}
      </div>
    </ResponsiveNonModalSheetContent>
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
      className={cn("px-4", className)}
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
