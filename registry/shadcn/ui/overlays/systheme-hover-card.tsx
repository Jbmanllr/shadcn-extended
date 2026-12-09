"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type ComponentProps,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from "react"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import type { PreviewCard as PreviewCardPrimitive } from "@base-ui/react/preview-card"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"

import { HoverCard, HoverCardContent } from "@/components/ui/hover-card"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
} from "@/components/ui/popover"
import {
  getPopoverPrimitiveHandle,
  getPreviewCardPrimitiveHandle,
  HoverCardAdaptedTrigger,
  HoverCardNativeTrigger,
  isAnchorRenderElement,
  isDisabledTriggerElement,
  type HoverCardRootKind,
  type SysthemeHoverCardHoverProps,
  type SysthemeHoverCardTriggerProps,
  type SysthemeHoverCardTriggerState,
} from "@/components/ui/systheme-hover-card-trigger"
import {
  resolveFinalFocusTarget,
  resolveEmptyStateClassName,
  resolveOverlayChildren,
  ResponsiveAdaptedOverlayClose,
  ResponsiveAdaptedOverlayContent,
  ResponsiveAdaptedOverlayDescription,
  ResponsiveAdaptedOverlayFooter,
  ResponsiveAdaptedOverlayHeader,
  ResponsiveAdaptedOverlayRoot,
  ResponsiveAdaptedOverlayTitle,
  ResponsiveOverlayBody,
  ResponsiveOverlayProvider,
  ResponsiveSyncedOverlayText,
  scheduleDoubleAnimationFrame,
  useAnchoredOverlayController,
  useDevModalPopoverCloseWarning,
  useDevPostOpenCheck,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useOverlayCloseRegistry,
  useRegisterOverlayClose,
  useResolvedOverlayTrigger,
  useResponsiveOverlayActions,
  useResponsiveOverlayOpen,
  useResponsiveOverlaySurface,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveOverlayPrimitiveActions,
  type ResponsiveSheetOptions,
  type ResponsiveShowCloseButton,
  type SlotRegistrationStore,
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
  type OverlayModalMode,
  type ResolvedSurfaceVariant,
  type ResponsiveConfig,
  type ResponsiveModalProp,
  type ResponsiveOverlayInput,
  type ResponsiveSurfaceSpec,
} from "@/lib/responsive-engine"
import type {
  ResponsiveOverlayHandle,
  ResponsiveOverlayPayloadRenderFn,
} from "@/lib/responsive-overlay-handle"

export type {
  SysthemeHoverCardHoverProps,
  SysthemeHoverCardTriggerProps,
  SysthemeHoverCardTriggerState,
}

type SysthemeHoverCardStage1Surface = "hover-card" | "drawer" | "sheet"

export type SysthemeHoverCardSurface =
  "hover-card" | "popover" | "drawer" | "sheet"

export type SysthemeHoverCardCoarseSurface =
  ResponsiveSurfaceSpec<SysthemeHoverCardSurface>

export type SysthemeHoverCardChangeEventDetails =
  | PreviewCardPrimitive.Root.ChangeEventDetails
  | PopoverPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails

export type SysthemeHoverCardActions = ResponsiveOverlayPrimitiveActions

export type SysthemeHoverCardDrawerProps = ResponsiveDrawerOptions
export type SysthemeHoverCardSheetProps = ResponsiveSheetOptions

export type SysthemeHoverCardPositioningProps = Pick<
  PreviewCardPrimitive.Positioner.Props,
  "align" | "alignOffset" | "side" | "sideOffset"
>

const SYSTHEME_HOVER_CARD_DEFAULT_MODAL: Readonly<
  Record<SysthemeHoverCardSurface, OverlayModalMode>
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

const EXTRA_SNAP_SURFACES_CACHE = new Map<
  string,
  readonly [ResolvedSurfaceVariant<"drawer" | "sheet">]
>()

function getExtraSnapSurfaces(
  variant: ResolvedSurfaceVariant<"drawer" | "sheet"> | undefined,
): readonly [ResolvedSurfaceVariant<"drawer" | "sheet">] | undefined {
  if (variant === undefined) {
    return undefined
  }
  const key = `${variant.surface}:${variant.edge}`
  let cached = EXTRA_SNAP_SURFACES_CACHE.get(key)
  if (cached === undefined) {
    cached = Object.freeze([variant] as const)
    EXTRA_SNAP_SURFACES_CACHE.set(key, cached)
  }
  return cached
}

