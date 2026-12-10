"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import type { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import type { PreviewCard as PreviewCardPrimitive } from "@base-ui/react/preview-card"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"

import {
  DrawerSurfaceBody,
  DrawerSurfaceClose,
  DrawerSurfaceContent,
  DrawerSurfaceDescription,
  DrawerSurfaceFooter,
  DrawerSurfaceHeader,
  DrawerSurfaceRoot,
  DrawerSurfaceTitle,
} from "@/components/ui/drawer-surface"
import { HoverCard, HoverCardContent } from "@/components/ui/hover-card"
import {
  PopoverSurfaceBody,
  PopoverSurfaceClose,
  PopoverSurfaceContent,
  PopoverSurfaceDescription,
  PopoverSurfaceHeader,
  PopoverSurfaceRoot,
  PopoverSurfaceTitle,
} from "@/components/ui/popover-surface"
import {
  createInlineTriggerStore,
  getDrawerPrimitiveHandle,
  getEmptyInlineTriggerIds,
  getEmptySurfaceSnapshot,
  getPopoverPrimitiveHandle,
  getPreviewCardPrimitiveHandle,
  getSheetPrimitiveHandle,
  HoverCardAdaptedTrigger,
  HoverCardNativeTrigger,
  isAnchorRenderElement,
  isDisabledTriggerElement,
  resolveAnchoredTriggerId,
  type HoverCardRootKind,
  type AdaptiveHoverCardHandleLike,
  type AdaptiveHoverCardHoverProps,
  type AdaptiveHoverCardTriggerProps,
  type AdaptiveHoverCardTriggerState,
} from "@/components/ui/adaptive-hover-card-trigger"
import {
  useAdaptiveOverlay,
  useHandleSheetSurface,
  useSheetSurfaceGuard,
  useSyncHandleSheetSurface,
  type AdaptiveOverlayChangeEventDetails,
  type UseAdaptiveOverlayResult,
} from "@/hooks/use-adaptive-overlay"
import {
  useInputCapability,
  type InputCapability,
} from "@/hooks/use-input-capability"
import { useCompiledResponsiveSurface } from "@/hooks/use-responsive-surface"
import {
  isVerticalEdge,
  resolveEmptyStateClassName,
  resolveOverlayChildren,
  resolveOverlayFinalFocusTarget,
  resolveOverlayShowCloseButton,
  type HybridSheetSurfaceOptInProps,
  type OverlayDrawerOptions,
  type OverlayDrawerSnapPointsConfig,
  type OverlaySheetOptions,
  type OverlaySheetSurfaceAdapter,
  type OverlayShowCloseButton,
  type OverlaySurfaceChangeEventDetails,
  type OverlaySurfaceFinalFocus,
  type OverlaySurfacePayloadRenderFn,
  type OverlaySurfacePrimitiveActions,
  type OverlaySurfaceRenderProp,
} from "@/lib/overlay-surface-contract"
import {
  scheduleDoubleAnimationFrame,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useSlotRegistrationStore,
  type SlotRegistrationStore,
} from "@/lib/react-utils"
import { responsiveConfig } from "@/lib/responsive-config"
import {
  ResponsiveDefaultResponsiveContext,
  useResponsiveBreakpointConfig,
  useResponsiveDefaultEdge,
} from "@/lib/responsive-config-context"
import {
  compileResponsiveTable,
  getResolvedSurfaceEdge,
  isDevEnvironment,
  resolveAdaptedSurfaceVariant,
  type Breakpoint,
  type EdgeDirection,
  type OverlayModalMode,
  type ResolvedSurfaceVariant,
  type ResponsiveConfig,
  type ResponsiveModalProp,
  type ResponsiveSurfaceSpec,
} from "@/lib/responsive-engine"
import { subscribeNoop } from "@/lib/runtime-primitives"

export type {
  AdaptiveHoverCardHandleLike,
  AdaptiveHoverCardHoverProps,
  AdaptiveHoverCardTriggerProps,
  AdaptiveHoverCardTriggerState,
}

type AdaptiveHoverCardStage1Surface = "hover-card" | "drawer" | "sheet"

export type AdaptiveHoverCardSurface =
  "hover-card" | "popover" | "drawer" | "sheet"

export type AdaptiveHoverCardCoarseSurface =
  ResponsiveSurfaceSpec<AdaptiveHoverCardSurface>

export type AdaptiveHoverCardChangeEventDetails =
  | PreviewCardPrimitive.Root.ChangeEventDetails
  | PopoverPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails

export type AdaptiveHoverCardActions = OverlaySurfacePrimitiveActions

export type AdaptiveHoverCardDrawerProps = OverlayDrawerOptions
export type AdaptiveHoverCardSheetProps = OverlaySheetOptions

export type AdaptiveHoverCardPositioningProps = Pick<
  PreviewCardPrimitive.Positioner.Props,
  "align" | "alignOffset" | "side" | "sideOffset"
>

const ADAPTIVE_HOVER_CARD_DEFAULT_MODAL: Readonly<
  Record<AdaptiveHoverCardSurface, OverlayModalMode>
> = Object.freeze({
  "hover-card": false,
  popover: false,
  drawer: true,
  sheet: true,
})

const RESOLVED_HOVER_CARD_NATIVE_VARIANT: ResolvedSurfaceVariant<"hover-card"> =
  Object.freeze({ surface: "hover-card" } as const)

const RESOLVED_POPOVER_VARIANT: ResolvedSurfaceVariant<"popover"> =
  Object.freeze({ surface: "popover" } as const)

const ADAPTED_BASE_RESPONSIVE_MAP: Readonly<
  Record<
    `drawer:${EdgeDirection}` | `sheet:${EdgeDirection}`,
    { readonly base: `drawer-${EdgeDirection}` | `sheet-${EdgeDirection}` }
  >
> = Object.freeze({
  "drawer:bottom": Object.freeze({ base: "drawer-bottom" as const }),
  "drawer:top": Object.freeze({ base: "drawer-top" as const }),
  "drawer:left": Object.freeze({ base: "drawer-left" as const }),
  "drawer:right": Object.freeze({ base: "drawer-right" as const }),
  "sheet:bottom": Object.freeze({ base: "sheet-bottom" as const }),
  "sheet:top": Object.freeze({ base: "sheet-top" as const }),
  "sheet:left": Object.freeze({ base: "sheet-left" as const }),
  "sheet:right": Object.freeze({ base: "sheet-right" as const }),
})

const EMPTY_SNAP_POINTS: OverlayDrawerSnapPointsConfig = Object.freeze({
  snapPoints: undefined,
  snapPoint: undefined,
  defaultSnapPoint: undefined,
  onSnapPointChange: undefined,
  snapToSequentialPoints: undefined,
})

function isResponsiveHoverCardSurface(
  value: string | null | undefined,
): value is AdaptiveHoverCardSurface {
  return (
    value === "hover-card" ||
    value === "popover" ||
    value === "drawer" ||
    value === "sheet"
  )
}

function resolveHoverCardSurface(
  stage1: ResolvedSurfaceVariant<AdaptiveHoverCardStage1Surface>,
  inputCapability: InputCapability,
  coarseSurface: AdaptiveHoverCardCoarseSurface,
  defaultEdge: ResponsiveConfig["defaultEdge"] = responsiveConfig.defaultEdge,
): ResolvedSurfaceVariant<AdaptiveHoverCardSurface> {
  if (stage1.surface !== "hover-card" || inputCapability !== "coarse") {
    return stage1
  }

  if (coarseSurface === "hover-card") {
    return RESOLVED_HOVER_CARD_NATIVE_VARIANT
  }
  if (coarseSurface === "popover") {
    return RESOLVED_POPOVER_VARIANT
  }
  return resolveAdaptedSurfaceVariant(coarseSurface, defaultEdge)
}

