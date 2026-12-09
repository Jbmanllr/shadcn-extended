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
  SheetSurfaceBody,
  SheetSurfaceClose,
  SheetSurfaceContent,
  SheetSurfaceDescription,
  SheetSurfaceFooter,
  SheetSurfaceHeader,
  SheetSurfaceRoot,
  SheetSurfaceTitle,
  SheetSurfaceTrigger,
} from "@/components/ui/sheet-surface"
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
  type OverlayShowCloseButton,
  type OverlaySurfaceChangeEventDetails,
  type OverlaySurfacePayloadRenderFn,
  type OverlaySurfaceRenderProp,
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
  type ResponsiveInput,
  type ResponsiveModalProp,
} from "@/lib/responsive-engine"
import { subscribeNoop } from "@/lib/runtime-primitives"

export type SysthemeSheetSurface = "sheet" | "drawer"

export type SysthemeSheetChangeEventDetails =
  | DialogPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails

export type SysthemeSheetPopupState = Pick<
  DialogPrimitive.Popup.State,
  "open" | "transitionStatus"
>

export type SysthemeSheetPopupRenderProp =
  ReactElement | ComponentRenderFn<HTMLProps, SysthemeSheetPopupState>

export type SysthemeSheetDrawerProps = OverlayDrawerOptions

export type SysthemeSheetSheetProps = OverlaySheetOptions

export interface SysthemeSheetHandleLike<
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

export interface SysthemeSheetProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> {
  readonly responsive?:
    ResponsiveInput<SysthemeSheetSurface, TBreakpoint> | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((open: boolean, eventDetails: SysthemeSheetChangeEventDetails) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<DialogPrimitive.Root.Actions | null> | undefined
  readonly modal?: ResponsiveModalProp<SysthemeSheetSurface> | undefined
  readonly disablePointerDismissal?: boolean | undefined
  readonly handle?: SysthemeSheetHandleLike<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  /** Options applied exclusively when resolved to the `"drawer"` **Surface**. */
  readonly drawerProps?: SysthemeSheetDrawerProps | undefined
  /** Options applied exclusively when resolved to the `"sheet"` **Surface**. */
  readonly sheetProps?: SysthemeSheetSheetProps | undefined
  readonly children?:
    ReactNode | OverlaySurfacePayloadRenderFn<Payload> | undefined
}

export interface SysthemeSheetTriggerProps<Payload = unknown> extends Omit<
  DialogPrimitive.Trigger.Props<Payload>,
  "handle"
> {
  readonly handle?: SysthemeSheetHandleLike<Payload> | undefined
}

export interface SysthemeSheetContentProps extends Omit<
  DialogPrimitive.Popup.Props,
  "className" | "style" | "render"
> {
  /**
   * Controls corner close-button visibility per **Surface** (`true` on `"sheet"`,
   * `false` on `"drawer"` by default).
   */
  readonly showCloseButton?:
    OverlayShowCloseButton<SysthemeSheetSurface> | undefined
  /** Custom icon rendered inside the corner close button on `"sheet"` and `"drawer"`. */
  readonly closeIcon?: ReactNode | undefined
  /**
   * String-only CSS classes forwarded to unmodified stock `SheetContent` or
   * `DrawerContent` (ADR-0002; function-form `className` is intentionally
   * omitted to avoid forking host primitives).
   */
  readonly className?: string | undefined
  /**
   * CSS classes applied to the adapted inner layout shell
   * (`[data-slot="systheme-sheet-inner"]`) on `"sheet"` and `"drawer"`.
   */
  readonly innerClassName?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: SysthemeSheetPopupState) => CSSProperties | undefined)
    | undefined
  readonly render?: SysthemeSheetPopupRenderProp | undefined
}

