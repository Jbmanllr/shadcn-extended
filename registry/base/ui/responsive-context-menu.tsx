"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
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
  type TouchEventHandler,
} from "react"
import type { ContextMenu as ContextMenuPrimitive } from "@base-ui/react/context-menu"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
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
import { Drawer } from "@/components/ui/drawer"
import {
  ActionSheetCheckboxItem,
  ActionSheetClose,
  ActionSheetDescription,
  ActionSheetFooter,
  ActionSheetGroup,
  ActionSheetHeader,
  ActionSheetItem,
  ActionSheetLabel,
  ActionSheetRadioGroup,
  ActionSheetRadioItem,
  ActionSheetSeparator,
  ActionSheetShortcut,
  ActionSheetSub,
  ActionSheetSubContent,
  ActionSheetSubTrigger,
  ActionSheetSurfaceContent,
  ActionSheetTitle,
  ResponsiveMenuProvider,
  useActionSheetDrilldownController,
  useSafeDrilldownReset,
  type ActionSheetCloseProps,
  type ActionSheetDescriptionProps,
  type ActionSheetDrilldownController,
  type ActionSheetFooterProps,
  type ActionSheetHeaderProps,
  type ActionSheetPopupState,
  type ActionSheetTitleProps,
} from "@/components/ui/responsive-action-sheet"
import {
  ResponsiveOverlayProvider,
  createOverlayChangeEventDetails,
  hasVerticalDrawerInTable,
  isDevEnvironment,
  isVerticalEdge,
  resolveSurfaceModal,
  toBooleanModal,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useResponsiveOverlay,
  useResponsiveOverlayController,
  type DrawerSnapPointsConfig,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayContextValue,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveOverlayPrimitiveActions,
  type ResponsiveSheetOptions,
} from "@/components/ui/responsive-overlay"
import { useResponsiveConfig } from "@/components/ui/responsive-provider"
import { Sheet } from "@/components/ui/sheet"
import { useInputCapability } from "@/hooks/use-input-capability"
import type {
  Breakpoint,
  EdgeDirection,
  InputCapability,
  OverlayModalMode,
  ResolvedSurfaceVariant,
  ResponsiveConfig,
  ResponsiveModalProp,
  ResponsiveOverlayInput,
  SurfaceEntry,
} from "@/lib/responsive-engine"

export type ResponsiveContextMenuSurface = "context-menu" | "drawer" | "sheet"

export type ResponsiveContextMenuOpenSource =
  "context-menu" | "mobile-trigger" | "adapted-context-menu"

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

export type ResponsiveContextMenuDrawerProps = ResponsiveDrawerOptions

export type ResponsiveContextMenuSheetProps = ResponsiveSheetOptions

export type ResponsiveContextMenuTransitionStatus =
  ContextMenuPrimitive.Popup.State["transitionStatus"]

export type ResponsiveContextMenuPopupState = ActionSheetPopupState

export interface ResponsiveContextMenuTriggerState {
  readonly open: boolean
}

export type ResponsiveContextMenuPositioningProps = Pick<
  ContextMenuPrimitive.Positioner.Props,
  "align" | "alignOffset" | "side" | "sideOffset"
>

const MORE_VERTICAL_ICON = <MoreVerticalIcon aria-hidden="true" />

const EMPTY_SNAP_POINTS_PROPS: DrawerSnapPointsConfig = Object.freeze({
  snapPoints: undefined,
  snapPoint: undefined,
  defaultSnapPoint: undefined,
  onSnapPointChange: undefined,
  snapToSequentialPoints: undefined,
})

type ContextMenuAdaptedVariantKey =
  `drawer:${EdgeDirection}` | `sheet:${EdgeDirection}`

const RESOLVED_ADAPTED_VARIANTS: Readonly<
  Record<
    ContextMenuAdaptedVariantKey,
    ResolvedSurfaceVariant<"drawer" | "sheet">
  >
> = Object.freeze({
  "drawer:bottom": Object.freeze({
    surface: "drawer",
    edge: "bottom",
    swipeDirection: "down",
  } as const),
  "drawer:top": Object.freeze({
    surface: "drawer",
    edge: "top",
    swipeDirection: "up",
  } as const),
  "drawer:left": Object.freeze({
    surface: "drawer",
    edge: "left",
    swipeDirection: "left",
  } as const),
  "drawer:right": Object.freeze({
    surface: "drawer",
    edge: "right",
    swipeDirection: "right",
  } as const),
  "sheet:bottom": Object.freeze({
    surface: "sheet",
    edge: "bottom",
  } as const),
  "sheet:top": Object.freeze({
    surface: "sheet",
    edge: "top",
  } as const),
  "sheet:left": Object.freeze({
    surface: "sheet",
    edge: "left",
  } as const),
  "sheet:right": Object.freeze({
    surface: "sheet",
    edge: "right",
  } as const),
})

