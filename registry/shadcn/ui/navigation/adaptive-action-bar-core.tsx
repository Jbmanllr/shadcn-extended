"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useImperativeHandle,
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
import {
  DrawerSurfaceContent,
  DrawerSurfaceDescription,
  DrawerSurfaceHeader,
  DrawerSurfaceRoot,
  DrawerSurfaceTitle,
} from "@/components/ui/drawer-surface"
import { Input } from "@/components/ui/input"
import {
  useAdaptiveOverlay,
  type AdaptiveOverlayChangeEventDetails,
} from "@/hooks/use-adaptive-overlay"
import { useVirtualKeyboard } from "@/hooks/use-virtual-keyboard"
import {
  isEditableEventTarget,
  useCommandShortcut,
} from "@/lib/keyboard-shortcut-store"
import {
  isConnectedOverlayHTMLElement,
  isVerticalEdge,
  resolveOverlayFinalFocusTarget,
  type OverlayDrawerOptions,
  type OverlayDrawerSnapPointsConfig,
  type OverlaySheetOptions,
  type OverlaySheetSurfaceAdapter,
  type OverlaySheetSurfaceContentProps,
  type OverlaySheetSurfaceDescriptionProps,
  type OverlaySheetSurfaceTitleProps,
  type OverlaySurfaceChangeEventDetails,
  type OverlaySurfaceFinalFocus,
  type OverlaySurfaceFinalFocusInteractionType,
  type OverlaySurfacePrimitiveActions,
  type SheetSurfaceOptInProps,
} from "@/lib/overlay-surface-contract"
import {
  renderInOptionalSlot,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useRequiredContext,
  useSlotRegistrationCounter,
  useSyncedRenderElementId,
  useTitleRegistry,
} from "@/lib/react-utils"
import {
  useResponsiveBreakpointConfig,
  useResponsiveDefaultEdge,
} from "@/lib/responsive-config-context"
import {
  compileResponsiveTable,
  getResolvedSurfaceEdge,
  resolveSurfaceEdge,
  type Breakpoint,
  type EdgeDirection,
  type OverlayModalMode,
  type ResponsiveInput,
  type ResponsiveModalProp,
} from "@/lib/responsive-engine"
import { isDevEnvironment, NOOP } from "@/lib/runtime-primitives"

export type AdaptiveActionBarSurface = "bar" | "drawer" | "sheet"

export type AdaptiveActionBarDismissReason =
  "clear-button" | "escape-key" | "imperative-action"

export interface AdaptiveActionBarBarChangeEventDetails extends OverlaySurfaceChangeEventDetails {
  readonly reason: AdaptiveActionBarDismissReason
}

export type AdaptiveActionBarChangeEventDetails =
  | AdaptiveActionBarBarChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails
  | AdaptiveOverlayChangeEventDetails

export type AdaptiveActionBarDrawerProps = OverlayDrawerOptions
export type AdaptiveActionBarSheetProps = OverlaySheetOptions

export interface AdaptiveActionBarAnnouncements {
  readonly opened?: string | undefined
  readonly closed?: string | undefined
}

export type AdaptiveActionBarAnnouncementsProp =
  false | AdaptiveActionBarAnnouncements

const DEFAULT_OPENED_ANNOUNCEMENT = "Selection actions available"
const DEFAULT_CLOSED_ANNOUNCEMENT = "Selection cleared"

const DEFAULT_ACTION_BAR_RESPONSIVE: Readonly<{ readonly base: "bar" }> =
  /*#__PURE__*/ Object.freeze({ base: "bar" })

const DEFAULT_ACTION_BAR_MODAL: Readonly<
  Record<AdaptiveActionBarSurface, OverlayModalMode>
> = /*#__PURE__*/ Object.freeze({ bar: false, drawer: false, sheet: false })

const EMPTY_DRAWER_SNAP_POINTS: OverlayDrawerSnapPointsConfig =
  /*#__PURE__*/ Object.freeze({})

