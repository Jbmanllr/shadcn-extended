"use client"

import {
  createContext,
  use,
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { useCompiledResponsiveSurface } from "@/hooks/use-responsive-surface"
import { useResponsiveConfig } from "@/lib/responsive-config-context"
import {
  compileResponsiveTable,
  isEdgeDirection,
  resolveSurfaceEdge,
  type Breakpoint,
  type CompiledResponsiveTable,
  type DrawerSwipeDirection,
  type EdgeDirection,
  type OverlayModalMode,
  type ResolvedSurfaceVariant,
  type ResponsiveInput,
  type ResponsiveModalProp,
} from "@/lib/responsive-engine"
import {
  useResponsiveOverlayHandleSnapshot,
  type ResponsiveOverlayHandle,
  type ResponsiveOverlayHandleRootBridge,
  type ResponsiveOverlayHandleSnapshot,
  type ResponsiveOverlayPayloadRenderFn,
} from "@/lib/responsive-overlay-handle"
import {
  containsElementOfType,
  createOverlayChangeEventDetails,
  extractPlainText,
  hasAccessibleDialogName,
  hasVerticalDrawerInTable,
  isDevEnvironment,
  isDrawerSwipeDirection,
  isOpenTriggerKey,
  isVerticalEdge,
  mergeRefs,
  partitionElementChildren,
  resolveAnchoredTriggerId,
  resolveAndFocusTarget,
  resolveDrawerSnapPoints,
  resolveFinalFocusTarget,
  resolveForcedNativeNonModal,
  resolveSurfaceModal,
  toBooleanModal,
  useAccessibleDialogNameWarning,
  useAnchoredNativeTriggerGuard,
  useDevModalPopoverCloseWarning,
  useDevPostOpenCheck,
  useDrawerSnapPointsGuard,
  useInlineTriggerRegistry,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useNativeOverlayLifecycle,
  useTitleRegistry,
  type AnchoredNativeTriggerGuardResult,
  type CreateOverlayChangeEventDetailsOptions,
  type DrawerSnapPoint,
  type DrawerSnapPointsConfig,
  type InlineTriggerRegistry,
  type PartitionElementChildrenOptions,
  type PartitionedElementChildren,
  type ResolveAndFocusTargetOptions,
  type ResolvedDrawerSnapPointsResult,
  type ResolvedFinalFocusTarget,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveOverlayFinalFocusInteractionType,
  type ResponsiveOverlayPrimitiveActions,
  type ResponsiveSheetOptions,
  type SyntheticOverlayChangeEventDetails,
  type TitleRegistryResult,
  type UseAccessibleDialogNameWarningOptions,
  type UseAnchoredNativeTriggerGuardOptions,
  type UseDevModalPopoverCloseWarningOptions,
  type UseDevPostOpenCheckOptions,
  type UseNativeOverlayLifecycleOptions,
} from "@/lib/responsive-overlay-helpers"

export {
  containsElementOfType,
  createOverlayChangeEventDetails,
  extractPlainText,
  hasAccessibleDialogName,
  hasVerticalDrawerInTable,
  isDevEnvironment,
  isOpenTriggerKey,
  isVerticalEdge,
  mergeRefs,
  partitionElementChildren,
  resolveAnchoredTriggerId,
  resolveAndFocusTarget,
  resolveDrawerSnapPoints,
  resolveFinalFocusTarget,
  resolveForcedNativeNonModal,
  resolveSurfaceModal,
  toBooleanModal,
  useAccessibleDialogNameWarning,
  useAnchoredNativeTriggerGuard,
  useDevModalPopoverCloseWarning,
  useDevPostOpenCheck,
  useDrawerSnapPointsGuard,
  useInlineTriggerRegistry,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useNativeOverlayLifecycle,
  useTitleRegistry,
  type AnchoredNativeTriggerGuardResult,
  type CreateOverlayChangeEventDetailsOptions,
  type DrawerSnapPoint,
  type DrawerSnapPointsConfig,
  type InlineTriggerRegistry,
  type PartitionElementChildrenOptions,
  type PartitionedElementChildren,
  type ResolveAndFocusTargetOptions,
  type ResolvedDrawerSnapPointsResult,
  type ResolvedFinalFocusTarget,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveOverlayFinalFocusInteractionType,
  type ResponsiveOverlayPrimitiveActions,
  type ResponsiveSheetOptions,
  type SyntheticOverlayChangeEventDetails,
  type TitleRegistryResult,
  type UseAccessibleDialogNameWarningOptions,
  type UseAnchoredNativeTriggerGuardOptions,
  type UseDevModalPopoverCloseWarningOptions,
  type UseDevPostOpenCheckOptions,
  type UseNativeOverlayLifecycleOptions,
}

function getDrawerPrimitiveHandle<Payload = unknown>(
  handle: ResponsiveOverlayHandle<Payload> | undefined,
  active: boolean,
): DrawerPrimitive.Handle<Payload> | undefined {
  return handle !== undefined && active
    ? handle.getPrimitiveHandle("drawer", () =>
        DrawerPrimitive.createHandle<Payload>(),
      )
    : undefined
}

function getSheetPrimitiveHandle<Payload = unknown>(
  handle: ResponsiveOverlayHandle<Payload> | undefined,
  active: boolean,
): DialogPrimitive.Handle<Payload> | undefined {
  return handle !== undefined && active
    ? handle.getPrimitiveHandle("sheet", () =>
        DialogPrimitive.createHandle<Payload>(),
      )
    : undefined
}

export interface ResolveOverlayTriggerSurfaceOptions<S extends string> {
  readonly isDetached: boolean
  readonly overlayContext: ResponsiveOverlayContextValue | null
  readonly handleSnapshot: ResponsiveOverlayHandleSnapshot<unknown>
  readonly isSurface: (value: string | null | undefined) => value is S
  readonly fallbackSurface: S
}

export interface ResolvedOverlayTriggerSurface<S extends string> {
  readonly surface: S
  readonly edge: EdgeDirection | undefined
}

/**
 * Resolves the active Surface and Edge Direction for an inline or detached
 * overlay trigger. Always checks `!isDetached && overlayContext !== null`
 * first so detached triggers rendered inside a nested parent overlay never
 * inherit the parent overlay's Surface or Edge Direction.
 */
export function resolveOverlayTriggerSurface<S extends string>({
  isDetached,
  overlayContext,
  handleSnapshot,
  isSurface,
  fallbackSurface,
}: ResolveOverlayTriggerSurfaceOptions<S>): ResolvedOverlayTriggerSurface<S> {
  if (
    !isDetached &&
    overlayContext !== null &&
    isSurface(overlayContext.state.surface)
  ) {
    const surface = overlayContext.state.surface
    return {
      surface,
      edge:
        surface === "drawer" || surface === "sheet"
          ? overlayContext.state.edge
          : undefined,
    }
  }

  const surface = isSurface(handleSnapshot.activeSurface)
    ? handleSnapshot.activeSurface
    : fallbackSurface
  const edge =
    surface === "drawer" || surface === "sheet"
      ? (handleSnapshot.activeEdge ?? undefined)
      : undefined

  return { surface, edge }
}

export interface OverlayPrimitiveHandleLike<Payload = unknown> {
  open(triggerId: string | null): void
  openWithPayload?(payload: Payload): void
  close(): void
}

interface OverlayPrimitiveHandleBridgeState<Payload = unknown> {
  activeHandle: OverlayPrimitiveHandleLike<Payload> | null
  anchored: boolean
  inlineTriggerIds: readonly string[]
}

export interface OverlayPrimitiveHandleBridge<Payload = unknown> {
  /** Pass to `useResponsiveOverlayController({ primitiveHandleAdapter })`. */
  readonly adapter: ResponsiveOverlayHandleRootBridge<Payload> | undefined
  /** Internal state updater invoked by `useSyncOverlayPrimitiveHandle`. */
  readonly syncState: (next: OverlayPrimitiveHandleBridgeState<Payload>) => void
}

const EMPTY_INLINE_TRIGGER_IDS: readonly string[] = Object.freeze([])

/**
 * Creates a reusable `ResponsiveOverlayHandleRootBridge` for Tier 1–3 overlays
 * so roots do not repeat per-Surface `primitiveHandleAdapter` boilerplate.
 * Pair with `useSyncOverlayPrimitiveHandle` after resolving the active Surface.
 */
export function useOverlayPrimitiveHandleBridge<Payload = unknown>(
  handle: ResponsiveOverlayHandle<Payload> | undefined,
): OverlayPrimitiveHandleBridge<Payload> {
  const handleRef = useRef(handle)
  const stateRef = useRef<OverlayPrimitiveHandleBridgeState<Payload>>({
    activeHandle: null,
    anchored: false,
    inlineTriggerIds: EMPTY_INLINE_TRIGGER_IDS,
  })

  useIsomorphicLayoutEffect(() => {
    handleRef.current = handle
  }, [handle])

  const syncState = useCallback(
    (next: OverlayPrimitiveHandleBridgeState<Payload>) => {
      stateRef.current = next
    },
    [],
  )

  const stableAdapter = useMemo<
    ResponsiveOverlayHandleRootBridge<Payload>
  >(() => {
    const openAnchored = (
      activeHandle: OverlayPrimitiveHandleLike<Payload>,
      requestedTriggerId: string | null,
      inlineTriggerIds: readonly string[],
    ): boolean => {
      const currentHandle = handleRef.current
      if (currentHandle === undefined) {
        return false
      }
      const anchorId = resolveAnchoredTriggerId(
        requestedTriggerId,
        currentHandle.getTriggerIds(),
        inlineTriggerIds,
      )
      if (anchorId === null) {
        return false
      }
      try {
        activeHandle.open(anchorId)
        return true
      } catch (error) {
        // Base UI throws when an anchored trigger unmounts mid-commit before registration settles.
        if (error instanceof Error && error.message.includes("Base UI")) {
          return false
        }
        throw error
      }
    }

    return {
      open(nextTriggerId) {
        const { activeHandle, anchored, inlineTriggerIds } = stateRef.current
        if (activeHandle === null) {
          return false
        }
        if (anchored) {
          return openAnchored(activeHandle, nextTriggerId, inlineTriggerIds)
        }
        activeHandle.open(nextTriggerId)
        return true
      },
      openWithPayload(nextPayload) {
        const { activeHandle, anchored, inlineTriggerIds } = stateRef.current
        if (activeHandle === null) {
          return false
        }
        if (anchored) {
          return openAnchored(activeHandle, null, inlineTriggerIds)
        }
        if (typeof activeHandle.openWithPayload === "function") {
          activeHandle.openWithPayload(nextPayload)
          return true
        }
        return false
      },
      close() {
        const { activeHandle } = stateRef.current
        if (activeHandle === null) {
          return false
        }
        activeHandle.close()
        return true
      },
    }
  }, [])

  return {
    adapter: handle !== undefined ? stableAdapter : undefined,
    syncState,
  }
}

export interface SyncOverlayPrimitiveHandleOptions {
  readonly anchored?: boolean | undefined
  readonly inlineTriggerIds?: readonly string[] | undefined
}

/**
 * Synchronizes the currently mounted Surface's Base UI primitive handle into an
 * `OverlayPrimitiveHandleBridge` inside a layout effect.
 */
export function useSyncOverlayPrimitiveHandle<Payload = unknown>(
  bridge: OverlayPrimitiveHandleBridge<Payload>,
  activeHandle: OverlayPrimitiveHandleLike<Payload> | null,
  options?: SyncOverlayPrimitiveHandleOptions,
): void {
  const anchored = options?.anchored ?? false
  const inlineTriggerIds = options?.inlineTriggerIds ?? EMPTY_INLINE_TRIGGER_IDS
  const { syncState } = bridge

  useIsomorphicLayoutEffect(() => {
    syncState({
      activeHandle,
      anchored,
      inlineTriggerIds,
    })
  }, [activeHandle, anchored, inlineTriggerIds, syncState])
}

export interface UseDetachedOverlayTriggerOptions<
  Payload = unknown,
  TElement extends HTMLElement = HTMLElement,
> {
  readonly handle: ResponsiveOverlayHandle<Payload> | undefined
  readonly id: string | undefined
  readonly payload: Payload | undefined
  readonly overlayContext: ResponsiveOverlayContextValue | null
  readonly userRef: Ref<TElement> | undefined
  readonly registerInlineTrigger?:
    ((triggerId: string) => () => void) | undefined
}

export interface UseDetachedOverlayTriggerResult<
  TElement extends HTMLElement = HTMLElement,
> {
  readonly triggerId: string | undefined
  readonly triggerRef: (node: TElement | null) => () => void
  readonly isDetached: boolean
}

/**
 * Shared leak-free trigger registration hook for all responsive overlays:
 * - Tracks and invokes the latest `registerTrigger` cleanup across re-renders,
 *   prop changes, surface swaps, StrictMode double-invocations, and unmounts
 *   so `handle.getTriggerIds()` never retains stale IDs or leaked DOM nodes.
 * - Registers inline trigger IDs when an anchored overlay also uses a handle.
 * - Captures inline trigger DOM elements for post-swap `finalFocus` using the
 *   stable `setTriggerElement` callback without detaching refs on state updates.
 * - Avoids double unregister/register churn on mount and inline `payload` updates.
 */
export function useDetachedOverlayTrigger<
  Payload = unknown,
  TElement extends HTMLElement = HTMLElement,
>({
  handle,
  id,
  payload,
  overlayContext,
  userRef,
  registerInlineTrigger,
}: UseDetachedOverlayTriggerOptions<
  Payload,
  TElement
>): UseDetachedOverlayTriggerResult<TElement> {
  const generatedId = useId()
  const elementRef = useRef<TElement | null>(null)
  const payloadRef = useRef<Payload | undefined>(payload)
  const activeUnregisterRef = useRef<(() => void) | null>(null)
  const setTriggerElement = overlayContext?.actions.setTriggerElement

  const isDetached = handle !== undefined
  const needsStableInlineId = !isDetached && registerInlineTrigger !== undefined
  const resolvedId =
    id ?? (isDetached || needsStableInlineId ? generatedId : undefined)

  // Lifecycle registration keyed strictly by (handle, isDetached, resolvedId)
  // so inline payload changes never unregister/re-register or churn triggerCount.
  useIsomorphicLayoutEffect(() => {
    if (!isDetached || handle === undefined || resolvedId === undefined) {
      activeUnregisterRef.current?.()
      activeUnregisterRef.current = null
      return
    }
    const existing = handle.getTrigger(resolvedId)
    if (
      activeUnregisterRef.current === null ||
      existing === undefined ||
      !Object.is(existing.payload, payloadRef.current) ||
      existing.element !== elementRef.current
    ) {
      activeUnregisterRef.current = handle.registerTrigger(resolvedId, {
        payload: payloadRef.current,
        element: elementRef.current,
      })
    }
    return () => {
      activeUnregisterRef.current?.()
      activeUnregisterRef.current = null
    }
  }, [handle, isDetached, resolvedId])

  // Sync payload updates in-place without unregistering first.
  useIsomorphicLayoutEffect(() => {
    payloadRef.current = payload
    if (!isDetached || handle === undefined || resolvedId === undefined) {
      return
    }
    const existing = handle.getTrigger(resolvedId)
    if (existing !== undefined && Object.is(existing.payload, payload)) {
      return
    }
    activeUnregisterRef.current = handle.registerTrigger(resolvedId, {
      payload,
      element: elementRef.current,
    })
  }, [handle, isDetached, payload, resolvedId])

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

  const attachElementRef = useCallback(
    (node: TElement | null) => {
      elementRef.current = node
      if (!isDetached && setTriggerElement !== undefined) {
        setTriggerElement(node)
      }
      if (isDetached && handle !== undefined && resolvedId !== undefined) {
        if (node !== null) {
          activeUnregisterRef.current = handle.registerTrigger(resolvedId, {
            payload: payloadRef.current,
            element: node,
          })
        } else {
          activeUnregisterRef.current?.()
          activeUnregisterRef.current = null
        }
      }
    },
    [handle, isDetached, resolvedId, setTriggerElement],
  )

  const triggerRef = useMergedRefs<TElement>(attachElementRef, userRef)

  return {
    triggerId: resolvedId,
    triggerRef,
    isDetached,
  }
}

export interface ResponsiveOverlayState<
  S extends string = string,
  Payload = unknown,
> {
  readonly resolved: ResolvedSurfaceVariant<S>
  readonly surface: S
  readonly edge: EdgeDirection | undefined
  readonly swipeDirection: DrawerSwipeDirection | undefined
  readonly open: boolean
  readonly modal: OverlayModalMode
  readonly payload: Payload | undefined
  readonly activeTriggerId: string | null
  readonly openedWithoutTrigger: boolean
}

export interface ResponsiveOverlayActions {
  readonly setOpen: (open: boolean) => boolean | void
  readonly close: () => boolean | void
  readonly onOpenChange: (
    open: boolean,
    eventDetails: ResponsiveOverlayChangeEventDetails,
  ) => void
  readonly setTriggerElement: (element: HTMLElement | null) => void
}

export interface ResponsiveOverlayMeta<Payload = unknown> {
  readonly triggerRef: RefObject<HTMLElement | null>
  readonly handle: ResponsiveOverlayHandle<Payload> | undefined
  readonly resolveFinalFocus: (
    userFinalFocus?: ResponsiveOverlayFinalFocus,
  ) => ResponsiveOverlayFinalFocus
}

export interface ResponsiveOverlayContextValue<
  S extends string = string,
  Payload = unknown,
> {
  readonly state: ResponsiveOverlayState<S, Payload>
  readonly actions: ResponsiveOverlayActions
  readonly meta: ResponsiveOverlayMeta<Payload>
}

const ResponsiveOverlayContext =
  createContext<ResponsiveOverlayContextValue | null>(null)

export function useResponsiveOverlay<
  S extends string = string,
  Payload = unknown,
>(): ResponsiveOverlayContextValue<S, Payload> {
  const context = use(ResponsiveOverlayContext)
  if (context === null) {
    throw new Error(
      "useResponsiveOverlay must be used within a ResponsiveOverlayProvider.",
    )
  }
  return context as ResponsiveOverlayContextValue<S, Payload>
}

export function useOptionalResponsiveOverlay(): ResponsiveOverlayContextValue | null {
  return use(ResponsiveOverlayContext)
}

export interface ResponsiveOverlayProviderProps<
  S extends string = string,
  Payload = unknown,
> {
  readonly value: ResponsiveOverlayContextValue<S, Payload>
  readonly children: ReactNode
}

export function ResponsiveOverlayProvider<
  S extends string = string,
  Payload = unknown,
>({ value, children }: ResponsiveOverlayProviderProps<S, Payload>) {
  return (
    <ResponsiveOverlayContext
      value={value as ResponsiveOverlayContextValue<string, unknown>}
    >
      {children}
    </ResponsiveOverlayContext>
  )
}

type OverlayOpenChangeCallback<
  TEventDetails extends ResponsiveOverlayChangeEventDetails =
    ResponsiveOverlayChangeEventDetails,
> = {
  bivarianceHack(open: boolean, eventDetails: TEventDetails): void
}["bivarianceHack"]

export interface UseResponsiveOverlayControllerOptions<
  S extends string,
  TEventDetails extends ResponsiveOverlayChangeEventDetails =
    ResponsiveOverlayChangeEventDetails,
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
  TResolvedSurface extends string = S | "drawer" | "sheet",
> {
  readonly responsive?: ResponsiveInput<S, TBreakpoint> | undefined
  readonly nativeSurface: S
  readonly transformResolved?:
    | ((
        stage1: ResolvedSurfaceVariant<S | "drawer" | "sheet">,
      ) => ResolvedSurfaceVariant<TResolvedSurface>)
    | undefined
  readonly extraSnapSurfaces?:
    readonly ResolvedSurfaceVariant<string>[] | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?: OverlayOpenChangeCallback<TEventDetails> | undefined
  readonly modal?: ResponsiveModalProp<TResolvedSurface> | undefined
  readonly defaultModal:
    OverlayModalMode | Readonly<Record<TResolvedSurface, OverlayModalMode>>
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly drawerSnapPoints?: DrawerSnapPointsConfig | undefined
  readonly componentName?: string | undefined
  readonly actionsRef?:
    RefObject<ResponsiveOverlayPrimitiveActions | null> | undefined
  readonly closePrimitive?: (() => boolean) | undefined
  readonly primitiveHandleAdapter?:
    ResponsiveOverlayHandleRootBridge<Payload> | undefined
}

export interface ResponsiveOverlayControllerResult<
  S extends string,
  TEventDetails extends ResponsiveOverlayChangeEventDetails =
    ResponsiveOverlayChangeEventDetails,
  Payload = unknown,
  TResolvedSurface extends string = S | "drawer" | "sheet",
> {
  readonly resolved: ResolvedSurfaceVariant<TResolvedSurface>
  readonly compiled: CompiledResponsiveTable<
    S | "drawer" | "sheet",
    Readonly<Record<string, string>>
  >
  readonly open: boolean
  readonly modal: OverlayModalMode
  readonly snapPointsProps: DrawerSnapPointsConfig
  readonly triggerId: string | null | undefined
  readonly payload: Payload | undefined
  readonly actionsRef: RefObject<ResponsiveOverlayPrimitiveActions | null>
  readonly onOpenChange: (open: boolean, eventDetails: TEventDetails) => void
  readonly contextValue: ResponsiveOverlayContextValue<
    TResolvedSurface,
    Payload
  >
  readonly renderPayloadChildren: (
    children: ReactNode | ResponsiveOverlayPayloadRenderFn<Payload>,
  ) => ReactNode
}

/**
 * Shared overlay lifecycle controller powering responsive overlays across
 * Tiers 1–3: lifts uncontrolled `open` across Breakpoint Surface swaps,
 * preserves Base UI `eventDetails` and `details.cancel()` vetoes, captures
 * `triggerRef` for post-swap `finalFocus` restoration, coordinates lazy
 * detached `ResponsiveOverlayHandle` stores, and guards `modal` + `snapPoints`.
 */
export function useResponsiveOverlayController<
  S extends string,
  TEventDetails extends ResponsiveOverlayChangeEventDetails =
    ResponsiveOverlayChangeEventDetails,
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
  TResolvedSurface extends string = S | "drawer" | "sheet",
>(
  options: UseResponsiveOverlayControllerOptions<
    S,
    TEventDetails,
    Payload,
    TBreakpoint,
    TResolvedSurface
  >,
): ResponsiveOverlayControllerResult<
  S,
  TEventDetails,
  Payload,
  TResolvedSurface
>
export function useResponsiveOverlayController({
  responsive,
  nativeSurface,
  transformResolved,
  extraSnapSurfaces,
  open: openProp,
  defaultOpen,
  onOpenChange: onOpenChangeProp,
  modal: modalProp,
  defaultModal,
  handle,
  triggerId: triggerIdProp,
  drawerSnapPoints,
  componentName = "ResponsiveOverlay",
  actionsRef: actionsRefProp,
  closePrimitive,
  primitiveHandleAdapter,
}: UseResponsiveOverlayControllerOptions<
  string,
  ResponsiveOverlayChangeEventDetails,
  unknown,
  string,
  string
>): ResponsiveOverlayControllerResult<
  string,
  ResponsiveOverlayChangeEventDetails,
  unknown,
  string
> {
  const config = useResponsiveConfig()
  const compiled = compileResponsiveTable<
    string,
    Readonly<Record<string, string>>
  >(responsive, nativeSurface, config)
  const stage1Resolved = useCompiledResponsiveSurface(compiled)
  const resolved =
    transformResolved !== undefined
      ? transformResolved(stage1Resolved)
      : stage1Resolved

  const resolvedSurface = resolved.surface
  const edge =
    "edge" in resolved && isEdgeDirection(resolved.edge)
      ? resolved.edge
      : undefined
  const swipeDirection =
    "swipeDirection" in resolved &&
    isDrawerSwipeDirection(resolved.swipeDirection)
      ? resolved.swipeDirection
      : undefined

  const resolvedModal = resolveSurfaceModal<string>(
    modalProp,
    resolvedSurface,
    defaultModal,
  )
  const snapPointsProps = useDrawerSnapPointsGuard(
    drawerSnapPoints,
    resolved,
    compiled,
    componentName,
    extraSnapSurfaces,
  )

  const handleSnapshot = useResponsiveOverlayHandleSnapshot(handle)
  const isControlled = openProp !== undefined
  const [uncontrolledOpen, setUncontrolledOpen] = useState<boolean>(
    () => defaultOpen ?? false,
  )

  let effectiveOpen: boolean
  if (isControlled) {
    effectiveOpen = openProp
  } else if (handle !== undefined) {
    effectiveOpen = handleSnapshot.open
  } else {
    effectiveOpen = uncontrolledOpen
  }

  const effectivePayload =
    handle !== undefined ? handleSnapshot.payload : undefined

  let effectiveTriggerId: string | null | undefined
  if (triggerIdProp !== undefined) {
    effectiveTriggerId = triggerIdProp
  } else if (handle !== undefined) {
    effectiveTriggerId = handleSnapshot.openedWithoutTrigger
      ? null
      : handleSnapshot.activeTriggerId
  }

  const triggerRef = useRef<HTMLElement | null>(null)
  const lastOpenTriggerRef = useRef<HTMLElement | null>(null)
  const prevSurfaceRef = useRef<string>(resolvedSurface)
  const prevOpenRef = useRef<boolean>(effectiveOpen)
  const openedViaEventRef = useRef<boolean>(false)
  const swappedWhileOpenRef = useRef<boolean>(false)
  const openChangeDispatchedRef = useRef<boolean>(false)
  const lastOpenCanceledRef = useRef<boolean>(false)
  const lastCloseCanceledRef = useRef<boolean>(false)
  const initializedHandleRef = useRef<
    ResponsiveOverlayHandle<unknown> | undefined
  >(undefined)

  const internalActionsRef = useRef<ResponsiveOverlayPrimitiveActions | null>(
    null,
  )
  const effectiveActionsRef = actionsRefProp ?? internalActionsRef
  const primitiveActionsRefHolder = useRef(effectiveActionsRef)
  const closePrimitiveRef = useRef(closePrimitive)
  const effectiveOpenRef = useRef(effectiveOpen)

  const onOpenChangeRef = useRef(onOpenChangeProp)
  const primitiveHandleAdapterRef = useRef(primitiveHandleAdapter)

  useIsomorphicLayoutEffect(() => {
    onOpenChangeRef.current = onOpenChangeProp
    primitiveHandleAdapterRef.current = primitiveHandleAdapter
    primitiveActionsRefHolder.current = effectiveActionsRef
    closePrimitiveRef.current = closePrimitive
    effectiveOpenRef.current = effectiveOpen
  }, [
    closePrimitive,
    effectiveActionsRef,
    effectiveOpen,
    onOpenChangeProp,
    primitiveHandleAdapter,
  ])

  useIsomorphicLayoutEffect(() => {
    const surfaceChanged = prevSurfaceRef.current !== resolvedSurface
    const openedNow = !prevOpenRef.current && effectiveOpen

    if (openedNow) {
      swappedWhileOpenRef.current = false
      if (!openedViaEventRef.current) {
        lastOpenTriggerRef.current = null
      }
      openedViaEventRef.current = false
    } else if (!effectiveOpen && surfaceChanged) {
      swappedWhileOpenRef.current = false
      lastOpenTriggerRef.current = null
    }

    if (surfaceChanged) {
      if (effectiveOpen && prevOpenRef.current) {
        swappedWhileOpenRef.current = true
      }
      prevSurfaceRef.current = resolvedSurface
    }

    prevOpenRef.current = effectiveOpen
  }, [effectiveOpen, resolvedSurface])

  useIsomorphicLayoutEffect(() => {
    if (handle === undefined) {
      initializedHandleRef.current = undefined
      return
    }
    if (initializedHandleRef.current === handle) {
      return
    }
    initializedHandleRef.current = handle
    if (!isControlled && defaultOpen === true && !handle.isOpen) {
      handle.syncState({ open: true })
    }
  }, [defaultOpen, handle, isControlled])

  useIsomorphicLayoutEffect(() => {
    if (handle === undefined) {
      return
    }
    const nextEdge = edge ?? null
    handle.setActiveSurface(resolvedSurface, nextEdge)
    return () => {
      const current = handle.getSnapshot()
      if (
        current.activeSurface === resolvedSurface &&
        current.activeEdge === nextEdge
      ) {
        handle.setActiveSurface(null, null)
      }
    }
  }, [edge, handle, resolvedSurface])

  useIsomorphicLayoutEffect(() => {
    if (handle === undefined || !isControlled) {
      return
    }
    handle.syncState({ open: openProp })
  }, [handle, isControlled, openProp])

  useIsomorphicLayoutEffect(() => {
    if (handle === undefined) {
      return
    }

    const dispatchToAdapter = (
      invoke: (adapter: ResponsiveOverlayHandleRootBridge<unknown>) => boolean,
    ): boolean => {
      const adapter = primitiveHandleAdapterRef.current
      if (!adapter) {
        return false
      }
      openChangeDispatchedRef.current = false
      const handled = invoke(adapter)
      return handled && openChangeDispatchedRef.current
    }

    const bridge: ResponsiveOverlayHandleRootBridge<unknown> = {
      open: (nextTriggerId) =>
        dispatchToAdapter((adapter) => adapter.open(nextTriggerId)),
      openWithPayload: (nextPayload) =>
        dispatchToAdapter((adapter) => adapter.openWithPayload(nextPayload)),
      close: () => dispatchToAdapter((adapter) => adapter.close()),
    }

    return handle.attachRoot(bridge)
  }, [handle])

  const handleOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: ResponsiveOverlayChangeEventDetails) => {
      openChangeDispatchedRef.current = true
      onOpenChangeRef.current?.(nextOpen, eventDetails)

      if (eventDetails.isCanceled) {
        if (nextOpen) {
          lastOpenCanceledRef.current = true
        } else {
          lastCloseCanceledRef.current = true
        }
        return
      }

      if (nextOpen) {
        swappedWhileOpenRef.current = false
        openedViaEventRef.current = true
        lastOpenTriggerRef.current =
          eventDetails.trigger instanceof HTMLElement
            ? eventDetails.trigger
            : null
      }

      if (handle !== undefined) {
        if (nextOpen) {
          const pendingIntent = handle.getPendingOpenIntent()
          if (pendingIntent !== undefined) {
            handle.syncState({
              ...(isControlled ? {} : { open: true }),
              activeTriggerId: pendingIntent.activeTriggerId,
              openedWithoutTrigger: pendingIntent.openedWithoutTrigger,
              payload: pendingIntent.payload,
            })
            return
          }

          const matchedTriggerId = handle.findTriggerIdByElement(
            eventDetails.trigger,
          )
          if (matchedTriggerId !== null) {
            const registered = handle.getTrigger(matchedTriggerId)
            handle.syncState({
              ...(isControlled ? {} : { open: true }),
              activeTriggerId: matchedTriggerId,
              openedWithoutTrigger: false,
              payload: registered?.payload,
            })
          } else {
            handle.syncState({
              ...(isControlled ? {} : { open: true }),
              activeTriggerId: null,
              openedWithoutTrigger:
                eventDetails.reason === "imperative-action" &&
                eventDetails.trigger === undefined,
              payload: undefined,
            })
          }
          return
        }

        if (!isControlled) {
          handle.syncState({ open: false })
        }
        return
      }

      if (!isControlled) {
        setUncontrolledOpen(nextOpen)
      }
    },
    [handle, isControlled],
  )

  const closeImperative = useCallback((): boolean => {
    if (!effectiveOpenRef.current && !(handle?.isOpen ?? false)) {
      return true
    }

    lastCloseCanceledRef.current = false
    openChangeDispatchedRef.current = false

    if (handle !== undefined) {
      handle.close()
      if (!openChangeDispatchedRef.current) {
        handleOpenChange(
          false,
          createOverlayChangeEventDetails({ reason: "imperative-action" }),
        )
      }
      return !lastCloseCanceledRef.current
    }

    const primitiveActions = primitiveActionsRefHolder.current.current
    if (primitiveActions !== null) {
      primitiveActions.close()
      if (openChangeDispatchedRef.current) {
        return !lastCloseCanceledRef.current
      }
    }

    if (closePrimitiveRef.current?.() && openChangeDispatchedRef.current) {
      return !lastCloseCanceledRef.current
    }

    handleOpenChange(
      false,
      createOverlayChangeEventDetails({ reason: "imperative-action" }),
    )
    return !lastCloseCanceledRef.current
  }, [handle, handleOpenChange])

  const setOpenImperative = useCallback(
    (nextOpen: boolean): boolean => {
      if (!nextOpen) {
        return closeImperative()
      }
      if (
        effectiveOpenRef.current ||
        (!isControlled && (handle?.isOpen ?? false))
      ) {
        return true
      }

      lastOpenCanceledRef.current = false
      const hasPrimitiveHandleAdapter =
        handle !== undefined && primitiveHandleAdapterRef.current !== undefined

      if (hasPrimitiveHandleAdapter) {
        openChangeDispatchedRef.current = false
        handle.open(null)
        if (openChangeDispatchedRef.current) {
          return !lastOpenCanceledRef.current
        }
      }

      const details = createOverlayChangeEventDetails({
        reason: "imperative-action",
        event: new Event("open"),
      })
      handleOpenChange(true, details)
      if (hasPrimitiveHandleAdapter && (details.isCanceled || isControlled)) {
        handle.syncState({ open: effectiveOpenRef.current })
      }
      return !details.isCanceled
    },
    [closeImperative, handle, handleOpenChange, isControlled],
  )

  const setTriggerElement = useCallback((element: HTMLElement | null) => {
    triggerRef.current = element
  }, [])

  const fallbackFinalFocus = useCallback<
    Exclude<
      ResponsiveOverlayFinalFocus,
      boolean | RefObject<HTMLElement | null> | undefined
    >
  >(() => {
    if (!swappedWhileOpenRef.current) {
      if (!effectiveOpenRef.current) {
        lastOpenTriggerRef.current = null
      }
      return true
    }

    let target: HTMLElement | true = true

    if (handle !== undefined) {
      const snap = handle.getSnapshot()
      if (snap.openedWithoutTrigger) {
        target = true
      } else if (snap.activeTriggerId !== null) {
        const triggerEl = handle.getTrigger(snap.activeTriggerId)?.element
        if (
          triggerEl !== null &&
          triggerEl !== undefined &&
          triggerEl.isConnected
        ) {
          target = triggerEl
        }
      }
    }

    if (target === true) {
      if (triggerRef.current !== null && triggerRef.current.isConnected) {
        target = triggerRef.current
      } else if (
        lastOpenTriggerRef.current !== null &&
        lastOpenTriggerRef.current.isConnected
      ) {
        target = lastOpenTriggerRef.current
      }
    }

    // Consume swap/trigger state once the overlay is actually closing so
    // subsequent controlled or triggerless sessions never hijack finalFocus.
    if (!effectiveOpenRef.current) {
      swappedWhileOpenRef.current = false
      lastOpenTriggerRef.current = null
    }

    return target
  }, [handle])

  const resolveFinalFocus = useCallback(
    (
      userFinalFocus?: ResponsiveOverlayFinalFocus,
    ): ResponsiveOverlayFinalFocus => {
      if (userFinalFocus !== undefined) {
        return userFinalFocus
      }
      return fallbackFinalFocus
    },
    [fallbackFinalFocus],
  )

  const contextValue = useMemo<ResponsiveOverlayContextValue<string, unknown>>(
    () => ({
      state: {
        resolved,
        surface: resolvedSurface,
        edge,
        swipeDirection,
        open: effectiveOpen,
        modal: resolvedModal,
        payload: effectivePayload,
        activeTriggerId:
          handle !== undefined ? handleSnapshot.activeTriggerId : null,
        openedWithoutTrigger:
          handle !== undefined ? handleSnapshot.openedWithoutTrigger : false,
      },
      actions: {
        setOpen: setOpenImperative,
        close: closeImperative,
        onOpenChange: handleOpenChange,
        setTriggerElement,
      },
      meta: {
        triggerRef,
        handle,
        resolveFinalFocus,
      },
    }),
    [
      closeImperative,
      edge,
      effectiveOpen,
      effectivePayload,
      handle,
      handleOpenChange,
      handleSnapshot.activeTriggerId,
      handleSnapshot.openedWithoutTrigger,
      resolveFinalFocus,
      resolved,
      resolvedModal,
      resolvedSurface,
      setOpenImperative,
      setTriggerElement,
      swipeDirection,
    ],
  )

  const renderPayloadChildren = useCallback(
    (children: ReactNode | ResponsiveOverlayPayloadRenderFn<unknown>) => {
      if (typeof children === "function") {
        return children({ payload: effectivePayload })
      }
      return children
    },
    [effectivePayload],
  )

  return {
    resolved,
    compiled,
    open: effectiveOpen,
    modal: resolvedModal,
    snapPointsProps,
    triggerId: effectiveTriggerId,
    payload: effectivePayload,
    actionsRef: effectiveActionsRef,
    onOpenChange: handleOpenChange,
    contextValue,
    renderPayloadChildren,
  }
}

