"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  type ComponentProps,
  type ReactNode,
  type Ref,
} from "react"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import type { Menu as MenuPrimitive } from "@base-ui/react/menu"
import { Toolbar as ToolbarPrimitive } from "@base-ui/react/toolbar"
import type { VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { buttonVariants } from "@/components/ui/button"
import { Drawer } from "@/components/ui/drawer"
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
} from "@/components/ui/dropdown-menu"
import {
  ActionSheetClose,
  ActionSheetDescription,
  ActionSheetFooter,
  ActionSheetHeader,
  ActionSheetSurfaceContent,
  ActionSheetTitle,
  ResponsiveMenuProvider,
  useActionSheetDrilldownController,
  useSafeDrilldownReset,
  type ActionSheetCloseProps,
  type ActionSheetDescriptionProps,
  type ActionSheetFooterProps,
  type ActionSheetHeaderProps,
  type ActionSheetTitleProps,
} from "@/components/ui/responsive-action-sheet"
import {
  createResponsiveMenuParts,
  type ResponsiveMenuCheckboxItemProps,
  type ResponsiveMenuGroupProps,
  type ResponsiveMenuItemProps,
  type ResponsiveMenuItemState,
  type ResponsiveMenuLabelProps,
  type ResponsiveMenuRadioGroupProps,
  type ResponsiveMenuRadioItemProps,
  type ResponsiveMenuSeparatorProps,
  type ResponsiveMenuShortcutProps,
  type ResponsiveMenuSubContentProps,
  type ResponsiveMenuSubProps,
  type ResponsiveMenuSubTriggerProps,
} from "@/components/ui/responsive-menu-parts"
import {
  ResponsiveOverlayProvider,
  toBooleanModal,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useResponsiveOverlayController,
  type ResponsiveOverlayFinalFocus,
} from "@/components/ui/responsive-overlay"
import { useResponsiveConfig } from "@/components/ui/responsive-provider"
import { Sheet } from "@/components/ui/sheet"
import type {
  Breakpoint,
  EdgeDirection,
  OverlayModalMode,
  ResponsiveInput,
  ResponsiveModalProp,
} from "@/lib/responsive-engine"
import {
  type ResponsiveActionBarSurface,
  type ResponsiveActionBarOverflowSurface,
  type ResponsiveActionBarOverflowChangeEventDetails,
  type ResponsiveActionBarOverflowDrawerProps,
  type ResponsiveActionBarOverflowSheetProps,
  type ResponsiveActionBarOverflowPositioningProps,
  CLOSE_ICON,
  MORE_HORIZONTAL_ICON,
  DROPDOWN_TRIGGER_RENDER,
  DRAWER_TRIGGER_RENDER,
  SHEET_TRIGGER_RENDER,
  OVERFLOW_TRIGGER_TOUCH_TARGET_CLASS,
  normalizeActionBarDrawerSnapConfig,
  applyInheritedDrawerEdge,
  useResponsiveActionBarConfig,
  useResponsiveActionBarActions,
} from "@/components/ui/responsive-action-bar-core"

export {
  type ResponsiveActionBarSurface,
  type ResponsiveActionBarOverflowSurface,
  type ResponsiveActionBarDismissReason,
  type ResponsiveActionBarBarChangeEventDetails,
  type ResponsiveActionBarChangeEventDetails,
  type ResponsiveActionBarOverflowChangeEventDetails,
  type ResponsiveActionBarDrawerProps,
  type ResponsiveActionBarSheetProps,
  type ResponsiveActionBarOverflowDrawerProps,
  type ResponsiveActionBarOverflowSheetProps,
  type ResponsiveActionBarOverflowPositioningProps,
  type ActionBarVisualViewportLike,
  computeActionBarKeyboardInset,
  type ResponsiveActionBarProps,
  ResponsiveActionBar,
  type ResponsiveActionBarContentProps,
  ResponsiveActionBarContent,
  type ResponsiveActionBarSelectionProps,
  ResponsiveActionBarSelection,
  type ResponsiveActionBarCountProps,
  ResponsiveActionBarCount,
  type ResponsiveActionBarClearProps,
  ResponsiveActionBarClear,
  type ResponsiveActionBarGroupProps,
  ResponsiveActionBarGroup,
  type ResponsiveActionBarActionProps,
  ResponsiveActionBarAction,
  type ResponsiveActionBarLinkProps,
  ResponsiveActionBarLink,
  type ResponsiveActionBarInputProps,
  ResponsiveActionBarInput,
  type ResponsiveActionBarSeparatorProps,
  ResponsiveActionBarSeparator,
  type ResponsiveActionBarTitleProps,
  ResponsiveActionBarTitle,
  type ResponsiveActionBarDescriptionProps,
  ResponsiveActionBarDescription,
} from "@/components/ui/responsive-action-bar-core"

