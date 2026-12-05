"use client"

import {
  createContext,
  isValidElement,
  use,
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type HTMLAttributes,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
} from "react"
import { createPortal } from "react-dom"
import type { Accordion as AccordionPrimitive } from "@base-ui/react/accordion"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import type { NavigationMenu as NavigationMenuPrimitive } from "@base-ui/react/navigation-menu"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import {
  NavigationMenuContent,
  NavigationMenuIndicator,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuPositioner,
  NavigationMenuTrigger,
} from "@/components/ui/navigation-menu"
import {
  ActionSheetDescription,
  ActionSheetFooter,
  ActionSheetHeader,
  ActionSheetTitle,
} from "@/components/ui/responsive-action-sheet"
import {
  InNavigationContentContext,
  NativeNavigationMenuList,
  NavigationItemDisabledContext,
  NavigationLandmarkContext,
  normalizeScalarValue,
  ResponsiveNavigationMenuStateContext,
  ResponsiveNavigationMenuStaticContext,
  useAdaptedChromeSurface,
  useAdaptedSurfaceEdge,
  useRequiredContext,
  type NavigationRenderProp,
  type ResponsiveNavigationMenuChangeEventDetails,
  type ResponsiveNavigationMenuContentProps,
  type ResponsiveNavigationMenuItemProps,
  type ResponsiveNavigationMenuRootState,
  type ResponsiveNavigationMenuSurface,
  type ResponsiveNavigationMenuTriggerProps,
} from "@/components/ui/responsive-navigation-menu-core"
import {
  createOverlayChangeEventDetails,
  ResponsiveAdaptedOverlayTrigger,
  ResponsiveDrawerContentShell,
  ResponsiveOverlayBody,
  ResponsiveSheetContentShell,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useSyncedRenderElementId,
  useTitleRegistry,
  type ResponsiveOverlayFinalFocus,
} from "@/components/ui/responsive-overlay"
import { useBarRetractionLockContext } from "@/lib/bar-retraction-lock-context"
import {
  useNavIndicator,
  type NavIndicatorActivePolicy,
  type NavIndicatorState,
} from "@/hooks/use-nav-indicator"

const ACCORDION_CONTENT_CLASS =
  "w-full max-w-full overflow-x-clip px-2 pb-2 [&>*]:max-w-full [&_a]:no-underline"

const ADAPTED_LINK_BASE_CLASS =
  "flex min-h-11 w-full items-center gap-2 text-sm text-foreground no-underline outline-none transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 data-active:bg-muted/50 data-active:hover:bg-muted [&_svg:not([class*='size-'])]:size-4"

const ADAPTED_LINK_IN_CONTENT_CLASS = `${ADAPTED_LINK_BASE_CLASS} rounded-md p-2`
const ADAPTED_LINK_TOP_LEVEL_CLASS = `${ADAPTED_LINK_BASE_CLASS} rounded-lg px-3 py-2 font-medium`

const DEFAULT_ACCORDION_LIST_ELEMENT = <ul />
const DEFAULT_ACCORDION_ITEM_ELEMENT = <li />

interface NavigationPanelSlotsContextValue {
  readonly leadingSlot: HTMLDivElement | null
  readonly trailingSlot: HTMLDivElement | null
  readonly showCloseButton: boolean
  readonly registerTitle: (id?: string) => () => void
  readonly registerLeading: () => () => void
}

const ResponsiveNavigationMenuPanelPresenceContext =
  createContext<boolean>(false)
const NavigationPanelSlotsContext =
  createContext<NavigationPanelSlotsContextValue | null>(null)
const NavigationInsideHeaderContext = createContext<boolean>(false)

export function useNavigationPanelShowCloseButton(): boolean {
  const slots = use(NavigationPanelSlotsContext)
  return slots?.showCloseButton ?? true
}

function createLinkClickHandler(
  closeOnClick: boolean,
  closeAll: (details?: ResponsiveNavigationMenuChangeEventDetails) => void,
  onClick?: ((event: MouseEvent<HTMLAnchorElement>) => void) | undefined,
): (event: MouseEvent<HTMLAnchorElement>) => void {
  return (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event)
    if (
      !closeOnClick ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return
    }
    closeAll(
      createOverlayChangeEventDetails({
        reason: "link-press",
        event: event.nativeEvent,
      }),
    )
  }
}

