"use client"

import {
  Fragment,
  use,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  type ComponentProps,
  type ReactNode,
} from "react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  PickerApply,
  PickerCancel,
  PickerClear,
  PickerFooter,
  PickerPreset,
  PickerPresets,
  PickerReset,
  PickerShellClose,
  PickerShellContent,
  PickerShellDescription,
  PickerShellHeader,
  PickerShellPanel,
  PickerShellTitle,
  PickerShellTrigger,
  preventPendingInputBlurMouseDown,
  usePickerContainerScope,
  usePickerRootIdOwner,
  usePickerShellChrome,
  type PickerActionProps,
  type PickerContainerKind,
  type PickerFooterProps,
  type PickerPresetProps,
  type PickerPresetsProps,
  type PickerShellCloseProps,
  type PickerShellContentProps,
  type PickerShellDescriptionProps,
  type PickerShellHeaderProps,
  type PickerShellPanelProps,
  type PickerShellTitleProps,
  type PickerShellTriggerProps,
} from "@/components/ui/picker-shell"
import {
  PickerTabs,
  PickerTabsList,
  PickerTabsPanel,
  PickerTabsTrigger,
  findPickerTabsInitialFocusTarget,
  type PickerTabsListProps,
  type PickerTabsPanelProps,
  type PickerTabsProps,
  type PickerTabsTriggerProps,
} from "@/components/ui/picker-tabs"
import {
  TimePickerActionsContext,
  TimePickerColumnBase,
  TimePickerColumnsBase,
  TimePickerCommittedContext,
  TimePickerConfigContext,
  TimePickerContainerContext,
  TimePickerDisplayContext,
  TimePickerInputBase,
  TimePickerListBase,
  TimePickerSlotBase,
  TimePickerSlotsBase,
  readCurrentWallTimeParts,
  type TimePickerActionsContextValue,
  type TimePickerColumnBaseProps,
  type TimePickerColumnsBaseProps,
  type TimePickerCommittedContextValue,
  type TimePickerConfigContextValue,
  type TimePickerDisplayContextValue,
  type TimePickerInputBaseProps,
  type TimePickerListBaseProps,
  type TimePickerSlotBaseProps,
  type TimePickerSlotsBaseProps,
  type TimeSlotDescriptor,
  type TimeSlotRangeDecoration,
} from "@/components/ui/time-picker-base"
import {
  NOOP,
  TimeRangeTabPanelBoundContext,
  TimeRangeTabsContext,
  useTimeRangeActions,
  useTimeRangeCommitted,
  useTimeRangeConfig,
  useTimeRangeDisplay,
  warnedTimeRangeMisuse,
  type TimeRangeBound,
  type TimeRangeSlotDescriptor,
  type TimeRangeTabsContextValue,
} from "@/components/ui/time-range-picker-base-core"
import { InputCapabilityContext } from "@/lib/input-capability-context"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"
import { normalizeSurfaceKind, warnDevOnce } from "@/lib/responsive-engine"
import {
  areTimeRangesEqual,
  computeAppliedDurationRange,
  evaluateTimeRangeSlotState,
  firstEnabledTime,
  hasEnabledTime,
  isOvernightTimeRange,
  parseTimeValue,
  resolveEnabledTimeRangePreset,
  resolveTimeRangeSlotDisplayMeta,
  type TimeGrid,
  type TimeParts,
  type TimeRangeValue,
  type TimeValue,
} from "@/lib/time-grid"

export type {
  TimeListDisabledBehavior,
  TimePickerScrollBodyAdapter,
  TimePickerScrollBodyProps,
  TimePickerTriggerAdapter,
  TimeSlotDisabledBehavior,
} from "@/components/ui/time-picker-base"
export {
  TimeRangePickerRootBase,
  useTimeRangeActions,
  useTimeRangePicker,
  type TimeRangeBound,
  type TimeRangeDurationPolicy,
  type TimeRangeFormatDurationFn,
  type TimeRangeParts,
  type TimeRangePickerActionsContextValue,
  type TimeRangePickerActionsHandle,
  type TimeRangePickerCommittedContextValue,
  type TimeRangePickerConfigContextValue,
  type TimeRangePickerDisplayContextValue,
  type TimeRangePickerHookActions,
  type TimeRangePickerHookMeta,
  type TimeRangePickerHookState,
  type TimeRangePickerRootBaseProps,
  type TimeRangePickerShellRenderProps,
  type TimeRangeSlotDescriptor,
  type UseTimeRangePickerResult,
} from "@/components/ui/time-range-picker-base-core"

const DEFAULT_TRIGGER_RENDER = <Button variant="outline" />
const ACTIVE_FOCUSABLE_SELECTOR =
  '[tabindex="0"]:not([disabled]):not([aria-disabled="true"]), input:not([disabled]), button:not([disabled]):not([aria-disabled="true"]), select:not([disabled]), textarea:not([disabled])'
const NON_INPUT_FOCUSABLE_SELECTOR =
  '[tabindex="0"]:not(input):not(textarea):not(select):not([disabled]):not([aria-disabled="true"]), button:not([disabled]):not([aria-disabled="true"])'

function NextDayBadge(p: {
  readonly show: boolean
  readonly label: string
  readonly announcement: string
}) {
  if (!p.show) return null
  return (
    <>
      {" "}
      <span className="text-xs font-normal" aria-hidden="true">
        {p.label}
      </span>
      <span className="sr-only"> {p.announcement}</span>
    </>
  )
}

export interface TimeRangePickerTriggerBaseProps extends PickerShellTriggerProps {
  readonly bound?: TimeRangeBound | undefined
}

