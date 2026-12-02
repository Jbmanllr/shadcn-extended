"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  type ComponentProps,
  type CSSProperties,
  type HTMLAttributes,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { Menu as MenuPrimitive } from "@base-ui/react/menu"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { cn } from "cn"

import { Drawer, DrawerTrigger } from "@/components/ui/drawer"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  ActionSheetCheckboxItem,
  ActionSheetClose,
  ActionSheetDescription,
  ActionSheetFooter,
  ActionSheetGroup,
  ActionSheetHeader,
  ActionSheetItem,
  ActionSheetLabel,
  ActionSheetRadioGroup,
  ActionSheetRadioItem,
  ActionSheetSeparator,
  ActionSheetShortcut,
  ActionSheetSub,
  ActionSheetSubContent,
  ActionSheetSubTrigger,
  ActionSheetSurfaceContent,
  ActionSheetTitle,
  ResponsiveMenuProvider,
  useActionSheetDrilldownController,
  useSafeDrilldownReset,
  type ActionSheetCloseProps,
  type ActionSheetDescriptionProps,
  type ActionSheetFooterProps,
  type ActionSheetHeaderProps,
  type ActionSheetPopupState,
  type ActionSheetTitleProps,
} from "@/components/ui/responsive-action-sheet"
import {
  ResponsiveOverlayProvider,
  isDevEnvironment,
  resolveAnchoredTriggerId,
  resolveOverlayTriggerSurface,
  toBooleanModal,
  useDetachedOverlayTrigger,
  useInlineTriggerRegistry,
  useMergedRefs,
  useOptionalResponsiveOverlay,
  useOverlayPrimitiveHandleBridge,
  useResponsiveOverlay,
  useResponsiveOverlayController,
  useSyncOverlayPrimitiveHandle,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveSheetOptions,
} from "@/components/ui/responsive-overlay"
import { Sheet, SheetTrigger } from "@/components/ui/sheet"
import type {
  Breakpoint,
  OverlayModalMode,
  ResponsiveModalProp,
  ResponsiveOverlayInput,
} from "@/lib/responsive-engine"
import {
  useResponsiveOverlayHandleSnapshot,
  type ResponsiveOverlayHandle,
  type ResponsiveOverlayPayloadRenderFn,
} from "@/lib/responsive-overlay-handle"

export type ResponsiveDropdownMenuSurface = "dropdown" | "drawer" | "sheet"

function isResponsiveDropdownMenuSurface(
  value: string | null | undefined,
): value is ResponsiveDropdownMenuSurface {
  return value === "dropdown" || value === "drawer" || value === "sheet"
}

export type ResponsiveDropdownMenuChangeEventDetails =
  | MenuPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails

export interface ResponsiveDropdownMenuActions {
  readonly unmount: () => void
  readonly close: () => void
}

export type ResponsiveDropdownMenuDrawerProps = ResponsiveDrawerOptions

export type ResponsiveDropdownMenuSheetProps = ResponsiveSheetOptions

export type ResponsiveDropdownMenuTransitionStatus =
  MenuPrimitive.Popup.State["transitionStatus"]

export type ResponsiveDropdownMenuPopupState = ActionSheetPopupState

export interface ResponsiveDropdownMenuTriggerState {
  readonly disabled: boolean
  readonly open: boolean
}

export type ResponsiveDropdownMenuPositioningProps = Pick<
  MenuPrimitive.Positioner.Props,
  "align" | "alignOffset" | "side" | "sideOffset"
>

export type ResponsiveDropdownMenuHoverProps = Pick<
  MenuPrimitive.Trigger.Props,
  "openOnHover" | "delay" | "closeDelay"
>

/**
 * Narrows `OverlayModalMode` for `@base-ui/react/menu` on the `"dropdown"`
 * Native Surface, where `"trap-focus"` maps to `true`.
 */
export function resolveDropdownMenuModal(modal: OverlayModalMode): boolean {
  return toBooleanModal(modal)
}

/**
 * Pure anchor resolver for detached `ResponsiveOverlayHandle` usage on the
 * anchored `"dropdown"` Native Surface:
 * - When `requestedTriggerId` is provided, requires it to be mounted.
 * - When unanchored (`null` / `undefined`), falls back to a lone mounted inline
 *   trigger or lone mounted detached trigger; returns `null` when absent or
 *   ambiguous so the menu closes gracefully instead of letting Base UI throw.
 */
