"use client"

import {
  createContext,
  use,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type ComponentType,
  type CSSProperties,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  drawerSurface,
  type DrawerSurfaceContentProps,
} from "@/components/ui/drawer-surface"
import { popoverSurface } from "@/components/ui/popover-surface"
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
  type OverlaySurfacePrimitiveActions,
  type OverlaySurfaceRenderProp,
  type SheetSurfaceOptInProps,
} from "@/lib/overlay-surface-contract"
import {
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useSlotRegistrationStore,
  type SlotRegistrationStore,
} from "@/lib/react-utils"
import {
  isDevEnvironment,
  type Breakpoint,
  type EdgeDirection,
  type OverlayModalMode,
  type ResolvedSurfaceVariant,
  type ResponsiveModalProp,
} from "@/lib/responsive-engine"
import { subscribeNoop } from "@/lib/runtime-primitives"

export type AdaptivePopoverSurface = "popover" | "drawer" | "sheet"
export type AdaptivePopoverChangeEventDetails =
  | PopoverPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails
export type AdaptivePopoverActions = OverlaySurfacePrimitiveActions
export type AdaptivePopoverDrawerProps = OverlayDrawerOptions
export type AdaptivePopoverSheetProps = OverlaySheetOptions
export type AdaptivePopoverPopupState = Pick<
  PopoverPrimitive.Popup.State,
  "open" | "transitionStatus"
>
export type AdaptivePopoverTriggerState = PopoverPrimitive.Trigger.State

/** Anchoring/positioning props applied exclusively on the `"popover"` **Native Surface**. */
export type AdaptivePopoverPositioningProps = Pick<
  PopoverPrimitive.Positioner.Props,
  "align" | "alignOffset" | "side" | "sideOffset"
>

export type AdaptivePopoverHandleLike<Payload = unknown> =
  AdaptiveOverlaySurfaceHandleLike<Payload>

