"use client"

import {
  Fragment,
  cloneElement,
  createContext,
  isValidElement,
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type Key,
  type MouseEventHandler,
  type ReactElement,
  type ReactNode,
} from "react"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { mergeProps } from "@base-ui/react/merge-props"
import { cn } from "cn"

import type { ActionSheetSheetSurfaceAdapter } from "@/components/ui/action-sheet-core"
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
  AdaptiveDropdownMenu,
  AdaptiveDropdownMenuClose,
  AdaptiveDropdownMenuContent,
  AdaptiveDropdownMenuDescription,
  AdaptiveDropdownMenuFooter,
  AdaptiveDropdownMenuGroup,
  AdaptiveDropdownMenuHeader,
  AdaptiveDropdownMenuItem,
  AdaptiveDropdownMenuLabel,
  AdaptiveDropdownMenuSeparator,
  AdaptiveDropdownMenuTitle,
  AdaptiveDropdownMenuTrigger,
  type AdaptiveDropdownMenuCloseProps,
  type AdaptiveDropdownMenuContentProps,
  type AdaptiveDropdownMenuDescriptionProps,
  type AdaptiveDropdownMenuDrawerProps,
  type AdaptiveDropdownMenuFooterProps,
  type AdaptiveDropdownMenuGroupProps,
  type AdaptiveDropdownMenuHeaderProps,
  type AdaptiveDropdownMenuItemProps,
  type AdaptiveDropdownMenuLabelProps,
  type AdaptiveDropdownMenuProps,
  type AdaptiveDropdownMenuSeparatorProps,
  type AdaptiveDropdownMenuSheetProps,
  type AdaptiveDropdownMenuSurface,
  type AdaptiveDropdownMenuTitleProps,
  type AdaptiveDropdownMenuTriggerProps,
} from "@/components/ui/adaptive-dropdown-menu"
import {
  useResponsiveBreadcrumbCollapse,
  type ResponsiveBreadcrumbCollapseInput,
} from "@/hooks/use-responsive-breadcrumb-collapse"
import type {
  ResponsiveOverlayInputWithoutSheet,
  ResponsiveOverlayInputWithSheet,
  SheetSurfaceOptInProps,
} from "@/lib/overlay-surface-contract"
import {
  areResponsiveInputsEqual,
  cloneAndFreezeResponsiveInput,
  type Breakpoint,
} from "@/lib/responsive-engine"

export type AdaptiveBreadcrumbSurface = AdaptiveDropdownMenuSurface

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

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never

type AdaptiveBreadcrumbContextValue =
  | {
      readonly sheetSurface?: undefined
      readonly responsive?:
        ResponsiveOverlayInputWithoutSheet<"dropdown", string> | undefined
    }
  | {
      readonly sheetSurface: ActionSheetSheetSurfaceAdapter
      readonly responsive?:
        ResponsiveOverlayInputWithSheet<"dropdown", string> | undefined
    }

const DEFAULT_BREADCRUMB_CONTEXT: AdaptiveBreadcrumbContextValue =
  Object.freeze({})

const AdaptiveBreadcrumbContext = createContext<AdaptiveBreadcrumbContextValue>(
  DEFAULT_BREADCRUMB_CONTEXT,
)

function createBreadcrumbContextValue(
  input: AdaptiveBreadcrumbContextValue,
): AdaptiveBreadcrumbContextValue {
  if (input.sheetSurface !== undefined) {
    return Object.freeze({
      sheetSurface: input.sheetSurface,
      ...(input.responsive !== undefined
        ? { responsive: cloneAndFreezeResponsiveInput(input.responsive) }
        : {}),
    })
  }
  if (input.responsive === undefined) {
    return DEFAULT_BREADCRUMB_CONTEXT
  }
  return Object.freeze({
    responsive: cloneAndFreezeResponsiveInput(input.responsive),
  })
}

export type AdaptiveBreadcrumbProps<TBreakpoint extends string = Breakpoint> =
  ComponentProps<typeof Breadcrumb> &
    DistributiveOmit<
      SheetSurfaceOptInProps<
        "dropdown",
        ActionSheetSheetSurfaceAdapter,
        never,
        TBreakpoint
      >,
      "sheetProps"
    >

