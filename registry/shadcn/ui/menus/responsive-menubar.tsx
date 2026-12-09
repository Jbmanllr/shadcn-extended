"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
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
  MenubarRadioGroup,
  MenubarRadioItem,
  MenubarSeparator,
  MenubarShortcut,
  MenubarSub,
  MenubarSubContent,
  MenubarSubTrigger,
  MenubarTrigger,
  type MenubarPortal,
} from "@/components/ui/menubar"
import {
  ActionSheetListRuntimeContext,
  ActionSheetRovingContext,
  ActionSheetSub,
  ActionSheetSubContent,
  ActionSheetSubTrigger,
  ActionSheetSurfaceContent,
  ResponsiveAdaptedMenuRoot,
  ResponsiveMenuDisabledContext,
  useMenuAdaptedOpenChangeHandlers,
  useOptionalResponsiveMenuStable,
  useResponsiveMenuDisabled,
  type ActionSheetListRuntime,
  type ActionSheetSubChangeEventDetails,
  type ActionSheetSubContentProps,
  type ActionSheetSubTriggerProps,
} from "@/components/ui/responsive-action-sheet"
import {
  DrilldownHostContext,
  DrilldownStoreContext,
  useDrilldownController,
  useOptionalDrilldownHost,
  useOptionalDrilldownStore,
  type DrilldownHost,
  type DrilldownStore,
} from "@/components/ui/responsive-drilldown"
import {
  NativeMenuContentSurface,
  createResponsiveMenuCheckboxItem,
  createResponsiveMenuClose,
  createResponsiveMenuDescription,
  createResponsiveMenuFooter,
  createResponsiveMenuGroup,
  createResponsiveMenuHeader,
  createResponsiveMenuItem,
  createResponsiveMenuLabel,
  createResponsiveMenuPortal,
  createResponsiveMenuRadioGroup,
  createResponsiveMenuRadioItem,
  createResponsiveMenuSeparator,
  createResponsiveMenuShortcut,
  createResponsiveMenuSub,
  createResponsiveMenuSubContent,
  createResponsiveMenuSubTrigger,
  createResponsiveMenuTitle,
  type ResponsiveMenuCloseProps,
  type ResponsiveMenuDescriptionProps,
  type ResponsiveMenuFooterProps,
  type ResponsiveMenuHeaderProps,
  type ResponsiveMenuItemState,
  type ResponsiveMenuPartConfig,
  type ResponsiveMenuSelectableItemState,
  type ResponsiveMenuSubContentState,
  type ResponsiveMenuSubTriggerState,
  type ResponsiveMenuTitleProps,
} from "@/components/ui/responsive-menu-parts"
import {
  OverlaySlotsProvider,
  ResponsiveAdaptedOverlayTrigger,
  toBooleanModal,
  useAccessibleDialogNameWarning,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useOverlayShowCloseButton,
  useOverlaySlotActions,
  useOverlaySlotElements,
  useResponsiveOverlayActions,
  useResponsiveOverlayController,
  useResponsiveOverlaySurface,
  type OverlaySlotActionsContextValue,
  type OverlaySlotElementsContextValue,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveOverlayPrimitiveActions,
  type ResponsiveSheetOptions,
  type ResponsiveShowCloseButton,
} from "@/components/ui/responsive-overlay"
import { useSlotRegistrationCounter } from "@/lib/react-utils"
import type {
  Breakpoint,
  EdgeDirection,
  ResponsiveInput,
  ResponsiveModalProp,
} from "@/lib/responsive-engine"
import { subscribeNoop } from "@/lib/runtime-primitives"

export type ResponsiveMenubarSurface = "menubar" | "drawer" | "sheet"

export type ResponsiveMenubarChangeEventDetails =
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails

export type ResponsiveMenubarActions = ResponsiveOverlayPrimitiveActions

export type ResponsiveMenubarDrawerProps = ResponsiveDrawerOptions

