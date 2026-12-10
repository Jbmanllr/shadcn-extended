"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type ComponentProps,
  type ComponentType,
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
  alertDrawerSurface,
  type AlertDrawerSurfaceContentProps,
} from "@/components/ui/alert-drawer-surface"
import { Button } from "@/components/ui/button"
import {
  getOverlayPrimitiveHandle,
  useAdaptiveOverlay,
  useAdaptiveOverlayTrigger,
  useSyncHandleSheetSurface,
  type AdaptiveOverlayChangeEventDetails,
  type UseAdaptiveOverlayResult,
  type UseAdaptiveOverlayTriggerOptions,
} from "@/hooks/use-adaptive-overlay"
import {
  hasAccessibleDialogName,
  resolveEmptyStateClassName,
  resolveOverlayChildren,
  type AdaptiveOverlaySurfaceHandleLike,
  type OverlaySheetSurfaceAdapter,
  type OverlaySheetSurfaceContentProps,
  type OverlaySurfacePayloadRenderFn,
  type OverlaySurfaceRenderProp,
  type ResponsiveOverlayInputWithoutSheet,
  type ResponsiveOverlayInputWithSheet,
} from "@/lib/overlay-surface-contract"
import {
  useMergedRefs,
  useSyncedFallbackRender,
  useSyncedRenderElementId,
} from "@/lib/react-utils"
import {
  isDevEnvironment,
  type Breakpoint,
  type EdgeDirection,
} from "@/lib/responsive-engine"

/** Active presentation **Surface** rendered by `<AdaptiveAlertDialog>`. */
export type AdaptiveAlertDialogSurface = "alert-dialog" | "drawer" | "sheet"
/** Union of Base UI change-event details emitted by `AlertDialog`, `Drawer`, and `Dialog` (`Sheet`). */
export type AdaptiveAlertDialogChangeEventDetails =
  | AlertDialogPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails
export type AdaptiveAlertDialogHandleLike<Payload = unknown> =
  AdaptiveOverlaySurfaceHandleLike<Payload>
export type AdaptiveAlertDialogTriggerState = AlertDialogPrimitive.Trigger.State
export type AdaptiveAlertDialogContentState = Pick<
  AlertDialogPrimitive.Popup.State,
  "open" | "transitionStatus"
>
export type AdaptiveAlertDialogContentSize = "default" | "sm"
export type AdaptiveAlertDialogHeaderProps = ComponentProps<"div">
export type AdaptiveAlertDialogFooterProps = ComponentProps<"div">
export type AdaptiveAlertDialogMediaProps = ComponentProps<"div">
export type AdaptiveAlertDialogTitleProps = AlertDialogPrimitive.Title.Props
export type AdaptiveAlertDialogDescriptionProps =
  AlertDialogPrimitive.Description.Props
export type AdaptiveAlertDialogActionProps = ComponentProps<typeof Button>
export type AdaptiveAlertDialogCancelProps = Omit<
  AlertDialogPrimitive.Close.Props,
  "className"
> &
  Pick<ComponentProps<typeof Button>, "variant" | "size" | "className">

interface AdaptiveAlertDialogBaseProps<Payload = unknown> {
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: AdaptiveAlertDialogChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<AlertDialogPrimitive.Root.Actions | null> | undefined
  readonly handle?: AdaptiveAlertDialogHandleLike<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly children?:
    ReactNode | OverlaySurfacePayloadRenderFn<Payload> | undefined
}

type AdaptiveAlertDialogSheetSurfaceOptInProps<
  TBreakpoint extends string = Breakpoint,
> =
  | {
      readonly sheetSurface?: undefined
      readonly responsive?:
        | ResponsiveOverlayInputWithoutSheet<"alert-dialog", TBreakpoint>
        | undefined
    }
  | {
      readonly sheetSurface: OverlaySheetSurfaceAdapter
      readonly responsive?:
        ResponsiveOverlayInputWithSheet<"alert-dialog", TBreakpoint> | undefined
    }

