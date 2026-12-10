"use client"

import {
  createContext,
  use,
  useId,
  useMemo,
  useState,
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import type { Menu as MenuPrimitive } from "@base-ui/react/menu"
import { Toolbar as ToolbarPrimitive } from "@base-ui/react/toolbar"
import { cn } from "cn"
import { MoreHorizontalIcon, XIcon } from "lucide-react"

import { Adaptive } from "@/components/ui/adaptive"
import {
  normalizeActionBarDrawerSnapConfig,
  useAdaptiveActionBarActions,
  useAdaptiveActionBarConfig,
} from "@/components/ui/adaptive-action-bar-core"
import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  MenuCheckboxItem,
  MenuGroup,
  MenuItem,
  MenuLabel,
  MenuList,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuShortcut,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  type MenuCheckboxItemProps,
  type MenuGroupProps,
  type MenuItemProps,
  type MenuLabelProps,
  type MenuListSubMode,
  type MenuRadioGroupProps,
  type MenuRadioItemProps,
  type MenuSeparatorProps,
  type MenuShortcutProps,
  type MenuSubContentProps,
  type MenuSubProps,
  type MenuSubTriggerProps,
} from "@/components/ui/menu-list"
import {
  useAdaptiveOverlay,
  type AdaptiveOverlayActions,
  type AdaptiveOverlayChangeEventDetails,
  type AdaptiveOverlayFinalFocus,
} from "@/hooks/use-adaptive-overlay"
import { useDrilldown, type UseDrilldownResult } from "@/hooks/use-drilldown"
import {
  isVerticalEdge,
  type OverlayDrawerOptions,
  type OverlayDrawerSnapPointsConfig,
  type OverlaySurfaceRenderProp,
} from "@/lib/overlay-surface-contract"
import {
  renderInOptionalSlot,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useRequiredContext,
  useTitleRegistry,
} from "@/lib/react-utils"
import { ResponsiveDefaultResponsiveContext } from "@/lib/responsive-config-context"
import type {
  Breakpoint,
  EdgeDirection,
  OverlayModalMode,
  ResponsiveInput,
  ResponsiveModalProp,
  ResponsiveOverlayInput,
} from "@/lib/responsive-engine"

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

export type AdaptiveActionBarOverflowSurface = "dropdown" | "drawer"

export type AdaptiveActionBarOverflowChangeEventDetails =
  AdaptiveOverlayChangeEventDetails

export type AdaptiveActionBarOverflowDrawerProps = OverlayDrawerOptions
export type AdaptiveActionBarOverflowActions = AdaptiveOverlayActions
export type AdaptiveActionBarOverflowPositioningProps = Pick<
  ComponentProps<typeof DropdownMenuContent>,
  "align" | "alignOffset" | "side" | "sideOffset"
>

const DEFAULT_OVERFLOW_RESPONSIVE = /*#__PURE__*/ Object.freeze({
  base: "drawer" as const,
  md: "dropdown" as const,
})

const DEFAULT_OVERFLOW_MODAL: Readonly<
  Record<AdaptiveActionBarOverflowSurface, OverlayModalMode>
> = /*#__PURE__*/ Object.freeze({
  dropdown: false,
  drawer: true,
})

const EMPTY_DRAWER_SNAP_POINTS: OverlayDrawerSnapPointsConfig =
  /*#__PURE__*/ Object.freeze({})

function resolveOverflowDrawerSnapPoints(
  drawerProps: OverlayDrawerOptions | undefined,
  edge: EdgeDirection | undefined,
): OverlayDrawerSnapPointsConfig {
  if (
    drawerProps === undefined ||
    drawerProps.snapPoints === undefined ||
    drawerProps.snapPoints.length === 0 ||
    !isVerticalEdge(edge)
  ) {
    return EMPTY_DRAWER_SNAP_POINTS
  }
  return {
    snapPoints: drawerProps.snapPoints,
    snapPoint: drawerProps.snapPoint,
    defaultSnapPoint: drawerProps.defaultSnapPoint,
    onSnapPointChange: drawerProps.onSnapPointChange,
    snapToSequentialPoints: drawerProps.snapToSequentialPoints,
  }
}

