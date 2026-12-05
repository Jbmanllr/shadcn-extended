"use client"

import {
  createContext,
  use,
  useCallback,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { createPortal } from "react-dom"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { Toolbar as ToolbarPrimitive } from "@base-ui/react/toolbar"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { cn } from "cn"
import { Badge } from "@/components/ui/badge"
import { type Button, buttonVariants } from "@/components/ui/button"
import { DrawerHeader } from "@/components/ui/drawer"
import { Input } from "@/components/ui/input"
import {
  DEFAULT_OVERLAY_CLOSE_ICON,
  ResponsiveAdaptedOverlayDescription,
  ResponsiveAdaptedOverlayRoot,
  ResponsiveAdaptedOverlayTitle,
  ResponsiveDrawerContentShell,
  ResponsiveOverlayProvider,
  ResponsiveSheetContentShell,
  createOverlayChangeEventDetails,
  resolveAndFocusTarget,
  resolveForcedNativeNonModal,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useNativeOverlayLifecycle,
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
import { SheetHeader } from "@/components/ui/sheet"
import { useVirtualKeyboard } from "@/hooks/use-virtual-keyboard"
import {
  isEditableEventTarget,
  useCommandShortcut,
} from "@/lib/keyboard-shortcut-store"
import { useResponsiveConfig } from "@/lib/responsive-config-context"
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
  Object.freeze({ base: "bar" })

const DEFAULT_ACTION_BAR_MODAL: Readonly<
  Record<ResponsiveActionBarSurface, OverlayModalMode>
> = Object.freeze({ bar: false, drawer: false, sheet: false })

const DEFAULT_INPUT_RENDER = <Input />

// Symmetrical >= 44x44px hit-area expansion on coarse pointers and Drawer/Sheet
// without overriding stock buttonVariants height/width classes.
const ACTION_BAR_TOUCH_TARGET_CLASS =
  "relative after:content-none after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-x-1/2 after:-translate-y-1/2 pointer-coarse:after:content-[''] data-[surface=drawer]:after:content-[''] data-[surface=sheet]:after:content-['']"

function isFocusableExternalElement(
  target: EventTarget | null,
  barElement: HTMLElement | null,
): target is HTMLElement {
  if (!(target instanceof HTMLElement)) {
    return false
  }
  const doc = target.ownerDocument
  return (
    target !== doc.body &&
    target !== doc.documentElement &&
    (barElement === null || !barElement.contains(target))
  )
}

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
}

interface ResponsiveActionBarSlotsValue {
  readonly leadingSlot: HTMLDivElement | null
  readonly registerTitle: (id?: string) => () => void
  readonly registerLeading: () => () => void
}

const ResponsiveActionBarOpenContext = createContext<boolean | null>(null)
const ResponsiveActionBarConfigContext =
  createContext<ResponsiveActionBarConfigValue | null>(null)
const ResponsiveActionBarActionsContext =
  createContext<ResponsiveActionBarActionsValue | null>(null)
const ResponsiveActionBarSlotsContext =
  createContext<ResponsiveActionBarSlotsValue | null>(null)

function useResponsiveActionBarOpen(): boolean {
  const open = use(ResponsiveActionBarOpenContext)
  if (open === null) {
    throw new Error(
      "ResponsiveActionBar parts must be used within <ResponsiveActionBar>.",
    )
  }
  return open
}

export function useResponsiveActionBarConfig(): ResponsiveActionBarConfigValue {
  const config = use(ResponsiveActionBarConfigContext)
  if (config === null) {
    throw new Error(
      "ResponsiveActionBar parts must be used within <ResponsiveActionBar>.",
    )
  }
  return config
}

export function useResponsiveActionBarActions(): ResponsiveActionBarActionsValue {
  const actions = use(ResponsiveActionBarActionsContext)
  if (actions === null) {
    throw new Error(
      "ResponsiveActionBar parts must be used within <ResponsiveActionBar>.",
    )
  }
  return actions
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

  // Persistent live-region announcements for 0 <-> N bar transitions (render-time
  // state sync keeps SSR deterministic and avoids colliding with visible count text).
  const openedAnnouncement =
    announcements === false
      ? ""
      : (announcements?.opened ?? DEFAULT_OPENED_ANNOUNCEMENT)
  const closedAnnouncement =
    announcements === false
      ? ""
      : (announcements?.closed ?? DEFAULT_CLOSED_ANNOUNCEMENT)
  const [prevOpenForLiveRegion, setPrevOpenForLiveRegion] = useState(
    controller.open,
  )
  const [liveAnnouncement, setLiveAnnouncement] = useState("")
  if (prevOpenForLiveRegion !== controller.open) {
    setPrevOpenForLiveRegion(controller.open)
    setLiveAnnouncement(
      controller.open ? openedAnnouncement : closedAnnouncement,
    )
  }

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

  const openRef = useRef(controller.open)
  useIsomorphicLayoutEffect(() => {
    openRef.current = controller.open
  }, [controller.open])

  const barActions = useMemo<ResponsiveOverlayPrimitiveActions>(
    () => ({
      close() {
        if (openRef.current) {
          dismiss("imperative-action")
        }
      },
      unmount() {
        if (openRef.current) {
          dismiss("imperative-action")
        }
      },
    }),
    [dismiss],
  )

  useNativeOverlayLifecycle({
    isNativeSurface: surface === "bar",
    open: controller.open,
    actionsRef: actionsRefProp,
    nativeActions: barActions,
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
    () => ({ dismiss, setOverflowOpen, hasOpenOverflow }),
    [dismiss, hasOpenOverflow, setOverflowOpen],
  )

  const resolvedDrawerDisablePointerDismissal =
    drawerProps?.disablePointerDismissal ??
    disablePointerDismissal ??
    resolvedModal === false

  const resolvedSheetDisablePointerDismissal =
    sheetProps?.disablePointerDismissal ??
    disablePointerDismissal ??
    resolvedModal === false

  return (
    <ResponsiveActionBarActionsContext value={actionsValue}>
      <ResponsiveActionBarConfigContext value={configValue}>
        <ResponsiveActionBarOpenContext value={controller.open}>
          <ResponsiveOverlayProvider value={controller.contextValue}>
            {announcements !== false ? (
              <span
                role="status"
                aria-live="polite"
                aria-atomic="true"
                data-slot="responsive-action-bar-live-region"
                className="sr-only"
              >
                {liveAnnouncement}
              </span>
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
  const { defaultEdge } = useResponsiveConfig()
  const barElementRef = useRef<HTMLDivElement | null>(null)
  const mergedContentRef = useMergedRefs<HTMLDivElement>(barElementRef, ref)
  const titleRegistry = useTitleRegistry()
  const [leadingSlot, setLeadingSlot] = useState<HTMLDivElement | null>(null)
  const [leadingCount, setLeadingCount] = useState(0)

  const registerLeading = useCallback(() => {
    setLeadingCount((count) => count + 1)
    return () => {
      setLeadingCount((count) => Math.max(0, count - 1))
    }
  }, [])

  const slotsContextValue = useMemo<ResponsiveActionBarSlotsValue>(
    () => ({
      leadingSlot,
      registerTitle: titleRegistry.registerTitle,
      registerLeading,
    }),
    [leadingSlot, registerLeading, titleRegistry.registerTitle],
  )

  const lastExternalFocusRef = useRef<HTMLElement | null>(null)
  const focusInsideBarRef = useRef<boolean>(false)
  const finalFocusPropRef = useRef(finalFocusProp)
  useIsomorphicLayoutEffect(() => {
    finalFocusPropRef.current = finalFocusProp
  }, [finalFocusProp])

  // Track the last external focused element before focus enters the bar so
  // dismissing while focus is inside restores focus cleanly across all Surfaces.
  const { hasOpenOverflow } = actions
  useIsomorphicLayoutEffect(() => {
    if (!isOpen || typeof document === "undefined") {
      return
    }
    const barEl = barElementRef.current
    const active = document.activeElement
    if (barEl !== null && active !== null && barEl.contains(active)) {
      focusInsideBarRef.current = true
    } else if (isFocusableExternalElement(active, barEl)) {
      lastExternalFocusRef.current = active
      focusInsideBarRef.current = false
    }

    const handleDocumentFocusIn = (event: FocusEvent) => {
      const currentBarEl = barElementRef.current
      const target = event.target
      if (
        currentBarEl !== null &&
        target instanceof Node &&
        currentBarEl.contains(target)
      ) {
        if (
          !focusInsideBarRef.current &&
          isFocusableExternalElement(event.relatedTarget, currentBarEl)
        ) {
          lastExternalFocusRef.current = event.relatedTarget
        }
        focusInsideBarRef.current = true
        return
      }
      if (hasOpenOverflow()) {
        return
      }
      focusInsideBarRef.current = false
      if (isFocusableExternalElement(target, currentBarEl)) {
        lastExternalFocusRef.current = target
      }
    }

    document.addEventListener("focusin", handleDocumentFocusIn, true)
    return () => {
      document.removeEventListener("focusin", handleDocumentFocusIn, true)
    }
  }, [config.surface, hasOpenOverflow, isOpen])

  const prevOpenForFocusRef = useRef(isOpen)
  useIsomorphicLayoutEffect(() => {
    const wasOpen = prevOpenForFocusRef.current
    prevOpenForFocusRef.current = isOpen
    if (wasOpen && !isOpen && config.surface === "bar") {
      const wasInside = focusInsideBarRef.current
      focusInsideBarRef.current = false
      if (!wasInside) {
        return
      }
      resolveAndFocusTarget(
        finalFocusPropRef.current,
        lastExternalFocusRef.current,
        { preventScroll: true },
      )
    }
  }, [config.surface, isOpen])

  const nonModalFinalFocus = useCallback<
    Exclude<
      ResponsiveOverlayFinalFocus,
      boolean | RefObject<HTMLElement | null> | undefined
    >
  >(() => {
    const contentEl = barElementRef.current
    const activeEl =
      contentEl?.ownerDocument?.activeElement ??
      (typeof document !== "undefined" ? document.activeElement : null)
    const focusInside =
      focusInsideBarRef.current ||
      (contentEl !== null && activeEl !== null && contentEl.contains(activeEl))
    focusInsideBarRef.current = false
    if (!focusInside) {
      return false
    }
    const target = lastExternalFocusRef.current
    return target !== null && target.isConnected ? target : true
  }, [])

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
          "data-[position=fixed]:fixed data-[position=fixed]:inset-x-3 data-[position=fixed]:max-w-[calc(100vw-1.5rem)] data-[position=fixed]:sm:inset-x-auto data-[position=fixed]:sm:left-1/2 data-[position=fixed]:sm:-translate-x-1/2",
          "data-[position=fixed]:data-[anchor=bottom]:bottom-[calc(0.75rem+max(env(safe-area-inset-bottom,0px),var(--action-bar-keyboard-inset,0px)))]",
          "data-[position=fixed]:data-[anchor=top]:top-[calc(0.75rem+env(safe-area-inset-top,0px))]",
          "data-[position=sticky]:sticky data-[position=sticky]:mx-auto data-[position=sticky]:max-w-[calc(100%-1.5rem)]",
          "data-[position=sticky]:data-[anchor=bottom]:bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))]",
          "data-[position=sticky]:data-[anchor=top]:top-[calc(0.75rem+env(safe-area-inset-top,0px))]",
          className,
        )}
        {...barAriaProps}
        {...props}
      >
        {children}
      </ToolbarPrimitive.Root>
    )
  }

  const hasLeading = leadingCount > 0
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
        "flex flex-wrap items-center gap-1.5 outline-none data-[orientation=vertical]:flex-col data-[orientation=vertical]:flex-nowrap data-[orientation=vertical]:items-stretch",
        config.surface === "sheet" && "p-3",
        config.surface === "sheet" && hasLeading && "pt-0",
      )}
      {...toolbarAriaProps}
    >
      {children}
    </ToolbarPrimitive.Root>
  )

  if (config.surface === "drawer") {
    return (
      <ResponsiveActionBarSlotsContext value={slotsContextValue}>
        <ResponsiveDrawerContentShell
          ref={mergedContentRef}
          edge={adaptedEdge}
          open={isOpen}
          componentName="ResponsiveActionBar"
          warnMissingAccessibleName={false}
          innerDataSlot="responsive-action-bar-inner"
          innerClassName="p-3 data-[edge=bottom]:pb-[calc(0.75rem+max(env(safe-area-inset-bottom,0px),var(--drawer-keyboard-inset,0px)))]"
          initialFocus={resolvedInitialFocus}
          finalFocus={resolvedFinalFocus}
          className={className}
          render={render}
          {...popupAriaProps}
          {...props}
        >
          <DrawerHeader
            hidden={!hasLeading}
            className={cn("p-0 pb-2", !hasLeading && "hidden")}
          >
            <div ref={setLeadingSlot} className="contents" />
          </DrawerHeader>
          {innerToolbar}
        </ResponsiveDrawerContentShell>
      </ResponsiveActionBarSlotsContext>
    )
  }

  return (
    <ResponsiveActionBarSlotsContext value={slotsContextValue}>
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
        <SheetHeader
          hidden={!hasLeading}
          className={cn(!hasLeading && "hidden")}
        >
          <div
            ref={setLeadingSlot}
            className={
              showCloseButton ? "flex flex-col gap-1.5 pe-8" : "contents"
            }
          />
        </SheetHeader>
        {innerToolbar}
      </ResponsiveSheetContentShell>
    </ResponsiveActionBarSlotsContext>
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
  ...props
}: ResponsiveActionBarCountProps) {
  return (
    <Badge
      role="status"
      aria-live="polite"
      aria-atomic="true"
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
      render={render ?? DEFAULT_INPUT_RENDER}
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

function renderInActionBarSlot(
  content: ReactNode,
  slots: ResponsiveActionBarSlotsValue | null,
): ReactNode {
  if (slots === null) {
    return content
  }
  if (slots.leadingSlot !== null) {
    return createPortal(content, slots.leadingSlot)
  }
  return typeof document === "undefined" ? content : null
}

export function ResponsiveActionBarTitle({
  id: idProp,
  render,
  ref,
  ...props
}: ResponsiveActionBarTitleProps) {
  const config = useResponsiveActionBarConfig()
  const slots = use(ResponsiveActionBarSlotsContext)
  const isAdapted = config.surface !== "bar"
  const canRender = isAdapted && (slots === null || slots.leadingSlot !== null)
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
  const registerTitle = slots?.registerTitle
  const registerLeading = slots?.registerLeading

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
  return renderInActionBarSlot(
    <ResponsiveAdaptedOverlayTitle
      ref={syncedRef}
      surface={config.surface}
      edge={config.edge}
      id={fallbackId}
      render={render}
      {...props}
    />,
    slots,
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
  const slots = use(ResponsiveActionBarSlotsContext)
  const isAdapted = config.surface !== "bar"
  const registerLeading = slots?.registerLeading

  useIsomorphicLayoutEffect(() => {
    if (!isAdapted || registerLeading === undefined) {
      return
    }
    return registerLeading()
  }, [isAdapted, registerLeading])

  if (config.surface === "bar") {
    return null
  }
  return renderInActionBarSlot(
    <ResponsiveAdaptedOverlayDescription
      surface={config.surface}
      edge={config.edge}
      {...props}
    />,
    slots,
  )
}
