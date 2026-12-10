"use client"

import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type RefObject,
} from "react"
import { Toolbar as ToolbarPrimitive } from "@base-ui/react/toolbar"
import { cn } from "cn"

import { Badge } from "@/components/ui/badge"
import { type Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useVirtualKeyboard } from "@/hooks/use-virtual-keyboard"
import {
  isEditableEventTarget,
  useCommandShortcut,
} from "@/lib/keyboard-shortcut-store"
import {
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useRequiredContext,
} from "@/lib/react-utils"

export type ActionBarPosition = "bottom" | "top"
export type ActionBarAnchor = "center" | "start" | "end"
export type ActionBarOpenChangeReason =
  "clear-button" | "escape-key" | "imperative-action"

export interface ActionBarChangeEventDetails {
  readonly reason: ActionBarOpenChangeReason
  readonly event: Event
  readonly cancel: () => void
  readonly allowPropagation: () => void
  readonly isCanceled: boolean
  readonly isPropagationAllowed: boolean
}

export interface ActionBarAnnouncements {
  readonly opened?: string
  readonly closed?: string
  readonly countChanged?: (count: number) => string
}

export type ActionBarAnnouncementsProp = boolean | ActionBarAnnouncements

export interface ActionBarActions {
  readonly setOpen: (
    open: boolean,
    reason?: ActionBarOpenChangeReason,
    nativeEvent?: Event,
  ) => boolean
  readonly dismiss: (
    reason?: ActionBarOpenChangeReason,
    nativeEvent?: Event,
  ) => boolean
}

type WithClassName<T> = Omit<T, "className"> & { readonly className?: string }
type ButtonStyledProps<T> = WithClassName<T> &
  Pick<ComponentProps<typeof Button>, "variant" | "size">

interface ActionBarConfigValue {
  readonly position: ActionBarPosition
  readonly anchor: ActionBarAnchor
  readonly orientation: ToolbarPrimitive.Root.Orientation
  readonly disabled: boolean
  readonly loopFocus: boolean
  readonly closeOnEscape: boolean
  readonly announceCountChange: (text: string, count?: number) => void
}

const DEFAULT_OPENED_MSG = "Selection actions available"
const DEFAULT_CLOSED_MSG = "Selection cleared"
const TOUCH_TARGET_CLASS =
  "relative after:content-none after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-x-1/2 after:-translate-y-1/2 pointer-coarse:after:content-['']"
const OPEN_POPUP_SELECTOR =
  '[data-open]:not([hidden]):is([role="dialog"],[role="alertdialog"],[role="menu"],[role="listbox"],[data-slot="dropdown-menu-content"],[data-slot="drawer-popup"],[data-slot="sheet-content"],[data-slot="popover-content"])'

const ANCHOR_CLASSES: Readonly<Record<ActionBarAnchor, string>> =
  /*#__PURE__*/ Object.freeze({
    center: "left-1/2 -translate-x-1/2",
    start:
      "start-[calc(var(--action-bar-offset,0.75rem)+env(safe-area-inset-left,0px))]",
    end: "end-[calc(var(--action-bar-offset,0.75rem)+env(safe-area-inset-right,0px))]",
  })

const POSITION_CLASSES: Readonly<Record<ActionBarPosition, string>> =
  /*#__PURE__*/ Object.freeze({
    bottom:
      "bottom-[calc(var(--action-bar-offset,0.75rem)+max(env(safe-area-inset-bottom,0px),var(--visual-viewport-offset,0px)))]",
    top: "top-[calc(var(--action-bar-offset,0.75rem)+env(safe-area-inset-top,0px))]",
  })

const ActionBarOpenContext = /*#__PURE__*/ createContext<boolean | null>(null)
const ActionBarConfigContext =
  /*#__PURE__*/ createContext<ActionBarConfigValue | null>(null)
const ActionBarActionsContext =
  /*#__PURE__*/ createContext<ActionBarActions | null>(null)

