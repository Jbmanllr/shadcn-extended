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
  DefaultScrollBodyAdapter,
  type DateTimePickerFormatFn,
  type DateTimePickerScrollBodyAdapter,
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
  deserializeMatcherSignature,
  isDateTimeDraftEmpty,
  resolveDateTimePickerLabels,
  serializeMatcherSignature,
  toPublicSelectionDraft,
  type DateTimeDraft,
  type DateTimeFormValueFormat,
  type DateTimePickerLabels,
  type DateTimeSelectionDraft,
} from "@/components/ui/date-time-picker-base-core"
import {
  PickerShell,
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
  useTimeOverlayOpenState,
  type TimePickerFormatFn,
  type TimePickerSegmentFormatFn,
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
} from "@/lib/datetime-helpers"
import { useIsomorphicLayoutEffect } from "@/lib/react-utils"
import type { EdgeDirection } from "@/lib/responsive-engine"
import {
  formatDisplayTime,
  formatTimeSegment,
  normalizeTimeLocaleCode,
  resolveLocaleTimeFormat,
  resolveTimeParts,
  type TimeDisabledPredicate,
  type TimeGranularity,
  type TimeHourCycle,
  type TimeLocale,
  type TimeParts,
  type TimePeriod,
  type TimeValue,
} from "@/lib/time-grid"

export type DateTimePickerActionsHandle = PickerShellActionsHandle

export interface DateTimePickerRootBaseProps<
  TDetails extends SelectionCommitOpenChangeDetails =
    PopoverPrimitive.Root.ChangeEventDetails,
