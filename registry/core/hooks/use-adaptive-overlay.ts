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
  type Ref,
  type RefObject,
} from "react"

import { useCompiledResponsiveSurface } from "@/hooks/use-responsive-surface"
import {
  edgeToDrawerSwipeDirection,
  isConnectedOverlayHTMLElement,
  resolveOverlayFinalFocusTarget,
  resolveSheetSurfaceFallback,
  warnSheetSurfaceFallbackOnce,
  type OverlaySheetSurfaceAdapter,
} from "@/lib/overlay-surface-contract"
import { mergeRefs, useIsomorphicLayoutEffect } from "@/lib/react-utils"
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
import { subscribeNoop } from "@/lib/runtime-primitives"

export { edgeToDrawerSwipeDirection }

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

/**
 * Structural handle interface declared inline inside `use-adaptive-overlay.ts`
 * (zero `import` or `import type` from `@/lib/adaptive-handle`) so consumers
 * that omit `createAdaptiveOverlayHandle` bundle literal `0 B` and write `0`
 * unused handle files to disk.
 */
export interface AdaptiveOverlayHandleStateSnapshotLike<Payload = unknown> {
  readonly open: boolean
  readonly payload: Payload | undefined
  readonly activeTriggerId: string | null
  readonly openedWithoutTrigger: boolean
}

export interface AdaptiveOverlayHandleTriggerMetaSnapshotLike<
  Payload = unknown,
> {
  readonly payload: Payload | undefined
  readonly activeTriggerId: string | null
  readonly openedWithoutTrigger: boolean
}

export interface AdaptiveOverlayHandleRootBridgeLike<Payload = unknown> {
  readonly open: (triggerId: string | null) => boolean
  readonly openWithPayload: (payload: Payload) => boolean
  readonly close: () => boolean
}

export interface AdaptiveOverlayHandleLike<Payload = unknown> {
  open(triggerId: string | null): void
  openWithPayload(payload: Payload): void
  close(): void
  readonly isOpen: boolean
  subscribeState(listener: () => void): () => void
  getStateSnapshot(): AdaptiveOverlayHandleStateSnapshotLike<Payload>
  getServerStateSnapshot(): AdaptiveOverlayHandleStateSnapshotLike<Payload>
  subscribeTriggerMeta(listener: () => void): () => void
  getTriggerMetaSnapshot(): AdaptiveOverlayHandleTriggerMetaSnapshotLike<Payload>
  getServerTriggerMetaSnapshot(): AdaptiveOverlayHandleTriggerMetaSnapshotLike<Payload>
  setActiveSurface(surface: string | null, edge?: EdgeDirection | null): void
  syncState(
    next: Partial<AdaptiveOverlayHandleStateSnapshotLike<Payload>>,
  ): void
  registerTrigger(
    triggerId: string,
    entry: Partial<{
      readonly payload: Payload | undefined
      readonly element: HTMLElement | null
    }>,
  ): () => void
  getTrigger(triggerId: string):
    | {
        readonly payload: Payload | undefined
        readonly element: HTMLElement | null
      }
    | undefined
  getTriggerIds(): readonly string[]
  findTriggerIdByElement(element: Element | null | undefined): string | null
  attachRoot(bridge: AdaptiveOverlayHandleRootBridgeLike<Payload>): () => void
  getPendingOpenIntent():
    | {
        readonly activeTriggerId: string | null
        readonly openedWithoutTrigger: boolean
        readonly payload: Payload | undefined
      }
    | undefined
}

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

function isOverlayModalMode(value: unknown): value is OverlayModalMode {
  return typeof value === "boolean" || value === "trap-focus"
}

function resolveSurfaceModalMode(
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

function createSyntheticDetails(
  reason: string,
  onPreventUnmount: () => void,
  trigger?: Element,
): AdaptiveOverlayChangeEventDetails {
  let canceled = false
  let propagationAllowed = false
  return {
    reason,
    event: new Event("change"),
    trigger,
    cancel() {
      canceled = true
    },
    allowPropagation() {
      propagationAllowed = true
    },
    preventUnmountOnClose() {
      onPreventUnmount()
    },
    get isCanceled() {
      return canceled
    },
    get isPropagationAllowed() {
      return propagationAllowed
    },
  }
}

function wrapChangeEventDetails(
  rawDetails: AdaptiveOverlayChangeEventDetails | undefined,
  onPreventUnmount: () => void,
): AdaptiveOverlayChangeEventDetails {
  if (rawDetails === undefined) {
    return createSyntheticDetails("none", onPreventUnmount)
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
      onPreventUnmount()
      rawDetails.preventUnmountOnClose?.()
    },
  }
}

