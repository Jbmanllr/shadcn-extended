"use client"

import { useCallback, useMemo, useRef, useState } from "react"

import { useIsomorphicLayoutEffect } from "@/lib/react-utils"

export type DrilldownDirection = "forward" | "back" | "idle"

export interface DrilldownOverlayChangeEventDetails {
  readonly reason?: string | undefined
  readonly cancel?: (() => void) | undefined
}

type DrilldownOverlayOpenChangeHandler = {
  bivarianceHack(
    open: boolean,
    details?: DrilldownOverlayChangeEventDetails,
  ): void
}["bivarianceHack"]

type CloseObserverRegistrar = (callback: () => void) => (() => void) | void

function noop(): void {}

function createCloseRegistrarCollector() {
  const registrars = new Set<CloseObserverRegistrar>()
  return {
    record(registrar: CloseObserverRegistrar): void {
      registrars.add(registrar)
    },
    sync(
      active: Map<CloseObserverRegistrar, () => void>,
      callback: () => void,
    ): void {
      if (registrars.size === active.size) {
        let unchanged = true
        for (const registrar of registrars) {
          if (!active.has(registrar)) {
            unchanged = false
            break
          }
        }
        if (unchanged) return
      }
      for (const [registrar, unsubscribe] of active) {
        if (!registrars.has(registrar)) {
          unsubscribe()
          active.delete(registrar)
        }
      }
      for (const registrar of registrars) {
        if (!active.has(registrar)) {
          const cleanup = registrar(callback)
          active.set(registrar, typeof cleanup === "function" ? cleanup : noop)
        }
      }
    },
  }
}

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
  /** Pushes `view` onto the stack (no-op if already `currentView`) and records its trigger element for return focus. */
  readonly push: (view: TView, triggerElement?: HTMLElement | null) => void
  /** Pops one level off the stack. Returns `false` when already at root. */
  readonly pop: () => boolean
  /** Pops back to a specific zero-based stack index (no-op if already at or below `index`). */
  readonly popTo: (index: number) => void
  /** Resets the stack back to the root view with `"idle"` direction. */
  readonly reset: () => void
  /** Returns and clears the saved trigger element for the most recently popped level. */
  readonly consumeReturnFocusElement: () => HTMLElement | null
  /**
   * Composes drilldown Escape/CloseWatcher interception and post-exit reset
   * onto `useAdaptiveOverlay().root` or raw `Dialog`, `Sheet`, or `Drawer` root props.
   * Return false from acceptBack to leave the current level in place.
   */
  readonly bindOverlay: <TProps extends DrilldownOverlayBindableProps>(
    rootProps: TProps,
    acceptBack?: (details: DrilldownOverlayChangeEventDetails) => boolean,
  ) => TProps
}

