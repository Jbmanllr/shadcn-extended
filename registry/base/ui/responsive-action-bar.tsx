"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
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
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import type { Menu as MenuPrimitive } from "@base-ui/react/menu"
import { Toolbar as ToolbarPrimitive } from "@base-ui/react/toolbar"
import type { VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { MoreHorizontalIcon, XIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import {
  Drawer,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import {
  ActionSheetCheckboxItem,
  ActionSheetClose,
  ActionSheetDescription,
  ActionSheetFooter,
  ActionSheetGroup,
  ActionSheetHeader,
  ActionSheetItem,
  ActionSheetLabel,
  ActionSheetRadioGroup,
  ActionSheetRadioItem,
  ActionSheetSeparator,
  ActionSheetShortcut,
  ActionSheetSub,
  ActionSheetSubContent,
  ActionSheetSubTrigger,
  ActionSheetSurfaceContent,
  ActionSheetTitle,
  ResponsiveMenuProvider,
  useActionSheetDrilldownController,
  useSafeDrilldownReset,
  type ActionSheetCloseProps,
  type ActionSheetDescriptionProps,
  type ActionSheetFooterProps,
  type ActionSheetHeaderProps,
  type ActionSheetTitleProps,
} from "@/components/ui/responsive-action-sheet"
import {
  ResponsiveDrawerContentShell,
  ResponsiveOverlayProvider,
  ResponsiveSheetContentShell,
  containsElementOfType,
  createOverlayChangeEventDetails,
  partitionElementChildren,
  toBooleanModal,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useResponsiveOverlayController,
  useTitleRegistry,
  type DrawerSnapPointsConfig,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveOverlayPrimitiveActions,
  type ResponsiveSheetOptions,
} from "@/components/ui/responsive-overlay"
import { useResponsiveConfig } from "@/components/ui/responsive-provider"
import {
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import type {
  Breakpoint,
  DefaultResponsiveInput,
  EdgeDirection,
  OverlayModalMode,
  ResponsiveInput,
  ResponsiveModalProp,
  SurfaceEntry,
} from "@/lib/responsive-engine"

export type ResponsiveActionBarSurface = "bar" | "drawer" | "sheet"
export type ResponsiveActionBarOverflowSurface = "dropdown" | "drawer" | "sheet"

export type ResponsiveActionBarDismissReason =
  "clear-button" | "escape-key" | "imperative-action"

export interface ResponsiveActionBarBarChangeEventDetails extends ResponsiveOverlayChangeEventDetails {
  readonly reason: ResponsiveActionBarDismissReason
}

export type ResponsiveActionBarChangeEventDetails =
  | ResponsiveActionBarBarChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails

export type ResponsiveActionBarOverflowChangeEventDetails =
  | MenuPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails

export type ResponsiveActionBarDrawerProps = ResponsiveDrawerOptions
export type ResponsiveActionBarSheetProps = ResponsiveSheetOptions
export type ResponsiveActionBarOverflowDrawerProps = ResponsiveDrawerOptions
export type ResponsiveActionBarOverflowSheetProps = ResponsiveSheetOptions

export type ResponsiveActionBarOverflowPositioningProps = Pick<
  MenuPrimitive.Positioner.Props,
  "align" | "alignOffset" | "side" | "sideOffset"
>

const DEFAULT_ACTION_BAR_RESPONSIVE: Readonly<{ readonly base: "bar" }> =
  Object.freeze({ base: "bar" })

const DEFAULT_ACTION_BAR_MODAL: Readonly<
  Record<ResponsiveActionBarSurface, OverlayModalMode>
> = Object.freeze({ bar: false, drawer: false, sheet: false })

const CLOSE_ICON = <XIcon aria-hidden="true" />
const MORE_HORIZONTAL_ICON = <MoreHorizontalIcon aria-hidden="true" />
const DEFAULT_INPUT_RENDER = <Input />
const DROPDOWN_TRIGGER_RENDER = <DropdownMenuTrigger />
const DRAWER_TRIGGER_RENDER = <DrawerTrigger />
const SHEET_TRIGGER_RENDER = <SheetTrigger />

// Symmetrical >= 44x44px hit-area expansion on coarse pointers and Drawer/Sheet
// without overriding stock buttonVariants height/width classes.
const ACTION_BAR_TOUCH_TARGET_CLASS =
  "relative pointer-coarse:after:absolute pointer-coarse:after:-inset-2 data-[surface=drawer]:after:absolute data-[surface=drawer]:after:-inset-2 data-[surface=sheet]:after:absolute data-[surface=sheet]:after:-inset-2"

const OVERFLOW_TRIGGER_TOUCH_TARGET_CLASS =
  "relative pointer-coarse:after:absolute pointer-coarse:after:-inset-2 data-[bar-surface=drawer]:after:absolute data-[bar-surface=drawer]:after:-inset-2 data-[bar-surface=sheet]:after:absolute data-[bar-surface=sheet]:after:-inset-2"

const PINCH_ZOOM_SCALE_THRESHOLD = 1.01

export interface ActionBarVisualViewportLike {
  readonly height: number
  readonly offsetTop?: number | undefined
  readonly scale?: number | undefined
}

/**
 * Pure virtual-keyboard inset calculator for fixed bottom `"bar"`.
 * Returns `0` when the viewport is pinch-zoomed (`scale > 1.01`) so pinch-zoom
 * never masquerades as an on-screen keyboard.
 */
export function computeActionBarKeyboardInset(
  innerHeight: number,
  visualViewport: ActionBarVisualViewportLike | null | undefined,
): number {
  if (!visualViewport) {
    return 0
  }
  if ((visualViewport.scale ?? 1) > PINCH_ZOOM_SCALE_THRESHOLD) {
    return 0
  }
  return Math.max(
    0,
    Math.round(
      innerHeight - visualViewport.height - (visualViewport.offsetTop ?? 0),
    ),
  )
}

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
  if (!(target instanceof Element)) {
    return false
  }
  if (barElement !== null && barElement.contains(target)) {
    return false
  }
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  ) {
    return true
  }
  return (
    target.closest('[contenteditable]:not([contenteditable="false"])') !== null
  )
}

function normalizeActionBarDrawerSnapConfig(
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

function resolveFocusTarget(
  finalFocus: ResponsiveOverlayFinalFocus | undefined,
  fallbackTarget: HTMLElement | null,
): HTMLElement | null {
  if (finalFocus === false) {
    return null
  }
  if (typeof finalFocus === "function") {
    const resolved = finalFocus("")
    if (resolved instanceof HTMLElement) {
      return resolved.isConnected ? resolved : null
    }
    if (resolved === false) {
      return null
    }
  } else if (
    finalFocus !== undefined &&
    finalFocus !== null &&
    typeof finalFocus === "object" &&
    "current" in finalFocus
  ) {
    return finalFocus.current?.isConnected ? finalFocus.current : null
  }
  return fallbackTarget?.isConnected ? fallbackTarget : null
}

/**
 * Pure helper that applies an outer Drawer's Edge Direction to an inner
 * Overflow `responsive` input whenever the Overflow resolves to `"drawer"`
 * without an explicit `edge`, preserving Base UI nested Drawer stacking.
 */
function applyInheritedDrawerEdge<TBreakpoint extends string>(
  responsive:
    | ResponsiveInput<ResponsiveActionBarOverflowSurface, TBreakpoint>
    | undefined,
  defaultResponsive: DefaultResponsiveInput<string>,
  outerSurface: ResponsiveActionBarSurface,
  outerEdge: EdgeDirection | undefined,
):
  ResponsiveInput<ResponsiveActionBarOverflowSurface, TBreakpoint> | undefined {
  if (outerSurface !== "drawer" || outerEdge === undefined) {
    return responsive
  }
  const source:
    | string
    | Readonly<
        Record<
          string,
          SurfaceEntry<ResponsiveActionBarOverflowSurface> | undefined
        >
      > =
    responsive ??
    (defaultResponsive as
      | string
      | Readonly<
          Record<
            string,
            SurfaceEntry<ResponsiveActionBarOverflowSurface> | undefined
          >
        >)

  if (typeof source === "string") {
    if (source === "base") {
      return responsive
    }
    return {
      base: { surface: "drawer", edge: outerEdge },
      [source]: "dropdown",
    } as ResponsiveInput<ResponsiveActionBarOverflowSurface, TBreakpoint>
  }

  const nextMap: Record<
    string,
    SurfaceEntry<ResponsiveActionBarOverflowSurface>
  > = source.base === undefined
    ? { base: { surface: "drawer", edge: outerEdge } }
    : {}

  for (const [tier, entry] of Object.entries(source)) {
    if (entry === undefined) {
      continue
    }
    if (
      entry === "drawer" ||
      (typeof entry === "object" &&
        entry.surface === "drawer" &&
        entry.edge === undefined)
    ) {
      nextMap[tier] = { surface: "drawer", edge: outerEdge }
    } else {
      nextMap[tier] = entry
    }
  }

  return nextMap as ResponsiveInput<
    ResponsiveActionBarOverflowSurface,
    TBreakpoint
  >
}

// ---------------------------------------------------------------------------
// Split ResponsiveActionBar Contexts (volatile open vs stable config/actions)
// ---------------------------------------------------------------------------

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

const ResponsiveActionBarOpenContext = createContext<boolean | null>(null)
const ResponsiveActionBarConfigContext =
  createContext<ResponsiveActionBarConfigValue | null>(null)
const ResponsiveActionBarActionsContext =
  createContext<ResponsiveActionBarActionsValue | null>(null)
const ResponsiveActionBarTitleRegistryContext = createContext<
  ((id?: string) => () => void) | null
>(null)

function useResponsiveActionBarOpen(): boolean {
  const open = use(ResponsiveActionBarOpenContext)
  if (open === null) {
    throw new Error(
      "ResponsiveActionBar parts must be used within <ResponsiveActionBar>.",
    )
  }
  return open
}

function useResponsiveActionBarConfig(): ResponsiveActionBarConfigValue {
  const config = use(ResponsiveActionBarConfigContext)
  if (config === null) {
    throw new Error(
      "ResponsiveActionBar parts must be used within <ResponsiveActionBar>.",
    )
  }
  return config
}

function useResponsiveActionBarActions(): ResponsiveActionBarActionsValue {
  const actions = use(ResponsiveActionBarActionsContext)
  if (actions === null) {
    throw new Error(
      "ResponsiveActionBar parts must be used within <ResponsiveActionBar>.",
    )
  }
  return actions
}

// ---------------------------------------------------------------------------
// ResponsiveActionBar Root
// ---------------------------------------------------------------------------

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
  drawerProps,
  sheetProps,
  children,
}: ResponsiveActionBarProps<TBreakpoint>) {
  const effectiveResponsive = (responsive ??
    DEFAULT_ACTION_BAR_RESPONSIVE) as ResponsiveInput<
    ResponsiveActionBarSurface,
    TBreakpoint
  >

  const effectiveModal = useMemo<
    ResponsiveModalProp<ResponsiveActionBarSurface> | undefined
  >(() => {
    if (modal === undefined) {
      return undefined
    }
    if (typeof modal === "boolean" || modal === "trap-focus") {
      return { bar: false, drawer: modal, sheet: modal }
    }
    return { bar: false, ...modal }
  }, [modal])

  const normalizedDrawerSnapConfig = useMemo(
    () => normalizeActionBarDrawerSnapConfig(drawerProps),
    [drawerProps],
  )

  const controller = useResponsiveOverlayController<
    ResponsiveActionBarSurface,
    ResponsiveActionBarChangeEventDetails,
    unknown,
    TBreakpoint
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
  const [prevOpenForLiveRegion, setPrevOpenForLiveRegion] = useState(
    controller.open,
  )
  const [liveAnnouncement, setLiveAnnouncement] = useState("")
  if (prevOpenForLiveRegion !== controller.open) {
    setPrevOpenForLiveRegion(controller.open)
    setLiveAnnouncement(
      controller.open ? "Selection actions available" : "Selection cleared",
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

  useIsomorphicLayoutEffect(() => {
    const targetActionsRef = actionsRefProp
    if (surface !== "bar" || targetActionsRef === undefined) {
      return
    }
    targetActionsRef.current = barActions
    return () => {
      if (targetActionsRef.current === barActions) {
        targetActionsRef.current = null
      }
    }
  }, [actionsRefProp, barActions, surface])

  const notifyBarOpenChangeComplete = useEffectEvent((nextOpen: boolean) => {
    onOpenChangeComplete?.(nextOpen)
  })

  const prevBarOpenRef = useRef(controller.open)
  const prevBarSurfaceRef = useRef<ResponsiveActionBarSurface>(surface)
  useEffect(() => {
    const wasBar = prevBarSurfaceRef.current === "bar"
    prevBarSurfaceRef.current = surface
    if (surface !== "bar" || !wasBar) {
      prevBarOpenRef.current = controller.open
      return
    }
    if (prevBarOpenRef.current !== controller.open) {
      prevBarOpenRef.current = controller.open
      notifyBarOpenChangeComplete(controller.open)
    }
  }, [controller.open, surface])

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
            <span
              role="status"
              aria-live="polite"
              aria-atomic="true"
              data-slot="responsive-action-bar-live-region"
              className="sr-only"
            >
              {liveAnnouncement}
            </span>
            {surface === "bar" ? (
              children
            ) : surface === "drawer" ? (
              <Drawer
                open={controller.open}
                modal={resolvedModal}
                swipeDirection={resolved.swipeDirection}
                showSwipeHandle={drawerProps?.showSwipeHandle}
                disablePointerDismissal={resolvedDrawerDisablePointerDismissal}
                onOpenChange={controller.onOpenChange}
                onOpenChangeComplete={onOpenChangeComplete}
                actionsRef={controller.actionsRef}
                {...controller.snapPointsProps}
              >
                {children}
              </Drawer>
            ) : (
              <Sheet
                open={controller.open}
                modal={resolvedModal}
                disablePointerDismissal={resolvedSheetDisablePointerDismissal}
                onOpenChange={controller.onOpenChange}
                onOpenChangeComplete={onOpenChangeComplete}
                actionsRef={controller.actionsRef}
              >
                {children}
              </Sheet>
            )}
          </ResponsiveOverlayProvider>
        </ResponsiveActionBarOpenContext>
      </ResponsiveActionBarConfigContext>
    </ResponsiveActionBarActionsContext>
  )
}

// ---------------------------------------------------------------------------
// ResponsiveActionBarContent
// ---------------------------------------------------------------------------

const ACTION_BAR_LEADING_TYPES: ReadonlyArray<unknown> = [
  ResponsiveActionBarTitle,
  ResponsiveActionBarDescription,
]

export interface ResponsiveActionBarContentProps extends Omit<
  ComponentProps<"div">,
  "className" | "ref"
> {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly className?: string | undefined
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
  children,
  ref,
  ...props
}: ResponsiveActionBarContentProps) {
  const isOpen = useResponsiveActionBarOpen()
  const config = useResponsiveActionBarConfig()
  const actions = useResponsiveActionBarActions()
  const barElementRef = useRef<HTMLDivElement | null>(null)
  const mergedContentRef = useMergedRefs<HTMLDivElement>(barElementRef, ref)
  const titleRegistry = useTitleRegistry()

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

  // Restore focus on `"bar"` dismissal when focus was inside the unmounted bar.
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
      const target = resolveFocusTarget(
        finalFocusPropRef.current,
        lastExternalFocusRef.current,
      )
      target?.focus({ preventScroll: true })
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

  // Scoped "bar" Escape listener on `window` ignoring `defaultPrevented`,
  // `isComposing`, open Overflow overlays, and external editable inputs.
  const handleEscapeKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.key !== "Escape" ||
      event.defaultPrevented ||
      event.isComposing ||
      actions.hasOpenOverflow() ||
      isExternalEditableElement(event.target, barElementRef.current)
    ) {
      return
    }
    actions.dismiss("escape-key", event)
  })

  useEffect(() => {
    if (!isOpen || config.surface !== "bar") {
      return
    }
    const listener = (event: KeyboardEvent) => {
      handleEscapeKeyDown(event)
    }
    window.addEventListener("keydown", listener)
    return () => {
      window.removeEventListener("keydown", listener)
    }
  }, [config.surface, isOpen])

  // Passive `visualViewport` DOM-ref writes for fixed bottom `"bar"` (zero
  // React re-renders, layout-effect initial sync, pinch-zoom `scale > 1.01` guard).
  useIsomorphicLayoutEffect(() => {
    const trackedNode = barElementRef.current
    const isTracked =
      isOpen &&
      config.surface === "bar" &&
      position === "fixed" &&
      anchor === "bottom"

    if (!isTracked) {
      trackedNode?.style.removeProperty("--action-bar-keyboard-inset")
      trackedNode?.removeAttribute("data-keyboard-open")
      return
    }

    const vv = window.visualViewport
    if (!vv) {
      return
    }

    const syncKeyboardInset = () => {
      const node = barElementRef.current
      if (node === null) {
        return
      }
      const inset = computeActionBarKeyboardInset(window.innerHeight, vv)
      if (inset > 0) {
        node.style.setProperty("--action-bar-keyboard-inset", `${inset}px`)
        node.setAttribute("data-keyboard-open", "")
      } else {
        node.style.setProperty("--action-bar-keyboard-inset", "0px")
        node.removeAttribute("data-keyboard-open")
      }
    }

    syncKeyboardInset()
    vv.addEventListener("resize", syncKeyboardInset, { passive: true })
    vv.addEventListener("scroll", syncKeyboardInset, { passive: true })

    return () => {
      vv.removeEventListener("resize", syncKeyboardInset)
      vv.removeEventListener("scroll", syncKeyboardInset)
      trackedNode?.style.removeProperty("--action-bar-keyboard-inset")
      trackedNode?.removeAttribute("data-keyboard-open")
    }
  }, [anchor, config.surface, isOpen, position])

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
        data-slot="responsive-action-bar-content"
        data-surface="bar"
        data-position={position}
        data-anchor={anchor}
        orientation={resolvedOrientation}
        disabled={config.disabled}
        loopFocus={config.loopFocus}
        className={cn(
          "z-40 flex items-center gap-1.5 rounded-xl border bg-popover px-2.5 py-1.5 text-sm text-popover-foreground shadow-lg outline-none",
          "data-[orientation=vertical]:flex-col data-[orientation=vertical]:items-stretch",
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

  const { leading, body } = partitionElementChildren(children, {
    leadingTypes: ACTION_BAR_LEADING_TYPES,
  })
  const hasTitle =
    titleRegistry.hasMountedTitle ||
    containsElementOfType(leading, ResponsiveActionBarTitle)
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
  const adaptedEdge: EdgeDirection =
    config.edge ?? (config.surface === "drawer" ? "bottom" : "right")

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
        config.surface === "sheet" && leading.length > 0 && "pt-0",
      )}
      {...toolbarAriaProps}
    >
      {body}
    </ToolbarPrimitive.Root>
  )

  if (config.surface === "drawer") {
    return (
      <ResponsiveActionBarTitleRegistryContext
        value={titleRegistry.registerTitle}
      >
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
          {...popupAriaProps}
          {...props}
        >
          {leading.length > 0 ? (
            <DrawerHeader className="p-0 pb-2">{leading}</DrawerHeader>
          ) : null}
          {innerToolbar}
        </ResponsiveDrawerContentShell>
      </ResponsiveActionBarTitleRegistryContext>
    )
  }

  return (
    <ResponsiveActionBarTitleRegistryContext
      value={titleRegistry.registerTitle}
    >
      <ResponsiveSheetContentShell
        ref={mergedContentRef}
        edge={adaptedEdge}
        modal={config.modal}
        showCloseButton={showCloseButton}
        closeIcon={CLOSE_ICON}
        open={isOpen}
        componentName="ResponsiveActionBar"
        warnMissingAccessibleName={false}
        innerDataSlot="responsive-action-bar-inner"
        initialFocus={resolvedInitialFocus}
        finalFocus={resolvedFinalFocus}
        className={className}
        {...popupAriaProps}
        {...props}
      >
        {leading.length > 0 ? (
          <SheetHeader>
            <div
              className={
                showCloseButton ? "flex flex-col gap-1.5 pe-8" : "contents"
              }
            >
              {leading}
            </div>
          </SheetHeader>
        ) : null}
        {innerToolbar}
      </ResponsiveSheetContentShell>
    </ResponsiveActionBarTitleRegistryContext>
  )
}

