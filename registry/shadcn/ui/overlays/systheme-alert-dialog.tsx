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
import { AlertDialog as AlertDialogPrimitive } from "@base-ui/react/alert-dialog"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { cn } from "cn"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import {
  AlertDrawerSurfaceClose,
  AlertDrawerSurfaceContent,
  AlertDrawerSurfaceDescription,
  AlertDrawerSurfaceFooter,
  AlertDrawerSurfaceHeader,
  AlertDrawerSurfaceRoot,
  AlertDrawerSurfaceTitle,
  AlertDrawerSurfaceTrigger,
} from "@/components/ui/alert-drawer-surface"
import { Button } from "@/components/ui/button"
import {
  useAdaptiveOverlay,
  type AdaptiveOverlayChangeEventDetails,
  type AdaptiveOverlayHandleLike,
  type UseAdaptiveOverlayResult,
} from "@/hooks/use-adaptive-overlay"
import {
  hasAccessibleDialogName,
  resolveEmptyStateClassName,
  resolveOverlayChildren,
  type OverlaySheetSurfaceAdapter,
  type OverlaySurfacePayloadRenderFn,
  type OverlaySurfaceRenderProp,
  type ResponsiveOverlayInputWithoutSheet,
  type ResponsiveOverlayInputWithSheet,
} from "@/lib/overlay-surface-contract"
import {
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useSyncedFallbackRender,
  useSyncedRenderElementId,
} from "@/lib/react-utils"
import { useResponsiveDefaultEdge } from "@/lib/responsive-config-context"
import {
  isDevEnvironment,
  type Breakpoint,
  type EdgeDirection,
} from "@/lib/responsive-engine"
import { subscribeNoop } from "@/lib/runtime-primitives"

/** Active presentation **Surface** rendered by `<SysthemeAlertDialog>`. */
export type SysthemeAlertDialogSurface = "alert-dialog" | "drawer" | "sheet"

/** Union of Base UI change-event details emitted by `AlertDialog`, `Drawer`, and `Dialog` (`Sheet`). */
export type SysthemeAlertDialogChangeEventDetails =
  | AlertDialogPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails

export interface SysthemeAlertDialogHandleLike<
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

interface SysthemeAlertDialogBaseProps<Payload = unknown> {
  /** Controlled open state. */
  readonly open?: boolean | undefined
  /** Initial uncontrolled open state. */
  readonly defaultOpen?: boolean | undefined
  /** Cancelable open-state change callback; non-dismissible backdrop/swipe interactions are blocked internally. */
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: SysthemeAlertDialogChangeEventDetails,
      ) => void)
    | undefined
  /** Callback invoked after open/close transitions finish. */
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  /** Imperative handle exposing `close()` and `unmount()` actions. */
  readonly actionsRef?:
    RefObject<AlertDialogPrimitive.Root.Actions | null> | undefined
  /** Detached overlay handle (`createAdaptiveOverlayHandle()`) for external triggers and payloads. */
  readonly handle?: SysthemeAlertDialogHandleLike<Payload> | undefined
  /** Controlled active trigger id when sharing one dialog across multiple triggers. */
  readonly triggerId?: string | null | undefined
  /** Initial uncontrolled trigger id when sharing one dialog across multiple triggers. */
  readonly defaultTriggerId?: string | null | undefined
  /** Static children or payload-aware render callback `(ctx) => ReactNode`. */
  readonly children?:
    ReactNode | OverlaySurfacePayloadRenderFn<Payload> | undefined
}

type SysthemeAlertDialogSheetSurfaceOptInProps<
  TBreakpoint extends string = Breakpoint,
> =
  | {
      readonly sheetSurface?: undefined
      /** Breakpoint-to-Surface map adapting between `"alert-dialog"` (**Native Surface**) and `"drawer"`. Pass `sheetSurface` to unlock `"sheet"`. */
      readonly responsive?:
        | ResponsiveOverlayInputWithoutSheet<"alert-dialog", TBreakpoint>
        | undefined
    }
  | {
      readonly sheetSurface: OverlaySheetSurfaceAdapter
      /** Breakpoint-to-Surface map adapting between `"alert-dialog"` (**Native Surface**), `"drawer"`, and `"sheet"`. */
      readonly responsive?:
        ResponsiveOverlayInputWithSheet<"alert-dialog", TBreakpoint> | undefined
    }

