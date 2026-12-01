"use client"

import {
  Fragment,
  createContext,
  isValidElement,
  use,
  useCallback,
  useMemo,
  useState,
  type ComponentProps,
  type CSSProperties,
  type HTMLAttributes,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { Menu as MenuPrimitive } from "@base-ui/react/menu"
import { Menubar as MenubarPrimitive } from "@base-ui/react/menubar"
import { cn } from "cn"
import { MenuIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerClose,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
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
  ActionSheetCheckboxItem,
  ActionSheetDrilldownProvider,
  ActionSheetGroup,
  ActionSheetItem,
  ActionSheetLabel,
  ActionSheetList,
  ActionSheetRadioGroup,
  ActionSheetRadioItem,
  ActionSheetSeparator,
  ActionSheetShortcut,
  ActionSheetSub,
  ActionSheetSubContent,
  ActionSheetSubTrigger,
  ResponsiveMenuProvider,
  useActionSheetDrilldownController,
  type ActionSheetItemState,
} from "@/components/ui/responsive-action-sheet"
import {
  RESPONSIVE_OVERLAY_INNER_CLASS,
  ResponsiveDrawerContentShell,
  ResponsiveNonModalSheetContent,
  ResponsiveOverlayBody,
  ResponsiveOverlayProvider,
  useIsomorphicLayoutEffect,
  useResponsiveOverlay,
  useResponsiveOverlayController,
  type DrawerSnapPointsConfig,
  type ResponsiveOverlayFinalFocus,
} from "@/components/ui/responsive-overlay"
import {
  Sheet,
  SheetClose,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import type {
  Breakpoint,
  EdgeDirection,
  OverlayModalMode,
  ResponsiveInput,
  ResponsiveModalProp,
} from "@/lib/responsive-engine"

export type ResponsiveMenubarSurface = "menubar" | "drawer" | "sheet"

export type ResponsiveMenubarChangeEventDetails =
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails

export interface ResponsiveMenubarActions {
  readonly unmount: () => void
  readonly close: () => void
}

export interface ResponsiveMenubarDrawerProps extends DrawerSnapPointsConfig {
  readonly showSwipeHandle?: boolean | undefined
  readonly disablePointerDismissal?: boolean | undefined
}

export interface ResponsiveMenubarSheetProps {
  readonly disablePointerDismissal?: boolean | undefined
  readonly showCloseButton?: boolean | undefined
}

export type ResponsiveMenubarPositioningProps = Pick<
  MenuPrimitive.Positioner.Props,
  "align" | "alignOffset" | "side" | "sideOffset"
>

export type ResponsiveMenubarHoverProps = Pick<
  MenuPrimitive.Trigger.Props,
  "openOnHover" | "delay" | "closeDelay"
>

/**
 * Narrows `OverlayModalMode` for `@base-ui/react/menubar` on the `"menubar"`
 * Native Surface, where `"trap-focus"` maps to `true`.
 */
export function resolveMenubarModal(modal: OverlayModalMode): boolean {
  return modal !== false
}

const ACTION_SHEET_MENU_ITEM_SELECTOR =
  '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]'

function getEnabledActionSheetItems(container: HTMLElement): HTMLElement[] {
  const candidates = container.querySelectorAll<HTMLElement>(
    ACTION_SHEET_MENU_ITEM_SELECTOR,
  )
  const items: HTMLElement[] = []

  for (const candidate of candidates) {
    if (candidate.closest('[role="menu"]') !== container) {
      continue
    }
    if (candidate.closest("[hidden]") !== null) {
      continue
    }
    if (
      candidate.hasAttribute("disabled") ||
      candidate.getAttribute("aria-disabled") === "true" ||
      candidate.hasAttribute("data-disabled")
    ) {
      continue
    }
    items.push(candidate)
  }

  return items
}

function preventBoundaryLoopKeyDown(
  event: KeyboardEvent<HTMLDivElement>,
): void {
  if (
    event.defaultPrevented ||
    (event.key !== "ArrowDown" && event.key !== "ArrowUp")
  ) {
    return
  }

  const items = getEnabledActionSheetItems(event.currentTarget)
  if (items.length === 0) {
    return
  }

  const active = document.activeElement
  const currentIndex =
    active instanceof HTMLElement ? items.indexOf(active) : -1
  if (currentIndex === -1) {
    return
  }

  if (
    (event.key === "ArrowDown" && currentIndex === items.length - 1) ||
    (event.key === "ArrowUp" && currentIndex === 0)
  ) {
    event.preventDefault()
  }
}

interface ResponsiveMenubarInternalContextValue {
  readonly loopFocus: boolean
}

const ResponsiveMenubarInternalContext =
  createContext<ResponsiveMenubarInternalContextValue>({
    loopFocus: true,
  })

const ResponsiveMenubarDisabledContext = createContext<boolean>(false)

const ResponsiveMenubarTitleRegistryContext = createContext<
  (() => () => void) | null
>(null)

interface PartitionedMenubarChildren {
  readonly leading: ReactNode[]
  readonly body: ReactNode[]
  readonly trailing: ReactNode[]
}

function collectPartitionedMenubarChildren(
  node: ReactNode,
  buckets: PartitionedMenubarChildren,
): void {
  if (node === null || node === undefined || typeof node === "boolean") {
    return
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      collectPartitionedMenubarChildren(item, buckets)
    }
    return
  }
  if (isValidElement(node)) {
    if (node.type === Fragment) {
      collectPartitionedMenubarChildren(
        (node.props as { readonly children?: ReactNode }).children,
        buckets,
      )
      return
    }
    if (
      node.type === ResponsiveMenubarHeader ||
      node.type === ResponsiveMenubarTitle ||
      node.type === ResponsiveMenubarDescription
    ) {
      buckets.leading.push(node)
      return
    }
    if (
      node.type === ResponsiveMenubarFooter ||
      node.type === ResponsiveMenubarClose
    ) {
      buckets.trailing.push(node)
      return
    }
  }
  buckets.body.push(node)
}

function partitionMenubarChildren(
  children: ReactNode,
): PartitionedMenubarChildren {
  const buckets: PartitionedMenubarChildren = {
    leading: [],
    body: [],
    trailing: [],
  }
  collectPartitionedMenubarChildren(children, buckets)
  return buckets
}

function containsMenubarTitle(node: ReactNode): boolean {
  if (node === null || node === undefined || typeof node === "boolean") {
    return false
  }
  if (Array.isArray(node)) {
    return node.some((item) => containsMenubarTitle(item))
  }
  if (isValidElement(node)) {
    if (node.type === ResponsiveMenubarTitle) {
      return true
    }
    if (node.type === Fragment || node.type === ResponsiveMenubarHeader) {
      return containsMenubarTitle(
        (node.props as { readonly children?: ReactNode }).children,
      )
    }
  }
  return false
}

export interface ResponsiveMenubarProps<
  TBreakpoint extends string = Breakpoint,
> extends Omit<ComponentProps<"div">, "className" | "ref"> {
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
  readonly disabled?: boolean | undefined
  readonly loopFocus?: boolean | undefined
  readonly orientation?: MenubarPrimitive.Props["orientation"] | undefined
  readonly menuLabel?: string | undefined
  readonly overlayTrigger?: ReactElement | undefined
  readonly className?: string | undefined
  readonly overlayClassName?: string | undefined
  readonly drawerProps?: ResponsiveMenubarDrawerProps | undefined
  readonly sheetProps?: ResponsiveMenubarSheetProps | undefined
  readonly initialFocus?: DrawerPrimitive.Popup.Props["initialFocus"]
  readonly finalFocus?: ResponsiveOverlayFinalFocus
  readonly children?: ReactNode
}

/**
 * 3-way responsive menubar adapting across `"menubar"` Native Surface, Action
 * Sheet Drawer, and Action Sheet Sheet while wrapping unmodified host
 * shadcn/ui Base UI `Menubar`, `Drawer`, `Sheet`, and `Button` primitives.
 *
 * - Never mounts `@base-ui/react/menu` or `@base-ui/react/menubar` on Drawer
 *   or Sheet Surfaces.
 * - Delegates both top-level `Menu`/`Trigger`/`Content` (Depth 1) and nested
 *   `Sub`/`SubTrigger`/`SubContent` (Depth 2+) to Tier 1
 *   `responsive-action-sheet`.
 * - Adapts touch row sizing (`pointer-coarse:min-h-11` on `"menubar"`,
 *   `min-h-11` on Drawer/Sheet) and `Shortcut` visibility purely via CSS
 *   (zero `use-input-capability` dependency).
 */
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
  overlayTrigger,
  className,
  overlayClassName,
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
  const isControlled = openProp !== undefined
  const [uncontrolledOpen, setUncontrolledOpen] = useState<boolean>(
    () => defaultOpen ?? false,
  )
  const [mountedTitleCount, setMountedTitleCount] = useState(0)

  const registerTitle = useCallback(() => {
    setMountedTitleCount((count) => count + 1)
    return () => {
      setMountedTitleCount((count) => Math.max(0, count - 1))
    }
  }, [])

  const handleRootOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: ResponsiveMenubarChangeEventDetails) => {
      onOpenChange?.(nextOpen, eventDetails)
      if (!eventDetails.isCanceled && !isControlled) {
        setUncontrolledOpen(nextOpen)
      }
    },
    [isControlled, onOpenChange],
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

  const { resolved } = controller
  const surface = resolved.surface
  const edge = "edge" in resolved ? resolved.edge : undefined

  const [prevSurface, setPrevSurface] =
    useState<ResponsiveMenubarSurface>(surface)
  if (prevSurface !== surface) {
    setPrevSurface(surface)
    if (surface === "menubar" && !isControlled && uncontrolledOpen) {
      setUncontrolledOpen(false)
    }
  }

  // Reset open Sheet drill-down levels on any live Breakpoint Surface swap
  // while preserving root overlay open state on Drawer <-> Sheet swaps.
  useIsomorphicLayoutEffect(() => {
    drilldownController.reset()
  }, [drilldownController, surface])

  const closeAll = useCallback(
    () => controller.contextValue.actions.close(),
    [controller.contextValue.actions],
  )

  const handleSheetOpenChange = useCallback(
    (
      nextOpen: boolean,
      eventDetails: DialogPrimitive.Root.ChangeEventDetails,
    ) => {
      drilldownController.handleSheetOpenChange(
        nextOpen,
        eventDetails,
        controller.onOpenChange,
      )
    },
    [controller.onOpenChange, drilldownController],
  )

  const internalContextValue = useMemo<ResponsiveMenubarInternalContextValue>(
    () => ({ loopFocus }),
    [loopFocus],
  )

  const handleRootActionSheetKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (!loopFocus) {
        preventBoundaryLoopKeyDown(event)
      }
    },
    [loopFocus],
  )

  const attachTriggerRef = useCallback(
    (node: HTMLButtonElement | null) => {
      controller.contextValue.actions.setTriggerElement(node)
    },
    [controller.contextValue.actions],
  )

  if (surface === "menubar") {
    const menubarAriaProps = {
      ...(ariaLabel !== undefined ? { "aria-label": ariaLabel } : {}),
      ...(ariaLabelledBy !== undefined
        ? { "aria-labelledby": ariaLabelledBy }
        : {}),
    }

    return (
      <ResponsiveMenubarInternalContext value={internalContextValue}>
        <ResponsiveMenubarDisabledContext value={disabled}>
          <ResponsiveOverlayProvider value={controller.contextValue}>
            <ResponsiveMenuProvider
              surface="menubar"
              edge={undefined}
              open={false}
              closeAll={closeAll}
              drilldownController={drilldownController}
            >
              <Menubar
                ref={ref}
                modal={resolveMenubarModal(controller.modal)}
                disabled={disabled}
                loopFocus={loopFocus}
                orientation={orientation}
                data-surface="menubar"
                className={cn(
                  "pointer-coarse:h-auto pointer-coarse:min-h-11",
                  className,
                )}
                {...menubarAriaProps}
                {...props}
              >
                {children}
              </Menubar>
            </ResponsiveMenuProvider>
          </ResponsiveOverlayProvider>
        </ResponsiveMenubarDisabledContext>
      </ResponsiveMenubarInternalContext>
    )
  }

  const { leading, body, trailing } = partitionMenubarChildren(children)
  const hasTitle = mountedTitleCount > 0 || containsMenubarTitle(leading)
  const resolvedAriaLabel =
    ariaLabel !== undefined
      ? ariaLabel
      : ariaLabelledBy === undefined && !hasTitle
        ? menuLabel
        : undefined
  const popupAriaProps = {
    ...(resolvedAriaLabel !== undefined
      ? { "aria-label": resolvedAriaLabel }
      : {}),
    ...(ariaLabelledBy !== undefined
      ? { "aria-labelledby": ariaLabelledBy }
      : {}),
  }
  const listAriaProps = {
    ...(ariaLabelledBy !== undefined
      ? { "aria-labelledby": ariaLabelledBy }
      : { "aria-label": ariaLabel ?? menuLabel }),
    ...(ariaLabel !== undefined && ariaLabelledBy !== undefined
      ? { "aria-label": ariaLabel }
      : {}),
  }

  const triggerElement = overlayTrigger ?? (
    <Button variant="outline" size="sm" className="min-h-11 gap-1.5">
      <MenuIcon aria-hidden="true" data-icon="inline-start" />
      <span>{menuLabel}</span>
    </Button>
  )

  const triggerDisabledProp = disabled ? true : undefined

  if (surface === "drawer") {
    const drawerEdge: EdgeDirection = edge ?? "bottom"

    return (
      <ResponsiveMenubarInternalContext value={internalContextValue}>
        <ResponsiveMenubarDisabledContext value={disabled}>
          <ResponsiveMenubarTitleRegistryContext value={registerTitle}>
            <ResponsiveOverlayProvider value={controller.contextValue}>
              <ResponsiveMenuProvider
                surface="drawer"
                edge={drawerEdge}
                open={controller.open}
                closeAll={closeAll}
                drilldownController={drilldownController}
              >
                <Drawer
                  open={controller.open}
                  modal={controller.modal}
                  swipeDirection={resolved.swipeDirection}
                  showSwipeHandle={drawerProps?.showSwipeHandle}
                  disablePointerDismissal={drawerProps?.disablePointerDismissal}
                  onOpenChange={controller.onOpenChange}
                  onOpenChangeComplete={onOpenChangeComplete}
                  actionsRef={controller.actionsRef}
                  {...controller.snapPointsProps}
                >
                  <div
                    ref={ref}
                    data-slot="responsive-menubar"
                    data-surface="drawer"
                    data-edge={drawerEdge}
                    data-disabled={disabled ? "" : undefined}
                    className={cn("inline-flex items-center", className)}
                    {...props}
                  >
                    <DrawerTrigger
                      ref={attachTriggerRef}
                      disabled={triggerDisabledProp}
                      data-surface="drawer"
                      data-edge={drawerEdge}
                      render={triggerElement}
                    />
                  </div>
                  <ResponsiveDrawerContentShell
                    edge={drawerEdge}
                    open={controller.open}
                    componentName="ResponsiveMenubar"
                    warnMissingAccessibleName={false}
                    innerDataSlot="responsive-menubar-inner"
                    initialFocus={initialFocus}
                    finalFocus={finalFocus}
                    className={overlayClassName}
                    {...popupAriaProps}
                  >
                    {leading}
                    <ResponsiveOverlayBody dataSlot="responsive-menubar-body">
                      <ActionSheetList
                        className="p-2"
                        onKeyDown={handleRootActionSheetKeyDown}
                        {...listAriaProps}
                      >
                        {body}
                      </ActionSheetList>
                    </ResponsiveOverlayBody>
                    {trailing}
                  </ResponsiveDrawerContentShell>
                </Drawer>
              </ResponsiveMenuProvider>
            </ResponsiveOverlayProvider>
          </ResponsiveMenubarTitleRegistryContext>
        </ResponsiveMenubarDisabledContext>
      </ResponsiveMenubarInternalContext>
    )
  }

  const sheetEdge: EdgeDirection = edge ?? "right"
  const showCloseButton = sheetProps?.showCloseButton ?? true
  const needsSheetCloseClearance = leading.length === 0 && showCloseButton

  return (
    <ResponsiveMenubarInternalContext value={internalContextValue}>
      <ResponsiveMenubarDisabledContext value={disabled}>
        <ResponsiveMenubarTitleRegistryContext value={registerTitle}>
          <ResponsiveOverlayProvider value={controller.contextValue}>
            <ResponsiveMenuProvider
              surface="sheet"
              edge={sheetEdge}
              open={controller.open}
              closeAll={closeAll}
              drilldownController={drilldownController}
            >
              <Sheet
                open={controller.open}
                modal={controller.modal}
                disablePointerDismissal={sheetProps?.disablePointerDismissal}
                onOpenChange={handleSheetOpenChange}
                onOpenChangeComplete={onOpenChangeComplete}
                actionsRef={controller.actionsRef}
              >
                <div
                  ref={ref}
                  data-slot="responsive-menubar"
                  data-surface="sheet"
                  data-edge={sheetEdge}
                  data-disabled={disabled ? "" : undefined}
                  className={cn("inline-flex items-center", className)}
                  {...props}
                >
                  <SheetTrigger
                    ref={attachTriggerRef}
                    disabled={triggerDisabledProp}
                    data-surface="sheet"
                    data-edge={sheetEdge}
                    render={triggerElement}
                  />
                </div>
                <ResponsiveNonModalSheetContent
                  side={sheetEdge}
                  modal={controller.modal}
                  showCloseButton={showCloseButton}
                  open={controller.open}
                  componentName="ResponsiveMenubar"
                  warnMissingAccessibleName={false}
                  data-surface="sheet"
                  data-edge={sheetEdge}
                  initialFocus={initialFocus}
                  finalFocus={finalFocus}
                  className={overlayClassName}
                  {...popupAriaProps}
                >
                  <div
                    data-slot="responsive-menubar-inner"
                    data-edge={sheetEdge}
                    className={cn(
                      RESPONSIVE_OVERLAY_INNER_CLASS,
                      "data-[edge=bottom]:pb-[env(safe-area-inset-bottom,0px)]",
                    )}
                  >
                    {leading}
                    <ActionSheetDrilldownProvider>
                      <ResponsiveOverlayBody dataSlot="responsive-menubar-body">
                        <ActionSheetList
                          className={cn(
                            "p-2",
                            needsSheetCloseClearance && "pt-12",
                          )}
                          onKeyDown={handleRootActionSheetKeyDown}
                          {...listAriaProps}
                        >
                          {body}
                        </ActionSheetList>
                      </ResponsiveOverlayBody>
                    </ActionSheetDrilldownProvider>
                    {trailing}
                  </div>
                </ResponsiveNonModalSheetContent>
              </Sheet>
            </ResponsiveMenuProvider>
          </ResponsiveOverlayProvider>
        </ResponsiveMenubarTitleRegistryContext>
      </ResponsiveMenubarDisabledContext>
    </ResponsiveMenubarInternalContext>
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
        eventDetails?: MenuPrimitive.Root.ChangeEventDetails,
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
  const { state } = useResponsiveOverlay<ResponsiveMenubarSurface>()
  const { loopFocus: rootLoopFocus } = use(ResponsiveMenubarInternalContext)
  const parentDisabled = use(ResponsiveMenubarDisabledContext)
  const effectiveDisabled = parentDisabled || Boolean(disabled)

  if (state.surface === "menubar") {
    return (
      <ResponsiveMenubarDisabledContext value={effectiveDisabled}>
        <MenubarMenu
          open={open}
          defaultOpen={defaultOpen}
          onOpenChange={
            onOpenChange as MenuPrimitive.Root.Props["onOpenChange"]
          }
          onOpenChangeComplete={onOpenChangeComplete}
          onItemHighlighted={onItemHighlighted}
          actionsRef={actionsRef}
          closeParentOnEsc={closeParentOnEsc}
          loopFocus={loopFocus ?? rootLoopFocus}
          highlightItemOnHover={highlightItemOnHover}
          orientation={orientation}
          disabled={effectiveDisabled}
        >
          {children}
        </MenubarMenu>
      </ResponsiveMenubarDisabledContext>
    )
  }

  return (
    <ResponsiveMenubarDisabledContext value={effectiveDisabled}>
      <ActionSheetSub
        id={id}
        title={title}
        open={open}
        defaultOpen={defaultOpen}
        onOpenChange={onOpenChange}
      >
        {children}
      </ActionSheetSub>
    </ResponsiveMenubarDisabledContext>
  )
}