// ---------------------------------------------------------------------------
// Core Action Bar Parts
// ---------------------------------------------------------------------------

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
    VariantProps<typeof buttonVariants> {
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
      {children ?? CLOSE_ICON}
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
    VariantProps<typeof buttonVariants> {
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
    VariantProps<typeof buttonVariants> {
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
  ComponentProps<"h2">,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveActionBarTitle({
  id: idProp,
  ...props
}: ResponsiveActionBarTitleProps) {
  const config = useResponsiveActionBarConfig()
  const registerTitle = use(ResponsiveActionBarTitleRegistryContext)
  const generatedId = useId()
  const resolvedId = idProp ?? generatedId

  useIsomorphicLayoutEffect(() => {
    if (config.surface === "bar" || registerTitle === null) {
      return
    }
    return registerTitle(resolvedId)
  }, [config.surface, registerTitle, resolvedId])

  if (config.surface === "bar") {
    return null
  }
  const TitleComponent = config.surface === "drawer" ? DrawerTitle : SheetTitle
  return (
    <TitleComponent
      id={resolvedId}
      data-surface={config.surface}
      data-edge={config.edge}
      {...props}
    />
  )
}

export interface ResponsiveActionBarDescriptionProps extends Omit<
  ComponentProps<"p">,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveActionBarDescription(
  props: ResponsiveActionBarDescriptionProps,
) {
  const config = useResponsiveActionBarConfig()
  if (config.surface === "bar") {
    return null
  }
  const DescriptionComponent =
    config.surface === "drawer" ? DrawerDescription : SheetDescription
  return (
    <DescriptionComponent
      data-surface={config.surface}
      data-edge={config.edge}
      {...props}
    />
  )
}

// ---------------------------------------------------------------------------
// Split Overflow Contexts & Root
// ---------------------------------------------------------------------------

interface ResponsiveActionBarOverflowConfigValue {
  readonly surface: ResponsiveActionBarOverflowSurface
  readonly edge: EdgeDirection | undefined
  readonly modal: OverlayModalMode
  readonly disabled: boolean
  readonly loopFocus: boolean | undefined
}

interface ResponsiveActionBarOverflowActionsValue {
  readonly setTriggerElement: (element: HTMLElement | null) => void
  readonly resolveFinalFocus: (
    userFinalFocus?: ResponsiveOverlayFinalFocus,
  ) => ResponsiveOverlayFinalFocus
}

const ResponsiveActionBarOverflowOpenContext = createContext<boolean | null>(
  null,
)
const ResponsiveActionBarOverflowConfigContext =
  createContext<ResponsiveActionBarOverflowConfigValue | null>(null)
const ResponsiveActionBarOverflowActionsContext =
  createContext<ResponsiveActionBarOverflowActionsValue | null>(null)
const OverflowInsideHeaderContext = createContext<boolean>(false)

function useResponsiveActionBarOverflowOpen(): boolean {
  const open = use(ResponsiveActionBarOverflowOpenContext)
  if (open === null) {
    throw new Error(
      "ResponsiveActionBarOverflow parts must be used within <ResponsiveActionBarOverflow>.",
    )
  }
  return open
}

function useResponsiveActionBarOverflowConfig(): ResponsiveActionBarOverflowConfigValue {
  const config = use(ResponsiveActionBarOverflowConfigContext)
  if (config === null) {
    throw new Error(
      "ResponsiveActionBarOverflow parts must be used within <ResponsiveActionBarOverflow>.",
    )
  }
  return config
}

function useResponsiveActionBarOverflowActions(): ResponsiveActionBarOverflowActionsValue {
  const actions = use(ResponsiveActionBarOverflowActionsContext)
  if (actions === null) {
    throw new Error(
      "ResponsiveActionBarOverflow parts must be used within <ResponsiveActionBarOverflow>.",
    )
  }
  return actions
}

export interface ResponsiveActionBarOverflowProps<
  TBreakpoint extends string = Breakpoint,
> {
  readonly responsive?:
    ResponsiveInput<ResponsiveActionBarOverflowSurface, TBreakpoint> | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: ResponsiveActionBarOverflowChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly modal?:
    ResponsiveModalProp<ResponsiveActionBarOverflowSurface> | undefined
  readonly disabled?: boolean | undefined
  readonly loopFocus?: boolean | undefined
  readonly drawerProps?: ResponsiveActionBarOverflowDrawerProps | undefined
  readonly sheetProps?: ResponsiveActionBarOverflowSheetProps | undefined
  readonly children?: ReactNode | undefined
}

/**
 * Responsive Overflow menu for `ResponsiveActionBar` adapting across
 * `"dropdown"` (`DropdownMenu side="top" align="end"`), modal Drawer Action
 * Sheet, and modal Sheet Action Sheet (reusing Tier 1 `responsive-action-sheet`
 * with zero `Toolbar.*` parts inside portals).
 */
export function ResponsiveActionBarOverflow<
  TBreakpoint extends string = Breakpoint,
>({
  responsive,
  open,
  defaultOpen,
  onOpenChange,
  onOpenChangeComplete,
  modal,
  disabled = false,
  loopFocus,
  drawerProps,
  sheetProps,
  children,
}: ResponsiveActionBarOverflowProps<TBreakpoint>) {
  const overflowId = useId()
  const config = useResponsiveConfig()
  const actionBarConfig = useResponsiveActionBarConfig()
  const { setOverflowOpen } = useResponsiveActionBarActions()
  const drilldownController = useActionSheetDrilldownController()

  const effectiveResponsive = useMemo(
    () =>
      applyInheritedDrawerEdge(
        responsive,
        config.defaultResponsive,
        actionBarConfig.surface,
        actionBarConfig.edge,
      ),
    [
      actionBarConfig.edge,
      actionBarConfig.surface,
      config.defaultResponsive,
      responsive,
    ],
  )

  const normalizedDrawerSnapConfig = useMemo(
    () => normalizeActionBarDrawerSnapConfig(drawerProps),
    [drawerProps],
  )

  const controller = useResponsiveOverlayController<
    ResponsiveActionBarOverflowSurface,
    ResponsiveActionBarOverflowChangeEventDetails,
    unknown,
    TBreakpoint
  >({
    responsive: effectiveResponsive,
    nativeSurface: "dropdown",
    open,
    defaultOpen,
    onOpenChange,
    modal,
    defaultModal: true,
    drawerSnapPoints: normalizedDrawerSnapConfig,
    componentName: "ResponsiveActionBarOverflow",
  })

  const { resolved, onOpenChange: controllerOnOpenChange } = controller
  const { close: closeOverflow, setTriggerElement } =
    controller.contextValue.actions
  const { resolveFinalFocus } = controller.contextValue.meta
  const surface = resolved.surface
  const edge = "edge" in resolved ? resolved.edge : undefined
  const effectiveDisabled = disabled || actionBarConfig.disabled

  useIsomorphicLayoutEffect(() => {
    setOverflowOpen(overflowId, controller.open)
    return () => {
      setOverflowOpen(overflowId, false)
    }
  }, [controller.open, overflowId, setOverflowOpen])

  const prevOuterSurfaceRef = useRef<ResponsiveActionBarSurface>(
    actionBarConfig.surface,
  )
  const overflowOpenRef = useRef(controller.open)
  useIsomorphicLayoutEffect(() => {
    overflowOpenRef.current = controller.open
  }, [controller.open])

  useIsomorphicLayoutEffect(() => {
    if (prevOuterSurfaceRef.current !== actionBarConfig.surface) {
      prevOuterSurfaceRef.current = actionBarConfig.surface
      if (overflowOpenRef.current) {
        closeOverflow()
      }
      drilldownController.reset()
    }
  }, [actionBarConfig.surface, closeOverflow, drilldownController])

  useSafeDrilldownReset(drilldownController, surface)

  const handleDrawerOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: DrawerPrimitive.Root.ChangeEventDetails,
    ) => {
      if (effectiveDisabled && nextOpen) {
        eventDetails.cancel()
        return
      }
      controllerOnOpenChange(nextOpen, eventDetails)
    },
    [controllerOnOpenChange, effectiveDisabled],
  )

  const handleSheetOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: DialogPrimitive.Root.ChangeEventDetails,
    ) => {
      if (effectiveDisabled && nextOpen) {
        eventDetails.cancel()
        return
      }
      drilldownController.handleSheetOpenChange(
        nextOpen,
        eventDetails,
        controllerOnOpenChange,
      )
    },
    [controllerOnOpenChange, drilldownController, effectiveDisabled],
  )

  const overflowConfigValue = useMemo<ResponsiveActionBarOverflowConfigValue>(
    () => ({
      surface,
      edge,
      modal: controller.modal,
      disabled: effectiveDisabled,
      loopFocus,
    }),
    [controller.modal, edge, effectiveDisabled, loopFocus, surface],
  )

  const overflowActionsValue = useMemo<ResponsiveActionBarOverflowActionsValue>(
    () => ({ setTriggerElement, resolveFinalFocus }),
    [resolveFinalFocus, setTriggerElement],
  )

  return (
    <ResponsiveActionBarOverflowActionsContext value={overflowActionsValue}>
      <ResponsiveActionBarOverflowConfigContext value={overflowConfigValue}>
        <ResponsiveActionBarOverflowOpenContext value={controller.open}>
          <ResponsiveOverlayProvider value={controller.contextValue}>
            <ResponsiveMenuProvider
              surface={surface}
              edge={edge}
              open={controller.open}
              loopFocus={loopFocus}
              closeAll={closeOverflow}
              drilldownController={drilldownController}
            >
              {surface === "dropdown" ? (
                <DropdownMenu
                  open={controller.open}
                  modal={toBooleanModal(controller.modal)}
                  onOpenChange={controllerOnOpenChange}
                  onOpenChangeComplete={onOpenChangeComplete}
                  actionsRef={controller.actionsRef}
                  disabled={effectiveDisabled}
                  loopFocus={loopFocus}
                >
                  {children}
                </DropdownMenu>
              ) : surface === "drawer" ? (
                <Drawer
                  open={effectiveDisabled ? false : controller.open}
                  modal={controller.modal}
                  swipeDirection={resolved.swipeDirection}
                  showSwipeHandle={drawerProps?.showSwipeHandle}
                  disablePointerDismissal={drawerProps?.disablePointerDismissal}
                  onOpenChange={handleDrawerOpenChange}
                  onOpenChangeComplete={onOpenChangeComplete}
                  actionsRef={controller.actionsRef}
                  {...controller.snapPointsProps}
                >
                  {children}
                </Drawer>
              ) : (
                <Sheet
                  open={effectiveDisabled ? false : controller.open}
                  modal={controller.modal}
                  disablePointerDismissal={sheetProps?.disablePointerDismissal}
                  onOpenChange={handleSheetOpenChange}
                  onOpenChangeComplete={onOpenChangeComplete}
                  actionsRef={controller.actionsRef}
                >
                  {children}
                </Sheet>
              )}
            </ResponsiveMenuProvider>
          </ResponsiveOverlayProvider>
        </ResponsiveActionBarOverflowOpenContext>
      </ResponsiveActionBarOverflowConfigContext>
    </ResponsiveActionBarOverflowActionsContext>
  )
}

