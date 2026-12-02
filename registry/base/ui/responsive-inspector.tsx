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
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
  type SyntheticEvent,
} from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { mergeProps } from "@base-ui/react/merge-props"
import type {
  BaseUIEvent,
  ComponentRenderFn,
  HTMLProps,
} from "@base-ui/react/types"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import { XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerClose,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  RESPONSIVE_OVERLAY_INNER_CLASS,
  ResponsiveDrawerContentShell,
  ResponsiveOverlayBody,
  ResponsiveOverlayProvider,
  ResponsiveSheetContentShell,
  createOverlayChangeEventDetails,
  hasAccessibleDialogName,
  hasVerticalDrawerInTable,
  isDevEnvironment,
  isVerticalEdge,
  resolveOverlayTriggerSurface,
  useDetachedOverlayTrigger,
  useDrawerSnapPointsGuard,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useOptionalResponsiveOverlay,
  useOverlayPrimitiveHandleBridge,
  useResponsiveOverlay,
  useResponsiveOverlayController,
  useSyncOverlayPrimitiveHandle,
  type DrawerSnapPointsConfig,
  type OverlayPrimitiveHandleLike,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveOverlayPrimitiveActions,
  type ResponsiveSheetOptions,
} from "@/components/ui/responsive-overlay"
import {
  Sheet,
  SheetClose,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import type {
  Breakpoint,
  EdgeDirection,
  OverlayModalMode,
  ResponsiveModalProp,
  ResponsiveOverlayInput,
} from "@/lib/responsive-engine"
import {
  useResponsiveOverlayHandleSnapshot,
  type ResponsiveOverlayHandle,
  type ResponsiveOverlayPayloadRenderFn,
} from "@/lib/responsive-overlay-handle"

export type ResponsiveInspectorSurface = "panel" | "drawer" | "sheet"

export type InspectorSnapPoint = number | string

export type InspectorDismissBehavior = "dismissible" | "peek-locked"

export type ResponsiveInspectorChangeEventDetails =
  | DialogPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | ResponsiveOverlayChangeEventDetails

export interface ResponsiveInspectorState {
  readonly open: boolean
  readonly surface: ResponsiveInspectorSurface
  readonly edge: EdgeDirection | undefined
  readonly resolvedModal: OverlayModalMode
  readonly dismissBehavior: InspectorDismissBehavior
  readonly snapPoints: readonly InspectorSnapPoint[]
  readonly activeSnapPoint: InspectorSnapPoint | null
  readonly isVerticalSnapActive: boolean
  readonly isExpanded: boolean
  readonly isAtMinSnapPoint: boolean
  readonly hasFooter: boolean
}

export interface ResponsiveInspectorActions {
  readonly setOpen: (
    nextOpen: boolean,
    reason?: "trigger-press" | "close-press" | "none",
    event?: Event,
  ) => void
  readonly setSnapPoint: (nextSnapPoint: InspectorSnapPoint) => void
  readonly cycleSnapPoint: () => void
}

export interface ResponsiveInspectorContextValue {
  readonly state: ResponsiveInspectorState
  readonly actions: ResponsiveInspectorActions
}

export interface ResponsiveInspectorPanelProps extends ComponentProps<"aside"> {
  readonly side?: "right" | "left" | undefined
  readonly keepMounted?: boolean | undefined
}

export interface ResponsiveInspectorDrawerProps
  extends
    ResponsiveDrawerOptions,
    Omit<
      ComponentProps<typeof Drawer>,
      | "open"
      | "defaultOpen"
      | "onOpenChange"
      | "modal"
      | "swipeDirection"
      | "handle"
      | "triggerId"
      | "defaultTriggerId"
      | "snapPoints"
      | "snapPoint"
      | "defaultSnapPoint"
      | "onSnapPointChange"
      | "snapToSequentialPoints"
      | "showSwipeHandle"
      | "disablePointerDismissal"
      | "children"
    > {
  readonly initialFocus?:
    DrawerPrimitive.Popup.Props["initialFocus"] | undefined
  readonly finalFocus?: DrawerPrimitive.Popup.Props["finalFocus"] | undefined
}

export interface ResponsiveInspectorSheetProps
  extends
    ResponsiveSheetOptions,
    Omit<
      ComponentProps<typeof Sheet>,
      | "open"
      | "defaultOpen"
      | "onOpenChange"
      | "modal"
      | "handle"
      | "triggerId"
      | "defaultTriggerId"
      | "disablePointerDismissal"
      | "children"
    > {
  readonly initialFocus?:
    DialogPrimitive.Popup.Props["initialFocus"] | undefined
  readonly finalFocus?: DialogPrimitive.Popup.Props["finalFocus"] | undefined
}

export interface ResponsiveInspectorProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> {
  readonly responsive?: ResponsiveOverlayInput<"panel", TBreakpoint> | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: ResponsiveInspectorChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly modal?: ResponsiveModalProp<"drawer" | "sheet"> | undefined
  readonly disablePointerDismissal?: boolean | undefined
  readonly snapPoints?: readonly InspectorSnapPoint[] | undefined
  readonly snapPoint?: InspectorSnapPoint | null | undefined
  readonly defaultSnapPoint?: InspectorSnapPoint | null | undefined
  readonly onSnapPointChange?:
    DrawerPrimitive.Root.Props["onSnapPointChange"] | undefined
  readonly snapToSequentialPoints?: boolean | undefined
  readonly dismissBehavior?: InspectorDismissBehavior | undefined
  readonly actionsRef?:
    RefObject<ResponsiveOverlayPrimitiveActions | null> | undefined
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly panelProps?: ResponsiveInspectorPanelProps | undefined
  readonly drawerProps?: ResponsiveInspectorDrawerProps | undefined
  readonly sheetProps?: ResponsiveInspectorSheetProps | undefined
  readonly children?:
    ReactNode | ResponsiveOverlayPayloadRenderFn<Payload> | undefined
}

export interface ResponsiveInspectorTriggerProps<
  Payload = unknown,
> extends Omit<DialogPrimitive.Trigger.Props<Payload>, "handle"> {
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
  readonly ref?: Ref<HTMLButtonElement> | undefined
}

export type ResponsiveInspectorContentState = Pick<
  DialogPrimitive.Popup.State,
  "open" | "transitionStatus"
>

export interface ResponsiveInspectorContentProps extends Omit<
  DialogPrimitive.Popup.Props,
  "className" | "render" | "style" | "ref"
> {
  readonly showCloseButton?: boolean | undefined
  readonly className?: string | undefined
  readonly style?: CSSProperties | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, ResponsiveInspectorContentState>
    | undefined
  readonly ref?: Ref<HTMLElement> | undefined
}

export type ResponsiveInspectorHeaderProps = ComponentProps<"div">

export interface ResponsiveInspectorTitleProps extends Omit<
  DialogPrimitive.Title.Props,
  "className"
> {
  readonly className?: string | undefined
}

export interface ResponsiveInspectorDescriptionProps extends Omit<
  DialogPrimitive.Description.Props,
  "className"
> {
  readonly className?: string | undefined
}

export type ResponsiveInspectorBodyProps = ComponentProps<"div">

export type ResponsiveInspectorFooterProps = ComponentProps<"div">

export interface ResponsiveInspectorCloseProps extends Omit<
  DialogPrimitive.Close.Props,
  "className"
> {
  readonly className?: string | undefined
}

export interface InspectorSnapPointValidationResult {
  readonly valid: readonly InspectorSnapPoint[]
  readonly invalid: readonly InspectorSnapPoint[]
}

const DEFAULT_INSPECTOR_SNAP_POINTS: readonly InspectorSnapPoint[] =
  Object.freeze(["148px", 0.5, 1])

const DEFAULT_INSPECTOR_MODAL: Readonly<
  Record<ResponsiveInspectorSurface, OverlayModalMode>
> = Object.freeze({
  panel: false,
  drawer: false,
  sheet: false,
})

const SNAP_POINT_UNIT_PATTERN = /^(?:\d+(?:\.\d+)?|\.\d+)(px|rem)$/

const CLOSE_ICON = <XIcon aria-hidden="true" />

const PANEL_CLOSE_BUTTON_RENDER = (
  <Button
    variant="ghost"
    size="icon-sm"
    className="absolute top-3 right-3 pointer-coarse:after:absolute pointer-coarse:after:-inset-2"
  />
)

const DRAWER_CLOSE_BUTTON_RENDER = (
  <Button
    variant="ghost"
    size="icon-sm"
    className="absolute top-3 right-3 group-data-[swipe-direction=left]/drawer-popup:right-5 after:absolute after:-inset-2"
  />
)

/**
 * Validates whether a single snap point value uses a unit supported by Base UI
 * `Drawer` (`px`, `rem`, or a finite positive number). Rejects `dvh`, `%`,
 * non-positive, and non-finite values.
 */
export function isValidInspectorSnapPoint(value: InspectorSnapPoint): boolean {
  if (typeof value === "number") {
    return Number.isFinite(value) && value > 0
  }
  const trimmed = value.trim()
  if (!SNAP_POINT_UNIT_PATTERN.test(trimmed)) {
    return false
  }
  const numeric = Number.parseFloat(trimmed)
  return Number.isFinite(numeric) && numeric > 0
}

/**
 * Partitions a list of snap points into supported (`valid`) and unsupported
 * (`invalid`) entries per Base UI `Drawer`'s snap-point unit contract.
 */
export function validateInspectorSnapPoints(
  snapPoints: readonly InspectorSnapPoint[],
): InspectorSnapPointValidationResult {
  const valid: InspectorSnapPoint[] = []
  const invalid: InspectorSnapPoint[] = []
  for (const point of snapPoints) {
    if (isValidInspectorSnapPoint(point)) {
      valid.push(point)
    } else {
      invalid.push(point)
    }
  }
  return { valid, invalid }
}

// ---------------------------------------------------------------------------
// Split Contexts (surface/actions/meta isolated from volatile snap/open state)
// ---------------------------------------------------------------------------

interface ResponsiveInspectorSurfaceValue {
  readonly surface: ResponsiveInspectorSurface
  readonly edge: EdgeDirection | undefined
}

interface ResponsiveInspectorInternalActionsValue {
  readonly registerPanelTitleId: (id: string) => () => void
  readonly registerPanelDescriptionId: (id: string) => () => void
  readonly registerPanelId: (id: string) => () => void
  readonly registerFooter: () => () => void
  readonly setContentElement: (element: HTMLElement | null) => void
  readonly setFocusInsideContent: (inside: boolean) => void
  readonly getFocusWasInsideOnClose: () => boolean
  readonly setOpen: ResponsiveInspectorActions["setOpen"]
}

interface ResponsiveInspectorPanelMetaValue {
  readonly panelId: string
  readonly isPanelMounted: boolean
  readonly panelProps: ResponsiveInspectorPanelProps | undefined
  readonly drawerInitialFocus:
    DrawerPrimitive.Popup.Props["initialFocus"] | undefined
  readonly drawerFinalFocus:
    DrawerPrimitive.Popup.Props["finalFocus"] | undefined
  readonly sheetInitialFocus:
    DialogPrimitive.Popup.Props["initialFocus"] | undefined
  readonly sheetFinalFocus:
    DialogPrimitive.Popup.Props["finalFocus"] | undefined
  readonly panelTitleId: string | null
  readonly panelDescriptionId: string | null
}

const ResponsiveInspectorContext =
  createContext<ResponsiveInspectorContextValue | null>(null)
const ResponsiveInspectorSurfaceContext =
  createContext<ResponsiveInspectorSurfaceValue | null>(null)
const ResponsiveInspectorInternalActionsContext =
  createContext<ResponsiveInspectorInternalActionsValue | null>(null)
const ResponsiveInspectorPanelMetaContext =
  createContext<ResponsiveInspectorPanelMetaValue | null>(null)
const ResponsiveInspectorHasCloseButtonContext = createContext<boolean>(false)

function useResponsiveInspectorSurface(): ResponsiveInspectorSurfaceValue {
  const context = use(ResponsiveInspectorSurfaceContext)
  if (context === null) {
    throw new Error(
      "ResponsiveInspector parts must be rendered inside <ResponsiveInspector>.",
    )
  }
  return context
}

function useResponsiveInspectorInternalActions(): ResponsiveInspectorInternalActionsValue {
  const context = use(ResponsiveInspectorInternalActionsContext)
  if (context === null) {
    throw new Error(
      "ResponsiveInspector parts must be rendered inside <ResponsiveInspector>.",
    )
  }
  return context
}

function useResponsiveInspectorPanelMeta(): ResponsiveInspectorPanelMetaValue {
  const context = use(ResponsiveInspectorPanelMetaContext)
  if (context === null) {
    throw new Error(
      "ResponsiveInspector parts must be rendered inside <ResponsiveInspector>.",
    )
  }
  return context
}

export function useResponsiveInspector(): ResponsiveInspectorContextValue {
  const context = use(ResponsiveInspectorContext)
  if (context === null) {
    throw new Error(
      "useResponsiveInspector must be used within a ResponsiveInspector.",
    )
  }
  return context
}

function isResponsiveInspectorSurface(
  value: string | null | undefined,
): value is ResponsiveInspectorSurface {
  return value === "panel" || value === "drawer" || value === "sheet"
}

function createSnapPointChangeEventDetails(
  reason: "none",
  event?: Event,
): DrawerPrimitive.Root.SnapPointChangeEventDetails {
  return createOverlayChangeEventDetails({
    reason,
    event: event ?? new Event("snap-point-change"),
  })
}

function resolveInspectorModalProp(
  modal: ResponsiveModalProp<"drawer" | "sheet"> | undefined,
): ResponsiveModalProp<ResponsiveInspectorSurface> | undefined {
  if (modal === undefined) {
    return undefined
  }
  if (typeof modal === "boolean" || modal === "trap-focus") {
    return {
      panel: false,
      drawer: modal,
      sheet: modal,
    }
  }
  return {
    panel: false,
    drawer: modal.drawer,
    sheet: modal.sheet,
  }
}

function resolveShowCloseButton(
  showCloseButton: boolean | undefined,
  surface: ResponsiveInspectorSurface,
): boolean {
  return showCloseButton ?? surface !== "drawer"
}

interface InspectorLatestSnapshot<Payload> {
  readonly surface: ResponsiveInspectorSurface
  readonly open: boolean
  readonly controllerOnOpenChange: (
    open: boolean,
    details: ResponsiveInspectorChangeEventDetails,
  ) => void
  readonly triggerRef: RefObject<HTMLElement | null>
  readonly handle: ResponsiveOverlayHandle<Payload> | undefined
  readonly onOpenChange:
    | ((
        open: boolean,
        eventDetails: ResponsiveInspectorChangeEventDetails,
      ) => void)
    | undefined
  readonly onSnapPointChange:
    DrawerPrimitive.Root.Props["onSnapPointChange"] | undefined
  readonly dismissBehavior: InspectorDismissBehavior
  readonly isSnapPointControlled: boolean
  readonly effectiveSnapPoints: readonly InspectorSnapPoint[]
  readonly activeSnapPoint: InspectorSnapPoint | null
  readonly initialSnapPoint: InspectorSnapPoint | null
  readonly isVerticalSnapActive: boolean
  readonly activeActionsRef: RefObject<ResponsiveOverlayPrimitiveActions | null>
}

function ResponsiveInspector<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>({
  responsive,
  open,
  defaultOpen,
  onOpenChange,
  onOpenChangeComplete,
  modal,
  disablePointerDismissal = true,
  snapPoints: snapPointsProp,
  snapPoint: snapPointProp,
  defaultSnapPoint,
  onSnapPointChange: onSnapPointChangeProp,
  snapToSequentialPoints = true,
  dismissBehavior = "dismissible",
  actionsRef: actionsRefProp,
  handle,
  triggerId,
  defaultTriggerId,
  panelProps,
  drawerProps,
  sheetProps,
  children,
}: ResponsiveInspectorProps<Payload, TBreakpoint>) {
  const generatedPanelId = useId()
  const [contentPanelIdOverride, setContentPanelIdOverride] = useState<
    string | null
  >(null)

  const rawSnapPoints = snapPointsProp ?? DEFAULT_INSPECTOR_SNAP_POINTS
  const snapValidation = useMemo(
    () => validateInspectorSnapPoints(rawSnapPoints),
    [rawSnapPoints],
  )
  const effectiveSnapPoints = snapValidation.valid
  const warnedInvalidSnapRef = useRef(false)

  useEffect(() => {
    if (
      !isDevEnvironment() ||
      snapValidation.invalid.length === 0 ||
      warnedInvalidSnapRef.current
    ) {
      return
    }
    warnedInvalidSnapRef.current = true
    const formatted = snapValidation.invalid
      .map((entry) => JSON.stringify(entry))
      .join(", ")
    console.warn(
      `[shadcn-extended] ResponsiveInspector: Unsupported snapPoints unit(s) ${formatted}. Base UI Drawer accepts only finite positive numbers or "px"/"rem" strings (not "dvh" or "%").`,
    )
  }, [snapValidation.invalid])

  const initialSnapPoint: InspectorSnapPoint | null =
    defaultSnapPoint !== undefined
      ? defaultSnapPoint
      : (effectiveSnapPoints[0] ?? null)

  const isSnapPointControlled = snapPointProp !== undefined
  const [uncontrolledSnapPoint, setUncontrolledSnapPoint] =
    useState<InspectorSnapPoint | null>(() => initialSnapPoint)

  const activeSnapPoint: InspectorSnapPoint | null = isSnapPointControlled
    ? snapPointProp
    : effectiveSnapPoints.length === 0
      ? null
      : uncontrolledSnapPoint !== null &&
          effectiveSnapPoints.some((point) =>
            Object.is(point, uncontrolledSnapPoint),
          )
        ? uncontrolledSnapPoint
        : initialSnapPoint

  const [panelTitleId, setPanelTitleId] = useState<string | null>(null)
  const [panelDescriptionId, setPanelDescriptionId] = useState<string | null>(
    null,
  )
  const [footerCount, setFooterCount] = useState(0)

  const registerPanelTitleId = useCallback((id: string) => {
    setPanelTitleId(id)
    return () => {
      setPanelTitleId((current) => (current === id ? null : current))
    }
  }, [])

  const registerPanelDescriptionId = useCallback((id: string) => {
    setPanelDescriptionId(id)
    return () => {
      setPanelDescriptionId((current) => (current === id ? null : current))
    }
  }, [])

  const registerPanelId = useCallback((id: string) => {
    setContentPanelIdOverride(id)
    return () => {
      setContentPanelIdOverride((current) => (current === id ? null : current))
    }
  }, [])

  const registerFooter = useCallback(() => {
    setFooterCount((count) => count + 1)
    return () => {
      setFooterCount((count) => Math.max(0, count - 1))
    }
  }, [])

  const contentElementRef = useRef<HTMLElement | null>(null)
  const focusInsideContentRef = useRef<boolean>(false)
  const focusWasInsideOnCloseRef = useRef<boolean>(false)
  const restoredFocusOnCloseRef = useRef<boolean>(false)

  const setContentElement = useCallback((element: HTMLElement | null) => {
    contentElementRef.current = element
  }, [])

  const setFocusInsideContent = useCallback((inside: boolean) => {
    focusInsideContentRef.current = inside
  }, [])

  const getFocusWasInsideOnClose = useCallback(() => {
    return focusWasInsideOnCloseRef.current
  }, [])

  const internalActionsRef = useRef<ResponsiveOverlayPrimitiveActions | null>(
    null,
  )
  const emptyTriggerRef = useRef<HTMLElement | null>(null)
  const latestRef = useRef<InspectorLatestSnapshot<Payload>>({
    surface: "panel",
    open: false,
    controllerOnOpenChange: () => {},
    triggerRef: emptyTriggerRef,
    handle,
    onOpenChange,
    onSnapPointChange: onSnapPointChangeProp,
    dismissBehavior,
    isSnapPointControlled,
    effectiveSnapPoints,
    activeSnapPoint,
    initialSnapPoint,
    isVerticalSnapActive: false,
    activeActionsRef: internalActionsRef,
  })

  const restorePanelTriggerFocus = useCallback((forceWhenUnmounted = false) => {
    if (typeof document === "undefined" || restoredFocusOnCloseRef.current) {
      return
    }
    const panelEl = contentElementRef.current
    const doc = panelEl?.ownerDocument ?? document
    const activeEl = doc.activeElement
    const focusInsidePanel =
      panelEl !== null && activeEl !== null && panelEl.contains(activeEl)
    const focusDroppedToDocument =
      activeEl === null ||
      activeEl === doc.body ||
      activeEl === doc.documentElement

    if (!focusInsidePanel && !(forceWhenUnmounted && focusDroppedToDocument)) {
      return
    }

    const latest = latestRef.current
    let target: HTMLElement | null = null
    if (latest.handle !== undefined) {
      const snap = latest.handle.getSnapshot()
      if (!snap.openedWithoutTrigger && snap.activeTriggerId !== null) {
        const triggerEl = latest.handle.getTrigger(
          snap.activeTriggerId,
        )?.element
        if (triggerEl && triggerEl.isConnected) {
          target = triggerEl
        }
      }
    }
    if (target === null) {
      const inlineTrigger = latest.triggerRef.current
      if (inlineTrigger && inlineTrigger.isConnected) {
        target = inlineTrigger
      }
    }

    if (target !== null) {
      restoredFocusOnCloseRef.current = true
      const focusTarget = target
      queueMicrotask(() => {
        if (focusTarget.isConnected) {
          focusTarget.focus({ preventScroll: true })
        }
      })
    }
  }, [])

  const applySnapPointChange = useCallback(
    (nextSnapPoint: InspectorSnapPoint, event?: Event) => {
      const latest = latestRef.current
      const details = createSnapPointChangeEventDetails("none", event)
      latest.onSnapPointChange?.(nextSnapPoint, details)
      if (details.isCanceled) {
        return
      }
      if (!latest.isSnapPointControlled) {
        setUncontrolledSnapPoint(nextSnapPoint)
      }
    },
    [],
  )

  const handleDrawerSnapPointChange = useCallback(
    (
      nextSnapPoint: InspectorSnapPoint | null,
      details: DrawerPrimitive.Root.SnapPointChangeEventDetails,
    ) => {
      const latest = latestRef.current
      if (
        latest.dismissBehavior === "peek-locked" &&
        nextSnapPoint === null &&
        details.reason === "swipe"
      ) {
        details.cancel()
        return
      }
      latest.onSnapPointChange?.(nextSnapPoint, details)
      if (details.isCanceled) {
        return
      }
      if (!latest.isSnapPointControlled && nextSnapPoint !== null) {
        setUncontrolledSnapPoint(nextSnapPoint)
      }
    },
    [],
  )

  const handleWrappedOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: ResponsiveInspectorChangeEventDetails,
    ) => {
      const latest = latestRef.current
      if (
        !nextOpen &&
        latest.dismissBehavior === "peek-locked" &&
        (eventDetails.reason === "escape-key" ||
          eventDetails.reason === "close-watcher")
      ) {
        eventDetails.cancel()
        const peekPoint = latest.effectiveSnapPoints[0]
        if (
          latest.isVerticalSnapActive &&
          peekPoint !== undefined &&
          !Object.is(latest.activeSnapPoint, peekPoint)
        ) {
          applySnapPointChange(peekPoint, eventDetails.event)
        }
        return
      }

      latest.onOpenChange?.(nextOpen, eventDetails)
      if (eventDetails.isCanceled) {
        return
      }

      if (!nextOpen) {
        const contentEl = contentElementRef.current
        const activeEl =
          contentEl?.ownerDocument?.activeElement ??
          (typeof document !== "undefined" ? document.activeElement : null)
        const currentlyInside =
          (contentEl !== null &&
            activeEl !== null &&
            contentEl.contains(activeEl)) ||
          focusInsideContentRef.current
        focusWasInsideOnCloseRef.current = currentlyInside
        focusInsideContentRef.current = false
        if (!latest.isSnapPointControlled) {
          setUncontrolledSnapPoint(latest.initialSnapPoint)
        }
        if (latest.surface === "panel" && currentlyInside) {
          restorePanelTriggerFocus(true)
        }
      }
    },
    [applySnapPointChange, restorePanelTriggerFocus],
  )

  const handleBridge = useOverlayPrimitiveHandleBridge<Payload>(handle)

  const {
    showSwipeHandle = true,
    initialFocus: drawerInitialFocus,
    finalFocus: drawerFinalFocus,
    disablePointerDismissal: drawerDisablePointerDismissal,
    onOpenChangeComplete: drawerOnOpenChangeComplete,
    actionsRef: drawerActionsRefProp,
    ...restDrawerProps
  } = drawerProps ?? {}

  const {
    initialFocus: sheetInitialFocus,
    finalFocus: sheetFinalFocus,
    disablePointerDismissal: sheetDisablePointerDismissal,
    onOpenChangeComplete: sheetOnOpenChangeComplete,
    actionsRef: sheetActionsRefProp,
    ...restSheetProps
  } = sheetProps ?? {}

  const panelActions = useMemo<ResponsiveOverlayPrimitiveActions>(
    () => ({
      close() {
        const latest = latestRef.current
        if (!latest.open) {
          return
        }
        latest.controllerOnOpenChange(
          false,
          createOverlayChangeEventDetails({ reason: "imperative-action" }),
        )
      },
      unmount() {
        const latest = latestRef.current
        if (!latest.open) {
          return
        }
        latest.controllerOnOpenChange(
          false,
          createOverlayChangeEventDetails({ reason: "imperative-action" }),
        )
      },
    }),
    [],
  )
  const panelActionsRef = useRef<ResponsiveOverlayPrimitiveActions | null>(
    panelActions,
  )
  const effectiveDrawerActionsRef =
    drawerActionsRefProp ?? actionsRefProp ?? internalActionsRef
  const effectiveSheetActionsRef =
    sheetActionsRefProp ?? actionsRefProp ?? internalActionsRef

  const closePrimitive = useCallback(() => {
    const current = latestRef.current.activeActionsRef.current
    if (current === null) {
      return false
    }
    current.close()
    return true
  }, [])

  const controller = useResponsiveOverlayController<
    ResponsiveInspectorSurface,
    ResponsiveInspectorChangeEventDetails,
    Payload,
    TBreakpoint
  >({
    responsive,
    nativeSurface: "panel",
    open,
    defaultOpen,
    onOpenChange: handleWrappedOpenChange,
    modal: resolveInspectorModalProp(modal),
    defaultModal: DEFAULT_INSPECTOR_MODAL,
    handle,
    triggerId,
    componentName: "ResponsiveInspector",
    actionsRef: actionsRefProp,
    closePrimitive,
    primitiveHandleAdapter: handleBridge.adapter,
  })

  const { resolved, compiled } = controller

  const hasVerticalDrawer = hasVerticalDrawerInTable(compiled)
  const shouldConfigureSnapPoints =
    effectiveSnapPoints.length > 0 &&
    (snapPointsProp !== undefined || hasVerticalDrawer)

  const stableSnapPointsArray = useMemo<InspectorSnapPoint[]>(
    () => [...effectiveSnapPoints],
    [effectiveSnapPoints],
  )

  const drawerSnapPointsConfig = useMemo<DrawerSnapPointsConfig | undefined>(
    () =>
      shouldConfigureSnapPoints
        ? {
            snapPoints: stableSnapPointsArray,
            snapPoint: activeSnapPoint,
            defaultSnapPoint: initialSnapPoint,
            onSnapPointChange: handleDrawerSnapPointChange,
            snapToSequentialPoints,
          }
        : undefined,
    [
      activeSnapPoint,
      handleDrawerSnapPointChange,
      initialSnapPoint,
      shouldConfigureSnapPoints,
      snapToSequentialPoints,
      stableSnapPointsArray,
    ],
  )

  const guardedSnapPointsProps = useDrawerSnapPointsGuard(
    drawerSnapPointsConfig,
    resolved,
    compiled,
    "ResponsiveInspector",
  )

  // Reset uncontrolled activeSnapPoint during render when `open` transitions
  // from true -> false (e.g. controlled `open={false}` or external handle close).
  const [prevOpen, setPrevOpen] = useState(controller.open)
  if (prevOpen !== controller.open) {
    setPrevOpen(controller.open)
    if (prevOpen && !controller.open && !isSnapPointControlled) {
      setUncontrolledSnapPoint(initialSnapPoint)
    }
  }

  const isVerticalSnapActive =
    resolved.surface === "drawer" &&
    "edge" in resolved &&
    isVerticalEdge(resolved.edge) &&
    effectiveSnapPoints.length > 0

  const panelPrimitiveHandle = useMemo<OverlayPrimitiveHandleLike<Payload>>(
    () => ({
      open() {
        const latest = latestRef.current
        if (latest.open) {
          return
        }
        latest.controllerOnOpenChange(
          true,
          createOverlayChangeEventDetails({ reason: "trigger-press" }),
        )
      },
      openWithPayload() {
        const latest = latestRef.current
        if (latest.open) {
          return
        }
        latest.controllerOnOpenChange(
          true,
          createOverlayChangeEventDetails({ reason: "none" }),
        )
      },
      close() {
        latestRef.current.controllerOnOpenChange(
          false,
          createOverlayChangeEventDetails({ reason: "imperative-action" }),
        )
      },
    }),
    [],
  )

  const drawerHandle =
    handle !== undefined && resolved.surface === "drawer"
      ? handle.getPrimitiveHandle("drawer", () =>
          DrawerPrimitive.createHandle(),
        )
      : undefined

  const sheetHandle =
    handle !== undefined && resolved.surface === "sheet"
      ? handle.getPrimitiveHandle("sheet", () => DialogPrimitive.createHandle())
      : undefined

  const activePrimitiveHandle: OverlayPrimitiveHandleLike<Payload> | null =
    resolved.surface === "panel"
      ? panelPrimitiveHandle
      : (drawerHandle ?? sheetHandle ?? null)

  useSyncOverlayPrimitiveHandle(handleBridge, activePrimitiveHandle)

  const activeActionsRef =
    resolved.surface === "drawer"
      ? effectiveDrawerActionsRef
      : resolved.surface === "sheet"
        ? effectiveSheetActionsRef
        : panelActionsRef

  useIsomorphicLayoutEffect(() => {
    panelActionsRef.current = resolved.surface === "panel" ? panelActions : null
    latestRef.current = {
      surface: resolved.surface,
      open: controller.open,
      controllerOnOpenChange: controller.onOpenChange,
      triggerRef: controller.contextValue.meta.triggerRef,
      handle,
      onOpenChange,
      onSnapPointChange: onSnapPointChangeProp,
      dismissBehavior,
      isSnapPointControlled,
      effectiveSnapPoints,
      activeSnapPoint,
      initialSnapPoint,
      isVerticalSnapActive,
      activeActionsRef,
    }
  })

  useIsomorphicLayoutEffect(() => {
    const targetActionsRef = actionsRefProp
    if (resolved.surface !== "panel" || targetActionsRef === undefined) {
      return
    }
    targetActionsRef.current = panelActions
    return () => {
      if (targetActionsRef.current === panelActions) {
        targetActionsRef.current = null
      }
    }
  }, [actionsRefProp, panelActions, resolved.surface])

  const notifyPanelOpenChangeComplete = useEffectEvent((nextOpen: boolean) => {
    onOpenChangeComplete?.(nextOpen)
  })

  const prevPanelOpenRef = useRef(controller.open)
  const prevPanelSurfaceRef = useRef<ResponsiveInspectorSurface>(
    resolved.surface,
  )
  useEffect(() => {
    const wasPanel = prevPanelSurfaceRef.current === "panel"
    prevPanelSurfaceRef.current = resolved.surface
    if (resolved.surface !== "panel" || !wasPanel) {
      prevPanelOpenRef.current = controller.open
      return
    }
    if (prevPanelOpenRef.current !== controller.open) {
      prevPanelOpenRef.current = controller.open
      notifyPanelOpenChangeComplete(controller.open)
    }
  }, [controller.open, resolved.surface])

  // Track controlled close focus restoration (including controlled `open={false}`
  // where `<aside>` unmounts before this layout effect executes).
  const prevOpenForFocusRef = useRef(controller.open)
  useIsomorphicLayoutEffect(() => {
    const wasOpen = prevOpenForFocusRef.current
    prevOpenForFocusRef.current = controller.open
    if (wasOpen && !controller.open) {
      const contentEl = contentElementRef.current
      const activeEl =
        contentEl?.ownerDocument?.activeElement ??
        (typeof document !== "undefined" ? document.activeElement : null)
      const wasInside =
        focusWasInsideOnCloseRef.current ||
        focusInsideContentRef.current ||
        (contentEl !== null &&
          activeEl !== null &&
          contentEl.contains(activeEl))
      focusWasInsideOnCloseRef.current = wasInside
      focusInsideContentRef.current = false
      if (latestRef.current.surface === "panel" && wasInside) {
        restorePanelTriggerFocus(true)
      }
    } else if (!wasOpen && controller.open) {
      focusWasInsideOnCloseRef.current = false
      restoredFocusOnCloseRef.current = false
    }
  }, [controller.open, restorePanelTriggerFocus])

  const setOpenAction = useCallback<ResponsiveInspectorActions["setOpen"]>(
    (nextOpen, reason = "none", event) => {
      latestRef.current.controllerOnOpenChange(
        nextOpen,
        createOverlayChangeEventDetails({ reason, event }),
      )
    },
    [],
  )

  const setSnapPointAction = useCallback(
    (nextSnapPoint: InspectorSnapPoint) => {
      applySnapPointChange(nextSnapPoint)
    },
    [applySnapPointChange],
  )

  const cycleSnapPointAction = useCallback(() => {
    const latest = latestRef.current
    const points = latest.effectiveSnapPoints
    if (points.length === 0) {
      return
    }
    const currentIndex = points.findIndex((point) =>
      Object.is(point, latest.activeSnapPoint),
    )
    const nextIndex =
      currentIndex === -1 ? 0 : (currentIndex + 1) % points.length
    const nextPoint = points[nextIndex]
    if (nextPoint !== undefined) {
      applySnapPointChange(nextPoint)
    }
  }, [applySnapPointChange])

  const minSnapPoint = effectiveSnapPoints[0]
  const maxSnapPoint = effectiveSnapPoints[effectiveSnapPoints.length - 1]
  const isAtMinSnapPoint =
    activeSnapPoint !== null &&
    minSnapPoint !== undefined &&
    Object.is(activeSnapPoint, minSnapPoint)
  const isExpanded =
    activeSnapPoint !== null &&
    (effectiveSnapPoints.length > 1
      ? maxSnapPoint !== undefined && Object.is(activeSnapPoint, maxSnapPoint)
      : activeSnapPoint === 1)

  const edge: EdgeDirection | undefined =
    "edge" in resolved ? resolved.edge : undefined

  const surfaceContextValue = useMemo<ResponsiveInspectorSurfaceValue>(
    () => ({
      surface: resolved.surface,
      edge,
    }),
    [edge, resolved.surface],
  )

  const internalActionsValue = useMemo<ResponsiveInspectorInternalActionsValue>(
    () => ({
      registerPanelTitleId,
      registerPanelDescriptionId,
      registerPanelId,
      registerFooter,
      setContentElement,
      setFocusInsideContent,
      getFocusWasInsideOnClose,
      setOpen: setOpenAction,
    }),
    [
      getFocusWasInsideOnClose,
      registerFooter,
      registerPanelDescriptionId,
      registerPanelId,
      registerPanelTitleId,
      setContentElement,
      setFocusInsideContent,
      setOpenAction,
    ],
  )

  const resolvedPanelId =
    contentPanelIdOverride ?? panelProps?.id ?? generatedPanelId
  const isPanelMounted = controller.open || Boolean(panelProps?.keepMounted)

  const panelMetaValue = useMemo<ResponsiveInspectorPanelMetaValue>(
    () => ({
      panelId: resolvedPanelId,
      isPanelMounted,
      panelProps,
      drawerInitialFocus,
      drawerFinalFocus,
      sheetInitialFocus,
      sheetFinalFocus,
      panelTitleId,
      panelDescriptionId,
    }),
    [
      drawerFinalFocus,
      drawerInitialFocus,
      isPanelMounted,
      panelDescriptionId,
      panelProps,
      panelTitleId,
      resolvedPanelId,
      sheetFinalFocus,
      sheetInitialFocus,
    ],
  )

  const inspectorContextValue = useMemo<ResponsiveInspectorContextValue>(
    () => ({
      state: {
        open: controller.open,
        surface: resolved.surface,
        edge,
        resolvedModal: controller.modal,
        dismissBehavior,
        snapPoints: effectiveSnapPoints,
        activeSnapPoint,
        isVerticalSnapActive,
        isExpanded,
        isAtMinSnapPoint,
        hasFooter: footerCount > 0,
      },
      actions: {
        setOpen: setOpenAction,
        setSnapPoint: setSnapPointAction,
        cycleSnapPoint: cycleSnapPointAction,
      },
    }),
    [
      activeSnapPoint,
      controller.modal,
      controller.open,
      cycleSnapPointAction,
      dismissBehavior,
      edge,
      effectiveSnapPoints,
      footerCount,
      isAtMinSnapPoint,
      isExpanded,
      isVerticalSnapActive,
      resolved.surface,
      setOpenAction,
      setSnapPointAction,
    ],
  )

  const renderedChildren = controller.renderPayloadChildren(children)

  // Always pass a non-undefined `snapPoint` to Base UI Drawer (`null` when
  // horizontal/inactive) so `useControlled` never switches controlled ->
  // uncontrolled during zero-unmount `drawer (bottom) <-> drawer (right)` morphs.
  const drawerControlledSnapPoint: InspectorSnapPoint | null =
    isVerticalSnapActive ? activeSnapPoint : null

  return (
    <ResponsiveOverlayProvider value={controller.contextValue}>
      <ResponsiveInspectorInternalActionsContext value={internalActionsValue}>
        <ResponsiveInspectorSurfaceContext value={surfaceContextValue}>
          <ResponsiveInspectorPanelMetaContext value={panelMetaValue}>
            <ResponsiveInspectorContext value={inspectorContextValue}>
              {resolved.surface === "panel" ? (
                renderedChildren
              ) : resolved.surface === "drawer" ? (
                <Drawer
                  {...restDrawerProps}
                  open={controller.open}
                  modal={controller.modal}
                  swipeDirection={resolved.swipeDirection}
                  showSwipeHandle={showSwipeHandle}
                  disablePointerDismissal={
                    drawerDisablePointerDismissal ?? disablePointerDismissal
                  }
                  onOpenChange={controller.onOpenChange}
                  onOpenChangeComplete={
                    drawerOnOpenChangeComplete ?? onOpenChangeComplete
                  }
                  actionsRef={effectiveDrawerActionsRef}
                  handle={drawerHandle}
                  triggerId={controller.triggerId}
                  defaultTriggerId={defaultTriggerId}
                  snapPoints={guardedSnapPointsProps.snapPoints}
                  snapPoint={drawerControlledSnapPoint}
                  defaultSnapPoint={guardedSnapPointsProps.defaultSnapPoint}
                  onSnapPointChange={guardedSnapPointsProps.onSnapPointChange}
                  snapToSequentialPoints={
                    guardedSnapPointsProps.snapToSequentialPoints
                  }
                >
                  {renderedChildren}
                </Drawer>
              ) : (
                <Sheet
                  {...restSheetProps}
                  open={controller.open}
                  modal={controller.modal}
                  disablePointerDismissal={
                    sheetDisablePointerDismissal ?? disablePointerDismissal
                  }
                  onOpenChange={controller.onOpenChange}
                  onOpenChangeComplete={
                    sheetOnOpenChangeComplete ?? onOpenChangeComplete
                  }
                  actionsRef={effectiveSheetActionsRef}
                  handle={sheetHandle}
                  triggerId={controller.triggerId}
                  defaultTriggerId={defaultTriggerId}
                >
                  {renderedChildren}
                </Sheet>
              )}
            </ResponsiveInspectorContext>
          </ResponsiveInspectorPanelMetaContext>
        </ResponsiveInspectorSurfaceContext>
      </ResponsiveInspectorInternalActionsContext>
    </ResponsiveOverlayProvider>
  )
}

