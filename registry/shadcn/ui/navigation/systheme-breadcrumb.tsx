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
  SysthemeDropdownMenu,
  SysthemeDropdownMenuClose,
  SysthemeDropdownMenuContent,
  SysthemeDropdownMenuDescription,
  SysthemeDropdownMenuFooter,
  SysthemeDropdownMenuGroup,
  SysthemeDropdownMenuHeader,
  SysthemeDropdownMenuItem,
  SysthemeDropdownMenuLabel,
  SysthemeDropdownMenuSeparator,
  SysthemeDropdownMenuTitle,
  SysthemeDropdownMenuTrigger,
  type SysthemeDropdownMenuCloseProps,
  type SysthemeDropdownMenuContentProps,
  type SysthemeDropdownMenuDescriptionProps,
  type SysthemeDropdownMenuDrawerProps,
  type SysthemeDropdownMenuFooterProps,
  type SysthemeDropdownMenuGroupProps,
  type SysthemeDropdownMenuHeaderProps,
  type SysthemeDropdownMenuItemProps,
  type SysthemeDropdownMenuLabelProps,
  type SysthemeDropdownMenuProps,
  type SysthemeDropdownMenuSeparatorProps,
  type SysthemeDropdownMenuSheetProps,
  type SysthemeDropdownMenuSurface,
  type SysthemeDropdownMenuTitleProps,
  type SysthemeDropdownMenuTriggerProps,
} from "@/components/ui/systheme-dropdown-menu"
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

export type SysthemeBreadcrumbSurface = SysthemeDropdownMenuSurface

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

interface SysthemeBreadcrumbContextValue {
  readonly responsive?: ResponsiveOverlayInput<"dropdown", string> | undefined
}

const DEFAULT_BREADCRUMB_CONTEXT: SysthemeBreadcrumbContextValue =
  Object.freeze({})

const SysthemeBreadcrumbContext = createContext<SysthemeBreadcrumbContextValue>(
  DEFAULT_BREADCRUMB_CONTEXT,
)

function createBreadcrumbContextValue(
  input: ResponsiveOverlayInput<"dropdown", string> | undefined,
): SysthemeBreadcrumbContextValue {
  if (input === undefined) {
    return DEFAULT_BREADCRUMB_CONTEXT
  }
  return Object.freeze({ responsive: cloneAndFreezeResponsiveInput(input) })
}

export interface SysthemeBreadcrumbProps<
  TBreakpoint extends string = Breakpoint,
> extends ComponentProps<typeof Breadcrumb> {
  readonly responsive?:
    ResponsiveOverlayInput<"dropdown", TBreakpoint> | undefined
}

export function SysthemeBreadcrumb<TBreakpoint extends string = Breakpoint>({
  responsive,
  children,
  ...props
}: SysthemeBreadcrumbProps<TBreakpoint>) {
  const [contextValue, setContextValue] =
    useState<SysthemeBreadcrumbContextValue>(() =>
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
    <SysthemeBreadcrumbContext value={resolvedContextValue}>
      <Breadcrumb {...props}>{children}</Breadcrumb>
    </SysthemeBreadcrumbContext>
  )
}

export type SysthemeBreadcrumbListProps = ComponentProps<typeof BreadcrumbList>
export const SysthemeBreadcrumbList = BreadcrumbList

export type SysthemeBreadcrumbItemProps = ComponentProps<typeof BreadcrumbItem>
export const SysthemeBreadcrumbItem = BreadcrumbItem

export type SysthemeBreadcrumbLinkProps = ComponentProps<typeof BreadcrumbLink>
export const SysthemeBreadcrumbLink = BreadcrumbLink

export type SysthemeBreadcrumbPageProps = ComponentProps<typeof BreadcrumbPage>
export const SysthemeBreadcrumbPage = BreadcrumbPage

export type SysthemeBreadcrumbSeparatorProps = ComponentProps<
  typeof BreadcrumbSeparator
