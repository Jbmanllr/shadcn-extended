"use client"

import {
  createContext,
  use,
  useMemo,
  type ComponentProps,
  type CSSProperties,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { cn } from "cn"

import {
  drawerSurface,
  type DrawerSurfaceContentProps,
  type DrawerSurfaceTriggerProps,
} from "@/components/ui/drawer-surface"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  useAdaptiveOverlay,
  useOverlayDrawerSnapPoints,
  type UseAdaptiveOverlayResult,
} from "@/hooks/use-adaptive-overlay"
import {
  resolveEmptyStateClassName,
  resolveOverlayShowCloseButton,
  type OverlayDrawerOptions,
  type OverlaySheetOptions,
  type OverlaySheetSurfaceAdapter,
  type OverlaySheetSurfaceCloseProps,
  type OverlaySheetSurfaceContentProps,
  type OverlaySheetSurfaceDescriptionProps,
  type OverlaySheetSurfaceTitleProps,
  type OverlaySheetSurfaceTriggerProps,
  type OverlayShowCloseButton,
  type OverlaySurfaceChangeEventDetails,
  type OverlaySurfacePrimitiveActions,
  type OverlaySurfaceRenderProp,
  type SheetSurfaceOptInProps,
} from "@/lib/overlay-surface-contract"
import {
  useMergedRefs,
  useSyncedFallbackRender,
  useSyncedRenderElementId,
} from "@/lib/react-utils"
import type {
  Breakpoint,
  EdgeDirection,
  OverlayModalMode,
  ResolvedSurfaceVariant,
  ResponsiveModalProp,
} from "@/lib/responsive-engine"

const POPOVER_REDUCED_MOTION_CLASS =
  "motion-reduce:animate-none motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none motion-reduce:transition-none motion-reduce:duration-0"

const DEFAULT_MODAL: Readonly<
  Record<AdaptivePickerOverlaySurface, OverlayModalMode>
> = Object.freeze({ popover: false, drawer: true, sheet: true })

export type AdaptivePickerOverlaySurface = "popover" | "drawer" | "sheet"
export type AdaptivePickerOverlayChangeEventDetails =
  | PopoverPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails
export type AdaptivePickerOverlayActions = OverlaySurfacePrimitiveActions
export type AdaptivePickerOverlayDrawerProps = OverlayDrawerOptions
export type AdaptivePickerOverlaySheetProps = OverlaySheetOptions
export type AdaptivePickerOverlayPopupState = Pick<
  PopoverPrimitive.Popup.State,
  "open" | "transitionStatus"
>
export type AdaptivePickerOverlayPositioningProps = Pick<
  PopoverPrimitive.Positioner.Props,
  "align" | "alignOffset" | "side" | "sideOffset"
>

interface AdaptivePickerOverlayBaseProps {
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: AdaptivePickerOverlayChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<AdaptivePickerOverlayActions | null> | undefined
  readonly modal?: ResponsiveModalProp<AdaptivePickerOverlaySurface> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly drawerProps?: AdaptivePickerOverlayDrawerProps | undefined
  readonly children?: ReactNode | undefined
}

export type AdaptivePickerOverlayProps<
  TBreakpoint extends string = Breakpoint,
> = AdaptivePickerOverlayBaseProps &
  SheetSurfaceOptInProps<
    "popover",
    OverlaySheetSurfaceAdapter,
    AdaptivePickerOverlaySheetProps,
    TBreakpoint
  >

export type AdaptivePickerOverlayTriggerProps = Omit<
  PopoverPrimitive.Trigger.Props,
  "handle" | "payload"
>

export interface AdaptivePickerOverlayContentProps
  extends
    Omit<PopoverPrimitive.Popup.Props, "className" | "style" | "render">,
    AdaptivePickerOverlayPositioningProps {
  readonly showCloseButton?:
    OverlayShowCloseButton<"drawer" | "sheet"> | undefined
  readonly closeIcon?: ReactNode | undefined
  readonly className?: string | undefined
  readonly innerClassName?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: AdaptivePickerOverlayPopupState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, AdaptivePickerOverlayPopupState>
    | undefined
}

export type AdaptivePickerOverlayHeaderProps = ComponentProps<"div">
export type AdaptivePickerOverlayTitleProps = PopoverPrimitive.Title.Props
export type AdaptivePickerOverlayDescriptionProps =
  PopoverPrimitive.Description.Props
