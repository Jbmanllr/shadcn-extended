"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type CSSProperties,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  DrawerSurfaceBody,
  DrawerSurfaceClose,
  DrawerSurfaceContent,
  DrawerSurfaceDescription,
  DrawerSurfaceFooter,
  DrawerSurfaceHeader,
  DrawerSurfaceRoot,
  DrawerSurfaceTitle,
  DrawerSurfaceTrigger,
} from "@/components/ui/drawer-surface"
import {
  PopoverSurfaceBody,
  PopoverSurfaceClose,
  PopoverSurfaceContent,
  PopoverSurfaceDescription,
  PopoverSurfaceFooter,
  PopoverSurfaceHeader,
  PopoverSurfaceRoot,
  PopoverSurfaceTitle,
  PopoverSurfaceTrigger,
} from "@/components/ui/popover-surface"
import {
  useAdaptiveOverlay,
  useHandleSheetSurface,
  useSyncHandleSheetSurface,
  type AdaptiveOverlayChangeEventDetails,
  type AdaptiveOverlayHandleLike,
  type UseAdaptiveOverlayResult,
} from "@/hooks/use-adaptive-overlay"
import {
  isVerticalEdge,
  resolveOverlayChildren,
  resolveOverlayShowCloseButton,
  type OverlayDrawerOptions,
  type OverlayDrawerSnapPointsConfig,
  type OverlaySheetOptions,
  type OverlaySheetSurfaceAdapter,
  type OverlayShowCloseButton,
  type OverlaySurfaceChangeEventDetails,
  type OverlaySurfacePayloadRenderFn,
  type OverlaySurfacePrimitiveActions,
  type OverlaySurfaceRenderProp,
  type SheetSurfaceOptInProps,
} from "@/lib/overlay-surface-contract"
import {
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useSlotRegistrationStore,
  type SlotRegistrationStore,
} from "@/lib/react-utils"
import {
  ResponsiveDefaultResponsiveContext,
  useResponsiveBreakpointConfig,
  useResponsiveDefaultEdge,
} from "@/lib/responsive-config-context"
import {
  compileResponsiveTable,
  getResolvedSurfaceEdge,
  isDevEnvironment,
  type Breakpoint,
  type EdgeDirection,
  type OverlayModalMode,
  type ResolvedSurfaceVariant,
  type ResponsiveModalProp,
} from "@/lib/responsive-engine"
import { subscribeNoop } from "@/lib/runtime-primitives"

export type AdaptivePopoverSurface = "popover" | "drawer" | "sheet"

export type AdaptivePopoverChangeEventDetails =
  | PopoverPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails

export type AdaptivePopoverActions = OverlaySurfacePrimitiveActions

export type AdaptivePopoverDrawerProps = OverlayDrawerOptions

export type AdaptivePopoverSheetProps = OverlaySheetOptions

export type AdaptivePopoverPopupState = Pick<
  PopoverPrimitive.Popup.State,
  "open" | "transitionStatus"
>

export type AdaptivePopoverTriggerState = PopoverPrimitive.Trigger.State

/**
 * Anchoring/positioning props applied exclusively on the `"popover"`
 * **Native Surface**. **Drawer** and **Sheet** anchoring is configured via
 * `responsive` **Edge Direction**.
 */
export type AdaptivePopoverPositioningProps = Pick<
  PopoverPrimitive.Positioner.Props,
  "align" | "alignOffset" | "side" | "sideOffset"
>

export interface AdaptivePopoverHandleLike<
  Payload = unknown,
> extends AdaptiveOverlayHandleLike<Payload> {
  readonly subscribeSurface?: ((listener: () => void) => () => void) | undefined
  readonly getSurfaceSnapshot?:
    | (() => {
        readonly activeSurface: string | null
        readonly activeEdge: EdgeDirection | null
      })
    | undefined
  readonly getServerSurfaceSnapshot?:
    | (() => {
        readonly activeSurface: string | null
        readonly activeEdge: EdgeDirection | null
      })
    | undefined
  readonly getPrimitiveHandle?:
    (<THandle>(key: string, factory: () => THandle) => THandle) | undefined
}

