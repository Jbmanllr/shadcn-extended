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

import {
  ActionSheetMenuProvider,
  createActionSheetChangeEventDetails,
  type ActionSheetPopupState,
  type ActionSheetSheetSurfaceAdapter,
} from "@/components/ui/action-sheet-core"
import { actionSheetDrawerSurface } from "@/components/ui/action-sheet-drawer-surface"
import { ContextMenu } from "@/components/ui/context-menu"
import { useSheetSurfaceGuard } from "@/hooks/use-adaptive-overlay"
import { useInputCapability } from "@/hooks/use-input-capability"
import { useCompiledResponsiveSurface } from "@/hooks/use-responsive-surface"
import type {
  HybridSheetSurfaceOptInProps,
  OverlayDrawerOptions,
  OverlaySheetOptions,
  OverlaySurfaceChangeEventDetails,
  OverlaySurfaceFinalFocus,
  OverlaySurfacePrimitiveActions,
} from "@/lib/overlay-surface-contract"
import { useIsomorphicLayoutEffect } from "@/lib/react-utils"
import {
  ResponsiveDefaultResponsiveContext,
  useResponsiveBreakpointConfig,
  useResponsiveConfig,
} from "@/lib/responsive-config-context"
import {
  compileResponsiveTable,
  resolveAdaptedSurfaceVariant,
  type Breakpoint,
  type InputCapability,
  type OverlayModalMode,
  type ResolvedSurfaceVariant,
  type ResponsiveConfig,
  type ResponsiveModalProp,
  type ResponsiveSurfaceSpec,
} from "@/lib/responsive-engine"
import { warnDevOnce } from "@/lib/runtime-primitives"

export type AdaptiveContextMenuSurface = "context-menu" | "drawer" | "sheet"

export type AdaptiveContextMenuOpenSource =
  "context-menu" | "mobile-trigger" | "adapted-context-menu"

export type AdaptiveContextMenuMobileTriggerVisibility =
  "auto" | "always" | "coarse"

export type AdaptiveContextMenuChangeEventDetails =
  | ContextMenuPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails
  | OverlaySurfaceChangeEventDetails

export type AdaptiveContextMenuActions = OverlaySurfacePrimitiveActions

export type AdaptiveContextMenuDrawerProps = OverlayDrawerOptions

export type AdaptiveContextMenuSheetProps = OverlaySheetOptions

export type AdaptiveContextMenuTransitionStatus =
  ContextMenuPrimitive.Popup.State["transitionStatus"]

export type AdaptiveContextMenuPopupState = ActionSheetPopupState

export type AdaptiveContextMenuTriggerState = {
  readonly open: boolean
}

export type AdaptiveContextMenuMobileTriggerState = {
  readonly open: boolean
  readonly disabled: boolean
}

export type AdaptiveContextMenuPositioningProps = Pick<
  ContextMenuPrimitive.Positioner.Props,
  "align" | "alignOffset" | "side" | "sideOffset"
>

export type ContextMenuHighlightEventDetails = Parameters<
  NonNullable<ContextMenuPrimitive.Root.Props["onItemHighlighted"]>
>[1]

const warnedAdaptedOrientation = /*#__PURE__*/ new Set<string>()

function isOverlayModalMode(value: unknown): value is OverlayModalMode {
  return typeof value === "boolean" || value === "trap-focus"
}

function resolveModalForSurface<S extends string>(
  modal: ResponsiveModalProp<S> | undefined,
  surface: S,
  defaultModal: OverlayModalMode,
): OverlayModalMode {
  if (modal === undefined) {
    return defaultModal
  }
  if (isOverlayModalMode(modal)) {
    return modal
  }
  return modal[surface] ?? defaultModal
}

/**
 * Stage 2 Breakpoint × Input Capability arbitration for `AdaptiveContextMenu`
 * (ADR-0003):
 * - Never downgrades a Stage 1 Drawer or Sheet.
 * - Escalates Stage 1 `"context-menu"` to `coarseSurface` (default `"drawer"`)
 *   only when `inputCapability === "coarse"`, returning a frozen singleton.
 */