export function resolveDropdownMenuAnchorTriggerId(
  requestedTriggerId: string | null | undefined,
  detachedTriggerIds: readonly string[],
  inlineTriggerIds: readonly string[],
): string | null {
  return resolveAnchoredTriggerId(
    requestedTriggerId,
    detachedTriggerIds,
    inlineTriggerIds,
  )
}

interface ResponsiveDropdownMenuInternalContextValue {
  readonly hasHandle: boolean
  readonly disabled: boolean
  readonly registerInlineTrigger: (triggerId: string) => () => void
}

const ResponsiveDropdownMenuInternalContext =
  createContext<ResponsiveDropdownMenuInternalContextValue | null>(null)

export interface ResponsiveDropdownMenuProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> {
  readonly responsive?:
    ResponsiveOverlayInput<"dropdown", TBreakpoint> | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: ResponsiveDropdownMenuChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<ResponsiveDropdownMenuActions | null> | undefined
  readonly modal?:
    ResponsiveModalProp<ResponsiveDropdownMenuSurface> | undefined
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly loopFocus?: boolean | undefined
  readonly highlightItemOnHover?: boolean | undefined
  readonly orientation?: MenuPrimitive.Root.Orientation | undefined
  readonly disabled?: boolean | undefined
  readonly closeParentOnEsc?: boolean | undefined
  readonly onItemHighlighted?:
    MenuPrimitive.Root.Props["onItemHighlighted"] | undefined
  readonly drawerProps?: ResponsiveDropdownMenuDrawerProps | undefined
  readonly sheetProps?: ResponsiveDropdownMenuSheetProps | undefined
  readonly children?:
    ReactNode | ResponsiveOverlayPayloadRenderFn<Payload> | undefined
}

/**
 * 3-way responsive menu adapting across `"dropdown"` Native Surface, Action
 * Sheet Drawer, and Action Sheet Sheet while wrapping unmodified host
 * shadcn/ui Base UI `DropdownMenu`, `Drawer`, and `Sheet` primitives.
 */
