"use client"

import {
  cloneElement,
  createContext,
  isValidElement,
  use,
  useId,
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
import type { Accordion as AccordionPrimitive } from "@base-ui/react/accordion"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { mergeProps } from "@base-ui/react/merge-props"
import type { NavigationMenu as NavigationMenuPrimitive } from "@base-ui/react/navigation-menu"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { buttonVariants } from "@/components/ui/button"
import {
  DrawerSurfaceContent,
  DrawerSurfaceDescription,
  DrawerSurfaceFooter,
  DrawerSurfaceHeader,
  DrawerSurfaceTitle,
  DrawerSurfaceTrigger,
} from "@/components/ui/drawer-surface"
import {
  NavigationMenuContent,
  NavigationMenuIndicator,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuPositioner,
  NavigationMenuTrigger,
} from "@/components/ui/navigation-menu"
import {
  createNavigationChangeEventDetails,
  InNavigationContentContext,
  NativeNavigationMenuList,
  NavigationItemDisabledContext,
  NavigationLandmarkContext,
  NavigationOverlaySlotsProvider,
  NavigationPositionerKeyContext,
  NavigationScrollBody,
  normalizeScalarValue,
  SysthemeNavigationMenuStateContext,
  SysthemeNavigationMenuStaticContext,
  useAdaptedChromeSurface,
  useAdaptedSurfaceEdge,
  useNavigationOverlayShowCloseButton,
  useNavigationOverlaySlotActions,
  useNavigationOverlaySlotElements,
  type NavigationRenderProp,
  type SysthemeNavigationMenuChangeEventDetails,
  type SysthemeNavigationMenuContentProps,
  type SysthemeNavigationMenuItemProps,
  type SysthemeNavigationMenuRootState,
  type SysthemeNavigationMenuSurface,
  type SysthemeNavigationMenuTriggerProps,
} from "@/components/ui/systheme-navigation-menu-core"
import {
  useNavIndicator,
  type NavIndicatorActivePolicy,
  type NavIndicatorState,
} from "@/hooks/use-nav-indicator"
import { useBarRetractionLockContext } from "@/lib/bar-retraction-lock-context"
import {
  resolveOverlayShowCloseButton,
  type OverlayShowCloseButton,
  type OverlaySurfaceFinalFocus,
  type OverlaySurfaceRenderProp,
} from "@/lib/overlay-surface-contract"
import {
  getRenderElementId,
  renderInOptionalSlot,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useRequiredContext,
  useSlotRegistrationCounter,
  useTitleRegistry,
} from "@/lib/react-utils"

const ACCORDION_CONTENT_CLASS =
  "w-full max-w-full overflow-x-clip px-2 pb-2 [&>*]:max-w-full [&_a]:no-underline"

const ADAPTED_LINK_LAYOUT_CLASS =
  "h-auto min-h-11 w-full justify-start gap-2 py-2 text-start whitespace-normal no-underline data-active:bg-muted/50 data-active:hover:bg-muted"

const DEFAULT_ACCORDION_LIST_ELEMENT = <ul />
const DEFAULT_ACCORDION_ITEM_ELEMENT = <li />

function isVisuallyHiddenChrome(
  className: string | undefined,
  hidden: boolean | undefined,
): boolean {
  if (hidden) {
    return true
  }
  return (
    className !== undefined &&
    /(?:^|\s)(?:sr-only|hidden)(?=\s|$)/.test(className)
  )
}

const SysthemeNavigationMenuPanelPresenceContext = createContext<boolean>(false)
const NavigationInsideHeaderContext = createContext<boolean>(false)

function createLinkClickHandler(
  closeOnClick: boolean,
  closeAll: (details?: SysthemeNavigationMenuChangeEventDetails) => void,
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
      createNavigationChangeEventDetails({
        reason: "link-press",
        event: event.nativeEvent,
      }),
    )
  }
}

export interface SysthemeNavigationMenuMobileTriggerProps extends Omit<
  ComponentProps<"button">,
  "className" | "style" | "ref"
> {
  readonly ref?: Ref<HTMLButtonElement> | undefined
  readonly className?: string | undefined
  readonly style?: CSSProperties | undefined
  readonly nativeButton?: boolean | undefined
  readonly render?: NavigationRenderProp
}

