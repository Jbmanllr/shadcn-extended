"use client"

import {
  createContext,
  use,
  useCallback,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"

import { useCompiledResponsiveSurface } from "@/hooks/use-responsive-surface"
import {
  scheduleDoubleAnimationFrame,
  useIsomorphicLayoutEffect,
} from "@/lib/react-utils"
import {
  ResponsiveDefaultResponsiveContext,
  useResponsiveBreakpointConfig,
  useResponsiveDefaultEdge,
} from "@/lib/responsive-config-context"
import {
  compileResponsiveTable,
  getResolvedSurfaceEdge,
  type Breakpoint,
  type CompiledResponsiveTable,
  type EdgeDirection,
  type OverlayModalMode,
  type ResolvedSurfaceVariant,
  type ResponsiveInput,
  type ResponsiveModalProp,
} from "@/lib/responsive-engine"
import {
  useResponsiveOverlayHandleState,
  useResponsiveOverlayHandleSurface,
  useResponsiveOverlayHandleTriggerMeta,
  type ResponsiveOverlayHandle,
  type ResponsiveOverlayHandleRootBridge,
  type ResponsiveOverlayPayloadRenderFn,
  type ResponsiveOverlayPendingOpenIntent,
} from "@/lib/responsive-overlay-handle"
import {
  createOverlayChangeEventDetails,
  EMPTY_INLINE_TRIGGER_IDS,
  resolveOverlayTriggerSurface,
  resolveSurfaceModal,
  useAnchoredNativeTriggerGuard,
  useDetachedOverlayTrigger,
  useDrawerSnapPointsGuard,
  useInlineTriggerRegistry,
  useOverlayPrimitiveHandleBridge,
  type AnchoredOverlayPrimitiveHandleLike,
  type DrawerSnapPointsConfig,
  type OverlayPrimitiveHandleBridge,
  type OverlayPrimitiveHandleBridgeState,
  type OverlayPrimitiveHandleLike,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveOverlayPrimitiveActions,
} from "@/lib/responsive-overlay-helpers"
import { subscribeNoop } from "@/lib/runtime-primitives"

export function getOverlayPrimitiveHandle<THandle, Payload = unknown>(
  handle: ResponsiveOverlayHandle<Payload> | undefined,
  key: string,
  createHandle: () => THandle,
  active = true,
): THandle | undefined {
  return handle !== undefined && active
    ? handle.getPrimitiveHandle(key, createHandle)
    : undefined
}

export function getDrawerPrimitiveHandle<Payload = unknown>(
  handle: ResponsiveOverlayHandle<Payload> | undefined,
  active: boolean,
): DrawerPrimitive.Handle<Payload> | undefined {
  return getOverlayPrimitiveHandle(
    handle,
    "drawer",
    () => DrawerPrimitive.createHandle<Payload>(),
    active,
  )
}

export function getSheetPrimitiveHandle<Payload = unknown>(
  handle: ResponsiveOverlayHandle<Payload> | undefined,
  active: boolean,
): DialogPrimitive.Handle<Payload> | undefined {
  return getOverlayPrimitiveHandle(
    handle,
    "sheet",
    () => DialogPrimitive.createHandle<Payload>(),
    active,
  )
}

export function resolveOverlayChildren<Payload = unknown>(
  children: ReactNode | ResponsiveOverlayPayloadRenderFn<Payload>,
  payload: Payload | undefined,
): ReactNode {
  return typeof children === "function" ? children({ payload }) : children
}

function useSyncOverlayPrimitiveHandle<Payload = unknown>(
  bridge: OverlayPrimitiveHandleBridge<Payload>,
  state: OverlayPrimitiveHandleBridgeState<Payload>,
): void {
  const { syncState } = bridge
  const { activeHandle, anchored, inlineTriggerIds, getInlineTriggerIds } =
    state

  useIsomorphicLayoutEffect(() => {
    if (anchored) {
      syncState({
        anchored: true,
        activeHandle,
        inlineTriggerIds,
        getInlineTriggerIds,
      })
    } else {
      syncState({
        anchored: false,
        activeHandle,
        inlineTriggerIds,
        getInlineTriggerIds,
      })
    }
  }, [activeHandle, anchored, getInlineTriggerIds, inlineTriggerIds, syncState])
}

export interface ResponsiveOverlaySurfaceState<S extends string = string> {
  readonly resolved: ResolvedSurfaceVariant<S>
  readonly surface: S
  readonly modal: OverlayModalMode
}

export interface ResponsiveOverlayState<
  S extends string = string,
  Payload = unknown,
> extends ResponsiveOverlaySurfaceState<S> {
  readonly open: boolean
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
  readonly getTriggerElement?: (() => HTMLElement | null) | undefined
  readonly registerInlineTrigger?:
    ((triggerId: string) => () => void) | undefined
}

export interface ResponsiveOverlayActionsContextValue<Payload = unknown> {
  readonly actions: ResponsiveOverlayActions
  readonly meta: ResponsiveOverlayMeta<Payload>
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
const ResponsiveOverlaySurfaceContext =
  createContext<ResponsiveOverlaySurfaceState | null>(null)
const ResponsiveOverlayActionsContext =
  createContext<ResponsiveOverlayActionsContextValue | null>(null)
const ResponsiveOverlayOpenContext = createContext<boolean | null>(null)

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

export function useResponsiveOverlaySurface<
  S extends string = string,
>(): ResponsiveOverlaySurfaceState<S> {
  const context = use(ResponsiveOverlaySurfaceContext)
  if (context === null) {
    throw new Error(
      "useResponsiveOverlaySurface must be used within a ResponsiveOverlayProvider.",
    )
  }
  return context as ResponsiveOverlaySurfaceState<S>
}

export function useOptionalResponsiveOverlaySurface(): ResponsiveOverlaySurfaceState | null {
  return use(ResponsiveOverlaySurfaceContext)
}

export function useResponsiveOverlayActions<
  Payload = unknown,
>(): ResponsiveOverlayActionsContextValue<Payload> {
  const context = use(ResponsiveOverlayActionsContext)
  if (context === null) {
    throw new Error(
      "useResponsiveOverlayActions must be used within a ResponsiveOverlayProvider.",
    )
  }
  return context as ResponsiveOverlayActionsContextValue<Payload>
}

export function useOptionalResponsiveOverlayActions(): ResponsiveOverlayActionsContextValue | null {
  return use(ResponsiveOverlayActionsContext)
}

export function useResponsiveOverlayOpen(): boolean {
  const open = use(ResponsiveOverlayOpenContext)
  if (open === null) {
    throw new Error(
      "useResponsiveOverlayOpen must be used within a ResponsiveOverlayProvider.",
    )
  }
  return open
}

export function useOptionalResponsiveOverlayOpen(): boolean | null {
  return use(ResponsiveOverlayOpenContext)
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
  const { state, actions, meta } = value
  const surfaceValue = useMemo<ResponsiveOverlaySurfaceState>(
    () => ({
      resolved: state.resolved,
      surface: state.surface,
      modal: state.modal,
    }),
    [state.modal, state.resolved, state.surface],
  )
  const actionsValue = useMemo<ResponsiveOverlayActionsContextValue>(
    () => ({ actions, meta }),
    [actions, meta],
  )

  return (
    <ResponsiveOverlaySurfaceContext value={surfaceValue}>
      <ResponsiveOverlayActionsContext value={actionsValue}>
        <ResponsiveOverlayOpenContext value={state.open}>
          <ResponsiveOverlayContext
            value={value as ResponsiveOverlayContextValue<string, unknown>}
          >
            {children}
          </ResponsiveOverlayContext>
        </ResponsiveOverlayOpenContext>
      </ResponsiveOverlayActionsContext>
    </ResponsiveOverlaySurfaceContext>
  )
}

interface PendingControlledOpenRecord extends ResponsiveOverlayPendingOpenIntent<unknown> {
  readonly triggerElement: HTMLElement | null
  cancel: () => void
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
  /** Overrides `defaultEdge.drawer` for bare `"drawer"` and fallback resolutions while preserving explicit `"drawer-<edge>"` overrides. */
  readonly defaultDrawerEdge?: EdgeDirection | undefined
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
  readonly disabled?: boolean | undefined
  readonly resetUncontrolledOpenOnNative?: boolean | undefined
  readonly modal?: ResponsiveModalProp<TResolvedSurface> | undefined
  readonly defaultModal:
    OverlayModalMode | Readonly<Record<TResolvedSurface, OverlayModalMode>>
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly drawerSnapPoints?: DrawerSnapPointsConfig | undefined
  readonly componentName?: string | undefined
  readonly actionsRef?:
    RefObject<ResponsiveOverlayPrimitiveActions | null> | undefined
  readonly closePrimitive?: (() => boolean) | undefined
  readonly primitiveHandleAdapter?:
    ResponsiveOverlayHandleRootBridge<Payload> | undefined
  readonly registerInlineTrigger?:
    ((triggerId: string) => () => void) | undefined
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
 * preserves Base UI `eventDetails` and `details.cancel()` vetoes, supports
 * opt-in `disabled` and `resetUncontrolledOpenOnNative` policies, captures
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
  defaultDrawerEdge,
  transformResolved,
  extraSnapSurfaces,
  open: openProp,
  defaultOpen,
  onOpenChange: onOpenChangeProp,
  disabled = false,
  resetUncontrolledOpenOnNative = false,
  modal: modalProp,
  defaultModal,
  handle,
  triggerId: triggerIdProp,
  defaultTriggerId,
  drawerSnapPoints,
  componentName = "ResponsiveOverlay",
  actionsRef: actionsRefProp,
  closePrimitive,
  primitiveHandleAdapter,
  registerInlineTrigger,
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
  const breakpointConfig = useResponsiveBreakpointConfig()
  const contextDefaultEdge = useResponsiveDefaultEdge()
  const defaultEdge =
    defaultDrawerEdge !== undefined &&
    defaultDrawerEdge !== contextDefaultEdge.drawer
      ? { drawer: defaultDrawerEdge, sheet: contextDefaultEdge.sheet }
      : contextDefaultEdge
  const defaultResponsive =
    responsive === undefined
      ? use(ResponsiveDefaultResponsiveContext)
      : undefined
  const compiled = compileResponsiveTable<
    string,
    Readonly<Record<string, string>>
  >(responsive, nativeSurface, {
    breakpoints: breakpointConfig.breakpoints,
    defaultEdge,
    defaultResponsive,
    ssrBreakpoint: breakpointConfig.ssrBreakpoint,
  })
  const stage1Resolved = useCompiledResponsiveSurface(compiled, {
    breakpointConfig,
  })
  const resolved =
    transformResolved !== undefined
      ? transformResolved(stage1Resolved)
      : stage1Resolved

  const resolvedSurface = resolved.surface
  const edge = getResolvedSurfaceEdge(resolved)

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

  const isControlled = openProp !== undefined
  const uncontrolledHandleState = useResponsiveOverlayHandleState(
    !isControlled ? handle : undefined,
  )
  const controlledHandleTriggerMeta = useResponsiveOverlayHandleTriggerMeta(
    isControlled ? handle : undefined,
  )
  const handleTriggerMeta = isControlled
    ? controlledHandleTriggerMeta
    : uncontrolledHandleState

  const suppressInitialUncontrolledOpen =
    disabled ||
    (resetUncontrolledOpenOnNative && resolvedSurface === nativeSurface)
  const [uncontrolledOpen, setUncontrolledOpen] = useState<boolean>(() =>
    suppressInitialUncontrolledOpen ? false : (defaultOpen ?? false),
  )

  const [suppressHandleOpenUntilClose, setSuppressHandleOpenUntilClose] =
    useState<boolean>(
      () =>
        !isControlled &&
        handle !== undefined &&
        suppressInitialUncontrolledOpen &&
        uncontrolledHandleState.open,
    )

  const [uninitializedDefaultOpenHandle, setUninitializedDefaultOpenHandle] =
    useState<ResponsiveOverlayHandle<unknown> | undefined>(() =>
      !isControlled &&
      !suppressInitialUncontrolledOpen &&
      defaultOpen === true &&
      handle !== undefined &&
      !handle.isOpen
        ? handle
        : undefined,
    )

  const [pendingControlledOpen, setPendingControlledOpen] =
    useState<PendingControlledOpenRecord | null>(null)

  const [prevHandle, setPrevHandle] = useState(handle)
  if (prevHandle !== handle) {
    setPrevHandle(handle)
    setPendingControlledOpen(null)
    setUninitializedDefaultOpenHandle(
      !isControlled &&
        !suppressInitialUncontrolledOpen &&
        defaultOpen === true &&
        handle !== undefined &&
        !handle.isOpen
        ? handle
        : undefined,
    )
    setSuppressHandleOpenUntilClose(
      !isControlled &&
        handle !== undefined &&
        suppressInitialUncontrolledOpen &&
        uncontrolledHandleState.open,
    )
  }

  const [prevDisabled, setPrevDisabled] = useState<boolean>(disabled)
  if (prevDisabled !== disabled) {
    setPrevDisabled(disabled)
    if (disabled && !isControlled && uncontrolledOpen) {
      setUncontrolledOpen(false)
    }
  }

  const [prevSurfaceState, setPrevSurfaceState] =
    useState<string>(resolvedSurface)
  if (prevSurfaceState !== resolvedSurface) {
    setPrevSurfaceState(resolvedSurface)
    if (
      resetUncontrolledOpenOnNative &&
      resolvedSurface === nativeSurface &&
      !isControlled
    ) {
      if (uncontrolledOpen) {
        setUncontrolledOpen(false)
      }
      if (handle !== undefined && uncontrolledHandleState.open) {
        setSuppressHandleOpenUntilClose(true)
      }
    }
  }

  if (
    suppressHandleOpenUntilClose &&
    (isControlled ||
      handle === undefined ||
      !uncontrolledHandleState.open ||
      !resetUncontrolledOpenOnNative ||
      resolvedSurface !== nativeSurface)
  ) {
    setSuppressHandleOpenUntilClose(false)
  }

  if (
    uninitializedDefaultOpenHandle !== undefined &&
    (isControlled ||
      handle !== uninitializedDefaultOpenHandle ||
      uncontrolledHandleState.open ||
      disabled ||
      suppressHandleOpenUntilClose)
  ) {
    setUninitializedDefaultOpenHandle(undefined)
  }

  const isPendingDefaultOpen =
    !isControlled &&
    handle !== undefined &&
    uninitializedDefaultOpenHandle === handle &&
    !disabled &&
    !suppressHandleOpenUntilClose &&
    !(resetUncontrolledOpenOnNative && resolvedSurface === nativeSurface)

  const normalizedDefaultTriggerId =
    defaultTriggerId !== undefined &&
    defaultTriggerId !== null &&
    defaultTriggerId.length > 0
      ? defaultTriggerId
      : null

  let effectiveOpen: boolean
  if (disabled) {
    effectiveOpen = false
  } else if (isControlled) {
    effectiveOpen = openProp
  } else if (handle !== undefined) {
    effectiveOpen = suppressHandleOpenUntilClose
      ? false
      : uncontrolledHandleState.open || isPendingDefaultOpen
  } else {
    effectiveOpen = uncontrolledOpen
  }

  const activePendingControlledOpen =
    isControlled && openProp && !disabled ? pendingControlledOpen : null

  const effectiveOpenedWithoutTrigger =
    handle !== undefined
      ? activePendingControlledOpen !== null
        ? activePendingControlledOpen.openedWithoutTrigger
        : handleTriggerMeta.openedWithoutTrigger
      : false

  const effectivePayload =
    handle !== undefined
      ? activePendingControlledOpen !== null
        ? activePendingControlledOpen.payload
        : handleTriggerMeta.payload !== undefined ||
            handleTriggerMeta.activeTriggerId !== null ||
            handleTriggerMeta.openedWithoutTrigger
          ? handleTriggerMeta.payload
          : isPendingDefaultOpen && normalizedDefaultTriggerId !== null
            ? handle.getTrigger(normalizedDefaultTriggerId)?.payload
            : undefined
      : undefined

  const effectiveActiveTriggerId =
    handle !== undefined
      ? activePendingControlledOpen !== null
        ? activePendingControlledOpen.activeTriggerId
        : (handleTriggerMeta.activeTriggerId ??
          (isPendingDefaultOpen ? normalizedDefaultTriggerId : null))
      : null

  let effectiveTriggerId: string | null | undefined
  if (triggerIdProp !== undefined) {
    effectiveTriggerId = triggerIdProp
  } else if (handle !== undefined) {
    if (activePendingControlledOpen !== null) {
      effectiveTriggerId = activePendingControlledOpen.openedWithoutTrigger
        ? null
        : activePendingControlledOpen.activeTriggerId
    } else if (handleTriggerMeta.openedWithoutTrigger) {
      effectiveTriggerId = null
    } else if (handleTriggerMeta.activeTriggerId !== null) {
      effectiveTriggerId = handleTriggerMeta.activeTriggerId
    } else if (normalizedDefaultTriggerId !== null) {
      effectiveTriggerId =
        !isControlled &&
        !suppressInitialUncontrolledOpen &&
        defaultOpen === true
          ? normalizedDefaultTriggerId
          : undefined
    } else {
      effectiveTriggerId = null
    }
  }

  const triggerRef = useRef<HTMLElement | null>(null)
  const lastOpenTriggerRef = useRef<HTMLElement | null>(null)
  const clearLastOpenTriggerTimerRef = useRef<ReturnType<
    typeof setTimeout
  > | null>(null)
  const prevSurfaceRef = useRef<string>(resolvedSurface)
  const prevOpenRef = useRef<boolean>(effectiveOpen)
  const openedViaEventRef = useRef<boolean>(false)
  const swappedWhileOpenRef = useRef<boolean>(false)
  const openChangeDispatchedRef = useRef<boolean>(false)
  const lastOpenCanceledRef = useRef<boolean>(false)
  const lastCloseCanceledRef = useRef<boolean>(false)
  const commitGenRef = useRef<number>(0)
  const pendingControlledOpenRef = useRef<PendingControlledOpenRecord | null>(
    null,
  )
  const initializedHandleRef = useRef<
    ResponsiveOverlayHandle<unknown> | undefined
  >(undefined)

  const clearScheduledTriggerCleanup = useCallback(() => {
    if (clearLastOpenTriggerTimerRef.current !== null) {
      clearTimeout(clearLastOpenTriggerTimerRef.current)
      clearLastOpenTriggerTimerRef.current = null
    }
  }, [])

  const clearPendingControlledOpen = useCallback(() => {
    const pending = pendingControlledOpenRef.current
    if (pending !== null) {
      pending.cancel()
      pendingControlledOpenRef.current = null
    }
    setPendingControlledOpen((current) => (current !== null ? null : current))
  }, [])

  useIsomorphicLayoutEffect(
    () => () => {
      clearScheduledTriggerCleanup()
      const pending = pendingControlledOpenRef.current
      if (pending !== null) {
        pending.cancel()
        pendingControlledOpenRef.current = null
      }
      lastOpenTriggerRef.current = null
      swappedWhileOpenRef.current = false
    },
    [clearScheduledTriggerCleanup],
  )

  const internalActionsRef = useRef<ResponsiveOverlayPrimitiveActions | null>(
    null,
  )
  const effectiveActionsRef = actionsRefProp ?? internalActionsRef
  const primitiveActionsRefHolder = useRef(effectiveActionsRef)
  const closePrimitiveRef = useRef(closePrimitive)
  const effectiveOpenRef = useRef(effectiveOpen)
  const disabledRef = useRef(disabled)

  const onOpenChangeRef = useRef(onOpenChangeProp)
  const primitiveHandleAdapterRef = useRef(primitiveHandleAdapter)

  useIsomorphicLayoutEffect(() => {
    onOpenChangeRef.current = onOpenChangeProp
    primitiveHandleAdapterRef.current = primitiveHandleAdapter
    primitiveActionsRefHolder.current = effectiveActionsRef
    closePrimitiveRef.current = closePrimitive
    effectiveOpenRef.current = effectiveOpen
    disabledRef.current = disabled
  }, [
    closePrimitive,
    disabled,
    effectiveActionsRef,
    effectiveOpen,
    onOpenChangeProp,
    primitiveHandleAdapter,
  ])

  useIsomorphicLayoutEffect(() => {
    if (
      !isControlled &&
      handle !== undefined &&
      handle.isOpen &&
      (disabled || suppressHandleOpenUntilClose)
    ) {
      handle.syncState({ open: false })
    }
  }, [disabled, handle, isControlled, suppressHandleOpenUntilClose])

  useIsomorphicLayoutEffect(() => {
    const surfaceChanged = prevSurfaceRef.current !== resolvedSurface
    const openedNow = !prevOpenRef.current && effectiveOpen
    const closedNow = prevOpenRef.current && !effectiveOpen

    if (openedNow) {
      clearScheduledTriggerCleanup()
      swappedWhileOpenRef.current = false
      if (!openedViaEventRef.current) {
        lastOpenTriggerRef.current = null
      }
      openedViaEventRef.current = false
    } else if (!effectiveOpen && surfaceChanged) {
      clearScheduledTriggerCleanup()
      swappedWhileOpenRef.current = false
      lastOpenTriggerRef.current = null
    } else if (closedNow) {
      clearScheduledTriggerCleanup()
      if (!swappedWhileOpenRef.current) {
        lastOpenTriggerRef.current = null
      } else {
        // Post-swap default `finalFocus` consumes `lastOpenTriggerRef` on popup
        // unmount; clear on a bounded fallback if custom `finalFocus` bypasses it.
        clearLastOpenTriggerTimerRef.current = setTimeout(() => {
          clearLastOpenTriggerTimerRef.current = null
          swappedWhileOpenRef.current = false
          lastOpenTriggerRef.current = null
        }, 600)
      }
    }

    if (surfaceChanged) {
      if (
        resetUncontrolledOpenOnNative &&
        resolvedSurface === nativeSurface &&
        !isControlled &&
        handle !== undefined &&
        handle.isOpen
      ) {
        handle.syncState({ open: false })
      } else if (effectiveOpen && prevOpenRef.current) {
        swappedWhileOpenRef.current = true
      }
      prevSurfaceRef.current = resolvedSurface
    }

    prevOpenRef.current = effectiveOpen
  }, [
    clearScheduledTriggerCleanup,
    effectiveOpen,
    handle,
    isControlled,
    nativeSurface,
    resetUncontrolledOpenOnNative,
    resolvedSurface,
  ])

  useIsomorphicLayoutEffect(() => {
    if (handle === undefined) {
      initializedHandleRef.current = undefined
      return
    }
    if (initializedHandleRef.current === handle) {
      return
    }
    initializedHandleRef.current = handle
    if (
      !isControlled &&
      !suppressInitialUncontrolledOpen &&
      defaultOpen === true &&
      !handle.isOpen
    ) {
      if (normalizedDefaultTriggerId !== null) {
        const registered = handle.getTrigger(normalizedDefaultTriggerId)
        handle.syncState({
          open: true,
          activeTriggerId: normalizedDefaultTriggerId,
          openedWithoutTrigger: false,
          payload: registered?.payload,
        })
      } else {
        handle.syncState({ open: true })
      }
    }
  }, [
    defaultOpen,
    handle,
    isControlled,
    normalizedDefaultTriggerId,
    suppressInitialUncontrolledOpen,
  ])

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
    commitGenRef.current += 1
    if (!isControlled) {
      clearPendingControlledOpen()
      return
    }
    if (openProp && !disabled) {
      const pending = pendingControlledOpenRef.current
      if (pending !== null) {
        clearPendingControlledOpen()
        if (pending.triggerElement !== null) {
          lastOpenTriggerRef.current = pending.triggerElement
        }
        if (handle !== undefined) {
          handle.syncState({
            open: true,
            activeTriggerId: pending.activeTriggerId,
            openedWithoutTrigger: pending.openedWithoutTrigger,
            payload: pending.payload,
          })
        }
        return
      }
      handle?.syncState({ open: true })
    } else {
      handle?.syncState({ open: false })
    }
  }, [clearPendingControlledOpen, disabled, handle, isControlled, openProp])

  const handleOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: ResponsiveOverlayChangeEventDetails) => {
      openChangeDispatchedRef.current = true
      if (disabledRef.current && nextOpen) {
        eventDetails.cancel()
        lastOpenCanceledRef.current = true
        return
      }
      onOpenChangeRef.current?.(nextOpen, eventDetails)

      if (eventDetails.isCanceled) {
        if (nextOpen) {
          lastOpenCanceledRef.current = true
        } else {
          lastCloseCanceledRef.current = true
        }
        return
      }

      const triggerElement =
        typeof HTMLElement !== "undefined" &&
        eventDetails.trigger instanceof HTMLElement
          ? eventDetails.trigger
          : null

      if (nextOpen && (!isControlled || effectiveOpenRef.current)) {
        swappedWhileOpenRef.current = false
        openedViaEventRef.current = true
        lastOpenTriggerRef.current = triggerElement
      } else if (nextOpen && handle === undefined) {
        clearPendingControlledOpen()
        const scheduledAtCommitGen = commitGenRef.current
        const record: ResponsiveOverlayPendingOpenIntent<unknown> & {
          readonly triggerElement: HTMLElement | null
          cancel: () => void
        } = {
          activeTriggerId: null,
          openedWithoutTrigger: false,
          payload: undefined,
          triggerElement,
          cancel: () => {},
        }
        pendingControlledOpenRef.current = record
        record.cancel = scheduleDoubleAnimationFrame(
          () => {
            if (pendingControlledOpenRef.current === record) {
              pendingControlledOpenRef.current = null
            }
          },
          () => commitGenRef.current > scheduledAtCommitGen,
        )
      }

      if (handle !== undefined) {
        if (nextOpen) {
          const pendingIntent = handle.getPendingOpenIntent()
          let nextMeta: ResponsiveOverlayPendingOpenIntent<unknown>
          if (pendingIntent !== undefined) {
            nextMeta = pendingIntent
          } else {
            const matchedTriggerId = handle.findTriggerIdByElement(
              eventDetails.trigger,
            )
            if (matchedTriggerId !== null) {
              const registered = handle.getTrigger(matchedTriggerId)
              nextMeta = {
                activeTriggerId: matchedTriggerId,
                openedWithoutTrigger: false,
                payload: registered?.payload,
              }
            } else {
              nextMeta = {
                activeTriggerId: null,
                openedWithoutTrigger:
                  eventDetails.reason === "imperative-action" &&
                  eventDetails.trigger === undefined,
                payload: undefined,
              }
            }
          }

          if (!isControlled) {
            handle.syncState({
              open: true,
              activeTriggerId: nextMeta.activeTriggerId,
              openedWithoutTrigger: nextMeta.openedWithoutTrigger,
              payload: nextMeta.payload,
            })
            return
          }

          if (effectiveOpenRef.current) {
            clearPendingControlledOpen()
            handle.syncState({
              activeTriggerId: nextMeta.activeTriggerId,
              openedWithoutTrigger: nextMeta.openedWithoutTrigger,
              payload: nextMeta.payload,
            })
            return
          }

          // Controlled overlay is currently `open={false}`: defer committing
          // trigger metadata until the parent actually transitions `open` to
          // `true`, so ignored open requests never mutate handle state while
          // accepted opens derive trigger/payload immediately on Commit 1.
          clearPendingControlledOpen()
          const scheduledAtCommitGen = commitGenRef.current
          const record: PendingControlledOpenRecord = {
            ...nextMeta,
            triggerElement,
            cancel: () => {},
          }
          pendingControlledOpenRef.current = record
          setPendingControlledOpen(record)
          record.cancel = scheduleDoubleAnimationFrame(
            () => {
              if (pendingControlledOpenRef.current === record) {
                pendingControlledOpenRef.current = null
                setPendingControlledOpen((current) =>
                  current === record ? null : current,
                )
              }
            },
            () => commitGenRef.current > scheduledAtCommitGen,
          )
          return
        }

        clearPendingControlledOpen()
        if (!isControlled) {
          handle.syncState({ open: false })
        }
        return
      }

      if (!isControlled) {
        setUncontrolledOpen(nextOpen)
      }
    },
    [clearPendingControlledOpen, handle, isControlled],
  )

  useIsomorphicLayoutEffect(() => {
    if (handle === undefined) {
      return
    }

    const dispatchToAdapter = (
      nextOpen: boolean,
      invoke: (adapter: ResponsiveOverlayHandleRootBridge<unknown>) => boolean,
      trigger?: Element,
    ): boolean => {
      if (nextOpen && disabledRef.current) {
        return true
      }
      const adapter = primitiveHandleAdapterRef.current
      openChangeDispatchedRef.current = false
      if (
        adapter !== undefined &&
        invoke(adapter) &&
        openChangeDispatchedRef.current
      ) {
        return true
      }

      if (nextOpen) {
        const snap = handle.getSnapshot()
        const intent = handle.getPendingOpenIntent()
        if (
          effectiveOpenRef.current &&
          snap.open &&
          intent !== undefined &&
          snap.activeTriggerId === intent.activeTriggerId &&
          snap.openedWithoutTrigger === intent.openedWithoutTrigger &&
          Object.is(snap.payload, intent.payload)
        ) {
          return true
        }
      } else if (!effectiveOpenRef.current && !handle.isOpen) {
        return true
      }

      handleOpenChange(
        nextOpen,
        createOverlayChangeEventDetails({
          reason: "imperative-action",
          event: new Event(nextOpen ? "open" : "close"),
          trigger,
        }),
      )
      return true
    }

    const bridge: ResponsiveOverlayHandleRootBridge<unknown> = {
      open: (nextTriggerId) => {
        const triggerElement =
          nextTriggerId !== null
            ? (handle.getTrigger(nextTriggerId)?.element ?? undefined)
            : undefined
        return dispatchToAdapter(
          true,
          (adapter) => adapter.open(nextTriggerId),
          triggerElement,
        )
      },
      openWithPayload: (nextPayload) =>
        dispatchToAdapter(true, (adapter) =>
          adapter.openWithPayload(nextPayload),
        ),
      close: () => dispatchToAdapter(false, (adapter) => adapter.close()),
    }

    return handle.attachRoot(bridge)
  }, [handle, handleOpenChange])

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
      if (disabledRef.current) {
        return false
      }
      if (
        effectiveOpenRef.current ||
        (!isControlled && (handle?.isOpen ?? false))
      ) {
        return true
      }

      lastOpenCanceledRef.current = false

      if (handle !== undefined) {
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
      return !details.isCanceled
    },
    [closeImperative, handle, handleOpenChange, isControlled],
  )

  const setTriggerElement = useCallback((element: HTMLElement | null) => {
    triggerRef.current = element
  }, [])

  const getTriggerElement = useCallback((): HTMLElement | null => {
    if (handle !== undefined) {
      const snap = handle.getSnapshot()
      if (!snap.openedWithoutTrigger && snap.activeTriggerId !== null) {
        const triggerEl = handle.getTrigger(snap.activeTriggerId)?.element
        if (
          triggerEl !== null &&
          triggerEl !== undefined &&
          triggerEl.isConnected
        ) {
          return triggerEl
        }
      }
    }

    if (triggerRef.current !== null && triggerRef.current.isConnected) {
      return triggerRef.current
    }
    if (
      lastOpenTriggerRef.current !== null &&
      lastOpenTriggerRef.current.isConnected
    ) {
      return lastOpenTriggerRef.current
    }
    return null
  }, [handle])

  const fallbackFinalFocus = useCallback<
    Exclude<
      ResponsiveOverlayFinalFocus,
      boolean | RefObject<HTMLElement | null> | undefined
    >
  >(() => {
    if (!swappedWhileOpenRef.current) {
      if (!effectiveOpenRef.current) {
        clearScheduledTriggerCleanup()
        lastOpenTriggerRef.current = null
      }
      return true
    }

    const target: HTMLElement | true = getTriggerElement() ?? true

    // Consume swap/trigger state once the overlay is actually closing so
    // subsequent controlled or triggerless sessions never hijack finalFocus.
    if (!effectiveOpenRef.current) {
      clearScheduledTriggerCleanup()
      swappedWhileOpenRef.current = false
      lastOpenTriggerRef.current = null
    }

    return target
  }, [clearScheduledTriggerCleanup, getTriggerElement])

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

  const overlayActions = useMemo<ResponsiveOverlayActions>(
    () => ({
      setOpen: setOpenImperative,
      close: closeImperative,
      onOpenChange: handleOpenChange,
      setTriggerElement,
    }),
    [closeImperative, handleOpenChange, setOpenImperative, setTriggerElement],
  )

  const overlayMeta = useMemo<ResponsiveOverlayMeta<unknown>>(
    () => ({
      triggerRef,
      handle,
      resolveFinalFocus,
      getTriggerElement,
      registerInlineTrigger,
    }),
    [getTriggerElement, handle, registerInlineTrigger, resolveFinalFocus],
  )

  const contextValue = useMemo<ResponsiveOverlayContextValue<string, unknown>>(
    () => ({
      state: {
        resolved,
        surface: resolvedSurface,
        open: effectiveOpen,
        modal: resolvedModal,
        payload: effectivePayload,
        activeTriggerId: effectiveActiveTriggerId,
        openedWithoutTrigger: effectiveOpenedWithoutTrigger,
      },
      actions: overlayActions,
      meta: overlayMeta,
    }),
    [
      effectiveActiveTriggerId,
      effectiveOpen,
      effectiveOpenedWithoutTrigger,
      effectivePayload,
      overlayActions,
      overlayMeta,
      resolved,
      resolvedModal,
      resolvedSurface,
    ],
  )

  const renderPayloadChildren = (
    children: ReactNode | ResponsiveOverlayPayloadRenderFn<unknown>,
  ) => resolveOverlayChildren(children, effectivePayload)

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

