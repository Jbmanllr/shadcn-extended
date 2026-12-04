"use client"

import {
  createContext,
  use,
  useCallback,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
  type SyntheticEvent,
} from "react"
import { createPortal } from "react-dom"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import type { Menu as MenuPrimitive } from "@base-ui/react/menu"
import type { Menubar as MenubarPrimitive } from "@base-ui/react/menubar"
import type {
  BaseUIEvent,
  ComponentRenderFn,
  HTMLProps,
} from "@base-ui/react/types"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import { MenuIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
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
  ActionSheetPortalContextProvider,
  ActionSheetSub,
  ActionSheetSubContent,
  ActionSheetSubTrigger,
  ActionSheetSurfaceContent,
  ResponsiveMenuProvider,
  useActionSheetDrilldownController,
  useMenuAdaptedOpenChangeHandlers,
  useOptionalResponsiveMenuStable,
  type ActionSheetPortalTarget,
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
  ResponsiveAdaptedOverlayRoot,
  ResponsiveAdaptedOverlayTrigger,
  ResponsiveOverlayProvider,
  toBooleanModal,
  useAccessibleDialogNameWarning,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useResponsiveOverlayActions,
  useResponsiveOverlayController,
  useResponsiveOverlaySurface,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveOverlayPrimitiveActions,
  type ResponsiveSheetOptions,
} from "@/components/ui/responsive-overlay"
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
const ResponsiveMenubarTriggerRegistryContext = createContext<
  (() => () => void) | null
>(null)
const ResponsiveMenubarAdaptedHostContext = createContext<
  ActionSheetPortalTarget | null | undefined
>(undefined)

const MENUBAR_ADAPTED_STATE_MAPPING = {
  hasSubmenuOpen(value: boolean) {
    return value ? { "data-has-submenu-open": "" } : null
  },
}

export type ResponsiveMenubarMobileTriggerState = DrawerPrimitive.Trigger.State

export interface ResponsiveMenubarMobileTriggerProps extends Omit<
  DrawerPrimitive.Trigger.Props,
  "handle" | "payload" | "className"
> {
  readonly className?: string | undefined
}

function MenubarMobileTriggerBase({
  isFallback,
  disabled,
  nativeButton,
  render,
  className,
  children,
  ref,
  ...props
}: ResponsiveMenubarMobileTriggerProps & { readonly isFallback: boolean }) {
  const overlaySurface = useResponsiveOverlaySurface<ResponsiveMenubarSurface>()
  const { actions, meta } = useResponsiveOverlayActions()
  const parentDisabled = use(ResponsiveMenubarDisabledContext)
  const menuLabel = use(ResponsiveMenubarMenuLabelContext)
  const registerCustomTrigger = use(ResponsiveMenubarTriggerRegistryContext)
  const attachedTriggerNodeRef = useRef<HTMLElement | null>(null)
  const attachTriggerRef = useCallback(
    (node: HTMLElement | null) => {
      if (node === null) {
        const previous = attachedTriggerNodeRef.current
        attachedTriggerNodeRef.current = null
        if (previous !== null && meta.triggerRef.current === previous) {
          actions.setTriggerElement(null)
        }
        return
      }
      attachedTriggerNodeRef.current = node
      const existing = meta.triggerRef.current
      if (!isFallback || existing === null || !existing.isConnected) {
        actions.setTriggerElement(node)
      }
      return () => {
        if (attachedTriggerNodeRef.current === node) {
          attachedTriggerNodeRef.current = null
        }
        if (meta.triggerRef.current === node) {
          actions.setTriggerElement(null)
        }
      }
    },
    [actions, isFallback, meta],
  )
  const mergedRef = useMergedRefs<HTMLElement>(attachTriggerRef, ref)

  const isAdapted = overlaySurface.resolved.surface !== "menubar"

  useIsomorphicLayoutEffect(() => {
    if (isFallback || !isAdapted || registerCustomTrigger === null) {
      return
    }
    return registerCustomTrigger()
  }, [isAdapted, isFallback, registerCustomTrigger])

  if (overlaySurface.resolved.surface === "menubar") {
    return null
  }

  const effectiveDisabled = parentDisabled || Boolean(disabled)
  const triggerDisabledProp = effectiveDisabled ? true : undefined
  const adaptedEdge = overlaySurface.resolved.edge
  const resolvedRender = render ?? DEFAULT_MOBILE_TRIGGER_BUTTON
  let resolvedChildren = children
  if (resolvedChildren === undefined && render === undefined) {
    resolvedChildren = (
      <>
        {MENU_ICON}
        <span>{menuLabel}</span>
      </>
    )
  }
  const childrenProps =
    resolvedChildren !== undefined ? { children: resolvedChildren } : {}

  return (
    <ResponsiveAdaptedOverlayTrigger
      surface={overlaySurface.resolved.surface}
      edge={adaptedEdge}
      ref={mergedRef}
      disabled={triggerDisabledProp}
      nativeButton={nativeButton}
      data-menubar-part="mobile-trigger"
      data-menubar-custom-trigger={isFallback ? undefined : ""}
      data-menubar-fallback={isFallback ? "" : undefined}
      render={resolvedRender}
      className={render === undefined ? cn("min-h-11", className) : className}
      {...props}
      {...childrenProps}
    />
  )
}

