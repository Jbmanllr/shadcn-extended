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

export type SysthemeInspectorSurface = "panel" | "drawer" | "sheet"

export type InspectorSnapPoint = number | string

/**
 * Dismissal policy for `SysthemeInspector`.
 *
 * - `"dismissible"` (default): swiping past the lowest snap point or pressing
 *   `Escape` closes the inspector.
 * - `"peek-locked"`: applies specifically to vertical snap-point **Drawer**
 *   **Surfaces** (`edge="bottom"` or `"top"` with configured `snapPoints`),
 *   preventing swipe-to-dismiss below the minimum peek point and stepping back
 *   to the minimum peek point on `Escape` while still allowing explicit
 *   `<SysthemeInspectorClose>` and controlled `open={false}` dismissal. On
 *   **Panel**, **Sheet**, and horizontal **Drawer** **Surfaces**,
 *   `"peek-locked"` has no peek-locking effect and standard dismissal applies.
 */
export type InspectorDismissBehavior = "dismissible" | "peek-locked"

export type SysthemeInspectorChangeEventDetails =
  | DialogPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | ResponsiveOverlayChangeEventDetails

export interface SysthemeInspectorState {
  readonly open: boolean
  readonly surface: SysthemeInspectorSurface
  readonly edge: EdgeDirection | undefined
  readonly resolvedModal: OverlayModalMode
  readonly dismissBehavior: InspectorDismissBehavior
  readonly snapPoints: readonly InspectorSnapPoint[]
  readonly activeSnapPoint: InspectorSnapPoint | null
  readonly isVerticalSnapActive: boolean
  readonly isExpanded: boolean
  readonly isAtMinSnapPoint: boolean
}

export interface SysthemeInspectorActions {
  readonly setOpen: (
    nextOpen: boolean,
    reason?: "trigger-press" | "close-press" | "none",
    event?: Event,
  ) => void
  readonly setSnapPoint: (nextSnapPoint: InspectorSnapPoint) => void
  readonly cycleSnapPoint: () => void
}

export interface SysthemeInspectorContextValue {
  readonly state: SysthemeInspectorState
  readonly actions: SysthemeInspectorActions
}

export interface SysthemeInspectorPanelProps extends Omit<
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

export type SysthemeInspectorDrawerProps = Omit<
  ResponsiveDrawerOptions,
  DrawerSnapPointOptionKeys
>

export type SysthemeInspectorSheetProps = ResponsiveSheetOptions