function resolveContextMenuSurface(
  stage1: ResolvedSurfaceVariant<AdaptiveContextMenuSurface>,
  inputCapability: InputCapability,
  coarseSurface: ResponsiveSurfaceSpec<AdaptiveContextMenuSurface> | undefined,
  defaultEdge: ResponsiveConfig["defaultEdge"],
): ResolvedSurfaceVariant<AdaptiveContextMenuSurface> {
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
  coarseSurface: ResponsiveSurfaceSpec<AdaptiveContextMenuSurface> | undefined,
  defaultEdge: ResponsiveConfig["defaultEdge"],
): ResolvedSurfaceVariant<"drawer" | "sheet"> {
  if (coarseSurface !== undefined && coarseSurface !== "context-menu") {
    return resolveAdaptedSurfaceVariant(coarseSurface, defaultEdge)
  }
  return resolveAdaptedSurfaceVariant("drawer", defaultEdge)
}

export interface AdaptiveContextMenuConfig {
  readonly isOpenControlled: boolean
  readonly loopFocus: boolean | undefined
  readonly highlightItemOnHover: boolean
  readonly drawerProps: AdaptiveContextMenuDrawerProps | undefined
  readonly sheetProps: AdaptiveContextMenuSheetProps | undefined
}

export interface AdaptiveContextMenuInternalState {
  readonly resolved: ResolvedSurfaceVariant<AdaptiveContextMenuSurface>
  readonly surface: AdaptiveContextMenuSurface
  readonly openSource: AdaptiveContextMenuOpenSource
  readonly fallbackOpen: boolean
  readonly fallbackResolved: ResolvedSurfaceVariant<"drawer" | "sheet">
  readonly fallbackModal: OverlayModalMode
}

export const AdaptiveContextMenuOpenSourceContext =
  /*#__PURE__*/ createContext<AdaptiveContextMenuOpenSource>("context-menu")

export interface AdaptiveContextMenuInternalActions {
  readonly fallbackActionsRef: RefObject<OverlaySurfacePrimitiveActions | null>
  readonly closeAll: () => boolean | void
  readonly openFromAdaptedContextMenu: (
    nativeEvent: Event,
    triggerElement: HTMLElement,
  ) => void
  readonly openFromMobileTrigger: (
    nativeEvent: Event,
    triggerElement: HTMLElement,
  ) => void
  readonly setTriggerElement: (element: HTMLElement | null) => () => void
  readonly setMobileTriggerElement: (
    element: HTMLElement | null,
  ) => (() => void) | undefined
  readonly handleAdaptedOpenChange: (
    nextOpen: boolean,
    eventDetails: OverlaySurfaceChangeEventDetails,
  ) => void
  readonly handleFallbackOpenChangeComplete: (nextOpen: boolean) => void
  readonly notifyAdaptedItemHighlighted: (
    item: HTMLElement | undefined,
    eventDetails: ContextMenuHighlightEventDetails,
  ) => void
}

const AdaptiveContextMenuConfigContext =
  /*#__PURE__*/ createContext<AdaptiveContextMenuConfig | null>(null)

const AdaptiveContextMenuInternalStateContext =
  /*#__PURE__*/ createContext<AdaptiveContextMenuInternalState | null>(null)

const AdaptiveContextMenuInternalActionsContext =
  /*#__PURE__*/ createContext<AdaptiveContextMenuInternalActions | null>(null)

export function useAdaptiveContextMenuConfig(): AdaptiveContextMenuConfig {
  const context = use(AdaptiveContextMenuConfigContext)
  if (context === null) {
    throw new Error(
      "AdaptiveContextMenu parts must be used within AdaptiveContextMenu.",
    )
  }
  return context
}

export function useAdaptiveContextMenuInternalState(): AdaptiveContextMenuInternalState {
  const context = use(AdaptiveContextMenuInternalStateContext)
  if (context === null) {
    throw new Error(
      "AdaptiveContextMenu parts must be used within AdaptiveContextMenu.",
    )
  }
  return context
}