interface AdaptiveActionBarOverflowContextValue {
  readonly surface: AdaptiveActionBarOverflowSurface
  readonly edge: EdgeDirection | undefined
  readonly disabled: boolean
  readonly open: boolean
  readonly subMode: MenuListSubMode
  readonly drilldown: UseDrilldownResult<string>
  readonly close: () => void
  readonly triggerId: string | undefined
  readonly attachTriggerElement: (node: HTMLElement | null) => () => void
  readonly onTriggerClick: (event: MouseEvent<HTMLElement>) => void
  readonly attachContentElement: (node: HTMLElement | null) => () => void
  readonly contentFinalFocus: AdaptiveOverlayFinalFocus
  readonly contentSwapped: "" | undefined
  readonly contentNonModal: "" | undefined
}

interface AdaptiveActionBarOverflowSlotContextValue {
  readonly leadingSlot: HTMLDivElement | null
  readonly trailingSlot: HTMLDivElement | null
  readonly showCloseButton: boolean
  readonly registerTitle: (id?: string) => () => void
}

const AdaptiveActionBarOverflowContext =
  /*#__PURE__*/ createContext<AdaptiveActionBarOverflowContextValue | null>(
    null,
  )

const AdaptiveActionBarOverflowSlotContext =
  /*#__PURE__*/ createContext<AdaptiveActionBarOverflowSlotContextValue | null>(
    null,
  )

const AdaptiveActionBarOverflowInsideHeaderContext =
  /*#__PURE__*/ createContext<boolean>(false)

function useAdaptiveActionBarOverflow(): AdaptiveActionBarOverflowContextValue {
  return useRequiredContext(
    AdaptiveActionBarOverflowContext,
    "AdaptiveActionBarOverflow parts",
    "<AdaptiveActionBarOverflow>",
  )
}

function ActionBarOverflowOpenTracker({
  overflowId,
  open,
}: {
  readonly overflowId: string
  readonly open: boolean
}) {
  const { setOverflowOpen } = useAdaptiveActionBarActions()

  useIsomorphicLayoutEffect(() => {
    setOverflowOpen(overflowId, open)
    return () => {
      setOverflowOpen(overflowId, false)
    }
  }, [open, overflowId, setOverflowOpen])

  return null
}

export interface AdaptiveActionBarOverflowProps<
  TBreakpoint extends string = Breakpoint,
> {
  readonly responsive?:
    ResponsiveInput<AdaptiveActionBarOverflowSurface, TBreakpoint> | undefined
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
  readonly subMode?: MenuListSubMode | undefined
  readonly drawerProps?: AdaptiveActionBarOverflowDrawerProps | undefined
  readonly children?: ReactNode | undefined
}

/**
 * Responsive Overflow menu for `AdaptiveActionBar` composing `<Adaptive>`,
 * `useAdaptiveOverlay`, stock `DropdownMenu` / `Drawer`, and polymorphic
 * `<MenuList>` (`0 B` stock `Sheet` and `0 B` `sheet-surface`), preserving
 * flat-literal Drawer edge inheritance and Escape suppression while open.
 */
