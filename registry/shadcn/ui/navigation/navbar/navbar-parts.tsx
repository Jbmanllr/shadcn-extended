"use client"

import {
  use,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from "react"
import type { Separator as SeparatorPrimitive } from "@base-ui/react/separator"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"

import { Badge } from "@/components/ui/badge"
import {
  getNavbarOffsetTokenStyle,
  MINIMIZED_SLOT_HIDE_CLASSES,
  NAVBAR_MINIMIZABLE_PART_STATE_MAPPING,
  NavbarHideLabelInCollapsedRailContext,
  NavbarInsetScopeContext,
  NavbarLayoutScopeContext,
  NavbarMinimizedContext,
  useNavbarLayout,
  type NavbarMinimizeBehavior,
} from "@/components/ui/shadcn-extended/navbar-core"
import { Separator } from "@/components/ui/separator"
import type {
  BarBehavior,
  BarFlow,
  BarOrientation,
  BarRailMode,
} from "@/lib/bar-axis-engine"
import type { EdgeDirection } from "@/lib/responsive-config"

export type NavbarLayoutState = {
  readonly edge: EdgeDirection
  readonly orientation: BarOrientation
  readonly behavior: BarBehavior
  readonly flow: BarFlow
  readonly railMode: BarRailMode | undefined
}

const NAVBAR_LAYOUT_STATE_MAPPING = {
  edge: (value: EdgeDirection) => ({ "data-edge": value }),
  orientation: (value: BarOrientation) => ({ "data-orientation": value }),
  behavior: (value: BarBehavior) => ({ "data-behavior": value }),
  flow: (value: BarFlow) => ({ "data-flow": value }),
  railMode: (value: BarRailMode | undefined) =>
    value !== undefined ? { "data-rail-mode": value } : null,
}

export type NavbarLayoutProps = useRender.ComponentProps<
  "div",
  NavbarLayoutState
>

function getNavbarLayoutGridClass(edge: EdgeDirection, flow: BarFlow): string {
  if (flow === "overlay") {
    return "relative grid grid-cols-[minmax(0,1fr)]"
  }
  if (edge === "left") {
    return "relative grid grid-cols-[auto_minmax(0,1fr)] rtl:grid-cols-[minmax(0,1fr)_auto]"
  }
  if (edge === "right") {
    return "relative grid grid-cols-[minmax(0,1fr)_auto] rtl:grid-cols-[auto_minmax(0,1fr)]"
  }
  return "relative grid grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)]"
}

/**
 * Scroll-invariant 4-edge 0-CLS CSS Grid shell pairing `<Navbar>` and
 * `<NavbarInset>` in constant DOM order (`Navbar` then `NavbarInset`) across
 * all Breakpoints and custom scroll containers. Zero scroll re-renders.
 */
export function NavbarLayout({
  className,
  style,
  render,
  ref,
  children,
  ...props
}: NavbarLayoutProps) {
  const layout = useNavbarLayout()

  const state: NavbarLayoutState = {
    edge: layout.edge,
    orientation: layout.orientation,
    behavior: layout.behavior,
    flow: layout.flow,
    railMode: layout.railMode,
  }

  const mergedStyle: CSSProperties = {
    ...getNavbarOffsetTokenStyle(layout),
    ...style,
  }

  const element = useRender<NavbarLayoutState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    ref,
    state,
    stateAttributesMapping: NAVBAR_LAYOUT_STATE_MAPPING,
    props: {
      "data-slot": "navbar-layout",
      className: cn(
        getNavbarLayoutGridClass(layout.edge, layout.flow),
        layout.isCustomScrollContainer && "min-h-full overflow-x-clip",
        className,
      ),
      style: mergedStyle,
      ...props,
      children,
    },
  })

  return (
    <NavbarLayoutScopeContext value={true}>{element}</NavbarLayoutScopeContext>
  )
}

export type NavbarInsetState = {
  readonly edge: EdgeDirection
  readonly orientation: BarOrientation
  readonly behavior: BarBehavior
  readonly flow: BarFlow
}

const NAVBAR_INSET_STATE_MAPPING = {
  edge: (value: EdgeDirection) => ({ "data-navbar-edge": value }),
  orientation: (value: BarOrientation) => ({
    "data-navbar-orientation": value,
  }),
  behavior: (value: BarBehavior) => ({ "data-navbar-behavior": value }),
  flow: (value: BarFlow) => ({ "data-navbar-flow": value }),
}

export type NavbarInsetProps = useRender.ComponentProps<"div", NavbarInsetState>