export function useAdaptiveContextMenuInternalActions(): AdaptiveContextMenuInternalActions {
  const context = use(AdaptiveContextMenuInternalActionsContext)
  if (context === null) {
    throw new Error(
      "AdaptiveContextMenu parts must be used within AdaptiveContextMenu.",
    )
  }
  return context
}

interface AdaptiveContextMenuBaseProps {
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: AdaptiveContextMenuChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?: RefObject<AdaptiveContextMenuActions | null> | undefined
  readonly modal?: ResponsiveModalProp<"drawer" | "sheet"> | undefined
  readonly loopFocus?: boolean | undefined
  readonly highlightItemOnHover?: boolean | undefined
  readonly orientation?: ContextMenuPrimitive.Root.Props["orientation"]
  readonly disabled?: boolean | undefined
  readonly onItemHighlighted?:
    ContextMenuPrimitive.Root.Props["onItemHighlighted"] | undefined
  readonly drawerProps?: AdaptiveContextMenuDrawerProps | undefined
  readonly children?: ReactNode | undefined
}

export type AdaptiveContextMenuProps<TBreakpoint extends string = Breakpoint> =
  AdaptiveContextMenuBaseProps &
    HybridSheetSurfaceOptInProps<
      "context-menu",
      "context-menu",
      ActionSheetSheetSurfaceAdapter,
      AdaptiveContextMenuSheetProps,
      TBreakpoint
    >

/**
 * 2-stage Breakpoint × Input Capability responsive context menu (ADR-0003,
 * ADR-0006 & ADR-0018):
 * - Stage 1 resolves `responsive` (`"context-menu" | "drawer" | "sheet"`).
 * - Stage 2 applies `coarseSurface` (default `"drawer"`) only when Stage 1
 *   resolves `"context-menu"` and `useInputCapability() === "coarse"`.
 * - Defaults to `Native + actionSheetDrawerSurface` (`0 B` Sheet, `0 B`
 *   drill-down); opt into `"sheet"` via `sheetSurface={actionSheetSheetSurface}`.
 * - Zero long-press by default; right-click works across all 3 Surfaces.
 * - Explicit `AdaptiveContextMenuMobileTrigger` opens a non-remounting
 *   Action Sheet portal when activated on `"context-menu"`.
 */