type OverlayOpenChangeCallback = {
  bivarianceHack(
    open: boolean,
    eventDetails: AdaptiveOverlayChangeEventDetails,
  ): void
}["bivarianceHack"]

export interface UseAdaptiveOverlayOptions<
  TNative extends string = "dialog",
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> {
  readonly responsive?: ResponsiveOverlayInput<TNative, TBreakpoint> | undefined
  readonly nativeSurface?: TNative | undefined
  readonly defaultDrawerEdge?: EdgeDirection | undefined
  /**
   * When `false`, any runtime `"sheet"` / `"sheet-*"` resolution emits one
   * deduplicated `[systheme]` dev warning and falls back to `"drawer"`.
   * Defaults to `true`.
   */
  readonly allowSheet?: boolean | undefined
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
  readonly actionsRef?: RefObject<AdaptiveOverlayActions | null> | undefined
  readonly componentName?: string | undefined
}

export interface AdaptiveOverlayRootPropOverrides {
  readonly onOpenChange?: OverlayOpenChangeCallback | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly [key: string]: unknown
}

export interface AdaptiveOverlayRootProps {
  readonly open: boolean
  readonly modal: OverlayModalMode
  readonly actionsRef: RefObject<AdaptiveOverlayPrimitiveActions | null>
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
  readonly "data-adaptive-swapped"?: "" | undefined
  readonly "data-non-modal"?: "" | undefined
}

export interface UseAdaptiveOverlayResult<
  TNative extends string = "dialog",
  Payload = unknown,
