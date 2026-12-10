"use client"

import {
  createContext,
  use,
  useMemo,
  type ComponentProps,
  type ComponentType,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"

import {
  drawerSurface,
  type DrawerSurfaceContentProps,
} from "@/components/ui/drawer-surface"
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  useAdaptiveOverlay,
  useAdaptiveOverlayTrigger,
  useOverlayDrawerSnapPoints,
  type UseAdaptiveOverlayResult,
  type UseAdaptiveOverlayTriggerOptions,
} from "@/hooks/use-adaptive-overlay"
import {
  getOverlayPrimitiveHandle,
  resolveOverlayChildren,
  resolveOverlayShowCloseButton,
  type AdaptiveOverlaySurfaceHandleLike,
  type OverlayDrawerOptions,
  type OverlaySheetOptions,
  type OverlaySheetSurfaceContentProps,
  type OverlayShowCloseButton,
  type OverlaySurfaceChangeEventDetails,
  type OverlaySurfacePayloadRenderFn,
  type OverlaySurfaceRenderProp,
} from "@/lib/overlay-surface-contract"
import { useMergedRefs } from "@/lib/react-utils"
import { useResponsiveDefaultEdge } from "@/lib/responsive-config-context"
import type {
  Breakpoint,
  EdgeDirection,
  OverlayModalMode,
  ResponsiveInput,
  ResponsiveModalProp,
} from "@/lib/responsive-engine"

export type AdaptiveSheetSurface = "sheet" | "drawer"
export type AdaptiveSheetChangeEventDetails =
  | DialogPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
export type AdaptiveSheetPopupState = Pick<
  DialogPrimitive.Popup.State,
  "open" | "transitionStatus"
>
export type AdaptiveSheetPopupRenderProp =
  ReactElement | ComponentRenderFn<HTMLProps, AdaptiveSheetPopupState>
export type AdaptiveSheetDrawerProps = OverlayDrawerOptions
export type AdaptiveSheetSheetProps = OverlaySheetOptions
export type AdaptiveSheetHandleLike<Payload = unknown> =
  AdaptiveOverlaySurfaceHandleLike<Payload>

export interface AdaptiveSheetProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> {
  readonly responsive?:
    ResponsiveInput<AdaptiveSheetSurface, TBreakpoint> | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((open: boolean, eventDetails: AdaptiveSheetChangeEventDetails) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<DialogPrimitive.Root.Actions | null> | undefined
  readonly modal?: ResponsiveModalProp<AdaptiveSheetSurface> | undefined
  readonly disablePointerDismissal?: boolean | undefined
  readonly handle?: AdaptiveSheetHandleLike<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  /** Options applied exclusively when resolved to the `"drawer"` **Surface**. */
  readonly drawerProps?: AdaptiveSheetDrawerProps | undefined
  /** Options applied exclusively when resolved to the `"sheet"` **Surface**. */
  readonly sheetProps?: AdaptiveSheetSheetProps | undefined
  readonly children?:
    ReactNode | OverlaySurfacePayloadRenderFn<Payload> | undefined
}

export interface AdaptiveSheetTriggerProps<Payload = unknown> extends Omit<
  DialogPrimitive.Trigger.Props<Payload>,
  "handle"
> {
  readonly handle?: AdaptiveSheetHandleLike<Payload> | undefined
}

export interface AdaptiveSheetContentProps extends Omit<
  DialogPrimitive.Popup.Props,
  "className" | "style" | "render"
> {
  /** Corner close-button visibility per **Surface** (`true` on `"sheet"`, `false` on `"drawer"`). */
  readonly showCloseButton?:
    OverlayShowCloseButton<AdaptiveSheetSurface> | undefined
  /** Custom icon rendered inside the corner close button on `"sheet"` and `"drawer"`. */
  readonly closeIcon?: ReactNode | undefined
  /** String-only CSS classes forwarded to unmodified host Content primitives (ADR-0002). */
  readonly className?: string | undefined
  /** CSS classes applied to the adapted inner layout shell (`[data-slot="adaptive-sheet-inner"]`). */
  readonly innerClassName?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: AdaptiveSheetPopupState) => CSSProperties | undefined)
    | undefined
  readonly render?: AdaptiveSheetPopupRenderProp | undefined
}