// ---------------------------------------------------------------------------
// Overflow Trigger & Content
// ---------------------------------------------------------------------------

export interface ResponsiveActionBarOverflowTriggerProps
  extends
    Omit<ToolbarPrimitive.Button.Props, "className" | "render" | "ref">,
    VariantProps<typeof buttonVariants> {
  readonly ref?: Ref<HTMLButtonElement> | undefined
  readonly className?: string | undefined
}

export function ResponsiveActionBarOverflowTrigger({
  className,
  variant = "ghost",
  size,
  disabled: disabledProp,
  focusableWhenDisabled = true,
  "aria-label": ariaLabel,
  children,
  ref,
  ...props
}: ResponsiveActionBarOverflowTriggerProps) {
  const actionBarConfig = useResponsiveActionBarConfig()
  const overflowConfig = useResponsiveActionBarOverflowConfig()
  const { setTriggerElement } = useResponsiveActionBarOverflowActions()
  const resolvedSize = size ?? (children === undefined ? "icon-sm" : "sm")
  const mergedTriggerRef = useMergedRefs<HTMLButtonElement>(
    setTriggerElement,
    ref,
  )

  return (
    <ToolbarPrimitive.Button
      ref={mergedTriggerRef}
      data-slot="responsive-action-bar-overflow-trigger"
      data-surface={overflowConfig.surface}
      data-edge={overflowConfig.edge}
      data-bar-surface={actionBarConfig.surface}
      disabled={Boolean(disabledProp) || overflowConfig.disabled}
      focusableWhenDisabled={focusableWhenDisabled}
      aria-label={
        ariaLabel ?? (children === undefined ? "More actions" : undefined)
      }
      className={cn(
        buttonVariants({ variant, size: resolvedSize }),
        OVERFLOW_TRIGGER_TOUCH_TARGET_CLASS,
        "data-disabled:opacity-50",
        className,
      )}
      render={
        overflowConfig.surface === "dropdown"
          ? DROPDOWN_TRIGGER_RENDER
          : overflowConfig.surface === "drawer"
            ? DRAWER_TRIGGER_RENDER
            : SHEET_TRIGGER_RENDER
      }
      {...props}
    >
      {children ?? MORE_HORIZONTAL_ICON}
    </ToolbarPrimitive.Button>
  )
}

