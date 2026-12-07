"use client"

import {
  createContext,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type RefObject,
} from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import {
  ResponsiveOverlayProvider,
  createOverlayChangeEventDetails,
  hasVerticalDrawerInTable,
  isVerticalEdge,
  resolveAdaptedPointerDismissal,
  resolveFinalFocusTarget,
  resolveForcedNativeNonModal,
  useDrawerSnapPointsGuard,
  useIsomorphicLayoutEffect,
  useNativeOverlayLifecycle,
  useNonModalFocusRestoration,
  useOverlayPrimitiveHandleBridge,
  useOverlaySurfaceHandles,
  useResponsiveOverlayController,
  useTitleRegistry,
  type DrawerSnapPointsConfig,
  type OverlayPrimitiveHandleLike,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveOverlayPrimitiveActions,
  type ResponsiveSheetOptions,
} from "@/components/ui/responsive-overlay"
import { useRequiredContext } from "@/lib/react-utils"
import {
  warnDevOnce,
  type Breakpoint,
  type DrawerSwipeDirection,
  type EdgeDirection,
  type OverlayModalMode,
  type ResponsiveModalProp,
  type ResponsiveOverlayInput,
} from "@/lib/responsive-engine"
import {
  createResponsiveOverlayHandle,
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

export interface ResponsiveInspectorPanelProps extends Omit<
  ComponentProps<"aside">,
  "children"
> {
  readonly side?: "right" | "left" | undefined
  readonly keepMounted?: boolean | undefined
}

type DrawerSnapPointOptionKeys =
  | "snapPoints"
  | "snapPoint"
  | "defaultSnapPoint"
  | "onSnapPointChange"
  | "snapToSequentialPoints"

export type ResponsiveInspectorDrawerProps = Omit<
  ResponsiveDrawerOptions,
  DrawerSnapPointOptionKeys
>

export type ResponsiveInspectorSheetProps = ResponsiveSheetOptions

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

interface InspectorSnapPointValidationResult {
  readonly valid: readonly InspectorSnapPoint[]
  readonly invalid: readonly InspectorSnapPoint[]
}

const DEFAULT_INSPECTOR_SNAP_POINTS: readonly InspectorSnapPoint[] =
  Object.freeze([0.3, 0.6, 1])

const DEFAULT_INSPECTOR_MODAL: Readonly<
  Record<ResponsiveInspectorSurface, OverlayModalMode>
> = Object.freeze({
  panel: false,
  drawer: false,
  sheet: false,
})

const SNAP_POINT_UNIT_PATTERN = /^(?:\d+(?:\.\d+)?|\.\d+)(px|rem)$/
const warnedInvalidSnapPoints = new Set<string>()

/**
 * Validates whether a single snap point value uses a unit supported by Base UI
 * `Drawer` (`px`, `rem`, or a finite positive number). Rejects `dvh`, `%`,
 * non-positive, and non-finite values.
 */
function isValidInspectorSnapPoint(value: InspectorSnapPoint): boolean {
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
function validateInspectorSnapPoints(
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

type NonModalFinalFocusFn = Exclude<
  ResponsiveOverlayFinalFocus,
  boolean | RefObject<HTMLElement | null> | undefined
>

interface ResponsiveInspectorInternalActionsValue {
  readonly registerPanelTitleId: (id: string) => () => void
  readonly registerPanelDescriptionId: (id: string) => () => void
  readonly registerPanelId: (id: string) => () => void
  readonly registerPanelFinalFocus: (
    finalFocus: ResponsiveOverlayFinalFocus,
  ) => () => void
  readonly setContentElement: (element: HTMLElement | null) => void
  readonly nonModalFinalFocus: NonModalFinalFocusFn
  readonly getOpen: () => boolean
  readonly setOpen: ResponsiveInspectorActions["setOpen"]
}

interface ResponsiveInspectorPanelMetaValue {
  readonly defaultPanelId: string
  readonly panelId: string
  readonly isPanelMounted: boolean
  readonly panelProps: ResponsiveInspectorPanelProps | undefined
  readonly panelTitleId: string | null
  readonly panelDescriptionId: string | null
}

export interface InspectorPanelMetaSnapshot {
  readonly panelId: string | null
  readonly isPanelMounted: boolean
}

export interface InspectorPanelMetaStore {
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => InspectorPanelMetaSnapshot
  readonly getServerSnapshot: () => InspectorPanelMetaSnapshot
  readonly publish: (next: InspectorPanelMetaSnapshot) => void
}

export const EMPTY_INSPECTOR_PANEL_META_SNAPSHOT: InspectorPanelMetaSnapshot =
  Object.freeze({
    panelId: null,
    isPanelMounted: false,
  })

export function getInspectorPanelMetaStore<Payload = unknown>(
  handle: ResponsiveOverlayHandle<Payload>,
): InspectorPanelMetaStore {
  return handle.getPrimitiveHandle("inspector-panel-meta", () => {
    let snapshot: InspectorPanelMetaSnapshot =
      EMPTY_INSPECTOR_PANEL_META_SNAPSHOT
    const listeners = new Set<() => void>()
    return {
      subscribe(listener) {
        listeners.add(listener)
        return () => {
          listeners.delete(listener)
        }
      },
      getSnapshot: () => snapshot,
      getServerSnapshot: () => EMPTY_INSPECTOR_PANEL_META_SNAPSHOT,
      publish(next) {
        if (
          snapshot.panelId === next.panelId &&
          snapshot.isPanelMounted === next.isPanelMounted
        ) {
          return
        }
        snapshot = Object.freeze(next)
        for (const listener of [...listeners]) {
          if (listeners.has(listener)) {
            listener()
          }
        }
      },
    }
  })
}

export interface ResponsiveInspectorAdaptedRootValue {
  readonly open: boolean
  readonly modal: OverlayModalMode
  readonly swipeDirection: DrawerSwipeDirection | undefined
  readonly showSwipeHandle: boolean
  readonly drawerDisablePointerDismissal: boolean
  readonly sheetDisablePointerDismissal: boolean
  readonly onOpenChange: (
    open: boolean,
    eventDetails: ResponsiveInspectorChangeEventDetails,
  ) => void
  readonly onOpenChangeComplete: ((open: boolean) => void) | undefined
  readonly actionsRef: RefObject<ResponsiveOverlayPrimitiveActions | null>
  readonly drawerHandle: DrawerPrimitive.Handle<unknown> | undefined
  readonly sheetHandle: DialogPrimitive.Handle<unknown> | undefined
  readonly triggerId: string | null | undefined
  readonly defaultTriggerId: string | null | undefined
  readonly snapPointsProps: DrawerSnapPointsConfig
}

const ResponsiveInspectorContext =
  createContext<ResponsiveInspectorContextValue | null>(null)
export const ResponsiveInspectorInternalActionsContext =
  createContext<ResponsiveInspectorInternalActionsValue | null>(null)
export const ResponsiveInspectorPanelMetaContext =
  createContext<ResponsiveInspectorPanelMetaValue | null>(null)
export const ResponsiveInspectorAdaptedTriggerHandleContext =
  createContext<ResponsiveOverlayHandle<unknown> | null>(null)
const ResponsiveInspectorAdaptedRootContext =
  createContext<ResponsiveInspectorAdaptedRootValue | null>(null)

export function useResponsiveInspectorAdaptedRoot(): ResponsiveInspectorAdaptedRootValue {
  return useRequiredContext(
    ResponsiveInspectorAdaptedRootContext,
    "ResponsiveInspector parts",
    "<ResponsiveInspector>",
  )
}

export function useResponsiveInspectorInternalActions(): ResponsiveInspectorInternalActionsValue {
  return useRequiredContext(
    ResponsiveInspectorInternalActionsContext,
    "ResponsiveInspector parts",
    "<ResponsiveInspector>",
  )
}

export function useResponsiveInspectorPanelMeta(): ResponsiveInspectorPanelMetaValue {
  return useRequiredContext(
    ResponsiveInspectorPanelMetaContext,
    "ResponsiveInspector parts",
    "<ResponsiveInspector>",
  )
}

export function useResponsiveInspector(): ResponsiveInspectorContextValue {
  return useRequiredContext(
    ResponsiveInspectorContext,
    "useResponsiveInspector",
    "a ResponsiveInspector",
  )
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

interface InspectorLatestSnapshot {
  readonly surface: ResponsiveInspectorSurface
  readonly open: boolean
  readonly isOpenControlled: boolean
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
  disablePointerDismissal,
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
  const panelIdRegistry = useTitleRegistry()

  const rawSnapPoints = snapPointsProp ?? DEFAULT_INSPECTOR_SNAP_POINTS
  const snapValidation = useMemo(
    () => validateInspectorSnapPoints(rawSnapPoints),
    [rawSnapPoints],
  )
  const effectiveSnapPoints = snapValidation.valid

  useEffect(() => {
    if (snapValidation.invalid.length === 0) {
      return
    }
    const formatted = snapValidation.invalid
      .map((entry) => JSON.stringify(entry))
      .join(", ")
    warnDevOnce(
      warnedInvalidSnapPoints,
      formatted,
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

  const panelTitleRegistry = useTitleRegistry()
  const panelDescriptionRegistry = useTitleRegistry()

  const contentElementRef = useRef<HTMLElement | null>(null)
  const panelFinalFocusEntryRef = useRef<{
    readonly owner: symbol
    readonly finalFocus: ResponsiveOverlayFinalFocus
  } | null>(null)

  const setContentElement = useCallback((element: HTMLElement | null) => {
    contentElementRef.current = element
  }, [])

  const registerPanelFinalFocus = useCallback(
    (finalFocus: ResponsiveOverlayFinalFocus) => {
      const owner = Symbol("inspector-panel-final-focus")
      panelFinalFocusEntryRef.current = { owner, finalFocus }
      return () => {
        if (panelFinalFocusEntryRef.current?.owner === owner) {
          panelFinalFocusEntryRef.current = null
        }
      }
    },
    [],
  )

  const isOpenControlled = open !== undefined
  const suppressCloseSnapResetRef = useRef<boolean>(false)

  const latestRef = useRef<InspectorLatestSnapshot>({
    surface: "panel",
    open: false,
    isOpenControlled,
    onOpenChange,
    onSnapPointChange: onSnapPointChangeProp,
    dismissBehavior,
    isSnapPointControlled,
    effectiveSnapPoints,
    activeSnapPoint,
    initialSnapPoint,
    isVerticalSnapActive: false,
  })

  const getOpen = useCallback(() => {
    return latestRef.current.open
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
      if (suppressCloseSnapResetRef.current) {
        suppressCloseSnapResetRef.current = false
        details.cancel()
        return
      }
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
        latest.isVerticalSnapActive &&
        (eventDetails.reason === "escape-key" ||
          eventDetails.reason === "close-watcher")
      ) {
        eventDetails.cancel()
        const peekPoint = latest.effectiveSnapPoints[0]
        if (
          peekPoint !== undefined &&
          !Object.is(latest.activeSnapPoint, peekPoint)
        ) {
          applySnapPointChange(peekPoint, eventDetails.event)
        }
        return
      }

      if (nextOpen) {
        suppressCloseSnapResetRef.current = false
      }

      latest.onOpenChange?.(nextOpen, eventDetails)
      if (eventDetails.isCanceled) {
        return
      }

      if (!nextOpen && latest.isOpenControlled) {
        // Guard Base UI DrawerRoot.mjs synchronous snap-point reset on
        // rejected controlled `open={true}` close requests (`CODING_STANDARDS §8`).
        suppressCloseSnapResetRef.current = true
        queueMicrotask(() => {
          suppressCloseSnapResetRef.current = false
        })
      }
    },
    [applySnapPointChange],
  )

  const handleBridge = useOverlayPrimitiveHandleBridge<Payload>(handle)

  const {
    showSwipeHandle = true,
    disablePointerDismissal: drawerDisablePointerDismissal,
  } = drawerProps ?? {}

  const { disablePointerDismissal: sheetDisablePointerDismissal } =
    sheetProps ?? {}

  const effectiveModal = useMemo(
    () => resolveForcedNativeNonModal(modal, "panel"),
    [modal],
  )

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
    modal: effectiveModal,
    defaultModal: DEFAULT_INSPECTOR_MODAL,
    handle,
    triggerId,
    defaultTriggerId,
    componentName: "ResponsiveInspector",
    actionsRef: actionsRefProp,
    primitiveHandleAdapter: handleBridge.adapter,
  })

  const {
    resolved,
    compiled,
    onOpenChange: controllerOnOpenChange,
  } = controller
  const {
    getTriggerElement,
    resolveFinalFocus: overlayResolveFinalFocus,
    triggerRef: overlayTriggerRef,
  } = controller.contextValue.meta

  const handleNativeClose = useCallback(() => {
    controllerOnOpenChange(
      false,
      createOverlayChangeEventDetails({ reason: "imperative-action" }),
    )
  }, [controllerOnOpenChange])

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
        if (latestRef.current.open) {
          return
        }
        controllerOnOpenChange(
          true,
          createOverlayChangeEventDetails({ reason: "trigger-press" }),
        )
      },
      openWithPayload() {
        if (latestRef.current.open) {
          return
        }
        controllerOnOpenChange(
          true,
          createOverlayChangeEventDetails({ reason: "none" }),
        )
      },
      close() {
        controllerOnOpenChange(
          false,
          createOverlayChangeEventDetails({ reason: "imperative-action" }),
        )
      },
    }),
    [controllerOnOpenChange],
  )

  const [fallbackHandle] = useState(() =>
    createResponsiveOverlayHandle<Payload>(),
  )
  const effectiveAdaptedHandle = handle ?? fallbackHandle

  const { drawerHandle, sheetHandle } = useOverlaySurfaceHandles({
    handle,
    bridge: handleBridge,
    surface: resolved.surface,
    nativeHandle:
      resolved.surface === "panel" ? panelPrimitiveHandle : undefined,
  })

  const effectiveDrawerHandle =
    resolved.surface === "drawer"
      ? (drawerHandle ??
        fallbackHandle.getPrimitiveHandle("drawer", () =>
          DrawerPrimitive.createHandle<Payload>(),
        ))
      : undefined
  const effectiveSheetHandle =
    resolved.surface === "sheet"
      ? (sheetHandle ??
        fallbackHandle.getPrimitiveHandle("sheet", () =>
          DialogPrimitive.createHandle<Payload>(),
        ))
      : undefined

  useIsomorphicLayoutEffect(() => {
    latestRef.current = {
      surface: resolved.surface,
      open: controller.open,
      isOpenControlled,
      onOpenChange,
      onSnapPointChange: onSnapPointChangeProp,
      dismissBehavior,
      isSnapPointControlled,
      effectiveSnapPoints,
      activeSnapPoint,
      initialSnapPoint,
      isVerticalSnapActive,
    }
  }, [
    activeSnapPoint,
    controller.open,
    dismissBehavior,
    effectiveSnapPoints,
    initialSnapPoint,
    isOpenControlled,
    isSnapPointControlled,
    isVerticalSnapActive,
    onOpenChange,
    onSnapPointChangeProp,
    resolved.surface,
  ])

  useNativeOverlayLifecycle({
    isNativeSurface: resolved.surface === "panel",
    open: controller.open,
    actionsRef: controller.actionsRef,
    onClose: handleNativeClose,
    onOpenChangeComplete,
  })

  const getFallbackElement = useCallback(
    () =>
      resolved.surface === "panel"
        ? (getTriggerElement?.() ?? overlayTriggerRef.current ?? null)
        : handle !== undefined
          ? null
          : overlayTriggerRef.current,
    [getTriggerElement, handle, overlayTriggerRef, resolved.surface],
  )

  const resolveAdaptedFallback = useCallback(
    () => overlayResolveFinalFocus(),
    [overlayResolveFinalFocus],
  )

  const panelFinalFocus = useCallback<NonModalFinalFocusFn>(
    (interactionType) => {
      const entry = panelFinalFocusEntryRef.current?.finalFocus
      if (entry === undefined) {
        return true
      }
      return resolveFinalFocusTarget(
        entry,
        getTriggerElement?.() ?? overlayTriggerRef.current ?? null,
        interactionType,
      )
    },
    [getTriggerElement, overlayTriggerRef],
  )

  const { nonModalFinalFocus } = useNonModalFocusRestoration({
    open: controller.open,
    isNativeSurface: resolved.surface === "panel",
    contentRef: contentElementRef,
    finalFocus: panelFinalFocus,
    getFallbackElement,
    resolveAdaptedFallback,
    deferNativeFocus: true,
    preventScroll: true,
  })

  const setOpenAction = useCallback<ResponsiveInspectorActions["setOpen"]>(
    (nextOpen, reason = "none", event) => {
      controllerOnOpenChange(
        nextOpen,
        createOverlayChangeEventDetails({ reason, event }),
      )
    },
    [controllerOnOpenChange],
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
    maxSnapPoint !== undefined &&
    Object.is(activeSnapPoint, maxSnapPoint)

  const edge: EdgeDirection | undefined =
    "edge" in resolved ? resolved.edge : undefined

  const internalActionsValue = useMemo<ResponsiveInspectorInternalActionsValue>(
    () => ({
      registerPanelTitleId: panelTitleRegistry.registerTitle,
      registerPanelDescriptionId: panelDescriptionRegistry.registerTitle,
      registerPanelId: panelIdRegistry.registerTitle,
      registerPanelFinalFocus,
      setContentElement,
      nonModalFinalFocus,
      getOpen,
      setOpen: setOpenAction,
    }),
    [
      getOpen,
      nonModalFinalFocus,
      panelDescriptionRegistry.registerTitle,
      panelIdRegistry.registerTitle,
      panelTitleRegistry.registerTitle,
      registerPanelFinalFocus,
      setContentElement,
      setOpenAction,
    ],
  )

  const defaultPanelId = panelProps?.id ?? generatedPanelId
  const resolvedPanelId = panelIdRegistry.titleId ?? defaultPanelId
  const isPanelMounted = controller.open || Boolean(panelProps?.keepMounted)

  useIsomorphicLayoutEffect(() => {
    if (handle === undefined) {
      return
    }
    getInspectorPanelMetaStore(handle).publish({
      panelId: resolvedPanelId,
      isPanelMounted: resolved.surface === "panel" && isPanelMounted,
    })
  }, [handle, isPanelMounted, resolved.surface, resolvedPanelId])

  useIsomorphicLayoutEffect(() => {
    if (handle === undefined) {
      return
    }
    const store = getInspectorPanelMetaStore(handle)
    return () => {
      store.publish(EMPTY_INSPECTOR_PANEL_META_SNAPSHOT)
    }
  }, [handle])

  const panelMetaValue = useMemo<ResponsiveInspectorPanelMetaValue>(
    () => ({
      defaultPanelId,
      panelId: resolvedPanelId,
      isPanelMounted,
      panelProps,
      panelTitleId: panelTitleRegistry.titleId,
      panelDescriptionId: panelDescriptionRegistry.titleId,
    }),
    [
      defaultPanelId,
      isPanelMounted,
      panelDescriptionRegistry.titleId,
      panelProps,
      panelTitleRegistry.titleId,
      resolvedPanelId,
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

  const {
    drawerDisablePointerDismissal: resolvedDrawerDisablePointerDismissal,
    sheetDisablePointerDismissal: resolvedSheetDisablePointerDismissal,
  } = resolveAdaptedPointerDismissal({
    drawerDisablePointerDismissal,
    sheetDisablePointerDismissal,
    disablePointerDismissal,
    modal: controller.modal,
  })

  const swipeDirection: DrawerSwipeDirection | undefined =
    resolved.surface === "drawer" ? resolved.swipeDirection : undefined

  const adaptedRootValue = useMemo<ResponsiveInspectorAdaptedRootValue>(
    () => ({
      open: controller.open,
      modal: controller.modal,
      swipeDirection,
      showSwipeHandle,
      drawerDisablePointerDismissal: resolvedDrawerDisablePointerDismissal,
      sheetDisablePointerDismissal: resolvedSheetDisablePointerDismissal,
      onOpenChange: controller.onOpenChange,
      onOpenChangeComplete,
      actionsRef: controller.actionsRef,
      drawerHandle: effectiveDrawerHandle as
        DrawerPrimitive.Handle<unknown> | undefined,
      sheetHandle: effectiveSheetHandle as
        DialogPrimitive.Handle<unknown> | undefined,
      triggerId: controller.triggerId,
      defaultTriggerId,
      snapPointsProps: {
        ...guardedSnapPointsProps,
        snapPoint: drawerControlledSnapPoint,
      },
    }),
    [
      controller.actionsRef,
      controller.modal,
      controller.onOpenChange,
      controller.open,
      controller.triggerId,
      defaultTriggerId,
      drawerControlledSnapPoint,
      effectiveDrawerHandle,
      effectiveSheetHandle,
      guardedSnapPointsProps,
      onOpenChangeComplete,
      resolvedDrawerDisablePointerDismissal,
      resolvedSheetDisablePointerDismissal,
      showSwipeHandle,
      swipeDirection,
    ],
  )

  // Keep renderedChildren at a single invariant fiber position across
  // `"panel" <-> "drawer" <-> "sheet"` so sibling canvas subtrees never
  // remount on Breakpoint Surface swaps. ResponsiveInspectorContent mounts
  // ResponsiveAdaptedOverlayRoot on adapted Surfaces and binds triggers via
  // effectiveAdaptedHandle.
  return (
    <ResponsiveOverlayProvider value={controller.contextValue}>
      <ResponsiveInspectorInternalActionsContext value={internalActionsValue}>
        <ResponsiveInspectorPanelMetaContext value={panelMetaValue}>
          <ResponsiveInspectorAdaptedTriggerHandleContext
            value={effectiveAdaptedHandle as ResponsiveOverlayHandle<unknown>}
          >
            <ResponsiveInspectorAdaptedRootContext value={adaptedRootValue}>
              <ResponsiveInspectorContext value={inspectorContextValue}>
                {renderedChildren}
              </ResponsiveInspectorContext>
            </ResponsiveInspectorAdaptedRootContext>
          </ResponsiveInspectorAdaptedTriggerHandleContext>
        </ResponsiveInspectorPanelMetaContext>
      </ResponsiveInspectorInternalActionsContext>
    </ResponsiveOverlayProvider>
  )
}