> {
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
  readonly isSwappedEntry: boolean
  readonly actionsRef: RefObject<AdaptiveOverlayActions>
  readonly triggerRef: RefObject<HTMLElement | null>
  readonly contentRef: RefObject<HTMLElement | null>
  readonly setOpen: (open: boolean) => void
  readonly close: () => void
  readonly getRootProps: <
    TProps extends AdaptiveOverlayRootPropOverrides = Record<string, never>,
  >(
    overrides?: TProps,
  ) => Omit<
    TProps,
    "open" | "modal" | "actionsRef" | "onOpenChange" | "onOpenChangeComplete"
  > &
    AdaptiveOverlayRootProps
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
    nativeSurface = "dialog" as TNative,
    defaultDrawerEdge,
    allowSheet = true,
    open: openProp,
    defaultOpen = false,
    onOpenChange: onOpenChangeProp,
    onOpenChangeComplete: onOpenChangeCompleteProp,
    disabled = false,
    modal: modalProp,
    defaultModal = true,
    handle,
    triggerId: triggerIdProp,
    defaultTriggerId,
    actionsRef: callerActionsRef,
    componentName = "AdaptiveOverlay",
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

  const compiled = compileResponsiveTable<
    TNative | "drawer" | "sheet",
    Readonly<Record<string, string>>
  >(responsive, nativeSurface, {
    breakpoints: breakpointConfig.breakpoints,
    defaultEdge,
    defaultResponsive,
    ssrBreakpoint: breakpointConfig.ssrBreakpoint,
  })
  const rawTargetResolved = useCompiledResponsiveSurface(compiled, {
    breakpointConfig,
  })

  const { resolved: targetResolved, didFallback: shouldFallbackSheet } =
    useMemo(
      () =>
        resolveSheetSurfaceFallback<TNative>(rawTargetResolved, {
          allowSheet,
          defaultDrawerEdge: defaultEdge.drawer,
        }),
      [allowSheet, defaultEdge.drawer, rawTargetResolved],
    )

  useEffect(() => {
    if (!shouldFallbackSheet) {
      return
    }
    warnSheetSurfaceFallbackOnce(componentName)
  }, [componentName, shouldFallbackSheet])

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

  const activeTriggerId: string | null =
    triggerIdProp !== undefined
      ? triggerIdProp
      : handle !== undefined
        ? activeHandleMeta.activeTriggerId
        : inlineTriggerState.activeTriggerId

  const activePayload: Payload | undefined =
    handle !== undefined ? activeHandleMeta.payload : inlineTriggerState.payload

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

  const surfaceDiffers = targetResolved.surface !== committedResolved.surface
  const edgeDiffers =
    !surfaceDiffers &&
    getResolvedSurfaceEdge(targetResolved) !==
      getResolvedSurfaceEdge(committedResolved)
  const needsTwoPhaseSwap =
    surfaceDiffers && (effectiveOpen || isExiting || preventUnmountActive)

  // Idle-closed or same-surface edge morph fast-paths: update directly without withdrawal or hostGeneration bump.
  if ((surfaceDiffers && !needsTwoPhaseSwap) || edgeDiffers) {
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
    readonly hasInlineMeta: boolean
  } | null>(null)
  const contentRef = useRef<HTMLElement | null>(null)
  const internalPrimitiveActionsRef =
    useRef<AdaptiveOverlayPrimitiveActions | null>(null)

  const activeHostGenRef = useRef(hostGeneration)
  const transitionGenRef = useRef(transitionGeneration)
  const completedTransitionGenRef = useRef(0)
  const pendingSynthesizedCloseGenRef = useRef<number | null>(null)
  const pendingPreventedUnmountGenRef = useRef<number | null>(null)
  const preventUnmountActiveRef = useRef(preventUnmountActive)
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

  useIsomorphicLayoutEffect(() => {
    activeHostGenRef.current = hostGeneration
    transitionGenRef.current = transitionGeneration
    effectiveOpenRef.current = effectiveOpen
    preventUnmountActiveRef.current = preventUnmountActive
    if (effectiveOpen) {
      pendingSynthesizedCloseGenRef.current = null
      pendingPreventedUnmountGenRef.current = null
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
    if (!needsTwoPhaseSwap) {
      return
    }
    if (
      !effectiveOpen &&
      (isExiting || preventUnmountActive) &&
      completedTransitionGenRef.current < transitionGeneration
    ) {
      if (preventUnmountActive) {
        pendingPreventedUnmountGenRef.current = transitionGeneration
      } else {
        pendingSynthesizedCloseGenRef.current = transitionGeneration
      }
    }
    const nextHostGen = hostGeneration + 1
    activeHostGenRef.current = nextHostGen
    setHostGeneration(nextHostGen)
    setCommittedResolved(targetResolved)
    setOpenTracking((prev) => ({
      ...prev,
      isExiting: false,
      swappedEntry: effectiveOpen,
    }))
  }, [
    effectiveOpen,
    hostGeneration,
    isExiting,
    needsTwoPhaseSwap,
    preventUnmountActive,
    targetResolved,
    transitionGeneration,
  ])

  // Post-commit close completion synthesis when a mid-exit swap unmounts the departing host.
  useEffect(() => {
    const pendingGen = pendingSynthesizedCloseGenRef.current
    if (
      pendingGen !== null &&
      pendingGen === transitionGenRef.current &&
      !effectiveOpenRef.current &&
      completedTransitionGenRef.current < pendingGen
    ) {
      pendingSynthesizedCloseGenRef.current = null
      completedTransitionGenRef.current = pendingGen
      latestCallbacksRef.current.onOpenChangeComplete?.(false)
    }
  }, [hostGeneration, effectiveOpen])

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

  useEffect(() => {
    if (handle === undefined || !isControlled) {
      return
    }
    handle.syncState({ open: effectiveOpen })
  }, [effectiveOpen, handle, isControlled])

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
    preventUnmountActiveRef.current = true
    setPreventUnmountActive(true)
  }, [])

  const applyOpenChange = useCallback(
    (
      nextOpen: boolean,
      rawDetails?: AdaptiveOverlayChangeEventDetails,
      callerOnOpenChange?: OverlayOpenChangeCallback,
      triggerOverride?: {
        readonly activeTriggerId: string | null
        readonly openedWithoutTrigger: boolean
        readonly payload: Payload | undefined
      },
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

      const details = wrapChangeEventDetails(rawDetails, markPreventUnmount)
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
          : null
      if (nextOpen && openTriggerEl !== null) {
        lastOpenTriggerRef.current = openTriggerEl
      }

      if (
        matchedPendingClick !== null &&
        latest.handle === undefined &&
        matchedPendingClick.hasInlineMeta
      ) {
        setInlineTriggerState({
          activeTriggerId: matchedPendingClick.id ?? null,
          payload: matchedPendingClick.payload,
        })
      }

      if (latest.handle !== undefined) {
        if (nextOpen) {
          const pendingIntent =
            triggerOverride ??
            (matchedPendingClick?.id !== undefined
              ? {
                  activeTriggerId: matchedPendingClick.id,
                  openedWithoutTrigger: false,
                  payload: matchedPendingClick.payload,
                }
              : undefined) ??
            latest.handle.getPendingOpenIntent()
          if (pendingIntent !== undefined) {
            latest.handle.syncState({
              ...(!latest.isControlled ? { open: true } : {}),
              activeTriggerId: pendingIntent.activeTriggerId,
              openedWithoutTrigger: pendingIntent.openedWithoutTrigger,
              payload: pendingIntent.payload,
            })
          } else {
            const matchedId = latest.handle.findTriggerIdByElement(
              details.trigger,
            )
            const matchedEntry =
              matchedId !== null
                ? latest.handle.getTrigger(matchedId)
                : undefined
            if (!latest.isControlled || matchedId !== null) {
              latest.handle.syncState({
                ...(!latest.isControlled ? { open: true } : {}),
                ...(matchedId !== null
                  ? {
                      activeTriggerId: matchedId,
                      openedWithoutTrigger: false,
                      payload: matchedEntry?.payload,
                    }
                  : {}),
              })
            }
          }
        } else if (!latest.isControlled) {
          latest.handle.syncState({ open: false })
        }
      } else if (!latest.isControlled) {
        setUncontrolledOpen(nextOpen)
      }

      return true
    },
    [markPreventUnmount],
  )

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
  const stableActions = useMemo<AdaptiveOverlayActions>(
    () => ({
      close() {
        if (internalPrimitiveActionsRef.current !== null) {
          internalPrimitiveActionsRef.current.close()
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
        preventUnmountActiveRef.current = false
        setPreventUnmountActive(false)
        internalPrimitiveActionsRef.current?.unmount()
        const pendingPreventedGen = pendingPreventedUnmountGenRef.current
        if (
          pendingPreventedGen !== null &&
          !effectiveOpenRef.current &&
          completedTransitionGenRef.current < pendingPreventedGen
        ) {
          pendingPreventedUnmountGenRef.current = null
          completedTransitionGenRef.current = pendingPreventedGen
          setOpenTracking((prev) => ({ ...prev, isExiting: false }))
          latestCallbacksRef.current.onOpenChangeComplete?.(false)
        }
      },
    }),
    [applyOpenChange, markPreventUnmount],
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

  const resolvedModal = resolveSurfaceModalMode(
    modalProp,
    committedSurface,
    defaultModal,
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
      } = (overrides ?? {}) as Record<string, unknown>

      const capturedHostGen = hostGeneration

      return {
        ...rest,
        open: effectiveOpen,
        modal: resolvedModal,
        actionsRef: internalPrimitiveActionsRef,
        onOpenChange(
          nextOpen: boolean,
          eventDetails?: AdaptiveOverlayChangeEventDetails,
        ) {
          applyOpenChange(nextOpen, eventDetails, callerOnOpenChange)
        },
        onOpenChangeComplete(completedOpen: boolean) {
          if (capturedHostGen !== activeHostGenRef.current) {
            return
          }
          if (completedOpen !== effectiveOpenRef.current) {
            return
          }
          if (completedTransitionGenRef.current >= transitionGenRef.current) {
            return
          }
          completedTransitionGenRef.current = transitionGenRef.current
          if (!completedOpen) {
            pendingSynthesizedCloseGenRef.current = null
            pendingPreventedUnmountGenRef.current = null
            preventUnmountActiveRef.current = false
            setPreventUnmountActive(false)
            setOpenTracking((prev) =>
              prev.isExiting ? { ...prev, isExiting: false } : prev,
            )
          }
          callerOnOpenChangeComplete?.(completedOpen)
          latestCallbacksRef.current.onOpenChangeComplete?.(completedOpen)
        },
      } as Omit<
        TProps,
        | "open"
        | "modal"
        | "actionsRef"
        | "onOpenChange"
        | "onOpenChangeComplete"
      > &
        AdaptiveOverlayRootProps
    },
    [applyOpenChange, effectiveOpen, hostGeneration, resolvedModal],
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
          return handle.registerTrigger(id, { element: node, payload })
        }
        triggerRef.current = node
        return () => {
          if (triggerRef.current === node) {
            triggerRef.current = null
          }
        }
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
          pendingTriggerClickRef.current = {
            element: event.currentTarget,
            id,
            payload,
            hasInlineMeta: id !== undefined || payload !== undefined,
          }
        },
      } as Omit<TProps, "ref" | "onClick" | "payload"> &
        AdaptiveOverlayTriggerProps
    },
    [handle],
  )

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

      const attachContentRef = (node: HTMLElement | null) => {
        contentRef.current = node
        return () => {
          if (contentRef.current === node) {
            contentRef.current = null
          }
        }
      }

      const mergedRef = mergeRefs<HTMLElement>(attachContentRef, callerRef)

      // Phase 1 withdrawal: pass `finalFocus: false` so departing FloatingFocusManager
      // updates `returnFocusRef.current = false` before Phase 2 unmounts it.
      const resolvedFinalFocus: AdaptiveOverlayFinalFocus = needsTwoPhaseSwap
        ? false
        : userFinalFocus === false
          ? false
          : (interactionType) => {
              const latest = latestCallbacksRef.current
              let fallback: HTMLElement | null = null
              if (
                latest.handle !== undefined &&
                latest.activeTriggerId !== null
              ) {
                const byHandle =
                  latest.handle.getTrigger(latest.activeTriggerId)?.element ??
                  (typeof document !== "undefined"
                    ? document.getElementById(latest.activeTriggerId)
                    : null)
                if (isConnectedOverlayHTMLElement(byHandle)) {
                  fallback = byHandle
                }
              }
              if (
                fallback === null &&
                isConnectedOverlayHTMLElement(lastOpenTriggerRef.current)
              ) {
                fallback = lastOpenTriggerRef.current
              }
              if (
                fallback === null &&
                isConnectedOverlayHTMLElement(triggerRef.current)
              ) {
                fallback = triggerRef.current
              }
              return resolveOverlayFinalFocusTarget(
                userFinalFocus,
                fallback,
                interactionType,
              )
            }

      return {
        ...rest,
        ref: mergedRef,
        finalFocus: resolvedFinalFocus,
        ...(swappedEntry ? { "data-adaptive-swapped": "" as const } : {}),
        ...(resolvedModal !== true ? { "data-non-modal": "" as const } : {}),
      } as Omit<
        TProps,
        "ref" | "finalFocus" | "data-adaptive-swapped" | "data-non-modal"
      > &
        AdaptiveOverlayContentProps
    },
    [needsTwoPhaseSwap, resolvedModal, swappedEntry],
  )

  return {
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
    isSwappedEntry: swappedEntry,
    actionsRef,
    triggerRef,
    contentRef,
    setOpen,
    close,
    getRootProps,
    getTriggerProps,
    getContentProps,
  }
}

