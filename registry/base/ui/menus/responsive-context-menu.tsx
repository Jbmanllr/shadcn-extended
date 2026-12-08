"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
  type TouchEvent,
  type TouchEventHandler,
} from "react"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import type { ContextMenu as ContextMenuPrimitive } from "@base-ui/react/context-menu"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { mergeProps } from "@base-ui/react/merge-props"
import type {
  BaseUIEvent,
  ComponentRenderFn,
  HTMLProps,
} from "@base-ui/react/types"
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
  ResponsiveAdaptedMenuRoot,
  resolveNativeButton,
  useMenuAdaptedOpenChangeHandlers,
  useResponsiveMenuDisabled,
  type ActionSheetPopupState,
} from "@/components/ui/responsive-action-sheet"
import {
  useDrilldownController,
  type DrilldownController,
} from "@/components/ui/responsive-drilldown"
import {
  NativeMenuContentSurface,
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
  createOverlayChangeEventDetails,
  resolveDrawerSnapPoints,
  resolveSurfaceModal,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useResponsiveOverlayActions,
  useResponsiveOverlayController,
  useResponsiveOverlayOpen,
  useResponsiveOverlaySurface,
  type DrawerSnapPointsConfig,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayContextValue,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveOverlayPrimitiveActions,
  type ResponsiveSheetOptions,
  type ResponsiveShowCloseButton,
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

export type ResponsiveContextMenuTriggerState = {
  readonly open: boolean
}

export type ResponsiveContextMenuMobileTriggerState = {
  readonly open: boolean
  readonly disabled: boolean
}

const TRIGGER_OPEN_STATE_MAPPING = {
  open(value: boolean) {
    return value ? { "data-popup-open": "" } : null
  },
}

const MOBILE_TRIGGER_HIT_AREA_CLASS =
  "relative any-pointer-coarse:min-h-11 any-pointer-coarse:min-w-11 after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-x-1/2 after:-translate-y-1/2 after:content-['']"

const MOBILE_TRIGGER_STATE_CLOSED: ResponsiveContextMenuMobileTriggerState =
  Object.freeze({ open: false, disabled: false })
const MOBILE_TRIGGER_STATE_CLOSED_DISABLED: ResponsiveContextMenuMobileTriggerState =
  Object.freeze({ open: false, disabled: true })
const MOBILE_TRIGGER_STATE_OPEN: ResponsiveContextMenuMobileTriggerState =
  Object.freeze({ open: true, disabled: false })
const MOBILE_TRIGGER_STATE_OPEN_DISABLED: ResponsiveContextMenuMobileTriggerState =
  Object.freeze({ open: true, disabled: true })

function getMobileTriggerState(
  open: boolean,
  disabled: boolean,
): ResponsiveContextMenuMobileTriggerState {
  if (open) {
    return disabled
      ? MOBILE_TRIGGER_STATE_OPEN_DISABLED
      : MOBILE_TRIGGER_STATE_OPEN
  }
  return disabled
    ? MOBILE_TRIGGER_STATE_CLOSED_DISABLED
    : MOBILE_TRIGGER_STATE_CLOSED
}

const TOUCH_CONTEXT_MENU_FALLBACK_MS = 100

const warnedAdaptedOrientation = new Set<string>()
const ADAPTED_MENU_ITEM_SELECTOR =
  '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]'

type ContextMenuHighlightEventDetails = Parameters<
  NonNullable<ContextMenuPrimitive.Root.Props["onItemHighlighted"]>
>[1]

function findEnabledAdaptedMenuItem(
  container: HTMLElement | null,
  target: EventTarget | null,
): HTMLElement | null {
  if (
    container === null ||
    !(target instanceof Node) ||
    !container.contains(target)
  ) {
    return null
  }
  const targetElement =
    target instanceof Element ? target : target.parentElement
  const item = targetElement?.closest<HTMLElement>(ADAPTED_MENU_ITEM_SELECTOR)
  if (item === null || item === undefined || !container.contains(item)) {
    return null
  }
  if (
    item.hasAttribute("disabled") ||
    item.getAttribute("aria-disabled") === "true" ||
    item.hasAttribute("data-disabled")
  ) {
    return null
  }
  return item
}

function getAdaptedMenuItemLabel(item: HTMLElement): string | undefined {
  const explicit = item.getAttribute("data-label")?.trim()
  if (explicit !== undefined && explicit.length > 0) {
    return explicit
  }
  const text = item.textContent?.trim()
  return text !== undefined && text.length > 0 ? text : undefined
}

function useAdaptedHighlightBridge({
  open,
  highlightItemOnHover,
  notifyItemHighlighted,
  onFocus,
  onBlur,
  onKeyDownCapture,
  onPointerDownCapture,
  onPointerMove,
  onPointerLeave,
}: {
  readonly open: boolean
  readonly highlightItemOnHover: boolean
  readonly notifyItemHighlighted: (
    item: HTMLElement | undefined,
    details: ContextMenuHighlightEventDetails,
  ) => void
  readonly onFocus: ((event: FocusEvent<HTMLDivElement>) => void) | undefined
  readonly onBlur: ((event: FocusEvent<HTMLDivElement>) => void) | undefined
  readonly onKeyDownCapture:
    ((event: KeyboardEvent<HTMLDivElement>) => void) | undefined
  readonly onPointerDownCapture:
    ((event: PointerEvent<HTMLDivElement>) => void) | undefined
  readonly onPointerMove:
    ((event: PointerEvent<HTMLDivElement>) => void) | undefined
  readonly onPointerLeave:
    ((event: PointerEvent<HTMLDivElement>) => void) | undefined
}) {
  const lastHighlightedRef = useRef<{
    readonly item: HTMLElement | null
    readonly reason: ContextMenuHighlightEventDetails["reason"] | null
  }>({ item: null, reason: null })
  const lastKeyEventRef = useRef<globalThis.KeyboardEvent | null>(null)

  const clearHighlightOnClose = useEffectEvent(() => {
    if (lastHighlightedRef.current.item !== null) {
      lastHighlightedRef.current = { item: null, reason: null }
      notifyItemHighlighted(undefined, {
        reason: "none",
        event: new Event("close"),
        label: undefined,
      })
    }
    lastKeyEventRef.current = null
  })

  useEffect(() => {
    if (!open) {
      clearHighlightOnClose()
    }
  }, [open])

  const emitHighlight = (
    nextItem: HTMLElement | null,
    details: ContextMenuHighlightEventDetails,
  ) => {
    if (
      lastHighlightedRef.current.item === nextItem &&
      (nextItem === null ||
        lastHighlightedRef.current.reason === details.reason)
    ) {
      return
    }
    lastHighlightedRef.current = {
      item: nextItem,
      reason: nextItem === null ? null : details.reason,
    }
    notifyItemHighlighted(nextItem ?? undefined, details)
  }

  const handleKeyDownCapture = (event: KeyboardEvent<HTMLDivElement>) => {
    lastKeyEventRef.current = event.nativeEvent
    onKeyDownCapture?.(event)
  }

  const handleFocus = (event: FocusEvent<HTMLDivElement>) => {
    onFocus?.(event)
    const item = findEnabledAdaptedMenuItem(event.currentTarget, event.target)
    if (item === null) {
      return
    }
    const keyEvent = lastKeyEventRef.current
    lastKeyEventRef.current = null
    const label = getAdaptedMenuItemLabel(item)
    if (keyEvent !== null) {
      emitHighlight(item, { reason: "keyboard", event: keyEvent, label })
    } else {
      emitHighlight(item, {
        reason: "none",
        event: event.nativeEvent,
        label,
      })
    }
  }

  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    onBlur?.(event)
    const nextTarget = event.relatedTarget
    if (
      nextTarget instanceof Node &&
      event.currentTarget.contains(nextTarget)
    ) {
      return
    }
    emitHighlight(null, {
      reason: "none",
      event: event.nativeEvent,
      label: undefined,
    })
  }

  const handlePointerDownCapture = (event: PointerEvent<HTMLDivElement>) => {
    lastKeyEventRef.current = null
    onPointerDownCapture?.(event)
  }

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    lastKeyEventRef.current = null
    onPointerMove?.(event)
    if (!highlightItemOnHover || event.pointerType === "touch") {
      return
    }
    const item = findEnabledAdaptedMenuItem(event.currentTarget, event.target)
    if (item !== null) {
      emitHighlight(item, {
        reason: "pointer",
        event: event.nativeEvent,
        label: getAdaptedMenuItemLabel(item),
      })
    }
  }

  const handlePointerLeave = (event: PointerEvent<HTMLDivElement>) => {
    onPointerLeave?.(event)
    if (!highlightItemOnHover || event.pointerType === "touch") {
      return
    }
    emitHighlight(null, {
      reason: "pointer",
      event: event.nativeEvent,
      label: undefined,
    })
  }

  return {
    "data-highlight-on-hover": highlightItemOnHover ? undefined : "false",
    onKeyDownCapture: handleKeyDownCapture,
    onPointerDownCapture: handlePointerDownCapture,
    onFocus: handleFocus,
    onBlur: handleBlur,
    onPointerMove: handlePointerMove,
    onPointerLeave: handlePointerLeave,
  }
}

