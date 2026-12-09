"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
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
  isVerticalEdge,
  resolveEmptyStateClassName,
  resolveOverlayFinalFocusTarget,
  type OverlayDrawerSnapPointsConfig,
  type OverlaySurfaceFinalFocus,
  type OverlaySurfacePrimitiveActions,
} from "@/lib/overlay-surface-contract"
import {
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useSyncedFallbackRender,
  useSyncedRenderElementId,
} from "@/lib/react-utils"
import { useResponsiveDefaultEdge } from "@/lib/responsive-config-context"
import {
  resolveSurfaceEdge,
  type DrawerSwipeDirection,
  type EdgeDirection,
  type OverlayModalMode,
} from "@/lib/responsive-engine"
import { isDevEnvironment } from "@/lib/runtime-primitives"

const DRAWER_REDUCED_MOTION_CLASS =
  "motion-reduce:animate-none motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none motion-reduce:transition-none motion-reduce:duration-0 motion-reduce:data-ending-style:duration-0"

// overflow-y-auto: unstructured Drawer shell fallback; horizontal padding is supplied by DRAWER_UNSTRUCTURED_INNER_CLASS or caller innerClassName
const DRAWER_INNER_BASE_CLASS =
  "flex min-h-0 flex-1 flex-col [&:not(:has([data-responsive-overlay-body]))]:overflow-y-auto [&:not(:has([data-responsive-overlay-body]))]:overscroll-contain"

const DRAWER_UNSTRUCTURED_INNER_CLASS =
  "[:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame])))]:gap-4 [:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame],[data-slot=drawer-header],[data-slot=drawer-footer])))]:px-4 [:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame],[data-slot=drawer-header],[data-slot=drawer-footer])))]:pt-4 [:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame])):has([data-slot=drawer-header],[data-slot=drawer-footer])>*:not([data-slot=drawer-header],[data-slot=drawer-footer]))]:px-4 [:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame])):has([data-slot=drawer-header],[data-slot=drawer-footer])>*:first-child:not([data-slot=drawer-header],[data-slot=drawer-footer]))]:pt-4 [:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame],[data-slot=drawer-footer])))]:[--responsive-overlay-unstructured-pb:calc(1rem+var(--responsive-overlay-resolved-bottom-inset,0px))]"

const DRAWER_CLOSE_BUTTON_CLASS =
  "absolute top-3 end-3 group-data-[swipe-direction=left]/drawer-popup:end-5 after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-x-1/2 after:-translate-y-1/2 after:content-['']"

const DRAWER_FOOTER_CLOSE_BUTTON_CLASS =
  "any-pointer-coarse:min-h-11 any-pointer-coarse:min-w-11"

const DRAWER_DEFAULT_CLOSE_ICON = (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </svg>
)

const DrawerSurfaceShowCloseContext = createContext<boolean>(false)

export interface DrawerSurfaceRootProps<
  Payload = unknown,
