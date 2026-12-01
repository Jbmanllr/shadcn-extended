"use client"

import {
  Fragment,
  createContext,
  isValidElement,
  use,
  useCallback,
  useImperativeHandle,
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
  type RefObject,
} from "react"
import { ContextMenu as ContextMenuPrimitive } from "@base-ui/react/context-menu"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import { MoreVerticalIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuPortal,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu"
import {
  Drawer,
  DrawerClose,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer"
import {
  ActionSheetCheckboxItem,
  ActionSheetDrilldownProvider,
  ActionSheetGroup,
  ActionSheetItem,
  ActionSheetLabel,
  ActionSheetList,
  ActionSheetRadioGroup,
  ActionSheetRadioItem,
  ActionSheetSeparator,
  ActionSheetShortcut,
  ActionSheetSub,
  ActionSheetSubContent,
  ActionSheetSubTrigger,
  ResponsiveMenuProvider,
  useActionSheetDrilldownController,
  useOptionalResponsiveMenu,
  type ActionSheetDrilldownController,
  type ActionSheetItemState,
} from "@/components/ui/responsive-action-sheet"
import {
  RESPONSIVE_OVERLAY_INNER_CLASS,
  ResponsiveDrawerContentShell,
  ResponsiveNonModalSheetContent,
  ResponsiveOverlayBody,
  ResponsiveOverlayProvider,
  hasVerticalDrawerInTable,
  isDevEnvironment,
  isVerticalEdge,
  mergeRefs,
  resolveSurfaceModal,
  useIsomorphicLayoutEffect,
  useResponsiveOverlay,
  type DrawerSnapPointsConfig,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayContextValue,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveOverlayPrimitiveActions,
} from "@/components/ui/responsive-overlay"
import { useResponsiveConfig } from "@/components/ui/responsive-provider"
import {
  Sheet,
  SheetClose,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { useInputCapability } from "@/hooks/use-input-capability"
import { useResponsiveSurface } from "@/hooks/use-responsive-surface"
import {
  compileResponsiveTable,
  toDrawerSwipeDirection,
  type Breakpoint,
  type EdgeDirection,
  type InputCapability,
  type OverlayModalMode,
  type ResolvedSurfaceVariant,
  type ResponsiveConfig,
  type ResponsiveModalProp,
  type ResponsiveOverlayInput,
  type SurfaceEntry,
} from "@/lib/responsive-engine"

export type ResponsiveContextMenuSurface = "context-menu" | "drawer" | "sheet"

export type ResponsiveContextMenuOpenSource = "context-menu" | "mobile-trigger"

export type ResponsiveContextMenuMobileTriggerVisibility =
  "auto" | "always" | "coarse"

export type ResponsiveContextMenuChangeEventDetails =
  | ContextMenuPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails

export interface ResponsiveContextMenuActions {
  readonly unmount: () => void
  readonly close: () => void
}

export interface ResponsiveContextMenuDrawerProps extends DrawerSnapPointsConfig {
  readonly showSwipeHandle?: boolean | undefined
  readonly disablePointerDismissal?: boolean | undefined
}

export interface ResponsiveContextMenuSheetProps {
  readonly disablePointerDismissal?: boolean | undefined
}

export type ResponsiveContextMenuTransitionStatus =
  ContextMenuPrimitive.Popup.State["transitionStatus"]

export interface ResponsiveContextMenuPopupState {
  readonly open: boolean
  readonly transitionStatus: ResponsiveContextMenuTransitionStatus
}

export interface ResponsiveContextMenuTriggerState {
  readonly open: boolean
}

export type ResponsiveContextMenuPositioningProps = Pick<
  ContextMenuPrimitive.Positioner.Props,
  "align" | "alignOffset" | "side" | "sideOffset"
>

const EMPTY_SNAP_POINTS_PROPS: DrawerSnapPointsConfig = Object.freeze({
  snapPoints: undefined,
  snapPoint: undefined,
  defaultSnapPoint: undefined,
  onSnapPointChange: undefined,
  snapToSequentialPoints: undefined,
})

function createSyntheticChangeEventDetails(
  reason: string,
  event: Event,
  trigger?: Element,
): ResponsiveContextMenuChangeEventDetails {
  let canceled = false
  let propagationAllowed = false
  const details: ResponsiveOverlayChangeEventDetails & {
    preventUnmountOnClose: () => void
  } = {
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
  return details as unknown as ResponsiveContextMenuChangeEventDetails
}

function resolveAdaptedVariant(
  entry: SurfaceEntry<ResponsiveContextMenuSurface>,
  defaultEdge: ResponsiveConfig["defaultEdge"],
): ResolvedSurfaceVariant<ResponsiveContextMenuSurface> {
  if (typeof entry === "string") {
    if (entry === "drawer") {
      const edge = defaultEdge.drawer
      return Object.freeze({
        surface: "drawer",
        edge,
        swipeDirection: toDrawerSwipeDirection(edge),
      })
    }
    if (entry === "sheet") {
      return Object.freeze({
        surface: "sheet",
        edge: defaultEdge.sheet,
      })
    }
    return Object.freeze({ surface: "context-menu" })
  }

  if (entry.surface === "drawer") {
    const edge = entry.edge ?? defaultEdge.drawer
    return Object.freeze({
      surface: "drawer",
      edge,
      swipeDirection: toDrawerSwipeDirection(edge),
    })
  }

  const edge = entry.edge ?? defaultEdge.sheet
  return Object.freeze({
    surface: "sheet",
    edge,
  })
}

/**
 * Narrows `OverlayModalMode` for `@base-ui/react/context-menu` on the
 * `"context-menu"` Native Surface, where `"trap-focus"` maps to `true`.
 */
export function resolveContextMenuModal(modal: OverlayModalMode): boolean {
  return modal !== false
}

/**
 * Stage 2 Breakpoint × Input Capability arbitration for `ResponsiveContextMenu`
 * (ADR-0003):
 * - Never downgrades a Stage 1 Drawer or Sheet.
 * - Escalates Stage 1 `"context-menu"` to `coarseSurface` (default `"drawer"`)
 *   only when `inputCapability === "coarse"`.
 */
export function resolveContextMenuSurface(
  stage1: ResolvedSurfaceVariant<ResponsiveContextMenuSurface>,
  inputCapability: InputCapability,
  coarseSurface: SurfaceEntry<ResponsiveContextMenuSurface> | undefined,
  defaultEdge: ResponsiveConfig["defaultEdge"],
): ResolvedSurfaceVariant<ResponsiveContextMenuSurface> {
  if (stage1.surface !== "context-menu") {
    return stage1
  }
  if (inputCapability !== "coarse") {
    return stage1
  }
  const effectiveCoarse = coarseSurface ?? "drawer"
  if (effectiveCoarse === "context-menu") {
    return stage1
  }
  return resolveAdaptedVariant(effectiveCoarse, defaultEdge)
}

/**
 * Resolves the Action Sheet Surface used by the non-remounting fallback portal
 * when `MobileTrigger` is activated on `"context-menu"` (hybrid touch laptop or
 * `visibility="always"`) or when opened programmatically without pointer
 * coordinates: uses `coarseSurface` if `"drawer" | "sheet"`, else `"drawer"`.
 */
export function resolveContextMenuFallbackSurface(
  coarseSurface: SurfaceEntry<ResponsiveContextMenuSurface> | undefined,
  defaultEdge: ResponsiveConfig["defaultEdge"],
): ResolvedSurfaceVariant<"drawer" | "sheet"> {
  if (coarseSurface !== undefined && coarseSurface !== "context-menu") {
    const resolved = resolveAdaptedVariant(coarseSurface, defaultEdge)
    if (resolved.surface === "drawer" || resolved.surface === "sheet") {
      return resolved
    }
  }

  const edge = defaultEdge.drawer
  return Object.freeze({
    surface: "drawer",
    edge,
    swipeDirection: toDrawerSwipeDirection(edge),
  })
}

function resolveVerticalSnapPointsForEdge(
  drawerProps: ResponsiveContextMenuDrawerProps | undefined,
  edge: EdgeDirection,
  hasAnyVerticalDrawer: boolean,
): DrawerSnapPointsConfig {
  const hasConfiguredSnapPoints =
    drawerProps?.snapPoints != null && drawerProps.snapPoints.length > 0

  if (!hasConfiguredSnapPoints) {
    return EMPTY_SNAP_POINTS_PROPS
  }

  if (isVerticalEdge(edge)) {
    return {
      snapPoints: drawerProps.snapPoints,
      snapPoint: drawerProps.snapPoint,
      defaultSnapPoint: drawerProps.defaultSnapPoint,
      onSnapPointChange: drawerProps.onSnapPointChange,
      snapToSequentialPoints: drawerProps.snapToSequentialPoints,
    }
  }

  if (hasAnyVerticalDrawer && drawerProps.snapPoint === undefined) {
    return {
      ...EMPTY_SNAP_POINTS_PROPS,
      defaultSnapPoint:
        drawerProps.defaultSnapPoint ?? drawerProps.snapPoints[0],
    }
  }

  return EMPTY_SNAP_POINTS_PROPS
}

interface ResponsiveContextMenuInternalContextValue {
  readonly surface: ResponsiveContextMenuSurface
  readonly open: boolean
  readonly openSource: ResponsiveContextMenuOpenSource
  readonly disabled: boolean
  readonly fallbackResolved: ResolvedSurfaceVariant<"drawer" | "sheet">
  readonly fallbackModal: OverlayModalMode
  readonly fallbackOverlayContextValue: ResponsiveOverlayContextValue<ResponsiveContextMenuSurface>
  readonly fallbackSnapPointsProps: DrawerSnapPointsConfig
  readonly drawerProps: ResponsiveContextMenuDrawerProps | undefined
  readonly sheetProps: ResponsiveContextMenuSheetProps | undefined
  readonly drilldownController: ActionSheetDrilldownController
  readonly fallbackActionsRef: RefObject<ResponsiveOverlayPrimitiveActions | null>
  readonly onOpenChangeComplete: ((open: boolean) => void) | undefined
  readonly closeAll: () => boolean | void
  readonly markContextMenuOpen: () => void
  readonly openFromAdaptedContextMenu: (
    nativeEvent: Event,
    triggerElement: HTMLElement,
  ) => void
  readonly openFromMobileTrigger: (
    nativeEvent: Event,
    triggerElement: HTMLElement,
  ) => void
  readonly setMobileTriggerElement: (element: HTMLElement | null) => void
  readonly handleFallbackDrawerOpenChange: (
    nextOpen: boolean,
    eventDetails: DrawerPrimitive.Root.ChangeEventDetails,
  ) => void
  readonly handleFallbackSheetOpenChange: (
    nextOpen: boolean,
    eventDetails: DialogPrimitive.Root.ChangeEventDetails,
  ) => void
}

const ResponsiveContextMenuInternalContext =
  createContext<ResponsiveContextMenuInternalContextValue | null>(null)

function useResponsiveContextMenuInternal(): ResponsiveContextMenuInternalContextValue {
  const context = use(ResponsiveContextMenuInternalContext)
  if (context === null) {
    throw new Error(
      "ResponsiveContextMenu parts must be used within ResponsiveContextMenu.",
    )
  }
  return context
}

const ResponsiveContextMenuTitleRegistryContext = createContext<
  (() => () => void) | null
>(null)

export interface ResponsiveContextMenuProps<
  TBreakpoint extends string = Breakpoint,
> {
  readonly responsive?:
    ResponsiveOverlayInput<"context-menu", TBreakpoint> | undefined
  readonly coarseSurface?:
    SurfaceEntry<ResponsiveContextMenuSurface> | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: ResponsiveContextMenuChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<ResponsiveContextMenuActions | null> | undefined
  readonly modal?: ResponsiveModalProp<ResponsiveContextMenuSurface> | undefined
  readonly loopFocus?: boolean | undefined
  readonly highlightItemOnHover?: boolean | undefined
  readonly orientation?: ContextMenuPrimitive.Root.Props["orientation"]
  readonly disabled?: boolean | undefined
  readonly onItemHighlighted?:
    ContextMenuPrimitive.Root.Props["onItemHighlighted"] | undefined
  readonly drawerProps?: ResponsiveContextMenuDrawerProps | undefined
  readonly sheetProps?: ResponsiveContextMenuSheetProps | undefined
  readonly children?: ReactNode | undefined
}

/**
 * 2-stage Breakpoint × Input Capability responsive context menu (ADR-0003 &
 * ADR-0006):
 * - Stage 1 resolves `responsive` (`"context-menu" | "drawer" | "sheet"`).
 * - Stage 2 applies `coarseSurface` (default `"drawer"`) only when Stage 1
 *   resolves `"context-menu"` and `useInputCapability() === "coarse"`.
 * - Zero long-press by default; right-click works across all 3 Surfaces.
 * - Explicit `ResponsiveContextMenuMobileTrigger` opens a non-remounting
 *   Action Sheet portal when activated on `"context-menu"`.
 */
export function ResponsiveContextMenu<TBreakpoint extends string = Breakpoint>({
  responsive,
  coarseSurface,
  open: openProp,
  defaultOpen,
  onOpenChange: onOpenChangeProp,
  onOpenChangeComplete,
  actionsRef: actionsRefProp,
  modal: modalProp,
  loopFocus,
  highlightItemOnHover,
  orientation,
  disabled = false,
  onItemHighlighted,
  drawerProps,
  sheetProps,
  children,
}: ResponsiveContextMenuProps<TBreakpoint>) {
  const config = useResponsiveConfig()
  const compiled = compileResponsiveTable<
    ResponsiveContextMenuSurface,
    Readonly<Record<string, string>>
  >(responsive, "context-menu", config)
  const stage1 = useResponsiveSurface<
    ResponsiveContextMenuSurface,
    TBreakpoint
  >(responsive, "context-menu")
  const inputCapability = useInputCapability()

  const resolved = resolveContextMenuSurface(
    stage1,
    inputCapability,
    coarseSurface,
    config.defaultEdge,
  )
  const fallbackResolved = resolveContextMenuFallbackSurface(
    coarseSurface,
    config.defaultEdge,
  )

  const surface = resolved.surface
  const edge = "edge" in resolved ? resolved.edge : undefined
  const swipeDirection =
    "swipeDirection" in resolved ? resolved.swipeDirection : undefined

  const rawResolvedModal = resolveSurfaceModal<ResponsiveContextMenuSurface>(
    modalProp,
    surface,
    true,
  )
  const resolvedModal: OverlayModalMode =
    surface === "context-menu"
      ? resolveContextMenuModal(rawResolvedModal)
      : rawResolvedModal
  const fallbackModal = resolveSurfaceModal<ResponsiveContextMenuSurface>(
    modalProp,
    fallbackResolved.surface,
    true,
  )

  const hasAnyVerticalDrawer =
    hasVerticalDrawerInTable(compiled) ||
    (fallbackResolved.surface === "drawer" &&
      isVerticalEdge(fallbackResolved.edge))

  const snapPointsWarnedRef = useRef(false)
  const shouldWarnNoVerticalDrawer =
    drawerProps?.snapPoints != null &&
    drawerProps.snapPoints.length > 0 &&
    !hasAnyVerticalDrawer

  useIsomorphicLayoutEffect(() => {
    if (
      !isDevEnvironment() ||
      !shouldWarnNoVerticalDrawer ||
      snapPointsWarnedRef.current
    ) {
      return
    }
    snapPointsWarnedRef.current = true
    console.warn(
      '[shadcn-extended] ResponsiveContextMenu: `snapPoints` is only supported on vertical Drawer edges ("bottom" or "top"), but no configured Surface resolves to a vertical Drawer. `snapPoints` props have been ignored.',
    )
  }, [shouldWarnNoVerticalDrawer])

  const drawerSnapPointsProps =
    surface === "drawer" && edge !== undefined
      ? resolveVerticalSnapPointsForEdge(
          drawerProps,
          edge,
          hasAnyVerticalDrawer,
        )
      : EMPTY_SNAP_POINTS_PROPS

  const fallbackSnapPointsProps =
    fallbackResolved.surface === "drawer"
      ? resolveVerticalSnapPointsForEdge(
          drawerProps,
          fallbackResolved.edge,
          hasAnyVerticalDrawer,
        )
      : EMPTY_SNAP_POINTS_PROPS

  const isControlled = openProp !== undefined
  const [uncontrolledOpen, setUncontrolledOpen] = useState<boolean>(
    () => defaultOpen ?? false,
  )
  const effectiveOpen = isControlled ? openProp : uncontrolledOpen

  const [openSource, setOpenSource] =
    useState<ResponsiveContextMenuOpenSource>("mobile-trigger")
  const [rightClickArmed, setRightClickArmed] = useState(false)
  const [prevOpen, setPrevOpen] = useState(effectiveOpen)
  const [prevSurface, setPrevSurface] =
    useState<ResponsiveContextMenuSurface>(surface)

  let activeOpenSource = openSource

  if (surface !== prevSurface) {
    setPrevSurface(surface)
    setRightClickArmed(false)
    if (openSource !== "mobile-trigger") {
      activeOpenSource = "mobile-trigger"
      setOpenSource("mobile-trigger")
    }
  }

  if (effectiveOpen !== prevOpen) {
    setPrevOpen(effectiveOpen)
    if (effectiveOpen) {
      if (!rightClickArmed && activeOpenSource !== "mobile-trigger") {
        activeOpenSource = "mobile-trigger"
        setOpenSource("mobile-trigger")
      }
      if (rightClickArmed) {
        setRightClickArmed(false)
      }
    } else if (rightClickArmed) {
      setRightClickArmed(false)
    }
  }

  const drilldownController = useActionSheetDrilldownController()

  const triggerRef = useRef<HTMLElement | null>(null)
  const mobileTriggerRef = useRef<HTMLElement | null>(null)
  const focusRestoreTargetRef = useRef<HTMLElement | null>(null)
  const nativeActionsRef = useRef<ContextMenuPrimitive.Root.Actions | null>(
    null,
  )
  const adaptedActionsRef = useRef<ResponsiveOverlayPrimitiveActions | null>(
    null,
  )
  const fallbackActionsRef = useRef<ResponsiveOverlayPrimitiveActions | null>(
    null,
  )

  const onOpenChangeRef = useRef(onOpenChangeProp)
  const effectiveOpenRef = useRef(effectiveOpen)
  const surfaceRef = useRef(surface)
  const openSourceRef = useRef(activeOpenSource)
  const openChangeDispatchedRef = useRef(false)
  const lastCloseCanceledRef = useRef(false)

  useIsomorphicLayoutEffect(() => {
    onOpenChangeRef.current = onOpenChangeProp
    effectiveOpenRef.current = effectiveOpen
    surfaceRef.current = surface
    openSourceRef.current = activeOpenSource
  }, [activeOpenSource, effectiveOpen, onOpenChangeProp, surface])

  // Reset open Sheet drill-down levels on any live Breakpoint/Input Capability
  // Surface swap while preserving root overlay open state (ADR-0006).
  useIsomorphicLayoutEffect(() => {
    drilldownController.reset()
  }, [drilldownController, surface])

  const dispatchOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: ResponsiveContextMenuChangeEventDetails,
    ) => {
      openChangeDispatchedRef.current = true
      onOpenChangeRef.current?.(nextOpen, eventDetails)

      if (eventDetails.isCanceled) {
        if (!nextOpen) {
          lastCloseCanceledRef.current = true
        } else {
          setRightClickArmed(false)
        }
        return
      }

      if (!isControlled) {
        setUncontrolledOpen(nextOpen)
      }
    },
    [isControlled],
  )

  const getActivePrimitiveActions =
    useCallback((): ResponsiveOverlayPrimitiveActions | null => {
      if (surfaceRef.current === "context-menu") {
        return openSourceRef.current === "context-menu"
          ? nativeActionsRef.current
          : fallbackActionsRef.current
      }
      return adaptedActionsRef.current
    }, [])

  const closeImperative = useCallback((): boolean => {
    if (!effectiveOpenRef.current) {
      return true
    }

    lastCloseCanceledRef.current = false
    openChangeDispatchedRef.current = false

    const primitiveActions = getActivePrimitiveActions()
    if (primitiveActions !== null) {
      primitiveActions.close()
      if (openChangeDispatchedRef.current) {
        return !lastCloseCanceledRef.current
      }
    }

    dispatchOpenChange(
      false,
      createSyntheticChangeEventDetails(
        "imperative-action",
        new Event("close"),
      ),
    )
    return !lastCloseCanceledRef.current
  }, [dispatchOpenChange, getActivePrimitiveActions])

  const unmountImperative = useCallback(() => {
    getActivePrimitiveActions()?.unmount()
  }, [getActivePrimitiveActions])

  useImperativeHandle(
    actionsRefProp,
    () => ({
      close: () => {
        closeImperative()
      },
      unmount: unmountImperative,
    }),
    [closeImperative, unmountImperative],
  )

  const setOpenImperative = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) {
        closeImperative()
        return
      }
      focusRestoreTargetRef.current = null
      setRightClickArmed(false)
      setOpenSource("mobile-trigger")
      if (!isControlled) {
        setUncontrolledOpen(true)
      }
    },
    [closeImperative, isControlled],
  )

  const setTriggerElement = useCallback((element: HTMLElement | null) => {
    triggerRef.current = element
  }, [])

  const setMobileTriggerElement = useCallback((element: HTMLElement | null) => {
    mobileTriggerRef.current = element
  }, [])

  const resolveFinalFocus = useCallback(
    (
      userFinalFocus?: ResponsiveOverlayFinalFocus,
    ): ResponsiveOverlayFinalFocus => {
      if (userFinalFocus !== undefined) {
        return userFinalFocus
      }
      return () => {
        if (openSourceRef.current === "mobile-trigger") {
          const target =
            focusRestoreTargetRef.current ?? mobileTriggerRef.current
          if (target !== null && target.isConnected) {
            return target
          }
        }
        return true
      }
    },
    [],
  )

  const markContextMenuOpen = useCallback(() => {
    focusRestoreTargetRef.current = null
    setRightClickArmed(true)
    setOpenSource("context-menu")
  }, [])

  const openFromAdaptedContextMenu = useCallback(
    (nativeEvent: Event, triggerElement: HTMLElement) => {
      focusRestoreTargetRef.current = null
      setRightClickArmed(false)
      setOpenSource("mobile-trigger")
      dispatchOpenChange(
        true,
        createSyntheticChangeEventDetails(
          "trigger-press",
          nativeEvent,
          triggerElement,
        ),
      )
    },
    [dispatchOpenChange],
  )

  const openFromMobileTrigger = useCallback(
    (nativeEvent: Event, triggerElement: HTMLElement) => {
      mobileTriggerRef.current = triggerElement
      focusRestoreTargetRef.current = triggerElement
      setRightClickArmed(false)
      setOpenSource("mobile-trigger")
      dispatchOpenChange(
        true,
        createSyntheticChangeEventDetails(
          "trigger-press",
          nativeEvent,
          triggerElement,
        ),
      )
    },
    [dispatchOpenChange],
  )

  const handleNativeContextMenuOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: ContextMenuPrimitive.Root.ChangeEventDetails,
    ) => {
      if (nextOpen) {
        focusRestoreTargetRef.current = null
        setRightClickArmed(true)
        setOpenSource("context-menu")
      }
      dispatchOpenChange(nextOpen, eventDetails)
    },
    [dispatchOpenChange],
  )

  const handleNativeContextMenuOpenChangeComplete = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) {
        setRightClickArmed(false)
        setOpenSource("mobile-trigger")
      }
      onOpenChangeComplete?.(nextOpen)
    },
    [onOpenChangeComplete],
  )

  const handleSheetOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: DialogPrimitive.Root.ChangeEventDetails,
    ) => {
      drilldownController.handleSheetOpenChange(
        nextOpen,
        eventDetails,
        dispatchOpenChange,
      )
    },
    [dispatchOpenChange, drilldownController],
  )

  const contextValue = useMemo<
    ResponsiveOverlayContextValue<ResponsiveContextMenuSurface>
  >(
    () => ({
      state: {
        resolved,
        surface,
        edge,
        swipeDirection,
        open: effectiveOpen,
        modal: resolvedModal,
        payload: undefined,
        activeTriggerId: null,
        openedWithoutTrigger: false,
      },
      actions: {
        setOpen: setOpenImperative,
        close: closeImperative,
        onOpenChange: dispatchOpenChange as (
          open: boolean,
          eventDetails: ResponsiveOverlayChangeEventDetails,
        ) => void,
        setTriggerElement,
      },
      meta: {
        triggerRef,
        handle: undefined,
        resolveFinalFocus,
      },
    }),
    [
      closeImperative,
      dispatchOpenChange,
      edge,
      effectiveOpen,
      resolveFinalFocus,
      resolved,
      resolvedModal,
      setOpenImperative,
      setTriggerElement,
      surface,
      swipeDirection,
    ],
  )

  const fallbackEdge = fallbackResolved.edge
  const fallbackSwipeDirection =
    "swipeDirection" in fallbackResolved
      ? fallbackResolved.swipeDirection
      : undefined
  const fallbackOpen =
    surface === "context-menu" &&
    activeOpenSource === "mobile-trigger" &&
    effectiveOpen

  const fallbackOverlayContextValue = useMemo<
    ResponsiveOverlayContextValue<ResponsiveContextMenuSurface>
  >(
    () => ({
      state: {
        resolved: fallbackResolved,
        surface: fallbackResolved.surface,
        edge: fallbackEdge,
        swipeDirection: fallbackSwipeDirection,
        open: fallbackOpen,
        modal: fallbackModal,
        payload: undefined,
        activeTriggerId: null,
        openedWithoutTrigger: false,
      },
      actions: {
        setOpen: setOpenImperative,
        close: closeImperative,
        onOpenChange: dispatchOpenChange as (
          open: boolean,
          eventDetails: ResponsiveOverlayChangeEventDetails,
        ) => void,
        setTriggerElement,
      },
      meta: {
        triggerRef: mobileTriggerRef,
        handle: undefined,
        resolveFinalFocus,
      },
    }),
    [
      closeImperative,
      dispatchOpenChange,
      fallbackEdge,
      fallbackModal,
      fallbackOpen,
      fallbackResolved,
      fallbackSwipeDirection,
      resolveFinalFocus,
      setOpenImperative,
      setTriggerElement,
    ],
  )

  const internalContextValue =
    useMemo<ResponsiveContextMenuInternalContextValue>(
      () => ({
        surface,
        open: effectiveOpen,
        openSource: activeOpenSource,
        disabled,
        fallbackResolved,
        fallbackModal,
        fallbackOverlayContextValue,
        fallbackSnapPointsProps,
        drawerProps,
        sheetProps,
        drilldownController,
        fallbackActionsRef,
        onOpenChangeComplete,
        closeAll: closeImperative,
        markContextMenuOpen,
        openFromAdaptedContextMenu,
        openFromMobileTrigger,
        setMobileTriggerElement,
        handleFallbackDrawerOpenChange: dispatchOpenChange,
        handleFallbackSheetOpenChange: handleSheetOpenChange,
      }),
      [
        activeOpenSource,
        closeImperative,
        disabled,
        dispatchOpenChange,
        drawerProps,
        drilldownController,
        effectiveOpen,
        fallbackModal,
        fallbackOverlayContextValue,
        fallbackResolved,
        fallbackSnapPointsProps,
        handleSheetOpenChange,
        markContextMenuOpen,
        onOpenChangeComplete,
        openFromAdaptedContextMenu,
        openFromMobileTrigger,
        setMobileTriggerElement,
        sheetProps,
        surface,
      ],
    )

  const nativeContextMenuOpen =
    surface === "context-menu" &&
    activeOpenSource === "context-menu" &&
    effectiveOpen

  return (
    <ResponsiveContextMenuInternalContext value={internalContextValue}>
      <ResponsiveOverlayProvider value={contextValue}>
        <ResponsiveMenuProvider
          surface={surface}
          edge={edge}
          open={effectiveOpen}
          closeAll={closeImperative}
          drilldownController={drilldownController}
        >
          {surface === "context-menu" ? (
            <ContextMenu
              open={nativeContextMenuOpen}
              onOpenChange={handleNativeContextMenuOpenChange}
              onOpenChangeComplete={handleNativeContextMenuOpenChangeComplete}
              actionsRef={nativeActionsRef}
              loopFocus={loopFocus}
              highlightItemOnHover={highlightItemOnHover}
              orientation={orientation}
              disabled={disabled}
              onItemHighlighted={onItemHighlighted}
            >
              {children}
            </ContextMenu>
          ) : surface === "drawer" ? (
            <Drawer
              open={effectiveOpen}
              modal={resolvedModal}
              swipeDirection={swipeDirection}
              showSwipeHandle={drawerProps?.showSwipeHandle}
              disablePointerDismissal={drawerProps?.disablePointerDismissal}
              onOpenChange={dispatchOpenChange}
              onOpenChangeComplete={onOpenChangeComplete}
              actionsRef={adaptedActionsRef}
              {...drawerSnapPointsProps}
            >
              {children}
            </Drawer>
          ) : (
            <Sheet
              open={effectiveOpen}
              modal={resolvedModal}
              disablePointerDismissal={sheetProps?.disablePointerDismissal}
              onOpenChange={handleSheetOpenChange}
              onOpenChangeComplete={onOpenChangeComplete}
              actionsRef={adaptedActionsRef}
            >
              {children}
            </Sheet>
          )}
        </ResponsiveMenuProvider>
      </ResponsiveOverlayProvider>
    </ResponsiveContextMenuInternalContext>
  )
}