export type ResponsiveMenubarSheetProps = ResponsiveSheetOptions

const DEFAULT_MOBILE_TRIGGER_TOUCH_CLASS =
  "relative any-pointer-coarse:min-h-11 any-pointer-coarse:after:absolute any-pointer-coarse:after:top-1/2 any-pointer-coarse:after:left-1/2 any-pointer-coarse:after:size-full any-pointer-coarse:after:min-h-11 any-pointer-coarse:after:min-w-11 any-pointer-coarse:after:-translate-x-1/2 any-pointer-coarse:after:-translate-y-1/2 any-pointer-coarse:after:content-['']"

interface ResponsiveMenubarMenuLabelContextValue {
  readonly label: string
  readonly fallbackAriaLabel: string
}

const DEFAULT_MENU_LABEL_CONTEXT_VALUE: ResponsiveMenubarMenuLabelContextValue =
  /*#__PURE__*/ Object.freeze({
    label: "Menu",
    fallbackAriaLabel: "Menu",
  })

const ResponsiveMenubarMenuLabelContext =
  /*#__PURE__*/ createContext<ResponsiveMenubarMenuLabelContextValue>(
    DEFAULT_MENU_LABEL_CONTEXT_VALUE,
  )
interface MenubarActionSheetBridgeValue {
  readonly listRuntime: ActionSheetListRuntime
  readonly slotElements: OverlaySlotElementsContextValue
  readonly slotActions: OverlaySlotActionsContextValue
  readonly showCloseButton: boolean
  readonly drilldownStore: DrilldownStore | null
  readonly drilldownHost: DrilldownHost | null
}

interface MenubarActionSheetBridgeStore {
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => MenubarActionSheetBridgeValue | null
  readonly getServerSnapshot: () => MenubarActionSheetBridgeValue | null
  readonly setValue: (next: MenubarActionSheetBridgeValue | null) => void
}

function getNullBridge(): MenubarActionSheetBridgeValue | null {
  return null
}

function getUndefinedBridge():
  MenubarActionSheetBridgeValue | null | undefined {
  return undefined
}

function areBridgeValuesEqual(
  a: MenubarActionSheetBridgeValue | null,
  b: MenubarActionSheetBridgeValue | null,
): boolean {
  if (Object.is(a, b)) {
    return true
  }
  if (a === null || b === null) {
    return false
  }
  return (
    a.listRuntime === b.listRuntime &&
    a.slotElements === b.slotElements &&
    a.slotActions === b.slotActions &&
    a.showCloseButton === b.showCloseButton &&
    a.drilldownStore === b.drilldownStore &&
    a.drilldownHost === b.drilldownHost
  )
}

function createMenubarActionSheetBridgeStore(): MenubarActionSheetBridgeStore {
  let snapshot: MenubarActionSheetBridgeValue | null = null
  const listeners = new Set<() => void>()

  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getSnapshot() {
      return snapshot
    },
    getServerSnapshot: getNullBridge,
    setValue(next) {
      if (areBridgeValuesEqual(snapshot, next)) {
        return
      }
      snapshot = next
      for (const listener of [...listeners]) {
        if (listeners.has(listener)) {
          listener()
        }
      }
    },
  }
}

function MenubarActionSheetBridge({
  store,
}: {
  readonly store: MenubarActionSheetBridgeStore
}) {
  const listRuntime = use(ActionSheetListRuntimeContext)
  const slotElements = useOverlaySlotElements()
  const slotActions = useOverlaySlotActions()
  const showCloseButton = useOverlayShowCloseButton()
  const drilldownStore = useOptionalDrilldownStore()
  const drilldownHost = useOptionalDrilldownHost()

  useIsomorphicLayoutEffect(() => {
    if (
      listRuntime === null ||
      slotElements === null ||
      slotActions === null ||
      showCloseButton === null
    ) {
      return
    }
    store.setValue({
      listRuntime,
      slotElements,
      slotActions,
      showCloseButton,
      drilldownStore,
      drilldownHost,
    })
  }, [
    drilldownHost,
    drilldownStore,
    listRuntime,
    showCloseButton,
    slotActions,
    slotElements,
    store,
  ])

  useIsomorphicLayoutEffect(() => {
    return () => {
      store.setValue(null)
    }
  }, [store])

  return null
}

