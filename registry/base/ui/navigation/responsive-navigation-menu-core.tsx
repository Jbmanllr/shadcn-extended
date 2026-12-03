"use client"

import {
  Fragment,
  createContext,
  isValidElement,
  use,
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ComponentType,
  type Context,
  type CSSProperties,
  type HTMLAttributes,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import type { Accordion as AccordionPrimitive } from "@base-ui/react/accordion"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { NavigationMenu as NavigationMenuPrimitive } from "@base-ui/react/navigation-menu"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuIndicator,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuPositioner,
  NavigationMenuTrigger,
  navigationMenuTriggerStyle,
} from "@/components/ui/navigation-menu"
import {
  ActionSheetDescription,
  ActionSheetFooter,
  ActionSheetHeader,
  ActionSheetTitle,
  type ActionSheetDrilldownController,
} from "@/components/ui/responsive-action-sheet"
import {
  ResponsiveAdaptedOverlayRoot,
  ResponsiveAdaptedOverlayTrigger,
  ResponsiveDrawerContentShell,
  ResponsiveOverlayBody,
  ResponsiveSheetContentShell,
  containsElementOfType,
  createOverlayChangeEventDetails,
  extractPlainText,
  isDevEnvironment,
  partitionElementChildren,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useResponsiveOverlayController,
  useTitleRegistry,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveSheetOptions,
} from "@/components/ui/responsive-overlay"
import {
  NAV_INDICATOR_PSEUDO_CLASS,
  NAV_INDICATOR_TRIGGER_RESET_CLASS,
  useNavIndicator,
  type NavIndicatorActivePolicy,
  type NavIndicatorState,
} from "@/hooks/use-nav-indicator"
import {
  useBarRetractionLock,
  useBarRetractionLockContext,
  type BarOrientation,
} from "@/lib/bar-retraction-lock-context"
import type {
  Breakpoint,
  EdgeDirection,
  OverlayModalMode,
  ResolvedSurfaceVariant,
  ResponsiveInput,
  ResponsiveModalProp,
} from "@/lib/responsive-engine"

export { navigationMenuTriggerStyle }

export type ResponsiveNavigationMenuSurface =
  "navigation-menu" | "drawer" | "sheet"

export type NavigationPresentation = "accordion" | "drilldown"

export type ResponsiveNavigationMenuChangeEventDetails =
  | NavigationMenuPrimitive.Root.ChangeEventDetails
  | AccordionPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails
  | ResponsiveOverlayChangeEventDetails

interface ResponsiveNavigationMenuActions {
  setOpen(
    next: boolean,
    details: ResponsiveNavigationMenuChangeEventDetails,
  ): void
  setValue(
    next: string | null,
    details: ResponsiveNavigationMenuChangeEventDetails,
  ): void
  closeAll(details?: ResponsiveNavigationMenuChangeEventDetails): void
}

export type NavigationRenderProp =
  | ReactElement
  | ((props: HTMLAttributes<HTMLElement>) => ReactElement)
  | undefined

export type ResponsiveNavigationMenuRootState = {
  readonly open: boolean
  readonly nested: boolean
}

export type NavigationRootRenderProp =
  | ReactElement
  | ((
      props: HTMLAttributes<HTMLElement>,
      state: ResponsiveNavigationMenuRootState,
    ) => ReactElement)
  | undefined

type NavigationLandmarkProps = Omit<
  ComponentProps<"nav">,
  | "defaultValue"
  | "children"
  | "onChange"
  | "aria-label"
  | "aria-labelledby"
  | "className"
  | "ref"
>

interface NavigationLandmarkContextValue {
  readonly navProps: NavigationLandmarkProps
  readonly render: NavigationRootRenderProp
  readonly ref: Ref<HTMLElement> | undefined
}

const ACCORDION_CONTENT_CLASS =
  "w-full max-w-full overflow-x-clip px-2 pb-2 [&>*]:max-w-full [&_a]:no-underline"

const ADAPTED_LINK_BASE_CLASS =
  "flex min-h-11 w-full items-center gap-2 text-sm text-foreground no-underline outline-none transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 data-active:bg-muted/50 data-active:hover:bg-muted [&_svg:not([class*='size-'])]:size-4"

const ADAPTED_LINK_IN_CONTENT_CLASS = `${ADAPTED_LINK_BASE_CLASS} rounded-md p-2`
const ADAPTED_LINK_TOP_LEVEL_CLASS = `${ADAPTED_LINK_BASE_CLASS} rounded-lg px-3 py-2 font-medium`

const EMPTY_NAV_PROPS: NavigationLandmarkProps = Object.freeze({})
const EMPTY_LANDMARK_CONTEXT: NavigationLandmarkContextValue = Object.freeze({
  navProps: EMPTY_NAV_PROPS,
  render: undefined,
  ref: undefined,
})
const NOOP = () => {}
const NOOP_REGISTER_CUSTOM_POSITIONER = () => NOOP

const DEFAULT_ACCORDION_LIST_ELEMENT = <ul />
const DEFAULT_ACCORDION_ITEM_ELEMENT = <li />
const DEDUPLICATED_NAV_ROOT_ELEMENT = <div />

