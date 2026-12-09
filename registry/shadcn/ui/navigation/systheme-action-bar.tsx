"use client"

import {
  createContext,
  useId,
  useMemo,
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
import { Toolbar as ToolbarPrimitive } from "@base-ui/react/toolbar"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { cn } from "cn"
import { MoreHorizontalIcon } from "lucide-react"
import { type Button, buttonVariants } from "@/components/ui/button"
import { DrawerTrigger } from "@/components/ui/drawer"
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
} from "@/components/ui/dropdown-menu"
import {
  ActionSheetSurfaceContent,
  ResponsiveAdaptedMenuRoot,
  useMenuAdaptedOpenChangeHandlers,
  useResponsiveMenu,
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
  toBooleanModal,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useResponsiveOverlay,
  useResponsiveOverlayActions,
  useResponsiveOverlayController,
  useResponsiveOverlaySurface,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveOverlayPrimitiveActions,
  type ResponsiveSheetOptions,
  type ResponsiveShowCloseButton,
} from "@/components/ui/responsive-overlay"
import { SheetTrigger } from "@/components/ui/sheet"
import { useRequiredContext } from "@/lib/react-utils"
import {
  getResolvedSurfaceEdge,
  type Breakpoint,
  type ResponsiveInput,
  type ResponsiveModalProp,
} from "@/lib/responsive-engine"
import {
  normalizeActionBarDrawerSnapConfig,
  useSysthemeActionBarConfig,
  useSysthemeActionBarActions,
} from "@/components/ui/systheme-action-bar-core"

export {
  type SysthemeActionBarSurface,
  type SysthemeActionBarDismissReason,
  type SysthemeActionBarBarChangeEventDetails,
  type SysthemeActionBarChangeEventDetails,
  type SysthemeActionBarDrawerProps,
  type SysthemeActionBarSheetProps,
  type SysthemeActionBarAnnouncements,
  type SysthemeActionBarAnnouncementsProp,
  type SysthemeActionBarProps,
  SysthemeActionBar,
  type SysthemeActionBarContentProps,
  SysthemeActionBarContent,
  type SysthemeActionBarSelectionProps,
  SysthemeActionBarSelection,
  type SysthemeActionBarCountProps,
  SysthemeActionBarCount,
  type SysthemeActionBarClearProps,
  SysthemeActionBarClear,
  type SysthemeActionBarGroupProps,
  SysthemeActionBarGroup,
  type SysthemeActionBarActionProps,
  SysthemeActionBarAction,
  type SysthemeActionBarLinkProps,
  SysthemeActionBarLink,
  type SysthemeActionBarInputProps,
  SysthemeActionBarInput,
  type SysthemeActionBarSeparatorProps,
  SysthemeActionBarSeparator,
  type SysthemeActionBarTitleProps,
  SysthemeActionBarTitle,
  type SysthemeActionBarDescriptionProps,
  SysthemeActionBarDescription,
} from "@/components/ui/systheme-action-bar-core"

export type SysthemeActionBarOverflowSurface = "dropdown" | "drawer" | "sheet"

export type SysthemeActionBarOverflowChangeEventDetails =
  | MenuPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails

export type SysthemeActionBarOverflowDrawerProps = ResponsiveDrawerOptions
export type SysthemeActionBarOverflowSheetProps = ResponsiveSheetOptions
export type SysthemeActionBarOverflowActions = ResponsiveOverlayPrimitiveActions
export type SysthemeActionBarOverflowPopupState = ActionSheetPopupState

export type SysthemeActionBarOverflowPositioningProps = Pick<
  MenuPrimitive.Positioner.Props,
  "align" | "alignOffset" | "side" | "sideOffset"
>

const OVERFLOW_TRIGGER_TOUCH_TARGET_CLASS =
  "relative after:content-none after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-x-1/2 after:-translate-y-1/2 pointer-coarse:after:content-[''] data-[bar-surface=drawer]:after:content-[''] data-[bar-surface=sheet]:after:content-['']"

const SysthemeActionBarOverflowDisabledContext = /*#__PURE__*/ createContext<
  boolean | null
>(null)

function useSysthemeActionBarOverflowDisabled(): boolean {
  return useRequiredContext(
    SysthemeActionBarOverflowDisabledContext,
    "SysthemeActionBarOverflow parts",
    "<SysthemeActionBarOverflow>",
  )
}