export interface ResponsiveActionBarOverflowContentProps
  extends
    Omit<ComponentProps<"div">, "className" | "ref">,
    ResponsiveActionBarOverflowPositioningProps {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly className?: string | undefined
  readonly showCloseButton?: boolean | undefined
  readonly initialFocus?: DrawerPrimitive.Popup.Props["initialFocus"]
  readonly finalFocus?: ResponsiveOverlayFinalFocus
}

export function ResponsiveActionBarOverflowContent({
  side = "top",
  align = "end",
  sideOffset = 4,
  alignOffset = 0,
  showCloseButton = true,
  initialFocus,
  finalFocus,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  children,
  ref,
  ...props
}: ResponsiveActionBarOverflowContentProps) {
  const isOpen = useResponsiveActionBarOverflowOpen()
  const config = useResponsiveActionBarOverflowConfig()
  const { resolveFinalFocus } = useResponsiveActionBarOverflowActions()

  const applyDropdownInitialFocus = useEffectEvent(() => {
    if (
      initialFocus === undefined ||
      initialFocus === false ||
      initialFocus === true
    ) {
      return
    }
    const target =
      typeof initialFocus === "function"
        ? initialFocus("")
        : initialFocus !== null &&
            typeof initialFocus === "object" &&
            "current" in initialFocus
          ? initialFocus.current
          : null
    if (target instanceof HTMLElement && target.isConnected) {
      queueMicrotask(() => {
        if (target.isConnected) {
          target.focus({ preventScroll: true })
        }
      })
    }
  })

  useEffect(() => {
    if (config.surface === "dropdown" && isOpen) {
      applyDropdownInitialFocus()
    }
  }, [config.surface, isOpen])

  if (config.surface === "dropdown") {
    const dropdownAriaProps =
      ariaLabelledBy !== undefined
        ? { "aria-labelledby": ariaLabelledBy }
        : ariaLabel !== undefined
          ? { "aria-label": ariaLabel }
          : {}

    return (
      <DropdownMenuContent
        ref={ref}
        side={side}
        align={align}
        sideOffset={sideOffset}
        alignOffset={alignOffset}
        finalFocus={resolveFinalFocus(finalFocus)}
        data-surface="dropdown"
        className={cn("w-auto", className)}
        {...dropdownAriaProps}
        {...props}
      >
        {children}
      </DropdownMenuContent>
    )
  }

  return (
    <ActionSheetSurfaceContent
      ref={ref}
      surface={config.surface}
      edge={config.edge}
      open={isOpen}
      modal={config.modal}
      showCloseButton={showCloseButton}
      closeIcon={CLOSE_ICON}
      defaultAriaLabel="More actions"
      loopFocus={config.loopFocus}
      componentName="ResponsiveActionBarOverflow"
      innerDataSlot="responsive-action-bar-overflow-inner"
      bodyDataSlot="responsive-action-bar-overflow-body"
      initialFocus={initialFocus}
      finalFocus={finalFocus}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      className={className}
      {...props}
    >
      {children}
    </ActionSheetSurfaceContent>
  )
}