// overflow-y-auto: unstructured shell fallback; horizontal padding is supplied by RESPONSIVE_OVERLAY_UNSTRUCTURED_*_INNER_CLASS or caller innerClassName
export const RESPONSIVE_OVERLAY_INNER_CLASS =
  "flex min-h-0 flex-1 flex-col [&:not(:has([data-responsive-overlay-body]))]:overflow-y-auto [&:not(:has([data-responsive-overlay-body]))]:overscroll-contain"

const RESPONSIVE_OVERLAY_UNSTRUCTURED_DRAWER_INNER_CLASS =
  "[&:not(:has([data-responsive-overlay-body])):not(:has([data-responsive-picker-frame])):not(:has([data-slot=drawer-header])):not(:has([data-slot=drawer-footer]))]:p-4 [&:not(:has([data-responsive-overlay-body])):not(:has([data-responsive-picker-frame])):not(:has([data-slot=drawer-header])):not(:has([data-slot=drawer-footer]))]:data-[edge=bottom]:pb-[calc(1rem+max(env(safe-area-inset-bottom,0px),var(--drawer-keyboard-inset,0px)))]"

const RESPONSIVE_OVERLAY_UNSTRUCTURED_SHEET_INNER_CLASS =
  "[&:not(:has([data-responsive-overlay-body])):not(:has([data-responsive-picker-frame])):not(:has([data-slot=sheet-header])):not(:has([data-slot=sheet-footer]))]:p-4 [&:not(:has([data-responsive-overlay-body])):not(:has([data-responsive-picker-frame])):not(:has([data-slot=sheet-header])):not(:has([data-slot=sheet-footer]))]:data-[edge=bottom]:pb-[calc(1rem+env(safe-area-inset-bottom,0px))]"

