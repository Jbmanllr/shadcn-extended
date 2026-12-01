"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { Popover as PopoverPrimitive } from "@base-ui/react/popover"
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
  RESPONSIVE_OVERLAY_INNER_CLASS,
  ResponsiveDrawerContentShell,
  ResponsiveNonModalSheetContent,
  ResponsiveOverlayBody,
  ResponsiveOverlayProvider,
  mergeRefs,
  useOptionalResponsiveOverlay,
  useResponsiveOverlay,
  useResponsiveOverlayController,
  type DrawerSnapPoint,
  type ResponsiveOverlayFinalFocus,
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
  type ResponsiveOverlayHandleRootBridge,
  type ResponsiveOverlayPayloadRenderFn,
} from "@/lib/responsive-overlay-handle"

declare const process: { readonly env: { readonly NODE_ENV?: string } }

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect

function isDevEnvironment(): boolean {
  try {
    return process.env.NODE_ENV !== "production"
  } catch {
    return false
  }
}

export type ResponsivePopoverSurface = "popover" | "drawer" | "sheet"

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

export interface ResponsivePopoverDrawerProps {
  readonly showSwipeHandle?: boolean | undefined
  readonly snapPoints?: DrawerSnapPoint[] | undefined
  readonly snapPoint?: DrawerSnapPoint | null | undefined
  readonly defaultSnapPoint?: DrawerSnapPoint | null | undefined
  readonly onSnapPointChange?:
    DrawerPrimitive.Root.Props["onSnapPointChange"] | undefined
  readonly snapToSequentialPoints?: boolean | undefined
  readonly disablePointerDismissal?: boolean | undefined
}

export interface ResponsivePopoverSheetProps {
  readonly disablePointerDismissal?: boolean | undefined
}

export type ResponsivePopoverTransitionStatus =
  PopoverPrimitive.Popup.State["transitionStatus"]

export interface ResponsivePopoverPopupState {
  readonly open: boolean
  readonly transitionStatus: ResponsivePopoverTransitionStatus
}

