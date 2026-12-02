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
  type CSSProperties,
  type HTMLAttributes,
  type MouseEvent,
  type ReactElement,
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
  ActionSheetCheckboxItem,
  ActionSheetClose,
  ActionSheetDescription,
  ActionSheetFooter,
  ActionSheetGroup,
  ActionSheetHeader,
  ActionSheetItem,
  ActionSheetLabel,
  ActionSheetRadioGroup,
  ActionSheetRadioItem,
  ActionSheetSeparator,
  ActionSheetShortcut,
  ActionSheetSub,
  ActionSheetSubContent,
  ActionSheetSubTrigger,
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

export type ResponsiveActionBarOverflowGroupProps = ComponentProps<"div">

export function ResponsiveActionBarOverflowGroup(
  props: ResponsiveActionBarOverflowGroupProps,
) {
  const { surface } = useResponsiveActionBarOverflowConfig()
  return surface === "dropdown" ? (
    <DropdownMenuGroup data-surface="dropdown" {...props} />
  ) : (
    <ActionSheetGroup {...props} />
  )
}

export interface ResponsiveActionBarOverflowLabelProps extends ComponentProps<"div"> {
  readonly inset?: boolean | undefined
}

export function ResponsiveActionBarOverflowLabel(
  props: ResponsiveActionBarOverflowLabelProps,
) {
  const { surface } = useResponsiveActionBarOverflowConfig()
  return surface === "dropdown" ? (
    <DropdownMenuLabel data-surface="dropdown" {...props} />
  ) : (
    <ActionSheetLabel {...props} />
  )
}

export interface ResponsiveActionBarOverflowItemState {
  readonly disabled: boolean
}

export interface ResponsiveActionBarOverflowItemProps extends Omit<
  HTMLAttributes<HTMLElement>,
  "className" | "style" | "onClick"
> {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly inset?: boolean | undefined
  readonly variant?: "default" | "destructive" | undefined
  readonly disabled?: boolean | undefined
  readonly closeOnClick?: boolean | undefined
  readonly label?: string | undefined
  readonly nativeButton?: boolean | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
  readonly className?: string | undefined
  readonly style?: CSSProperties | undefined
  readonly render?:
    | ReactElement
    | ((
        props: HTMLAttributes<HTMLElement>,
        state: ResponsiveActionBarOverflowItemState,
      ) => ReactElement)
    | undefined
}

export function ResponsiveActionBarOverflowItem({
  variant = "default",
  label,
  nativeButton,
  ref,
  ...props
}: ResponsiveActionBarOverflowItemProps) {
  const { surface } = useResponsiveActionBarOverflowConfig()
  const mergedRef = useMergedRefs(ref)
  const elementRef = ref !== undefined ? mergedRef : undefined

  return surface === "dropdown" ? (
    <DropdownMenuItem
      ref={elementRef}
      data-surface="dropdown"
      variant={variant}
      label={label}
      nativeButton={nativeButton}
      {...props}
    />
  ) : (
    <ActionSheetItem ref={elementRef} variant={variant} {...props} />
  )
}

export interface ResponsiveActionBarOverflowCheckboxItemProps extends Omit<
  HTMLAttributes<HTMLElement>,
  "onClick"
> {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly checked?: boolean | undefined
  readonly defaultChecked?: boolean | undefined
  readonly onCheckedChange?:
    | ((
        checked: boolean,
        eventDetails?:
          | MenuPrimitive.CheckboxItem.ChangeEventDetails
          | MouseEvent<HTMLButtonElement>,
      ) => void)
    | undefined
  readonly closeOnClick?: boolean | undefined
  readonly inset?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly label?: string | undefined
  readonly nativeButton?: boolean | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
}

export function ResponsiveActionBarOverflowCheckboxItem({
  label,
  nativeButton,
  ref,
  ...props
}: ResponsiveActionBarOverflowCheckboxItemProps) {
  const { surface } = useResponsiveActionBarOverflowConfig()
  const mergedRef = useMergedRefs(ref)
  const elementRef = ref !== undefined ? mergedRef : undefined

  return surface === "dropdown" ? (
    <DropdownMenuCheckboxItem
      ref={elementRef}
      data-surface="dropdown"
      label={label}
      nativeButton={nativeButton}
      {...props}
    />
  ) : (
    <ActionSheetCheckboxItem ref={elementRef} {...props} />
  )
}

export interface ResponsiveActionBarOverflowRadioGroupProps extends ComponentProps<"div"> {
  readonly value?: string | undefined
  readonly defaultValue?: string | undefined
  readonly onValueChange?:
    | ((
        value: string,
        eventDetails?:
          | MenuPrimitive.RadioGroup.ChangeEventDetails
          | MouseEvent<HTMLButtonElement>,
      ) => void)
    | undefined
  readonly disabled?: boolean | undefined
}