export type ResponsiveContextMenuPortalProps = ContextMenuPrimitive.Portal.Props

/**
 * Delegates to host `ContextMenuPortal` only when the native `"context-menu"`
 * Surface is active for a right-click session; passes children through as a
 * fragment on Drawer, Sheet, and hybrid MobileTrigger Action Sheet sessions so
 * the non-remounting fallback portal can mount cleanly.
 */
export function ResponsiveContextMenuPortal({
  children,
  ...props
}: ResponsiveContextMenuPortalProps) {
  const internal = useResponsiveContextMenuInternal()

  if (
    internal.surface === "context-menu" &&
    internal.openSource === "context-menu"
  ) {
    return <ContextMenuPortal {...props}>{children}</ContextMenuPortal>
  }

  return <>{children}</>
}

export interface ResponsiveContextMenuTriggerProps extends Omit<
  ContextMenuPrimitive.Trigger.Props,
  "className" | "style" | "render" | "ref" | "onContextMenu" | "onTouchStart"
> {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly className?: string | undefined
  readonly style?: CSSProperties | undefined
  readonly onContextMenu?:
    ((event: MouseEvent<HTMLDivElement>) => void) | undefined
  readonly onTouchStart?: ContextMenuPrimitive.Trigger.Props["onTouchStart"]
  readonly render?:
    | ReactElement
    | ((
        props: HTMLAttributes<HTMLDivElement>,
        state: ResponsiveContextMenuTriggerState,
      ) => ReactElement)
    | undefined
}