export interface NavigationDrilldownStrategy {
  readonly controller: ActionSheetDrilldownController
  readonly SheetBody: ComponentType<{
    readonly controller: ActionSheetDrilldownController
    readonly body: ReactNode
    readonly needsSheetCloseClearance: boolean
  }>
  readonly Item: ComponentType<
    Omit<ResponsiveNavigationMenuItemProps, "value" | "disabled"> & {
      readonly itemId: string
      readonly disabled: boolean
    }
  >
  readonly Trigger: ComponentType<
    Omit<ResponsiveNavigationMenuTriggerProps, "disabled"> & {
      readonly disabled: boolean
    }
  >
  readonly Content: ComponentType<
    Omit<ResponsiveNavigationMenuContentProps, "backLabel" | "keepMounted"> & {
      readonly backLabel: string
    }
  >
}

interface ResponsiveNavigationMenuStaticContextValue {
  readonly resolved: ResolvedSurfaceVariant<ResponsiveNavigationMenuSurface>
  readonly presentation: NavigationPresentation
  readonly orientation: BarOrientation
  readonly isNested: boolean
  readonly actions: ResponsiveNavigationMenuActions
  readonly navAriaLabel: string
  readonly explicitNavAriaLabel: string | undefined
  readonly navAriaLabelledBy: string | undefined
  readonly modal: OverlayModalMode
  readonly setTriggerElement: (element: HTMLElement | null) => void
  readonly resolveFinalFocus: (
    userFinalFocus?: ResponsiveOverlayFinalFocus,
  ) => ResponsiveOverlayFinalFocus
  readonly closingAllRef: RefObject<boolean>
  readonly warnDrilldownInAccordion: () => void
  readonly drilldown: NavigationDrilldownStrategy | null
  readonly registerCustomPositioner: () => () => void
}

interface ResponsiveNavigationMenuStateContextValue {
  readonly open: boolean
  readonly value: string | null
}

export const ResponsiveNavigationMenuStaticContext =
  createContext<ResponsiveNavigationMenuStaticContextValue | null>(null)
export const ResponsiveNavigationMenuStateContext =
  createContext<ResponsiveNavigationMenuStateContextValue | null>(null)
const NavigationLandmarkContext = createContext<NavigationLandmarkContextValue>(
  EMPTY_LANDMARK_CONTEXT,
)
const ResponsiveNavigationMenuPanelPresenceContext =
  createContext<boolean>(false)
const NavigationTitleRegistryContext = createContext<
  ((id?: string) => () => void) | null
>(null)
export const NavigationItemDisabledContext = createContext<boolean>(false)
export const InNavigationContentContext = createContext<boolean>(false)

export function useRequiredContext<T>(
  context: Context<T | null>,
  componentName: string,
  ownerName = "ResponsiveNavigationMenu or ResponsiveNavigationMenuDrilldown",
): T {
  const value = use(context)
  if (value === null) {
    throw new Error(`${componentName} must be used within ${ownerName}.`)
  }
  return value
}

function normalizeScalarValue(value: unknown): string | null {
  return value === null || value === undefined || value === ""
    ? null
    : String(value)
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

export function findTriggerLabelInChildren(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") {
    return ""
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findTriggerLabelInChildren(item)
      if (found.length > 0) {
        return found
      }
    }
    return ""
  }
  if (isValidElement<{ readonly children?: ReactNode }>(node)) {
    if (node.type === ResponsiveNavigationMenuTrigger) {
      return extractPlainText(node.props.children).trim()
    }
    if (node.type === Fragment) {
      return findTriggerLabelInChildren(node.props.children)
    }
  }
  return ""
}

export function getAdaptedSurfaceEdge(
  resolved: ResolvedSurfaceVariant<ResponsiveNavigationMenuSurface>,
): { readonly surface: "drawer" | "sheet"; readonly edge: EdgeDirection } {
  const surface: "drawer" | "sheet" =
    resolved.surface === "sheet" ? "sheet" : "drawer"
  let edge: EdgeDirection
  if ("edge" in resolved) {
    edge = resolved.edge
  } else {
    edge = surface === "sheet" ? "right" : "bottom"
  }
  return { surface, edge }
}

function useAdaptedChromeSurface(componentName: string): {
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection
} | null {
  const staticCtx = useRequiredContext(
    ResponsiveNavigationMenuStaticContext,
    componentName,
  )
  return staticCtx.resolved.surface === "navigation-menu"
    ? null
    : getAdaptedSurfaceEdge(staticCtx.resolved)
}