/** Props for `<SysthemeAlertDialog>`. */
export type SysthemeAlertDialogProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> = SysthemeAlertDialogBaseProps<Payload> &
  SysthemeAlertDialogSheetSurfaceOptInProps<TBreakpoint>

/** State passed to `SysthemeAlertDialogTrigger` render callbacks. */
export type SysthemeAlertDialogTriggerState = AlertDialogPrimitive.Trigger.State

/** Props for `<SysthemeAlertDialogTrigger>`. */
export interface SysthemeAlertDialogTriggerProps<
  Payload = unknown,
> extends Omit<AlertDialogPrimitive.Trigger.Props<Payload>, "handle"> {
  /** Detached overlay handle linking an external trigger to `<SysthemeAlertDialog>`. */
  readonly handle?: SysthemeAlertDialogHandleLike<Payload> | undefined
  readonly sheetSurface?: OverlaySheetSurfaceAdapter | undefined
}

/** State exposed to `SysthemeAlertDialogContent` style and `render` callbacks. */
export type SysthemeAlertDialogContentState = Pick<
  AlertDialogPrimitive.Popup.State,
  "open" | "transitionStatus"
>

/** Width preset for `<SysthemeAlertDialogContent>` on the `"alert-dialog"` **Native Surface**. */
export type SysthemeAlertDialogContentSize = "default" | "sm"

/** Props for `<SysthemeAlertDialogContent>`. */
export interface SysthemeAlertDialogContentProps extends Omit<
  AlertDialogPrimitive.Popup.Props,
  "className" | "render" | "style"
> {
  /** Width preset (`"default"` or `"sm"`) forwarded to `AlertDialogContent`. */
  readonly size?: SysthemeAlertDialogContentSize | undefined
  /** Class name applied to the outer popup element. */
  readonly className?: string | undefined
  /** Class name applied to the inner layout container when adapted to **Drawer** or **Sheet**. */
  readonly innerClassName?: string | undefined
  /** Inline style object or state-derived style callback. */
  readonly style?:
    | CSSProperties
    | ((state: SysthemeAlertDialogContentState) => CSSProperties | undefined)
    | undefined
  /** Custom element or Base UI render callback for the popup element. */
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, SysthemeAlertDialogContentState>
    | undefined
}

/** Props for `<SysthemeAlertDialogHeader>`. */
export type SysthemeAlertDialogHeaderProps = ComponentProps<"div">

/** Props for `<SysthemeAlertDialogFooter>`. */
export type SysthemeAlertDialogFooterProps = ComponentProps<"div">

/** Props for `<SysthemeAlertDialogMedia>`. */
export type SysthemeAlertDialogMediaProps = ComponentProps<"div">

/** Props for `<SysthemeAlertDialogTitle>`. */
export type SysthemeAlertDialogTitleProps = AlertDialogPrimitive.Title.Props

/** Props for `<SysthemeAlertDialogDescription>`. */
export type SysthemeAlertDialogDescriptionProps =
  AlertDialogPrimitive.Description.Props

/** Props for `<SysthemeAlertDialogAction>`. */
export type SysthemeAlertDialogActionProps = ComponentProps<typeof Button>

/** Props for `<SysthemeAlertDialogCancel>`. */
export type SysthemeAlertDialogCancelProps = Omit<
  AlertDialogPrimitive.Close.Props,
  "className"
> &
  Pick<ComponentProps<typeof Button>, "variant" | "size" | "className">

const SHEET_ADAPTER_HANDLE_KEY = "systheme-sheet-surface-adapter"

const EMPTY_SURFACE_SNAPSHOT = Object.freeze({
  activeSurface: null as string | null,
  activeEdge: null as EdgeDirection | null,
})

function getEmptySurfaceSnapshot() {
  return EMPTY_SURFACE_SNAPSHOT
}

interface AlertDialogFocusContextValue {
  readonly setCancelElement: (
    node: HTMLElement | null,
    previous: HTMLElement | null,
  ) => void
  readonly setActionElement: (
    node: HTMLElement | null,
    previous: HTMLElement | null,
  ) => void
}

const AlertDialogFocusContext =
  createContext<AlertDialogFocusContextValue | null>(null)

interface SysthemeAlertDialogSurfaceContextValue {
  readonly surface: SysthemeAlertDialogSurface
  readonly edge: EdgeDirection | undefined
}

