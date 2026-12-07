"use client"

import {
  createContext,
  use,
  useMemo,
  useRef,
  type ComponentProps,
  type ComponentType,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  getDrawerPrimitiveHandle,
  getSheetPrimitiveHandle,
  useOptionalResponsiveOverlayActions,
  useOptionalResponsiveOverlayOpen,
  useOptionalResponsiveOverlaySurface,
  type ResponsiveOverlayMeta,
} from "@/components/ui/responsive-overlay-controller"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { useMergedRefs } from "@/lib/react-utils"
import { useResponsiveConfig } from "@/lib/responsive-config-context"
import {
  resolveSurfaceEdge,
  type DrawerSwipeDirection,
  type EdgeDirection,
  type OverlayModalMode,
  type ResolvedSurfaceVariant,
} from "@/lib/responsive-engine"
import type { ResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"
import {
  isVerticalEdge,
  resolveOverlayShowCloseButton,
  useAccessibleDialogNameWarning,
  useSyncedOverlayElementIdProps,
  useTrapFocusOutsideDismiss,
  type DrawerSnapPointsConfig,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayPrimitiveActions,
  type ResponsiveShowCloseButton,
} from "@/lib/responsive-overlay-helpers"

export {
  getOverlayPrimitiveHandle,
  resolveOverlayChildren,
  ResponsiveOverlayProvider,
  useAnchoredOverlayController,
  useOptionalResponsiveOverlay,
  useOptionalResponsiveOverlayActions,
  useOptionalResponsiveOverlayOpen,
  useOptionalResponsiveOverlaySurface,
  useOverlaySurfaceHandles,
  useResolvedOverlayTrigger,
  useResponsiveOverlay,
  useResponsiveOverlayActions,
  useResponsiveOverlayController,
  useResponsiveOverlayOpen,
  useResponsiveOverlaySurface,
  useUnanchoredOverlayController,
  type AnchoredOverlayControllerResult,
  type ResolvedOverlayTriggerResult,
  type ResponsiveOverlayActions,
  type ResponsiveOverlayActionsContextValue,
  type ResponsiveOverlayContextValue,
  type ResponsiveOverlayControllerResult,
  type ResponsiveOverlayMeta,
  type ResponsiveOverlayProviderProps,
  type ResponsiveOverlayState,
  type ResponsiveOverlaySurfaceState,
  type UnanchoredOverlayControllerResult,
  type UseAnchoredOverlayControllerOptions,
  type UseOverlaySurfaceHandlesOptions,
  type UseResolvedOverlayTriggerOptions,
  type UseResponsiveOverlayControllerOptions,
  type UseUnanchoredOverlayControllerOptions,
} from "@/components/ui/responsive-overlay-controller"

export {
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useSyncedRenderElementId,
  useTitleRegistry,
} from "@/lib/react-utils"

export {
  createOverlayChangeEventDetails,
  hasVerticalDrawerInTable,
  isVerticalEdge,
  resolveAdaptedPointerDismissal,
  resolveAndFocusTarget,
  resolveDrawerSnapPoints,
  resolveEmptyStateClassName,
  resolveFinalFocusTarget,
  resolveForcedNativeNonModal,
  resolveOverlayShowCloseButton,
  resolveOverlayTriggerSurface,
  resolveSurfaceModal,
  toBooleanModal,
  useAccessibleDialogNameWarning,
  useDetachedOverlayTrigger,
  useDevModalPopoverCloseWarning,
  useDevPostOpenCheck,
  useDrawerSnapPointsGuard,
  useNativeOverlayLifecycle,
  useNonModalFocusRestoration,
  useOverlayPrimitiveHandleBridge,
  useTrapFocusOutsideDismiss,
  type DrawerSnapPointsConfig,
  type OverlayPrimitiveHandleLike,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveOverlayPrimitiveActions,
  type ResponsiveSheetOptions,
  type ResponsiveShowCloseButton,
  type SyntheticOverlayChangeEventDetails,
} from "@/lib/responsive-overlay-helpers"

export interface OverlaySlotElementsContextValue {
  readonly leadingSlot: HTMLDivElement | null
  readonly trailingSlot: HTMLDivElement | null
}

export interface OverlaySlotActionsContextValue {
  readonly registerTitle?: ((id?: string) => () => void) | undefined
  readonly registerLeading?: (() => () => void) | undefined
  readonly registerTrailing?: (() => () => void) | undefined
}

export interface OverlaySlotsContextValue
  extends OverlaySlotElementsContextValue, OverlaySlotActionsContextValue {
  readonly showCloseButton: boolean
}

const OverlaySlotsContext = createContext<OverlaySlotsContextValue | null>(null)
const OverlaySlotElementsContext =
  createContext<OverlaySlotElementsContextValue | null>(null)
const OverlaySlotShowCloseContext = createContext<boolean | null>(null)
const OverlaySlotActionsContext =
  createContext<OverlaySlotActionsContextValue | null>(null)
const OverlayShellCloseContext = createContext<boolean | null>(null)

export type OverlaySlotsProviderProps =
  | {
      readonly value: OverlaySlotsContextValue
      readonly children: ReactNode
    }
  | {
      readonly value?: undefined
      readonly leadingSlot?: HTMLDivElement | null | undefined
      readonly trailingSlot?: HTMLDivElement | null | undefined
      readonly showCloseButton?: boolean | undefined
      readonly registerTitle?: ((id?: string) => () => void) | undefined
      readonly registerLeading?: (() => () => void) | undefined
      readonly registerTrailing?: (() => () => void) | undefined
      readonly children: ReactNode
    }

/**
 * Shared leading/trailing portal slot and `showCloseButton` context for
 * adapted overlay containers (`ActionSheet`, `ResponsiveNavigationMenu`,
 * `ResponsiveInspector`, and `ResponsiveActionBar`). Splits element slots,
 * close-button config, and stable registration actions into separate contexts
 * so config-only and action-only readers never re-render when slot DOM nodes attach.
 */
export function OverlaySlotsProvider(props: OverlaySlotsProviderProps) {
  const { children } = props
  const explicitValue = props.value
  const leadingSlot =
    explicitValue !== undefined
      ? explicitValue.leadingSlot
      : (props.leadingSlot ?? null)
  const trailingSlot =
    explicitValue !== undefined
      ? explicitValue.trailingSlot
      : (props.trailingSlot ?? null)
  const showCloseButton =
    explicitValue !== undefined
      ? explicitValue.showCloseButton
      : (props.showCloseButton ?? true)
  const registerTitle =
    explicitValue !== undefined
      ? explicitValue.registerTitle
      : props.registerTitle
  const registerLeading =
    explicitValue !== undefined
      ? explicitValue.registerLeading
      : props.registerLeading
  const registerTrailing =
    explicitValue !== undefined
      ? explicitValue.registerTrailing
      : props.registerTrailing

  const elementsValue = useMemo<OverlaySlotElementsContextValue>(
    () => ({ leadingSlot, trailingSlot }),
    [leadingSlot, trailingSlot],
  )

  const actionsValue = useMemo<OverlaySlotActionsContextValue>(
    () => ({ registerTitle, registerLeading, registerTrailing }),
    [registerLeading, registerTitle, registerTrailing],
  )

  const memoizedValue = useMemo<OverlaySlotsContextValue>(
    () =>
      explicitValue ?? {
        leadingSlot,
        trailingSlot,
        showCloseButton,
        registerTitle,
        registerLeading,
        registerTrailing,
      },
    [
      explicitValue,
      leadingSlot,
      registerLeading,
      registerTitle,
      registerTrailing,
      showCloseButton,
      trailingSlot,
    ],
  )

  return (
    <OverlaySlotActionsContext value={actionsValue}>
      <OverlaySlotShowCloseContext value={showCloseButton}>
        <OverlaySlotElementsContext value={elementsValue}>
          <OverlaySlotsContext value={memoizedValue}>
            {children}
          </OverlaySlotsContext>
        </OverlaySlotElementsContext>
      </OverlaySlotShowCloseContext>
    </OverlaySlotActionsContext>
  )
}

export function useOverlaySlots(): OverlaySlotsContextValue | null {
  return use(OverlaySlotsContext)
}

export function useOverlaySlotElements(
  enabled = true,
): OverlaySlotElementsContextValue | null {
  return enabled ? use(OverlaySlotElementsContext) : null
}

export function useOverlayShowCloseButton(): boolean | null {
  return use(OverlaySlotShowCloseContext)
}

export function useOverlaySlotActions(): OverlaySlotActionsContextValue | null {
  return use(OverlaySlotActionsContext)
}

export function useResolvedAdaptedEdge(
  surface: "drawer" | "sheet",
  edge: EdgeDirection | undefined,
): EdgeDirection {
  const { defaultEdge } = useResponsiveConfig()
  return resolveSurfaceEdge(surface, edge, defaultEdge)
}

export const OVERLAY_CLOSE_CLEARANCE_CLASS = "pe-12"

// overflow-y-auto: unstructured shell fallback; horizontal padding is supplied by RESPONSIVE_OVERLAY_UNSTRUCTURED_INNER_CLASS or caller innerClassName
export const RESPONSIVE_OVERLAY_INNER_CLASS =
  "flex min-h-0 flex-1 flex-col [&:not(:has([data-responsive-overlay-body]))]:overflow-y-auto [&:not(:has([data-responsive-overlay-body]))]:overscroll-contain"

const RESPONSIVE_OVERLAY_UNSTRUCTURED_INNER_CLASS =
  "[:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame])))]:gap-4 [:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame],[data-slot=drawer-header],[data-slot=sheet-header],[data-slot=drawer-footer],[data-slot=sheet-footer])))]:px-4 [:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame],[data-slot=drawer-header],[data-slot=sheet-header],[data-slot=drawer-footer],[data-slot=sheet-footer])))]:pt-4 [:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame])):has([data-slot=drawer-header],[data-slot=sheet-header],[data-slot=drawer-footer],[data-slot=sheet-footer])>*:not([data-slot=drawer-header],[data-slot=sheet-header],[data-slot=drawer-footer],[data-slot=sheet-footer]))]:px-4 [:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame])):has([data-slot=drawer-header],[data-slot=sheet-header],[data-slot=drawer-footer],[data-slot=sheet-footer])>*:first-child:not([data-slot=drawer-header],[data-slot=sheet-header],[data-slot=drawer-footer],[data-slot=sheet-footer]))]:pt-4 [:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame],[data-slot=drawer-footer],[data-slot=sheet-footer])))]:[--responsive-overlay-unstructured-pb:calc(1rem+var(--responsive-overlay-resolved-bottom-inset,0px))]"

interface ResponsiveOverlayInnerProps {
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection
  readonly dataSlot: string
  readonly padUnstructured: boolean
  readonly pickerInsetResetClassName: string
  readonly innerClassName?: string | undefined
  readonly children: ReactNode
}

function ResponsiveOverlayInner({
  surface,
  edge,
  dataSlot,
  padUnstructured,
  pickerInsetResetClassName,
  innerClassName,
  children,
}: ResponsiveOverlayInnerProps) {
  return (
    <div
      data-slot={dataSlot}
      data-surface={surface}
      data-edge={edge}
      className={cn(
        RESPONSIVE_OVERLAY_INNER_CLASS,
        surface === "sheet" && "[:where(&)]:gap-[inherit]",
        "[--responsive-overlay-default-bottom-inset:0px] data-[edge=left]:[--responsive-overlay-default-bottom-inset:env(safe-area-inset-bottom,0px)] data-[edge=right]:[--responsive-overlay-default-bottom-inset:env(safe-area-inset-bottom,0px)] [--responsive-overlay-resolved-bottom-inset:var(--responsive-overlay-bottom-inset,var(--responsive-overlay-default-bottom-inset,0px))] [:where(&)]:pb-(--responsive-overlay-unstructured-pb,var(--responsive-overlay-resolved-bottom-inset))",
        surface === "drawer"
          ? "data-[edge=bottom]:[--responsive-overlay-default-bottom-inset:max(env(safe-area-inset-bottom,0px),var(--drawer-keyboard-inset,0px))]"
          : "data-[edge=bottom]:[--responsive-overlay-default-bottom-inset:env(safe-area-inset-bottom,0px)]",
        pickerInsetResetClassName,
        padUnstructured && RESPONSIVE_OVERLAY_UNSTRUCTURED_INNER_CLASS,
        innerClassName,
      )}
    >
      {children}
    </div>
  )
}

export interface ResponsiveOverlayBodyProps extends ComponentProps<"div"> {
  readonly dataSlot?: string | undefined
  readonly surface?: "drawer" | "sheet" | undefined
  readonly edge?: EdgeDirection | undefined
}

export function ResponsiveOverlayBody({
  className,
  dataSlot = "responsive-overlay-body",
  surface,
  edge,
  ...props
}: ResponsiveOverlayBodyProps) {
  return (
    <div
      data-slot={dataSlot}
      data-responsive-overlay-body=""
      data-surface={surface}
      data-edge={edge}
      // overflow-y-auto: shared scrollable body primitive; callers supply horizontal padding or adapted surface
      className={cn(
        "min-h-0 flex-1 overflow-y-auto overscroll-contain",
        surface === "drawer" && "px-4 py-4",
        surface === "sheet" &&
          "-my-1 px-4 py-1 first:mt-0 first:pt-4 last:mb-0 last:pb-4",
        className,
      )}
      {...props}
    />
  )
}

export interface ResponsiveDrawerContentShellProps extends Omit<
  DrawerPrimitive.Popup.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly edge: EdgeDirection
  readonly showCloseButton?: boolean | undefined
  readonly closeIcon?: ReactNode | undefined
  readonly innerClassName?: string | undefined
  readonly innerDataSlot?: string | undefined
  readonly padUnstructured?: boolean | undefined
  readonly open?: boolean | undefined
  readonly warnMissingAccessibleName?: boolean | undefined
  readonly componentName?: string | undefined
}

