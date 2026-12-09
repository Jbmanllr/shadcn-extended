"use client"

import { useCallback, type RefObject } from "react"

import type { SurfaceKind } from "@/lib/responsive-engine"

export type PickerSurfaceKind = SurfaceKind

export type PickerInteractionType = "mouse" | "touch" | "pen" | "keyboard" | ""

export type PickerInitialFocusFn = (
  interactionType: PickerInteractionType,
) => boolean | HTMLElement | null | void

export type PickerInitialFocusTarget =
  RefObject<HTMLElement | null> | (() => HTMLElement | null)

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
 * Focuses `popupRef` on touch open so mobile browsers do not auto-open the
 * software keyboard before the user scans options; focuses `targetRef` otherwise.
 */
export function createTouchSafeInitialFocus(
  targetRef: PickerInitialFocusTarget,
  popupRef: RefObject<HTMLElement | null>,
): PickerInitialFocusFn {
  return (interactionType) =>
    resolveTouchSafeInitialFocus(targetRef, popupRef, interactionType)
}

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
