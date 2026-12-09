"use client"

import {
  Fragment,
  use,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  type ComponentProps,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type TouchEvent,
  type TouchEventHandler,
} from "react"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import type { ContextMenu as ContextMenuPrimitive } from "@base-ui/react/context-menu"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { mergeProps } from "@base-ui/react/merge-props"
import type {
  BaseUIEvent,
  ComponentRenderFn,
  HTMLProps,
} from "@base-ui/react/types"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import { MoreVerticalIcon } from "lucide-react"

import {
  ActionSheetMenuDisabledContext,
  ActionSheetMenuProvider,
  NativeMenuContentSurface,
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
  resolveNativeButton,
} from "@/components/ui/action-sheet-items"
import { Button } from "@/components/ui/button"
import {
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
  type ContextMenuPortal,
} from "@/components/ui/context-menu"
import {
  SysthemeContextMenuOpenSourceContext,
  useSysthemeContextMenuConfig,
  useSysthemeContextMenuInternalActions,
  useSysthemeContextMenuInternalState,
  type ContextMenuHighlightEventDetails,
  type SysthemeContextMenuMobileTriggerState,
  type SysthemeContextMenuMobileTriggerVisibility,
  type SysthemeContextMenuPopupState,
  type SysthemeContextMenuPositioningProps,
  type SysthemeContextMenuSurface,
  type SysthemeContextMenuTriggerState,
} from "@/components/ui/systheme-context-menu-core"
import type {
  OverlayShowCloseButton,
  OverlaySurfaceFinalFocus,
} from "@/lib/overlay-surface-contract"
import { useMergedRefs } from "@/lib/react-utils"
import type {
  OverlayModalMode,
  ResolvedSurfaceVariant,
} from "@/lib/responsive-engine"

export {
  SysthemeContextMenu,
  type SysthemeContextMenuActions,
  type SysthemeContextMenuChangeEventDetails,
  type SysthemeContextMenuDrawerProps,
  type SysthemeContextMenuMobileTriggerState,
  type SysthemeContextMenuMobileTriggerVisibility,
  type SysthemeContextMenuOpenSource,
  type SysthemeContextMenuPopupState,
  type SysthemeContextMenuPositioningProps,
  type SysthemeContextMenuProps,
  type SysthemeContextMenuSheetProps,
  type SysthemeContextMenuSurface,
  type SysthemeContextMenuTransitionStatus,
  type SysthemeContextMenuTriggerState,
} from "@/components/ui/systheme-context-menu-core"

export interface SysthemeContextMenuItemState {
  readonly disabled: boolean
}

export interface SysthemeContextMenuSelectableItemState {
  readonly checked: boolean
  readonly disabled: boolean
}

export interface SysthemeContextMenuSubTriggerState {
  readonly open: boolean
  readonly disabled: boolean
}

export interface SysthemeContextMenuSubContentState {
  readonly open: boolean
  readonly nested: boolean
}

const TRIGGER_OPEN_STATE_MAPPING = {
  open(value: boolean) {
    return value ? { "data-popup-open": "" } : null
  },
}

const MOBILE_TRIGGER_HIT_AREA_CLASS =
  "relative any-pointer-coarse:min-h-11 any-pointer-coarse:min-w-11 after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-x-1/2 after:-translate-y-1/2 after:content-['']"

const MOBILE_TRIGGER_STATE_CLOSED: SysthemeContextMenuMobileTriggerState =
  /*#__PURE__*/ Object.freeze({ open: false, disabled: false })
const MOBILE_TRIGGER_STATE_CLOSED_DISABLED: SysthemeContextMenuMobileTriggerState =
  /*#__PURE__*/ Object.freeze({ open: false, disabled: true })
const MOBILE_TRIGGER_STATE_OPEN: SysthemeContextMenuMobileTriggerState =
  /*#__PURE__*/ Object.freeze({ open: true, disabled: false })
const MOBILE_TRIGGER_STATE_OPEN_DISABLED: SysthemeContextMenuMobileTriggerState =
  /*#__PURE__*/ Object.freeze({ open: true, disabled: true })

function getMobileTriggerState(
  open: boolean,
  disabled: boolean,
): SysthemeContextMenuMobileTriggerState {
  if (open) {
    return disabled
      ? MOBILE_TRIGGER_STATE_OPEN_DISABLED
      : MOBILE_TRIGGER_STATE_OPEN
  }
  return disabled
    ? MOBILE_TRIGGER_STATE_CLOSED_DISABLED
    : MOBILE_TRIGGER_STATE_CLOSED
}

const TOUCH_CONTEXT_MENU_FALLBACK_MS = 100

const ADAPTED_MENU_ITEM_SELECTOR =
  '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]'

function findEnabledAdaptedMenuItem(
  container: HTMLElement | null,
  target: EventTarget | null,
): HTMLElement | null {
  if (
    container === null ||
    !(target instanceof Node) ||
    !container.contains(target)
  ) {
    return null
  }
  const targetElement =
    target instanceof Element ? target : target.parentElement
  const item = targetElement?.closest<HTMLElement>(ADAPTED_MENU_ITEM_SELECTOR)
  if (item === null || item === undefined || !container.contains(item)) {
    return null
  }
  if (
    item.hasAttribute("disabled") ||
    item.getAttribute("aria-disabled") === "true" ||
    item.hasAttribute("data-disabled")
  ) {
    return null
  }
  return item
}

function getAdaptedMenuItemLabel(item: HTMLElement): string | undefined {
  const explicit = item.getAttribute("data-label")?.trim()
  if (explicit !== undefined && explicit.length > 0) {
    return explicit
  }
  const text = item.textContent?.trim()
  return text !== undefined && text.length > 0 ? text : undefined
}