export interface AdaptiveHoverCardSurfaceState {
  readonly resolved: ResolvedSurfaceVariant<AdaptiveHoverCardSurface>
  readonly surface: AdaptiveHoverCardSurface
  readonly edge: EdgeDirection | undefined
  readonly modal: OverlayModalMode
}

interface AdaptiveHoverCardContextValue {
  readonly rootKind: HoverCardRootKind
  readonly componentName: string
  readonly sheetSurface: OverlaySheetSurfaceAdapter | undefined
  readonly sheetDisablePointerDismissal: boolean
  readonly closeRegistry: SlotRegistrationStore
  readonly registerInlineTrigger: ((id: string) => () => void) | undefined
  readonly handle: AdaptiveHoverCardHandleLike<unknown> | undefined
  readonly close: () => void
  readonly getTriggerProps: UseAdaptiveOverlayResult<
    "hover-card" | "popover"
  >["getTriggerProps"]
  readonly getContentProps: UseAdaptiveOverlayResult<
    "hover-card" | "popover"
  >["getContentProps"]
  readonly getDismissTriggerElement: () => HTMLElement | null
  readonly onOutsideDismissOpenChange: (
    open: boolean,
    eventDetails: OverlaySurfaceChangeEventDetails,
  ) => void
  readonly registerContentFinalFocus: (
    finalFocus: OverlaySurfaceFinalFocus,
  ) => () => void
}

const AdaptiveHoverCardSurfaceContext =
  createContext<AdaptiveHoverCardSurfaceState | null>(null)
const AdaptiveHoverCardOpenContext = createContext<boolean | null>(null)
const AdaptiveHoverCardContext =
  createContext<AdaptiveHoverCardContextValue | null>(null)

function useAdaptiveHoverCardSurfaceContext(
  partName: string,
): AdaptiveHoverCardSurfaceState {
  const context = use(AdaptiveHoverCardSurfaceContext)
  if (context === null) {
    throw new Error(
      `${partName} must be used within AdaptiveHoverCard or AdaptiveLinkHoverCard.`,
    )
  }
  return context
}

function useAdaptiveHoverCardContext(
  partName: string,
): AdaptiveHoverCardContextValue {
  const context = use(AdaptiveHoverCardContext)
  if (context === null) {
    throw new Error(
      `${partName} must be used within AdaptiveHoverCard or AdaptiveLinkHoverCard.`,
    )
  }
  return context
}

/** Reads the active 2-axis Surface, Edge Direction, and modal policy inside `<AdaptiveHoverCard>`. */
export function useAdaptiveHoverCardSurface(): AdaptiveHoverCardSurfaceState {
  return useAdaptiveHoverCardSurfaceContext("useAdaptiveHoverCardSurface")
}

interface AdaptiveHoverCardBaseProps<Payload = unknown> {
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: AdaptiveHoverCardChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?: RefObject<AdaptiveHoverCardActions | null> | undefined
  readonly modal?:
    ResponsiveModalProp<"popover" | "drawer" | "sheet"> | undefined
  readonly handle?: AdaptiveHoverCardHandleLike<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly drawerProps?: AdaptiveHoverCardDrawerProps | undefined
  readonly children?:
    ReactNode | OverlaySurfacePayloadRenderFn<Payload> | undefined
}

export type AdaptiveHoverCardProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> = AdaptiveHoverCardBaseProps<Payload> &
  HybridSheetSurfaceOptInProps<
    "hover-card",
    "hover-card" | "popover",
    OverlaySheetSurfaceAdapter,
    AdaptiveHoverCardSheetProps,
    TBreakpoint
  >

export type AdaptiveLinkHoverCardProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> = AdaptiveHoverCardProps<Payload, TBreakpoint>

interface AdaptiveHoverCardRootInternalProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> extends AdaptiveHoverCardBaseProps<Payload> {
  readonly rootKind: HoverCardRootKind
  readonly responsive?:
    AdaptiveHoverCardProps<Payload, TBreakpoint>["responsive"] | undefined
  readonly effectiveCoarseSurface: AdaptiveHoverCardCoarseSurface
  readonly sheetSurface?: OverlaySheetSurfaceAdapter | undefined
  readonly sheetProps?: AdaptiveHoverCardSheetProps | undefined
}