export function ResponsiveDropdownMenu<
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
  loopFocus,
  highlightItemOnHover,
  orientation,
  disabled = false,
  closeParentOnEsc,
  onItemHighlighted,
  drawerProps,
  sheetProps,
  children,
}: ResponsiveDropdownMenuProps<Payload, TBreakpoint>) {
  const { inlineTriggerIds, registerInlineTrigger } = useInlineTriggerRegistry()
  const handleSnapshot = useResponsiveOverlayHandleSnapshot(handle)
  const primitiveHandleBridge = useOverlayPrimitiveHandleBridge<Payload>(handle)
  const drilldownController = useActionSheetDrilldownController()

  const controller = useResponsiveOverlayController<
    ResponsiveDropdownMenuSurface,
    ResponsiveDropdownMenuChangeEventDetails,
    Payload,
    TBreakpoint
  >({
    responsive,
    nativeSurface: "dropdown",
    open,
    defaultOpen,
    onOpenChange,
    modal,
    defaultModal: true,
    handle,
    triggerId,
    drawerSnapPoints: drawerProps,
    componentName: "ResponsiveDropdownMenu",
    actionsRef,
    primitiveHandleAdapter: primitiveHandleBridge.adapter,
  })

  const { resolved, onOpenChange: controllerOnOpenChange } = controller
  const surface = resolved.surface
  const edge = "edge" in resolved ? resolved.edge : undefined
  const closeOverlay = controller.contextValue.actions.close

  const menuHandle =
    handle !== undefined && surface === "dropdown"
      ? handle.getPrimitiveHandle("dropdown", () =>
          MenuPrimitive.createHandle(),
        )
      : undefined
  const drawerHandle =
    handle !== undefined && surface === "drawer"
      ? handle.getPrimitiveHandle("drawer", () =>
          DrawerPrimitive.createHandle(),
        )
      : undefined
  const sheetHandle =
    handle !== undefined && surface === "sheet"
      ? handle.getPrimitiveHandle("sheet", () => DialogPrimitive.createHandle())
      : undefined

  const activePrimitiveHandle =
    menuHandle ?? drawerHandle ?? sheetHandle ?? null

  useSyncOverlayPrimitiveHandle(primitiveHandleBridge, activePrimitiveHandle, {
    anchored: surface === "dropdown",
    inlineTriggerIds,
  })

  // Reset open Sheet drill-down levels strictly on live Breakpoint Surface swaps
  // (never on initial mount, preserving `defaultOpen`/`open={true}` submenus).
  useSafeDrilldownReset(drilldownController, surface)

  const resolvedDropdownAnchorId =
    handle !== undefined && surface === "dropdown"
      ? resolveDropdownMenuAnchorTriggerId(
          controller.triggerId,
          handle.getTriggerIds(),
          inlineTriggerIds,
        )
      : controller.triggerId

  const canAnchorDropdown =
    handle === undefined ||
    surface !== "dropdown" ||
    resolvedDropdownAnchorId !== null

  // Guard unanchored or missing-trigger opens on anchored "dropdown" Surface
  // (including live Drawer/Sheet -> Dropdown resizes) post-commit so sibling
  // detached triggers register before checking and Base UI never throws.
  useEffect(() => {
    if (handle === undefined || surface !== "dropdown" || !controller.open) {
      return
    }
    const anchorId = resolveDropdownMenuAnchorTriggerId(
      controller.triggerId,
      handle.getTriggerIds(),
      inlineTriggerIds,
    )
    if (anchorId !== null) {
      return
    }
    if (isDevEnvironment()) {
      console.warn(
        '[shadcn-extended] ResponsiveDropdownMenu: Cannot open anchored "dropdown" Surface without a mounted trigger. Pass a mounted trigger id to `handle.open(triggerId)` or mount a single trigger as fallback; closing gracefully.',
      )
    }
    closeOverlay()
  }, [
    closeOverlay,
    controller.open,
    controller.triggerId,
    handle,
    handleSnapshot.triggerCount,
    inlineTriggerIds,
    surface,
  ])

  const handleDrawerOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: DrawerPrimitive.Root.ChangeEventDetails,
    ) => {
      if (disabled && nextOpen) {
        eventDetails.cancel()
        return
      }
      controllerOnOpenChange(nextOpen, eventDetails)
    },
    [controllerOnOpenChange, disabled],
  )

  const handleSheetOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: DialogPrimitive.Root.ChangeEventDetails,
    ) => {
      if (disabled && nextOpen) {
        eventDetails.cancel()
        return
      }
      drilldownController.handleSheetOpenChange(
        nextOpen,
        eventDetails,
        controllerOnOpenChange,
      )
    },
    [controllerOnOpenChange, disabled, drilldownController],
  )

  const internalContextValue =
    useMemo<ResponsiveDropdownMenuInternalContextValue>(
      () => ({
        hasHandle: handle !== undefined,
        disabled,
        registerInlineTrigger,
      }),
      [disabled, handle, registerInlineTrigger],
    )

  const renderedChildren = controller.renderPayloadChildren(children)

  const dropdownOpen =
    surface === "dropdown" && !canAnchorDropdown ? false : controller.open
  const adaptedOpen = disabled ? false : controller.open
  const dropdownTriggerId =
    handle !== undefined ? resolvedDropdownAnchorId : controller.triggerId

  return (
    <ResponsiveDropdownMenuInternalContext value={internalContextValue}>
      <ResponsiveOverlayProvider value={controller.contextValue}>
        <ResponsiveMenuProvider
          surface={surface}
          edge={edge}
          open={surface === "dropdown" ? dropdownOpen : adaptedOpen}
          loopFocus={loopFocus}
          closeAll={closeOverlay}
          drilldownController={drilldownController}
        >
          {surface === "dropdown" ? (
            <DropdownMenu
              open={dropdownOpen}
              modal={resolveDropdownMenuModal(controller.modal)}
              onOpenChange={controller.onOpenChange}
              onOpenChangeComplete={onOpenChangeComplete}
              actionsRef={controller.actionsRef}
              handle={menuHandle}
              triggerId={dropdownTriggerId}
              defaultTriggerId={defaultTriggerId}
              loopFocus={loopFocus}
              highlightItemOnHover={highlightItemOnHover}
              orientation={orientation}
              disabled={disabled}
              closeParentOnEsc={closeParentOnEsc}
              onItemHighlighted={onItemHighlighted}
            >
              {renderedChildren}
            </DropdownMenu>
          ) : surface === "drawer" ? (
            <Drawer
              open={adaptedOpen}
              modal={controller.modal}
              swipeDirection={resolved.swipeDirection}
              showSwipeHandle={drawerProps?.showSwipeHandle}
              disablePointerDismissal={drawerProps?.disablePointerDismissal}
              onOpenChange={handleDrawerOpenChange}
              onOpenChangeComplete={onOpenChangeComplete}
              actionsRef={controller.actionsRef}
              handle={drawerHandle}
              triggerId={controller.triggerId}
              defaultTriggerId={defaultTriggerId}
              {...controller.snapPointsProps}
            >
              {renderedChildren}
            </Drawer>
          ) : (
            <Sheet
              open={adaptedOpen}
              modal={controller.modal}
              disablePointerDismissal={sheetProps?.disablePointerDismissal}
              onOpenChange={handleSheetOpenChange}
              onOpenChangeComplete={onOpenChangeComplete}
              actionsRef={controller.actionsRef}
              handle={sheetHandle}
              triggerId={controller.triggerId}
              defaultTriggerId={defaultTriggerId}
            >
              {renderedChildren}
            </Sheet>
          )}
        </ResponsiveMenuProvider>
      </ResponsiveOverlayProvider>
    </ResponsiveDropdownMenuInternalContext>
  )
}