function isTouchOriginatedContextMenu(
  nativeEvent: globalThis.MouseEvent,
  isTouchActive: boolean,
  lastTouchEndTime: number,
): boolean {
  if ("pointerType" in nativeEvent) {
    const pointerType = (nativeEvent as globalThis.PointerEvent).pointerType
    if (pointerType === "touch") {
      return true
    }
    if (pointerType === "mouse" || pointerType === "pen") {
      return false
    }
  }
  const sourceCapabilities = (
    nativeEvent as globalThis.MouseEvent & {
      readonly sourceCapabilities?: { readonly firesTouchEvents?: boolean }
    }
  ).sourceCapabilities
  if (sourceCapabilities?.firesTouchEvents === true) {
    return true
  }
  if (isTouchActive) {
    return true
  }
  return (
    nativeEvent.button !== 2 &&
    lastTouchEndTime > 0 &&
    Date.now() - lastTouchEndTime < TOUCH_CONTEXT_MENU_FALLBACK_MS
  )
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
  coarseSurface:
    ResponsiveSurfaceSpec<ResponsiveContextMenuSurface> | undefined,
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
 * coordinates: uses `coarseSurface` if adapted (`"drawer"` / `"sheet"` spec), else `"drawer"`.
 */
function resolveContextMenuFallbackSurface(
  coarseSurface:
    ResponsiveSurfaceSpec<ResponsiveContextMenuSurface> | undefined,
  defaultEdge: ResponsiveConfig["defaultEdge"],
): ResolvedSurfaceVariant<"drawer" | "sheet"> {
  if (coarseSurface !== undefined && coarseSurface !== "context-menu") {
    return resolveAdaptedSurfaceVariant(coarseSurface, defaultEdge)
  }
  return resolveAdaptedSurfaceVariant("drawer", defaultEdge)
}

interface ResponsiveContextMenuConfig {
  readonly isOpenControlled: boolean
  readonly loopFocus: boolean | undefined
  readonly highlightItemOnHover: boolean
  readonly drawerProps: ResponsiveContextMenuDrawerProps | undefined
  readonly sheetProps: ResponsiveContextMenuSheetProps | undefined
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

const ResponsiveContextMenuOpenSourceContext =
  createContext<ResponsiveContextMenuOpenSource>("context-menu")

interface ResponsiveContextMenuInternalActions {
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
    ResponsiveSurfaceSpec<ResponsiveContextMenuSurface> | undefined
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
    surface: ResponsiveContextMenuSurface
    openSource: ResponsiveContextMenuOpenSource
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
    disabled,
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
    ResponsiveOverlayContextValue<ResponsiveContextMenuSurface>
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
        `[shadcn-extended] <ResponsiveContextMenu> ignores \`orientation="horizontal"\` on adapted/fallback Action Sheet surfaces ("drawer" / "sheet"), which always render vertical full-width rows per ADR-0006. Use \`orientation="horizontal"\` only on the native "context-menu" Surface.`,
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

  const configValue = useMemo<ResponsiveContextMenuConfig>(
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
    <ResponsiveContextMenuConfigContext value={configValue}>
      <ResponsiveContextMenuInternalActionsContext value={internalActionsValue}>
        <ResponsiveContextMenuOpenSourceContext value={activeOpenSource}>
          <ResponsiveContextMenuInternalStateContext value={internalStateValue}>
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
          </ResponsiveContextMenuInternalStateContext>
        </ResponsiveContextMenuOpenSourceContext>
      </ResponsiveContextMenuInternalActionsContext>
    </ResponsiveContextMenuConfigContext>
  )
}

export interface ResponsiveContextMenuTriggerProps extends Omit<
  ContextMenuPrimitive.Trigger.Props,
  | "className"
  | "style"
  | "render"
  | "ref"
  | "onContextMenu"
  | "onTouchStart"
  | "onTouchEnd"
  | "onTouchCancel"
> {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: ResponsiveContextMenuTriggerState) => CSSProperties | undefined)
    | undefined
  readonly onContextMenu?:
    ((event: MouseEvent<HTMLDivElement>) => void) | undefined
  readonly onTouchStart?: TouchEventHandler<HTMLDivElement> | undefined
  readonly onTouchEnd?: TouchEventHandler<HTMLDivElement> | undefined
  readonly onTouchCancel?: TouchEventHandler<HTMLDivElement> | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, ResponsiveContextMenuTriggerState>
    | undefined
}