interface SysthemeAlertDialogRuntimeContextValue {
  readonly sheetSurface: OverlaySheetSurfaceAdapter | undefined
  readonly getTriggerProps: UseAdaptiveOverlayResult<"alert-dialog">["getTriggerProps"]
  readonly getContentProps: UseAdaptiveOverlayResult<"alert-dialog">["getContentProps"]
}

const SysthemeAlertDialogSurfaceContext =
  createContext<SysthemeAlertDialogSurfaceContextValue | null>(null)
const SysthemeAlertDialogOpenContext = createContext<boolean | null>(null)
const SysthemeAlertDialogRuntimeContext =
  createContext<SysthemeAlertDialogRuntimeContextValue | null>(null)

function useAlertDialogSurfaceContext(
  partName: string,
): SysthemeAlertDialogSurfaceContextValue {
  const context = use(SysthemeAlertDialogSurfaceContext)
  if (context === null) {
    throw new Error(`${partName} must be used within a SysthemeAlertDialog.`)
  }
  return context
}

function useAlertDialogRuntimeContext(
  partName: string,
): SysthemeAlertDialogRuntimeContextValue {
  const context = use(SysthemeAlertDialogRuntimeContext)
  if (context === null) {
    throw new Error(`${partName} must be used within a SysthemeAlertDialog.`)
  }
  return context
}

function getAlertDialogPrimitiveHandle<Payload>(
  handle: SysthemeAlertDialogHandleLike<Payload> | undefined,
  active = true,
): AlertDialogPrimitive.Handle<Payload> | undefined {
  return handle !== undefined &&
    active &&
    handle.getPrimitiveHandle !== undefined
    ? handle.getPrimitiveHandle("alert-dialog", () =>
        AlertDialogPrimitive.createHandle<Payload>(),
      )
    : undefined
}