function invokeBaseUIEventHandler<TEvent extends SyntheticEvent>(
  handler: ((event: BaseUIEvent<TEvent>) => void) | undefined,
  event: TEvent,
): boolean {
  if (handler === undefined) {
    return event.defaultPrevented
  }
  let prevented = false
  const baseUIEvent: BaseUIEvent<TEvent> = Object.create(event, {
    preventBaseUIHandler: {
      value: () => {
        prevented = true
      },
    },
    baseUIHandlerPrevented: {
      get: () => prevented,
    },
  })
  handler(baseUIEvent)
  return prevented || baseUIEvent.isDefaultPrevented() || event.defaultPrevented
}

function buildPanelButtonProps({
  nativeButton,
  render,
  disabled,
  type,
  tabIndex,
}: {
  readonly nativeButton: boolean | undefined
  readonly render: unknown
  readonly disabled: boolean | undefined
  readonly type: ComponentProps<"button">["type"]
  readonly tabIndex: number | undefined
}): {
  readonly htmlProps: ComponentProps<"button">
  readonly dataDisabled: "" | undefined
} {
  if (nativeButton === false) {
    return {
      htmlProps: {
        role: "button",
        tabIndex: disabled ? -1 : (tabIndex ?? 0),
        "aria-disabled": disabled ? "true" : undefined,
      },
      dataDisabled: disabled ? "" : undefined,
    }
  }
  if (render === undefined) {
    return {
      htmlProps: {
        type: type ?? "button",
        disabled,
        ...(tabIndex !== undefined ? { tabIndex } : {}),
      },
      dataDisabled: undefined,
    }
  }
  return {
    htmlProps: {
      ...(type !== undefined ? { type } : {}),
      ...(disabled !== undefined ? { disabled } : {}),
      ...(tabIndex !== undefined ? { tabIndex } : {}),
    },
    dataDisabled: undefined,
  }
}

