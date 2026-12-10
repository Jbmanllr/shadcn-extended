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

import { DrawerSurfaceRoot } from "@/components/ui/drawer-surface"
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
  useAdaptiveOverlay,
  type AdaptiveOverlayActions,
  type AdaptiveOverlayChangeEventDetails,
  type AdaptiveOverlayContentPropOverrides,
  type AdaptiveOverlayContentProps,
  type AdaptiveOverlayTriggerPropOverrides,
  type AdaptiveOverlayTriggerProps,
} from "@/hooks/use-adaptive-overlay"
import {
  useBarRetractionLock,
  useBarRetractionLockContext,
  type BarOrientation,
} from "@/lib/bar-retraction-lock-context"
import {
  isVerticalEdge,
  type OverlayDrawerOptions,
  type OverlayDrawerSnapPointsConfig,
  type OverlaySheetOptions,
  type OverlaySheetSurfaceAdapter,
  type OverlaySurfaceChangeEventDetails,
  type SheetSurfaceOptInProps,
} from "@/lib/overlay-surface-contract"
import {
  useIsomorphicLayoutEffect,
  useRequiredContext,
} from "@/lib/react-utils"
import {
  ResponsiveDefaultResponsiveContext,
  useResponsiveBreakpointConfig,
  useResponsiveDefaultEdge,
} from "@/lib/responsive-config-context"
import {
  compileResponsiveTable,
  getResolvedSurfaceEdge,
  isDevEnvironment,
  resolveSurfaceEdge,
  warnDevOnce,
  type Breakpoint,
  type EdgeDirection,
  type OverlayModalMode,
  type ResolvedSurfaceVariant,
  type ResponsiveModalProp,
} from "@/lib/responsive-engine"

const REDUNDANT_NAVIGATION_WORD_RE = /\bnavigation\b/i
const warnedRedundantNavLabels = new Set<string>()
const EMPTY_SNAP_POINTS_PROPS: OverlayDrawerSnapPointsConfig = Object.freeze({})

function normalizeAriaLabel(value: string | undefined): string | undefined {
  return value !== undefined && value.trim().length > 0 ? value : undefined
}

export function createNavigationChangeEventDetails<
  TReason extends string = "none",
>(options?: {
  readonly reason?: TReason | undefined
  readonly event?: Event | undefined
  readonly trigger?: Element | undefined
}): OverlaySurfaceChangeEventDetails & {
  readonly reason: TReason
  readonly preventUnmountOnClose: () => void
} {
  let canceled = false
  let propagationAllowed = false
  const reason = (options?.reason ?? "none") as TReason
  const event = options?.event ?? new Event("close")
  const trigger = options?.trigger
  return {
    reason,
    event,
    trigger,
    cancel() {
      canceled = true
    },
    allowPropagation() {
      propagationAllowed = true
    },
    preventUnmountOnClose() {},
    get isCanceled() {
      return canceled
    },
    get isPropagationAllowed() {
      return propagationAllowed
    },
  }
}

export { navigationMenuTriggerStyle }

export type AdaptiveNavigationMenuSurface =
  "navigation-menu" | "drawer" | "sheet"

export type NavigationPresentation = "accordion" | "drilldown"

export type AdaptiveNavigationMenuChangeEventDetails =
  | NavigationMenuPrimitive.Root.ChangeEventDetails
  | AccordionPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails
  | AdaptiveOverlayChangeEventDetails
  | OverlaySurfaceChangeEventDetails

interface AdaptiveNavigationMenuActions {
  setOpen(
    next: boolean,
    details: AdaptiveNavigationMenuChangeEventDetails,
  ): void
  setValue(
    next: string | null,
    details: AdaptiveNavigationMenuChangeEventDetails,
  ): void
  closeAll(details?: AdaptiveNavigationMenuChangeEventDetails): void
}

export type NavigationRenderProp =
  | ReactElement
  | ((props: HTMLAttributes<HTMLElement>) => ReactElement)
  | undefined

export type AdaptiveNavigationMenuRootState = {
  readonly open: boolean
  readonly nested: boolean
}

