"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useSyncExternalStore,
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
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"

import {
  DialogSurfaceBody,
  DialogSurfaceClose,
  DialogSurfaceContent,
  DialogSurfaceDescription,
  DialogSurfaceFooter,
  DialogSurfaceHeader,
  DialogSurfaceRoot,
  DialogSurfaceTitle,
  DialogSurfaceTrigger,
} from "@/components/ui/dialog-surface"
import {
  DrawerSurfaceBody,
  DrawerSurfaceClose,
  DrawerSurfaceContent,
  DrawerSurfaceDescription,
  DrawerSurfaceFooter,
  DrawerSurfaceHeader,
  DrawerSurfaceRoot,
  DrawerSurfaceTitle,
  DrawerSurfaceTrigger,
} from "@/components/ui/drawer-surface"
import {
  useAdaptiveOverlay,
  useHandleSheetSurface,
  useSyncHandleSheetSurface,
  type AdaptiveOverlayChangeEventDetails,
  type AdaptiveOverlayHandleLike,
  type UseAdaptiveOverlayResult,
} from "@/hooks/use-adaptive-overlay"
import {
  isVerticalEdge,
  resolveOverlayChildren,
  resolveOverlayShowCloseButton,
  type OverlayDrawerOptions,
  type OverlayDrawerSnapPointsConfig,
  type OverlaySheetOptions,
  type OverlaySheetSurfaceAdapter,
  type OverlayShowCloseButton,
  type OverlaySurfaceChangeEventDetails,
  type OverlaySurfacePayloadRenderFn,
  type OverlaySurfaceRenderProp,
  type SheetSurfaceOptInProps,
} from "@/lib/overlay-surface-contract"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"
import {
  ResponsiveDefaultResponsiveContext,
  useResponsiveBreakpointConfig,
  useResponsiveDefaultEdge,
} from "@/lib/responsive-config-context"
import {
  compileResponsiveTable,
  getResolvedSurfaceEdge,
  isDevEnvironment,
  type Breakpoint,
  type EdgeDirection,
  type OverlayModalMode,
  type ResolvedSurfaceVariant,
  type ResponsiveModalProp,
} from "@/lib/responsive-engine"
import { subscribeNoop } from "@/lib/runtime-primitives"

export type AdaptiveDialogSurface = "dialog" | "drawer" | "sheet"

export type AdaptiveDialogChangeEventDetails =
  | DialogPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails

export type AdaptiveDialogDrawerProps = OverlayDrawerOptions

export type AdaptiveDialogSheetProps = OverlaySheetOptions

export interface AdaptiveDialogHandleLike<
  Payload = unknown,
> extends AdaptiveOverlayHandleLike<Payload> {
  readonly subscribeSurface?: ((listener: () => void) => () => void) | undefined
  readonly getSurfaceSnapshot?:
    | (() => {
        readonly activeSurface: string | null
        readonly activeEdge: EdgeDirection | null
      })
    | undefined
  readonly getServerSurfaceSnapshot?:
    | (() => {
        readonly activeSurface: string | null
        readonly activeEdge: EdgeDirection | null
      })
    | undefined
  readonly getPrimitiveHandle?:
    (<THandle>(key: string, factory: () => THandle) => THandle) | undefined
}