interface ResponsiveActionBarOverflowConfigValue {
  readonly surface: ResponsiveActionBarOverflowSurface
  readonly edge: EdgeDirection | undefined
  readonly modal: OverlayModalMode
  readonly disabled: boolean
  readonly loopFocus: boolean | undefined
}

interface ResponsiveActionBarOverflowActionsValue {
  readonly setTriggerElement: (element: HTMLElement | null) => void
  readonly resolveFinalFocus: (
    userFinalFocus?: ResponsiveOverlayFinalFocus,
  ) => ResponsiveOverlayFinalFocus
}

const ResponsiveActionBarOverflowOpenContext = createContext<boolean | null>(
  null,
)
const ResponsiveActionBarOverflowConfigContext =
  createContext<ResponsiveActionBarOverflowConfigValue | null>(null)
const ResponsiveActionBarOverflowActionsContext =
  createContext<ResponsiveActionBarOverflowActionsValue | null>(null)
const OverflowInsideHeaderContext = createContext<boolean>(false)

function useResponsiveActionBarOverflowOpen(): boolean {
  const open = use(ResponsiveActionBarOverflowOpenContext)
  if (open === null) {
    throw new Error(
      "ResponsiveActionBarOverflow parts must be used within <ResponsiveActionBarOverflow>.",
    )
  }
  return open
}

function useResponsiveActionBarOverflowConfig(): ResponsiveActionBarOverflowConfigValue {
  const config = use(ResponsiveActionBarOverflowConfigContext)
  if (config === null) {
    throw new Error(
      "ResponsiveActionBarOverflow parts must be used within <ResponsiveActionBarOverflow>.",
    )
  }
  return config
}

function useResponsiveActionBarOverflowActions(): ResponsiveActionBarOverflowActionsValue {
  const actions = use(ResponsiveActionBarOverflowActionsContext)
  if (actions === null) {
    throw new Error(
      "ResponsiveActionBarOverflow parts must be used within <ResponsiveActionBarOverflow>.",
    )
  }
  return actions
}

export interface ResponsiveActionBarOverflowProps<
  TBreakpoint extends string = Breakpoint,
> {
  readonly responsive?:
    ResponsiveInput<ResponsiveActionBarOverflowSurface, TBreakpoint> | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: ResponsiveActionBarOverflowChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly modal?:
    ResponsiveModalProp<ResponsiveActionBarOverflowSurface> | undefined
  readonly disabled?: boolean | undefined
  readonly loopFocus?: boolean | undefined
  readonly drawerProps?: ResponsiveActionBarOverflowDrawerProps | undefined
  readonly sheetProps?: ResponsiveActionBarOverflowSheetProps | undefined
  readonly children?: ReactNode | undefined
}

/**
 * Responsive Overflow menu for `ResponsiveActionBar` adapting across
 * `"dropdown"` (`DropdownMenu side="top" align="end"`), modal Drawer Action
 * Sheet, and modal Sheet Action Sheet (reusing Tier 1 `responsive-action-sheet`
 * with zero `Toolbar.*` parts inside portals).
 */
export function ResponsiveActionBarOverflow<
  TBreakpoint extends string = Breakpoint,
