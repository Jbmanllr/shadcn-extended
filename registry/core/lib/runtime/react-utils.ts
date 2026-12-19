"use client"

import {
  createContext,
  use,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type Context,
  type Ref,
} from "react"

/**
 * SSR-safe `useLayoutEffect` that falls back to `useEffect` in non-DOM
 * environments to avoid React SSR warnings.
 */
export const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect

export interface ChangeEventControls {
  cancel(): void
  allowPropagation(): void
  readonly isCanceled: boolean
  readonly isPropagationAllowed: boolean
}

/** Each synthetic change owns live flags. Forward native details unchanged. */
export function createCancelableChangeDetails<
  const Fields extends {
    readonly reason: string
    readonly event?: Event | undefined
  },
>(
  fields: Fields,
): Omit<Fields, keyof ChangeEventControls> & ChangeEventControls {
  let canceled = false
  let propagationAllowed = false
  return {
    ...fields,
    cancel() {
      canceled = true
    },
    allowPropagation() {
      propagationAllowed = true
    },
    get isCanceled() {
      return canceled
    },
    get isPropagationAllowed() {
      return propagationAllowed
    },
  }
}

/**
 * Merges multiple React 19 callback or object refs into a single callback ref
 * that preserves React 19 callback ref cleanup return values (falling back to
 * calling `ref(null)` when a callback ref returns no cleanup function).
 */
export function mergeRefs<T>(
  ...refs: ReadonlyArray<Ref<T> | undefined>
): (value: T | null) => () => void {
  return (value: T | null) => {
    const cleanups: Array<() => void> = []

    for (const ref of refs) {
      if (ref == null) {
        continue
      }
      if (typeof ref === "function") {
        const cleanup = ref(value)
        if (typeof cleanup === "function") {
          cleanups.push(cleanup)
        } else if (value !== null) {
          cleanups.push(() => {
            ref(null)
          })
        }
      } else {
        ref.current = value
        if (value !== null) {
          cleanups.push(() => {
            ref.current = null
          })
        }
      }
    }

    return () => {
      for (const cleanup of cleanups) {
        cleanup()
      }
    }
  }
}

/**
 * Memoized React 19 ref merger so JSX call sites avoid detaching and
 * re-attaching refs on every render while preserving callback ref cleanups.
 */
export function useMergedRefs<T>(
  refA: Ref<T> | undefined,
  refB?: Ref<T> | undefined,
  refC?: Ref<T> | undefined,
  refD?: Ref<T> | undefined,
): (value: T | null) => () => void {
  return useMemo(
    () => mergeRefs(refA, refB, refC, refD),
    [refA, refB, refC, refD],
  )
}

function noopCleanup(): void {}

/**
 * Reads a nullable React context via React 19 `use()` and throws a clear
 * diagnostic error naming `componentName` (and optional provider name) when
 * rendered outside its provider.
 */
export function useRequiredContext<T>(
  context: Context<T | null>,
  componentName: string,
  providerName?: string,
): T {
  const value = use(context)
  if (value === null) {
    const owner =
      providerName ??
      (typeof context.displayName === "string" && context.displayName.length > 0
        ? context.displayName
        : "its required provider")
    throw new Error(`${componentName} must be used within ${owner}.`)
  }
  return value
}

/**
 * Schedules `callback` after two `requestAnimationFrame` ticks (or after the
 * first tick when `shouldStopAfterFirstFrame?.()` returns `true`), allowing
 * React 19 `startTransition` updates to settle without `setTimeout` polling.
 * Falls back to `queueMicrotask` when `requestAnimationFrame` is unavailable.
 * Returns a cancellation function that clears any queued frame or microtask.
 */
export function scheduleDoubleAnimationFrame(
  callback: () => void,
  shouldStopAfterFirstFrame?: () => boolean,
): () => void {
  let cancelled = false
  let firstFrameId: number | null = null
  let secondFrameId: number | null = null

  if (typeof requestAnimationFrame === "function") {
    firstFrameId = requestAnimationFrame(() => {
      firstFrameId = null
      if (cancelled) {
        return
      }
      if (shouldStopAfterFirstFrame?.()) {
        callback()
        return
      }
      secondFrameId = requestAnimationFrame(() => {
        secondFrameId = null
        if (!cancelled) {
          callback()
        }
      })
    })
  } else {
    queueMicrotask(() => {
      if (!cancelled) {
        callback()
      }
    })
  }

  return () => {
    cancelled = true
    if (typeof cancelAnimationFrame === "function") {
      if (firstFrameId !== null) {
        cancelAnimationFrame(firstFrameId)
      }
      if (secondFrameId !== null) {
        cancelAnimationFrame(secondFrameId)
      }
    }
    firstFrameId = null
    secondFrameId = null
  }
}

/** Keep the accepted policy through exit, even if a fresh opening interrupts it. */
export function useValueWhileOpen<T>(
  open: boolean,
  value: T,
  exiting?: boolean,
): T {
  const [session, setSession] = useState({ open, value, defaultValue: value })
  // Picker roots can outlive their panels without receiving an exit callback.
  // Keep the departing controls intact until a fresh opening or idle change.
  const changedWhileClosed =
    !open && !exiting && !Object.is(session.defaultValue, value)
  if (session.open !== open || changedWhileClosed) {
    const next = {
      open,
      value: session.open && exiting !== false ? session.value : value,
      defaultValue: value,
    }
    setSession(next)
    return next.value
  }
  return !open && exiting === false ? value : session.value
}

// A retained element no longer receives new props from its owner. Only these
// branches need a live subscription to a controller outside their subtree.
export const RetainedBranch = /*#__PURE__*/ createContext(false)

export interface SessionSource<T> {
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => T
}

export function useSessionProps<T extends object>(
  props: T,
): T & {
  readonly sessionSource: SessionSource<T>
} {
  const [sessionSource] = useState(() => {
    let current = props
    const listeners = new Set<() => void>()
    return {
      getSnapshot: () => current,
      subscribe(listener: () => void) {
        listeners.add(listener)
        return () => {
          listeners.delete(listener)
        }
      },
      publish(next: T) {
        current = next
        for (const listener of listeners) listener()
      },
    }
  })
  useIsomorphicLayoutEffect(
    () => sessionSource.publish(props),
    [sessionSource, props],
  )
  return { ...props, sessionSource }
}

function subscribeToNothing() {
  return noopCleanup
}
function noSession() {
  return null
}

export function useRetainedSession<T>(source?: SessionSource<T>): T | null {
  const active = use(RetainedBranch) ? source : undefined
  return useSyncExternalStore<T | null>(
    active?.subscribe ?? subscribeToNothing,
    active?.getSnapshot ?? noSession,
    noSession,
  )
}

function getFalseSnapshot(): boolean {
  return false
}

export interface RefCountPresenceStore {
  readonly register: () => () => void
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => boolean
  readonly getServerSnapshot: () => boolean
}

export function createRefCountPresenceStore(): RefCountPresenceStore {
  let count = 0
  const listeners = new Set<() => void>()
  const notify = () => {
    for (const listener of [...listeners]) {
      if (listeners.has(listener)) {
        listener()
      }
    }
  }
  return {
    register() {
      const wasEmpty = count === 0
      count += 1
      if (wasEmpty) {
        notify()
      }
      let released = false
      return () => {
        if (released) {
          return
        }
        released = true
        count = Math.max(0, count - 1)
        if (count === 0) {
          notify()
        }
      }
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getSnapshot: () => count > 0,
    getServerSnapshot: getFalseSnapshot,
  }
}