function AdaptiveHoverCardRoot<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>({
  rootKind,
  responsive,
  effectiveCoarseSurface,
  sheetSurface,
  open,
  defaultOpen,
  onOpenChange,
  onOpenChangeComplete,
  actionsRef,
  modal,
  handle,
  triggerId,
  defaultTriggerId,
  drawerProps,
  sheetProps,
  children,
}: AdaptiveHoverCardRootInternalProps<Payload, TBreakpoint>) {
  const breakpointConfig = useResponsiveBreakpointConfig()
  const defaultEdge = useResponsiveDefaultEdge()
  const defaultResponsive =
    responsive === undefined
      ? use(ResponsiveDefaultResponsiveContext)
      : undefined
  const inputCapability = useInputCapability()
  const [inlineTriggerStore] = useState(createInlineTriggerStore)
  const closeRegistry = useSlotRegistrationStore()

  const componentName =
    rootKind === "link" ? "AdaptiveLinkHoverCard" : "AdaptiveHoverCard"

  useSyncHandleSheetSurface(handle, sheetSurface)

  // Stage 1: Breakpoint resolution
  const stage1Compiled = compileResponsiveTable<
    AdaptiveHoverCardStage1Surface,
    Readonly<Record<string, string>>
  >(responsive, "hover-card", {
    breakpoints: breakpointConfig.breakpoints,
    defaultEdge,
    defaultResponsive,
    ssrBreakpoint: breakpointConfig.ssrBreakpoint,
  })
  const stage1Resolved = useCompiledResponsiveSurface(stage1Compiled, {
    breakpointConfig,
  })

  // Stage 2: Input Capability x coarseSurface arbitration + opt-in Sheet fallback guard
  const rawStage2Resolved = resolveHoverCardSurface(
    stage1Resolved,
    inputCapability,
    effectiveCoarseSurface,
    defaultEdge,
  )
  const guardedStage2Resolved = useSheetSurfaceGuard<"hover-card" | "popover">(
    rawStage2Resolved,
    {
      allowSheet: sheetSurface !== undefined,
      defaultDrawerEdge: defaultEdge.drawer,
      componentName,
    },
  )

  const stage2Native: "hover-card" | "popover" =
    guardedStage2Resolved.surface === "popover" ? "popover" : "hover-card"
  const stage2Responsive =
    guardedStage2Resolved.surface === "drawer" ||
    guardedStage2Resolved.surface === "sheet"
      ? ADAPTED_BASE_RESPONSIVE_MAP[
          `${guardedStage2Resolved.surface}:${guardedStage2Resolved.edge}`
        ]
      : ("base" as const)

  const overlay = useAdaptiveOverlay<"hover-card" | "popover", Payload, "base">(
    {
      responsive: stage2Responsive,
      nativeSurface: stage2Native,
      allowSheet: sheetSurface !== undefined,
      open,
      defaultOpen,
      onOpenChange: onOpenChange as
        | ((
            open: boolean,
            eventDetails: AdaptiveOverlayChangeEventDetails,
          ) => void)
        | undefined,
      onOpenChangeComplete,
      modal,
      defaultModal: ADAPTIVE_HOVER_CARD_DEFAULT_MODAL,
      handle,
      triggerId,
      defaultTriggerId,
      componentName,
    },
  )

  useIsomorphicLayoutEffect(() => {
    if (actionsRef === undefined) {
      return
    }
    const currentActions = overlay.actionsRef.current
    actionsRef.current = currentActions
    return () => {
      if (actionsRef.current === currentActions) {
        actionsRef.current = null
      }
    }
  }, [actionsRef, overlay.actionsRef])

  // Preserve the exact frozen 10-entry singleton identity for the committed Surface
  const resolvedVariant: ResolvedSurfaceVariant<AdaptiveHoverCardSurface> =
    overlay.surface === "hover-card"
      ? RESOLVED_HOVER_CARD_NATIVE_VARIANT
      : overlay.surface === "popover"
        ? RESOLVED_POPOVER_VARIANT
        : overlay.resolved

  const surface: AdaptiveHoverCardSurface =
    overlay.surface === "sheet" && sheetSurface !== undefined
      ? "sheet"
      : overlay.surface === "drawer"
        ? "drawer"
        : overlay.surface === "popover"
          ? "popover"
          : "hover-card"
  const edge: EdgeDirection | undefined =
    surface === "hover-card" || surface === "popover"
      ? undefined
      : (overlay.edge ??
        (surface === "drawer" ? defaultEdge.drawer : defaultEdge.sheet))

  const isHoverCardSurface = surface === "hover-card"
  const isPopoverSurface = surface === "popover"
  const isAnchoredSurface = isHoverCardSurface || isPopoverSurface

  const inlineTriggerIds = useSyncExternalStore(
    handle !== undefined && isAnchoredSurface && overlay.open
      ? inlineTriggerStore.subscribe
      : subscribeNoop,
    handle !== undefined && isAnchoredSurface
      ? inlineTriggerStore.getSnapshot
      : getEmptyInlineTriggerIds,
    getEmptyInlineTriggerIds,
  )

  const resolvedTriggerId =
    triggerId !== undefined
      ? triggerId
      : handle !== undefined
        ? overlay.activeTriggerId
        : undefined

  const resolvedAnchorTriggerId =
    handle !== undefined && isAnchoredSurface
      ? resolveAnchoredTriggerId(
          resolvedTriggerId,
          handle.getTriggerIds(),
          inlineTriggerIds,
        )
      : resolvedTriggerId

  const canAnchor =
    handle === undefined ||
    !isAnchoredSurface ||
    resolvedAnchorTriggerId !== null

  const anchoredOpen = canAnchor ? overlay.open : false

  const closeForMissingAnchor = useEffectEvent(() => {
    overlay.close()
  })

  useEffect(() => {
    if (handle === undefined || !isAnchoredSurface || !overlay.open) {
      return
    }
    const anchorId = resolveAnchoredTriggerId(
      resolvedTriggerId,
      handle.getTriggerIds(),
      inlineTriggerIds,
    )
    if (anchorId !== null) {
      return
    }
    if (isDevEnvironment()) {
      console.warn(
        `[systheme] ${componentName}: Cannot open anchored "${surface}" Surface without a mounted trigger. Pass a mounted trigger id to \`handle.open(triggerId)\` or mount a single trigger as fallback; closing gracefully.`,
      )
    }
    closeForMissingAnchor()
  }, [
    componentName,
    handle,
    inlineTriggerIds,
    isAnchoredSurface,
    overlay.open,
    resolvedTriggerId,
    surface,
  ])

  // Vertical-only Drawer snapPoints guard (including Stage 2 coarseSurface drawer variant)
  const coarseDrawerVariant =
    effectiveCoarseSurface === "hover-card" ||
    effectiveCoarseSurface === "popover"
      ? undefined
      : resolveAdaptedSurfaceVariant(effectiveCoarseSurface, defaultEdge)
  const hasVerticalDrawer =
    Object.values(stage1Compiled.table).some(
      (variant: ResolvedSurfaceVariant<AdaptiveHoverCardStage1Surface>) =>
        variant.surface === "drawer" &&
        isVerticalEdge(getResolvedSurfaceEdge(variant)),
    ) ||
    (coarseDrawerVariant !== undefined &&
      coarseDrawerVariant.surface === "drawer" &&
      isVerticalEdge(getResolvedSurfaceEdge(coarseDrawerVariant)))

  const hasSnapPoints =
    drawerProps?.snapPoints != null && drawerProps.snapPoints.length > 0
  const warnedSnapRef = useRef(false)

  useEffect(() => {
    if (
      !isDevEnvironment() ||
      !hasSnapPoints ||
      hasVerticalDrawer ||
      warnedSnapRef.current
    ) {
      return
    }
    warnedSnapRef.current = true
    console.warn(
      `[systheme] ${componentName}: \`snapPoints\` is only supported on vertical Drawer edges ("bottom" or "top"), but no configured Breakpoint resolves to a vertical Drawer. \`snapPoints\` props have been ignored.`,
    )
  }, [componentName, hasSnapPoints, hasVerticalDrawer])

  const snapPointsProps: OverlayDrawerSnapPointsConfig = !hasSnapPoints
    ? EMPTY_SNAP_POINTS
    : surface === "drawer" && isVerticalEdge(edge)
      ? {
          snapPoints: drawerProps.snapPoints,
          snapPoint: drawerProps.snapPoint,
          defaultSnapPoint: drawerProps.defaultSnapPoint,
          onSnapPointChange: drawerProps.onSnapPointChange,
          snapToSequentialPoints: drawerProps.snapToSequentialPoints,
        }
      : surface === "drawer" &&
          hasVerticalDrawer &&
          drawerProps.snapPoint === undefined
        ? {
            ...EMPTY_SNAP_POINTS,
            defaultSnapPoint:
              drawerProps.defaultSnapPoint ?? drawerProps.snapPoints[0],
          }
        : EMPTY_SNAP_POINTS

  const rootProps = overlay.getRootProps()
  const drawerDisablePointerDismissal =
    drawerProps?.disablePointerDismissal ?? overlay.modal === false
  const sheetDisablePointerDismissal =
    sheetProps?.disablePointerDismissal ?? overlay.modal === false

  // Track last-opened trigger element for PreviewCard Escape / imperative focus restoration
  const lastOpenedHoverTriggerRef = useRef<HTMLElement | null>(null)
  const activeTriggerIdRef = useRef(overlay.activeTriggerId)
  useIsomorphicLayoutEffect(() => {
    activeTriggerIdRef.current = overlay.activeTriggerId
  })

  const getDismissTriggerElement = useCallback((): HTMLElement | null => {
    const currentTriggerId = activeTriggerIdRef.current
    if (handle !== undefined && currentTriggerId !== null) {
      const registeredEl = handle.getTrigger(currentTriggerId)?.element
      if (registeredEl != null && registeredEl.isConnected) {
        return registeredEl
      }
    }
    if (
      lastOpenedHoverTriggerRef.current !== null &&
      lastOpenedHoverTriggerRef.current.isConnected
    ) {
      return lastOpenedHoverTriggerRef.current
    }
    if (
      overlay.triggerRef.current !== null &&
      overlay.triggerRef.current.isConnected
    ) {
      return overlay.triggerRef.current
    }
    return null
  }, [handle, overlay.triggerRef])

  // HoverCard (Base UI PreviewCard) focus restoration on Escape / imperative close
  const contentFinalFocusOwnerRef = useRef<symbol | null>(null)
  const contentFinalFocusRef = useRef<OverlaySurfaceFinalFocus>(undefined)
  const isMountedRef = useRef(true)
  const restoreSeqRef = useRef(0)
  const commitGenRef = useRef(0)
  const pendingFocusRestoreRef = useRef<{
    cancel: () => void
    readonly fallbackTrigger: HTMLElement | null
  } | null>(null)
  const suppressedTriggerFocusRef = useRef<{
    readonly target: HTMLElement
    readonly cleanup: () => void
  } | null>(null)

  const clearSuppressedTriggerFocus = useCallback(() => {
    const active = suppressedTriggerFocusRef.current
    if (active !== null) {
      active.cleanup()
      suppressedTriggerFocusRef.current = null
    }
  }, [])

  const clearPendingFocusRestore = useCallback(() => {
    const pending = pendingFocusRestoreRef.current
    if (pending !== null) {
      pending.cancel()
      pendingFocusRestoreRef.current = null
    }
  }, [])

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      restoreSeqRef.current += 1
      clearPendingFocusRestore()
      clearSuppressedTriggerFocus()
    }
  }, [clearPendingFocusRestore, clearSuppressedTriggerFocus])

  const anchoredOpenRef = useRef(anchoredOpen)
  const prevAnchoredOpenRef = useRef(anchoredOpen)
  const prevHoverCardSurfaceRef = useRef(isHoverCardSurface)

  const armPendingFocusRestore = useCallback(() => {
    clearPendingFocusRestore()
    const scheduledAtCommitGen = commitGenRef.current
    const fallbackTrigger = getDismissTriggerElement()
    const record = { cancel: () => {}, fallbackTrigger }
    pendingFocusRestoreRef.current = record
    record.cancel = scheduleDoubleAnimationFrame(
      () => {
        if (pendingFocusRestoreRef.current === record) {
          pendingFocusRestoreRef.current = null
        }
      },
      () => commitGenRef.current > scheduledAtCommitGen,
    )
    return record
  }, [clearPendingFocusRestore, getDismissTriggerElement])

  const restoreHoverCardFocus = useCallback(
    (capturedFallbackTrigger: HTMLElement | null = null) => {
      if (typeof document === "undefined") {
        return
      }
      const userFinalFocus = contentFinalFocusRef.current
      const fallbackTrigger =
        capturedFallbackTrigger ?? getDismissTriggerElement()
      const seq = ++restoreSeqRef.current
      const restore = () => {
        if (
          !isMountedRef.current ||
          anchoredOpenRef.current ||
          restoreSeqRef.current !== seq
        ) {
          return
        }
        const target = resolveOverlayFinalFocusTarget(
          userFinalFocus,
          fallbackTrigger,
          "keyboard",
        )
        if (typeof target === "boolean" || !target.isConnected) {
          return
        }
        if (document.activeElement !== target) {
          clearSuppressedTriggerFocus()
          const onBlur = () => {
            if (suppressedTriggerFocusRef.current?.target === target) {
              suppressedTriggerFocusRef.current = null
            }
          }
          target.addEventListener("blur", onBlur, { once: true })
          suppressedTriggerFocusRef.current = {
            target,
            cleanup: () => {
              target.removeEventListener("blur", onBlur)
            },
          }
        }
        target.focus()
      }
      if (typeof queueMicrotask === "function") {
        queueMicrotask(restore)
      } else {
        restore()
      }
    },
    [clearSuppressedTriggerFocus, getDismissTriggerElement],
  )

  useIsomorphicLayoutEffect(() => {
    commitGenRef.current += 1
    const wasOpen = prevAnchoredOpenRef.current
    const wasHoverCardSurface = prevHoverCardSurfaceRef.current
    prevAnchoredOpenRef.current = anchoredOpen
    prevHoverCardSurfaceRef.current = isHoverCardSurface
    anchoredOpenRef.current = anchoredOpen

    if (wasOpen && !anchoredOpen) {
      const pending = pendingFocusRestoreRef.current
      clearPendingFocusRestore()
      if (pending !== null && wasHoverCardSurface && isHoverCardSurface) {
        restoreHoverCardFocus(
          pending.fallbackTrigger ?? getDismissTriggerElement(),
        )
      }
    } else if (anchoredOpen) {
      restoreSeqRef.current += 1
      clearPendingFocusRestore()
    }
  }, [
    anchoredOpen,
    clearPendingFocusRestore,
    getDismissTriggerElement,
    isHoverCardSurface,
    restoreHoverCardFocus,
  ])

  const handleHoverCardOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: PreviewCardPrimitive.Root.ChangeEventDetails,
    ) => {
      if (nextOpen && isDisabledTriggerElement(eventDetails.trigger)) {
        eventDetails.cancel()
        return
      }
      if (
        nextOpen &&
        eventDetails.reason === "trigger-focus" &&
        suppressedTriggerFocusRef.current !== null &&
        eventDetails.trigger === suppressedTriggerFocusRef.current.target
      ) {
        clearSuppressedTriggerFocus()
        eventDetails.cancel()
        return
      }
      if (nextOpen) {
        if (
          eventDetails.trigger !== undefined &&
          eventDetails.trigger !== null &&
          "focus" in eventDetails.trigger
        ) {
          lastOpenedHoverTriggerRef.current =
            eventDetails.trigger as HTMLElement
        }
        clearSuppressedTriggerFocus()
        clearPendingFocusRestore()
      }
      const shouldRestoreFocus =
        !nextOpen &&
        (eventDetails.reason === "escape-key" ||
          eventDetails.reason === "imperative-action" ||
          eventDetails.reason === "none")
      const armed = shouldRestoreFocus ? armPendingFocusRestore() : null
      try {
        rootProps.onOpenChange(nextOpen, eventDetails)
      } catch (error) {
        if (armed !== null && pendingFocusRestoreRef.current === armed) {
          clearPendingFocusRestore()
        }
        throw error
      }
      if (
        eventDetails.isCanceled &&
        armed !== null &&
        pendingFocusRestoreRef.current === armed
      ) {
        clearPendingFocusRestore()
      }
    },
    [
      armPendingFocusRestore,
      clearPendingFocusRestore,
      clearSuppressedTriggerFocus,
      rootProps,
    ],
  )

  const registerContentFinalFocus = useCallback(
    (finalFocus: OverlaySurfaceFinalFocus) => {
      const owner = Symbol("adaptive-hover-card-final-focus")
      contentFinalFocusOwnerRef.current = owner
      contentFinalFocusRef.current = finalFocus
      return () => {
        if (contentFinalFocusOwnerRef.current === owner) {
          contentFinalFocusOwnerRef.current = null
          contentFinalFocusRef.current = undefined
        }
      }
    },
    [],
  )

  const rootOnOpenChangeRef = useRef(rootProps.onOpenChange)
  useIsomorphicLayoutEffect(() => {
    rootOnOpenChangeRef.current = rootProps.onOpenChange
  })

  const onOutsideDismissOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: OverlaySurfaceChangeEventDetails) => {
      rootOnOpenChangeRef.current(nextOpen, eventDetails)
    },
    [],
  )

  const surfaceState = useMemo<AdaptiveHoverCardSurfaceState>(
    () => ({
      resolved: resolvedVariant,
      surface,
      edge,
      modal: overlay.modal,
    }),
    [edge, overlay.modal, resolvedVariant, surface],
  )

  const hoverCardContextValue = useMemo<AdaptiveHoverCardContextValue>(
    () => ({
      rootKind,
      componentName,
      sheetSurface,
      sheetDisablePointerDismissal,
      closeRegistry,
      registerInlineTrigger:
        handle !== undefined ? inlineTriggerStore.register : undefined,
      handle: handle as AdaptiveHoverCardHandleLike<unknown> | undefined,
      close: overlay.close,
      getTriggerProps: overlay.getTriggerProps as UseAdaptiveOverlayResult<
        "hover-card" | "popover"
      >["getTriggerProps"],
      getContentProps: overlay.getContentProps,
      getDismissTriggerElement,
      onOutsideDismissOpenChange,
      registerContentFinalFocus,
    }),
    [
      closeRegistry,
      componentName,
      getDismissTriggerElement,
      handle,
      inlineTriggerStore.register,
      onOutsideDismissOpenChange,
      overlay.close,
      overlay.getContentProps,
      overlay.getTriggerProps,
      registerContentFinalFocus,
      rootKind,
      sheetDisablePointerDismissal,
      sheetSurface,
    ],
  )

  const renderedChildren = resolveOverlayChildren(children, overlay.payload)

  let overlayTree: ReactNode
  if (isHoverCardSurface) {
    overlayTree = (
      <HoverCard
        open={anchoredOpen}
        onOpenChange={handleHoverCardOpenChange}
        onOpenChangeComplete={rootProps.onOpenChangeComplete}
        actionsRef={rootProps.actionsRef}
        handle={getPreviewCardPrimitiveHandle(handle, true)}
        triggerId={resolvedAnchorTriggerId}
        defaultTriggerId={defaultTriggerId}
      >
        {renderedChildren}
      </HoverCard>
    )
  } else if (isPopoverSurface) {
    overlayTree = (
      <PopoverSurfaceRoot
        open={anchoredOpen}
        modal={rootProps.modal}
        onOpenChange={
          rootProps.onOpenChange as PopoverPrimitive.Root.Props["onOpenChange"]
        }
        onOpenChangeComplete={rootProps.onOpenChangeComplete}
        actionsRef={rootProps.actionsRef}
        handle={getPopoverPrimitiveHandle(handle, true)}
        triggerId={resolvedAnchorTriggerId}
        defaultTriggerId={defaultTriggerId}
      >
        {renderedChildren}
      </PopoverSurfaceRoot>
    )
  } else if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetRoot = sheetSurface.Root
    overlayTree = (
      <SheetRoot
        open={rootProps.open}
        modal={rootProps.modal}
        disablePointerDismissal={sheetDisablePointerDismissal}
        onOpenChange={rootProps.onOpenChange}
        onOpenChangeComplete={rootProps.onOpenChangeComplete}
        actionsRef={rootProps.actionsRef}
        handle={getSheetPrimitiveHandle(handle, true)}
        triggerId={resolvedTriggerId}
        defaultTriggerId={defaultTriggerId}
      >
        {renderedChildren}
      </SheetRoot>
    )
  } else {
    overlayTree = (
      <DrawerSurfaceRoot
        open={rootProps.open}
        edge={edge}
        modal={rootProps.modal}
        swipeDirection={overlay.drawerSwipeDirection}
        showSwipeHandle={drawerProps?.showSwipeHandle}
        disablePointerDismissal={drawerDisablePointerDismissal}
        onOpenChange={
          rootProps.onOpenChange as DrawerPrimitive.Root.Props["onOpenChange"]
        }
        onOpenChangeComplete={rootProps.onOpenChangeComplete}
        actionsRef={rootProps.actionsRef}
        handle={getDrawerPrimitiveHandle(handle, true)}
        triggerId={resolvedTriggerId}
        defaultTriggerId={defaultTriggerId}
        snapPoints={snapPointsProps.snapPoints}
        snapPoint={snapPointsProps.snapPoint}
        defaultSnapPoint={snapPointsProps.defaultSnapPoint}
        onSnapPointChange={
          snapPointsProps.onSnapPointChange as DrawerPrimitive.Root.Props["onSnapPointChange"]
        }
        snapToSequentialPoints={snapPointsProps.snapToSequentialPoints}
      >
        {renderedChildren}
      </DrawerSurfaceRoot>
    )
  }

  return (
    <AdaptiveHoverCardSurfaceContext value={surfaceState}>
      <AdaptiveHoverCardOpenContext value={overlay.open}>
        <AdaptiveHoverCardContext value={hoverCardContextValue}>
          {overlayTree}
        </AdaptiveHoverCardContext>
      </AdaptiveHoverCardOpenContext>
    </AdaptiveHoverCardSurfaceContext>
  )
}

