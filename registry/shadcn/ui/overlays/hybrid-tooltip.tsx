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
  useSyncExternalStore,
  type ComponentProps,
  type CSSProperties,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import type { Popover as PopoverPrimitive } from "@base-ui/react/popover"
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
import {
  scheduleDoubleAnimationFrame,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useSyncedRenderElementId,
} from "@/lib/react-utils"
import { isDevEnvironment, NOOP, subscribeNoop } from "@/lib/runtime-primitives"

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

interface TriggerIdStore {
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => string | null
  readonly getServerSnapshot: () => string | null
  readonly register: (id: string) => () => void
  readonly setActiveTriggerId: (id: string | null) => void
}

function getNullTriggerId(): string | null {
  return null
}

function getTriggerElementId(trigger: Element | undefined): string | null {
  if (trigger === undefined || trigger === null) {
    return null
  }
  if (typeof trigger.id === "string" && trigger.id.length > 0) {
    return trigger.id
  }
  if (typeof trigger.getAttribute === "function") {
    const attrId = trigger.getAttribute("id")
    if (attrId !== null && attrId.length > 0) {
      return attrId
    }
  }
  return null
}

function createTriggerIdStore(): TriggerIdStore {
  const registered = new Map<symbol, string>()
  let activeTriggerId: string | null = null
  let resolvedId: string | null = null
  const listeners = new Set<() => void>()

  function recompute(): void {
    const nextId =
      activeTriggerId !== null
        ? activeTriggerId
        : registered.size === 1
          ? (registered.values().next().value ?? null)
          : null
    if (nextId !== resolvedId) {
      resolvedId = nextId
      for (const listener of [...listeners]) {
        if (listeners.has(listener)) {
          listener()
        }
      }
    }
  }

  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getSnapshot() {
      return resolvedId
    },
    getServerSnapshot: getNullTriggerId,
    register(id) {
      const owner = Symbol("hybrid-tooltip-trigger-id")
      registered.set(owner, id)
      recompute()
      return () => {
        if (registered.delete(owner)) {
          if (
            activeTriggerId === id &&
            ![...registered.values()].includes(id)
          ) {
            activeTriggerId = null
          }
          recompute()
        }
      }
    },
    setActiveTriggerId(id) {
      const normalized = id !== null && id.length > 0 ? id : null
      if (activeTriggerId !== normalized) {
        activeTriggerId = normalized
        recompute()
      }
    },
  }
}

interface HybridTooltipContextValue {
  readonly rootKind: HybridTooltipRootKind
  readonly surface: HybridTooltipSurface
  readonly disabled: boolean
  readonly triggerIdStore?: TriggerIdStore | undefined
}

