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
  type ReactNode,
  type RefObject,
} from "react"
import type { ContextMenu as ContextMenuPrimitive } from "@base-ui/react/context-menu"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { ContextMenu } from "@/components/ui/context-menu"
import {
  ResponsiveAdaptedMenuRoot,
  useMenuAdaptedOpenChangeHandlers,
  type ActionSheetPopupState,
} from "@/components/ui/responsive-action-sheet"
import {
  useDrilldownController,
  type DrilldownController,
} from "@/components/ui/responsive-drilldown"
import {
  createOverlayChangeEventDetails,
  resolveDrawerSnapPoints,
  resolveSurfaceModal,
  useIsomorphicLayoutEffect,
  useResponsiveOverlayController,
  type DrawerSnapPointsConfig,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayContextValue,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveOverlayPrimitiveActions,
  type ResponsiveSheetOptions,
} from "@/components/ui/responsive-overlay"
import { useInputCapability } from "@/hooks/use-input-capability"
import { useResponsiveConfig } from "@/lib/responsive-config-context"
import {
  resolveAdaptedSurfaceVariant,
  warnDevOnce,
  type Breakpoint,
  type InputCapability,
  type OverlayModalMode,
  type ResolvedSurfaceVariant,
  type ResponsiveConfig,
  type ResponsiveModalProp,
  type ResponsiveOverlayInput,
  type ResponsiveSurfaceSpec,
} from "@/lib/responsive-engine"

export type SysthemeContextMenuSurface = "context-menu" | "drawer" | "sheet"

export type SysthemeContextMenuOpenSource =
  "context-menu" | "mobile-trigger" | "adapted-context-menu"

export type SysthemeContextMenuMobileTriggerVisibility =
  "auto" | "always" | "coarse"

export type SysthemeContextMenuChangeEventDetails =
  | ContextMenuPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails

export type SysthemeContextMenuActions = ResponsiveOverlayPrimitiveActions

export type SysthemeContextMenuDrawerProps = ResponsiveDrawerOptions

export type SysthemeContextMenuSheetProps = ResponsiveSheetOptions

export type SysthemeContextMenuTransitionStatus =
  ContextMenuPrimitive.Popup.State["transitionStatus"]

export type SysthemeContextMenuPopupState = ActionSheetPopupState

export type SysthemeContextMenuTriggerState = {
  readonly open: boolean
}

export type SysthemeContextMenuMobileTriggerState = {
  readonly open: boolean
  readonly disabled: boolean
}

export type SysthemeContextMenuPositioningProps = Pick<
  ContextMenuPrimitive.Positioner.Props,
  "align" | "alignOffset" | "side" | "sideOffset"
>

export type ContextMenuHighlightEventDetails = Parameters<
  NonNullable<ContextMenuPrimitive.Root.Props["onItemHighlighted"]>
>[1]

const warnedAdaptedOrientation = /*#__PURE__*/ new Set<string>()

/**
 * Stage 2 Breakpoint × Input Capability arbitration for `SysthemeContextMenu`
 * (ADR-0003):
 * - Never downgrades a Stage 1 Drawer or Sheet.
 * - Escalates Stage 1 `"context-menu"` to `coarseSurface` (default `"drawer"`)
 *   only when `inputCapability === "coarse"`, returning a frozen singleton.
 */
function resolveContextMenuSurface(
  stage1: ResolvedSurfaceVariant<SysthemeContextMenuSurface>,
  inputCapability: InputCapability,
  coarseSurface: ResponsiveSurfaceSpec<SysthemeContextMenuSurface> | undefined,
  defaultEdge: ResponsiveConfig["defaultEdge"],
): ResolvedSurfaceVariant<SysthemeContextMenuSurface> {
  if (stage1.surface !== "context-menu" || inputCapability !== "coarse") {
    return stage1
  }
  const effectiveCoarse = coarseSurface ?? "drawer"
  if (effectiveCoarse === "context-menu") {
    return stage1
  }
  return resolveAdaptedSurfaceVariant(effectiveCoarse, defaultEdge)
}

/**
 * Resolves the Action Sheet Surface used by the non-remounting fallback portal
 * when `MobileTrigger` is activated on `"context-menu"` (hybrid touch laptop or
 * `visibility="always"`) or when opened programmatically without pointer
 * coordinates: uses `coarseSurface` if adapted (`"drawer"` / `"sheet"` spec), else `"drawer"`.
 */
