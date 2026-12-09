"use client"

import {
  createContext,
  use,
  useCallback,
  useMemo,
  useRef,
  type ComponentProps,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from "react"
import { AlertDialog as AlertDialogPrimitive } from "@base-ui/react/alert-dialog"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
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
import { Button } from "@/components/ui/button"
import {
  getOverlayPrimitiveHandle,
  resolveOverlayChildren,
  ResponsiveAdaptedOverlayClose,
  ResponsiveAdaptedOverlayContent,
  ResponsiveAdaptedOverlayDescription,
  ResponsiveAdaptedOverlayFooter,
  ResponsiveAdaptedOverlayHeader,
  ResponsiveAdaptedOverlayRoot,
  ResponsiveAdaptedOverlayTitle,
  ResponsiveAdaptedOverlayTrigger,
  ResponsiveOverlayProvider,
  ResponsiveSyncedOverlayText,
  useAccessibleDialogNameWarning,
  useMergedRefs,
  useResolvedOverlayTrigger,
  useResponsiveOverlay,
  useResponsiveOverlaySurface,
  useUnanchoredOverlayController,
} from "@/components/ui/responsive-overlay"
import type { Breakpoint, ResponsiveInput } from "@/lib/responsive-engine"
import type {
  ResponsiveOverlayHandle,
  ResponsiveOverlayPayloadRenderFn,
} from "@/lib/responsive-overlay-handle"

/** Active presentation **Surface** rendered by `<SysthemeAlertDialog>`. */
export type SysthemeAlertDialogSurface = "alert-dialog" | "drawer" | "sheet"

/** Union of Base UI change-event details emitted by `AlertDialog`, `Drawer`, and `Dialog` (`Sheet`). */
export type SysthemeAlertDialogChangeEventDetails =
  | AlertDialogPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails

/** Props for `<SysthemeAlertDialog>`. */
export interface SysthemeAlertDialogProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> {
  /** Breakpoint-to-Surface map adapting between `"alert-dialog"` (**Native Surface**), `"drawer"`, and `"sheet"`. */
  readonly responsive?:
    ResponsiveInput<SysthemeAlertDialogSurface, TBreakpoint> | undefined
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
  /** Detached overlay handle (`createResponsiveOverlayHandle()`) for external triggers and payloads. */
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
  /** Controlled active trigger id when sharing one dialog across multiple triggers. */
  readonly triggerId?: string | null | undefined
  /** Initial uncontrolled trigger id when sharing one dialog across multiple triggers. */
  readonly defaultTriggerId?: string | null | undefined
  /** Static children or payload-aware render callback `(ctx) => ReactNode`. */
  readonly children?:
    ReactNode | ResponsiveOverlayPayloadRenderFn<Payload> | undefined
}

/** State passed to `SysthemeAlertDialogTrigger` render callbacks. */
export type SysthemeAlertDialogTriggerState = AlertDialogPrimitive.Trigger.State

/** Props for `<SysthemeAlertDialogTrigger>`. */
export interface SysthemeAlertDialogTriggerProps<
  Payload = unknown,
> extends Omit<AlertDialogPrimitive.Trigger.Props<Payload>, "handle"> {
  /** Detached overlay handle linking an external trigger to `<SysthemeAlertDialog>`. */
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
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

function getAlertDialogPrimitiveHandle<Payload>(
  handle: ResponsiveOverlayHandle<Payload> | undefined,
): AlertDialogPrimitive.Handle<Payload> | undefined {
  return getOverlayPrimitiveHandle(handle, "alert-dialog", () =>
    AlertDialogPrimitive.createHandle<Payload>(),
  )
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
 * Modal confirmation dialog adapting across `"alert-dialog"` (**Native Surface**),
 * **Drawer**, and **Sheet** while blocking outside-press and swipe dismissal
 * to preserve `alertdialog` semantics.
 */
function SysthemeAlertDialog<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>({
  responsive,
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
  const {
    controller,
    nativeHandle: alertDialogHandle,
    drawerHandle,
    sheetHandle,
  } = useUnanchoredOverlayController<
    SysthemeAlertDialogSurface,
    SysthemeAlertDialogChangeEventDetails,
    Payload,
    TBreakpoint,
    SysthemeAlertDialogSurface,
    AlertDialogPrimitive.Handle<Payload>
  >({
    responsive,
    nativeSurface: "alert-dialog",
    open,
    defaultOpen,
    onOpenChange,
    modal: true,
    defaultModal: true,
    handle,
    triggerId,
    defaultTriggerId,
    componentName: "SysthemeAlertDialog",
    actionsRef,
    getNativeHandle: getAlertDialogPrimitiveHandle,
  })

  const { resolved, onOpenChange: controllerOnOpenChange } = controller
  const renderedChildren = resolveOverlayChildren(children, controller.payload)

  const guardedOnOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: SysthemeAlertDialogChangeEventDetails,
    ) => {
      if (
        !nextOpen &&
        isBlockedDismissReason(resolved.surface, eventDetails.reason)
      ) {
        eventDetails.cancel()
        return
      }
      controllerOnOpenChange(nextOpen, eventDetails)
    },
    [controllerOnOpenChange, resolved.surface],
  )

  return (
    <ResponsiveOverlayProvider value={controller.contextValue}>
      {resolved.surface === "alert-dialog" ? (
        <AlertDialog
          open={controller.open}
          onOpenChange={guardedOnOpenChange}
          onOpenChangeComplete={onOpenChangeComplete}
          actionsRef={controller.actionsRef}
          handle={alertDialogHandle}
          triggerId={controller.triggerId}
          defaultTriggerId={defaultTriggerId}
        >
          {renderedChildren}
        </AlertDialog>
      ) : (
        <ResponsiveAdaptedOverlayRoot
          surface={resolved.surface}
          controller={controller}
          modal={true}
          showSwipeHandle={false}
          drawerDisablePointerDismissal={true}
          sheetDisablePointerDismissal={true}
          onOpenChange={guardedOnOpenChange}
          onOpenChangeComplete={onOpenChangeComplete}
          drawerHandle={drawerHandle}
          sheetHandle={sheetHandle}
          defaultTriggerId={defaultTriggerId}
        >
          {renderedChildren}
        </ResponsiveAdaptedOverlayRoot>
      )}
    </ResponsiveOverlayProvider>
  )
}

/** Trigger button opening `<SysthemeAlertDialog>` on the active **Surface**. */
function SysthemeAlertDialogTrigger<Payload = unknown>({
  handle,
  id,
  payload,
  ref,
  ...props
}: SysthemeAlertDialogTriggerProps<Payload>) {
  const { surface, edge, triggerId, triggerRef } = useResolvedOverlayTrigger<
    SysthemeAlertDialogSurface,
    Payload
  >({
    handle,
    id,
    payload,
    ref,
    isSurface: isResponsiveAlertDialogSurface,
    fallbackSurface: "alert-dialog",
    missingRootMessage:
      "SysthemeAlertDialogTrigger must be used within a SysthemeAlertDialog or provided a handle prop.",
  })

  if (surface === "alert-dialog") {
    return (
      <AlertDialogTrigger
        ref={triggerRef}
        id={triggerId}
        handle={getAlertDialogPrimitiveHandle(handle)}
        payload={payload}
        data-surface="alert-dialog"
        {...props}
      />
    )
  }

  return (
    <ResponsiveAdaptedOverlayTrigger
      surface={surface}
      edge={edge}
      ref={triggerRef}
      id={triggerId}
      handle={handle}
      payload={payload}
      {...props}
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
  children,
  ref,
  ...props
}: SysthemeAlertDialogContentProps) {
  const { state, meta } = useResponsiveOverlay<SysthemeAlertDialogSurface>()
  const popupRef = useRef<HTMLDivElement | null>(null)
  const mergedPopupRef = useMergedRefs(popupRef, ref)
  const cancelRef = useRef<HTMLElement | null>(null)
  const actionRef = useRef<HTMLElement | null>(null)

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

  useAccessibleDialogNameWarning({
    open: state.open && state.resolved.surface === "alert-dialog",
    popupRef,
    componentName: "SysthemeAlertDialog",
  })

  if (state.resolved.surface === "alert-dialog") {
    return (
      <AlertDialogContent
        ref={mergedPopupRef}
        size={size}
        data-surface="alert-dialog"
        initialFocus={resolvedInitialFocus}
        finalFocus={meta.resolveFinalFocus(finalFocus)}
        className={cn(
          "motion-reduce:animate-none motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none motion-reduce:transition-none motion-reduce:duration-0",
          className,
        )}
        {...props}
      >
        <AlertDialogFocusContext value={focusContextValue}>
          {children}
        </AlertDialogFocusContext>
      </AlertDialogContent>
    )
  }

  return (
    <ResponsiveAdaptedOverlayContent
      surface={state.resolved.surface}
      edge={state.resolved.edge}
      ref={mergedPopupRef}
      modal={true}
      showCloseButton={false}
      innerDataSlot="systheme-alert-dialog-inner"
      padUnstructured
      innerClassName={innerClassName}
      data-size={size}
      // Suppress Base UI Drawer swipe gestures; post-spread role enforces alertdialog semantics.
      data-base-ui-swipe-ignore={
        state.resolved.surface === "drawer" ? "" : undefined
      }
      initialFocus={resolvedInitialFocus}
      finalFocus={finalFocus}
      componentName="SysthemeAlertDialog"
      className={cn("group/alert-dialog-content", className)}
      {...props}
      role="alertdialog"
    >
      <AlertDialogFocusContext value={focusContextValue}>
        {children}
      </AlertDialogFocusContext>
    </ResponsiveAdaptedOverlayContent>
  )
}

/** Header region for `<SysthemeAlertDialogTitle>` and `<SysthemeAlertDialogDescription>`. */
function SysthemeAlertDialogHeader(props: SysthemeAlertDialogHeaderProps) {
  const { resolved } = useResponsiveOverlaySurface<SysthemeAlertDialogSurface>()

  if (resolved.surface === "alert-dialog") {
    return <AlertDialogHeader data-surface="alert-dialog" {...props} />
  }
  return (
    <ResponsiveAdaptedOverlayHeader
      surface={resolved.surface}
      edge={resolved.edge}
      {...props}
    />
  )
}

/** Footer action bar rendering confirmation and cancel controls. */
function SysthemeAlertDialogFooter({
  className,
  ...props
}: SysthemeAlertDialogFooterProps) {
  const { resolved } = useResponsiveOverlaySurface<SysthemeAlertDialogSurface>()

  if (resolved.surface === "alert-dialog") {
    return (
      <AlertDialogFooter
        data-surface="alert-dialog"
        className={className}
        {...props}
      />
    )
  }
  return (
    <ResponsiveAdaptedOverlayFooter
      surface={resolved.surface}
      edge={resolved.edge}
      className={cn("flex-col-reverse", className)}
      {...props}
    />
  )
}

/** Optional leading media/icon slot inside `<SysthemeAlertDialogHeader>`. */
function SysthemeAlertDialogMedia({
  className,
  ...props
}: SysthemeAlertDialogMediaProps) {
  const { resolved } = useResponsiveOverlaySurface<SysthemeAlertDialogSurface>()
  const edge = resolved.surface === "alert-dialog" ? undefined : resolved.edge

  return (
    <AlertDialogMedia
      data-surface={resolved.surface}
      data-edge={edge}
      className={cn(
        resolved.surface === "drawer" &&
          "group-data-[swipe-axis=y]/drawer-popup:mx-auto",
        className,
      )}
      {...props}
    />
  )
}

/** Accessible dialog heading wired to `aria-labelledby`. */
function SysthemeAlertDialogTitle(props: SysthemeAlertDialogTitleProps) {
  const { resolved } = useResponsiveOverlaySurface<SysthemeAlertDialogSurface>()

  if (resolved.surface === "alert-dialog") {
    return (
      <ResponsiveSyncedOverlayText
        as={AlertDialogTitle}
        surface="alert-dialog"
        {...props}
      />
    )
  }
  return (
    <ResponsiveAdaptedOverlayTitle
      surface={resolved.surface}
      edge={resolved.edge}
      {...props}
    />
  )
}

/** Accessible dialog description wired to `aria-describedby`. */
function SysthemeAlertDialogDescription(
  props: SysthemeAlertDialogDescriptionProps,
) {
  const { resolved } = useResponsiveOverlaySurface<SysthemeAlertDialogSurface>()

  if (resolved.surface === "alert-dialog") {
    return (
      <ResponsiveSyncedOverlayText
        as={AlertDialogDescription}
        surface="alert-dialog"
        {...props}
      />
    )
  }
  return (
    <ResponsiveAdaptedOverlayDescription
      surface={resolved.surface}
      edge={resolved.edge}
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
  const { resolved } = useResponsiveOverlaySurface<SysthemeAlertDialogSurface>()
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
  const edge = resolved.surface === "alert-dialog" ? undefined : resolved.edge
  const resolvedClassName =
    typeof className === "function"
      ? className({ disabled: Boolean(disabled) })
      : className
  const actionClassProps =
    resolvedClassName !== undefined ? { className: resolvedClassName } : {}

  return (
    <AlertDialogAction
      ref={mergedRef}
      data-surface={resolved.surface}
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
  const { resolved } = useResponsiveOverlaySurface<SysthemeAlertDialogSurface>()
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

  if (resolved.surface === "alert-dialog") {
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

  return (
    <ResponsiveAdaptedOverlayClose
      surface={resolved.surface}
      edge={resolved.edge}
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
