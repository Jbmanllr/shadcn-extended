"use client"

import type { ComponentProps } from "react"
import { cn } from "cn"

import type { EdgeDirection } from "@/lib/responsive-engine"
import {
  createTouchSafeInitialFocus,
  flattenLabeledItems,
  hasLabelProp,
  hasValueProp,
  useTouchSafeInitialFocus,
  type PickerInitialFocusFn,
  type PickerInitialFocusTarget,
  type PickerInteractionType,
  type PickerSurfaceKind,
} from "@/lib/responsive-picker-focus"

export {
  createTouchSafeInitialFocus,
  flattenLabeledItems,
  hasLabelProp,
  hasValueProp,
  useTouchSafeInitialFocus,
  type PickerInitialFocusFn,
  type PickerInitialFocusTarget,
  type PickerInteractionType,
  type PickerSurfaceKind,
}

// overflow-y-auto: shared picker scroll body; callers or inner list items supply horizontal padding
export const PICKER_SCROLL_BODY_CLASS =
  "min-h-0 flex-1 touch-auto overflow-y-auto overscroll-contain"

export const PICKER_FOOTER_CLASS = "shrink-0"

export interface ResponsivePickerFrameProps extends ComponentProps<"div"> {
  readonly surface: PickerSurfaceKind
  readonly edge?: EdgeDirection | undefined
}

/**
 * 3-zone vertical flex frame for pickers and command palettes:
 * - Frame (`ResponsivePickerFrame`): single CSS custom-property owner of bottom safe-area and `--drawer-keyboard-inset` padding (`--picker-bottom-inset`, applied at `(0,1,0)` specificity via `pb-(--picker-bottom-inset)`) across bottom Drawers, full-height lateral Drawers, and non-top Sheets, with nested-frame deduplication so inner zones carry design padding only.
 * - Zone 1 (`ResponsivePickerHeader`): enforces 16px (`text-base`) on coarse pointers to prevent iOS Safari focus auto-zoom; place `data-base-ui-swipe-ignore` on interactive inputs/selects inside it.
 * - Zone 2 (`ResponsivePickerScrollBody`): stamps `data-responsive-overlay-body` so Tier 1 shells delegate scrolling without blocking Drawer swipe while preserving caller design padding.
 * - Zone 3 (`ResponsivePickerFooter` / `SelectionCommitFooter`): pins sticky actions below Zone 2 while preserving caller design padding and `cn()` cascade precedence.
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
      data-responsive-picker-frame=""
      data-surface={surface}
      data-edge={edge}
      className={cn(
        "group/picker-frame flex min-h-0 flex-1 flex-col overflow-hidden [--picker-bottom-inset:0px] pb-(--picker-bottom-inset)",
        "data-[surface=drawer]:data-[edge=bottom]:[--picker-bottom-inset:var(--picker-nested-bottom-inset,max(env(safe-area-inset-bottom,0px),var(--drawer-keyboard-inset,0px)))]",
        "data-[surface=drawer]:data-[edge=left]:[--picker-bottom-inset:var(--picker-nested-bottom-inset,env(safe-area-inset-bottom,0px))]",
        "data-[surface=drawer]:data-[edge=right]:[--picker-bottom-inset:var(--picker-nested-bottom-inset,env(safe-area-inset-bottom,0px))]",
        "data-[surface=sheet]:max-h-dvh data-[surface=sheet]:overflow-hidden data-[surface=sheet]:[--picker-bottom-inset:var(--picker-nested-bottom-inset,env(safe-area-inset-bottom,0px))] data-[surface=sheet]:data-[edge=top]:[--picker-bottom-inset:0px]",
        "data-[surface=drawer]:data-[edge=bottom]:[&_[data-responsive-picker-frame]]:[--picker-nested-bottom-inset:0px] data-[surface=drawer]:data-[edge=left]:[&_[data-responsive-picker-frame]]:[--picker-nested-bottom-inset:0px] data-[surface=drawer]:data-[edge=right]:[&_[data-responsive-picker-frame]]:[--picker-nested-bottom-inset:0px] data-[surface=sheet]:not-data-[edge=top]:[&_[data-responsive-picker-frame]]:[--picker-nested-bottom-inset:0px]",
        className,
      )}
      {...props}
    />
  )
}

export type ResponsivePickerHeaderProps = ComponentProps<"div">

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
