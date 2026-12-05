"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { TZDate, type DateRange, type Locale } from "react-day-picker"

import {
  CalendarAdapter,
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
  PickerValue,
  usePickerFormField,
  usePickerShell,
  type PickerActionProps,
  type PickerFooterProps,
  type PickerPresetProps,
  type PickerPresetsLayout,
  type PickerPresetsPopoverPlacement,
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
  resolveWallDateTime,
} from "@/lib/datetime-helpers"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"
import {
  warnDevOnce,
  type Breakpoint,
  type EdgeDirection,
  type ResponsiveModalProp,
  type ResponsiveOverlayInput,
} from "@/lib/responsive-engine"

export type { DatePickerFormValueFormat }
export type DatePickerLocale = Partial<Locale> | string | undefined

const INCOMPLETE_DATE_RANGE_ERROR = "Select both a start and end date."
const warnedDateRangeMisuse = new Set<string>()

type AriaInvalidProp =
  boolean | "true" | "false" | "grammar" | "spelling" | undefined

function isAriaInvalidActive(value: AriaInvalidProp): boolean {
  return (
    value === true ||
    value === "true" ||
    value === "grammar" ||
    value === "spelling"
  )
}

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
  readonly setMonth: (nextMonth: Date) => void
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

const DatePickerBaseMetaContext = createContext<AnyDatePickerBaseMeta | null>(
  null,
)

