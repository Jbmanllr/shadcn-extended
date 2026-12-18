"use client"

import type { NavbarProps } from "@/components/ui/shadcn-extended/navbar-core"
import type {
  BarBehavior,
  BarBreakpointValue,
  BarFlow,
  BarPreset,
} from "@/lib/bar-axis-engine"
import type { Breakpoint, EdgeDirection } from "@/lib/responsive-config"

export {
  Navbar,
  NavbarProvider,
  useNavbarActions,
  useNavbarDisclosure,
  useNavbarLayout,
  useNavbarScroll,
  type NavbarActionsContextValue,
  type NavbarConfigProps,
  type NavbarDisclosureContextValue,
  type NavbarDomProps,
  type NavbarLayoutContextValue,
  type NavbarMinimizeBehavior,
  type NavbarProps,
  type NavbarProviderProps,
  type NavbarScrollContextValue,
  type NavbarScrollCssVarsOption,
  type NavbarState,
} from "@/components/ui/shadcn-extended/navbar-core"

export {
  NavbarAccessory,
  NavbarContent,
  type NavbarAccessoryPlacement,
  type NavbarAccessoryProps,
  type NavbarAccessoryState,
  type NavbarContentProps,
  type NavbarContentState,
} from "@/components/ui/shadcn-extended/navbar-content"

export {
  NavbarActions,
  NavbarBadge,
  NavbarBrand,
  NavbarInset,
  NavbarLayout,
  NavbarSeparator,
  type NavbarActionsProps,
  type NavbarActionsState,
  type NavbarBadgeProps,
  type NavbarBadgeState,
  type NavbarBrandProps,
  type NavbarBrandState,
  type NavbarInsetProps,
  type NavbarInsetState,
  type NavbarLayoutProps,
  type NavbarLayoutState,
  type NavbarSeparatorProps,
  type NavbarSeparatorState,
} from "@/components/ui/shadcn-extended/navbar-parts"

export {
  NavbarIndicator,
  NavbarItem,
  NavbarLabel,
  NavbarLink,
  NavbarList,
  NavbarNav,
  type NavbarIndicatorProps,
  type NavbarIndicatorState,
  type NavbarItemProps,
  type NavbarItemState,
  type NavbarLabelProps,
  type NavbarLabelState,
  type NavbarLinkProps,
  type NavbarLinkState,
  type NavbarListProps,
  type NavbarListState,
  type NavbarNavProps,
  type NavbarNavState,
} from "@/components/ui/shadcn-extended/navbar-nav"

export {
  NavbarClose,
  NavbarTrigger,
  type NavbarCloseProps,
  type NavbarCloseState,
  type NavbarTriggerProps,
  type NavbarTriggerState,
} from "@/components/ui/shadcn-extended/navbar-disclosure"

export {
  createNavbarHandle,
  type BarFocusOnOpen,
  type BarOpenInteractionModality,
  type NavbarCloseOptions,
  type NavbarHandle,
  type NavbarHandleSnapshot,
  type NavbarOpenChangeEventDetails,
  type NavbarOpenChangeReason,
} from "@/hooks/use-bar-disclosure"

export type { CommandShortcutOptions } from "@/lib/keyboard-shortcut-store"

export type {
  BarAxisConfigInput,
  BarBehavior,
  BarBorder,
  BarBreakpointValue,
  BarChrome,
  BarDensity,
  BarEdgeOffset,
  BarFill,
  BarFlow,
  BarItemDisplay,
  BarKeyboardBehavior,
  BarLandmark,
  BarOrientation,
  BarPopupSide,
  BarPreset,
  BarRailMode,
  BarSafeAreaConfig,
  BarScrollAxisMap,
  BarShadow,
  BarToggleableScrollBehavior,
  BarVisibility,
  BarVisualAxisValue,
  EffectiveBarEdge,
} from "@/lib/bar-axis-engine"

export type {
  NavIndicatorActivePolicy,
  NavIndicatorReason,
  NavIndicatorRect,
  NavIndicatorState,
  NavIndicatorStore,
  NavIndicatorSyncOptions,
} from "@/hooks/use-nav-indicator"

/**
 * Unnarrowed `<Navbar>` props surface across all four **Edge Directions**
 * (`top`, `bottom`, `left`, `right`) so build-time API extraction exposes
 * edge-specific props such as `railMode`, `keyboardBehavior`, and
 * `scrollBehavior` rather than collapsing them to `never` under the default
 * `top` edge.
 */
export type NavbarAllEdgesProps<
  TBreakpoint extends string = Breakpoint,
  TThresholds extends string = string,
  TLandmarks extends string = string,
> = NavbarProps<
  TBreakpoint,
  TThresholds,
  TLandmarks,
  BarBreakpointValue<EdgeDirection, TBreakpoint> | undefined,
  BarBreakpointValue<BarPreset, TBreakpoint> | undefined,
  BarBreakpointValue<BarFlow, TBreakpoint> | undefined,
  BarBreakpointValue<BarBehavior, TBreakpoint> | undefined
>