>({
  responsive,
  open,
  defaultOpen,
  onOpenChange,
  onOpenChangeComplete,
  modal,
  disabled = false,
  loopFocus,
  drawerProps,
  sheetProps,
  children,
}: ResponsiveActionBarOverflowProps<TBreakpoint>) {
  const overflowId = useId()
  const config = useResponsiveConfig()
  const actionBarConfig = useResponsiveActionBarConfig()
  const { setOverflowOpen } = useResponsiveActionBarActions()
  const drilldownController = useActionSheetDrilldownController()

  const effectiveResponsive = useMemo(
    () =>
      applyInheritedDrawerEdge(
        responsive,
        config.defaultResponsive,
        actionBarConfig.surface,
        actionBarConfig.edge,
      ),
    [
      actionBarConfig.edge,
      actionBarConfig.surface,
      config.defaultResponsive,
      responsive,
    ],
  )

  const normalizedDrawerSnapConfig = useMemo(
    () => normalizeActionBarDrawerSnapConfig(drawerProps),
    [drawerProps],
  )

  const controller = useResponsiveOverlayController<
    ResponsiveActionBarOverflowSurface,
    ResponsiveActionBarOverflowChangeEventDetails,
    unknown,
    TBreakpoint
  >({
    responsive: effectiveResponsive,
    nativeSurface: "dropdown",
    open,
    defaultOpen,
    onOpenChange,
    modal,
    defaultModal: true,
    drawerSnapPoints: normalizedDrawerSnapConfig,
    componentName: "ResponsiveActionBarOverflow",
  })

  const { resolved, onOpenChange: controllerOnOpenChange } = controller
  const { close: closeOverflow, setTriggerElement } =
    controller.contextValue.actions
  const { resolveFinalFocus } = controller.contextValue.meta
  const surface = resolved.surface
  const edge = "edge" in resolved ? resolved.edge : undefined
  const effectiveDisabled = disabled || actionBarConfig.disabled

  useIsomorphicLayoutEffect(() => {
    setOverflowOpen(overflowId, controller.open)
    return () => {
      setOverflowOpen(overflowId, false)
    }
  }, [controller.open, overflowId, setOverflowOpen])

  const prevOuterSurfaceRef = useRef<ResponsiveActionBarSurface>(
    actionBarConfig.surface,
  )
  const overflowOpenRef = useRef(controller.open)
  useIsomorphicLayoutEffect(() => {
    overflowOpenRef.current = controller.open
  }, [controller.open])

  useIsomorphicLayoutEffect(() => {
    if (prevOuterSurfaceRef.current !== actionBarConfig.surface) {
      prevOuterSurfaceRef.current = actionBarConfig.surface
      if (overflowOpenRef.current) {
        closeOverflow()
      }
      drilldownController.reset()
    }
  }, [actionBarConfig.surface, closeOverflow, drilldownController])

  useSafeDrilldownReset(drilldownController, surface)

  const handleDrawerOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: DrawerPrimitive.Root.ChangeEventDetails,
    ) => {
      if (effectiveDisabled && nextOpen) {
        eventDetails.cancel()
        return
      }
      controllerOnOpenChange(nextOpen, eventDetails)
    },
    [controllerOnOpenChange, effectiveDisabled],
  )

  const handleSheetOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: DialogPrimitive.Root.ChangeEventDetails,
    ) => {
      if (effectiveDisabled && nextOpen) {
        eventDetails.cancel()
        return
      }
      drilldownController.handleSheetOpenChange(
        nextOpen,
        eventDetails,
        controllerOnOpenChange,
      )
    },
    [controllerOnOpenChange, drilldownController, effectiveDisabled],
  )

  const overflowConfigValue = useMemo<ResponsiveActionBarOverflowConfigValue>(
    () => ({
      surface,
      edge,
      modal: controller.modal,
      disabled: effectiveDisabled,
      loopFocus,
    }),
    [controller.modal, edge, effectiveDisabled, loopFocus, surface],
  )

  const overflowActionsValue = useMemo<ResponsiveActionBarOverflowActionsValue>(
    () => ({ setTriggerElement, resolveFinalFocus }),
    [resolveFinalFocus, setTriggerElement],
  )

  return (
    <ResponsiveActionBarOverflowActionsContext value={overflowActionsValue}>
      <ResponsiveActionBarOverflowConfigContext value={overflowConfigValue}>
        <ResponsiveActionBarOverflowOpenContext value={controller.open}>
          <ResponsiveOverlayProvider value={controller.contextValue}>
            <ResponsiveMenuProvider
              surface={surface}
              edge={edge}
              open={controller.open}
              loopFocus={loopFocus}
              closeAll={closeOverflow}
              drilldownController={drilldownController}
            >
              {surface === "dropdown" ? (
                <DropdownMenu
                  open={controller.open}
                  modal={toBooleanModal(controller.modal)}
                  onOpenChange={controllerOnOpenChange}
                  onOpenChangeComplete={onOpenChangeComplete}
                  actionsRef={controller.actionsRef}
                  disabled={effectiveDisabled}
                  loopFocus={loopFocus}
                >
                  {children}
                </DropdownMenu>
              ) : surface === "drawer" ? (
                <Drawer
                  open={effectiveDisabled ? false : controller.open}
                  modal={controller.modal}
                  swipeDirection={resolved.swipeDirection}
                  showSwipeHandle={drawerProps?.showSwipeHandle}
                  disablePointerDismissal={drawerProps?.disablePointerDismissal}
                  onOpenChange={handleDrawerOpenChange}
                  onOpenChangeComplete={onOpenChangeComplete}
                  actionsRef={controller.actionsRef}
                  {...controller.snapPointsProps}
                >
                  {children}
                </Drawer>
              ) : (
                <Sheet
                  open={effectiveDisabled ? false : controller.open}
                  modal={controller.modal}
                  disablePointerDismissal={sheetProps?.disablePointerDismissal}
                  onOpenChange={handleSheetOpenChange}
                  onOpenChangeComplete={onOpenChangeComplete}
                  actionsRef={controller.actionsRef}
                >
                  {children}
                </Sheet>
              )}
            </ResponsiveMenuProvider>
          </ResponsiveOverlayProvider>
        </ResponsiveActionBarOverflowOpenContext>
      </ResponsiveActionBarOverflowConfigContext>
    </ResponsiveActionBarOverflowActionsContext>
  )
}

