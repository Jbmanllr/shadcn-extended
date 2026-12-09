"use client"

import {
  createContext,
  use,
  useCallback,
  useMemo,
  useRef,
  useState,
  type ReactNode,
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
  useResponsiveOverlayHandleTriggerMeta,
  type ResponsiveOverlayHandle,
  type ResponsiveOverlayHandleRootBridge,
  type ResponsiveOverlayPayloadRenderFn,
  type ResponsiveOverlayPendingOpenIntent,
} from "@/lib/responsive-overlay-handle"
import {
  createOverlayChangeEventDetails,
  resolveSurfaceModal,
  useDrawerSnapPointsGuard,
  type DrawerSnapPointsConfig,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveOverlayPrimitiveActions,
} from "@/lib/responsive-overlay-helpers"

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

export interface InlineOverlayTriggerEntry<Payload = unknown> {
  readonly element: HTMLElement | null
  readonly payload: Payload | undefined
}

export interface InlineOverlayTriggerRegistration<Payload = unknown> {
  readonly update: (entry: InlineOverlayTriggerEntry<Payload>) => void
  readonly unregister: () => void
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
  readonly registerInlineTriggerEntry?:
    | ((
        triggerId: string,
        entry: InlineOverlayTriggerEntry<unknown>,
      ) => InlineOverlayTriggerRegistration<unknown>)
    | undefined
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
  readonly inlineTriggerId?: string | null | undefined
  readonly triggerElement: HTMLElement | null
  cancel: () => void
}

interface InlineTriggerSlot {
  entry: InlineOverlayTriggerEntry<unknown>
}

interface InlineTriggerOpenState {
  readonly activeTriggerId: string | null
  readonly payload: unknown
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) {
    return false
  }
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function areInlinePayloadsEquivalent(
  a: unknown,
  b: unknown,
  depth = 0,
): boolean {
  if (Object.is(a, b)) {
    return true
  }
  if (depth >= 6) {
    return false
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      return false
    }
    for (let i = 0; i < a.length; i += 1) {
      if (!areInlinePayloadsEquivalent(a[i], b[i], depth + 1)) {
        return false
      }
    }
    return true
  }
  if (!isPlainRecord(a) || !isPlainRecord(b)) {
    return false
  }
  const keysA = Object.keys(a)
  const keysB = Object.keys(b)
  if (keysA.length !== keysB.length) {
    return false
  }
  for (const key of keysA) {
    if (
      !Object.hasOwn(b, key) ||
      !areInlinePayloadsEquivalent(a[key], b[key], depth + 1)
    ) {
      return false
    }
  }
  return true
}

const EMPTY_INLINE_OPEN_STATE: InlineTriggerOpenState = Object.freeze({
  activeTriggerId: null,
  payload: undefined,
})

function findInlineTriggerMatch(
  entries: ReadonlyMap<string, InlineTriggerSlot>,
  trigger: Element | null | undefined,
): {
  readonly triggerId: string
  readonly entry: InlineOverlayTriggerEntry<unknown>
} | null {
  if (trigger === null || trigger === undefined) {
    return null
  }
  for (const [triggerId, slot] of entries) {
    if (slot.entry.element !== null && slot.entry.element === trigger) {
      return { triggerId, entry: slot.entry }
    }
  }
  if (typeof trigger.id === "string" && trigger.id.length > 0) {
    const matched = entries.get(trigger.id)
    if (matched !== undefined) {
      return { triggerId: trigger.id, entry: matched.entry }
    }
  }
  return null
}