export function AdaptiveActionBarOverflow<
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
  subMode = "drilldown",
  drawerProps,
  children,
}: AdaptiveActionBarOverflowProps<TBreakpoint>) {
  const overflowId = useId()
  const actionBarConfig = useAdaptiveActionBarConfig()
  const defaultResponsive = use(ResponsiveDefaultResponsiveContext)

  const normalizedDrawerProps = useMemo(
    () => normalizeActionBarDrawerSnapConfig(drawerProps),
    [drawerProps],
  )

  const effectiveDisabled = disabled || actionBarConfig.disabled
  const inheritedDrawerEdge =
    actionBarConfig.surface === "drawer" ? actionBarConfig.edge : undefined

  const usesDefaultAdaptiveBranches =
    responsive === undefined && defaultResponsive === undefined
  const effectiveResponsive = usesDefaultAdaptiveBranches
    ? (DEFAULT_OVERFLOW_RESPONSIVE as ResponsiveOverlayInput<
        "dropdown",
        TBreakpoint
      >)
    : (responsive as
        ResponsiveOverlayInput<"dropdown", TBreakpoint> | undefined)

  const overlay = useAdaptiveOverlay<"dropdown", unknown, TBreakpoint>({
    responsive: effectiveResponsive,
    nativeSurface: "dropdown",
    defaultDrawerEdge: inheritedDrawerEdge,
    allowSheet: false,
    open,
    defaultOpen,
    onOpenChange,
    onOpenChangeComplete,
    disabled: effectiveDisabled,
    modal,
    defaultModal: DEFAULT_OVERFLOW_MODAL,
    actionsRef,
    componentName: "AdaptiveActionBarOverflow",
  })

  const drilldown = useDrilldown<string>({ defaultView: "root" })
  const surface: AdaptiveActionBarOverflowSurface =
    overlay.surface === "dropdown" ? "dropdown" : "drawer"
  const edge = surface === "dropdown" ? undefined : overlay.edge

  const overflowContext = useMemo<AdaptiveActionBarOverflowContextValue>(
    () => ({
      surface,
      edge,
      disabled: effectiveDisabled,
      open: overlay.open,
      subMode,
      drilldown,
      close: overlay.close,
      triggerId: overlay.trigger.id,
      attachTriggerElement: overlay.trigger.ref,
      onTriggerClick: overlay.trigger.onClick,
      attachContentElement: overlay.content.ref,
      contentFinalFocus: overlay.content.finalFocus,
      contentSwapped: overlay.content["data-adaptive-swapped"],
      contentNonModal: overlay.content["data-non-modal"],
    }),
    [
      drilldown,
      edge,
      effectiveDisabled,
      overlay.close,
      overlay.content,
      overlay.open,
      overlay.trigger,
      subMode,
      surface,
    ],
  )

  const drawerRootProps =
    subMode === "drilldown" ? drilldown.bindOverlay(overlay.root) : overlay.root
  const drawerSnapPoints = resolveOverflowDrawerSnapPoints(
    normalizedDrawerProps,
    edge,
  )

  const dropdownTree = (
    <DropdownMenu
      open={overlay.root.open}
      modal={overlay.modal === true}
      actionsRef={overlay.root.actionsRef}
      onOpenChange={
        overlay.root.onOpenChange as MenuPrimitive.Root.Props["onOpenChange"]
      }
      onOpenChangeComplete={overlay.root.onOpenChangeComplete}
      disabled={effectiveDisabled}
      loopFocus={loopFocus}
      highlightItemOnHover={highlightItemOnHover}
      orientation={orientation}
      closeParentOnEsc={closeParentOnEsc}
      onItemHighlighted={onItemHighlighted}
    >
      {children}
    </DropdownMenu>
  )

  const drawerTree = (
    <Drawer
      open={drawerRootProps.open}
      modal={overlay.modal}
      swipeDirection={overlay.drawerSwipeDirection}
      showSwipeHandle={normalizedDrawerProps?.showSwipeHandle ?? true}
      disablePointerDismissal={normalizedDrawerProps?.disablePointerDismissal}
      snapPoints={drawerSnapPoints.snapPoints}
      snapPoint={drawerSnapPoints.snapPoint}
      defaultSnapPoint={drawerSnapPoints.defaultSnapPoint}
      onSnapPointChange={drawerSnapPoints.onSnapPointChange}
      snapToSequentialPoints={drawerSnapPoints.snapToSequentialPoints}
      actionsRef={drawerRootProps.actionsRef}
      onOpenChange={
        drawerRootProps.onOpenChange as DrawerPrimitive.Root.Props["onOpenChange"]
      }
      onOpenChangeComplete={drawerRootProps.onOpenChangeComplete}
    >
      {children}
    </Drawer>
  )

  return (
    <AdaptiveActionBarOverflowContext value={overflowContext}>
      <ActionBarOverflowOpenTracker
        overflowId={overflowId}
        open={overlay.open}
      />
      {usesDefaultAdaptiveBranches ? (
        <Adaptive overlay={overlay} base={drawerTree} md={dropdownTree} />
      ) : (
        <Adaptive
          overlay={responsive !== undefined ? overlay : undefined}
          base={surface === "dropdown" ? dropdownTree : drawerTree}
        />
      )}
    </AdaptiveActionBarOverflowContext>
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
  onClick,
  children,
  ref,
  ...props
}: AdaptiveActionBarOverflowTriggerProps) {
  const actionBarConfig = useAdaptiveActionBarConfig()
  const {
    surface,
    edge,
    disabled: overflowDisabled,
    triggerId,
    attachTriggerElement,
    onTriggerClick,
  } = useAdaptiveActionBarOverflow()
  const resolvedSize = size ?? (children === undefined ? "icon-sm" : "sm")
  const isDisabled = Boolean(disabledProp) || overflowDisabled
  const triggerRef = useMergedRefs<HTMLElement>(attachTriggerElement)

  const handleTriggerClick = (event: MouseEvent<HTMLElement>) => {
    if (isDisabled) {
      event.preventDefault()
      return
    }
    onTriggerClick(event)
  }

  return (
    <ToolbarPrimitive.Button
      ref={ref}
      data-slot="adaptive-action-bar-overflow-trigger"
      data-surface={surface}
      data-edge={edge}
      data-bar-surface={actionBarConfig.surface}
      disabled={isDisabled}
      focusableWhenDisabled={focusableWhenDisabled}
      aria-label={
        ariaLabel ?? (children === undefined ? "More actions" : undefined)
      }
      className={cn(
        "relative after:content-none after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-x-1/2 after:-translate-y-1/2 pointer-coarse:after:content-[''] data-[bar-surface=drawer]:after:content-[''] data-[bar-surface=sheet]:after:content-[''] data-disabled:opacity-50",
        className,
      )}
      onClick={(event) => {
        if (isDisabled) {
          event.preventDefault()
          return
        }
        onClick?.(event)
      }}
      render={
        surface === "dropdown" ? (
          <DropdownMenuTrigger
            id={triggerId}
            ref={triggerRef}
            onClick={handleTriggerClick}
            disabled={isDisabled && !focusableWhenDisabled}
            render={<Button variant={variant} size={resolvedSize} />}
          />
        ) : (
          <DrawerTrigger
            id={triggerId}
            ref={triggerRef}
            onClick={handleTriggerClick}
            disabled={isDisabled && !focusableWhenDisabled}
            render={<Button variant={variant} size={resolvedSize} />}
          />
        )
      }
      {...props}
    >
      {children ?? <MoreHorizontalIcon aria-hidden="true" />}
    </ToolbarPrimitive.Button>
  )
}