function resolveContextMenuFallbackSurface(
  coarseSurface: ResponsiveSurfaceSpec<SysthemeContextMenuSurface> | undefined,
  defaultEdge: ResponsiveConfig["defaultEdge"],
): ResolvedSurfaceVariant<"drawer" | "sheet"> {
  if (coarseSurface !== undefined && coarseSurface !== "context-menu") {
    return resolveAdaptedSurfaceVariant(coarseSurface, defaultEdge)
  }
  return resolveAdaptedSurfaceVariant("drawer", defaultEdge)
}

export interface SysthemeContextMenuConfig {
  readonly isOpenControlled: boolean
  readonly loopFocus: boolean | undefined
  readonly highlightItemOnHover: boolean
  readonly drawerProps: SysthemeContextMenuDrawerProps | undefined
  readonly sheetProps: SysthemeContextMenuSheetProps | undefined
}

export interface SysthemeContextMenuInternalState {
  readonly surface: SysthemeContextMenuSurface
  readonly openSource: SysthemeContextMenuOpenSource
  readonly fallbackOpen: boolean
  readonly fallbackResolved: ResolvedSurfaceVariant<"drawer" | "sheet">
  readonly fallbackModal: OverlayModalMode
  readonly fallbackOverlayContextValue: ResponsiveOverlayContextValue<SysthemeContextMenuSurface>
  readonly fallbackSnapPointsProps: DrawerSnapPointsConfig
}

export const SysthemeContextMenuOpenSourceContext =
  /*#__PURE__*/ createContext<SysthemeContextMenuOpenSource>("context-menu")

export interface SysthemeContextMenuInternalActions {
  readonly drilldownController: DrilldownController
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
  readonly setMobileTriggerElement: (
    element: HTMLElement | null,
  ) => (() => void) | undefined
  readonly handleFallbackDrawerOpenChange: (
    nextOpen: boolean,
    eventDetails: DrawerPrimitive.Root.ChangeEventDetails,
  ) => void
  readonly handleFallbackSheetOpenChange: (
    nextOpen: boolean,
    eventDetails: DialogPrimitive.Root.ChangeEventDetails,
  ) => void
  readonly handleFallbackOpenChangeComplete: (nextOpen: boolean) => void
  readonly notifyAdaptedItemHighlighted: (
    item: HTMLElement | undefined,
    eventDetails: ContextMenuHighlightEventDetails,
  ) => void
}

const SysthemeContextMenuConfigContext =
  /*#__PURE__*/ createContext<SysthemeContextMenuConfig | null>(null)

const SysthemeContextMenuInternalStateContext =
  /*#__PURE__*/ createContext<SysthemeContextMenuInternalState | null>(null)

const SysthemeContextMenuInternalActionsContext =
  /*#__PURE__*/ createContext<SysthemeContextMenuInternalActions | null>(null)

export function useSysthemeContextMenuConfig(): SysthemeContextMenuConfig {
  const context = use(SysthemeContextMenuConfigContext)
  if (context === null) {
    throw new Error(
      "SysthemeContextMenu parts must be used within SysthemeContextMenu.",
    )
  }
  return context
}

export function useSysthemeContextMenuInternalState(): SysthemeContextMenuInternalState {
  const context = use(SysthemeContextMenuInternalStateContext)
  if (context === null) {
    throw new Error(
      "SysthemeContextMenu parts must be used within SysthemeContextMenu.",
    )
  }
  return context
}

export function useSysthemeContextMenuInternalActions(): SysthemeContextMenuInternalActions {
  const context = use(SysthemeContextMenuInternalActionsContext)
  if (context === null) {
    throw new Error(
      "SysthemeContextMenu parts must be used within SysthemeContextMenu.",
    )
  }
  return context
}

export interface SysthemeContextMenuProps<
  TBreakpoint extends string = Breakpoint,