interface AdaptivePopoverBaseProps<Payload = unknown> {
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((open: boolean, eventDetails: AdaptivePopoverChangeEventDetails) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?: RefObject<AdaptivePopoverActions | null> | undefined
  /**
   * Modal behavior per **Surface**. Defaults to `{ popover: false, drawer: true, sheet: true }`.
   */
  readonly modal?: ResponsiveModalProp<AdaptivePopoverSurface> | undefined
  readonly handle?: AdaptivePopoverHandleLike<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  /** Options applied exclusively when resolved to the `"drawer"` **Surface**. */
  readonly drawerProps?: AdaptivePopoverDrawerProps | undefined
  readonly children?:
    ReactNode | OverlaySurfacePayloadRenderFn<Payload> | undefined
}

export type AdaptivePopoverProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> = AdaptivePopoverBaseProps<Payload> &
  SheetSurfaceOptInProps<
    "popover",
    OverlaySheetSurfaceAdapter,
    AdaptivePopoverSheetProps,
    TBreakpoint
  >

const ADAPTIVE_POPOVER_DEFAULT_MODAL: Readonly<
  Record<AdaptivePopoverSurface, OverlayModalMode>
> = Object.freeze({
  popover: false,
  drawer: true,
  sheet: true,
})

const EMPTY_SURFACE_SNAPSHOT = Object.freeze({
  activeSurface: null as string | null,
  activeEdge: null as EdgeDirection | null,
})

const EMPTY_INLINE_TRIGGER_IDS: readonly string[] = Object.freeze([])

const EMPTY_SNAP_POINTS: OverlayDrawerSnapPointsConfig = Object.freeze({
  snapPoints: undefined,
  snapPoint: undefined,
  defaultSnapPoint: undefined,
  onSnapPointChange: undefined,
  snapToSequentialPoints: undefined,
})

const POPOVER_FOOTER_CLOSE_BUTTON_CLASS =
  "any-pointer-coarse:min-h-11 any-pointer-coarse:min-w-11"

function getEmptySurfaceSnapshot() {
  return EMPTY_SURFACE_SNAPSHOT
}

function getEmptyInlineTriggerIds(): readonly string[] {
  return EMPTY_INLINE_TRIGGER_IDS
}

function isResponsivePopoverSurface(
  value: string | null | undefined,
): value is AdaptivePopoverSurface {
  return value === "popover" || value === "drawer" || value === "sheet"
}

function getPopoverPrimitiveHandle<Payload>(
  handle: AdaptivePopoverHandleLike<Payload> | undefined,
  active = true,
): PopoverPrimitive.Handle<Payload> | undefined {
  return handle !== undefined &&
    active &&
    handle.getPrimitiveHandle !== undefined
    ? handle.getPrimitiveHandle("popover", () =>
        PopoverPrimitive.createHandle<Payload>(),
      )
    : undefined
}

function getDrawerPrimitiveHandle<Payload>(
  handle: AdaptivePopoverHandleLike<Payload> | undefined,
  active = true,
): DrawerPrimitive.Handle<Payload> | undefined {
  return handle !== undefined &&
    active &&
    handle.getPrimitiveHandle !== undefined
    ? handle.getPrimitiveHandle("drawer", () =>
        DrawerPrimitive.createHandle<Payload>(),
      )
    : undefined
}

function getSheetPrimitiveHandle<Payload>(
  handle: AdaptivePopoverHandleLike<Payload> | undefined,
  active = true,
): DialogPrimitive.Handle<Payload> | undefined {
  return handle !== undefined &&
    active &&
    handle.getPrimitiveHandle !== undefined
    ? handle.getPrimitiveHandle("sheet", () =>
        DialogPrimitive.createHandle<Payload>(),
      )
    : undefined
}

interface InlineTriggerStore {
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => readonly string[]
  readonly register: (id: string) => () => void
}

function createInlineTriggerStore(): InlineTriggerStore {
  let ids: readonly string[] = EMPTY_INLINE_TRIGGER_IDS
  const listeners = new Set<() => void>()

  function notify() {
    for (const listener of [...listeners]) {
      if (listeners.has(listener)) {
        listener()
      }
    }
  }

  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getSnapshot() {
      return ids
    },
    register(inlineId) {
      if (!ids.includes(inlineId)) {
        ids = Object.freeze([...ids, inlineId])
        notify()
      }
      return () => {
        if (ids.includes(inlineId)) {
          const next = ids.filter((id) => id !== inlineId)
          ids =
            next.length === 0 ? EMPTY_INLINE_TRIGGER_IDS : Object.freeze(next)
          notify()
        }
      }
    },
  }
}