function getDrawerPrimitiveHandle<Payload>(
  handle: SysthemeAlertDialogHandleLike<Payload> | undefined,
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
  handle: SysthemeAlertDialogHandleLike<Payload> | undefined,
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

function isResponsiveAlertDialogSurface(
  value: string | null | undefined,
): value is SysthemeAlertDialogSurface {
  return value === "alert-dialog" || value === "drawer" || value === "sheet"
}

function isBlockedDismissReason(
  surface: SysthemeAlertDialogSurface,
  reason: string,
): boolean {
  if (reason === "outside-press" || reason === "focus-out") {
    return true
  }
  return surface === "drawer" && reason === "swipe"
}

function isFocusableTarget(
  element: HTMLElement | null,
): element is HTMLElement {
  if (element === null || !element.isConnected) {
    return false
  }
  if (
    element.hasAttribute("disabled") ||
    element.getAttribute("aria-disabled") === "true"
  ) {
    return false
  }
  if (typeof element.matches === "function" && element.matches(":disabled")) {
    return false
  }
  if (
    typeof element.closest === "function" &&
    (element.closest("[hidden]") !== null ||
      element.closest("[inert]") !== null)
  ) {
    return false
  }
  if (typeof element.tabIndex === "number" && element.tabIndex < 0) {
    return false
  }
  if (typeof element.checkVisibility === "function") {
    if (
      !element.checkVisibility({
        checkOpacity: false,
        checkVisibilityCSS: true,
      })
    ) {
      return false
    }
  } else {
    const ownerView = element.ownerDocument?.defaultView
    if (typeof ownerView?.getComputedStyle === "function") {
      let current: HTMLElement | null = element
      while (current !== null) {
        const computed = ownerView.getComputedStyle(current)
        if (
          computed.display === "none" ||
          computed.visibility === "hidden" ||
          computed.visibility === "collapse"
        ) {
          return false
        }
        current = current.parentElement
      }
    }
  }
  return true
}

/**
 * Modal confirmation dialog adapting across `"alert-dialog"` (**Native Surface**)
 * and **Drawer** (`0 B` stock `Sheet` by default; pass `sheetSurface` for opt-in
 * 3-way **Sheet** adaptation) while blocking outside-press and swipe dismissal
 * to preserve `alertdialog` semantics.
 */
function SysthemeAlertDialog<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>({
  responsive,
  sheetSurface,
  open,
  defaultOpen,
  onOpenChange,
  onOpenChangeComplete,
  actionsRef,
  handle,
  triggerId,
  defaultTriggerId,
  children,
}: SysthemeAlertDialogProps<Payload, TBreakpoint>) {
  const defaultEdge = useResponsiveDefaultEdge()

  if (
    handle !== undefined &&
    sheetSurface !== undefined &&
    handle.getPrimitiveHandle !== undefined
  ) {
    handle.getPrimitiveHandle(SHEET_ADAPTER_HANDLE_KEY, () => sheetSurface)
  }

  const overlay = useAdaptiveOverlay<"alert-dialog", Payload, TBreakpoint>({
    responsive,
    nativeSurface: "alert-dialog",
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
    modal: true,
    defaultModal: true,
    handle,
    triggerId,
    defaultTriggerId,
    componentName: "SysthemeAlertDialog",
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

  const surface: SysthemeAlertDialogSurface =
    overlay.surface === "sheet" && sheetSurface !== undefined
      ? "sheet"
      : overlay.surface === "drawer"
        ? "drawer"
        : "alert-dialog"
  const edge: EdgeDirection | undefined =
    surface === "alert-dialog"
      ? undefined
      : (overlay.edge ??
        (surface === "drawer" ? defaultEdge.drawer : defaultEdge.sheet))

  const rootProps = overlay.getRootProps()
  const resolvedTriggerId =
    triggerId !== undefined
      ? triggerId
      : handle !== undefined
        ? overlay.activeTriggerId
        : undefined

  const guardedOnOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: AdaptiveOverlayChangeEventDetails) => {
      if (!nextOpen && isBlockedDismissReason(surface, eventDetails.reason)) {
        eventDetails.cancel()
        return
      }
      rootProps.onOpenChange(nextOpen, eventDetails)
    },
    [rootProps, surface],
  )

  const surfaceState = useMemo<SysthemeAlertDialogSurfaceContextValue>(
    () => ({ surface, edge }),
    [edge, surface],
  )

  const runtimeValue = useMemo<SysthemeAlertDialogRuntimeContextValue>(
    () => ({
      sheetSurface,
      getTriggerProps:
        overlay.getTriggerProps as UseAdaptiveOverlayResult<"alert-dialog">["getTriggerProps"],
      getContentProps: overlay.getContentProps,
    }),
    [overlay.getContentProps, overlay.getTriggerProps, sheetSurface],
  )

  const renderedChildren = resolveOverlayChildren(children, overlay.payload)

  let rootTree: ReactNode
  if (surface === "alert-dialog") {
    rootTree = (
      <AlertDialog
        open={rootProps.open}
        onOpenChange={
          guardedOnOpenChange as AlertDialogPrimitive.Root.Props["onOpenChange"]
        }
        onOpenChangeComplete={rootProps.onOpenChangeComplete}
        actionsRef={rootProps.actionsRef}
        handle={getAlertDialogPrimitiveHandle(handle, true)}
        triggerId={resolvedTriggerId}
        defaultTriggerId={defaultTriggerId}
      >
        {renderedChildren}
      </AlertDialog>
    )
  } else if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetRoot = sheetSurface.Root
    rootTree = (
      <SheetRoot
        open={rootProps.open}
        modal={true}
        disablePointerDismissal={true}
        onOpenChange={guardedOnOpenChange}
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
      <AlertDrawerSurfaceRoot
        open={rootProps.open}
        edge={edge}
        onOpenChange={
          guardedOnOpenChange as DrawerPrimitive.Root.Props["onOpenChange"]
        }
        onOpenChangeComplete={rootProps.onOpenChangeComplete}
        actionsRef={rootProps.actionsRef}
        handle={getDrawerPrimitiveHandle(handle, true)}
        triggerId={resolvedTriggerId}
        defaultTriggerId={defaultTriggerId}
      >
        {renderedChildren}
      </AlertDrawerSurfaceRoot>
    )
  }

  return (
    <SysthemeAlertDialogSurfaceContext value={surfaceState}>
      <SysthemeAlertDialogOpenContext value={overlay.open}>
        <SysthemeAlertDialogRuntimeContext value={runtimeValue}>
          {rootTree}
        </SysthemeAlertDialogRuntimeContext>
      </SysthemeAlertDialogOpenContext>
    </SysthemeAlertDialogSurfaceContext>
  )
}