export function AdaptiveBreadcrumb<TBreakpoint extends string = Breakpoint>(
  props: AdaptiveBreadcrumbProps<TBreakpoint>,
) {
  const nextInput: AdaptiveBreadcrumbContextValue =
    props.sheetSurface !== undefined
      ? {
          sheetSurface: props.sheetSurface,
          responsive: props.responsive,
        }
      : {
          responsive: props.responsive,
        }
  const { responsive, sheetSurface, children, ...breadcrumbProps } = props

  const [contextValue, setContextValue] =
    useState<AdaptiveBreadcrumbContextValue>(() =>
      createBreadcrumbContextValue(nextInput),
    )

  const isSameContext =
    Object.is(contextValue.sheetSurface, sheetSurface) &&
    areResponsiveInputsEqual(contextValue.responsive, responsive)
  const resolvedContextValue = isSameContext
    ? contextValue
    : createBreadcrumbContextValue(nextInput)

  if (!isSameContext) {
    setContextValue(resolvedContextValue)
  }

  return (
    <AdaptiveBreadcrumbContext value={resolvedContextValue}>
      <Breadcrumb {...breadcrumbProps}>{children}</Breadcrumb>
    </AdaptiveBreadcrumbContext>
  )
}

export type AdaptiveBreadcrumbListProps = ComponentProps<typeof BreadcrumbList>
export const AdaptiveBreadcrumbList = BreadcrumbList

export type AdaptiveBreadcrumbItemProps = ComponentProps<typeof BreadcrumbItem>
export const AdaptiveBreadcrumbItem = BreadcrumbItem

export type AdaptiveBreadcrumbLinkProps = ComponentProps<typeof BreadcrumbLink>
export const AdaptiveBreadcrumbLink = BreadcrumbLink

export type AdaptiveBreadcrumbPageProps = ComponentProps<typeof BreadcrumbPage>
export const AdaptiveBreadcrumbPage = BreadcrumbPage

export type AdaptiveBreadcrumbSeparatorProps = ComponentProps<
  typeof BreadcrumbSeparator
