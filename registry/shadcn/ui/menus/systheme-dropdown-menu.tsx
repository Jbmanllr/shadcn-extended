"use client"

import {
  createContext,
  Fragment,
  use,
  useCallback,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { Menu as MenuPrimitive } from "@base-ui/react/menu"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { cn } from "cn"

import {
  ActionSheetContentIdentityContext,
  ActionSheetDefaultDrawerEdgeContext,
  ActionSheetMenuDisabledContext,
  ActionSheetMenuProvider,
  NativeMenuContentSurface,
  toBooleanModal,
  useActionSheetInlineTriggerRegistry,
  useActionSheetMenu,
  useActionSheetMenuDisabled,
  useOptionalActionSheetMenuStable,
  useOptionalActionSheetSheetSurface,
  warnDroppedMenuPortalProps,
  type ActionSheetChromeCloseProps,
  type ActionSheetChromeDescriptionProps,
  type ActionSheetChromeFooterProps,
  type ActionSheetChromeHeaderProps,
  type ActionSheetChromeTitleProps,
  type ActionSheetInlineTriggerRegistry,
  type ActionSheetItemChangeEventDetails,
  type ActionSheetMenuHandleLike,
  type ActionSheetMenuHandleSurfaceSnapshot,
  type ActionSheetPopupState,
  type ActionSheetSheetSurfaceAdapter,
  type ActionSheetSubChangeEventDetails,
} from "@/components/ui/action-sheet-core"
import {
  ActionSheetDrawerClose,
  ActionSheetDrawerDescription,
  ActionSheetDrawerFooter,
  ActionSheetDrawerHeader,
  ActionSheetDrawerSub,
  ActionSheetDrawerSubContent,
  ActionSheetDrawerSubTrigger,
  ActionSheetDrawerTitle,
  actionSheetDrawerSurface,
} from "@/components/ui/action-sheet-drawer-surface"
import {
  ActionSheetCheckboxItem,
  ActionSheetGroup,
  ActionSheetItem,
  ActionSheetLabel,
  ActionSheetRadioGroup,
  ActionSheetRadioItem,
  ActionSheetSeparator,
  ActionSheetShortcut,
} from "@/components/ui/action-sheet-items"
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
  type DropdownMenuPortal,
} from "@/components/ui/dropdown-menu"
import {
  useAdaptiveOverlay,
  type AdaptiveOverlayChangeEventDetails,
  type AdaptiveOverlayContentPropOverrides,
  type AdaptiveOverlayContentProps,
  type AdaptiveOverlayTriggerPropOverrides,
  type AdaptiveOverlayTriggerProps,
} from "@/hooks/use-adaptive-overlay"
import {
  resolveOverlayChildren,
  type OverlayDrawerOptions,
  type OverlaySheetOptions,
  type OverlayShowCloseButton,
  type OverlaySurfaceFinalFocus,
  type OverlaySurfacePayloadRenderFn,
  type OverlaySurfacePrimitiveActions,
  type SheetSurfaceOptInProps,
} from "@/lib/overlay-surface-contract"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"
import type {
  Breakpoint,
  EdgeDirection,
  ResponsiveModalProp,
} from "@/lib/responsive-engine"
import { subscribeNoop } from "@/lib/runtime-primitives"

export type SysthemeDropdownMenuSurface = "dropdown" | "drawer" | "sheet"

function isDropdownMenuSurface(
  value: string | null | undefined,
): value is SysthemeDropdownMenuSurface {
  return value === "dropdown" || value === "drawer" || value === "sheet"
}

export type SysthemeDropdownMenuChangeEventDetails =
  | MenuPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails
  | AdaptiveOverlayChangeEventDetails

export type SysthemeDropdownMenuActions = OverlaySurfacePrimitiveActions

export type SysthemeDropdownMenuDrawerProps = OverlayDrawerOptions

export type SysthemeDropdownMenuSheetProps = OverlaySheetOptions

export type SysthemeDropdownMenuPopupState = ActionSheetPopupState

export interface SysthemeDropdownMenuTriggerState {
  readonly disabled: boolean
  readonly open: boolean
}

export interface SysthemeDropdownMenuItemState {
  readonly disabled: boolean
}

export interface SysthemeDropdownMenuSelectableItemState {
  readonly checked: boolean
  readonly disabled: boolean
}

export interface SysthemeDropdownMenuSubTriggerState {
  readonly open: boolean
  readonly disabled: boolean
}

export interface SysthemeDropdownMenuSubContentState {
  readonly open: boolean
  readonly nested: boolean
}

/**
 * Anchoring/positioning props applied exclusively on the `"dropdown"`
 * **Native Surface**. **Drawer** and **Sheet** anchoring is configured via
 * `responsive` **Edge Direction**.
 */
export type SysthemeDropdownMenuPositioningProps = Pick<
  MenuPrimitive.Positioner.Props,
  "align" | "alignOffset" | "side" | "sideOffset"
>

/**
 * Hover-open props applied exclusively on the `"dropdown"` **Native Surface**;
 * ignored on `"drawer"` and `"sheet"`.
 */
export type SysthemeDropdownMenuHoverProps = Pick<
  MenuPrimitive.Trigger.Props,
  "openOnHover" | "delay" | "closeDelay"
>

interface DropdownMenuRuntimeContextValue<Payload = unknown> {
  readonly surface: SysthemeDropdownMenuSurface
  readonly edge: EdgeDirection | undefined
  readonly disabled: boolean
  readonly handle: ActionSheetMenuHandleLike<Payload> | undefined
  readonly inlineTriggers: ActionSheetInlineTriggerRegistry<Payload>
  readonly getTriggerProps: <
    TProps extends AdaptiveOverlayTriggerPropOverrides<Payload> = Record<
      string,
      never
    >,
  >(
    overrides?: TProps,
  ) => Omit<TProps, "ref" | "onClick" | "payload"> & AdaptiveOverlayTriggerProps
  readonly getContentProps: <
    TProps extends AdaptiveOverlayContentPropOverrides = Record<string, never>,
  >(
    overrides?: TProps,
  ) => Omit<
    TProps,
    "ref" | "finalFocus" | "data-adaptive-swapped" | "data-non-modal"
  > &
    AdaptiveOverlayContentProps
  readonly onInlineTriggerActivate: (
    id: string,
    payload: Payload | undefined,
  ) => void
  readonly disableSheetPointerDismissal: boolean
}

