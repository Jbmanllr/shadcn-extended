"use client"

import {
  Fragment,
  createContext,
  use,
  useId,
  useMemo,
  type ComponentProps,
  type HTMLAttributes,
  type Key,
  type MouseEventHandler,
  type ReactElement,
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
  containsElementOfType,
  useIsomorphicLayoutEffect,
  useOptionalResponsiveOverlay,
  useTitleRegistry,
} from "@/components/ui/responsive-overlay"
import {
  useResponsiveBreadcrumbCollapse,
  type ResponsiveBreadcrumbCollapseInput,
} from "@/hooks/use-responsive-breadcrumb-collapse"
import type {
  Breakpoint,
  EdgeDirection,
  ResponsiveOverlayInput,
} from "@/lib/responsive-engine"

export type ResponsiveBreadcrumbSurface = ResponsiveDropdownMenuSurface

const DEFAULT_ELLIPSIS_LABEL = "Toggle breadcrumb menu"
const DEFAULT_MENU_LABEL = "Navigate to"
const DEFAULT_ELLIPSIS_ICON = <BreadcrumbEllipsis />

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

const BreadcrumbTitleRegistryContext = createContext<
  ((id?: string) => () => void) | null
>(null)

const MAX_RESPONSIVE_CACHE_SIZE = 128
const stableResponsiveCache = new Map<
  string,
  ResponsiveOverlayInput<"dropdown", string>
>()

function isEdgeDirection(value: unknown): value is EdgeDirection {
  return (
    value === "bottom" ||
    value === "top" ||
    value === "left" ||
    value === "right"
  )
}

function getStableResponsiveInput<TBreakpoint extends string>(
  input: ResponsiveOverlayInput<"dropdown", TBreakpoint> | undefined,
): ResponsiveOverlayInput<"dropdown", string> | undefined {
  if (input === undefined || typeof input === "string") {
    return input
  }
  const entries = Object.entries(input).sort(([a], [b]) => a.localeCompare(b))
  let key = ""
  const normalized: Record<
    string,
    | "dropdown"
    | "drawer"
    | "sheet"
    | { readonly surface: "drawer" | "sheet"; readonly edge?: EdgeDirection }
  > = {}
  for (const [tier, raw] of entries) {
    if (raw === "dropdown" || raw === "drawer" || raw === "sheet") {
      key += `|${tier}=${raw}`
      normalized[tier] = raw
    } else if (
      typeof raw === "object" &&
      raw !== null &&
      "surface" in raw &&
      (raw.surface === "drawer" || raw.surface === "sheet")
    ) {
      const edge =
        "edge" in raw && isEdgeDirection(raw.edge) ? raw.edge : undefined
      key += `|${tier}=${raw.surface}:${edge ?? ""}`
      normalized[tier] =
        edge !== undefined
          ? { surface: raw.surface, edge }
          : { surface: raw.surface }
    }
  }
  const cached = stableResponsiveCache.get(key)
  if (cached !== undefined) {
    return cached
  }
  if (stableResponsiveCache.size >= MAX_RESPONSIVE_CACHE_SIZE) {
    const oldest = stableResponsiveCache.keys().next().value
    if (oldest !== undefined) {
      stableResponsiveCache.delete(oldest)
    }
  }
  const frozen = Object.freeze(normalized)
  stableResponsiveCache.set(key, frozen)
  return frozen
}

export interface ResponsiveBreadcrumbProps<
  TBreakpoint extends string = Breakpoint,
> extends ComponentProps<typeof Breadcrumb> {
  readonly responsive?:
    ResponsiveOverlayInput<"dropdown", TBreakpoint> | undefined
}

/**
 * Root navigation container wrapping unmodified host `Breadcrumb` and providing
 * a stable subtree default `responsive` policy (`"dropdown" | "drawer" | "sheet"`)
 * to descendant `ResponsiveBreadcrumbMenu` and `ResponsiveBreadcrumbItems`
 * without allocating media-query listeners when no menus are rendered.
 */