function useNavigationSectionValue({
  valueProp,
  defaultValue,
  onValueChange,
  surface,
  presentation,
  resetOnNative,
}: {
  readonly valueProp: string | null | undefined
  readonly defaultValue: string | null
  readonly onValueChange:
    | ((
        value: string | null,
        eventDetails: ResponsiveNavigationMenuChangeEventDetails,
      ) => void)
    | undefined
  readonly surface: ResponsiveNavigationMenuSurface
  readonly presentation: NavigationPresentation
  readonly resetOnNative: boolean
}) {
  const isValueControlled = valueProp !== undefined
  const [uncontrolledValue, setUncontrolledValue] = useState<string | null>(
    defaultValue,
  )
  const [prevSurface, setPrevSurface] =
    useState<ResponsiveNavigationMenuSurface>(surface)

  if (prevSurface !== surface) {
    setPrevSurface(surface)
    if (
      !isValueControlled &&
      uncontrolledValue !== null &&
      ((resetOnNative && surface === "navigation-menu") ||
        presentation === "drilldown")
    ) {
      setUncontrolledValue(null)
    }
  }

  const effectiveValue = isValueControlled ? valueProp : uncontrolledValue
  const onValueChangeRef = useRef(onValueChange)
  const effectiveValueRef = useRef<string | null>(effectiveValue)

  useIsomorphicLayoutEffect(() => {
    onValueChangeRef.current = onValueChange
    effectiveValueRef.current = effectiveValue
  }, [effectiveValue, onValueChange])

  const setValue = useCallback(
    (
      nextValue: string | null,
      eventDetails: ResponsiveNavigationMenuChangeEventDetails,
    ) => {
      onValueChangeRef.current?.(nextValue, eventDetails)
      if (!eventDetails.isCanceled && !isValueControlled) {
        setUncontrolledValue(nextValue)
      }
    },
    [isValueControlled],
  )

  return {
    effectiveValue,
    effectiveValueRef,
    isValueControlled,
    setUncontrolledValue,
    setValue,
  }
}

export type ResponsiveNavigationMenuDrawerProps = ResponsiveDrawerOptions
export type ResponsiveNavigationMenuSheetProps = ResponsiveSheetOptions

export interface ResponsiveNavigationMenuProps<
  TBreakpoint extends string = Breakpoint,
> extends Omit<
  ComponentProps<"nav">,
  "defaultValue" | "children" | "onChange" | "ref"
> {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly render?: NavigationRootRenderProp
  readonly responsive?:
    ResponsiveInput<ResponsiveNavigationMenuSurface, TBreakpoint> | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: ResponsiveNavigationMenuChangeEventDetails,
      ) => void)
    | undefined
  readonly value?: string | null | undefined
  readonly defaultValue?: string | null | undefined
  readonly onValueChange?:
    | ((
        value: string | null,
        eventDetails: ResponsiveNavigationMenuChangeEventDetails,
      ) => void)
    | undefined
  readonly modal?:
    ResponsiveModalProp<ResponsiveNavigationMenuSurface> | undefined
  readonly align?: NavigationMenuPrimitive.Positioner.Props["align"] | undefined
  readonly orientation?:
    NavigationMenuPrimitive.Root.Props["orientation"] | undefined
  readonly delay?: number | undefined
  readonly closeDelay?: number | undefined
  readonly actionsRef?:
    RefObject<NavigationMenuPrimitive.Root.Actions | null> | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly drawerProps?: ResponsiveNavigationMenuDrawerProps | undefined
  readonly sheetProps?: ResponsiveNavigationMenuSheetProps | undefined
  readonly children?: ReactNode | undefined
}

export function TopLevelNavigationMenuRoot<
  TBreakpoint extends string = Breakpoint,