function useAdaptedHighlightBridge({
  open,
  highlightItemOnHover,
  notifyItemHighlighted,
  onFocus,
  onBlur,
  onKeyDownCapture,
  onPointerDownCapture,
  onPointerMove,
  onPointerLeave,
}: {
  readonly open: boolean
  readonly highlightItemOnHover: boolean
  readonly notifyItemHighlighted: (
    item: HTMLElement | undefined,
    details: ContextMenuHighlightEventDetails,
  ) => void
  readonly onFocus: ((event: FocusEvent<HTMLDivElement>) => void) | undefined
  readonly onBlur: ((event: FocusEvent<HTMLDivElement>) => void) | undefined
  readonly onKeyDownCapture:
    ((event: KeyboardEvent<HTMLDivElement>) => void) | undefined
  readonly onPointerDownCapture:
    ((event: PointerEvent<HTMLDivElement>) => void) | undefined
  readonly onPointerMove:
    ((event: PointerEvent<HTMLDivElement>) => void) | undefined
  readonly onPointerLeave:
    ((event: PointerEvent<HTMLDivElement>) => void) | undefined
}) {
  const lastHighlightedRef = useRef<{
    readonly item: HTMLElement | null
    readonly reason: ContextMenuHighlightEventDetails["reason"] | null
  }>({ item: null, reason: null })
  const lastKeyEventRef = useRef<globalThis.KeyboardEvent | null>(null)

  const clearHighlightOnClose = useEffectEvent(() => {
    if (lastHighlightedRef.current.item !== null) {
      lastHighlightedRef.current = { item: null, reason: null }
      notifyItemHighlighted(undefined, {
        reason: "none",
        event: new Event("close"),
        label: undefined,
      })
    }
    lastKeyEventRef.current = null
  })

  useEffect(() => {
    if (!open) {
      clearHighlightOnClose()
    }
  }, [open])

  const emitHighlight = (
    nextItem: HTMLElement | null,
    details: ContextMenuHighlightEventDetails,
  ) => {
    if (
      lastHighlightedRef.current.item === nextItem &&
      (nextItem === null ||
        lastHighlightedRef.current.reason === details.reason)
    ) {
      return
    }
    lastHighlightedRef.current = {
      item: nextItem,
      reason: nextItem === null ? null : details.reason,
    }
    notifyItemHighlighted(nextItem ?? undefined, details)
  }

  const handleKeyDownCapture = (event: KeyboardEvent<HTMLDivElement>) => {
    lastKeyEventRef.current = event.nativeEvent
    onKeyDownCapture?.(event)
  }

  const handleFocus = (event: FocusEvent<HTMLDivElement>) => {
    onFocus?.(event)
    const item = findEnabledAdaptedMenuItem(event.currentTarget, event.target)
    if (item === null) {
      return
    }
    const keyEvent = lastKeyEventRef.current
    lastKeyEventRef.current = null
    const label = getAdaptedMenuItemLabel(item)
    if (keyEvent !== null) {
      emitHighlight(item, { reason: "keyboard", event: keyEvent, label })
    } else {
      emitHighlight(item, {
        reason: "none",
        event: event.nativeEvent,
        label,
      })
    }
  }

  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    onBlur?.(event)
    const nextTarget = event.relatedTarget
    if (
      nextTarget instanceof Node &&
      event.currentTarget.contains(nextTarget)
    ) {
      return
    }
    emitHighlight(null, {
      reason: "none",
      event: event.nativeEvent,
      label: undefined,
    })
  }

  const handlePointerDownCapture = (event: PointerEvent<HTMLDivElement>) => {
    lastKeyEventRef.current = null
    onPointerDownCapture?.(event)
  }

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    lastKeyEventRef.current = null
    onPointerMove?.(event)
    if (!highlightItemOnHover || event.pointerType === "touch") {
      return
    }
    const item = findEnabledAdaptedMenuItem(event.currentTarget, event.target)
    if (item !== null) {
      emitHighlight(item, {
        reason: "pointer",
        event: event.nativeEvent,
        label: getAdaptedMenuItemLabel(item),
      })
    }
  }

  const handlePointerLeave = (event: PointerEvent<HTMLDivElement>) => {
    onPointerLeave?.(event)
    if (!highlightItemOnHover || event.pointerType === "touch") {
      return
    }
    emitHighlight(null, {
      reason: "pointer",
      event: event.nativeEvent,
      label: undefined,
    })
  }

  return {
    "data-highlight-on-hover": highlightItemOnHover ? undefined : "false",
    onKeyDownCapture: handleKeyDownCapture,
    onPointerDownCapture: handlePointerDownCapture,
    onFocus: handleFocus,
    onBlur: handleBlur,
    onPointerMove: handlePointerMove,
    onPointerLeave: handlePointerLeave,
  }
}

function isTouchOriginatedContextMenu(
  nativeEvent: globalThis.MouseEvent,
  isTouchActive: boolean,
  lastTouchEndTime: number,
): boolean {
  if ("pointerType" in nativeEvent) {
    const pointerType = (nativeEvent as globalThis.PointerEvent).pointerType
    if (pointerType === "touch") {
      return true
    }
    if (pointerType === "mouse" || pointerType === "pen") {
      return false
    }
  }
  const sourceCapabilities = (
    nativeEvent as globalThis.MouseEvent & {
      readonly sourceCapabilities?: { readonly firesTouchEvents?: boolean }
    }
  ).sourceCapabilities
  if (sourceCapabilities?.firesTouchEvents === true) {
    return true
  }
  if (isTouchActive) {
    return true
  }
  return (
    nativeEvent.button !== 2 &&
    lastTouchEndTime > 0 &&
    Date.now() - lastTouchEndTime < TOUCH_CONTEXT_MENU_FALLBACK_MS
  )
}