export type ResponsiveDropdownMenuPortalProps = MenuPrimitive.Portal.Props

/**
 * Delegates to host `DropdownMenuPortal` on `"dropdown"` and passes children
 * through as a fragment on Drawer and Sheet Surfaces.
 */
export function ResponsiveDropdownMenuPortal({
  children,
  ...props
}: ResponsiveDropdownMenuPortalProps) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()

  if (state.surface === "dropdown") {
    return <DropdownMenuPortal {...props}>{children}</DropdownMenuPortal>
  }

  return <>{children}</>
}

export interface ResponsiveDropdownMenuTriggerProps<Payload = unknown>
  extends
    Omit<
      MenuPrimitive.Trigger.Props<Payload>,
      "handle" | "className" | "style" | "render" | "ref"
    >,
    ResponsiveDropdownMenuHoverProps {
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
  readonly ref?: Ref<HTMLButtonElement> | undefined
  readonly className?:
    | string
    | ((state: ResponsiveDropdownMenuTriggerState) => string | undefined)
    | undefined
  readonly style?:
    | CSSProperties
    | ((state: ResponsiveDropdownMenuTriggerState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, ResponsiveDropdownMenuTriggerState>
    | undefined
}

/**
 * Trigger button for `ResponsiveDropdownMenu` supporting inline and detached
 * `handle` usage across all three Surfaces. Hover props apply strictly on
 * `"dropdown"` and are stripped on Drawer and Sheet.
 */
export function ResponsiveDropdownMenuTrigger<Payload = unknown>({
  handle: handleProp,
  id: idProp,
  payload,
  disabled: disabledProp,
  openOnHover,
  delay,
  closeDelay,
  ref,
  ...props
}: ResponsiveDropdownMenuTriggerProps<Payload>) {
  const overlayContext = useOptionalResponsiveOverlay()
  const internalContext = use(ResponsiveDropdownMenuInternalContext)
  const detachedSnapshot = useResponsiveOverlayHandleSnapshot(handleProp)
  const {
    triggerId: effectiveId,
    triggerRef: mergedRef,
    isDetached,
  } = useDetachedOverlayTrigger<Payload, HTMLButtonElement>({
    handle: handleProp,
    id: idProp,
    payload,
    overlayContext,
    userRef: ref,
    registerInlineTrigger: internalContext?.hasHandle
      ? internalContext.registerInlineTrigger
      : undefined,
  })

  if (overlayContext === null && handleProp === undefined) {
    throw new Error(
      "ResponsiveDropdownMenuTrigger must be used within ResponsiveDropdownMenu or provided with a handle.",
    )
  }

  const { surface: activeSurface, edge: activeEdge } =
    resolveOverlayTriggerSurface({
      isDetached,
      overlayContext,
      handleSnapshot: detachedSnapshot,
      isSurface: isResponsiveDropdownMenuSurface,
      fallbackSurface: "dropdown",
    })

  const effectiveDisabled = Boolean(
    disabledProp || (!isDetached && internalContext?.disabled),
  )

  if (activeSurface === "dropdown") {
    const menuHandle =
      handleProp !== undefined
        ? handleProp.getPrimitiveHandle("dropdown", () =>
            MenuPrimitive.createHandle(),
          )
        : undefined

    return (
      <DropdownMenuTrigger
        ref={mergedRef}
        id={effectiveId}
        handle={menuHandle}
        payload={payload}
        disabled={effectiveDisabled}
        openOnHover={openOnHover}
        delay={delay}
        closeDelay={closeDelay}
        data-surface="dropdown"
        {...props}
      />
    )
  }

  if (activeSurface === "drawer") {
    const drawerHandle =
      handleProp !== undefined
        ? handleProp.getPrimitiveHandle("drawer", () =>
            DrawerPrimitive.createHandle(),
          )
        : undefined

    return (
      <DrawerTrigger
        ref={mergedRef}
        id={effectiveId}
        handle={drawerHandle}
        payload={payload}
        disabled={effectiveDisabled}
        data-surface="drawer"
        data-edge={activeEdge}
        {...props}
      />
    )
  }

  const sheetHandle =
    handleProp !== undefined
      ? handleProp.getPrimitiveHandle("sheet", () =>
          DialogPrimitive.createHandle(),
        )
      : undefined

  return (
    <SheetTrigger
      ref={mergedRef}
      id={effectiveId}
      handle={sheetHandle}
      payload={payload}
      disabled={effectiveDisabled}
      data-surface="sheet"
      data-edge={activeEdge}
      {...props}
    />
  )
}

export interface ResponsiveDropdownMenuContentProps
  extends
    Omit<ComponentProps<"div">, "className" | "style" | "ref">,
    ResponsiveDropdownMenuPositioningProps {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly showCloseButton?: boolean | undefined
  readonly initialFocus?: DrawerPrimitive.Popup.Props["initialFocus"]
  readonly finalFocus?: ResponsiveOverlayFinalFocus
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: ResponsiveDropdownMenuPopupState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, ResponsiveDropdownMenuPopupState>
    | undefined
}

/**
 * Adaptive content container for `ResponsiveDropdownMenu`:
 * - `"dropdown"`: delegates to host `DropdownMenuContent` with `w-auto`
 *   (compensating upstream `shadcn-ui/ui#12330`) and positioning props.
 * - `"drawer"` & `"sheet"`: delegates to `ActionSheetSurfaceContent` with
 *   portal-backed leading/trailing chrome slots, `useTitleRegistry()` wiring,
 *   and single-portal Sheet drill-down navigation.
 */
export function ResponsiveDropdownMenuContent({
  align = "start",
  alignOffset = 0,
  side = "bottom",
  sideOffset = 4,
  showCloseButton = true,
  initialFocus,
  finalFocus,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  style,
  render,
  ref,
  children,
  ...props
}: ResponsiveDropdownMenuContentProps) {
  const { state, meta } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()

  if (state.surface === "dropdown") {
    const dropdownAriaProps = {
      ...(ariaLabel !== undefined ? { "aria-label": ariaLabel } : {}),
      ...(ariaLabelledBy !== undefined
        ? { "aria-labelledby": ariaLabelledBy }
        : {}),
    }

    return (
      <DropdownMenuContent
        ref={ref}
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        finalFocus={meta.resolveFinalFocus(finalFocus)}
        data-surface="dropdown"
        className={cn("w-auto", className)}
        style={style}
        render={render}
        {...dropdownAriaProps}
        {...props}
      >
        {children}
      </DropdownMenuContent>
    )
  }

  return (
    <ActionSheetSurfaceContent
      ref={ref}
      showCloseButton={showCloseButton}
      componentName="ResponsiveDropdownMenu"
      innerDataSlot="responsive-dropdown-menu-inner"
      bodyDataSlot="responsive-dropdown-menu-body"
      initialFocus={initialFocus}
      finalFocus={finalFocus}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      className={className}
      style={style}
      render={render}
      {...props}
    >
      {children}
    </ActionSheetSurfaceContent>
  )
}

export type ResponsiveDropdownMenuGroupProps = ComponentProps<"div">

export function ResponsiveDropdownMenuGroup({
  className,
  ...props
}: ResponsiveDropdownMenuGroupProps) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuGroup
        data-surface="dropdown"
        className={className}
        {...props}
      />
    )
  }

  return <ActionSheetGroup className={className} {...props} />
}

