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
import { useResponsiveConfig } from "@/lib/responsive-config-context"
import {
  getResolvedSurfaceEdge,
  type AdaptedSurfaceWithEdge,
  type Breakpoint,
  type DefaultResponsiveInput,
  type EdgeDirection,
  type ResponsiveInput,
  type ResponsiveModalProp,
  type ResponsiveSurfaceSpec,
} from "@/lib/responsive-engine"
import {
  type ResponsiveActionBarSurface,
  normalizeActionBarDrawerSnapConfig,
  useResponsiveActionBarConfig,
  useResponsiveActionBarActions,
} from "@/components/ui/responsive-action-bar-core"

export {
  type ResponsiveActionBarSurface,
  type ResponsiveActionBarDismissReason,
  type ResponsiveActionBarBarChangeEventDetails,
  type ResponsiveActionBarChangeEventDetails,
  type ResponsiveActionBarDrawerProps,
  type ResponsiveActionBarSheetProps,
  type ResponsiveActionBarAnnouncements,
  type ResponsiveActionBarAnnouncementsProp,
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

export type ResponsiveActionBarOverflowSurface = "dropdown" | "drawer" | "sheet"

export type ResponsiveActionBarOverflowChangeEventDetails =
  | MenuPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails

export type ResponsiveActionBarOverflowDrawerProps = ResponsiveDrawerOptions
export type ResponsiveActionBarOverflowSheetProps = ResponsiveSheetOptions
export type ResponsiveActionBarOverflowActions =
  ResponsiveOverlayPrimitiveActions
export type ResponsiveActionBarOverflowPopupState = ActionSheetPopupState

export type ResponsiveActionBarOverflowPositioningProps = Pick<
  MenuPrimitive.Positioner.Props,
  "align" | "alignOffset" | "side" | "sideOffset"
>

const OVERFLOW_TRIGGER_TOUCH_TARGET_CLASS =
  "relative after:content-none after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-x-1/2 after:-translate-y-1/2 pointer-coarse:after:content-[''] data-[bar-surface=drawer]:after:content-[''] data-[bar-surface=sheet]:after:content-['']"

/**
 * Propagates the outer `ResponsiveActionBar` Drawer edge into a nested
 * Overflow `responsive` input whenever the Overflow resolves to bare `"drawer"`
 * (without an explicit `"drawer-<edge>"`), preserving Base UI nested Drawer
 * stacking while letting explicit `"drawer-<edge>"` literals override it.
 * Translates `"native"` to `"dropdown"` strictly for inherited `defaultResponsive`.
 */
function applyInheritedDrawerEdge(
  responsive:
    ResponsiveInput<ResponsiveActionBarOverflowSurface, string> | undefined,
  defaultResponsive: DefaultResponsiveInput<string>,
  outerSurface: ResponsiveActionBarSurface,
  outerEdge: EdgeDirection | undefined,
): ResponsiveInput<ResponsiveActionBarOverflowSurface, string> | undefined {
  if (outerSurface !== "drawer" || outerEdge === undefined) {
    return responsive
  }
  const inheritedDrawer: AdaptedSurfaceWithEdge = `drawer-${outerEdge}`

  if (responsive === undefined) {
    if (typeof defaultResponsive === "string") {
      if (defaultResponsive === "base") {
        return undefined
      }
      return {
        base: inheritedDrawer,
        [defaultResponsive]: "dropdown",
      }
    }
    if (defaultResponsive == null || typeof defaultResponsive !== "object") {
      return undefined
    }
    const nextMap: Record<
      string,
      ResponsiveSurfaceSpec<ResponsiveActionBarOverflowSurface>
    > = defaultResponsive.base === undefined ? { base: inheritedDrawer } : {}

    for (const [tier, entry] of Object.entries(defaultResponsive)) {
      if (entry === undefined) {
        continue
      }
      if (entry === "native") {
        nextMap[tier] = "dropdown"
      } else if (entry === "drawer") {
        nextMap[tier] = inheritedDrawer
      } else {
        nextMap[tier] = entry
      }
    }

    return nextMap
  }

  if (typeof responsive === "string") {
    if (responsive === "base") {
      return responsive
    }
    return {
      base: inheritedDrawer,
      [responsive]: "dropdown",
    }
  }
  if (responsive == null || typeof responsive !== "object") {
    return responsive
  }

  const nextMap: Record<
    string,
    ResponsiveSurfaceSpec<ResponsiveActionBarOverflowSurface>
  > = responsive.base === undefined ? { base: inheritedDrawer } : {}

  for (const [tier, entry] of Object.entries(responsive)) {
    if (entry === undefined) {
      continue
    }
    nextMap[tier] = entry === "drawer" ? inheritedDrawer : entry
  }

  return nextMap
}

const ResponsiveActionBarOverflowDisabledContext = /*#__PURE__*/ createContext<
  boolean | null
>(null)

function useResponsiveActionBarOverflowDisabled(): boolean {
  return useRequiredContext(
    ResponsiveActionBarOverflowDisabledContext,
    "ResponsiveActionBarOverflow parts",
    "<ResponsiveActionBarOverflow>",
  )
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
  readonly actionsRef?:
    RefObject<ResponsiveActionBarOverflowActions | null> | undefined
  readonly modal?:
    ResponsiveModalProp<ResponsiveActionBarOverflowSurface> | undefined
  readonly disabled?: boolean | undefined
  readonly loopFocus?: boolean | undefined
  readonly highlightItemOnHover?: boolean | undefined
  readonly orientation?: MenuPrimitive.Root.Orientation | undefined
  readonly closeParentOnEsc?: boolean | undefined
  readonly onItemHighlighted?:
    MenuPrimitive.Root.Props["onItemHighlighted"] | undefined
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
}: ResponsiveActionBarOverflowProps<TBreakpoint>) {
  const overflowId = useId()
  const config = useResponsiveConfig()
  const actionBarConfig = useResponsiveActionBarConfig()
  const { setOverflowOpen } = useResponsiveActionBarActions()
  const drilldownController = useDrilldownController()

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

  const effectiveDisabled = disabled || actionBarConfig.disabled

  const controller = useResponsiveOverlayController<
    ResponsiveActionBarOverflowSurface,
    ResponsiveActionBarOverflowChangeEventDetails,
    unknown,
    string
  >({
    responsive: effectiveResponsive,
    nativeSurface: "dropdown",
    open,
    defaultOpen,
    onOpenChange,
    disabled: effectiveDisabled,
    modal,
    defaultModal: true,
    drawerSnapPoints: normalizedDrawerSnapConfig,
    actionsRef,
    componentName: "ResponsiveActionBarOverflow",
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
    })

  return (
    <ResponsiveActionBarOverflowDisabledContext value={effectiveDisabled}>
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
    </ResponsiveActionBarOverflowDisabledContext>
  )
}