export interface AdaptiveActionBarOverflowContentProps extends Omit<
  ComponentProps<typeof DropdownMenuContent>,
  "className" | "style" | "children" | "render" | "ref"
> {
  readonly defaultAriaLabel?: string | undefined
  readonly showCloseButton?: boolean | undefined
  readonly className?: string | undefined
  readonly children?: ReactNode | undefined
  readonly render?: OverlaySurfaceRenderProp | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

export function AdaptiveActionBarOverflowContent({
  side = "top",
  align = "end",
  sideOffset = 4,
  alignOffset = 0,
  defaultAriaLabel = "More actions",
  showCloseButton = false,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  render,
  children,
  ref,
  ...props
}: AdaptiveActionBarOverflowContentProps) {
  const overflow = useAdaptiveActionBarOverflow()
  const titleRegistry = useTitleRegistry()
  const [leadingSlot, setLeadingSlot] = useState<HTMLDivElement | null>(null)
  const [trailingSlot, setTrailingSlot] = useState<HTMLDivElement | null>(null)
  const mergedContentRef = useMergedRefs<HTMLDivElement>(
    overflow.attachContentElement as Ref<HTMLDivElement>,
    ref,
  )

  const slotContext = useMemo<AdaptiveActionBarOverflowSlotContextValue>(
    () => ({
      leadingSlot,
      trailingSlot,
      showCloseButton,
      registerTitle: titleRegistry.registerTitle,
    }),
    [leadingSlot, showCloseButton, titleRegistry.registerTitle, trailingSlot],
  )

  if (overflow.surface === "dropdown") {
    return (
      <DropdownMenuContent
        ref={mergedContentRef}
        finalFocus={overflow.contentFinalFocus}
        data-adaptive-swapped={overflow.contentSwapped}
        data-non-modal={overflow.contentNonModal}
        data-surface="dropdown"
        side={side}
        align={align}
        sideOffset={sideOffset}
        alignOffset={alignOffset}
        {...(ariaLabel !== undefined ? { "aria-label": ariaLabel } : null)}
        {...(ariaLabelledBy !== undefined
          ? { "aria-labelledby": ariaLabelledBy }
          : null)}
        render={render as MenuPrimitive.Popup.Props["render"]}
        className={className}
        {...props}
      >
        {children}
      </DropdownMenuContent>
    )
  }

  const fallbackAriaLabel =
    ariaLabel === undefined &&
    ariaLabelledBy === undefined &&
    !titleRegistry.hasMountedTitle
      ? defaultAriaLabel
      : ariaLabel

  return (
    <DrawerContent
      ref={mergedContentRef}
      finalFocus={overflow.contentFinalFocus}
      data-adaptive-swapped={overflow.contentSwapped}
      data-non-modal={overflow.contentNonModal}
      data-surface="drawer"
      data-edge={overflow.edge}
      {...(fallbackAriaLabel !== undefined
        ? { "aria-label": fallbackAriaLabel }
        : null)}
      {...(ariaLabelledBy !== undefined
        ? { "aria-labelledby": ariaLabelledBy }
        : null)}
      render={render as DrawerPrimitive.Popup.Props["render"]}
      className={className}
      {...(props as Omit<
        DrawerPrimitive.Popup.Props,
        | "children"
        | "className"
        | "finalFocus"
        | "ref"
        | "render"
        | "aria-label"
        | "aria-labelledby"
      >)}
    >
      <AdaptiveActionBarOverflowSlotContext value={slotContext}>
        <div
          ref={setLeadingSlot}
          data-slot="adaptive-action-bar-overflow-leading"
          className="contents"
        />
        <div
          data-slot="adaptive-action-bar-overflow-body"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]"
        >
          <MenuList
            subMode={overflow.subMode}
            drilldown={overflow.drilldown}
            onClose={overflow.close}
          >
            {children}
          </MenuList>
        </div>
        <div
          ref={setTrailingSlot}
          data-slot="adaptive-action-bar-overflow-trailing"
          className="contents"
        />
      </AdaptiveActionBarOverflowSlotContext>
      {showCloseButton ? (
        <DrawerClose
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="absolute top-3 end-3 z-20 after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-x-1/2 after:-translate-y-1/2 after:content-['']"
            />
          }
        >
          <XIcon aria-hidden="true" />
          <span className="sr-only">Close</span>
        </DrawerClose>
      ) : null}
    </DrawerContent>
  )
}