function isDrilldownBackDismissReason(reason: string | undefined): boolean {
  return reason === "escape-key" || reason === "close-watcher"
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
    readonly prevLen: number
    readonly prevTop: TView
    readonly direction: DrilldownDirection
  }>(() => ({
    prevLen: activeStack.length,
    prevTop: currentView,
    direction: "idle",
  }))
  const [pendingControlledReset, setPendingControlledReset] = useState(false)

  let direction: DrilldownDirection = uncontrolledDirection
  if (isControlled) {
    if (
      activeStack.length !== controlledTracking.prevLen ||
      currentView !== controlledTracking.prevTop
    ) {
      let nextDir: DrilldownDirection
      if (activeStack.length > controlledTracking.prevLen) {
        nextDir = "forward"
      } else if (activeStack.length < controlledTracking.prevLen) {
        nextDir =
          pendingControlledReset &&
          activeStack.length === 1 &&
          currentView === rootView
            ? "idle"
            : "back"
      } else {
        nextDir = "forward"
      }
      if (pendingControlledReset) {
        setPendingControlledReset(false)
      }
      setControlledTracking({
        prevLen: activeStack.length,
        prevTop: currentView,
        direction: nextDir,
      })
      direction = nextDir
    } else {
      direction = controlledTracking.direction
    }
  }

  const triggerElementsRef = useRef<Map<TView, HTMLElement>>(new Map())
  const pendingReturnFocusRef = useRef<HTMLElement | null>(null)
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

  useIsomorphicLayoutEffect(() => {
    latestRef.current = snapshot
  })

  const commitStack = useCallback(
    (nextStack: readonly TView[], nextDirection: DrilldownDirection) => {
      const latest = latestRef.current
      if (!latest.isControlled) {
        latest.stack = nextStack
        latest.depth = nextStack.length - 1
        setUncontrolledStack(nextStack)
        setUncontrolledDirection(nextDirection)
      } else {
        setPendingControlledReset(nextDirection === "idle")
      }
      latest.onStackChange?.(nextStack)
    },
    [],
  )
  const push = useCallback(
    (view: TView, triggerElement?: HTMLElement | null) => {
      const latest = latestRef.current
      const top = latest.stack[latest.stack.length - 1]
      if (top === view) {
        return
      }
      pendingReturnFocusRef.current = null
      if (triggerElement != null) {
        triggerElementsRef.current.set(view, triggerElement)
      } else {
        triggerElementsRef.current.delete(view)
      }
      commitStack(Object.freeze([...latest.stack, view]), "forward")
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
      const firstPoppedView = latest.stack[targetIndex + 1]
      pendingReturnFocusRef.current =
        firstPoppedView !== undefined
          ? (triggerElementsRef.current.get(firstPoppedView) ?? null)
          : null
      for (let i = targetIndex + 1; i < latest.stack.length; i += 1) {
        const removedView = latest.stack[i]
        if (removedView !== undefined) {
          triggerElementsRef.current.delete(removedView)
        }
      }
      commitStack(Object.freeze(latest.stack.slice(0, targetIndex + 1)), "back")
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

  const reset = useCallback(() => {
    const latest = latestRef.current
    pendingReturnFocusRef.current = null
    triggerElementsRef.current.clear()
    const alreadyAtRoot =
      latest.stack.length === 1 && latest.stack[0] === latest.rootView
    if (alreadyAtRoot) {
      if (!latest.isControlled) {
        setUncontrolledDirection("idle")
      }
      return
    }
    commitStack(latest.fallbackRootStack, "idle")
  }, [commitStack])

  const consumeReturnFocusElement = useCallback((): HTMLElement | null => {
    const element = pendingReturnFocusRef.current
    pendingReturnFocusRef.current = null
    return element
  }, [])

  const onOverlayClose = useCallback(() => {
    if (latestRef.current.resetOnClose) reset()
  }, [reset])

  // Render-local collector reconciled into persistent subscriptions in layout
  // effect (zero parent mutation during render; survives bailed-out subtrees).
  const closeRegistrars = createCloseRegistrarCollector()
  const closeSubscriptionsRef = useRef<Map<CloseObserverRegistrar, () => void>>(
    new Map(),
  )

  function bindOverlay<TProps extends DrilldownOverlayBindableProps>(
    rootProps: TProps,
    acceptBack?: (details: DrilldownOverlayChangeEventDetails) => boolean,
  ): TProps {
    const complete = rootProps.onOpenChangeComplete
    if (complete?.observeClose) {
      closeRegistrars.record(complete.observeClose)
    }
    const bound: DrilldownOverlayBindableProps = {
      ...rootProps,
      onOpenChange(nextOpen, details) {
        if (
          !nextOpen &&
          latestRef.current.depth > 0 &&
          details &&
          isDrilldownBackDismissReason(details.reason)
        ) {
          const accepted = acceptBack?.(details) ?? true
          details.cancel?.()
          if (accepted) pop()
          return
        }
        rootProps.onOpenChange?.(nextOpen, details)
      },
      onOpenChangeComplete: complete?.observeClose
        ? complete
        : (open) => {
            complete?.(open)
            if (!open) onOverlayClose()
          },
    }
    return bound as TProps
  }

  useIsomorphicLayoutEffect(() => {
    closeRegistrars.sync(closeSubscriptionsRef.current, onOverlayClose)
  })

  useIsomorphicLayoutEffect(() => {
    const active = closeSubscriptionsRef.current
    return () => {
      for (const unsubscribe of active.values()) {
        unsubscribe()
      }
      active.clear()
    }
  }, [])

  return {
    stack: activeStack,
    currentView,
    depth,
    canGoBack,
    direction,
    push,
    pop,
    popTo,
    reset,
    consumeReturnFocusElement,
    bindOverlay,
  }
}