export type UseOverlaySurfaceHandlesOptions<
  Payload = unknown,
  TNativeHandle extends AnchoredOverlayPrimitiveHandleLike<Payload> =
    OverlayPrimitiveHandleLike<Payload>,
> =
  | {
      readonly handle: ResponsiveOverlayHandle<Payload> | undefined
      readonly bridge: OverlayPrimitiveHandleBridge<Payload>
      readonly surface: string
      readonly nativeHandle?: TNativeHandle | undefined
      readonly anchored: true
      readonly inlineTriggerIds?: readonly string[] | undefined
      readonly getInlineTriggerIds?: (() => readonly string[]) | undefined
    }
  | {
      readonly handle: ResponsiveOverlayHandle<Payload> | undefined
      readonly bridge: OverlayPrimitiveHandleBridge<Payload>
      readonly surface: string
      readonly nativeHandle?: OverlayPrimitiveHandleLike<Payload> | undefined
      readonly anchored?: false | undefined
      readonly inlineTriggerIds?: readonly string[] | undefined
      readonly getInlineTriggerIds?: (() => readonly string[]) | undefined
    }

export function useOverlaySurfaceHandles<
  Payload = unknown,
  TNativeHandle extends AnchoredOverlayPrimitiveHandleLike<Payload> =
    OverlayPrimitiveHandleLike<Payload>,