/** Props for `<AdaptiveAlertDialog>`. */
export type AdaptiveAlertDialogProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> = AdaptiveAlertDialogBaseProps<Payload> &
  AdaptiveAlertDialogSheetSurfaceOptInProps<TBreakpoint>

/** Props for `<AdaptiveAlertDialogTrigger>`. */
export interface AdaptiveAlertDialogTriggerProps<
  Payload = unknown,
> extends Omit<AlertDialogPrimitive.Trigger.Props<Payload>, "handle"> {
  readonly handle?: AdaptiveAlertDialogHandleLike<Payload> | undefined
  readonly sheetSurface?: OverlaySheetSurfaceAdapter | undefined
}

/** Props for `<AdaptiveAlertDialogContent>`. */
export interface AdaptiveAlertDialogContentProps extends Omit<
  AlertDialogPrimitive.Popup.Props,
  "className" | "render" | "style"
> {
  readonly size?: AdaptiveAlertDialogContentSize | undefined
  readonly className?: string | undefined
  readonly innerClassName?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: AdaptiveAlertDialogContentState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, AdaptiveAlertDialogContentState>
    | undefined
}

const ALERT_DIALOG_REDUCED_MOTION_CLASS =
  "motion-reduce:animate-none motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none motion-reduce:transition-none motion-reduce:duration-0"

interface AlertDialogFocusContextValue {
  readonly setElement: (
    kind: "cancel" | "action",
    node: HTMLElement | null,
    previous: HTMLElement | null,
  ) => void
}

interface AdaptiveAlertDialogSurfaceContextValue {
  readonly surface: AdaptiveAlertDialogSurface
  readonly edge: EdgeDirection | undefined
}

interface AdaptiveAlertDialogRuntimeContextValue {
  readonly sheetSurface: OverlaySheetSurfaceAdapter | undefined
  readonly getTriggerProps: UseAdaptiveOverlayResult<"alert-dialog">["getTriggerProps"]
  readonly getContentProps: UseAdaptiveOverlayResult<"alert-dialog">["getContentProps"]
}

const AlertDialogFocusContext =
  createContext<AlertDialogFocusContextValue | null>(null)
const AdaptiveAlertDialogSurfaceContext =
  createContext<AdaptiveAlertDialogSurfaceContextValue | null>(null)
const AdaptiveAlertDialogOpenContext = createContext<boolean | null>(null)
const AdaptiveAlertDialogRuntimeContext =
  createContext<AdaptiveAlertDialogRuntimeContextValue | null>(null)

function useAlertDialogPartContext(partName: string) {
  const surfaceContext = use(AdaptiveAlertDialogSurfaceContext)
  const runtimeContext = use(AdaptiveAlertDialogRuntimeContext)
  if (surfaceContext === null || runtimeContext === null) {
    throw new Error(`${partName} must be used within an AdaptiveAlertDialog.`)
  }
  return { ...surfaceContext, ...runtimeContext }
}

function isAdaptiveAlertDialogSurface(
  value: string | null | undefined,
): value is AdaptiveAlertDialogSurface {
  return value === "alert-dialog" || value === "drawer" || value === "sheet"
}

function getAdaptedSurface(
  surface: AdaptiveAlertDialogSurface,
  sheetSurface: OverlaySheetSurfaceAdapter | undefined,
) {
  return surface === "sheet" && sheetSurface !== undefined
    ? sheetSurface
    : alertDrawerSurface
}

function isBlockedDismissReason(
  surface: AdaptiveAlertDialogSurface,
  reason: string,
): boolean {
  return (
    reason === "outside-press" ||
    reason === "focus-out" ||
    (surface === "drawer" && reason === "swipe")
  )
}