function handleNonNativeButtonKeyDown(
  event: KeyboardEvent<HTMLButtonElement>,
  disabled: boolean,
): void {
  if (disabled) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault()
    }
    return
  }
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault()
    event.currentTarget.click()
  }
}

function ResponsiveInspectorPanelTrigger<Payload = unknown>({
  id,
  handle,
  isDetached,
  isOpen,
  ariaControls,
  onClick,
  onKeyDown,
  render,
  nativeButton,
  disabled,
  type,
  tabIndex,
  className,
  style,
  ref,
  children,
  onPanelToggle,
  ...rest
}: Omit<ResponsiveInspectorTriggerProps<Payload>, "payload" | "handle"> & {
  readonly handle: ResponsiveOverlayHandle<Payload> | undefined
  readonly isDetached: boolean
  readonly isOpen: boolean
  readonly ariaControls: string | undefined
  readonly onPanelToggle: (event: MouseEvent<HTMLButtonElement>) => void
}) {
  const isDisabled = Boolean(disabled)
  const isNonNativeButton = nativeButton === false
  const triggerState: DialogPrimitive.Trigger.State = {
    open: isOpen,
    disabled: isDisabled,
  }
  const resolvedClassName =
    typeof className === "function" ? className(triggerState) : className
  const resolvedStyle =
    typeof style === "function" ? style(triggerState) : style
  const resolvedRender: useRender.RenderProp | undefined =
    typeof render === "function"
      ? (renderProps) => render(renderProps, triggerState)
      : render

  const { htmlProps: buttonAccessibilityProps, dataDisabled } =
    buildPanelButtonProps({
      nativeButton,
      render,
      disabled,
      type,
      tabIndex,
    })

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (isDisabled) {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    if (invokeBaseUIEventHandler(onClick, event)) {
      return
    }
    if (isDetached && handle !== undefined) {
      const snapshot = handle.getSnapshot()
      if (
        snapshot.open &&
        id !== undefined &&
        snapshot.activeTriggerId === id
      ) {
        handle.close()
      } else {
        handle.open(id ?? null)
      }
      return
    }
    onPanelToggle(event)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (invokeBaseUIEventHandler(onKeyDown, event) || !isNonNativeButton) {
      return
    }
    handleNonNativeButtonKeyDown(event, isDisabled)
  }

  const mergedButtonProps = mergeProps<"button">(
    {
      id,
      "aria-expanded": isOpen,
      "aria-controls": ariaControls,
      ...buttonAccessibilityProps,
      className: resolvedClassName,
      style: resolvedStyle,
      onClick: handleClick,
      onKeyDown: handleKeyDown,
      children,
    },
    rest,
  )

  return useRender({
    defaultTagName: "button",
    render: resolvedRender,
    ref,
    props: {
      "data-slot": "responsive-inspector-trigger",
      "data-surface": "panel",
      "data-open": isOpen ? "" : undefined,
      "data-closed": !isOpen ? "" : undefined,
      "data-disabled": dataDisabled,
      ...mergedButtonProps,
    },
  })
}

