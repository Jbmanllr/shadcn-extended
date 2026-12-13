"use client"

import {
  createRef,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"

import { useCompiledResponsiveSurface } from "@/hooks/use-responsive-surface"
import {
  createOverlayChangeEventDetails,
  edgeToDrawerSwipeDirection,
  isConnectedOverlayHTMLElement,
  isVerticalEdge,
  resolveOverlayFinalFocusTarget,
  type AdaptiveOverlayHandleLike,
  type AdaptiveOverlayHandleRootBridgeLike,
  type AdaptiveOverlayHandleStateSnapshotLike,
  type AdaptiveOverlayHandleTriggerMetaSnapshotLike,
  type AdaptiveOverlaySurfaceHandleLike,
  type AdaptiveOverlaySurfaceSnapshot,
} from "@/lib/overlay-surface-contract"
import {
  canReceiveFocus,
  captureOverlayFocus,
  isEditableTrigger,
  restoreOverlayFocus,
} from "@/lib/overlay-focus"
import { useOverlaySafety } from "@/lib/overlay-safety"
import { renderOverlayBranch } from "@/lib/overlay-branch"
import {
  mergeRefs,
  useIsomorphicLayoutEffect,
  useValueWhileOpen,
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
  type EdgeDirection,
  type OverlayModalMode,
  type ResolvedSurfaceVariant,
  type ResponsiveModalProp,
  type ResponsiveOverlayInput,
} from "@/lib/responsive-engine"
import { subscribeNoop, warnDevOnce } from "@/lib/runtime-primitives"

export { edgeToDrawerSwipeDirection }
export type {
  AdaptiveOverlayHandleLike,
  AdaptiveOverlayHandleRootBridgeLike,
  AdaptiveOverlayHandleStateSnapshotLike,
  AdaptiveOverlayHandleTriggerMetaSnapshotLike,
  AdaptiveOverlaySurfaceHandleLike,
  AdaptiveOverlaySurfaceSnapshot,
}

/**
 * Structural subset of Base UI `Root.ChangeEventDetails` shared across
 * `Dialog`, `Drawer`, `Popover`, `AlertDialog`, and `Sheet`.
 */
export interface AdaptiveOverlayChangeEventDetails {
  readonly reason: string
  readonly event: Event
  cancel(): void
  allowPropagation(): void
  readonly isCanceled: boolean
  readonly isPropagationAllowed: boolean
  readonly preventUnmountOnClose?: (() => void) | undefined
  readonly trigger?: Element | undefined
}

export interface AdaptiveOverlayPrimitiveActions {
  readonly close: () => void
  readonly unmount: () => void
}

export interface AdaptiveOverlayActions extends AdaptiveOverlayPrimitiveActions {
  readonly preventUnmountOnClose: () => void
}

export type AdaptiveOverlayFinalFocusInteractionType =
  "mouse" | "touch" | "pen" | "keyboard" | ""

export type AdaptiveOverlayFinalFocus =
  | boolean
  | RefObject<HTMLElement | null>
  | ((
      closeType: AdaptiveOverlayFinalFocusInteractionType,
    ) => boolean | HTMLElement | null | void)
  | undefined

export type AdaptiveOverlayDrawerSwipeDirection =
  "down" | "up" | "left" | "right"

const IDLE_HANDLE_STATE_SNAPSHOT: AdaptiveOverlayHandleStateSnapshotLike<never> =
  Object.freeze({
    open: false,
    payload: undefined,
    activeTriggerId: null,
    openedWithoutTrigger: false,
  })

const IDLE_HANDLE_TRIGGER_META_SNAPSHOT: AdaptiveOverlayHandleTriggerMetaSnapshotLike<never> =
  Object.freeze({
    payload: undefined,
    activeTriggerId: null,
    openedWithoutTrigger: false,
  })

function getIdleHandleStateSnapshot<
  Payload,
>(): AdaptiveOverlayHandleStateSnapshotLike<Payload> {
  return IDLE_HANDLE_STATE_SNAPSHOT
}

function getIdleHandleTriggerMetaSnapshot<
  Payload,
>(): AdaptiveOverlayHandleTriggerMetaSnapshotLike<Payload> {
  return IDLE_HANDLE_TRIGGER_META_SNAPSHOT
}

function wrapOverlayChangeEventDetails(
  rawDetails: AdaptiveOverlayChangeEventDetails | undefined,
  onPreventUnmountOnClose: () => void,
): AdaptiveOverlayChangeEventDetails {
  if (rawDetails === undefined) {
    return createOverlayChangeEventDetails({
      reason: "none",
      event: new Event("change"),
      onPreventUnmountOnClose,
    })
  }
  return {
    get reason() {
      return rawDetails.reason
    },
    get event() {
      return rawDetails.event
    },
    get trigger() {
      return rawDetails.trigger
    },
    get isCanceled() {
      return rawDetails.isCanceled
    },
    get isPropagationAllowed() {
      return rawDetails.isPropagationAllowed
    },
    cancel() {
      rawDetails.cancel()
    },
    allowPropagation() {
      rawDetails.allowPropagation()
    },
    preventUnmountOnClose() {
      onPreventUnmountOnClose()
      rawDetails.preventUnmountOnClose?.()
    },
  }
}

const branchWarnings = /*#__PURE__*/ new Set<string>()

function isOverlayModalMode(value: unknown): value is OverlayModalMode {
  return typeof value === "boolean" || value === "trap-focus"
}

function resolveOverlayModalMode(
  modal: ResponsiveModalProp<string> | undefined,
  surface: string,
  defaults: OverlayModalMode | Readonly<Record<string, OverlayModalMode>>,
): OverlayModalMode {
  const surfaceDefault = isOverlayModalMode(defaults)
    ? defaults
    : (defaults[surface] ?? true)
  if (modal === undefined) {
    return surfaceDefault
  }
  if (isOverlayModalMode(modal)) {
    return modal
  }
  return modal[surface] ?? surfaceDefault
}

// Multiple content getters can share one controller. Cache by caller
// without keeping discarded inline refs alive.
function createContentRefGetter() {
  type Binding = AdaptiveOverlayContentProps["ref"]
  const bindings = new WeakMap<
    NonNullable<Ref<HTMLElement>>,
    { attach: Binding; merged: Binding }
  >()
  return (attach: Binding, ref?: Ref<HTMLElement>) => {
    if (!ref) return attach
    const cached = bindings.get(ref)
    if (cached?.attach === attach) return cached.merged
    const merged = mergeRefs<HTMLElement>(attach, ref)
    bindings.set(ref, { attach, merged })
    return merged
  }
}

type CloseObserver = (open: false) => void

interface RootBinding {
  actions: RefObject<AdaptiveOverlayPrimitiveActions | null>
  complete: CloseObserver
}

// Each render collects only its own root subscriptions. Only the committed
// exit owns them, so an abandoned render cannot reset another session.
function createCloseObservers() {
  const observers = new Set<CloseObserver>()
  const roots: RootBinding[] = []
  let selectedNative: CloseObserver | undefined
  return {
    observeClose(callback: CloseObserver) {
      observers.add(callback)
    },
    bindRoot(complete: CloseObserver) {
      const actions = createRef<AdaptiveOverlayPrimitiveActions>()
      roots.push({ actions, complete })
      return actions
    },
    selectNative(complete: CloseObserver) {
      selectedNative = complete
    },
    // Adaptive evaluates several getters. Only the committed primitive
    // attaches its actions before the controller captures the exit.
    mountedRoot() {
      return roots.find((root) => root.actions.current !== null)
    },
    notify(complete = selectedNative) {
      if (complete) observers.add(complete)
      for (const callback of observers) callback(false)
    },
  }
}

function createSyntheticDetails(
  reason: string,
  onPreventUnmountOnClose: () => void,
  trigger?: Element,
): AdaptiveOverlayChangeEventDetails {
  return createOverlayChangeEventDetails({
    reason,
    event: new Event("change"),
    trigger,
    onPreventUnmountOnClose,
  })
}

type OverlayOpenChangeCallback = {
  bivarianceHack(
    open: boolean,
    eventDetails: AdaptiveOverlayChangeEventDetails,
  ): void
}["bivarianceHack"]

type OverlayCommitMode = "immediate" | "staged"

export interface UseAdaptiveOverlayOptions<
  TNative extends string = "dialog",
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> {
  /** Selection Commit default for a bound Staged Draft, held until effective close. */
  readonly commitMode?:
    | OverlayCommitMode
    | Partial<Record<TNative | "drawer" | "sheet", OverlayCommitMode>>
    | undefined
  readonly responsive?: ResponsiveOverlayInput<TNative, TBreakpoint> | undefined
  readonly nativeSurface?: TNative | undefined
  readonly defaultDrawerEdge?: EdgeDirection | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?: OverlayOpenChangeCallback | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly disabled?: boolean | undefined
  readonly modal?: ResponsiveModalProp<TNative | "drawer" | "sheet"> | undefined
  readonly defaultModal?:
    OverlayModalMode | Readonly<Record<string, OverlayModalMode>> | undefined
  readonly handle?: AdaptiveOverlayHandleLike<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly actionsRef?:
    | RefObject<AdaptiveOverlayActions | null>
    | RefObject<AdaptiveOverlayPrimitiveActions | null>
    | undefined
}

export interface AdaptiveOverlayRootPropOverrides {
  readonly onOpenChange?: OverlayOpenChangeCallback | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly [key: string]: unknown
}

export interface AdaptiveOverlayNativeRootPropOverrides extends AdaptiveOverlayRootPropOverrides {
  /**
   * Optional slot identifier for multi-trigger native hosts (such as stock
   * `<MenubarMenu>`). When set, only the active slot opens natively while
   * adapted surfaces receive the active slot via `overlay.activeTriggerId`.
   */
  readonly slotId?: string | undefined
  /**
   * Whether the native surface is currently active. Defaults to
   * `overlay.surface === nativeSurface` (when `responsive` is configured).
   * Pass explicitly when breakpoints are driven externally without passing
   * `responsive` to `useAdaptiveOverlay()`.
   */
  readonly active?: boolean | undefined
}

export interface AdaptiveOverlayRootProps {
  readonly open: boolean
  readonly modal?: OverlayModalMode | undefined
  readonly actionsRef: RefObject<AdaptiveOverlayPrimitiveActions | null>
  readonly onOpenChange: (
    open: boolean,
    eventDetails?: AdaptiveOverlayChangeEventDetails,
  ) => void
  readonly onOpenChangeComplete: (open: boolean) => void
}

export interface AdaptiveOverlayNativeRootProps {
  readonly open: boolean
  readonly modal?: boolean | undefined
  readonly actionsRef?:
    RefObject<AdaptiveOverlayPrimitiveActions | null> | undefined
  readonly onOpenChange: (
    open: boolean,
    eventDetails?: AdaptiveOverlayChangeEventDetails,
  ) => void
  readonly onOpenChangeComplete: (open: boolean) => void
}

export interface AdaptiveOverlayTriggerPropOverrides<Payload = unknown> {
  readonly id?: string | undefined
  readonly payload?: Payload | undefined
  readonly ref?: Ref<HTMLElement> | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
  readonly [key: string]: unknown
}

export interface AdaptiveOverlayTriggerProps {
  readonly id?: string | undefined
  readonly ref: (node: HTMLElement | null) => () => void
  readonly onClick: (event: MouseEvent<HTMLElement>) => void
}

export interface AdaptiveOverlayContentPropOverrides {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly finalFocus?: AdaptiveOverlayFinalFocus | undefined
  readonly [key: string]: unknown
}

export interface AdaptiveOverlayContentProps {
  readonly ref: (node: HTMLElement | null) => () => void
  readonly finalFocus: AdaptiveOverlayFinalFocus
  readonly "data-adaptive-deferred"?: string | undefined
  readonly "data-adaptive-swapped"?: "" | undefined
  readonly "data-non-modal"?: "" | undefined
}

export interface AdaptiveOverlayHoverCardContentProps {
  readonly ref: (node: HTMLElement | null) => () => void
  readonly "data-adaptive-deferred"?: string | undefined
  readonly "data-adaptive-swapped"?: "" | undefined
}

export interface UseAdaptiveOverlayResult<
  TNative extends string = "dialog",
  Payload = unknown,
> {
  /** A hover opening that has not yet been confirmed by the user. */
  readonly isHoverPreview: boolean
  /** Confirm a preview when a stock trigger activates the already open item. */
  readonly confirmIntent: () => void
  readonly commitMode: OverlayCommitMode
  readonly resolved: ResolvedSurfaceVariant<TNative | "drawer" | "sheet">
  readonly surface: TNative | "drawer" | "sheet"
  readonly edge: EdgeDirection | undefined
  readonly drawerSwipeDirection: AdaptiveOverlayDrawerSwipeDirection
  readonly open: boolean
  readonly modal: OverlayModalMode
  readonly payload: Payload | undefined
  readonly activeTriggerId: string | null
  readonly hostGeneration: number
  readonly transitionGeneration: number
  readonly swapPhase: "idle" | "withdrawing"
  readonly isSwapActive: boolean
  readonly isSwappedEntry: boolean
  readonly hasVerticalDrawer: boolean
  readonly renderBranch: (
    tier: string | null,
    branches: Readonly<Record<string, ReactNode>>,
  ) => ReactNode
  readonly actionsRef: RefObject<AdaptiveOverlayActions>
  readonly triggerRef: RefObject<HTMLElement | null>
  readonly contentRef: RefObject<HTMLElement | null>
  readonly setOpen: (open: boolean) => void
  readonly close: () => void
  readonly getDismissTriggerElement: () => HTMLElement | null
  readonly onOutsideDismissOpenChange: (
    open: boolean,
    eventDetails: AdaptiveOverlayChangeEventDetails,
  ) => void
  readonly root: AdaptiveOverlayRootProps
  readonly trigger: AdaptiveOverlayTriggerProps
  readonly content: AdaptiveOverlayContentProps
  readonly hoverCardContent: AdaptiveOverlayHoverCardContentProps
  readonly getRootProps: <
    TProps extends AdaptiveOverlayRootPropOverrides = Record<string, never>,
  >(
    overrides?: TProps,
  ) => Omit<
    TProps,
    "open" | "modal" | "actionsRef" | "onOpenChange" | "onOpenChangeComplete"
  > &
    AdaptiveOverlayRootProps
  readonly getNativeRootProps: {
    (slotId?: string): AdaptiveOverlayNativeRootProps
    <TProps extends AdaptiveOverlayNativeRootPropOverrides>(
      overrides: TProps,
    ): Omit<
      TProps,
      | "open"
      | "modal"
      | "actionsRef"
      | "onOpenChange"
      | "onOpenChangeComplete"
      | "slotId"
      | "active"
    > &
      AdaptiveOverlayNativeRootProps
  }
  readonly getTriggerProps: <
    TProps extends AdaptiveOverlayTriggerPropOverrides<Payload> = Record<
      string,
      never
    >,
  >(
    overrides?: TProps,
  ) => Omit<TProps, "ref" | "onClick" | "payload"> & AdaptiveOverlayTriggerProps
  readonly getContentProps: <
    TProps extends AdaptiveOverlayContentPropOverrides = Record<string, never>,
  >(
    overrides?: TProps,
  ) => Omit<
    TProps,
    "ref" | "finalFocus" | "data-adaptive-swapped" | "data-non-modal"
  > &
    AdaptiveOverlayContentProps
}

/**
 * Hardened two-phase `S1` Surface Swap controller hook for composing unmodified
 * stock `Dialog`, `Drawer`, `Sheet`, `Popover`, and `AlertDialog` primitives.
 *
 * - Suppresses departing `FloatingFocusManager` microtask `returnFocus` via a
 *   synchronous pre-paint withdrawal commit (`finalFocus: false`).
 * - Tracks `{ hostGeneration, transitionGeneration }` to deduplicate open-swap
 *   `onOpenChangeComplete(true)` and synthesize exact-once `false` completions
 *   across mid-exit swaps without wedging mid-exit reopens.
 * - Enforces synchronous `details.isCanceled` veto ordering (§1), controlled
 *   `open` symmetry (§8), a swap-stable `actionsRef` proxy, `finalFocus`
 *   trigger recovery, `data-adaptive-swapped` anti-flash markers, and zero-prop
 *   `0 B` opt-in `createAdaptiveOverlayHandle` consumption.
 */
export function useAdaptiveOverlay<
  TNative extends string = "dialog",
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>(
  options: UseAdaptiveOverlayOptions<TNative, Payload, TBreakpoint> = {},
): UseAdaptiveOverlayResult<TNative, Payload> {
  const {
    responsive,
    commitMode: commitModeProp,
    nativeSurface = "dialog" as TNative,
    defaultDrawerEdge,
    open: openProp,
    defaultOpen = false,
    onOpenChange: onOpenChangeProp,
    onOpenChangeComplete: onOpenChangeCompleteProp,
    disabled = false,
    modal: modalProp,
    defaultModal: defaultModalProp,
    handle,
    triggerId: triggerIdProp,
    defaultTriggerId,
    actionsRef: callerActionsRef,
  } = options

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

  const [branches, setBranches] = useState({ total: 0, destinations: 0 })
  const mountedBranches = useRef(branches)
  const pendingBranches = useRef(0)
  const [pendingBranchSwap, setPendingBranchSwap] = useState(false)
  const externalBranchDriven = branches.total > 0
  const missingDestination = externalBranchDriven && branches.destinations === 0
  const implicitBranches = externalBranchDriven && responsive === undefined
  const needsSurfaceIdentity =
    handle !== undefined ||
    typeof commitModeProp === "object" ||
    typeof modalProp === "object" ||
    typeof defaultModalProp === "object"
  const disableInternalSurfaceListeners =
    implicitBranches && !needsSurfaceIdentity
  if (implicitBranches && needsSurfaceIdentity) {
    warnDevOnce(
      branchWarnings,
      nativeSurface,
      "[systheme] Pass responsive to useAdaptiveOverlay when a handle, commit mode or modal policy depends on the active Surface. Using the configured default because Adaptive branches cannot identify arbitrary JSX.",
    )
  }

  const compiled = compileResponsiveTable<
    TNative | "drawer" | "sheet",
    Readonly<Record<string, string>>
  >(responsive, nativeSurface, {
    breakpoints: breakpointConfig.breakpoints,
    defaultEdge,
    defaultResponsive,
    ssrBreakpoint: breakpointConfig.ssrBreakpoint,
  })
  const targetResolved = useCompiledResponsiveSurface(compiled, {
    breakpointConfig,
    disabled: disableInternalSurfaceListeners,
    ...(disableInternalSurfaceListeners
      ? { disabledValue: compiled.table.base }
      : {}),
  })
  const hasVerticalDrawer = useMemo(
    () =>
      Object.values(compiled.table).some(
        (variant) =>
          variant.surface === "drawer" &&
          isVerticalEdge(getResolvedSurfaceEdge(variant)),
      ),
    [compiled],
  )

  const isControlled = openProp !== undefined

  // Dependency-inverted optional handle consumption (0 B when createAdaptiveOverlayHandle is unused)
  const handleStateSnapshot = useSyncExternalStore(
    !isControlled && handle !== undefined
      ? handle.subscribeState
      : subscribeNoop,
    !isControlled && handle !== undefined
      ? handle.getStateSnapshot
      : getIdleHandleStateSnapshot<Payload>,
    !isControlled && handle !== undefined
      ? handle.getServerStateSnapshot
      : getIdleHandleStateSnapshot<Payload>,
  )
  const handleTriggerMetaSnapshot = useSyncExternalStore(
    isControlled && handle !== undefined
      ? handle.subscribeTriggerMeta
      : subscribeNoop,
    isControlled && handle !== undefined
      ? handle.getTriggerMetaSnapshot
      : getIdleHandleTriggerMetaSnapshot<Payload>,
    isControlled && handle !== undefined
      ? handle.getServerTriggerMetaSnapshot
      : getIdleHandleTriggerMetaSnapshot<Payload>,
  )
  const activeHandleMeta = isControlled
    ? handleTriggerMetaSnapshot
    : handleStateSnapshot

  const [uncontrolledOpen, setUncontrolledOpen] = useState<boolean>(() =>
    disabled ? false : defaultOpen,
  )
  const [inlineTriggerState, setInlineTriggerState] = useState<{
    readonly activeTriggerId: string | null
    readonly payload: Payload | undefined
  }>(() => ({
    activeTriggerId: defaultTriggerId ?? null,
    payload: undefined,
  }))

  const [requestedTrigger, setRequestedTrigger] = useState<{
    element: HTMLElement | null
    meta: AdaptiveOverlayHandleTriggerMetaSnapshotLike<Payload>
    wasOpen: boolean
  } | null>(null)
  const [prevDisabled, setPrevDisabled] = useState(disabled)
  if (prevDisabled !== disabled) {
    setPrevDisabled(disabled)
    if (disabled && !isControlled && uncontrolledOpen) {
      setUncontrolledOpen(false)
    }
  }

  const effectiveOpen: boolean = disabled
    ? false
    : isControlled
      ? openProp
      : handle !== undefined
        ? handleStateSnapshot.open
        : uncontrolledOpen

  // A controlled opening becomes effective only when its owner accepts it in
  // the same update. A controlled change of slot can also acknowledge a switch.
  const acceptedTrigger =
    requestedTrigger &&
    effectiveOpen &&
    (!requestedTrigger.wasOpen ||
      triggerIdProp === requestedTrigger.meta.activeTriggerId)
      ? requestedTrigger
      : null
  const activeMeta =
    acceptedTrigger?.meta ?? (handle ? activeHandleMeta : inlineTriggerState)
  const activeTriggerId =
    triggerIdProp !== undefined ? triggerIdProp : activeMeta.activeTriggerId
  const activePayload = activeMeta.payload

  // Track real `effectiveOpen` transitions via monotonic `transitionGeneration`
  const [openTracking, setOpenTracking] = useState<{
    readonly prevOpen: boolean
    readonly transitionGeneration: number
    readonly isExiting: boolean
    readonly swappedEntry: boolean
  }>(() => ({
    prevOpen: effectiveOpen,
    transitionGeneration: effectiveOpen ? 1 : 0,
    isExiting: false,
    swappedEntry: false,
  }))

  let transitionGeneration = openTracking.transitionGeneration
  let isExiting = openTracking.isExiting
  let swappedEntry = openTracking.swappedEntry

  if (openTracking.prevOpen !== effectiveOpen) {
    transitionGeneration = openTracking.transitionGeneration + 1
    isExiting = !effectiveOpen
    swappedEntry = false
    setOpenTracking({
      prevOpen: effectiveOpen,
      transitionGeneration,
      isExiting,
      swappedEntry,
    })
  }

  const [preventUnmountActive, setPreventUnmountActive] = useState(false)
  const [committedResolved, setCommittedResolved] =
    useState<ResolvedSurfaceVariant<TNative | "drawer" | "sheet">>(
      targetResolved,
    )
  const [hostGeneration, setHostGeneration] = useState(0)

  const surfaceDiffers =
    !disableInternalSurfaceListeners &&
    targetResolved.surface !== committedResolved.surface
  const edgeDiffers =
    !disableInternalSurfaceListeners &&
    !surfaceDiffers &&
    getResolvedSurfaceEdge(targetResolved) !==
      getResolvedSurfaceEdge(committedResolved)
  const isSwapActive = effectiveOpen || isExiting || preventUnmountActive
  const commitMode = useValueWhileOpen(
    effectiveOpen,
    (typeof commitModeProp === "object"
      ? commitModeProp[targetResolved.surface as TNative | "drawer" | "sheet"]
      : commitModeProp) ?? "immediate",
    isExiting || preventUnmountActive,
  )

  const [hoverOnly, setHoverOnly] = useState(false)
  if (hoverOnly && !effectiveOpen) setHoverOnly(false)
  const changing = surfaceDiffers || pendingBranchSwap
  const {
    attach: watchInput,
    ready: transferReady,
    deferred,
  } = useOverlaySafety(effectiveOpen, changing || missingDestination)
  const confirmIntent = useCallback(() => setHoverOnly(false), [])
  const dismissPreview = effectiveOpen && hoverOnly && changing
  const needsTwoPhaseSwap =
    changing &&
    transferReady &&
    isSwapActive &&
    !dismissPreview &&
    !(effectiveOpen && missingDestination)

  // Idle-closed or same-surface edge morph fast-paths: update directly without withdrawal or hostGeneration bump.
  if ((surfaceDiffers && !isSwapActive) || edgeDiffers) {
    setCommittedResolved(targetResolved)
  }
  const swapPhase: "idle" | "withdrawing" = needsTwoPhaseSwap
    ? "withdrawing"
    : "idle"

  // Refs synced in layout effects (never mutated during render)
  const triggerRef = useRef<HTMLElement | null>(null)
  const lastOpenTriggerRef = useRef<HTMLElement | null>(null)
  const pendingTriggerClickRef = useRef<{
    readonly element: HTMLElement | null
    readonly id: string | undefined
    readonly payload: Payload | undefined
  } | null>(null)
  const contentRef = useRef<HTMLElement | null>(null)
  const lastFocused = useRef<Element | null>(null)
  const focusSnapshot = useRef<ReturnType<typeof captureOverlayFocus>>(null)
  const internalPrimitiveActionsRef =
    useRef<AdaptiveOverlayPrimitiveActions | null>(null)
  const boundRoot = useRef<RootBinding | undefined>(undefined)

  const activeHostGenRef = useRef(hostGeneration)
  const transitionGenRef = useRef(transitionGeneration)
  const completedTransitionGenRef = useRef(0)
  const closeObservers = createCloseObservers()
  const pendingClose = useRef<{
    generation: number
    root?: CloseObserver
    notify: (complete?: CloseObserver) => void
  } | null>(null)
  const preventUnmountRequestedRef = useRef(false)
  const effectiveOpenRef = useRef(effectiveOpen)

  const latestCallbacksRef = useRef({
    onOpenChange: onOpenChangeProp,
    onOpenChangeComplete: onOpenChangeCompleteProp,
    isControlled,
    disabled,
    handle,
    activeTriggerId,
    activePayload,
  })

  const getDismissTriggerElement = useCallback((): HTMLElement | null => {
    const latest = latestCallbacksRef.current
    if (latest.handle !== undefined && latest.activeTriggerId !== null) {
      const registeredEl = latest.handle.getTrigger(
        latest.activeTriggerId,
      )?.element
      if (isConnectedOverlayHTMLElement(registeredEl)) {
        return registeredEl
      }
    }
    return triggerRef.current
  }, [])

  const finishClose = useCallback((complete?: CloseObserver) => {
    const closing = pendingClose.current
    if (!closing) return
    pendingClose.current = null
    completedTransitionGenRef.current = closing.generation
    setPreventUnmountActive(false)
    setOpenTracking((prev) =>
      prev.isExiting ? { ...prev, isExiting: false } : prev,
    )
    closing.notify(complete ?? closing.root)
    latestCallbacksRef.current.onOpenChangeComplete?.(false)
  }, [])

  useIsomorphicLayoutEffect(() => {
    activeHostGenRef.current = hostGeneration
    const mountedRoot = closeObservers.mountedRoot()
    if (mountedRoot || !boundRoot.current?.actions.current)
      boundRoot.current = mountedRoot
    if (transitionGenRef.current !== transitionGeneration) {
      if (effectiveOpen) {
        // Reopening can interrupt a pending exit without a Surface Swap.
        finishClose()
      } else {
        pendingClose.current = {
          generation: transitionGeneration,
          notify: closeObservers.notify,
          root: boundRoot.current?.complete,
        }
      }
    }
    transitionGenRef.current = transitionGeneration
    effectiveOpenRef.current = effectiveOpen
    if (!effectiveOpen) {
      focusSnapshot.current = null
      lastFocused.current = null
    }
    latestCallbacksRef.current = {
      onOpenChange: onOpenChangeProp,
      onOpenChangeComplete: onOpenChangeCompleteProp,
      isControlled,
      disabled,
      handle,
      activeTriggerId,
      activePayload,
    }
  })

  // Phase 2 of hardened S1 Surface Swap: runs synchronously after departing child
  // FloatingFocusManager updated `returnFocusRef.current = false`, before paint.
  useIsomorphicLayoutEffect(() => {
    // Child layout effects have registered the incoming destinations, even
    // when an explicit responsive map changed in this same commit.
    const mounted = mountedBranches.current
    if (
      !needsTwoPhaseSwap ||
      (!surfaceDiffers && pendingBranches.current === 0) ||
      (effectiveOpen && mounted.total > 0 && mounted.destinations === 0)
    ) {
      return
    }
    if (!effectiveOpen && !preventUnmountActive) finishClose()
    if (effectiveOpen)
      focusSnapshot.current = captureOverlayFocus(
        contentRef.current,
        lastFocused.current,
        getDismissTriggerElement(),
      )
    const nextHostGen = hostGeneration + 1
    activeHostGenRef.current = nextHostGen
    setHostGeneration(nextHostGen)
    if (!disableInternalSurfaceListeners) {
      setCommittedResolved(targetResolved)
    }
    setOpenTracking((prev) => ({
      ...prev,
      isExiting: false,
      swappedEntry: effectiveOpen,
    }))
  }, [
    surfaceDiffers,
    disableInternalSurfaceListeners,
    effectiveOpen,
    hostGeneration,
    finishClose,
    getDismissTriggerElement,
    needsTwoPhaseSwap,
    preventUnmountActive,
    targetResolved,
    transitionGeneration,
  ])

  const registerBranchDriver = useCallback((hasDestination: boolean) => {
    const update = (delta: number) => {
      const current = mountedBranches.current
      const next = {
        total: current.total + delta,
        destinations: current.destinations + (hasDestination ? delta : 0),
      }
      mountedBranches.current = next
      setBranches(next)
    }
    update(1)
    return () => update(-1)
  }, [])

  const requestBranchSwap = useCallback(() => {
    // The branch requests a swap in its layout effect before the parent's
    // effect has observed a simultaneous controlled opening.
    pendingBranches.current++
    setPendingBranchSwap(true)
    return () => {
      pendingBranches.current--
      if (!pendingBranches.current) setPendingBranchSwap(false)
    }
  }, [])

  // Sync active surface/edge & controlled open into optional handle
  const committedSurface = committedResolved.surface as
    TNative | "drawer" | "sheet"
  const committedEdge = getResolvedSurfaceEdge(committedResolved)

  useEffect(() => {
    if (handle === undefined) {
      return
    }
    handle.setActiveSurface(committedSurface, committedEdge ?? null)
  }, [committedEdge, committedSurface, handle])

  useIsomorphicLayoutEffect(() => {
    if (requestedTrigger) {
      setRequestedTrigger(null)
    }
    if (acceptedTrigger) {
      lastOpenTriggerRef.current = acceptedTrigger.element
      if (!handle) {
        setInlineTriggerState(acceptedTrigger.meta)
      }
    }
    if (isControlled) {
      handle?.syncState({ open: effectiveOpen, ...acceptedTrigger?.meta })
    }
  }, [acceptedTrigger, effectiveOpen, handle, isControlled, requestedTrigger])

  // Seed uncontrolled defaultOpen onto handle on mount
  useEffect(() => {
    if (
      handle === undefined ||
      isControlled ||
      disabled ||
      !defaultOpen ||
      handle.isOpen
    ) {
      return
    }
    const registered =
      defaultTriggerId != null ? handle.getTrigger(defaultTriggerId) : undefined
    handle.syncState({
      open: true,
      activeTriggerId: defaultTriggerId ?? null,
      openedWithoutTrigger: defaultTriggerId == null,
      payload: registered?.payload,
    })
  }, [defaultOpen, defaultTriggerId, disabled, handle, isControlled])

  const markPreventUnmount = useCallback(() => {
    setPreventUnmountActive(true)
  }, [])

  const applyOpenChange = useCallback(
    (
      nextOpen: boolean,
      rawDetails?: AdaptiveOverlayChangeEventDetails,
      callerOnOpenChange?: OverlayOpenChangeCallback,
      triggerOverride?: AdaptiveOverlayHandleTriggerMetaSnapshotLike<Payload>,
      nativeTrigger?: HTMLElement | null,
    ): boolean => {
      const pendingClick = pendingTriggerClickRef.current
      pendingTriggerClickRef.current = null
      const latest = latestCallbacksRef.current
      if (latest.disabled && nextOpen) {
        return false
      }

      if (!nextOpen && preventUnmountRequestedRef.current) {
        preventUnmountRequestedRef.current = false
        rawDetails?.preventUnmountOnClose?.()
        markPreventUnmount()
      }

      const details = wrapOverlayChangeEventDetails(
        rawDetails,
        markPreventUnmount,
      )
      callerOnOpenChange?.(nextOpen, details)
      if (!details.isCanceled) {
        latest.onOpenChange?.(nextOpen, details)
      }
      if (details.isCanceled) {
        return false
      }

      const matchedPendingClick =
        nextOpen &&
        triggerOverride === undefined &&
        pendingClick !== null &&
        (details.trigger === undefined ||
          pendingClick.element === null ||
          details.trigger === pendingClick.element)
          ? pendingClick
          : null

      const openTriggerEl = isConnectedOverlayHTMLElement(details.trigger)
        ? details.trigger
        : matchedPendingClick !== null &&
            isConnectedOverlayHTMLElement(matchedPendingClick.element)
          ? matchedPendingClick.element
          : (nativeTrigger ?? null)
      if (nextOpen) {
        if (!effectiveOpenRef.current || details.reason !== "trigger-hover") {
          setHoverOnly(details.reason === "trigger-hover")
        }
        const id =
          matchedPendingClick?.id ??
          latest.handle?.findTriggerIdByElement(openTriggerEl) ??
          null
        const meta = triggerOverride ??
          latest.handle?.getPendingOpenIntent() ?? {
            activeTriggerId: id,
            openedWithoutTrigger: openTriggerEl === null && id === null,
            payload:
              matchedPendingClick?.payload ??
              (id !== null
                ? latest.handle?.getTrigger(id)?.payload
                : undefined),
          }
        if (latest.isControlled) {
          setRequestedTrigger({
            element: openTriggerEl,
            meta,
            wasOpen: effectiveOpenRef.current,
          })
        } else {
          lastOpenTriggerRef.current = openTriggerEl
          latest.activeTriggerId = meta.activeTriggerId
          latest.activePayload = meta.payload
          if (latest.handle) {
            latest.handle.syncState({ open: true, ...meta })
          } else {
            setInlineTriggerState(meta)
            setUncontrolledOpen(true)
          }
        }
      } else if (!latest.isControlled) {
        if (latest.handle) {
          latest.handle.syncState({ open: false })
        } else {
          setUncontrolledOpen(false)
        }
      }

      if (!latest.isControlled) {
        effectiveOpenRef.current = nextOpen
      }

      return true
    },
    [markPreventUnmount],
  )

  useIsomorphicLayoutEffect(() => {
    if (
      effectiveOpen &&
      transferReady &&
      (missingDestination || dismissPreview)
    ) {
      applyOpenChange(
        false,
        createSyntheticDetails(
          missingDestination ? "destination-missing" : "trigger-hover",
          markPreventUnmount,
        ),
      )
    }
  }, [
    applyOpenChange,
    transferReady,
    dismissPreview,
    effectiveOpen,
    markPreventUnmount,
    missingDestination,
  ])

  // Attach root bridge to optional handle so handle.open()/openWithPayload()/close() honor onOpenChange vetoes
  useEffect(() => {
    if (handle === undefined) {
      return
    }
    return handle.attachRoot({
      open(nextTriggerId) {
        const registered =
          nextTriggerId !== null ? handle.getTrigger(nextTriggerId) : undefined
        applyOpenChange(
          true,
          createSyntheticDetails(
            "imperative-action",
            markPreventUnmount,
            registered?.element ?? undefined,
          ),
          undefined,
          {
            activeTriggerId: nextTriggerId,
            openedWithoutTrigger: nextTriggerId === null,
            payload: nextTriggerId !== null ? registered?.payload : undefined,
          },
        )
        return true
      },
      openWithPayload(nextPayload) {
        applyOpenChange(
          true,
          createSyntheticDetails("imperative-action", markPreventUnmount),
          undefined,
          {
            activeTriggerId: null,
            openedWithoutTrigger: true,
            payload: nextPayload,
          },
        )
        return true
      },
      close() {
        applyOpenChange(
          false,
          createSyntheticDetails("imperative-action", markPreventUnmount),
        )
        return true
      },
    })
  }, [applyOpenChange, handle, markPreventUnmount])

  // Stable actionsRef proxy surviving Surface Swaps
  const getPrimitiveActions = useCallback(
    () =>
      internalPrimitiveActionsRef.current ?? boundRoot.current?.actions.current,
    [],
  )
  const stableActions = useMemo<AdaptiveOverlayActions>(
    () => ({
      close() {
        const actions = getPrimitiveActions()
        if (actions) {
          actions.close()
          return
        }
        if (!effectiveOpenRef.current) {
          return
        }
        applyOpenChange(
          false,
          createSyntheticDetails("imperative-action", markPreventUnmount),
        )
      },
      preventUnmountOnClose() {
        preventUnmountRequestedRef.current = true
        markPreventUnmount()
      },
      unmount() {
        preventUnmountRequestedRef.current = false
        setPreventUnmountActive(false)
        getPrimitiveActions()?.unmount()
        if (!effectiveOpenRef.current) finishClose()
      },
    }),
    [applyOpenChange, finishClose, getPrimitiveActions, markPreventUnmount],
  )

  const actionsRef = useRef<AdaptiveOverlayActions>(stableActions)

  useIsomorphicLayoutEffect(() => {
    actionsRef.current = stableActions
    if (callerActionsRef !== undefined) {
      callerActionsRef.current = stableActions
      return () => {
        if (callerActionsRef.current === stableActions) {
          callerActionsRef.current = null
        }
      }
    }
    return undefined
  }, [callerActionsRef, stableActions])

  const setOpen = useCallback(
    (nextOpen: boolean) => {
      if (effectiveOpenRef.current === nextOpen) {
        return
      }
      applyOpenChange(
        nextOpen,
        createSyntheticDetails("imperative-action", markPreventUnmount),
      )
    },
    [applyOpenChange, markPreventUnmount],
  )

  const close = useCallback(() => {
    setOpen(false)
  }, [setOpen])

  const onOutsideDismissOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: AdaptiveOverlayChangeEventDetails) => {
      applyOpenChange(nextOpen, eventDetails)
    },
    [applyOpenChange],
  )

  const defaultModal = defaultModalProp ?? true
  const includeRootModal =
    modalProp !== undefined || defaultModalProp !== undefined
  const resolvedModal = resolveOverlayModalMode(
    modalProp,
    committedSurface,
    defaultModal,
  )

  const completeTransition = useCallback(
    (
      capturedHostGen: number,
      completedOpen: boolean,
      callerOnOpenChangeComplete?: (open: boolean) => void,
    ) => {
      if (capturedHostGen !== activeHostGenRef.current) {
        return
      }
      if (completedOpen !== effectiveOpenRef.current) {
        return
      }
      if (completedTransitionGenRef.current >= transitionGenRef.current) {
        return
      }
      if (!completedOpen) {
        finishClose(callerOnOpenChangeComplete)
        return
      }
      completedTransitionGenRef.current = transitionGenRef.current
      callerOnOpenChangeComplete?.(true)
      latestCallbacksRef.current.onOpenChangeComplete?.(true)
    },
    [finishClose],
  )

  const getRootProps = useCallback(
    <TProps extends AdaptiveOverlayRootPropOverrides = Record<string, never>>(
      overrides?: TProps,
    ) => {
      const callerOnOpenChange = overrides?.onOpenChange
      const callerOnOpenChangeComplete = overrides?.onOpenChangeComplete
      const {
        onOpenChange: _ignoredOpenChange,
        onOpenChangeComplete: _ignoredComplete,
        open: _ignoredOpen,
        modal: _ignoredModal,
        actionsRef: _ignoredActionsRef,
        ...rest
      } = overrides ?? ({} as TProps)

      const capturedHostGen = hostGeneration
      function onOpenChangeComplete(open: boolean) {
        completeTransition(capturedHostGen, open, callerOnOpenChangeComplete)
      }
      onOpenChangeComplete.observeClose = closeObservers.observeClose

      return {
        ...rest,
        open: effectiveOpen,
        ...(includeRootModal ? { modal: resolvedModal } : {}),
        actionsRef: callerOnOpenChangeComplete
          ? closeObservers.bindRoot(callerOnOpenChangeComplete)
          : internalPrimitiveActionsRef,
        onOpenChange(
          nextOpen: boolean,
          eventDetails?: AdaptiveOverlayChangeEventDetails,
        ) {
          applyOpenChange(nextOpen, eventDetails, callerOnOpenChange)
        },
        onOpenChangeComplete,
      }
    },
    [
      applyOpenChange,
      closeObservers,
      completeTransition,
      effectiveOpen,
      hostGeneration,
      includeRootModal,
      resolvedModal,
    ],
  )

  const getNativeRootProps = useCallback(
    (
      slotIdOrOverrides?: string | AdaptiveOverlayNativeRootPropOverrides,
    ): AdaptiveOverlayNativeRootProps => {
      const overrides: AdaptiveOverlayNativeRootPropOverrides =
        typeof slotIdOrOverrides === "string"
          ? { slotId: slotIdOrOverrides }
          : (slotIdOrOverrides ?? {})
      const {
        slotId,
        active: activeOverride,
        onOpenChange: callerOnOpenChange,
        onOpenChangeComplete: callerOnOpenChangeComplete,
        open: _ignoredOpen,
        modal: _ignoredModal,
        actionsRef: _ignoredActionsRef,
        ...rest
      } = overrides as Record<string, unknown> &
        AdaptiveOverlayNativeRootPropOverrides

      const isNativeActive =
        activeOverride ??
        (!disableInternalSurfaceListeners && committedSurface === nativeSurface)
      const isSlotSelected = slotId === undefined || activeTriggerId === slotId
      const nativeOpen = isNativeActive && effectiveOpen && isSlotSelected
      if (isNativeActive && isSlotSelected && callerOnOpenChangeComplete) {
        closeObservers.selectNative(callerOnOpenChangeComplete)
      }
      const capturedHostGen = hostGeneration

      const resolveTriggerEl = (
        eventDetails?: AdaptiveOverlayChangeEventDetails,
      ): HTMLElement | null => {
        if (isConnectedOverlayHTMLElement(eventDetails?.trigger)) {
          return eventDetails.trigger
        }
        if (
          typeof document !== "undefined" &&
          isConnectedOverlayHTMLElement(document.activeElement)
        ) {
          return document.activeElement
        }
        return null
      }

      const makeSlotOverride = () => {
        if (slotId === undefined) {
          return undefined
        }
        const registered = latestCallbacksRef.current.handle?.getTrigger(slotId)
        return {
          activeTriggerId: slotId,
          openedWithoutTrigger: false,
          payload: registered?.payload,
        }
      }

      return {
        ...rest,
        open: nativeOpen,
        ...(includeRootModal ? { modal: resolvedModal === true } : {}),
        ...(nativeOpen ? { actionsRef: internalPrimitiveActionsRef } : {}),
        onOpenChange(
          nextOpen: boolean,
          eventDetails?: AdaptiveOverlayChangeEventDetails,
        ) {
          if (!isNativeActive) {
            if (!nextOpen) {
              return
            }
            const triggerEl = resolveTriggerEl(eventDetails)
            // The departing Menubar may request an opening as Base UI
            // restores focus to the accepted trigger after Drawer dismissal.
            if (
              eventDetails?.reason === "trigger-focus" &&
              !effectiveOpenRef.current &&
              triggerEl !== null &&
              triggerEl === lastOpenTriggerRef.current
            ) {
              eventDetails.cancel()
              return
            }
            const redirectedDetails = createSyntheticDetails(
              eventDetails?.reason ?? "trigger-press",
              markPreventUnmount,
              triggerEl ?? undefined,
            )
            applyOpenChange(
              true,
              redirectedDetails,
              callerOnOpenChange,
              makeSlotOverride(),
            )
            eventDetails?.cancel?.()
            return
          }

          if (nextOpen) {
            applyOpenChange(
              true,
              eventDetails,
              callerOnOpenChange,
              makeSlotOverride(),
              resolveTriggerEl(eventDetails),
            )
            return
          }

          if (slotId !== undefined) {
            if (
              eventDetails?.reason === "sibling-open" ||
              latestCallbacksRef.current.activeTriggerId !== slotId
            ) {
              return
            }
            // The Menubar trigger checks blur after focus can already have
            // moved into a portaled submenu outside its original popup.
            const content = contentRef.current
            if (
              eventDetails?.reason === "trigger-focus" &&
              content?.contains(content.ownerDocument.activeElement)
            ) {
              eventDetails.cancel()
              return
            }
          }
          applyOpenChange(false, eventDetails, callerOnOpenChange)
        },
        onOpenChangeComplete(completedOpen: boolean) {
          if (!isNativeActive) {
            return
          }
          if (
            slotId !== undefined &&
            latestCallbacksRef.current.activeTriggerId !== slotId
          ) {
            return
          }
          completeTransition(
            capturedHostGen,
            completedOpen,
            callerOnOpenChangeComplete,
          )
        },
      } as AdaptiveOverlayNativeRootProps
    },
    [
      activeTriggerId,
      applyOpenChange,
      committedSurface,
      closeObservers,
      completeTransition,
      disableInternalSurfaceListeners,
      effectiveOpen,
      hostGeneration,
      includeRootModal,
      markPreventUnmount,
      nativeSurface,
      resolvedModal,
    ],
  )

  const watchEditableTrigger = useCallback(
    (node: HTMLElement | null) => {
      if (!node || !isEditableTrigger(node)) return
      const stop = watchInput(node, true)
      const rememberFocus = () => {
        lastFocused.current = node
      }
      node.addEventListener("focus", rememberFocus)
      return () => {
        stop()
        node.removeEventListener("focus", rememberFocus)
      }
    },
    [watchInput],
  )

  const attachDefaultTriggerRef = useCallback(
    (node: HTMLElement | null) => {
      triggerRef.current = node
      const stop = watchEditableTrigger(node)
      return () => {
        stop?.()
        if (triggerRef.current === node) {
          triggerRef.current = null
        }
      }
    },
    [watchEditableTrigger],
  )

  const handleDefaultTriggerClick = useCallback(
    (event: MouseEvent<HTMLElement>) => {
      if (event.defaultPrevented || latestCallbacksRef.current.disabled) {
        return
      }
      setHoverOnly(false)
      pendingTriggerClickRef.current = {
        element: event.currentTarget,
        id: undefined,
        payload: undefined,
      }
    },
    [],
  )

  const attachContentRef = useCallback(
    (node: HTMLElement | null) => {
      contentRef.current = node
      const stop = node && watchInput(node)
      const rememberFocus = () => {
        lastFocused.current = node?.ownerDocument.activeElement ?? null
      }
      node?.addEventListener("focusin", rememberFocus)
      if (node && focusSnapshot.current) {
        restoreOverlayFocus(
          node,
          focusSnapshot.current,
          getDismissTriggerElement(),
        )
        focusSnapshot.current = null
      }
      const activate = () => setHoverOnly(false)
      const events = ["pointerdown", "keydown", "input", "click"]
      for (const event of events) node?.addEventListener(event, activate, true)
      return () => {
        stop?.()
        node?.removeEventListener("focusin", rememberFocus)
        for (const event of events)
          node?.removeEventListener(event, activate, true)
        if (contentRef.current === node) {
          contentRef.current = null
        }
      }
    },
    [getDismissTriggerElement, watchInput],
  )

  const resolveFallbackFinalFocusTarget = useCallback(
    (
      userFinalFocus: AdaptiveOverlayFinalFocus,
      interactionType: AdaptiveOverlayFinalFocusInteractionType,
    ) => {
      const latest = latestCallbacksRef.current
      let fallback: HTMLElement | null = null
      if (latest.handle !== undefined && latest.activeTriggerId !== null) {
        const byHandle =
          latest.handle.getTrigger(latest.activeTriggerId)?.element ??
          (typeof document !== "undefined"
            ? document.getElementById(latest.activeTriggerId)
            : null)
        if (canReceiveFocus(byHandle)) {
          fallback = byHandle
        }
      }
      if (fallback === null && canReceiveFocus(lastOpenTriggerRef.current)) {
        fallback = lastOpenTriggerRef.current
      }
      if (fallback === null && canReceiveFocus(triggerRef.current)) {
        fallback = triggerRef.current
      }
      return resolveOverlayFinalFocusTarget(
        userFinalFocus,
        fallback,
        interactionType,
      )
    },
    [],
  )

  const resolveDefaultFinalFocus = useCallback(
    (interactionType: AdaptiveOverlayFinalFocusInteractionType) =>
      resolveFallbackFinalFocusTarget(undefined, interactionType),
    [resolveFallbackFinalFocusTarget],
  )

  const getTriggerProps = useCallback(
    <
      TProps extends AdaptiveOverlayTriggerPropOverrides<Payload> = Record<
        string,
        never
      >,
    >(
      overrides?: TProps,
    ) => {
      const {
        id,
        payload,
        ref: callerRef,
        onClick: callerOnClick,
        ...rest
      } = (overrides ?? {}) as AdaptiveOverlayTriggerPropOverrides<Payload>

      const internalRef = (node: HTMLElement | null) => {
        if (id !== undefined && handle !== undefined) {
          const unregister = handle.registerTrigger(id, {
            element: node,
            payload,
          })
          const stop = watchEditableTrigger(node)
          return () => {
            stop?.()
            unregister()
          }
        }
        return attachDefaultTriggerRef(node)
      }

      const mergedRef = mergeRefs<HTMLElement>(internalRef, callerRef)

      return {
        ...rest,
        ...(id !== undefined ? { id } : {}),
        ref: mergedRef,
        onClick(event: MouseEvent<HTMLElement>) {
          callerOnClick?.(event)
          if (
            event.defaultPrevented ||
            latestCallbacksRef.current.disabled ||
            Boolean((rest as { disabled?: unknown }).disabled)
          ) {
            return
          }
          setHoverOnly(false)
          pendingTriggerClickRef.current = {
            element: event.currentTarget,
            id,
            payload,
          }
        },
      } as Omit<TProps, "ref" | "onClick" | "payload"> &
        AdaptiveOverlayTriggerProps
    },
    [attachDefaultTriggerRef, handle, watchEditableTrigger],
  )

  const [getContentRef] = useState(createContentRefGetter)

  const getContentProps = useCallback(
    <
      TProps extends AdaptiveOverlayContentPropOverrides = Record<
        string,
        never
      >,
    >(
      overrides?: TProps,
    ) => {
      const {
        ref: callerRef,
        finalFocus: userFinalFocus,
        ...rest
      } = (overrides ?? {}) as AdaptiveOverlayContentPropOverrides

      const mergedRef = getContentRef(attachContentRef, callerRef)

      // Phase 1 withdrawal: pass `finalFocus: false` so departing FloatingFocusManager
      // updates `returnFocusRef.current = false` before Phase 2 unmounts it.
      const resolvedFinalFocus: AdaptiveOverlayFinalFocus = needsTwoPhaseSwap
        ? false
        : userFinalFocus === false
          ? false
          : (interactionType) =>
              resolveFallbackFinalFocusTarget(userFinalFocus, interactionType)

      return {
        ...rest,
        ref: mergedRef,
        finalFocus: resolvedFinalFocus,
        ...(deferred ? { "data-adaptive-deferred": deferred } : {}),
        ...(swappedEntry ? { "data-adaptive-swapped": "" as const } : {}),
        ...(resolvedModal !== true ? { "data-non-modal": "" as const } : {}),
      } as Omit<
        TProps,
        "ref" | "finalFocus" | "data-adaptive-swapped" | "data-non-modal"
      > &
        AdaptiveOverlayContentProps
    },
    [
      attachContentRef,
      getContentRef,
      deferred,
      needsTwoPhaseSwap,
      resolveFallbackFinalFocusTarget,
      resolvedModal,
      swappedEntry,
    ],
  )

  const root = getRootProps()
  const trigger = useMemo<AdaptiveOverlayTriggerProps>(
    () => ({
      ref: attachDefaultTriggerRef,
      onClick: handleDefaultTriggerClick,
    }),
    [attachDefaultTriggerRef, handleDefaultTriggerClick],
  )
  const content = useMemo<AdaptiveOverlayContentProps>(
    () => ({
      ref: attachContentRef,
      finalFocus: needsTwoPhaseSwap ? false : resolveDefaultFinalFocus,
      ...(deferred ? { "data-adaptive-deferred": deferred } : {}),
      ...(swappedEntry ? { "data-adaptive-swapped": "" as const } : {}),
      ...(resolvedModal !== true ? { "data-non-modal": "" as const } : {}),
    }),
    [
      attachContentRef,
      deferred,
      needsTwoPhaseSwap,
      resolveDefaultFinalFocus,
      resolvedModal,
      swappedEntry,
    ],
  )
  const hoverCardContent = useMemo<AdaptiveOverlayHoverCardContentProps>(
    () => ({
      ref: attachContentRef,
      ...(deferred ? { "data-adaptive-deferred": deferred } : {}),
      ...(swappedEntry ? { "data-adaptive-swapped": "" as const } : {}),
    }),
    [attachContentRef, deferred, swappedEntry],
  )

  return {
    isHoverPreview: hoverOnly,
    confirmIntent,
    commitMode,
    resolved: committedResolved,
    surface: committedSurface,
    edge: committedEdge,
    drawerSwipeDirection: edgeToDrawerSwipeDirection(committedEdge),
    open: effectiveOpen,
    modal: resolvedModal,
    payload: activePayload,
    activeTriggerId,
    hostGeneration,
    transitionGeneration,
    swapPhase,
    isSwapActive,
    isSwappedEntry: swappedEntry,
    hasVerticalDrawer,
    renderBranch(tier, branches) {
      return renderOverlayBranch({
        tier,
        branches,
        hostGeneration,
        active: isSwapActive,
        withdrawing: needsTwoPhaseSwap,
        register: registerBranchDriver,
        requestSwap: requestBranchSwap,
      })
    },
    actionsRef,
    triggerRef,
    contentRef,
    setOpen,
    close,
    getDismissTriggerElement,
    onOutsideDismissOpenChange,
    root,
    trigger,
    content,
    hoverCardContent,
    getRootProps,
    getNativeRootProps: getNativeRootProps as UseAdaptiveOverlayResult<
      TNative,
      Payload
    >["getNativeRootProps"],
    getTriggerProps,
    getContentProps,
  }
}
