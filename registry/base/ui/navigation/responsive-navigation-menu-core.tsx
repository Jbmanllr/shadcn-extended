"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ComponentType,
  type HTMLAttributes,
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
  NAV_INDICATOR_PSEUDO_CLASS,
  NAV_INDICATOR_REST_ACTIVE_RESET_CLASS,
  NAV_INDICATOR_TRIGGER_RESET_CLASS,
} from "@/components/ui/nav-indicator-classes"
import {
  NavigationMenuList,
  NavigationMenuPositioner,
  navigationMenuTriggerStyle,
} from "@/components/ui/navigation-menu"
import type { DrilldownController } from "@/components/ui/responsive-drilldown"
import {
  createOverlayChangeEventDetails,
  ResponsiveAdaptedOverlayRoot,
  useIsomorphicLayoutEffect,
  useResponsiveOverlayController,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveSheetOptions,
} from "@/components/ui/responsive-overlay"
import {
  useBarRetractionLock,
  useBarRetractionLockContext,
  type BarOrientation,
} from "@/lib/bar-retraction-lock-context"
import { useRequiredContext } from "@/lib/react-utils"
import { useResponsiveDefaultEdge } from "@/lib/responsive-config-context"
import {
  isDevEnvironment,
  resolveSurfaceEdge,
  warnDevOnce,
  type Breakpoint,
  type EdgeDirection,
  type OverlayModalMode,
  type ResolvedSurfaceVariant,
  type ResponsiveInput,
  type ResponsiveModalProp,
} from "@/lib/responsive-engine"

const REDUNDANT_NAVIGATION_WORD_RE = /\bnavigation\b/i
const warnedRedundantNavLabels = new Set<string>()

function normalizeAriaLabel(value: string | undefined): string | undefined {
  return value !== undefined && value.trim().length > 0 ? value : undefined
}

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