function ResponsiveInspectorTrigger<Payload = unknown>({
  handle,
  id,
  payload,
  ref,
  ...props
}: ResponsiveInspectorTriggerProps<Payload>) {
  const overlayContext = useOptionalResponsiveOverlay()
  const internalActions = use(ResponsiveInspectorInternalActionsContext)
  const panelMeta = use(ResponsiveInspectorPanelMetaContext)
  const handleSnapshot = useResponsiveOverlayHandleSnapshot(handle)
  const {
    triggerId: resolvedId,
    triggerRef: mergedTriggerRef,
    isDetached,
  } = useDetachedOverlayTrigger<Payload, HTMLButtonElement>({
    handle,
    id,
    payload,
    overlayContext,
    userRef: ref,
  })

  if (overlayContext === null && handle === undefined) {
    throw new Error(
      "ResponsiveInspectorTrigger must be used within a ResponsiveInspector or provided a handle prop.",
    )
  }

  const { surface, edge } = resolveOverlayTriggerSurface({
    isDetached,
    overlayContext,
    handleSnapshot,
    isSurface: isResponsiveInspectorSurface,
    fallbackSurface: "panel",
  })

  const inlineOpen = overlayContext?.state.open ?? false
  const overlaySetOpen = overlayContext?.actions.setOpen
  const internalSetOpen = internalActions?.setOpen

  const handlePanelToggle = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      if (internalSetOpen !== undefined) {
        internalSetOpen(!inlineOpen, "trigger-press", event.nativeEvent)
        return
      }
      overlaySetOpen?.(!inlineOpen)
    },
    [inlineOpen, internalSetOpen, overlaySetOpen],
  )

  if (surface === "panel") {
    const isExpanded = isDetached
      ? handleSnapshot.open &&
        resolvedId !== undefined &&
        handleSnapshot.activeTriggerId === resolvedId
      : inlineOpen

    const ariaControls =
      panelMeta !== null && (isExpanded || panelMeta.isPanelMounted)
        ? panelMeta.panelId
        : undefined

    return (
      <ResponsiveInspectorPanelTrigger
        id={resolvedId}
        ref={mergedTriggerRef}
        handle={handle}
        isDetached={isDetached}
        isOpen={isExpanded}
        ariaControls={ariaControls}
        onPanelToggle={handlePanelToggle}
        {...props}
      />
    )
  }

  if (surface === "drawer") {
    const drawerHandle =
      handle !== undefined
        ? handle.getPrimitiveHandle("drawer", () =>
            DrawerPrimitive.createHandle(),
          )
        : undefined
    return (
      <DrawerTrigger
        ref={mergedTriggerRef}
        id={resolvedId}
        handle={drawerHandle}
        payload={payload}
        data-surface="drawer"
        data-edge={edge}
        {...props}
      />
    )
  }

  const sheetHandle =
    handle !== undefined
      ? handle.getPrimitiveHandle("sheet", () => DialogPrimitive.createHandle())
      : undefined
  return (
    <SheetTrigger
      ref={mergedTriggerRef}
      id={resolvedId}
      handle={sheetHandle}
      payload={payload}
      data-surface="sheet"
      data-edge={edge}
      {...props}
    />
  )
}