>
export function SysthemeBreadcrumbSeparator({
  children,
  className,
  ...props
}: SysthemeBreadcrumbSeparatorProps) {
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

export type SysthemeBreadcrumbEllipsisProps = ComponentProps<
  typeof BreadcrumbEllipsis
>
export const SysthemeBreadcrumbEllipsis = BreadcrumbEllipsis

export type SysthemeBreadcrumbMenuProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> = SysthemeDropdownMenuProps<Payload, TBreakpoint>

export function SysthemeBreadcrumbMenu<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>({
  responsive,
  children,
  ...props
}: SysthemeBreadcrumbMenuProps<Payload, TBreakpoint>) {
  const breadcrumbContext = use(SysthemeBreadcrumbContext)
  const effectiveResponsive = responsive ?? breadcrumbContext.responsive

  return (
    <SysthemeDropdownMenu<Payload, string>
      responsive={effectiveResponsive}
      {...props}
    >
      {children}
    </SysthemeDropdownMenu>
  )
}

export type SysthemeBreadcrumbMenuTriggerProps<Payload = unknown> =
  SysthemeDropdownMenuTriggerProps<Payload>
export const SysthemeBreadcrumbMenuTrigger = SysthemeDropdownMenuTrigger

export interface SysthemeBreadcrumbEllipsisTriggerProps<
  Payload = unknown,
> extends Omit<
  SysthemeDropdownMenuTriggerProps<Payload>,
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

export function SysthemeBreadcrumbEllipsisTrigger<Payload = unknown>({
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  children,
  ...props
}: SysthemeBreadcrumbEllipsisTriggerProps<Payload>) {
  const resolvedAriaLabel =
    ariaLabel !== undefined
      ? ariaLabel
      : ariaLabelledBy !== undefined || hasVisibleTextNode(children)
        ? undefined
        : DEFAULT_ELLIPSIS_LABEL

  return (
    <SysthemeDropdownMenuTrigger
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
    </SysthemeDropdownMenuTrigger>
  )
}

export type SysthemeBreadcrumbMenuHeaderProps = SysthemeDropdownMenuHeaderProps
export const SysthemeBreadcrumbMenuHeader = SysthemeDropdownMenuHeader

export type SysthemeBreadcrumbMenuTitleProps = SysthemeDropdownMenuTitleProps
export const SysthemeBreadcrumbMenuTitle = SysthemeDropdownMenuTitle

export type SysthemeBreadcrumbMenuDescriptionProps =
  SysthemeDropdownMenuDescriptionProps
export const SysthemeBreadcrumbMenuDescription = SysthemeDropdownMenuDescription

export type SysthemeBreadcrumbMenuFooterProps = SysthemeDropdownMenuFooterProps
export const SysthemeBreadcrumbMenuFooter = SysthemeDropdownMenuFooter

export type SysthemeBreadcrumbMenuCloseProps = SysthemeDropdownMenuCloseProps
export const SysthemeBreadcrumbMenuClose = SysthemeDropdownMenuClose

export type SysthemeBreadcrumbMenuContentProps =
  SysthemeDropdownMenuContentProps

export function SysthemeBreadcrumbMenuContent({
  align = "start",
  defaultAriaLabel = DEFAULT_MENU_LABEL,
  children,
  ...props
}: SysthemeBreadcrumbMenuContentProps) {
  return (
    <SysthemeDropdownMenuContent
      align={align}
      defaultAriaLabel={defaultAriaLabel}
      {...props}
    >
      {children}
    </SysthemeDropdownMenuContent>
  )
}

export type SysthemeBreadcrumbMenuGroupProps = SysthemeDropdownMenuGroupProps
export const SysthemeBreadcrumbMenuGroup = SysthemeDropdownMenuGroup

export type SysthemeBreadcrumbMenuItemProps = SysthemeDropdownMenuItemProps
export const SysthemeBreadcrumbMenuItem = SysthemeDropdownMenuItem

export type SysthemeBreadcrumbMenuLabelProps = SysthemeDropdownMenuLabelProps
export const SysthemeBreadcrumbMenuLabel = SysthemeDropdownMenuLabel

export type SysthemeBreadcrumbMenuSeparatorProps =
  SysthemeDropdownMenuSeparatorProps
export const SysthemeBreadcrumbMenuSeparator = SysthemeDropdownMenuSeparator

export type SysthemeBreadcrumbSegmentRender =
  ReactElement | ((props: ComponentProps<"a">) => ReactElement)

export interface SysthemeBreadcrumbSegment {
  readonly key?: Key | undefined
  readonly label: ReactNode
  readonly href?: string | undefined
  /** Forwarded to `BreadcrumbLink` (when visible) and `SysthemeBreadcrumbMenuItem` (when collapsed). */
  readonly render?: SysthemeBreadcrumbSegmentRender | undefined
  /** Forwarded to `SysthemeBreadcrumbMenuItem` when collapsed; auto-inferred as `true` for native `<button>` `render` elements and `false` for `href` links. */
  readonly nativeButton?: boolean | undefined
  readonly onClick?: MouseEventHandler<HTMLElement> | undefined
  readonly disabled?: boolean | undefined
  /** Defaults to `true` for the final segment unless explicitly set to `false`. */
  readonly current?: boolean | undefined
}

export interface SysthemeBreadcrumbItemsProps<
  TBreakpoint extends string = Breakpoint,
> {
  readonly items: readonly SysthemeBreadcrumbSegment[]
  readonly collapse?: ResponsiveBreadcrumbCollapseInput<TBreakpoint> | undefined
  readonly separator?: ReactNode | undefined
  readonly responsive?:
    ResponsiveOverlayInput<"dropdown", TBreakpoint> | undefined
  readonly ellipsisLabel?: string | undefined
  readonly menuLabel?: string | undefined
  readonly drawerProps?: SysthemeDropdownMenuDrawerProps | undefined
  readonly sheetProps?: SysthemeDropdownMenuSheetProps | undefined
}

function isCurrentSegment(
  segment: SysthemeBreadcrumbSegment,
  index: number,
  totalLength: number,
): boolean {
  return (
    segment.current === true ||
    (index === totalLength - 1 && segment.current !== false)
  )
}

function renderVisibleSegment(
  segment: SysthemeBreadcrumbSegment,
  index: number,
  totalLength: number,
): ReactNode {
  if (isCurrentSegment(segment, index, totalLength)) {
    return <SysthemeBreadcrumbPage>{segment.label}</SysthemeBreadcrumbPage>
  }

  if (segment.disabled) {
    return (
      <SysthemeBreadcrumbLink
        render={DISABLED_BREADCRUMB_LINK_RENDER}
        className="pointer-events-none opacity-50"
      >
        {segment.label}
      </SysthemeBreadcrumbLink>
    )
  }

  const isButtonOnlySegment =
    segment.render === undefined &&
    segment.href === undefined &&
    segment.onClick !== undefined

  if (isButtonOnlySegment) {
    return (
      <SysthemeBreadcrumbLink
        render={BUTTON_ONLY_BREADCRUMB_LINK_RENDER}
        onClick={segment.onClick}
      >
        {segment.label}
      </SysthemeBreadcrumbLink>
    )
  }

  return (
    <SysthemeBreadcrumbLink
      {...(segment.href !== undefined ? { href: segment.href } : {})}
      {...(segment.render !== undefined ? { render: segment.render } : {})}
      {...(segment.onClick !== undefined ? { onClick: segment.onClick } : {})}
    >
      {segment.label}
    </SysthemeBreadcrumbLink>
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
  render: SysthemeBreadcrumbSegmentRender,
  href: string,
): SysthemeBreadcrumbMenuItemProps["render"] {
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
  segment: SysthemeBreadcrumbSegment,
): SysthemeBreadcrumbMenuItemProps["render"] {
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
  segment: SysthemeBreadcrumbSegment,
  itemRender: SysthemeBreadcrumbMenuItemProps["render"],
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
  segment: SysthemeBreadcrumbSegment,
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
    <SysthemeBreadcrumbMenuItem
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
    </SysthemeBreadcrumbMenuItem>
  )
}

export function SysthemeBreadcrumbItems<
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
}: SysthemeBreadcrumbItemsProps<TBreakpoint>) {
  const { head, collapsed, tail, isCollapsed } =
    useResponsiveBreadcrumbCollapse<SysthemeBreadcrumbSegment, string>(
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
              <SysthemeBreadcrumbSeparator>
                {separator}
              </SysthemeBreadcrumbSeparator>
            ) : null}
            <SysthemeBreadcrumbItem>
              {renderVisibleSegment(segment, headIndex, items.length)}
            </SysthemeBreadcrumbItem>
          </Fragment>
        )
      })}
      {isCollapsed ? (
        <Fragment>
          {head.length > 0 ? (
            <SysthemeBreadcrumbSeparator>
              {separator}
            </SysthemeBreadcrumbSeparator>
          ) : null}
          <SysthemeBreadcrumbItem>
            <SysthemeBreadcrumbMenu
              responsive={responsive}
              drawerProps={drawerProps}
              sheetProps={sheetProps}
            >
              <SysthemeBreadcrumbEllipsisTrigger aria-label={ellipsisLabel} />
              <SysthemeBreadcrumbMenuContent
                {...(menuLabel !== undefined
                  ? { "aria-label": menuLabel }
                  : {})}
              >
                <SysthemeBreadcrumbMenuGroup>
                  {collapsed.map((segment, collapsedIndex) =>
                    renderCollapsedSegment(
                      segment,
                      head.length + collapsedIndex,
                      items.length,
                    ),
                  )}
                </SysthemeBreadcrumbMenuGroup>
              </SysthemeBreadcrumbMenuContent>
            </SysthemeBreadcrumbMenu>
          </SysthemeBreadcrumbItem>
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
              <SysthemeBreadcrumbSeparator>
                {separator}
              </SysthemeBreadcrumbSeparator>
            ) : null}
            <SysthemeBreadcrumbItem>
              {renderVisibleSegment(segment, originalIndex, items.length)}
            </SysthemeBreadcrumbItem>
          </Fragment>
        )
      })}
    </>
  )
}
