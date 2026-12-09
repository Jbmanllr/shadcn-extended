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

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never

type SysthemeBreadcrumbContextValue =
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

const DEFAULT_BREADCRUMB_CONTEXT: SysthemeBreadcrumbContextValue =
  Object.freeze({})

const SysthemeBreadcrumbContext = createContext<SysthemeBreadcrumbContextValue>(
  DEFAULT_BREADCRUMB_CONTEXT,
)

function createBreadcrumbContextValue(
  input: SysthemeBreadcrumbContextValue,
): SysthemeBreadcrumbContextValue {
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

export type SysthemeBreadcrumbProps<TBreakpoint extends string = Breakpoint> =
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

export function SysthemeBreadcrumb<TBreakpoint extends string = Breakpoint>(
  props: SysthemeBreadcrumbProps<TBreakpoint>,
) {
  const nextInput: SysthemeBreadcrumbContextValue =
    props.sheetSurface !== undefined
      ? {
          sheetSurface: props.sheetSurface,
          responsive: props.responsive,
        }
      : {
          responsive: props.responsive,
        }
  const {
    responsive,
    sheetSurface,
    children,
    ...breadcrumbProps
  } = props

  const [contextValue, setContextValue] =
    useState<SysthemeBreadcrumbContextValue>(() =>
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
    <SysthemeBreadcrumbContext value={resolvedContextValue}>
      <Breadcrumb {...breadcrumbProps}>{children}</Breadcrumb>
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
>(props: SysthemeBreadcrumbMenuProps<Payload, TBreakpoint>) {
  const breadcrumbContext = use(SysthemeBreadcrumbContext)

  if (props.sheetSurface !== undefined) {
    const { responsive, sheetSurface, sheetProps, children, ...restProps } =
      props
    return (
      <SysthemeDropdownMenu<Payload, string>
        {...restProps}
        responsive={responsive ?? breadcrumbContext.responsive}
        sheetSurface={sheetSurface}
        sheetProps={sheetProps}
      >
        {children}
      </SysthemeDropdownMenu>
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
      <SysthemeDropdownMenu<Payload, string>
        {...restProps}
        responsive={responsive ?? breadcrumbContext.responsive}
        sheetSurface={breadcrumbContext.sheetSurface}
      >
        {children}
      </SysthemeDropdownMenu>
    )
  }

  return (
    <SysthemeDropdownMenu<Payload, string>
      {...restProps}
      responsive={responsive ?? breadcrumbContext.responsive}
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

export function SysthemeBreadcrumbEllipsisTrigger<Payload = unknown>({
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  children,
  ref,
  ...props
}: SysthemeBreadcrumbEllipsisTriggerProps<Payload>) {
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
    <SysthemeDropdownMenuTrigger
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

interface SysthemeBreadcrumbItemsBaseProps<
  TBreakpoint extends string = Breakpoint,
> {
  readonly items: readonly SysthemeBreadcrumbSegment[]
  readonly collapse?: ResponsiveBreadcrumbCollapseInput<TBreakpoint> | undefined
  readonly separator?: ReactNode | undefined
  readonly ellipsisLabel?: string | undefined
  readonly menuLabel?: string | undefined
  readonly drawerProps?: SysthemeDropdownMenuDrawerProps | undefined
}

export type SysthemeBreadcrumbItemsProps<
  TBreakpoint extends string = Breakpoint,
> = SysthemeBreadcrumbItemsBaseProps<TBreakpoint> &
  SheetSurfaceOptInProps<
    "dropdown",
    ActionSheetSheetSurfaceAdapter,
    SysthemeDropdownMenuSheetProps,
    TBreakpoint
  >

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
>(props: SysthemeBreadcrumbItemsProps<TBreakpoint>) {
  const {
    items,
    collapse,
    separator,
    ellipsisLabel = DEFAULT_ELLIPSIS_LABEL,
    menuLabel,
    drawerProps,
  } = props
  const { head, collapsed, tail, isCollapsed } =
    useResponsiveBreadcrumbCollapse<SysthemeBreadcrumbSegment, string>(
      items,
      collapse ?? DEFAULT_BREADCRUMB_COLLAPSE,
    )

  if (items.length === 0) {
    return null
  }

  const tailOffset = items.length - tail.length
  const collapsedMenuChildren = isCollapsed ? (
    <>
      <SysthemeBreadcrumbEllipsisTrigger aria-label={ellipsisLabel} />
      <SysthemeBreadcrumbMenuContent
        {...(menuLabel !== undefined ? { "aria-label": menuLabel } : {})}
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
    </>
  ) : null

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
            {props.sheetSurface !== undefined ? (
              <SysthemeBreadcrumbMenu<unknown, TBreakpoint>
                responsive={props.responsive}
                sheetSurface={props.sheetSurface}
                drawerProps={drawerProps}
                sheetProps={props.sheetProps}
              >
                {collapsedMenuChildren}
              </SysthemeBreadcrumbMenu>
            ) : (
              <SysthemeBreadcrumbMenu<unknown, TBreakpoint>
                responsive={props.responsive}
                drawerProps={drawerProps}
              >
                {collapsedMenuChildren}
              </SysthemeBreadcrumbMenu>
            )}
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