> {
  readonly id?: string | undefined
  readonly value?: Date | undefined
  readonly defaultValue?: Date | undefined
  readonly resetValue?: Date | undefined
  readonly isControlled?: boolean | undefined
  readonly onValueChange?: ((value: Date | undefined) => void) | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    ((open: boolean, details: TDetails) => void) | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<DateTimePickerActionsHandle | null> | undefined
  readonly modal?: PopoverPrimitive.Root.Props["modal"]
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly month?: Date | undefined
  readonly defaultMonth?: Date | undefined
  readonly onMonthChange?: ((month: Date) => void) | undefined
  readonly today?: Date | undefined
  readonly timeZone?: string | undefined
  readonly dstDisambiguation?: DstDisambiguation | undefined
  readonly defaultTime?: TimeValue | undefined
  readonly granularity?: TimeGranularity | undefined
  readonly hourCycle?: TimeHourCycle | undefined
  readonly hourStep?: number | undefined
  readonly minuteStep?: number | undefined
  readonly secondStep?: number | undefined
  readonly minDateTime?: Date | undefined
  readonly maxDateTime?: Date | undefined
  readonly minTime?: TimeValue | TimeParts | undefined
  readonly maxTime?: TimeValue | TimeParts | undefined
  readonly isTimeDisabled?: TimeDisabledPredicate | undefined
  readonly disabledDates?: Matcher | Matcher[] | undefined
  readonly locale?: Partial<Locale> | string | undefined
  readonly labels?: DateTimePickerLabels | undefined
  readonly format?: ((value: Date) => string) | undefined
  readonly formatOptions?: Intl.DateTimeFormatOptions | undefined
  readonly commitMode?: SelectionCommitInput | undefined
  readonly defaultCommitMode?:
    | SelectionCommitMode
    | Readonly<Record<SelectionCommitSurfaceKind, SelectionCommitMode>>
    | undefined
  readonly dismissPolicy?: StagedDismissPolicy | undefined
  readonly closeOnSelect?: boolean | undefined
  readonly closeOnCommit?: boolean | undefined
  readonly onCancel?:
    | ((
        draft: DateTimeSelectionDraft,
        details?: SelectionCommitOpenChangeDetails,
      ) => void)
    | undefined
  readonly onDirtyDismissAttempt?:
    ((details: SelectionCommitOpenChangeDetails) => void) | undefined
  readonly onInvalidInput?: ((rawText: string) => void) | undefined
  readonly onDaySelect?: ((ymd: WallDateParts) => void) | undefined
  readonly getNow?: (() => Date) | undefined
  readonly getSelectionAnnouncement?:
    ((value: Date | undefined) => string) | undefined
  readonly enableLiveRegion?: boolean | undefined
  readonly name?: string | undefined
  readonly form?: string | undefined
  readonly formValueFormat?: DateTimeFormValueFormat | undefined
  readonly inputRef?: Ref<HTMLInputElement> | undefined
  readonly disabled?: boolean | undefined
  readonly readOnly?: boolean | undefined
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

function normalizeAriaInvalid(value: AriaAttributes["aria-invalid"]): boolean {
  return value === true || value === "true"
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
  const disabledDatesSignature = serializeMatcherSignature(disabledDates)
  const fallbackDisabledDates =
    disabledDatesSignature === null ? disabledDates : undefined
  const stabilizedDisabledDates = useMemo(
    () =>
      disabledDatesSignature === null
        ? fallbackDisabledDates
        : deserializeMatcherSignature(disabledDatesSignature),
    [disabledDatesSignature, fallbackDisabledDates],
  )
  const ariaInvalid = normalizeAriaInvalid(ariaInvalidProp)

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

  const localeCode = normalizeTimeLocaleCode(
    localeProp as TimeLocale | undefined,
  )
  const stabilizedLocale = useMemo<TimeLocale | undefined>(
    () => (localeCode !== undefined ? localeCode : undefined),
    [localeCode],
  )
  const isLocaleObject = typeof localeProp === "object"
  let flatLocaleKey: string | null | undefined =
    typeof localeProp === "string" ? localeProp : undefined
  if (isLocaleObject && localeProp !== undefined) {
    const entries = Object.entries(localeProp).filter(
      ([, v]) => v !== undefined,
    )
    let allPrimitive = true
    for (const [, val] of entries) {
      if (
        typeof val !== "string" &&
        typeof val !== "number" &&
        typeof val !== "boolean"
      ) {
        allPrimitive = false
        break
      }
    }
    flatLocaleKey = allPrimitive
      ? JSON.stringify(entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : null
  }
  const complexLocaleObj =
    flatLocaleKey === null ? (localeProp as Partial<Locale>) : undefined
  const stabilizedCalendarLocale = useMemo<
    Partial<Locale> | string | undefined
  >(() => {
    if (flatLocaleKey === null) {
      return complexLocaleObj
    }
    if (!isLocaleObject || flatLocaleKey === undefined) {
      return flatLocaleKey
    }
    return Object.freeze(
      Object.fromEntries(JSON.parse(flatLocaleKey) as [string, unknown][]),
    ) as Partial<Locale>
  }, [complexLocaleObj, flatLocaleKey, isLocaleObject])

  const resolvedFormat = useMemo(
    () => resolveLocaleTimeFormat(stabilizedLocale, hourCycleProp),
    [hourCycleProp, stabilizedLocale],
  )

  // Inline label identity stabilization (Coding Standards §7)
  const labelHour = labelsProp?.hour
  const labelMinute = labelsProp?.minute
  const labelSecond = labelsProp?.second
  const labelPeriod = labelsProp?.period
  const labelColumns = labelsProp?.columns
  const labelSlots = labelsProp?.slots
  const labelList = labelsProp?.list
  const labelInput = labelsProp?.input
  const labelOpenPicker = labelsProp?.openPicker
  const labelNow = labelsProp?.now
  const labelApply = labelsProp?.apply
  const labelClear = labelsProp?.clear
  const labelReset = labelsProp?.reset
  const labelCancel = labelsProp?.cancel
  const labelNextDay = labelsProp?.nextDay
  const labelInvalidTimeError = labelsProp?.invalidTimeError
  const labelRequiredError = labelsProp?.requiredError
  const labelCalendar = labelsProp?.calendar
  const labelDateTab = labelsProp?.dateTab
  const labelTimeTab = labelsProp?.timeTab
  const labelIncompleteDateTimeError = labelsProp?.incompleteDateTimeError
  const labelDstAmbiguous = labelsProp?.dstAmbiguous
  const labelDstEarlierOccurrence = labelsProp?.dstEarlierOccurrence
  const labelDstLaterOccurrence = labelsProp?.dstLaterOccurrence
  const labelDstShifted = labelsProp?.dstShifted
  const labelDstRejectedNonexistent = labelsProp?.dstRejectedNonexistent
  const hasLabelOverrides = labelsProp !== undefined

  const stabilizedLabels = useMemo<Readonly<Required<DateTimePickerLabels>>>(
    () =>
      resolveDateTimePickerLabels(
        hasLabelOverrides
          ? {
              hour: labelHour,
              minute: labelMinute,
              second: labelSecond,
              period: labelPeriod,
              columns: labelColumns,
              slots: labelSlots,
              list: labelList,
              input: labelInput,
              openPicker: labelOpenPicker,
              now: labelNow,
              apply: labelApply,
              clear: labelClear,
              reset: labelReset,
              cancel: labelCancel,
              nextDay: labelNextDay,
              invalidTimeError: labelInvalidTimeError,
              requiredError: labelRequiredError,
              calendar: labelCalendar,
              dateTab: labelDateTab,
              timeTab: labelTimeTab,
              incompleteDateTimeError: labelIncompleteDateTimeError,
              dstAmbiguous: labelDstAmbiguous,
              dstEarlierOccurrence: labelDstEarlierOccurrence,
              dstLaterOccurrence: labelDstLaterOccurrence,
              dstShifted: labelDstShifted,
              dstRejectedNonexistent: labelDstRejectedNonexistent,
            }
          : undefined,
      ),
    [
      hasLabelOverrides,
      labelApply,
      labelCalendar,
      labelCancel,
      labelClear,
      labelColumns,
      labelDateTab,
      labelDstAmbiguous,
      labelDstEarlierOccurrence,
      labelDstLaterOccurrence,
      labelDstRejectedNonexistent,
      labelDstShifted,
      labelHour,
      labelIncompleteDateTimeError,
      labelInput,
      labelInvalidTimeError,
      labelList,
      labelMinute,
      labelNextDay,
      labelNow,
      labelOpenPicker,
      labelPeriod,
      labelRequiredError,
      labelReset,
      labelSecond,
      labelSlots,
      labelTimeTab,
    ],
  )

  const formatOptionsSignature =
    formatOptionsProp === undefined
      ? ""
      : JSON.stringify(
          Object.entries(formatOptionsProp)
            .filter(([, val]) => val !== undefined)
            .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
        )
  const stabilizedFormatOptions = useMemo<
    Intl.DateTimeFormatOptions | undefined
  >(
    () =>
      formatOptionsSignature.length === 0
        ? undefined
        : (Object.fromEntries(
            JSON.parse(formatOptionsSignature) as [string, unknown][],
          ) as Intl.DateTimeFormatOptions),
    [formatOptionsSignature],
  )

  const defaultFormatOptions = useMemo<Intl.DateTimeFormatOptions>(
    () =>
      stabilizedFormatOptions ??
      buildDefaultDateTimeFormatOptions(
        granularity,
        resolvedFormat.intlHourCycle,
      ),
    [granularity, resolvedFormat.intlHourCycle, stabilizedFormatOptions],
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
        locale: stabilizedLocale,
        timeZone: resolvedTimeZone,
        formatOptions: overrideOptions ?? defaultFormatOptions,
      })
    },
    [defaultFormatOptions, formatProp, resolvedTimeZone, stabilizedLocale],
  )

  const formatTime = useCallback<TimePickerFormatFn>(
    (input) => {
      const parts = resolveTimeParts(input)
      if (parts === null) {
        return ""
      }
      return formatDisplayTime(parts, {
        granularity,
        hourCycle: resolvedFormat.hourCycle,
        locale: stabilizedLocale,
      })
    },
    [granularity, resolvedFormat.hourCycle, stabilizedLocale],
  )

  const formatSegment = useCallback(
    (
      segment: "hour" | "minute" | "second" | "period",
      val: number | TimePeriod,
    ) => {
      if (segment === "period") {
        return formatTimeSegment("period", val as TimePeriod, {
          hourCycle: resolvedFormat.hourCycle,
          locale: stabilizedLocale,
        })
      }
      return formatTimeSegment(segment, val as number, {
        hourCycle: resolvedFormat.hourCycle,
        locale: stabilizedLocale,
      })
    },
    [resolvedFormat.hourCycle, stabilizedLocale],
  ) as TimePickerSegmentFormatFn

  const isDraftValid = useCallback(
    (draft: DateTimeDraft): boolean => {
      if (isDateTimeDraftEmpty(draft)) {
        return !required
      }
      return isValidDate(draft.resolvedDate)
    },
    [required],
  )

  const handleDraftValueChange = useCallback((nextDraft: DateTimeDraft) => {
    callbackRefs.current.onValueChange?.(nextDraft.resolvedDate)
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
      <DateTimePickerBaseInner<TDetails>
        id={id}
        isControlled={isControlled}
        defaultValueDraft={defaultValueDraft ?? EMPTY_DATETIME_DRAFT}
        onValueChange={onValueChange}
        onDaySelect={onDaySelect}
        onApplyCountChange={onApplyCountChange}
        month={activeMonth}
        defaultMonth={defaultMonth}
        setMonth={handleMonthChange}
        today={validToday}
        resolvedToday={resolvedToday}
        timeZone={resolvedTimeZone}
        dstDisambiguation={dstDisambiguation}
        defaultTime={defaultTime}
        granularity={granularity}
        hourCycle={resolvedFormat.hourCycle}
        intlHourCycle={resolvedFormat.intlHourCycle}
        periodPosition={resolvedFormat.periodPosition}
        hourStep={hourStep}
        minuteStep={minuteStep}
        secondStep={secondStep}
        minDateTime={minDateTime}
        maxDateTime={maxDateTime}
        minTime={minTime}
        maxTime={maxTime}
        isTimeDisabled={isTimeDisabled}
        disabledDates={stabilizedDisabledDates}
        locale={stabilizedCalendarLocale}
        localeCode={localeCode}
        labels={stabilizedLabels}
        disabled={disabled}
        readOnly={readOnly}
        required={required}
        ariaLabel={ariaLabel}
        ariaLabelledBy={ariaLabelledBy}
        ariaDescribedBy={ariaDescribedBy}
        ariaInvalid={ariaInvalid}
        closeOnSelect={closeOnSelect}
        formValueFormat={formValueFormat}
        format={formatDateTime}
        formatTime={formatTime}
        formatSegment={formatSegment}
        getNow={getNow}
        onInvalidInput={onInvalidInput}
        scrollBodyAdapter={scrollBodyAdapter}
        triggerAdapter={triggerAdapter}
        componentName={componentName}
        name={name}
        form={form}
        inputRef={inputRef}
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
