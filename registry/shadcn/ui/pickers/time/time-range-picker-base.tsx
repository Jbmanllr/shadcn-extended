"use client"

import {
  Fragment,
  use,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ComponentProps,
  type ComponentType,
  type ReactNode,
} from "react"
import { cn } from "cn"

import {
  PickerApply,
  PickerCancel,
  PickerClear,
  PickerFooter,
  PickerNow,
  PickerPreset,
  PickerPresets,
  PickerReset,
  PickerShellClose,
  PickerShellContent,
  PickerShellDescription,
  PickerShellHeader,
  PickerShellPanel,
  PickerShellTitle,
  PickerTriggerButton,
  usePickerContainerScope,
  usePickerRootIdOwner,
  type PickerActionProps,
  mergePickerStateClassName,
  type PickerContainerKind,
  type PickerFooterProps,
  type PickerNowProps,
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
  FOCUSABLE_EXCLUSION_GUARD,
  PickerTabs,
  PickerTabsList,
  PickerTabsPanel,
  PickerTabsTrigger,
  findPickerTabsInitialFocusTarget,
  useTabAutoAdvanceFocus,
  type PickerTabsListProps,
  type PickerTabsPanelProps,
  type PickerTabsProps,
  type PickerTabsTriggerProps,
} from "@/components/ui/picker-tabs"
import {
  SlotNextDayBadge,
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
  type TimeRangePickerConfigContextValue,
  type TimeRangePickerDisplayContextValue,
  type TimeRangeSlotDescriptor,
  type TimeRangeTabsContextValue,
} from "@/components/ui/time-range-picker-base-core"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"
import { normalizeSurfaceKind, warnDevOnce } from "@/lib/runtime-primitives"
import {
  parseTimeValue,
  type TimeParts,
  type TimeValue,
} from "@systheme/time/format"
import {
  firstEnabledTime,
  hasEnabledTime,
  type TimeGrid,
} from "@systheme/time/grid"
import {
  areTimeRangesEqual,
  computeAppliedDurationRange,
  evaluateTimeRangeSlotState,
  isCompleteTimeRangeValid,
  isOvernightTimeRange,
  resolveEnabledTimeRangePreset,
  resolveTimeRangeSlotDisplayMeta,
  type TimeRangeValue,
} from "@systheme/time/range"