export function AdaptiveContextMenu<TBreakpoint extends string = Breakpoint>({
  responsive,
  coarseSurface,
  sheetSurface,
  open: openProp,
  defaultOpen = false,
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
}: AdaptiveContextMenuProps<TBreakpoint>) {
  const config = useResponsiveConfig()
  const breakpointConfig = useResponsiveBreakpointConfig()
  const inputCapability = useInputCapability()
  const defaultResponsive =
    responsive === undefined
      ? use(ResponsiveDefaultResponsiveContext)
      : undefined
  const allowSheet = sheetSurface !== undefined

  const compiled = compileResponsiveTable<
    AdaptiveContextMenuSurface,
    Readonly<Record<string, string>>
  >(responsive, "context-menu", {
    breakpoints: breakpointConfig.breakpoints,
    defaultEdge: config.defaultEdge,
    defaultResponsive,
    ssrBreakpoint: breakpointConfig.ssrBreakpoint,
  })
  const stage1 = useCompiledResponsiveSurface(compiled, { breakpointConfig })
  const stage2Raw = resolveContextMenuSurface(
    stage1,
    inputCapability,
    coarseSurface,
    config.defaultEdge,
  )
  const resolved = useSheetSurfaceGuard<"context-menu">(stage2Raw, {
    allowSheet,
    defaultDrawerEdge: config.defaultEdge.drawer,
    componentName: "AdaptiveContextMenu",
  })

  const rawFallbackResolved = resolveContextMenuFallbackSurface(
    coarseSurface,
    config.defaultEdge,
  )
  const fallbackResolved = useSheetSurfaceGuard<"drawer">(
    rawFallbackResolved as ResolvedSurfaceVariant<"drawer" | "sheet">,
    {
      allowSheet,
      defaultDrawerEdge: config.defaultEdge.drawer,
      componentName: "AdaptiveContextMenu",
    },
  ) as ResolvedSurfaceVariant<"drawer" | "sheet">

  const surface = resolved.surface
  const edge = "edge" in resolved ? resolved.edge : undefined
  const swipeDirection =
    "swipeDirection" in resolved ? resolved.swipeDirection : undefined

  const isControlled = openProp !== undefined
  const [uncontrolledOpen, setUncontrolledOpen] = useState<boolean>(() =>
    disabled ? false : defaultOpen,
  )
  const [prevDisabled, setPrevDisabled] = useState(disabled)
  if (prevDisabled !== disabled) {
    setPrevDisabled(disabled)
    if (disabled && !isControlled && uncontrolledOpen) {
      setUncontrolledOpen(false)
    }
  }
  const effectiveOpen = disabled
    ? false
    : isControlled
      ? openProp
      : uncontrolledOpen

  const nativeActionsRef = useRef<ContextMenuPrimitive.Root.Actions | null>(
    null,
  )
  const adaptedActionsRef = useRef<OverlaySurfacePrimitiveActions | null>(null)
  const fallbackActionsRef = useRef<OverlaySurfacePrimitiveActions | null>(null)
  const triggerElementRef = useRef<HTMLElement | null>(null)
  const mobileTriggerRef = useRef<HTMLElement | null>(null)
  const focusRestoreTargetRef = useRef<HTMLElement | null>(null)

  const latestRef = useRef<{
    surface: AdaptiveContextMenuSurface
    openSource: AdaptiveContextMenuOpenSource
    effectiveOpen: boolean
    disabled: boolean
    isControlled: boolean
    onOpenChange:
      | ((
          open: boolean,
          eventDetails: AdaptiveContextMenuChangeEventDetails,
        ) => void)
      | undefined
    onOpenChangeComplete: ((open: boolean) => void) | undefined
    onItemHighlighted:
      ContextMenuPrimitive.Root.Props["onItemHighlighted"] | undefined
  }>({
    surface: "context-menu",
    openSource: "context-menu",
    effectiveOpen: false,
    disabled,
    isControlled,
    onOpenChange: onOpenChangeProp,
    onOpenChangeComplete,
    onItemHighlighted,
  })

  // Base UI ContextMenu.Root is unconditionally modal (ADR-0003 / Base UI parity).
  const resolvedModal: OverlayModalMode =
    surface === "context-menu"
      ? true
      : resolveModalForSurface<"drawer" | "sheet">(modalProp, surface, true)
  const fallbackModal = resolveModalForSurface<"drawer" | "sheet">(
    modalProp,
    fallbackResolved.surface,
    true,
  )

  const [sourceState, setSourceState] = useState<{
    readonly source: AdaptiveContextMenuOpenSource
    readonly pendingSource: AdaptiveContextMenuOpenSource | null
    readonly lastOpen: boolean
    readonly lastSurface: AdaptiveContextMenuSurface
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
    latestRef.current.disabled = disabled
    latestRef.current.isControlled = isControlled
    latestRef.current.onOpenChange = onOpenChangeProp
    latestRef.current.onOpenChangeComplete = onOpenChangeComplete
    latestRef.current.onItemHighlighted = onItemHighlighted
  }, [
    activeOpenSource,
    disabled,
    effectiveOpen,
    isControlled,
    onItemHighlighted,
    onOpenChangeComplete,
    onOpenChangeProp,
    surface,
  ])

  const getActivePrimitiveActions =
    useCallback((): OverlaySurfacePrimitiveActions | null => {
      if (latestRef.current.surface === "context-menu") {
        return latestRef.current.openSource === "context-menu"
          ? nativeActionsRef.current
          : fallbackActionsRef.current
      }
      return adaptedActionsRef.current
    }, [])

  const applyOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: AdaptiveContextMenuChangeEventDetails,
    ): boolean => {
      if (latestRef.current.disabled && nextOpen) {
        eventDetails.cancel()
        return false
      }
      latestRef.current.onOpenChange?.(nextOpen, eventDetails)
      if (eventDetails.isCanceled) {
        return false
      }
      if (!latestRef.current.isControlled) {
        setUncontrolledOpen(nextOpen)
      }
      return true
    },
    [],
  )

  const closeOverlay = useCallback((): boolean => {
    const primitiveActions = getActivePrimitiveActions()
    if (primitiveActions !== null) {
      primitiveActions.close()
      return true
    }
    return applyOpenChange(
      false,
      createActionSheetChangeEventDetails({ reason: "none" }),
    )
  }, [applyOpenChange, getActivePrimitiveActions])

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
      if (nextOpen && latestRef.current.disabled) {
        return false
      }
      const accepted = applyOpenChange(
        nextOpen,
        createActionSheetChangeEventDetails({ reason: "none" }),
      )
      if (nextOpen && accepted) {
        focusRestoreTargetRef.current = null
        setSourceState((prev) => ({
          ...prev,
          pendingSource: "adapted-context-menu",
        }))
      }
      return accepted
    },
    [applyOpenChange],
  )

  const setTriggerElement = useCallback((element: HTMLElement | null) => {
    triggerElementRef.current = element
    return () => {
      if (triggerElementRef.current === element) {
        triggerElementRef.current = null
      }
    }
  }, [])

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

  const getTriggerElement = useCallback((): HTMLElement | null => {
    if (latestRef.current.openSource === "mobile-trigger") {
      if (
        focusRestoreTargetRef.current !== null &&
        focusRestoreTargetRef.current.isConnected
      ) {
        return focusRestoreTargetRef.current
      }
      if (
        mobileTriggerRef.current !== null &&
        mobileTriggerRef.current.isConnected
      ) {
        return mobileTriggerRef.current
      }
    }
    return triggerElementRef.current
  }, [])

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
    (userFinalFocus?: OverlaySurfaceFinalFocus): OverlaySurfaceFinalFocus => {
      if (userFinalFocus !== undefined) {
        return userFinalFocus
      }
      return defaultFinalFocus
    },
    [defaultFinalFocus],
  )

  const openFromAdaptedContextMenu = useCallback(
    (nativeEvent: Event, triggerElement: HTMLElement) => {
      if (latestRef.current.disabled) {
        return
      }
      const details = createActionSheetChangeEventDetails({
        reason: "trigger-press",
        event: nativeEvent,
        trigger: triggerElement,
      })
      if (applyOpenChange(true, details)) {
        focusRestoreTargetRef.current = null
        setSourceState((prev) => ({
          ...prev,
          pendingSource: "adapted-context-menu",
        }))
      }
    },
    [applyOpenChange],
  )

  const openFromMobileTrigger = useCallback(
    (nativeEvent: Event, triggerElement: HTMLElement) => {
      if (latestRef.current.disabled) {
        return
      }
      const details = createActionSheetChangeEventDetails({
        reason: "trigger-press",
        event: nativeEvent,
        trigger: triggerElement,
      })
      if (applyOpenChange(true, details)) {
        mobileTriggerRef.current = triggerElement
        focusRestoreTargetRef.current = triggerElement
        setSourceState((prev) => ({
          ...prev,
          pendingSource: "mobile-trigger",
        }))
      }
    },
    [applyOpenChange],
  )

  const handleNativeContextMenuOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: ContextMenuPrimitive.Root.ChangeEventDetails,
    ) => {
      if (latestRef.current.disabled && nextOpen) {
        eventDetails.cancel()
        return
      }
      const accepted = applyOpenChange(nextOpen, eventDetails)
      if (nextOpen && accepted) {
        focusRestoreTargetRef.current = null
        setSourceState((prev) => ({
          ...prev,
          pendingSource: "context-menu",
        }))
      }
    },
    [applyOpenChange],
  )

  const handleAdaptedOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: OverlaySurfaceChangeEventDetails) => {
      applyOpenChange(nextOpen, eventDetails)
    },
    [applyOpenChange],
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
        `[systheme] <AdaptiveContextMenu> ignores \`orientation="horizontal"\` on adapted/fallback Action Sheet surfaces ("drawer" / "sheet"), which always render vertical full-width rows per ADR-0006. Use \`orientation="horizontal"\` only on the native "context-menu" Surface.`,
      )
    }
  }, [adaptedHorizontalSurfaceKey])

  const resolvedHighlightItemOnHover = highlightItemOnHover ?? true

  const configValue = useMemo<AdaptiveContextMenuConfig>(
    () => ({
      isOpenControlled: isControlled,
      loopFocus,
      highlightItemOnHover: resolvedHighlightItemOnHover,
      drawerProps,
      sheetProps,
    }),
    [
      drawerProps,
      isControlled,
      loopFocus,
      resolvedHighlightItemOnHover,
      sheetProps,
    ],
  )

  const internalStateValue = useMemo<AdaptiveContextMenuInternalState>(
    () => ({
      resolved,
      surface,
      openSource: activeOpenSource,
      fallbackOpen,
      fallbackResolved,
      fallbackModal,
    }),
    [
      activeOpenSource,
      fallbackModal,
      fallbackOpen,
      fallbackResolved,
      resolved,
      surface,
    ],
  )

  const internalActionsValue = useMemo<AdaptiveContextMenuInternalActions>(
    () => ({
      fallbackActionsRef,
      closeAll: closeOverlay,
      openFromAdaptedContextMenu,
      openFromMobileTrigger,
      setTriggerElement,
      setMobileTriggerElement,
      handleAdaptedOpenChange,
      handleFallbackOpenChangeComplete,
      notifyAdaptedItemHighlighted,
    }),
    [
      closeOverlay,
      handleAdaptedOpenChange,
      handleFallbackOpenChangeComplete,
      notifyAdaptedItemHighlighted,
      openFromAdaptedContextMenu,
      openFromMobileTrigger,
      setMobileTriggerElement,
      setTriggerElement,
    ],
  )

  const nativeContextMenuOpen =
    surface === "context-menu" &&
    activeOpenSource === "context-menu" &&
    effectiveOpen

  let surfaceTree: ReactNode
  if (surface === "context-menu") {
    surfaceTree = (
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
    )
  } else if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetRoot = sheetSurface.Root
    surfaceTree = (
      <SheetRoot
        open={effectiveOpen}
        edge={edge}
        modal={resolvedModal}
        disabled={disabled}
        isOpenControlled={isControlled}
        sheetProps={sheetProps}
        onOpenChange={handleAdaptedOpenChange}
        onOpenChangeComplete={onOpenChangeComplete}
        actionsRef={adaptedActionsRef}
      >
        {children}
      </SheetRoot>
    )
  } else {
    const DrawerRoot = actionSheetDrawerSurface.Root
    surfaceTree = (
      <DrawerRoot
        open={effectiveOpen}
        edge={edge}
        modal={resolvedModal}
        swipeDirection={swipeDirection}
        disabled={disabled}
        isOpenControlled={isControlled}
        drawerProps={drawerProps}
        onOpenChange={handleAdaptedOpenChange}
        onOpenChangeComplete={onOpenChangeComplete}
        actionsRef={adaptedActionsRef}
      >
        {children}
      </DrawerRoot>
    )
  }

  return (
    <AdaptiveContextMenuConfigContext value={configValue}>
      <AdaptiveContextMenuInternalActionsContext value={internalActionsValue}>
        <AdaptiveContextMenuOpenSourceContext value={activeOpenSource}>
          <AdaptiveContextMenuInternalStateContext value={internalStateValue}>
            <ActionSheetMenuProvider
              surface={surface}
              edge={edge}
              open={effectiveOpen}
              modal={resolvedModal}
              isOpenControlled={isControlled}
              loopFocus={loopFocus}
              disabled={disabled}
              setOpen={setOpenImperative}
              closeAll={closeOverlay}
              resolveFinalFocus={resolveFinalFocus}
              getTriggerElement={getTriggerElement}
              sheetSurface={sheetSurface ?? null}
            >
              {surfaceTree}
            </ActionSheetMenuProvider>
          </AdaptiveContextMenuInternalStateContext>
        </AdaptiveContextMenuOpenSourceContext>
      </AdaptiveContextMenuInternalActionsContext>
    </AdaptiveContextMenuConfigContext>
  )
}
