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
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
  type DropdownMenuPortal,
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
  createResponsiveMenuCheckboxItem,
  createResponsiveMenuClose,
  createResponsiveMenuDescription,
  createResponsiveMenuFooter,
  createResponsiveMenuGroup,
  createResponsiveMenuHeader,
  createResponsiveMenuItem,
  createResponsiveMenuLabel,
  createResponsiveMenuPortal,
  createResponsiveMenuRadioGroup,
  createResponsiveMenuRadioItem,
  createResponsiveMenuSeparator,
  createResponsiveMenuShortcut,
  createResponsiveMenuSub,
  createResponsiveMenuSubContent,
  createResponsiveMenuSubTrigger,
  createResponsiveMenuTitle,
  type ResponsiveMenuCloseProps,
  type ResponsiveMenuDescriptionProps,
  type ResponsiveMenuFooterProps,
  type ResponsiveMenuHeaderProps,
  type ResponsiveMenuItemState,
  type ResponsiveMenuPartConfig,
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

export type SysthemeDropdownMenuSurface = "dropdown" | "drawer" | "sheet"

function isResponsiveDropdownMenuSurface(
  value: string | null | undefined,
): value is SysthemeDropdownMenuSurface {
  return value === "dropdown" || value === "drawer" || value === "sheet"
}

export type SysthemeDropdownMenuChangeEventDetails =
  | MenuPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails

export type SysthemeDropdownMenuActions = ResponsiveOverlayPrimitiveActions

export type SysthemeDropdownMenuDrawerProps = ResponsiveDrawerOptions

export type SysthemeDropdownMenuSheetProps = ResponsiveSheetOptions

export type SysthemeDropdownMenuPopupState = ActionSheetPopupState

export interface SysthemeDropdownMenuTriggerState {
  readonly disabled: boolean
  readonly open: boolean
}

/**
 * Anchoring/positioning props applied exclusively on the `"dropdown"`
 * **Native Surface**. **Drawer** and **Sheet** anchoring is configured via
 * `responsive` **Edge Direction**.
 */
export type SysthemeDropdownMenuPositioningProps = Pick<
  MenuPrimitive.Positioner.Props,
  "align" | "alignOffset" | "side" | "sideOffset"
>

/**
 * Hover-open props applied exclusively on the `"dropdown"` **Native Surface**;
 * ignored on `"drawer"` and `"sheet"`.
 */
export type SysthemeDropdownMenuHoverProps = Pick<
  MenuPrimitive.Trigger.Props,
  "openOnHover" | "delay" | "closeDelay"
>

export interface SysthemeDropdownMenuProps<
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
        eventDetails: SysthemeDropdownMenuChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<SysthemeDropdownMenuActions | null> | undefined
  readonly modal?: ResponsiveModalProp<SysthemeDropdownMenuSurface> | undefined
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
  readonly drawerProps?: SysthemeDropdownMenuDrawerProps | undefined
  /** Options applied exclusively when resolved to the `"sheet"` **Surface**. */
  readonly sheetProps?: SysthemeDropdownMenuSheetProps | undefined
  readonly children?:
    ReactNode | ResponsiveOverlayPayloadRenderFn<Payload> | undefined
}

