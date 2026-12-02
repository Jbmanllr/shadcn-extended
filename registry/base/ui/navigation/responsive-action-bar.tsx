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
import { MoreHorizontalIcon } from "lucide-react"
import { buttonVariants } from "@/components/ui/button"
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
  ResponsiveAdaptedOverlayRoot,
  ResponsiveOverlayProvider,
  toBooleanModal,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useResponsiveOverlayController,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveSheetOptions,
} from "@/components/ui/responsive-overlay"
import { useResponsiveConfig } from "@/components/ui/responsive-provider"
import { SheetTrigger } from "@/components/ui/sheet"
import type {
  Breakpoint,
  DefaultResponsiveInput,
  EdgeDirection,
  OverlayModalMode,
  ResponsiveInput,
  ResponsiveModalProp,
  SurfaceEntry,
} from "@/lib/responsive-engine"
import {
  type ResponsiveActionBarSurface,
  CLOSE_ICON,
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

export type ResponsiveActionBarOverflowSurface = "dropdown" | "drawer" | "sheet"

export type ResponsiveActionBarOverflowChangeEventDetails =
  | MenuPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails

export type ResponsiveActionBarOverflowDrawerProps = ResponsiveDrawerOptions
export type ResponsiveActionBarOverflowSheetProps = ResponsiveSheetOptions

export type ResponsiveActionBarOverflowPositioningProps = Pick<
  MenuPrimitive.Positioner.Props,
  "align" | "alignOffset" | "side" | "sideOffset"
>

const MORE_HORIZONTAL_ICON = <MoreHorizontalIcon aria-hidden="true" />
const DROPDOWN_TRIGGER_RENDER = <DropdownMenuTrigger />
const DRAWER_TRIGGER_RENDER = <DrawerTrigger />
const SHEET_TRIGGER_RENDER = <SheetTrigger />

const OVERFLOW_TRIGGER_TOUCH_TARGET_CLASS =
  "relative pointer-coarse:after:absolute pointer-coarse:after:-inset-2 data-[bar-surface=drawer]:after:absolute data-[bar-surface=drawer]:after:-inset-2 data-[bar-surface=sheet]:after:absolute data-[bar-surface=sheet]:after:-inset-2"

/**
 * Propagates the outer `ResponsiveActionBar` Drawer edge into a nested
 * Overflow `responsive` input whenever the Overflow resolves to `"drawer"`
 * without an explicit `edge`, preserving Base UI nested Drawer stacking.
 */
function applyInheritedDrawerEdge<TBreakpoint extends string>(
  responsive:
    | ResponsiveInput<ResponsiveActionBarOverflowSurface, TBreakpoint>
    | undefined,
  defaultResponsive: DefaultResponsiveInput<string>,
  outerSurface: ResponsiveActionBarSurface,
  outerEdge: EdgeDirection | undefined,
):
  ResponsiveInput<ResponsiveActionBarOverflowSurface, TBreakpoint> | undefined {
  if (outerSurface !== "drawer" || outerEdge === undefined) {
    return responsive
  }
  const source:
    | string
    | Readonly<
        Record<
          string,
          SurfaceEntry<ResponsiveActionBarOverflowSurface> | undefined
        >
      > =
    responsive ??
    (defaultResponsive as
      | string
      | Readonly<
          Record<
            string,
            SurfaceEntry<ResponsiveActionBarOverflowSurface> | undefined
          >
        >)

  if (typeof source === "string") {
    if (source === "base") {
      return responsive
    }
    return {
      base: { surface: "drawer", edge: outerEdge },
      [source]: "dropdown",
    } as ResponsiveInput<ResponsiveActionBarOverflowSurface, TBreakpoint>
  }

  const nextMap: Record<
    string,
    SurfaceEntry<ResponsiveActionBarOverflowSurface>
  > = source.base === undefined
    ? { base: { surface: "drawer", edge: outerEdge } }
    : {}

  for (const [tier, entry] of Object.entries(source)) {
    if (entry === undefined) {
      continue
    }
    if (
      entry === "drawer" ||
      (typeof entry === "object" &&
        entry.surface === "drawer" &&
        entry.edge === undefined)
    ) {
      nextMap[tier] = { surface: "drawer", edge: outerEdge }
    } else {
      nextMap[tier] = entry
    }
  }

  return nextMap as ResponsiveInput<
    ResponsiveActionBarOverflowSurface,
    TBreakpoint
  >
}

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
              ) : (
                <ResponsiveAdaptedOverlayRoot
                  surface={surface}
                  open={effectiveDisabled ? false : controller.open}
                  modal={controller.modal}
                  swipeDirection={
                    surface === "drawer" ? resolved.swipeDirection : "down"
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
                  onDrawerOpenChangeComplete={onOpenChangeComplete}
                  onSheetOpenChangeComplete={onOpenChangeComplete}
                  drawerActionsRef={controller.actionsRef}
                  sheetActionsRef={controller.actionsRef}
                  snapPointsProps={controller.snapPointsProps}
                >
                  {children}
                </ResponsiveAdaptedOverlayRoot>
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