function ResponsiveContextMenuAdaptedTrigger({
  className,
  style,
  render,
  onContextMenu,
  onTouchStart,
  onTouchEnd,
  onTouchCancel,
  ref,
  ...props
}: ResponsiveContextMenuTriggerProps) {
  const surfaceState =
    useResponsiveOverlaySurface<ResponsiveContextMenuSurface>()
  const open = useResponsiveOverlayOpen()
  const { actions } = useResponsiveOverlayActions()
  const isDisabled = useResponsiveMenuDisabled()
  const internalActions = useResponsiveContextMenuInternalActions()
  const isTouchActiveRef = useRef(false)
  const lastTouchEndTimeRef = useRef(0)

  const mergedTriggerRef = useMergedRefs(actions.setTriggerElement, ref)

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    isTouchActiveRef.current = true
    onTouchStart?.(event)
  }

  const handleTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    isTouchActiveRef.current = false
    lastTouchEndTimeRef.current = Date.now()
    onTouchEnd?.(event)
  }

  const handleTouchCancel = (event: TouchEvent<HTMLDivElement>) => {
    isTouchActiveRef.current = false
    lastTouchEndTimeRef.current = Date.now()
    onTouchCancel?.(event)
  }

  const handleAdaptedContextMenu = (event: MouseEvent<HTMLDivElement>) => {
    onContextMenu?.(event)
    if (
      event.defaultPrevented ||
      isDisabled ||
      isTouchOriginatedContextMenu(
        event.nativeEvent,
        isTouchActiveRef.current,
        lastTouchEndTimeRef.current,
      )
    ) {
      return
    }
    event.preventDefault()
    internalActions.openFromAdaptedContextMenu(
      event.nativeEvent,
      event.currentTarget,
    )
  }

  const resolvedEdge =
    surfaceState.resolved.surface === "context-menu"
      ? undefined
      : surfaceState.resolved.edge
  const triggerState: ResponsiveContextMenuTriggerState = { open }

  return useRender<ResponsiveContextMenuTriggerState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    ref: mergedTriggerRef,
    state: triggerState,
    stateAttributesMapping: TRIGGER_OPEN_STATE_MAPPING,
    props: {
      "data-slot": "context-menu-trigger",
      "data-surface": surfaceState.resolved.surface,
      "data-edge": resolvedEdge,
      className: cn("select-auto", className),
      style: typeof style === "function" ? style(triggerState) : style,
      ...props,
      onTouchStart: handleTouchStart,
      onTouchEnd: handleTouchEnd,
      onTouchCancel: handleTouchCancel,
      onContextMenu: handleAdaptedContextMenu,
    },
  })
}