export interface ResponsiveOverlayBodyProps extends ComponentProps<"div"> {
  readonly dataSlot?: string | undefined
}

export function ResponsiveOverlayBody({
  className,
  dataSlot = "responsive-overlay-body",
  ...props
}: ResponsiveOverlayBodyProps) {
  return (
    <div
      data-slot={dataSlot}
      data-responsive-overlay-body=""
      // overflow-y-auto: shared scrollable body primitive; callers supply horizontal padding (e.g. px-4)
      className={cn(
        "min-h-0 flex-1 overflow-y-auto overscroll-contain",
        className,
      )}
      {...props}
    />
  )
}

export interface ResponsiveDrawerContentShellProps extends Omit<
  DrawerPrimitive.Popup.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly edge: EdgeDirection
  readonly innerClassName?: string | undefined
  readonly innerDataSlot?: string | undefined
  readonly padUnstructured?: boolean | undefined
  readonly open?: boolean | undefined
  readonly warnMissingAccessibleName?: boolean | undefined
  readonly componentName?: string | undefined
}

/**
 * Shared Drawer shell wrapping unmodified host `DrawerContent` unconditionally
 * inside `<Drawer.VirtualKeyboardProvider>` across all 4 Edge Directions:
 * - Preserves identical React tree depth so `Drawer ↔ Drawer` edge morphs never unmount.
 * - Attaches dynamic snap-point padding directly on `DrawerContent` (`Drawer.Popup`)
 *   because Base UI registers `--drawer-snap-point-offset` and `--drawer-swipe-movement-y`
 *   with `inherits: false`.
 * - Coordinates structured `*Body` scrolling and CSS `:has()` unstructured drop-in scrolling.
 * - Applies `max(env(safe-area-inset-bottom, 0px), var(--drawer-keyboard-inset, 0px))`
 *   clearance purely via CSS strictly when `edge === "bottom"`.
 */