function createChangeDetails(
  reason: ActionBarOpenChangeReason,
  nativeEvent?: Event,
): ActionBarChangeEventDetails {
  let canceled = false
  let propagationAllowed = false
  return {
    reason,
    event: nativeEvent ?? new Event("change"),
    cancel: () => {
      canceled = true
    },
    allowPropagation: () => {
      propagationAllowed = true
    },
    get isCanceled() {
      return canceled
    },
    get isPropagationAllowed() {
      return propagationAllowed
    },
  }
}

function useActionBarFocusRestoration(
  open: boolean,
  barRef: RefObject<HTMLDivElement | null>,
): void {
  const lastExternalRef = useRef<HTMLElement | null>(null)
  const prevOpenRef = useRef(open)

  useIsomorphicLayoutEffect(() => {
    if (!open || typeof document === "undefined") return
    const doc = barRef.current?.ownerDocument ?? document
    const isExternal = (node: unknown): node is HTMLElement =>
      node instanceof HTMLElement &&
      node.isConnected &&
      node !== doc.body &&
      node !== doc.documentElement &&
      !barRef.current?.contains(node)

    if (isExternal(doc.activeElement)) {
      lastExternalRef.current = doc.activeElement
    }
    const onFocusIn = (e: FocusEvent) => {
      if (barRef.current?.contains(e.target as Node | null)) {
        if (isExternal(e.relatedTarget)) {
          lastExternalRef.current = e.relatedTarget
        }
      } else if (
        doc.querySelector(OPEN_POPUP_SELECTOR) === null &&
        isExternal(e.target)
      ) {
        lastExternalRef.current = e.target
      }
    }
    doc.addEventListener("focusin", onFocusIn, true)
    return () => doc.removeEventListener("focusin", onFocusIn, true)
  }, [barRef, open])

  useIsomorphicLayoutEffect(() => {
    const wasOpen = prevOpenRef.current
    prevOpenRef.current = open
    if (!wasOpen || open) return
    const active = barRef.current?.ownerDocument.activeElement ?? null
    const fallback = lastExternalRef.current
    lastExternalRef.current = null
    if (barRef.current?.contains(active)) {
      if (fallback?.isConnected) fallback.focus({ preventScroll: true })
      else if (active instanceof HTMLElement) active.blur()
    }
  }, [barRef, open])
}

export function useActionBarOpen(): boolean {
  return useRequiredContext(
    ActionBarOpenContext,
    "useActionBarOpen",
    "<ActionBar>",
  )
}

export function useActionBarActions(): ActionBarActions {
  return useRequiredContext(
    ActionBarActionsContext,
    "useActionBarActions",
    "<ActionBar>",
  )
}

export interface ActionBarProps {
  readonly open?: boolean
  readonly defaultOpen?: boolean
  readonly onOpenChange?: (
    open: boolean,
    eventDetails: ActionBarChangeEventDetails,
  ) => void
  readonly position?: ActionBarPosition
  readonly anchor?: ActionBarAnchor
  readonly orientation?: ToolbarPrimitive.Root.Orientation
  readonly disabled?: boolean
  readonly loopFocus?: boolean
  readonly closeOnEscape?: boolean
  readonly announcements?: ActionBarAnnouncementsProp
  readonly children?: ReactNode
}

