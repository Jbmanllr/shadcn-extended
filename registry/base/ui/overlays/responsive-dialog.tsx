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
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { cn } from "cn"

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
import {
  getOverlayPrimitiveHandle,
  resolveOverlayChildren,
  resolveOverlayDismissTriggerElement,
  resolveOverlayShowCloseButton,
  ResponsiveAdaptedOverlayClose,
  ResponsiveAdaptedOverlayContent,
  ResponsiveAdaptedOverlayDescription,
  ResponsiveAdaptedOverlayFooter,
  ResponsiveAdaptedOverlayHeader,
  ResponsiveAdaptedOverlayRoot,
  ResponsiveAdaptedOverlayTitle,
  ResponsiveAdaptedOverlayTrigger,
  ResponsiveOverlayBody,
  ResponsiveOverlayCloseButton,
  ResponsiveOverlayFooterCloseButton,
  ResponsiveOverlayProvider,
  ResponsiveSyncedOverlayText,
  useAccessibleDialogNameWarning,
  useMergedRefs,
  useResolvedOverlayTrigger,
  useResponsiveOverlayActions,
  useResponsiveOverlayOpen,
  useResponsiveOverlaySurface,
  useTrapFocusOutsideDismiss,
  useUnanchoredOverlayController,
  type ResponsiveDrawerOptions,
  type ResponsiveSheetOptions,
  type ResponsiveShowCloseButton,
} from "@/components/ui/responsive-overlay"
import type {
  Breakpoint,
  ResponsiveModalProp,
  ResponsiveOverlayInput,
} from "@/lib/responsive-engine"
import type {
  ResponsiveOverlayHandle,
  ResponsiveOverlayPayloadRenderFn,
} from "@/lib/responsive-overlay-handle"

export type ResponsiveDialogSurface = "dialog" | "drawer" | "sheet"

export type ResponsiveDialogChangeEventDetails =
  | DialogPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails

export type ResponsiveDialogDrawerProps = ResponsiveDrawerOptions

export type ResponsiveDialogSheetProps = ResponsiveSheetOptions

export interface ResponsiveDialogProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> {
  readonly responsive?:
    ResponsiveOverlayInput<"dialog", TBreakpoint> | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly modal?: ResponsiveModalProp<ResponsiveDialogSurface> | undefined
  readonly disablePointerDismissal?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: ResponsiveDialogChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<DialogPrimitive.Root.Actions | null> | undefined
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  /** Options applied exclusively when resolved to the `"drawer"` **Surface**. */
  readonly drawerProps?: ResponsiveDialogDrawerProps | undefined
  /** Options applied exclusively when resolved to the `"sheet"` **Surface**. */
  readonly sheetProps?: ResponsiveDialogSheetProps | undefined
  readonly children?:
    ReactNode | ResponsiveOverlayPayloadRenderFn<Payload> | undefined
}

export type ResponsiveDialogTriggerState = DialogPrimitive.Trigger.State

export interface ResponsiveDialogTriggerProps<Payload = unknown> extends Omit<
  DialogPrimitive.Trigger.Props<Payload>,
  "handle"
> {
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
}

export type ResponsiveDialogContentState = Pick<
  DialogPrimitive.Popup.State,
  "open" | "transitionStatus"
>

export interface ResponsiveDialogContentProps extends Omit<
  DialogPrimitive.Popup.Props,
  "className" | "render" | "style"
> {
  /**
   * Controls corner close-button visibility per **Surface** (`true` on `"dialog"`
   * and `"sheet"`, `false` on `"drawer"` by default).
   */
  readonly showCloseButton?:
    ResponsiveShowCloseButton<ResponsiveDialogSurface> | undefined
  /** Custom icon rendered inside the corner close button across all **Surfaces**. */
  readonly closeIcon?: ReactNode | undefined
  /**
   * String-only CSS classes forwarded to unmodified stock `DialogContent`,
   * `DrawerContent`, or `SheetContent` (ADR-0002; function-form `className` is
   * intentionally omitted to avoid forking host primitives).
   */
  readonly className?: string | undefined
  /**
   * CSS classes applied exclusively to the adapted **Drawer** and **Sheet**
   * inner layout shell (`[data-slot="responsive-dialog-inner"]`); ignored on
   * the `"dialog"` **Native Surface**.
   */
  readonly innerClassName?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: ResponsiveDialogContentState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, ResponsiveDialogContentState>
    | undefined
}

