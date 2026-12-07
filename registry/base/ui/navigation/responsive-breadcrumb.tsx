"use client"

import {
  Fragment,
  cloneElement,
  createContext,
  isValidElement,
  use,
  useState,
  type ComponentProps,
  type Key,
  type MouseEventHandler,
  type ReactElement,
  type ReactNode,
} from "react"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { mergeProps } from "@base-ui/react/merge-props"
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
import {
  areResponsiveInputsEqual,
  cloneAndFreezeResponsiveInput,
  type Breakpoint,
  type ResponsiveOverlayInput,
} from "@/lib/responsive-engine"

export type ResponsiveBreadcrumbSurface = ResponsiveDropdownMenuSurface

const DEFAULT_ELLIPSIS_LABEL = "Toggle breadcrumb menu"
const DEFAULT_MENU_LABEL = "Navigate to"
const DEFAULT_ELLIPSIS_ICON = <BreadcrumbEllipsis />
const DISABLED_BREADCRUMB_LINK_RENDER = (
  <span role="link" aria-disabled="true" />
)
const BUTTON_ONLY_BREADCRUMB_LINK_RENDER = (
  <ButtonPrimitive className="cursor-pointer rounded-sm outline-hidden focus-visible:ring-3 focus-visible:ring-ring/50" />
)
const ELLIPSIS_COARSE_HIT_AREA_CLASS =
  "relative pointer-coarse:after:absolute pointer-coarse:after:top-1/2 pointer-coarse:after:left-1/2 pointer-coarse:after:size-full pointer-coarse:after:min-h-11 pointer-coarse:after:min-w-11 pointer-coarse:after:-translate-x-1/2 pointer-coarse:after:-translate-y-1/2 pointer-coarse:after:content-['']"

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

function createBreadcrumbContextValue(
  input: ResponsiveOverlayInput<"dropdown", string> | undefined,
): ResponsiveBreadcrumbContextValue {
  if (input === undefined) {
    return DEFAULT_BREADCRUMB_CONTEXT
  }
  return Object.freeze({ responsive: cloneAndFreezeResponsiveInput(input) })
}

export interface ResponsiveBreadcrumbProps<
  TBreakpoint extends string = Breakpoint,
> extends ComponentProps<typeof Breadcrumb> {
  readonly responsive?:
    ResponsiveOverlayInput<"dropdown", TBreakpoint> | undefined
}