export interface UseSheetSurfaceGuardOptions {
  readonly allowSheet: boolean
  readonly defaultDrawerEdge?: EdgeDirection | undefined
  readonly componentName: string
}

/**
 * Runtime opt-in `sheetSurface` guard for components resolving Surfaces outside
 * `useAdaptiveOverlay` (such as Hybrid Components resolving `coarseSurface`).
 * Emits one deduplicated `[systheme]` dev warning and falls back to `"drawer"`
 * when `"sheet"` arrives without `sheetSurface`.
 */
export function useSheetSurfaceGuard<TNative extends string>(
  resolved: ResolvedSurfaceVariant<TNative | "drawer" | "sheet">,
  { allowSheet, defaultDrawerEdge, componentName }: UseSheetSurfaceGuardOptions,
): ResolvedSurfaceVariant<TNative | "drawer" | "sheet"> {
  const contextDefaultEdge = useResponsiveDefaultEdge()
  const drawerEdge = defaultDrawerEdge ?? contextDefaultEdge.drawer
  const { resolved: guardedResolved, didFallback } = useMemo(
    () =>
      resolveSheetSurfaceFallback<TNative>(resolved, {
        allowSheet,
        defaultDrawerEdge: drawerEdge,
      }),
    [allowSheet, drawerEdge, resolved],
  )

  useEffect(() => {
    if (!didFallback) {
      return
    }
    warnSheetSurfaceFallbackOnce(componentName)
  }, [componentName, didFallback])

  return guardedResolved
}

