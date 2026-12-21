"use client"

import {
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

import {
  ResponsiveDefaultResponsiveContext,
  useCompiledBreakpointValue,
  useResponsiveBreakpointConfig,
  useResponsiveDefaultEdge,
} from "@/hooks/use-responsive-surface"
import { useOverlayBranchHost } from "@/lib/overlay-branch"
import {
  createOverlayRenderPlan,
  createOverlaySessionCoordinator,
  getIdleHandleStateSnapshot,
  type AdaptiveOverlayActions,
  type AdaptiveOverlayChangeEventDetails,
  type AdaptiveOverlayHandleLike,
  type AdaptiveOverlayHandleRootBridgeLike,
  type AdaptiveOverlayHandleStateSnapshotLike,
  type AdaptiveOverlayHandleTriggerMetaSnapshotLike,
  type AdaptiveOverlayNativeRootPropOverrides,
  type AdaptiveOverlayNativeRootProps,
  type AdaptiveOverlayPrimitiveActions,
  type AdaptiveOverlayRootPropOverrides,
  type AdaptiveOverlayRootProps,
  type AdaptiveOverlaySession,
  type AdaptiveOverlaySessionPhase,
  type OverlayOpenChangeCallback,
  type OverlayRequestedTrigger,
} from "@/lib/overlay-session"
import {
  useOverlayTransfer,
  type OverlaySurfaceFinalFocus as AdaptiveOverlayFinalFocus,
  type OverlaySurfaceFinalFocusInteractionType as AdaptiveOverlayFinalFocusInteractionType,
} from "@/lib/overlay-transfer"
import {
  mergeRefs,
  useIsomorphicLayoutEffect,
  useValueWhileOpen,
} from "@/lib/react-utils"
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
import {
  edgeToDrawerSwipeDirection,
  subscribeNoop,
  warnDevOnce,
  type DrawerSwipeDirection as AdaptiveOverlayDrawerSwipeDirection,
} from "@/lib/runtime-primitives"

export { edgeToDrawerSwipeDirection }
export type {
  AdaptiveOverlayActions,
  AdaptiveOverlayChangeEventDetails,
  AdaptiveOverlayDrawerSwipeDirection,
  AdaptiveOverlayFinalFocus,
  AdaptiveOverlayFinalFocusInteractionType,
  AdaptiveOverlayHandleLike,
  AdaptiveOverlayHandleRootBridgeLike,
  AdaptiveOverlayHandleStateSnapshotLike,
  AdaptiveOverlayHandleTriggerMetaSnapshotLike,
  AdaptiveOverlayNativeRootPropOverrides,
  AdaptiveOverlayNativeRootProps,
  AdaptiveOverlayPrimitiveActions,
  AdaptiveOverlayRootPropOverrides,
  AdaptiveOverlayRootProps,
  AdaptiveOverlaySession,
  AdaptiveOverlaySessionPhase,
}

const branchWarnings = /*#__PURE__*/ new Set<string>()

function isOverlayModalMode(value: unknown): value is OverlayModalMode {
  return typeof value === "boolean" || value === "trap-focus"
}

function resolveOverlayModalMode(
  modal: ResponsiveModalProp<string> | undefined,
  surface: string,
): OverlayModalMode {
  if (modal === undefined) {
    return true
  }
  if (isOverlayModalMode(modal)) {
    return modal
  }
  return modal[surface] ?? true
}

// Multiple getters can share one controller. Cache merged refs by caller
// without keeping discarded inline refs alive.
function createMergedRefCache() {
  type Binding = AdaptiveOverlayContentProps["ref"]
  const bindings = new WeakMap<
    NonNullable<Ref<HTMLElement>>,
    { attach: Binding; merged: Binding }
  >()
  return (attach: Binding, ref?: Ref<HTMLElement>): Binding => {
    if (!ref) return attach
    const cached = bindings.get(ref)
    if (cached?.attach === attach) return cached.merged
    const merged = mergeRefs<HTMLElement>(attach, ref)
    bindings.set(ref, { attach, merged })
    return merged
  }
}

interface TriggerRefRecord<Payload> {
  readonly id: string
  readonly handle: AdaptiveOverlayHandleLike<Payload>
  readonly watch: (node: HTMLElement | null) => (() => void) | undefined
  readonly ref: AdaptiveOverlayTriggerProps["ref"]
  readonly mergedByCallerRef: WeakMap<
    NonNullable<Ref<HTMLElement>>,
    AdaptiveOverlayTriggerProps["ref"]
  >
  node: HTMLElement | null
  payload: Payload | undefined
  syncedPayload: Payload | undefined
  unregister: (() => void) | null
}

// Keep getTriggerProps callback refs referentially stable per (handle, id) and
// callerRef so React does not detach/re-register triggers on every parent render.
function createTriggerRefGetter<Payload>() {
  type Binding = AdaptiveOverlayTriggerProps["ref"]
  const mergeDefaultRef = createMergedRefCache()
  const handleEntries = new WeakMap<
    AdaptiveOverlayHandleLike<Payload>,
    Map<string, TriggerRefRecord<Payload>>
  >()
  const dirtyEntries = new Set<TriggerRefRecord<Payload>>()
  let flushScheduled = false

  function flushPayloads(): void {
    flushScheduled = false
    if (dirtyEntries.size === 0) return
    const batch = Array.from(dirtyEntries)
    dirtyEntries.clear()
    for (const entry of batch) {
      if (
        entry.node === null ||
        Object.is(entry.syncedPayload, entry.payload)
      ) {
        continue
      }
      entry.syncedPayload = entry.payload
      entry.unregister = entry.handle.registerTrigger(entry.id, {
        element: entry.node,
        payload: entry.payload,
      })
    }
  }

  function getRef(
    handle: AdaptiveOverlayHandleLike<Payload> | undefined,
    id: string | undefined,
    payload: Payload | undefined,
    attachDefault: Binding,
    watch: (node: HTMLElement | null) => (() => void) | undefined,
    callerRef?: Ref<HTMLElement>,
  ): Binding {
    if (id === undefined || handle === undefined) {
      return mergeDefaultRef(attachDefault, callerRef)
    }

    let byId = handleEntries.get(handle)
    if (!byId) {
      byId = new Map()
      handleEntries.set(handle, byId)
    }

    let entry = byId.get(id)
    if (!entry || entry.watch !== watch) {
      const mergedByCallerRef = new WeakMap<
        NonNullable<Ref<HTMLElement>>,
        Binding
      >()
      const created: TriggerRefRecord<Payload> = {
        id,
        handle,
        watch,
        mergedByCallerRef,
        node: null,
        payload,
        syncedPayload: payload,
        unregister: null,
        ref(node) {
          byId.set(id, created)
          created.node = node
          created.syncedPayload = created.payload
          dirtyEntries.delete(created)
          const initialUnregister = handle.registerTrigger(id, {
            element: node,
            payload: created.payload,
          })
          created.unregister = initialUnregister
          const stop = watch(node)
          return () => {
            stop?.()
            if (created.node === node) {
              const currentUnregister = created.unregister
              created.unregister = null
              created.node = null
              dirtyEntries.delete(created)
              currentUnregister?.()
              if (byId.get(id) === created) {
                byId.delete(id)
              }
            } else {
              initialUnregister()
            }
          }
        },
      }
      byId.set(id, created)
      entry = created
    } else {
      entry.payload = payload
      if (entry.node !== null && !Object.is(entry.syncedPayload, payload)) {
        dirtyEntries.add(entry)
        if (!flushScheduled) {
          flushScheduled = true
          queueMicrotask(flushPayloads)
        }
      }
    }

    if (!callerRef) return entry.ref
    const cachedMerged = entry.mergedByCallerRef.get(callerRef)
    if (cachedMerged) return cachedMerged
    const merged = mergeRefs<HTMLElement>(entry.ref, callerRef)
    entry.mergedByCallerRef.set(callerRef, merged)
    return merged
  }

  return { getRef, flushPayloads }
}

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
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?: OverlayOpenChangeCallback | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly disabled?: boolean | undefined
  readonly modal?: ResponsiveModalProp<TNative | "drawer" | "sheet"> | undefined
  readonly handle?: AdaptiveOverlayHandleLike<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly actionsRef?:
    | RefObject<AdaptiveOverlayActions | null>
    | RefObject<AdaptiveOverlayPrimitiveActions | null>
    | undefined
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
  readonly surface: TNative | "drawer" | "sheet"
  readonly edge: EdgeDirection | undefined
  readonly drawerSwipeDirection: AdaptiveOverlayDrawerSwipeDirection
  readonly open: boolean
  readonly modal: OverlayModalMode
  readonly payload: Payload | undefined
  readonly activeTriggerId: string | null
  /** Explicit Overlay Session descriptor (`id` advances only on accepted openings; `phase` tracks `"ended" | "live" | "withdrawing"`). */
  readonly session: AdaptiveOverlaySession
  readonly transitionGeneration: number
  readonly swapPhase: "idle" | "withdrawing"
  readonly isSwapActive: boolean
  readonly renderBranch: (
    tier: string | null,
    branches: Readonly<Record<string, ReactNode>>,
  ) => ReactNode
  readonly actionsRef: RefObject<AdaptiveOverlayActions>
  readonly triggerRef: RefObject<HTMLElement | null>
  readonly contentRef: RefObject<HTMLElement | null>
  readonly setOpen: (open: boolean) => void
  readonly close: () => void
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
    | "ref"
    | "finalFocus"
    | "data-adaptive-deferred"
    | "data-adaptive-swapped"
    | "data-non-modal"
  > &
    AdaptiveOverlayContentProps
}

