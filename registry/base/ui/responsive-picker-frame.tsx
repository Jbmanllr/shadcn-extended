"use client"

import { useCallback, type ComponentProps, type RefObject } from "react"
import { cn } from "cn"

import type { EdgeDirection } from "@/lib/responsive-engine"

export type PickerSurfaceKind = "native" | "drawer" | "sheet"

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
  if (surface === "drawer") {
    return "drawer"
  }
  if (surface === "sheet") {
    return "sheet"
  }
  return "native"
}

/**
 * Shared Tailwind class string for Zone 2 scrollable picker bodies inside
 * `ResponsivePickerFrame` (including CSS-gated bottom safe-area and
 * `--drawer-keyboard-inset` clearance when no Zone 3 footer mounts).
 * Reused by `ResponsivePickerScrollBody`, `ResponsiveComboboxList`, and
 * `ResponsiveCommandList` to avoid duplicating `:has([data-picker-zone=footer])`
 * rules.
 */
export const PICKER_SCROLL_BODY_CLASS =
  "min-h-0 flex-1 touch-auto overflow-y-auto overscroll-contain group-[[data-surface=drawer][data-edge=bottom]:not(:has([data-picker-zone=footer]))]/picker-frame:pb-[max(env(safe-area-inset-bottom,0px),var(--drawer-keyboard-inset,0px))] group-[[data-surface=sheet]:not(:has([data-picker-zone=footer]))]/picker-frame:pb-[env(safe-area-inset-bottom,0px)]"

/**
 * Shared Tailwind class string for Zone 3 sticky picker footers inside
 * `ResponsivePickerFrame` (clearing `max(env(safe-area-inset-bottom, 0px),
 * var(--drawer-keyboard-inset, 0px))` on bottom Drawers and
 * `env(safe-area-inset-bottom, 0px)` on Sheets).
 */
export const PICKER_FOOTER_CLASS =
  "shrink-0 group-[[data-surface=drawer][data-edge=bottom]]/picker-frame:pb-[max(env(safe-area-inset-bottom,0px),var(--drawer-keyboard-inset,0px))] group-data-[surface=sheet]/picker-frame:pb-[env(safe-area-inset-bottom,0px)]"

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

export interface ResponsivePickerFrameProps extends ComponentProps<"div"> {
  readonly surface: PickerSurfaceKind
  readonly edge?: EdgeDirection | undefined
}

/**
 * Shared 3-zone vertical flex frame for Tier 2 pickers and command palettes:
 * - Zone 1 (`ResponsivePickerHeader`): pinned header/search (`shrink-0`,
 *   `any-pointer-coarse:text-base` 16px on inputs/selects to prevent iOS Safari
 *   auto-zoom). Place `data-base-ui-swipe-ignore` strictly on interactive inputs
 *   and native `<select>` elements inside Zone 1.
 * - Zone 2 (`ResponsivePickerScrollBody`): scrollable option/calendar region
 *   (`min-h-0 flex-1 overflow-y-auto overscroll-contain touch-auto`), inheriting
 *   bottom clearance via CSS `:has()` only when no Zone 3 footer is mounted.
 * - Zone 3 (`ResponsivePickerFooter` / `SelectionCommitFooter`): sticky footer
 *   (`shrink-0`) clearing `max(env(safe-area-inset-bottom, 0px),
 *   var(--drawer-keyboard-inset, 0px))` on bottom Drawers inside Tier 1's
 *   unconditional `<Drawer.VirtualKeyboardProvider>` shell, and
 *   `env(safe-area-inset-bottom, 0px)` on Sheets (`max-h-dvh overflow-hidden`)
 *   with zero JS `visualViewport` polyfills.
 */
export function ResponsivePickerFrame({
  surface,
  edge,
  className,
  ...props
}: ResponsivePickerFrameProps) {
  return (
    <div
      data-slot="responsive-picker-frame"
      data-surface={surface}
      data-edge={edge}
      className={cn(
        "group/picker-frame flex min-h-0 flex-1 flex-col overflow-hidden data-[surface=sheet]:max-h-dvh data-[surface=sheet]:overflow-hidden",
        className,
      )}
      {...props}
    />
  )
}

export type ResponsivePickerHeaderProps = ComponentProps<"div">

/**
 * Zone 1 pinned header / search region inside `ResponsivePickerFrame`.
 * Enforces `16px` (`text-base`) on coarse pointers for nested `<input>` and
 * `<select>` controls to prevent iOS Safari focus auto-zoom.
 */
export function ResponsivePickerHeader({
  className,
  ...props
}: ResponsivePickerHeaderProps) {
  return (
    <div
      data-slot="responsive-picker-header"
      data-picker-zone="header"
      className={cn(
        "shrink-0 any-pointer-coarse:[&_input]:text-base any-pointer-coarse:[&_select]:text-base",
        className,
      )}
      {...props}
    />
  )
}

export type ResponsivePickerScrollBodyProps = ComponentProps<"div">

/**
 * Zone 2 scrollable picker body inside `ResponsivePickerFrame`.
 * Stamps `data-responsive-overlay-body` so Tier 1 overlay shells delegate
 * vertical scroll ownership here without blocking Drawer swipe-to-dismiss.
 * Falls back to applying bottom safe-area / `--drawer-keyboard-inset` clearance
 * via CSS `:has()` when no Zone 3 footer (`[data-picker-zone="footer"]`) mounts.
 */
export function ResponsivePickerScrollBody({
  className,
  ...props
}: ResponsivePickerScrollBodyProps) {
  return (
    <div
      data-slot="responsive-picker-scroll-body"
      data-picker-zone="body"
      data-responsive-overlay-body=""
      className={cn(PICKER_SCROLL_BODY_CLASS, className)}
      {...props}
    />
  )
}

export type ResponsivePickerFooterProps = ComponentProps<"div">

/**
 * Zone 3 sticky footer container inside `ResponsivePickerFrame`.
 * Clears `max(env(safe-area-inset-bottom, 0px), var(--drawer-keyboard-inset, 0px))`
 * on bottom Drawers and `env(safe-area-inset-bottom, 0px)` on Sheets.
 */
export function ResponsivePickerFooter({
  className,
  ...props
}: ResponsivePickerFooterProps) {
  return (
    <div
      data-slot="responsive-picker-footer"
      data-picker-zone="footer"
      className={cn(PICKER_FOOTER_CLASS, className)}
      {...props}
    />
  )
}
