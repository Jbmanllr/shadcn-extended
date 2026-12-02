"use client"

import {
  createContext,
  use,
  useCallback,
  useRef,
  useState,
  type ComponentProps,
  type HTMLAttributes,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import type { Menu as MenuPrimitive } from "@base-ui/react/menu"
import type { Menubar as MenubarPrimitive } from "@base-ui/react/menubar"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { cn } from "cn"
import { MenuIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Drawer, DrawerTrigger } from "@/components/ui/drawer"
import {
  Menubar,
  MenubarCheckboxItem,
  MenubarContent,
  MenubarGroup,
  MenubarItem,
  MenubarLabel,
  MenubarMenu,
  MenubarPortal,
  MenubarRadioGroup,
  MenubarRadioItem,
  MenubarSeparator,
  MenubarShortcut,
  MenubarSub,
  MenubarSubContent,
  MenubarSubTrigger,
  MenubarTrigger,
} from "@/components/ui/menubar"
import {
  ActionSheetSub,
  ActionSheetSubContent,
  ActionSheetSubTrigger,
  ActionSheetSurfaceContent,
  ResponsiveMenuProvider,
  useActionSheetDrilldownController,
  useMenuAdaptedOpenChangeHandlers,
  useOptionalResponsiveMenu,
  useSafeDrilldownReset,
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
  toBooleanModal,
  useAccessibleDialogNameWarning,
  useMergedRefs,
  useResponsiveOverlay,
  useResponsiveOverlayController,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveSheetOptions,
} from "@/components/ui/responsive-overlay"
import { Sheet, SheetTrigger } from "@/components/ui/sheet"
import type {
  Breakpoint,
  EdgeDirection,
  OverlayModalMode,
  ResponsiveInput,
  ResponsiveModalProp,
} from "@/lib/responsive-engine"

export type ResponsiveMenubarSurface = "menubar" | "drawer" | "sheet"

export type ResponsiveMenubarChangeEventDetails =
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails

export interface ResponsiveMenubarActions {
  readonly unmount: () => void
  readonly close: () => void
}

export type ResponsiveMenubarDrawerProps = ResponsiveDrawerOptions

export interface ResponsiveMenubarSheetProps extends ResponsiveSheetOptions {
  readonly showCloseButton?: boolean | undefined
}

export type ResponsiveMenubarPositioningProps = Pick<
  MenuPrimitive.Positioner.Props,
  "align" | "alignOffset" | "side" | "sideOffset"
>

export type ResponsiveMenubarHoverProps = Pick<
  MenuPrimitive.Trigger.Props,
  "openOnHover" | "delay" | "closeDelay"
>

const MENU_ICON = <MenuIcon aria-hidden="true" data-icon="inline-start" />

/**
 * Narrows `OverlayModalMode` for `@base-ui/react/menubar` on the `"menubar"`
 * Native Surface, where `"trap-focus"` maps to `true`.
 */
export function resolveMenubarModal(modal: OverlayModalMode): boolean {
  return toBooleanModal(modal)
}

const ResponsiveMenubarDisabledContext = createContext<boolean>(false)

export interface ResponsiveMenubarProps<
  TBreakpoint extends string = Breakpoint,
> extends Omit<ComponentProps<"div">, "className" | "ref"> {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly responsive?:
    ResponsiveInput<ResponsiveMenubarSurface, TBreakpoint> | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: ResponsiveMenubarChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?: RefObject<ResponsiveMenubarActions | null> | undefined
  readonly modal?: ResponsiveModalProp<ResponsiveMenubarSurface> | undefined
  readonly disabled?: boolean | undefined
  readonly loopFocus?: boolean | undefined
  readonly orientation?: MenubarPrimitive.Props["orientation"] | undefined
  readonly menuLabel?: string | undefined
  readonly overlayTrigger?: ReactElement | undefined
  readonly showCloseButton?: boolean | undefined
  readonly className?: string | undefined
  readonly overlayClassName?: string | undefined
  readonly drawerProps?: ResponsiveMenubarDrawerProps | undefined
  readonly sheetProps?: ResponsiveMenubarSheetProps | undefined
  readonly initialFocus?: DrawerPrimitive.Popup.Props["initialFocus"]
  readonly finalFocus?: ResponsiveOverlayFinalFocus
  readonly children?: ReactNode
}

/**
 * 3-way responsive menubar adapting across `"menubar"` Native Surface, Action
 * Sheet Drawer, and Action Sheet Sheet while wrapping unmodified host
 * shadcn/ui Base UI `Menubar`, `Drawer`, `Sheet`, and `Button` primitives.
 *
 * - Never mounts `@base-ui/react/menu` or `@base-ui/react/menubar` on Drawer
 *   or Sheet Surfaces.
 * - Delegates both top-level `Menu`/`Trigger`/`Content` (Depth 1) and nested
 *   `Sub`/`SubTrigger`/`SubContent` (Depth 2+) to Tier 1
 *   `responsive-action-sheet`.
 * - Adapts touch row sizing (`pointer-coarse:min-h-11` on `"menubar"`,
 *   `min-h-11` on Drawer/Sheet) and `Shortcut` visibility purely via CSS
 *   (zero `use-input-capability` dependency).
 */
export function ResponsiveMenubar<TBreakpoint extends string = Breakpoint>({
  responsive,
  open: openProp,
  defaultOpen,
  onOpenChange,
  onOpenChangeComplete,
  actionsRef,
  modal,
  disabled = false,
  loopFocus = true,
  orientation,
  menuLabel = "Menu",
  overlayTrigger,
  showCloseButton: showCloseButtonProp,
  className,
  overlayClassName,
  drawerProps,
  sheetProps,
  initialFocus,
  finalFocus,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  ref,
  children,
  ...props
}: ResponsiveMenubarProps<TBreakpoint>) {
  const drilldownController = useActionSheetDrilldownController()
  const popupRef = useRef<HTMLDivElement | null>(null)
  const isControlled = openProp !== undefined
  const [uncontrolledOpen, setUncontrolledOpen] = useState<boolean>(
    () => defaultOpen ?? false,
  )

  const handleRootOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: ResponsiveMenubarChangeEventDetails) => {
      if (disabled && nextOpen) {
        eventDetails.cancel()
        return
      }
      onOpenChange?.(nextOpen, eventDetails)
      if (!eventDetails.isCanceled && !isControlled) {
        setUncontrolledOpen(nextOpen)
      }
    },
    [disabled, isControlled, onOpenChange],
  )

  const effectiveOpen = isControlled ? openProp : uncontrolledOpen

  const controller = useResponsiveOverlayController<
    ResponsiveMenubarSurface,
    ResponsiveMenubarChangeEventDetails,
    unknown,
    TBreakpoint
  >({
    responsive,
    nativeSurface: "menubar",
    open: effectiveOpen,
    onOpenChange: handleRootOpenChange,
    modal,
    defaultModal: true,
    drawerSnapPoints: drawerProps,
    componentName: "ResponsiveMenubar",
    actionsRef,
  })

  const { resolved, onOpenChange: controllerOnOpenChange } = controller
  const { close: closeOverlay, setTriggerElement } =
    controller.contextValue.actions
  const surface = resolved.surface
  const edge = "edge" in resolved ? resolved.edge : undefined
  const adaptedOpen = disabled ? false : controller.open

  const [prevSurface, setPrevSurface] =
    useState<ResponsiveMenubarSurface>(surface)
  if (prevSurface !== surface) {
    setPrevSurface(surface)
    if (surface === "menubar" && !isControlled && uncontrolledOpen) {
      setUncontrolledOpen(false)
    }
  }

  // Reset open Sheet drill-down levels strictly on live Breakpoint Surface swaps
  // (never on initial mount, preserving `defaultOpen`/`open={true}` menus).
  useSafeDrilldownReset(drilldownController, surface)

  const trimmedMenuLabel = menuLabel.trim()
  const hasMenuLabel = trimmedMenuLabel.length > 0
  const effectiveAriaLabel =
    ariaLabelledBy !== undefined ? undefined : ariaLabel

  useAccessibleDialogNameWarning({
    open: surface !== "menubar" && adaptedOpen,
    popupRef,
    enabled:
      !hasMenuLabel &&
      effectiveAriaLabel === undefined &&
      ariaLabelledBy === undefined,
    componentName: "ResponsiveMenubar",
  })

  const { handleSheetOpenChange } = useMenuAdaptedOpenChangeHandlers<
    DrawerPrimitive.Root.ChangeEventDetails,
    DialogPrimitive.Root.ChangeEventDetails
  >({
    disabled,
    drilldownController,
    onOpenChange: controllerOnOpenChange,
  })

  const attachTriggerRef = useCallback(
    (node: HTMLButtonElement | null) => {
      setTriggerElement(node)
    },
    [setTriggerElement],
  )

  const triggerElement = overlayTrigger ?? (
    <Button variant="outline" size="lg" className="min-h-11">
      {MENU_ICON}
      <span>{menuLabel}</span>
    </Button>
  )

  const triggerDisabledProp = disabled ? true : undefined
  const showCloseButton =
    showCloseButtonProp ?? sheetProps?.showCloseButton ?? true
  const drawerEdge: EdgeDirection = edge ?? "bottom"
  const sheetEdge: EdgeDirection = edge ?? "right"

  const menubarAriaProps = {
    ...(effectiveAriaLabel !== undefined
      ? { "aria-label": effectiveAriaLabel }
      : {}),
    ...(ariaLabelledBy !== undefined
      ? { "aria-labelledby": ariaLabelledBy }
      : {}),
  }

  const actionSheetContent = (
    <ActionSheetSurfaceContent
      ref={popupRef}
      showCloseButton={showCloseButton}
      defaultAriaLabel={hasMenuLabel ? trimmedMenuLabel : ""}
      loopFocus={loopFocus}
      componentName="ResponsiveMenubar"
      innerDataSlot="responsive-menubar-inner"
      bodyDataSlot="responsive-menubar-body"
      initialFocus={initialFocus}
      finalFocus={finalFocus}
      aria-label={effectiveAriaLabel}
      aria-labelledby={ariaLabelledBy}
      className={overlayClassName}
    >
      {children}
    </ActionSheetSurfaceContent>
  )

  return (
    <ResponsiveMenubarDisabledContext value={disabled}>
      <ResponsiveOverlayProvider value={controller.contextValue}>
        <ResponsiveMenuProvider
          surface={surface}
          edge={
            surface === "drawer"
              ? drawerEdge
              : surface === "sheet"
                ? sheetEdge
                : undefined
          }
          open={surface === "menubar" ? false : adaptedOpen}
          loopFocus={loopFocus}
          closeAll={closeOverlay}
          drilldownController={drilldownController}
        >
          {surface === "menubar" ? (
            <Menubar
              ref={ref}
              modal={resolveMenubarModal(controller.modal)}
              disabled={disabled}
              loopFocus={loopFocus}
              orientation={orientation}
              data-surface="menubar"
              className={cn(
                "pointer-coarse:h-auto pointer-coarse:min-h-11",
                className,
              )}
              {...menubarAriaProps}
              {...props}
            >
              {children}
            </Menubar>
          ) : surface === "drawer" ? (
            <Drawer
              open={adaptedOpen}
              modal={controller.modal}
              swipeDirection={resolved.swipeDirection}
              showSwipeHandle={drawerProps?.showSwipeHandle}
              disablePointerDismissal={drawerProps?.disablePointerDismissal}
              onOpenChange={controllerOnOpenChange}
              onOpenChangeComplete={onOpenChangeComplete}
              actionsRef={controller.actionsRef}
              {...controller.snapPointsProps}
            >
              <div
                ref={ref}
                data-slot="responsive-menubar"
                data-surface="drawer"
                data-edge={drawerEdge}
                data-disabled={disabled ? "" : undefined}
                className={cn("inline-flex items-center", className)}
                {...props}
              >
                <DrawerTrigger
                  ref={attachTriggerRef}
                  disabled={triggerDisabledProp}
                  data-surface="drawer"
                  data-edge={drawerEdge}
                  render={triggerElement}
                />
              </div>
              {actionSheetContent}
            </Drawer>
          ) : (
            <Sheet
              open={adaptedOpen}
              modal={controller.modal}
              disablePointerDismissal={sheetProps?.disablePointerDismissal}
              onOpenChange={handleSheetOpenChange}
              onOpenChangeComplete={onOpenChangeComplete}
              actionsRef={controller.actionsRef}
            >
              <div
                ref={ref}
                data-slot="responsive-menubar"
                data-surface="sheet"
                data-edge={sheetEdge}
                data-disabled={disabled ? "" : undefined}
                className={cn("inline-flex items-center", className)}
                {...props}
              >
                <SheetTrigger
                  ref={attachTriggerRef}
                  disabled={triggerDisabledProp}
                  data-surface="sheet"
                  data-edge={sheetEdge}
                  render={triggerElement}
                />
              </div>
              {actionSheetContent}
            </Sheet>
          )}
        </ResponsiveMenuProvider>
      </ResponsiveOverlayProvider>
    </ResponsiveMenubarDisabledContext>
  )
}

