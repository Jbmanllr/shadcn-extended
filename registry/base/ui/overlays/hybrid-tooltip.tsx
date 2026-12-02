"use client"

import {
  createContext,
  isValidElement,
  use,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import type { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { cn } from "cn"

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { useInputCapability } from "@/hooks/use-input-capability"

export type HybridTooltipSurface = "tooltip" | "popover"
export type HybridTooltipSurfaceMode = "auto" | HybridTooltipSurface

export type HybridTooltipChangeEventDetails =
  | TooltipPrimitive.Root.ChangeEventDetails
  | PopoverPrimitive.Root.ChangeEventDetails

export interface HybridTooltipActions {
  readonly unmount: () => void
  readonly close: () => void
}

export interface HybridTooltipTriggerState {
  readonly open: boolean
  readonly disabled?: boolean | undefined
}

export interface HybridTooltipPopupState {
  readonly open: boolean
  readonly side: TooltipPrimitive.Popup.State["side"]
  readonly align: TooltipPrimitive.Popup.State["align"]
  readonly transitionStatus: TooltipPrimitive.Popup.State["transitionStatus"]
}

export type HybridTooltipPositioningProps = Pick<
  TooltipPrimitive.Positioner.Props,
  "align" | "alignOffset" | "side" | "sideOffset"
>

const DEFAULT_POPOVER_OPEN_DELAY = 300
const DEFAULT_POPOVER_CLOSE_DELAY = 0

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect

declare const process: { readonly env: { readonly NODE_ENV?: string } }

function isDevEnvironment(): boolean {
  try {
    return process.env.NODE_ENV !== "production"
  } catch {
    return false
  }
}

function hasPreventBaseUIHandler(
  event: MouseEvent<HTMLButtonElement>,
): event is MouseEvent<HTMLButtonElement> & {
  preventBaseUIHandler: () => void
} {
  return (
    "preventBaseUIHandler" in event &&
    typeof event.preventBaseUIHandler === "function"
  )
}

function createTriggerRefAssigner<T extends HTMLElement>(
  ref: Ref<HTMLElement> | undefined,
  mirrorRef?: RefObject<HTMLElement | null>,
): (node: T | null) => (() => void) | undefined {
  return (node) => {
    if (mirrorRef !== undefined) {
      mirrorRef.current = node
    }
    if (typeof ref === "function") {
      const cleanup = ref(node)
      if (typeof cleanup === "function") {
        return () => {
          if (mirrorRef !== undefined) {
            mirrorRef.current = null
          }
          cleanup()
        }
      }
      if (node !== null) {
        return () => {
          if (mirrorRef !== undefined) {
            mirrorRef.current = null
          }
          ref(null)
        }
      }
      return undefined
    }
    if (ref != null) {
      ref.current = node
      if (node !== null) {
        return () => {
          if (mirrorRef !== undefined) {
            mirrorRef.current = null
          }
          ref.current = null
        }
      }
    }
    return undefined
  }
}

interface HybridTooltipProviderContextValue {
  readonly delay: number | undefined
  readonly closeDelay: number | undefined
}

const defaultProviderContext: HybridTooltipProviderContextValue = Object.freeze(
  {
    delay: undefined,
    closeDelay: undefined,
  },
)

const HybridTooltipProviderContext =
  createContext<HybridTooltipProviderContextValue>(defaultProviderContext)

type HybridTooltipRootKind = "hybrid" | "action"

interface HybridTooltipContextValue {
  readonly rootKind: HybridTooltipRootKind
  readonly surface: HybridTooltipSurface
  readonly disabled: boolean
  readonly triggerId?: string | undefined
  readonly registerTriggerId?: ((id: string | undefined) => void) | undefined
}

const HybridTooltipContext = createContext<HybridTooltipContextValue | null>(
  null,
)

function hasInteractiveRenderWarningTarget(
  render: HybridTooltipTriggerProps["render"],
  triggerOnClick: unknown,
  triggerAriaDisabled: unknown,
): boolean {
  let isAnchorOrLink = false
  let hasOnClick = typeof triggerOnClick === "function"
  let isAriaDisabled =
    triggerAriaDisabled === true || triggerAriaDisabled === "true"

  if (isValidElement<Record<string, unknown>>(render)) {
    if (render.type === "a") {
      isAnchorOrLink = true
    }

    const renderProps = render.props
    if (renderProps.href !== undefined && renderProps.href !== null) {
      isAnchorOrLink = true
    }
    if (typeof renderProps.onClick === "function") {
      hasOnClick = true
    }
    if (
      renderProps["aria-disabled"] === true ||
      renderProps["aria-disabled"] === "true"
    ) {
      isAriaDisabled = true
    }
  }

  return isAnchorOrLink || (hasOnClick && !isAriaDisabled)
}

export type HybridTooltipProviderProps = TooltipPrimitive.Provider.Props

export function HybridTooltipProvider({
  delay,
  closeDelay,
  timeout,
  children,
}: HybridTooltipProviderProps) {
  const providerContextValue = useMemo<HybridTooltipProviderContextValue>(
    () => ({
      delay,
      closeDelay,
    }),
    [closeDelay, delay],
  )

  return (
    <HybridTooltipProviderContext value={providerContextValue}>
      <TooltipProvider delay={delay} closeDelay={closeDelay} timeout={timeout}>
        {children}
      </TooltipProvider>
    </HybridTooltipProviderContext>
  )
}

export interface HybridTooltipProps {
  readonly surface?: HybridTooltipSurfaceMode | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((open: boolean, eventDetails: HybridTooltipChangeEventDetails) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?: RefObject<HybridTooltipActions | null> | undefined
  readonly disabled?: boolean | undefined
  readonly disableHoverablePopup?: boolean | undefined
  readonly trackCursorAxis?: TooltipPrimitive.Root.Props["trackCursorAxis"]
  readonly children?: ReactNode
}

/**
 * Strict Hybrid Component for dedicated infotips (such as `ⓘ`).
 * Adapts strictly by Input Capability (`"fine"` → host `Tooltip`, `"coarse"` →
 * tooltip-styled dual-modality `Popover` with `openOnHover` and `modal={false}`)
 * with zero Drawer, Sheet, or viewport Breakpoint dependency.
 */
export function HybridTooltip({
  surface = "auto",
  open,
  defaultOpen,
  onOpenChange,
  onOpenChangeComplete,
  actionsRef,
  disabled = false,
  disableHoverablePopup,
  trackCursorAxis,
  children,
}: HybridTooltipProps) {
  const inputCapability = useInputCapability()
  const fallbackTriggerId = useId()
  const [customTriggerId, setCustomTriggerId] = useState<string | undefined>(
    undefined,
  )
  const triggerId = customTriggerId ?? fallbackTriggerId

  let resolvedSurface: HybridTooltipSurface
  if (surface !== "auto") {
    resolvedSurface = surface
  } else {
    resolvedSurface = inputCapability === "coarse" ? "popover" : "tooltip"
  }

  const isControlled = open !== undefined
  const [uncontrolledOpen, setUncontrolledOpen] = useState(
    () => defaultOpen ?? false,
  )
  const [prevDisabled, setPrevDisabled] = useState(disabled)

  if (disabled !== prevDisabled) {
    setPrevDisabled(disabled)
    if (disabled && !isControlled && uncontrolledOpen) {
      setUncontrolledOpen(false)
    }
  }

  const currentOpen = isControlled ? open : uncontrolledOpen
  const effectiveOpen = disabled ? false : currentOpen

  const handleOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: HybridTooltipChangeEventDetails) => {
      const triggerDisabled =
        typeof Element !== "undefined" &&
        eventDetails.trigger instanceof Element &&
        eventDetails.trigger.hasAttribute("data-trigger-disabled")
      if (nextOpen && (disabled || triggerDisabled)) {
        eventDetails.cancel()
        return
      }
      onOpenChange?.(nextOpen, eventDetails)
      if (!isControlled && !eventDetails.isCanceled) {
        setUncontrolledOpen(nextOpen)
      }
    },
    [disabled, isControlled, onOpenChange],
  )

  const contextValue = useMemo<HybridTooltipContextValue>(
    () => ({
      rootKind: "hybrid",
      surface: resolvedSurface,
      disabled,
      triggerId,
      registerTriggerId: setCustomTriggerId,
    }),
    [disabled, resolvedSurface, triggerId],
  )

  return (
    <HybridTooltipContext value={contextValue}>
      {resolvedSurface === "popover" ? (
        <Popover
          open={effectiveOpen}
          modal={false}
          onOpenChange={handleOpenChange}
          onOpenChangeComplete={onOpenChangeComplete}
          actionsRef={actionsRef}
        >
          {children}
        </Popover>
      ) : (
        <Tooltip
          open={effectiveOpen}
          disabled={disabled}
          disableHoverablePopup={disableHoverablePopup}
          trackCursorAxis={trackCursorAxis}
          onOpenChange={handleOpenChange}
          onOpenChangeComplete={onOpenChangeComplete}
          actionsRef={actionsRef}
        >
          {children}
        </Tooltip>
      )}
    </HybridTooltipContext>
  )
}

export type HybridActionTooltipProps<Payload = unknown> =
  TooltipPrimitive.Root.Props<Payload>

/**
 * Action-safe tooltip root for action buttons and `<a href>` links.
 * Statically locked to `"tooltip"` with zero `MediaQueryStore` subscription so
 * coarse touch taps fire primary actions or navigate immediately without
 * Popover interception or `aria-haspopup="dialog"`.
 */
export function HybridActionTooltip<Payload = unknown>({
  disabled = false,
  ...props
}: HybridActionTooltipProps<Payload>) {
  const contextValue = useMemo<HybridTooltipContextValue>(
    () => ({
      rootKind: "action",
      surface: "tooltip",
      disabled,
    }),
    [disabled],
  )

  return (
    <HybridTooltipContext value={contextValue}>
      <Tooltip
        disabled={disabled}
        {...(props as Omit<TooltipPrimitive.Root.Props, "disabled">)}
      />
    </HybridTooltipContext>
  )
}

export type HybridActionTooltipTriggerProps<Payload = unknown> =
  TooltipPrimitive.Trigger.Props<Payload>

/**
 * Tooltip-only trigger intended strictly for `HybridActionTooltip` and detached
 * `Tooltip.Handle<Payload>` usage so typed handles and payloads are never
 * silently dropped on coarse touch devices. Only falls back to `PopoverTrigger`
 * as a dev-warned crash guard when misused inside `<HybridTooltip>` without a
 * `handle`.
 */
export function HybridActionTooltipTrigger<Payload = unknown>({
  handle,
  payload,
  id: idProp,
  delay,
  closeDelay,
  closeOnClick,
  disabled: disabledProp,
  ...props
}: HybridActionTooltipTriggerProps<Payload>) {
  const context = use(HybridTooltipContext)
  const warnedHybridNestingRef = useRef(false)

  if (context === null && handle === undefined) {
    throw new Error(
      "HybridActionTooltipTrigger must be used within HybridActionTooltip or provided with a Tooltip handle.",
    )
  }

  const isNestedInsideHybridTooltip = context?.rootKind === "hybrid"

  useEffect(() => {
    if (
      !isDevEnvironment() ||
      !isNestedInsideHybridTooltip ||
      warnedHybridNestingRef.current
    ) {
      return
    }
    warnedHybridNestingRef.current = true
    console.warn(
      "[shadcn-extended] HybridActionTooltipTrigger: Mounted inside <HybridTooltip>. <HybridTooltip> can adapt to a Popover Surface where TooltipTrigger and Tooltip.Handle are unsupported. Use <HybridTooltipTrigger> inside <HybridTooltip>, or pair <HybridActionTooltipTrigger> with <HybridActionTooltip>.",
    )
  }, [isNestedInsideHybridTooltip])

  const effectiveDisabled =
    handle === undefined && context !== null
      ? (disabledProp ?? context.disabled)
      : disabledProp

  if (
    isNestedInsideHybridTooltip &&
    context.surface === "popover" &&
    handle === undefined
  ) {
    return (
      <PopoverTrigger
        id={idProp ?? context.triggerId}
        delay={delay}
        closeDelay={closeDelay}
        openOnHover={!effectiveDisabled}
        data-surface="popover"
        data-trigger-disabled={effectiveDisabled ? "" : undefined}
        {...props}
      />
    )
  }

  return (
    <TooltipTrigger
      id={idProp}
      handle={handle as TooltipPrimitive.Handle<unknown> | undefined}
      payload={payload}
      delay={delay}
      closeDelay={closeDelay}
      closeOnClick={closeOnClick}
      disabled={effectiveDisabled}
      data-surface="tooltip"
      {...props}
    />
  )
}

export interface HybridTooltipTriggerProps extends Omit<
  ComponentProps<"button">,
  "className" | "style" | "ref" | "disabled"
> {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly delay?: number | undefined
  readonly closeDelay?: number | undefined
  readonly closeOnClick?: boolean | undefined
  readonly openOnHover?: boolean | undefined
  readonly nativeButton?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly className?:
    | string
    | ((state: HybridTooltipTriggerState) => string | undefined)
    | undefined
  readonly style?:
    | CSSProperties
    | ((state: HybridTooltipTriggerState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, HybridTooltipTriggerState>
    | undefined
}

export function HybridTooltipTrigger({
  id: idProp,
  delay,
  closeDelay,
  closeOnClick,
  openOnHover = true,
  nativeButton,
  disabled: disabledProp,
  onClick,
  render,
  ref,
  ...props
}: HybridTooltipTriggerProps) {
  const context = use(HybridTooltipContext)
  const providerContext = use(HybridTooltipProviderContext)
  const triggerElementRef = useRef<HTMLElement | null>(null)
  const warnedTapInterceptionRef = useRef(false)

  if (context === null) {
    throw new Error(
      "HybridTooltipTrigger must be used within HybridTooltip or HybridActionTooltip. For detached Tooltip.Handle triggers, use HybridActionTooltipTrigger.",
    )
  }

  const surface: HybridTooltipSurface = context.surface
  const registerTriggerId = context.registerTriggerId
  const staticInteractiveTarget =
    isDevEnvironment() && surface === "popover"
      ? hasInteractiveRenderWarningTarget(
          render,
          onClick,
          props["aria-disabled"],
        )
      : false

  useIsomorphicLayoutEffect(() => {
    if (
      surface !== "popover" ||
      registerTriggerId === undefined ||
      idProp === undefined
    ) {
      return
    }
    registerTriggerId(idProp)
    return () => {
      registerTriggerId(undefined)
    }
  }, [idProp, registerTriggerId, surface])

  useEffect(() => {
    if (
      !isDevEnvironment() ||
      surface !== "popover" ||
      warnedTapInterceptionRef.current
    ) {
      return
    }

    const element = triggerElementRef.current
    const domAnchorOrLink =
      element !== null &&
      (element.tagName === "A" || element.hasAttribute("href"))

    if (staticInteractiveTarget || domAnchorOrLink) {
      warnedTapInterceptionRef.current = true
      console.warn(
        '[shadcn-extended] HybridTooltip: Detected an <a href> link or clickable button inside <HybridTooltip> on the "popover" Surface. Coarse touch taps open the Popover instead of firing primary actions cleanly. Use <HybridActionTooltip> for action buttons and <a href> links.',
      )
    }
  }, [staticInteractiveTarget, surface])

  const assignPopoverRef = useMemo(
    () => createTriggerRefAssigner<HTMLElement>(ref, triggerElementRef),
    [ref],
  )
  const assignTooltipRef = useMemo(
    () => createTriggerRefAssigner<HTMLButtonElement>(ref),
    [ref],
  )

  const isTriggerDisabled = disabledProp ?? context.disabled
  const isPopupDisabled = Boolean(context.disabled || isTriggerDisabled)

  const handlePopoverClick = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      if (isPopupDisabled && hasPreventBaseUIHandler(event)) {
        event.preventBaseUIHandler()
      }
      onClick?.(event)
    },
    [isPopupDisabled, onClick],
  )

  if (surface === "popover") {
    const effectiveDelay =
      delay ?? providerContext.delay ?? DEFAULT_POPOVER_OPEN_DELAY
    const effectiveCloseDelay =
      closeDelay ?? providerContext.closeDelay ?? DEFAULT_POPOVER_CLOSE_DELAY

    return (
      <PopoverTrigger
        ref={assignPopoverRef}
        id={idProp ?? context.triggerId}
        nativeButton={nativeButton}
        openOnHover={isPopupDisabled ? false : openOnHover}
        delay={effectiveDelay}
        closeDelay={effectiveCloseDelay}
        onClick={handlePopoverClick}
        render={render}
        data-surface="popover"
        data-trigger-disabled={isTriggerDisabled ? "" : undefined}
        {...props}
      />
    )
  }

  return (
    <TooltipTrigger
      ref={assignTooltipRef}
      id={idProp}
      delay={delay}
      closeDelay={closeDelay}
      closeOnClick={closeOnClick}
      disabled={isTriggerDisabled}
      onClick={onClick}
      render={render}
      data-surface="tooltip"
      {...props}
    />
  )
}

export interface HybridTooltipContentProps
  extends
    Omit<ComponentProps<"div">, "className" | "style" | "ref">,
    HybridTooltipPositioningProps {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: HybridTooltipPopupState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, HybridTooltipPopupState>
    | undefined
}

export function HybridTooltipContent({
  side = "top",
  sideOffset = 4,
  align = "center",
  alignOffset = 0,
  className,
  ref,
  children,
  ...props
}: HybridTooltipContentProps) {
  const context = use(HybridTooltipContext)
  if (context === null) {
    throw new Error(
      "HybridTooltipContent must be used within HybridTooltip or HybridActionTooltip.",
    )
  }

  if (context.surface === "popover") {
    const fallbackAriaLabelledBy =
      props["aria-label"] === undefined &&
      props["aria-labelledby"] === undefined
        ? context.triggerId
        : undefined

    return (
      <PopoverContent
        ref={ref}
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        data-surface="popover"
        aria-labelledby={fallbackAriaLabelledBy}
        className={cn(
          "inline-flex w-fit max-w-xs flex-row items-center gap-1.5 rounded-md bg-foreground px-3 py-1.5 text-xs text-background shadow-none ring-0 has-data-[slot=kbd]:pr-1.5",
          className,
        )}
        {...props}
      >
        {children}
        <PopoverPrimitive.Arrow
          data-slot="popover-arrow"
          className="size-2.5 rotate-45 rounded-xs bg-foreground fill-foreground data-[side=bottom]:-top-1 data-[side=inline-end]:top-1/2 data-[side=inline-end]:-left-1 data-[side=inline-end]:-translate-y-1/2 data-[side=inline-start]:top-1/2 data-[side=inline-start]:-right-1 data-[side=inline-start]:-translate-y-1/2 data-[side=left]:top-1/2 data-[side=left]:-right-1 data-[side=left]:-translate-y-1/2 data-[side=right]:top-1/2 data-[side=right]:-left-1 data-[side=right]:-translate-y-1/2 data-[side=top]:-bottom-1"
        />
      </PopoverContent>
    )
  }

  return (
    <TooltipContent
      ref={ref}
      side={side}
      sideOffset={sideOffset}
      align={align}
      alignOffset={alignOffset}
      data-surface="tooltip"
      className={className}
      {...props}
    >
      {children}
    </TooltipContent>
  )
}