// ---------------------------------------------------------------------------
// Overflow Menu & Action Sheet Parts (Zero Toolbar.* Inside Portals)
// ---------------------------------------------------------------------------

export type ResponsiveActionBarOverflowGroupProps = ComponentProps<"div">

export function ResponsiveActionBarOverflowGroup(
  props: ResponsiveActionBarOverflowGroupProps,
) {
  const { surface } = useResponsiveActionBarOverflowConfig()
  return surface === "dropdown" ? (
    <DropdownMenuGroup data-surface="dropdown" {...props} />
  ) : (
    <ActionSheetGroup {...props} />
  )
}

export interface ResponsiveActionBarOverflowLabelProps extends ComponentProps<"div"> {
  readonly inset?: boolean | undefined
}

export function ResponsiveActionBarOverflowLabel(
  props: ResponsiveActionBarOverflowLabelProps,
) {
  const { surface } = useResponsiveActionBarOverflowConfig()
  return surface === "dropdown" ? (
    <DropdownMenuLabel data-surface="dropdown" {...props} />
  ) : (
    <ActionSheetLabel {...props} />
  )
}

export interface ResponsiveActionBarOverflowItemState {
  readonly disabled: boolean
}

export interface ResponsiveActionBarOverflowItemProps extends Omit<
  HTMLAttributes<HTMLElement>,
  "className" | "style" | "onClick"