export type AdaptivePickerOverlayCloseProps = PopoverPrimitive.Close.Props

export interface AdaptivePickerOverlaySurfaceState {
  readonly resolved: ResolvedSurfaceVariant<AdaptivePickerOverlaySurface>
  readonly surface: AdaptivePickerOverlaySurface
  readonly edge: EdgeDirection | undefined
  readonly modal: OverlayModalMode
}

interface AdaptivePickerOverlayRuntimeContextValue {
  readonly open: boolean
  readonly sheetSurface: OverlaySheetSurfaceAdapter | undefined
  readonly sheetDisablePointerDismissal: boolean
  readonly getTriggerProps: UseAdaptiveOverlayResult<"popover">["getTriggerProps"]
  readonly getContentProps: UseAdaptiveOverlayResult<"popover">["getContentProps"]
  readonly getDismissTriggerElement: () => HTMLElement | null
  readonly onOutsideDismissOpenChange: (
    open: boolean,
    eventDetails: OverlaySurfaceChangeEventDetails,
  ) => void
}

const AdaptivePickerOverlaySurfaceContext =
  createContext<AdaptivePickerOverlaySurfaceState | null>(null)
const AdaptivePickerOverlayRuntimeContext =
  createContext<AdaptivePickerOverlayRuntimeContextValue | null>(null)

function usePickerOverlayContext(partName: string) {
  const surfaceContext = use(AdaptivePickerOverlaySurfaceContext)
  const runtimeContext = use(AdaptivePickerOverlayRuntimeContext)
  if (surfaceContext === null || runtimeContext === null) {
    throw new Error(`${partName} must be used within an AdaptivePickerOverlay.`)
  }
  return { ...surfaceContext, ...runtimeContext }
}

/** Reads the active Surface, Edge Direction, and modal policy inside `<AdaptivePickerOverlay>`. */
export function useAdaptivePickerOverlaySurface(): AdaptivePickerOverlaySurfaceState {
  const context = use(AdaptivePickerOverlaySurfaceContext)
  if (context === null) {
    throw new Error(
      "useAdaptivePickerOverlaySurface must be used within an AdaptivePickerOverlay.",
    )
  }
  return context
}

export function AdaptivePickerOverlay<TBreakpoint extends string = Breakpoint>({
  sheetSurface,
  drawerProps,
  sheetProps,
  triggerId,
  defaultTriggerId,
  children,
  ...overlayProps
}: AdaptivePickerOverlayProps<TBreakpoint>) {
  const overlay = useAdaptiveOverlay<"popover", unknown, TBreakpoint>({
    ...overlayProps,
    triggerId,
    defaultTriggerId,
    nativeSurface: "popover",
    allowSheet: sheetSurface !== undefined,
    defaultModal: DEFAULT_MODAL,
    componentName: "AdaptivePickerOverlay",
  })

  const surface: AdaptivePickerOverlaySurface =
    overlay.surface === "sheet" && sheetSurface === undefined
      ? "drawer"
      : overlay.surface
  const edge = surface === "popover" ? undefined : overlay.edge

  const snapPointsProps = useOverlayDrawerSnapPoints(
    overlay.hasVerticalDrawer,
    surface,
    edge,
    drawerProps,
    "AdaptivePickerOverlay",
  )

  const drawerDisablePointerDismissal =
    drawerProps?.disablePointerDismissal ?? overlay.modal === false
  const sheetDisablePointerDismissal =
    sheetProps?.disablePointerDismissal ?? overlay.modal === false

  const surfaceState = useMemo<AdaptivePickerOverlaySurfaceState>(
    () => ({ resolved: overlay.resolved, surface, edge, modal: overlay.modal }),
    [edge, overlay.modal, overlay.resolved, surface],
  )
  const runtimeValue = useMemo<AdaptivePickerOverlayRuntimeContextValue>(
    () => ({
      open: overlay.open,
      sheetSurface,
      sheetDisablePointerDismissal,
      getTriggerProps: overlay.getTriggerProps,
      getContentProps: overlay.getContentProps,
      getDismissTriggerElement: overlay.getDismissTriggerElement,
      onOutsideDismissOpenChange: overlay.onOutsideDismissOpenChange,
    }),
    [
      overlay.getContentProps,
      overlay.getDismissTriggerElement,
      overlay.getTriggerProps,
      overlay.onOutsideDismissOpenChange,
      overlay.open,
      sheetDisablePointerDismissal,
      sheetSurface,
    ],
  )

  const rootProps = overlay.root
  const sharedRootProps = {
    open: rootProps.open,
    modal: overlay.modal,
    onOpenChangeComplete: rootProps.onOpenChangeComplete,
    actionsRef: rootProps.actionsRef,
    triggerId,
    defaultTriggerId,
  }

  let rootTree: ReactNode
  if (surface === "popover") {
    rootTree = (
      <Popover
        {...sharedRootProps}
        onOpenChange={
          rootProps.onOpenChange as PopoverPrimitive.Root.Props["onOpenChange"]
        }
      >
        {children}
      </Popover>
    )
  } else if (surface === "sheet" && sheetSurface !== undefined) {
    rootTree = (
      <sheetSurface.Root
        {...sharedRootProps}
        disablePointerDismissal={sheetDisablePointerDismissal}
        onOpenChange={rootProps.onOpenChange}
      >
        {children}
      </sheetSurface.Root>
    )
  } else {
    rootTree = (
      <drawerSurface.Root
        {...sharedRootProps}
        {...snapPointsProps}
        edge={edge}
        swipeDirection={overlay.drawerSwipeDirection}
        showSwipeHandle={drawerProps?.showSwipeHandle}
        disablePointerDismissal={drawerDisablePointerDismissal}
        onOpenChange={
          rootProps.onOpenChange as DrawerPrimitive.Root.Props["onOpenChange"]
        }
      >
        {children}
      </drawerSurface.Root>
    )
  }

  return (
    <AdaptivePickerOverlaySurfaceContext value={surfaceState}>
      <AdaptivePickerOverlayRuntimeContext value={runtimeValue}>
        {rootTree}
      </AdaptivePickerOverlayRuntimeContext>
    </AdaptivePickerOverlaySurfaceContext>
  )
}

