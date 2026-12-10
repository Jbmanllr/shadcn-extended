"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type ComponentProps,
  type ReactNode,
  type RefObject,
} from "react"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  edgeToDrawerSwipeDirection,
  hasAccessibleDialogName,
  resolveEmptyStateClassName,
  type OverlaySurfacePrimitiveActions,
} from "@/lib/overlay-surface-contract"
import {
  useMergedRefs,
  useSyncedFallbackRender,
  useSyncedRenderElementId,
} from "@/lib/react-utils"
import { useResponsiveDefaultEdge } from "@/lib/responsive-config-context"
import { resolveSurfaceEdge, type EdgeDirection } from "@/lib/responsive-engine"
import { isDevEnvironment } from "@/lib/runtime-primitives"

const ALERT_DRAWER_REDUCED_MOTION_CLASS =
  "motion-reduce:animate-none motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none motion-reduce:transition-none motion-reduce:duration-0 motion-reduce:data-ending-style:duration-0"

// overflow-y-auto: unstructured AlertDrawer shell fallback; horizontal padding is supplied by ALERT_DRAWER_UNSTRUCTURED_INNER_CLASS or caller innerClassName
const ALERT_DRAWER_INNER_BASE_CLASS =
  "flex min-h-0 flex-1 flex-col [&:not(:has([data-responsive-overlay-body]))]:overflow-y-auto [&:not(:has([data-responsive-overlay-body]))]:overscroll-contain"

const ALERT_DRAWER_UNSTRUCTURED_INNER_CLASS =
  "[:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame])))]:gap-4 [:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame],[data-slot=drawer-header],[data-slot=drawer-footer])))]:px-4 [:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame],[data-slot=drawer-header],[data-slot=drawer-footer])))]:pt-4 [:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame])):has([data-slot=drawer-header],[data-slot=drawer-footer])>*:not([data-slot=drawer-header],[data-slot=drawer-footer]))]:px-4 [:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame])):has([data-slot=drawer-header],[data-slot=drawer-footer])>*:first-child:not([data-slot=drawer-header],[data-slot=drawer-footer]))]:pt-4 [:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame],[data-slot=drawer-footer])))]:[--responsive-overlay-unstructured-pb:calc(1rem+var(--responsive-overlay-resolved-bottom-inset,0px))]"

interface AlertDrawerFocusContextValue {
  readonly setCancelElement: (
    node: HTMLElement | null,
    previous: HTMLElement | null,
  ) => void
  readonly setActionElement: (
    node: HTMLElement | null,
    previous: HTMLElement | null,
  ) => void
}

const AlertDrawerFocusContext =
  createContext<AlertDrawerFocusContextValue | null>(null)

function isBlockedAlertDismissReason(reason: string): boolean {
  return (
    reason === "outside-press" || reason === "focus-out" || reason === "swipe"
  )
}

function isFocusableAlertTarget(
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

export interface AlertDrawerSurfaceRootProps<Payload = unknown> {
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly edge?: EdgeDirection | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: DrawerPrimitive.Root.ChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<OverlaySurfacePrimitiveActions | null> | undefined
  readonly handle?: DrawerPrimitive.Handle<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly children?: ReactNode | undefined
}

/**
 * Isolated Alert Drawer Surface root wrapping unmodified stock `Drawer`
 * exclusively (zero `Sheet`, `Dialog`, `Popover`, or `AlertDialog` imports).
 * Forces `modal={true}`, `showSwipeHandle={false}`, `disablePointerDismissal={true}`,
 * and vetoes `outside-press`, `focus-out`, and `swipe` dismissal across all four
 * Edge Directions.
 */
export function AlertDrawerSurfaceRoot<Payload = unknown>({
  open,
  defaultOpen,
  edge,
  onOpenChange,
  onOpenChangeComplete,
  actionsRef,
  handle,
  triggerId,
  defaultTriggerId,
  children,
}: AlertDrawerSurfaceRootProps<Payload>) {
  const defaultEdge = useResponsiveDefaultEdge()
  const resolvedEdge = resolveSurfaceEdge("drawer", edge, defaultEdge)
  const swipeDirection = edgeToDrawerSwipeDirection(resolvedEdge)

  const guardedOnOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: DrawerPrimitive.Root.ChangeEventDetails,
    ) => {
      if (!nextOpen && isBlockedAlertDismissReason(eventDetails.reason)) {
        eventDetails.cancel()
        return
      }
      onOpenChange?.(nextOpen, eventDetails)
    },
    [onOpenChange],
  )

  return (
    <Drawer
      open={open}
      defaultOpen={defaultOpen}
      modal={true}
      swipeDirection={swipeDirection}
      showSwipeHandle={false}
      disablePointerDismissal={true}
      onOpenChange={guardedOnOpenChange}
      onOpenChangeComplete={onOpenChangeComplete}
      actionsRef={actionsRef}
      handle={handle}
      triggerId={triggerId}
      defaultTriggerId={defaultTriggerId}
    >
      {children}
    </Drawer>
  )
}