export interface ResponsiveMenubarMenuProps extends Omit<
  MenuPrimitive.Root.Props,
  | "modal"
  | "handle"
  | "triggerId"
  | "defaultTriggerId"
  | "onOpenChange"
  | "children"
> {
  readonly id?: string | undefined
  readonly title?: ReactNode | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails?: MenuPrimitive.Root.ChangeEventDetails,
      ) => void)
    | undefined
  readonly children?: ReactNode
}

/**
 * Top-level menu item within `ResponsiveMenubar`:
 * - `"menubar"`: delegates to host `MenubarMenu`, explicitly omitting `modal`
 *   so Base UI never emits nested-menu `modal` console warnings.
 * - `"drawer"` / `"sheet"`: delegates to Tier 1 `ActionSheetSub` (Depth 1).
 */
export function ResponsiveMenubarMenu({
  id,
  title,
  open,
  defaultOpen,
  onOpenChange,
  onOpenChangeComplete,
  onItemHighlighted,
  actionsRef,
  closeParentOnEsc,
  loopFocus,
  highlightItemOnHover,
  orientation,
  disabled,
  children,
}: ResponsiveMenubarMenuProps) {
  const { state } = useResponsiveOverlay<ResponsiveMenubarSurface>()
  const menuContext = useOptionalResponsiveMenu()
  const parentDisabled = use(ResponsiveMenubarDisabledContext)
  const effectiveDisabled = parentDisabled || Boolean(disabled)
  const effectiveLoopFocus = loopFocus ?? menuContext?.state.loopFocus ?? true

  if (state.surface === "menubar") {
    return (
      <ResponsiveMenubarDisabledContext value={effectiveDisabled}>
        <MenubarMenu
          open={open}
          defaultOpen={defaultOpen}
          onOpenChange={onOpenChange}
          onOpenChangeComplete={onOpenChangeComplete}
          onItemHighlighted={onItemHighlighted}
          actionsRef={actionsRef}
          closeParentOnEsc={closeParentOnEsc}
          loopFocus={effectiveLoopFocus}
          highlightItemOnHover={highlightItemOnHover}
          orientation={orientation}
          disabled={effectiveDisabled}
        >
          {children}
        </MenubarMenu>
      </ResponsiveMenubarDisabledContext>
    )
  }

  return (
    <ResponsiveMenubarDisabledContext value={effectiveDisabled}>
      <ActionSheetSub
        id={id}
        title={title}
        open={open}
        defaultOpen={defaultOpen}
        disabled={effectiveDisabled}
        loopFocus={effectiveLoopFocus}
        onOpenChange={onOpenChange}
      >
        {children}
      </ActionSheetSub>
    </ResponsiveMenubarDisabledContext>
  )
}

