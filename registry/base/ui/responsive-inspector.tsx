"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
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
  ResponsiveNonModalSheetContent,
  ResponsiveOverlayBody,
  ResponsiveOverlayProvider,
  hasVerticalDrawerInTable,
  isDevEnvironment,
  isVerticalEdge,
  mergeRefs,
  useDetachedOverlayTrigger,
  useIsomorphicLayoutEffect,
  useOptionalResponsiveOverlay,
  useResponsiveOverlay,
  useResponsiveOverlayController,
  type DrawerSnapPointsConfig,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveOverlayPrimitiveActions,
} from "@/components/ui/responsive-overlay"
import { useResponsiveConfig } from "@/components/ui/responsive-provider"
import {
  Sheet,
  SheetClose,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import {
  compileResponsiveTable,
  toSheetSide,
  type Breakpoint,
  type EdgeDirection,
  type OverlayModalMode,
  type ResponsiveModalProp,
  type ResponsiveOverlayInput,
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

export interface ResponsiveInspectorDrawerProps extends Omit<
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
  | "children"
> {
  readonly initialFocus?:
    DrawerPrimitive.Popup.Props["initialFocus"] | undefined
  readonly finalFocus?: DrawerPrimitive.Popup.Props["finalFocus"] | undefined
}

export interface ResponsiveInspectorSheetProps extends Omit<
  ComponentProps<typeof Sheet>,
  | "open"
  | "defaultOpen"
  | "onOpenChange"
  | "modal"
  | "handle"
  | "triggerId"
  | "defaultTriggerId"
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

interface ResponsiveInspectorInternalContextValue {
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
  readonly registerPanelTitleId: (id: string) => () => void
  readonly registerPanelDescriptionId: (id: string) => () => void
  readonly registerFooter: () => () => void
  readonly setContentElement: (element: HTMLElement | null) => void
  readonly getFocusWasInsideOnClose: () => boolean
}

const ResponsiveInspectorContext =
  createContext<ResponsiveInspectorContextValue | null>(null)

const ResponsiveInspectorInternalContext =
  createContext<ResponsiveInspectorInternalContextValue | null>(null)

function useResponsiveInspectorInternal(): ResponsiveInspectorInternalContextValue {
  const context = use(ResponsiveInspectorInternalContext)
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

function createInspectorChangeEventDetails(
  reason: string,
  event?: Event,
  trigger?: Element,
): ResponsiveOverlayChangeEventDetails & {
  preventUnmountOnClose: () => void
} {
  let canceled = false
  let propagationAllowed = false
  return {
    reason,
    event: event ?? new Event("change"),
    trigger,
    cancel() {
      canceled = true
    },
    allowPropagation() {
      propagationAllowed = true
    },
    preventUnmountOnClose() {},
    get isCanceled() {
      return canceled
    },
    get isPropagationAllowed() {
      return propagationAllowed
    },
  }
}

function createSnapPointChangeEventDetails(
  reason: DrawerPrimitive.Root.SnapPointChangeEventReason,
  event?: Event,
): DrawerPrimitive.Root.SnapPointChangeEventDetails {
  let canceled = false
  let propagationAllowed = false
  return {
    reason,
    event: event ?? new Event("snap-point-change"),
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
  } as DrawerPrimitive.Root.SnapPointChangeEventDetails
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
  if (showCloseButton !== undefined) {
    return showCloseButton
  }
  return surface !== "drawer"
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
  const config = useResponsiveConfig()
  const precompiled = compileResponsiveTable<
    ResponsiveInspectorSurface,
    Readonly<Record<string, string>>
  >(responsive, "panel", config)
  const hasVerticalDrawer = hasVerticalDrawerInTable(precompiled)

  const effectiveSnapPoints = useMemo<readonly InspectorSnapPoint[]>(() => {
    if (snapPointsProp !== undefined) {
      return snapPointsProp
    }
    return DEFAULT_INSPECTOR_SNAP_POINTS
  }, [snapPointsProp])

  const snapValidation = useMemo(
    () => validateInspectorSnapPoints(effectiveSnapPoints),
    [effectiveSnapPoints],
  )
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

  const registerFooter = useCallback(() => {
    setFooterCount((count) => count + 1)
    return () => {
      setFooterCount((count) => Math.max(0, count - 1))
    }
  }, [])

  const contentElementRef = useRef<HTMLElement | null>(null)
  const focusWasInsideOnCloseRef = useRef<boolean>(false)
  const setContentElement = useCallback((element: HTMLElement | null) => {
    contentElementRef.current = element
  }, [])
  const getFocusWasInsideOnClose = useCallback(() => {
    return focusWasInsideOnCloseRef.current
  }, [])

  const primitiveHandleRef = useRef<
    DialogPrimitive.Handle<Payload> | DrawerPrimitive.Handle<Payload> | null
  >(null)
  const resolvedSurfaceRef = useRef<ResponsiveInspectorSurface>("panel")
  const effectiveOpenRef = useRef<boolean>(false)
  const controllerOnOpenChangeRef = useRef<
    (open: boolean, details: ResponsiveInspectorChangeEventDetails) => void
  >(() => {})
  const triggerRefHolder = useRef<RefObject<HTMLElement | null>>({
    current: null,
  })
  const handleRef = useRef(handle)
  const onOpenChangePropRef = useRef(onOpenChange)
  const onOpenChangeCompleteRef = useRef(onOpenChangeComplete)
  const onSnapPointChangePropRef = useRef(onSnapPointChangeProp)
  const dismissBehaviorRef = useRef(dismissBehavior)
  const isSnapPointControlledRef = useRef(isSnapPointControlled)
  const effectiveSnapPointsRef = useRef(effectiveSnapPoints)
  const activeSnapPointRef = useRef(activeSnapPoint)
  const initialSnapPointRef = useRef(initialSnapPoint)
  const isVerticalSnapActiveRef = useRef(false)

  const restorePanelTriggerFocus = useCallback(() => {
    const panelEl = contentElementRef.current
    if (panelEl === null || typeof document === "undefined") {
      return
    }
    const activeEl = panelEl.ownerDocument.activeElement
    if (activeEl === null || !panelEl.contains(activeEl)) {
      return
    }

    let target: HTMLElement | null = null
    const currentHandle = handleRef.current
    if (currentHandle !== undefined) {
      const snap = currentHandle.getSnapshot()
      if (!snap.openedWithoutTrigger && snap.activeTriggerId !== null) {
        const triggerEl = currentHandle.getTrigger(
          snap.activeTriggerId,
        )?.element
        if (triggerEl && triggerEl.isConnected) {
          target = triggerEl
        }
      }
    }
    if (target === null) {
      const inlineTrigger = triggerRefHolder.current.current
      if (inlineTrigger && inlineTrigger.isConnected) {
        target = inlineTrigger
      }
    }

    if (target !== null) {
      const focusTarget = target
      queueMicrotask(() => {
        if (focusTarget.isConnected) {
          focusTarget.focus({ preventScroll: true })
        }
      })
    }
  }, [])

  const applySnapPointChange = useCallback(
    (
      nextSnapPoint: InspectorSnapPoint,
      reason: DrawerPrimitive.Root.SnapPointChangeEventReason = "none",
      event?: Event,
    ) => {
      const details = createSnapPointChangeEventDetails(reason, event)
      onSnapPointChangePropRef.current?.(nextSnapPoint, details)
      if (details.isCanceled) {
        return
      }
      if (!isSnapPointControlledRef.current) {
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
      if (
        dismissBehaviorRef.current === "peek-locked" &&
        nextSnapPoint === null &&
        details.reason === "swipe"
      ) {
        details.cancel()
        return
      }
      onSnapPointChangePropRef.current?.(nextSnapPoint, details)
      if (details.isCanceled) {
        return
      }
      if (!isSnapPointControlledRef.current && nextSnapPoint !== null) {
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
      if (
        !nextOpen &&
        dismissBehaviorRef.current === "peek-locked" &&
        (eventDetails.reason === "escape-key" ||
          eventDetails.reason === "close-watcher")
      ) {
        eventDetails.cancel()
        const points = effectiveSnapPointsRef.current
        const peekPoint = points[0]
        if (
          isVerticalSnapActiveRef.current &&
          peekPoint !== undefined &&
          !Object.is(activeSnapPointRef.current, peekPoint)
        ) {
          applySnapPointChange(
            peekPoint,
            eventDetails.reason as DrawerPrimitive.Root.SnapPointChangeEventReason,
            eventDetails.event,
          )
        }
        return
      }

      onOpenChangePropRef.current?.(nextOpen, eventDetails)
      if (eventDetails.isCanceled) {
        return
      }

      if (!nextOpen) {
        const contentEl = contentElementRef.current
        const activeEl =
          contentEl?.ownerDocument?.activeElement ??
          (typeof document !== "undefined" ? document.activeElement : null)
        focusWasInsideOnCloseRef.current =
          contentEl !== null &&
          activeEl !== null &&
          contentEl.contains(activeEl)
        if (!isSnapPointControlledRef.current) {
          setUncontrolledSnapPoint(initialSnapPointRef.current)
        }
        if (resolvedSurfaceRef.current === "panel") {
          restorePanelTriggerFocus()
        }
      }
    },
    [applySnapPointChange, restorePanelTriggerFocus],
  )

  const primitiveHandleAdapter = useMemo(
    () => ({
      open(nextTriggerId: string | null) {
        if (resolvedSurfaceRef.current === "panel") {
          if (effectiveOpenRef.current) {
            return false
          }
          controllerOnOpenChangeRef.current(
            true,
            createInspectorChangeEventDetails("trigger-press"),
          )
          return true
        }
        const current = primitiveHandleRef.current
        if (current === null) {
          return false
        }
        current.open(nextTriggerId)
        return true
      },
      openWithPayload(nextPayload: Payload) {
        if (resolvedSurfaceRef.current === "panel") {
          if (effectiveOpenRef.current) {
            return false
          }
          controllerOnOpenChangeRef.current(
            true,
            createInspectorChangeEventDetails("none"),
          )
          return true
        }
        const current = primitiveHandleRef.current
        if (current === null) {
          return false
        }
        current.openWithPayload(nextPayload)
        return true
      },
      close() {
        if (resolvedSurfaceRef.current === "panel") {
          controllerOnOpenChangeRef.current(
            false,
            createInspectorChangeEventDetails("imperative-action"),
          )
          return true
        }
        const current = primitiveHandleRef.current
        if (current === null) {
          return false
        }
        current.close()
        return true
      },
    }),
    [],
  )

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

  const internalActionsRef = useRef<ResponsiveOverlayPrimitiveActions | null>(
    null,
  )
  const panelActions = useMemo<ResponsiveOverlayPrimitiveActions>(
    () => ({
      close() {
        if (!effectiveOpenRef.current) {
          return
        }
        controllerOnOpenChangeRef.current(
          false,
          createInspectorChangeEventDetails("imperative-action"),
        )
      },
      unmount() {
        if (!effectiveOpenRef.current) {
          return
        }
        controllerOnOpenChangeRef.current(
          false,
          createInspectorChangeEventDetails("imperative-action"),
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
  const activeActionsRefHolder =
    useRef<RefObject<ResponsiveOverlayPrimitiveActions | null>>(
      internalActionsRef,
    )

  const closePrimitive = useCallback(() => {
    const current = activeActionsRefHolder.current.current
    if (current === null) {
      return false
    }
    current.close()
    return true
  }, [])

  const shouldConfigureSnapPoints =
    effectiveSnapPoints.length > 0 &&
    (snapPointsProp !== undefined || hasVerticalDrawer)

  const drawerSnapPointsConfig: DrawerSnapPointsConfig | undefined =
    shouldConfigureSnapPoints
      ? {
          snapPoints: [...effectiveSnapPoints],
          snapPoint: activeSnapPoint,
          defaultSnapPoint: initialSnapPoint,
          onSnapPointChange: handleDrawerSnapPointChange,
          snapToSequentialPoints,
        }
      : undefined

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
    drawerSnapPoints: drawerSnapPointsConfig,
    componentName: "ResponsiveInspector",
    actionsRef: actionsRefProp,
    closePrimitive,
    primitiveHandleAdapter:
      handle !== undefined ? primitiveHandleAdapter : undefined,
  })

  const { resolved } = controller

  // Reset uncontrolled activeSnapPoint during render when `open` transitions
  // from true -> false (e.g. controlled `open={false}` or external handle close),
  // avoiding any `useEffect`.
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

  const drawerHandle =
    handle !== undefined && resolved.surface === "drawer"
      ? handle.getPrimitiveHandle("drawer", () =>
          DrawerPrimitive.createHandle<Payload>(),
        )
      : undefined

  const sheetHandle =
    handle !== undefined && resolved.surface === "sheet"
      ? handle.getPrimitiveHandle("sheet", () =>
          DialogPrimitive.createHandle<Payload>(),
        )
      : undefined

  const activePrimitiveHandle = drawerHandle ?? sheetHandle ?? null

  useIsomorphicLayoutEffect(() => {
    primitiveHandleRef.current = activePrimitiveHandle
    resolvedSurfaceRef.current = resolved.surface
    effectiveOpenRef.current = controller.open
    controllerOnOpenChangeRef.current = controller.onOpenChange
    triggerRefHolder.current = controller.contextValue.meta.triggerRef
    handleRef.current = handle
    onOpenChangePropRef.current = onOpenChange
    onOpenChangeCompleteRef.current = onOpenChangeComplete
    onSnapPointChangePropRef.current = onSnapPointChangeProp
    dismissBehaviorRef.current = dismissBehavior
    isSnapPointControlledRef.current = isSnapPointControlled
    effectiveSnapPointsRef.current = effectiveSnapPoints
    activeSnapPointRef.current = activeSnapPoint
    initialSnapPointRef.current = initialSnapPoint
    isVerticalSnapActiveRef.current = isVerticalSnapActive
    panelActionsRef.current = resolved.surface === "panel" ? panelActions : null
    activeActionsRefHolder.current =
      resolved.surface === "drawer"
        ? effectiveDrawerActionsRef
        : resolved.surface === "sheet"
          ? effectiveSheetActionsRef
          : panelActionsRef
  }, [
    activePrimitiveHandle,
    activeSnapPoint,
    controller.contextValue.meta.triggerRef,
    controller.onOpenChange,
    controller.open,
    dismissBehavior,
    effectiveDrawerActionsRef,
    effectiveSheetActionsRef,
    effectiveSnapPoints,
    handle,
    initialSnapPoint,
    isSnapPointControlled,
    isVerticalSnapActive,
    onOpenChange,
    onOpenChangeComplete,
    onSnapPointChangeProp,
    panelActions,
    resolved.surface,
  ])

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

  const prevPanelOpenRef = useRef(controller.open)
  const prevPanelSurfaceRef = useRef<ResponsiveInspectorSurface>(
    resolved.surface,
  )
  useEffect(() => {
    const wasPanel = prevPanelSurfaceRef.current === "panel"
    prevPanelSurfaceRef.current = resolved.surface
    if (resolved.surface !== "panel") {
      prevPanelOpenRef.current = controller.open
      return
    }
    if (!wasPanel) {
      prevPanelOpenRef.current = controller.open
      return
    }
    if (prevPanelOpenRef.current !== controller.open) {
      prevPanelOpenRef.current = controller.open
      onOpenChangeCompleteRef.current?.(controller.open)
    }
  }, [controller.open, resolved.surface])

  const setOpenAction = useCallback(
    (
      nextOpen: boolean,
      reason: "trigger-press" | "close-press" | "none" = "none",
      event?: Event,
    ) => {
      controllerOnOpenChangeRef.current(
        nextOpen,
        createInspectorChangeEventDetails(reason, event),
      )
    },
    [],
  )

  const setSnapPointAction = useCallback(
    (nextSnapPoint: InspectorSnapPoint) => {
      applySnapPointChange(nextSnapPoint, "none")
    },
    [applySnapPointChange],
  )

  const cycleSnapPointAction = useCallback(() => {
    const points = effectiveSnapPointsRef.current
    if (points.length === 0) {
      return
    }
    const currentIndex = points.findIndex((point) =>
      Object.is(point, activeSnapPointRef.current),
    )
    const nextIndex =
      currentIndex === -1 ? 0 : (currentIndex + 1) % points.length
    const nextPoint = points[nextIndex]
    if (nextPoint !== undefined) {
      applySnapPointChange(nextPoint, "none")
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

  const prevOpenForFocusRef = useRef(controller.open)
  useIsomorphicLayoutEffect(() => {
    const wasOpen = prevOpenForFocusRef.current
    prevOpenForFocusRef.current = controller.open
    if (wasOpen && !controller.open && !focusWasInsideOnCloseRef.current) {
      const contentEl = contentElementRef.current
      const activeEl =
        contentEl?.ownerDocument?.activeElement ??
        (typeof document !== "undefined" ? document.activeElement : null)
      focusWasInsideOnCloseRef.current =
        contentEl !== null && activeEl !== null && contentEl.contains(activeEl)
    } else if (!wasOpen && controller.open) {
      focusWasInsideOnCloseRef.current = false
    }
  }, [controller.open])

  const internalContextValue = useMemo<ResponsiveInspectorInternalContextValue>(
    () => ({
      panelProps,
      drawerInitialFocus,
      drawerFinalFocus,
      sheetInitialFocus,
      sheetFinalFocus,
      panelTitleId,
      panelDescriptionId,
      registerPanelTitleId,
      registerPanelDescriptionId,
      registerFooter,
      setContentElement,
      getFocusWasInsideOnClose,
    }),
    [
      drawerFinalFocus,
      drawerInitialFocus,
      getFocusWasInsideOnClose,
      panelDescriptionId,
      panelProps,
      panelTitleId,
      registerFooter,
      registerPanelDescriptionId,
      registerPanelTitleId,
      setContentElement,
      sheetFinalFocus,
      sheetInitialFocus,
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
      <ResponsiveInspectorInternalContext value={internalContextValue}>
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
              handle={
                drawerHandle as DrawerPrimitive.Handle<unknown> | undefined
              }
              triggerId={controller.triggerId}
              defaultTriggerId={defaultTriggerId}
              snapPoints={controller.snapPointsProps.snapPoints}
              snapPoint={drawerControlledSnapPoint}
              defaultSnapPoint={controller.snapPointsProps.defaultSnapPoint}
              onSnapPointChange={controller.snapPointsProps.onSnapPointChange}
              snapToSequentialPoints={
                controller.snapPointsProps.snapToSequentialPoints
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
              handle={
                sheetHandle as DialogPrimitive.Handle<unknown> | undefined
              }
              triggerId={controller.triggerId}
              defaultTriggerId={defaultTriggerId}
            >
              {renderedChildren}
            </Sheet>
          )}
        </ResponsiveInspectorContext>
      </ResponsiveInspectorInternalContext>
    </ResponsiveOverlayProvider>
  )
}

function invokeBaseUIClickHandler(
  handler:
    ((event: BaseUIEvent<MouseEvent<HTMLButtonElement>>) => void) | undefined,
  event: MouseEvent<HTMLButtonElement>,
): boolean {
  if (handler === undefined) {
    return event.defaultPrevented
  }
  let prevented = false
  const baseUIEvent = Object.assign(event, {
    preventBaseUIHandler() {
      prevented = true
    },
    get baseUIHandlerPrevented() {
      return prevented
    },
  }) as BaseUIEvent<MouseEvent<HTMLButtonElement>>
  handler(baseUIEvent)
  return prevented || event.defaultPrevented
}

function ResponsiveInspectorPanelTrigger<Payload = unknown>({
  id,
  handle,
  isDetached,
  isOpen,
  onClick,
  render,
  nativeButton: _nativeButton,
  disabled,
  className,
  style,
  ref,
  children,
  ...props
}: Omit<ResponsiveInspectorTriggerProps<Payload>, "payload" | "handle"> & {
  readonly handle: ResponsiveOverlayHandle<Payload> | undefined
  readonly isDetached: boolean
  readonly isOpen: boolean
  readonly onPanelToggle: (event: MouseEvent<HTMLButtonElement>) => void
}) {
  const { onPanelToggle, ...rest } = props
  const triggerState: DialogPrimitive.Trigger.State = {
    open: isOpen,
    disabled: Boolean(disabled),
  }
  const resolvedClassName =
    typeof className === "function" ? className(triggerState) : className
  const resolvedStyle =
    typeof style === "function" ? style(triggerState) : style
  const resolvedRender: useRender.RenderProp | undefined =
    typeof render === "function"
      ? (renderProps) => render(renderProps, triggerState)
      : render

  return useRender({
    defaultTagName: "button",
    render: resolvedRender,
    ref,
    props: {
      type: render === undefined ? "button" : undefined,
      id,
      disabled,
      "data-slot": "responsive-inspector-trigger",
      "data-surface": "panel",
      "data-open": isOpen ? "" : undefined,
      "data-closed": !isOpen ? "" : undefined,
      "aria-expanded": isOpen,
      className: resolvedClassName,
      style: resolvedStyle,
      onClick: (event: MouseEvent<HTMLButtonElement>) => {
        if (invokeBaseUIClickHandler(onClick, event)) {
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
      },
      children,
      ...rest,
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
  const inspectorContext = use(ResponsiveInspectorContext)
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

  const surface: ResponsiveInspectorSurface =
    !isDetached &&
    overlayContext !== null &&
    isResponsiveInspectorSurface(overlayContext.state.surface)
      ? overlayContext.state.surface
      : isResponsiveInspectorSurface(handleSnapshot.activeSurface)
        ? handleSnapshot.activeSurface
        : "panel"

  const edge: EdgeDirection | undefined =
    !isDetached && overlayContext !== null
      ? overlayContext.state.edge
      : undefined

  const handlePanelToggle = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      if (inspectorContext !== null) {
        inspectorContext.actions.setOpen(
          !inspectorContext.state.open,
          "trigger-press",
          event.nativeEvent,
        )
        return
      }
      if (overlayContext !== null) {
        overlayContext.actions.setOpen(!overlayContext.state.open)
      }
    },
    [inspectorContext, overlayContext],
  )

  if (surface === "panel") {
    const isExpanded = isDetached
      ? handleSnapshot.open &&
        resolvedId !== undefined &&
        handleSnapshot.activeTriggerId === resolvedId
      : (inspectorContext?.state.open ?? overlayContext?.state.open ?? false)

    return (
      <ResponsiveInspectorPanelTrigger
        id={resolvedId}
        ref={mergedTriggerRef}
        handle={handle}
        isDetached={isDetached}
        isOpen={isExpanded}
        onPanelToggle={handlePanelToggle}
        {...props}
      />
    )
  }

  if (surface === "drawer") {
    const drawerHandle =
      handle !== undefined
        ? handle.getPrimitiveHandle("drawer", () =>
            DrawerPrimitive.createHandle<Payload>(),
          )
        : undefined
    return (
      <DrawerTrigger
        ref={mergedTriggerRef}
        id={resolvedId}
        handle={drawerHandle as DrawerPrimitive.Handle<unknown> | undefined}
        payload={payload}
        data-surface="drawer"
        data-edge={edge}
        {...props}
      />
    )
  }

  const sheetHandle =
    handle !== undefined
      ? handle.getPrimitiveHandle("sheet", () =>
          DialogPrimitive.createHandle<Payload>(),
        )
      : undefined
  return (
    <SheetTrigger
      ref={mergedTriggerRef}
      id={resolvedId}
      handle={sheetHandle as DialogPrimitive.Handle<unknown> | undefined}
      payload={payload}
      data-surface="sheet"
      data-edge={edge}
      {...props}
    />
  )
}

function ResponsiveInspectorContent({
  showCloseButton,
  initialFocus,
  finalFocus,
  className,
  children,
  ref,
  ...props
}: ResponsiveInspectorContentProps) {
  const { state: overlayState, meta } =
    useResponsiveOverlay<ResponsiveInspectorSurface>()
  const { state } = useResponsiveInspector()
  const internal = useResponsiveInspectorInternal()
  const popupElementRef = useRef<HTMLElement | null>(null)

  const handlePopupRef = useCallback(
    (node: HTMLElement | null) => {
      popupElementRef.current = node
      internal.setContentElement(node)
    },
    [internal],
  )

  const mergedContentRef = useCallback(
    (node: HTMLElement | null) => {
      mergeRefs<HTMLElement>(handlePopupRef, ref)(node)
    },
    [handlePopupRef, ref],
  )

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
        (focusDroppedToDocument && internal.getFocusWasInsideOnClose())

      if (!shouldRestore) {
        return false
      }
      const fallback = meta.resolveFinalFocus()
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
      const triggerEl = meta.triggerRef.current
      if (triggerEl !== null && triggerEl.isConnected) {
        return triggerEl
      }
      return true
    },
    [internal, meta],
  )

  const resolvedShowClose = resolveShowCloseButton(
    showCloseButton,
    state.surface,
  )

  if (state.surface === "panel") {
    const {
      side: panelSide = "right",
      keepMounted = false,
      className: panelClassName,
      ref: panelRef,
      ...restPanelProps
    } = internal.panelProps ?? {}

    if (!state.open && !keepMounted) {
      return null
    }

    const {
      "aria-labelledby": ariaLabelledByProp,
      "aria-describedby": ariaDescribedByProp,
      render: _render,
      ...restHtmlProps
    } = props

    return (
      <aside
        ref={mergeRefs<HTMLElement>(mergedContentRef, panelRef)}
        data-slot="responsive-inspector-panel"
        data-surface="panel"
        data-edge={panelSide}
        data-side={panelSide}
        data-open={state.open ? "" : undefined}
        data-closed={!state.open ? "" : undefined}
        hidden={!state.open}
        aria-hidden={!state.open ? true : undefined}
        aria-labelledby={
          ariaLabelledByProp ?? internal.panelTitleId ?? undefined
        }
        aria-describedby={
          ariaDescribedByProp ?? internal.panelDescriptionId ?? undefined
        }
        className={cn(
          "relative flex min-h-0 w-80 shrink-0 flex-col border-border bg-popover text-sm text-popover-foreground data-[side=left]:border-r data-[side=right]:border-l",
          panelClassName,
          className,
        )}
        {...restPanelProps}
        {...(restHtmlProps as ComponentProps<"aside">)}
      >
        <div
          data-slot="responsive-inspector-inner"
          data-surface="panel"
          data-edge={panelSide}
          className={cn(RESPONSIVE_OVERLAY_INNER_CLASS, "gap-4")}
        >
          {children}
        </div>
        {resolvedShowClose ? (
          <ResponsiveInspectorClose
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                className="absolute top-3 right-3"
              />
            }
          >
            <XIcon />
            <span className="sr-only">Close</span>
          </ResponsiveInspectorClose>
        ) : null}
      </aside>
    )
  }

  const isNonModal = overlayState.modal === false

  if (state.surface === "drawer") {
    const edge = state.edge ?? "bottom"
    const effectiveInitialFocus =
      initialFocus ??
      internal.drawerInitialFocus ??
      (isNonModal ? false : undefined)
    const effectiveFinalFocus =
      finalFocus ??
      internal.drawerFinalFocus ??
      (isNonModal ? nonModalFinalFocus : undefined)

    return (
      <ResponsiveDrawerContentShell
        ref={mergedContentRef as Ref<HTMLDivElement>}
        edge={edge}
        innerDataSlot="responsive-inspector-inner"
        innerClassName="gap-4"
        initialFocus={effectiveInitialFocus}
        finalFocus={effectiveFinalFocus}
        componentName="ResponsiveInspector"
        className={className}
        {...props}
      >
        {children}
        {resolvedShowClose ? (
          <DrawerClose
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                className="absolute top-3 right-3 group-data-[swipe-direction=left]/drawer-popup:right-5"
              />
            }
          >
            <XIcon />
            <span className="sr-only">Close</span>
          </DrawerClose>
        ) : null}
      </ResponsiveDrawerContentShell>
    )
  }

  const edge = state.edge ?? "right"
  const effectiveInitialFocus =
    initialFocus ??
    internal.sheetInitialFocus ??
    (isNonModal ? false : undefined)
  const effectiveFinalFocus =
    finalFocus ??
    internal.sheetFinalFocus ??
    (isNonModal ? nonModalFinalFocus : undefined)

  return (
    <ResponsiveNonModalSheetContent
      ref={mergedContentRef as Ref<HTMLDivElement>}
      side={toSheetSide(edge)}
      modal={overlayState.modal}
      showCloseButton={resolvedShowClose}
      closeIcon={<XIcon />}
      data-surface="sheet"
      data-edge={edge}
      initialFocus={effectiveInitialFocus}
      finalFocus={effectiveFinalFocus}
      componentName="ResponsiveInspector"
      className={cn(
        "data-[side=bottom]:max-h-dvh data-[side=top]:max-h-dvh",
        className,
      )}
      {...props}
    >
      <div
        data-slot="responsive-inspector-inner"
        data-surface="sheet"
        data-edge={edge}
        className={cn(
          RESPONSIVE_OVERLAY_INNER_CLASS,
          "gap-4",
          "data-[edge=bottom]:pb-[env(safe-area-inset-bottom,0px)]",
        )}
      >
        {children}
      </div>
    </ResponsiveNonModalSheetContent>
  )
}

function ResponsiveInspectorHeader({
  className,
  ...props
}: ResponsiveInspectorHeaderProps) {
  const { state } = useResponsiveInspector()

  if (state.surface === "panel") {
    return (
      <div
        data-slot="responsive-inspector-header"
        data-surface="panel"
        className={cn("flex shrink-0 flex-col gap-0.5 p-4", className)}
        {...props}
      />
    )
  }

  if (state.surface === "drawer") {
    return (
      <DrawerHeader
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        className={className}
        {...props}
      />
    )
  }

  return (
    <SheetHeader
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      className={cn("shrink-0", className)}
      {...props}
    />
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
  const { registerPanelTitleId } = useResponsiveInspectorInternal()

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
  const { state } = useResponsiveInspector()

  if (state.surface === "panel") {
    return <ResponsiveInspectorPanelTitle {...props} />
  }

  if (state.surface === "drawer") {
    return (
      <DrawerTitle
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        {...props}
      />
    )
  }

  return (
    <SheetTitle
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      {...props}
    />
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
  const { registerPanelDescriptionId } = useResponsiveInspectorInternal()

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
  const { state } = useResponsiveInspector()

  if (state.surface === "panel") {
    return <ResponsiveInspectorPanelDescription {...props} />
  }

  if (state.surface === "drawer") {
    return (
      <DrawerDescription
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        {...props}
      />
    )
  }

  return (
    <SheetDescription
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      {...props}
    />
  )
}

function ResponsiveInspectorBody({
  className,
  ...props
}: ResponsiveInspectorBodyProps) {
  const { state } = useResponsiveInspector()

  if (state.surface === "panel") {
    return (
      <ResponsiveOverlayBody
        dataSlot="responsive-inspector-body"
        data-surface="panel"
        className={cn("px-4 first:pt-4 last:pb-4", className)}
        {...props}
      />
    )
  }

  if (state.surface === "drawer") {
    return (
      <ResponsiveOverlayBody
        dataSlot="responsive-inspector-body"
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        className={cn("px-4 py-2", className)}
        {...props}
      />
    )
  }

  return (
    <ResponsiveOverlayBody
      dataSlot="responsive-inspector-body"
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      className={cn("px-4 first:pt-4 last:pb-4", className)}
      {...props}
    />
  )
}

function ResponsiveInspectorFooter({
  className,
  ...props
}: ResponsiveInspectorFooterProps) {
  const { state } = useResponsiveInspector()
  const { registerFooter } = useResponsiveInspectorInternal()

  useIsomorphicLayoutEffect(() => {
    return registerFooter()
  }, [registerFooter])

  if (state.surface === "panel") {
    return (
      <div
        data-slot="responsive-inspector-footer"
        data-surface="panel"
        className={cn("mt-auto flex shrink-0 flex-col gap-2 p-4", className)}
        {...props}
      />
    )
  }

  if (state.surface === "drawer") {
    return (
      <DrawerFooter
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        className={className}
        {...props}
      />
    )
  }

  return (
    <SheetFooter
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      className={cn("shrink-0", className)}
      {...props}
    />
  )
}

function ResponsiveInspectorPanelClose({
  render,
  nativeButton: _nativeButton,
  onClick,
  disabled,
  className,
  style,
  children,
  ...props
}: ResponsiveInspectorCloseProps) {
  const { actions } = useResponsiveInspector()
  const closeState: DialogPrimitive.Close.State = {
    disabled: Boolean(disabled),
  }
  const resolvedStyle =
    typeof style === "function" ? style(closeState) : (style ?? undefined)
  const resolvedRender: useRender.RenderProp | undefined =
    typeof render === "function"
      ? (renderProps) => render(renderProps, closeState)
      : render

  return useRender({
    defaultTagName: "button",
    render: resolvedRender,
    props: {
      type: render === undefined ? "button" : undefined,
      disabled,
      "data-slot": "responsive-inspector-close",
      "data-surface": "panel",
      className,
      style: resolvedStyle,
      onClick: (event: MouseEvent<HTMLButtonElement>) => {
        if (invokeBaseUIClickHandler(onClick, event)) {
          return
        }
        actions.setOpen(false, "close-press", event.nativeEvent)
      },
      children,
      ...props,
    },
  })
}

function ResponsiveInspectorClose(props: ResponsiveInspectorCloseProps) {
  const { state } = useResponsiveInspector()

  if (state.surface === "panel") {
    return <ResponsiveInspectorPanelClose {...props} />
  }

  if (state.surface === "drawer") {
    return (
      <DrawerClose
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        {...props}
      />
    )
  }

  return (
    <SheetClose
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      {...props}
    />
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
