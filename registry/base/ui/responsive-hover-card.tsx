"use client"

import {
  createContext,
  isValidElement,
  use,
  useCallback,
  useEffect,
  useId,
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
import { PreviewCard as PreviewCardPrimitive } from "@base-ui/react/preview-card"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"

import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card"
import {
  ResponsiveOverlayProvider,
  isDevEnvironment,
  isVerticalEdge,
  mergeRefs,
  resolveAnchoredTriggerId,
  useDetachedOverlayTrigger,
  useInlineTriggerRegistry,
  useIsomorphicLayoutEffect,
  useResponsiveOverlayController,
  type ResponsiveOverlayContextValue,
  type ResponsiveOverlayFinalFocus,
} from "@/components/ui/responsive-overlay"
import {
  ResponsivePopover,
  ResponsivePopoverBody,
  ResponsivePopoverClose,
  ResponsivePopoverContent,
  ResponsivePopoverDescription,
  ResponsivePopoverFooter,
  ResponsivePopoverHeader,
  ResponsivePopoverTitle,
  ResponsivePopoverTrigger,
  type ResponsivePopoverChangeEventDetails,
  type ResponsivePopoverCloseProps,
  type ResponsivePopoverDrawerProps,
  type ResponsivePopoverPopupState,
  type ResponsivePopoverSheetProps,
  type ResponsivePopoverSurface,
  type ResponsivePopoverTriggerProps,
  type ResponsivePopoverTriggerState,
} from "@/components/ui/responsive-popover"
import { useResponsiveConfig } from "@/components/ui/responsive-provider"
import {
  useInputCapability,
  type InputCapability,
} from "@/hooks/use-input-capability"
import { useResponsiveSurface } from "@/hooks/use-responsive-surface"
import {
  compileResponsiveTable,
  type Breakpoint,
  type EdgeDirection,
  type OverlayModalMode,
  type ResolvedSurfaceVariant,
  type ResponsiveConfig,
  type ResponsiveModalProp,
  type ResponsiveOverlayInput,
  type ResponsiveSurfaceMap,
  type SurfaceEntry,
} from "@/lib/responsive-engine"
import {
  useResponsiveOverlayHandleSnapshot,
  type ResponsiveOverlayHandle,
  type ResponsiveOverlayHandleRootBridge,
  type ResponsiveOverlayPayloadRenderFn,
} from "@/lib/responsive-overlay-handle"

export type ResponsiveHoverCardStage1Surface = "hover-card" | "drawer" | "sheet"

export type ResponsiveHoverCardSurface =
  "hover-card" | "popover" | "drawer" | "sheet"

export type ResponsiveHoverCardCoarseSurface =
  SurfaceEntry<ResponsiveHoverCardSurface>

export type ResponsiveHoverCardChangeEventDetails =
  | PreviewCardPrimitive.Root.ChangeEventDetails
  | ResponsivePopoverChangeEventDetails

export type ResponsiveHoverCardActions = PreviewCardPrimitive.Root.Actions

export type ResponsiveHoverCardDrawerProps = ResponsivePopoverDrawerProps
export type ResponsiveHoverCardSheetProps = ResponsivePopoverSheetProps

export type ResponsiveHoverCardPositioningProps = Pick<
  PreviewCardPrimitive.Positioner.Props,
  "align" | "alignOffset" | "side" | "sideOffset"
>

export type ResponsiveHoverCardHoverProps = Pick<
  PreviewCardPrimitive.Trigger.Props,
  "delay" | "closeDelay"
> & {
  readonly openOnHover?: boolean | undefined
}

export const RESPONSIVE_HOVER_CARD_DEFAULT_MODAL: Readonly<
  Record<ResponsiveHoverCardSurface, OverlayModalMode>
> = Object.freeze({
  "hover-card": false,
  popover: false,
  drawer: true,
  sheet: true,
})

const DEFAULT_HOVER_DELAY = 600
const DEFAULT_HOVER_CLOSE_DELAY = 300

type HoverCardVariantKey =
  | "hover-card"
  | "popover"
  | `drawer:${EdgeDirection}`
  | `sheet:${EdgeDirection}`

type AdaptedPopoverVariantKey = Exclude<HoverCardVariantKey, "hover-card">

const RESOLVED_HOVER_CARD_VARIANTS: Readonly<
  Record<
    HoverCardVariantKey,
    ResolvedSurfaceVariant<ResponsiveHoverCardSurface>
  >
> = Object.freeze({
  "hover-card": Object.freeze({ surface: "hover-card" } as const),
  popover: Object.freeze({ surface: "popover" } as const),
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

const PINNED_HOVER_CARD_CONTROLLER_MAPS: Readonly<
  Record<
    HoverCardVariantKey,
    ResponsiveSurfaceMap<ResponsiveHoverCardSurface, string>
  >
> = Object.freeze({
  "hover-card": Object.freeze({ base: "hover-card" } as const),
  popover: Object.freeze({ base: "popover" } as const),
  "drawer:bottom": Object.freeze({
    base: Object.freeze({ surface: "drawer", edge: "bottom" } as const),
  }),
  "drawer:top": Object.freeze({
    base: Object.freeze({ surface: "drawer", edge: "top" } as const),
  }),
  "drawer:left": Object.freeze({
    base: Object.freeze({ surface: "drawer", edge: "left" } as const),
  }),
  "drawer:right": Object.freeze({
    base: Object.freeze({ surface: "drawer", edge: "right" } as const),
  }),
  "sheet:bottom": Object.freeze({
    base: Object.freeze({ surface: "sheet", edge: "bottom" } as const),
  }),
  "sheet:top": Object.freeze({
    base: Object.freeze({ surface: "sheet", edge: "top" } as const),
  }),
  "sheet:left": Object.freeze({
    base: Object.freeze({ surface: "sheet", edge: "left" } as const),
  }),
  "sheet:right": Object.freeze({
    base: Object.freeze({ surface: "sheet", edge: "right" } as const),
  }),
})

const PINNED_ADAPTED_POPOVER_MAPS: Readonly<
  Record<
    AdaptedPopoverVariantKey,
    ResponsiveSurfaceMap<ResponsivePopoverSurface, string>
  >
> = Object.freeze({
  popover: Object.freeze({ base: "popover" } as const),
  "drawer:bottom": Object.freeze({
    base: Object.freeze({ surface: "drawer", edge: "bottom" } as const),
  }),
  "drawer:top": Object.freeze({
    base: Object.freeze({ surface: "drawer", edge: "top" } as const),
  }),
  "drawer:left": Object.freeze({
    base: Object.freeze({ surface: "drawer", edge: "left" } as const),
  }),
  "drawer:right": Object.freeze({
    base: Object.freeze({ surface: "drawer", edge: "right" } as const),
  }),
  "sheet:bottom": Object.freeze({
    base: Object.freeze({ surface: "sheet", edge: "bottom" } as const),
  }),
  "sheet:top": Object.freeze({
    base: Object.freeze({ surface: "sheet", edge: "top" } as const),
  }),
  "sheet:left": Object.freeze({
    base: Object.freeze({ surface: "sheet", edge: "left" } as const),
  }),
  "sheet:right": Object.freeze({
    base: Object.freeze({ surface: "sheet", edge: "right" } as const),
  }),
})

function isResponsiveHoverCardSurface(
  value: string | null | undefined,
): value is ResponsiveHoverCardSurface {
  return (
    value === "hover-card" ||
    value === "popover" ||
    value === "drawer" ||
    value === "sheet"
  )
}

function getHoverCardVariantKey(
  resolved: ResolvedSurfaceVariant<ResponsiveHoverCardSurface>,
): HoverCardVariantKey {
  if (resolved.surface === "drawer") {
    return `drawer:${resolved.edge}`
  }
  if (resolved.surface === "sheet") {
    return `sheet:${resolved.edge}`
  }
  return resolved.surface
}

/**
 * Pure 2-stage Breakpoint x Input Capability resolver for `ResponsiveHoverCard`
 * and `ResponsiveLinkHoverCard`:
 * - Stage 1 Drawer and Sheet Surfaces are never downgraded regardless of
 *   Input Capability or `coarseSurface`.
 * - Stage 2 applies strictly when Stage 1 yields `"hover-card"` and
 *   `inputCapability === "coarse"`, returning a frozen singleton from the
 *   10-entry resolved variant table.
 */
const DEFAULT_HOVER_CARD_EDGE: ResponsiveConfig["defaultEdge"] = Object.freeze({
  drawer: "bottom",
  sheet: "right",
})

export function resolveHoverCardSurface(
  stage1: ResolvedSurfaceVariant<ResponsiveHoverCardStage1Surface>,
  inputCapability: InputCapability,
  coarseSurface: ResponsiveHoverCardCoarseSurface,
  defaultEdge: ResponsiveConfig["defaultEdge"] = DEFAULT_HOVER_CARD_EDGE,
): ResolvedSurfaceVariant<ResponsiveHoverCardSurface> {
  if (stage1.surface !== "hover-card" || inputCapability !== "coarse") {
    return stage1
  }

  if (coarseSurface === "hover-card") {
    return RESOLVED_HOVER_CARD_VARIANTS["hover-card"]
  }
  if (coarseSurface === "popover") {
    return RESOLVED_HOVER_CARD_VARIANTS.popover
  }
  if (coarseSurface === "drawer") {
    return RESOLVED_HOVER_CARD_VARIANTS[`drawer:${defaultEdge.drawer}`]
  }
  if (coarseSurface === "sheet") {
    return RESOLVED_HOVER_CARD_VARIANTS[`sheet:${defaultEdge.sheet}`]
  }
  if (coarseSurface.surface === "drawer") {
    const edge = coarseSurface.edge ?? defaultEdge.drawer
    return RESOLVED_HOVER_CARD_VARIANTS[`drawer:${edge}`]
  }
  const edge = coarseSurface.edge ?? defaultEdge.sheet
  return RESOLVED_HOVER_CARD_VARIANTS[`sheet:${edge}`]
}

/**
 * Pure anchor resolver for detached `ResponsiveOverlayHandle` usage on the
 * anchored `"hover-card"` Native Surface, delegating to Tier 1's shared
 * `resolveAnchoredTriggerId` contract.
 */
export function resolveHoverCardAnchorTriggerId(
  requestedTriggerId: string | null | undefined,
  detachedTriggerIds: readonly string[],
  inlineTriggerIds: readonly string[],
): string | null {
  return resolveAnchoredTriggerId(
    requestedTriggerId,
    detachedTriggerIds,
    inlineTriggerIds,
  )
}

function isVerticalDrawerCoarseSurface(
  coarseSurface: ResponsiveHoverCardCoarseSurface,
  defaultEdge: ResponsiveConfig["defaultEdge"],
): boolean {
  if (coarseSurface === "drawer") {
    return isVerticalEdge(defaultEdge.drawer)
  }
  if (typeof coarseSurface === "object" && coarseSurface.surface === "drawer") {
    return isVerticalEdge(coarseSurface.edge ?? defaultEdge.drawer)
  }
  return false
}

function isAnchorRenderElement(render: unknown): boolean {
  return isValidElement(render) && render.type === "a"
}

function isModifiedOrSecondaryClick(event: MouseEvent<HTMLElement>): boolean {
  return (
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  )
}

function preventBaseUIEvent(event: MouseEvent<HTMLElement>): void {
  const candidate = event as MouseEvent<HTMLElement> & {
    preventBaseUIHandler?: () => void
  }
  candidate.preventBaseUIHandler?.()
}

function focusElementFromFinalFocus(
  finalFocus: ResponsiveOverlayFinalFocus,
  fallbackElement: HTMLElement | null,
): void {
  if (finalFocus === false) {
    return
  }

  let target: HTMLElement | null
  if (typeof finalFocus === "function") {
    const result = finalFocus("keyboard")
    if (result === false) {
      return
    }
    if (result === true || result === null || result === undefined) {
      target = fallbackElement
    } else {
      target = result
    }
  } else if (finalFocus === true || finalFocus === undefined) {
    target = fallbackElement
  } else {
    target = finalFocus.current
  }

  if (target !== null && target.isConnected) {
    target.focus()
  }
}

type HoverCardRootKind = "entity" | "link"

interface ResponsiveHoverCardContextValue {
  readonly rootKind: HoverCardRootKind
  readonly surface: ResponsiveHoverCardSurface
  readonly edge: EdgeDirection | undefined
  readonly open: boolean
  readonly hasHandle: boolean
  readonly overlayContext: ResponsiveOverlayContextValue<
    ResponsiveHoverCardSurface,
    unknown
  >
  readonly registerInlineTrigger: (triggerId: string) => () => void
  readonly registerPopupElement: (element: HTMLDivElement | null) => void
  readonly setContentFinalFocus: (
    finalFocus: ResponsiveOverlayFinalFocus,
  ) => void
  readonly resolveAdaptedFinalFocus: (
    userFinalFocus?: ResponsiveOverlayFinalFocus,
  ) => ResponsiveOverlayFinalFocus
  readonly closeHoverCard: () => void
}

const ResponsiveHoverCardContext =
  createContext<ResponsiveHoverCardContextValue | null>(null)

function useResponsiveHoverCardContext(
  partName: string,
): ResponsiveHoverCardContextValue {
  const context = use(ResponsiveHoverCardContext)
  if (context === null) {
    throw new Error(
      `${partName} must be used within ResponsiveHoverCard or ResponsiveLinkHoverCard.`,
    )
  }
  return context
}

export interface ResponsiveHoverCardProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> {
  readonly responsive?:
    ResponsiveOverlayInput<"hover-card", TBreakpoint> | undefined
  readonly coarseSurface?: ResponsiveHoverCardCoarseSurface | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: ResponsiveHoverCardChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?: RefObject<ResponsiveHoverCardActions | null> | undefined
  readonly modal?: ResponsiveModalProp<ResponsivePopoverSurface> | undefined
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly drawerProps?: ResponsiveHoverCardDrawerProps | undefined
  readonly sheetProps?: ResponsiveHoverCardSheetProps | undefined
  readonly children?:
    ReactNode | ResponsiveOverlayPayloadRenderFn<Payload> | undefined
}

export type ResponsiveLinkHoverCardProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> = ResponsiveHoverCardProps<Payload, TBreakpoint>

interface ResponsiveHoverCardRootInternalProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> extends ResponsiveHoverCardProps<Payload, TBreakpoint> {
  readonly rootKind: HoverCardRootKind
  readonly effectiveCoarseSurface: ResponsiveHoverCardCoarseSurface
}

function ResponsiveHoverCardRoot<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>({
  rootKind,
  responsive,
  effectiveCoarseSurface,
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
}: ResponsiveHoverCardRootInternalProps<Payload, TBreakpoint>) {
  const config = useResponsiveConfig()
  const stage1 = useResponsiveSurface<
    ResponsiveHoverCardStage1Surface,
    TBreakpoint
  >(responsive, "hover-card")
  const inputCapability = useInputCapability()
  const resolved = resolveHoverCardSurface(
    stage1,
    inputCapability,
    effectiveCoarseSurface,
    config.defaultEdge,
  )
  const variantKey = getHoverCardVariantKey(resolved)
  const pinnedControllerMap = PINNED_HOVER_CARD_CONTROLLER_MAPS[variantKey]
  const surface = resolved.surface
  const edge = "edge" in resolved ? resolved.edge : undefined
  const isHoverCardSurface = surface === "hover-card"

  const [initialSurface] = useState<ResponsiveHoverCardSurface>(() => surface)
  const [allowAdaptedDefaultOpen, setAllowAdaptedDefaultOpen] = useState(
    () => !isHoverCardSurface,
  )
  if (allowAdaptedDefaultOpen && isHoverCardSurface) {
    setAllowAdaptedDefaultOpen(false)
  }

  const handleSnapshot = useResponsiveOverlayHandleSnapshot(handle)

  const { inlineTriggerIds, inlineTriggerIdsRef, registerInlineTrigger } =
    useInlineTriggerRegistry()

  const activeSurfaceRef = useRef<ResponsiveHoverCardSurface>(surface)
  const activePreviewCardHandleRef =
    useRef<PreviewCardPrimitive.Handle<Payload> | null>(null)
  const handleRef = useRef(handle)
  const popupElementRef = useRef<HTMLDivElement | null>(null)
  const contentFinalFocusRef = useRef<ResponsiveOverlayFinalFocus>(undefined)
  const warnedNoVerticalDrawerRef = useRef(false)

  const primitiveHandleAdapter = useMemo<
    ResponsiveOverlayHandleRootBridge<Payload>
  >(
    () => ({
      open(nextTriggerId) {
        if (activeSurfaceRef.current !== "hover-card") {
          return false
        }
        const previewCardHandle = activePreviewCardHandleRef.current
        const currentHandle = handleRef.current
        if (!previewCardHandle || !currentHandle) {
          return false
        }
        const anchorId = resolveHoverCardAnchorTriggerId(
          nextTriggerId,
          currentHandle.getTriggerIds(),
          inlineTriggerIdsRef.current,
        )
        if (anchorId === null) {
          return false
        }
        try {
          previewCardHandle.open(anchorId)
          return true
        } catch {
          return false
        }
      },
      openWithPayload() {
        if (activeSurfaceRef.current !== "hover-card") {
          return false
        }
        const previewCardHandle = activePreviewCardHandleRef.current
        const currentHandle = handleRef.current
        if (!previewCardHandle || !currentHandle) {
          return false
        }
        const anchorId = resolveHoverCardAnchorTriggerId(
          null,
          currentHandle.getTriggerIds(),
          inlineTriggerIdsRef.current,
        )
        if (anchorId === null) {
          return false
        }
        try {
          previewCardHandle.open(anchorId)
          return true
        } catch {
          return false
        }
      },
      close() {
        if (activeSurfaceRef.current !== "hover-card") {
          return false
        }
        const previewCardHandle = activePreviewCardHandleRef.current
        if (!previewCardHandle) {
          return false
        }
        previewCardHandle.close()
        return true
      },
    }),
    [inlineTriggerIdsRef],
  )

  // Only register the parent controller on `handle` while the native
  // `"hover-card"` Surface is active; on adapted Surfaces `<ResponsivePopover>`
  // owns the single active `handle` bridge so imperative calls never bypass
  // `onOpenChange`, `details.cancel()`, or Popover anchor resolution.
  const controllerHandle = isHoverCardSurface ? handle : undefined

  const controller = useResponsiveOverlayController<
    ResponsiveHoverCardSurface,
    ResponsiveHoverCardChangeEventDetails,
    Payload,
    string
  >({
    responsive: pinnedControllerMap,
    nativeSurface: "hover-card",
    open,
    defaultOpen:
      handle === undefined || initialSurface === "hover-card"
        ? defaultOpen
        : undefined,
    onOpenChange,
    modal,
    defaultModal: RESPONSIVE_HOVER_CARD_DEFAULT_MODAL,
    handle: controllerHandle,
    triggerId,
    componentName:
      rootKind === "link" ? "ResponsiveLinkHoverCard" : "ResponsiveHoverCard",
    actionsRef:
      isHoverCardSurface || handle === undefined ? actionsRef : undefined,
    primitiveHandleAdapter: controllerHandle
      ? primitiveHandleAdapter
      : undefined,
  })

  const effectiveOpen =
    open !== undefined
      ? open
      : handle !== undefined
        ? handleSnapshot.open
        : controller.open

  const prevSurfaceForSwapRef = useRef<ResponsiveHoverCardSurface>(surface)
  const prevOpenForSwapRef = useRef<boolean>(effectiveOpen)
  const swappedWhileOpenRef = useRef<boolean>(false)

  useIsomorphicLayoutEffect(() => {
    if (prevSurfaceForSwapRef.current !== surface) {
      if (effectiveOpen) {
        swappedWhileOpenRef.current = true
      }
      prevSurfaceForSwapRef.current = surface
    }
    if (!prevOpenForSwapRef.current && effectiveOpen) {
      swappedWhileOpenRef.current = false
    }
    prevOpenForSwapRef.current = effectiveOpen
  }, [effectiveOpen, surface])

  const previewCardHandle =
    handle && surface === "hover-card"
      ? handle.getPrimitiveHandle("hover-card", () =>
          PreviewCardPrimitive.createHandle<Payload>(),
        )
      : undefined

  useIsomorphicLayoutEffect(() => {
    handleRef.current = handle
    activeSurfaceRef.current = surface
    activePreviewCardHandleRef.current = previewCardHandle ?? null
  }, [handle, previewCardHandle, surface])

  // Validate drawerProps.snapPoints against the full Stage 1 + Stage 2 surface
  // space so ResponsivePopover's single-entry pinned map never emits a false
  // warning when a vertical Drawer exists on another Breakpoint or coarseSurface.
  const hasConfiguredSnapPoints =
    drawerProps?.snapPoints != null && drawerProps.snapPoints.length > 0

  const stage1Compiled = compileResponsiveTable<
    ResponsiveHoverCardStage1Surface,
    Readonly<Record<string, string>>
  >(responsive, "hover-card", config)

  let hasAnyVerticalDrawer = isVerticalDrawerCoarseSurface(
    effectiveCoarseSurface,
    config.defaultEdge,
  )
  if (!hasAnyVerticalDrawer) {
    for (const variant of Object.values(stage1Compiled.table)) {
      if (
        variant.surface === "drawer" &&
        "edge" in variant &&
        isVerticalEdge(variant.edge)
      ) {
        hasAnyVerticalDrawer = true
        break
      }
    }
  }

  useEffect(() => {
    if (
      !isDevEnvironment() ||
      !hasConfiguredSnapPoints ||
      hasAnyVerticalDrawer ||
      warnedNoVerticalDrawerRef.current
    ) {
      return
    }
    warnedNoVerticalDrawerRef.current = true
    const name =
      rootKind === "link" ? "ResponsiveLinkHoverCard" : "ResponsiveHoverCard"
    console.warn(
      `[shadcn-extended] ${name}: \`snapPoints\` is only supported on vertical Drawer edges ("bottom" or "top"), but no configured Breakpoint or \`coarseSurface\` resolves to a vertical Drawer. \`snapPoints\` props have been ignored.`,
    )
  }, [hasAnyVerticalDrawer, hasConfiguredSnapPoints, rootKind])

  const detachedTriggerIds = handle ? handle.getTriggerIds() : []
  const resolvedHoverCardAnchorId =
    handle !== undefined && surface === "hover-card"
      ? resolveHoverCardAnchorTriggerId(
          controller.triggerId,
          detachedTriggerIds,
          inlineTriggerIds,
        )
      : controller.triggerId

  const canAnchorHoverCard =
    handle === undefined ||
    surface !== "hover-card" ||
    resolvedHoverCardAnchorId !== null

  useIsomorphicLayoutEffect(() => {
    if (handle === undefined || surface !== "hover-card" || !controller.open) {
      return
    }
    const anchorId = resolveHoverCardAnchorTriggerId(
      controller.triggerId,
      handle.getTriggerIds(),
      inlineTriggerIdsRef.current,
    )
    if (anchorId !== null) {
      return
    }
    if (isDevEnvironment()) {
      const name =
        rootKind === "link" ? "ResponsiveLinkHoverCard" : "ResponsiveHoverCard"
      console.warn(
        `[shadcn-extended] ${name}: Cannot open anchored "hover-card" Surface without a mounted trigger. Pass a mounted trigger id to \`handle.open(triggerId)\` or mount a single trigger as fallback; closing gracefully.`,
      )
    }
    controller.contextValue.actions.close()
  }, [
    controller.contextValue.actions,
    controller.open,
    controller.triggerId,
    handle,
    inlineTriggerIds,
    inlineTriggerIdsRef,
    rootKind,
    surface,
  ])

  const getFallbackTriggerElement = useCallback((): HTMLElement | null => {
    if (handle !== undefined) {
      const snap = handle.getSnapshot()
      if (!snap.openedWithoutTrigger && snap.activeTriggerId !== null) {
        const triggerEl = handle.getTrigger(snap.activeTriggerId)?.element
        if (
          triggerEl !== null &&
          triggerEl !== undefined &&
          triggerEl.isConnected
        ) {
          return triggerEl
        }
      }
    }
    const inlineEl = controller.contextValue.meta.triggerRef.current
    if (inlineEl !== null && inlineEl.isConnected) {
      return inlineEl
    }
    return null
  }, [controller.contextValue.meta.triggerRef, handle])

  const restoreHoverCardFocusIfNeeded = useCallback(
    (forceRestore: boolean) => {
      if (typeof document === "undefined") {
        return
      }
      const popupEl = popupElementRef.current
      const focusInsidePopup =
        popupEl !== null && popupEl.contains(document.activeElement)
      if (!forceRestore && !focusInsidePopup) {
        return
      }
      const resolvedFinalFocus = controller.contextValue.meta.resolveFinalFocus(
        contentFinalFocusRef.current,
      )
      const fallbackTrigger = getFallbackTriggerElement()
      const restore = () => {
        focusElementFromFinalFocus(resolvedFinalFocus, fallbackTrigger)
      }
      if (typeof queueMicrotask === "function") {
        queueMicrotask(restore)
      } else {
        restore()
      }
    },
    [controller.contextValue.meta, getFallbackTriggerElement],
  )

  const handleHoverCardOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: PreviewCardPrimitive.Root.ChangeEventDetails,
    ) => {
      const shouldRestoreFocus =
        !nextOpen &&
        (eventDetails.reason === "escape-key" ||
          eventDetails.reason === "imperative-action")
      controller.onOpenChange(nextOpen, eventDetails)
      if (shouldRestoreFocus && !eventDetails.isCanceled) {
        restoreHoverCardFocusIfNeeded(true)
      }
    },
    [controller, restoreHoverCardFocusIfNeeded],
  )

  const closeHoverCard = useCallback(() => {
    if (controller.actionsRef.current !== null) {
      controller.actionsRef.current.close()
      return
    }
    controller.contextValue.actions.close()
  }, [controller.actionsRef, controller.contextValue.actions])

  const registerPopupElement = useCallback((element: HTMLDivElement | null) => {
    popupElementRef.current = element
  }, [])

  const setContentFinalFocus = useCallback(
    (finalFocus: ResponsiveOverlayFinalFocus) => {
      contentFinalFocusRef.current = finalFocus
    },
    [],
  )

  const adaptedSwapFinalFocus = useCallback<
    Exclude<
      ResponsiveOverlayFinalFocus,
      boolean | RefObject<HTMLElement | null> | undefined
    >
  >(() => {
    if (!swappedWhileOpenRef.current) {
      return true
    }
    const fallbackTrigger = getFallbackTriggerElement()
    if (fallbackTrigger !== null) {
      return fallbackTrigger
    }
    return true
  }, [getFallbackTriggerElement])

  const resolveAdaptedFinalFocus = useCallback(
    (
      userFinalFocus?: ResponsiveOverlayFinalFocus,
    ): ResponsiveOverlayFinalFocus => {
      if (userFinalFocus !== undefined) {
        return userFinalFocus
      }
      return adaptedSwapFinalFocus
    },
    [adaptedSwapFinalFocus],
  )

  const hoverCardContextValue = useMemo<ResponsiveHoverCardContextValue>(
    () => ({
      rootKind,
      surface,
      edge,
      open: effectiveOpen,
      hasHandle: handle !== undefined,
      overlayContext: controller.contextValue as ResponsiveOverlayContextValue<
        ResponsiveHoverCardSurface,
        unknown
      >,
      registerInlineTrigger,
      registerPopupElement,
      setContentFinalFocus,
      resolveAdaptedFinalFocus,
      closeHoverCard,
    }),
    [
      closeHoverCard,
      controller.contextValue,
      edge,
      effectiveOpen,
      handle,
      registerInlineTrigger,
      registerPopupElement,
      resolveAdaptedFinalFocus,
      rootKind,
      setContentFinalFocus,
      surface,
    ],
  )

  const hoverCardOpen =
    isHoverCardSurface && !canAnchorHoverCard ? false : controller.open
  const hoverCardTriggerId =
    handle !== undefined ? resolvedHoverCardAnchorId : controller.triggerId

  const forwardedDrawerProps: ResponsivePopoverDrawerProps | undefined =
    surface === "drawer" && drawerProps !== undefined
      ? edge !== undefined && isVerticalEdge(edge)
        ? drawerProps
        : {
            showSwipeHandle: drawerProps.showSwipeHandle,
            disablePointerDismissal: drawerProps.disablePointerDismissal,
          }
      : undefined

  return (
    <ResponsiveHoverCardContext value={hoverCardContextValue}>
      {isHoverCardSurface ? (
        <ResponsiveOverlayProvider value={controller.contextValue}>
          <HoverCard
            open={hoverCardOpen}
            onOpenChange={handleHoverCardOpenChange}
            onOpenChangeComplete={onOpenChangeComplete}
            actionsRef={controller.actionsRef}
            handle={
              previewCardHandle as
                PreviewCardPrimitive.Handle<unknown> | undefined
            }
            triggerId={hoverCardTriggerId}
            defaultTriggerId={defaultTriggerId}
          >
            {controller.renderPayloadChildren(children)}
          </HoverCard>
        </ResponsiveOverlayProvider>
      ) : (
        <ResponsivePopover
          responsive={
            PINNED_ADAPTED_POPOVER_MAPS[variantKey as AdaptedPopoverVariantKey]
          }
          open={handle !== undefined ? open : controller.open}
          defaultOpen={
            handle !== undefined && allowAdaptedDefaultOpen
              ? defaultOpen
              : undefined
          }
          onOpenChange={
            handle !== undefined ? onOpenChange : controller.onOpenChange
          }
          onOpenChangeComplete={onOpenChangeComplete}
          actionsRef={handle !== undefined ? actionsRef : controller.actionsRef}
          modal={modal}
          handle={handle}
          triggerId={handle !== undefined ? triggerId : controller.triggerId}
          defaultTriggerId={defaultTriggerId}
          drawerProps={forwardedDrawerProps}
          sheetProps={surface === "sheet" ? sheetProps : undefined}
        >
          {children}
        </ResponsivePopover>
      )}
    </ResponsiveHoverCardContext>
  )
}

/**
 * 2-axis Breakpoint x Input Capability overlay for non-link entity previews
 * (author badges, `@mention` chips). Defaults to `responsive="md"` (via
 * `ResponsiveConfig.defaultResponsive`) and `coarseSurface="popover"`,
 * rendering a semantic `<button type="button">` trigger across all four
 * Surfaces.
 */
export function ResponsiveHoverCard<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>({
  coarseSurface = "popover",
  ...props
}: ResponsiveHoverCardProps<Payload, TBreakpoint>) {
  return (
    <ResponsiveHoverCardRoot
      rootKind="entity"
      effectiveCoarseSurface={coarseSurface}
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
export function ResponsiveLinkHoverCard<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>({
  responsive = "base" as ResponsiveOverlayInput<"hover-card", TBreakpoint>,
  coarseSurface = "hover-card",
  ...props
}: ResponsiveLinkHoverCardProps<Payload, TBreakpoint>) {
  return (
    <ResponsiveHoverCardRoot
      rootKind="link"
      responsive={responsive}
      effectiveCoarseSurface={coarseSurface}
      {...props}
    />
  )
}

export type ResponsiveHoverCardTriggerState = ResponsivePopoverTriggerState

export interface ResponsiveHoverCardTriggerProps<Payload = unknown>
  extends
    Omit<ComponentProps<"a">, "className" | "style" | "ref" | "onClick">,
    ResponsiveHoverCardHoverProps {
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
  readonly payload?: Payload | undefined
  readonly disabled?: boolean | undefined
  readonly nativeButton?: boolean | undefined
  readonly ref?: Ref<HTMLElement> | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
  readonly className?:
    | string
    | ((state: ResponsiveHoverCardTriggerState) => string | undefined)
    | undefined
  readonly style?:
    | CSSProperties
    | ((state: ResponsiveHoverCardTriggerState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ((
        props: HTMLAttributes<HTMLElement>,
        state: ResponsiveHoverCardTriggerState,
      ) => ReactElement)
    | undefined
}

interface HoverCardNativeTriggerProps<
  Payload,
> extends ResponsiveHoverCardTriggerProps<Payload> {
  readonly rootKind: HoverCardRootKind
  readonly hoverCardContext: ResponsiveHoverCardContextValue | null
}

function HoverCardNativeTrigger<Payload>({
  rootKind,
  hoverCardContext,
  handle: handleProp,
  id: idProp,
  payload,
  delay = DEFAULT_HOVER_DELAY,
  closeDelay = DEFAULT_HOVER_CLOSE_DELAY,
  openOnHover: _openOnHover,
  nativeButton: _nativeButton,
  href,
  render,
  ref,
  ...props
}: HoverCardNativeTriggerProps<Payload>) {
  const { triggerId: effectiveId, triggerRef: mergedRef } =
    useDetachedOverlayTrigger<Payload, HTMLElement>({
      handle: handleProp,
      id: idProp,
      payload,
      overlayContext: hoverCardContext?.overlayContext ?? null,
      userRef: ref,
    })

  const previewCardHandle = handleProp
    ? handleProp.getPrimitiveHandle("hover-card", () =>
        PreviewCardPrimitive.createHandle<Payload>(),
      )
    : undefined

  const resolvedRender =
    render !== undefined
      ? render
      : rootKind === "entity"
        ? ((<button type="button" />) as ReactElement)
        : undefined

  const shouldForwardHref = rootKind === "link" || render !== undefined

  return (
    <HoverCardTrigger
      ref={mergedRef}
      id={effectiveId}
      handle={
        previewCardHandle as PreviewCardPrimitive.Handle<unknown> | undefined
      }
      payload={payload}
      delay={delay}
      closeDelay={closeDelay}
      href={shouldForwardHref ? href : undefined}
      render={resolvedRender as PreviewCardPrimitive.Trigger.Props["render"]}
      data-surface="hover-card"
      {...(props as Omit<
        PreviewCardPrimitive.Trigger.Props,
        | "ref"
        | "id"
        | "handle"
        | "payload"
        | "delay"
        | "closeDelay"
        | "href"
        | "render"
      >)}
    />
  )
}

interface HoverCardAdaptedTriggerProps<
  Payload,
> extends ResponsiveHoverCardTriggerProps<Payload> {
  readonly rootKind: HoverCardRootKind
  readonly activeSurface: ResponsivePopoverSurface
  readonly hoverCardContext: ResponsiveHoverCardContextValue | null
}

function HoverCardAdaptedTrigger<Payload>({
  rootKind,
  activeSurface,
  hoverCardContext,
  handle: handleProp,
  id: idProp,
  payload,
  openOnHover,
  delay = DEFAULT_HOVER_DELAY,
  closeDelay = DEFAULT_HOVER_CLOSE_DELAY,
  nativeButton,
  href,
  render,
  onClick,
  ref,
  ...props
}: HoverCardAdaptedTriggerProps<Payload>) {
  const isDetached = handleProp !== undefined
  const setHoverCardTriggerElement =
    !isDetached && hoverCardContext !== null
      ? hoverCardContext.overlayContext.actions.setTriggerElement
      : undefined

  const mergedAdaptedRef = useCallback(
    (node: HTMLElement | null) => {
      mergeRefs<HTMLElement>(setHoverCardTriggerElement, ref)(node)
    },
    [ref, setHoverCardTriggerElement],
  )

  const handleLinkClick = useCallback(
    (event: MouseEvent<HTMLElement>) => {
      onClick?.(event)
      if (isModifiedOrSecondaryClick(event)) {
        preventBaseUIEvent(event)
        return
      }
      if (!event.defaultPrevented) {
        event.preventDefault()
      }
    },
    [onClick],
  )

  const resolvedRender =
    rootKind === "link" ? (render ?? ((<a />) as ReactElement)) : render
  const resolvedNativeButton =
    rootKind === "link" ? (nativeButton ?? false) : nativeButton
  const resolvedOnClick = rootKind === "link" ? handleLinkClick : onClick
  const shouldForwardHref = rootKind === "link" || render !== undefined

  return (
    <ResponsivePopoverTrigger
      ref={mergedAdaptedRef}
      handle={handleProp}
      id={idProp}
      payload={payload}
      openOnHover={
        activeSurface === "popover" ? (openOnHover ?? true) : undefined
      }
      delay={activeSurface === "popover" ? delay : undefined}
      closeDelay={activeSurface === "popover" ? closeDelay : undefined}
      nativeButton={resolvedNativeButton}
      render={resolvedRender}
      onClick={resolvedOnClick}
      {...(shouldForwardHref && href !== undefined ? { href } : {})}
      {...(props as Omit<
        ResponsivePopoverTriggerProps<Payload>,
        | "ref"
        | "handle"
        | "id"
        | "payload"
        | "openOnHover"
        | "delay"
        | "closeDelay"
        | "nativeButton"
        | "render"
        | "onClick"
      >)}
    />
  )
}

/**
 * Trigger for `ResponsiveHoverCard` and `ResponsiveLinkHoverCard` (supporting
 * both inline and detached `handle` usage):
 * - Under `<ResponsiveHoverCard>`: renders semantic `<button type="button">`
 *   across all 4 Surfaces and warns in dev if passed `href` or an `<a>` render.
 * - Under `<ResponsiveLinkHoverCard>`: preserves native `<a href>` on
 *   `"hover-card"`, and on opted-in `"popover" | "drawer" | "sheet"` renders
 *   `<a href>` with `nativeButton={false}` while intercepting only unmodified
 *   primary clicks (`preventDefault()`).
 */
export function ResponsiveHoverCardTrigger<Payload = unknown>(
  props: ResponsiveHoverCardTriggerProps<Payload>,
) {
  const hoverCardContext = use(ResponsiveHoverCardContext)
  const detachedSnapshot = useResponsiveOverlayHandleSnapshot(props.handle)
  const generatedInlineId = useId()
  const warnedEntityLinkRef = useRef(false)

  if (hoverCardContext === null && props.handle === undefined) {
    throw new Error(
      "ResponsiveHoverCardTrigger must be used within ResponsiveHoverCard, ResponsiveLinkHoverCard, or provided with a handle.",
    )
  }

  const isDetached = props.handle !== undefined
  const needsStableInlineId =
    !isDetached && (hoverCardContext?.hasHandle ?? false)
  const stableId =
    props.id ?? (needsStableInlineId ? generatedInlineId : undefined)
  const registerInlineTrigger = hoverCardContext?.registerInlineTrigger

  useIsomorphicLayoutEffect(() => {
    if (
      !needsStableInlineId ||
      registerInlineTrigger === undefined ||
      stableId === undefined
    ) {
      return
    }
    return registerInlineTrigger(stableId)
  }, [needsStableInlineId, registerInlineTrigger, stableId])

  const activeSurface: ResponsiveHoverCardSurface =
    !isDetached && hoverCardContext !== null
      ? hoverCardContext.surface
      : isResponsiveHoverCardSurface(detachedSnapshot.activeSurface)
        ? detachedSnapshot.activeSurface
        : "hover-card"

  const inferredDetachedKind: HoverCardRootKind =
    props.href !== undefined || isAnchorRenderElement(props.render)
      ? "link"
      : "entity"
  const rootKind: HoverCardRootKind =
    !isDetached && hoverCardContext !== null
      ? hoverCardContext.rootKind
      : inferredDetachedKind

  const hasDisallowedEntityLink =
    !isDetached &&
    hoverCardContext?.rootKind === "entity" &&
    (props.href !== undefined || isAnchorRenderElement(props.render))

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
      "[shadcn-extended] ResponsiveHoverCard: Received an `<a>` / `href` trigger inside <ResponsiveHoverCard>. Use <ResponsiveLinkHoverCard> for link previews so coarse touch taps navigate natively without double-tap traps.",
    )
  }, [hasDisallowedEntityLink])

  if (activeSurface === "hover-card") {
    return (
      <HoverCardNativeTrigger
        rootKind={rootKind}
        hoverCardContext={hoverCardContext}
        {...props}
        id={stableId}
      />
    )
  }

  return (
    <HoverCardAdaptedTrigger
      rootKind={rootKind}
      activeSurface={activeSurface}
      hoverCardContext={hoverCardContext}
      {...props}
      id={stableId}
    />
  )
}

export interface ResponsiveHoverCardContentProps
  extends
    Omit<ComponentProps<"div">, "className" | "style" | "ref">,
    ResponsiveHoverCardPositioningProps {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly showCloseButton?: boolean | undefined
  readonly initialFocus?: ComponentProps<
    typeof ResponsivePopoverContent
  >["initialFocus"]
  readonly finalFocus?: ResponsiveOverlayFinalFocus
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: ResponsiveHoverCardPopupState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ((
        props: HTMLAttributes<HTMLDivElement>,
        state: ResponsiveHoverCardPopupState,
      ) => ReactElement)
    | undefined
}

export type ResponsiveHoverCardPopupState = ResponsivePopoverPopupState

/**
 * Adaptive content container for `ResponsiveHoverCard` and
 * `ResponsiveLinkHoverCard`:
 * - `"hover-card"`: renders unmodified host `HoverCardContent` (`w-64`,
 *   `side="bottom"`, `sideOffset={4}`, `align="center"`, `alignOffset={4}`).
 * - `"popover"`: delegates to Tier 1 `ResponsivePopoverContent` merging `w-64`
 *   and preserving positioning defaults.
 * - `"drawer"` / `"sheet"`: delegates to Tier 1 `ResponsivePopoverContent`
 *   stripping positioning props and inheriting `VirtualKeyboardProvider`,
 *   `:has()` scroll/safe-area shell, and 3-tier accessible naming.
 */
export function ResponsiveHoverCardContent({
  side = "bottom",
  sideOffset = 4,
  align = "center",
  alignOffset = 4,
  showCloseButton = true,
  initialFocus,
  finalFocus,
  className,
  style,
  render,
  ref,
  children,
  ...props
}: ResponsiveHoverCardContentProps) {
  const hoverCardContext = useResponsiveHoverCardContext(
    "ResponsiveHoverCardContent",
  )
  const popupRef = useRef<HTMLDivElement | null>(null)
  const warnedMissingLinkRef = useRef(false)

  useIsomorphicLayoutEffect(() => {
    hoverCardContext.setContentFinalFocus(finalFocus)
  }, [finalFocus, hoverCardContext])

  const mergedPopupRef = useCallback(
    (node: HTMLDivElement | null) => {
      popupRef.current = node
      hoverCardContext.registerPopupElement(node)
      mergeRefs<HTMLDivElement>(ref)(node)
    },
    [hoverCardContext, ref],
  )

  useEffect(() => {
    if (
      !isDevEnvironment() ||
      hoverCardContext.rootKind !== "link" ||
      hoverCardContext.surface === "hover-card" ||
      !hoverCardContext.open ||
      warnedMissingLinkRef.current
    ) {
      return
    }

    const check = () => {
      if (warnedMissingLinkRef.current) {
        return
      }
      const element = popupRef.current
      if (!element) {
        return
      }
      const reachableLink = element.querySelector(
        'a[href]:not([aria-hidden="true"]):not([hidden]), [role="link"]:not([aria-hidden="true"]):not([hidden])',
      )
      if (reachableLink === null) {
        warnedMissingLinkRef.current = true
        console.warn(
          '[shadcn-extended] ResponsiveLinkHoverCard: Opened adapted popup is missing a reachable `<a href>` or `[role="link"]`. Render a link inside <ResponsiveHoverCardContent> so touch users can navigate after primary click interception.',
        )
      }
    }

    if (typeof requestAnimationFrame === "function") {
      const frameId = requestAnimationFrame(check)
      return () => {
        cancelAnimationFrame(frameId)
      }
    }

    check()
    return undefined
  }, [
    hoverCardContext.open,
    hoverCardContext.rootKind,
    hoverCardContext.surface,
  ])

  if (hoverCardContext.surface === "hover-card") {
    return (
      <HoverCardContent
        ref={mergedPopupRef}
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        data-surface="hover-card"
        className={className}
        style={style as PreviewCardPrimitive.Popup.Props["style"]}
        render={render as PreviewCardPrimitive.Popup.Props["render"]}
        {...props}
      >
        {children}
      </HoverCardContent>
    )
  }

  const resolvedFinalFocus =
    hoverCardContext.resolveAdaptedFinalFocus(finalFocus)

  if (hoverCardContext.surface === "popover") {
    return (
      <ResponsivePopoverContent
        ref={mergedPopupRef}
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        initialFocus={initialFocus}
        finalFocus={resolvedFinalFocus}
        className={cn("w-64", className)}
        style={style}
        render={render}
        {...props}
      >
        {children}
      </ResponsivePopoverContent>
    )
  }

  return (
    <ResponsivePopoverContent
      ref={mergedPopupRef}
      showCloseButton={showCloseButton}
      initialFocus={initialFocus}
      finalFocus={resolvedFinalFocus}
      className={className}
      style={style}
      render={render}
      {...props}
    >
      {children}
    </ResponsivePopoverContent>
  )
}

export type ResponsiveHoverCardHeaderProps = ComponentProps<"div">

export function ResponsiveHoverCardHeader({
  className,
  ...props
}: ResponsiveHoverCardHeaderProps) {
  const { surface } = useResponsiveHoverCardContext("ResponsiveHoverCardHeader")

  if (surface === "hover-card") {
    return (
      <div
        data-slot="responsive-hover-card-header"
        data-surface="hover-card"
        className={cn("flex flex-col gap-0.5 text-sm", className)}
        {...props}
      />
    )
  }

  return <ResponsivePopoverHeader className={className} {...props} />
}

export type ResponsiveHoverCardTitleProps = ComponentProps<"div">

/**
 * Title slot for `ResponsiveHoverCard` / `ResponsiveLinkHoverCard`:
 * - `"hover-card"`: renders a semantic `<div>` (zero stray heading inside a
 *   non-modal hover card).
 * - `"popover" | "drawer" | "sheet"`: delegates to `ResponsivePopoverTitle`
 *   for automatic `aria-labelledby` wiring on adapted dialog Surfaces.
 */
export function ResponsiveHoverCardTitle({
  className,
  ...props
}: ResponsiveHoverCardTitleProps) {
  const { surface } = useResponsiveHoverCardContext("ResponsiveHoverCardTitle")

  if (surface === "hover-card") {
    return (
      <div
        data-slot="responsive-hover-card-title"
        data-surface="hover-card"
        className={cn("font-medium", className)}
        {...props}
      />
    )
  }

  return (
    <ResponsivePopoverTitle
      className={className}
      {...(props as Omit<
        ComponentProps<typeof ResponsivePopoverTitle>,
        "className"
      >)}
    />
  )
}

export type ResponsiveHoverCardDescriptionProps = ComponentProps<"p">

export function ResponsiveHoverCardDescription({
  className,
  ...props
}: ResponsiveHoverCardDescriptionProps) {
  const { surface } = useResponsiveHoverCardContext(
    "ResponsiveHoverCardDescription",
  )

  if (surface === "hover-card") {
    return (
      <p
        data-slot="responsive-hover-card-description"
        data-surface="hover-card"
        className={cn("text-muted-foreground", className)}
        {...props}
      />
    )
  }

  return (
    <ResponsivePopoverDescription
      className={className}
      {...(props as Omit<
        ComponentProps<typeof ResponsivePopoverDescription>,
        "className"
      >)}
    />
  )
}

export type ResponsiveHoverCardBodyProps = ComponentProps<"div">

export function ResponsiveHoverCardBody({
  className,
  ...props
}: ResponsiveHoverCardBodyProps) {
  const { surface } = useResponsiveHoverCardContext("ResponsiveHoverCardBody")

  if (surface === "hover-card") {
    return (
      <div
        data-slot="responsive-hover-card-body"
        data-surface="hover-card"
        className={cn(
          "min-h-0 flex-1 overflow-y-auto overscroll-contain",
          className,
        )}
        {...props}
      />
    )
  }

  return <ResponsivePopoverBody className={className} {...props} />
}

export type ResponsiveHoverCardFooterProps = ComponentProps<"div">

export function ResponsiveHoverCardFooter({
  className,
  ...props
}: ResponsiveHoverCardFooterProps) {
  const { surface } = useResponsiveHoverCardContext("ResponsiveHoverCardFooter")

  if (surface === "hover-card") {
    return (
      <div
        data-slot="responsive-hover-card-footer"
        data-surface="hover-card"
        className={cn("flex items-center justify-end gap-2 pt-2", className)}
        {...props}
      />
    )
  }

  return <ResponsivePopoverFooter className={className} {...props} />
}

export type ResponsiveHoverCardCloseProps = ResponsivePopoverCloseProps

interface HoverCardNativeCloseProps extends ResponsiveHoverCardCloseProps {
  readonly onCloseHoverCard: () => void
}

function HoverCardNativeClose({
  disabled,
  onClick,
  render,
  nativeButton: _nativeButton,
  type,
  ref,
  onCloseHoverCard,
  ...elementProps
}: HoverCardNativeCloseProps) {
  const handleClick: NonNullable<ResponsiveHoverCardCloseProps["onClick"]> = (
    event,
  ) => {
    onClick?.(event)
    if (!event.defaultPrevented) {
      onCloseHoverCard()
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
      "data-slot": "responsive-hover-card-close",
      "data-surface": "hover-card",
      ...defaultButtonProps,
      ...(elementProps as Omit<
        ComponentProps<"button">,
        "type" | "disabled" | "onClick" | "ref"
      >),
      onClick: handleClick,
    },
  })
}

/**
 * Dismiss button across all four Surfaces:
 * - `"hover-card"`: closes via `actionsRef.current?.close()`.
 * - `"popover" | "drawer" | "sheet"`: delegates to `ResponsivePopoverClose`.
 */
export function ResponsiveHoverCardClose(props: ResponsiveHoverCardCloseProps) {
  const hoverCardContext = useResponsiveHoverCardContext(
    "ResponsiveHoverCardClose",
  )

  if (hoverCardContext.surface === "hover-card") {
    return (
      <HoverCardNativeClose
        onCloseHoverCard={hoverCardContext.closeHoverCard}
        {...props}
      />
    )
  }

  return <ResponsivePopoverClose {...props} />
}