> {
  readonly responsive?:
    ResponsiveOverlayInput<"context-menu", TBreakpoint> | undefined
  readonly coarseSurface?:
    ResponsiveSurfaceSpec<SysthemeContextMenuSurface> | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: SysthemeContextMenuChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?: RefObject<SysthemeContextMenuActions | null> | undefined
  readonly modal?: ResponsiveModalProp<"drawer" | "sheet"> | undefined
  readonly loopFocus?: boolean | undefined
  /**
   * Controls pointer-hover item highlighting on both the native `"context-menu"`
   * Surface and adapted/fallback Action Sheet Surfaces (default `true`). When
   * `false`, adapted/fallback Action Sheet content marks
   * `data-highlight-on-hover="false"` and suppresses `"pointer"`
   * `onItemHighlighted` callbacks while preserving keyboard focus highlights.
   */
  readonly highlightItemOnHover?: boolean | undefined
  /**
   * Controls arrow-key roving orientation on the native `"context-menu"` Surface
   * (default `"vertical"`). Adapted/fallback Action Sheet Surfaces (`"drawer"` /
   * `"sheet"`) always render vertical full-width rows per ADR-0006 and emit a
   * dev-only contract warning when `"horizontal"` is passed on an adapted or
   * active fallback Surface.
   */
  readonly orientation?: ContextMenuPrimitive.Root.Props["orientation"]
  readonly disabled?: boolean | undefined
  /**
   * Called when an item is highlighted or cleared across both the native
   * `"context-menu"` Surface and adapted/fallback Action Sheet Surfaces
   * (`reason: "pointer" | "keyboard" | "none"`).
   */
  readonly onItemHighlighted?:
    ContextMenuPrimitive.Root.Props["onItemHighlighted"] | undefined
  readonly drawerProps?: SysthemeContextMenuDrawerProps | undefined
  readonly sheetProps?: SysthemeContextMenuSheetProps | undefined
  readonly children?: ReactNode | undefined
}

/**
 * 2-stage Breakpoint × Input Capability responsive context menu (ADR-0003 &
 * ADR-0006):
 * - Stage 1 resolves `responsive` (`"context-menu" | "drawer" | "sheet"`).
 * - Stage 2 applies `coarseSurface` (default `"drawer"`) only when Stage 1
 *   resolves `"context-menu"` and `useInputCapability() === "coarse"`.
 * - Zero long-press by default; right-click works across all 3 Surfaces.
 * - Explicit `SysthemeContextMenuMobileTrigger` opens a non-remounting
 *   Action Sheet portal when activated on `"context-menu"`.
 */