export interface ResponsiveNavigationMenuMobileTriggerProps extends Omit<
  ComponentProps<"button">,
  "className" | "style" | "ref"
> {
  readonly ref?: Ref<HTMLButtonElement> | undefined
  readonly className?: string | undefined
  readonly style?: CSSProperties | undefined
  readonly nativeButton?: boolean | undefined
  readonly render?: NavigationRenderProp
}

export function ResponsiveNavigationMenuMobileTrigger({
  ref,
  ...props
}: ResponsiveNavigationMenuMobileTriggerProps) {
  const staticCtx = useRequiredContext(
    ResponsiveNavigationMenuStaticContext,
    "ResponsiveNavigationMenuMobileTrigger",
  )
  const { setTriggerElement } = staticCtx
  const mergedRef = useMergedRefs<HTMLButtonElement>(setTriggerElement, ref)

  if (staticCtx.isNested || staticCtx.resolved.surface === "navigation-menu") {
    return null
  }

  return (
    <ResponsiveAdaptedOverlayTrigger
      surface={staticCtx.resolved.surface}
      edge={staticCtx.resolved.edge}
      ref={mergedRef}
      data-navigation-menu-part="mobile-trigger"
      {...props}
    />
  )
}

export interface ResponsiveNavigationMenuPanelProps extends Omit<
  ComponentProps<"div">,
  "className" | "ref"
> {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly className?: string | undefined
  readonly showCloseButton?: boolean | undefined
  readonly initialFocus?: DrawerPrimitive.Popup.Props["initialFocus"]
  readonly finalFocus?: ResponsiveOverlayFinalFocus | undefined
}