interface AdaptiveDialogBaseProps<Payload = unknown> {
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly modal?: ResponsiveModalProp<AdaptiveDialogSurface> | undefined
  readonly disablePointerDismissal?: boolean | undefined
  readonly onOpenChange?:
    | ((open: boolean, eventDetails: AdaptiveDialogChangeEventDetails) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<DialogPrimitive.Root.Actions | null> | undefined
  readonly handle?: AdaptiveDialogHandleLike<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  /** Options applied exclusively when resolved to the `"drawer"` **Surface**. */
  readonly drawerProps?: AdaptiveDialogDrawerProps | undefined
  readonly children?:
    ReactNode | OverlaySurfacePayloadRenderFn<Payload> | undefined
}

export type AdaptiveDialogProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> = AdaptiveDialogBaseProps<Payload> &
  SheetSurfaceOptInProps<
    "dialog",
    OverlaySheetSurfaceAdapter,
    AdaptiveDialogSheetProps,
    TBreakpoint
  >

export type AdaptiveDialogTriggerState = DialogPrimitive.Trigger.State

export interface AdaptiveDialogTriggerProps<Payload = unknown> extends Omit<
  DialogPrimitive.Trigger.Props<Payload>,
  "handle"
> {
  readonly handle?: AdaptiveDialogHandleLike<Payload> | undefined
  /**
   * Optional opt-in Sheet adapter for detached triggers whose root mounts
   * `sheetSurface={sheetSurface}`. Usually inferred automatically from `handle`.
   */
  readonly sheetSurface?: OverlaySheetSurfaceAdapter | undefined
}

export type AdaptiveDialogContentState = Pick<
  DialogPrimitive.Popup.State,
  "open" | "transitionStatus"
>

export interface AdaptiveDialogContentProps extends Omit<
  DialogPrimitive.Popup.Props,
  "className" | "render" | "style"
> {
  /**
   * Controls corner close-button visibility per **Surface** (`true` on `"dialog"`
   * and `"sheet"`, `false` on `"drawer"` by default).
   */
  readonly showCloseButton?:
    OverlayShowCloseButton<AdaptiveDialogSurface> | undefined
  /** Custom icon rendered inside the corner close button across all **Surfaces**. */
  readonly closeIcon?: ReactNode | undefined
  /**
   * String-only CSS classes forwarded to unmodified stock `DialogContent`,
   * `DrawerContent`, or `SheetContent` (ADR-0002; function-form `className` is
   * intentionally omitted to avoid forking host primitives).
   */
  readonly className?: string | undefined
  /**
   * CSS classes applied exclusively to the adapted **Drawer** and **Sheet**
   * inner layout shell (`[data-slot="adaptive-dialog-inner"]`); ignored on
   * the `"dialog"` **Native Surface**.
   */
  readonly innerClassName?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: AdaptiveDialogContentState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, AdaptiveDialogContentState>
    | undefined
}

export type AdaptiveDialogHeaderProps = ComponentProps<"div">

export type AdaptiveDialogBodyProps = ComponentProps<"div">

export interface AdaptiveDialogFooterProps extends ComponentProps<"div"> {
  /**
   * Renders a built-in `"Close"` action button with `>= 44×44 px` coarse-pointer
   * touch-target sizing across all **Surfaces**. Defaults to `false`.
   */
  readonly showCloseButton?: boolean | undefined
}

export type AdaptiveDialogTitleProps = DialogPrimitive.Title.Props

export type AdaptiveDialogDescriptionProps = DialogPrimitive.Description.Props

export type AdaptiveDialogCloseProps = DialogPrimitive.Close.Props

const EMPTY_SURFACE_SNAPSHOT = Object.freeze({
  activeSurface: null as string | null,
  activeEdge: null as EdgeDirection | null,
})

function getEmptySurfaceSnapshot() {
  return EMPTY_SURFACE_SNAPSHOT
}

const EMPTY_SNAP_POINTS: OverlayDrawerSnapPointsConfig = Object.freeze({
  snapPoints: undefined,
  snapPoint: undefined,
  defaultSnapPoint: undefined,
  onSnapPointChange: undefined,
  snapToSequentialPoints: undefined,
})

function isResponsiveDialogSurface(
  value: string | null | undefined,
): value is AdaptiveDialogSurface {
  return value === "dialog" || value === "drawer" || value === "sheet"
}

function getDialogPrimitiveHandle<Payload>(
  handle: AdaptiveDialogHandleLike<Payload> | undefined,
  active = true,
): DialogPrimitive.Handle<Payload> | undefined {
  return handle !== undefined &&
    active &&
    handle.getPrimitiveHandle !== undefined
    ? handle.getPrimitiveHandle("dialog", () =>
        DialogPrimitive.createHandle<Payload>(),
      )
    : undefined
}

function getDrawerPrimitiveHandle<Payload>(
  handle: AdaptiveDialogHandleLike<Payload> | undefined,
  active = true,
): DrawerPrimitive.Handle<Payload> | undefined {
  return handle !== undefined &&
    active &&
    handle.getPrimitiveHandle !== undefined
    ? handle.getPrimitiveHandle("drawer", () =>
        DrawerPrimitive.createHandle<Payload>(),
      )
    : undefined
}

function getSheetPrimitiveHandle<Payload>(
  handle: AdaptiveDialogHandleLike<Payload> | undefined,
  active = true,
): DialogPrimitive.Handle<Payload> | undefined {
  return handle !== undefined &&
    active &&
    handle.getPrimitiveHandle !== undefined
    ? handle.getPrimitiveHandle("sheet", () =>
        DialogPrimitive.createHandle<Payload>(),
      )
    : undefined
}

export interface AdaptiveDialogSurfaceState {
  readonly resolved: ResolvedSurfaceVariant<AdaptiveDialogSurface>
  readonly surface: AdaptiveDialogSurface
  readonly edge: EdgeDirection | undefined
  readonly modal: OverlayModalMode
}

export interface AdaptiveDialogActionsContextValue {
  readonly setOpen: (open: boolean) => void
  readonly close: () => void
}

interface AdaptiveDialogRuntimeContextValue {
  readonly sheetSurface: OverlaySheetSurfaceAdapter | undefined
  readonly dialogDisablePointerDismissal: boolean
  readonly sheetDisablePointerDismissal: boolean
  readonly handle: AdaptiveDialogHandleLike<unknown> | undefined
  readonly getTriggerProps: UseAdaptiveOverlayResult<"dialog">["getTriggerProps"]
  readonly getContentProps: UseAdaptiveOverlayResult<"dialog">["getContentProps"]
  readonly getDismissTriggerElement: () => HTMLElement | null
  readonly onOutsideDismissOpenChange: (
    open: boolean,
    eventDetails: OverlaySurfaceChangeEventDetails,
  ) => void
}

const AdaptiveDialogSurfaceContext =
  createContext<AdaptiveDialogSurfaceState | null>(null)
const AdaptiveDialogOpenContext = createContext<boolean | null>(null)
const AdaptiveDialogActionsContext =
  createContext<AdaptiveDialogActionsContextValue | null>(null)
const AdaptiveDialogRuntimeContext =
  createContext<AdaptiveDialogRuntimeContextValue | null>(null)

function useAdaptiveDialogSurfaceContext(
  partName: string,
): AdaptiveDialogSurfaceState {
  const context = use(AdaptiveDialogSurfaceContext)
  if (context === null) {
    throw new Error(`${partName} must be used within an AdaptiveDialog.`)
  }
  return context
}

function useAdaptiveDialogRuntimeContext(
  partName: string,
): AdaptiveDialogRuntimeContextValue {
  const context = use(AdaptiveDialogRuntimeContext)
  if (context === null) {
    throw new Error(`${partName} must be used within an AdaptiveDialog.`)
  }
  return context
}

/** Reads the active Surface, Edge Direction, and modal policy inside `<AdaptiveDialog>`. */
function useAdaptiveDialogSurface(): AdaptiveDialogSurfaceState {
  return useAdaptiveDialogSurfaceContext("useAdaptiveDialogSurface")
}

/** Reads the live open state inside `<AdaptiveDialog>`. */
function useAdaptiveDialogOpen(): boolean {
  const open = use(AdaptiveDialogOpenContext)
  if (open === null) {
    throw new Error(
      "useAdaptiveDialogOpen must be used within an AdaptiveDialog.",
    )
  }
  return open
}

/** Reads imperative open/close actions inside `<AdaptiveDialog>`. */
function useAdaptiveDialogActions(): AdaptiveDialogActionsContextValue {
  const actions = use(AdaptiveDialogActionsContext)
  if (actions === null) {
    throw new Error(
      "useAdaptiveDialogActions must be used within an AdaptiveDialog.",
    )
  }
  return actions
}

function AdaptiveDialog<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>({
  responsive,
  sheetSurface,
  open,
  defaultOpen,
  modal,
  disablePointerDismissal,
  onOpenChange,
  onOpenChangeComplete,
  actionsRef,
  handle,
  triggerId,
  defaultTriggerId,
  drawerProps,
  sheetProps,
  children,
}: AdaptiveDialogProps<Payload, TBreakpoint>) {
  const breakpointConfig = useResponsiveBreakpointConfig()
  const defaultEdge = useResponsiveDefaultEdge()
  const defaultResponsive =
    responsive === undefined
      ? use(ResponsiveDefaultResponsiveContext)
      : undefined

  useSyncHandleSheetSurface(handle, sheetSurface)

  const overlay = useAdaptiveOverlay<"dialog", Payload, TBreakpoint>({
    responsive,
    nativeSurface: "dialog",
    allowSheet: sheetSurface !== undefined,
    open,
    defaultOpen,
    onOpenChange: onOpenChange as
      | ((
          open: boolean,
          eventDetails: AdaptiveOverlayChangeEventDetails,
        ) => void)
      | undefined,
    onOpenChangeComplete,
    modal,
    defaultModal: true,
    handle,
    triggerId,
    defaultTriggerId,
    componentName: "AdaptiveDialog",
  })

  useIsomorphicLayoutEffect(() => {
    if (actionsRef === undefined) {
      return
    }
    const currentActions = overlay.actionsRef.current
    actionsRef.current = currentActions
    return () => {
      if (actionsRef.current === currentActions) {
        actionsRef.current = null
      }
    }
  }, [actionsRef, overlay.actionsRef])

  const surface: AdaptiveDialogSurface =
    overlay.surface === "sheet" && sheetSurface !== undefined
      ? "sheet"
      : overlay.surface === "drawer"
        ? "drawer"
        : "dialog"
  const edge: EdgeDirection | undefined =
    surface === "dialog"
      ? undefined
      : (overlay.edge ??
        (surface === "drawer" ? defaultEdge.drawer : defaultEdge.sheet))

  const compiled = compileResponsiveTable<
    AdaptiveDialogSurface,
    Readonly<Record<string, string>>
  >(responsive, "dialog", {
    breakpoints: breakpointConfig.breakpoints,
    defaultEdge,
    defaultResponsive,
    ssrBreakpoint: breakpointConfig.ssrBreakpoint,
  })
  const hasVerticalDrawer = Object.values(compiled.table).some(
    (variant: ResolvedSurfaceVariant<AdaptiveDialogSurface>) =>
      variant.surface === "drawer" &&
      isVerticalEdge(getResolvedSurfaceEdge(variant)),
  )
  const hasSnapPoints =
    drawerProps?.snapPoints != null && drawerProps.snapPoints.length > 0
  const warnedSnapRef = useRef(false)

  useEffect(() => {
    if (
      !isDevEnvironment() ||
      !hasSnapPoints ||
      hasVerticalDrawer ||
      warnedSnapRef.current
    ) {
      return
    }
    warnedSnapRef.current = true
    console.warn(
      '[systheme] AdaptiveDialog: `snapPoints` is only supported on vertical Drawer edges ("bottom" or "top"), but no configured Breakpoint resolves to a vertical Drawer. `snapPoints` props have been ignored.',
    )
  }, [hasSnapPoints, hasVerticalDrawer])

  const snapPointsProps: OverlayDrawerSnapPointsConfig = !hasSnapPoints
    ? EMPTY_SNAP_POINTS
    : surface === "drawer" && isVerticalEdge(edge)
      ? {
          snapPoints: drawerProps.snapPoints,
          snapPoint: drawerProps.snapPoint,
          defaultSnapPoint: drawerProps.defaultSnapPoint,
          onSnapPointChange: drawerProps.onSnapPointChange,
          snapToSequentialPoints: drawerProps.snapToSequentialPoints,
        }
      : surface === "drawer" &&
          hasVerticalDrawer &&
          drawerProps.snapPoint === undefined
        ? {
            ...EMPTY_SNAP_POINTS,
            defaultSnapPoint:
              drawerProps.defaultSnapPoint ?? drawerProps.snapPoints[0],
          }
        : EMPTY_SNAP_POINTS

  const rootProps = overlay.getRootProps()
  const fallbackAdaptedPointerDismissal =
    disablePointerDismissal ?? overlay.modal === false
  const drawerDisablePointerDismissal =
    drawerProps?.disablePointerDismissal ?? fallbackAdaptedPointerDismissal
  const sheetDisablePointerDismissal =
    sheetProps?.disablePointerDismissal ?? fallbackAdaptedPointerDismissal
  const dialogDisablePointerDismissal = Boolean(disablePointerDismissal)

  const resolvedTriggerId =
    triggerId !== undefined
      ? triggerId
      : handle !== undefined
        ? overlay.activeTriggerId
        : undefined

  const activeTriggerIdRef = useRef(overlay.activeTriggerId)
  useIsomorphicLayoutEffect(() => {
    activeTriggerIdRef.current = overlay.activeTriggerId
  })

  const getDismissTriggerElement = useCallback((): HTMLElement | null => {
    const currentTriggerId = activeTriggerIdRef.current
    if (handle !== undefined && currentTriggerId !== null) {
      const registeredEl = handle.getTrigger(currentTriggerId)?.element
      if (registeredEl != null && registeredEl.isConnected) {
        return registeredEl
      }
    }
    return overlay.triggerRef.current
  }, [handle, overlay.triggerRef])

  const rootOnOpenChangeRef = useRef(rootProps.onOpenChange)
  useIsomorphicLayoutEffect(() => {
    rootOnOpenChangeRef.current = rootProps.onOpenChange
  })

  const onOutsideDismissOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: OverlaySurfaceChangeEventDetails) => {
      rootOnOpenChangeRef.current(nextOpen, eventDetails)
    },
    [],
  )

  const surfaceState = useMemo<AdaptiveDialogSurfaceState>(
    () => ({
      resolved: overlay.resolved,
      surface,
      edge,
      modal: overlay.modal,
    }),
    [edge, overlay.modal, overlay.resolved, surface],
  )

  const actionsValue = useMemo<AdaptiveDialogActionsContextValue>(
    () => ({
      setOpen: overlay.setOpen,
      close: overlay.close,
    }),
    [overlay.close, overlay.setOpen],
  )

  const runtimeValue = useMemo<AdaptiveDialogRuntimeContextValue>(
    () => ({
      sheetSurface,
      dialogDisablePointerDismissal,
      sheetDisablePointerDismissal,
      handle: handle as AdaptiveDialogHandleLike<unknown> | undefined,
      getTriggerProps:
        overlay.getTriggerProps as UseAdaptiveOverlayResult<"dialog">["getTriggerProps"],
      getContentProps: overlay.getContentProps,
      getDismissTriggerElement,
      onOutsideDismissOpenChange,
    }),
    [
      dialogDisablePointerDismissal,
      getDismissTriggerElement,
      handle,
      onOutsideDismissOpenChange,
      overlay.getContentProps,
      overlay.getTriggerProps,
      sheetDisablePointerDismissal,
      sheetSurface,
    ],
  )

  const renderedChildren = resolveOverlayChildren(children, overlay.payload)

  let rootTree: ReactNode
  if (surface === "dialog") {
    rootTree = (
      <DialogSurfaceRoot
        open={rootProps.open}
        modal={rootProps.modal}
        disablePointerDismissal={dialogDisablePointerDismissal}
        onOpenChange={
          rootProps.onOpenChange as DialogPrimitive.Root.Props["onOpenChange"]
        }
        onOpenChangeComplete={rootProps.onOpenChangeComplete}
        actionsRef={rootProps.actionsRef}
        handle={getDialogPrimitiveHandle(handle, true)}
        triggerId={resolvedTriggerId}
        defaultTriggerId={defaultTriggerId}
      >
        {renderedChildren}
      </DialogSurfaceRoot>
    )
  } else if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetRoot = sheetSurface.Root
    rootTree = (
      <SheetRoot
        open={rootProps.open}
        modal={rootProps.modal}
        disablePointerDismissal={sheetDisablePointerDismissal}
        onOpenChange={rootProps.onOpenChange}
        onOpenChangeComplete={rootProps.onOpenChangeComplete}
        actionsRef={rootProps.actionsRef}
        handle={getSheetPrimitiveHandle(handle, true)}
        triggerId={resolvedTriggerId}
        defaultTriggerId={defaultTriggerId}
      >
        {renderedChildren}
      </SheetRoot>
    )
  } else {
    rootTree = (
      <DrawerSurfaceRoot
        open={rootProps.open}
        edge={edge}
        modal={rootProps.modal}
        swipeDirection={overlay.drawerSwipeDirection}
        showSwipeHandle={drawerProps?.showSwipeHandle}
        disablePointerDismissal={drawerDisablePointerDismissal}
        onOpenChange={
          rootProps.onOpenChange as DrawerPrimitive.Root.Props["onOpenChange"]
        }
        onOpenChangeComplete={rootProps.onOpenChangeComplete}
        actionsRef={rootProps.actionsRef}
        handle={getDrawerPrimitiveHandle(handle, true)}
        triggerId={resolvedTriggerId}
        defaultTriggerId={defaultTriggerId}
        snapPoints={snapPointsProps.snapPoints}
        snapPoint={snapPointsProps.snapPoint}
        defaultSnapPoint={snapPointsProps.defaultSnapPoint}
        onSnapPointChange={
          snapPointsProps.onSnapPointChange as DrawerPrimitive.Root.Props["onSnapPointChange"]
        }
        snapToSequentialPoints={snapPointsProps.snapToSequentialPoints}
      >
        {renderedChildren}
      </DrawerSurfaceRoot>
    )
  }

  return (
    <AdaptiveDialogSurfaceContext value={surfaceState}>
      <AdaptiveDialogOpenContext value={overlay.open}>
        <AdaptiveDialogActionsContext value={actionsValue}>
          <AdaptiveDialogRuntimeContext value={runtimeValue}>
            {rootTree}
          </AdaptiveDialogRuntimeContext>
        </AdaptiveDialogActionsContext>
      </AdaptiveDialogOpenContext>
    </AdaptiveDialogSurfaceContext>
  )
}

