"use client"

import { useEffect, useLayoutEffect, useRef, useState } from "react"

import {
  createNavIndicatorController,
  DEFAULT_NAV_INDICATOR_ACTIVE_SELECTOR,
  DEFAULT_NAV_INDICATOR_ITEM_SELECTOR,
  IDLE_NAV_INDICATOR_STATE,
  NAV_INDICATOR_ELEMENT_CLASS,
  NAV_INDICATOR_PSEUDO_CLASS,
  NAV_INDICATOR_TRIGGER_RESET_CLASS,
  type NavIndicatorActivePolicy,
  type NavIndicatorController,
  type NavIndicatorReason,
  type NavIndicatorRect,
  type NavIndicatorState,
  type NavIndicatorStore,
  type NavIndicatorSyncOptions,
} from "@/lib/nav-indicator-engine"

export {
  DEFAULT_NAV_INDICATOR_ACTIVE_SELECTOR,
  DEFAULT_NAV_INDICATOR_ITEM_SELECTOR,
  IDLE_NAV_INDICATOR_STATE,
  NAV_INDICATOR_ELEMENT_CLASS,
  NAV_INDICATOR_PSEUDO_CLASS,
  NAV_INDICATOR_TRIGGER_RESET_CLASS,
  type NavIndicatorActivePolicy,
  type NavIndicatorReason,
  type NavIndicatorRect,
  type NavIndicatorState,
  type NavIndicatorStore,
  type NavIndicatorSyncOptions,
}

export interface NavIndicatorElementRef {
  readonly current: HTMLElement | null
}

export interface UseNavIndicatorOptions {
  /** Ref to the navigation list element containing the interactive items (e.g. `<ul>`). */
  readonly listRef: NavIndicatorElementRef
  /**
   * Optional ref to the positioning/measurement reference container (e.g. `<nav>`
   * when rendering a custom `<ResponsiveHeaderNavIndicator>` outside `<ul>`).
   * Defaults to `listRef`.
   */
  readonly measureContainerRef?: NavIndicatorElementRef | undefined
  /** Enables or disables the Nav Indicator engine. Defaults to `true`. */
  readonly enabled?: boolean | undefined
  /**
   * CSS selector matching interactive top-level navigation items inside `listRef`.
   * Defaults to `DEFAULT_NAV_INDICATOR_ITEM_SELECTOR`.
   */
  readonly itemSelector?: string | undefined
  /**
   * CSS selector matching active navigation items inside `listRef`.
   * Defaults to `DEFAULT_NAV_INDICATOR_ACTIVE_SELECTOR`.
   */
  readonly activeSelector?: string | undefined
  /**
   * Controls how the Nav Indicator interacts with active items:
   * - `"separate"` (default): transient hover/focus/popup indicator; active items keep independent styling.
   * - `"rest"`: indicator rests on the active item on mount and returns to it on leave.
   * - `"none"`: indicator ignores active items.
   */
  readonly activePolicy?: NavIndicatorActivePolicy | undefined
  /**
   * Optional key (e.g. current pathname, route, or menu value) that triggers
   * a re-sync when it changes without tearing down observers.
   */
  readonly syncKey?: unknown
  /**
   * Optional ref-stabilized imperative callback invoked on every state change
   * without triggering React re-renders.
   */
  readonly onIndicatorChange?: ((state: NavIndicatorState) => void) | undefined
  /**
   * Whether to write `--nav-indicator-*` CSS custom properties and
   * `data-indicator-visible` / `data-indicator-instant` attributes onto the
   * measurement container. Defaults to `true`.
   */
  readonly writeCssVars?: boolean | undefined
}

export interface UseNavIndicatorReturn extends NavIndicatorStore {
  /** Re-evaluates the current target and re-measures geometry on demand. */
  readonly sync: (options?: NavIndicatorSyncOptions) => void
  /** Explicitly hides the indicator while holding its last measured coordinates during fade-out. */
  readonly hide: () => void
  /** `useSyncExternalStore`-compatible store object for custom renderers. */
  readonly store: NavIndicatorStore
}

interface NavIndicatorStoreFacade {
  readonly publicHandle: UseNavIndicatorReturn
  readonly attach: (controller: NavIndicatorController) => void
  readonly detach: (expectedController?: NavIndicatorController) => boolean
  readonly sync: (options?: NavIndicatorSyncOptions) => void
}

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect

function getIdleServerSnapshot(): NavIndicatorState {
  return IDLE_NAV_INDICATOR_STATE
}