function NavigationOverlayShell({
  ref,
  className,
  showCloseButton = true,
  initialFocus,
  finalFocus,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  children,
  ...props
}: ResponsiveNavigationMenuPanelProps & {
  readonly children: ReactNode
}) {
  const staticCtx = useRequiredContext(
    ResponsiveNavigationMenuStaticContext,
    "ResponsiveNavigationMenuPanel",
  )
  const stateCtx = useRequiredContext(
    ResponsiveNavigationMenuStateContext,
    "ResponsiveNavigationMenuPanel",
  )
  const landmark = use(NavigationLandmarkContext)
  const titleRegistry = useTitleRegistry()
  const [leadingCount, setLeadingCount] = useState(0)
  const [leadingSlot, setLeadingSlot] = useState<HTMLDivElement | null>(null)
  const [trailingSlot, setTrailingSlot] = useState<HTMLDivElement | null>(null)

  const registerLeading = useCallback(() => {
    setLeadingCount((count) => count + 1)
    let released = false
    return () => {
      if (released) {
        return
      }
      released = true
      setLeadingCount((count) => Math.max(0, count - 1))
    }
  }, [])

  const slotsContextValue = useMemo<NavigationPanelSlotsContextValue>(
    () => ({
      leadingSlot,
      trailingSlot,
      showCloseButton,
      registerTitle: titleRegistry.registerTitle,
      registerLeading,
    }),
    [
      leadingSlot,
      registerLeading,
      showCloseButton,
      titleRegistry.registerTitle,
      trailingSlot,
    ],
  )

  const explicitPanelAriaLabel =
    ariaLabel !== undefined && ariaLabel.trim().length > 0
      ? ariaLabel
      : undefined
  const explicitRootAriaLabel =
    staticCtx.navAriaLabel !== undefined &&
    staticCtx.navAriaLabel.trim().length > 0
      ? staticCtx.navAriaLabel
      : undefined
  const resolvedAriaLabelledBy =
    ariaLabelledBy ??
    (explicitPanelAriaLabel === undefined
      ? staticCtx.navAriaLabelledBy
      : undefined)
  let resolvedAriaLabel: string | undefined = explicitPanelAriaLabel
  if (
    resolvedAriaLabel === undefined &&
    resolvedAriaLabelledBy === undefined &&
    !titleRegistry.hasMountedTitle
  ) {
    resolvedAriaLabel = explicitRootAriaLabel ?? "Navigation"
  }

  const isNavBodyLandmark =
    landmark.render === undefined ||
    landmark.navProps.role !== undefined ||
    (isValidElement(landmark.render) &&
      (landmark.render.type === "nav" ||
        landmark.render.type === "section" ||
        landmark.render.type === "aside"))

  let navLandmarkAriaProps: {
    readonly "aria-labelledby"?: string | undefined
    readonly "aria-label"?: string | undefined
  } = {}
  if (isNavBodyLandmark) {
    if (resolvedAriaLabelledBy !== undefined) {
      navLandmarkAriaProps = { "aria-labelledby": resolvedAriaLabelledBy }
    } else if (explicitPanelAriaLabel !== undefined) {
      navLandmarkAriaProps = { "aria-label": explicitPanelAriaLabel }
    } else if (explicitRootAriaLabel !== undefined) {
      navLandmarkAriaProps = { "aria-label": explicitRootAriaLabel }
    } else if (titleRegistry.titleId !== null) {
      navLandmarkAriaProps = { "aria-labelledby": titleRegistry.titleId }
    }
  }

  const navBody = useRender<ResponsiveNavigationMenuRootState, HTMLElement>({
    defaultTagName: "nav",
    render: landmark.render,
    ref: landmark.ref,
    state: { open: stateCtx.open, nested: false },
    props: {
      ...landmark.navProps,
      ...navLandmarkAriaProps,
      className: "flex w-full flex-col",
      children,
    },
  })

  const { surface, edge } = useAdaptedSurfaceEdge(staticCtx.resolved)
  const commonShellProps = {
    ref,
    edge,
    open: stateCtx.open,
    componentName: "ResponsiveNavigationMenu" as const,
    warnMissingAccessibleName: false,
    innerDataSlot: "responsive-navigation-menu-inner" as const,
    initialFocus,
    finalFocus: staticCtx.resolveFinalFocus(finalFocus),
    className,
    ...(resolvedAriaLabel !== undefined
      ? { "aria-label": resolvedAriaLabel }
      : {}),
    ...(resolvedAriaLabelledBy !== undefined
      ? { "aria-labelledby": resolvedAriaLabelledBy }
      : {}),
    ...props,
  }

  const needsSheetCloseClearance = leadingCount === 0 && showCloseButton

  const leadingSlotNode = (
    <div
      ref={setLeadingSlot}
      data-slot="responsive-navigation-menu-leading-slot"
      className="contents"
    />
  )

  const trailingSlotNode = (
    <div
      ref={setTrailingSlot}
      data-slot="responsive-navigation-menu-trailing-slot"
      className="contents"
    />
  )

  return (
    <ResponsiveNavigationMenuPanelPresenceContext value={true}>
      <NavigationPanelSlotsContext value={slotsContextValue}>
        {surface === "drawer" ? (
          <ResponsiveDrawerContentShell {...commonShellProps}>
            {leadingSlotNode}
            <ResponsiveOverlayBody dataSlot="responsive-navigation-menu-body">
              {navBody}
            </ResponsiveOverlayBody>
            {trailingSlotNode}
          </ResponsiveDrawerContentShell>
        ) : (
          <ResponsiveSheetContentShell
            modal={staticCtx.modal}
            showCloseButton={showCloseButton}
            {...commonShellProps}
          >
            {staticCtx.drilldown !== null ? (
              <staticCtx.drilldown.SheetBody
                controller={staticCtx.drilldown.controller}
                leadingSlot={leadingSlotNode}
                body={navBody}
                trailingSlot={trailingSlotNode}
                needsSheetCloseClearance={needsSheetCloseClearance}
              />
            ) : (
              <>
                {leadingSlotNode}
                <ResponsiveOverlayBody
                  dataSlot="responsive-navigation-menu-body"
                  className={cn(needsSheetCloseClearance && "pt-12")}
                >
                  {navBody}
                </ResponsiveOverlayBody>
                {trailingSlotNode}
              </>
            )}
          </ResponsiveSheetContentShell>
        )}
      </NavigationPanelSlotsContext>
    </ResponsiveNavigationMenuPanelPresenceContext>
  )
}