export interface ResponsiveDropdownMenuLabelProps extends ComponentProps<"div"> {
  readonly inset?: boolean | undefined
}

export function ResponsiveDropdownMenuLabel({
  className,
  inset,
  ...props
}: ResponsiveDropdownMenuLabelProps) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuLabel
        data-surface="dropdown"
        inset={inset}
        className={className}
        {...props}
      />
    )
  }

  return <ActionSheetLabel inset={inset} className={className} {...props} />
}

export interface ResponsiveDropdownMenuItemState {
  readonly disabled: boolean
}

export interface ResponsiveDropdownMenuSelectableItemState {
  readonly checked: boolean
  readonly disabled: boolean
}

export interface ResponsiveDropdownMenuSubTriggerState {
  readonly open: boolean
  readonly disabled: boolean
}

export interface ResponsiveDropdownMenuItemProps extends Omit<
  HTMLAttributes<HTMLElement>,
  "className" | "style" | "onClick"
> {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly inset?: boolean | undefined
  readonly variant?: "default" | "destructive" | undefined
  readonly disabled?: boolean | undefined
  readonly closeOnClick?: boolean | undefined
  readonly label?: string | undefined
  readonly nativeButton?: boolean | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
  readonly className?: string | undefined
  readonly style?: CSSProperties | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, ResponsiveDropdownMenuItemState>
    | undefined
}

