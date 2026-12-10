"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
} from "react"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { useOverlayOutsideDismiss } from "@/hooks/use-overlay-outside-dismiss"
import {
  hasAccessibleDialogName,
  resolveEmptyStateClassName,
  type OverlaySheetSurfaceAdapter,
  type OverlaySheetSurfaceBodyProps,
  type OverlaySheetSurfaceCloseProps,
  type OverlaySheetSurfaceContentProps,
  type OverlaySheetSurfaceDescriptionProps,
  type OverlaySheetSurfaceFooterProps,
  type OverlaySheetSurfaceHeaderProps,
  type OverlaySheetSurfaceRootProps,
  type OverlaySheetSurfaceTitleProps,
  type OverlaySheetSurfaceTriggerProps,
  type OverlaySurfaceChangeEventDetails,
  type OverlaySurfacePrimitiveActions,
} from "@/lib/overlay-surface-contract"
import {
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useSyncedFallbackRender,
  useSyncedRenderElementId,
} from "@/lib/react-utils"
import { useResponsiveDefaultEdge } from "@/lib/responsive-config-context"
import { resolveSurfaceEdge } from "@/lib/responsive-engine"
import { isDevEnvironment } from "@/lib/runtime-primitives"

const SHEET_REDUCED_MOTION_CLASS =
  "motion-reduce:animate-none motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none motion-reduce:transition-none motion-reduce:duration-0"

// overflow-y-auto: unstructured Sheet shell fallback; horizontal padding is supplied by SHEET_UNSTRUCTURED_INNER_CLASS or caller innerClassName
const SHEET_INNER_BASE_CLASS =
  "flex min-h-0 flex-1 flex-col [&:not(:has([data-responsive-overlay-body]))]:overflow-y-auto [&:not(:has([data-responsive-overlay-body]))]:overscroll-contain"

const SHEET_UNSTRUCTURED_INNER_CLASS =
  "[:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame])))]:gap-4 [:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame],[data-slot=sheet-header],[data-slot=sheet-footer])))]:px-4 [:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame],[data-slot=sheet-header],[data-slot=sheet-footer])))]:pt-4 [:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame])):has([data-slot=sheet-header],[data-slot=sheet-footer])>*:not([data-slot=sheet-header],[data-slot=sheet-footer]))]:px-4 [:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame])):has([data-slot=sheet-header],[data-slot=sheet-footer])>*:first-child:not([data-slot=sheet-header],[data-slot=sheet-footer]))]:pt-4 [:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame],[data-slot=sheet-footer])))]:[--responsive-overlay-unstructured-pb:calc(1rem+var(--responsive-overlay-resolved-bottom-inset,0px))]"

const SHEET_CLOSE_BUTTON_CLASS =
  "absolute top-3 end-3 after:content-none after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-x-1/2 after:-translate-y-1/2 any-pointer-coarse:after:content-['']"

const SHEET_MODAL_RTL_CLOSE_FLIP_CLASS =
  "rtl:[&>:where([data-slot=sheet-close].right-2)]:right-auto rtl:[&>:where([data-slot=sheet-close].right-2)]:left-2 rtl:[&>:where([data-slot=sheet-close].right-3)]:right-auto rtl:[&>:where([data-slot=sheet-close].right-3)]:left-3 rtl:[&>:where([data-slot=sheet-close].right-4)]:right-auto rtl:[&>:where([data-slot=sheet-close].right-4)]:left-4"

const SHEET_FOOTER_CLOSE_BUTTON_CLASS =
  "any-pointer-coarse:min-h-11 any-pointer-coarse:min-w-11"

interface SheetSurfaceDismissContextValue {
  readonly open: boolean | undefined
  readonly modal: "trap-focus" | boolean
  readonly disablePointerDismissal: boolean
  readonly onOpenChange:
    | ((open: boolean, eventDetails: OverlaySurfaceChangeEventDetails) => void)
    | undefined
}