// ---------------------------------------------------------------------------
// Overflow Trigger & Content
// ---------------------------------------------------------------------------

export interface ResponsiveActionBarOverflowTriggerProps
  extends
    Omit<ToolbarPrimitive.Button.Props, "className" | "render" | "ref">,
    VariantProps<typeof buttonVariants> {
  readonly ref?: Ref<HTMLButtonElement> | undefined
  readonly className?: string | undefined
}

export function ResponsiveActionBarOverflowTrigger({
  className,
  variant = "ghost",
  size,
  disabled: disabledProp,
  focusableWhenDisabled = true,
  "aria-label": ariaLabel,
  children,
  ref,
  ...props
}: ResponsiveActionBarOverflowTriggerProps) {
  const actionBarConfig = useResponsiveActionBarConfig()
  const overflowConfig = useResponsiveActionBarOverflowConfig()
  const { setTriggerElement } = useResponsiveActionBarOverflowActions()
  const resolvedSize = size ?? (children === undefined ? "icon-sm" : "sm")
  const mergedTriggerRef = useMergedRefs<HTMLButtonElement>(
    setTriggerElement,
    ref,
  )

  return (
    <ToolbarPrimitive.Button
      ref={mergedTriggerRef}
      data-slot="responsive-action-bar-overflow-trigger"
      data-surface={overflowConfig.surface}
      data-edge={overflowConfig.edge}
      data-bar-surface={actionBarConfig.surface}
      disabled={Boolean(disabledProp) || overflowConfig.disabled}
      focusableWhenDisabled={focusableWhenDisabled}
      aria-label={
        ariaLabel ?? (children === undefined ? "More actions" : undefined)
      }
      className={cn(
        buttonVariants({ variant, size: resolvedSize }),
        OVERFLOW_TRIGGER_TOUCH_TARGET_CLASS,
        "data-disabled:opacity-50",
        className,
      )}
      render={
        overflowConfig.surface === "dropdown"
          ? DROPDOWN_TRIGGER_RENDER
          : overflowConfig.surface === "drawer"
            ? DRAWER_TRIGGER_RENDER
            : SHEET_TRIGGER_RENDER
      }
      {...props}
    >
      {children ?? MORE_HORIZONTAL_ICON}
    </ToolbarPrimitive.Button>
  )
}

export interface ResponsiveActionBarOverflowContentProps
  extends
    Omit<ComponentProps<"div">, "className" | "ref">,
    ResponsiveActionBarOverflowPositioningProps {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly className?: string | undefined
  readonly showCloseButton?: boolean | undefined
  readonly initialFocus?: DrawerPrimitive.Popup.Props["initialFocus"]
  readonly finalFocus?: ResponsiveOverlayFinalFocus
}