export function ResponsiveDrawerContentShell({
  edge,
  className,
  innerClassName,
  innerDataSlot = "responsive-overlay-inner",
  padUnstructured = false,
  open: openProp,
  warnMissingAccessibleName = true,
  componentName = "ResponsiveOverlay",
  finalFocus: finalFocusProp,
  ref,
  children,
  ...props
}: ResponsiveDrawerContentShellProps) {
  const overlayContext = useOptionalResponsiveOverlay()
  const popupRef = useRef<HTMLDivElement | null>(null)
  const mergedRef = useMergedRefs(popupRef, ref)
  const resolvedOpen = openProp ?? overlayContext?.state.open ?? true
  const resolvedFinalFocus = overlayContext
    ? overlayContext.meta.resolveFinalFocus(finalFocusProp)
    : finalFocusProp

  useAccessibleDialogNameWarning({
    open: resolvedOpen,
    popupRef,
    enabled: warnMissingAccessibleName,
    componentName,
  })

  return (
    <DrawerPrimitive.VirtualKeyboardProvider>
      <DrawerContent
        ref={mergedRef}
        data-surface="drawer"
        data-edge={edge}
        finalFocus={resolvedFinalFocus}
        className={cn(
          "data-[edge=bottom]:data-snap-points:pb-[max(0px,calc(var(--drawer-snap-point-offset,0px)+var(--drawer-swipe-movement-y,0px)))]",
          "data-[edge=top]:data-snap-points:pt-[max(0px,calc(-1*var(--drawer-snap-point-offset,0px)-var(--drawer-swipe-movement-y,0px)))]",
          className,
        )}
        {...props}
      >
        <div
          data-slot={innerDataSlot}
          data-edge={edge}
          className={cn(
            RESPONSIVE_OVERLAY_INNER_CLASS,
            "data-[edge=bottom]:pb-[var(--responsive-overlay-bottom-inset,max(env(safe-area-inset-bottom,0px),var(--drawer-keyboard-inset,0px)))]",
            "[&:has([data-responsive-picker-frame])]:[--responsive-overlay-bottom-inset:0px]",
            padUnstructured &&
              RESPONSIVE_OVERLAY_UNSTRUCTURED_DRAWER_INNER_CLASS,
            innerClassName,
          )}
        >
          {children}
        </div>
      </DrawerContent>
    </DrawerPrimitive.VirtualKeyboardProvider>
  )
}