const SHEET_ADAPTER_STORE_KEY = "adaptive-sheet-surface-adapter"

interface HandleWithPrimitiveSlot {
  readonly getPrimitiveHandle?:
    (<THandle>(key: string, factory: () => THandle) => THandle) | undefined
}

interface HandleSheetSurfaceStore {
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => OverlaySheetSurfaceAdapter | undefined
  readonly getServerSnapshot: () => OverlaySheetSurfaceAdapter | undefined
  readonly seed: (next: OverlaySheetSurfaceAdapter) => void
  readonly publish: (next: OverlaySheetSurfaceAdapter | undefined) => void
}

function getUndefinedSheetSurface(): OverlaySheetSurfaceAdapter | undefined {
  return undefined
}

function getHandleSheetSurfaceStore(
  handle: HandleWithPrimitiveSlot,
): HandleSheetSurfaceStore | undefined {
  if (handle.getPrimitiveHandle === undefined) {
    return undefined
  }
  return handle.getPrimitiveHandle<HandleSheetSurfaceStore>(
    SHEET_ADAPTER_STORE_KEY,
    () => {
      let current: OverlaySheetSurfaceAdapter | undefined
      const listeners = new Set<() => void>()
      return {
        subscribe(listener) {
          listeners.add(listener)
          return () => {
            listeners.delete(listener)
          }
        },
        getSnapshot: () => current,
        getServerSnapshot: () => current,
        seed(next) {
          if (current === undefined) {
            current = next
          }
        },
        publish(next) {
          if (Object.is(current, next)) {
            return
          }
          current = next
          for (const listener of [...listeners]) {
            if (listeners.has(listener)) {
              listener()
            }
          }
        },
      }
    },
  )
}