export function SysthemeNavigationMenuMobileTrigger({
  ref,
  onClick,
  ...props
}: SysthemeNavigationMenuMobileTriggerProps) {
  const staticCtx = useRequiredContext(
    SysthemeNavigationMenuStaticContext,
    "SysthemeNavigationMenuMobileTrigger",
  )
  const triggerProps = staticCtx.getTriggerProps({
    onClick: onClick as ((event: MouseEvent<HTMLElement>) => void) | undefined,
  })
  const mergedTriggerRef = useMergedRefs<HTMLButtonElement>(
    triggerProps.ref as Ref<HTMLButtonElement>,
    ref,
  )

  if (staticCtx.isNested || staticCtx.resolved.surface === "navigation-menu") {
    return null
  }

  const edge =
    "edge" in staticCtx.resolved ? staticCtx.resolved.edge : undefined

  if (
    staticCtx.resolved.surface === "sheet" &&
    staticCtx.sheetSurface !== undefined
  ) {
    const SheetTriggerPart = staticCtx.sheetSurface.Trigger
    return (
      <SheetTriggerPart
        edge={edge}
        data-navigation-menu-part="mobile-trigger"
        {...props}
        ref={mergedTriggerRef}
        onClick={
          triggerProps.onClick as (event: MouseEvent<HTMLButtonElement>) => void
        }
        render={props.render as OverlaySurfaceRenderProp | undefined}
      />
    )
  }

  return (
    <DrawerSurfaceTrigger
      edge={edge}
      data-navigation-menu-part="mobile-trigger"
      {...props}
      ref={mergedTriggerRef}
      onClick={
        triggerProps.onClick as (event: MouseEvent<HTMLButtonElement>) => void
      }
    />
  )
}

export interface SysthemeNavigationMenuPanelProps extends Omit<
  ComponentProps<"div">,
  "className" | "ref"
> {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly className?: string | undefined
  readonly showCloseButton?:
    OverlayShowCloseButton<"drawer" | "sheet"> | undefined
  readonly initialFocus?: DrawerPrimitive.Popup.Props["initialFocus"]
  readonly finalFocus?: OverlaySurfaceFinalFocus | undefined
}

const ADAPTED_NAV_LANDMARK_TAGS = new Set<string>([
  "nav",
  "section",
  "aside",
  "main",
  "header",
  "footer",
  "form",
  "search",
])