/**
 * Hardened two-phase `S1` Surface Swap controller hook for composing unmodified
 * stock `Dialog`, `Drawer`, `Sheet`, `Popover`, and `AlertDialog` primitives.
 *
 * - Suppresses departing `FloatingFocusManager` microtask `returnFocus` via a
 *   synchronous pre-paint withdrawal commit (`finalFocus: false`).
 * - Publishes a memoized `session` descriptor (`{ id, phase }`) alongside
 *   `{ hostGeneration, transitionGeneration }` completion deduplication and
 *   exact-once close synthesis across mid-exit swaps without wedging reopens.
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
    open: openProp,
    defaultOpen = false,
    onOpenChange: onOpenChangeProp,
    onOpenChangeComplete: onOpenChangeCompleteProp,
    disabled = false,
    modal: modalProp,
    handle,
    triggerId: triggerIdProp,
    defaultTriggerId,
    actionsRef: callerActionsRef,
  } = options

  const breakpointConfig = useResponsiveBreakpointConfig()
  const contextDefaultEdge = useResponsiveDefaultEdge()
  const defaultResponsive =
    responsive === undefined
      ? use(ResponsiveDefaultResponsiveContext)
      : undefined

  const needsSurfaceIdentity =
    handle !== undefined ||
    typeof commitModeProp === "object" ||
    typeof modalProp === "object"
  const trackImplicit = responsive === undefined && !needsSurfaceIdentity
  const compiled = compileResponsiveTable<
    TNative | "drawer" | "sheet",
    Readonly<Record<string, string>>
  >(responsive, nativeSurface, {
    breakpoints: breakpointConfig.breakpoints,
    defaultEdge: contextDefaultEdge,
    defaultResponsive,
    ssrBreakpoint: breakpointConfig.ssrBreakpoint,
  })
  const {
    renderBranch: renderHostedBranch,
    surfaceGate,
    missingDestination,
    hasPendingSwap: pendingBranchSwap,
    hasExternalBranches,
    canCommitSwap,
  } = useOverlayBranchHost(trackImplicit)
  const targetResolved = useCompiledBreakpointValue(compiled, {
    breakpointConfig,
    gate: surfaceGate,
  })
  const implicitSuspended = trackImplicit && hasExternalBranches()

  const isControlled = openProp !== undefined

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
      : getIdleHandleStateSnapshot<Payload>,
    isControlled && handle !== undefined
      ? handle.getServerTriggerMetaSnapshot
      : getIdleHandleStateSnapshot<Payload>,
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

  const [requestedTrigger, setRequestedTrigger] =
    useState<OverlayRequestedTrigger<Payload> | null>(null)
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

  const [openTracking, setOpenTracking] = useState<{
    readonly prevOpen: boolean
    readonly sessionId: number
    readonly transitionGeneration: number
    readonly isExiting: boolean
    readonly swappedEntry: boolean
  }>(() => ({
    prevOpen: effectiveOpen,
    sessionId: effectiveOpen ? 1 : 0,
    transitionGeneration: effectiveOpen ? 1 : 0,
    isExiting: false,
    swappedEntry: false,
  }))

  let sessionId = openTracking.sessionId
  let transitionGeneration = openTracking.transitionGeneration
  let isExiting = openTracking.isExiting
  let swappedEntry = openTracking.swappedEntry

  if (openTracking.prevOpen !== effectiveOpen) {
    sessionId = effectiveOpen
      ? openTracking.sessionId + 1
      : openTracking.sessionId
    transitionGeneration = openTracking.transitionGeneration + 1
    isExiting = !effectiveOpen
    swappedEntry = false
    setOpenTracking({
      prevOpen: effectiveOpen,
      sessionId,
      transitionGeneration,
      isExiting,
      swappedEntry,
    })
  }

  const [preventUnmountActive, setPreventUnmountActive] = useState(false)
  if (preventUnmountActive && effectiveOpen) {
    setPreventUnmountActive(false)
  }
  const isPreventUnmountActive = !effectiveOpen && preventUnmountActive
  const [committedResolved, setCommittedResolved] =
    useState<ResolvedSurfaceVariant<TNative | "drawer" | "sheet">>(
      targetResolved,
    )
  const [hostGeneration, setHostGeneration] = useState(0)

  const surfaceDiffers =
    !implicitSuspended && targetResolved.surface !== committedResolved.surface
  const edgeDiffers =
    !implicitSuspended &&
    !surfaceDiffers &&
    getResolvedSurfaceEdge(targetResolved) !==
      getResolvedSurfaceEdge(committedResolved)
  const isSwapActive = effectiveOpen || isExiting || isPreventUnmountActive
  const commitMode = useValueWhileOpen(
    effectiveOpen,
    (typeof commitModeProp === "object"
      ? commitModeProp[targetResolved.surface as TNative | "drawer" | "sheet"]
      : commitModeProp) ?? "immediate",
    isExiting || isPreventUnmountActive,
  )

  const [hoverOnly, setHoverOnly] = useState(false)
  if (hoverOnly && !effectiveOpen) setHoverOnly(false)
  const changing = surfaceDiffers || pendingBranchSwap
  const confirmIntent = useCallback(() => setHoverOnly(false), [])

  const [coordinator] = useState(() =>
    createOverlaySessionCoordinator<Payload>(
      {
        setHoverOnly,
        setPreventUnmountActive,
        clearExiting: () =>
          setOpenTracking((prev) =>
            prev.isExiting ? { ...prev, isExiting: false } : prev,
          ),
        setRequestedTrigger,
        setInlineTriggerState,
        setUncontrolledOpen,
      },
      effectiveOpen,
      transitionGeneration,
    ),
  )
  const renderPlan = createOverlayRenderPlan()

  const dismissPreview = effectiveOpen && hoverOnly && changing
  const transferPending = !effectiveOpen
    ? null
    : missingDestination
      ? "close-missing"
      : dismissPreview
        ? "close-preview"
        : changing
          ? "swap"
          : null

  const {
    contentRef,
    ready: transferReady,
    deferred,
    captureFocus,
    watchEditableTrigger,
    attachContentRef,
    resolveFinalFocus: resolveFallbackFinalFocusTarget,
    resolveDefaultFinalFocus,
  } = useOverlayTransfer({
    open: effectiveOpen,
    pending: transferPending,
    getActiveTrigger: coordinator.getActiveTriggerElement,
    getFinalFocusCandidates: coordinator.getFinalFocusCandidates,
    onContentInteraction: confirmIntent,
  })

  const needsTwoPhaseSwap =
    changing &&
    transferReady &&
    isSwapActive &&
    !dismissPreview &&
    !(effectiveOpen && missingDestination)

  if ((surfaceDiffers && !isSwapActive) || edgeDiffers) {
    setCommittedResolved(targetResolved)
  }
  const swapPhase: "idle" | "withdrawing" = needsTwoPhaseSwap
    ? "withdrawing"
    : "idle"
  const sessionPhase: AdaptiveOverlaySessionPhase = !isSwapActive
    ? "ended"
    : needsTwoPhaseSwap
      ? "withdrawing"
      : "live"
  const session = useMemo<AdaptiveOverlaySession>(
    () => ({ id: sessionId, phase: sessionPhase }),
    [sessionId, sessionPhase],
  )

  useIsomorphicLayoutEffect(() => {
    coordinator.commitRender(renderPlan, {
      hostGeneration,
      transitionGeneration,
      effectiveOpen,
      onOpenChange: onOpenChangeProp,
      onOpenChangeComplete: onOpenChangeCompleteProp,
      isControlled,
      disabled,
      handle,
      activeTriggerId,
    })
    if (
      responsive === undefined &&
      needsSurfaceIdentity &&
      hasExternalBranches()
    ) {
      warnDevOnce(
        branchWarnings,
        nativeSurface,
        "[shadcn-extended] Pass responsive to useAdaptiveOverlay when a handle, commit mode or modal policy depends on the active Surface. Using the configured default because Adaptive branches cannot identify arbitrary JSX.",
      )
    }
  })

  // Phase 2 of hardened S1 Surface Swap: runs synchronously after departing child
  // FloatingFocusManager updated `returnFocusRef.current = false`, before paint.
  useIsomorphicLayoutEffect(() => {
    // Child layout effects have registered the incoming destinations, even
    // when an explicit responsive map changed in this same commit.
    if (!needsTwoPhaseSwap || !canCommitSwap(surfaceDiffers, effectiveOpen)) {
      return
    }
    if (
      !effectiveOpen &&
      !isPreventUnmountActive &&
      !coordinator.hasPreventUnmount()
    ) {
      coordinator.finishClose()
    }
    if (effectiveOpen) captureFocus()
    const nextHostGen = hostGeneration + 1
    coordinator.commitHostGeneration(nextHostGen)
    setHostGeneration(nextHostGen)
    if (!(trackImplicit && hasExternalBranches())) {
      setCommittedResolved(targetResolved)
    }
    setOpenTracking((prev) => ({
      ...prev,
      isExiting: false,
      swappedEntry: effectiveOpen,
    }))
  }, [
    canCommitSwap,
    captureFocus,
    coordinator,
    surfaceDiffers,
    effectiveOpen,
    hostGeneration,
    hasExternalBranches,
    needsTwoPhaseSwap,
    isPreventUnmountActive,
    targetResolved,
    trackImplicit,
  ])

  const committedSurface = committedResolved.surface as
    TNative | "drawer" | "sheet"
  const committedEdge = getResolvedSurfaceEdge(committedResolved)

  useEffect(() => {
    if (handle === undefined) {
      return
    }
    handle.setActiveSurface(committedSurface, committedEdge ?? null)
  }, [committedEdge, committedSurface, handle])

  const handleStateOpen = handleStateSnapshot.open
  useIsomorphicLayoutEffect(() => {
    if (requestedTrigger) {
      setRequestedTrigger(null)
    }
    if (acceptedTrigger) {
      coordinator.setLastOpenTrigger(acceptedTrigger.element)
      if (!handle) {
        setInlineTriggerState(acceptedTrigger.meta)
      }
    }
    if (isControlled) {
      handle?.syncState({ open: effectiveOpen, ...acceptedTrigger?.meta })
    } else if (disabled && handleStateOpen) {
      handle?.syncState({ open: false })
    }
  }, [
    acceptedTrigger,
    coordinator,
    disabled,
    effectiveOpen,
    handle,
    handleStateOpen,
    isControlled,
    requestedTrigger,
  ])

  const defaultOpenSeededRef = useRef(false)
  useEffect(() => {
    if (defaultOpenSeededRef.current) {
      return
    }
    defaultOpenSeededRef.current = true
    if (
      handle === undefined ||
      isControlled ||
      disabled ||
      !defaultOpen ||
      handle.getStateSnapshot().open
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

  useIsomorphicLayoutEffect(() => {
    if (
      effectiveOpen &&
      transferReady &&
      (missingDestination || dismissPreview)
    ) {
      coordinator.requestSyntheticClose(
        missingDestination ? "destination-missing" : "trigger-hover",
      )
    }
  }, [
    coordinator,
    transferReady,
    dismissPreview,
    effectiveOpen,
    missingDestination,
  ])

  useEffect(() => {
    if (handle === undefined) {
      return
    }
    return handle.attachRoot(coordinator.createHandleBridge(handle))
  }, [coordinator, handle])

  const actionsRef = useRef<AdaptiveOverlayActions>(coordinator.actions)

  useIsomorphicLayoutEffect(() => {
    if (callerActionsRef !== undefined) {
      callerActionsRef.current = coordinator.actions
      return () => {
        if (callerActionsRef.current === coordinator.actions) {
          callerActionsRef.current = null
        }
      }
    }
    return undefined
  }, [callerActionsRef, coordinator])

  const includeRootModal = modalProp !== undefined
  const resolvedModal = resolveOverlayModalMode(modalProp, committedSurface)

  const attachDefaultTriggerRef = useCallback(
    (node: HTMLElement | null) => {
      const detachTrigger = coordinator.attachTriggerElement(node)
      const stop = watchEditableTrigger(node)
      return () => {
        stop?.()
        detachTrigger()
      }
    },
    [coordinator, watchEditableTrigger],
  )

  const trigger = useMemo<AdaptiveOverlayTriggerProps>(
    () => ({
      ref: attachDefaultTriggerRef,
      onClick: coordinator.handleDefaultTriggerClick,
    }),
    [attachDefaultTriggerRef, coordinator],
  )

  const [triggerRefStore] = useState(createTriggerRefGetter<Payload>)

  useIsomorphicLayoutEffect(() => {
    triggerRefStore.flushPayloads()
  })

  const getTriggerProps = useCallback(
    <
      TProps extends AdaptiveOverlayTriggerPropOverrides<Payload> = Record<
        string,
        never
      >,
    >(
      overrides?: TProps,
    ) => {
      if (overrides === undefined) {
        return trigger as Omit<TProps, "ref" | "onClick" | "payload"> &
          AdaptiveOverlayTriggerProps
      }
      const {
        id,
        payload,
        ref: callerRef,
        onClick: callerOnClick,
        ...rest
      } = overrides as AdaptiveOverlayTriggerPropOverrides<Payload>

      if (
        id === undefined &&
        payload === undefined &&
        callerRef === undefined &&
        callerOnClick === undefined &&
        Object.keys(rest).length === 0
      ) {
        return trigger as Omit<TProps, "ref" | "onClick" | "payload"> &
          AdaptiveOverlayTriggerProps
      }

      const mergedRef = triggerRefStore.getRef(
        handle,
        id,
        payload,
        attachDefaultTriggerRef,
        watchEditableTrigger,
        callerRef,
      )
      const isTriggerDisabled = Boolean(
        (rest as { disabled?: unknown }).disabled,
      )

      return {
        ...rest,
        ...(id !== undefined ? { id } : {}),
        ref: mergedRef,
        onClick:
          callerOnClick === undefined &&
          id === undefined &&
          payload === undefined &&
          !isTriggerDisabled
            ? coordinator.handleDefaultTriggerClick
            : (event: MouseEvent<HTMLElement>) => {
                callerOnClick?.(event)
                coordinator.recordTriggerClick(
                  event,
                  id,
                  payload,
                  isTriggerDisabled,
                )
              },
      } as Omit<TProps, "ref" | "onClick" | "payload"> &
        AdaptiveOverlayTriggerProps
    },
    [
      attachDefaultTriggerRef,
      coordinator,
      handle,
      trigger,
      triggerRefStore,
      watchEditableTrigger,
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

  const content = useMemo<AdaptiveOverlayContentProps>(
    () => ({
      ...hoverCardContent,
      finalFocus: needsTwoPhaseSwap ? false : resolveDefaultFinalFocus,
      ...(resolvedModal !== true ? { "data-non-modal": "" as const } : {}),
    }),
    [
      hoverCardContent,
      needsTwoPhaseSwap,
      resolveDefaultFinalFocus,
      resolvedModal,
    ],
  )
  const [getContentRef] = useState(createMergedRefCache)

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

      // During withdrawal the departing FloatingFocusManager needs finalFocus=false
      // before it unmounts, even when the caller supplied a destination.
      const finalFocus: AdaptiveOverlayFinalFocus =
        content.finalFocus === false || userFinalFocus === false
          ? false
          : userFinalFocus === undefined
            ? content.finalFocus
            : (interactionType) =>
                resolveFallbackFinalFocusTarget(userFinalFocus, interactionType)

      return {
        ...rest,
        ...content,
        ref: getContentRef(content.ref, callerRef),
        finalFocus,
      } as Omit<
        TProps,
        | "ref"
        | "finalFocus"
        | "data-adaptive-deferred"
        | "data-adaptive-swapped"
        | "data-non-modal"
      > &
        AdaptiveOverlayContentProps
    },
    [content, getContentRef, resolveFallbackFinalFocusTarget],
  )

  const defaultRootComplete = useMemo(
    () => coordinator.createCompleteHandler(hostGeneration),
    [coordinator, hostGeneration],
  )

  const root = useMemo<AdaptiveOverlayRootProps>(
    () => ({
      open: effectiveOpen,
      ...(includeRootModal ? { modal: resolvedModal } : {}),
      actionsRef: coordinator.defaultActionsRef,
      onOpenChange: coordinator.handleDefaultRootOpenChange,
      onOpenChangeComplete: defaultRootComplete,
    }),
    [
      coordinator,
      defaultRootComplete,
      effectiveOpen,
      includeRootModal,
      resolvedModal,
    ],
  )

  function getRootProps<
    TProps extends AdaptiveOverlayRootPropOverrides = Record<string, never>,
  >(
    overrides?: TProps,
  ): Omit<
    TProps,
    "open" | "modal" | "actionsRef" | "onOpenChange" | "onOpenChangeComplete"
  > &
    AdaptiveOverlayRootProps {
    if (overrides === undefined) {
      return root as Omit<
        TProps,
        | "open"
        | "modal"
        | "actionsRef"
        | "onOpenChange"
        | "onOpenChangeComplete"
      > &
        AdaptiveOverlayRootProps
    }
    const {
      onOpenChange: callerOnOpenChange,
      onOpenChangeComplete: callerOnOpenChangeComplete,
      open: _ignoredOpen,
      modal: _ignoredModal,
      actionsRef: _ignoredActionsRef,
      ...rest
    } = overrides

    if (
      callerOnOpenChange === undefined &&
      callerOnOpenChangeComplete === undefined &&
      Object.keys(rest).length === 0
    ) {
      return root as Omit<
        TProps,
        | "open"
        | "modal"
        | "actionsRef"
        | "onOpenChange"
        | "onOpenChangeComplete"
      > &
        AdaptiveOverlayRootProps
    }

    return {
      ...rest,
      open: effectiveOpen,
      ...(includeRootModal ? { modal: resolvedModal } : {}),
      actionsRef: callerOnOpenChangeComplete
        ? coordinator.bindRoot(renderPlan, callerOnOpenChangeComplete)
        : coordinator.defaultActionsRef,
      onOpenChange: callerOnOpenChange
        ? (
            nextOpen: boolean,
            eventDetails?: AdaptiveOverlayChangeEventDetails,
          ) => {
            coordinator.applyOpenChange(
              nextOpen,
              eventDetails,
              callerOnOpenChange,
            )
          }
        : coordinator.handleDefaultRootOpenChange,
      onOpenChangeComplete: callerOnOpenChangeComplete
        ? coordinator.createCompleteHandler(
            hostGeneration,
            callerOnOpenChangeComplete,
          )
        : defaultRootComplete,
    } as Omit<
      TProps,
      "open" | "modal" | "actionsRef" | "onOpenChange" | "onOpenChangeComplete"
    > &
      AdaptiveOverlayRootProps
  }

  function getNativeRootProps(slotId?: string): AdaptiveOverlayNativeRootProps
  function getNativeRootProps<
    TProps extends AdaptiveOverlayNativeRootPropOverrides,
  >(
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
  function getNativeRootProps(
    slotIdOrOverrides?: string | AdaptiveOverlayNativeRootPropOverrides,
  ): AdaptiveOverlayNativeRootProps {
    return coordinator.buildNativeRootProps(renderPlan, slotIdOrOverrides, {
      isDefaultNativeActive:
        !implicitSuspended && committedSurface === nativeSurface,
      effectiveOpen,
      activeTriggerId,
      hostGeneration,
      includeRootModal,
      resolvedModal,
      contentRef,
    })
  }

  return {
    isHoverPreview: hoverOnly,
    confirmIntent,
    commitMode,
    surface: committedSurface,
    edge: committedEdge,
    drawerSwipeDirection: edgeToDrawerSwipeDirection(committedEdge),
    open: effectiveOpen,
    modal: resolvedModal,
    payload: activePayload,
    activeTriggerId,
    session,
    transitionGeneration,
    swapPhase,
    isSwapActive,
    renderBranch(tier, branches) {
      return renderHostedBranch({
        tier,
        branches,
        hostGeneration,
        active: isSwapActive,
        withdrawing: needsTwoPhaseSwap,
      })
    },
    actionsRef,
    triggerRef: coordinator.triggerRef,
    contentRef,
    setOpen: coordinator.setOpen,
    close: coordinator.close,
    root,
    trigger,
    content,
    hoverCardContent,
    getRootProps,
    getNativeRootProps,
    getTriggerProps,
    getContentProps,
  }
}