export type SysthemeSheetHeaderProps = ComponentProps<"div">
export type SysthemeSheetTitleProps = DialogPrimitive.Title.Props
export type SysthemeSheetDescriptionProps = DialogPrimitive.Description.Props
export type SysthemeSheetBodyProps = ComponentProps<"div">
export interface SysthemeSheetFooterProps extends ComponentProps<"div"> {
  /**
   * Renders a built-in `"Close"` action button with `>= 44×44 px` coarse-pointer
   * touch-target sizing on both `"sheet"` and `"drawer"`. Defaults to `false`.
   */
  readonly showCloseButton?: boolean | undefined
}
export type SysthemeSheetCloseProps = DialogPrimitive.Close.Props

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

function isResponsiveSheetSurface(
  value: string | null | undefined,
): value is SysthemeSheetSurface {
  return value === "sheet" || value === "drawer"
}

function getDrawerPrimitiveHandle<Payload>(
  handle: SysthemeSheetHandleLike<Payload> | undefined,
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
  handle: SysthemeSheetHandleLike<Payload> | undefined,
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

interface SysthemeSheetContextValue {
  readonly surface: SysthemeSheetSurface
  readonly edge: EdgeDirection
  readonly modal: OverlayModalMode
  readonly open: boolean
  readonly sheetDisablePointerDismissal: boolean
  readonly handle: SysthemeSheetHandleLike<unknown> | undefined
  readonly getTriggerProps: UseAdaptiveOverlayResult<"sheet">["getTriggerProps"]
  readonly getContentProps: UseAdaptiveOverlayResult<"sheet">["getContentProps"]
  readonly getDismissTriggerElement: () => HTMLElement | null
  readonly onOutsideDismissOpenChange: (
    open: boolean,
    eventDetails: OverlaySurfaceChangeEventDetails,
  ) => void
}

const SysthemeSheetContext = createContext<SysthemeSheetContextValue | null>(
  null,
)

function useSysthemeSheetContext(partName: string): SysthemeSheetContextValue {
  const context = use(SysthemeSheetContext)
  if (context === null) {
    throw new Error(`${partName} must be used within a SysthemeSheet.`)
  }
  return context
}

export function SysthemeSheet<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>({
  responsive,
  open,
  defaultOpen,
  onOpenChange,
  onOpenChangeComplete,
  actionsRef,
  modal,
  disablePointerDismissal,
  handle,
  triggerId,
  defaultTriggerId,
  drawerProps,
  sheetProps,
  children,
}: SysthemeSheetProps<Payload, TBreakpoint>) {
  const breakpointConfig = useResponsiveBreakpointConfig()
  const defaultEdge = useResponsiveDefaultEdge()
  const defaultResponsive =
    responsive === undefined
      ? use(ResponsiveDefaultResponsiveContext)
      : undefined

  const overlay = useAdaptiveOverlay<"sheet", Payload, TBreakpoint>({
    responsive,
    nativeSurface: "sheet",
    allowSheet: true,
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
    componentName: "SysthemeSheet",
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

  const surface: SysthemeSheetSurface =
    overlay.surface === "drawer" ? "drawer" : "sheet"
  const edge: EdgeDirection =
    overlay.edge ??
    (surface === "drawer" ? defaultEdge.drawer : defaultEdge.sheet)

  const compiled = compileResponsiveTable<
    SysthemeSheetSurface,
    Readonly<Record<string, string>>
  >(responsive, "sheet", {
    breakpoints: breakpointConfig.breakpoints,
    defaultEdge,
    defaultResponsive,
    ssrBreakpoint: breakpointConfig.ssrBreakpoint,
  })
  const hasVerticalDrawer = Object.values(compiled.table).some(
    (variant: ResolvedSurfaceVariant<SysthemeSheetSurface>) =>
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
      '[systheme] SysthemeSheet: `snapPoints` is only supported on vertical Drawer edges ("bottom" or "top"), but no configured Breakpoint resolves to a vertical Drawer. `snapPoints` props have been ignored.',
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
  const fallbackPointerDismissal =
    disablePointerDismissal ?? overlay.modal === false
  const drawerDisablePointerDismissal =
    drawerProps?.disablePointerDismissal ?? fallbackPointerDismissal
  const sheetDisablePointerDismissal =
    sheetProps?.disablePointerDismissal ?? fallbackPointerDismissal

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

  const contextValue = useMemo<SysthemeSheetContextValue>(
    () => ({
      surface,
      edge,
      modal: overlay.modal,
      open: overlay.open,
      sheetDisablePointerDismissal,
      handle: handle as SysthemeSheetHandleLike<unknown> | undefined,
      getTriggerProps:
        overlay.getTriggerProps as UseAdaptiveOverlayResult<"sheet">["getTriggerProps"],
      getContentProps: overlay.getContentProps,
      getDismissTriggerElement,
      onOutsideDismissOpenChange,
    }),
    [
      edge,
      getDismissTriggerElement,
      handle,
      onOutsideDismissOpenChange,
      overlay.getContentProps,
      overlay.getTriggerProps,
      overlay.modal,
      overlay.open,
      sheetDisablePointerDismissal,
      surface,
    ],
  )

  const renderedChildren = resolveOverlayChildren(children, overlay.payload)

  return (
    <SysthemeSheetContext value={contextValue}>
      {surface === "sheet" ? (
        <SheetSurfaceRoot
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
        </SheetSurfaceRoot>
      ) : (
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
      )}
    </SysthemeSheetContext>
  )
}

export function SysthemeSheetTrigger<Payload = unknown>({
  handle,
  payload,
  id,
  onClick,
  ref,
  ...props
}: SysthemeSheetTriggerProps<Payload>) {
  const rootContext = use(SysthemeSheetContext)
  const generatedId = useId()
  const isDetached = handle !== undefined

  if (!isDetached && rootContext === null) {
    throw new Error(
      "SysthemeSheetTrigger must be used within a SysthemeSheet or provided a `handle`.",
    )
  }

  const surfaceSnapshot = useSyncExternalStore(
    handle?.subscribeSurface ?? subscribeNoop,
    handle?.getSurfaceSnapshot ?? getEmptySurfaceSnapshot,
    handle?.getServerSurfaceSnapshot ?? getEmptySurfaceSnapshot,
  )

  const surface: SysthemeSheetSurface =
    !isDetached && rootContext !== null
      ? rootContext.surface
      : isResponsiveSheetSurface(surfaceSnapshot.activeSurface)
        ? surfaceSnapshot.activeSurface
        : "sheet"
  const edge: EdgeDirection | undefined =
    !isDetached && rootContext !== null
      ? rootContext.edge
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
    !isDetached && rootContext !== null
      ? rootContext.getTriggerProps({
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

  if (surface === "sheet") {
    return (
      <SheetSurfaceTrigger
        edge={edge}
        id={resolvedId}
        ref={triggerRef as Ref<HTMLButtonElement>}
        handle={getSheetPrimitiveHandle(handle, isDetached)}
        payload={payload}
        onClick={triggerOnClick}
        {...(props as Omit<
          ComponentProps<typeof SheetSurfaceTrigger<Payload>>,
          "edge" | "id" | "ref" | "handle" | "payload" | "onClick"
        >)}
      />
    )
  }

  return (
    <DrawerSurfaceTrigger
      edge={edge}
      id={resolvedId}
      ref={triggerRef as Ref<HTMLButtonElement>}
      handle={getDrawerPrimitiveHandle(handle, isDetached)}
      payload={payload}
      onClick={triggerOnClick}
      {...(props as Omit<
        ComponentProps<typeof DrawerSurfaceTrigger<Payload>>,
        "edge" | "id" | "ref" | "handle" | "payload" | "onClick"
      >)}
    />
  )
}

export function SysthemeSheetContent({
  showCloseButton,
  closeIcon,
  className,
  innerClassName,
  finalFocus,
  render,
  ref,
  children,
  ...props
}: SysthemeSheetContentProps) {
  const {
    surface,
    edge,
    modal,
    open,
    sheetDisablePointerDismissal,
    handle,
    getContentProps,
    getDismissTriggerElement,
    onOutsideDismissOpenChange,
  } = useSysthemeSheetContext("SysthemeSheetContent")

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

  if (surface === "sheet") {
    return (
      <SheetSurfaceContent
        edge={edge}
        modal={modal}
        open={open}
        disablePointerDismissal={sheetDisablePointerDismissal}
        showCloseButton={resolvedShowClose}
        closeIcon={closeIcon}
        innerDataSlot="systheme-sheet-inner"
        padUnstructured
        innerClassName={innerClassName}
        componentName="SysthemeSheet"
        className={className}
        ref={mergedContentRef}
        finalFocus={contentProps.finalFocus}
        data-adaptive-swapped={contentProps["data-adaptive-swapped"]}
        onOutsideDismissOpenChange={onOutsideDismissOpenChange}
        outsideDismissHandle={handle}
        getDismissTriggerElement={getDismissTriggerElement}
        render={render as OverlaySurfaceRenderProp | undefined}
        {...(props as Omit<
          ComponentProps<typeof SheetSurfaceContent>,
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
      </SheetSurfaceContent>
    )
  }

  return (
    <DrawerSurfaceContent
      edge={edge}
      open={open}
      showCloseButton={resolvedShowClose}
      closeIcon={closeIcon}
      innerDataSlot="systheme-sheet-inner"
      padUnstructured
      innerClassName={innerClassName}
      componentName="SysthemeSheet"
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

export function SysthemeSheetHeader({
  className,
  ...props
}: SysthemeSheetHeaderProps) {
  const { surface, edge } = useSysthemeSheetContext("SysthemeSheetHeader")

  if (surface === "sheet") {
    return <SheetSurfaceHeader edge={edge} className={className} {...props} />
  }

  return <DrawerSurfaceHeader edge={edge} className={className} {...props} />
}

export function SysthemeSheetTitle(props: SysthemeSheetTitleProps) {
  const { surface, edge } = useSysthemeSheetContext("SysthemeSheetTitle")

  if (surface === "sheet") {
    return (
      <SheetSurfaceTitle
        edge={edge}
        {...(props as Omit<ComponentProps<typeof SheetSurfaceTitle>, "edge">)}
      />
    )
  }

  return <DrawerSurfaceTitle edge={edge} {...props} />
}

export function SysthemeSheetDescription(props: SysthemeSheetDescriptionProps) {
  const { surface, edge } = useSysthemeSheetContext("SysthemeSheetDescription")

  if (surface === "sheet") {
    return (
      <SheetSurfaceDescription
        edge={edge}
        {...(props as Omit<
          ComponentProps<typeof SheetSurfaceDescription>,
          "edge"
        >)}
      />
    )
  }

  return <DrawerSurfaceDescription edge={edge} {...props} />
}

export function SysthemeSheetBody({
  className,
  ...props
}: SysthemeSheetBodyProps) {
  const { surface, edge } = useSysthemeSheetContext("SysthemeSheetBody")

  if (surface === "sheet") {
    return (
      <SheetSurfaceBody
        dataSlot="systheme-sheet-body"
        edge={edge}
        className={className}
        {...props}
      />
    )
  }

  return (
    <DrawerSurfaceBody
      dataSlot="systheme-sheet-body"
      edge={edge}
      className={className}
      {...props}
    />
  )
}

export function SysthemeSheetFooter({
  showCloseButton = false,
  className,
  children,
  ...props
}: SysthemeSheetFooterProps) {
  const { surface, edge } = useSysthemeSheetContext("SysthemeSheetFooter")

  if (surface === "sheet") {
    return (
      <SheetSurfaceFooter
        edge={edge}
        showCloseButton={showCloseButton}
        className={className}
        {...props}
      >
        {children}
      </SheetSurfaceFooter>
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

export function SysthemeSheetClose(props: SysthemeSheetCloseProps) {
  const { surface, edge } = useSysthemeSheetContext("SysthemeSheetClose")

  if (surface === "sheet") {
    return (
      <SheetSurfaceClose
        edge={edge}
        {...(props as Omit<ComponentProps<typeof SheetSurfaceClose>, "edge">)}
      />
    )
  }

  return <DrawerSurfaceClose edge={edge} {...props} />
}