export interface SysthemeContextMenuTriggerProps extends Omit<
  ContextMenuPrimitive.Trigger.Props,
  | "className"
  | "style"
  | "render"
  | "ref"
  | "onContextMenu"
  | "onTouchStart"
  | "onTouchEnd"
  | "onTouchCancel"
> {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: SysthemeContextMenuTriggerState) => CSSProperties | undefined)
    | undefined
  readonly onContextMenu?:
    ((event: MouseEvent<HTMLDivElement>) => void) | undefined
  readonly onTouchStart?: TouchEventHandler<HTMLDivElement> | undefined
  readonly onTouchEnd?: TouchEventHandler<HTMLDivElement> | undefined
  readonly onTouchCancel?: TouchEventHandler<HTMLDivElement> | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, SysthemeContextMenuTriggerState>
    | undefined
}

function SysthemeContextMenuAdaptedTrigger({
  className,
  style,
  render,
  onContextMenu,
  onTouchStart,
  onTouchEnd,
  onTouchCancel,
  ref,
  ...props
}: SysthemeContextMenuTriggerProps) {
  const menuContext = useActionSheetMenu<SysthemeContextMenuSurface>()
  const isDisabled = useActionSheetMenuDisabled()
  const internalActions = useSysthemeContextMenuInternalActions()
  const isTouchActiveRef = useRef(false)
  const lastTouchEndTimeRef = useRef(0)

  const mergedTriggerRef = useMergedRefs<HTMLDivElement>(
    internalActions.setTriggerElement as Ref<HTMLDivElement>,
    ref,
  )

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    isTouchActiveRef.current = true
    onTouchStart?.(event)
  }

  const handleTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    isTouchActiveRef.current = false
    lastTouchEndTimeRef.current = Date.now()
    onTouchEnd?.(event)
  }

  const handleTouchCancel = (event: TouchEvent<HTMLDivElement>) => {
    isTouchActiveRef.current = false
    lastTouchEndTimeRef.current = Date.now()
    onTouchCancel?.(event)
  }

  const handleAdaptedContextMenu = (event: MouseEvent<HTMLDivElement>) => {
    onContextMenu?.(event)
    if (
      event.defaultPrevented ||
      isDisabled ||
      isTouchOriginatedContextMenu(
        event.nativeEvent,
        isTouchActiveRef.current,
        lastTouchEndTimeRef.current,
      )
    ) {
      return
    }
    event.preventDefault()
    internalActions.openFromAdaptedContextMenu(
      event.nativeEvent,
      event.currentTarget,
    )
  }

  const resolvedEdge =
    menuContext.state.surface === "context-menu"
      ? undefined
      : menuContext.state.edge
  const triggerState: SysthemeContextMenuTriggerState = {
    open: menuContext.state.open,
  }

  return useRender<SysthemeContextMenuTriggerState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    ref: mergedTriggerRef,
    state: triggerState,
    stateAttributesMapping: TRIGGER_OPEN_STATE_MAPPING,
    props: {
      "data-slot": "context-menu-trigger",
      "data-surface": menuContext.state.surface,
      "data-edge": resolvedEdge,
      className: cn("select-auto", className),
      style: typeof style === "function" ? style(triggerState) : style,
      ...props,
      onTouchStart: handleTouchStart,
      onTouchEnd: handleTouchEnd,
      onTouchCancel: handleTouchCancel,
      onContextMenu: handleAdaptedContextMenu,
    },
  })
}

export function SysthemeContextMenuTrigger({
  className,
  style,
  render,
  onContextMenu,
  onTouchStart,
  onTouchEnd,
  onTouchCancel,
  ref,
  ...props
}: SysthemeContextMenuTriggerProps) {
  const menuContext = useActionSheetMenu<SysthemeContextMenuSurface>()
  const isDisabled = useActionSheetMenuDisabled()
  const internalActions = useSysthemeContextMenuInternalActions()
  const isTouchActiveRef = useRef(false)
  const lastTouchEndTimeRef = useRef(0)

  const mergedTriggerRef = useMergedRefs<HTMLDivElement>(
    internalActions.setTriggerElement as Ref<HTMLDivElement>,
    ref,
  )

  if (menuContext.state.surface !== "context-menu") {
    return (
      <SysthemeContextMenuAdaptedTrigger
        ref={ref}
        className={className}
        style={style}
        render={render}
        onContextMenu={onContextMenu}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchCancel}
        {...props}
      />
    )
  }

  const nativeStyle: ContextMenuPrimitive.Trigger.Props["style"] =
    typeof style === "function"
      ? // eslint-disable-next-line shadcn/no-inline-styles -- ADR-0003: neutralize Base UI ContextMenuTrigger's hardcoded inline WebkitTouchCallout: "none" on iOS Safari.
        (triggerState) => ({
          WebkitTouchCallout: "default",
          ...style(triggerState),
        })
      : {
          // eslint-disable-next-line shadcn/no-inline-styles -- ADR-0003: neutralize Base UI ContextMenuTrigger's hardcoded inline WebkitTouchCallout: "none" on iOS Safari.
          WebkitTouchCallout: "default",
          ...style,
        }

  return (
    <ContextMenuTrigger
      ref={mergedTriggerRef}
      data-surface="context-menu"
      className={cn("select-auto", className)}
      style={nativeStyle}
      render={render}
      onTouchStart={(event) => {
        isTouchActiveRef.current = true
        onTouchStart?.(event)
        // Neutralize Base UI's 500ms touch long-press timer; mobile access uses MobileTrigger.
        event.preventBaseUIHandler()
      }}
      onTouchEnd={(event) => {
        isTouchActiveRef.current = false
        lastTouchEndTimeRef.current = Date.now()
        onTouchEnd?.(event)
      }}
      onTouchCancel={(event) => {
        isTouchActiveRef.current = false
        lastTouchEndTimeRef.current = Date.now()
        onTouchCancel?.(event)
      }}
      onContextMenu={(event) => {
        onContextMenu?.(event)
        if (
          isTouchOriginatedContextMenu(
            event.nativeEvent,
            isTouchActiveRef.current,
            lastTouchEndTimeRef.current,
          )
        ) {
          event.preventBaseUIHandler()
          if (!isDisabled) {
            event.nativeEvent.stopPropagation()
            if (
              event.nativeEvent.currentTarget ===
              event.currentTarget?.ownerDocument
            ) {
              event.nativeEvent.stopImmediatePropagation()
            }
          }
        }
      }}
      {...props}
    />
  )
}