>(
  options: UseOverlaySurfaceHandlesOptions<Payload, TNativeHandle>,
): {
  readonly drawerHandle: DrawerPrimitive.Handle<Payload> | undefined
  readonly sheetHandle: DialogPrimitive.Handle<Payload> | undefined
} {
  const { handle, bridge, surface, inlineTriggerIds, getInlineTriggerIds } =
    options
  const drawerHandle = getDrawerPrimitiveHandle(handle, surface === "drawer")
  const sheetHandle = getSheetPrimitiveHandle(handle, surface === "sheet")
  const resolvedInlineTriggerIds = inlineTriggerIds ?? EMPTY_INLINE_TRIGGER_IDS

  useSyncOverlayPrimitiveHandle(
    bridge,
    options.anchored
      ? {
          anchored: true,
          activeHandle:
            options.nativeHandle ?? drawerHandle ?? sheetHandle ?? null,
          inlineTriggerIds: resolvedInlineTriggerIds,
          getInlineTriggerIds,
        }
      : {
          anchored: false,
          activeHandle:
            options.nativeHandle ?? drawerHandle ?? sheetHandle ?? null,
          inlineTriggerIds: resolvedInlineTriggerIds,
          getInlineTriggerIds,
        },
  )

  return { drawerHandle, sheetHandle }
}