export function ResponsiveBreadcrumb<TBreakpoint extends string = Breakpoint>({
  responsive,
  children,
  ...props
}: ResponsiveBreadcrumbProps<TBreakpoint>) {
  const [contextValue, setContextValue] =
    useState<ResponsiveBreadcrumbContextValue>(() =>
      createBreadcrumbContextValue(responsive),
    )

  const isSameResponsive = areResponsiveInputsEqual(
    contextValue.responsive,
    responsive,
  )
  const resolvedContextValue = isSameResponsive
    ? contextValue
    : createBreadcrumbContextValue(responsive)

  if (!isSameResponsive) {
    setContextValue(resolvedContextValue)
  }

  return (
    <ResponsiveBreadcrumbContext value={resolvedContextValue}>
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
export function ResponsiveBreadcrumbSeparator({
  children,
  className,
  ...props
}: ResponsiveBreadcrumbSeparatorProps) {
  return (
    <BreadcrumbSeparator
      className={cn(
        children === undefined && "rtl:[&>svg]:rotate-180",
        className,
      )}
      {...props}
    >
      {children}
    </BreadcrumbSeparator>
  )
}

export type ResponsiveBreadcrumbEllipsisProps = ComponentProps<
  typeof BreadcrumbEllipsis
>
export const ResponsiveBreadcrumbEllipsis = BreadcrumbEllipsis

export type ResponsiveBreadcrumbMenuProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> = ResponsiveDropdownMenuProps<Payload, TBreakpoint>

export function ResponsiveBreadcrumbMenu<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>({
  responsive,
  children,
  ...props
}: ResponsiveBreadcrumbMenuProps<Payload, TBreakpoint>) {
  const breadcrumbContext = use(ResponsiveBreadcrumbContext)
  const effectiveResponsive = responsive ?? breadcrumbContext.responsive

  return (
    <ResponsiveDropdownMenu<Payload, string>
      responsive={effectiveResponsive}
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

function hasVisibleTextNode(node: ReactNode): boolean {
  if (typeof node === "string") {
    return node.trim().length > 0
  }
  if (typeof node === "number" || typeof node === "bigint") {
    return true
  }
  if (Array.isArray(node)) {
    return node.some(hasVisibleTextNode)
  }
  if (
    isValidElement<{
      "aria-hidden"?: boolean | "true" | "false"
      children?: ReactNode
    }>(node)
  ) {
    const ariaHidden = node.props["aria-hidden"]
    if (ariaHidden === true || ariaHidden === "true") {
      return false
    }
    return hasVisibleTextNode(node.props.children)
  }
  return false
}

export function ResponsiveBreadcrumbEllipsisTrigger<Payload = unknown>({
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  children,
  ...props
}: ResponsiveBreadcrumbEllipsisTriggerProps<Payload>) {
  const resolvedAriaLabel =
    ariaLabel !== undefined
      ? ariaLabel
      : ariaLabelledBy !== undefined || hasVisibleTextNode(children)
        ? undefined
        : DEFAULT_ELLIPSIS_LABEL

  return (
    <ResponsiveDropdownMenuTrigger
      {...(resolvedAriaLabel !== undefined
        ? { "aria-label": resolvedAriaLabel }
        : {})}
      {...(ariaLabelledBy !== undefined
        ? { "aria-labelledby": ariaLabelledBy }
        : {})}
      render={
        <Button
          variant="ghost"
          size="icon-sm"
          className={cn(ELLIPSIS_COARSE_HIT_AREA_CLASS, className)}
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

export type ResponsiveBreadcrumbMenuContentProps =
  ResponsiveDropdownMenuContentProps

export function ResponsiveBreadcrumbMenuContent({
  align = "start",
  defaultAriaLabel = DEFAULT_MENU_LABEL,
  children,
  ...props
}: ResponsiveBreadcrumbMenuContentProps) {
  return (
    <ResponsiveDropdownMenuContent
      align={align}
      defaultAriaLabel={defaultAriaLabel}
      {...props}
    >
      {children}
    </ResponsiveDropdownMenuContent>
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

export type ResponsiveBreadcrumbSegmentRender =
  ReactElement | ((props: ComponentProps<"a">) => ReactElement)

export interface ResponsiveBreadcrumbSegment {
  readonly key?: Key | undefined
  readonly label: ReactNode
  readonly href?: string | undefined
  /** Forwarded to `BreadcrumbLink` (when visible) and `ResponsiveBreadcrumbMenuItem` (when collapsed). */
  readonly render?: ResponsiveBreadcrumbSegmentRender | undefined
  /** Forwarded to `ResponsiveBreadcrumbMenuItem` when collapsed; auto-inferred as `true` for native `<button>` `render` elements and `false` for `href` links. */
  readonly nativeButton?: boolean | undefined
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
      <ResponsiveBreadcrumbLink
        render={DISABLED_BREADCRUMB_LINK_RENDER}
        className="pointer-events-none opacity-50"
      >
        {segment.label}
      </ResponsiveBreadcrumbLink>
    )
  }

  const isButtonOnlySegment =
    segment.render === undefined &&
    segment.href === undefined &&
    segment.onClick !== undefined

  if (isButtonOnlySegment) {
    return (
      <ResponsiveBreadcrumbLink
        render={BUTTON_ONLY_BREADCRUMB_LINK_RENDER}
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

function omitUndefinedHref(props: ComponentProps<"a">): ComponentProps<"a"> {
  if (!("href" in props) || props.href !== undefined) {
    return props
  }
  const { href: _omitted, ...rest } = props
  return rest
}

function mergeSegmentRenderHref(
  render: ResponsiveBreadcrumbSegmentRender,
  href: string,
): ResponsiveBreadcrumbMenuItemProps["render"] {
  if (typeof render === "function") {
    return (props) =>
      render(
        mergeProps<"a">(
          { ...(href !== undefined ? { href } : {}) },
          omitUndefinedHref(props),
        ),
      )
  }

  if (isValidElement<ComponentProps<"a">>(render)) {
    return cloneElement(
      render,
      mergeProps<"a">(
        { ...(href !== undefined ? { href } : {}) },
        omitUndefinedHref(render.props),
      ),
    )
  }

  return render
}

function resolveCollapsedSegmentRender(
  segment: ResponsiveBreadcrumbSegment,
): ResponsiveBreadcrumbMenuItemProps["render"] {
  if (segment.disabled) {
    return undefined
  }
  if (segment.render !== undefined) {
    return segment.href !== undefined
      ? mergeSegmentRenderHref(segment.render, segment.href)
      : segment.render
  }
  if (segment.href !== undefined) {
    return <a href={segment.href} />
  }
  return undefined
}

function resolveCollapsedSegmentNativeButton(
  segment: ResponsiveBreadcrumbSegment,
  itemRender: ResponsiveBreadcrumbMenuItemProps["render"],
): boolean | undefined {
  if (segment.disabled) {
    return undefined
  }
  if (segment.nativeButton !== undefined) {
    return segment.nativeButton
  }
  if (isValidElement(itemRender) && itemRender.type === "button") {
    return true
  }
  if (segment.href !== undefined) {
    return false
  }
  return undefined
}

function renderCollapsedSegment(
  segment: ResponsiveBreadcrumbSegment,
  originalIndex: number,
  totalLength: number,
): ReactNode {
  const itemKey = segment.key ?? originalIndex
  const isCurrent = isCurrentSegment(segment, originalIndex, totalLength)
  const itemRender = resolveCollapsedSegmentRender(segment)
  const resolvedNativeButton = resolveCollapsedSegmentNativeButton(
    segment,
    itemRender,
  )

  return (
    <ResponsiveBreadcrumbMenuItem
      key={itemKey}
      disabled={segment.disabled}
      aria-current={isCurrent ? "page" : undefined}
      {...(itemRender !== undefined ? { render: itemRender } : {})}
      {...(resolvedNativeButton !== undefined
        ? { nativeButton: resolvedNativeButton }
        : {})}
      {...(!segment.disabled && segment.onClick !== undefined
        ? { onClick: segment.onClick }
        : {})}
    >
      {segment.label}
    </ResponsiveBreadcrumbMenuItem>
  )
}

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