export function TimeRangePickerTriggerBase({
  id: idProp,
  bound,
  render,
  nativeButton,
  disabled: disabledProp,
  "aria-invalid": ariaInvalidProp,
  "aria-required": ariaRequiredProp,
  className,
  ref,
  ...props
}: TimeRangePickerTriggerBaseProps) {
  const config = useTimeRangeConfig()
  const committed = useTimeRangeCommitted()
  const actions = useTimeRangeActions()
  const TriggerComponent = config.triggerAdapter ?? PickerShellTrigger
  const fallbackId = useId()
  const claimedRootId = usePickerRootIdOwner("trigger", idProp, bound !== "to")
  const triggerId = idProp ?? claimedRootId ?? fallbackId

  const registerRef = useCallback(
    (node: HTMLElement | null) => {
      const c1 = actions.registerTriggerId(triggerId, bound, node)
      const c2 = actions.registerFocusTarget("trigger", node, bound)
      return () => {
        c1()
        c2()
      }
    },
    [actions, bound, triggerId],
  )
  const mergedRef = useMergedRefs(registerRef, ref)

  const resolvedDisabled = disabledProp ?? config.disabled
  const resolvedAriaInvalid =
    ariaInvalidProp ??
    (config.ariaInvalid || committed.partialBlurError ? true : undefined)
  const isInvalid =
    resolvedAriaInvalid === true || resolvedAriaInvalid === "true"

  return (
    <TriggerComponent
      ref={mergedRef}
      id={triggerId}
      data-time-range-picker-part="trigger"
      data-bound={bound}
      data-incomplete={committed.isPartial ? "" : undefined}
      data-readonly={config.readOnly ? "" : undefined}
      data-invalid={isInvalid ? "" : undefined}
      disabled={resolvedDisabled}
      aria-invalid={resolvedAriaInvalid}
      aria-required={ariaRequiredProp}
      render={render ?? DEFAULT_TRIGGER_RENDER}
      nativeButton={nativeButton ?? (render === undefined ? true : undefined)}
      className={cn("justify-start font-normal tabular-nums", className)}
      {...props}
    />
  )
}

export interface TimeRangePickerValueBaseProps extends Omit<
  ComponentProps<"span">,
  "children"
> {
  readonly bound?: TimeRangeBound | undefined
  readonly placeholder?: ReactNode | undefined
  readonly children?:
    ReactNode | ((value: TimeRangeValue) => ReactNode) | undefined
}

export function TimeRangePickerValueBase({
  bound,
  placeholder,
  className,
  children,
  ...props
}: TimeRangePickerValueBaseProps) {
  const config = useTimeRangeConfig()
  const committed = useTimeRangeCommitted()
  const range = committed.triggerValue
  const fromVal = range?.from ?? null
  const toVal = range?.to ?? null
  const overnight =
    fromVal !== null && toVal !== null && isOvernightTimeRange(fromVal, toVal)
  const isHalf = (fromVal === null) !== (toVal === null)
  const boundVal = bound === "from" ? fromVal : bound === "to" ? toVal : null
  const isEmptyState =
    children === undefined &&
    (bound !== undefined
      ? boundVal === null
      : fromVal === null && toVal === null)
  const showNextDay =
    children === undefined &&
    overnight &&
    (bound === undefined || bound === "to")

  const content: ReactNode =
    children !== undefined ? (
      typeof children === "function" ? (
        children(range)
      ) : (
        children
      )
    ) : bound !== undefined ? (
      boundVal !== null ? (
        config.format(boundVal)
      ) : (
        (placeholder ?? null)
      )
    ) : fromVal === null && toVal === null ? (
      (placeholder ?? null)
    ) : (
      <>
        {fromVal !== null
          ? config.format(fromVal)
          : (placeholder ?? config.labels.start)}{" "}
        {config.labels.rangeSeparator}{" "}
        {toVal !== null
          ? config.format(toVal)
          : (placeholder ?? config.labels.end)}
      </>
    )

  return (
    <span
      data-slot="time-range-picker-value"
      data-bound={bound}
      data-placeholder={isEmptyState ? "" : undefined}
      data-incomplete={
        committed.isPartial || (children === undefined && isHalf)
          ? ""
          : undefined
      }
      data-next-day={showNextDay ? "" : undefined}
      className={cn(
        "tabular-nums",
        isEmptyState && "data-[placeholder]:text-muted-foreground",
        className,
      )}
      {...props}
    >
      {content}
      <NextDayBadge
        show={showNextDay}
        label={config.labels.nextDay}
        announcement={config.labels.nextDayAnnouncement}
      />
    </span>
  )
}

export interface TimeRangePickerDurationBaseProps extends Omit<
  ComponentProps<"span">,
  "children"
> {
  readonly placeholder?: ReactNode | undefined
  readonly children?:
    | ReactNode
    | ((durationSeconds: number | null, label: string | null) => ReactNode)
    | undefined
}

export function TimeRangePickerDurationBase({
  placeholder,
  className,
  children,
  ...props
}: TimeRangePickerDurationBaseProps) {
  const config = useTimeRangeConfig()
  const display = useTimeRangeDisplay()
  const formatted =
    display.durationSeconds !== null
      ? config.formatDuration(display.durationSeconds, config.granularity)
      : null

  return (
    <span
      data-slot="time-range-picker-duration"
      data-incomplete={display.isPartial ? "" : undefined}
      data-next-day={display.isOvernight ? "" : undefined}
      data-placeholder={formatted === null ? "" : undefined}
      className={cn("text-xs text-muted-foreground tabular-nums", className)}
      {...props}
    >
      {typeof children === "function"
        ? children(display.durationSeconds, formatted)
        : children !== undefined
          ? children
          : (formatted ?? placeholder ?? null)}
    </span>
  )
}

export function TimeRangePickerOverlayScope({
  children,
}: {
  readonly children: ReactNode
}) {
  const actions = useTimeRangeActions()
  useIsomorphicLayoutEffect(() => actions.registerOverlayBody(), [actions])
  return (
    <TimePickerContainerContext value="overlay">
      {children}
    </TimePickerContainerContext>
  )
}

export type TimeRangePickerContentBaseProps = PickerShellContentProps

export function TimeRangePickerContentBase({
  finalFocus,
  className,
  children,
  ...props
}: TimeRangePickerContentBaseProps) {
  const config = useTimeRangeConfig()
  const actions = useTimeRangeActions()
  const resolvedFinalFocus = useCallback(
    () => actions.getLastTriggerElement() ?? true,
    [actions],
  )

  return (
    <PickerShellContent
      data-time-range-picker-part="content"
      data-surface={config.surface}
      finalFocus={finalFocus ?? resolvedFinalFocus}
      // overflow-x-auto: standalone popover caps width to viewport on narrow mobile; inner header/views/footer own horizontal and vertical padding.
      className={cn(
        "w-auto max-w-[calc(100vw-1rem)] overflow-x-auto p-0 has-[>[data-presets-layout=side]]:grid has-[>[data-presets-layout=side]]:grid-cols-[auto_1fr]",
        className,
      )}
      {...props}
    >
      <TimeRangePickerOverlayScope>{children}</TimeRangePickerOverlayScope>
    </PickerShellContent>
  )
}

