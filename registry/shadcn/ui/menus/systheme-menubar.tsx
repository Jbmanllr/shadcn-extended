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
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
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

import {
  ActionSheetMenuDisabledContext,
  ActionSheetMenuProvider,
  ActionSheetSlotsProvider,
  NativeMenuContentSurface,
  toBooleanModal,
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
  type ActionSheetItemChangeEventDetails,
  type ActionSheetListRuntime,
  type ActionSheetSheetSurfaceAdapter,
  type ActionSheetSubChangeEventDetails,
  type ActionSheetSubContentProps,
  type ActionSheetSubTriggerProps,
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
  ActionSheetRovingContext,
  ActionSheetSeparator,
  ActionSheetShortcut,
} from "@/components/ui/action-sheet-items"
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
  useAdaptiveOverlay,
  type AdaptiveOverlayChangeEventDetails,
  type AdaptiveOverlayTriggerPropOverrides,
  type AdaptiveOverlayTriggerProps,
} from "@/hooks/use-adaptive-overlay"
import {
  hasAccessibleDialogName,
  resolveOverlayShowCloseButton,
  type OverlayDrawerOptions,
  type OverlaySheetOptions,
  type OverlayShowCloseButton,
  type OverlaySurfaceFinalFocus,
  type OverlaySurfacePrimitiveActions,
  type SheetSurfaceOptInProps,
} from "@/lib/overlay-surface-contract"
import {
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useSlotRegistrationCounter,
  useTitleRegistryStore,
} from "@/lib/react-utils"
import type {
  Breakpoint,
  EdgeDirection,
  ResponsiveModalProp,
} from "@/lib/responsive-engine"
import {
  createActiveOptionStore,
  type ActiveOptionStore,
} from "@/lib/roving-core"
import { isDevEnvironment, subscribeNoop } from "@/lib/runtime-primitives"

export type SysthemeMenubarSurface = "menubar" | "drawer" | "sheet"
export type SysthemeMenubarChangeEventDetails =
  | DrawerPrimitive.Root.ChangeEventDetails
  | DialogPrimitive.Root.ChangeEventDetails
  | AdaptiveOverlayChangeEventDetails
export type SysthemeMenubarActions = OverlaySurfacePrimitiveActions
export type SysthemeMenubarDrawerProps = OverlayDrawerOptions
export type SysthemeMenubarSheetProps = OverlaySheetOptions

export interface SysthemeMenubarItemState {
  readonly disabled: boolean
}
export interface SysthemeMenubarSelectableItemState {
  readonly checked: boolean
  readonly disabled: boolean
}
export interface SysthemeMenubarSubTriggerState {
  readonly open: boolean
  readonly disabled: boolean
}
export interface SysthemeMenubarSubContentState {
  readonly open: boolean
  readonly nested: boolean
}

const DEFAULT_MOBILE_TRIGGER_TOUCH_CLASS =
  "relative any-pointer-coarse:min-h-11 any-pointer-coarse:after:absolute any-pointer-coarse:after:top-1/2 any-pointer-coarse:after:left-1/2 any-pointer-coarse:after:size-full any-pointer-coarse:after:min-h-11 any-pointer-coarse:after:min-w-11 any-pointer-coarse:after:-translate-x-1/2 any-pointer-coarse:after:-translate-y-1/2 any-pointer-coarse:after:content-['']"

interface SysthemeMenubarMenuLabelContextValue {
  readonly label: string
  readonly fallbackAriaLabel: string
}

const DEFAULT_MENU_LABEL_CONTEXT_VALUE: SysthemeMenubarMenuLabelContextValue =
  /*#__PURE__*/ Object.freeze({
    label: "Menu",
    fallbackAriaLabel: "Menu",
  })

const SysthemeMenubarMenuLabelContext =
  /*#__PURE__*/ createContext<SysthemeMenubarMenuLabelContextValue>(
    DEFAULT_MENU_LABEL_CONTEXT_VALUE,
  )

interface MenubarRuntimeContextValue {
  readonly surface: SysthemeMenubarSurface
  readonly edge: EdgeDirection | undefined
  readonly triggerRef: RefObject<HTMLElement | null>
  readonly setTriggerElement: (element: HTMLElement | null) => void
  readonly getTriggerProps: <
    TProps extends AdaptiveOverlayTriggerPropOverrides = Record<string, never>,
  >(
    overrides?: TProps,
  ) => Omit<TProps, "ref" | "onClick" | "payload"> & AdaptiveOverlayTriggerProps
}

const SysthemeMenubarRuntimeContext =
  /*#__PURE__*/ createContext<MenubarRuntimeContextValue | null>(null)

const SysthemeMenubarTriggerRegistryContext = /*#__PURE__*/ createContext<
  (() => () => void) | null
>(null)

interface MenubarMenuOrderRegistry {
  readonly registerMarker: (id: string, marker: HTMLSpanElement | null) => void
  readonly getSlotElement: (id: string) => HTMLDivElement | null
  readonly subscribe: (listener: () => void) => () => void
}

const SysthemeMenubarMenuOrderContext =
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

export type SysthemeMenubarMobileTriggerState = DrawerPrimitive.Trigger.State

