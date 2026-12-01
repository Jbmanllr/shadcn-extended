"use client"

import {
  Fragment,
  createContext,
  isValidElement,
  use,
  useCallback,
  useEffect,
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
} from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { Menu as MenuPrimitive } from "@base-ui/react/menu"
import { Toolbar as ToolbarPrimitive } from "@base-ui/react/toolbar"
import { useRender } from "@base-ui/react/use-render"
import type { VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { MoreHorizontalIcon, XIcon } from "lucide-react"

import { badgeVariants } from "@/components/ui/badge"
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
import {
  ActionSheetCheckboxItem,
  ActionSheetDrilldownProvider,
  ActionSheetGroup,
  ActionSheetItem,
  ActionSheetLabel,
  ActionSheetList,
  ActionSheetRadioGroup,
  ActionSheetRadioItem,
  ActionSheetSeparator,
  ActionSheetShortcut,
  ActionSheetSub,
  ActionSheetSubContent,
  ActionSheetSubTrigger,
  ResponsiveMenuProvider,
  useActionSheetDrilldownController,
  type ActionSheetItemState,
} from "@/components/ui/responsive-action-sheet"
import {
  RESPONSIVE_OVERLAY_INNER_CLASS,
  ResponsiveDrawerContentShell,
  ResponsiveNonModalSheetContent,
  ResponsiveOverlayBody,
  ResponsiveOverlayProvider,
  useIsomorphicLayoutEffect,
  useResponsiveOverlayController,
  type DrawerSnapPointsConfig,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayFinalFocus,
} from "@/components/ui/responsive-overlay"
import { useResponsiveConfig } from "@/components/ui/responsive-provider"
import {
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import {
  toSheetSide,
  type Breakpoint,
  type DefaultResponsiveInput,
  type EdgeDirection,
  type OverlayModalMode,
  type ResponsiveInput,
  type ResponsiveModalProp,
  type ResponsiveSurfaceMap,
  type SurfaceEntry,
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

export interface ResponsiveActionBarDrawerProps extends DrawerSnapPointsConfig {
  readonly showSwipeHandle?: boolean | undefined
  readonly disablePointerDismissal?: boolean | undefined
}

export interface ResponsiveActionBarSheetProps {
  readonly disablePointerDismissal?: boolean | undefined
  readonly showCloseButton?: boolean | undefined
}

export interface ResponsiveActionBarOverflowDrawerProps extends DrawerSnapPointsConfig {
  readonly showSwipeHandle?: boolean | undefined
  readonly disablePointerDismissal?: boolean | undefined
}

export interface ResponsiveActionBarOverflowSheetProps {
  readonly disablePointerDismissal?: boolean | undefined
  readonly showCloseButton?: boolean | undefined
}

export type ResponsiveActionBarOverflowPositioningProps = Pick<
  MenuPrimitive.Positioner.Props,
  "align" | "alignOffset" | "side" | "sideOffset"
>

const DEFAULT_ACTION_BAR_RESPONSIVE: Readonly<
  ResponsiveSurfaceMap<ResponsiveActionBarSurface, string>
> = Object.freeze({ base: "bar" })

const DEFAULT_ACTION_BAR_MODAL: Readonly<
  Record<ResponsiveActionBarSurface, OverlayModalMode>
> = Object.freeze({
  bar: false,
  drawer: false,
  sheet: false,
})

function createActionBarChangeEventDetails(
  reason: ResponsiveActionBarDismissReason,
  nativeEvent?: Event,
): ResponsiveActionBarBarChangeEventDetails {
  let canceled = false
  let propagationAllowed = false
  return {
    reason,
    event: nativeEvent ?? new Event("close"),
    cancel() {
      canceled = true
    },
    allowPropagation() {
      propagationAllowed = true
    },
    get isCanceled() {
      return canceled
    },
    get isPropagationAllowed() {
      return propagationAllowed
    },
  }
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
    target instanceof HTMLSelectElement
  ) {
    return true
  }
  if (target instanceof HTMLElement && target.isContentEditable) {
    return true
  }
  return (
    target.closest('[contenteditable]:not([contenteditable="false"])') !== null
  )
}

function resolveDropdownMenuModal(modal: OverlayModalMode): boolean {
  return modal !== false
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

  const source = responsive ?? defaultResponsive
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
  > = {}
  const sourceRecord = source as Readonly<
    Record<string, SurfaceEntry<ResponsiveActionBarOverflowSurface> | undefined>
  >

  if (sourceRecord.base === undefined) {
    nextMap.base = { surface: "drawer", edge: outerEdge }
  }

  for (const [tier, entry] of Object.entries(sourceRecord)) {
    if (entry === undefined) {
      continue
    }
    if (entry === "drawer") {
      nextMap[tier] = { surface: "drawer", edge: outerEdge }
    } else if (
      typeof entry === "object" &&
      entry.surface === "drawer" &&
      entry.edge === undefined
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
// ResponsiveActionBar Context
// ---------------------------------------------------------------------------

interface ResponsiveActionBarContextValue {
  readonly state: {
    readonly open: boolean
    readonly surface: ResponsiveActionBarSurface
    readonly edge: EdgeDirection | undefined
    readonly modal: OverlayModalMode
    readonly disabled: boolean
    readonly orientation: ToolbarPrimitive.Root.Orientation | undefined
    readonly loopFocus: boolean
    readonly showSheetCloseButton: boolean
  }
  readonly actions: {
    readonly dismiss: (
      reason: ResponsiveActionBarDismissReason,
      nativeEvent?: Event,
    ) => boolean
    readonly setOverflowOpen: (overflowId: string, open: boolean) => void
    readonly hasOpenOverflow: () => boolean
  }
}

const ResponsiveActionBarContext =
  createContext<ResponsiveActionBarContextValue | null>(null)

function useResponsiveActionBarContext(): ResponsiveActionBarContextValue {
  const context = use(ResponsiveActionBarContext)
  if (context === null) {
    throw new Error(
      "ResponsiveActionBar parts must be used within <ResponsiveActionBar>.",
    )
  }
  return context
}

const ResponsiveActionBarTitleRegistryContext = createContext<
  (() => () => void) | null
>(null)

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

  const normalizedDrawerSnapConfig = useMemo<
    DrawerSnapPointsConfig | undefined
  >(() => {
    if (drawerProps === undefined) {
      return undefined
    }
    if (
      drawerProps.snapPoints !== undefined &&
      drawerProps.snapPoints.length > 0
    ) {
      return {
        ...drawerProps,
        snapToSequentialPoints: drawerProps.snapToSequentialPoints ?? true,
      }
    }
    return drawerProps
  }, [drawerProps])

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
    componentName: "ResponsiveActionBar",
  })

  const { resolved, onOpenChange: controllerOnOpenChange } = controller
  const surface = resolved.surface
  const edge = "edge" in resolved ? resolved.edge : undefined
  const resolvedModal = surface === "bar" ? false : controller.modal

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
      const details = createActionBarChangeEventDetails(reason, nativeEvent)
      controllerOnOpenChange(false, details)
      return !details.isCanceled
    },
    [controllerOnOpenChange],
  )

  const prevBarOpenRef = useRef(controller.open)
  useEffect(() => {
    if (surface !== "bar") {
      prevBarOpenRef.current = controller.open
      return
    }
    if (prevBarOpenRef.current !== controller.open) {
      prevBarOpenRef.current = controller.open
      onOpenChangeComplete?.(controller.open)
    }
  }, [controller.open, onOpenChangeComplete, surface])

  const showSheetCloseButton = sheetProps?.showCloseButton ?? false

  const contextValue = useMemo<ResponsiveActionBarContextValue>(
    () => ({
      state: {
        open: controller.open,
        surface,
        edge,
        modal: resolvedModal,
        disabled,
        orientation,
        loopFocus,
        showSheetCloseButton,
      },
      actions: {
        dismiss,
        setOverflowOpen,
        hasOpenOverflow,
      },
    }),
    [
      controller.open,
      disabled,
      dismiss,
      edge,
      hasOpenOverflow,
      loopFocus,
      orientation,
      resolvedModal,
      setOverflowOpen,
      showSheetCloseButton,
      surface,
    ],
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
    <ResponsiveActionBarContext value={contextValue}>
      <ResponsiveOverlayProvider value={controller.contextValue}>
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
    </ResponsiveActionBarContext>
  )
}