/**
 * 2-axis Breakpoint x Input Capability overlay for non-link entity previews
 * (author badges, `@mention` chips). Defaults to `responsive="md"` (via
 * `ResponsiveConfig.defaultResponsive`) and `coarseSurface="popover"`,
 * bundling `0 B` stock `Sheet` by default (pass `sheetSurface` to opt in).
 */
export function AdaptiveHoverCard<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>({
  coarseSurface = "popover",
  responsive,
  sheetSurface,
  sheetProps,
  ...props
}: AdaptiveHoverCardProps<Payload, TBreakpoint>) {
  return (
    <AdaptiveHoverCardRoot<Payload, TBreakpoint>
      rootKind="entity"
      responsive={responsive}
      effectiveCoarseSurface={coarseSurface}
      sheetSurface={sheetSurface}
      sheetProps={sheetProps}
      {...props}
    />
  )
}

/**
 * 2-axis Breakpoint x Input Capability overlay for `<a href>` link previews.
 * Defaults to `responsive="base"` (zero viewport `MediaQueryStore` listeners)
 * and `coarseSurface="hover-card"` so coarse touch taps navigate natively with
 * zero double-tap trap or `aria-haspopup="dialog"`.
 */
export function AdaptiveLinkHoverCard<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>({
  responsive,
  coarseSurface = "hover-card",
  sheetSurface,
  sheetProps,
  ...props
}: AdaptiveLinkHoverCardProps<Payload, TBreakpoint>) {
  if (responsive === undefined) {
    return (
      <AdaptiveHoverCardRoot<Payload, Breakpoint>
        rootKind="link"
        responsive="base"
        effectiveCoarseSurface={coarseSurface}
        sheetSurface={sheetSurface}
        sheetProps={sheetProps}
        {...props}
      />
    )
  }

  return (
    <AdaptiveHoverCardRoot<Payload, TBreakpoint>
      rootKind="link"
      responsive={responsive}
      effectiveCoarseSurface={coarseSurface}
      sheetSurface={sheetSurface}
      sheetProps={sheetProps}
      {...props}
    />
  )
}

