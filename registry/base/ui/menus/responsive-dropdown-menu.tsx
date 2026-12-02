"use client"

import {
  createContext,
  use,
  useMemo,
  type ComponentProps,
  type CSSProperties,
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
  ActionSheetSurfaceContent,
  ResponsiveMenuProvider,
  useActionSheetDrilldownController,
  useMenuAdaptedOpenChangeHandlers,
  useSafeDrilldownReset,
  type ActionSheetPopupState,
} from "@/components/ui/responsive-action-sheet"
import {
  createResponsiveMenuParts,
  type ResponsiveMenuCheckboxItemProps,
  type ResponsiveMenuCloseProps,
  type ResponsiveMenuDescriptionProps,
  type ResponsiveMenuFooterProps,
  type ResponsiveMenuGroupProps,
  type ResponsiveMenuHeaderProps,
  type ResponsiveMenuItemProps,
  type ResponsiveMenuItemState,
  type ResponsiveMenuLabelProps,
  type ResponsiveMenuRadioGroupProps,
  type ResponsiveMenuRadioItemProps,
  type ResponsiveMenuSelectableItemState,
  type ResponsiveMenuSeparatorProps,
  type ResponsiveMenuShortcutProps,
  type ResponsiveMenuSubContentProps,
  type ResponsiveMenuSubProps,
  type ResponsiveMenuSubTriggerProps,
  type ResponsiveMenuSubTriggerState,
  type ResponsiveMenuTitleProps,
} from "@/components/ui/responsive-menu-parts"
import {
  ResponsiveOverlayProvider,
  resolveAnchoredTriggerId,
  resolveOverlayTriggerSurface,
  toBooleanModal,
  useAnchoredNativeTriggerGuard,
  useDetachedOverlayTrigger,
  useInlineTriggerRegistry,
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

  const {
    resolvedAnchorTriggerId: resolvedDropdownAnchorId,
    canAnchor: canAnchorDropdown,
  } = useAnchoredNativeTriggerGuard({
    handle,
    triggerCount: handleSnapshot.triggerCount,
    isAnchoredSurface: surface === "dropdown",
    open: controller.open,
    triggerId: controller.triggerId,
    inlineTriggerIds,
    closeOverlay,
    componentName: "ResponsiveDropdownMenu",
    surfaceName: "dropdown",
  })

  const { handleDrawerOpenChange, handleSheetOpenChange } =
    useMenuAdaptedOpenChangeHandlers<
      DrawerPrimitive.Root.ChangeEventDetails,
      DialogPrimitive.Root.ChangeEventDetails
    >({
      disabled,
      drilldownController,
      onOpenChange: controllerOnOpenChange,
    })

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

export type ResponsiveDropdownMenuGroupProps = ResponsiveMenuGroupProps
export type ResponsiveDropdownMenuLabelProps = ResponsiveMenuLabelProps
export type ResponsiveDropdownMenuItemState = ResponsiveMenuItemState
export type ResponsiveDropdownMenuSelectableItemState =
  ResponsiveMenuSelectableItemState
export type ResponsiveDropdownMenuSubTriggerState =
  ResponsiveMenuSubTriggerState
export type ResponsiveDropdownMenuItemProps = ResponsiveMenuItemProps
export type ResponsiveDropdownMenuCheckboxItemProps =
  ResponsiveMenuCheckboxItemProps<MenuPrimitive.CheckboxItem.ChangeEventDetails>
export type ResponsiveDropdownMenuRadioGroupProps =
  ResponsiveMenuRadioGroupProps<MenuPrimitive.RadioGroup.ChangeEventDetails>
export type ResponsiveDropdownMenuRadioItemProps = ResponsiveMenuRadioItemProps
export type ResponsiveDropdownMenuSeparatorProps = ResponsiveMenuSeparatorProps
export type ResponsiveDropdownMenuShortcutProps = ResponsiveMenuShortcutProps
export type ResponsiveDropdownMenuSubProps = ResponsiveMenuSubProps<
  MenuPrimitive.SubmenuRoot.ChangeEventDetails,
  MenuPrimitive.Root.Actions
>
export type ResponsiveDropdownMenuSubTriggerProps =
  ResponsiveMenuSubTriggerProps
export type ResponsiveDropdownMenuSubContentProps =
  ResponsiveMenuSubContentProps
export type ResponsiveDropdownMenuHeaderProps = ResponsiveMenuHeaderProps
export type ResponsiveDropdownMenuTitleProps = ResponsiveMenuTitleProps
export type ResponsiveDropdownMenuDescriptionProps =
  ResponsiveMenuDescriptionProps
export type ResponsiveDropdownMenuFooterProps = ResponsiveMenuFooterProps
export type ResponsiveDropdownMenuCloseProps = ResponsiveMenuCloseProps

const dropdownMenuParts = createResponsiveMenuParts<
  "dropdown",
  MenuPrimitive.CheckboxItem.ChangeEventDetails,
  MenuPrimitive.RadioGroup.ChangeEventDetails,
  MenuPrimitive.SubmenuRoot.ChangeEventDetails,
  MenuPrimitive.Root.Actions
>({
  nativeSurface: "dropdown",
  nativeCloseSlot: "responsive-dropdown-menu-close",
  defaultSubContentAlignOffset: -3,
  primitives: {
    Group: DropdownMenuGroup,
    Label: DropdownMenuLabel,
    Item: DropdownMenuItem,
    CheckboxItem: DropdownMenuCheckboxItem,
    RadioGroup: DropdownMenuRadioGroup,
    RadioItem: DropdownMenuRadioItem,
    Separator: DropdownMenuSeparator,
    Shortcut: DropdownMenuShortcut,
    Sub: DropdownMenuSub,
    SubTrigger: DropdownMenuSubTrigger,
    SubContent: DropdownMenuSubContent,
  },
})

export const ResponsiveDropdownMenuGroup = dropdownMenuParts.Group
export const ResponsiveDropdownMenuLabel = dropdownMenuParts.Label
export const ResponsiveDropdownMenuItem = dropdownMenuParts.Item
export const ResponsiveDropdownMenuCheckboxItem = dropdownMenuParts.CheckboxItem
export const ResponsiveDropdownMenuRadioGroup = dropdownMenuParts.RadioGroup
export const ResponsiveDropdownMenuRadioItem = dropdownMenuParts.RadioItem
export const ResponsiveDropdownMenuSeparator = dropdownMenuParts.Separator
export const ResponsiveDropdownMenuShortcut = dropdownMenuParts.Shortcut
export const ResponsiveDropdownMenuSub = dropdownMenuParts.Sub
export const ResponsiveDropdownMenuSubTrigger = dropdownMenuParts.SubTrigger
export const ResponsiveDropdownMenuSubContent = dropdownMenuParts.SubContent
export const ResponsiveDropdownMenuHeader = dropdownMenuParts.Header
export const ResponsiveDropdownMenuTitle = dropdownMenuParts.Title
export const ResponsiveDropdownMenuDescription = dropdownMenuParts.Description
export const ResponsiveDropdownMenuFooter = dropdownMenuParts.Footer
export const ResponsiveDropdownMenuClose = dropdownMenuParts.Close
