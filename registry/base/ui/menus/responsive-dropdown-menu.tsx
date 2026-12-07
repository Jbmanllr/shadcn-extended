"use client"

import type {
  ComponentProps,
  CSSProperties,
  ReactElement,
  ReactNode,
  Ref,
  RefObject,
} from "react"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { Menu as MenuPrimitive } from "@base-ui/react/menu"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"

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
  ResponsiveAdaptedMenuRoot,
  useMenuAdaptedOpenChangeHandlers,
  useResponsiveMenuDisabled,
  type ActionSheetPopupState,
} from "@/components/ui/responsive-action-sheet"
import { useDrilldownController } from "@/components/ui/responsive-drilldown"
import {
  NativeMenuContentSurface,
  createResponsiveMenuParts,
  type ResponsiveMenuCloseProps,
  type ResponsiveMenuDescriptionProps,
  type ResponsiveMenuFooterProps,
  type ResponsiveMenuHeaderProps,
  type ResponsiveMenuItemState,
  type ResponsiveMenuSelectableItemState,
  type ResponsiveMenuSubContentState,
  type ResponsiveMenuSubTriggerState,
  type ResponsiveMenuTitleProps,
} from "@/components/ui/responsive-menu-parts"
import {
  ResponsiveAdaptedOverlayTrigger,
  resolveOverlayTriggerSurface,
  toBooleanModal,
  useAnchoredOverlayController,
  useDetachedOverlayTrigger,
  useOptionalResponsiveOverlayActions,
  useOptionalResponsiveOverlaySurface,
  useResponsiveOverlayActions,
  useResponsiveOverlaySurface,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveOverlayPrimitiveActions,
  type ResponsiveSheetOptions,
  type ResponsiveShowCloseButton,
} from "@/components/ui/responsive-overlay"
import type {
  Breakpoint,
  ResponsiveModalProp,
  ResponsiveOverlayInput,
} from "@/lib/responsive-engine"
import {
  useResponsiveOverlayHandleSurface,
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

export type ResponsiveDropdownMenuActions = ResponsiveOverlayPrimitiveActions

export type ResponsiveDropdownMenuDrawerProps = ResponsiveDrawerOptions

export type ResponsiveDropdownMenuSheetProps = ResponsiveSheetOptions

export type ResponsiveDropdownMenuPopupState = ActionSheetPopupState

export interface ResponsiveDropdownMenuTriggerState {
  readonly disabled: boolean
  readonly open: boolean
}

/**
 * Anchoring/positioning props applied exclusively on the `"dropdown"`
 * **Native Surface**. **Drawer** and **Sheet** anchoring is configured via
 * `responsive` **Edge Direction**.
 */
export type ResponsiveDropdownMenuPositioningProps = Pick<
  MenuPrimitive.Positioner.Props,
  "align" | "alignOffset" | "side" | "sideOffset"
>

/**
 * Hover-open props applied exclusively on the `"dropdown"` **Native Surface**;
 * ignored on `"drawer"` and `"sheet"`.
 */
export type ResponsiveDropdownMenuHoverProps = Pick<
  MenuPrimitive.Trigger.Props,
  "openOnHover" | "delay" | "closeDelay"
>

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
  /** Applied exclusively on the `"dropdown"` **Native Surface**; ignored on `"drawer"` and `"sheet"`. */
  readonly highlightItemOnHover?: boolean | undefined
  /** Roving orientation applied exclusively on the `"dropdown"` **Native Surface**; adapted `"drawer"` and `"sheet"` menus are always vertical. */
  readonly orientation?: MenuPrimitive.Root.Orientation | undefined
  readonly disabled?: boolean | undefined
  readonly closeParentOnEsc?: boolean | undefined
  /** Highlight callback fired exclusively on the `"dropdown"` **Native Surface**; ignored on `"drawer"` and `"sheet"`. */
  readonly onItemHighlighted?:
    MenuPrimitive.Root.Props["onItemHighlighted"] | undefined
  /** Options applied exclusively when resolved to the `"drawer"` **Surface**. */
  readonly drawerProps?: ResponsiveDropdownMenuDrawerProps | undefined
  /** Options applied exclusively when resolved to the `"sheet"` **Surface**. */
  readonly sheetProps?: ResponsiveDropdownMenuSheetProps | undefined
  readonly children?:
    ReactNode | ResponsiveOverlayPayloadRenderFn<Payload> | undefined
}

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
  const drilldownController = useDrilldownController()
  const {
    controller,
    nativeHandle: menuHandle,
    drawerHandle,
    sheetHandle,
    anchoredOpen: dropdownOpen,
    anchoredTriggerId: dropdownTriggerId,
  } = useAnchoredOverlayController<
    ResponsiveDropdownMenuSurface,
    ResponsiveDropdownMenuChangeEventDetails,
    Payload,
    TBreakpoint,
    ResponsiveDropdownMenuSurface,
    MenuPrimitive.Handle<Payload>
  >({
    responsive,
    nativeSurface: "dropdown",
    open,
    defaultOpen,
    onOpenChange,
    disabled,
    modal,
    defaultModal: true,
    handle,
    triggerId,
    defaultTriggerId,
    drawerSnapPoints: drawerProps,
    componentName: "ResponsiveDropdownMenu",
    actionsRef,
    getNativeHandle: (overlayHandle) =>
      overlayHandle.getPrimitiveHandle("dropdown", () =>
        MenuPrimitive.createHandle<Payload>(),
      ),
  })

  const { resolved, onOpenChange: controllerOnOpenChange } = controller
  const closeOverlay = controller.contextValue.actions.close

  const renderedChildren = controller.renderPayloadChildren(children)

  const { handleDrawerOpenChange, handleSheetOpenChange } =
    useMenuAdaptedOpenChangeHandlers<
      DrawerPrimitive.Root.ChangeEventDetails,
      DialogPrimitive.Root.ChangeEventDetails
    >({
      disabled,
      drilldownController,
      onOpenChange: controllerOnOpenChange,
      isOpenControlled: open !== undefined,
      open: controller.open,
      closeParentOnEsc,
    })

  return (
    <ResponsiveAdaptedMenuRoot
      overlayContextValue={controller.contextValue}
      surface={resolved.surface}
      edge={resolved.surface === "dropdown" ? undefined : resolved.edge}
      open={resolved.surface === "dropdown" ? dropdownOpen : controller.open}
      modal={controller.modal}
      swipeDirection={
        resolved.surface === "drawer" ? resolved.swipeDirection : undefined
      }
      loopFocus={loopFocus}
      closeParentOnEsc={closeParentOnEsc}
      disabled={disabled}
      isOpenControlled={open !== undefined}
      closeAll={closeOverlay}
      drilldownController={drilldownController}
      drawerProps={drawerProps}
      sheetProps={sheetProps}
      onDrawerOpenChange={handleDrawerOpenChange}
      onSheetOpenChange={handleSheetOpenChange}
      onOpenChangeComplete={onOpenChangeComplete}
      actionsRef={controller.actionsRef}
      drawerHandle={drawerHandle}
      sheetHandle={sheetHandle}
      triggerId={controller.triggerId}
      defaultTriggerId={defaultTriggerId}
      snapPointsProps={controller.snapPointsProps}
    >
      {resolved.surface === "dropdown" ? (
        <DropdownMenu
          open={dropdownOpen}
          modal={toBooleanModal(controller.modal)}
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
      ) : (
        renderedChildren
      )}
    </ResponsiveAdaptedMenuRoot>
  )
}