function AdaptiveDialogTrigger<Payload = unknown>({
  handle,
  sheetSurface: sheetSurfaceProp,
  id,
  payload,
  onClick,
  ref,
  ...props
}: AdaptiveDialogTriggerProps<Payload>) {
  const surfaceContext = use(AdaptiveDialogSurfaceContext)
  const runtimeContext = use(AdaptiveDialogRuntimeContext)
  const generatedId = useId()
  const isDetached = handle !== undefined

  if (!isDetached && (surfaceContext === null || runtimeContext === null)) {
    throw new Error(
      "AdaptiveDialogTrigger must be used within an AdaptiveDialog or provided a handle prop.",
    )
  }

  const surfaceSnapshot = useSyncExternalStore(
    handle?.subscribeSurface ?? subscribeNoop,
    handle?.getSurfaceSnapshot ?? getEmptySurfaceSnapshot,
    handle?.getServerSurfaceSnapshot ?? getEmptySurfaceSnapshot,
  )

  const handleSheetSurface = useHandleSheetSurface(
    handle,
    isDetached && sheetSurfaceProp === undefined,
  )
  const resolvedSheetSurface =
    !isDetached && runtimeContext !== null
      ? runtimeContext.sheetSurface
      : (sheetSurfaceProp ?? handleSheetSurface)

  const rawSurface: AdaptiveDialogSurface =
    !isDetached && surfaceContext !== null
      ? surfaceContext.surface
      : isResponsiveDialogSurface(surfaceSnapshot.activeSurface)
        ? surfaceSnapshot.activeSurface
        : "dialog"
  const surface: AdaptiveDialogSurface =
    rawSurface === "sheet" && resolvedSheetSurface === undefined
      ? "drawer"
      : rawSurface
  const edge: EdgeDirection | undefined =
    surface === "dialog"
      ? undefined
      : !isDetached && surfaceContext !== null
        ? surfaceContext.edge
        : (surfaceSnapshot.activeEdge ?? undefined)

  const resolvedId = id ?? (isDetached ? generatedId : undefined)
  const elementRef = useRef<HTMLButtonElement | null>(null)
  const payloadRef = useRef(payload)
  const unregisterRef = useRef<(() => void) | null>(null)

  useIsomorphicLayoutEffect(() => {
    if (!isDetached || handle === undefined || resolvedId === undefined) {
      unregisterRef.current?.()
      unregisterRef.current = null
      return
    }
    unregisterRef.current = handle.registerTrigger(resolvedId, {
      payload: payloadRef.current,
      element: elementRef.current,
    })
    return () => {
      unregisterRef.current?.()
      unregisterRef.current = null
    }
  }, [handle, isDetached, resolvedId])

  useIsomorphicLayoutEffect(() => {
    payloadRef.current = payload
    if (!isDetached || handle === undefined || resolvedId === undefined) {
      return
    }
    unregisterRef.current = handle.registerTrigger(resolvedId, {
      payload,
      element: elementRef.current,
    })
  }, [handle, isDetached, payload, resolvedId])

  const attachDetachedRef = useCallback(
    (node: HTMLButtonElement | null) => {
      elementRef.current = node
      if (isDetached && handle !== undefined && resolvedId !== undefined) {
        if (node !== null) {
          unregisterRef.current = handle.registerTrigger(resolvedId, {
            payload: payloadRef.current,
            element: node,
          })
        } else {
          unregisterRef.current?.()
          unregisterRef.current = null
        }
      }
    },
    [handle, isDetached, resolvedId],
  )

  const detachedMergedRef = useMergedRefs<HTMLButtonElement>(
    attachDetachedRef,
    ref,
  )

  const inlineTriggerProps =
    !isDetached && runtimeContext !== null
      ? runtimeContext.getTriggerProps({
          id: resolvedId,
          payload,
          onClick: onClick as
            ((event: MouseEvent<HTMLElement>) => void) | undefined,
        })
      : undefined

  const triggerRef = useMergedRefs<HTMLButtonElement>(
    inlineTriggerProps !== undefined
      ? (inlineTriggerProps.ref as Ref<HTMLButtonElement>)
      : detachedMergedRef,
    inlineTriggerProps !== undefined ? ref : undefined,
  )
  const triggerOnClick =
    inlineTriggerProps !== undefined
      ? (inlineTriggerProps.onClick as ComponentProps<"button">["onClick"])
      : onClick

  if (surface === "dialog") {
    return (
      <DialogSurfaceTrigger
        ref={triggerRef as Ref<HTMLButtonElement>}
        id={resolvedId}
        handle={getDialogPrimitiveHandle(handle, isDetached)}
        payload={payload}
        onClick={triggerOnClick}
        {...props}
      />
    )
  }

  if (surface === "sheet" && resolvedSheetSurface !== undefined) {
    const SheetTrigger = resolvedSheetSurface.Trigger
    return (
      <SheetTrigger
        edge={edge}
        ref={triggerRef as Ref<HTMLButtonElement>}
        id={resolvedId}
        handle={getSheetPrimitiveHandle(handle, isDetached)}
        payload={payload}
        onClick={triggerOnClick}
        {...(props as Omit<
          Parameters<OverlaySheetSurfaceAdapter["Trigger"]>[0],
          "edge" | "ref" | "id" | "handle" | "payload" | "onClick"
        >)}
      />
    )
  }

  return (
    <DrawerSurfaceTrigger
      edge={edge}
      ref={triggerRef as Ref<HTMLButtonElement>}
      id={resolvedId}
      handle={getDrawerPrimitiveHandle(handle, isDetached)}
      payload={payload}
      onClick={triggerOnClick}
      {...(props as Omit<
        ComponentProps<typeof DrawerSurfaceTrigger<Payload>>,
        "edge" | "ref" | "id" | "handle" | "payload" | "onClick"
      >)}
    />
  )
}