/**
 * Shared Drawer shell wrapping unmodified host `DrawerContent` unconditionally
 * inside `<Drawer.VirtualKeyboardProvider>` across all 4 Edge Directions:
 * - Preserves identical React tree depth so `Drawer ↔ Drawer` edge morphs never unmount.
 * - Attaches dynamic snap-point padding directly on `DrawerContent` (`Drawer.Popup`)
 *   because Base UI registers `--drawer-snap-point-offset` and `--drawer-swipe-movement-y`
 *   with `inherits: false`.
 * - Coordinates structured `*Body` scrolling and CSS `:has()` unstructured drop-in scrolling.
 * - Applies `max(env(safe-area-inset-bottom, 0px), var(--drawer-keyboard-inset, 0px))`
 *   on `edge === "bottom"` and `env(safe-area-inset-bottom, 0px)` on full-height
 *   lateral edges (`edge === "left"` / `"right"`) purely via CSS custom-property gating.
 */
export function ResponsiveDrawerContentShell({
  edge,
  showCloseButton = false,
  closeIcon,
  className,
  innerClassName,
  innerDataSlot = "responsive-overlay-inner",
  padUnstructured = false,
  open: openProp,
  warnMissingAccessibleName = true,
  componentName = "ResponsiveOverlay",
  finalFocus: finalFocusProp,
  ref,
  children,
  ...props
}: ResponsiveDrawerContentShellProps) {
  const overlayActions = useOptionalResponsiveOverlayActions()
  const overlayOpen = useOptionalResponsiveOverlayOpen()
  const popupRef = useRef<HTMLDivElement | null>(null)
  const mergedRef = useMergedRefs(popupRef, ref)
  const resolvedOpen = openProp ?? overlayOpen ?? true
  const resolvedFinalFocus = overlayActions
    ? overlayActions.meta.resolveFinalFocus(finalFocusProp)
    : finalFocusProp

  useAccessibleDialogNameWarning({
    open: resolvedOpen,
    popupRef,
    enabled: warnMissingAccessibleName,
    componentName,
  })

  return (
    <DrawerPrimitive.VirtualKeyboardProvider>
      <DrawerContent
        ref={mergedRef}
        data-surface="drawer"
        data-edge={edge}
        finalFocus={resolvedFinalFocus}
        className={cn(
          "motion-reduce:transition-none motion-reduce:duration-0 motion-reduce:animate-none motion-reduce:data-ending-style:duration-0",
          "[&>[data-slot=drawer-swipe-handle]]:after:bg-muted-foreground/25",
          "data-[edge=bottom]:data-snap-points:pb-[max(0px,calc(var(--drawer-snap-point-offset,0px)+var(--drawer-swipe-movement-y,0px)))]",
          "data-[edge=top]:data-snap-points:pt-[max(0px,calc(-1*var(--drawer-snap-point-offset,0px)-var(--drawer-swipe-movement-y,0px)))]",
          className,
        )}
        {...props}
      >
        <OverlayShellCloseContext value={showCloseButton}>
          <ResponsiveOverlayInner
            surface="drawer"
            edge={edge}
            dataSlot={innerDataSlot}
            padUnstructured={padUnstructured}
            pickerInsetResetClassName="[&:has([data-responsive-picker-frame])]:[--responsive-overlay-bottom-inset:0px]"
            innerClassName={innerClassName}
          >
            {children}
          </ResponsiveOverlayInner>
        </OverlayShellCloseContext>
        {showCloseButton ? (
          <ResponsiveOverlayCloseButton
            surface="drawer"
            closeIcon={closeIcon}
            className="group-data-[swipe-direction=left]/drawer-popup:end-5"
          />
        ) : null}
      </DrawerContent>
    </DrawerPrimitive.VirtualKeyboardProvider>
  )
}

