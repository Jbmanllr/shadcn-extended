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

export type SysthemeDialogSurface = "dialog" | "drawer" | "sheet"

export type SysthemeDialogChangeEventDetails =
  | DialogPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails

export type SysthemeDialogDrawerProps = OverlayDrawerOptions

export type SysthemeDialogSheetProps = OverlaySheetOptions

export interface SysthemeDialogHandleLike<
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

interface SysthemeDialogBaseProps<Payload = unknown> {
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly modal?: ResponsiveModalProp<SysthemeDialogSurface> | undefined
  readonly disablePointerDismissal?: boolean | undefined
  readonly onOpenChange?:
    | ((open: boolean, eventDetails: SysthemeDialogChangeEventDetails) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<DialogPrimitive.Root.Actions | null> | undefined
  readonly handle?: SysthemeDialogHandleLike<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  /** Options applied exclusively when resolved to the `"drawer"` **Surface**. */
  readonly drawerProps?: SysthemeDialogDrawerProps | undefined
  readonly children?:
    ReactNode | OverlaySurfacePayloadRenderFn<Payload> | undefined
}

export type SysthemeDialogProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> = SysthemeDialogBaseProps<Payload> &
  SheetSurfaceOptInProps<
    "dialog",
    OverlaySheetSurfaceAdapter,
    SysthemeDialogSheetProps,
    TBreakpoint
  >

export type SysthemeDialogTriggerState = DialogPrimitive.Trigger.State

export interface SysthemeDialogTriggerProps<Payload = unknown> extends Omit<
  DialogPrimitive.Trigger.Props<Payload>,
  "handle"
> {
  readonly handle?: SysthemeDialogHandleLike<Payload> | undefined
  /**
   * Optional opt-in Sheet adapter for detached triggers whose root mounts
   * `sheetSurface={sheetSurface}`. Usually inferred automatically from `handle`.
   */
  readonly sheetSurface?: OverlaySheetSurfaceAdapter | undefined
}

export type SysthemeDialogContentState = Pick<
  DialogPrimitive.Popup.State,
  "open" | "transitionStatus"
>

export interface SysthemeDialogContentProps extends Omit<
  DialogPrimitive.Popup.Props,
  "className" | "render" | "style"
> {
  /**
   * Controls corner close-button visibility per **Surface** (`true` on `"dialog"`
   * and `"sheet"`, `false` on `"drawer"` by default).
   */
  readonly showCloseButton?:
    OverlayShowCloseButton<SysthemeDialogSurface> | undefined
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
   * inner layout shell (`[data-slot="systheme-dialog-inner"]`); ignored on
   * the `"dialog"` **Native Surface**.
   */
  readonly innerClassName?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: SysthemeDialogContentState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, SysthemeDialogContentState>
    | undefined
}

export type SysthemeDialogHeaderProps = ComponentProps<"div">

export type SysthemeDialogBodyProps = ComponentProps<"div">

export interface SysthemeDialogFooterProps extends ComponentProps<"div"> {
  /**
   * Renders a built-in `"Close"` action button with `>= 44×44 px` coarse-pointer
   * touch-target sizing across all **Surfaces**. Defaults to `false`.
   */
  readonly showCloseButton?: boolean | undefined
}

export type SysthemeDialogTitleProps = DialogPrimitive.Title.Props

export type SysthemeDialogDescriptionProps = DialogPrimitive.Description.Props

export type SysthemeDialogCloseProps = DialogPrimitive.Close.Props

const SHEET_ADAPTER_HANDLE_KEY = "systheme-sheet-surface-adapter"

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
): value is SysthemeDialogSurface {
  return value === "dialog" || value === "drawer" || value === "sheet"
}