export type NavigationRootRenderProp =
  | ReactElement
  | ((
      props: HTMLAttributes<HTMLElement>,
      state: AdaptiveNavigationMenuRootState,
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
  readonly className: string | undefined
}

export interface AdaptiveNavigationMenuItemProps extends Omit<
  ComponentProps<"li">,
  "value" | "className" | "ref"
> {
  readonly ref?: Ref<HTMLLIElement> | undefined
  readonly value?: string | undefined
  readonly disabled?: boolean | undefined
  readonly className?: string | undefined
  readonly render?: NavigationRenderProp
}

export interface AdaptiveNavigationMenuTriggerProps extends Omit<
  ComponentProps<"button">,
  "className" | "ref"
> {
  readonly ref?: Ref<HTMLButtonElement> | undefined
  readonly className?: string | undefined
  readonly nativeButton?: boolean | undefined
  readonly render?: NavigationRenderProp
}

export interface AdaptiveNavigationMenuContentProps extends Omit<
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

export interface NavigationOverlaySlotElements {
  readonly leadingSlot: HTMLDivElement | null
  readonly trailingSlot: HTMLDivElement | null
}

export interface NavigationOverlaySlotActions {
  readonly registerTitle?: ((id?: string) => () => void) | undefined
  readonly registerLeading?: (() => () => void) | undefined
}

const NavigationOverlaySlotElementsContext =
  createContext<NavigationOverlaySlotElements | null>(null)
const NavigationOverlaySlotActionsContext =
  createContext<NavigationOverlaySlotActions | null>(null)
const NavigationOverlayShowCloseContext = createContext<boolean | undefined>(
  undefined,
)

export interface NavigationOverlaySlotsProviderProps {
  readonly leadingSlot?: HTMLDivElement | null | undefined
  readonly trailingSlot?: HTMLDivElement | null | undefined
  readonly showCloseButton?: boolean | undefined
  readonly registerTitle?: ((id?: string) => () => void) | undefined
  readonly registerLeading?: (() => () => void) | undefined
  readonly children: ReactNode
}

export function NavigationOverlaySlotsProvider({
  leadingSlot = null,
  trailingSlot = null,
  showCloseButton,
  registerTitle,
  registerLeading,
  children,
}: NavigationOverlaySlotsProviderProps) {
  const elementsValue = useMemo<NavigationOverlaySlotElements>(
    () => ({ leadingSlot, trailingSlot }),
    [leadingSlot, trailingSlot],
  )
  const actionsValue = useMemo<NavigationOverlaySlotActions>(
    () => ({ registerTitle, registerLeading }),
    [registerLeading, registerTitle],
  )

  return (
    <NavigationOverlayShowCloseContext value={showCloseButton}>
      <NavigationOverlaySlotActionsContext value={actionsValue}>
        <NavigationOverlaySlotElementsContext value={elementsValue}>
          {children}
        </NavigationOverlaySlotElementsContext>
      </NavigationOverlaySlotActionsContext>
    </NavigationOverlayShowCloseContext>
  )
}

export function useNavigationOverlaySlotActions(): NavigationOverlaySlotActions | null {
  return use(NavigationOverlaySlotActionsContext)
}

export function useNavigationOverlaySlotElements(
  subscribe = true,
): NavigationOverlaySlotElements | null {
  return subscribe ? use(NavigationOverlaySlotElementsContext) : null
}

export function useNavigationOverlayShowCloseButton(): boolean | undefined {
  return use(NavigationOverlayShowCloseContext)
}

export function NavigationScrollBody({
  dataSlot,
  className,
  ...props
}: ComponentProps<"div"> & { readonly dataSlot: string }) {
  return (
    <div
      data-slot={dataSlot}
      data-responsive-overlay-body=""
      // overflow-y-auto: navigation menu scrollable body wrapper; list and drilldown content supply horizontal padding
      className={cn(
        "min-h-0 flex-1 overflow-y-auto overscroll-contain",
        className,
      )}
      {...props}
    />
  )
}

const EMPTY_NAV_PROPS: NavigationLandmarkProps = Object.freeze({})
const EMPTY_LANDMARK_CONTEXT: NavigationLandmarkContextValue = Object.freeze({
  navProps: EMPTY_NAV_PROPS,
  render: undefined,
  ref: undefined,
  className: undefined,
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
  "[systheme] AdaptiveNavigationMenuDrilldown: Nested inside an Accordion <AdaptiveNavigationMenu>. Inheriting parent Accordion presentation so Drawer and Sheet triggers remain interactive. Use <AdaptiveNavigationMenu> for nested menus inside an Accordion root, or switch the top-level root to <AdaptiveNavigationMenuDrilldown>."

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
    Omit<AdaptiveNavigationMenuItemProps, "value" | "disabled"> & {
      readonly itemId: string
      readonly disabled: boolean
    }
  >
  readonly Trigger: ComponentType<
    Omit<AdaptiveNavigationMenuTriggerProps, "disabled"> & {
      readonly disabled: boolean
    }
  >
  readonly Content: ComponentType<
    Omit<AdaptiveNavigationMenuContentProps, "backLabel" | "keepMounted"> & {
      readonly backLabel: string
    }
  >
}

export interface AdaptiveNavigationMenuStaticContextValue {
  readonly resolved: ResolvedSurfaceVariant<AdaptiveNavigationMenuSurface>
  readonly presentation: NavigationPresentation
  readonly orientation: BarOrientation
  readonly isNested: boolean
  readonly isValueControlled: boolean
  readonly drilldownScopeId: string | null
  readonly actions: AdaptiveNavigationMenuActions
  readonly navAriaLabel: string | undefined
  readonly navAriaLabelledBy: string | undefined
  readonly modal: OverlayModalMode
  readonly sheetSurface: OverlaySheetSurfaceAdapter | undefined
  readonly getTriggerProps: <
    TProps extends AdaptiveOverlayTriggerPropOverrides<unknown> = Record<
      string,
      never
    >,
  >(
    overrides?: TProps,
  ) => Omit<TProps, "ref" | "onClick" | "payload"> & AdaptiveOverlayTriggerProps
  readonly getContentProps: <
    TProps extends AdaptiveOverlayContentPropOverrides = Record<string, never>,
  >(
    overrides?: TProps,
  ) => Omit<
    TProps,
    "ref" | "finalFocus" | "data-adaptive-swapped" | "data-non-modal"
  > &
    AdaptiveOverlayContentProps
  readonly closingAllRef: RefObject<boolean>
  readonly warnDrilldownInAccordion: () => void
  readonly drilldown: NavigationDrilldownStrategy | null
  readonly registerCustomPositioner: () => () => void
}

export interface AdaptiveNavigationMenuStateContextValue {
  readonly open: boolean
  readonly value: string | null
}

export const AdaptiveNavigationMenuStaticContext =
  createContext<AdaptiveNavigationMenuStaticContextValue | null>(null)
AdaptiveNavigationMenuStaticContext.displayName =
  "AdaptiveNavigationMenu or AdaptiveNavigationMenuDrilldown"
export const AdaptiveNavigationMenuStateContext =
  createContext<AdaptiveNavigationMenuStateContextValue | null>(null)
AdaptiveNavigationMenuStateContext.displayName =
  "AdaptiveNavigationMenu or AdaptiveNavigationMenuDrilldown"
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
  resolved: ResolvedSurfaceVariant<AdaptiveNavigationMenuSurface>,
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
  readonly sheetSurface: OverlaySheetSurfaceAdapter | undefined
} | null {
  const staticCtx = useRequiredContext(
    AdaptiveNavigationMenuStaticContext,
    componentName,
  )
  const adapted = useAdaptedSurfaceEdge(staticCtx.resolved)
  return staticCtx.resolved.surface === "navigation-menu"
    ? null
    : { ...adapted, sheetSurface: staticCtx.sheetSurface }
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
        eventDetails: AdaptiveNavigationMenuChangeEventDetails,
      ) => void)
    | undefined
  readonly surface: AdaptiveNavigationMenuSurface
  readonly presentation: NavigationPresentation
  readonly resetOnNative: boolean
}) {
  const isValueControlled = valueProp !== undefined
  const [uncontrolledValue, setUncontrolledValue] = useState<string | null>(
    defaultValue,
  )
  const [prevSurface, setPrevSurface] =
    useState<AdaptiveNavigationMenuSurface>(surface)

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
      eventDetails: AdaptiveNavigationMenuChangeEventDetails,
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

export type AdaptiveNavigationMenuDrawerProps = OverlayDrawerOptions
export type AdaptiveNavigationMenuSheetProps = OverlaySheetOptions

interface AdaptiveNavigationMenuBaseProps extends Omit<
  ComponentProps<"nav">,
  "defaultValue" | "children" | "onChange" | "ref"
> {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly render?: NavigationRootRenderProp
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: AdaptiveNavigationMenuChangeEventDetails,
      ) => void)
    | undefined
  readonly value?: string | null | undefined
  readonly defaultValue?: string | null | undefined
  readonly onValueChange?:
    | ((
        value: string | null,
        eventDetails: AdaptiveNavigationMenuChangeEventDetails,
      ) => void)
    | undefined
  readonly modal?:
    ResponsiveModalProp<AdaptiveNavigationMenuSurface> | undefined
  readonly align?: NavigationMenuPrimitive.Positioner.Props["align"] | undefined
  readonly orientation?:
    NavigationMenuPrimitive.Root.Props["orientation"] | undefined
  readonly delay?: number | undefined
  readonly closeDelay?: number | undefined
  readonly actionsRef?:
    RefObject<NavigationMenuPrimitive.Root.Actions | null> | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly drawerProps?: AdaptiveNavigationMenuDrawerProps | undefined
  readonly children?: ReactNode | undefined
}