const HybridTooltipContext = createContext<HybridTooltipContextValue | null>(
  null,
)
const HybridTooltipOpenContext = createContext<boolean>(false)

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
 * compact stock dual-modality `Popover` with `openOnHover` and `modal={false}`)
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
  const [triggerIdStore] = useState(createTriggerIdStore)

  let resolvedSurface: HybridTooltipSurface
  if (surface !== "auto") {
    resolvedSurface = surface
  } else {
    resolvedSurface = inputCapability === "coarse" ? "popover" : "tooltip"
  }

  const isControlled = open !== undefined
  const [uncontrolledOpen, setUncontrolledOpen] = useState(() =>
    disabled ? false : (defaultOpen ?? false),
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

  const effectiveOpenRef = useRef(effectiveOpen)
  const prevOpenRef = useRef(effectiveOpen)
  const commitGenRef = useRef(0)
  const pendingActiveTriggerRef = useRef<{
    readonly id: string | null
    cancel: () => void
  } | null>(null)

  const clearPendingActiveTrigger = useCallback(() => {
    const pending = pendingActiveTriggerRef.current
    if (pending !== null) {
      pending.cancel()
      pendingActiveTriggerRef.current = null
    }
  }, [])

  useIsomorphicLayoutEffect(
    () => () => {
      clearPendingActiveTrigger()
    },
    [clearPendingActiveTrigger],
  )

  useIsomorphicLayoutEffect(() => {
    commitGenRef.current += 1
    const wasOpen = prevOpenRef.current
    prevOpenRef.current = effectiveOpen
    effectiveOpenRef.current = effectiveOpen

    if (effectiveOpen) {
      const pending = pendingActiveTriggerRef.current
      if (pending !== null) {
        clearPendingActiveTrigger()
        triggerIdStore.setActiveTriggerId(pending.id)
      }
    } else if (wasOpen) {
      clearPendingActiveTrigger()
      triggerIdStore.setActiveTriggerId(null)
    }
  }, [clearPendingActiveTrigger, effectiveOpen, triggerIdStore])

  const handleOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: HybridTooltipChangeEventDetails) => {
      const triggerDisabled =
        eventDetails.trigger !== undefined &&
        eventDetails.trigger !== null &&
        typeof eventDetails.trigger.hasAttribute === "function" &&
        eventDetails.trigger.hasAttribute("data-trigger-disabled")
      if (nextOpen && (disabled || triggerDisabled)) {
        eventDetails.cancel()
        return
      }
      const openerId = nextOpen
        ? getTriggerElementId(eventDetails.trigger)
        : null
      let armedPending: {
        readonly id: string | null
        cancel: () => void
      } | null = null
      if (nextOpen && isControlled && !effectiveOpenRef.current) {
        clearPendingActiveTrigger()
        const scheduledAtCommitGen = commitGenRef.current
        const record = { id: openerId, cancel: NOOP }
        pendingActiveTriggerRef.current = record
        record.cancel = scheduleDoubleAnimationFrame(
          () => {
            if (pendingActiveTriggerRef.current === record) {
              pendingActiveTriggerRef.current = null
            }
          },
          () => commitGenRef.current > scheduledAtCommitGen,
        )
        armedPending = record
      }
      try {
        onOpenChange?.(nextOpen, eventDetails)
      } catch (error) {
        if (
          armedPending !== null &&
          pendingActiveTriggerRef.current === armedPending
        ) {
          clearPendingActiveTrigger()
        }
        throw error
      }
      if (eventDetails.isCanceled) {
        if (
          armedPending !== null &&
          pendingActiveTriggerRef.current === armedPending
        ) {
          clearPendingActiveTrigger()
        }
        return
      }
      if (nextOpen) {
        if (!isControlled || effectiveOpenRef.current) {
          clearPendingActiveTrigger()
          triggerIdStore.setActiveTriggerId(openerId)
        }
      } else {
        clearPendingActiveTrigger()
      }
      if (!isControlled) {
        setUncontrolledOpen(nextOpen)
      }
    },
    [
      clearPendingActiveTrigger,
      disabled,
      isControlled,
      onOpenChange,
      triggerIdStore,
    ],
  )

  const contextValue = useMemo<HybridTooltipContextValue>(
    () => ({
      rootKind: "hybrid",
      surface: resolvedSurface,
      disabled,
      triggerIdStore,
    }),
    [disabled, resolvedSurface, triggerIdStore],
  )

  return (
    <HybridTooltipContext value={contextValue}>
      <HybridTooltipOpenContext value={effectiveOpen}>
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
      </HybridTooltipOpenContext>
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
      "[systheme] HybridActionTooltipTrigger: Mounted inside <HybridTooltip>. <HybridTooltip> can adapt to a Popover Surface where TooltipTrigger and Tooltip.Handle are unsupported. Use <HybridTooltipTrigger> inside <HybridTooltip>, or pair <HybridActionTooltipTrigger> with <HybridActionTooltip>.",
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
      <HybridTooltipTrigger
        id={idProp}
        delay={delay}
        closeDelay={closeDelay}
        disabled={disabledProp}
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
  const fallbackTriggerId = useId()
  const registerTriggerId = context.triggerIdStore?.register
  const staticInteractiveTarget =
    isDevEnvironment() && surface === "popover"
      ? hasInteractiveRenderWarningTarget(
          render,
          onClick,
          props["aria-disabled"],
        )
      : false

  const triggerWithWarningRef = useMergedRefs<HTMLElement>(
    triggerElementRef,
    ref,
  )
  const {
    fallbackId: resolvedFallbackTriggerId,
    syncedId: syncedTriggerId,
    ref: mergedTriggerRef,
  } = useSyncedRenderElementId<HTMLElement>({
    render,
    id: idProp,
    fallbackId: fallbackTriggerId,
    ref: triggerWithWarningRef,
    ready: surface === "popover",
  })

  useIsomorphicLayoutEffect(() => {
    if (
      surface !== "popover" ||
      registerTriggerId === undefined ||
      syncedTriggerId.length === 0
    ) {
      return
    }
    return registerTriggerId(syncedTriggerId)
  }, [registerTriggerId, surface, syncedTriggerId])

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
        '[systheme] HybridTooltip: Detected an <a href> link or clickable button inside <HybridTooltip> on the "popover" Surface. Coarse touch taps open the Popover instead of firing primary actions cleanly. Use <HybridActionTooltip> for action buttons and <a href> links.',
      )
    }
  }, [staticInteractiveTarget, surface])

  const isTriggerDisabled = disabledProp ?? context.disabled
  const isPopupDisabled = Boolean(context.disabled || isTriggerDisabled)

  const handlePopoverClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (isPopupDisabled && hasPreventBaseUIHandler(event)) {
      event.preventBaseUIHandler()
    }
    onClick?.(event)
  }

  if (surface === "popover") {
    const effectiveDelay =
      delay ?? providerContext.delay ?? DEFAULT_POPOVER_OPEN_DELAY
    const effectiveCloseDelay =
      closeDelay ?? providerContext.closeDelay ?? DEFAULT_POPOVER_CLOSE_DELAY

    return (
      <PopoverTrigger
        ref={mergedTriggerRef}
        id={resolvedFallbackTriggerId}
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
      ref={mergedTriggerRef}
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

const HYBRID_POPOVER_REDUCED_MOTION_CLASS =
  "motion-reduce:animate-none motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none motion-reduce:transition-none motion-reduce:duration-0"

const HYBRID_TOOLTIP_REDUCED_MOTION_CLASS = `${HYBRID_POPOVER_REDUCED_MOTION_CLASS} motion-reduce:data-[state=delayed-open]:animate-none`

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

  const isOpen = use(HybridTooltipOpenContext)
  const needsAutoLabelledBy =
    context.surface === "popover" &&
    props["aria-label"] === undefined &&
    props["aria-labelledby"] === undefined
  const triggerIdStore = context.triggerIdStore
  const registeredTriggerId = useSyncExternalStore(
    isOpen && needsAutoLabelledBy && triggerIdStore !== undefined
      ? triggerIdStore.subscribe
      : subscribeNoop,
    needsAutoLabelledBy && triggerIdStore !== undefined
      ? triggerIdStore.getSnapshot
      : getNullTriggerId,
    getNullTriggerId,
  )

  if (context.surface === "popover") {
    const fallbackAriaLabelledBy = needsAutoLabelledBy
      ? (registeredTriggerId ?? undefined)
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
          "w-fit max-w-xs",
          HYBRID_POPOVER_REDUCED_MOTION_CLASS,
          className,
        )}
        {...props}
      >
        {children}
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
      className={cn(HYBRID_TOOLTIP_REDUCED_MOTION_CLASS, className)}
      {...props}
    >
      {children}
    </TooltipContent>
  )
}