/**
 * Scroll-invariant content wrapper paired with `<NavbarProvider>` /
 * `<NavbarLayout>`. Subscribes exclusively to `useNavbarLayout()` (zero
 * scroll re-renders), emits merged `--navbar-offset-*` tokens, reserves bottom
 * clearance (`pb-(--navbar-offset-bottom,0px)`), and applies local
 * `scroll-padding` inside custom scroll containers.
 */
export function NavbarInset({
  className,
  style,
  render,
  ref,
  ...props
}: NavbarInsetProps) {
  const layout = useNavbarLayout()

  const state: NavbarInsetState = {
    edge: layout.edge,
    orientation: layout.orientation,
    behavior: layout.behavior,
    flow: layout.flow,
  }

  const mergedStyle: CSSProperties = {
    ...getNavbarOffsetTokenStyle(layout),
    ...style,
  }

  const insetPlacementClass =
    layout.flow === "overlay"
      ? "col-start-1 row-start-1"
      : layout.flow === "inline" && layout.edge === "right"
        ? "col-start-1 row-start-1 rtl:col-start-2"
        : layout.flow === "inline" && layout.edge === "left"
          ? "col-start-2 row-start-1 rtl:col-start-1"
          : ""

  const element = useRender<NavbarInsetState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    ref,
    state,
    stateAttributesMapping: NAVBAR_INSET_STATE_MAPPING,
    props: {
      "data-slot": "navbar-inset",
      className: cn(
        "min-w-0 scroll-pt-(--navbar-offset-top,0px) scroll-pr-(--navbar-offset-right,0px) scroll-pb-(--navbar-offset-bottom,0px) scroll-pl-(--navbar-offset-left,0px) pb-(--navbar-offset-bottom,0px)",
        insetPlacementClass,
        className,
      ),
      style: mergedStyle,
      ...props,
    },
  })

  return (
    <NavbarInsetScopeContext value={true}>{element}</NavbarInsetScopeContext>
  )
}

export type NavbarBrandState = {
  readonly minimized: boolean
}

export interface NavbarBrandProps extends useRender.ComponentProps<
  "div",
  NavbarBrandState
> {
  /** Controls visibility when `<Navbar>` is minimized (`"auto"` hides, `"keep"` stays visible, `"hide"` hides). Defaults to `"auto"`. */
  readonly minimizeBehavior?: NavbarMinimizeBehavior | undefined
}

/**
 * Brand slot inside `<NavbarContent>`. Leaves typography and logo dimensions
 * untouched unless opt-in **Bar Density** is active, and honors per-slot
 * `minimizeBehavior`.
 */
export function NavbarBrand({
  minimizeBehavior = "auto",
  className,
  render,
  ref,
  ...props
}: NavbarBrandProps) {
  const minimized = use(NavbarMinimizedContext)
  const state: NavbarBrandState = { minimized }

  const element = useRender<NavbarBrandState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    ref,
    state,
    stateAttributesMapping: NAVBAR_MINIMIZABLE_PART_STATE_MAPPING,
    props: {
      "data-slot": "navbar-brand",
      "data-minimize-behavior": minimizeBehavior,
      className: cn(
        "flex shrink-0 items-center gap-(--navbar-gap,calc(var(--spacing)*2)) text-(length:--navbar-text,inherit) font-semibold group-data-[density]/navbar:[&>svg:not([class*='size-'])]:size-(--navbar-brand-height) group-data-[orientation=vertical]/navbar:min-w-0 group-data-[orientation=vertical]/navbar:max-w-full group-data-[rail-mode=collapsed]/navbar:justify-center",
        minimizeBehavior !== "keep" && MINIMIZED_SLOT_HIDE_CLASSES,
        className,
      ),
      ...props,
    },
  })

  return (
    <NavbarHideLabelInCollapsedRailContext value={true}>
      {element}
    </NavbarHideLabelInCollapsedRailContext>
  )
}

export type NavbarActionsState = {
  readonly minimized: boolean
}

export interface NavbarActionsProps extends useRender.ComponentProps<
  "div",
  NavbarActionsState
> {
  /** Controls visibility when `<Navbar>` is minimized (`"auto"` hides, `"keep"` stays visible, `"hide"` hides). Defaults to `"auto"`. */
  readonly minimizeBehavior?: NavbarMinimizeBehavior | undefined
}