> extends OverlayDrawerSnapPointsConfig {
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly edge?: EdgeDirection | undefined
  readonly modal?: OverlayModalMode | undefined
  readonly swipeDirection?: DrawerSwipeDirection | undefined
  readonly showSwipeHandle?: boolean | undefined
  readonly disablePointerDismissal?: boolean | undefined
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

export function DrawerSurfaceRoot<Payload = unknown>({
  open,
  defaultOpen,
  edge,
  modal,
  swipeDirection,
  showSwipeHandle,
  disablePointerDismissal,
  onOpenChange,
  onOpenChangeComplete,
  actionsRef,
  handle,
  triggerId,
  defaultTriggerId,
  snapPoints,
  snapPoint,
  defaultSnapPoint,
  onSnapPointChange,
  snapToSequentialPoints,
  children,
}: DrawerSurfaceRootProps<Payload>) {
  const defaultEdge = useResponsiveDefaultEdge()
  const resolvedEdge = resolveSurfaceEdge("drawer", edge, defaultEdge)
  const resolvedSwipeDirection =
    swipeDirection ?? edgeToDrawerSwipeDirection(resolvedEdge)

  return (
    <Drawer
      open={open}
      defaultOpen={defaultOpen}
      modal={modal}
      swipeDirection={resolvedSwipeDirection}
      showSwipeHandle={showSwipeHandle}
      disablePointerDismissal={disablePointerDismissal}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={onOpenChangeComplete}
      actionsRef={actionsRef}
      handle={handle}
      triggerId={triggerId}
      defaultTriggerId={defaultTriggerId}
      snapPoints={snapPoints}
      snapPoint={snapPoint}
      defaultSnapPoint={defaultSnapPoint}
      onSnapPointChange={onSnapPointChange}
      snapToSequentialPoints={snapToSequentialPoints}
    >
      {children}
    </Drawer>
  )
}

export interface DrawerSurfaceTriggerProps<Payload = unknown> extends Omit<
  DrawerPrimitive.Trigger.Props<Payload>,
  "handle"
> {
  readonly edge?: EdgeDirection | undefined
  readonly handle?: DrawerPrimitive.Handle<Payload> | undefined
}

export function DrawerSurfaceTrigger<Payload = unknown>({
  edge,
  handle,
  ...props
}: DrawerSurfaceTriggerProps<Payload>) {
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

export interface DrawerSurfaceCloseButtonProps extends Omit<
  ComponentProps<typeof Button>,
  "children" | "className"
> {
  readonly closeIcon?: ReactNode | undefined
  readonly className?: string | undefined
  readonly children?: ReactNode | undefined
}

export function DrawerSurfaceCloseButton({
  closeIcon,
  className,
  variant = "ghost",
  size = "icon-sm",
  render,
  children,
  ...props
}: DrawerSurfaceCloseButtonProps) {
  const content = children ?? (
    <>
      {closeIcon !== undefined ? (
        <span aria-hidden="true" className="contents">
          {closeIcon}
        </span>
      ) : (
        DRAWER_DEFAULT_CLOSE_ICON
      )}
      <span className="sr-only">Close</span>
    </>
  )
  return (
    <DrawerClose
      render={
        <Button
          variant={variant}
          size={size}
          className={cn(DRAWER_CLOSE_BUTTON_CLASS, className)}
          render={render}
          {...props}
        />
      }
    >
      {content}
    </DrawerClose>
  )
}

export interface DrawerSurfaceContentProps extends Omit<
  DrawerPrimitive.Popup.Props,
  "className"
> {
  readonly edge: EdgeDirection
  readonly className?: string | undefined
  readonly innerClassName?: string | undefined
  readonly innerDataSlot?: string | undefined
  readonly padUnstructured?: boolean | undefined
  readonly showCloseButton?: boolean | undefined
  readonly closeIcon?: ReactNode | undefined
  readonly open?: boolean | undefined
  readonly warnMissingAccessibleName?: boolean | undefined
  readonly componentName?: string | undefined
}

/**
 * Isolated Drawer Surface shell wrapping unmodified stock `DrawerContent`
 * unconditionally inside `<Drawer.VirtualKeyboardProvider>` across all four
 * Edge Directions with zero `Sheet` or `Dialog` imports.
 */
export function DrawerSurfaceContent({
  edge,
  showCloseButton = false,
  closeIcon,
  className,
  innerClassName,
  innerDataSlot = "drawer-surface-inner",
  padUnstructured = false,
  open = true,
  warnMissingAccessibleName = true,
  componentName = "DrawerSurface",
  ref,
  children,
  ...props
}: DrawerSurfaceContentProps) {
  const popupRef = useRef<HTMLDivElement | null>(null)
  const mergedRef = useMergedRefs(popupRef, ref)
  const warnedMissingNameRef = useRef(false)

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
        className={cn(
          DRAWER_REDUCED_MOTION_CLASS,
          "[&>[data-slot=drawer-swipe-handle]]:after:bg-muted-foreground/25",
          "data-[edge=bottom]:data-snap-points:pb-[max(0px,calc(var(--drawer-snap-point-offset,0px)+var(--drawer-swipe-movement-y,0px)))]",
          "data-[edge=top]:data-snap-points:pt-[max(0px,calc(-1*var(--drawer-snap-point-offset,0px)-var(--drawer-swipe-movement-y,0px)))]",
          className,
        )}
        {...props}
      >
        <DrawerSurfaceShowCloseContext value={showCloseButton}>
          <div
            data-slot={innerDataSlot}
            data-surface="drawer"
            data-edge={edge}
            className={cn(
              DRAWER_INNER_BASE_CLASS,
              "[--responsive-overlay-default-bottom-inset:0px] data-[edge=left]:[--responsive-overlay-default-bottom-inset:env(safe-area-inset-bottom,0px)] data-[edge=right]:[--responsive-overlay-default-bottom-inset:env(safe-area-inset-bottom,0px)] data-[edge=bottom]:[--responsive-overlay-default-bottom-inset:max(env(safe-area-inset-bottom,0px),var(--drawer-keyboard-inset,0px))] [--responsive-overlay-resolved-bottom-inset:var(--responsive-overlay-bottom-inset,var(--responsive-overlay-default-bottom-inset,0px))] [:where(&)]:pb-(--responsive-overlay-unstructured-pb,var(--responsive-overlay-resolved-bottom-inset))",
              "[&:has([data-responsive-picker-frame])]:[--responsive-overlay-bottom-inset:0px]",
              padUnstructured && DRAWER_UNSTRUCTURED_INNER_CLASS,
              innerClassName,
            )}
          >
            {children}
          </div>
        </DrawerSurfaceShowCloseContext>
        {showCloseButton ? (
          <DrawerSurfaceCloseButton closeIcon={closeIcon} />
        ) : null}
      </DrawerContent>
    </DrawerPrimitive.VirtualKeyboardProvider>
  )
}

export interface DrawerSurfaceBodyProps extends ComponentProps<"div"> {
  readonly dataSlot?: string | undefined
  readonly edge?: EdgeDirection | undefined
}

export function DrawerSurfaceBody({
  className,
  dataSlot = "drawer-surface-body",
  edge,
  ...props
}: DrawerSurfaceBodyProps) {
  return (
    <div
      data-slot={dataSlot}
      data-responsive-overlay-body=""
      data-surface="drawer"
      data-edge={edge}
      className={cn(
        "min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4",
        className,
      )}
      {...props}
    />
  )
}

export interface DrawerSurfaceHeaderProps extends ComponentProps<"div"> {
  readonly edge?: EdgeDirection | undefined
  readonly clearCloseButton?: boolean | undefined
}

export function DrawerSurfaceHeader({
  edge,
  clearCloseButton,
  className,
  ...props
}: DrawerSurfaceHeaderProps) {
  const defaultEdge = useResponsiveDefaultEdge()
  const resolvedEdge = resolveSurfaceEdge("drawer", edge, defaultEdge)
  const shellHasClose = use(DrawerSurfaceShowCloseContext)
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
  const closeClearanceClass = !hasClose
    ? undefined
    : isVerticalEdge(resolvedEdge)
      ? "px-12"
      : resolvedEdge === "left"
        ? "pe-14"
        : "pe-12"

  return (
    <DrawerHeader
      data-surface="drawer"
      data-edge={resolvedEdge}
      className={cn("md:text-start", closeClearanceClass, className)}
      {...props}
      data-has-close={hasClose ? "" : undefined}
    />
  )
}

export interface DrawerSurfaceFooterProps extends ComponentProps<"div"> {
  readonly edge?: EdgeDirection | undefined
  readonly showCloseButton?: boolean | undefined
}

export function DrawerSurfaceFooter({
  edge,
  showCloseButton = false,
  className,
  children,
  ...props
}: DrawerSurfaceFooterProps) {
  const defaultEdge = useResponsiveDefaultEdge()
  const resolvedEdge = resolveSurfaceEdge("drawer", edge, defaultEdge)

  return (
    <DrawerFooter
      data-surface="drawer"
      data-edge={resolvedEdge}
      className={className}
      {...props}
    >
      {children}
      {showCloseButton ? (
        <DrawerClose
          render={
            <Button
              variant="outline"
              className={DRAWER_FOOTER_CLOSE_BUTTON_CLASS}
            />
          }
        >
          Close
        </DrawerClose>
      ) : null}
    </DrawerFooter>
  )
}

export interface DrawerSurfaceTitleProps extends DrawerPrimitive.Title.Props {
  readonly edge?: EdgeDirection | undefined
}

export function DrawerSurfaceTitle({
  edge,
  className,
  id,
  render,
  ref,
  ...props
}: DrawerSurfaceTitleProps) {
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

export interface DrawerSurfaceDescriptionProps
  extends DrawerPrimitive.Description.Props {
  readonly edge?: EdgeDirection | undefined
}

export function DrawerSurfaceDescription({
  edge,
  className,
  id,
  render,
  ref,
  ...props
}: DrawerSurfaceDescriptionProps) {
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

export interface DrawerSurfaceCloseProps extends DrawerPrimitive.Close.Props {
  readonly edge?: EdgeDirection | undefined
}

export function DrawerSurfaceClose({
  edge,
  ...props
}: DrawerSurfaceCloseProps) {
  const defaultEdge = useResponsiveDefaultEdge()
  const resolvedEdge = resolveSurfaceEdge("drawer", edge, defaultEdge)

  return (
    <DrawerClose data-surface="drawer" data-edge={resolvedEdge} {...props} />
  )
}

export interface UseNestedDrawerFinalFocusOptions {
  readonly parentOpen: boolean
  readonly getTriggerElement: () => HTMLElement | null
  readonly closingAllRef?: RefObject<boolean> | undefined
  readonly userFinalFocus?: OverlaySurfaceFinalFocus | undefined
}

/**
 * Nested Drawer `finalFocus` resolver housed in `drawer-surface` (Spike 1
 * Constraint #2) so nested Drawer submenus stay literal `0 B`
 * `responsive-drilldown.tsx`. Suppresses focus (`false`) when closing the
 * entire stack or parent is closed; otherwise restores focus to the connected
 * nested trigger.
 */
export function useNestedDrawerFinalFocus({
  parentOpen,
  getTriggerElement,
  closingAllRef,
  userFinalFocus,
}: UseNestedDrawerFinalFocusOptions): OverlaySurfaceFinalFocus {
  const parentOpenRef = useRef(parentOpen)
  const getTriggerElementRef = useRef(getTriggerElement)
  const closingAllHolderRef = useRef(closingAllRef)

  useIsomorphicLayoutEffect(() => {
    parentOpenRef.current = parentOpen
    getTriggerElementRef.current = getTriggerElement
    closingAllHolderRef.current = closingAllRef
  }, [closingAllRef, getTriggerElement, parentOpen])

  const defaultFinalFocus = useCallback<
    Exclude<
      OverlaySurfaceFinalFocus,
      boolean | RefObject<HTMLElement | null> | undefined
    >
  >((interactionType) => {
    if (closingAllHolderRef.current?.current || !parentOpenRef.current) {
      return false
    }
    return resolveOverlayFinalFocusTarget(
      true,
      getTriggerElementRef.current(),
      interactionType,
    )
  }, [])

  return userFinalFocus !== undefined ? userFinalFocus : defaultFinalFocus
}

export const drawerSurface = Object.freeze({
  kind: "drawer" as const,
  Root: DrawerSurfaceRoot,
  Trigger: DrawerSurfaceTrigger,
  Content: DrawerSurfaceContent,
  Header: DrawerSurfaceHeader,
  Footer: DrawerSurfaceFooter,
  Body: DrawerSurfaceBody,
  Title: DrawerSurfaceTitle,
  Description: DrawerSurfaceDescription,
  Close: DrawerSurfaceClose,
})
