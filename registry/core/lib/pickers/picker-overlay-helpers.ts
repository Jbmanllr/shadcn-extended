"use client"

import { useState } from "react"

import {
  areResponsiveInputsEqual,
  cloneAndFreezeResponsiveInput,
  type Breakpoint,
  type ResponsiveOverlayInput,
} from "@/lib/responsive-engine"

/**
 * Structurally stabilizes a `responsive` Breakpoint-to-Surface input across
 * parent re-renders using `ResponsiveEngine` equality and freeze helpers
 * without `JSON.stringify` / `JSON.parse`.
 */
export function useStabilizedResponsiveInput<
  S extends string,
  TBreakpoint extends string = Breakpoint,
>(
  responsive: ResponsiveOverlayInput<S, TBreakpoint> | undefined,
): ResponsiveOverlayInput<S, TBreakpoint> | undefined {
  const [stabilized, setStabilized] = useState<
    ResponsiveOverlayInput<S, TBreakpoint> | undefined
  >(() => cloneAndFreezeResponsiveInput(responsive))

  if (!areResponsiveInputsEqual(stabilized, responsive)) {
    const next = cloneAndFreezeResponsiveInput(responsive)
    setStabilized(next)
    return next
  }

  return stabilized
}

/**
 * Shallowly compares two overlay option records (`drawerProps` / `sheetProps`),
 * verifying key-list length, key order, and single-level array element equality
 * so in-place mutations and key reorderings are never skipped.
 */
export function areOverlayOptionsEqual<T extends object>(
  a: T | undefined,
  b: T | undefined,
): boolean {
  if (a === undefined && b === undefined) {
    return true
  }
  if (a === undefined || b === undefined) {
    return false
  }
  if (a === b && Object.isFrozen(b)) {
    return true
  }
  const keysA = Object.keys(a)
  const keysB = Object.keys(b)
  if (keysA.length !== keysB.length) {
    return false
  }
  const recA = a as Record<string, unknown>
  const recB = b as Record<string, unknown>
  for (let i = 0; i < keysA.length; i += 1) {
    const key = keysA[i]!
    if (key !== keysB[i]) {
      return false
    }
    const valA = recA[key]
    const valB = recB[key]
    if (Object.is(valA, valB)) {
      continue
    }
    if (Array.isArray(valA) && Array.isArray(valB)) {
      if (valA.length !== valB.length) {
        return false
      }
      for (let j = 0; j < valA.length; j += 1) {
        if (!Object.is(valA[j], valB[j])) {
          return false
        }
      }
      continue
    }
    return false
  }
  return true
}

function cloneAndFreezeOverlayOptions<T extends object>(
  options: T | undefined,
): T | undefined {
  if (options === undefined) {
    return undefined
  }
  const copy: Record<string, unknown> = {}
  for (const key of Object.keys(options)) {
    const value = (options as Record<string, unknown>)[key]
    copy[key] = Array.isArray(value) ? Object.freeze([...value]) : value
  }
  return Object.freeze(copy) as T
}

/**
 * Structurally stabilizes inline `drawerProps` / `sheetProps` option objects
 * across parent re-renders without `JSON.stringify` / `JSON.parse`.
 */
export function useStabilizedOverlayOptions<T extends object>(
  options: T | undefined,
): T | undefined {
  const [stabilized, setStabilized] = useState<T | undefined>(() =>
    cloneAndFreezeOverlayOptions(options),
  )

  if (!areOverlayOptionsEqual(stabilized, options)) {
    const next = cloneAndFreezeOverlayOptions(options)
    setStabilized(next)
    return next
  }

  return stabilized
}

/**
 * Returns prioritized focus-target selectors for **Time Views** (`Input`,
 * `Columns`, `List`, `Slots`) scoped to `slotPrefix`.
 */
export function getTimeViewFocusSelectors(
  slotPrefix: string,
  includeInput = true,
): readonly string[] {
  const selectors = [
    `[data-slot="${slotPrefix}-column-list"] [role="option"][tabindex="0"]`,
    `[data-slot="${slotPrefix}-list"] [role="option"][tabindex="0"]`,
    `[data-slot="${slotPrefix}-slots"] [data-slot="${slotPrefix}-slot"][tabindex="0"]`,
    `[data-slot="${slotPrefix}-column-list"][tabindex="0"]`,
    `[data-slot="${slotPrefix}-list"][tabindex="0"]`,
  ]
  if (includeInput) {
    selectors.unshift(`[data-slot="${slotPrefix}-input"] input:not(:disabled)`)
  }
  return selectors
}

/**
 * Builds a popup initial-focus resolver for **Time Views**, optionally scoping
 * lookup to the active `PickerTabs` panel first.
 */
export function createTimeViewInitialFocusTarget(
  slotPrefix: string,
  options?: {
    readonly includeInput?: boolean | undefined
    readonly resolveInTabs?:
      | ((container: ParentNode, selector?: string) => HTMLElement | null)
      | undefined
  },
): (popup: HTMLDivElement | null) => HTMLElement | null {
  const combinedSelector = getTimeViewFocusSelectors(
    slotPrefix,
    options?.includeInput ?? true,
  ).join(", ")
  const resolveInTabs = options?.resolveInTabs

  return (popup) => {
    if (popup === null) {
      return null
    }
    if (resolveInTabs !== undefined) {
      return (
        resolveInTabs(popup, combinedSelector) ??
        resolveInTabs(popup) ??
        popup.querySelector<HTMLElement>(combinedSelector)
      )
    }
    return popup.querySelector<HTMLElement>(combinedSelector)
  }
}