function isFocusableTarget(
  element: HTMLElement | null,
): element is HTMLElement {
  if (
    element === null ||
    !element.isConnected ||
    element.hasAttribute("disabled") ||
    element.getAttribute("aria-disabled") === "true" ||
    (typeof element.matches === "function" && element.matches(":disabled")) ||
    (typeof element.closest === "function" &&
      (element.closest("[hidden]") !== null ||
        element.closest("[inert]") !== null)) ||
    (typeof element.tabIndex === "number" && element.tabIndex < 0)
  ) {
    return false
  }
  if (typeof element.checkVisibility === "function") {
    return element.checkVisibility({
      checkOpacity: false,
      checkVisibilityCSS: true,
    })
  }
  const ownerView = element.ownerDocument?.defaultView
  if (typeof ownerView?.getComputedStyle === "function") {
    for (
      let el: HTMLElement | null = element;
      el !== null;
      el = el.parentElement
    ) {
      const { display, visibility } = ownerView.getComputedStyle(el)
      if (
        display === "none" ||
        visibility === "hidden" ||
        visibility === "collapse"
      ) {
        return false
      }
    }
  }
  return true
}

function useAlertFocusRef<TElement extends HTMLElement>(
  kind: "cancel" | "action",
  ref: Ref<TElement> | undefined,
) {
  const focusContext = use(AlertDialogFocusContext)
  const nodeRef = useRef<HTMLElement | null>(null)
  const attachRef = useCallback(
    (node: HTMLElement | null) => {
      focusContext?.setElement(kind, node, nodeRef.current)
      nodeRef.current = node
    },
    [focusContext, kind],
  )
  return useMergedRefs(attachRef, ref)
}

function resolveDisabledClassProp(
  className: ComponentProps<typeof Button>["className"],
  disabled: boolean | undefined,
) {
  const resolved =
    typeof className === "function"
      ? className({ disabled: Boolean(disabled) })
      : className
  return resolved !== undefined ? { className: resolved } : {}
}

type AdaptedEdgeTextProps<TProps> = Omit<TProps, "className"> & {
  readonly edge?: EdgeDirection | undefined
  readonly className?: string | undefined
}

function AdaptiveAlertTextPart<
  TElement extends HTMLHeadingElement | HTMLParagraphElement,
  TProps extends
    AdaptiveAlertDialogTitleProps | AdaptiveAlertDialogDescriptionProps,
>({
  surfacePart,
  partName,
  NativeComponent,
  className,
  id,
  render,
  ref,
  ...props
}: TProps & {
  readonly surfacePart: "Title" | "Description"
  readonly partName: string
  readonly NativeComponent: ComponentType<
    TProps & { readonly "data-surface"?: string }
  >
}) {
  const { surface, edge, sheetSurface } = useAlertDialogPartContext(partName)
  const {
    fallbackId,
    syncedId,
    ref: mergedRef,
  } = useSyncedRenderElementId<TElement>({
    render,
    id,
    ref: ref as Ref<TElement> | undefined,
  })
  const effectiveRender = useSyncedFallbackRender(render, fallbackId, syncedId)
  const resolvedId = render === undefined ? id : syncedId
  const resolvedClassName = resolveEmptyStateClassName(className)

  if (surface === "alert-dialog") {
    return (
      <NativeComponent
        data-surface="alert-dialog"
        {...(props as unknown as TProps)}
        {...(resolvedId !== undefined ? { id: resolvedId } : {})}
        {...(resolvedClassName !== undefined
          ? { className: resolvedClassName }
          : {})}
        render={effectiveRender}
        ref={mergedRef}
      />
    )
  }

  const AdaptedPart = getAdaptedSurface(surface, sheetSurface)[
    surfacePart
  ] as ComponentType<AdaptedEdgeTextProps<TProps>>
  return (
    <AdaptedPart
      edge={edge}
      id={id}
      render={render}
      ref={ref}
      {...(resolvedClassName !== undefined
        ? { className: resolvedClassName }
        : {})}
      {...(props as unknown as Omit<TProps, "className">)}
    />
  )
}