export type ResponsiveMenubarPortalProps = MenuPrimitive.Portal.Props

/**
 * Delegates to host `MenubarPortal` on `"menubar"` and passes children through
 * as a Fragment on Drawer and Sheet Surfaces.
 */
export function ResponsiveMenubarPortal({
  children,
  ...props
}: ResponsiveMenubarPortalProps) {
  const { state } = useResponsiveOverlay<ResponsiveMenubarSurface>()

  if (state.surface === "menubar") {
    return <MenubarPortal {...props}>{children}</MenubarPortal>
  }

  return <>{children}</>
}

export interface ResponsiveMenubarTriggerProps
  extends
    Omit<ComponentProps<"button">, "type" | "onClick" | "ref">,
    ResponsiveMenubarHoverProps {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly inset?: boolean | undefined
  readonly nativeButton?: boolean | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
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
  onClick,
  ref,
  ...props
}: ResponsiveMenubarTriggerProps) {
  const { state } = useResponsiveOverlay<ResponsiveMenubarSurface>()
  const parentDisabled = use(ResponsiveMenubarDisabledContext)
  const effectiveDisabled = parentDisabled || Boolean(disabled)

  if (state.surface === "menubar") {
    return (
      <MenubarTrigger
        ref={ref as Ref<HTMLButtonElement> | undefined}
        data-surface="menubar"
        disabled={effectiveDisabled}
        nativeButton={nativeButton}
        openOnHover={openOnHover}
        delay={delay}
        closeDelay={closeDelay}
        onClick={onClick as MenuPrimitive.Trigger.Props["onClick"]}
        className={cn("pointer-coarse:min-h-11", className)}
        {...(props as Omit<
          MenuPrimitive.Trigger.Props,
          | "ref"
          | "className"
          | "disabled"
          | "nativeButton"
          | "openOnHover"
          | "delay"
          | "closeDelay"
          | "onClick"
        >)}
      >
        {children}
      </MenubarTrigger>
    )
  }

  const edge: EdgeDirection =
    state.edge ?? (state.surface === "drawer" ? "bottom" : "right")

  return (
    <ActionSheetSubTrigger
      ref={ref as Ref<HTMLButtonElement> | undefined}
      data-surface={state.surface}
      data-edge={edge}
      inset={inset}
      disabled={effectiveDisabled}
      onClick={
        onClick as ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
      }
      className={className}
      {...props}
    >
      {children}
    </ActionSheetSubTrigger>
  )
}

