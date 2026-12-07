"use client"

import {
  useCallback,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"
import type { Matcher } from "react-day-picker"

import {
  DateTimePickerActionsContext,
  DateTimePickerCommittedContext,
  DateTimePickerConfigContext,
  DateTimePickerContainerContext,
  DateTimePickerDisplayContext,
  DateTimePickerPartialContext,
  DateTimePickerSelectedDayContext,
  type DateTimePickerActionsContextValue,
  type DateTimePickerBaseInnerProps,
  type DateTimePickerBooleanStore,
  type DateTimePickerCommittedContextValue,
  type DateTimePickerConfigContextValue,
  type DateTimePickerDisplayContextValue,
  type DateTimePickerSelectOptions,
  type IntentMemory,
} from "@/components/ui/date-time-picker-base-content"
import {
  EMPTY_DATETIME_DRAFT,
  applyDateTimeAmbiguousOccurrence,
  applyDateTimeDaySelect,
  applyDateTimeTimeEdit,
  areDateTimeDraftsEqual,
  areMatchersStructurallyEqual,
  buildDateTimeDayGrid,
  computeDateTimeDstState,
  createDateTimeDraftFromDate,
  createEmittedDate,
  formatDateTimeFormValue,
  isDateTimeAllowedForConfig,
  isDateTimeDraftPartial,
  readCurrentDateInstant,
  resolveDateTimeNowCandidate,
  toPublicSelectionDraft,
  type AmbiguousOccurrence,
  type DateTimeDraft,
} from "@/components/ui/date-time-picker-base-core"
import {
  PickerFormField,
  PickerShellFamilyProvider,
  canDelegatePartialValidity,
  usePickerFormField,
  usePickerShell,
  type PickerContainerKind,
  type PickerShellFamilyConfig,
} from "@/components/ui/picker-shell"
import { areDatesEqual } from "@/components/ui/selection-commit"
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
  type TimePickerResolveTypedWallTimeFn,
  type TimePickerSelectOptions,
} from "@/components/ui/time-picker-base"
import { startOfMonthInTimeZone } from "@/lib/calendar-date-helpers"
import {
  getWallDateTimeParts,
  isValidDate,
  resolveWallDateTime,
  type WallDateParts,
} from "@shadcn-extended/time/dst"
import { useIsomorphicLayoutEffect } from "@/lib/react-utils"
import { NOOP } from "@/lib/runtime-primitives"
import {
  formatTimeValue,
  type TimeParts,
  type TimeValue,
} from "@shadcn-extended/time/format"
import {
  firstEnabledTime,
  isTimeInWindow,
  type ColumnGoal,
} from "@shadcn-extended/time/grid"

export type { DateTimePickerBaseInnerProps, IntentMemory }

interface MutableBooleanStore extends DateTimePickerBooleanStore {
  readonly set: (next: boolean) => void
}

function createBooleanStore(): MutableBooleanStore {
  let current = false
  const listeners = new Set<() => void>()
  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getSnapshot() {
      return current
    },
    getServerSnapshot() {
      return false
    },
    set(next) {
      if (current === next) {
        return
      }
      current = next
      for (const listener of listeners) {
        listener()
      }
    },
  }
}

