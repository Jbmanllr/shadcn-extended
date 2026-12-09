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
  useAdaptiveActionBarActions,
  useAdaptiveActionBarConfig,
} from "@/components/ui/adaptive-action-bar-core"
import {
  AdaptiveDropdownMenu,
  AdaptiveDropdownMenuCheckboxItem,
  AdaptiveDropdownMenuClose,
  AdaptiveDropdownMenuContent,
  AdaptiveDropdownMenuDescription,
  AdaptiveDropdownMenuFooter,
  AdaptiveDropdownMenuGroup,
  AdaptiveDropdownMenuHeader,
  AdaptiveDropdownMenuItem,
  AdaptiveDropdownMenuLabel,
  AdaptiveDropdownMenuRadioGroup,
  AdaptiveDropdownMenuRadioItem,
  AdaptiveDropdownMenuSeparator,
  AdaptiveDropdownMenuShortcut,
  AdaptiveDropdownMenuSub,
  AdaptiveDropdownMenuSubContent,
  AdaptiveDropdownMenuSubTrigger,
  AdaptiveDropdownMenuTitle,
  AdaptiveDropdownMenuTrigger,
  type AdaptiveDropdownMenuActions,
  type AdaptiveDropdownMenuChangeEventDetails,
  type AdaptiveDropdownMenuCheckboxItemProps,
  type AdaptiveDropdownMenuCloseProps,
  type AdaptiveDropdownMenuContentProps,
  type AdaptiveDropdownMenuDescriptionProps,
  type AdaptiveDropdownMenuDrawerProps,
  type AdaptiveDropdownMenuFooterProps,
  type AdaptiveDropdownMenuGroupProps,
  type AdaptiveDropdownMenuHeaderProps,
  type AdaptiveDropdownMenuItemProps,
  type AdaptiveDropdownMenuItemState,
  type AdaptiveDropdownMenuLabelProps,
  type AdaptiveDropdownMenuPopupState,
  type AdaptiveDropdownMenuPositioningProps,
  type AdaptiveDropdownMenuRadioGroupProps,
  type AdaptiveDropdownMenuRadioItemProps,
  type AdaptiveDropdownMenuSelectableItemState,
  type AdaptiveDropdownMenuSeparatorProps,
  type AdaptiveDropdownMenuSheetProps,
  type AdaptiveDropdownMenuShortcutProps,
  type AdaptiveDropdownMenuSubContentProps,
  type AdaptiveDropdownMenuSubContentState,
  type AdaptiveDropdownMenuSubProps,
  type AdaptiveDropdownMenuSubTriggerProps,
  type AdaptiveDropdownMenuSubTriggerState,
  type AdaptiveDropdownMenuSurface,
  type AdaptiveDropdownMenuTitleProps,
} from "@/components/ui/adaptive-dropdown-menu"
import type { SheetSurfaceOptInProps } from "@/lib/overlay-surface-contract"
import {
  useIsomorphicLayoutEffect,
  useRequiredContext,
} from "@/lib/react-utils"
import type { Breakpoint, ResponsiveModalProp } from "@/lib/responsive-engine"

export {
  type AdaptiveActionBarSurface,
  type AdaptiveActionBarDismissReason,
  type AdaptiveActionBarBarChangeEventDetails,
  type AdaptiveActionBarChangeEventDetails,
  type AdaptiveActionBarDrawerProps,
  type AdaptiveActionBarSheetProps,
  type AdaptiveActionBarAnnouncements,
  type AdaptiveActionBarAnnouncementsProp,
  type AdaptiveActionBarProps,
  AdaptiveActionBar,
  type AdaptiveActionBarContentProps,
  AdaptiveActionBarContent,
  type AdaptiveActionBarSelectionProps,
  AdaptiveActionBarSelection,
  type AdaptiveActionBarCountProps,
  AdaptiveActionBarCount,
  type AdaptiveActionBarClearProps,
  AdaptiveActionBarClear,
  type AdaptiveActionBarGroupProps,
  AdaptiveActionBarGroup,
  type AdaptiveActionBarActionProps,
  AdaptiveActionBarAction,
  type AdaptiveActionBarLinkProps,
  AdaptiveActionBarLink,
  type AdaptiveActionBarInputProps,
  AdaptiveActionBarInput,
  type AdaptiveActionBarSeparatorProps,
  AdaptiveActionBarSeparator,
  type AdaptiveActionBarTitleProps,
  AdaptiveActionBarTitle,
  type AdaptiveActionBarDescriptionProps,
  AdaptiveActionBarDescription,
} from "@/components/ui/adaptive-action-bar-core"

export type AdaptiveActionBarOverflowSurface = AdaptiveDropdownMenuSurface

export type AdaptiveActionBarOverflowChangeEventDetails =
  AdaptiveDropdownMenuChangeEventDetails

export type AdaptiveActionBarOverflowDrawerProps =
  AdaptiveDropdownMenuDrawerProps