export interface SysthemeActionBarOverflowProps<
  TBreakpoint extends string = Breakpoint,
> {
  readonly responsive?:
    ResponsiveInput<SysthemeActionBarOverflowSurface, TBreakpoint> | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: SysthemeActionBarOverflowChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<SysthemeActionBarOverflowActions | null> | undefined
  readonly modal?:
    ResponsiveModalProp<SysthemeActionBarOverflowSurface> | undefined
  readonly disabled?: boolean | undefined
  readonly loopFocus?: boolean | undefined
  readonly highlightItemOnHover?: boolean | undefined
  readonly orientation?: MenuPrimitive.Root.Orientation | undefined
  readonly closeParentOnEsc?: boolean | undefined
  readonly onItemHighlighted?:
    MenuPrimitive.Root.Props["onItemHighlighted"] | undefined
  readonly drawerProps?: SysthemeActionBarOverflowDrawerProps | undefined
  readonly sheetProps?: SysthemeActionBarOverflowSheetProps | undefined
  readonly children?: ReactNode | undefined
}

/**
 * Responsive Overflow menu for `SysthemeActionBar` adapting across
 * `"dropdown"` (`DropdownMenu side="top" align="end"`), modal Drawer Action
 * Sheet, and modal Sheet Action Sheet (reusing Tier 1 `responsive-action-sheet`
 * with zero `Toolbar.*` parts inside portals).
 */
export function SysthemeActionBarOverflow<
  TBreakpoint extends string = Breakpoint,
>({
  responsive,
  open,
  defaultOpen,
  onOpenChange,
  onOpenChangeComplete,
  actionsRef,
  modal,
  disabled = false,
  loopFocus,
  highlightItemOnHover,
  orientation,
  closeParentOnEsc,
  onItemHighlighted,
  drawerProps,
  sheetProps,
  children,
}: SysthemeActionBarOverflowProps<TBreakpoint>) {
  const overflowId = useId()
  const actionBarConfig = useSysthemeActionBarConfig()
  const { setOverflowOpen } = useSysthemeActionBarActions()
  const drilldownController = useDrilldownController()

  const normalizedDrawerSnapConfig = useMemo(
    () => normalizeActionBarDrawerSnapConfig(drawerProps),
    [drawerProps],
  )

  const effectiveDisabled = disabled || actionBarConfig.disabled

  // Inherit the outer Drawer edge for bare "drawer" / fallback resolutions while
  // letting explicit "drawer-<edge>" literals override it and keeping
  // defaultResponsive validation on its single deduplicated path.
  const inheritedDrawerEdge =
    actionBarConfig.surface === "drawer" ? actionBarConfig.edge : undefined

  const controller = useResponsiveOverlayController<
    SysthemeActionBarOverflowSurface,
    SysthemeActionBarOverflowChangeEventDetails,
    unknown,
    string
  >({
    responsive,
    nativeSurface: "dropdown",
    defaultDrawerEdge: inheritedDrawerEdge,
    open,
    defaultOpen,
    onOpenChange,
    disabled: effectiveDisabled,
    modal,
    defaultModal: true,
    drawerSnapPoints: normalizedDrawerSnapConfig,
    actionsRef,
    componentName: "SysthemeActionBarOverflow",
  })

  const { resolved, onOpenChange: controllerOnOpenChange } = controller
  const { close: closeOverflow } = controller.contextValue.actions
  const surface = resolved.surface
  const edge = "edge" in resolved ? resolved.edge : undefined
  const effectiveOpen = effectiveDisabled ? false : controller.open

  useIsomorphicLayoutEffect(() => {
    setOverflowOpen(overflowId, effectiveOpen)
    return () => {
      setOverflowOpen(overflowId, false)
    }
  }, [effectiveOpen, overflowId, setOverflowOpen])

  const { handleDrawerOpenChange, handleSheetOpenChange } =
    useMenuAdaptedOpenChangeHandlers<
      DrawerPrimitive.Root.ChangeEventDetails,
      DialogPrimitive.Root.ChangeEventDetails
    >({
      disabled: effectiveDisabled,
      drilldownController,
      onOpenChange: controllerOnOpenChange,
      isOpenControlled: open !== undefined,
      open: effectiveOpen,
      closeParentOnEsc,
    })

  return (
    <SysthemeActionBarOverflowDisabledContext value={effectiveDisabled}>
      <ResponsiveAdaptedMenuRoot
        overlayContextValue={controller.contextValue}
        surface={surface}
        edge={edge}
        open={effectiveOpen}
        isOpenControlled={open !== undefined}
        modal={controller.modal}
        swipeDirection={
          surface === "drawer" ? resolved.swipeDirection : undefined
        }
        loopFocus={loopFocus}
        closeParentOnEsc={closeParentOnEsc}
        disabled={effectiveDisabled}
        closeAll={closeOverflow}
        drilldownController={drilldownController}
        drawerProps={drawerProps}
        sheetProps={sheetProps}
        onDrawerOpenChange={handleDrawerOpenChange}
        onSheetOpenChange={handleSheetOpenChange}
        onOpenChangeComplete={onOpenChangeComplete}
        actionsRef={controller.actionsRef}
        snapPointsProps={controller.snapPointsProps}
      >
        {surface === "dropdown" ? (
          <DropdownMenu
            open={effectiveOpen}
            modal={toBooleanModal(controller.modal)}
            onOpenChange={controllerOnOpenChange}
            onOpenChangeComplete={onOpenChangeComplete}
            actionsRef={controller.actionsRef}
            disabled={effectiveDisabled}
            loopFocus={loopFocus}
            highlightItemOnHover={highlightItemOnHover}
            orientation={orientation}
            closeParentOnEsc={closeParentOnEsc}
            onItemHighlighted={onItemHighlighted}
          >
            {children}
          </DropdownMenu>
        ) : (
          children
        )}
      </ResponsiveAdaptedMenuRoot>
    </SysthemeActionBarOverflowDisabledContext>
  )
}