export interface UseAnchoredOverlayControllerOptions<
  S extends string,
  TEventDetails extends ResponsiveOverlayChangeEventDetails =
    ResponsiveOverlayChangeEventDetails,
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
  TResolvedSurface extends string = S | "drawer" | "sheet",
  TNativeHandle extends AnchoredOverlayPrimitiveHandleLike<Payload> =
    AnchoredOverlayPrimitiveHandleLike<Payload>,
> extends Omit<
  UseResponsiveOverlayControllerOptions<
    S,
    TEventDetails,
    Payload,
    TBreakpoint,
    TResolvedSurface
  >,
  "primitiveHandleAdapter" | "registerInlineTrigger"
> {
  readonly isAnchoredSurface?:
    ((surface: TResolvedSurface) => boolean) | undefined
  readonly getNativeHandle: (
    handle: ResponsiveOverlayHandle<Payload>,
    surface: TResolvedSurface,
  ) => TNativeHandle | undefined
}

export interface AnchoredOverlayControllerResult<
  S extends string,
  TEventDetails extends ResponsiveOverlayChangeEventDetails =
    ResponsiveOverlayChangeEventDetails,
  Payload = unknown,
  TResolvedSurface extends string = S | "drawer" | "sheet",
  TNativeHandle extends AnchoredOverlayPrimitiveHandleLike<Payload> =
    AnchoredOverlayPrimitiveHandleLike<Payload>,