export function ResponsiveMenubarMobileTrigger(
  props: ResponsiveMenubarMobileTriggerProps,
) {
  return <MenubarMobileTriggerBase {...props} isFallback={false} />
}

type AdaptedMenubarRenderState = {
  readonly orientation: MenubarPrimitive.State["orientation"]
  readonly modal: boolean
  readonly hasSubmenuOpen: boolean
}

function noop(): void {}

function toBaseUIEvent<TEvent extends SyntheticEvent<Element, Event>>(
  event: TEvent,
): BaseUIEvent<TEvent> {
  if (!("preventBaseUIHandler" in event)) {
    Object.assign(event, { preventBaseUIHandler: noop })
  }
  return event as BaseUIEvent<TEvent>
}

interface ResponsiveMenubarAdaptedContainerProps extends Omit<
  ComponentProps<typeof Menubar>,
  "className" | "modal" | "disabled" | "loopFocus" | "orientation" | "ref"
> {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection
  readonly disabled: boolean
  readonly menubarState: AdaptedMenubarRenderState
  readonly portalTarget: ActionSheetPortalTarget | null
  readonly className?: string | undefined
}

function ResponsiveMenubarAdaptedContainer({
  ref,
  surface,
  edge,
  disabled,
  menubarState,
  portalTarget,
  render,
  style,
  className,
  onFocus,
  onKeyDown,
  children,
  ...props
}: ResponsiveMenubarAdaptedContainerProps) {
  const handleFocus = (event: FocusEvent<HTMLDivElement>) => {
    if (
      portalTarget !== null &&
      event.target instanceof Node &&
      portalTarget.listElement.contains(event.target)
    ) {
      portalTarget.handleListFocus(event)
      return
    }
    if (
      !(event.target instanceof Node) ||
      !event.currentTarget.contains(event.target)
    ) {
      return
    }
    onFocus?.(toBaseUIEvent(event))
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (
      portalTarget !== null &&
      event.target instanceof Node &&
      portalTarget.listElement.contains(event.target)
    ) {
      portalTarget.handleListKeyDown(event)
      return
    }
    if (
      !(event.target instanceof Node) ||
      !event.currentTarget.contains(event.target)
    ) {
      return
    }
    onKeyDown?.(toBaseUIEvent(event))
  }

  return useRender<AdaptedMenubarRenderState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    ref,
    state: menubarState,
    stateAttributesMapping: MENUBAR_ADAPTED_STATE_MAPPING,
    props: {
      "data-slot": "responsive-menubar",
      "data-surface": surface,
      "data-edge": edge,
      "data-disabled": disabled ? "" : undefined,
      style: typeof style === "function" ? style(menubarState) : style,
      className: cn(
        "inline-flex items-center [&:has([data-menubar-custom-trigger])_[data-menubar-fallback]]:hidden",
        className,
      ),
      ...props,
      onFocus: handleFocus,
      onKeyDown: handleKeyDown,
      children,
    },
  })
}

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
  const [customTriggerCount, setCustomTriggerCount] = useState(0)
  const [portalTarget, setPortalTarget] =
    useState<ActionSheetPortalTarget | null>(null)
  const isControlled = openProp !== undefined
  const [uncontrolledOpen, setUncontrolledOpen] = useState<boolean>(
    () => defaultOpen ?? false,
  )

  const registerCustomTrigger = useCallback(() => {
    setCustomTriggerCount((count) => count + 1)
    let released = false
    return () => {
      if (released) {
        return
      }
      released = true
      setCustomTriggerCount((count) => Math.max(0, count - 1))
    }
  }, [])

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

  const menubarAriaProps = {
    ...(effectiveAriaLabel !== undefined
      ? { "aria-label": effectiveAriaLabel }
      : {}),
    ...(ariaLabelledBy !== undefined
      ? { "aria-labelledby": ariaLabelledBy }
      : {}),
  }

  const adaptedMenubarState = useMemo<AdaptedMenubarRenderState>(
    () => ({
      orientation: orientation ?? "horizontal",
      modal: toBooleanModal(controller.modal),
      hasSubmenuOpen: adaptedOpen,
    }),
    [adaptedOpen, controller.modal, orientation],
  )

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
      onPortalTargetChange={setPortalTarget}
      aria-label={effectiveAriaLabel}
      aria-labelledby={ariaLabelledBy}
      className={overlayClassName}
    />
  )

  return (
    <ResponsiveMenubarMenuLabelContext value={menuLabel}>
      <ResponsiveMenubarDisabledContext value={disabled}>
        <ResponsiveOverlayProvider value={controller.contextValue}>
          <ResponsiveMenuProvider
            surface={surface}
            edge={resolved.surface === "menubar" ? undefined : resolved.edge}
            open={resolved.surface === "menubar" ? false : adaptedOpen}
            loopFocus={loopFocus}
            closeAll={closeOverlay}
            drilldownController={drilldownController}
          >
            {resolved.surface === "menubar" ? (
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
              <ResponsiveMenubarTriggerRegistryContext
                value={registerCustomTrigger}
              >
                <ResponsiveMenubarAdaptedHostContext value={portalTarget}>
                  <ResponsiveAdaptedOverlayRoot
                    surface={resolved.surface}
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
                    <ResponsiveMenubarAdaptedContainer
                      ref={ref}
                      surface={resolved.surface}
                      edge={resolved.edge}
                      disabled={disabled}
                      menubarState={adaptedMenubarState}
                      portalTarget={portalTarget}
                      style={style}
                      render={render}
                      className={className}
                      {...props}
                    >
                      {children}
                      {customTriggerCount === 0 ? (
                        <MenubarMobileTriggerBase isFallback />
                      ) : null}
                    </ResponsiveMenubarAdaptedContainer>
                    {actionSheetContent}
                  </ResponsiveAdaptedOverlayRoot>
                </ResponsiveMenubarAdaptedHostContext>
              </ResponsiveMenubarTriggerRegistryContext>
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
  const surfaceState = useResponsiveOverlaySurface<ResponsiveMenubarSurface>()
  const menuContext = useOptionalResponsiveMenuStable()
  const adaptedHost = use(ResponsiveMenubarAdaptedHostContext)
  const parentDisabled = use(ResponsiveMenubarDisabledContext)
  const effectiveDisabled = parentDisabled || Boolean(disabled)
  const effectiveLoopFocus = loopFocus ?? menuContext?.state.loopFocus ?? true

  if (surfaceState.surface === "menubar") {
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

  if (adaptedHost === null) {
    return null
  }

  const adaptedSub = (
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

  if (adaptedHost !== undefined) {
    return createPortal(
      <ActionSheetPortalContextProvider target={adaptedHost}>
        {adaptedSub}
      </ActionSheetPortalContextProvider>,
      adaptedHost.listElement,
    )
  }

  return adaptedSub
}

export type ResponsiveMenubarPortalProps = MenuPrimitive.Portal.Props

export function ResponsiveMenubarPortal({
  children,
  ...props
}: ResponsiveMenubarPortalProps) {
  const surfaceState = useResponsiveOverlaySurface<ResponsiveMenubarSurface>()

  if (surfaceState.surface === "menubar") {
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
  const surfaceState = useResponsiveOverlaySurface<ResponsiveMenubarSurface>()
  const parentDisabled = use(ResponsiveMenubarDisabledContext)
  const effectiveDisabled = parentDisabled || Boolean(disabled)

  if (surfaceState.surface === "menubar") {
    return (
      <MenubarTrigger
        ref={ref}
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
      ref={ref as ActionSheetSubTriggerProps["ref"]}
      inset={inset}
      disabled={effectiveDisabled}
      nativeButton={nativeButton}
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
        | "nativeButton"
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
  const surfaceState = useResponsiveOverlaySurface<ResponsiveMenubarSurface>()

  if (surfaceState.surface === "menubar") {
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

const menubarParts = createResponsiveMenuParts({
  nativeSurface: "menubar",
  useParentDisabled: () => use(ResponsiveMenubarDisabledContext),
  DisabledProvider: ResponsiveMenubarDisabledContext,
  nativeItemClassName: "pointer-coarse:min-h-11",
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
function MenubarAdaptedChromePortal({
  children,
}: {
  readonly children: ReactNode
}) {
  const adaptedHost = use(ResponsiveMenubarAdaptedHostContext)
  if (adaptedHost === null) {
    return null
  }
  if (adaptedHost !== undefined) {
    return (
      <ActionSheetPortalContextProvider target={adaptedHost}>
        {children}
      </ActionSheetPortalContextProvider>
    )
  }
  return <>{children}</>
}

export function ResponsiveMenubarHeader(props: ResponsiveMenuHeaderProps) {
  return (
    <MenubarAdaptedChromePortal>
      <menubarParts.Header {...props} />
    </MenubarAdaptedChromePortal>
  )
}

export function ResponsiveMenubarTitle(props: ResponsiveMenuTitleProps) {
  return (
    <MenubarAdaptedChromePortal>
      <menubarParts.Title {...props} />
    </MenubarAdaptedChromePortal>
  )
}

export function ResponsiveMenubarDescription(
  props: ResponsiveMenuDescriptionProps,
) {
  return (
    <MenubarAdaptedChromePortal>
      <menubarParts.Description {...props} />
    </MenubarAdaptedChromePortal>
  )
}

export function ResponsiveMenubarFooter(props: ResponsiveMenuFooterProps) {
  return (
    <MenubarAdaptedChromePortal>
      <menubarParts.Footer {...props} />
    </MenubarAdaptedChromePortal>
  )
}

export function ResponsiveMenubarClose(props: ResponsiveMenuCloseProps) {
  return (
    <MenubarAdaptedChromePortal>
      <menubarParts.Close {...props} />
    </MenubarAdaptedChromePortal>
  )
}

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
