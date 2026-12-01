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
  type MouseEvent,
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
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerClose,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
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
  ActionSheetDrilldownProvider,
  useActionSheetDrilldownController,
  useOptionalActionSheetDrilldown,
  type ActionSheetDrilldownController,
} from "@/components/ui/responsive-action-sheet"
import {
  RESPONSIVE_OVERLAY_INNER_CLASS,
  ResponsiveDrawerContentShell,
  ResponsiveNonModalSheetContent,
  ResponsiveOverlayBody,
  mergeRefs,
  resolveSurfaceModal,
  useDrawerSnapPointsGuard,
  useIsomorphicLayoutEffect,
  type DrawerSnapPointsConfig,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveOverlayPrimitiveActions,
} from "@/components/ui/responsive-overlay"
import { useResponsiveConfig } from "@/components/ui/responsive-provider"
import {
  Sheet,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { useResponsiveSurface } from "@/hooks/use-responsive-surface"
import {
  compileResponsiveTable,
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

interface NavigationDrilldownItemRenderProps {
  readonly itemId: string
  readonly disabled: boolean
  readonly className?: string | undefined
  readonly children?: ReactNode | undefined
  readonly restProps: Record<string, unknown>
}

interface NavigationDrilldownTriggerRenderProps {
  readonly disabled: boolean
  readonly className?: string | undefined
  readonly onClick?:
    ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
  readonly ref?: Ref<HTMLButtonElement> | undefined
  readonly children?: ReactNode | undefined
  readonly restProps: Record<string, unknown>
}

interface NavigationDrilldownContentRenderProps {
  readonly title?: ReactNode | undefined
  readonly backLabel: string
  readonly className?: string | undefined
  readonly children?: ReactNode | undefined
  readonly restProps: Record<string, unknown>
}

interface NavigationDrilldownSheetBodyRenderProps {
  readonly controller: ActionSheetDrilldownController
  readonly body: ReactNode
  readonly needsSheetCloseClearance: boolean
}

interface NavigationDrilldownStrategy {
  readonly controller: ActionSheetDrilldownController
  readonly SheetBody: ComponentType<NavigationDrilldownSheetBodyRenderProps>
  readonly Item: ComponentType<NavigationDrilldownItemRenderProps>
  readonly Trigger: ComponentType<NavigationDrilldownTriggerRenderProps>
  readonly Content: ComponentType<NavigationDrilldownContentRenderProps>
}

interface ResponsiveNavigationMenuInternalContextValue {
  readonly navAriaLabel: string
  readonly navAriaLabelledBy: string | undefined
  readonly modal: OverlayModalMode
  readonly setTriggerElement: (element: HTMLElement | null) => void
  readonly resolveFinalFocus: (
    userFinalFocus?: ResponsiveOverlayFinalFocus,
  ) => ResponsiveOverlayFinalFocus
  readonly isClosingAll: () => boolean
  readonly isRootOpen: () => boolean
  readonly drilldown: NavigationDrilldownStrategy | null
}

const ResponsiveNavigationMenuContext =
  createContext<ResponsiveNavigationMenuContextValue | null>(null)

const ResponsiveNavigationMenuInternalContext =
  createContext<ResponsiveNavigationMenuInternalContextValue | null>(null)

const ResponsiveNavigationMenuPanelPresenceContext =
  createContext<boolean>(false)

const InNavigationContentContext = createContext<boolean>(false)

function useResponsiveNavigationMenuContext(
  componentName: string,
): ResponsiveNavigationMenuContextValue {
  const context = use(ResponsiveNavigationMenuContext)
  if (context === null) {
    throw new Error(
      `${componentName} must be used within ResponsiveNavigationMenu or ResponsiveNavigationMenuDrilldown.`,
    )
  }
  return context
}

function useResponsiveNavigationMenuInternal(
  componentName: string,
): ResponsiveNavigationMenuInternalContextValue {
  const context = use(ResponsiveNavigationMenuInternalContext)
  if (context === null) {
    throw new Error(
      `${componentName} must be used within ResponsiveNavigationMenu or ResponsiveNavigationMenuDrilldown.`,
    )
  }
  return context
}

function createSyntheticChangeDetails(
  reason: string,
  nativeEvent?: Event,
): ResponsiveOverlayChangeEventDetails {
  let canceled = false
  let propagationAllowed = false
  const event = nativeEvent ?? new Event(reason)

  return {
    reason,
    event,
    cancel() {
      canceled = true
    },
    allowPropagation() {
      propagationAllowed = true
    },
    get isCanceled() {
      return canceled
    },
    get isPropagationAllowed() {
      return propagationAllowed
    },
  }
}

function normalizeScalarValue(value: unknown): string | null {
  if (value === null || value === undefined || value === "") {
    return null
  }
  return String(value)
}

function isModifiedOrNonPrimaryClick(
  event: MouseEvent<HTMLAnchorElement>,
): boolean {
  return (
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  )
}

function containsElementOfType(
  node: ReactNode,
  targetType: unknown,
  recurseContainers?: readonly unknown[],
): boolean {
  if (node === null || node === undefined || typeof node === "boolean") {
    return false
  }
  if (Array.isArray(node)) {
    return node.some((item) =>
      containsElementOfType(item, targetType, recurseContainers),
    )
  }
  if (isValidElement(node)) {
    if (node.type === targetType) {
      return true
    }
    if (
      node.type === Fragment ||
      (recurseContainers !== undefined && recurseContainers.includes(node.type))
    ) {
      return containsElementOfType(
        (node.props as { readonly children?: ReactNode }).children,
        targetType,
        recurseContainers,
      )
    }
  }
  return false
}

function extractPlainText(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") {
    return ""
  }
  if (typeof node === "string" || typeof node === "number") {
    return String(node)
  }
  if (Array.isArray(node)) {
    return node.map((item) => extractPlainText(item)).join("")
  }
  if (isValidElement(node)) {
    return extractPlainText(
      (node.props as { readonly children?: ReactNode }).children,
    )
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
  if (isValidElement(node)) {
    if (node.type === ResponsiveNavigationMenuTrigger) {
      return extractPlainText(
        (node.props as { readonly children?: ReactNode }).children,
      ).trim()
    }
    if (node.type === Fragment) {
      return findTriggerLabelInChildren(
        (node.props as { readonly children?: ReactNode }).children,
      )
    }
  }
  return ""
}

interface PartitionedPanelChildren {
  readonly leading: ReactNode[]
  readonly body: ReactNode[]
  readonly trailing: ReactNode[]
}

function collectPanelChildren(
  node: ReactNode,
  buckets: PartitionedPanelChildren,
): void {
  if (node === null || node === undefined || typeof node === "boolean") {
    return
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      collectPanelChildren(item, buckets)
    }
    return
  }
  if (isValidElement(node)) {
    if (node.type === Fragment) {
      collectPanelChildren(
        (node.props as { readonly children?: ReactNode }).children,
        buckets,
      )
      return
    }
    if (
      node.type === ResponsiveNavigationMenuHeader ||
      node.type === ResponsiveNavigationMenuTitle ||
      node.type === ResponsiveNavigationMenuDescription
    ) {
      buckets.leading.push(node)
      return
    }
    if (node.type === ResponsiveNavigationMenuFooter) {
      buckets.trailing.push(node)
      return
    }
  }
  buckets.body.push(node)
}

function partitionPanelChildren(children: ReactNode): PartitionedPanelChildren {
  const buckets: PartitionedPanelChildren = {
    leading: [],
    body: [],
    trailing: [],
  }
  collectPanelChildren(children, buckets)
  return buckets
}

// ---------------------------------------------------------------------------
// Root Props
// ---------------------------------------------------------------------------

export interface ResponsiveNavigationMenuDrawerProps extends DrawerSnapPointsConfig {
  readonly showSwipeHandle?: boolean | undefined
  readonly disablePointerDismissal?: boolean | undefined
}

export interface ResponsiveNavigationMenuSheetProps {
  readonly disablePointerDismissal?: boolean | undefined
}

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

// ---------------------------------------------------------------------------
// Shared Core Root (Accordion default; Drilldown injected via strategy)
// ---------------------------------------------------------------------------

interface TopLevelNavigationMenuRootProps<
  TBreakpoint extends string = Breakpoint,
> extends ResponsiveNavigationMenuProps<TBreakpoint> {
  readonly presentation: NavigationPresentation
  readonly drilldown: NavigationDrilldownStrategy | null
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
}: TopLevelNavigationMenuRootProps<TBreakpoint>) {
  const config = useResponsiveConfig()
  const compiled = compileResponsiveTable<
    ResponsiveNavigationMenuSurface,
    Readonly<Record<string, string>>
  >(responsive, "navigation-menu", config)
  const resolved = useResponsiveSurface<
    ResponsiveNavigationMenuSurface,
    TBreakpoint
  >(responsive, "navigation-menu")

  const surface = resolved.surface
  const resolvedModal = resolveSurfaceModal<ResponsiveNavigationMenuSurface>(
    modalProp,
    surface,
    true,
  )
  const snapPointsProps = useDrawerSnapPointsGuard(
    drawerProps,
    resolved,
    compiled,
    presentation === "drilldown"
      ? "ResponsiveNavigationMenuDrilldown"
      : "ResponsiveNavigationMenu",
  )

  const isOpenControlled = openProp !== undefined
  const isValueControlled = valueProp !== undefined

  const [uncontrolledOpen, setUncontrolledOpen] = useState<boolean>(defaultOpen)
  const [uncontrolledValue, setUncontrolledValue] = useState<string | null>(
    defaultValue,
  )
  const [prevSurface, setPrevSurface] =
    useState<ResponsiveNavigationMenuSurface>(surface)

  // Render-time surface transition adjustments (no Effects):
  // - Widening to "navigation-menu" resets uncontrolled `open` (preventing ghost-reopen).
  // - Live Drilldown swaps reset transient uncontrolled drill-in depth while keeping root open.
  if (prevSurface !== surface) {
    setPrevSurface(surface)
    if (surface === "navigation-menu") {
      if (!isOpenControlled && uncontrolledOpen) {
        setUncontrolledOpen(false)
      }
      if (!isValueControlled && uncontrolledValue !== null) {
        setUncontrolledValue(null)
      }
    } else if (
      presentation === "drilldown" &&
      !isValueControlled &&
      uncontrolledValue !== null
    ) {
      setUncontrolledValue(null)
    }
  }

  const effectiveOpen = isOpenControlled ? openProp : uncontrolledOpen
  const effectiveValue = isValueControlled ? valueProp : uncontrolledValue

  const triggerElementRef = useRef<HTMLElement | null>(null)
  const closingAllRef = useRef<boolean>(false)
  const effectiveOpenRef = useRef<boolean>(effectiveOpen)
  const overlayActionsRef = useRef<ResponsiveOverlayPrimitiveActions | null>(
    null,
  )

  useIsomorphicLayoutEffect(() => {
    effectiveOpenRef.current = effectiveOpen
  }, [effectiveOpen])

  const setTriggerElement = useCallback((element: HTMLElement | null) => {
    triggerElementRef.current = element
  }, [])

  const isClosingAll = useCallback(() => closingAllRef.current, [])
  const isRootOpen = useCallback(() => effectiveOpenRef.current, [])

  const setOpen = useCallback(
    (
      nextOpen: boolean,
      eventDetails: ResponsiveNavigationMenuChangeEventDetails,
    ) => {
      onOpenChange?.(nextOpen, eventDetails)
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
        effectiveOpenRef.current = nextOpen
        setUncontrolledOpen(nextOpen)
      }
      if (!nextOpen && presentation === "drilldown") {
        drilldown?.controller.reset()
        if (!isValueControlled) {
          setUncontrolledValue(null)
        }
      }
    },
    [
      drilldown,
      isOpenControlled,
      isValueControlled,
      onOpenChange,
      presentation,
    ],
  )

  const setValue = useCallback(
    (
      nextValue: string | null,
      eventDetails: ResponsiveNavigationMenuChangeEventDetails,
    ) => {
      onValueChange?.(nextValue, eventDetails)
      if (eventDetails.isCanceled) {
        return
      }
      if (!isValueControlled) {
        setUncontrolledValue(nextValue)
      }
    },
    [isValueControlled, onValueChange],
  )

  const closeAll = useCallback(
    (details?: ResponsiveNavigationMenuChangeEventDetails) => {
      const eventDetails =
        details ?? createSyntheticChangeDetails("imperative-action")

      if (surface === "navigation-menu") {
        setValue(null, eventDetails)
        if (!eventDetails.isCanceled) {
          actionsRef?.current?.close()
        }
        return
      }

      closingAllRef.current = true
      setOpen(false, eventDetails)
    },
    [actionsRef, setOpen, setValue, surface],
  )

  const fallbackFinalFocus = useCallback<
    Exclude<
      ResponsiveOverlayFinalFocus,
      boolean | RefObject<HTMLElement | null> | undefined
    >
  >(() => {
    const triggerEl = triggerElementRef.current
    if (triggerEl !== null && triggerEl.isConnected) {
      return triggerEl
    }
    return true
  }, [])

  const resolveFinalFocus = useCallback(
    (
      userFinalFocus?: ResponsiveOverlayFinalFocus,
    ): ResponsiveOverlayFinalFocus => {
      if (userFinalFocus !== undefined) {
        return userFinalFocus
      }
      return fallbackFinalFocus
    },
    [fallbackFinalFocus],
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
          setOpen,
        )
        return
      }
      setOpen(nextOpen, eventDetails)
    },
    [drilldown, setOpen],
  )

  const contextValue = useMemo<ResponsiveNavigationMenuContextValue>(
    () => ({
      state: {
        resolved,
        presentation,
        open: effectiveOpen,
        value: effectiveValue,
        isNested: false,
      },
      actions: {
        setOpen,
        setValue,
        closeAll,
      },
    }),
    [
      closeAll,
      effectiveOpen,
      effectiveValue,
      presentation,
      resolved,
      setOpen,
      setValue,
    ],
  )

  const internalContextValue =
    useMemo<ResponsiveNavigationMenuInternalContextValue>(
      () => ({
        navAriaLabel: ariaLabel ?? "Navigation",
        navAriaLabelledBy: ariaLabelledBy,
        modal: resolvedModal,
        setTriggerElement,
        resolveFinalFocus,
        isClosingAll,
        isRootOpen,
        drilldown,
      }),
      [
        ariaLabel,
        ariaLabelledBy,
        drilldown,
        isClosingAll,
        isRootOpen,
        resolveFinalFocus,
        resolvedModal,
        setTriggerElement,
      ],
    )

  if (surface === "navigation-menu") {
    const hasCustomPositioner = containsElementOfType(
      children,
      ResponsiveNavigationMenuPositioner,
      [ResponsiveNavigationMenuPanel],
    )

    return (
      <ResponsiveNavigationMenuContext value={contextValue}>
        <ResponsiveNavigationMenuInternalContext value={internalContextValue}>
          {hasCustomPositioner ? (
            <NavigationMenuPrimitive.Root
              data-slot="navigation-menu"
              data-surface="navigation-menu"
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
                "group/navigation-menu relative flex max-w-max flex-1 items-center justify-center",
                className,
              )}
              {...navProps}
            >
              {children}
            </NavigationMenuPrimitive.Root>
          ) : (
            <NavigationMenu
              data-surface="navigation-menu"
              align={align}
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
              className={className}
              {...navProps}
            >
              {children}
            </NavigationMenu>
          )}
        </ResponsiveNavigationMenuInternalContext>
      </ResponsiveNavigationMenuContext>
    )
  }

  if (surface === "drawer") {
    return (
      <ResponsiveNavigationMenuContext value={contextValue}>
        <ResponsiveNavigationMenuInternalContext value={internalContextValue}>
          <Drawer
            open={effectiveOpen}
            modal={resolvedModal}
            swipeDirection={resolved.swipeDirection}
            showSwipeHandle={drawerProps?.showSwipeHandle}
            disablePointerDismissal={drawerProps?.disablePointerDismissal}
            onOpenChange={(nextOpen, eventDetails) => {
              setOpen(nextOpen, eventDetails)
            }}
            onOpenChangeComplete={onOpenChangeComplete}
            actionsRef={overlayActionsRef}
            {...snapPointsProps}
          >
            {children}
          </Drawer>
        </ResponsiveNavigationMenuInternalContext>
      </ResponsiveNavigationMenuContext>
    )
  }

  return (
    <ResponsiveNavigationMenuContext value={contextValue}>
      <ResponsiveNavigationMenuInternalContext value={internalContextValue}>
        <Sheet
          open={effectiveOpen}
          modal={resolvedModal}
          disablePointerDismissal={sheetProps?.disablePointerDismissal}
          onOpenChange={handleSheetOpenChange}
          onOpenChangeComplete={onOpenChangeComplete}
          actionsRef={overlayActionsRef}
        >
          {children}
        </Sheet>
      </ResponsiveNavigationMenuInternalContext>
    </ResponsiveNavigationMenuContext>
  )
}