export interface SysthemeContextMenuMobileTriggerProps extends Omit<
  ComponentProps<"button">,
  "className" | "onClick" | "onKeyDown" | "ref"
> {
  readonly ref?: Ref<HTMLButtonElement> | undefined
  readonly visibility?: SysthemeContextMenuMobileTriggerVisibility | undefined
  readonly nativeButton?: boolean | undefined
  readonly className?: string | undefined
  readonly onClick?:
    ((event: BaseUIEvent<MouseEvent<HTMLButtonElement>>) => void) | undefined
  readonly onKeyDown?:
    ((event: BaseUIEvent<KeyboardEvent<HTMLButtonElement>>) => void) | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, SysthemeContextMenuMobileTriggerState>
    | undefined
}

export function SysthemeContextMenuMobileTrigger({
  visibility = "auto",
  disabled: disabledProp,
  nativeButton,
  type,
  role: roleProp,
  tabIndex: tabIndexProp,
  className,
  children,
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  onClick,
  onKeyDown,
  render,
  ref,
  ...props
}: SysthemeContextMenuMobileTriggerProps) {
  const menuContext = useActionSheetMenu<SysthemeContextMenuSurface>()
  const parentDisabled = useActionSheetMenuDisabled()
  const internalState = useSysthemeContextMenuInternalState()
  const internalActions = useSysthemeContextMenuInternalActions()

  const isDisabled = Boolean(disabledProp || parentDisabled)
  const isExpanded =
    menuContext.state.surface !== "context-menu"
      ? menuContext.state.open
      : internalState.fallbackOpen
  const isIconOnly = children === undefined && render === undefined
  const useCssCoarseOnly =
    visibility === "coarse" ||
    (visibility === "auto" && menuContext.state.surface === "context-menu")

  const resolvedAriaLabel =
    ariaLabelProp !== undefined
      ? ariaLabelProp
      : isIconOnly && ariaLabelledByProp === undefined
        ? "Open menu"
        : undefined

  const mergedMobileTriggerRef = useMergedRefs<HTMLElement>(
    internalActions.setMobileTriggerElement,
    ref as Ref<HTMLElement> | undefined,
  )

  const activateMobileTrigger = (event: MouseEvent<HTMLElement>) => {
    if (isDisabled || event.defaultPrevented) {
      return
    }
    if (isExpanded) {
      internalActions.closeAll()
    } else {
      internalActions.openFromMobileTrigger(
        event.nativeEvent,
        event.currentTarget,
      )
    }
  }

  const handleDefaultButtonClick = (
    event: BaseUIEvent<MouseEvent<HTMLButtonElement>>,
  ) => {
    if (isDisabled) {
      event.preventDefault()
      return
    }
    onClick?.(event)
    if (!event.defaultPrevented && !event.baseUIHandlerPrevented) {
      activateMobileTrigger(event)
    }
  }

  const triggerState = getMobileTriggerState(isExpanded, isDisabled)
  const resolvedCustomRender = useMemo(() => {
    if (typeof render !== "function") {
      return render
    }
    return (buttonProps: HTMLProps) => render(buttonProps, triggerState)
  }, [render, triggerState])

  const defaultContent = isIconOnly ? (
    <MoreVerticalIcon aria-hidden="true" />
  ) : (
    children
  )
  const customChildrenProps = children !== undefined ? { children } : {}
  const visibilityClass = useCssCoarseOnly
    ? "hidden any-pointer-coarse:inline-flex"
    : "inline-flex"

  const ariaProps = {
    ...(resolvedAriaLabel !== undefined
      ? { "aria-label": resolvedAriaLabel }
      : {}),
    ...(ariaLabelledByProp !== undefined
      ? { "aria-labelledby": ariaLabelledByProp }
      : {}),
  }

  if (render !== undefined) {
    const resolvedNativeButton = resolveNativeButton(render, nativeButton)

    const internalProps: HTMLProps & Record<string, unknown> = {
      "data-slot": "context-menu-mobile-trigger",
      "data-context-menu-part": "mobile-trigger",
      "data-surface": menuContext.state.surface,
      "data-visibility": visibility,
      ...(isExpanded ? { "data-popup-open": "" } : {}),
      "aria-haspopup": "dialog",
      ...(isExpanded
        ? { "aria-expanded": true as const }
        : { "aria-expanded": false as const }),
      ...(roleProp !== undefined ? { role: roleProp } : {}),
      ...(tabIndexProp !== undefined ? { tabIndex: tabIndexProp } : {}),
      ...(type !== undefined ? { type } : {}),
      ...ariaProps,
      onClick: activateMobileTrigger,
    }

    const consumerProps: HTMLProps = {
      ...(props as HTMLProps),
      ...(onClick !== undefined
        ? { onClick: onClick as HTMLProps["onClick"] }
        : {}),
      ...(onKeyDown !== undefined
        ? { onKeyDown: onKeyDown as HTMLProps["onKeyDown"] }
        : {}),
    }

    const mergedProps = mergeProps(internalProps, consumerProps)

    return (
      <ButtonPrimitive
        {...(mergedProps as ComponentProps<typeof ButtonPrimitive>)}
        ref={mergedMobileTriggerRef}
        disabled={isDisabled}
        nativeButton={resolvedNativeButton}
        render={resolvedCustomRender}
        className={cn(
          MOBILE_TRIGGER_HIT_AREA_CLASS,
          useCssCoarseOnly && "hidden any-pointer-coarse:inline-flex",
          className,
        )}
        {...customChildrenProps}
      />
    )
  }

  return (
    <Button
      ref={mergedMobileTriggerRef as Ref<HTMLButtonElement>}
      type={type ?? "button"}
      role={roleProp}
      tabIndex={tabIndexProp}
      variant="ghost"
      size={isIconOnly ? "icon" : "default"}
      disabled={isDisabled}
      data-slot="context-menu-mobile-trigger"
      data-context-menu-part="mobile-trigger"
      data-surface={menuContext.state.surface}
      data-visibility={visibility}
      data-popup-open={isExpanded ? "" : undefined}
      aria-haspopup="dialog"
      aria-expanded={isExpanded}
      className={cn(MOBILE_TRIGGER_HIT_AREA_CLASS, visibilityClass, className)}
      onClick={handleDefaultButtonClick}
      onKeyDown={onKeyDown}
      {...ariaProps}
      {...props}
    >
      {defaultContent}
    </Button>
  )
}