function isResponsiveHoverCardSurface(
  value: string | null | undefined,
): value is SysthemeHoverCardSurface {
  return (
    value === "hover-card" ||
    value === "popover" ||
    value === "drawer" ||
    value === "sheet"
  )
}

function resolveHoverCardSurface(
  stage1: ResolvedSurfaceVariant<SysthemeHoverCardStage1Surface>,
  inputCapability: InputCapability,
  coarseSurface: SysthemeHoverCardCoarseSurface,
  defaultEdge: ResponsiveConfig["defaultEdge"] = responsiveConfig.defaultEdge,
): ResolvedSurfaceVariant<SysthemeHoverCardSurface> {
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

interface SysthemeHoverCardContextValue {
  readonly rootKind: HoverCardRootKind
  readonly componentName: string
  readonly closeRegistry: SlotRegistrationStore
  readonly registerContentFinalFocus: (
    finalFocus: ResponsiveOverlayFinalFocus,
  ) => () => void
}

const SysthemeHoverCardContext =
  createContext<SysthemeHoverCardContextValue | null>(null)

function useSysthemeHoverCardContext(
  partName: string,
): SysthemeHoverCardContextValue {
  const context = use(SysthemeHoverCardContext)
  if (context === null) {
    throw new Error(
      `${partName} must be used within SysthemeHoverCard or SysthemeLinkHoverCard.`,
    )
  }
  return context
}

export interface SysthemeHoverCardProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> {
  readonly responsive?:
    ResponsiveOverlayInput<"hover-card", TBreakpoint> | undefined
  readonly coarseSurface?: SysthemeHoverCardCoarseSurface | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: SysthemeHoverCardChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?: RefObject<SysthemeHoverCardActions | null> | undefined
  readonly modal?:
    ResponsiveModalProp<"popover" | "drawer" | "sheet"> | undefined
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly drawerProps?: SysthemeHoverCardDrawerProps | undefined
  readonly sheetProps?: SysthemeHoverCardSheetProps | undefined
  readonly children?:
    ReactNode | ResponsiveOverlayPayloadRenderFn<Payload> | undefined
}

export type SysthemeLinkHoverCardProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> = SysthemeHoverCardProps<Payload, TBreakpoint>

interface SysthemeHoverCardRootInternalProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> extends SysthemeHoverCardProps<Payload, TBreakpoint> {
  readonly rootKind: HoverCardRootKind
  readonly effectiveCoarseSurface: SysthemeHoverCardCoarseSurface
}

function SysthemeHoverCardRoot<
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
}: SysthemeHoverCardRootInternalProps<Payload, TBreakpoint>) {
  const config = useResponsiveConfig()
  const inputCapability = useInputCapability()

  const contentFinalFocusOwnerRef = useRef<symbol | null>(null)
  const contentFinalFocusRef = useRef<ResponsiveOverlayFinalFocus>(undefined)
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

  const transformResolved = useCallback(
    (stage1: ResolvedSurfaceVariant<SysthemeHoverCardStage1Surface>) =>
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
  const extraSnapSurfaces = getExtraSnapSurfaces(coarseResolvedVariant)

  const componentName =
    rootKind === "link" ? "SysthemeLinkHoverCard" : "SysthemeHoverCard"

  const {
    controller,
    nativeHandle,
    drawerHandle,
    sheetHandle,
    anchoredOpen,
    anchoredTriggerId,
  } = useAnchoredOverlayController<
    SysthemeHoverCardStage1Surface,
    SysthemeHoverCardChangeEventDetails,
    Payload,
    TBreakpoint,
    SysthemeHoverCardSurface,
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
    defaultModal: SYSTHEME_HOVER_CARD_DEFAULT_MODAL,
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
        return getPreviewCardPrimitiveHandle(overlayHandle)
      }
      if (nextSurface === "popover") {
        return getPopoverPrimitiveHandle(overlayHandle)
      }
      return undefined
    },
  })

  const {
    resolved,
    modal: controllerModal,
    payload: controllerPayload,
    actionsRef: controllerActionsRef,
    onOpenChange: controllerOnOpenChange,
    contextValue: controllerContextValue,
  } = controller
  const {
    resolveFinalFocus: controllerResolveFinalFocus,
    getTriggerElement: controllerGetTriggerElement,
  } = controllerContextValue.meta

  const surface = resolved.surface
  const isHoverCardSurface = surface === "hover-card"
  const isPopoverSurface = surface === "popover"

  const previewCardHandle = isHoverCardSurface
    ? (nativeHandle as PreviewCardPrimitive.Handle<Payload> | undefined)
    : undefined
  const popoverHandle = isPopoverSurface
    ? (nativeHandle as PopoverPrimitive.Handle<Payload> | undefined)
    : undefined

  const anchoredOpenRef = useRef(anchoredOpen)
  const prevAnchoredOpenRef = useRef(anchoredOpen)
  const prevHoverCardSurfaceRef = useRef(isHoverCardSurface)

  const armPendingFocusRestore = useCallback(() => {
    clearPendingFocusRestore()
    const scheduledAtCommitGen = commitGenRef.current
    const fallbackTrigger = controllerGetTriggerElement?.() ?? null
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
  }, [clearPendingFocusRestore, controllerGetTriggerElement])

  const restoreHoverCardFocus = useCallback(
    (capturedFallbackTrigger: HTMLElement | null = null) => {
      if (typeof document === "undefined") {
        return
      }
      const resolvedFinalFocus = controllerResolveFinalFocus(
        contentFinalFocusRef.current,
      )
      const fallbackTrigger =
        capturedFallbackTrigger ?? controllerGetTriggerElement?.() ?? null
      const seq = ++restoreSeqRef.current
      const restore = () => {
        if (
          !isMountedRef.current ||
          anchoredOpenRef.current ||
          restoreSeqRef.current !== seq
        ) {
          return
        }
        const target = resolveFinalFocusTarget(
          resolvedFinalFocus,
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
      // Base UI PreviewCard.Popup has no `finalFocus` prop; defer restoration until after close commit.
      if (typeof queueMicrotask === "function") {
        queueMicrotask(restore)
      } else {
        restore()
      }
    },
    [
      clearSuppressedTriggerFocus,
      controllerGetTriggerElement,
      controllerResolveFinalFocus,
    ],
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
          pending.fallbackTrigger ?? controllerGetTriggerElement?.() ?? null,
        )
      }
    } else if (anchoredOpen) {
      restoreSeqRef.current += 1
      clearPendingFocusRestore()
    }
  }, [
    anchoredOpen,
    clearPendingFocusRestore,
    controllerGetTriggerElement,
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
        clearSuppressedTriggerFocus()
        clearPendingFocusRestore()
      }
      const shouldRestoreFocus =
        !nextOpen &&
        (eventDetails.reason === "escape-key" ||
          eventDetails.reason === "imperative-action")
      // Arm focus-restore intent BEFORE notifying so synchronous controlled closes
      // (`flushSync`) settle cleanly, while ignored controlled closes leave focus
      // untouched until `anchoredOpen` actually commits `true -> false`.
      const armed = shouldRestoreFocus ? armPendingFocusRestore() : null
      try {
        controllerOnOpenChange(nextOpen, eventDetails)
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
      controllerOnOpenChange,
    ],
  )

  const registerContentFinalFocus = useCallback(
    (finalFocus: ResponsiveOverlayFinalFocus) => {
      const owner = Symbol("systheme-hover-card-final-focus")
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

  const closeRegistry = useOverlayCloseRegistry()

  const hoverCardContextValue = useMemo<SysthemeHoverCardContextValue>(
    () => ({
      rootKind,
      componentName,
      closeRegistry,
      registerContentFinalFocus,
    }),
    [closeRegistry, componentName, registerContentFinalFocus, rootKind],
  )

  const renderedChildren = resolveOverlayChildren(children, controllerPayload)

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
        controller={controller}
        showSwipeHandle={drawerProps?.showSwipeHandle}
        drawerDisablePointerDismissal={drawerProps?.disablePointerDismissal}
        sheetDisablePointerDismissal={sheetProps?.disablePointerDismissal}
        onOpenChangeComplete={onOpenChangeComplete}
        drawerHandle={drawerHandle}
        sheetHandle={sheetHandle}
        defaultTriggerId={defaultTriggerId}
      >
        {renderedChildren}
      </ResponsiveAdaptedOverlayRoot>
    )
  }

  return (
    <SysthemeHoverCardContext value={hoverCardContextValue}>
      <ResponsiveOverlayProvider value={controllerContextValue}>
        {overlayTree}
      </ResponsiveOverlayProvider>
    </SysthemeHoverCardContext>
  )
}