export function ResponsiveContextMenuTrigger({
  className,
  style,
  render,
  onContextMenu,
  onTouchStart,
  onTouchEnd,
  onTouchCancel,
  ref,
  ...props
}: ResponsiveContextMenuTriggerProps) {
  const surfaceState =
    useResponsiveOverlaySurface<ResponsiveContextMenuSurface>()
  const { actions } = useResponsiveOverlayActions()
  const isTouchActiveRef = useRef(false)
  const lastTouchEndTimeRef = useRef(0)

  const mergedTriggerRef = useMergedRefs(actions.setTriggerElement, ref)

  if (surfaceState.resolved.surface !== "context-menu") {
    return (
      <ResponsiveContextMenuAdaptedTrigger
        ref={ref}
        className={className}
        style={style}
        render={render}
        onContextMenu={onContextMenu}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchCancel}
        {...props}
      />
    )
  }

  const nativeStyle: ContextMenuPrimitive.Trigger.Props["style"] =
    typeof style === "function"
      ? // eslint-disable-next-line shadcn/no-inline-styles -- ADR-0003: neutralize Base UI ContextMenuTrigger's hardcoded inline WebkitTouchCallout: "none" on iOS Safari.
        (triggerState) => ({
          WebkitTouchCallout: "default",
          ...style(triggerState),
        })
      : {
          // eslint-disable-next-line shadcn/no-inline-styles -- ADR-0003: neutralize Base UI ContextMenuTrigger's hardcoded inline WebkitTouchCallout: "none" on iOS Safari.
          WebkitTouchCallout: "default",
          ...style,
        }

  return (
    <ContextMenuTrigger
      ref={mergedTriggerRef}
      data-surface="context-menu"
      className={cn("select-auto", className)}
      style={nativeStyle}
      render={render}
      onTouchStart={(event) => {
        isTouchActiveRef.current = true
        onTouchStart?.(event)
        // Neutralize Base UI's 500ms touch long-press timer; mobile access uses MobileTrigger.
        event.preventBaseUIHandler()
      }}
      onTouchEnd={(event) => {
        isTouchActiveRef.current = false
        lastTouchEndTimeRef.current = Date.now()
        onTouchEnd?.(event)
      }}
      onTouchCancel={(event) => {
        isTouchActiveRef.current = false
        lastTouchEndTimeRef.current = Date.now()
        onTouchCancel?.(event)
      }}
      onContextMenu={(event) => {
        onContextMenu?.(event)
        if (
          isTouchOriginatedContextMenu(
            event.nativeEvent,
            isTouchActiveRef.current,
            lastTouchEndTimeRef.current,
          )
        ) {
          event.preventBaseUIHandler()
        }
      }}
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
    ((event: BaseUIEvent<MouseEvent<HTMLButtonElement>>) => void) | undefined
  readonly onKeyDown?:
    ((event: BaseUIEvent<KeyboardEvent<HTMLButtonElement>>) => void) | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, ResponsiveContextMenuMobileTriggerState>
    | undefined
}