export type ResponsiveMenubarPortalProps = MenuPrimitive.Portal.Props

/**
 * Delegates to host `MenubarPortal` on `"menubar"` and passes children through
 * as a Fragment on Drawer and Sheet Surfaces.
 */
export function ResponsiveMenubarPortal({
  children,
  ...props
}: ResponsiveMenubarPortalProps) {
  const { state } = useResponsiveOverlay<ResponsiveMenubarSurface>()

  if (state.surface === "menubar") {
    return <MenubarPortal {...props}>{children}</MenubarPortal>
  }

  return <>{children}</>
}

export interface ResponsiveMenubarTriggerState {
  readonly open: boolean
  readonly disabled: boolean
}

export interface ResponsiveMenubarTriggerProps
  extends
    Omit<HTMLAttributes<HTMLElement>, "onClick">,
    ResponsiveMenubarHoverProps {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly inset?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly nativeButton?: boolean | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, ResponsiveMenubarTriggerState>
    | undefined
}

export function ResponsiveMenubarTrigger({
  className,
  children,
  inset,
  disabled,
  nativeButton,
  openOnHover,
  delay,
  closeDelay,
  onClick,
  render,
  ref,
  ...props
}: ResponsiveMenubarTriggerProps) {
  const { state } = useResponsiveOverlay<ResponsiveMenubarSurface>()
  const parentDisabled = use(ResponsiveMenubarDisabledContext)
  const effectiveDisabled = parentDisabled || Boolean(disabled)
  const mergedRef = useMergedRefs(ref)
  const elementRef = ref !== undefined ? mergedRef : undefined

  if (state.surface === "menubar") {
    return (
      <MenubarTrigger
        ref={elementRef}
        data-surface="menubar"
        disabled={effectiveDisabled}
        nativeButton={nativeButton}
        openOnHover={openOnHover}
        delay={delay}
        closeDelay={closeDelay}
        onClick={onClick}
        render={render}
        className={cn("pointer-coarse:min-h-11", className)}
        {...props}
      >
        {children}
      </MenubarTrigger>
    )
  }

  return (
    <ActionSheetSubTrigger
      ref={elementRef}
      inset={inset}
      disabled={effectiveDisabled}
      onClick={onClick}
      render={render}
      className={className}
      {...props}
    >
      {children}
    </ActionSheetSubTrigger>
  )
}