export interface ResponsiveMenubarContentProps
  extends
    Omit<ComponentProps<"div">, "title" | "ref">,
    ResponsiveMenubarPositioningProps {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly title?: ReactNode | undefined
  readonly backLabel?: string | undefined
  readonly finalFocus?: ResponsiveOverlayFinalFocus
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
  onKeyDown,
  children,
  ref,
  ...props
}: ResponsiveMenubarContentProps) {
  const { state } = useResponsiveOverlay<ResponsiveMenubarSurface>()
  const { loopFocus } = use(ResponsiveMenubarInternalContext)

  const handleActionSheetKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      onKeyDown?.(event)
      if (!loopFocus) {
        preventBoundaryLoopKeyDown(event)
      }
    },
    [loopFocus, onKeyDown],
  )

  if (state.surface === "menubar") {
    return (
      <MenubarContent
        ref={ref}
        data-surface="menubar"
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        finalFocus={finalFocus}
        onKeyDown={onKeyDown}
        className={className}
        {...props}
      >
        {children}
      </MenubarContent>
    )
  }

  const edge: EdgeDirection =
    state.edge ?? (state.surface === "drawer" ? "bottom" : "right")

  return (
    <ActionSheetSubContent
      ref={ref}
      data-surface={state.surface}
      data-edge={edge}
      title={title}
      backLabel={backLabel}
      finalFocus={finalFocus}
      onKeyDown={handleActionSheetKeyDown}
      className={className}
      {...props}
    >
      {children}
    </ActionSheetSubContent>
  )
}

