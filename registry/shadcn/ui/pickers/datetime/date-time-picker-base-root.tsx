"use client"

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type AriaAttributes,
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
} from "@/components/ui/date-time-picker-base-content"
import {
  DateTimePickerBaseInner,
  type IntentMemory,
} from "@/components/ui/date-time-picker-base-controls"
import {
  EMPTY_DATETIME_DRAFT,
  areDateTimeDraftsEqual,
  areMatchersStructurallyEqual,
  buildDefaultDateTimeFormatOptions,
  createDateTimeDraftFromDate,
  createEmittedDate,
  isDateTimeDraftEmpty,
  reprojectResolvedDateTimeDraft,
  resolveDateTimePickerLabels,
  toDateTimeWallYearMonth,
  toPublicSelectionDraft,
  type DateTimeDraft,
  type DateTimeFormValueFormat,
  type DateTimePickerLabels,
  type DateTimeSelectionDraft,
  type DateTimeWallYearMonth,
} from "@/components/ui/date-time-picker-base-core"
import {
  computeNextCivilMidnightMs,
  isDateTimeAllowedForConfig,
} from "@/components/ui/date-time-picker-base-transitions"
import {
  PickerShell,
  isAriaInvalidActive,
  type PickerShellActionsHandle,
  type PickerShellOverlayRenderProps,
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
  getCachedDateTimeFormat,
  getTodayInTimeZone,
  resolveCivilDateInTimeZone,
  startOfMonthInTimeZone,
} from "@/lib/calendar-date-helpers"
import {
  isValidDate,
  normalizeTimeZone,
  type DstDisambiguation,
  type WallDateParts,
} from "@systheme/time/dst"
import { useIsomorphicLayoutEffect } from "@/lib/react-utils"
import type { EdgeDirection } from "@/lib/runtime-primitives"
import type {
  TimeGranularity,
  TimeHourCycle,
  TimeLocale,
  TimeParts,
  TimeValue,
} from "@systheme/time/format"
import type { TimeDisabledPredicate } from "@systheme/time/grid"

export type DateTimePickerActionsHandle = PickerShellActionsHandle