/**
 * Context menu trigger area across all 3 Surfaces:
 * - Zero long-press by default (no `enableLongPress` boolean prop).
 * - On `"context-menu"`: wraps unmodified host `ContextMenuTrigger`,
 *   neutralizes Base UI's 500ms `onTouchStart` long-press timer via
 *   `event.preventBaseUIHandler()`, and restores `cn("select-auto", className)`.
 * - On `"drawer"` and `"sheet"`: renders a neutral `useRender` container with
 *   `onContextMenu` preventing the browser default menu and opening the Action
 *   Sheet, preserving right-click universally across all 3 Surfaces.
 */
export function ResponsiveContextMenuTrigger({
  className,
  style,
  render,
  onContextMenu,
  onTouchStart,
  ref,
  ...props
}: ResponsiveContextMenuTriggerProps) {
  const { state, actions } =
    useResponsiveOverlay<ResponsiveContextMenuSurface>()
  const internal = useResponsiveContextMenuInternal()

  const attachTriggerRef = useCallback(
    (node: HTMLDivElement | null) => {
      actions.setTriggerElement(node)
    },
    [actions],
  )

  const handleAdaptedContextMenu = (event: MouseEvent<HTMLDivElement>) => {
    onContextMenu?.(event)
    if (event.defaultPrevented || internal.disabled) {
      return
    }
    event.preventDefault()
    internal.openFromAdaptedContextMenu(event.nativeEvent, event.currentTarget)
  }

  const adaptedElement = useRender({
    enabled: state.surface !== "context-menu",
    defaultTagName: "div",
    render: render as useRender.ComponentProps<"div">["render"],
    ref: ref !== undefined ? [attachTriggerRef, ref] : attachTriggerRef,
    state: { open: state.open },
    props: {
      "data-slot": "context-menu-trigger",
      "data-surface": state.surface,
      "data-edge":
        state.edge ?? (state.surface === "drawer" ? "bottom" : "right"),
      "data-popup-open": state.open ? "" : undefined,
      className: cn("select-auto", className),
      style,
      ...props,
      onTouchStart,
      onContextMenu: handleAdaptedContextMenu,
    },
  })

  if (state.surface !== "context-menu") {
    return adaptedElement
  }

  return (
    <ContextMenuTrigger
      ref={mergeRefs(attachTriggerRef, ref)}
      data-surface="context-menu"
      className={cn("select-auto", className)}
      style={style}
      render={render as ContextMenuPrimitive.Trigger.Props["render"]}
      onTouchStart={(event) => {
        onTouchStart?.(event)
        event.preventBaseUIHandler()
      }}
      onContextMenu={(event) => {
        onContextMenu?.(event)
        if (!event.defaultPrevented && !internal.disabled) {
          internal.markContextMenuOpen()
        }
      }}
      {...props}
    />
  )
}