export const DEFAULT_OVERLAY_CLOSE_ICON = (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </svg>
)

const OVERLAY_DRAWER_CLOSE_CLASS =
  "absolute top-3 end-3 after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-x-1/2 after:-translate-y-1/2 after:content-['']"

const OVERLAY_SHEET_CLOSE_CLASS =
  "absolute top-3 end-3 after:content-none after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-x-1/2 after:-translate-y-1/2 any-pointer-coarse:after:content-['']"

const SHEET_MODAL_RTL_CLOSE_FLIP_CLASS =
  "rtl:[&>:where([data-slot=sheet-close].right-2)]:right-auto rtl:[&>:where([data-slot=sheet-close].right-2)]:left-2 rtl:[&>:where([data-slot=sheet-close].right-3)]:right-auto rtl:[&>:where([data-slot=sheet-close].right-3)]:left-3 rtl:[&>:where([data-slot=sheet-close].right-4)]:right-auto rtl:[&>:where([data-slot=sheet-close].right-4)]:left-4"

export interface ResponsiveOverlayCloseButtonProps extends Omit<
  ComponentProps<typeof Button>,
  "children" | "className"
> {
  readonly surface: "drawer" | "sheet" | "panel" | "dialog"
  readonly closeIcon?: ReactNode | undefined
  readonly className?: string | undefined
  readonly children?: ReactNode | undefined
}

