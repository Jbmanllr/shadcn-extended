"use client"

import {
  createContext,
  memo,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type AriaAttributes,
  type ComponentProps,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import type { DateRange, Locale } from "react-day-picker"

import {
  CalendarAdapter,
  type CalendarAdapterProps,
  type CalendarAdapterSelectionProps,
  type DatePickerCalendarBaseProps,
} from "@/components/ui/calendar-adapter"
import {
  PickerApply,
  PickerCancel,
  PickerClear,
  PickerFooter,
  PickerFormField,
  PickerPreset,
  PickerPresets,
  PickerReset,
  PickerShellFamilyProvider,
  PickerValue,
  isAriaInvalidActive,
  makeSyntheticOpenDetails,
  usePickerFormField,
  usePickerShell,
  type PickerActionProps,
  type PickerFooterProps,
  type PickerPresetProps,
  type PickerPresetsLayout,
  type PickerPresetsPopoverPlacement,
  type PickerShellFamilyConfig,
} from "@/components/ui/picker-shell"
import {
  ResponsivePickerScrollBody,
  type PickerInitialFocusFn,
} from "@/components/ui/responsive-picker-frame"
import {
  ResponsivePickerShell,
  ResponsivePickerShellClose,
  ResponsivePickerShellContent,
  ResponsivePickerShellDescription,
  ResponsivePickerShellHeader,
  ResponsivePickerShellTitle,
  ResponsivePickerShellTrigger,
  useResponsivePickerShell,
  type ResponsivePickerShellCloseProps,
  type ResponsivePickerShellContentProps,
  type ResponsivePickerShellDescriptionProps,
  type ResponsivePickerShellHeaderProps,
  type ResponsivePickerShellTitleProps,
  type ResponsivePickerShellTriggerProps,
} from "@/components/ui/responsive-picker-shell"
import type {
  ResponsivePopoverActions,
  ResponsivePopoverChangeEventDetails,
  ResponsivePopoverDrawerProps,
  ResponsivePopoverSheetProps,
  ResponsivePopoverSurface,
} from "@/components/ui/responsive-popover"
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
  resolveCivilDateInTimeZone,
  startOfMonthInTimeZone,
  type DatePickerFormatOptions,
} from "@/lib/calendar-date-helpers"
import {
  formatDateFormValue,
  isPresetResolver,
  resolveNumberOfMonths,
  type DatePickerFormValueFormat,
  type DatePickerMode,
  type DatePickerModeValueMap,
} from "@/lib/date-picker-helpers"
import {
  getWallDateTimeParts,
  isValidDate,
  normalizeTimeZone,
} from "@shadcn-extended/time/dst"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"
import type {
  Breakpoint,
  ResponsiveModalProp,
  ResponsiveOverlayInput,
} from "@/lib/responsive-engine"
import { warnDevOnce, type EdgeDirection } from "@/lib/runtime-primitives"

export type { DatePickerFormValueFormat }
export type DatePickerLocale = Partial<Locale> | string | undefined

const INCOMPLETE_DATE_RANGE_ERROR = "Select both a start and end date."
const warnedDateRangeMisuse = new Set<string>()
const ARIA_REQUIRED_ALLOWED_ROLES = new Set<string>([
  "checkbox",
  "columnheader",
  "combobox",
  "gridcell",
  "listbox",
  "radiogroup",
  "rowheader",
  "searchbox",
  "spinbutton",
  "switch",
  "textbox",
  "tree",
  "treegrid",
])

type AriaInvalidProp =
  boolean | "true" | "false" | "grammar" | "spelling" | undefined

export interface DatePickerBaseState {
  readonly surface: ResponsivePopoverSurface
  readonly edge: EdgeDirection | undefined
  readonly open: boolean
  readonly month: Date
  readonly locale: Partial<Locale> | string | undefined
  readonly calendarLocale: Partial<Locale> | undefined
  readonly timeZone: string | undefined
  readonly today: Date | undefined
  readonly resolvedToday: Date
  readonly required: boolean
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly ariaInvalid: boolean
}

export interface DatePickerBaseActions<TValue = unknown> {
  readonly setMonth: (nextMonth: Date, sourceTimeZone?: string) => void
  readonly select: (
    nextValue: TValue,
    options?: SelectionCommitSelectOptions,
  ) => void
  readonly setValue: (nextValue: TValue) => void
  readonly applyPreset: (
    presetValue: TValue | ((today: Date) => TValue),
  ) => void
  readonly clear: () => void
  readonly reset: () => void
  readonly commit: () => boolean
  readonly discard: () => void
  readonly cancel: () => void
  readonly setOpen: (nextOpen: boolean) => void
  readonly announce: (value: TValue) => void
  readonly announceCommitted: () => void
  readonly announceClear: () => void
  readonly announceReset: () => void
  readonly syncNumberOfMonths: (months: number | undefined) => void
  readonly close: () => void
}

export interface DatePickerBaseMeta<
  TValue = unknown,
  TMode extends DatePickerMode = DatePickerMode,
