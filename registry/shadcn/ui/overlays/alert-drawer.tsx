"use client"

import {
  createContext,
  use,
  useCallback,
  useMemo,
  useRef,
  type ComponentProps,
} from "react"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { cn } from "cn"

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
  DrawerKeyboardShell,
  type DrawerKeyboardShellProps,
} from "@/components/ui/drawer-keyboard-shell"
import {
  useMergedRefs,
  useSyncedFallbackRender,
  useSyncedRenderElementId,
} from "@/lib/react-utils"
import type { EdgeDirection } from "@/lib/runtime-primitives"

type AlertDrawerSwipeDirection = NonNullable<
  DrawerPrimitive.Root.Props["swipeDirection"]
>

/** Props for `<AlertDrawer>`. */
export interface AlertDrawerProps extends Omit<
  DrawerPrimitive.Root.Props,
  | "modal"
  | "disablePointerDismissal"
  | "snapPoints"
  | "snapPoint"
  | "defaultSnapPoint"
  | "onSnapPointChange"
  | "snapToSequentialPoints"
> {
  /**
   * Viewport **Edge Direction** (`"bottom"`, `"top"`, `"left"`, or `"right"`).
   * Takes precedence over `swipeDirection` when both are provided.
   * @default "bottom"
   */
  readonly edge?: EdgeDirection | undefined
}

/** Props for `<AlertDrawerTrigger>`. */
export type AlertDrawerTriggerProps = ComponentProps<typeof DrawerTrigger>

/** Props for `<AlertDrawerContent>`. */
export type AlertDrawerContentProps = Omit<DrawerKeyboardShellProps, "role">

/** Props for `<AlertDrawerHeader>`. */
export type AlertDrawerHeaderProps = ComponentProps<typeof DrawerHeader>

/** Props for `<AlertDrawerFooter>`. */
export type AlertDrawerFooterProps = ComponentProps<typeof DrawerFooter>

/** Props for `<AlertDrawerTitle>`. */
export type AlertDrawerTitleProps = ComponentProps<typeof DrawerTitle>

/** Props for `<AlertDrawerDescription>`. */
export type AlertDrawerDescriptionProps = ComponentProps<
  typeof DrawerDescription
>

/** Props for `<AlertDrawerAction>`. */
export type AlertDrawerActionProps = ComponentProps<typeof Button>

/** Props for `<AlertDrawerCancel>`. */
export type AlertDrawerCancelProps = Omit<
  DrawerPrimitive.Close.Props,
  "className"
> &
  Pick<ComponentProps<typeof Button>, "variant" | "size" | "className">

interface AlertDrawerRootContextValue {
  readonly edge: EdgeDirection
}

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

const AlertDrawerRootContext =
  createContext<AlertDrawerRootContextValue | null>(null)
const AlertDrawerFocusContext =
  createContext<AlertDrawerFocusContextValue | null>(null)

function edgeToSwipeDirection(edge: EdgeDirection): AlertDrawerSwipeDirection {
  switch (edge) {
    case "top":
      return "up"
    case "left":
      return "left"
    case "right":
      return "right"
    default:
      return "down"
  }
}

function swipeDirectionToEdge(
  swipeDirection: AlertDrawerSwipeDirection | undefined,
): EdgeDirection {
  switch (swipeDirection) {
    case "up":
      return "top"
    case "left":
      return "left"
    case "right":
      return "right"
    default:
      return "bottom"
  }
}

function isBlockedAlertDrawerDismissReason(reason: string): boolean {
  return (
    reason === "swipe" || reason === "outside-press" || reason === "focus-out"
  )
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

function findFocusableFallbackCancel(
  popup: HTMLElement | null,
): HTMLElement | null {
  if (popup === null) {
    return null
  }
  const candidates = popup.querySelectorAll<HTMLElement>(
    '[data-alert-drawer-cancel], [data-slot="drawer-close"]',
  )
  for (const candidate of candidates) {
    if (isFocusableTarget(candidate)) {
      return candidate
    }
  }
  return null
}

/**
 * Non-dismissible alert **Drawer** root wrapping unmodified stock
 * `@/components/ui/drawer` (`ADR-0002` Exception #5).
 *
 * Enforces modal lock (`modal={true}`, `showSwipeHandle={false}`,
 * `disablePointerDismissal={true}`) and vetoes `swipe`, `outside-press`, and
 * `focus-out` dismissals across all four **Edge Directions** while preserving
 * cancelable `Escape` semantics.
 */
function AlertDrawer({
  edge,
  swipeDirection,
  onOpenChange,
  ...props
}: AlertDrawerProps) {
  const resolvedEdge: EdgeDirection =
    edge ?? swipeDirectionToEdge(swipeDirection)
  const resolvedSwipeDirection: AlertDrawerSwipeDirection =
    edge !== undefined ? edgeToSwipeDirection(edge) : (swipeDirection ?? "down")

  const guardedOnOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: DrawerPrimitive.Root.ChangeEventDetails,
    ) => {
      if (!nextOpen && isBlockedAlertDrawerDismissReason(eventDetails.reason)) {
        eventDetails.cancel()
        return
      }
      onOpenChange?.(nextOpen, eventDetails)
    },
    [onOpenChange],
  )

  const rootContextValue = useMemo<AlertDrawerRootContextValue>(
    () => ({ edge: resolvedEdge }),
    [resolvedEdge],
  )

  return (
    <AlertDrawerRootContext value={rootContextValue}>
      <Drawer
        {...props}
        modal={true}
        showSwipeHandle={false}
        disablePointerDismissal={true}
        swipeDirection={resolvedSwipeDirection}
        onOpenChange={guardedOnOpenChange}
      />
    </AlertDrawerRootContext>
  )
}