function MenubarPortalContextProvider({
  bridge,
  children,
}: {
  readonly bridge: MenubarActionSheetBridgeValue
  readonly children: ReactNode
}) {
  return (
    <OverlaySlotsProvider
      leadingSlot={bridge.slotElements.leadingSlot}
      trailingSlot={bridge.slotElements.trailingSlot}
      showCloseButton={bridge.showCloseButton}
      registerTitle={bridge.slotActions.registerTitle}
      registerLeading={bridge.slotActions.registerLeading}
      registerTrailing={bridge.slotActions.registerTrailing}
    >
      <ActionSheetRovingContext value={bridge.listRuntime.rovingStore}>
        <DrilldownHostContext value={bridge.drilldownHost}>
          <DrilldownStoreContext value={bridge.drilldownStore}>
            {children}
          </DrilldownStoreContext>
        </DrilldownHostContext>
      </ActionSheetRovingContext>
    </OverlaySlotsProvider>
  )
}

const ResponsiveMenubarTriggerRegistryContext = /*#__PURE__*/ createContext<
  (() => () => void) | null
>(null)
const ResponsiveMenubarAdaptedHostContext = /*#__PURE__*/ createContext<
  MenubarActionSheetBridgeStore | undefined
>(undefined)

function useAdaptedHostBridge():
  MenubarActionSheetBridgeValue | null | undefined {
  const bridgeStore = use(ResponsiveMenubarAdaptedHostContext)
  return useSyncExternalStore(
    bridgeStore !== undefined ? bridgeStore.subscribe : subscribeNoop,
    bridgeStore !== undefined ? bridgeStore.getSnapshot : getUndefinedBridge,
    bridgeStore !== undefined
      ? bridgeStore.getServerSnapshot
      : getUndefinedBridge,
  )
}

interface MenubarMenuOrderRegistry {
  readonly registerMarker: (id: string, marker: HTMLSpanElement | null) => void
  readonly getSlotElement: (id: string) => HTMLDivElement | null
  readonly subscribe: (listener: () => void) => () => void
}

const ResponsiveMenubarMenuOrderContext =
  /*#__PURE__*/ createContext<MenubarMenuOrderRegistry | null>(null)

function getNullSlot(): HTMLDivElement | null {
  return null
}

function MenubarMenuSlot({
  id,
  setSlot,
}: {
  readonly id: string
  readonly setSlot: (id: string, node: HTMLDivElement | null) => void
}) {
  const refCallback = useCallback(
    (node: HTMLDivElement | null) => {
      setSlot(id, node)
      return () => {
        setSlot(id, null)
      }
    },
    [id, setSlot],
  )
  return (
    <div ref={refCallback} data-slot="menubar-menu-slot" className="contents" />
  )
}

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
  const parentDisabled = useResponsiveMenuDisabled()
  const { label: menuLabel, fallbackAriaLabel } = use(
    ResponsiveMenubarMenuLabelContext,
  )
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
  const isDefaultIconOnly =
    children === undefined && render === undefined && menuLabel.length === 0
  const resolvedRender =
    render ??
    (isDefaultIconOnly ? (
      <Button variant="outline" size="icon" />
    ) : (
      <Button variant="outline" />
    ))
  let resolvedChildren = children
  if (resolvedChildren === undefined && render === undefined) {
    resolvedChildren = isDefaultIconOnly ? (
      <MenuIcon aria-hidden="true" />
    ) : (
      <>
        <MenuIcon aria-hidden="true" data-icon="inline-start" />
        <span>{menuLabel}</span>
      </>
    )
  }
  const childrenProps =
    resolvedChildren !== undefined ? { children: resolvedChildren } : {}
  const defaultIconAriaProps =
    isDefaultIconOnly &&
    props["aria-label"] === undefined &&
    props["aria-labelledby"] === undefined
      ? { "aria-label": fallbackAriaLabel }
      : {}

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
      className={
        render === undefined
          ? cn(DEFAULT_MOBILE_TRIGGER_TOUCH_CLASS, className)
          : className
      }
      {...defaultIconAriaProps}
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