export const DEFAULT_OVERLAY_CLOSE_ICON = (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </svg>
)

export interface ResponsiveOverlayCloseButtonProps {
  readonly surface: "drawer" | "sheet"
  readonly closeIcon?: ReactNode | undefined
  readonly className?: string | undefined
}

export function ResponsiveOverlayCloseButton({
  surface,
  closeIcon,
  className,
}: ResponsiveOverlayCloseButtonProps) {
  const button = (
    <Button
      variant="ghost"
      className={cn("absolute top-3 right-3", className)}
      size="icon-sm"
    />
  )
  const content = (
    <>
      {closeIcon ?? DEFAULT_OVERLAY_CLOSE_ICON}
      <span className="sr-only">Close</span>
    </>
  )
  return surface === "drawer" ? (
    <DrawerClose render={button}>{content}</DrawerClose>
  ) : (
    <SheetClose render={button}>{content}</SheetClose>
  )
}

export interface ResponsiveNonModalSheetContentProps extends Omit<
  DialogPrimitive.Popup.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly side?: EdgeDirection | undefined
  readonly modal?: OverlayModalMode | undefined
  readonly showCloseButton?: boolean | undefined
  readonly closeIcon?: ReactNode | undefined
  readonly open?: boolean | undefined
  readonly warnMissingAccessibleName?: boolean | undefined
  readonly componentName?: string | undefined
}