export interface ResponsiveMenubarContentProps
  extends
    Omit<ComponentProps<"div">, "title" | "ref">,
    ResponsiveMenubarPositioningProps {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly title?: ReactNode | undefined
  readonly backLabel?: string | undefined
  readonly finalFocus?: ResponsiveOverlayFinalFocus
}

export function ResponsiveMenubarContent({
  align = "start",
  alignOffset = -4,
  side,
  sideOffset = 8,
  title,
  backLabel,
  finalFocus,
  className,
  onKeyDown,
  children,
  ref,
  ...props
}: ResponsiveMenubarContentProps) {
  const { state } = useResponsiveOverlay<ResponsiveMenubarSurface>()

  if (state.surface === "menubar") {
    return (
      <MenubarContent
        ref={ref}
        data-surface="menubar"
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        finalFocus={finalFocus}
        onKeyDown={onKeyDown}
        className={cn("w-auto", className)}
        {...props}
      >
        {children}
      </MenubarContent>
    )
  }

  return (
    <ActionSheetSubContent
      ref={ref}
      title={title}
      backLabel={backLabel}
      finalFocus={finalFocus}
      onKeyDown={onKeyDown}
      className={className}
      {...props}
    >
      {children}
    </ActionSheetSubContent>
  )
}

export type ResponsiveMenubarGroupProps = ResponsiveMenuGroupProps
export type ResponsiveMenubarLabelProps = ResponsiveMenuLabelProps
export type ResponsiveMenubarItemState = ResponsiveMenuItemState
export type ResponsiveMenubarSelectableItemState =
  ResponsiveMenuSelectableItemState