function resolveAdaptedVariant(
  entry: Exclude<SurfaceEntry<ResponsiveContextMenuSurface>, "context-menu">,
  defaultEdge: ResponsiveConfig["defaultEdge"],
): ResolvedSurfaceVariant<"drawer" | "sheet"> {
  if (typeof entry === "string") {
    if (entry === "drawer") {
      return RESOLVED_ADAPTED_VARIANTS[`drawer:${defaultEdge.drawer}`]
    }
    return RESOLVED_ADAPTED_VARIANTS[`sheet:${defaultEdge.sheet}`]
  }
  if (entry.surface === "drawer") {
    return RESOLVED_ADAPTED_VARIANTS[
      `drawer:${entry.edge ?? defaultEdge.drawer}`
    ]
  }
  return RESOLVED_ADAPTED_VARIANTS[`sheet:${entry.edge ?? defaultEdge.sheet}`]
}

/**
 * Narrows `OverlayModalMode` for `@base-ui/react/context-menu` on the
 * `"context-menu"` Native Surface, where `"trap-focus"` maps to `true`.
 */
export function resolveContextMenuModal(modal: OverlayModalMode): boolean {
  return toBooleanModal(modal)
}

/**
 * Stage 2 Breakpoint × Input Capability arbitration for `ResponsiveContextMenu`
 * (ADR-0003):
 * - Never downgrades a Stage 1 Drawer or Sheet.
 * - Escalates Stage 1 `"context-menu"` to `coarseSurface` (default `"drawer"`)
 *   only when `inputCapability === "coarse"`, returning a frozen singleton.
 */