// ---------------------------------------------------------------------------
// ResponsiveActionBarContent
// ---------------------------------------------------------------------------

interface PartitionedActionBarChildren {
  readonly leading: ReactNode[]
  readonly body: ReactNode[]
}

function collectActionBarChildren(
  node: ReactNode,
  buckets: PartitionedActionBarChildren,
): void {
  if (node === null || node === undefined || typeof node === "boolean") {
    return
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      collectActionBarChildren(item, buckets)
    }
    return
  }
  if (isValidElement(node)) {
    if (node.type === Fragment) {
      collectActionBarChildren(
        (node.props as { readonly children?: ReactNode }).children,
        buckets,
      )
      return
    }
    if (
      node.type === ResponsiveActionBarTitle ||
      node.type === ResponsiveActionBarDescription
    ) {
      buckets.leading.push(node)
      return
    }
  }
  buckets.body.push(node)
}

function partitionActionBarChildren(
  children: ReactNode,
): PartitionedActionBarChildren {
  const buckets: PartitionedActionBarChildren = {
    leading: [],
    body: [],
  }
  collectActionBarChildren(children, buckets)
  return buckets
}

function containsActionBarTitle(node: ReactNode): boolean {
  if (node === null || node === undefined || typeof node === "boolean") {
    return false
  }
  if (Array.isArray(node)) {
    return node.some((item) => containsActionBarTitle(item))
  }
  if (isValidElement(node)) {
    if (node.type === ResponsiveActionBarTitle) {
      return true
    }
    if (node.type === Fragment) {
      return containsActionBarTitle(
        (node.props as { readonly children?: ReactNode }).children,
      )
    }
  }
  return false
}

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
 *   with passive `visualViewport` keyboard inset tracking and scoped `Escape`.
 * - `"drawer"`: wraps host `DrawerContent` in `ResponsiveDrawerContentShell`
 *   (unconditional `VirtualKeyboardProvider`, direct `DrawerContent` snap-point
 *   padding) + inner `<Toolbar.Root>`.
 * - `"sheet"`: reuses Tier 1 `ResponsiveNonModalSheetContent` (zero backdrop
 *   when non-modal; unmodified host `SheetContent` when modal) + `<Toolbar.Root>`.
 */
