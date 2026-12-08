"use client"

import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { Toolbar as ToolbarPrimitive } from "@base-ui/react/toolbar"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { cn } from "cn"
import { Badge } from "@/components/ui/badge"
import { type Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  DEFAULT_OVERLAY_CLOSE_ICON,
  OVERLAY_CLOSE_CLEARANCE_CLASS,
  OverlaySlotsProvider,
  ResponsiveAdaptedOverlayDescription,
  ResponsiveAdaptedOverlayHeader,
  ResponsiveAdaptedOverlayRoot,
  ResponsiveAdaptedOverlayTitle,
  ResponsiveDrawerContentShell,
  ResponsiveOverlayProvider,
  ResponsiveSheetContentShell,
  createOverlayChangeEventDetails,
  resolveAdaptedPointerDismissal,
  resolveForcedNativeNonModal,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useNativeOverlayLifecycle,
  useNonModalFocusRestoration,
  useOverlaySlotActions,
  useOverlaySlotElements,
  useResponsiveOverlayController,
  useSyncedRenderElementId,
  useTitleRegistry,
  type DrawerSnapPointsConfig,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveOverlayPrimitiveActions,
  type ResponsiveSheetOptions,
} from "@/components/ui/responsive-overlay"
import { useVirtualKeyboard } from "@/hooks/use-virtual-keyboard"
import {
  isEditableEventTarget,
  useCommandShortcut,
} from "@/lib/keyboard-shortcut-store"
import {
  renderInOptionalSlot,
  useRequiredContext,
  useSlotRegistrationCounter,
} from "@/lib/react-utils"
import { useResponsiveDefaultEdge } from "@/lib/responsive-config-context"
import {
  resolveSurfaceEdge,
  type Breakpoint,
  type EdgeDirection,
  type OverlayModalMode,
  type ResponsiveInput,
  type ResponsiveModalProp,
} from "@/lib/responsive-engine"

export type ResponsiveActionBarSurface = "bar" | "drawer" | "sheet"

export type ResponsiveActionBarDismissReason =
  "clear-button" | "escape-key" | "imperative-action"

export interface ResponsiveActionBarBarChangeEventDetails extends ResponsiveOverlayChangeEventDetails {
  readonly reason: ResponsiveActionBarDismissReason
}

export type ResponsiveActionBarChangeEventDetails =
  | ResponsiveActionBarBarChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails

export type ResponsiveActionBarDrawerProps = ResponsiveDrawerOptions
export type ResponsiveActionBarSheetProps = ResponsiveSheetOptions

export interface ResponsiveActionBarAnnouncements {
  readonly opened?: string | undefined
  readonly closed?: string | undefined
}

export type ResponsiveActionBarAnnouncementsProp =
  false | ResponsiveActionBarAnnouncements

const DEFAULT_OPENED_ANNOUNCEMENT = "Selection actions available"
const DEFAULT_CLOSED_ANNOUNCEMENT = "Selection cleared"

const DEFAULT_ACTION_BAR_RESPONSIVE: Readonly<{ readonly base: "bar" }> =
  /*#__PURE__*/ Object.freeze({ base: "bar" })

const DEFAULT_ACTION_BAR_MODAL: Readonly<
  Record<ResponsiveActionBarSurface, OverlayModalMode>
> = /*#__PURE__*/ Object.freeze({ bar: false, drawer: false, sheet: false })

// Symmetrical >= 44x44px hit-area expansion on coarse pointers and Drawer/Sheet
// without overriding stock buttonVariants height/width classes.
const ACTION_BAR_TOUCH_TARGET_CLASS =
  "relative after:content-none after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-x-1/2 after:-translate-y-1/2 pointer-coarse:after:content-[''] data-[surface=drawer]:after:content-[''] data-[surface=sheet]:after:content-['']"

function isExternalEditableElement(
  target: EventTarget | null,
  barElement: HTMLElement | null,
): boolean {
  if (
    target instanceof Node &&
    barElement !== null &&
    barElement.contains(target)
  ) {
    return false
  }
  return isEditableEventTarget(target, "all")
}