export function AdaptivePickerOverlayTrigger({
  id,
  openOnHover,
  delay,
  closeDelay,
  onClick,
  ref,
  ...props
}: AdaptivePickerOverlayTriggerProps) {
  const { surface, edge, sheetSurface, getTriggerProps } =
    usePickerOverlayContext("AdaptivePickerOverlayTrigger")

  const triggerProps = getTriggerProps({
    id,
    disabled: props.disabled,
    onClick: onClick as ((event: MouseEvent<HTMLElement>) => void) | undefined,
  })
  const mergedRef = useMergedRefs<HTMLButtonElement>(
    triggerProps.ref as Ref<HTMLButtonElement>,
    ref,
  )
  const commonProps = {
    ...(id !== undefined ? { id } : {}),
    ref: mergedRef,
    onClick: triggerProps.onClick as ComponentProps<"button">["onClick"],
  }

  if (surface === "popover") {
    return (
      <PopoverTrigger
        data-surface="popover"
        openOnHover={openOnHover}
        delay={delay}
        closeDelay={closeDelay}
        {...props}
        {...commonProps}
      />
    )
  }

  if (surface === "sheet" && sheetSurface !== undefined) {
    return (
      <sheetSurface.Trigger
        {...(props as OverlaySheetSurfaceTriggerProps)}
        edge={edge}
        {...commonProps}
      />
    )
  }

  return (
    <drawerSurface.Trigger
      {...(props as DrawerSurfaceTriggerProps)}
      edge={edge}
      {...commonProps}
    />
  )
}