export function ResponsiveActionBarContent({
  position = "fixed",
  anchor = "bottom",
  orientation: orientationProp,
  showCloseButton: showCloseButtonProp,
  initialFocus: initialFocusProp,
  finalFocus: finalFocusProp,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  children,
  ref,
  ...props
}: ResponsiveActionBarContentProps) {
  const { state, actions } = useResponsiveActionBarContext()
  const barElementRef = useRef<HTMLDivElement | null>(null)
  const [mountedTitleCount, setMountedTitleCount] = useState(0)

  const registerTitle = useCallback(() => {
    setMountedTitleCount((count) => count + 1)
    return () => {
      setMountedTitleCount((count) => Math.max(0, count - 1))
    }
  }, [])

  const assignBarRef = useCallback(
    (node: HTMLDivElement | null) => {
      barElementRef.current = node
      if (ref == null) {
        return
      }
      if (typeof ref === "function") {
        ref(node)
      } else {
        ref.current = node
      }
    },
    [ref],
  )

  // Scoped "bar" Escape listener on `window` (runs after Base UI document
  // bubble-phase `useDismiss` handlers) ignoring `defaultPrevented`,
  // `isComposing`, open Overflow overlays, and external editable inputs.
  useEffect(() => {
    if (!state.open || state.surface !== "bar") {
      return
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") {
        return
      }
      if (event.defaultPrevented || event.isComposing) {
        return
      }
      if (actions.hasOpenOverflow()) {
        return
      }
      if (isExternalEditableElement(event.target, barElementRef.current)) {
        return
      }
      actions.dismiss("escape-key", event)
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => {
      window.removeEventListener("keydown", handleKeyDown)
    }
  }, [actions, state.open, state.surface])

  // Passive `visualViewport` DOM-ref writes for fixed bottom `"bar"` (zero
  // React re-renders during virtual keyboard animations).
  useEffect(() => {
    const isTracked =
      state.open &&
      state.surface === "bar" &&
      position === "fixed" &&
      anchor === "bottom"

    if (!isTracked) {
      const node = barElementRef.current
      if (node !== null) {
        node.style.removeProperty("--action-bar-keyboard-inset")
        node.removeAttribute("data-keyboard-open")
      }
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
      const rawInset = Math.round(
        window.innerHeight - vv.height - (vv.offsetTop ?? 0),
      )
      const inset = Math.max(0, rawInset)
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
      const node = barElementRef.current
      if (node !== null) {
        node.style.removeProperty("--action-bar-keyboard-inset")
        node.removeAttribute("data-keyboard-open")
      }
    }
  }, [anchor, position, state.open, state.surface])

  const defaultOrientation: ToolbarPrimitive.Root.Orientation =
    state.surface === "bar" ||
    state.edge === "bottom" ||
    state.edge === "top" ||
    state.edge === undefined
      ? "horizontal"
      : "vertical"
  const resolvedOrientation =
    orientationProp ?? state.orientation ?? defaultOrientation

  if (state.surface === "bar") {
    if (!state.open) {
      return null
    }

    const barAriaProps = {
      ...(ariaLabel !== undefined
        ? { "aria-label": ariaLabel }
        : ariaLabelledBy === undefined
          ? { "aria-label": "Selection actions" }
          : {}),
      ...(ariaLabelledBy !== undefined
        ? { "aria-labelledby": ariaLabelledBy }
        : {}),
    }

    return (
      <ToolbarPrimitive.Root
        ref={assignBarRef}
        data-slot="responsive-action-bar-content"
        data-surface="bar"
        data-position={position}
        data-anchor={anchor}
        orientation={resolvedOrientation}
        disabled={state.disabled}
        loopFocus={state.loopFocus}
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

  const { leading, body } = partitionActionBarChildren(children)
  const hasTitle = mountedTitleCount > 0 || containsActionBarTitle(leading)
  const resolvedPopupAriaLabel =
    ariaLabel !== undefined
      ? ariaLabel
      : ariaLabelledBy === undefined && !hasTitle
        ? "Selection actions"
        : undefined
  const popupAriaProps = {
    ...(resolvedPopupAriaLabel !== undefined
      ? { "aria-label": resolvedPopupAriaLabel }
      : {}),
    ...(ariaLabelledBy !== undefined
      ? { "aria-labelledby": ariaLabelledBy }
      : {}),
  }
  const toolbarAriaProps = {
    ...(ariaLabelledBy !== undefined
      ? { "aria-labelledby": ariaLabelledBy }
      : { "aria-label": ariaLabel ?? "Selection actions" }),
    ...(ariaLabel !== undefined && ariaLabelledBy !== undefined
      ? { "aria-label": ariaLabel }
      : {}),
  }

  const resolvedInitialFocus =
    initialFocusProp ?? (state.modal === false ? false : undefined)
  const resolvedFinalFocus =
    finalFocusProp ?? (state.modal === false ? false : undefined)

  if (state.surface === "drawer") {
    const edge: EdgeDirection = state.edge ?? "bottom"
    return (
      <ResponsiveActionBarTitleRegistryContext value={registerTitle}>
        <ResponsiveDrawerContentShell
          ref={ref}
          edge={edge}
          open={state.open}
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
          <ToolbarPrimitive.Root
            data-slot="responsive-action-bar-toolbar"
            data-surface="drawer"
            data-edge={edge}
            orientation={resolvedOrientation}
            disabled={state.disabled}
            loopFocus={state.loopFocus}
            className="flex flex-wrap items-center gap-1.5 outline-none data-[orientation=vertical]:flex-col data-[orientation=vertical]:flex-nowrap data-[orientation=vertical]:items-stretch"
            {...toolbarAriaProps}
          >
            {body}
          </ToolbarPrimitive.Root>
        </ResponsiveDrawerContentShell>
      </ResponsiveActionBarTitleRegistryContext>
    )
  }

  const edge: EdgeDirection = state.edge ?? "right"
  const resolvedShowCloseButton =
    showCloseButtonProp ?? state.showSheetCloseButton

  return (
    <ResponsiveActionBarTitleRegistryContext value={registerTitle}>
      <ResponsiveNonModalSheetContent
        ref={ref}
        side={toSheetSide(edge)}
        modal={state.modal}
        showCloseButton={resolvedShowCloseButton}
        open={state.open}
        componentName="ResponsiveActionBar"
        warnMissingAccessibleName={false}
        data-surface="sheet"
        data-edge={edge}
        initialFocus={resolvedInitialFocus}
        finalFocus={resolvedFinalFocus}
        className={className}
        {...popupAriaProps}
        {...props}
      >
        <div
          data-slot="responsive-action-bar-inner"
          data-edge={edge}
          className={cn(
            RESPONSIVE_OVERLAY_INNER_CLASS,
            "p-3 data-[edge=bottom]:pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]",
          )}
        >
          {leading.length > 0 ? (
            <SheetHeader className="p-0 pb-2">{leading}</SheetHeader>
          ) : null}
          <ToolbarPrimitive.Root
            data-slot="responsive-action-bar-toolbar"
            data-surface="sheet"
            data-edge={edge}
            orientation={resolvedOrientation}
            disabled={state.disabled}
            loopFocus={state.loopFocus}
            className="flex flex-wrap items-center gap-1.5 outline-none data-[orientation=vertical]:flex-col data-[orientation=vertical]:flex-nowrap data-[orientation=vertical]:items-stretch"
            {...toolbarAriaProps}
          >
            {body}
          </ToolbarPrimitive.Root>
        </div>
      </ResponsiveNonModalSheetContent>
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

export interface ResponsiveActionBarCountProps
  extends
    Omit<useRender.ComponentProps<"span">, "className">,
    VariantProps<typeof badgeVariants> {
  readonly className?: string | undefined
}

export function ResponsiveActionBarCount({
  className,
  variant = "secondary",
  render,
  ref,
  ...props
}: ResponsiveActionBarCountProps) {
  return useRender({
    defaultTagName: "span",
    render,
    ref,
    props: {
      role: "status",
      "aria-live": "polite",
      "aria-atomic": "true",
      "data-slot": "responsive-action-bar-count",
      className: cn(badgeVariants({ variant }), "tabular-nums", className),
      ...props,
    },
  })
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
  const { state, actions } = useResponsiveActionBarContext()
  const resolvedSize = size ?? (children === undefined ? "icon-sm" : "sm")
  const resolvedAriaLabel =
    ariaLabel ?? (children === undefined ? "Clear selection" : undefined)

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
      data-surface={state.surface}
      focusableWhenDisabled={focusableWhenDisabled}
      aria-label={resolvedAriaLabel}
      className={cn(
        buttonVariants({ variant, size: resolvedSize }),
        "pointer-coarse:min-h-11 pointer-coarse:min-w-11 data-[surface=drawer]:min-h-11 data-[surface=sheet]:min-h-11 data-disabled:opacity-50",
        className,
      )}
      onClick={handleClick}
      {...props}
    >
      {children ?? <XIcon aria-hidden="true" />}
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
 * `focusableWhenDisabled = true` and forwarding React 19 `ref` + `render` so
 * popup triggers compose inside `render` and tooltip triggers invert around it.
 */
export function ResponsiveActionBarAction({
  className,
  variant = "ghost",
  size = "sm",
  focusableWhenDisabled = true,
  ...props
}: ResponsiveActionBarActionProps) {
  const { state } = useResponsiveActionBarContext()

  return (
    <ToolbarPrimitive.Button
      data-slot="responsive-action-bar-action"
      data-surface={state.surface}
      focusableWhenDisabled={focusableWhenDisabled}
      className={cn(
        buttonVariants({ variant, size }),
        "pointer-coarse:min-h-11 data-[surface=drawer]:min-h-11 data-[surface=sheet]:min-h-11 data-disabled:opacity-50",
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
  const { state } = useResponsiveActionBarContext()

  return (
    <ToolbarPrimitive.Link
      data-slot="responsive-action-bar-link"
      data-surface={state.surface}
      className={cn(
        buttonVariants({ variant, size }),
        "pointer-coarse:min-h-11 data-[surface=drawer]:min-h-11 data-[surface=sheet]:min-h-11",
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
  ...props
}: ResponsiveActionBarInputProps) {
  const { state } = useResponsiveActionBarContext()

  return (
    <ToolbarPrimitive.Input
      data-slot="responsive-action-bar-input"
      data-surface={state.surface}
      focusableWhenDisabled={focusableWhenDisabled}
      className={cn(
        "h-8 rounded-md border border-input bg-background px-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:min-h-11 data-[surface=drawer]:min-h-11 data-[surface=sheet]:min-h-11 data-disabled:opacity-50",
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
  className,
  ...props
}: ResponsiveActionBarTitleProps) {
  const { state } = useResponsiveActionBarContext()
  const registerTitle = use(ResponsiveActionBarTitleRegistryContext)

  useIsomorphicLayoutEffect(() => {
    if (state.surface === "bar" || registerTitle === null) {
      return
    }
    return registerTitle()
  }, [registerTitle, state.surface])

  if (state.surface === "bar") {
    return null
  }

  if (state.surface === "drawer") {
    return (
      <DrawerTitle
        data-surface="drawer"
        data-edge={state.edge}
        className={className}
        {...props}
      />
    )
  }

  return (
    <SheetTitle
      data-surface="sheet"
      data-edge={state.edge}
      className={className}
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

export function ResponsiveActionBarDescription({
  className,
  ...props
}: ResponsiveActionBarDescriptionProps) {
  const { state } = useResponsiveActionBarContext()

  if (state.surface === "bar") {
    return null
  }

  if (state.surface === "drawer") {
    return (
      <DrawerDescription
        data-surface="drawer"
        data-edge={state.edge}
        className={className}
        {...props}
      />
    )
  }

  return (
    <SheetDescription
      data-surface="sheet"
      data-edge={state.edge}
      className={className}
      {...props}
    />
  )
}

// ---------------------------------------------------------------------------
// Overflow Context & Root
// ---------------------------------------------------------------------------

interface ResponsiveActionBarOverflowContextValue {
  readonly state: {
    readonly surface: ResponsiveActionBarOverflowSurface
    readonly edge: EdgeDirection | undefined
    readonly open: boolean
    readonly modal: OverlayModalMode
    readonly showSheetCloseButton: boolean
  }
  readonly actions: {
    readonly setTriggerElement: (element: HTMLElement | null) => void
  }
  readonly meta: {
    readonly resolveFinalFocus: (
      userFinalFocus?: ResponsiveOverlayFinalFocus,
    ) => ResponsiveOverlayFinalFocus
  }
}

const ResponsiveActionBarOverflowContext =
  createContext<ResponsiveActionBarOverflowContextValue | null>(null)

function useResponsiveActionBarOverflowContext(): ResponsiveActionBarOverflowContextValue {
  const context = use(ResponsiveActionBarOverflowContext)
  if (context === null) {
    throw new Error(
      "ResponsiveActionBarOverflow parts must be used within <ResponsiveActionBarOverflow>.",
    )
  }
  return context
}

const ResponsiveActionBarOverflowTitleRegistryContext = createContext<
  (() => () => void) | null
>(null)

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
  disabled,
  loopFocus,
  drawerProps,
  sheetProps,
  children,
}: ResponsiveActionBarOverflowProps<TBreakpoint>) {
  const overflowId = useId()
  const config = useResponsiveConfig()
  const actionBar = useResponsiveActionBarContext()
  const drilldownController = useActionSheetDrilldownController()

  const effectiveResponsive = useMemo(
    () =>
      applyInheritedDrawerEdge(
        responsive,
        config.defaultResponsive,
        actionBar.state.surface,
        actionBar.state.edge,
      ),
    [
      actionBar.state.edge,
      actionBar.state.surface,
      config.defaultResponsive,
      responsive,
    ],
  )

  const normalizedDrawerSnapConfig = useMemo<
    DrawerSnapPointsConfig | undefined
  >(() => {
    if (drawerProps === undefined) {
      return undefined
    }
    if (
      drawerProps.snapPoints !== undefined &&
      drawerProps.snapPoints.length > 0
    ) {
      return {
        ...drawerProps,
        snapToSequentialPoints: drawerProps.snapToSequentialPoints ?? true,
      }
    }
    return drawerProps
  }, [drawerProps])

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

  const { resolved } = controller
  const surface = resolved.surface
  const edge = "edge" in resolved ? resolved.edge : undefined

  // Track open state in parent ActionBar so `"bar"` Escape layering never
  // dismisses the bar while Overflow is open.
  useIsomorphicLayoutEffect(() => {
    actionBar.actions.setOverflowOpen(overflowId, controller.open)
    return () => {
      actionBar.actions.setOverflowOpen(overflowId, false)
    }
  }, [actionBar.actions, controller.open, overflowId])

  // Reset open Overflow when the outer ActionBar swaps Surface to prevent
  // orphaned anchors or mismatched nested stacks.
  const prevOuterSurfaceRef = useRef<ResponsiveActionBarSurface>(
    actionBar.state.surface,
  )
  useIsomorphicLayoutEffect(() => {
    if (prevOuterSurfaceRef.current !== actionBar.state.surface) {
      prevOuterSurfaceRef.current = actionBar.state.surface
      if (controller.open) {
        controller.contextValue.actions.close()
      }
      drilldownController.reset()
    }
  }, [
    actionBar.state.surface,
    controller.contextValue.actions,
    controller.open,
    drilldownController,
  ])

  // Reset Sheet drill-down levels on any Overflow Surface swap.
  useIsomorphicLayoutEffect(() => {
    drilldownController.reset()
  }, [drilldownController, surface])

  const closeAll = useCallback(
    () => controller.contextValue.actions.close(),
    [controller.contextValue.actions],
  )

  const handleSheetOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: DialogPrimitive.Root.ChangeEventDetails,
    ) => {
      drilldownController.handleSheetOpenChange(
        nextOpen,
        eventDetails,
        controller.onOpenChange,
      )
    },
    [controller.onOpenChange, drilldownController],
  )

  const setTriggerElement = useCallback(
    (element: HTMLElement | null) => {
      controller.contextValue.actions.setTriggerElement(element)
    },
    [controller.contextValue.actions],
  )

  const showSheetCloseButton = sheetProps?.showCloseButton ?? true

  const overflowContextValue = useMemo<ResponsiveActionBarOverflowContextValue>(
    () => ({
      state: {
        surface,
        edge,
        open: controller.open,
        modal: controller.modal,
        showSheetCloseButton,
      },
      actions: {
        setTriggerElement,
      },
      meta: {
        resolveFinalFocus: controller.contextValue.meta.resolveFinalFocus,
      },
    }),
    [
      controller.contextValue.meta.resolveFinalFocus,
      controller.modal,
      controller.open,
      edge,
      setTriggerElement,
      showSheetCloseButton,
      surface,
    ],
  )

  return (
    <ResponsiveActionBarOverflowContext value={overflowContextValue}>
      <ResponsiveOverlayProvider value={controller.contextValue}>
        <ResponsiveMenuProvider
          surface={surface}
          edge={edge}
          open={controller.open}
          closeAll={closeAll}
          drilldownController={drilldownController}
        >
          {surface === "dropdown" ? (
            <DropdownMenu
              open={controller.open}
              modal={resolveDropdownMenuModal(controller.modal)}
              onOpenChange={controller.onOpenChange}
              onOpenChangeComplete={onOpenChangeComplete}
              actionsRef={controller.actionsRef}
              disabled={disabled}
              loopFocus={loopFocus}
            >
              {children}
            </DropdownMenu>
          ) : surface === "drawer" ? (
            <Drawer
              open={controller.open}
              modal={controller.modal}
              swipeDirection={resolved.swipeDirection}
              showSwipeHandle={drawerProps?.showSwipeHandle}
              disablePointerDismissal={drawerProps?.disablePointerDismissal}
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
    </ResponsiveActionBarOverflowContext>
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

/**
 * Renders `<Toolbar.Button render={<DropdownMenuTrigger | DrawerTrigger | SheetTrigger />} />`
 * so `Toolbar.Button` owns roving tabindex, `disabled`, and `focusableWhenDisabled`
 * while the Surface trigger opens the portaled Overflow overlay.
 */
export function ResponsiveActionBarOverflowTrigger({
  className,
  variant = "ghost",
  size,
  focusableWhenDisabled = true,
  "aria-label": ariaLabel,
  children,
  ref,
  ...props
}: ResponsiveActionBarOverflowTriggerProps) {
  const actionBar = useResponsiveActionBarContext()
  const overflow = useResponsiveActionBarOverflowContext()
  const resolvedSize = size ?? (children === undefined ? "icon-sm" : "sm")
  const resolvedAriaLabel =
    ariaLabel ?? (children === undefined ? "More actions" : undefined)

  const assignTriggerRef = useCallback(
    (node: HTMLButtonElement | null) => {
      overflow.actions.setTriggerElement(node)
      if (ref == null) {
        return
      }
      if (typeof ref === "function") {
        ref(node)
      } else {
        ref.current = node
      }
    },
    [overflow.actions, ref],
  )

  return (
    <ToolbarPrimitive.Button
      ref={assignTriggerRef}
      data-surface={overflow.state.surface}
      data-edge={overflow.state.edge}
      data-bar-surface={actionBar.state.surface}
      focusableWhenDisabled={focusableWhenDisabled}
      aria-label={resolvedAriaLabel}
      className={cn(
        buttonVariants({ variant, size: resolvedSize }),
        "pointer-coarse:min-h-11 pointer-coarse:min-w-11 data-[bar-surface=drawer]:min-h-11 data-[bar-surface=sheet]:min-h-11 data-disabled:opacity-50",
        className,
      )}
      render={
        overflow.state.surface === "dropdown" ? (
          <DropdownMenuTrigger />
        ) : overflow.state.surface === "drawer" ? (
          <DrawerTrigger />
        ) : (
          <SheetTrigger />
        )
      }
      {...props}
    >
      {children ?? <MoreHorizontalIcon aria-hidden="true" />}
    </ToolbarPrimitive.Button>
  )
}

interface PartitionedOverflowChildren {
  readonly leading: ReactNode[]
  readonly body: ReactNode[]
}

function collectOverflowChildren(
  node: ReactNode,
  buckets: PartitionedOverflowChildren,
): void {
  if (node === null || node === undefined || typeof node === "boolean") {
    return
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      collectOverflowChildren(item, buckets)
    }
    return
  }
  if (isValidElement(node)) {
    if (node.type === Fragment) {
      collectOverflowChildren(
        (node.props as { readonly children?: ReactNode }).children,
        buckets,
      )
      return
    }
    if (node.type === ResponsiveActionBarOverflowTitle) {
      buckets.leading.push(node)
      return
    }
  }
  buckets.body.push(node)
}

function partitionOverflowChildren(
  children: ReactNode,
): PartitionedOverflowChildren {
  const buckets: PartitionedOverflowChildren = {
    leading: [],
    body: [],
  }
  collectOverflowChildren(children, buckets)
  return buckets
}

function containsOverflowTitle(node: ReactNode): boolean {
  if (node === null || node === undefined || typeof node === "boolean") {
    return false
  }
  if (Array.isArray(node)) {
    return node.some((item) => containsOverflowTitle(item))
  }
  if (isValidElement(node)) {
    if (node.type === ResponsiveActionBarOverflowTitle) {
      return true
    }
    if (node.type === Fragment) {
      return containsOverflowTitle(
        (node.props as { readonly children?: ReactNode }).children,
      )
    }
  }
  return false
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
  showCloseButton: showCloseButtonProp,
  initialFocus,
  finalFocus,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  children,
  ref,
  ...props
}: ResponsiveActionBarOverflowContentProps) {
  const { state, meta } = useResponsiveActionBarOverflowContext()
  const [mountedTitleCount, setMountedTitleCount] = useState(0)

  const registerTitle = useCallback(() => {
    setMountedTitleCount((count) => count + 1)
    return () => {
      setMountedTitleCount((count) => Math.max(0, count - 1))
    }
  }, [])

  if (state.surface === "dropdown") {
    const dropdownAriaProps = {
      ...(ariaLabel !== undefined ? { "aria-label": ariaLabel } : {}),
      ...(ariaLabelledBy !== undefined
        ? { "aria-labelledby": ariaLabelledBy }
        : {}),
    }

    return (
      <DropdownMenuContent
        ref={ref}
        side={side}
        align={align}
        sideOffset={sideOffset}
        alignOffset={alignOffset}
        finalFocus={meta.resolveFinalFocus(finalFocus)}
        data-surface="dropdown"
        className={className}
        {...dropdownAriaProps}
        {...props}
      >
        {children}
      </DropdownMenuContent>
    )
  }

  const { leading, body } = partitionOverflowChildren(children)
  const hasTitle = mountedTitleCount > 0 || containsOverflowTitle(leading)
  const resolvedAriaLabel =
    ariaLabel !== undefined
      ? ariaLabel
      : ariaLabelledBy === undefined && !hasTitle
        ? "More actions"
        : undefined
  const popupAriaProps = {
    ...(resolvedAriaLabel !== undefined
      ? { "aria-label": resolvedAriaLabel }
      : {}),
    ...(ariaLabelledBy !== undefined
      ? { "aria-labelledby": ariaLabelledBy }
      : {}),
  }
  const listAriaProps = {
    ...(ariaLabelledBy !== undefined
      ? { "aria-labelledby": ariaLabelledBy }
      : { "aria-label": ariaLabel ?? "More actions" }),
    ...(ariaLabel !== undefined && ariaLabelledBy !== undefined
      ? { "aria-label": ariaLabel }
      : {}),
  }

  if (state.surface === "drawer") {
    const edge: EdgeDirection = state.edge ?? "bottom"
    return (
      <ResponsiveActionBarOverflowTitleRegistryContext value={registerTitle}>
        <ResponsiveDrawerContentShell
          ref={ref}
          edge={edge}
          open={state.open}
          componentName="ResponsiveActionBarOverflow"
          warnMissingAccessibleName={false}
          innerDataSlot="responsive-action-bar-overflow-inner"
          initialFocus={initialFocus}
          finalFocus={finalFocus}
          className={className}
          {...popupAriaProps}
          {...props}
        >
          {leading.length > 0 ? <DrawerHeader>{leading}</DrawerHeader> : null}
          <ResponsiveOverlayBody dataSlot="responsive-action-bar-overflow-body">
            <ActionSheetList className="p-2" {...listAriaProps}>
              {body}
            </ActionSheetList>
          </ResponsiveOverlayBody>
        </ResponsiveDrawerContentShell>
      </ResponsiveActionBarOverflowTitleRegistryContext>
    )
  }

  const edge: EdgeDirection = state.edge ?? "right"
  const resolvedShowCloseButton =
    showCloseButtonProp ?? state.showSheetCloseButton
  const needsSheetCloseClearance =
    leading.length === 0 && resolvedShowCloseButton

  return (
    <ResponsiveActionBarOverflowTitleRegistryContext value={registerTitle}>
      <ResponsiveNonModalSheetContent
        ref={ref}
        side={toSheetSide(edge)}
        modal={state.modal}
        showCloseButton={resolvedShowCloseButton}
        open={state.open}
        componentName="ResponsiveActionBarOverflow"
        warnMissingAccessibleName={false}
        data-surface="sheet"
        data-edge={edge}
        initialFocus={initialFocus}
        finalFocus={finalFocus}
        className={className}
        {...popupAriaProps}
        {...props}
      >
        <div
          data-slot="responsive-action-bar-overflow-inner"
          data-edge={edge}
          className={cn(
            RESPONSIVE_OVERLAY_INNER_CLASS,
            "data-[edge=bottom]:pb-[env(safe-area-inset-bottom,0px)]",
          )}
        >
          {leading.length > 0 ? <SheetHeader>{leading}</SheetHeader> : null}
          <ActionSheetDrilldownProvider>
            <ResponsiveOverlayBody dataSlot="responsive-action-bar-overflow-body">
              <ActionSheetList
                className={cn("p-2", needsSheetCloseClearance && "pt-12")}
                {...listAriaProps}
              >
                {body}
              </ActionSheetList>
            </ResponsiveOverlayBody>
          </ActionSheetDrilldownProvider>
        </div>
      </ResponsiveNonModalSheetContent>
    </ResponsiveActionBarOverflowTitleRegistryContext>
  )
}

// ---------------------------------------------------------------------------
// Overflow Menu & Action Sheet Parts (Zero Toolbar.* Inside Portals)
// ---------------------------------------------------------------------------

export type ResponsiveActionBarOverflowGroupProps = ComponentProps<"div">

export function ResponsiveActionBarOverflowGroup({
  className,
  ...props
}: ResponsiveActionBarOverflowGroupProps) {
  const { state } = useResponsiveActionBarOverflowContext()

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuGroup
        data-surface="dropdown"
        className={className}
        {...props}
      />
    )
  }

  return (
    <ActionSheetGroup
      data-surface={state.surface}
      data-edge={state.edge}
      className={className}
      {...props}
    />
  )
}

export interface ResponsiveActionBarOverflowLabelProps extends ComponentProps<"div"> {
  readonly inset?: boolean | undefined
}

export function ResponsiveActionBarOverflowLabel({
  className,
  inset,
  ...props
}: ResponsiveActionBarOverflowLabelProps) {
  const { state } = useResponsiveActionBarOverflowContext()

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuLabel
        data-surface="dropdown"
        inset={inset}
        className={className}
        {...props}
      />
    )
  }

  return (
    <ActionSheetLabel
      data-surface={state.surface}
      data-edge={state.edge}
      inset={inset}
      className={className}
      {...props}
    />
  )
}

export interface ResponsiveActionBarOverflowItemState {
  readonly disabled: boolean
}

export interface ResponsiveActionBarOverflowItemProps extends Omit<
  ComponentProps<"div">,
  "className" | "style" | "onClick" | "ref"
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
  className,
  style,
  inset,
  variant = "default",
  disabled,
  closeOnClick,
  label,
  nativeButton,
  onClick,
  render,
  ref,
  ...props
}: ResponsiveActionBarOverflowItemProps) {
  const { state } = useResponsiveActionBarOverflowContext()

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuItem
        ref={ref as Ref<HTMLDivElement> | undefined}
        data-surface="dropdown"
        inset={inset}
        variant={variant}
        disabled={disabled}
        closeOnClick={closeOnClick}
        label={label}
        nativeButton={nativeButton}
        onClick={onClick as MenuPrimitive.Item.Props["onClick"]}
        className={className}
        style={style}
        render={render as MenuPrimitive.Item.Props["render"]}
        {...props}
      />
    )
  }

  return (
    <ActionSheetItem
      ref={ref as Ref<HTMLButtonElement> | undefined}
      data-surface={state.surface}
      data-edge={state.edge}
      inset={inset}
      variant={variant}
      disabled={disabled}
      closeOnClick={closeOnClick}
      onClick={
        onClick as ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
      }
      className={className}
      style={style}
      render={
        render as
          | ReactElement
          | ((
              props: HTMLAttributes<HTMLElement>,
              state: ActionSheetItemState,
            ) => ReactElement)
          | undefined
      }
      {...(props as Omit<
        ComponentProps<"button">,
        "className" | "style" | "disabled" | "onClick" | "ref"
      >)}
    />
  )
}

export interface ResponsiveActionBarOverflowCheckboxItemProps extends Omit<
  ComponentProps<"div">,
  "onClick" | "ref"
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
  className,
  children,
  checked,
  defaultChecked,
  onCheckedChange,
  closeOnClick,
  inset,
  disabled,
  label,
  nativeButton,
  onClick,
  ref,
  ...props
}: ResponsiveActionBarOverflowCheckboxItemProps) {
  const { state } = useResponsiveActionBarOverflowContext()

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuCheckboxItem
        ref={ref as Ref<HTMLDivElement> | undefined}
        data-surface="dropdown"
        checked={checked}
        defaultChecked={defaultChecked}
        onCheckedChange={
          onCheckedChange as MenuPrimitive.CheckboxItem.Props["onCheckedChange"]
        }
        closeOnClick={closeOnClick}
        inset={inset}
        disabled={disabled}
        label={label}
        nativeButton={nativeButton}
        onClick={onClick as MenuPrimitive.CheckboxItem.Props["onClick"]}
        className={className}
        {...props}
      >
        {children}
      </DropdownMenuCheckboxItem>
    )
  }

  return (
    <ActionSheetCheckboxItem
      ref={ref as Ref<HTMLButtonElement> | undefined}
      data-surface={state.surface}
      data-edge={state.edge}
      checked={checked}
      defaultChecked={defaultChecked}
      onCheckedChange={onCheckedChange}
      closeOnClick={closeOnClick}
      inset={inset}
      disabled={disabled}
      onClick={
        onClick as ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
      }
      className={className}
      {...(props as Omit<
        ComponentProps<"button">,
        "type" | "disabled" | "onClick" | "ref"
      >)}
    >
      {children}
    </ActionSheetCheckboxItem>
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
  className,
  value,
  defaultValue,
  onValueChange,
  disabled,
  ...props
}: ResponsiveActionBarOverflowRadioGroupProps) {
  const { state } = useResponsiveActionBarOverflowContext()

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuRadioGroup
        data-surface="dropdown"
        value={value}
        defaultValue={defaultValue}
        onValueChange={
          onValueChange as MenuPrimitive.RadioGroup.Props["onValueChange"]
        }
        disabled={disabled}
        className={className}
        {...props}
      />
    )
  }

  return (
    <ActionSheetRadioGroup
      data-surface={state.surface}
      data-edge={state.edge}
      value={value}
      defaultValue={defaultValue}
      onValueChange={onValueChange}
      disabled={disabled}
      className={className}
      {...props}
    />
  )
}