/**
 * Trailing actions slot inside `<NavbarContent>`. Adapts to vertical rail
 * placement (`mt-auto flex-col`), opt-in **Bar Density** tokens, and per-slot
 * `minimizeBehavior`.
 */
export function NavbarActions({
  minimizeBehavior = "auto",
  className,
  render,
  ref,
  ...props
}: NavbarActionsProps) {
  const minimized = use(NavbarMinimizedContext)
  const state: NavbarActionsState = { minimized }

  const element = useRender<NavbarActionsState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    ref,
    state,
    stateAttributesMapping: NAVBAR_MINIMIZABLE_PART_STATE_MAPPING,
    props: {
      "data-slot": "navbar-actions",
      "data-minimize-behavior": minimizeBehavior,
      className: cn(
        "flex shrink-0 items-center gap-(--navbar-gap,calc(var(--spacing)*2)) text-(length:--navbar-text,inherit) [&_button:has(>[data-slot=navbar-badge])]:relative group-data-[orientation=vertical]/navbar:mt-auto group-data-[orientation=vertical]/navbar:min-w-0 group-data-[orientation=vertical]/navbar:max-w-full group-data-[orientation=vertical]/navbar:flex-col",
        minimizeBehavior !== "keep" && MINIMIZED_SLOT_HIDE_CLASSES,
        className,
      ),
      ...props,
    },
  })

  return (
    <NavbarHideLabelInCollapsedRailContext value={true}>
      {element}
    </NavbarHideLabelInCollapsedRailContext>
  )
}

export type NavbarBadgeState = {
  readonly dot: boolean
}

const NAVBAR_BADGE_STATE_MAPPING = {
  dot: (value: boolean) => (value ? { "data-dot": "" } : null),
}

export interface NavbarBadgeProps extends useRender.ComponentProps<
  "span",
  NavbarBadgeState
> {
  /** Stock `Badge` visual variant (`"default" | "secondary" | "destructive" | "outline" | "ghost" | "link"`). Defaults to `"default"`. */
  readonly variant?: ComponentProps<typeof Badge>["variant"] | undefined
  /** Renders a compact indicator dot without visible text content. Defaults to `false`. */
  readonly dot?: boolean | undefined
  /** Optional numeric badge count formatted against `max` (e.g. `120` -> `"99+"`). */
  readonly count?: number | undefined
  /** Maximum numeric count before displaying `"{max}+"`. Defaults to `99`. */
  readonly max?: number | undefined
  /** Optional screen-reader-only announcement text (e.g. `"3 unread messages"`). */
  readonly srLabel?: string | undefined
}

const NAVBAR_BADGE_COMPACT_POSITION_CLASSES =
  "group-data-[minimized]/navbar:absolute group-data-[minimized]/navbar:top-0.5 group-data-[minimized]/navbar:end-0.5 group-data-[minimized]/navbar:z-10 group-data-[minimized]/navbar:ms-0 group-[[data-item-display=icon]:not([data-rail-mode=expanded])]/navbar:absolute group-[[data-item-display=icon]:not([data-rail-mode=expanded])]/navbar:top-0.5 group-[[data-item-display=icon]:not([data-rail-mode=expanded])]/navbar:end-0.5 group-[[data-item-display=icon]:not([data-rail-mode=expanded])]/navbar:z-10 group-[[data-item-display=icon]:not([data-rail-mode=expanded])]/navbar:ms-0 group-[[data-item-display=stacked]:not([data-rail-mode=expanded])]/navbar:absolute group-[[data-item-display=stacked]:not([data-rail-mode=expanded])]/navbar:top-0.5 group-[[data-item-display=stacked]:not([data-rail-mode=expanded])]/navbar:end-0.5 group-[[data-item-display=stacked]:not([data-rail-mode=expanded])]/navbar:z-10 group-[[data-item-display=stacked]:not([data-rail-mode=expanded])]/navbar:ms-0"

const NAVBAR_BADGE_COUNTER_SIZE_CLASSES =
  "min-w-5 group-data-[minimized]/navbar:h-4.5 group-data-[minimized]/navbar:min-w-4.5 group-data-[minimized]/navbar:px-1 group-[[data-item-display=icon]:not([data-rail-mode=expanded])]/navbar:h-4.5 group-[[data-item-display=icon]:not([data-rail-mode=expanded])]/navbar:min-w-4.5 group-[[data-item-display=icon]:not([data-rail-mode=expanded])]/navbar:px-1 group-[[data-item-display=stacked]:not([data-rail-mode=expanded])]/navbar:h-4.5 group-[[data-item-display=stacked]:not([data-rail-mode=expanded])]/navbar:min-w-4.5 group-[[data-item-display=stacked]:not([data-rail-mode=expanded])]/navbar:px-1"

