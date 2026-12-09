"use client"

import {
  useEffect,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
} from "react"

import {
  computeKeyboardInset,
  createVirtualKeyboardController,
  DEFAULT_VIRTUAL_KEYBOARD_CSS_VAR,
  isVirtualKeyboardEditableTarget,
  type ComputeKeyboardInsetOptions,
  type VisualViewportLike,
} from "@/lib/virtual-keyboard"

export {
  computeKeyboardInset,
  isVirtualKeyboardEditableTarget,
  type ComputeKeyboardInsetOptions,
  type VisualViewportLike,
}

export interface VirtualKeyboardElementRef {
  readonly current: HTMLElement | null
}

export interface UseVirtualKeyboardOptions {
  /** Enables or disables virtual-keyboard tracking. Defaults to `true`. */
  readonly enabled?: boolean | undefined
  /**
   * Optional DOM element ref that receives passive CSS custom property writes
   * (`cssVarName`) and the `data-keyboard-open` attribute with zero React
   * re-renders.
   */
  readonly targetRef?: VirtualKeyboardElementRef | undefined
  /**
   * CSS custom property name written on `targetRef.current`.
   * Defaults to `"--virtual-keyboard-inset"`.
   */
  readonly cssVarName?: string | undefined
  /**
   * Whether to write `cssVarName` and `data-keyboard-open` onto
   * `targetRef.current`. Defaults to `true` when `targetRef` is provided.
   */
  readonly writeCssVar?: boolean | undefined
  /**
   * Opt-in discrete React boolean subscription for `keyboardOpen`.
   * Defaults to `false` so passive consumers incur zero React re-renders.
   */
  readonly subscribeKeyboardOpen?: boolean | undefined
  /**
   * Minimum `visualViewport` inset (px) considered an open virtual keyboard
   * for `keyboardOpen`. Defaults to `120`.
   */
  readonly openThreshold?: number | undefined
  /**
   * Minimum `window.innerHeight` reduction (px) at constant `innerWidth`
   * considered an open virtual keyboard (`resizes-content` browsers).
   * Defaults to `150`.
   */
  readonly innerHeightReductionThreshold?: number | undefined
}

export interface UseVirtualKeyboardReturn {
  /**
   * Discrete virtual-keyboard visibility state. Always `false` on SSR and
   * whenever `subscribeKeyboardOpen` is `false`.
   */
  readonly keyboardOpen: boolean
}

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect

function noop(): void {}

function subscribeNoop(): () => void {
  return noop
}

function getClosedSnapshot(): boolean {
  return false
}

const KEYBOARD_CLOSED_RESULT: UseVirtualKeyboardReturn = Object.freeze({
  keyboardOpen: false,
})

const KEYBOARD_OPEN_RESULT: UseVirtualKeyboardReturn = Object.freeze({
  keyboardOpen: true,
})

/**
 * Standalone, zero-dependency virtual-keyboard tracking hook.
 *
 * Writes a configurable CSS custom property (e.g. `--action-bar-keyboard-inset`
 * or `--navbar-keyboard-inset`) and `data-keyboard-open` passively to
 * `targetRef.current` with pinch-zoom and orientation-change guards and zero
 * React re-renders by default. Pass `subscribeKeyboardOpen: true` to opt into
 * discrete `keyboardOpen` boolean transitions.
 */
export function useVirtualKeyboard(
  options?: UseVirtualKeyboardOptions,
): UseVirtualKeyboardReturn {
  const enabled = options?.enabled ?? true
  const targetRef = options?.targetRef
  const cssVarName = options?.cssVarName ?? DEFAULT_VIRTUAL_KEYBOARD_CSS_VAR
  const writeCssVar = options?.writeCssVar ?? true
  const subscribeKeyboardOpen = options?.subscribeKeyboardOpen ?? false
  const openThreshold = options?.openThreshold
  const innerHeightReductionThreshold = options?.innerHeightReductionThreshold

  const [controller] = useState(createVirtualKeyboardController)

  useIsomorphicLayoutEffect(() => {
    controller.sync({
      enabled,
      target: targetRef?.current ?? null,
      cssVarName,
      writeCssVar,
      openThreshold,
      innerHeightReductionThreshold,
    })
  })

  useIsomorphicLayoutEffect(() => {
    return () => {
      controller.dispose()
    }
  }, [controller])

  const subscribe = subscribeKeyboardOpen ? controller.subscribe : subscribeNoop
  const getSnapshot = subscribeKeyboardOpen
    ? controller.getSnapshot
    : getClosedSnapshot

  const keyboardOpen = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getClosedSnapshot,
  )

  return keyboardOpen ? KEYBOARD_OPEN_RESULT : KEYBOARD_CLOSED_RESULT
}
