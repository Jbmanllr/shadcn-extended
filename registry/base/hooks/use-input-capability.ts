"use client"

import { use, useSyncExternalStore } from "react"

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

  const getSnapshot = (): boolean => {
    if (inputCapability !== undefined) {
      return inputCapability === matchCapability
    }
    return getMediaQuerySnapshot(query, ssrInputCapability === matchCapability)
  }

  const getServerSnapshot = (): boolean =>
    (inputCapability ?? ssrInputCapability) === matchCapability

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}

/**
 * Observes the primary pointing device's Input Capability (`"fine"` vs `"coarse"`)
 * via `(hover: hover) and (pointer: fine)`.
 * Honors `ResponsiveProvider` `inputCapability` overrides and `ssrInputCapability` during SSR.
 */
export function useInputCapability(): InputCapability {
  return useBooleanMediaQuery(FINE_POINTER_QUERY, subscribeFinePointer, "fine")
    ? "fine"
    : "coarse"
}

/**
 * Reports whether any available pointing device is coarse (`(any-pointer: coarse)`).
 * Honors `ResponsiveProvider` `inputCapability` overrides and `ssrInputCapability` during SSR.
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
 * Honors `ResponsiveProvider` `inputCapability` overrides and `ssrInputCapability` during SSR.
 */
export function useHasAnyHover(): boolean {
  return useBooleanMediaQuery(ANY_HOVER_QUERY, subscribeAnyHover, "fine")
}