>
export function AdaptiveBreadcrumbSeparator({
  children,
  className,
  ...props
}: AdaptiveBreadcrumbSeparatorProps) {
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

export type AdaptiveBreadcrumbEllipsisProps = ComponentProps<
  typeof BreadcrumbEllipsis
>
export const AdaptiveBreadcrumbEllipsis = BreadcrumbEllipsis

export type AdaptiveBreadcrumbMenuProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> = AdaptiveDropdownMenuProps<Payload, TBreakpoint>

export function AdaptiveBreadcrumbMenu<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>(props: AdaptiveBreadcrumbMenuProps<Payload, TBreakpoint>) {
  const breadcrumbContext = use(AdaptiveBreadcrumbContext)

  if (props.sheetSurface !== undefined) {
    const { responsive, sheetSurface, sheetProps, children, ...restProps } =
      props
    return (
      <AdaptiveDropdownMenu<Payload, string>
        {...restProps}
        responsive={responsive ?? breadcrumbContext.responsive}
        sheetSurface={sheetSurface}
        sheetProps={sheetProps}
      >
        {children}
      </AdaptiveDropdownMenu>
    )
  }

  const {
    responsive,
    sheetSurface: _omittedSheetSurface,
    sheetProps: _omittedSheetProps,
    children,
    ...restProps
  } = props

  if (breadcrumbContext.sheetSurface !== undefined) {
    return (
      <AdaptiveDropdownMenu<Payload, string>
        {...restProps}
        responsive={responsive ?? breadcrumbContext.responsive}
        sheetSurface={breadcrumbContext.sheetSurface}
      >
        {children}
      </AdaptiveDropdownMenu>
    )
  }

  return (
    <AdaptiveDropdownMenu<Payload, string>
      {...restProps}
      responsive={responsive ?? breadcrumbContext.responsive}
    >
      {children}
    </AdaptiveDropdownMenu>
  )
}

export type AdaptiveBreadcrumbMenuTriggerProps<Payload = unknown> =
  AdaptiveDropdownMenuTriggerProps<Payload>
export const AdaptiveBreadcrumbMenuTrigger = AdaptiveDropdownMenuTrigger

export interface AdaptiveBreadcrumbEllipsisTriggerProps<
  Payload = unknown,
> extends Omit<
  AdaptiveDropdownMenuTriggerProps<Payload>,
  "render" | "className"
> {
  readonly className?: string | undefined
}

type StaticChildrenLabelState =
  "has-text" | "needs-fallback" | "opaque-component"

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect

function hasNonEmptyStringProp(value: unknown): boolean {
  return typeof value === "string" && value.trim().length > 0
}

function classifyStaticChildrenLabel(
  node: ReactNode,
): StaticChildrenLabelState {
  if (typeof node === "string") {
    return node.trim().length > 0 ? "has-text" : "needs-fallback"
  }
  if (typeof node === "number" || typeof node === "bigint") {
    return "has-text"
  }
  if (Array.isArray(node)) {
    let sawOpaque = false
    for (const child of node) {
      const state = classifyStaticChildrenLabel(child)
      if (state === "has-text") {
        return "has-text"
      }
      if (state === "opaque-component") {
        sawOpaque = true
      }
    }
    return sawOpaque ? "opaque-component" : "needs-fallback"
  }
  if (
    isValidElement<{
      "aria-hidden"?: boolean | "true" | "false"
      "aria-label"?: string
      "aria-labelledby"?: string
      alt?: string
      children?: ReactNode
    }>(node)
  ) {
    const ariaHidden = node.props["aria-hidden"]
    if (ariaHidden === true || ariaHidden === "true") {
      return "needs-fallback"
    }
    if (node.type === Fragment) {
      return classifyStaticChildrenLabel(node.props.children)
    }
    if (
      hasNonEmptyStringProp(node.props["aria-label"]) ||
      hasNonEmptyStringProp(node.props["aria-labelledby"]) ||
      hasNonEmptyStringProp(node.props.alt)
    ) {
      return "has-text"
    }
    if (typeof node.type === "string") {
      return classifyStaticChildrenLabel(node.props.children)
    }
    const childState = classifyStaticChildrenLabel(node.props.children)
    return childState === "has-text" ? "has-text" : "opaque-component"
  }
  return "needs-fallback"
}

function hasAccessibleElementContent(node: Node): boolean {
  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType === 3) {
      if ((child.nodeValue ?? "").trim().length > 0) {
        return true
      }
      continue
    }
    if (child.nodeType === 1) {
      const el = child as Element
      if (
        el.getAttribute("aria-hidden") === "true" ||
        el.hasAttribute("hidden")
      ) {
        continue
      }
      const ariaLabel = el.getAttribute("aria-label")
      const ariaLabelledBy = el.getAttribute("aria-labelledby")
      const alt = el.getAttribute("alt")
      if (
        (ariaLabel !== null && ariaLabel.trim().length > 0) ||
        (ariaLabelledBy !== null && ariaLabelledBy.trim().length > 0) ||
        (alt !== null && alt.trim().length > 0)
      ) {
        return true
      }
      if (hasAccessibleElementContent(el)) {
        return true
      }
    }
  }
  return false
}

function createOpaqueFallbackStore() {
  let value = false
  const listeners = new Set<() => void>()
  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getSnapshot: () => value,
    getServerSnapshot: () => false,
    setValue(next: boolean) {
      if (value === next) {
        return
      }
      value = next
      for (const listener of [...listeners]) {
        if (listeners.has(listener)) {
          listener()
        }
      }
    },
  }
}