export type TimeRangePickerPanelBaseProps = Omit<
  PickerShellPanelProps,
  "dataSlot"
>

export function TimeRangePickerPanelBase({
  className,
  children,
  ref,
  ...props
}: TimeRangePickerPanelBaseProps) {
  const config = useTimeRangeConfig()
  const display = useTimeRangeDisplay()
  const actions = useTimeRangeActions()
  const registerPanelRef = useCallback(
    (node: HTMLDivElement | null) => actions.registerFocusTarget("panel", node),
    [actions],
  )
  const mergedRef = useMergedRefs(registerPanelRef, ref)

  return (
    <PickerShellPanel
      ref={mergedRef}
      dataSlot="time-range-picker-panel"
      data-readonly={config.readOnly ? "" : undefined}
      data-disabled={config.disabled ? "" : undefined}
      data-incomplete={display.isPartial ? "" : undefined}
      data-invalid={
        config.ariaInvalid || display.partialBlurError ? "" : undefined
      }
      className={cn(
        "sm:has-[>[data-presets-layout=side]]:grid sm:has-[>[data-presets-layout=side]]:grid-cols-[auto_1fr]",
        className,
      )}
      {...props}
    >
      <TimePickerContainerContext value="inline">
        {children}
      </TimePickerContainerContext>
    </PickerShellPanel>
  )
}

export type TimeRangePickerHeaderBaseProps = Omit<
  PickerShellHeaderProps,
  "dataSlot"
>
export const TimeRangePickerHeaderBase = ({
  className,
  ...props
}: TimeRangePickerHeaderBaseProps) => (
  <PickerShellHeader
    dataSlot="time-range-picker-header"
    data-time-range-picker-part="header"
    className={cn("col-span-full", className)}
    {...props}
  />
)

export type TimeRangePickerTitleBaseProps = Omit<
  PickerShellTitleProps,
  "dataSlot"
>
export const TimeRangePickerTitleBase = (
  props: TimeRangePickerTitleBaseProps,
) => (
  <PickerShellTitle
    dataSlot="time-range-picker-title"
    data-time-range-picker-part="title"
    {...props}
  />
)

export type TimeRangePickerDescriptionBaseProps = Omit<
  PickerShellDescriptionProps,
  "dataSlot"
>
export const TimeRangePickerDescriptionBase = (
  props: TimeRangePickerDescriptionBaseProps,
) => (
  <PickerShellDescription
    dataSlot="time-range-picker-description"
    data-time-range-picker-part="description"
    {...props}
  />
)

export type TimeRangePickerCloseBaseProps = PickerShellCloseProps
export const TimeRangePickerCloseBase = (
  props: TimeRangePickerCloseBaseProps,
) => <PickerShellClose data-time-range-picker-part="close" {...props} />

export type TimeRangePickerTabsBaseProps = Omit<
  PickerTabsProps,
  "value" | "defaultValue" | "onValueChange" | "surface"
>

function bindElementInMap(
  map: Map<TimeRangeBound, HTMLElement>,
  bound: TimeRangeBound,
  el: HTMLElement | null,
): () => void {
  if (el === null) return NOOP
  map.set(bound, el)
  return () => {
    if (map.get(bound) === el) map.delete(bound)
  }
}

