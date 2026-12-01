"use client"

import {
  createContext,
  isValidElement,
  use,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip"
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

declare const process: { readonly env: { readonly NODE_ENV?: string } }

function isDevEnvironment(): boolean {
  try {
    return process.env.NODE_ENV !== "production"
  } catch {
    return false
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

interface HybridTooltipContextValue {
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

  if (isValidElement(render)) {
    if (render.type === "a") {
      isAnchorOrLink = true
    }

    const renderProps = render.props as Record<string, unknown> | null
    if (renderProps !== null && typeof renderProps === "object") {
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
  }

  return isAnchorOrLink || (hasOnClick && !isAriaDisabled)
}

export type HybridTooltipProviderProps = TooltipPrimitive.Provider.Props

/**
 * Shared delay/warmup provider for `HybridTooltip` and `HybridActionTooltip`.
 * Wraps host `TooltipProvider` for `"tooltip"` Surfaces and propagates `delay`
 * and `closeDelay` to `"popover"` triggers (falling back to `300`/`0`).
 */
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

  const resolvedSurface: HybridTooltipSurface =
    surface === "auto"
      ? inputCapability === "coarse"
        ? "popover"
        : "tooltip"
      : surface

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
      if (disabled && nextOpen) {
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

export interface HybridTooltipTriggerProps<Payload = unknown> extends Omit<
  ComponentProps<"button">,
  "className" | "style" | "ref" | "disabled"
> {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly handle?: TooltipPrimitive.Handle<Payload> | undefined
  readonly payload?: Payload | undefined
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
    | ((
        props: HTMLAttributes<HTMLElement>,
        state: HybridTooltipTriggerState,
      ) => ReactElement)
    | undefined
}

/**
 * Adaptive trigger for `HybridTooltip` and `HybridActionTooltip` (including
 * detached Base UI `Tooltip.Handle` triggers for `HybridActionTooltip`).
 * Forwards `nativeButton` and `openOnHover` strictly to `PopoverTrigger`,
 * `closeOnClick` strictly to `TooltipTrigger`, merges root `disabled`, and
 * propagates `HybridTooltipProvider` delays to `"popover"`.
 */
export function HybridTooltipTrigger<Payload = unknown>({
  handle,
  payload,
  id: idProp,
  delay,
  closeDelay,
  closeOnClick,
  openOnHover = true,
  nativeButton,
  disabled: disabledProp,
  render,
  ref,
  ...props
}: HybridTooltipTriggerProps<Payload>) {
  const context = use(HybridTooltipContext)
  const providerContext = use(HybridTooltipProviderContext)
  const triggerElementRef = useRef<HTMLElement | null>(null)
  const warnedTapInterceptionRef = useRef(false)

  if (context === null && handle === undefined) {
    throw new Error(
      "HybridTooltipTrigger must be used within HybridTooltip or HybridActionTooltip (or provided with a Tooltip handle).",
    )
  }

  const surface: HybridTooltipSurface = context?.surface ?? "tooltip"
  const registerTriggerId = context?.registerTriggerId
  const staticInteractiveTarget = hasInteractiveRenderWarningTarget(
    render,
    props.onClick,
    props["aria-disabled"],
  )

  useEffect(() => {
    if (registerTriggerId === undefined || idProp === undefined) {
      return
    }
    registerTriggerId(idProp)
    return () => {
      registerTriggerId(undefined)
    }
  }, [idProp, registerTriggerId])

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

  const assignPopoverRef = useCallback(
    (node: HTMLElement | null) => {
      triggerElementRef.current = node
      if (typeof ref === "function") {
        return ref(node)
      }
      if (ref != null) {
        ref.current = node
      }
      return undefined
    },
    [ref],
  )

  const assignTooltipRef = useCallback(
    (node: HTMLButtonElement | null) => {
      if (typeof ref === "function") {
        return ref(node)
      }
      if (ref != null) {
        ref.current = node
      }
      return undefined
    },
    [ref],
  )

  if (surface === "popover") {
    const mergedDisabled = Boolean(context?.disabled || disabledProp)
    const effectiveDelay =
      delay ?? providerContext.delay ?? DEFAULT_POPOVER_OPEN_DELAY
    const effectiveCloseDelay =
      closeDelay ?? providerContext.closeDelay ?? DEFAULT_POPOVER_CLOSE_DELAY

    return (
      <PopoverTrigger
        ref={assignPopoverRef}
        id={idProp ?? context?.triggerId}
        nativeButton={nativeButton}
        openOnHover={openOnHover}
        delay={effectiveDelay}
        closeDelay={effectiveCloseDelay}
        disabled={mergedDisabled}
        render={render as PopoverPrimitive.Trigger.Props["render"]}
        data-surface="popover"
        {...(props as Omit<
          PopoverPrimitive.Trigger.Props,
          | "ref"
          | "id"
          | "nativeButton"
          | "openOnHover"
          | "delay"
          | "closeDelay"
          | "disabled"
          | "render"
          | "handle"
          | "payload"
        >)}
      />
    )
  }

  return (
    <TooltipTrigger
      ref={assignTooltipRef}
      id={idProp}
      handle={handle as TooltipPrimitive.Handle<unknown> | undefined}
      payload={payload}
      delay={delay}
      closeDelay={closeDelay}
      closeOnClick={closeOnClick}
      disabled={disabledProp}
      render={render as TooltipPrimitive.Trigger.Props["render"]}
      data-surface="tooltip"
      {...(props as Omit<
        TooltipPrimitive.Trigger.Props,
        | "ref"
        | "id"
        | "handle"
        | "payload"
        | "delay"
        | "closeDelay"
        | "closeOnClick"
        | "disabled"
        | "render"
      >)}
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
    | ((
        props: HTMLAttributes<HTMLDivElement>,
        state: HybridTooltipPopupState,
      ) => ReactElement)
    | undefined
}

/**
 * Adaptive popup content for `HybridTooltip` and `HybridActionTooltip`.
 * Unifies `side="top"`, `sideOffset={4}`, `align="center"`, and `alignOffset={0}`
 * across both Surfaces, preserves host `data-slot`, stamps `data-surface`, and
 * styles host `PopoverContent` + `PopoverPrimitive.Arrow` to match host `TooltipContent`.
 */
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
          "inline-flex w-fit max-w-xs flex-row items-center gap-1.5 rounded-md bg-foreground px-3 py-1.5 text-xs text-background shadow-none ring-0 has-data-[slot=kbd]:pr-1.5 **:data-[slot=kbd]:relative **:data-[slot=kbd]:isolate **:data-[slot=kbd]:z-50 **:data-[slot=kbd]:rounded-sm",
          className,
        )}
        {...(props as Omit<
          ComponentProps<typeof PopoverContent>,
          "ref" | "side" | "sideOffset" | "align" | "alignOffset" | "className"
        >)}
      >
        {children}
        <PopoverPrimitive.Arrow
          data-slot="popover-arrow"
          className="z-50 size-2.5 rotate-45 rounded-xs bg-foreground fill-foreground data-[side=bottom]:-top-1 data-[side=inline-end]:top-1/2! data-[side=inline-end]:-left-1 data-[side=inline-end]:-translate-y-1/2 data-[side=inline-start]:top-1/2! data-[side=inline-start]:-right-1 data-[side=inline-start]:-translate-y-1/2 data-[side=left]:top-1/2! data-[side=left]:-right-1 data-[side=left]:-translate-y-1/2 data-[side=right]:top-1/2! data-[side=right]:-left-1 data-[side=right]:-translate-y-1/2 data-[side=top]:-bottom-1"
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
      {...(props as Omit<
        ComponentProps<typeof TooltipContent>,
        "ref" | "side" | "sideOffset" | "align" | "alignOffset" | "className"
      >)}
    >
      {children}
    </TooltipContent>
  )
}