const NAVBAR_BADGE_DOT_VARIANT_CLASSES: Readonly<
  Record<NonNullable<ComponentProps<typeof Badge>["variant"]>, string>
> = Object.freeze({
  default: "bg-primary",
  secondary: "bg-secondary",
  destructive: "bg-destructive",
  outline: "border border-border bg-background",
  ghost: "bg-muted-foreground",
  link: "bg-primary",
})

interface NavbarDotBadgeProps extends Omit<
  NavbarBadgeProps,
  "dot" | "count" | "max" | "srLabel" | "children"
> {
  readonly state: NavbarBadgeState
  readonly resolvedAriaHidden: NavbarBadgeProps["aria-hidden"]
  readonly renderedChildren: ReactNode
}

function NavbarDotBadge({
  variant = "default",
  state,
  resolvedAriaHidden,
  renderedChildren,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  render,
  ref,
  ...props
}: NavbarDotBadgeProps) {
  return useRender<NavbarBadgeState, HTMLSpanElement>({
    defaultTagName: "span",
    render,
    ref,
    state,
    stateAttributesMapping: NAVBAR_BADGE_STATE_MAPPING,
    props: {
      "data-slot": "navbar-badge",
      ...(resolvedAriaHidden !== undefined
        ? { "aria-hidden": resolvedAriaHidden }
        : {}),
      ...(ariaLabel !== undefined ? { "aria-label": ariaLabel } : {}),
      ...(ariaLabelledBy !== undefined
        ? { "aria-labelledby": ariaLabelledBy }
        : {}),
      className: cn(
        "pointer-events-none ms-auto inline-flex size-2 min-w-0 shrink-0 items-center justify-center rounded-full p-0 select-none forced-colors:border forced-colors:border-current",
        NAVBAR_BADGE_DOT_VARIANT_CLASSES[variant ?? "default"],
        NAVBAR_BADGE_COMPACT_POSITION_CLASSES,
        className,
      ),
      ...props,
      children: renderedChildren,
    },
  })
}

function resolveNavbarBadgePresentation(params: {
  readonly dot: boolean
  readonly count: number | undefined
  readonly max: number
  readonly srLabel: string | undefined
  readonly ariaHidden: NavbarBadgeProps["aria-hidden"]
  readonly ariaLabel: string | undefined
  readonly ariaLabelledBy: string | undefined
  readonly children: ReactNode
}): {
  readonly visualContent: ReactNode
  readonly hasSrLabel: boolean
  readonly resolvedAriaHidden: NavbarBadgeProps["aria-hidden"]
  readonly ariaProps: {
    readonly "aria-hidden"?: NavbarBadgeProps["aria-hidden"]
    readonly "aria-label"?: string
    readonly "aria-labelledby"?: string
  }
} {
  const {
    dot,
    count,
    max,
    srLabel,
    ariaHidden,
    ariaLabel,
    ariaLabelledBy,
    children,
  } = params
  const formattedCount =
    count !== undefined ? (count > max ? `${max}+` : String(count)) : null
  const visualContent = dot ? null : (children ?? formattedCount)
  const hasSrLabel = srLabel !== undefined && srLabel.trim().length > 0
  const hasExplicitAriaName =
    (ariaLabel !== undefined && ariaLabel.trim().length > 0) ||
    (ariaLabelledBy !== undefined && ariaLabelledBy.trim().length > 0)
  const resolvedAriaHidden =
    ariaHidden ??
    (dot && !hasSrLabel && children === undefined && !hasExplicitAriaName
      ? true
      : undefined)

  return {
    visualContent,
    hasSrLabel,
    resolvedAriaHidden,
    ariaProps: {
      ...(resolvedAriaHidden !== undefined
        ? { "aria-hidden": resolvedAriaHidden }
        : {}),
      ...(ariaLabel !== undefined ? { "aria-label": ariaLabel } : {}),
      ...(ariaLabelledBy !== undefined
        ? { "aria-labelledby": ariaLabelledBy }
        : {}),
    },
  }
}

/**
 * Status counter or indicator dot (`<span>`, `data-slot="navbar-badge"`)
 * wrapping unmodified stock `<Badge>` for counter/text badges (inheriting host
 * preset radii and variants) while keeping compact `dot` indicators as a minimal
 * semantic `<span>`. Switches via `group/navbar` CSS between an inline trailing
 * pill (`icon-label` / `label` and `railMode="expanded"`) and a corner-anchored
 * dot/counter (`icon` / `stacked` and `data-minimized`).
 */