export function ResponsiveDropdownMenuItem({
  className,
  style,
  inset,
  variant = "default",
  disabled,
  closeOnClick,
  label,
  nativeButton,
  onClick,
  render,
  ref,
  ...props
}: ResponsiveDropdownMenuItemProps) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()
  const mergedRef = useMergedRefs(ref)
  const elementRef = ref !== undefined ? mergedRef : undefined

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuItem
        ref={elementRef}
        data-surface="dropdown"
        inset={inset}
        variant={variant}
        disabled={disabled}
        closeOnClick={closeOnClick}
        label={label}
        nativeButton={nativeButton}
        onClick={onClick}
        className={className}
        style={style}
        render={render}
        {...props}
      />
    )
  }

  return (
    <ActionSheetItem
      ref={elementRef}
      inset={inset}
      variant={variant}
      disabled={disabled}
      closeOnClick={closeOnClick}
      onClick={onClick}
      className={className}
      style={style}
      render={render}
      {...props}
    />
  )
}

export interface ResponsiveDropdownMenuCheckboxItemProps extends Omit<
  HTMLAttributes<HTMLElement>,
  "onClick"
> {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly checked?: boolean | undefined
  readonly defaultChecked?: boolean | undefined
  readonly onCheckedChange?:
    | ((
        checked: boolean,
        eventDetails?:
          | MenuPrimitive.CheckboxItem.ChangeEventDetails
          | MouseEvent<HTMLButtonElement>,
      ) => void)
    | undefined
  readonly closeOnClick?: boolean | undefined
  readonly inset?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly label?: string | undefined
  readonly nativeButton?: boolean | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, ResponsiveDropdownMenuSelectableItemState>
    | undefined
}

export function ResponsiveDropdownMenuCheckboxItem({
  className,
  children,
  checked,
  defaultChecked,
  onCheckedChange,
  closeOnClick,
  inset,
  disabled,
  label,
  nativeButton,
  onClick,
  render,
  ref,
  ...props
}: ResponsiveDropdownMenuCheckboxItemProps) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()
  const mergedRef = useMergedRefs(ref)
  const elementRef = ref !== undefined ? mergedRef : undefined

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuCheckboxItem
        ref={elementRef}
        data-surface="dropdown"
        checked={checked}
        defaultChecked={defaultChecked}
        onCheckedChange={onCheckedChange}
        closeOnClick={closeOnClick}
        inset={inset}
        disabled={disabled}
        label={label}
        nativeButton={nativeButton}
        onClick={onClick}
        render={render}
        className={className}
        {...props}
      >
        {children}
      </DropdownMenuCheckboxItem>
    )
  }

  return (
    <ActionSheetCheckboxItem
      ref={elementRef}
      checked={checked}
      defaultChecked={defaultChecked}
      onCheckedChange={onCheckedChange}
      closeOnClick={closeOnClick}
      inset={inset}
      disabled={disabled}
      onClick={onClick}
      render={render}
      className={className}
      {...props}
    >
      {children}
    </ActionSheetCheckboxItem>
  )
}

export interface ResponsiveDropdownMenuRadioGroupProps extends ComponentProps<"div"> {
  readonly value?: string | undefined
  readonly defaultValue?: string | undefined
  readonly onValueChange?:
    | ((
        value: string,
        eventDetails?:
          | MenuPrimitive.RadioGroup.ChangeEventDetails
          | MouseEvent<HTMLButtonElement>,
      ) => void)
    | undefined
  readonly disabled?: boolean | undefined
}

export function ResponsiveDropdownMenuRadioGroup({
  className,
  value,
  defaultValue,
  onValueChange,
  disabled,
  ...props
}: ResponsiveDropdownMenuRadioGroupProps) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuRadioGroup
        data-surface="dropdown"
        value={value}
        defaultValue={defaultValue}
        onValueChange={onValueChange}
        disabled={disabled}
        className={className}
        {...props}
      />
    )
  }

  return (
    <ActionSheetRadioGroup
      value={value}
      defaultValue={defaultValue}
      onValueChange={onValueChange}
      disabled={disabled}
      className={className}
      {...props}
    />
  )
}

export interface ResponsiveDropdownMenuRadioItemProps extends Omit<
  HTMLAttributes<HTMLElement>,
  "onClick"
