"use client"

import {
  createContext,
  use,
  useRef,
  type ComponentProps,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from "react"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { cn } from "cn"

import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  getOverlayPrimitiveHandle,
  resolveOverlayChildren,
  ResponsiveAdaptedOverlayClose,
  ResponsiveAdaptedOverlayContent,
  ResponsiveAdaptedOverlayDescription,
  ResponsiveAdaptedOverlayFooter,
  ResponsiveAdaptedOverlayHeader,
  ResponsiveAdaptedOverlayRoot,
  ResponsiveAdaptedOverlayTitle,
  ResponsiveAdaptedOverlayTrigger,
  ResponsiveOverlayBody,
  ResponsiveOverlayFooterCloseButton,
  ResponsiveOverlayProvider,
  ResponsiveSyncedOverlayText,
  useAccessibleDialogNameWarning,
  useAnchoredOverlayController,
  useDevModalPopoverCloseWarning,
  useMergedRefs,
  useOverlayCloseRegistry,
  useRegisterOverlayClose,
  useResolvedOverlayTrigger,
  useResponsiveOverlayActions,
  useResponsiveOverlayOpen,
  useResponsiveOverlaySurface,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayPrimitiveActions,
  type ResponsiveSheetOptions,
  type ResponsiveShowCloseButton,
  type SlotRegistrationStore,
} from "@/components/ui/responsive-overlay"
import type {
  Breakpoint,
  OverlayModalMode,
  ResponsiveModalProp,
  ResponsiveOverlayInput,
} from "@/lib/responsive-engine"
import type {
  ResponsiveOverlayHandle,
  ResponsiveOverlayPayloadRenderFn,
} from "@/lib/responsive-overlay-handle"

export type SysthemePopoverSurface = "popover" | "drawer" | "sheet"

function isResponsivePopoverSurface(
  value: string | null | undefined,
): value is SysthemePopoverSurface {
  return value === "popover" || value === "drawer" || value === "sheet"
}

function getPopoverPrimitiveHandle<Payload>(
  handle: ResponsiveOverlayHandle<Payload> | undefined,
): PopoverPrimitive.Handle<Payload> | undefined {
  return getOverlayPrimitiveHandle(handle, "popover", () =>
    PopoverPrimitive.createHandle<Payload>(),
  )
}

const SYSTHEME_POPOVER_DEFAULT_MODAL: Readonly<
  Record<SysthemePopoverSurface, OverlayModalMode>
> = Object.freeze({
  popover: false,
  drawer: true,
  sheet: true,
})

const SysthemePopoverCloseRegistryContext =
  createContext<SlotRegistrationStore | null>(null)

export type SysthemePopoverChangeEventDetails =
  | PopoverPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails

export type SysthemePopoverActions = ResponsiveOverlayPrimitiveActions

export type SysthemePopoverDrawerProps = ResponsiveDrawerOptions

export type SysthemePopoverSheetProps = ResponsiveSheetOptions

export type SysthemePopoverPopupState = Pick<
  PopoverPrimitive.Popup.State,
  "open" | "transitionStatus"
>

export type SysthemePopoverTriggerState = PopoverPrimitive.Trigger.State

/**
 * Anchoring/positioning props applied exclusively on the `"popover"`
 * **Native Surface**. **Drawer** and **Sheet** anchoring is configured via
 * `responsive` **Edge Direction**.
 */
export type SysthemePopoverPositioningProps = Pick<
  PopoverPrimitive.Positioner.Props,
  "align" | "alignOffset" | "side" | "sideOffset"
>