export interface ResponsiveContextMenuMobileTriggerProps extends Omit<
  ComponentProps<"button">,
  "className" | "onClick" | "ref"
> {
  readonly ref?: Ref<HTMLButtonElement> | undefined
  readonly visibility?: ResponsiveContextMenuMobileTriggerVisibility | undefined
  readonly className?: string | undefined
  readonly onClick?:
    ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
  readonly render?:
    | ReactElement
    | ((
        props: HTMLAttributes<HTMLElement>,
        state: ResponsiveContextMenuTriggerState,
      ) => ReactElement)
    | undefined
}

/**
 * Explicit discoverable touch/keyboard Action Sheet trigger (`⋮`, `size-11`
 * `>= 44×44px`, default `aria-label="Open menu"`):
 * - `visibility="auto"` (default): CSS-first `hidden any-pointer-coarse:inline-flex`
 *   on `"context-menu"` and visible `inline-flex` on adapted Drawer/Sheet
 *   Surfaces for zero SSR flash.
 * - `visibility="always"`: visible across all Surfaces and pointer types.
 * - `visibility="coarse"`: CSS-first `hidden any-pointer-coarse:inline-flex`
 *   across all Surfaces.
 * - Activating while on `"context-menu"` opens the non-remounting fallback
 *   Action Sheet portal without unmounting `Trigger` children and restores
 *   `finalFocus` to this button on dismissal.
 */