export function ResponsiveBreadcrumb<TBreakpoint extends string = Breakpoint>({
  responsive,
  children,
  ...props
}: ResponsiveBreadcrumbProps<TBreakpoint>) {
  const stableResponsive = getStableResponsiveInput(responsive)
  const contextValue = useMemo<ResponsiveBreadcrumbContextValue>(
    () =>
      stableResponsive === undefined
        ? DEFAULT_BREADCRUMB_CONTEXT
        : Object.freeze({ responsive: stableResponsive }),
    [stableResponsive],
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
export const ResponsiveBreadcrumbList = BreadcrumbList

export type ResponsiveBreadcrumbItemProps = ComponentProps<
  typeof BreadcrumbItem
>
export const ResponsiveBreadcrumbItem = BreadcrumbItem

export type ResponsiveBreadcrumbLinkProps = ComponentProps<
  typeof BreadcrumbLink
>
export const ResponsiveBreadcrumbLink = BreadcrumbLink

export type ResponsiveBreadcrumbPageProps = ComponentProps<
  typeof BreadcrumbPage
>
export const ResponsiveBreadcrumbPage = BreadcrumbPage

export type ResponsiveBreadcrumbSeparatorProps = ComponentProps<
  typeof BreadcrumbSeparator
>
export const ResponsiveBreadcrumbSeparator = BreadcrumbSeparator

export type ResponsiveBreadcrumbEllipsisProps = ComponentProps<
  typeof BreadcrumbEllipsis
>
export const ResponsiveBreadcrumbEllipsis = BreadcrumbEllipsis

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

  if (responsive !== undefined) {
    return (
      <ResponsiveDropdownMenu responsive={responsive} {...props}>
        {children}
      </ResponsiveDropdownMenu>
    )
  }

  return (
    <ResponsiveDropdownMenu<Payload, string>
      responsive={breadcrumbContext.responsive}
      {...props}
    >
      {children}
    </ResponsiveDropdownMenu>
  )
}

export type ResponsiveBreadcrumbMenuTriggerProps<Payload = unknown> =
  ResponsiveDropdownMenuTriggerProps<Payload>
export const ResponsiveBreadcrumbMenuTrigger = ResponsiveDropdownMenuTrigger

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
      {children ?? DEFAULT_ELLIPSIS_ICON}
    </ResponsiveDropdownMenuTrigger>
  )
}

export type ResponsiveBreadcrumbMenuHeaderProps =
  ResponsiveDropdownMenuHeaderProps
export const ResponsiveBreadcrumbMenuHeader = ResponsiveDropdownMenuHeader

export type ResponsiveBreadcrumbMenuTitleProps =
  ResponsiveDropdownMenuTitleProps

export function ResponsiveBreadcrumbMenuTitle({
  id,
  ...props
}: ResponsiveBreadcrumbMenuTitleProps) {
  const registerTitle = use(BreadcrumbTitleRegistryContext)
  const generatedId = useId()
  const resolvedId = id ?? generatedId

  useIsomorphicLayoutEffect(() => {
    if (registerTitle === null) {
      return
    }
    return registerTitle(resolvedId)
  }, [registerTitle, resolvedId])

  return <ResponsiveDropdownMenuTitle id={resolvedId} {...props} />
}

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

const BREADCRUMB_TITLE_TYPES = new Set<unknown>([
  ResponsiveBreadcrumbMenuTitle,
  ResponsiveDropdownMenuTitle,
])

const BREADCRUMB_HEADER_TYPES = new Set<unknown>([
  ResponsiveBreadcrumbMenuHeader,
  ResponsiveDropdownMenuHeader,
])

export type ResponsiveBreadcrumbMenuContentProps =
  ResponsiveDropdownMenuContentProps

/**
 * Adaptive menu content defaulting `align="start"` and `w-auto` on `"dropdown"`
 * (preventing narrow 28px ellipsis triggers from clamping menu width via
 * `w-(--anchor-width)`), and supplying fallback `aria-label="Navigate to"` on
 * Drawer/Sheet whenever neither `aria-label`, `aria-labelledby`, nor a mounted
 * `ResponsiveBreadcrumbMenuTitle` (even inside custom wrappers) is present.
 */
