"use client"

import { useCallback, useMemo, useRef, useState } from "react"

import {
  createCancelableChangeDetails,
  useIsomorphicLayoutEffect,
  type ChangeEventControls,
} from "@/lib/react-utils"

export type DrilldownDirection = "forward" | "back" | "idle"

export interface DrilldownOverlayChangeEventDetails {
  readonly reason?: string | undefined
  readonly event?: Event | undefined
  readonly trigger?: Element | undefined
  readonly cancel?: (() => void) | undefined
}

export interface DrilldownBackEventDetails extends ChangeEventControls {
  readonly reason: string
  readonly event: Event
  readonly trigger?: Element | undefined
}

export type DrilldownBackGuard = (
  details: DrilldownBackEventDetails,
) => boolean | void

export interface DrilldownBackRequest {
  readonly reason?: string | undefined
  readonly event?: Event | undefined
  readonly trigger?: Element | undefined
}

type DrilldownOverlayOpenChangeHandler = {
  bivarianceHack(
    open: boolean,
    details?: DrilldownOverlayChangeEventDetails,
  ): void
}["bivarianceHack"]

type CloseObserverRegistrar = (callback: () => void) => (() => void) | void

function noop(): void {}

/**
 * Structural prop shape shared by `useAdaptiveOverlay().root` and stock
 * `Dialog`, `Sheet`, and `Drawer` roots without importing any overlay module.
 */
export interface DrilldownOverlayBindableProps {
  readonly onOpenChange?: DrilldownOverlayOpenChangeHandler | undefined
  readonly onOpenChangeComplete?:
    | (((open: boolean) => void) & {
        readonly observeClose?: CloseObserverRegistrar | undefined
      })
    | undefined
}

export interface UseDrilldownOptions<TView extends string = string> {
  /** Initial root view identifier. Defaults to `"root"`. */
  readonly defaultView?: TView | undefined
  /** Controlled navigation stack (root first; always normalized non-empty). */
  readonly stack?: readonly TView[] | undefined
  /** Called whenever the navigation stack changes. */
  readonly onStackChange?: ((next: readonly TView[]) => void) | undefined
  /**
   * Whether `bindOverlay` resets the stack back to the root view inside
   * `onOpenChangeComplete(false)` after the overlay exit animation completes.
   * Defaults to `true`.
   */
  readonly resetOnClose?: boolean | undefined
}

export interface UseDrilldownResult<TView extends string = string> {
  /** Non-empty view stack with the root view at index `0`. */
  readonly stack: readonly TView[]
  /** Currently active top-of-stack view identifier. */
  readonly currentView: TView
  /** Zero-based nesting depth (`stack.length - 1`). */
  readonly depth: number
  /** Whether the stack can pop back at least one level (`depth > 0`). */
  readonly canGoBack: boolean
  /** Direction of the most recent navigation transition. */
  readonly direction: DrilldownDirection
  /** First view removed by the most recent `"back"` transition, or `null` otherwise. */
  readonly lastPoppedView: TView | null
  /** Pushes `view` onto the stack (no-op if already present in `stack`). */
  readonly push: (view: TView) => void
  /** Unconditionally pops one level off the stack. Returns `false` when already at root. */
  readonly pop: () => boolean
  /** Unconditionally pops back to a specific zero-based stack index (no-op if already at or below `index`). */
  readonly popTo: (index: number) => void
  /**
   * Requests a user-initiated back navigation through registered back guards,
   * popping one level when no guard vetoes. Returns `false` at root or when vetoed.
   */
  readonly requestBack: (request?: DrilldownBackRequest) => boolean
  /**
   * Registers a cancelable guard invoked on user-initiated back requests
   * (`requestBack`, `<DrilldownBack>`, and `bindOverlay` Escape/CloseWatcher).
   * Returns a cleanup function.
   */
  readonly registerBackGuard: (guard: DrilldownBackGuard) => () => void
  /** Resets the stack back to its root entry with `"idle"` direction. */
  readonly reset: () => void
  /**
   * Composes drilldown Escape/CloseWatcher interception and post-exit reset
   * onto `useAdaptiveOverlay().root` or raw `Dialog`, `Sheet`, or `Drawer` root props.
   */
  readonly bindOverlay: <TProps extends DrilldownOverlayBindableProps>(
    rootProps: TProps,
  ) => TProps
}