export interface SysthemeActionBarOverflowTriggerProps
  extends
    Omit<ToolbarPrimitive.Button.Props, "className" | "render" | "ref">,
    Pick<ComponentProps<typeof Button>, "variant" | "size"> {
  readonly ref?: Ref<HTMLButtonElement> | undefined
  readonly className?: string | undefined
}

export function SysthemeActionBarOverflowTrigger({
  className,
  variant = "ghost",
  size,
  disabled: disabledProp,
  focusableWhenDisabled = true,
  "aria-label": ariaLabel,
  children,
  ref,
  ...props
}: SysthemeActionBarOverflowTriggerProps) {
  const actionBarConfig = useSysthemeActionBarConfig()
  const overflowDisabled = useSysthemeActionBarOverflowDisabled()
  const surfaceState =
    useResponsiveOverlaySurface<SysthemeActionBarOverflowSurface>()
  const { actions } = useResponsiveOverlayActions()
  const resolvedSize = size ?? (children === undefined ? "icon-sm" : "sm")
  const mergedTriggerRef = useMergedRefs<HTMLButtonElement>(
    actions.setTriggerElement,
    ref,
  )

  const overflowTriggerRender =
    surfaceState.surface === "dropdown" ? (
      <DropdownMenuTrigger />
    ) : surfaceState.surface === "drawer" ? (
      <DrawerTrigger />
    ) : (
      <SheetTrigger />
    )

  return (
    <ToolbarPrimitive.Button
      ref={mergedTriggerRef}
      data-slot="systheme-action-bar-overflow-trigger"
      data-surface={surfaceState.surface}
      data-edge={getResolvedSurfaceEdge(surfaceState.resolved)}
      data-bar-surface={actionBarConfig.surface}
      disabled={Boolean(disabledProp) || overflowDisabled}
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
      render={overflowTriggerRender}
      {...props}
    >
      {children ?? <MoreHorizontalIcon aria-hidden="true" />}
    </ToolbarPrimitive.Button>
  )
}