export function DateTimePickerBaseInner({
  staticConfig,
  getNow,
  onInvalidInput,
  month,
  defaultMonth,
  setMonth,
  isControlled,
  defaultValueDraft,
  onValueChange,
  valueChangeVetoedRef,
  name,
  form,
  inputRef,
  onDaySelect,
  onApplyCountChange,
  setOpenImperative,
  setIntentMemory,
  bindFlushOnOpen,
  bindResetColumnGoal,
  children,
}: DateTimePickerBaseInnerProps) {
  const {
    id,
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
    localeCode,
    labels,
    disabled,
    readOnly,
    required,
    ariaInvalid,
    closeOnSelect,
    formValueFormat,
    formatTime,
    formatSegment,
    scrollBodyAdapter,
    triggerAdapter,
    componentName,
  } = staticConfig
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
  const inlineHostRef = useRef<HTMLElement | null>(null)
  const refreshFormTargetRef = useRef<() => void>(NOOP)
  const invalidFocusTargetRef = useRef<HTMLElement | null>(null)

  const visibleTimeInputsRef = useRef<
    Map<HTMLInputElement, PickerContainerKind>
  >(new Map())
  const openRef = useRef(shell.state.open)
  const liveDisplayDraftRef = useRef<DateTimeDraft>(commit.state.value)
  const liveCommittedValueRef = useRef<Date | undefined>(
    commit.state.committedValue.resolvedDate,
  )
  const setValueSeqRef = useRef(0)
  const [validityOwnershipStore] = useState(createBooleanStore)
  const [hasTriggerStore] = useState(createBooleanStore)
  const [nowDisabledStore] = useState(createBooleanStore)

  const calendarDisabledMapRef = useRef<Map<string, Matcher | Matcher[]>>(
    new Map(),
  )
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
    inlineHostRef.current = targets.trigger ?? targets.panel

    let activeFocusableVisibleInput: HTMLInputElement | null = null
    for (const [el, container] of visibleTimeInputsRef.current) {
      if (
        el.isConnected &&
        !el.disabled &&
        (container === "inline" ||
          (container === "overlay" && openRef.current)) &&
        el.closest("[hidden], [inert]") === null
      ) {
        activeFocusableVisibleInput = el
        break
      }
    }
    invalidFocusTargetRef.current =
      activeFocusableVisibleInput ?? targets.trigger ?? targets.panel
    refreshFormTargetRef.current()
  }, [])

  const registerFocusTarget = useCallback(
    (role: "trigger" | "panel", element: HTMLElement | null) => {
      if (element === null) {
        return NOOP
      }
      focusTargetsRef.current[role] = element
      if (role === "trigger") {
        hasTriggerStore.set(true)
      }
      syncResolvedFocusTarget()
      return () => {
        if (focusTargetsRef.current[role] === element) {
          focusTargetsRef.current[role] = null
          if (role === "trigger") {
            hasTriggerStore.set(false)
          }
          syncResolvedFocusTarget()
        }
      }
    },
    [hasTriggerStore, syncResolvedFocusTarget],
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

  const displayYmdYear = displayDraft.ymd?.year
  const displayYmdMonth = displayDraft.ymd?.month
  const displayYmdDay = displayDraft.ymd?.day
  const stableDisplayYmd = useMemo<WallDateParts | null>(
    () =>
      displayYmdYear !== undefined &&
      displayYmdMonth !== undefined &&
      displayYmdDay !== undefined
        ? Object.freeze({
            year: displayYmdYear,
            month: displayYmdMonth,
            day: displayYmdDay,
          })
        : null,
    [displayYmdDay, displayYmdMonth, displayYmdYear],
  )

  const { grid: dayGrid, isTimeNonexistent } = useMemo(
    () =>
      buildDateTimeDayGrid({
        ymd: stableDisplayYmd,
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
      stableDisplayYmd,
      timeZone,
    ],
  )

  const firstEnabled = useMemo(() => firstEnabledTime(dayGrid), [dayGrid])

  const isPartial = isDateTimeDraftPartial(displayDraft)
  const isFormPartial = isPartial && commit.state.mode === "immediate"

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
    dayGrid,
    isTimeNonexistent,
    getNow,
    onInvalidInput,
    onValueChange,
    onDaySelect,
    isControlled,
    isPartial,
    isFormPartial,
    open: shell.state.open,
    incompleteDateTimeError: labels.incompleteDateTimeError,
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
    openRef.current = shell.state.open
    liveDisplayDraftRef.current = displayDraft
    liveCommittedValueRef.current = committedDraft.resolvedDate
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
    latest.dayGrid = dayGrid
    latest.isTimeNonexistent = isTimeNonexistent
    latest.getNow = getNow
    latest.onInvalidInput = onInvalidInput
    latest.onValueChange = onValueChange
    latest.onDaySelect = onDaySelect
    latest.isControlled = isControlled
    latest.isPartial = isPartial
    latest.isFormPartial = isFormPartial
    latest.open = shell.state.open
    latest.incompleteDateTimeError = labels.incompleteDateTimeError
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

  // W2 partial-validity form ownership (Coding Standards §8, ADR-0014 §6):
  // Delegate to a visible TimeInput ONLY when connected, active, not hidden/inert,
  // and `canDelegatePartialValidity(visibleInput, proxy)` holds. Update both the
  // proxy `setCustomValidity` and the narrow external store imperatively so
  // mounting inputs or proxies never triggers root React state cascades.
  const syncValidityOwnership = useCallback(() => {
    syncResolvedFocusTarget()
    const proxy = proxyInputRef.current
    const latest = latestRef.current
    let canDelegate = false
    for (const [el, container] of visibleTimeInputsRef.current) {
      if (
        (container === "inline" ||
          (container === "overlay" && openRef.current)) &&
        el.closest("[hidden], [inert]") === null &&
        canDelegatePartialValidity(el, proxy)
      ) {
        canDelegate = true
        break
      }
    }
    validityOwnershipStore.set(canDelegate)
    if (proxy !== null) {
      proxy.setCustomValidity(
        latest.isFormPartial && !canDelegate
          ? latest.incompleteDateTimeError
          : "",
      )
    }
  }, [syncResolvedFocusTarget, validityOwnershipStore])

  useIsomorphicLayoutEffect(() => {
    syncValidityOwnership()
  }, [
    disabled,
    form,
    isFormPartial,
    labels.incompleteDateTimeError,
    readOnly,
    shell.state.open,
    syncValidityOwnership,
  ])

  const handleProxyInputRef = useCallback(
    (node: HTMLInputElement | null) => {
      if (proxyInputRef.current !== node) {
        proxyInputRef.current = node
        syncValidityOwnership()
      }
    },
    [syncValidityOwnership],
  )

  const registerVisibleTimeInput = useCallback(
    (element: HTMLInputElement | null, container: PickerContainerKind) => {
      if (element === null) {
        return NOOP
      }
      const map = visibleTimeInputsRef.current
      map.set(element, container)
      syncValidityOwnership()
      return () => {
        if (map.delete(element)) {
          syncValidityOwnership()
        }
      }
    },
    [syncValidityOwnership],
  )

  const recordIntentFromDraft = useCallback((nextDraft: DateTimeDraft) => {
    const latest = latestRef.current
    if (!latest.isControlled) {
      return
    }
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
      valueChangeVetoedRef.current = false
      commit.actions.select(nextDraft, { close: false })
      if (valueChangeVetoedRef.current) {
        return
      }
      recordIntentFromDraft(nextDraft)
      if (isValidDate(nextDraft.resolvedDate)) {
        shell.actions.announceValue(nextDraft)
      }
      if (nextDraft.ymd !== null) {
        latest.onDaySelect?.(nextDraft.ymd)
      }
    },
    [
      commit.actions,
      recordIntentFromDraft,
      shell.actions,
      valueChangeVetoedRef,
    ],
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
        minDateTime: latest.minDateTime,
        maxDateTime: latest.maxDateTime,
      })
      if (nextDraft === latest.displayDraft) {
        return
      }
      const isComplete = isValidDate(nextDraft.resolvedDate)
      const shouldClose =
        options?.close === true &&
        isComplete &&
        options.container !== "inline" &&
        latest.closeOnSelect
      const changed = !areDateTimeDraftsEqual(nextDraft, latest.displayDraft)
      valueChangeVetoedRef.current = false
      commit.actions.select(nextDraft, { close: shouldClose })
      if (valueChangeVetoedRef.current) {
        return
      }
      liveDisplayDraftRef.current = nextDraft
      recordIntentFromDraft(nextDraft)
      if (changed && isComplete && options?.suppressAnnouncement !== true) {
        shell.actions.announceValue(nextDraft)
      }
    },
    [
      commit.actions,
      recordIntentFromDraft,
      shell.actions,
      valueChangeVetoedRef,
    ],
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
      const changed = !areDateTimeDraftsEqual(nextDraft, latest.displayDraft)
      valueChangeVetoedRef.current = false
      commit.actions.select(nextDraft, { close: options?.close ?? false })
      if (valueChangeVetoedRef.current) {
        return
      }
      latest.setIntentMemory(null)
      if (isValidDate(nextDraft.resolvedDate)) {
        const aligned = startOfMonthInTimeZone(
          nextDraft.resolvedDate,
          latest.timeZone,
        )
        if (aligned !== undefined) {
          latest.setMonth(aligned)
        }
      }
      if (changed && options?.suppressAnnouncement !== true) {
        shell.actions.announceValue(nextDraft)
      }
    },
    [commit.actions, shell.actions, valueChangeVetoedRef],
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
      const shouldClose =
        options?.container !== "inline" && latest.closeOnSelect
      const changed = !areDateTimeDraftsEqual(nextDraft, latest.displayDraft)
      valueChangeVetoedRef.current = false
      commit.actions.select(nextDraft, { close: shouldClose })
      if (valueChangeVetoedRef.current) {
        return
      }
      latest.setIntentMemory(null)
      if (isValidDate(nextDraft.resolvedDate)) {
        const aligned = startOfMonthInTimeZone(
          nextDraft.resolvedDate,
          latest.timeZone,
        )
        if (aligned !== undefined) {
          latest.setMonth(aligned)
        }
      }
      if (changed) {
        shell.actions.announceValue(nextDraft)
      }
    },
    [commit.actions, isDateTimeAllowed, shell.actions, valueChangeVetoedRef],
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
        const changed = !areDatesEqual(undefined, liveCommittedValueRef.current)
        if (changed) {
          const seq = ++setValueSeqRef.current
          const vetoResult = latest.onValueChange?.(undefined)
          if (vetoResult === false || setValueSeqRef.current !== seq) {
            return
          }
        }
        columnGoalRef.current = null
        latest.setIntentMemory(null)
        shell.actions.setCommittedValue(EMPTY_DATETIME_DRAFT)
        if (!latest.isControlled) {
          liveCommittedValueRef.current = undefined
        }
        if (changed) {
          shell.actions.announceValue(EMPTY_DATETIME_DRAFT)
        }
        return
      }
      if (!isValidDate(next)) {
        return
      }
      const nextDraft = createDateTimeDraftFromDate(next, latest.timeZone)
      const emitted = nextDraft.resolvedDate
      const changed = !areDatesEqual(emitted, liveCommittedValueRef.current)
      if (changed) {
        const seq = ++setValueSeqRef.current
        const vetoResult = latest.onValueChange?.(emitted)
        if (vetoResult === false || setValueSeqRef.current !== seq) {
          return
        }
      }
      columnGoalRef.current = null
      latest.setIntentMemory(null)
      shell.actions.setCommittedValue(nextDraft)
      if (!latest.isControlled) {
        liveCommittedValueRef.current = emitted
      }
      if (isValidDate(emitted)) {
        const aligned = startOfMonthInTimeZone(emitted, latest.timeZone)
        if (aligned !== undefined) {
          latest.setMonth(aligned)
        }
      }
      if (changed) {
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
        {
          timeZone: latest.timeZone,
          minDateTime: latest.minDateTime,
          maxDateTime: latest.maxDateTime,
        },
      )
      if (nextDraft === null) {
        return
      }
      columnGoalRef.current = null
      shell.actions.discardPendingInputs()
      valueChangeVetoedRef.current = false
      commit.actions.select(nextDraft, { close: false })
      if (valueChangeVetoedRef.current) {
        return
      }
      liveDisplayDraftRef.current = nextDraft
      recordIntentFromDraft(nextDraft)
      shell.actions.announceValue(nextDraft)
    },
    [
      commit.actions,
      recordIntentFromDraft,
      shell.actions,
      valueChangeVetoedRef,
    ],
  )

  const now = useCallback(() => {
    const latest = latestRef.current
    if (latest.disabled || latest.readOnly) {
      return
    }
    const nowInstant = readCurrentDateInstant(latest.getNow)
    const nextDraft = resolveDateTimeNowCandidate(nowInstant, {
      timeZone: latest.timeZone,
      granularity: latest.granularity,
      disambiguation: latest.dstDisambiguation,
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
    if (nextDraft === null || !isValidDate(nextDraft.resolvedDate)) {
      return
    }
    columnGoalRef.current = null
    shell.actions.discardPendingInputs()
    const changed = !areDateTimeDraftsEqual(nextDraft, latest.displayDraft)
    valueChangeVetoedRef.current = false
    commit.actions.select(nextDraft, { close: false })
    if (valueChangeVetoedRef.current) {
      return
    }
    recordIntentFromDraft(nextDraft)
    const aligned = startOfMonthInTimeZone(
      nextDraft.resolvedDate,
      latest.timeZone,
    )
    if (aligned !== undefined) {
      latest.setMonth(aligned)
    }
    if (changed) {
      shell.actions.announceValue(nextDraft)
    }
  }, [
    commit.actions,
    recordIntentFromDraft,
    shell.actions,
    valueChangeVetoedRef,
  ])

  const clear = useCallback(() => {
    const latest = latestRef.current
    if (latest.disabled || latest.readOnly) {
      return
    }
    columnGoalRef.current = null
    const willClear = latest.canClear
    valueChangeVetoedRef.current = false
    commit.actions.clear()
    if (valueChangeVetoedRef.current) {
      return
    }
    latest.setIntentMemory(null)
    if (willClear) {
      shell.actions.announceValue(EMPTY_DATETIME_DRAFT)
    }
  }, [commit.actions, shell.actions, valueChangeVetoedRef])

  const reset = useCallback(() => {
    const latest = latestRef.current
    if (latest.disabled || latest.readOnly) {
      return
    }
    columnGoalRef.current = null
    const willReset = latest.canReset
    const target = latest.resetDraft
    valueChangeVetoedRef.current = false
    commit.actions.reset()
    if (valueChangeVetoedRef.current) {
      return
    }
    latest.setIntentMemory(null)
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
  }, [commit.actions, shell.actions, valueChangeVetoedRef])

  const commitAction = useCallback((): boolean => {
    const latest = latestRef.current
    if (latest.disabled || latest.readOnly) {
      return false
    }
    return commit.actions.commit((committedDraft) => {
      columnGoalRef.current = null
      shell.actions.announceValue(committedDraft)
    })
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
    fallbackElementRef: inlineHostRef,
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

  useIsomorphicLayoutEffect(() => {
    refreshFormTargetRef.current = formController.refreshFormTarget
  }, [formController.refreshFormTarget])

  const formattedCommittedFormValue = formatDateTimeFormValue(
    committedDraft.resolvedDate,
    formValueFormat,
    timeZone,
  )

  const hasGetNow = getNow !== undefined
  const stableGetNow = useMemo<(() => Date) | undefined>(
    () =>
      hasGetNow
        ? () => readCurrentDateInstant(latestRef.current.getNow)
        : undefined,
    [hasGetNow],
  )

  const hasOnInvalidInput = onInvalidInput !== undefined
  const stableOnInvalidInput = useMemo<((rawText: string) => void) | undefined>(
    () =>
      hasOnInvalidInput
        ? (rawText: string) => {
            latestRef.current.onInvalidInput?.(rawText)
          }
        : undefined,
    [hasOnInvalidInput],
  )

  const configValue = useMemo<DateTimePickerConfigContextValue>(
    () => ({
      ...staticConfig,
      disabledDates: effectiveDisabledDates,
      rootDisabledDates,
      surface: shell.state.surface,
      edge: shell.state.edge,
      getNow: stableGetNow,
      onInvalidInput: stableOnInvalidInput,
      hasLiveRegion: shell.meta.hasLiveRegion,
      validityOwnershipStore,
      hasTriggerStore,
    }),
    [
      effectiveDisabledDates,
      hasTriggerStore,
      rootDisabledDates,
      shell.meta.hasLiveRegion,
      shell.state.edge,
      shell.state.surface,
      stableGetNow,
      stableOnInvalidInput,
      staticConfig,
      validityOwnershipStore,
    ],
  )

  const hasNowConstraints =
    minDateTime !== undefined ||
    maxDateTime !== undefined ||
    effectiveDisabledDates !== undefined ||
    minTime !== undefined ||
    maxTime !== undefined ||
    isTimeDisabled !== undefined

  useIsomorphicLayoutEffect(() => {
    if (!hasNowConstraints) {
      nowDisabledStore.set(false)
      return
    }
    // Re-evaluate whenever open transitions or constraints change; keep SSR
    // and the initial hydration pass free of clock/getNow invocations so inline
    // `DateTimePickerNow` hydrates without disabled-attribute mismatch.
    void shell.state.open
    const nowInstant = readCurrentDateInstant(stableGetNow)
    nowDisabledStore.set(
      resolveDateTimeNowCandidate(nowInstant, {
        timeZone,
        granularity,
        disambiguation: dstDisambiguation,
        hourStep,
        minuteStep,
        secondStep,
        minTime,
        maxTime,
        minDateTime,
        maxDateTime,
        isTimeDisabled,
        disabledDates: effectiveDisabledDates,
      }) === null,
    )
  }, [
    dstDisambiguation,
    effectiveDisabledDates,
    granularity,
    hasNowConstraints,
    hourStep,
    isTimeDisabled,
    maxDateTime,
    maxTime,
    minDateTime,
    minTime,
    minuteStep,
    nowDisabledStore,
    secondStep,
    shell.state.open,
    stableGetNow,
    timeZone,
  ])

  const nowDisabled = useSyncExternalStore(
    nowDisabledStore.subscribe,
    nowDisabledStore.getSnapshot,
    nowDisabledStore.getServerSnapshot,
  )

  const familyConfig = useMemo<PickerShellFamilyConfig>(
    () => ({
      slotPrefix: "date-time-picker",
      partAttrName: "data-date-time-picker-part",
      disabled,
      readOnly,
      nowDisabled,
      ariaInvalid,
      labels,
      onApply: commitAction,
      onClear: clear,
      onReset: reset,
      onCancel: cancel,
      onNow: now,
      registerApplyButton,
      registerFocusTarget,
      triggerAdapter,
    }),
    [
      ariaInvalid,
      cancel,
      clear,
      commitAction,
      disabled,
      labels,
      now,
      nowDisabled,
      readOnly,
      registerApplyButton,
      registerFocusTarget,
      reset,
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
      setCalendarDisabled,
      unregisterCalendarDisabled,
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
      registerFocusTarget,
      registerVisibleTimeInput,
      reset,
      resetColumnGoal,
      select,
      selectDate,
      selectPreset,
      selectTime,
      setAmbiguousOccurrence,
      setCalendarDisabled,
      setColumnGoal,
      setMonth,
      setOpen,
      setValue,
      shell.actions.announceText,
      shell.actions.discardPendingInputs,
      shell.actions.flushPendingInputs,
      shell.actions.registerPendingInput,
      shell.actions.requestClose,
      unregisterCalendarDisabled,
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

  const resolveTypedWallTime = useCallback<TimePickerResolveTypedWallTimeFn>(
    (candidate) => {
      const latest = latestRef.current
      if (latest.disabled || latest.readOnly) {
        return null
      }
      const ymd = latest.displayDraft.ymd
      if (
        ymd === null ||
        latest.isTimeNonexistent === undefined ||
        !latest.isTimeNonexistent(candidate) ||
        !isTimeInWindow(latest.dayGrid, candidate)
      ) {
        return null
      }
      const resolved = resolveWallDateTime(
        {
          year: ymd.year,
          month: ymd.month,
          day: ymd.day,
          hour: candidate.hour,
          minute: candidate.minute,
          second: candidate.second,
          millisecond: 0,
        },
        { timeZone: latest.timeZone, disambiguation: latest.dstDisambiguation },
      )
      if (resolved.status === "nonexistent" && resolved.rejected) {
        const rejectedDraft = applyDateTimeTimeEdit(
          latest.displayDraft,
          candidate,
          {
            timeZone: latest.timeZone,
            granularity: latest.granularity,
            disambiguation: latest.dstDisambiguation,
          },
        )
        columnGoalRef.current = null
        recordIntentFromDraft(rejectedDraft)
        commit.actions.select(rejectedDraft, { close: false })
        return "reject"
      }
      if (resolved.epochMs === undefined) {
        return "reject"
      }
      const emitted = createEmittedDate(resolved.epochMs, latest.timeZone)
      return isDateTimeAllowed(emitted) ? candidate : "reject"
    },
    [commit.actions, isDateTimeAllowed, recordIntentFromDraft],
  )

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
      onInvalidInput: stableOnInvalidInput,
      onResolveTypedWallTime: resolveTypedWallTime,
      scrollBodyAdapter,
      triggerAdapter,
      componentName,
      hasLiveRegion: shell.meta.hasLiveRegion,
      isTimeNonexistent,
      dataSlotPrefix: "date-time-picker-time",
      incomplete: isPartial,
      inputValidityMessage: isFormPartial
        ? labels.incompleteDateTimeError
        : undefined,
      form,
      canOwnInputValidity: false,
    }),
    [
      ariaInvalid,
      closeOnSelect,
      componentName,
      dayGrid,
      disabled,
      firstEnabled,
      form,
      formatSegment,
      formatTime,
      granularity,
      hourCycle,
      id,
      intlHourCycle,
      isFormPartial,
      isPartial,
      isTimeNonexistent,
      labels,
      localeCode,
      periodPosition,
      readOnly,
      required,
      resolveTypedWallTime,
      scrollBodyAdapter,
      shell.meta.hasLiveRegion,
      shell.state.edge,
      shell.state.surface,
      stableOnInvalidInput,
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

  const bridgedTimeOnConfirm = useCallback((): boolean => {
    return !isValidDate(liveDisplayDraftRef.current.resolvedDate)
  }, [])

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
      onConfirm: bridgedTimeOnConfirm,
    }),
    [
      bridgedTimeOnConfirm,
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
    <PickerShellFamilyProvider family={familyConfig}>
      <DateTimePickerConfigContext value={configValue}>
        <DateTimePickerActionsContext value={actionsValue}>
          <DateTimePickerCommittedContext value={committedValue}>
            <DateTimePickerPartialContext value={isPartial}>
              <DateTimePickerSelectedDayContext value={stableDisplayYmd}>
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
                                proxyRef={handleProxyInputRef}
                                inputRef={inputRef}
                                hasPartialValidityNeed={isFormPartial}
                                focusTargetRef={invalidFocusTargetRef}
                                onInvalid={syncResolvedFocusTarget}
                                onFocus={syncResolvedFocusTarget}
                                dataSlot="date-time-picker-field"
                              />
                            </TimePickerContainerContext>
                          </TimePickerDisplayContext>
                        </TimePickerCommittedContext>
                      </TimePickerActionsContext>
                    </TimePickerConfigContext>
                  </DateTimePickerContainerContext>
                </DateTimePickerDisplayContext>
              </DateTimePickerSelectedDayContext>
            </DateTimePickerPartialContext>
          </DateTimePickerCommittedContext>
        </DateTimePickerActionsContext>
      </DateTimePickerConfigContext>
    </PickerShellFamilyProvider>
  )
}