export function normalizeActionBarDrawerSnapConfig(
  drawerProps: DrawerSnapPointsConfig | undefined,
): DrawerSnapPointsConfig | undefined {
  if (
    drawerProps?.snapPoints !== undefined &&
    drawerProps.snapPoints.length > 0
  ) {
    return {
      ...drawerProps,
      snapToSequentialPoints: drawerProps.snapToSequentialPoints ?? true,
    }
  }
  return drawerProps
}

interface ResponsiveActionBarConfigValue {
  readonly surface: ResponsiveActionBarSurface
  readonly edge: EdgeDirection | undefined
  readonly modal: OverlayModalMode
  readonly disabled: boolean
  readonly orientation: ToolbarPrimitive.Root.Orientation | undefined
  readonly loopFocus: boolean
}

interface ResponsiveActionBarActionsValue {
  readonly dismiss: (
    reason: ResponsiveActionBarDismissReason,
    nativeEvent?: Event,
  ) => boolean
  readonly setOverflowOpen: (overflowId: string, open: boolean) => void
  readonly hasOpenOverflow: () => boolean
  readonly announceSelectionCount: (message: string) => void
}

const ResponsiveActionBarOpenContext = /*#__PURE__*/ createContext<
  boolean | null
>(null)
const ResponsiveActionBarConfigContext =
  /*#__PURE__*/ createContext<ResponsiveActionBarConfigValue | null>(null)
const ResponsiveActionBarActionsContext =
  /*#__PURE__*/ createContext<ResponsiveActionBarActionsValue | null>(null)

function useResponsiveActionBarOpen(): boolean {
  return useRequiredContext(
    ResponsiveActionBarOpenContext,
    "ResponsiveActionBar parts",
    "<ResponsiveActionBar>",
  )
}

export function useResponsiveActionBarConfig(): ResponsiveActionBarConfigValue {
  return useRequiredContext(
    ResponsiveActionBarConfigContext,
    "ResponsiveActionBar parts",
    "<ResponsiveActionBar>",
  )
}

export function useResponsiveActionBarActions(): ResponsiveActionBarActionsValue {
  return useRequiredContext(
    ResponsiveActionBarActionsContext,
    "ResponsiveActionBar parts",
    "<ResponsiveActionBar>",
  )
}

export interface ResponsiveActionBarProps<
  TBreakpoint extends string = Breakpoint,
> {
  readonly responsive?:
    ResponsiveInput<ResponsiveActionBarSurface, TBreakpoint> | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: ResponsiveActionBarChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<ResponsiveOverlayPrimitiveActions | null> | undefined
  readonly modal?: ResponsiveModalProp<"drawer" | "sheet"> | undefined
  readonly disablePointerDismissal?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly orientation?: ToolbarPrimitive.Root.Orientation | undefined
  readonly loopFocus?: boolean | undefined
  readonly announcements?: ResponsiveActionBarAnnouncementsProp | undefined
  readonly drawerProps?: ResponsiveActionBarDrawerProps | undefined
  readonly sheetProps?: ResponsiveActionBarSheetProps | undefined
  readonly children?: ReactNode | undefined
}

/**
 * Bulk-selection floating/sticky action bar encapsulating `@base-ui/react/toolbar`
 * across `"bar"` Native Surface (default hoisted `{ base: "bar" }` with zero root
 * `matchMedia` listeners), non-modal Drawer, and zero-backdrop non-modal Sheet.
 */