export interface SysthemeInspectorProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> {
  readonly responsive?: ResponsiveOverlayInput<"panel", TBreakpoint> | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: SysthemeInspectorChangeEventDetails,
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
  /**
   * Controls whether swiping past the minimum snap point or pressing `Escape`
   * dismisses the inspector or locks it at the minimum peek point.
   * `"peek-locked"` applies specifically to vertical snap-point **Drawer**
   * **Surfaces** (`edge="bottom"` or `"top"`); **Panel**, **Sheet**, and
   * horizontal **Drawer** **Surfaces** dismiss normally.
   * @default "dismissible"
   */
  readonly dismissBehavior?: InspectorDismissBehavior | undefined
  readonly actionsRef?:
    RefObject<ResponsiveOverlayPrimitiveActions | null> | undefined
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly panelProps?: SysthemeInspectorPanelProps | undefined
  readonly drawerProps?: SysthemeInspectorDrawerProps | undefined
  readonly sheetProps?: SysthemeInspectorSheetProps | undefined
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
  Record<SysthemeInspectorSurface, OverlayModalMode>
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
 * Serializes `snapPoints` into a collision-free, type-tagged primitive key
 * (distinguishing numeric entries like `0.3` from string entries like `"0.3"`)
 * so inline array literals with unchanged values preserve memoized references.
 */
function getSnapPointsSignature(
  snapPoints: readonly InspectorSnapPoint[],
): string {
  let signature = ""
  for (let i = 0; i < snapPoints.length; i += 1) {
    const point = snapPoints[i]
    if (i > 0) {
      signature += "\0"
    }
    signature +=
      typeof point === "number"
        ? `n:${Object.is(point, -0) ? "-0" : String(point)}`
        : `s:${JSON.stringify(point)}`
  }
  return signature
}

/**
 * Reconstructs `snapPoints` entries from a type-tagged signature produced by
 * `getSnapPointsSignature`, preserving exact string whitespace and numeric
 * values (including `NaN`, `-0`, and `Infinity`) for validation and warnings.
 */
function parseSnapPointsSignature(
  signature: string,
): readonly InspectorSnapPoint[] {
  if (signature.length === 0) {
    return []
  }
  return signature.split("\0").map((token) => {
    if (token.startsWith("n:")) {
      return Number(token.slice(2))
    }
    return JSON.parse(token.slice(2)) as string
  })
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

interface SysthemeInspectorInternalActionsValue {
  readonly registerPanelTitleId: (id: string) => () => void
  readonly registerPanelDescriptionId: (id: string) => () => void
  readonly registerPanelId: (id: string) => () => void
  readonly registerPanelFinalFocus: (
    finalFocus: ResponsiveOverlayFinalFocus,
  ) => () => void
  readonly setContentElement: (element: HTMLElement | null) => void
  readonly nonModalFinalFocus: NonModalFinalFocusFn
  readonly getOpen: () => boolean
  readonly setOpen: (
    nextOpen: boolean,
    reason?: "trigger-press" | "close-press" | "none",
    event?: Event,
    trigger?: Element,
  ) => void
}

interface SysthemeInspectorPanelMetaValue {
  readonly defaultPanelId: string
  readonly panelId: string
  readonly isPanelMounted: boolean
  readonly panelProps: SysthemeInspectorPanelProps | undefined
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

export interface SysthemeInspectorAdaptedRootValue {
  readonly open: boolean
  readonly modal: OverlayModalMode
  readonly swipeDirection: DrawerSwipeDirection | undefined
  readonly showSwipeHandle: boolean
  readonly drawerDisablePointerDismissal: boolean
  readonly sheetDisablePointerDismissal: boolean
  readonly onOpenChange: (
    open: boolean,
    eventDetails: SysthemeInspectorChangeEventDetails,
  ) => void
  readonly onOpenChangeComplete: ((open: boolean) => void) | undefined
  readonly actionsRef: RefObject<ResponsiveOverlayPrimitiveActions | null>
  readonly drawerHandle: DrawerPrimitive.Handle<unknown> | undefined
  readonly sheetHandle: DialogPrimitive.Handle<unknown> | undefined
  readonly triggerId: string | null | undefined
  readonly defaultTriggerId: string | null | undefined
  readonly snapPointsProps: DrawerSnapPointsConfig
}

const SysthemeInspectorStateContext =
  createContext<SysthemeInspectorState | null>(null)
const SysthemeInspectorActionsContext =
  createContext<SysthemeInspectorActions | null>(null)
export const SysthemeInspectorInternalActionsContext =
  createContext<SysthemeInspectorInternalActionsValue | null>(null)
export const SysthemeInspectorPanelMetaContext =
  createContext<SysthemeInspectorPanelMetaValue | null>(null)
export const SysthemeInspectorAdaptedTriggerHandleContext =
  createContext<ResponsiveOverlayHandle<unknown> | null>(null)
const SysthemeInspectorAdaptedRootContext =
  createContext<SysthemeInspectorAdaptedRootValue | null>(null)

export function useSysthemeInspectorAdaptedRoot(): SysthemeInspectorAdaptedRootValue {
  return useRequiredContext(
    SysthemeInspectorAdaptedRootContext,
    "SysthemeInspector parts",
    "<SysthemeInspector>",
  )
}

export function useSysthemeInspectorInternalActions(): SysthemeInspectorInternalActionsValue {
  return useRequiredContext(
    SysthemeInspectorInternalActionsContext,
    "SysthemeInspector parts",
    "<SysthemeInspector>",
  )
}

export function useSysthemeInspectorPanelMeta(): SysthemeInspectorPanelMetaValue {
  return useRequiredContext(
    SysthemeInspectorPanelMetaContext,
    "SysthemeInspector parts",
    "<SysthemeInspector>",
  )
}

/**
 * Subscribes only to stable `SysthemeInspector` actions (`setOpen`,
 * `setSnapPoint`, `cycleSnapPoint`) without re-rendering when volatile `open`,
 * `surface`, or `activeSnapPoint` state changes.
 */
export function useSysthemeInspectorActions(): SysthemeInspectorActions {
  return useRequiredContext(
    SysthemeInspectorActionsContext,
    "useSysthemeInspectorActions",
    "a SysthemeInspector",
  )
}

export function useSysthemeInspector(): SysthemeInspectorContextValue {
  const state = useRequiredContext(
    SysthemeInspectorStateContext,
    "useSysthemeInspector",
    "a SysthemeInspector",
  )
  const actions = useRequiredContext(
    SysthemeInspectorActionsContext,
    "useSysthemeInspector",
    "a SysthemeInspector",
  )
  return useMemo(() => ({ state, actions }), [actions, state])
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
  readonly open: boolean
  readonly isOpenControlled: boolean
  readonly onOpenChange:
    | ((
        open: boolean,
        eventDetails: SysthemeInspectorChangeEventDetails,
      ) => void)
    | undefined
  readonly onSnapPointChange:
    DrawerPrimitive.Root.Props["onSnapPointChange"] | undefined
  readonly dismissBehavior: InspectorDismissBehavior
  readonly isSnapPointControlled: boolean
  readonly effectiveSnapPoints: readonly InspectorSnapPoint[]
  readonly activeSnapPoint: InspectorSnapPoint | null
  readonly isVerticalSnapActive: boolean
}

export function SysthemeInspector<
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
}: SysthemeInspectorProps<Payload, TBreakpoint>) {
  const generatedPanelId = useId()
  const panelIdRegistry = useTitleRegistry()

  const rawSnapPoints = snapPointsProp ?? DEFAULT_INSPECTOR_SNAP_POINTS
  const snapPointsSignature = getSnapPointsSignature(rawSnapPoints)
  const snapValidation = useMemo(
    () =>
      validateInspectorSnapPoints(
        parseSnapPointsSignature(snapPointsSignature),
      ),
    [snapPointsSignature],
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
      `[systheme] SysthemeInspector: Unsupported snapPoints unit(s) ${formatted}. Base UI Drawer accepts only finite positive numbers or "px"/"rem" strings (not "dvh" or "%").`,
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
    open: false,
    isOpenControlled,
    onOpenChange,
    onSnapPointChange: onSnapPointChangeProp,
    dismissBehavior,
    isSnapPointControlled,
    effectiveSnapPoints,
    activeSnapPoint,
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
    (nextOpen: boolean, eventDetails: SysthemeInspectorChangeEventDetails) => {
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
    SysthemeInspectorSurface,
    SysthemeInspectorChangeEventDetails,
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
    componentName: "SysthemeInspector",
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
    "SysthemeInspector",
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
      open: controller.open,
      isOpenControlled,
      onOpenChange,
      onSnapPointChange: onSnapPointChangeProp,
      dismissBehavior,
      isSnapPointControlled,
      effectiveSnapPoints,
      activeSnapPoint,
      isVerticalSnapActive,
    }
  }, [
    activeSnapPoint,
    controller.open,
    dismissBehavior,
    effectiveSnapPoints,
    isOpenControlled,
    isSnapPointControlled,
    isVerticalSnapActive,
    onOpenChange,
    onSnapPointChangeProp,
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
      resolved.surface !== "panel" && handle !== undefined
        ? null
        : (getTriggerElement?.() ?? overlayTriggerRef.current ?? null),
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

  const setInternalOpenAction = useCallback<
    SysthemeInspectorInternalActionsValue["setOpen"]
  >(
    (nextOpen, reason = "none", event, trigger) => {
      controllerOnOpenChange(
        nextOpen,
        createOverlayChangeEventDetails({ reason, event, trigger }),
      )
    },
    [controllerOnOpenChange],
  )

  const setOpenAction = useCallback<SysthemeInspectorActions["setOpen"]>(
    (nextOpen, reason = "none", event) => {
      setInternalOpenAction(nextOpen, reason, event)
    },
    [setInternalOpenAction],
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

  const internalActionsValue = useMemo<SysthemeInspectorInternalActionsValue>(
    () => ({
      registerPanelTitleId: panelTitleRegistry.registerTitle,
      registerPanelDescriptionId: panelDescriptionRegistry.registerTitle,
      registerPanelId: panelIdRegistry.registerTitle,
      registerPanelFinalFocus,
      setContentElement,
      nonModalFinalFocus,
      getOpen,
      setOpen: setInternalOpenAction,
    }),
    [
      getOpen,
      nonModalFinalFocus,
      panelDescriptionRegistry.registerTitle,
      panelIdRegistry.registerTitle,
      panelTitleRegistry.registerTitle,
      registerPanelFinalFocus,
      setContentElement,
      setInternalOpenAction,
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

  const panelMetaValue = useMemo<SysthemeInspectorPanelMetaValue>(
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

  const inspectorStateValue = useMemo<SysthemeInspectorState>(
    () => ({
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
    }),
    [
      activeSnapPoint,
      controller.modal,
      controller.open,
      dismissBehavior,
      edge,
      effectiveSnapPoints,
      isAtMinSnapPoint,
      isExpanded,
      isVerticalSnapActive,
      resolved.surface,
    ],
  )

  const inspectorActionsValue = useMemo<SysthemeInspectorActions>(
    () => ({
      setOpen: setOpenAction,
      setSnapPoint: setSnapPointAction,
      cycleSnapPoint: cycleSnapPointAction,
    }),
    [cycleSnapPointAction, setOpenAction, setSnapPointAction],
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

  const {
    snapPoints: guardedSnapPoints,
    defaultSnapPoint: guardedDefaultSnapPoint,
    onSnapPointChange: guardedOnSnapPointChange,
    snapToSequentialPoints: guardedSnapToSequentialPoints,
  } = guardedSnapPointsProps

  const adaptedRootValue = useMemo<SysthemeInspectorAdaptedRootValue>(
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
        ...(guardedSnapPoints !== undefined
          ? { snapPoints: guardedSnapPoints }
          : {}),
        ...(guardedDefaultSnapPoint !== undefined
          ? { defaultSnapPoint: guardedDefaultSnapPoint }
          : {}),
        ...(guardedOnSnapPointChange !== undefined
          ? { onSnapPointChange: guardedOnSnapPointChange }
          : {}),
        ...(guardedSnapToSequentialPoints !== undefined
          ? { snapToSequentialPoints: guardedSnapToSequentialPoints }
          : {}),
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
      guardedDefaultSnapPoint,
      guardedOnSnapPointChange,
      guardedSnapPoints,
      guardedSnapToSequentialPoints,
      onOpenChangeComplete,
      resolvedDrawerDisablePointerDismissal,
      resolvedSheetDisablePointerDismissal,
      showSwipeHandle,
      swipeDirection,
    ],
  )

  // Keep renderedChildren at a single invariant fiber position across
  // `"panel" <-> "drawer" <-> "sheet"` so sibling canvas subtrees never
  // remount on Breakpoint Surface swaps. SysthemeInspectorContent mounts
  // ResponsiveAdaptedOverlayRoot on adapted Surfaces and binds triggers via
  // effectiveAdaptedHandle.
  return (
    <ResponsiveOverlayProvider value={controller.contextValue}>
      <SysthemeInspectorInternalActionsContext value={internalActionsValue}>
        <SysthemeInspectorPanelMetaContext value={panelMetaValue}>
          <SysthemeInspectorAdaptedTriggerHandleContext
            value={effectiveAdaptedHandle as ResponsiveOverlayHandle<unknown>}
          >
            <SysthemeInspectorAdaptedRootContext value={adaptedRootValue}>
              <SysthemeInspectorActionsContext value={inspectorActionsValue}>
                <SysthemeInspectorStateContext value={inspectorStateValue}>
                  {renderedChildren}
                </SysthemeInspectorStateContext>
              </SysthemeInspectorActionsContext>
            </SysthemeInspectorAdaptedRootContext>
          </SysthemeInspectorAdaptedTriggerHandleContext>
        </SysthemeInspectorPanelMetaContext>
      </SysthemeInspectorInternalActionsContext>
    </ResponsiveOverlayProvider>
  )
}