export function TimeRangePickerTabsBase({
  className,
  children,
  ...props
}: TimeRangePickerTabsBaseProps) {
  const config = useTimeRangeConfig()
  const display = useTimeRangeDisplay()
  const actions = useTimeRangeActions()
  const inputCapabilityCtx = use(InputCapabilityContext)

  const tabsRootRef = useRef<HTMLDivElement | null>(null)
  const panelsRef = useRef<Map<TimeRangeBound, HTMLElement>>(new Map())
  const triggersRef = useRef<Map<TimeRangeBound, HTMLElement>>(new Map())
  const pendingFocusBoundRef = useRef<TimeRangeBound | null>(null)
  const pendingFocusCoarseRef = useRef(false)
  const pendingFocusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  )
  const lastPointerTypeRef = useRef<string | null>(null)
  const activeBoundRef = useRef<TimeRangeBound>(display.activeBound)

  useIsomorphicLayoutEffect(() => {
    activeBoundRef.current = display.activeBound
  }, [display.activeBound])

  const clearPendingFocus = useCallback(() => {
    pendingFocusBoundRef.current = null
    pendingFocusCoarseRef.current = false
    if (pendingFocusTimerRef.current !== null) {
      clearTimeout(pendingFocusTimerRef.current)
      pendingFocusTimerRef.current = null
    }
  }, [])

  useEffect(() => clearPendingFocus, [clearPendingFocus])

  const registerTabPanel = useCallback(
    (bound: TimeRangeBound, el: HTMLElement | null) =>
      bindElementInMap(panelsRef.current, bound, el),
    [],
  )
  const registerTabTrigger = useCallback(
    (bound: TimeRangeBound, el: HTMLElement | null) =>
      bindElementInMap(triggersRef.current, bound, el),
    [],
  )

  const focusBoundBeforeSwitch = useCallback(
    (nextBound: TimeRangeBound) => {
      actions.flushPendingInputs()
      clearPendingFocus()

      // Move focus cleanly out of the departing panel before declarative
      // `inert` engages without mutating inactive panel DOM attributes.
      const departingPanel = panelsRef.current.get(activeBoundRef.current)
      if (
        typeof document !== "undefined" &&
        departingPanel !== undefined &&
        departingPanel.contains(document.activeElement)
      ) {
        ;(
          triggersRef.current.get(nextBound) ??
          triggersRef.current.get(activeBoundRef.current)
        )?.focus({ preventScroll: true })
      }

      pendingFocusBoundRef.current = nextBound
      pendingFocusCoarseRef.current =
        inputCapabilityCtx.inputCapability === "coarse" ||
        (inputCapabilityCtx.inputCapability !== "fine" &&
          (lastPointerTypeRef.current === "touch" ||
            (lastPointerTypeRef.current === null &&
              typeof navigator !== "undefined" &&
              navigator.maxTouchPoints > 0)))
      pendingFocusTimerRef.current = setTimeout(() => {
        pendingFocusTimerRef.current = null
        pendingFocusBoundRef.current = null
        pendingFocusCoarseRef.current = false
      }, 0)

      actions.setActiveBound(nextBound)
    },
    [actions, clearPendingFocus, inputCapabilityCtx.inputCapability],
  )

  useIsomorphicLayoutEffect(
    () => actions.registerTabsAdvanceHandler(focusBoundBeforeSwitch),
    [actions, focusBoundBeforeSwitch],
  )

  useIsomorphicLayoutEffect(() => {
    if (pendingFocusBoundRef.current !== display.activeBound) {
      return
    }
    const isCoarse = pendingFocusCoarseRef.current
    clearPendingFocus()
    const activePanel = panelsRef.current.get(display.activeBound)
    if (activePanel !== undefined) {
      const target = isCoarse
        ? (activePanel.querySelector<HTMLElement>(
            NON_INPUT_FOCUSABLE_SELECTOR,
          ) ?? triggersRef.current.get(display.activeBound))
        : (activePanel.querySelector<HTMLElement>(ACTIVE_FOCUSABLE_SELECTOR) ??
          findPickerTabsInitialFocusTarget(tabsRootRef.current) ??
          activePanel)
      target?.focus({ preventScroll: true })
      return
    }
    if (!isCoarse) {
      findPickerTabsInitialFocusTarget(tabsRootRef.current)?.focus({
        preventScroll: true,
      })
    }
  }, [clearPendingFocus, display.activeBound])

  const tabsContext = useMemo<TimeRangeTabsContextValue>(
    () => ({ isInsideTabs: true, registerTabPanel, registerTabTrigger }),
    [registerTabPanel, registerTabTrigger],
  )

  const handleTabChange = useCallback(
    (nextValue: unknown) => {
      if (nextValue === "from" || nextValue === "to") {
        clearPendingFocus()
        actions.flushPendingInputs()
        actions.setActiveBound(nextValue)
      }
    },
    [actions, clearPendingFocus],
  )

  const isAdapted = normalizeSurfaceKind(config.surface) !== "native"

  return (
    <TimeRangeTabsContext value={tabsContext}>
      <div
        ref={tabsRootRef}
        data-slot="time-range-picker-tabs"
        data-responsive-overlay-body={isAdapted ? "" : undefined}
        onPointerDownCapture={(event) => {
          lastPointerTypeRef.current = event.pointerType
        }}
        onKeyDownCapture={() => {
          lastPointerTypeRef.current = "keyboard"
        }}
        className={cn(
          "w-full",
          isAdapted && "flex min-h-0 flex-1 flex-col",
          className,
        )}
      >
        <PickerTabs
          surface={config.surface}
          value={display.activeBound}
          onValueChange={handleTabChange}
          className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[auto_minmax(0,1fr)] gap-0"
          {...props}
        >
          {children}
        </PickerTabs>
      </div>
    </TimeRangeTabsContext>
  )
}

export type TimeRangePickerTabsListBaseProps = PickerTabsListProps

export function TimeRangePickerTabsListBase({
  children,
  className,
  ...props
}: TimeRangePickerTabsListBaseProps) {
  return (
    <PickerTabsList
      data-slot="time-range-picker-tabs-list"
      className={cn(
        "col-start-1 col-end-2 row-start-1 row-end-2 mx-3 my-1.5 grid w-auto shrink-0 grid-cols-2",
        className,
      )}
      {...props}
    >
      {children ?? (
        <>
          <TimeRangePickerTabBase bound="from" />
          <TimeRangePickerTabBase bound="to" />
        </>
      )}
    </PickerTabsList>
  )
}

export interface TimeRangePickerTabBaseProps extends Omit<
  PickerTabsTriggerProps,
  "value"
> {
  readonly bound: TimeRangeBound
}

export function TimeRangePickerTabBase({
  bound,
  className,
  children,
  ref,
  ...props
}: TimeRangePickerTabBaseProps) {
  const config = useTimeRangeConfig()
  const display = useTimeRangeDisplay()
  const tabsCtx = use(TimeRangeTabsContext)
  const registerRef = useCallback(
    (node: HTMLElement | null) => tabsCtx.registerTabTrigger(bound, node),
    [bound, tabsCtx],
  )
  const mergedRef = useMergedRefs(registerRef, ref)

  const boundVal =
    bound === "from"
      ? (display.value?.from ?? null)
      : (display.value?.to ?? null)
  const isNextDay = bound === "to" && display.isOvernight

  return (
    <PickerTabsTrigger
      ref={mergedRef}
      value={bound}
      data-slot="time-range-picker-tab"
      data-bound={bound}
      data-next-day={isNextDay ? "" : undefined}
      className={cn("gap-1.5 tabular-nums", className)}
      {...props}
    >
      {children ?? (
        <>
          <span>
            {bound === "from" ? config.labels.start : config.labels.end}
          </span>
          {boundVal !== null ? (
            <span className="font-normal">{config.format(boundVal)}</span>
          ) : null}
          <NextDayBadge
            show={isNextDay}
            label={config.labels.nextDay}
            announcement={config.labels.nextDayAnnouncement}
          />
        </>
      )}
    </PickerTabsTrigger>
  )
}

export interface TimeRangePickerTabPanelBaseProps extends Omit<
  PickerTabsPanelProps,
  "value"
> {
  readonly bound?: TimeRangeBound | undefined
}