export function ResponsiveActionBar<TBreakpoint extends string = Breakpoint>({
  responsive,
  open,
  defaultOpen,
  onOpenChange,
  onOpenChangeComplete,
  actionsRef: actionsRefProp,
  modal,
  disablePointerDismissal,
  disabled = false,
  orientation,
  loopFocus = true,
  announcements,
  drawerProps,
  sheetProps,
  children,
}: ResponsiveActionBarProps<TBreakpoint>) {
  const effectiveResponsive: ResponsiveInput<
    ResponsiveActionBarSurface,
    string
  > = responsive ?? DEFAULT_ACTION_BAR_RESPONSIVE

  const effectiveModal = useMemo(
    () => resolveForcedNativeNonModal(modal, "bar"),
    [modal],
  )

  const normalizedDrawerSnapConfig = useMemo(
    () => normalizeActionBarDrawerSnapConfig(drawerProps),
    [drawerProps],
  )

  const controller = useResponsiveOverlayController<
    ResponsiveActionBarSurface,
    ResponsiveActionBarChangeEventDetails,
    unknown,
    string
  >({
    responsive: effectiveResponsive,
    nativeSurface: "bar",
    open,
    defaultOpen,
    onOpenChange,
    modal: effectiveModal,
    defaultModal: DEFAULT_ACTION_BAR_MODAL,
    drawerSnapPoints: normalizedDrawerSnapConfig,
    actionsRef: actionsRefProp,
    componentName: "ResponsiveActionBar",
  })

  const { resolved, onOpenChange: controllerOnOpenChange } = controller
  const surface = resolved.surface
  const edge = "edge" in resolved ? resolved.edge : undefined
  const resolvedModal = surface === "bar" ? false : controller.modal

  // Single persistent polite live region for all bar transitions (open,
  // selection-count updates while open, and close) coalesced to at most one
  // status mutation per commit (CODING_STANDARDS.md §3).
  const announcementsEnabled = announcements !== false
  const openedAnnouncement =
    announcements === false
      ? ""
      : (announcements?.opened ?? DEFAULT_OPENED_ANNOUNCEMENT)
  const closedAnnouncement =
    announcements === false
      ? ""
      : (announcements?.closed ?? DEFAULT_CLOSED_ANNOUNCEMENT)
  const liveRegionRef = useRef<HTMLSpanElement | null>(null)
  const lastOpenRef = useRef(controller.open)
  const openTransitionedRef = useRef(false)
  const announcementsEnabledRef = useRef(announcementsEnabled)

  useIsomorphicLayoutEffect(() => {
    announcementsEnabledRef.current = announcementsEnabled
    const prevOpen = lastOpenRef.current
    lastOpenRef.current = controller.open

    if (!announcementsEnabled) {
      openTransitionedRef.current = false
      return
    }

    if (prevOpen !== controller.open) {
      openTransitionedRef.current = true
      const liveRegion = liveRegionRef.current
      if (liveRegion !== null) {
        liveRegion.textContent = controller.open
          ? openedAnnouncement
          : closedAnnouncement
      }
    } else {
      openTransitionedRef.current = false
    }
  }, [
    announcementsEnabled,
    closedAnnouncement,
    controller.open,
    openedAnnouncement,
  ])

  useEffect(() => {
    openTransitionedRef.current = false
  }, [controller.open])

  const announceSelectionCount = useCallback((message: string) => {
    if (
      !announcementsEnabledRef.current ||
      !lastOpenRef.current ||
      openTransitionedRef.current ||
      message.length === 0
    ) {
      return
    }
    const liveRegion = liveRegionRef.current
    if (liveRegion !== null && liveRegion.textContent !== message) {
      liveRegion.textContent = message
    }
  }, [])

  const openOverflowIdsRef = useRef<Set<string>>(new Set())

  const setOverflowOpen = useCallback((overflowId: string, isOpen: boolean) => {
    if (isOpen) {
      openOverflowIdsRef.current.add(overflowId)
    } else {
      openOverflowIdsRef.current.delete(overflowId)
    }
  }, [])

  const hasOpenOverflow = useCallback(
    () => openOverflowIdsRef.current.size > 0,
    [],
  )

  const dismiss = useCallback(
    (
      reason: ResponsiveActionBarDismissReason,
      nativeEvent?: Event,
    ): boolean => {
      const details = createOverlayChangeEventDetails({
        reason,
        event: nativeEvent,
      })
      controllerOnOpenChange(false, details)
      return !details.isCanceled
    },
    [controllerOnOpenChange],
  )

  const handleNativeClose = useCallback(() => {
    dismiss("imperative-action")
  }, [dismiss])

  useNativeOverlayLifecycle({
    isNativeSurface: surface === "bar",
    open: controller.open,
    actionsRef: actionsRefProp,
    onClose: handleNativeClose,
    onOpenChangeComplete,
  })

  const configValue = useMemo<ResponsiveActionBarConfigValue>(
    () => ({
      surface,
      edge,
      modal: resolvedModal,
      disabled,
      orientation,
      loopFocus,
    }),
    [disabled, edge, loopFocus, orientation, resolvedModal, surface],
  )

  const actionsValue = useMemo<ResponsiveActionBarActionsValue>(
    () => ({
      dismiss,
      setOverflowOpen,
      hasOpenOverflow,
      announceSelectionCount,
    }),
    [announceSelectionCount, dismiss, hasOpenOverflow, setOverflowOpen],
  )

  const {
    drawerDisablePointerDismissal: resolvedDrawerDisablePointerDismissal,
    sheetDisablePointerDismissal: resolvedSheetDisablePointerDismissal,
  } = resolveAdaptedPointerDismissal({
    drawerDisablePointerDismissal: drawerProps?.disablePointerDismissal,
    sheetDisablePointerDismissal: sheetProps?.disablePointerDismissal,
    disablePointerDismissal,
    modal: resolvedModal,
  })

  return (
    <ResponsiveActionBarActionsContext value={actionsValue}>
      <ResponsiveActionBarConfigContext value={configValue}>
        <ResponsiveActionBarOpenContext value={controller.open}>
          <ResponsiveOverlayProvider value={controller.contextValue}>
            {announcementsEnabled ? (
              <span
                ref={liveRegionRef}
                role="status"
                aria-live="polite"
                aria-atomic="true"
                data-slot="responsive-action-bar-live-region"
                className="sr-only"
              />
            ) : null}
            {surface === "bar" ? (
              children
            ) : (
              <ResponsiveAdaptedOverlayRoot
                surface={surface}
                open={controller.open}
                modal={resolvedModal}
                swipeDirection={
                  surface === "drawer" ? resolved.swipeDirection : "down"
                }
                showSwipeHandle={drawerProps?.showSwipeHandle}
                drawerDisablePointerDismissal={
                  resolvedDrawerDisablePointerDismissal
                }
                sheetDisablePointerDismissal={
                  resolvedSheetDisablePointerDismissal
                }
                onOpenChange={controller.onOpenChange}
                onOpenChangeComplete={onOpenChangeComplete}
                actionsRef={controller.actionsRef}
                snapPointsProps={controller.snapPointsProps}
              >
                {children}
              </ResponsiveAdaptedOverlayRoot>
            )}
          </ResponsiveOverlayProvider>
        </ResponsiveActionBarOpenContext>
      </ResponsiveActionBarConfigContext>
    </ResponsiveActionBarActionsContext>
  )
}