> {
  readonly controller: ResponsiveOverlayControllerResult<
    S,
    TEventDetails,
    Payload,
    TResolvedSurface
  >
  readonly nativeHandle: TNativeHandle | undefined
  readonly drawerHandle: DrawerPrimitive.Handle<Payload> | undefined
  readonly sheetHandle: DialogPrimitive.Handle<Payload> | undefined
  readonly isAnchoredSurface: boolean
  readonly anchoredOpen: boolean
  readonly anchoredTriggerId: string | null | undefined
}

function getZeroTriggerCount(): number {
  return 0
}

function getEmptyInlineTriggerIds(): readonly string[] {
  return EMPTY_INLINE_TRIGGER_IDS
}

/**
 * Shared anchored-overlay runtime unifying `ResponsivePopover`,
 * `ResponsiveDropdownMenu`, and `ResponsiveHoverCard` detached handle
 * orchestration, inline trigger registration, primitive handle bridging, and
 * unanchored native-surface closing guards.
 */
export function useAnchoredOverlayController<
  S extends string,
  TEventDetails extends ResponsiveOverlayChangeEventDetails =
    ResponsiveOverlayChangeEventDetails,
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
  TResolvedSurface extends string = S | "drawer" | "sheet",
  TNativeHandle extends AnchoredOverlayPrimitiveHandleLike<Payload> =
    AnchoredOverlayPrimitiveHandleLike<Payload>,