export interface ResponsiveActionBarOverflowRadioItemProps extends Omit<
  ComponentProps<"div">,
  "onClick" | "ref"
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
  className,
  children,
  value,
  closeOnClick,
  inset,
  disabled,
  label,
  nativeButton,
  onClick,
  ref,
  ...props
}: ResponsiveActionBarOverflowRadioItemProps) {
  const { state } = useResponsiveActionBarOverflowContext()

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuRadioItem
        ref={ref as Ref<HTMLDivElement> | undefined}
        data-surface="dropdown"
        value={value}
        closeOnClick={closeOnClick}
        inset={inset}
        disabled={disabled}
        label={label}
        nativeButton={nativeButton}
        onClick={onClick as MenuPrimitive.RadioItem.Props["onClick"]}
        className={className}
        {...props}
      >
        {children}
      </DropdownMenuRadioItem>
    )
  }

  return (
    <ActionSheetRadioItem
      ref={ref as Ref<HTMLButtonElement> | undefined}
      data-surface={state.surface}
      data-edge={state.edge}
      value={value}
      closeOnClick={closeOnClick}
      inset={inset}
      disabled={disabled}
      onClick={
        onClick as ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
      }
      className={className}
      {...(props as Omit<
        ComponentProps<"button">,
        "type" | "value" | "disabled" | "onClick" | "ref"
      >)}
    >
      {children}
    </ActionSheetRadioItem>
  )
}