export type AdaptiveActionBarOverflowGroupProps = MenuGroupProps
export type AdaptiveActionBarOverflowLabelProps = MenuLabelProps
export type AdaptiveActionBarOverflowItemProps = MenuItemProps
export type AdaptiveActionBarOverflowCheckboxItemProps = MenuCheckboxItemProps
export type AdaptiveActionBarOverflowRadioGroupProps = MenuRadioGroupProps
export type AdaptiveActionBarOverflowRadioItemProps = MenuRadioItemProps
export type AdaptiveActionBarOverflowSeparatorProps = MenuSeparatorProps
export type AdaptiveActionBarOverflowShortcutProps = MenuShortcutProps
export type AdaptiveActionBarOverflowSubProps = MenuSubProps
export type AdaptiveActionBarOverflowSubTriggerProps = MenuSubTriggerProps
export type AdaptiveActionBarOverflowSubContentProps = MenuSubContentProps

export const AdaptiveActionBarOverflowGroup = MenuGroup
export const AdaptiveActionBarOverflowLabel = MenuLabel
export const AdaptiveActionBarOverflowItem = MenuItem
export const AdaptiveActionBarOverflowCheckboxItem = MenuCheckboxItem
export const AdaptiveActionBarOverflowRadioGroup = MenuRadioGroup
export const AdaptiveActionBarOverflowRadioItem = MenuRadioItem
export const AdaptiveActionBarOverflowSeparator = MenuSeparator
export const AdaptiveActionBarOverflowShortcut = MenuShortcut
export const AdaptiveActionBarOverflowSub = MenuSub
export const AdaptiveActionBarOverflowSubTrigger = MenuSubTrigger

export function AdaptiveActionBarOverflowSubContent({
  alignOffset = -3,
  ...props
}: AdaptiveActionBarOverflowSubContentProps) {
  return <MenuSubContent alignOffset={alignOffset} {...props} />
}

export type AdaptiveActionBarOverflowHeaderProps = ComponentProps<
  typeof DrawerHeader
>