/**
 * Approved ADR-0002 exception for non-modal Sheet reuse:
 * delegates to unmodified host `SheetContent` when `modal !== false`, and
 * renders zero-backdrop `DialogPrimitive.Portal` + `DialogPrimitive.Popup`
 * strictly when `modal === false`.
 */
export function ResponsiveNonModalSheetContent({
  side = "right",
  modal: modalProp,
  showCloseButton = true,
  closeIcon,
  open: openProp,
  warnMissingAccessibleName = true,
  componentName = "ResponsiveOverlay",
  finalFocus: finalFocusProp,
  className,
  children,
  ref,
  ...props
}: ResponsiveNonModalSheetContentProps) {
  const overlayContext = useOptionalResponsiveOverlay()
  const popupRef = useRef<HTMLDivElement | null>(null)
  const mergedRef = useMergedRefs(popupRef, ref)
  const resolvedModal = modalProp ?? overlayContext?.state.modal ?? true
  const resolvedOpen = openProp ?? overlayContext?.state.open ?? true
  const resolvedFinalFocus = overlayContext
    ? overlayContext.meta.resolveFinalFocus(finalFocusProp)
    : finalFocusProp
  const hasCustomCloseControl = closeIcon !== undefined

  useAccessibleDialogNameWarning({
    open: resolvedOpen,
    popupRef,
    enabled: warnMissingAccessibleName,
    componentName,
  })

  const customCloseButton = showCloseButton ? (
    <ResponsiveOverlayCloseButton surface="sheet" closeIcon={closeIcon} />
  ) : null

  if (resolvedModal !== false) {
    return (
      <SheetContent
        ref={mergedRef}
        side={side}
        showCloseButton={hasCustomCloseControl ? false : showCloseButton}
        finalFocus={resolvedFinalFocus}
        className={className}
        {...props}
      >
        {children}
        {hasCustomCloseControl ? customCloseButton : null}
      </SheetContent>
    )
  }

  return (
    <DialogPrimitive.Portal data-slot="sheet-portal">
      <DialogPrimitive.Popup
        ref={mergedRef}
        data-slot="sheet-content"
        data-side={side}
        finalFocus={resolvedFinalFocus}
        className={cn(
          "fixed z-50 flex flex-col gap-4 bg-popover bg-clip-padding text-sm text-popover-foreground shadow-lg transition duration-200 ease-in-out data-ending-style:opacity-0 data-starting-style:opacity-0 data-[side=bottom]:inset-x-0 data-[side=bottom]:bottom-0 data-[side=bottom]:h-auto data-[side=bottom]:border-t data-[side=bottom]:data-ending-style:translate-y-[2.5rem] data-[side=bottom]:data-starting-style:translate-y-[2.5rem] data-[side=left]:inset-y-0 data-[side=left]:left-0 data-[side=left]:h-full data-[side=left]:w-3/4 data-[side=left]:border-r data-[side=left]:data-ending-style:translate-x-[-2.5rem] data-[side=left]:data-starting-style:translate-x-[-2.5rem] data-[side=right]:inset-y-0 data-[side=right]:right-0 data-[side=right]:h-full data-[side=right]:w-3/4 data-[side=right]:border-l data-[side=right]:data-ending-style:translate-x-[2.5rem] data-[side=right]:data-starting-style:translate-x-[2.5rem] data-[side=top]:inset-x-0 data-[side=top]:top-0 data-[side=top]:h-auto data-[side=top]:border-b data-[side=top]:data-ending-style:translate-y-[-2.5rem] data-[side=top]:data-starting-style:translate-y-[-2.5rem] data-[side=left]:sm:max-w-sm data-[side=right]:sm:max-w-sm",
          className,
        )}
        {...props}
      >
        {children}
        {customCloseButton}
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  )
}