export function AdaptiveHoverCardTrigger<Payload = unknown>({
  ref,
  handle,
  sheetSurface: sheetSurfaceProp,
  id,
  payload,
  href,
  render,
  onClick,
  ...restProps
}: AdaptiveHoverCardTriggerProps<Payload>) {
  const hoverCardContext = use(AdaptiveHoverCardContext)
  const surfaceContext = use(AdaptiveHoverCardSurfaceContext)
  const generatedId = useId()
  const warnedEntityLinkRef = useRef(false)
  const isDetached = handle !== undefined

  if (!isDetached && (hoverCardContext === null || surfaceContext === null)) {
    throw new Error(
      "AdaptiveHoverCardTrigger must be used within AdaptiveHoverCard, AdaptiveLinkHoverCard, or provided with a handle.",
    )
  }

  const surfaceSnapshot = useSyncExternalStore(
    handle?.subscribeSurface ?? subscribeNoop,
    handle?.getSurfaceSnapshot ?? getEmptySurfaceSnapshot,
    handle?.getServerSurfaceSnapshot ?? getEmptySurfaceSnapshot,
  )

  const handleSheetSurface = useHandleSheetSurface(
    handle,
    isDetached && sheetSurfaceProp === undefined,
  )
  const resolvedSheetSurface =
    !isDetached && hoverCardContext !== null
      ? hoverCardContext.sheetSurface
      : (sheetSurfaceProp ?? handleSheetSurface)

  const rawSurface: AdaptiveHoverCardSurface =
    !isDetached && surfaceContext !== null
      ? surfaceContext.surface
      : isResponsiveHoverCardSurface(surfaceSnapshot.activeSurface)
        ? surfaceSnapshot.activeSurface
        : "hover-card"
  const activeSurface: AdaptiveHoverCardSurface =
    rawSurface === "sheet" && resolvedSheetSurface === undefined
      ? "drawer"
      : rawSurface
  const activeEdge: EdgeDirection | undefined =
    activeSurface === "hover-card" || activeSurface === "popover"
      ? undefined
      : !isDetached && surfaceContext !== null
        ? surfaceContext.edge
        : (surfaceSnapshot.activeEdge ?? undefined)

  const registerInlineTrigger = !isDetached
    ? hoverCardContext?.registerInlineTrigger
    : undefined
  const effectiveId =
    id ??
    (isDetached || registerInlineTrigger !== undefined
      ? generatedId
      : undefined)

  const elementRef = useRef<HTMLElement | null>(null)
  const payloadRef = useRef(payload)
  const unregisterRef = useRef<(() => void) | null>(null)

  useIsomorphicLayoutEffect(() => {
    if (!isDetached || handle === undefined || effectiveId === undefined) {
      unregisterRef.current?.()
      unregisterRef.current = null
      return
    }
    unregisterRef.current = handle.registerTrigger(effectiveId, {
      payload: payloadRef.current,
      element: elementRef.current,
    })
    return () => {
      unregisterRef.current?.()
      unregisterRef.current = null
    }
  }, [effectiveId, handle, isDetached])

  useIsomorphicLayoutEffect(() => {
    payloadRef.current = payload
    if (!isDetached || handle === undefined || effectiveId === undefined) {
      return
    }
    unregisterRef.current = handle.registerTrigger(effectiveId, {
      payload,
      element: elementRef.current,
    })
  }, [effectiveId, handle, isDetached, payload])

  useIsomorphicLayoutEffect(() => {
    if (
      isDetached ||
      registerInlineTrigger === undefined ||
      effectiveId === undefined
    ) {
      return
    }
    return registerInlineTrigger(effectiveId)
  }, [effectiveId, isDetached, registerInlineTrigger])

  const attachDetachedRef = useCallback(
    (node: HTMLElement | null) => {
      elementRef.current = node
      if (isDetached && handle !== undefined && effectiveId !== undefined) {
        if (node !== null) {
          unregisterRef.current = handle.registerTrigger(effectiveId, {
            payload: payloadRef.current,
            element: node,
          })
        } else {
          unregisterRef.current?.()
          unregisterRef.current = null
        }
      }
    },
    [effectiveId, handle, isDetached],
  )

  const detachedMergedRef = useMergedRefs<HTMLElement>(attachDetachedRef, ref)

  const inlineTriggerProps =
    !isDetached && hoverCardContext !== null
      ? hoverCardContext.getTriggerProps({
          id: effectiveId,
          payload,
          onClick,
        })
      : undefined

  const mergedRef = useMergedRefs<HTMLElement>(
    inlineTriggerProps !== undefined
      ? inlineTriggerProps.ref
      : detachedMergedRef,
    inlineTriggerProps !== undefined ? ref : undefined,
  )
  const triggerOnClick =
    inlineTriggerProps !== undefined ? inlineTriggerProps.onClick : onClick

  const inferredDetachedKind: HoverCardRootKind =
    href !== undefined || isAnchorRenderElement(render) ? "link" : "entity"
  const rootKind: HoverCardRootKind =
    !isDetached && hoverCardContext !== null
      ? hoverCardContext.rootKind
      : inferredDetachedKind

  const hasDisallowedEntityLink =
    !isDetached &&
    hoverCardContext?.rootKind === "entity" &&
    (href !== undefined || isAnchorRenderElement(render))

  useEffect(() => {
    if (
      !isDevEnvironment() ||
      !hasDisallowedEntityLink ||
      warnedEntityLinkRef.current
    ) {
      return
    }
    warnedEntityLinkRef.current = true
    console.warn(
      "[systheme] AdaptiveHoverCard: Received an `<a>` / `href` trigger inside <AdaptiveHoverCard>. Use <AdaptiveLinkHoverCard> for link previews so coarse touch taps navigate natively without double-tap traps.",
    )
  }, [hasDisallowedEntityLink])

  if (activeSurface === "hover-card") {
    return (
      <HoverCardNativeTrigger
        rootKind={rootKind}
        effectiveId={effectiveId}
        mergedRef={mergedRef}
        isDetached={isDetached}
        handle={handle}
        payload={payload}
        href={href}
        render={render}
        onClick={triggerOnClick}
        {...restProps}
      />
    )
  }

  return (
    <HoverCardAdaptedTrigger
      rootKind={rootKind}
      activeSurface={activeSurface}
      activeEdge={activeEdge}
      effectiveId={effectiveId}
      mergedRef={mergedRef}
      isDetached={isDetached}
      handle={handle}
      sheetSurface={resolvedSheetSurface}
      payload={payload}
      href={href}
      render={render}
      onClick={triggerOnClick}
      {...restProps}
    />
  )
}

