"use client"

import {
  createContext,
  use,
  useCallback,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import type { Menu as MenuPrimitive } from "@base-ui/react/menu"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { cn } from "cn"
import { MenuIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { DrawerTrigger } from "@/components/ui/drawer"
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
  type ActionSheetSubChangeEventDetails,
  type ActionSheetSubContentProps,
  type ActionSheetSubTriggerProps,
} from "@/components/ui/responsive-action-sheet"
import {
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
  partitionElementChildren,
  ResponsiveAdaptedOverlayRoot,
  ResponsiveOverlayProvider,
  toBooleanModal,
  useAccessibleDialogNameWarning,
  useMergedRefs,
  useResponsiveOverlay,
  useResponsiveOverlayController,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveOverlayPrimitiveActions,
  type ResponsiveSheetOptions,
} from "@/components/ui/responsive-overlay"
import { SheetTrigger } from "@/components/ui/sheet"
import type {
  Breakpoint,
  EdgeDirection,
  ResponsiveInput,
  ResponsiveModalProp,
} from "@/lib/responsive-engine"

export type ResponsiveMenubarSurface = "menubar" | "drawer" | "sheet"

export type ResponsiveMenubarChangeEventDetails =
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails

export type ResponsiveMenubarActions = ResponsiveOverlayPrimitiveActions

export type ResponsiveMenubarDrawerProps = ResponsiveDrawerOptions

export type ResponsiveMenubarSheetProps = ResponsiveSheetOptions

const MENU_ICON = <MenuIcon aria-hidden="true" data-icon="inline-start" />
const DEFAULT_MOBILE_TRIGGER_BUTTON = <Button variant="outline" size="lg" />

const ResponsiveMenubarDisabledContext = createContext<boolean>(false)
const ResponsiveMenubarMenuLabelContext = createContext<string>("Menu")

export type ResponsiveMenubarMobileTriggerState = DrawerPrimitive.Trigger.State

export interface ResponsiveMenubarMobileTriggerProps extends Omit<
  ComponentProps<typeof DrawerTrigger>,
  "handle" | "payload" | "className"
> {
  readonly className?: string | undefined
}

/**
 * Composable mobile launcher trigger for `ResponsiveMenubar`:
 * - Returns `null` on `"menubar"` Native Surface.
 * - Renders host `DrawerTrigger` / `SheetTrigger` outside
 *   `ActionSheetSurfaceContent` on Drawer and Sheet with `render`,
 *   `nativeButton`, cascaded `disabled`, merged `setTriggerElement` ref for
 *   `finalFocus`, and a default host `Button` fallback using `menuLabel`.
 */
export function ResponsiveMenubarMobileTrigger({
  disabled,
  nativeButton,
  render,
  className,
  children,
  ref,
  ...props
}: ResponsiveMenubarMobileTriggerProps) {
  const { state, actions } = useResponsiveOverlay<ResponsiveMenubarSurface>()
  const parentDisabled = use(ResponsiveMenubarDisabledContext)
  const menuLabel = use(ResponsiveMenubarMenuLabelContext)
  const mergedRef = useMergedRefs<HTMLElement>(actions.setTriggerElement, ref)

  if (state.surface === "menubar") {
    return null
  }

  const effectiveDisabled = parentDisabled || Boolean(disabled)
  const triggerDisabledProp = effectiveDisabled ? true : undefined
  const adaptedEdge: EdgeDirection =
    state.edge ?? (state.surface === "sheet" ? "right" : "bottom")
  const resolvedRender = render ?? DEFAULT_MOBILE_TRIGGER_BUTTON
  const resolvedChildren =
    children !== undefined ? (
      children
    ) : render === undefined ? (
      <>
        {MENU_ICON}
        <span>{menuLabel}</span>
      </>
    ) : undefined
  const childrenProps =
    resolvedChildren !== undefined ? { children: resolvedChildren } : {}

  if (state.surface === "drawer") {
    return (
      <DrawerTrigger
        ref={mergedRef}
        disabled={triggerDisabledProp}
        nativeButton={nativeButton}
        data-menubar-part="mobile-trigger"
        data-surface="drawer"
        data-edge={adaptedEdge}
        render={resolvedRender}
        className={render === undefined ? cn("min-h-11", className) : className}
        {...props}
        {...childrenProps}
      />
    )
  }

  return (
    <SheetTrigger
      ref={mergedRef}
      disabled={triggerDisabledProp}
      nativeButton={nativeButton}
      data-menubar-part="mobile-trigger"
      data-surface="sheet"
      data-edge={adaptedEdge}
      render={resolvedRender}
      className={render === undefined ? cn("min-h-11", className) : className}
      {...props}
      {...childrenProps}
    />
  )
}

const MOBILE_TRIGGER_TYPES: ReadonlySet<unknown> = new Set([
  ResponsiveMenubarMobileTrigger,
])

export interface ResponsiveMenubarProps<
  TBreakpoint extends string = Breakpoint,
> extends Omit<ComponentProps<typeof Menubar>, "className" | "modal" | "ref"> {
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
  readonly menuLabel?: string | undefined
  readonly showCloseButton?: boolean | undefined
  readonly className?: string | undefined
  readonly overlayClassName?: string | undefined
  readonly drawerProps?: ResponsiveMenubarDrawerProps | undefined
  readonly sheetProps?: ResponsiveMenubarSheetProps | undefined
  readonly initialFocus?: DrawerPrimitive.Popup.Props["initialFocus"]
  readonly finalFocus?: ResponsiveOverlayFinalFocus
}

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
  showCloseButton = true,
  className,
  overlayClassName,
  style,
  render,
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
  const { close: closeOverlay } = controller.contextValue.actions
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

  const { handleDrawerOpenChange, handleSheetOpenChange } =
    useMenuAdaptedOpenChangeHandlers<
      DrawerPrimitive.Root.ChangeEventDetails,
      DialogPrimitive.Root.ChangeEventDetails
    >({
      disabled,
      drilldownController,
      onOpenChange: controllerOnOpenChange,
    })

  const adaptedEdge: EdgeDirection =
    edge ?? (surface === "sheet" ? "right" : "bottom")

  const menubarAriaProps = {
    ...(effectiveAriaLabel !== undefined
      ? { "aria-label": effectiveAriaLabel }
      : {}),
    ...(ariaLabelledBy !== undefined
      ? { "aria-labelledby": ariaLabelledBy }
      : {}),
  }

  const { leading: mobileTriggers, body: menuChildren } =
    surface !== "menubar"
      ? partitionElementChildren(children, {
          leadingTypes: MOBILE_TRIGGER_TYPES,
        })
      : { leading: [] as readonly ReactNode[], body: children }

  const actionSheetContent = (
    <ActionSheetSurfaceContent
      ref={popupRef}
      showCloseButton={showCloseButton}
      defaultAriaLabel={hasMenuLabel ? trimmedMenuLabel : undefined}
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
      {menuChildren}
    </ActionSheetSurfaceContent>
  )

  return (
    <ResponsiveMenubarMenuLabelContext value={menuLabel}>
      <ResponsiveMenubarDisabledContext value={disabled}>
        <ResponsiveOverlayProvider value={controller.contextValue}>
          <ResponsiveMenuProvider
            surface={surface}
            edge={surface === "menubar" ? undefined : adaptedEdge}
            open={surface === "menubar" ? false : adaptedOpen}
            loopFocus={loopFocus}
            closeAll={closeOverlay}
            drilldownController={drilldownController}
          >
            {surface === "menubar" ? (
              <Menubar
                ref={ref}
                modal={toBooleanModal(controller.modal)}
                disabled={disabled}
                loopFocus={loopFocus}
                orientation={orientation}
                data-surface="menubar"
                style={style}
                render={render}
                className={cn(
                  "pointer-coarse:h-auto pointer-coarse:min-h-11",
                  className,
                )}
                {...menubarAriaProps}
                {...props}
              >
                {children}
              </Menubar>
            ) : (
              <ResponsiveAdaptedOverlayRoot
                surface={surface}
                open={adaptedOpen}
                modal={controller.modal}
                swipeDirection={
                  resolved.surface === "drawer"
                    ? resolved.swipeDirection
                    : undefined
                }
                showSwipeHandle={drawerProps?.showSwipeHandle}
                drawerDisablePointerDismissal={
                  drawerProps?.disablePointerDismissal
                }
                sheetDisablePointerDismissal={
                  sheetProps?.disablePointerDismissal
                }
                onDrawerOpenChange={handleDrawerOpenChange}
                onSheetOpenChange={handleSheetOpenChange}
                onOpenChangeComplete={onOpenChangeComplete}
                actionsRef={controller.actionsRef}
                snapPointsProps={controller.snapPointsProps}
              >
                <div
                  ref={ref}
                  data-slot="responsive-menubar"
                  data-surface={surface}
                  data-edge={adaptedEdge}
                  data-disabled={disabled ? "" : undefined}
                  style={typeof style === "function" ? undefined : style}
                  className={cn("inline-flex items-center", className)}
                  {...props}
                >
                  {mobileTriggers.length > 0 ? (
                    mobileTriggers
                  ) : (
                    <ResponsiveMenubarMobileTrigger />
                  )}
                </div>
                {actionSheetContent}
              </ResponsiveAdaptedOverlayRoot>
            )}
          </ResponsiveMenuProvider>
        </ResponsiveOverlayProvider>
      </ResponsiveMenubarDisabledContext>
    </ResponsiveMenubarMenuLabelContext>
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
        eventDetails:
          | MenuPrimitive.Root.ChangeEventDetails
          | ActionSheetSubChangeEventDetails,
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

export type ResponsiveMenubarTriggerState = MenuPrimitive.Trigger.State

export interface ResponsiveMenubarTriggerProps extends Omit<
  ComponentProps<typeof MenubarTrigger>,
  "className" | "handle" | "payload"
> {
  readonly className?: string | undefined
  readonly inset?: boolean | undefined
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
  type,
  onClick,
  render,
  style,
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
        type={type}
        onClick={onClick}
        render={render}
        style={style}
        className={cn("pointer-coarse:min-h-11", className)}
        {...props}
      >
        {children}
      </MenubarTrigger>
    )
  }

  return (
    <ActionSheetSubTrigger
      ref={elementRef as ActionSheetSubTriggerProps["ref"]}
      inset={inset}
      disabled={effectiveDisabled}
      type={type}
      onClick={onClick as ActionSheetSubTriggerProps["onClick"]}
      render={render}
      style={style}
      className={className}
      {...(props as Omit<
        ActionSheetSubTriggerProps,
        | "ref"
        | "inset"
        | "disabled"
        | "type"
        | "onClick"
        | "render"
        | "style"
        | "className"
        | "children"
      >)}
    >
      {children}
    </ActionSheetSubTrigger>
  )
}