function isOverlayHTMLElement(target: unknown): target is HTMLElement {
  if (target === null || target === undefined || typeof target !== "object") {
    return false
  }
  const ownerView =
    "ownerDocument" in target &&
    target.ownerDocument !== null &&
    typeof target.ownerDocument === "object"
      ? (target.ownerDocument as Document).defaultView
      : null
  if (
    ownerView?.HTMLElement !== undefined &&
    target instanceof ownerView.HTMLElement
  ) {
    return true
  }
  return typeof HTMLElement !== "undefined" && target instanceof HTMLElement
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

  const [inlineOpenState, setInlineOpenState] =
    useState<InlineTriggerOpenState>(() => {
      const initialId =
        handle === undefined &&
        !isControlled &&
        !suppressInitialUncontrolledOpen &&
        defaultOpen === true &&
        defaultTriggerId !== undefined &&
        defaultTriggerId !== null &&
        defaultTriggerId.length > 0
          ? defaultTriggerId
          : null
      return initialId !== null
        ? { activeTriggerId: initialId, payload: undefined }
        : EMPTY_INLINE_OPEN_STATE
    })

  const [prevHandle, setPrevHandle] = useState(handle)
  if (prevHandle !== handle) {
    setPrevHandle(handle)
    setPendingControlledOpen(null)
    setInlineOpenState(EMPTY_INLINE_OPEN_STATE)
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
      : activePendingControlledOpen !== null
        ? activePendingControlledOpen.payload
        : inlineOpenState.payload

  const effectiveActiveTriggerId =
    handle !== undefined
      ? activePendingControlledOpen !== null
        ? activePendingControlledOpen.activeTriggerId
        : (handleTriggerMeta.activeTriggerId ??
          (isPendingDefaultOpen ? normalizedDefaultTriggerId : null))
      : activePendingControlledOpen !== null
        ? activePendingControlledOpen.activeTriggerId
        : (triggerIdProp ?? inlineOpenState.activeTriggerId)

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
  const inlineTriggerEntriesRef = useRef<Map<string, InlineTriggerSlot>>(
    new Map(),
  )
  const activeInlineTriggerIdRef = useRef<string | null>(
    triggerIdProp ?? inlineOpenState.activeTriggerId,
  )
  const handleRef = useRef(handle)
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
      activeInlineTriggerIdRef.current = null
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
    handleRef.current = handle
  }, [
    closePrimitive,
    disabled,
    effectiveActionsRef,
    effectiveOpen,
    handle,
    onOpenChangeProp,
    primitiveHandleAdapter,
  ])

  useIsomorphicLayoutEffect(() => {
    if (handle !== undefined || triggerIdProp === undefined) {
      return
    }
    const nextId =
      triggerIdProp !== null && triggerIdProp.length > 0 ? triggerIdProp : null
    activeInlineTriggerIdRef.current = nextId
    const matchedPayload =
      nextId !== null
        ? inlineTriggerEntriesRef.current.get(nextId)?.entry.payload
        : undefined
    setInlineOpenState((current) =>
      current.activeTriggerId === nextId &&
      Object.is(current.payload, matchedPayload)
        ? current
        : { activeTriggerId: nextId, payload: matchedPayload },
    )
  }, [handle, triggerIdProp])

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
        activeInlineTriggerIdRef.current =
          handle === undefined &&
          triggerIdProp !== undefined &&
          triggerIdProp !== null &&
          triggerIdProp.length > 0
            ? triggerIdProp
            : null
      }
      openedViaEventRef.current = false
    } else if (!effectiveOpen && surfaceChanged) {
      clearScheduledTriggerCleanup()
      swappedWhileOpenRef.current = false
      lastOpenTriggerRef.current = null
      activeInlineTriggerIdRef.current = null
    } else if (closedNow) {
      clearScheduledTriggerCleanup()
      if (!swappedWhileOpenRef.current) {
        lastOpenTriggerRef.current = null
        activeInlineTriggerIdRef.current = null
      } else {
        // Post-swap default `finalFocus` consumes `lastOpenTriggerRef` on popup
        // unmount; clear on a bounded fallback if custom `finalFocus` bypasses it.
        clearLastOpenTriggerTimerRef.current = setTimeout(() => {
          clearLastOpenTriggerTimerRef.current = null
          swappedWhileOpenRef.current = false
          lastOpenTriggerRef.current = null
          activeInlineTriggerIdRef.current = null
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
    triggerIdProp,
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
        activeInlineTriggerIdRef.current = pending.inlineTriggerId ?? null
        if (handle !== undefined) {
          handle.syncState({
            open: true,
            activeTriggerId: pending.activeTriggerId,
            openedWithoutTrigger: pending.openedWithoutTrigger,
            payload: pending.payload,
          })
        } else {
          setInlineOpenState((current) =>
            current.activeTriggerId === pending.activeTriggerId &&
            Object.is(current.payload, pending.payload)
              ? current
              : {
                  activeTriggerId: pending.activeTriggerId,
                  payload: pending.payload,
                },
          )
        }
        return
      }
      if (handle === undefined && triggerIdProp === undefined) {
        setInlineOpenState((current) =>
          current.activeTriggerId === null && current.payload === undefined
            ? current
            : EMPTY_INLINE_OPEN_STATE,
        )
      }
      handle?.syncState({ open: true })
    } else {
      handle?.syncState({ open: false })
    }
  }, [
    clearPendingControlledOpen,
    disabled,
    handle,
    isControlled,
    openProp,
    triggerIdProp,
  ])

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

      const inlineMatch = nextOpen
        ? findInlineTriggerMatch(
            inlineTriggerEntriesRef.current,
            eventDetails.trigger,
          )
        : null
      const triggerElement =
        inlineMatch?.entry.element ??
        (isOverlayHTMLElement(eventDetails.trigger)
          ? eventDetails.trigger
          : null)
      const matchedInlineTriggerId = inlineMatch?.triggerId ?? null
      const matchedInlinePayload = inlineMatch?.entry.payload

      if (nextOpen && (!isControlled || effectiveOpenRef.current)) {
        swappedWhileOpenRef.current = false
        openedViaEventRef.current = true
        lastOpenTriggerRef.current = triggerElement
        activeInlineTriggerIdRef.current = matchedInlineTriggerId
        if (handle === undefined) {
          setInlineOpenState((current) =>
            current.activeTriggerId === matchedInlineTriggerId &&
            Object.is(current.payload, matchedInlinePayload)
              ? current
              : {
                  activeTriggerId: matchedInlineTriggerId,
                  payload: matchedInlinePayload,
                },
          )
        }
      } else if (nextOpen && handle === undefined) {
        clearPendingControlledOpen()
        const scheduledAtCommitGen = commitGenRef.current
        const record: PendingControlledOpenRecord = {
          activeTriggerId: matchedInlineTriggerId,
          inlineTriggerId: matchedInlineTriggerId,
          openedWithoutTrigger:
            eventDetails.reason === "imperative-action" &&
            eventDetails.trigger === undefined,
          payload: matchedInlinePayload,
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
            inlineTriggerId: matchedInlineTriggerId,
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

      if (!nextOpen) {
        clearPendingControlledOpen()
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

  const registerInlineTriggerEntry = useCallback(
    (
      triggerId: string,
      initialEntry: InlineOverlayTriggerEntry<unknown>,
    ): InlineOverlayTriggerRegistration<unknown> => {
      const slot: InlineTriggerSlot = { entry: initialEntry }
      inlineTriggerEntriesRef.current.set(triggerId, slot)
      const syncActivePayload = (nextPayload: unknown) => {
        if (
          handleRef.current !== undefined ||
          activeInlineTriggerIdRef.current !== triggerId
        ) {
          return
        }
        setInlineOpenState((current) =>
          current.activeTriggerId === triggerId &&
          areInlinePayloadsEquivalent(current.payload, nextPayload)
            ? current
            : {
                activeTriggerId: triggerId,
                payload: nextPayload,
              },
        )
      }
      syncActivePayload(initialEntry.payload)
      return {
        update(nextEntry) {
          if (inlineTriggerEntriesRef.current.get(triggerId) !== slot) {
            return
          }
          const payloadChanged = !Object.is(
            slot.entry.payload,
            nextEntry.payload,
          )
          slot.entry = nextEntry
          if (payloadChanged) {
            syncActivePayload(nextEntry.payload)
          }
        },
        unregister() {
          if (inlineTriggerEntriesRef.current.get(triggerId) === slot) {
            inlineTriggerEntriesRef.current.delete(triggerId)
          }
        },
      }
    },
    [],
  )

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

    const activeInlineId = activeInlineTriggerIdRef.current
    if (activeInlineId !== null) {
      const inlineEl =
        inlineTriggerEntriesRef.current.get(activeInlineId)?.entry.element ??
        null
      if (inlineEl !== null && inlineEl.isConnected) {
        return inlineEl
      }
    }

    if (
      lastOpenTriggerRef.current !== null &&
      lastOpenTriggerRef.current.isConnected
    ) {
      return lastOpenTriggerRef.current
    }
    if (triggerRef.current !== null && triggerRef.current.isConnected) {
      return triggerRef.current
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
        activeInlineTriggerIdRef.current = null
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
      activeInlineTriggerIdRef.current = null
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
      registerInlineTriggerEntry,
    }),
    [
      getTriggerElement,
      handle,
      registerInlineTrigger,
      registerInlineTriggerEntry,
      resolveFinalFocus,
    ],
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