export function ResponsiveNavigationMenuPanel({
  children,
  ...props
}: ResponsiveNavigationMenuPanelProps) {
  const staticCtx = useRequiredContext(
    ResponsiveNavigationMenuStaticContext,
    "ResponsiveNavigationMenuPanel",
  )

  if (staticCtx.resolved.surface === "navigation-menu" || staticCtx.isNested) {
    return <>{children}</>
  }

  return <NavigationOverlayShell {...props}>{children}</NavigationOverlayShell>
}

function renderInOptionalSlot(
  content: ReactNode,
  hasSlotHost: boolean,
  targetSlot: HTMLDivElement | null | undefined,
): ReactNode {
  if (!hasSlotHost) {
    return content
  }
  if (targetSlot !== null && targetSlot !== undefined) {
    return createPortal(content, targetSlot)
  }
  return typeof document === "undefined" ? content : null
}

export type ResponsiveNavigationMenuHeaderProps = ComponentProps<"div">
export function ResponsiveNavigationMenuHeader({
  children,
  ...props
}: ResponsiveNavigationMenuHeaderProps) {
  const chrome = useAdaptedChromeSurface("ResponsiveNavigationMenuHeader")
  const slots = use(NavigationPanelSlotsContext)
  const isAdapted = chrome !== null
  const registerLeading = slots?.registerLeading

  useIsomorphicLayoutEffect(() => {
    if (!isAdapted || registerLeading === undefined) {
      return
    }
    return registerLeading()
  }, [isAdapted, registerLeading])

  if (chrome === null) {
    return null
  }

  const content = (
    <NavigationInsideHeaderContext value={true}>
      <ActionSheetHeader
        {...chrome}
        clearSheetCloseButton={
          chrome.surface === "sheet" && (slots?.showCloseButton ?? true)
        }
        {...props}
      >
        {children}
      </ActionSheetHeader>
    </NavigationInsideHeaderContext>
  )

  return renderInOptionalSlot(content, slots !== null, slots?.leadingSlot)
}

export type ResponsiveNavigationMenuTitleProps = Omit<
  DrawerPrimitive.Title.Props,
  "className"
> & { readonly className?: string | undefined }

export function ResponsiveNavigationMenuTitle({
  id,
  render,
  ref,
  ...props
}: ResponsiveNavigationMenuTitleProps) {
  const chrome = useAdaptedChromeSurface("ResponsiveNavigationMenuTitle")
  const slots = use(NavigationPanelSlotsContext)
  const insideHeader = use(NavigationInsideHeaderContext)

  const isAdapted = chrome !== null
  const needsSlotPortal = !insideHeader && slots !== null
  const canRender =
    isAdapted && (!needsSlotPortal || slots.leadingSlot !== null)
  const {
    fallbackId,
    syncedId,
    ref: syncedRef,
  } = useSyncedRenderElementId<HTMLHeadingElement>({
    render,
    id,
    ref,
    ready: canRender,
  })
  const registerTitle = slots?.registerTitle
  const registerLeading = slots?.registerLeading

  useIsomorphicLayoutEffect(() => {
    if (!isAdapted || registerTitle === undefined) {
      return
    }
    return registerTitle(syncedId)
  }, [isAdapted, registerTitle, syncedId])

  useIsomorphicLayoutEffect(() => {
    if (!isAdapted || insideHeader || registerLeading === undefined) {
      return
    }
    return registerLeading()
  }, [insideHeader, isAdapted, registerLeading])

  if (chrome === null) {
    return null
  }

  const content = (
    <ActionSheetTitle
      ref={syncedRef}
      {...chrome}
      id={fallbackId}
      render={render}
      {...props}
    />
  )

  return renderInOptionalSlot(content, needsSlotPortal, slots?.leadingSlot)
}

export type ResponsiveNavigationMenuDescriptionProps = Omit<
  DrawerPrimitive.Description.Props,
  "className"
> & { readonly className?: string | undefined }