export function ResponsiveContextMenuMobileTrigger({
  visibility = "auto",
  disabled: disabledProp,
  type,
  className,
  children,
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  onClick,
  render,
  ref,
  ...props
}: ResponsiveContextMenuMobileTriggerProps) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()
  const internal = useResponsiveContextMenuInternal()

  const isDisabled = Boolean(disabledProp || internal.disabled)
  const useCssCoarseOnly =
    visibility === "coarse" ||
    (visibility === "auto" && state.surface === "context-menu")

  const resolvedAriaLabel =
    ariaLabelProp !== undefined
      ? ariaLabelProp
      : children === undefined && ariaLabelledByProp === undefined
        ? "Open menu"
        : undefined

  const attachMobileTriggerRef = useCallback(
    (node: HTMLButtonElement | null) => {
      internal.setMobileTriggerElement(node)
    },
    [internal],
  )

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (isDisabled) {
      event.preventDefault()
      return
    }
    onClick?.(event)
    if (!event.defaultPrevented) {
      internal.openFromMobileTrigger(event.nativeEvent, event.currentTarget)
    }
  }

  const content =
    children !== undefined ? children : <MoreVerticalIcon aria-hidden="true" />

  const ariaProps = {
    ...(resolvedAriaLabel !== undefined
      ? { "aria-label": resolvedAriaLabel }
      : {}),
    ...(ariaLabelledByProp !== undefined
      ? { "aria-labelledby": ariaLabelledByProp }
      : {}),
  }

  const customRendered = useRender({
    enabled: render !== undefined,
    defaultTagName: "button",
    render: render as useRender.ComponentProps<"button">["render"],
    ref:
      ref !== undefined
        ? [attachMobileTriggerRef, ref]
        : attachMobileTriggerRef,
    state: { open: state.open },
    props: {
      "data-slot": "responsive-context-menu-mobile-trigger",
      "data-surface": state.surface,
      "data-visibility": visibility,
      "aria-haspopup": "dialog",
      "aria-expanded": state.open,
      ...(type !== undefined ? { type } : {}),
      ...(isDisabled ? { disabled: true } : {}),
      className: cn(
        "size-11",
        useCssCoarseOnly
          ? "hidden any-pointer-coarse:inline-flex"
          : "inline-flex",
        className,
      ),
      ...ariaProps,
      ...props,
      onClick: handleClick,
      children: content,
    },
  })

  if (render !== undefined) {
    return customRendered
  }

  return (
    <Button
      ref={mergeRefs(attachMobileTriggerRef, ref)}
      type={type ?? "button"}
      variant="ghost"
      size="icon"
      disabled={isDisabled}
      data-slot="responsive-context-menu-mobile-trigger"
      data-surface={state.surface}
      data-visibility={visibility}
      aria-haspopup="dialog"
      aria-expanded={state.open}
      className={cn(
        "size-11",
        useCssCoarseOnly
          ? "hidden any-pointer-coarse:inline-flex"
          : "inline-flex",
        className,
      )}
      onClick={handleClick}
      {...ariaProps}
      {...props}
    >
      {content}
    </Button>
  )
}

interface PartitionedActionSheetChildren {
  readonly leading: ReactNode[]
  readonly body: ReactNode[]
  readonly trailing: ReactNode[]
}

function collectPartitionedChildren(
  node: ReactNode,
  buckets: PartitionedActionSheetChildren,
): void {
  if (node === null || node === undefined || typeof node === "boolean") {
    return
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      collectPartitionedChildren(item, buckets)
    }
    return
  }
  if (isValidElement(node)) {
    if (node.type === Fragment) {
      collectPartitionedChildren(
        (node.props as { readonly children?: ReactNode }).children,
        buckets,
      )
      return
    }
    if (
      node.type === ResponsiveContextMenuHeader ||
      node.type === ResponsiveContextMenuTitle ||
      node.type === ResponsiveContextMenuDescription
    ) {
      buckets.leading.push(node)
      return
    }
    if (
      node.type === ResponsiveContextMenuFooter ||
      node.type === ResponsiveContextMenuClose
    ) {
      buckets.trailing.push(node)
      return
    }
  }
  buckets.body.push(node)
}

function partitionActionSheetContentChildren(
  children: ReactNode,
): PartitionedActionSheetChildren {
  const buckets: PartitionedActionSheetChildren = {
    leading: [],
    body: [],
    trailing: [],
  }
  collectPartitionedChildren(children, buckets)
  return buckets
}

function containsContextMenuTitle(node: ReactNode): boolean {
  if (node === null || node === undefined || typeof node === "boolean") {
    return false
  }
  if (Array.isArray(node)) {
    return node.some((item) => containsContextMenuTitle(item))
  }
  if (isValidElement(node)) {
    if (node.type === ResponsiveContextMenuTitle) {
      return true
    }
    if (node.type === Fragment || node.type === ResponsiveContextMenuHeader) {
      return containsContextMenuTitle(
        (node.props as { readonly children?: ReactNode }).children,
      )
    }
  }
  return false
}

export interface ResponsiveContextMenuContentProps
  extends
    Omit<ComponentProps<"div">, "className" | "style" | "ref">,
    ResponsiveContextMenuPositioningProps {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly showCloseButton?: boolean | undefined
  readonly initialFocus?: DrawerPrimitive.Popup.Props["initialFocus"]
  readonly finalFocus?: ResponsiveOverlayFinalFocus
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: ResponsiveContextMenuPopupState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ((
        props: HTMLAttributes<HTMLDivElement>,
        state: ResponsiveContextMenuPopupState,
      ) => ReactElement)
    | undefined
}

interface AdaptedActionSheetContentViewProps extends Omit<
  ResponsiveContextMenuContentProps,
  "align" | "alignOffset" | "side" | "sideOffset"
> {
  readonly targetSurface: "drawer" | "sheet"
  readonly edge: EdgeDirection
  readonly open: boolean
  readonly modal: OverlayModalMode
  readonly registerTitle: () => () => void
  readonly hasMountedTitle: boolean
}

function AdaptedActionSheetContentView({
  targetSurface,
  edge,
  open,
  modal,
  registerTitle,
  hasMountedTitle,
  showCloseButton = true,
  initialFocus,
  finalFocus,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  style,
  render,
  ref,
  children,
  ...props
}: AdaptedActionSheetContentViewProps) {
  const { leading, body, trailing } =
    partitionActionSheetContentChildren(children)
  const hasTitle = hasMountedTitle || containsContextMenuTitle(leading)
  const resolvedAriaLabel =
    ariaLabel !== undefined
      ? ariaLabel
      : ariaLabelledBy === undefined && !hasTitle
        ? "Menu"
        : undefined

  const popupAriaProps = {
    ...(resolvedAriaLabel !== undefined
      ? { "aria-label": resolvedAriaLabel }
      : {}),
    ...(ariaLabelledBy !== undefined
      ? { "aria-labelledby": ariaLabelledBy }
      : {}),
  }

  const listAriaProps = {
    ...(ariaLabelledBy !== undefined
      ? { "aria-labelledby": ariaLabelledBy }
      : { "aria-label": ariaLabel ?? "Menu" }),
    ...(ariaLabel !== undefined && ariaLabelledBy !== undefined
      ? { "aria-label": ariaLabel }
      : {}),
  }

  if (targetSurface === "drawer") {
    return (
      <ResponsiveContextMenuTitleRegistryContext value={registerTitle}>
        <ResponsiveDrawerContentShell
          ref={ref}
          edge={edge}
          open={open}
          componentName="ResponsiveContextMenu"
          warnMissingAccessibleName={false}
          innerDataSlot="responsive-context-menu-inner"
          initialFocus={initialFocus}
          finalFocus={finalFocus}
          className={className}
          style={style as DrawerPrimitive.Popup.Props["style"]}
          render={render as DrawerPrimitive.Popup.Props["render"]}
          {...popupAriaProps}
          {...props}
        >
          {leading}
          <ResponsiveOverlayBody dataSlot="responsive-context-menu-body">
            <ActionSheetList className="p-2" {...listAriaProps}>
              {body}
            </ActionSheetList>
          </ResponsiveOverlayBody>
          {trailing}
        </ResponsiveDrawerContentShell>
      </ResponsiveContextMenuTitleRegistryContext>
    )
  }

  const needsSheetCloseClearance = leading.length === 0 && showCloseButton

  return (
    <ResponsiveContextMenuTitleRegistryContext value={registerTitle}>
      <ResponsiveNonModalSheetContent
        ref={ref}
        side={edge}
        modal={modal}
        showCloseButton={showCloseButton}
        open={open}
        componentName="ResponsiveContextMenu"
        warnMissingAccessibleName={false}
        data-surface="sheet"
        data-edge={edge}
        initialFocus={initialFocus}
        finalFocus={finalFocus}
        className={className}
        style={style as DialogPrimitive.Popup.Props["style"]}
        render={render as DialogPrimitive.Popup.Props["render"]}
        {...popupAriaProps}
        {...props}
      >
        <div
          data-slot="responsive-context-menu-inner"
          data-edge={edge}
          className={cn(
            RESPONSIVE_OVERLAY_INNER_CLASS,
            "data-[edge=bottom]:pb-[env(safe-area-inset-bottom,0px)]",
          )}
        >
          {leading}
          <ActionSheetDrilldownProvider>
            <ResponsiveOverlayBody dataSlot="responsive-context-menu-body">
              <ActionSheetList
                className={cn("p-2", needsSheetCloseClearance && "pt-12")}
                {...listAriaProps}
              >
                {body}
              </ActionSheetList>
            </ResponsiveOverlayBody>
          </ActionSheetDrilldownProvider>
          {trailing}
        </div>
      </ResponsiveNonModalSheetContent>
    </ResponsiveContextMenuTitleRegistryContext>
  )
}