/**
 * Modal confirmation dialog adapting across `"alert-dialog"` (**Native Surface**)
 * and **Drawer** (`0 B` stock `Sheet` by default; pass `sheetSurface` for opt-in
 * 3-way **Sheet** adaptation) while blocking outside-press and swipe dismissal
 * to preserve `alertdialog` semantics.
 */
export function AdaptiveAlertDialog<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>({
  sheetSurface,
  children,
  ...overlayProps
}: AdaptiveAlertDialogProps<Payload, TBreakpoint>) {
  const { handle, triggerId, defaultTriggerId } = overlayProps
  useSyncHandleSheetSurface(handle, sheetSurface)

  const overlay = useAdaptiveOverlay<"alert-dialog", Payload, TBreakpoint>({
    ...overlayProps,
    nativeSurface: "alert-dialog",
    allowSheet: sheetSurface !== undefined,
    modal: true,
    defaultModal: true,
    componentName: "AdaptiveAlertDialog",
  })

  const surface: AdaptiveAlertDialogSurface =
    overlay.surface === "sheet" && sheetSurface === undefined
      ? "drawer"
      : overlay.surface
  const edge = surface === "alert-dialog" ? undefined : overlay.edge
  const rootProps = overlay.root
  const resolvedTriggerId =
    triggerId ?? (handle !== undefined ? overlay.activeTriggerId : undefined)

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

  const surfaceState = useMemo<AdaptiveAlertDialogSurfaceContextValue>(
    () => ({ surface, edge }),
    [edge, surface],
  )
  const runtimeValue = useMemo<AdaptiveAlertDialogRuntimeContextValue>(
    () => ({
      sheetSurface,
      getTriggerProps:
        overlay.getTriggerProps as UseAdaptiveOverlayResult<"alert-dialog">["getTriggerProps"],
      getContentProps: overlay.getContentProps,
    }),
    [overlay.getContentProps, overlay.getTriggerProps, sheetSurface],
  )

  const renderedChildren = resolveOverlayChildren(children, overlay.payload)
  const sharedRootProps = {
    open: rootProps.open,
    onOpenChangeComplete: rootProps.onOpenChangeComplete,
    actionsRef: rootProps.actionsRef,
    triggerId: resolvedTriggerId,
    defaultTriggerId,
  }

  let rootTree: ReactNode
  if (surface === "alert-dialog") {
    rootTree = (
      <AlertDialog
        {...sharedRootProps}
        onOpenChange={
          guardedOnOpenChange as AlertDialogPrimitive.Root.Props["onOpenChange"]
        }
        handle={getOverlayPrimitiveHandle(
          handle,
          "alert-dialog",
          AlertDialogPrimitive.createHandle<Payload>,
        )}
      >
        {renderedChildren}
      </AlertDialog>
    )
  } else if (surface === "sheet" && sheetSurface !== undefined) {
    rootTree = (
      <sheetSurface.Root
        {...sharedRootProps}
        modal={true}
        disablePointerDismissal={true}
        onOpenChange={guardedOnOpenChange}
        handle={getOverlayPrimitiveHandle(
          handle,
          "sheet",
          DialogPrimitive.createHandle<Payload>,
        )}
      >
        {renderedChildren}
      </sheetSurface.Root>
    )
  } else {
    rootTree = (
      <alertDrawerSurface.Root
        {...sharedRootProps}
        edge={edge}
        onOpenChange={
          guardedOnOpenChange as DrawerPrimitive.Root.Props["onOpenChange"]
        }
        handle={getOverlayPrimitiveHandle(
          handle,
          "drawer",
          DrawerPrimitive.createHandle<Payload>,
        )}
      >
        {renderedChildren}
      </alertDrawerSurface.Root>
    )
  }

  return (
    <AdaptiveAlertDialogSurfaceContext value={surfaceState}>
      <AdaptiveAlertDialogOpenContext value={overlay.open}>
        <AdaptiveAlertDialogRuntimeContext value={runtimeValue}>
          {rootTree}
        </AdaptiveAlertDialogRuntimeContext>
      </AdaptiveAlertDialogOpenContext>
    </AdaptiveAlertDialogSurfaceContext>
  )
}

