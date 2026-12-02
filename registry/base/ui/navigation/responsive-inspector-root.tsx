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
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { XIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Drawer } from "@/components/ui/drawer"
import {
  ResponsiveOverlayProvider,
  createOverlayChangeEventDetails,
  hasVerticalDrawerInTable,
  isDevEnvironment,
  isVerticalEdge,
  useDrawerSnapPointsGuard,
  useIsomorphicLayoutEffect,
  useOverlayPrimitiveHandleBridge,
  useResponsiveOverlayController,
  useSyncOverlayPrimitiveHandle,
  type DrawerSnapPointsConfig,
  type OverlayPrimitiveHandleLike,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayPrimitiveActions,
  type ResponsiveSheetOptions,
} from "@/components/ui/responsive-overlay"
import { Sheet } from "@/components/ui/sheet"
import type {
  Breakpoint,
  EdgeDirection,
  OverlayModalMode,
  ResponsiveModalProp,
  ResponsiveOverlayInput,
} from "@/lib/responsive-engine"
import type {
  ResponsiveOverlayHandle,
  ResponsiveOverlayPayloadRenderFn,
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

export const CLOSE_ICON = <XIcon aria-hidden="true" />

export const PANEL_CLOSE_BUTTON_RENDER = (
  <Button
    variant="ghost"
    size="icon-sm"
    className="absolute top-3 right-3 pointer-coarse:after:absolute pointer-coarse:after:-inset-2"
  />
)

export const DRAWER_CLOSE_BUTTON_RENDER = (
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
export const ResponsiveInspectorInternalActionsContext =
  createContext<ResponsiveInspectorInternalActionsValue | null>(null)
export const ResponsiveInspectorPanelMetaContext =
  createContext<ResponsiveInspectorPanelMetaValue | null>(null)
export const ResponsiveInspectorHasCloseButtonContext =
  createContext<boolean>(false)

export function useResponsiveInspectorSurface(): ResponsiveInspectorSurfaceValue {
  const context = use(ResponsiveInspectorSurfaceContext)
  if (context === null) {
    throw new Error(
      "ResponsiveInspector parts must be rendered inside <ResponsiveInspector>.",
    )
  }
  return context
}

export function useResponsiveInspectorInternalActions(): ResponsiveInspectorInternalActionsValue {
  const context = use(ResponsiveInspectorInternalActionsContext)
  if (context === null) {
    throw new Error(
      "ResponsiveInspector parts must be rendered inside <ResponsiveInspector>.",
    )
  }
  return context
}

export function useResponsiveInspectorPanelMeta(): ResponsiveInspectorPanelMetaValue {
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

export function isResponsiveInspectorSurface(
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

export function resolveShowCloseButton(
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

export function ResponsiveInspector<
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