function resolveAnchoredTriggerId(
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

export interface AdaptivePopoverSurfaceState {
  readonly resolved: ResolvedSurfaceVariant<AdaptivePopoverSurface>
  readonly surface: AdaptivePopoverSurface
  readonly edge: EdgeDirection | undefined
  readonly modal: OverlayModalMode
}

interface AdaptivePopoverRuntimeContextValue {
  readonly sheetSurface: OverlaySheetSurfaceAdapter | undefined
  readonly sheetDisablePointerDismissal: boolean
  readonly closeRegistry: SlotRegistrationStore
  readonly registerInlineTrigger: ((id: string) => () => void) | undefined
  readonly handle: AdaptivePopoverHandleLike<unknown> | undefined
  readonly getTriggerProps: UseAdaptiveOverlayResult<"popover">["getTriggerProps"]
  readonly getContentProps: UseAdaptiveOverlayResult<"popover">["getContentProps"]
  readonly getDismissTriggerElement: () => HTMLElement | null
  readonly onOutsideDismissOpenChange: (
    open: boolean,
    eventDetails: OverlaySurfaceChangeEventDetails,
  ) => void
}

const AdaptivePopoverSurfaceContext =
  createContext<AdaptivePopoverSurfaceState | null>(null)
const AdaptivePopoverOpenContext = createContext<boolean | null>(null)
const AdaptivePopoverRuntimeContext =
  createContext<AdaptivePopoverRuntimeContextValue | null>(null)

function useAdaptivePopoverSurfaceContext(
  partName: string,
): AdaptivePopoverSurfaceState {
  const context = use(AdaptivePopoverSurfaceContext)
  if (context === null) {
    throw new Error(`${partName} must be used within an AdaptivePopover.`)
  }
  return context
}

function useAdaptivePopoverRuntimeContext(
  partName: string,
): AdaptivePopoverRuntimeContextValue {
  const context = use(AdaptivePopoverRuntimeContext)
  if (context === null) {
    throw new Error(`${partName} must be used within an AdaptivePopover.`)
  }
  return context
}

/** Reads the active Surface, Edge Direction, and modal policy inside `<AdaptivePopover>`. */
export function useAdaptivePopoverSurface(): AdaptivePopoverSurfaceState {
  return useAdaptivePopoverSurfaceContext("useAdaptivePopoverSurface")
}

export function AdaptivePopover<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>({
  responsive,
  sheetSurface,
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
}: AdaptivePopoverProps<Payload, TBreakpoint>) {
  const breakpointConfig = useResponsiveBreakpointConfig()
  const defaultEdge = useResponsiveDefaultEdge()
  const defaultResponsive =
    responsive === undefined
      ? use(ResponsiveDefaultResponsiveContext)
      : undefined
  const [inlineTriggerStore] = useState(createInlineTriggerStore)
  const closeRegistry = useSlotRegistrationStore()

  useSyncHandleSheetSurface(handle, sheetSurface)

  const overlay = useAdaptiveOverlay<"popover", Payload, TBreakpoint>({
    responsive,
    nativeSurface: "popover",
    allowSheet: sheetSurface !== undefined,
    open,
    defaultOpen,
    onOpenChange: onOpenChange as
      | ((
          open: boolean,
          eventDetails: AdaptiveOverlayChangeEventDetails,
        ) => void)
      | undefined,
    onOpenChangeComplete,
    modal,
    defaultModal: ADAPTIVE_POPOVER_DEFAULT_MODAL,
    handle,
    triggerId,
    defaultTriggerId,
    componentName: "AdaptivePopover",
  })

  useIsomorphicLayoutEffect(() => {
    if (actionsRef === undefined) {
      return
    }
    const currentActions = overlay.actionsRef.current
    actionsRef.current = currentActions
    return () => {
      if (actionsRef.current === currentActions) {
        actionsRef.current = null
      }
    }
  }, [actionsRef, overlay.actionsRef])

  const surface: AdaptivePopoverSurface =
    overlay.surface === "sheet" && sheetSurface !== undefined
      ? "sheet"
      : overlay.surface === "drawer"
        ? "drawer"
        : "popover"
  const edge: EdgeDirection | undefined =
    surface === "popover"
      ? undefined
      : (overlay.edge ??
        (surface === "drawer" ? defaultEdge.drawer : defaultEdge.sheet))

  const inlineTriggerIds = useSyncExternalStore(
    handle !== undefined && surface === "popover" && overlay.open
      ? inlineTriggerStore.subscribe
      : subscribeNoop,
    handle !== undefined && surface === "popover"
      ? inlineTriggerStore.getSnapshot
      : getEmptyInlineTriggerIds,
    getEmptyInlineTriggerIds,
  )

  const resolvedTriggerId =
    triggerId !== undefined
      ? triggerId
      : handle !== undefined
        ? overlay.activeTriggerId
        : undefined

  const resolvedAnchorTriggerId =
    handle !== undefined && surface === "popover"
      ? resolveAnchoredTriggerId(
          resolvedTriggerId,
          handle.getTriggerIds(),
          inlineTriggerIds,
        )
      : resolvedTriggerId

  const canAnchor =
    handle === undefined ||
    surface !== "popover" ||
    resolvedAnchorTriggerId !== null

  const closeForMissingAnchor = useEffectEvent(() => {
    overlay.close()
  })

  useEffect(() => {
    if (handle === undefined || surface !== "popover" || !overlay.open) {
      return
    }
    const anchorId = resolveAnchoredTriggerId(
      resolvedTriggerId,
      handle.getTriggerIds(),
      inlineTriggerIds,
    )
    if (anchorId !== null) {
      return
    }
    if (isDevEnvironment()) {
      console.warn(
        '[systheme] AdaptivePopover: Cannot open anchored "popover" Surface without a mounted trigger. Pass a mounted trigger id to `handle.open(triggerId)` or mount a single trigger as fallback; closing gracefully.',
      )
    }
    closeForMissingAnchor()
  }, [handle, inlineTriggerIds, overlay.open, resolvedTriggerId, surface])

  const compiled = compileResponsiveTable<
    AdaptivePopoverSurface,
    Readonly<Record<string, string>>
  >(responsive, "popover", {
    breakpoints: breakpointConfig.breakpoints,
    defaultEdge,
    defaultResponsive,
    ssrBreakpoint: breakpointConfig.ssrBreakpoint,
  })
  const hasVerticalDrawer = Object.values(compiled.table).some(
    (variant: ResolvedSurfaceVariant<AdaptivePopoverSurface>) =>
      variant.surface === "drawer" &&
      isVerticalEdge(getResolvedSurfaceEdge(variant)),
  )
  const hasSnapPoints =
    drawerProps?.snapPoints != null && drawerProps.snapPoints.length > 0
  const warnedSnapRef = useRef(false)

  useEffect(() => {
    if (
      !isDevEnvironment() ||
      !hasSnapPoints ||
      hasVerticalDrawer ||
      warnedSnapRef.current
    ) {
      return
    }
    warnedSnapRef.current = true
    console.warn(
      '[systheme] AdaptivePopover: `snapPoints` is only supported on vertical Drawer edges ("bottom" or "top"), but no configured Breakpoint resolves to a vertical Drawer. `snapPoints` props have been ignored.',
    )
  }, [hasSnapPoints, hasVerticalDrawer])

  const snapPointsProps: OverlayDrawerSnapPointsConfig = !hasSnapPoints
    ? EMPTY_SNAP_POINTS
    : surface === "drawer" && isVerticalEdge(edge)
      ? {
          snapPoints: drawerProps.snapPoints,
          snapPoint: drawerProps.snapPoint,
          defaultSnapPoint: drawerProps.defaultSnapPoint,
          onSnapPointChange: drawerProps.onSnapPointChange,
          snapToSequentialPoints: drawerProps.snapToSequentialPoints,
        }
      : surface === "drawer" &&
          hasVerticalDrawer &&
          drawerProps.snapPoint === undefined
        ? {
            ...EMPTY_SNAP_POINTS,
            defaultSnapPoint:
              drawerProps.defaultSnapPoint ?? drawerProps.snapPoints[0],
          }
        : EMPTY_SNAP_POINTS

  const rootProps = overlay.getRootProps()
  const drawerDisablePointerDismissal =
    drawerProps?.disablePointerDismissal ?? overlay.modal === false
  const sheetDisablePointerDismissal =
    sheetProps?.disablePointerDismissal ?? overlay.modal === false

  const activeTriggerIdRef = useRef(overlay.activeTriggerId)
  useIsomorphicLayoutEffect(() => {
    activeTriggerIdRef.current = overlay.activeTriggerId
  })

  const getDismissTriggerElement = useCallback((): HTMLElement | null => {
    const currentTriggerId = activeTriggerIdRef.current
    if (handle !== undefined && currentTriggerId !== null) {
      const registeredEl = handle.getTrigger(currentTriggerId)?.element
      if (registeredEl != null && registeredEl.isConnected) {
        return registeredEl
      }
    }
    return overlay.triggerRef.current
  }, [handle, overlay.triggerRef])

  const rootOnOpenChangeRef = useRef(rootProps.onOpenChange)
  useIsomorphicLayoutEffect(() => {
    rootOnOpenChangeRef.current = rootProps.onOpenChange
  })

  const onOutsideDismissOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: OverlaySurfaceChangeEventDetails) => {
      rootOnOpenChangeRef.current(nextOpen, eventDetails)
    },
    [],
  )

  const surfaceState = useMemo<AdaptivePopoverSurfaceState>(
    () => ({
      resolved: overlay.resolved,
      surface,
      edge,
      modal: overlay.modal,
    }),
    [edge, overlay.modal, overlay.resolved, surface],
  )

  const runtimeValue = useMemo<AdaptivePopoverRuntimeContextValue>(
    () => ({
      sheetSurface,
      sheetDisablePointerDismissal,
      closeRegistry,
      registerInlineTrigger:
        handle !== undefined ? inlineTriggerStore.register : undefined,
      handle: handle as AdaptivePopoverHandleLike<unknown> | undefined,
      getTriggerProps:
        overlay.getTriggerProps as UseAdaptiveOverlayResult<"popover">["getTriggerProps"],
      getContentProps: overlay.getContentProps,
      getDismissTriggerElement,
      onOutsideDismissOpenChange,
    }),
    [
      closeRegistry,
      getDismissTriggerElement,
      handle,
      inlineTriggerStore.register,
      onOutsideDismissOpenChange,
      overlay.getContentProps,
      overlay.getTriggerProps,
      sheetDisablePointerDismissal,
      sheetSurface,
    ],
  )

  const renderedChildren = resolveOverlayChildren(children, overlay.payload)

  let rootTree: ReactNode
  if (surface === "popover") {
    rootTree = (
      <PopoverSurfaceRoot
        open={canAnchor ? rootProps.open : false}
        modal={rootProps.modal}
        onOpenChange={
          rootProps.onOpenChange as PopoverPrimitive.Root.Props["onOpenChange"]
        }
        onOpenChangeComplete={rootProps.onOpenChangeComplete}
        actionsRef={rootProps.actionsRef}
        handle={getPopoverPrimitiveHandle(handle, true)}
        triggerId={resolvedAnchorTriggerId}
        defaultTriggerId={defaultTriggerId}
      >
        {renderedChildren}
      </PopoverSurfaceRoot>
    )
  } else if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetRoot = sheetSurface.Root
    rootTree = (
      <SheetRoot
        open={rootProps.open}
        modal={rootProps.modal}
        disablePointerDismissal={sheetDisablePointerDismissal}
        onOpenChange={rootProps.onOpenChange}
        onOpenChangeComplete={rootProps.onOpenChangeComplete}
        actionsRef={rootProps.actionsRef}
        handle={getSheetPrimitiveHandle(handle, true)}
        triggerId={resolvedTriggerId}
        defaultTriggerId={defaultTriggerId}
      >
        {renderedChildren}
      </SheetRoot>
    )
  } else {
    rootTree = (
      <DrawerSurfaceRoot
        open={rootProps.open}
        edge={edge}
        modal={rootProps.modal}
        swipeDirection={overlay.drawerSwipeDirection}
        showSwipeHandle={drawerProps?.showSwipeHandle}
        disablePointerDismissal={drawerDisablePointerDismissal}
        onOpenChange={
          rootProps.onOpenChange as DrawerPrimitive.Root.Props["onOpenChange"]
        }
        onOpenChangeComplete={rootProps.onOpenChangeComplete}
        actionsRef={rootProps.actionsRef}
        handle={getDrawerPrimitiveHandle(handle, true)}
        triggerId={resolvedTriggerId}
        defaultTriggerId={defaultTriggerId}
        snapPoints={snapPointsProps.snapPoints}
        snapPoint={snapPointsProps.snapPoint}
        defaultSnapPoint={snapPointsProps.defaultSnapPoint}
        onSnapPointChange={
          snapPointsProps.onSnapPointChange as DrawerPrimitive.Root.Props["onSnapPointChange"]
        }
        snapToSequentialPoints={snapPointsProps.snapToSequentialPoints}
      >
        {renderedChildren}
      </DrawerSurfaceRoot>
    )
  }

  return (
    <AdaptivePopoverSurfaceContext value={surfaceState}>
      <AdaptivePopoverOpenContext value={overlay.open}>
        <AdaptivePopoverRuntimeContext value={runtimeValue}>
          {rootTree}
        </AdaptivePopoverRuntimeContext>
      </AdaptivePopoverOpenContext>
    </AdaptivePopoverSurfaceContext>
  )
}