/**
 * Props for `ResponsiveDropdownMenuTrigger`. Hover-open props (`openOnHover`,
 * `delay`, `closeDelay`) apply exclusively on the `"dropdown"` **Native Surface**
 * and are ignored on `"drawer"` and `"sheet"`.
 */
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
  const overlaySurface = useOptionalResponsiveOverlaySurface()
  const overlayActions = useOptionalResponsiveOverlayActions()
  const parentDisabled = useResponsiveMenuDisabled()
  const detachedSnapshot = useResponsiveOverlayHandleSurface(handleProp)
  const {
    triggerId: effectiveId,
    triggerRef: mergedRef,
    isDetached,
  } = useDetachedOverlayTrigger<Payload, HTMLButtonElement>({
    handle: handleProp,
    id: idProp,
    payload,
    overlayActions,
    userRef: ref,
  })

  if (overlaySurface === null && handleProp === undefined) {
    throw new Error(
      "ResponsiveDropdownMenuTrigger must be used within ResponsiveDropdownMenu or provided with a handle.",
    )
  }

  const { surface: activeSurface, edge: activeEdge } =
    resolveOverlayTriggerSurface({
      isDetached,
      overlaySurface,
      handleSnapshot: detachedSnapshot,
      isSurface: isResponsiveDropdownMenuSurface,
      fallbackSurface: "dropdown",
    })

  const effectiveDisabled = Boolean(
    disabledProp || (!isDetached && parentDisabled),
  )

  if (activeSurface === "dropdown") {
    const menuHandle =
      handleProp !== undefined
        ? handleProp.getPrimitiveHandle("dropdown", () =>
            MenuPrimitive.createHandle<Payload>(),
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

  return (
    <ResponsiveAdaptedOverlayTrigger
      surface={activeSurface}
      edge={activeEdge}
      ref={mergedRef}
      id={effectiveId}
      handle={handleProp}
      payload={payload}
      disabled={effectiveDisabled}
      {...props}
    />
  )
}

/**
 * Props for `ResponsiveDropdownMenuContent`.
 *
 * - Positioning props (`align`, `alignOffset`, `side`, `sideOffset`) apply on
 *   the native `"dropdown"` Surface only.
 * - `showCloseButton` accepts a boolean or per-Surface map for adapted
 *   `"drawer"` / `"sheet"` Surfaces (defaulting to `true` on Sheet and `false`
 *   on Drawer); `closeIcon` customizes the adapted close button icon.
 * - `className` is string-only per ADR-0002 unmodified stock host wrapping.
 */
export interface ResponsiveDropdownMenuContentProps
  extends
    Omit<ComponentProps<"div">, "className" | "style" | "ref">,
    ResponsiveDropdownMenuPositioningProps {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly showCloseButton?:
    ResponsiveShowCloseButton<"drawer" | "sheet"> | undefined
  readonly closeIcon?: ReactNode | undefined
  readonly defaultAriaLabel?: string | undefined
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

export function ResponsiveDropdownMenuContent({
  align = "start",
  alignOffset = 0,
  side = "bottom",
  sideOffset = 4,
  showCloseButton,
  closeIcon,
  defaultAriaLabel,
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
  const surfaceState =
    useResponsiveOverlaySurface<ResponsiveDropdownMenuSurface>()
  const { meta } = useResponsiveOverlayActions()

  if (surfaceState.surface === "dropdown") {
    const dropdownAriaProps = {
      ...(ariaLabel !== undefined ? { "aria-label": ariaLabel } : {}),
      ...(ariaLabelledBy !== undefined
        ? { "aria-labelledby": ariaLabelledBy }
        : {}),
    }

    // `w-auto` compensates upstream shadcn-ui/ui#12330 anchor-width clamping.
    return (
      <NativeMenuContentSurface
        as={DropdownMenuContent}
        ref={ref}
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        finalFocus={meta.resolveFinalFocus(finalFocus)}
        data-surface="dropdown"
        className={className}
        style={style}
        render={render}
        {...dropdownAriaProps}
        {...props}
      >
        {children}
      </NativeMenuContentSurface>
    )
  }

  return (
    <ActionSheetSurfaceContent
      ref={ref}
      showCloseButton={showCloseButton}
      closeIcon={closeIcon}
      defaultAriaLabel={defaultAriaLabel}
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

const dropdownMenuParts = createResponsiveMenuParts({
  nativeSurface: "dropdown",
  displayNamePrefix: "ResponsiveDropdownMenu",
  primitives: {
    Portal: DropdownMenuPortal,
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

export const ResponsiveDropdownMenuPortal = dropdownMenuParts.Portal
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

export type ResponsiveDropdownMenuPortalProps = ComponentProps<
  typeof ResponsiveDropdownMenuPortal
>
export type ResponsiveDropdownMenuGroupProps = ComponentProps<
  typeof ResponsiveDropdownMenuGroup
>
export type ResponsiveDropdownMenuLabelProps = ComponentProps<
  typeof ResponsiveDropdownMenuLabel
>
export type ResponsiveDropdownMenuItemState = ResponsiveMenuItemState
export type ResponsiveDropdownMenuSelectableItemState =
  ResponsiveMenuSelectableItemState
export type ResponsiveDropdownMenuSubTriggerState =
  ResponsiveMenuSubTriggerState
export type ResponsiveDropdownMenuSubContentState =
  ResponsiveMenuSubContentState
export type ResponsiveDropdownMenuItemProps = ComponentProps<
  typeof ResponsiveDropdownMenuItem
>
export type ResponsiveDropdownMenuCheckboxItemProps = ComponentProps<
  typeof ResponsiveDropdownMenuCheckboxItem
>
export type ResponsiveDropdownMenuRadioGroupProps = ComponentProps<
  typeof ResponsiveDropdownMenuRadioGroup
>
export type ResponsiveDropdownMenuRadioItemProps = ComponentProps<
  typeof ResponsiveDropdownMenuRadioItem
>
export type ResponsiveDropdownMenuSeparatorProps = ComponentProps<
  typeof ResponsiveDropdownMenuSeparator
>
export type ResponsiveDropdownMenuShortcutProps = ComponentProps<
  typeof ResponsiveDropdownMenuShortcut
>
export type ResponsiveDropdownMenuSubProps = ComponentProps<
  typeof ResponsiveDropdownMenuSub
>
export type ResponsiveDropdownMenuSubTriggerProps = ComponentProps<
  typeof ResponsiveDropdownMenuSubTrigger
>
export type ResponsiveDropdownMenuSubContentProps = ComponentProps<
  typeof ResponsiveDropdownMenuSubContent
>
export type ResponsiveDropdownMenuHeaderProps = ResponsiveMenuHeaderProps
export type ResponsiveDropdownMenuTitleProps = ResponsiveMenuTitleProps
export type ResponsiveDropdownMenuDescriptionProps =
  ResponsiveMenuDescriptionProps
export type ResponsiveDropdownMenuFooterProps = ResponsiveMenuFooterProps
export type ResponsiveDropdownMenuCloseProps = ResponsiveMenuCloseProps