export interface ResponsiveActionBarOverflowSeparatorProps extends Omit<
  ComponentProps<"div">,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveActionBarOverflowSeparator({
  className,
  ...props
}: ResponsiveActionBarOverflowSeparatorProps) {
  const { state } = useResponsiveActionBarOverflowContext()

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuSeparator
        data-surface="dropdown"
        className={className}
        {...props}
      />
    )
  }

  return (
    <ActionSheetSeparator
      data-surface={state.surface}
      data-edge={state.edge}
      className={className}
      {...props}
    />
  )
}

export type ResponsiveActionBarOverflowShortcutProps = ComponentProps<"span">

export function ResponsiveActionBarOverflowShortcut({
  className,
  ...props
}: ResponsiveActionBarOverflowShortcutProps) {
  const { state } = useResponsiveActionBarOverflowContext()

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuShortcut
        data-surface="dropdown"
        className={cn("pointer-coarse:hidden", className)}
        {...props}
      />
    )
  }

  return (
    <ActionSheetShortcut
      data-surface={state.surface}
      data-edge={state.edge}
      className={className}
      {...props}
    />
  )
}

export interface ResponsiveActionBarOverflowSubProps {
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?: ((open: boolean) => void) | undefined
  readonly title?: ReactNode | undefined
  readonly children: ReactNode
}