function NavigationOverlayShell({
  ref,
  className,
  showCloseButton,
  initialFocus,
  finalFocus,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  children,
  ...props
}: SysthemeNavigationMenuPanelProps & {
  readonly children: ReactNode
}) {
  const staticCtx = useRequiredContext(
    SysthemeNavigationMenuStaticContext,
    "SysthemeNavigationMenuPanel",
  )
  const stateCtx = useRequiredContext(
    SysthemeNavigationMenuStateContext,
    "SysthemeNavigationMenuPanel",
  )
  const landmark = use(NavigationLandmarkContext)
  const titleRegistry = useTitleRegistry()
  const leadingSlotCounter = useSlotRegistrationCounter()
  const [leadingSlot, setLeadingSlot] = useState<HTMLDivElement | null>(null)
  const [trailingSlot, setTrailingSlot] = useState<HTMLDivElement | null>(null)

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

  const isFunctionRender = typeof landmark.render === "function"
  const isNavBodyLandmark =
    landmark.render === undefined ||
    landmark.navProps.role !== undefined ||
    isFunctionRender ||
    (isValidElement<{ readonly role?: unknown }>(landmark.render) &&
      (landmark.render.props.role !== undefined ||
        (typeof landmark.render.type === "string" &&
          ADAPTED_NAV_LANDMARK_TAGS.has(landmark.render.type))))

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

  const effectiveNavRender =
    isFunctionRender &&
    landmark.navProps.role === undefined &&
    (navLandmarkAriaProps["aria-label"] !== undefined ||
      navLandmarkAriaProps["aria-labelledby"] !== undefined)
      ? (
          renderProps: HTMLAttributes<HTMLElement>,
          renderState: SysthemeNavigationMenuRootState,
        ) => {
          const rendered = (
            landmark.render as (
              props: HTMLAttributes<HTMLElement>,
              state: SysthemeNavigationMenuRootState,
            ) => ReactElement
          )(renderProps, renderState)
          if (
            isValidElement<{
              readonly role?: unknown
              readonly "aria-label"?: string | undefined
              readonly "aria-labelledby"?: string | undefined
            }>(rendered) &&
            typeof rendered.type === "string" &&
            !ADAPTED_NAV_LANDMARK_TAGS.has(rendered.type) &&
            rendered.props.role === undefined
          ) {
            const strippedProps: {
              "aria-label"?: undefined
              "aria-labelledby"?: undefined
            } = {}
            let shouldClone = false
            if (
              navLandmarkAriaProps["aria-label"] !== undefined &&
              rendered.props["aria-label"] ===
                navLandmarkAriaProps["aria-label"]
            ) {
              strippedProps["aria-label"] = undefined
              shouldClone = true
            }
            if (
              navLandmarkAriaProps["aria-labelledby"] !== undefined &&
              rendered.props["aria-labelledby"] ===
                navLandmarkAriaProps["aria-labelledby"]
            ) {
              strippedProps["aria-labelledby"] = undefined
              shouldClone = true
            }
            return shouldClone
              ? cloneElement(rendered, strippedProps)
              : rendered
          }
          return rendered
        }
      : landmark.render

  const navBody = useRender<SysthemeNavigationMenuRootState, HTMLElement>({
    defaultTagName: "nav",
    render: effectiveNavRender,
    ref: landmark.ref,
    state: { open: stateCtx.open, nested: false },
    props: {
      ...landmark.navProps,
      ...navLandmarkAriaProps,
      className: cn("flex w-full flex-col", landmark.className),
      children,
    },
  })

  const { surface, edge } = useAdaptedSurfaceEdge(staticCtx.resolved)
  const resolvedShowCloseButton = resolveOverlayShowCloseButton(
    showCloseButton,
    surface,
  )
  const adaptedContentProps = staticCtx.getContentProps({
    finalFocus,
  })
  const mergedContentRef = useMergedRefs<HTMLDivElement>(
    adaptedContentProps.ref as Ref<HTMLDivElement>,
    ref,
  )
  const commonShellProps = {
    ...adaptedContentProps,
    ref: mergedContentRef,
    edge,
    open: stateCtx.open,
    showCloseButton: resolvedShowCloseButton,
    componentName: "SysthemeNavigationMenu" as const,
    warnMissingAccessibleName: false,
    innerDataSlot: "systheme-navigation-menu-inner" as const,
    initialFocus,
    className,
    ...(resolvedAriaLabel !== undefined
      ? { "aria-label": resolvedAriaLabel }
      : {}),
    ...(resolvedAriaLabelledBy !== undefined
      ? { "aria-labelledby": resolvedAriaLabelledBy }
      : {}),
    ...props,
  }

  const needsCloseClearance =
    leadingSlotCounter.count === 0 && resolvedShowCloseButton

  const leadingSlotNode = (
    <div
      ref={setLeadingSlot}
      data-slot="systheme-navigation-menu-leading-slot"
      className="contents"
    />
  )

  const trailingSlotNode = (
    <div
      ref={setTrailingSlot}
      data-slot="systheme-navigation-menu-trailing-slot"
      className="contents"
    />
  )

  const SheetContentPart =
    surface === "sheet" ? staticCtx.sheetSurface?.Content : undefined

  return (
    <SysthemeNavigationMenuPanelPresenceContext value={true}>
      <NavigationOverlaySlotsProvider
        leadingSlot={leadingSlot}
        trailingSlot={trailingSlot}
        showCloseButton={resolvedShowCloseButton}
        registerTitle={titleRegistry.registerTitle}
        registerLeading={leadingSlotCounter.register}
      >
        {SheetContentPart !== undefined ? (
          <SheetContentPart modal={staticCtx.modal} {...commonShellProps}>
            {staticCtx.drilldown !== null ? (
              <staticCtx.drilldown.SheetBody
                controller={staticCtx.drilldown.controller}
                leadingSlot={leadingSlotNode}
                body={navBody}
                trailingSlot={trailingSlotNode}
                needsSheetCloseClearance={needsCloseClearance}
              />
            ) : (
              <>
                {leadingSlotNode}
                <NavigationScrollBody
                  dataSlot="systheme-navigation-menu-body"
                  className={cn(needsCloseClearance && "pt-12")}
                >
                  {navBody}
                </NavigationScrollBody>
                {trailingSlotNode}
              </>
            )}
          </SheetContentPart>
        ) : (
          <DrawerSurfaceContent {...commonShellProps}>
            {leadingSlotNode}
            <NavigationScrollBody
              dataSlot="systheme-navigation-menu-body"
              className={cn(needsCloseClearance && "pt-12")}
            >
              {navBody}
            </NavigationScrollBody>
            {trailingSlotNode}
          </DrawerSurfaceContent>
        )}
      </NavigationOverlaySlotsProvider>
    </SysthemeNavigationMenuPanelPresenceContext>
  )
}