const ACTION_BAR_CLOSE_ICON = (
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

function createActionBarChangeEventDetails(
  reason: AdaptiveActionBarDismissReason,
  nativeEvent?: Event,
): AdaptiveActionBarBarChangeEventDetails {
  let canceled = false
  let propagationAllowed = false
  return {
    reason,
    event: nativeEvent ?? new Event("change"),
    trigger: undefined,
    cancel() {
      canceled = true
    },
    allowPropagation() {
      propagationAllowed = true
    },
    preventUnmountOnClose: NOOP,
    get isCanceled() {
      return canceled
    },
    get isPropagationAllowed() {
      return propagationAllowed
    },
  }
}

function resolveForcedBarNonModal(
  modal: ResponsiveModalProp<"drawer" | "sheet"> | undefined,
): Partial<Record<AdaptiveActionBarSurface, OverlayModalMode>> | undefined {
  if (modal === undefined) {
    return undefined
  }
  if (typeof modal === "boolean" || modal === "trap-focus") {
    return {
      bar: false,
      drawer: modal,
      sheet: modal,
    }
  }
  return {
    ...modal,
    bar: false,
  }
}

function resolveAdaptedPointerDismissal(options: {
  readonly drawerDisablePointerDismissal: boolean | undefined
  readonly sheetDisablePointerDismissal: boolean | undefined
  readonly disablePointerDismissal: boolean | undefined
  readonly modal: OverlayModalMode
}): {
  readonly drawerDisablePointerDismissal: boolean | undefined
  readonly sheetDisablePointerDismissal: boolean | undefined
} {
  const defaultDisable = options.modal === false ? true : undefined
  return {
    drawerDisablePointerDismissal:
      options.drawerDisablePointerDismissal ??
      options.disablePointerDismissal ??
      defaultDisable,
    sheetDisablePointerDismissal:
      options.sheetDisablePointerDismissal ??
      options.disablePointerDismissal ??
      defaultDisable,
  }
}

export function normalizeActionBarDrawerSnapConfig(
  drawerProps: OverlayDrawerOptions | undefined,
): OverlayDrawerOptions | undefined {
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

function resolveActionBarDrawerSnapPoints(
  drawerProps: OverlayDrawerOptions | undefined,
  edge: EdgeDirection | undefined,
): OverlayDrawerSnapPointsConfig {
  if (
    drawerProps === undefined ||
    drawerProps.snapPoints === undefined ||
    drawerProps.snapPoints.length === 0 ||
    !isVerticalEdge(edge)
  ) {
    return EMPTY_DRAWER_SNAP_POINTS
  }
  return {
    snapPoints: drawerProps.snapPoints,
    snapPoint: drawerProps.snapPoint,
    defaultSnapPoint: drawerProps.defaultSnapPoint ?? drawerProps.snapPoints[0],
    onSnapPointChange: drawerProps.onSnapPointChange,
    snapToSequentialPoints: drawerProps.snapToSequentialPoints,
  }
}

function isFocusableExternalTarget(
  target: unknown,
  contentEl: HTMLElement | null,
  doc: Document | null,
): target is HTMLElement {
  if (
    !isConnectedOverlayHTMLElement(target) ||
    doc === null ||
    target === doc.body ||
    target === doc.documentElement
  ) {
    return false
  }
  if (contentEl !== null && contentEl.contains(target)) {
    return false
  }
  return true
}

function isFocusDroppedToDoc(
  activeEl: Element | null,
  doc: Document | null,
): boolean {
  return (
    activeEl === null ||
    (doc !== null &&
      (activeEl === doc.body || activeEl === doc.documentElement))
  )
}

function useActionBarNonModalFocusRestoration({
  open,
  isNativeSurface,
  contentRef,
  finalFocus,
  shouldIgnoreExternalFocus,
}: {
  readonly open: boolean
  readonly isNativeSurface: boolean
  readonly contentRef: RefObject<HTMLElement | null>
  readonly finalFocus: OverlaySurfaceFinalFocus
  readonly shouldIgnoreExternalFocus: () => boolean
}): {
  readonly nonModalFinalFocus: (
    interactionType: OverlaySurfaceFinalFocusInteractionType,
  ) => HTMLElement | boolean
} {
  const lastExternalFocusRef = useRef<HTMLElement | null>(null)
  const focusInsideRef = useRef(false)
  const focusWasInsideOnCloseRef = useRef(false)
  const prevOpenRef = useRef(open)
  const latestFinalFocusRef = useRef(finalFocus)
  const shouldIgnoreRef = useRef(shouldIgnoreExternalFocus)

  useIsomorphicLayoutEffect(() => {
    latestFinalFocusRef.current = finalFocus
    shouldIgnoreRef.current = shouldIgnoreExternalFocus
  }, [finalFocus, shouldIgnoreExternalFocus])

  useIsomorphicLayoutEffect(() => {
    if (!open || typeof document === "undefined") {
      return
    }
    const doc = contentRef.current?.ownerDocument ?? document
    const active = doc.activeElement
    const contentEl = contentRef.current
    if (contentEl !== null && active !== null && contentEl.contains(active)) {
      focusInsideRef.current = true
    } else if (isFocusableExternalTarget(active, contentEl, doc)) {
      lastExternalFocusRef.current = active
      focusInsideRef.current = false
    }

    const handleFocusIn = (event: FocusEvent) => {
      const currentEl = contentRef.current
      const eventDoc = currentEl?.ownerDocument ?? doc
      const target = event.target
      if (
        currentEl !== null &&
        target instanceof Node &&
        currentEl.contains(target)
      ) {
        if (
          !focusInsideRef.current &&
          isFocusableExternalTarget(event.relatedTarget, currentEl, eventDoc)
        ) {
          lastExternalFocusRef.current = event.relatedTarget
        }
        focusInsideRef.current = true
        return
      }
      if (shouldIgnoreRef.current()) {
        return
      }
      focusInsideRef.current = false
      if (isFocusableExternalTarget(target, currentEl, eventDoc)) {
        lastExternalFocusRef.current = target
      }
    }

    doc.addEventListener("focusin", handleFocusIn, true)
    return () => {
      doc.removeEventListener("focusin", handleFocusIn, true)
    }
  }, [contentRef, isNativeSurface, open])

  useIsomorphicLayoutEffect(() => {
    const wasOpen = prevOpenRef.current
    prevOpenRef.current = open

    if (wasOpen && !open) {
      const contentEl = contentRef.current
      const doc =
        contentEl?.ownerDocument ??
        lastExternalFocusRef.current?.ownerDocument ??
        (typeof document !== "undefined" ? document : null)
      const activeEl = doc?.activeElement ?? null
      const focusInsideNow =
        contentEl !== null && activeEl !== null && contentEl.contains(activeEl)
      const wasInside =
        focusWasInsideOnCloseRef.current ||
        focusInsideRef.current ||
        focusInsideNow
      focusWasInsideOnCloseRef.current = wasInside
      focusInsideRef.current = false

      if (
        !wasInside ||
        (!focusInsideNow && !isFocusDroppedToDoc(activeEl, doc))
      ) {
        lastExternalFocusRef.current = null
        return
      }

      if (!isNativeSurface) {
        return
      }

      const fallback = lastExternalFocusRef.current
      lastExternalFocusRef.current = null
      const resolvedTarget = resolveOverlayFinalFocusTarget(
        latestFinalFocusRef.current,
        fallback,
        "",
      )
      if (
        typeof resolvedTarget !== "boolean" &&
        isConnectedOverlayHTMLElement(resolvedTarget)
      ) {
        resolvedTarget.focus({ preventScroll: true })
      }
    } else if (!wasOpen && open) {
      focusWasInsideOnCloseRef.current = false
    }
  }, [contentRef, isNativeSurface, open])

  const nonModalFinalFocus = useCallback(
    (
      interactionType: OverlaySurfaceFinalFocusInteractionType,
    ): HTMLElement | boolean => {
      const contentEl = contentRef.current
      const doc =
        contentEl?.ownerDocument ??
        lastExternalFocusRef.current?.ownerDocument ??
        (typeof document !== "undefined" ? document : null)
      const activeEl = doc?.activeElement ?? null
      const focusInsideNow =
        contentEl !== null && activeEl !== null && contentEl.contains(activeEl)
      const shouldRestore =
        focusInsideNow ||
        (isFocusDroppedToDoc(activeEl, doc) &&
          (focusWasInsideOnCloseRef.current || focusInsideRef.current))
      focusInsideRef.current = false
      focusWasInsideOnCloseRef.current = false
      const captured = lastExternalFocusRef.current
      lastExternalFocusRef.current = null
      if (!shouldRestore) {
        return false
      }
      return resolveOverlayFinalFocusTarget(
        latestFinalFocusRef.current,
        captured,
        interactionType,
      )
    },
    [contentRef],
  )

  return { nonModalFinalFocus }
}

interface ActionBarLeadingSlotContextValue {
  readonly leadingSlot: HTMLDivElement | null
  readonly registerTitle: (id?: string) => () => void
  readonly registerLeading: () => () => void
}

const ActionBarLeadingSlotContext =
  /*#__PURE__*/ createContext<ActionBarLeadingSlotContextValue | null>(null)

interface AdaptiveActionBarConfigValue {
  readonly surface: AdaptiveActionBarSurface
  readonly edge: EdgeDirection | undefined
  readonly modal: OverlayModalMode
  readonly disabled: boolean
  readonly orientation: ToolbarPrimitive.Root.Orientation | undefined
  readonly loopFocus: boolean
  readonly sheetSurface: OverlaySheetSurfaceAdapter | null
  readonly disableSheetPointerDismissal: boolean
}

interface AdaptiveActionBarActionsValue {
  readonly dismiss: (
    reason: AdaptiveActionBarDismissReason,
    nativeEvent?: Event,
  ) => boolean
  readonly setOverflowOpen: (overflowId: string, open: boolean) => void
  readonly hasOpenOverflow: () => boolean
  readonly announceSelectionCount: (message: string) => void
}

const AdaptiveActionBarOpenContext = /*#__PURE__*/ createContext<
  boolean | null
>(null)
const AdaptiveActionBarConfigContext =
  /*#__PURE__*/ createContext<AdaptiveActionBarConfigValue | null>(null)
const AdaptiveActionBarActionsContext =
  /*#__PURE__*/ createContext<AdaptiveActionBarActionsValue | null>(null)

function useAdaptiveActionBarOpen(): boolean {
  return useRequiredContext(
    AdaptiveActionBarOpenContext,
    "AdaptiveActionBar parts",
    "<AdaptiveActionBar>",
  )
}

export function useAdaptiveActionBarConfig(): AdaptiveActionBarConfigValue {
  return useRequiredContext(
    AdaptiveActionBarConfigContext,
    "AdaptiveActionBar parts",
    "<AdaptiveActionBar>",
  )
}

export function useAdaptiveActionBarActions(): AdaptiveActionBarActionsValue {
  return useRequiredContext(
    AdaptiveActionBarActionsContext,
    "AdaptiveActionBar parts",
    "<AdaptiveActionBar>",
  )
}

interface AdaptiveActionBarBaseProps {
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: AdaptiveActionBarChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<OverlaySurfacePrimitiveActions | null> | undefined
  readonly modal?: ResponsiveModalProp<"drawer" | "sheet"> | undefined
  readonly disablePointerDismissal?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly orientation?: ToolbarPrimitive.Root.Orientation | undefined
  readonly loopFocus?: boolean | undefined
  readonly announcements?: AdaptiveActionBarAnnouncementsProp | undefined
  readonly drawerProps?: AdaptiveActionBarDrawerProps | undefined
  readonly children?: ReactNode | undefined
}

export type AdaptiveActionBarProps<TBreakpoint extends string = Breakpoint> =
  AdaptiveActionBarBaseProps &
    SheetSurfaceOptInProps<
      "bar",
      OverlaySheetSurfaceAdapter,
      AdaptiveActionBarSheetProps,
      TBreakpoint
    >

/**
 * Bulk-selection floating/sticky action bar encapsulating `@base-ui/react/toolbar`
 * across `"bar"` Native Surface (default hoisted `{ base: "bar" }` with zero root
 * `matchMedia` listeners), non-modal Drawer (`0 B` stock `Sheet` by default),
 * and opt-in `sheetSurface={sheetSurface}` non-modal Sheet.
 */
export function AdaptiveActionBar<TBreakpoint extends string = Breakpoint>({
  responsive,
  sheetSurface,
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
}: AdaptiveActionBarProps<TBreakpoint>) {
  const effectiveResponsive: ResponsiveInput<AdaptiveActionBarSurface, string> =
    (responsive as
      ResponsiveInput<AdaptiveActionBarSurface, string> | undefined) ??
    DEFAULT_ACTION_BAR_RESPONSIVE

  const effectiveModal = useMemo(() => resolveForcedBarNonModal(modal), [modal])

  const normalizedDrawerProps = useMemo(
    () => normalizeActionBarDrawerSnapConfig(drawerProps),
    [drawerProps],
  )

  const breakpointConfig = useResponsiveBreakpointConfig()
  const contextDefaultEdge = useResponsiveDefaultEdge()
  const hasSnapPoints =
    normalizedDrawerProps?.snapPoints !== undefined &&
    normalizedDrawerProps.snapPoints.length > 0
  const warnedSnapPointsRef = useRef(false)

  useEffect(() => {
    if (!isDevEnvironment() || !hasSnapPoints || warnedSnapPointsRef.current) {
      return
    }
    const compiled = compileResponsiveTable(effectiveResponsive, "bar", {
      breakpoints: breakpointConfig.breakpoints,
      defaultEdge: contextDefaultEdge,
      ssrBreakpoint: breakpointConfig.ssrBreakpoint,
    })
    const hasVerticalDrawer = Object.values(compiled.table).some(
      (variant) =>
        variant.surface === "drawer" &&
        isVerticalEdge(getResolvedSurfaceEdge(variant)),
    )
    if (hasVerticalDrawer) {
      return
    }
    warnedSnapPointsRef.current = true
    console.warn(
      '[systheme] AdaptiveActionBar: `snapPoints` is only supported on vertical Drawer edges ("bottom" or "top"), but no configured Breakpoint resolves to a vertical Drawer. `snapPoints` props have been ignored.',
    )
  }, [
    breakpointConfig.breakpoints,
    breakpointConfig.ssrBreakpoint,
    contextDefaultEdge,
    effectiveResponsive,
    hasSnapPoints,
  ])

  const overlay = useAdaptiveOverlay<"bar", unknown, string>({
    responsive: effectiveResponsive,
    nativeSurface: "bar",
    allowSheet: sheetSurface !== undefined,
    open,
    defaultOpen,
    onOpenChange,
    onOpenChangeComplete,
    modal: effectiveModal,
    defaultModal: DEFAULT_ACTION_BAR_MODAL,
    componentName: "AdaptiveActionBar",
  })

  const rootProps = overlay.getRootProps()
  const surface: AdaptiveActionBarSurface =
    overlay.surface === "sheet" && sheetSurface !== undefined
      ? "sheet"
      : overlay.surface === "bar"
        ? "bar"
        : "drawer"
  const edge = surface === "bar" ? undefined : overlay.edge
  const resolvedModal = surface === "bar" ? false : rootProps.modal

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
  const lastOpenRef = useRef(overlay.open)
  const openTransitionedRef = useRef(false)
  const announcementsEnabledRef = useRef(announcementsEnabled)

  useIsomorphicLayoutEffect(() => {
    announcementsEnabledRef.current = announcementsEnabled
    const prevOpen = lastOpenRef.current
    lastOpenRef.current = overlay.open

    if (!announcementsEnabled) {
      openTransitionedRef.current = false
      return
    }

    if (prevOpen !== overlay.open) {
      openTransitionedRef.current = true
      const liveRegion = liveRegionRef.current
      if (liveRegion !== null) {
        liveRegion.textContent = overlay.open
          ? openedAnnouncement
          : closedAnnouncement
      }
    } else {
      openTransitionedRef.current = false
    }
  }, [
    announcementsEnabled,
    closedAnnouncement,
    openedAnnouncement,
    overlay.open,
  ])

  useEffect(() => {
    openTransitionedRef.current = false
  }, [overlay.open])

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

  const latestOnOpenChangeRef = useRef(rootProps.onOpenChange)
  useIsomorphicLayoutEffect(() => {
    latestOnOpenChangeRef.current = rootProps.onOpenChange
  }, [rootProps.onOpenChange])

  const dismiss = useCallback(
    (reason: AdaptiveActionBarDismissReason, nativeEvent?: Event): boolean => {
      const details = createActionBarChangeEventDetails(reason, nativeEvent)
      latestOnOpenChangeRef.current(false, details)
      return !details.isCanceled
    },
    [],
  )

  // Native "bar" has no Base UI popup root, so synthesize completion callbacks
  // on open transitions and route actionsRef.close() through dismiss().
  const prevBarOpenRef = useRef(overlay.open)
  const latestOnOpenChangeCompleteRef = useRef(onOpenChangeComplete)
  useIsomorphicLayoutEffect(() => {
    latestOnOpenChangeCompleteRef.current = onOpenChangeComplete
  }, [onOpenChangeComplete])

  useEffect(() => {
    const prevOpen = prevBarOpenRef.current
    prevBarOpenRef.current = overlay.open
    if (surface === "bar" && prevOpen !== overlay.open) {
      latestOnOpenChangeCompleteRef.current?.(overlay.open)
    }
  }, [overlay.open, surface])

  useImperativeHandle(
    actionsRefProp,
    () => ({
      close: () => {
        if (surface === "bar") {
          dismiss("imperative-action")
        } else {
          overlay.actionsRef.current.close()
        }
      },
      unmount: () => {
        if (surface !== "bar") {
          overlay.actionsRef.current.unmount()
        }
      },
    }),
    [dismiss, overlay.actionsRef, surface],
  )

  const {
    drawerDisablePointerDismissal: resolvedDrawerDisablePointerDismissal,
    sheetDisablePointerDismissal: resolvedSheetDisablePointerDismissal,
  } = resolveAdaptedPointerDismissal({
    drawerDisablePointerDismissal:
      normalizedDrawerProps?.disablePointerDismissal,
    sheetDisablePointerDismissal: sheetProps?.disablePointerDismissal,
    disablePointerDismissal,
    modal: resolvedModal,
  })

  const configValue = useMemo<AdaptiveActionBarConfigValue>(
    () => ({
      surface,
      edge,
      modal: resolvedModal,
      disabled,
      orientation,
      loopFocus,
      sheetSurface: sheetSurface ?? null,
      disableSheetPointerDismissal: Boolean(
        resolvedSheetDisablePointerDismissal,
      ),
    }),
    [
      disabled,
      edge,
      loopFocus,
      orientation,
      resolvedModal,
      resolvedSheetDisablePointerDismissal,
      sheetSurface,
      surface,
    ],
  )

  const actionsValue = useMemo<AdaptiveActionBarActionsValue>(
    () => ({
      dismiss,
      setOverflowOpen,
      hasOpenOverflow,
      announceSelectionCount,
    }),
    [announceSelectionCount, dismiss, hasOpenOverflow, setOverflowOpen],
  )

  const drawerSnapPointsProps = resolveActionBarDrawerSnapPoints(
    normalizedDrawerProps,
    edge,
  )

  let surfaceTree: ReactNode
  if (surface === "bar") {
    surfaceTree = children
  } else if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetRoot = sheetSurface.Root
    surfaceTree = (
      <SheetRoot
        open={rootProps.open}
        modal={resolvedModal}
        disablePointerDismissal={resolvedSheetDisablePointerDismissal}
        onOpenChange={rootProps.onOpenChange}
        onOpenChangeComplete={rootProps.onOpenChangeComplete}
        actionsRef={rootProps.actionsRef}
      >
        {children}
      </SheetRoot>
    )
  } else {
    surfaceTree = (
      <DrawerSurfaceRoot
        open={rootProps.open}
        edge={edge}
        modal={resolvedModal}
        swipeDirection={overlay.drawerSwipeDirection}
        showSwipeHandle={normalizedDrawerProps?.showSwipeHandle}
        disablePointerDismissal={resolvedDrawerDisablePointerDismissal}
        onOpenChange={
          rootProps.onOpenChange as DrawerPrimitive.Root.Props["onOpenChange"]
        }
        onOpenChangeComplete={rootProps.onOpenChangeComplete}
        actionsRef={rootProps.actionsRef}
        snapPoints={drawerSnapPointsProps.snapPoints}
        snapPoint={drawerSnapPointsProps.snapPoint}
        defaultSnapPoint={drawerSnapPointsProps.defaultSnapPoint}
        onSnapPointChange={drawerSnapPointsProps.onSnapPointChange}
        snapToSequentialPoints={drawerSnapPointsProps.snapToSequentialPoints}
      >
        {children}
      </DrawerSurfaceRoot>
    )
  }

  return (
    <AdaptiveActionBarActionsContext value={actionsValue}>
      <AdaptiveActionBarConfigContext value={configValue}>
        <AdaptiveActionBarOpenContext value={overlay.open}>
          {announcementsEnabled ? (
            <span
              ref={liveRegionRef}
              role="status"
              aria-live="polite"
              aria-atomic="true"
              data-slot="adaptive-action-bar-live-region"
              className="sr-only"
            />
          ) : null}
          {surfaceTree}
        </AdaptiveActionBarOpenContext>
      </AdaptiveActionBarConfigContext>
    </AdaptiveActionBarActionsContext>
  )
}

export interface AdaptiveActionBarContentProps extends Omit<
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
  readonly finalFocus?: OverlaySurfaceFinalFocus
}