const DropdownMenuRuntimeContext =
  /*#__PURE__*/ createContext<DropdownMenuRuntimeContextValue | null>(null)

const EMPTY_HANDLE_SURFACE: ActionSheetMenuHandleSurfaceSnapshot =
  /*#__PURE__*/ Object.freeze({
    activeSurface: null,
    activeEdge: null,
  })

function getEmptyHandleSurface(): ActionSheetMenuHandleSurfaceSnapshot {
  return EMPTY_HANDLE_SURFACE
}

interface SysthemeDropdownMenuBaseProps<Payload = unknown> {
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: SysthemeDropdownMenuChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<SysthemeDropdownMenuActions | null> | undefined
  readonly modal?: ResponsiveModalProp<SysthemeDropdownMenuSurface> | undefined
  readonly handle?: ActionSheetMenuHandleLike<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly loopFocus?: boolean | undefined
  /** Applied exclusively on the `"dropdown"` **Native Surface**; ignored on `"drawer"` and `"sheet"`. */
  readonly highlightItemOnHover?: boolean | undefined
  /** Roving orientation applied exclusively on the `"dropdown"` **Native Surface**; adapted `"drawer"` and `"sheet"` menus are always vertical. */
  readonly orientation?: MenuPrimitive.Root.Orientation | undefined
  readonly disabled?: boolean | undefined
  readonly closeParentOnEsc?: boolean | undefined
  /** Highlight callback fired exclusively on the `"dropdown"` **Native Surface**; ignored on `"drawer"` and `"sheet"`. */
  readonly onItemHighlighted?:
    MenuPrimitive.Root.Props["onItemHighlighted"] | undefined
  /** Options applied exclusively when resolved to the `"drawer"` **Surface**. */
  readonly drawerProps?: SysthemeDropdownMenuDrawerProps | undefined
  readonly children?:
    ReactNode | OverlaySurfacePayloadRenderFn<Payload> | undefined
}

export type SysthemeDropdownMenuProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> = SysthemeDropdownMenuBaseProps<Payload> &
  SheetSurfaceOptInProps<
    "dropdown",
    ActionSheetSheetSurfaceAdapter,
    SysthemeDropdownMenuSheetProps,
    TBreakpoint
  >