> {
  readonly id: string | undefined
  readonly mode: TMode
  readonly emptyValue: TValue
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly required: boolean
  readonly ariaLabel: AriaAttributes["aria-label"]
  readonly ariaLabelledBy: AriaAttributes["aria-labelledby"]
  readonly ariaDescribedBy: AriaAttributes["aria-describedby"]
  readonly ariaInvalidProp: AriaInvalidProp
  readonly registerTriggerElement: (node: HTMLElement | null) => void
  readonly popupRef: RefObject<HTMLDivElement | null>
  readonly initialFocus: PickerInitialFocusFn
  readonly defaultNumberOfMonths:
    number | Readonly<Record<ResponsivePopoverSurface, number>>
  readonly isValueEqual: (a: TValue, b: TValue) => boolean
}

export interface DatePickerBaseContextValue<
  TValue = unknown,
  TMode extends DatePickerMode = DatePickerMode,
> {
  readonly state: DatePickerBaseState
  readonly actions: DatePickerBaseActions<TValue>
  readonly meta: DatePickerBaseMeta<TValue, TMode>
}

export type AnyDatePickerBaseContextValue =
  | DatePickerBaseContextValue<Date | undefined, "single">
  | DatePickerBaseContextValue<DateRange | undefined, "range">

type AnyDatePickerBaseMeta =
  | DatePickerBaseMeta<Date | undefined, "single">
  | DatePickerBaseMeta<DateRange | undefined, "range">

type AnyDatePickerBaseActions =
  | DatePickerBaseActions<Date | undefined>
  | DatePickerBaseActions<DateRange | undefined>

interface DatePickerCalendarContextValue {
  readonly month: Date
  readonly calendarLocale: Partial<Locale> | undefined
  readonly timeZone: string | undefined
  readonly today: Date | undefined
  readonly resolvedToday: Date
  readonly disabled: boolean
}

const DatePickerBaseMetaContext = createContext<AnyDatePickerBaseMeta | null>(
  null,
)

const DatePickerBaseActionsContext =
  createContext<AnyDatePickerBaseActions | null>(null)

const DatePickerCalendarContext =
  createContext<DatePickerCalendarContextValue | null>(null)

const DatePickerSurfaceContext = createContext<ResponsivePopoverSurface | null>(
  null,
)

const DatePickerSelectionValueContext = createContext<unknown>(undefined)

export function useDatePickerBaseMeta(): AnyDatePickerBaseMeta
export function useDatePickerBaseMeta<TMode extends DatePickerMode>(
  expectedMode: TMode,
): DatePickerBaseMeta<DatePickerModeValueMap[TMode], TMode>
export function useDatePickerBaseMeta(
  expectedMode: DatePickerMode | undefined,
): AnyDatePickerBaseMeta
export function useDatePickerBaseMeta(
  expectedMode?: DatePickerMode,
): AnyDatePickerBaseMeta {
  const meta = use(DatePickerBaseMetaContext)
  if (meta === null) {
    throw new Error(
      "Date picker compound components must be used within a ResponsiveDatePicker or ResponsiveDateRangePicker root.",
    )
  }
  if (expectedMode !== undefined && meta.mode !== expectedMode) {
    throw new Error(
      `Cannot render a "${expectedMode}" date picker sub-component inside a "${meta.mode}" date picker root.`,
    )
  }
  return meta
}

export function useDatePickerBaseActions(): AnyDatePickerBaseActions
export function useDatePickerBaseActions<TMode extends DatePickerMode>(
  expectedMode: TMode,
): DatePickerBaseActions<DatePickerModeValueMap[TMode]>
export function useDatePickerBaseActions(
  expectedMode?: DatePickerMode,
): AnyDatePickerBaseActions {
  useDatePickerBaseMeta(expectedMode)
  const actions = use(DatePickerBaseActionsContext)
  if (actions === null) {
    throw new Error(
      "Date picker compound components must be used within a ResponsiveDatePicker or ResponsiveDateRangePicker root.",
    )
  }
  return actions
}

function useDatePickerCalendarState(): DatePickerCalendarContextValue {
  const calendarState = use(DatePickerCalendarContext)
  if (calendarState === null) {
    throw new Error(
      "Date picker compound components must be used within a ResponsiveDatePicker or ResponsiveDateRangePicker root.",
    )
  }
  return calendarState
}

function useDatePickerSurface(): ResponsivePopoverSurface {
  const surface = use(DatePickerSurfaceContext)
  if (surface === null) {
    throw new Error(
      "Date picker compound components must be used within a ResponsiveDatePicker or ResponsiveDateRangePicker root.",
    )
  }
  return surface
}

export function useDatePickerSelectionValue<TMode extends DatePickerMode>(
  expectedMode: TMode,
): DatePickerModeValueMap[TMode] {
  useDatePickerBaseMeta(expectedMode)
  return use(DatePickerSelectionValueContext) as DatePickerModeValueMap[TMode]
}