/**
 * Adaptive action bar container:
 * - `"bar"`: floating (`position="fixed"`, `z-40`) or sticky `<Toolbar.Root>`
 *   with passive `visualViewport` keyboard inset tracking, scoped `Escape`,
 *   and focus restoration when dismissed while focused.
 * - `"drawer"`: wraps host `DrawerContent` in `DrawerSurfaceContent` + inner
 *   `<Toolbar.Root>` (`0 B` stock `Sheet`).
 * - `"sheet"`: delegates to opt-in `sheetSurface.Content` (zero backdrop when
 *   non-modal; unmodified host `SheetContent` when modal) + `<Toolbar.Root>`.
 */
export function AdaptiveActionBarContent({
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
}: AdaptiveActionBarContentProps) {
  const isOpen = useAdaptiveActionBarOpen()
  const config = useAdaptiveActionBarConfig()
  const actions = useAdaptiveActionBarActions()
  const defaultEdge = useResponsiveDefaultEdge()
  const barElementRef = useRef<HTMLDivElement | null>(null)
  const mergedContentRef = useMergedRefs<HTMLDivElement>(barElementRef, ref)
  const titleRegistry = useTitleRegistry()
  const leadingSlotCounter = useSlotRegistrationCounter()
  const [leadingSlot, setLeadingSlot] = useState<HTMLDivElement | null>(null)

  const { nonModalFinalFocus } = useActionBarNonModalFocusRestoration({
    open: isOpen,
    isNativeSurface: config.surface === "bar",
    contentRef: barElementRef,
    finalFocus: finalFocusProp,
    shouldIgnoreExternalFocus: actions.hasOpenOverflow,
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

  const leadingSlotContextValue = useMemo<ActionBarLeadingSlotContextValue>(
    () => ({
      leadingSlot,
      registerTitle: titleRegistry.registerTitle,
      registerLeading: leadingSlotCounter.register,
    }),
    [leadingSlot, leadingSlotCounter.register, titleRegistry.registerTitle],
  )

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
        data-slot="adaptive-action-bar-content"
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

  const toolbarCloseClearanceClass =
    !hasLeading && showCloseButton
      ? config.surface === "drawer" && adaptedEdge === "left"
        ? "pe-14"
        : "pe-12"
      : undefined

  const innerToolbar = (
    <ToolbarPrimitive.Root
      data-slot="adaptive-action-bar-toolbar"
      data-surface={config.surface}
      data-edge={adaptedEdge}
      orientation={resolvedOrientation}
      disabled={config.disabled}
      loopFocus={config.loopFocus}
      className={cn(
        "flex flex-wrap items-center gap-1.5 p-3 outline-none data-[orientation=vertical]:flex-col data-[orientation=vertical]:flex-nowrap data-[orientation=vertical]:items-stretch",
        hasLeading && "pt-0",
        toolbarCloseClearanceClass,
      )}
      {...toolbarAriaProps}
    >
      {children}
    </ToolbarPrimitive.Root>
  )

  if (config.surface === "sheet" && config.sheetSurface !== null) {
    const SheetContentPart = config.sheetSurface.Content
    const SheetHeaderPart = config.sheetSurface.Header
    return (
      <ActionBarLeadingSlotContext value={leadingSlotContextValue}>
        <SheetContentPart
          ref={mergedContentRef}
          edge={adaptedEdge}
          modal={config.modal}
          showCloseButton={showCloseButton}
          open={isOpen}
          disablePointerDismissal={config.disableSheetPointerDismissal}
          componentName="AdaptiveActionBar"
          warnMissingAccessibleName={false}
          innerDataSlot="adaptive-action-bar-inner"
          initialFocus={
            resolvedInitialFocus as OverlaySheetSurfaceContentProps["initialFocus"]
          }
          finalFocus={resolvedFinalFocus}
          className={className}
          render={render as OverlaySheetSurfaceContentProps["render"]}
          {...popupAriaProps}
          {...props}
        >
          <SheetHeaderPart
            edge={adaptedEdge}
            clearCloseButton={showCloseButton}
            hidden={!hasLeading}
            className={cn(!hasLeading && "hidden")}
          >
            <div ref={setLeadingSlot} className="contents" />
          </SheetHeaderPart>
          {innerToolbar}
        </SheetContentPart>
      </ActionBarLeadingSlotContext>
    )
  }

  return (
    <ActionBarLeadingSlotContext value={leadingSlotContextValue}>
      <DrawerSurfaceContent
        ref={mergedContentRef}
        edge={adaptedEdge}
        showCloseButton={showCloseButton}
        open={isOpen}
        componentName="AdaptiveActionBar"
        warnMissingAccessibleName={false}
        innerDataSlot="adaptive-action-bar-inner"
        initialFocus={resolvedInitialFocus}
        finalFocus={resolvedFinalFocus}
        className={className}
        render={render as DrawerPrimitive.Popup.Props["render"]}
        {...popupAriaProps}
        {...props}
      >
        <DrawerSurfaceHeader
          edge={adaptedEdge}
          clearCloseButton={showCloseButton}
          hidden={!hasLeading}
          className={cn(!hasLeading && "hidden")}
        >
          <div ref={setLeadingSlot} className="contents" />
        </DrawerSurfaceHeader>
        {innerToolbar}
      </DrawerSurfaceContent>
    </ActionBarLeadingSlotContext>
  )
}

export type AdaptiveActionBarSelectionProps = ComponentProps<"div">

export function AdaptiveActionBarSelection({
  className,
  ...props
}: AdaptiveActionBarSelectionProps) {
  return (
    <div
      data-slot="adaptive-action-bar-selection"
      className={cn("flex shrink-0 items-center gap-1.5", className)}
      {...props}
    />
  )
}

export type AdaptiveActionBarCountProps = ComponentProps<typeof Badge>

export function AdaptiveActionBarCount({
  className,
  variant = "secondary",
  ref,
  ...props
}: AdaptiveActionBarCountProps) {
  const actions = useAdaptiveActionBarActions()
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
      data-slot="adaptive-action-bar-count"
      variant={variant}
      className={cn("tabular-nums", className)}
      {...props}
    />
  )
}

export interface AdaptiveActionBarClearProps
  extends
    Omit<ToolbarPrimitive.Button.Props, "className">,
    Pick<ComponentProps<typeof Button>, "variant" | "size"> {
  readonly className?: string | undefined
}

export function AdaptiveActionBarClear({
  className,
  variant = "ghost",
  size,
  focusableWhenDisabled = true,
  "aria-label": ariaLabel,
  onClick,
  children,
  ...props
}: AdaptiveActionBarClearProps) {
  const config = useAdaptiveActionBarConfig()
  const actions = useAdaptiveActionBarActions()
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
      data-slot="adaptive-action-bar-clear"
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
      {children ?? ACTION_BAR_CLOSE_ICON}
    </ToolbarPrimitive.Button>
  )
}

