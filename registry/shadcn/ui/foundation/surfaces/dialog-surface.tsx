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
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { useOverlayOutsideDismiss } from "@/hooks/use-overlay-outside-dismiss"
import {
  hasAccessibleDialogName,
  resolveEmptyStateClassName,
  type OverlaySurfaceChangeEventDetails,
  type OverlaySurfacePrimitiveActions,
  type OverlaySurfaceTriggerHandleLike,
} from "@/lib/overlay-surface-contract"
import {
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useSyncedFallbackRender,
  useSyncedRenderElementId,
} from "@/lib/react-utils"
import type { OverlayModalMode } from "@/lib/responsive-engine"
import { isDevEnvironment } from "@/lib/runtime-primitives"

const DIALOG_REDUCED_MOTION_CLASS =
  "motion-reduce:animate-none motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none motion-reduce:transition-none motion-reduce:duration-0"

const DIALOG_RTL_CLOSE_FLIP_CLASS =
  "rtl:[&>:where([data-slot=dialog-close].right-2)]:right-auto rtl:[&>:where([data-slot=dialog-close].right-2)]:left-2 rtl:[&>:where([data-slot=dialog-close].right-4)]:right-auto rtl:[&>:where([data-slot=dialog-close].right-4)]:left-4"

// overflow-y-auto: unstructured DialogContent inherits p-4 horizontal padding from unmodified stock DialogContent
const DIALOG_UNSTRUCTURED_SCROLL_CLASS =
  "[:where(&:not(:has([data-responsive-overlay-body])))]:overflow-y-auto [:where(&:not(:has([data-responsive-overlay-body])))]:overscroll-contain"

const DIALOG_CLOSE_BUTTON_CLASS =
  "absolute top-2 end-2 after:content-none after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-x-1/2 after:-translate-y-1/2 any-pointer-coarse:after:content-['']"

const DIALOG_FOOTER_CLOSE_BUTTON_CLASS =
  "any-pointer-coarse:min-h-11 any-pointer-coarse:min-w-11"

interface DialogSurfaceDismissContextValue {
  readonly open: boolean | undefined
  readonly modal: OverlayModalMode
  readonly disablePointerDismissal: boolean
  readonly onOpenChange:
    | ((open: boolean, eventDetails: OverlaySurfaceChangeEventDetails) => void)
    | undefined
}

const DialogSurfaceDismissContext =
  createContext<DialogSurfaceDismissContextValue | null>(null)
const DialogSurfaceShowCloseContext = createContext<boolean>(true)

export interface DialogSurfaceRootProps<Payload = unknown> {
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly modal?: OverlayModalMode | undefined
  readonly disablePointerDismissal?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: DialogPrimitive.Root.ChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<OverlaySurfacePrimitiveActions | null> | undefined
  readonly handle?: DialogPrimitive.Handle<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly children?: ReactNode | undefined
}

export function DialogSurfaceRoot<Payload = unknown>({
  open,
  defaultOpen,
  modal = true,
  disablePointerDismissal = false,
  onOpenChange,
  onOpenChangeComplete,
  actionsRef,
  handle,
  triggerId,
  defaultTriggerId,
  children,
}: DialogSurfaceRootProps<Payload>) {
  const internalActionsRef = useRef<OverlaySurfacePrimitiveActions | null>(null)
  const resolvedActionsRef = actionsRef ?? internalActionsRef
  const suppressInternalCloseRef = useRef(false)
  const onOpenChangeRef = useRef(onOpenChange)
  useIsomorphicLayoutEffect(() => {
    onOpenChangeRef.current = onOpenChange
  })

  const handleRootOpenChange = useCallback<
    NonNullable<DialogPrimitive.Root.Props["onOpenChange"]>
  >((nextOpen, eventDetails) => {
    if (suppressInternalCloseRef.current) {
      return
    }
    onOpenChangeRef.current?.(nextOpen, eventDetails)
  }, [])

  const handleOutsideDismiss = useCallback(
    (nextOpen: boolean, eventDetails: OverlaySurfaceChangeEventDetails) => {
      onOpenChangeRef.current?.(
        nextOpen,
        eventDetails as DialogPrimitive.Root.ChangeEventDetails,
      )
      if (open === undefined && !nextOpen && !eventDetails.isCanceled) {
        suppressInternalCloseRef.current = true
        try {
          resolvedActionsRef.current?.close()
        } finally {
          suppressInternalCloseRef.current = false
        }
      }
    },
    [open, resolvedActionsRef],
  )

  const dismissContextValue = useMemo<DialogSurfaceDismissContextValue>(
    () => ({
      open,
      modal,
      disablePointerDismissal: Boolean(disablePointerDismissal),
      onOpenChange: handleOutsideDismiss,
    }),
    [disablePointerDismissal, handleOutsideDismiss, modal, open],
  )

  return (
    <DialogSurfaceDismissContext value={dismissContextValue}>
      <Dialog
        open={open}
        defaultOpen={defaultOpen}
        modal={modal}
        disablePointerDismissal={disablePointerDismissal}
        onOpenChange={handleRootOpenChange}
        onOpenChangeComplete={onOpenChangeComplete}
        actionsRef={resolvedActionsRef}
        handle={handle}
        triggerId={triggerId}
        defaultTriggerId={defaultTriggerId}
      >
        {children}
      </Dialog>
    </DialogSurfaceDismissContext>
  )
}