function isDrilldownBackDismissReason(reason: string | undefined): boolean {
  return reason === "escape-key" || reason === "close-watcher"
}

function areStacksEqual<TView extends string>(
  prev: readonly TView[],
  next: readonly TView[],
): boolean {
  if (prev.length !== next.length) {
    return false
  }
  for (let i = 0; i < prev.length; i += 1) {
    if (prev[i] !== next[i]) {
      return false
    }
  }
  return true
}

/**
 * Overlay-agnostic navigation stack controller hook for multi-level drilldown
 * flows inside stock `Dialog`, `Sheet`, `Drawer`, `<Adaptive>` overlays, or
 * inline containers.
 */
export function useDrilldown<TView extends string = string>(
  options: UseDrilldownOptions<TView> = {},
): UseDrilldownResult<TView> {
  const {
    defaultView,
    stack: stackProp,
    onStackChange,
    resetOnClose = true,
  } = options

  const rootView = (defaultView ?? "root") as TView
  const fallbackRootStack = useMemo<readonly TView[]>(
    () => Object.freeze([rootView]),
    [rootView],
  )

  const [uncontrolledStack, setUncontrolledStack] = useState<readonly TView[]>(
    () => fallbackRootStack,
  )
  const [uncontrolledDirection, setUncontrolledDirection] =
    useState<DrilldownDirection>("idle")
  const [uncontrolledLastPoppedView, setUncontrolledLastPoppedView] =
    useState<TView | null>(null)

  const isControlled = stackProp !== undefined
  const activeStack: readonly TView[] = isControlled
    ? stackProp.length > 0
      ? stackProp
      : fallbackRootStack
    : uncontrolledStack

  const currentView = activeStack[activeStack.length - 1] ?? rootView
  const depth = activeStack.length - 1
  const canGoBack = depth > 0

  const [controlledTracking, setControlledTracking] = useState<{
    readonly prevStack: readonly TView[]
    readonly direction: DrilldownDirection
    readonly lastPoppedView: TView | null
  }>(() => ({
    prevStack: activeStack,
    direction: "idle",
    lastPoppedView: null,
  }))
  const [pendingControlledReset, setPendingControlledReset] = useState<{
    readonly targetStack: readonly TView[]
    readonly sameCommit: boolean
  } | null>(null)

  let direction: DrilldownDirection = uncontrolledDirection
  let lastPoppedView: TView | null = uncontrolledLastPoppedView
  if (isControlled) {
    if (!areStacksEqual(controlledTracking.prevStack, activeStack)) {
      const prevStack = controlledTracking.prevStack
      let nextDir: DrilldownDirection
      let nextLastPopped: TView | null = null
      if (activeStack.length > prevStack.length) {
        nextDir = "forward"
      } else if (activeStack.length < prevStack.length) {
        const isResetToRoot =
          pendingControlledReset !== null &&
          (pendingControlledReset.sameCommit ||
            stackProp === pendingControlledReset.targetStack) &&
          activeStack.length === 1 &&
          activeStack[0] === prevStack[0]
        if (isResetToRoot) {
          nextDir = "idle"
        } else {
          nextDir = "back"
          nextLastPopped = prevStack[activeStack.length] ?? null
        }
      } else {
        nextDir = "forward"
      }
      if (pendingControlledReset !== null) {
        setPendingControlledReset(null)
      }
      setControlledTracking({
        prevStack: activeStack,
        direction: nextDir,
        lastPoppedView: nextLastPopped,
      })
      direction = nextDir
      lastPoppedView = nextLastPopped
    } else {
      direction = controlledTracking.direction
      lastPoppedView = controlledTracking.lastPoppedView
    }
  }

  useIsomorphicLayoutEffect(() => {
    if (pendingControlledReset?.sameCommit) {
      setPendingControlledReset((prev) =>
        prev !== null && prev.sameCommit
          ? { ...prev, sameCommit: false }
          : prev,
      )
    }
  }, [pendingControlledReset])

  const [guards] = useState(
    () => new Set<{ readonly guard: DrilldownBackGuard }>(),
  )
  const snapshot = {
    stack: activeStack,
    depth,
    rootView,
    fallbackRootStack,
    isControlled,
    resetOnClose,
    onStackChange,
  }
  const latestRef = useRef(snapshot)
  const pendingUncontrolledStackRef = useRef<readonly TView[] | null>(null)

  useIsomorphicLayoutEffect(() => {
    const pending = pendingUncontrolledStackRef.current
    if (!snapshot.isControlled && pending !== null) {
      if (pending === snapshot.stack) {
        pendingUncontrolledStackRef.current = null
        latestRef.current = snapshot
      } else {
        latestRef.current = {
          ...snapshot,
          stack: pending,
          depth: pending.length - 1,
        }
      }
      return
    }
    pendingUncontrolledStackRef.current = null
    latestRef.current = snapshot
  })

  const commitStack = useCallback(
    (
      nextStack: readonly TView[],
      nextDirection: DrilldownDirection,
      nextLastPoppedView: TView | null,
    ) => {
      const latest = latestRef.current
      if (!latest.isControlled) {
        pendingUncontrolledStackRef.current = nextStack
        latest.stack = nextStack
        latest.depth = nextStack.length - 1
        setUncontrolledStack(nextStack)
        setUncontrolledDirection(nextDirection)
        setUncontrolledLastPoppedView(nextLastPoppedView)
      } else {
        setPendingControlledReset(
          nextDirection === "idle"
            ? { targetStack: nextStack, sameCommit: true }
            : null,
        )
      }
      latest.onStackChange?.(nextStack)
    },
    [],
  )

  const push = useCallback(
    (view: TView) => {
      const latest = latestRef.current
      if (latest.stack.includes(view)) {
        return
      }
      commitStack(Object.freeze([...latest.stack, view]), "forward", null)
    },
    [commitStack],
  )

  const goBack = useCallback(
    (index: number): boolean => {
      if (!Number.isFinite(index)) return false
      const latest = latestRef.current
      const targetIndex = Math.max(0, Math.floor(index))
      if (targetIndex >= latest.stack.length - 1) {
        return false
      }
      const firstPoppedView = latest.stack[targetIndex + 1] ?? null
      commitStack(
        Object.freeze(latest.stack.slice(0, targetIndex + 1)),
        "back",
        firstPoppedView,
      )
      return true
    },
    [commitStack],
  )

  const pop = useCallback(() => goBack(latestRef.current.depth - 1), [goBack])
  const popTo = useCallback(
    (index: number) => {
      goBack(index)
    },
    [goBack],
  )

  const registerBackGuard = useCallback(
    (guard: DrilldownBackGuard) => {
      const entry = { guard }
      guards.add(entry)
      return () => {
        guards.delete(entry)
      }
    },
    [guards],
  )

  const requestBack = useCallback(
    (request?: DrilldownBackRequest): boolean => {
      if (latestRef.current.depth <= 0) {
        return false
      }
      if (guards.size === 0) {
        return pop()
      }
      const details: DrilldownBackEventDetails = createCancelableChangeDetails({
        reason: request?.reason ?? "close-press",
        event: request?.event ?? new Event("drilldown-back"),
        trigger: request?.trigger,
      })
      for (const entry of [...guards]) {
        if (!guards.has(entry)) {
          continue
        }
        const result = entry.guard(details)
        if (result === false || details.isCanceled) {
          return false
        }
      }
      return pop()
    },
    [guards, pop],
  )

  const reset = useCallback(() => {
    const latest = latestRef.current
    const alreadyAtRoot = latest.stack.length === 1
    if (alreadyAtRoot) {
      if (!latest.isControlled) {
        setUncontrolledDirection("idle")
        setUncontrolledLastPoppedView(null)
      } else {
        setControlledTracking((prev) =>
          prev.direction === "idle" && prev.lastPoppedView === null
            ? prev
            : {
                prevStack: prev.prevStack,
                direction: "idle",
                lastPoppedView: null,
              },
        )
      }
      return
    }
    const rootEntry = latest.stack[0]
    const targetRoot = latest.isControlled
      ? Object.freeze([rootEntry ?? latest.rootView])
      : rootEntry === undefined || rootEntry === latest.rootView
        ? latest.fallbackRootStack
        : Object.freeze([rootEntry])
    commitStack(targetRoot, "idle", null)
  }, [commitStack])

  const resetOnOverlayClose = useCallback(() => {
    if (latestRef.current.resetOnClose) {
      reset()
    }
  }, [reset])

  const [closeBinding] = useState(() => {
    const seen = new Set<CloseObserverRegistrar>()
    const committedRegistrars = new Set<CloseObserverRegistrar>()
    const active = new Map<CloseObserverRegistrar, () => void>()
    let sawBind = false
    let isEnabled = false
    let onClose: () => void = noop
    let disposed = false
    let flushScheduled = false
    const notify = () => onClose()

    function applySync(): void {
      flushScheduled = false
      if (disposed) return
      if (sawBind) {
        committedRegistrars.clear()
        for (const registrar of seen) {
          committedRegistrars.add(registrar)
        }
        seen.clear()
        sawBind = false
      }
      if (!isEnabled) {
        for (const unsubscribe of active.values()) unsubscribe()
        active.clear()
        return
      }
      for (const [registrar, unsubscribe] of active) {
        if (!committedRegistrars.has(registrar)) {
          unsubscribe()
          active.delete(registrar)
        }
      }
      for (const registrar of committedRegistrars) {
        if (!active.has(registrar)) {
          const cleanup = registrar(notify)
          active.set(registrar, typeof cleanup === "function" ? cleanup : noop)
        }
      }
    }

    return {
      record(registrar: CloseObserverRegistrar | undefined): void {
        sawBind = true
        if (registrar !== undefined) {
          seen.add(registrar)
        }
        if (!flushScheduled) {
          flushScheduled = true
          queueMicrotask(applySync)
        }
      },
      sync(callback: () => void, enabled: boolean): void {
        disposed = false
        onClose = callback
        isEnabled = enabled
        applySync()
      },
      clear(): void {
        disposed = true
        for (const unsubscribe of active.values()) unsubscribe()
        active.clear()
      },
    }
  })

  const bindOverlay = useCallback(
    <TProps extends DrilldownOverlayBindableProps>(
      rootProps: TProps,
    ): TProps => {
      const complete = rootProps.onOpenChangeComplete
      closeBinding.record(complete?.observeClose)
      const bound: DrilldownOverlayBindableProps = {
        ...rootProps,
        onOpenChange(nextOpen, details) {
          if (
            !nextOpen &&
            latestRef.current.depth > 0 &&
            details &&
            isDrilldownBackDismissReason(details.reason)
          ) {
            details.cancel?.()
            requestBack({
              reason: details.reason,
              event: details.event,
              trigger: details.trigger,
            })
            return
          }
          rootProps.onOpenChange?.(nextOpen, details)
        },
        onOpenChangeComplete: complete?.observeClose
          ? complete
          : (open) => {
              complete?.(open)
              if (!open) {
                resetOnOverlayClose()
              }
            },
      }
      return bound as TProps
    },
    [closeBinding, requestBack, resetOnOverlayClose],
  )

  useIsomorphicLayoutEffect(() => {
    closeBinding.sync(resetOnOverlayClose, resetOnClose)
  })
  useIsomorphicLayoutEffect(() => () => closeBinding.clear(), [closeBinding])

  return useMemo<UseDrilldownResult<TView>>(
    () => ({
      stack: activeStack,
      currentView,
      depth,
      canGoBack,
      direction,
      lastPoppedView,
      push,
      pop,
      popTo,
      requestBack,
      registerBackGuard,
      reset,
      bindOverlay,
    }),
    [
      activeStack,
      bindOverlay,
      canGoBack,
      currentView,
      depth,
      direction,
      lastPoppedView,
      pop,
      popTo,
      push,
      registerBackGuard,
      requestBack,
      reset,
    ],
  )
}