interface AdaptivePopoverBaseProps<Payload = unknown> {
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((open: boolean, eventDetails: AdaptivePopoverChangeEventDetails) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?: RefObject<AdaptivePopoverActions | null> | undefined
  /** Modal behavior per **Surface**. Defaults to `{ popover: false, drawer: true, sheet: true }`. */
  readonly modal?: ResponsiveModalProp<AdaptivePopoverSurface> | undefined
  readonly handle?: AdaptivePopoverHandleLike<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  /** Options applied exclusively when resolved to the `"drawer"` **Surface**. */
  readonly drawerProps?: AdaptivePopoverDrawerProps | undefined
  readonly children?:
    ReactNode | OverlaySurfacePayloadRenderFn<Payload> | undefined
}

export type AdaptivePopoverProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> = AdaptivePopoverBaseProps<Payload> &
  SheetSurfaceOptInProps<
    "popover",
    OverlaySheetSurfaceAdapter,
    AdaptivePopoverSheetProps,
    TBreakpoint
  >

/**
 * Props for `AdaptivePopoverTrigger`. Hover-open props (`openOnHover`,
 * `delay`, `closeDelay`) apply exclusively on the `"popover"` **Native Surface**.
 */
export interface AdaptivePopoverTriggerProps<Payload = unknown> extends Omit<
  PopoverPrimitive.Trigger.Props<Payload>,
  "handle"
> {
  readonly handle?: AdaptivePopoverHandleLike<Payload> | undefined
  readonly sheetSurface?: OverlaySheetSurfaceAdapter | undefined
}

export interface AdaptivePopoverContentProps
  extends
    Omit<PopoverPrimitive.Popup.Props, "className" | "style" | "render">,
    AdaptivePopoverPositioningProps {
  /** Corner close-button visibility on adapted `"drawer"`/`"sheet"` **Surfaces** (`true` on `"sheet"`, `false` on `"drawer"`). */
  readonly showCloseButton?:
    OverlayShowCloseButton<"drawer" | "sheet"> | undefined
  /** Custom icon rendered inside the corner close button on adapted `"drawer"`/`"sheet"` **Surfaces**. */
  readonly closeIcon?: ReactNode | undefined
  /** String-only CSS classes forwarded to unmodified host Content primitives (ADR-0002). */
  readonly className?: string | undefined
  /** CSS classes applied exclusively to the adapted **Drawer** and **Sheet** inner layout shell. */
  readonly innerClassName?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: AdaptivePopoverPopupState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, AdaptivePopoverPopupState>
    | undefined
}

export type AdaptivePopoverHeaderProps = ComponentProps<"div">
export type AdaptivePopoverTitleProps = PopoverPrimitive.Title.Props
export type AdaptivePopoverDescriptionProps = PopoverPrimitive.Description.Props
export type AdaptivePopoverBodyProps = ComponentProps<"div">
export type AdaptivePopoverCloseProps = PopoverPrimitive.Close.Props
export interface AdaptivePopoverFooterProps extends ComponentProps<"div"> {
  /** Renders a built-in `"Close"` action button with `>= 44×44 px` coarse-pointer sizing. Defaults to `false`. */
  readonly showCloseButton?: boolean | undefined
}

export interface AdaptivePopoverSurfaceState {
  readonly resolved: ResolvedSurfaceVariant<AdaptivePopoverSurface>
  readonly surface: AdaptivePopoverSurface
  readonly edge: EdgeDirection | undefined
  readonly modal: OverlayModalMode
}

interface AdaptivePopoverRuntimeContextValue {
  readonly sheetSurface: OverlaySheetSurfaceAdapter | undefined
  readonly sheetDisablePointerDismissal: boolean
  readonly closeRegistry: SlotRegistrationStore
  readonly registerInlineTrigger: ((id: string) => () => void) | undefined
  readonly handle: AdaptivePopoverHandleLike<unknown> | undefined
  readonly getTriggerProps: UseAdaptiveOverlayResult<"popover">["getTriggerProps"]
  readonly getContentProps: UseAdaptiveOverlayResult<"popover">["getContentProps"]
  readonly getDismissTriggerElement: () => HTMLElement | null
  readonly onOutsideDismissOpenChange: (
    open: boolean,
    eventDetails: OverlaySurfaceChangeEventDetails,
  ) => void
}

type PopoverPartKey =
  "Header" | "Body" | "Footer" | "Title" | "Description" | "Close"

const DEFAULT_MODAL: Readonly<
  Record<AdaptivePopoverSurface, OverlayModalMode>
> = Object.freeze({ popover: false, drawer: true, sheet: true })
const EMPTY_INLINE_TRIGGER_IDS: readonly string[] = Object.freeze([])
const POPOVER_FOOTER_CLOSE_BUTTON_CLASS =
  "any-pointer-coarse:min-h-11 any-pointer-coarse:min-w-11"
const getEmptyInlineTriggerIds = () => EMPTY_INLINE_TRIGGER_IDS

const AdaptivePopoverSurfaceContext =
  createContext<AdaptivePopoverSurfaceState | null>(null)
const AdaptivePopoverOpenContext = createContext<boolean | null>(null)
const AdaptivePopoverRuntimeContext =
  createContext<AdaptivePopoverRuntimeContextValue | null>(null)

function isAdaptivePopoverSurface(
  value: string | null | undefined,
): value is AdaptivePopoverSurface {
  return value === "popover" || value === "drawer" || value === "sheet"
}

function usePopoverPartContext(partName: string) {
  const surfaceContext = use(AdaptivePopoverSurfaceContext)
  const runtimeContext = use(AdaptivePopoverRuntimeContext)
  if (surfaceContext === null || runtimeContext === null) {
    throw new Error(`${partName} must be used within an AdaptivePopover.`)
  }
  return { ...surfaceContext, ...runtimeContext }
}

function useAdaptivePopoverPart<K extends PopoverPartKey>(
  partName: string,
  key: K,
) {
  const ctx = usePopoverPartContext(partName)
  const activeSurface =
    ctx.surface === "popover"
      ? popoverSurface
      : ctx.surface === "sheet" && ctx.sheetSurface !== undefined
        ? ctx.sheetSurface
        : drawerSurface
  const Part = activeSurface[key] as ComponentType<
    Parameters<(typeof drawerSurface)[K]>[0]
  >
  return {
    ...ctx,
    Part,
    edgeProp: ctx.surface === "popover" ? {} : { edge: ctx.edge },
  }
}

function createInlineTriggerStore() {
  let ids: readonly string[] = EMPTY_INLINE_TRIGGER_IDS
  const listeners = new Set<() => void>()
  const notify = () => {
    for (const listener of [...listeners]) {
      if (listeners.has(listener)) listener()
    }
  }
  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getSnapshot: () => ids,
    register(inlineId: string) {
      if (!ids.includes(inlineId)) {
        ids = Object.freeze([...ids, inlineId])
        notify()
      }
      return () => {
        if (!ids.includes(inlineId)) return
        const next = ids.filter((id) => id !== inlineId)
        ids = next.length === 0 ? EMPTY_INLINE_TRIGGER_IDS : Object.freeze(next)
        notify()
      }
    },
  }
}