export function ActionBar({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  position = "bottom",
  anchor = "center",
  orientation = "horizontal",
  disabled = false,
  loopFocus = true,
  closeOnEscape = true,
  announcements,
  children,
}: ActionBarProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen)
  const isControlled = openProp !== undefined
  const isOpen = isControlled ? openProp : uncontrolledOpen
  const ann = typeof announcements === "object" ? announcements : undefined
  const announcementsEnabled = announcements !== false
  const openedMsg = ann?.opened ?? DEFAULT_OPENED_MSG
  const closedMsg = ann?.closed ?? DEFAULT_CLOSED_MSG
  const countChanged = ann?.countChanged

  const liveRegionRef = useRef<HTMLSpanElement | null>(null)
  const runtimeRef = useRef({
    isControlled,
    isOpen,
    onOpenChange,
    lastOpen: isOpen,
    openTransitioned: false,
    announcementsEnabled,
    countChanged,
  })

  useIsomorphicLayoutEffect(() => {
    const prevOpen = runtimeRef.current.lastOpen
    runtimeRef.current = {
      isControlled,
      isOpen,
      onOpenChange,
      lastOpen: isOpen,
      openTransitioned: announcementsEnabled && prevOpen !== isOpen,
      announcementsEnabled,
      countChanged,
    }
    if (announcementsEnabled && prevOpen !== isOpen && liveRegionRef.current) {
      liveRegionRef.current.textContent = isOpen ? openedMsg : closedMsg
    }
  }, [
    announcementsEnabled,
    closedMsg,
    countChanged,
    isControlled,
    isOpen,
    onOpenChange,
    openedMsg,
  ])

  useEffect(() => {
    runtimeRef.current.openTransitioned = false
  }, [isOpen])

  const setOpen = useCallback(
    (
      nextOpen: boolean,
      reason: ActionBarOpenChangeReason = "imperative-action",
      nativeEvent?: Event,
    ): boolean => {
      const rt = runtimeRef.current
      if (nextOpen === rt.isOpen) return false
      const details = createChangeDetails(reason, nativeEvent)
      rt.onOpenChange?.(nextOpen, details)
      if (details.isCanceled) return false
      if (!rt.isControlled) setUncontrolledOpen(nextOpen)
      return true
    },
    [],
  )

  const dismiss = useCallback(
    (reason?: ActionBarOpenChangeReason, nativeEvent?: Event) =>
      setOpen(false, reason, nativeEvent),
    [setOpen],
  )

  const announceCountChange = useCallback((text: string, count?: number) => {
    const rt = runtimeRef.current
    if (!rt.announcementsEnabled || !rt.lastOpen || rt.openTransitioned) return
    let message = text
    if (rt.countChanged !== undefined) {
      const numeric = count ?? Number(/\d+/.exec(text)?.[0] ?? Number.NaN)
      if (Number.isFinite(numeric)) message = rt.countChanged(numeric)
    }
    const region = liveRegionRef.current
    if (message.length > 0 && region && region.textContent !== message) {
      region.textContent = message
    }
  }, [])

  const configValue = useMemo<ActionBarConfigValue>(
    () => ({
      position,
      anchor,
      orientation,
      disabled,
      loopFocus,
      closeOnEscape,
      announceCountChange,
    }),
    [
      position,
      anchor,
      orientation,
      disabled,
      loopFocus,
      closeOnEscape,
      announceCountChange,
    ],
  )
  const actionsValue = useMemo<ActionBarActions>(
    () => ({ setOpen, dismiss }),
    [setOpen, dismiss],
  )

  return (
    <ActionBarActionsContext value={actionsValue}>
      <ActionBarConfigContext value={configValue}>
        <ActionBarOpenContext value={isOpen}>
          {announcementsEnabled ? (
            <span
              ref={liveRegionRef}
              role="status"
              aria-live="polite"
              aria-atomic="true"
              data-slot="action-bar-live-region"
              className="sr-only"
            />
          ) : null}
          {children}
        </ActionBarOpenContext>
      </ActionBarConfigContext>
    </ActionBarActionsContext>
  )
}

export interface ActionBarContentProps extends WithClassName<ToolbarPrimitive.Root.Props> {
  readonly position?: ActionBarPosition
  readonly anchor?: ActionBarAnchor
}

