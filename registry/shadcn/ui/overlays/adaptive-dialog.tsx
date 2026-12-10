"use client"

import {
  createContext,
  use,
  useMemo,
  type ComponentProps,
  type ComponentType,
  type Context,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"

import { dialogSurface } from "@/components/ui/dialog-surface"
import {
  drawerSurface,
  type DrawerSurfaceContentProps,
} from "@/components/ui/drawer-surface"
import {
  getOverlayPrimitiveHandle,
  useAdaptiveOverlay,
  useAdaptiveOverlayTrigger,
  useOverlayDrawerSnapPoints,
  useSyncHandleSheetSurface,
  type UseAdaptiveOverlayResult,
  type UseAdaptiveOverlayTriggerOptions,
} from "@/hooks/use-adaptive-overlay"
import {
  resolveOverlayChildren,
  resolveOverlayShowCloseButton,
  type AdaptiveOverlaySurfaceHandleLike,
  type OverlayDrawerOptions,
  type OverlaySheetOptions,
  type OverlaySheetSurfaceAdapter,
  type OverlaySheetSurfaceContentProps,
  type OverlayShowCloseButton,
  type OverlaySurfaceChangeEventDetails,
  type OverlaySurfacePayloadRenderFn,
  type OverlaySurfaceRenderProp,
  type SheetSurfaceOptInProps,
} from "@/lib/overlay-surface-contract"
import { useMergedRefs } from "@/lib/react-utils"
import { useResponsiveDefaultEdge } from "@/lib/responsive-config-context"
import type {
  Breakpoint,
  EdgeDirection,
  OverlayModalMode,
  ResolvedSurfaceVariant,
  ResponsiveModalProp,
} from "@/lib/responsive-engine"

export type AdaptiveDialogSurface = "dialog" | "drawer" | "sheet"
export type AdaptiveDialogChangeEventDetails =
  | DialogPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
export type AdaptiveDialogDrawerProps = OverlayDrawerOptions
export type AdaptiveDialogSheetProps = OverlaySheetOptions
export type AdaptiveDialogHandleLike<Payload = unknown> =
  AdaptiveOverlaySurfaceHandleLike<Payload>

interface AdaptiveDialogBaseProps<Payload = unknown> {
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly modal?: ResponsiveModalProp<AdaptiveDialogSurface> | undefined
  readonly disablePointerDismissal?: boolean | undefined
  readonly onOpenChange?:
    | ((open: boolean, eventDetails: AdaptiveDialogChangeEventDetails) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<DialogPrimitive.Root.Actions | null> | undefined
  readonly handle?: AdaptiveDialogHandleLike<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  /** Options applied exclusively when resolved to the `"drawer"` **Surface**. */
  readonly drawerProps?: AdaptiveDialogDrawerProps | undefined
  readonly children?:
    ReactNode | OverlaySurfacePayloadRenderFn<Payload> | undefined
}

export type AdaptiveDialogProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> = AdaptiveDialogBaseProps<Payload> &
  SheetSurfaceOptInProps<
    "dialog",
    OverlaySheetSurfaceAdapter,
    AdaptiveDialogSheetProps,
    TBreakpoint
  >

export type AdaptiveDialogTriggerState = DialogPrimitive.Trigger.State

export interface AdaptiveDialogTriggerProps<Payload = unknown> extends Omit<
  DialogPrimitive.Trigger.Props<Payload>,
  "handle"
> {
  readonly handle?: AdaptiveDialogHandleLike<Payload> | undefined
  /** Optional opt-in Sheet adapter for detached triggers; usually inferred from `handle`. */
  readonly sheetSurface?: OverlaySheetSurfaceAdapter | undefined
}

export type AdaptiveDialogContentState = Pick<
  DialogPrimitive.Popup.State,
  "open" | "transitionStatus"
>

export interface AdaptiveDialogContentProps extends Omit<
  DialogPrimitive.Popup.Props,
  "className" | "render" | "style"
> {
  /** Corner close-button visibility per **Surface** (`true` on `"dialog"`/`"sheet"`, `false` on `"drawer"`). */
  readonly showCloseButton?:
    OverlayShowCloseButton<AdaptiveDialogSurface> | undefined
  /** Custom icon rendered inside the corner close button across all **Surfaces**. */
  readonly closeIcon?: ReactNode | undefined
  /** String-only CSS classes forwarded to unmodified host Content primitives (ADR-0002). */
  readonly className?: string | undefined
  /** CSS classes for the adapted **Drawer** and **Sheet** inner layout shell; ignored on `"dialog"`. */
  readonly innerClassName?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: AdaptiveDialogContentState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, AdaptiveDialogContentState>
    | undefined
}

export type AdaptiveDialogHeaderProps = ComponentProps<"div">
export type AdaptiveDialogBodyProps = ComponentProps<"div">
export interface AdaptiveDialogFooterProps extends ComponentProps<"div"> {
  /** Renders a built-in `"Close"` action button with `>= 44×44 px` coarse-pointer sizing. Defaults to `false`. */
  readonly showCloseButton?: boolean | undefined
}
export type AdaptiveDialogTitleProps = DialogPrimitive.Title.Props
export type AdaptiveDialogDescriptionProps = DialogPrimitive.Description.Props
export type AdaptiveDialogCloseProps = DialogPrimitive.Close.Props

export interface AdaptiveDialogSurfaceState {
  readonly resolved: ResolvedSurfaceVariant<AdaptiveDialogSurface>
  readonly surface: AdaptiveDialogSurface
  readonly edge: EdgeDirection | undefined
  readonly modal: OverlayModalMode
}

export interface AdaptiveDialogActionsContextValue {
  readonly setOpen: (open: boolean) => void
  readonly close: () => void
}

interface AdaptiveDialogRuntimeContextValue {
  readonly sheetSurface: OverlaySheetSurfaceAdapter | undefined
  readonly dialogDisablePointerDismissal: boolean
  readonly sheetDisablePointerDismissal: boolean
  readonly handle: AdaptiveDialogHandleLike<unknown> | undefined
  readonly getTriggerProps: UseAdaptiveOverlayResult<"dialog">["getTriggerProps"]
  readonly getContentProps: UseAdaptiveOverlayResult<"dialog">["getContentProps"]
  readonly getDismissTriggerElement: () => HTMLElement | null
  readonly onOutsideDismissOpenChange: (
    open: boolean,
    eventDetails: OverlaySurfaceChangeEventDetails,
  ) => void
}

type DialogPartKey =
  "Header" | "Body" | "Footer" | "Title" | "Description" | "Close"

const AdaptiveDialogSurfaceContext =
  createContext<AdaptiveDialogSurfaceState | null>(null)
const AdaptiveDialogOpenContext = createContext<boolean | null>(null)
const AdaptiveDialogActionsContext =
  createContext<AdaptiveDialogActionsContextValue | null>(null)
const AdaptiveDialogRuntimeContext =
  createContext<AdaptiveDialogRuntimeContextValue | null>(null)

function isAdaptiveDialogSurface(
  value: string | null | undefined,
): value is AdaptiveDialogSurface {
  return value === "dialog" || value === "drawer" || value === "sheet"
}

function useRequiredContext<T>(ctx: Context<T | null>, partName: string): T {
  const value = use(ctx)
  if (value === null) {
    throw new Error(`${partName} must be used within an AdaptiveDialog.`)
  }
  return value
}

function useAdaptiveDialogPart<K extends DialogPartKey>(
  partName: string,
  key: K,
) {
  const { surface, edge } = useRequiredContext(
    AdaptiveDialogSurfaceContext,
    partName,
  )
  const { sheetSurface } = useRequiredContext(
    AdaptiveDialogRuntimeContext,
    partName,
  )
  const activeSurface =
    surface === "dialog"
      ? dialogSurface
      : surface === "sheet" && sheetSurface !== undefined
        ? sheetSurface
        : drawerSurface
  const Part = activeSurface[key] as ComponentType<
    Parameters<(typeof drawerSurface)[K]>[0]
  >
  return { Part, edgeProp: surface === "dialog" ? {} : { edge } }
}

/** Reads the active Surface, Edge Direction, and modal policy inside `<AdaptiveDialog>`. */
export function useAdaptiveDialogSurface(): AdaptiveDialogSurfaceState {
  return useRequiredContext(
    AdaptiveDialogSurfaceContext,
    "useAdaptiveDialogSurface",
  )
}

/** Reads the live open state inside `<AdaptiveDialog>`. */
export function useAdaptiveDialogOpen(): boolean {
  return useRequiredContext(AdaptiveDialogOpenContext, "useAdaptiveDialogOpen")
}

/** Reads imperative open/close actions inside `<AdaptiveDialog>`. */
export function useAdaptiveDialogActions(): AdaptiveDialogActionsContextValue {
  return useRequiredContext(
    AdaptiveDialogActionsContext,
    "useAdaptiveDialogActions",
  )
}

export function AdaptiveDialog<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>({
  sheetSurface,
  disablePointerDismissal,
  drawerProps,
  sheetProps,
  children,
  ...overlayProps
}: AdaptiveDialogProps<Payload, TBreakpoint>) {
  const { handle, triggerId, defaultTriggerId } = overlayProps
  const defaultEdge = useResponsiveDefaultEdge()
  useSyncHandleSheetSurface(handle, sheetSurface)

  const overlay = useAdaptiveOverlay<"dialog", Payload, TBreakpoint>({
    ...overlayProps,
    nativeSurface: "dialog",
    allowSheet: sheetSurface !== undefined,
    defaultModal: true,
    componentName: "AdaptiveDialog",
  })

  const surface: AdaptiveDialogSurface =
    overlay.surface === "sheet" && sheetSurface !== undefined
      ? "sheet"
      : overlay.surface === "drawer"
        ? "drawer"
        : "dialog"
  const edge: EdgeDirection | undefined =
    surface === "dialog"
      ? undefined
      : (overlay.edge ??
        (surface === "drawer" ? defaultEdge.drawer : defaultEdge.sheet))

  const snapPointsProps = useOverlayDrawerSnapPoints(
    overlay.hasVerticalDrawer,
    surface,
    edge,
    drawerProps,
    "AdaptiveDialog",
  )

  const fallbackAdaptedDismissal =
    disablePointerDismissal ?? overlay.modal === false
  const drawerDismissal =
    drawerProps?.disablePointerDismissal ?? fallbackAdaptedDismissal
  const sheetDismissal =
    sheetProps?.disablePointerDismissal ?? fallbackAdaptedDismissal
  const dialogDismissal = Boolean(disablePointerDismissal)
  const resolvedTriggerId =
    triggerId !== undefined
      ? triggerId
      : handle !== undefined
        ? overlay.activeTriggerId
        : undefined

  const surfaceState = useMemo<AdaptiveDialogSurfaceState>(
    () => ({ resolved: overlay.resolved, surface, edge, modal: overlay.modal }),
    [edge, overlay.modal, overlay.resolved, surface],
  )
  const actionsValue = useMemo<AdaptiveDialogActionsContextValue>(
    () => ({ setOpen: overlay.setOpen, close: overlay.close }),
    [overlay.close, overlay.setOpen],
  )
  const runtimeValue = useMemo<AdaptiveDialogRuntimeContextValue>(
    () => ({
      sheetSurface,
      dialogDisablePointerDismissal: dialogDismissal,
      sheetDisablePointerDismissal: sheetDismissal,
      handle: handle as AdaptiveDialogHandleLike<unknown> | undefined,
      getTriggerProps:
        overlay.getTriggerProps as UseAdaptiveOverlayResult<"dialog">["getTriggerProps"],
      getContentProps: overlay.getContentProps,
      getDismissTriggerElement: overlay.getDismissTriggerElement,
      onOutsideDismissOpenChange: overlay.onOutsideDismissOpenChange,
    }),
    [
      dialogDismissal,
      handle,
      overlay.getContentProps,
      overlay.getDismissTriggerElement,
      overlay.getTriggerProps,
      overlay.onOutsideDismissOpenChange,
      sheetDismissal,
      sheetSurface,
    ],
  )

  const renderedChildren = resolveOverlayChildren(children, overlay.payload)
  const isSheet = surface === "sheet" && sheetSurface !== undefined
  const ModalRoot = (
    isSheet ? sheetSurface.Root : dialogSurface.Root
  ) as OverlaySheetSurfaceAdapter["Root"]

  const rootTree =
    surface === "drawer" ? (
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
    ) : (
      <ModalRoot
        {...overlay.root}
        triggerId={resolvedTriggerId}
        defaultTriggerId={defaultTriggerId}
        disablePointerDismissal={isSheet ? sheetDismissal : dialogDismissal}
        handle={getOverlayPrimitiveHandle(
          handle,
          isSheet ? "sheet" : "dialog",
          () => DialogPrimitive.createHandle<Payload>(),
        )}
      >
        {renderedChildren}
      </ModalRoot>
    )

  return (
    <AdaptiveDialogSurfaceContext value={surfaceState}>
      <AdaptiveDialogOpenContext value={overlay.open}>
        <AdaptiveDialogActionsContext value={actionsValue}>
          <AdaptiveDialogRuntimeContext value={runtimeValue}>
            {rootTree}
          </AdaptiveDialogRuntimeContext>
        </AdaptiveDialogActionsContext>
      </AdaptiveDialogOpenContext>
    </AdaptiveDialogSurfaceContext>
  )
}

export function AdaptiveDialogTrigger<Payload = unknown>({
  handle,
  sheetSurface: sheetSurfaceProp,
  id,
  payload,
  onClick,
  ref,
  ...props
}: AdaptiveDialogTriggerProps<Payload>) {
  const surfaceContext = use(AdaptiveDialogSurfaceContext)
  const runtimeContext = use(AdaptiveDialogRuntimeContext)
  const isDetached = handle !== undefined

  if (!isDetached && (surfaceContext === null || runtimeContext === null)) {
    throw new Error(
      "AdaptiveDialogTrigger must be used within an AdaptiveDialog or provided a handle prop.",
    )
  }

  const {
    surface,
    edge,
    resolvedSheetSurface,
    resolvedId,
    triggerRef,
    triggerOnClick,
  } = useAdaptiveOverlayTrigger<AdaptiveDialogSurface, Payload>({
    handle,
    id,
    payload,
    onClick: onClick as ComponentProps<"button">["onClick"],
    ref,
    nativeSurface: "dialog",
    isValidSurface: isAdaptiveDialogSurface,
    contextSurface: surfaceContext?.surface,
    contextEdge: surfaceContext?.edge,
    contextSheetSurface: runtimeContext?.sheetSurface,
    sheetSurface: sheetSurfaceProp,
    runtimeGetTriggerProps: runtimeContext?.getTriggerProps as
      | UseAdaptiveOverlayTriggerOptions<
          AdaptiveDialogSurface,
          Payload
        >["runtimeGetTriggerProps"]
      | undefined,
  })

  const SurfaceTrigger = (
    surface === "dialog"
      ? dialogSurface.Trigger
      : surface === "sheet" && resolvedSheetSurface
        ? resolvedSheetSurface.Trigger
        : drawerSurface.Trigger
  ) as ComponentType<
    Omit<AdaptiveDialogTriggerProps<Payload>, "handle" | "sheetSurface"> & {
      readonly edge?: EdgeDirection | undefined
      readonly handle?: unknown
    }
  >

  const primitiveHandle = getOverlayPrimitiveHandle(
    handle,
    surface,
    () =>
      surface === "drawer"
        ? DrawerPrimitive.createHandle<Payload>()
        : DialogPrimitive.createHandle<Payload>(),
    isDetached,
  )

  return (
    <SurfaceTrigger
      {...props}
      {...(surface === "dialog" ? {} : { edge })}
      ref={triggerRef}
      id={resolvedId}
      handle={primitiveHandle}
      payload={payload}
      onClick={triggerOnClick}
    />
  )
}

export function AdaptiveDialogContent({
  showCloseButton,
  closeIcon,
  finalFocus,
  className,
  innerClassName,
  render,
  ref,
  ...props
}: AdaptiveDialogContentProps) {
  const { surface, edge, modal } = useRequiredContext(
    AdaptiveDialogSurfaceContext,
    "AdaptiveDialogContent",
  )
  const open = useAdaptiveDialogOpen()
  const runtime = useRequiredContext(
    AdaptiveDialogRuntimeContext,
    "AdaptiveDialogContent",
  )

  const contentProps = runtime.getContentProps({ finalFocus })
  const sharedProps = {
    ref: useMergedRefs<HTMLDivElement>(
      contentProps.ref as Ref<HTMLDivElement>,
      ref,
    ),
    open,
    showCloseButton: resolveOverlayShowCloseButton(showCloseButton, surface),
    closeIcon,
    finalFocus: contentProps.finalFocus,
    "data-adaptive-swapped": contentProps["data-adaptive-swapped"],
    componentName: "AdaptiveDialog",
    className,
  }
  const modalDismissProps = {
    modal,
    onOutsideDismissOpenChange: runtime.onOutsideDismissOpenChange,
    outsideDismissHandle: runtime.handle,
    getDismissTriggerElement: runtime.getDismissTriggerElement,
  }
  const adaptedInnerProps = {
    innerDataSlot: "adaptive-dialog-inner",
    padUnstructured: true,
    innerClassName,
  }

  if (surface === "dialog") {
    return (
      <dialogSurface.Content
        {...props}
        {...sharedProps}
        {...modalDismissProps}
        disablePointerDismissal={runtime.dialogDisablePointerDismissal}
        render={
          render as ComponentProps<typeof dialogSurface.Content>["render"]
        }
      />
    )
  }

  if (surface === "sheet" && runtime.sheetSurface !== undefined) {
    return (
      <runtime.sheetSurface.Content
        {...(props as OverlaySheetSurfaceContentProps)}
        {...sharedProps}
        {...modalDismissProps}
        {...adaptedInnerProps}
        edge={edge ?? "right"}
        disablePointerDismissal={runtime.sheetDisablePointerDismissal}
        render={render as OverlaySurfaceRenderProp | undefined}
      />
    )
  }

  return (
    <drawerSurface.Content
      {...(props as DrawerSurfaceContentProps)}
      {...sharedProps}
      {...adaptedInnerProps}
      edge={edge ?? "bottom"}
      render={render as DrawerSurfaceContentProps["render"]}
    />
  )
}

export function AdaptiveDialogHeader(props: AdaptiveDialogHeaderProps) {
  const { Part, edgeProp } = useAdaptiveDialogPart(
    "AdaptiveDialogHeader",
    "Header",
  )
  return <Part {...edgeProp} {...props} />
}

export function AdaptiveDialogBody(props: AdaptiveDialogBodyProps) {
  const { Part, edgeProp } = useAdaptiveDialogPart("AdaptiveDialogBody", "Body")
  return <Part dataSlot="adaptive-dialog-body" {...edgeProp} {...props} />
}

export function AdaptiveDialogFooter({
  showCloseButton = false,
  ...props
}: AdaptiveDialogFooterProps) {
  const { Part, edgeProp } = useAdaptiveDialogPart(
    "AdaptiveDialogFooter",
    "Footer",
  )
  return <Part {...edgeProp} showCloseButton={showCloseButton} {...props} />
}

export function AdaptiveDialogTitle(props: AdaptiveDialogTitleProps) {
  const { Part, edgeProp } = useAdaptiveDialogPart(
    "AdaptiveDialogTitle",
    "Title",
  )
  return <Part {...edgeProp} {...props} />
}

export function AdaptiveDialogDescription(
  props: AdaptiveDialogDescriptionProps,
) {
  const { Part, edgeProp } = useAdaptiveDialogPart(
    "AdaptiveDialogDescription",
    "Description",
  )
  return <Part {...edgeProp} {...props} />
}

export function AdaptiveDialogClose(props: AdaptiveDialogCloseProps) {
  const { Part, edgeProp } = useAdaptiveDialogPart(
    "AdaptiveDialogClose",
    "Close",
  )
  return <Part {...edgeProp} {...props} />
}