/** Shared root props inherited by `<DateTimePicker>`. */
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
  /** Baseline `Date` restored by **Reset**; falls back to `defaultValue ?? undefined` when omitted. */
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
  /** Inclusive daily lower **Wall Time** bound (`minTime > maxTime` yields an empty daily window disabling all times; **Overnight Windows** apply only to standalone `TimePicker` and `TimeRangePicker`). */
  readonly minTime?: TimeValue | TimeParts | undefined
  /** Inclusive daily upper **Wall Time** bound (`minTime > maxTime` yields an empty daily window disabling all times; **Overnight Windows** apply only to standalone `TimePicker` and `TimeRangePicker`). */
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
  readonly scrollBodyAdapter?: DateTimePickerScrollBodyAdapter | undefined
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
    scrollBodyAdapter = DefaultScrollBodyAdapter,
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
  const calendarDisabledMapRef = useRef<Map<string, Matcher | Matcher[]>>(
    new Map(),
  )
  const [calendarDisabledMatchers, setCalendarDisabledMatchers] = useState<
    readonly (Matcher | Matcher[])[]
  >([])

  const effectiveDisabledDates = useMemo<
    Matcher | Matcher[] | undefined
  >(() => {
    if (
      stabilizedDisabledDates === undefined &&
      calendarDisabledMatchers.length === 0
    ) {
      return undefined
    }
    const combined: Matcher[] = []
    const pushMatcher = (entry: Matcher | Matcher[] | undefined) => {
      if (entry === undefined) {
        return
      }
      if (Array.isArray(entry)) {
        combined.push(...entry)
      } else {
        combined.push(entry)
      }
    }
    pushMatcher(stabilizedDisabledDates)
    for (const extra of calendarDisabledMatchers) {
      pushMatcher(extra)
    }
    return combined.length === 0 ? undefined : combined
  }, [calendarDisabledMatchers, stabilizedDisabledDates])

  const setCalendarDisabled = useCallback(
    (calendarId: string, matcher: Matcher | Matcher[] | undefined) => {
      const map = calendarDisabledMapRef.current
      if (!map.has(calendarId) && matcher === undefined) {
        return
      }
      const prev = map.get(calendarId)
      if (map.has(calendarId) && areMatchersStructurallyEqual(prev, matcher)) {
        return
      }
      if (matcher === undefined) {
        map.delete(calendarId)
      } else {
        map.set(calendarId, matcher)
      }
      setCalendarDisabledMatchers(Array.from(map.values()))
    },
    [],
  )

  const unregisterCalendarDisabled = useCallback((calendarId: string) => {
    const map = calendarDisabledMapRef.current
    if (map.delete(calendarId)) {
      setCalendarDisabledMatchers(Array.from(map.values()))
    }
  }, [])

  const ariaInvalid = isAriaInvalidActive(ariaInvalidProp)
  const overlayDraftsRef = useRef<Map<string, string>>(new Map())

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

  const [todayTick, setTodayTick] = useState(0)
  const resolvedToday = useMemo(() => {
    void todayTick
    return getTodayInTimeZone(resolvedTimeZone, validToday)
  }, [resolvedTimeZone, todayTick, validToday])
  const resolvedTodayRef = useRef(resolvedToday)
  useIsomorphicLayoutEffect(() => {
    resolvedTodayRef.current = resolvedToday
  }, [resolvedToday])

  const monthPropEpochMs = isValidDate(monthProp)
    ? monthProp.getTime()
    : undefined
  const isMonthControlled = monthPropEpochMs !== undefined
  const controlledSyncEpochMs = isControlled ? valueEpochMs : undefined
  const [uncontrolledMonthState, setUncontrolledMonthState] = useState<{
    readonly wallMonth: DateTimeWallYearMonth
    readonly syncValueEpochMs: number | undefined
  }>(() => ({
    wallMonth: toDateTimeWallYearMonth(defaultMonth, resolvedTimeZone) ??
      toDateTimeWallYearMonth(
        isControlled ? value : defaultValue,
        resolvedTimeZone,
      ) ??
      toDateTimeWallYearMonth(resolvedToday, resolvedTimeZone) ?? {
        year: resolvedToday.getFullYear(),
        month: resolvedToday.getMonth() + 1,
      },
    syncValueEpochMs: controlledSyncEpochMs,
  }))

  // Render-time state adjustment keyed strictly on controlled epoch changes
  // without overwriting manual user month navigation on timezone-only updates.
  let uncontrolledWallMonth = uncontrolledMonthState.wallMonth
  if (uncontrolledMonthState.syncValueEpochMs !== controlledSyncEpochMs) {
    const synced =
      isControlled && !isMonthControlled && controlledSyncEpochMs !== undefined
        ? toDateTimeWallYearMonth(
            new Date(controlledSyncEpochMs),
            resolvedTimeZone,
          )
        : undefined
    const nextWallMonth = synced ?? uncontrolledMonthState.wallMonth
    uncontrolledWallMonth = nextWallMonth
    setUncontrolledMonthState({
      wallMonth: nextWallMonth,
      syncValueEpochMs: controlledSyncEpochMs,
    })
  }

  const uncontrolledYear = uncontrolledWallMonth.year
  const uncontrolledMonthNumber = uncontrolledWallMonth.month
  const activeMonth = useMemo(() => {
    if (monthPropEpochMs !== undefined) {
      return (
        startOfMonthInTimeZone(new Date(monthPropEpochMs), resolvedTimeZone) ??
        resolveCivilDateInTimeZone(
          uncontrolledYear,
          uncontrolledMonthNumber,
          1,
          resolvedTimeZone,
        )
      )
    }
    return resolveCivilDateInTimeZone(
      uncontrolledYear,
      uncontrolledMonthNumber,
      1,
      resolvedTimeZone,
    )
  }, [
    monthPropEpochMs,
    resolvedTimeZone,
    uncontrolledMonthNumber,
    uncontrolledYear,
  ])

  const onMonthChangeRef = useRef(onMonthChange)
  useIsomorphicLayoutEffect(() => {
    onMonthChangeRef.current = onMonthChange
  }, [onMonthChange])

  const handleMonthChange = useCallback(
    (nextMonth: Date, sourceTimeZone?: string) => {
      const evalTimeZone =
        sourceTimeZone !== undefined
          ? normalizeTimeZone(sourceTimeZone)
          : resolvedTimeZone
      const wallMonth = toDateTimeWallYearMonth(nextMonth, evalTimeZone)
      if (wallMonth === undefined) {
        return
      }
      if (!isMonthControlled) {
        setUncontrolledMonthState((prev) =>
          prev.wallMonth.year === wallMonth.year &&
          prev.wallMonth.month === wallMonth.month
            ? prev
            : {
                wallMonth,
                syncValueEpochMs: prev.syncValueEpochMs,
              },
        )
      }
      const normalized = resolveCivilDateInTimeZone(
        wallMonth.year,
        wallMonth.month,
        1,
        resolvedTimeZone,
      )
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

  // Refresh unpinned `resolvedToday` post-hydration on open, visibility/focus,
  // and at the next local civil midnight in `resolvedTimeZone`.
  const prevOpenForTodayRef = useRef(openState.open)
  useEffect(() => {
    const prevOpen = prevOpenForTodayRef.current
    prevOpenForTodayRef.current = openState.open
    if (todayEpochMs !== undefined) {
      return
    }
    if (!prevOpen && openState.open) {
      const next = getTodayInTimeZone(resolvedTimeZone)
      if (next.getTime() !== resolvedTodayRef.current.getTime()) {
        setTodayTick((n) => n + 1)
      }
    }
  }, [openState.open, resolvedTimeZone, todayEpochMs])

  useEffect(() => {
    if (todayEpochMs !== undefined) {
      return
    }
    const MAX_TIMEOUT_MS = 2_147_483_647
    let active = true
    let timerId: ReturnType<typeof setTimeout> | null = null

    const clearTimer = () => {
      if (timerId !== null) {
        clearTimeout(timerId)
        timerId = null
      }
    }

    const refreshIfDayChanged = () => {
      const next = getTodayInTimeZone(resolvedTimeZone)
      if (next.getTime() !== resolvedTodayRef.current.getTime()) {
        setTodayTick((n) => n + 1)
      }
    }

    const scheduleMidnight = () => {
      clearTimer()
      if (!active) {
        return
      }
      const now = new Date()
      const nextMidnightMs = computeNextCivilMidnightMs(now, resolvedTimeZone)
      if (nextMidnightMs === null) {
        return
      }
      const prevMs = now.getTime()
      const delayMs = Math.max(
        1,
        Math.min(MAX_TIMEOUT_MS, nextMidnightMs - prevMs),
      )
      timerId = setTimeout(() => {
        timerId = null
        if (!active) {
          return
        }
        refreshIfDayChanged()
        if (Date.now() > prevMs) {
          scheduleMidnight()
        }
      }, delayMs)
    }

    const handleVisibilityChange = () => {
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "visible"
      ) {
        refreshIfDayChanged()
        scheduleMidnight()
      }
    }

    const handleFocus = () => {
      refreshIfDayChanged()
      scheduleMidnight()
    }

    scheduleMidnight()
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityChange)
    }
    if (typeof window !== "undefined") {
      window.addEventListener("focus", handleFocus)
    }

    return () => {
      active = false
      clearTimer()
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibilityChange)
      }
      if (typeof window !== "undefined") {
        window.removeEventListener("focus", handleFocus)
      }
    }
  }, [resolvedTimeZone, todayEpochMs])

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

  const defaultFormat = useMemo(() => {
    if (formatProp || stabilizedFormatOptions) return formatProp
    const formatter = getCachedDateTimeFormat(
      timeFmt.locale,
      resolvedTimeZone,
      buildDefaultDateTimeFormatOptions(granularity, timeFmt.intlHourCycle),
    )
    // Some ICU versions insert a word (" at ", " à ") where others use
    // a comma. Only normalize that connector, preserving field order, date
    // suffixes and direction marks. The pattern is stable for this formatter.
    const parts = formatter.formatToParts(0)
    const connector = parts.find(
      ({ type, value }, i) =>
        type === "literal" &&
        (parts[i + 1]?.type === "hour" || parts[i + 1]?.type === "dayPeriod") &&
        /^\s\p{L}[\p{L}\p{M} ]*\s$/u.test(value),
    )
    return connector
      ? (input: Date) => formatter.format(input).replace(connector.value, ", ")
      : formatter.format
  }, [
    formatProp,
    granularity,
    resolvedTimeZone,
    stabilizedFormatOptions,
    timeFmt.intlHourCycle,
    timeFmt.locale,
  ])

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
      if (overrideOptions === undefined && defaultFormat) {
        return defaultFormat(input)
      }
      return formatDateValue(input, {
        locale: timeFmt.locale,
        timeZone: resolvedTimeZone,
        formatOptions: overrideOptions ?? stabilizedFormatOptions,
      })
    },
    [defaultFormat, resolvedTimeZone, stabilizedFormatOptions, timeFmt.locale],
  )

  const isDraftValid = useCallback(
    (draft: DateTimeDraft): boolean => {
      if (isDateTimeDraftEmpty(draft)) {
        return !required
      }
      if (!isValidDate(draft.resolvedDate)) {
        return false
      }
      return isDateTimeAllowedForConfig(draft.resolvedDate, {
        timeZone: resolvedTimeZone,
        granularity,
        hourStep,
        minuteStep,
        secondStep,
        minTime,
        maxTime,
        minDateTime,
        maxDateTime,
        isTimeDisabled,
        disabledDates: effectiveDisabledDates,
      })
    },
    [
      effectiveDisabledDates,
      granularity,
      hourStep,
      isTimeDisabled,
      maxDateTime,
      maxTime,
      minDateTime,
      minTime,
      minuteStep,
      required,
      resolvedTimeZone,
      secondStep,
    ],
  )

  const isDraftEqual = useCallback(
    (a: DateTimeDraft, b: DateTimeDraft): boolean =>
      areDateTimeDraftsEqual(
        reprojectResolvedDateTimeDraft(a, resolvedTimeZone),
        reprojectResolvedDateTimeDraft(b, resolvedTimeZone),
      ),
    [resolvedTimeZone],
  )

  const valueChangeVetoedRef = useRef(false)
  const resolvedTimeZoneRef = useRef(resolvedTimeZone)
  const isControlledRef = useRef(isControlled)
  useIsomorphicLayoutEffect(() => {
    resolvedTimeZoneRef.current = resolvedTimeZone
    isControlledRef.current = isControlled
  }, [isControlled, resolvedTimeZone])

  const handleDraftValueChange = useCallback((nextDraft: DateTimeDraft) => {
    const activeTimeZone = resolvedTimeZoneRef.current
    const emitted = isValidDate(nextDraft.resolvedDate)
      ? createEmittedDate(nextDraft.resolvedDate.getTime(), activeTimeZone)
      : undefined
    const result = callbackRefs.current.onValueChange?.(emitted)
    valueChangeVetoedRef.current = result === false
    if (result !== false && isControlledRef.current) {
      if (
        nextDraft.ymd !== null &&
        nextDraft.wallTime !== null &&
        isValidDate(nextDraft.resolvedDate)
      ) {
        const projected = reprojectResolvedDateTimeDraft(
          nextDraft,
          activeTimeZone,
        )
        if (projected.ymd !== null && projected.wallTime !== null) {
          setIntentMemory({
            epochMs: nextDraft.resolvedDate.getTime(),
            timeZone: activeTimeZone,
            ymd: projected.ymd,
            wallTime: projected.wallTime,
            occurrencePreference: projected.occurrencePreference,
          })
        } else {
          setIntentMemory(null)
        }
      } else {
        setIntentMemory(null)
      }
    }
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
      disabledDates: effectiveDisabledDates,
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
      effectiveDisabledDates,
      stabilizedLabels,
      timeFmt,
      validToday,
    ],
  )

  return (
    <PickerShell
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
      isEqual={isDraftEqual}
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
        rootDisabledDates={stabilizedDisabledDates}
        setCalendarDisabled={setCalendarDisabled}
        unregisterCalendarDisabled={unregisterCalendarDisabled}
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
        overlayDraftsRef={overlayDraftsRef}
      >
        {children}
      </DateTimePickerBaseInner>
    </PickerShell>
  )
}
