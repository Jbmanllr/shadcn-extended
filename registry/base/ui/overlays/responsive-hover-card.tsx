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
  type KeyboardEvent,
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
  resolveAndFocusTarget,
  resolveOverlayShowCloseButton,
  resolveOverlayTriggerSurface,
  ResponsiveAdaptedOverlayClose,
  ResponsiveAdaptedOverlayDescription,
  ResponsiveAdaptedOverlayFooter,
  ResponsiveAdaptedOverlayHeader,
  ResponsiveAdaptedOverlayRoot,
  ResponsiveAdaptedOverlayTitle,
  ResponsiveAdaptedOverlayTrigger,
  ResponsiveDrawerContentShell,
  ResponsiveOverlayBody,
  ResponsiveOverlayProvider,
  ResponsiveSheetContentShell,
  useAnchoredOverlayController,
  useDetachedOverlayTrigger,
  useDevModalPopoverCloseWarning,
  useDevPostOpenCheck,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useOptionalResponsiveOverlayActions,
  useOptionalResponsiveOverlaySurface,
  useResponsiveOverlay,
  useResponsiveOverlayActions,
  useResponsiveOverlaySurface,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveShowCloseButton,
  type ResponsiveOverlayPrimitiveActions,
  type ResponsiveSheetOptions,
} from "@/components/ui/responsive-overlay"
import {
  useInputCapability,
  type InputCapability,
} from "@/hooks/use-input-capability"
import { responsiveConfig } from "@/lib/responsive-config"
import { useResponsiveConfig } from "@/lib/responsive-config-context"
import {
  isDevEnvironment,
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
  useResponsiveOverlayHandleSurface,
  type ResponsiveOverlayHandle,
  type ResponsiveOverlayPayloadRenderFn,
} from "@/lib/responsive-overlay-handle"

type ResponsiveHoverCardStage1Surface = "hover-card" | "drawer" | "sheet"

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

const RESPONSIVE_HOVER_CARD_DEFAULT_MODAL: Readonly<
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