export type ResponsiveMenubarGroupProps = ComponentProps<"div">

export function ResponsiveMenubarGroup({
  className,
  ...props
}: ResponsiveMenubarGroupProps) {
  const { state } = useResponsiveOverlay<ResponsiveMenubarSurface>()

  if (state.surface === "menubar") {
    return (
      <MenubarGroup data-surface="menubar" className={className} {...props} />
    )
  }

  const edge: EdgeDirection =
    state.edge ?? (state.surface === "drawer" ? "bottom" : "right")

  return (
    <ActionSheetGroup
      data-surface={state.surface}
      data-edge={edge}
      className={className}
      {...props}
    />
  )
}

export interface ResponsiveMenubarLabelProps extends ComponentProps<"div"> {
  readonly inset?: boolean | undefined
}

export function ResponsiveMenubarLabel({
  className,
  inset,
  ...props
}: ResponsiveMenubarLabelProps) {
  const { state } = useResponsiveOverlay<ResponsiveMenubarSurface>()

  if (state.surface === "menubar") {
    return (
      <MenubarLabel
        data-surface="menubar"
        inset={inset}
        className={className}
        {...props}
      />
    )
  }

  const edge: EdgeDirection =
    state.edge ?? (state.surface === "drawer" ? "bottom" : "right")

  return (
    <ActionSheetLabel
      data-surface={state.surface}
      data-edge={edge}
      inset={inset}
      className={className}
      {...props}
    />
  )
}

