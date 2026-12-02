"use client"

import {
  createContext,
  use,
  useCallback,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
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
import type { Menu as MenuPrimitive } from "@base-ui/react/menu"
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
  ActionSheetSurfaceContent,
  ResponsiveMenuProvider,
  useActionSheetDrilldownController,
  useMenuAdaptedOpenChangeHandlers,
  useSafeDrilldownReset,
  type ActionSheetDrilldownController,
  type ActionSheetPopupState,
} from "@/components/ui/responsive-action-sheet"
import {
  createResponsiveMenuParts,
  type ResponsiveMenuCheckboxItemProps,
  type ResponsiveMenuCloseProps,
  type ResponsiveMenuDescriptionProps,
  type ResponsiveMenuFooterProps,
  type ResponsiveMenuGroupProps,
  type ResponsiveMenuHeaderProps,
  type ResponsiveMenuItemProps,
  type ResponsiveMenuItemState,
  type ResponsiveMenuLabelProps,
  type ResponsiveMenuRadioGroupProps,
  type ResponsiveMenuRadioItemProps,
  type ResponsiveMenuSelectableItemState,
  type ResponsiveMenuSeparatorProps,
  type ResponsiveMenuShortcutProps,
  type ResponsiveMenuSubContentProps,
  type ResponsiveMenuSubProps,
  type ResponsiveMenuSubTriggerProps,
  type ResponsiveMenuSubTriggerState,
  type ResponsiveMenuTitleProps,
} from "@/components/ui/responsive-menu-parts"
import {
  EMPTY_SNAP_POINTS_PROPS,
  ResponsiveOverlayProvider,
  createOverlayChangeEventDetails,
  hasVerticalDrawerInTable,
  isVerticalEdge,
  resolveSurfaceModal,
  resolveVerticalSnapPointsForEdge,
  toBooleanModal,
  useDrawerSnapPointsGuard,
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
import {
  resolveAdaptedSurfaceVariant,
  type Breakpoint,
  type InputCapability,
  type OverlayModalMode,
  type ResolvedSurfaceVariant,
  type ResponsiveConfig,
  type ResponsiveModalProp,
  type ResponsiveOverlayInput,
  type SurfaceEntry,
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
  return resolveAdaptedSurfaceVariant(effectiveCoarse, defaultEdge)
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
    return resolveAdaptedSurfaceVariant(coarseSurface, defaultEdge)
  }
  return resolveAdaptedSurfaceVariant("drawer", defaultEdge)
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

  const extraSnapSurfaces = useMemo(
    () => [fallbackResolved] as const,
    [fallbackResolved],
  )
  const drawerSnapPointsProps = useDrawerSnapPointsGuard(
    drawerProps,
    resolved,
    compiled,
    "ResponsiveContextMenu",
    extraSnapSurfaces,
  )

  const hasAnyVerticalDrawer =
    hasVerticalDrawerInTable(compiled) ||
    (fallbackResolved.surface === "drawer" &&
      isVerticalEdge(fallbackResolved.edge))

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

  const { handleDrawerOpenChange, handleSheetOpenChange } =
    useMenuAdaptedOpenChangeHandlers<
      DrawerPrimitive.Root.ChangeEventDetails,
      DialogPrimitive.Root.ChangeEventDetails
    >({
      disabled,
      drilldownController,
      onOpenChange: controllerOnOpenChange,
    })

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
        className={cn("w-auto", className)}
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

export type ResponsiveContextMenuGroupProps = ResponsiveMenuGroupProps
export type ResponsiveContextMenuLabelProps = ResponsiveMenuLabelProps
export type ResponsiveContextMenuItemState = ResponsiveMenuItemState
export type ResponsiveContextMenuSelectableItemState =
  ResponsiveMenuSelectableItemState
export type ResponsiveContextMenuSubTriggerState = ResponsiveMenuSubTriggerState
export type ResponsiveContextMenuItemProps = ResponsiveMenuItemProps
export type ResponsiveContextMenuCheckboxItemProps =
  ResponsiveMenuCheckboxItemProps<MenuPrimitive.CheckboxItem.ChangeEventDetails>
export type ResponsiveContextMenuRadioGroupProps =
  ResponsiveMenuRadioGroupProps<MenuPrimitive.RadioGroup.ChangeEventDetails>
export type ResponsiveContextMenuRadioItemProps = ResponsiveMenuRadioItemProps
export type ResponsiveContextMenuSeparatorProps = ResponsiveMenuSeparatorProps
export type ResponsiveContextMenuShortcutProps = ResponsiveMenuShortcutProps
export type ResponsiveContextMenuSubProps = ResponsiveMenuSubProps<
  MenuPrimitive.SubmenuRoot.ChangeEventDetails,
  MenuPrimitive.Root.Actions
>
export type ResponsiveContextMenuSubTriggerProps = ResponsiveMenuSubTriggerProps
export type ResponsiveContextMenuSubContentProps = ResponsiveMenuSubContentProps
export type ResponsiveContextMenuHeaderProps = ResponsiveMenuHeaderProps
export type ResponsiveContextMenuTitleProps = ResponsiveMenuTitleProps
export type ResponsiveContextMenuDescriptionProps =
  ResponsiveMenuDescriptionProps
export type ResponsiveContextMenuFooterProps = ResponsiveMenuFooterProps
export type ResponsiveContextMenuCloseProps = ResponsiveMenuCloseProps

const contextMenuParts = createResponsiveMenuParts<
  "context-menu",
  MenuPrimitive.CheckboxItem.ChangeEventDetails,
  MenuPrimitive.RadioGroup.ChangeEventDetails,
  MenuPrimitive.SubmenuRoot.ChangeEventDetails,
  MenuPrimitive.Root.Actions
>({
  nativeSurface: "context-menu",
  nativeCloseSlot: "responsive-context-menu-close",
  defaultSubContentAlignOffset: 4,
  nativeSubContentClassName: "shadow-lg",
  primitives: {
    Group: ContextMenuGroup,
    Label: ContextMenuLabel,
    Item: ContextMenuItem,
    CheckboxItem: ContextMenuCheckboxItem,
    RadioGroup: ContextMenuRadioGroup,
    RadioItem: ContextMenuRadioItem,
    Separator: ContextMenuSeparator,
    Shortcut: ContextMenuShortcut,
    Sub: ContextMenuSub,
    SubTrigger: ContextMenuSubTrigger,
    SubContent: ContextMenuSubContent,
  },
})

export const ResponsiveContextMenuGroup = contextMenuParts.Group
export const ResponsiveContextMenuLabel = contextMenuParts.Label
export const ResponsiveContextMenuItem = contextMenuParts.Item
export const ResponsiveContextMenuCheckboxItem = contextMenuParts.CheckboxItem
export const ResponsiveContextMenuRadioGroup = contextMenuParts.RadioGroup
export const ResponsiveContextMenuRadioItem = contextMenuParts.RadioItem
export const ResponsiveContextMenuSeparator = contextMenuParts.Separator
export const ResponsiveContextMenuShortcut = contextMenuParts.Shortcut
export const ResponsiveContextMenuSub = contextMenuParts.Sub
export const ResponsiveContextMenuSubTrigger = contextMenuParts.SubTrigger
export const ResponsiveContextMenuSubContent = contextMenuParts.SubContent
export const ResponsiveContextMenuHeader = contextMenuParts.Header
export const ResponsiveContextMenuTitle = contextMenuParts.Title
export const ResponsiveContextMenuDescription = contextMenuParts.Description
export const ResponsiveContextMenuFooter = contextMenuParts.Footer
export const ResponsiveContextMenuClose = contextMenuParts.Close