export type AdaptiveSheetHeaderProps = ComponentProps<"div">
export type AdaptiveSheetTitleProps = DialogPrimitive.Title.Props
export type AdaptiveSheetDescriptionProps = DialogPrimitive.Description.Props
export type AdaptiveSheetBodyProps = ComponentProps<"div">
export interface AdaptiveSheetFooterProps extends ComponentProps<"div"> {
  /** Renders a built-in `"Close"` action button with `>= 44×44 px` coarse-pointer sizing. Defaults to `false`. */
  readonly showCloseButton?: boolean | undefined
}
export type AdaptiveSheetCloseProps = DialogPrimitive.Close.Props

interface AdaptiveSheetContextValue {
  readonly surface: AdaptiveSheetSurface
  readonly edge: EdgeDirection
  readonly modal: OverlayModalMode
  readonly open: boolean
  readonly sheetDisablePointerDismissal: boolean
  readonly handle: AdaptiveSheetHandleLike<unknown> | undefined
  readonly getTriggerProps: UseAdaptiveOverlayResult<"sheet">["getTriggerProps"]
  readonly getContentProps: UseAdaptiveOverlayResult<"sheet">["getContentProps"]
  readonly getDismissTriggerElement: () => HTMLElement | null
  readonly onOutsideDismissOpenChange: (
    open: boolean,
    eventDetails: OverlaySurfaceChangeEventDetails,
  ) => void
}

type SheetPartKey =
  "Header" | "Title" | "Description" | "Body" | "Footer" | "Close"

const AdaptiveSheetContext = createContext<AdaptiveSheetContextValue | null>(
  null,
)

function isAdaptiveSheetSurface(
  value: string | null | undefined,
): value is AdaptiveSheetSurface {
  return value === "sheet" || value === "drawer"
}

function useAdaptiveSheetContext(partName: string): AdaptiveSheetContextValue {
  const context = use(AdaptiveSheetContext)
  if (context === null) {
    throw new Error(`${partName} must be used within an AdaptiveSheet.`)
  }
  return context
}

function useAdaptiveSheetPart<K extends SheetPartKey>(
  partName: string,
  key: K,
) {
  const { surface, edge } = useAdaptiveSheetContext(partName)
  const Part = (
    surface === "sheet" ? sheetSurface[key] : drawerSurface[key]
  ) as ComponentType<Parameters<(typeof drawerSurface)[K]>[0]>
  return { Part, edge }
}