export interface ResponsiveMenubarItemState {
  readonly disabled: boolean
}

export interface ResponsiveMenubarItemProps extends Omit<
  ComponentProps<"div">,
  "className" | "style" | "onClick" | "ref"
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
        state: ResponsiveMenubarItemState,
      ) => ReactElement)
    | undefined
}

export function ResponsiveMenubarItem({
  className,
  style,
  inset,
  variant = "default",
  disabled,
  closeOnClick,
  label,
  nativeButton,
  onClick,
  render,
  ref,
  ...props
}: ResponsiveMenubarItemProps) {
  const { state } = useResponsiveOverlay<ResponsiveMenubarSurface>()
  const parentDisabled = use(ResponsiveMenubarDisabledContext)
  const effectiveDisabled = parentDisabled || Boolean(disabled)

  if (state.surface === "menubar") {
    return (
      <MenubarItem
        ref={ref as Ref<HTMLDivElement> | undefined}
        data-surface="menubar"
        inset={inset}
        variant={variant}
        disabled={effectiveDisabled}
        closeOnClick={closeOnClick}
        label={label}
        nativeButton={nativeButton}
        onClick={onClick as MenuPrimitive.Item.Props["onClick"]}
        className={cn("pointer-coarse:min-h-11", className)}
        style={style}
        render={render as MenuPrimitive.Item.Props["render"]}
        {...props}
      />
    )
  }

  const edge: EdgeDirection =
    state.edge ?? (state.surface === "drawer" ? "bottom" : "right")

  return (
    <ActionSheetItem
      ref={ref as Ref<HTMLButtonElement> | undefined}
      data-surface={state.surface}
      data-edge={edge}
      inset={inset}
      variant={variant}
      disabled={effectiveDisabled}
      closeOnClick={closeOnClick}
      onClick={
        onClick as ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
      }
      className={className}
      style={style}
      render={
        render as
          | ReactElement
          | ((
              props: HTMLAttributes<HTMLElement>,
              state: ActionSheetItemState,
            ) => ReactElement)
          | undefined
      }
      {...(props as Omit<
        ComponentProps<"button">,
        "className" | "style" | "disabled" | "onClick" | "ref"
      >)}
    />
  )
}