/**
 * Props for `AdaptivePopoverTrigger`. Hover-open props (`openOnHover`,
 * `delay`, `closeDelay`) apply exclusively on the `"popover"` **Native Surface**
 * and are ignored on `"drawer"` and `"sheet"`.
 */
export interface AdaptivePopoverTriggerProps<Payload = unknown> extends Omit<
  PopoverPrimitive.Trigger.Props<Payload>,
  "handle"
> {
  readonly handle?: AdaptivePopoverHandleLike<Payload> | undefined
  readonly sheetSurface?: OverlaySheetSurfaceAdapter | undefined
}

export function AdaptivePopoverTrigger<Payload = unknown>({
  handle: handleProp,
  sheetSurface: sheetSurfaceProp,
  id: idProp,
  payload,
  openOnHover,
  delay,
  closeDelay,
  onClick,
  ref,
  ...props
}: AdaptivePopoverTriggerProps<Payload>) {
  const surfaceContext = use(AdaptivePopoverSurfaceContext)
  const runtimeContext = use(AdaptivePopoverRuntimeContext)
  const generatedId = useId()
  const isDetached = handleProp !== undefined

  if (!isDetached && (surfaceContext === null || runtimeContext === null)) {
    throw new Error(
      "AdaptivePopoverTrigger must be used within AdaptivePopover or provided with a handle.",
    )
  }

  const surfaceSnapshot = useSyncExternalStore(
    handleProp?.subscribeSurface ?? subscribeNoop,
    handleProp?.getSurfaceSnapshot ?? getEmptySurfaceSnapshot,
    handleProp?.getServerSurfaceSnapshot ?? getEmptySurfaceSnapshot,
  )

  const handleSheetSurface = useHandleSheetSurface(
    handleProp,
    isDetached && sheetSurfaceProp === undefined,
  )
  const resolvedSheetSurface =
    !isDetached && runtimeContext !== null
      ? runtimeContext.sheetSurface
      : (sheetSurfaceProp ?? handleSheetSurface)

  const rawSurface: AdaptivePopoverSurface =
    !isDetached && surfaceContext !== null
      ? surfaceContext.surface
      : isResponsivePopoverSurface(surfaceSnapshot.activeSurface)
        ? surfaceSnapshot.activeSurface
        : "popover"
  const surface: AdaptivePopoverSurface =
    rawSurface === "sheet" && resolvedSheetSurface === undefined
      ? "drawer"
      : rawSurface
  const edge: EdgeDirection | undefined =
    surface === "popover"
      ? undefined
      : !isDetached && surfaceContext !== null
        ? surfaceContext.edge
        : (surfaceSnapshot.activeEdge ?? undefined)

  const registerInlineTrigger = !isDetached
    ? runtimeContext?.registerInlineTrigger
    : undefined
  const resolvedId =
    idProp ??
    (isDetached || registerInlineTrigger !== undefined
      ? generatedId
      : undefined)

  const elementRef = useRef<HTMLButtonElement | null>(null)
  const payloadRef = useRef(payload)
  const unregisterRef = useRef<(() => void) | null>(null)

  useIsomorphicLayoutEffect(() => {
    if (!isDetached || handleProp === undefined || resolvedId === undefined) {
      unregisterRef.current?.()
      unregisterRef.current = null
      return
    }
    unregisterRef.current = handleProp.registerTrigger(resolvedId, {
      payload: payloadRef.current,
      element: elementRef.current,
    })
    return () => {
      unregisterRef.current?.()
      unregisterRef.current = null
    }
  }, [handleProp, isDetached, resolvedId])

  useIsomorphicLayoutEffect(() => {
    payloadRef.current = payload
    if (!isDetached || handleProp === undefined || resolvedId === undefined) {
      return
    }
    unregisterRef.current = handleProp.registerTrigger(resolvedId, {
      payload,
      element: elementRef.current,
    })
  }, [handleProp, isDetached, payload, resolvedId])

  useIsomorphicLayoutEffect(() => {
    if (
      isDetached ||
      registerInlineTrigger === undefined ||
      resolvedId === undefined
    ) {
      return
    }
    return registerInlineTrigger(resolvedId)
  }, [isDetached, registerInlineTrigger, resolvedId])

  const attachDetachedRef = useCallback(
    (node: HTMLButtonElement | null) => {
      elementRef.current = node
      if (isDetached && handleProp !== undefined && resolvedId !== undefined) {
        if (node !== null) {
          unregisterRef.current = handleProp.registerTrigger(resolvedId, {
            payload: payloadRef.current,
            element: node,
          })
        } else {
          unregisterRef.current?.()
          unregisterRef.current = null
        }
      }
    },
    [handleProp, isDetached, resolvedId],
  )

  const detachedMergedRef = useMergedRefs<HTMLButtonElement>(
    attachDetachedRef,
    ref,
  )

  const inlineTriggerProps =
    !isDetached && runtimeContext !== null
      ? runtimeContext.getTriggerProps({
          id: resolvedId,
          payload,
          onClick: onClick as
            ((event: MouseEvent<HTMLElement>) => void) | undefined,
        })
      : undefined

  const triggerRef = useMergedRefs<HTMLButtonElement>(
    inlineTriggerProps !== undefined
      ? (inlineTriggerProps.ref as Ref<HTMLButtonElement>)
      : detachedMergedRef,
    inlineTriggerProps !== undefined ? ref : undefined,
  )
  const triggerOnClick =
    inlineTriggerProps !== undefined
      ? (inlineTriggerProps.onClick as ComponentProps<"button">["onClick"])
      : onClick

  if (surface === "popover") {
    return (
      <PopoverSurfaceTrigger
        ref={triggerRef as Ref<HTMLButtonElement>}
        id={resolvedId}
        handle={getPopoverPrimitiveHandle(handleProp, isDetached)}
        payload={payload}
        openOnHover={openOnHover}
        delay={delay}
        closeDelay={closeDelay}
        onClick={triggerOnClick}
        {...props}
      />
    )
  }

  if (surface === "sheet" && resolvedSheetSurface !== undefined) {
    const SheetTrigger = resolvedSheetSurface.Trigger
    return (
      <SheetTrigger
        edge={edge}
        ref={triggerRef as Ref<HTMLButtonElement>}
        id={resolvedId}
        handle={getSheetPrimitiveHandle(handleProp, isDetached)}
        payload={payload}
        onClick={triggerOnClick}
        {...(props as Omit<
          Parameters<OverlaySheetSurfaceAdapter["Trigger"]>[0],
          "edge" | "ref" | "id" | "handle" | "payload" | "onClick"
        >)}
      />
    )
  }

  return (
    <DrawerSurfaceTrigger
      edge={edge}
      ref={triggerRef as Ref<HTMLButtonElement>}
      id={resolvedId}
      handle={getDrawerPrimitiveHandle(handleProp, isDetached)}
      payload={payload}
      onClick={triggerOnClick}
      {...(props as Omit<
        ComponentProps<typeof DrawerSurfaceTrigger<Payload>>,
        "edge" | "ref" | "id" | "handle" | "payload" | "onClick"
      >)}
    />
  )
}