/**
 * Explicit discoverable touch/keyboard Action Sheet trigger (`⋮`, `>= 44×44px`
 * coarse touch hit target, default `aria-label="Open menu"`):
 * - `visibility="auto"` (default): CSS-first `hidden any-pointer-coarse:inline-flex`
 *   on `"context-menu"` and visible `inline-flex` on adapted Drawer/Sheet
 *   Surfaces for zero SSR flash.
 * - `visibility="always"`: visible across all Surfaces and pointer types.
 * - `visibility="coarse"`: CSS-first `hidden any-pointer-coarse:inline-flex`
 *   across all Surfaces.
 * - Stamps `data-slot="context-menu-mobile-trigger"` and enforces `>= 44×44px`
 *   coarse hit area (`any-pointer-coarse:min-h-11 any-pointer-coarse:min-w-11`
 *   plus centered `::after` hit pad) on both default and custom-`render`
 *   branches while preserving compact fine-pointer sizing.
 * - Toggles closed on second click when already expanded (e.g. `modal={false}`).
 */
export function ResponsiveContextMenuMobileTrigger({
  visibility = "auto",
  disabled: disabledProp,
  nativeButton,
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
  const surfaceState =
    useResponsiveOverlaySurface<ResponsiveContextMenuSurface>()
  const open = useResponsiveOverlayOpen()
  const parentDisabled = useResponsiveMenuDisabled()
  const internalState = useResponsiveContextMenuInternalState()
  const internalActions = useResponsiveContextMenuInternalActions()

  const isDisabled = Boolean(disabledProp || parentDisabled)
  const isExpanded =
    surfaceState.surface !== "context-menu" ? open : internalState.fallbackOpen
  const isIconOnly = children === undefined && render === undefined
  const useCssCoarseOnly =
    visibility === "coarse" ||
    (visibility === "auto" && surfaceState.surface === "context-menu")

  const resolvedAriaLabel =
    ariaLabelProp !== undefined
      ? ariaLabelProp
      : isIconOnly && ariaLabelledByProp === undefined
        ? "Open menu"
        : undefined

  const mergedMobileTriggerRef = useMergedRefs<HTMLElement>(
    internalActions.setMobileTriggerElement,
    ref as Ref<HTMLElement> | undefined,
  )

  const activateMobileTrigger = (event: MouseEvent<HTMLElement>) => {
    if (isDisabled || event.defaultPrevented) {
      return
    }
    if (isExpanded) {
      internalActions.closeAll()
    } else {
      internalActions.openFromMobileTrigger(
        event.nativeEvent,
        event.currentTarget,
      )
    }
  }

  const handleDefaultButtonClick = (
    event: BaseUIEvent<MouseEvent<HTMLButtonElement>>,
  ) => {
    if (isDisabled) {
      event.preventDefault()
      return
    }
    onClick?.(event)
    if (!event.defaultPrevented && !event.baseUIHandlerPrevented) {
      activateMobileTrigger(event)
    }
  }

  const triggerState = getMobileTriggerState(isExpanded, isDisabled)
  const resolvedCustomRender = useMemo(() => {
    if (typeof render !== "function") {
      return render
    }
    return (buttonProps: HTMLProps) => render(buttonProps, triggerState)
  }, [render, triggerState])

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

  if (render !== undefined) {
    const resolvedNativeButton = resolveNativeButton(render, nativeButton)

    const internalProps: HTMLProps & Record<string, unknown> = {
      "data-slot": "context-menu-mobile-trigger",
      "data-context-menu-part": "mobile-trigger",
      "data-surface": surfaceState.surface,
      "data-visibility": visibility,
      "data-popup-open": isExpanded ? "" : undefined,
      "aria-haspopup": "dialog",
      ...(isExpanded
        ? { "aria-expanded": true as const }
        : { "aria-expanded": false as const }),
      ...(roleProp !== undefined ? { role: roleProp } : {}),
      ...(tabIndexProp !== undefined ? { tabIndex: tabIndexProp } : {}),
      ...(type !== undefined ? { type } : {}),
      ...ariaProps,
      onClick: activateMobileTrigger,
    }

    const consumerProps: HTMLProps = {
      ...(props as HTMLProps),
      ...(onClick !== undefined
        ? { onClick: onClick as HTMLProps["onClick"] }
        : {}),
      ...(onKeyDown !== undefined
        ? { onKeyDown: onKeyDown as HTMLProps["onKeyDown"] }
        : {}),
    }

    const mergedProps = mergeProps(internalProps, consumerProps)

    return (
      <ButtonPrimitive
        {...(mergedProps as ComponentProps<typeof ButtonPrimitive>)}
        ref={mergedMobileTriggerRef}
        disabled={isDisabled}
        nativeButton={resolvedNativeButton}
        render={resolvedCustomRender}
        className={cn(
          MOBILE_TRIGGER_HIT_AREA_CLASS,
          useCssCoarseOnly && "hidden any-pointer-coarse:inline-flex",
          className,
        )}
        {...customChildrenProps}
      />
    )
  }

  return (
    <Button
      ref={mergedMobileTriggerRef as Ref<HTMLButtonElement>}
      type={type ?? "button"}
      role={roleProp}
      tabIndex={tabIndexProp}
      variant="ghost"
      size={isIconOnly ? "icon" : "default"}
      disabled={isDisabled}
      data-slot="context-menu-mobile-trigger"
      data-context-menu-part="mobile-trigger"
      data-surface={surfaceState.surface}
      data-visibility={visibility}
      data-popup-open={isExpanded ? "" : undefined}
      aria-haspopup="dialog"
      aria-expanded={isExpanded}
      className={cn(MOBILE_TRIGGER_HIT_AREA_CLASS, visibilityClass, className)}
      onClick={handleDefaultButtonClick}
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
  readonly showCloseButton?:
    ResponsiveShowCloseButton<"drawer" | "sheet"> | undefined
  readonly closeIcon?: ReactNode | undefined
  readonly defaultAriaLabel?: string | undefined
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

type ResponsiveContextMenuAdaptedContentProps = Omit<
  ResponsiveContextMenuContentProps,
  keyof ResponsiveContextMenuPositioningProps
> & {
  readonly surface?: "drawer" | "sheet" | undefined
  readonly edge?: ResolvedSurfaceVariant<"drawer" | "sheet">["edge"] | undefined
  readonly openOverride?: boolean | undefined
  readonly modalOverride?: OverlayModalMode | undefined
}

function ResponsiveContextMenuAdaptedContent({
  surface,
  edge,
  openOverride,
  modalOverride,
  onFocus,
  onBlur,
  onKeyDownCapture,
  onPointerDownCapture,
  onPointerMove,
  onPointerLeave,
  children,
  ...props
}: ResponsiveContextMenuAdaptedContentProps) {
  const overlayOpen = useResponsiveOverlayOpen()
  const config = useResponsiveContextMenuConfig()
  const internalActions = useResponsiveContextMenuInternalActions()
  const resolvedOpen = openOverride ?? overlayOpen
  const highlightBridgeProps = useAdaptedHighlightBridge({
    open: resolvedOpen,
    highlightItemOnHover: config.highlightItemOnHover,
    notifyItemHighlighted: internalActions.notifyAdaptedItemHighlighted,
    onFocus,
    onBlur,
    onKeyDownCapture,
    onPointerDownCapture,
    onPointerMove,
    onPointerLeave,
  })

  return (
    <ActionSheetSurfaceContent
      surface={surface}
      edge={edge}
      open={openOverride}
      modal={modalOverride}
      componentName="ResponsiveContextMenu"
      innerDataSlot="responsive-context-menu-inner"
      bodyDataSlot="responsive-context-menu-body"
      {...props}
      {...highlightBridgeProps}
    >
      {children}
    </ActionSheetSurfaceContent>
  )
}

function ResponsiveContextMenuFallbackContent(
  props: Omit<
    ResponsiveContextMenuContentProps,
    keyof ResponsiveContextMenuPositioningProps
  >,
) {
  const config = useResponsiveContextMenuConfig()
  const parentDisabled = useResponsiveMenuDisabled()
  const internalState = useResponsiveContextMenuInternalState()
  const internalActions = useResponsiveContextMenuInternalActions()

  const fallbackSurface = internalState.fallbackResolved
  const fallbackOpen = internalState.fallbackOpen

  return (
    <ResponsiveAdaptedMenuRoot
      overlayContextValue={internalState.fallbackOverlayContextValue}
      surface={fallbackSurface.surface}
      edge={fallbackSurface.edge}
      open={fallbackOpen}
      isOpenControlled={config.isOpenControlled}
      modal={internalState.fallbackModal}
      swipeDirection={
        fallbackSurface.surface === "drawer"
          ? fallbackSurface.swipeDirection
          : undefined
      }
      loopFocus={config.loopFocus}
      disabled={parentDisabled}
      closeAll={internalActions.closeAll}
      drilldownController={internalActions.drilldownController}
      drawerProps={config.drawerProps}
      sheetProps={config.sheetProps}
      onDrawerOpenChange={internalActions.handleFallbackDrawerOpenChange}
      onSheetOpenChange={internalActions.handleFallbackSheetOpenChange}
      onOpenChangeComplete={internalActions.handleFallbackOpenChangeComplete}
      actionsRef={internalActions.fallbackActionsRef}
      snapPointsProps={internalState.fallbackSnapPointsProps}
    >
      <ResponsiveContextMenuAdaptedContent
        surface={fallbackSurface.surface}
        edge={fallbackSurface.edge}
        openOverride={fallbackOpen}
        modalOverride={internalState.fallbackModal}
        {...props}
      />
    </ResponsiveAdaptedMenuRoot>
  )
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
  showCloseButton,
  closeIcon,
  defaultAriaLabel,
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
  const surfaceState =
    useResponsiveOverlaySurface<ResponsiveContextMenuSurface>()
  const { meta } = useResponsiveOverlayActions()
  const openSource = use(ResponsiveContextMenuOpenSourceContext)

  if (
    surfaceState.surface === "context-menu" &&
    openSource === "context-menu"
  ) {
    const contextMenuAriaProps = {
      ...(ariaLabel !== undefined ? { "aria-label": ariaLabel } : {}),
      ...(ariaLabelledBy !== undefined
        ? { "aria-labelledby": ariaLabelledBy }
        : {}),
    }

    return (
      <NativeMenuContentSurface
        as={ContextMenuContent}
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
      </NativeMenuContentSurface>
    )
  }

  const ContentComponent =
    surfaceState.surface === "context-menu"
      ? ResponsiveContextMenuFallbackContent
      : ResponsiveContextMenuAdaptedContent

  return (
    <ContentComponent
      ref={ref}
      showCloseButton={showCloseButton}
      closeIcon={closeIcon}
      defaultAriaLabel={defaultAriaLabel}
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
    </ContentComponent>
  )
}

function useIsNativeContextMenu(): boolean {
  const surfaceState =
    useResponsiveOverlaySurface<ResponsiveContextMenuSurface>()
  const openSource = use(ResponsiveContextMenuOpenSourceContext)
  return (
    surfaceState.surface === "context-menu" && openSource === "context-menu"
  )
}

const contextMenuParts = createResponsiveMenuParts({
  nativeSurface: "context-menu",
  displayNamePrefix: "ResponsiveContextMenu",
  useIsNative: useIsNativeContextMenu,
  defaultSubContentAlignOffset: 4,
  nativeSubContentClassName: "shadow-lg",
  primitives: {
    Portal: ContextMenuPortal,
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

export const ResponsiveContextMenuPortal = contextMenuParts.Portal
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

export type ResponsiveContextMenuPortalProps = ComponentProps<
  typeof ResponsiveContextMenuPortal
>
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