interface ResponsiveInspectorPanelContentProps {
  readonly isOpen: boolean
  readonly resolvedShowClose: boolean
  readonly className: string | undefined
  readonly style: CSSProperties | undefined
  readonly render: ResponsiveInspectorContentProps["render"]
  readonly contentProps: Omit<
    ResponsiveInspectorContentProps,
    | "showCloseButton"
    | "initialFocus"
    | "finalFocus"
    | "className"
    | "style"
    | "render"
    | "children"
    | "ref"
  >
  readonly mergedContentRef: (value: HTMLElement | null) => () => void
  readonly popupElementRef: RefObject<HTMLElement | null>
  readonly children: ReactNode
}

function ResponsiveInspectorPanelContent({
  isOpen,
  resolvedShowClose,
  className,
  style,
  render,
  contentProps,
  mergedContentRef,
  popupElementRef,
  children,
}: ResponsiveInspectorPanelContentProps) {
  const panelMeta = useResponsiveInspectorPanelMeta()
  const { registerPanelId, setFocusInsideContent } =
    useResponsiveInspectorInternalActions()
  const warnedMissingNameRef = useRef(false)

  const {
    side: panelSide = "right",
    keepMounted: _keepMounted,
    className: panelClassName,
    ref: panelRef,
    id: panelPropId,
    ...restPanelProps
  } = panelMeta.panelProps ?? {}

  const {
    id: contentIdProp,
    "aria-labelledby": ariaLabelledByProp,
    "aria-describedby": ariaDescribedByProp,
    ...restHtmlProps
  } = contentProps

  useIsomorphicLayoutEffect(() => {
    if (contentIdProp === undefined) {
      return
    }
    return registerPanelId(contentIdProp)
  }, [contentIdProp, registerPanelId])

  useEffect(() => {
    if (!isDevEnvironment() || !isOpen || warnedMissingNameRef.current) {
      return
    }

    const check = () => {
      if (warnedMissingNameRef.current) {
        return
      }
      const element = popupElementRef.current
      if (element === null) {
        return
      }
      if (!hasAccessibleDialogName(element)) {
        warnedMissingNameRef.current = true
        console.warn(
          "[shadcn-extended] ResponsiveInspector: Open panel `<aside>` is missing an accessible name. Render `<ResponsiveInspectorTitle>` or provide `aria-label` / `aria-labelledby` on `<ResponsiveInspectorContent>`.",
        )
      }
    }

    if (typeof requestAnimationFrame === "function") {
      const frameId = requestAnimationFrame(check)
      return () => {
        cancelAnimationFrame(frameId)
      }
    }

    check()
    return undefined
  }, [isOpen, popupElementRef])

  const combinedPanelRef = useMergedRefs<HTMLElement>(
    mergedContentRef,
    panelRef,
  )

  const handlePanelFocus = useCallback(() => {
    setFocusInsideContent(true)
  }, [setFocusInsideContent])

  const handlePanelBlur = useCallback(
    (event: FocusEvent<HTMLElement>) => {
      const nextTarget = event.relatedTarget
      if (
        !(nextTarget instanceof Node) ||
        !event.currentTarget.contains(nextTarget)
      ) {
        setFocusInsideContent(false)
      }
    },
    [setFocusInsideContent],
  )

  const panelState: ResponsiveInspectorContentState = {
    open: isOpen,
    transitionStatus: undefined,
  }
  const resolvedRender: useRender.RenderProp | undefined =
    typeof render === "function"
      ? (renderProps) => render(renderProps, panelState)
      : render

  const resolvedId = contentIdProp ?? panelPropId ?? panelMeta.panelId
  const resolvedAriaLabelledBy =
    ariaLabelledByProp ??
    restPanelProps["aria-labelledby"] ??
    panelMeta.panelTitleId ??
    undefined
  const resolvedAriaDescribedBy =
    ariaDescribedByProp ??
    restPanelProps["aria-describedby"] ??
    panelMeta.panelDescriptionId ??
    undefined

  const baseProps: ComponentProps<"div"> = {
    id: resolvedId,
    hidden: !isOpen,
    "aria-hidden": !isOpen ? true : undefined,
    "aria-labelledby": resolvedAriaLabelledBy,
    "aria-describedby": resolvedAriaDescribedBy,
    className: cn(
      "relative flex min-h-0 w-80 shrink-0 flex-col border-border bg-popover text-sm text-popover-foreground data-[side=left]:border-r data-[side=right]:border-l",
      panelClassName,
      className,
    ),
    style,
    onFocus: handlePanelFocus,
    onBlur: handlePanelBlur,
    children: (
      <ResponsiveInspectorHasCloseButtonContext value={resolvedShowClose}>
        <div
          data-slot="responsive-inspector-inner"
          data-surface="panel"
          data-edge={panelSide}
          className={cn(RESPONSIVE_OVERLAY_INNER_CLASS, "gap-4")}
        >
          {children}
        </div>
        {resolvedShowClose ? (
          <ResponsiveInspectorClose render={PANEL_CLOSE_BUTTON_RENDER}>
            {CLOSE_ICON}
            <span className="sr-only">Close</span>
          </ResponsiveInspectorClose>
        ) : null}
      </ResponsiveInspectorHasCloseButtonContext>
    ),
  }

  const mergedAsideProps = mergeProps<"div">(
    baseProps,
    restPanelProps,
    restHtmlProps,
  )

  return useRender({
    defaultTagName: "aside",
    render: resolvedRender,
    ref: combinedPanelRef,
    props: {
      "data-slot": "responsive-inspector-panel",
      "data-surface": "panel",
      "data-edge": panelSide,
      "data-side": panelSide,
      "data-open": isOpen ? "" : undefined,
      "data-closed": !isOpen ? "" : undefined,
      ...mergedAsideProps,
    },
  })
}

