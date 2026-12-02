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
import { createPortal } from "react-dom"
import type { Accordion as AccordionPrimitive } from "@base-ui/react/accordion"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { NavigationMenu as NavigationMenuPrimitive } from "@base-ui/react/navigation-menu"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import { ChevronRightIcon } from "lucide-react"

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { Drawer, DrawerTrigger } from "@/components/ui/drawer"
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuIndicator,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuPositioner,
  NavigationMenuTrigger,
} from "@/components/ui/navigation-menu"
import {
  ActionSheetDescription,
  ActionSheetDrilldownProvider,
  ActionSheetFooter,
  ActionSheetHeader,
  ActionSheetSubHeader,
  ActionSheetTitle,
  useActionSheetDrilldownController,
  useNestedDrawerFinalFocus,
  useOptionalActionSheetDrilldown,
  useSafeDrilldownReset,
  type ActionSheetDrilldownController,
} from "@/components/ui/responsive-action-sheet"
import {
  ResponsiveDrawerContentShell,
  ResponsiveOverlayBody,
  ResponsiveSheetContentShell,
  containsElementOfType,
  createOverlayChangeEventDetails,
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
import { Sheet, SheetTrigger } from "@/components/ui/sheet"
import {
  toDrawerSwipeDirection,
  type Breakpoint,
  type EdgeDirection,
  type OverlayModalMode,
  type ResolvedSurfaceVariant,
  type ResponsiveInput,
  type ResponsiveModalProp,
} from "@/lib/responsive-engine"

export type ResponsiveNavigationMenuSurface =
  "navigation-menu" | "drawer" | "sheet"

export type NavigationPresentation = "accordion" | "drilldown"

export type ResponsiveNavigationMenuChangeEventDetails =
  | NavigationMenuPrimitive.Root.ChangeEventDetails
  | AccordionPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails
  | ResponsiveOverlayChangeEventDetails

export interface ResponsiveNavigationMenuContextValue {
  readonly state: {
    readonly resolved: ResolvedSurfaceVariant<ResponsiveNavigationMenuSurface>
    readonly presentation: NavigationPresentation
    readonly open: boolean
    readonly value: string | null
    readonly isNested: boolean
  }
  readonly actions: {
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
}

export type NavigationRenderProp =
  | ReactElement
  | ((props: HTMLAttributes<HTMLElement>) => ReactElement)
  | undefined

type NavigationLandmarkProps = Omit<
  ComponentProps<"nav">,
  | "defaultValue"
  | "children"
  | "onChange"
  | "aria-label"
  | "aria-labelledby"
  | "className"
>

// ---------------------------------------------------------------------------
// Hoisted Static Icons & Shared Class Tokens
// ---------------------------------------------------------------------------

const CHEVRON_RIGHT_ICON = (
  <ChevronRightIcon
    aria-hidden="true"
    className="ml-auto size-4 shrink-0 text-muted-foreground"
  />
)

const DRILLDOWN_TRIGGER_CLASS =
  "flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-foreground outline-none transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 data-disabled:pointer-events-none data-disabled:opacity-50"

const DRILLDOWN_CONTENT_CLASS =
  "w-full max-w-full overflow-x-clip p-2 [&>*]:max-w-full"

const ACCORDION_CONTENT_CLASS =
  "w-full max-w-full overflow-x-clip px-2 pb-2 [&>*]:max-w-full [&_a]:no-underline"

const ADAPTED_LINK_BASE_CLASS =
  "flex min-h-11 w-full items-center gap-2 text-sm text-foreground no-underline outline-none transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 data-active:bg-muted/50 data-active:hover:bg-muted [&_svg:not([class*='size-'])]:size-4"

const ADAPTED_LINK_IN_CONTENT_CLASS = `${ADAPTED_LINK_BASE_CLASS} rounded-md p-2`
const ADAPTED_LINK_TOP_LEVEL_CLASS = `${ADAPTED_LINK_BASE_CLASS} rounded-lg px-3 py-2 font-medium`

const EMPTY_NAV_PROPS: NavigationLandmarkProps = Object.freeze({})

// ---------------------------------------------------------------------------
// Split Contexts (Stable Surface/Actions vs Volatile Open/Value vs Landmark)
// ---------------------------------------------------------------------------

interface NavigationDrilldownStrategy {
  readonly controller: ActionSheetDrilldownController
  readonly SurfaceReset: ComponentType<{
    readonly controller: ActionSheetDrilldownController
    readonly surface: ResponsiveNavigationMenuSurface
  }>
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
    Omit<ResponsiveNavigationMenuContentProps, "backLabel"> & {
      readonly backLabel: string
    }
  >
}

interface ResponsiveNavigationMenuStaticContextValue {
  readonly resolved: ResolvedSurfaceVariant<ResponsiveNavigationMenuSurface>
  readonly presentation: NavigationPresentation
  readonly isNested: boolean
  readonly actions: ResponsiveNavigationMenuContextValue["actions"]
  readonly navAriaLabel: string
  readonly explicitNavAriaLabel: string | undefined
  readonly navAriaLabelledBy: string | undefined
  readonly modal: OverlayModalMode
  readonly setTriggerElement: (element: HTMLElement | null) => void
  readonly resolveFinalFocus: (
    userFinalFocus?: ResponsiveOverlayFinalFocus,
  ) => ResponsiveOverlayFinalFocus
  readonly closingAllRef: RefObject<boolean>
  readonly drilldown: NavigationDrilldownStrategy | null
}

interface ResponsiveNavigationMenuStateContextValue {
  readonly open: boolean
  readonly value: string | null
}

const ResponsiveNavigationMenuStaticContext =
  createContext<ResponsiveNavigationMenuStaticContextValue | null>(null)
const ResponsiveNavigationMenuStateContext =
  createContext<ResponsiveNavigationMenuStateContextValue | null>(null)
const NavigationLandmarkPropsContext =
  createContext<NavigationLandmarkProps>(EMPTY_NAV_PROPS)
const ResponsiveNavigationMenuPanelPresenceContext =
  createContext<boolean>(false)
const NavigationTitleRegistryContext = createContext<
  ((id?: string) => () => void) | null
>(null)
const NavigationItemDisabledContext = createContext<boolean>(false)
const InNavigationContentContext = createContext<boolean>(false)

function useRequiredContext<T>(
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

// ---------------------------------------------------------------------------
// Pure Helpers & Shared Hooks
// ---------------------------------------------------------------------------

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

function extractPlainText(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") {
    return ""
  }
  if (typeof node === "string" || typeof node === "number") {
    return String(node)
  }
  if (Array.isArray(node)) {
    return node.map(extractPlainText).join("")
  }
  if (isValidElement<{ readonly children?: ReactNode }>(node)) {
    return extractPlainText(node.props.children)
  }
  return ""
}

function findTriggerLabelInChildren(node: ReactNode): string {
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

function getAdaptedSurfaceEdge(
  resolved: ResolvedSurfaceVariant<ResponsiveNavigationMenuSurface>,
): { readonly surface: "drawer" | "sheet"; readonly edge: EdgeDirection } {
  const surface: "drawer" | "sheet" =
    resolved.surface === "sheet" ? "sheet" : "drawer"
  const edge: EdgeDirection =
    "edge" in resolved
      ? resolved.edge
      : surface === "sheet"
        ? "right"
        : "bottom"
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

// ---------------------------------------------------------------------------
// Root Props & Shared Core Root
// ---------------------------------------------------------------------------

export type ResponsiveNavigationMenuDrawerProps = ResponsiveDrawerOptions
export type ResponsiveNavigationMenuSheetProps = ResponsiveSheetOptions

export interface ResponsiveNavigationMenuProps<
  TBreakpoint extends string = Breakpoint,
> extends Omit<
  ComponentProps<"nav">,
  "defaultValue" | "children" | "onChange"
> {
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

function TopLevelNavigationMenuRoot<TBreakpoint extends string = Breakpoint>({
  presentation,
  drilldown,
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

  const actions = useMemo<ResponsiveNavigationMenuContextValue["actions"]>(
    () => ({ setOpen: controllerOnOpenChange, setValue, closeAll }),
    [closeAll, controllerOnOpenChange, setValue],
  )

  const staticContextValue =
    useMemo<ResponsiveNavigationMenuStaticContextValue>(
      () => ({
        resolved,
        presentation,
        isNested: false,
        actions,
        navAriaLabel: ariaLabel ?? "Navigation",
        explicitNavAriaLabel: ariaLabel,
        navAriaLabelledBy: ariaLabelledBy,
        modal: controller.modal,
        setTriggerElement,
        resolveFinalFocus,
        closingAllRef,
        drilldown,
      }),
      [
        actions,
        ariaLabel,
        ariaLabelledBy,
        controller.modal,
        drilldown,
        presentation,
        resolveFinalFocus,
        resolved,
        setTriggerElement,
      ],
    )

  const stateContextValue = useMemo<ResponsiveNavigationMenuStateContextValue>(
    () => ({ open: effectiveOpen, value: effectiveValue }),
    [effectiveOpen, effectiveValue],
  )

  const drilldownResetNode =
    drilldown !== null ? (
      <drilldown.SurfaceReset
        controller={drilldown.controller}
        surface={surface}
      />
    ) : null

  let rootContent: ReactNode
  if (surface === "navigation-menu") {
    const hasCustomPositioner = containsElementOfType(
      children,
      ResponsiveNavigationMenuPositioner,
      [ResponsiveNavigationMenuPanel],
    )
    const nativeRootProps = {
      "data-surface": "navigation-menu" as const,
      "aria-label":
        ariaLabelledBy === undefined ? (ariaLabel ?? "Navigation") : undefined,
      "aria-labelledby": ariaLabelledBy,
      value: effectiveValue,
      onValueChange: (
        next: unknown,
        details: NavigationMenuPrimitive.Root.ChangeEventDetails,
      ) => {
        setValue(normalizeScalarValue(next), details)
      },
      orientation,
      delay,
      closeDelay,
      actionsRef: overlayActionsRef,
      onOpenChangeComplete,
      ...navProps,
    }
    rootContent = hasCustomPositioner ? (
      <NavigationMenuPrimitive.Root
        data-slot="navigation-menu"
        className={cn(
          "group/navigation-menu relative flex max-w-max flex-1 items-center justify-center",
          className,
        )}
        {...nativeRootProps}
      >
        {children}
      </NavigationMenuPrimitive.Root>
    ) : (
      <NavigationMenu align={align} className={className} {...nativeRootProps}>
        {children}
      </NavigationMenu>
    )
  } else if (surface === "drawer") {
    rootContent = (
      <Drawer
        open={effectiveOpen}
        modal={controller.modal}
        swipeDirection={resolved.swipeDirection}
        showSwipeHandle={drawerProps?.showSwipeHandle}
        disablePointerDismissal={drawerProps?.disablePointerDismissal}
        onOpenChange={controllerOnOpenChange}
        onOpenChangeComplete={onOpenChangeComplete}
        actionsRef={overlayActionsRef}
        {...controller.snapPointsProps}
      >
        {children}
      </Drawer>
    )
  } else {
    rootContent = (
      <Sheet
        open={effectiveOpen}
        modal={controller.modal}
        disablePointerDismissal={sheetProps?.disablePointerDismissal}
        onOpenChange={handleSheetOpenChange}
        onOpenChangeComplete={onOpenChangeComplete}
        actionsRef={overlayActionsRef}
      >
        {children}
      </Sheet>
    )
  }

  return (
    <NavigationLandmarkPropsContext value={navProps}>
      <ResponsiveNavigationMenuStaticContext value={staticContextValue}>
        <ResponsiveNavigationMenuStateContext value={stateContextValue}>
          {drilldownResetNode}
          {rootContent}
        </ResponsiveNavigationMenuStateContext>
      </ResponsiveNavigationMenuStaticContext>
    </NavigationLandmarkPropsContext>
  )
}

function NestedNavigationMenuRoot<TBreakpoint extends string = Breakpoint>({
  parentStatic,
  parentState,
  drilldownOverride,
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
  readonly drilldownOverride: NavigationDrilldownStrategy | null
}) {
  // Inherit parent Surface directly (zero extra matchMedia listeners).
  const resolved = parentStatic.resolved
  const surface = resolved.surface
  const inheritedDrilldown = drilldownOverride ?? parentStatic.drilldown
  const presentation: NavigationPresentation =
    inheritedDrilldown !== null ? "drilldown" : parentStatic.presentation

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

  const actions = useMemo<ResponsiveNavigationMenuContextValue["actions"]>(
    () => ({ setOpen: parentSetOpen, setValue, closeAll }),
    [closeAll, parentSetOpen, setValue],
  )

  const staticContextValue =
    useMemo<ResponsiveNavigationMenuStaticContextValue>(
      () => ({
        ...parentStatic,
        resolved,
        presentation,
        isNested: true,
        actions,
        navAriaLabel: ariaLabel ?? parentStatic.navAriaLabel,
        explicitNavAriaLabel: ariaLabel ?? parentStatic.explicitNavAriaLabel,
        navAriaLabelledBy: ariaLabelledBy ?? parentStatic.navAriaLabelledBy,
        drilldown: inheritedDrilldown,
      }),
      [
        actions,
        ariaLabel,
        ariaLabelledBy,
        inheritedDrilldown,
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
          <div
            data-slot="responsive-navigation-menu-nested"
            data-surface={surface}
            className={cn("flex w-full flex-col", className)}
          >
            {children}
          </div>
        )}
      </ResponsiveNavigationMenuStateContext>
    </ResponsiveNavigationMenuStaticContext>
  )
}

/**
 * Default 3-way responsive navigation menu adapting across `"navigation-menu"`,
 * Drawer, and Sheet. Renders unmodified host `Accordion` (`multiple={false}`,
 * `<ul>`/`<li>` inside `<nav>`) on adapted Surfaces and keeps drill-down code
 * tree-shakable for Accordion-only consumers.
 */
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
        drilldownOverride={null}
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

// ---------------------------------------------------------------------------
// Tree-shakable Drilldown Strategy & Root (ResponsiveNavigationMenuDrilldown)
// ---------------------------------------------------------------------------

interface NavigationDrilldownItemStateValue {
  readonly itemId: string
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection
  readonly disabled: boolean
  readonly isOpen: boolean
  readonly isInPath: boolean
  readonly isActive: boolean
  readonly capturedTitle: string
  readonly fallbackTitle: string
}

interface NavigationDrilldownItemActionsValue {
  readonly setCapturedTitle: (title: string) => void
  readonly setTriggerElement: (element: HTMLButtonElement | null) => void
  readonly getTriggerElement: () => HTMLButtonElement | null
}

const NavigationDrilldownItemStateContext =
  createContext<NavigationDrilldownItemStateValue | null>(null)
const NavigationDrilldownItemActionsContext =
  createContext<NavigationDrilldownItemActionsValue | null>(null)

function NavigationDrilldownSurfaceReset({
  controller,
  surface,
}: {
  readonly controller: ActionSheetDrilldownController
  readonly surface: ResponsiveNavigationMenuSurface
}) {
  useSafeDrilldownReset(controller, surface)
  return null
}

function NavigationDrilldownSheetBody({
  body,
  needsSheetCloseClearance,
  controller,
}: {
  readonly controller: ActionSheetDrilldownController
  readonly body: ReactNode
  readonly needsSheetCloseClearance: boolean
}) {
  const { setValue } = useRequiredContext(
    ResponsiveNavigationMenuStaticContext,
    "ResponsiveNavigationMenuDrilldown",
  ).actions
  const { value } = useRequiredContext(
    ResponsiveNavigationMenuStateContext,
    "ResponsiveNavigationMenuDrilldown",
  )

  const handleRootSectionChange = useCallback(
    (nextSectionId: string | null) => {
      setValue(
        nextSectionId,
        createOverlayChangeEventDetails({
          reason: nextSectionId === null ? "escape-key" : "trigger-press",
        }),
      )
    },
    [setValue],
  )

  return (
    <ActionSheetDrilldownProvider
      controller={controller}
      controlledSectionId={value}
      initialSectionId={value}
      onRootSectionChange={handleRootSectionChange}
    >
      <ResponsiveOverlayBody
        dataSlot="responsive-navigation-menu-body"
        className={cn(needsSheetCloseClearance && "pt-12")}
      >
        {body}
      </ResponsiveOverlayBody>
    </ActionSheetDrilldownProvider>
  )
}

function NavigationDrilldownItem({
  itemId,
  disabled,
  className,
  render,
  children,
  ...restProps
}: Omit<ResponsiveNavigationMenuItemProps, "value" | "disabled"> & {
  readonly itemId: string
  readonly disabled: boolean
}) {
  const staticCtx = useRequiredContext(
    ResponsiveNavigationMenuStaticContext,
    "ResponsiveNavigationMenuItem",
  )
  const stateCtx = useRequiredContext(
    ResponsiveNavigationMenuStateContext,
    "ResponsiveNavigationMenuItem",
  )
  const drilldown = useOptionalActionSheetDrilldown()
  const { surface, edge } = getAdaptedSurfaceEdge(staticCtx.resolved)

  const [capturedTitle, setCapturedTitle] = useState<string>("")
  const triggerElementRef = useRef<HTMLButtonElement | null>(null)
  const setTriggerElement = useCallback((el: HTMLButtonElement | null) => {
    triggerElementRef.current = el
  }, [])
  const getTriggerElement = useCallback(() => triggerElementRef.current, [])

  const hasContent = containsElementOfType(
    children,
    ResponsiveNavigationMenuContent,
  )
  const fallbackTitle = findTriggerLabelInChildren(children)

  const isDrawerOpen =
    surface === "drawer" && stateCtx.open && stateCtx.value === itemId
  const sheetStackIndex =
    surface === "sheet" && drilldown !== null
      ? drilldown.state.path.findIndex((entry) => entry.id === itemId)
      : -1
  const sheetInPath = sheetStackIndex !== -1
  const sheetIsActive =
    sheetInPath &&
    drilldown !== null &&
    sheetStackIndex === drilldown.state.path.length - 1
  const isOpen = surface === "sheet" ? sheetInPath : isDrawerOpen

  const drilldownRemove = drilldown?.actions.remove
  useIsomorphicLayoutEffect(() => {
    if (surface !== "sheet" || drilldownRemove === undefined) {
      return
    }
    return () => {
      drilldownRemove(itemId, { notify: false })
    }
  }, [drilldownRemove, itemId, surface])

  const { setValue } = staticCtx.actions
  const handleNestedDrawerOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: DrawerPrimitive.Root.ChangeEventDetails,
    ) => {
      if (disabled && nextOpen) {
        eventDetails.cancel()
        return
      }
      setValue(nextOpen ? itemId : null, eventDetails)
    },
    [disabled, itemId, setValue],
  )

  const itemStateValue = useMemo<NavigationDrilldownItemStateValue>(
    () => ({
      itemId,
      surface,
      edge,
      disabled,
      isOpen,
      isInPath: surface === "sheet" ? sheetInPath : isDrawerOpen,
      isActive: surface === "sheet" ? sheetIsActive : isDrawerOpen,
      capturedTitle,
      fallbackTitle,
    }),
    [
      capturedTitle,
      disabled,
      edge,
      fallbackTitle,
      isDrawerOpen,
      isOpen,
      itemId,
      sheetInPath,
      sheetIsActive,
      surface,
    ],
  )

  const itemActionsValue = useMemo<NavigationDrilldownItemActionsValue>(
    () => ({ setCapturedTitle, setTriggerElement, getTriggerElement }),
    [getTriggerElement, setTriggerElement],
  )

  const content =
    surface === "drawer" && hasContent ? (
      <Drawer
        open={isDrawerOpen}
        onOpenChange={handleNestedDrawerOpenChange}
        swipeDirection={toDrawerSwipeDirection(edge)}
      >
        {children}
      </Drawer>
    ) : (
      children
    )

  const listItem = useRender({
    defaultTagName: "li",
    render,
    props: {
      "data-slot": "responsive-navigation-menu-item",
      "data-surface": surface,
      ...(disabled ? { "data-disabled": "" } : {}),
      className: cn("list-none", className),
      ...restProps,
      children: content,
    },
  })

  return (
    <NavigationItemDisabledContext value={disabled}>
      <NavigationDrilldownItemActionsContext value={itemActionsValue}>
        <NavigationDrilldownItemStateContext value={itemStateValue}>
          {listItem}
        </NavigationDrilldownItemStateContext>
      </NavigationDrilldownItemActionsContext>
    </NavigationItemDisabledContext>
  )
}

function SheetDrilldownTriggerElement({
  triggerRef,
  disabled,
  expanded,
  className,
  render,
  onClick,
  children,
  restProps,
}: {
  readonly triggerRef: Ref<HTMLButtonElement>
  readonly disabled: boolean
  readonly expanded: boolean
  readonly className: string | undefined
  readonly render: NavigationRenderProp
  readonly onClick: (event: MouseEvent<HTMLButtonElement>) => void
  readonly children: ReactNode
  readonly restProps: Omit<
    ResponsiveNavigationMenuTriggerProps,
    "disabled" | "className" | "render" | "onClick" | "ref" | "children"
  >
}) {
  return useRender({
    defaultTagName: "button",
    render,
    ref: triggerRef,
    props: {
      ...(render === undefined ? { type: "button" as const } : {}),
      disabled,
      "aria-expanded": expanded,
      "data-slot": "responsive-navigation-menu-trigger",
      "data-navigation-menu-part": "trigger",
      "data-surface": "sheet",
      ...(disabled ? { "data-disabled": "" } : {}),
      className: cn(DRILLDOWN_TRIGGER_CLASS, className),
      ...restProps,
      onClick,
      children: (
        <>
          <span className="min-w-0 truncate">{children}</span>
          {CHEVRON_RIGHT_ICON}
        </>
      ),
    },
  })
}

function NavigationDrilldownTrigger({
  disabled,
  className,
  render,
  onClick,
  ref,
  children,
  ...restProps
}: Omit<ResponsiveNavigationMenuTriggerProps, "disabled"> & {
  readonly disabled: boolean
}) {
  const staticCtx = useRequiredContext(
    ResponsiveNavigationMenuStaticContext,
    "ResponsiveNavigationMenuTrigger",
  )
  const itemState = useRequiredContext(
    NavigationDrilldownItemStateContext,
    "ResponsiveNavigationMenuTrigger",
    "ResponsiveNavigationMenuItem",
  )
  const itemActions = useRequiredContext(
    NavigationDrilldownItemActionsContext,
    "ResponsiveNavigationMenuTrigger",
    "ResponsiveNavigationMenuItem",
  )
  const drilldown = useOptionalActionSheetDrilldown()

  const effectiveDisabled = Boolean(disabled || itemState.disabled)
  const { setTriggerElement, setCapturedTitle } = itemActions
  const mergedTriggerRef = useMergedRefs<HTMLButtonElement>(
    setTriggerElement,
    ref,
  )

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (effectiveDisabled) {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    const label = event.currentTarget.textContent?.trim() ?? ""
    if (label.length > 0) {
      setCapturedTitle(label)
    }
    onClick?.(event)
    if (event.defaultPrevented) {
      return
    }
    if (itemState.surface === "sheet" && drilldown !== null) {
      if (!staticCtx.isNested) {
        drilldown.actions.push({
          id: itemState.itemId,
          title: label,
          triggerElement: event.currentTarget,
        })
        return
      }
      const openDetails = createOverlayChangeEventDetails({
        reason: "trigger-press",
        event: event.nativeEvent,
      })
      staticCtx.actions.setValue(itemState.itemId, openDetails)
      if (openDetails.isCanceled) {
        return
      }
      drilldown.actions.push({
        id: itemState.itemId,
        title: label,
        triggerElement: event.currentTarget,
        onRequestClose: () => {
          const closeDetails = createOverlayChangeEventDetails({
            reason: "escape-key",
          })
          staticCtx.actions.setValue(null, closeDetails)
          if (!closeDetails.isCanceled) {
            drilldown.actions.remove(itemState.itemId)
          }
        },
      })
    }
  }

  if (itemState.surface === "drawer") {
    return (
      <DrawerTrigger
        ref={mergedTriggerRef}
        type={render === undefined ? "button" : undefined}
        disabled={effectiveDisabled}
        aria-expanded={itemState.isOpen}
        data-navigation-menu-part="trigger"
        data-surface="drawer"
        {...(effectiveDisabled ? { "data-disabled": "" } : {})}
        render={render}
        className={cn(DRILLDOWN_TRIGGER_CLASS, className)}
        onClick={handleClick}
        {...restProps}
      >
        <span className="min-w-0 truncate">{children}</span>
        {CHEVRON_RIGHT_ICON}
      </DrawerTrigger>
    )
  }

  return (
    <SheetDrilldownTriggerElement
      triggerRef={mergedTriggerRef}
      disabled={effectiveDisabled}
      expanded={itemState.isInPath}
      className={className}
      render={render}
      onClick={handleClick}
      restProps={restProps}
    >
      {children}
    </SheetDrilldownTriggerElement>
  )
}

function DrilldownContentElement({
  surface,
  className,
  render,
  children,
  restProps,
}: {
  readonly surface: "drawer" | "sheet"
  readonly className: string | undefined
  readonly render: NavigationRenderProp
  readonly children: ReactNode
  readonly restProps: Omit<
    ResponsiveNavigationMenuContentProps,
    "title" | "backLabel" | "className" | "render" | "children"
  >
}) {
  return useRender({
    defaultTagName: "div",
    render,
    props: {
      "data-slot": "responsive-navigation-menu-content",
      "data-surface": surface,
      className: cn(DRILLDOWN_CONTENT_CLASS, className),
      ...restProps,
      children,
    },
  })
}

function NavigationDrilldownContent({
  title: titleProp,
  backLabel,
  className,
  render,
  children,
  ...restProps
}: Omit<ResponsiveNavigationMenuContentProps, "backLabel"> & {
  readonly backLabel: string
}) {
  const staticCtx = useRequiredContext(
    ResponsiveNavigationMenuStaticContext,
    "ResponsiveNavigationMenuContent",
  )
  const stateCtx = useRequiredContext(
    ResponsiveNavigationMenuStateContext,
    "ResponsiveNavigationMenuContent",
  )
  const itemState = useRequiredContext(
    NavigationDrilldownItemStateContext,
    "ResponsiveNavigationMenuContent",
    "ResponsiveNavigationMenuItem",
  )
  const itemActions = useRequiredContext(
    NavigationDrilldownItemActionsContext,
    "ResponsiveNavigationMenuContent",
    "ResponsiveNavigationMenuItem",
  )
  const drilldown = useOptionalActionSheetDrilldown()
  const titleId = useId()

  const stackEntry =
    itemState.surface === "sheet" && drilldown !== null
      ? drilldown.state.path.find((entry) => entry.id === itemState.itemId)
      : undefined

  const resolvedTitle =
    titleProp ??
    (itemState.capturedTitle.length > 0
      ? itemState.capturedTitle
      : stackEntry?.title && stackEntry.title.length > 0
        ? stackEntry.title
        : itemState.fallbackTitle.length > 0
          ? itemState.fallbackTitle
          : undefined)

  const resolvedFinalFocus = useNestedDrawerFinalFocus({
    parentOpen: stateCtx.open,
    getTriggerElement: itemActions.getTriggerElement,
    closingAllRef: staticCtx.closingAllRef,
  })

  const setBackButtonElement = drilldown?.meta.setBackButtonElement
  const itemId = itemState.itemId
  const attachSheetBackButtonRef = useCallback(
    (node: HTMLButtonElement | null) => {
      setBackButtonElement?.(itemId, node)
    },
    [itemId, setBackButtonElement],
  )
  const handleSheetBack = useCallback(() => {
    drilldown?.actions.pop()
  }, [drilldown?.actions])

  const bodyNode = (
    <ResponsiveOverlayBody dataSlot="responsive-navigation-menu-drilldown-body">
      <InNavigationContentContext value={true}>
        <DrilldownContentElement
          surface={itemState.surface}
          className={className}
          render={render}
          restProps={restProps}
        >
          {children}
        </DrilldownContentElement>
      </InNavigationContentContext>
    </ResponsiveOverlayBody>
  )

  if (itemState.surface === "drawer") {
    return (
      <ResponsiveDrawerContentShell
        edge={itemState.edge}
        open={itemState.isOpen}
        finalFocus={resolvedFinalFocus}
        componentName="ResponsiveNavigationMenuDrilldown"
        innerDataSlot="responsive-navigation-menu-drilldown-inner"
      >
        <ActionSheetSubHeader
          surface="drawer"
          title={resolvedTitle}
          titleId={titleId}
          backLabel={backLabel}
          data-navigation-menu-part="drilldown-header"
        />
        {bodyNode}
      </ResponsiveDrawerContentShell>
    )
  }

  if (
    drilldown === null ||
    !itemState.isInPath ||
    drilldown.meta.slotElement === null
  ) {
    return null
  }

  return createPortal(
    <div
      role="region"
      aria-labelledby={titleId}
      data-slot="responsive-navigation-menu-drilldown-panel"
      data-surface="sheet"
      data-state={itemState.isActive ? "active" : "inactive"}
      hidden={!itemState.isActive}
      className="flex min-h-0 flex-1 flex-col transition duration-150 ease-out starting:translate-x-2 starting:opacity-0 motion-reduce:transition-none motion-reduce:starting:translate-x-0"
    >
      <ActionSheetSubHeader
        surface="sheet"
        title={resolvedTitle}
        titleId={titleId}
        backLabel={backLabel}
        onBack={handleSheetBack}
        backButtonRef={attachSheetBackButtonRef}
        data-navigation-menu-part="drilldown-header"
      />
      {bodyNode}
    </div>,
    drilldown.meta.slotElement,
  )
}

/**
 * Explicit tree-shakable drill-down root sharing 100% of child parts with
 * `ResponsiveNavigationMenu`. Renders React-tree-nested host Drawers on Drawer
 * and Tier 1 single-portal `ActionSheetDrilldownProvider` on Sheet.
 */
export function ResponsiveNavigationMenuDrilldown<
  TBreakpoint extends string = Breakpoint,
>(props: ResponsiveNavigationMenuProps<TBreakpoint>) {
  const parentStatic = use(ResponsiveNavigationMenuStaticContext)
  const parentState = use(ResponsiveNavigationMenuStateContext)
  const controller = useActionSheetDrilldownController()

  const strategy = useMemo<NavigationDrilldownStrategy>(
    () => ({
      controller,
      SurfaceReset: NavigationDrilldownSurfaceReset,
      SheetBody: NavigationDrilldownSheetBody,
      Item: NavigationDrilldownItem,
      Trigger: NavigationDrilldownTrigger,
      Content: NavigationDrilldownContent,
    }),
    [controller],
  )

  if (parentStatic !== null && parentState !== null) {
    return (
      <NestedNavigationMenuRoot
        {...props}
        parentStatic={parentStatic}
        parentState={parentState}
        drilldownOverride={parentStatic.drilldown ?? strategy}
      />
    )
  }

  return (
    <TopLevelNavigationMenuRoot
      {...props}
      presentation="drilldown"
      drilldown={strategy}
    />
  )
}

// ---------------------------------------------------------------------------
// MobileTrigger
// ---------------------------------------------------------------------------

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

/**
 * Trigger control for adapted Drawer and Sheet Surfaces. Renders `null` on the
 * `"navigation-menu"` Native Surface and captures `triggerRef` for `finalFocus`
 * restoration across Surface swaps and `closeAll()`.
 */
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

  if (staticCtx.resolved.surface === "drawer") {
    return (
      <DrawerTrigger
        ref={mergedRef}
        data-navigation-menu-part="mobile-trigger"
        data-surface="drawer"
        data-edge={staticCtx.resolved.edge}
        {...props}
      />
    )
  }

  return (
    <SheetTrigger
      ref={mergedRef}
      data-navigation-menu-part="mobile-trigger"
      data-surface="sheet"
      data-edge={staticCtx.resolved.edge}
      {...props}
    />
  )
}

// ---------------------------------------------------------------------------
// Shared Adapted Overlay Shell & Opt-in Chrome Helpers
// ---------------------------------------------------------------------------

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
  const navProps = use(NavigationLandmarkPropsContext)
  const titleRegistry = useTitleRegistry()

  const hasTitle = hasStaticTitle || titleRegistry.hasMountedTitle
  const resolvedAriaLabelledBy = ariaLabelledBy ?? staticCtx.navAriaLabelledBy
  const resolvedAriaLabel =
    ariaLabel !== undefined
      ? ariaLabel
      : resolvedAriaLabelledBy === undefined && !hasTitle
        ? staticCtx.navAriaLabel
        : undefined

  const navLandmarkAriaProps =
    resolvedAriaLabelledBy !== undefined
      ? { "aria-labelledby": resolvedAriaLabelledBy }
      : ariaLabel !== undefined
        ? { "aria-label": ariaLabel }
        : staticCtx.explicitNavAriaLabel !== undefined
          ? { "aria-label": staticCtx.explicitNavAriaLabel }
          : titleRegistry.titleId !== null
            ? { "aria-labelledby": titleRegistry.titleId }
            : { "aria-label": staticCtx.navAriaLabel }

  const navBody = (
    <nav
      {...navProps}
      {...navLandmarkAriaProps}
      className="flex w-full flex-col"
    >
      {children}
    </nav>
  )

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

/**
 * Opt-in explicit overlay shell for adapted Drawer and Sheet Surfaces.
 * Passes children through transparently on `"navigation-menu"`.
 */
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

// ---------------------------------------------------------------------------
// List, Item, Trigger, Content, Link, Indicator, Positioner
// ---------------------------------------------------------------------------

export interface ResponsiveNavigationMenuListProps extends Omit<
  ComponentProps<"ul">,
  "className" | "ref"
> {
  readonly ref?: Ref<HTMLUListElement> | undefined
  readonly className?: string | undefined
  readonly render?: NavigationRenderProp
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
    "className" | "ref" | "render" | "children"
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

  if (surface === "navigation-menu") {
    return (
      <NavigationMenuList
        ref={ref}
        render={render}
        data-surface="navigation-menu"
        className={className}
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
        multiple={false}
        value={accordionValue}
        onValueChange={(nextValues, eventDetails) => {
          staticCtx.actions.setValue(
            normalizeScalarValue(nextValues[0]),
            eventDetails,
          )
        }}
        render={render ?? <ul ref={ref} {...props} />}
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
  "value" | "className"
> {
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
        value={resolvedValue}
        disabled={disabled}
        render={render ?? <li {...props} />}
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
  readonly render?: NavigationRenderProp
}

export function ResponsiveNavigationMenuTrigger({
  disabled = false,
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
  readonly className?: string | undefined
  readonly render?: NavigationRenderProp
}

export function ResponsiveNavigationMenuContent({
  title,
  backLabel = "Back",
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
      "aria-current": active ? "page" : ariaCurrent,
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
        aria-current={active ? "page" : ariaCurrent}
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

/**
 * Native-Surface-only indicator. Returns `null` on Drawer and Sheet Surfaces.
 */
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

/**
 * Native-Surface-only positioner. Returns `null` on Drawer and Sheet Surfaces.
 */
export function ResponsiveNavigationMenuPositioner(
  props: ResponsiveNavigationMenuPositionerProps,
) {
  const staticCtx = useRequiredContext(
    ResponsiveNavigationMenuStaticContext,
    "ResponsiveNavigationMenuPositioner",
  )
  return staticCtx.resolved.surface === "navigation-menu" ? (
    <NavigationMenuPositioner {...props} />
  ) : null
}