export interface AdaptivePopoverContentProps
  extends
    Omit<PopoverPrimitive.Popup.Props, "className" | "style" | "render">,
    AdaptivePopoverPositioningProps {
  /**
   * Controls corner close-button visibility exclusively on adapted `"drawer"`
   * and `"sheet"` **Surfaces** (`true` on `"sheet"`, `false` on `"drawer"` by
   * default); ignored on `"popover"`.
   */
  readonly showCloseButton?:
    OverlayShowCloseButton<"drawer" | "sheet"> | undefined
  /**
   * Custom icon rendered inside the corner close button on adapted `"drawer"`
   * and `"sheet"` **Surfaces**; ignored on `"popover"`.
   */
  readonly closeIcon?: ReactNode | undefined
  /**
   * String-only CSS classes forwarded to unmodified stock `PopoverContent`,
   * `DrawerContent`, or `SheetContent` (ADR-0002; function-form `className` is
   * intentionally omitted to avoid forking host primitives).
   */
  readonly className?: string | undefined
  /**
   * CSS classes applied exclusively to the adapted **Drawer** and **Sheet**
   * inner layout shell (`[data-slot="adaptive-popover-inner"]`); ignored on
   * the `"popover"` **Native Surface**.
   */
  readonly innerClassName?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: AdaptivePopoverPopupState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, AdaptivePopoverPopupState>
    | undefined
}

