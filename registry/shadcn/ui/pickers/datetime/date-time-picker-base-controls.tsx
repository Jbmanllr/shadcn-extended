"use client"

import { useCallback, useMemo, useRef, useState } from "react"

import {
  DateTimePickerActionsContext,
  DateTimePickerCommittedContext,
  DateTimePickerConfigContext,
  DateTimePickerContainerContext,
  DateTimePickerDisplayContext,
  DateTimePickerPartialContext,
  DateTimePickerSelectedDayContext,
  DateTimePickerTimeBridgeProvider,
  type DateTimePickerActionsContextValue,
  type DateTimePickerBaseInnerProps,
  type DateTimePickerBooleanStore,
  type DateTimePickerCommittedContextValue,
  type DateTimePickerConfigContextValue,
  type DateTimePickerDisplayContextValue,
  type DateTimePickerOwnerIdStore,
  type DateTimePickerSelectOptions,
  type IntentMemory,
} from "@/components/ui/date-time-picker-base-content"
import {
  EMPTY_DATETIME_DRAFT,
  areDateTimeDraftsEqual,
  createDateTimeDraftFromDate,
  createEmittedDate,
  formatDateTimeFormValue,
  isDateTimeDraftPartial,
  readCurrentDateInstant,
  reprojectResolvedDateTimeDraft,
  toPublicSelectionDraft,
  type AmbiguousOccurrence,
  type DateTimeDraft,
} from "@/components/ui/date-time-picker-base-core"
import {
  applyDateTimeAmbiguousOccurrence,
  applyDateTimeDaySelect,
  applyDateTimeTimeEdit,
  buildDateTimeDayGrid,
  computeDateTimeDstState,
  computeNextNowBoundaryMs,
  isDateTimeAllowedForConfig,
  resolveDateTimeNowCandidate,
} from "@/components/ui/date-time-picker-base-transitions"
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
import type {
  TimePickerResolveTypedWallTimeFn,
  TimePickerSelectOptions,
} from "@/components/ui/time-picker-base"
import { startOfMonthInTimeZone } from "@/lib/calendar-date-helpers"
import {
  isValidDate,
  resolveWallDateTime,
  type WallDateParts,
} from "@systheme/time/dst"
import { useIsomorphicLayoutEffect } from "@/lib/react-utils"
import { NOOP } from "@/lib/runtime-primitives"
import type { TimeValue } from "@systheme/time/format"
import {
  firstEnabledTime,
  isTimeInWindow,
  type ColumnGoal,
} from "@systheme/time/grid"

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

interface MutableOwnerIdStore extends DateTimePickerOwnerIdStore {
  readonly set: (next: string | null) => void
}