function resolveAnchoredTriggerId(
  requestedTriggerId: string | null | undefined,
  detachedTriggerIds: readonly string[],
  inlineTriggerIds: readonly string[],
): string | null {
  const mounted = new Set<string>([...inlineTriggerIds, ...detachedTriggerIds])
  if (requestedTriggerId) {
    return mounted.has(requestedTriggerId) ? requestedTriggerId : null
  }
  if (inlineTriggerIds.length === 1) return inlineTriggerIds[0] ?? null
  if (inlineTriggerIds.length === 0 && detachedTriggerIds.length === 1) {
    return detachedTriggerIds[0] ?? null
  }
  return null
}

/** Reads the active Surface, Edge Direction, and modal policy inside `<AdaptivePopover>`. */
export function useAdaptivePopoverSurface(): AdaptivePopoverSurfaceState {
  const context = use(AdaptivePopoverSurfaceContext)
  if (context === null) {
    throw new Error(
      "useAdaptivePopoverSurface must be used within an AdaptivePopover.",
    )
  }
  return context
}

export function AdaptivePopover<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>({
  sheetSurface,
  drawerProps,
  sheetProps,
  children,
  ...overlayProps
}: AdaptivePopoverProps<Payload, TBreakpoint>) {
  const { handle, triggerId, defaultTriggerId } = overlayProps
  const [inlineTriggerStore] = useState(createInlineTriggerStore)
  const closeRegistry = useSlotRegistrationStore()
  useSyncHandleSheetSurface(handle, sheetSurface)

  const overlay = useAdaptiveOverlay<"popover", Payload, TBreakpoint>({
    ...overlayProps,
    nativeSurface: "popover",
    allowSheet: sheetSurface !== undefined,
    defaultModal: DEFAULT_MODAL,
    componentName: "AdaptivePopover",
  })

  const surface: AdaptivePopoverSurface =
    overlay.surface === "sheet" && sheetSurface === undefined
      ? "drawer"
      : overlay.surface
  const edge = surface === "popover" ? undefined : overlay.edge

  const inlineTriggerIds = useSyncExternalStore(
    handle !== undefined && surface === "popover" && overlay.open
      ? inlineTriggerStore.subscribe
      : subscribeNoop,
    handle !== undefined && surface === "popover"
      ? inlineTriggerStore.getSnapshot
      : getEmptyInlineTriggerIds,
    getEmptyInlineTriggerIds,
  )

  const resolvedTriggerId =
    triggerId ?? (handle !== undefined ? overlay.activeTriggerId : undefined)
  const resolvedAnchorTriggerId =
    handle !== undefined && surface === "popover"
      ? resolveAnchoredTriggerId(
          resolvedTriggerId,
          handle.getTriggerIds(),
          inlineTriggerIds,
        )
      : resolvedTriggerId
  const canAnchor =
    handle === undefined ||
    surface !== "popover" ||
    resolvedAnchorTriggerId !== null

  const closeForMissingAnchor = useEffectEvent(() => overlay.close())
  useEffect(() => {
    if (handle === undefined || surface !== "popover" || !overlay.open) return
    const anchorId = resolveAnchoredTriggerId(
      resolvedTriggerId,
      handle.getTriggerIds(),
      inlineTriggerIds,
    )
    if (anchorId !== null) return
    if (isDevEnvironment()) {
      console.warn(
        '[systheme] AdaptivePopover: Cannot open anchored "popover" Surface without a mounted trigger. Pass a mounted trigger id to `handle.open(triggerId)` or mount a single trigger as fallback; closing gracefully.',
      )
    }
    closeForMissingAnchor()
  }, [handle, inlineTriggerIds, overlay.open, resolvedTriggerId, surface])

  const snapPointsProps = useOverlayDrawerSnapPoints(
    overlay.hasVerticalDrawer,
    surface,
    edge,
    drawerProps,
    "AdaptivePopover",
  )
  const rootProps = overlay.root
  const drawerDisablePointerDismissal =
    drawerProps?.disablePointerDismissal ?? overlay.modal === false
  const sheetDisablePointerDismissal =
    sheetProps?.disablePointerDismissal ?? overlay.modal === false

  const surfaceState = useMemo<AdaptivePopoverSurfaceState>(
    () => ({ resolved: overlay.resolved, surface, edge, modal: overlay.modal }),
    [edge, overlay.modal, overlay.resolved, surface],
  )
  const runtimeValue = useMemo<AdaptivePopoverRuntimeContextValue>(
    () => ({
      sheetSurface,
      sheetDisablePointerDismissal,
      closeRegistry,
      registerInlineTrigger:
        handle !== undefined ? inlineTriggerStore.register : undefined,
      handle: handle as AdaptivePopoverHandleLike<unknown> | undefined,
      getTriggerProps:
        overlay.getTriggerProps as UseAdaptiveOverlayResult<"popover">["getTriggerProps"],
      getContentProps: overlay.getContentProps,
      getDismissTriggerElement: overlay.getDismissTriggerElement,
      onOutsideDismissOpenChange: overlay.onOutsideDismissOpenChange,
    }),
    [
      closeRegistry,
      handle,
      inlineTriggerStore.register,
      overlay.getContentProps,
      overlay.getDismissTriggerElement,
      overlay.getTriggerProps,
      overlay.onOutsideDismissOpenChange,
      sheetDisablePointerDismissal,
      sheetSurface,
    ],
  )

  const renderedChildren = resolveOverlayChildren(children, overlay.payload)
  const sharedRootProps = {
    modal: rootProps.modal,
    onOpenChangeComplete: rootProps.onOpenChangeComplete,
    actionsRef: rootProps.actionsRef,
    defaultTriggerId,
  }

  let rootTree: ReactNode
  if (surface === "popover") {
    rootTree = (
      <popoverSurface.Root
        {...sharedRootProps}
        open={canAnchor ? rootProps.open : false}
        onOpenChange={
          rootProps.onOpenChange as PopoverPrimitive.Root.Props["onOpenChange"]
        }
        handle={getOverlayPrimitiveHandle(
          handle,
          "popover",
          PopoverPrimitive.createHandle<Payload>,
        )}
        triggerId={resolvedAnchorTriggerId}
      >
        {renderedChildren}
      </popoverSurface.Root>
    )
  } else if (surface === "sheet" && sheetSurface !== undefined) {
    rootTree = (
      <sheetSurface.Root
        {...sharedRootProps}
        open={rootProps.open}
        disablePointerDismissal={sheetDisablePointerDismissal}
        onOpenChange={rootProps.onOpenChange}
        handle={getOverlayPrimitiveHandle(
          handle,
          "sheet",
          DialogPrimitive.createHandle<Payload>,
        )}
        triggerId={resolvedTriggerId}
      >
        {renderedChildren}
      </sheetSurface.Root>
    )
  } else {
    rootTree = (
      <drawerSurface.Root
        {...sharedRootProps}
        {...snapPointsProps}
        open={rootProps.open}
        edge={edge}
        swipeDirection={overlay.drawerSwipeDirection}
        showSwipeHandle={drawerProps?.showSwipeHandle}
        disablePointerDismissal={drawerDisablePointerDismissal}
        onOpenChange={
          rootProps.onOpenChange as DrawerPrimitive.Root.Props["onOpenChange"]
        }
        handle={getOverlayPrimitiveHandle(
          handle,
          "drawer",
          DrawerPrimitive.createHandle<Payload>,
        )}
        triggerId={resolvedTriggerId}
      >
        {renderedChildren}
      </drawerSurface.Root>
    )
  }

  return (
    <AdaptivePopoverSurfaceContext value={surfaceState}>
      <AdaptivePopoverOpenContext value={overlay.open}>
        <AdaptivePopoverRuntimeContext value={runtimeValue}>
          {rootTree}
        </AdaptivePopoverRuntimeContext>
      </AdaptivePopoverOpenContext>
    </AdaptivePopoverSurfaceContext>
  )
}