>({
  presentation,
  drilldown,
  ref,
  render,
  responsive,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  value: valueProp,
  defaultValue = null,
  onValueChange,
  modal: modalProp,
  align = "start",
  orientation,
  delay,
  closeDelay,
  actionsRef,
  onOpenChangeComplete,
  drawerProps,
  sheetProps,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  children,
  ...navProps
}: ResponsiveNavigationMenuProps<TBreakpoint> & {
  readonly presentation: NavigationPresentation
  readonly drilldown: NavigationDrilldownStrategy | null
}) {
  const isOpenControlled = openProp !== undefined
  const [uncontrolledOpen, setUncontrolledOpen] = useState<boolean>(defaultOpen)
  const effectiveOpen = isOpenControlled ? openProp : uncontrolledOpen

  const closingAllRef = useRef<boolean>(false)
  const warnedDrilldownMismatchRef = useRef<boolean>(false)
  const warnDrilldownInAccordion = useCallback(() => {
    if (!isDevEnvironment() || warnedDrilldownMismatchRef.current) {
      return
    }
    warnedDrilldownMismatchRef.current = true
    console.warn(
      "[shadcn-extended] ResponsiveNavigationMenuDrilldown: Nested inside an Accordion <ResponsiveNavigationMenu>. Inheriting parent Accordion presentation so Drawer and Sheet triggers remain interactive. Use <ResponsiveNavigationMenu> for nested menus inside an Accordion root, or switch the top-level root to <ResponsiveNavigationMenuDrilldown>.",
    )
  }, [])
  const onOpenChangeRef = useRef(onOpenChange)
  const setValueRef = useRef<
    (
      next: string | null,
      details: ResponsiveNavigationMenuChangeEventDetails,
    ) => void
  >(() => {})
  const effectiveValueRefHolder = useRef<string | null>(null)

  useIsomorphicLayoutEffect(() => {
    onOpenChangeRef.current = onOpenChange
  }, [onOpenChange])

  // Closing the root drill-down overlay resets transient sheet drill-in depth
  // and clears active section `value` (notifying `onValueChange(null)` when
  // controlled so consumers stay synchronized with the closed stack).
  const handleControllerOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: ResponsiveNavigationMenuChangeEventDetails,
    ) => {
      onOpenChangeRef.current?.(nextOpen, eventDetails)
      if (eventDetails.isCanceled) {
        if (!nextOpen) {
          closingAllRef.current = false
        }
        return
      }
      if (nextOpen) {
        closingAllRef.current = false
      }
      if (!isOpenControlled) {
        setUncontrolledOpen(nextOpen)
      }
      if (!nextOpen && presentation === "drilldown") {
        drilldown?.controller.reset()
        if (effectiveValueRefHolder.current !== null) {
          setValueRef.current(
            null,
            createOverlayChangeEventDetails({
              reason: eventDetails.reason,
              event: eventDetails.event,
            }),
          )
        }
      }
    },
    [drilldown, isOpenControlled, presentation],
  )

  const controller = useResponsiveOverlayController<
    ResponsiveNavigationMenuSurface,
    ResponsiveNavigationMenuChangeEventDetails,
    unknown,
    TBreakpoint
  >({
    responsive,
    nativeSurface: "navigation-menu",
    open: effectiveOpen,
    defaultOpen,
    onOpenChange: handleControllerOpenChange,
    modal: modalProp,
    defaultModal: true,
    drawerSnapPoints: drawerProps,
    componentName:
      presentation === "drilldown"
        ? "ResponsiveNavigationMenuDrilldown"
        : "ResponsiveNavigationMenu",
    actionsRef,
  })

  const { resolved, actionsRef: overlayActionsRef } = controller
  const surface = resolved.surface

  const [prevSurface, setPrevSurface] =
    useState<ResponsiveNavigationMenuSurface>(surface)
  // Widening to "navigation-menu" resets uncontrolled `open` (preventing ghost-reopen).
  if (prevSurface !== surface) {
    setPrevSurface(surface)
    if (
      surface === "navigation-menu" &&
      !isOpenControlled &&
      uncontrolledOpen
    ) {
      setUncontrolledOpen(false)
    }
  }

  const { effectiveValue, effectiveValueRef, setValue } =
    useNavigationSectionValue({
      valueProp,
      defaultValue,
      onValueChange,
      surface,
      presentation,
      resetOnNative: true,
    })

  const barLock = useBarRetractionLockContext()
  const resolvedOrientation: BarOrientation =
    orientation ?? barLock?.orientation ?? "horizontal"
  useBarRetractionLock(
    surface === "navigation-menu" ? effectiveValue !== null : effectiveOpen,
  )

  useIsomorphicLayoutEffect(() => {
    setValueRef.current = setValue
    effectiveValueRefHolder.current = effectiveValueRef.current
  }, [effectiveValue, effectiveValueRef, setValue])

  const controllerOnOpenChange = controller.onOpenChange
  const setTriggerElement = controller.contextValue.actions.setTriggerElement
  const resolveFinalFocus = controller.contextValue.meta.resolveFinalFocus

  const closeAll = useCallback(
    (details?: ResponsiveNavigationMenuChangeEventDetails) => {
      const eventDetails =
        details ??
        createOverlayChangeEventDetails({ reason: "imperative-action" })
      if (surface === "navigation-menu") {
        setValue(null, eventDetails)
        if (!eventDetails.isCanceled) {
          overlayActionsRef.current?.close()
        }
        return
      }
      closingAllRef.current = true
      controllerOnOpenChange(false, eventDetails)
    },
    [controllerOnOpenChange, overlayActionsRef, setValue, surface],
  )

  const handleSheetOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: DialogPrimitive.Root.ChangeEventDetails,
    ) => {
      if (drilldown !== null) {
        drilldown.controller.handleSheetOpenChange(
          nextOpen,
          eventDetails,
          controllerOnOpenChange,
        )
        return
      }
      controllerOnOpenChange(nextOpen, eventDetails)
    },
    [controllerOnOpenChange, drilldown],
  )

  const [customPositionerCount, setCustomPositionerCount] = useState(0)
  const [hadWrappedCustomPositioner, setHadWrappedCustomPositioner] =
    useState(false)
  const registerCustomPositioner = useCallback(() => {
    setHadWrappedCustomPositioner(true)
    setCustomPositionerCount((count) => count + 1)
    return () => {
      setCustomPositionerCount((count) => Math.max(0, count - 1))
    }
  }, [])

  const actions = useMemo<ResponsiveNavigationMenuActions>(
    () => ({ setOpen: controllerOnOpenChange, setValue, closeAll }),
    [closeAll, controllerOnOpenChange, setValue],
  )

  const staticContextValue =
    useMemo<ResponsiveNavigationMenuStaticContextValue>(
      () => ({
        resolved,
        presentation,
        orientation: resolvedOrientation,
        isNested: false,
        actions,
        navAriaLabel: ariaLabel ?? "Navigation",
        explicitNavAriaLabel: ariaLabel,
        navAriaLabelledBy: ariaLabelledBy,
        modal: controller.modal,
        setTriggerElement,
        resolveFinalFocus,
        closingAllRef,
        warnDrilldownInAccordion,
        drilldown,
        registerCustomPositioner,
      }),
      [
        actions,
        ariaLabel,
        ariaLabelledBy,
        controller.modal,
        drilldown,
        presentation,
        registerCustomPositioner,
        resolveFinalFocus,
        resolved,
        resolvedOrientation,
        setTriggerElement,
        warnDrilldownInAccordion,
      ],
    )

  const stateContextValue = useMemo<ResponsiveNavigationMenuStateContextValue>(
    () => ({ open: effectiveOpen, value: effectiveValue }),
    [effectiveOpen, effectiveValue],
  )

  let rootContent: ReactNode
  if (surface === "navigation-menu") {
    const hasDirectCustomPositioner = containsElementOfType(
      children,
      ResponsiveNavigationMenuPositioner,
      [ResponsiveNavigationMenuPanel],
    )
    const hasCustomPositioner =
      hasDirectCustomPositioner || customPositionerCount > 0
    // Inside any navigation bar (static, pinned, retractable, minimizable, or
    // toggleable), keep a consistent NavigationMenuPrimitive.Root so Breakpoint
    // transitions update positionMethod/side in place without remounting the
    // menu subtree. Outside bars, delegate default usage to unmodified host
    // `<NavigationMenu>` unless a direct or wrapped custom positioner mounts.
    const usePrimitiveRoot =
      barLock !== null || hasCustomPositioner || hadWrappedCustomPositioner
    const deduplicateLandmark =
      barLock?.insideNavigationLandmark === true && render === undefined
    const hasExplicitAriaName =
      ariaLabel !== undefined || ariaLabelledBy !== undefined
    const deduplicatedRole =
      deduplicateLandmark && hasExplicitAriaName && navProps.role === undefined
        ? "group"
        : undefined
    const resolvedRootAriaLabel = deduplicateLandmark
      ? ariaLabelledBy === undefined
        ? ariaLabel
        : undefined
      : ariaLabelledBy === undefined
        ? (ariaLabel ?? "Navigation")
        : undefined
    const nativeRootProps = {
      ref,
      render: deduplicateLandmark ? DEDUPLICATED_NAV_ROOT_ELEMENT : render,
      "data-surface": "navigation-menu" as const,
      ...(deduplicatedRole !== undefined ? { role: deduplicatedRole } : {}),
      ...(resolvedRootAriaLabel !== undefined
        ? { "aria-label": resolvedRootAriaLabel }
        : {}),
      ...(ariaLabelledBy !== undefined
        ? { "aria-labelledby": ariaLabelledBy }
        : {}),
      value: effectiveValue,
      onValueChange: (
        next: unknown,
        details: NavigationMenuPrimitive.Root.ChangeEventDetails,
      ) => {
        setValue(normalizeScalarValue(next), details)
      },
      orientation: resolvedOrientation,
      delay,
      closeDelay,
      actionsRef: overlayActionsRef,
      onOpenChangeComplete,
      ...navProps,
    }
    rootContent = usePrimitiveRoot ? (
      <NavigationMenuPrimitive.Root
        data-slot="navigation-menu"
        className={cn(
          "group/navigation-menu relative flex max-w-max flex-1 items-center justify-center",
          resolvedOrientation === "vertical" &&
            "w-full max-w-none flex-col items-stretch",
          className,
        )}
        {...nativeRootProps}
      >
        {children}
        {!hasCustomPositioner ? (
          <NavigationMenuPositioner
            align={align}
            {...(barLock?.popupSide !== undefined
              ? { side: barLock.popupSide }
              : {})}
            {...(barLock?.positionMethod !== undefined
              ? { positionMethod: barLock.positionMethod }
              : {})}
          />
        ) : null}
      </NavigationMenuPrimitive.Root>
    ) : (
      <NavigationMenu
        align={align}
        className={
          resolvedOrientation === "vertical"
            ? cn("w-full max-w-none flex-col items-stretch", className)
            : className
        }
        {...nativeRootProps}
      >
        {children}
      </NavigationMenu>
    )
  } else {
    rootContent = (
      <ResponsiveAdaptedOverlayRoot
        surface={surface}
        open={effectiveOpen}
        modal={controller.modal}
        swipeDirection={surface === "drawer" ? resolved.swipeDirection : "down"}
        showSwipeHandle={drawerProps?.showSwipeHandle}
        drawerDisablePointerDismissal={drawerProps?.disablePointerDismissal}
        sheetDisablePointerDismissal={sheetProps?.disablePointerDismissal}
        onDrawerOpenChange={controllerOnOpenChange}
        onSheetOpenChange={handleSheetOpenChange}
        onOpenChangeComplete={onOpenChangeComplete}
        actionsRef={overlayActionsRef}
        snapPointsProps={controller.snapPointsProps}
      >
        {children}
      </ResponsiveAdaptedOverlayRoot>
    )
  }

  const stableNavProps =
    Object.keys(navProps).length === 0 ? EMPTY_NAV_PROPS : navProps
  const landmarkContextValue = useMemo<NavigationLandmarkContextValue>(
    () => ({
      navProps: stableNavProps,
      render,
      ref,
    }),
    [ref, render, stableNavProps],
  )

  return (
    <NavigationLandmarkContext value={landmarkContextValue}>
      <ResponsiveNavigationMenuStaticContext value={staticContextValue}>
        <ResponsiveNavigationMenuStateContext value={stateContextValue}>
          {rootContent}
        </ResponsiveNavigationMenuStateContext>
      </ResponsiveNavigationMenuStaticContext>
    </NavigationLandmarkContext>
  )
}