export interface ResponsiveMenubarCheckboxItemProps extends Omit<
  ComponentProps<"div">,
  "onClick" | "ref"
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

export function ResponsiveMenubarCheckboxItem({
  className,
  children,
  checked,
  defaultChecked,
  onCheckedChange,
  closeOnClick,
  inset,
  disabled,
  label,
  nativeButton,
  onClick,
  ref,
  ...props
}: ResponsiveMenubarCheckboxItemProps) {
  const { state } = useResponsiveOverlay<ResponsiveMenubarSurface>()
  const parentDisabled = use(ResponsiveMenubarDisabledContext)
  const effectiveDisabled = parentDisabled || Boolean(disabled)

  if (state.surface === "menubar") {
    return (
      <MenubarCheckboxItem
        ref={ref as Ref<HTMLDivElement> | undefined}
        data-surface="menubar"
        checked={checked}
        defaultChecked={defaultChecked}
        onCheckedChange={
          onCheckedChange as MenuPrimitive.CheckboxItem.Props["onCheckedChange"]
        }
        closeOnClick={closeOnClick}
        inset={inset}
        disabled={effectiveDisabled}
        label={label}
        nativeButton={nativeButton}
        onClick={onClick as MenuPrimitive.CheckboxItem.Props["onClick"]}
        className={cn("pointer-coarse:min-h-11", className)}
        {...props}
      >
        {children}
      </MenubarCheckboxItem>
    )
  }

  const edge: EdgeDirection =
    state.edge ?? (state.surface === "drawer" ? "bottom" : "right")

  return (
    <ActionSheetCheckboxItem
      ref={ref as Ref<HTMLButtonElement> | undefined}
      data-surface={state.surface}
      data-edge={edge}
      checked={checked}
      defaultChecked={defaultChecked}
      onCheckedChange={onCheckedChange}
      closeOnClick={closeOnClick}
      inset={inset}
      disabled={effectiveDisabled}
      onClick={
        onClick as ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
      }
      className={className}
      {...(props as Omit<
        ComponentProps<"button">,
        "type" | "disabled" | "onClick" | "ref"
      >)}
    >
      {children}
    </ActionSheetCheckboxItem>
  )
}

export interface ResponsiveMenubarRadioGroupProps extends ComponentProps<"div"> {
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

export function ResponsiveMenubarRadioGroup({
  className,
  value,
  defaultValue,
  onValueChange,
  disabled,
  ...props
}: ResponsiveMenubarRadioGroupProps) {
  const { state } = useResponsiveOverlay<ResponsiveMenubarSurface>()
  const parentDisabled = use(ResponsiveMenubarDisabledContext)
  const effectiveDisabled = parentDisabled || Boolean(disabled)

  if (state.surface === "menubar") {
    return (
      <MenubarRadioGroup
        data-surface="menubar"
        value={value}
        defaultValue={defaultValue}
        onValueChange={
          onValueChange as MenuPrimitive.RadioGroup.Props["onValueChange"]
        }
        disabled={effectiveDisabled}
        className={className}
        {...props}
      />
    )
  }

  const edge: EdgeDirection =
    state.edge ?? (state.surface === "drawer" ? "bottom" : "right")

  return (
    <ActionSheetRadioGroup
      data-surface={state.surface}
      data-edge={edge}
      value={value}
      defaultValue={defaultValue}
      onValueChange={onValueChange}
      disabled={effectiveDisabled}
      className={className}
      {...props}
    />
  )
}

export interface ResponsiveMenubarRadioItemProps extends Omit<
  ComponentProps<"div">,
  "onClick" | "ref"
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

export function ResponsiveMenubarRadioItem({
  className,
  children,
  value,
  closeOnClick,
  inset,
  disabled,
  label,
  nativeButton,
  onClick,
  ref,
  ...props
}: ResponsiveMenubarRadioItemProps) {
  const { state } = useResponsiveOverlay<ResponsiveMenubarSurface>()
  const parentDisabled = use(ResponsiveMenubarDisabledContext)
  const effectiveDisabled = parentDisabled || Boolean(disabled)

  if (state.surface === "menubar") {
    return (
      <MenubarRadioItem
        ref={ref as Ref<HTMLDivElement> | undefined}
        data-surface="menubar"
        value={value}
        closeOnClick={closeOnClick}
        inset={inset}
        disabled={effectiveDisabled}
        label={label}
        nativeButton={nativeButton}
        onClick={onClick as MenuPrimitive.RadioItem.Props["onClick"]}
        className={cn("pointer-coarse:min-h-11", className)}
        {...props}
      >
        {children}
      </MenubarRadioItem>
    )
  }

  const edge: EdgeDirection =
    state.edge ?? (state.surface === "drawer" ? "bottom" : "right")

  return (
    <ActionSheetRadioItem
      ref={ref as Ref<HTMLButtonElement> | undefined}
      data-surface={state.surface}
      data-edge={edge}
      value={value}
      closeOnClick={closeOnClick}
      inset={inset}
      disabled={effectiveDisabled}
      onClick={
        onClick as ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
      }
      className={className}
      {...(props as Omit<
        ComponentProps<"button">,
        "type" | "value" | "disabled" | "onClick" | "ref"
      >)}
    >
      {children}
    </ActionSheetRadioItem>
  )
}

export type ResponsiveMenubarSeparatorProps = MenuPrimitive.Separator.Props

export function ResponsiveMenubarSeparator({
  className,
  ...props
}: ResponsiveMenubarSeparatorProps) {
  const { state } = useResponsiveOverlay<ResponsiveMenubarSurface>()

  if (state.surface === "menubar") {
    return (
      <MenubarSeparator
        data-surface="menubar"
        className={className}
        {...props}
      />
    )
  }

  const edge: EdgeDirection =
    state.edge ?? (state.surface === "drawer" ? "bottom" : "right")

  return (
    <ActionSheetSeparator
      data-surface={state.surface}
      data-edge={edge}
      className={className}
      {...props}
    />
  )
}

export type ResponsiveMenubarShortcutProps = ComponentProps<"span">

/**
 * Keyboard shortcut hint adapted strictly via pure CSS (zero
 * `use-input-capability` dependency):
 * - `"menubar"` & `"sheet"`: hidden via `[@media(any-hover:none)]:hidden`
 *   (keeping shortcuts visible on hybrid iPad + Magic Keyboard hardware while
 *   hiding them on pure-touch devices).
 * - `"drawer"`: omitted (`null`).
 */
export function ResponsiveMenubarShortcut({
  className,
  ...props
}: ResponsiveMenubarShortcutProps) {
  const { state } = useResponsiveOverlay<ResponsiveMenubarSurface>()

  if (state.surface === "menubar") {
    return (
      <MenubarShortcut
        data-surface="menubar"
        className={cn("[@media(any-hover:none)]:hidden", className)}
        {...props}
      />
    )
  }

  if (state.surface === "drawer") {
    return null
  }

  return (
    <ActionSheetShortcut
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      className={className}
      {...props}
    />
  )
}

export interface ResponsiveMenubarSubProps extends Omit<
  MenuPrimitive.SubmenuRoot.Props,
  "onOpenChange"
> {
  readonly id?: string | undefined
  readonly title?: ReactNode | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails?: MenuPrimitive.SubmenuRoot.ChangeEventDetails,
      ) => void)
    | undefined
}