export function AdaptivePickerOverlayContent({
  align = "center",
  alignOffset = 0,
  side = "bottom",
  sideOffset = 4,
  showCloseButton,
  closeIcon,
  finalFocus,
  className,
  innerClassName,
  style,
  render,
  ref,
  ...props
}: AdaptivePickerOverlayContentProps) {
  const {
    surface,
    edge,
    modal,
    open,
    sheetSurface,
    sheetDisablePointerDismissal,
    getContentProps,
    getDismissTriggerElement,
    onOutsideDismissOpenChange,
  } = usePickerOverlayContext("AdaptivePickerOverlayContent")

  const contentProps = getContentProps({ finalFocus })
  const mergedRef = useMergedRefs<HTMLDivElement>(
    contentProps.ref as Ref<HTMLDivElement>,
    ref,
  )

  if (surface === "popover") {
    return (
      <PopoverContent
        ref={mergedRef}
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        data-surface="popover"
        data-adaptive-swapped={contentProps["data-adaptive-swapped"]}
        finalFocus={contentProps.finalFocus}
        className={cn(
          "max-h-(--available-height)",
          POPOVER_REDUCED_MOTION_CLASS,
          className,
        )}
        style={style}
        render={render}
        {...props}
      />
    )
  }

  const adaptedProps = {
    ref: mergedRef,
    open,
    finalFocus: contentProps.finalFocus,
    "data-adaptive-swapped": contentProps["data-adaptive-swapped"],
    componentName: "AdaptivePickerOverlay",
    className,
    showCloseButton: resolveOverlayShowCloseButton(showCloseButton, surface),
    closeIcon,
    innerDataSlot: "adaptive-picker-overlay-inner",
    padUnstructured: true,
    innerClassName,
  }

  if (surface === "sheet" && sheetSurface !== undefined) {
    return (
      <sheetSurface.Content
        {...(props as OverlaySheetSurfaceContentProps)}
        {...adaptedProps}
        edge={edge ?? "right"}
        modal={modal}
        disablePointerDismissal={sheetDisablePointerDismissal}
        onOutsideDismissOpenChange={onOutsideDismissOpenChange}
        getDismissTriggerElement={getDismissTriggerElement}
        render={render as OverlaySurfaceRenderProp | undefined}
      />
    )
  }

  return (
    <drawerSurface.Content
      {...(props as DrawerSurfaceContentProps)}
      {...adaptedProps}
      edge={edge ?? "bottom"}
      style={style as DrawerSurfaceContentProps["style"]}
      render={render as DrawerSurfaceContentProps["render"]}
    />
  )
}

export function AdaptivePickerOverlayHeader(
  props: AdaptivePickerOverlayHeaderProps,
) {
  const { surface, edge, sheetSurface } = usePickerOverlayContext(
    "AdaptivePickerOverlayHeader",
  )
  if (surface === "popover") {
    return <PopoverHeader data-surface="popover" {...props} />
  }
  if (surface === "sheet" && sheetSurface !== undefined) {
    return <sheetSurface.Header edge={edge} {...props} />
  }
  return <drawerSurface.Header edge={edge} {...props} />
}

function PopoverSyncedTitle({
  className,
  id,
  render,
  ref,
  ...props
}: AdaptivePickerOverlayTitleProps) {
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

export function AdaptivePickerOverlayTitle(
  props: AdaptivePickerOverlayTitleProps,
) {
  const { surface, edge, sheetSurface } = usePickerOverlayContext(
    "AdaptivePickerOverlayTitle",
  )
  if (surface === "popover") {
    return <PopoverSyncedTitle {...props} />
  }
  if (surface === "sheet" && sheetSurface !== undefined) {
    return (
      <sheetSurface.Title
        edge={edge}
        {...(props as OverlaySheetSurfaceTitleProps)}
      />
    )
  }
  return <drawerSurface.Title edge={edge} {...props} />
}

function PopoverSyncedDescription({
  className,
  id,
  render,
  ref,
  ...props
}: AdaptivePickerOverlayDescriptionProps) {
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

export function AdaptivePickerOverlayDescription(
  props: AdaptivePickerOverlayDescriptionProps,
) {
  const { surface, edge, sheetSurface } = usePickerOverlayContext(
    "AdaptivePickerOverlayDescription",
  )
  if (surface === "popover") {
    return <PopoverSyncedDescription {...props} />
  }
  if (surface === "sheet" && sheetSurface !== undefined) {
    return (
      <sheetSurface.Description
        edge={edge}
        {...(props as OverlaySheetSurfaceDescriptionProps)}
      />
    )
  }
  return <drawerSurface.Description edge={edge} {...props} />
}

export function AdaptivePickerOverlayClose(
  props: AdaptivePickerOverlayCloseProps,
) {
  const { surface, edge, sheetSurface } = usePickerOverlayContext(
    "AdaptivePickerOverlayClose",
  )
  if (surface === "popover") {
    return (
      <PopoverPrimitive.Close
        data-slot="popover-close"
        data-surface="popover"
        {...props}
      />
    )
  }
  if (surface === "sheet" && sheetSurface !== undefined) {
    return (
      <sheetSurface.Close
        edge={edge}
        {...(props as OverlaySheetSurfaceCloseProps)}
      />
    )
  }
  return <drawerSurface.Close edge={edge} {...props} />
}
