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
  type KeyboardEvent,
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
import {
  ActionSheetSurfaceContent,
  isEditableElement,
  resolveActionSheetButtonRenderProps,
  ResponsiveMenuProvider,
  useActionSheetDrilldownController,
  useMenuAdaptedOpenChangeHandlers,
  type ActionSheetDrilldownController,
  type ActionSheetPopupState,
} from "@/components/ui/responsive-action-sheet"
import {
  createResponsiveMenuParts,
  type ResponsiveMenuCloseProps,
  type ResponsiveMenuDescriptionProps,
  type ResponsiveMenuFooterProps,
  type ResponsiveMenuHeaderProps,
  type ResponsiveMenuItemState,
  type ResponsiveMenuSelectableItemState,
  type ResponsiveMenuSubContentState,
  type ResponsiveMenuSubTriggerState,
  type ResponsiveMenuTitleProps,
} from "@/components/ui/responsive-menu-parts"
import {
  ResponsiveAdaptedOverlayRoot,
  ResponsiveOverlayProvider,
  createOverlayChangeEventDetails,
  resolveDrawerSnapPoints,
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
import { useInputCapability } from "@/hooks/use-input-capability"
import { useResponsiveConfig } from "@/lib/responsive-config-context"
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

export type ResponsiveContextMenuActions = ResponsiveOverlayPrimitiveActions

export type ResponsiveContextMenuDrawerProps = ResponsiveDrawerOptions

export type ResponsiveContextMenuSheetProps = ResponsiveSheetOptions

export type ResponsiveContextMenuTransitionStatus =
  ContextMenuPrimitive.Popup.State["transitionStatus"]

export type ResponsiveContextMenuPopupState = ActionSheetPopupState

export interface ResponsiveContextMenuTriggerState {
  readonly open: boolean
}

export type ResponsiveContextMenuMobileTriggerState = {
  readonly open: boolean
  readonly disabled: boolean
}

const MOBILE_TRIGGER_STATE_MAPPING = {
  open(value: boolean) {
    return value ? { "data-popup-open": "" } : null
  },
  disabled(value: boolean) {
    return value ? { "data-disabled": "" } : null
  },
}

export type ResponsiveContextMenuPositioningProps = Pick<
  ContextMenuPrimitive.Positioner.Props,
  "align" | "alignOffset" | "side" | "sideOffset"
>

const MORE_VERTICAL_ICON = <MoreVerticalIcon aria-hidden="true" />

/**
 * Stage 2 Breakpoint × Input Capability arbitration for `ResponsiveContextMenu`
 * (ADR-0003):
 * - Never downgrades a Stage 1 Drawer or Sheet.
 * - Escalates Stage 1 `"context-menu"` to `coarseSurface` (default `"drawer"`)
 *   only when `inputCapability === "coarse"`, returning a frozen singleton.
 */
function resolveContextMenuSurface(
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
function resolveContextMenuFallbackSurface(
  coarseSurface: SurfaceEntry<ResponsiveContextMenuSurface> | undefined,
  defaultEdge: ResponsiveConfig["defaultEdge"],
): ResolvedSurfaceVariant<"drawer" | "sheet"> {
  if (coarseSurface !== undefined && coarseSurface !== "context-menu") {
    return resolveAdaptedSurfaceVariant(coarseSurface, defaultEdge)
  }
  return resolveAdaptedSurfaceVariant("drawer", defaultEdge)
}

interface ResponsiveContextMenuConfig {
  readonly disabled: boolean
  readonly loopFocus: boolean | undefined
  readonly drawerProps: ResponsiveContextMenuDrawerProps | undefined
  readonly sheetProps: ResponsiveContextMenuSheetProps | undefined
  readonly onOpenChangeComplete: ((open: boolean) => void) | undefined
}

interface ResponsiveContextMenuInternalState {
  readonly surface: ResponsiveContextMenuSurface
  readonly openSource: ResponsiveContextMenuOpenSource
  readonly fallbackOpen: boolean
  readonly fallbackResolved: ResolvedSurfaceVariant<"drawer" | "sheet">
  readonly fallbackModal: OverlayModalMode
  readonly fallbackOverlayContextValue: ResponsiveOverlayContextValue<ResponsiveContextMenuSurface>
  readonly fallbackSnapPointsProps: DrawerSnapPointsConfig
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
}

const ResponsiveContextMenuConfigContext =
  createContext<ResponsiveContextMenuConfig | null>(null)

const ResponsiveContextMenuInternalStateContext =
  createContext<ResponsiveContextMenuInternalState | null>(null)

const ResponsiveContextMenuInternalActionsContext =
  createContext<ResponsiveContextMenuInternalActions | null>(null)

function useResponsiveContextMenuConfig(): ResponsiveContextMenuConfig {
  const context = use(ResponsiveContextMenuConfigContext)
  if (context === null) {
    throw new Error(
      "ResponsiveContextMenu parts must be used within ResponsiveContextMenu.",
    )
  }
  return context
}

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
  readonly closeParentOnEsc?:
    ContextMenuPrimitive.Root.Props["closeParentOnEsc"] | undefined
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
  closeParentOnEsc,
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
  const openSourceRef = useRef<ResponsiveContextMenuOpenSource>("context-menu")
  const effectiveOpenRef = useRef<boolean>(false)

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

  const fallbackResolved = resolveContextMenuFallbackSurface(
    coarseSurface,
    config.defaultEdge,
  )
  const extraSnapSurfaces = useMemo(
    () => [fallbackResolved] as const,
    [fallbackResolved],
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
    extraSnapSurfaces,
    open: openProp,
    defaultOpen,
    onOpenChange: onOpenChangeProp,
    modal: modalProp,
    defaultModal: true,
    drawerSnapPoints: drawerProps,
    componentName: "ResponsiveContextMenu",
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

  const resolvedModal: OverlayModalMode =
    surface === "context-menu"
      ? toBooleanModal(rawResolvedModal)
      : rawResolvedModal
  const fallbackModal = resolveSurfaceModal<ResponsiveContextMenuSurface>(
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
    readonly source: ResponsiveContextMenuOpenSource
    readonly pendingSource: ResponsiveContextMenuOpenSource | null
    readonly lastOpen: boolean
    readonly lastSurface: ResponsiveContextMenuSurface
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
    surfaceRef.current = surface
    openSourceRef.current = activeOpenSource
    effectiveOpenRef.current = effectiveOpen
  }, [activeOpenSource, effectiveOpen, surface])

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
    if (openSourceRef.current === "mobile-trigger") {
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

  const handleNativeContextMenuOpenChangeComplete = useCallback(
    (nextOpen: boolean) => {
      onOpenChangeComplete?.(nextOpen)
    },
    [onOpenChangeComplete],
  )

  const handleFallbackOpenChangeComplete = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen && !effectiveOpenRef.current) {
        setSourceState((prev) =>
          prev.lastSurface === "context-menu" &&
          !prev.lastOpen &&
          prev.pendingSource === null &&
          prev.source !== "context-menu"
            ? { ...prev, source: "context-menu" }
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
        ...controllerContextValue.state,
        open: effectiveOpen,
        modal: resolvedModal,
      },
      actions: {
        ...controllerContextValue.actions,
        setOpen: setOpenImperative,
      },
      meta: {
        ...controllerContextValue.meta,
        resolveFinalFocus,
      },
    }),
    [
      controllerContextValue.actions,
      controllerContextValue.meta,
      controllerContextValue.state,
      effectiveOpen,
      resolveFinalFocus,
      resolvedModal,
      setOpenImperative,
    ],
  )

  const fallbackOpen =
    surface === "context-menu" &&
    activeOpenSource !== "context-menu" &&
    effectiveOpen

  const fallbackOverlayContextValue = useMemo<
    ResponsiveOverlayContextValue<ResponsiveContextMenuSurface>
  >(
    () => ({
      state: {
        ...controllerContextValue.state,
        resolved: fallbackResolved,
        surface: fallbackResolved.surface,
        open: fallbackOpen,
        modal: fallbackModal,
      },
      actions: {
        ...controllerContextValue.actions,
        setOpen: setOpenImperative,
      },
      meta: {
        ...controllerContextValue.meta,
        triggerRef: mobileTriggerRef,
        resolveFinalFocus,
      },
    }),
    [
      controllerContextValue.actions,
      controllerContextValue.meta,
      controllerContextValue.state,
      fallbackModal,
      fallbackOpen,
      fallbackResolved,
      resolveFinalFocus,
      setOpenImperative,
    ],
  )

  const configValue = useMemo<ResponsiveContextMenuConfig>(
    () => ({
      disabled,
      loopFocus,
      drawerProps,
      sheetProps,
      onOpenChangeComplete,
    }),
    [disabled, drawerProps, loopFocus, onOpenChangeComplete, sheetProps],
  )

  const internalStateValue = useMemo<ResponsiveContextMenuInternalState>(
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

  const internalActionsValue = useMemo<ResponsiveContextMenuInternalActions>(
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
    }),
    [
      closeOverlay,
      drilldownController,
      handleDrawerOpenChange,
      handleFallbackOpenChangeComplete,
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
    <ResponsiveContextMenuConfigContext value={configValue}>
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
                  onOpenChangeComplete={
                    handleNativeContextMenuOpenChangeComplete
                  }
                  actionsRef={nativeActionsRef}
                  loopFocus={loopFocus}
                  highlightItemOnHover={highlightItemOnHover}
                  orientation={orientation}
                  disabled={disabled}
                  closeParentOnEsc={closeParentOnEsc}
                  onItemHighlighted={onItemHighlighted}
                >
                  {children}
                </ContextMenu>
              ) : (
                <ResponsiveAdaptedOverlayRoot
                  surface={surface}
                  open={effectiveOpen}
                  modal={resolvedModal}
                  swipeDirection={swipeDirection}
                  showSwipeHandle={drawerProps?.showSwipeHandle}
                  drawerDisablePointerDismissal={
                    drawerProps?.disablePointerDismissal
                  }
                  sheetDisablePointerDismissal={
                    sheetProps?.disablePointerDismissal
                  }
                  onDrawerOpenChange={handleDrawerOpenChange}
                  onSheetOpenChange={handleSheetOpenChange}
                  onOpenChangeComplete={onOpenChangeComplete}
                  actionsRef={adaptedActionsRef}
                  snapPointsProps={drawerSnapPointsProps}
                >
                  {children}
                </ResponsiveAdaptedOverlayRoot>
              )}
            </ResponsiveMenuProvider>
          </ResponsiveOverlayProvider>
        </ResponsiveContextMenuInternalStateContext>
      </ResponsiveContextMenuInternalActionsContext>
    </ResponsiveContextMenuConfigContext>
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
  const config = useResponsiveContextMenuConfig()
  const internalActions = useResponsiveContextMenuInternalActions()

  const mergedTriggerRef = useMergedRefs(actions.setTriggerElement, ref)

  const handleAdaptedContextMenu = (event: MouseEvent<HTMLDivElement>) => {
    onContextMenu?.(event)
    if (event.defaultPrevented || config.disabled) {
      return
    }
    event.preventDefault()
    internalActions.openFromAdaptedContextMenu(
      event.nativeEvent,
      event.currentTarget,
    )
  }

  const resolvedEdge =
    state.resolved.surface === "context-menu" ? undefined : state.resolved.edge

  const adaptedElement = useRender({
    enabled: state.resolved.surface !== "context-menu",
    defaultTagName: "div",
    render,
    ref: mergedTriggerRef,
    state: { open: state.open },
    props: {
      "data-slot": "context-menu-trigger",
      "data-surface": state.resolved.surface,
      "data-edge": resolvedEdge,
      "data-popup-open": state.open ? "" : undefined,
      className: cn("select-auto", className),
      style,
      ...props,
      onTouchStart,
      onContextMenu: handleAdaptedContextMenu,
    },
  })

  if (state.resolved.surface !== "context-menu") {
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
        // Neutralize Base UI's 500ms touch long-press timer; mobile access uses MobileTrigger.
        event.preventBaseUIHandler()
      }}
      onContextMenu={onContextMenu}
      {...props}
    />
  )
}