export function TimeRangePickerTabPanelBase({
  bound,
  keepMounted,
  className,
  children,
  ref,
  ...props
}: TimeRangePickerTabPanelBaseProps) {
  const display = useTimeRangeDisplay()
  const tabsCtx = use(TimeRangeTabsContext)
  const registerRef = useCallback(
    (node: HTMLDivElement | null) =>
      bound !== undefined ? tabsCtx.registerTabPanel(bound, node) : NOOP,
    [bound, tabsCtx],
  )
  const mergedRef = useMergedRefs(registerRef, ref)
  const resolvedBound = bound ?? display.activeBound
  const isKeepMounted = keepMounted ?? bound !== undefined
  const panelClass = cn(
    "col-start-1 col-end-2 row-start-2 row-end-3 flex min-h-0 flex-col data-[hidden]:pointer-events-none data-[hidden]:invisible",
    className,
  )

  return (
    <PickerTabsPanel
      ref={mergedRef}
      value={resolvedBound}
      keepMounted={isKeepMounted}
      hidden={bound !== undefined && isKeepMounted ? false : undefined}
      inert={
        bound !== undefined && display.activeBound !== bound ? true : undefined
      }
      data-slot="time-range-picker-tab-panel"
      data-bound={resolvedBound}
      className={panelClass}
      {...props}
    >
      <Fragment key={bound === undefined ? display.activeBound : undefined}>
        <TimeRangeTabPanelBoundContext value={resolvedBound}>
          {children}
        </TimeRangeTabPanelBoundContext>
      </Fragment>
    </PickerTabsPanel>
  )
}

function TimeRangeBoundBridge({
  bound,
  gridOverride,
  autoAdvance = false,
  sourceOverride,
  children,
}: {
  readonly bound: TimeRangeBound
  readonly gridOverride?: TimeGrid | undefined
  readonly autoAdvance?: boolean | undefined
  readonly sourceOverride?: "overlay" | "external" | "inline" | undefined
  readonly children: ReactNode
}) {
  const config = useTimeRangeConfig()
  const display = useTimeRangeDisplay()
  const actions = useTimeRangeActions()
  const scope = usePickerContainerScope()
  const container: PickerContainerKind = sourceOverride ?? scope.container

  const resolvedGrid =
    gridOverride ?? (bound === "to" ? display.derivedToGrid : config.fromGrid)
  const firstEnabled = useMemo(
    () => firstEnabledTime(resolvedGrid),
    [resolvedGrid],
  )
  const boundLabels = useMemo(
    () => ({
      ...config.labels,
      input:
        bound === "from"
          ? config.labels.startInputLabel
          : config.labels.endInputLabel,
    }),
    [bound, config.labels],
  )

  const boundVal: TimeValue =
    bound === "from"
      ? (display.value?.from ?? null)
      : (display.value?.to ?? null)
  const committedBoundVal: TimeValue =
    bound === "from"
      ? (display.committedValue?.from ?? null)
      : (display.committedValue?.to ?? null)
  const isExternalBound = container === "external"
  const effectiveExternalVal = isExternalBound ? boundVal : committedBoundVal
  const effectiveExternalParts = useMemo(
    () => parseTimeValue(effectiveExternalVal),
    [effectiveExternalVal],
  )
  const boundParts = useMemo(() => parseTimeValue(boundVal), [boundVal])
  const isMissingThisBound =
    display.isFormPartial &&
    (boundVal === null ||
      (bound === "to" && display.value?.from != null && !display.isComplete))
  const canOwnInputValidity =
    container === "overlay"
      ? false
      : bound === "from"
        ? display.canOwnFromInputValidity
        : display.canOwnToInputValidity

  const boundConfig = useMemo<TimePickerConfigContextValue>(
    () => ({
      ...config,
      id: bound === "from" ? config.id : undefined,
      labels: boundLabels,
      grid: resolvedGrid,
      firstEnabled,
      ariaInvalid:
        config.ariaInvalid || (display.partialBlurError && isMissingThisBound),
      closeOnSelect: bound === "from" ? false : config.closeOnSelect,
      dataSlotPrefix: "time-range-picker",
      bound,
      incomplete: display.isPartial,
      inputTriggerId:
        bound === "from"
          ? config.defaultFromInputTriggerId
          : config.defaultToInputTriggerId,
      inputValidityMessage: isMissingThisBound
        ? config.labels.incompleteRangeError
        : undefined,
      canOwnInputValidity,
    }),
    [
      bound,
      boundLabels,
      canOwnInputValidity,
      config,
      display.isPartial,
      display.partialBlurError,
      firstEnabled,
      isMissingThisBound,
      resolvedGrid,
    ],
  )

  const boundCommitted = useMemo<TimePickerCommittedContextValue>(
    () => ({
      committedValue: effectiveExternalVal,
      committedParts: effectiveExternalParts,
      open: display.open,
    }),
    [display.open, effectiveExternalParts, effectiveExternalVal],
  )

  const toValueRef = useRef<TimeValue>(display.value?.to ?? null)
  useIsomorphicLayoutEffect(() => {
    toValueRef.current = display.value?.to ?? null
  }, [display.value?.to])

  const boundDisplay = useMemo<TimePickerDisplayContextValue>(
    () => ({
      displayValue: boundVal,
      displayParts: boundParts,
      isDirty: display.isDirty,
      isEmpty: boundVal === null,
      mode: display.mode,
      canCommit: display.canCommit,
      canClear: display.canClear,
      canReset: display.canReset,
    }),
    [
      boundParts,
      boundVal,
      display.canClear,
      display.canCommit,
      display.canReset,
      display.isDirty,
      display.mode,
    ],
  )

  const boundActions = useMemo<TimePickerActionsContextValue>(
    () => ({
      ...actions,
      select: (next, opts) =>
        actions.selectBound(bound, next, {
          ...opts,
          source: container,
          autoAdvance,
        }),
      setValue: (next) =>
        actions.selectBound(bound, next, { source: "external" }),
      commitExternalValue: (next) =>
        actions.selectBound(bound, next, { source: "external" }),
      now: () => actions.now(bound),
      announceValue: NOOP,
      announceText: NOOP,
      getColumnGoal: () => actions.getColumnGoal(bound),
      setColumnGoal: (g) => actions.setColumnGoal(bound, g),
      resetColumnGoal: () => actions.resetColumnGoal(bound),
      registerFocusTarget: (role, el) =>
        actions.registerFocusTarget(role, el, bound),
      syncProxyDomValue: NOOP,
      onConfirm: () => {
        if (bound === "from" && toValueRef.current == null) {
          actions.advanceToBound("to")
          return true
        }
        return false
      },
      onExternalEnter: (details) => actions.handleExternalEnter(bound, details),
      onExternalBlur: (event) => actions.handleExternalBlur(bound, event),
      registerInputElement:
        container !== "overlay"
          ? (el) => actions.registerBoundInputElement(bound, container, el)
          : undefined,
    }),
    [actions, autoAdvance, bound, container],
  )

  return (
    <TimePickerConfigContext value={boundConfig}>
      <TimePickerActionsContext value={boundActions}>
        <TimePickerCommittedContext value={boundCommitted}>
          <TimePickerDisplayContext value={boundDisplay}>
            {children}
          </TimePickerDisplayContext>
        </TimePickerCommittedContext>
      </TimePickerActionsContext>
    </TimePickerConfigContext>
  )
}

