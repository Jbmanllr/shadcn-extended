"use client"

import {
  cloneElement,
  createContext,
  isValidElement,
  use,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  type ComponentProps,
  type CSSProperties,
  type HTMLAttributes,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import { PreviewCard as PreviewCardPrimitive } from "@base-ui/react/preview-card"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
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
  resolveAnchoredTriggerId,
  resolveOverlayTriggerSurface,
  useDetachedOverlayTrigger,
  useInlineTriggerRegistry,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useOverlayPrimitiveHandleBridge,
  useResponsiveOverlayController,
  useSyncOverlayPrimitiveHandle,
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
  type ResponsivePopoverDescriptionProps,
  type ResponsivePopoverDrawerProps,
  type ResponsivePopoverPopupState,
  type ResponsivePopoverSheetProps,
  type ResponsivePopoverSurface,
  type ResponsivePopoverTitleProps,
} from "@/components/ui/responsive-popover"
import { useResponsiveConfig } from "@/components/ui/responsive-provider"
import {
  useInputCapability,
  type InputCapability,
} from "@/hooks/use-input-capability"
import type {
  Breakpoint,
  EdgeDirection,
  OverlayModalMode,
  ResolvedSurfaceVariant,
  ResponsiveConfig,
  ResponsiveModalProp,
  ResponsiveOverlayInput,
  ResponsiveSurfaceMap,
  SurfaceEntry,
} from "@/lib/responsive-engine"
import {
  useResponsiveOverlayHandleSnapshot,
  type ResponsiveOverlayHandle,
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

const DEFAULT_ENTITY_TRIGGER_ELEMENT: ReactElement = (
  <ButtonPrimitive type="button" />
)
const DEFAULT_DISABLED_ENTITY_TRIGGER_ELEMENT: ReactElement = (
  <ButtonPrimitive type="button" disabled />
)
const DEFAULT_LINK_TRIGGER_ELEMENT: ReactElement = <a />

type HoverCardVariantKey =
  | "hover-card"
  | "popover"
  | `drawer:${EdgeDirection}`
  | `sheet:${EdgeDirection}`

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

const DEFAULT_HOVER_CARD_EDGE: ResponsiveConfig["defaultEdge"] = Object.freeze({
  drawer: "bottom",
  sheet: "right",
})

/**
 * Pure 2-stage Breakpoint x Input Capability resolver for `ResponsiveHoverCard`
 * and `ResponsiveLinkHoverCard`:
 * - Stage 1 Drawer and Sheet Surfaces are never downgraded regardless of
 *   Input Capability or `coarseSurface`.
 * - Stage 2 applies strictly when Stage 1 yields `"hover-card"` and
 *   `inputCapability === "coarse"`, returning a frozen singleton from the
 *   10-entry resolved variant table.
 */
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

function hasPreventBaseUIHandler(
  event: MouseEvent<HTMLElement>,
): event is MouseEvent<HTMLElement> & { preventBaseUIHandler: () => void } {
  return (
    "preventBaseUIHandler" in event &&
    typeof event.preventBaseUIHandler === "function"
  )
}

function isDisabledTriggerElement(trigger: Element | undefined): boolean {
  if (trigger === undefined) {
    return false
  }
  return (
    trigger.hasAttribute("data-trigger-disabled") ||
    trigger.hasAttribute("disabled") ||
    trigger.getAttribute("aria-disabled") === "true"
  )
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
  readonly overlayContext: ResponsiveOverlayContextValue<string, unknown>
  readonly registerInlineTrigger: (triggerId: string) => () => void
  readonly registerPopupElement: (element: HTMLDivElement | null) => void
  readonly setContentFinalFocus: (
    finalFocus: ResponsiveOverlayFinalFocus,
  ) => void
  readonly resolveFinalFocus: (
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
  const inputCapability = useInputCapability()
  const handleSnapshot = useResponsiveOverlayHandleSnapshot(handle)
  const { inlineTriggerIds, registerInlineTrigger } = useInlineTriggerRegistry()
  const primitiveHandleBridge = useOverlayPrimitiveHandleBridge<Payload>(handle)

  const popupElementRef = useRef<HTMLDivElement | null>(null)
  const contentFinalFocusRef = useRef<ResponsiveOverlayFinalFocus>(undefined)
  const warnedNoVerticalDrawerRef = useRef(false)

  const transformResolved = useCallback(
    (stage1: ResolvedSurfaceVariant<ResponsiveHoverCardStage1Surface>) =>
      resolveHoverCardSurface(
        stage1,
        inputCapability,
        effectiveCoarseSurface,
        config.defaultEdge,
      ),
    [config.defaultEdge, effectiveCoarseSurface, inputCapability],
  )

  const componentName =
    rootKind === "link" ? "ResponsiveLinkHoverCard" : "ResponsiveHoverCard"

  const controller = useResponsiveOverlayController<
    ResponsiveHoverCardStage1Surface,
    ResponsiveHoverCardChangeEventDetails,
    Payload,
    TBreakpoint,
    ResponsiveHoverCardSurface
  >({
    responsive,
    nativeSurface: "hover-card",
    transformResolved,
    open,
    defaultOpen,
    onOpenChange,
    modal,
    defaultModal: RESPONSIVE_HOVER_CARD_DEFAULT_MODAL,
    handle,
    triggerId,
    componentName,
    actionsRef,
    primitiveHandleAdapter: primitiveHandleBridge.adapter,
  })

  const {
    resolved,
    compiled,
    open: controllerOpen,
    triggerId: controllerTriggerId,
    actionsRef: controllerActionsRef,
    onOpenChange: controllerOnOpenChange,
    contextValue: controllerContextValue,
    renderPayloadChildren,
  } = controller
  const { close: closeOverlay } = controllerContextValue.actions
  const {
    triggerRef: controllerTriggerRef,
    resolveFinalFocus: controllerResolveFinalFocus,
  } = controllerContextValue.meta

  const surface = resolved.surface
  const edge = "edge" in resolved ? resolved.edge : undefined
  const isHoverCardSurface = surface === "hover-card"

  const previewCardHandle =
    handle !== undefined && surface === "hover-card"
      ? handle.getPrimitiveHandle("hover-card", () =>
          PreviewCardPrimitive.createHandle(),
        )
      : undefined
  const popoverHandle =
    handle !== undefined && surface === "popover"
      ? handle.getPrimitiveHandle("popover", () =>
          PopoverPrimitive.createHandle(),
        )
      : undefined
  const drawerHandle =
    handle !== undefined && surface === "drawer"
      ? handle.getPrimitiveHandle("drawer", () =>
          DrawerPrimitive.createHandle(),
        )
      : undefined
  const sheetHandle =
    handle !== undefined && surface === "sheet"
      ? handle.getPrimitiveHandle("sheet", () => DialogPrimitive.createHandle())
      : undefined

  const activePrimitiveHandle =
    previewCardHandle ?? popoverHandle ?? drawerHandle ?? sheetHandle ?? null

  useSyncOverlayPrimitiveHandle(primitiveHandleBridge, activePrimitiveHandle, {
    anchored: surface === "hover-card" || surface === "popover",
    inlineTriggerIds,
  })

  // Validate drawerProps.snapPoints against the full Stage 1 + Stage 2 surface
  // space using `controller.compiled` so ResponsivePopover's single-entry map
  // never emits a false warning when a vertical Drawer exists on another tier
  // or `coarseSurface`.
  const hasConfiguredSnapPoints =
    drawerProps?.snapPoints != null && drawerProps.snapPoints.length > 0

  let hasAnyVerticalDrawer = isVerticalDrawerCoarseSurface(
    effectiveCoarseSurface,
    config.defaultEdge,
  )
  if (!hasAnyVerticalDrawer) {
    for (const variant of Object.values(compiled.table)) {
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
    console.warn(
      `[shadcn-extended] ${componentName}: \`snapPoints\` is only supported on vertical Drawer edges ("bottom" or "top"), but no configured Breakpoint or \`coarseSurface\` resolves to a vertical Drawer. \`snapPoints\` props have been ignored.`,
    )
  }, [componentName, hasAnyVerticalDrawer, hasConfiguredSnapPoints])

  const resolvedHoverCardAnchorId =
    handle !== undefined && isHoverCardSurface
      ? resolveHoverCardAnchorTriggerId(
          controllerTriggerId,
          handle.getTriggerIds(),
          inlineTriggerIds,
        )
      : controllerTriggerId

  const canAnchorHoverCard =
    handle === undefined ||
    !isHoverCardSurface ||
    resolvedHoverCardAnchorId !== null

  useEffect(() => {
    if (handle === undefined || !isHoverCardSurface || !controllerOpen) {
      return
    }
    const anchorId = resolveHoverCardAnchorTriggerId(
      controllerTriggerId,
      handle.getTriggerIds(),
      inlineTriggerIds,
    )
    if (anchorId !== null) {
      return
    }
    if (isDevEnvironment()) {
      console.warn(
        `[shadcn-extended] ${componentName}: Cannot open anchored "hover-card" Surface without a mounted trigger. Pass a mounted trigger id to \`handle.open(triggerId)\` or mount a single trigger as fallback; closing gracefully.`,
      )
    }
    closeOverlay()
  }, [
    closeOverlay,
    componentName,
    controllerOpen,
    controllerTriggerId,
    handle,
    handleSnapshot.triggerCount,
    inlineTriggerIds,
    isHoverCardSurface,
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
    const inlineEl = controllerTriggerRef.current
    if (inlineEl !== null && inlineEl.isConnected) {
      return inlineEl
    }
    return null
  }, [controllerTriggerRef, handle])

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
      const resolvedFinalFocus = controllerResolveFinalFocus(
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
    [controllerResolveFinalFocus, getFallbackTriggerElement],
  )

  const handleHoverCardOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: PreviewCardPrimitive.Root.ChangeEventDetails,
    ) => {
      if (nextOpen && isDisabledTriggerElement(eventDetails.trigger)) {
        eventDetails.cancel()
        return
      }
      const shouldRestoreFocus =
        !nextOpen &&
        (eventDetails.reason === "escape-key" ||
          eventDetails.reason === "imperative-action")
      controllerOnOpenChange(nextOpen, eventDetails)
      if (shouldRestoreFocus && !eventDetails.isCanceled) {
        restoreHoverCardFocusIfNeeded(true)
      }
    },
    [controllerOnOpenChange, restoreHoverCardFocusIfNeeded],
  )

  const closeHoverCard = useCallback(() => {
    if (controllerActionsRef.current !== null) {
      controllerActionsRef.current.close()
      return
    }
    closeOverlay()
  }, [closeOverlay, controllerActionsRef])

  const registerPopupElement = useCallback((element: HTMLDivElement | null) => {
    popupElementRef.current = element
  }, [])

  const setContentFinalFocus = useCallback(
    (finalFocus: ResponsiveOverlayFinalFocus) => {
      contentFinalFocusRef.current = finalFocus
    },
    [],
  )

  const adaptedResponsive = useMemo<
    ResponsiveSurfaceMap<ResponsivePopoverSurface, string>
  >(() => {
    if (surface === "drawer") {
      return { base: { surface: "drawer", edge: edge ?? "bottom" } }
    }
    if (surface === "sheet") {
      return { base: { surface: "sheet", edge: edge ?? "right" } }
    }
    return { base: "popover" }
  }, [edge, surface])

  const hoverCardContextValue = useMemo<ResponsiveHoverCardContextValue>(
    () => ({
      rootKind,
      surface,
      edge,
      open: controllerOpen,
      hasHandle: handle !== undefined,
      overlayContext: controllerContextValue,
      registerInlineTrigger,
      registerPopupElement,
      setContentFinalFocus,
      resolveFinalFocus: controllerResolveFinalFocus,
      closeHoverCard,
    }),
    [
      closeHoverCard,
      controllerContextValue,
      controllerOpen,
      controllerResolveFinalFocus,
      edge,
      handle,
      registerInlineTrigger,
      registerPopupElement,
      rootKind,
      setContentFinalFocus,
      surface,
    ],
  )

  const hoverCardOpen =
    isHoverCardSurface && !canAnchorHoverCard ? false : controllerOpen
  const hoverCardTriggerId =
    handle !== undefined ? resolvedHoverCardAnchorId : controllerTriggerId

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
        <ResponsiveOverlayProvider value={controllerContextValue}>
          <HoverCard
            open={hoverCardOpen}
            onOpenChange={handleHoverCardOpenChange}
            onOpenChangeComplete={onOpenChangeComplete}
            actionsRef={controllerActionsRef}
            handle={previewCardHandle}
            triggerId={hoverCardTriggerId}
            defaultTriggerId={defaultTriggerId}
          >
            {renderPayloadChildren(children)}
          </HoverCard>
        </ResponsiveOverlayProvider>
      ) : (
        <ResponsivePopover
          responsive={adaptedResponsive}
          open={controllerOpen}
          onOpenChange={controllerOnOpenChange}
          onOpenChangeComplete={onOpenChangeComplete}
          actionsRef={controllerActionsRef}
          modal={modal}
          handle={handle}
          triggerId={controllerTriggerId}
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
  responsive,
  coarseSurface = "hover-card",
  ...props
}: ResponsiveLinkHoverCardProps<Payload, TBreakpoint>) {
  if (responsive === undefined) {
    return (
      <ResponsiveHoverCardRoot<Payload, Breakpoint>
        rootKind="link"
        responsive="base"
        effectiveCoarseSurface={coarseSurface}
        {...props}
      />
    )
  }

  return (
    <ResponsiveHoverCardRoot<Payload, TBreakpoint>
      rootKind="link"
      responsive={responsive}
      effectiveCoarseSurface={coarseSurface}
      {...props}
    />
  )
}