> {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly inset?: boolean | undefined
  readonly variant?: "default" | "destructive" | undefined
  readonly disabled?: boolean | undefined
  readonly closeOnClick?: boolean | undefined
  readonly label?: string | undefined
  readonly nativeButton?: boolean | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
  readonly className?: string | undefined
  readonly style?: CSSProperties | undefined
  readonly render?:
    | ReactElement
    | ((
        props: HTMLAttributes<HTMLElement>,
        state: ResponsiveActionBarOverflowItemState,
      ) => ReactElement)
    | undefined
}

export function ResponsiveActionBarOverflowItem({
  variant = "default",
  label,
  nativeButton,
  ref,
  ...props
}: ResponsiveActionBarOverflowItemProps) {
  const { surface } = useResponsiveActionBarOverflowConfig()
  const mergedRef = useMergedRefs(ref)
  const elementRef = ref !== undefined ? mergedRef : undefined

  return surface === "dropdown" ? (
    <DropdownMenuItem
      ref={elementRef}
      data-surface="dropdown"
      variant={variant}
      label={label}
      nativeButton={nativeButton}
      {...props}
    />
  ) : (
    <ActionSheetItem ref={elementRef} variant={variant} {...props} />
  )
}

export interface ResponsiveActionBarOverflowCheckboxItemProps extends Omit<
  HTMLAttributes<HTMLElement>,
  "onClick"