function AdaptiveDialogContent({
  showCloseButton,
  closeIcon,
  finalFocus,
  className,
  innerClassName,
  render,
  children,
  ref,
  ...props
}: AdaptiveDialogContentProps) {
  const { surface, edge, modal } = useAdaptiveDialogSurfaceContext(
    "AdaptiveDialogContent",
  )
  const open = useAdaptiveDialogOpen()
  const {
    sheetSurface,
    dialogDisablePointerDismissal,
    sheetDisablePointerDismissal,
    handle,
    getContentProps,
    getDismissTriggerElement,
    onOutsideDismissOpenChange,
  } = useAdaptiveDialogRuntimeContext("AdaptiveDialogContent")

  const contentProps = getContentProps({
    finalFocus,
  })
  const mergedContentRef = useMergedRefs<HTMLDivElement>(
    contentProps.ref as Ref<HTMLDivElement>,
    ref,
  )
  const resolvedShowClose = resolveOverlayShowCloseButton(
    showCloseButton,
    surface,
  )

  if (surface === "dialog") {
    return (
      <DialogSurfaceContent
        ref={mergedContentRef}
        modal={modal}
        open={open}
        disablePointerDismissal={dialogDisablePointerDismissal}
        showCloseButton={resolvedShowClose}
        closeIcon={closeIcon}
        finalFocus={contentProps.finalFocus}
        data-adaptive-swapped={contentProps["data-adaptive-swapped"]}
        onOutsideDismissOpenChange={onOutsideDismissOpenChange}
        outsideDismissHandle={handle}
        getDismissTriggerElement={getDismissTriggerElement}
        componentName="AdaptiveDialog"
        className={className}
        render={render as ComponentProps<typeof DialogSurfaceContent>["render"]}
        {...props}
      >
        {children}
      </DialogSurfaceContent>
    )
  }

  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetContent = sheetSurface.Content
    return (
      <SheetContent
        edge={edge ?? "right"}
        modal={modal}
        open={open}
        disablePointerDismissal={sheetDisablePointerDismissal}
        showCloseButton={resolvedShowClose}
        closeIcon={closeIcon}
        innerDataSlot="adaptive-dialog-inner"
        padUnstructured
        innerClassName={innerClassName}
        componentName="AdaptiveDialog"
        className={className}
        ref={mergedContentRef}
        finalFocus={contentProps.finalFocus}
        data-adaptive-swapped={contentProps["data-adaptive-swapped"]}
        onOutsideDismissOpenChange={onOutsideDismissOpenChange}
        outsideDismissHandle={handle}
        getDismissTriggerElement={getDismissTriggerElement}
        render={render as OverlaySurfaceRenderProp | undefined}
        {...(props as Omit<
          Parameters<OverlaySheetSurfaceAdapter["Content"]>[0],
          | "edge"
          | "modal"
          | "open"
          | "disablePointerDismissal"
          | "showCloseButton"
          | "closeIcon"
          | "innerDataSlot"
          | "padUnstructured"
          | "innerClassName"
          | "componentName"
          | "className"
          | "ref"
          | "finalFocus"
          | "render"
        >)}
      >
        {children}
      </SheetContent>
    )
  }

  return (
    <DrawerSurfaceContent
      edge={edge ?? "bottom"}
      open={open}
      showCloseButton={resolvedShowClose}
      closeIcon={closeIcon}
      innerDataSlot="adaptive-dialog-inner"
      padUnstructured
      innerClassName={innerClassName}
      componentName="AdaptiveDialog"
      className={className}
      ref={mergedContentRef}
      finalFocus={contentProps.finalFocus}
      data-adaptive-swapped={contentProps["data-adaptive-swapped"]}
      render={render as ComponentProps<typeof DrawerSurfaceContent>["render"]}
      {...(props as Omit<
        ComponentProps<typeof DrawerSurfaceContent>,
        | "edge"
        | "open"
        | "showCloseButton"
        | "closeIcon"
        | "innerDataSlot"
        | "padUnstructured"
        | "innerClassName"
        | "componentName"
        | "className"
        | "ref"
        | "finalFocus"
        | "render"
      >)}
    >
      {children}
    </DrawerSurfaceContent>
  )
}