const DatePickerBaseContext =
  createContext<AnyDatePickerBaseContextValue | null>(null)

export function useDatePickerBase(): AnyDatePickerBaseContextValue
export function useDatePickerBase<TMode extends DatePickerMode>(
  expectedMode: TMode,
): DatePickerBaseContextValue<DatePickerModeValueMap[TMode], TMode>
export function useDatePickerBase(
  expectedMode: DatePickerMode | undefined,
): AnyDatePickerBaseContextValue
export function useDatePickerBase(
  expectedMode?: DatePickerMode,
): AnyDatePickerBaseContextValue {
  const context = use(DatePickerBaseContext)
  if (context === null) {
    throw new Error(
      "Date picker compound components must be used within a ResponsiveDatePicker or ResponsiveDateRangePicker root.",
    )
  }
  if (expectedMode !== undefined && context.meta.mode !== expectedMode) {
    throw new Error(
      `Cannot render a "${expectedMode}" date picker sub-component inside a "${context.meta.mode}" date picker root.`,
    )
  }
  return context
}

export interface DatePickerHookBaseState<TValue> {
  readonly value: TValue
  readonly committedValue: TValue
  readonly open: boolean
  readonly month: Date
  readonly surface: ResponsivePopoverSurface
  readonly edge: EdgeDirection | undefined
  readonly mode: SelectionCommitMode
  readonly isDirty: boolean
  readonly isEmpty: boolean
  readonly canCommit: boolean
  readonly canClear: boolean
  readonly canReset: boolean
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly required: boolean
  readonly invalid: boolean
}

export interface DatePickerHookBaseActions<TValue> {
  readonly select: (
    next: TValue,
    options?: SelectionCommitSelectOptions,
  ) => void
  readonly setValue: (next: TValue) => void
  readonly setMonth: (nextMonth: Date) => void
  readonly clear: () => void
  readonly reset: () => void
  readonly commit: () => boolean
  readonly discard: () => void
  readonly cancel: () => void
  readonly setOpen: (nextOpen: boolean) => void
}

export interface DatePickerHookBaseMeta {
  readonly id: string | undefined
  readonly locale: DatePickerLocale
  readonly timeZone: string | undefined
  readonly today: Date
}

export interface UseDatePickerBaseResult<TValue> {
  readonly state: DatePickerHookBaseState<TValue>
  readonly actions: DatePickerHookBaseActions<TValue>
  readonly meta: DatePickerHookBaseMeta
}

export function useDatePickerBaseHook<TMode extends DatePickerMode>(
  mode: TMode,
): UseDatePickerBaseResult<DatePickerModeValueMap[TMode]> {
  type TValue = DatePickerModeValueMap[TMode]
  const base = useDatePickerBase(mode)
  const commit = useSelectionCommitContext<TValue>()

  const state = useMemo<DatePickerHookBaseState<TValue>>(
    () => ({
      value: commit.state.value,
      committedValue: commit.state.committedValue,
      open: base.state.open,
      month: base.state.month,
      surface: base.state.surface,
      edge: base.state.edge,
      mode: commit.state.mode,
      isDirty: commit.state.isDirty,
      isEmpty: commit.state.isEmpty,
      canCommit: commit.state.canCommit,
      canClear: commit.state.canClear,
      canReset: commit.state.canReset,
      disabled: base.state.disabled,
      readOnly: base.state.readOnly,
      required: base.state.required,
      invalid: base.state.ariaInvalid,
    }),
    [base.state, commit.state],
  )

  const actions = useMemo<DatePickerHookBaseActions<TValue>>(
    () => ({
      select: base.actions.select,
      setValue: base.actions.setValue,
      setMonth: base.actions.setMonth,
      clear: base.actions.clear,
      reset: base.actions.reset,
      commit: base.actions.commit,
      discard: base.actions.discard,
      cancel: base.actions.cancel,
      setOpen: base.actions.setOpen,
    }),
    [base.actions],
  )

  const meta = useMemo<DatePickerHookBaseMeta>(
    () => ({
      id: base.meta.id,
      locale: base.state.locale,
      timeZone: base.state.timeZone,
      today: base.state.resolvedToday,
    }),
    [
      base.meta.id,
      base.state.locale,
      base.state.resolvedToday,
      base.state.timeZone,
    ],
  )

  return useMemo(() => ({ state, actions, meta }), [actions, meta, state])
}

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
    number | Readonly<Record<ResponsivePopoverSurface, number>>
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
  readonly initialValue: DatePickerModeValueMap[TMode]
  readonly defaultValue: DatePickerModeValueMap[TMode] | undefined
  readonly resetValue: DatePickerModeValueMap[TMode] | undefined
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
  readonly shellBridgeRef: RefObject<
    DatePickerShellBridge<DatePickerModeValueMap[TMode]>
  >
  readonly children?: ReactNode | undefined
}

