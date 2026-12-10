"use client"

import {
  createContext,
  Fragment,
  use,
  useCallback,
  useEffect,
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
  useActionSheetCloseAll,
  useActionSheetInlineTriggerRegistry,
  useActionSheetMenu,
  useActionSheetMenuDisabled,
  useActionSheetSnapPointsDevWarning,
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
  ResponsiveInput,
  ResponsiveModalProp,
} from "@/lib/responsive-engine"
import { isDevEnvironment, subscribeNoop } from "@/lib/runtime-primitives"

export type AdaptiveDropdownMenuSurface = "dropdown" | "drawer" | "sheet"

const EMPTY_INLINE_TRIGGER_IDS: readonly string[] = /*#__PURE__*/ Object.freeze(
  [],
)

function getEmptyInlineTriggerIds(): readonly string[] {
  return EMPTY_INLINE_TRIGGER_IDS
}

function resolveAnchoredDropdownTriggerId(
  requestedTriggerId: string | null | undefined,
  detachedTriggerIds: readonly string[],
  inlineTriggerIds: readonly string[],
): string | null {
  const mounted = new Set<string>([...inlineTriggerIds, ...detachedTriggerIds])
  if (
    requestedTriggerId !== null &&
    requestedTriggerId !== undefined &&
    requestedTriggerId.length > 0
  ) {
    return mounted.has(requestedTriggerId) ? requestedTriggerId : null
  }
  if (inlineTriggerIds.length === 1) {
    return inlineTriggerIds[0] ?? null
  }
  if (inlineTriggerIds.length === 0 && detachedTriggerIds.length === 1) {
    return detachedTriggerIds[0] ?? null
  }
  return null
}

function isDropdownMenuSurface(
  value: string | null | undefined,
): value is AdaptiveDropdownMenuSurface {
  return value === "dropdown" || value === "drawer" || value === "sheet"
}

export type AdaptiveDropdownMenuChangeEventDetails =
  | MenuPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails
  | AdaptiveOverlayChangeEventDetails

export type AdaptiveDropdownMenuActions = OverlaySurfacePrimitiveActions

export type AdaptiveDropdownMenuDrawerProps = OverlayDrawerOptions

export type AdaptiveDropdownMenuSheetProps = OverlaySheetOptions

export type AdaptiveDropdownMenuPopupState = ActionSheetPopupState

export interface AdaptiveDropdownMenuTriggerState {
  readonly disabled: boolean
  readonly open: boolean
}

export interface AdaptiveDropdownMenuItemState {
  readonly disabled: boolean
}

export interface AdaptiveDropdownMenuSelectableItemState {
  readonly checked: boolean
  readonly disabled: boolean
}

export interface AdaptiveDropdownMenuSubTriggerState {
  readonly open: boolean
  readonly disabled: boolean
}

export interface AdaptiveDropdownMenuSubContentState {
  readonly open: boolean
  readonly nested: boolean
}

/**
 * Anchoring/positioning props applied exclusively on the `"dropdown"`
 * **Native Surface**. **Drawer** and **Sheet** anchoring is configured via
 * `responsive` **Edge Direction**.
 */
export type AdaptiveDropdownMenuPositioningProps = Pick<
  MenuPrimitive.Positioner.Props,
  "align" | "alignOffset" | "side" | "sideOffset"
>

/**
 * Hover-open props applied exclusively on the `"dropdown"` **Native Surface**;
 * ignored on `"drawer"` and `"sheet"`.
 */
export type AdaptiveDropdownMenuHoverProps = Pick<
  MenuPrimitive.Trigger.Props,
  "openOnHover" | "delay" | "closeDelay"
>