export function SysthemeDropdownMenu<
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
}: SysthemeDropdownMenuProps<Payload, TBreakpoint>) {
  const drilldownController = useDrilldownController()
  const {
    controller,
    nativeHandle: menuHandle,
    drawerHandle,
    sheetHandle,
    anchoredOpen: dropdownOpen,
    anchoredTriggerId: dropdownTriggerId,
  } = useAnchoredOverlayController<
    SysthemeDropdownMenuSurface,
    SysthemeDropdownMenuChangeEventDetails,
    Payload,
    TBreakpoint,
    SysthemeDropdownMenuSurface,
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
    componentName: "SysthemeDropdownMenu",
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
 * Props for `SysthemeDropdownMenuTrigger`. Hover-open props (`openOnHover`,
 * `delay`, `closeDelay`) apply exclusively on the `"dropdown"` **Native Surface**
 * and are ignored on `"drawer"` and `"sheet"`.
 */
export interface SysthemeDropdownMenuTriggerProps<Payload = unknown>
  extends
    Omit<
      MenuPrimitive.Trigger.Props<Payload>,
      "handle" | "className" | "style" | "render" | "ref"
    >,
    SysthemeDropdownMenuHoverProps {
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
  readonly ref?: Ref<HTMLButtonElement> | undefined
  readonly className?:
    | string
    | ((state: SysthemeDropdownMenuTriggerState) => string | undefined)
    | undefined
  readonly style?:
    | CSSProperties
    | ((state: SysthemeDropdownMenuTriggerState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, SysthemeDropdownMenuTriggerState>
    | undefined
}

export function SysthemeDropdownMenuTrigger<Payload = unknown>({
  handle: handleProp,
  id: idProp,
  payload,
  disabled: disabledProp,
  openOnHover,
  delay,
  closeDelay,
  ref,
  ...props
}: SysthemeDropdownMenuTriggerProps<Payload>) {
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
      "SysthemeDropdownMenuTrigger must be used within SysthemeDropdownMenu or provided with a handle.",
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
 * Props for `SysthemeDropdownMenuContent`.
 *
 * - Positioning props (`align`, `alignOffset`, `side`, `sideOffset`) apply on
 *   the native `"dropdown"` Surface only.
 * - `showCloseButton` accepts a boolean or per-Surface map for adapted
 *   `"drawer"` / `"sheet"` Surfaces (defaulting to `true` on Sheet and `false`
 *   on Drawer); `closeIcon` customizes the adapted close button icon.
 * - `className` is string-only per ADR-0002 unmodified stock host wrapping.
 */
export interface SysthemeDropdownMenuContentProps
  extends
    Omit<ComponentProps<"div">, "className" | "style" | "ref">,
    SysthemeDropdownMenuPositioningProps {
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
    | ((state: SysthemeDropdownMenuPopupState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, SysthemeDropdownMenuPopupState>
    | undefined
}

export function SysthemeDropdownMenuContent({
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
}: SysthemeDropdownMenuContentProps) {
  const surfaceState =
    useResponsiveOverlaySurface<SysthemeDropdownMenuSurface>()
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
      componentName="SysthemeDropdownMenu"
      innerDataSlot="systheme-dropdown-menu-inner"
      bodyDataSlot="systheme-dropdown-menu-body"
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

const DROPDOWN_MENU_PART_CONFIG: ResponsiveMenuPartConfig<"dropdown"> = {
  nativeSurface: "dropdown",
  displayNamePrefix: "SysthemeDropdownMenu",
}

export const SysthemeDropdownMenuPortal =
  /*#__PURE__*/ createResponsiveMenuPortal<
    ComponentProps<typeof DropdownMenuPortal>
  >(DROPDOWN_MENU_PART_CONFIG)
export const SysthemeDropdownMenuGroup =
  /*#__PURE__*/ createResponsiveMenuGroup(
    DROPDOWN_MENU_PART_CONFIG,
    DropdownMenuGroup,
  )
export const SysthemeDropdownMenuLabel =
  /*#__PURE__*/ createResponsiveMenuLabel(
    DROPDOWN_MENU_PART_CONFIG,
    DropdownMenuLabel,
  )
export const SysthemeDropdownMenuItem = /*#__PURE__*/ createResponsiveMenuItem(
  DROPDOWN_MENU_PART_CONFIG,
  DropdownMenuItem,
)
export const SysthemeDropdownMenuCheckboxItem =
  /*#__PURE__*/ createResponsiveMenuCheckboxItem(
    DROPDOWN_MENU_PART_CONFIG,
    DropdownMenuCheckboxItem,
  )
export const SysthemeDropdownMenuRadioGroup =
  /*#__PURE__*/ createResponsiveMenuRadioGroup(
    DROPDOWN_MENU_PART_CONFIG,
    DropdownMenuRadioGroup,
  )
export const SysthemeDropdownMenuRadioItem =
  /*#__PURE__*/ createResponsiveMenuRadioItem(
    DROPDOWN_MENU_PART_CONFIG,
    DropdownMenuRadioItem,
  )
export const SysthemeDropdownMenuSeparator =
  /*#__PURE__*/ createResponsiveMenuSeparator(
    DROPDOWN_MENU_PART_CONFIG,
    DropdownMenuSeparator,
  )
export const SysthemeDropdownMenuShortcut =
  /*#__PURE__*/ createResponsiveMenuShortcut(
    DROPDOWN_MENU_PART_CONFIG,
    DropdownMenuShortcut,
  )
export const SysthemeDropdownMenuSub = /*#__PURE__*/ createResponsiveMenuSub(
  DROPDOWN_MENU_PART_CONFIG,
  DropdownMenuSub,
)
export const SysthemeDropdownMenuSubTrigger =
  /*#__PURE__*/ createResponsiveMenuSubTrigger(
    DROPDOWN_MENU_PART_CONFIG,
    DropdownMenuSubTrigger,
  )
export const SysthemeDropdownMenuSubContent =
  /*#__PURE__*/ createResponsiveMenuSubContent(
    DROPDOWN_MENU_PART_CONFIG,
    DropdownMenuSubContent,
  )
export const SysthemeDropdownMenuHeader =
  /*#__PURE__*/ createResponsiveMenuHeader(DROPDOWN_MENU_PART_CONFIG)
export const SysthemeDropdownMenuTitle =
  /*#__PURE__*/ createResponsiveMenuTitle(DROPDOWN_MENU_PART_CONFIG)
export const SysthemeDropdownMenuDescription =
  /*#__PURE__*/ createResponsiveMenuDescription(DROPDOWN_MENU_PART_CONFIG)
export const SysthemeDropdownMenuFooter =
  /*#__PURE__*/ createResponsiveMenuFooter(DROPDOWN_MENU_PART_CONFIG)
export const SysthemeDropdownMenuClose =
  /*#__PURE__*/ createResponsiveMenuClose(DROPDOWN_MENU_PART_CONFIG)

export type SysthemeDropdownMenuPortalProps = ComponentProps<
  typeof SysthemeDropdownMenuPortal
>
export type SysthemeDropdownMenuGroupProps = ComponentProps<
  typeof SysthemeDropdownMenuGroup
>
export type SysthemeDropdownMenuLabelProps = ComponentProps<
  typeof SysthemeDropdownMenuLabel
>
export type SysthemeDropdownMenuItemState = ResponsiveMenuItemState
export type SysthemeDropdownMenuSelectableItemState =
  ResponsiveMenuSelectableItemState
export type SysthemeDropdownMenuSubTriggerState = ResponsiveMenuSubTriggerState
export type SysthemeDropdownMenuSubContentState = ResponsiveMenuSubContentState
export type SysthemeDropdownMenuItemProps = ComponentProps<
  typeof SysthemeDropdownMenuItem
>
export type SysthemeDropdownMenuCheckboxItemProps = ComponentProps<
  typeof SysthemeDropdownMenuCheckboxItem
>
export type SysthemeDropdownMenuRadioGroupProps = ComponentProps<
  typeof SysthemeDropdownMenuRadioGroup
>
export type SysthemeDropdownMenuRadioItemProps = ComponentProps<
  typeof SysthemeDropdownMenuRadioItem
>
export type SysthemeDropdownMenuSeparatorProps = ComponentProps<
  typeof SysthemeDropdownMenuSeparator
>
export type SysthemeDropdownMenuShortcutProps = ComponentProps<
  typeof SysthemeDropdownMenuShortcut
>
export type SysthemeDropdownMenuSubProps = ComponentProps<
  typeof SysthemeDropdownMenuSub
>
export type SysthemeDropdownMenuSubTriggerProps = ComponentProps<
  typeof SysthemeDropdownMenuSubTrigger
>
export type SysthemeDropdownMenuSubContentProps = ComponentProps<
  typeof SysthemeDropdownMenuSubContent
>
export type SysthemeDropdownMenuHeaderProps = ResponsiveMenuHeaderProps
export type SysthemeDropdownMenuTitleProps = ResponsiveMenuTitleProps
export type SysthemeDropdownMenuDescriptionProps =
  ResponsiveMenuDescriptionProps
export type SysthemeDropdownMenuFooterProps = ResponsiveMenuFooterProps
export type SysthemeDropdownMenuCloseProps = ResponsiveMenuCloseProps
