"use client"

import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react"
import type { Locale, Matcher } from "react-day-picker"

import {
  DateTimePickerActionsContext,
  DateTimePickerCommittedContext,
  DateTimePickerConfigContext,
  DateTimePickerContainerContext,
  DateTimePickerDisplayContext,
  type DateTimePickerActionsContextValue,
  type DateTimePickerCommittedContextValue,
  type DateTimePickerConfigContextValue,
  type DateTimePickerDisplayContextValue,
  type DateTimePickerFormatFn,
  type DateTimePickerScrollBodyAdapter,
  type DateTimePickerSelectOptions,
  type DateTimePickerTriggerAdapter,
} from "@/components/ui/date-time-picker-base-content"
import {
  EMPTY_DATETIME_DRAFT,
  applyDateTimeAmbiguousOccurrence,
  applyDateTimeDaySelect,
  applyDateTimeTimeEdit,
  areDateTimeDraftsEqual,
  buildDateTimeDayGrid,
  computeDateTimeDstState,
  createDateTimeDraftFromDate,
  createEmittedDate,
  formatDateTimeFormValue,
  isDateTimeAllowedForConfig,
  isDateTimeDraftPartial,
  isDateTimeWithinBounds,
  readCurrentDateInstant,
  toPublicSelectionDraft,
  type AmbiguousOccurrence,
  type DateTimeDraft,
  type DateTimeFormValueFormat,
  type DateTimePickerLabels,
} from "@/components/ui/date-time-picker-base-core"
import {
  PickerFormField,
  usePickerFormField,
  usePickerShell,
  type PickerContainerKind,
} from "@/components/ui/picker-shell"
import {
  areDatesEqual,
  type SelectionCommitOpenChangeDetails,
} from "@/components/ui/selection-commit"
import {
  TimePickerActionsContext,
  TimePickerCommittedContext,
  TimePickerConfigContext,
  TimePickerContainerContext,
  TimePickerDisplayContext,
  type TimePickerActionsContextValue,
  type TimePickerCommittedContextValue,
  type TimePickerConfigContextValue,
  type TimePickerDisplayContextValue,
  type TimePickerFormatFn,
  type TimePickerSegmentFormatFn,
  type TimePickerSelectOptions,
} from "@/components/ui/time-picker-base"
import { startOfMonthInTimeZone } from "@/lib/calendar-date-helpers"
import {
  getWallDateTimeParts,
  isValidDate,
  resolveWallDateTime,
  type DstDisambiguation,
  type WallDateParts,
} from "@/lib/datetime-helpers"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"
import {
  firstEnabledTime,
  formatTimeValue,
  nearestEnabledTime,
  truncateTimeParts,
  type ColumnGoal,
  type TimeDisabledPredicate,
  type TimeGranularity,
  type TimeHourCycle,
  type TimeIntlHourCycle,
  type TimeParts,
  type TimePeriodPosition,
  type TimeValue,
} from "@/lib/time-grid"

const NOOP = () => {}

export interface IntentMemory {
  readonly epochMs: number
  readonly timeZone: string | undefined
  readonly ymd: WallDateParts
  readonly wallTime: TimeParts
  readonly occurrencePreference: AmbiguousOccurrence | null
}

export interface DateTimePickerBaseInnerProps<
  TDetails extends SelectionCommitOpenChangeDetails,
> {
  readonly id: string | undefined
  readonly isControlled: boolean
  readonly defaultValueDraft: DateTimeDraft
  readonly onValueChange: ((value: Date | undefined) => void) | undefined
  readonly onDaySelect: ((ymd: WallDateParts) => void) | undefined
  readonly onApplyCountChange: ((count: number) => void) | undefined
  readonly month: Date
  readonly defaultMonth: Date | undefined
  readonly setMonth: (nextMonth: Date) => void
  readonly today: Date | undefined
  readonly resolvedToday: Date
  readonly timeZone: string | undefined
  readonly dstDisambiguation: DstDisambiguation
  readonly defaultTime: TimeValue | undefined
  readonly granularity: TimeGranularity
  readonly hourCycle: TimeHourCycle
  readonly intlHourCycle: TimeIntlHourCycle
  readonly periodPosition: TimePeriodPosition
  readonly hourStep: number | undefined
  readonly minuteStep: number | undefined
  readonly secondStep: number | undefined
  readonly minDateTime: Date | undefined
  readonly maxDateTime: Date | undefined
  readonly minTime: TimeValue | TimeParts | undefined
  readonly maxTime: TimeValue | TimeParts | undefined
  readonly isTimeDisabled: TimeDisabledPredicate | undefined
  readonly disabledDates: Matcher | Matcher[] | undefined
  readonly locale: Partial<Locale> | string | undefined
  readonly localeCode: string | undefined
  readonly labels: Readonly<Required<DateTimePickerLabels>>
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly required: boolean
  readonly ariaLabel: string | undefined
  readonly ariaLabelledBy: string | undefined
  readonly ariaDescribedBy: string | undefined
  readonly ariaInvalid: boolean
  readonly closeOnSelect: boolean
  readonly formValueFormat: DateTimeFormValueFormat
  readonly format: DateTimePickerFormatFn
  readonly formatTime: TimePickerFormatFn
  readonly formatSegment: TimePickerSegmentFormatFn
  readonly getNow: (() => Date) | undefined
  readonly onInvalidInput: ((rawText: string) => void) | undefined
  readonly scrollBodyAdapter: DateTimePickerScrollBodyAdapter
  readonly triggerAdapter: DateTimePickerTriggerAdapter | undefined
  readonly componentName: string
  readonly name: string | undefined
  readonly form: string | undefined
  readonly inputRef: Ref<HTMLInputElement> | undefined
  readonly setOpenImperative: (nextOpen: boolean) => void
  readonly setIntentMemory: (next: IntentMemory | null) => void
  readonly bindFlushOnOpen: (fn: () => boolean) => void
  readonly bindResetColumnGoal: (fn: () => void) => void
  readonly children: ReactNode | undefined
  readonly _detailsBrand?: TDetails | undefined
}

