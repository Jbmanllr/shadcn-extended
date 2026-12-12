"use client"

import { createContext, use, useEffect } from "react"

export type BarPositionMethod = "fixed" | "absolute"

export type BarPopupSide = "top" | "bottom" | "left" | "right"

export type BarOrientation = "horizontal" | "vertical"

export interface BarRetractionLockControllerOptions {
  /**
   * Anchored popup positioning method recommended for overlays rendered
   * inside this navigation bar (`"fixed"` for pinned, retractable,
   * minimizable, or toggleable **Bar Behavior**, `"absolute"` for static
   * **Bar Behavior**).
   */
  readonly positionMethod?: BarPositionMethod | undefined
  /**
   * Inward popup side derived from the navigation bar's **Edge Direction**
   * (`"top"` -> `"bottom"`, `"bottom"` -> `"top"`, `"left"` -> `"right"`,
   * `"right"` -> `"left"`).
   */
  readonly popupSide?: BarPopupSide | undefined
  /**
   * Layout orientation derived from the navigation bar's **Edge Direction**
   * (`"horizontal"` for `"top"` / `"bottom"`, `"vertical"` for `"left"` /
   * `"right"`).
   */
  readonly orientation?: BarOrientation | undefined
  /**
   * Whether the enclosing navigation bar already renders a `<nav>` landmark
   * so nested menu primitives can deduplicate their root to a generic `<div>`.
   */
  readonly insideNavigationLandmark?: boolean | undefined
}

export interface BarRetractionLockController {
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
  /** Optional anchored popup positioning method associated with this navigation bar. */
  readonly positionMethod?: BarPositionMethod | undefined
  /** Optional inward popup side associated with this navigation bar. */
  readonly popupSide?: BarPopupSide | undefined
  /** Optional layout orientation associated with this navigation bar. */
  readonly orientation?: BarOrientation | undefined
  /** Optional flag indicating whether the enclosing navigation bar renders a `<nav>` landmark. */
  readonly insideNavigationLandmark?: boolean | undefined
}

export type BarRetractionLockContextValue = BarRetractionLockController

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
export function createBarRetractionLockController(
  options?: BarRetractionLockControllerOptions,
): BarRetractionLockController {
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
    const token = Symbol("bar-retraction-lock")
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

  const controller: BarRetractionLockController = {
    acquire,
    isLocked,
    subscribe,
    getSnapshot: isLocked,
    getServerSnapshot: getServerLockSnapshot,
    ...(options?.positionMethod !== undefined
      ? { positionMethod: options.positionMethod }
      : {}),
    ...(options?.popupSide !== undefined
      ? { popupSide: options.popupSide }
      : {}),
    ...(options?.orientation !== undefined
      ? { orientation: options.orientation }
      : {}),
    ...(options?.insideNavigationLandmark !== undefined
      ? { insideNavigationLandmark: options.insideNavigationLandmark }
      : {}),
  }

  return Object.freeze(controller)
}

/**
 * Zero-dependency leaf React context provided by `Navbar` so nested menus and
 * overlays can acquire a **Retraction Lock** and inherit 4-edge layout
 * metadata (`positionMethod`, `popupSide`, `orientation`, and
 * `insideNavigationLandmark`) without coupling to `navbar`.
 */
export const BarRetractionLockContext =
  createContext<BarRetractionLockContextValue | null>(null)

/**
 * Reads the enclosing `BarRetractionLockContext` value, or returns `null`
 * when called outside a navigation bar provider.
 */
export function useBarRetractionLockContext(): BarRetractionLockContextValue | null {
  return use(BarRetractionLockContext)
}

/**
 * Acquires a re-entrant **Retraction Lock** on the enclosing navigation bar
 * while `active` is `true`, releasing it automatically when `active` becomes
 * `false` or the component unmounts. Degrades to a safe no-op outside a
 * navigation bar provider. Pass an Overlay Session directly to keep its
 * lock through a swap and the final exit. A fallback can receive focus
 * when the opening trigger is removed before dismissal.
 */
export function useBarRetractionLock(
  session:
    | boolean
    | {
        readonly isSwapActive: boolean
        readonly triggerRef: { readonly current: HTMLElement | null }
      },
  fallback?: { readonly current: HTMLElement | null },
): void {
  const active = typeof session === "boolean" ? session : session.isSwapActive
  const triggerRef =
    typeof session === "boolean" ? undefined : session.triggerRef
  const context = use(BarRetractionLockContext)
  const acquire = context?.acquire

  useEffect(() => {
    if (!active || !acquire) {
      return
    }
    const release = acquire()
    const trigger = triggerRef?.current
    const target = fallback?.current
    return () => {
      release()
      if (trigger && !trigger.isConnected && target) {
        queueMicrotask(() => {
          if (
            target.isConnected &&
            target.ownerDocument.activeElement === target.ownerDocument.body
          )
            target.focus({ preventScroll: true })
        })
      }
    }
  }, [active, acquire, triggerRef, fallback])
}
