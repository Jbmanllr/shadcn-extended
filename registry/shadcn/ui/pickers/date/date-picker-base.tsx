"use client"

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type AriaAttributes,
  type ComponentProps,
  type ComponentType,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import type { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import type { DateRange, Locale } from "react-day-picker"

import {
  DatePickerBaseActionsContext,
  DatePickerBaseContext,
  DatePickerBaseMetaContext,
  DatePickerCalendarContext,
  DatePickerSelectionValueContext,
  DatePickerSurfaceContext,
  createCivilTodayStore,
  createTriggerFocusRegistry,
  isMalformedDatePickerValue,
  isOrderedDateRange,
  resolveWallYearMonthDate,
  subscribeCivilDayRefresh,
  toWallYearMonth,
  type AnyDatePickerBaseActions,
  type AnyDatePickerBaseContextValue,
  type AnyDatePickerBaseMeta,
  type AriaInvalidProp,
  type DatePickerBaseActions,
  type DatePickerBaseContextValue,
  type DatePickerBaseMeta,
  type DatePickerBaseState,
  type DatePickerCalendarContextValue,
  type WallYearMonth,
} from "@/components/ui/date-picker-base-core"
import {
  PickerFormField,
  PickerShell,
  PickerShellFamilyProvider,
  isAriaInvalidActive,
  makeSyntheticOpenDetails,
  usePickerFormField,
  usePickerShell,
  type PickerShellActionsHandle,
  type PickerShellFamilyConfig,
  type PickerShellFinalFocus,
  type PickerShellOverlayRenderProps,
  type PickerShellTriggerProps,
} from "@/components/ui/picker-shell"
import {
  useSelectionCommitContext,
  type SelectionCommitInput,
  type SelectionCommitMode,
  type SelectionCommitOpenChangeDetails,
  type SelectionCommitSelectOptions,
  type SelectionCommitSurfaceKind,
  type StagedDismissPolicy,
} from "@/components/ui/selection-commit"
import {
  getTodayInTimeZone,
  startOfMonthInTimeZone,
} from "@/lib/calendar-date-helpers"
import {
  formatDateFormValue,
  isPresetResolver,
  resolveNumberOfMonths,
  type DatePickerFormValueFormat,
  type DatePickerMode,
  type DatePickerModeValueMap,
  type DatePickerSurface,
} from "@/lib/date-picker-helpers"
import { isValidDate, normalizeTimeZone } from "@systheme/time/dst"
import { useIsomorphicLayoutEffect } from "@/lib/react-utils"
import {
  NOOP,
  subscribeNoop,
  warnDevOnce,
  type EdgeDirection,
} from "@/lib/runtime-primitives"

export {
  compareCivilDates,
  computeMsUntilNextCivilMidnight,
  createCivilTodayStore,
  createTriggerFocusRegistry,
  isOrderedDateRange,
  subscribeCivilDayRefresh,
  useDatePickerBase,
  useDatePickerBaseActions,
  useDatePickerBaseHook,
  useDatePickerBaseMeta,
  useDatePickerSelectionValue,
  type AnyDatePickerBaseContextValue,
  type CivilDayVisibilityDocument,
  type CivilTodayStore,
  type DatePickerBaseActions,
  type DatePickerBaseContextValue,
  type DatePickerBaseMeta,
  type DatePickerBaseState,
  type DatePickerFormValueFormat,
  type DatePickerHookBaseActions,
  type DatePickerHookBaseMeta,
  type DatePickerHookBaseState,
  type DatePickerLocale,
  type TriggerFocusRegistry,
  type UseDatePickerBaseResult,
} from "@/components/ui/date-picker-base-core"
export {
  DatePickerApplyBase,
  DatePickerCalendarAdapter,
  DatePickerCancelBase,
  DatePickerClearBase,
  DatePickerCloseBase,
  DatePickerContentBase,
  DatePickerDescriptionBase,
  DatePickerFooterBase,
  DatePickerHeaderBase,
  DatePickerPresetBase,
  DatePickerPresetsBase,
  DatePickerResetBase,
  DatePickerTitleBase,
  DatePickerTriggerBase,
  DatePickerValueBase,
  type DatePickerActionBaseProps,
  type DatePickerCalendarAdapterProps,
  type DatePickerCalendarSelectionProps,
  type DatePickerCloseBaseProps,
  type DatePickerContentBaseProps,
  type DatePickerDescriptionBaseProps,
  type DatePickerFooterBaseProps,
  type DatePickerHeaderBaseProps,
  type DatePickerModePresetBaseProps,
  type DatePickerPresetBaseProps,
  type DatePickerPresetsBaseProps,
  type DatePickerTitleBaseProps,
  type DatePickerTriggerBaseProps,
  type DatePickerValueBaseProps,
  type DatePickerValueSharedProps,
} from "@/components/ui/date-picker-base-parts"

const INCOMPLETE_DATE_RANGE_ERROR = "Select both a start and end date."
const warnedDateRangeMisuse = new Set<string>()

interface DatePickerShellBridge<TValue> {
  announceValue: (nextValue: TValue) => void
  committedValue: TValue
}

interface DatePickerBridgeStaticConfig<TMode extends DatePickerMode> {
  readonly id: string | undefined
  readonly mode: TMode
  readonly emptyValue: DatePickerModeValueMap[TMode]
  readonly required: boolean
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly ariaLabel: AriaAttributes["aria-label"]
  readonly ariaLabelledBy: AriaAttributes["aria-labelledby"]
  readonly ariaDescribedBy: AriaAttributes["aria-describedby"]
  readonly ariaInvalidProp: AriaInvalidProp
  readonly locale: Partial<Locale> | string | undefined
  readonly timeZone: string | undefined
  readonly today: Date | undefined
  readonly resolvedToday: Date
  readonly defaultNumberOfMonths:
    number | Readonly<Record<DatePickerSurface, number>>
  readonly scrollBodyAdapter: ComponentType<ComponentProps<"div">> | undefined
  readonly triggerAdapter: ComponentType<PickerShellTriggerProps> | undefined
  readonly isEqual: (
    a: DatePickerModeValueMap[TMode],
    b: DatePickerModeValueMap[TMode],
  ) => boolean
  readonly isDraftValid:
    ((value: DatePickerModeValueMap[TMode]) => boolean) | undefined
  readonly resolvePresetMonth: (
    value: DatePickerModeValueMap[TMode],
    context: {
      readonly numberOfMonths: number
      readonly today: Date
      readonly timeZone?: string | undefined
    },
  ) => Date | undefined
}

interface DatePickerBaseBridgeProps<TMode extends DatePickerMode> {
  readonly staticConfig: DatePickerBridgeStaticConfig<TMode>
  readonly isControlled: boolean
  readonly defaultValue: DatePickerModeValueMap[TMode] | undefined
  readonly form: string | undefined
  readonly formValueFormat: DatePickerFormValueFormat
  readonly name: string | undefined
  readonly inputRef: Ref<HTMLInputElement> | undefined
  readonly startName: string | undefined
  readonly endName: string | undefined
  readonly startInputRef: Ref<HTMLInputElement> | undefined
  readonly endInputRef: Ref<HTMLInputElement> | undefined
  readonly onValueChange:
    ((value: DatePickerModeValueMap[TMode]) => boolean | void) | undefined
  readonly month: Date
  readonly onMonthChange: (nextMonth: Date, sourceTimeZone?: string) => void
  readonly onResetUncontrolledMonth: (
    nextValue: DatePickerModeValueMap[TMode],
  ) => void
  readonly numberOfMonthsRef: RefObject<number | undefined>
  readonly onRequestOpen: () => void
  readonly onRefreshUnpinnedToday: () => void
  readonly shellBridgeRef: RefObject<
    DatePickerShellBridge<DatePickerModeValueMap[TMode]>
  >
  readonly valueChangeVetoedRef: RefObject<boolean>
  readonly children?: ReactNode | undefined
}

function DatePickerBaseBridge<TMode extends DatePickerMode>({
  staticConfig,
  isControlled,
  defaultValue,
  form,
  formValueFormat,
  name,
  inputRef,
  startName,
  endName,
  startInputRef,
  endInputRef,
  onValueChange,
  month,
  onMonthChange,
  onResetUncontrolledMonth,
  numberOfMonthsRef,
  onRequestOpen,
  onRefreshUnpinnedToday,
  shellBridgeRef,
  valueChangeVetoedRef,
  children,
}: DatePickerBaseBridgeProps<TMode>) {
  type TValue = DatePickerModeValueMap[TMode]
  const {
    id,
    mode,
    emptyValue,
    required,
    disabled,
    readOnly,
    ariaLabel,
    ariaLabelledBy,
    ariaDescribedBy,
    ariaInvalidProp,
    locale,
    timeZone,
    today,
    resolvedToday,
    defaultNumberOfMonths,
    scrollBodyAdapter,
    triggerAdapter,
    isEqual,
    isDraftValid,
    resolvePresetMonth,
  } = staticConfig

  const shell = usePickerShell<TValue>()
  const commit = useSelectionCommitContext<TValue>()
  const surface: DatePickerSurface =
    shell.state.surface === "drawer" || shell.state.surface === "sheet"
      ? shell.state.surface
      : "popover"
  const edge = shell.state.edge

  const startProxyRef = useRef<HTMLInputElement | null>(null)
  const endProxyRef = useRef<HTMLInputElement | null>(null)
  const refreshFormTargetRef = useRef<() => void>(NOOP)
  const [triggerRegistry] = useState(createTriggerFocusRegistry)
  const { focusTargetRef } = triggerRegistry

  const registerTriggerElement = useCallback(
    (node: HTMLElement | null) => {
      if (node === null) {
        return NOOP
      }
      const cleanup = triggerRegistry.register(node)
      refreshFormTargetRef.current()
      let active = true
      return () => {
        if (!active) {
          return
        }
        active = false
        cleanup()
        refreshFormTargetRef.current()
      }
    },
    [triggerRegistry],
  )

  const ariaInvalid = isAriaInvalidActive(ariaInvalidProp)
  const calendarLocale: Partial<Locale> | undefined =
    typeof locale === "object" && locale !== null ? locale : undefined

  const liveCommittedValueRef = useRef<TValue>(commit.state.committedValue)
  const setValueSeqRef = useRef(0)

  const commitSnapshotRef = useRef<{
    isControlled: boolean
    surface: DatePickerSurface
    mode: SelectionCommitMode
    isDirty: boolean
    canCommit: boolean
    canClear: boolean
    canReset: boolean
    committedValue: TValue
    resetValue: TValue
    disabled: boolean
    readOnly: boolean
    onValueChange: ((value: TValue) => boolean | void) | undefined
    onResetUncontrolledMonth: (nextValue: TValue) => void
    onRequestOpen: () => void
  }>({
    isControlled,
    surface,
    mode: commit.state.mode,
    isDirty: commit.state.isDirty,
    canCommit: commit.state.canCommit,
    canClear: commit.state.canClear,
    canReset: commit.state.canReset,
    committedValue: commit.state.committedValue,
    resetValue: commit.state.resetValue,
    disabled,
    readOnly,
    onValueChange,
    onResetUncontrolledMonth,
    onRequestOpen,
  })

  useIsomorphicLayoutEffect(() => {
    liveCommittedValueRef.current = commit.state.committedValue
    const snap = commitSnapshotRef.current
    snap.isControlled = isControlled
    snap.surface = surface
    snap.mode = commit.state.mode
    snap.isDirty = commit.state.isDirty
    snap.canCommit = commit.state.canCommit
    snap.canClear = commit.state.canClear
    snap.canReset = commit.state.canReset
    snap.committedValue = commit.state.committedValue
    snap.resetValue = commit.state.resetValue
    snap.disabled = disabled
    snap.readOnly = readOnly
    snap.onValueChange = onValueChange
    snap.onResetUncontrolledMonth = onResetUncontrolledMonth
    snap.onRequestOpen = onRequestOpen

    const bridge = shellBridgeRef.current
    bridge.announceValue = shell.actions.announceValue
    bridge.committedValue = commit.state.committedValue
  }, [
    commit.state.canClear,
    commit.state.canCommit,
    commit.state.canReset,
    commit.state.committedValue,
    commit.state.isDirty,
    commit.state.mode,
    commit.state.resetValue,
    disabled,
    isControlled,
    onRequestOpen,
    onResetUncontrolledMonth,
    onValueChange,
    readOnly,
    shell.actions.announceValue,
    shellBridgeRef,
    surface,
  ])

  useEffect(() => {
    if (mode === "range" && Boolean(startName) !== Boolean(endName)) {
      warnDevOnce(
        warnedDateRangeMisuse,
        "SysthemeDateRangePicker:partial-form-names",
        "[systheme] SysthemeDateRangePicker received only one of startName/endName. Supply both startName and endName for dual form submission.",
      )
    }
  }, [endName, mode, startName])

  const initialDefaultFormValue: TValue =
    defaultValue !== undefined ? defaultValue : emptyValue

  const formController = usePickerFormField<TValue>({
    form,
    isControlled,
    defaultValue: initialDefaultFormValue,
    emptyValue,
    fallbackElementRef: focusTargetRef,
    resetCommittedValue: shell.actions.setCommittedValue,
    discardPendingInputs: shell.actions.discardPendingInputs,
    onFormReset: ({ isControlled: controlled, initialDefaultValue }) => {
      if (controlled) {
        commit.actions.discard()
        commitSnapshotRef.current.onResetUncontrolledMonth(
          commitSnapshotRef.current.committedValue,
        )
        return
      }
      commitSnapshotRef.current.onResetUncontrolledMonth(initialDefaultValue)
    },
  })

  useIsomorphicLayoutEffect(() => {
    refreshFormTargetRef.current = formController.refreshFormTarget
  }, [formController.refreshFormTarget])

  // Range mode committed-value serialization & Partial Selection validity sync
  const committedRange =
    mode === "range"
      ? (commit.state.committedValue as DateRange | undefined)
      : undefined
  const activeRange =
    mode === "range" ? (commit.state.value as DateRange | undefined) : undefined
  const isCommittedRangeComplete =
    mode === "range" && isOrderedDateRange(committedRange, timeZone)
  const isCommittedRangePartial =
    mode === "range" &&
    committedRange !== undefined &&
    isValidDate(committedRange.from) !== isValidDate(committedRange.to)
  const isActiveRangePartial =
    mode === "range" &&
    activeRange !== undefined &&
    isValidDate(activeRange.from) !== isValidDate(activeRange.to)
  const isImmediateActiveRangePartial =
    isActiveRangePartial && commit.state.mode === "immediate"
  const hasPartialRangeValidity =
    !isCommittedRangeComplete &&
    (isCommittedRangePartial || isImmediateActiveRangePartial)

  useIsomorphicLayoutEffect(() => {
    if (mode !== "range") {
      return
    }
    if (hasPartialRangeValidity) {
      const partialSource = isCommittedRangePartial
        ? committedRange
        : activeRange
      const missingFrom = !isValidDate(partialSource?.from)
      const missingTo = !isValidDate(partialSource?.to)
      startProxyRef.current?.setCustomValidity(
        missingFrom ? INCOMPLETE_DATE_RANGE_ERROR : "",
      )
      endProxyRef.current?.setCustomValidity(
        missingTo ? INCOMPLETE_DATE_RANGE_ERROR : "",
      )
      return
    }
    startProxyRef.current?.setCustomValidity("")
    endProxyRef.current?.setCustomValidity("")
  }, [
    activeRange,
    committedRange,
    hasPartialRangeValidity,
    isCommittedRangePartial,
    mode,
  ])

  const announce = shell.actions.announceValue

  const selectValue = useCallback(
    (nextValue: TValue, options?: SelectionCommitSelectOptions): boolean => {
      const snap = commitSnapshotRef.current
      if (
        snap.disabled ||
        snap.readOnly ||
        isMalformedDatePickerValue(mode, nextValue, timeZone)
      ) {
        return false
      }
      const { mode: currentMode, isDirty, committedValue } = snap
      const nextValid =
        isDraftValid !== undefined ? isDraftValid(nextValue) : true
      const willEmitCommittedChange =
        currentMode === "immediate" &&
        nextValid &&
        !isEqual(nextValue, committedValue)

      valueChangeVetoedRef.current = false
      commit.actions.select(nextValue, options)
      if (valueChangeVetoedRef.current) {
        return false
      }
      if (
        currentMode === "staged" ||
        !nextValid ||
        (isDirty && !willEmitCommittedChange)
      ) {
        announce(nextValue)
      }
      return true
    },
    [
      announce,
      commit.actions,
      isDraftValid,
      isEqual,
      mode,
      timeZone,
      valueChangeVetoedRef,
    ],
  )

  const setValue = useCallback(
    (nextValue: TValue) => {
      const snap = commitSnapshotRef.current
      if (snap.disabled || snap.readOnly) {
        return
      }
      if (isDraftValid !== undefined && !isDraftValid(nextValue)) {
        return
      }
      const changed = !isEqual(nextValue, liveCommittedValueRef.current)
      if (changed) {
        const seq = ++setValueSeqRef.current
        const vetoResult = snap.onValueChange?.(nextValue)
        if (vetoResult === false) {
          return
        }
        if (setValueSeqRef.current !== seq) {
          return
        }
      }
      shell.actions.setCommittedValue(nextValue)
      if (!snap.isControlled) {
        liveCommittedValueRef.current = nextValue
      }
      if (changed) {
        announce(nextValue)
      }
    },
    [announce, isDraftValid, isEqual, shell.actions],
  )

  const applyPreset = useCallback(
    (presetValue: TValue | ((today: Date) => TValue)) => {
      const snap = commitSnapshotRef.current
      if (snap.disabled || snap.readOnly) {
        return
      }
      const clickToday = getTodayInTimeZone(timeZone, today)
      onRefreshUnpinnedToday()
      const nextValue = isPresetResolver(presetValue)
        ? presetValue(clickToday)
        : presetValue
      if (!selectValue(nextValue)) {
        return
      }

      const activeNumberOfMonths =
        numberOfMonthsRef.current ??
        resolveNumberOfMonths(
          undefined,
          commitSnapshotRef.current.surface,
          defaultNumberOfMonths,
        )
      const alignedMonth = resolvePresetMonth(nextValue, {
        numberOfMonths: activeNumberOfMonths,
        today: clickToday,
        timeZone,
      })
      if (alignedMonth !== undefined) {
        onMonthChange(alignedMonth)
      }
    },
    [
      defaultNumberOfMonths,
      numberOfMonthsRef,
      onMonthChange,
      onRefreshUnpinnedToday,
      resolvePresetMonth,
      selectValue,
      timeZone,
      today,
    ],
  )

  const clear = useCallback(() => {
    const snap = commitSnapshotRef.current
    if (snap.disabled || snap.readOnly) {
      return
    }
    commit.actions.clear()
  }, [commit.actions])

  const reset = useCallback(() => {
    const snap = commitSnapshotRef.current
    if (snap.disabled || snap.readOnly) {
      return
    }
    commit.actions.reset()
  }, [commit.actions])

  const commitDraft = useCallback(() => {
    const snap = commitSnapshotRef.current
    if (snap.disabled || snap.readOnly) {
      return false
    }
    return commit.actions.commit()
  }, [commit.actions])

  const discard = useCallback(() => {
    commit.actions.discard()
  }, [commit.actions])

  const cancel = useCallback(() => {
    commit.actions.cancel()
  }, [commit.actions])

  const setOpen = useCallback(
    (nextOpen: boolean) => {
      const snap = commitSnapshotRef.current
      if (nextOpen) {
        if (snap.disabled || snap.readOnly) {
          return
        }
        snap.onRequestOpen()
        return
      }
      shell.actions.requestClose()
    },
    [shell.actions],
  )

  const baseState = useMemo<DatePickerBaseState>(
    () => ({
      surface,
      edge,
      open: shell.state.open,
      month,
      locale,
      calendarLocale,
      timeZone,
      today,
      resolvedToday,
      required,
      disabled,
      readOnly,
      ariaInvalid,
    }),
    [
      ariaInvalid,
      calendarLocale,
      disabled,
      edge,
      locale,
      month,
      readOnly,
      required,
      resolvedToday,
      shell.state.open,
      surface,
      timeZone,
      today,
    ],
  )

  const syncNumberOfMonths = useCallback(
    (months: number | undefined) => {
      numberOfMonthsRef.current = months
    },
    [numberOfMonthsRef],
  )

  const announceCommitted = useCallback(() => {
    announce(commitSnapshotRef.current.committedValue)
  }, [announce])

  const announceClear = useCallback(() => {
    const { mode: currentMode, committedValue } = commitSnapshotRef.current
    if (currentMode === "staged" || isEqual(emptyValue, committedValue)) {
      announce(emptyValue)
    }
  }, [announce, emptyValue, isEqual])

  const announceReset = useCallback(() => {
    const {
      mode: currentMode,
      committedValue,
      resetValue: currentResetValue,
    } = commitSnapshotRef.current
    if (
      currentMode === "staged" ||
      isEqual(currentResetValue, committedValue)
    ) {
      announce(currentResetValue)
    }
  }, [announce, isEqual])

  const baseActions = useMemo<DatePickerBaseActions<TValue>>(
    () => ({
      setMonth: onMonthChange,
      select: selectValue,
      setValue,
      applyPreset,
      clear,
      reset,
      commit: commitDraft,
      discard,
      cancel,
      setOpen,
      announce,
      announceCommitted,
      announceClear,
      announceReset,
      syncNumberOfMonths,
      close: shell.actions.requestClose,
    }),
    [
      announce,
      announceClear,
      announceCommitted,
      announceReset,
      applyPreset,
      cancel,
      clear,
      commitDraft,
      discard,
      onMonthChange,
      reset,
      selectValue,
      setOpen,
      setValue,
      shell.actions.requestClose,
      syncNumberOfMonths,
    ],
  )

  const baseMeta = useMemo<DatePickerBaseMeta<TValue, TMode>>(
    () => ({
      id,
      mode,
      emptyValue,
      disabled,
      readOnly,
      required,
      ariaLabel,
      ariaLabelledBy,
      ariaDescribedBy,
      ariaInvalidProp,
      registerTriggerElement,
      scrollBodyAdapter,
      defaultNumberOfMonths,
      isValueEqual: isEqual,
    }),
    [
      ariaDescribedBy,
      ariaInvalidProp,
      ariaLabel,
      ariaLabelledBy,
      defaultNumberOfMonths,
      disabled,
      emptyValue,
      id,
      isEqual,
      mode,
      readOnly,
      registerTriggerElement,
      required,
      scrollBodyAdapter,
    ],
  )

  const calendarState = useMemo<DatePickerCalendarContextValue>(
    () => ({
      month,
      calendarLocale,
      timeZone,
      today,
      resolvedToday,
      disabled,
    }),
    [calendarLocale, disabled, month, resolvedToday, timeZone, today],
  )

  const baseContextValue = useMemo<DatePickerBaseContextValue<TValue, TMode>>(
    () => ({
      state: baseState,
      actions: baseActions,
      meta: baseMeta,
    }),
    [baseActions, baseMeta, baseState],
  )

  const singleFormValue =
    mode === "single"
      ? formatDateFormValue(
          commit.state.committedValue as Date | undefined,
          formValueFormat,
          timeZone,
        )
      : ""
  const rangeStartFormValue =
    mode === "range" && isCommittedRangeComplete
      ? formatDateFormValue(committedRange?.from, formValueFormat, timeZone)
      : ""
  const rangeEndFormValue =
    mode === "range" && isCommittedRangeComplete
      ? formatDateFormValue(committedRange?.to, formValueFormat, timeZone)
      : ""

  const handleFamilyApply = useCallback(() => {
    const snap = commitSnapshotRef.current
    if (snap.disabled || snap.readOnly) {
      return
    }
    // Dirty commits announce via `handleCommitValueChange`; clean Apply commits
    // skip `onValueChange`, so announce explicitly after `commit()` succeeds.
    const shouldAnnounceCleanCommit = !snap.isDirty && snap.canCommit
    valueChangeVetoedRef.current = false
    const committed = commit.actions.commit()
    if (
      committed &&
      shouldAnnounceCleanCommit &&
      !valueChangeVetoedRef.current
    ) {
      announceCommitted()
    }
  }, [announceCommitted, commit.actions, valueChangeVetoedRef])

  const handleFamilyClear = useCallback(() => {
    const snap = commitSnapshotRef.current
    if (snap.disabled || snap.readOnly || !snap.canClear) {
      return
    }
    const shouldAnnounceDirect =
      snap.mode === "staged" || isEqual(emptyValue, snap.committedValue)
    valueChangeVetoedRef.current = false
    commit.actions.clear()
    if (!valueChangeVetoedRef.current && shouldAnnounceDirect) {
      announce(emptyValue)
    }
  }, [announce, commit.actions, emptyValue, isEqual, valueChangeVetoedRef])

  const handleFamilyReset = useCallback(() => {
    const snap = commitSnapshotRef.current
    if (snap.disabled || snap.readOnly || !snap.canReset) {
      return
    }
    const targetResetValue = snap.resetValue
    const shouldAnnounceDirect =
      snap.mode === "staged" || isEqual(targetResetValue, snap.committedValue)
    valueChangeVetoedRef.current = false
    commit.actions.reset()
    if (!valueChangeVetoedRef.current && shouldAnnounceDirect) {
      announce(targetResetValue)
    }
  }, [announce, commit.actions, isEqual, valueChangeVetoedRef])

  const handleFamilyCancel = useCallback(() => {
    announceCommitted()
    commit.actions.cancel()
  }, [announceCommitted, commit.actions])

  const familyConfig = useMemo<PickerShellFamilyConfig>(
    () => ({
      slotPrefix: "date-picker",
      partAttrPrefix:
        mode === "range" ? "data-date-range-picker" : "data-date-picker",
      disabled,
      readOnly,
      ariaInvalid: ariaInvalidProp,
      presetsAriaLabel: "Date presets",
      onApply: handleFamilyApply,
      onClear: handleFamilyClear,
      onReset: handleFamilyReset,
      onCancel: handleFamilyCancel,
      triggerAdapter,
    }),
    [
      ariaInvalidProp,
      disabled,
      handleFamilyApply,
      handleFamilyCancel,
      handleFamilyClear,
      handleFamilyReset,
      mode,
      readOnly,
      triggerAdapter,
    ],
  )

  return (
    <PickerShellFamilyProvider family={familyConfig}>
      <DatePickerBaseMetaContext value={baseMeta as AnyDatePickerBaseMeta}>
        <DatePickerBaseActionsContext
          value={baseActions as AnyDatePickerBaseActions}
        >
          <DatePickerCalendarContext value={calendarState}>
            <DatePickerSurfaceContext value={surface}>
              <DatePickerSelectionValueContext value={commit.state.value}>
                <DatePickerBaseContext
                  value={baseContextValue as AnyDatePickerBaseContextValue}
                >
                  {children}
                  {mode === "single" ? (
                    <PickerFormField
                      controller={formController}
                      name={name}
                      form={form}
                      value={singleFormValue}
                      disabled={disabled}
                      readOnly={readOnly}
                      required={required}
                      inheritFieldName
                      inputRef={inputRef}
                      focusTargetRef={focusTargetRef}
                      dataSlot="date-picker-field"
                    />
                  ) : (
                    <>
                      <PickerFormField
                        controller={formController}
                        name={startName}
                        form={form}
                        value={rangeStartFormValue}
                        disabled={disabled}
                        readOnly={readOnly}
                        required={required}
                        inheritFieldName={false}
                        proxyRef={startProxyRef}
                        inputRef={startInputRef}
                        hasPartialValidityNeed={hasPartialRangeValidity}
                        focusTargetRef={focusTargetRef}
                        dataSlot="date-range-picker-field-from"
                      />
                      <PickerFormField
                        controller={formController}
                        name={endName}
                        form={form}
                        value={rangeEndFormValue}
                        disabled={disabled}
                        readOnly={readOnly}
                        required={required}
                        inheritFieldName={false}
                        proxyRef={endProxyRef}
                        inputRef={endInputRef}
                        hasPartialValidityNeed={hasPartialRangeValidity}
                        focusTargetRef={focusTargetRef}
                        dataSlot="date-range-picker-field-to"
                      />
                    </>
                  )}
                </DatePickerBaseContext>
              </DatePickerSelectionValueContext>
            </DatePickerSurfaceContext>
          </DatePickerCalendarContext>
        </DatePickerBaseActionsContext>
      </DatePickerBaseMetaContext>
    </PickerShellFamilyProvider>
  )
}

/** Shared root props inherited by `<SysthemeDatePicker>` and `<SysthemeDateRangePicker>`. */
export interface DatePickerRootSharedProps<
  TValue,
  TDetails extends SelectionCommitOpenChangeDetails =
    PopoverPrimitive.Root.ChangeEventDetails,
> {
  /** Base DOM identifier propagated to trigger and field elements. */
  readonly id?: string | undefined
  /** Controlled selected date or date-range value. */
  readonly value?: TValue | undefined
  /** Initial uncontrolled selected date or date-range value. */
  readonly defaultValue?: TValue | undefined
  /** Baseline value restored by **Reset** (`resetValue ?? defaultValue ?? empty`). */
  readonly resetValue?: TValue | undefined
  /** Callback fired when committed selection changes; return `false` to cancel. */
  readonly onValueChange?: ((value: TValue) => boolean | void) | undefined
  /** Marks the field required for `<form>` validation and **Clear** availability. */
  readonly required?: boolean | undefined
  /** Disables interaction, triggers, and form submission. */
  readonly disabled?: boolean | undefined
  /** Prevents selection edits while keeping triggers focusable. */
  readonly readOnly?: boolean | undefined
  readonly "aria-label"?: AriaAttributes["aria-label"]
  readonly "aria-labelledby"?: AriaAttributes["aria-labelledby"]
  readonly "aria-describedby"?: AriaAttributes["aria-describedby"]
  readonly "aria-invalid"?: AriaInvalidProp
  /** Associates the committed-value proxy with an explicit `<form id>`. */
  readonly form?: string | undefined
  /** Serialization format used for hidden `<form>` inputs (`"iso-date"`, `"iso-utc"`, or custom formatter). */
  readonly formValueFormat?: DatePickerFormValueFormat | undefined
  /** Controlled overlay open state. */
  readonly open?: boolean | undefined
  /** Initial uncontrolled overlay open state. */
  readonly defaultOpen?: boolean | undefined
  /** Cancelable open-state change callback. */
  readonly onOpenChange?:
    ((open: boolean, eventDetails: TDetails) => void) | undefined
  /** Callback fired after open/close transitions complete. */
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  /** Imperative handle exposing `close()` and `unmount()` overlay actions. */
  readonly actionsRef?: RefObject<PickerShellActionsHandle | null> | undefined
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
  /** BCP-47 tag for `Intl` display formatting, or a `react-day-picker` `Locale` object for both `Intl` formatting and calendar labels/week start. */
  readonly locale?: Partial<Locale> | string | undefined
  /** Explicit IANA time zone for `today`, civil date resolution, and display formatting. */
  readonly timeZone?: string | undefined
  /** Reference `today` date used for relative presets and calendar highlights. */
  readonly today?: Date | undefined
  /** **Selection Commit** policy (`"immediate" | "staged"` or per-Surface map). */
  readonly commitMode?: SelectionCommitInput | undefined
  /** Policy governing dirty **Staged Draft** dismissal (`"discard" | "commit" | "prevent"`). */
  readonly dismissPolicy?: StagedDismissPolicy | undefined
  /** Whether confirming via `<Apply>` closes the overlay. Defaults to `true`. */
  readonly closeOnCommit?: boolean | undefined
  /** Whether selecting a complete value in `"immediate"` mode closes the overlay. */
  readonly closeOnSelect?: boolean | undefined
  /** Fired when a dirty **Staged Draft** is discarded on cancel or dismissal. */
  readonly onCancel?:
    | ((draft: TValue, details?: SelectionCommitOpenChangeDetails) => void)
    | undefined
  /** Fired when `dismissPolicy="prevent"` blocks dismissal of a dirty **Staged Draft**. */
  readonly onDirtyDismissAttempt?:
    ((details: SelectionCommitOpenChangeDetails) => void) | undefined
  /** Custom `aria-live` announcement builder for committed selections. */
  readonly getSelectionAnnouncement?: ((value: TValue) => string) | undefined
  readonly children?: ReactNode | undefined
}

export interface DatePickerRootBaseProps<
  TMode extends DatePickerMode = DatePickerMode,
  TDetails extends SelectionCommitOpenChangeDetails =
    PopoverPrimitive.Root.ChangeEventDetails,
> extends DatePickerRootSharedProps<DatePickerModeValueMap[TMode], TDetails> {
  readonly mode: TMode
  readonly isControlled: boolean
  readonly emptyValue: DatePickerModeValueMap[TMode]
  readonly surface?: DatePickerSurface | undefined
  readonly edge?: EdgeDirection | undefined
  readonly modal?: PopoverPrimitive.Root.Props["modal"]
  readonly triggerRef?: RefObject<HTMLElement | null> | undefined
  readonly finalFocus?: PickerShellFinalFocus | undefined
  readonly renderOverlay?:
    ((props: PickerShellOverlayRenderProps<TDetails>) => ReactNode) | undefined
  readonly scrollBodyAdapter?: ComponentType<ComponentProps<"div">> | undefined
  readonly triggerAdapter?: ComponentType<PickerShellTriggerProps> | undefined
  readonly name?: string | undefined
  readonly inputRef?: Ref<HTMLInputElement> | undefined
  readonly startName?: string | undefined
  readonly endName?: string | undefined
  readonly startInputRef?: Ref<HTMLInputElement> | undefined
  readonly endInputRef?: Ref<HTMLInputElement> | undefined
  readonly defaultCommitMode:
    | SelectionCommitMode
    | Readonly<Record<SelectionCommitSurfaceKind, SelectionCommitMode>>
  readonly defaultNumberOfMonths:
    number | Readonly<Record<DatePickerSurface, number>>
  readonly isEqual: (
    a: DatePickerModeValueMap[TMode],
    b: DatePickerModeValueMap[TMode],
  ) => boolean
  readonly isEmpty?:
    ((value: DatePickerModeValueMap[TMode]) => boolean) | undefined
  readonly isDraftValid?:
    ((value: DatePickerModeValueMap[TMode]) => boolean) | undefined
  readonly getInitialMonthDate: (
    value: DatePickerModeValueMap[TMode],
  ) => Date | undefined
  readonly resolvePresetMonth: (
    value: DatePickerModeValueMap[TMode],
    context: {
      readonly numberOfMonths: number
      readonly today: Date
      readonly timeZone?: string | undefined
    },
  ) => Date | undefined
}

export function DatePickerRootBase<
  TMode extends DatePickerMode,
  TDetails extends SelectionCommitOpenChangeDetails =
    PopoverPrimitive.Root.ChangeEventDetails,
>({
  id,
  mode,
  surface = "popover",
  edge,
  value,
  defaultValue,
  resetValue,
  isControlled,
  emptyValue,
  onValueChange,
  required = false,
  disabled = false,
  readOnly = false,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-describedby": ariaDescribedBy,
  "aria-invalid": ariaInvalidProp,
  form,
  formValueFormat = "iso-date",
  name,
  inputRef,
  startName,
  endName,
  startInputRef,
  endInputRef,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  onOpenChangeComplete,
  actionsRef,
  triggerId,
  defaultTriggerId,
  triggerRef,
  finalFocus,
  modal,
  renderOverlay,
  scrollBodyAdapter,
  triggerAdapter,
  month: monthProp,
  defaultMonth,
  onMonthChange,
  locale,
  timeZone,
  today,
  commitMode,
  defaultCommitMode,
  defaultNumberOfMonths,
  dismissPolicy = "discard",
  closeOnCommit,
  closeOnSelect = true,
  isEqual,
  isEmpty,
  isDraftValid,
  getInitialMonthDate,
  resolvePresetMonth,
  onCancel,
  onDirtyDismissAttempt,
  getSelectionAnnouncement,
  children,
}: DatePickerRootBaseProps<TMode, TDetails>) {
  type TValue = DatePickerModeValueMap[TMode]

  const isOpenControlled = openProp !== undefined
  const [internalOpen, setInternalOpen] = useState(defaultOpen)
  const effectiveOpen = isOpenControlled ? openProp : internalOpen

  const onOpenChangeRef = useRef(onOpenChange)
  const disabledOrReadOnlyRef = useRef(disabled || readOnly)
  const effectiveOpenRef = useRef(effectiveOpen)
  useIsomorphicLayoutEffect(() => {
    onOpenChangeRef.current = onOpenChange
    disabledOrReadOnlyRef.current = disabled || readOnly
    effectiveOpenRef.current = effectiveOpen
  }, [disabled, effectiveOpen, onOpenChange, readOnly])

  const handleOpenChange = useCallback(
    (nextOpen: boolean, details: TDetails) => {
      onOpenChangeRef.current?.(nextOpen, details)
      if (!details.isCanceled && !isOpenControlled) {
        effectiveOpenRef.current = nextOpen
        setInternalOpen(nextOpen)
      }
    },
    [isOpenControlled],
  )

  const handleRequestOpen = useCallback(() => {
    if (disabledOrReadOnlyRef.current || effectiveOpenRef.current) {
      return
    }
    const details = makeSyntheticOpenDetails<TDetails>()
    onOpenChangeRef.current?.(true, details)
    if (!details.isCanceled && !isOpenControlled) {
      effectiveOpenRef.current = true
      setInternalOpen(true)
    }
  }, [isOpenControlled])

  const resolvedTimeZone = normalizeTimeZone(timeZone)
  const validTodayEpochMs = isValidDate(today) ? today.getTime() : undefined
  const validToday = useMemo(
    () =>
      validTodayEpochMs !== undefined ? new Date(validTodayEpochMs) : undefined,
    [validTodayEpochMs],
  )
  const pinnedToday = useMemo(
    () =>
      validTodayEpochMs !== undefined
        ? getTodayInTimeZone(resolvedTimeZone, new Date(validTodayEpochMs))
        : undefined,
    [resolvedTimeZone, validTodayEpochMs],
  )
  const unpinnedTodayStore = useMemo(
    () =>
      validTodayEpochMs === undefined
        ? createCivilTodayStore(resolvedTimeZone)
        : null,
    [resolvedTimeZone, validTodayEpochMs],
  )
  const getPinnedToday = useCallback(
    () => pinnedToday ?? new Date(0),
    [pinnedToday],
  )
  const resolvedToday = useSyncExternalStore(
    unpinnedTodayStore !== null ? unpinnedTodayStore.subscribe : subscribeNoop,
    unpinnedTodayStore !== null
      ? unpinnedTodayStore.getSnapshot
      : getPinnedToday,
    unpinnedTodayStore !== null
      ? unpinnedTodayStore.getServerSnapshot
      : getPinnedToday,
  )

  const handleRefreshUnpinnedToday = useCallback(() => {
    unpinnedTodayStore?.refresh()
  }, [unpinnedTodayStore])

  const prevOpenForTodayRef = useRef(effectiveOpen)
  useIsomorphicLayoutEffect(() => {
    const wasOpen = prevOpenForTodayRef.current
    prevOpenForTodayRef.current = effectiveOpen
    if (!wasOpen && effectiveOpen) {
      unpinnedTodayStore?.refresh()
    }
  }, [effectiveOpen, unpinnedTodayStore])

  useEffect(() => {
    if (unpinnedTodayStore === null) {
      return
    }
    unpinnedTodayStore.refresh()
    return subscribeCivilDayRefresh(
      resolvedTimeZone,
      unpinnedTodayStore.refresh,
      typeof document !== "undefined" ? document : undefined,
    )
  }, [resolvedTimeZone, unpinnedTodayStore])

  const validMonthProp = isValidDate(monthProp) ? monthProp : undefined
  const monthPropTime = validMonthProp?.getTime()
  const controlledMonth = useMemo(() => {
    if (monthPropTime === undefined) {
      return undefined
    }
    return startOfMonthInTimeZone(new Date(monthPropTime), resolvedTimeZone)
  }, [monthPropTime, resolvedTimeZone])

  const rawInitialValue = isControlled ? value : defaultValue
  const initialValue: TValue =
    rawInitialValue !== undefined ? rawInitialValue : emptyValue

  // Lift uncontrolled calendar month as a timezone-agnostic wall year-month
  // tuple above `PickerShell` so it survives live Breakpoint Surface
  // swaps (`popover <-> drawer <-> sheet`) and westward `timeZone` switches.
  const [initialWallMonth] = useState<WallYearMonth>(() => {
    const fromDefault = toWallYearMonth(defaultMonth, resolvedTimeZone)
    if (fromDefault !== undefined) {
      return fromDefault
    }
    const seedDate = getInitialMonthDate(initialValue)
    const fromSeed = toWallYearMonth(seedDate, resolvedTimeZone)
    if (fromSeed !== undefined) {
      return fromSeed
    }
    return (
      toWallYearMonth(resolvedToday, resolvedTimeZone) ?? {
        year: resolvedToday.getFullYear(),
        month: resolvedToday.getMonth() + 1,
      }
    )
  })
  const [uncontrolledWallMonth, setUncontrolledWallMonth] =
    useState<WallYearMonth>(initialWallMonth)

  const handleResetUncontrolledMonth = useCallback(
    (nextValue: TValue) => {
      if (controlledMonth !== undefined) {
        return
      }
      const seedDate = getInitialMonthDate(nextValue)
      const fromSeed = toWallYearMonth(seedDate, resolvedTimeZone)
      const target = fromSeed ?? initialWallMonth
      setUncontrolledWallMonth((prev) =>
        prev.year === target.year && prev.month === target.month
          ? prev
          : target,
      )
    },
    [controlledMonth, getInitialMonthDate, initialWallMonth, resolvedTimeZone],
  )

  const uncontrolledYear = uncontrolledWallMonth.year
  const uncontrolledMonthNumber = uncontrolledWallMonth.month
  const uncontrolledMonth = useMemo(
    () =>
      resolveWallYearMonthDate(
        uncontrolledYear,
        uncontrolledMonthNumber,
        resolvedTimeZone,
      ),
    [resolvedTimeZone, uncontrolledMonthNumber, uncontrolledYear],
  )
  const month = controlledMonth ?? uncontrolledMonth

  const numberOfMonthsRef = useRef<number | undefined>(undefined)

  const handleMonthChange = useCallback(
    (nextMonth: Date, sourceTimeZone?: string) => {
      const evalTimeZone =
        sourceTimeZone !== undefined
          ? normalizeTimeZone(sourceTimeZone)
          : resolvedTimeZone
      const wallMonth = toWallYearMonth(nextMonth, evalTimeZone)
      if (wallMonth === undefined) {
        return
      }
      if (controlledMonth === undefined) {
        setUncontrolledWallMonth((prev) =>
          prev.year === wallMonth.year && prev.month === wallMonth.month
            ? prev
            : wallMonth,
        )
      }
      const normalized = resolveWallYearMonthDate(
        wallMonth.year,
        wallMonth.month,
        resolvedTimeZone,
      )
      onMonthChange?.(normalized)
    },
    [controlledMonth, onMonthChange, resolvedTimeZone],
  )

  const shellBridgeRef = useRef<DatePickerShellBridge<TValue>>({
    announceValue: () => {},
    committedValue: initialValue,
  })

  const onValueChangeRef = useRef(onValueChange)
  useIsomorphicLayoutEffect(() => {
    onValueChangeRef.current = onValueChange
  }, [onValueChange])

  const valueChangeVetoedRef = useRef(false)

  const handleCommitValueChange = useCallback((nextValue: TValue) => {
    valueChangeVetoedRef.current = false
    const vetoResult = onValueChangeRef.current?.(nextValue)
    if (vetoResult === false) {
      valueChangeVetoedRef.current = true
      return false
    }
    shellBridgeRef.current.announceValue(nextValue)
    return undefined
  }, [])

  const handleSelectionCancel = useCallback(
    (draft: TValue, details?: SelectionCommitOpenChangeDetails) => {
      onCancel?.(draft, details)
      // Announce external dirty dismissals (Escape / outside-press); button-triggered
      // Cancel announces directly in `DatePickerCancelBase` so non-dirty cancels also announce.
      if (details !== undefined) {
        shellBridgeRef.current.announceValue(
          shellBridgeRef.current.committedValue,
        )
      }
    },
    [onCancel],
  )

  const bridgeStaticConfig = useMemo<DatePickerBridgeStaticConfig<TMode>>(
    () => ({
      id,
      mode,
      emptyValue,
      required,
      disabled,
      readOnly,
      ariaLabel,
      ariaLabelledBy,
      ariaDescribedBy,
      ariaInvalidProp,
      locale,
      timeZone: resolvedTimeZone,
      today: validToday,
      resolvedToday,
      defaultNumberOfMonths,
      scrollBodyAdapter,
      triggerAdapter,
      isEqual,
      isDraftValid,
      resolvePresetMonth,
    }),
    [
      ariaDescribedBy,
      ariaInvalidProp,
      ariaLabel,
      ariaLabelledBy,
      defaultNumberOfMonths,
      disabled,
      emptyValue,
      id,
      isDraftValid,
      isEqual,
      locale,
      mode,
      readOnly,
      required,
      resolvePresetMonth,
      resolvedTimeZone,
      resolvedToday,
      scrollBodyAdapter,
      triggerAdapter,
      validToday,
    ],
  )

  return (
    <PickerShell<TValue, TDetails>
      id={id}
      surface={surface}
      edge={edge}
      value={value}
      defaultValue={defaultValue}
      resetValue={resetValue}
      isControlled={isControlled}
      emptyValue={emptyValue}
      onValueChange={handleCommitValueChange}
      open={effectiveOpen}
      defaultOpen={defaultOpen}
      onOpenChange={handleOpenChange}
      onOpenChangeComplete={onOpenChangeComplete}
      preventOpen={disabled || readOnly}
      actionsRef={actionsRef}
      triggerId={triggerId}
      defaultTriggerId={defaultTriggerId}
      triggerRef={triggerRef}
      finalFocus={finalFocus}
      modal={modal}
      commitMode={commitMode}
      defaultCommitMode={defaultCommitMode}
      dismissPolicy={dismissPolicy}
      closeOnCommit={closeOnCommit}
      closeOnSelect={closeOnSelect}
      isEqual={isEqual}
      isEmpty={isEmpty}
      isDraftValid={isDraftValid}
      canClear={!required && !disabled && !readOnly}
      onCancel={handleSelectionCancel}
      onDirtyDismissAttempt={onDirtyDismissAttempt}
      getSelectionAnnouncement={getSelectionAnnouncement}
      liveRegionDataSlot="date-picker-live-region"
      renderOverlay={renderOverlay}
    >
      <DatePickerBaseBridge<TMode>
        staticConfig={bridgeStaticConfig}
        isControlled={isControlled}
        defaultValue={defaultValue}
        form={form}
        formValueFormat={formValueFormat}
        name={name}
        inputRef={inputRef}
        startName={startName}
        endName={endName}
        startInputRef={startInputRef}
        endInputRef={endInputRef}
        onValueChange={onValueChange}
        month={month}
        onMonthChange={handleMonthChange}
        onResetUncontrolledMonth={handleResetUncontrolledMonth}
        numberOfMonthsRef={numberOfMonthsRef}
        onRequestOpen={handleRequestOpen}
        onRefreshUnpinnedToday={handleRefreshUnpinnedToday}
        shellBridgeRef={shellBridgeRef}
        valueChangeVetoedRef={valueChangeVetoedRef}
      >
        {children}
      </DatePickerBaseBridge>
    </PickerShell>
  )
}
