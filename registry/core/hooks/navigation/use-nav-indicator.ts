"use client"

import { useEffect, useLayoutEffect, useState } from "react"

import {
  createNavIndicatorController,
  DEFAULT_NAV_INDICATOR_ACTIVE_SELECTOR,
  DEFAULT_NAV_INDICATOR_ITEM_SELECTOR,
  IDLE_NAV_INDICATOR_STATE,
  type NavIndicatorActivePolicy,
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
   * when rendering a custom `<NavbarIndicator>` outside `<ul>`).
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

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect

function createNavIndicatorHookState() {
  const controller = createNavIndicatorController()
  const store: NavIndicatorStore = Object.freeze({
    subscribe: controller.subscribe,
    getSnapshot: controller.getSnapshot,
    getServerSnapshot: controller.getServerSnapshot,
  })
  const handle: UseNavIndicatorReturn = Object.freeze({
    sync: controller.remeasure,
    hide: controller.hide,
    store,
    subscribe: controller.subscribe,
    getSnapshot: controller.getSnapshot,
    getServerSnapshot: controller.getServerSnapshot,
  })
  return { controller, handle }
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

  const [{ controller, handle }] = useState(createNavIndicatorHookState)

  useIsomorphicLayoutEffect(() => {
    controller.sync({
      enabled,
      listElement: listRef.current,
      measureContainer: measureContainerRef?.current ?? null,
      itemSelector,
      activeSelector,
      activePolicy,
      syncKey,
      writeCssVars,
      onIndicatorChange,
    })
  })

  useIsomorphicLayoutEffect(() => {
    return () => {
      controller.dispose()
    }
  }, [controller])

  return handle
}
