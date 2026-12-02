"use client"

import { useCallback, type RefObject } from "react"

import { normalizeSurfaceKind, type SurfaceKind } from "@/lib/responsive-engine"

export type PickerSurfaceKind = SurfaceKind

export type PickerInteractionType = "mouse" | "touch" | "pen" | "keyboard" | ""

export type PickerInitialFocusFn = (
  interactionType: PickerInteractionType,
) => boolean | HTMLElement | null | void

export type PickerInitialFocusTarget =
  RefObject<HTMLElement | null> | (() => HTMLElement | null)

/**
 * Normalizes any resolved Surface name (including concrete Native Surface
 * literals such as `"popover"`, `"dialog"`, `"combobox"`, `"select"`, or
 * `"bar"`) into the 3-way picker surface kind (`"native" | "drawer" | "sheet"`).
 */
export function normalizePickerSurface(surface: string): PickerSurfaceKind {
  return normalizeSurfaceKind(surface)
}

function resolveTouchSafeInitialFocus(
  targetRef: PickerInitialFocusTarget,
  popupRef: RefObject<HTMLElement | null>,
  interactionType: PickerInteractionType,
): HTMLElement | null {
  if (interactionType === "touch") {
    return popupRef.current
  }
  const target =
    typeof targetRef === "function" ? targetRef() : targetRef.current
  return target ?? popupRef.current
}

/**
 * Unified touch-safe `initialFocus` factory for Base UI overlay popups:
 * - On `interactionType === "touch"`, focuses `popupRef` so mobile browsers do
 *   not automatically open the software keyboard before the user scans options.
 * - On keyboard, mouse, pen, or programmatic open (`""`), focuses `targetRef`
 *   (or falls back to `popupRef` when `targetRef` resolves to `null`).
 */
export function createTouchSafeInitialFocus(
  targetRef: PickerInitialFocusTarget,
  popupRef: RefObject<HTMLElement | null>,
): PickerInitialFocusFn {
  return (interactionType) =>
    resolveTouchSafeInitialFocus(targetRef, popupRef, interactionType)
}

/**
 * React hook wrapper around `createTouchSafeInitialFocus` that returns a
 * referentially stable `initialFocus` callback without reading refs during render.
 */
export function useTouchSafeInitialFocus(
  targetRef: PickerInitialFocusTarget,
  popupRef: RefObject<HTMLElement | null>,
): PickerInitialFocusFn {
  return useCallback(
    (interactionType: PickerInteractionType) =>
      resolveTouchSafeInitialFocus(targetRef, popupRef, interactionType),
    [popupRef, targetRef],
  )
}

export function hasLabelProp(
  value: unknown,
): value is { readonly label: unknown } {
  return (
    typeof value === "object" &&
    value !== null &&
    "label" in value &&
    value.label != null
  )
}

export function hasValueProp(
  value: unknown,
): value is { readonly value: unknown } {
  return typeof value === "object" && value !== null && "value" in value
}

export function isLabeledItemGroup<TItem = unknown>(
  entry: unknown,
): entry is { readonly items: readonly TItem[] } {
  return (
    typeof entry === "object" &&
    entry !== null &&
    "items" in entry &&
    Array.isArray(entry.items)
  )
}

export function flattenLabeledItems<TItem>(
  data: readonly (TItem | { readonly items: readonly TItem[] })[],
): readonly TItem[] {
  if (data.length === 0 || !isLabeledItemGroup<TItem>(data[0])) {
    return data as readonly TItem[]
  }
  const flattened: TItem[] = []
  for (const group of data) {
    if (isLabeledItemGroup<TItem>(group)) {
      for (const item of group.items) {
        flattened.push(item)
      }
    }
  }
  return flattened
}