/** Trigger button opening `<AdaptiveAlertDialog>` on the active **Surface**. */
export function AdaptiveAlertDialogTrigger<Payload = unknown>({
  handle,
  sheetSurface: sheetSurfaceProp,
  id,
  payload,
  onClick,
  ref,
  ...props
}: AdaptiveAlertDialogTriggerProps<Payload>) {
  const surfaceContext = use(AdaptiveAlertDialogSurfaceContext)
  const runtimeContext = use(AdaptiveAlertDialogRuntimeContext)

  if (
    handle === undefined &&
    (surfaceContext === null || runtimeContext === null)
  ) {
    throw new Error(
      "AdaptiveAlertDialogTrigger must be used within an AdaptiveAlertDialog or provided a handle prop.",
    )
  }

  const {
    surface,
    edge,
    resolvedSheetSurface,
    resolvedId,
    isDetached,
    triggerRef,
    triggerOnClick,
  } = useAdaptiveOverlayTrigger({
    handle,
    id,
    payload,
    onClick: onClick as
      ((event: MouseEvent<HTMLButtonElement>) => void) | undefined,
    ref: ref as Ref<HTMLButtonElement> | undefined,
    nativeSurface: "alert-dialog",
    isValidSurface: isAdaptiveAlertDialogSurface,
    contextSurface: surfaceContext?.surface,
    contextEdge: surfaceContext?.edge,
    contextSheetSurface: runtimeContext?.sheetSurface,
    sheetSurface: sheetSurfaceProp,
    runtimeGetTriggerProps: runtimeContext?.getTriggerProps as
      | UseAdaptiveOverlayTriggerOptions<
          AdaptiveAlertDialogSurface,
          Payload
        >["runtimeGetTriggerProps"]
      | undefined,
  })

  const SurfaceTrigger = (
    surface === "alert-dialog"
      ? AlertDialogTrigger
      : surface === "sheet" && resolvedSheetSurface
        ? resolvedSheetSurface.Trigger
        : alertDrawerSurface.Trigger
  ) as ComponentType<
    Omit<
      AdaptiveAlertDialogTriggerProps<Payload>,
      "handle" | "sheetSurface"
    > & {
      readonly edge?: EdgeDirection | undefined
      readonly handle?: unknown
      readonly "data-surface"?: string | undefined
    }
  >

  const primitiveHandle = getOverlayPrimitiveHandle(
    handle,
    surface,
    () =>
      surface === "alert-dialog"
        ? AlertDialogPrimitive.createHandle<Payload>()
        : surface === "sheet"
          ? DialogPrimitive.createHandle<Payload>()
          : DrawerPrimitive.createHandle<Payload>(),
    isDetached,
  )

  return (
    <SurfaceTrigger
      {...props}
      {...(surface === "alert-dialog"
        ? { "data-surface": "alert-dialog" }
        : { edge })}
      ref={triggerRef}
      id={resolvedId}
      handle={primitiveHandle}
      payload={payload}
      onClick={triggerOnClick}
    />
  )
}

/**
 * Alert dialog popup container (`role="alertdialog"`) with cancel-first initial
 * focus on pointer/keyboard open and safe popup focus on touch.
 */