interface DropdownMenuRuntimeContextValue<Payload = unknown> {
  readonly surface: AdaptiveDropdownMenuSurface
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

interface AdaptiveDropdownMenuBaseProps<Payload = unknown> {
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: AdaptiveDropdownMenuChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<AdaptiveDropdownMenuActions | null> | undefined
  readonly modal?: ResponsiveModalProp<AdaptiveDropdownMenuSurface> | undefined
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
  readonly drawerProps?: AdaptiveDropdownMenuDrawerProps | undefined
  readonly children?:
    ReactNode | OverlaySurfacePayloadRenderFn<Payload> | undefined
}

export type AdaptiveDropdownMenuProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> = AdaptiveDropdownMenuBaseProps<Payload> &
  SheetSurfaceOptInProps<
    "dropdown",
    ActionSheetSheetSurfaceAdapter,
    AdaptiveDropdownMenuSheetProps,
    TBreakpoint
  >

export function AdaptiveDropdownMenu<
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
}: AdaptiveDropdownMenuProps<Payload, TBreakpoint>) {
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

  const componentName = contentIdentity?.componentName ?? "AdaptiveDropdownMenu"

  useActionSheetSnapPointsDevWarning({
    componentName,
    responsive: responsive as
      ResponsiveInput<AdaptiveDropdownMenuSurface, string> | undefined,
    nativeSurface: "dropdown",
    defaultDrawerEdge: inheritedDrawerEdge,
    drawerProps,
  })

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
    componentName,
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

  const activeSurface: AdaptiveDropdownMenuSurface =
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

  const rootProps = overlay.getRootProps()
  const closeAll = useActionSheetCloseAll(rootProps.onOpenChange)

  const inlineTriggerIds = useSyncExternalStore(
    handle !== undefined && activeSurface === "dropdown" && overlay.open
      ? inlineTriggers.subscribe
      : subscribeNoop,
    handle !== undefined && activeSurface === "dropdown"
      ? inlineTriggers.getIds
      : getEmptyInlineTriggerIds,
    getEmptyInlineTriggerIds,
  )

  const resolvedDropdownTriggerId =
    handle !== undefined && activeSurface === "dropdown"
      ? resolveAnchoredDropdownTriggerId(
          activeTriggerId,
          handle.getTriggerIds(),
          inlineTriggerIds,
        )
      : activeTriggerId

  const canAnchorDropdown =
    handle === undefined ||
    activeSurface !== "dropdown" ||
    resolvedDropdownTriggerId !== null

  useEffect(() => {
    if (handle === undefined || activeSurface !== "dropdown" || !overlay.open) {
      return
    }
    const anchorId = resolveAnchoredDropdownTriggerId(
      activeTriggerId,
      handle.getTriggerIds(),
      inlineTriggerIds,
    )
    if (anchorId !== null) {
      return
    }
    if (isDevEnvironment()) {
      console.warn(
        `[systheme] ${componentName}: Cannot open anchored "dropdown" Surface without a mounted trigger. Pass a mounted trigger id to \`handle.open(triggerId)\` or mount a single trigger as fallback; closing gracefully.`,
      )
    }
    closeAll()
  }, [
    activeSurface,
    activeTriggerId,
    closeAll,
    componentName,
    handle,
    inlineTriggerIds,
    overlay.open,
  ])

  const onInlineTriggerActivate = useCallback(
    (id: string, payload: Payload | undefined) => {
      setInlineActiveState({ triggerId: id, payload })
    },
    [],
  )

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
        open={canAnchorDropdown ? rootProps.open : false}
        modal={toBooleanModal(rootProps.modal)}
        onOpenChange={
          rootProps.onOpenChange as MenuPrimitive.Root.Props["onOpenChange"]
        }
        onOpenChangeComplete={rootProps.onOpenChangeComplete}
        actionsRef={rootProps.actionsRef}
        handle={menuHandle}
        triggerId={resolvedDropdownTriggerId}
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

export interface AdaptiveDropdownMenuTriggerProps<Payload = unknown>
  extends
    Omit<
      MenuPrimitive.Trigger.Props<Payload>,
      "handle" | "className" | "style" | "render" | "ref"
    >,
    AdaptiveDropdownMenuHoverProps {
  readonly handle?: ActionSheetMenuHandleLike<Payload> | undefined
  readonly sheetSurface?: ActionSheetSheetSurfaceAdapter | undefined
  readonly ref?: Ref<HTMLButtonElement> | undefined
  readonly className?:
    | string
    | ((state: AdaptiveDropdownMenuTriggerState) => string | undefined)
    | undefined
  readonly style?:
    | CSSProperties
    | ((state: AdaptiveDropdownMenuTriggerState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, AdaptiveDropdownMenuTriggerState>
    | undefined
}

export function AdaptiveDropdownMenuTrigger<Payload = unknown>({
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
}: AdaptiveDropdownMenuTriggerProps<Payload>) {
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
      "AdaptiveDropdownMenuTrigger must be used within AdaptiveDropdownMenu or provided with a handle.",
    )
  }

  const activeSurface: AdaptiveDropdownMenuSurface = isDetached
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

  const registerInlineTriggerId = !isDetached
    ? runtime?.inlineTriggers.registerId
    : undefined

  useIsomorphicLayoutEffect(() => {
    if (registerInlineTriggerId === undefined) {
      return
    }
    return registerInlineTriggerId(effectiveId)
  }, [effectiveId, registerInlineTriggerId])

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

export interface AdaptiveDropdownMenuContentProps
  extends
    Omit<ComponentProps<"div">, "className" | "style" | "ref">,
    AdaptiveDropdownMenuPositioningProps {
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
    | ((state: AdaptiveDropdownMenuPopupState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, AdaptiveDropdownMenuPopupState>
    | undefined
}

export function AdaptiveDropdownMenuContent({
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
}: AdaptiveDropdownMenuContentProps) {
  const menuContext = useActionSheetMenu<AdaptiveDropdownMenuSurface>()
  const runtime = use(DropdownMenuRuntimeContext)
  const sheetSurface = useOptionalActionSheetSheetSurface()
  const contentIdentity = use(ActionSheetContentIdentityContext)
  const surface = menuContext.state.surface
  const resolvedComponentName =
    contentIdentity?.componentName ?? "AdaptiveDropdownMenu"
  const resolvedInnerDataSlot =
    contentIdentity?.innerDataSlot ?? "adaptive-dropdown-menu-inner"
  const resolvedBodyDataSlot =
    contentIdentity?.bodyDataSlot ?? "adaptive-dropdown-menu-body"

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
      componentName="AdaptiveDropdownMenu"
      innerDataSlot="adaptive-dropdown-menu-inner"
      bodyDataSlot="adaptive-dropdown-menu-body"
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
    useActionSheetMenu<AdaptiveDropdownMenuSurface>().state.surface ===
    "dropdown"
  )
}

export type AdaptiveDropdownMenuPortalProps = ComponentProps<
  typeof DropdownMenuPortal
>

export function AdaptiveDropdownMenuPortal({
  container,
  keepMounted,
  children,
}: AdaptiveDropdownMenuPortalProps) {
  const isNative = useIsNativeDropdown()
  warnDroppedMenuPortalProps(
    "AdaptiveDropdownMenuPortal",
    isNative,
    "dropdown",
    container,
    keepMounted,
  )
  return <Fragment>{children}</Fragment>
}

export type AdaptiveDropdownMenuGroupProps = Omit<
  ComponentProps<typeof DropdownMenuGroup>,
  "className"
> & {
  readonly className?: string | undefined
}

export function AdaptiveDropdownMenuGroup({
  className,
  ...props
}: AdaptiveDropdownMenuGroupProps) {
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

export type AdaptiveDropdownMenuLabelProps = Omit<
  ComponentProps<typeof DropdownMenuLabel>,
  "className"
> & {
  readonly className?: string | undefined
}

export function AdaptiveDropdownMenuLabel({
  className,
  ...props
}: AdaptiveDropdownMenuLabelProps) {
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

export type AdaptiveDropdownMenuItemProps = Omit<
  ComponentProps<typeof DropdownMenuItem>,
  "className" | "render" | "style"
> & {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: AdaptiveDropdownMenuItemState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, AdaptiveDropdownMenuItemState>
    | undefined
}

export function AdaptiveDropdownMenuItem({
  disabled,
  variant = "default",
  label,
  className,
  ...props
}: AdaptiveDropdownMenuItemProps) {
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

export type AdaptiveDropdownMenuCheckboxItemProps = Omit<
  ComponentProps<typeof DropdownMenuCheckboxItem>,
  "className" | "render" | "style" | "onCheckedChange"
> & {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((
        state: AdaptiveDropdownMenuSelectableItemState,
      ) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, AdaptiveDropdownMenuSelectableItemState>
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

export function AdaptiveDropdownMenuCheckboxItem({
  disabled,
  label,
  className,
  onCheckedChange,
  ...props
}: AdaptiveDropdownMenuCheckboxItemProps) {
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

export type AdaptiveDropdownMenuRadioGroupProps = Omit<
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

export function AdaptiveDropdownMenuRadioGroup({
  disabled,
  className,
  onValueChange,
  ...props
}: AdaptiveDropdownMenuRadioGroupProps) {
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

export type AdaptiveDropdownMenuRadioItemProps = Omit<
  ComponentProps<typeof DropdownMenuRadioItem>,
  "className" | "render" | "style"
> & {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((
        state: AdaptiveDropdownMenuSelectableItemState,
      ) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, AdaptiveDropdownMenuSelectableItemState>
    | undefined
}

export function AdaptiveDropdownMenuRadioItem({
  disabled,
  label,
  className,
  ...props
}: AdaptiveDropdownMenuRadioItemProps) {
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

export type AdaptiveDropdownMenuSeparatorProps = Omit<
  ComponentProps<typeof DropdownMenuSeparator>,
  "className"
> & {
  readonly className?: string | undefined
}

export function AdaptiveDropdownMenuSeparator({
  className,
  ...props
}: AdaptiveDropdownMenuSeparatorProps) {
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

export type AdaptiveDropdownMenuShortcutProps = Omit<
  ComponentProps<typeof DropdownMenuShortcut>,
  "className"
> & {
  readonly className?: string | undefined
}

export function AdaptiveDropdownMenuShortcut({
  className,
  ...props
}: AdaptiveDropdownMenuShortcutProps) {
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

export type AdaptiveDropdownMenuSubProps = Omit<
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

export function AdaptiveDropdownMenuSub({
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
}: AdaptiveDropdownMenuSubProps) {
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

export type AdaptiveDropdownMenuSubTriggerProps = Omit<
  ComponentProps<typeof DropdownMenuSubTrigger>,
  "className" | "render" | "style"
> & {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((
        state: AdaptiveDropdownMenuSubTriggerState,
      ) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, AdaptiveDropdownMenuSubTriggerState>
    | undefined
}

export function AdaptiveDropdownMenuSubTrigger({
  disabled,
  label,
  openOnHover,
  delay,
  closeDelay,
  className,
  ...props
}: AdaptiveDropdownMenuSubTriggerProps) {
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

export type AdaptiveDropdownMenuSubContentProps = Omit<
  ComponentProps<typeof DropdownMenuSubContent>,
  "className" | "render" | "style" | "title"
> & {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((
        state: AdaptiveDropdownMenuSubContentState,
      ) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, AdaptiveDropdownMenuSubContentState>
    | undefined
  readonly title?: ReactNode | undefined
  readonly backLabel?: string | undefined
  readonly loopFocus?: boolean | undefined
}

export function AdaptiveDropdownMenuSubContent({
  align = "start",
  alignOffset = -3,
  side = "inline-end",
  sideOffset = 0,
  title,
  backLabel,
  loopFocus,
  className,
  ...props
}: AdaptiveDropdownMenuSubContentProps) {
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

export type AdaptiveDropdownMenuHeaderProps = Omit<
  ActionSheetChromeHeaderProps,
  "edge"
>

export function AdaptiveDropdownMenuHeader(
  props: AdaptiveDropdownMenuHeaderProps,
) {
  const menuContext = useActionSheetMenu<AdaptiveDropdownMenuSurface>()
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

export type AdaptiveDropdownMenuTitleProps = Omit<
  ActionSheetChromeTitleProps,
  "edge"
>

export function AdaptiveDropdownMenuTitle(
  props: AdaptiveDropdownMenuTitleProps,
) {
  const menuContext = useActionSheetMenu<AdaptiveDropdownMenuSurface>()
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

export type AdaptiveDropdownMenuDescriptionProps = Omit<
  ActionSheetChromeDescriptionProps,
  "edge"
>

export function AdaptiveDropdownMenuDescription(
  props: AdaptiveDropdownMenuDescriptionProps,
) {
  const menuContext = useActionSheetMenu<AdaptiveDropdownMenuSurface>()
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

export type AdaptiveDropdownMenuFooterProps = Omit<
  ActionSheetChromeFooterProps,
  "edge"
>

export function AdaptiveDropdownMenuFooter(
  props: AdaptiveDropdownMenuFooterProps,
) {
  const menuContext = useActionSheetMenu<AdaptiveDropdownMenuSurface>()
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

export type AdaptiveDropdownMenuCloseProps = Omit<
  ActionSheetChromeCloseProps,
  "edge"
>

export function AdaptiveDropdownMenuClose(
  props: AdaptiveDropdownMenuCloseProps,
) {
  const menuContext = useActionSheetMenu<AdaptiveDropdownMenuSurface>()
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