const SheetSurfaceDismissContext =
  createContext<SheetSurfaceDismissContextValue | null>(null)
const SheetSurfaceShowCloseContext = createContext<boolean>(true)

export type SheetSurfaceRootProps<Payload = unknown> =
  OverlaySheetSurfaceRootProps<Payload>
export type SheetSurfaceTriggerProps<Payload = unknown> =
  OverlaySheetSurfaceTriggerProps<Payload>
export type SheetSurfaceContentProps = OverlaySheetSurfaceContentProps
export type SheetSurfaceHeaderProps = OverlaySheetSurfaceHeaderProps
export type SheetSurfaceFooterProps = OverlaySheetSurfaceFooterProps
export type SheetSurfaceBodyProps = OverlaySheetSurfaceBodyProps
export type SheetSurfaceTitleProps = OverlaySheetSurfaceTitleProps
export type SheetSurfaceDescriptionProps = OverlaySheetSurfaceDescriptionProps
export type SheetSurfaceCloseProps = OverlaySheetSurfaceCloseProps

export function SheetSurfaceRoot<Payload = unknown>({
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
}: SheetSurfaceRootProps<Payload>) {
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
    onOpenChangeRef.current?.(
      nextOpen,
      eventDetails as OverlaySurfaceChangeEventDetails,
    )
  }, [])

  const handleOutsideDismiss = useCallback(
    (nextOpen: boolean, eventDetails: OverlaySurfaceChangeEventDetails) => {
      onOpenChangeRef.current?.(nextOpen, eventDetails)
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

  const dismissContextValue = useMemo<SheetSurfaceDismissContextValue>(
    () => ({
      open,
      modal,
      disablePointerDismissal: Boolean(disablePointerDismissal),
      onOpenChange: handleOutsideDismiss,
    }),
    [disablePointerDismissal, handleOutsideDismiss, modal, open],
  )

  return (
    <SheetSurfaceDismissContext value={dismissContextValue}>
      <Sheet
        open={open}
        defaultOpen={defaultOpen}
        modal={modal}
        disablePointerDismissal={disablePointerDismissal}
        onOpenChange={handleRootOpenChange}
        onOpenChangeComplete={onOpenChangeComplete}
        actionsRef={resolvedActionsRef}
        handle={handle as DialogPrimitive.Handle<Payload> | undefined}
        triggerId={triggerId}
        defaultTriggerId={defaultTriggerId}
      >
        {children}
      </Sheet>
    </SheetSurfaceDismissContext>
  )
}

export function SheetSurfaceTrigger<Payload = unknown>({
  edge,
  handle,
  ...props
}: SheetSurfaceTriggerProps<Payload>) {
  const defaultEdge = useResponsiveDefaultEdge()
  const resolvedEdge = resolveSurfaceEdge("sheet", edge, defaultEdge)

  return (
    <SheetTrigger
      handle={handle as DialogPrimitive.Handle<Payload> | undefined}
      data-surface="sheet"
      data-edge={resolvedEdge}
      {...(props as Omit<DialogPrimitive.Trigger.Props<Payload>, "handle">)}
    />
  )
}

/**
 * Isolated Sheet Surface shell wrapping unmodified stock `SheetContent`
 * exclusively (zero `Drawer`, `Dialog`, or `Popover` imports).
 *
 * Stamps `data-non-modal=""` whenever `modal !== true` so the surface
 * manifest's general-sibling `:has(~)` CSS hides stock `[data-slot="sheet-overlay"]`
 * without forking stock `Sheet`.
 */
export function SheetSurfaceContent({
  edge,
  className,
  innerClassName,
  innerDataSlot = "sheet-surface-inner",
  padUnstructured = false,
  modal: modalProp,
  showCloseButton = true,
  closeIcon,
  open: openProp,
  disablePointerDismissal: disablePointerDismissalProp,
  onOutsideDismissOpenChange,
  outsideDismissHandle,
  getDismissTriggerElement,
  warnMissingAccessibleName = true,
  componentName = "SheetSurface",
  ref,
  children,
  ...props
}: SheetSurfaceContentProps) {
  const dismissContext = use(SheetSurfaceDismissContext)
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
    <SheetContent
      ref={mergedRef}
      side={edge}
      showCloseButton={hasCustomCloseControl ? false : showCloseButton}
      data-surface="sheet"
      data-edge={edge}
      data-non-modal={resolvedModal !== true ? "" : undefined}
      className={cn(
        "max-h-dvh",
        SHEET_REDUCED_MOTION_CLASS,
        !hasCustomCloseControl && SHEET_MODAL_RTL_CLOSE_FLIP_CLASS,
        className,
      )}
      {...(props as Omit<DialogPrimitive.Popup.Props, "className">)}
    >
      <SheetSurfaceShowCloseContext value={showCloseButton}>
        <div
          data-slot={innerDataSlot}
          data-surface="sheet"
          data-edge={edge}
          className={cn(
            SHEET_INNER_BASE_CLASS,
            "[:where(&)]:gap-[inherit]",
            "[--responsive-overlay-default-bottom-inset:0px] data-[edge=left]:[--responsive-overlay-default-bottom-inset:env(safe-area-inset-bottom,0px)] data-[edge=right]:[--responsive-overlay-default-bottom-inset:env(safe-area-inset-bottom,0px)] data-[edge=bottom]:[--responsive-overlay-default-bottom-inset:env(safe-area-inset-bottom,0px)] [--responsive-overlay-resolved-bottom-inset:var(--responsive-overlay-bottom-inset,var(--responsive-overlay-default-bottom-inset,0px))] [:where(&)]:pb-(--responsive-overlay-unstructured-pb,var(--responsive-overlay-resolved-bottom-inset))",
            "[&:has([data-responsive-picker-frame])]:[--responsive-overlay-bottom-inset:0px]",
            padUnstructured && SHEET_UNSTRUCTURED_INNER_CLASS,
            innerClassName,
          )}
        >
          {children}
        </div>
      </SheetSurfaceShowCloseContext>
      {hasCustomCloseControl && showCloseButton ? (
        <SheetClose
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              className={SHEET_CLOSE_BUTTON_CLASS}
            />
          }
        >
          <span aria-hidden="true" className="contents">
            {closeIcon}
          </span>
          <span className="sr-only">Close</span>
        </SheetClose>
      ) : null}
    </SheetContent>
  )
}