export type AdaptiveHoverCardPopupState = Pick<
  PopoverPrimitive.Popup.State,
  "open" | "transitionStatus"
>

export interface AdaptiveHoverCardContentProps
  extends
    Omit<PopoverPrimitive.Popup.Props, "className" | "style" | "render">,
    AdaptiveHoverCardPositioningProps {
  readonly showCloseButton?:
    OverlayShowCloseButton<"drawer" | "sheet"> | undefined
  readonly closeIcon?: ReactNode | undefined
  readonly className?: string | undefined
  readonly innerClassName?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: AdaptiveHoverCardPopupState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, AdaptiveHoverCardPopupState>
    | undefined
}

function HoverCardContentDevChecks({
  rootKind,
  surface,
  modal,
  popupRef,
  componentName,
  closeRegistry,
}: {
  readonly rootKind: HoverCardRootKind
  readonly surface: AdaptiveHoverCardSurface
  readonly modal: OverlayModalMode
  readonly popupRef: RefObject<HTMLDivElement | null>
  readonly componentName: string
  readonly closeRegistry: SlotRegistrationStore
}) {
  const open = use(AdaptiveHoverCardOpenContext) ?? false
  const warnedLinkRef = useRef(false)
  const warnedModalCloseRef = useRef(false)

  useEffect(() => {
    if (
      !isDevEnvironment() ||
      rootKind !== "link" ||
      surface === "hover-card" ||
      !open ||
      warnedLinkRef.current
    ) {
      return
    }
    const runCheck = () => {
      if (warnedLinkRef.current) {
        return
      }
      const element = popupRef.current
      if (!element) {
        return
      }
      const reachableLink = element.querySelector(
        'a[href]:not([aria-hidden="true"]):not([hidden]), [role="link"]:not([aria-hidden="true"]):not([hidden])',
      )
      if (reachableLink !== null) {
        return
      }
      warnedLinkRef.current = true
      console.warn(
        '[systheme] AdaptiveLinkHoverCard: Opened adapted popup is missing a reachable `<a href>` or `[role="link"]`. Render a link inside <AdaptiveHoverCardContent> so touch users can navigate after primary click interception.',
      )
    }
    if (typeof requestAnimationFrame === "function") {
      const frameId = requestAnimationFrame(runCheck)
      return () => {
        cancelAnimationFrame(frameId)
      }
    }
    runCheck()
    return undefined
  }, [open, popupRef, rootKind, surface])

  useEffect(() => {
    if (
      !isDevEnvironment() ||
      !open ||
      surface !== "popover" ||
      modal === false ||
      warnedModalCloseRef.current
    ) {
      return
    }
    const runCheck = () => {
      if (warnedModalCloseRef.current || closeRegistry.getHasRegistered()) {
        return
      }
      warnedModalCloseRef.current = true
      console.warn(
        `[systheme] ${componentName}: \`modal\` is enabled on the "popover" Surface, but no <AdaptiveHoverCardClose> is mounted inside <AdaptiveHoverCardContent>. Base UI only enables modal focus trapping on Popover when a Close part is rendered inside the popup (you can visually hide it with screen-reader-only styling).`,
      )
    }
    if (typeof requestAnimationFrame === "function") {
      const frameId = requestAnimationFrame(runCheck)
      return () => {
        cancelAnimationFrame(frameId)
      }
    }
    runCheck()
    return undefined
  }, [closeRegistry, componentName, modal, open, surface])

  return null
}