export function ActionBarContent({
  position: positionProp,
  anchor: anchorProp,
  orientation: orientationProp,
  disabled: disabledProp,
  loopFocus: loopFocusProp,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  render,
  children,
  ref,
  ...props
}: ActionBarContentProps) {
  const config = useRequiredContext(
    ActionBarConfigContext,
    "ActionBarContent",
    "<ActionBar>",
  )
  const isOpen = useActionBarOpen()
  const actions = useActionBarActions()
  const barRef = useRef<HTMLDivElement | null>(null)
  const mergedRef = useMergedRefs<HTMLDivElement>(barRef, ref)
  const resolvedPosition = positionProp ?? config.position
  const resolvedAnchor = anchorProp ?? config.anchor

  useActionBarFocusRestoration(isOpen, barRef)

  useCommandShortcut(
    "escape",
    (event) => {
      const el = barRef.current
      const doc = el?.ownerDocument ?? document
      const inside =
        event.target instanceof Node && !!el?.contains(event.target)
      if (
        doc.querySelector(OPEN_POPUP_SELECTOR) !== null ||
        (!inside && isEditableEventTarget(event.target, "all"))
      ) {
        return
      }
      if (actions.dismiss("escape-key", event)) event.preventDefault()
    },
    {
      enabled: isOpen && config.closeOnEscape,
      preventDefault: false,
      ignoreEditable: "none",
    },
  )

  useVirtualKeyboard({
    enabled: isOpen && resolvedPosition === "bottom",
    targetRef: barRef,
    cssVarName: "--visual-viewport-offset",
  })

  return (
    <ToolbarPrimitive.Root
      ref={mergedRef}
      render={render}
      data-slot="action-bar-content"
      data-open={isOpen ? "" : undefined}
      data-closed={!isOpen ? "" : undefined}
      data-position={resolvedPosition}
      data-anchor={resolvedAnchor}
      aria-hidden={!isOpen || undefined}
      inert={!isOpen || undefined}
      orientation={orientationProp ?? config.orientation}
      disabled={disabledProp ?? config.disabled}
      loopFocus={loopFocusProp ?? config.loopFocus}
      aria-labelledby={ariaLabelledBy}
      aria-label={
        ariaLabelledBy === undefined
          ? (ariaLabel ?? "Selection actions")
          : undefined
      }
      className={cn(
        "fixed z-40 flex max-w-[calc(100vw-1.5rem)] flex-wrap items-center gap-1.5 rounded-xl border bg-popover px-2.5 py-1.5 text-sm text-popover-foreground shadow-lg outline-none transition duration-200 ease-out motion-reduce:transition-none motion-reduce:duration-0 data-open:visible data-open:translate-y-0 data-open:opacity-100 data-closed:pointer-events-none data-closed:invisible data-closed:opacity-0 data-[position=bottom]:data-closed:translate-y-2 data-[position=top]:data-closed:-translate-y-2 data-[orientation=vertical]:flex-col data-[orientation=vertical]:flex-nowrap data-[orientation=vertical]:items-stretch",
        ANCHOR_CLASSES[resolvedAnchor],
        POSITION_CLASSES[resolvedPosition],
        className,
      )}
      {...props}
    >
      {children}
    </ToolbarPrimitive.Root>
  )
}

export interface ActionBarCountProps extends ComponentProps<typeof Badge> {
  readonly count?: number
}

export function ActionBarCount({
  count,
  className,
  variant = "secondary",
  children,
  ref,
  ...props
}: ActionBarCountProps) {
  const { announceCountChange } = useRequiredContext(
    ActionBarConfigContext,
    "ActionBarCount",
    "<ActionBar>",
  )
  const countRef = useRef<HTMLSpanElement | null>(null)
  const mergedRef = useMergedRefs<HTMLSpanElement>(countRef, ref)
  const prevTextRef = useRef<string | null>(null)

  useEffect(() => {
    const el = countRef.current
    const nextText =
      el?.getAttribute("aria-label")?.trim() || el?.textContent?.trim() || ""
    const prevText = prevTextRef.current
    prevTextRef.current = nextText
    if (prevText !== null && nextText !== prevText && nextText.length > 0) {
      announceCountChange(nextText, count)
    }
  })

  return (
    <Badge
      ref={mergedRef}
      data-slot="action-bar-count"
      variant={variant}
      className={cn("tabular-nums", className)}
      {...props}
    >
      {children ?? count}
    </Badge>
  )
}