export interface ResponsivePopoverTriggerState {
  readonly disabled: boolean
  readonly open: boolean
}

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
  "[&:not(:has([data-responsive-overlay-body])):not(:has([data-slot=sheet-header])):not(:has([data-slot=sheet-footer]))]:p-4 data-[edge=bottom]:pb-[env(safe-area-inset-bottom,0px)] [&:not(:has([data-responsive-overlay-body])):not(:has([data-slot=sheet-header])):not(:has([data-slot=sheet-footer]))]:data-[edge=bottom]:pb-[calc(1rem+env(safe-area-inset-bottom,0px))]"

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
  const mounted = new Set<string>([...inlineTriggerIds, ...detachedTriggerIds])

  if (
    requestedTriggerId !== null &&
    requestedTriggerId !== undefined &&
    requestedTriggerId.length > 0
  ) {
    return mounted.has(requestedTriggerId) ? requestedTriggerId : null
  }

  if (inlineTriggerIds.length === 1) {
    return inlineTriggerIds[0] ?? null
  }

  if (inlineTriggerIds.length === 0 && detachedTriggerIds.length === 1) {
    return detachedTriggerIds[0] ?? null
  }

  return null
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
  const [inlineTriggerIds, setInlineTriggerIds] = useState<readonly string[]>(
    () => [],
  )
  const inlineTriggerIdsRef = useRef<readonly string[]>(inlineTriggerIds)

  const registerInlineTrigger = useCallback((inlineId: string) => {
    setInlineTriggerIds((previous) => {
      if (previous.includes(inlineId)) {
        return previous
      }
      const next = [...previous, inlineId]
      inlineTriggerIdsRef.current = next
      return next
    })
    return () => {
      setInlineTriggerIds((previous) => {
        if (!previous.includes(inlineId)) {
          return previous
        }
        const next = previous.filter((id) => id !== inlineId)
        inlineTriggerIdsRef.current = next
        return next
      })
    }
  }, [])

  const activeSurfaceRef = useRef<ResponsivePopoverSurface>("popover")
  const activePopoverHandleRef =
    useRef<PopoverPrimitive.Handle<Payload> | null>(null)
  const activeDrawerHandleRef = useRef<DrawerPrimitive.Handle<Payload> | null>(
    null,
  )
  const activeSheetHandleRef = useRef<DialogPrimitive.Handle<Payload> | null>(
    null,
  )
  const handleRef = useRef(handle)

  const primitiveHandleAdapter = useMemo<
    ResponsiveOverlayHandleRootBridge<Payload>
  >(
    () => ({
      open(nextTriggerId) {
        const surface = activeSurfaceRef.current
        if (surface === "popover") {
          const popoverHandle = activePopoverHandleRef.current
          const currentHandle = handleRef.current
          if (!popoverHandle || !currentHandle) {
            return false
          }
          const anchorId = resolvePopoverAnchorTriggerId(
            nextTriggerId,
            currentHandle.getTriggerIds(),
            inlineTriggerIdsRef.current,
          )
          if (anchorId === null) {
            return false
          }
          try {
            popoverHandle.open(anchorId)
            return true
          } catch {
            return false
          }
        }
        if (surface === "drawer") {
          const drawerHandle = activeDrawerHandleRef.current
          if (!drawerHandle) {
            return false
          }
          drawerHandle.open(nextTriggerId)
          return true
        }
        const sheetHandle = activeSheetHandleRef.current
        if (!sheetHandle) {
          return false
        }
        sheetHandle.open(nextTriggerId)
        return true
      },
      openWithPayload(nextPayload) {
        const surface = activeSurfaceRef.current
        if (surface === "popover") {
          const popoverHandle = activePopoverHandleRef.current
          const currentHandle = handleRef.current
          if (!popoverHandle || !currentHandle) {
            return false
          }
          const anchorId = resolvePopoverAnchorTriggerId(
            null,
            currentHandle.getTriggerIds(),
            inlineTriggerIdsRef.current,
          )
          if (anchorId === null) {
            return false
          }
          try {
            popoverHandle.open(anchorId)
            return true
          } catch {
            return false
          }
        }
        if (surface === "drawer") {
          const drawerHandle = activeDrawerHandleRef.current
          if (!drawerHandle) {
            return false
          }
          drawerHandle.openWithPayload(nextPayload)
          return true
        }
        const sheetHandle = activeSheetHandleRef.current
        if (!sheetHandle) {
          return false
        }
        sheetHandle.openWithPayload(nextPayload)
        return true
      },
      close() {
        const surface = activeSurfaceRef.current
        if (surface === "popover") {
          const popoverHandle = activePopoverHandleRef.current
          if (!popoverHandle) {
            return false
          }
          popoverHandle.close()
          return true
        }
        if (surface === "drawer") {
          const drawerHandle = activeDrawerHandleRef.current
          if (!drawerHandle) {
            return false
          }
          drawerHandle.close()
          return true
        }
        const sheetHandle = activeSheetHandleRef.current
        if (!sheetHandle) {
          return false
        }
        sheetHandle.close()
        return true
      },
    }),
    [],
  )

  const drawerSnapPointsConfig = useMemo(
    () =>
      drawerProps
        ? {
            snapPoints: drawerProps.snapPoints,
            snapPoint: drawerProps.snapPoint,
            defaultSnapPoint: drawerProps.defaultSnapPoint,
            onSnapPointChange: drawerProps.onSnapPointChange,
            snapToSequentialPoints: drawerProps.snapToSequentialPoints,
          }
        : undefined,
    [drawerProps],
  )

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
    drawerSnapPoints: drawerSnapPointsConfig,
    componentName: "ResponsivePopover",
    primitiveHandleAdapter: handle ? primitiveHandleAdapter : undefined,
  })

  const { resolved } = controller
  const surface = resolved.surface

  const popoverHandle =
    handle && surface === "popover"
      ? handle.getPrimitiveHandle("popover", () =>
          PopoverPrimitive.createHandle<Payload>(),
        )
      : undefined
  const drawerHandle =
    handle && surface === "drawer"
      ? handle.getPrimitiveHandle("drawer", () =>
          DrawerPrimitive.createHandle<Payload>(),
        )
      : undefined
  const sheetHandle =
    handle && surface === "sheet"
      ? handle.getPrimitiveHandle("sheet", () =>
          DialogPrimitive.createHandle<Payload>(),
        )
      : undefined

  useIsomorphicLayoutEffect(() => {
    handleRef.current = handle
    activeSurfaceRef.current = surface
    activePopoverHandleRef.current = popoverHandle ?? null
    activeDrawerHandleRef.current = drawerHandle ?? null
    activeSheetHandleRef.current = sheetHandle ?? null
  }, [drawerHandle, handle, popoverHandle, sheetHandle, surface])

  const detachedTriggerIds = handle ? handle.getTriggerIds() : []
  const resolvedPopoverAnchorId =
    handle !== undefined && surface === "popover"
      ? resolvePopoverAnchorTriggerId(
          controller.triggerId,
          detachedTriggerIds,
          inlineTriggerIds,
        )
      : controller.triggerId

  const canAnchorPopover =
    handle === undefined ||
    surface !== "popover" ||
    resolvedPopoverAnchorId !== null

  // Guard unanchored or missing-trigger opens on anchored "popover" Surface
  // (including live Drawer/Sheet -> Popover resizes) so Base UI never throws.
  useIsomorphicLayoutEffect(() => {
    if (handle === undefined || surface !== "popover" || !controller.open) {
      return
    }
    const anchorId = resolvePopoverAnchorTriggerId(
      controller.triggerId,
      handle.getTriggerIds(),
      inlineTriggerIdsRef.current,
    )
    if (anchorId !== null) {
      return
    }
    if (isDevEnvironment()) {
      console.warn(
        '[shadcn-extended] ResponsivePopover: Cannot open anchored "popover" Surface without a mounted trigger. Pass a mounted trigger id to `handle.open(triggerId)` or mount a single trigger as fallback; closing gracefully.',
      )
    }
    handle.syncState({ open: false })
  }, [controller.open, controller.triggerId, handle, inlineTriggerIds, surface])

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
            actionsRef={actionsRef}
            handle={
              popoverHandle as PopoverPrimitive.Handle<unknown> | undefined
            }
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
            actionsRef={actionsRef}
            handle={drawerHandle as DrawerPrimitive.Handle<unknown> | undefined}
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
            actionsRef={actionsRef}
            handle={sheetHandle as DialogPrimitive.Handle<unknown> | undefined}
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