export interface SysthemeContextMenuContentProps
  extends
    Omit<ComponentProps<"div">, "className" | "style" | "ref">,
    SysthemeContextMenuPositioningProps {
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
    | ((state: SysthemeContextMenuPopupState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, SysthemeContextMenuPopupState>
    | undefined
}

type SysthemeContextMenuAdaptedContentProps = Omit<
  SysthemeContextMenuContentProps,
  keyof SysthemeContextMenuPositioningProps
> & {
  readonly surface?: "drawer" | "sheet" | undefined
  readonly edge?: ResolvedSurfaceVariant<"drawer" | "sheet">["edge"] | undefined
  readonly openOverride?: boolean | undefined
  readonly modalOverride?: OverlayModalMode | undefined
}

function SysthemeContextMenuAdaptedContent({
  surface: surfaceProp,
  edge: edgeProp,
  openOverride,
  modalOverride,
  onFocus,
  onBlur,
  onKeyDownCapture,
  onPointerDownCapture,
  onPointerMove,
  onPointerLeave,
  children,
  ...props
}: SysthemeContextMenuAdaptedContentProps) {
  const menuContext = useActionSheetMenu<SysthemeContextMenuSurface>()
  const sheetSurface = useOptionalActionSheetSheetSurface()
  const config = useSysthemeContextMenuConfig()
  const internalActions = useSysthemeContextMenuInternalActions()
  const resolvedOpen = openOverride ?? menuContext.state.open
  const resolvedSurface =
    surfaceProp ?? (menuContext.state.surface === "sheet" ? "sheet" : "drawer")
  const highlightBridgeProps = useAdaptedHighlightBridge({
    open: resolvedOpen,
    highlightItemOnHover: config.highlightItemOnHover,
    notifyItemHighlighted: internalActions.notifyAdaptedItemHighlighted,
    onFocus,
    onBlur,
    onKeyDownCapture,
    onPointerDownCapture,
    onPointerMove,
    onPointerLeave,
  })

  const sharedContentProps = {
    edge: edgeProp ?? menuContext.state.edge,
    open: resolvedOpen,
    modal: modalOverride ?? menuContext.state.modal,
    componentName: "SysthemeContextMenu",
    innerDataSlot: "systheme-context-menu-inner",
    bodyDataSlot: "systheme-context-menu-body",
    ...props,
    ...highlightBridgeProps,
  }

  if (resolvedSurface === "sheet" && sheetSurface !== null) {
    const SheetContentPart = sheetSurface.Content
    return (
      <SheetContentPart
        {...sharedContentProps}
        disablePointerDismissal={Boolean(
          config.sheetProps?.disablePointerDismissal,
        )}
        getDismissTriggerElement={menuContext.meta.getTriggerElement}
      >
        {children}
      </SheetContentPart>
    )
  }

  const DrawerContentPart = actionSheetDrawerSurface.Content
  return (
    <DrawerContentPart {...sharedContentProps}>{children}</DrawerContentPart>
  )
}

function SysthemeContextMenuFallbackContent(
  props: Omit<
    SysthemeContextMenuContentProps,
    keyof SysthemeContextMenuPositioningProps
  >,
) {
  const menuContext = useActionSheetMenu<SysthemeContextMenuSurface>()
  const sheetSurface = useOptionalActionSheetSheetSurface()
  const config = useSysthemeContextMenuConfig()
  const parentDisabled = useActionSheetMenuDisabled()
  const internalState = useSysthemeContextMenuInternalState()
  const internalActions = useSysthemeContextMenuInternalActions()

  const fallbackSurface = internalState.fallbackResolved
  const fallbackOpen = internalState.fallbackOpen

  const contentNode = (
    <SysthemeContextMenuAdaptedContent
      surface={fallbackSurface.surface}
      edge={fallbackSurface.edge}
      openOverride={fallbackOpen}
      modalOverride={internalState.fallbackModal}
      {...props}
    />
  )

  let rootTree: ReactNode
  if (fallbackSurface.surface === "sheet" && sheetSurface !== null) {
    const SheetRoot = sheetSurface.Root
    rootTree = (
      <SheetRoot
        open={fallbackOpen}
        edge={fallbackSurface.edge}
        modal={internalState.fallbackModal}
        disabled={parentDisabled}
        isOpenControlled={config.isOpenControlled}
        sheetProps={config.sheetProps}
        onOpenChange={internalActions.handleAdaptedOpenChange}
        onOpenChangeComplete={internalActions.handleFallbackOpenChangeComplete}
        actionsRef={internalActions.fallbackActionsRef}
      >
        {contentNode}
      </SheetRoot>
    )
  } else {
    const DrawerRoot = actionSheetDrawerSurface.Root
    rootTree = (
      <DrawerRoot
        open={fallbackOpen}
        edge={fallbackSurface.edge}
        modal={internalState.fallbackModal}
        swipeDirection={
          fallbackSurface.surface === "drawer"
            ? fallbackSurface.swipeDirection
            : undefined
        }
        disabled={parentDisabled}
        isOpenControlled={config.isOpenControlled}
        drawerProps={config.drawerProps}
        onOpenChange={internalActions.handleAdaptedOpenChange}
        onOpenChangeComplete={internalActions.handleFallbackOpenChangeComplete}
        actionsRef={internalActions.fallbackActionsRef}
      >
        {contentNode}
      </DrawerRoot>
    )
  }

  return (
    <ActionSheetMenuProvider
      surface={fallbackSurface.surface}
      edge={fallbackSurface.edge}
      open={fallbackOpen}
      modal={internalState.fallbackModal}
      isOpenControlled={config.isOpenControlled}
      loopFocus={config.loopFocus}
      disabled={parentDisabled}
      setOpen={menuContext.actions.setOpen}
      closeAll={internalActions.closeAll}
      resolveFinalFocus={menuContext.meta.resolveFinalFocus}
      getTriggerElement={menuContext.meta.getTriggerElement}
      sheetSurface={sheetSurface}
    >
      {rootTree}
    </ActionSheetMenuProvider>
  )
}

export function SysthemeContextMenuContent({
  align = "start",
  alignOffset = 4,
  side = "right",
  sideOffset = 0,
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
}: SysthemeContextMenuContentProps) {
  const menuContext = useActionSheetMenu<SysthemeContextMenuSurface>()
  const openSource = use(SysthemeContextMenuOpenSourceContext)

  if (
    menuContext.state.surface === "context-menu" &&
    openSource === "context-menu"
  ) {
    const contextMenuAriaProps = {
      ...(ariaLabel !== undefined ? { "aria-label": ariaLabel } : {}),
      ...(ariaLabelledBy !== undefined
        ? { "aria-labelledby": ariaLabelledBy }
        : {}),
    }

    return (
      <NativeMenuContentSurface
        as={ContextMenuContent}
        ref={ref}
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        finalFocus={menuContext.meta.resolveFinalFocus(finalFocus)}
        data-surface="context-menu"
        className={className}
        style={style}
        render={render}
        {...contextMenuAriaProps}
        {...props}
      >
        {children}
      </NativeMenuContentSurface>
    )
  }

  const ContentComponent =
    menuContext.state.surface === "context-menu"
      ? SysthemeContextMenuFallbackContent
      : SysthemeContextMenuAdaptedContent

  return (
    <ContentComponent
      ref={ref}
      showCloseButton={showCloseButton}
      closeIcon={closeIcon}
      defaultAriaLabel={defaultAriaLabel}
      initialFocus={initialFocus}
      finalFocus={finalFocus}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      className={className}
      style={style}
      render={render}
      {...props}
    >
      {children}
    </ContentComponent>
  )
}

// ---------------------------------------------------------------------------
// Direct tree-shakeable context-menu sub-parts (0 B on flat menus)
// ---------------------------------------------------------------------------

function useIsNativeContextMenu(): boolean {
  const menuContext = useActionSheetMenu<SysthemeContextMenuSurface>()
  const openSource = use(SysthemeContextMenuOpenSourceContext)
  return (
    menuContext.state.surface === "context-menu" &&
    openSource === "context-menu"
  )
}

export type SysthemeContextMenuPortalProps = ComponentProps<
  typeof ContextMenuPortal
>

export function SysthemeContextMenuPortal({
  container,
  keepMounted,
  children,
}: SysthemeContextMenuPortalProps) {
  const isNative = useIsNativeContextMenu()
  warnDroppedMenuPortalProps(
    "SysthemeContextMenuPortal",
    isNative,
    "context-menu",
    container,
    keepMounted,
  )
  return <Fragment>{children}</Fragment>
}

export type SysthemeContextMenuGroupProps = Omit<
  ComponentProps<typeof ContextMenuGroup>,
  "className"
> & {
  readonly className?: string | undefined
}

export function SysthemeContextMenuGroup({
  className,
  ...props
}: SysthemeContextMenuGroupProps) {
  if (useIsNativeContextMenu()) {
    return (
      <ContextMenuGroup
        data-surface="context-menu"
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

export type SysthemeContextMenuLabelProps = Omit<
  ComponentProps<typeof ContextMenuLabel>,
  "className"
> & {
  readonly className?: string | undefined
}

export function SysthemeContextMenuLabel({
  className,
  ...props
}: SysthemeContextMenuLabelProps) {
  if (useIsNativeContextMenu()) {
    return (
      <ContextMenuLabel
        data-surface="context-menu"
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

export type SysthemeContextMenuItemProps = Omit<
  ComponentProps<typeof ContextMenuItem>,
  "className" | "render" | "style"
> & {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: SysthemeContextMenuItemState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, SysthemeContextMenuItemState>
    | undefined
}

export function SysthemeContextMenuItem({
  disabled,
  variant = "default",
  label,
  className,
  ...props
}: SysthemeContextMenuItemProps) {
  const isNative = useIsNativeContextMenu()
  const parentDisabled = useActionSheetMenuDisabled()
  const effectiveDisabled = parentDisabled ? true : disabled

  if (isNative) {
    return (
      <ContextMenuItem
        data-surface="context-menu"
        disabled={effectiveDisabled}
        variant={variant}
        label={label}
        className={cn("any-pointer-coarse:min-h-11", className)}
        {...(props as Omit<
          ComponentProps<typeof ContextMenuItem>,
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

export type SysthemeContextMenuCheckboxItemProps = Omit<
  ComponentProps<typeof ContextMenuCheckboxItem>,
  "className" | "render" | "style" | "onCheckedChange"
> & {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((
        state: SysthemeContextMenuSelectableItemState,
      ) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, SysthemeContextMenuSelectableItemState>
    | undefined
  readonly onCheckedChange?:
    | ((
        checked: boolean,
        eventDetails:
          | ContextMenuPrimitive.CheckboxItem.ChangeEventDetails
          | ActionSheetItemChangeEventDetails,
      ) => void)
    | undefined
}

export function SysthemeContextMenuCheckboxItem({
  disabled,
  label,
  className,
  onCheckedChange,
  ...props
}: SysthemeContextMenuCheckboxItemProps) {
  const isNative = useIsNativeContextMenu()
  const parentDisabled = useActionSheetMenuDisabled()
  const effectiveDisabled = parentDisabled ? true : disabled

  if (isNative) {
    return (
      <ContextMenuCheckboxItem
        data-surface="context-menu"
        disabled={effectiveDisabled}
        label={label}
        onCheckedChange={
          onCheckedChange as ComponentProps<
            typeof ContextMenuCheckboxItem
          >["onCheckedChange"]
        }
        className={cn("any-pointer-coarse:min-h-11", className)}
        {...(props as Omit<
          ComponentProps<typeof ContextMenuCheckboxItem>,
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

type ContextMenuRadioGroupValue = Parameters<
  NonNullable<ComponentProps<typeof ContextMenuRadioGroup>["onValueChange"]>
>[0]

export type SysthemeContextMenuRadioGroupProps = Omit<
  ComponentProps<typeof ContextMenuRadioGroup>,
  "className" | "onValueChange"
> & {
  readonly className?: string | undefined
  readonly onValueChange?:
    | ((
        value: ContextMenuRadioGroupValue,
        eventDetails:
          | ContextMenuPrimitive.RadioGroup.ChangeEventDetails
          | ActionSheetItemChangeEventDetails,
      ) => void)
    | undefined
}

export function SysthemeContextMenuRadioGroup({
  disabled,
  className,
  onValueChange,
  ...props
}: SysthemeContextMenuRadioGroupProps) {
  const isNative = useIsNativeContextMenu()
  const parentDisabled = useActionSheetMenuDisabled()
  const effectiveDisabled = parentDisabled ? true : disabled

  if (isNative) {
    return (
      <ContextMenuRadioGroup
        data-surface="context-menu"
        disabled={effectiveDisabled}
        onValueChange={
          onValueChange as ComponentProps<
            typeof ContextMenuRadioGroup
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

export type SysthemeContextMenuRadioItemProps = Omit<
  ComponentProps<typeof ContextMenuRadioItem>,
  "className" | "render" | "style"
> & {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((
        state: SysthemeContextMenuSelectableItemState,
      ) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, SysthemeContextMenuSelectableItemState>
    | undefined
}

export function SysthemeContextMenuRadioItem({
  disabled,
  label,
  className,
  ...props
}: SysthemeContextMenuRadioItemProps) {
  const isNative = useIsNativeContextMenu()
  const parentDisabled = useActionSheetMenuDisabled()
  const effectiveDisabled = parentDisabled ? true : disabled

  if (isNative) {
    return (
      <ContextMenuRadioItem
        data-surface="context-menu"
        disabled={effectiveDisabled}
        label={label}
        className={cn("any-pointer-coarse:min-h-11", className)}
        {...(props as Omit<
          ComponentProps<typeof ContextMenuRadioItem>,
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

export type SysthemeContextMenuSeparatorProps = Omit<
  ComponentProps<typeof ContextMenuSeparator>,
  "className"
> & {
  readonly className?: string | undefined
}

export function SysthemeContextMenuSeparator({
  className,
  ...props
}: SysthemeContextMenuSeparatorProps) {
  if (useIsNativeContextMenu()) {
    return (
      <ContextMenuSeparator
        data-surface="context-menu"
        className={className}
        {...props}
      />
    )
  }
  return <ActionSheetSeparator className={className} {...props} />
}

export type SysthemeContextMenuShortcutProps = Omit<
  ComponentProps<typeof ContextMenuShortcut>,
  "className"
> & {
  readonly className?: string | undefined
}

export function SysthemeContextMenuShortcut({
  className,
  ...props
}: SysthemeContextMenuShortcutProps) {
  if (useIsNativeContextMenu()) {
    return (
      <ContextMenuShortcut
        data-surface="context-menu"
        className={cn("[@media(any-hover:none)]:hidden", className)}
        {...props}
      />
    )
  }
  return <ActionSheetShortcut className={className} {...props} />
}

export type SysthemeContextMenuSubProps = Omit<
  ComponentProps<typeof ContextMenuSub>,
  "onOpenChange"
> & {
  readonly id?: string | undefined
  readonly title?: ReactNode | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails:
          | ContextMenuPrimitive.SubmenuRoot.ChangeEventDetails
          | ActionSheetSubChangeEventDetails,
      ) => void)
    | undefined
}

export function SysthemeContextMenuSub({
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
}: SysthemeContextMenuSubProps) {
  const isNative = useIsNativeContextMenu()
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
      <ContextMenuSub
        open={open}
        defaultOpen={defaultOpen}
        disabled={effectiveDisabled}
        loopFocus={effectiveLoopFocus}
        closeParentOnEsc={effectiveCloseParentOnEsc}
        onOpenChange={
          onOpenChange as ComponentProps<typeof ContextMenuSub>["onOpenChange"]
        }
        onOpenChangeComplete={onOpenChangeComplete}
        actionsRef={actionsRef}
        {...props}
      >
        {wrappedChildren}
      </ContextMenuSub>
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

export type SysthemeContextMenuSubTriggerProps = Omit<
  ComponentProps<typeof ContextMenuSubTrigger>,
  "className" | "render" | "style"
> & {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: SysthemeContextMenuSubTriggerState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, SysthemeContextMenuSubTriggerState>
    | undefined
}

export function SysthemeContextMenuSubTrigger({
  disabled,
  label,
  openOnHover,
  delay,
  closeDelay,
  className,
  ...props
}: SysthemeContextMenuSubTriggerProps) {
  const isNative = useIsNativeContextMenu()
  const menuContext = useOptionalActionSheetMenuStable()
  const sheetSurface = useOptionalActionSheetSheetSurface()
  const parentDisabled = useActionSheetMenuDisabled()
  const effectiveDisabled = parentDisabled ? true : disabled

  if (isNative) {
    return (
      <ContextMenuSubTrigger
        data-surface="context-menu"
        disabled={effectiveDisabled}
        label={label}
        openOnHover={openOnHover}
        delay={delay}
        closeDelay={closeDelay}
        className={cn("any-pointer-coarse:min-h-11", className)}
        {...(props as Omit<
          ComponentProps<typeof ContextMenuSubTrigger>,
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

export type SysthemeContextMenuSubContentProps = Omit<
  ComponentProps<typeof ContextMenuSubContent>,
  "className" | "render" | "style" | "title"
> & {
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: SysthemeContextMenuSubContentState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, SysthemeContextMenuSubContentState>
    | undefined
  readonly title?: ReactNode | undefined
  readonly backLabel?: string | undefined
  readonly loopFocus?: boolean | undefined
}

export function SysthemeContextMenuSubContent({
  align = "start",
  alignOffset = 4,
  side = "inline-end",
  sideOffset = 0,
  title,
  backLabel,
  loopFocus,
  className,
  ...props
}: SysthemeContextMenuSubContentProps) {
  const isNative = useIsNativeContextMenu()
  const menuContext = useOptionalActionSheetMenuStable()
  const sheetSurface = useOptionalActionSheetSheetSurface()

  if (isNative) {
    return (
      <ContextMenuSubContent
        data-surface="context-menu"
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        className={cn(
          "motion-reduce:animate-none motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none motion-reduce:transition-none motion-reduce:duration-0 shadow-lg",
          className,
        )}
        {...(props as Omit<
          ComponentProps<typeof ContextMenuSubContent>,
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

export type SysthemeContextMenuHeaderProps = Omit<
  ActionSheetChromeHeaderProps,
  "edge"
>

export function SysthemeContextMenuHeader(
  props: SysthemeContextMenuHeaderProps,
) {
  const isNative = useIsNativeContextMenu()
  const menuContext = useOptionalActionSheetMenuStable()
  const sheetSurface = useOptionalActionSheetSheetSurface()
  if (isNative) {
    return null
  }
  if (menuContext?.state.surface === "sheet" && sheetSurface !== null) {
    const SheetHeaderPart = sheetSurface.Header
    return <SheetHeaderPart {...props} />
  }
  return <ActionSheetDrawerHeader {...props} />
}

export type SysthemeContextMenuTitleProps = Omit<
  ActionSheetChromeTitleProps,
  "edge"
>

export function SysthemeContextMenuTitle(props: SysthemeContextMenuTitleProps) {
  const isNative = useIsNativeContextMenu()
  const menuContext = useOptionalActionSheetMenuStable()
  const sheetSurface = useOptionalActionSheetSheetSurface()
  if (isNative) {
    return null
  }
  if (menuContext?.state.surface === "sheet" && sheetSurface !== null) {
    const SheetTitlePart = sheetSurface.Title
    return <SheetTitlePart {...props} />
  }
  return <ActionSheetDrawerTitle {...props} />
}

export type SysthemeContextMenuDescriptionProps = Omit<
  ActionSheetChromeDescriptionProps,
  "edge"
>

export function SysthemeContextMenuDescription(
  props: SysthemeContextMenuDescriptionProps,
) {
  const isNative = useIsNativeContextMenu()
  const menuContext = useOptionalActionSheetMenuStable()
  const sheetSurface = useOptionalActionSheetSheetSurface()
  if (isNative) {
    return null
  }
  if (menuContext?.state.surface === "sheet" && sheetSurface !== null) {
    const SheetDescriptionPart = sheetSurface.Description
    return <SheetDescriptionPart {...props} />
  }
  return <ActionSheetDrawerDescription {...props} />
}

export type SysthemeContextMenuFooterProps = Omit<
  ActionSheetChromeFooterProps,
  "edge"
>

export function SysthemeContextMenuFooter(
  props: SysthemeContextMenuFooterProps,
) {
  const isNative = useIsNativeContextMenu()
  const menuContext = useOptionalActionSheetMenuStable()
  const sheetSurface = useOptionalActionSheetSheetSurface()
  if (isNative) {
    return null
  }
  if (menuContext?.state.surface === "sheet" && sheetSurface !== null) {
    const SheetFooterPart = sheetSurface.Footer
    return <SheetFooterPart {...props} />
  }
  return <ActionSheetDrawerFooter {...props} />
}

export type SysthemeContextMenuCloseProps = Omit<
  ActionSheetChromeCloseProps,
  "edge"
>

export function SysthemeContextMenuClose(props: SysthemeContextMenuCloseProps) {
  const isNative = useIsNativeContextMenu()
  const menuContext = useOptionalActionSheetMenuStable()
  const sheetSurface = useOptionalActionSheetSheetSurface()
  if (isNative) {
    return null
  }
  if (menuContext?.state.surface === "sheet" && sheetSurface !== null) {
    const SheetClosePart = sheetSurface.Close
    return <SheetClosePart {...props} />
  }
  return <ActionSheetDrawerClose {...props} />
}