export function ResponsiveActionBarOverflowRadioGroup({
  onValueChange,
  ...props
}: ResponsiveActionBarOverflowRadioGroupProps) {
  const { surface } = useResponsiveActionBarOverflowConfig()

  if (surface === "dropdown") {
    return (
      <DropdownMenuRadioGroup
        data-surface="dropdown"
        onValueChange={
          onValueChange
            ? (nextValue, eventDetails) => {
                if (typeof nextValue === "string") {
                  onValueChange(nextValue, eventDetails)
                }
              }
            : undefined
        }
        {...props}
      />
    )
  }

  return <ActionSheetRadioGroup onValueChange={onValueChange} {...props} />
}

export interface ResponsiveActionBarOverflowRadioItemProps extends Omit<
  HTMLAttributes<HTMLElement>,
  "onClick"
> {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly value: string
  readonly closeOnClick?: boolean | undefined
  readonly inset?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly label?: string | undefined
  readonly nativeButton?: boolean | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
}

export function ResponsiveActionBarOverflowRadioItem({
  label,
  nativeButton,
  ref,
  ...props
}: ResponsiveActionBarOverflowRadioItemProps) {
  const { surface } = useResponsiveActionBarOverflowConfig()
  const mergedRef = useMergedRefs(ref)
  const elementRef = ref !== undefined ? mergedRef : undefined

  return surface === "dropdown" ? (
    <DropdownMenuRadioItem
      ref={elementRef}
      data-surface="dropdown"
      label={label}
      nativeButton={nativeButton}
      {...props}
    />
  ) : (
    <ActionSheetRadioItem ref={elementRef} {...props} />
  )
}

export interface ResponsiveActionBarOverflowSeparatorProps extends Omit<
  ComponentProps<"div">,
  "className"
> {
  readonly className?: string | undefined
}

export function ResponsiveActionBarOverflowSeparator(
  props: ResponsiveActionBarOverflowSeparatorProps,
) {
  const { surface } = useResponsiveActionBarOverflowConfig()
  return surface === "dropdown" ? (
    <DropdownMenuSeparator data-surface="dropdown" {...props} />
  ) : (
    <ActionSheetSeparator {...props} />
  )
}

export type ResponsiveActionBarOverflowShortcutProps = ComponentProps<"span">

export function ResponsiveActionBarOverflowShortcut({
  className,
  ...props
}: ResponsiveActionBarOverflowShortcutProps) {
  const { surface } = useResponsiveActionBarOverflowConfig()
  return surface === "dropdown" ? (
    <DropdownMenuShortcut
      data-surface="dropdown"
      className={cn("[@media(any-hover:none)]:hidden", className)}
      {...props}
    />
  ) : (
    <ActionSheetShortcut className={className} {...props} />
  )
}

export interface ResponsiveActionBarOverflowSubProps {
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly loopFocus?: boolean | undefined
  readonly onOpenChange?: ((open: boolean) => void) | undefined
  readonly title?: ReactNode | undefined
  readonly children: ReactNode
}

export function ResponsiveActionBarOverflowSub({
  onOpenChange,
  title,
  ...props
}: ResponsiveActionBarOverflowSubProps) {
  const { surface } = useResponsiveActionBarOverflowConfig()
  return surface === "dropdown" ? (
    <DropdownMenuSub
      onOpenChange={
        onOpenChange ? (nextOpen) => onOpenChange(nextOpen) : undefined
      }
      {...props}
    />
  ) : (
    <ActionSheetSub onOpenChange={onOpenChange} title={title} {...props} />
  )
}

export interface ResponsiveActionBarOverflowSubTriggerProps extends Omit<
  HTMLAttributes<HTMLElement>,
  "onClick"
> {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly inset?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
}

export function ResponsiveActionBarOverflowSubTrigger({
  ref,
  ...props
}: ResponsiveActionBarOverflowSubTriggerProps) {
  const { surface } = useResponsiveActionBarOverflowConfig()
  const mergedRef = useMergedRefs(ref)
  const elementRef = ref !== undefined ? mergedRef : undefined

  return surface === "dropdown" ? (
    <DropdownMenuSubTrigger
      ref={elementRef}
      data-surface="dropdown"
      {...props}
    />
  ) : (
    <ActionSheetSubTrigger ref={elementRef} {...props} />
  )
}

export interface ResponsiveActionBarOverflowSubContentProps
  extends
    Omit<ComponentProps<"div">, "className" | "title">,
    ResponsiveActionBarOverflowPositioningProps {
  readonly className?: string | undefined
  readonly title?: ReactNode | undefined
  readonly backLabel?: string | undefined
  readonly loopFocus?: boolean | undefined
  readonly finalFocus?: ResponsiveOverlayFinalFocus | undefined
}

export function ResponsiveActionBarOverflowSubContent({
  align,
  alignOffset,
  side,
  sideOffset,
  title,
  backLabel,
  loopFocus,
  finalFocus,
  ...props
}: ResponsiveActionBarOverflowSubContentProps) {
  const { surface } = useResponsiveActionBarOverflowConfig()
  return surface === "dropdown" ? (
    <DropdownMenuSubContent
      align={align}
      alignOffset={alignOffset}
      side={side}
      sideOffset={sideOffset}
      data-surface="dropdown"
      {...props}
    />
  ) : (
    <ActionSheetSubContent
      title={title}
      backLabel={backLabel}
      loopFocus={loopFocus}
      finalFocus={finalFocus}
      {...props}
    />
  )
}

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
