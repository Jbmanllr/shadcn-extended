"use client"

import {
  createContext,
  use,
  useCallback,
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
  PickerPreset,
  PickerPresets,
  PickerReset,
  PickerValue,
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
  type SelectionCommitSurfaceKind,
  type StagedDismissPolicy,
} from "@/components/ui/selection-commit"
import {
  getTodayInTimeZone,
  startOfMonthInTimeZone,
  type DatePickerFormatOptions,
} from "@/lib/calendar-date-helpers"
import {
  isPresetResolver,
  resolveNumberOfMonths,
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
import type {
  Breakpoint,
  EdgeDirection,
  ResponsiveModalProp,
  ResponsiveOverlayInput,
} from "@/lib/responsive-engine"

export interface DatePickerBaseState {
  readonly surface: ResponsivePopoverSurface
  readonly edge: EdgeDirection | undefined
  readonly open: boolean
  readonly month: Date
  readonly locale: Partial<Locale> | undefined
  readonly timeZone: string | undefined
  readonly today: Date | undefined
  readonly resolvedToday: Date
  readonly required: boolean
}

export interface DatePickerBaseActions<TValue = unknown> {
  readonly setMonth: (nextMonth: Date) => void
  readonly select: (nextValue: TValue) => void
  readonly applyPreset: (
    presetValue: TValue | ((today: Date) => TValue),
  ) => void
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
  readonly mode: TMode
  readonly emptyValue: TValue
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
  readonly mode: TMode
  readonly emptyValue: DatePickerModeValueMap[TMode]
  readonly initialValue: DatePickerModeValueMap[TMode]
  readonly defaultValue: DatePickerModeValueMap[TMode] | undefined
  readonly resetValue: DatePickerModeValueMap[TMode] | undefined
  readonly required: boolean
  readonly month: Date
  readonly onMonthChange: (nextMonth: Date) => void
  readonly locale: Partial<Locale> | undefined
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
  mode,
  emptyValue,
  initialValue,
  defaultValue,
  resetValue,
  required,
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

  const commitSnapshotRef = useRef<{
    surface: ResponsivePopoverSurface
    mode: SelectionCommitMode
    isDirty: boolean
    committedValue: TValue
    resetValue: TValue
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
  })

  useIsomorphicLayoutEffect(() => {
    const snap = commitSnapshotRef.current
    snap.surface = surface
    snap.mode = commit.state.mode
    snap.isDirty = commit.state.isDirty
    snap.committedValue = commit.state.committedValue
    snap.resetValue = commit.state.resetValue

    const bridge = shellBridgeRef.current
    bridge.announceValue = shell.actions.announceValue
    bridge.committedValue = commit.state.committedValue
  }, [
    commit.state.committedValue,
    commit.state.isDirty,
    commit.state.mode,
    commit.state.resetValue,
    shell.actions.announceValue,
    shellBridgeRef,
    surface,
  ])

  const announce = shell.actions.announceValue

  const selectValue = useCallback(
    (nextValue: TValue) => {
      const {
        mode: currentMode,
        isDirty,
        committedValue,
      } = commitSnapshotRef.current
      const nextValid =
        isDraftValid !== undefined ? isDraftValid(nextValue) : true
      const willEmitCommittedChange =
        currentMode === "immediate" &&
        nextValid &&
        !isEqual(nextValue, committedValue)

      commit.actions.select(nextValue)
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

  const applyPreset = useCallback(
    (presetValue: TValue | ((today: Date) => TValue)) => {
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

  const baseState = useMemo<DatePickerBaseState>(
    () => ({
      surface,
      edge,
      open: shell.state.open,
      month,
      locale,
      timeZone,
      today,
      resolvedToday,
      required,
    }),
    [
      edge,
      locale,
      month,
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
      applyPreset,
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
      onMonthChange,
      selectValue,
      shell.actions.requestClose,
      syncNumberOfMonths,
    ],
  )

  const baseMeta = useMemo<DatePickerBaseMeta<TValue, TMode>>(
    () => ({
      mode,
      emptyValue,
      popupRef,
      initialFocus,
      defaultNumberOfMonths,
      isValueEqual: isEqual,
    }),
    [defaultNumberOfMonths, emptyValue, initialFocus, isEqual, mode, popupRef],
  )

  const baseContextValue = useMemo<DatePickerBaseContextValue<TValue, TMode>>(
    () => ({
      state: baseState,
      actions: baseActions,
      meta: baseMeta,
    }),
    [baseActions, baseMeta, baseState],
  )

  return (
    <DatePickerBaseMetaContext value={baseMeta as AnyDatePickerBaseMeta}>
      <DatePickerBaseContext
        value={baseContextValue as AnyDatePickerBaseContextValue}
      >
        {children}
      </DatePickerBaseContext>
    </DatePickerBaseMetaContext>
  )
}

export interface DatePickerRootSharedProps<
  TValue,
  TBreakpoint extends string = Breakpoint,
> {
  readonly responsive?:
    ResponsiveOverlayInput<"popover", TBreakpoint> | undefined
  readonly value?: TValue | undefined
  readonly defaultValue?: TValue | undefined
  readonly resetValue?: TValue | undefined
  readonly onValueChange?: ((value: TValue) => void) | undefined
  readonly required?: boolean | undefined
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
  readonly modal?: ResponsiveModalProp<ResponsivePopoverSurface> | undefined
  readonly drawerProps?: ResponsivePopoverDrawerProps | undefined
  readonly sheetProps?: ResponsivePopoverSheetProps | undefined
  readonly month?: Date | undefined
  readonly defaultMonth?: Date | undefined
  readonly onMonthChange?: ((month: Date) => void) | undefined
  readonly locale?: Partial<Locale> | undefined
  readonly timeZone?: string | undefined
  readonly today?: Date | undefined
  readonly commitMode?: SelectionCommitInput | undefined
  readonly dismissPolicy?: StagedDismissPolicy | undefined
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
  mode,
  responsive,
  value,
  defaultValue,
  resetValue,
  isControlled,
  emptyValue,
  onValueChange,
  required = false,
  open,
  defaultOpen = false,
  onOpenChange,
  onOpenChangeComplete,
  actionsRef,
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
  const [uncontrolledWallMonth, setUncontrolledWallMonth] =
    useState<WallYearMonth>(() => {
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
      responsive={responsive}
      value={value}
      defaultValue={defaultValue}
      resetValue={resetValue}
      isControlled={isControlled}
      emptyValue={emptyValue}
      onValueChange={handleCommitValueChange}
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={onOpenChangeComplete}
      actionsRef={actionsRef}
      modal={modal}
      drawerProps={drawerProps}
      sheetProps={sheetProps}
      commitMode={commitMode}
      defaultCommitMode={defaultCommitMode}
      dismissPolicy={dismissPolicy}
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
        mode={mode}
        emptyValue={emptyValue}
        initialValue={initialValue}
        defaultValue={defaultValue}
        resetValue={resetValue}
        required={required}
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
  ...props
}: DatePickerTriggerBaseProps) {
  const meta = useDatePickerBaseMeta(mode)

  return (
    <ResponsivePickerShellTrigger
      {...getDatePickerPartAttr(meta.mode, "trigger")}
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
  ref,
  wrapperRef,
  ...props
}: DatePickerCalendarAdapterProps) {
  const { state, actions, meta } = useDatePickerBase()
  const isAdapted = state.surface !== "popover"
  const resolvedLocale = localeProp ?? state.locale
  const resolvedTimeZone = normalizeTimeZone(timeZoneProp ?? state.timeZone)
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
  onClick,
  ...props
}: DatePickerActionBaseProps) {
  const { actions } = useDatePickerBase()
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

  return <PickerApply onClick={handleClick} {...props} />
}

export function DatePickerClearBase({
  disabled,
  onClick,
  ...props
}: DatePickerActionBaseProps) {
  const { actions } = useDatePickerBase()
  const commit = useSelectionCommitContext()

  const handleClick: DatePickerActionBaseProps["onClick"] = (event) => {
    onClick?.(event)
    if (!event.defaultPrevented && commit.state.canClear) {
      actions.announceClear()
    }
  }

  return (
    <PickerClear
      disabled={disabled ?? !commit.state.canClear}
      onClick={handleClick}
      {...props}
    />
  )
}

export function DatePickerResetBase({
  onClick,
  ...props
}: DatePickerActionBaseProps) {
  const { actions } = useDatePickerBase()
  const commit = useSelectionCommitContext()

  const handleClick: DatePickerActionBaseProps["onClick"] = (event) => {
    onClick?.(event)
    if (!event.defaultPrevented && commit.state.canReset) {
      actions.announceReset()
    }
  }

  return <PickerReset onClick={handleClick} {...props} />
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