export interface ResponsiveHoverCardTriggerState {
  readonly open: boolean
  readonly disabled?: boolean | undefined
}

type AnchorOnlyAttributes = Pick<
  ComponentProps<"a">,
  | "download"
  | "href"
  | "hrefLang"
  | "ping"
  | "referrerPolicy"
  | "rel"
  | "target"
>

export interface ResponsiveHoverCardTriggerProps<Payload = unknown>
  extends
    Omit<HTMLAttributes<HTMLElement>, "className" | "style" | "onClick">,
    AnchorOnlyAttributes,
    ResponsiveHoverCardHoverProps {
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
  readonly payload?: Payload | undefined
  readonly disabled?: boolean | undefined
  readonly nativeButton?: boolean | undefined
  readonly type?: ComponentProps<"button">["type"] | undefined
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
    | ComponentRenderFn<HTMLProps, ResponsiveHoverCardTriggerState>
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
  disabled,
  type: _type,
  href,
  target,
  rel,
  download,
  hrefLang,
  ping,
  referrerPolicy,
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

  const previewCardHandle =
    handleProp !== undefined
      ? handleProp.getPrimitiveHandle("hover-card", () =>
          PreviewCardPrimitive.createHandle(),
        )
      : undefined

  const resolvedRender =
    render !== undefined
      ? render
      : rootKind === "entity"
        ? disabled
          ? DEFAULT_DISABLED_ENTITY_TRIGGER_ELEMENT
          : DEFAULT_ENTITY_TRIGGER_ELEMENT
        : undefined

  const shouldForwardHref = rootKind === "link" || render !== undefined
  const isNativeAnchor =
    rootKind === "link" &&
    (render === undefined || isAnchorRenderElement(render))

  return (
    <HoverCardTrigger
      ref={mergedRef}
      id={effectiveId}
      handle={previewCardHandle}
      payload={payload}
      delay={delay}
      closeDelay={closeDelay}
      href={shouldForwardHref ? href : undefined}
      target={shouldForwardHref ? target : undefined}
      rel={shouldForwardHref ? rel : undefined}
      download={shouldForwardHref ? download : undefined}
      hrefLang={shouldForwardHref ? hrefLang : undefined}
      ping={shouldForwardHref ? ping : undefined}
      referrerPolicy={shouldForwardHref ? referrerPolicy : undefined}
      render={resolvedRender}
      aria-disabled={
        isNativeAnchor && disabled ? "true" : props["aria-disabled"]
      }
      data-trigger-disabled={disabled ? "" : undefined}
      data-surface="hover-card"
      {...props}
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
  disabled,
  href,
  target,
  rel,
  download,
  hrefLang,
  ping,
  referrerPolicy,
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

  const mergedAdaptedRef = useMergedRefs<HTMLElement>(
    setHoverCardTriggerElement,
    ref,
  )

  const handleLinkClick = useCallback(
    (event: MouseEvent<HTMLElement>) => {
      onClick?.(event)
      if (isModifiedOrSecondaryClick(event)) {
        if (hasPreventBaseUIHandler(event)) {
          event.preventBaseUIHandler()
        }
        return
      }
      if (!event.defaultPrevented) {
        event.preventDefault()
      }
    },
    [onClick],
  )

  const shouldForwardHref = rootKind === "link" || render !== undefined
  const hasAnchorAttrs =
    shouldForwardHref &&
    (href !== undefined ||
      target !== undefined ||
      rel !== undefined ||
      download !== undefined ||
      hrefLang !== undefined ||
      ping !== undefined ||
      referrerPolicy !== undefined)

  const anchorAttrs: AnchorOnlyAttributes | undefined = hasAnchorAttrs
    ? {
        ...(href !== undefined ? { href } : {}),
        ...(target !== undefined ? { target } : {}),
        ...(rel !== undefined ? { rel } : {}),
        ...(download !== undefined ? { download } : {}),
        ...(hrefLang !== undefined ? { hrefLang } : {}),
        ...(ping !== undefined ? { ping } : {}),
        ...(referrerPolicy !== undefined ? { referrerPolicy } : {}),
      }
    : undefined

  let resolvedRender = render
  if (rootKind === "link" && render === undefined) {
    resolvedRender =
      anchorAttrs !== undefined ? (
        <a {...anchorAttrs} />
      ) : (
        DEFAULT_LINK_TRIGGER_ELEMENT
      )
  } else if (
    anchorAttrs !== undefined &&
    isValidElement<AnchorOnlyAttributes>(render)
  ) {
    resolvedRender = cloneElement(render, anchorAttrs)
  }

  const resolvedNativeButton =
    rootKind === "link" ? (nativeButton ?? false) : nativeButton
  const resolvedOnClick = rootKind === "link" ? handleLinkClick : onClick

  return (
    <ResponsivePopoverTrigger
      ref={mergedAdaptedRef}
      handle={handleProp}
      id={idProp}
      payload={payload}
      disabled={disabled}
      openOnHover={
        activeSurface === "popover" ? (openOnHover ?? true) : undefined
      }
      delay={activeSurface === "popover" ? delay : undefined}
      closeDelay={activeSurface === "popover" ? closeDelay : undefined}
      nativeButton={resolvedNativeButton}
      render={resolvedRender}
      onClick={resolvedOnClick}
      {...props}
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

  const { surface: activeSurface } = resolveOverlayTriggerSurface({
    isDetached,
    overlayContext: hoverCardContext?.overlayContext ?? null,
    handleSnapshot: detachedSnapshot,
    isSurface: isResponsiveHoverCardSurface,
    fallbackSurface: "hover-card",
  })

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

export type ResponsiveHoverCardPopupState = ResponsivePopoverPopupState

export interface ResponsiveHoverCardContentProps
  extends
    Omit<
      ComponentProps<typeof ResponsivePopoverContent>,
      "align" | "alignOffset" | "side" | "sideOffset"
    >,
    ResponsiveHoverCardPositioningProps {}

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
  const {
    rootKind,
    surface,
    open,
    setContentFinalFocus,
    registerPopupElement,
    resolveFinalFocus,
  } = useResponsiveHoverCardContext("ResponsiveHoverCardContent")
  const popupRef = useRef<HTMLDivElement | null>(null)
  const warnedMissingLinkRef = useRef(false)

  useIsomorphicLayoutEffect(() => {
    setContentFinalFocus(finalFocus)
  }, [finalFocus, setContentFinalFocus])

  const mergedPopupRef = useMergedRefs(popupRef, registerPopupElement, ref)

  useEffect(() => {
    if (
      !isDevEnvironment() ||
      rootKind !== "link" ||
      surface === "hover-card" ||
      !open ||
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
  }, [open, rootKind, surface])

  if (surface === "hover-card") {
    return (
      <HoverCardContent
        ref={mergedPopupRef}
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        data-surface="hover-card"
        className={className}
        style={style}
        render={render}
        {...props}
      >
        {children}
      </HoverCardContent>
    )
  }

  const resolvedFinalFocus = resolveFinalFocus(finalFocus)

  if (surface === "popover") {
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

export type ResponsiveHoverCardTitleProps = ResponsivePopoverTitleProps

function HoverCardNativeTitle({
  className,
  style,
  render,
  ref,
  ...props
}: ResponsiveHoverCardTitleProps) {
  const resolvedClassName =
    typeof className === "function" ? className({}) : className
  const resolvedStyle = typeof style === "function" ? style({}) : style

  return useRender({
    defaultTagName: "div",
    render,
    ref,
    props: {
      "data-slot": "responsive-hover-card-title",
      "data-surface": "hover-card",
      className: cn("font-medium", resolvedClassName),
      style: resolvedStyle,
      ...props,
    },
  })
}

/**
 * Title slot for `ResponsiveHoverCard` / `ResponsiveLinkHoverCard`:
 * - `"hover-card"`: renders a semantic `<div>` (zero stray heading inside a
 *   non-modal hover card), honoring `render`.
 * - `"popover" | "drawer" | "sheet"`: delegates to `ResponsivePopoverTitle`
 *   for automatic `aria-labelledby` wiring on adapted dialog Surfaces.
 */
export function ResponsiveHoverCardTitle(props: ResponsiveHoverCardTitleProps) {
  const { surface } = useResponsiveHoverCardContext("ResponsiveHoverCardTitle")

  if (surface === "hover-card") {
    return <HoverCardNativeTitle {...props} />
  }

  return <ResponsivePopoverTitle {...props} />
}

export type ResponsiveHoverCardDescriptionProps =
  ResponsivePopoverDescriptionProps

function HoverCardNativeDescription({
  className,
  style,
  render,
  ref,
  ...props
}: ResponsiveHoverCardDescriptionProps) {
  const resolvedClassName =
    typeof className === "function" ? className({}) : className
  const resolvedStyle = typeof style === "function" ? style({}) : style

  return useRender({
    defaultTagName: "p",
    render,
    ref,
    props: {
      "data-slot": "responsive-hover-card-description",
      "data-surface": "hover-card",
      className: cn("text-muted-foreground", resolvedClassName),
      style: resolvedStyle,
      ...props,
    },
  })
}

export function ResponsiveHoverCardDescription(
  props: ResponsiveHoverCardDescriptionProps,
) {
  const { surface } = useResponsiveHoverCardContext(
    "ResponsiveHoverCardDescription",
  )

  if (surface === "hover-card") {
    return <HoverCardNativeDescription {...props} />
  }

  return <ResponsivePopoverDescription {...props} />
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
  nativeButton = true,
  type,
  ref,
  onCloseHoverCard,
  ...elementProps
}: HoverCardNativeCloseProps) {
  const handleClick: NonNullable<ResponsiveHoverCardCloseProps["onClick"]> = (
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
      data-slot="responsive-hover-card-close"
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

/**
 * Dismiss button across all four Surfaces:
 * - `"hover-card"`: accessible Base UI button (`nativeButton={false}` aware)
 *   closing via `actionsRef.current?.close()`.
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