export interface ResponsiveSheetContentShellProps extends Omit<
  ResponsiveNonModalSheetContentProps,
  "side"
> {
  readonly edge: EdgeDirection
  readonly innerClassName?: string | undefined
  readonly innerDataSlot?: string | undefined
  readonly padUnstructured?: boolean | undefined
}

/**
 * Shared Sheet shell mirroring `ResponsiveDrawerContentShell`:
 * - Wraps `ResponsiveNonModalSheetContent` (delegating to unmodified host `SheetContent`
 *   when modal, and rendering zero-backdrop Sheet when non-modal).
 * - Applies `max-h-dvh`, stamps `data-surface="sheet"` and `data-edge={edge}`,
 *   and coordinates structured `*Body` vs unstructured scrolling with CSS-gated
 *   bottom safe-area clearance (`edge === "bottom"`).
 */
export function ResponsiveSheetContentShell({
  edge,
  className,
  innerClassName,
  innerDataSlot = "responsive-overlay-inner",
  padUnstructured = false,
  modal,
  showCloseButton = true,
  closeIcon,
  open,
  warnMissingAccessibleName = true,
  componentName = "ResponsiveOverlay",
  finalFocus,
  ref,
  children,
  ...props
}: ResponsiveSheetContentShellProps) {
  return (
    <ResponsiveNonModalSheetContent
      ref={ref}
      side={edge}
      modal={modal}
      showCloseButton={showCloseButton}
      closeIcon={closeIcon}
      open={open}
      warnMissingAccessibleName={warnMissingAccessibleName}
      componentName={componentName}
      finalFocus={finalFocus}
      data-surface="sheet"
      data-edge={edge}
      className={cn("max-h-dvh", className)}
      {...props}
    >
      <div
        data-slot={innerDataSlot}
        data-surface="sheet"
        data-edge={edge}
        className={cn(
          RESPONSIVE_OVERLAY_INNER_CLASS,
          "data-[edge=bottom]:pb-[var(--responsive-overlay-bottom-inset,env(safe-area-inset-bottom,0px))]",
          "[&:has([data-responsive-picker-frame])]:[--responsive-overlay-bottom-inset:0px]",
          padUnstructured && RESPONSIVE_OVERLAY_UNSTRUCTURED_SHEET_INNER_CLASS,
          innerClassName,
        )}
      >
        {children}
      </div>
    </ResponsiveNonModalSheetContent>
  )
}