const HOVER_CARD_REDUCED_MOTION_CLASS =
  "motion-reduce:animate-none motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none motion-reduce:transition-none motion-reduce:duration-0"

export function AdaptiveHoverCardContent({
  side = "bottom",
  sideOffset = 4,
  align = "center",
  alignOffset = 4,
  showCloseButton,
  closeIcon,
  initialFocus,
  finalFocus,
  className,
  innerClassName,
  style,
  render,
  ref,
  children,
  ...props
}: AdaptiveHoverCardContentProps) {
  const {
    rootKind,
    componentName,
    sheetSurface,
    sheetDisablePointerDismissal,
    closeRegistry,
    handle,
    getContentProps,
    getDismissTriggerElement,
    onOutsideDismissOpenChange,
    registerContentFinalFocus,
  } = useAdaptiveHoverCardContext("AdaptiveHoverCardContent")
  const { surface, edge, modal } = useAdaptiveHoverCardSurfaceContext(
    "AdaptiveHoverCardContent",
  )
  const popupRef = useRef<HTMLDivElement | null>(null)

  useIsomorphicLayoutEffect(
    () => registerContentFinalFocus(finalFocus),
    [finalFocus, registerContentFinalFocus],
  )

  const contentProps = getContentProps({
    finalFocus,
  })
  const mergedContentRef = useMergedRefs<HTMLDivElement>(
    popupRef,
    contentProps.ref as Ref<HTMLDivElement>,
    ref,
  )

  const devChecks = isDevEnvironment() ? (
    <HoverCardContentDevChecks
      rootKind={rootKind}
      surface={surface}
      modal={modal}
      popupRef={popupRef}
      componentName={componentName}
      closeRegistry={closeRegistry}
    />
  ) : null

  if (surface === "hover-card") {
    return (
      <HoverCardContent
        ref={mergedContentRef}
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        data-surface="hover-card"
        data-adaptive-swapped={contentProps["data-adaptive-swapped"]}
        className={cn(HOVER_CARD_REDUCED_MOTION_CLASS, className)}
        style={style}
        render={render}
        {...props}
      >
        {children}
        {devChecks}
      </HoverCardContent>
    )
  }

  if (surface === "popover") {
    return (
      <PopoverSurfaceContent
        ref={mergedContentRef}
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        initialFocus={initialFocus}
        finalFocus={contentProps.finalFocus}
        data-adaptive-swapped={contentProps["data-adaptive-swapped"]}
        modal={modal}
        warnMissingAccessibleName={false}
        componentName={componentName}
        className={cn("w-64", HOVER_CARD_REDUCED_MOTION_CLASS, className)}
        style={style}
        render={render}
        {...props}
      >
        {children}
        {devChecks}
      </PopoverSurfaceContent>
    )
  }

  const resolvedShowClose = resolveOverlayShowCloseButton(
    showCloseButton,
    surface,
  )

  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetContent = sheetSurface.Content
    return (
      <SheetContent
        edge={edge ?? "right"}
        modal={modal}
        disablePointerDismissal={sheetDisablePointerDismissal}
        ref={mergedContentRef}
        showCloseButton={resolvedShowClose}
        closeIcon={closeIcon}
        componentName={componentName}
        innerDataSlot="adaptive-hover-card-inner"
        padUnstructured
        innerClassName={innerClassName}
        initialFocus={initialFocus}
        finalFocus={contentProps.finalFocus}
        data-adaptive-swapped={contentProps["data-adaptive-swapped"]}
        onOutsideDismissOpenChange={onOutsideDismissOpenChange}
        outsideDismissHandle={handle}
        getDismissTriggerElement={getDismissTriggerElement}
        className={className}
        render={render as OverlaySurfaceRenderProp | undefined}
        {...(props as Omit<
          Parameters<OverlaySheetSurfaceAdapter["Content"]>[0],
          | "edge"
          | "modal"
          | "disablePointerDismissal"
          | "ref"
          | "showCloseButton"
          | "closeIcon"
          | "componentName"
          | "innerDataSlot"
          | "padUnstructured"
          | "innerClassName"
          | "initialFocus"
          | "finalFocus"
          | "className"
          | "render"
        >)}
      >
        {children}
        {devChecks}
      </SheetContent>
    )
  }

  return (
    <DrawerSurfaceContent
      edge={edge ?? "bottom"}
      ref={mergedContentRef}
      showCloseButton={resolvedShowClose}
      closeIcon={closeIcon}
      componentName={componentName}
      innerDataSlot="adaptive-hover-card-inner"
      padUnstructured
      innerClassName={innerClassName}
      initialFocus={initialFocus}
      finalFocus={contentProps.finalFocus}
      data-adaptive-swapped={contentProps["data-adaptive-swapped"]}
      className={className}
      style={style as ComponentProps<typeof DrawerSurfaceContent>["style"]}
      render={render as ComponentProps<typeof DrawerSurfaceContent>["render"]}
      {...(props as Omit<
        ComponentProps<typeof DrawerSurfaceContent>,
        | "edge"
        | "ref"
        | "showCloseButton"
        | "closeIcon"
        | "componentName"
        | "innerDataSlot"
        | "padUnstructured"
        | "innerClassName"
        | "initialFocus"
        | "finalFocus"
        | "className"
        | "style"
        | "render"
      >)}
    >
      {children}
      {devChecks}
    </DrawerSurfaceContent>
  )
}

export type AdaptiveHoverCardHeaderProps = ComponentProps<"div">

export function AdaptiveHoverCardHeader({
  className,
  ...props
}: AdaptiveHoverCardHeaderProps) {
  const { sheetSurface } = useAdaptiveHoverCardContext(
    "AdaptiveHoverCardHeader",
  )
  const { surface, edge } = useAdaptiveHoverCardSurfaceContext(
    "AdaptiveHoverCardHeader",
  )

  if (surface === "hover-card") {
    return (
      <div
        data-slot="adaptive-hover-card-header"
        data-surface="hover-card"
        className={cn("flex flex-col gap-0.5 text-sm", className)}
        {...props}
      />
    )
  }

  if (surface === "popover") {
    return <PopoverSurfaceHeader className={className} {...props} />
  }

  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetHeader = sheetSurface.Header
    return <SheetHeader edge={edge} className={className} {...props} />
  }

  return <DrawerSurfaceHeader edge={edge} className={className} {...props} />
}