export function AdaptiveSheet<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>({
  disablePointerDismissal,
  drawerProps,
  sheetProps,
  children,
  ...overlayProps
}: AdaptiveSheetProps<Payload, TBreakpoint>) {
  const { handle, triggerId, defaultTriggerId } = overlayProps
  const defaultEdge = useResponsiveDefaultEdge()

  const overlay = useAdaptiveOverlay<"sheet", Payload, TBreakpoint>({
    ...overlayProps,
    nativeSurface: "sheet",
    allowSheet: true,
    defaultModal: true,
    componentName: "AdaptiveSheet",
  })

  const surface: AdaptiveSheetSurface =
    overlay.surface === "drawer" ? "drawer" : "sheet"
  const edge: EdgeDirection =
    overlay.edge ??
    (surface === "drawer" ? defaultEdge.drawer : defaultEdge.sheet)

  const snapPointsProps = useOverlayDrawerSnapPoints(
    overlay.hasVerticalDrawer,
    surface,
    edge,
    drawerProps,
    "AdaptiveSheet",
  )

  const fallbackDismissal = disablePointerDismissal ?? overlay.modal === false
  const drawerDismissal =
    drawerProps?.disablePointerDismissal ?? fallbackDismissal
  const sheetDismissal =
    sheetProps?.disablePointerDismissal ?? fallbackDismissal
  const resolvedTriggerId =
    triggerId !== undefined
      ? triggerId
      : handle !== undefined
        ? overlay.activeTriggerId
        : undefined

  const contextValue = useMemo<AdaptiveSheetContextValue>(
    () => ({
      surface,
      edge,
      modal: overlay.modal,
      open: overlay.open,
      sheetDisablePointerDismissal: sheetDismissal,
      handle: handle as AdaptiveSheetHandleLike<unknown> | undefined,
      getTriggerProps:
        overlay.getTriggerProps as UseAdaptiveOverlayResult<"sheet">["getTriggerProps"],
      getContentProps: overlay.getContentProps,
      getDismissTriggerElement: overlay.getDismissTriggerElement,
      onOutsideDismissOpenChange: overlay.onOutsideDismissOpenChange,
    }),
    [
      edge,
      handle,
      overlay.getContentProps,
      overlay.getDismissTriggerElement,
      overlay.getTriggerProps,
      overlay.modal,
      overlay.onOutsideDismissOpenChange,
      overlay.open,
      sheetDismissal,
      surface,
    ],
  )

  const renderedChildren = resolveOverlayChildren(children, overlay.payload)

  return (
    <AdaptiveSheetContext value={contextValue}>
      {surface === "sheet" ? (
        <sheetSurface.Root
          {...overlay.root}
          triggerId={resolvedTriggerId}
          defaultTriggerId={defaultTriggerId}
          disablePointerDismissal={sheetDismissal}
          handle={getOverlayPrimitiveHandle(handle, "sheet", () =>
            DialogPrimitive.createHandle<Payload>(),
          )}
        >
          {renderedChildren}
        </sheetSurface.Root>
      ) : (
        <drawerSurface.Root
          {...overlay.root}
          {...snapPointsProps}
          triggerId={resolvedTriggerId}
          defaultTriggerId={defaultTriggerId}
          edge={edge}
          swipeDirection={overlay.drawerSwipeDirection}
          showSwipeHandle={drawerProps?.showSwipeHandle}
          disablePointerDismissal={drawerDismissal}
          onOpenChange={
            overlay.root
              .onOpenChange as DrawerPrimitive.Root.Props["onOpenChange"]
          }
          handle={getOverlayPrimitiveHandle(handle, "drawer", () =>
            DrawerPrimitive.createHandle<Payload>(),
          )}
        >
          {renderedChildren}
        </drawerSurface.Root>
      )}
    </AdaptiveSheetContext>
  )
}

export function AdaptiveSheetTrigger<Payload = unknown>({
  handle,
  payload,
  id,
  onClick,
  ref,
  ...props
}: AdaptiveSheetTriggerProps<Payload>) {
  const rootContext = use(AdaptiveSheetContext)
  const isDetached = handle !== undefined

  if (!isDetached && rootContext === null) {
    throw new Error(
      "AdaptiveSheetTrigger must be used within an AdaptiveSheet or provided a `handle`.",
    )
  }

  const { surface, edge, resolvedId, triggerRef, triggerOnClick } =
    useAdaptiveOverlayTrigger<AdaptiveSheetSurface, Payload>({
      handle,
      id,
      payload,
      onClick: onClick as ComponentProps<"button">["onClick"],
      ref,
      nativeSurface: "sheet",
      isValidSurface: isAdaptiveSheetSurface,
      contextSurface: rootContext?.surface,
      contextEdge: rootContext?.edge,
      runtimeGetTriggerProps: rootContext?.getTriggerProps as
        | UseAdaptiveOverlayTriggerOptions<
            AdaptiveSheetSurface,
            Payload
          >["runtimeGetTriggerProps"]
        | undefined,
    })

  const SurfaceTrigger = (
    surface === "sheet" ? sheetSurface.Trigger : drawerSurface.Trigger
  ) as ComponentType<
    Omit<AdaptiveSheetTriggerProps<Payload>, "handle"> & {
      readonly edge?: EdgeDirection | undefined
      readonly handle?: unknown
    }
  >

  const primitiveHandle = getOverlayPrimitiveHandle(
    handle,
    surface,
    () =>
      surface === "sheet"
        ? DialogPrimitive.createHandle<Payload>()
        : DrawerPrimitive.createHandle<Payload>(),
    isDetached,
  )

  return (
    <SurfaceTrigger
      {...props}
      edge={edge}
      id={resolvedId}
      ref={triggerRef}
      handle={primitiveHandle}
      payload={payload}
      onClick={triggerOnClick}
    />
  )
}