export type ResponsiveDialogHeaderProps = ComponentProps<"div">

export type ResponsiveDialogBodyProps = ComponentProps<"div">

export interface ResponsiveDialogFooterProps extends ComponentProps<"div"> {
  /**
   * Renders a built-in `"Close"` action button with `>= 44×44 px` coarse-pointer
   * touch-target sizing across all **Surfaces**. Defaults to `false`.
   */
  readonly showCloseButton?: boolean | undefined
}

export type ResponsiveDialogTitleProps = DialogPrimitive.Title.Props

export type ResponsiveDialogDescriptionProps = DialogPrimitive.Description.Props

export type ResponsiveDialogCloseProps = DialogPrimitive.Close.Props

const DIALOG_RTL_CLOSE_FLIP_CLASS =
  "rtl:[&>:where([data-slot=dialog-close].right-2)]:right-auto rtl:[&>:where([data-slot=dialog-close].right-2)]:left-2 rtl:[&>:where([data-slot=dialog-close].right-4)]:right-auto rtl:[&>:where([data-slot=dialog-close].right-4)]:left-4"

// overflow-y-auto: unstructured DialogContent inherits p-4 horizontal padding from unmodified stock DialogContent
const DIALOG_UNSTRUCTURED_SCROLL_CLASS =
  "[:where(&:not(:has([data-slot=responsive-dialog-body])))]:overflow-y-auto [:where(&:not(:has([data-slot=responsive-dialog-body])))]:overscroll-contain"

const DialogDisablePointerDismissalContext = createContext<boolean>(false)
const DialogShowCloseButtonContext = createContext<boolean>(false)

function getDialogPrimitiveHandle<Payload>(
  handle: ResponsiveOverlayHandle<Payload> | undefined,
): DialogPrimitive.Handle<Payload> | undefined {
  return getOverlayPrimitiveHandle(handle, "dialog", () =>
    DialogPrimitive.createHandle<Payload>(),
  )
}

function isResponsiveDialogSurface(
  value: string | null | undefined,
): value is ResponsiveDialogSurface {
  return value === "dialog" || value === "drawer" || value === "sheet"
}

function ResponsiveDialog<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>({
  responsive,
  open,
  defaultOpen,
  modal,
  disablePointerDismissal,
  onOpenChange,
  onOpenChangeComplete,
  actionsRef,
  handle,
  triggerId,
  defaultTriggerId,
  drawerProps,
  sheetProps,
  children,
}: ResponsiveDialogProps<Payload, TBreakpoint>) {
  const {
    controller,
    nativeHandle: dialogHandle,
    drawerHandle,
    sheetHandle,
  } = useUnanchoredOverlayController<
    ResponsiveDialogSurface,
    ResponsiveDialogChangeEventDetails,
    Payload,
    TBreakpoint,
    ResponsiveDialogSurface,
    DialogPrimitive.Handle<Payload>
  >({
    responsive,
    nativeSurface: "dialog",
    open,
    defaultOpen,
    onOpenChange,
    modal,
    defaultModal: true,
    handle,
    triggerId,
    defaultTriggerId,
    drawerSnapPoints: drawerProps,
    componentName: "ResponsiveDialog",
    actionsRef,
    getNativeHandle: getDialogPrimitiveHandle,
  })

  const { resolved } = controller
  const renderedChildren = resolveOverlayChildren(children, controller.payload)

  return (
    <ResponsiveOverlayProvider value={controller.contextValue}>
      {resolved.surface === "dialog" ? (
        <DialogDisablePointerDismissalContext
          value={Boolean(disablePointerDismissal)}
        >
          <Dialog
            open={controller.open}
            modal={controller.modal}
            disablePointerDismissal={disablePointerDismissal}
            onOpenChange={controller.onOpenChange}
            onOpenChangeComplete={onOpenChangeComplete}
            actionsRef={controller.actionsRef}
            handle={dialogHandle}
            triggerId={controller.triggerId}
            defaultTriggerId={defaultTriggerId}
          >
            {renderedChildren}
          </Dialog>
        </DialogDisablePointerDismissalContext>
      ) : (
        <ResponsiveAdaptedOverlayRoot
          surface={resolved.surface}
          controller={controller}
          showSwipeHandle={drawerProps?.showSwipeHandle}
          drawerDisablePointerDismissal={
            drawerProps?.disablePointerDismissal ?? disablePointerDismissal
          }
          sheetDisablePointerDismissal={
            sheetProps?.disablePointerDismissal ?? disablePointerDismissal
          }
          onOpenChangeComplete={onOpenChangeComplete}
          drawerHandle={drawerHandle}
          sheetHandle={sheetHandle}
          defaultTriggerId={defaultTriggerId}
        >
          {renderedChildren}
        </ResponsiveAdaptedOverlayRoot>
      )}
    </ResponsiveOverlayProvider>
  )
}