export interface ResponsiveActionBarContentProps extends Omit<
  ComponentProps<"div">,
  "className" | "ref"
> {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly className?: string | undefined
  readonly render?:
    ReactElement | ComponentRenderFn<HTMLProps, object> | undefined
  readonly position?: "fixed" | "sticky" | undefined
  readonly anchor?: "bottom" | "top" | undefined
  readonly orientation?: ToolbarPrimitive.Root.Orientation | undefined
  readonly showCloseButton?: boolean | undefined
  readonly initialFocus?: DrawerPrimitive.Popup.Props["initialFocus"]
  readonly finalFocus?: ResponsiveOverlayFinalFocus
}

/**
 * Adaptive action bar container:
 * - `"bar"`: floating (`position="fixed"`, `z-40`) or sticky `<Toolbar.Root>`
 *   with passive `visualViewport` keyboard inset tracking, scoped `Escape`,
 *   and focus restoration when dismissed while focused.
 * - `"drawer"`: wraps host `DrawerContent` in `ResponsiveDrawerContentShell`
 *   + inner `<Toolbar.Root>`.
 * - `"sheet"`: reuses `ResponsiveSheetContentShell` (zero backdrop when
 *   non-modal; unmodified host `SheetContent` when modal) + `<Toolbar.Root>`.
 */