export function AdaptiveBreadcrumbEllipsisTrigger<Payload = unknown>({
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  children,
  ref,
  ...props
}: AdaptiveBreadcrumbEllipsisTriggerProps<Payload>) {
  const [opaqueFallbackStore] = useState(createOpaqueFallbackStore)
  const needsOpaqueFallback = useSyncExternalStore(
    opaqueFallbackStore.subscribe,
    opaqueFallbackStore.getSnapshot,
    opaqueFallbackStore.getServerSnapshot,
  )
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const attachTriggerRef = useCallback(
    (node: HTMLButtonElement | null) => {
      triggerRef.current = node
      if (typeof ref === "function") {
        const cleanup = ref(node)
        return () => {
          triggerRef.current = null
          if (typeof cleanup === "function") {
            cleanup()
          } else {
            ref(null)
          }
        }
      }
      if (ref !== undefined && ref !== null) {
        ref.current = node
        return () => {
          triggerRef.current = null
          ref.current = null
        }
      }
      return () => {
        triggerRef.current = null
      }
    },
    [ref],
  )

  const staticLabelState: StaticChildrenLabelState =
    ariaLabel === undefined && ariaLabelledBy === undefined
      ? classifyStaticChildrenLabel(children)
      : "has-text"
  const needsRuntimeCheck = staticLabelState === "opaque-component"

  useIsomorphicLayoutEffect(() => {
    if (!needsRuntimeCheck) {
      opaqueFallbackStore.setValue(false)
      return
    }
    const el = triggerRef.current
    if (el === null) {
      return
    }
    const sync = () => {
      opaqueFallbackStore.setValue(!hasAccessibleElementContent(el))
    }
    sync()
    if (typeof MutationObserver === "undefined") {
      return
    }
    const observer = new MutationObserver(sync)
    observer.observe(el, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: [
        "aria-hidden",
        "aria-label",
        "aria-labelledby",
        "alt",
        "hidden",
      ],
    })
    return () => {
      observer.disconnect()
    }
  }, [children, needsRuntimeCheck, opaqueFallbackStore])

  const resolvedAriaLabel =
    ariaLabel !== undefined
      ? ariaLabel
      : ariaLabelledBy !== undefined || staticLabelState === "has-text"
        ? undefined
        : staticLabelState === "needs-fallback" || needsOpaqueFallback
          ? DEFAULT_ELLIPSIS_LABEL
          : undefined

  return (
    <AdaptiveDropdownMenuTrigger
      ref={attachTriggerRef}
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
    </AdaptiveDropdownMenuTrigger>
  )
}

export type AdaptiveBreadcrumbMenuHeaderProps = AdaptiveDropdownMenuHeaderProps
export const AdaptiveBreadcrumbMenuHeader = AdaptiveDropdownMenuHeader

export type AdaptiveBreadcrumbMenuTitleProps = AdaptiveDropdownMenuTitleProps
export const AdaptiveBreadcrumbMenuTitle = AdaptiveDropdownMenuTitle

export type AdaptiveBreadcrumbMenuDescriptionProps =
  AdaptiveDropdownMenuDescriptionProps
export const AdaptiveBreadcrumbMenuDescription = AdaptiveDropdownMenuDescription

export type AdaptiveBreadcrumbMenuFooterProps = AdaptiveDropdownMenuFooterProps
export const AdaptiveBreadcrumbMenuFooter = AdaptiveDropdownMenuFooter

export type AdaptiveBreadcrumbMenuCloseProps = AdaptiveDropdownMenuCloseProps
export const AdaptiveBreadcrumbMenuClose = AdaptiveDropdownMenuClose

export type AdaptiveBreadcrumbMenuContentProps =
  AdaptiveDropdownMenuContentProps

export function AdaptiveBreadcrumbMenuContent({
  align = "start",
  defaultAriaLabel = DEFAULT_MENU_LABEL,
  children,
  ...props
}: AdaptiveBreadcrumbMenuContentProps) {
  return (
    <AdaptiveDropdownMenuContent
      align={align}
      defaultAriaLabel={defaultAriaLabel}
      {...props}
    >
      {children}
    </AdaptiveDropdownMenuContent>
  )
}

export type AdaptiveBreadcrumbMenuGroupProps = AdaptiveDropdownMenuGroupProps
export const AdaptiveBreadcrumbMenuGroup = AdaptiveDropdownMenuGroup