function ResponsiveDialogTrigger<Payload = unknown>({
  handle,
  id,
  payload,
  ref,
  ...props
}: ResponsiveDialogTriggerProps<Payload>) {
  const { surface, edge, triggerId, triggerRef } = useResolvedOverlayTrigger<
    ResponsiveDialogSurface,
    Payload
  >({
    handle,
    id,
    payload,
    ref,
    isSurface: isResponsiveDialogSurface,
    fallbackSurface: "dialog",
    missingRootMessage:
      "ResponsiveDialogTrigger must be used within a ResponsiveDialog or provided a handle prop.",
  })

  if (surface === "dialog") {
    return (
      <DialogTrigger
        ref={triggerRef}
        id={triggerId}
        handle={getDialogPrimitiveHandle(handle)}
        payload={payload}
        data-surface="dialog"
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
      handle={handle}
      payload={payload}
      {...props}
    />
  )
}

function ResponsiveDialogContent({
  showCloseButton,
  closeIcon,
  finalFocus,
  className,
  innerClassName,
  children,
  ref,
  ...props
}: ResponsiveDialogContentProps) {
  const { resolved, modal } =
    useResponsiveOverlaySurface<ResponsiveDialogSurface>()
  const { actions, meta } = useResponsiveOverlayActions()
  const open = useResponsiveOverlayOpen()
  const disablePointerDismissal = use(DialogDisablePointerDismissalContext)
  const dialogPopupRef = useRef<HTMLDivElement | null>(null)
  const mergedDialogRef = useMergedRefs(dialogPopupRef, ref)

  useAccessibleDialogNameWarning({
    open: open && resolved.surface === "dialog",
    popupRef: dialogPopupRef,
    componentName: "ResponsiveDialog",
  })

  useTrapFocusOutsideDismiss({
    open: open && resolved.surface === "dialog",
    modal,
    popupRef: dialogPopupRef,
    disablePointerDismissal,
    onOpenChange: actions.onOpenChange,
    handle: meta.handle,
    getTriggerElement: () => resolveOverlayDismissTriggerElement(meta),
  })

  if (resolved.surface === "dialog") {
    const resolvedDialogShowClose = resolveOverlayShowCloseButton(
      showCloseButton,
      "dialog",
    )
    const hasCustomCloseControl = closeIcon !== undefined
    return (
      <DialogContent
        ref={mergedDialogRef}
        data-surface="dialog"
        data-non-modal={modal !== true ? "" : undefined}
        showCloseButton={
          hasCustomCloseControl ? false : resolvedDialogShowClose
        }
        finalFocus={meta.resolveFinalFocus(finalFocus)}
        className={cn(
          "flex max-h-[calc(100dvh-2rem)] flex-col motion-reduce:transition-none motion-reduce:duration-0 motion-reduce:animate-none",
          DIALOG_UNSTRUCTURED_SCROLL_CLASS,
          !hasCustomCloseControl && DIALOG_RTL_CLOSE_FLIP_CLASS,
          className,
        )}
        {...props}
      >
        <DialogShowCloseButtonContext value={resolvedDialogShowClose}>
          {children}
        </DialogShowCloseButtonContext>
        {hasCustomCloseControl && resolvedDialogShowClose ? (
          <DialogClose
            render={
              <ResponsiveOverlayCloseButton
                surface="dialog"
                closeIcon={closeIcon}
              />
            }
          />
        ) : null}
      </DialogContent>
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
      innerDataSlot="responsive-dialog-inner"
      padUnstructured
      innerClassName={innerClassName}
      finalFocus={finalFocus}
      componentName="ResponsiveDialog"
      className={className}
      {...props}
    >
      {children}
    </ResponsiveAdaptedOverlayContent>
  )
}

function ResponsiveDialogHeader({
  className,
  ...props
}: ResponsiveDialogHeaderProps) {
  const { resolved } = useResponsiveOverlaySurface<ResponsiveDialogSurface>()
  const dialogShowClose = use(DialogShowCloseButtonContext)

  if (resolved.surface === "dialog") {
    return (
      <DialogHeader
        data-surface="dialog"
        data-has-close={dialogShowClose ? "" : undefined}
        className={cn("shrink-0", dialogShowClose && "pe-12", className)}
        {...props}
      />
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

function ResponsiveDialogBody({
  className,
  ...props
}: ResponsiveDialogBodyProps) {
  const { resolved } = useResponsiveOverlaySurface<ResponsiveDialogSurface>()

  if (resolved.surface === "dialog") {
    return (
      <div
        data-slot="responsive-dialog-body"
        data-surface="dialog"
        className={cn(
          "-mx-4 -my-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-1",
          className,
        )}
        {...props}
      />
    )
  }

  return (
    <ResponsiveOverlayBody
      dataSlot="responsive-dialog-body"
      surface={resolved.surface}
      edge={resolved.edge}
      className={className}
      {...props}
    />
  )
}

function ResponsiveDialogFooter({
  showCloseButton = false,
  className,
  children,
  ...props
}: ResponsiveDialogFooterProps) {
  const { resolved } = useResponsiveOverlaySurface<ResponsiveDialogSurface>()

  if (resolved.surface === "dialog") {
    return (
      <DialogFooter
        data-surface="dialog"
        className={cn("shrink-0", className)}
        {...props}
      >
        {children}
        {showCloseButton ? (
          <DialogClose render={<ResponsiveOverlayFooterCloseButton />}>
            Close
          </DialogClose>
        ) : null}
      </DialogFooter>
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

function ResponsiveDialogTitle(props: ResponsiveDialogTitleProps) {
  const { resolved } = useResponsiveOverlaySurface<ResponsiveDialogSurface>()

  if (resolved.surface === "dialog") {
    return (
      <ResponsiveSyncedOverlayText
        as={DialogTitle}
        surface="dialog"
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

function ResponsiveDialogDescription(props: ResponsiveDialogDescriptionProps) {
  const { resolved } = useResponsiveOverlaySurface<ResponsiveDialogSurface>()

  if (resolved.surface === "dialog") {
    return (
      <ResponsiveSyncedOverlayText
        as={DialogDescription}
        surface="dialog"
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

function ResponsiveDialogClose(props: ResponsiveDialogCloseProps) {
  const { resolved } = useResponsiveOverlaySurface<ResponsiveDialogSurface>()

  if (resolved.surface === "dialog") {
    return <DialogClose data-surface="dialog" {...props} />
  }
  return (
    <ResponsiveAdaptedOverlayClose
      surface={resolved.surface}
      edge={resolved.edge}
      {...props}
    />
  )
}

export {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogClose,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
  ResponsiveDialogTrigger,
}