export function ResponsiveOverlayCloseButton({
  surface,
  closeIcon,
  className,
  variant = "ghost",
  size = "icon-sm",
  render,
  children,
  ...props
}: ResponsiveOverlayCloseButtonProps) {
  const resolvedClassName = cn(
    surface === "drawer"
      ? OVERLAY_DRAWER_CLOSE_CLASS
      : OVERLAY_SHEET_CLOSE_CLASS,
    surface === "dialog" && "top-2 end-2",
    className,
  )
  const content = children ?? (
    <>
      {closeIcon !== undefined ? (
        <span aria-hidden="true" className="contents">
          {closeIcon}
        </span>
      ) : (
        DEFAULT_OVERLAY_CLOSE_ICON
      )}
      <span className="sr-only">Close</span>
    </>
  )
  if (surface === "panel" || surface === "dialog") {
    return (
      <Button
        variant={variant}
        size={size}
        className={resolvedClassName}
        render={render}
        {...props}
      >
        {content}
      </Button>
    )
  }
  const button = (
    <Button
      variant={variant}
      size={size}
      className={resolvedClassName}
      render={render}
      {...props}
    />
  )
  return surface === "drawer" ? (
    <DrawerClose render={button}>{content}</DrawerClose>
  ) : (
    <SheetClose render={button}>{content}</SheetClose>
  )
}

interface OverlaySheetDismissContextValue {
  readonly disablePointerDismissal: boolean
  readonly onOpenChange:
    | ((
        open: boolean,
        eventDetails: ResponsiveOverlayChangeEventDetails,
      ) => void)
    | undefined
}