>({
  isAnchoredSurface: isAnchoredSurfaceProp,
  getNativeHandle,
  handle,
  componentName = "ResponsiveOverlay",
  nativeSurface,
  ...controllerOptions
}: UseAnchoredOverlayControllerOptions<
  S,
  TEventDetails,
  Payload,
  TBreakpoint,
  TResolvedSurface,
  TNativeHandle
>): AnchoredOverlayControllerResult<
  S,
  TEventDetails,
  Payload,
  TResolvedSurface,
  TNativeHandle
> {
  const inlineTriggerRegistry = useInlineTriggerRegistry()
  const primitiveHandleBridge = useOverlayPrimitiveHandleBridge<Payload>(handle)

  const controller = useResponsiveOverlayController<
    S,
    TEventDetails,
    Payload,
    TBreakpoint,
    TResolvedSurface
  >({
    ...controllerOptions,
    nativeSurface,
    handle,
    componentName,
    primitiveHandleAdapter: primitiveHandleBridge.adapter,
    registerInlineTrigger:
      handle !== undefined
        ? inlineTriggerRegistry.registerInlineTrigger
        : undefined,
  })

  const surface: TResolvedSurface = controller.contextValue.state.surface
  const isAnchoredSurface =
    isAnchoredSurfaceProp !== undefined
      ? isAnchoredSurfaceProp(surface)
      : String(surface) === String(nativeSurface)

  const watchHandleTriggers =
    handle !== undefined && isAnchoredSurface && controller.open
  const getHandleTriggerCount = useCallback(
    () => (handle !== undefined ? handle.getSnapshot().triggerCount : 0),
    [handle],
  )
  const triggerCount = useSyncExternalStore(
    watchHandleTriggers ? handle.subscribe : subscribeNoop,
    watchHandleTriggers ? getHandleTriggerCount : getZeroTriggerCount,
    getZeroTriggerCount,
  )
  const inlineTriggerIds = useSyncExternalStore(
    watchHandleTriggers ? inlineTriggerRegistry.subscribe : subscribeNoop,
    watchHandleTriggers
      ? inlineTriggerRegistry.getSnapshot
      : getEmptyInlineTriggerIds,
    getEmptyInlineTriggerIds,
  )

  const nativeHandle =
    handle !== undefined && isAnchoredSurface
      ? getNativeHandle(handle, surface)
      : undefined

  const { drawerHandle, sheetHandle } = useOverlaySurfaceHandles(
    isAnchoredSurface
      ? {
          handle,
          bridge: primitiveHandleBridge,
          surface,
          nativeHandle,
          anchored: true,
          inlineTriggerIds,
          getInlineTriggerIds: inlineTriggerRegistry.getSnapshot,
        }
      : {
          handle,
          bridge: primitiveHandleBridge,
          surface,
          anchored: false,
          inlineTriggerIds,
          getInlineTriggerIds: inlineTriggerRegistry.getSnapshot,
        },
  )

  const { resolvedAnchorTriggerId, canAnchor } = useAnchoredNativeTriggerGuard({
    handle,
    triggerCount,
    isAnchoredSurface,
    open: controller.open,
    triggerId: controller.triggerId,
    inlineTriggerIds,
    closeOverlay: controller.contextValue.actions.close,
    componentName,
    surfaceName: surface,
  })

  const anchoredOpen = isAnchoredSurface && !canAnchor ? false : controller.open
  const anchoredTriggerId =
    handle !== undefined ? resolvedAnchorTriggerId : controller.triggerId

  return {
    controller,
    nativeHandle,
    drawerHandle,
    sheetHandle,
    isAnchoredSurface,
    anchoredOpen,
    anchoredTriggerId,
  }
}