export type AdaptiveNavigationMenuProps<
  TBreakpoint extends string = Breakpoint,
> = AdaptiveNavigationMenuBaseProps &
  SheetSurfaceOptInProps<
    "navigation-menu",
    OverlaySheetSurfaceAdapter,
    AdaptiveNavigationMenuSheetProps,
    TBreakpoint
  >

export function TopLevelNavigationMenuRoot<
  TBreakpoint extends string = Breakpoint,
>(
  props: AdaptiveNavigationMenuProps<TBreakpoint> & {
    readonly presentation: NavigationPresentation
    readonly drilldown: NavigationDrilldownStrategy | null
  },
) {
  const {
    presentation,
    drilldown,
    ref,
    render,
    responsive,
    sheetSurface,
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
  } = props

  const isOpenControlled = openProp !== undefined
  const [uncontrolledOpen, setUncontrolledOpen] = useState<boolean>(defaultOpen)
  const closingAllRef = useRef<boolean>(false)
  const inSheetOpenChangeRef = useRef<boolean>(false)
  const breakpointConfig = useResponsiveBreakpointConfig()
  const defaultEdge = useResponsiveDefaultEdge()
  const defaultResponsive =
    responsive === undefined
      ? use(ResponsiveDefaultResponsiveContext)
      : undefined

  const warnDrilldownInAccordion = useCallback(() => {
    warnDevOnce(
      warnedDrilldownMismatch,
      "drilldown-in-accordion",
      DRILLDOWN_MISMATCH_WARNING,
    )
  }, [])
  const latestRootRef = useRef<{
    onOpenChange: AdaptiveNavigationMenuProps<TBreakpoint>["onOpenChange"]
    effectiveOpen: boolean
    setValue: (
      next: string | null,
      details: AdaptiveNavigationMenuChangeEventDetails,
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
      eventDetails: AdaptiveNavigationMenuChangeEventDetails,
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
      if (!isOpenControlled) {
        setUncontrolledOpen(nextOpen)
      }
      if (!nextOpen && presentation === "drilldown" && !isOpenControlled) {
        if (!inSheetOpenChangeRef.current) {
          drilldown?.controller.reset(
            createNavigationChangeEventDetails({
              reason: eventDetails.reason,
              event: eventDetails.event,
              trigger: eventDetails.trigger,
            }),
          )
        }
        if (latestRootRef.current.getEffectiveValue() !== null) {
          latestRootRef.current.setValue(
            null,
            createNavigationChangeEventDetails({
              reason: eventDetails.reason,
              event: eventDetails.event,
            }),
          )
        }
      }
    },
    [drilldown, isOpenControlled, presentation],
  )

  const componentName =
    presentation === "drilldown"
      ? "AdaptiveNavigationMenuDrilldown"
      : "AdaptiveNavigationMenu"

  const overlay = useAdaptiveOverlay<"navigation-menu", unknown, TBreakpoint>({
    responsive,
    nativeSurface: "navigation-menu",
    allowSheet: sheetSurface !== undefined,
    open: isOpenControlled ? openProp : uncontrolledOpen,
    onOpenChange: handleControllerOpenChange,
    onOpenChangeComplete,
    modal: modalProp,
    defaultModal: true,
    componentName,
  })

  const { resolved, surface, edge } = overlay

  // Reset uncontrolled adapted overlay open state silently whenever entering
  // the `"navigation-menu"` Native Surface (matching resetUncontrolledOpenOnNative).
  if (!isOpenControlled && surface === "navigation-menu" && uncontrolledOpen) {
    setUncontrolledOpen(false)
  }

  const effectiveOpen =
    !isOpenControlled && surface === "navigation-menu" ? false : overlay.open

  const adaptedRootProps = overlay.getRootProps()
  const overlayOnOpenChange = adaptedRootProps.onOpenChange

  // Forward `actionsRef` to adapted overlay actions when on Drawer/Sheet;
  // on `"navigation-menu"`, `NavigationMenuPrimitive.Root` owns `actionsRef`.
  useIsomorphicLayoutEffect(() => {
    if (surface === "navigation-menu" || actionsRef === undefined) {
      return
    }
    const adaptedActions: AdaptiveOverlayActions = overlay.actionsRef.current
    actionsRef.current = adaptedActions
    return () => {
      if (actionsRef.current === adaptedActions) {
        actionsRef.current = null
      }
    }
  }, [actionsRef, overlay.actionsRef, surface])

  const compiledTable = compileResponsiveTable<
    AdaptiveNavigationMenuSurface,
    Readonly<Record<string, string>>
  >(responsive, "navigation-menu", {
    breakpoints: breakpointConfig.breakpoints,
    defaultEdge,
    defaultResponsive,
    ssrBreakpoint: breakpointConfig.ssrBreakpoint,
  })
  const hasConfiguredSnapPoints =
    drawerProps?.snapPoints != null && drawerProps.snapPoints.length > 0
  const hasVerticalDrawer = Object.values(compiledTable.table).some(
    (variant) => {
      const resolvedEdge = getResolvedSurfaceEdge(variant)
      return (
        variant.surface === "drawer" &&
        resolvedEdge !== undefined &&
        isVerticalEdge(resolvedEdge)
      )
    },
  )
  const warnedNoVerticalDrawerRef = useRef(false)
  useEffect(() => {
    if (
      !isDevEnvironment() ||
      !hasConfiguredSnapPoints ||
      hasVerticalDrawer ||
      warnedNoVerticalDrawerRef.current
    ) {
      return
    }
    warnedNoVerticalDrawerRef.current = true
    console.warn(
      `[systheme] ${componentName}: \`snapPoints\` is only supported on vertical Drawer edges ("bottom" or "top"), but no configured Breakpoint resolves to a vertical Drawer. \`snapPoints\` props have been ignored.`,
    )
  }, [componentName, hasConfiguredSnapPoints, hasVerticalDrawer])

  const {
    snapPoints: drawerSnapPoints,
    snapPoint: drawerSnapPoint,
    defaultSnapPoint: drawerDefaultSnapPoint,
    onSnapPointChange: drawerOnSnapPointChange,
    snapToSequentialPoints: drawerSnapToSequentialPoints,
  } = drawerProps ?? {}

  const drawerSnapPointsProps: OverlayDrawerSnapPointsConfig = useMemo(() => {
    if (!hasConfiguredSnapPoints || surface !== "drawer") {
      return EMPTY_SNAP_POINTS_PROPS
    }
    const resolvedEdge = resolveSurfaceEdge("drawer", edge, defaultEdge)
    if (isVerticalEdge(resolvedEdge)) {
      return {
        snapPoints: drawerSnapPoints,
        snapPoint: drawerSnapPoint,
        defaultSnapPoint: drawerDefaultSnapPoint,
        onSnapPointChange: drawerOnSnapPointChange,
        snapToSequentialPoints: drawerSnapToSequentialPoints,
      }
    }
    if (hasVerticalDrawer && drawerSnapPoint === undefined) {
      return {
        ...EMPTY_SNAP_POINTS_PROPS,
        defaultSnapPoint: drawerDefaultSnapPoint ?? drawerSnapPoints?.[0],
      }
    }
    return EMPTY_SNAP_POINTS_PROPS
  }, [
    defaultEdge,
    drawerDefaultSnapPoint,
    drawerOnSnapPointChange,
    drawerSnapPoint,
    drawerSnapPoints,
    drawerSnapToSequentialPoints,
    edge,
    hasConfiguredSnapPoints,
    hasVerticalDrawer,
    surface,
  ])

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

  const closeAll = useCallback(
    (details?: AdaptiveNavigationMenuChangeEventDetails) => {
      const eventDetails =
        details ??
        createNavigationChangeEventDetails({ reason: "imperative-action" })
      if (surface === "navigation-menu") {
        if (getEffectiveValue() === null) {
          return
        }
        setValue(null, eventDetails)
        return
      }
      closingAllRef.current = true
      overlayOnOpenChange(false, eventDetails)
      if (isOpenControlled) {
        queueMicrotask(() => {
          if (latestRootRef.current.effectiveOpen) {
            closingAllRef.current = false
          }
        })
      }
    },
    [
      getEffectiveValue,
      isOpenControlled,
      overlayOnOpenChange,
      setValue,
      surface,
    ],
  )

  const handleSheetOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: OverlaySurfaceChangeEventDetails) => {
      if (drilldown !== null) {
        inSheetOpenChangeRef.current = true
        try {
          drilldown.controller.handleSheetOpenChange(
            nextOpen,
            eventDetails,
            overlayOnOpenChange,
            { isOpenControlled },
          )
        } finally {
          inSheetOpenChangeRef.current = false
        }
        return
      }
      overlayOnOpenChange(nextOpen, eventDetails)
    },
    [drilldown, isOpenControlled, overlayOnOpenChange],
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

  const actions = useMemo<AdaptiveNavigationMenuActions>(
    () => ({ setOpen: overlayOnOpenChange, setValue, closeAll }),
    [closeAll, overlayOnOpenChange, setValue],
  )

  const normalizedAriaLabel = normalizeAriaLabel(ariaLabel)

  const staticContextValue = useMemo<AdaptiveNavigationMenuStaticContextValue>(
    () => ({
      resolved,
      presentation,
      orientation: resolvedOrientation,
      isNested: false,
      isValueControlled,
      drilldownScopeId: null,
      actions,
      navAriaLabel: normalizedAriaLabel,
      navAriaLabelledBy: ariaLabelledBy,
      modal: overlay.modal,
      sheetSurface,
      getTriggerProps: overlay.getTriggerProps,
      getContentProps: overlay.getContentProps,
      closingAllRef,
      warnDrilldownInAccordion,
      drilldown,
      registerCustomPositioner,
    }),
    [
      actions,
      ariaLabelledBy,
      drilldown,
      isValueControlled,
      normalizedAriaLabel,
      overlay.getContentProps,
      overlay.getTriggerProps,
      overlay.modal,
      presentation,
      registerCustomPositioner,
      resolved,
      resolvedOrientation,
      sheetSurface,
      warnDrilldownInAccordion,
    ],
  )

  const stateContextValue = useMemo<AdaptiveNavigationMenuStateContextValue>(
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
      `[AdaptiveNavigationMenu] Avoid including the word "navigation" inside aria-label="${normalizedAriaLabel}" on a <nav> landmark (screen readers already announce "navigation"). Use a concise label such as "Primary" or "Account".`,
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
      actionsRef,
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
  } else if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetRootPart = sheetSurface.Root
    rootContent = (
      <SheetRootPart
        {...adaptedRootProps}
        onOpenChange={handleSheetOpenChange}
        disablePointerDismissal={sheetProps?.disablePointerDismissal}
      >
        {children}
      </SheetRootPart>
    )
  } else {
    rootContent = (
      <DrawerSurfaceRoot
        {...adaptedRootProps}
        edge={edge}
        swipeDirection={overlay.drawerSwipeDirection}
        showSwipeHandle={drawerProps?.showSwipeHandle}
        disablePointerDismissal={drawerProps?.disablePointerDismissal}
        {...drawerSnapPointsProps}
      >
        {children}
      </DrawerSurfaceRoot>
    )
  }

  const stableNavProps = useStabilizedNavProps(navProps)
  const landmarkContextValue = useMemo<NavigationLandmarkContextValue>(
    () => ({
      navProps: stableNavProps,
      render,
      ref,
      className,
    }),
    [className, ref, render, stableNavProps],
  )

  return (
    <NavigationLandmarkContext value={landmarkContextValue}>
      <NavigationPositionerKeyContext
        value={positionerState.fallbackUnmountGen}
      >
        <AdaptiveNavigationMenuStaticContext value={staticContextValue}>
          <AdaptiveNavigationMenuStateContext value={stateContextValue}>
            {rootContent}
          </AdaptiveNavigationMenuStateContext>
        </AdaptiveNavigationMenuStaticContext>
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

  return useRender<AdaptiveNavigationMenuRootState, HTMLElement>({
    defaultTagName: "div",
    render,
    ref,
    state: { open, nested: true },
    props: {
      "data-slot": "adaptive-navigation-menu-nested",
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
>(
  props: AdaptiveNavigationMenuProps<TBreakpoint> & {
    readonly parentStatic: AdaptiveNavigationMenuStaticContextValue
    readonly parentState: AdaptiveNavigationMenuStateContextValue
  },
) {
  const {
    parentStatic,
    parentState,
    ref,
    render,
    responsive: _responsive,
    sheetSurface: _sheetSurface,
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
  } = props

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

  const [prevParentOpen, setPrevParentOpen] = useState<boolean>(
    parentState.open,
  )
  if (prevParentOpen !== parentState.open) {
    setPrevParentOpen(parentState.open)
    if (
      prevParentOpen &&
      !parentState.open &&
      surface !== "navigation-menu" &&
      !isValueControlled &&
      !(surface === "sheet" && presentation === "drilldown") &&
      effectiveValue !== null
    ) {
      setUncontrolledValue(null)
    }
  }

  const parentCloseAll = parentStatic.actions.closeAll
  const parentSetOpen = parentStatic.actions.setOpen

  const closeAll = useCallback(
    (details?: AdaptiveNavigationMenuChangeEventDetails) => {
      const eventDetails =
        details ??
        createNavigationChangeEventDetails({ reason: "imperative-action" })
      parentCloseAll(eventDetails)
      if (eventDetails.isCanceled) {
        return
      }
      if (surface === "navigation-menu") {
        if (getEffectiveValue() !== null) {
          setValue(null, eventDetails)
        }
      }
    },
    [getEffectiveValue, parentCloseAll, setValue, surface],
  )

  const actions = useMemo<AdaptiveNavigationMenuActions>(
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

  const staticContextValue = useMemo<AdaptiveNavigationMenuStaticContextValue>(
    () => ({
      ...parentStatic,
      resolved,
      presentation,
      orientation: orientation ?? "horizontal",
      isNested: true,
      isValueControlled,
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
      isValueControlled,
      normalizedAriaLabel,
      orientation,
      parentStatic,
      presentation,
      resolved,
    ],
  )

  const stateContextValue = useMemo<AdaptiveNavigationMenuStateContextValue>(
    () => ({ open: parentState.open, value: effectiveValue }),
    [effectiveValue, parentState.open],
  )

  return (
    <AdaptiveNavigationMenuStaticContext value={staticContextValue}>
      <AdaptiveNavigationMenuStateContext value={stateContextValue}>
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
      </AdaptiveNavigationMenuStateContext>
    </AdaptiveNavigationMenuStaticContext>
  )
}

export function AdaptiveNavigationMenu<TBreakpoint extends string = Breakpoint>(
  props: AdaptiveNavigationMenuProps<TBreakpoint>,
) {
  const parentStatic = use(AdaptiveNavigationMenuStaticContext)
  const parentState = use(AdaptiveNavigationMenuStateContext)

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