export type AdaptiveBreadcrumbMenuItemProps = AdaptiveDropdownMenuItemProps
export const AdaptiveBreadcrumbMenuItem = AdaptiveDropdownMenuItem

export type AdaptiveBreadcrumbMenuLabelProps = AdaptiveDropdownMenuLabelProps
export const AdaptiveBreadcrumbMenuLabel = AdaptiveDropdownMenuLabel

export type AdaptiveBreadcrumbMenuSeparatorProps =
  AdaptiveDropdownMenuSeparatorProps
export const AdaptiveBreadcrumbMenuSeparator = AdaptiveDropdownMenuSeparator

export type AdaptiveBreadcrumbSegmentRender =
  ReactElement | ((props: ComponentProps<"a">) => ReactElement)

export interface AdaptiveBreadcrumbSegment {
  readonly key?: Key | undefined
  readonly label: ReactNode
  readonly href?: string | undefined
  /** Forwarded to `BreadcrumbLink` (when visible) and `AdaptiveBreadcrumbMenuItem` (when collapsed). */
  readonly render?: AdaptiveBreadcrumbSegmentRender | undefined
  /** Forwarded to `AdaptiveBreadcrumbMenuItem` when collapsed; auto-inferred as `true` for native `<button>` `render` elements and `false` for `href` links. */
  readonly nativeButton?: boolean | undefined
  readonly onClick?: MouseEventHandler<HTMLElement> | undefined
  readonly disabled?: boolean | undefined
  /** Defaults to `true` for the final segment unless explicitly set to `false`. */
  readonly current?: boolean | undefined
}

interface AdaptiveBreadcrumbItemsBaseProps<
  TBreakpoint extends string = Breakpoint,
> {
  readonly items: readonly AdaptiveBreadcrumbSegment[]
  readonly collapse?: ResponsiveBreadcrumbCollapseInput<TBreakpoint> | undefined
  readonly separator?: ReactNode | undefined
  readonly ellipsisLabel?: string | undefined
  readonly menuLabel?: string | undefined
  readonly drawerProps?: AdaptiveDropdownMenuDrawerProps | undefined
}

export type AdaptiveBreadcrumbItemsProps<
  TBreakpoint extends string = Breakpoint,
> = AdaptiveBreadcrumbItemsBaseProps<TBreakpoint> &
  SheetSurfaceOptInProps<
    "dropdown",
    ActionSheetSheetSurfaceAdapter,
    AdaptiveDropdownMenuSheetProps,
    TBreakpoint
  >

function isCurrentSegment(
  segment: AdaptiveBreadcrumbSegment,
  index: number,
  totalLength: number,
): boolean {
  return (
    segment.current === true ||
    (index === totalLength - 1 && segment.current !== false)
  )
}

function renderVisibleSegment(
  segment: AdaptiveBreadcrumbSegment,
  index: number,
  totalLength: number,
): ReactNode {
  if (isCurrentSegment(segment, index, totalLength)) {
    return <AdaptiveBreadcrumbPage>{segment.label}</AdaptiveBreadcrumbPage>
  }

  if (segment.disabled) {
    return (
      <AdaptiveBreadcrumbLink
        render={DISABLED_BREADCRUMB_LINK_RENDER}
        className="pointer-events-none opacity-50"
      >
        {segment.label}
      </AdaptiveBreadcrumbLink>
    )
  }

  const isButtonOnlySegment =
    segment.render === undefined &&
    segment.href === undefined &&
    segment.onClick !== undefined

  if (isButtonOnlySegment) {
    return (
      <AdaptiveBreadcrumbLink
        render={BUTTON_ONLY_BREADCRUMB_LINK_RENDER}
        onClick={segment.onClick}
      >
        {segment.label}
      </AdaptiveBreadcrumbLink>
    )
  }

  return (
    <AdaptiveBreadcrumbLink
      {...(segment.href !== undefined ? { href: segment.href } : {})}
      {...(segment.render !== undefined ? { render: segment.render } : {})}
      {...(segment.onClick !== undefined ? { onClick: segment.onClick } : {})}
    >
      {segment.label}
    </AdaptiveBreadcrumbLink>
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
  render: AdaptiveBreadcrumbSegmentRender,
  href: string,
): AdaptiveBreadcrumbMenuItemProps["render"] {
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
  segment: AdaptiveBreadcrumbSegment,
): AdaptiveBreadcrumbMenuItemProps["render"] {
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
  segment: AdaptiveBreadcrumbSegment,
  itemRender: AdaptiveBreadcrumbMenuItemProps["render"],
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
  segment: AdaptiveBreadcrumbSegment,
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
    <AdaptiveBreadcrumbMenuItem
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
    </AdaptiveBreadcrumbMenuItem>
  )
}

