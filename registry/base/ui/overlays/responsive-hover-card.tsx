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
  getDrawerPrimitiveHandle,
  getSheetPrimitiveHandle,
  isDevEnvironment,
  isVerticalEdge,
  resolveOverlayTriggerSurface,
  useAnchoredNativeTriggerGuard,
  useDetachedOverlayTrigger,
  useDevPostOpenCheck,
  useInlineTriggerRegistry,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useOverlayPrimitiveHandleBridge,
  useResponsiveOverlayController,
  useSyncOverlayPrimitiveHandle,
  type OverlayPrimitiveHandleLike,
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
import {
  useInputCapability,
  type InputCapability,
} from "@/hooks/use-input-capability"
import { responsiveConfig } from "@/lib/responsive-config"
import { useResponsiveConfig } from "@/lib/responsive-config-context"
import {
  resolveAdaptedSurfaceVariant,
  type Breakpoint,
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

const RESOLVED_HOVER_CARD_NATIVE_VARIANT: ResolvedSurfaceVariant<"hover-card"> =
  Object.freeze({ surface: "hover-card" } as const)

const RESOLVED_POPOVER_VARIANT: ResolvedSurfaceVariant<"popover"> =
  Object.freeze({ surface: "popover" } as const)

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

export function resolveHoverCardSurface(
  stage1: ResolvedSurfaceVariant<ResponsiveHoverCardStage1Surface>,
  inputCapability: InputCapability,
  coarseSurface: ResponsiveHoverCardCoarseSurface,
  defaultEdge: ResponsiveConfig["defaultEdge"] = responsiveConfig.defaultEdge,
): ResolvedSurfaceVariant<ResponsiveHoverCardSurface> {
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
  readonly open: boolean
  readonly hasHandle: boolean
  readonly overlayContext: ResponsiveOverlayContextValue<string, unknown>
  readonly registerInlineTrigger: (triggerId: string) => () => void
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

  const contentFinalFocusRef = useRef<ResponsiveOverlayFinalFocus>(undefined)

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

  const coarseResolvedVariant =
    effectiveCoarseSurface === "hover-card" ||
    effectiveCoarseSurface === "popover"
      ? undefined
      : resolveAdaptedSurfaceVariant(effectiveCoarseSurface, config.defaultEdge)
  const extraSnapSurfaces = useMemo(
    () =>
      coarseResolvedVariant !== undefined ? [coarseResolvedVariant] : undefined,
    [coarseResolvedVariant],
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
    extraSnapSurfaces,
    open,
    defaultOpen,
    onOpenChange,
    modal,
    defaultModal: RESPONSIVE_HOVER_CARD_DEFAULT_MODAL,
    handle,
    triggerId,
    drawerSnapPoints: drawerProps,
    componentName,
    actionsRef,
    primitiveHandleAdapter: primitiveHandleBridge.adapter,
  })

  const {
    resolved,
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
    handle !== undefined && isHoverCardSurface
      ? handle.getPrimitiveHandle("hover-card", () =>
          PreviewCardPrimitive.createHandle(),
        )
      : undefined

  // ResponsiveHoverCard's controller owns handle.attachRoot (parent layout effect runs after child ResponsivePopover),
  // so keep the bridge synced with the active primitive handle across all 4 surfaces.
  const activePrimitiveHandle: OverlayPrimitiveHandleLike<Payload> | null =
    isHoverCardSurface
      ? (previewCardHandle ?? null)
      : surface === "popover"
        ? (handle?.getPrimitiveHandle("popover", () =>
            PopoverPrimitive.createHandle(),
          ) ?? null)
        : (getDrawerPrimitiveHandle(handle, surface === "drawer") ??
          getSheetPrimitiveHandle(handle, surface === "sheet") ??
          null)

  useSyncOverlayPrimitiveHandle(primitiveHandleBridge, activePrimitiveHandle, {
    anchored: isHoverCardSurface || surface === "popover",
    inlineTriggerIds,
  })

  const {
    resolvedAnchorTriggerId: resolvedHoverCardAnchorId,
    canAnchor: canAnchorHoverCard,
  } = useAnchoredNativeTriggerGuard({
    handle,
    triggerCount: handleSnapshot.triggerCount,
    isAnchoredSurface: isHoverCardSurface,
    open: controllerOpen,
    triggerId: controllerTriggerId,
    inlineTriggerIds,
    closeOverlay,
    componentName,
    surfaceName: "hover-card",
  })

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

  const restoreHoverCardFocus = useCallback(() => {
    if (typeof document === "undefined") {
      return
    }
    const resolvedFinalFocus = controllerResolveFinalFocus(
      contentFinalFocusRef.current,
    )
    const fallbackTrigger = getFallbackTriggerElement()
    const restore = () => {
      focusElementFromFinalFocus(resolvedFinalFocus, fallbackTrigger)
    }
    // Base UI PreviewCard.Popup has no `finalFocus` prop; defer restoration until after close commit.
    if (typeof queueMicrotask === "function") {
      queueMicrotask(restore)
    } else {
      restore()
    }
  }, [controllerResolveFinalFocus, getFallbackTriggerElement])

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
        restoreHoverCardFocus()
      }
    },
    [controllerOnOpenChange, restoreHoverCardFocus],
  )

  const closeHoverCard = useCallback(() => {
    if (controllerActionsRef.current !== null) {
      controllerActionsRef.current.close()
      return
    }
    closeOverlay()
  }, [closeOverlay, controllerActionsRef])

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
      open: controllerOpen,
      hasHandle: handle !== undefined,
      overlayContext: controllerContextValue,
      registerInlineTrigger,
      setContentFinalFocus,
      resolveFinalFocus: controllerResolveFinalFocus,
      closeHoverCard,
    }),
    [
      closeHoverCard,
      controllerContextValue,
      controllerOpen,
      controllerResolveFinalFocus,
      handle,
      registerInlineTrigger,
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

export function ResponsiveHoverCardContent({
  side = "bottom",
  sideOffset = 4,
  align = "center",
  alignOffset = 4,
  showCloseButton = true,
  initialFocus,
  finalFocus,
  className,
  innerClassName,
  style,
  render,
  ref,
  children,
  ...props
}: ResponsiveHoverCardContentProps) {
  const { rootKind, surface, open, setContentFinalFocus, resolveFinalFocus } =
    useResponsiveHoverCardContext("ResponsiveHoverCardContent")
  const popupRef = useRef<HTMLDivElement | null>(null)

  useIsomorphicLayoutEffect(() => {
    setContentFinalFocus(finalFocus)
  }, [finalFocus, setContentFinalFocus])

  const mergedPopupRef = useMergedRefs(popupRef, ref)

  useDevPostOpenCheck({
    active: rootKind === "link" && surface !== "hover-card" && open,
    check: () => {
      const element = popupRef.current
      if (!element) {
        return false
      }
      const reachableLink = element.querySelector(
        'a[href]:not([aria-hidden="true"]):not([hidden]), [role="link"]:not([aria-hidden="true"]):not([hidden])',
      )
      if (reachableLink !== null) {
        return false
      }
      console.warn(
        '[shadcn-extended] ResponsiveLinkHoverCard: Opened adapted popup is missing a reachable `<a href>` or `[role="link"]`. Render a link inside <ResponsiveHoverCardContent> so touch users can navigate after primary click interception.',
      )
      return true
    },
  })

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
      innerClassName={innerClassName}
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