export function ResponsiveMenubarSub({
  id,
  title,
  open,
  defaultOpen,
  onOpenChange,
  closeParentOnEsc,
  loopFocus,
  highlightItemOnHover,
  orientation,
  disabled,
  onOpenChangeComplete,
  onItemHighlighted,
  actionsRef,
  children,
}: ResponsiveMenubarSubProps) {
  const { state } = useResponsiveOverlay<ResponsiveMenubarSurface>()
  const { loopFocus: rootLoopFocus } = use(ResponsiveMenubarInternalContext)
  const parentDisabled = use(ResponsiveMenubarDisabledContext)
  const effectiveDisabled = parentDisabled || Boolean(disabled)

  if (state.surface === "menubar") {
    return (
      <ResponsiveMenubarDisabledContext value={effectiveDisabled}>
        <MenubarSub
          open={open}
          defaultOpen={defaultOpen}
          onOpenChange={
            onOpenChange as MenuPrimitive.SubmenuRoot.Props["onOpenChange"]
          }
          closeParentOnEsc={closeParentOnEsc}
          loopFocus={loopFocus ?? rootLoopFocus}
          highlightItemOnHover={highlightItemOnHover}
          orientation={orientation}
          disabled={effectiveDisabled}
          onOpenChangeComplete={onOpenChangeComplete}
          onItemHighlighted={onItemHighlighted}
          actionsRef={actionsRef}
        >
          {children}
        </MenubarSub>
      </ResponsiveMenubarDisabledContext>
    )
  }

  return (
    <ResponsiveMenubarDisabledContext value={effectiveDisabled}>
      <ActionSheetSub
        id={id}
        title={title}
        open={open}
        defaultOpen={defaultOpen}
        onOpenChange={onOpenChange}
      >
        {children}
      </ActionSheetSub>
    </ResponsiveMenubarDisabledContext>
  )
}

export interface ResponsiveMenubarSubTriggerProps extends Omit<
  ComponentProps<"div">,
  "onClick" | "ref"
> {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly inset?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly label?: string | undefined
  readonly nativeButton?: boolean | undefined
  readonly openOnHover?: boolean | undefined
  readonly delay?: number | undefined
  readonly closeDelay?: number | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
}

export function ResponsiveMenubarSubTrigger({
  className,
  children,
  inset,
  disabled,
  label,
  nativeButton,
  openOnHover,
  delay,
  closeDelay,
  onClick,
  ref,
  ...props
}: ResponsiveMenubarSubTriggerProps) {
  const { state } = useResponsiveOverlay<ResponsiveMenubarSurface>()
  const parentDisabled = use(ResponsiveMenubarDisabledContext)
  const effectiveDisabled = parentDisabled || Boolean(disabled)

  if (state.surface === "menubar") {
    return (
      <MenubarSubTrigger
        ref={ref as Ref<HTMLDivElement> | undefined}
        data-surface="menubar"
        inset={inset}
        disabled={effectiveDisabled}
        label={label}
        nativeButton={nativeButton}
        openOnHover={openOnHover}
        delay={delay}
        closeDelay={closeDelay}
        onClick={onClick as MenuPrimitive.SubmenuTrigger.Props["onClick"]}
        className={cn("pointer-coarse:min-h-11", className)}
        {...props}
      >
        {children}
      </MenubarSubTrigger>
    )
  }

  const edge: EdgeDirection =
    state.edge ?? (state.surface === "drawer" ? "bottom" : "right")

  return (
    <ActionSheetSubTrigger
      ref={ref as Ref<HTMLButtonElement> | undefined}
      data-surface={state.surface}
      data-edge={edge}
      inset={inset}
      disabled={effectiveDisabled}
      onClick={
        onClick as ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
      }
      className={className}
      {...(props as Omit<
        ComponentProps<"button">,
        "type" | "disabled" | "onClick" | "ref"
      >)}
    >
      {children}
    </ActionSheetSubTrigger>
  )
}

