"use client"

import type { ComponentProps, ReactNode } from "react"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { cn } from "cn"

import { DrawerContent } from "@/components/ui/drawer"
import type { EdgeDirection } from "@/lib/runtime-primitives"

/** Render context passed to function-form `children` on `<DrawerKeyboardShell>`. */
export interface DrawerKeyboardShellRenderProps {
  /** Active **Drawer** **Edge Direction** (`"bottom"`, `"top"`, `"left"`, or `"right"`). */
  readonly edge: EdgeDirection
  /** Active presentation **Surface** (`"drawer"`). */
  readonly surface: "drawer"
}

/** Props for `<DrawerKeyboardShell>`. */
export interface DrawerKeyboardShellProps extends Omit<
  DrawerPrimitive.Popup.Props,
  "className" | "children"
> {
  /**
   * Viewport **Edge Direction** the enclosing stock `<Drawer>` is anchored to.
   * When omitted, inset gating tracks stock `<Drawer>`'s `data-swipe-direction`
   * attribute automatically and defaults function-children `edge` to `"bottom"`.
   */
  readonly edge?: EdgeDirection | undefined
  /** Class name applied to the outer stock `<DrawerContent>` popup. */
  readonly className?: string | undefined
  /** Class name applied to the inner scrollable inset-aware container. */
  readonly innerClassName?: string | undefined
  /** `data-slot` applied to the inner scrollable container. @default "drawer-keyboard-shell-inner" */
  readonly innerDataSlot?: string | undefined
  /**
   * Static element/node children or function children `(ctx) => ReactNode`
   * rendered inside the scrollable inset-aware container.
   */
  readonly children?:
    ReactNode | ((ctx: DrawerKeyboardShellRenderProps) => ReactNode) | undefined
}

/** Props for `<DrawerKeyboardShellBody>`. */
export type DrawerKeyboardShellBodyProps = ComponentProps<"div">

const DRAWER_REDUCED_MOTION_CLASS =
  "motion-reduce:animate-none motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none motion-reduce:transition-none motion-reduce:duration-0 motion-reduce:data-ending-style:duration-0"

// overflow-y-auto: unstructured shell fallback; horizontal clearance is supplied by DrawerKeyboardShellBody, DrawerHeader/DrawerFooter, or caller innerClassName
const DRAWER_KEYBOARD_SHELL_INNER_CLASS =
  "flex min-h-0 flex-1 flex-col [&:not(:has([data-responsive-overlay-body]))]:overflow-y-auto [&:not(:has([data-responsive-overlay-body]))]:overscroll-contain"

const DRAWER_KEYBOARD_SHELL_INSET_CLASS =
  "[--responsive-overlay-default-bottom-inset:0px] group-data-[swipe-direction=down]/drawer-popup:[--responsive-overlay-default-bottom-inset:max(env(safe-area-inset-bottom,0px),var(--drawer-keyboard-inset,0px))] group-data-[swipe-direction=left]/drawer-popup:[--responsive-overlay-default-bottom-inset:env(safe-area-inset-bottom,0px)] group-data-[swipe-direction=right]/drawer-popup:[--responsive-overlay-default-bottom-inset:env(safe-area-inset-bottom,0px)] group-data-[swipe-direction=up]/drawer-popup:[--responsive-overlay-default-bottom-inset:0px] data-[edge=bottom]:[--responsive-overlay-default-bottom-inset:max(env(safe-area-inset-bottom,0px),var(--drawer-keyboard-inset,0px))] data-[edge=left]:[--responsive-overlay-default-bottom-inset:env(safe-area-inset-bottom,0px)] data-[edge=right]:[--responsive-overlay-default-bottom-inset:env(safe-area-inset-bottom,0px)] data-[edge=top]:[--responsive-overlay-default-bottom-inset:0px] [--responsive-overlay-resolved-bottom-inset:var(--responsive-overlay-bottom-inset,var(--responsive-overlay-default-bottom-inset,0px))] [:where(&)]:pb-(--responsive-overlay-unstructured-pb,var(--responsive-overlay-resolved-bottom-inset))"

/**
 * Additive stock-composition **Drawer** shell wrapping unmodified
 * `@/components/ui/drawer` `<DrawerContent>` inside
 * `<Drawer.VirtualKeyboardProvider>` across all four **Edge Directions**.
 *
 * Applies scrollable virtual-keyboard and safe-area clearance
 * (`max(env(safe-area-inset-bottom), var(--drawer-keyboard-inset))`) on bottom
 * **Drawers**, safe-area-only clearance on lateral edges, and zero double-padding
 * when hosting `[data-responsive-picker-frame]`.
 */
function DrawerKeyboardShell({
  edge,
  className,
  innerClassName,
  innerDataSlot = "drawer-keyboard-shell-inner",
  children,
  ...props
}: DrawerKeyboardShellProps) {
  const resolvedEdge: EdgeDirection = edge ?? "bottom"
  const resolvedChildren =
    typeof children === "function"
      ? children({ edge: resolvedEdge, surface: "drawer" })
      : children

  return (
    <DrawerPrimitive.VirtualKeyboardProvider>
      <DrawerContent
        data-surface="drawer"
        data-edge={edge}
        className={cn(
          DRAWER_REDUCED_MOTION_CLASS,
          "[&>[data-slot=drawer-swipe-handle]]:after:bg-muted-foreground/25",
          "data-[swipe-direction=down]:data-snap-points:pb-[max(0px,calc(var(--drawer-snap-point-offset,0px)+var(--drawer-swipe-movement-y,0px)))]",
          "data-[swipe-direction=up]:data-snap-points:pt-[max(0px,calc(-1*var(--drawer-snap-point-offset,0px)-var(--drawer-swipe-movement-y,0px)))]",
          className,
        )}
        {...props}
      >
        <div
          data-slot={innerDataSlot}
          data-surface="drawer"
          data-edge={edge}
          className={cn(
            DRAWER_KEYBOARD_SHELL_INNER_CLASS,
            DRAWER_KEYBOARD_SHELL_INSET_CLASS,
            "[&:has([data-responsive-picker-frame])]:[--responsive-overlay-bottom-inset:0px]",
            innerClassName,
          )}
        >
          {resolvedChildren}
        </div>
      </DrawerContent>
    </DrawerPrimitive.VirtualKeyboardProvider>
  )
}

/**
 * Optional dedicated scrollable body slot inside `<DrawerKeyboardShell>`,
 * keeping `<DrawerHeader>` and `<DrawerFooter>` pinned while providing
 * focus-ring-safe horizontal clearance (`px-4 py-4`).
 */
function DrawerKeyboardShellBody({
  className,
  ...props
}: DrawerKeyboardShellBodyProps) {
  return (
    <div
      data-slot="drawer-keyboard-shell-body"
      data-responsive-overlay-body=""
      className={cn(
        "min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4",
        className,
      )}
      {...props}
    />
  )
}

export { DrawerKeyboardShell, DrawerKeyboardShellBody }