export interface ResponsiveContextMenuMobileTriggerProps extends Omit<
  ComponentProps<"button">,
  "className" | "onClick" | "onKeyDown" | "ref"
> {
  readonly ref?: Ref<HTMLButtonElement> | undefined
  readonly visibility?: ResponsiveContextMenuMobileTriggerVisibility | undefined
  readonly nativeButton?: boolean | undefined
  readonly className?: string | undefined
  readonly onClick?:
    ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
  readonly onKeyDown?:
    ((event: KeyboardEvent<HTMLButtonElement>) => void) | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, ResponsiveContextMenuMobileTriggerState>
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
  nativeButton = true,
  type,
  role: roleProp,
  tabIndex: tabIndexProp,
  className,
  children,
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  onClick,
  onKeyDown,
  render,
  ref,
  ...props
}: ResponsiveContextMenuMobileTriggerProps) {
  const { state } = useResponsiveOverlay<ResponsiveContextMenuSurface>()
  const config = useResponsiveContextMenuConfig()
  const internalState = useResponsiveContextMenuInternalState()
  const internalActions = useResponsiveContextMenuInternalActions()

  const isDisabled = Boolean(disabledProp || config.disabled)
  const isExpanded =
    state.surface !== "context-menu" ? state.open : internalState.fallbackOpen
  const isIconOnly = children === undefined && render === undefined
  const useCssCoarseOnly =
    visibility === "coarse" ||
    (visibility === "auto" && state.surface === "context-menu")

  const resolvedAriaLabel =
    ariaLabelProp !== undefined
      ? ariaLabelProp
      : isIconOnly && ariaLabelledByProp === undefined
        ? "Open menu"
        : undefined

  const mergedMobileTriggerRef = useMergedRefs(
    internalActions.setMobileTriggerElement,
    ref,
  )

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (isDisabled) {
      event.preventDefault()
      return
    }
    onClick?.(event)
    if (!event.defaultPrevented) {
      if (isExpanded) {
        internalActions.closeAll()
      } else {
        internalActions.openFromMobileTrigger(
          event.nativeEvent,
          event.currentTarget,
        )
      }
    }
  }

  const handleCustomKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    onKeyDown?.(event)
    if (
      event.defaultPrevented ||
      nativeButton ||
      !(event.target instanceof Node) ||
      !event.currentTarget.contains(event.target) ||
      isEditableElement(event.target)
    ) {
      return
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault()
      if (!isDisabled) {
        event.currentTarget.click()
      }
    }
  }

  const defaultContent = isIconOnly ? MORE_VERTICAL_ICON : children
  const customChildrenProps = children !== undefined ? { children } : {}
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

  const { render: resolvedCustomRender, defaultButtonProps } =
    resolveActionSheetButtonRenderProps<ResponsiveContextMenuMobileTriggerState>(
      render,
      nativeButton,
      type,
      isDisabled,
    )

  const nonNativeProps = nativeButton
    ? {
        ...(roleProp !== undefined ? { role: roleProp } : {}),
        ...(tabIndexProp !== undefined ? { tabIndex: tabIndexProp } : {}),
        ...(isDisabled ? { disabled: true } : {}),
      }
    : {
        role: roleProp ?? "button",
        tabIndex: tabIndexProp ?? (isDisabled ? -1 : 0),
        ...(isDisabled ? { "aria-disabled": "true" as const } : {}),
      }

  const customRendered = useRender<
    ResponsiveContextMenuMobileTriggerState,
    HTMLElement,
    boolean
  >({
    enabled: render !== undefined,
    defaultTagName: "button",
    render: resolvedCustomRender,
    ref: mergedMobileTriggerRef as Ref<HTMLElement>,
    state: { open: isExpanded, disabled: isDisabled },
    stateAttributesMapping: MOBILE_TRIGGER_STATE_MAPPING,
    props: {
      "data-context-menu-part": "mobile-trigger",
      "data-surface": state.surface,
      "data-visibility": visibility,
      "aria-haspopup": "dialog",
      "aria-expanded": isExpanded,
      ...defaultButtonProps,
      ...nonNativeProps,
      className: cn("min-h-11 min-w-11", visibilityClass, className),
      ...ariaProps,
      ...props,
      onClick: handleClick,
      onKeyDown: handleCustomKeyDown,
      ...customChildrenProps,
    },
  })

  if (render !== undefined) {
    return customRendered
  }

  return (
    <Button
      ref={mergedMobileTriggerRef}
      type={type ?? "button"}
      role={roleProp}
      tabIndex={tabIndexProp}
      variant="ghost"
      size={isIconOnly ? "icon" : "default"}
      disabled={isDisabled}
      data-context-menu-part="mobile-trigger"
      data-surface={state.surface}
      data-visibility={visibility}
      data-popup-open={isExpanded ? "" : undefined}
      data-disabled={isDisabled ? "" : undefined}
      aria-haspopup="dialog"
      aria-expanded={isExpanded}
      className={cn(
        isIconOnly ? "size-11" : "min-h-11 min-w-11",
        visibilityClass,
        className,
      )}
      onClick={handleClick}
      onKeyDown={onKeyDown}
      {...ariaProps}
      {...props}
    >
      {defaultContent}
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
  const config = useResponsiveContextMenuConfig()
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

  const renderActionSheetContent = (overrides?: {
    readonly surface?: "drawer" | "sheet"
    readonly edge?: "bottom" | "top" | "left" | "right"
    readonly open?: boolean
    readonly modal?: OverlayModalMode
  }) => (
    <ActionSheetSurfaceContent
      ref={ref}
      surface={overrides?.surface}
      edge={overrides?.edge}
      open={overrides?.open}
      modal={overrides?.modal}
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

  // Non-remounting fallback Action Sheet portal when activated via MobileTrigger
  // or programmatically while on the "context-menu" Native Surface.
  if (state.surface === "context-menu") {
    const fallbackSurface = internalState.fallbackResolved
    const fallbackOpen = internalState.fallbackOpen

    return (
      <ResponsiveAdaptedOverlayRoot
        surface={fallbackSurface.surface}
        open={fallbackOpen}
        modal={internalState.fallbackModal}
        swipeDirection={
          fallbackSurface.surface === "drawer"
            ? fallbackSurface.swipeDirection
            : undefined
        }
        showSwipeHandle={config.drawerProps?.showSwipeHandle}
        drawerDisablePointerDismissal={
          config.drawerProps?.disablePointerDismissal
        }
        sheetDisablePointerDismissal={
          config.sheetProps?.disablePointerDismissal
        }
        onDrawerOpenChange={internalActions.handleFallbackDrawerOpenChange}
        onSheetOpenChange={internalActions.handleFallbackSheetOpenChange}
        onOpenChangeComplete={internalActions.handleFallbackOpenChangeComplete}
        actionsRef={internalActions.fallbackActionsRef}
        snapPointsProps={internalState.fallbackSnapPointsProps}
      >
        <ResponsiveOverlayProvider
          value={internalState.fallbackOverlayContextValue}
        >
          <ResponsiveMenuProvider
            surface={fallbackSurface.surface}
            edge={fallbackSurface.edge}
            open={fallbackOpen}
            loopFocus={config.loopFocus}
            closeAll={internalActions.closeAll}
            drilldownController={internalActions.drilldownController}
          >
            {renderActionSheetContent({
              surface: fallbackSurface.surface,
              edge: fallbackSurface.edge,
              open: fallbackOpen,
              modal: internalState.fallbackModal,
            })}
          </ResponsiveMenuProvider>
        </ResponsiveOverlayProvider>
      </ResponsiveAdaptedOverlayRoot>
    )
  }

  return renderActionSheetContent()
}

const contextMenuParts = createResponsiveMenuParts({
  nativeSurface: "context-menu",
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

export type ResponsiveContextMenuGroupProps = ComponentProps<
  typeof ResponsiveContextMenuGroup
>
export type ResponsiveContextMenuLabelProps = ComponentProps<
  typeof ResponsiveContextMenuLabel
>
export type ResponsiveContextMenuItemState = ResponsiveMenuItemState
export type ResponsiveContextMenuSelectableItemState =
  ResponsiveMenuSelectableItemState
export type ResponsiveContextMenuSubTriggerState = ResponsiveMenuSubTriggerState
export type ResponsiveContextMenuSubContentState = ResponsiveMenuSubContentState
export type ResponsiveContextMenuItemProps = ComponentProps<
  typeof ResponsiveContextMenuItem
>
export type ResponsiveContextMenuCheckboxItemProps = ComponentProps<
  typeof ResponsiveContextMenuCheckboxItem
>
export type ResponsiveContextMenuRadioGroupProps = ComponentProps<
  typeof ResponsiveContextMenuRadioGroup
>
export type ResponsiveContextMenuRadioItemProps = ComponentProps<
  typeof ResponsiveContextMenuRadioItem
>
export type ResponsiveContextMenuSeparatorProps = ComponentProps<
  typeof ResponsiveContextMenuSeparator
>
export type ResponsiveContextMenuShortcutProps = ComponentProps<
  typeof ResponsiveContextMenuShortcut
>
export type ResponsiveContextMenuSubProps = ComponentProps<
  typeof ResponsiveContextMenuSub
>
export type ResponsiveContextMenuSubTriggerProps = ComponentProps<
  typeof ResponsiveContextMenuSubTrigger
>
export type ResponsiveContextMenuSubContentProps = ComponentProps<
  typeof ResponsiveContextMenuSubContent
>
export type ResponsiveContextMenuHeaderProps = ResponsiveMenuHeaderProps
export type ResponsiveContextMenuTitleProps = ResponsiveMenuTitleProps
export type ResponsiveContextMenuDescriptionProps =
  ResponsiveMenuDescriptionProps
export type ResponsiveContextMenuFooterProps = ResponsiveMenuFooterProps
export type ResponsiveContextMenuCloseProps = ResponsiveMenuCloseProps