function AdaptiveDialogHeader({
  className,
  ...props
}: AdaptiveDialogHeaderProps) {
  const { surface, edge } = useAdaptiveDialogSurfaceContext(
    "AdaptiveDialogHeader",
  )
  const { sheetSurface } = useAdaptiveDialogRuntimeContext(
    "AdaptiveDialogHeader",
  )

  if (surface === "dialog") {
    return <DialogSurfaceHeader className={className} {...props} />
  }
  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetHeader = sheetSurface.Header
    return <SheetHeader edge={edge} className={className} {...props} />
  }
  return <DrawerSurfaceHeader edge={edge} className={className} {...props} />
}

function AdaptiveDialogBody({ className, ...props }: AdaptiveDialogBodyProps) {
  const { surface, edge } =
    useAdaptiveDialogSurfaceContext("AdaptiveDialogBody")
  const { sheetSurface } = useAdaptiveDialogRuntimeContext("AdaptiveDialogBody")

  if (surface === "dialog") {
    return (
      <DialogSurfaceBody
        dataSlot="adaptive-dialog-body"
        className={className}
        {...props}
      />
    )
  }
  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetBody = sheetSurface.Body
    return (
      <SheetBody
        dataSlot="adaptive-dialog-body"
        edge={edge}
        className={className}
        {...props}
      />
    )
  }
  return (
    <DrawerSurfaceBody
      dataSlot="adaptive-dialog-body"
      edge={edge}
      className={className}
      {...props}
    />
  )
}