export type {
  TimeListDisabledBehavior,
  TimePickerScrollBodyAdapter,
  TimePickerScrollBodyProps,
  TimeSlotDisabledBehavior,
} from "@/components/ui/time-picker-base"
export { TimeRangePickerRootBase } from "@/components/ui/time-range-picker-base-controls"
export {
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

const ACTIVE_FOCUSABLE_SELECTOR = [
  `[tabindex="0"]${FOCUSABLE_EXCLUSION_GUARD}`,
  `input:not([type="hidden"]):not([tabindex="-1"])${FOCUSABLE_EXCLUSION_GUARD}`,
  `button:not([tabindex="-1"])${FOCUSABLE_EXCLUSION_GUARD}`,
  `select:not([tabindex="-1"])${FOCUSABLE_EXCLUSION_GUARD}`,
  `textarea:not([tabindex="-1"])${FOCUSABLE_EXCLUSION_GUARD}`,
].join(", ")
const NON_INPUT_FOCUSABLE_SELECTOR = [
  `[tabindex="0"]:not(input):not(textarea):not(select)${FOCUSABLE_EXCLUSION_GUARD}`,
  `button:not([tabindex="-1"])${FOCUSABLE_EXCLUSION_GUARD}`,
].join(", ")

const NOOP_SUBSCRIBE = () => NOOP
const RETURN_FALSE = () => false
const RETURN_NULL = () => null

/** Shared trigger props supporting optional split `"from"` / `"to"` bound triggers. */
export interface TimeRangePickerTriggerBaseProps extends PickerShellTriggerProps {
  /** Optional bound (`"from"` or `"to"`) focusing that tab/view when opening. */
  readonly bound?: TimeRangeBound | undefined
}

export function TimeRangePickerTriggerBase({
  id: idProp,
  bound,
  "aria-invalid": ariaInvalidProp,
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  "aria-describedby": ariaDescribedByProp,
  ref,
  ...props
}: TimeRangePickerTriggerBaseProps) {
  const config = useTimeRangeConfig()
  const committed = useTimeRangeCommitted()
  const actions = useTimeRangeActions()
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

  const resolvedAriaLabel = ariaLabelProp ?? config.ariaLabel
  const resolvedAriaLabelledBy = ariaLabelledByProp ?? config.ariaLabelledBy
  const resolvedAriaDescribedBy = ariaDescribedByProp ?? config.ariaDescribedBy

  return (
    <PickerTriggerButton
      skipFocusRegistration
      ref={mergedRef}
      id={triggerId}
      required={config.required}
      data-bound={bound}
      data-incomplete={committed.isPartial ? "" : undefined}
      aria-invalid={
        ariaInvalidProp ??
        (config.ariaInvalid || committed.partialBlurError ? true : undefined)
      }
      {...(resolvedAriaLabel !== undefined
        ? { "aria-label": resolvedAriaLabel }
        : {})}
      {...(resolvedAriaLabelledBy !== undefined
        ? { "aria-labelledby": resolvedAriaLabelledBy }
        : {})}
      {...(resolvedAriaDescribedBy !== undefined
        ? { "aria-describedby": resolvedAriaDescribedBy }
        : {})}
      {...props}
    />
  )
}

/** Shared value-readout props displaying the committed **Time Range** or a single bound. */
export interface TimeRangePickerValueBaseProps extends Omit<
  ComponentProps<"span">,
  "children"
> {
  /** Optional single bound (`"from"` or `"to"`) to display instead of the full range. */
  readonly bound?: TimeRangeBound | undefined
  /** Placeholder rendered when the displayed range or bound is empty. */
  readonly placeholder?: ReactNode | undefined
  /** Static override or render callback receiving the active `TimeRangeValue`. */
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
      {showNextDay ? (
        <SlotNextDayBadge
          isNextDay={showNextDay}
          nextDayLabel={config.labels.nextDay}
          nextDayAnnouncement={config.labels.nextDayAnnouncement}
          className="text-xs font-normal"
        />
      ) : null}
    </span>
  )
}

/** Shared live duration readout props for **Time Range** pickers. */
export interface TimeRangePickerDurationBaseProps extends Omit<
  ComponentProps<"span">,
  "children"
