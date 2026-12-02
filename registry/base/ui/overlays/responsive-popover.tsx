"use client"

import {
  createContext,
  use,
  useEffect,
  useMemo,
  useRef,
  type ComponentProps,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { cn } from "cn"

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
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  ResponsiveDrawerContentShell,
  ResponsiveOverlayBody,
  ResponsiveOverlayProvider,
  ResponsiveSheetContentShell,
  isDevEnvironment,
  resolveAnchoredTriggerId,
  resolveOverlayTriggerSurface,
  useDetachedOverlayTrigger,
  useInlineTriggerRegistry,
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
import type {
  Breakpoint,
  EdgeDirection,
  OverlayModalMode,
  ResponsiveModalProp,
  ResponsiveOverlayInput,
} from "@/lib/responsive-engine"
import {
  useResponsiveOverlayHandleSnapshot,
  type ResponsiveOverlayHandle,
  type ResponsiveOverlayPayloadRenderFn,
} from "@/lib/responsive-overlay-handle"

export type ResponsivePopoverSurface = "popover" | "drawer" | "sheet"

function isResponsivePopoverSurface(
  value: string | null | undefined,
): value is ResponsivePopoverSurface {
  return value === "popover" || value === "drawer" || value === "sheet"
}

export const RESPONSIVE_POPOVER_DEFAULT_MODAL: Readonly<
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

export interface ResponsivePopoverActions {
  readonly unmount: () => void
  readonly close: () => void
}

export type ResponsivePopoverDrawerProps = ResponsiveDrawerOptions

export type ResponsivePopoverSheetProps = ResponsiveSheetOptions

export type ResponsivePopoverTransitionStatus =
  PopoverPrimitive.Popup.State["transitionStatus"]

export type ResponsivePopoverPopupState = Pick<
  PopoverPrimitive.Popup.State,
  "open" | "transitionStatus"
>

export type ResponsivePopoverTriggerState = PopoverPrimitive.Trigger.State

export type ResponsivePopoverPositioningProps = Pick<
  PopoverPrimitive.Positioner.Props,
  "align" | "alignOffset" | "side" | "sideOffset"
>

export type ResponsivePopoverHoverProps = Pick<
  PopoverPrimitive.Trigger.Props,
  "openOnHover" | "delay" | "closeDelay"
>

const POPOVER_DRAWER_INNER_CLASS =
  "[&:not(:has([data-responsive-overlay-body])):not(:has([data-slot=drawer-header])):not(:has([data-slot=drawer-footer]))]:p-4 [&:not(:has([data-responsive-overlay-body])):not(:has([data-slot=drawer-header])):not(:has([data-slot=drawer-footer]))]:data-[edge=bottom]:pb-[calc(1rem+max(env(safe-area-inset-bottom,0px),var(--drawer-keyboard-inset,0px)))]"

const POPOVER_SHEET_INNER_CLASS =
  "[&:not(:has([data-responsive-overlay-body])):not(:has([data-slot=sheet-header])):not(:has([data-slot=sheet-footer]))]:p-4 [&:not(:has([data-responsive-overlay-body])):not(:has([data-slot=sheet-header])):not(:has([data-slot=sheet-footer]))]:data-[edge=bottom]:pb-[calc(1rem+env(safe-area-inset-bottom,0px))]"

/**
 * Pure anchor resolver for detached `ResponsiveOverlayHandle` usage on the
 * anchored `"popover"` Native Surface:
 * - When `requestedTriggerId` is provided, requires it to be mounted.
 * - When unanchored (`null` / `undefined`), falls back to a lone mounted inline
 *   trigger or lone mounted detached trigger; returns `null` when absent or
 *   ambiguous so the popover closes gracefully instead of letting Base UI throw.
 */
export function resolvePopoverAnchorTriggerId(
  requestedTriggerId: string | null | undefined,
  detachedTriggerIds: readonly string[],
  inlineTriggerIds: readonly string[],
): string | null {
  return resolveAnchoredTriggerId(
    requestedTriggerId,
    detachedTriggerIds,
    inlineTriggerIds,
  )
}

interface ResponsivePopoverInternalContextValue {
  readonly hasHandle: boolean
  readonly registerInlineTrigger: (triggerId: string) => () => void
}

const ResponsivePopoverInternalContext =
  createContext<ResponsivePopoverInternalContextValue | null>(null)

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

/**
 * 3-way responsive popover adapting seamlessly across `"popover"` Native
 * Surface, Drawer, and Sheet while wrapping unmodified host shadcn/ui Base UI
 * primitives with zero icon-library dependency.
 */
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
  const { inlineTriggerIds, registerInlineTrigger } = useInlineTriggerRegistry()
  const handleSnapshot = useResponsiveOverlayHandleSnapshot(handle)
  const primitiveHandleBridge = useOverlayPrimitiveHandleBridge<Payload>(handle)

  const controller = useResponsiveOverlayController<
    ResponsivePopoverSurface,
    ResponsivePopoverChangeEventDetails,
    Payload,
    TBreakpoint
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
    drawerSnapPoints: drawerProps,
    componentName: "ResponsivePopover",
    actionsRef,
    primitiveHandleAdapter: primitiveHandleBridge.adapter,
  })

  const { resolved } = controller
  const surface = resolved.surface
  const closeOverlay = controller.contextValue.actions.close

  const popoverHandle =
    handle !== undefined && surface === "popover"
      ? handle.getPrimitiveHandle("popover", () =>
          PopoverPrimitive.createHandle(),
        )
      : undefined
  const drawerHandle =
    handle !== undefined && surface === "drawer"
      ? handle.getPrimitiveHandle("drawer", () =>
          DrawerPrimitive.createHandle(),
        )
      : undefined
  const sheetHandle =
    handle !== undefined && surface === "sheet"
      ? handle.getPrimitiveHandle("sheet", () => DialogPrimitive.createHandle())
      : undefined

  const activePrimitiveHandle =
    popoverHandle ?? drawerHandle ?? sheetHandle ?? null

  useSyncOverlayPrimitiveHandle(primitiveHandleBridge, activePrimitiveHandle, {
    anchored: surface === "popover",
    inlineTriggerIds,
  })

  const resolvedPopoverAnchorId =
    handle !== undefined && surface === "popover"
      ? resolvePopoverAnchorTriggerId(
          controller.triggerId,
          handle.getTriggerIds(),
          inlineTriggerIds,
        )
      : controller.triggerId

  const canAnchorPopover =
    handle === undefined ||
    surface !== "popover" ||
    resolvedPopoverAnchorId !== null

  // Guard unanchored or missing-trigger opens on anchored "popover" Surface
  // (including live Drawer/Sheet -> Popover resizes) post-commit so sibling
  // detached triggers register before checking and Base UI never throws.
  useEffect(() => {
    if (handle === undefined || surface !== "popover" || !controller.open) {
      return
    }
    const anchorId = resolvePopoverAnchorTriggerId(
      controller.triggerId,
      handle.getTriggerIds(),
      inlineTriggerIds,
    )
    if (anchorId !== null) {
      return
    }
    if (isDevEnvironment()) {
      console.warn(
        '[shadcn-extended] ResponsivePopover: Cannot open anchored "popover" Surface without a mounted trigger. Pass a mounted trigger id to `handle.open(triggerId)` or mount a single trigger as fallback; closing gracefully.',
      )
    }
    closeOverlay()
  }, [
    closeOverlay,
    controller.open,
    controller.triggerId,
    handle,
    handleSnapshot.triggerCount,
    inlineTriggerIds,
    surface,
  ])

  const internalContextValue = useMemo<ResponsivePopoverInternalContextValue>(
    () => ({
      hasHandle: handle !== undefined,
      registerInlineTrigger,
    }),
    [handle, registerInlineTrigger],
  )

  const renderedChildren = controller.renderPayloadChildren(children)

  const popoverOpen =
    surface === "popover" && !canAnchorPopover ? false : controller.open

  const popoverTriggerId =
    handle !== undefined ? resolvedPopoverAnchorId : controller.triggerId

  return (
    <ResponsivePopoverInternalContext value={internalContextValue}>
      <ResponsiveOverlayProvider value={controller.contextValue}>
        {surface === "popover" ? (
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
        ) : surface === "drawer" ? (
          <Drawer
            open={controller.open}
            modal={controller.modal}
            swipeDirection={resolved.swipeDirection}
            showSwipeHandle={drawerProps?.showSwipeHandle}
            disablePointerDismissal={drawerProps?.disablePointerDismissal}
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
            disablePointerDismissal={sheetProps?.disablePointerDismissal}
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
    </ResponsivePopoverInternalContext>
  )
}

export interface ResponsivePopoverTriggerProps<Payload = unknown> extends Omit<
  PopoverPrimitive.Trigger.Props<Payload>,
  "handle"
> {
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
}

/**
 * Trigger button for `ResponsivePopover` (supports both inline usage inside
 * `<ResponsivePopover>` and detached usage via `handle`). Hover props
 * (`openOnHover`, `delay`, `closeDelay`) apply strictly on `"popover"` and are
 * stripped on Drawer and Sheet.
 */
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
  const overlayContext = useOptionalResponsiveOverlay()
  const internalContext = use(ResponsivePopoverInternalContext)
  const detachedSnapshot = useResponsiveOverlayHandleSnapshot(handleProp)
  const {
    triggerId: effectiveId,
    triggerRef: mergedRef,
    isDetached,
  } = useDetachedOverlayTrigger<Payload, HTMLButtonElement>({
    handle: handleProp,
    id: idProp,
    payload,
    overlayContext,
    userRef: ref,
    registerInlineTrigger: internalContext?.hasHandle
      ? internalContext.registerInlineTrigger
      : undefined,
  })

  if (overlayContext === null && handleProp === undefined) {
    throw new Error(
      "ResponsivePopoverTrigger must be used within ResponsivePopover or provided with a handle.",
    )
  }

  const { surface: activeSurface, edge: activeEdge } =
    resolveOverlayTriggerSurface({
      isDetached,
      overlayContext,
      handleSnapshot: detachedSnapshot,
      isSurface: isResponsivePopoverSurface,
      fallbackSurface: "popover",
    })

  if (activeSurface === "popover") {
    const popoverHandle =
      handleProp !== undefined
        ? handleProp.getPrimitiveHandle("popover", () =>
            PopoverPrimitive.createHandle(),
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

  if (activeSurface === "drawer") {
    const drawerHandle =
      handleProp !== undefined
        ? handleProp.getPrimitiveHandle("drawer", () =>
            DrawerPrimitive.createHandle(),
          )
        : undefined

    return (
      <DrawerTrigger
        ref={mergedRef}
        id={effectiveId}
        handle={drawerHandle}
        payload={payload}
        data-surface="drawer"
        data-edge={activeEdge}
        {...props}
      />
    )
  }

  const sheetHandle =
    handleProp !== undefined
      ? handleProp.getPrimitiveHandle("sheet", () =>
          DialogPrimitive.createHandle(),
        )
      : undefined

  return (
    <SheetTrigger
      ref={mergedRef}
      id={effectiveId}
      handle={sheetHandle}
      payload={payload}
      data-surface="sheet"
      data-edge={activeEdge}
      {...props}
    />
  )
}

export interface ResponsivePopoverContentProps
  extends
    Omit<PopoverPrimitive.Popup.Props, "className" | "style" | "render">,
    ResponsivePopoverPositioningProps {
  readonly showCloseButton?: boolean | undefined
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: ResponsivePopoverPopupState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, ResponsivePopoverPopupState>
    | undefined
}

/**
 * Adaptive content container for `ResponsivePopover`:
 * - `"popover"`: wraps host `PopoverContent` with zero extra wrapper div or
 *   double-padding, forwarding `align`/`alignOffset`/`side`/`sideOffset`.
 * - `"drawer"`: wraps host `DrawerContent` in `ResponsiveDrawerContentShell`
 *   with unconditional `VirtualKeyboardProvider`, scrollable body / `:has()`
 *   drop-in fallback, and bottom safe-area/keyboard clearance.
 * - `"sheet"`: renders `ResponsiveSheetContentShell` (host `SheetContent` when
 *   modal, zero-backdrop Sheet when `modal === false`), applying `max-h-dvh`,
 *   bottom safe-area clearance, and forwarding `showCloseButton` (default `true`).
 */
export function ResponsivePopoverContent({
  align = "center",
  alignOffset = 0,
  side = "bottom",
  sideOffset = 4,
  showCloseButton = true,
  initialFocus,
  finalFocus,
  className,
  style,
  render,
  ref,
  children,
  ...props
}: ResponsivePopoverContentProps) {
  const { state, meta } = useResponsiveOverlay<ResponsivePopoverSurface>()
  const popoverPopupRef = useRef<HTMLDivElement | null>(null)
  const mergedPopoverRef = useMergedRefs(popoverPopupRef, ref)
  const warnedMissingCloseRef = useRef(false)

  useEffect(() => {
    if (
      !isDevEnvironment() ||
      !state.open ||
      state.surface !== "popover" ||
      state.modal === false ||
      warnedMissingCloseRef.current
    ) {
      return
    }

    const check = () => {
      if (warnedMissingCloseRef.current) {
        return
      }
      const element = popoverPopupRef.current
      if (!element) {
        return
      }
      if (element.querySelector('[data-slot="popover-close"]') === null) {
        warnedMissingCloseRef.current = true
        console.warn(
          '[shadcn-extended] ResponsivePopover: `modal` is enabled on the "popover" Surface, but no <ResponsivePopoverClose> is mounted inside <ResponsivePopoverContent>. Base UI only enables modal focus trapping on Popover when Popover.Close is rendered inside the popup (you can visually hide it with `className="sr-only"`).',
        )
      }
    }

    if (typeof requestAnimationFrame === "function") {
      const frameId = requestAnimationFrame(check)
      return () => {
        cancelAnimationFrame(frameId)
      }
    }

    check()
    return undefined
  }, [state.modal, state.open, state.surface])

  if (state.surface === "popover") {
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
        className={className}
        style={style}
        render={render}
        {...props}
      >
        {children}
      </PopoverContent>
    )
  }

  if (state.surface === "drawer") {
    const edge: EdgeDirection = state.edge ?? "bottom"
    return (
      <ResponsiveDrawerContentShell
        ref={ref}
        edge={edge}
        open={state.open}
        componentName="ResponsivePopover"
        warnMissingAccessibleName
        innerDataSlot="responsive-popover-inner"
        innerClassName={POPOVER_DRAWER_INNER_CLASS}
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

  const edge: EdgeDirection = state.edge ?? "right"
  return (
    <ResponsiveSheetContentShell
      ref={ref}
      edge={edge}
      modal={state.modal}
      showCloseButton={showCloseButton}
      open={state.open}
      componentName="ResponsivePopover"
      warnMissingAccessibleName
      innerDataSlot="responsive-popover-inner"
      innerClassName={POPOVER_SHEET_INNER_CLASS}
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
  const { state } = useResponsiveOverlay<ResponsivePopoverSurface>()

  if (state.surface === "popover") {
    return (
      <PopoverHeader data-surface="popover" className={className} {...props} />
    )
  }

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
      className={className}
      {...props}
    />
  )
}

export type ResponsivePopoverTitleProps = PopoverPrimitive.Title.Props

export function ResponsivePopoverTitle({
  className,
  ...props
}: ResponsivePopoverTitleProps) {
  const { state } = useResponsiveOverlay<ResponsivePopoverSurface>()

  if (state.surface === "popover") {
    return (
      <PopoverTitle data-surface="popover" className={className} {...props} />
    )
  }

  if (state.surface === "drawer") {
    return (
      <DrawerTitle
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        className={className}
        {...props}
      />
    )
  }

  return (
    <SheetTitle
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      className={className}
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
  const { state } = useResponsiveOverlay<ResponsivePopoverSurface>()

  if (state.surface === "popover") {
    return (
      <PopoverDescription
        data-surface="popover"
        className={className}
        {...props}
      />
    )
  }

  if (state.surface === "drawer") {
    return (
      <DrawerDescription
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        className={className}
        {...props}
      />
    )
  }

  return (
    <SheetDescription
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      className={className}
      {...props}
    />
  )
}

export type ResponsivePopoverBodyProps = ComponentProps<"div">

/**
 * Structured scrollable body container for `ResponsivePopover`.
 * Avoids double-padding host `PopoverContent` on `"popover"`, and coordinates
 * pinned Header/Footer scrolling on Drawer and Sheet.
 */
export function ResponsivePopoverBody({
  className,
  ...props
}: ResponsivePopoverBodyProps) {
  const { state } = useResponsiveOverlay<ResponsivePopoverSurface>()

  if (state.surface === "popover") {
    return (
      <div
        data-slot="responsive-popover-body"
        data-surface="popover"
        className={cn(
          "min-h-0 flex-1 overflow-y-auto overscroll-contain",
          className,
        )}
        {...props}
      />
    )
  }

  const edge: EdgeDirection =
    state.edge ?? (state.surface === "drawer" ? "bottom" : "right")

  return (
    <ResponsiveOverlayBody
      dataSlot="responsive-popover-body"
      data-surface={state.surface}
      data-edge={edge}
      className={cn("px-4 py-4", className)}
      {...props}
    />
  )
}

export type ResponsivePopoverFooterProps = ComponentProps<"div">

export function ResponsivePopoverFooter({
  className,
  ...props
}: ResponsivePopoverFooterProps) {
  const { state } = useResponsiveOverlay<ResponsivePopoverSurface>()

  if (state.surface === "popover") {
    return (
      <div
        data-slot="responsive-popover-footer"
        data-surface="popover"
        className={cn("flex items-center justify-end gap-2 pt-2", className)}
        {...props}
      />
    )
  }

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
      className={className}
      {...props}
    />
  )
}

export type ResponsivePopoverCloseProps = PopoverPrimitive.Close.Props

/**
 * Dismiss button wired directly to `@base-ui/react/popover`'s `Popover.Close`
 * on `"popover"` (enabling Base UI modal focus trapping) and host
 * `DrawerClose` / `SheetClose` on adapted Surfaces.
 */
export function ResponsivePopoverClose({
  ...props
}: ResponsivePopoverCloseProps) {
  const { state } = useResponsiveOverlay<ResponsivePopoverSurface>()

  if (state.surface === "popover") {
    return (
      <PopoverPrimitive.Close
        data-slot="popover-close"
        data-surface="popover"
        {...props}
      />
    )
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