function resolveHoverCardSurface(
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
  readonly registerContentFinalFocus: (
    finalFocus: ResponsiveOverlayFinalFocus,
  ) => () => void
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

  const contentFinalFocusOwnerRef = useRef<symbol | null>(null)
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

  const {
    controller,
    drawerHandle,
    sheetHandle,
    anchoredOpen,
    anchoredTriggerId,
  } = useAnchoredOverlayController<
    ResponsiveHoverCardStage1Surface,
    ResponsiveHoverCardChangeEventDetails,
    Payload,
    TBreakpoint,
    ResponsiveHoverCardSurface,
    PreviewCardPrimitive.Handle<Payload> | PopoverPrimitive.Handle<Payload>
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
    defaultTriggerId,
    drawerSnapPoints: drawerProps,
    componentName,
    actionsRef,
    isAnchoredSurface: (nextSurface) =>
      nextSurface === "hover-card" || nextSurface === "popover",
    getNativeHandle: (overlayHandle, nextSurface) => {
      if (nextSurface === "hover-card") {
        return overlayHandle.getPrimitiveHandle("hover-card", () =>
          PreviewCardPrimitive.createHandle<Payload>(),
        )
      }
      if (nextSurface === "popover") {
        return overlayHandle.getPrimitiveHandle("popover", () =>
          PopoverPrimitive.createHandle<Payload>(),
        )
      }
      return undefined
    },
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
  const {
    resolveFinalFocus: controllerResolveFinalFocus,
    getTriggerElement: controllerGetTriggerElement,
  } = controllerContextValue.meta

  const surface = resolved.surface
  const isHoverCardSurface = surface === "hover-card"
  const isPopoverSurface = surface === "popover"

  const previewCardHandle =
    handle !== undefined && isHoverCardSurface
      ? handle.getPrimitiveHandle("hover-card", () =>
          PreviewCardPrimitive.createHandle<Payload>(),
        )
      : undefined
  const popoverHandle =
    handle !== undefined && isPopoverSurface
      ? handle.getPrimitiveHandle("popover", () =>
          PopoverPrimitive.createHandle<Payload>(),
        )
      : undefined

  const restoreHoverCardFocus = useCallback(() => {
    if (typeof document === "undefined") {
      return
    }
    const resolvedFinalFocus = controllerResolveFinalFocus(
      contentFinalFocusRef.current,
    )
    const fallbackTrigger = controllerGetTriggerElement?.() ?? null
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
  }, [controllerGetTriggerElement, controllerResolveFinalFocus])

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

  const registerContentFinalFocus = useCallback(
    (finalFocus: ResponsiveOverlayFinalFocus) => {
      const owner = Symbol("responsive-hover-card-final-focus")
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

  const hoverCardContextValue = useMemo<ResponsiveHoverCardContextValue>(
    () => ({
      rootKind,
      componentName,
      registerContentFinalFocus,
    }),
    [componentName, registerContentFinalFocus, rootKind],
  )

  const renderedChildren = renderPayloadChildren(children)

  let overlayTree: ReactNode
  if (isHoverCardSurface) {
    overlayTree = (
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
    )
  } else if (isPopoverSurface) {
    overlayTree = (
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
    )
  } else {
    overlayTree = (
      <ResponsiveAdaptedOverlayRoot
        surface={surface}
        open={controllerOpen}
        modal={controllerModal}
        swipeDirection={
          resolved.surface === "drawer" ? resolved.swipeDirection : undefined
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
    )
  }

  return (
    <ResponsiveHoverCardContext value={hoverCardContextValue}>
      <ResponsiveOverlayProvider value={controllerContextValue}>
        {overlayTree}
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

function pickDefinedAnchorAttributes(
  source: AnchorOnlyAttributes,
): AnchorOnlyAttributes | undefined {
  const result: Partial<AnchorOnlyAttributes> = {}
  let hasAny = false
  if (source.download !== undefined) {
    result.download = source.download
    hasAny = true
  }
  if (source.href !== undefined) {
    result.href = source.href
    hasAny = true
  }
  if (source.hrefLang !== undefined) {
    result.hrefLang = source.hrefLang
    hasAny = true
  }
  if (source.ping !== undefined) {
    result.ping = source.ping
    hasAny = true
  }
  if (source.referrerPolicy !== undefined) {
    result.referrerPolicy = source.referrerPolicy
    hasAny = true
  }
  if (source.rel !== undefined) {
    result.rel = source.rel
    hasAny = true
  }
  if (source.target !== undefined) {
    result.target = source.target
    hasAny = true
  }
  return hasAny ? result : undefined
}

function mergeElementAnchorAttributes(
  element: ReactElement<AnchorOnlyAttributes>,
  anchorAttrs: AnchorOnlyAttributes,
): ReactElement<AnchorOnlyAttributes> {
  const overrides: Partial<AnchorOnlyAttributes> = {}
  let hasAny = false
  if (
    anchorAttrs.download !== undefined &&
    element.props.download === undefined
  ) {
    overrides.download = anchorAttrs.download
    hasAny = true
  }
  if (anchorAttrs.href !== undefined && element.props.href === undefined) {
    overrides.href = anchorAttrs.href
    hasAny = true
  }
  if (
    anchorAttrs.hrefLang !== undefined &&
    element.props.hrefLang === undefined
  ) {
    overrides.hrefLang = anchorAttrs.hrefLang
    hasAny = true
  }
  if (anchorAttrs.ping !== undefined && element.props.ping === undefined) {
    overrides.ping = anchorAttrs.ping
    hasAny = true
  }
  if (
    anchorAttrs.referrerPolicy !== undefined &&
    element.props.referrerPolicy === undefined
  ) {
    overrides.referrerPolicy = anchorAttrs.referrerPolicy
    hasAny = true
  }
  if (anchorAttrs.rel !== undefined && element.props.rel === undefined) {
    overrides.rel = anchorAttrs.rel
    hasAny = true
  }
  if (anchorAttrs.target !== undefined && element.props.target === undefined) {
    overrides.target = anchorAttrs.target
    hasAny = true
  }
  return hasAny ? cloneElement(element, overrides) : element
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

function applyDisabledAnchorElementOverrides(
  element: ReactElement,
): ReactElement {
  const elementProps = element.props as Record<string, unknown>
  const overrides: Record<string, unknown> = {}
  if (elementProps.href !== undefined) {
    overrides.href = undefined
  }
  if (elementProps.disabled !== undefined) {
    overrides.disabled = undefined
  }
  if (element.type === "a" && elementProps.role === undefined) {
    overrides.role = "link"
  }
  if (elementProps["aria-disabled"] === undefined) {
    overrides["aria-disabled"] = "true"
  }
  return Object.keys(overrides).length > 0
    ? cloneElement(element, overrides)
    : element
}

function applyDisabledRenderOverrides(
  render: ResponsiveHoverCardTriggerProps["render"],
  isLinkTrigger: boolean,
  isNativeButtonEntity: boolean,
): ResponsiveHoverCardTriggerProps["render"] {
  if (render === undefined) {
    return undefined
  }
  if (isValidElement(render)) {
    if (isLinkTrigger) {
      return applyDisabledAnchorElementOverrides(render)
    }
    if (isNativeButtonEntity) {
      return cloneElement(
        render as ReactElement<{ readonly disabled?: boolean | undefined }>,
        { disabled: true },
      )
    }
    return render
  }
  if (typeof render === "function") {
    const renderFn = render
    return (renderProps, state) => {
      const nextProps: HTMLProps = isLinkTrigger
        ? ({ ...renderProps, href: undefined } as HTMLProps)
        : isNativeButtonEntity
          ? ({ ...renderProps, disabled: true } as HTMLProps)
          : renderProps
      const rendered = renderFn(nextProps, state)
      if (
        isValidElement(rendered) &&
        (isLinkTrigger || rendered.type === "a")
      ) {
        return applyDisabledAnchorElementOverrides(rendered)
      }
      return rendered
    }
  }
  return render
}

function blockDisabledTriggerClick(event: MouseEvent<HTMLElement>): void {
  if (hasPreventBaseUIHandler(event)) {
    event.preventBaseUIHandler()
  }
  event.preventDefault()
  event.stopPropagation()
}

function blockDisabledTriggerAuxClick(event: MouseEvent<HTMLElement>): void {
  event.preventDefault()
  event.stopPropagation()
}

function blockDisabledTriggerKeyDown(event: KeyboardEvent<HTMLElement>): void {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault()
    event.stopPropagation()
  }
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
  nativeButton,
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
  onClick,
  onAuxClick,
  onKeyDown,
  ref: _ref,
  ...props
}: HoverCardNativeTriggerProps<Payload>) {
  const previewCardHandle =
    handleProp !== undefined
      ? handleProp.getPrimitiveHandle("hover-card", () =>
          PreviewCardPrimitive.createHandle<Payload>(),
        )
      : undefined

  const isLinkTrigger =
    rootKind === "link" || isAnchorRenderElement(render) || href !== undefined
  const isNativeButtonEntity = !isLinkTrigger && (nativeButton ?? true)

  let resolvedRender = render
  if (resolvedRender === undefined && rootKind === "entity") {
    resolvedRender = disabled
      ? DEFAULT_DISABLED_ENTITY_TRIGGER_ELEMENT
      : DEFAULT_ENTITY_TRIGGER_ELEMENT
  } else if (disabled) {
    resolvedRender = applyDisabledRenderOverrides(
      resolvedRender,
      isLinkTrigger,
      isNativeButtonEntity,
    )
  }

  const shouldForwardHref =
    !disabled && (rootKind === "link" || render !== undefined)
  const shouldEmitAriaDisabled =
    Boolean(disabled) && (isLinkTrigger || !isNativeButtonEntity)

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
      data-surface="hover-card"
      {...props}
      onClick={disabled ? blockDisabledTriggerClick : onClick}
      onAuxClick={disabled ? blockDisabledTriggerAuxClick : onAuxClick}
      onKeyDown={disabled ? blockDisabledTriggerKeyDown : onKeyDown}
      role={disabled && isLinkTrigger ? (props.role ?? "link") : props.role}
      aria-disabled={shouldEmitAriaDisabled ? "true" : props["aria-disabled"]}
      data-disabled={disabled ? "" : undefined}
      data-trigger-disabled={disabled ? "" : undefined}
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
  onAuxClick,
  onKeyDown,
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

  const isLinkTrigger =
    rootKind === "link" || isAnchorRenderElement(render) || href !== undefined
  const resolvedNativeButton =
    rootKind === "link" ? (nativeButton ?? false) : nativeButton
  const isNativeButtonEntity = !isLinkTrigger && (resolvedNativeButton ?? true)

  const shouldForwardHref =
    !disabled && (rootKind === "link" || render !== undefined)
  const anchorAttrs = shouldForwardHref
    ? pickDefinedAnchorAttributes({
        href,
        target,
        rel,
        download,
        hrefLang,
        ping,
        referrerPolicy,
      })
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

  if (disabled) {
    resolvedRender = applyDisabledRenderOverrides(
      resolvedRender,
      isLinkTrigger,
      isNativeButtonEntity,
    )
  }

  const resolvedOnClick = disabled
    ? blockDisabledTriggerClick
    : rootKind === "link"
      ? handleLinkClick
      : onClick
  const resolvedOnAuxClick = disabled
    ? blockDisabledTriggerAuxClick
    : onAuxClick
  const resolvedOnKeyDown = disabled ? blockDisabledTriggerKeyDown : onKeyDown
  const disabledAdaptedProps = disabled
    ? {
        role: isLinkTrigger ? (props.role ?? "link") : props.role,
        "aria-disabled":
          isLinkTrigger || !isNativeButtonEntity
            ? ("true" as const)
            : props["aria-disabled"],
        "data-disabled": "",
        "data-trigger-disabled": "",
      }
    : undefined

  if (activeSurface === "popover") {
    const popoverHandle =
      handleProp !== undefined
        ? handleProp.getPrimitiveHandle("popover", () =>
            PopoverPrimitive.createHandle<Payload>(),
          )
        : undefined

    return (
      <PopoverTrigger
        ref={mergedRef}
        id={effectiveId}
        handle={popoverHandle}
        payload={payload}
        disabled={disabled}
        openOnHover={disabled ? false : (openOnHover ?? true)}
        delay={delay}
        closeDelay={closeDelay}
        nativeButton={resolvedNativeButton}
        render={resolvedRender}
        data-surface="popover"
        {...props}
        onClick={resolvedOnClick}
        onAuxClick={resolvedOnAuxClick}
        onKeyDown={resolvedOnKeyDown}
        {...disabledAdaptedProps}
      />
    )
  }

  return (
    <ResponsiveAdaptedOverlayTrigger
      surface={activeSurface}
      edge={activeEdge}
      ref={mergedRef}
      id={effectiveId}
      handle={handleProp}
      payload={payload}
      disabled={disabled}
      nativeButton={resolvedNativeButton}
      render={resolvedRender}
      {...props}
      onClick={resolvedOnClick}
      onAuxClick={resolvedOnAuxClick}
      onKeyDown={resolvedOnKeyDown}
      {...disabledAdaptedProps}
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
  const overlaySurface = useOptionalResponsiveOverlaySurface()
  const overlayActions = useOptionalResponsiveOverlayActions()
  const detachedSnapshot = useResponsiveOverlayHandleSurface(handle)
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
    overlayActions,
    userRef: ref,
  })

  const { surface: activeSurface, edge: activeEdge } =
    resolveOverlayTriggerSurface({
      isDetached,
      overlaySurface,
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
  readonly showCloseButton?:
    ResponsiveShowCloseButton<"drawer" | "sheet"> | undefined
  readonly closeIcon?: ReactNode | undefined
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

function HoverCardContentDevChecks({
  rootKind,
  surface,
  modal,
  popupRef,
  componentName,
}: {
  readonly rootKind: HoverCardRootKind
  readonly surface: ResponsiveHoverCardSurface
  readonly modal: OverlayModalMode
  readonly popupRef: RefObject<HTMLDivElement | null>
  readonly componentName: string
}) {
  const { state } = useResponsiveOverlay<ResponsiveHoverCardSurface>()
  const { open } = state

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

  useDevModalPopoverCloseWarning({
    open,
    surface,
    modal,
    popupRef,
    componentName,
    closeComponentName: "ResponsiveHoverCardClose",
    contentComponentName: "ResponsiveHoverCardContent",
  })

  return null
}

export function ResponsiveHoverCardContent({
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
}: ResponsiveHoverCardContentProps) {
  const { rootKind, componentName, registerContentFinalFocus } =
    useResponsiveHoverCardContext("ResponsiveHoverCardContent")
  const { resolved, modal } =
    useResponsiveOverlaySurface<ResponsiveHoverCardSurface>()
  const { meta } = useResponsiveOverlayActions()
  const surface = resolved.surface
  const popupRef = useRef<HTMLDivElement | null>(null)

  useIsomorphicLayoutEffect(
    () => registerContentFinalFocus(finalFocus),
    [finalFocus, registerContentFinalFocus],
  )

  const mergedPopupRef = useMergedRefs(popupRef, ref)
  const devChecks = isDevEnvironment() ? (
    <HoverCardContentDevChecks
      rootKind={rootKind}
      surface={surface}
      modal={modal}
      popupRef={popupRef}
      componentName={componentName}
    />
  ) : null

  if (resolved.surface === "hover-card") {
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
        {devChecks}
      </HoverCardContent>
    )
  }

  if (resolved.surface === "popover") {
    return (
      <PopoverContent
        ref={mergedPopupRef}
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        initialFocus={initialFocus}
        finalFocus={meta.resolveFinalFocus(finalFocus)}
        data-surface="popover"
        className={cn("w-64", className)}
        style={style}
        render={render}
        {...props}
      >
        {children}
        {devChecks}
      </PopoverContent>
    )
  }

  if (resolved.surface === "drawer") {
    return (
      <ResponsiveDrawerContentShell
        ref={mergedPopupRef}
        edge={resolved.edge}
        showCloseButton={resolveOverlayShowCloseButton(
          showCloseButton,
          "drawer",
        )}
        closeIcon={closeIcon}
        componentName={componentName}
        innerDataSlot="responsive-hover-card-inner"
        padUnstructured
        innerClassName={innerClassName}
        initialFocus={initialFocus}
        finalFocus={finalFocus}
        className={className}
        style={style}
        render={render}
        {...props}
      >
        {children}
        {devChecks}
      </ResponsiveDrawerContentShell>
    )
  }

  return (
    <ResponsiveSheetContentShell
      ref={mergedPopupRef}
      edge={resolved.edge}
      modal={modal}
      showCloseButton={resolveOverlayShowCloseButton(showCloseButton, "sheet")}
      closeIcon={closeIcon}
      componentName={componentName}
      innerDataSlot="responsive-hover-card-inner"
      padUnstructured
      innerClassName={innerClassName}
      initialFocus={initialFocus}
      finalFocus={finalFocus}
      className={className}
      style={style}
      render={render}
      {...props}
    >
      {children}
      {devChecks}
    </ResponsiveSheetContentShell>
  )
}

export type ResponsiveHoverCardHeaderProps = ComponentProps<"div">

export function ResponsiveHoverCardHeader({
  className,
  ...props
}: ResponsiveHoverCardHeaderProps) {
  useResponsiveHoverCardContext("ResponsiveHoverCardHeader")
  const { resolved } = useResponsiveOverlaySurface<ResponsiveHoverCardSurface>()

  if (resolved.surface === "hover-card") {
    return (
      <div
        data-slot="responsive-hover-card-header"
        data-surface="hover-card"
        className={cn("flex flex-col gap-0.5 text-sm", className)}
        {...props}
      />
    )
  }

  if (resolved.surface === "popover") {
    return (
      <PopoverHeader data-surface="popover" className={className} {...props} />
    )
  }

  return (
    <ResponsiveAdaptedOverlayHeader
      surface={resolved.surface}
      edge={resolved.edge}
      className={className}
      {...props}
    />
  )
}

export type ResponsiveHoverCardTitleProps = PopoverPrimitive.Title.Props

function HoverCardNativeText({
  defaultTagName,
  dataSlot,
  baseClassName,
  className,
  style,
  render,
  ref,
  ...props
}: ResponsiveHoverCardTitleProps & {
  readonly defaultTagName: "div" | "p"
  readonly dataSlot: string
  readonly baseClassName: string
}) {
  const resolvedClassName =
    typeof className === "function" ? className({}) : className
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

export function ResponsiveHoverCardTitle(props: ResponsiveHoverCardTitleProps) {
  useResponsiveHoverCardContext("ResponsiveHoverCardTitle")
  const { resolved } = useResponsiveOverlaySurface<ResponsiveHoverCardSurface>()

  if (resolved.surface === "hover-card") {
    return (
      <HoverCardNativeText
        defaultTagName="div"
        dataSlot="responsive-hover-card-title"
        baseClassName="font-medium"
        {...props}
      />
    )
  }

  if (resolved.surface === "popover") {
    return <PopoverTitle data-surface="popover" {...props} />
  }

  return (
    <ResponsiveAdaptedOverlayTitle
      surface={resolved.surface}
      edge={resolved.edge}
      {...props}
    />
  )
}

export type ResponsiveHoverCardDescriptionProps =
  PopoverPrimitive.Description.Props

export function ResponsiveHoverCardDescription(
  props: ResponsiveHoverCardDescriptionProps,
) {
  useResponsiveHoverCardContext("ResponsiveHoverCardDescription")
  const { resolved } = useResponsiveOverlaySurface<ResponsiveHoverCardSurface>()

  if (resolved.surface === "hover-card") {
    return (
      <HoverCardNativeText
        defaultTagName="p"
        dataSlot="responsive-hover-card-description"
        baseClassName="text-muted-foreground"
        {...props}
      />
    )
  }

  if (resolved.surface === "popover") {
    return <PopoverDescription data-surface="popover" {...props} />
  }

  return (
    <ResponsiveAdaptedOverlayDescription
      surface={resolved.surface}
      edge={resolved.edge}
      {...props}
    />
  )
}

export type ResponsiveHoverCardBodyProps = ComponentProps<"div">

export function ResponsiveHoverCardBody({
  className,
  ...props
}: ResponsiveHoverCardBodyProps) {
  useResponsiveHoverCardContext("ResponsiveHoverCardBody")
  const { resolved } = useResponsiveOverlaySurface<ResponsiveHoverCardSurface>()

  if (resolved.surface === "hover-card" || resolved.surface === "popover") {
    return (
      <div
        data-slot="responsive-hover-card-body"
        data-surface={resolved.surface}
        className={cn(
          "-mx-2.5 -my-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 py-1",
          className,
        )}
        {...props}
      />
    )
  }

  return (
    <ResponsiveOverlayBody
      dataSlot="responsive-hover-card-body"
      data-surface={resolved.surface}
      data-edge={resolved.edge}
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
  useResponsiveHoverCardContext("ResponsiveHoverCardFooter")
  const { resolved } = useResponsiveOverlaySurface<ResponsiveHoverCardSurface>()

  if (resolved.surface === "hover-card" || resolved.surface === "popover") {
    return (
      <div
        data-slot="responsive-hover-card-footer"
        data-surface={resolved.surface}
        className={cn("flex items-center justify-end gap-2 pt-2", className)}
        {...props}
      />
    )
  }

  return (
    <ResponsiveAdaptedOverlayFooter
      surface={resolved.surface}
      edge={resolved.edge}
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
  useResponsiveHoverCardContext("ResponsiveHoverCardClose")
  const { resolved } = useResponsiveOverlaySurface<ResponsiveHoverCardSurface>()
  const { actions } = useResponsiveOverlayActions()

  if (resolved.surface === "hover-card") {
    return <HoverCardNativeClose onCloseHoverCard={actions.close} {...props} />
  }

  if (resolved.surface === "popover") {
    return (
      <PopoverPrimitive.Close
        data-slot="popover-close"
        data-surface="popover"
        {...props}
      />
    )
  }

  return (
    <ResponsiveAdaptedOverlayClose
      surface={resolved.surface}
      edge={resolved.edge}
      {...props}
    />
  )
}