/** Trigger button opening `<SysthemeAlertDialog>` on the active **Surface**. */
function SysthemeAlertDialogTrigger<Payload = unknown>({
  handle,
  sheetSurface: sheetSurfaceProp,
  id,
  payload,
  onClick,
  ref,
  ...props
}: SysthemeAlertDialogTriggerProps<Payload>) {
  const surfaceContext = use(SysthemeAlertDialogSurfaceContext)
  const runtimeContext = use(SysthemeAlertDialogRuntimeContext)
  const generatedId = useId()
  const isDetached = handle !== undefined

  if (!isDetached && (surfaceContext === null || runtimeContext === null)) {
    throw new Error(
      "SysthemeAlertDialogTrigger must be used within a SysthemeAlertDialog or provided a handle prop.",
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

  const rawSurface: SysthemeAlertDialogSurface =
    !isDetached && surfaceContext !== null
      ? surfaceContext.surface
      : isResponsiveAlertDialogSurface(surfaceSnapshot.activeSurface)
        ? surfaceSnapshot.activeSurface
        : "alert-dialog"
  const surface: SysthemeAlertDialogSurface =
    rawSurface === "sheet" && resolvedSheetSurface === undefined
      ? "drawer"
      : rawSurface
  const edge: EdgeDirection | undefined =
    surface === "alert-dialog"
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

  if (surface === "alert-dialog") {
    return (
      <AlertDialogTrigger
        ref={triggerRef as Ref<HTMLButtonElement>}
        id={resolvedId}
        handle={getAlertDialogPrimitiveHandle(handle, isDetached)}
        payload={payload}
        onClick={triggerOnClick}
        data-surface="alert-dialog"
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
    <AlertDrawerSurfaceTrigger
      edge={edge}
      ref={triggerRef as Ref<HTMLButtonElement>}
      id={resolvedId}
      handle={getDrawerPrimitiveHandle(handle, isDetached)}
      payload={payload}
      onClick={triggerOnClick}
      {...(props as Omit<
        ComponentProps<typeof AlertDrawerSurfaceTrigger<Payload>>,
        "edge" | "ref" | "id" | "handle" | "payload" | "onClick"
      >)}
    />
  )
}

/**
 * Alert dialog popup container (`role="alertdialog"`) with cancel-first initial
 * focus on pointer/keyboard open and safe popup focus on touch.
 */
function SysthemeAlertDialogContent({
  size = "default",
  initialFocus,
  finalFocus,
  className,
  innerClassName,
  render,
  children,
  ref,
  ...props
}: SysthemeAlertDialogContentProps) {
  const { surface, edge } = useAlertDialogSurfaceContext(
    "SysthemeAlertDialogContent",
  )
  const open = use(SysthemeAlertDialogOpenContext) ?? false
  const { sheetSurface, getContentProps } = useAlertDialogRuntimeContext(
    "SysthemeAlertDialogContent",
  )
  const popupRef = useRef<HTMLDivElement | null>(null)
  const contentProps = getContentProps({
    finalFocus,
  })
  const mergedContentRef = useMergedRefs<HTMLDivElement>(
    popupRef,
    contentProps.ref as Ref<HTMLDivElement>,
    ref,
  )
  const cancelRef = useRef<HTMLElement | null>(null)
  const actionRef = useRef<HTMLElement | null>(null)
  const warnedMissingNameRef = useRef(false)

  const setCancelElement = useCallback(
    (node: HTMLElement | null, previous: HTMLElement | null) => {
      if (node !== null) {
        cancelRef.current = node
      } else if (cancelRef.current === previous) {
        cancelRef.current = null
      }
    },
    [],
  )

  const setActionElement = useCallback(
    (node: HTMLElement | null, previous: HTMLElement | null) => {
      if (node !== null) {
        actionRef.current = node
      } else if (actionRef.current === previous) {
        actionRef.current = null
      }
    },
    [],
  )

  const focusContextValue = useMemo<AlertDialogFocusContextValue>(
    () => ({ setCancelElement, setActionElement }),
    [setActionElement, setCancelElement],
  )

  const defaultInitialFocus = useCallback((openType: string) => {
    if (openType === "touch") {
      return popupRef.current ?? true
    }
    if (isFocusableTarget(cancelRef.current)) {
      return cancelRef.current
    }
    if (isFocusableTarget(actionRef.current)) {
      return actionRef.current
    }
    return true
  }, [])

  const resolvedInitialFocus = initialFocus ?? defaultInitialFocus

  useEffect(() => {
    if (
      !isDevEnvironment() ||
      !open ||
      surface !== "alert-dialog" ||
      warnedMissingNameRef.current
    ) {
      return
    }
    const runCheck = () => {
      if (warnedMissingNameRef.current) {
        return
      }
      const element = popupRef.current
      if (!element) {
        return
      }
      const role = element.getAttribute("role")
      if (role !== "dialog" && role !== "alertdialog") {
        return
      }
      if (hasAccessibleDialogName(element)) {
        return
      }
      warnedMissingNameRef.current = true
      console.warn(
        `[systheme] SysthemeAlertDialog: Open ${role} popup is missing an accessible name. Render a Title component or provide \`aria-label\` / \`aria-labelledby\` on Content.`,
      )
    }
    if (typeof requestAnimationFrame === "function") {
      const frameId = requestAnimationFrame(runCheck)
      return () => {
        cancelAnimationFrame(frameId)
      }
    }
    runCheck()
    return undefined
  }, [open, surface])

  if (surface === "alert-dialog") {
    return (
      <AlertDialogContent
        ref={mergedContentRef}
        size={size}
        data-surface="alert-dialog"
        data-adaptive-swapped={contentProps["data-adaptive-swapped"]}
        initialFocus={resolvedInitialFocus}
        finalFocus={contentProps.finalFocus}
        className={cn(
          "motion-reduce:animate-none motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none motion-reduce:transition-none motion-reduce:duration-0",
          className,
        )}
        render={render as ComponentProps<typeof AlertDialogContent>["render"]}
        {...props}
      >
        <AlertDialogFocusContext value={focusContextValue}>
          {children}
        </AlertDialogFocusContext>
      </AlertDialogContent>
    )
  }

  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetContent = sheetSurface.Content
    return (
      <SheetContent
        edge={edge ?? "right"}
        ref={mergedContentRef}
        modal={true}
        open={open}
        disablePointerDismissal={true}
        showCloseButton={false}
        innerDataSlot="systheme-alert-dialog-inner"
        padUnstructured
        innerClassName={innerClassName}
        data-size={size}
        data-adaptive-swapped={contentProps["data-adaptive-swapped"]}
        initialFocus={resolvedInitialFocus}
        finalFocus={contentProps.finalFocus}
        componentName="SysthemeAlertDialog"
        className={cn("group/alert-dialog-content", className)}
        render={render as OverlaySurfaceRenderProp | undefined}
        {...(props as Omit<
          Parameters<OverlaySheetSurfaceAdapter["Content"]>[0],
          | "edge"
          | "ref"
          | "modal"
          | "open"
          | "disablePointerDismissal"
          | "showCloseButton"
          | "innerDataSlot"
          | "padUnstructured"
          | "innerClassName"
          | "initialFocus"
          | "finalFocus"
          | "componentName"
          | "className"
          | "render"
        >)}
        role="alertdialog"
      >
        <AlertDialogFocusContext value={focusContextValue}>
          {children}
        </AlertDialogFocusContext>
      </SheetContent>
    )
  }

  return (
    <AlertDrawerSurfaceContent
      edge={edge ?? "bottom"}
      size={size}
      open={open}
      ref={mergedContentRef}
      innerDataSlot="systheme-alert-dialog-inner"
      padUnstructured
      innerClassName={innerClassName}
      data-adaptive-swapped={contentProps["data-adaptive-swapped"]}
      initialFocus={resolvedInitialFocus}
      finalFocus={contentProps.finalFocus}
      componentName="SysthemeAlertDialog"
      className={className}
      render={
        render as ComponentProps<typeof AlertDrawerSurfaceContent>["render"]
      }
      {...(props as Omit<
        ComponentProps<typeof AlertDrawerSurfaceContent>,
        | "edge"
        | "size"
        | "open"
        | "ref"
        | "innerDataSlot"
        | "padUnstructured"
        | "innerClassName"
        | "initialFocus"
        | "finalFocus"
        | "componentName"
        | "className"
        | "render"
      >)}
    >
      <AlertDialogFocusContext value={focusContextValue}>
        {children}
      </AlertDialogFocusContext>
    </AlertDrawerSurfaceContent>
  )
}

/** Header region for `<SysthemeAlertDialogTitle>` and `<SysthemeAlertDialogDescription>`. */
function SysthemeAlertDialogHeader(props: SysthemeAlertDialogHeaderProps) {
  const { surface, edge } = useAlertDialogSurfaceContext(
    "SysthemeAlertDialogHeader",
  )
  const { sheetSurface } = useAlertDialogRuntimeContext(
    "SysthemeAlertDialogHeader",
  )

  if (surface === "alert-dialog") {
    return <AlertDialogHeader data-surface="alert-dialog" {...props} />
  }
  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetHeader = sheetSurface.Header
    return <SheetHeader edge={edge} clearCloseButton={false} {...props} />
  }
  return <AlertDrawerSurfaceHeader edge={edge} {...props} />
}

/** Footer action bar rendering confirmation and cancel controls. */
function SysthemeAlertDialogFooter({
  className,
  ...props
}: SysthemeAlertDialogFooterProps) {
  const { surface, edge } = useAlertDialogSurfaceContext(
    "SysthemeAlertDialogFooter",
  )
  const { sheetSurface } = useAlertDialogRuntimeContext(
    "SysthemeAlertDialogFooter",
  )

  if (surface === "alert-dialog") {
    return (
      <AlertDialogFooter
        data-surface="alert-dialog"
        className={className}
        {...props}
      />
    )
  }
  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetFooter = sheetSurface.Footer
    return (
      <SheetFooter
        edge={edge}
        className={cn("flex-col-reverse", className)}
        {...props}
      />
    )
  }
  return (
    <AlertDrawerSurfaceFooter edge={edge} className={className} {...props} />
  )
}