/**
 * Adaptive content container for `ResponsiveContextMenu`:
 * - `"context-menu"` + right-click: delegates to host `ContextMenuContent`.
 * - `"context-menu"` + `MobileTrigger` / programmatic open: mounts a controlled
 *   non-remounting fallback Action Sheet portal (`Drawer` or `Sheet`) so
 *   `Trigger` children never unmount and the menu never anchors at `(0, 0)`.
 * - `"drawer"`: wraps host `DrawerContent` in `ResponsiveDrawerContentShell`
 *   with `ActionSheetList`.
 * - `"sheet"`: renders `ResponsiveNonModalSheetContent` + single-portal
 *   `ActionSheetDrilldownProvider` + `ActionSheetList`.
 */
export function ResponsiveContextMenuContent({
  align = "start",
  alignOffset = 4,
  side = "right",
  sideOffset = 0,
  showCloseButton = true,
  initialFocus,
  finalFocus,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  style,
  render,
  ref,
  children,
  ...props
}: ResponsiveContextMenuContentProps) {
  const { state, meta } = useResponsiveOverlay<ResponsiveContextMenuSurface>()
  const internal = useResponsiveContextMenuInternal()
  const [mountedTitleCount, setMountedTitleCount] = useState(0)

  const registerTitle = useCallback(() => {
    setMountedTitleCount((count) => count + 1)
    return () => {
      setMountedTitleCount((count) => Math.max(0, count - 1))
    }
  }, [])

  if (
    state.surface === "context-menu" &&
    internal.openSource === "context-menu"
  ) {
    const contextMenuAriaProps = {
      ...(ariaLabel !== undefined ? { "aria-label": ariaLabel } : {}),
      ...(ariaLabelledBy !== undefined
        ? { "aria-labelledby": ariaLabelledBy }
        : {}),
    }

    return (
      <ContextMenuContent
        ref={ref}
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        finalFocus={meta.resolveFinalFocus(finalFocus)}
        data-surface="context-menu"
        className={className}
        style={style as ContextMenuPrimitive.Popup.Props["style"]}
        render={render as ContextMenuPrimitive.Popup.Props["render"]}
        {...contextMenuAriaProps}
        {...props}
      >
        {children}
      </ContextMenuContent>
    )
  }

  // Non-remounting fallback Action Sheet portal when activated via MobileTrigger
  // or programmatically while on the "context-menu" Native Surface.
  if (state.surface === "context-menu") {
    const fallbackSurface = internal.fallbackResolved
    const fallbackOpen = internal.open

    const fallbackContent = (
      <ResponsiveOverlayProvider value={internal.fallbackOverlayContextValue}>
        <ResponsiveMenuProvider
          surface={fallbackSurface.surface}
          edge={fallbackSurface.edge}
          open={fallbackOpen}
          closeAll={internal.closeAll}
          drilldownController={internal.drilldownController}
        >
          <AdaptedActionSheetContentView
            ref={ref}
            targetSurface={fallbackSurface.surface}
            edge={fallbackSurface.edge}
            open={fallbackOpen}
            modal={internal.fallbackModal}
            registerTitle={registerTitle}
            hasMountedTitle={mountedTitleCount > 0}
            showCloseButton={showCloseButton}
            initialFocus={initialFocus}
            finalFocus={finalFocus}
            aria-label={ariaLabel}
            aria-labelledby={ariaLabelledBy}
            className={className}
            style={style}
            render={render}
            {...props}
          >
            {children}
          </AdaptedActionSheetContentView>
        </ResponsiveMenuProvider>
      </ResponsiveOverlayProvider>
    )

    if (fallbackSurface.surface === "drawer") {
      return (
        <Drawer
          open={fallbackOpen}
          modal={internal.fallbackModal}
          swipeDirection={fallbackSurface.swipeDirection}
          showSwipeHandle={internal.drawerProps?.showSwipeHandle}
          disablePointerDismissal={
            internal.drawerProps?.disablePointerDismissal
          }
          onOpenChange={internal.handleFallbackDrawerOpenChange}
          onOpenChangeComplete={internal.onOpenChangeComplete}
          actionsRef={internal.fallbackActionsRef}
          {...internal.fallbackSnapPointsProps}
        >
          {fallbackContent}
        </Drawer>
      )
    }

    return (
      <Sheet
        open={fallbackOpen}
        modal={internal.fallbackModal}
        disablePointerDismissal={internal.sheetProps?.disablePointerDismissal}
        onOpenChange={internal.handleFallbackSheetOpenChange}
        onOpenChangeComplete={internal.onOpenChangeComplete}
        actionsRef={internal.fallbackActionsRef}
      >
        {fallbackContent}
      </Sheet>
    )
  }

  const adaptedEdge: EdgeDirection =
    state.edge ?? (state.surface === "drawer" ? "bottom" : "right")

  return (
    <AdaptedActionSheetContentView
      ref={ref}
      targetSurface={state.surface}
      edge={adaptedEdge}
      open={state.open}
      modal={state.modal}
      registerTitle={registerTitle}
      hasMountedTitle={mountedTitleCount > 0}
      showCloseButton={showCloseButton}
      initialFocus={initialFocus}
      finalFocus={finalFocus}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      className={className}
      style={style}
      render={render}
      {...props}
    >
      {children}
    </AdaptedActionSheetContentView>
  )
}

export type ResponsiveContextMenuGroupProps = ComponentProps<"div">

export function ResponsiveContextMenuGroup({
  className,
  ...props
}: ResponsiveContextMenuGroupProps) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()

  if (state.surface === "context-menu") {
    return (
      <ContextMenuGroup
        data-surface="context-menu"
        className={className}
        {...props}
      />
    )
  }

  const edge: EdgeDirection =
    state.edge ?? (state.surface === "drawer" ? "bottom" : "right")

  return (
    <ActionSheetGroup
      data-surface={state.surface}
      data-edge={edge}
      className={className}
      {...props}
    />
  )
}

export interface ResponsiveContextMenuLabelProps extends ComponentProps<"div"> {
  readonly inset?: boolean | undefined
}

export function ResponsiveContextMenuLabel({
  className,
  inset,
  ...props
}: ResponsiveContextMenuLabelProps) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()

  if (state.surface === "context-menu") {
    return (
      <ContextMenuLabel
        data-surface="context-menu"
        inset={inset}
        className={className}
        {...props}
      />
    )
  }

  const edge: EdgeDirection =
    state.edge ?? (state.surface === "drawer" ? "bottom" : "right")

  return (
    <ActionSheetLabel
      data-surface={state.surface}
      data-edge={edge}
      inset={inset}
      className={className}
      {...props}
    />
  )
}

export interface ResponsiveContextMenuItemState {
  readonly disabled: boolean
}

export interface ResponsiveContextMenuItemProps extends Omit<
  ComponentProps<"div">,
  "className" | "style" | "onClick" | "ref"
> {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly inset?: boolean | undefined
  readonly variant?: "default" | "destructive" | undefined
  readonly disabled?: boolean | undefined
  readonly closeOnClick?: boolean | undefined
  readonly label?: string | undefined
  readonly nativeButton?: boolean | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
  readonly className?: string | undefined
  readonly style?: CSSProperties | undefined
  readonly render?:
    | ReactElement
    | ((
        props: HTMLAttributes<HTMLElement>,
        state: ResponsiveContextMenuItemState,
      ) => ReactElement)
    | undefined
}