export function ResponsiveActionBarOverflowSub({
  open,
  defaultOpen,
  onOpenChange,
  title,
  children,
}: ResponsiveActionBarOverflowSubProps) {
  const { state } = useResponsiveActionBarOverflowContext()

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuSub
        open={open}
        defaultOpen={defaultOpen}
        onOpenChange={
          onOpenChange ? (nextOpen) => onOpenChange(nextOpen) : undefined
        }
      >
        {children}
      </DropdownMenuSub>
    )
  }

  return (
    <ActionSheetSub
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={onOpenChange}
      title={title}
    >
      {children}
    </ActionSheetSub>
  )
}

export interface ResponsiveActionBarOverflowSubTriggerProps extends Omit<
  ComponentProps<"div">,
  "onClick" | "ref"
> {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly inset?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
}

export function ResponsiveActionBarOverflowSubTrigger({
  className,
  inset,
  disabled,
  onClick,
  children,
  ref,
  ...props
}: ResponsiveActionBarOverflowSubTriggerProps) {
  const { state } = useResponsiveActionBarOverflowContext()

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuSubTrigger
        ref={ref as Ref<HTMLDivElement> | undefined}
        data-surface="dropdown"
        inset={inset}
        disabled={disabled}
        onClick={onClick as MenuPrimitive.SubmenuTrigger.Props["onClick"]}
        className={className}
        {...props}
      >
        {children}
      </DropdownMenuSubTrigger>
    )
  }

  return (
    <ActionSheetSubTrigger
      ref={ref as Ref<HTMLButtonElement> | undefined}
      data-surface={state.surface}
      data-edge={state.edge}
      inset={inset}
      disabled={disabled}
      onClick={
        onClick as ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
      }
      className={className}
      {...(props as Omit<
        ComponentProps<"button">,
        "type" | "disabled" | "onClick" | "ref"
      >)}
    >
      {children}
    </ActionSheetSubTrigger>
  )
}