export type ResponsiveMenubarContentState = ResponsiveMenuSubContentState

export interface ResponsiveMenubarContentProps extends Omit<
  ComponentProps<typeof MenubarContent>,
  "className" | "title" | "style" | "render"
> {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: ResponsiveMenubarContentState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, ResponsiveMenubarContentState>
    | undefined
  readonly title?: ReactNode | undefined
  readonly backLabel?: string | undefined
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
  style,
  render,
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
        style={style}
        render={render}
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
      style={style}
      render={render}
      onKeyDown={onKeyDown as ActionSheetSubContentProps["onKeyDown"]}
      className={className}
      {...(props as Omit<
        ActionSheetSubContentProps,
        | "ref"
        | "title"
        | "backLabel"
        | "finalFocus"
        | "style"
        | "render"
        | "onKeyDown"
        | "className"
        | "children"
      >)}
    >
      {children}
    </ActionSheetSubContent>
  )
}

function useMenubarParentDisabled(): boolean {
  return use(ResponsiveMenubarDisabledContext)
}

const menubarParts = createResponsiveMenuParts({
  nativeSurface: "menubar",
  useParentDisabled: useMenubarParentDisabled,
  DisabledProvider: ResponsiveMenubarDisabledContext,
  nativeItemClassName: "pointer-coarse:min-h-11",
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

export type ResponsiveMenubarGroupProps = ComponentProps<
  typeof ResponsiveMenubarGroup
>
export type ResponsiveMenubarLabelProps = ComponentProps<
  typeof ResponsiveMenubarLabel
>
export type ResponsiveMenubarItemState = ResponsiveMenuItemState
export type ResponsiveMenubarSelectableItemState =
  ResponsiveMenuSelectableItemState
export type ResponsiveMenubarSubTriggerState = ResponsiveMenuSubTriggerState
export type ResponsiveMenubarSubContentState = ResponsiveMenuSubContentState
export type ResponsiveMenubarItemProps = ComponentProps<
  typeof ResponsiveMenubarItem
>
export type ResponsiveMenubarCheckboxItemProps = ComponentProps<
  typeof ResponsiveMenubarCheckboxItem
>
export type ResponsiveMenubarRadioGroupProps = ComponentProps<
  typeof ResponsiveMenubarRadioGroup
>
export type ResponsiveMenubarRadioItemProps = ComponentProps<
  typeof ResponsiveMenubarRadioItem
>
export type ResponsiveMenubarSeparatorProps = ComponentProps<
  typeof ResponsiveMenubarSeparator
>
export type ResponsiveMenubarShortcutProps = ComponentProps<
  typeof ResponsiveMenubarShortcut
>
export type ResponsiveMenubarSubProps = ComponentProps<
  typeof ResponsiveMenubarSub
>
export type ResponsiveMenubarSubTriggerProps = ComponentProps<
  typeof ResponsiveMenubarSubTrigger
>
export type ResponsiveMenubarSubContentProps = ComponentProps<
  typeof ResponsiveMenubarSubContent
>
export type ResponsiveMenubarHeaderProps = ResponsiveMenuHeaderProps
export type ResponsiveMenubarTitleProps = ResponsiveMenuTitleProps
export type ResponsiveMenubarDescriptionProps = ResponsiveMenuDescriptionProps
export type ResponsiveMenubarFooterProps = ResponsiveMenuFooterProps
export type ResponsiveMenubarCloseProps = ResponsiveMenuCloseProps