export function DateTimePickerBaseInner<
  TDetails extends SelectionCommitOpenChangeDetails,
>({
  id,
  isControlled,
  defaultValueDraft,
  onValueChange,
  onDaySelect,
  onApplyCountChange,
  month,
  defaultMonth,
  setMonth,
  today,
  resolvedToday,
  timeZone,
  dstDisambiguation,
  defaultTime,
  granularity,
  hourCycle,
  intlHourCycle,
  periodPosition,
  hourStep,
  minuteStep,
  secondStep,
  minDateTime,
  maxDateTime,
  minTime,
  maxTime,
  isTimeDisabled,
  disabledDates: rootDisabledDates,
  locale,
  localeCode,
  labels,
  disabled,
  readOnly,
  required,
  ariaLabel,
  ariaLabelledBy,
  ariaDescribedBy,
  ariaInvalid,
  closeOnSelect,
  formValueFormat,
  format,
  formatTime,
  formatSegment,
  getNow,
  onInvalidInput,
  scrollBodyAdapter,
  triggerAdapter,
  componentName,
  name,
  form,
  inputRef,
  setOpenImperative,
  setIntentMemory,
  bindFlushOnOpen,
  bindResetColumnGoal,
  children,
}: DateTimePickerBaseInnerProps<TDetails>) {
  const shell = usePickerShell<DateTimeDraft>()
  const { commit } = shell

  const columnGoalRef = useRef<ColumnGoal | null>(null)
  const proxyInputRef = useRef<HTMLInputElement | null>(null)
  const focusTargetsRef = useRef<{
    trigger: HTMLElement | null
    panel: HTMLElement | null
  }>({
    trigger: null,
    panel: null,
  })
  const focusTargetRef = useRef<HTMLElement | null>(null)

  const visibleTimeInputsRef = useRef<
    Map<HTMLInputElement, PickerContainerKind>
  >(new Map())
  const [visibleTimeInputVersion, setVisibleTimeInputVersion] = useState(0)
  const appliedPartialValidityRef = useRef<{
    target: HTMLInputElement | null
    message: string
  }>({ target: null, message: "" })

  const [calendarDisabledMatchers, setCalendarDisabledMatchers] = useState<
    readonly (Matcher | Matcher[])[]
  >([])
  const applyButtonCountRef = useRef(0)

  const effectiveDisabledDates = useMemo<
    Matcher | Matcher[] | undefined
  >(() => {
    if (
      rootDisabledDates === undefined &&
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
    pushMatcher(rootDisabledDates)
    for (const extra of calendarDisabledMatchers) {
      pushMatcher(extra)
    }
    return combined.length === 0 ? undefined : combined
  }, [calendarDisabledMatchers, rootDisabledDates])

  const registerCalendarDisabled = useCallback(
    (matcher: Matcher | Matcher[] | undefined) => {
      if (matcher === undefined) {
        return NOOP
      }
      setCalendarDisabledMatchers((prev) => [...prev, matcher])
      return () => {
        setCalendarDisabledMatchers((prev) => {
          const idx = prev.indexOf(matcher)
          if (idx === -1) {
            return prev
          }
          return [...prev.slice(0, idx), ...prev.slice(idx + 1)]
        })
      }
    },
    [],
  )

  const registerApplyButton = useCallback(() => {
    applyButtonCountRef.current += 1
    onApplyCountChange?.(applyButtonCountRef.current)
    return () => {
      applyButtonCountRef.current = Math.max(0, applyButtonCountRef.current - 1)
      onApplyCountChange?.(applyButtonCountRef.current)
    }
  }, [onApplyCountChange])

  const syncResolvedFocusTarget = useCallback(() => {
    const targets = focusTargetsRef.current
    focusTargetRef.current = targets.trigger ?? targets.panel
  }, [])

  const registerFocusTarget = useCallback(
    (role: "trigger" | "panel", element: HTMLElement | null) => {
      if (element === null) {
        return NOOP
      }
      focusTargetsRef.current[role] = element
      syncResolvedFocusTarget()
      return () => {
        if (focusTargetsRef.current[role] === element) {
          focusTargetsRef.current[role] = null
          syncResolvedFocusTarget()
        }
      }
    },
    [syncResolvedFocusTarget],
  )

  const registerVisibleTimeInput = useCallback(
    (element: HTMLInputElement | null, container: PickerContainerKind) => {
      if (element === null) {
        return NOOP
      }
      const map = visibleTimeInputsRef.current
      map.set(element, container)
      setVisibleTimeInputVersion((v) => v + 1)
      return () => {
        if (map.delete(element)) {
          setVisibleTimeInputVersion((v) => v + 1)
        }
      }
    },
    [],
  )

  const resetColumnGoal = useCallback(() => {
    columnGoalRef.current = null
  }, [])

  const getColumnGoal = useCallback(() => columnGoalRef.current, [])

  const setColumnGoal = useCallback((goal: ColumnGoal | null) => {
    columnGoalRef.current = goal
  }, [])

  const syncProxyDomValue = useCallback((canonical: string) => {
    if (proxyInputRef.current !== null) {
      proxyInputRef.current.value = canonical
    }
  }, [])

  const displayDraft = commit.state.value
  const committedDraft = commit.state.committedValue

  const { grid: dayGrid, isTimeNonexistent } = useMemo(
    () =>
      buildDateTimeDayGrid({
        ymd: displayDraft.ymd,
        timeZone,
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
      }),
    [
      displayDraft.ymd,
      effectiveDisabledDates,
      granularity,
      hourStep,
      isTimeDisabled,
      maxDateTime,
      maxTime,
      minDateTime,
      minTime,
      minuteStep,
      secondStep,
      timeZone,
    ],
  )

  const firstEnabled = useMemo(() => firstEnabledTime(dayGrid), [dayGrid])

  const isPartial = isDateTimeDraftPartial(displayDraft)

  const partialSelection = useMemo(
    () => toPublicSelectionDraft(displayDraft),
    [displayDraft],
  )

  const dstState = useMemo(
    () => computeDateTimeDstState(displayDraft, timeZone, dstDisambiguation),
    [displayDraft, dstDisambiguation, timeZone],
  )

  const latestRef = useRef({
    disabled,
    readOnly,
    required,
    timeZone,
    dstDisambiguation,
    defaultTime,
    granularity,
    hourStep,
    minuteStep,
    secondStep,
    minDateTime,
    maxDateTime,
    minTime,
    maxTime,
    isTimeDisabled,
    effectiveDisabledDates,
    getNow,
    onValueChange,
    onDaySelect,
    isControlled,
    committedDraft,
    displayDraft,
    resetDraft: commit.state.resetValue,
    canClear: commit.state.canClear,
    canReset: commit.state.canReset,
    canCommit: commit.state.canCommit,
    isDirty: commit.state.isDirty,
    mode: commit.state.mode,
    closeOnSelect,
    formValueFormat,
    defaultMonth,
    resolvedToday,
    setMonth,
    setOpenImperative,
    setIntentMemory,
  })

  useIsomorphicLayoutEffect(() => {
    const latest = latestRef.current
    latest.disabled = disabled
    latest.readOnly = readOnly
    latest.required = required
    latest.timeZone = timeZone
    latest.dstDisambiguation = dstDisambiguation
    latest.defaultTime = defaultTime
    latest.granularity = granularity
    latest.hourStep = hourStep
    latest.minuteStep = minuteStep
    latest.secondStep = secondStep
    latest.minDateTime = minDateTime
    latest.maxDateTime = maxDateTime
    latest.minTime = minTime
    latest.maxTime = maxTime
    latest.isTimeDisabled = isTimeDisabled
    latest.effectiveDisabledDates = effectiveDisabledDates
    latest.getNow = getNow
    latest.onValueChange = onValueChange
    latest.onDaySelect = onDaySelect
    latest.isControlled = isControlled
    latest.committedDraft = committedDraft
    latest.displayDraft = displayDraft
    latest.resetDraft = commit.state.resetValue
    latest.canClear = commit.state.canClear
    latest.canReset = commit.state.canReset
    latest.canCommit = commit.state.canCommit
    latest.isDirty = commit.state.isDirty
    latest.mode = commit.state.mode
    latest.closeOnSelect = closeOnSelect
    latest.formValueFormat = formValueFormat
    latest.defaultMonth = defaultMonth
    latest.resolvedToday = resolvedToday
    latest.setMonth = setMonth
    latest.setOpenImperative = setOpenImperative
    latest.setIntentMemory = setIntentMemory
  })

  useIsomorphicLayoutEffect(() => {
    bindFlushOnOpen(shell.actions.flushPendingInputs)
    bindResetColumnGoal(resetColumnGoal)
  }, [
    bindFlushOnOpen,
    bindResetColumnGoal,
    resetColumnGoal,
    shell.actions.flushPendingInputs,
  ])

  // Apply setCustomValidity(labels.incompleteDateTimeError) on Partial Selection,
  // preferring any visible TimeInput over the sr-only proxy, and clearing both
  // once complete or empty without clobbering TimeInput's own invalidTimeError.
  useIsomorphicLayoutEffect(() => {
    void visibleTimeInputVersion
    const incompleteMessage = labels.incompleteDateTimeError
    const prev = appliedPartialValidityRef.current

    let visibleInput: HTMLInputElement | null = null
    for (const [el, container] of visibleTimeInputsRef.current) {
      if (
        container === "inline" ||
        (container === "overlay" && shell.state.open)
      ) {
        visibleInput = el
        break
      }
    }
    const proxy = proxyInputRef.current

    const clearIfOwned = (el: HTMLInputElement | null) => {
      if (el === null) {
        return
      }
      if (
        el === proxy ||
        el.validationMessage === prev.message ||
        el.validationMessage === incompleteMessage
      ) {
        el.setCustomValidity("")
      }
    }

    if (!isPartial) {
      clearIfOwned(prev.target)
      clearIfOwned(visibleInput)
      if (proxy !== null) {
        proxy.setCustomValidity("")
      }
      appliedPartialValidityRef.current = { target: null, message: "" }
      return
    }

    const target = visibleInput ?? proxy
    if (prev.target !== null && prev.target !== target) {
      clearIfOwned(prev.target)
    }
    if (proxy !== null && proxy !== target) {
      proxy.setCustomValidity("")
    }
    if (
      target !== null &&
      (target.validationMessage === "" ||
        target.validationMessage === prev.message ||
        target.validationMessage === incompleteMessage)
    ) {
      target.setCustomValidity(incompleteMessage)
      appliedPartialValidityRef.current = { target, message: incompleteMessage }
    }
  }, [
    isPartial,
    labels.incompleteDateTimeError,
    shell.state.open,
    visibleTimeInputVersion,
  ])

  const recordIntentFromDraft = useCallback((nextDraft: DateTimeDraft) => {
    const latest = latestRef.current
    if (
      nextDraft.ymd !== null &&
      nextDraft.wallTime !== null &&
      isValidDate(nextDraft.resolvedDate)
    ) {
      latest.setIntentMemory({
        epochMs: nextDraft.resolvedDate.getTime(),
        timeZone: latest.timeZone,
        ymd: nextDraft.ymd,
        wallTime: nextDraft.wallTime,
        occurrencePreference: nextDraft.occurrencePreference,
      })
    } else {
      latest.setIntentMemory(null)
    }
  }, [])

  const isDateTimeAllowed = useCallback((candidate: Date): boolean => {
    const latest = latestRef.current
    return isDateTimeAllowedForConfig(candidate, {
      timeZone: latest.timeZone,
      granularity: latest.granularity,
      hourStep: latest.hourStep,
      minuteStep: latest.minuteStep,
      secondStep: latest.secondStep,
      minTime: latest.minTime,
      maxTime: latest.maxTime,
      minDateTime: latest.minDateTime,
      maxDateTime: latest.maxDateTime,
      isTimeDisabled: latest.isTimeDisabled,
      disabledDates: latest.effectiveDisabledDates,
    })
  }, [])

  const selectDate = useCallback(
    (clickedDate: Date | undefined) => {
      const latest = latestRef.current
      if (latest.disabled || latest.readOnly) {
        return
      }
      const { changed, draft: nextDraft } = applyDateTimeDaySelect(
        latest.displayDraft,
        clickedDate,
        {
          timeZone: latest.timeZone,
          granularity: latest.granularity,
          disambiguation: latest.dstDisambiguation,
          defaultTime: latest.defaultTime,
          hourStep: latest.hourStep,
          minuteStep: latest.minuteStep,
          secondStep: latest.secondStep,
          minTime: latest.minTime,
          maxTime: latest.maxTime,
          minDateTime: latest.minDateTime,
          maxDateTime: latest.maxDateTime,
          isTimeDisabled: latest.isTimeDisabled,
          disabledDates: latest.effectiveDisabledDates,
        },
      )
      if (!changed) {
        return
      }
      columnGoalRef.current = null
      shell.actions.discardPendingInputs()
      recordIntentFromDraft(nextDraft)
      commit.actions.select(nextDraft, { close: false })
      if (isValidDate(nextDraft.resolvedDate)) {
        shell.actions.announceValue(nextDraft)
      }
      if (nextDraft.ymd !== null) {
        latest.onDaySelect?.(nextDraft.ymd)
      }
    },
    [commit.actions, recordIntentFromDraft, shell.actions],
  )

  const selectTime = useCallback(
    (
      nextTime: TimeValue,
      options?: TimePickerSelectOptions & {
        readonly container?: PickerContainerKind | undefined
      },
    ) => {
      const latest = latestRef.current
      if (latest.disabled || latest.readOnly) {
        return
      }
      if (options?.preserveColumnGoal !== true) {
        columnGoalRef.current = null
      }
      shell.actions.discardPendingInputs()
      const nextDraft = applyDateTimeTimeEdit(latest.displayDraft, nextTime, {
        timeZone: latest.timeZone,
        granularity: latest.granularity,
        disambiguation: latest.dstDisambiguation,
      })
      if (
        isValidDate(nextDraft.resolvedDate) &&
        !isDateTimeWithinBounds(nextDraft.resolvedDate, {
          minDateTime: latest.minDateTime,
          maxDateTime: latest.maxDateTime,
        })
      ) {
        return
      }
      const isComplete = isValidDate(nextDraft.resolvedDate)
      const shouldClose =
        options?.close === true &&
        isComplete &&
        options.container !== "inline" &&
        latest.closeOnSelect
      const changed = !areDateTimeDraftsEqual(nextDraft, latest.displayDraft)
      recordIntentFromDraft(nextDraft)
      commit.actions.select(nextDraft, { close: shouldClose })
      if (changed && isComplete && options?.suppressAnnouncement !== true) {
        shell.actions.announceValue(nextDraft)
      }
    },
    [commit.actions, recordIntentFromDraft, shell.actions],
  )

  const select = useCallback(
    (next: Date | undefined, options?: DateTimePickerSelectOptions) => {
      const latest = latestRef.current
      if (latest.disabled || latest.readOnly) {
        return
      }
      if (options?.preserveColumnGoal !== true) {
        columnGoalRef.current = null
      }
      shell.actions.discardPendingInputs()
      const nextDraft = isValidDate(next)
        ? createDateTimeDraftFromDate(next, latest.timeZone)
        : EMPTY_DATETIME_DRAFT
      if (isValidDate(nextDraft.resolvedDate)) {
        const aligned = startOfMonthInTimeZone(
          nextDraft.resolvedDate,
          latest.timeZone,
        )
        if (aligned !== undefined) {
          latest.setMonth(aligned)
        }
      }
      const changed = !areDateTimeDraftsEqual(nextDraft, latest.displayDraft)
      latest.setIntentMemory(null)
      commit.actions.select(nextDraft, { close: options?.close ?? false })
      if (changed && options?.suppressAnnouncement !== true) {
        shell.actions.announceValue(nextDraft)
      }
    },
    [commit.actions, shell.actions],
  )

  const selectPreset = useCallback(
    (
      next: Date | undefined,
      options?: { readonly container?: PickerContainerKind | undefined },
    ) => {
      const latest = latestRef.current
      if (latest.disabled || latest.readOnly) {
        return
      }
      if (!isValidDate(next) || !isDateTimeAllowed(next)) {
        return
      }
      columnGoalRef.current = null
      shell.actions.discardPendingInputs()
      const nextDraft = createDateTimeDraftFromDate(next, latest.timeZone)
      if (isValidDate(nextDraft.resolvedDate)) {
        const aligned = startOfMonthInTimeZone(
          nextDraft.resolvedDate,
          latest.timeZone,
        )
        if (aligned !== undefined) {
          latest.setMonth(aligned)
        }
      }
      const shouldClose =
        options?.container !== "inline" && latest.closeOnSelect
      const changed = !areDateTimeDraftsEqual(nextDraft, latest.displayDraft)
      latest.setIntentMemory(null)
      commit.actions.select(nextDraft, { close: shouldClose })
      if (changed) {
        shell.actions.announceValue(nextDraft)
      }
    },
    [commit.actions, isDateTimeAllowed, shell.actions],
  )

  /**
   * Accepts a concrete instant and bypasses **DST Disambiguation** completely.
   */
  const setValue = useCallback(
    (next: Date | undefined) => {
      const latest = latestRef.current
      if (latest.disabled || latest.readOnly) {
        return
      }
      if (next === undefined) {
        if (latest.required) {
          return
        }
        columnGoalRef.current = null
        latest.setIntentMemory(null)
        const changed = !areDatesEqual(
          undefined,
          latest.committedDraft.resolvedDate,
        )
        shell.actions.setCommittedValue(EMPTY_DATETIME_DRAFT)
        if (changed) {
          latest.onValueChange?.(undefined)
          shell.actions.announceValue(EMPTY_DATETIME_DRAFT)
        }
        return
      }
      if (!isValidDate(next)) {
        return
      }
      columnGoalRef.current = null
      latest.setIntentMemory(null)
      const nextDraft = createDateTimeDraftFromDate(next, latest.timeZone)
      const emitted = nextDraft.resolvedDate
      const changed = !areDatesEqual(
        emitted,
        latest.committedDraft.resolvedDate,
      )
      shell.actions.setCommittedValue(nextDraft)
      if (isValidDate(emitted)) {
        const aligned = startOfMonthInTimeZone(emitted, latest.timeZone)
        if (aligned !== undefined) {
          latest.setMonth(aligned)
        }
      }
      if (changed) {
        latest.onValueChange?.(emitted)
        shell.actions.announceValue(nextDraft)
      }
    },
    [shell.actions],
  )

  const setAmbiguousOccurrence = useCallback(
    (occurrence: AmbiguousOccurrence) => {
      const latest = latestRef.current
      if (latest.disabled || latest.readOnly) {
        return
      }
      const nextDraft = applyDateTimeAmbiguousOccurrence(
        latest.displayDraft,
        occurrence,
        { timeZone: latest.timeZone },
      )
      if (nextDraft === null) {
        return
      }
      columnGoalRef.current = null
      shell.actions.discardPendingInputs()
      recordIntentFromDraft(nextDraft)
      commit.actions.select(nextDraft, { close: false })
      shell.actions.announceValue(nextDraft)
    },
    [commit.actions, recordIntentFromDraft, shell.actions],
  )

  const now = useCallback(() => {
    const latest = latestRef.current
    if (latest.disabled || latest.readOnly) {
      return
    }
    const nowInstant = readCurrentDateInstant(latest.getNow)
    const wall = getWallDateTimeParts(nowInstant, latest.timeZone)
    if (wall === undefined) {
      return
    }
    const todayYmd: WallDateParts = Object.freeze({
      year: wall.year,
      month: wall.month,
      day: wall.day,
    })
    const { grid: todayGrid, dayFullyDisabled } = buildDateTimeDayGrid({
      ymd: todayYmd,
      timeZone: latest.timeZone,
      granularity: latest.granularity,
      hourStep: latest.hourStep,
      minuteStep: latest.minuteStep,
      secondStep: latest.secondStep,
      minTime: latest.minTime,
      maxTime: latest.maxTime,
      minDateTime: latest.minDateTime,
      maxDateTime: latest.maxDateTime,
      isTimeDisabled: latest.isTimeDisabled,
      disabledDates: latest.effectiveDisabledDates,
    })
    if (dayFullyDisabled) {
      return
    }
    const truncated = truncateTimeParts(
      { hour: wall.hour, minute: wall.minute, second: wall.second },
      latest.granularity,
    )
    const snapped = nearestEnabledTime(todayGrid, truncated)
    if (snapped === null) {
      return
    }
    const resolved = resolveWallDateTime(
      {
        year: todayYmd.year,
        month: todayYmd.month,
        day: todayYmd.day,
        hour: snapped.hour,
        minute: snapped.minute,
        second: snapped.second,
        millisecond: 0,
      },
      { timeZone: latest.timeZone, disambiguation: latest.dstDisambiguation },
    )
    if (resolved.epochMs === undefined) {
      return
    }
    const emitted = createEmittedDate(resolved.epochMs, latest.timeZone)
    if (
      !isDateTimeWithinBounds(emitted, {
        minDateTime: latest.minDateTime,
        maxDateTime: latest.maxDateTime,
      })
    ) {
      return
    }
    const nextDraft: DateTimeDraft = Object.freeze({
      ymd: todayYmd,
      wallTime: Object.freeze(snapped),
      occurrencePreference: null,
      resolvedDate: emitted,
    })
    columnGoalRef.current = null
    shell.actions.discardPendingInputs()
    recordIntentFromDraft(nextDraft)
    const aligned = startOfMonthInTimeZone(emitted, latest.timeZone)
    if (aligned !== undefined) {
      latest.setMonth(aligned)
    }
    const changed = !areDateTimeDraftsEqual(nextDraft, latest.displayDraft)
    commit.actions.select(nextDraft, { close: false })
    if (changed) {
      shell.actions.announceValue(nextDraft)
    }
  }, [commit.actions, recordIntentFromDraft, shell.actions])

  const clear = useCallback(() => {
    const latest = latestRef.current
    if (latest.disabled || latest.readOnly) {
      return
    }
    columnGoalRef.current = null
    latest.setIntentMemory(null)
    const willClear = latest.canClear
    commit.actions.clear()
    if (willClear) {
      shell.actions.announceValue(EMPTY_DATETIME_DRAFT)
    }
  }, [commit.actions, shell.actions])

  const reset = useCallback(() => {
    const latest = latestRef.current
    if (latest.disabled || latest.readOnly) {
      return
    }
    columnGoalRef.current = null
    latest.setIntentMemory(null)
    const willReset = latest.canReset
    const target = latest.resetDraft
    commit.actions.reset()
    const targetMonth =
      startOfMonthInTimeZone(target.resolvedDate, latest.timeZone) ??
      startOfMonthInTimeZone(latest.defaultMonth, latest.timeZone) ??
      startOfMonthInTimeZone(latest.resolvedToday, latest.timeZone)
    if (targetMonth !== undefined) {
      latest.setMonth(targetMonth)
    }
    if (willReset) {
      shell.actions.announceValue(target)
    }
  }, [commit.actions, shell.actions])

  const commitAction = useCallback((): boolean => {
    const latest = latestRef.current
    if (latest.disabled || latest.readOnly) {
      return false
    }
    const nextDraft = latest.displayDraft
    const wasDirty = latest.isDirty
    const committedOk = commit.actions.commit()
    if (committedOk && wasDirty) {
      columnGoalRef.current = null
      shell.actions.announceValue(nextDraft)
    }
    return committedOk
  }, [commit.actions, shell.actions])

  const discard = useCallback(() => {
    columnGoalRef.current = null
    latestRef.current.setIntentMemory(null)
    commit.actions.discard()
  }, [commit.actions])

  const cancel = useCallback(() => {
    columnGoalRef.current = null
    latestRef.current.setIntentMemory(null)
    commit.actions.cancel()
  }, [commit.actions])

  const setOpen = useCallback((nextOpen: boolean) => {
    latestRef.current.setOpenImperative(nextOpen)
  }, [])

  const announceValue = useCallback(
    (nextDate: Date | undefined) => {
      const nextDraft = isValidDate(nextDate)
        ? createDateTimeDraftFromDate(nextDate, latestRef.current.timeZone)
        : EMPTY_DATETIME_DRAFT
      shell.actions.announceValue(nextDraft)
    },
    [shell.actions],
  )

  const formController = usePickerFormField<DateTimeDraft>({
    form,
    isControlled,
    defaultValue: defaultValueDraft,
    emptyValue: EMPTY_DATETIME_DRAFT,
    fallbackElementRef: focusTargetRef,
    resetCommittedValue: shell.actions.setCommittedValue,
    discardPendingInputs: shell.actions.discardPendingInputs,
    onFormReset: ({ isControlled: controlled, initialDefaultValue }) => {
      const latest = latestRef.current
      columnGoalRef.current = null
      latest.setIntentMemory(null)
      if (controlled) {
        commit.actions.discard()
        syncProxyDomValue(
          formatDateTimeFormValue(
            latest.committedDraft.resolvedDate,
            latest.formValueFormat,
            latest.timeZone,
          ),
        )
        return
      }
      syncProxyDomValue(
        formatDateTimeFormValue(
          initialDefaultValue.resolvedDate,
          latest.formValueFormat,
          latest.timeZone,
        ),
      )
      const baselineMonth =
        startOfMonthInTimeZone(
          initialDefaultValue.resolvedDate,
          latest.timeZone,
        ) ??
        startOfMonthInTimeZone(latest.defaultMonth, latest.timeZone) ??
        startOfMonthInTimeZone(latest.resolvedToday, latest.timeZone)
      if (baselineMonth !== undefined) {
        latest.setMonth(baselineMonth)
      }
    },
  })

  const mergedProxyRef = useMergedRefs(proxyInputRef, inputRef)

  const formattedCommittedFormValue = formatDateTimeFormValue(
    committedDraft.resolvedDate,
    formValueFormat,
    timeZone,
  )

  const configValue = useMemo<DateTimePickerConfigContextValue>(
    () => ({
      id,
      granularity,
      hourCycle,
      intlHourCycle,
      periodPosition,
      locale,
      localeCode,
      timeZone,
      today,
      resolvedToday,
      labels,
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
      dayGrid,
      isTimeNonexistent,
      surface: shell.state.surface,
      edge: shell.state.edge,
      disabled,
      readOnly,
      required,
      ariaLabel,
      ariaLabelledBy,
      ariaDescribedBy,
      ariaInvalid,
      closeOnSelect,
      formValueFormat,
      format,
      formatTime,
      formatSegment,
      getNow,
      onInvalidInput,
      scrollBodyAdapter,
      triggerAdapter,
      componentName,
      hasLiveRegion: shell.meta.hasLiveRegion,
    }),
    [
      ariaDescribedBy,
      ariaInvalid,
      ariaLabel,
      ariaLabelledBy,
      closeOnSelect,
      componentName,
      dayGrid,
      defaultTime,
      disabled,
      dstDisambiguation,
      effectiveDisabledDates,
      formValueFormat,
      format,
      formatSegment,
      formatTime,
      getNow,
      granularity,
      hourCycle,
      hourStep,
      id,
      intlHourCycle,
      isTimeDisabled,
      isTimeNonexistent,
      labels,
      locale,
      localeCode,
      maxDateTime,
      maxTime,
      minDateTime,
      minTime,
      minuteStep,
      onInvalidInput,
      periodPosition,
      readOnly,
      required,
      resolvedToday,
      scrollBodyAdapter,
      secondStep,
      shell.meta.hasLiveRegion,
      shell.state.edge,
      shell.state.surface,
      timeZone,
      today,
      triggerAdapter,
    ],
  )

  const actionsValue = useMemo<DateTimePickerActionsContextValue>(
    () => ({
      selectDate,
      selectTime,
      select,
      selectPreset,
      setValue,
      setAmbiguousOccurrence,
      setMonth,
      now,
      clear,
      reset,
      commit: commitAction,
      discard,
      cancel,
      setOpen,
      requestClose: shell.actions.requestClose,
      announceValue,
      announceText: shell.actions.announceText,
      getColumnGoal,
      setColumnGoal,
      resetColumnGoal,
      registerPendingInput: shell.actions.registerPendingInput,
      flushPendingInputs: shell.actions.flushPendingInputs,
      discardPendingInputs: shell.actions.discardPendingInputs,
      registerFocusTarget,
      registerVisibleTimeInput,
      registerCalendarDisabled,
      registerApplyButton,
      isDateTimeAllowed,
    }),
    [
      announceValue,
      cancel,
      clear,
      commitAction,
      discard,
      getColumnGoal,
      isDateTimeAllowed,
      now,
      registerApplyButton,
      registerCalendarDisabled,
      registerFocusTarget,
      registerVisibleTimeInput,
      reset,
      resetColumnGoal,
      select,
      selectDate,
      selectPreset,
      selectTime,
      setAmbiguousOccurrence,
      setColumnGoal,
      setMonth,
      setOpen,
      setValue,
      shell.actions.announceText,
      shell.actions.discardPendingInputs,
      shell.actions.flushPendingInputs,
      shell.actions.registerPendingInput,
      shell.actions.requestClose,
    ],
  )

  const committedValue = useMemo<DateTimePickerCommittedContextValue>(
    () => ({
      committedValue: committedDraft.resolvedDate,
      committedDraft,
      open: shell.state.open,
      month,
    }),
    [committedDraft, month, shell.state.open],
  )

  const displayValue = useMemo<DateTimePickerDisplayContextValue>(
    () => ({
      displayValue: displayDraft.resolvedDate,
      displayDraft,
      isPartial,
      partialSelection,
      dst: dstState,
      isDirty: commit.state.isDirty,
      isEmpty: commit.state.isEmpty,
      mode: commit.state.mode,
      canCommit: commit.state.canCommit,
      canClear: commit.state.canClear,
      canReset: commit.state.canReset,
    }),
    [
      commit.state.canClear,
      commit.state.canCommit,
      commit.state.canReset,
      commit.state.isDirty,
      commit.state.isEmpty,
      commit.state.mode,
      displayDraft,
      dstState,
      isPartial,
      partialSelection,
    ],
  )

  // Bridge Spec 1's five TimePicker* contexts so all four Time Views
  // (`TimeColumns`, `TimeColumn`, `TimeSlots`, `TimeSlot`, `TimeList`, `TimeInput`)
  // operate directly over DateTimePickerBase's per-day TimeGrid & wall-intent draft.
  const committedDisplayTimeParts = useMemo<TimeParts | null>(() => {
    if (isValidDate(committedDraft.resolvedDate)) {
      const parts = getWallDateTimeParts(committedDraft.resolvedDate, timeZone)
      if (parts !== undefined) {
        return { hour: parts.hour, minute: parts.minute, second: parts.second }
      }
    }
    return committedDraft.wallTime
  }, [committedDraft.resolvedDate, committedDraft.wallTime, timeZone])

  const activeDisplayTimeParts = useMemo<TimeParts | null>(() => {
    if (isValidDate(displayDraft.resolvedDate)) {
      const parts = getWallDateTimeParts(displayDraft.resolvedDate, timeZone)
      if (parts !== undefined) {
        return { hour: parts.hour, minute: parts.minute, second: parts.second }
      }
    }
    return displayDraft.wallTime
  }, [displayDraft.resolvedDate, displayDraft.wallTime, timeZone])

  const timeConfigValue = useMemo<TimePickerConfigContextValue>(
    () => ({
      id,
      granularity,
      hourCycle,
      intlHourCycle,
      periodPosition,
      locale: localeCode,
      localeCode,
      labels,
      grid: dayGrid,
      firstEnabled,
      surface: shell.state.surface,
      edge: shell.state.edge,
      disabled,
      readOnly,
      required,
      ariaInvalid,
      closeOnSelect,
      format: formatTime,
      formatSegment,
      getNow: undefined,
      onInvalidInput,
      scrollBodyAdapter,
      triggerAdapter,
      componentName,
      hasLiveRegion: shell.meta.hasLiveRegion,
      isTimeNonexistent,
      dataSlotPrefix: "date-time-picker-time",
    }),
    [
      ariaInvalid,
      closeOnSelect,
      componentName,
      dayGrid,
      disabled,
      firstEnabled,
      formatSegment,
      formatTime,
      granularity,
      hourCycle,
      id,
      intlHourCycle,
      isTimeNonexistent,
      labels,
      localeCode,
      onInvalidInput,
      periodPosition,
      readOnly,
      required,
      scrollBodyAdapter,
      shell.meta.hasLiveRegion,
      shell.state.edge,
      shell.state.surface,
      triggerAdapter,
    ],
  )

  const bridgedTimeSelect = useCallback(
    (next: TimeValue, options?: TimePickerSelectOptions) => {
      selectTime(next, options)
    },
    [selectTime],
  )

  const bridgedTimeRegisterFocusTarget = useCallback(
    (
      role: "external-input" | "trigger" | "panel",
      element: HTMLElement | null,
    ) => {
      if (role === "external-input") {
        return NOOP
      }
      return registerFocusTarget(role, element)
    },
    [registerFocusTarget],
  )

  const timeActionsValue = useMemo<TimePickerActionsContextValue>(
    () => ({
      select: bridgedTimeSelect,
      setValue: (next) => selectTime(next, { close: false }),
      commitExternalValue: (next) => selectTime(next, { close: false }),
      now,
      clear,
      reset,
      commit: commitAction,
      discard,
      cancel,
      setOpen,
      requestClose: shell.actions.requestClose,
      announceValue: NOOP,
      announceText: shell.actions.announceText,
      getColumnGoal,
      setColumnGoal,
      resetColumnGoal,
      registerPendingInput: shell.actions.registerPendingInput,
      flushPendingInputs: shell.actions.flushPendingInputs,
      discardPendingInputs: shell.actions.discardPendingInputs,
      registerFocusTarget: bridgedTimeRegisterFocusTarget,
      syncProxyDomValue,
    }),
    [
      bridgedTimeRegisterFocusTarget,
      bridgedTimeSelect,
      cancel,
      clear,
      commitAction,
      discard,
      getColumnGoal,
      now,
      reset,
      resetColumnGoal,
      selectTime,
      setColumnGoal,
      setOpen,
      shell.actions.announceText,
      shell.actions.discardPendingInputs,
      shell.actions.flushPendingInputs,
      shell.actions.registerPendingInput,
      shell.actions.requestClose,
      syncProxyDomValue,
    ],
  )

  const timeCommittedValue = useMemo<TimePickerCommittedContextValue>(
    () => ({
      committedValue:
        committedDisplayTimeParts !== null
          ? formatTimeValue(committedDisplayTimeParts, granularity)
          : null,
      committedParts: committedDisplayTimeParts,
      open: shell.state.open,
    }),
    [committedDisplayTimeParts, granularity, shell.state.open],
  )

  const timeDisplayValue = useMemo<TimePickerDisplayContextValue>(
    () => ({
      displayValue:
        activeDisplayTimeParts !== null
          ? formatTimeValue(activeDisplayTimeParts, granularity)
          : null,
      displayParts: activeDisplayTimeParts,
      isDirty: commit.state.isDirty,
      isEmpty: commit.state.isEmpty,
      mode: commit.state.mode,
      canCommit: commit.state.canCommit,
      canClear: commit.state.canClear,
      canReset: commit.state.canReset,
    }),
    [
      activeDisplayTimeParts,
      commit.state.canClear,
      commit.state.canCommit,
      commit.state.canReset,
      commit.state.isDirty,
      commit.state.isEmpty,
      commit.state.mode,
      granularity,
    ],
  )

  return (
    <DateTimePickerConfigContext value={configValue}>
      <DateTimePickerActionsContext value={actionsValue}>
        <DateTimePickerCommittedContext value={committedValue}>
          <DateTimePickerDisplayContext value={displayValue}>
            <DateTimePickerContainerContext value="external">
              <TimePickerConfigContext value={timeConfigValue}>
                <TimePickerActionsContext value={timeActionsValue}>
                  <TimePickerCommittedContext value={timeCommittedValue}>
                    <TimePickerDisplayContext value={timeDisplayValue}>
                      <TimePickerContainerContext value="external">
                        {children}
                        <PickerFormField
                          controller={formController}
                          name={name}
                          form={form}
                          value={formattedCommittedFormValue}
                          disabled={disabled}
                          readOnly={readOnly}
                          required={required}
                          inputRef={mergedProxyRef}
                          focusTargetRef={focusTargetRef}
                          dataSlot="date-time-picker-field"
                        />
                      </TimePickerContainerContext>
                    </TimePickerDisplayContext>
                  </TimePickerCommittedContext>
                </TimePickerActionsContext>
              </TimePickerConfigContext>
            </DateTimePickerContainerContext>
          </DateTimePickerDisplayContext>
        </DateTimePickerCommittedContext>
      </DateTimePickerActionsContext>
    </DateTimePickerConfigContext>
  )
}