export function SysthemeContextMenu<TBreakpoint extends string = Breakpoint>({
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
}: SysthemeContextMenuProps<TBreakpoint>) {
  const config = useResponsiveConfig()
  const inputCapability = useInputCapability()
  const drilldownController = useDrilldownController()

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

  const latestRef = useRef<{
    surface: SysthemeContextMenuSurface
    openSource: SysthemeContextMenuOpenSource
    effectiveOpen: boolean
    onOpenChangeComplete: ((open: boolean) => void) | undefined
    onItemHighlighted:
      ContextMenuPrimitive.Root.Props["onItemHighlighted"] | undefined
  }>({
    surface: "context-menu",
    openSource: "context-menu",
    effectiveOpen: false,
    onOpenChangeComplete,
    onItemHighlighted,
  })

  const getActivePrimitiveActions =
    useCallback((): ResponsiveOverlayPrimitiveActions | null => {
      if (latestRef.current.surface === "context-menu") {
        return latestRef.current.openSource === "context-menu"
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
    (stage1: ResolvedSurfaceVariant<SysthemeContextMenuSurface>) =>
      resolveContextMenuSurface(
        stage1,
        inputCapability,
        coarseSurface,
        config.defaultEdge,
      ),
    [coarseSurface, config.defaultEdge, inputCapability],
  )

  const fallbackResolved = resolveContextMenuFallbackSurface(
    coarseSurface,
    config.defaultEdge,
  )
  const extraSnapSurfaces = useMemo(
    () => [fallbackResolved] as const,
    [fallbackResolved],
  )

  const controller = useResponsiveOverlayController<
    SysthemeContextMenuSurface,
    SysthemeContextMenuChangeEventDetails,
    unknown,
    TBreakpoint
  >({
    responsive,
    nativeSurface: "context-menu",
    transformResolved,
    extraSnapSurfaces,
    open: openProp,
    defaultOpen,
    onOpenChange: onOpenChangeProp,
    disabled,
    modal: modalProp,
    defaultModal: true,
    drawerSnapPoints: drawerProps,
    componentName: "SysthemeContextMenu",
    closePrimitive: closeActivePrimitive,
  })

  const {
    resolved,
    compiled,
    open: controllerOpen,
    modal: rawResolvedModal,
    snapPointsProps: drawerSnapPointsProps,
    onOpenChange: controllerOnOpenChange,
    contextValue: controllerContextValue,
  } = controller
  const {
    close: closeOverlay,
    setOpen: controllerSetOpen,
    onOpenChange: dispatchOverlayOpenChange,
  } = controllerContextValue.actions

  const surface = resolved.surface
  const edge = "edge" in resolved ? resolved.edge : undefined
  const swipeDirection =
    "swipeDirection" in resolved ? resolved.swipeDirection : undefined

  // Base UI ContextMenu.Root is unconditionally modal (ADR-0003 / Base UI parity).
  const resolvedModal: OverlayModalMode =
    surface === "context-menu" ? true : rawResolvedModal
  const fallbackModal = resolveSurfaceModal<"drawer" | "sheet">(
    modalProp,
    fallbackResolved.surface,
    true,
  )

  const { snapPointsProps: fallbackSnapPointsProps } = useMemo(
    () =>
      resolveDrawerSnapPoints(
        drawerProps,
        fallbackResolved,
        compiled,
        extraSnapSurfaces,
      ),
    [compiled, drawerProps, extraSnapSurfaces, fallbackResolved],
  )

  const effectiveOpen = disabled ? false : controllerOpen

  const [sourceState, setSourceState] = useState<{
    readonly source: SysthemeContextMenuOpenSource
    readonly pendingSource: SysthemeContextMenuOpenSource | null
    readonly lastOpen: boolean
    readonly lastSurface: SysthemeContextMenuSurface
  }>(() => ({
    source:
      surface === "context-menu" && !effectiveOpen
        ? "context-menu"
        : "adapted-context-menu",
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
      if (surface !== "context-menu") {
        nextSource =
          candidate === "context-menu" ? "adapted-context-menu" : candidate
      } else if (!effectiveOpen) {
        nextSource = "context-menu"
      } else {
        nextSource = candidate
      }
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
      // Controlled parent ignored the open request; clear pending intent without
      // spuriously mounting the fallback portal on idle "context-menu".
      nextSource =
        surface === "context-menu" ? "context-menu" : "adapted-context-menu"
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
    latestRef.current.surface = surface
    latestRef.current.openSource = activeOpenSource
    latestRef.current.effectiveOpen = effectiveOpen
    latestRef.current.onOpenChangeComplete = onOpenChangeComplete
    latestRef.current.onItemHighlighted = onItemHighlighted
  }, [
    activeOpenSource,
    effectiveOpen,
    onItemHighlighted,
    onOpenChangeComplete,
    surface,
  ])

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
    (nextOpen: boolean): boolean => {
      if (nextOpen && disabled) {
        return false
      }
      const accepted = controllerSetOpen(nextOpen) !== false
      if (nextOpen && accepted) {
        focusRestoreTargetRef.current = null
        setSourceState((prev) => ({
          ...prev,
          pendingSource: "adapted-context-menu",
        }))
      }
      return accepted
    },
    [controllerSetOpen, disabled],
  )

  const setMobileTriggerElement = useCallback(
    (element: HTMLElement | null): (() => void) | undefined => {
      if (element === null) {
        return undefined
      }
      mobileTriggerRef.current = element
      return () => {
        if (mobileTriggerRef.current === element) {
          mobileTriggerRef.current = null
        }
      }
    },
    [],
  )

  const defaultFinalFocus = useCallback((): HTMLElement | boolean => {
    if (latestRef.current.openSource === "mobile-trigger") {
      const primary = focusRestoreTargetRef.current
      if (primary !== null && primary.isConnected) {
        return primary
      }
      const fallback = mobileTriggerRef.current
      if (fallback !== null && fallback.isConnected) {
        return fallback
      }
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
      return defaultFinalFocus
    },
    [defaultFinalFocus],
  )

  const openFromAdaptedContextMenu = useCallback(
    (nativeEvent: Event, triggerElement: HTMLElement) => {
      if (disabled) {
        return
      }
      const details = createOverlayChangeEventDetails({
        reason: "trigger-press",
        event: nativeEvent,
        trigger: triggerElement,
      })
      dispatchOverlayOpenChange(true, details)
      if (!details.isCanceled) {
        focusRestoreTargetRef.current = null
        setSourceState((prev) => ({
          ...prev,
          pendingSource: "adapted-context-menu",
        }))
      }
    },
    [disabled, dispatchOverlayOpenChange],
  )

  const openFromMobileTrigger = useCallback(
    (nativeEvent: Event, triggerElement: HTMLElement) => {
      if (disabled) {
        return
      }
      const details = createOverlayChangeEventDetails({
        reason: "trigger-press",
        event: nativeEvent,
        trigger: triggerElement,
      })
      dispatchOverlayOpenChange(true, details)
      if (!details.isCanceled) {
        mobileTriggerRef.current = triggerElement
        focusRestoreTargetRef.current = triggerElement
        setSourceState((prev) => ({
          ...prev,
          pendingSource: "mobile-trigger",
        }))
      }
    },
    [disabled, dispatchOverlayOpenChange],
  )

  const handleNativeContextMenuOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: ContextMenuPrimitive.Root.ChangeEventDetails,
    ) => {
      if (disabled && nextOpen) {
        eventDetails.cancel()
        return
      }
      controllerOnOpenChange(nextOpen, eventDetails)
      if (nextOpen && !eventDetails.isCanceled) {
        focusRestoreTargetRef.current = null
        setSourceState((prev) => ({
          ...prev,
          pendingSource: "context-menu",
        }))
      }
    },
    [controllerOnOpenChange, disabled],
  )

  const handleFallbackOpenChangeComplete = useCallback((nextOpen: boolean) => {
    if (!nextOpen && !latestRef.current.effectiveOpen) {
      setSourceState((prev) =>
        prev.lastSurface === "context-menu" &&
        !prev.lastOpen &&
        prev.pendingSource === null &&
        prev.source !== "context-menu"
          ? { ...prev, source: "context-menu" }
          : prev,
      )
    }
    latestRef.current.onOpenChangeComplete?.(nextOpen)
  }, [])

  const notifyAdaptedItemHighlighted = useCallback(
    (
      item: HTMLElement | undefined,
      eventDetails: ContextMenuHighlightEventDetails,
    ) => {
      latestRef.current.onItemHighlighted?.(item, eventDetails)
    },
    [],
  )

  const { handleDrawerOpenChange, handleSheetOpenChange } =
    useMenuAdaptedOpenChangeHandlers<
      DrawerPrimitive.Root.ChangeEventDetails,
      DialogPrimitive.Root.ChangeEventDetails
    >({
      disabled,
      drilldownController,
      onOpenChange: controllerOnOpenChange,
      isOpenControlled: openProp !== undefined,
      open: effectiveOpen,
    })

  const contextActions = useMemo(
    () => ({
      ...controllerContextValue.actions,
      setOpen: setOpenImperative,
    }),
    [controllerContextValue.actions, setOpenImperative],
  )

  const contextMeta = useMemo(
    () => ({
      ...controllerContextValue.meta,
      resolveFinalFocus,
    }),
    [controllerContextValue.meta, resolveFinalFocus],
  )

  const contextValue = useMemo<
    ResponsiveOverlayContextValue<SysthemeContextMenuSurface>
  >(
    () => ({
      state: {
        ...controllerContextValue.state,
        open: effectiveOpen,
        modal: resolvedModal,
      },
      actions: contextActions,
      meta: contextMeta,
    }),
    [
      contextActions,
      contextMeta,
      controllerContextValue.state,
      effectiveOpen,
      resolvedModal,
    ],
  )

  const fallbackOpen =
    surface === "context-menu" &&
    activeOpenSource !== "context-menu" &&
    effectiveOpen

  const adaptedHorizontalSurfaceKey =
    orientation === "horizontal"
      ? surface !== "context-menu"
        ? surface
        : fallbackOpen
          ? `fallback:${fallbackResolved.surface}`
          : null
      : null

  useEffect(() => {
    if (adaptedHorizontalSurfaceKey !== null) {
      warnDevOnce(
        warnedAdaptedOrientation,
        adaptedHorizontalSurfaceKey,
        `[systheme] <SysthemeContextMenu> ignores \`orientation="horizontal"\` on adapted/fallback Action Sheet surfaces ("drawer" / "sheet"), which always render vertical full-width rows per ADR-0006. Use \`orientation="horizontal"\` only on the native "context-menu" Surface.`,
      )
    }
  }, [adaptedHorizontalSurfaceKey])

  const fallbackMeta = useMemo(
    () => ({
      ...controllerContextValue.meta,
      triggerRef: mobileTriggerRef,
      resolveFinalFocus,
    }),
    [controllerContextValue.meta, resolveFinalFocus],
  )

  const fallbackOverlayContextValue = useMemo<
    ResponsiveOverlayContextValue<SysthemeContextMenuSurface>
  >(
    () => ({
      state: {
        ...controllerContextValue.state,
        resolved: fallbackResolved,
        surface: fallbackResolved.surface,
        open: fallbackOpen,
        modal: fallbackModal,
      },
      actions: contextActions,
      meta: fallbackMeta,
    }),
    [
      contextActions,
      controllerContextValue.state,
      fallbackMeta,
      fallbackModal,
      fallbackOpen,
      fallbackResolved,
    ],
  )

  const isOpenControlled = openProp !== undefined
  const resolvedHighlightItemOnHover = highlightItemOnHover ?? true

  const configValue = useMemo<SysthemeContextMenuConfig>(
    () => ({
      isOpenControlled,
      loopFocus,
      highlightItemOnHover: resolvedHighlightItemOnHover,
      drawerProps,
      sheetProps,
    }),
    [
      drawerProps,
      isOpenControlled,
      loopFocus,
      resolvedHighlightItemOnHover,
      sheetProps,
    ],
  )

  const internalStateValue = useMemo<SysthemeContextMenuInternalState>(
    () => ({
      surface,
      openSource: activeOpenSource,
      fallbackOpen,
      fallbackResolved,
      fallbackModal,
      fallbackOverlayContextValue,
      fallbackSnapPointsProps,
    }),
    [
      activeOpenSource,
      fallbackModal,
      fallbackOpen,
      fallbackOverlayContextValue,
      fallbackResolved,
      fallbackSnapPointsProps,
      surface,
    ],
  )

  const internalActionsValue = useMemo<SysthemeContextMenuInternalActions>(
    () => ({
      drilldownController,
      fallbackActionsRef,
      closeAll: closeOverlay,
      openFromAdaptedContextMenu,
      openFromMobileTrigger,
      setMobileTriggerElement,
      handleFallbackDrawerOpenChange: handleDrawerOpenChange,
      handleFallbackSheetOpenChange: handleSheetOpenChange,
      handleFallbackOpenChangeComplete,
      notifyAdaptedItemHighlighted,
    }),
    [
      closeOverlay,
      drilldownController,
      handleDrawerOpenChange,
      handleFallbackOpenChangeComplete,
      handleSheetOpenChange,
      notifyAdaptedItemHighlighted,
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
    <SysthemeContextMenuConfigContext value={configValue}>
      <SysthemeContextMenuInternalActionsContext value={internalActionsValue}>
        <SysthemeContextMenuOpenSourceContext value={activeOpenSource}>
          <SysthemeContextMenuInternalStateContext value={internalStateValue}>
            <ResponsiveAdaptedMenuRoot
              overlayContextValue={contextValue}
              surface={surface}
              edge={edge}
              open={effectiveOpen}
              isOpenControlled={isOpenControlled}
              modal={resolvedModal}
              swipeDirection={swipeDirection}
              loopFocus={loopFocus}
              disabled={disabled}
              closeAll={closeOverlay}
              drilldownController={drilldownController}
              drawerProps={drawerProps}
              sheetProps={sheetProps}
              onDrawerOpenChange={handleDrawerOpenChange}
              onSheetOpenChange={handleSheetOpenChange}
              onOpenChangeComplete={onOpenChangeComplete}
              actionsRef={adaptedActionsRef}
              snapPointsProps={drawerSnapPointsProps}
            >
              {surface === "context-menu" ? (
                <ContextMenu
                  open={nativeContextMenuOpen}
                  onOpenChange={handleNativeContextMenuOpenChange}
                  onOpenChangeComplete={onOpenChangeComplete}
                  actionsRef={nativeActionsRef}
                  loopFocus={loopFocus}
                  highlightItemOnHover={highlightItemOnHover}
                  orientation={orientation}
                  disabled={disabled}
                  onItemHighlighted={onItemHighlighted}
                >
                  {children}
                </ContextMenu>
              ) : (
                children
              )}
            </ResponsiveAdaptedMenuRoot>
          </SysthemeContextMenuInternalStateContext>
        </SysthemeContextMenuOpenSourceContext>
      </SysthemeContextMenuInternalActionsContext>
    </SysthemeContextMenuConfigContext>
  )
}