export interface ResponsiveAdaptedOverlayRootProps<Payload = unknown> {
  readonly surface: "drawer" | "sheet"
  readonly open: boolean
  readonly modal?: OverlayModalMode | undefined
  readonly swipeDirection?: DrawerSwipeDirection | undefined
  readonly showSwipeHandle?: boolean | undefined
  readonly drawerDisablePointerDismissal?: boolean | undefined
  readonly sheetDisablePointerDismissal?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails:
          | DrawerPrimitive.Root.ChangeEventDetails
          | DialogPrimitive.Root.ChangeEventDetails,
      ) => void)
    | undefined
  readonly onDrawerOpenChange?:
    | ((
        open: boolean,
        eventDetails: DrawerPrimitive.Root.ChangeEventDetails,
      ) => void)
    | undefined
  readonly onSheetOpenChange?:
    | ((
        open: boolean,
        eventDetails: DialogPrimitive.Root.ChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<ResponsiveOverlayPrimitiveActions | null> | undefined
  readonly drawerHandle?: DrawerPrimitive.Handle<Payload> | undefined
  readonly sheetHandle?: DialogPrimitive.Handle<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly snapPointsProps?: DrawerSnapPointsConfig | undefined
  readonly children: ReactNode
}

export function ResponsiveAdaptedOverlayRoot<Payload = unknown>({
  surface,
  open,
  modal,
  swipeDirection = "down",
  showSwipeHandle,
  drawerDisablePointerDismissal,
  sheetDisablePointerDismissal,
  onOpenChange,
  onDrawerOpenChange,
  onSheetOpenChange,
  onOpenChangeComplete,
  actionsRef,
  drawerHandle,
  sheetHandle,
  triggerId,
  defaultTriggerId,
  snapPointsProps,
  children,
}: ResponsiveAdaptedOverlayRootProps<Payload>) {
  if (surface === "drawer") {
    return (
      <Drawer
        open={open}
        modal={modal}
        swipeDirection={swipeDirection}
        showSwipeHandle={showSwipeHandle}
        disablePointerDismissal={drawerDisablePointerDismissal}
        onOpenChange={onDrawerOpenChange ?? onOpenChange}
        onOpenChangeComplete={onOpenChangeComplete}
        actionsRef={actionsRef}
        handle={drawerHandle}
        triggerId={triggerId}
        defaultTriggerId={defaultTriggerId}
        snapPoints={snapPointsProps?.snapPoints}
        snapPoint={snapPointsProps?.snapPoint}
        defaultSnapPoint={snapPointsProps?.defaultSnapPoint}
        onSnapPointChange={snapPointsProps?.onSnapPointChange}
        snapToSequentialPoints={snapPointsProps?.snapToSequentialPoints}
      >
        {children}
      </Drawer>
    )
  }

  return (
    <Sheet
      open={open}
      modal={modal}
      disablePointerDismissal={sheetDisablePointerDismissal}
      onOpenChange={onSheetOpenChange ?? onOpenChange}
      onOpenChangeComplete={onOpenChangeComplete}
      actionsRef={actionsRef}
      handle={sheetHandle}
      triggerId={triggerId}
      defaultTriggerId={defaultTriggerId}
    >
      {children}
    </Sheet>
  )
}

export interface UseOverlaySurfaceHandlesOptions<
  Payload = unknown,
  TNativeHandle extends OverlayPrimitiveHandleLike<Payload> =
    OverlayPrimitiveHandleLike<Payload>,
> {
  readonly handle: ResponsiveOverlayHandle<Payload> | undefined
  readonly bridge: OverlayPrimitiveHandleBridge<Payload>
  readonly surface: string
  readonly nativeHandle?: TNativeHandle | undefined
  readonly anchored?: boolean | undefined
  readonly inlineTriggerIds?: readonly string[] | undefined
}

export function useOverlaySurfaceHandles<
  Payload = unknown,
  TNativeHandle extends OverlayPrimitiveHandleLike<Payload> =
    OverlayPrimitiveHandleLike<Payload>,
>({
  handle,
  bridge,
  surface,
  nativeHandle,
  anchored,
  inlineTriggerIds,
}: UseOverlaySurfaceHandlesOptions<Payload, TNativeHandle>): {
  readonly drawerHandle: DrawerPrimitive.Handle<Payload> | undefined
  readonly sheetHandle: DialogPrimitive.Handle<Payload> | undefined
} {
  const drawerHandle = getDrawerPrimitiveHandle(handle, surface === "drawer")
  const sheetHandle = getSheetPrimitiveHandle(handle, surface === "sheet")
  const activePrimitiveHandle =
    nativeHandle ?? drawerHandle ?? sheetHandle ?? null

  useSyncOverlayPrimitiveHandle(bridge, activePrimitiveHandle, {
    anchored,
    inlineTriggerIds,
  })

  return { drawerHandle, sheetHandle }
}

export function ResponsiveAdaptedOverlayHeader({
  surface,
  edge,
  ...props
}: ComponentProps<"div"> & {
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection | undefined
}) {
  const { defaultEdge } = useResponsiveConfig()
  const resolvedEdge = resolveSurfaceEdge(surface, edge, defaultEdge)
  return surface === "drawer" ? (
    <DrawerHeader data-surface="drawer" data-edge={resolvedEdge} {...props} />
  ) : (
    <SheetHeader data-surface="sheet" data-edge={resolvedEdge} {...props} />
  )
}

export function ResponsiveAdaptedOverlayTitle({
  surface,
  edge,
  ...props
}: DrawerPrimitive.Title.Props & {
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection | undefined
}) {
  const { defaultEdge } = useResponsiveConfig()
  const resolvedEdge = resolveSurfaceEdge(surface, edge, defaultEdge)
  return surface === "drawer" ? (
    <DrawerTitle data-surface="drawer" data-edge={resolvedEdge} {...props} />
  ) : (
    <SheetTitle data-surface="sheet" data-edge={resolvedEdge} {...props} />
  )
}

export function ResponsiveAdaptedOverlayDescription({
  surface,
  edge,
  ...props
}: DrawerPrimitive.Description.Props & {
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection | undefined
}) {
  const { defaultEdge } = useResponsiveConfig()
  const resolvedEdge = resolveSurfaceEdge(surface, edge, defaultEdge)
  return surface === "drawer" ? (
    <DrawerDescription
      data-surface="drawer"
      data-edge={resolvedEdge}
      {...props}
    />
  ) : (
    <SheetDescription
      data-surface="sheet"
      data-edge={resolvedEdge}
      {...props}
    />
  )
}

export function ResponsiveAdaptedOverlayFooter({
  surface,
  edge,
  showCloseButton = false,
  children,
  ...props
}: ComponentProps<"div"> & {
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection | undefined
  readonly showCloseButton?: boolean | undefined
}) {
  const { defaultEdge } = useResponsiveConfig()
  const resolvedEdge = resolveSurfaceEdge(surface, edge, defaultEdge)
  return surface === "drawer" ? (
    <DrawerFooter data-surface="drawer" data-edge={resolvedEdge} {...props}>
      {children}
      {showCloseButton ? (
        <DrawerClose render={<Button variant="outline" />}>Close</DrawerClose>
      ) : null}
    </DrawerFooter>
  ) : (
    <SheetFooter data-surface="sheet" data-edge={resolvedEdge} {...props}>
      {children}
      {showCloseButton ? (
        <SheetClose render={<Button variant="outline" />}>Close</SheetClose>
      ) : null}
    </SheetFooter>
  )
}

export function ResponsiveAdaptedOverlayClose({
  surface,
  edge,
  ...props
}: DrawerPrimitive.Close.Props & {
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection | undefined
}) {
  const { defaultEdge } = useResponsiveConfig()
  const resolvedEdge = resolveSurfaceEdge(surface, edge, defaultEdge)
  return surface === "drawer" ? (
    <DrawerClose data-surface="drawer" data-edge={resolvedEdge} {...props} />
  ) : (
    <SheetClose
      data-surface="sheet"
      data-edge={resolvedEdge}
      {...(props as DialogPrimitive.Close.Props)}
    />
  )
}

export function ResponsiveAdaptedOverlayTrigger<Payload = unknown>({
  surface,
  edge,
  handle,
  payload,
  id,
  ref,
  ...props
}: Omit<DrawerPrimitive.Trigger.Props<Payload>, "handle"> & {
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection | undefined
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
}) {
  if (surface === "drawer") {
    return (
      <DrawerTrigger
        ref={ref}
        id={id}
        handle={getDrawerPrimitiveHandle(handle, true)}
        payload={payload}
        data-surface="drawer"
        data-edge={edge}
        {...props}
      />
    )
  }

  return (
    <SheetTrigger
      ref={ref}
      id={id}
      handle={getSheetPrimitiveHandle(handle, true)}
      payload={payload}
      data-surface="sheet"
      data-edge={edge}
      {...(props as Omit<DialogPrimitive.Trigger.Props<Payload>, "handle">)}
    />
  )
}