export function SheetSurfaceBody({
  className,
  dataSlot = "sheet-surface-body",
  edge,
  ...props
}: SheetSurfaceBodyProps) {
  return (
    <div
      data-slot={dataSlot}
      data-responsive-overlay-body=""
      data-surface="sheet"
      data-edge={edge}
      className={cn(
        "min-h-0 flex-1 overflow-y-auto overscroll-contain -my-1 px-4 py-1 first:mt-0 first:pt-4 last:mb-0 last:pb-4",
        className,
      )}
      {...props}
    />
  )
}

export function SheetSurfaceHeader({
  edge,
  clearCloseButton,
  className,
  ...props
}: SheetSurfaceHeaderProps) {
  const defaultEdge = useResponsiveDefaultEdge()
  const resolvedEdge = resolveSurfaceEdge("sheet", edge, defaultEdge)
  const shellHasClose = use(SheetSurfaceShowCloseContext)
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
    <SheetHeader
      data-surface="sheet"
      data-edge={resolvedEdge}
      className={cn("shrink-0", hasClose && "pe-12", className)}
      {...props}
      data-has-close={hasClose ? "" : undefined}
    />
  )
}

export function SheetSurfaceFooter({
  edge,
  showCloseButton = false,
  className,
  children,
  ...props
}: SheetSurfaceFooterProps) {
  const defaultEdge = useResponsiveDefaultEdge()
  const resolvedEdge = resolveSurfaceEdge("sheet", edge, defaultEdge)

  return (
    <SheetFooter
      data-surface="sheet"
      data-edge={resolvedEdge}
      className={cn("shrink-0", className)}
      {...props}
    >
      {children}
      {showCloseButton ? (
        <SheetClose
          render={
            <Button
              variant="outline"
              className={SHEET_FOOTER_CLOSE_BUTTON_CLASS}
            />
          }
        >
          Close
        </SheetClose>
      ) : null}
    </SheetFooter>
  )
}