export function SysthemeNavigationMenuPanel({
  children,
  ...props
}: SysthemeNavigationMenuPanelProps) {
  const staticCtx = useRequiredContext(
    SysthemeNavigationMenuStaticContext,
    "SysthemeNavigationMenuPanel",
  )

  if (staticCtx.resolved.surface === "navigation-menu" || staticCtx.isNested) {
    return <>{children}</>
  }

  return <NavigationOverlayShell {...props}>{children}</NavigationOverlayShell>
}

export type SysthemeNavigationMenuHeaderProps = ComponentProps<"div">
export function SysthemeNavigationMenuHeader({
  className,
  children,
  ...props
}: SysthemeNavigationMenuHeaderProps) {
  const chrome = useAdaptedChromeSurface("SysthemeNavigationMenuHeader")
  const isAdapted = chrome !== null
  const slotActions = useNavigationOverlaySlotActions()
  const slotElements = useNavigationOverlaySlotElements(isAdapted)
  const slotShowClose = useNavigationOverlayShowCloseButton()
  const registerLeading = slotActions?.registerLeading

  useIsomorphicLayoutEffect(() => {
    if (!isAdapted || registerLeading === undefined) {
      return
    }
    return registerLeading()
  }, [isAdapted, registerLeading])

  if (chrome === null) {
    return null
  }

  const SheetHeaderPart =
    chrome.surface === "sheet" ? chrome.sheetSurface?.Header : undefined

  const content = (
    <NavigationInsideHeaderContext value={true}>
      {SheetHeaderPart !== undefined ? (
        <SheetHeaderPart
          edge={chrome.edge}
          clearCloseButton={slotShowClose}
          className={className}
          {...props}
        >
          {children}
        </SheetHeaderPart>
      ) : (
        <DrawerSurfaceHeader
          edge={chrome.edge}
          clearCloseButton={slotShowClose}
          className={className}
          {...props}
        >
          {children}
        </DrawerSurfaceHeader>
      )}
    </NavigationInsideHeaderContext>
  )

  return renderInOptionalSlot(
    content,
    slotElements !== null,
    slotElements?.leadingSlot,
  )
}

export type SysthemeNavigationMenuTitleProps = Omit<
  DrawerPrimitive.Title.Props,
  "className"
> & { readonly className?: string | undefined }

export function SysthemeNavigationMenuTitle({
  id,
  render,
  ref,
  className,
  ...props
}: SysthemeNavigationMenuTitleProps) {
  const chrome = useAdaptedChromeSurface("SysthemeNavigationMenuTitle")
  const insideHeader = use(NavigationInsideHeaderContext)
  const isAdapted = chrome !== null
  const slotActions = useNavigationOverlaySlotActions()
  const slotElements = useNavigationOverlaySlotElements(
    isAdapted && !insideHeader,
  )
  const generatedId = useId()
  const titleElementRef = useRef<HTMLHeadingElement | null>(null)
  const registeredTitleRef = useRef<{
    readonly register: (id?: string) => () => void
    readonly id: string
    readonly unregister: () => void
  } | null>(null)
  const mergedRef = useMergedRefs<HTMLHeadingElement>(titleElementRef, ref)

  const needsSlotPortal = !insideHeader && slotElements !== null
  const portalTarget = needsSlotPortal ? slotElements.leadingSlot : null
  const baseId = id ?? generatedId
  const fallbackId = getRenderElementId(render) ?? baseId
  const registerTitle = slotActions?.registerTitle
  const registerLeading = slotActions?.registerLeading
  const isHiddenChrome = isVisuallyHiddenChrome(className, props.hidden)

  useIsomorphicLayoutEffect(() => {
    if (!isAdapted || registerTitle === undefined) {
      registeredTitleRef.current?.unregister()
      registeredTitleRef.current = null
      return
    }
    const domId =
      render !== undefined && (!needsSlotPortal || portalTarget !== null)
        ? titleElementRef.current?.id
        : undefined
    const effectiveId =
      domId !== undefined && domId.length > 0 ? domId : fallbackId
    const current = registeredTitleRef.current
    if (
      current !== null &&
      current.register === registerTitle &&
      current.id === effectiveId
    ) {
      return
    }
    current?.unregister()
    registeredTitleRef.current = {
      register: registerTitle,
      id: effectiveId,
      unregister: registerTitle(effectiveId),
    }
  }, [
    fallbackId,
    isAdapted,
    needsSlotPortal,
    portalTarget,
    registerTitle,
    render,
  ])

  useIsomorphicLayoutEffect(() => {
    return () => {
      registeredTitleRef.current?.unregister()
      registeredTitleRef.current = null
    }
  }, [])

  useIsomorphicLayoutEffect(() => {
    if (
      !isAdapted ||
      insideHeader ||
      isHiddenChrome ||
      registerLeading === undefined
    ) {
      return
    }
    return registerLeading()
  }, [insideHeader, isAdapted, isHiddenChrome, registerLeading])

  if (chrome === null) {
    return null
  }

  const SheetTitlePart =
    chrome.surface === "sheet" ? chrome.sheetSurface?.Title : undefined

  const content =
    SheetTitlePart !== undefined ? (
      <SheetTitlePart
        ref={mergedRef}
        edge={chrome.edge}
        id={baseId}
        render={render as OverlaySurfaceRenderProp | undefined}
        className={className}
        {...(props as Omit<ComponentProps<"h2">, "className" | "id" | "ref">)}
      />
    ) : (
      <DrawerSurfaceTitle
        ref={mergedRef}
        edge={chrome.edge}
        id={baseId}
        render={render}
        className={className}
        {...props}
      />
    )

  return renderInOptionalSlot(
    content,
    needsSlotPortal,
    slotElements?.leadingSlot,
  )
}