> {
  /** Placeholder rendered when the range is incomplete or empty. */
  readonly placeholder?: ReactNode | undefined
  /** Static override or callback receiving `(durationSeconds, formattedLabel)`. */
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

function TimeRangePickerOverlayScope({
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
  const actions = useTimeRangeActions()
  const resolvedFinalFocus = useCallback(
    () => actions.getLastTriggerElement() ?? true,
    [actions],
  )

  return (
    <PickerShellContent
      finalFocus={finalFocus ?? resolvedFinalFocus}
      // overflow-x-auto: standalone popover caps width to viewport on narrow mobile; inner header/views/footer own horizontal and vertical padding.
      // eslint-disable-next-line shadcn/require-static-classes -- preserve Base UI function-form className parity across PickerShellContent
      className={mergePickerStateClassName(
        "max-w-[calc(100vw-1rem)] overflow-x-auto has-[>[data-presets-layout=side]]:grid has-[>[data-presets-layout=side]]:grid-cols-[auto_1fr]",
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
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  "aria-describedby": ariaDescribedByProp,
  className,
  children,
  ...props
}: TimeRangePickerPanelBaseProps) {
  const config = useTimeRangeConfig()
  const display = useTimeRangeDisplay()
  const actions = useTimeRangeActions()
  useIsomorphicLayoutEffect(() => actions.registerOverlayBody(), [actions])
  const hasTrigger = useSyncExternalStore(
    actions.subscribeTriggerPresence,
    actions.getTriggerPresenceSnapshot,
    RETURN_FALSE,
  )
  const resolvedAriaLabel =
    ariaLabelProp ?? (!hasTrigger ? config.ariaLabel : undefined)
  const resolvedAriaLabelledBy = ariaLabelledByProp ?? config.ariaLabelledBy
  const resolvedAriaDescribedBy = ariaDescribedByProp ?? config.ariaDescribedBy

  return (
    <PickerShellPanel
      data-incomplete={display.isPartial ? "" : undefined}
      data-invalid={
        config.ariaInvalid || display.partialBlurError ? "" : undefined
      }
      {...(resolvedAriaLabel !== undefined
        ? { "aria-label": resolvedAriaLabel }
        : {})}
      {...(resolvedAriaLabelledBy !== undefined
        ? { "aria-labelledby": resolvedAriaLabelledBy }
        : {})}
      {...(resolvedAriaDescribedBy !== undefined
        ? { "aria-describedby": resolvedAriaDescribedBy }
        : {})}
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
export const TimeRangePickerHeaderBase: ComponentType<TimeRangePickerHeaderBaseProps> =
  PickerShellHeader

export type TimeRangePickerTitleBaseProps = Omit<
  PickerShellTitleProps,
  "dataSlot"
>
export const TimeRangePickerTitleBase: ComponentType<TimeRangePickerTitleBaseProps> =
  PickerShellTitle

export type TimeRangePickerDescriptionBaseProps = Omit<
  PickerShellDescriptionProps,
  "dataSlot"
>
export const TimeRangePickerDescriptionBase: ComponentType<TimeRangePickerDescriptionBaseProps> =
  PickerShellDescription

export type TimeRangePickerCloseBaseProps = PickerShellCloseProps
export const TimeRangePickerCloseBase = PickerShellClose

export interface TimeRangePickerTabsBaseProps extends Omit<
  PickerTabsProps,
  "value" | "defaultValue" | "onValueChange" | "surface"
> {
  /**
   * Optional input capability override passed by callers from
   * `InputCapabilityContext` so non-responsive `TimeRangePicker` stays
   * decoupled from `input-capability-context` and `responsive-config`.
   */
  readonly inputCapability?: "fine" | "coarse" | undefined
}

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
  inputCapability,
  className,
  children,
  ...props
}: TimeRangePickerTabsBaseProps) {
  const config = useTimeRangeConfig()
  const display = useTimeRangeDisplay()
  const actions = useTimeRangeActions()

  const tabsRootRef = useRef<HTMLDivElement | null>(null)
  const panelsRef = useRef<Map<TimeRangeBound, HTMLElement>>(new Map())
  const triggersRef = useRef<Map<TimeRangeBound, HTMLElement>>(new Map())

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

  const {
    scheduleAdvance,
    clearPending: clearPendingFocus,
    onPointerDownCapture,
    onKeyDownCapture,
  } = useTabAutoAdvanceFocus<TimeRangeBound>({
    activeTab: display.activeBound,
    inputCapability,
    getDepartingPanel: (currentBound) => panelsRef.current.get(currentBound),
    getEvacuationTarget: (nextBound, currentBound) =>
      triggersRef.current.get(nextBound) ??
      triggersRef.current.get(currentBound),
    getArrivalTarget: (arrivedBound, { isCoarse }) => {
      const activePanel = panelsRef.current.get(arrivedBound)
      if (activePanel !== undefined) {
        return isCoarse
          ? (activePanel.querySelector<HTMLElement>(
              NON_INPUT_FOCUSABLE_SELECTOR,
            ) ?? triggersRef.current.get(arrivedBound))
          : (activePanel.querySelector<HTMLElement>(
              ACTIVE_FOCUSABLE_SELECTOR,
            ) ??
              findPickerTabsInitialFocusTarget(tabsRootRef.current) ??
              activePanel)
      }
      return isCoarse
        ? null
        : findPickerTabsInitialFocusTarget(tabsRootRef.current)
    },
    onSwitchTab: actions.setActiveBound,
  })

  const focusBoundBeforeSwitch = useCallback(
    (nextBound: TimeRangeBound) => {
      actions.flushPendingInputs()
      scheduleAdvance(nextBound)
    },
    [actions, scheduleAdvance],
  )

  useIsomorphicLayoutEffect(
    () => actions.registerTabsAdvanceHandler(focusBoundBeforeSwitch),
    [actions, focusBoundBeforeSwitch],
  )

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
        onPointerDownCapture={onPointerDownCapture}
        onKeyDownCapture={onKeyDownCapture}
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

/** Shared tab trigger props for selecting the `"from"` or `"to"` bound. */
export interface TimeRangePickerTabBaseProps extends Omit<
  PickerTabsTriggerProps,
  "value"
> {
  /** Bound controlled by this tab (`"from"` or `"to"`). */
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
          {isNextDay ? (
            <SlotNextDayBadge
              isNextDay={isNextDay}
              nextDayLabel={config.labels.nextDay}
              nextDayAnnouncement={config.labels.nextDayAnnouncement}
              className="text-xs font-normal"
            />
          ) : null}
        </>
      )}
    </PickerTabsTrigger>
  )
}

/** Shared tab panel props binding nested **Time Views** to `"from"` or `"to"`. */
export interface TimeRangePickerTabPanelBaseProps extends Omit<
  PickerTabsPanelProps,
  "value"
> {
  /** Bound owned by this panel (`"from"` or `"to"`). */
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
      openPicker: `${config.labels.openPicker} (${bound === "from" ? config.labels.start : config.labels.end})`,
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
  const isExternalStagedOpen =
    isExternalBound && display.open && display.mode === "staged"
  const effectiveExternalVal =
    isExternalBound && !isExternalStagedOpen ? boundVal : committedBoundVal
  const effectiveExternalParts = useMemo(
    () => parseTimeValue(effectiveExternalVal),
    [effectiveExternalVal],
  )
  const boundParts = useMemo(() => parseTimeValue(boundVal), [boundVal])
  const isMissingThisBound =
    display.isFormPartial &&
    (boundVal === null ||
      (bound === "to" && display.value?.from != null && !display.isComplete))
  const boundValidityOwner = useSyncExternalStore(
    container === "overlay" ? NOOP_SUBSCRIBE : actions.subscribeBoundValidity,
    container === "overlay"
      ? RETURN_NULL
      : bound === "from"
        ? actions.getFromValidityOwnerSnapshot
        : actions.getToValidityOwnerSnapshot,
    RETURN_NULL,
  )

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
      incomplete: isExternalStagedOpen ? false : display.isPartial,
      inputTriggerId:
        bound === "from"
          ? config.defaultFromInputTriggerId
          : config.defaultToInputTriggerId,
      inputValidityMessage: isMissingThisBound
        ? config.labels.incompleteRangeError
        : undefined,
      canOwnInputValidity: boundValidityOwner !== null,
      inputValidityOwner: boundValidityOwner,
    }),
    [
      bound,
      boundLabels,
      boundValidityOwner,
      config,
      display.isPartial,
      display.partialBlurError,
      firstEnabled,
      isExternalStagedOpen,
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
      syncInputValidity:
        container !== "overlay" ? actions.syncBoundValidity : undefined,
      onConfirm: () => {
        const liveRange = actions.getLiveEffectiveRange()
        if (liveRange === null) {
          return false
        }
        if (bound === "from") {
          if (
            liveRange.from !== null &&
            (liveRange.to === null ||
              !isCompleteTimeRangeValid(config.rules, liveRange))
          ) {
            actions.advanceToBound("to")
            return true
          }
          if (liveRange.from === null && liveRange.to !== null) {
            return true
          }
        } else if (bound === "to") {
          if (liveRange.to !== null && liveRange.from === null) {
            actions.advanceToBound("from")
            return true
          }
          if (liveRange.from !== null && liveRange.to === null) {
            return true
          }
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
    [actions, autoAdvance, bound, config.rules, container],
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

/** Shared `Columns` **Time View** props scoped to an explicit or active **Time Range** bound. */
export interface TimeRangePickerColumnsBaseProps extends TimePickerColumnsBaseProps {
  /** Explicit bound (`"from"` or `"to"`) overriding tab context and `activeBound`. */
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

/** Shared `Input` **Time View** props scoped to an explicit or active **Time Range** bound. */
export interface TimeRangePickerInputBaseProps extends TimePickerInputBaseProps {
  /** Bound (`"from"` or `"to"`) edited by this input; required on external inputs. */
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
        `[systheme] External ${config.componentName}Input requires an explicit bound="from" | "to" prop. Defaulting to "from".`,
      )
    }
  }, [bound, config.componentName, isExternal])

  const resolvedBound = isExternal
    ? (bound ?? "from")
    : (bound ?? panelBound ?? display.activeBound)

  const effectiveFromForExternal =
    display.open && display.mode === "staged"
      ? display.committedValue?.from
      : display.value?.from
  const gridOverride =
    isExternal && resolvedBound === "to" && effectiveFromForExternal == null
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

function createRangeSlotEvaluator(
  config: TimeRangePickerConfigContextValue,
  display: TimeRangePickerDisplayContextValue,
  mode: "standalone" | TimeRangeBound,
) {
  const cache = new Map<
    string,
    {
      readonly s: ReturnType<typeof evaluateTimeRangeSlotState>
      readonly meta: ReturnType<typeof resolveTimeRangeSlotDisplayMeta>
      readonly decoration: TimeSlotRangeDecoration
    }
  >()
  return (entry: TimeSlotDescriptor) => {
    const cacheKey = `${entry.value}:${entry.isNextDay ? "1" : "0"}`
    const cached = cache.get(cacheKey)
    if (cached !== undefined) {
      return cached
    }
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
    const decoration: TimeSlotRangeDecoration = {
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
    const computed = { s, meta, decoration }
    cache.set(cacheKey, computed)
    return computed
  }
}

function useRangeSlotDecorators<TChildren>(
  mode: "standalone" | TimeRangeBound,
  children: TChildren,
) {
  const config = useTimeRangeConfig()
  const display = useTimeRangeDisplay()

  const evaluate = useMemo(
    () => createRangeSlotEvaluator(config, display, mode),
    [config, display, mode],
  )

  const decorateEntry = useCallback(
    (entry: TimeSlotDescriptor): TimeSlotRangeDecoration =>
      evaluate(entry).decoration,
    [evaluate],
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

/** Shared `Slots` **Time View** props supporting unified two-click or bound-scoped range selection. */
export interface TimeRangePickerSlotsBaseProps extends Omit<
  TimePickerSlotsBaseProps,
  "children" | "decorateEntry" | "onSelectSlot"
> {
  /** Optional explicit bound (`"from"` or `"to"`); omit outside tabs for standalone two-click range selection. */
  readonly bound?: TimeRangeBound | undefined
  /** Optional explicit `<Slot>` children or `(slot) => ReactNode` callback receiving `TimeRangeSlotDescriptor`. */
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

/** Shared `List` **Time View** props scoped to an explicit or active **Time Range** bound. */
export interface TimeRangePickerListBaseProps extends Omit<
  TimePickerListBaseProps,
  "children" | "decorateEntry" | "onSelectOption"
> {
  /** Optional explicit bound (`"from"` or `"to"`) overriding tab context and `activeBound`. */
  readonly bound?: TimeRangeBound | undefined
  /** Optional custom option renderer receiving `TimeRangeSlotDescriptor`. */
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
export const TimeRangePickerPresetsBase: ComponentType<TimeRangePickerPresetsBaseProps> =
  PickerPresets

/** Context passed to `TimeRangePickerPreset` `resolveOnSelect` callbacks. */
export interface TimeRangePresetResolveContext {
  readonly now: () => TimeParts
  readonly from: TimeValue
  readonly to: TimeValue
  readonly grid: TimeGrid
}

/** Shared range preset button props accepting a static `TimeRangeValue` or dynamic resolver. */
export interface TimeRangePickerPresetBaseProps extends Omit<
  PickerPresetProps<TimeRangeValue>,
  "dataSlot" | "value" | "resolveOnSelect" | "isActive" | "onSelectPreset"
> {
  /** Static `{ from, to }` **Time Range** preset. */
  readonly value?: TimeRangeValue | undefined
  /** Dynamic preset resolver computed on click from `now()`, current bounds, and `grid`. */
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
    Boolean(disabledProp) ||
    config.disabled ||
    config.readOnly ||
    !staticPreset.valid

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

/** Shared duration-preset button props applying a fixed span from the current `from` bound. */
export interface TimeRangePickerDurationPresetBaseProps extends Omit<
  PickerPresetProps<TimeRangeValue>,
  "dataSlot" | "value" | "resolveOnSelect" | "isActive" | "onSelectPreset"
> {
  /** Target duration in seconds added to `from` when clicked (e.g. `1800` for 30 min). */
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
        Boolean(disabledProp) || config.disabled || config.readOnly || !canApply
      }
      onSelectPreset={handleSelect}
      {...props}
    >
      {children ?? config.formatDuration(durationSeconds, config.granularity)}
    </PickerPreset>
  )
}

/** Shared `Now` action props targeting a specific bound or the active **Time Range** bound. */
export type TimeRangePickerNowBaseProps = Omit<
  PickerNowProps,
  "dataSlot" | "onNow"
> & {
  /** Optional bound (`"from"` or `"to"`) updated when `<Now>` is clicked. */
  readonly bound?: TimeRangeBound | undefined
}

export function TimeRangePickerNowBase({
  bound,
  disabled: disabledProp,
  ...props
}: TimeRangePickerNowBaseProps) {
  const config = useTimeRangeConfig()
  const display = useTimeRangeDisplay()
  const actions = useTimeRangeActions()
  const panelBound = use(TimeRangeTabPanelBoundContext)
  const resolvedBound = bound ?? panelBound ?? display.activeBound
  const targetGrid =
    resolvedBound === "to" ? display.derivedToGrid : config.fromGrid
  const hasEnabled = useMemo(() => hasEnabledTime(targetGrid), [targetGrid])
  const handleNow = useCallback(
    () => actions.now(resolvedBound),
    [actions, resolvedBound],
  )

  return (
    <PickerNow
      data-bound={resolvedBound}
      disabled={
        Boolean(disabledProp) ||
        config.disabled ||
        config.readOnly ||
        !hasEnabled
      }
      onNow={handleNow}
      {...props}
    />
  )
}

export type TimeRangePickerActionBaseProps = PickerActionProps

export const TimeRangePickerApplyBase = PickerApply
export const TimeRangePickerCancelBase = PickerCancel

export function TimeRangePickerResetBase({
  disabled,
  ...props
}: TimeRangePickerActionBaseProps) {
  const config = useTimeRangeConfig()
  const display = useTimeRangeDisplay()
  return (
    <PickerReset
      disabled={
        Boolean(disabled) ||
        config.disabled ||
        config.readOnly ||
        !display.canReset
      }
      {...props}
    />
  )
}

export function TimeRangePickerClearBase({
  disabled,
  ...props
}: TimeRangePickerActionBaseProps) {
  const config = useTimeRangeConfig()
  const display = useTimeRangeDisplay()
  return (
    <PickerClear
      disabled={
        Boolean(disabled) ||
        config.disabled ||
        config.readOnly ||
        !display.canClear
      }
      {...props}
    />
  )
}

const DEFAULT_TIME_RANGE_FOOTER_ACTIONS = (
  <>
    <TimeRangePickerClearBase className="me-auto" />
    <TimeRangePickerApplyBase />
  </>
)

export type TimeRangePickerFooterBaseProps = PickerFooterProps
export function TimeRangePickerFooterBase({
  children,
  ...props
}: TimeRangePickerFooterBaseProps) {
  return (
    <PickerFooter {...props}>
      {children ?? DEFAULT_TIME_RANGE_FOOTER_ACTIONS}
    </PickerFooter>
  )
}