export function ResponsiveActionBarContent({
  position = "fixed",
  anchor = "bottom",
  orientation: orientationProp,
  showCloseButton = false,
  initialFocus: initialFocusProp,
  finalFocus: finalFocusProp,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  render,
  children,
  ref,
  ...props
}: ResponsiveActionBarContentProps) {
  const isOpen = useResponsiveActionBarOpen()
  const config = useResponsiveActionBarConfig()
  const actions = useResponsiveActionBarActions()
  const defaultEdge = useResponsiveDefaultEdge()
  const barElementRef = useRef<HTMLDivElement | null>(null)
  const mergedContentRef = useMergedRefs<HTMLDivElement>(barElementRef, ref)
  const titleRegistry = useTitleRegistry()
  const leadingSlotCounter = useSlotRegistrationCounter()
  const [leadingSlot, setLeadingSlot] = useState<HTMLDivElement | null>(null)

  const { nonModalFinalFocus } = useNonModalFocusRestoration({
    open: isOpen,
    isNativeSurface: config.surface === "bar",
    contentRef: barElementRef,
    finalFocus: finalFocusProp,
    shouldIgnoreExternalFocus: actions.hasOpenOverflow,
    preventScroll: true,
  })

  useCommandShortcut(
    "escape",
    (event) => {
      if (
        actions.hasOpenOverflow() ||
        isExternalEditableElement(event.target, barElementRef.current)
      ) {
        return
      }
      if (actions.dismiss("escape-key", event)) {
        event.preventDefault()
      }
    },
    {
      enabled: isOpen && config.surface === "bar",
      preventDefault: false,
      ignoreEditable: "none",
    },
  )

  useVirtualKeyboard({
    enabled:
      isOpen &&
      config.surface === "bar" &&
      position === "fixed" &&
      anchor === "bottom",
    targetRef: barElementRef,
    cssVarName: "--action-bar-keyboard-inset",
  })

  const defaultOrientation: ToolbarPrimitive.Root.Orientation =
    config.surface === "bar" ||
    config.edge === "bottom" ||
    config.edge === "top" ||
    config.edge === undefined
      ? "horizontal"
      : "vertical"
  const resolvedOrientation =
    orientationProp ?? config.orientation ?? defaultOrientation

  if (config.surface === "bar") {
    if (!isOpen) {
      return null
    }
    const barAriaProps =
      ariaLabelledBy !== undefined
        ? { "aria-labelledby": ariaLabelledBy }
        : { "aria-label": ariaLabel ?? "Selection actions" }

    return (
      <ToolbarPrimitive.Root
        ref={mergedContentRef}
        render={render}
        data-slot="responsive-action-bar-content"
        data-surface="bar"
        data-position={position}
        data-anchor={anchor}
        orientation={resolvedOrientation}
        disabled={config.disabled}
        loopFocus={config.loopFocus}
        className={cn(
          "z-40 flex flex-wrap items-center gap-1.5 rounded-xl border bg-popover px-2.5 py-1.5 text-sm text-popover-foreground shadow-lg outline-none",
          "data-[orientation=vertical]:flex-col data-[orientation=vertical]:flex-nowrap data-[orientation=vertical]:items-stretch",
          position === "fixed"
            ? "fixed inset-x-3 max-w-[calc(100vw-1.5rem)] sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2"
            : "sticky mx-auto max-w-[calc(100%-1.5rem)]",
          anchor === "bottom"
            ? position === "fixed"
              ? "bottom-[calc(var(--action-bar-offset,0.75rem)+max(env(safe-area-inset-bottom,0px),var(--action-bar-keyboard-inset,0px)))]"
              : "bottom-[calc(var(--action-bar-offset,0.75rem)+env(safe-area-inset-bottom,0px))]"
            : "top-[calc(var(--action-bar-offset,0.75rem)+env(safe-area-inset-top,0px))]",
          className,
        )}
        {...barAriaProps}
        {...props}
      >
        {children}
      </ToolbarPrimitive.Root>
    )
  }

  const hasLeading = leadingSlotCounter.count > 0
  const hasTitle = titleRegistry.hasMountedTitle
  const popupAriaProps =
    ariaLabelledBy !== undefined
      ? { "aria-labelledby": ariaLabelledBy }
      : ariaLabel !== undefined
        ? { "aria-label": ariaLabel }
        : !hasTitle
          ? { "aria-label": "Selection actions" }
          : {}
  const toolbarAriaProps =
    ariaLabelledBy !== undefined
      ? { "aria-labelledby": ariaLabelledBy }
      : titleRegistry.titleId !== null
        ? { "aria-labelledby": titleRegistry.titleId }
        : { "aria-label": ariaLabel ?? "Selection actions" }

  const resolvedInitialFocus =
    initialFocusProp ?? (config.modal === false ? false : undefined)
  const resolvedFinalFocus =
    finalFocusProp ?? (config.modal === false ? nonModalFinalFocus : undefined)
  const adaptedEdge = resolveSurfaceEdge(
    config.surface,
    config.edge,
    defaultEdge,
  )

  const innerToolbar = (
    <ToolbarPrimitive.Root
      data-slot="responsive-action-bar-toolbar"
      data-surface={config.surface}
      data-edge={adaptedEdge}
      orientation={resolvedOrientation}
      disabled={config.disabled}
      loopFocus={config.loopFocus}
      className={cn(
        "flex flex-wrap items-center gap-1.5 p-3 outline-none data-[orientation=vertical]:flex-col data-[orientation=vertical]:flex-nowrap data-[orientation=vertical]:items-stretch",
        hasLeading && "pt-0",
        config.surface === "sheet" &&
          !hasLeading &&
          showCloseButton &&
          OVERLAY_CLOSE_CLEARANCE_CLASS,
      )}
      {...toolbarAriaProps}
    >
      {children}
    </ToolbarPrimitive.Root>
  )

  if (config.surface === "drawer") {
    return (
      <OverlaySlotsProvider
        leadingSlot={leadingSlot}
        showCloseButton={showCloseButton}
        registerTitle={titleRegistry.registerTitle}
        registerLeading={leadingSlotCounter.register}
      >
        <ResponsiveDrawerContentShell
          ref={mergedContentRef}
          edge={adaptedEdge}
          open={isOpen}
          componentName="ResponsiveActionBar"
          warnMissingAccessibleName={false}
          innerDataSlot="responsive-action-bar-inner"
          initialFocus={resolvedInitialFocus}
          finalFocus={resolvedFinalFocus}
          className={className}
          render={render}
          {...popupAriaProps}
          {...props}
        >
          <ResponsiveAdaptedOverlayHeader
            surface="drawer"
            edge={adaptedEdge}
            hidden={!hasLeading}
            className={cn(!hasLeading && "hidden")}
          >
            <div ref={setLeadingSlot} className="contents" />
          </ResponsiveAdaptedOverlayHeader>
          {innerToolbar}
        </ResponsiveDrawerContentShell>
      </OverlaySlotsProvider>
    )
  }

  return (
    <OverlaySlotsProvider
      leadingSlot={leadingSlot}
      showCloseButton={showCloseButton}
      registerTitle={titleRegistry.registerTitle}
      registerLeading={leadingSlotCounter.register}
    >
      <ResponsiveSheetContentShell
        ref={mergedContentRef}
        edge={adaptedEdge}
        modal={config.modal}
        showCloseButton={showCloseButton}
        open={isOpen}
        componentName="ResponsiveActionBar"
        warnMissingAccessibleName={false}
        innerDataSlot="responsive-action-bar-inner"
        initialFocus={resolvedInitialFocus}
        finalFocus={resolvedFinalFocus}
        className={className}
        render={render}
        {...popupAriaProps}
        {...props}
      >
        <ResponsiveAdaptedOverlayHeader
          surface="sheet"
          edge={adaptedEdge}
          clearCloseButton={showCloseButton}
          hidden={!hasLeading}
          className={cn(!hasLeading && "hidden")}
        >
          <div ref={setLeadingSlot} className="contents" />
        </ResponsiveAdaptedOverlayHeader>
        {innerToolbar}
      </ResponsiveSheetContentShell>
    </OverlaySlotsProvider>
  )
}