export type SysthemeNavigationMenuDescriptionProps = Omit<
  DrawerPrimitive.Description.Props,
  "className"
> & { readonly className?: string | undefined }

export function SysthemeNavigationMenuDescription({
  className,
  ...props
}: SysthemeNavigationMenuDescriptionProps) {
  const chrome = useAdaptedChromeSurface("SysthemeNavigationMenuDescription")
  const insideHeader = use(NavigationInsideHeaderContext)
  const isAdapted = chrome !== null
  const slotActions = useNavigationOverlaySlotActions()
  const slotElements = useNavigationOverlaySlotElements(
    isAdapted && !insideHeader,
  )
  const registerLeading = slotActions?.registerLeading
  const isHiddenChrome = isVisuallyHiddenChrome(className, props.hidden)

  useIsomorphicLayoutEffect(() => {
    if (
      !isAdapted ||
      insideHeader ||
      isHiddenChrome ||
      registerLeading === undefined
    ) {
      return
    }
    return registerLeading()
  }, [insideHeader, isAdapted, isHiddenChrome, registerLeading])

  if (chrome === null) {
    return null
  }

  const SheetDescriptionPart =
    chrome.surface === "sheet" ? chrome.sheetSurface?.Description : undefined

  const content =
    SheetDescriptionPart !== undefined ? (
      <SheetDescriptionPart
        edge={chrome.edge}
        className={className}
        {...(props as Omit<ComponentProps<"p">, "className"> & {
          readonly render?: OverlaySurfaceRenderProp | undefined
        })}
      />
    ) : (
      <DrawerSurfaceDescription
        edge={chrome.edge}
        className={className}
        {...props}
      />
    )

  return renderInOptionalSlot(
    content,
    !insideHeader && slotElements !== null,
    slotElements?.leadingSlot,
  )
}

export type SysthemeNavigationMenuFooterProps = ComponentProps<"div">
export function SysthemeNavigationMenuFooter(
  props: SysthemeNavigationMenuFooterProps,
) {
  const chrome = useAdaptedChromeSurface("SysthemeNavigationMenuFooter")
  const slotElements = useNavigationOverlaySlotElements(chrome !== null)

  if (chrome === null) {
    return null
  }

  const SheetFooterPart =
    chrome.surface === "sheet" ? chrome.sheetSurface?.Footer : undefined

  const content =
    SheetFooterPart !== undefined ? (
      <SheetFooterPart edge={chrome.edge} {...props} />
    ) : (
      <DrawerSurfaceFooter edge={chrome.edge} {...props} />
    )

  return renderInOptionalSlot(
    content,
    slotElements !== null,
    slotElements?.trailingSlot,
  )
}

export interface SysthemeNavigationMenuListProps extends Omit<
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

