"use client"

import {
  createContext,
  useId,
  useMemo,
  type ComponentProps,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import type { Menu as MenuPrimitive } from "@base-ui/react/menu"
import { Toolbar as ToolbarPrimitive } from "@base-ui/react/toolbar"
import { cn } from "cn"
import { MoreHorizontalIcon } from "lucide-react"

import {
  ActionSheetContentIdentityContext,
  ActionSheetDefaultDrawerEdgeContext,
  useActionSheetMenu,
  type ActionSheetContentIdentity,
  type ActionSheetSheetSurfaceAdapter,
} from "@/components/ui/action-sheet-core"
import { Button } from "@/components/ui/button"
import {
  normalizeActionBarDrawerSnapConfig,
  useSysthemeActionBarActions,
  useSysthemeActionBarConfig,
} from "@/components/ui/systheme-action-bar-core"
import {
  SysthemeDropdownMenu,
  SysthemeDropdownMenuCheckboxItem,
  SysthemeDropdownMenuClose,
  SysthemeDropdownMenuContent,
  SysthemeDropdownMenuDescription,
  SysthemeDropdownMenuFooter,
  SysthemeDropdownMenuGroup,
  SysthemeDropdownMenuHeader,
  SysthemeDropdownMenuItem,
  SysthemeDropdownMenuLabel,
  SysthemeDropdownMenuRadioGroup,
  SysthemeDropdownMenuRadioItem,
  SysthemeDropdownMenuSeparator,
  SysthemeDropdownMenuShortcut,
  SysthemeDropdownMenuSub,
  SysthemeDropdownMenuSubContent,
  SysthemeDropdownMenuSubTrigger,
  SysthemeDropdownMenuTitle,
  SysthemeDropdownMenuTrigger,
  type SysthemeDropdownMenuActions,
  type SysthemeDropdownMenuChangeEventDetails,
  type SysthemeDropdownMenuCheckboxItemProps,
  type SysthemeDropdownMenuCloseProps,
  type SysthemeDropdownMenuContentProps,
  type SysthemeDropdownMenuDescriptionProps,
  type SysthemeDropdownMenuDrawerProps,
  type SysthemeDropdownMenuFooterProps,
  type SysthemeDropdownMenuGroupProps,
  type SysthemeDropdownMenuHeaderProps,
  type SysthemeDropdownMenuItemProps,
  type SysthemeDropdownMenuItemState,
  type SysthemeDropdownMenuLabelProps,
  type SysthemeDropdownMenuPopupState,
  type SysthemeDropdownMenuPositioningProps,
  type SysthemeDropdownMenuRadioGroupProps,
  type SysthemeDropdownMenuRadioItemProps,
  type SysthemeDropdownMenuSelectableItemState,
  type SysthemeDropdownMenuSeparatorProps,
  type SysthemeDropdownMenuSheetProps,
  type SysthemeDropdownMenuShortcutProps,
  type SysthemeDropdownMenuSubContentProps,
  type SysthemeDropdownMenuSubContentState,
  type SysthemeDropdownMenuSubProps,
  type SysthemeDropdownMenuSubTriggerProps,
  type SysthemeDropdownMenuSubTriggerState,
  type SysthemeDropdownMenuSurface,
  type SysthemeDropdownMenuTitleProps,
} from "@/components/ui/systheme-dropdown-menu"
import type { SheetSurfaceOptInProps } from "@/lib/overlay-surface-contract"
import {
  useIsomorphicLayoutEffect,
  useRequiredContext,
} from "@/lib/react-utils"
import type { Breakpoint, ResponsiveModalProp } from "@/lib/responsive-engine"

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

export type SysthemeActionBarOverflowSurface = SysthemeDropdownMenuSurface

export type SysthemeActionBarOverflowChangeEventDetails =
  SysthemeDropdownMenuChangeEventDetails

export type SysthemeActionBarOverflowDrawerProps =
  SysthemeDropdownMenuDrawerProps
export type SysthemeActionBarOverflowSheetProps = SysthemeDropdownMenuSheetProps
export type SysthemeActionBarOverflowActions = SysthemeDropdownMenuActions
export type SysthemeActionBarOverflowPopupState = SysthemeDropdownMenuPopupState
export type SysthemeActionBarOverflowPositioningProps =
  SysthemeDropdownMenuPositioningProps

const ACTION_BAR_OVERFLOW_IDENTITY: ActionSheetContentIdentity =
  /*#__PURE__*/ Object.freeze({
    componentName: "SysthemeActionBarOverflow",
    innerDataSlot: "systheme-action-bar-overflow-inner",
    bodyDataSlot: "systheme-action-bar-overflow-body",
  })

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

function ActionBarOverflowOpenTracker({
  overflowId,
}: {
  readonly overflowId: string
}) {
  const { setOverflowOpen } = useSysthemeActionBarActions()
  const { state } = useActionSheetMenu<SysthemeActionBarOverflowSurface>()

  useIsomorphicLayoutEffect(() => {
    setOverflowOpen(overflowId, state.open)
    return () => {
      setOverflowOpen(overflowId, false)
    }
  }, [overflowId, setOverflowOpen, state.open])

  return null
}

interface SysthemeActionBarOverflowBaseProps {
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
  readonly children?: ReactNode | undefined
}

export type SysthemeActionBarOverflowProps<
  TBreakpoint extends string = Breakpoint,
> = SysthemeActionBarOverflowBaseProps &
  SheetSurfaceOptInProps<
    "dropdown",
    ActionSheetSheetSurfaceAdapter,
    SysthemeActionBarOverflowSheetProps,
    TBreakpoint
  >

/**
 * Responsive Overflow menu for `SysthemeActionBar` composing
 * `SysthemeDropdownMenu` directly (`0 B` stock `Sheet` and `0 B` drill-down by
 * default; opt-in `sheetSurface={actionSheetSheetSurface}` for single-portal
 * Sheet drill-down), preserving flat-literal Drawer edge inheritance and strict
 * portal `CompositeList` isolation.
 */
export function SysthemeActionBarOverflow<
  TBreakpoint extends string = Breakpoint,
>({
  responsive,
  sheetSurface,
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

  const normalizedDrawerProps = useMemo(
    () => normalizeActionBarDrawerSnapConfig(drawerProps),
    [drawerProps],
  )

  const effectiveDisabled = disabled || actionBarConfig.disabled

  // Inherit the outer Drawer edge for bare "drawer" / fallback resolutions while
  // letting explicit "drawer-<edge>" literals override it and keeping
  // defaultResponsive validation on its single deduplicated path.
  const inheritedDrawerEdge =
    actionBarConfig.surface === "drawer" ? actionBarConfig.edge : undefined

  const dropdownProps =
    sheetSurface !== undefined
      ? ({
          responsive,
          sheetSurface,
          sheetProps,
        } as const)
      : ({
          responsive,
        } as const)

  return (
    <SysthemeActionBarOverflowDisabledContext value={effectiveDisabled}>
      <ActionSheetDefaultDrawerEdgeContext value={inheritedDrawerEdge}>
        <ActionSheetContentIdentityContext value={ACTION_BAR_OVERFLOW_IDENTITY}>
          <SysthemeDropdownMenu<unknown, TBreakpoint>
            open={open}
            defaultOpen={defaultOpen}
            onOpenChange={onOpenChange}
            onOpenChangeComplete={onOpenChangeComplete}
            actionsRef={actionsRef}
            modal={modal}
            disabled={effectiveDisabled}
            loopFocus={loopFocus}
            highlightItemOnHover={highlightItemOnHover}
            orientation={orientation}
            closeParentOnEsc={closeParentOnEsc}
            onItemHighlighted={onItemHighlighted}
            drawerProps={normalizedDrawerProps}
            {...(dropdownProps as SheetSurfaceOptInProps<
              "dropdown",
              ActionSheetSheetSurfaceAdapter,
              SysthemeActionBarOverflowSheetProps,
              TBreakpoint
            >)}
          >
            <ActionBarOverflowOpenTracker overflowId={overflowId} />
            {children}
          </SysthemeDropdownMenu>
        </ActionSheetContentIdentityContext>
      </ActionSheetDefaultDrawerEdgeContext>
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
  const { state: menuState } =
    useActionSheetMenu<SysthemeActionBarOverflowSurface>()
  const resolvedSize = size ?? (children === undefined ? "icon-sm" : "sm")

  return (
    <ToolbarPrimitive.Button
      ref={ref}
      data-slot="systheme-action-bar-overflow-trigger"
      data-surface={menuState.surface}
      data-edge={menuState.edge}
      data-bar-surface={actionBarConfig.surface}
      disabled={Boolean(disabledProp) || overflowDisabled}
      focusableWhenDisabled={focusableWhenDisabled}
      aria-label={
        ariaLabel ?? (children === undefined ? "More actions" : undefined)
      }
      className={cn(
        "relative after:content-none after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-x-1/2 after:-translate-y-1/2 pointer-coarse:after:content-[''] data-[bar-surface=drawer]:after:content-[''] data-[bar-surface=sheet]:after:content-[''] data-disabled:opacity-50",
        className,
      )}
      render={
        <SysthemeDropdownMenuTrigger
          render={<Button variant={variant} size={resolvedSize} />}
        />
      }
      {...props}
    >
      {children ?? <MoreHorizontalIcon aria-hidden="true" />}
    </ToolbarPrimitive.Button>
  )
}

export type SysthemeActionBarOverflowContentProps =
  SysthemeDropdownMenuContentProps

export function SysthemeActionBarOverflowContent({
  side = "top",
  align = "end",
  sideOffset = 4,
  alignOffset = 0,
  defaultAriaLabel = "More actions",
  ...props
}: SysthemeActionBarOverflowContentProps) {
  useSysthemeActionBarOverflowDisabled()
  return (
    <SysthemeDropdownMenuContent
      side={side}
      align={align}
      sideOffset={sideOffset}
      alignOffset={alignOffset}
      defaultAriaLabel={defaultAriaLabel}
      {...props}
    />
  )
}

export type SysthemeActionBarOverflowGroupProps = SysthemeDropdownMenuGroupProps
export type SysthemeActionBarOverflowLabelProps = SysthemeDropdownMenuLabelProps
export type SysthemeActionBarOverflowItemState = SysthemeDropdownMenuItemState
export type SysthemeActionBarOverflowSelectableItemState =
  SysthemeDropdownMenuSelectableItemState
export type SysthemeActionBarOverflowSubTriggerState =
  SysthemeDropdownMenuSubTriggerState
export type SysthemeActionBarOverflowSubContentState =
  SysthemeDropdownMenuSubContentState
export type SysthemeActionBarOverflowItemProps = SysthemeDropdownMenuItemProps
export type SysthemeActionBarOverflowCheckboxItemProps =
  SysthemeDropdownMenuCheckboxItemProps
export type SysthemeActionBarOverflowRadioGroupProps =
  SysthemeDropdownMenuRadioGroupProps
export type SysthemeActionBarOverflowRadioItemProps =
  SysthemeDropdownMenuRadioItemProps
export type SysthemeActionBarOverflowSeparatorProps =
  SysthemeDropdownMenuSeparatorProps
export type SysthemeActionBarOverflowShortcutProps =
  SysthemeDropdownMenuShortcutProps
export type SysthemeActionBarOverflowSubProps = SysthemeDropdownMenuSubProps
export type SysthemeActionBarOverflowSubTriggerProps =
  SysthemeDropdownMenuSubTriggerProps
export type SysthemeActionBarOverflowSubContentProps =
  SysthemeDropdownMenuSubContentProps
export type SysthemeActionBarOverflowHeaderProps =
  SysthemeDropdownMenuHeaderProps
export type SysthemeActionBarOverflowTitleProps = SysthemeDropdownMenuTitleProps
export type SysthemeActionBarOverflowDescriptionProps =
  SysthemeDropdownMenuDescriptionProps
export type SysthemeActionBarOverflowFooterProps =
  SysthemeDropdownMenuFooterProps
export type SysthemeActionBarOverflowCloseProps = SysthemeDropdownMenuCloseProps

export const SysthemeActionBarOverflowGroup = SysthemeDropdownMenuGroup
export const SysthemeActionBarOverflowLabel = SysthemeDropdownMenuLabel
export const SysthemeActionBarOverflowItem = SysthemeDropdownMenuItem
export const SysthemeActionBarOverflowCheckboxItem =
  SysthemeDropdownMenuCheckboxItem
export const SysthemeActionBarOverflowRadioGroup =
  SysthemeDropdownMenuRadioGroup
export const SysthemeActionBarOverflowRadioItem = SysthemeDropdownMenuRadioItem
export const SysthemeActionBarOverflowSeparator = SysthemeDropdownMenuSeparator
export const SysthemeActionBarOverflowShortcut = SysthemeDropdownMenuShortcut
export const SysthemeActionBarOverflowSub = SysthemeDropdownMenuSub
export const SysthemeActionBarOverflowSubTrigger =
  SysthemeDropdownMenuSubTrigger

export function SysthemeActionBarOverflowSubContent({
  alignOffset = -3,
  ...props
}: SysthemeActionBarOverflowSubContentProps) {
  return <SysthemeDropdownMenuSubContent alignOffset={alignOffset} {...props} />
}

export const SysthemeActionBarOverflowHeader = SysthemeDropdownMenuHeader
export const SysthemeActionBarOverflowTitle = SysthemeDropdownMenuTitle
export const SysthemeActionBarOverflowDescription =
  SysthemeDropdownMenuDescription
export const SysthemeActionBarOverflowFooter = SysthemeDropdownMenuFooter
export const SysthemeActionBarOverflowClose = SysthemeDropdownMenuClose