export interface UseUnanchoredOverlayControllerOptions<
  S extends string,
  TEventDetails extends ResponsiveOverlayChangeEventDetails =
    ResponsiveOverlayChangeEventDetails,
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
  TResolvedSurface extends string = S | "drawer" | "sheet",
  TNativeHandle extends OverlayPrimitiveHandleLike<Payload> =
    OverlayPrimitiveHandleLike<Payload>,
> extends Omit<
  UseResponsiveOverlayControllerOptions<
    S,
    TEventDetails,
    Payload,
    TBreakpoint,
    TResolvedSurface
  >,
  "primitiveHandleAdapter" | "registerInlineTrigger"
> {
  readonly getNativeHandle?:
    | ((
        handle: ResponsiveOverlayHandle<Payload>,
        surface: TResolvedSurface,
      ) => TNativeHandle | undefined)
    | undefined
}

export interface UnanchoredOverlayControllerResult<
  S extends string,
  TEventDetails extends ResponsiveOverlayChangeEventDetails =
    ResponsiveOverlayChangeEventDetails,
  Payload = unknown,
  TResolvedSurface extends string = S | "drawer" | "sheet",
  TNativeHandle extends OverlayPrimitiveHandleLike<Payload> =
    OverlayPrimitiveHandleLike<Payload>,