/** Trigger opening `<AlertDrawer>` (delegates to stock `DrawerTrigger`). */
function AlertDrawerTrigger(props: AlertDrawerTriggerProps) {
  return <DrawerTrigger {...props} />
}

/**
 * Alert **Drawer** popup container enforcing `role="alertdialog"`,
 * `data-base-ui-swipe-ignore=""` swipe suppression, `Cancel`-first focus on
 * keyboard/mouse/initial mount, and popup focus on touch activation.
 */
function AlertDrawerContent({
  edge: edgeProp,
  initialFocus,
  innerDataSlot = "alert-drawer-inner",
  className,
  children,
  ref,
  ...props
}: AlertDrawerContentProps) {
  const rootContext = use(AlertDrawerRootContext)
  const resolvedEdge: EdgeDirection = edgeProp ?? rootContext?.edge ?? "bottom"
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

  const focusContextValue = useMemo<AlertDrawerFocusContextValue>(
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
    const fallbackCancel = findFocusableFallbackCancel(popupRef.current)
    if (fallbackCancel !== null) {
      return fallbackCancel
    }
    if (isFocusableTarget(actionRef.current)) {
      return actionRef.current
    }
    return popupRef.current ?? true
  }, [])

  const resolvedInitialFocus = initialFocus ?? defaultInitialFocus

  return (
    <DrawerKeyboardShell
      ref={mergedPopupRef}
      edge={resolvedEdge}
      innerDataSlot={innerDataSlot}
      initialFocus={resolvedInitialFocus}
      className={cn("group/alert-dialog-content", className)}
      {...props}
      data-base-ui-swipe-ignore=""
      role="alertdialog"
    >
      {typeof children === "function" ? (
        (ctx) => (
          <AlertDrawerFocusContext value={focusContextValue}>
            {children(ctx)}
          </AlertDrawerFocusContext>
        )
      ) : (
        <AlertDrawerFocusContext value={focusContextValue}>
          {children}
        </AlertDrawerFocusContext>
      )}
    </DrawerKeyboardShell>
  )
}

/** Header region for `<AlertDrawerTitle>` and `<AlertDrawerDescription>`. */
function AlertDrawerHeader(props: AlertDrawerHeaderProps) {
  return <DrawerHeader {...props} />
}

/** Footer action bar stacking confirmation and cancel controls for touch ergonomics. */
function AlertDrawerFooter({ className, ...props }: AlertDrawerFooterProps) {
  return (
    <DrawerFooter className={cn("flex-col-reverse", className)} {...props} />
  )
}

/** Accessible alert drawer title wired to `aria-labelledby`. */
function AlertDrawerTitle({
  className,
  id,
  render,
  ref,
  ...props
}: AlertDrawerTitleProps) {
  const {
    fallbackId,
    syncedId,
    ref: mergedRef,
  } = useSyncedRenderElementId<HTMLHeadingElement>({ render, id, ref })
  const effectiveRender = useSyncedFallbackRender(render, fallbackId, syncedId)
  const resolvedId = render === undefined ? id : syncedId
  const resolvedClassName =
    typeof className === "function" ? className({}) : className

  return (
    <DrawerTitle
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

/** Accessible alert drawer description wired to `aria-describedby`. */
function AlertDrawerDescription({
  className,
  id,
  render,
  ref,
  ...props
}: AlertDrawerDescriptionProps) {
  const {
    fallbackId,
    syncedId,
    ref: mergedRef,
  } = useSyncedRenderElementId<HTMLParagraphElement>({ render, id, ref })
  const effectiveRender = useSyncedFallbackRender(render, fallbackId, syncedId)
  const resolvedId = render === undefined ? id : syncedId
  const resolvedClassName =
    typeof className === "function" ? className({}) : className

  return (
    <DrawerDescription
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

/** Primary confirmation button tracked as focus fallback when Cancel is unavailable. */
function AlertDrawerAction({ ref, ...props }: AlertDrawerActionProps) {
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

  return <Button ref={mergedRef} data-alert-drawer-action="" {...props} />
}

/** Cancel/dismiss button receiving default WAI-ARIA `initialFocus` on keyboard and mouse open. */
function AlertDrawerCancel({
  variant = "outline",
  size = "default",
  className,
  ref,
  ...props
}: AlertDrawerCancelProps) {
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
      data-alert-drawer-cancel=""
      render={<Button variant={variant} size={size} />}
      {...props}
      {...cancelClassProps}
    />
  )
}

export {
  AlertDrawer,
  AlertDrawerAction,
  AlertDrawerCancel,
  AlertDrawerContent,
  AlertDrawerDescription,
  AlertDrawerFooter,
  AlertDrawerHeader,
  AlertDrawerTitle,
  AlertDrawerTrigger,
}