export function AdaptivePopoverContent({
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
}: AdaptivePopoverContentProps) {
  const { surface, edge, modal } = useAdaptivePopoverSurfaceContext(
    "AdaptivePopoverContent",
  )
  const open = use(AdaptivePopoverOpenContext) ?? false
  const {
    sheetSurface,
    sheetDisablePointerDismissal,
    closeRegistry,
    handle,
    getContentProps,
    getDismissTriggerElement,
    onOutsideDismissOpenChange,
  } = useAdaptivePopoverRuntimeContext("AdaptivePopoverContent")

  const warnedModalCloseRef = useRef(false)
  useEffect(() => {
    if (
      !isDevEnvironment() ||
      !open ||
      surface !== "popover" ||
      modal === false ||
      warnedModalCloseRef.current
    ) {
      return
    }
    const runCheck = () => {
      if (warnedModalCloseRef.current || closeRegistry.getHasRegistered()) {
        return
      }
      warnedModalCloseRef.current = true
      console.warn(
        '[systheme] AdaptivePopover: `modal` is enabled on the "popover" Surface, but no <AdaptivePopoverClose> is mounted inside <AdaptivePopoverContent>. Base UI only enables modal focus trapping on Popover when a Close part is rendered inside the popup (you can visually hide it with screen-reader-only styling).',
      )
    }
    if (typeof requestAnimationFrame === "function") {
      const frameId = requestAnimationFrame(runCheck)
      return () => {
        cancelAnimationFrame(frameId)
      }
    }
    runCheck()
    return undefined
  }, [closeRegistry, modal, open, surface])

  const contentProps = getContentProps({
    finalFocus,
  })
  const mergedContentRef = useMergedRefs<HTMLDivElement>(
    contentProps.ref as Ref<HTMLDivElement>,
    ref,
  )

  if (surface === "popover") {
    return (
      <PopoverSurfaceContent
        ref={mergedContentRef}
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        initialFocus={initialFocus}
        finalFocus={contentProps.finalFocus}
        data-adaptive-swapped={contentProps["data-adaptive-swapped"]}
        open={open}
        modal={modal}
        componentName="AdaptivePopover"
        className={className}
        style={style}
        render={render}
        {...props}
      >
        {children}
      </PopoverSurfaceContent>
    )
  }

  const resolvedShowClose = resolveOverlayShowCloseButton(
    showCloseButton,
    surface,
  )

  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetContent = sheetSurface.Content
    return (
      <SheetContent
        edge={edge ?? "right"}
        modal={modal}
        open={open}
        disablePointerDismissal={sheetDisablePointerDismissal}
        showCloseButton={resolvedShowClose}
        closeIcon={closeIcon}
        componentName="AdaptivePopover"
        innerDataSlot="adaptive-popover-inner"
        padUnstructured
        innerClassName={innerClassName}
        initialFocus={initialFocus}
        finalFocus={contentProps.finalFocus}
        data-adaptive-swapped={contentProps["data-adaptive-swapped"]}
        onOutsideDismissOpenChange={onOutsideDismissOpenChange}
        outsideDismissHandle={handle}
        getDismissTriggerElement={getDismissTriggerElement}
        className={className}
        ref={mergedContentRef}
        render={render as OverlaySurfaceRenderProp | undefined}
        {...(props as Omit<
          Parameters<OverlaySheetSurfaceAdapter["Content"]>[0],
          | "edge"
          | "modal"
          | "open"
          | "disablePointerDismissal"
          | "showCloseButton"
          | "closeIcon"
          | "componentName"
          | "innerDataSlot"
          | "padUnstructured"
          | "innerClassName"
          | "initialFocus"
          | "finalFocus"
          | "className"
          | "ref"
          | "render"
        >)}
      >
        {children}
      </SheetContent>
    )
  }

  return (
    <DrawerSurfaceContent
      edge={edge ?? "bottom"}
      open={open}
      showCloseButton={resolvedShowClose}
      closeIcon={closeIcon}
      componentName="AdaptivePopover"
      innerDataSlot="adaptive-popover-inner"
      padUnstructured
      innerClassName={innerClassName}
      initialFocus={initialFocus}
      finalFocus={contentProps.finalFocus}
      data-adaptive-swapped={contentProps["data-adaptive-swapped"]}
      className={className}
      style={style as ComponentProps<typeof DrawerSurfaceContent>["style"]}
      render={render as ComponentProps<typeof DrawerSurfaceContent>["render"]}
      ref={mergedContentRef}
      {...(props as Omit<
        ComponentProps<typeof DrawerSurfaceContent>,
        | "edge"
        | "open"
        | "showCloseButton"
        | "closeIcon"
        | "componentName"
        | "innerDataSlot"
        | "padUnstructured"
        | "innerClassName"
        | "initialFocus"
        | "finalFocus"
        | "className"
        | "style"
        | "render"
        | "ref"
      >)}
    >
      {children}
    </DrawerSurfaceContent>
  )
}