function useDatePickerBaseMeta(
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

interface DatePickerShellBridge<TValue> {
  announceValue: (nextValue: TValue) => void
  committedValue: TValue
}

interface DatePickerBaseBridgeProps<TMode extends DatePickerMode> {
  readonly id: string | undefined
  readonly mode: TMode
  readonly isControlled: boolean
  readonly emptyValue: DatePickerModeValueMap[TMode]
  readonly initialValue: DatePickerModeValueMap[TMode]
  readonly defaultValue: DatePickerModeValueMap[TMode] | undefined
  readonly resetValue: DatePickerModeValueMap[TMode] | undefined
  readonly required: boolean
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly ariaInvalidProp: AriaInvalidProp
  readonly form: string | undefined
  readonly formValueFormat: DatePickerFormValueFormat
  readonly name: string | undefined
  readonly inputRef: Ref<HTMLInputElement> | undefined
  readonly startName: string | undefined
  readonly endName: string | undefined
  readonly startInputRef: Ref<HTMLInputElement> | undefined
  readonly endInputRef: Ref<HTMLInputElement> | undefined
  readonly onValueChange:
    ((value: DatePickerModeValueMap[TMode]) => void) | undefined
  readonly onResetUncontrolledMonth: (
    nextValue: DatePickerModeValueMap[TMode],
  ) => void
  readonly onRequestOpen: () => void
  readonly month: Date
  readonly onMonthChange: (nextMonth: Date) => void
  readonly locale: Partial<Locale> | string | undefined
  readonly timeZone: string | undefined
  readonly today: Date | undefined
  readonly resolvedToday: Date
  readonly numberOfMonthsRef: RefObject<number | undefined>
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
  readonly shellBridgeRef: RefObject<
    DatePickerShellBridge<DatePickerModeValueMap[TMode]>
  >
  readonly children?: ReactNode | undefined
}

function DatePickerBaseBridge<TMode extends DatePickerMode>({
  id,
  mode,
  isControlled,
  emptyValue,
  initialValue,
  defaultValue,
  resetValue,
  required,
  disabled,
  readOnly,
  ariaInvalidProp,
  form,
  formValueFormat,
  name,
  inputRef,
  startName,
  endName,
  startInputRef,
  endInputRef,
  onValueChange,
  onResetUncontrolledMonth,
  onRequestOpen,
  month,
  onMonthChange,
  locale,
  timeZone,
  today,
  resolvedToday,
  numberOfMonthsRef,
  defaultNumberOfMonths,
  isEqual,
  isDraftValid,
  resolvePresetMonth,
  shellBridgeRef,
  children,
}: DatePickerBaseBridgeProps<TMode>) {
  type TValue = DatePickerModeValueMap[TMode]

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

  const commitSnapshotRef = useRef<{
    surface: ResponsivePopoverSurface
    mode: SelectionCommitMode
    isDirty: boolean
    committedValue: TValue
    resetValue: TValue
    disabled: boolean
    readOnly: boolean
    onValueChange: ((value: TValue) => void) | undefined
    onResetUncontrolledMonth: (nextValue: TValue) => void
    onRequestOpen: () => void
  }>({
    surface,
    mode: "immediate",
    isDirty: false,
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
    const snap = commitSnapshotRef.current
    snap.surface = surface
    snap.mode = commit.state.mode
    snap.isDirty = commit.state.isDirty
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
    commit.state.committedValue,
    commit.state.isDirty,
    commit.state.mode,
    commit.state.resetValue,
    disabled,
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

  useIsomorphicLayoutEffect(() => {
    if (mode !== "range") {
      return
    }
    if (
      !isCommittedRangeComplete &&
      (isCommittedRangePartial || isActiveRangePartial)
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
    disabled,
    form,
    isActiveRangePartial,
    isCommittedRangeComplete,
    isCommittedRangePartial,
    mode,
    readOnly,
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
      const changed = !isEqual(nextValue, snap.committedValue)
      shell.actions.setCommittedValue(nextValue)
      if (changed) {
        snap.onValueChange?.(nextValue)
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
      ariaInvalidProp,
      registerTriggerElement,
      popupRef,
      initialFocus,
      defaultNumberOfMonths,
      isValueEqual: isEqual,
    }),
    [
      ariaInvalidProp,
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

  return (
    <DatePickerBaseMetaContext value={baseMeta as AnyDatePickerBaseMeta}>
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
              inputRef={mergedEndProxyRef}
              focusTargetRef={focusTargetRef}
              dataSlot="date-range-picker-field-to"
            />
          </>
        )}
      </DatePickerBaseContext>
    </DatePickerBaseMetaContext>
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
  readonly onValueChange?: ((value: TValue) => void) | undefined
  readonly required?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly readOnly?: boolean | undefined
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
  const resolved = resolveWallDateTime(
    {
      year,
      month,
      day: 1,
      hour: 0,
      minute: 0,
      second: 0,
      millisecond: 0,
    },
    { timeZone: resolvedTimeZone, disambiguation: "compatible" },
  )
  if (resolved.epochMs !== undefined) {
    return resolvedTimeZone !== undefined
      ? new TZDate(resolved.epochMs, resolvedTimeZone)
      : new Date(resolved.epochMs)
  }
  return new Date(year, month - 1, 1)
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
    const rawDetails = {
      reason: "none",
      isCanceled: false,
      cancel() {
        rawDetails.isCanceled = true
      },
    }
    const details = rawDetails as unknown as ResponsivePopoverChangeEventDetails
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
  const todayAnchor = getTodayInTimeZone(resolvedTimeZone, validToday)
  const resolvedTodayTime = todayAnchor.getTime()
  const resolvedToday = useMemo(
    () =>
      resolvedTimeZone !== undefined
        ? new TZDate(resolvedTodayTime, resolvedTimeZone)
        : new Date(resolvedTodayTime),
    [resolvedTimeZone, resolvedTodayTime],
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
      toWallYearMonth(todayAnchor, resolvedTimeZone) ?? {
        year: todayAnchor.getFullYear(),
        month: todayAnchor.getMonth() + 1,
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
    (nextMonth: Date) => {
      const wallMonth = toWallYearMonth(nextMonth, resolvedTimeZone)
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

  const handleCommitValueChange = useCallback(
    (nextValue: TValue) => {
      onValueChange?.(nextValue)
      shellBridgeRef.current.announceValue(nextValue)
    },
    [onValueChange],
  )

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
        id={id}
        mode={mode}
        isControlled={isControlled}
        emptyValue={emptyValue}
        initialValue={initialValue}
        defaultValue={defaultValue}
        resetValue={resetValue}
        required={required}
        disabled={disabled}
        readOnly={readOnly}
        ariaInvalidProp={ariaInvalidProp}
        form={form}
        formValueFormat={formValueFormat}
        name={name}
        inputRef={inputRef}
        startName={startName}
        endName={endName}
        startInputRef={startInputRef}
        endInputRef={endInputRef}
        onValueChange={onValueChange}
        onResetUncontrolledMonth={handleResetUncontrolledMonth}
        onRequestOpen={handleRequestOpen}
        month={month}
        onMonthChange={handleMonthChange}
        locale={locale}
        timeZone={resolvedTimeZone}
        today={validToday}
        resolvedToday={resolvedToday}
        numberOfMonthsRef={numberOfMonthsRef}
        defaultNumberOfMonths={defaultNumberOfMonths}
        isEqual={isEqual}
        isDraftValid={isDraftValid}
        resolvePresetMonth={resolvePresetMonth}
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

function getDatePickerPartAttr(
  mode: DatePickerMode,
  part: "trigger" | "content" | "title" | "description" | "close",
): Readonly<Record<string, string>> {
  return {
    [`data-date-${mode === "range" ? "range-" : ""}picker-${part}`]: "",
  }
}

export function DatePickerTriggerBase({
  mode,
  disabled: disabledProp,
  "aria-invalid": ariaInvalidProp,
  ref,
  ...props
}: DatePickerTriggerBaseProps) {
  const meta = useDatePickerBaseMeta(mode)
  const mergedRef = useMergedRefs(meta.registerTriggerElement, ref)
  const resolvedDisabled = disabledProp ?? meta.disabled
  const resolvedAriaInvalid = ariaInvalidProp ?? meta.ariaInvalidProp
  const isInvalid = isAriaInvalidActive(resolvedAriaInvalid)

  return (
    <ResponsivePickerShellTrigger
      ref={mergedRef}
      {...getDatePickerPartAttr(meta.mode, "trigger")}
      disabled={resolvedDisabled}
      data-readonly={meta.readOnly ? "" : undefined}
      data-required={meta.required ? "" : undefined}
      data-invalid={isInvalid ? "" : undefined}
      aria-invalid={resolvedAriaInvalid}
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
  align = "start",
  sideOffset = 4,
  initialFocus,
  className,
  innerClassName,
  ref,
  children,
  ...props
}: DatePickerContentBaseProps) {
  const meta = useDatePickerBaseMeta(mode)

  return (
    <ResponsivePickerShellContent
      ref={ref}
      {...getDatePickerPartAttr(meta.mode, "content")}
      align={align}
      sideOffset={sideOffset}
      initialFocus={initialFocus}
      className={className}
      innerClassName={innerClassName}
      {...props}
    >
      {children}
    </ResponsivePickerShellContent>
  )
}

export type DatePickerHeaderBaseProps = Omit<
  ResponsivePickerShellHeaderProps,
  "dataSlot" | "wrapperClassName"
>

export function DatePickerHeaderBase({
  className,
  ...props
}: DatePickerHeaderBaseProps) {
  useDatePickerBaseMeta()

  return (
    <ResponsivePickerShellHeader
      dataSlot="date-picker-header"
      className={className}
      {...props}
    />
  )
}

export interface DatePickerTitleBaseProps extends ResponsivePickerShellTitleProps {
  readonly mode?: DatePickerMode | undefined
}

export function DatePickerTitleBase({
  mode,
  ...props
}: DatePickerTitleBaseProps) {
  const meta = useDatePickerBaseMeta(mode)

  return (
    <ResponsivePickerShellTitle
      {...getDatePickerPartAttr(meta.mode, "title")}
      {...props}
    />
  )
}

export interface DatePickerDescriptionBaseProps extends ResponsivePickerShellDescriptionProps {
  readonly mode?: DatePickerMode | undefined
}

export function DatePickerDescriptionBase({
  mode,
  ...props
}: DatePickerDescriptionBaseProps) {
  const meta = useDatePickerBaseMeta(mode)

  return (
    <ResponsivePickerShellDescription
      {...getDatePickerPartAttr(meta.mode, "description")}
      {...props}
    />
  )
}

export interface DatePickerCloseBaseProps extends ResponsivePickerShellCloseProps {
  readonly mode?: DatePickerMode | undefined
}

export function DatePickerCloseBase({
  mode,
  ...props
}: DatePickerCloseBaseProps) {
  const meta = useDatePickerBaseMeta(mode)

  return (
    <ResponsivePickerShellClose
      {...getDatePickerPartAttr(meta.mode, "close")}
      {...props}
    />
  )
}

export interface DatePickerPresetsBaseProps extends ComponentProps<"div"> {
  readonly layout?: PickerPresetsLayout | undefined
  readonly popoverPlacement?: PickerPresetsPopoverPlacement | undefined
}

export function DatePickerPresetsBase({
  layout = "auto",
  popoverPlacement = "side",
  role = "group",
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  children,
  ...props
}: DatePickerPresetsBaseProps) {
  useDatePickerBaseMeta()

  return (
    <PickerPresets
      dataSlot="date-picker-presets"
      layout={layout}
      popoverPlacement={popoverPlacement}
      role={role}
      aria-label={ariaLabel ?? (ariaLabelledBy ? undefined : "Date presets")}
      aria-labelledby={ariaLabelledBy}
      className={className}
      {...props}
    >
      {children}
    </PickerPresets>
  )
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
      dataSlot="date-picker-preset"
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

/**
 * DatePickerBase-aware wrapper around props-driven `CalendarAdapter` that
 * resolves `numberOfMonths` per Surface, syncs it back for preset alignment,
 * and mounts `CalendarAdapter` inside `ResponsivePickerScrollBody`.
 */
export function DatePickerCalendarAdapter({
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
  const { state, actions, meta } = useDatePickerBase()
  const isAdapted = state.surface !== "popover"
  const resolvedLocale = localeProp ?? state.calendarLocale
  const resolvedTimeZone = normalizeTimeZone(timeZoneProp ?? state.timeZone)
  const resolvedDisabled = state.disabled ? true : disabledProp
  const resolvedMonths = resolveNumberOfMonths(
    numberOfMonthsProp,
    state.surface,
    meta.defaultNumberOfMonths,
  )

  const { setMonth, syncNumberOfMonths } = actions
  const mergedWrapperRef = useMergedRefs(wrapperRef, ref)

  useIsomorphicLayoutEffect(() => {
    syncNumberOfMonths(resolvedMonths)
    return () => {
      syncNumberOfMonths(undefined)
    }
  }, [resolvedMonths, syncNumberOfMonths])

  const handleMonthChange = useCallback(
    (nextMonth: Date) => {
      setMonth(nextMonth)
      onMonthChangeProp?.(nextMonth)
    },
    [onMonthChangeProp, setMonth],
  )

  const effectiveTodayInput = todayProp ?? state.today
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

  const hasTodayOverride = todayProp !== undefined || timeZoneProp !== undefined
  const overrideTodayAnchor = hasTodayOverride
    ? getTodayInTimeZone(resolvedTimeZone, stableToday)
    : undefined
  const overrideTodayEpochMs = overrideTodayAnchor?.getTime()
  const effectiveResolvedToday = useMemo(() => {
    if (!hasTodayOverride || overrideTodayEpochMs === undefined) {
      return state.resolvedToday
    }
    return resolvedTimeZone !== undefined
      ? new TZDate(overrideTodayEpochMs, resolvedTimeZone)
      : new Date(overrideTodayEpochMs)
  }, [
    hasTodayOverride,
    overrideTodayEpochMs,
    resolvedTimeZone,
    state.resolvedToday,
  ])

  const monthPropEpochMs = isValidDate(monthProp)
    ? monthProp.getTime()
    : undefined
  const effectiveMonth = useMemo(() => {
    if (monthPropEpochMs === undefined) {
      return state.month
    }
    return (
      startOfMonthInTimeZone(new Date(monthPropEpochMs), resolvedTimeZone) ??
      state.month
    )
  }, [monthPropEpochMs, resolvedTimeZone, state.month])

  return (
    <ResponsivePickerScrollBody
      ref={mergedWrapperRef}
      data-slot="date-picker-calendar"
      data-surface={state.surface}
      className={isAdapted ? "px-2 py-2" : "order-1"}
    >
      <CalendarAdapter
        {...props}
        disabled={resolvedDisabled}
        selection={selection}
        adapted={isAdapted}
        numberOfMonths={resolvedMonths}
        month={effectiveMonth}
        onMonthChange={handleMonthChange}
        locale={resolvedLocale}
        timeZone={resolvedTimeZone}
        today={stableToday}
        resolvedToday={effectiveResolvedToday}
      />
    </ResponsivePickerScrollBody>
  )
}

export type DatePickerFooterBaseProps = PickerFooterProps

export type DatePickerActionBaseProps = PickerActionProps

export function DatePickerApplyBase({
  disabled,
  onClick,
  ...props
}: DatePickerActionBaseProps) {
  const { state, actions } = useDatePickerBase()
  const commit = useSelectionCommitContext()

  const handleClick: DatePickerActionBaseProps["onClick"] = (event) => {
    onClick?.(event)
    // Dirty commits announce via `handleCommitValueChange`; clean Apply commits
    // skip `onValueChange`, so announce explicitly here as well.
    if (
      !event.defaultPrevented &&
      !commit.state.isDirty &&
      commit.state.canCommit
    ) {
      actions.announceCommitted()
    }
  }

  return (
    <PickerApply
      disabled={disabled ?? (state.disabled || state.readOnly || undefined)}
      onClick={handleClick}
      {...props}
    />
  )
}

export function DatePickerClearBase({
  disabled,
  onClick,
  ...props
}: DatePickerActionBaseProps) {
  const { state, actions } = useDatePickerBase()
  const commit = useSelectionCommitContext()

  const handleClick: DatePickerActionBaseProps["onClick"] = (event) => {
    onClick?.(event)
    if (!event.defaultPrevented && commit.state.canClear) {
      actions.announceClear()
    }
  }

  return (
    <PickerClear
      disabled={
        disabled ?? (state.disabled || state.readOnly || !commit.state.canClear)
      }
      onClick={handleClick}
      {...props}
    />
  )
}

export function DatePickerResetBase({
  disabled,
  onClick,
  ...props
}: DatePickerActionBaseProps) {
  const { state, actions } = useDatePickerBase()
  const commit = useSelectionCommitContext()

  const handleClick: DatePickerActionBaseProps["onClick"] = (event) => {
    onClick?.(event)
    if (!event.defaultPrevented && commit.state.canReset) {
      actions.announceReset()
    }
  }

  return (
    <PickerReset
      disabled={disabled ?? (state.disabled || state.readOnly || undefined)}
      onClick={handleClick}
      {...props}
    />
  )
}

export function DatePickerCancelBase({
  onClick,
  ...props
}: DatePickerActionBaseProps) {
  const { actions } = useDatePickerBase()

  const handleClick: DatePickerActionBaseProps["onClick"] = (event) => {
    onClick?.(event)
    if (!event.defaultPrevented) {
      actions.announceCommitted()
    }
  }

  return <PickerCancel onClick={handleClick} {...props} />
}

const DEFAULT_DATE_PICKER_FOOTER_ACTIONS = (
  <>
    <DatePickerClearBase className="me-auto" />
    <DatePickerApplyBase />
  </>
)

export function DatePickerFooterBase({
  className,
  children,
  ...props
}: DatePickerFooterBaseProps) {
  return (
    <PickerFooter className={className} {...props}>
      {children ?? DEFAULT_DATE_PICKER_FOOTER_ACTIONS}
    </PickerFooter>
  )
}