export function resolveOverlayDismissTriggerElement(
  meta: ResponsiveOverlayMeta<unknown> | undefined,
  activeTriggerId?: string | null | undefined,
): HTMLElement | null {
  const inlineEl = meta?.getTriggerElement?.() ?? null
  if (inlineEl !== null) {
    return inlineEl
  }
  const triggerId =
    activeTriggerId ?? meta?.handle?.getSnapshot().activeTriggerId ?? null
  if (triggerId !== null && typeof document !== "undefined") {
    return document.getElementById(triggerId)
  }
  return meta?.triggerRef.current ?? null
}

const OverlaySheetDismissContext =
  createContext<OverlaySheetDismissContextValue | null>(null)

export interface ResponsiveSheetContentShellProps extends Omit<
  DialogPrimitive.Popup.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly edge: EdgeDirection
  readonly modal?: OverlayModalMode | undefined
  readonly showCloseButton?: boolean | undefined
  readonly closeIcon?: ReactNode | undefined
  readonly open?: boolean | undefined
  readonly disablePointerDismissal?: boolean | undefined
  readonly warnMissingAccessibleName?: boolean | undefined
  readonly componentName?: string | undefined
  readonly innerClassName?: string | undefined
  readonly innerDataSlot?: string | undefined
  readonly padUnstructured?: boolean | undefined
}

/**
 * Shared Sheet shell mirroring `ResponsiveDrawerContentShell`:
 * - Renders 100% unmodified stock `SheetContent` across all `modal` modes
 *   (`true`, `false`, `"trap-focus"`), stamping `data-non-modal=""` whenever
 *   `modal !== true` so Option 2 CSS `:has(~)` hides `[data-slot="sheet-overlay"]`
 *   with zero preset forks (ADR-0015).
 * - Pairs `modal="trap-focus"` with `useTrapFocusOutsideDismiss` so outside-press
 *   dismissal works while the stock backdrop stays `display: none`.
 * - Applies `max-h-dvh`, inherits `SheetContent` `gap-*` into the inner wrapper
 *   via `[:where(&)]:gap-[inherit]`, stamps `data-surface="sheet"` and
 *   `data-edge={edge}`, and coordinates bottom safe-area clearance.
 */
export function ResponsiveSheetContentShell({
  edge,
  className,
  innerClassName,
  innerDataSlot = "responsive-overlay-inner",
  padUnstructured = false,
  modal: modalProp,
  showCloseButton = true,
  closeIcon,
  open: openProp,
  disablePointerDismissal: disablePointerDismissalProp,
  warnMissingAccessibleName = true,
  componentName = "ResponsiveOverlay",
  finalFocus: finalFocusProp,
  ref,
  children,
  ...props
}: ResponsiveSheetContentShellProps) {
  const overlayActions = useOptionalResponsiveOverlayActions()
  const overlaySurface = useOptionalResponsiveOverlaySurface()
  const overlayOpen = useOptionalResponsiveOverlayOpen()
  const sheetDismissContext = use(OverlaySheetDismissContext)
  const popupRef = useRef<HTMLDivElement | null>(null)
  const mergedRef = useMergedRefs(popupRef, ref)
  const resolvedModal = modalProp ?? overlaySurface?.modal ?? true
  const resolvedOpen = openProp ?? overlayOpen ?? true
  const resolvedFinalFocus = overlayActions
    ? overlayActions.meta.resolveFinalFocus(finalFocusProp)
    : finalFocusProp
  const resolvedDisablePointerDismissal =
    disablePointerDismissalProp ??
    sheetDismissContext?.disablePointerDismissal ??
    false
  const hasCustomCloseControl = closeIcon !== undefined

  useAccessibleDialogNameWarning({
    open: resolvedOpen,
    popupRef,
    enabled: warnMissingAccessibleName,
    componentName,
  })

  useTrapFocusOutsideDismiss({
    open: resolvedOpen,
    modal: resolvedModal,
    popupRef,
    disablePointerDismissal: resolvedDisablePointerDismissal,
    onOpenChange:
      sheetDismissContext?.onOpenChange ?? overlayActions?.actions.onOpenChange,
    handle: overlayActions?.meta.handle,
    getTriggerElement: () =>
      resolveOverlayDismissTriggerElement(overlayActions?.meta),
  })

  return (
    <SheetContent
      ref={mergedRef}
      side={edge}
      showCloseButton={hasCustomCloseControl ? false : showCloseButton}
      finalFocus={resolvedFinalFocus}
      data-surface="sheet"
      data-edge={edge}
      data-non-modal={resolvedModal !== true ? "" : undefined}
      className={cn(
        "max-h-dvh motion-reduce:transition-none motion-reduce:duration-0 motion-reduce:animate-none",
        !hasCustomCloseControl && SHEET_MODAL_RTL_CLOSE_FLIP_CLASS,
        className,
      )}
      {...props}
    >
      <OverlayShellCloseContext value={showCloseButton}>
        <ResponsiveOverlayInner
          surface="sheet"
          edge={edge}
          dataSlot={innerDataSlot}
          padUnstructured={padUnstructured}
          pickerInsetResetClassName="[&:has([data-responsive-picker-frame])]:[--responsive-overlay-bottom-inset:0px]"
          innerClassName={innerClassName}
        >
          {children}
        </ResponsiveOverlayInner>
      </OverlayShellCloseContext>
      {hasCustomCloseControl && showCloseButton ? (
        <ResponsiveOverlayCloseButton surface="sheet" closeIcon={closeIcon} />
      ) : null}
    </SheetContent>
  )
}