export function SysthemeDropdownMenu<
  Payload = unknown,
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
  handle,
  triggerId,
  defaultTriggerId,
  loopFocus,
  highlightItemOnHover,
  orientation,
  disabled = false,
  closeParentOnEsc,
  onItemHighlighted,
  drawerProps,
  sheetProps,
  children,
}: SysthemeDropdownMenuProps<Payload, TBreakpoint>) {
  const inheritedDrawerEdge = use(ActionSheetDefaultDrawerEdgeContext)
  const contentIdentity = use(ActionSheetContentIdentityContext)
  const inlineTriggers = useActionSheetInlineTriggerRegistry<Payload>()
  const [inlineActiveState, setInlineActiveState] = useState<{
    readonly triggerId: string | null
    readonly payload: Payload | undefined
  }>(() => ({
    triggerId: defaultTriggerId ?? null,
    payload: undefined,
  }))

  const overlay = useAdaptiveOverlay<"dropdown", Payload, TBreakpoint>({
    responsive,
    nativeSurface: "dropdown",
    defaultDrawerEdge: inheritedDrawerEdge,
    allowSheet: sheetSurface !== undefined,
    open,
    defaultOpen,
    onOpenChange: (nextOpen, details) => {
      if (handle === undefined && nextOpen && details.trigger !== undefined) {
        const matched = inlineTriggers.findByElement(details.trigger)
        if (matched !== undefined) {
          setInlineActiveState({
            triggerId: matched.id,
            payload: matched.payload,
          })
        }
      }
      onOpenChange?.(nextOpen, details)
    },
    onOpenChangeComplete,
    disabled,
    modal,
    defaultModal: true,
    handle,
    triggerId,
    defaultTriggerId,
    componentName: contentIdentity?.componentName ?? "SysthemeDropdownMenu",
  })

  useImperativeHandle(
    actionsRef,
    () => ({
      close: () => {
        overlay.actionsRef.current.close()
      },
      unmount: () => {
        overlay.actionsRef.current.unmount()
      },
    }),
    [overlay.actionsRef],
  )

  const activeSurface: SysthemeDropdownMenuSurface =
    overlay.surface === "sheet" && sheetSurface !== undefined
      ? "sheet"
      : overlay.surface === "dropdown"
        ? "dropdown"
        : "drawer"
  const activeEdge = activeSurface === "dropdown" ? undefined : overlay.edge
  const activePayload =
    handle !== undefined ? overlay.payload : inlineActiveState.payload
  const activeTriggerId =
    triggerId !== undefined
      ? triggerId
      : handle !== undefined
        ? overlay.activeTriggerId
        : inlineActiveState.triggerId

  const activeTriggerIdRef = useRef(activeTriggerId)
  useIsomorphicLayoutEffect(() => {
    activeTriggerIdRef.current = activeTriggerId
  }, [activeTriggerId])

  const getTriggerElement = useCallback((): HTMLElement | null => {
    const currentId = activeTriggerIdRef.current
    if (handle !== undefined && currentId !== null) {
      const fromHandle = handle.getTrigger(currentId)?.element ?? null
      if (fromHandle !== null && fromHandle.isConnected) {
        return fromHandle
      }
    }
    if (currentId !== null) {
      const fromInline = inlineTriggers.getById(currentId)?.element ?? null
      if (fromInline !== null && fromInline.isConnected) {
        return fromInline
      }
    }
    if (
      overlay.triggerRef.current !== null &&
      overlay.triggerRef.current.isConnected
    ) {
      return overlay.triggerRef.current
    }
    return inlineTriggers.getFirstConnectedElement()
  }, [handle, inlineTriggers, overlay.triggerRef])

  const resolveFinalFocus = useCallback(
    (userFinalFocus?: OverlaySurfaceFinalFocus): OverlaySurfaceFinalFocus =>
      overlay.getContentProps({ finalFocus: userFinalFocus }).finalFocus,
    [overlay],
  )

  const setOpenGuarded = useCallback(
    (nextOpen: boolean): boolean => {
      if (disabled && nextOpen) {
        return false
      }
      overlay.setOpen(nextOpen)
      return true
    },
    [disabled, overlay],
  )

  const closeAll = useCallback((): boolean => {
    overlay.close()
    return true
  }, [overlay])

  const onInlineTriggerActivate = useCallback(
    (id: string, payload: Payload | undefined) => {
      setInlineActiveState({ triggerId: id, payload })
    },
    [],
  )

  const rootProps = overlay.getRootProps()
  const renderedChildren = resolveOverlayChildren(children, activePayload)

  const menuHandle =
    handle !== undefined && activeSurface === "dropdown"
      ? handle.getPrimitiveHandle("dropdown", () =>
          MenuPrimitive.createHandle<Payload>(),
        )
      : undefined
  const drawerHandle =
    handle !== undefined && activeSurface === "drawer"
      ? handle.getPrimitiveHandle("drawer", () =>
          DrawerPrimitive.createHandle<Payload>(),
        )
      : undefined

  const runtimeValue = useMemo<DropdownMenuRuntimeContextValue>(
    () => ({
      surface: activeSurface,
      edge: activeEdge,
      disabled,
      handle: handle as ActionSheetMenuHandleLike | undefined,
      inlineTriggers: inlineTriggers as ActionSheetInlineTriggerRegistry,
      getTriggerProps:
        overlay.getTriggerProps as DropdownMenuRuntimeContextValue["getTriggerProps"],
      getContentProps: overlay.getContentProps,
      onInlineTriggerActivate:
        onInlineTriggerActivate as DropdownMenuRuntimeContextValue["onInlineTriggerActivate"],
      disableSheetPointerDismissal: Boolean(
        sheetProps?.disablePointerDismissal,
      ),
    }),
    [
      activeEdge,
      activeSurface,
      disabled,
      handle,
      inlineTriggers,
      onInlineTriggerActivate,
      overlay.getContentProps,
      overlay.getTriggerProps,
      sheetProps?.disablePointerDismissal,
    ],
  )

  let surfaceTree: ReactNode
  if (activeSurface === "dropdown") {
    surfaceTree = (
      <DropdownMenu
        open={rootProps.open}
        modal={toBooleanModal(rootProps.modal)}
        onOpenChange={
          rootProps.onOpenChange as MenuPrimitive.Root.Props["onOpenChange"]
        }
        onOpenChangeComplete={rootProps.onOpenChangeComplete}
        actionsRef={rootProps.actionsRef}
        handle={menuHandle}
        triggerId={activeTriggerId}
        defaultTriggerId={defaultTriggerId}
        loopFocus={loopFocus}
        highlightItemOnHover={highlightItemOnHover}
        orientation={orientation}
        disabled={disabled}
        closeParentOnEsc={closeParentOnEsc}
        onItemHighlighted={onItemHighlighted}
      >
        {renderedChildren}
      </DropdownMenu>
    )
  } else if (activeSurface === "sheet" && sheetSurface !== undefined) {
    const SheetRoot = sheetSurface.Root
    surfaceTree = (
      <SheetRoot
        open={rootProps.open}
        edge={activeEdge}
        modal={rootProps.modal}
        disabled={disabled}
        isOpenControlled={open !== undefined}
        sheetProps={sheetProps}
        onOpenChange={rootProps.onOpenChange}
        onOpenChangeComplete={rootProps.onOpenChangeComplete}
        actionsRef={rootProps.actionsRef}
        triggerId={activeTriggerId}
        defaultTriggerId={defaultTriggerId}
      >
        {renderedChildren}
      </SheetRoot>
    )
  } else {
    const DrawerRoot = actionSheetDrawerSurface.Root
    surfaceTree = (
      <DrawerRoot
        open={rootProps.open}
        edge={activeEdge}
        modal={rootProps.modal}
        swipeDirection={overlay.drawerSwipeDirection}
        disabled={disabled}
        isOpenControlled={open !== undefined}
        drawerProps={drawerProps}
        onOpenChange={rootProps.onOpenChange}
        onOpenChangeComplete={rootProps.onOpenChangeComplete}
        actionsRef={rootProps.actionsRef}
        handle={drawerHandle}
        triggerId={activeTriggerId}
        defaultTriggerId={defaultTriggerId}
      >
        {renderedChildren}
      </DrawerRoot>
    )
  }

  return (
    <DropdownMenuRuntimeContext value={runtimeValue}>
      <ActionSheetMenuProvider
        surface={activeSurface}
        edge={activeEdge}
        open={rootProps.open}
        modal={rootProps.modal}
        isOpenControlled={open !== undefined}
        loopFocus={loopFocus}
        closeParentOnEsc={closeParentOnEsc}
        disabled={disabled}
        setOpen={setOpenGuarded}
        closeAll={closeAll}
        resolveFinalFocus={resolveFinalFocus}
        getTriggerElement={getTriggerElement}
        sheetSurface={sheetSurface ?? null}
      >
        {surfaceTree}
      </ActionSheetMenuProvider>
    </DropdownMenuRuntimeContext>
  )
}