export interface TimeRangePickerColumnsBaseProps extends TimePickerColumnsBaseProps {
  readonly bound?: TimeRangeBound | undefined
}

export function TimeRangePickerColumnsBase({
  bound,
  ...props
}: TimeRangePickerColumnsBaseProps) {
  const display = useTimeRangeDisplay()
  const panelBound = use(TimeRangeTabPanelBoundContext)
  const nextBound = bound ?? panelBound ?? display.activeBound
  return (
    <TimeRangeBoundBridge bound={nextBound}>
      <TimePickerColumnsBase {...props} />
    </TimeRangeBoundBridge>
  )
}

export type TimeRangePickerColumnBaseProps = TimePickerColumnBaseProps
export const TimeRangePickerColumnBase = TimePickerColumnBase

export interface TimeRangePickerInputBaseProps extends TimePickerInputBaseProps {
  readonly bound?: TimeRangeBound | undefined
}

export function TimeRangePickerInputBase({
  bound,
  ...props
}: TimeRangePickerInputBaseProps) {
  const config = useTimeRangeConfig()
  const display = useTimeRangeDisplay()
  const scope = usePickerContainerScope()
  const panelBound = use(TimeRangeTabPanelBoundContext)
  const isExternal = scope.container === "external"

  useEffect(() => {
    if (isExternal && bound === undefined) {
      warnDevOnce(
        warnedTimeRangeMisuse,
        `${config.componentName}:external-input-missing-bound`,
        `[shadcn-extended] External ${config.componentName}Input requires an explicit bound="from" | "to" prop. Defaulting to "from".`,
      )
    }
  }, [bound, config.componentName, isExternal])

  const resolvedBound = isExternal
    ? (bound ?? "from")
    : (bound ?? panelBound ?? display.activeBound)

  const gridOverride =
    isExternal &&
    (resolvedBound === "from" ||
      (resolvedBound === "to" && display.value?.from == null))
      ? config.baseGrid
      : undefined

  return (
    <TimeRangeBoundBridge
      bound={resolvedBound}
      gridOverride={gridOverride}
      sourceOverride={isExternal ? "external" : undefined}
    >
      <TimePickerInputBase {...props} />
    </TimeRangeBoundBridge>
  )
}

function useRangeSlotDecorators<TChildren>(
  mode: "standalone" | TimeRangeBound,
  children: TChildren,
) {
  const config = useTimeRangeConfig()
  const display = useTimeRangeDisplay()

  const evaluate = useCallback(
    (entry: TimeSlotDescriptor) => {
      const s = evaluateTimeRangeSlotState({
        value: entry.value,
        parts: entry.parts,
        entryIsNextDay: entry.isNextDay,
        range: display.value,
        rangeParts: display.parts,
        isOvernight: display.isOvernight,
        derivedToGrid: display.derivedToGrid,
        rules: config.rules,
        isRangeDisabled: config.isRangeDisabled,
        mode,
      })
      const meta = resolveTimeRangeSlotDisplayMeta({
        state: s,
        mode,
        granularity: config.granularity,
        formatDuration: config.formatDuration,
        labels: config.labels,
      })
      return { s, meta }
    },
    [config, display, mode],
  )

  const decorateEntry = useCallback(
    (entry: TimeSlotDescriptor): TimeSlotRangeDecoration => {
      const { s, meta } = evaluate(entry)
      return {
        disabled: s.derivedDisabled,
        selected: s.selected,
        ariaPressed: s.ariaPressed,
        isRangeStart: s.isRangeStart,
        isRangeMiddle: s.isRangeMiddle,
        isRangeEnd: s.isRangeEnd,
        isNextDay: s.isNextDay,
        secondaryLabel: meta.secondaryLabel,
        srOnlySuffix: meta.srOnlySuffix,
        nextDayLabel: config.labels.nextDay,
        nextDayAnnouncement: config.labels.nextDayAnnouncement,
      }
    },
    [config.labels.nextDay, config.labels.nextDayAnnouncement, evaluate],
  )

  const wrapRenderer =
    (fn: (slot: TimeRangeSlotDescriptor) => ReactNode) =>
    (entry: TimeSlotDescriptor) => {
      const { s, meta } = evaluate(entry)
      return fn({
        value: entry.value,
        parts: entry.parts,
        label: entry.label,
        disabled: entry.disabled || s.derivedDisabled,
        selected: s.selected,
        isRangeStart: s.isRangeStart,
        isRangeMiddle: s.isRangeMiddle,
        isRangeEnd: s.isRangeEnd,
        isNextDay: s.isNextDay,
        durationSeconds: s.durationSeconds,
        durationLabel: meta.durationLabel,
      })
    }

  return {
    config,
    display,
    decorateEntry,
    wrappedChildren:
      typeof children === "function"
        ? wrapRenderer(children as (slot: TimeRangeSlotDescriptor) => ReactNode)
        : children,
  }
}

export interface TimeRangePickerSlotsBaseProps extends Omit<
  TimePickerSlotsBaseProps,
  "children" | "decorateEntry" | "onSelectSlot"
> {
  readonly bound?: TimeRangeBound | undefined
  readonly children?:
    ReactNode | ((slot: TimeRangeSlotDescriptor) => ReactNode) | undefined
}