/**
 * 2-axis Breakpoint x Input Capability overlay for non-link entity previews
 * (author badges, `@mention` chips). Defaults to `responsive="md"` (via
 * `ResponsiveConfig.defaultResponsive`) and `coarseSurface="popover"`,
 * rendering a semantic `<button type="button">` trigger across all four
 * Surfaces.
 */
export function SysthemeHoverCard<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>({
  coarseSurface = "popover",
  ...props
}: SysthemeHoverCardProps<Payload, TBreakpoint>) {
  return (
    <SysthemeHoverCardRoot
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
export function SysthemeLinkHoverCard<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>({
  responsive,
  coarseSurface = "hover-card",
  ...props
}: SysthemeLinkHoverCardProps<Payload, TBreakpoint>) {
  if (responsive === undefined) {
    return (
      <SysthemeHoverCardRoot<Payload, Breakpoint>
        rootKind="link"
        responsive="base"
        effectiveCoarseSurface={coarseSurface}
        {...props}
      />
    )
  }

  return (
    <SysthemeHoverCardRoot<Payload, TBreakpoint>
      rootKind="link"
      responsive={responsive}
      effectiveCoarseSurface={coarseSurface}
      {...props}
    />
  )
}

export function SysthemeHoverCardTrigger<Payload = unknown>({
  ref,
  handle,
  id,
  payload,
  href,
  render,
  ...restProps
}: SysthemeHoverCardTriggerProps<Payload>) {
  const hoverCardContext = use(SysthemeHoverCardContext)
  const warnedEntityLinkRef = useRef(false)
  const {
    surface: activeSurface,
    edge: activeEdge,
    triggerId: effectiveId,
    triggerRef: mergedRef,
    isDetached,
  } = useResolvedOverlayTrigger<SysthemeHoverCardSurface, Payload, HTMLElement>(
    {
      handle,
      id,
      payload,
      ref,
      isSurface: isResponsiveHoverCardSurface,
      fallbackSurface: "hover-card",
      missingRootMessage:
        "SysthemeHoverCardTrigger must be used within SysthemeHoverCard, SysthemeLinkHoverCard, or provided with a handle.",
      hasRootContext: hoverCardContext !== null,
    },
  )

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
      "[systheme] SysthemeHoverCard: Received an `<a>` / `href` trigger inside <SysthemeHoverCard>. Use <SysthemeLinkHoverCard> for link previews so coarse touch taps navigate natively without double-tap traps.",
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

export type SysthemeHoverCardPopupState = Pick<
  PopoverPrimitive.Popup.State,
  "open" | "transitionStatus"
>

export interface SysthemeHoverCardContentProps
  extends
    Omit<PopoverPrimitive.Popup.Props, "className" | "style" | "render">,
    SysthemeHoverCardPositioningProps {
  readonly showCloseButton?:
    ResponsiveShowCloseButton<"drawer" | "sheet"> | undefined
  readonly closeIcon?: ReactNode | undefined
  readonly className?: string | undefined
  readonly innerClassName?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: SysthemeHoverCardPopupState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, SysthemeHoverCardPopupState>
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
  readonly surface: SysthemeHoverCardSurface
  readonly modal: OverlayModalMode
  readonly popupRef: RefObject<HTMLDivElement | null>
  readonly componentName: string
  readonly closeRegistry: SlotRegistrationStore
}) {
  const open = useResponsiveOverlayOpen()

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
        '[systheme] SysthemeLinkHoverCard: Opened adapted popup is missing a reachable `<a href>` or `[role="link"]`. Render a link inside <SysthemeHoverCardContent> so touch users can navigate after primary click interception.',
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
    closeComponentName: "SysthemeHoverCardClose",
    contentComponentName: "SysthemeHoverCardContent",
    closeRegistry,
  })

  return null
}