export function AdaptiveAlertDialogContent({
  size = "default",
  initialFocus,
  finalFocus,
  className,
  innerClassName,
  render,
  children,
  ref,
  ...props
}: AdaptiveAlertDialogContentProps) {
  const { surface, edge, sheetSurface, getContentProps } =
    useAlertDialogPartContext("AdaptiveAlertDialogContent")
  const open = use(AdaptiveAlertDialogOpenContext) ?? false
  const popupRef = useRef<HTMLDivElement | null>(null)
  const contentProps = getContentProps({ finalFocus })
  const mergedContentRef = useMergedRefs<HTMLDivElement>(
    popupRef,
    contentProps.ref as Ref<HTMLDivElement>,
    ref,
  )
  const cancelRef = useRef<HTMLElement | null>(null)
  const actionRef = useRef<HTMLElement | null>(null)
  const warnedMissingNameRef = useRef(false)

  const setElement = useCallback(
    (
      kind: "cancel" | "action",
      node: HTMLElement | null,
      previous: HTMLElement | null,
    ) => {
      const slot = kind === "cancel" ? cancelRef : actionRef
      if (node !== null) slot.current = node
      else if (slot.current === previous) slot.current = null
    },
    [],
  )
  const focusContextValue = useMemo<AlertDialogFocusContextValue>(
    () => ({ setElement }),
    [setElement],
  )

  const defaultInitialFocus = useCallback((openType: string) => {
    if (openType === "touch") return popupRef.current ?? true
    if (isFocusableTarget(cancelRef.current)) return cancelRef.current
    if (isFocusableTarget(actionRef.current)) return actionRef.current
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
      const element = popupRef.current
      if (warnedMissingNameRef.current || !element) return
      const role = element.getAttribute("role")
      if (
        (role !== "dialog" && role !== "alertdialog") ||
        hasAccessibleDialogName(element)
      ) {
        return
      }
      warnedMissingNameRef.current = true
      console.warn(
        `[systheme] AdaptiveAlertDialog: Open ${role} popup is missing an accessible name. Render a Title component or provide \`aria-label\` / \`aria-labelledby\` on Content.`,
      )
    }
    if (typeof requestAnimationFrame === "function") {
      const frameId = requestAnimationFrame(runCheck)
      return () => cancelAnimationFrame(frameId)
    }
    runCheck()
    return undefined
  }, [open, surface])

  const focusedChildren = (
    <AlertDialogFocusContext value={focusContextValue}>
      {children}
    </AlertDialogFocusContext>
  )
  const commonProps = {
    ref: mergedContentRef,
    "data-adaptive-swapped": contentProps["data-adaptive-swapped"],
    initialFocus: resolvedInitialFocus,
    finalFocus: contentProps.finalFocus,
  }

  if (surface === "alert-dialog") {
    return (
      <AlertDialogContent
        {...props}
        {...commonProps}
        size={size}
        data-surface="alert-dialog"
        className={cn(ALERT_DIALOG_REDUCED_MOTION_CLASS, className)}
        render={render as ComponentProps<typeof AlertDialogContent>["render"]}
      >
        {focusedChildren}
      </AlertDialogContent>
    )
  }

  const adaptedProps = {
    ...commonProps,
    open,
    innerDataSlot: "adaptive-alert-dialog-inner",
    padUnstructured: true,
    innerClassName,
    componentName: "AdaptiveAlertDialog",
  }

  if (surface === "sheet" && sheetSurface !== undefined) {
    return (
      <sheetSurface.Content
        {...(props as OverlaySheetSurfaceContentProps)}
        {...adaptedProps}
        edge={edge ?? "right"}
        modal={true}
        disablePointerDismissal={true}
        showCloseButton={false}
        data-size={size}
        className={cn("group/alert-dialog-content", className)}
        render={render as OverlaySurfaceRenderProp | undefined}
        role="alertdialog"
      >
        {focusedChildren}
      </sheetSurface.Content>
    )
  }

  return (
    <alertDrawerSurface.Content
      {...(props as AlertDrawerSurfaceContentProps)}
      {...adaptedProps}
      edge={edge ?? "bottom"}
      size={size}
      className={className}
      render={render as AlertDrawerSurfaceContentProps["render"]}
    >
      {focusedChildren}
    </alertDrawerSurface.Content>
  )
}

