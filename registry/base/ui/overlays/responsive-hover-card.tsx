"use client"

import {
  cloneElement,
  createContext,
  isValidElement,
  use,
  useCallback,
  useEffect,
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
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import { PreviewCard as PreviewCardPrimitive } from "@base-ui/react/preview-card"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"

import {
  DrawerClose,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  getDrawerPrimitiveHandle,
  getSheetPrimitiveHandle,
  isDevEnvironment,
  resolveAndFocusTarget,
  resolveOverlayTriggerSurface,
  ResponsiveAdaptedOverlayRoot,
  ResponsiveDrawerContentShell,
  ResponsiveOverlayBody,
  ResponsiveOverlayProvider,
  ResponsiveSheetContentShell,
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
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayContextValue,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveOverlayPrimitiveActions,
  type ResponsiveSheetOptions,
} from "@/components/ui/responsive-overlay"
import {
  SheetClose,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import {
  useInputCapability,
  type InputCapability,
} from "@/hooks/use-input-capability"
import { responsiveConfig } from "@/lib/responsive-config"
import { useResponsiveConfig } from "@/lib/responsive-config-context"
import {
  resolveAdaptedSurfaceVariant,
  type Breakpoint,
  type EdgeDirection,
  type OverlayModalMode,
  type ResolvedSurfaceVariant,
  type ResponsiveConfig,
  type ResponsiveModalProp,
  type ResponsiveOverlayInput,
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
  | PopoverPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails

export type ResponsiveHoverCardActions = ResponsiveOverlayPrimitiveActions

export type ResponsiveHoverCardDrawerProps = ResponsiveDrawerOptions
export type ResponsiveHoverCardSheetProps = ResponsiveSheetOptions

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

const HOVER_CARD_DRAWER_INNER_CLASS =
  "[&:not(:has([data-responsive-overlay-body])):not(:has([data-slot=drawer-header])):not(:has([data-slot=drawer-footer]))]:p-4 [&:not(:has([data-responsive-overlay-body])):not(:has([data-slot=drawer-header])):not(:has([data-slot=drawer-footer]))]:data-[edge=bottom]:pb-[calc(1rem+max(env(safe-area-inset-bottom,0px),var(--drawer-keyboard-inset,0px)))]"

const HOVER_CARD_SHEET_INNER_CLASS =
  "[&:not(:has([data-responsive-overlay-body])):not(:has([data-slot=sheet-header])):not(:has([data-slot=sheet-footer]))]:p-4 [&:not(:has([data-responsive-overlay-body])):not(:has([data-slot=sheet-header])):not(:has([data-slot=sheet-footer]))]:data-[edge=bottom]:pb-[calc(1rem+env(safe-area-inset-bottom,0px))]"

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

type HoverCardRootKind = "entity" | "link"

interface ResponsiveHoverCardContextValue {
  readonly rootKind: HoverCardRootKind
  readonly componentName: string
  readonly surface: ResponsiveHoverCardSurface
  readonly edge: EdgeDirection | undefined
  readonly modal: OverlayModalMode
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
  readonly modal?:
    ResponsiveModalProp<"popover" | "drawer" | "sheet"> | undefined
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
    modal: controllerModal,
    snapPointsProps,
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
  const isPopoverSurface = surface === "popover"
  const isAnchoredSurface = isHoverCardSurface || isPopoverSurface

  const previewCardHandle =
    handle !== undefined && isHoverCardSurface
      ? handle.getPrimitiveHandle("hover-card", () =>
          PreviewCardPrimitive.createHandle(),
        )
      : undefined
  const popoverHandle =
    handle !== undefined && isPopoverSurface
      ? handle.getPrimitiveHandle("popover", () =>
          PopoverPrimitive.createHandle(),
        )
      : undefined
  const drawerHandle = getDrawerPrimitiveHandle(handle, surface === "drawer")
  const sheetHandle = getSheetPrimitiveHandle(handle, surface === "sheet")

  const activePrimitiveHandle: OverlayPrimitiveHandleLike<Payload> | null =
    previewCardHandle ?? popoverHandle ?? drawerHandle ?? sheetHandle ?? null

  useSyncOverlayPrimitiveHandle(primitiveHandleBridge, activePrimitiveHandle, {
    anchored: isAnchoredSurface,
    inlineTriggerIds,
  })

  const { resolvedAnchorTriggerId, canAnchor } = useAnchoredNativeTriggerGuard({
    handle,
    triggerCount: handleSnapshot.triggerCount,
    isAnchoredSurface,
    open: controllerOpen,
    triggerId: controllerTriggerId,
    inlineTriggerIds,
    closeOverlay,
    componentName,
    surfaceName: isPopoverSurface ? "popover" : "hover-card",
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
      resolveAndFocusTarget(resolvedFinalFocus, fallbackTrigger, {
        interactionType: "keyboard",
      })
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

  const hoverCardContextValue = useMemo<ResponsiveHoverCardContextValue>(
    () => ({
      rootKind,
      componentName,
      surface,
      edge,
      modal: controllerModal,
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
      componentName,
      controllerContextValue,
      controllerModal,
      controllerOpen,
      controllerResolveFinalFocus,
      edge,
      handle,
      registerInlineTrigger,
      rootKind,
      setContentFinalFocus,
      surface,
    ],
  )

  const renderedChildren = renderPayloadChildren(children)
  const anchoredOpen = isAnchoredSurface && !canAnchor ? false : controllerOpen
  const anchoredTriggerId =
    handle !== undefined ? resolvedAnchorTriggerId : controllerTriggerId

  return (
    <ResponsiveHoverCardContext value={hoverCardContextValue}>
      <ResponsiveOverlayProvider value={controllerContextValue}>
        {isHoverCardSurface ? (
          <HoverCard
            open={anchoredOpen}
            onOpenChange={handleHoverCardOpenChange}
            onOpenChangeComplete={onOpenChangeComplete}
            actionsRef={controllerActionsRef}
            handle={previewCardHandle}
            triggerId={anchoredTriggerId}
            defaultTriggerId={defaultTriggerId}
          >
            {renderedChildren}
          </HoverCard>
        ) : isPopoverSurface ? (
          <Popover
            open={anchoredOpen}
            modal={controllerModal}
            onOpenChange={controllerOnOpenChange}
            onOpenChangeComplete={onOpenChangeComplete}
            actionsRef={controllerActionsRef}
            handle={popoverHandle}
            triggerId={anchoredTriggerId}
            defaultTriggerId={defaultTriggerId}
          >
            {renderedChildren}
          </Popover>
        ) : (
          <ResponsiveAdaptedOverlayRoot
            surface={surface}
            open={controllerOpen}
            modal={controllerModal}
            swipeDirection={
              resolved.surface === "drawer"
                ? resolved.swipeDirection
                : undefined
            }
            showSwipeHandle={drawerProps?.showSwipeHandle}
            drawerDisablePointerDismissal={drawerProps?.disablePointerDismissal}
            sheetDisablePointerDismissal={sheetProps?.disablePointerDismissal}
            onOpenChange={controllerOnOpenChange}
            onOpenChangeComplete={onOpenChangeComplete}
            actionsRef={controllerActionsRef}
            drawerHandle={drawerHandle}
            sheetHandle={sheetHandle}
            triggerId={controllerTriggerId}
            defaultTriggerId={defaultTriggerId}
            snapPointsProps={snapPointsProps}
          >
            {renderedChildren}
          </ResponsiveAdaptedOverlayRoot>
        )}
      </ResponsiveOverlayProvider>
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

const ANCHOR_ATTR_KEYS: ReadonlyArray<keyof AnchorOnlyAttributes> = [
  "download",
  "href",
  "hrefLang",
  "ping",
  "referrerPolicy",
  "rel",
  "target",
]

function mergeElementAnchorAttributes(
  element: ReactElement<AnchorOnlyAttributes>,
  anchorAttrs: AnchorOnlyAttributes,
): ReactElement<AnchorOnlyAttributes> {
  let overrides: Partial<Record<keyof AnchorOnlyAttributes, unknown>> | null =
    null
  for (const key of ANCHOR_ATTR_KEYS) {
    const value = anchorAttrs[key]
    if (value !== undefined && element.props[key] === undefined) {
      overrides ??= {}
      overrides[key] = value
    }
  }
  return overrides !== null
    ? cloneElement(element, overrides as Partial<AnchorOnlyAttributes>)
    : element
}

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
  readonly effectiveId: string | undefined
  readonly mergedRef: (node: HTMLElement | null) => () => void
}

function HoverCardNativeTrigger<Payload>({
  rootKind,
  effectiveId,
  mergedRef,
  handle: handleProp,
  id: _id,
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
  ref: _ref,
  ...props
}: HoverCardNativeTriggerProps<Payload>) {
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
  readonly activeSurface: "popover" | "drawer" | "sheet"
  readonly activeEdge: EdgeDirection | undefined
  readonly effectiveId: string | undefined
  readonly mergedRef: (node: HTMLElement | null) => () => void
}

function HoverCardAdaptedTrigger<Payload>({
  rootKind,
  activeSurface,
  activeEdge,
  effectiveId,
  mergedRef,
  handle: handleProp,
  id: _id,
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
  ref: _ref,
  ...props
}: HoverCardAdaptedTriggerProps<Payload>) {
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
  } else if (anchorAttrs !== undefined) {
    if (isValidElement<AnchorOnlyAttributes>(render)) {
      resolvedRender = mergeElementAnchorAttributes(render, anchorAttrs)
    } else if (typeof render === "function") {
      const renderFn = render
      resolvedRender = (renderProps, state) =>
        renderFn({ ...renderProps, ...anchorAttrs }, state)
    }
  }

  const resolvedNativeButton =
    rootKind === "link" ? (nativeButton ?? false) : nativeButton
  const resolvedOnClick = rootKind === "link" ? handleLinkClick : onClick

  if (activeSurface === "popover") {
    const popoverHandle =
      handleProp !== undefined
        ? handleProp.getPrimitiveHandle("popover", () =>
            PopoverPrimitive.createHandle(),
          )
        : undefined

    return (
      <PopoverTrigger
        ref={mergedRef}
        id={effectiveId}
        handle={popoverHandle}
        payload={payload}
        disabled={disabled}
        openOnHover={openOnHover ?? true}
        delay={delay}
        closeDelay={closeDelay}
        nativeButton={resolvedNativeButton}
        render={resolvedRender}
        onClick={resolvedOnClick}
        data-surface="popover"
        {...props}
      />
    )
  }

  if (activeSurface === "drawer") {
    return (
      <DrawerTrigger
        ref={mergedRef}
        id={effectiveId}
        handle={getDrawerPrimitiveHandle(handleProp, true)}
        payload={payload}
        disabled={disabled}
        nativeButton={resolvedNativeButton}
        render={resolvedRender}
        onClick={resolvedOnClick}
        data-surface="drawer"
        data-edge={activeEdge}
        {...props}
      />
    )
  }

  return (
    <SheetTrigger
      ref={mergedRef}
      id={effectiveId}
      handle={getSheetPrimitiveHandle(handleProp, true)}
      payload={payload}
      disabled={disabled}
      nativeButton={resolvedNativeButton}
      render={resolvedRender}
      onClick={resolvedOnClick}
      data-surface="sheet"
      data-edge={activeEdge}
      {...props}
    />
  )
}

export function ResponsiveHoverCardTrigger<Payload = unknown>({
  ref,
  handle,
  id,
  payload,
  href,
  render,
  ...restProps
}: ResponsiveHoverCardTriggerProps<Payload>) {
  const hoverCardContext = use(ResponsiveHoverCardContext)
  const detachedSnapshot = useResponsiveOverlayHandleSnapshot(handle)
  const warnedEntityLinkRef = useRef(false)

  if (hoverCardContext === null && handle === undefined) {
    throw new Error(
      "ResponsiveHoverCardTrigger must be used within ResponsiveHoverCard, ResponsiveLinkHoverCard, or provided with a handle.",
    )
  }

  const {
    triggerId: effectiveId,
    triggerRef: mergedRef,
    isDetached,
  } = useDetachedOverlayTrigger<Payload, HTMLElement>({
    handle,
    id,
    payload,
    overlayContext: hoverCardContext?.overlayContext ?? null,
    userRef: ref,
    registerInlineTrigger: hoverCardContext?.hasHandle
      ? hoverCardContext.registerInlineTrigger
      : undefined,
  })

  const { surface: activeSurface, edge: activeEdge } =
    resolveOverlayTriggerSurface({
      isDetached,
      overlayContext: hoverCardContext?.overlayContext ?? null,
      handleSnapshot: detachedSnapshot,
      isSurface: isResponsiveHoverCardSurface,
      fallbackSurface: "hover-card",
    })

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
      "[shadcn-extended] ResponsiveHoverCard: Received an `<a>` / `href` trigger inside <ResponsiveHoverCard>. Use <ResponsiveLinkHoverCard> for link previews so coarse touch taps navigate natively without double-tap traps.",
    )
  }, [hasDisallowedEntityLink])

  if (activeSurface === "hover-card") {
    return (
      <HoverCardNativeTrigger
        rootKind={rootKind}
        effectiveId={effectiveId}
        mergedRef={mergedRef}
        handle={handle}
        payload={payload}
        href={href}
        render={render}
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
      handle={handle}
      payload={payload}
      href={href}
      render={render}
      {...restProps}
    />
  )
}

export type ResponsiveHoverCardPopupState = Pick<
  PopoverPrimitive.Popup.State,
  "open" | "transitionStatus"
>

export interface ResponsiveHoverCardContentProps
  extends
    Omit<PopoverPrimitive.Popup.Props, "className" | "style" | "render">,
    ResponsiveHoverCardPositioningProps {
  readonly showCloseButton?: boolean | undefined
  readonly className?: string | undefined
  readonly innerClassName?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: ResponsiveHoverCardPopupState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, ResponsiveHoverCardPopupState>
    | undefined
}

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
  const {
    rootKind,
    componentName,
    surface,
    edge,
    modal,
    open,
    setContentFinalFocus,
    resolveFinalFocus,
  } = useResponsiveHoverCardContext("ResponsiveHoverCardContent")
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

  useDevPostOpenCheck({
    active: open && surface === "popover" && modal !== false,
    check: () => {
      const element = popupRef.current
      if (!element) {
        return false
      }
      if (element.querySelector('[data-slot="popover-close"]') !== null) {
        return false
      }
      console.warn(
        `[shadcn-extended] ${componentName}: \`modal\` is enabled on the "popover" Surface, but no <ResponsiveHoverCardClose> is mounted inside <ResponsiveHoverCardContent>. Base UI only enables modal focus trapping on Popover when Popover.Close is rendered inside the popup (you can visually hide it with \`className="sr-only"\`).`,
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

  if (surface === "popover") {
    return (
      <PopoverContent
        ref={mergedPopupRef}
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        initialFocus={initialFocus}
        finalFocus={resolveFinalFocus(finalFocus)}
        data-surface="popover"
        className={cn("w-64", className)}
        style={style}
        render={render}
        {...props}
      >
        {children}
      </PopoverContent>
    )
  }

  if (surface === "drawer") {
    const resolvedEdge: EdgeDirection = edge ?? "bottom"
    return (
      <ResponsiveDrawerContentShell
        ref={mergedPopupRef}
        edge={resolvedEdge}
        componentName={componentName}
        innerDataSlot="responsive-hover-card-inner"
        innerClassName={cn(HOVER_CARD_DRAWER_INNER_CLASS, innerClassName)}
        initialFocus={initialFocus}
        finalFocus={finalFocus}
        className={className}
        style={style}
        render={render}
        {...props}
      >
        {children}
      </ResponsiveDrawerContentShell>
    )
  }

  const resolvedEdge: EdgeDirection = edge ?? "right"
  return (
    <ResponsiveSheetContentShell
      ref={mergedPopupRef}
      edge={resolvedEdge}
      modal={modal}
      showCloseButton={showCloseButton}
      componentName={componentName}
      innerDataSlot="responsive-hover-card-inner"
      innerClassName={cn(HOVER_CARD_SHEET_INNER_CLASS, innerClassName)}
      initialFocus={initialFocus}
      finalFocus={finalFocus}
      className={className}
      style={style}
      render={render}
      {...props}
    >
      {children}
    </ResponsiveSheetContentShell>
  )
}

export type ResponsiveHoverCardHeaderProps = ComponentProps<"div">

export function ResponsiveHoverCardHeader({
  className,
  ...props
}: ResponsiveHoverCardHeaderProps) {
  const { surface, edge } = useResponsiveHoverCardContext(
    "ResponsiveHoverCardHeader",
  )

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

  if (surface === "popover") {
    return (
      <PopoverHeader data-surface="popover" className={className} {...props} />
    )
  }

  if (surface === "drawer") {
    return (
      <DrawerHeader
        data-surface="drawer"
        data-edge={edge ?? "bottom"}
        className={className}
        {...props}
      />
    )
  }

  return (
    <SheetHeader
      data-surface="sheet"
      data-edge={edge ?? "right"}
      className={className}
      {...props}
    />
  )
}

export type ResponsiveHoverCardTitleProps = PopoverPrimitive.Title.Props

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
  const { surface, edge } = useResponsiveHoverCardContext(
    "ResponsiveHoverCardTitle",
  )

  if (surface === "hover-card") {
    return <HoverCardNativeTitle {...props} />
  }

  if (surface === "popover") {
    return <PopoverTitle data-surface="popover" {...props} />
  }

  if (surface === "drawer") {
    return (
      <DrawerTitle
        data-surface="drawer"
        data-edge={edge ?? "bottom"}
        {...props}
      />
    )
  }

  return (
    <SheetTitle data-surface="sheet" data-edge={edge ?? "right"} {...props} />
  )
}

export type ResponsiveHoverCardDescriptionProps =
  PopoverPrimitive.Description.Props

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
  const { surface, edge } = useResponsiveHoverCardContext(
    "ResponsiveHoverCardDescription",
  )

  if (surface === "hover-card") {
    return <HoverCardNativeDescription {...props} />
  }

  if (surface === "popover") {
    return <PopoverDescription data-surface="popover" {...props} />
  }

  if (surface === "drawer") {
    return (
      <DrawerDescription
        data-surface="drawer"
        data-edge={edge ?? "bottom"}
        {...props}
      />
    )
  }

  return (
    <SheetDescription
      data-surface="sheet"
      data-edge={edge ?? "right"}
      {...props}
    />
  )
}

export type ResponsiveHoverCardBodyProps = ComponentProps<"div">

export function ResponsiveHoverCardBody({
  className,
  ...props
}: ResponsiveHoverCardBodyProps) {
  const { surface, edge } = useResponsiveHoverCardContext(
    "ResponsiveHoverCardBody",
  )

  if (surface === "hover-card" || surface === "popover") {
    return (
      <div
        data-slot="responsive-hover-card-body"
        data-surface={surface}
        className={cn(
          "min-h-0 flex-1 overflow-y-auto overscroll-contain",
          className,
        )}
        {...props}
      />
    )
  }

  const resolvedEdge: EdgeDirection =
    edge ?? (surface === "drawer" ? "bottom" : "right")

  return (
    <ResponsiveOverlayBody
      dataSlot="responsive-hover-card-body"
      data-surface={surface}
      data-edge={resolvedEdge}
      className={cn("px-4 py-4", className)}
      {...props}
    />
  )
}

export type ResponsiveHoverCardFooterProps = ComponentProps<"div">

export function ResponsiveHoverCardFooter({
  className,
  ...props
}: ResponsiveHoverCardFooterProps) {
  const { surface, edge } = useResponsiveHoverCardContext(
    "ResponsiveHoverCardFooter",
  )

  if (surface === "hover-card" || surface === "popover") {
    return (
      <div
        data-slot="responsive-hover-card-footer"
        data-surface={surface}
        className={cn("flex items-center justify-end gap-2 pt-2", className)}
        {...props}
      />
    )
  }

  if (surface === "drawer") {
    return (
      <DrawerFooter
        data-surface="drawer"
        data-edge={edge ?? "bottom"}
        className={className}
        {...props}
      />
    )
  }

  return (
    <SheetFooter
      data-surface="sheet"
      data-edge={edge ?? "right"}
      className={className}
      {...props}
    />
  )
}

export type ResponsiveHoverCardCloseProps = PopoverPrimitive.Close.Props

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
  const { surface, edge, closeHoverCard } = useResponsiveHoverCardContext(
    "ResponsiveHoverCardClose",
  )

  if (surface === "hover-card") {
    return <HoverCardNativeClose onCloseHoverCard={closeHoverCard} {...props} />
  }

  if (surface === "popover") {
    return (
      <PopoverPrimitive.Close
        data-slot="popover-close"
        data-surface="popover"
        {...props}
      />
    )
  }

  if (surface === "drawer") {
    return (
      <DrawerClose
        data-surface="drawer"
        data-edge={edge ?? "bottom"}
        {...props}
      />
    )
  }

  return (
    <SheetClose data-surface="sheet" data-edge={edge ?? "right"} {...props} />
  )
}