export function NavbarBadge({
  variant = "default",
  dot = false,
  count,
  max = 99,
  srLabel,
  "aria-hidden": ariaHiddenProp,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  render,
  ref,
  children,
  ...props
}: NavbarBadgeProps) {
  const { visualContent, hasSrLabel, resolvedAriaHidden, ariaProps } =
    resolveNavbarBadgePresentation({
      dot,
      count,
      max,
      srLabel,
      ariaHidden: ariaHiddenProp,
      ariaLabel,
      ariaLabelledBy,
      children,
    })

  const renderedChildren = hasSrLabel ? (
    <>
      {visualContent != null ? (
        <span aria-hidden="true">{visualContent}</span>
      ) : null}
      <span className="sr-only">{srLabel}</span>
    </>
  ) : (
    visualContent
  )

  const state: NavbarBadgeState = { dot }

  if (dot) {
    return (
      <NavbarDotBadge
        variant={variant}
        state={state}
        resolvedAriaHidden={resolvedAriaHidden}
        renderedChildren={renderedChildren}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        className={className}
        render={render}
        ref={ref}
        {...props}
      />
    )
  }

  const resolvedRender: ComponentProps<typeof Badge>["render"] =
    typeof render === "function"
      ? (renderProps) => render(renderProps, state)
      : render

  return (
    <Badge
      variant={variant}
      ref={ref}
      render={resolvedRender}
      data-slot="navbar-badge"
      {...ariaProps}
      className={cn(
        "pointer-events-none ms-auto leading-none tabular-nums select-none forced-colors:border forced-colors:border-current",
        NAVBAR_BADGE_COMPACT_POSITION_CLASSES,
        NAVBAR_BADGE_COUNTER_SIZE_CLASSES,
        className,
      )}
      {...props}
    >
      {renderedChildren}
    </Badge>
  )
}

export type NavbarSeparatorState = SeparatorPrimitive.State
export type NavbarSeparatorProps = ComponentProps<typeof Separator>

/**
 * Visual divider wrapping unmodified stock `<Separator>`
 * (`data-slot="navbar-separator"`). Automatically inverts its orientation from
 * `useNavbarLayout().orientation` (`vertical` centered divider in horizontal
 * bars; `horizontal` divider in vertical rails), allows explicit `orientation`
 * overrides, supports `useRender`, and hides in `data-minimized`.
 */
const NAVBAR_SEPARATOR_BASE_CLASS =
  "data-horizontal:my-1 data-vertical:mx-1 data-vertical:h-5 data-vertical:self-center group-data-[minimized]/navbar:hidden group-data-[edge=bottom]/navbar:not-supports-[interpolate-size:allow-keywords]:transition-[width,opacity,visibility,margin] group-data-[edge=bottom]/navbar:not-supports-[interpolate-size:allow-keywords]:duration-300 group-data-[edge=bottom]/navbar:not-supports-[interpolate-size:allow-keywords]:ease-out group-data-[edge=bottom]/navbar:not-supports-[interpolate-size:allow-keywords]:motion-reduce:transition-none not-supports-[interpolate-size:allow-keywords]:group-data-[minimized]/navbar:mx-0 not-supports-[interpolate-size:allow-keywords]:group-data-[minimized]/navbar:block not-supports-[interpolate-size:allow-keywords]:group-data-[minimized]/navbar:w-0 not-supports-[interpolate-size:allow-keywords]:group-data-[minimized]/navbar:opacity-0 not-supports-[interpolate-size:allow-keywords]:group-data-[minimized]/navbar:invisible"

export function NavbarSeparator({
  orientation,
  className,
  ...props
}: NavbarSeparatorProps) {
  const layout = useNavbarLayout()
  const resolvedOrientation: BarOrientation =
    orientation ??
    (layout.orientation === "horizontal" ? "vertical" : "horizontal")

  const resolvedClassName =
    typeof className === "function"
      ? // eslint-disable-next-line shadcn/require-static-classes -- preserve Base UI function-form className parity before stock Separator passes it through cn()
        className({ orientation: resolvedOrientation })
      : className

  return (
    <Separator
      data-slot="navbar-separator"
      orientation={resolvedOrientation}
      className={cn(NAVBAR_SEPARATOR_BASE_CLASS, resolvedClassName)}
      {...props}
    />
  )
}