function AdaptiveDialogFooter({
  showCloseButton = false,
  className,
  children,
  ...props
}: AdaptiveDialogFooterProps) {
  const { surface, edge } = useAdaptiveDialogSurfaceContext(
    "AdaptiveDialogFooter",
  )
  const { sheetSurface } = useAdaptiveDialogRuntimeContext(
    "AdaptiveDialogFooter",
  )

  if (surface === "dialog") {
    return (
      <DialogSurfaceFooter
        showCloseButton={showCloseButton}
        className={className}
        {...props}
      >
        {children}
      </DialogSurfaceFooter>
    )
  }
  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetFooter = sheetSurface.Footer
    return (
      <SheetFooter
        edge={edge}
        showCloseButton={showCloseButton}
        className={className}
        {...props}
      >
        {children}
      </SheetFooter>
    )
  }
  return (
    <DrawerSurfaceFooter
      edge={edge}
      showCloseButton={showCloseButton}
      className={className}
      {...props}
    >
      {children}
    </DrawerSurfaceFooter>
  )
}

function AdaptiveDialogTitle(props: AdaptiveDialogTitleProps) {
  const { surface, edge } = useAdaptiveDialogSurfaceContext(
    "AdaptiveDialogTitle",
  )
  const { sheetSurface } = useAdaptiveDialogRuntimeContext(
    "AdaptiveDialogTitle",
  )

  if (surface === "dialog") {
    return <DialogSurfaceTitle {...props} />
  }
  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetTitle = sheetSurface.Title
    return (
      <SheetTitle
        edge={edge}
        {...(props as Omit<
          Parameters<OverlaySheetSurfaceAdapter["Title"]>[0],
          "edge"
        >)}
      />
    )
  }
  return <DrawerSurfaceTitle edge={edge} {...props} />
}