export interface ResponsiveMenubarSubContentProps
  extends
    Omit<ComponentProps<"div">, "title" | "ref">,
    ResponsiveMenubarPositioningProps {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly title?: ReactNode | undefined
  readonly backLabel?: string | undefined
  readonly finalFocus?: ResponsiveOverlayFinalFocus
}

export function ResponsiveMenubarSubContent({
  align = "start",
  alignOffset = -3,
  side = "right",
  sideOffset = 0,
  title,
  backLabel,
  finalFocus,
  className,
  onKeyDown,
  children,
  ref,
  ...props
}: ResponsiveMenubarSubContentProps) {
  const { state } = useResponsiveOverlay<ResponsiveMenubarSurface>()
  const { loopFocus } = use(ResponsiveMenubarInternalContext)

  const handleActionSheetKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      onKeyDown?.(event)
      if (!loopFocus) {
        preventBoundaryLoopKeyDown(event)
      }
    },
    [loopFocus, onKeyDown],
  )

  if (state.surface === "menubar") {
    return (
      <MenubarSubContent
        ref={ref}
        data-surface="menubar"
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        finalFocus={finalFocus}
        onKeyDown={onKeyDown}
        className={className}
        {...props}
      >
        {children}
      </MenubarSubContent>
    )
  }

  const edge: EdgeDirection =
    state.edge ?? (state.surface === "drawer" ? "bottom" : "right")

  return (
    <ActionSheetSubContent
      ref={ref}
      data-surface={state.surface}
      data-edge={edge}
      title={title}
      backLabel={backLabel}
      finalFocus={finalFocus}
      onKeyDown={handleActionSheetKeyDown}
      className={className}
      {...props}
    >
      {children}
    </ActionSheetSubContent>
  )
}

// ---------------------------------------------------------------------------
// Opt-in Action Sheet Composition Helpers
// ---------------------------------------------------------------------------

export type ResponsiveMenubarHeaderProps = ComponentProps<"div">

export function ResponsiveMenubarHeader({
  className,
  ...props
}: ResponsiveMenubarHeaderProps) {
  const { state } = useResponsiveOverlay<ResponsiveMenubarSurface>()

  if (state.surface === "menubar") {
    return null
  }

  if (state.surface === "drawer") {
    return (
      <DrawerHeader
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        className={className}
        {...props}
      />
    )
  }

  return (
    <SheetHeader
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      className={className}
      {...props}
    />
  )
}

export type ResponsiveMenubarTitleProps = DrawerPrimitive.Title.Props

export function ResponsiveMenubarTitle({
  className,
  ...props
}: ResponsiveMenubarTitleProps) {
  const { state } = useResponsiveOverlay<ResponsiveMenubarSurface>()
  const registerTitle = use(ResponsiveMenubarTitleRegistryContext)

  useIsomorphicLayoutEffect(() => {
    if (state.surface === "menubar" || registerTitle === null) {
      return
    }
    return registerTitle()
  }, [registerTitle, state.surface])

  if (state.surface === "menubar") {
    return null
  }

  if (state.surface === "drawer") {
    return (
      <DrawerTitle
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        className={className}
        {...props}
      />
    )
  }

  return (
    <SheetTitle
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      className={className}
      {...(props as DialogPrimitive.Title.Props)}
    />
  )
}

export type ResponsiveMenubarDescriptionProps =
  DrawerPrimitive.Description.Props

export function ResponsiveMenubarDescription({
  className,
  ...props
}: ResponsiveMenubarDescriptionProps) {
  const { state } = useResponsiveOverlay<ResponsiveMenubarSurface>()

  if (state.surface === "menubar") {
    return null
  }

  if (state.surface === "drawer") {
    return (
      <DrawerDescription
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        className={className}
        {...props}
      />
    )
  }

  return (
    <SheetDescription
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      className={className}
      {...(props as DialogPrimitive.Description.Props)}
    />
  )
}

export type ResponsiveMenubarFooterProps = ComponentProps<"div">

export function ResponsiveMenubarFooter({
  className,
  ...props
}: ResponsiveMenubarFooterProps) {
  const { state } = useResponsiveOverlay<ResponsiveMenubarSurface>()

  if (state.surface === "menubar") {
    return null
  }

  if (state.surface === "drawer") {
    return (
      <DrawerFooter
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        className={className}
        {...props}
      />
    )
  }

  return (
    <SheetFooter
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      className={className}
      {...props}
    />
  )
}

export type ResponsiveMenubarCloseProps = Omit<
  DrawerPrimitive.Close.Props,
  "onClick"
> & {
  readonly ref?: Ref<HTMLButtonElement> | undefined
  readonly onClick?:
    ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
}

export function ResponsiveMenubarClose({
  disabled,
  onClick,
  render,
  nativeButton,
  type,
  ref,
  ...props
}: ResponsiveMenubarCloseProps) {
  const { state } = useResponsiveOverlay<ResponsiveMenubarSurface>()

  if (state.surface === "menubar") {
    return null
  }

  if (state.surface === "drawer") {
    return (
      <DrawerClose
        ref={ref}
        disabled={disabled}
        onClick={onClick}
        render={render}
        nativeButton={nativeButton}
        type={type}
        data-surface="drawer"
        data-edge={state.edge ?? "bottom"}
        {...props}
      />
    )
  }

  return (
    <SheetClose
      ref={ref}
      disabled={disabled}
      onClick={onClick}
      render={render}
      nativeButton={nativeButton}
      type={type}
      data-surface="sheet"
      data-edge={state.edge ?? "right"}
      {...(props as DialogPrimitive.Close.Props)}
    />
  )
}