> {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly value: string
  readonly closeOnClick?: boolean | undefined
  readonly inset?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly label?: string | undefined
  readonly nativeButton?: boolean | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, ResponsiveDropdownMenuSelectableItemState>
    | undefined
}

export function ResponsiveDropdownMenuRadioItem({
  className,
  children,
  value,
  closeOnClick,
  inset,
  disabled,
  label,
  nativeButton,
  onClick,
  render,
  ref,
  ...props
}: ResponsiveDropdownMenuRadioItemProps) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()
  const mergedRef = useMergedRefs(ref)
  const elementRef = ref !== undefined ? mergedRef : undefined

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuRadioItem
        ref={elementRef}
        data-surface="dropdown"
        value={value}
        closeOnClick={closeOnClick}
        inset={inset}
        disabled={disabled}
        label={label}
        nativeButton={nativeButton}
        onClick={onClick}
        render={render}
        className={className}
        {...props}
      >
        {children}
      </DropdownMenuRadioItem>
    )
  }

  return (
    <ActionSheetRadioItem
      ref={elementRef}
      value={value}
      closeOnClick={closeOnClick}
      inset={inset}
      disabled={disabled}
      onClick={onClick}
      render={render}
      className={className}
      {...props}
    >
      {children}
    </ActionSheetRadioItem>
  )
}

export type ResponsiveDropdownMenuSeparatorProps = MenuPrimitive.Separator.Props

export function ResponsiveDropdownMenuSeparator({
  className,
  ...props
}: ResponsiveDropdownMenuSeparatorProps) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuSeparator
        data-surface="dropdown"
        className={className}
        {...props}
      />
    )
  }

  return <ActionSheetSeparator className={className} {...props} />
}

export type ResponsiveDropdownMenuShortcutProps = ComponentProps<"span">

/**
 * Keyboard shortcut hint:
 * - `"dropdown"` & `"sheet"`: hidden via pure CSS `[@media(any-hover:none)]:hidden`
 *   (preventing hydration mismatches while staying visible on hybrid iPad +
 *   Magic Keyboard hardware per ADR-0003).
 * - `"drawer"`: omitted (`null`).
 */
export function ResponsiveDropdownMenuShortcut({
  className,
  ...props
}: ResponsiveDropdownMenuShortcutProps) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuShortcut
        data-surface="dropdown"
        className={cn("[@media(any-hover:none)]:hidden", className)}
        {...props}
      />
    )
  }

  return <ActionSheetShortcut className={className} {...props} />
}

export interface ResponsiveDropdownMenuSubProps extends Omit<
  MenuPrimitive.SubmenuRoot.Props,
  "onOpenChange"
> {
  readonly id?: string | undefined
  readonly title?: ReactNode | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails?: MenuPrimitive.SubmenuRoot.ChangeEventDetails,
      ) => void)
    | undefined
}

export function ResponsiveDropdownMenuSub({
  id,
  title,
  open,
  defaultOpen,
  onOpenChange,
  closeParentOnEsc,
  loopFocus,
  highlightItemOnHover,
  orientation,
  disabled,
  onOpenChangeComplete,
  onItemHighlighted,
  actionsRef,
  children,
}: ResponsiveDropdownMenuSubProps) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuSub
        open={open}
        defaultOpen={defaultOpen}
        onOpenChange={onOpenChange}
        closeParentOnEsc={closeParentOnEsc}
        loopFocus={loopFocus}
        highlightItemOnHover={highlightItemOnHover}
        orientation={orientation}
        disabled={disabled}
        onOpenChangeComplete={onOpenChangeComplete}
        onItemHighlighted={onItemHighlighted}
        actionsRef={actionsRef}
      >
        {children}
      </DropdownMenuSub>
    )
  }

  return (
    <ActionSheetSub
      id={id}
      title={title}
      open={open}
      defaultOpen={defaultOpen}
      disabled={disabled}
      loopFocus={loopFocus}
      onOpenChange={onOpenChange}
    >
      {children}
    </ActionSheetSub>
  )
}

export interface ResponsiveDropdownMenuSubTriggerProps extends Omit<
  HTMLAttributes<HTMLElement>,
  "onClick"
> {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly inset?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly label?: string | undefined
  readonly nativeButton?: boolean | undefined
  readonly openOnHover?: boolean | undefined
  readonly delay?: number | undefined
  readonly closeDelay?: number | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, ResponsiveDropdownMenuSubTriggerState>
    | undefined
}