export type ResponsiveActionBarSelectionProps = ComponentProps<"div">

export function ResponsiveActionBarSelection({
  className,
  ...props
}: ResponsiveActionBarSelectionProps) {
  return (
    <div
      data-slot="responsive-action-bar-selection"
      className={cn("flex shrink-0 items-center gap-1.5", className)}
      {...props}
    />
  )
}

export type ResponsiveActionBarCountProps = ComponentProps<typeof Badge>

export function ResponsiveActionBarCount({
  className,
  variant = "secondary",
  ref,
  ...props
}: ResponsiveActionBarCountProps) {
  const actions = useResponsiveActionBarActions()
  const countRef = useRef<HTMLSpanElement | null>(null)
  const mergedRef = useMergedRefs<HTMLSpanElement>(countRef, ref)
  const prevTextRef = useRef<string | null>(null)

  useEffect(() => {
    return () => {
      prevTextRef.current = null
    }
  }, [])

  useEffect(() => {
    const element = countRef.current
    const ariaLabel = element?.getAttribute("aria-label")?.trim()
    const nextText =
      ariaLabel !== undefined && ariaLabel.length > 0
        ? ariaLabel
        : (element?.textContent?.trim() ?? "")
    const prevText = prevTextRef.current
    prevTextRef.current = nextText
    if (prevText !== null && nextText !== prevText && nextText.length > 0) {
      actions.announceSelectionCount(nextText)
    }
  })

  return (
    <Badge
      ref={mergedRef}
      data-slot="responsive-action-bar-count"
      variant={variant}
      className={cn("tabular-nums", className)}
      {...props}
    />
  )
}

