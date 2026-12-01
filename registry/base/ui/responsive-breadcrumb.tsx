"use client"

import {
  Fragment,
  createContext,
  isValidElement,
  use,
  useMemo,
  type ComponentProps,
  type Key,
  type MouseEventHandler,
  type ReactNode,
} from "react"
import { cn } from "cn"

import {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import {
  ResponsiveDropdownMenu,
  ResponsiveDropdownMenuClose,
  ResponsiveDropdownMenuContent,
  ResponsiveDropdownMenuDescription,
  ResponsiveDropdownMenuFooter,
  ResponsiveDropdownMenuGroup,
  ResponsiveDropdownMenuHeader,
  ResponsiveDropdownMenuItem,
  ResponsiveDropdownMenuLabel,
  ResponsiveDropdownMenuSeparator,
  ResponsiveDropdownMenuTitle,
  ResponsiveDropdownMenuTrigger,
  type ResponsiveDropdownMenuCloseProps,
  type ResponsiveDropdownMenuContentProps,
  type ResponsiveDropdownMenuDescriptionProps,
  type ResponsiveDropdownMenuDrawerProps,
  type ResponsiveDropdownMenuFooterProps,
  type ResponsiveDropdownMenuGroupProps,
  type ResponsiveDropdownMenuHeaderProps,
  type ResponsiveDropdownMenuItemProps,
  type ResponsiveDropdownMenuLabelProps,
  type ResponsiveDropdownMenuProps,
  type ResponsiveDropdownMenuSeparatorProps,
  type ResponsiveDropdownMenuSheetProps,
  type ResponsiveDropdownMenuSurface,
  type ResponsiveDropdownMenuTitleProps,
  type ResponsiveDropdownMenuTriggerProps,
} from "@/components/ui/responsive-dropdown-menu"
import {
  useResponsiveBreadcrumbCollapse,
  type ResponsiveBreadcrumbCollapseInput,
} from "@/hooks/use-responsive-breadcrumb-collapse"
import { useResponsiveSurface } from "@/hooks/use-responsive-surface"
import type {
  Breakpoint,
  ResponsiveOverlayInput,
} from "@/lib/responsive-engine"

export type ResponsiveBreadcrumbSurface = ResponsiveDropdownMenuSurface

const DEFAULT_ELLIPSIS_LABEL = "Toggle breadcrumb menu"
const DEFAULT_MENU_LABEL = "Navigate to"

const DEFAULT_BREADCRUMB_COLLAPSE: ResponsiveBreadcrumbCollapseInput =
  Object.freeze({
    base: 2,
    sm: 3,
    lg: Infinity,
  })

interface ResponsiveBreadcrumbContextValue {
  readonly responsive?: ResponsiveOverlayInput<"dropdown", string> | undefined
}

const DEFAULT_BREADCRUMB_CONTEXT: ResponsiveBreadcrumbContextValue =
  Object.freeze({})

const ResponsiveBreadcrumbContext =
  createContext<ResponsiveBreadcrumbContextValue>(DEFAULT_BREADCRUMB_CONTEXT)

const ResponsiveBreadcrumbMenuSurfaceContext =
  createContext<ResponsiveBreadcrumbSurface | null>(null)

export interface ResponsiveBreadcrumbProps<
  TBreakpoint extends string = Breakpoint,
> extends ComponentProps<typeof Breadcrumb> {
  readonly responsive?:
    ResponsiveOverlayInput<"dropdown", TBreakpoint> | undefined
}

/**
 * Root navigation container wrapping unmodified host `Breadcrumb` and providing
 * a subtree default `responsive` policy (`"dropdown" | "drawer" | "sheet"`) to
 * descendant `ResponsiveBreadcrumbMenu` and `ResponsiveBreadcrumbItems` without
 * allocating media-query listeners when no menus are rendered.
 */
export function ResponsiveBreadcrumb<TBreakpoint extends string = Breakpoint>({
  responsive,
  children,
  ...props
}: ResponsiveBreadcrumbProps<TBreakpoint>) {
  const contextValue = useMemo<ResponsiveBreadcrumbContextValue>(
    () =>
      responsive === undefined
        ? DEFAULT_BREADCRUMB_CONTEXT
        : {
            responsive: responsive as ResponsiveOverlayInput<
              "dropdown",
              string
            >,
          },
    [responsive],
  )

  return (
    <ResponsiveBreadcrumbContext value={contextValue}>
      <Breadcrumb {...props}>{children}</Breadcrumb>
    </ResponsiveBreadcrumbContext>
  )
}

export type ResponsiveBreadcrumbListProps = ComponentProps<
  typeof BreadcrumbList
>

export function ResponsiveBreadcrumbList(props: ResponsiveBreadcrumbListProps) {
  return <BreadcrumbList {...props} />
}

export type ResponsiveBreadcrumbItemProps = ComponentProps<
  typeof BreadcrumbItem
>

export function ResponsiveBreadcrumbItem(props: ResponsiveBreadcrumbItemProps) {
  return <BreadcrumbItem {...props} />
}

export type ResponsiveBreadcrumbLinkProps = ComponentProps<
  typeof BreadcrumbLink
>

export function ResponsiveBreadcrumbLink(props: ResponsiveBreadcrumbLinkProps) {
  return <BreadcrumbLink {...props} />
}

export type ResponsiveBreadcrumbPageProps = ComponentProps<
  typeof BreadcrumbPage
>

export function ResponsiveBreadcrumbPage(props: ResponsiveBreadcrumbPageProps) {
  return <BreadcrumbPage {...props} />
}

export type ResponsiveBreadcrumbSeparatorProps = ComponentProps<
  typeof BreadcrumbSeparator
>

export function ResponsiveBreadcrumbSeparator(
  props: ResponsiveBreadcrumbSeparatorProps,
) {
  return <BreadcrumbSeparator {...props} />
}

export type ResponsiveBreadcrumbEllipsisProps = ComponentProps<
  typeof BreadcrumbEllipsis
>

export function ResponsiveBreadcrumbEllipsis(
  props: ResponsiveBreadcrumbEllipsisProps,
) {
  return <BreadcrumbEllipsis {...props} />
}

// ---------------------------------------------------------------------------
// 3-Way Breadcrumb Menu Composition (delegating to ResponsiveDropdownMenu)
// ---------------------------------------------------------------------------

export type ResponsiveBreadcrumbMenuProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> = ResponsiveDropdownMenuProps<Payload, TBreakpoint>

/**
 * Adaptive breadcrumb ellipsis or inline segment menu delegating directly to
 * Tier 1 `ResponsiveDropdownMenu` across `"dropdown" | "drawer" | "sheet"`.
 * Mount inside `ResponsiveBreadcrumbItem` (`<li>`) to preserve `<nav> > <ol> > <li>`.
 */
export function ResponsiveBreadcrumbMenu<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>({
  responsive,
  children,
  ...props
}: ResponsiveBreadcrumbMenuProps<Payload, TBreakpoint>) {
  const breadcrumbContext = use(ResponsiveBreadcrumbContext)
  const effectiveResponsive = (responsive ?? breadcrumbContext.responsive) as
    ResponsiveOverlayInput<"dropdown", TBreakpoint> | undefined
  const resolved = useResponsiveSurface(effectiveResponsive, "dropdown")

  return (
    <ResponsiveBreadcrumbMenuSurfaceContext value={resolved.surface}>
      <ResponsiveDropdownMenu responsive={effectiveResponsive} {...props}>
        {children}
      </ResponsiveDropdownMenu>
    </ResponsiveBreadcrumbMenuSurfaceContext>
  )
}

export type ResponsiveBreadcrumbMenuTriggerProps<Payload = unknown> =
  ResponsiveDropdownMenuTriggerProps<Payload>

export function ResponsiveBreadcrumbMenuTrigger<Payload = unknown>(
  props: ResponsiveBreadcrumbMenuTriggerProps<Payload>,
) {
  return <ResponsiveDropdownMenuTrigger {...props} />
}

export interface ResponsiveBreadcrumbEllipsisTriggerProps<
  Payload = unknown,
> extends Omit<
  ResponsiveDropdownMenuTriggerProps<Payload>,
  "render" | "className"
> {
  readonly className?: string | undefined
}

/**
 * Explicit ellipsis trigger wrapping host `Button variant="ghost" size="icon-sm"`
 * and `BreadcrumbEllipsis` with pure-CSS `44x44px` `::after` coarse hit-area
 * expansion (zero `use-input-capability` subscription; zero row-height stretch).
 */
export function ResponsiveBreadcrumbEllipsisTrigger<Payload = unknown>({
  "aria-label": ariaLabel = DEFAULT_ELLIPSIS_LABEL,
  className,
  children,
  ...props
}: ResponsiveBreadcrumbEllipsisTriggerProps<Payload>) {
  return (
    <ResponsiveDropdownMenuTrigger
      aria-label={ariaLabel}
      render={
        <Button
          variant="ghost"
          size="icon-sm"
          className={cn(
            "relative pointer-coarse:after:absolute pointer-coarse:after:-inset-2.5 pointer-coarse:after:content-['']",
            className,
          )}
        />
      }
      {...props}
    >
      {children ?? <BreadcrumbEllipsis />}
    </ResponsiveDropdownMenuTrigger>
  )
}

export type ResponsiveBreadcrumbMenuHeaderProps =
  ResponsiveDropdownMenuHeaderProps
export const ResponsiveBreadcrumbMenuHeader = ResponsiveDropdownMenuHeader

export type ResponsiveBreadcrumbMenuTitleProps =
  ResponsiveDropdownMenuTitleProps
export const ResponsiveBreadcrumbMenuTitle = ResponsiveDropdownMenuTitle

export type ResponsiveBreadcrumbMenuDescriptionProps =
  ResponsiveDropdownMenuDescriptionProps
export const ResponsiveBreadcrumbMenuDescription =
  ResponsiveDropdownMenuDescription

export type ResponsiveBreadcrumbMenuFooterProps =
  ResponsiveDropdownMenuFooterProps
export const ResponsiveBreadcrumbMenuFooter = ResponsiveDropdownMenuFooter

export type ResponsiveBreadcrumbMenuCloseProps =
  ResponsiveDropdownMenuCloseProps
export const ResponsiveBreadcrumbMenuClose = ResponsiveDropdownMenuClose

function containsBreadcrumbMenuTitle(node: ReactNode): boolean {
  if (node === null || node === undefined || typeof node === "boolean") {
    return false
  }
  if (Array.isArray(node)) {
    return node.some((item) => containsBreadcrumbMenuTitle(item))
  }
  if (isValidElement(node)) {
    if (node.type === ResponsiveBreadcrumbMenuTitle) {
      return true
    }
    if (
      node.type === Fragment ||
      node.type === ResponsiveBreadcrumbMenuHeader
    ) {
      return containsBreadcrumbMenuTitle(
        (node.props as { readonly children?: ReactNode }).children,
      )
    }
  }
  return false
}

export type ResponsiveBreadcrumbMenuContentProps =
  ResponsiveDropdownMenuContentProps

/**
 * Adaptive menu content defaulting `align="start"` on `"dropdown"` (stripped on
 * Drawer/Sheet) and supplying fallback `aria-label="Navigate to"` on Drawer/Sheet
 * whenever neither `aria-label`, `aria-labelledby`, nor `ResponsiveBreadcrumbMenuTitle`
 * is provided.
 */
export function ResponsiveBreadcrumbMenuContent({
  align = "start",
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  children,
  ...props
}: ResponsiveBreadcrumbMenuContentProps) {
  const surface = use(ResponsiveBreadcrumbMenuSurfaceContext)
  const isAdaptedSurface = surface === "drawer" || surface === "sheet"
  const resolvedAriaLabel =
    ariaLabel !== undefined
      ? ariaLabel
      : isAdaptedSurface &&
          ariaLabelledBy === undefined &&
          !containsBreadcrumbMenuTitle(children)
        ? DEFAULT_MENU_LABEL
        : undefined

  return (
    <ResponsiveDropdownMenuContent
      align={align}
      aria-label={resolvedAriaLabel}
      aria-labelledby={ariaLabelledBy}
      {...props}
    >
      {children}
    </ResponsiveDropdownMenuContent>
  )
}

export type ResponsiveBreadcrumbMenuGroupProps =
  ResponsiveDropdownMenuGroupProps

export function ResponsiveBreadcrumbMenuGroup(
  props: ResponsiveBreadcrumbMenuGroupProps,
) {
  return <ResponsiveDropdownMenuGroup {...props} />
}

export type ResponsiveBreadcrumbMenuItemProps = ResponsiveDropdownMenuItemProps

export function ResponsiveBreadcrumbMenuItem(
  props: ResponsiveBreadcrumbMenuItemProps,
) {
  return <ResponsiveDropdownMenuItem {...props} />
}

export type ResponsiveBreadcrumbMenuLabelProps =
  ResponsiveDropdownMenuLabelProps

export function ResponsiveBreadcrumbMenuLabel(
  props: ResponsiveBreadcrumbMenuLabelProps,
) {
  return <ResponsiveDropdownMenuLabel {...props} />
}

export type ResponsiveBreadcrumbMenuSeparatorProps =
  ResponsiveDropdownMenuSeparatorProps

export function ResponsiveBreadcrumbMenuSeparator(
  props: ResponsiveBreadcrumbMenuSeparatorProps,
) {
  return <ResponsiveDropdownMenuSeparator {...props} />
}

// ---------------------------------------------------------------------------
// Opt-In Declarative Breakpoint-Driven Collapsing List Primitive
// ---------------------------------------------------------------------------

export interface ResponsiveBreadcrumbSegment {
  readonly key?: Key | undefined
  readonly label: ReactNode
  readonly href?: string | undefined
  /** Forwarded to `BreadcrumbLink` (when visible) and `ResponsiveBreadcrumbMenuItem` (when collapsed). */
  readonly render?: ComponentProps<typeof BreadcrumbLink>["render"]
  readonly onClick?: MouseEventHandler<HTMLElement> | undefined
  readonly disabled?: boolean | undefined
  /** Defaults to `true` for the final segment unless explicitly set to `false`. */
  readonly current?: boolean | undefined
}

export interface ResponsiveBreadcrumbItemsProps<
  TBreakpoint extends string = Breakpoint,
> {
  readonly items: readonly ResponsiveBreadcrumbSegment[]
  readonly collapse?: ResponsiveBreadcrumbCollapseInput<TBreakpoint> | undefined
  readonly separator?: ReactNode | undefined
  readonly responsive?:
    ResponsiveOverlayInput<"dropdown", TBreakpoint> | undefined
  readonly ellipsisLabel?: string | undefined
  readonly menuLabel?: string | undefined
  readonly drawerProps?: ResponsiveDropdownMenuDrawerProps | undefined
  readonly sheetProps?: ResponsiveDropdownMenuSheetProps | undefined
}

function renderVisibleSegment(
  segment: ResponsiveBreadcrumbSegment,
  index: number,
  totalLength: number,
): ReactNode {
  const isCurrent =
    segment.current === true ||
    (index === totalLength - 1 && segment.current !== false)

  if (isCurrent) {
    return <ResponsiveBreadcrumbPage>{segment.label}</ResponsiveBreadcrumbPage>
  }

  if (segment.disabled) {
    return (
      <span
        data-slot="breadcrumb-link"
        role="link"
        aria-disabled="true"
        className="pointer-events-none opacity-50"
      >
        {segment.label}
      </span>
    )
  }

  return (
    <ResponsiveBreadcrumbLink
      {...(segment.href !== undefined ? { href: segment.href } : {})}
      {...(segment.render !== undefined ? { render: segment.render } : {})}
      {...(segment.onClick !== undefined
        ? {
            onClick: segment.onClick as ComponentProps<
              typeof BreadcrumbLink
            >["onClick"],
          }
        : {})}
    >
      {segment.label}
    </ResponsiveBreadcrumbLink>
  )
}

function renderCollapsedSegment(
  segment: ResponsiveBreadcrumbSegment,
  index: number,
): ReactNode {
  const itemKey = segment.key ?? index
  const itemRender =
    segment.render !== undefined ? (
      (segment.render as ResponsiveBreadcrumbMenuItemProps["render"])
    ) : segment.href !== undefined && !segment.disabled ? (
      <a href={segment.href} />
    ) : undefined

  return (
    <ResponsiveBreadcrumbMenuItem
      key={itemKey}
      disabled={segment.disabled}
      {...(itemRender !== undefined ? { render: itemRender } : {})}
      {...(segment.onClick !== undefined ? { onClick: segment.onClick } : {})}
    >
      {segment.label}
    </ResponsiveBreadcrumbMenuItem>
  )
}

/**
 * Declarative tree-shakable list primitive mounted inside `ResponsiveBreadcrumbList`.
 * Collapses middle segments per Breakpoint (default `{ base: 2, sm: 3, lg: Infinity }`)
 * into a 3-way `ResponsiveBreadcrumbMenu` and marks the final segment `aria-current="page"`
 * via `ResponsiveBreadcrumbPage` unless opted out with `current: false`.
 */
export function ResponsiveBreadcrumbItems<
  TBreakpoint extends string = Breakpoint,
>({
  items,
  collapse,
  separator,
  responsive,
  ellipsisLabel = DEFAULT_ELLIPSIS_LABEL,
  menuLabel,
  drawerProps,
  sheetProps,
}: ResponsiveBreadcrumbItemsProps<TBreakpoint>) {
  const effectiveCollapse = (collapse ??
    DEFAULT_BREADCRUMB_COLLAPSE) as ResponsiveBreadcrumbCollapseInput<TBreakpoint>
  const { head, collapsed, tail, isCollapsed } =
    useResponsiveBreadcrumbCollapse(items, effectiveCollapse)

  if (items.length === 0) {
    return null
  }

  const tailOffset = items.length - tail.length

  return (
    <>
      {head.map((segment, headIndex) => {
        const itemKey = segment.key ?? headIndex
        return (
          <Fragment key={itemKey}>
            {headIndex > 0 ? (
              <ResponsiveBreadcrumbSeparator>
                {separator}
              </ResponsiveBreadcrumbSeparator>
            ) : null}
            <ResponsiveBreadcrumbItem>
              {renderVisibleSegment(segment, headIndex, items.length)}
            </ResponsiveBreadcrumbItem>
          </Fragment>
        )
      })}
      {isCollapsed ? (
        <Fragment>
          {head.length > 0 ? (
            <ResponsiveBreadcrumbSeparator>
              {separator}
            </ResponsiveBreadcrumbSeparator>
          ) : null}
          <ResponsiveBreadcrumbItem>
            <ResponsiveBreadcrumbMenu
              responsive={responsive}
              drawerProps={drawerProps}
              sheetProps={sheetProps}
            >
              <ResponsiveBreadcrumbEllipsisTrigger aria-label={ellipsisLabel} />
              <ResponsiveBreadcrumbMenuContent
                {...(menuLabel !== undefined
                  ? { "aria-label": menuLabel }
                  : {})}
              >
                <ResponsiveBreadcrumbMenuGroup>
                  {collapsed.map((segment, collapsedIndex) =>
                    renderCollapsedSegment(
                      segment,
                      head.length + collapsedIndex,
                    ),
                  )}
                </ResponsiveBreadcrumbMenuGroup>
              </ResponsiveBreadcrumbMenuContent>
            </ResponsiveBreadcrumbMenu>
          </ResponsiveBreadcrumbItem>
        </Fragment>
      ) : null}
      {tail.map((segment, tailIndex) => {
        const originalIndex = tailOffset + tailIndex
        const itemKey = segment.key ?? originalIndex
        const needsLeadingSeparator =
          tailIndex > 0 || isCollapsed || head.length > 0
        return (
          <Fragment key={itemKey}>
            {needsLeadingSeparator ? (
              <ResponsiveBreadcrumbSeparator>
                {separator}
              </ResponsiveBreadcrumbSeparator>
            ) : null}
            <ResponsiveBreadcrumbItem>
              {renderVisibleSegment(segment, originalIndex, items.length)}
            </ResponsiveBreadcrumbItem>
          </Fragment>
        )
      })}
    </>
  )
}