export function ResponsiveDropdownMenuSubTrigger({
  className,
  children,
  inset,
  disabled,
  label,
  nativeButton,
  openOnHover,
  delay,
  closeDelay,
  onClick,
  render,
  ref,
  ...props
}: ResponsiveDropdownMenuSubTriggerProps) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()
  const mergedRef = useMergedRefs(ref)
  const elementRef = ref !== undefined ? mergedRef : undefined

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuSubTrigger
        ref={elementRef}
        data-surface="dropdown"
        inset={inset}
        disabled={disabled}
        label={label}
        nativeButton={nativeButton}
        openOnHover={openOnHover}
        delay={delay}
        closeDelay={closeDelay}
        onClick={onClick}
        render={render}
        className={className}
        {...props}
      >
        {children}
      </DropdownMenuSubTrigger>
    )
  }

  return (
    <ActionSheetSubTrigger
      ref={elementRef}
      inset={inset}
      disabled={disabled}
      onClick={onClick}
      render={render}
      className={className}
      {...props}
    >
      {children}
    </ActionSheetSubTrigger>
  )
}

export interface ResponsiveDropdownMenuSubContentProps
  extends
    Omit<ComponentProps<"div">, "title" | "ref">,
    ResponsiveDropdownMenuPositioningProps {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly title?: ReactNode | undefined
  readonly backLabel?: string | undefined
  readonly finalFocus?: ResponsiveOverlayFinalFocus
}

export function ResponsiveDropdownMenuSubContent({
  align = "start",
  alignOffset = -3,
  side = "right",
  sideOffset = 0,
  title,
  backLabel,
  finalFocus,
  className,
  children,
  ref,
  ...props
}: ResponsiveDropdownMenuSubContentProps) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()

  if (state.surface === "dropdown") {
    return (
      <DropdownMenuSubContent
        ref={ref}
        data-surface="dropdown"
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        finalFocus={finalFocus}
        className={className}
        {...props}
      >
        {children}
      </DropdownMenuSubContent>
    )
  }

  return (
    <ActionSheetSubContent
      ref={ref}
      title={title}
      backLabel={backLabel}
      finalFocus={finalFocus}
      className={className}
      {...props}
    >
      {children}
    </ActionSheetSubContent>
  )
}

// ---------------------------------------------------------------------------
// Opt-in Action Sheet Composition Helpers
// ---------------------------------------------------------------------------

export type ResponsiveDropdownMenuHeaderProps = Omit<
  ActionSheetHeaderProps,
  "surface" | "edge"
>

export function ResponsiveDropdownMenuHeader(
  props: ResponsiveDropdownMenuHeaderProps,
) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()
  if (state.surface === "dropdown") {
    return null
  }
  return <ActionSheetHeader {...props} />
}

export type ResponsiveDropdownMenuTitleProps = Omit<
  ActionSheetTitleProps,
  "surface" | "edge"
>

export function ResponsiveDropdownMenuTitle(
  props: ResponsiveDropdownMenuTitleProps,
) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()
  if (state.surface === "dropdown") {
    return null
  }
  return <ActionSheetTitle {...props} />
}

export type ResponsiveDropdownMenuDescriptionProps = Omit<
  ActionSheetDescriptionProps,
  "surface" | "edge"
>

export function ResponsiveDropdownMenuDescription(
  props: ResponsiveDropdownMenuDescriptionProps,
) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()
  if (state.surface === "dropdown") {
    return null
  }
  return <ActionSheetDescription {...props} />
}

export type ResponsiveDropdownMenuFooterProps = Omit<
  ActionSheetFooterProps,
  "surface" | "edge"
>

export function ResponsiveDropdownMenuFooter(
  props: ResponsiveDropdownMenuFooterProps,
) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()
  if (state.surface === "dropdown") {
    return null
  }
  return <ActionSheetFooter {...props} />
}

export type ResponsiveDropdownMenuCloseProps = Omit<
  ActionSheetCloseProps,
  "surface" | "edge"
>

/**
 * Dismiss button for `ResponsiveDropdownMenu`:
 * - `"dropdown"`: delegates to `ActionSheetClose` (`closeAll()`, `nativeButton={false}` support).
 * - `"drawer"`: delegates to host `DrawerClose`.
 * - `"sheet"`: delegates to host `SheetClose`.
 */
export function ResponsiveDropdownMenuClose(
  props: ResponsiveDropdownMenuCloseProps,
) {
  const { state } = useResponsiveOverlay<ResponsiveDropdownMenuSurface>()

  if (state.surface === "dropdown") {
    return (
      <ActionSheetClose
        surface="dropdown"
        data-slot="responsive-dropdown-menu-close"
        {...props}
      />
    )
  }

  return <ActionSheetClose {...props} />
}