export function SysthemeNavigationMenuList({
  className,
  render,
  children,
  ref,
  indicator = false,
  indicatorActivePolicy = "separate",
  onIndicatorChange,
  ...props
}: SysthemeNavigationMenuListProps) {
  const staticCtx = useRequiredContext(
    SysthemeNavigationMenuStaticContext,
    "SysthemeNavigationMenuList",
  )
  const stateCtx = useRequiredContext(
    SysthemeNavigationMenuStateContext,
    "SysthemeNavigationMenuList",
  )
  const insidePanel = use(SysthemeNavigationMenuPanelPresenceContext)
  const surface = staticCtx.resolved.surface
  const isNative = surface === "navigation-menu"
  const isDrilldownList = !isNative && staticCtx.drilldown !== null
  const indicatorActive = indicator && isNative && !staticCtx.isNested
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

  const drilldownListNode = useRender({
    defaultTagName: "ul",
    enabled: isDrilldownList,
    render,
    ref,
    props: {
      "data-slot": "systheme-navigation-menu-list",
      "data-surface": surface,
      className: cn(
        "m-0 flex w-full list-none flex-col gap-0.5",
        !staticCtx.isNested && "p-2",
        className,
      ),
      ...props,
      children,
    },
  })

  if (isNative) {
    return (
      <NativeNavigationMenuList
        listRef={mergedListRef}
        render={render}
        isNested={staticCtx.isNested}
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
  const listNode = isDrilldownList ? (
    drilldownListNode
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

export function SysthemeNavigationMenuItem({
  value,
  disabled = false,
  className,
  render,
  ref,
  children,
  ...props
}: SysthemeNavigationMenuItemProps) {
  const staticCtx = useRequiredContext(
    SysthemeNavigationMenuStaticContext,
    "SysthemeNavigationMenuItem",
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

export function SysthemeNavigationMenuTrigger({
  disabled = false,
  nativeButton,
  className,
  render,
  onClick,
  ref,
  children,
  ...props
}: SysthemeNavigationMenuTriggerProps) {
  const staticCtx = useRequiredContext(
    SysthemeNavigationMenuStaticContext,
    "SysthemeNavigationMenuTrigger",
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

export function SysthemeNavigationMenuContent({
  title,
  backLabel = "Back",
  keepMounted,
  className,
  render,
  children,
  ...props
}: SysthemeNavigationMenuContentProps) {
  const staticCtx = useRequiredContext(
    SysthemeNavigationMenuStaticContext,
    "SysthemeNavigationMenuContent",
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

export type SysthemeNavigationMenuLinkState = {
  readonly active: boolean
}

const NAVIGATION_LINK_STATE_MAPPING = {
  active(value: boolean) {
    return value ? { "data-active": "" } : null
  },
}

export interface SysthemeNavigationMenuLinkProps extends Omit<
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
        state: SysthemeNavigationMenuLinkState,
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
  readonly render: SysthemeNavigationMenuLinkProps["render"]
  readonly className: string | undefined
  readonly handleClick: (event: MouseEvent<HTMLAnchorElement>) => void
  readonly ariaCurrent: SysthemeNavigationMenuLinkProps["aria-current"]
  readonly ref: Ref<HTMLAnchorElement> | undefined
  readonly surface: SysthemeNavigationMenuSurface
  readonly props: Omit<
    SysthemeNavigationMenuLinkProps,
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

  return useRender<SysthemeNavigationMenuLinkState, HTMLAnchorElement>({
    defaultTagName: "a",
    render,
    ref,
    state: { active },
    stateAttributesMapping: NAVIGATION_LINK_STATE_MAPPING,
    props: {
      "data-slot": "systheme-navigation-menu-link",
      "data-surface": surface,
      "aria-current": ariaCurrent ?? (active ? "page" : undefined),
      className: cn(
        buttonVariants({ variant: "ghost", size: "default" }),
        ADAPTED_LINK_LAYOUT_CLASS,
        inContent && "font-normal",
        className,
      ),
      ...props,
      onClick: handleClick,
    },
  })
}

export function SysthemeNavigationMenuLink({
  active = false,
  closeOnClick = true,
  render,
  className,
  onClick,
  "aria-current": ariaCurrent,
  ref,
  ...props
}: SysthemeNavigationMenuLinkProps) {
  const staticCtx = useRequiredContext(
    SysthemeNavigationMenuStaticContext,
    "SysthemeNavigationMenuLink",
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

function wrapNavigationRenderWithStateClassName<TState>(
  defaultTag: "span" | "div",
  render: ReactElement | ComponentRenderFn<HTMLProps, TState> | undefined,
  classNameFn: (state: TState) => string | undefined,
): ComponentRenderFn<HTMLProps, TState> {
  return (elementProps, state) => {
    const mergedClassName = cn(elementProps.className, classNameFn(state))
    const nextProps: HTMLProps = {
      ...elementProps,
      className: mergedClassName,
    }
    if (typeof render === "function") {
      return render(nextProps, state)
    }
    if (isValidElement<HTMLProps>(render)) {
      const merged = mergeProps(nextProps, render.props)
      return cloneElement(render, {
        ...merged,
        className: cn(mergedClassName, render.props.className),
        ref: elementProps.ref,
      } as HTMLProps)
    }
    return defaultTag === "span" ? (
      <span {...nextProps} />
    ) : (
      <div {...nextProps} />
    )
  }
}

interface UseNavigationRenderWithStateClassNameOptions<
  TElement extends HTMLElement,
  TState,
> {
  readonly defaultTag: "span" | "div"
  readonly className:
    string | ((state: TState) => string | undefined) | undefined
  readonly render:
    ReactElement | ComponentRenderFn<HTMLProps, TState> | undefined
  readonly ref: Ref<TElement> | undefined
}

function useNavigationRenderWithStateClassName<
  TElement extends HTMLElement,
  TState,
>({
  defaultTag,
  className,
  render,
  ref,
}: UseNavigationRenderWithStateClassNameOptions<TElement, TState>) {
  const isFnClassName = typeof className === "function"
  const renderElementRef =
    isFnClassName &&
    isValidElement<{ readonly ref?: Ref<TElement> | undefined }>(render)
      ? render.props.ref
      : undefined
  const mergedRef = useMergedRefs(ref, renderElementRef)
  const resolvedRender = isFnClassName
    ? wrapNavigationRenderWithStateClassName(defaultTag, render, className)
    : render
  const classProps =
    !isFnClassName && className !== undefined ? { className } : {}

  return { mergedRef, resolvedRender, classProps }
}

export type SysthemeNavigationMenuIndicatorProps = ComponentProps<
  typeof NavigationMenuIndicator
>

export function SysthemeNavigationMenuIndicator({
  className,
  render,
  ref,
  ...props
}: SysthemeNavigationMenuIndicatorProps) {
  const staticCtx = useRequiredContext(
    SysthemeNavigationMenuStaticContext,
    "SysthemeNavigationMenuIndicator",
  )
  const { mergedRef, resolvedRender, classProps } =
    useNavigationRenderWithStateClassName<
      HTMLSpanElement,
      NavigationMenuPrimitive.Icon.State
    >({
      defaultTag: "span",
      className,
      render,
      ref,
    })
  if (staticCtx.resolved.surface !== "navigation-menu") {
    return null
  }
  return (
    <NavigationMenuIndicator
      ref={mergedRef}
      render={resolvedRender}
      {...props}
      {...classProps}
    />
  )
}

export type SysthemeNavigationMenuPositionerProps =
  NavigationMenuPrimitive.Positioner.Props

export function SysthemeNavigationMenuPositioner({
  positionMethod,
  side,
  className,
  render,
  ref,
  ...props
}: SysthemeNavigationMenuPositionerProps) {
  const staticCtx = useRequiredContext(
    SysthemeNavigationMenuStaticContext,
    "SysthemeNavigationMenuPositioner",
  )
  const positionerKey = use(NavigationPositionerKeyContext)
  const barLock = useBarRetractionLockContext()
  const isNativeSurface = staticCtx.resolved.surface === "navigation-menu"
  const registerCustomPositioner = staticCtx.registerCustomPositioner
  const { mergedRef, resolvedRender, classProps } =
    useNavigationRenderWithStateClassName<
      HTMLDivElement,
      NavigationMenuPrimitive.Positioner.State
    >({
      defaultTag: "div",
      className,
      render,
      ref,
    })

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
      key={positionerKey}
      ref={mergedRef}
      render={resolvedRender}
      {...(resolvedSide !== undefined ? { side: resolvedSide } : {})}
      {...(resolvedPositionMethod !== undefined
        ? { positionMethod: resolvedPositionMethod }
        : {})}
      {...props}
      {...classProps}
    />
  )
}