export function AdaptivePopoverTrigger<Payload = unknown>({
  handle: handleProp,
  sheetSurface: sheetSurfaceProp,
  id: idProp,
  payload,
  openOnHover,
  delay,
  closeDelay,
  onClick,
  ref,
  ...props
}: AdaptivePopoverTriggerProps<Payload>) {
  const surfaceContext = use(AdaptivePopoverSurfaceContext)
  const runtimeContext = use(AdaptivePopoverRuntimeContext)

  if (
    handleProp === undefined &&
    (surfaceContext === null || runtimeContext === null)
  ) {
    throw new Error(
      "AdaptivePopoverTrigger must be used within AdaptivePopover or provided with a handle.",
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
    handle: handleProp,
    id: idProp,
    payload,
    onClick: onClick as
      ((event: MouseEvent<HTMLButtonElement>) => void) | undefined,
    ref: ref as Ref<HTMLButtonElement> | undefined,
    nativeSurface: "popover",
    isValidSurface: isAdaptivePopoverSurface,
    contextSurface: surfaceContext?.surface,
    contextEdge: surfaceContext?.edge,
    contextSheetSurface: runtimeContext?.sheetSurface,
    sheetSurface: sheetSurfaceProp,
    runtimeGetTriggerProps: runtimeContext?.getTriggerProps as
      | UseAdaptiveOverlayTriggerOptions<
          AdaptivePopoverSurface,
          Payload
        >["runtimeGetTriggerProps"]
      | undefined,
    registerInlineTrigger: runtimeContext?.registerInlineTrigger,
  })

  const SurfaceTrigger = (
    surface === "popover"
      ? popoverSurface.Trigger
      : surface === "sheet" && resolvedSheetSurface
        ? resolvedSheetSurface.Trigger
        : drawerSurface.Trigger
  ) as ComponentType<
    Omit<AdaptivePopoverTriggerProps<Payload>, "handle" | "sheetSurface"> & {
      readonly edge?: EdgeDirection | undefined
      readonly handle?: unknown
    }
  >

  const primitiveHandle = getOverlayPrimitiveHandle(
    handleProp,
    surface,
    () =>
      surface === "popover"
        ? PopoverPrimitive.createHandle<Payload>()
        : surface === "sheet"
          ? DialogPrimitive.createHandle<Payload>()
          : DrawerPrimitive.createHandle<Payload>(),
    isDetached,
  )

  return (
    <SurfaceTrigger
      {...props}
      {...(surface === "popover"
        ? { openOnHover, delay, closeDelay }
        : { edge })}
      ref={triggerRef}
      id={resolvedId}
      handle={primitiveHandle}
      payload={payload}
      onClick={triggerOnClick}
    />
  )
}