function ResponsiveInspectorContent({
  showCloseButton,
  initialFocus,
  finalFocus,
  className,
  style,
  render,
  children,
  ref,
  ...props
}: ResponsiveInspectorContentProps) {
  const { state: overlayState, meta } =
    useResponsiveOverlay<ResponsiveInspectorSurface>()
  const { surface, edge } = useResponsiveInspectorSurface()
  const { setContentElement, getFocusWasInsideOnClose } =
    useResponsiveInspectorInternalActions()
  const panelMeta = useResponsiveInspectorPanelMeta()
  const popupElementRef = useRef<HTMLElement | null>(null)

  const handlePopupRef = useCallback(
    (node: HTMLElement | null) => {
      popupElementRef.current = node
      setContentElement(node)
    },
    [setContentElement],
  )

  const mergedContentRef = useMergedRefs<HTMLElement>(handlePopupRef, ref)

  const { resolveFinalFocus, triggerRef } = meta
  const nonModalFinalFocus = useCallback<
    Exclude<
      ResponsiveOverlayFinalFocus,
      boolean | RefObject<HTMLElement | null> | undefined
    >
  >(
    (interactionType) => {
      const popupEl = popupElementRef.current
      const doc =
        popupEl?.ownerDocument ??
        (typeof document !== "undefined" ? document : null)
      const activeEl = doc?.activeElement ?? null
      const focusInsidePopup =
        popupEl !== null && activeEl !== null && popupEl.contains(activeEl)
      const focusDroppedToDocument =
        activeEl === null ||
        activeEl === doc?.body ||
        activeEl === doc?.documentElement
      const shouldRestore =
        focusInsidePopup ||
        (focusDroppedToDocument && getFocusWasInsideOnClose())

      if (!shouldRestore) {
        return false
      }
      const fallback = resolveFinalFocus()
      if (typeof fallback === "function") {
        return fallback(interactionType)
      }
      if (typeof fallback === "boolean") {
        return fallback
      }
      if (
        fallback !== undefined &&
        fallback !== null &&
        "current" in fallback
      ) {
        return fallback.current
      }
      const triggerEl = triggerRef.current
      if (triggerEl !== null && triggerEl.isConnected) {
        return triggerEl
      }
      return true
    },
    [getFocusWasInsideOnClose, resolveFinalFocus, triggerRef],
  )

  const resolvedShowClose = resolveShowCloseButton(showCloseButton, surface)

  if (surface === "panel") {
    if (!overlayState.open && !panelMeta.panelProps?.keepMounted) {
      return null
    }
    return (
      <ResponsiveInspectorPanelContent
        isOpen={overlayState.open}
        resolvedShowClose={resolvedShowClose}
        className={className}
        style={style}
        render={render}
        contentProps={props}
        mergedContentRef={mergedContentRef}
        popupElementRef={popupElementRef}
      >
        {children}
      </ResponsiveInspectorPanelContent>
    )
  }

  const isNonModal = overlayState.modal === false

  if (surface === "drawer") {
    const resolvedEdge = edge ?? "bottom"
    const effectiveInitialFocus =
      initialFocus ??
      panelMeta.drawerInitialFocus ??
      (isNonModal ? false : undefined)
    const effectiveFinalFocus =
      finalFocus ??
      panelMeta.drawerFinalFocus ??
      (isNonModal ? nonModalFinalFocus : undefined)

    return (
      <ResponsiveInspectorHasCloseButtonContext value={resolvedShowClose}>
        <ResponsiveDrawerContentShell
          ref={mergedContentRef}
          edge={resolvedEdge}
          innerDataSlot="responsive-inspector-inner"
          innerClassName="gap-4"
          initialFocus={effectiveInitialFocus}
          finalFocus={effectiveFinalFocus}
          componentName="ResponsiveInspector"
          className={className}
          style={style}
          render={render}
          {...props}
        >
          {children}
          {resolvedShowClose ? (
            <DrawerClose render={DRAWER_CLOSE_BUTTON_RENDER}>
              {CLOSE_ICON}
              <span className="sr-only">Close</span>
            </DrawerClose>
          ) : null}
        </ResponsiveDrawerContentShell>
      </ResponsiveInspectorHasCloseButtonContext>
    )
  }

  const resolvedEdge = edge ?? "right"
  const effectiveInitialFocus =
    initialFocus ??
    panelMeta.sheetInitialFocus ??
    (isNonModal ? false : undefined)
  const effectiveFinalFocus =
    finalFocus ??
    panelMeta.sheetFinalFocus ??
    (isNonModal ? nonModalFinalFocus : undefined)

  return (
    <ResponsiveInspectorHasCloseButtonContext value={resolvedShowClose}>
      <ResponsiveSheetContentShell
        ref={mergedContentRef}
        edge={resolvedEdge}
        modal={overlayState.modal}
        showCloseButton={resolvedShowClose}
        closeIcon={CLOSE_ICON}
        innerDataSlot="responsive-inspector-inner"
        innerClassName="gap-4"
        initialFocus={effectiveInitialFocus}
        finalFocus={effectiveFinalFocus}
        componentName="ResponsiveInspector"
        className={className}
        style={style}
        render={render}
        {...props}
      >
        {children}
      </ResponsiveSheetContentShell>
    </ResponsiveInspectorHasCloseButtonContext>
  )
}

