"use client"

import { createContext, use, useEffect } from "react"

export type HeaderPositionMethod = "fixed" | "absolute"

export interface HeaderRetractionLockControllerOptions {
  /**
   * Anchored popup positioning method recommended for overlays rendered
   * inside this header (`"fixed"` for sticky or retractable **Header Behavior**,
   * `"absolute"` for static **Header Behavior**).
   */
  readonly positionMethod?: HeaderPositionMethod | undefined
}

export interface HeaderRetractionLockController {
  /** Acquires a re-entrant Retraction Lock token and returns an idempotent release callback. */
  readonly acquire: () => () => void
  /** Returns whether at least one Retraction Lock token is currently active. */
  readonly isLocked: () => boolean
  /** Subscribes a `useSyncExternalStore` listener notified strictly on `0 <-> 1` lock transitions. */
  readonly subscribe: (listener: () => void) => () => void
  /** Returns the current boolean Retraction Lock snapshot for `useSyncExternalStore`. */
  readonly getSnapshot: () => boolean
  /** Returns the deterministic SSR Retraction Lock snapshot (`false`) for `useSyncExternalStore`. */
  readonly getServerSnapshot: () => boolean
  /** Optional anchored popup positioning method associated with this header. */
  readonly positionMethod?: HeaderPositionMethod | undefined
}

export type HeaderRetractionLockContextValue = HeaderRetractionLockController

interface ListenerRegistration {
  readonly callback: () => void
}

function getServerLockSnapshot(): boolean {
  return false
}

/**
 * Creates an isolated, referentially stable **Retraction Lock** controller
 * backed by a per-instance `Set<symbol>` token registry. Subscribers are
 * notified strictly on `0 <-> 1` transitions and release callbacks are
 * idempotent.
 */
export function createHeaderRetractionLockController(
  options?: HeaderRetractionLockControllerOptions,
): HeaderRetractionLockController {
  const tokens = new Set<symbol>()
  const listeners = new Set<ListenerRegistration>()

  const notify = (): void => {
    for (const registration of [...listeners]) {
      if (listeners.has(registration)) {
        registration.callback()
      }
    }
  }

  const isLocked = (): boolean => tokens.size > 0

  const acquire = (): (() => void) => {
    const token = Symbol("header-retraction-lock")
    const wasLocked = tokens.size > 0
    tokens.add(token)
    if (!wasLocked) {
      notify()
    }

    let released = false
    return () => {
      if (released) {
        return
      }
      released = true
      const removed = tokens.delete(token)
      if (removed && tokens.size === 0) {
        notify()
      }
    }
  }

  const subscribe = (listener: () => void): (() => void) => {
    const registration: ListenerRegistration = { callback: listener }
    listeners.add(registration)

    let unsubscribed = false
    return () => {
      if (unsubscribed) {
        return
      }
      unsubscribed = true
      listeners.delete(registration)
    }
  }

  const controller: HeaderRetractionLockController =
    options?.positionMethod !== undefined
      ? {
          acquire,
          isLocked,
          subscribe,
          getSnapshot: isLocked,
          getServerSnapshot: getServerLockSnapshot,
          positionMethod: options.positionMethod,
        }
      : {
          acquire,
          isLocked,
          subscribe,
          getSnapshot: isLocked,
          getServerSnapshot: getServerLockSnapshot,
        }

  return Object.freeze(controller)
}

/**
 * Zero-dependency leaf React context provided by `ResponsiveHeader` so nested
 * menus and overlays can acquire a **Retraction Lock** and inherit header-scoped
 * anchored popup positioning defaults without coupling to `responsive-header`.
 */
export const HeaderRetractionLockContext =
  createContext<HeaderRetractionLockContextValue | null>(null)

/**
 * Reads the enclosing `HeaderRetractionLockContext` value, or returns `null`
 * when called outside a `ResponsiveHeader`.
 */
export function useHeaderRetractionLockContext(): HeaderRetractionLockContextValue | null {
  return use(HeaderRetractionLockContext)
}

/**
 * Acquires a re-entrant **Retraction Lock** on the enclosing `ResponsiveHeader`
 * while `active` is `true`, releasing it automatically when `active` becomes
 * `false` or the component unmounts. Degrades to a safe no-op outside a header.
 */
export function useHeaderRetractionLock(active: boolean): void {
  const context = use(HeaderRetractionLockContext)
  const acquire = context?.acquire

  useEffect(() => {
    if (!active || !acquire) {
      return
    }
    return acquire()
  }, [active, acquire])
}