export type AdaptiveHoverCardTitleProps = PopoverPrimitive.Title.Props

function HoverCardNativeText({
  defaultTagName,
  dataSlot,
  baseClassName,
  className,
  style,
  render,
  ref,
  ...props
}: AdaptiveHoverCardTitleProps & {
  readonly defaultTagName: "div" | "p"
  readonly dataSlot: string
  readonly baseClassName: string
}) {
  const resolvedClassName = resolveEmptyStateClassName(className)
  const resolvedStyle = typeof style === "function" ? style({}) : style

  return useRender({
    defaultTagName,
    render,
    ref,
    props: {
      "data-slot": dataSlot,
      "data-surface": "hover-card",
      className: cn(baseClassName, resolvedClassName),
      style: resolvedStyle,
      ...props,
    },
  })
}

export function AdaptiveHoverCardTitle(props: AdaptiveHoverCardTitleProps) {
  const { sheetSurface } = useAdaptiveHoverCardContext("AdaptiveHoverCardTitle")
  const { surface, edge } = useAdaptiveHoverCardSurfaceContext(
    "AdaptiveHoverCardTitle",
  )

  if (surface === "hover-card") {
    return (
      <HoverCardNativeText
        defaultTagName="div"
        dataSlot="adaptive-hover-card-title"
        baseClassName="font-medium"
        {...props}
      />
    )
  }

  if (surface === "popover") {
    return <PopoverSurfaceTitle {...props} />
  }

  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetTitle = sheetSurface.Title
    return (
      <SheetTitle
        edge={edge}
        {...(props as Omit<
          Parameters<OverlaySheetSurfaceAdapter["Title"]>[0],
          "edge"
        >)}
      />
    )
  }

  return (
    <DrawerSurfaceTitle
      edge={edge}
      {...(props as Omit<ComponentProps<typeof DrawerSurfaceTitle>, "edge">)}
    />
  )
}

export type AdaptiveHoverCardDescriptionProps =
  PopoverPrimitive.Description.Props

export function AdaptiveHoverCardDescription(
  props: AdaptiveHoverCardDescriptionProps,
) {
  const { sheetSurface } = useAdaptiveHoverCardContext(
    "AdaptiveHoverCardDescription",
  )
  const { surface, edge } = useAdaptiveHoverCardSurfaceContext(
    "AdaptiveHoverCardDescription",
  )

  if (surface === "hover-card") {
    return (
      <HoverCardNativeText
        defaultTagName="p"
        dataSlot="adaptive-hover-card-description"
        baseClassName="text-muted-foreground"
        {...props}
      />
    )
  }

  if (surface === "popover") {
    return <PopoverSurfaceDescription {...props} />
  }

  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetDescription = sheetSurface.Description
    return (
      <SheetDescription
        edge={edge}
        {...(props as Omit<
          Parameters<OverlaySheetSurfaceAdapter["Description"]>[0],
          "edge"
        >)}
      />
    )
  }

  return (
    <DrawerSurfaceDescription
      edge={edge}
      {...(props as Omit<
        ComponentProps<typeof DrawerSurfaceDescription>,
        "edge"
      >)}
    />
  )
}

export type AdaptiveHoverCardBodyProps = ComponentProps<"div">

export function AdaptiveHoverCardBody({
  className,
  ...props
}: AdaptiveHoverCardBodyProps) {
  const { sheetSurface } = useAdaptiveHoverCardContext("AdaptiveHoverCardBody")
  const { surface, edge } = useAdaptiveHoverCardSurfaceContext(
    "AdaptiveHoverCardBody",
  )

  if (surface === "hover-card") {
    return (
      <div
        data-slot="adaptive-hover-card-body"
        data-surface="hover-card"
        className={cn(
          "-mx-2.5 -my-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 py-1",
          className,
        )}
        {...props}
      />
    )
  }

  if (surface === "popover") {
    return (
      <PopoverSurfaceBody
        dataSlot="adaptive-hover-card-body"
        className={cn("-mx-2.5 -my-1 px-2.5 py-1", className)}
        {...props}
      />
    )
  }

  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetBody = sheetSurface.Body
    return (
      <SheetBody
        dataSlot="adaptive-hover-card-body"
        edge={edge}
        className={className}
        {...props}
      />
    )
  }

  return (
    <DrawerSurfaceBody
      dataSlot="adaptive-hover-card-body"
      edge={edge}
      className={className}
      {...props}
    />
  )
}

export type AdaptiveHoverCardFooterProps = ComponentProps<"div">

export function AdaptiveHoverCardFooter({
  className,
  ...props
}: AdaptiveHoverCardFooterProps) {
  const { sheetSurface } = useAdaptiveHoverCardContext(
    "AdaptiveHoverCardFooter",
  )
  const { surface, edge } = useAdaptiveHoverCardSurfaceContext(
    "AdaptiveHoverCardFooter",
  )

  if (surface === "hover-card" || surface === "popover") {
    return (
      <div
        data-slot="adaptive-hover-card-footer"
        data-surface={surface}
        className={cn("flex items-center justify-end gap-2 pt-2", className)}
        {...props}
      />
    )
  }

  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetFooter = sheetSurface.Footer
    return <SheetFooter edge={edge} className={className} {...props} />
  }

  return <DrawerSurfaceFooter edge={edge} className={className} {...props} />
}

export type AdaptiveHoverCardCloseProps = PopoverPrimitive.Close.Props

interface HoverCardNativeCloseProps extends AdaptiveHoverCardCloseProps {
  readonly onCloseHoverCard: () => void
}

function HoverCardNativeClose({
  disabled,
  onClick,
  render,
  nativeButton = true,
  type,
  ref,
  onCloseHoverCard,
  ...elementProps
}: HoverCardNativeCloseProps) {
  const handleClick: NonNullable<AdaptiveHoverCardCloseProps["onClick"]> = (
    event,
  ) => {
    if (disabled) {
      return
    }
    onClick?.(event)
    if (!event.defaultPrevented) {
      onCloseHoverCard()
    }
  }

  return (
    <ButtonPrimitive
      data-slot="adaptive-hover-card-close"
      data-surface="hover-card"
      ref={ref}
      nativeButton={nativeButton}
      disabled={disabled}
      render={render}
      type={render === undefined ? (type ?? "button") : type}
      onClick={handleClick}
      {...elementProps}
    />
  )
}

export function AdaptiveHoverCardClose(props: AdaptiveHoverCardCloseProps) {
  const { closeRegistry, sheetSurface, close } = useAdaptiveHoverCardContext(
    "AdaptiveHoverCardClose",
  )
  const { surface, edge } = useAdaptiveHoverCardSurfaceContext(
    "AdaptiveHoverCardClose",
  )

  useIsomorphicLayoutEffect(() => {
    if (surface !== "popover") {
      return
    }
    return closeRegistry.register()
  }, [closeRegistry, surface])

  if (surface === "hover-card") {
    return <HoverCardNativeClose onCloseHoverCard={close} {...props} />
  }

  if (surface === "popover") {
    return <PopoverSurfaceClose data-slot="popover-close" {...props} />
  }

  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetClose = sheetSurface.Close
    return (
      <SheetClose
        edge={edge}
        {...(props as Omit<
          Parameters<OverlaySheetSurfaceAdapter["Close"]>[0],
          "edge"
        >)}
      />
    )
  }

  return (
    <DrawerSurfaceClose
      edge={edge}
      {...(props as Omit<ComponentProps<typeof DrawerSurfaceClose>, "edge">)}
    />
  )
}
