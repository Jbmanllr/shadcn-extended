"use client"

import {
  useEffect,
  useRef,
  type ComponentProps,
  type ReactNode,
  type RefObject,
} from "react"
import { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  hasAccessibleDialogName,
  resolveEmptyStateClassName,
  type OverlaySurfacePrimitiveActions,
} from "@/lib/overlay-surface-contract"
import {
  useMergedRefs,
  useSyncedFallbackRender,
  useSyncedRenderElementId,
} from "@/lib/react-utils"
import type { OverlayModalMode } from "@/lib/responsive-engine"
import { isDevEnvironment } from "@/lib/runtime-primitives"

const POPOVER_REDUCED_MOTION_CLASS =
  "motion-reduce:animate-none motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none motion-reduce:transition-none motion-reduce:duration-0"

const POPOVER_FOOTER_CLOSE_BUTTON_CLASS =
  "any-pointer-coarse:min-h-11 any-pointer-coarse:min-w-11"

export type PopoverSurfacePositioningProps = Pick<
  PopoverPrimitive.Positioner.Props,
  "align" | "alignOffset" | "side" | "sideOffset"
>

export interface PopoverSurfaceRootProps<Payload = unknown> {
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly modal?: OverlayModalMode | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: PopoverPrimitive.Root.ChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<OverlaySurfacePrimitiveActions | null> | undefined
  readonly handle?: PopoverPrimitive.Handle<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly children?: ReactNode | undefined
}

export function PopoverSurfaceRoot<Payload = unknown>({
  open,
  defaultOpen,
  modal = false,
  onOpenChange,
  onOpenChangeComplete,
  actionsRef,
  handle,
  triggerId,
  defaultTriggerId,
  children,
}: PopoverSurfaceRootProps<Payload>) {
  return (
    <Popover
      open={open}
      defaultOpen={defaultOpen}
      modal={modal}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={onOpenChangeComplete}
      actionsRef={actionsRef}
      handle={handle}
      triggerId={triggerId}
      defaultTriggerId={defaultTriggerId}
    >
      {children}
    </Popover>
  )
}

export interface PopoverSurfaceTriggerProps<Payload = unknown> extends Omit<
  PopoverPrimitive.Trigger.Props<Payload>,
  "handle"
> {
  readonly handle?: PopoverPrimitive.Handle<Payload> | undefined
}

export function PopoverSurfaceTrigger<Payload = unknown>({
  handle,
  ...props
}: PopoverSurfaceTriggerProps<Payload>) {
  return <PopoverTrigger handle={handle} data-surface="popover" {...props} />
}

export interface PopoverSurfaceContentProps
  extends
    Omit<PopoverPrimitive.Popup.Props, "className">,
    PopoverSurfacePositioningProps {
  readonly className?: string | undefined
  readonly open?: boolean | undefined
  readonly modal?: OverlayModalMode | undefined
  readonly warnMissingAccessibleName?: boolean | undefined
  readonly componentName?: string | undefined
}

/**
 * Isolated Popover Surface shell wrapping unmodified stock `PopoverContent`
 * exclusively (zero `Drawer`, `Sheet`, or `Dialog` imports).
 */