function AdaptiveDialogDescription(props: AdaptiveDialogDescriptionProps) {
  const { surface, edge } = useAdaptiveDialogSurfaceContext(
    "AdaptiveDialogDescription",
  )
  const { sheetSurface } = useAdaptiveDialogRuntimeContext(
    "AdaptiveDialogDescription",
  )

  if (surface === "dialog") {
    return <DialogSurfaceDescription {...props} />
  }
  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetDescription = sheetSurface.Description
    return (
      <SheetDescription
        edge={edge}
        {...(props as Omit<
          Parameters<OverlaySheetSurfaceAdapter["Description"]>[0],
          "edge"
        >)}
      />
    )
  }
  return <DrawerSurfaceDescription edge={edge} {...props} />
}

function AdaptiveDialogClose(props: AdaptiveDialogCloseProps) {
  const { surface, edge } = useAdaptiveDialogSurfaceContext(
    "AdaptiveDialogClose",
  )
  const { sheetSurface } = useAdaptiveDialogRuntimeContext(
    "AdaptiveDialogClose",
  )

  if (surface === "dialog") {
    return <DialogSurfaceClose {...props} />
  }
  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetClose = sheetSurface.Close
    return (
      <SheetClose
        edge={edge}
        {...(props as Omit<
          Parameters<OverlaySheetSurfaceAdapter["Close"]>[0],
          "edge"
        >)}
      />
    )
  }
  return <DrawerSurfaceClose edge={edge} {...props} />
}

export {
  AdaptiveDialog,
  AdaptiveDialogBody,
  AdaptiveDialogClose,
  AdaptiveDialogContent,
  AdaptiveDialogDescription,
  AdaptiveDialogFooter,
  AdaptiveDialogHeader,
  AdaptiveDialogTitle,
  AdaptiveDialogTrigger,
  useAdaptiveDialogActions,
  useAdaptiveDialogOpen,
  useAdaptiveDialogSurface,
}