export function resolveContextMenuSurface(
  stage1: ResolvedSurfaceVariant<ResponsiveContextMenuSurface>,
  inputCapability: InputCapability,
  coarseSurface: SurfaceEntry<ResponsiveContextMenuSurface> | undefined,
  defaultEdge: ResponsiveConfig["defaultEdge"],
): ResolvedSurfaceVariant<ResponsiveContextMenuSurface> {
  if (stage1.surface !== "context-menu" || inputCapability !== "coarse") {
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
    return resolveAdaptedVariant(coarseSurface, defaultEdge)
  }
  return RESOLVED_ADAPTED_VARIANTS[`drawer:${defaultEdge.drawer}`]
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

interface ResponsiveContextMenuInternalState {
  readonly surface: ResponsiveContextMenuSurface
  readonly open: boolean
  readonly openSource: ResponsiveContextMenuOpenSource
  readonly fallbackOpen: boolean
  readonly disabled: boolean
  readonly loopFocus: boolean | undefined
  readonly fallbackResolved: ResolvedSurfaceVariant<"drawer" | "sheet">
  readonly fallbackModal: OverlayModalMode
  readonly fallbackOverlayContextValue: ResponsiveOverlayContextValue<ResponsiveContextMenuSurface>
  readonly fallbackSnapPointsProps: DrawerSnapPointsConfig
  readonly drawerProps: ResponsiveContextMenuDrawerProps | undefined
  readonly sheetProps: ResponsiveContextMenuSheetProps | undefined
  readonly onOpenChangeComplete: ((open: boolean) => void) | undefined
}

interface ResponsiveContextMenuInternalActions {
  readonly drilldownController: ActionSheetDrilldownController
  readonly fallbackActionsRef: RefObject<ResponsiveOverlayPrimitiveActions | null>
  readonly closeAll: () => boolean | void
  readonly openFromAdaptedContextMenu: (
    nativeEvent: Event,
    triggerElement: HTMLElement,
  ) => void
  readonly openFromMobileTrigger: (
    nativeEvent: Event,
    triggerElement: HTMLElement,
  ) => void
  readonly closeFromMobileTrigger: () => void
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

const ResponsiveContextMenuInternalStateContext =
  createContext<ResponsiveContextMenuInternalState | null>(null)

const ResponsiveContextMenuInternalActionsContext =
  createContext<ResponsiveContextMenuInternalActions | null>(null)

function useResponsiveContextMenuInternalState(): ResponsiveContextMenuInternalState {
  const context = use(ResponsiveContextMenuInternalStateContext)
  if (context === null) {
    throw new Error(
      "ResponsiveContextMenu parts must be used within ResponsiveContextMenu.",
    )
  }
  return context
}

function useResponsiveContextMenuInternalActions(): ResponsiveContextMenuInternalActions {
  const context = use(ResponsiveContextMenuInternalActionsContext)
  if (context === null) {
    throw new Error(
      "ResponsiveContextMenu parts must be used within ResponsiveContextMenu.",
    )
  }
  return context
}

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
  const inputCapability = useInputCapability()
  const drilldownController = useActionSheetDrilldownController()

  const nativeActionsRef = useRef<ContextMenuPrimitive.Root.Actions | null>(
    null,
  )
  const adaptedActionsRef = useRef<ResponsiveOverlayPrimitiveActions | null>(
    null,
  )
  const fallbackActionsRef = useRef<ResponsiveOverlayPrimitiveActions | null>(
    null,
  )
  const mobileTriggerRef = useRef<HTMLElement | null>(null)
  const focusRestoreTargetRef = useRef<HTMLElement | null>(null)
  const snapPointsWarnedRef = useRef(false)

  const surfaceRef = useRef<ResponsiveContextMenuSurface>("context-menu")
  const openSourceRef = useRef<ResponsiveContextMenuOpenSource>(
    "adapted-context-menu",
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

  const closeActivePrimitive = useCallback((): boolean => {
    const primitiveActions = getActivePrimitiveActions()
    if (primitiveActions === null) {
      return false
    }
    primitiveActions.close()
    return true
  }, [getActivePrimitiveActions])

  const transformResolved = useCallback(
    (stage1: ResolvedSurfaceVariant<ResponsiveContextMenuSurface>) =>
      resolveContextMenuSurface(
        stage1,
        inputCapability,
        coarseSurface,
        config.defaultEdge,
      ),
    [coarseSurface, config.defaultEdge, inputCapability],
  )

  const controller = useResponsiveOverlayController<
    ResponsiveContextMenuSurface,
    ResponsiveContextMenuChangeEventDetails,
    unknown,
    TBreakpoint
  >({
    responsive,
    nativeSurface: "context-menu",
    transformResolved,
    open: openProp,
    defaultOpen,
    onOpenChange: onOpenChangeProp,
    modal: modalProp,
    defaultModal: true,
    componentName: "ResponsiveContextMenu",
    closePrimitive: closeActivePrimitive,
  })

  const {
    resolved,
    compiled,
    open: controllerOpen,
    modal: rawResolvedModal,
    onOpenChange: controllerOnOpenChange,
    contextValue: controllerContextValue,
  } = controller
  const {
    close: closeOverlay,
    setOpen: controllerSetOpen,
    onOpenChange: dispatchOverlayOpenChange,
    setTriggerElement,
  } = controllerContextValue.actions

  const surface = resolved.surface
  const edge = "edge" in resolved ? resolved.edge : undefined
  const swipeDirection =
    "swipeDirection" in resolved ? resolved.swipeDirection : undefined

  const fallbackResolved = resolveContextMenuFallbackSurface(
    coarseSurface,
    config.defaultEdge,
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

  const hasConfiguredSnapPoints =
    drawerProps?.snapPoints != null && drawerProps.snapPoints.length > 0

  useEffect(() => {
    if (
      !isDevEnvironment() ||
      !hasConfiguredSnapPoints ||
      hasAnyVerticalDrawer ||
      snapPointsWarnedRef.current
    ) {
      return
    }
    snapPointsWarnedRef.current = true
    console.warn(
      '[shadcn-extended] ResponsiveContextMenu: `snapPoints` is only supported on vertical Drawer edges ("bottom" or "top"), but no configured Surface resolves to a vertical Drawer. `snapPoints` props have been ignored.',
    )
  }, [hasAnyVerticalDrawer, hasConfiguredSnapPoints])

  const drawerSnapPointsProps = useMemo(
    () =>
      surface === "drawer" && edge !== undefined
        ? resolveVerticalSnapPointsForEdge(
            drawerProps,
            edge,
            hasAnyVerticalDrawer,
          )
        : EMPTY_SNAP_POINTS_PROPS,
    [drawerProps, edge, hasAnyVerticalDrawer, surface],
  )

  const fallbackSnapPointsProps = useMemo(
    () =>
      fallbackResolved.surface === "drawer"
        ? resolveVerticalSnapPointsForEdge(
            drawerProps,
            fallbackResolved.edge,
            hasAnyVerticalDrawer,
          )
        : EMPTY_SNAP_POINTS_PROPS,
    [
      drawerProps,
      fallbackResolved.edge,
      fallbackResolved.surface,
      hasAnyVerticalDrawer,
    ],
  )

  const effectiveOpen = disabled ? false : controllerOpen

  const [sourceState, setSourceState] = useState<{
    readonly source: ResponsiveContextMenuOpenSource
    readonly pendingSource: ResponsiveContextMenuOpenSource | null
    readonly lastOpen: boolean
    readonly lastSurface: ResponsiveContextMenuSurface
  }>(() => ({
    source: "adapted-context-menu",
    pendingSource: null,
    lastOpen: effectiveOpen,
    lastSurface: surface,
  }))

  let activeOpenSource = sourceState.source
  const surfaceChanged = sourceState.lastSurface !== surface
  const openChanged = sourceState.lastOpen !== effectiveOpen
  const hasPendingSource = sourceState.pendingSource !== null

  if (surfaceChanged || openChanged || hasPendingSource) {
    let nextSource = sourceState.source

    if (surfaceChanged) {
      const candidate = sourceState.pendingSource ?? sourceState.source
      nextSource =
        surface !== "context-menu" && candidate === "context-menu"
          ? "adapted-context-menu"
          : candidate
    } else if (effectiveOpen) {
      if (sourceState.pendingSource !== null) {
        nextSource =
          surface !== "context-menu" &&
          sourceState.pendingSource === "context-menu"
            ? "adapted-context-menu"
            : sourceState.pendingSource
      } else if (openChanged) {
        nextSource = "adapted-context-menu"
      }
    } else if (hasPendingSource) {
      // Controlled parent ignored the open request; clear pending intent so
      // subsequent programmatic opens never inherit stale right-click state.
      nextSource = "adapted-context-menu"
    }

    activeOpenSource = nextSource
    setSourceState({
      source: nextSource,
      pendingSource: null,
      lastOpen: effectiveOpen,
      lastSurface: surface,
    })
  }

  useIsomorphicLayoutEffect(() => {
    surfaceRef.current = surface
    openSourceRef.current = activeOpenSource
  }, [activeOpenSource, surface])

  // Reset open Sheet drill-down levels strictly on live Breakpoint / Input
  // Capability Surface swaps (preserving initial `defaultOpen`/`open={true}` submenus).
  useSafeDrilldownReset(drilldownController, surface)

  const unmountImperative = useCallback(() => {
    getActivePrimitiveActions()?.unmount()
  }, [getActivePrimitiveActions])

  useImperativeHandle(
    actionsRefProp,
    () => ({
      close: () => {
        closeOverlay()
      },
      unmount: unmountImperative,
    }),
    [closeOverlay, unmountImperative],
  )

  const setOpenImperative = useCallback(
    (nextOpen: boolean) => {
      if (nextOpen) {
        if (disabled) {
          return
        }
        focusRestoreTargetRef.current = null
        setSourceState((prev) => ({
          ...prev,
          pendingSource: "adapted-context-menu",
        }))
      }
      controllerSetOpen(nextOpen)
    },
    [controllerSetOpen, disabled],
  )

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

  const openFromAdaptedContextMenu = useCallback(
    (nativeEvent: Event, triggerElement: HTMLElement) => {
      if (disabled) {
        return
      }
      focusRestoreTargetRef.current = null
      setSourceState((prev) => ({
        ...prev,
        pendingSource: "adapted-context-menu",
      }))
      dispatchOverlayOpenChange(
        true,
        createOverlayChangeEventDetails({
          reason: "trigger-press",
          event: nativeEvent,
          trigger: triggerElement,
        }),
      )
    },
    [disabled, dispatchOverlayOpenChange],
  )

  const openFromMobileTrigger = useCallback(
    (nativeEvent: Event, triggerElement: HTMLElement) => {
      if (disabled) {
        return
      }
      mobileTriggerRef.current = triggerElement
      focusRestoreTargetRef.current = triggerElement
      setSourceState((prev) => ({
        ...prev,
        pendingSource: "mobile-trigger",
      }))
      dispatchOverlayOpenChange(
        true,
        createOverlayChangeEventDetails({
          reason: "trigger-press",
          event: nativeEvent,
          trigger: triggerElement,
        }),
      )
    },
    [disabled, dispatchOverlayOpenChange],
  )

  const closeFromMobileTrigger = useCallback(() => {
    closeOverlay()
  }, [closeOverlay])

  const handleNativeContextMenuOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: ContextMenuPrimitive.Root.ChangeEventDetails,
    ) => {
      if (disabled && nextOpen) {
        eventDetails.cancel()
        return
      }
      if (nextOpen) {
        focusRestoreTargetRef.current = null
        setSourceState((prev) => ({
          ...prev,
          pendingSource: "context-menu",
        }))
      }
      controllerOnOpenChange(nextOpen, eventDetails)
      if (nextOpen && eventDetails.isCanceled) {
        setSourceState((prev) => ({
          ...prev,
          pendingSource: null,
        }))
      }
    },
    [controllerOnOpenChange, disabled],
  )

  const handleNativeContextMenuOpenChangeComplete = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) {
        setSourceState((prev) =>
          prev.source === "context-menu" && prev.pendingSource === null
            ? { ...prev, source: "adapted-context-menu" }
            : prev,
        )
      }
      onOpenChangeComplete?.(nextOpen)
    },
    [onOpenChangeComplete],
  )

  const handleDrawerOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: DrawerPrimitive.Root.ChangeEventDetails,
    ) => {
      if (disabled && nextOpen) {
        eventDetails.cancel()
        return
      }
      controllerOnOpenChange(nextOpen, eventDetails)
    },
    [controllerOnOpenChange, disabled],
  )

  const handleSheetOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: DialogPrimitive.Root.ChangeEventDetails,
    ) => {
      if (disabled && nextOpen) {
        eventDetails.cancel()
        return
      }
      drilldownController.handleSheetOpenChange(
        nextOpen,
        eventDetails,
        controllerOnOpenChange,
      )
    },
    [controllerOnOpenChange, disabled, drilldownController],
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
        close: closeOverlay,
        onOpenChange: dispatchOverlayOpenChange,
        setTriggerElement,
      },
      meta: {
        triggerRef: controllerContextValue.meta.triggerRef,
        handle: undefined,
        resolveFinalFocus,
      },
    }),
    [
      closeOverlay,
      controllerContextValue.meta.triggerRef,
      dispatchOverlayOpenChange,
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
    activeOpenSource !== "context-menu" &&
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
        close: closeOverlay,
        onOpenChange: dispatchOverlayOpenChange,
        setTriggerElement,
      },
      meta: {
        triggerRef: mobileTriggerRef,
        handle: undefined,
        resolveFinalFocus,
      },
    }),
    [
      closeOverlay,
      dispatchOverlayOpenChange,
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

  const internalStateValue = useMemo<ResponsiveContextMenuInternalState>(
    () => ({
      surface,
      open: effectiveOpen,
      openSource: activeOpenSource,
      fallbackOpen,
      disabled,
      loopFocus,
      fallbackResolved,
      fallbackModal,
      fallbackOverlayContextValue,
      fallbackSnapPointsProps,
      drawerProps,
      sheetProps,
      onOpenChangeComplete,
    }),
    [
      activeOpenSource,
      disabled,
      drawerProps,
      effectiveOpen,
      fallbackModal,
      fallbackOpen,
      fallbackOverlayContextValue,
      fallbackResolved,
      fallbackSnapPointsProps,
      loopFocus,
      onOpenChangeComplete,
      sheetProps,
      surface,
    ],
  )

  const internalActionsValue = useMemo<ResponsiveContextMenuInternalActions>(
    () => ({
      drilldownController,
      fallbackActionsRef,
      closeAll: closeOverlay,
      openFromAdaptedContextMenu,
      openFromMobileTrigger,
      closeFromMobileTrigger,
      setMobileTriggerElement,
      handleFallbackDrawerOpenChange: handleDrawerOpenChange,
      handleFallbackSheetOpenChange: handleSheetOpenChange,
    }),
    [
      closeFromMobileTrigger,
      closeOverlay,
      drilldownController,
      handleDrawerOpenChange,
      handleSheetOpenChange,
      openFromAdaptedContextMenu,
      openFromMobileTrigger,
      setMobileTriggerElement,
    ],
  )

  const nativeContextMenuOpen =
    surface === "context-menu" &&
    activeOpenSource === "context-menu" &&
    effectiveOpen

  return (
    <ResponsiveContextMenuInternalActionsContext value={internalActionsValue}>
      <ResponsiveContextMenuInternalStateContext value={internalStateValue}>
        <ResponsiveOverlayProvider value={contextValue}>
          <ResponsiveMenuProvider
            surface={surface}
            edge={edge}
            open={effectiveOpen}
            loopFocus={loopFocus}
            closeAll={closeOverlay}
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
                onOpenChange={handleDrawerOpenChange}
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
      </ResponsiveContextMenuInternalStateContext>
    </ResponsiveContextMenuInternalActionsContext>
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
  const internalState = useResponsiveContextMenuInternalState()

  if (
    internalState.surface === "context-menu" &&
    internalState.openSource === "context-menu"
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
  readonly onTouchStart?: TouchEventHandler<HTMLDivElement> | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, ResponsiveContextMenuTriggerState>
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
 *   Sheet without moving focus to `MobileTrigger` on dismissal.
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
  const internalState = useResponsiveContextMenuInternalState()
  const internalActions = useResponsiveContextMenuInternalActions()

  const { setTriggerElement } = actions
  const attachTriggerRef = useCallback(
    (node: HTMLDivElement | null) => {
      setTriggerElement(node)
    },
    [setTriggerElement],
  )
  const mergedTriggerRef = useMergedRefs(attachTriggerRef, ref)

  const handleAdaptedContextMenu = (event: MouseEvent<HTMLDivElement>) => {
    onContextMenu?.(event)
    if (event.defaultPrevented || internalState.disabled) {
      return
    }
    event.preventDefault()
    internalActions.openFromAdaptedContextMenu(
      event.nativeEvent,
      event.currentTarget,
    )
  }

  const adaptedElement = useRender({
    enabled: state.surface !== "context-menu",
    defaultTagName: "div",
    render,
    ref: mergedTriggerRef,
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
      ref={mergedTriggerRef}
      data-surface="context-menu"
      className={cn("select-auto", className)}
      style={style}
      render={render}
      onTouchStart={(event) => {
        onTouchStart?.(event)
        event.preventBaseUIHandler()
      }}
      onContextMenu={onContextMenu}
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
    | ComponentRenderFn<HTMLProps, ResponsiveContextMenuTriggerState>
    | undefined
}

/**
 * Explicit discoverable touch/keyboard Action Sheet trigger (`⋮`, `>= 44×44px`,
 * default `aria-label="Open menu"`):
 * - `visibility="auto"` (default): CSS-first `hidden any-pointer-coarse:inline-flex`
 *   on `"context-menu"` and visible `inline-flex` on adapted Drawer/Sheet
 *   Surfaces for zero SSR flash.
 * - `visibility="always"`: visible across all Surfaces and pointer types.
 * - `visibility="coarse"`: CSS-first `hidden any-pointer-coarse:inline-flex`
 *   across all Surfaces.
 * - Uses `size="icon"` + `size-11` for icon-only triggers and `size="default"` +
 *   `min-h-11 min-w-11` when text children are supplied while preserving stock
 *   `data-slot="button"`.
 * - Toggles closed on second click when already expanded (e.g. `modal={false}`).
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
  const internalState = useResponsiveContextMenuInternalState()
  const internalActions = useResponsiveContextMenuInternalActions()

  const isDisabled = Boolean(disabledProp || internalState.disabled)
  const isExpanded =
    state.surface !== "context-menu" ? state.open : internalState.fallbackOpen
  const isIconOnly = children === undefined && render === undefined
  const useCssCoarseOnly =
    visibility === "coarse" ||
    (visibility === "auto" && state.surface === "context-menu")

  const resolvedAriaLabel =
    ariaLabelProp !== undefined
      ? ariaLabelProp
      : children === undefined && ariaLabelledByProp === undefined
        ? "Open menu"
        : undefined

  const { setMobileTriggerElement } = internalActions
  const attachMobileTriggerRef = useCallback(
    (node: HTMLButtonElement | null) => {
      setMobileTriggerElement(node)
    },
    [setMobileTriggerElement],
  )
  const mergedMobileTriggerRef = useMergedRefs(attachMobileTriggerRef, ref)

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (isDisabled) {
      event.preventDefault()
      return
    }
    onClick?.(event)
    if (!event.defaultPrevented) {
      if (isExpanded) {
        internalActions.closeFromMobileTrigger()
      } else {
        internalActions.openFromMobileTrigger(
          event.nativeEvent,
          event.currentTarget,
        )
      }
    }
  }

  const content = children !== undefined ? children : MORE_VERTICAL_ICON
  const visibilityClass = useCssCoarseOnly
    ? "hidden any-pointer-coarse:inline-flex"
    : "inline-flex"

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
    render,
    ref: mergedMobileTriggerRef,
    state: { open: isExpanded },
    props: {
      "data-context-menu-part": "mobile-trigger",
      "data-surface": state.surface,
      "data-visibility": visibility,
      "aria-haspopup": "dialog",
      "aria-expanded": isExpanded,
      ...(type !== undefined ? { type } : {}),
      ...(isDisabled ? { disabled: true } : {}),
      className: cn(
        children === undefined ? "size-11" : "min-h-11 min-w-11",
        visibilityClass,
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
      ref={mergedMobileTriggerRef}
      type={type ?? "button"}
      variant="ghost"
      size={isIconOnly ? "icon" : "default"}
      disabled={isDisabled}
      data-context-menu-part="mobile-trigger"
      data-surface={state.surface}
      data-visibility={visibility}
      aria-haspopup="dialog"
      aria-expanded={isExpanded}
      className={cn(
        isIconOnly ? "size-11" : "min-h-11 min-w-11",
        visibilityClass,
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
    | ComponentRenderFn<HTMLProps, ResponsiveContextMenuPopupState>
    | undefined
}

/**
 * Adaptive content container for `ResponsiveContextMenu`:
 * - `"context-menu"` + right-click: delegates to host `ContextMenuContent`.
 * - `"context-menu"` + `MobileTrigger` / programmatic open: mounts a controlled
 *   non-remounting fallback Action Sheet portal (`Drawer` or `Sheet`) so
 *   `Trigger` children never unmount and the menu never anchors at `(0, 0)`.
 * - `"drawer"` & `"sheet"`: delegates to `ActionSheetSurfaceContent`.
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
  const internalState = useResponsiveContextMenuInternalState()
  const internalActions = useResponsiveContextMenuInternalActions()

  if (
    state.surface === "context-menu" &&
    internalState.openSource === "context-menu"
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
        style={style}
        render={render}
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
    const fallbackSurface = internalState.fallbackResolved
    const fallbackOpen = internalState.fallbackOpen

    const fallbackContent = (
      <ResponsiveOverlayProvider
        value={internalState.fallbackOverlayContextValue}
      >
        <ResponsiveMenuProvider
          surface={fallbackSurface.surface}
          edge={fallbackSurface.edge}
          open={fallbackOpen}
          loopFocus={internalState.loopFocus}
          closeAll={internalActions.closeAll}
          drilldownController={internalActions.drilldownController}
        >
          <ActionSheetSurfaceContent
            ref={ref}
            surface={fallbackSurface.surface}
            edge={fallbackSurface.edge}
            open={fallbackOpen}
            modal={internalState.fallbackModal}
            showCloseButton={showCloseButton}
            componentName="ResponsiveContextMenu"
            innerDataSlot="responsive-context-menu-inner"
            bodyDataSlot="responsive-context-menu-body"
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
          </ActionSheetSurfaceContent>
        </ResponsiveMenuProvider>
      </ResponsiveOverlayProvider>
    )

    if (fallbackSurface.surface === "drawer") {
      return (
        <Drawer
          open={fallbackOpen}
          modal={internalState.fallbackModal}
          swipeDirection={fallbackSurface.swipeDirection}
          showSwipeHandle={internalState.drawerProps?.showSwipeHandle}
          disablePointerDismissal={
            internalState.drawerProps?.disablePointerDismissal
          }
          onOpenChange={internalActions.handleFallbackDrawerOpenChange}
          onOpenChangeComplete={internalState.onOpenChangeComplete}
          actionsRef={internalActions.fallbackActionsRef}
          {...internalState.fallbackSnapPointsProps}
        >
          {fallbackContent}
        </Drawer>
      )
    }

    return (
      <Sheet
        open={fallbackOpen}
        modal={internalState.fallbackModal}
        disablePointerDismissal={
          internalState.sheetProps?.disablePointerDismissal
        }
        onOpenChange={internalActions.handleFallbackSheetOpenChange}
        onOpenChangeComplete={internalState.onOpenChangeComplete}
        actionsRef={internalActions.fallbackActionsRef}
      >
        {fallbackContent}
      </Sheet>
    )
  }

  return (
    <ActionSheetSurfaceContent
      ref={ref}
      showCloseButton={showCloseButton}
      componentName="ResponsiveContextMenu"
      innerDataSlot="responsive-context-menu-inner"
      bodyDataSlot="responsive-context-menu-body"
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
    </ActionSheetSurfaceContent>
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

  return <ActionSheetGroup className={className} {...props} />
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

  return <ActionSheetLabel inset={inset} className={className} {...props} />
}

export interface ResponsiveContextMenuItemState {
  readonly disabled: boolean
}

export interface ResponsiveContextMenuSelectableItemState {
  readonly checked: boolean
  readonly disabled: boolean
}

export interface ResponsiveContextMenuSubTriggerState {
  readonly open: boolean
  readonly disabled: boolean
}

export interface ResponsiveContextMenuItemProps extends Omit<
  HTMLAttributes<HTMLElement>,
  "className" | "style" | "onClick"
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
    | ComponentRenderFn<HTMLProps, ResponsiveContextMenuItemState>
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
  const mergedRef = useMergedRefs(ref)
  const elementRef = ref !== undefined ? mergedRef : undefined

  if (state.surface === "context-menu") {
    return (
      <ContextMenuItem
        ref={elementRef}
        data-surface="context-menu"
        inset={inset}
        variant={variant}
        disabled={disabled}
        closeOnClick={closeOnClick}
        label={label}
        nativeButton={nativeButton}
        onClick={onClick}
        className={className}
        style={style}
        render={render}
        {...props}
      />
    )
  }

  return (
    <ActionSheetItem
      ref={elementRef}
      inset={inset}
      variant={variant}
      disabled={disabled}
      closeOnClick={closeOnClick}
      onClick={onClick}
      className={className}
      style={style}
      render={render}
      {...props}
    />
  )
}

export interface ResponsiveContextMenuCheckboxItemProps extends Omit<
  HTMLAttributes<HTMLElement>,
  "onClick"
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
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, ResponsiveContextMenuSelectableItemState>
    | undefined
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
  render,
  ref,
  ...props
}: ResponsiveContextMenuCheckboxItemProps) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()
  const mergedRef = useMergedRefs(ref)
  const elementRef = ref !== undefined ? mergedRef : undefined

  if (state.surface === "context-menu") {
    return (
      <ContextMenuCheckboxItem
        ref={elementRef}
        data-surface="context-menu"
        checked={checked}
        defaultChecked={defaultChecked}
        onCheckedChange={onCheckedChange}
        closeOnClick={closeOnClick}
        inset={inset}
        disabled={disabled}
        label={label}
        nativeButton={nativeButton}
        onClick={onClick}
        render={render}
        className={className}
        {...props}
      >
        {children}
      </ContextMenuCheckboxItem>
    )
  }

  return (
    <ActionSheetCheckboxItem
      ref={elementRef}
      checked={checked}
      defaultChecked={defaultChecked}
      onCheckedChange={onCheckedChange}
      closeOnClick={closeOnClick}
      inset={inset}
      disabled={disabled}
      onClick={onClick}
      render={render}
      className={className}
      {...props}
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
        onValueChange={onValueChange}
        disabled={disabled}
        className={className}
        {...props}
      />
    )
  }

  return (
    <ActionSheetRadioGroup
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
  HTMLAttributes<HTMLElement>,
  "onClick"
> {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly value: string
  readonly closeOnClick?: boolean | undefined
  readonly inset?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly label?: string | undefined
  readonly nativeButton?: boolean | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, ResponsiveContextMenuSelectableItemState>
    | undefined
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
  render,
  ref,
  ...props
}: ResponsiveContextMenuRadioItemProps) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()
  const mergedRef = useMergedRefs(ref)
  const elementRef = ref !== undefined ? mergedRef : undefined

  if (state.surface === "context-menu") {
    return (
      <ContextMenuRadioItem
        ref={elementRef}
        data-surface="context-menu"
        value={value}
        closeOnClick={closeOnClick}
        inset={inset}
        disabled={disabled}
        label={label}
        nativeButton={nativeButton}
        onClick={onClick}
        render={render}
        className={className}
        {...props}
      >
        {children}
      </ContextMenuRadioItem>
    )
  }

  return (
    <ActionSheetRadioItem
      ref={elementRef}
      value={value}
      closeOnClick={closeOnClick}
      inset={inset}
      disabled={disabled}
      onClick={onClick}
      render={render}
      className={className}
      {...props}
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

  return <ActionSheetSeparator className={className} {...props} />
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

  return <ActionSheetShortcut className={className} {...props} />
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
        onOpenChange={onOpenChange}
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
      disabled={disabled}
      loopFocus={loopFocus}
      onOpenChange={onOpenChange}
    >
      {children}
    </ActionSheetSub>
  )
}

export interface ResponsiveContextMenuSubTriggerProps extends Omit<
  HTMLAttributes<HTMLElement>,
  "onClick"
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
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, ResponsiveContextMenuSubTriggerState>
    | undefined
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
  render,
  ref,
  ...props
}: ResponsiveContextMenuSubTriggerProps) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()
  const mergedRef = useMergedRefs(ref)
  const elementRef = ref !== undefined ? mergedRef : undefined

  if (state.surface === "context-menu") {
    return (
      <ContextMenuSubTrigger
        ref={elementRef}
        data-surface="context-menu"
        inset={inset}
        disabled={disabled}
        label={label}
        nativeButton={nativeButton}
        openOnHover={openOnHover}
        delay={delay}
        closeDelay={closeDelay}
        onClick={onClick}
        render={render}
        className={className}
        {...props}
      >
        {children}
      </ContextMenuSubTrigger>
    )
  }

  return (
    <ActionSheetSubTrigger
      ref={elementRef}
      inset={inset}
      disabled={disabled}
      onClick={onClick}
      render={render}
      className={className}
      {...props}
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
        className={cn("shadow-lg", className)}
        {...props}
      >
        {children}
      </ContextMenuSubContent>
    )
  }

  return (
    <ActionSheetSubContent
      ref={ref}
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

export type ResponsiveContextMenuHeaderProps = Omit<
  ActionSheetHeaderProps,
  "surface" | "edge"
>

export function ResponsiveContextMenuHeader(
  props: ResponsiveContextMenuHeaderProps,
) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()
  if (state.surface === "context-menu") {
    return null
  }
  return <ActionSheetHeader {...props} />
}

export type ResponsiveContextMenuTitleProps = Omit<
  ActionSheetTitleProps,
  "surface" | "edge"
>

export function ResponsiveContextMenuTitle(
  props: ResponsiveContextMenuTitleProps,
) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()
  if (state.surface === "context-menu") {
    return null
  }
  return <ActionSheetTitle {...props} />
}

export type ResponsiveContextMenuDescriptionProps = Omit<
  ActionSheetDescriptionProps,
  "surface" | "edge"
>

export function ResponsiveContextMenuDescription(
  props: ResponsiveContextMenuDescriptionProps,
) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()
  if (state.surface === "context-menu") {
    return null
  }
  return <ActionSheetDescription {...props} />
}

export type ResponsiveContextMenuFooterProps = Omit<
  ActionSheetFooterProps,
  "surface" | "edge"
>

export function ResponsiveContextMenuFooter(
  props: ResponsiveContextMenuFooterProps,
) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()
  if (state.surface === "context-menu") {
    return null
  }
  return <ActionSheetFooter {...props} />
}

export type ResponsiveContextMenuCloseProps = Omit<
  ActionSheetCloseProps,
  "surface" | "edge"
>

/**
 * Dismiss button for `ResponsiveContextMenu`:
 * - `"context-menu"`: delegates to `ActionSheetClose` (`closeAll()`, `nativeButton={false}` support).
 * - `"drawer"`: delegates to host `DrawerClose`.
 * - `"sheet"`: delegates to host `SheetClose`.
 */
export function ResponsiveContextMenuClose(
  props: ResponsiveContextMenuCloseProps,
) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()

  if (state.surface === "context-menu") {
    return (
      <ActionSheetClose
        surface="context-menu"
        data-slot="responsive-context-menu-close"
        {...props}
      />
    )
  }

  return <ActionSheetClose {...props} />
}