export type ResponsiveMenubarSubTriggerState = ResponsiveMenuSubTriggerState
export type ResponsiveMenubarItemProps = ResponsiveMenuItemProps
export type ResponsiveMenubarCheckboxItemProps =
  ResponsiveMenuCheckboxItemProps<MenuPrimitive.CheckboxItem.ChangeEventDetails>
export type ResponsiveMenubarRadioGroupProps =
  ResponsiveMenuRadioGroupProps<MenuPrimitive.RadioGroup.ChangeEventDetails>
export type ResponsiveMenubarRadioItemProps = ResponsiveMenuRadioItemProps
export type ResponsiveMenubarSeparatorProps = ResponsiveMenuSeparatorProps
export type ResponsiveMenubarShortcutProps = ResponsiveMenuShortcutProps
export type ResponsiveMenubarSubProps = ResponsiveMenuSubProps<
  MenuPrimitive.SubmenuRoot.ChangeEventDetails,
  MenuPrimitive.Root.Actions
>
export type ResponsiveMenubarSubTriggerProps = ResponsiveMenuSubTriggerProps
export type ResponsiveMenubarSubContentProps = ResponsiveMenuSubContentProps
export type ResponsiveMenubarHeaderProps = ResponsiveMenuHeaderProps
export type ResponsiveMenubarTitleProps = ResponsiveMenuTitleProps
export type ResponsiveMenubarDescriptionProps = ResponsiveMenuDescriptionProps
export type ResponsiveMenubarFooterProps = ResponsiveMenuFooterProps
export type ResponsiveMenubarCloseProps = ResponsiveMenuCloseProps