/** Header region for `<AdaptiveAlertDialogTitle>` and `<AdaptiveAlertDialogDescription>`. */
export function AdaptiveAlertDialogHeader(
  props: AdaptiveAlertDialogHeaderProps,
) {
  const { surface, edge, sheetSurface } = useAlertDialogPartContext(
    "AdaptiveAlertDialogHeader",
  )
  if (surface === "alert-dialog") {
    return <AlertDialogHeader data-surface="alert-dialog" {...props} />
  }
  if (surface === "sheet" && sheetSurface !== undefined) {
    return (
      <sheetSurface.Header edge={edge} clearCloseButton={false} {...props} />
    )
  }
  return <alertDrawerSurface.Header edge={edge} {...props} />
}

/** Footer action bar rendering confirmation and cancel controls. */
export function AdaptiveAlertDialogFooter({
  className,
  ...props
}: AdaptiveAlertDialogFooterProps) {
  const { surface, edge, sheetSurface } = useAlertDialogPartContext(
    "AdaptiveAlertDialogFooter",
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
  const isSheet = surface === "sheet" && sheetSurface !== undefined
  const Footer = isSheet ? sheetSurface.Footer : alertDrawerSurface.Footer
  return (
    <Footer
      edge={edge}
      className={isSheet ? cn("flex-col-reverse", className) : className}
      {...props}
    />
  )
}

/** Optional leading media/icon slot inside `<AdaptiveAlertDialogHeader>`. */
export function AdaptiveAlertDialogMedia({
  className,
  ...props
}: AdaptiveAlertDialogMediaProps) {
  const { surface, edge } = useAlertDialogPartContext(
    "AdaptiveAlertDialogMedia",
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
export function AdaptiveAlertDialogTitle(props: AdaptiveAlertDialogTitleProps) {
  return (
    <AdaptiveAlertTextPart<HTMLHeadingElement, AdaptiveAlertDialogTitleProps>
      surfacePart="Title"
      partName="AdaptiveAlertDialogTitle"
      NativeComponent={AlertDialogTitle}
      {...props}
    />
  )
}

/** Accessible dialog description wired to `aria-describedby`. */
export function AdaptiveAlertDialogDescription(
  props: AdaptiveAlertDialogDescriptionProps,
) {
  return (
    <AdaptiveAlertTextPart<
      HTMLParagraphElement,
      AdaptiveAlertDialogDescriptionProps
    >
      surfacePart="Description"
      partName="AdaptiveAlertDialogDescription"
      NativeComponent={AlertDialogDescription}
      {...props}
    />
  )
}

/** Primary confirmation action button tracked for alert-dialog focus fallback. */
export function AdaptiveAlertDialogAction({
  className,
  disabled,
  ref,
  ...props
}: AdaptiveAlertDialogActionProps) {
  const { surface, edge } = useAlertDialogPartContext(
    "AdaptiveAlertDialogAction",
  )
  const mergedRef = useAlertFocusRef("action", ref)
  return (
    <AlertDialogAction
      ref={mergedRef}
      data-surface={surface}
      data-edge={edge}
      disabled={disabled}
      {...props}
      {...resolveDisabledClassProp(className, disabled)}
    />
  )
}

/** Cancel/dismiss button tracked for default initial focus inside `<AdaptiveAlertDialogContent>`. */
export function AdaptiveAlertDialogCancel({
  variant = "outline",
  size = "default",
  className,
  ref,
  ...props
}: AdaptiveAlertDialogCancelProps) {
  const { surface, edge, sheetSurface } = useAlertDialogPartContext(
    "AdaptiveAlertDialogCancel",
  )
  const mergedRef = useAlertFocusRef("cancel", ref)
  const cancelClassProps = resolveDisabledClassProp(className, props.disabled)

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

  const Close = getAdaptedSurface(surface, sheetSurface).Close as ComponentType<
    AdaptedEdgeTextProps<
      Omit<AdaptiveAlertDialogCancelProps, "variant" | "size">
    >
  >
  return (
    <Close
      edge={edge}
      ref={mergedRef}
      render={<Button variant={variant} size={size} />}
      {...props}
      {...cancelClassProps}
    />
  )
}