export interface ResponsivePopoverTriggerProps<Payload = unknown>
  extends
    Omit<
      PopoverPrimitive.Trigger.Props<Payload>,
      "handle" | "className" | "style" | "render" | "ref"
    >,
    ResponsivePopoverHoverProps {
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
  readonly ref?: Ref<HTMLElement> | undefined
  readonly className?:
    | string
    | ((state: ResponsivePopoverTriggerState) => string | undefined)
    | undefined
  readonly style?:
    | CSSProperties
    | ((state: ResponsivePopoverTriggerState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ((
        props: HTMLAttributes<HTMLElement>,
        state: ResponsivePopoverTriggerState,
      ) => ReactElement)
    | undefined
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
  const generatedId = useId()
  const elementRef = useRef<HTMLElement | null>(null)

  if (overlayContext === null && handleProp === undefined) {
    throw new Error(
      "ResponsivePopoverTrigger must be used within ResponsivePopover or provided with a handle.",
    )
  }

  const isDetached = handleProp !== undefined
  const activeSurface: ResponsivePopoverSurface = isDetached
    ? ((detachedSnapshot.activeSurface as ResponsivePopoverSurface | null) ??
      "popover")
    : (overlayContext!.state.surface as ResponsivePopoverSurface)
  const activeEdge: EdgeDirection | undefined = isDetached
    ? undefined
    : overlayContext!.state.edge

  const needsStableInlineId =
    !isDetached && (internalContext?.hasHandle ?? false)
  const effectiveId =
    idProp ?? (isDetached || needsStableInlineId ? generatedId : undefined)

  useIsomorphicLayoutEffect(() => {
    if (!isDetached || handleProp === undefined || effectiveId === undefined) {
      return
    }
    return handleProp.registerTrigger(effectiveId, {
      payload,
      element: elementRef.current,
    })
  }, [effectiveId, handleProp, isDetached, payload])

  useIsomorphicLayoutEffect(() => {
    if (
      isDetached ||
      internalContext === null ||
      !internalContext.hasHandle ||
      effectiveId === undefined
    ) {
      return
    }
    return internalContext.registerInlineTrigger(effectiveId)
  }, [effectiveId, internalContext, isDetached])

  const handleElementRef = (node: HTMLElement | null) => {
    elementRef.current = node
    if (!isDetached && overlayContext !== null) {
      overlayContext.actions.setTriggerElement(node)
    }
    if (isDetached && handleProp !== undefined && effectiveId !== undefined) {
      if (node !== null) {
        handleProp.registerTrigger(effectiveId, { payload, element: node })
      }
    }
  }

  const mergedRef = mergeRefs<HTMLElement>(handleElementRef, ref)

  if (activeSurface === "popover") {
    const popoverHandle = handleProp
      ? handleProp.getPrimitiveHandle("popover", () =>
          PopoverPrimitive.createHandle<Payload>(),
        )
      : undefined

    return (
      <PopoverTrigger
        ref={mergedRef}
        id={effectiveId}
        handle={popoverHandle as PopoverPrimitive.Handle<unknown> | undefined}
        payload={payload}
        openOnHover={openOnHover}
        delay={delay}
        closeDelay={closeDelay}
        data-surface="popover"
        {...(props as Omit<
          PopoverPrimitive.Trigger.Props,
          | "ref"
          | "id"
          | "handle"
          | "payload"
          | "openOnHover"
          | "delay"
          | "closeDelay"
        >)}
      />
    )
  }

  if (activeSurface === "drawer") {
    const drawerHandle = handleProp
      ? handleProp.getPrimitiveHandle("drawer", () =>
          DrawerPrimitive.createHandle<Payload>(),
        )
      : undefined

    return (
      <DrawerTrigger
        ref={mergedRef}
        id={effectiveId}
        handle={drawerHandle as DrawerPrimitive.Handle<unknown> | undefined}
        payload={payload}
        data-surface="drawer"
        data-edge={activeEdge}
        {...(props as Omit<
          DrawerPrimitive.Trigger.Props,
          "ref" | "id" | "handle" | "payload"
        >)}
      />
    )
  }

  const sheetHandle = handleProp
    ? handleProp.getPrimitiveHandle("sheet", () =>
        DialogPrimitive.createHandle<Payload>(),
      )
    : undefined

  return (
    <SheetTrigger
      ref={mergedRef}
      id={effectiveId}
      handle={sheetHandle as DialogPrimitive.Handle<unknown> | undefined}
      payload={payload}
      data-surface="sheet"
      data-edge={activeEdge}
      {...(props as Omit<
        DialogPrimitive.Trigger.Props,
        "ref" | "id" | "handle" | "payload"
      >)}
    />
  )
}

export interface ResponsivePopoverContentProps
  extends
    Omit<ComponentProps<"div">, "className" | "style" | "ref">,
    ResponsivePopoverPositioningProps {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly showCloseButton?: boolean | undefined
  readonly initialFocus?: PopoverPrimitive.Popup.Props["initialFocus"]
  readonly finalFocus?: ResponsiveOverlayFinalFocus
  readonly className?:
    | string
    | ((state: ResponsivePopoverPopupState) => string | undefined)
    | undefined
  readonly style?:
    | CSSProperties
    | ((state: ResponsivePopoverPopupState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ((
        props: HTMLAttributes<HTMLDivElement>,
        state: ResponsivePopoverPopupState,
      ) => ReactElement)
    | undefined
}

/**
 * Adaptive content container for `ResponsivePopover`:
 * - `"popover"`: wraps host `PopoverContent` with zero extra wrapper div or
 *   double-padding, forwarding `align`/`alignOffset`/`side`/`sideOffset`.
 * - `"drawer"`: wraps host `DrawerContent` in `ResponsiveDrawerContentShell`
 *   with unconditional `VirtualKeyboardProvider`, scrollable body / `:has()`
 *   drop-in fallback, and bottom safe-area/keyboard clearance.
 * - `"sheet"`: renders host `SheetContent` (or `ResponsiveNonModalSheetContent`
 *   when `modal === false`), forwarding `showCloseButton` (default `true`) and
 *   applying viewport Edge Direction exclusively from `responsive`.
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
        ref={mergeRefs(popoverPopupRef, ref)}
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        initialFocus={initialFocus}
        finalFocus={meta.resolveFinalFocus(finalFocus)}
        data-surface="popover"
        className={className as PopoverPrimitive.Popup.Props["className"]}
        style={style as PopoverPrimitive.Popup.Props["style"]}
        render={render as PopoverPrimitive.Popup.Props["render"]}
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
        className={className as DrawerPrimitive.Popup.Props["className"]}
        style={style as DrawerPrimitive.Popup.Props["style"]}
        render={render as DrawerPrimitive.Popup.Props["render"]}
        {...props}
      >
        {children}
      </ResponsiveDrawerContentShell>
    )
  }

  const edge: EdgeDirection = state.edge ?? "right"
  return (
    <ResponsiveNonModalSheetContent
      ref={ref}
      side={edge}
      modal={state.modal}
      showCloseButton={showCloseButton}
      open={state.open}
      componentName="ResponsivePopover"
      warnMissingAccessibleName
      data-surface="sheet"
      data-edge={edge}
      initialFocus={initialFocus}
      finalFocus={finalFocus}
      className={className as DialogPrimitive.Popup.Props["className"]}
      style={style as DialogPrimitive.Popup.Props["style"]}
      render={render as DialogPrimitive.Popup.Props["render"]}
      {...props}
    >
      <div
        data-slot="responsive-popover-inner"
        data-edge={edge}
        className={cn(
          RESPONSIVE_OVERLAY_INNER_CLASS,
          POPOVER_SHEET_INNER_CLASS,
        )}
      >
        {children}
      </div>
    </ResponsiveNonModalSheetContent>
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

export type ResponsivePopoverCloseProps = PopoverPrimitive.Close.Props & {
  readonly ref?: Ref<HTMLButtonElement> | undefined
}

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
        {...(props as DrawerPrimitive.Close.Props)}
      />
    )
  }

  return (
    <SheetClose
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      {...(props as DialogPrimitive.Close.Props)}
    />
  )
}