export type ActionBarGroupProps = WithClassName<ToolbarPrimitive.Group.Props>
export function ActionBarGroup({ className, ...props }: ActionBarGroupProps) {
  return (
    <ToolbarPrimitive.Group
      data-slot="action-bar-group"
      className={cn(
        "flex items-center gap-1 data-[orientation=vertical]:flex-col data-[orientation=vertical]:items-stretch",
        className,
      )}
      {...props}
    />
  )
}

export type ActionBarSeparatorProps =
  WithClassName<ToolbarPrimitive.Separator.Props>
export function ActionBarSeparator({
  className,
  ...props
}: ActionBarSeparatorProps) {
  return (
    <ToolbarPrimitive.Separator
      data-slot="action-bar-separator"
      className={cn(
        "shrink-0 bg-border data-[orientation=horizontal]:my-0.5 data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-full data-[orientation=vertical]:mx-0.5 data-[orientation=vertical]:h-5 data-[orientation=vertical]:w-px data-[orientation=vertical]:self-center",
        className,
      )}
      {...props}
    />
  )
}

export type ActionBarActionProps =
  ButtonStyledProps<ToolbarPrimitive.Button.Props>
export function ActionBarAction({
  className,
  variant = "ghost",
  size = "sm",
  focusableWhenDisabled = true,
  ...props
}: ActionBarActionProps) {
  return (
    <ToolbarPrimitive.Button
      data-slot="action-bar-action"
      focusableWhenDisabled={focusableWhenDisabled}
      className={cn(
        buttonVariants({ variant, size }),
        TOUCH_TARGET_CLASS,
        "data-disabled:opacity-50",
        className,
      )}
      {...props}
    />
  )
}

export type ActionBarLinkProps = ButtonStyledProps<ToolbarPrimitive.Link.Props>
export function ActionBarLink({
  className,
  variant = "ghost",
  size = "sm",
  ...props
}: ActionBarLinkProps) {
  return (
    <ToolbarPrimitive.Link
      data-slot="action-bar-link"
      className={cn(
        buttonVariants({ variant, size }),
        TOUCH_TARGET_CLASS,
        "data-disabled:opacity-50",
        className,
      )}
      {...props}
    />
  )
}

export type ActionBarInputProps = WithClassName<ToolbarPrimitive.Input.Props>
export function ActionBarInput({
  className,
  focusableWhenDisabled = true,
  render,
  ...props
}: ActionBarInputProps) {
  return (
    <ToolbarPrimitive.Input
      render={render ?? <Input />}
      data-slot="action-bar-input"
      focusableWhenDisabled={focusableWhenDisabled}
      className={cn(
        "w-auto pointer-coarse:min-h-11 data-disabled:opacity-50",
        className,
      )}
      {...props}
    />
  )
}

export type ActionBarClearProps =
  ButtonStyledProps<ToolbarPrimitive.Button.Props>
export function ActionBarClear({
  className,
  variant = "ghost",
  size,
  focusableWhenDisabled = true,
  "aria-label": ariaLabel,
  onClick,
  children,
  ...props
}: ActionBarClearProps) {
  const actions = useRequiredContext(
    ActionBarActionsContext,
    "ActionBarClear",
    "<ActionBar>",
  )
  const resolvedSize = size ?? (children === undefined ? "icon-sm" : "sm")
  return (
    <ToolbarPrimitive.Button
      data-slot="action-bar-clear"
      focusableWhenDisabled={focusableWhenDisabled}
      aria-label={
        ariaLabel ?? (children === undefined ? "Clear selection" : undefined)
      }
      className={cn(
        buttonVariants({ variant, size: resolvedSize }),
        TOUCH_TARGET_CLASS,
        "data-disabled:opacity-50",
        className,
      )}
      onClick={(event) => {
        onClick?.(event)
        if (!event.defaultPrevented) {
          actions.dismiss("clear-button", event.nativeEvent)
        }
      }}
      {...props}
    >
      {children ?? (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M18 6 6 18" />
          <path d="m6 6 12 12" />
        </svg>
      )}
    </ToolbarPrimitive.Button>
  )
}