export function ResponsiveActionBarOverflowContent({
  side = "top",
  align = "end",
  sideOffset = 4,
  alignOffset = 0,
  showCloseButton = true,
  initialFocus,
  finalFocus,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  children,
  ref,
  ...props
}: ResponsiveActionBarOverflowContentProps) {
  const isOpen = useResponsiveActionBarOverflowOpen()
  const config = useResponsiveActionBarOverflowConfig()
  const { resolveFinalFocus } = useResponsiveActionBarOverflowActions()

  const applyDropdownInitialFocus = useEffectEvent(() => {
    if (
      initialFocus === undefined ||
      initialFocus === false ||
      initialFocus === true
    ) {
      return
    }
    const target =
      typeof initialFocus === "function"
        ? initialFocus("")
        : initialFocus !== null &&
            typeof initialFocus === "object" &&
            "current" in initialFocus
          ? initialFocus.current
          : null
    if (target instanceof HTMLElement && target.isConnected) {
      queueMicrotask(() => {
        if (target.isConnected) {
          target.focus({ preventScroll: true })
        }
      })
    }
  })

  useEffect(() => {
    if (config.surface === "dropdown" && isOpen) {
      applyDropdownInitialFocus()
    }
  }, [config.surface, isOpen])

  if (config.surface === "dropdown") {
    const dropdownAriaProps =
      ariaLabelledBy !== undefined
        ? { "aria-labelledby": ariaLabelledBy }
        : ariaLabel !== undefined
          ? { "aria-label": ariaLabel }
          : {}

    return (
      <DropdownMenuContent
        ref={ref}
        side={side}
        align={align}
        sideOffset={sideOffset}
        alignOffset={alignOffset}
        finalFocus={resolveFinalFocus(finalFocus)}
        data-surface="dropdown"
        className={cn("w-auto", className)}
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
      surface={config.surface}
      edge={config.edge}
      open={isOpen}
      modal={config.modal}
      showCloseButton={showCloseButton}
      closeIcon={CLOSE_ICON}
      defaultAriaLabel="More actions"
      loopFocus={config.loopFocus}
      componentName="ResponsiveActionBarOverflow"
      innerDataSlot="responsive-action-bar-overflow-inner"
      bodyDataSlot="responsive-action-bar-overflow-body"
      initialFocus={initialFocus}
      finalFocus={finalFocus}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      className={className}
      {...props}
    >
      {children}
    </ActionSheetSurfaceContent>
  )
}

// ---------------------------------------------------------------------------
// Overflow Menu & Action Sheet Parts (Zero Toolbar.* Inside Portals)
// ---------------------------------------------------------------------------

export type ResponsiveActionBarOverflowGroupProps = ResponsiveMenuGroupProps
export type ResponsiveActionBarOverflowLabelProps = ResponsiveMenuLabelProps
export type ResponsiveActionBarOverflowItemState = ResponsiveMenuItemState
export type ResponsiveActionBarOverflowItemProps = ResponsiveMenuItemProps
export type ResponsiveActionBarOverflowCheckboxItemProps =
  ResponsiveMenuCheckboxItemProps<MenuPrimitive.CheckboxItem.ChangeEventDetails>
export type ResponsiveActionBarOverflowRadioGroupProps =
  ResponsiveMenuRadioGroupProps<MenuPrimitive.RadioGroup.ChangeEventDetails>
export type ResponsiveActionBarOverflowRadioItemProps =
  ResponsiveMenuRadioItemProps
export type ResponsiveActionBarOverflowSeparatorProps =
  ResponsiveMenuSeparatorProps
export type ResponsiveActionBarOverflowShortcutProps =
  ResponsiveMenuShortcutProps
export type ResponsiveActionBarOverflowSubProps = ResponsiveMenuSubProps<
  MenuPrimitive.SubmenuRoot.ChangeEventDetails,
  MenuPrimitive.Root.Actions
>
export type ResponsiveActionBarOverflowSubTriggerProps =
  ResponsiveMenuSubTriggerProps
export type ResponsiveActionBarOverflowSubContentProps =
  ResponsiveMenuSubContentProps

function useIsActionBarOverflowNative(): boolean {
  return useResponsiveActionBarOverflowConfig().surface === "dropdown"
}

const actionBarOverflowMenuParts = createResponsiveMenuParts<
  "dropdown",
  MenuPrimitive.CheckboxItem.ChangeEventDetails,
  MenuPrimitive.RadioGroup.ChangeEventDetails,
  MenuPrimitive.SubmenuRoot.ChangeEventDetails,
  MenuPrimitive.Root.Actions
>({
  nativeSurface: "dropdown",
  useIsNativeSurface: useIsActionBarOverflowNative,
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

export const ResponsiveActionBarOverflowGroup = actionBarOverflowMenuParts.Group
export const ResponsiveActionBarOverflowLabel = actionBarOverflowMenuParts.Label
export const ResponsiveActionBarOverflowItem = actionBarOverflowMenuParts.Item
export const ResponsiveActionBarOverflowCheckboxItem =
  actionBarOverflowMenuParts.CheckboxItem
export const ResponsiveActionBarOverflowRadioGroup =
  actionBarOverflowMenuParts.RadioGroup
export const ResponsiveActionBarOverflowRadioItem =
  actionBarOverflowMenuParts.RadioItem
export const ResponsiveActionBarOverflowSeparator =
  actionBarOverflowMenuParts.Separator
export const ResponsiveActionBarOverflowShortcut =
  actionBarOverflowMenuParts.Shortcut
export const ResponsiveActionBarOverflowSub = actionBarOverflowMenuParts.Sub
export const ResponsiveActionBarOverflowSubTrigger =
  actionBarOverflowMenuParts.SubTrigger
export const ResponsiveActionBarOverflowSubContent =
  actionBarOverflowMenuParts.SubContent

export type ResponsiveActionBarOverflowHeaderProps = Omit<
  ActionSheetHeaderProps,
  "surface" | "edge"
>

export function ResponsiveActionBarOverflowHeader({
  children,
  ...props
}: ResponsiveActionBarOverflowHeaderProps) {
  const { surface, edge } = useResponsiveActionBarOverflowConfig()
  if (surface === "dropdown") {
    return null
  }
  return (
    <OverflowInsideHeaderContext value={true}>
      <ActionSheetHeader surface={surface} edge={edge} {...props}>
        <div
          className={
            surface === "sheet" ? "flex flex-col gap-1.5 pe-8" : "contents"
          }
        >
          {children}
        </div>
      </ActionSheetHeader>
    </OverflowInsideHeaderContext>
  )
}

export type ResponsiveActionBarOverflowTitleProps = Omit<
  ActionSheetTitleProps,
  "surface" | "edge"
>

export function ResponsiveActionBarOverflowTitle(
  props: ResponsiveActionBarOverflowTitleProps,
) {
  const { surface, edge } = useResponsiveActionBarOverflowConfig()
  const insideHeader = use(OverflowInsideHeaderContext)
  if (surface === "dropdown") {
    return null
  }
  const titleNode = (
    <ActionSheetTitle surface={surface} edge={edge} {...props} />
  )
  if (insideHeader) {
    return titleNode
  }
  return (
    <ActionSheetHeader surface={surface} edge={edge}>
      <div
        className={
          surface === "sheet" ? "flex flex-col gap-1.5 pe-8" : "contents"
        }
      >
        {titleNode}
      </div>
    </ActionSheetHeader>
  )
}

export type ResponsiveActionBarOverflowDescriptionProps = Omit<
  ActionSheetDescriptionProps,
  "surface" | "edge"
>

export function ResponsiveActionBarOverflowDescription(
  props: ResponsiveActionBarOverflowDescriptionProps,
) {
  const { surface, edge } = useResponsiveActionBarOverflowConfig()
  return surface === "dropdown" ? null : (
    <ActionSheetDescription surface={surface} edge={edge} {...props} />
  )
}

export type ResponsiveActionBarOverflowFooterProps = Omit<
  ActionSheetFooterProps,
  "surface" | "edge"
>

export function ResponsiveActionBarOverflowFooter(
  props: ResponsiveActionBarOverflowFooterProps,
) {
  const { surface, edge } = useResponsiveActionBarOverflowConfig()
  return surface === "dropdown" ? null : (
    <ActionSheetFooter surface={surface} edge={edge} {...props} />
  )
}

export type ResponsiveActionBarOverflowCloseProps = Omit<
  ActionSheetCloseProps,
  "surface" | "edge"
>

export function ResponsiveActionBarOverflowClose(
  props: ResponsiveActionBarOverflowCloseProps,
) {
  const { surface, edge } = useResponsiveActionBarOverflowConfig()
  return <ActionSheetClose surface={surface} edge={edge} {...props} />
}