export interface ResponsiveActionBarOverflowTriggerProps
  extends
    Omit<ToolbarPrimitive.Button.Props, "className" | "render" | "ref">,
    Pick<ComponentProps<typeof Button>, "variant" | "size"> {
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
  const overflowDisabled = useResponsiveActionBarOverflowDisabled()
  const surfaceState =
    useResponsiveOverlaySurface<ResponsiveActionBarOverflowSurface>()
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
      data-slot="responsive-action-bar-overflow-trigger"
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

export interface ResponsiveActionBarOverflowContentProps
  extends
    Omit<ComponentProps<"div">, "className" | "style" | "ref">,
    ResponsiveActionBarOverflowPositioningProps {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((
        state: ResponsiveActionBarOverflowPopupState,
      ) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, ResponsiveActionBarOverflowPopupState>
    | undefined
  readonly showCloseButton?:
    ResponsiveShowCloseButton<"drawer" | "sheet"> | undefined
  readonly closeIcon?: ReactNode | undefined
  readonly initialFocus?: DrawerPrimitive.Popup.Props["initialFocus"]
  readonly finalFocus?: ResponsiveOverlayFinalFocus
}

export function ResponsiveActionBarOverflowContent({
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
}: ResponsiveActionBarOverflowContentProps) {
  useResponsiveActionBarOverflowDisabled()
  const { state, meta } =
    useResponsiveOverlay<ResponsiveActionBarOverflowSurface>()
  const { state: menuState } =
    useResponsiveMenu<ResponsiveActionBarOverflowSurface>()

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
      componentName="ResponsiveActionBarOverflow"
      innerDataSlot="responsive-action-bar-overflow-inner"
      bodyDataSlot="responsive-action-bar-overflow-body"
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
  displayNamePrefix: "ResponsiveActionBarOverflow",
  defaultSubContentAlignOffset: -3,
}

export const ResponsiveActionBarOverflowGroup =
  /*#__PURE__*/ createResponsiveMenuGroup(
    ACTION_BAR_OVERFLOW_PART_CONFIG,
    DropdownMenuGroup,
  )
export const ResponsiveActionBarOverflowLabel =
  /*#__PURE__*/ createResponsiveMenuLabel(
    ACTION_BAR_OVERFLOW_PART_CONFIG,
    DropdownMenuLabel,
  )
export const ResponsiveActionBarOverflowItem =
  /*#__PURE__*/ createResponsiveMenuItem(
    ACTION_BAR_OVERFLOW_PART_CONFIG,
    DropdownMenuItem,
  )
export const ResponsiveActionBarOverflowCheckboxItem =
  /*#__PURE__*/ createResponsiveMenuCheckboxItem(
    ACTION_BAR_OVERFLOW_PART_CONFIG,
    DropdownMenuCheckboxItem,
  )
export const ResponsiveActionBarOverflowRadioGroup =
  /*#__PURE__*/ createResponsiveMenuRadioGroup(
    ACTION_BAR_OVERFLOW_PART_CONFIG,
    DropdownMenuRadioGroup,
  )
export const ResponsiveActionBarOverflowRadioItem =
  /*#__PURE__*/ createResponsiveMenuRadioItem(
    ACTION_BAR_OVERFLOW_PART_CONFIG,
    DropdownMenuRadioItem,
  )
export const ResponsiveActionBarOverflowSeparator =
  /*#__PURE__*/ createResponsiveMenuSeparator(
    ACTION_BAR_OVERFLOW_PART_CONFIG,
    DropdownMenuSeparator,
  )
export const ResponsiveActionBarOverflowShortcut =
  /*#__PURE__*/ createResponsiveMenuShortcut(
    ACTION_BAR_OVERFLOW_PART_CONFIG,
    DropdownMenuShortcut,
  )
export const ResponsiveActionBarOverflowSub =
  /*#__PURE__*/ createResponsiveMenuSub(
    ACTION_BAR_OVERFLOW_PART_CONFIG,
    DropdownMenuSub,
  )
export const ResponsiveActionBarOverflowSubTrigger =
  /*#__PURE__*/ createResponsiveMenuSubTrigger(
    ACTION_BAR_OVERFLOW_PART_CONFIG,
    DropdownMenuSubTrigger,
  )
export const ResponsiveActionBarOverflowSubContent =
  /*#__PURE__*/ createResponsiveMenuSubContent(
    ACTION_BAR_OVERFLOW_PART_CONFIG,
    DropdownMenuSubContent,
  )

export type ResponsiveActionBarOverflowGroupProps = ComponentProps<
  typeof ResponsiveActionBarOverflowGroup
>
export type ResponsiveActionBarOverflowLabelProps = ComponentProps<
  typeof ResponsiveActionBarOverflowLabel
>
export type ResponsiveActionBarOverflowItemState = ResponsiveMenuItemState
export type ResponsiveActionBarOverflowSelectableItemState =
  ResponsiveMenuSelectableItemState
export type ResponsiveActionBarOverflowSubTriggerState =
  ResponsiveMenuSubTriggerState
export type ResponsiveActionBarOverflowSubContentState =
  ResponsiveMenuSubContentState
export type ResponsiveActionBarOverflowItemProps = ComponentProps<
  typeof ResponsiveActionBarOverflowItem
>
export type ResponsiveActionBarOverflowCheckboxItemProps = ComponentProps<
  typeof ResponsiveActionBarOverflowCheckboxItem
>
export type ResponsiveActionBarOverflowRadioGroupProps = ComponentProps<
  typeof ResponsiveActionBarOverflowRadioGroup
>
export type ResponsiveActionBarOverflowRadioItemProps = ComponentProps<
  typeof ResponsiveActionBarOverflowRadioItem
>
export type ResponsiveActionBarOverflowSeparatorProps = ComponentProps<
  typeof ResponsiveActionBarOverflowSeparator
>
export type ResponsiveActionBarOverflowShortcutProps = ComponentProps<
  typeof ResponsiveActionBarOverflowShortcut
>
export type ResponsiveActionBarOverflowSubProps = ComponentProps<
  typeof ResponsiveActionBarOverflowSub
>
export type ResponsiveActionBarOverflowSubTriggerProps = ComponentProps<
  typeof ResponsiveActionBarOverflowSubTrigger
>
export type ResponsiveActionBarOverflowSubContentProps = ComponentProps<
  typeof ResponsiveActionBarOverflowSubContent
>

export type ResponsiveActionBarOverflowHeaderProps = ResponsiveMenuHeaderProps
export type ResponsiveActionBarOverflowTitleProps = ResponsiveMenuTitleProps
export type ResponsiveActionBarOverflowDescriptionProps =
  ResponsiveMenuDescriptionProps
export type ResponsiveActionBarOverflowFooterProps = ResponsiveMenuFooterProps
export type ResponsiveActionBarOverflowCloseProps = ResponsiveMenuCloseProps

export const ResponsiveActionBarOverflowHeader =
  /*#__PURE__*/ createResponsiveMenuHeader(ACTION_BAR_OVERFLOW_PART_CONFIG)
export const ResponsiveActionBarOverflowTitle =
  /*#__PURE__*/ createResponsiveMenuTitle(ACTION_BAR_OVERFLOW_PART_CONFIG)
export const ResponsiveActionBarOverflowDescription =
  /*#__PURE__*/ createResponsiveMenuDescription(ACTION_BAR_OVERFLOW_PART_CONFIG)
export const ResponsiveActionBarOverflowFooter =
  /*#__PURE__*/ createResponsiveMenuFooter(ACTION_BAR_OVERFLOW_PART_CONFIG)
export const ResponsiveActionBarOverflowClose =
  /*#__PURE__*/ createResponsiveMenuClose(ACTION_BAR_OVERFLOW_PART_CONFIG)