function ResponsiveInspectorHeader({
  className,
  children,
  ...props
}: ResponsiveInspectorHeaderProps) {
  const { surface, edge } = useResponsiveInspectorSurface()
  const hasCloseButton = use(ResponsiveInspectorHasCloseButtonContext)

  if (surface === "panel") {
    return (
      <div
        data-slot="responsive-inspector-header"
        data-surface="panel"
        className={cn(
          "flex shrink-0 flex-col gap-0.5 p-4",
          hasCloseButton && "pe-12",
          className,
        )}
        {...props}
      >
        {children}
      </div>
    )
  }

  const clearanceChildren = hasCloseButton ? (
    <div className="flex flex-col gap-0.5 pe-8">{children}</div>
  ) : (
    children
  )

  if (surface === "drawer") {
    return (
      <DrawerHeader
        data-surface="drawer"
        data-edge={edge ?? "bottom"}
        className={className}
        {...props}
      >
        {clearanceChildren}
      </DrawerHeader>
    )
  }

  return (
    <SheetHeader
      data-surface="sheet"
      data-edge={edge ?? "right"}
      className={cn("shrink-0", className)}
      {...props}
    >
      {clearanceChildren}
    </SheetHeader>
  )
}

function ResponsiveInspectorPanelTitle({
  id: idProp,
  render,
  className,
  style,
  ...props
}: ResponsiveInspectorTitleProps) {
  const generatedId = useId()
  const resolvedId = idProp ?? generatedId
  const { registerPanelTitleId } = useResponsiveInspectorInternalActions()

  useIsomorphicLayoutEffect(() => {
    return registerPanelTitleId(resolvedId)
  }, [registerPanelTitleId, resolvedId])

  const resolvedStyle =
    typeof style === "function" ? style({}) : (style ?? undefined)

  return useRender({
    defaultTagName: "h2",
    render,
    props: {
      id: resolvedId,
      "data-slot": "responsive-inspector-title",
      "data-surface": "panel",
      className: cn(
        "font-heading text-base font-medium text-foreground",
        className,
      ),
      style: resolvedStyle,
      ...props,
    },
  })
}