export function ResponsiveNavigationMenuDescription(
  props: ResponsiveNavigationMenuDescriptionProps,
) {
  const chrome = useAdaptedChromeSurface("ResponsiveNavigationMenuDescription")
  const slots = use(NavigationPanelSlotsContext)
  const insideHeader = use(NavigationInsideHeaderContext)
  const isAdapted = chrome !== null
  const registerLeading = slots?.registerLeading

  useIsomorphicLayoutEffect(() => {
    if (!isAdapted || insideHeader || registerLeading === undefined) {
      return
    }
    return registerLeading()
  }, [insideHeader, isAdapted, registerLeading])

  if (chrome === null) {
    return null
  }

  const content = <ActionSheetDescription {...chrome} {...props} />

  return renderInOptionalSlot(
    content,
    !insideHeader && slots !== null,
    slots?.leadingSlot,
  )
}

export type ResponsiveNavigationMenuFooterProps = ComponentProps<"div">
export function ResponsiveNavigationMenuFooter(
  props: ResponsiveNavigationMenuFooterProps,
) {
  const chrome = useAdaptedChromeSurface("ResponsiveNavigationMenuFooter")
  const slots = use(NavigationPanelSlotsContext)

  if (chrome === null) {
    return null
  }

  const content = <ActionSheetFooter {...chrome} {...props} />

  return renderInOptionalSlot(content, slots !== null, slots?.trailingSlot)
}

export interface ResponsiveNavigationMenuListProps extends Omit<
  ComponentProps<"ul">,
  "className" | "ref"
> {
  readonly ref?: Ref<HTMLUListElement> | undefined
  readonly className?: string | undefined
  readonly render?: NavigationRenderProp
  readonly indicator?: boolean | undefined
  readonly indicatorActivePolicy?: NavIndicatorActivePolicy | undefined
  readonly onIndicatorChange?: ((state: NavIndicatorState) => void) | undefined
}

function DrilldownListElement({
  surface,
  isNested,
  className,
  render,
  ref,
  children,
  props,
}: {
  readonly surface: "drawer" | "sheet"
  readonly isNested: boolean
  readonly className: string | undefined
  readonly render: NavigationRenderProp
  readonly ref: Ref<HTMLUListElement> | undefined
  readonly children: ReactNode
  readonly props: Omit<
    ResponsiveNavigationMenuListProps,
    | "className"
    | "ref"
    | "render"
    | "children"
    | "indicator"
    | "indicatorActivePolicy"
    | "onIndicatorChange"
  >
}) {
  return useRender({
    defaultTagName: "ul",
    render,
    ref,
    props: {
      "data-slot": "responsive-navigation-menu-list",
      "data-surface": surface,
      className: cn(
        "m-0 flex w-full list-none flex-col gap-0.5",
        !isNested && "p-2",
        className,
      ),
      ...props,
      children,
    },
  })
}