function getDialogPrimitiveHandle<Payload>(
  handle: SysthemeDialogHandleLike<Payload> | undefined,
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
  handle: SysthemeDialogHandleLike<Payload> | undefined,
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
  handle: SysthemeDialogHandleLike<Payload> | undefined,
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

export interface SysthemeDialogSurfaceState {
  readonly resolved: ResolvedSurfaceVariant<SysthemeDialogSurface>
  readonly surface: SysthemeDialogSurface
  readonly edge: EdgeDirection | undefined
  readonly modal: OverlayModalMode
}

export interface SysthemeDialogActionsContextValue {
  readonly setOpen: (open: boolean) => void
  readonly close: () => void
}

interface SysthemeDialogRuntimeContextValue {
  readonly sheetSurface: OverlaySheetSurfaceAdapter | undefined
  readonly dialogDisablePointerDismissal: boolean
  readonly sheetDisablePointerDismissal: boolean
  readonly handle: SysthemeDialogHandleLike<unknown> | undefined
  readonly getTriggerProps: UseAdaptiveOverlayResult<"dialog">["getTriggerProps"]
  readonly getContentProps: UseAdaptiveOverlayResult<"dialog">["getContentProps"]
  readonly getDismissTriggerElement: () => HTMLElement | null
  readonly onOutsideDismissOpenChange: (
    open: boolean,
    eventDetails: OverlaySurfaceChangeEventDetails,
  ) => void
}

const SysthemeDialogSurfaceContext =
  createContext<SysthemeDialogSurfaceState | null>(null)
const SysthemeDialogOpenContext = createContext<boolean | null>(null)
const SysthemeDialogActionsContext =
  createContext<SysthemeDialogActionsContextValue | null>(null)
const SysthemeDialogRuntimeContext =
  createContext<SysthemeDialogRuntimeContextValue | null>(null)

function useSysthemeDialogSurfaceContext(
  partName: string,
): SysthemeDialogSurfaceState {
  const context = use(SysthemeDialogSurfaceContext)
  if (context === null) {
    throw new Error(`${partName} must be used within a SysthemeDialog.`)
  }
  return context
}

function useSysthemeDialogRuntimeContext(
  partName: string,
): SysthemeDialogRuntimeContextValue {
  const context = use(SysthemeDialogRuntimeContext)
  if (context === null) {
    throw new Error(`${partName} must be used within a SysthemeDialog.`)
  }
  return context
}

/** Reads the active Surface, Edge Direction, and modal policy inside `<SysthemeDialog>`. */
function useSysthemeDialogSurface(): SysthemeDialogSurfaceState {
  return useSysthemeDialogSurfaceContext("useSysthemeDialogSurface")
}

/** Reads the live open state inside `<SysthemeDialog>`. */
function useSysthemeDialogOpen(): boolean {
  const open = use(SysthemeDialogOpenContext)
  if (open === null) {
    throw new Error(
      "useSysthemeDialogOpen must be used within a SysthemeDialog.",
    )
  }
  return open
}

/** Reads imperative open/close actions inside `<SysthemeDialog>`. */
function useSysthemeDialogActions(): SysthemeDialogActionsContextValue {
  const actions = use(SysthemeDialogActionsContext)
  if (actions === null) {
    throw new Error(
      "useSysthemeDialogActions must be used within a SysthemeDialog.",
    )
  }
  return actions
}

function SysthemeDialog<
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
}: SysthemeDialogProps<Payload, TBreakpoint>) {
  const breakpointConfig = useResponsiveBreakpointConfig()
  const defaultEdge = useResponsiveDefaultEdge()
  const defaultResponsive =
    responsive === undefined
      ? use(ResponsiveDefaultResponsiveContext)
      : undefined

  if (
    handle !== undefined &&
    sheetSurface !== undefined &&
    handle.getPrimitiveHandle !== undefined
  ) {
    handle.getPrimitiveHandle(SHEET_ADAPTER_HANDLE_KEY, () => sheetSurface)
  }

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
    componentName: "SysthemeDialog",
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

  const surface: SysthemeDialogSurface =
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
    SysthemeDialogSurface,
    Readonly<Record<string, string>>
  >(responsive, "dialog", {
    breakpoints: breakpointConfig.breakpoints,
    defaultEdge,
    defaultResponsive,
    ssrBreakpoint: breakpointConfig.ssrBreakpoint,
  })
  const hasVerticalDrawer = Object.values(compiled.table).some(
    (variant: ResolvedSurfaceVariant<SysthemeDialogSurface>) =>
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
      '[systheme] SysthemeDialog: `snapPoints` is only supported on vertical Drawer edges ("bottom" or "top"), but no configured Breakpoint resolves to a vertical Drawer. `snapPoints` props have been ignored.',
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

  const getDismissTriggerElement = useCallback((): HTMLElement | null => {
    if (handle !== undefined && overlay.activeTriggerId !== null) {
      const registeredEl = handle.getTrigger(overlay.activeTriggerId)?.element
      if (registeredEl != null && registeredEl.isConnected) {
        return registeredEl
      }
    }
    return overlay.triggerRef.current
  }, [handle, overlay.activeTriggerId, overlay.triggerRef])

  const onOutsideDismissOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: OverlaySurfaceChangeEventDetails) => {
      rootProps.onOpenChange(nextOpen, eventDetails)
    },
    [rootProps],
  )

  const surfaceState = useMemo<SysthemeDialogSurfaceState>(
    () => ({
      resolved: overlay.resolved,
      surface,
      edge,
      modal: overlay.modal,
    }),
    [edge, overlay.modal, overlay.resolved, surface],
  )

  const actionsValue = useMemo<SysthemeDialogActionsContextValue>(
    () => ({
      setOpen: overlay.setOpen,
      close: overlay.close,
    }),
    [overlay.close, overlay.setOpen],
  )

  const runtimeValue = useMemo<SysthemeDialogRuntimeContextValue>(
    () => ({
      sheetSurface,
      dialogDisablePointerDismissal,
      sheetDisablePointerDismissal,
      handle: handle as SysthemeDialogHandleLike<unknown> | undefined,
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
    <SysthemeDialogSurfaceContext value={surfaceState}>
      <SysthemeDialogOpenContext value={overlay.open}>
        <SysthemeDialogActionsContext value={actionsValue}>
          <SysthemeDialogRuntimeContext value={runtimeValue}>
            {rootTree}
          </SysthemeDialogRuntimeContext>
        </SysthemeDialogActionsContext>
      </SysthemeDialogOpenContext>
    </SysthemeDialogSurfaceContext>
  )
}

function SysthemeDialogTrigger<Payload = unknown>({
  handle,
  sheetSurface: sheetSurfaceProp,
  id,
  payload,
  onClick,
  ref,
  ...props
}: SysthemeDialogTriggerProps<Payload>) {
  const surfaceContext = use(SysthemeDialogSurfaceContext)
  const runtimeContext = use(SysthemeDialogRuntimeContext)
  const generatedId = useId()
  const isDetached = handle !== undefined

  if (!isDetached && (surfaceContext === null || runtimeContext === null)) {
    throw new Error(
      "SysthemeDialogTrigger must be used within a SysthemeDialog or provided a handle prop.",
    )
  }

  const surfaceSnapshot = useSyncExternalStore(
    handle?.subscribeSurface ?? subscribeNoop,
    handle?.getSurfaceSnapshot ?? getEmptySurfaceSnapshot,
    handle?.getServerSurfaceSnapshot ?? getEmptySurfaceSnapshot,
  )

  const resolvedSheetSurface =
    !isDetached && runtimeContext !== null
      ? runtimeContext.sheetSurface
      : (sheetSurfaceProp ??
        (handle?.getPrimitiveHandle !== undefined
          ? handle.getPrimitiveHandle<OverlaySheetSurfaceAdapter | undefined>(
              SHEET_ADAPTER_HANDLE_KEY,
              () => undefined,
            )
          : undefined))

  const rawSurface: SysthemeDialogSurface =
    !isDetached && surfaceContext !== null
      ? surfaceContext.surface
      : isResponsiveDialogSurface(surfaceSnapshot.activeSurface)
        ? surfaceSnapshot.activeSurface
        : "dialog"
  const surface: SysthemeDialogSurface =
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

function SysthemeDialogContent({
  showCloseButton,
  closeIcon,
  finalFocus,
  className,
  innerClassName,
  render,
  children,
  ref,
  ...props
}: SysthemeDialogContentProps) {
  const { surface, edge, modal } = useSysthemeDialogSurfaceContext(
    "SysthemeDialogContent",
  )
  const open = useSysthemeDialogOpen()
  const {
    sheetSurface,
    dialogDisablePointerDismissal,
    sheetDisablePointerDismissal,
    handle,
    getContentProps,
    getDismissTriggerElement,
    onOutsideDismissOpenChange,
  } = useSysthemeDialogRuntimeContext("SysthemeDialogContent")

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
        componentName="SysthemeDialog"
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
        innerDataSlot="systheme-dialog-inner"
        padUnstructured
        innerClassName={innerClassName}
        componentName="SysthemeDialog"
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
      innerDataSlot="systheme-dialog-inner"
      padUnstructured
      innerClassName={innerClassName}
      componentName="SysthemeDialog"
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

function SysthemeDialogHeader({
  className,
  ...props
}: SysthemeDialogHeaderProps) {
  const { surface, edge } = useSysthemeDialogSurfaceContext(
    "SysthemeDialogHeader",
  )
  const { sheetSurface } = useSysthemeDialogRuntimeContext(
    "SysthemeDialogHeader",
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

function SysthemeDialogBody({ className, ...props }: SysthemeDialogBodyProps) {
  const { surface, edge } =
    useSysthemeDialogSurfaceContext("SysthemeDialogBody")
  const { sheetSurface } = useSysthemeDialogRuntimeContext("SysthemeDialogBody")

  if (surface === "dialog") {
    return (
      <DialogSurfaceBody
        dataSlot="systheme-dialog-body"
        className={className}
        {...props}
      />
    )
  }
  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetBody = sheetSurface.Body
    return (
      <SheetBody
        dataSlot="systheme-dialog-body"
        edge={edge}
        className={className}
        {...props}
      />
    )
  }
  return (
    <DrawerSurfaceBody
      dataSlot="systheme-dialog-body"
      edge={edge}
      className={className}
      {...props}
    />
  )
}

function SysthemeDialogFooter({
  showCloseButton = false,
  className,
  children,
  ...props
}: SysthemeDialogFooterProps) {
  const { surface, edge } = useSysthemeDialogSurfaceContext(
    "SysthemeDialogFooter",
  )
  const { sheetSurface } = useSysthemeDialogRuntimeContext(
    "SysthemeDialogFooter",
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

function SysthemeDialogTitle(props: SysthemeDialogTitleProps) {
  const { surface, edge } = useSysthemeDialogSurfaceContext(
    "SysthemeDialogTitle",
  )
  const { sheetSurface } = useSysthemeDialogRuntimeContext(
    "SysthemeDialogTitle",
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

function SysthemeDialogDescription(props: SysthemeDialogDescriptionProps) {
  const { surface, edge } = useSysthemeDialogSurfaceContext(
    "SysthemeDialogDescription",
  )
  const { sheetSurface } = useSysthemeDialogRuntimeContext(
    "SysthemeDialogDescription",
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

function SysthemeDialogClose(props: SysthemeDialogCloseProps) {
  const { surface, edge } = useSysthemeDialogSurfaceContext(
    "SysthemeDialogClose",
  )
  const { sheetSurface } = useSysthemeDialogRuntimeContext(
    "SysthemeDialogClose",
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
  SysthemeDialog,
  SysthemeDialogBody,
  SysthemeDialogClose,
  SysthemeDialogContent,
  SysthemeDialogDescription,
  SysthemeDialogFooter,
  SysthemeDialogHeader,
  SysthemeDialogTitle,
  SysthemeDialogTrigger,
  useSysthemeDialogActions,
  useSysthemeDialogOpen,
  useSysthemeDialogSurface,
}