/** Optional leading media/icon slot inside `<SysthemeAlertDialogHeader>`. */
function SysthemeAlertDialogMedia({
  className,
  ...props
}: SysthemeAlertDialogMediaProps) {
  const { surface, edge } = useAlertDialogSurfaceContext(
    "SysthemeAlertDialogMedia",
  )

  return (
    <AlertDialogMedia
      data-surface={surface}
      data-edge={edge}
      className={cn(
        surface === "drawer" &&
          "group-data-[swipe-axis=y]/drawer-popup:mx-auto",
        className,
      )}
      {...props}
    />
  )
}

/** Accessible dialog heading wired to `aria-labelledby`. */
function SysthemeAlertDialogTitle({
  className,
  id,
  render,
  ref,
  ...props
}: SysthemeAlertDialogTitleProps) {
  const { surface, edge } = useAlertDialogSurfaceContext(
    "SysthemeAlertDialogTitle",
  )
  const { sheetSurface } = useAlertDialogRuntimeContext(
    "SysthemeAlertDialogTitle",
  )

  const {
    fallbackId,
    syncedId,
    ref: mergedRef,
  } = useSyncedRenderElementId<HTMLHeadingElement>({ render, id, ref })
  const effectiveRender = useSyncedFallbackRender(render, fallbackId, syncedId)
  const resolvedId = render === undefined ? id : syncedId
  const resolvedClassName = resolveEmptyStateClassName(className)

  if (surface === "alert-dialog") {
    return (
      <AlertDialogTitle
        data-surface="alert-dialog"
        {...props}
        {...(resolvedId !== undefined ? { id: resolvedId } : {})}
        {...(resolvedClassName !== undefined
          ? { className: resolvedClassName }
          : {})}
        render={effectiveRender}
        ref={mergedRef}
      />
    )
  }
  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetTitle = sheetSurface.Title
    return (
      <SheetTitle
        edge={edge}
        id={id}
        render={render as OverlaySurfaceRenderProp | undefined}
        ref={ref}
        {...(resolvedClassName !== undefined
          ? { className: resolvedClassName }
          : {})}
        {...(props as Omit<
          Parameters<OverlaySheetSurfaceAdapter["Title"]>[0],
          "edge" | "id" | "render" | "ref" | "className"
        >)}
      />
    )
  }
  return (
    <AlertDrawerSurfaceTitle
      edge={edge}
      id={id}
      render={render}
      ref={ref}
      className={className}
      {...props}
    />
  )
}