export interface ResponsiveActionBarOverflowSubContentProps
  extends
    Omit<ComponentProps<"div">, "className" | "title">,
    ResponsiveActionBarOverflowPositioningProps {
  readonly className?: string | undefined
  readonly title?: ReactNode | undefined
  readonly backLabel?: string | undefined
  readonly finalFocus?: ResponsiveOverlayFinalFocus | undefined
}

export function ResponsiveActionBarOverflowSubContent({
  align,
  alignOffset,
  side,
  sideOffset,
  title,
  backLabel,
  finalFocus,
  className,
  children,
  ...props
}: ResponsiveActionBarOverflowSubContentProps) {
  const { state } = useResponsiveActionBarOverflowContext()

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuSubContent
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        data-surface="dropdown"
        className={className}
        {...props}
      >
        {children}
      </DropdownMenuSubContent>
    )
  }

  return (
    <ActionSheetSubContent
      title={title}
      backLabel={backLabel}
      finalFocus={finalFocus}
      data-surface={state.surface}
      data-edge={state.edge}
      className={className}
      {...props}
    >
      {children}
    </ActionSheetSubContent>
  )
}

export interface ResponsiveActionBarOverflowTitleProps extends Omit<
  ComponentProps<"h2">,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveActionBarOverflowTitle({
  className,
  ...props
}: ResponsiveActionBarOverflowTitleProps) {
  const { state } = useResponsiveActionBarOverflowContext()
  const registerTitle = use(ResponsiveActionBarOverflowTitleRegistryContext)

  useIsomorphicLayoutEffect(() => {
    if (state.surface === "dropdown" || registerTitle === null) {
      return
    }
    return registerTitle()
  }, [registerTitle, state.surface])

  if (state.surface === "dropdown") {
    return null
  }

  if (state.surface === "drawer") {
    return (
      <DrawerTitle
        data-surface="drawer"
        data-edge={state.edge}
        className={className}
        {...props}
      />
    )
  }

  return (
    <SheetTitle
      data-surface="sheet"
      data-edge={state.edge}
      className={className}
      {...props}
    />
  )
}