export function AdaptivePopoverContent({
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
}: AdaptivePopoverContentProps) {
  const {
    surface,
    edge,
    modal,
    sheetSurface,
    sheetDisablePointerDismissal,
    closeRegistry,
    handle,
    getContentProps,
    getDismissTriggerElement,
    onOutsideDismissOpenChange,
  } = usePopoverPartContext("AdaptivePopoverContent")
  const open = use(AdaptivePopoverOpenContext) ?? false

  const warnedModalCloseRef = useRef(false)
  useEffect(() => {
    if (
      !isDevEnvironment() ||
      !open ||
      surface !== "popover" ||
      modal === false ||
      warnedModalCloseRef.current
    ) {
      return
    }
    const runCheck = () => {
      if (warnedModalCloseRef.current || closeRegistry.getHasRegistered())
        return
      warnedModalCloseRef.current = true
      console.warn(
        '[systheme] AdaptivePopover: `modal` is enabled on the "popover" Surface, but no <AdaptivePopoverClose> is mounted inside <AdaptivePopoverContent>. Base UI only enables modal focus trapping on Popover when a Close part is rendered inside the popup (you can visually hide it with screen-reader-only styling).',
      )
    }
    if (typeof requestAnimationFrame === "function") {
      const frameId = requestAnimationFrame(runCheck)
      return () => cancelAnimationFrame(frameId)
    }
    runCheck()
    return undefined
  }, [closeRegistry, modal, open, surface])

  const contentProps = getContentProps({ finalFocus })
  const sharedProps = {
    ref: useMergedRefs<HTMLDivElement>(
      contentProps.ref as Ref<HTMLDivElement>,
      ref,
    ),
    open,
    finalFocus: contentProps.finalFocus,
    "data-adaptive-swapped": contentProps["data-adaptive-swapped"],
    componentName: "AdaptivePopover",
    className,
  }

  if (surface === "popover") {
    return (
      <popoverSurface.Content
        {...props}
        {...sharedProps}
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        modal={modal}
        style={style}
        render={render}
      />
    )
  }

  const adaptedProps = {
    ...sharedProps,
    showCloseButton: resolveOverlayShowCloseButton(showCloseButton, surface),
    closeIcon,
    innerDataSlot: "adaptive-popover-inner",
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
        outsideDismissHandle={handle}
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

export function AdaptivePopoverHeader(props: AdaptivePopoverHeaderProps) {
  const { Part, edgeProp } = useAdaptivePopoverPart(
    "AdaptivePopoverHeader",
    "Header",
  )
  return <Part {...edgeProp} {...props} />
}

export function AdaptivePopoverTitle(props: AdaptivePopoverTitleProps) {
  const { Part, edgeProp } = useAdaptivePopoverPart(
    "AdaptivePopoverTitle",
    "Title",
  )
  return <Part {...edgeProp} {...props} />
}

export function AdaptivePopoverDescription(
  props: AdaptivePopoverDescriptionProps,
) {
  const { Part, edgeProp } = useAdaptivePopoverPart(
    "AdaptivePopoverDescription",
    "Description",
  )
  return <Part {...edgeProp} {...props} />
}

export function AdaptivePopoverBody({
  className,
  ...props
}: AdaptivePopoverBodyProps) {
  const { surface, Part, edgeProp } = useAdaptivePopoverPart(
    "AdaptivePopoverBody",
    "Body",
  )
  return (
    <Part
      dataSlot="adaptive-popover-body"
      {...edgeProp}
      className={
        surface === "popover"
          ? cn("-mx-2.5 -my-1 px-2.5 py-1", className)
          : className
      }
      {...props}
    />
  )
}

export function AdaptivePopoverFooter({
  showCloseButton = false,
  className,
  children,
  ...props
}: AdaptivePopoverFooterProps) {
  const { surface, closeRegistry, Part, edgeProp } = useAdaptivePopoverPart(
    "AdaptivePopoverFooter",
    "Footer",
  )
  useIsomorphicLayoutEffect(() => {
    if (surface === "popover" && showCloseButton) {
      return closeRegistry.register()
    }
    return undefined
  }, [closeRegistry, showCloseButton, surface])

  if (surface === "popover") {
    return (
      <popoverSurface.Footer
        data-slot="adaptive-popover-footer"
        showCloseButton={false}
        className={cn(
          "flex shrink-0 flex-row items-center justify-end gap-2 pt-2",
          className,
        )}
        {...props}
      >
        {children}
        {showCloseButton ? (
          <popoverSurface.Close
            data-slot="popover-close"
            render={
              <Button
                variant="outline"
                className={POPOVER_FOOTER_CLOSE_BUTTON_CLASS}
              />
            }
          >
            Close
          </popoverSurface.Close>
        ) : null}
      </popoverSurface.Footer>
    )
  }

  return (
    <Part
      {...edgeProp}
      showCloseButton={showCloseButton}
      className={className}
      {...props}
    >
      {children}
    </Part>
  )
}

export function AdaptivePopoverClose(props: AdaptivePopoverCloseProps) {
  const { surface, closeRegistry, Part, edgeProp } = useAdaptivePopoverPart(
    "AdaptivePopoverClose",
    "Close",
  )
  useIsomorphicLayoutEffect(() => {
    if (surface === "popover") return closeRegistry.register()
    return undefined
  }, [closeRegistry, surface])

  return (
    <Part
      {...(surface === "popover" ? { "data-slot": "popover-close" } : edgeProp)}
      {...props}
    />
  )
}