export interface SysthemeMenubarMobileTriggerProps extends Omit<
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
  onClick,
  children,
  ref,
  ...props
}: SysthemeMenubarMobileTriggerProps & { readonly isFallback: boolean }) {
  const menuContext = useActionSheetMenu<SysthemeMenubarSurface>()
  const runtime = use(SysthemeMenubarRuntimeContext)
  const sheetSurface = useOptionalActionSheetSheetSurface()
  const parentDisabled = useActionSheetMenuDisabled()
  const { label: menuLabel, fallbackAriaLabel } = use(
    SysthemeMenubarMenuLabelContext,
  )
  const registerCustomTrigger = use(SysthemeMenubarTriggerRegistryContext)
  const attachedTriggerNodeRef = useRef<HTMLElement | null>(null)
  const attachTriggerRef = useCallback(
    (node: HTMLElement | null) => {
      if (runtime === null) {
        return
      }
      if (node === null) {
        const previous = attachedTriggerNodeRef.current
        attachedTriggerNodeRef.current = null
        if (previous !== null && runtime.triggerRef.current === previous) {
          runtime.setTriggerElement(null)
        }
        return
      }
      attachedTriggerNodeRef.current = node
      const existing = runtime.triggerRef.current
      if (!isFallback || existing === null || !existing.isConnected) {
        runtime.setTriggerElement(node)
      }
      return () => {
        if (attachedTriggerNodeRef.current === node) {
          attachedTriggerNodeRef.current = null
        }
        if (runtime.triggerRef.current === node) {
          runtime.setTriggerElement(null)
        }
      }
    },
    [isFallback, runtime],
  )

  const overlayTriggerProps =
    runtime !== null
      ? runtime.getTriggerProps({
          onClick: onClick as
            ((event: MouseEvent<HTMLElement>) => void) | undefined,
        })
      : undefined

  const mergedRef = useMergedRefs<HTMLButtonElement>(
    attachTriggerRef as Ref<HTMLButtonElement>,
    overlayTriggerProps?.ref as Ref<HTMLButtonElement> | undefined,
    ref,
  )

  const surface = menuContext.state.surface
  const isAdapted = surface !== "menubar"

  useIsomorphicLayoutEffect(() => {
    if (isFallback || !isAdapted || registerCustomTrigger === null) {
      return
    }
    return registerCustomTrigger()
  }, [isAdapted, isFallback, registerCustomTrigger])

  if (surface === "menubar") {
    return null
  }

  const effectiveDisabled = parentDisabled || Boolean(disabled)
  const triggerDisabledProp = effectiveDisabled ? true : undefined
  const adaptedEdge = menuContext.state.edge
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

  const handleTriggerClick =
    overlayTriggerProps !== undefined
      ? (overlayTriggerProps.onClick as ComponentProps<"button">["onClick"])
      : (onClick as ComponentProps<"button">["onClick"])

  const sharedTriggerProps = {
    edge: adaptedEdge,
    ref: mergedRef,
    disabled: triggerDisabledProp,
    nativeButton,
    "data-menubar-part": "mobile-trigger",
    "data-menubar-custom-trigger": isFallback ? undefined : "",
    "data-menubar-fallback": isFallback ? "" : undefined,
    render: resolvedRender,
    className:
      render === undefined
        ? cn(DEFAULT_MOBILE_TRIGGER_TOUCH_CLASS, className)
        : className,
    onClick: handleTriggerClick,
    ...defaultIconAriaProps,
    ...props,
    ...childrenProps,
  }

  if (surface === "sheet" && sheetSurface !== null) {
    const SheetTriggerPart = sheetSurface.Trigger
    return (
      <SheetTriggerPart
        {...(sharedTriggerProps as ComponentProps<typeof SheetTriggerPart>)}
      />
    )
  }

  const DrawerTriggerPart = actionSheetDrawerSurface.Trigger
  return (
    <DrawerTriggerPart
      {...(sharedTriggerProps as ComponentProps<typeof DrawerTriggerPart>)}
    />
  )
}

export function SysthemeMenubarMobileTrigger(
  props: SysthemeMenubarMobileTriggerProps,
) {
  return <MenubarMobileTriggerBase {...props} isFallback={false} />
}

type AdaptedMenubarRenderState = {
  readonly orientation: MenubarPrimitive.State["orientation"]
  readonly modal: boolean
  readonly hasSubmenuOpen: boolean
}

interface SysthemeMenubarAdaptedContainerProps extends Omit<
  ComponentProps<typeof Menubar>,
  "className" | "modal" | "disabled" | "loopFocus" | "orientation" | "ref"
> {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection
  readonly disabled: boolean
  readonly menubarState: AdaptedMenubarRenderState
  readonly listRuntimeRef: RefObject<ActionSheetListRuntime | null>
  readonly className?: string | undefined
}