export interface SysthemePopoverProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> {
  readonly responsive?:
    ResponsiveOverlayInput<"popover", TBreakpoint> | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((open: boolean, eventDetails: SysthemePopoverChangeEventDetails) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?: RefObject<SysthemePopoverActions | null> | undefined
  /**
   * Modal behavior per **Surface**. Defaults to `{ popover: false, drawer: true, sheet: true }`.
   */
  readonly modal?: ResponsiveModalProp<SysthemePopoverSurface> | undefined
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  /** Options applied exclusively when resolved to the `"drawer"` **Surface**. */
  readonly drawerProps?: SysthemePopoverDrawerProps | undefined
  /** Options applied exclusively when resolved to the `"sheet"` **Surface**. */
  readonly sheetProps?: SysthemePopoverSheetProps | undefined
  readonly children?:
    ReactNode | ResponsiveOverlayPayloadRenderFn<Payload> | undefined
}

export function SysthemePopover<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>({
  responsive,
  open,
  defaultOpen,
  onOpenChange,
  onOpenChangeComplete,
  actionsRef,
  modal,
  handle,
  triggerId,
  defaultTriggerId,
  drawerProps,
  sheetProps,
  children,
}: SysthemePopoverProps<Payload, TBreakpoint>) {
  const {
    controller,
    nativeHandle: popoverHandle,
    drawerHandle,
    sheetHandle,
    anchoredOpen: popoverOpen,
    anchoredTriggerId: popoverTriggerId,
  } = useAnchoredOverlayController<
    SysthemePopoverSurface,
    SysthemePopoverChangeEventDetails,
    Payload,
    TBreakpoint,
    SysthemePopoverSurface,
    PopoverPrimitive.Handle<Payload>
  >({
    responsive,
    nativeSurface: "popover",
    open,
    defaultOpen,
    onOpenChange,
    modal,
    defaultModal: SYSTHEME_POPOVER_DEFAULT_MODAL,
    handle,
    triggerId,
    defaultTriggerId,
    drawerSnapPoints: drawerProps,
    componentName: "SysthemePopover",
    actionsRef,
    getNativeHandle: getPopoverPrimitiveHandle,
  })

  const closeRegistry = useOverlayCloseRegistry()
  const { resolved } = controller
  const renderedChildren = resolveOverlayChildren(children, controller.payload)

  return (
    <SysthemePopoverCloseRegistryContext value={closeRegistry}>
      <ResponsiveOverlayProvider value={controller.contextValue}>
        {resolved.surface === "popover" ? (
          <Popover
            open={popoverOpen}
            modal={controller.modal}
            onOpenChange={controller.onOpenChange}
            onOpenChangeComplete={onOpenChangeComplete}
            actionsRef={controller.actionsRef}
            handle={popoverHandle}
            triggerId={popoverTriggerId}
            defaultTriggerId={defaultTriggerId}
          >
            {renderedChildren}
          </Popover>
        ) : (
          <ResponsiveAdaptedOverlayRoot
            surface={resolved.surface}
            controller={controller}
            showSwipeHandle={drawerProps?.showSwipeHandle}
            drawerDisablePointerDismissal={drawerProps?.disablePointerDismissal}
            sheetDisablePointerDismissal={sheetProps?.disablePointerDismissal}
            onOpenChangeComplete={onOpenChangeComplete}
            drawerHandle={drawerHandle}
            sheetHandle={sheetHandle}
            defaultTriggerId={defaultTriggerId}
          >
            {renderedChildren}
          </ResponsiveAdaptedOverlayRoot>
        )}
      </ResponsiveOverlayProvider>
    </SysthemePopoverCloseRegistryContext>
  )
}

/**
 * Props for `SysthemePopoverTrigger`. Hover-open props (`openOnHover`,
 * `delay`, `closeDelay`) apply exclusively on the `"popover"` **Native Surface**
 * and are ignored on `"drawer"` and `"sheet"`.
 */
export interface SysthemePopoverTriggerProps<Payload = unknown> extends Omit<
  PopoverPrimitive.Trigger.Props<Payload>,
  "handle"
> {
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
}

export function SysthemePopoverTrigger<Payload = unknown>({
  handle: handleProp,
  id: idProp,
  payload,
  openOnHover,
  delay,
  closeDelay,
  ref,
  ...props
}: SysthemePopoverTriggerProps<Payload>) {
  const { surface, edge, triggerId, triggerRef } = useResolvedOverlayTrigger<
    SysthemePopoverSurface,
    Payload
  >({
    handle: handleProp,
    id: idProp,
    payload,
    ref,
    isSurface: isResponsivePopoverSurface,
    fallbackSurface: "popover",
    missingRootMessage:
      "SysthemePopoverTrigger must be used within SysthemePopover or provided with a handle.",
  })

  if (surface === "popover") {
    return (
      <PopoverTrigger
        ref={triggerRef}
        id={triggerId}
        handle={getPopoverPrimitiveHandle(handleProp)}
        payload={payload}
        openOnHover={openOnHover}
        delay={delay}
        closeDelay={closeDelay}
        data-surface="popover"
        {...props}
      />
    )
  }

  return (
    <ResponsiveAdaptedOverlayTrigger
      surface={surface}
      edge={edge}
      ref={triggerRef}
      id={triggerId}
      handle={handleProp}
      payload={payload}
      {...props}
    />
  )
}

export interface SysthemePopoverContentProps
  extends
    Omit<PopoverPrimitive.Popup.Props, "className" | "style" | "render">,
    SysthemePopoverPositioningProps {
  /**
   * Controls corner close-button visibility exclusively on adapted `"drawer"`
   * and `"sheet"` **Surfaces** (`true` on `"sheet"`, `false` on `"drawer"` by
   * default); ignored on `"popover"`.
   */
  readonly showCloseButton?:
    ResponsiveShowCloseButton<"drawer" | "sheet"> | undefined
  /**
   * Custom icon rendered inside the corner close button on adapted `"drawer"`
   * and `"sheet"` **Surfaces**; ignored on `"popover"`.
   */
  readonly closeIcon?: ReactNode | undefined
  /**
   * String-only CSS classes forwarded to unmodified stock `PopoverContent`,
   * `DrawerContent`, or `SheetContent` (ADR-0002; function-form `className` is
   * intentionally omitted to avoid forking host primitives).
   */
  readonly className?: string | undefined
  /**
   * CSS classes applied exclusively to the adapted **Drawer** and **Sheet**
   * inner layout shell (`[data-slot="systheme-popover-inner"]`); ignored on
   * the `"popover"` **Native Surface**.
   */
  readonly innerClassName?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: SysthemePopoverPopupState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, SysthemePopoverPopupState>
    | undefined
}

export function SysthemePopoverContent({
  align = "center",
  alignOffset = 0,
  side = "bottom",
  sideOffset = 4,
  showCloseButton,
  closeIcon,
  initialFocus,
  finalFocus,
  className,
  innerClassName,
  style,
  render,
  ref,
  children,
  ...props
}: SysthemePopoverContentProps) {
  const { resolved, surface, modal } =
    useResponsiveOverlaySurface<SysthemePopoverSurface>()
  const { meta } = useResponsiveOverlayActions()
  const open = useResponsiveOverlayOpen()
  const closeRegistry = use(SysthemePopoverCloseRegistryContext)
  const popoverPopupRef = useRef<HTMLDivElement | null>(null)
  const mergedPopoverRef = useMergedRefs(popoverPopupRef, ref)

  useDevModalPopoverCloseWarning({
    open,
    surface,
    modal,
    popupRef: popoverPopupRef,
    componentName: "SysthemePopover",
    closeComponentName: "SysthemePopoverClose",
    contentComponentName: "SysthemePopoverContent",
    closeRegistry: closeRegistry ?? undefined,
  })

  useAccessibleDialogNameWarning({
    open: open && surface === "popover" && modal !== false,
    popupRef: popoverPopupRef,
    componentName: "SysthemePopover",
  })

  if (resolved.surface === "popover") {
    return (
      <PopoverContent
        ref={mergedPopoverRef}
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        initialFocus={initialFocus}
        finalFocus={meta.resolveFinalFocus(finalFocus)}
        data-surface="popover"
        className={cn(
          "max-h-(--available-height) motion-reduce:animate-none motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none motion-reduce:transition-none motion-reduce:duration-0",
          className,
        )}
        style={style}
        render={render}
        {...props}
      >
        {children}
      </PopoverContent>
    )
  }

  return (
    <ResponsiveAdaptedOverlayContent
      surface={resolved.surface}
      edge={resolved.edge}
      modal={modal}
      ref={ref}
      showCloseButton={showCloseButton}
      closeIcon={closeIcon}
      componentName="SysthemePopover"
      innerDataSlot="systheme-popover-inner"
      padUnstructured
      innerClassName={innerClassName}
      initialFocus={initialFocus}
      finalFocus={finalFocus}
      className={className}
      style={style}
      render={render}
      {...props}
    >
      {children}
    </ResponsiveAdaptedOverlayContent>
  )
}

export type SysthemePopoverHeaderProps = ComponentProps<"div">

export function SysthemePopoverHeader({
  className,
  ...props
}: SysthemePopoverHeaderProps) {
  const { resolved } = useResponsiveOverlaySurface<SysthemePopoverSurface>()

  if (resolved.surface === "popover") {
    return (
      <PopoverHeader data-surface="popover" className={className} {...props} />
    )
  }

  return (
    <ResponsiveAdaptedOverlayHeader
      surface={resolved.surface}
      edge={resolved.edge}
      className={className}
      {...props}
    />
  )
}

export type SysthemePopoverTitleProps = PopoverPrimitive.Title.Props

export function SysthemePopoverTitle(props: SysthemePopoverTitleProps) {
  const { resolved } = useResponsiveOverlaySurface<SysthemePopoverSurface>()

  if (resolved.surface === "popover") {
    return (
      <ResponsiveSyncedOverlayText
        as={PopoverTitle}
        surface="popover"
        {...props}
      />
    )
  }

  return (
    <ResponsiveAdaptedOverlayTitle
      surface={resolved.surface}
      edge={resolved.edge}
      {...props}
    />
  )
}

export type SysthemePopoverDescriptionProps = PopoverPrimitive.Description.Props

export function SysthemePopoverDescription(
  props: SysthemePopoverDescriptionProps,
) {
  const { resolved } = useResponsiveOverlaySurface<SysthemePopoverSurface>()

  if (resolved.surface === "popover") {
    return (
      <ResponsiveSyncedOverlayText
        as={PopoverDescription}
        surface="popover"
        {...props}
      />
    )
  }

  return (
    <ResponsiveAdaptedOverlayDescription
      surface={resolved.surface}
      edge={resolved.edge}
      {...props}
    />
  )
}

export type SysthemePopoverBodyProps = ComponentProps<"div">

export function SysthemePopoverBody({
  className,
  ...props
}: SysthemePopoverBodyProps) {
  const { resolved } = useResponsiveOverlaySurface<SysthemePopoverSurface>()

  if (resolved.surface === "popover") {
    return (
      <div
        data-slot="systheme-popover-body"
        data-surface="popover"
        className={cn(
          "-mx-2.5 -my-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 py-1",
          className,
        )}
        {...props}
      />
    )
  }

  return (
    <ResponsiveOverlayBody
      dataSlot="systheme-popover-body"
      surface={resolved.surface}
      edge={resolved.edge}
      className={className}
      {...props}
    />
  )
}

export interface SysthemePopoverFooterProps extends ComponentProps<"div"> {
  /**
   * Renders a built-in `"Close"` action button with `>= 44×44 px` coarse-pointer
   * touch-target sizing across all **Surfaces**. Defaults to `false`.
   */
  readonly showCloseButton?: boolean | undefined
}

export function SysthemePopoverFooter({
  showCloseButton = false,
  className,
  children,
  ...props
}: SysthemePopoverFooterProps) {
  const { resolved } = useResponsiveOverlaySurface<SysthemePopoverSurface>()
  const closeRegistry = use(SysthemePopoverCloseRegistryContext)

  useRegisterOverlayClose(
    closeRegistry,
    resolved.surface === "popover" && showCloseButton,
  )

  if (resolved.surface === "popover") {
    return (
      <div
        data-slot="systheme-popover-footer"
        data-surface="popover"
        className={cn(
          "flex shrink-0 items-center justify-end gap-2 pt-2",
          className,
        )}
        {...props}
      >
        {children}
        {showCloseButton ? (
          <PopoverPrimitive.Close
            data-slot="popover-close"
            data-surface="popover"
            render={<ResponsiveOverlayFooterCloseButton />}
          >
            Close
          </PopoverPrimitive.Close>
        ) : null}
      </div>
    )
  }

  return (
    <ResponsiveAdaptedOverlayFooter
      surface={resolved.surface}
      edge={resolved.edge}
      showCloseButton={showCloseButton}
      className={className}
      {...props}
    >
      {children}
    </ResponsiveAdaptedOverlayFooter>
  )
}

export type SysthemePopoverCloseProps = PopoverPrimitive.Close.Props

export function SysthemePopoverClose({ ...props }: SysthemePopoverCloseProps) {
  const { resolved } = useResponsiveOverlaySurface<SysthemePopoverSurface>()
  const closeRegistry = use(SysthemePopoverCloseRegistryContext)

  useRegisterOverlayClose(closeRegistry, resolved.surface === "popover")

  if (resolved.surface === "popover") {
    return (
      <PopoverPrimitive.Close
        data-slot="popover-close"
        data-surface="popover"
        {...props}
      />
    )
  }

  return (
    <ResponsiveAdaptedOverlayClose
      surface={resolved.surface}
      edge={resolved.edge}
      {...props}
    />
  )
}