function createNavIndicatorStoreFacade(): NavIndicatorStoreFacade {
  const listeners = new Set<() => void>()
  let activeController: NavIndicatorController | null = null
  let unsubscribeController: (() => void) | null = null

  function notifyListeners(): void {
    for (const listener of [...listeners]) {
      if (listeners.has(listener)) {
        listener()
      }
    }
  }

  function subscribe(listener: () => void): () => void {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }

  function getSnapshot(): NavIndicatorState {
    return activeController?.getSnapshot() ?? IDLE_NAV_INDICATOR_STATE
  }

  function sync(options?: NavIndicatorSyncOptions): void {
    activeController?.sync(options)
  }

  function hide(): void {
    activeController?.hide()
  }

  const store: NavIndicatorStore = Object.freeze({
    subscribe,
    getSnapshot,
    getServerSnapshot: getIdleServerSnapshot,
  })

  const publicHandle: UseNavIndicatorReturn = Object.freeze({
    sync,
    hide,
    store,
    subscribe,
    getSnapshot,
    getServerSnapshot: getIdleServerSnapshot,
  })

  return {
    publicHandle,
    attach(controller: NavIndicatorController): void {
      const previousSnapshot = getSnapshot()
      if (unsubscribeController !== null) {
        unsubscribeController()
        unsubscribeController = null
      }
      if (activeController !== null && activeController !== controller) {
        activeController.destroy()
      }
      activeController = controller
      unsubscribeController = controller.subscribe(notifyListeners)
      if (controller.getSnapshot() !== previousSnapshot) {
        notifyListeners()
      }
    },
    detach(expectedController?: NavIndicatorController): boolean {
      if (
        expectedController !== undefined &&
        activeController !== expectedController
      ) {
        expectedController.destroy()
        return false
      }
      const previousSnapshot = getSnapshot()
      const wasVisible = previousSnapshot.visible
      if (unsubscribeController !== null) {
        unsubscribeController()
        unsubscribeController = null
      }
      if (activeController !== null) {
        activeController.destroy()
        activeController = null
      }
      if (previousSnapshot !== IDLE_NAV_INDICATOR_STATE) {
        notifyListeners()
      }
      return wasVisible
    },
    sync,
  }
}

/**
 * Standalone, zero-dependency native CSS/DOM Nav Indicator hook.
 *
 * Drives `--nav-indicator-x`, `--nav-indicator-y`, `--nav-indicator-w`,
 * `--nav-indicator-h`, `data-indicator-visible`, and `data-indicator-instant`
 * directly on the DOM with zero React re-renders in default `::before` mode,
 * while exposing `useSyncExternalStore` primitives (`store`, `subscribe`,
 * `getSnapshot`, `getServerSnapshot`) and ref-stabilized `onIndicatorChange`
 * for custom renderers.
 */
export function useNavIndicator(
  options: UseNavIndicatorOptions,
): UseNavIndicatorReturn {
  const {
    listRef,
    measureContainerRef,
    enabled = true,
    itemSelector,
    activeSelector,
    activePolicy = "separate",
    syncKey,
    onIndicatorChange,
    writeCssVars = true,
  } = options

  const [facade] = useState(createNavIndicatorStoreFacade)
  const onIndicatorChangeRef = useRef(onIndicatorChange)
  const attachmentRef = useRef<{
    readonly listElement: HTMLElement | null
    readonly measureContainer: HTMLElement | null
    readonly itemSelector: string | undefined
    readonly activeSelector: string | undefined
    readonly activePolicy: NavIndicatorActivePolicy
    readonly writeCssVars: boolean
    readonly controller: NavIndicatorController | null
  }>({
    listElement: null,
    measureContainer: null,
    itemSelector: undefined,
    activeSelector: undefined,
    activePolicy: "separate",
    writeCssVars: true,
    controller: null,
  })

  useIsomorphicLayoutEffect(() => {
    onIndicatorChangeRef.current = onIndicatorChange

    const prev = attachmentRef.current
    if (!enabled) {
      if (prev.controller !== null) {
        const wasVisible = facade.detach(prev.controller)
        attachmentRef.current = {
          ...prev,
          listElement: null,
          measureContainer: null,
          controller: null,
        }
        if (wasVisible) {
          onIndicatorChangeRef.current?.(IDLE_NAV_INDICATOR_STATE)
        }
      }
      return
    }

    const listElement = listRef.current
    const measureContainer = measureContainerRef?.current ?? null

    if (listElement === null) {
      if (prev.controller !== null) {
        const wasVisible = facade.detach(prev.controller)
        attachmentRef.current = {
          ...prev,
          listElement: null,
          measureContainer: null,
          controller: null,
        }
        if (wasVisible) {
          onIndicatorChangeRef.current?.(IDLE_NAV_INDICATOR_STATE)
        }
      }
      return
    }

    if (
      prev.controller !== null &&
      prev.listElement === listElement &&
      prev.measureContainer === measureContainer &&
      prev.itemSelector === itemSelector &&
      prev.activeSelector === activeSelector &&
      prev.activePolicy === activePolicy &&
      prev.writeCssVars === writeCssVars
    ) {
      return
    }

    if (prev.controller !== null) {
      facade.detach(prev.controller)
    }

    const controller = createNavIndicatorController({
      listElement,
      measureContainer,
      itemSelector,
      activeSelector,
      activePolicy,
      writeCssVars,
      onIndicatorChange: (nextState) => {
        onIndicatorChangeRef.current?.(nextState)
      },
    })

    facade.attach(controller)
    attachmentRef.current = {
      listElement,
      measureContainer,
      itemSelector,
      activeSelector,
      activePolicy,
      writeCssVars,
      controller,
    }
  })

  useIsomorphicLayoutEffect(() => {
    return () => {
      const active = attachmentRef.current.controller
      if (active !== null) {
        facade.detach(active)
        attachmentRef.current = {
          ...attachmentRef.current,
          listElement: null,
          measureContainer: null,
          controller: null,
        }
      }
    }
  }, [facade])

  const hasMountedSyncKeyRef = useRef(false)
  const prevSyncKeyRef = useRef(syncKey)

  useIsomorphicLayoutEffect(() => {
    if (!hasMountedSyncKeyRef.current) {
      hasMountedSyncKeyRef.current = true
      prevSyncKeyRef.current = syncKey
      return
    }
    if (Object.is(prevSyncKeyRef.current, syncKey)) {
      return
    }
    prevSyncKeyRef.current = syncKey
    if (enabled) {
      facade.sync()
    }
  }, [enabled, facade, syncKey])

  return facade.publicHandle
}