const HOVER_CARD_REDUCED_MOTION_CLASS =
  "motion-reduce:animate-none motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none motion-reduce:transition-none motion-reduce:duration-0"

export function SysthemeHoverCardContent({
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
}: SysthemeHoverCardContentProps) {
  const { rootKind, componentName, closeRegistry, registerContentFinalFocus } =
    useSysthemeHoverCardContext("SysthemeHoverCardContent")
  const { resolved, modal } =
    useResponsiveOverlaySurface<SysthemeHoverCardSurface>()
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
      closeRegistry={closeRegistry}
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
        className={cn("w-64", HOVER_CARD_REDUCED_MOTION_CLASS, className)}
        style={style}
        render={render}
        {...props}
      >
        {children}
        {devChecks}
      </PopoverContent>
    )
  }

  return (
    <ResponsiveAdaptedOverlayContent
      surface={resolved.surface}
      edge={resolved.edge}
      modal={modal}
      ref={mergedPopupRef}
      showCloseButton={showCloseButton}
      closeIcon={closeIcon}
      componentName={componentName}
      innerDataSlot="systheme-hover-card-inner"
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
    </ResponsiveAdaptedOverlayContent>
  )
}

export type SysthemeHoverCardHeaderProps = ComponentProps<"div">

export function SysthemeHoverCardHeader({
  className,
  ...props
}: SysthemeHoverCardHeaderProps) {
  useSysthemeHoverCardContext("SysthemeHoverCardHeader")
  const { resolved } = useResponsiveOverlaySurface<SysthemeHoverCardSurface>()

  if (resolved.surface === "hover-card") {
    return (
      <div
        data-slot="systheme-hover-card-header"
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

export type SysthemeHoverCardTitleProps = PopoverPrimitive.Title.Props

function HoverCardNativeText({
  defaultTagName,
  dataSlot,
  baseClassName,
  className,
  style,
  render,
  ref,
  ...props
}: SysthemeHoverCardTitleProps & {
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

export function SysthemeHoverCardTitle(props: SysthemeHoverCardTitleProps) {
  useSysthemeHoverCardContext("SysthemeHoverCardTitle")
  const { resolved } = useResponsiveOverlaySurface<SysthemeHoverCardSurface>()

  if (resolved.surface === "hover-card") {
    return (
      <HoverCardNativeText
        defaultTagName="div"
        dataSlot="systheme-hover-card-title"
        baseClassName="font-medium"
        {...props}
      />
    )
  }

  if (resolved.surface === "popover") {
    return (
      <ResponsiveSyncedOverlayText
        as={PopoverTitle}
        surface="popover"
        {...props}
      />
    )
  }

  return (
    <ResponsiveAdaptedOverlayTitle
      surface={resolved.surface}
      edge={resolved.edge}
      {...props}
    />
  )
}

export type SysthemeHoverCardDescriptionProps =
  PopoverPrimitive.Description.Props

export function SysthemeHoverCardDescription(
  props: SysthemeHoverCardDescriptionProps,
) {
  useSysthemeHoverCardContext("SysthemeHoverCardDescription")
  const { resolved } = useResponsiveOverlaySurface<SysthemeHoverCardSurface>()

  if (resolved.surface === "hover-card") {
    return (
      <HoverCardNativeText
        defaultTagName="p"
        dataSlot="systheme-hover-card-description"
        baseClassName="text-muted-foreground"
        {...props}
      />
    )
  }

  if (resolved.surface === "popover") {
    return (
      <ResponsiveSyncedOverlayText
        as={PopoverDescription}
        surface="popover"
        {...props}
      />
    )
  }

  return (
    <ResponsiveAdaptedOverlayDescription
      surface={resolved.surface}
      edge={resolved.edge}
      {...props}
    />
  )
}

export type SysthemeHoverCardBodyProps = ComponentProps<"div">

export function SysthemeHoverCardBody({
  className,
  ...props
}: SysthemeHoverCardBodyProps) {
  useSysthemeHoverCardContext("SysthemeHoverCardBody")
  const { resolved } = useResponsiveOverlaySurface<SysthemeHoverCardSurface>()

  if (resolved.surface === "hover-card" || resolved.surface === "popover") {
    return (
      <div
        data-slot="systheme-hover-card-body"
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
      dataSlot="systheme-hover-card-body"
      surface={resolved.surface}
      edge={resolved.edge}
      className={className}
      {...props}
    />
  )
}

export type SysthemeHoverCardFooterProps = ComponentProps<"div">

export function SysthemeHoverCardFooter({
  className,
  ...props
}: SysthemeHoverCardFooterProps) {
  useSysthemeHoverCardContext("SysthemeHoverCardFooter")
  const { resolved } = useResponsiveOverlaySurface<SysthemeHoverCardSurface>()

  if (resolved.surface === "hover-card" || resolved.surface === "popover") {
    return (
      <div
        data-slot="systheme-hover-card-footer"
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

export type SysthemeHoverCardCloseProps = PopoverPrimitive.Close.Props

interface HoverCardNativeCloseProps extends SysthemeHoverCardCloseProps {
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
  const handleClick: NonNullable<SysthemeHoverCardCloseProps["onClick"]> = (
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
      data-slot="systheme-hover-card-close"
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

export function SysthemeHoverCardClose(props: SysthemeHoverCardCloseProps) {
  const { closeRegistry } = useSysthemeHoverCardContext(
    "SysthemeHoverCardClose",
  )
  const { resolved } = useResponsiveOverlaySurface<SysthemeHoverCardSurface>()
  const { actions } = useResponsiveOverlayActions()

  useRegisterOverlayClose(closeRegistry, resolved.surface === "popover")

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