function AdaptedNestedNavigationWrapper({
  ref,
  render,
  surface,
  open,
  ariaLabel,
  ariaLabelledBy,
  className,
  navProps,
  children,
}: {
  readonly ref: Ref<HTMLElement> | undefined
  readonly render: NavigationRootRenderProp
  readonly surface: "drawer" | "sheet"
  readonly open: boolean
  readonly ariaLabel: string | undefined
  readonly ariaLabelledBy: string | undefined
  readonly className: string | undefined
  readonly navProps: NavigationLandmarkProps
  readonly children: ReactNode
}) {
  const hasExplicitAriaName =
    ariaLabel !== undefined || ariaLabelledBy !== undefined
  const defaultRole =
    hasExplicitAriaName && render === undefined && navProps.role === undefined
      ? "group"
      : undefined

  return useRender<ResponsiveNavigationMenuRootState, HTMLElement>({
    defaultTagName: "div",
    render,
    ref,
    state: { open, nested: true },
    props: {
      "data-slot": "responsive-navigation-menu-nested",
      "data-surface": surface,
      ...(defaultRole !== undefined ? { role: defaultRole } : {}),
      ...(ariaLabel !== undefined ? { "aria-label": ariaLabel } : {}),
      ...(ariaLabelledBy !== undefined
        ? { "aria-labelledby": ariaLabelledBy }
        : {}),
      className: cn("flex w-full flex-col", className),
      ...navProps,
      children,
    },
  })
}