function ResponsiveInspectorTitle(props: ResponsiveInspectorTitleProps) {
  const { surface, edge } = useResponsiveInspectorSurface()

  if (surface === "panel") {
    return <ResponsiveInspectorPanelTitle {...props} />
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

function ResponsiveInspectorPanelDescription({
  id: idProp,
  render,
  className,
  style,
  ...props
}: ResponsiveInspectorDescriptionProps) {
  const generatedId = useId()
  const resolvedId = idProp ?? generatedId
  const { registerPanelDescriptionId } = useResponsiveInspectorInternalActions()

  useIsomorphicLayoutEffect(() => {
    return registerPanelDescriptionId(resolvedId)
  }, [registerPanelDescriptionId, resolvedId])

  const resolvedStyle =
    typeof style === "function" ? style({}) : (style ?? undefined)

  return useRender({
    defaultTagName: "p",
    render,
    props: {
      id: resolvedId,
      "data-slot": "responsive-inspector-description",
      "data-surface": "panel",
      className: cn("text-sm text-muted-foreground", className),
      style: resolvedStyle,
      ...props,
    },
  })
}

function ResponsiveInspectorDescription(
  props: ResponsiveInspectorDescriptionProps,
) {
  const { surface, edge } = useResponsiveInspectorSurface()

  if (surface === "panel") {
    return <ResponsiveInspectorPanelDescription {...props} />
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

function ResponsiveInspectorBody({
  className,
  ...props
}: ResponsiveInspectorBodyProps) {
  const { surface, edge } = useResponsiveInspectorSurface()

  if (surface === "panel") {
    return (
      <ResponsiveOverlayBody
        dataSlot="responsive-inspector-body"
        data-surface="panel"
        className={cn("px-4 first:pt-4 last:pb-4", className)}
        {...props}
      />
    )
  }

  if (surface === "drawer") {
    return (
      <ResponsiveOverlayBody
        dataSlot="responsive-inspector-body"
        data-surface="drawer"
        data-edge={edge ?? "bottom"}
        className={cn("px-4 py-2", className)}
        {...props}
      />
    )
  }

  return (
    <ResponsiveOverlayBody
      dataSlot="responsive-inspector-body"
      data-surface="sheet"
      data-edge={edge ?? "right"}
      className={cn("px-4 first:pt-4 last:pb-4", className)}
      {...props}
    />
  )
}

function ResponsiveInspectorFooter({
  className,
  ...props
}: ResponsiveInspectorFooterProps) {
  const { surface, edge } = useResponsiveInspectorSurface()
  const { registerFooter } = useResponsiveInspectorInternalActions()

  useIsomorphicLayoutEffect(() => {
    return registerFooter()
  }, [registerFooter])

  if (surface === "panel") {
    return (
      <div
        data-slot="responsive-inspector-footer"
        data-surface="panel"
        className={cn("mt-auto flex shrink-0 flex-col gap-2 p-4", className)}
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
      className={cn("shrink-0", className)}
      {...props}
    />
  )
}

function ResponsiveInspectorPanelClose({
  render,
  nativeButton,
  onClick,
  onKeyDown,
  disabled,
  type,
  tabIndex,
  className,
  style,
  children,
  ...props
}: ResponsiveInspectorCloseProps) {
  const { setOpen } = useResponsiveInspectorInternalActions()
  const isDisabled = Boolean(disabled)
  const isNonNativeButton = nativeButton === false
  const closeState: DialogPrimitive.Close.State = {
    disabled: isDisabled,
  }
  const resolvedStyle =
    typeof style === "function" ? style(closeState) : (style ?? undefined)
  const resolvedRender: useRender.RenderProp | undefined =
    typeof render === "function"
      ? (renderProps) => render(renderProps, closeState)
      : render

  const { htmlProps: buttonAccessibilityProps, dataDisabled } =
    buildPanelButtonProps({
      nativeButton,
      render,
      disabled,
      type,
      tabIndex,
    })

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (isDisabled) {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    if (invokeBaseUIEventHandler(onClick, event)) {
      return
    }
    setOpen(false, "close-press", event.nativeEvent)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (invokeBaseUIEventHandler(onKeyDown, event) || !isNonNativeButton) {
      return
    }
    handleNonNativeButtonKeyDown(event, isDisabled)
  }

  const mergedCloseProps = mergeProps<"button">(
    {
      ...buttonAccessibilityProps,
      className,
      style: resolvedStyle,
      onClick: handleClick,
      onKeyDown: handleKeyDown,
      children,
    },
    props,
  )

  return useRender({
    defaultTagName: "button",
    render: resolvedRender,
    props: {
      "data-slot": "responsive-inspector-close",
      "data-surface": "panel",
      "data-disabled": dataDisabled,
      ...mergedCloseProps,
    },
  })
}

function ResponsiveInspectorClose(props: ResponsiveInspectorCloseProps) {
  const { surface, edge } = useResponsiveInspectorSurface()

  if (surface === "panel") {
    return <ResponsiveInspectorPanelClose {...props} />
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

export {
  ResponsiveInspector,
  ResponsiveInspectorBody,
  ResponsiveInspectorClose,
  ResponsiveInspectorContent,
  ResponsiveInspectorDescription,
  ResponsiveInspectorFooter,
  ResponsiveInspectorHeader,
  ResponsiveInspectorTitle,
  ResponsiveInspectorTrigger,
}