export function ResponsiveNavigationMenuList({
  className,
  render,
  children,
  ref,
  indicator = false,
  indicatorActivePolicy = "separate",
  onIndicatorChange,
  ...props
}: ResponsiveNavigationMenuListProps) {
  const staticCtx = useRequiredContext(
    ResponsiveNavigationMenuStaticContext,
    "ResponsiveNavigationMenuList",
  )
  const stateCtx = useRequiredContext(
    ResponsiveNavigationMenuStateContext,
    "ResponsiveNavigationMenuList",
  )
  const insidePanel = use(ResponsiveNavigationMenuPanelPresenceContext)
  const surface = staticCtx.resolved.surface
  const indicatorActive =
    indicator && surface === "navigation-menu" && !staticCtx.isNested
  const resetRestActiveBg = indicatorActive && indicatorActivePolicy === "rest"
  const localListRef = useRef<HTMLUListElement | null>(null)
  const mergedListRef = useMergedRefs<HTMLUListElement>(localListRef, ref)

  useNavIndicator({
    listRef: localListRef,
    enabled: indicatorActive,
    activePolicy: indicatorActivePolicy,
    syncKey: indicatorActive ? stateCtx.value : undefined,
    onIndicatorChange,
  })

  if (surface === "navigation-menu") {
    return (
      <NativeNavigationMenuList
        listRef={mergedListRef}
        render={render}
        isVertical={staticCtx.orientation === "vertical"}
        indicatorActive={indicatorActive}
        resetRestActiveBg={resetRestActiveBg}
        className={className}
        props={props}
      >
        {children}
      </NativeNavigationMenuList>
    )
  }

  const accordionValue = stateCtx.value !== null ? [stateCtx.value] : []
  const listNode =
    staticCtx.drilldown !== null ? (
      <DrilldownListElement
        surface={surface}
        isNested={staticCtx.isNested}
        className={className}
        render={render}
        ref={ref}
        props={props}
      >
        {children}
      </DrilldownListElement>
    ) : (
      <Accordion
        {...(props as Omit<
          AccordionPrimitive.Root.Props,
          | "multiple"
          | "value"
          | "defaultValue"
          | "onValueChange"
          | "render"
          | "className"
          | "children"
          | "ref"
        >)}
        ref={ref as Ref<HTMLDivElement>}
        multiple={false}
        value={accordionValue}
        onValueChange={(nextValues, eventDetails) => {
          staticCtx.actions.setValue(
            normalizeScalarValue(nextValues[0]),
            eventDetails,
          )
        }}
        render={render ?? DEFAULT_ACCORDION_LIST_ELEMENT}
        data-surface={surface}
        className={cn(
          "m-0 flex w-full list-none flex-col",
          !staticCtx.isNested && "p-2",
          className,
        )}
      >
        {children}
      </Accordion>
    )

  return !staticCtx.isNested && !insidePanel ? (
    <NavigationOverlayShell>{listNode}</NavigationOverlayShell>
  ) : (
    listNode
  )
}

export function ResponsiveNavigationMenuItem({
  value,
  disabled = false,
  className,
  render,
  ref,
  children,
  ...props
}: ResponsiveNavigationMenuItemProps) {
  const staticCtx = useRequiredContext(
    ResponsiveNavigationMenuStaticContext,
    "ResponsiveNavigationMenuItem",
  )
  const generatedId = useId()
  const resolvedValue = value !== undefined ? String(value) : generatedId
  const surface = staticCtx.resolved.surface

  if (surface === "navigation-menu") {
    return (
      <NavigationItemDisabledContext value={disabled}>
        <NavigationMenuItem
          ref={ref}
          value={resolvedValue}
          render={render}
          data-surface="navigation-menu"
          {...(disabled ? { "data-disabled": "" } : {})}
          className={className}
          {...props}
        >
          {children}
        </NavigationMenuItem>
      </NavigationItemDisabledContext>
    )
  }

  if (staticCtx.drilldown !== null) {
    const DrilldownItem = staticCtx.drilldown.Item
    return (
      <DrilldownItem
        ref={ref}
        itemId={resolvedValue}
        disabled={disabled}
        className={className}
        render={render}
        {...props}
      >
        {children}
      </DrilldownItem>
    )
  }

  return (
    <NavigationItemDisabledContext value={disabled}>
      <AccordionItem
        {...(props as Omit<
          AccordionPrimitive.Item.Props,
          "value" | "disabled" | "render" | "className" | "children" | "ref"
        >)}
        ref={ref as Ref<HTMLDivElement>}
        value={resolvedValue}
        disabled={disabled}
        render={render ?? DEFAULT_ACCORDION_ITEM_ELEMENT}
        data-surface={surface}
        className={cn("list-none", className)}
      >
        {children}
      </AccordionItem>
    </NavigationItemDisabledContext>
  )
}