export function SheetSurfaceTitle({
  edge,
  className,
  id,
  render,
  ref,
  ...props
}: SheetSurfaceTitleProps) {
  const defaultEdge = useResponsiveDefaultEdge()
  const resolvedEdge = resolveSurfaceEdge("sheet", edge, defaultEdge)
  const {
    fallbackId,
    syncedId,
    ref: mergedRef,
  } = useSyncedRenderElementId<HTMLHeadingElement>({ render, id, ref })
  const effectiveRender = useSyncedFallbackRender(render, fallbackId, syncedId)
  const resolvedId = render === undefined ? id : syncedId
  const resolvedClassName = resolveEmptyStateClassName(className)

  return (
    <SheetTitle
      data-surface="sheet"
      data-edge={resolvedEdge}
      {...(props as DialogPrimitive.Title.Props)}
      {...(resolvedId !== undefined ? { id: resolvedId } : {})}
      {...(resolvedClassName !== undefined
        ? { className: resolvedClassName }
        : {})}
      render={effectiveRender as DialogPrimitive.Title.Props["render"]}
      ref={mergedRef}
    />
  )
}

export function SheetSurfaceDescription({
  edge,
  className,
  id,
  render,
  ref,
  ...props
}: SheetSurfaceDescriptionProps) {
  const defaultEdge = useResponsiveDefaultEdge()
  const resolvedEdge = resolveSurfaceEdge("sheet", edge, defaultEdge)
  const {
    fallbackId,
    syncedId,
    ref: mergedRef,
  } = useSyncedRenderElementId<HTMLParagraphElement>({ render, id, ref })
  const effectiveRender = useSyncedFallbackRender(render, fallbackId, syncedId)
  const resolvedId = render === undefined ? id : syncedId
  const resolvedClassName = resolveEmptyStateClassName(className)

  return (
    <SheetDescription
      data-surface="sheet"
      data-edge={resolvedEdge}
      {...(props as DialogPrimitive.Description.Props)}
      {...(resolvedId !== undefined ? { id: resolvedId } : {})}
      {...(resolvedClassName !== undefined
        ? { className: resolvedClassName }
        : {})}
      render={effectiveRender as DialogPrimitive.Description.Props["render"]}
      ref={mergedRef}
    />
  )
}

export function SheetSurfaceClose({ edge, ...props }: SheetSurfaceCloseProps) {
  const defaultEdge = useResponsiveDefaultEdge()
  const resolvedEdge = resolveSurfaceEdge("sheet", edge, defaultEdge)

  return (
    <SheetClose
      data-surface="sheet"
      data-edge={resolvedEdge}
      {...(props as DialogPrimitive.Close.Props)}
    />
  )
}

/**
 * Opt-in `sheetSurface` adapter passed to adaptive components
 * (`sheetSurface={sheetSurface}`) to unlock `"sheet"` / `"sheet-*"` and
 * `sheetProps` while keeping default imports literal `0 B` `sheet.tsx`.
 */
export const sheetSurface: OverlaySheetSurfaceAdapter = Object.freeze({
  kind: "sheet" as const,
  Root: SheetSurfaceRoot,
  Trigger: SheetSurfaceTrigger,
  Content: SheetSurfaceContent,
  Header: SheetSurfaceHeader,
  Footer: SheetSurfaceFooter,
  Body: SheetSurfaceBody,
  Title: SheetSurfaceTitle,
  Description: SheetSurfaceDescription,
  Close: SheetSurfaceClose,
})