export interface AlertDrawerSurfaceTriggerProps<Payload = unknown> extends Omit<
  DrawerPrimitive.Trigger.Props<Payload>,
  "handle"
> {
  readonly edge?: EdgeDirection | undefined
  readonly handle?: DrawerPrimitive.Handle<Payload> | undefined
}

export function AlertDrawerSurfaceTrigger<Payload = unknown>({
  edge,
  handle,
  ...props
}: AlertDrawerSurfaceTriggerProps<Payload>) {
  const defaultEdge = useResponsiveDefaultEdge()
  const resolvedEdge = resolveSurfaceEdge("drawer", edge, defaultEdge)

  return (
    <DrawerTrigger
      handle={handle}
      data-surface="drawer"
      data-edge={resolvedEdge}
      {...props}
    />
  )
}

export type AlertDrawerSurfaceSize = "default" | "sm"

export interface AlertDrawerSurfaceContentProps extends Omit<
  DrawerPrimitive.Popup.Props,
  "className"
> {
  readonly edge: EdgeDirection
  readonly size?: AlertDrawerSurfaceSize | undefined
  readonly className?: string | undefined
  readonly innerClassName?: string | undefined
  readonly innerDataSlot?: string | undefined
  readonly padUnstructured?: boolean | undefined
  readonly open?: boolean | undefined
  readonly warnMissingAccessibleName?: boolean | undefined
  readonly componentName?: string | undefined
}

/**
 * Isolated non-dismissible Alert Drawer content container enforcing
 * `role="alertdialog"`, `data-base-ui-swipe-ignore=""`, Cancel-first initial
 * focus on pointer/keyboard open, popup focus on touch open, and single-owner
 * picker bottom-inset deduplication.
 */