/**
 * Publishes an overlay Root's opt-in `sheetSurface` adapter onto its detached
 * handle so sibling `<*Trigger handle={h}>` elements receive it regardless of
 * mount order (including when Trigger renders before Root).
 */
export function useSyncHandleSheetSurface(
  handle: HandleWithPrimitiveSlot | undefined,
  sheetSurface: OverlaySheetSurfaceAdapter | undefined,
): void {
  const hasPublishedRef = useRef(false)
  if (handle !== undefined && sheetSurface !== undefined) {
    getHandleSheetSurfaceStore(handle)?.seed(sheetSurface)
  }

  useEffect(() => {
    if (handle === undefined) {
      return
    }
    if (sheetSurface === undefined && !hasPublishedRef.current) {
      return
    }
    const store = getHandleSheetSurfaceStore(handle)
    if (store === undefined) {
      return
    }
    hasPublishedRef.current = sheetSurface !== undefined
    store.publish(sheetSurface)
    return () => {
      if (sheetSurface !== undefined && store.getSnapshot() === sheetSurface) {
        store.publish(undefined)
      }
    }
  }, [handle, sheetSurface])
}

/**
 * Subscribes a detached Trigger to the opt-in `sheetSurface` adapter published
 * by its handle's Root, without poisoning the handle cache with `undefined`.
 */
export function useHandleSheetSurface(
  handle: HandleWithPrimitiveSlot | undefined,
  enabled: boolean,
): OverlaySheetSurfaceAdapter | undefined {
  const store =
    enabled && handle !== undefined
      ? getHandleSheetSurfaceStore(handle)
      : undefined
  return useSyncExternalStore(
    store?.subscribe ?? subscribeNoop,
    store?.getSnapshot ?? getUndefinedSheetSurface,
    store?.getServerSnapshot ?? getUndefinedSheetSurface,
  )
}