export function AdaptiveSheetContent({
  showCloseButton,
  closeIcon,
  className,
  innerClassName,
  finalFocus,
  render,
  ref,
  ...props
}: AdaptiveSheetContentProps) {
  const ctx = useAdaptiveSheetContext("AdaptiveSheetContent")
  const contentProps = ctx.getContentProps({ finalFocus })
  const sharedProps = {
    edge: ctx.edge,
    open: ctx.open,
    showCloseButton: resolveOverlayShowCloseButton(
      showCloseButton,
      ctx.surface,
    ),
    closeIcon,
    innerDataSlot: "adaptive-sheet-inner",
    padUnstructured: true,
    innerClassName,
    componentName: "AdaptiveSheet",
    className,
    ref: useMergedRefs<HTMLDivElement>(
      contentProps.ref as Ref<HTMLDivElement>,
      ref,
    ),
    finalFocus: contentProps.finalFocus,
    "data-adaptive-swapped": contentProps["data-adaptive-swapped"],
  }

  return ctx.surface === "sheet" ? (
    <sheetSurface.Content
      {...(props as OverlaySheetSurfaceContentProps)}
      {...sharedProps}
      modal={ctx.modal}
      disablePointerDismissal={ctx.sheetDisablePointerDismissal}
      onOutsideDismissOpenChange={ctx.onOutsideDismissOpenChange}
      outsideDismissHandle={ctx.handle}
      getDismissTriggerElement={ctx.getDismissTriggerElement}
      render={render as OverlaySurfaceRenderProp | undefined}
    />
  ) : (
    <drawerSurface.Content
      {...(props as DrawerSurfaceContentProps)}
      {...sharedProps}
      render={render as DrawerSurfaceContentProps["render"]}
    />
  )
}

export function AdaptiveSheetHeader(props: AdaptiveSheetHeaderProps) {
  const { Part, edge } = useAdaptiveSheetPart("AdaptiveSheetHeader", "Header")
  return <Part edge={edge} {...props} />
}

export function AdaptiveSheetTitle(props: AdaptiveSheetTitleProps) {
  const { Part, edge } = useAdaptiveSheetPart("AdaptiveSheetTitle", "Title")
  return <Part edge={edge} {...props} />
}

export function AdaptiveSheetDescription(props: AdaptiveSheetDescriptionProps) {
  const { Part, edge } = useAdaptiveSheetPart(
    "AdaptiveSheetDescription",
    "Description",
  )
  return <Part edge={edge} {...props} />
}

export function AdaptiveSheetBody(props: AdaptiveSheetBodyProps) {
  const { Part, edge } = useAdaptiveSheetPart("AdaptiveSheetBody", "Body")
  return <Part dataSlot="adaptive-sheet-body" edge={edge} {...props} />
}

export function AdaptiveSheetFooter({
  showCloseButton = false,
  ...props
}: AdaptiveSheetFooterProps) {
  const { Part, edge } = useAdaptiveSheetPart("AdaptiveSheetFooter", "Footer")
  return <Part edge={edge} showCloseButton={showCloseButton} {...props} />
}

export function AdaptiveSheetClose(props: AdaptiveSheetCloseProps) {
  const { Part, edge } = useAdaptiveSheetPart("AdaptiveSheetClose", "Close")
  return <Part edge={edge} {...props} />
}