export interface AdaptiveActionBarGroupProps extends Omit<
  ToolbarPrimitive.Group.Props,
  "className"
> {
  readonly className?: string | undefined
}

export function AdaptiveActionBarGroup({
  className,
  ...props
}: AdaptiveActionBarGroupProps) {
  return (
    <ToolbarPrimitive.Group
      data-slot="adaptive-action-bar-group"
      className={cn(
        "flex items-center gap-1 data-[orientation=vertical]:flex-col data-[orientation=vertical]:items-stretch",
        className,
      )}
      {...props}
    />
  )
}

export interface AdaptiveActionBarActionProps
  extends
    Omit<ToolbarPrimitive.Button.Props, "className">,
    Pick<ComponentProps<typeof Button>, "variant" | "size"> {
  readonly className?: string | undefined
}

/**
 * Renders `<Toolbar.Button>` directly (zero wrapper `<div>`) preserving
 * `focusableWhenDisabled = true` and forwarding React 19 `ref` + `render`.
 */
export function AdaptiveActionBarAction({
  className,
  variant = "ghost",
  size = "sm",
  focusableWhenDisabled = true,
  ...props
}: AdaptiveActionBarActionProps) {
  const config = useAdaptiveActionBarConfig()
  return (
    <ToolbarPrimitive.Button
      data-slot="adaptive-action-bar-action"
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

export interface AdaptiveActionBarLinkProps
  extends
    Omit<ToolbarPrimitive.Link.Props, "className">,
    Pick<ComponentProps<typeof Button>, "variant" | "size"> {
  readonly className?: string | undefined
}

export function AdaptiveActionBarLink({
  className,
  variant = "ghost",
  size = "sm",
  ...props
}: AdaptiveActionBarLinkProps) {
  const config = useAdaptiveActionBarConfig()
  return (
    <ToolbarPrimitive.Link
      data-slot="adaptive-action-bar-link"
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

export interface AdaptiveActionBarInputProps extends Omit<
  ToolbarPrimitive.Input.Props,
  "className"
> {
  readonly className?: string | undefined
}

export function AdaptiveActionBarInput({
  className,
  focusableWhenDisabled = true,
  render,
  ...props
}: AdaptiveActionBarInputProps) {
  const config = useAdaptiveActionBarConfig()
  return (
    <ToolbarPrimitive.Input
      render={render ?? <Input />}
      data-slot="adaptive-action-bar-input"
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

export interface AdaptiveActionBarSeparatorProps extends Omit<
  ToolbarPrimitive.Separator.Props,
  "className"
> {
  readonly className?: string | undefined
}

export function AdaptiveActionBarSeparator({
  className,
  ...props
}: AdaptiveActionBarSeparatorProps) {
  return (
    <ToolbarPrimitive.Separator
      data-slot="adaptive-action-bar-separator"
      className={cn(
        "shrink-0 bg-border data-[orientation=horizontal]:my-0.5 data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-full data-[orientation=vertical]:mx-0.5 data-[orientation=vertical]:h-5 data-[orientation=vertical]:w-px",
        className,
      )}
      {...props}
    />
  )
}

export interface AdaptiveActionBarTitleProps extends Omit<
  DrawerPrimitive.Title.Props,
  "className"
> {
  readonly className?: string | undefined
}

export function AdaptiveActionBarTitle({
  id: idProp,
  render,
  ref,
  ...props
}: AdaptiveActionBarTitleProps) {
  const config = useAdaptiveActionBarConfig()
  const isAdapted = config.surface !== "bar"
  const slotContext = use(ActionBarLeadingSlotContext)
  const canRender =
    isAdapted && (slotContext === null || slotContext.leadingSlot !== null)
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
  const registerTitle = slotContext?.registerTitle
  const registerLeading = slotContext?.registerLeading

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

  const titleElement =
    config.surface === "sheet" && config.sheetSurface !== null ? (
      <config.sheetSurface.Title
        ref={syncedRef}
        edge={config.edge}
        id={fallbackId}
        render={render as OverlaySheetSurfaceTitleProps["render"]}
        {...(props as Omit<
          OverlaySheetSurfaceTitleProps,
          "ref" | "edge" | "id" | "render"
        >)}
      />
    ) : (
      <DrawerSurfaceTitle
        ref={syncedRef}
        edge={config.edge}
        id={fallbackId}
        render={render}
        {...props}
      />
    )

  return renderInOptionalSlot(
    titleElement,
    slotContext !== null,
    slotContext?.leadingSlot,
  )
}

export interface AdaptiveActionBarDescriptionProps extends Omit<
  DrawerPrimitive.Description.Props,
  "className"
> {
  readonly className?: string | undefined
}

export function AdaptiveActionBarDescription(
  props: AdaptiveActionBarDescriptionProps,
) {
  const config = useAdaptiveActionBarConfig()
  const isAdapted = config.surface !== "bar"
  const slotContext = use(ActionBarLeadingSlotContext)
  const registerLeading = slotContext?.registerLeading

  useIsomorphicLayoutEffect(() => {
    if (!isAdapted || registerLeading === undefined) {
      return
    }
    return registerLeading()
  }, [isAdapted, registerLeading])

  if (config.surface === "bar") {
    return null
  }

  const descriptionElement =
    config.surface === "sheet" && config.sheetSurface !== null ? (
      <config.sheetSurface.Description
        edge={config.edge}
        {...(props as Omit<OverlaySheetSurfaceDescriptionProps, "edge">)}
      />
    ) : (
      <DrawerSurfaceDescription edge={config.edge} {...props} />
    )

  return renderInOptionalSlot(
    descriptionElement,
    slotContext !== null,
    slotContext?.leadingSlot,
  )
}