function SysthemeMenubarAdaptedContainer({
  ref,
  surface,
  edge,
  disabled,
  menubarState,
  listRuntimeRef,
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
}: SysthemeMenubarAdaptedContainerProps) {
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
    const runtime = listRuntimeRef.current
    const listElement = runtime?.getListElement() ?? null
    if (
      runtime !== null &&
      listElement !== null &&
      event.target instanceof Node &&
      listElement.contains(event.target)
    ) {
      runtimeHandler(runtime, event)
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
      "data-slot": "systheme-menubar",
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

interface SysthemeMenubarBaseProps extends Omit<
  ComponentProps<typeof Menubar>,
  "className" | "modal" | "ref"
> {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((open: boolean, eventDetails: SysthemeMenubarChangeEventDetails) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?: RefObject<SysthemeMenubarActions | null> | undefined
  readonly modal?: ResponsiveModalProp<SysthemeMenubarSurface> | undefined
  readonly menuLabel?: string | undefined
  readonly showCloseButton?:
    OverlayShowCloseButton<"drawer" | "sheet"> | undefined
  readonly closeIcon?: ReactNode | undefined
  readonly className?: string | undefined
  readonly overlayClassName?: string | undefined
  readonly drawerProps?: SysthemeMenubarDrawerProps | undefined
  readonly initialFocus?: DrawerPrimitive.Popup.Props["initialFocus"]
  readonly finalFocus?: OverlaySurfaceFinalFocus
}

export type SysthemeMenubarProps<TBreakpoint extends string = Breakpoint> =
  SysthemeMenubarBaseProps &
    SheetSurfaceOptInProps<
      "menubar",
      ActionSheetSheetSurfaceAdapter,
      SysthemeMenubarSheetProps,
      TBreakpoint
    >

export function SysthemeMenubar<TBreakpoint extends string = Breakpoint>({
  responsive,
  sheetSurface,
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
}: SysthemeMenubarProps<TBreakpoint>) {
  const popupRef = useRef<HTMLDivElement | null>(null)
  const adaptedContainerRef = useRef<HTMLDivElement | null>(null)
  const mergedAdaptedContainerRef = useMergedRefs<HTMLDivElement>(
    adaptedContainerRef,
    ref,
  )
  const { count: customTriggerCount, register: registerCustomTrigger } =
    useSlotRegistrationCounter()
  const titleStore = useTitleRegistryStore()
  const [leadingSlot, setLeadingSlot] = useState<HTMLDivElement | null>(null)
  const [trailingSlot, setTrailingSlot] = useState<HTMLDivElement | null>(null)
  const [rovingStore] = useState<ActiveOptionStore>(() =>
    createActiveOptionStore(),
  )
  const listRuntimeRef = useRef<ActionSheetListRuntime | null>(null)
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

  const overlay = useAdaptiveOverlay<"menubar", unknown, TBreakpoint>({
    responsive,
    nativeSurface: "menubar",
    allowSheet: sheetSurface !== undefined,
    open: openProp,
    defaultOpen,
    onOpenChange,
    onOpenChangeComplete,
    disabled,
    modal,
    defaultModal: true,
    componentName: "SysthemeMenubar",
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

  const activeSurface: SysthemeMenubarSurface =
    overlay.surface === "sheet" && sheetSurface !== undefined
      ? "sheet"
      : overlay.surface === "menubar"
        ? "menubar"
        : "drawer"
  const activeEdge: EdgeDirection | undefined =
    activeSurface === "menubar" ? undefined : (overlay.edge ?? "bottom")
  const adaptedOpen =
    activeSurface === "menubar" || disabled ? false : overlay.open

  // Reset uncontrolled open state whenever the viewport resolves to native
  // "menubar" so resizing back to an adapted Surface starts closed.
  useIsomorphicLayoutEffect(() => {
    if (activeSurface === "menubar" && !isControlled && overlay.open) {
      overlay.setOpen(false)
    }
  }, [activeSurface, isControlled, overlay])

  useEffect(() => {
    if (
      activeSurface === "menubar" ||
      typeof MutationObserver === "undefined"
    ) {
      return
    }
    const container = adaptedContainerRef.current
    if (container === null) {
      return
    }
    const observer = new MutationObserver(() => {
      syncMenuOrder()
    })
    observer.observe(container, { childList: true, subtree: true })
    return () => {
      observer.disconnect()
    }
  }, [activeSurface, syncMenuOrder])

  const trimmedMenuLabel = menuLabel.trim()
  const hasMenuLabel = trimmedMenuLabel.length > 0
  const effectiveAriaLabel =
    ariaLabelledBy !== undefined ? undefined : ariaLabel
  const menuLabelContextValue = useMemo<SysthemeMenubarMenuLabelContextValue>(
    () => ({
      label: trimmedMenuLabel,
      fallbackAriaLabel: effectiveAriaLabel ?? "Menu",
    }),
    [effectiveAriaLabel, trimmedMenuLabel],
  )

  useEffect(() => {
    if (
      !isDevEnvironment() ||
      activeSurface === "menubar" ||
      !adaptedOpen ||
      hasMenuLabel ||
      effectiveAriaLabel !== undefined ||
      ariaLabelledBy !== undefined
    ) {
      return
    }
    const popup = popupRef.current
    if (popup !== null && !hasAccessibleDialogName(popup)) {
      console.warn(
        "[systheme] SysthemeMenubar: Adapted Drawer/Sheet dialog has no accessible name. Provide `menuLabel`, `aria-label`, `aria-labelledby`, or a <SysthemeMenubarTitle>.",
      )
    }
  }, [
    activeSurface,
    adaptedOpen,
    ariaLabelledBy,
    effectiveAriaLabel,
    hasMenuLabel,
  ])

  const triggerElementRef = useRef<HTMLElement | null>(null)
  const { getTriggerProps } = overlay

  const setTriggerElement = useCallback(
    (element: HTMLElement | null) => {
      triggerElementRef.current = element
      const overlayTriggerRef = getTriggerProps().ref
      if (typeof overlayTriggerRef === "function") {
        overlayTriggerRef(element)
      }
    },
    [getTriggerProps],
  )

  const getTriggerElement = useCallback((): HTMLElement | null => {
    const current = triggerElementRef.current
    return current !== null && current.isConnected ? current : null
  }, [])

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

  const runtimeValue = useMemo<MenubarRuntimeContextValue>(
    () => ({
      surface: activeSurface,
      edge: activeEdge,
      triggerRef: overlay.triggerRef,
      setTriggerElement,
      getTriggerProps: overlay.getTriggerProps,
    }),
    [
      activeEdge,
      activeSurface,
      overlay.getTriggerProps,
      overlay.triggerRef,
      setTriggerElement,
    ],
  )

  const rootProps = overlay.getRootProps()
  const overlayContentProps = overlay.getContentProps({ finalFocus })
  const mergedPopupRef = useMergedRefs<HTMLDivElement>(
    popupRef,
    overlayContentProps.ref as Ref<HTMLDivElement> | undefined,
  )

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
    modal: toBooleanModal(rootProps.modal),
    hasSubmenuOpen: adaptedOpen,
  }

  const resolvedShowCloseButton =
    activeSurface === "menubar"
      ? false
      : resolveOverlayShowCloseButton(showCloseButton, activeSurface)

  const menuSlots = orderedMenuIds.map((menuId) => (
    <MenubarMenuSlot key={menuId} id={menuId} setSlot={setMenuSlot} />
  ))

  let surfaceTree: ReactNode
  if (activeSurface === "menubar") {
    surfaceTree = (
      <Menubar
        ref={ref}
        modal={toBooleanModal(rootProps.modal)}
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
    )
  } else {
    const adaptedContentSharedProps = {
      ref: mergedPopupRef,
      edge: activeEdge,
      open: adaptedOpen,
      modal: rootProps.modal,
      showCloseButton,
      closeIcon,
      defaultAriaLabel: hasMenuLabel ? trimmedMenuLabel : undefined,
      loopFocus,
      componentName: "SysthemeMenubar",
      innerDataSlot: "systheme-menubar-inner",
      bodyDataSlot: "systheme-menubar-body",
      initialFocus,
      finalFocus: overlayContentProps.finalFocus,
      "data-adaptive-swapped": overlayContentProps["data-adaptive-swapped"],
      "aria-label": effectiveAriaLabel,
      "aria-labelledby": ariaLabelledBy,
      className: overlayClassName,
      leadingSlotRef: setLeadingSlot,
      trailingSlotRef: setTrailingSlot,
      titleStore,
      rovingStore,
      listRuntimeRef,
    }

    const adaptedInner = (
      <>
        <ActionSheetSlotsProvider
          leadingSlot={leadingSlot}
          trailingSlot={trailingSlot}
          showCloseButton={resolvedShowCloseButton}
          registerTitle={titleStore.registerTitle}
        >
          <ActionSheetRovingContext value={rovingStore}>
            <SysthemeMenubarTriggerRegistryContext
              value={registerCustomTrigger}
            >
              <SysthemeMenubarMenuOrderContext value={menuOrderRegistry}>
                <SysthemeMenubarAdaptedContainer
                  ref={mergedAdaptedContainerRef}
                  surface={activeSurface}
                  edge={activeEdge!}
                  disabled={disabled}
                  menubarState={adaptedMenubarState}
                  listRuntimeRef={listRuntimeRef}
                  style={style}
                  render={render}
                  className={className}
                  {...props}
                >
                  {children}
                  {customTriggerCount === 0 ? (
                    <MenubarMobileTriggerBase isFallback />
                  ) : null}
                </SysthemeMenubarAdaptedContainer>
              </SysthemeMenubarMenuOrderContext>
            </SysthemeMenubarTriggerRegistryContext>
          </ActionSheetRovingContext>
        </ActionSheetSlotsProvider>
        {activeSurface === "sheet" && sheetSurface !== undefined ? (
          <sheetSurface.Content
            {...adaptedContentSharedProps}
            disablePointerDismissal={Boolean(
              sheetProps?.disablePointerDismissal,
            )}
            getDismissTriggerElement={getTriggerElement}
          >
            {menuSlots}
          </sheetSurface.Content>
        ) : (
          <actionSheetDrawerSurface.Content {...adaptedContentSharedProps}>
            {menuSlots}
          </actionSheetDrawerSurface.Content>
        )}
      </>
    )

    if (activeSurface === "sheet" && sheetSurface !== undefined) {
      const SheetRoot = sheetSurface.Root
      surfaceTree = (
        <SheetRoot
          open={adaptedOpen}
          edge={activeEdge}
          modal={rootProps.modal}
          disabled={disabled}
          isOpenControlled={isControlled}
          sheetProps={sheetProps}
          onOpenChange={rootProps.onOpenChange}
          onOpenChangeComplete={rootProps.onOpenChangeComplete}
          actionsRef={rootProps.actionsRef}
        >
          {adaptedInner}
        </SheetRoot>
      )
    } else {
      const DrawerRoot = actionSheetDrawerSurface.Root
      surfaceTree = (
        <DrawerRoot
          open={adaptedOpen}
          edge={activeEdge}
          modal={rootProps.modal}
          swipeDirection={overlay.drawerSwipeDirection}
          disabled={disabled}
          isOpenControlled={isControlled}
          drawerProps={drawerProps}
          onOpenChange={rootProps.onOpenChange}
          onOpenChangeComplete={rootProps.onOpenChangeComplete}
          actionsRef={rootProps.actionsRef}
        >
          {adaptedInner}
        </DrawerRoot>
      )
    }
  }

  return (
    <SysthemeMenubarMenuLabelContext value={menuLabelContextValue}>
      <SysthemeMenubarRuntimeContext value={runtimeValue}>
        <ActionSheetMenuProvider
          surface={activeSurface}
          edge={activeEdge}
          open={adaptedOpen}
          modal={rootProps.modal}
          isOpenControlled={isControlled}
          loopFocus={loopFocus}
          disabled={disabled}
          setOpen={setOpenGuarded}
          closeAll={closeAll}
          resolveFinalFocus={resolveFinalFocus}
          getTriggerElement={getTriggerElement}
          sheetSurface={sheetSurface ?? null}
        >
          {surfaceTree}
        </ActionSheetMenuProvider>
      </SysthemeMenubarRuntimeContext>
    </SysthemeMenubarMenuLabelContext>
  )
}

export interface SysthemeMenubarMenuProps extends Omit<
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
 * Top-level menu item within `SysthemeMenubar`:
 * - `"menubar"`: delegates to host `MenubarMenu`, explicitly omitting `modal`
 *   so Base UI never emits nested-menu `modal` console warnings.
 * - `"drawer"`: delegates to `ActionSheetDrawerSub` (Depth 1).
 * - `"sheet"`: delegates to opt-in `sheetSurface.Sub` (Depth 1).
 */
export function SysthemeMenubarMenu({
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
}: SysthemeMenubarMenuProps) {
  const menuContext = useOptionalActionSheetMenuStable<SysthemeMenubarSurface>()
  const sheetSurface = useOptionalActionSheetSheetSurface()
  const orderRegistry = use(SysthemeMenubarMenuOrderContext)
  const parentDisabled = useActionSheetMenuDisabled()
  const menuOrderId = useId()
  const surface = menuContext?.state.surface ?? "menubar"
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

  if (surface === "menubar") {
    return (
      <ActionSheetMenuDisabledContext value={effectiveDisabled}>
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
          loopFocus={effectiveLoopFocus}
          highlightItemOnHover={highlightItemOnHover}
          orientation={orientation}
          disabled={effectiveDisabled}
        >
          {children}
        </MenubarMenu>
      </ActionSheetMenuDisabledContext>
    )
  }

  const SubPart =
    surface === "sheet" && sheetSurface !== null
      ? sheetSurface.Sub
      : ActionSheetDrawerSub

  const adaptedSub = (
    <ActionSheetMenuDisabledContext value={effectiveDisabled}>
      <SubPart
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
      </SubPart>
    </ActionSheetMenuDisabledContext>
  )

  if (orderRegistry === null) {
    return adaptedSub
  }

  return (
    <>
      <span
        hidden
        data-menubar-menu-order={menuOrderId}
        ref={attachOrderMarkerRef}
      />
      {menuSlot !== null ? createPortal(adaptedSub, menuSlot) : null}
    </>
  )
}

export type SysthemeMenubarTriggerState = MenuPrimitive.Trigger.State

export interface SysthemeMenubarTriggerProps extends Omit<
  ComponentProps<typeof MenubarTrigger>,
  "className" | "handle" | "payload"
> {
  readonly className?: string | undefined
  readonly inset?: boolean | undefined
}

export function SysthemeMenubarTrigger({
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
}: SysthemeMenubarTriggerProps) {
  const menuContext = useActionSheetMenu<SysthemeMenubarSurface>()
  const sheetSurface = useOptionalActionSheetSheetSurface()
  const parentDisabled = useActionSheetMenuDisabled()
  const effectiveDisabled = parentDisabled || Boolean(disabled)

  if (menuContext.state.surface === "menubar") {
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

  const SubTriggerPart =
    menuContext.state.surface === "sheet" && sheetSurface !== null
      ? sheetSurface.SubTrigger
      : ActionSheetDrawerSubTrigger

  return (
    <SubTriggerPart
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
    </SubTriggerPart>
  )
}

export type SysthemeMenubarContentState = SysthemeMenubarSubContentState

export interface SysthemeMenubarContentProps extends Omit<
  ComponentProps<typeof MenubarContent>,
  "className" | "title" | "style" | "render"
> {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: SysthemeMenubarContentState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, SysthemeMenubarContentState>
    | undefined
  readonly title?: ReactNode | undefined
  readonly backLabel?: string | undefined
}

export function SysthemeMenubarContent({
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
}: SysthemeMenubarContentProps) {
  const menuContext = useActionSheetMenu<SysthemeMenubarSurface>()
  const sheetSurface = useOptionalActionSheetSheetSurface()

  if (menuContext.state.surface === "menubar") {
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

  const SubContentPart =
    menuContext.state.surface === "sheet" && sheetSurface !== null
      ? sheetSurface.SubContent
      : ActionSheetDrawerSubContent

  return (
    <SubContentPart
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
    </SubContentPart>
  )
}

// ---------------------------------------------------------------------------
// Direct tree-shakeable menu sub-parts (0 B when unused)
// ---------------------------------------------------------------------------

function useIsNativeMenubar(): boolean {
  return (
    useActionSheetMenu<SysthemeMenubarSurface>().state.surface === "menubar"
  )
}

export type SysthemeMenubarPortalProps = ComponentProps<typeof MenubarPortal>

export function SysthemeMenubarPortal({
  container,
  keepMounted,
  children,
}: SysthemeMenubarPortalProps) {
  const isNative = useIsNativeMenubar()
  warnDroppedMenuPortalProps(
    "SysthemeMenubarPortal",
    isNative,
    "menubar",
    container,
    keepMounted,
  )
  return <Fragment>{children}</Fragment>
}

export type SysthemeMenubarGroupProps = Omit<
  ComponentProps<typeof MenubarGroup>,
  "className"
> & {
  readonly className?: string | undefined
}

export function SysthemeMenubarGroup({
  className,
  ...props
}: SysthemeMenubarGroupProps) {
  return useIsNativeMenubar() ? (
    <MenubarGroup data-surface="menubar" className={className} {...props} />
  ) : (
    <ActionSheetGroup
      className={className}
      {...(props as ComponentProps<typeof ActionSheetGroup>)}
    />
  )
}

export type SysthemeMenubarLabelProps = Omit<
  ComponentProps<typeof MenubarLabel>,
  "className"
> & {
  readonly className?: string | undefined
}

export function SysthemeMenubarLabel({
  className,
  ...props
}: SysthemeMenubarLabelProps) {
  return useIsNativeMenubar() ? (
    <MenubarLabel data-surface="menubar" className={className} {...props} />
  ) : (
    <ActionSheetLabel
      className={className}
      {...(props as ComponentProps<typeof ActionSheetLabel>)}
    />
  )
}

function resolveActionSheetDataLabel(
  props: Record<string, unknown>,
  label: string | undefined,
): string | undefined {
  return props["data-label"] !== undefined
    ? (props["data-label"] as string)
    : label
}

export type SysthemeMenubarItemProps = Omit<
  ComponentProps<typeof MenubarItem>,
  "className" | "render" | "style"
> & {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: SysthemeMenubarItemState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, SysthemeMenubarItemState>
    | undefined
}

export function SysthemeMenubarItem({
  disabled,
  variant = "default",
  label,
  className,
  ...props
}: SysthemeMenubarItemProps) {
  const isNative = useIsNativeMenubar()
  const effectiveDisabled = useActionSheetMenuDisabled() ? true : disabled

  if (isNative) {
    return (
      <MenubarItem
        data-surface="menubar"
        disabled={effectiveDisabled}
        variant={variant}
        label={label}
        className={cn("any-pointer-coarse:min-h-11", className)}
        {...(props as Omit<
          ComponentProps<typeof MenubarItem>,
          "disabled" | "variant" | "label" | "className"
        >)}
      />
    )
  }

  return (
    <ActionSheetItem
      disabled={effectiveDisabled}
      variant={variant}
      data-label={resolveActionSheetDataLabel(props, label)}
      className={className}
      {...(props as Omit<
        ComponentProps<typeof ActionSheetItem>,
        "disabled" | "variant" | "className"
      >)}
    />
  )
}

export type SysthemeMenubarCheckboxItemProps = Omit<
  ComponentProps<typeof MenubarCheckboxItem>,
  "className" | "render" | "style" | "onCheckedChange"
> & {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: SysthemeMenubarSelectableItemState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, SysthemeMenubarSelectableItemState>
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

export function SysthemeMenubarCheckboxItem({
  disabled,
  label,
  className,
  onCheckedChange,
  ...props
}: SysthemeMenubarCheckboxItemProps) {
  const isNative = useIsNativeMenubar()
  const effectiveDisabled = useActionSheetMenuDisabled() ? true : disabled

  if (isNative) {
    return (
      <MenubarCheckboxItem
        data-surface="menubar"
        disabled={effectiveDisabled}
        label={label}
        onCheckedChange={
          onCheckedChange as ComponentProps<
            typeof MenubarCheckboxItem
          >["onCheckedChange"]
        }
        className={cn("any-pointer-coarse:min-h-11", className)}
        {...(props as Omit<
          ComponentProps<typeof MenubarCheckboxItem>,
          "disabled" | "label" | "className" | "onCheckedChange"
        >)}
      />
    )
  }

  return (
    <ActionSheetCheckboxItem
      disabled={effectiveDisabled}
      data-label={resolveActionSheetDataLabel(props, label)}
      onCheckedChange={onCheckedChange}
      className={className}
      {...(props as Omit<
        ComponentProps<typeof ActionSheetCheckboxItem>,
        "disabled" | "className" | "onCheckedChange"
      >)}
    />
  )
}

type MenubarRadioGroupValue = Parameters<
  NonNullable<ComponentProps<typeof MenubarRadioGroup>["onValueChange"]>
>[0]

export type SysthemeMenubarRadioGroupProps = Omit<
  ComponentProps<typeof MenubarRadioGroup>,
  "className" | "onValueChange"
> & {
  readonly className?: string | undefined
  readonly onValueChange?:
    | ((
        value: MenubarRadioGroupValue,
        eventDetails:
          | MenuPrimitive.RadioGroup.ChangeEventDetails
          | ActionSheetItemChangeEventDetails,
      ) => void)
    | undefined
}

export function SysthemeMenubarRadioGroup({
  disabled,
  className,
  onValueChange,
  ...props
}: SysthemeMenubarRadioGroupProps) {
  const isNative = useIsNativeMenubar()
  const effectiveDisabled = useActionSheetMenuDisabled() ? true : disabled

  if (isNative) {
    return (
      <MenubarRadioGroup
        data-surface="menubar"
        disabled={effectiveDisabled}
        onValueChange={
          onValueChange as ComponentProps<
            typeof MenubarRadioGroup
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
        "disabled" | "onValueChange" | "className"
      >)}
    />
  )
}

export type SysthemeMenubarRadioItemProps = Omit<
  ComponentProps<typeof MenubarRadioItem>,
  "className" | "render" | "style"
> & {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: SysthemeMenubarSelectableItemState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, SysthemeMenubarSelectableItemState>
    | undefined
}

export function SysthemeMenubarRadioItem({
  disabled,
  label,
  className,
  ...props
}: SysthemeMenubarRadioItemProps) {
  const isNative = useIsNativeMenubar()
  const effectiveDisabled = useActionSheetMenuDisabled() ? true : disabled

  if (isNative) {
    return (
      <MenubarRadioItem
        data-surface="menubar"
        disabled={effectiveDisabled}
        label={label}
        className={cn("any-pointer-coarse:min-h-11", className)}
        {...(props as Omit<
          ComponentProps<typeof MenubarRadioItem>,
          "disabled" | "label" | "className"
        >)}
      />
    )
  }

  return (
    <ActionSheetRadioItem
      disabled={effectiveDisabled}
      data-label={resolveActionSheetDataLabel(props, label)}
      className={className}
      {...(props as Omit<
        ComponentProps<typeof ActionSheetRadioItem>,
        "disabled" | "className"
      >)}
    />
  )
}

export type SysthemeMenubarSeparatorProps = Omit<
  ComponentProps<typeof MenubarSeparator>,
  "className"
> & {
  readonly className?: string | undefined
}

export function SysthemeMenubarSeparator({
  className,
  ...props
}: SysthemeMenubarSeparatorProps) {
  return useIsNativeMenubar() ? (
    <MenubarSeparator data-surface="menubar" className={className} {...props} />
  ) : (
    <ActionSheetSeparator
      className={className}
      {...(props as ComponentProps<typeof ActionSheetSeparator>)}
    />
  )
}

export type SysthemeMenubarShortcutProps = ComponentProps<
  typeof MenubarShortcut
>

export function SysthemeMenubarShortcut({
  className,
  ...props
}: SysthemeMenubarShortcutProps) {
  const surface = useActionSheetMenu<SysthemeMenubarSurface>().state.surface
  if (surface === "menubar") {
    return (
      <MenubarShortcut
        data-surface="menubar"
        className={cn("[@media(any-hover:none)]:hidden", className)}
        {...props}
      />
    )
  }
  if (surface === "drawer") {
    return null
  }
  return <ActionSheetShortcut className={className} {...props} />
}

export type SysthemeMenubarSubProps = Omit<
  ComponentProps<typeof MenubarSub>,
  "onOpenChange" | "children"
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
  readonly children?: ReactNode
}

export function SysthemeMenubarSub({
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
}: SysthemeMenubarSubProps) {
  const menuContext = useActionSheetMenu<SysthemeMenubarSurface>()
  const sheetSurface = useOptionalActionSheetSheetSurface()
  const parentDisabled = useActionSheetMenuDisabled()
  const effectiveDisabled = parentDisabled || Boolean(disabled)
  const effectiveLoopFocus = loopFocus ?? menuContext.state.loopFocus

  if (menuContext.state.surface === "menubar") {
    return (
      <ActionSheetMenuDisabledContext value={effectiveDisabled}>
        <MenubarSub
          open={open}
          defaultOpen={defaultOpen}
          disabled={effectiveDisabled}
          loopFocus={effectiveLoopFocus}
          closeParentOnEsc={closeParentOnEsc}
          onOpenChange={
            onOpenChange as ComponentProps<typeof MenubarSub>["onOpenChange"]
          }
          onOpenChangeComplete={onOpenChangeComplete}
          actionsRef={actionsRef}
          {...props}
        >
          {children}
        </MenubarSub>
      </ActionSheetMenuDisabledContext>
    )
  }

  const SubPart =
    menuContext.state.surface === "sheet" && sheetSurface !== null
      ? sheetSurface.Sub
      : ActionSheetDrawerSub

  return (
    <ActionSheetMenuDisabledContext value={effectiveDisabled}>
      <SubPart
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
      </SubPart>
    </ActionSheetMenuDisabledContext>
  )
}

export type SysthemeMenubarSubTriggerProps = Omit<
  ComponentProps<typeof MenubarSubTrigger>,
  "className" | "render" | "style"
> & {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: SysthemeMenubarSubTriggerState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, SysthemeMenubarSubTriggerState>
    | undefined
}

export function SysthemeMenubarSubTrigger({
  disabled,
  inset,
  className,
  ...props
}: SysthemeMenubarSubTriggerProps) {
  const menuContext = useActionSheetMenu<SysthemeMenubarSurface>()
  const sheetSurface = useOptionalActionSheetSheetSurface()
  const parentDisabled = useActionSheetMenuDisabled()
  const effectiveDisabled = parentDisabled ? true : disabled

  if (menuContext.state.surface === "menubar") {
    return (
      <MenubarSubTrigger
        data-surface="menubar"
        disabled={effectiveDisabled}
        inset={inset}
        className={cn("any-pointer-coarse:min-h-11", className)}
        {...(props as Omit<
          ComponentProps<typeof MenubarSubTrigger>,
          "disabled" | "inset" | "className"
        >)}
      />
    )
  }

  const SubTriggerPart =
    menuContext.state.surface === "sheet" && sheetSurface !== null
      ? sheetSurface.SubTrigger
      : ActionSheetDrawerSubTrigger

  return (
    <SubTriggerPart
      disabled={effectiveDisabled}
      inset={inset}
      className={className}
      {...(props as Omit<
        ActionSheetSubTriggerProps,
        "disabled" | "inset" | "className"
      >)}
    />
  )
}

export type SysthemeMenubarSubContentProps = Omit<
  ComponentProps<typeof MenubarSubContent>,
  "className" | "render" | "style" | "title"
> & {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: SysthemeMenubarSubContentState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, SysthemeMenubarSubContentState>
    | undefined
  readonly title?: ReactNode | undefined
  readonly backLabel?: string | undefined
}

export function SysthemeMenubarSubContent({
  title,
  backLabel,
  className,
  ...props
}: SysthemeMenubarSubContentProps) {
  const menuContext = useActionSheetMenu<SysthemeMenubarSurface>()
  const sheetSurface = useOptionalActionSheetSheetSurface()

  if (menuContext.state.surface === "menubar") {
    return (
      <NativeMenuContentSurface
        as={MenubarSubContent}
        data-surface="menubar"
        className={className}
        {...(props as Omit<
          ComponentProps<typeof MenubarSubContent>,
          "className"
        >)}
      />
    )
  }

  const SubContentPart =
    menuContext.state.surface === "sheet" && sheetSurface !== null
      ? sheetSurface.SubContent
      : ActionSheetDrawerSubContent

  return (
    <SubContentPart
      title={title}
      backLabel={backLabel}
      className={className}
      {...(props as Omit<
        ActionSheetSubContentProps,
        "title" | "backLabel" | "className"
      >)}
    />
  )
}

// ---------------------------------------------------------------------------
// Opt-in Action Sheet chrome helpers (return null on "menubar")
// ---------------------------------------------------------------------------

export type SysthemeMenubarHeaderProps = ActionSheetChromeHeaderProps
export type SysthemeMenubarTitleProps = ActionSheetChromeTitleProps
export type SysthemeMenubarDescriptionProps = ActionSheetChromeDescriptionProps
export type SysthemeMenubarFooterProps = ActionSheetChromeFooterProps
export type SysthemeMenubarCloseProps = ActionSheetChromeCloseProps

function useMenubarAdaptedChrome(): {
  readonly isNative: boolean
  readonly useSheet: boolean
  readonly sheetSurface: ActionSheetSheetSurfaceAdapter | null
} {
  const surface = useActionSheetMenu<SysthemeMenubarSurface>().state.surface
  const sheetSurface = useOptionalActionSheetSheetSurface()
  return {
    isNative: surface === "menubar",
    useSheet: surface === "sheet" && sheetSurface !== null,
    sheetSurface,
  }
}

export function SysthemeMenubarHeader(props: SysthemeMenubarHeaderProps) {
  const { isNative, useSheet, sheetSurface } = useMenubarAdaptedChrome()
  if (isNative) return null
  const Part = useSheet ? sheetSurface!.Header : ActionSheetDrawerHeader
  return <Part {...props} />
}

export function SysthemeMenubarTitle(props: SysthemeMenubarTitleProps) {
  const { isNative, useSheet, sheetSurface } = useMenubarAdaptedChrome()
  if (isNative) return null
  const Part = useSheet ? sheetSurface!.Title : ActionSheetDrawerTitle
  return <Part {...props} />
}

export function SysthemeMenubarDescription(
  props: SysthemeMenubarDescriptionProps,
) {
  const { isNative, useSheet, sheetSurface } = useMenubarAdaptedChrome()
  if (isNative) return null
  const Part = useSheet
    ? sheetSurface!.Description
    : ActionSheetDrawerDescription
  return <Part {...props} />
}

export function SysthemeMenubarFooter(props: SysthemeMenubarFooterProps) {
  const { isNative, useSheet, sheetSurface } = useMenubarAdaptedChrome()
  if (isNative) return null
  const Part = useSheet ? sheetSurface!.Footer : ActionSheetDrawerFooter
  return <Part {...props} />
}

export function SysthemeMenubarClose(props: SysthemeMenubarCloseProps) {
  const { isNative, useSheet, sheetSurface } = useMenubarAdaptedChrome()
  if (isNative) return null
  const Part = useSheet ? sheetSurface!.Close : ActionSheetDrawerClose
  return <Part {...props} />
}