export function ResponsiveContextMenuItem({
  className,
  style,
  inset,
  variant = "default",
  disabled,
  closeOnClick,
  label,
  nativeButton,
  onClick,
  render,
  ref,
  ...props
}: ResponsiveContextMenuItemProps) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()

  if (state.surface === "context-menu") {
    return (
      <ContextMenuItem
        ref={ref as Ref<HTMLDivElement> | undefined}
        data-surface="context-menu"
        inset={inset}
        variant={variant}
        disabled={disabled}
        closeOnClick={closeOnClick}
        label={label}
        nativeButton={nativeButton}
        onClick={onClick as ContextMenuPrimitive.Item.Props["onClick"]}
        className={className}
        style={style}
        render={render as ContextMenuPrimitive.Item.Props["render"]}
        {...props}
      />
    )
  }

  const edge: EdgeDirection =
    state.edge ?? (state.surface === "drawer" ? "bottom" : "right")

  return (
    <ActionSheetItem
      ref={ref as Ref<HTMLButtonElement> | undefined}
      data-surface={state.surface}
      data-edge={edge}
      inset={inset}
      variant={variant}
      disabled={disabled}
      closeOnClick={closeOnClick}
      onClick={
        onClick as ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
      }
      className={className}
      style={style}
      render={
        render as
          | ReactElement
          | ((
              props: HTMLAttributes<HTMLElement>,
              state: ActionSheetItemState,
            ) => ReactElement)
          | undefined
      }
      {...(props as Omit<
        ComponentProps<"button">,
        "className" | "style" | "disabled" | "onClick" | "ref"
      >)}
    />
  )
}

export interface ResponsiveContextMenuCheckboxItemProps extends Omit<
  ComponentProps<"div">,
  "onClick" | "ref"
> {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly checked?: boolean | undefined
  readonly defaultChecked?: boolean | undefined
  readonly onCheckedChange?:
    | ((
        checked: boolean,
        eventDetails?:
          | ContextMenuPrimitive.CheckboxItem.ChangeEventDetails
          | MouseEvent<HTMLButtonElement>,
      ) => void)
    | undefined
  readonly closeOnClick?: boolean | undefined
  readonly inset?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly label?: string | undefined
  readonly nativeButton?: boolean | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
}

export function ResponsiveContextMenuCheckboxItem({
  className,
  children,
  checked,
  defaultChecked,
  onCheckedChange,
  closeOnClick,
  inset,
  disabled,
  label,
  nativeButton,
  onClick,
  ref,
  ...props
}: ResponsiveContextMenuCheckboxItemProps) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()

  if (state.surface === "context-menu") {
    return (
      <ContextMenuCheckboxItem
        ref={ref as Ref<HTMLDivElement> | undefined}
        data-surface="context-menu"
        checked={checked}
        defaultChecked={defaultChecked}
        onCheckedChange={
          onCheckedChange as ContextMenuPrimitive.CheckboxItem.Props["onCheckedChange"]
        }
        closeOnClick={closeOnClick}
        inset={inset}
        disabled={disabled}
        label={label}
        nativeButton={nativeButton}
        onClick={onClick as ContextMenuPrimitive.CheckboxItem.Props["onClick"]}
        className={className}
        {...props}
      >
        {children}
      </ContextMenuCheckboxItem>
    )
  }

  const edge: EdgeDirection =
    state.edge ?? (state.surface === "drawer" ? "bottom" : "right")

  return (
    <ActionSheetCheckboxItem
      ref={ref as Ref<HTMLButtonElement> | undefined}
      data-surface={state.surface}
      data-edge={edge}
      checked={checked}
      defaultChecked={defaultChecked}
      onCheckedChange={onCheckedChange}
      closeOnClick={closeOnClick}
      inset={inset}
      disabled={disabled}
      onClick={
        onClick as ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
      }
      className={className}
      {...(props as Omit<
        ComponentProps<"button">,
        "type" | "disabled" | "onClick" | "ref"
      >)}
    >
      {children}
    </ActionSheetCheckboxItem>
  )
}

export interface ResponsiveContextMenuRadioGroupProps extends ComponentProps<"div"> {
  readonly value?: string | undefined
  readonly defaultValue?: string | undefined
  readonly onValueChange?:
    | ((
        value: string,
        eventDetails?:
          | ContextMenuPrimitive.RadioGroup.ChangeEventDetails
          | MouseEvent<HTMLButtonElement>,
      ) => void)
    | undefined
  readonly disabled?: boolean | undefined
}

export function ResponsiveContextMenuRadioGroup({
  className,
  value,
  defaultValue,
  onValueChange,
  disabled,
  ...props
}: ResponsiveContextMenuRadioGroupProps) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()

  if (state.surface === "context-menu") {
    return (
      <ContextMenuRadioGroup
        data-surface="context-menu"
        value={value}
        defaultValue={defaultValue}
        onValueChange={
          onValueChange as ContextMenuPrimitive.RadioGroup.Props["onValueChange"]
        }
        disabled={disabled}
        className={className}
        {...props}
      />
    )
  }

  const edge: EdgeDirection =
    state.edge ?? (state.surface === "drawer" ? "bottom" : "right")

  return (
    <ActionSheetRadioGroup
      data-surface={state.surface}
      data-edge={edge}
      value={value}
      defaultValue={defaultValue}
      onValueChange={onValueChange}
      disabled={disabled}
      className={className}
      {...props}
    />
  )
}

export interface ResponsiveContextMenuRadioItemProps extends Omit<
  ComponentProps<"div">,
  "onClick" | "ref"
> {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly value: string
  readonly closeOnClick?: boolean | undefined
  readonly inset?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly label?: string | undefined
  readonly nativeButton?: boolean | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
}

export function ResponsiveContextMenuRadioItem({
  className,
  children,
  value,
  closeOnClick,
  inset,
  disabled,
  label,
  nativeButton,
  onClick,
  ref,
  ...props
}: ResponsiveContextMenuRadioItemProps) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()

  if (state.surface === "context-menu") {
    return (
      <ContextMenuRadioItem
        ref={ref as Ref<HTMLDivElement> | undefined}
        data-surface="context-menu"
        value={value}
        closeOnClick={closeOnClick}
        inset={inset}
        disabled={disabled}
        label={label}
        nativeButton={nativeButton}
        onClick={onClick as ContextMenuPrimitive.RadioItem.Props["onClick"]}
        className={className}
        {...props}
      >
        {children}
      </ContextMenuRadioItem>
    )
  }

  const edge: EdgeDirection =
    state.edge ?? (state.surface === "drawer" ? "bottom" : "right")

  return (
    <ActionSheetRadioItem
      ref={ref as Ref<HTMLButtonElement> | undefined}
      data-surface={state.surface}
      data-edge={edge}
      value={value}
      closeOnClick={closeOnClick}
      inset={inset}
      disabled={disabled}
      onClick={
        onClick as ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
      }
      className={className}
      {...(props as Omit<
        ComponentProps<"button">,
        "type" | "value" | "disabled" | "onClick" | "ref"
      >)}
    >
      {children}
    </ActionSheetRadioItem>
  )
}

export type ResponsiveContextMenuSeparatorProps =
  ContextMenuPrimitive.Separator.Props

export function ResponsiveContextMenuSeparator({
  className,
  ...props
}: ResponsiveContextMenuSeparatorProps) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()

  if (state.surface === "context-menu") {
    return (
      <ContextMenuSeparator
        data-surface="context-menu"
        className={className}
        {...props}
      />
    )
  }

  const edge: EdgeDirection =
    state.edge ?? (state.surface === "drawer" ? "bottom" : "right")

  return (
    <ActionSheetSeparator
      data-surface={state.surface}
      data-edge={edge}
      className={className}
      {...props}
    />
  )
}

export type ResponsiveContextMenuShortcutProps = ComponentProps<"span">

/**
 * Keyboard shortcut hint (ADR-0003 & ADR-0006):
 * - `"context-menu"` & `"sheet"`: hidden via pure CSS `[@media(any-hover:none)]:hidden`
 *   (preventing hydration mismatches while staying visible on hybrid iPad +
 *   Magic Keyboard hardware).
 * - `"drawer"`: omitted (`null`).
 */
export function ResponsiveContextMenuShortcut({
  className,
  ...props
}: ResponsiveContextMenuShortcutProps) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()

  if (state.surface === "context-menu") {
    return (
      <ContextMenuShortcut
        data-surface="context-menu"
        className={cn("[@media(any-hover:none)]:hidden", className)}
        {...props}
      />
    )
  }

  if (state.surface === "drawer") {
    return null
  }

  return (
    <ActionSheetShortcut
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      className={className}
      {...props}
    />
  )
}

export interface ResponsiveContextMenuSubProps extends Omit<
  ContextMenuPrimitive.SubmenuRoot.Props,
  "onOpenChange"
> {
  readonly id?: string | undefined
  readonly title?: ReactNode | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails?: ContextMenuPrimitive.SubmenuRoot.ChangeEventDetails,
      ) => void)
    | undefined
}