export interface ResponsiveAdaptedOverlayContentProps extends Omit<
  DialogPrimitive.Popup.Props,
  "className"
> {
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection
  readonly modal?: OverlayModalMode | undefined
  readonly showCloseButton?:
    ResponsiveShowCloseButton<"drawer" | "sheet"> | undefined
  readonly closeIcon?: ReactNode | undefined
  readonly innerClassName?: string | undefined
  readonly innerDataSlot?: string | undefined
  readonly padUnstructured?: boolean | undefined
  readonly componentName?: string | undefined
  readonly className?: string | undefined
}

/**
 * Shared adapted content shell dispatcher routing `"drawer"` to
 * `ResponsiveDrawerContentShell` and `"sheet"` to
 * `ResponsiveSheetContentShell` (preserving `resolveOverlayShowCloseButton`,
 * `data-non-modal`, and `useTrapFocusOutsideDismiss`).
 */
export function ResponsiveAdaptedOverlayContent({
  surface,
  edge,
  modal,
  showCloseButton,
  closeIcon,
  innerClassName,
  innerDataSlot,
  padUnstructured,
  componentName,
  className,
  children,
  ...props
}: ResponsiveAdaptedOverlayContentProps) {
  const resolvedShowCloseButton = resolveOverlayShowCloseButton(
    showCloseButton,
    surface,
  )

  if (surface === "drawer") {
    return (
      <ResponsiveDrawerContentShell
        edge={edge}
        showCloseButton={resolvedShowCloseButton}
        closeIcon={closeIcon}
        innerClassName={innerClassName}
        innerDataSlot={innerDataSlot}
        padUnstructured={padUnstructured}
        componentName={componentName}
        className={className}
        {...(props as Omit<DrawerPrimitive.Popup.Props, "className">)}
      >
        {children}
      </ResponsiveDrawerContentShell>
    )
  }

  return (
    <ResponsiveSheetContentShell
      edge={edge}
      modal={modal}
      showCloseButton={resolvedShowCloseButton}
      closeIcon={closeIcon}
      innerClassName={innerClassName}
      innerDataSlot={innerDataSlot}
      padUnstructured={padUnstructured}
      componentName={componentName}
      className={className}
      {...props}
    >
      {children}
    </ResponsiveSheetContentShell>
  )
}

type AdaptedOverlayOpenChangeHandler = (
  open: boolean,
  eventDetails:
    | DrawerPrimitive.Root.ChangeEventDetails
    | DialogPrimitive.Root.ChangeEventDetails,
) => void

export interface ResponsiveAdaptedOverlayControllerLike {
  readonly resolved: ResolvedSurfaceVariant<string>
  readonly open: boolean
  readonly modal: OverlayModalMode
  readonly snapPointsProps: DrawerSnapPointsConfig
  readonly triggerId: string | null | undefined
  readonly actionsRef: RefObject<ResponsiveOverlayPrimitiveActions | null>
  readonly onOpenChange: AdaptedOverlayOpenChangeHandler
}

