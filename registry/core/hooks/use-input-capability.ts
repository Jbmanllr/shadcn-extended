"use client"

import { use, useCallback, useSyncExternalStore } from "react"

import {
  InputCapabilityContext,
  type InputCapability,
} from "@/lib/input-capability-context"
import {
  getMediaQuerySnapshot,
  subscribeMediaQuery,
} from "@/lib/media-query-store"

export type { InputCapability }

const FINE_POINTER_QUERY = "(hover: hover) and (pointer: fine)"
const ANY_COARSE_POINTER_QUERY = "(any-pointer: coarse)"
const ANY_HOVER_QUERY = "(any-hover: hover)"

function noop(): void {}

function subscribeNoop(): () => void {
  return noop
}

function subscribeFinePointer(onStoreChange: () => void): () => void {
  return subscribeMediaQuery(FINE_POINTER_QUERY, onStoreChange)
}

function subscribeAnyCoarsePointer(onStoreChange: () => void): () => void {
  return subscribeMediaQuery(ANY_COARSE_POINTER_QUERY, onStoreChange)
}

function subscribeAnyHover(onStoreChange: () => void): () => void {
  return subscribeMediaQuery(ANY_HOVER_QUERY, onStoreChange)
}

function useBooleanMediaQuery(
  query: string,
  subscribeQuery: (onStoreChange: () => void) => () => void,
  matchCapability: InputCapability,
): boolean {
  const { inputCapability, ssrInputCapability } = use(InputCapabilityContext)

  const subscribe =
    inputCapability !== undefined ? subscribeNoop : subscribeQuery

  const getSnapshot = useCallback((): boolean => {
    if (inputCapability !== undefined) {
      return inputCapability === matchCapability
    }
    return getMediaQuerySnapshot(query, ssrInputCapability === matchCapability)
  }, [inputCapability, matchCapability, query, ssrInputCapability])

  const getServerSnapshot = useCallback(
    (): boolean => (inputCapability ?? ssrInputCapability) === matchCapability,
    [inputCapability, matchCapability, ssrInputCapability],
  )

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}

/**
 * Observes the primary pointing device's Input Capability (`"fine"` vs `"coarse"`)
 * via `(hover: hover) and (pointer: fine)`.
 *
 * Honors `ResponsiveProvider` `inputCapability` overrides and `ssrInputCapability`
 * during SSR. Note that `inputCapability` is a single-axis provider override
 * (`"fine"` or `"coarse"`) applied uniformly across `useInputCapability`,
 * `useHasCoarsePointer`, and `useHasAnyHover` (forcing coarse/hover mutually
 * exclusive while active); without an override, live media queries on hybrid
 * devices (such as touch laptops or tablets with a mouse) evaluate each axis
 * independently.
 */
export function useInputCapability(): InputCapability {
  return useBooleanMediaQuery(FINE_POINTER_QUERY, subscribeFinePointer, "fine")
    ? "fine"
    : "coarse"
}

/**
 * Reports whether any available pointing device is coarse (`(any-pointer: coarse)`).
 *
 * Honors `ResponsiveProvider` `inputCapability` overrides and `ssrInputCapability`
 * during SSR. When `inputCapability` is explicitly set on `ResponsiveProvider`,
 * this hook resolves from that single-axis override (`true` for `"coarse"`,
 * `false` for `"fine"`) rather than modeling hybrid devices that expose both a
 * coarse touchscreen and a hover-capable fine pointer simultaneously.
 */
export function useHasCoarsePointer(): boolean {
  return useBooleanMediaQuery(
    ANY_COARSE_POINTER_QUERY,
    subscribeAnyCoarsePointer,
    "coarse",
  )
}

/**
 * Reports whether any available pointing device supports hover (`(any-hover: hover)`).
 *
 * Honors `ResponsiveProvider` `inputCapability` overrides and `ssrInputCapability`
 * during SSR. When `inputCapability` is explicitly set on `ResponsiveProvider`,
 * this hook resolves from that single-axis override (`true` for `"fine"`,
 * `false` for `"coarse"`) rather than modeling hybrid devices where both
 * `(any-pointer: coarse)` and `(any-hover: hover)` match concurrently.
 */
export function useHasAnyHover(): boolean {
  return useBooleanMediaQuery(ANY_HOVER_QUERY, subscribeAnyHover, "fine")
}