export type AdaptiveActionBarOverflowSheetProps = AdaptiveDropdownMenuSheetProps
export type AdaptiveActionBarOverflowActions = AdaptiveDropdownMenuActions
export type AdaptiveActionBarOverflowPopupState = AdaptiveDropdownMenuPopupState
export type AdaptiveActionBarOverflowPositioningProps =
  AdaptiveDropdownMenuPositioningProps

const ACTION_BAR_OVERFLOW_IDENTITY: ActionSheetContentIdentity =
  /*#__PURE__*/ Object.freeze({
    componentName: "AdaptiveActionBarOverflow",
    innerDataSlot: "adaptive-action-bar-overflow-inner",
    bodyDataSlot: "adaptive-action-bar-overflow-body",
  })

const AdaptiveActionBarOverflowDisabledContext = /*#__PURE__*/ createContext<
  boolean | null
>(null)

function useAdaptiveActionBarOverflowDisabled(): boolean {
  return useRequiredContext(
    AdaptiveActionBarOverflowDisabledContext,
    "AdaptiveActionBarOverflow parts",
    "<AdaptiveActionBarOverflow>",
  )
}

function ActionBarOverflowOpenTracker({
  overflowId,
}: {
  readonly overflowId: string
}) {
  const { setOverflowOpen } = useAdaptiveActionBarActions()
  const { state } = useActionSheetMenu<AdaptiveActionBarOverflowSurface>()

  useIsomorphicLayoutEffect(() => {
    setOverflowOpen(overflowId, state.open)
    return () => {
      setOverflowOpen(overflowId, false)
    }
  }, [overflowId, setOverflowOpen, state.open])

  return null
}

interface AdaptiveActionBarOverflowBaseProps {
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: AdaptiveActionBarOverflowChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<AdaptiveActionBarOverflowActions | null> | undefined
  readonly modal?:
    ResponsiveModalProp<AdaptiveActionBarOverflowSurface> | undefined
  readonly disabled?: boolean | undefined
  readonly loopFocus?: boolean | undefined
  readonly highlightItemOnHover?: boolean | undefined
  readonly orientation?: MenuPrimitive.Root.Orientation | undefined
  readonly closeParentOnEsc?: boolean | undefined
  readonly onItemHighlighted?:
    MenuPrimitive.Root.Props["onItemHighlighted"] | undefined
  readonly drawerProps?: AdaptiveActionBarOverflowDrawerProps | undefined
  readonly children?: ReactNode | undefined
}

export type AdaptiveActionBarOverflowProps<
  TBreakpoint extends string = Breakpoint,
> = AdaptiveActionBarOverflowBaseProps &
  SheetSurfaceOptInProps<
    "dropdown",
    ActionSheetSheetSurfaceAdapter,
    AdaptiveActionBarOverflowSheetProps,
    TBreakpoint
  >

/**
 * Responsive Overflow menu for `AdaptiveActionBar` composing
 * `AdaptiveDropdownMenu` directly (`0 B` stock `Sheet` and `0 B` drill-down by
 * default; opt-in `sheetSurface={actionSheetSheetSurface}` for single-portal
 * Sheet drill-down), preserving flat-literal Drawer edge inheritance and strict
 * portal `CompositeList` isolation.
 */
export function AdaptiveActionBarOverflow<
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
}: AdaptiveActionBarOverflowProps<TBreakpoint>) {
  const overflowId = useId()
  const actionBarConfig = useAdaptiveActionBarConfig()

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
    <AdaptiveActionBarOverflowDisabledContext value={effectiveDisabled}>
      <ActionSheetDefaultDrawerEdgeContext value={inheritedDrawerEdge}>
        <ActionSheetContentIdentityContext value={ACTION_BAR_OVERFLOW_IDENTITY}>
          <AdaptiveDropdownMenu<unknown, TBreakpoint>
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
              AdaptiveActionBarOverflowSheetProps,
              TBreakpoint
            >)}
          >
            <ActionBarOverflowOpenTracker overflowId={overflowId} />
            {children}
          </AdaptiveDropdownMenu>
        </ActionSheetContentIdentityContext>
      </ActionSheetDefaultDrawerEdgeContext>
    </AdaptiveActionBarOverflowDisabledContext>
  )
}

export interface AdaptiveActionBarOverflowTriggerProps
  extends
    Omit<ToolbarPrimitive.Button.Props, "className" | "render" | "ref">,
    Pick<ComponentProps<typeof Button>, "variant" | "size"> {
  readonly ref?: Ref<HTMLButtonElement> | undefined
  readonly className?: string | undefined
}

export function AdaptiveActionBarOverflowTrigger({
  className,
  variant = "ghost",
  size,
  disabled: disabledProp,
  focusableWhenDisabled = true,
  "aria-label": ariaLabel,
  children,
  ref,
  ...props
}: AdaptiveActionBarOverflowTriggerProps) {
  const actionBarConfig = useAdaptiveActionBarConfig()
  const overflowDisabled = useAdaptiveActionBarOverflowDisabled()
  const { state: menuState } =
    useActionSheetMenu<AdaptiveActionBarOverflowSurface>()
  const resolvedSize = size ?? (children === undefined ? "icon-sm" : "sm")

  return (
    <ToolbarPrimitive.Button
      ref={ref}
      data-slot="adaptive-action-bar-overflow-trigger"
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
        <AdaptiveDropdownMenuTrigger
          render={<Button variant={variant} size={resolvedSize} />}
        />
      }
      {...props}
    >
      {children ?? <MoreHorizontalIcon aria-hidden="true" />}
    </ToolbarPrimitive.Button>
  )
}