function createOwnerIdStore(): MutableOwnerIdStore {
  let current: string | null = null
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
      return null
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

function resolveActiveElementFromSet(
  set: ReadonlySet<HTMLElement>,
): HTMLElement | null {
  let fallback: HTMLElement | null = null
  for (const el of set) {
    if (el.isConnected) {
      return el
    }
    if (fallback === null) {
      fallback = el
    }
  }
  return fallback
}

export function DateTimePickerBaseInner({
  staticConfig,
  rootDisabledDates,
  setCalendarDisabled,
  unregisterCalendarDisabled,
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
  overlayDraftsRef,
  children,
}: DateTimePickerBaseInnerProps) {
  const {
    resolvedToday,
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
    disabledDates: effectiveDisabledDates,
    labels,
    disabled,
    readOnly,
    required,
    ariaInvalid,
    closeOnSelect,
    formValueFormat,
    triggerAdapter,
  } = staticConfig
  const shell = usePickerShell<DateTimeDraft>()
  const { commit } = shell

  const columnGoalRef = useRef<ColumnGoal | null>(null)
  const proxyInputRef = useRef<HTMLInputElement | null>(null)
  const mountedFocusTargetsRef = useRef<{
    readonly trigger: Set<HTMLElement>
    readonly panel: Set<HTMLElement>
  }>({
    trigger: new Set(),
    panel: new Set(),
  })
  const inlineHostRef = useRef<HTMLElement | null>(null)
  const refreshFormTargetRef = useRef<() => void>(NOOP)
  const invalidFocusTargetRef = useRef<HTMLElement | null>(null)

  const visibleTimeInputsRef = useRef<
    Map<
      string,
      {
        readonly element: HTMLInputElement
        readonly container: PickerContainerKind
      }
    >
  >(new Map())
  const openRef = useRef(shell.state.open)
  const liveDisplayDraftRef = useRef<DateTimeDraft>(commit.state.value)
  const liveCommittedValueRef = useRef<Date | undefined>(
    commit.state.committedValue.resolvedDate,
  )
  const setValueSeqRef = useRef(0)
  const [validityOwnershipStore] = useState(createOwnerIdStore)
  const [hasTriggerStore] = useState(createBooleanStore)
  const [nowDisabledStore] = useState(createBooleanStore)
  const nowConsumerCountRef = useRef(0)
  const [hasNowConsumer, setHasNowConsumer] = useState(false)

  const applyButtonCountRef = useRef(0)

  const registerApplyButton = useCallback(() => {
    applyButtonCountRef.current += 1
    onApplyCountChange?.(applyButtonCountRef.current)
    return () => {
      applyButtonCountRef.current = Math.max(0, applyButtonCountRef.current - 1)
      onApplyCountChange?.(applyButtonCountRef.current)
    }
  }, [onApplyCountChange])

  const registerNowConsumer = useCallback(() => {
    nowConsumerCountRef.current += 1
    if (nowConsumerCountRef.current === 1) {
      setHasNowConsumer(true)
    }
    return () => {
      nowConsumerCountRef.current = Math.max(0, nowConsumerCountRef.current - 1)
      if (nowConsumerCountRef.current === 0) {
        setHasNowConsumer(false)
      }
    }
  }, [])

  const syncResolvedFocusTarget = useCallback(() => {
    const activeTrigger = resolveActiveElementFromSet(
      mountedFocusTargetsRef.current.trigger,
    )
    const activePanel = resolveActiveElementFromSet(
      mountedFocusTargetsRef.current.panel,
    )
    inlineHostRef.current = activeTrigger ?? activePanel

    let activeFocusableVisibleInput: HTMLInputElement | null = null
    for (const {
      element: el,
      container,
    } of visibleTimeInputsRef.current.values()) {
      if (
        el.isConnected &&
        !el.disabled &&
        (container === "inline" ||
          (container === "overlay" && openRef.current)) &&
        el.closest("[hidden], [inert], [data-hidden]") === null
      ) {
        activeFocusableVisibleInput = el
        break
      }
    }
    invalidFocusTargetRef.current =
      activeFocusableVisibleInput ?? activeTrigger ?? activePanel
    refreshFormTargetRef.current()
  }, [])

  const registerFocusTarget = useCallback(
    (role: "trigger" | "panel", element: HTMLElement | null) => {
      if (element === null) {
        return NOOP
      }
      const set = mountedFocusTargetsRef.current[role]
      set.add(element)
      if (role === "trigger") {
        hasTriggerStore.set(true)
      }
      syncResolvedFocusTarget()
      return () => {
        if (set.delete(element)) {
          if (role === "trigger") {
            hasTriggerStore.set(set.size > 0)
          }
          syncResolvedFocusTarget()
        }
      }
    },
    [hasTriggerStore, syncResolvedFocusTarget],
  )

  const getOverlayDraftText = useCallback(
    (key: string) => overlayDraftsRef.current.get(key) ?? null,
    [overlayDraftsRef],
  )

  const setOverlayDraftText = useCallback(
    (key: string, text: string | null) => {
      if (text === null) {
        overlayDraftsRef.current.delete(key)
      } else {
        overlayDraftsRef.current.set(key, text)
      }
    },
    [overlayDraftsRef],
  )

  const discardPendingInputs = useCallback(() => {
    overlayDraftsRef.current.clear()
    shell.actions.discardPendingInputs()
  }, [overlayDraftsRef, shell.actions])

  const resetColumnGoal = useCallback(() => {
    columnGoalRef.current = null
    overlayDraftsRef.current.clear()
  }, [overlayDraftsRef])

  const getColumnGoal = useCallback(() => columnGoalRef.current, [])

  const setColumnGoal = useCallback((goal: ColumnGoal | null) => {
    columnGoalRef.current = goal
  }, [])

  const syncProxyDomValue = useCallback((canonical: string) => {
    if (proxyInputRef.current !== null) {
      proxyInputRef.current.value = canonical
    }
  }, [])

  const rawDisplayDraft = commit.state.value
  const rawCommittedDraft = commit.state.committedValue
  const committedDraft = useMemo(
    () => reprojectResolvedDateTimeDraft(rawCommittedDraft, timeZone),
    [rawCommittedDraft, timeZone],
  )
  const displayDraft = useMemo(
    () =>
      rawDisplayDraft === rawCommittedDraft
        ? committedDraft
        : reprojectResolvedDateTimeDraft(rawDisplayDraft, timeZone),
    [committedDraft, rawCommittedDraft, rawDisplayDraft, timeZone],
  )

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
    let ownerId: string | null = null
    for (const [
      id,
      { element: el, container },
    ] of visibleTimeInputsRef.current) {
      if (
        (container === "inline" ||
          (container === "overlay" && openRef.current)) &&
        el.closest("[hidden], [inert], [data-hidden]") === null &&
        canDelegatePartialValidity(el, proxy)
      ) {
        ownerId = id
        break
      }
    }
    validityOwnershipStore.set(ownerId)
    if (proxy !== null) {
      proxy.setCustomValidity(
        latest.isFormPartial && ownerId === null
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

  useIsomorphicLayoutEffect(() => {
    if (
      !isControlled &&
      committedDraft !== rawCommittedDraft &&
      !commit.state.isDirty &&
      !isPartial &&
      overlayDraftsRef.current.size === 0
    ) {
      shell.actions.setCommittedValue(committedDraft)
    } else if (
      commit.state.mode === "staged" &&
      commit.state.isDirty &&
      displayDraft !== rawDisplayDraft
    ) {
      commit.actions.select(displayDraft, { close: false })
    }
  }, [
    commit.actions,
    commit.state.isDirty,
    commit.state.mode,
    committedDraft,
    displayDraft,
    isControlled,
    isPartial,
    overlayDraftsRef,
    rawCommittedDraft,
    rawDisplayDraft,
    shell.actions,
  ])

  const registerVisibleTimeInput = useCallback(
    (
      id: string,
      element: HTMLInputElement | null,
      container: PickerContainerKind,
    ) => {
      if (element === null) {
        return NOOP
      }
      const map = visibleTimeInputsRef.current
      map.set(id, { element, container })
      syncValidityOwnership()
      return () => {
        const current = map.get(id)
        if (current !== undefined && current.element === element) {
          map.delete(id)
          syncValidityOwnership()
        }
      }
    },
    [syncValidityOwnership],
  )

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
      valueChangeVetoedRef.current = false
      commit.actions.select(nextDraft, { close: false })
      if (valueChangeVetoedRef.current) {
        return
      }
      columnGoalRef.current = null
      discardPendingInputs()
      if (isValidDate(nextDraft.resolvedDate)) {
        shell.actions.announceValue(nextDraft)
      }
      if (nextDraft.ymd !== null) {
        latest.onDaySelect?.(nextDraft.ymd)
      }
    },
    [commit.actions, discardPendingInputs, shell.actions, valueChangeVetoedRef],
  )

  const selectTime = useCallback(
    (
      nextTime: TimeValue,
      options?: TimePickerSelectOptions & {
        readonly container?: PickerContainerKind | undefined
      },
    ): boolean => {
      const latest = latestRef.current
      if (latest.disabled || latest.readOnly) {
        return false
      }
      const nextDraft = applyDateTimeTimeEdit(latest.displayDraft, nextTime, {
        timeZone: latest.timeZone,
        granularity: latest.granularity,
        disambiguation: latest.dstDisambiguation,
        minDateTime: latest.minDateTime,
        maxDateTime: latest.maxDateTime,
      })
      if (nextDraft === latest.displayDraft) {
        if (nextTime === null) {
          if (options?.preserveColumnGoal !== true) {
            columnGoalRef.current = null
          }
          if (options?.preservePendingInputs !== true) {
            discardPendingInputs()
          }
          return true
        }
        return false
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
        return false
      }
      if (options?.preserveColumnGoal !== true) {
        columnGoalRef.current = null
      }
      if (options?.preservePendingInputs !== true) {
        discardPendingInputs()
      }
      liveDisplayDraftRef.current = nextDraft
      if (changed && isComplete && options?.suppressAnnouncement !== true) {
        shell.actions.announceValue(nextDraft)
      }
      return true
    },
    [commit.actions, discardPendingInputs, shell.actions, valueChangeVetoedRef],
  )

  const select = useCallback(
    (next: Date | undefined, options?: DateTimePickerSelectOptions) => {
      const latest = latestRef.current
      if (latest.disabled || latest.readOnly) {
        return
      }
      if (next === undefined) {
        if (latest.required) {
          return
        }
      } else if (!isValidDate(next) || !isDateTimeAllowed(next)) {
        return
      }
      const nextDraft = isValidDate(next)
        ? createDateTimeDraftFromDate(next, latest.timeZone)
        : EMPTY_DATETIME_DRAFT
      const changed = !areDateTimeDraftsEqual(nextDraft, latest.displayDraft)
      valueChangeVetoedRef.current = false
      commit.actions.select(nextDraft, { close: options?.close ?? false })
      if (valueChangeVetoedRef.current) {
        return
      }
      if (options?.preserveColumnGoal !== true) {
        columnGoalRef.current = null
      }
      discardPendingInputs()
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
    [
      commit.actions,
      discardPendingInputs,
      isDateTimeAllowed,
      shell.actions,
      valueChangeVetoedRef,
    ],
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
      const nextDraft = createDateTimeDraftFromDate(next, latest.timeZone)
      const shouldClose =
        options?.container !== "inline" && latest.closeOnSelect
      const changed = !areDateTimeDraftsEqual(nextDraft, latest.displayDraft)
      valueChangeVetoedRef.current = false
      commit.actions.select(nextDraft, { close: shouldClose })
      if (valueChangeVetoedRef.current) {
        return
      }
      columnGoalRef.current = null
      discardPendingInputs()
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
    [
      commit.actions,
      discardPendingInputs,
      isDateTimeAllowed,
      shell.actions,
      valueChangeVetoedRef,
    ],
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
        overlayDraftsRef.current.clear()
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
      if (!isValidDate(next) || !isDateTimeAllowed(next)) {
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
      overlayDraftsRef.current.clear()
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
    [isDateTimeAllowed, overlayDraftsRef, shell.actions],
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
      valueChangeVetoedRef.current = false
      commit.actions.select(nextDraft, { close: false })
      if (valueChangeVetoedRef.current) {
        return
      }
      columnGoalRef.current = null
      discardPendingInputs()
      liveDisplayDraftRef.current = nextDraft
      shell.actions.announceValue(nextDraft)
    },
    [commit.actions, discardPendingInputs, shell.actions, valueChangeVetoedRef],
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
    const changed = !areDateTimeDraftsEqual(nextDraft, latest.displayDraft)
    valueChangeVetoedRef.current = false
    commit.actions.select(nextDraft, { close: false })
    if (valueChangeVetoedRef.current) {
      return
    }
    columnGoalRef.current = null
    discardPendingInputs()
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
    discardPendingInputs,
    shell.actions,
    valueChangeVetoedRef,
  ])

  const clear = useCallback(() => {
    const latest = latestRef.current
    if (latest.disabled || latest.readOnly) {
      return
    }
    const willClear = latest.canClear
    valueChangeVetoedRef.current = false
    commit.actions.clear()
    if (valueChangeVetoedRef.current) {
      return
    }
    columnGoalRef.current = null
    overlayDraftsRef.current.clear()
    if (willClear) {
      shell.actions.announceValue(EMPTY_DATETIME_DRAFT)
    }
  }, [commit.actions, overlayDraftsRef, shell.actions, valueChangeVetoedRef])

  const reset = useCallback(() => {
    const latest = latestRef.current
    if (latest.disabled || latest.readOnly) {
      return
    }
    const willReset = latest.canReset
    const target = latest.resetDraft
    valueChangeVetoedRef.current = false
    commit.actions.reset()
    if (valueChangeVetoedRef.current) {
      return
    }
    columnGoalRef.current = null
    overlayDraftsRef.current.clear()
    if (!willReset) {
      return
    }
    const targetMonth =
      startOfMonthInTimeZone(target.resolvedDate, latest.timeZone) ??
      startOfMonthInTimeZone(latest.defaultMonth, latest.timeZone) ??
      startOfMonthInTimeZone(latest.resolvedToday, latest.timeZone)
    if (targetMonth !== undefined) {
      latest.setMonth(targetMonth)
    }
    shell.actions.announceValue(target)
  }, [commit.actions, overlayDraftsRef, shell.actions, valueChangeVetoedRef])

  const commitAction = useCallback((): boolean => {
    const latest = latestRef.current
    if (latest.disabled || latest.readOnly) {
      return false
    }
    const committed = commit.actions.commit((committedDraft) => {
      columnGoalRef.current = null
      overlayDraftsRef.current.clear()
      shell.actions.announceValue(committedDraft)
    })
    if (committed) {
      overlayDraftsRef.current.clear()
    }
    return committed
  }, [commit.actions, overlayDraftsRef, shell.actions])

  const discard = useCallback(() => {
    columnGoalRef.current = null
    overlayDraftsRef.current.clear()
    commit.actions.discard()
  }, [commit.actions, overlayDraftsRef])

  const cancel = useCallback(() => {
    columnGoalRef.current = null
    overlayDraftsRef.current.clear()
    commit.actions.cancel()
  }, [commit.actions, overlayDraftsRef])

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
    discardPendingInputs,
    onFormReset: ({ isControlled: controlled, initialDefaultValue }) => {
      const latest = latestRef.current
      columnGoalRef.current = null
      overlayDraftsRef.current.clear()
      if (controlled) {
        commit.actions.discard()
        syncProxyDomValue(
          formatDateTimeFormValue(
            latest.committedDraft.resolvedDate,
            latest.formValueFormat,
            latest.timeZone,
          ),
        )
        const controlledBaselineMonth =
          startOfMonthInTimeZone(
            latest.committedDraft.resolvedDate,
            latest.timeZone,
          ) ??
          startOfMonthInTimeZone(latest.defaultMonth, latest.timeZone) ??
          startOfMonthInTimeZone(latest.resolvedToday, latest.timeZone)
        if (controlledBaselineMonth !== undefined) {
          latest.setMonth(controlledBaselineMonth)
        }
        return
      }
      latest.setIntentMemory(null)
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
      nowDisabledStore,
    }),
    [
      effectiveDisabledDates,
      hasTriggerStore,
      nowDisabledStore,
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
    if (!hasNowConstraints || !hasNowConsumer) {
      nowDisabledStore.set(false)
      return
    }
    if (disabled || readOnly) {
      return
    }
    // Re-evaluate whenever a Now button is actively mounted and open transitions,
    // constraints change, focus/visibility returns, or the clock crosses the next
    // validity boundary; keep SSR and closed pickers free of idle timers/listeners.
    void shell.state.open
    const MAX_TIMEOUT_MS = 2_147_483_647
    let active = true
    let timerId: ReturnType<typeof setTimeout> | null = null

    const nowOptions = {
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
    }

    const clearTimer = () => {
      if (timerId !== null) {
        clearTimeout(timerId)
        timerId = null
      }
    }

    const scheduleNextTick = (nowInstant: Date) => {
      const nextBoundaryMs = computeNextNowBoundaryMs(nowInstant, nowOptions)
      if (nextBoundaryMs === null) {
        return
      }
      const prevMs = nowInstant.getTime()
      const delayMs = Math.max(
        1,
        Math.min(MAX_TIMEOUT_MS, nextBoundaryMs - prevMs),
      )
      timerId = setTimeout(() => {
        timerId = null
        if (!active) {
          return
        }
        const currentInstant = readCurrentDateInstant(stableGetNow)
        nowDisabledStore.set(
          resolveDateTimeNowCandidate(currentInstant, nowOptions) === null,
        )
        if (currentInstant.getTime() > prevMs) {
          scheduleNextTick(currentInstant)
        }
      }, delayMs)
    }

    const evaluateAndSchedule = () => {
      clearTimer()
      if (!active) {
        return
      }
      const nowInstant = readCurrentDateInstant(stableGetNow)
      nowDisabledStore.set(
        resolveDateTimeNowCandidate(nowInstant, nowOptions) === null,
      )
      scheduleNextTick(nowInstant)
    }

    const handleVisibilityChange = () => {
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "visible"
      ) {
        evaluateAndSchedule()
      }
    }

    const handleFocus = () => {
      evaluateAndSchedule()
    }

    evaluateAndSchedule()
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
  }, [
    disabled,
    dstDisambiguation,
    effectiveDisabledDates,
    granularity,
    hasNowConstraints,
    hasNowConsumer,
    hourStep,
    isTimeDisabled,
    maxDateTime,
    maxTime,
    minDateTime,
    minTime,
    minuteStep,
    nowDisabledStore,
    readOnly,
    secondStep,
    shell.state.open,
    stableGetNow,
    timeZone,
  ])

  const familyConfig = useMemo<PickerShellFamilyConfig>(
    () => ({
      slotPrefix: "date-time-picker",
      partAttrName: "data-date-time-picker-part",
      disabled,
      readOnly,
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
      discardPendingInputs,
      registerFocusTarget,
      registerVisibleTimeInput,
      syncValidityOwnership,
      setCalendarDisabled,
      unregisterCalendarDisabled,
      registerApplyButton,
      registerNowConsumer,
      isDateTimeAllowed,
    }),
    [
      announceValue,
      cancel,
      clear,
      commitAction,
      discard,
      discardPendingInputs,
      getColumnGoal,
      isDateTimeAllowed,
      now,
      registerApplyButton,
      registerFocusTarget,
      registerNowConsumer,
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
      shell.actions.flushPendingInputs,
      shell.actions.registerPendingInput,
      shell.actions.requestClose,
      syncValidityOwnership,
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
        commit.actions.select(rejectedDraft, { close: false })
        return "reject"
      }
      if (resolved.epochMs === undefined) {
        return "reject"
      }
      const emitted = createEmittedDate(resolved.epochMs, latest.timeZone)
      return isDateTimeAllowed(emitted) ? candidate : "reject"
    },
    [commit.actions, isDateTimeAllowed],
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
                    <DateTimePickerTimeBridgeProvider
                      dayGrid={dayGrid}
                      firstEnabled={firstEnabled}
                      isTimeNonexistent={isTimeNonexistent}
                      isFormPartial={isFormPartial}
                      form={form}
                      resolveTypedWallTime={resolveTypedWallTime}
                      syncProxyDomValue={syncProxyDomValue}
                      liveDisplayDraftRef={liveDisplayDraftRef}
                      getOverlayDraftText={getOverlayDraftText}
                      setOverlayDraftText={setOverlayDraftText}
                    >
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
                    </DateTimePickerTimeBridgeProvider>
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
