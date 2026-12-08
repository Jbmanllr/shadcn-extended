"use client"

import {
  createContext,
  use,
  useMemo,
  type AriaAttributes,
  type RefObject,
} from "react"
import type { DateRange, Locale } from "react-day-picker"

import type { PickerInitialFocusFn } from "@/components/ui/responsive-picker-frame"
import type { ResponsivePopoverSurface } from "@/components/ui/responsive-popover"
import {
  useSelectionCommitContext,
  type SelectionCommitMode,
  type SelectionCommitSelectOptions,
} from "@/components/ui/selection-commit"
import { resolveCivilDateInTimeZone } from "@/lib/calendar-date-helpers"
import type {
  DatePickerFormValueFormat,
  DatePickerMode,
  DatePickerModeValueMap,
} from "@/lib/date-picker-helpers"
import { getWallDateTimeParts, isValidDate } from "@shadcn-extended/time/dst"
import type { EdgeDirection } from "@/lib/runtime-primitives"

export type { DatePickerFormValueFormat }
export type DatePickerLocale = Partial<Locale> | string | undefined

export type AriaInvalidProp =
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

export type AnyDatePickerBaseMeta =
  | DatePickerBaseMeta<Date | undefined, "single">
  | DatePickerBaseMeta<DateRange | undefined, "range">

export type AnyDatePickerBaseActions =
  | DatePickerBaseActions<Date | undefined>
  | DatePickerBaseActions<DateRange | undefined>

export interface DatePickerCalendarContextValue {
  readonly month: Date
  readonly calendarLocale: Partial<Locale> | undefined
  readonly timeZone: string | undefined
  readonly today: Date | undefined
  readonly resolvedToday: Date
  readonly disabled: boolean
}

export const DatePickerBaseMetaContext =
  createContext<AnyDatePickerBaseMeta | null>(null)

export const DatePickerBaseActionsContext =
  createContext<AnyDatePickerBaseActions | null>(null)

export const DatePickerCalendarContext =
  createContext<DatePickerCalendarContextValue | null>(null)

export const DatePickerSurfaceContext =
  createContext<ResponsivePopoverSurface | null>(null)

export const DatePickerSelectionValueContext = createContext<unknown>(undefined)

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

export function useDatePickerCalendarState(): DatePickerCalendarContextValue {
  const calendarState = use(DatePickerCalendarContext)
  if (calendarState === null) {
    throw new Error(
      "Date picker compound components must be used within a ResponsiveDatePicker or ResponsiveDateRangePicker root.",
    )
  }
  return calendarState
}

export function useDatePickerSurface(): ResponsivePopoverSurface {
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

export const DatePickerBaseContext =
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

export interface WallYearMonth {
  readonly year: number
  /** 1-based calendar month (`1` .. `12`). */
  readonly month: number
}

export function toWallYearMonth(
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

export function resolveWallYearMonthDate(
  year: number,
  month: number,
  resolvedTimeZone: string | undefined,
): Date {
  return resolveCivilDateInTimeZone(year, month, 1, resolvedTimeZone)
}
