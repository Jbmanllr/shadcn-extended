"use client"

import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type AriaAttributes,
  type ComponentType,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import type { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import type { Locale, Matcher } from "react-day-picker"

import {
  useStabilizedMatcher,
  type DateTimePickerFormatFn,
  type DateTimePickerScrollBodyAdapter,
  type DateTimePickerStaticConfig,
  type DateTimePickerTriggerAdapter,
} from "@/components/ui/date-time-picker-base-content"
import {
  DateTimePickerBaseInner,
  type IntentMemory,
} from "@/components/ui/date-time-picker-base-controls"
import {
  EMPTY_DATETIME_DRAFT,
  areDateTimeDraftsEqual,
  buildDefaultDateTimeFormatOptions,
  createDateTimeDraftFromDate,
  isDateTimeDraftEmpty,
  resolveDateTimePickerLabels,
  toPublicSelectionDraft,
  type DateTimeDraft,
  type DateTimeFormValueFormat,
  type DateTimePickerLabels,
  type DateTimeSelectionDraft,
} from "@/components/ui/date-time-picker-base-core"
import {
  PickerShell,
  isAriaInvalidActive,
  type PickerShellActionsHandle,
  type PickerShellOverlayRenderProps,
  type PickerShellProps,
} from "@/components/ui/picker-shell"
import {
  IMMEDIATE_COMMIT_DEFAULTS,
  type SelectionCommitInput,
  type SelectionCommitMode,
  type SelectionCommitOpenChangeDetails,
  type SelectionCommitSurfaceKind,
  type StagedDismissPolicy,
} from "@/components/ui/selection-commit"
import {
  DefaultScrollBodyAdapter,
  useStabilizedFlatLabels,
  useStabilizedFlatRecord,
  useTimeLocaleFormatting,
  useTimeOverlayOpenState,
} from "@/components/ui/time-picker-base"
import {
  formatDateValue,
  getTodayInTimeZone,
  startOfMonthInTimeZone,
} from "@/lib/calendar-date-helpers"
import {
  isValidDate,
  normalizeTimeZone,
  type DstDisambiguation,
  type WallDateParts,
} from "@shadcn-extended/time/dst"
import { useIsomorphicLayoutEffect } from "@/lib/react-utils"
import type { EdgeDirection } from "@/lib/runtime-primitives"
import type {
  TimeGranularity,
  TimeHourCycle,
  TimeLocale,
  TimeParts,
  TimeValue,
} from "@shadcn-extended/time/format"
import type { TimeDisabledPredicate } from "@shadcn-extended/time/grid"

export type DateTimePickerActionsHandle = PickerShellActionsHandle

/** Shared root props inherited by `<DateTimePicker>` and `<ResponsiveDateTimePicker>`. */
export interface DateTimePickerRootBaseProps<
  TDetails extends SelectionCommitOpenChangeDetails =
    PopoverPrimitive.Root.ChangeEventDetails,
> {
  /** Base DOM identifier propagated to triggers and form-integrated inputs. */
  readonly id?: string | undefined
  /** Controlled selected `Date` instant (or `undefined`). */
  readonly value?: Date | undefined
  /** Initial uncontrolled `Date` instant. */
  readonly defaultValue?: Date | undefined
  /** Baseline `Date` restored by `<Reset>`; falls back to `undefined` when omitted. */
  readonly resetValue?: Date | undefined
  readonly isControlled?: boolean | undefined
  /** Callback fired when committed date-time changes; return `false` to cancel. */
  readonly onValueChange?:
    ((value: Date | undefined) => boolean | void) | undefined
  /** Controlled overlay open state. */
  readonly open?: boolean | undefined
  /** Initial uncontrolled overlay open state. */
  readonly defaultOpen?: boolean | undefined
  /** Cancelable open-state change callback. */
  readonly onOpenChange?:
    ((open: boolean, details: TDetails) => void) | undefined
  /** Callback fired after open/close transitions complete. */
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  /** Imperative handle exposing `close()` and `unmount()` overlay actions. */
  readonly actionsRef?:
    RefObject<DateTimePickerActionsHandle | null> | undefined
  /** Popover modal behavior (`true`, `false`, or `"trap-focus"`). */
  readonly modal?: PopoverPrimitive.Root.Props["modal"]
  /** Controlled active trigger id when sharing one picker across multiple triggers. */
  readonly triggerId?: string | null | undefined
  /** Initial uncontrolled trigger id. */
  readonly defaultTriggerId?: string | null | undefined
  /** Controlled visible calendar month. */
  readonly month?: Date | undefined
  /** Initial uncontrolled visible calendar month. */
  readonly defaultMonth?: Date | undefined
  /** Callback fired when the visible calendar month changes. */
  readonly onMonthChange?: ((month: Date) => void) | undefined
  /** Reference `today` date used for calendar highlights and presets. */
  readonly today?: Date | undefined
  /** Explicit IANA time zone used for wall-clock decomposition and **DST Disambiguation**. */
  readonly timeZone?: string | undefined
  /** **DST Disambiguation** policy (`"compatible"` default, `"earlier"`, `"later"`, or `"reject"`). */
  readonly dstDisambiguation?: DstDisambiguation | undefined
  /** Initial **Wall Time** paired automatically when picking a day before a time is chosen. */
  readonly defaultTime?: TimeValue | undefined
  /** Finest selectable **Time Granularity** (`"hour"`, `"minute"`, or `"second"`). Defaults to `"minute"`. */
  readonly granularity?: TimeGranularity | undefined
  /** Display **Hour Cycle** (`12` or `24`); defaults to the resolved `locale` convention. */
  readonly hourCycle?: TimeHourCycle | undefined
  /** Hour step interval anchored at `00:00:00`. Defaults to `1`. */
  readonly hourStep?: number | undefined
  /** Minute step interval anchored at `00`. Defaults to `1`. */
  readonly minuteStep?: number | undefined
  /** Second step interval anchored at `00`. Defaults to `1`. */
  readonly secondStep?: number | undefined
  /** Inclusive lower `Date` instant bound across both calendar and time controls. */
  readonly minDateTime?: Date | undefined
  /** Inclusive upper `Date` instant bound across both calendar and time controls. */
  readonly maxDateTime?: Date | undefined
  /** Inclusive daily lower **Wall Time** bound (`minTime > maxTime` defines an **Overnight Window**). */
  readonly minTime?: TimeValue | TimeParts | undefined
  /** Inclusive daily upper **Wall Time** bound (`minTime > maxTime` defines an **Overnight Window**). */
  readonly maxTime?: TimeValue | TimeParts | undefined
  /** Predicate disabling individual **Wall Time** entries across time views. */
  readonly isTimeDisabled?: TimeDisabledPredicate | undefined
  /** `react-day-picker` date matcher(s) disabling calendar days. */
  readonly disabledDates?: Matcher | Matcher[] | undefined
  /** Locale object or BCP-47 tag used for calendar and time formatting. */
  readonly locale?: Partial<Locale> | string | undefined
  /** Partial label, DST notice, and validation-message overrides. */
  readonly labels?: DateTimePickerLabels | undefined
  /** Custom display formatter receiving the committed `Date`. */
  readonly format?: ((value: Date) => string) | undefined
  /** `Intl.DateTimeFormatOptions` forwarded to the default date-time formatter. */
  readonly formatOptions?: Intl.DateTimeFormatOptions | undefined
  /** **Selection Commit** policy (`"immediate" | "staged"` or per-Surface map). */
  readonly commitMode?: SelectionCommitInput | undefined
  readonly defaultCommitMode?:
    | SelectionCommitMode
    | Readonly<Record<SelectionCommitSurfaceKind, SelectionCommitMode>>
    | undefined
  /** Policy governing dirty **Staged Draft** dismissal (`"discard" | "commit" | "prevent"`). */
  readonly dismissPolicy?: StagedDismissPolicy | undefined
  /** Whether picking a complete date-time in `"immediate"` mode closes the overlay. */
  readonly closeOnSelect?: boolean | undefined
  /** Whether confirming via `<Apply>` closes the overlay. Defaults to `true`. */
  readonly closeOnCommit?: boolean | undefined
  /** Fired when a dirty **Staged Draft** (including **Partial Selection**) is discarded on cancel or dismissal. */
  readonly onCancel?:
    | ((
        draft: DateTimeSelectionDraft,
        details?: SelectionCommitOpenChangeDetails,
      ) => void)
    | undefined
  /** Fired when `dismissPolicy="prevent"` blocks dismissal of a dirty **Staged Draft**. */
  readonly onDirtyDismissAttempt?:
    ((details: SelectionCommitOpenChangeDetails) => void) | undefined
  /** Callback fired when an edited `TimeInput` blurs or submits invalid text. */
  readonly onInvalidInput?: ((rawText: string) => void) | undefined
  readonly onDaySelect?: ((ymd: WallDateParts) => void) | undefined
  /** Clock provider used by `<Now>` and dynamic presets. */
  readonly getNow?: (() => Date) | undefined
  /** Custom `aria-live` announcement builder for committed selections. */
  readonly getSelectionAnnouncement?:
    ((value: Date | undefined) => string) | undefined
  readonly enableLiveRegion?: boolean | undefined
  /** Form field name serialized from the committed `Date` instant. */
  readonly name?: string | undefined
  /** Associates the committed-value proxy with an explicit `<form id>`. */
  readonly form?: string | undefined
  /** Serialization format for hidden `<form>` values (`"iso-utc"`, `"iso-offset"`, or custom formatter). */
  readonly formValueFormat?: DateTimeFormValueFormat | undefined
  /** Ref attached to the committed-value hidden `<input>`. */
  readonly inputRef?: Ref<HTMLInputElement> | undefined
  /** Disables all triggers, calendar days, and time controls. */
  readonly disabled?: boolean | undefined
  /** Prevents edits while keeping controls focusable. */
  readonly readOnly?: boolean | undefined
  /** Marks the field required for `<form>` validation and **Clear** availability. */
  readonly required?: boolean | undefined
  readonly "aria-label"?: AriaAttributes["aria-label"]
  readonly "aria-labelledby"?: AriaAttributes["aria-labelledby"]
  readonly "aria-describedby"?: AriaAttributes["aria-describedby"]
  readonly "aria-invalid"?: AriaAttributes["aria-invalid"]
  readonly surface?: string | undefined
  readonly edge?: EdgeDirection | undefined
  readonly renderOverlay?:
    ((props: PickerShellOverlayRenderProps<TDetails>) => ReactNode) | undefined
  readonly shellComponent?:
    ComponentType<PickerShellProps<DateTimeDraft, TDetails>> | undefined
  readonly scrollBodyAdapter?: DateTimePickerScrollBodyAdapter | undefined
  readonly triggerAdapter?: DateTimePickerTriggerAdapter | undefined
  readonly componentName?: string | undefined
  readonly onApplyCountChange?: ((count: number) => void) | undefined
  readonly children?: ReactNode | undefined
}

export function DateTimePickerRootBase<
  TDetails extends SelectionCommitOpenChangeDetails =
    PopoverPrimitive.Root.ChangeEventDetails,
>(props: DateTimePickerRootBaseProps<TDetails>) {
  const isControlled = props.isControlled ?? Object.hasOwn(props, "value")
  const {
    id,
    value,
    defaultValue,
    resetValue,
    onValueChange,
    open: openProp,
    defaultOpen = false,
    onOpenChange,
    onOpenChangeComplete,
    actionsRef,
    modal,
    triggerId,
    defaultTriggerId,
    month: monthProp,
    defaultMonth,
    onMonthChange,
    today: todayProp,
    timeZone: timeZoneProp,
    dstDisambiguation = "compatible",
    defaultTime,
    granularity = "minute",
    hourCycle: hourCycleProp,
    hourStep,
    minuteStep,
    secondStep,
    minDateTime: minDateTimeProp,
    maxDateTime: maxDateTimeProp,
    minTime,
    maxTime,
    isTimeDisabled,
    disabledDates,
    locale: localeProp,
    labels: labelsProp,
    format: formatProp,
    formatOptions: formatOptionsProp,
    commitMode,
    defaultCommitMode = IMMEDIATE_COMMIT_DEFAULTS,
    dismissPolicy = "discard",
    closeOnSelect = true,
    closeOnCommit = true,
    onCancel,
    onDirtyDismissAttempt,
    onInvalidInput,
    onDaySelect,
    getNow,
    getSelectionAnnouncement,
    enableLiveRegion = false,
    name,
    form,
    formValueFormat = "iso-utc",
    inputRef,
    disabled = false,
    readOnly = false,
    required = false,
    "aria-label": ariaLabel,
    "aria-labelledby": ariaLabelledBy,
    "aria-describedby": ariaDescribedBy,
    "aria-invalid": ariaInvalidProp,
    surface = "popover",
    edge,
    renderOverlay,
    shellComponent: ShellComponent = PickerShell,
    scrollBodyAdapter = DefaultScrollBodyAdapter,
    triggerAdapter,
    componentName = "DateTimePicker",
    onApplyCountChange,
    children,
  } = props

  const resolvedTimeZone = normalizeTimeZone(timeZoneProp)
  const todayEpochMs = isValidDate(todayProp) ? todayProp.getTime() : undefined
  const minDateTimeEpochMs = isValidDate(minDateTimeProp)
    ? minDateTimeProp.getTime()
    : undefined
  const maxDateTimeEpochMs = isValidDate(maxDateTimeProp)
    ? maxDateTimeProp.getTime()
    : undefined
  const validToday = useMemo(
    () => (todayEpochMs !== undefined ? new Date(todayEpochMs) : undefined),
    [todayEpochMs],
  )
  const minDateTime = useMemo(
    () =>
      minDateTimeEpochMs !== undefined
        ? new Date(minDateTimeEpochMs)
        : undefined,
    [minDateTimeEpochMs],
  )
  const maxDateTime = useMemo(
    () =>
      maxDateTimeEpochMs !== undefined
        ? new Date(maxDateTimeEpochMs)
        : undefined,
    [maxDateTimeEpochMs],
  )
  const stabilizedDisabledDates = useStabilizedMatcher(disabledDates)
  const ariaInvalid = isAriaInvalidActive(ariaInvalidProp)

  const [intentMemory, setIntentMemory] = useState<IntentMemory | null>(null)

  const valueEpochMs = isValidDate(value) ? value.getTime() : undefined
  const defaultValueEpochMs = isValidDate(defaultValue)
    ? defaultValue.getTime()
    : undefined
  const resetValueEpochMs = isValidDate(resetValue)
    ? resetValue.getTime()
    : undefined

  // Invariant 2 & 4: unmapped `undefined` pass-through + memoized draft ref keyed on (epochMs, timeZone).
  const controlledValueDraft = useMemo<DateTimeDraft | undefined>(() => {
    if (valueEpochMs === undefined) {
      return undefined
    }
    const preserved =
      intentMemory !== null &&
      intentMemory.epochMs === valueEpochMs &&
      intentMemory.timeZone === resolvedTimeZone
        ? {
            ymd: intentMemory.ymd,
            wallTime: intentMemory.wallTime,
            occurrencePreference: intentMemory.occurrencePreference,
          }
        : undefined
    return createDateTimeDraftFromDate(
      new Date(valueEpochMs),
      resolvedTimeZone,
      preserved,
    )
  }, [intentMemory, resolvedTimeZone, valueEpochMs])

  const defaultValueDraft = useMemo<DateTimeDraft | undefined>(() => {
    if (defaultValueEpochMs === undefined) {
      return undefined
    }
    return createDateTimeDraftFromDate(
      new Date(defaultValueEpochMs),
      resolvedTimeZone,
    )
  }, [defaultValueEpochMs, resolvedTimeZone])

  const resetValueDraft = useMemo<DateTimeDraft | undefined>(() => {
    if (resetValueEpochMs === undefined) {
      return undefined
    }
    return createDateTimeDraftFromDate(
      new Date(resetValueEpochMs),
      resolvedTimeZone,
    )
  }, [resetValueEpochMs, resolvedTimeZone])

  const resolvedToday = useMemo(
    () => getTodayInTimeZone(resolvedTimeZone, validToday),
    [resolvedTimeZone, validToday],
  )

  const monthPropEpochMs = isValidDate(monthProp)
    ? monthProp.getTime()
    : undefined
  const isMonthControlled = monthPropEpochMs !== undefined
  const controlledSyncEpochMs = isControlled ? valueEpochMs : undefined
  const [uncontrolledMonthState, setUncontrolledMonthState] = useState<{
    readonly month: Date
    readonly syncValueEpochMs: number | undefined
    readonly syncTimeZone: string | undefined
  }>(() => ({
    month:
      startOfMonthInTimeZone(defaultMonth, resolvedTimeZone) ??
      startOfMonthInTimeZone(
        isControlled ? value : defaultValue,
        resolvedTimeZone,
      ) ??
      startOfMonthInTimeZone(resolvedToday, resolvedTimeZone) ??
      resolvedToday,
    syncValueEpochMs: controlledSyncEpochMs,
    syncTimeZone: resolvedTimeZone,
  }))

  // Render-time state adjustment keyed on controlled epoch & normalized timeZone
  // without overwriting manual user month navigation (Coding Standards §6).
  let uncontrolledMonth = uncontrolledMonthState.month
  if (
    uncontrolledMonthState.syncValueEpochMs !== controlledSyncEpochMs ||
    uncontrolledMonthState.syncTimeZone !== resolvedTimeZone
  ) {
    const synced =
      isControlled && !isMonthControlled && controlledSyncEpochMs !== undefined
        ? startOfMonthInTimeZone(
            new Date(controlledSyncEpochMs),
            resolvedTimeZone,
          )
        : undefined
    const nextMonth = synced ?? uncontrolledMonthState.month
    uncontrolledMonth = nextMonth
    setUncontrolledMonthState({
      month: nextMonth,
      syncValueEpochMs: controlledSyncEpochMs,
      syncTimeZone: resolvedTimeZone,
    })
  }

  const activeMonth = useMemo(() => {
    if (monthPropEpochMs !== undefined) {
      return (
        startOfMonthInTimeZone(new Date(monthPropEpochMs), resolvedTimeZone) ??
        uncontrolledMonth
      )
    }
    return (
      startOfMonthInTimeZone(uncontrolledMonth, resolvedTimeZone) ??
      uncontrolledMonth
    )
  }, [monthPropEpochMs, resolvedTimeZone, uncontrolledMonth])

  const onMonthChangeRef = useRef(onMonthChange)
  useIsomorphicLayoutEffect(() => {
    onMonthChangeRef.current = onMonthChange
  }, [onMonthChange])

  const handleMonthChange = useCallback(
    (nextMonth: Date) => {
      const normalized = startOfMonthInTimeZone(nextMonth, resolvedTimeZone)
      if (normalized === undefined) {
        return
      }
      if (!isMonthControlled) {
        setUncontrolledMonthState((prev) =>
          prev.month.getTime() === normalized.getTime()
            ? prev
            : {
                month: normalized,
                syncValueEpochMs: prev.syncValueEpochMs,
                syncTimeZone: prev.syncTimeZone,
              },
        )
      }
      onMonthChangeRef.current?.(normalized)
    },
    [isMonthControlled, resolvedTimeZone],
  )

  const flushOnOpenRef = useRef<(() => boolean) | null>(null)
  const resetColumnGoalRef = useRef<(() => void) | null>(null)

  const bindFlushOnOpen = useCallback((fn: () => boolean) => {
    flushOnOpenRef.current = fn
  }, [])

  const bindResetColumnGoal = useCallback((fn: () => void) => {
    resetColumnGoalRef.current = fn
  }, [])

  const openState = useTimeOverlayOpenState<TDetails>({
    open: openProp,
    defaultOpen,
    onOpenChange,
    actionsRef,
    disabled,
    readOnly,
    onBeforeOpen: () => {
      flushOnOpenRef.current?.()
      resetColumnGoalRef.current?.()
    },
    onAfterClose: () => {
      resetColumnGoalRef.current?.()
    },
  })

  const timeFmt = useTimeLocaleFormatting({
    locale: localeProp as TimeLocale | undefined,
    hourCycle: hourCycleProp,
    granularity,
    format: undefined,
  })
  const stabilizedLocaleObj = useStabilizedFlatRecord(
    typeof localeProp === "object" ? localeProp : undefined,
  )
  const stabilizedCalendarLocale: Partial<Locale> | string | undefined =
    typeof localeProp === "string"
      ? localeProp
      : (stabilizedLocaleObj as Partial<Locale> | undefined)

  const stabilizedLabels = useStabilizedFlatLabels(
    labelsProp,
    resolveDateTimePickerLabels,
  )
  const stabilizedFormatOptions = useStabilizedFlatRecord(formatOptionsProp)

  const defaultFormatOptions = useMemo<Intl.DateTimeFormatOptions>(
    () =>
      stabilizedFormatOptions ??
      buildDefaultDateTimeFormatOptions(granularity, timeFmt.intlHourCycle),
    [granularity, stabilizedFormatOptions, timeFmt.intlHourCycle],
  )

  const callbackRefs = useRef({
    onValueChange,
    onCancel,
    getSelectionAnnouncement,
  })
  useIsomorphicLayoutEffect(() => {
    callbackRefs.current.onValueChange = onValueChange
    callbackRefs.current.onCancel = onCancel
    callbackRefs.current.getSelectionAnnouncement = getSelectionAnnouncement
  }, [getSelectionAnnouncement, onCancel, onValueChange])

  const formatDateTime = useCallback<DateTimePickerFormatFn>(
    (input, overrideOptions) => {
      if (!isValidDate(input)) {
        return ""
      }
      if (formatProp !== undefined && overrideOptions === undefined) {
        return formatProp(input)
      }
      return formatDateValue(input, {
        locale: timeFmt.locale,
        timeZone: resolvedTimeZone,
        formatOptions: overrideOptions ?? defaultFormatOptions,
      })
    },
    [defaultFormatOptions, formatProp, resolvedTimeZone, timeFmt.locale],
  )

  const isDraftValid = useCallback(
    (draft: DateTimeDraft): boolean => {
      if (isDateTimeDraftEmpty(draft)) {
        return !required
      }
      return isValidDate(draft.resolvedDate)
    },
    [required],
  )

  const valueChangeVetoedRef = useRef(false)

  const handleDraftValueChange = useCallback((nextDraft: DateTimeDraft) => {
    const result = callbackRefs.current.onValueChange?.(nextDraft.resolvedDate)
    valueChangeVetoedRef.current = result === false
    return result
  }, [])

  const handleDraftCancel = useCallback(
    (draft: DateTimeDraft, details?: SelectionCommitOpenChangeDetails) => {
      callbackRefs.current.onCancel?.(toPublicSelectionDraft(draft), details)
    },
    [],
  )

  const hasSelectionAnnouncement = getSelectionAnnouncement !== undefined
  const adaptedAnnouncement = useMemo(
    () =>
      hasSelectionAnnouncement
        ? (draft: DateTimeDraft) =>
            callbackRefs.current.getSelectionAnnouncement?.(
              draft.resolvedDate,
            ) ?? ""
        : undefined,
    [hasSelectionAnnouncement],
  )

  const staticConfig = useMemo<DateTimePickerStaticConfig>(
    () => ({
      id,
      granularity,
      hourCycle: timeFmt.hourCycle,
      intlHourCycle: timeFmt.intlHourCycle,
      periodPosition: timeFmt.periodPosition,
      locale: stabilizedCalendarLocale,
      localeCode: timeFmt.localeCode,
      timeZone: resolvedTimeZone,
      today: validToday,
      resolvedToday,
      labels: stabilizedLabels,
      dstDisambiguation,
      defaultTime,
      minDateTime,
      maxDateTime,
      minTime,
      maxTime,
      isTimeDisabled,
      disabledDates: stabilizedDisabledDates,
      hourStep,
      minuteStep,
      secondStep,
      disabled,
      readOnly,
      required,
      ariaLabel,
      ariaLabelledBy,
      ariaDescribedBy,
      ariaInvalid,
      closeOnSelect,
      formValueFormat,
      format: formatDateTime,
      formatTime: timeFmt.format,
      formatSegment: timeFmt.formatSegment,
      scrollBodyAdapter,
      triggerAdapter,
      componentName,
    }),
    [
      ariaDescribedBy,
      ariaInvalid,
      ariaLabel,
      ariaLabelledBy,
      closeOnSelect,
      componentName,
      defaultTime,
      disabled,
      dstDisambiguation,
      formValueFormat,
      formatDateTime,
      granularity,
      hourStep,
      id,
      isTimeDisabled,
      maxDateTime,
      maxTime,
      minDateTime,
      minTime,
      minuteStep,
      readOnly,
      required,
      resolvedTimeZone,
      resolvedToday,
      scrollBodyAdapter,
      secondStep,
      stabilizedCalendarLocale,
      stabilizedDisabledDates,
      stabilizedLabels,
      timeFmt,
      triggerAdapter,
      validToday,
    ],
  )

  return (
    <ShellComponent
      id={id}
      surface={surface}
      edge={edge}
      value={controlledValueDraft}
      defaultValue={defaultValueDraft}
      resetValue={resetValueDraft}
      isControlled={isControlled}
      emptyValue={EMPTY_DATETIME_DRAFT}
      onValueChange={handleDraftValueChange}
      open={openState.open}
      onOpenChange={openState.handleOpenChange}
      onOpenChangeComplete={onOpenChangeComplete}
      preventOpen={disabled || readOnly}
      onAfterOpenChange={openState.handleAfterOpenChange}
      actionsRef={openState.effectiveActionsRef}
      modal={modal}
      triggerId={triggerId}
      defaultTriggerId={defaultTriggerId}
      commitMode={commitMode}
      defaultCommitMode={defaultCommitMode}
      dismissPolicy={dismissPolicy}
      isEqual={areDateTimeDraftsEqual}
      isEmpty={isDateTimeDraftEmpty}
      isDraftValid={isDraftValid}
      canClear={!required && !disabled && !readOnly}
      closeOnCommit={closeOnCommit}
      closeOnSelect={closeOnSelect}
      onCancel={onCancel !== undefined ? handleDraftCancel : undefined}
      onDirtyDismissAttempt={onDirtyDismissAttempt}
      getSelectionAnnouncement={adaptedAnnouncement}
      enableLiveRegion={enableLiveRegion}
      liveRegionDataSlot="date-time-picker-live-region"
      renderOverlay={renderOverlay}
    >
      <DateTimePickerBaseInner
        staticConfig={staticConfig}
        getNow={getNow}
        onInvalidInput={onInvalidInput}
        month={activeMonth}
        defaultMonth={defaultMonth}
        setMonth={handleMonthChange}
        isControlled={isControlled}
        defaultValueDraft={defaultValueDraft ?? EMPTY_DATETIME_DRAFT}
        onValueChange={onValueChange}
        valueChangeVetoedRef={valueChangeVetoedRef}
        name={name}
        form={form}
        inputRef={inputRef}
        onDaySelect={onDaySelect}
        onApplyCountChange={onApplyCountChange}
        setOpenImperative={openState.setOpenImperative}
        setIntentMemory={setIntentMemory}
        bindFlushOnOpen={bindFlushOnOpen}
        bindResetColumnGoal={bindResetColumnGoal}
      >
        {children}
      </DateTimePickerBaseInner>
    </ShellComponent>
  )
}