export function TimeRangePickerSlotsBase({
  bound,
  children,
  ...props
}: TimeRangePickerSlotsBaseProps) {
  const actions = useTimeRangeActions()
  const display = useTimeRangeDisplay()
  const tabsCtx = use(TimeRangeTabsContext)
  const panelBound = use(TimeRangeTabPanelBoundContext)

  const isBounded =
    bound !== undefined || panelBound !== undefined || tabsCtx.isInsideTabs
  const resolvedBound = bound ?? panelBound ?? display.activeBound
  const mode: "standalone" | TimeRangeBound = isBounded
    ? resolvedBound
    : "standalone"
  const { config, decorateEntry, wrappedChildren } = useRangeSlotDecorators(
    mode,
    children,
  )

  return (
    <TimeRangeBoundBridge
      bound={resolvedBound}
      gridOverride={config.baseGrid}
      autoAdvance={isBounded && resolvedBound === "from"}
    >
      <TimePickerSlotsBase
        decorateEntry={decorateEntry}
        onSelectSlot={
          mode === "standalone" ? actions.handleTwoClickSlot : undefined
        }
        {...props}
      >
        {wrappedChildren as TimePickerSlotsBaseProps["children"]}
      </TimePickerSlotsBase>
    </TimeRangeBoundBridge>
  )
}

export type TimeRangePickerSlotBaseProps = TimePickerSlotBaseProps
export const TimeRangePickerSlotBase = TimePickerSlotBase

export interface TimeRangePickerListBaseProps extends Omit<
  TimePickerListBaseProps,
  "children" | "decorateEntry" | "onSelectOption"
> {
  readonly bound?: TimeRangeBound | undefined
  readonly children?: ((slot: TimeRangeSlotDescriptor) => ReactNode) | undefined
}

export function TimeRangePickerListBase({
  bound,
  children,
  ...props
}: TimeRangePickerListBaseProps) {
  const display = useTimeRangeDisplay()
  const panelBound = use(TimeRangeTabPanelBoundContext)
  const resolvedBound = bound ?? panelBound ?? display.activeBound
  const { config, decorateEntry, wrappedChildren } = useRangeSlotDecorators(
    resolvedBound,
    children,
  )

  const listGrid =
    resolvedBound === "to" &&
    display.parts?.from !== null &&
    config.allowOvernight &&
    !config.baseGrid.isOvernight
      ? display.derivedToGrid
      : config.baseGrid

  return (
    <TimeRangeBoundBridge
      bound={resolvedBound}
      gridOverride={listGrid}
      autoAdvance={resolvedBound === "from"}
    >
      <TimePickerListBase decorateEntry={decorateEntry} {...props}>
        {wrappedChildren as TimePickerListBaseProps["children"]}
      </TimePickerListBase>
    </TimeRangeBoundBridge>
  )
}

// ---------------------------------------------------------------------------
// Presets, DurationPreset, Now, Footer & Actions
// ---------------------------------------------------------------------------

export type TimeRangePickerPresetsBaseProps = Omit<
  PickerPresetsProps,
  "dataSlot"
>
export function TimeRangePickerPresetsBase(
  props: TimeRangePickerPresetsBaseProps,
) {
  return <PickerPresets dataSlot="time-range-picker-presets" {...props} />
}

export interface TimeRangePresetResolveContext {
  readonly now: () => TimeParts
  readonly from: TimeValue
  readonly to: TimeValue
  readonly grid: TimeGrid
}

export interface TimeRangePickerPresetBaseProps extends Omit<
  PickerPresetProps<TimeRangeValue>,
  "dataSlot" | "value" | "resolveOnSelect" | "isActive" | "onSelectPreset"
> {
  readonly value?: TimeRangeValue | undefined
  readonly resolveOnSelect?:
    ((context: TimeRangePresetResolveContext) => TimeRangeValue) | undefined
}

export function TimeRangePickerPresetBase({
  value,
  resolveOnSelect,
  disabled: disabledProp,
  children,
  ...props
}: TimeRangePickerPresetBaseProps) {
  const config = useTimeRangeConfig()
  const display = useTimeRangeDisplay()
  const actions = useTimeRangeActions()

  const staticPreset = useMemo(
    () =>
      resolveOnSelect !== undefined
        ? { valid: true, canonical: undefined as TimeRangeValue | undefined }
        : resolveEnabledTimeRangePreset({
            raw: value,
            rules: config.rules,
            granularity: config.granularity,
            required: config.required,
          }),
    [config.granularity, config.required, config.rules, resolveOnSelect, value],
  )

  const isActive =
    resolveOnSelect === undefined &&
    staticPreset.canonical !== undefined &&
    areTimeRangesEqual(staticPreset.canonical, display.value)
  const isDisabled =
    disabledProp ?? (config.disabled || config.readOnly || !staticPreset.valid)

  const handleSelect = useCallback(() => {
    if (config.disabled || config.readOnly) return
    if (resolveOnSelect !== undefined) {
      const resolved = resolveEnabledTimeRangePreset({
        raw: resolveOnSelect({
          now: () => readCurrentWallTimeParts(config.getNow),
          from: display.value?.from ?? null,
          to: display.value?.to ?? null,
          grid: config.baseGrid,
        }),
        rules: config.rules,
        granularity: config.granularity,
        required: config.required,
      })
      if (resolved.valid && resolved.canonical !== undefined) {
        actions.select(resolved.canonical, { close: config.closeOnSelect })
      }
      return
    }
    if (staticPreset.valid && staticPreset.canonical !== undefined) {
      actions.select(staticPreset.canonical, { close: config.closeOnSelect })
    }
  }, [
    actions,
    config,
    display.value?.from,
    display.value?.to,
    resolveOnSelect,
    staticPreset,
  ])

  const c = staticPreset.canonical
  const defaultLabel: ReactNode =
    children ??
    (c?.from != null && c.to != null
      ? `${config.format(c.from)} ${config.labels.rangeSeparator} ${config.format(c.to)}`
      : null)

  return (
    <PickerPreset<TimeRangeValue>
      dataSlot="time-range-picker-preset"
      value={c}
      isActive={isActive}
      disabled={isDisabled}
      onSelectPreset={handleSelect}
      {...props}
    >
      {defaultLabel}
    </PickerPreset>
  )
}

export interface TimeRangePickerDurationPresetBaseProps extends Omit<
  PickerPresetProps<TimeRangeValue>,
  "dataSlot" | "value" | "resolveOnSelect" | "isActive" | "onSelectPreset"
> {
  readonly durationSeconds: number
}