export function NestedNavigationMenuRoot<
  TBreakpoint extends string = Breakpoint,
>({
  parentStatic,
  parentState,
  ref,
  render,
  responsive: _responsive,
  open: _open,
  defaultOpen: _defaultOpen,
  onOpenChange: _onOpenChange,
  modal: _modal,
  align: _align,
  drawerProps: _drawerProps,
  sheetProps: _sheetProps,
  value: valueProp,
  defaultValue = null,
  onValueChange,
  orientation,
  delay,
  closeDelay,
  actionsRef,
  onOpenChangeComplete,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  children,
  ...navProps
}: ResponsiveNavigationMenuProps<TBreakpoint> & {
  readonly parentStatic: ResponsiveNavigationMenuStaticContextValue
  readonly parentState: ResponsiveNavigationMenuStateContextValue
}) {
  const resolved = parentStatic.resolved
  const surface = resolved.surface
  const inheritedDrilldown = parentStatic.drilldown
  const presentation = parentStatic.presentation

  const { effectiveValue, isValueControlled, setUncontrolledValue, setValue } =
    useNavigationSectionValue({
      valueProp,
      defaultValue,
      onValueChange,
      surface,
      presentation,
      resetOnNative: false,
    })

  const parentCloseAll = parentStatic.actions.closeAll
  const parentSetOpen = parentStatic.actions.setOpen

  const closeAll = useCallback(
    (details?: ResponsiveNavigationMenuChangeEventDetails) => {
      const eventDetails =
        details ??
        createOverlayChangeEventDetails({ reason: "imperative-action" })
      parentCloseAll(eventDetails)
      if (!eventDetails.isCanceled && !isValueControlled) {
        setUncontrolledValue(null)
      }
    },
    [isValueControlled, parentCloseAll, setUncontrolledValue],
  )

  const actions = useMemo<ResponsiveNavigationMenuActions>(
    () => ({ setOpen: parentSetOpen, setValue, closeAll }),
    [closeAll, parentSetOpen, setValue],
  )

  const staticContextValue =
    useMemo<ResponsiveNavigationMenuStaticContextValue>(
      () => ({
        ...parentStatic,
        resolved,
        presentation,
        orientation: orientation ?? "horizontal",
        isNested: true,
        actions,
        navAriaLabel: ariaLabel ?? parentStatic.navAriaLabel,
        explicitNavAriaLabel: ariaLabel ?? parentStatic.explicitNavAriaLabel,
        navAriaLabelledBy: ariaLabelledBy ?? parentStatic.navAriaLabelledBy,
        drilldown: inheritedDrilldown,
        registerCustomPositioner: NOOP_REGISTER_CUSTOM_POSITIONER,
      }),
      [
        actions,
        ariaLabel,
        ariaLabelledBy,
        inheritedDrilldown,
        orientation,
        parentStatic,
        presentation,
        resolved,
      ],
    )

  const stateContextValue = useMemo<ResponsiveNavigationMenuStateContextValue>(
    () => ({ open: parentState.open, value: effectiveValue }),
    [effectiveValue, parentState.open],
  )

  return (
    <ResponsiveNavigationMenuStaticContext value={staticContextValue}>
      <ResponsiveNavigationMenuStateContext value={stateContextValue}>
        {surface === "navigation-menu" ? (
          <NavigationMenuPrimitive.Root
            ref={ref}
            render={render}
            data-slot="navigation-menu"
            data-surface="navigation-menu"
            data-nested=""
            aria-label={ariaLabel}
            aria-labelledby={ariaLabelledBy}
            value={effectiveValue}
            onValueChange={(next, details) => {
              setValue(normalizeScalarValue(next), details)
            }}
            orientation={orientation}
            delay={delay}
            closeDelay={closeDelay}
            actionsRef={actionsRef}
            onOpenChangeComplete={onOpenChangeComplete}
            className={cn(
              "group/navigation-menu relative flex flex-col gap-2",
              className,
            )}
            {...navProps}
          >
            {children}
            <NavigationMenuPrimitive.Viewport
              data-slot="navigation-menu-viewport"
              className="relative w-full overflow-hidden"
            />
          </NavigationMenuPrimitive.Root>
        ) : (
          <AdaptedNestedNavigationWrapper
            ref={ref}
            render={render}
            surface={surface}
            open={effectiveValue !== null}
            ariaLabel={ariaLabel}
            ariaLabelledBy={ariaLabelledBy}
            className={className}
            navProps={navProps}
          >
            {children}
          </AdaptedNestedNavigationWrapper>
        )}
      </ResponsiveNavigationMenuStateContext>
    </ResponsiveNavigationMenuStaticContext>
  )
}