function DatePickerBaseBridge<TMode extends DatePickerMode>({
  staticConfig,
  isControlled,
  initialValue,
  defaultValue,
  resetValue,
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
  shellBridgeRef,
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
    isEqual,
    isDraftValid,
    resolvePresetMonth,
  } = staticConfig

  const shell = usePickerShell<TValue>()
  const responsiveShell = useResponsivePickerShell()
  const commit = useSelectionCommitContext<TValue>()
  const { surface, edge, popupRef, initialFocus } = responsiveShell

  const focusTargetRef = useRef<HTMLElement | null>(null)
  const startProxyRef = useRef<HTMLInputElement | null>(null)
  const endProxyRef = useRef<HTMLInputElement | null>(null)
  const mergedStartProxyRef = useMergedRefs(startProxyRef, startInputRef)
  const mergedEndProxyRef = useMergedRefs(endProxyRef, endInputRef)

  const registerTriggerElement = useCallback((node: HTMLElement | null) => {
    focusTargetRef.current = node
  }, [])

  const ariaInvalid = isAriaInvalidActive(ariaInvalidProp)
  const calendarLocale: Partial<Locale> | undefined =
    typeof locale === "object" && locale !== null ? locale : undefined

  const liveCommittedValueRef = useRef<TValue>(commit.state.committedValue)
  const setValueSeqRef = useRef(0)

  const commitSnapshotRef = useRef<{
    isControlled: boolean
    surface: ResponsivePopoverSurface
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
    mode: "immediate",
    isDirty: false,
    canCommit: false,
    canClear: false,
    canReset: false,
    committedValue: initialValue,
    resetValue:
      resetValue !== undefined
        ? resetValue
        : defaultValue !== undefined
          ? defaultValue
          : emptyValue,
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
        "ResponsiveDateRangePicker:partial-form-names",
        "[shadcn-extended] ResponsiveDateRangePicker received only one of startName/endName. Supply both startName and endName for dual form submission.",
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

  // Range mode committed-value serialization & Partial Selection validity sync
  const committedRange =
    mode === "range"
      ? (commit.state.committedValue as DateRange | undefined)
      : undefined
  const activeRange =
    mode === "range" ? (commit.state.value as DateRange | undefined) : undefined
  const isCommittedRangeComplete =
    mode === "range" &&
    isValidDate(committedRange?.from) &&
    isValidDate(committedRange?.to)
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

  useIsomorphicLayoutEffect(() => {
    if (mode !== "range") {
      return
    }
    if (
      !isCommittedRangeComplete &&
      (isCommittedRangePartial || isImmediateActiveRangePartial)
    ) {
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
    isCommittedRangeComplete,
    isCommittedRangePartial,
    isImmediateActiveRangePartial,
    mode,
  ])

  const announce = shell.actions.announceValue

  const selectValue = useCallback(
    (nextValue: TValue, options?: SelectionCommitSelectOptions) => {
      const snap = commitSnapshotRef.current
      if (snap.disabled || snap.readOnly) {
        return
      }
      const { mode: currentMode, isDirty, committedValue } = snap
      const nextValid =
        isDraftValid !== undefined ? isDraftValid(nextValue) : true
      const willEmitCommittedChange =
        currentMode === "immediate" &&
        nextValid &&
        !isEqual(nextValue, committedValue)

      commit.actions.select(nextValue, options)
      if (
        currentMode === "staged" ||
        !nextValid ||
        (isDirty && !willEmitCommittedChange)
      ) {
        announce(nextValue)
      }
    },
    [announce, commit.actions, isDraftValid, isEqual],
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
      const nextValue = isPresetResolver(presetValue)
        ? presetValue(clickToday)
        : presetValue
      selectValue(nextValue)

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
      popupRef,
      initialFocus,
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
      initialFocus,
      isEqual,
      mode,
      popupRef,
      readOnly,
      registerTriggerElement,
      required,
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
    // Dirty commits announce via `handleCommitValueChange`; clean Apply commits
    // skip `onValueChange`, so announce explicitly here as well.
    if (!snap.isDirty && snap.canCommit) {
      announceCommitted()
    }
    commit.actions.commit()
  }, [announceCommitted, commit.actions])

  const handleFamilyClear = useCallback(() => {
    if (commitSnapshotRef.current.canClear) {
      announceClear()
    }
    commit.actions.clear()
  }, [announceClear, commit.actions])

  const handleFamilyReset = useCallback(() => {
    if (commitSnapshotRef.current.canReset) {
      announceReset()
    }
    commit.actions.reset()
  }, [announceReset, commit.actions])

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
                        inputRef={mergedStartProxyRef}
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
                        inputRef={mergedEndProxyRef}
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

export interface DatePickerRootSharedProps<
  TValue,
  TBreakpoint extends string = Breakpoint,
> {
  readonly id?: string | undefined
  readonly responsive?:
    ResponsiveOverlayInput<"popover", TBreakpoint> | undefined
  readonly value?: TValue | undefined
  readonly defaultValue?: TValue | undefined
  readonly resetValue?: TValue | undefined
  readonly onValueChange?: ((value: TValue) => boolean | void) | undefined
  readonly required?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly readOnly?: boolean | undefined
  readonly "aria-label"?: AriaAttributes["aria-label"]
  readonly "aria-labelledby"?: AriaAttributes["aria-labelledby"]
  readonly "aria-describedby"?: AriaAttributes["aria-describedby"]
  readonly "aria-invalid"?: AriaInvalidProp
  readonly form?: string | undefined
  readonly formValueFormat?: DatePickerFormValueFormat | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: ResponsivePopoverChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?: RefObject<ResponsivePopoverActions | null> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly modal?: ResponsiveModalProp<ResponsivePopoverSurface> | undefined
  readonly drawerProps?: ResponsivePopoverDrawerProps | undefined
  readonly sheetProps?: ResponsivePopoverSheetProps | undefined
  readonly month?: Date | undefined
  readonly defaultMonth?: Date | undefined
  readonly onMonthChange?: ((month: Date) => void) | undefined
  readonly locale?: Partial<Locale> | string | undefined
  readonly timeZone?: string | undefined
  readonly today?: Date | undefined
  readonly commitMode?: SelectionCommitInput | undefined
  readonly dismissPolicy?: StagedDismissPolicy | undefined
  readonly closeOnCommit?: boolean | undefined
  readonly closeOnSelect?: boolean | undefined
  readonly onCancel?:
    | ((draft: TValue, details?: SelectionCommitOpenChangeDetails) => void)
    | undefined
  readonly onDirtyDismissAttempt?:
    ((details: SelectionCommitOpenChangeDetails) => void) | undefined
  readonly getSelectionAnnouncement?: ((value: TValue) => string) | undefined
  readonly children?: ReactNode | undefined
}

export interface DatePickerRootBaseProps<
  TMode extends DatePickerMode = DatePickerMode,
  TBreakpoint extends string = Breakpoint,
> extends DatePickerRootSharedProps<
  DatePickerModeValueMap[TMode],
  TBreakpoint
> {
  readonly mode: TMode
  readonly isControlled: boolean
  readonly emptyValue: DatePickerModeValueMap[TMode]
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
    number | Readonly<Record<ResponsivePopoverSurface, number>>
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

interface WallYearMonth {
  readonly year: number
  /** 1-based calendar month (`1` .. `12`). */
  readonly month: number
}

function toWallYearMonth(
  date: Date | undefined,
  resolvedTimeZone: string | undefined,
): WallYearMonth | undefined {
  if (!isValidDate(date)) {
    return undefined
  }
  const parts = getWallDateTimeParts(date, resolvedTimeZone)
  return parts !== undefined
    ? { year: parts.year, month: parts.month }
    : undefined
}

function resolveWallYearMonthDate(
  year: number,
  month: number,
  resolvedTimeZone: string | undefined,
): Date {
  return resolveCivilDateInTimeZone(year, month, 1, resolvedTimeZone)
}

export function DatePickerRootBase<
  TMode extends DatePickerMode,
  TBreakpoint extends string = Breakpoint,
>({
  id,
  mode,
  responsive,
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
  modal,
  drawerProps,
  sheetProps,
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
}: DatePickerRootBaseProps<TMode, TBreakpoint>) {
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
    (nextOpen: boolean, details: ResponsivePopoverChangeEventDetails) => {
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
    const details =
      makeSyntheticOpenDetails<ResponsivePopoverChangeEventDetails>()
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
  const resolvedToday = useMemo(
    () =>
      getTodayInTimeZone(
        resolvedTimeZone,
        validTodayEpochMs !== undefined
          ? new Date(validTodayEpochMs)
          : undefined,
      ),
    [resolvedTimeZone, validTodayEpochMs],
  )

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
  // tuple above `ResponsivePickerShell` so it survives live Breakpoint Surface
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

  const handleCommitValueChange = useCallback((nextValue: TValue) => {
    const vetoResult = onValueChangeRef.current?.(nextValue)
    if (vetoResult === false) {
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

  const getCalendarInitialFocusTarget = useCallback(
    (popup: HTMLDivElement | null): HTMLElement | null => {
      if (popup === null) {
        return null
      }
      return popup.querySelector<HTMLElement>(
        '[data-slot="calendar"] button[tabindex="0"]',
      )
    },
    [],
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
      validToday,
    ],
  )

  return (
    <ResponsivePickerShell<TValue, TBreakpoint>
      id={id}
      responsive={responsive}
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
      modal={modal}
      drawerProps={drawerProps}
      sheetProps={sheetProps}
      commitMode={commitMode}
      defaultCommitMode={defaultCommitMode}
      dismissPolicy={dismissPolicy}
      closeOnCommit={closeOnCommit}
      closeOnSelect={closeOnSelect}
      isEqual={isEqual}
      isEmpty={isEmpty}
      isDraftValid={isDraftValid}
      canClear={required ? false : undefined}
      onCancel={handleSelectionCancel}
      onDirtyDismissAttempt={onDirtyDismissAttempt}
      getSelectionAnnouncement={getSelectionAnnouncement}
      liveRegionDataSlot="date-picker-live-region"
      getInitialFocusTarget={getCalendarInitialFocusTarget}
    >
      <DatePickerBaseBridge<TMode>
        staticConfig={bridgeStaticConfig}
        isControlled={isControlled}
        initialValue={initialValue}
        defaultValue={defaultValue}
        resetValue={resetValue}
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
        shellBridgeRef={shellBridgeRef}
      >
        {children}
      </DatePickerBaseBridge>
    </ResponsivePickerShell>
  )
}

export interface DatePickerTriggerBaseProps extends ResponsivePickerShellTriggerProps {
  readonly mode?: DatePickerMode | undefined
}

export function DatePickerTriggerBase({
  mode,
  disabled: disabledProp,
  "aria-invalid": ariaInvalidProp,
  "aria-required": ariaRequiredProp,
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  "aria-describedby": ariaDescribedByProp,
  ref,
  ...props
}: DatePickerTriggerBaseProps) {
  const meta = useDatePickerBaseMeta(mode)
  const mergedRef = useMergedRefs(meta.registerTriggerElement, ref)
  const resolvedAriaInvalid = ariaInvalidProp ?? meta.ariaInvalidProp
  // WAI-ARIA 1.2 / axe-core (`aria-allowed-attr`, WCAG 4.1.2) forbids
  // `aria-required` on `role="button"` triggers; auto-emit it only when the
  // trigger carries a role that permits `aria-required` (native `required`
  // lives on the committed-value `PickerFormField` proxy, and `data-required`
  // is always stamped on the trigger).
  const roleAllowsAriaRequired =
    typeof props.role === "string" &&
    ARIA_REQUIRED_ALLOWED_ROLES.has(props.role)
  const resolvedAriaRequired =
    ariaRequiredProp ??
    (meta.required && roleAllowsAriaRequired ? true : undefined)
  const resolvedAriaLabel = ariaLabelProp ?? meta.ariaLabel
  const resolvedAriaLabelledBy = ariaLabelledByProp ?? meta.ariaLabelledBy
  const resolvedAriaDescribedBy = ariaDescribedByProp ?? meta.ariaDescribedBy

  return (
    <ResponsivePickerShellTrigger
      ref={mergedRef}
      {...{
        [`data-date-${meta.mode === "range" ? "range-" : ""}picker-trigger`]:
          "",
      }}
      disabled={disabledProp ?? meta.disabled}
      data-readonly={meta.readOnly ? "" : undefined}
      data-required={meta.required ? "" : undefined}
      aria-required={resolvedAriaRequired}
      data-invalid={isAriaInvalidActive(resolvedAriaInvalid) ? "" : undefined}
      aria-invalid={resolvedAriaInvalid}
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

export interface DatePickerValueSharedProps<
  TValue,
  TFormatted = NonNullable<TValue>,
> extends Omit<ComponentProps<"span">, "children"> {
  readonly placeholder?: ReactNode | undefined
  readonly format?: ((value: TFormatted) => ReactNode) | undefined
  readonly formatOptions?: Intl.DateTimeFormatOptions | undefined
  readonly children?: ReactNode | ((value: TValue) => ReactNode) | undefined
}

export interface DatePickerValueBaseProps<
  TMode extends DatePickerMode,
  TFormatted = NonNullable<DatePickerModeValueMap[TMode]>,
> extends DatePickerValueSharedProps<
  DatePickerModeValueMap[TMode],
  TFormatted
> {
  readonly mode: TMode
  readonly dataSlot: string
  readonly hasValue: (
    value: DatePickerModeValueMap[TMode],
  ) => value is TFormatted & DatePickerModeValueMap[TMode]
  readonly defaultFormat: (
    value: TFormatted,
    options: DatePickerFormatOptions,
  ) => string
}

export function DatePickerValueBase<
  TMode extends DatePickerMode,
  TFormatted = NonNullable<DatePickerModeValueMap[TMode]>,
>({
  mode,
  dataSlot,
  hasValue,
  defaultFormat,
  placeholder,
  format,
  formatOptions,
  className,
  children,
  ...props
}: DatePickerValueBaseProps<TMode, TFormatted>) {
  const { state } = useDatePickerBase(mode)

  const formatDefault = useCallback(
    (value: TFormatted) =>
      defaultFormat(value, {
        locale: state.locale,
        timeZone: state.timeZone,
        formatOptions,
      }),
    [defaultFormat, formatOptions, state.locale, state.timeZone],
  )

  return (
    <PickerValue<DatePickerModeValueMap[TMode], TFormatted>
      dataSlot={dataSlot}
      open={state.open}
      placeholder={placeholder}
      hasValue={hasValue}
      format={format}
      defaultFormat={formatDefault}
      className={className}
      {...props}
    >
      {children}
    </PickerValue>
  )
}

export interface DatePickerContentBaseProps extends ResponsivePickerShellContentProps {
  readonly mode?: DatePickerMode | undefined
}

export function DatePickerContentBase({
  mode,
  ...props
}: DatePickerContentBaseProps) {
  useDatePickerBaseMeta(mode)
  return <ResponsivePickerShellContent {...props} />
}

export type DatePickerHeaderBaseProps = Omit<
  ResponsivePickerShellHeaderProps,
  "dataSlot" | "wrapperClassName"
>

export function DatePickerHeaderBase(props: DatePickerHeaderBaseProps) {
  useDatePickerBaseMeta()
  return <ResponsivePickerShellHeader {...props} />
}

export interface DatePickerTitleBaseProps extends ResponsivePickerShellTitleProps {
  readonly mode?: DatePickerMode | undefined
}

export function DatePickerTitleBase({
  mode,
  ...props
}: DatePickerTitleBaseProps) {
  useDatePickerBaseMeta(mode)
  return <ResponsivePickerShellTitle {...props} />
}

export interface DatePickerDescriptionBaseProps extends ResponsivePickerShellDescriptionProps {
  readonly mode?: DatePickerMode | undefined
}

export function DatePickerDescriptionBase({
  mode,
  ...props
}: DatePickerDescriptionBaseProps) {
  useDatePickerBaseMeta(mode)
  return <ResponsivePickerShellDescription {...props} />
}

export interface DatePickerCloseBaseProps extends ResponsivePickerShellCloseProps {
  readonly mode?: DatePickerMode | undefined
}

export function DatePickerCloseBase({
  mode,
  ...props
}: DatePickerCloseBaseProps) {
  useDatePickerBaseMeta(mode)
  return <ResponsivePickerShellClose {...props} />
}

export interface DatePickerPresetsBaseProps extends ComponentProps<"div"> {
  readonly layout?: PickerPresetsLayout | undefined
  readonly popoverPlacement?: PickerPresetsPopoverPlacement | undefined
}

export function DatePickerPresetsBase(props: DatePickerPresetsBaseProps) {
  useDatePickerBaseMeta()
  return <PickerPresets {...props} />
}

export interface DatePickerPresetBaseProps<TValue> extends Omit<
  PickerPresetProps<TValue>,
  | "dataSlot"
  | "value"
  | "resolveOnSelect"
  | "isActive"
  | "selectOptions"
  | "onSelectPreset"
> {
  readonly value: TValue | ((today: Date) => TValue)
}

export interface DatePickerModePresetBaseProps<
  TMode extends DatePickerMode,
> extends DatePickerPresetBaseProps<
  NonNullable<DatePickerModeValueMap[TMode]>
> {
  readonly mode: TMode
}

export function DatePickerPresetBase<TMode extends DatePickerMode>({
  mode,
  value,
  variant,
  size,
  disabled: disabledProp,
  onClick,
  className,
  ...props
}: DatePickerModePresetBaseProps<TMode>) {
  type TValue = DatePickerModeValueMap[TMode]

  const { state, actions, meta } = useDatePickerBase(mode)
  const commit = useSelectionCommitContext<TValue>()

  const resolvedPresetValue = isPresetResolver(value)
    ? value(state.resolvedToday)
    : value
  const isActive = meta.isValueEqual(resolvedPresetValue, commit.state.value)

  return (
    <PickerPreset<TValue>
      isActive={isActive}
      disabled={disabledProp ?? (state.disabled || state.readOnly)}
      onSelectPreset={() => {
        actions.applyPreset(value)
      }}
      variant={variant}
      size={size}
      onClick={onClick}
      className={className}
      {...props}
    />
  )
}

export type DatePickerCalendarSelectionProps = CalendarAdapterSelectionProps

export interface DatePickerCalendarAdapterProps extends DatePickerCalendarBaseProps {
  readonly selection: DatePickerCalendarSelectionProps
  readonly wrapperRef?: Ref<HTMLDivElement> | undefined
}

type DatePickerCalendarSurfaceFrameProps = Omit<
  CalendarAdapterProps,
  "adapted" | "numberOfMonths"
> & {
  readonly wrapperRef: Ref<HTMLDivElement>
  readonly numberOfMonthsProp: DatePickerCalendarBaseProps["numberOfMonths"]
  readonly defaultNumberOfMonths:
    number | Readonly<Record<ResponsivePopoverSurface, number>>
  readonly syncNumberOfMonths: (months: number | undefined) => void
}

function DatePickerCalendarSurfaceFrame({
  wrapperRef,
  numberOfMonthsProp,
  defaultNumberOfMonths,
  syncNumberOfMonths,
  ...calendarProps
}: DatePickerCalendarSurfaceFrameProps) {
  const surface = useDatePickerSurface()
  const isAdapted = surface !== "popover"
  const resolvedMonths = resolveNumberOfMonths(
    numberOfMonthsProp,
    surface,
    defaultNumberOfMonths,
  )

  useIsomorphicLayoutEffect(() => {
    syncNumberOfMonths(resolvedMonths)
    return () => {
      syncNumberOfMonths(undefined)
    }
  }, [resolvedMonths, syncNumberOfMonths])

  return (
    <ResponsivePickerScrollBody
      ref={wrapperRef}
      data-slot="date-picker-calendar"
      data-surface={surface}
      className={isAdapted ? "px-2 py-2" : "order-1"}
    >
      <CalendarAdapter
        {...calendarProps}
        adapted={isAdapted}
        numberOfMonths={resolvedMonths}
      />
    </ResponsivePickerScrollBody>
  )
}

/**
 * DatePickerBase-aware wrapper around props-driven `CalendarAdapter` that
 * resolves `numberOfMonths` per Surface, syncs it back for preset alignment,
 * and mounts `CalendarAdapter` inside `ResponsivePickerScrollBody` without
 * subscribing to volatile `open` or `surface` state.
 */
export const DatePickerCalendarAdapter = memo(
  function DatePickerCalendarAdapter({
    selection,
    numberOfMonths: numberOfMonthsProp,
    month: monthProp,
    onMonthChange: onMonthChangeProp,
    locale: localeProp,
    timeZone: timeZoneProp,
    today: todayProp,
    disabled: disabledProp,
    ref,
    wrapperRef,
    ...props
  }: DatePickerCalendarAdapterProps) {
    const calendarState = useDatePickerCalendarState()
    const actions = useDatePickerBaseActions()
    const meta = useDatePickerBaseMeta()

    const resolvedLocale = localeProp ?? calendarState.calendarLocale
    const resolvedTimeZone = normalizeTimeZone(
      timeZoneProp ?? calendarState.timeZone,
    )
    const resolvedDisabled = calendarState.disabled ? true : disabledProp

    const { setMonth, syncNumberOfMonths } = actions
    const mergedWrapperRef = useMergedRefs(wrapperRef, ref)

    const handleMonthChange = useCallback(
      (nextMonth: Date) => {
        setMonth(nextMonth, resolvedTimeZone)
        onMonthChangeProp?.(nextMonth)
      },
      [onMonthChangeProp, resolvedTimeZone, setMonth],
    )

    const effectiveTodayInput = todayProp ?? calendarState.today
    const effectiveTodayInputEpochMs = isValidDate(effectiveTodayInput)
      ? effectiveTodayInput.getTime()
      : undefined
    const stableToday = useMemo(
      () =>
        effectiveTodayInputEpochMs !== undefined
          ? new Date(effectiveTodayInputEpochMs)
          : undefined,
      [effectiveTodayInputEpochMs],
    )

    const hasTodayOverride =
      todayProp !== undefined || timeZoneProp !== undefined
    const effectiveResolvedToday = useMemo(() => {
      if (!hasTodayOverride) {
        return calendarState.resolvedToday
      }
      return getTodayInTimeZone(resolvedTimeZone, stableToday)
    }, [
      calendarState.resolvedToday,
      hasTodayOverride,
      resolvedTimeZone,
      stableToday,
    ])

    const monthPropEpochMs = isValidDate(monthProp)
      ? monthProp.getTime()
      : undefined
    const effectiveMonth = useMemo(() => {
      if (monthPropEpochMs !== undefined) {
        return (
          startOfMonthInTimeZone(
            new Date(monthPropEpochMs),
            resolvedTimeZone,
          ) ?? calendarState.month
        )
      }
      if (
        timeZoneProp !== undefined &&
        resolvedTimeZone !== calendarState.timeZone
      ) {
        const wallMonth = toWallYearMonth(
          calendarState.month,
          calendarState.timeZone,
        )
        if (wallMonth !== undefined) {
          return resolveCivilDateInTimeZone(
            wallMonth.year,
            wallMonth.month,
            1,
            resolvedTimeZone,
          )
        }
      }
      return calendarState.month
    }, [
      calendarState.month,
      calendarState.timeZone,
      monthPropEpochMs,
      resolvedTimeZone,
      timeZoneProp,
    ])

    return (
      <DatePickerCalendarSurfaceFrame
        {...props}
        wrapperRef={mergedWrapperRef}
        numberOfMonthsProp={numberOfMonthsProp}
        defaultNumberOfMonths={meta.defaultNumberOfMonths}
        syncNumberOfMonths={syncNumberOfMonths}
        disabled={resolvedDisabled}
        selection={selection}
        month={effectiveMonth}
        onMonthChange={handleMonthChange}
        locale={resolvedLocale}
        timeZone={resolvedTimeZone}
        today={stableToday}
        resolvedToday={effectiveResolvedToday}
      />
    )
  },
)

export type DatePickerFooterBaseProps = PickerFooterProps
export type DatePickerActionBaseProps = PickerActionProps

export const DatePickerApplyBase = PickerApply
export const DatePickerClearBase = PickerClear
export const DatePickerResetBase = PickerReset
export const DatePickerCancelBase = PickerCancel
export const DatePickerFooterBase = PickerFooter
