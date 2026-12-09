"use client"

import {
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
  ActionSheetSurfaceContent,
  ResponsiveAdaptedMenuRoot,
  resolveNativeButton,
  useResponsiveMenuDisabled,
} from "@/components/ui/responsive-action-sheet"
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
  useMergedRefs,
  useResponsiveOverlayActions,
  useResponsiveOverlayOpen,
  useResponsiveOverlaySurface,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveShowCloseButton,
} from "@/components/ui/responsive-overlay"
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
  const surfaceState = useResponsiveOverlaySurface<SysthemeContextMenuSurface>()
  const open = useResponsiveOverlayOpen()
  const { actions } = useResponsiveOverlayActions()
  const isDisabled = useResponsiveMenuDisabled()
  const internalActions = useSysthemeContextMenuInternalActions()
  const isTouchActiveRef = useRef(false)
  const lastTouchEndTimeRef = useRef(0)

  const mergedTriggerRef = useMergedRefs(actions.setTriggerElement, ref)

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
    surfaceState.resolved.surface === "context-menu"
      ? undefined
      : surfaceState.resolved.edge
  const triggerState: SysthemeContextMenuTriggerState = { open }

  return useRender<SysthemeContextMenuTriggerState, HTMLDivElement>({
    defaultTagName: "div",
    render,
    ref: mergedTriggerRef,
    state: triggerState,
    stateAttributesMapping: TRIGGER_OPEN_STATE_MAPPING,
    props: {
      "data-slot": "context-menu-trigger",
      "data-surface": surfaceState.resolved.surface,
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
  const surfaceState = useResponsiveOverlaySurface<SysthemeContextMenuSurface>()
  const { actions } = useResponsiveOverlayActions()
  const isDisabled = useResponsiveMenuDisabled()
  const isTouchActiveRef = useRef(false)
  const lastTouchEndTimeRef = useRef(0)

  const mergedTriggerRef = useMergedRefs(actions.setTriggerElement, ref)

  if (surfaceState.resolved.surface !== "context-menu") {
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
            // Stop the native event from reaching Base UI's document-level contextmenu
            // bubble listener (which calls preventDefault() on trigger targets) while
            // leaving defaultPrevented false so the browser's touch callout stays intact.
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

/**
 * Explicit discoverable touch/keyboard Action Sheet trigger (`⋮`, `>= 44×44px`
 * coarse touch hit target, default `aria-label="Open menu"`):
 * - `visibility="auto"` (default): CSS-first `hidden any-pointer-coarse:inline-flex`
 *   on `"context-menu"` and visible `inline-flex` on adapted Drawer/Sheet
 *   Surfaces for zero SSR flash.
 * - `visibility="always"`: visible across all Surfaces and pointer types.
 * - `visibility="coarse"`: CSS-first `hidden any-pointer-coarse:inline-flex`
 *   across all Surfaces.
 * - Stamps `data-slot="context-menu-mobile-trigger"` and enforces `>= 44×44px`
 *   coarse hit area (`any-pointer-coarse:min-h-11 any-pointer-coarse:min-w-11`
 *   plus centered `::after` hit pad) on both default and custom-`render`
 *   branches while preserving compact fine-pointer sizing.
 * - Toggles closed on second click when already expanded (e.g. `modal={false}`).
 */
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
  const surfaceState = useResponsiveOverlaySurface<SysthemeContextMenuSurface>()
  const open = useResponsiveOverlayOpen()
  const parentDisabled = useResponsiveMenuDisabled()
  const internalState = useSysthemeContextMenuInternalState()
  const internalActions = useSysthemeContextMenuInternalActions()

  const isDisabled = Boolean(disabledProp || parentDisabled)
  const isExpanded =
    surfaceState.surface !== "context-menu" ? open : internalState.fallbackOpen
  const isIconOnly = children === undefined && render === undefined
  const useCssCoarseOnly =
    visibility === "coarse" ||
    (visibility === "auto" && surfaceState.surface === "context-menu")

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
      "data-surface": surfaceState.surface,
      "data-visibility": visibility,
      "data-popup-open": isExpanded ? "" : undefined,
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
      data-surface={surfaceState.surface}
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
    ResponsiveShowCloseButton<"drawer" | "sheet"> | undefined
  readonly closeIcon?: ReactNode | undefined
  readonly defaultAriaLabel?: string | undefined
  readonly initialFocus?: DrawerPrimitive.Popup.Props["initialFocus"]
  readonly finalFocus?: ResponsiveOverlayFinalFocus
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
  surface,
  edge,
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
  const overlayOpen = useResponsiveOverlayOpen()
  const config = useSysthemeContextMenuConfig()
  const internalActions = useSysthemeContextMenuInternalActions()
  const resolvedOpen = openOverride ?? overlayOpen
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

  return (
    <ActionSheetSurfaceContent
      surface={surface}
      edge={edge}
      open={openOverride}
      modal={modalOverride}
      componentName="SysthemeContextMenu"
      innerDataSlot="systheme-context-menu-inner"
      bodyDataSlot="systheme-context-menu-body"
      {...props}
      {...highlightBridgeProps}
    >
      {children}
    </ActionSheetSurfaceContent>
  )
}

function SysthemeContextMenuFallbackContent(
  props: Omit<
    SysthemeContextMenuContentProps,
    keyof SysthemeContextMenuPositioningProps
  >,
) {
  const config = useSysthemeContextMenuConfig()
  const parentDisabled = useResponsiveMenuDisabled()
  const internalState = useSysthemeContextMenuInternalState()
  const internalActions = useSysthemeContextMenuInternalActions()

  const fallbackSurface = internalState.fallbackResolved
  const fallbackOpen = internalState.fallbackOpen

  return (
    <ResponsiveAdaptedMenuRoot
      overlayContextValue={internalState.fallbackOverlayContextValue}
      surface={fallbackSurface.surface}
      edge={fallbackSurface.edge}
      open={fallbackOpen}
      isOpenControlled={config.isOpenControlled}
      modal={internalState.fallbackModal}
      swipeDirection={
        fallbackSurface.surface === "drawer"
          ? fallbackSurface.swipeDirection
          : undefined
      }
      loopFocus={config.loopFocus}
      disabled={parentDisabled}
      closeAll={internalActions.closeAll}
      drilldownController={internalActions.drilldownController}
      drawerProps={config.drawerProps}
      sheetProps={config.sheetProps}
      onDrawerOpenChange={internalActions.handleFallbackDrawerOpenChange}
      onSheetOpenChange={internalActions.handleFallbackSheetOpenChange}
      onOpenChangeComplete={internalActions.handleFallbackOpenChangeComplete}
      actionsRef={internalActions.fallbackActionsRef}
      snapPointsProps={internalState.fallbackSnapPointsProps}
    >
      <SysthemeContextMenuAdaptedContent
        surface={fallbackSurface.surface}
        edge={fallbackSurface.edge}
        openOverride={fallbackOpen}
        modalOverride={internalState.fallbackModal}
        {...props}
      />
    </ResponsiveAdaptedMenuRoot>
  )
}

/**
 * Adaptive content container for `SysthemeContextMenu`:
 * - `"context-menu"` + right-click: delegates to host `ContextMenuContent`.
 * - `"context-menu"` + `MobileTrigger` / programmatic open: mounts a controlled
 *   non-remounting fallback Action Sheet portal (`Drawer` or `Sheet`) so
 *   `Trigger` children never unmount and the menu never anchors at `(0, 0)`.
 * - `"drawer"` & `"sheet"`: delegates to `ActionSheetSurfaceContent`.
 */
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
  const surfaceState = useResponsiveOverlaySurface<SysthemeContextMenuSurface>()
  const { meta } = useResponsiveOverlayActions()
  const openSource = use(SysthemeContextMenuOpenSourceContext)

  if (
    surfaceState.surface === "context-menu" &&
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
        finalFocus={meta.resolveFinalFocus(finalFocus)}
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
    surfaceState.surface === "context-menu"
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

function useIsNativeContextMenu(): boolean {
  const surfaceState = useResponsiveOverlaySurface<SysthemeContextMenuSurface>()
  const openSource = use(SysthemeContextMenuOpenSourceContext)
  return (
    surfaceState.surface === "context-menu" && openSource === "context-menu"
  )
}

const CONTEXT_MENU_PART_CONFIG: ResponsiveMenuPartConfig<"context-menu"> = {
  nativeSurface: "context-menu",
  displayNamePrefix: "SysthemeContextMenu",
  useIsNative: useIsNativeContextMenu,
  defaultSubContentAlignOffset: 4,
  nativeSubContentClassName: "shadow-lg",
}

export const SysthemeContextMenuPortal =
  /*#__PURE__*/ createResponsiveMenuPortal<
    ComponentProps<typeof ContextMenuPortal>
  >(CONTEXT_MENU_PART_CONFIG)
export const SysthemeContextMenuGroup = /*#__PURE__*/ createResponsiveMenuGroup(
  CONTEXT_MENU_PART_CONFIG,
  ContextMenuGroup,
)
export const SysthemeContextMenuLabel = /*#__PURE__*/ createResponsiveMenuLabel(
  CONTEXT_MENU_PART_CONFIG,
  ContextMenuLabel,
)
export const SysthemeContextMenuItem = /*#__PURE__*/ createResponsiveMenuItem(
  CONTEXT_MENU_PART_CONFIG,
  ContextMenuItem,
)
export const SysthemeContextMenuCheckboxItem =
  /*#__PURE__*/ createResponsiveMenuCheckboxItem(
    CONTEXT_MENU_PART_CONFIG,
    ContextMenuCheckboxItem,
  )
export const SysthemeContextMenuRadioGroup =
  /*#__PURE__*/ createResponsiveMenuRadioGroup(
    CONTEXT_MENU_PART_CONFIG,
    ContextMenuRadioGroup,
  )
export const SysthemeContextMenuRadioItem =
  /*#__PURE__*/ createResponsiveMenuRadioItem(
    CONTEXT_MENU_PART_CONFIG,
    ContextMenuRadioItem,
  )
export const SysthemeContextMenuSeparator =
  /*#__PURE__*/ createResponsiveMenuSeparator(
    CONTEXT_MENU_PART_CONFIG,
    ContextMenuSeparator,
  )
export const SysthemeContextMenuShortcut =
  /*#__PURE__*/ createResponsiveMenuShortcut(
    CONTEXT_MENU_PART_CONFIG,
    ContextMenuShortcut,
  )
export const SysthemeContextMenuSub = /*#__PURE__*/ createResponsiveMenuSub(
  CONTEXT_MENU_PART_CONFIG,
  ContextMenuSub,
)
export const SysthemeContextMenuSubTrigger =
  /*#__PURE__*/ createResponsiveMenuSubTrigger(
    CONTEXT_MENU_PART_CONFIG,
    ContextMenuSubTrigger,
  )
export const SysthemeContextMenuSubContent =
  /*#__PURE__*/ createResponsiveMenuSubContent(
    CONTEXT_MENU_PART_CONFIG,
    ContextMenuSubContent,
  )
export const SysthemeContextMenuHeader =
  /*#__PURE__*/ createResponsiveMenuHeader(CONTEXT_MENU_PART_CONFIG)
export const SysthemeContextMenuTitle = /*#__PURE__*/ createResponsiveMenuTitle(
  CONTEXT_MENU_PART_CONFIG,
)
export const SysthemeContextMenuDescription =
  /*#__PURE__*/ createResponsiveMenuDescription(CONTEXT_MENU_PART_CONFIG)
export const SysthemeContextMenuFooter =
  /*#__PURE__*/ createResponsiveMenuFooter(CONTEXT_MENU_PART_CONFIG)
export const SysthemeContextMenuClose = /*#__PURE__*/ createResponsiveMenuClose(
  CONTEXT_MENU_PART_CONFIG,
)

export type SysthemeContextMenuPortalProps = ComponentProps<
  typeof SysthemeContextMenuPortal
>
export type SysthemeContextMenuGroupProps = ComponentProps<
  typeof SysthemeContextMenuGroup
>
export type SysthemeContextMenuLabelProps = ComponentProps<
  typeof SysthemeContextMenuLabel
>
export type SysthemeContextMenuItemState = ResponsiveMenuItemState
export type SysthemeContextMenuSelectableItemState =
  ResponsiveMenuSelectableItemState
export type SysthemeContextMenuSubTriggerState = ResponsiveMenuSubTriggerState
export type SysthemeContextMenuSubContentState = ResponsiveMenuSubContentState
export type SysthemeContextMenuItemProps = ComponentProps<
  typeof SysthemeContextMenuItem
>
export type SysthemeContextMenuCheckboxItemProps = ComponentProps<
  typeof SysthemeContextMenuCheckboxItem
>
export type SysthemeContextMenuRadioGroupProps = ComponentProps<
  typeof SysthemeContextMenuRadioGroup
>
export type SysthemeContextMenuRadioItemProps = ComponentProps<
  typeof SysthemeContextMenuRadioItem
>
export type SysthemeContextMenuSeparatorProps = ComponentProps<
  typeof SysthemeContextMenuSeparator
>
export type SysthemeContextMenuShortcutProps = ComponentProps<
  typeof SysthemeContextMenuShortcut
>
export type SysthemeContextMenuSubProps = ComponentProps<
  typeof SysthemeContextMenuSub
>
export type SysthemeContextMenuSubTriggerProps = ComponentProps<
  typeof SysthemeContextMenuSubTrigger
>
export type SysthemeContextMenuSubContentProps = ComponentProps<
  typeof SysthemeContextMenuSubContent
>
export type SysthemeContextMenuHeaderProps = ResponsiveMenuHeaderProps
export type SysthemeContextMenuTitleProps = ResponsiveMenuTitleProps
export type SysthemeContextMenuDescriptionProps = ResponsiveMenuDescriptionProps
export type SysthemeContextMenuFooterProps = ResponsiveMenuFooterProps
export type SysthemeContextMenuCloseProps = ResponsiveMenuCloseProps