export function AdaptiveBreadcrumbItems<
  TBreakpoint extends string = Breakpoint,
>(props: AdaptiveBreadcrumbItemsProps<TBreakpoint>) {
  const {
    items,
    collapse,
    separator,
    ellipsisLabel = DEFAULT_ELLIPSIS_LABEL,
    menuLabel,
    drawerProps,
  } = props
  const { head, collapsed, tail, isCollapsed } =
    useResponsiveBreadcrumbCollapse<AdaptiveBreadcrumbSegment, string>(
      items,
      collapse ?? DEFAULT_BREADCRUMB_COLLAPSE,
    )

  if (items.length === 0) {
    return null
  }

  const tailOffset = items.length - tail.length
  const collapsedMenuChildren = isCollapsed ? (
    <>
      <AdaptiveBreadcrumbEllipsisTrigger aria-label={ellipsisLabel} />
      <AdaptiveBreadcrumbMenuContent
        {...(menuLabel !== undefined ? { "aria-label": menuLabel } : {})}
      >
        <AdaptiveBreadcrumbMenuGroup>
          {collapsed.map((segment, collapsedIndex) =>
            renderCollapsedSegment(
              segment,
              head.length + collapsedIndex,
              items.length,
            ),
          )}
        </AdaptiveBreadcrumbMenuGroup>
      </AdaptiveBreadcrumbMenuContent>
    </>
  ) : null

  return (
    <>
      {head.map((segment, headIndex) => {
        const itemKey = segment.key ?? headIndex
        return (
          <Fragment key={itemKey}>
            {headIndex > 0 ? (
              <AdaptiveBreadcrumbSeparator>
                {separator}
              </AdaptiveBreadcrumbSeparator>
            ) : null}
            <AdaptiveBreadcrumbItem>
              {renderVisibleSegment(segment, headIndex, items.length)}
            </AdaptiveBreadcrumbItem>
          </Fragment>
        )
      })}
      {isCollapsed ? (
        <Fragment>
          {head.length > 0 ? (
            <AdaptiveBreadcrumbSeparator>
              {separator}
            </AdaptiveBreadcrumbSeparator>
          ) : null}
          <AdaptiveBreadcrumbItem>
            {props.sheetSurface !== undefined ? (
              <AdaptiveBreadcrumbMenu<unknown, TBreakpoint>
                responsive={props.responsive}
                sheetSurface={props.sheetSurface}
                drawerProps={drawerProps}
                sheetProps={props.sheetProps}
              >
                {collapsedMenuChildren}
              </AdaptiveBreadcrumbMenu>
            ) : (
              <AdaptiveBreadcrumbMenu<unknown, TBreakpoint>
                responsive={props.responsive}
                drawerProps={drawerProps}
              >
                {collapsedMenuChildren}
              </AdaptiveBreadcrumbMenu>
            )}
          </AdaptiveBreadcrumbItem>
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
              <AdaptiveBreadcrumbSeparator>
                {separator}
              </AdaptiveBreadcrumbSeparator>
            ) : null}
            <AdaptiveBreadcrumbItem>
              {renderVisibleSegment(segment, originalIndex, items.length)}
            </AdaptiveBreadcrumbItem>
          </Fragment>
        )
      })}
    </>
  )
}