/** Accessible dialog description wired to `aria-describedby`. */
function SysthemeAlertDialogDescription({
  className,
  id,
  render,
  ref,
  ...props
}: SysthemeAlertDialogDescriptionProps) {
  const { surface, edge } = useAlertDialogSurfaceContext(
    "SysthemeAlertDialogDescription",
  )
  const { sheetSurface } = useAlertDialogRuntimeContext(
    "SysthemeAlertDialogDescription",
  )

  const {
    fallbackId,
    syncedId,
    ref: mergedRef,
  } = useSyncedRenderElementId<HTMLParagraphElement>({ render, id, ref })
  const effectiveRender = useSyncedFallbackRender(render, fallbackId, syncedId)
  const resolvedId = render === undefined ? id : syncedId
  const resolvedClassName = resolveEmptyStateClassName(className)

  if (surface === "alert-dialog") {
    return (
      <AlertDialogDescription
        data-surface="alert-dialog"
        {...props}
        {...(resolvedId !== undefined ? { id: resolvedId } : {})}
        {...(resolvedClassName !== undefined
          ? { className: resolvedClassName }
          : {})}
        render={effectiveRender}
        ref={mergedRef}
      />
    )
  }
  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetDescription = sheetSurface.Description
    return (
      <SheetDescription
        edge={edge}
        id={id}
        render={render as OverlaySurfaceRenderProp | undefined}
        ref={ref}
        {...(resolvedClassName !== undefined
          ? { className: resolvedClassName }
          : {})}
        {...(props as Omit<
          Parameters<OverlaySheetSurfaceAdapter["Description"]>[0],
          "edge" | "id" | "render" | "ref" | "className"
        >)}
      />
    )
  }
  return (
    <AlertDrawerSurfaceDescription
      edge={edge}
      id={id}
      render={render}
      ref={ref}
      className={className}
      {...props}
    />
  )
}