export interface ResponsiveActionBarClearProps
  extends
    Omit<ToolbarPrimitive.Button.Props, "className">,
    Pick<ComponentProps<typeof Button>, "variant" | "size"> {
  readonly className?: string | undefined
}

export function ResponsiveActionBarClear({
  className,
  variant = "ghost",
  size,
  focusableWhenDisabled = true,
  "aria-label": ariaLabel,
  onClick,
  children,
  ...props
}: ResponsiveActionBarClearProps) {
  const config = useResponsiveActionBarConfig()
  const actions = useResponsiveActionBarActions()
  const resolvedSize = size ?? (children === undefined ? "icon-sm" : "sm")

  const handleClick: NonNullable<ToolbarPrimitive.Button.Props["onClick"]> = (
    event,
  ) => {
    onClick?.(event)
    if (!event.defaultPrevented) {
      actions.dismiss("clear-button", event.nativeEvent)
    }
  }

  return (
    <ToolbarPrimitive.Button
      data-slot="responsive-action-bar-clear"
      data-surface={config.surface}
      focusableWhenDisabled={focusableWhenDisabled}
      aria-label={
        ariaLabel ?? (children === undefined ? "Clear selection" : undefined)
      }
      className={cn(
        buttonVariants({ variant, size: resolvedSize }),
        ACTION_BAR_TOUCH_TARGET_CLASS,
        "data-disabled:opacity-50",
        className,
      )}
      onClick={handleClick}
      {...props}
    >
      {children ?? DEFAULT_OVERLAY_CLOSE_ICON}
    </ToolbarPrimitive.Button>
  )
}

export interface ResponsiveActionBarGroupProps extends Omit<
  ToolbarPrimitive.Group.Props,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveActionBarGroup({
  className,
  ...props
}: ResponsiveActionBarGroupProps) {
  return (
    <ToolbarPrimitive.Group
      data-slot="responsive-action-bar-group"
      className={cn(
        "flex items-center gap-1 data-[orientation=vertical]:flex-col data-[orientation=vertical]:items-stretch",
        className,
      )}
      {...props}
    />
  )
}

export interface ResponsiveActionBarActionProps
  extends
    Omit<ToolbarPrimitive.Button.Props, "className">,
    Pick<ComponentProps<typeof Button>, "variant" | "size"> {
  readonly className?: string | undefined
}

/**
 * Renders `<Toolbar.Button>` directly (zero wrapper `<div>`) preserving
 * `focusableWhenDisabled = true` and forwarding React 19 `ref` + `render`.
 */
export function ResponsiveActionBarAction({
  className,
  variant = "ghost",
  size = "sm",
  focusableWhenDisabled = true,
  ...props
}: ResponsiveActionBarActionProps) {
  const config = useResponsiveActionBarConfig()
  return (
    <ToolbarPrimitive.Button
      data-slot="responsive-action-bar-action"
      data-surface={config.surface}
      focusableWhenDisabled={focusableWhenDisabled}
      className={cn(
        buttonVariants({ variant, size }),
        ACTION_BAR_TOUCH_TARGET_CLASS,
        "data-disabled:opacity-50",
        className,
      )}
      {...props}
    />
  )
}

export interface ResponsiveActionBarLinkProps
  extends
    Omit<ToolbarPrimitive.Link.Props, "className">,
    Pick<ComponentProps<typeof Button>, "variant" | "size"> {
  readonly className?: string | undefined
}