function useMenubarParentDisabled(): boolean {
  return use(ResponsiveMenubarDisabledContext)
}

const menubarParts = createResponsiveMenuParts<
  "menubar",
  MenuPrimitive.CheckboxItem.ChangeEventDetails,
  MenuPrimitive.RadioGroup.ChangeEventDetails,
  MenuPrimitive.SubmenuRoot.ChangeEventDetails,
  MenuPrimitive.Root.Actions
>({
  nativeSurface: "menubar",
  useParentDisabled: useMenubarParentDisabled,
  DisabledProvider: ResponsiveMenubarDisabledContext,
  nativeItemClassName: "pointer-coarse:min-h-11",
  nativeCloseBehavior: "null",
  defaultSubContentAlignOffset: -3,
  primitives: {
    Group: MenubarGroup,
    Label: MenubarLabel,
    Item: MenubarItem,
    CheckboxItem: MenubarCheckboxItem,
    RadioGroup: MenubarRadioGroup,
    RadioItem: MenubarRadioItem,
    Separator: MenubarSeparator,
    Shortcut: MenubarShortcut,
    Sub: MenubarSub,
    SubTrigger: MenubarSubTrigger,
    SubContent: MenubarSubContent,
  },
})

export const ResponsiveMenubarGroup = menubarParts.Group
export const ResponsiveMenubarLabel = menubarParts.Label
export const ResponsiveMenubarItem = menubarParts.Item
export const ResponsiveMenubarCheckboxItem = menubarParts.CheckboxItem
export const ResponsiveMenubarRadioGroup = menubarParts.RadioGroup
export const ResponsiveMenubarRadioItem = menubarParts.RadioItem
export const ResponsiveMenubarSeparator = menubarParts.Separator
export const ResponsiveMenubarShortcut = menubarParts.Shortcut
export const ResponsiveMenubarSub = menubarParts.Sub
export const ResponsiveMenubarSubTrigger = menubarParts.SubTrigger
export const ResponsiveMenubarSubContent = menubarParts.SubContent
export const ResponsiveMenubarHeader = menubarParts.Header
export const ResponsiveMenubarTitle = menubarParts.Title
export const ResponsiveMenubarDescription = menubarParts.Description
export const ResponsiveMenubarFooter = menubarParts.Footer
export const ResponsiveMenubarClose = menubarParts.Close