export function ResponsiveBreadcrumbMenuContent({
  align = "start",
  className,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  children,
  ...props
}: ResponsiveBreadcrumbMenuContentProps) {
  const surface = useOptionalResponsiveOverlay()?.state.surface
  const titleRegistry = useTitleRegistry()
  const isAdaptedSurface = surface === "drawer" || surface === "sheet"
  const hasTitle =
    titleRegistry.hasMountedTitle ||
    containsElementOfType(
      children,
      BREADCRUMB_TITLE_TYPES,
      BREADCRUMB_HEADER_TYPES,
    )
  const resolvedAriaLabel =
    ariaLabel !== undefined
      ? ariaLabel
      : isAdaptedSurface && ariaLabelledBy === undefined && !hasTitle
        ? DEFAULT_MENU_LABEL
        : undefined

  return (
    <BreadcrumbTitleRegistryContext value={titleRegistry.registerTitle}>
      <ResponsiveDropdownMenuContent
        align={align}
        aria-label={resolvedAriaLabel}
        aria-labelledby={ariaLabelledBy}
        className={cn(surface === "dropdown" && "w-auto", className)}
        {...props}
      >
        {children}
      </ResponsiveDropdownMenuContent>
    </BreadcrumbTitleRegistryContext>
  )
}

export type ResponsiveBreadcrumbMenuGroupProps =
  ResponsiveDropdownMenuGroupProps
export const ResponsiveBreadcrumbMenuGroup = ResponsiveDropdownMenuGroup

export type ResponsiveBreadcrumbMenuItemProps = ResponsiveDropdownMenuItemProps
export const ResponsiveBreadcrumbMenuItem = ResponsiveDropdownMenuItem

export type ResponsiveBreadcrumbMenuLabelProps =
  ResponsiveDropdownMenuLabelProps
export const ResponsiveBreadcrumbMenuLabel = ResponsiveDropdownMenuLabel

export type ResponsiveBreadcrumbMenuSeparatorProps =
  ResponsiveDropdownMenuSeparatorProps
export const ResponsiveBreadcrumbMenuSeparator = ResponsiveDropdownMenuSeparator

// ---------------------------------------------------------------------------
// Opt-In Declarative Breakpoint-Driven Collapsing List Primitive
// ---------------------------------------------------------------------------

export type ResponsiveBreadcrumbSegmentRender =
  ReactElement | ((props: HTMLAttributes<HTMLElement>) => ReactElement)

export interface ResponsiveBreadcrumbSegment {
  readonly key?: Key | undefined
  readonly label: ReactNode
  readonly href?: string | undefined
  /** Forwarded to `BreadcrumbLink` (when visible) and `ResponsiveBreadcrumbMenuItem` (when collapsed). */
  readonly render?: ResponsiveBreadcrumbSegmentRender | undefined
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

function isCurrentSegment(
  segment: ResponsiveBreadcrumbSegment,
  index: number,
  totalLength: number,
): boolean {
  return (
    segment.current === true ||
    (index === totalLength - 1 && segment.current !== false)
  )
}

function renderVisibleSegment(
  segment: ResponsiveBreadcrumbSegment,
  index: number,
  totalLength: number,
): ReactNode {
  if (isCurrentSegment(segment, index, totalLength)) {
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

  const isButtonOnlySegment =
    segment.render === undefined &&
    segment.href === undefined &&
    segment.onClick !== undefined

  if (isButtonOnlySegment) {
    return (
      <ResponsiveBreadcrumbLink
        render={<button type="button" className="cursor-pointer" />}
        onClick={segment.onClick}
      >
        {segment.label}
      </ResponsiveBreadcrumbLink>
    )
  }

  return (
    <ResponsiveBreadcrumbLink
      {...(segment.href !== undefined ? { href: segment.href } : {})}
      {...(segment.render !== undefined ? { render: segment.render } : {})}
      {...(segment.onClick !== undefined ? { onClick: segment.onClick } : {})}
    >
      {segment.label}
    </ResponsiveBreadcrumbLink>
  )
}

function renderCollapsedSegment(
  segment: ResponsiveBreadcrumbSegment,
  originalIndex: number,
  totalLength: number,
): ReactNode {
  const itemKey = segment.key ?? originalIndex
  const isCurrent = isCurrentSegment(segment, originalIndex, totalLength)
  const itemRender = segment.disabled ? undefined : segment.render !==
    undefined ? (
    segment.render
  ) : segment.href !== undefined ? (
    <a href={segment.href} />
  ) : undefined

  return (
    <ResponsiveBreadcrumbMenuItem
      key={itemKey}
      disabled={segment.disabled}
      aria-current={isCurrent ? "page" : undefined}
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
  const { head, collapsed, tail, isCollapsed } =
    useResponsiveBreadcrumbCollapse<ResponsiveBreadcrumbSegment, string>(
      items,
      collapse ?? DEFAULT_BREADCRUMB_COLLAPSE,
    )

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
                      items.length,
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