export function ResponsiveNavigationMenuTrigger({
  disabled = false,
  nativeButton,
  className,
  render,
  onClick,
  ref,
  children,
  ...props
}: ResponsiveNavigationMenuTriggerProps) {
  const staticCtx = useRequiredContext(
    ResponsiveNavigationMenuStaticContext,
    "ResponsiveNavigationMenuTrigger",
  )
  const itemDisabled = use(NavigationItemDisabledContext)
  const effectiveDisabled = Boolean(disabled || itemDisabled)
  const surface = staticCtx.resolved.surface

  if (surface === "navigation-menu") {
    return (
      <NavigationMenuTrigger
        ref={ref}
        disabled={effectiveDisabled}
        nativeButton={nativeButton}
        render={render}
        data-surface="navigation-menu"
        {...(effectiveDisabled ? { "data-disabled": "" } : {})}
        className={cn(
          "data-disabled:pointer-events-none data-disabled:opacity-50",
          className,
        )}
        onClick={onClick}
        {...props}
      >
        {children}
      </NavigationMenuTrigger>
    )
  }

  if (staticCtx.drilldown !== null) {
    const DrilldownTrigger = staticCtx.drilldown.Trigger
    return (
      <DrilldownTrigger
        ref={ref}
        disabled={effectiveDisabled}
        nativeButton={nativeButton}
        className={className}
        render={render}
        onClick={onClick}
        {...props}
      >
        {children}
      </DrilldownTrigger>
    )
  }

  return (
    <AccordionTrigger
      ref={ref}
      disabled={effectiveDisabled}
      nativeButton={nativeButton}
      render={render}
      data-surface={surface}
      {...(effectiveDisabled ? { "data-disabled": "" } : {})}
      onClick={onClick}
      className={cn(
        "min-h-11 items-center px-3 py-2.5 no-underline hover:no-underline disabled:pointer-events-none disabled:opacity-50 data-disabled:pointer-events-none data-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      {children}
    </AccordionTrigger>
  )
}

export function ResponsiveNavigationMenuContent({
  title,
  backLabel = "Back",
  keepMounted,
  className,
  render,
  children,
  ...props
}: ResponsiveNavigationMenuContentProps) {
  const staticCtx = useRequiredContext(
    ResponsiveNavigationMenuStaticContext,
    "ResponsiveNavigationMenuContent",
  )
  const surface = staticCtx.resolved.surface

  if (surface === "navigation-menu") {
    return (
      <InNavigationContentContext value={true}>
        <NavigationMenuContent
          keepMounted={keepMounted}
          render={render}
          data-surface="navigation-menu"
          className={className}
          {...props}
        >
          {children}
        </NavigationMenuContent>
      </InNavigationContentContext>
    )
  }

  if (staticCtx.drilldown !== null) {
    const DrilldownContent = staticCtx.drilldown.Content
    return (
      <DrilldownContent
        title={title}
        backLabel={backLabel}
        className={className}
        render={render}
        {...props}
      >
        {children}
      </DrilldownContent>
    )
  }

  return (
    <InNavigationContentContext value={true}>
      <AccordionContent
        render={render}
        data-surface={surface}
        className={cn(ACCORDION_CONTENT_CLASS, className)}
        {...props}
      >
        {children}
      </AccordionContent>
    </InNavigationContentContext>
  )
}

export type ResponsiveNavigationMenuLinkState = {
  readonly active: boolean
}

const NAVIGATION_LINK_STATE_MAPPING = {
  active(value: boolean) {
    return value ? { "data-active": "" } : null
  },
}

export interface ResponsiveNavigationMenuLinkProps extends Omit<
  ComponentProps<"a">,
  "className" | "ref"
> {
  readonly ref?: Ref<HTMLAnchorElement> | undefined
  readonly active?: boolean | undefined
  /**
   * Closes the active menu popup (on `"navigation-menu"`) or dismisses the
   * enclosing Drawer/Sheet stack (on adapted Surfaces) on primary unmodified
   * link clicks when not prevented via `event.preventDefault()`.
   * @default true
   */
  readonly closeOnClick?: boolean | undefined
  readonly render?:
    | ReactElement
    | ((
        props: HTMLAttributes<HTMLAnchorElement>,
        state: ResponsiveNavigationMenuLinkState,
      ) => ReactElement)
    | undefined
  readonly className?: string | undefined
}

function AdaptedNavigationMenuLink({
  active = false,
  render,
  className,
  handleClick,
  ariaCurrent,
  ref,
  surface,
  props,
}: {
  readonly active: boolean
  readonly render: ResponsiveNavigationMenuLinkProps["render"]
  readonly className: string | undefined
  readonly handleClick: (event: MouseEvent<HTMLAnchorElement>) => void
  readonly ariaCurrent: ResponsiveNavigationMenuLinkProps["aria-current"]
  readonly ref: Ref<HTMLAnchorElement> | undefined
  readonly surface: ResponsiveNavigationMenuSurface
  readonly props: Omit<
    ResponsiveNavigationMenuLinkProps,
    | "active"
    | "closeOnClick"
    | "render"
    | "className"
    | "onClick"
    | "aria-current"
    | "ref"
  >
}) {
  const inContent = use(InNavigationContentContext)

  return useRender<ResponsiveNavigationMenuLinkState, HTMLAnchorElement>({
    defaultTagName: "a",
    render,
    ref,
    state: { active },
    stateAttributesMapping: NAVIGATION_LINK_STATE_MAPPING,
    props: {
      "data-slot": "responsive-navigation-menu-link",
      "data-surface": surface,
      "aria-current": ariaCurrent ?? (active ? "page" : undefined),
      className: cn(
        inContent
          ? ADAPTED_LINK_IN_CONTENT_CLASS
          : ADAPTED_LINK_TOP_LEVEL_CLASS,
        className,
      ),
      ...props,
      onClick: handleClick,
    },
  })
}

export function ResponsiveNavigationMenuLink({
  active = false,
  closeOnClick = true,
  render,
  className,
  onClick,
  "aria-current": ariaCurrent,
  ref,
  ...props
}: ResponsiveNavigationMenuLinkProps) {
  const staticCtx = useRequiredContext(
    ResponsiveNavigationMenuStaticContext,
    "ResponsiveNavigationMenuLink",
  )
  const handleClick = createLinkClickHandler(
    closeOnClick,
    staticCtx.actions.closeAll,
    onClick,
  )

  if (staticCtx.resolved.surface === "navigation-menu") {
    return (
      <NavigationMenuLink
        ref={ref}
        active={active}
        closeOnClick={false}
        render={render}
        data-surface="navigation-menu"
        aria-current={ariaCurrent ?? (active ? "page" : undefined)}
        className={className}
        onClick={handleClick}
        {...props}
      />
    )
  }

  return (
    <AdaptedNavigationMenuLink
      active={active}
      render={render}
      className={className}
      handleClick={handleClick}
      ariaCurrent={ariaCurrent}
      ref={ref}
      surface={staticCtx.resolved.surface}
      props={props}
    />
  )
}

export type ResponsiveNavigationMenuIndicatorProps = ComponentProps<
  typeof NavigationMenuIndicator
>

export function ResponsiveNavigationMenuIndicator(
  props: ResponsiveNavigationMenuIndicatorProps,
) {
  const staticCtx = useRequiredContext(
    ResponsiveNavigationMenuStaticContext,
    "ResponsiveNavigationMenuIndicator",
  )
  return staticCtx.resolved.surface === "navigation-menu" ? (
    <NavigationMenuIndicator {...props} />
  ) : null
}

export type ResponsiveNavigationMenuPositionerProps =
  NavigationMenuPrimitive.Positioner.Props

export function ResponsiveNavigationMenuPositioner({
  positionMethod,
  side,
  ...props
}: ResponsiveNavigationMenuPositionerProps) {
  const staticCtx = useRequiredContext(
    ResponsiveNavigationMenuStaticContext,
    "ResponsiveNavigationMenuPositioner",
  )
  const barLock = useBarRetractionLockContext()
  const isNativeSurface = staticCtx.resolved.surface === "navigation-menu"
  const registerCustomPositioner = staticCtx.registerCustomPositioner

  useIsomorphicLayoutEffect(() => {
    if (!isNativeSurface) {
      return
    }
    return registerCustomPositioner()
  }, [isNativeSurface, registerCustomPositioner])

  if (!isNativeSurface) {
    return null
  }
  const resolvedSide = side ?? barLock?.popupSide
  const resolvedPositionMethod = positionMethod ?? barLock?.positionMethod
  return (
    <NavigationMenuPositioner
      {...(resolvedSide !== undefined ? { side: resolvedSide } : {})}
      {...(resolvedPositionMethod !== undefined
        ? { positionMethod: resolvedPositionMethod }
        : {})}
      {...props}
    />
  )
}