interface ResponsiveMenubarAdaptedContainerProps extends Omit<
  ComponentProps<typeof Menubar>,
  "className" | "modal" | "disabled" | "loopFocus" | "orientation" | "ref"
> {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection
  readonly disabled: boolean
  readonly menubarState: AdaptedMenubarRenderState
  readonly bridgeStore: MenubarActionSheetBridgeStore
  readonly className?: string | undefined
}

function ResponsiveMenubarAdaptedContainer({
  ref,
  surface,
  edge,
  disabled,
  menubarState,
  bridgeStore,
  render,
  style,
  className,
  onFocus,
  onBlur,
  onKeyDown,
  onKeyDownCapture,
  onKeyUpCapture,
  children,
  ...props
}: ResponsiveMenubarAdaptedContainerProps) {
  const forwardAdaptedEvent = <
    TEvent extends {
      readonly target: EventTarget | null
      readonly currentTarget: EventTarget
    },
  >(
    event: TEvent,
    runtimeHandler: (runtime: ActionSheetListRuntime, event: TEvent) => void,
    consumerHandler: ((event: TEvent) => void) | undefined,
  ) => {
    const bridge = bridgeStore.getSnapshot()
    const listElement = bridge?.listRuntime.getListElement() ?? null
    if (
      bridge !== null &&
      listElement !== null &&
      event.target instanceof Node &&
      listElement.contains(event.target)
    ) {
      runtimeHandler(bridge.listRuntime, event)
      return
    }
    if (
      !(event.target instanceof Node) ||
      !(event.currentTarget instanceof Node) ||
      !event.currentTarget.contains(event.target)
    ) {
      return
    }
    consumerHandler?.(event)
  }

  const handleFocus = (event: BaseUIEvent<FocusEvent<HTMLDivElement>>) => {
    forwardAdaptedEvent(
      event,
      (runtime, currentEvent) => runtime.handleFocus(currentEvent),
      onFocus,
    )
  }

  const handleBlur = (event: BaseUIEvent<FocusEvent<HTMLDivElement>>) => {
    forwardAdaptedEvent(
      event,
      (runtime, currentEvent) => runtime.handleBlur(currentEvent),
      onBlur,
    )
  }

  const handleKeyDownCapture = (
    event: BaseUIEvent<KeyboardEvent<HTMLDivElement>>,
  ) => {
    forwardAdaptedEvent(
      event,
      (runtime, currentEvent) => runtime.handleKeyDownCapture(currentEvent),
      onKeyDownCapture,
    )
  }

  const handleKeyUpCapture = (
    event: BaseUIEvent<KeyboardEvent<HTMLDivElement>>,
  ) => {
    forwardAdaptedEvent(
      event,
      (runtime, currentEvent) => runtime.handleKeyUpCapture(currentEvent),
      onKeyUpCapture,
    )
  }

  const handleKeyDown = (event: BaseUIEvent<KeyboardEvent<HTMLDivElement>>) => {
    forwardAdaptedEvent(
      event,
      (runtime, currentEvent) => runtime.handleKeyDown(currentEvent),
      onKeyDown,
    )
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
      onBlur: handleBlur,
      onKeyDownCapture: handleKeyDownCapture,
      onKeyUpCapture: handleKeyUpCapture,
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
  readonly showCloseButton?:
    ResponsiveShowCloseButton<"drawer" | "sheet"> | undefined
  readonly closeIcon?: ReactNode | undefined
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
  showCloseButton,
  closeIcon,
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
  const drilldownController = useDrilldownController()
  const popupRef = useRef<HTMLDivElement | null>(null)
  const adaptedContainerRef = useRef<HTMLDivElement | null>(null)
  const mergedAdaptedContainerRef = useMergedRefs<HTMLDivElement>(
    adaptedContainerRef,
    ref,
  )
  const { count: customTriggerCount, register: registerCustomTrigger } =
    useSlotRegistrationCounter()
  const [bridgeStore] = useState(createMenubarActionSheetBridgeStore)
  const markersRef = useRef<Map<string, HTMLSpanElement>>(new Map())
  const slotsRef = useRef<Map<string, HTMLDivElement>>(new Map())
  const slotListenersRef = useRef<Set<() => void>>(new Set())
  const [orderedMenuIds, setOrderedMenuIds] = useState<readonly string[]>([])

  const syncMenuOrder = useCallback(() => {
    const entries: Array<readonly [string, HTMLSpanElement]> = []
    for (const [id, marker] of markersRef.current) {
      if (marker.isConnected) {
        entries.push([id, marker])
      }
    }
    entries.sort(([, a], [, b]) => {
      if (a === b) {
        return 0
      }
      const pos = a.compareDocumentPosition(b)
      if ((pos & Node.DOCUMENT_POSITION_FOLLOWING) !== 0) {
        return -1
      }
      if ((pos & Node.DOCUMENT_POSITION_PRECEDING) !== 0) {
        return 1
      }
      return 0
    })
    const nextIds = entries.map(([id]) => id)
    setOrderedMenuIds((prev) => {
      if (
        prev.length === nextIds.length &&
        prev.every((id, index) => id === nextIds[index])
      ) {
        return prev
      }
      return nextIds
    })
  }, [])

  const setMenuSlot = useCallback((id: string, node: HTMLDivElement | null) => {
    const current = slotsRef.current.get(id) ?? null
    if (current === node) {
      return
    }
    if (node === null) {
      slotsRef.current.delete(id)
    } else {
      slotsRef.current.set(id, node)
    }
    for (const listener of [...slotListenersRef.current]) {
      if (slotListenersRef.current.has(listener)) {
        listener()
      }
    }
  }, [])

  const menuOrderRegistry = useMemo<MenubarMenuOrderRegistry>(
    () => ({
      registerMarker(id, marker) {
        if (marker === null) {
          markersRef.current.delete(id)
        } else {
          markersRef.current.set(id, marker)
        }
        syncMenuOrder()
      },
      getSlotElement(id) {
        return slotsRef.current.get(id) ?? null
      },
      subscribe(listener) {
        slotListenersRef.current.add(listener)
        return () => {
          slotListenersRef.current.delete(listener)
        }
      },
    }),
    [syncMenuOrder],
  )

  const isControlled = openProp !== undefined

  const controller = useResponsiveOverlayController<
    ResponsiveMenubarSurface,
    ResponsiveMenubarChangeEventDetails,
    unknown,
    TBreakpoint
  >({
    responsive,
    nativeSurface: "menubar",
    open: openProp,
    defaultOpen,
    onOpenChange,
    disabled,
    resetUncontrolledOpenOnNative: true,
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

  useEffect(() => {
    if (surface === "menubar" || typeof MutationObserver === "undefined") {
      return
    }
    const container = adaptedContainerRef.current
    if (container === null) {
      return
    }
    const observer = new MutationObserver(() => {
      syncMenuOrder()
    })
    observer.observe(container, { childList: true })
    return () => {
      observer.disconnect()
    }
  }, [surface, syncMenuOrder])

  const trimmedMenuLabel = menuLabel.trim()
  const hasMenuLabel = trimmedMenuLabel.length > 0
  const effectiveAriaLabel =
    ariaLabelledBy !== undefined ? undefined : ariaLabel
  const menuLabelContextValue = useMemo<ResponsiveMenubarMenuLabelContextValue>(
    () => ({
      label: trimmedMenuLabel,
      fallbackAriaLabel: effectiveAriaLabel ?? "Menu",
    }),
    [effectiveAriaLabel, trimmedMenuLabel],
  )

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
      isOpenControlled: isControlled,
      open: adaptedOpen,
    })

  const menubarAriaProps = {
    ...(effectiveAriaLabel !== undefined
      ? { "aria-label": effectiveAriaLabel }
      : {}),
    ...(ariaLabelledBy !== undefined
      ? { "aria-labelledby": ariaLabelledBy }
      : {}),
  }

  const adaptedMenubarState: AdaptedMenubarRenderState = {
    orientation: orientation ?? "horizontal",
    modal: toBooleanModal(controller.modal),
    hasSubmenuOpen: adaptedOpen,
  }

  const actionSheetContent = (
    <ActionSheetSurfaceContent
      ref={popupRef}
      showCloseButton={showCloseButton}
      closeIcon={closeIcon}
      defaultAriaLabel={hasMenuLabel ? trimmedMenuLabel : undefined}
      loopFocus={loopFocus}
      componentName="ResponsiveMenubar"
      innerDataSlot="responsive-menubar-inner"
      bodyDataSlot="responsive-menubar-body"
      initialFocus={initialFocus}
      finalFocus={finalFocus}
      aria-label={effectiveAriaLabel}
      aria-labelledby={ariaLabelledBy}
      className={overlayClassName}
    >
      <MenubarActionSheetBridge store={bridgeStore} />
      {orderedMenuIds.map((menuId) => (
        <MenubarMenuSlot key={menuId} id={menuId} setSlot={setMenuSlot} />
      ))}
    </ActionSheetSurfaceContent>
  )

  return (
    <ResponsiveMenubarMenuLabelContext value={menuLabelContextValue}>
      <ResponsiveAdaptedMenuRoot
        overlayContextValue={controller.contextValue}
        surface={surface}
        edge={resolved.surface === "menubar" ? undefined : resolved.edge}
        open={resolved.surface === "menubar" ? false : adaptedOpen}
        modal={controller.modal}
        swipeDirection={
          resolved.surface === "drawer" ? resolved.swipeDirection : undefined
        }
        loopFocus={loopFocus}
        disabled={disabled}
        isOpenControlled={isControlled}
        closeAll={closeOverlay}
        drilldownController={drilldownController}
        drawerProps={drawerProps}
        sheetProps={sheetProps}
        onDrawerOpenChange={handleDrawerOpenChange}
        onSheetOpenChange={handleSheetOpenChange}
        onOpenChangeComplete={onOpenChangeComplete}
        actionsRef={controller.actionsRef}
        snapPointsProps={controller.snapPointsProps}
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
            <ResponsiveMenubarMenuOrderContext value={menuOrderRegistry}>
              <ResponsiveMenubarAdaptedHostContext value={bridgeStore}>
                <ResponsiveMenubarAdaptedContainer
                  ref={mergedAdaptedContainerRef}
                  surface={resolved.surface}
                  edge={resolved.edge}
                  disabled={disabled}
                  menubarState={adaptedMenubarState}
                  bridgeStore={bridgeStore}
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
              </ResponsiveMenubarAdaptedHostContext>
            </ResponsiveMenubarMenuOrderContext>
          </ResponsiveMenubarTriggerRegistryContext>
        )}
      </ResponsiveAdaptedMenuRoot>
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
  const adaptedHost = useAdaptedHostBridge()
  const orderRegistry = use(ResponsiveMenubarMenuOrderContext)
  const parentDisabled = useResponsiveMenuDisabled()
  const menuOrderId = useId()
  const effectiveDisabled = parentDisabled || Boolean(disabled)
  const effectiveLoopFocus = loopFocus ?? menuContext?.state.loopFocus ?? true

  const getMenuSlotSnapshot = useCallback(
    () =>
      orderRegistry !== null ? orderRegistry.getSlotElement(menuOrderId) : null,
    [menuOrderId, orderRegistry],
  )

  const menuSlot = useSyncExternalStore(
    orderRegistry !== null ? orderRegistry.subscribe : subscribeNoop,
    getMenuSlotSnapshot,
    getNullSlot,
  )

  const attachOrderMarkerRef = useCallback(
    (node: HTMLSpanElement | null) => {
      if (orderRegistry === null) {
        return
      }
      orderRegistry.registerMarker(menuOrderId, node)
      return () => {
        orderRegistry.registerMarker(menuOrderId, null)
      }
    },
    [menuOrderId, orderRegistry],
  )

  if (surfaceState.surface === "menubar") {
    return (
      <ResponsiveMenuDisabledContext value={effectiveDisabled}>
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
      </ResponsiveMenuDisabledContext>
    )
  }

  const adaptedSub = (
    <ResponsiveMenuDisabledContext value={effectiveDisabled}>
      <ActionSheetSub
        id={id}
        title={title}
        open={open}
        defaultOpen={defaultOpen}
        disabled={effectiveDisabled}
        loopFocus={effectiveLoopFocus}
        closeParentOnEsc={closeParentOnEsc}
        onOpenChange={onOpenChange}
        onOpenChangeComplete={onOpenChangeComplete}
        actionsRef={actionsRef}
      >
        {children}
      </ActionSheetSub>
    </ResponsiveMenuDisabledContext>
  )

  if (adaptedHost === undefined) {
    return adaptedSub
  }

  const portalContainer =
    orderRegistry !== null
      ? menuSlot
      : (adaptedHost?.listRuntime.getListElement() ?? null)

  return (
    <>
      <span
        hidden
        data-menubar-menu-order={menuOrderId}
        ref={attachOrderMarkerRef}
      />
      {adaptedHost !== null && portalContainer !== null
        ? createPortal(
            <MenubarPortalContextProvider bridge={adaptedHost}>
              {adaptedSub}
            </MenubarPortalContextProvider>,
            portalContainer,
          )
        : null}
    </>
  )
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
  const parentDisabled = useResponsiveMenuDisabled()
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
      <NativeMenuContentSurface
        as={MenubarContent}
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
        className={className}
        {...props}
      >
        {children}
      </NativeMenuContentSurface>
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

const MENUBAR_PART_CONFIG: ResponsiveMenuPartConfig<"menubar"> = {
  nativeSurface: "menubar",
  displayNamePrefix: "ResponsiveMenubar",
}

export const ResponsiveMenubarPortal =
  /*#__PURE__*/ createResponsiveMenuPortal<
    ComponentProps<typeof MenubarPortal>
  >(MENUBAR_PART_CONFIG)
export const ResponsiveMenubarGroup = /*#__PURE__*/ createResponsiveMenuGroup(
  MENUBAR_PART_CONFIG,
  MenubarGroup,
)
export const ResponsiveMenubarLabel = /*#__PURE__*/ createResponsiveMenuLabel(
  MENUBAR_PART_CONFIG,
  MenubarLabel,
)
export const ResponsiveMenubarItem = /*#__PURE__*/ createResponsiveMenuItem(
  MENUBAR_PART_CONFIG,
  MenubarItem,
)
export const ResponsiveMenubarCheckboxItem =
  /*#__PURE__*/ createResponsiveMenuCheckboxItem(
    MENUBAR_PART_CONFIG,
    MenubarCheckboxItem,
  )
export const ResponsiveMenubarRadioGroup =
  /*#__PURE__*/ createResponsiveMenuRadioGroup(
    MENUBAR_PART_CONFIG,
    MenubarRadioGroup,
  )
export const ResponsiveMenubarRadioItem =
  /*#__PURE__*/ createResponsiveMenuRadioItem(
    MENUBAR_PART_CONFIG,
    MenubarRadioItem,
  )
export const ResponsiveMenubarSeparator =
  /*#__PURE__*/ createResponsiveMenuSeparator(
    MENUBAR_PART_CONFIG,
    MenubarSeparator,
  )
export const ResponsiveMenubarShortcut =
  /*#__PURE__*/ createResponsiveMenuShortcut(
    MENUBAR_PART_CONFIG,
    MenubarShortcut,
  )
export const ResponsiveMenubarSub = /*#__PURE__*/ createResponsiveMenuSub(
  MENUBAR_PART_CONFIG,
  MenubarSub,
)
export const ResponsiveMenubarSubTrigger =
  /*#__PURE__*/ createResponsiveMenuSubTrigger(
    MENUBAR_PART_CONFIG,
    MenubarSubTrigger,
  )
export const ResponsiveMenubarSubContent =
  /*#__PURE__*/ createResponsiveMenuSubContent(
    MENUBAR_PART_CONFIG,
    MenubarSubContent,
  )

const MenubarAdaptedHeader =
  /*#__PURE__*/ createResponsiveMenuHeader(MENUBAR_PART_CONFIG)
const MenubarAdaptedTitle =
  /*#__PURE__*/ createResponsiveMenuTitle(MENUBAR_PART_CONFIG)
const MenubarAdaptedDescription =
  /*#__PURE__*/ createResponsiveMenuDescription(MENUBAR_PART_CONFIG)
const MenubarAdaptedFooter =
  /*#__PURE__*/ createResponsiveMenuFooter(MENUBAR_PART_CONFIG)
const MenubarAdaptedClose =
  /*#__PURE__*/ createResponsiveMenuClose(MENUBAR_PART_CONFIG)

function MenubarAdaptedChromePortal({
  children,
}: {
  readonly children: ReactNode
}) {
  const adaptedHost = useAdaptedHostBridge()
  if (adaptedHost === null) {
    return null
  }
  if (adaptedHost !== undefined) {
    return (
      <MenubarPortalContextProvider bridge={adaptedHost}>
        {children}
      </MenubarPortalContextProvider>
    )
  }
  return <>{children}</>
}

export function ResponsiveMenubarHeader(props: ResponsiveMenuHeaderProps) {
  return (
    <MenubarAdaptedChromePortal>
      <MenubarAdaptedHeader {...props} />
    </MenubarAdaptedChromePortal>
  )
}

export function ResponsiveMenubarTitle(props: ResponsiveMenuTitleProps) {
  return (
    <MenubarAdaptedChromePortal>
      <MenubarAdaptedTitle {...props} />
    </MenubarAdaptedChromePortal>
  )
}

export function ResponsiveMenubarDescription(
  props: ResponsiveMenuDescriptionProps,
) {
  return (
    <MenubarAdaptedChromePortal>
      <MenubarAdaptedDescription {...props} />
    </MenubarAdaptedChromePortal>
  )
}

export function ResponsiveMenubarFooter(props: ResponsiveMenuFooterProps) {
  return (
    <MenubarAdaptedChromePortal>
      <MenubarAdaptedFooter {...props} />
    </MenubarAdaptedChromePortal>
  )
}

export function ResponsiveMenubarClose(props: ResponsiveMenuCloseProps) {
  return (
    <MenubarAdaptedChromePortal>
      <MenubarAdaptedClose {...props} />
    </MenubarAdaptedChromePortal>
  )
}

export type ResponsiveMenubarPortalProps = ComponentProps<
  typeof ResponsiveMenubarPortal
>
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