export type AdaptivePopoverHeaderProps = ComponentProps<"div">

export function AdaptivePopoverHeader({
  className,
  ...props
}: AdaptivePopoverHeaderProps) {
  const { surface, edge } = useAdaptivePopoverSurfaceContext(
    "AdaptivePopoverHeader",
  )
  const { sheetSurface } = useAdaptivePopoverRuntimeContext(
    "AdaptivePopoverHeader",
  )

  if (surface === "popover") {
    return <PopoverSurfaceHeader className={className} {...props} />
  }
  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetHeader = sheetSurface.Header
    return <SheetHeader edge={edge} className={className} {...props} />
  }
  return <DrawerSurfaceHeader edge={edge} className={className} {...props} />
}

export type AdaptivePopoverTitleProps = PopoverPrimitive.Title.Props

export function AdaptivePopoverTitle(props: AdaptivePopoverTitleProps) {
  const { surface, edge } = useAdaptivePopoverSurfaceContext(
    "AdaptivePopoverTitle",
  )
  const { sheetSurface } = useAdaptivePopoverRuntimeContext(
    "AdaptivePopoverTitle",
  )

  if (surface === "popover") {
    return <PopoverSurfaceTitle {...props} />
  }
  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetTitle = sheetSurface.Title
    return (
      <SheetTitle
        edge={edge}
        {...(props as Omit<
          Parameters<OverlaySheetSurfaceAdapter["Title"]>[0],
          "edge"
        >)}
      />
    )
  }
  return (
    <DrawerSurfaceTitle
      edge={edge}
      {...(props as Omit<ComponentProps<typeof DrawerSurfaceTitle>, "edge">)}
    />
  )
}