interface ResponsiveAdaptedOverlayRootBaseProps<Payload = unknown> {
  readonly surface: "drawer" | "sheet"
  readonly modal?: OverlayModalMode | undefined
  readonly swipeDirection?: DrawerSwipeDirection | undefined
  readonly showSwipeHandle?: boolean | undefined
  readonly drawerDisablePointerDismissal?: boolean | undefined
  readonly sheetDisablePointerDismissal?: boolean | undefined
  readonly onOpenChange?: AdaptedOverlayOpenChangeHandler | undefined
  readonly onDrawerOpenChange?:
    | ((
        open: boolean,
        eventDetails: DrawerPrimitive.Root.ChangeEventDetails,
      ) => void)
    | undefined
  readonly onSheetOpenChange?:
    | ((
        open: boolean,
        eventDetails: DialogPrimitive.Root.ChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<ResponsiveOverlayPrimitiveActions | null> | undefined
  readonly drawerHandle?: DrawerPrimitive.Handle<Payload> | undefined
  readonly sheetHandle?: DialogPrimitive.Handle<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly snapPointsProps?: DrawerSnapPointsConfig | undefined
  readonly children: ReactNode
}

export type ResponsiveAdaptedOverlayRootProps<Payload = unknown> =
  | (ResponsiveAdaptedOverlayRootBaseProps<Payload> & {
      readonly controller?: undefined
      readonly open: boolean
    })
  | (ResponsiveAdaptedOverlayRootBaseProps<Payload> & {
      readonly controller: ResponsiveAdaptedOverlayControllerLike
      readonly open?: boolean | undefined
    })

export function ResponsiveAdaptedOverlayRoot<Payload = unknown>({
  controller,
  surface,
  open: openProp,
  modal: modalProp,
  swipeDirection: swipeDirectionProp,
  showSwipeHandle,
  drawerDisablePointerDismissal,
  sheetDisablePointerDismissal,
  onOpenChange: onOpenChangeProp,
  onDrawerOpenChange,
  onSheetOpenChange,
  onOpenChangeComplete,
  actionsRef: actionsRefProp,
  drawerHandle,
  sheetHandle,
  triggerId: triggerIdProp,
  defaultTriggerId,
  snapPointsProps: snapPointsPropsProp,
  children,
}: ResponsiveAdaptedOverlayRootProps<Payload>) {
  const open = openProp ?? controller?.open ?? false
  const modal = modalProp ?? controller?.modal
  const swipeDirection: DrawerSwipeDirection =
    swipeDirectionProp ??
    (controller?.resolved.surface === "drawer"
      ? ((
          controller.resolved as {
            readonly swipeDirection?: DrawerSwipeDirection | undefined
          }
        ).swipeDirection ?? "down")
      : "down")
  const onOpenChange = onOpenChangeProp ?? controller?.onOpenChange
  const actionsRef = actionsRefProp ?? controller?.actionsRef
  const triggerId =
    triggerIdProp !== undefined ? triggerIdProp : controller?.triggerId
  const snapPointsProps = snapPointsPropsProp ?? controller?.snapPointsProps
  const resolvedSheetOnOpenChange = onSheetOpenChange ?? onOpenChange
  const sheetDismissValue = useMemo<OverlaySheetDismissContextValue>(
    () => ({
      disablePointerDismissal: Boolean(sheetDisablePointerDismissal),
      onOpenChange: resolvedSheetOnOpenChange as
        OverlaySheetDismissContextValue["onOpenChange"] | undefined,
    }),
    [resolvedSheetOnOpenChange, sheetDisablePointerDismissal],
  )

  if (surface === "drawer") {
    return (
      <Drawer
        open={open}
        modal={modal}
        swipeDirection={swipeDirection}
        showSwipeHandle={showSwipeHandle}
        disablePointerDismissal={drawerDisablePointerDismissal}
        onOpenChange={onDrawerOpenChange ?? onOpenChange}
        onOpenChangeComplete={onOpenChangeComplete}
        actionsRef={actionsRef}
        handle={drawerHandle}
        triggerId={triggerId}
        defaultTriggerId={defaultTriggerId}
        snapPoints={snapPointsProps?.snapPoints}
        snapPoint={snapPointsProps?.snapPoint}
        defaultSnapPoint={snapPointsProps?.defaultSnapPoint}
        onSnapPointChange={snapPointsProps?.onSnapPointChange}
        snapToSequentialPoints={snapPointsProps?.snapToSequentialPoints}
      >
        {children}
      </Drawer>
    )
  }

  return (
    <OverlaySheetDismissContext value={sheetDismissValue}>
      <Sheet
        open={open}
        modal={modal}
        disablePointerDismissal={sheetDisablePointerDismissal}
        onOpenChange={resolvedSheetOnOpenChange}
        onOpenChangeComplete={onOpenChangeComplete}
        actionsRef={actionsRef}
        handle={sheetHandle}
        triggerId={triggerId}
        defaultTriggerId={defaultTriggerId}
      >
        {children}
      </Sheet>
    </OverlaySheetDismissContext>
  )
}

export function ResponsiveAdaptedOverlayHeader({
  surface,
  edge,
  clearCloseButton,
  className,
  ...props
}: ComponentProps<"div"> & {
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection | undefined
  readonly clearCloseButton?: boolean | undefined
}) {
  const resolvedEdge = useResolvedAdaptedEdge(surface, edge)
  const slotsShowClose = useOverlayShowCloseButton()
  const shellHasClose = use(OverlayShellCloseContext)
  const hasExplicitDataAttr = Object.hasOwn(props, "data-has-close")
  const explicitDataHasClose = (
    props as { readonly "data-has-close"?: unknown }
  )["data-has-close"]
  const hasClose =
    clearCloseButton !== undefined
      ? clearCloseButton
      : hasExplicitDataAttr
        ? explicitDataHasClose !== undefined &&
          explicitDataHasClose !== false &&
          explicitDataHasClose !== "false"
        : surface === "sheet"
          ? (slotsShowClose ?? shellHasClose ?? false)
          : (shellHasClose ?? false)

  const drawerCloseClearanceClass = !hasClose
    ? undefined
    : isVerticalEdge(resolvedEdge)
      ? "px-12"
      : resolvedEdge === "left"
        ? "pe-14"
        : OVERLAY_CLOSE_CLEARANCE_CLASS

  return surface === "drawer" ? (
    <DrawerHeader
      data-surface="drawer"
      data-edge={resolvedEdge}
      className={cn("md:text-start", drawerCloseClearanceClass, className)}
      {...props}
      data-has-close={hasClose ? "" : undefined}
    />
  ) : (
    <SheetHeader
      data-surface="sheet"
      data-edge={resolvedEdge}
      className={cn(
        "shrink-0",
        hasClose && OVERLAY_CLOSE_CLEARANCE_CLASS,
        className,
      )}
      {...props}
      data-has-close={hasClose ? "" : undefined}
    />
  )
}

export type ResponsiveSyncedOverlayTextProps<TProps extends object> = TProps & {
  readonly as: ComponentType<TProps>
  readonly surface: string
}

/**
 * Shared single-call `useSyncedOverlayElementIdProps` wrapper for native
 * `Title` and `Description` stock components so custom `render` DOM IDs stay
 * synced and function-form `className` resolves without host import coupling.
 */
export function ResponsiveSyncedOverlayText<TProps extends object>({
  as: Component,
  surface,
  ...props
}: ResponsiveSyncedOverlayTextProps<TProps>) {
  const { className, id, render, ref, ...restProps } = props as {
    readonly className?:
      | string
      | ((state: Record<string, never>) => string | undefined)
      | undefined
    readonly id?: string | undefined
    readonly render?:
      ReactElement | ComponentRenderFn<HTMLProps, never> | undefined
    readonly ref?: Ref<HTMLElement> | undefined
  }
  const syncedProps = useSyncedOverlayElementIdProps({
    render,
    id,
    ref,
    className,
  })
  const mergedProps = {
    "data-surface": surface,
    ...restProps,
    ...syncedProps,
  } as unknown as TProps
  return <Component {...mergedProps} />
}

export function ResponsiveAdaptedOverlayTitle({
  surface,
  edge,
  className,
  id,
  render,
  ref,
  ...props
}: DrawerPrimitive.Title.Props & {
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection | undefined
}) {
  const resolvedEdge = useResolvedAdaptedEdge(surface, edge)
  const syncedTitleProps = useSyncedOverlayElementIdProps({
    render,
    id,
    ref,
    className,
  })
  return surface === "drawer" ? (
    <DrawerTitle
      data-surface="drawer"
      data-edge={resolvedEdge}
      {...props}
      {...syncedTitleProps}
    />
  ) : (
    <SheetTitle
      data-surface="sheet"
      data-edge={resolvedEdge}
      {...props}
      {...syncedTitleProps}
    />
  )
}

export function ResponsiveAdaptedOverlayDescription({
  surface,
  edge,
  className,
  id,
  render,
  ref,
  ...props
}: DrawerPrimitive.Description.Props & {
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection | undefined
}) {
  const resolvedEdge = useResolvedAdaptedEdge(surface, edge)
  const syncedDescriptionProps = useSyncedOverlayElementIdProps({
    render,
    id,
    ref,
    className,
  })
  return surface === "drawer" ? (
    <DrawerDescription
      data-surface="drawer"
      data-edge={resolvedEdge}
      {...props}
      {...syncedDescriptionProps}
    />
  ) : (
    <SheetDescription
      data-surface="sheet"
      data-edge={resolvedEdge}
      {...props}
      {...syncedDescriptionProps}
    />
  )
}

const OVERLAY_FOOTER_CLOSE_BUTTON_CLASS =
  "any-pointer-coarse:min-h-11 any-pointer-coarse:min-w-11"

export function ResponsiveOverlayFooterCloseButton({
  className,
  variant = "outline",
  ...props
}: ComponentProps<typeof Button>) {
  return (
    <Button
      variant={variant}
      className={cn(OVERLAY_FOOTER_CLOSE_BUTTON_CLASS, className)}
      {...props}
    />
  )
}

export function ResponsiveAdaptedOverlayFooter({
  surface,
  edge,
  showCloseButton = false,
  className,
  children,
  ...props
}: ComponentProps<"div"> & {
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection | undefined
  readonly showCloseButton?: boolean | undefined
}) {
  const resolvedEdge = useResolvedAdaptedEdge(surface, edge)
  return surface === "drawer" ? (
    <DrawerFooter
      data-surface="drawer"
      data-edge={resolvedEdge}
      className={className}
      {...props}
    >
      {children}
      {showCloseButton ? (
        <DrawerClose render={<ResponsiveOverlayFooterCloseButton />}>
          Close
        </DrawerClose>
      ) : null}
    </DrawerFooter>
  ) : (
    <SheetFooter
      data-surface="sheet"
      data-edge={resolvedEdge}
      className={cn("shrink-0", className)}
      {...props}
    >
      {children}
      {showCloseButton ? (
        <SheetClose render={<ResponsiveOverlayFooterCloseButton />}>
          Close
        </SheetClose>
      ) : null}
    </SheetFooter>
  )
}

export function ResponsiveAdaptedOverlayClose({
  surface,
  edge,
  ...props
}: DrawerPrimitive.Close.Props & {
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection | undefined
}) {
  const resolvedEdge = useResolvedAdaptedEdge(surface, edge)
  return surface === "drawer" ? (
    <DrawerClose data-surface="drawer" data-edge={resolvedEdge} {...props} />
  ) : (
    <SheetClose
      data-surface="sheet"
      data-edge={resolvedEdge}
      {...(props as DialogPrimitive.Close.Props)}
    />
  )
}

export function ResponsiveAdaptedOverlayTrigger<Payload = unknown>({
  surface,
  edge,
  handle,
  payload,
  id,
  ref,
  ...props
}: Omit<DrawerPrimitive.Trigger.Props<Payload>, "handle"> & {
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection | undefined
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
}) {
  const resolvedEdge = useResolvedAdaptedEdge(surface, edge)
  if (surface === "drawer") {
    return (
      <DrawerTrigger
        ref={ref}
        id={id}
        handle={getDrawerPrimitiveHandle(handle, true)}
        payload={payload}
        data-surface="drawer"
        data-edge={resolvedEdge}
        {...props}
      />
    )
  }

  return (
    <SheetTrigger
      ref={ref}
      id={id}
      handle={getSheetPrimitiveHandle(handle, true)}
      payload={payload}
      data-surface="sheet"
      data-edge={resolvedEdge}
      {...(props as Omit<DialogPrimitive.Trigger.Props<Payload>, "handle">)}
    />
  )
}