> {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly checked?: boolean | undefined
  readonly defaultChecked?: boolean | undefined
  readonly onCheckedChange?:
    | ((
        checked: boolean,
        eventDetails?:
          | MenuPrimitive.CheckboxItem.ChangeEventDetails
          | MouseEvent<HTMLButtonElement>,
      ) => void)
    | undefined
  readonly closeOnClick?: boolean | undefined
  readonly inset?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly label?: string | undefined
  readonly nativeButton?: boolean | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
}

export function ResponsiveActionBarOverflowCheckboxItem({
  label,
  nativeButton,
  ref,
  ...props
}: ResponsiveActionBarOverflowCheckboxItemProps) {
  const { surface } = useResponsiveActionBarOverflowConfig()
  const mergedRef = useMergedRefs(ref)
  const elementRef = ref !== undefined ? mergedRef : undefined

  return surface === "dropdown" ? (
    <DropdownMenuCheckboxItem
      ref={elementRef}
      data-surface="dropdown"
      label={label}
      nativeButton={nativeButton}
      {...props}
    />
  ) : (
    <ActionSheetCheckboxItem ref={elementRef} {...props} />
  )
}

export interface ResponsiveActionBarOverflowRadioGroupProps extends ComponentProps<"div"> {
  readonly value?: string | undefined
  readonly defaultValue?: string | undefined
  readonly onValueChange?:
    | ((
        value: string,
        eventDetails?:
          | MenuPrimitive.RadioGroup.ChangeEventDetails
          | MouseEvent<HTMLButtonElement>,
      ) => void)
    | undefined
  readonly disabled?: boolean | undefined
}

export function ResponsiveActionBarOverflowRadioGroup({
  onValueChange,
  ...props
}: ResponsiveActionBarOverflowRadioGroupProps) {
  const { surface } = useResponsiveActionBarOverflowConfig()

  if (surface === "dropdown") {
    return (
      <DropdownMenuRadioGroup
        data-surface="dropdown"
        onValueChange={
          onValueChange
            ? (nextValue, eventDetails) => {
                if (typeof nextValue === "string") {
                  onValueChange(nextValue, eventDetails)
                }
              }
            : undefined
        }
        {...props}
      />
    )
  }

  return <ActionSheetRadioGroup onValueChange={onValueChange} {...props} />
}

export interface ResponsiveActionBarOverflowRadioItemProps extends Omit<
  HTMLAttributes<HTMLElement>,
  "onClick"
> {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly value: string
  readonly closeOnClick?: boolean | undefined
  readonly inset?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly label?: string | undefined
  readonly nativeButton?: boolean | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
}

export function ResponsiveActionBarOverflowRadioItem({
  label,
  nativeButton,
  ref,
  ...props
}: ResponsiveActionBarOverflowRadioItemProps) {
  const { surface } = useResponsiveActionBarOverflowConfig()
  const mergedRef = useMergedRefs(ref)
  const elementRef = ref !== undefined ? mergedRef : undefined

  return surface === "dropdown" ? (
    <DropdownMenuRadioItem
      ref={elementRef}
      data-surface="dropdown"
      label={label}
      nativeButton={nativeButton}
      {...props}
    />
  ) : (
    <ActionSheetRadioItem ref={elementRef} {...props} />
  )
}

export interface ResponsiveActionBarOverflowSeparatorProps extends Omit<
  ComponentProps<"div">,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveActionBarOverflowSeparator(
  props: ResponsiveActionBarOverflowSeparatorProps,
) {
  const { surface } = useResponsiveActionBarOverflowConfig()
  return surface === "dropdown" ? (
    <DropdownMenuSeparator data-surface="dropdown" {...props} />
  ) : (
    <ActionSheetSeparator {...props} />
  )
}