export interface NavigationLandmarkContextValue {
  readonly navProps: NavigationLandmarkProps
  readonly render: NavigationRootRenderProp
  readonly ref: Ref<HTMLElement> | undefined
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

export interface ResponsiveNavigationMenuTriggerProps extends Omit<
  ComponentProps<"button">,
  "className" | "ref"
> {
  readonly ref?: Ref<HTMLButtonElement> | undefined
  readonly className?: string | undefined
  readonly nativeButton?: boolean | undefined
  readonly render?: NavigationRenderProp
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

const EMPTY_NAV_PROPS: NavigationLandmarkProps = Object.freeze({})
const EMPTY_LANDMARK_CONTEXT: NavigationLandmarkContextValue = Object.freeze({
  navProps: EMPTY_NAV_PROPS,
  render: undefined,
  ref: undefined,
})

function areShallowNavPropsEqual(
  a: NavigationLandmarkProps,
  b: NavigationLandmarkProps,
): boolean {
  if (Object.is(a, b)) {
    return true
  }
  const aRecord = a as Record<string, unknown>
  const bRecord = b as Record<string, unknown>
  const aKeys = Object.keys(aRecord)
  const bKeys = Object.keys(bRecord)
  if (aKeys.length !== bKeys.length) {
    return false
  }
  for (let i = 0; i < aKeys.length; i += 1) {
    const key = aKeys[i]!
    if (key !== bKeys[i] || !Object.is(aRecord[key], bRecord[key])) {
      return false
    }
  }
  return true
}

function useStabilizedNavProps(
  navProps: NavigationLandmarkProps,
): NavigationLandmarkProps {
  const normalized =
    Object.keys(navProps).length === 0 ? EMPTY_NAV_PROPS : navProps
  const [stabilized, setStabilized] = useState<NavigationLandmarkProps>(() =>
    normalized === EMPTY_NAV_PROPS
      ? EMPTY_NAV_PROPS
      : Object.freeze({ ...normalized }),
  )

  if (!areShallowNavPropsEqual(stabilized, normalized)) {
    const next =
      normalized === EMPTY_NAV_PROPS
        ? EMPTY_NAV_PROPS
        : Object.freeze({ ...normalized })
    setStabilized(next)
    return next
  }

  return stabilized
}
const NOOP = () => {}
const NOOP_REGISTER_CUSTOM_POSITIONER = () => NOOP
const DEDUPLICATED_NAV_ROOT_ELEMENT = <div />

const warnedDrilldownMismatch = new Set<string>()
const DRILLDOWN_MISMATCH_WARNING =
  "[shadcn-extended] ResponsiveNavigationMenuDrilldown: Nested inside an Accordion <ResponsiveNavigationMenu>. Inheriting parent Accordion presentation so Drawer and Sheet triggers remain interactive. Use <ResponsiveNavigationMenu> for nested menus inside an Accordion root, or switch the top-level root to <ResponsiveNavigationMenuDrilldown>."

export interface NavigationDrilldownStrategy {
  readonly controller: DrilldownController
  readonly SheetBody: ComponentType<{
    readonly controller: DrilldownController
    readonly leadingSlot: ReactNode
    readonly body: ReactNode
    readonly trailingSlot: ReactNode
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

export interface ResponsiveNavigationMenuStaticContextValue {
  readonly resolved: ResolvedSurfaceVariant<ResponsiveNavigationMenuSurface>
  readonly presentation: NavigationPresentation
  readonly orientation: BarOrientation
  readonly isNested: boolean
  readonly drilldownScopeId: string | null
  readonly actions: ResponsiveNavigationMenuActions
  readonly navAriaLabel: string | undefined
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

export interface ResponsiveNavigationMenuStateContextValue {
  readonly open: boolean
  readonly value: string | null
}

export const ResponsiveNavigationMenuStaticContext =
  createContext<ResponsiveNavigationMenuStaticContextValue | null>(null)
ResponsiveNavigationMenuStaticContext.displayName =
  "ResponsiveNavigationMenu or ResponsiveNavigationMenuDrilldown"
export const ResponsiveNavigationMenuStateContext =
  createContext<ResponsiveNavigationMenuStateContextValue | null>(null)
ResponsiveNavigationMenuStateContext.displayName =
  "ResponsiveNavigationMenu or ResponsiveNavigationMenuDrilldown"
export const NavigationLandmarkContext =
  createContext<NavigationLandmarkContextValue>(EMPTY_LANDMARK_CONTEXT)
export const NavigationItemDisabledContext = createContext<boolean>(false)
export const InNavigationContentContext = createContext<boolean>(false)
export const NavigationPositionerKeyContext = createContext<number>(0)

export function normalizeScalarValue(value: unknown): string | null {
  return value === null || value === undefined || value === ""
    ? null
    : String(value)
}

export function useAdaptedSurfaceEdge(
  resolved: ResolvedSurfaceVariant<ResponsiveNavigationMenuSurface>,
): { readonly surface: "drawer" | "sheet"; readonly edge: EdgeDirection } {
  const defaultEdge = useResponsiveDefaultEdge()
  const surface: "drawer" | "sheet" =
    resolved.surface === "sheet" ? "sheet" : "drawer"
  const edge = resolveSurfaceEdge(
    surface,
    "edge" in resolved ? resolved.edge : undefined,
    defaultEdge,
  )
  return { surface, edge }
}

export function useAdaptedChromeSurface(componentName: string): {
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection
} | null {
  const staticCtx = useRequiredContext(
    ResponsiveNavigationMenuStaticContext,
    componentName,
  )
  const adapted = useAdaptedSurfaceEdge(staticCtx.resolved)
  return staticCtx.resolved.surface === "navigation-menu" ? null : adapted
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
  const latestRef = useRef({
    onValueChange,
    effectiveValue,
  })

  useIsomorphicLayoutEffect(() => {
    latestRef.current.onValueChange = onValueChange
    latestRef.current.effectiveValue = effectiveValue
  }, [effectiveValue, onValueChange])

  const getEffectiveValue = useCallback(
    () => latestRef.current.effectiveValue,
    [],
  )

  const setValue = useCallback(
    (
      nextValue: string | null,
      eventDetails: ResponsiveNavigationMenuChangeEventDetails,
    ) => {
      latestRef.current.onValueChange?.(nextValue, eventDetails)
      if (!eventDetails.isCanceled && !isValueControlled) {
        setUncontrolledValue(nextValue)
      }
    },
    [isValueControlled],
  )

  return {
    effectiveValue,
    getEffectiveValue,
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
  const closingAllRef = useRef<boolean>(false)
  const inSheetOpenChangeRef = useRef<boolean>(false)
  const warnDrilldownInAccordion = useCallback(() => {
    warnDevOnce(
      warnedDrilldownMismatch,
      "drilldown-in-accordion",
      DRILLDOWN_MISMATCH_WARNING,
    )
  }, [])
  const latestRootRef = useRef<{
    onOpenChange: ResponsiveNavigationMenuProps<TBreakpoint>["onOpenChange"]
    effectiveOpen: boolean
    setValue: (
      next: string | null,
      details: ResponsiveNavigationMenuChangeEventDetails,
    ) => void
    getEffectiveValue: () => string | null
  }>({
    onOpenChange,
    effectiveOpen: false,
    setValue: NOOP,
    getEffectiveValue: () => null,
  })

  // Closing an uncontrolled root drill-down overlay resets transient sheet
  // drill-in depth and clears active section `value`. On controlled `open`,
  // defer state reset to the actual `open: true -> false` transition so
  // rejected dismissal requests preserve drilldown depth (`CODING_STANDARDS §8`).
  const handleControllerOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: ResponsiveNavigationMenuChangeEventDetails,
    ) => {
      latestRootRef.current.onOpenChange?.(nextOpen, eventDetails)
      if (eventDetails.isCanceled) {
        if (!nextOpen) {
          closingAllRef.current = false
        }
        return
      }
      if (nextOpen) {
        closingAllRef.current = false
      }
      if (!nextOpen && presentation === "drilldown" && !isOpenControlled) {
        if (!inSheetOpenChangeRef.current) {
          drilldown?.controller.reset(
            createOverlayChangeEventDetails({
              reason: eventDetails.reason,
              event: eventDetails.event,
              trigger: eventDetails.trigger,
            }),
          )
        }
        if (latestRootRef.current.getEffectiveValue() !== null) {
          latestRootRef.current.setValue(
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
    open: openProp,
    defaultOpen,
    onOpenChange: handleControllerOpenChange,
    resetUncontrolledOpenOnNative: true,
    modal: modalProp,
    defaultModal: true,
    drawerSnapPoints: drawerProps,
    componentName:
      presentation === "drilldown"
        ? "ResponsiveNavigationMenuDrilldown"
        : "ResponsiveNavigationMenu",
    actionsRef,
  })

  const {
    open: effectiveOpen,
    resolved,
    actionsRef: overlayActionsRef,
  } = controller
  const surface = resolved.surface

  const {
    effectiveValue,
    getEffectiveValue,
    isValueControlled,
    setUncontrolledValue,
    setValue,
  } = useNavigationSectionValue({
    valueProp,
    defaultValue,
    onValueChange,
    surface,
    presentation,
    resetOnNative: true,
  })

  useIsomorphicLayoutEffect(() => {
    latestRootRef.current.onOpenChange = onOpenChange
    latestRootRef.current.effectiveOpen = effectiveOpen
    latestRootRef.current.setValue = setValue
    latestRootRef.current.getEffectiveValue = getEffectiveValue
  }, [effectiveOpen, getEffectiveValue, onOpenChange, setValue])

  const [prevOpen, setPrevOpen] = useState<boolean>(effectiveOpen)
  if (prevOpen !== effectiveOpen) {
    setPrevOpen(effectiveOpen)
    if (
      prevOpen &&
      !effectiveOpen &&
      presentation === "drilldown" &&
      !isValueControlled &&
      effectiveValue !== null
    ) {
      setUncontrolledValue(null)
    }
  }

  const barLock = useBarRetractionLockContext()
  const resolvedOrientation: BarOrientation =
    orientation ?? barLock?.orientation ?? "horizontal"
  useBarRetractionLock(
    surface === "navigation-menu" ? effectiveValue !== null : effectiveOpen,
  )

  const controllerOnOpenChange = controller.onOpenChange
  const setTriggerElement = controller.contextValue.actions.setTriggerElement
  const resolveFinalFocus = controller.contextValue.meta.resolveFinalFocus

  const closeAll = useCallback(
    (details?: ResponsiveNavigationMenuChangeEventDetails) => {
      const eventDetails =
        details ??
        createOverlayChangeEventDetails({ reason: "imperative-action" })
      if (surface === "navigation-menu") {
        if (getEffectiveValue() === null) {
          return
        }
        setValue(null, eventDetails)
        return
      }
      closingAllRef.current = true
      controllerOnOpenChange(false, eventDetails)
      if (isOpenControlled) {
        queueMicrotask(() => {
          if (latestRootRef.current.effectiveOpen) {
            closingAllRef.current = false
          }
        })
      }
    },
    [
      controllerOnOpenChange,
      getEffectiveValue,
      isOpenControlled,
      setValue,
      surface,
    ],
  )

  const handleSheetOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: DialogPrimitive.Root.ChangeEventDetails,
    ) => {
      if (drilldown !== null) {
        inSheetOpenChangeRef.current = true
        try {
          drilldown.controller.handleSheetOpenChange(
            nextOpen,
            eventDetails,
            controllerOnOpenChange,
            { isOpenControlled },
          )
        } finally {
          inSheetOpenChangeRef.current = false
        }
        return
      }
      controllerOnOpenChange(nextOpen, eventDetails)
    },
    [controllerOnOpenChange, drilldown, isOpenControlled],
  )

  const [positionerState, setPositionerState] = useState<{
    readonly customCount: number
    readonly fallbackUnmountGen: number
  }>({ customCount: 0, fallbackUnmountGen: 0 })

  const registerCustomPositioner = useCallback(() => {
    setPositionerState((prev) => ({
      customCount: prev.customCount + 1,
      fallbackUnmountGen:
        prev.customCount === 0
          ? prev.fallbackUnmountGen + 1
          : prev.fallbackUnmountGen,
    }))
    return () => {
      setPositionerState((prev) => ({
        ...prev,
        customCount: Math.max(0, prev.customCount - 1),
      }))
    }
  }, [])

  const actions = useMemo<ResponsiveNavigationMenuActions>(
    () => ({ setOpen: controllerOnOpenChange, setValue, closeAll }),
    [closeAll, controllerOnOpenChange, setValue],
  )

  const normalizedAriaLabel = normalizeAriaLabel(ariaLabel)

  const staticContextValue =
    useMemo<ResponsiveNavigationMenuStaticContextValue>(
      () => ({
        resolved,
        presentation,
        orientation: resolvedOrientation,
        isNested: false,
        drilldownScopeId: null,
        actions,
        navAriaLabel: normalizedAriaLabel,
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
        ariaLabelledBy,
        controller.modal,
        drilldown,
        normalizedAriaLabel,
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

  const deduplicateLandmark =
    surface === "navigation-menu" &&
    barLock?.insideNavigationLandmark === true &&
    render === undefined

  const shouldWarnRedundantNavLabel =
    isDevEnvironment() &&
    render === undefined &&
    !deduplicateLandmark &&
    ariaLabelledBy === undefined &&
    normalizedAriaLabel !== undefined &&
    REDUNDANT_NAVIGATION_WORD_RE.test(normalizedAriaLabel)

  useEffect(() => {
    if (!shouldWarnRedundantNavLabel || normalizedAriaLabel === undefined) {
      return
    }
    warnDevOnce(
      warnedRedundantNavLabels,
      normalizedAriaLabel,
      `[ResponsiveNavigationMenu] Avoid including the word "navigation" inside aria-label="${normalizedAriaLabel}" on a <nav> landmark (screen readers already announce "navigation"). Use a concise label such as "Primary" or "Account".`,
    )
  }, [normalizedAriaLabel, shouldWarnRedundantNavLabel])

  let rootContent: ReactNode
  if (surface === "navigation-menu") {
    const shouldRenderFallbackPositioner = positionerState.customCount === 0
    const hasExplicitAriaName =
      normalizedAriaLabel !== undefined || ariaLabelledBy !== undefined
    const deduplicatedRole =
      deduplicateLandmark && hasExplicitAriaName && navProps.role === undefined
        ? "group"
        : undefined
    const resolvedRootAriaLabel =
      ariaLabelledBy === undefined ? normalizedAriaLabel : undefined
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
    // Keep a single stable NavigationMenuPrimitive.Root matching stock host
    // `<NavigationMenu>` so registering a direct or wrapped custom positioner
    // or transitioning Breakpoints inside a bar updates the default positioner
    // in place without swapping the root component type or remounting children.
    rootContent = (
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
        {shouldRenderFallbackPositioner ? (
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

  const stableNavProps = useStabilizedNavProps(navProps)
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
      <NavigationPositionerKeyContext
        value={positionerState.fallbackUnmountGen}
      >
        <ResponsiveNavigationMenuStaticContext value={staticContextValue}>
          <ResponsiveNavigationMenuStateContext value={stateContextValue}>
            {rootContent}
          </ResponsiveNavigationMenuStateContext>
        </ResponsiveNavigationMenuStaticContext>
      </NavigationPositionerKeyContext>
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
  const drilldownScopeId = useId()

  const {
    effectiveValue,
    getEffectiveValue,
    isValueControlled,
    setUncontrolledValue,
    setValue,
  } = useNavigationSectionValue({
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
      if (eventDetails.isCanceled) {
        return
      }
      if (surface === "navigation-menu") {
        if (getEffectiveValue() !== null) {
          setValue(null, eventDetails)
        }
        return
      }
      if (
        !isValueControlled &&
        !(surface === "sheet" && presentation === "drilldown")
      ) {
        setUncontrolledValue(null)
      }
    },
    [
      getEffectiveValue,
      isValueControlled,
      parentCloseAll,
      presentation,
      setUncontrolledValue,
      setValue,
      surface,
    ],
  )

  const actions = useMemo<ResponsiveNavigationMenuActions>(
    () => ({ setOpen: parentSetOpen, setValue, closeAll }),
    [closeAll, parentSetOpen, setValue],
  )

  const normalizedAriaLabel = normalizeAriaLabel(ariaLabel)
  const resolvedNestedAriaLabel =
    ariaLabelledBy === undefined ? normalizedAriaLabel : undefined
  const hasExplicitAriaName =
    resolvedNestedAriaLabel !== undefined || ariaLabelledBy !== undefined
  const nativeNestedRole =
    hasExplicitAriaName && render === undefined && navProps.role === undefined
      ? "group"
      : undefined

  const staticContextValue =
    useMemo<ResponsiveNavigationMenuStaticContextValue>(
      () => ({
        ...parentStatic,
        resolved,
        presentation,
        orientation: orientation ?? "horizontal",
        isNested: true,
        drilldownScopeId,
        actions,
        navAriaLabel: normalizedAriaLabel ?? parentStatic.navAriaLabel,
        navAriaLabelledBy: ariaLabelledBy ?? parentStatic.navAriaLabelledBy,
        drilldown: inheritedDrilldown,
        registerCustomPositioner: NOOP_REGISTER_CUSTOM_POSITIONER,
      }),
      [
        actions,
        ariaLabelledBy,
        drilldownScopeId,
        inheritedDrilldown,
        normalizedAriaLabel,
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
            {...(nativeNestedRole !== undefined
              ? { role: nativeNestedRole }
              : {})}
            {...(resolvedNestedAriaLabel !== undefined
              ? { "aria-label": resolvedNestedAriaLabel }
              : {})}
            {...(ariaLabelledBy !== undefined
              ? { "aria-labelledby": ariaLabelledBy }
              : {})}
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
            ariaLabel={resolvedNestedAriaLabel}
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

export function NativeNavigationMenuList({
  listRef,
  render,
  isNested,
  isVertical,
  indicatorActive,
  resetRestActiveBg,
  className,
  children,
  props,
}: {
  readonly listRef: Ref<HTMLUListElement>
  readonly render: NavigationRenderProp
  readonly isNested: boolean
  readonly isVertical: boolean
  readonly indicatorActive: boolean
  readonly resetRestActiveBg: boolean
  readonly className: string | undefined
  readonly children: ReactNode
  readonly props: Omit<
    NavigationMenuPrimitive.List.Props,
    "className" | "ref" | "render" | "children"
  >
}) {
  return (
    <NavigationMenuList
      ref={listRef}
      render={render}
      data-surface="navigation-menu"
      className={
        isNested || isVertical || indicatorActive
          ? cn(
              isNested && "justify-start",
              isVertical && "flex-col items-stretch",
              indicatorActive && NAV_INDICATOR_PSEUDO_CLASS,
              indicatorActive && NAV_INDICATOR_TRIGGER_RESET_CLASS,
              resetRestActiveBg && NAV_INDICATOR_REST_ACTIVE_RESET_CLASS,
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