> {
  readonly controller: ResponsiveOverlayControllerResult<
    S,
    TEventDetails,
    Payload,
    TResolvedSurface
  >
  readonly nativeHandle: TNativeHandle | undefined
  readonly drawerHandle: DrawerPrimitive.Handle<Payload> | undefined
  readonly sheetHandle: DialogPrimitive.Handle<Payload> | undefined
}

/**
 * Shared unanchored-overlay runtime unifying `ResponsiveDialog`,
 * `ResponsiveAlertDialog`, and `ResponsiveSheet` primitive handle bridging
 * and per-Surface handle selection.
 */
export function useUnanchoredOverlayController<
  S extends string,
  TEventDetails extends ResponsiveOverlayChangeEventDetails =
    ResponsiveOverlayChangeEventDetails,
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
  TResolvedSurface extends string = S | "drawer" | "sheet",
  TNativeHandle extends OverlayPrimitiveHandleLike<Payload> =
    OverlayPrimitiveHandleLike<Payload>,
>({
  getNativeHandle,
  handle,
  nativeSurface,
  ...controllerOptions
}: UseUnanchoredOverlayControllerOptions<
  S,
  TEventDetails,
  Payload,
  TBreakpoint,
  TResolvedSurface,
  TNativeHandle
>): UnanchoredOverlayControllerResult<
  S,
  TEventDetails,
  Payload,
  TResolvedSurface,
  TNativeHandle
> {
  const primitiveHandleBridge = useOverlayPrimitiveHandleBridge<Payload>(handle)

  const controller = useResponsiveOverlayController<
    S,
    TEventDetails,
    Payload,
    TBreakpoint,
    TResolvedSurface
  >({
    ...controllerOptions,
    nativeSurface,
    handle,
    primitiveHandleAdapter: primitiveHandleBridge.adapter,
  })

  const surface: TResolvedSurface = controller.contextValue.state.surface
  const nativeHandle =
    handle !== undefined &&
    getNativeHandle !== undefined &&
    String(surface) === String(nativeSurface)
      ? getNativeHandle(handle, surface)
      : undefined

  const { drawerHandle, sheetHandle } = useOverlaySurfaceHandles({
    handle,
    bridge: primitiveHandleBridge,
    surface,
    nativeHandle,
  })

  return {
    controller,
    nativeHandle,
    drawerHandle,
    sheetHandle,
  }
}

export interface UseResolvedOverlayTriggerOptions<
  TSurface extends string,
  Payload = unknown,
  TElement extends HTMLElement = HTMLButtonElement,
> {
  readonly handle: ResponsiveOverlayHandle<Payload> | undefined
  readonly id: string | undefined
  readonly payload: Payload | undefined
  readonly ref: Ref<TElement> | undefined
  readonly isSurface: (value: string | null | undefined) => value is TSurface
  readonly fallbackSurface: TSurface
  readonly missingRootMessage: string
  readonly hasRootContext?: boolean | undefined
}

export interface ResolvedOverlayTriggerResult<
  TSurface extends string,
  TElement extends HTMLElement = HTMLButtonElement,
> {
  readonly surface: TSurface
  readonly edge: EdgeDirection | undefined
  readonly triggerId: string | undefined
  readonly triggerRef: (node: TElement | null) => () => void
  readonly isDetached: boolean
}

/**
 * Shared inline/detached trigger resolution hook unifying context guard,
 * handle registration, ref merging, and Surface/Edge resolution.
 */
export function useResolvedOverlayTrigger<
  TSurface extends string,
  Payload = unknown,
  TElement extends HTMLElement = HTMLButtonElement,
>({
  handle,
  id,
  payload,
  ref,
  isSurface,
  fallbackSurface,
  missingRootMessage,
  hasRootContext,
}: UseResolvedOverlayTriggerOptions<
  TSurface,
  Payload,
  TElement
>): ResolvedOverlayTriggerResult<TSurface, TElement> {
  const overlaySurface = useOptionalResponsiveOverlaySurface()
  const overlayActions = useOptionalResponsiveOverlayActions()
  const handleSnapshot = useResponsiveOverlayHandleSurface(handle)
  const { triggerId, triggerRef, isDetached } = useDetachedOverlayTrigger<
    Payload,
    TElement
  >({
    handle,
    id,
    payload,
    overlayActions,
    userRef: ref,
  })

  const resolvedHasRootContext = hasRootContext ?? overlaySurface !== null
  if (!resolvedHasRootContext && handle === undefined) {
    throw new Error(missingRootMessage)
  }

  const { surface, edge } = resolveOverlayTriggerSurface({
    isDetached,
    overlaySurface,
    handleSnapshot,
    isSurface,
    fallbackSurface,
  })

  return {
    surface,
    edge,
    triggerId,
    triggerRef,
    isDetached,
  }
}