interface NestedNavigationMenuRootProps<
  TBreakpoint extends string = Breakpoint,
> extends ResponsiveNavigationMenuProps<TBreakpoint> {
  readonly parentNav: ResponsiveNavigationMenuContextValue
  readonly parentInternal: ResponsiveNavigationMenuInternalContextValue
  readonly drilldownOverride: NavigationDrilldownStrategy | null
}

function NestedNavigationMenuRoot<TBreakpoint extends string = Breakpoint>({
  parentNav,
  parentInternal,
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
}: NestedNavigationMenuRootProps<TBreakpoint>) {
  // Inherit parent Surface directly (zero extra matchMedia listeners).
  const resolved = parentNav.state.resolved
  const surface = resolved.surface
  const inheritedDrilldown = drilldownOverride ?? parentInternal.drilldown
  const presentation: NavigationPresentation =
    inheritedDrilldown !== null ? "drilldown" : parentNav.state.presentation

  const isValueControlled = valueProp !== undefined
  const [uncontrolledValue, setUncontrolledValue] = useState<string | null>(
    defaultValue,
  )
  const [prevSurface, setPrevSurface] =
    useState<ResponsiveNavigationMenuSurface>(surface)

  if (prevSurface !== surface) {
    setPrevSurface(surface)
    if (
      presentation === "drilldown" &&
      !isValueControlled &&
      uncontrolledValue !== null
    ) {
      setUncontrolledValue(null)
    }
  }

  const effectiveValue = isValueControlled ? valueProp : uncontrolledValue

  const setValue = useCallback(
    (
      nextValue: string | null,
      eventDetails: ResponsiveNavigationMenuChangeEventDetails,
    ) => {
      onValueChange?.(nextValue, eventDetails)
      if (eventDetails.isCanceled) {
        return
      }
      if (!isValueControlled) {
        setUncontrolledValue(nextValue)
      }
    },
    [isValueControlled, onValueChange],
  )

  const closeAll = useCallback(
    (details?: ResponsiveNavigationMenuChangeEventDetails) => {
      const eventDetails =
        details ?? createSyntheticChangeDetails("imperative-action")
      parentNav.actions.closeAll(eventDetails)
      if (!eventDetails.isCanceled && !isValueControlled) {
        setUncontrolledValue(null)
      }
    },
    [isValueControlled, parentNav.actions],
  )

  const contextValue = useMemo<ResponsiveNavigationMenuContextValue>(
    () => ({
      state: {
        resolved,
        presentation,
        open: parentNav.state.open,
        value: effectiveValue,
        isNested: true,
      },
      actions: {
        setOpen: parentNav.actions.setOpen,
        setValue,
        closeAll,
      },
    }),
    [
      closeAll,
      effectiveValue,
      parentNav.actions.setOpen,
      parentNav.state.open,
      presentation,
      resolved,
      setValue,
    ],
  )

  const internalContextValue =
    useMemo<ResponsiveNavigationMenuInternalContextValue>(
      () => ({
        ...parentInternal,
        navAriaLabel: ariaLabel ?? parentInternal.navAriaLabel,
        navAriaLabelledBy: ariaLabelledBy ?? parentInternal.navAriaLabelledBy,
        drilldown: inheritedDrilldown,
      }),
      [ariaLabel, ariaLabelledBy, inheritedDrilldown, parentInternal],
    )

  if (surface === "navigation-menu") {
    return (
      <ResponsiveNavigationMenuContext value={contextValue}>
        <ResponsiveNavigationMenuInternalContext value={internalContextValue}>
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
            className={cn("relative flex flex-col gap-2", className)}
            {...navProps}
          >
            {children}
            <NavigationMenuPrimitive.Viewport
              data-slot="navigation-menu-viewport"
              className="relative w-full overflow-hidden"
            />
          </NavigationMenuPrimitive.Root>
        </ResponsiveNavigationMenuInternalContext>
      </ResponsiveNavigationMenuContext>
    )
  }

  return (
    <ResponsiveNavigationMenuContext value={contextValue}>
      <ResponsiveNavigationMenuInternalContext value={internalContextValue}>
        <div
          data-slot="responsive-navigation-menu-nested"
          data-surface={surface}
          className={cn("flex w-full flex-col", className)}
        >
          {children}
        </div>
      </ResponsiveNavigationMenuInternalContext>
    </ResponsiveNavigationMenuContext>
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
  const parentNav = use(ResponsiveNavigationMenuContext)
  const parentInternal = use(ResponsiveNavigationMenuInternalContext)

  if (parentNav !== null && parentInternal !== null) {
    return (
      <NestedNavigationMenuRoot
        {...props}
        parentNav={parentNav}
        parentInternal={parentInternal}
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

interface NavigationDrilldownItemContextValue {
  readonly itemId: string
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection
  readonly isOpen: boolean
  readonly isInPath: boolean
  readonly isActive: boolean
  readonly capturedTitle: string
  readonly fallbackTitle: string
  readonly setCapturedTitle: (title: string) => void
  readonly setTriggerElement: (element: HTMLButtonElement | null) => void
  readonly getTriggerElement: () => HTMLButtonElement | null
}

const NavigationDrilldownItemContext =
  createContext<NavigationDrilldownItemContextValue | null>(null)

function useNavigationDrilldownItem(
  componentName: string,
): NavigationDrilldownItemContextValue {
  const context = use(NavigationDrilldownItemContext)
  if (context === null) {
    throw new Error(
      `${componentName} must be used within ResponsiveNavigationMenuItem.`,
    )
  }
  return context
}

function NavigationDrilldownSheetBody({
  body,
  needsSheetCloseClearance,
  controller,
}: NavigationDrilldownSheetBodyRenderProps) {
  const nav = useResponsiveNavigationMenuContext(
    "ResponsiveNavigationMenuDrilldown",
  )

  const handleRootSectionChange = useCallback(
    (nextSectionId: string | null) => {
      const details = createSyntheticChangeDetails(
        nextSectionId === null ? "escape-key" : "trigger-press",
      )
      nav.actions.setValue(nextSectionId, details)
    },
    [nav.actions],
  )

  return (
    <ActionSheetDrilldownProvider
      controller={controller}
      controlledSectionId={nav.state.value}
      initialSectionId={nav.state.value}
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
  children,
  restProps,
}: NavigationDrilldownItemRenderProps) {
  const nav = useResponsiveNavigationMenuContext("ResponsiveNavigationMenuItem")
  const drilldown = useOptionalActionSheetDrilldown()

  const resolved = nav.state.resolved
  const surface: "drawer" | "sheet" =
    resolved.surface === "sheet" ? "sheet" : "drawer"
  const edge: EdgeDirection =
    "edge" in resolved
      ? resolved.edge
      : surface === "sheet"
        ? "right"
        : "bottom"

  const [capturedTitle, setCapturedTitle] = useState<string>("")
  const triggerElementRef = useRef<HTMLButtonElement | null>(null)

  const setTriggerElement = useCallback((element: HTMLButtonElement | null) => {
    triggerElementRef.current = element
  }, [])

  const getTriggerElement = useCallback(() => triggerElementRef.current, [])

  const hasContent = containsElementOfType(
    children,
    ResponsiveNavigationMenuContent,
  )
  const fallbackTitle = findTriggerLabelInChildren(children)

  const isDrawerOpen = surface === "drawer" && nav.state.value === itemId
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

  const handleNestedDrawerOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: DrawerPrimitive.Root.ChangeEventDetails,
    ) => {
      if (disabled && nextOpen) {
        eventDetails.cancel()
        return
      }
      nav.actions.setValue(nextOpen ? itemId : null, eventDetails)
    },
    [disabled, itemId, nav.actions],
  )

  const itemContextValue = useMemo<NavigationDrilldownItemContextValue>(
    () => ({
      itemId,
      surface,
      edge,
      isOpen,
      isInPath: surface === "sheet" ? sheetInPath : isDrawerOpen,
      isActive: surface === "sheet" ? sheetIsActive : isDrawerOpen,
      capturedTitle,
      fallbackTitle,
      setCapturedTitle,
      setTriggerElement,
      getTriggerElement,
    }),
    [
      capturedTitle,
      edge,
      fallbackTitle,
      getTriggerElement,
      isDrawerOpen,
      isOpen,
      itemId,
      setTriggerElement,
      sheetInPath,
      sheetIsActive,
      surface,
    ],
  )

  if (surface === "drawer" && hasContent) {
    return (
      <NavigationDrilldownItemContext value={itemContextValue}>
        <li
          data-slot="responsive-navigation-menu-item"
          data-surface="drawer"
          className={cn("list-none", className)}
          {...restProps}
        >
          <Drawer
            open={isDrawerOpen}
            onOpenChange={handleNestedDrawerOpenChange}
            swipeDirection={toDrawerSwipeDirection(edge)}
          >
            {children}
          </Drawer>
        </li>
      </NavigationDrilldownItemContext>
    )
  }

  return (
    <NavigationDrilldownItemContext value={itemContextValue}>
      <li
        data-slot="responsive-navigation-menu-item"
        data-surface={surface}
        className={cn("list-none", className)}
        {...restProps}
      >
        {children}
      </li>
    </NavigationDrilldownItemContext>
  )
}

interface NavigationSheetDrilldownTriggerProps {
  readonly triggerRef: Ref<HTMLButtonElement>
  readonly disabled: boolean | undefined
  readonly expanded: boolean
  readonly className: string | undefined
  readonly onClick: (event: MouseEvent<HTMLButtonElement>) => void
  readonly children: ReactNode
  readonly restProps: NavigationDrilldownTriggerRenderProps["restProps"]
}

function NavigationSheetDrilldownTrigger({
  triggerRef,
  disabled,
  expanded,
  className,
  onClick,
  children,
  restProps,
}: NavigationSheetDrilldownTriggerProps) {
  return useRender({
    defaultTagName: "button",
    ref: triggerRef,
    props: {
      type: "button",
      disabled,
      "aria-expanded": expanded,
      "data-slot": "responsive-navigation-menu-trigger",
      "data-surface": "sheet",
      "data-disabled": disabled ? "" : undefined,
      className: cn(
        "flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-foreground outline-none transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 data-disabled:pointer-events-none data-disabled:opacity-50",
        className,
      ),
      onClick,
      ...restProps,
      children: (
        <>
          <span className="min-w-0 truncate">{children}</span>
          <ChevronRightIcon
            aria-hidden="true"
            className="ml-auto size-4 shrink-0 text-muted-foreground"
          />
        </>
      ),
    },
  })
}

function NavigationDrilldownTrigger({
  disabled,
  className,
  onClick,
  ref,
  children,
  restProps,
}: NavigationDrilldownTriggerRenderProps) {
  const nav = useResponsiveNavigationMenuContext(
    "ResponsiveNavigationMenuTrigger",
  )
  const item = useNavigationDrilldownItem("ResponsiveNavigationMenuTrigger")
  const drilldown = useOptionalActionSheetDrilldown()

  const attachTriggerRef = useCallback(
    (node: HTMLButtonElement | null) => {
      item.setTriggerElement(node)
    },
    [item],
  )

  const mergedTriggerRef = useCallback(
    (node: HTMLButtonElement | null) => {
      mergeRefs(attachTriggerRef, ref)(node)
    },
    [attachTriggerRef, ref],
  )

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (disabled) {
      event.preventDefault()
      return
    }

    const label = event.currentTarget.textContent?.trim() ?? ""
    if (label.length > 0) {
      item.setCapturedTitle(label)
    }

    onClick?.(event)
    if (event.defaultPrevented) {
      return
    }

    if (item.surface === "sheet" && drilldown !== null) {
      if (!nav.state.isNested) {
        drilldown.actions.push({
          id: item.itemId,
          title: label,
          triggerElement: event.currentTarget,
        })
        return
      }

      const openDetails = createSyntheticChangeDetails(
        "trigger-press",
        event.nativeEvent,
      )
      nav.actions.setValue(item.itemId, openDetails)
      if (openDetails.isCanceled) {
        return
      }

      drilldown.actions.push({
        id: item.itemId,
        title: label,
        triggerElement: event.currentTarget,
        onRequestClose: () => {
          const closeDetails = createSyntheticChangeDetails("escape-key")
          nav.actions.setValue(null, closeDetails)
          if (!closeDetails.isCanceled) {
            drilldown.actions.remove(item.itemId)
          }
        },
      })
    }
  }

  if (item.surface === "drawer") {
    return (
      <DrawerTrigger
        ref={mergeRefs(attachTriggerRef, ref)}
        type="button"
        disabled={disabled}
        aria-expanded={item.isOpen}
        data-slot="responsive-navigation-menu-trigger"
        data-surface="drawer"
        data-disabled={disabled ? "" : undefined}
        className={cn(
          "flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-foreground outline-none transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 data-disabled:pointer-events-none data-disabled:opacity-50",
          className,
        )}
        onClick={handleClick}
        {...restProps}
      >
        <span className="min-w-0 truncate">{children}</span>
        <ChevronRightIcon
          aria-hidden="true"
          className="ml-auto size-4 shrink-0 text-muted-foreground"
        />
      </DrawerTrigger>
    )
  }

  return (
    <NavigationSheetDrilldownTrigger
      triggerRef={mergedTriggerRef}
      disabled={disabled}
      expanded={item.isInPath}
      className={className}
      onClick={handleClick}
      restProps={restProps}
    >
      {children}
    </NavigationSheetDrilldownTrigger>
  )
}

function NavigationDrilldownContent({
  title: titleProp,
  backLabel,
  className,
  children,
  restProps,
}: NavigationDrilldownContentRenderProps) {
  const internal = useResponsiveNavigationMenuInternal(
    "ResponsiveNavigationMenuContent",
  )
  const item = useNavigationDrilldownItem("ResponsiveNavigationMenuContent")
  const drilldown = useOptionalActionSheetDrilldown()

  const stackEntry =
    item.surface === "sheet" && drilldown !== null
      ? drilldown.state.path.find((entry) => entry.id === item.itemId)
      : undefined

  const resolvedTitle =
    titleProp ??
    (item.capturedTitle.length > 0
      ? item.capturedTitle
      : stackEntry?.title && stackEntry.title.length > 0
        ? stackEntry.title
        : item.fallbackTitle.length > 0
          ? item.fallbackTitle
          : undefined)

  const resolveNestedDrawerFinalFocus = useCallback<
    Exclude<
      ResponsiveOverlayFinalFocus,
      boolean | RefObject<HTMLElement | null> | undefined
    >
  >(() => {
    if (internal.isClosingAll() || !internal.isRootOpen()) {
      return false
    }
    const triggerEl = item.getTriggerElement()
    if (triggerEl !== null && triggerEl.isConnected) {
      return triggerEl
    }
    return true
  }, [internal, item])

  if (item.surface === "drawer") {
    return (
      <ResponsiveDrawerContentShell
        edge={item.edge}
        open={item.isOpen}
        finalFocus={resolveNestedDrawerFinalFocus}
        componentName="ResponsiveNavigationMenuDrilldown"
        innerDataSlot="responsive-navigation-menu-drilldown-inner"
      >
        <div
          data-slot="responsive-navigation-menu-drilldown-header"
          className="flex shrink-0 items-center gap-1 border-b px-2 py-1"
        >
          <DrawerClose
            type="button"
            aria-label={backLabel}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center gap-1 rounded-md px-2 text-sm font-medium text-foreground outline-hidden transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground"
          >
            <ChevronLeftIcon aria-hidden="true" className="size-4 shrink-0" />
            <span>{backLabel}</span>
          </DrawerClose>
          <DrawerTitle className="min-w-0 flex-1 truncate pr-2">
            {resolvedTitle ?? <span className="sr-only">{backLabel}</span>}
          </DrawerTitle>
        </div>
        <ResponsiveOverlayBody dataSlot="responsive-navigation-menu-drilldown-body">
          <InNavigationContentContext value={true}>
            <div
              data-slot="responsive-navigation-menu-content"
              data-surface="drawer"
              className={cn(
                className,
                "w-full max-w-full overflow-x-clip p-2 [&>*]:max-w-full",
              )}
              {...restProps}
            >
              {children}
            </div>
          </InNavigationContentContext>
        </ResponsiveOverlayBody>
      </ResponsiveDrawerContentShell>
    )
  }

  if (
    drilldown === null ||
    !item.isInPath ||
    drilldown.meta.slotElement === null
  ) {
    return null
  }

  return createPortal(
    <div
      data-slot="responsive-navigation-menu-drilldown-panel"
      data-surface="sheet"
      data-state={item.isActive ? "active" : "inactive"}
      hidden={!item.isActive}
      className="flex min-h-0 flex-1 flex-col transition duration-150 ease-out starting:translate-x-2 starting:opacity-0 motion-reduce:transition-none motion-reduce:starting:translate-x-0"
    >
      <div
        data-slot="responsive-navigation-menu-drilldown-header"
        className="flex shrink-0 items-center gap-1 border-b py-1 pr-10 pl-2"
      >
        <Button
          ref={(node) => {
            drilldown.meta.setBackButtonElement(item.itemId, node)
          }}
          type="button"
          variant="ghost"
          size="lg"
          data-slot="responsive-navigation-menu-drilldown-back"
          aria-label={backLabel}
          onClick={() => {
            drilldown.actions.pop()
          }}
          className="min-h-11 min-w-11 shrink-0 gap-1 px-2"
        >
          <ChevronLeftIcon aria-hidden="true" data-icon="inline-start" />
          <span>{backLabel}</span>
        </Button>
        <span
          data-slot="responsive-navigation-menu-drilldown-title"
          className="min-w-0 flex-1 truncate font-heading text-sm font-medium text-foreground"
        >
          {resolvedTitle}
        </span>
      </div>
      <ResponsiveOverlayBody dataSlot="responsive-navigation-menu-drilldown-body">
        <InNavigationContentContext value={true}>
          <div
            data-slot="responsive-navigation-menu-content"
            data-surface="sheet"
            className={cn(
              className,
              "w-full max-w-full overflow-x-clip p-2 [&>*]:max-w-full",
            )}
            {...restProps}
          >
            {children}
          </div>
        </InNavigationContentContext>
      </ResponsiveOverlayBody>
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
  const parentNav = use(ResponsiveNavigationMenuContext)
  const parentInternal = use(ResponsiveNavigationMenuInternalContext)
  const controller = useActionSheetDrilldownController()

  const strategy = useMemo<NavigationDrilldownStrategy>(
    () => ({
      controller,
      SheetBody: NavigationDrilldownSheetBody,
      Item: NavigationDrilldownItem,
      Trigger: NavigationDrilldownTrigger,
      Content: NavigationDrilldownContent,
    }),
    [controller],
  )

  if (parentNav !== null && parentInternal !== null) {
    return (
      <NestedNavigationMenuRoot
        {...props}
        parentNav={parentNav}
        parentInternal={parentInternal}
        drilldownOverride={parentInternal.drilldown ?? strategy}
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
  DrawerPrimitive.Trigger.Props,
  "handle" | "payload" | "ref"
> {
  readonly ref?: Ref<HTMLButtonElement> | undefined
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
  const nav = useResponsiveNavigationMenuContext(
    "ResponsiveNavigationMenuMobileTrigger",
  )
  const internal = useResponsiveNavigationMenuInternal(
    "ResponsiveNavigationMenuMobileTrigger",
  )

  const attachTriggerRef = useCallback(
    (node: HTMLButtonElement | null) => {
      internal.setTriggerElement(node)
    },
    [internal],
  )

  if (nav.state.isNested || nav.state.resolved.surface === "navigation-menu") {
    return null
  }

  if (nav.state.resolved.surface === "drawer") {
    return (
      <DrawerTrigger
        ref={mergeRefs(attachTriggerRef, ref)}
        data-slot="responsive-navigation-menu-mobile-trigger"
        data-surface="drawer"
        data-edge={nav.state.resolved.edge}
        {...props}
      />
    )
  }

  return (
    <SheetTrigger
      ref={mergeRefs(attachTriggerRef, ref)}
      data-slot="responsive-navigation-menu-mobile-trigger"
      data-surface="sheet"
      data-edge={nav.state.resolved.edge}
      {...(props as Omit<DialogPrimitive.Trigger.Props, "ref">)}
    />
  )
}

// ---------------------------------------------------------------------------
// Shared Adapted Overlay Shell (used by opt-in Panel and auto-mounted List)
// ---------------------------------------------------------------------------

interface NavigationOverlayShellProps extends Omit<
  ComponentProps<"div">,
  "className" | "ref"
> {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly className?: string | undefined
  readonly showCloseButton?: boolean | undefined
  readonly initialFocus?: DrawerPrimitive.Popup.Props["initialFocus"]
  readonly finalFocus?: ResponsiveOverlayFinalFocus | undefined
  readonly leading?: ReactNode | undefined
  readonly trailing?: ReactNode | undefined
  readonly hasTitle?: boolean | undefined
  readonly children: ReactNode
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
  hasTitle = false,
  children,
  ...props
}: NavigationOverlayShellProps) {
  const nav = useResponsiveNavigationMenuContext(
    "ResponsiveNavigationMenuPanel",
  )
  const internal = useResponsiveNavigationMenuInternal(
    "ResponsiveNavigationMenuPanel",
  )

  const resolvedAriaLabel =
    ariaLabel !== undefined
      ? ariaLabel
      : ariaLabelledBy === undefined &&
          internal.navAriaLabelledBy === undefined &&
          !hasTitle
        ? internal.navAriaLabel
        : undefined
  const resolvedAriaLabelledBy = ariaLabelledBy ?? internal.navAriaLabelledBy

  const popupAriaProps = {
    ...(resolvedAriaLabel !== undefined
      ? { "aria-label": resolvedAriaLabel }
      : {}),
    ...(resolvedAriaLabelledBy !== undefined
      ? { "aria-labelledby": resolvedAriaLabelledBy }
      : {}),
  }

  const resolvedFinalFocus = internal.resolveFinalFocus(finalFocus)

  if (nav.state.resolved.surface === "drawer") {
    const edge = nav.state.resolved.edge
    return (
      <ResponsiveNavigationMenuPanelPresenceContext value={true}>
        <ResponsiveDrawerContentShell
          ref={ref}
          edge={edge}
          open={nav.state.open}
          componentName="ResponsiveNavigationMenu"
          warnMissingAccessibleName={false}
          innerDataSlot="responsive-navigation-menu-inner"
          initialFocus={initialFocus}
          finalFocus={resolvedFinalFocus}
          className={className}
          {...popupAriaProps}
          {...props}
        >
          {leading}
          <ResponsiveOverlayBody dataSlot="responsive-navigation-menu-body">
            {children}
          </ResponsiveOverlayBody>
          {trailing}
        </ResponsiveDrawerContentShell>
      </ResponsiveNavigationMenuPanelPresenceContext>
    )
  }

  const edge: EdgeDirection =
    "edge" in nav.state.resolved ? nav.state.resolved.edge : "right"
  const hasLeading =
    leading !== null &&
    leading !== undefined &&
    (!Array.isArray(leading) || leading.length > 0)
  const needsSheetCloseClearance = !hasLeading && showCloseButton

  return (
    <ResponsiveNavigationMenuPanelPresenceContext value={true}>
      <ResponsiveNonModalSheetContent
        ref={ref}
        side={edge}
        modal={internal.modal}
        showCloseButton={showCloseButton}
        open={nav.state.open}
        componentName="ResponsiveNavigationMenu"
        warnMissingAccessibleName={false}
        data-surface="sheet"
        data-edge={edge}
        initialFocus={initialFocus}
        finalFocus={resolvedFinalFocus}
        className={className}
        {...popupAriaProps}
        {...props}
      >
        <div
          data-slot="responsive-navigation-menu-inner"
          data-edge={edge}
          className={cn(
            RESPONSIVE_OVERLAY_INNER_CLASS,
            "data-[edge=bottom]:pb-[env(safe-area-inset-bottom,0px)]",
          )}
        >
          {leading}
          {internal.drilldown !== null ? (
            <internal.drilldown.SheetBody
              controller={internal.drilldown.controller}
              body={children}
              needsSheetCloseClearance={needsSheetCloseClearance}
            />
          ) : (
            <ResponsiveOverlayBody
              dataSlot="responsive-navigation-menu-body"
              className={cn(needsSheetCloseClearance && "pt-12")}
            >
              {children}
            </ResponsiveOverlayBody>
          )}
          {trailing}
        </div>
      </ResponsiveNonModalSheetContent>
    </ResponsiveNavigationMenuPanelPresenceContext>
  )
}

// ---------------------------------------------------------------------------
// Opt-in Shell Helpers: Panel, Header, Title, Description, Footer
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

/**
 * Opt-in explicit overlay shell for adapted Drawer and Sheet Surfaces.
 * Passes children through transparently on `"navigation-menu"`.
 */
export function ResponsiveNavigationMenuPanel({
  children,
  ...props
}: ResponsiveNavigationMenuPanelProps) {
  const nav = useResponsiveNavigationMenuContext(
    "ResponsiveNavigationMenuPanel",
  )

  if (nav.state.resolved.surface === "navigation-menu" || nav.state.isNested) {
    return <>{children}</>
  }

  const { leading, body, trailing } = partitionPanelChildren(children)
  const hasTitle = containsElementOfType(
    leading,
    ResponsiveNavigationMenuTitle,
    [ResponsiveNavigationMenuHeader],
  )

  return (
    <NavigationOverlayShell
      leading={leading}
      trailing={trailing}
      hasTitle={hasTitle}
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
  const nav = useResponsiveNavigationMenuContext(
    "ResponsiveNavigationMenuHeader",
  )
  if (nav.state.resolved.surface === "navigation-menu") {
    return null
  }
  if (nav.state.resolved.surface === "drawer") {
    return <DrawerHeader {...props} />
  }
  return <SheetHeader {...props} />
}

export type ResponsiveNavigationMenuTitleProps = Omit<
  DrawerPrimitive.Title.Props,
  "className"
> & {
  readonly className?: string | undefined
}

export function ResponsiveNavigationMenuTitle(
  props: ResponsiveNavigationMenuTitleProps,
) {
  const nav = useResponsiveNavigationMenuContext(
    "ResponsiveNavigationMenuTitle",
  )
  if (nav.state.resolved.surface === "navigation-menu") {
    return null
  }
  if (nav.state.resolved.surface === "drawer") {
    return <DrawerTitle {...props} />
  }
  return <SheetTitle {...props} />
}

export type ResponsiveNavigationMenuDescriptionProps = Omit<
  DrawerPrimitive.Description.Props,
  "className"
> & {
  readonly className?: string | undefined
}

export function ResponsiveNavigationMenuDescription(
  props: ResponsiveNavigationMenuDescriptionProps,
) {
  const nav = useResponsiveNavigationMenuContext(
    "ResponsiveNavigationMenuDescription",
  )
  if (nav.state.resolved.surface === "navigation-menu") {
    return null
  }
  if (nav.state.resolved.surface === "drawer") {
    return <DrawerDescription {...props} />
  }
  return <SheetDescription {...props} />
}

export type ResponsiveNavigationMenuFooterProps = ComponentProps<"div">

export function ResponsiveNavigationMenuFooter(
  props: ResponsiveNavigationMenuFooterProps,
) {
  const nav = useResponsiveNavigationMenuContext(
    "ResponsiveNavigationMenuFooter",
  )
  if (nav.state.resolved.surface === "navigation-menu") {
    return null
  }
  if (nav.state.resolved.surface === "drawer") {
    return <DrawerFooter {...props} />
  }
  return <SheetFooter {...props} />
}

// ---------------------------------------------------------------------------
// List, Item, Trigger, Content, Link, Indicator, Positioner
// ---------------------------------------------------------------------------

export interface ResponsiveNavigationMenuListProps extends Omit<
  ComponentProps<"ul">,
  "className" | "ref"
> {
  readonly ref?: Ref<HTMLUListElement> | undefined
  readonly className?: string | undefined
}

export function ResponsiveNavigationMenuList({
  className,
  children,
  ref,
  ...props
}: ResponsiveNavigationMenuListProps) {
  const nav = useResponsiveNavigationMenuContext("ResponsiveNavigationMenuList")
  const internal = useResponsiveNavigationMenuInternal(
    "ResponsiveNavigationMenuList",
  )
  const insidePanel = use(ResponsiveNavigationMenuPanelPresenceContext)

  const surface = nav.state.resolved.surface

  if (surface === "navigation-menu") {
    return (
      <NavigationMenuList
        ref={ref}
        data-surface="navigation-menu"
        className={className}
        {...(props as Omit<
          ComponentProps<typeof NavigationMenuList>,
          "className" | "ref"
        >)}
      >
        {children}
      </NavigationMenuList>
    )
  }

  const accordionValue = nav.state.value !== null ? [nav.state.value] : []

  const listNode =
    internal.drilldown !== null ? (
      <ul
        ref={ref}
        data-slot="responsive-navigation-menu-list"
        data-surface={surface}
        className={cn(
          "m-0 flex w-full list-none flex-col gap-0.5 p-2",
          className,
        )}
        {...props}
      >
        {children}
      </ul>
    ) : (
      <Accordion
        multiple={false}
        value={accordionValue}
        onValueChange={(nextValues, eventDetails) => {
          const nextScalar = normalizeScalarValue(nextValues[0])
          nav.actions.setValue(nextScalar, eventDetails)
        }}
        render={<ul ref={ref} {...props} />}
        data-surface={surface}
        className={cn("m-0 flex w-full list-none flex-col p-2", className)}
      >
        {children}
      </Accordion>
    )

  const wrappedList = nav.state.isNested ? (
    listNode
  ) : (
    <nav
      aria-label={
        internal.navAriaLabelledBy === undefined
          ? internal.navAriaLabel
          : undefined
      }
      aria-labelledby={internal.navAriaLabelledBy}
      className="flex w-full flex-col"
    >
      {listNode}
    </nav>
  )

  if (!nav.state.isNested && !insidePanel) {
    return <NavigationOverlayShell>{wrappedList}</NavigationOverlayShell>
  }

  return wrappedList
}

export interface ResponsiveNavigationMenuItemProps extends Omit<
  ComponentProps<"li">,
  "value" | "className"
> {
  readonly value?: string | undefined
  readonly disabled?: boolean | undefined
  readonly className?: string | undefined
}

export function ResponsiveNavigationMenuItem({
  value,
  disabled = false,
  className,
  children,
  ...props
}: ResponsiveNavigationMenuItemProps) {
  const nav = useResponsiveNavigationMenuContext("ResponsiveNavigationMenuItem")
  const internal = useResponsiveNavigationMenuInternal(
    "ResponsiveNavigationMenuItem",
  )
  const generatedId = useId()
  const resolvedValue = value !== undefined ? String(value) : generatedId

  const surface = nav.state.resolved.surface

  if (surface === "navigation-menu") {
    return (
      <NavigationMenuItem
        value={resolvedValue}
        data-surface="navigation-menu"
        className={className}
        {...(props as Omit<
          ComponentProps<typeof NavigationMenuItem>,
          "value" | "className"
        >)}
      >
        {children}
      </NavigationMenuItem>
    )
  }

  if (internal.drilldown !== null) {
    const DrilldownItem = internal.drilldown.Item
    return (
      <DrilldownItem
        itemId={resolvedValue}
        disabled={disabled}
        className={className}
        restProps={props}
      >
        {children}
      </DrilldownItem>
    )
  }

  return (
    <AccordionItem
      value={resolvedValue}
      disabled={disabled}
      render={<li {...props} />}
      data-surface={surface}
      className={cn("list-none", className)}
    >
      {children}
    </AccordionItem>
  )
}

export interface ResponsiveNavigationMenuTriggerProps extends Omit<
  ComponentProps<"button">,
  "className" | "ref"
> {
  readonly ref?: Ref<HTMLButtonElement> | undefined
  readonly className?: string | undefined
}

export function ResponsiveNavigationMenuTrigger({
  disabled = false,
  className,
  onClick,
  ref,
  children,
  ...props
}: ResponsiveNavigationMenuTriggerProps) {
  const nav = useResponsiveNavigationMenuContext(
    "ResponsiveNavigationMenuTrigger",
  )
  const internal = useResponsiveNavigationMenuInternal(
    "ResponsiveNavigationMenuTrigger",
  )
  const surface = nav.state.resolved.surface

  if (surface === "navigation-menu") {
    return (
      <NavigationMenuTrigger
        ref={ref}
        disabled={disabled}
        data-surface="navigation-menu"
        className={className}
        onClick={onClick}
        {...(props as Omit<
          NavigationMenuPrimitive.Trigger.Props,
          "ref" | "disabled" | "className" | "onClick"
        >)}
      >
        {children}
      </NavigationMenuTrigger>
    )
  }

  if (internal.drilldown !== null) {
    const DrilldownTrigger = internal.drilldown.Trigger
    return (
      <DrilldownTrigger
        ref={ref}
        disabled={disabled}
        className={className}
        onClick={onClick}
        restProps={props}
      >
        {children}
      </DrilldownTrigger>
    )
  }

  return (
    <AccordionTrigger
      ref={ref}
      disabled={disabled}
      data-surface={surface}
      data-disabled={disabled ? "" : undefined}
      onClick={onClick}
      className={cn(
        "min-h-11 items-center px-3 py-2.5 no-underline hover:no-underline disabled:pointer-events-none disabled:opacity-50 data-disabled:pointer-events-none data-disabled:opacity-50",
        className,
      )}
      {...(props as Omit<
        AccordionPrimitive.Trigger.Props,
        "ref" | "disabled" | "className" | "onClick"
      >)}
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
}

export function ResponsiveNavigationMenuContent({
  title,
  backLabel = "Back",
  className,
  children,
  ...props
}: ResponsiveNavigationMenuContentProps) {
  const nav = useResponsiveNavigationMenuContext(
    "ResponsiveNavigationMenuContent",
  )
  const internal = useResponsiveNavigationMenuInternal(
    "ResponsiveNavigationMenuContent",
  )
  const surface = nav.state.resolved.surface

  if (surface === "navigation-menu") {
    return (
      <InNavigationContentContext value={true}>
        <NavigationMenuContent
          data-surface="navigation-menu"
          className={className}
          {...(props as Omit<
            NavigationMenuPrimitive.Content.Props,
            "className"
          >)}
        >
          {children}
        </NavigationMenuContent>
      </InNavigationContentContext>
    )
  }

  if (internal.drilldown !== null) {
    const DrilldownContent = internal.drilldown.Content
    return (
      <DrilldownContent
        title={title}
        backLabel={backLabel}
        className={className}
        restProps={props}
      >
        {children}
      </DrilldownContent>
    )
  }

  return (
    <InNavigationContentContext value={true}>
      <AccordionContent
        data-surface={surface}
        className={cn(
          className,
          "w-full max-w-full overflow-x-clip px-2 pb-2 [&>*]:max-w-full [&_a]:no-underline",
        )}
        {...(props as Omit<AccordionPrimitive.Panel.Props, "className">)}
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
  useRender.ComponentProps<"a", ResponsiveNavigationMenuLinkState>,
  "className"
> {
  readonly active?: boolean | undefined
  readonly closeOnClick?: boolean | undefined
  readonly className?: string | undefined
}

function AdaptedNavigationMenuLink({
  active = false,
  closeOnClick = true,
  render,
  className,
  onClick,
  "aria-current": ariaCurrent,
  ref,
  ...props
}: ResponsiveNavigationMenuLinkProps) {
  const nav = useResponsiveNavigationMenuContext("ResponsiveNavigationMenuLink")
  const inContent = use(InNavigationContentContext)

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event)
    if (
      !closeOnClick ||
      event.defaultPrevented ||
      isModifiedOrNonPrimaryClick(event)
    ) {
      return
    }
    nav.actions.closeAll(
      createSyntheticChangeDetails("link-press", event.nativeEvent),
    )
  }

  const state: ResponsiveNavigationMenuLinkState = {
    active,
  }

  return useRender<ResponsiveNavigationMenuLinkState, HTMLAnchorElement>({
    defaultTagName: "a",
    render,
    ref,
    state,
    stateAttributesMapping: NAVIGATION_LINK_STATE_MAPPING,
    props: {
      "data-slot": "responsive-navigation-menu-link",
      "data-surface": nav.state.resolved.surface,
      "aria-current": active ? "page" : ariaCurrent,
      className: cn(
        inContent
          ? "flex w-full items-center gap-2 rounded-md p-2 text-sm text-foreground no-underline outline-none transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 data-active:bg-muted/50 data-active:hover:bg-muted [&_svg:not([class*='size-'])]:size-4"
          : "flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-foreground no-underline outline-none transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 data-active:bg-muted/50 data-active:hover:bg-muted [&_svg:not([class*='size-'])]:size-4",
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
  const nav = useResponsiveNavigationMenuContext("ResponsiveNavigationMenuLink")

  if (nav.state.resolved.surface === "navigation-menu") {
    const handleNativeClick = (event: MouseEvent<HTMLAnchorElement>) => {
      onClick?.(event)
      if (
        !closeOnClick ||
        event.defaultPrevented ||
        isModifiedOrNonPrimaryClick(event)
      ) {
        return
      }
      nav.actions.closeAll(
        createSyntheticChangeDetails("link-press", event.nativeEvent),
      )
    }

    return (
      <NavigationMenuLink
        ref={ref}
        active={active}
        closeOnClick={false}
        render={render as NavigationMenuPrimitive.Link.Props["render"]}
        data-surface="navigation-menu"
        aria-current={active ? "page" : ariaCurrent}
        className={className}
        onClick={handleNativeClick}
        {...(props as Omit<
          NavigationMenuPrimitive.Link.Props,
          | "ref"
          | "active"
          | "closeOnClick"
          | "render"
          | "className"
          | "onClick"
          | "aria-current"
        >)}
      />
    )
  }

  return (
    <AdaptedNavigationMenuLink
      active={active}
      closeOnClick={closeOnClick}
      render={render}
      className={className}
      onClick={onClick}
      aria-current={ariaCurrent}
      ref={ref}
      {...props}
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
  const nav = useResponsiveNavigationMenuContext(
    "ResponsiveNavigationMenuIndicator",
  )

  if (nav.state.resolved.surface !== "navigation-menu") {
    return null
  }

  return <NavigationMenuIndicator {...props} />
}

export type ResponsiveNavigationMenuPositionerProps =
  NavigationMenuPrimitive.Positioner.Props

/**
 * Native-Surface-only positioner. Returns `null` on Drawer and Sheet Surfaces.
 */
export function ResponsiveNavigationMenuPositioner(
  props: ResponsiveNavigationMenuPositionerProps,
) {
  const nav = useResponsiveNavigationMenuContext(
    "ResponsiveNavigationMenuPositioner",
  )

  if (nav.state.resolved.surface !== "navigation-menu") {
    return null
  }

  return <NavigationMenuPositioner {...props} />
}