export function AlertDrawerSurfaceContent({
  edge,
  size = "default",
  className,
  innerClassName,
  innerDataSlot = "alert-drawer-surface-inner",
  padUnstructured = true,
  open = true,
  warnMissingAccessibleName = true,
  componentName = "AlertDrawerSurface",
  initialFocus,
  ref,
  children,
  ...props
}: AlertDrawerSurfaceContentProps) {
  const popupRef = useRef<HTMLDivElement | null>(null)
  const mergedRef = useMergedRefs(popupRef, ref)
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

  const focusContextValue = useMemo<AlertDrawerFocusContextValue>(
    () => ({ setCancelElement, setActionElement }),
    [setActionElement, setCancelElement],
  )

  const defaultInitialFocus = useCallback((openType: string) => {
    if (openType === "touch") {
      return popupRef.current ?? true
    }
    if (isFocusableAlertTarget(cancelRef.current)) {
      return cancelRef.current
    }
    if (isFocusableAlertTarget(actionRef.current)) {
      return actionRef.current
    }
    return true
  }, [])

  const resolvedInitialFocus = initialFocus ?? defaultInitialFocus

  useEffect(() => {
    if (
      !isDevEnvironment() ||
      !open ||
      !warnMissingAccessibleName ||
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
        `[systheme] ${componentName}: Open ${role} popup is missing an accessible name. Render a Title component or provide \`aria-label\` / \`aria-labelledby\` on Content.`,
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
  }, [componentName, open, warnMissingAccessibleName])

  return (
    <DrawerPrimitive.VirtualKeyboardProvider>
      <DrawerContent
        ref={mergedRef}
        data-surface="drawer"
        data-edge={edge}
        data-size={size}
        data-base-ui-swipe-ignore=""
        initialFocus={resolvedInitialFocus}
        className={cn(
          "group/alert-dialog-content",
          ALERT_DRAWER_REDUCED_MOTION_CLASS,
          "[&>[data-slot=drawer-swipe-handle]]:after:bg-muted-foreground/25",
          className,
        )}
        {...props}
        role="alertdialog"
      >
        <div
          data-slot={innerDataSlot}
          data-surface="drawer"
          data-edge={edge}
          className={cn(
            ALERT_DRAWER_INNER_BASE_CLASS,
            "[--responsive-overlay-default-bottom-inset:0px] data-[edge=left]:[--responsive-overlay-default-bottom-inset:env(safe-area-inset-bottom,0px)] data-[edge=right]:[--responsive-overlay-default-bottom-inset:env(safe-area-inset-bottom,0px)] data-[edge=bottom]:[--responsive-overlay-default-bottom-inset:max(env(safe-area-inset-bottom,0px),var(--drawer-keyboard-inset,0px))] [--responsive-overlay-resolved-bottom-inset:var(--responsive-overlay-bottom-inset,var(--responsive-overlay-default-bottom-inset,0px))] [:where(&)]:pb-(--responsive-overlay-unstructured-pb,var(--responsive-overlay-resolved-bottom-inset))",
            "[&:has([data-responsive-picker-frame])]:[--responsive-overlay-bottom-inset:0px]",
            padUnstructured && ALERT_DRAWER_UNSTRUCTURED_INNER_CLASS,
            innerClassName,
          )}
        >
          <AlertDrawerFocusContext value={focusContextValue}>
            {children}
          </AlertDrawerFocusContext>
        </div>
      </DrawerContent>
    </DrawerPrimitive.VirtualKeyboardProvider>
  )
}

export interface AlertDrawerSurfaceHeaderProps extends ComponentProps<"div"> {
  readonly edge?: EdgeDirection | undefined
}

export function AlertDrawerSurfaceHeader({
  edge,
  className,
  ...props
}: AlertDrawerSurfaceHeaderProps) {
  const defaultEdge = useResponsiveDefaultEdge()
  const resolvedEdge = resolveSurfaceEdge("drawer", edge, defaultEdge)

  return (
    <DrawerHeader
      data-surface="drawer"
      data-edge={resolvedEdge}
      className={cn("md:text-start", className)}
      {...props}
    />
  )
}

export interface AlertDrawerSurfaceFooterProps extends ComponentProps<"div"> {
  readonly edge?: EdgeDirection | undefined
}

export function AlertDrawerSurfaceFooter({
  edge,
  className,
  ...props
}: AlertDrawerSurfaceFooterProps) {
  const defaultEdge = useResponsiveDefaultEdge()
  const resolvedEdge = resolveSurfaceEdge("drawer", edge, defaultEdge)

  return (
    <DrawerFooter
      data-surface="drawer"
      data-edge={resolvedEdge}
      className={cn("flex-col-reverse", className)}
      {...props}
    />
  )
}

export interface AlertDrawerSurfaceTitleProps
  extends DrawerPrimitive.Title.Props {
  readonly edge?: EdgeDirection | undefined
}

export function AlertDrawerSurfaceTitle({
  edge,
  className,
  id,
  render,
  ref,
  ...props
}: AlertDrawerSurfaceTitleProps) {
  const defaultEdge = useResponsiveDefaultEdge()
  const resolvedEdge = resolveSurfaceEdge("drawer", edge, defaultEdge)
  const {
    fallbackId,
    syncedId,
    ref: mergedRef,
  } = useSyncedRenderElementId<HTMLHeadingElement>({ render, id, ref })
  const effectiveRender = useSyncedFallbackRender(render, fallbackId, syncedId)
  const resolvedId = render === undefined ? id : syncedId
  const resolvedClassName = resolveEmptyStateClassName(className)

  return (
    <DrawerTitle
      data-surface="drawer"
      data-edge={resolvedEdge}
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

export interface AlertDrawerSurfaceDescriptionProps
  extends DrawerPrimitive.Description.Props {
  readonly edge?: EdgeDirection | undefined
}

export function AlertDrawerSurfaceDescription({
  edge,
  className,
  id,
  render,
  ref,
  ...props
}: AlertDrawerSurfaceDescriptionProps) {
  const defaultEdge = useResponsiveDefaultEdge()
  const resolvedEdge = resolveSurfaceEdge("drawer", edge, defaultEdge)
  const {
    fallbackId,
    syncedId,
    ref: mergedRef,
  } = useSyncedRenderElementId<HTMLParagraphElement>({ render, id, ref })
  const effectiveRender = useSyncedFallbackRender(render, fallbackId, syncedId)
  const resolvedId = render === undefined ? id : syncedId
  const resolvedClassName = resolveEmptyStateClassName(className)

  return (
    <DrawerDescription
      data-surface="drawer"
      data-edge={resolvedEdge}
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

export interface AlertDrawerSurfaceActionProps extends ComponentProps<
  typeof Button
> {
  readonly edge?: EdgeDirection | undefined
}

export function AlertDrawerSurfaceAction({
  edge,
  className,
  disabled,
  ref,
  ...props
}: AlertDrawerSurfaceActionProps) {
  const defaultEdge = useResponsiveDefaultEdge()
  const resolvedEdge = resolveSurfaceEdge("drawer", edge, defaultEdge)
  const focusContext = use(AlertDrawerFocusContext)
  const nodeRef = useRef<HTMLElement | null>(null)

  const attachActionRef = useCallback(
    (node: HTMLElement | null) => {
      focusContext?.setActionElement(node, nodeRef.current)
      nodeRef.current = node
    },
    [focusContext],
  )

  const mergedRef = useMergedRefs(attachActionRef, ref)

  return (
    <Button
      ref={mergedRef}
      data-slot="alert-drawer-action"
      data-surface="drawer"
      data-edge={resolvedEdge}
      disabled={disabled}
      className={className}
      {...props}
    />
  )
}

export interface AlertDrawerSurfaceCancelProps
  extends
    Omit<DrawerPrimitive.Close.Props, "className">,
    Pick<ComponentProps<typeof Button>, "variant" | "size" | "className"> {
  readonly edge?: EdgeDirection | undefined
}

export function AlertDrawerSurfaceCancel({
  edge,
  variant = "outline",
  size = "default",
  className,
  ref,
  ...props
}: AlertDrawerSurfaceCancelProps) {
  const defaultEdge = useResponsiveDefaultEdge()
  const resolvedEdge = resolveSurfaceEdge("drawer", edge, defaultEdge)
  const focusContext = use(AlertDrawerFocusContext)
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

  return (
    <DrawerClose
      ref={mergedRef}
      data-surface="drawer"
      data-edge={resolvedEdge}
      render={<Button variant={variant} size={size} />}
      {...props}
      {...cancelClassProps}
    />
  )
}

export interface AlertDrawerSurfaceCloseProps
  extends DrawerPrimitive.Close.Props {
  readonly edge?: EdgeDirection | undefined
}

export function AlertDrawerSurfaceClose({
  edge,
  ...props
}: AlertDrawerSurfaceCloseProps) {
  const defaultEdge = useResponsiveDefaultEdge()
  const resolvedEdge = resolveSurfaceEdge("drawer", edge, defaultEdge)

  return (
    <DrawerClose data-surface="drawer" data-edge={resolvedEdge} {...props} />
  )
}

export const alertDrawerSurface = Object.freeze({
  kind: "alert-drawer" as const,
  Root: AlertDrawerSurfaceRoot,
  Trigger: AlertDrawerSurfaceTrigger,
  Content: AlertDrawerSurfaceContent,
  Header: AlertDrawerSurfaceHeader,
  Footer: AlertDrawerSurfaceFooter,
  Title: AlertDrawerSurfaceTitle,
  Description: AlertDrawerSurfaceDescription,
  Action: AlertDrawerSurfaceAction,
  Cancel: AlertDrawerSurfaceCancel,
  Close: AlertDrawerSurfaceClose,
})