export interface DialogSurfaceTriggerProps<Payload = unknown> extends Omit<
  DialogPrimitive.Trigger.Props<Payload>,
  "handle"
> {
  readonly handle?: DialogPrimitive.Handle<Payload> | undefined
}

export function DialogSurfaceTrigger<Payload = unknown>({
  handle,
  ...props
}: DialogSurfaceTriggerProps<Payload>) {
  return <DialogTrigger handle={handle} data-surface="dialog" {...props} />
}

export interface DialogSurfaceContentProps extends Omit<
  DialogPrimitive.Popup.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly modal?: OverlayModalMode | undefined
  readonly showCloseButton?: boolean | undefined
  readonly closeIcon?: ReactNode | undefined
  readonly open?: boolean | undefined
  readonly disablePointerDismissal?: boolean | undefined
  readonly onOutsideDismissOpenChange?:
    | ((open: boolean, eventDetails: OverlaySurfaceChangeEventDetails) => void)
    | undefined
  readonly outsideDismissHandle?: OverlaySurfaceTriggerHandleLike | undefined
  readonly getDismissTriggerElement?: (() => HTMLElement | null) | undefined
  readonly warnMissingAccessibleName?: boolean | undefined
  readonly componentName?: string | undefined
}

/**
 * Isolated Dialog Surface shell wrapping unmodified stock `DialogContent`
 * exclusively (zero `Drawer`, `Sheet`, or `Popover` imports).
 */
export function DialogSurfaceContent({
  className,
  modal: modalProp,
  showCloseButton = true,
  closeIcon,
  open: openProp,
  disablePointerDismissal: disablePointerDismissalProp,
  onOutsideDismissOpenChange,
  outsideDismissHandle,
  getDismissTriggerElement,
  warnMissingAccessibleName = true,
  componentName = "DialogSurface",
  ref,
  children,
  ...props
}: DialogSurfaceContentProps) {
  const dismissContext = use(DialogSurfaceDismissContext)
  const popupRef = useRef<HTMLDivElement | null>(null)
  const mergedRef = useMergedRefs(popupRef, ref)
  const warnedMissingNameRef = useRef(false)
  const resolvedModal = modalProp ?? dismissContext?.modal ?? true
  const resolvedOpen = openProp ?? dismissContext?.open ?? true
  const resolvedDisablePointerDismissal =
    disablePointerDismissalProp ??
    dismissContext?.disablePointerDismissal ??
    false
  const hasCustomCloseControl = closeIcon !== undefined

  useEffect(() => {
    if (
      !isDevEnvironment() ||
      !resolvedOpen ||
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
  }, [componentName, resolvedOpen, warnMissingAccessibleName])

  useOverlayOutsideDismiss({
    open: resolvedOpen,
    modal: resolvedModal,
    popupRef,
    disablePointerDismissal: resolvedDisablePointerDismissal,
    onOpenChange: onOutsideDismissOpenChange ?? dismissContext?.onOpenChange,
    handle: outsideDismissHandle,
    getTriggerElement: getDismissTriggerElement,
  })

  return (
    <DialogContent
      ref={mergedRef}
      data-surface="dialog"
      data-non-modal={resolvedModal !== true ? "" : undefined}
      showCloseButton={hasCustomCloseControl ? false : showCloseButton}
      className={cn(
        "flex max-h-[calc(100dvh-2rem)] flex-col",
        DIALOG_REDUCED_MOTION_CLASS,
        DIALOG_UNSTRUCTURED_SCROLL_CLASS,
        !hasCustomCloseControl && DIALOG_RTL_CLOSE_FLIP_CLASS,
        className,
      )}
      {...props}
    >
      <DialogSurfaceShowCloseContext value={showCloseButton}>
        {children}
      </DialogSurfaceShowCloseContext>
      {hasCustomCloseControl && showCloseButton ? (
        <DialogClose
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              className={DIALOG_CLOSE_BUTTON_CLASS}
            />
          }
        >
          <span aria-hidden="true" className="contents">
            {closeIcon}
          </span>
          <span className="sr-only">Close</span>
        </DialogClose>
      ) : null}
    </DialogContent>
  )
}