export function ResponsiveContextMenuSub({
  id,
  title,
  open,
  defaultOpen,
  onOpenChange,
  closeParentOnEsc,
  loopFocus,
  highlightItemOnHover,
  orientation,
  disabled,
  onOpenChangeComplete,
  onItemHighlighted,
  actionsRef,
  children,
}: ResponsiveContextMenuSubProps) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()

  if (state.surface === "context-menu") {
    return (
      <ContextMenuSub
        open={open}
        defaultOpen={defaultOpen}
        onOpenChange={
          onOpenChange as ContextMenuPrimitive.SubmenuRoot.Props["onOpenChange"]
        }
        closeParentOnEsc={closeParentOnEsc}
        loopFocus={loopFocus}
        highlightItemOnHover={highlightItemOnHover}
        orientation={orientation}
        disabled={disabled}
        onOpenChangeComplete={onOpenChangeComplete}
        onItemHighlighted={onItemHighlighted}
        actionsRef={actionsRef}
      >
        {children}
      </ContextMenuSub>
    )
  }

  return (
    <ActionSheetSub
      id={id}
      title={title}
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={onOpenChange}
    >
      {children}
    </ActionSheetSub>
  )
}

export interface ResponsiveContextMenuSubTriggerProps extends Omit<
  ComponentProps<"div">,
  "onClick" | "ref"
> {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly inset?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly label?: string | undefined
  readonly nativeButton?: boolean | undefined
  readonly openOnHover?: boolean | undefined
  readonly delay?: number | undefined
  readonly closeDelay?: number | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
}

export function ResponsiveContextMenuSubTrigger({
  className,
  children,
  inset,
  disabled,
  label,
  nativeButton,
  openOnHover,
  delay,
  closeDelay,
  onClick,
  ref,
  ...props
}: ResponsiveContextMenuSubTriggerProps) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()

  if (state.surface === "context-menu") {
    return (
      <ContextMenuSubTrigger
        ref={ref as Ref<HTMLDivElement> | undefined}
        data-surface="context-menu"
        inset={inset}
        disabled={disabled}
        label={label}
        nativeButton={nativeButton}
        openOnHover={openOnHover}
        delay={delay}
        closeDelay={closeDelay}
        onClick={
          onClick as ContextMenuPrimitive.SubmenuTrigger.Props["onClick"]
        }
        className={className}
        {...props}
      >
        {children}
      </ContextMenuSubTrigger>
    )
  }

  const edge: EdgeDirection =
    state.edge ?? (state.surface === "drawer" ? "bottom" : "right")

  return (
    <ActionSheetSubTrigger
      ref={ref as Ref<HTMLButtonElement> | undefined}
      data-surface={state.surface}
      data-edge={edge}
      inset={inset}
      disabled={disabled}
      onClick={
        onClick as ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
      }
      className={className}
      {...(props as Omit<
        ComponentProps<"button">,
        "type" | "disabled" | "onClick" | "ref"
      >)}
    >
      {children}
    </ActionSheetSubTrigger>
  )
}

export interface ResponsiveContextMenuSubContentProps
  extends
    Omit<ComponentProps<"div">, "title" | "ref">,
    ResponsiveContextMenuPositioningProps {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly title?: ReactNode | undefined
  readonly backLabel?: string | undefined
  readonly finalFocus?: ResponsiveOverlayFinalFocus
}

export function ResponsiveContextMenuSubContent({
  align = "start",
  alignOffset = 4,
  side = "right",
  sideOffset = 0,
  title,
  backLabel,
  finalFocus,
  className,
  children,
  ref,
  ...props
}: ResponsiveContextMenuSubContentProps) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()

  if (state.surface === "context-menu") {
    return (
      <ContextMenuSubContent
        ref={ref}
        data-surface="context-menu"
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        finalFocus={finalFocus}
        className={className}
        {...props}
      >
        {children}
      </ContextMenuSubContent>
    )
  }

  const edge: EdgeDirection =
    state.edge ?? (state.surface === "drawer" ? "bottom" : "right")

  return (
    <ActionSheetSubContent
      ref={ref}
      data-surface={state.surface}
      data-edge={edge}
      title={title}
      backLabel={backLabel}
      finalFocus={finalFocus}
      className={className}
      {...props}
    >
      {children}
    </ActionSheetSubContent>
  )
}

// ---------------------------------------------------------------------------
// Opt-in Action Sheet Composition Helpers
// ---------------------------------------------------------------------------

export type ResponsiveContextMenuHeaderProps = ComponentProps<"div">

export function ResponsiveContextMenuHeader({
  className,
  ...props
}: ResponsiveContextMenuHeaderProps) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()

  if (state.surface === "context-menu") {
    return null
  }

  if (state.surface === "drawer") {
    return (
      <DrawerHeader
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        className={className}
        {...props}
      />
    )
  }

  return (
    <SheetHeader
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      className={className}
      {...props}
    />
  )
}

export type ResponsiveContextMenuTitleProps = DrawerPrimitive.Title.Props

export function ResponsiveContextMenuTitle({
  className,
  ...props
}: ResponsiveContextMenuTitleProps) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()
  const registerTitle = use(ResponsiveContextMenuTitleRegistryContext)

  useIsomorphicLayoutEffect(() => {
    if (state.surface === "context-menu" || registerTitle === null) {
      return
    }
    return registerTitle()
  }, [registerTitle, state.surface])

  if (state.surface === "context-menu") {
    return null
  }

  if (state.surface === "drawer") {
    return (
      <DrawerTitle
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        className={className}
        {...props}
      />
    )
  }

  return (
    <SheetTitle
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      className={className}
      {...(props as DialogPrimitive.Title.Props)}
    />
  )
}

export type ResponsiveContextMenuDescriptionProps =
  DrawerPrimitive.Description.Props

export function ResponsiveContextMenuDescription({
  className,
  ...props
}: ResponsiveContextMenuDescriptionProps) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()

  if (state.surface === "context-menu") {
    return null
  }

  if (state.surface === "drawer") {
    return (
      <DrawerDescription
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        className={className}
        {...props}
      />
    )
  }

  return (
    <SheetDescription
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      className={className}
      {...(props as DialogPrimitive.Description.Props)}
    />
  )
}

export type ResponsiveContextMenuFooterProps = ComponentProps<"div">

export function ResponsiveContextMenuFooter({
  className,
  ...props
}: ResponsiveContextMenuFooterProps) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()

  if (state.surface === "context-menu") {
    return null
  }

  if (state.surface === "drawer") {
    return (
      <DrawerFooter
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        className={className}
        {...props}
      />
    )
  }

  return (
    <SheetFooter
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      className={className}
      {...props}
    />
  )
}

export type ResponsiveContextMenuCloseProps = Omit<
  DrawerPrimitive.Close.Props,
  "onClick"
> & {
  readonly ref?: Ref<HTMLButtonElement> | undefined
  readonly onClick?:
    ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
}

function ContextMenuCloseButton({
  disabled,
  onClick,
  render,
  type,
  ref,
  ...props
}: Omit<ResponsiveContextMenuCloseProps, "nativeButton">) {
  const menuContext = useOptionalResponsiveMenu()

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (disabled) {
      event.preventDefault()
      return
    }
    onClick?.(event)
    if (!event.defaultPrevented) {
      menuContext?.actions.closeAll()
    }
  }

  const defaultButtonProps =
    render === undefined
      ? {
          type: type ?? "button",
          disabled,
        }
      : {
          ...(type !== undefined ? { type } : {}),
          ...(disabled !== undefined ? { disabled } : {}),
        }

  return useRender({
    defaultTagName: "button",
    render: render as useRender.ComponentProps<"button">["render"],
    ref,
    props: {
      "data-slot": "responsive-context-menu-close",
      "data-surface": "context-menu",
      ...defaultButtonProps,
      ...(props as Omit<
        ComponentProps<"button">,
        "type" | "disabled" | "onClick" | "ref"
      >),
      onClick: handleClick,
    },
  })
}

/**
 * Dismiss button for `ResponsiveContextMenu`:
 * - `"context-menu"`: invokes `closeAll()` from `ResponsiveMenuContext`.
 * - `"drawer"`: delegates to host `DrawerClose`.
 * - `"sheet"`: delegates to host `SheetClose`.
 */
export function ResponsiveContextMenuClose({
  disabled,
  onClick,
  render,
  nativeButton,
  type,
  ref,
  ...props
}: ResponsiveContextMenuCloseProps) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()

  if (state.surface === "context-menu") {
    return (
      <ContextMenuCloseButton
        ref={ref}
        disabled={disabled}
        onClick={onClick}
        render={render}
        type={type}
        {...props}
      />
    )
  }

  if (state.surface === "drawer") {
    return (
      <DrawerClose
        ref={ref}
        disabled={disabled}
        onClick={onClick}
        render={render}
        nativeButton={nativeButton}
        type={type}
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        {...props}
      />
    )
  }

  return (
    <SheetClose
      ref={ref}
      disabled={disabled}
      onClick={onClick}
      render={render}
      nativeButton={nativeButton}
      type={type}
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      {...(props as DialogPrimitive.Close.Props)}
    />
  )
}