export function TimeRangePickerDurationPresetBase({
  durationSeconds,
  disabled: disabledProp,
  children,
  ...props
}: TimeRangePickerDurationPresetBaseProps) {
  const config = useTimeRangeConfig()
  const display = useTimeRangeDisplay()
  const actions = useTimeRangeActions()

  const canApply = useMemo(
    () =>
      computeAppliedDurationRange({
        currentRange: display.value,
        durationSeconds,
        rules: config.rules,
        granularity: config.granularity,
      }) !== null,
    [config.granularity, config.rules, display.value, durationSeconds],
  )
  const handleSelect = useCallback(
    () =>
      actions.applyDuration(durationSeconds, { close: config.closeOnSelect }),
    [actions, config.closeOnSelect, durationSeconds],
  )

  return (
    <PickerPreset<TimeRangeValue>
      dataSlot="time-range-picker-duration-preset"
      isActive={
        display.isComplete && display.durationSeconds === durationSeconds
      }
      disabled={
        disabledProp ?? (config.disabled || config.readOnly || !canApply)
      }
      onSelectPreset={handleSelect}
      {...props}
    >
      {children ?? config.formatDuration(durationSeconds, config.granularity)}
    </PickerPreset>
  )
}

export type TimeRangePickerNowBaseProps = Omit<
  ComponentProps<typeof Button>,
  "className"
> & {
  readonly bound?: TimeRangeBound | undefined
  readonly className?: string | undefined
}

type NowClickEvent = Parameters<
  NonNullable<ComponentProps<typeof Button>["onClick"]>
>[0]

type NowMouseDownEvent = Parameters<
  NonNullable<ComponentProps<typeof Button>["onMouseDown"]>
>[0]

export function TimeRangePickerNowBase({
  bound,
  variant = "ghost",
  size,
  disabled: disabledProp,
  onClick,
  onMouseDown,
  className,
  children,
  ...props
}: TimeRangePickerNowBaseProps) {
  const config = useTimeRangeConfig()
  const display = useTimeRangeDisplay()
  const actions = useTimeRangeActions()
  const shell = usePickerShellChrome()
  const panelBound = use(TimeRangeTabPanelBoundContext)
  const resolvedBound = bound ?? panelBound ?? display.activeBound
  const targetGrid =
    resolvedBound === "to" ? display.derivedToGrid : config.fromGrid
  const isAdapted = normalizeSurfaceKind(config.surface) !== "native"
  const hasEnabled = useMemo(() => hasEnabledTime(targetGrid), [targetGrid])

  const handleMouseDown = (event: NowMouseDownEvent) => {
    onMouseDown?.(event)
    preventPendingInputBlurMouseDown(
      event,
      shell.actions.hasRegisteredPendingInputs,
    )
  }

  return (
    <Button
      data-slot="time-range-picker-now"
      data-surface={config.surface}
      data-bound={resolvedBound}
      data-time-picker-discard-input=""
      variant={variant}
      size={size ?? (isAdapted ? "default" : "sm")}
      disabled={
        disabledProp ?? (config.disabled || config.readOnly || !hasEnabled)
      }
      onMouseDown={handleMouseDown}
      onClick={(event: NowClickEvent) => {
        onClick?.(event)
        if (!event.defaultPrevented) {
          actions.now(resolvedBound)
        }
      }}
      className={cn(
        "any-pointer-coarse:min-h-11",
        isAdapted && "min-h-11 px-3",
        className,
      )}
      {...props}
    >
      {children ?? config.labels.now}
    </Button>
  )
}

export type TimeRangePickerActionBaseProps = PickerActionProps
type ActionClickEvent = Parameters<NonNullable<PickerActionProps["onClick"]>>[0]

const RANGE_ACTION_COMPONENTS = {
  apply: PickerApply,
  clear: PickerClear,
  reset: PickerReset,
} as const

type RangeActionKind = keyof typeof RANGE_ACTION_COMPONENTS

function RangeActionButton({
  kind,
  disabled,
  onClick,
  children,
  ...props
}: TimeRangePickerActionBaseProps & { readonly kind: RangeActionKind }) {
  const config = useTimeRangeConfig()
  const display = useTimeRangeDisplay()
  const actions = useTimeRangeActions()
  useIsomorphicLayoutEffect(
    () => (kind === "apply" ? actions.registerApplyButton() : undefined),
    [actions, kind],
  )
  const ActionComponent = RANGE_ACTION_COMPONENTS[kind]
  const canRun = {
    apply: display.canCommit,
    clear: display.canClear,
    reset: display.canReset,
  }[kind]
  const run = kind === "apply" ? actions.commit : actions[kind]
  return (
    <ActionComponent
      disabled={disabled ?? (config.disabled || config.readOnly || !canRun)}
      onClick={(event: ActionClickEvent) => {
        onClick?.(event)
        if (!event.defaultPrevented) {
          event.preventDefault()
          run()
        }
      }}
      {...props}
    >
      {children ?? config.labels[kind]}
    </ActionComponent>
  )
}

export const TimeRangePickerApplyBase = (p: TimeRangePickerActionBaseProps) => (
  <RangeActionButton kind="apply" {...p} />
)
export const TimeRangePickerClearBase = (p: TimeRangePickerActionBaseProps) => (
  <RangeActionButton kind="clear" {...p} />
)
export const TimeRangePickerResetBase = (p: TimeRangePickerActionBaseProps) => (
  <RangeActionButton kind="reset" {...p} />
)
export const TimeRangePickerCancelBase = ({
  onClick,
  children,
  ...props
}: TimeRangePickerActionBaseProps) => {
  const { labels } = useTimeRangeConfig()
  const { cancel } = useTimeRangeActions()
  return (
    <PickerCancel
      onClick={(e: ActionClickEvent) => {
        onClick?.(e)
        if (!e.defaultPrevented) {
          e.preventDefault()
          cancel()
        }
      }}
      {...props}
    >
      {children ?? labels.cancel}
    </PickerCancel>
  )
}

const DEFAULT_TIME_RANGE_FOOTER_ACTIONS = (
  <>
    <TimeRangePickerClearBase className="me-auto" />
    <TimeRangePickerApplyBase />
  </>
)

export type TimeRangePickerFooterBaseProps = PickerFooterProps
export const TimeRangePickerFooterBase = ({
  children,
  ...props
}: TimeRangePickerFooterBaseProps) => (
  <PickerFooter {...props}>
    {children ?? DEFAULT_TIME_RANGE_FOOTER_ACTIONS}
  </PickerFooter>
)