/** Primary confirmation action button tracked for alert-dialog focus fallback. */
function SysthemeAlertDialogAction({
  className,
  disabled,
  ref,
  ...props
}: SysthemeAlertDialogActionProps) {
  const { surface, edge } = useAlertDialogSurfaceContext(
    "SysthemeAlertDialogAction",
  )
  const focusContext = use(AlertDialogFocusContext)
  const nodeRef = useRef<HTMLElement | null>(null)

  const attachActionRef = useCallback(
    (node: HTMLElement | null) => {
      focusContext?.setActionElement(node, nodeRef.current)
      nodeRef.current = node
    },
    [focusContext],
  )

  const mergedRef = useMergedRefs(attachActionRef, ref)
  const resolvedClassName =
    typeof className === "function"
      ? className({ disabled: Boolean(disabled) })
      : className
  const actionClassProps =
    resolvedClassName !== undefined ? { className: resolvedClassName } : {}

  return (
    <AlertDialogAction
      ref={mergedRef}
      data-surface={surface}
      data-edge={edge}
      disabled={disabled}
      {...props}
      {...actionClassProps}
    />
  )
}

/** Cancel/dismiss button tracked for default initial focus inside `<SysthemeAlertDialogContent>`. */
function SysthemeAlertDialogCancel({
  variant = "outline",
  size = "default",
  className,
  ref,
  ...props
}: SysthemeAlertDialogCancelProps) {
  const { surface, edge } = useAlertDialogSurfaceContext(
    "SysthemeAlertDialogCancel",
  )
  const { sheetSurface } = useAlertDialogRuntimeContext(
    "SysthemeAlertDialogCancel",
  )
  const focusContext = use(AlertDialogFocusContext)
  const nodeRef = useRef<HTMLElement | null>(null)

  const attachCancelRef = useCallback(
    (node: HTMLElement | null) => {
      focusContext?.setCancelElement(node, nodeRef.current)
      nodeRef.current = node
    },
    [focusContext],
  )

  const mergedRef = useMergedRefs(attachCancelRef, ref)
  const resolvedClassName =
    typeof className === "function"
      ? className({ disabled: Boolean(props.disabled) })
      : className
  const cancelClassProps =
    resolvedClassName !== undefined ? { className: resolvedClassName } : {}

  if (surface === "alert-dialog") {
    return (
      <AlertDialogCancel
        ref={mergedRef}
        data-surface="alert-dialog"
        variant={variant}
        size={size}
        {...props}
        {...cancelClassProps}
      />
    )
  }

  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetClose = sheetSurface.Close
    return (
      <SheetClose
        edge={edge}
        ref={mergedRef}
        render={<Button variant={variant} size={size} />}
        {...(props as Omit<
          Parameters<OverlaySheetSurfaceAdapter["Close"]>[0],
          "edge" | "ref" | "render" | "className"
        >)}
        {...cancelClassProps}
      />
    )
  }

  return (
    <AlertDrawerSurfaceClose
      edge={edge}
      ref={mergedRef}
      render={<Button variant={variant} size={size} />}
      {...props}
      {...cancelClassProps}
    />
  )
}

export {
  SysthemeAlertDialog,
  SysthemeAlertDialogAction,
  SysthemeAlertDialogCancel,
  SysthemeAlertDialogContent,
  SysthemeAlertDialogDescription,
  SysthemeAlertDialogFooter,
  SysthemeAlertDialogHeader,
  SysthemeAlertDialogMedia,
  SysthemeAlertDialogTitle,
  SysthemeAlertDialogTrigger,
}