export function ResponsiveActionBarLink({
  className,
  variant = "ghost",
  size = "sm",
  ...props
}: ResponsiveActionBarLinkProps) {
  const config = useResponsiveActionBarConfig()
  return (
    <ToolbarPrimitive.Link
      data-slot="responsive-action-bar-link"
      data-surface={config.surface}
      className={cn(
        buttonVariants({ variant, size }),
        ACTION_BAR_TOUCH_TARGET_CLASS,
        "data-disabled:opacity-50",
        className,
      )}
      {...props}
    />
  )
}

export interface ResponsiveActionBarInputProps extends Omit<
  ToolbarPrimitive.Input.Props,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveActionBarInput({
  className,
  focusableWhenDisabled = true,
  render,
  ...props
}: ResponsiveActionBarInputProps) {
  const config = useResponsiveActionBarConfig()
  return (
    <ToolbarPrimitive.Input
      render={render ?? <Input />}
      data-slot="responsive-action-bar-input"
      data-surface={config.surface}
      focusableWhenDisabled={focusableWhenDisabled}
      className={cn(
        "w-auto pointer-coarse:min-h-11 data-[surface=drawer]:min-h-11 data-[surface=sheet]:min-h-11 data-disabled:opacity-50",
        className,
      )}
      {...props}
    />
  )
}

export interface ResponsiveActionBarSeparatorProps extends Omit<
  ToolbarPrimitive.Separator.Props,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveActionBarSeparator({
  className,
  ...props
}: ResponsiveActionBarSeparatorProps) {
  return (
    <ToolbarPrimitive.Separator
      data-slot="responsive-action-bar-separator"
      className={cn(
        "shrink-0 bg-border data-[orientation=horizontal]:my-0.5 data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-full data-[orientation=vertical]:mx-0.5 data-[orientation=vertical]:h-5 data-[orientation=vertical]:w-px",
        className,
      )}
      {...props}
    />
  )
}

export interface ResponsiveActionBarTitleProps extends Omit<
  DrawerPrimitive.Title.Props,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveActionBarTitle({
  id: idProp,
  render,
  ref,
  ...props
}: ResponsiveActionBarTitleProps) {
  const config = useResponsiveActionBarConfig()
  const isAdapted = config.surface !== "bar"
  const slotActions = useOverlaySlotActions()
  const slotElements = useOverlaySlotElements(isAdapted)
  const canRender =
    isAdapted && (slotElements === null || slotElements.leadingSlot !== null)
  const {
    fallbackId,
    syncedId,
    ref: syncedRef,
  } = useSyncedRenderElementId<HTMLHeadingElement>({
    render,
    id: idProp,
    ref,
    ready: canRender,
  })
  const registerTitle = slotActions?.registerTitle
  const registerLeading = slotActions?.registerLeading

  useIsomorphicLayoutEffect(() => {
    if (
      !isAdapted ||
      registerTitle === undefined ||
      registerLeading === undefined
    ) {
      return
    }
    const unregisterTitle = registerTitle(syncedId)
    const unregisterLeading = registerLeading()
    return () => {
      unregisterLeading()
      unregisterTitle()
    }
  }, [isAdapted, registerLeading, registerTitle, syncedId])

  if (config.surface === "bar") {
    return null
  }
  return renderInOptionalSlot(
    <ResponsiveAdaptedOverlayTitle
      ref={syncedRef}
      surface={config.surface}
      edge={config.edge}
      id={fallbackId}
      render={render}
      {...props}
    />,
    slotElements !== null,
    slotElements?.leadingSlot,
  )
}

export interface ResponsiveActionBarDescriptionProps extends Omit<
  DrawerPrimitive.Description.Props,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveActionBarDescription(
  props: ResponsiveActionBarDescriptionProps,
) {
  const config = useResponsiveActionBarConfig()
  const isAdapted = config.surface !== "bar"
  const slotActions = useOverlaySlotActions()
  const slotElements = useOverlaySlotElements(isAdapted)
  const registerLeading = slotActions?.registerLeading

  useIsomorphicLayoutEffect(() => {
    if (!isAdapted || registerLeading === undefined) {
      return
    }
    return registerLeading()
  }, [isAdapted, registerLeading])

  if (config.surface === "bar") {
    return null
  }
  return renderInOptionalSlot(
    <ResponsiveAdaptedOverlayDescription
      surface={config.surface}
      edge={config.edge}
      {...props}
    />,
    slotElements !== null,
    slotElements?.leadingSlot,
  )
}