export interface SysthemeActionBarOverflowContentProps
  extends
    Omit<ComponentProps<"div">, "className" | "style" | "ref">,
    SysthemeActionBarOverflowPositioningProps {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((
        state: SysthemeActionBarOverflowPopupState,
      ) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, SysthemeActionBarOverflowPopupState>
    | undefined
  readonly showCloseButton?:
    ResponsiveShowCloseButton<"drawer" | "sheet"> | undefined
  readonly closeIcon?: ReactNode | undefined
  readonly initialFocus?: DrawerPrimitive.Popup.Props["initialFocus"]
  readonly finalFocus?: ResponsiveOverlayFinalFocus
}

export function SysthemeActionBarOverflowContent({
  side = "top",
  align = "end",
  sideOffset = 4,
  alignOffset = 0,
  showCloseButton,
  closeIcon,
  initialFocus,
  finalFocus,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-describedby": ariaDescribedBy,
  className,
  style,
  render,
  children,
  ref,
  ...props
}: SysthemeActionBarOverflowContentProps) {
  useSysthemeActionBarOverflowDisabled()
  const { state, meta } =
    useResponsiveOverlay<SysthemeActionBarOverflowSurface>()
  const { state: menuState } =
    useResponsiveMenu<SysthemeActionBarOverflowSurface>()

  if (state.resolved.surface === "dropdown") {
    const dropdownAriaProps = {
      ...(ariaLabelledBy !== undefined
        ? { "aria-labelledby": ariaLabelledBy }
        : {}),
      ...(ariaDescribedBy !== undefined
        ? { "aria-describedby": ariaDescribedBy }
        : {}),
      ...(ariaLabelledBy === undefined && ariaLabel !== undefined
        ? { "aria-label": ariaLabel }
        : {}),
    }

    return (
      <NativeMenuContentSurface
        as={DropdownMenuContent}
        ref={ref}
        side={side}
        align={align}
        sideOffset={sideOffset}
        alignOffset={alignOffset}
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
      surface={state.resolved.surface}
      edge={state.resolved.edge}
      open={menuState.open}
      modal={state.modal}
      showCloseButton={showCloseButton}
      closeIcon={closeIcon}
      defaultAriaLabel="More actions"
      loopFocus={menuState.loopFocus}
      componentName="SysthemeActionBarOverflow"
      innerDataSlot="systheme-action-bar-overflow-inner"
      bodyDataSlot="systheme-action-bar-overflow-body"
      initialFocus={initialFocus}
      finalFocus={finalFocus}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      aria-describedby={ariaDescribedBy}
      className={className}
      style={style}
      render={render}
      {...props}
    >
      {children}
    </ActionSheetSurfaceContent>
  )
}

const ACTION_BAR_OVERFLOW_PART_CONFIG: ResponsiveMenuPartConfig<"dropdown"> = {
  nativeSurface: "dropdown",
  displayNamePrefix: "SysthemeActionBarOverflow",
  defaultSubContentAlignOffset: -3,
}

export const SysthemeActionBarOverflowGroup =
  /*#__PURE__*/ createResponsiveMenuGroup(
    ACTION_BAR_OVERFLOW_PART_CONFIG,
    DropdownMenuGroup,
  )
export const SysthemeActionBarOverflowLabel =
  /*#__PURE__*/ createResponsiveMenuLabel(
    ACTION_BAR_OVERFLOW_PART_CONFIG,
    DropdownMenuLabel,
  )
export const SysthemeActionBarOverflowItem =
  /*#__PURE__*/ createResponsiveMenuItem(
    ACTION_BAR_OVERFLOW_PART_CONFIG,
    DropdownMenuItem,
  )
export const SysthemeActionBarOverflowCheckboxItem =
  /*#__PURE__*/ createResponsiveMenuCheckboxItem(
    ACTION_BAR_OVERFLOW_PART_CONFIG,
    DropdownMenuCheckboxItem,
  )
export const SysthemeActionBarOverflowRadioGroup =
  /*#__PURE__*/ createResponsiveMenuRadioGroup(
    ACTION_BAR_OVERFLOW_PART_CONFIG,
    DropdownMenuRadioGroup,
  )
export const SysthemeActionBarOverflowRadioItem =
  /*#__PURE__*/ createResponsiveMenuRadioItem(
    ACTION_BAR_OVERFLOW_PART_CONFIG,
    DropdownMenuRadioItem,
  )
export const SysthemeActionBarOverflowSeparator =
  /*#__PURE__*/ createResponsiveMenuSeparator(
    ACTION_BAR_OVERFLOW_PART_CONFIG,
    DropdownMenuSeparator,
  )
export const SysthemeActionBarOverflowShortcut =
  /*#__PURE__*/ createResponsiveMenuShortcut(
    ACTION_BAR_OVERFLOW_PART_CONFIG,
    DropdownMenuShortcut,
  )
export const SysthemeActionBarOverflowSub =
  /*#__PURE__*/ createResponsiveMenuSub(
    ACTION_BAR_OVERFLOW_PART_CONFIG,
    DropdownMenuSub,
  )
export const SysthemeActionBarOverflowSubTrigger =
  /*#__PURE__*/ createResponsiveMenuSubTrigger(
    ACTION_BAR_OVERFLOW_PART_CONFIG,
    DropdownMenuSubTrigger,
  )
export const SysthemeActionBarOverflowSubContent =
  /*#__PURE__*/ createResponsiveMenuSubContent(
    ACTION_BAR_OVERFLOW_PART_CONFIG,
    DropdownMenuSubContent,
  )

export type SysthemeActionBarOverflowGroupProps = ComponentProps<
  typeof SysthemeActionBarOverflowGroup
>
export type SysthemeActionBarOverflowLabelProps = ComponentProps<
  typeof SysthemeActionBarOverflowLabel
>
export type SysthemeActionBarOverflowItemState = ResponsiveMenuItemState
export type SysthemeActionBarOverflowSelectableItemState =
  ResponsiveMenuSelectableItemState
export type SysthemeActionBarOverflowSubTriggerState =
  ResponsiveMenuSubTriggerState
export type SysthemeActionBarOverflowSubContentState =
  ResponsiveMenuSubContentState
export type SysthemeActionBarOverflowItemProps = ComponentProps<
  typeof SysthemeActionBarOverflowItem
>
export type SysthemeActionBarOverflowCheckboxItemProps = ComponentProps<
  typeof SysthemeActionBarOverflowCheckboxItem
>
export type SysthemeActionBarOverflowRadioGroupProps = ComponentProps<
  typeof SysthemeActionBarOverflowRadioGroup
>
export type SysthemeActionBarOverflowRadioItemProps = ComponentProps<
  typeof SysthemeActionBarOverflowRadioItem
>
export type SysthemeActionBarOverflowSeparatorProps = ComponentProps<
  typeof SysthemeActionBarOverflowSeparator
>
export type SysthemeActionBarOverflowShortcutProps = ComponentProps<
  typeof SysthemeActionBarOverflowShortcut
>
export type SysthemeActionBarOverflowSubProps = ComponentProps<
  typeof SysthemeActionBarOverflowSub
>
export type SysthemeActionBarOverflowSubTriggerProps = ComponentProps<
  typeof SysthemeActionBarOverflowSubTrigger
>
export type SysthemeActionBarOverflowSubContentProps = ComponentProps<
  typeof SysthemeActionBarOverflowSubContent
>

export type SysthemeActionBarOverflowHeaderProps = ResponsiveMenuHeaderProps
export type SysthemeActionBarOverflowTitleProps = ResponsiveMenuTitleProps
export type SysthemeActionBarOverflowDescriptionProps =
  ResponsiveMenuDescriptionProps
export type SysthemeActionBarOverflowFooterProps = ResponsiveMenuFooterProps
export type SysthemeActionBarOverflowCloseProps = ResponsiveMenuCloseProps

export const SysthemeActionBarOverflowHeader =
  /*#__PURE__*/ createResponsiveMenuHeader(ACTION_BAR_OVERFLOW_PART_CONFIG)
export const SysthemeActionBarOverflowTitle =
  /*#__PURE__*/ createResponsiveMenuTitle(ACTION_BAR_OVERFLOW_PART_CONFIG)
export const SysthemeActionBarOverflowDescription =
  /*#__PURE__*/ createResponsiveMenuDescription(ACTION_BAR_OVERFLOW_PART_CONFIG)
export const SysthemeActionBarOverflowFooter =
  /*#__PURE__*/ createResponsiveMenuFooter(ACTION_BAR_OVERFLOW_PART_CONFIG)
export const SysthemeActionBarOverflowClose =
  /*#__PURE__*/ createResponsiveMenuClose(ACTION_BAR_OVERFLOW_PART_CONFIG)