export interface DialogSurfaceBodyProps extends ComponentProps<"div"> {
  readonly dataSlot?: string | undefined
}

export function DialogSurfaceBody({
  className,
  dataSlot = "dialog-surface-body",
  ...props
}: DialogSurfaceBodyProps) {
  return (
    <div
      data-slot={dataSlot}
      data-responsive-overlay-body=""
      data-surface="dialog"
      className={cn(
        "-mx-4 -my-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-1",
        className,
      )}
      {...props}
    />
  )
}

export interface DialogSurfaceHeaderProps extends ComponentProps<"div"> {
  readonly clearCloseButton?: boolean | undefined
}

export function DialogSurfaceHeader({
  clearCloseButton,
  className,
  ...props
}: DialogSurfaceHeaderProps) {
  const shellHasClose = use(DialogSurfaceShowCloseContext)
  const hasExplicitDataAttr = Object.hasOwn(props, "data-has-close")
  const explicitDataHasClose = (
    props as { readonly "data-has-close"?: unknown }
  )["data-has-close"]
  const hasClose =
    clearCloseButton !== undefined
      ? clearCloseButton
      : hasExplicitDataAttr
        ? explicitDataHasClose !== undefined &&
          explicitDataHasClose !== false &&
          explicitDataHasClose !== "false"
        : shellHasClose

  return (
    <DialogHeader
      data-surface="dialog"
      className={cn("shrink-0", hasClose && "pe-12", className)}
      {...props}
      data-has-close={hasClose ? "" : undefined}
    />
  )
}

export interface DialogSurfaceFooterProps extends ComponentProps<"div"> {
  readonly showCloseButton?: boolean | undefined
}

export function DialogSurfaceFooter({
  showCloseButton = false,
  className,
  children,
  ...props
}: DialogSurfaceFooterProps) {
  return (
    <DialogFooter
      data-surface="dialog"
      className={cn("shrink-0", className)}
      {...props}
    >
      {children}
      {showCloseButton ? (
        <DialogClose
          render={
            <Button
              variant="outline"
              className={DIALOG_FOOTER_CLOSE_BUTTON_CLASS}
            />
          }
        >
          Close
        </DialogClose>
      ) : null}
    </DialogFooter>
  )
}

export type DialogSurfaceTitleProps = DialogPrimitive.Title.Props

export function DialogSurfaceTitle({
  className,
  id,
  render,
  ref,
  ...props
}: DialogSurfaceTitleProps) {
  const {
    fallbackId,
    syncedId,
    ref: mergedRef,
  } = useSyncedRenderElementId<HTMLHeadingElement>({ render, id, ref })
  const effectiveRender = useSyncedFallbackRender(render, fallbackId, syncedId)
  const resolvedId = render === undefined ? id : syncedId
  const resolvedClassName = resolveEmptyStateClassName(className)

  return (
    <DialogTitle
      data-surface="dialog"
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

export type DialogSurfaceDescriptionProps = DialogPrimitive.Description.Props

export function DialogSurfaceDescription({
  className,
  id,
  render,
  ref,
  ...props
}: DialogSurfaceDescriptionProps) {
  const {
    fallbackId,
    syncedId,
    ref: mergedRef,
  } = useSyncedRenderElementId<HTMLParagraphElement>({ render, id, ref })
  const effectiveRender = useSyncedFallbackRender(render, fallbackId, syncedId)
  const resolvedId = render === undefined ? id : syncedId
  const resolvedClassName = resolveEmptyStateClassName(className)

  return (
    <DialogDescription
      data-surface="dialog"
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

export type DialogSurfaceCloseProps = DialogPrimitive.Close.Props

export function DialogSurfaceClose(props: DialogSurfaceCloseProps) {
  return <DialogClose data-surface="dialog" {...props} />
}

export const dialogSurface = Object.freeze({
  kind: "dialog" as const,
  Root: DialogSurfaceRoot,
  Trigger: DialogSurfaceTrigger,
  Content: DialogSurfaceContent,
  Header: DialogSurfaceHeader,
  Footer: DialogSurfaceFooter,
  Body: DialogSurfaceBody,
  Title: DialogSurfaceTitle,
  Description: DialogSurfaceDescription,
  Close: DialogSurfaceClose,
})