export type ResponsiveActionBarOverflowShortcutProps = ComponentProps<"span">

export function ResponsiveActionBarOverflowShortcut({
  className,
  ...props
}: ResponsiveActionBarOverflowShortcutProps) {
  const { surface } = useResponsiveActionBarOverflowConfig()
  return surface === "dropdown" ? (
    <DropdownMenuShortcut
      data-surface="dropdown"
      className={cn("[@media(any-hover:none)]:hidden", className)}
      {...props}
    />
  ) : (
    <ActionSheetShortcut className={className} {...props} />
  )
}

export interface ResponsiveActionBarOverflowSubProps {
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly loopFocus?: boolean | undefined
  readonly onOpenChange?: ((open: boolean) => void) | undefined
  readonly title?: ReactNode | undefined
  readonly children: ReactNode
}

export function ResponsiveActionBarOverflowSub({
  onOpenChange,
  title,
  ...props
}: ResponsiveActionBarOverflowSubProps) {
  const { surface } = useResponsiveActionBarOverflowConfig()
  return surface === "dropdown" ? (
    <DropdownMenuSub
      onOpenChange={
        onOpenChange ? (nextOpen) => onOpenChange(nextOpen) : undefined
      }
      {...props}
    />
  ) : (
    <ActionSheetSub onOpenChange={onOpenChange} title={title} {...props} />
  )
}

export interface ResponsiveActionBarOverflowSubTriggerProps extends Omit<
  HTMLAttributes<HTMLElement>,
  "onClick"
> {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly inset?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
}

export function ResponsiveActionBarOverflowSubTrigger({
  ref,
  ...props
}: ResponsiveActionBarOverflowSubTriggerProps) {
  const { surface } = useResponsiveActionBarOverflowConfig()
  const mergedRef = useMergedRefs(ref)
  const elementRef = ref !== undefined ? mergedRef : undefined

  return surface === "dropdown" ? (
    <DropdownMenuSubTrigger
      ref={elementRef}
      data-surface="dropdown"
      {...props}
    />
  ) : (
    <ActionSheetSubTrigger ref={elementRef} {...props} />
  )
}

export interface ResponsiveActionBarOverflowSubContentProps
  extends
    Omit<ComponentProps<"div">, "className" | "title">,
    ResponsiveActionBarOverflowPositioningProps {
  readonly className?: string | undefined
  readonly title?: ReactNode | undefined
  readonly backLabel?: string | undefined
  readonly loopFocus?: boolean | undefined
  readonly finalFocus?: ResponsiveOverlayFinalFocus | undefined
}

export function ResponsiveActionBarOverflowSubContent({
  align,
  alignOffset,
  side,
  sideOffset,
  title,
  backLabel,
  loopFocus,
  finalFocus,
  ...props
}: ResponsiveActionBarOverflowSubContentProps) {
  const { surface } = useResponsiveActionBarOverflowConfig()
  return surface === "dropdown" ? (
    <DropdownMenuSubContent
      align={align}
      alignOffset={alignOffset}
      side={side}
      sideOffset={sideOffset}
      data-surface="dropdown"
      {...props}
    />
  ) : (
    <ActionSheetSubContent
      title={title}
      backLabel={backLabel}
      loopFocus={loopFocus}
      finalFocus={finalFocus}
      {...props}
    />
  )
}

export type ResponsiveActionBarOverflowHeaderProps = Omit<
  ActionSheetHeaderProps,
  "surface" | "edge"
>

export function ResponsiveActionBarOverflowHeader({
  children,
  ...props
}: ResponsiveActionBarOverflowHeaderProps) {
  const { surface, edge } = useResponsiveActionBarOverflowConfig()
  if (surface === "dropdown") {
    return null
  }
  return (
    <OverflowInsideHeaderContext value={true}>
      <ActionSheetHeader surface={surface} edge={edge} {...props}>
        <div
          className={
            surface === "sheet" ? "flex flex-col gap-1.5 pe-8" : "contents"
          }
        >
          {children}
        </div>
      </ActionSheetHeader>
    </OverflowInsideHeaderContext>
  )
}

export type ResponsiveActionBarOverflowTitleProps = Omit<
  ActionSheetTitleProps,
  "surface" | "edge"
>

export function ResponsiveActionBarOverflowTitle(
  props: ResponsiveActionBarOverflowTitleProps,
) {
  const { surface, edge } = useResponsiveActionBarOverflowConfig()
  const insideHeader = use(OverflowInsideHeaderContext)
  if (surface === "dropdown") {
    return null
  }
  const titleNode = (
    <ActionSheetTitle surface={surface} edge={edge} {...props} />
  )
  if (insideHeader) {
    return titleNode
  }
  return (
    <ActionSheetHeader surface={surface} edge={edge}>
      <div
        className={
          surface === "sheet" ? "flex flex-col gap-1.5 pe-8" : "contents"
        }
      >
        {titleNode}
      </div>
    </ActionSheetHeader>
  )
}

export type ResponsiveActionBarOverflowDescriptionProps = Omit<
  ActionSheetDescriptionProps,
  "surface" | "edge"
>

export function ResponsiveActionBarOverflowDescription(
  props: ResponsiveActionBarOverflowDescriptionProps,
) {
  const { surface, edge } = useResponsiveActionBarOverflowConfig()
  return surface === "dropdown" ? null : (
    <ActionSheetDescription surface={surface} edge={edge} {...props} />
  )
}

export type ResponsiveActionBarOverflowFooterProps = Omit<
  ActionSheetFooterProps,
  "surface" | "edge"
>

export function ResponsiveActionBarOverflowFooter(
  props: ResponsiveActionBarOverflowFooterProps,
) {
  const { surface, edge } = useResponsiveActionBarOverflowConfig()
  return surface === "dropdown" ? null : (
    <ActionSheetFooter surface={surface} edge={edge} {...props} />
  )
}

export type ResponsiveActionBarOverflowCloseProps = Omit<
  ActionSheetCloseProps,
  "surface" | "edge"
>

export function ResponsiveActionBarOverflowClose(
  props: ResponsiveActionBarOverflowCloseProps,
) {
  const { surface, edge } = useResponsiveActionBarOverflowConfig()
  return <ActionSheetClose surface={surface} edge={edge} {...props} />
}