export type AdaptivePopoverDescriptionProps = PopoverPrimitive.Description.Props

export function AdaptivePopoverDescription(
  props: AdaptivePopoverDescriptionProps,
) {
  const { surface, edge } = useAdaptivePopoverSurfaceContext(
    "AdaptivePopoverDescription",
  )
  const { sheetSurface } = useAdaptivePopoverRuntimeContext(
    "AdaptivePopoverDescription",
  )

  if (surface === "popover") {
    return <PopoverSurfaceDescription {...props} />
  }
  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetDescription = sheetSurface.Description
    return (
      <SheetDescription
        edge={edge}
        {...(props as Omit<
          Parameters<OverlaySheetSurfaceAdapter["Description"]>[0],
          "edge"
        >)}
      />
    )
  }
  return (
    <DrawerSurfaceDescription
      edge={edge}
      {...(props as Omit<
        ComponentProps<typeof DrawerSurfaceDescription>,
        "edge"
      >)}
    />
  )
}

export type AdaptivePopoverBodyProps = ComponentProps<"div">

export function AdaptivePopoverBody({
  className,
  ...props
}: AdaptivePopoverBodyProps) {
  const { surface, edge } = useAdaptivePopoverSurfaceContext(
    "AdaptivePopoverBody",
  )
  const { sheetSurface } = useAdaptivePopoverRuntimeContext(
    "AdaptivePopoverBody",
  )

  if (surface === "popover") {
    return (
      <PopoverSurfaceBody
        dataSlot="adaptive-popover-body"
        className={cn("-mx-2.5 -my-1 px-2.5 py-1", className)}
        {...props}
      />
    )
  }
  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetBody = sheetSurface.Body
    return (
      <SheetBody
        dataSlot="adaptive-popover-body"
        edge={edge}
        className={className}
        {...props}
      />
    )
  }
  return (
    <DrawerSurfaceBody
      dataSlot="adaptive-popover-body"
      edge={edge}
      className={className}
      {...props}
    />
  )
}

export interface AdaptivePopoverFooterProps extends ComponentProps<"div"> {
  /**
   * Renders a built-in `"Close"` action button with `>= 44×44 px` coarse-pointer
   * touch-target sizing across all **Surfaces**. Defaults to `false`.
   */
  readonly showCloseButton?: boolean | undefined
}

export function AdaptivePopoverFooter({
  showCloseButton = false,
  className,
  children,
  ...props
}: AdaptivePopoverFooterProps) {
  const { surface, edge } = useAdaptivePopoverSurfaceContext(
    "AdaptivePopoverFooter",
  )
  const { sheetSurface, closeRegistry } = useAdaptivePopoverRuntimeContext(
    "AdaptivePopoverFooter",
  )

  useIsomorphicLayoutEffect(() => {
    if (surface !== "popover" || !showCloseButton) {
      return
    }
    return closeRegistry.register()
  }, [closeRegistry, showCloseButton, surface])

  if (surface === "popover") {
    return (
      <PopoverSurfaceFooter
        data-slot="adaptive-popover-footer"
        showCloseButton={false}
        className={cn(
          "flex shrink-0 flex-row items-center justify-end gap-2 pt-2",
          className,
        )}
        {...props}
      >
        {children}
        {showCloseButton ? (
          <PopoverSurfaceClose
            data-slot="popover-close"
            render={
              <Button
                variant="outline"
                className={POPOVER_FOOTER_CLOSE_BUTTON_CLASS}
              />
            }
          >
            Close
          </PopoverSurfaceClose>
        ) : null}
      </PopoverSurfaceFooter>
    )
  }
  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetFooter = sheetSurface.Footer
    return (
      <SheetFooter
        edge={edge}
        showCloseButton={showCloseButton}
        className={className}
        {...props}
      >
        {children}
      </SheetFooter>
    )
  }
  return (
    <DrawerSurfaceFooter
      edge={edge}
      showCloseButton={showCloseButton}
      className={className}
      {...props}
    >
      {children}
    </DrawerSurfaceFooter>
  )
}

export type AdaptivePopoverCloseProps = PopoverPrimitive.Close.Props

export function AdaptivePopoverClose({ ...props }: AdaptivePopoverCloseProps) {
  const { surface, edge } = useAdaptivePopoverSurfaceContext(
    "AdaptivePopoverClose",
  )
  const { sheetSurface, closeRegistry } = useAdaptivePopoverRuntimeContext(
    "AdaptivePopoverClose",
  )

  useIsomorphicLayoutEffect(() => {
    if (surface !== "popover") {
      return
    }
    return closeRegistry.register()
  }, [closeRegistry, surface])

  if (surface === "popover") {
    return <PopoverSurfaceClose data-slot="popover-close" {...props} />
  }
  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetClose = sheetSurface.Close
    return (
      <SheetClose
        edge={edge}
        {...(props as Omit<
          Parameters<OverlaySheetSurfaceAdapter["Close"]>[0],
          "edge"
        >)}
      />
    )
  }
  return (
    <DrawerSurfaceClose
      edge={edge}
      {...(props as Omit<ComponentProps<typeof DrawerSurfaceClose>, "edge">)}
    />
  )
}