export function ResponsiveNavigationMenu<
  TBreakpoint extends string = Breakpoint,
>(props: ResponsiveNavigationMenuProps<TBreakpoint>) {
  const parentStatic = use(ResponsiveNavigationMenuStaticContext)
  const parentState = use(ResponsiveNavigationMenuStateContext)

  if (parentStatic !== null && parentState !== null) {
    return (
      <NestedNavigationMenuRoot
        {...props}
        parentStatic={parentStatic}
        parentState={parentState}
      />
    )
  }

  return (
    <TopLevelNavigationMenuRoot
      {...props}
      presentation="accordion"
      drilldown={null}
    />
  )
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
  leading,
  trailing,
  hasStaticTitle = false,
  children,
  ...props
}: ResponsiveNavigationMenuPanelProps & {
  readonly leading?: ReactNode | undefined
  readonly trailing?: ReactNode | undefined
  readonly hasStaticTitle?: boolean | undefined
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

  const hasTitle = hasStaticTitle || titleRegistry.hasMountedTitle
  const resolvedAriaLabelledBy = ariaLabelledBy ?? staticCtx.navAriaLabelledBy
  let resolvedAriaLabel: string | undefined = ariaLabel
  if (
    resolvedAriaLabel === undefined &&
    resolvedAriaLabelledBy === undefined &&
    !hasTitle
  ) {
    resolvedAriaLabel = staticCtx.navAriaLabel
  }

  let navLandmarkAriaProps:
    { readonly "aria-labelledby": string } | { readonly "aria-label": string }
  if (resolvedAriaLabelledBy !== undefined) {
    navLandmarkAriaProps = { "aria-labelledby": resolvedAriaLabelledBy }
  } else if (ariaLabel !== undefined) {
    navLandmarkAriaProps = { "aria-label": ariaLabel }
  } else if (staticCtx.explicitNavAriaLabel !== undefined) {
    navLandmarkAriaProps = { "aria-label": staticCtx.explicitNavAriaLabel }
  } else if (titleRegistry.titleId !== null) {
    navLandmarkAriaProps = { "aria-labelledby": titleRegistry.titleId }
  } else {
    navLandmarkAriaProps = { "aria-label": staticCtx.navAriaLabel }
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

  const { surface, edge } = getAdaptedSurfaceEdge(staticCtx.resolved)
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

  const hasLeading =
    leading !== null &&
    leading !== undefined &&
    (!Array.isArray(leading) || leading.length > 0)
  const needsSheetCloseClearance = !hasLeading && showCloseButton

  return (
    <ResponsiveNavigationMenuPanelPresenceContext value={true}>
      <NavigationTitleRegistryContext value={titleRegistry.registerTitle}>
        {surface === "drawer" ? (
          <ResponsiveDrawerContentShell {...commonShellProps}>
            {leading}
            <ResponsiveOverlayBody dataSlot="responsive-navigation-menu-body">
              {navBody}
            </ResponsiveOverlayBody>
            {trailing}
          </ResponsiveDrawerContentShell>
        ) : (
          <ResponsiveSheetContentShell
            modal={staticCtx.modal}
            showCloseButton={showCloseButton}
            {...commonShellProps}
          >
            {leading}
            {staticCtx.drilldown !== null ? (
              <staticCtx.drilldown.SheetBody
                controller={staticCtx.drilldown.controller}
                body={navBody}
                needsSheetCloseClearance={needsSheetCloseClearance}
              />
            ) : (
              <ResponsiveOverlayBody
                dataSlot="responsive-navigation-menu-body"
                className={cn(needsSheetCloseClearance && "pt-12")}
              >
                {navBody}
              </ResponsiveOverlayBody>
            )}
            {trailing}
          </ResponsiveSheetContentShell>
        )}
      </NavigationTitleRegistryContext>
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

  const { leading, body, trailing } = partitionElementChildren(children, {
    leadingTypes: PANEL_LEADING_TYPES,
    trailingTypes: PANEL_TRAILING_TYPES,
  })
  const hasStaticTitle = containsElementOfType(
    leading,
    ResponsiveNavigationMenuTitle,
    PANEL_HEADER_TYPES,
  )

  return (
    <NavigationOverlayShell
      leading={leading}
      trailing={trailing}
      hasStaticTitle={hasStaticTitle}
      {...props}
    >
      {body}
    </NavigationOverlayShell>
  )
}

export type ResponsiveNavigationMenuHeaderProps = ComponentProps<"div">
export function ResponsiveNavigationMenuHeader(
  props: ResponsiveNavigationMenuHeaderProps,
) {
  const chrome = useAdaptedChromeSurface("ResponsiveNavigationMenuHeader")
  return chrome === null ? null : <ActionSheetHeader {...chrome} {...props} />
}

export type ResponsiveNavigationMenuTitleProps = Omit<
  DrawerPrimitive.Title.Props,
  "className"
> & { readonly className?: string | undefined }

export function ResponsiveNavigationMenuTitle({
  id,
  ...props
}: ResponsiveNavigationMenuTitleProps) {
  const chrome = useAdaptedChromeSurface("ResponsiveNavigationMenuTitle")
  const registerTitle = use(NavigationTitleRegistryContext)
  const generatedId = useId()
  const resolvedId = id ?? generatedId

  useIsomorphicLayoutEffect(() => {
    if (chrome === null || registerTitle === null) {
      return
    }
    return registerTitle(resolvedId)
  }, [chrome, registerTitle, resolvedId])

  return chrome === null ? null : (
    <ActionSheetTitle {...chrome} id={resolvedId} {...props} />
  )
}

export type ResponsiveNavigationMenuDescriptionProps = Omit<
  DrawerPrimitive.Description.Props,
  "className"
> & { readonly className?: string | undefined }

export function ResponsiveNavigationMenuDescription(
  props: ResponsiveNavigationMenuDescriptionProps,
) {
  const chrome = useAdaptedChromeSurface("ResponsiveNavigationMenuDescription")
  return chrome === null ? null : (
    <ActionSheetDescription {...chrome} {...props} />
  )
}

export type ResponsiveNavigationMenuFooterProps = ComponentProps<"div">
export function ResponsiveNavigationMenuFooter(
  props: ResponsiveNavigationMenuFooterProps,
) {
  const chrome = useAdaptedChromeSurface("ResponsiveNavigationMenuFooter")
  return chrome === null ? null : <ActionSheetFooter {...chrome} {...props} />
}

const PANEL_LEADING_TYPES = new Set<unknown>([
  ResponsiveNavigationMenuHeader,
  ResponsiveNavigationMenuTitle,
  ResponsiveNavigationMenuDescription,
])
const PANEL_TRAILING_TYPES = new Set<unknown>([ResponsiveNavigationMenuFooter])
const PANEL_HEADER_TYPES = new Set<unknown>([ResponsiveNavigationMenuHeader])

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
  className,
  render,
  ref,
  children,
  props,
}: {
  readonly surface: "drawer" | "sheet"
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
        "m-0 flex w-full list-none flex-col gap-0.5 p-2",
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
    const isVertical = staticCtx.orientation === "vertical"
    return (
      <NavigationMenuList
        ref={mergedListRef}
        render={render}
        data-surface="navigation-menu"
        className={
          isVertical || indicatorActive
            ? cn(
                isVertical && "flex-col items-stretch",
                indicatorActive && NAV_INDICATOR_PSEUDO_CLASS,
                indicatorActive && NAV_INDICATOR_TRIGGER_RESET_CLASS,
                className,
              )
            : className
        }
        {...props}
      >
        {children}
      </NavigationMenuList>
    )
  }

  const accordionValue = stateCtx.value !== null ? [stateCtx.value] : []
  const listNode =
    staticCtx.drilldown !== null ? (
      <DrilldownListElement
        surface={surface}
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
        className={cn("m-0 flex w-full list-none flex-col p-2", className)}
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

export interface ResponsiveNavigationMenuItemProps extends Omit<
  ComponentProps<"li">,
  "value" | "className" | "ref"
> {
  readonly ref?: Ref<HTMLLIElement> | undefined
  readonly value?: string | undefined
  readonly disabled?: boolean | undefined
  readonly className?: string | undefined
  readonly render?: NavigationRenderProp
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

export interface ResponsiveNavigationMenuTriggerProps extends Omit<
  ComponentProps<"button">,
  "className" | "ref"
> {
  readonly ref?: Ref<HTMLButtonElement> | undefined
  readonly className?: string | undefined
  readonly nativeButton?: boolean | undefined
  readonly render?: NavigationRenderProp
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

export interface ResponsiveNavigationMenuContentProps extends Omit<
  ComponentProps<"div">,
  "title" | "className"
> {
  readonly title?: ReactNode | undefined
  readonly backLabel?: string | undefined
  /**
   * Keeps the content mounted in the DOM while the popup is closed on the
   * `"navigation-menu"` Native Surface (useful for SSR/SEO crawlers). Ignored
   * on adapted Drawer/Sheet Surfaces.
   * @default false
   */
  readonly keepMounted?: boolean | undefined
  readonly className?: string | undefined
  readonly render?: NavigationRenderProp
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