export function AdaptiveActionBarOverflowHeader({
  className,
  children,
  ...props
}: AdaptiveActionBarOverflowHeaderProps) {
  const overflow = useAdaptiveActionBarOverflow()
  const slotContext = use(AdaptiveActionBarOverflowSlotContext)

  if (overflow.surface === "dropdown") {
    return null
  }

  const closeClearanceClass = !slotContext?.showCloseButton
    ? undefined
    : isVerticalEdge(overflow.edge)
      ? "px-12"
      : "pe-12"

  const headerElement = (
    <AdaptiveActionBarOverflowInsideHeaderContext value={true}>
      <DrawerHeader
        data-surface="drawer"
        data-edge={overflow.edge}
        className={cn("md:text-start", closeClearanceClass, className)}
        {...props}
      >
        {children}
      </DrawerHeader>
    </AdaptiveActionBarOverflowInsideHeaderContext>
  )

  return renderInOptionalSlot(
    headerElement,
    slotContext !== null,
    slotContext?.leadingSlot,
  )
}

export type AdaptiveActionBarOverflowTitleProps = ComponentProps<
  typeof DrawerTitle
>

export function AdaptiveActionBarOverflowTitle(
  props: AdaptiveActionBarOverflowTitleProps,
) {
  const overflow = useAdaptiveActionBarOverflow()
  const slotContext = use(AdaptiveActionBarOverflowSlotContext)
  const insideHeader = use(AdaptiveActionBarOverflowInsideHeaderContext)
  const registerTitle = slotContext?.registerTitle

  useIsomorphicLayoutEffect(() => {
    if (overflow.surface === "dropdown" || registerTitle === undefined) {
      return
    }
    return registerTitle(props.id)
  }, [overflow.surface, props.id, registerTitle])

  if (overflow.surface === "dropdown") {
    return null
  }

  const titleElement = (
    <DrawerTitle data-surface="drawer" data-edge={overflow.edge} {...props} />
  )

  return renderInOptionalSlot(
    titleElement,
    !insideHeader && slotContext !== null,
    slotContext?.leadingSlot,
  )
}

export type AdaptiveActionBarOverflowDescriptionProps = ComponentProps<
  typeof DrawerDescription
>

export function AdaptiveActionBarOverflowDescription(
  props: AdaptiveActionBarOverflowDescriptionProps,
) {
  const overflow = useAdaptiveActionBarOverflow()
  const slotContext = use(AdaptiveActionBarOverflowSlotContext)
  const insideHeader = use(AdaptiveActionBarOverflowInsideHeaderContext)

  if (overflow.surface === "dropdown") {
    return null
  }

  const descriptionElement = (
    <DrawerDescription
      data-surface="drawer"
      data-edge={overflow.edge}
      {...props}
    />
  )

  return renderInOptionalSlot(
    descriptionElement,
    !insideHeader && slotContext !== null,
    slotContext?.leadingSlot,
  )
}

export type AdaptiveActionBarOverflowFooterProps = ComponentProps<
  typeof DrawerFooter
>

export function AdaptiveActionBarOverflowFooter({
  className,
  children,
  ...props
}: AdaptiveActionBarOverflowFooterProps) {
  const overflow = useAdaptiveActionBarOverflow()
  const slotContext = use(AdaptiveActionBarOverflowSlotContext)

  if (overflow.surface === "dropdown") {
    return null
  }

  const footerElement = (
    <DrawerFooter
      data-surface="drawer"
      data-edge={overflow.edge}
      className={className}
      {...props}
    >
      {children}
    </DrawerFooter>
  )

  return renderInOptionalSlot(
    footerElement,
    slotContext !== null,
    slotContext?.trailingSlot,
  )
}

export type AdaptiveActionBarOverflowCloseProps = ComponentProps<
  typeof DrawerClose
>

export function AdaptiveActionBarOverflowClose({
  render,
  className,
  ...props
}: AdaptiveActionBarOverflowCloseProps) {
  const overflow = useAdaptiveActionBarOverflow()

  if (overflow.surface === "dropdown") {
    return null
  }

  return (
    <DrawerClose
      data-surface="drawer"
      data-edge={overflow.edge}
      render={
        render ?? (
          <Button
            type="button"
            variant="outline"
            className="w-full any-pointer-coarse:min-h-11"
          />
        )
      }
      className={className}
      {...props}
    />
  )
}