export function PopoverSurfaceContent({
  align = "center",
  alignOffset = 0,
  side = "bottom",
  sideOffset = 4,
  className,
  open = true,
  modal = false,
  warnMissingAccessibleName = true,
  componentName = "PopoverSurface",
  ref,
  children,
  ...props
}: PopoverSurfaceContentProps) {
  const popupRef = useRef<HTMLDivElement | null>(null)
  const mergedRef = useMergedRefs(popupRef, ref)
  const warnedMissingNameRef = useRef(false)

  useEffect(() => {
    if (
      !isDevEnvironment() ||
      !open ||
      modal === false ||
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
        `[systheme] ${componentName}: Open modal popover popup is missing an accessible name. Render a Title component or provide \`aria-label\` / \`aria-labelledby\` on Content.`,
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
  }, [componentName, modal, open, warnMissingAccessibleName])

  return (
    <PopoverContent
      ref={mergedRef}
      align={align}
      alignOffset={alignOffset}
      side={side}
      sideOffset={sideOffset}
      data-surface="popover"
      className={cn(
        "max-h-(--available-height)",
        POPOVER_REDUCED_MOTION_CLASS,
        className,
      )}
      {...props}
    >
      {children}
    </PopoverContent>
  )
}

export interface PopoverSurfaceBodyProps extends ComponentProps<"div"> {
  readonly dataSlot?: string | undefined
}

export function PopoverSurfaceBody({
  className,
  dataSlot = "popover-surface-body",
  ...props
}: PopoverSurfaceBodyProps) {
  return (
    <div
      data-slot={dataSlot}
      data-responsive-overlay-body=""
      data-surface="popover"
      // overflow-y-auto: popover body sits inside stock PopoverContent padding
      className={cn(
        "min-h-0 flex-1 overflow-y-auto overscroll-contain",
        className,
      )}
      {...props}
    />
  )
}

export type PopoverSurfaceHeaderProps = ComponentProps<"div">

export function PopoverSurfaceHeader({
  className,
  ...props
}: PopoverSurfaceHeaderProps) {
  return (
    <PopoverHeader data-surface="popover" className={className} {...props} />
  )
}

export interface PopoverSurfaceFooterProps extends ComponentProps<"div"> {
  readonly showCloseButton?: boolean | undefined
}

export function PopoverSurfaceFooter({
  showCloseButton = false,
  className,
  children,
  ...props
}: PopoverSurfaceFooterProps) {
  return (
    <div
      data-slot="popover-footer"
      data-surface="popover"
      className={cn(
        "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end",
        className,
      )}
      {...props}
    >
      {children}
      {showCloseButton ? (
        <PopoverPrimitive.Close
          render={
            <Button
              variant="outline"
              className={POPOVER_FOOTER_CLOSE_BUTTON_CLASS}
            />
          }
        >
          Close
        </PopoverPrimitive.Close>
      ) : null}
    </div>
  )
}

export type PopoverSurfaceTitleProps = PopoverPrimitive.Title.Props

export function PopoverSurfaceTitle({
  className,
  id,
  render,
  ref,
  ...props
}: PopoverSurfaceTitleProps) {
  const {
    fallbackId,
    syncedId,
    ref: mergedRef,
  } = useSyncedRenderElementId<HTMLHeadingElement>({ render, id, ref })
  const effectiveRender = useSyncedFallbackRender(render, fallbackId, syncedId)
  const resolvedId = render === undefined ? id : syncedId
  const resolvedClassName = resolveEmptyStateClassName(className)

  return (
    <PopoverTitle
      data-surface="popover"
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

export type PopoverSurfaceDescriptionProps = PopoverPrimitive.Description.Props

export function PopoverSurfaceDescription({
  className,
  id,
  render,
  ref,
  ...props
}: PopoverSurfaceDescriptionProps) {
  const {
    fallbackId,
    syncedId,
    ref: mergedRef,
  } = useSyncedRenderElementId<HTMLParagraphElement>({ render, id, ref })
  const effectiveRender = useSyncedFallbackRender(render, fallbackId, syncedId)
  const resolvedId = render === undefined ? id : syncedId
  const resolvedClassName = resolveEmptyStateClassName(className)

  return (
    <PopoverDescription
      data-surface="popover"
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

export type PopoverSurfaceCloseProps = PopoverPrimitive.Close.Props

export function PopoverSurfaceClose(props: PopoverSurfaceCloseProps) {
  return <PopoverPrimitive.Close data-surface="popover" {...props} />
}

export const popoverSurface = Object.freeze({
  kind: "popover" as const,
  Root: PopoverSurfaceRoot,
  Trigger: PopoverSurfaceTrigger,
  Content: PopoverSurfaceContent,
  Header: PopoverSurfaceHeader,
  Footer: PopoverSurfaceFooter,
  Body: PopoverSurfaceBody,
  Title: PopoverSurfaceTitle,
  Description: PopoverSurfaceDescription,
  Close: PopoverSurfaceClose,
})