export interface SysthemeDropdownMenuTriggerProps<Payload = unknown>
  extends
    Omit<
      MenuPrimitive.Trigger.Props<Payload>,
      "handle" | "className" | "style" | "render" | "ref"
    >,
    SysthemeDropdownMenuHoverProps {
  readonly handle?: ActionSheetMenuHandleLike<Payload> | undefined
  readonly sheetSurface?: ActionSheetSheetSurfaceAdapter | undefined
  readonly ref?: Ref<HTMLButtonElement> | undefined
  readonly className?:
    | string
    | ((state: SysthemeDropdownMenuTriggerState) => string | undefined)
    | undefined
  readonly style?:
    | CSSProperties
    | ((state: SysthemeDropdownMenuTriggerState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, SysthemeDropdownMenuTriggerState>
    | undefined
}

export function SysthemeDropdownMenuTrigger<Payload = unknown>({
  handle: handleProp,
  sheetSurface: sheetSurfaceProp,
  id: idProp,
  payload,
  disabled: disabledProp,
  openOnHover,
  delay,
  closeDelay,
  onClick,
  ref,
  ...props
}: SysthemeDropdownMenuTriggerProps<Payload>) {
  const generatedId = useId()
  const effectiveId = idProp ?? generatedId
  const isDetached = handleProp !== undefined
  const runtime = use(DropdownMenuRuntimeContext)
  const contextSheetSurface = useOptionalActionSheetSheetSurface()
  const parentDisabled = useActionSheetMenuDisabled()

  const handleSurfaceSnapshot = useSyncExternalStore(
    handleProp !== undefined ? handleProp.subscribeSurface : subscribeNoop,
    handleProp !== undefined
      ? handleProp.getSurfaceSnapshot
      : getEmptyHandleSurface,
    handleProp !== undefined
      ? handleProp.getServerSurfaceSnapshot
      : getEmptyHandleSurface,
  )

  if (!isDetached && runtime === null) {
    throw new Error(
      "SysthemeDropdownMenuTrigger must be used within SysthemeDropdownMenu or provided with a handle.",
    )
  }

  const activeSurface: SysthemeDropdownMenuSurface = isDetached
    ? isDropdownMenuSurface(handleSurfaceSnapshot.activeSurface)
      ? handleSurfaceSnapshot.activeSurface
      : "dropdown"
    : runtime!.surface
  const activeEdge: EdgeDirection | undefined = isDetached
    ? (handleSurfaceSnapshot.activeEdge ?? undefined)
    : runtime!.edge

  const isFocusableAriaDisabled =
    disabledProp === undefined &&
    (props["aria-disabled"] === true || props["aria-disabled"] === "true")
  const effectiveDisabled = isFocusableAriaDisabled
    ? false
    : Boolean(disabledProp || (!isDetached && parentDisabled))

  const registerTriggerElement = useCallback(
    (node: HTMLButtonElement | null) => {
      if (handleProp !== undefined) {
        return handleProp.registerTrigger(effectiveId, {
          element: node,
          payload,
        })
      }
      if (runtime !== null) {
        return runtime.inlineTriggers.register(effectiveId, {
          element: node,
          payload,
        })
      }
      return undefined
    },
    [effectiveId, handleProp, payload, runtime],
  )

  const overlayTriggerProps =
    !isDetached && runtime !== null
      ? runtime.getTriggerProps({
          id: effectiveId,
          payload,
          onClick: onClick as
            ((event: React.MouseEvent<HTMLElement>) => void) | undefined,
        })
      : undefined

  const mergedRef = useMergedRefs<HTMLButtonElement>(
    registerTriggerElement,
    overlayTriggerProps?.ref as Ref<HTMLButtonElement> | undefined,
    ref,
  )

  const handleClick = useCallback(
    (event: Parameters<NonNullable<typeof onClick>>[0]) => {
      if (overlayTriggerProps !== undefined) {
        overlayTriggerProps.onClick(
          event as unknown as React.MouseEvent<HTMLElement>,
        )
      } else {
        onClick?.(event)
      }
      if (!event.defaultPrevented && !isDetached && runtime !== null) {
        runtime.onInlineTriggerActivate(effectiveId, payload)
      }
    },
    [effectiveId, isDetached, onClick, overlayTriggerProps, payload, runtime],
  )

  if (activeSurface === "dropdown") {
    const menuHandle =
      handleProp !== undefined
        ? handleProp.getPrimitiveHandle("dropdown", () =>
            MenuPrimitive.createHandle<Payload>(),
          )
        : undefined

    return (
      <DropdownMenuTrigger
        ref={mergedRef}
        id={effectiveId}
        handle={menuHandle}
        payload={payload}
        disabled={effectiveDisabled}
        openOnHover={openOnHover}
        delay={delay}
        closeDelay={closeDelay}
        onClick={handleClick}
        data-surface="dropdown"
        {...props}
      />
    )
  }

  const effectiveSheetSurface =
    sheetSurfaceProp ?? (!isDetached ? contextSheetSurface : null)

  if (activeSurface === "sheet" && effectiveSheetSurface !== null) {
    const SheetTriggerPart = effectiveSheetSurface.Trigger
    return (
      <SheetTriggerPart
        edge={activeEdge}
        ref={mergedRef}
        id={effectiveId}
        payload={payload}
        disabled={effectiveDisabled}
        onClick={handleClick as ComponentProps<"button">["onClick"]}
        {...(props as Omit<
          ComponentProps<typeof SheetTriggerPart>,
          "edge" | "ref" | "id" | "payload" | "disabled" | "onClick"
        >)}
      />
    )
  }

  const drawerHandle =
    handleProp !== undefined
      ? handleProp.getPrimitiveHandle("drawer", () =>
          DrawerPrimitive.createHandle<Payload>(),
        )
      : undefined
  const DrawerTriggerPart = actionSheetDrawerSurface.Trigger

  return (
    <DrawerTriggerPart
      edge={activeEdge}
      ref={mergedRef}
      id={effectiveId}
      handle={drawerHandle}
      payload={payload}
      disabled={effectiveDisabled}
      onClick={handleClick as ComponentProps<"button">["onClick"]}
      {...(props as Omit<
        ComponentProps<typeof DrawerTriggerPart>,
        "edge" | "ref" | "id" | "handle" | "payload" | "disabled" | "onClick"
      >)}
    />
  )
}

export interface SysthemeDropdownMenuContentProps
  extends
    Omit<ComponentProps<"div">, "className" | "style" | "ref">,
    SysthemeDropdownMenuPositioningProps {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly showCloseButton?:
    OverlayShowCloseButton<"drawer" | "sheet"> | undefined
  readonly closeIcon?: ReactNode | undefined
  readonly defaultAriaLabel?: string | undefined
  readonly initialFocus?: DrawerPrimitive.Popup.Props["initialFocus"]
  readonly finalFocus?: OverlaySurfaceFinalFocus
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: SysthemeDropdownMenuPopupState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, SysthemeDropdownMenuPopupState>
    | undefined
}

export function SysthemeDropdownMenuContent({
  align = "start",
  alignOffset = 0,
  side = "bottom",
  sideOffset = 4,
  showCloseButton,
  closeIcon,
  defaultAriaLabel,
  initialFocus,
  finalFocus,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  style,
  render,
  ref,
  children,
  ...props
}: SysthemeDropdownMenuContentProps) {
  const menuContext = useActionSheetMenu<SysthemeDropdownMenuSurface>()
  const runtime = use(DropdownMenuRuntimeContext)
  const sheetSurface = useOptionalActionSheetSheetSurface()
  const contentIdentity = use(ActionSheetContentIdentityContext)
  const surface = menuContext.state.surface
  const resolvedComponentName =
    contentIdentity?.componentName ?? "SysthemeDropdownMenu"
  const resolvedInnerDataSlot =
    contentIdentity?.innerDataSlot ?? "systheme-dropdown-menu-inner"
  const resolvedBodyDataSlot =
    contentIdentity?.bodyDataSlot ?? "systheme-dropdown-menu-body"

  const overlayContentProps =
    runtime !== null ? runtime.getContentProps({ finalFocus }) : undefined
  const mergedContentRef = useMergedRefs<HTMLDivElement>(
    overlayContentProps?.ref as Ref<HTMLDivElement> | undefined,
    ref,
  )

  if (surface === "dropdown") {
    const dropdownAriaProps = {
      ...(ariaLabel !== undefined ? { "aria-label": ariaLabel } : {}),
      ...(ariaLabelledBy !== undefined
        ? { "aria-labelledby": ariaLabelledBy }
        : {}),
    }

    return (
      <NativeMenuContentSurface
        as={DropdownMenuContent}
        ref={mergedContentRef}
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        finalFocus={
          overlayContentProps !== undefined
            ? overlayContentProps.finalFocus
            : menuContext.meta.resolveFinalFocus(finalFocus)
        }
        data-surface="dropdown"
        data-adaptive-swapped={overlayContentProps?.["data-adaptive-swapped"]}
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

  const adaptedFinalFocus =
    overlayContentProps !== undefined
      ? overlayContentProps.finalFocus
      : menuContext.meta.resolveFinalFocus(finalFocus)

  if (surface === "sheet" && sheetSurface !== null) {
    const SheetContentPart = sheetSurface.Content
    return (
      <SheetContentPart
        ref={mergedContentRef}
        edge={menuContext.state.edge}
        open={menuContext.state.open}
        modal={menuContext.state.modal}
        showCloseButton={showCloseButton}
        closeIcon={closeIcon}
        defaultAriaLabel={defaultAriaLabel}
        componentName={resolvedComponentName}
        innerDataSlot={resolvedInnerDataSlot}
        bodyDataSlot={resolvedBodyDataSlot}
        initialFocus={initialFocus}
        finalFocus={adaptedFinalFocus}
        data-adaptive-swapped={overlayContentProps?.["data-adaptive-swapped"]}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        className={className}
        style={style}
        render={render}
        disablePointerDismissal={runtime?.disableSheetPointerDismissal}
        outsideDismissHandle={runtime?.handle}
        getDismissTriggerElement={menuContext.meta.getTriggerElement}
        {...props}
      >
        {children}
      </SheetContentPart>
    )
  }

  const DrawerContentPart = actionSheetDrawerSurface.Content
  return (
    <DrawerContentPart
      ref={mergedContentRef}
      edge={menuContext.state.edge}
      open={menuContext.state.open}
      modal={menuContext.state.modal}
      showCloseButton={showCloseButton}
      closeIcon={closeIcon}
      defaultAriaLabel={defaultAriaLabel}
      componentName="SysthemeDropdownMenu"
      innerDataSlot="systheme-dropdown-menu-inner"
      bodyDataSlot="systheme-dropdown-menu-body"
      initialFocus={initialFocus}
      finalFocus={adaptedFinalFocus}
      data-adaptive-swapped={overlayContentProps?.["data-adaptive-swapped"]}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      className={className}
      style={style}
      render={render}
      {...props}
    >
      {children}
    </DrawerContentPart>
  )
}

// ---------------------------------------------------------------------------
// Direct tree-shakeable menu sub-parts (0 B on flat menus)
// ---------------------------------------------------------------------------

function useIsNativeDropdown(): boolean {
  return (
    useActionSheetMenu<SysthemeDropdownMenuSurface>().state.surface ===
    "dropdown"
  )
}

export type SysthemeDropdownMenuPortalProps = ComponentProps<
  typeof DropdownMenuPortal
>

export function SysthemeDropdownMenuPortal({
  container,
  keepMounted,
  children,
}: SysthemeDropdownMenuPortalProps) {
  const isNative = useIsNativeDropdown()
  warnDroppedMenuPortalProps(
    "SysthemeDropdownMenuPortal",
    isNative,
    "dropdown",
    container,
    keepMounted,
  )
  return <Fragment>{children}</Fragment>
}

export type SysthemeDropdownMenuGroupProps = Omit<
  ComponentProps<typeof DropdownMenuGroup>,
  "className"
> & {
  readonly className?: string | undefined
}

export function SysthemeDropdownMenuGroup({
  className,
  ...props
}: SysthemeDropdownMenuGroupProps) {
  if (useIsNativeDropdown()) {
    return (
      <DropdownMenuGroup
        data-surface="dropdown"
        className={className}
        {...props}
      />
    )
  }
  return (
    <ActionSheetGroup
      className={className}
      {...(props as ComponentProps<typeof ActionSheetGroup>)}
    />
  )
}

export type SysthemeDropdownMenuLabelProps = Omit<
  ComponentProps<typeof DropdownMenuLabel>,
  "className"
> & {
  readonly className?: string | undefined
}

export function SysthemeDropdownMenuLabel({
  className,
  ...props
}: SysthemeDropdownMenuLabelProps) {
  if (useIsNativeDropdown()) {
    return (
      <DropdownMenuLabel
        data-surface="dropdown"
        className={className}
        {...props}
      />
    )
  }
  return (
    <ActionSheetLabel
      className={className}
      {...(props as ComponentProps<typeof ActionSheetLabel>)}
    />
  )
}

export type SysthemeDropdownMenuItemProps = Omit<
  ComponentProps<typeof DropdownMenuItem>,
  "className" | "render" | "style"
> & {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: SysthemeDropdownMenuItemState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, SysthemeDropdownMenuItemState>
    | undefined
}

export function SysthemeDropdownMenuItem({
  disabled,
  variant = "default",
  label,
  className,
  ...props
}: SysthemeDropdownMenuItemProps) {
  const isNative = useIsNativeDropdown()
  const parentDisabled = useActionSheetMenuDisabled()
  const effectiveDisabled = parentDisabled ? true : disabled

  if (isNative) {
    return (
      <DropdownMenuItem
        data-surface="dropdown"
        disabled={effectiveDisabled}
        variant={variant}
        label={label}
        className={cn("any-pointer-coarse:min-h-11", className)}
        {...(props as Omit<
          ComponentProps<typeof DropdownMenuItem>,
          "disabled" | "variant" | "label" | "className"
        >)}
      />
    )
  }

  return (
    <ActionSheetItem
      disabled={effectiveDisabled}
      variant={variant}
      data-label={
        (props as Record<string, unknown>)["data-label"] !== undefined
          ? ((props as Record<string, unknown>)["data-label"] as string)
          : label
      }
      className={className}
      {...(props as Omit<
        ComponentProps<typeof ActionSheetItem>,
        "disabled" | "variant" | "className"
      >)}
    />
  )
}

export type SysthemeDropdownMenuCheckboxItemProps = Omit<
  ComponentProps<typeof DropdownMenuCheckboxItem>,
  "className" | "render" | "style" | "onCheckedChange"
> & {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((
        state: SysthemeDropdownMenuSelectableItemState,
      ) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, SysthemeDropdownMenuSelectableItemState>
    | undefined
  readonly onCheckedChange?:
    | ((
        checked: boolean,
        eventDetails:
          | MenuPrimitive.CheckboxItem.ChangeEventDetails
          | ActionSheetItemChangeEventDetails,
      ) => void)
    | undefined
}

export function SysthemeDropdownMenuCheckboxItem({
  disabled,
  label,
  className,
  onCheckedChange,
  ...props
}: SysthemeDropdownMenuCheckboxItemProps) {
  const isNative = useIsNativeDropdown()
  const parentDisabled = useActionSheetMenuDisabled()
  const effectiveDisabled = parentDisabled ? true : disabled

  if (isNative) {
    return (
      <DropdownMenuCheckboxItem
        data-surface="dropdown"
        disabled={effectiveDisabled}
        label={label}
        onCheckedChange={
          onCheckedChange as ComponentProps<
            typeof DropdownMenuCheckboxItem
          >["onCheckedChange"]
        }
        className={cn("any-pointer-coarse:min-h-11", className)}
        {...(props as Omit<
          ComponentProps<typeof DropdownMenuCheckboxItem>,
          "disabled" | "label" | "className" | "onCheckedChange"
        >)}
      />
    )
  }

  return (
    <ActionSheetCheckboxItem
      disabled={effectiveDisabled}
      data-label={
        (props as Record<string, unknown>)["data-label"] !== undefined
          ? ((props as Record<string, unknown>)["data-label"] as string)
          : label
      }
      onCheckedChange={onCheckedChange}
      className={className}
      {...(props as Omit<
        ComponentProps<typeof ActionSheetCheckboxItem>,
        "disabled" | "className" | "onCheckedChange"
      >)}
    />
  )
}

type DropdownRadioGroupValue = Parameters<
  NonNullable<ComponentProps<typeof DropdownMenuRadioGroup>["onValueChange"]>
>[0]

export type SysthemeDropdownMenuRadioGroupProps = Omit<
  ComponentProps<typeof DropdownMenuRadioGroup>,
  "className" | "onValueChange"
> & {
  readonly className?: string | undefined
  readonly onValueChange?:
    | ((
        value: DropdownRadioGroupValue,
        eventDetails:
          | MenuPrimitive.RadioGroup.ChangeEventDetails
          | ActionSheetItemChangeEventDetails,
      ) => void)
    | undefined
}

export function SysthemeDropdownMenuRadioGroup({
  disabled,
  className,
  onValueChange,
  ...props
}: SysthemeDropdownMenuRadioGroupProps) {
  const isNative = useIsNativeDropdown()
  const parentDisabled = useActionSheetMenuDisabled()
  const effectiveDisabled = parentDisabled ? true : disabled

  if (isNative) {
    return (
      <DropdownMenuRadioGroup
        data-surface="dropdown"
        disabled={effectiveDisabled}
        onValueChange={
          onValueChange as ComponentProps<
            typeof DropdownMenuRadioGroup
          >["onValueChange"]
        }
        className={className}
        {...props}
      />
    )
  }

  return (
    <ActionSheetRadioGroup
      disabled={effectiveDisabled}
      onValueChange={onValueChange}
      className={className}
      {...(props as Omit<
        ComponentProps<typeof ActionSheetRadioGroup>,
        "disabled" | "className" | "onValueChange"
      >)}
    />
  )
}

export type SysthemeDropdownMenuRadioItemProps = Omit<
  ComponentProps<typeof DropdownMenuRadioItem>,
  "className" | "render" | "style"
> & {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((
        state: SysthemeDropdownMenuSelectableItemState,
      ) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, SysthemeDropdownMenuSelectableItemState>
    | undefined
}

export function SysthemeDropdownMenuRadioItem({
  disabled,
  label,
  className,
  ...props
}: SysthemeDropdownMenuRadioItemProps) {
  const isNative = useIsNativeDropdown()
  const parentDisabled = useActionSheetMenuDisabled()
  const effectiveDisabled = parentDisabled ? true : disabled

  if (isNative) {
    return (
      <DropdownMenuRadioItem
        data-surface="dropdown"
        disabled={effectiveDisabled}
        label={label}
        className={cn("any-pointer-coarse:min-h-11", className)}
        {...(props as Omit<
          ComponentProps<typeof DropdownMenuRadioItem>,
          "disabled" | "label" | "className"
        >)}
      />
    )
  }

  return (
    <ActionSheetRadioItem
      disabled={effectiveDisabled}
      data-label={
        (props as Record<string, unknown>)["data-label"] !== undefined
          ? ((props as Record<string, unknown>)["data-label"] as string)
          : label
      }
      className={className}
      {...(props as Omit<
        ComponentProps<typeof ActionSheetRadioItem>,
        "disabled" | "className"
      >)}
    />
  )
}

export type SysthemeDropdownMenuSeparatorProps = Omit<
  ComponentProps<typeof DropdownMenuSeparator>,
  "className"
> & {
  readonly className?: string | undefined
}

export function SysthemeDropdownMenuSeparator({
  className,
  ...props
}: SysthemeDropdownMenuSeparatorProps) {
  if (useIsNativeDropdown()) {
    return (
      <DropdownMenuSeparator
        data-surface="dropdown"
        className={className}
        {...props}
      />
    )
  }
  return <ActionSheetSeparator className={className} {...props} />
}

export type SysthemeDropdownMenuShortcutProps = Omit<
  ComponentProps<typeof DropdownMenuShortcut>,
  "className"
> & {
  readonly className?: string | undefined
}

export function SysthemeDropdownMenuShortcut({
  className,
  ...props
}: SysthemeDropdownMenuShortcutProps) {
  if (useIsNativeDropdown()) {
    return (
      <DropdownMenuShortcut
        data-surface="dropdown"
        className={cn("[@media(any-hover:none)]:hidden", className)}
        {...props}
      />
    )
  }
  return <ActionSheetShortcut className={className} {...props} />
}

export type SysthemeDropdownMenuSubProps = Omit<
  ComponentProps<typeof DropdownMenuSub>,
  "onOpenChange"
> & {
  readonly id?: string | undefined
  readonly title?: ReactNode | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails:
          | MenuPrimitive.SubmenuRoot.ChangeEventDetails
          | ActionSheetSubChangeEventDetails,
      ) => void)
    | undefined
}

export function SysthemeDropdownMenuSub({
  id,
  title,
  open,
  defaultOpen,
  disabled,
  loopFocus,
  closeParentOnEsc,
  onOpenChange,
  onOpenChangeComplete,
  actionsRef,
  children,
  ...props
}: SysthemeDropdownMenuSubProps) {
  const isNative = useIsNativeDropdown()
  const menuContext = useOptionalActionSheetMenuStable()
  const sheetSurface = useOptionalActionSheetSheetSurface()
  const parentDisabled = useActionSheetMenuDisabled()
  const effectiveDisabled = parentDisabled || Boolean(disabled)
  const effectiveLoopFocus = loopFocus ?? menuContext?.state.loopFocus
  const effectiveCloseParentOnEsc =
    closeParentOnEsc ?? menuContext?.state.closeParentOnEsc

  const wrappedChildren = (
    <ActionSheetMenuDisabledContext value={effectiveDisabled}>
      {children}
    </ActionSheetMenuDisabledContext>
  )

  if (isNative) {
    return (
      <DropdownMenuSub
        open={open}
        defaultOpen={defaultOpen}
        disabled={effectiveDisabled}
        loopFocus={effectiveLoopFocus}
        closeParentOnEsc={effectiveCloseParentOnEsc}
        onOpenChange={
          onOpenChange as ComponentProps<typeof DropdownMenuSub>["onOpenChange"]
        }
        onOpenChangeComplete={onOpenChangeComplete}
        actionsRef={actionsRef}
        {...props}
      >
        {wrappedChildren}
      </DropdownMenuSub>
    )
  }

  const subProps = {
    id,
    title,
    open,
    defaultOpen,
    disabled: effectiveDisabled,
    loopFocus: effectiveLoopFocus,
    closeParentOnEsc: effectiveCloseParentOnEsc,
    onOpenChange,
    onOpenChangeComplete,
    actionsRef,
    children: wrappedChildren,
  }

  if (menuContext?.state.surface === "sheet" && sheetSurface !== null) {
    const SheetSub = sheetSurface.Sub
    return <SheetSub {...subProps} />
  }

  return <ActionSheetDrawerSub {...subProps} />
}

export type SysthemeDropdownMenuSubTriggerProps = Omit<
  ComponentProps<typeof DropdownMenuSubTrigger>,
  "className" | "render" | "style"
> & {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((
        state: SysthemeDropdownMenuSubTriggerState,
      ) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, SysthemeDropdownMenuSubTriggerState>
    | undefined
}

export function SysthemeDropdownMenuSubTrigger({
  disabled,
  label,
  openOnHover,
  delay,
  closeDelay,
  className,
  ...props
}: SysthemeDropdownMenuSubTriggerProps) {
  const isNative = useIsNativeDropdown()
  const menuContext = useOptionalActionSheetMenuStable()
  const sheetSurface = useOptionalActionSheetSheetSurface()
  const parentDisabled = useActionSheetMenuDisabled()
  const effectiveDisabled = parentDisabled ? true : disabled

  if (isNative) {
    return (
      <DropdownMenuSubTrigger
        data-surface="dropdown"
        disabled={effectiveDisabled}
        label={label}
        openOnHover={openOnHover}
        delay={delay}
        closeDelay={closeDelay}
        className={cn("any-pointer-coarse:min-h-11", className)}
        {...(props as Omit<
          ComponentProps<typeof DropdownMenuSubTrigger>,
          | "disabled"
          | "label"
          | "openOnHover"
          | "delay"
          | "closeDelay"
          | "className"
        >)}
      />
    )
  }

  const adaptedTriggerProps = {
    disabled: effectiveDisabled,
    "data-label":
      (props as Record<string, unknown>)["data-label"] !== undefined
        ? ((props as Record<string, unknown>)["data-label"] as string)
        : label,
    className,
    ...(props as Omit<
      ComponentProps<typeof ActionSheetDrawerSubTrigger>,
      "disabled" | "className"
    >),
  }

  if (menuContext?.state.surface === "sheet" && sheetSurface !== null) {
    const SheetSubTrigger = sheetSurface.SubTrigger
    return <SheetSubTrigger {...adaptedTriggerProps} />
  }

  return <ActionSheetDrawerSubTrigger {...adaptedTriggerProps} />
}

export type SysthemeDropdownMenuSubContentProps = Omit<
  ComponentProps<typeof DropdownMenuSubContent>,
  "className" | "render" | "style" | "title"
> & {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((
        state: SysthemeDropdownMenuSubContentState,
      ) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, SysthemeDropdownMenuSubContentState>
    | undefined
  readonly title?: ReactNode | undefined
  readonly backLabel?: string | undefined
  readonly loopFocus?: boolean | undefined
}

export function SysthemeDropdownMenuSubContent({
  align = "start",
  alignOffset = -3,
  side = "inline-end",
  sideOffset = 0,
  title,
  backLabel,
  loopFocus,
  className,
  ...props
}: SysthemeDropdownMenuSubContentProps) {
  const isNative = useIsNativeDropdown()
  const menuContext = useOptionalActionSheetMenuStable()
  const sheetSurface = useOptionalActionSheetSheetSurface()

  if (isNative) {
    return (
      <DropdownMenuSubContent
        data-surface="dropdown"
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        className={cn(
          "motion-reduce:animate-none motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none motion-reduce:transition-none motion-reduce:duration-0",
          className,
        )}
        {...(props as Omit<
          ComponentProps<typeof DropdownMenuSubContent>,
          "align" | "alignOffset" | "side" | "sideOffset" | "className"
        >)}
      />
    )
  }

  const adaptedSubContentProps = {
    title,
    backLabel,
    loopFocus,
    className,
    ...(props as Omit<
      ComponentProps<typeof ActionSheetDrawerSubContent>,
      "title" | "backLabel" | "loopFocus" | "className"
    >),
  }

  if (menuContext?.state.surface === "sheet" && sheetSurface !== null) {
    const SheetSubContent = sheetSurface.SubContent
    return <SheetSubContent {...adaptedSubContentProps} />
  }

  return <ActionSheetDrawerSubContent {...adaptedSubContentProps} />
}

export type SysthemeDropdownMenuHeaderProps = Omit<
  ActionSheetChromeHeaderProps,
  "edge"
>

export function SysthemeDropdownMenuHeader(
  props: SysthemeDropdownMenuHeaderProps,
) {
  const menuContext = useActionSheetMenu<SysthemeDropdownMenuSurface>()
  const sheetSurface = useOptionalActionSheetSheetSurface()
  if (menuContext.state.surface === "dropdown") {
    return null
  }
  if (menuContext.state.surface === "sheet" && sheetSurface !== null) {
    const SheetHeaderPart = sheetSurface.Header
    return <SheetHeaderPart {...props} />
  }
  return <ActionSheetDrawerHeader {...props} />
}

export type SysthemeDropdownMenuTitleProps = Omit<
  ActionSheetChromeTitleProps,
  "edge"
>

export function SysthemeDropdownMenuTitle(
  props: SysthemeDropdownMenuTitleProps,
) {
  const menuContext = useActionSheetMenu<SysthemeDropdownMenuSurface>()
  const sheetSurface = useOptionalActionSheetSheetSurface()
  if (menuContext.state.surface === "dropdown") {
    return null
  }
  if (menuContext.state.surface === "sheet" && sheetSurface !== null) {
    const SheetTitlePart = sheetSurface.Title
    return <SheetTitlePart {...props} />
  }
  return <ActionSheetDrawerTitle {...props} />
}

export type SysthemeDropdownMenuDescriptionProps = Omit<
  ActionSheetChromeDescriptionProps,
  "edge"
>

export function SysthemeDropdownMenuDescription(
  props: SysthemeDropdownMenuDescriptionProps,
) {
  const menuContext = useActionSheetMenu<SysthemeDropdownMenuSurface>()
  const sheetSurface = useOptionalActionSheetSheetSurface()
  if (menuContext.state.surface === "dropdown") {
    return null
  }
  if (menuContext.state.surface === "sheet" && sheetSurface !== null) {
    const SheetDescriptionPart = sheetSurface.Description
    return <SheetDescriptionPart {...props} />
  }
  return <ActionSheetDrawerDescription {...props} />
}

export type SysthemeDropdownMenuFooterProps = Omit<
  ActionSheetChromeFooterProps,
  "edge"
>

export function SysthemeDropdownMenuFooter(
  props: SysthemeDropdownMenuFooterProps,
) {
  const menuContext = useActionSheetMenu<SysthemeDropdownMenuSurface>()
  const sheetSurface = useOptionalActionSheetSheetSurface()
  if (menuContext.state.surface === "dropdown") {
    return null
  }
  if (menuContext.state.surface === "sheet" && sheetSurface !== null) {
    const SheetFooterPart = sheetSurface.Footer
    return <SheetFooterPart {...props} />
  }
  return <ActionSheetDrawerFooter {...props} />
}

export type SysthemeDropdownMenuCloseProps = Omit<
  ActionSheetChromeCloseProps,
  "edge"
>

export function SysthemeDropdownMenuClose(
  props: SysthemeDropdownMenuCloseProps,
) {
  const menuContext = useActionSheetMenu<SysthemeDropdownMenuSurface>()
  const sheetSurface = useOptionalActionSheetSheetSurface()
  if (menuContext.state.surface === "dropdown") {
    return null
  }
  if (menuContext.state.surface === "sheet" && sheetSurface !== null) {
    const SheetClosePart = sheetSurface.Close
    return <SheetClosePart {...props} />
  }
  return <ActionSheetDrawerClose {...props} />
}