export type AdaptiveActionBarOverflowContentProps =
  AdaptiveDropdownMenuContentProps

export function AdaptiveActionBarOverflowContent({
  side = "top",
  align = "end",
  sideOffset = 4,
  alignOffset = 0,
  defaultAriaLabel = "More actions",
  ...props
}: AdaptiveActionBarOverflowContentProps) {
  useAdaptiveActionBarOverflowDisabled()
  return (
    <AdaptiveDropdownMenuContent
      side={side}
      align={align}
      sideOffset={sideOffset}
      alignOffset={alignOffset}
      defaultAriaLabel={defaultAriaLabel}
      {...props}
    />
  )
}

export type AdaptiveActionBarOverflowGroupProps = AdaptiveDropdownMenuGroupProps
export type AdaptiveActionBarOverflowLabelProps = AdaptiveDropdownMenuLabelProps
export type AdaptiveActionBarOverflowItemState = AdaptiveDropdownMenuItemState
export type AdaptiveActionBarOverflowSelectableItemState =
  AdaptiveDropdownMenuSelectableItemState
export type AdaptiveActionBarOverflowSubTriggerState =
  AdaptiveDropdownMenuSubTriggerState
export type AdaptiveActionBarOverflowSubContentState =
  AdaptiveDropdownMenuSubContentState
export type AdaptiveActionBarOverflowItemProps = AdaptiveDropdownMenuItemProps
export type AdaptiveActionBarOverflowCheckboxItemProps =
  AdaptiveDropdownMenuCheckboxItemProps
export type AdaptiveActionBarOverflowRadioGroupProps =
  AdaptiveDropdownMenuRadioGroupProps
export type AdaptiveActionBarOverflowRadioItemProps =
  AdaptiveDropdownMenuRadioItemProps
export type AdaptiveActionBarOverflowSeparatorProps =
  AdaptiveDropdownMenuSeparatorProps
export type AdaptiveActionBarOverflowShortcutProps =
  AdaptiveDropdownMenuShortcutProps
export type AdaptiveActionBarOverflowSubProps = AdaptiveDropdownMenuSubProps
export type AdaptiveActionBarOverflowSubTriggerProps =
  AdaptiveDropdownMenuSubTriggerProps
export type AdaptiveActionBarOverflowSubContentProps =
  AdaptiveDropdownMenuSubContentProps
export type AdaptiveActionBarOverflowHeaderProps =
  AdaptiveDropdownMenuHeaderProps
export type AdaptiveActionBarOverflowTitleProps = AdaptiveDropdownMenuTitleProps
export type AdaptiveActionBarOverflowDescriptionProps =
  AdaptiveDropdownMenuDescriptionProps
export type AdaptiveActionBarOverflowFooterProps =
  AdaptiveDropdownMenuFooterProps
export type AdaptiveActionBarOverflowCloseProps = AdaptiveDropdownMenuCloseProps

export const AdaptiveActionBarOverflowGroup = AdaptiveDropdownMenuGroup
export const AdaptiveActionBarOverflowLabel = AdaptiveDropdownMenuLabel
export const AdaptiveActionBarOverflowItem = AdaptiveDropdownMenuItem
export const AdaptiveActionBarOverflowCheckboxItem =
  AdaptiveDropdownMenuCheckboxItem
export const AdaptiveActionBarOverflowRadioGroup =
  AdaptiveDropdownMenuRadioGroup
export const AdaptiveActionBarOverflowRadioItem = AdaptiveDropdownMenuRadioItem
export const AdaptiveActionBarOverflowSeparator = AdaptiveDropdownMenuSeparator
export const AdaptiveActionBarOverflowShortcut = AdaptiveDropdownMenuShortcut
export const AdaptiveActionBarOverflowSub = AdaptiveDropdownMenuSub
export const AdaptiveActionBarOverflowSubTrigger =
  AdaptiveDropdownMenuSubTrigger

export function AdaptiveActionBarOverflowSubContent({
  alignOffset = -3,
  ...props
}: AdaptiveActionBarOverflowSubContentProps) {
  return <AdaptiveDropdownMenuSubContent alignOffset={alignOffset} {...props} />
}

export const AdaptiveActionBarOverflowHeader = AdaptiveDropdownMenuHeader
export const AdaptiveActionBarOverflowTitle = AdaptiveDropdownMenuTitle
export const AdaptiveActionBarOverflowDescription =
  AdaptiveDropdownMenuDescription
export const AdaptiveActionBarOverflowFooter = AdaptiveDropdownMenuFooter
export const AdaptiveActionBarOverflowClose = AdaptiveDropdownMenuClose
