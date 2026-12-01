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

/**
 * Observes the primary pointing device's Input Capability (`"fine"` vs `"coarse"`)
 * via `(hover: hover) and (pointer: fine)`.
 * Honors `ResponsiveProvider` `inputCapability` overrides and `ssrInputCapability` during SSR.
 */
export function useInputCapability(): InputCapability {
  const { inputCapability, ssrInputCapability } = use(InputCapabilityContext)

  const subscribe =
    inputCapability !== undefined ? subscribeNoop : subscribeFinePointer

  const getSnapshot = (): InputCapability => {
    if (inputCapability !== undefined) {
      return inputCapability
    }
    return getMediaQuerySnapshot(
      FINE_POINTER_QUERY,
      ssrInputCapability === "fine",
    )
      ? "fine"
      : "coarse"
  }

  const getServerSnapshot = (): InputCapability =>
    inputCapability ?? ssrInputCapability

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}

/**
 * Reports whether any available pointing device is coarse (`(any-pointer: coarse)`).
 * Honors `ResponsiveProvider` `inputCapability` overrides and `ssrInputCapability` during SSR.
 */
export function useHasCoarsePointer(): boolean {
  const { inputCapability, ssrInputCapability } = use(InputCapabilityContext)

  const subscribe =
    inputCapability !== undefined ? subscribeNoop : subscribeAnyCoarsePointer

  const getSnapshot = (): boolean => {
    if (inputCapability !== undefined) {
      return inputCapability === "coarse"
    }
    return getMediaQuerySnapshot(
      ANY_COARSE_POINTER_QUERY,
      ssrInputCapability === "coarse",
    )
  }

  const getServerSnapshot = (): boolean =>
    (inputCapability ?? ssrInputCapability) === "coarse"

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}

/**
 * Reports whether any available pointing device supports hover (`(any-hover: hover)`).
 * Honors `ResponsiveProvider` `inputCapability` overrides and `ssrInputCapability` during SSR.
 */
export function useHasAnyHover(): boolean {
  const { inputCapability, ssrInputCapability } = use(InputCapabilityContext)

  const subscribe =
    inputCapability !== undefined ? subscribeNoop : subscribeAnyHover

  const getSnapshot = (): boolean => {
    if (inputCapability !== undefined) {
      return inputCapability === "fine"
    }
    return getMediaQuerySnapshot(ANY_HOVER_QUERY, ssrInputCapability === "fine")
  }

  const getServerSnapshot = (): boolean =>
    (inputCapability ?? ssrInputCapability) === "fine"

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
