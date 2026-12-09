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
import type { SysthemePopoverSurface } from "@/components/ui/systheme-popover"
import {
  useSelectionCommitContext,
  type SelectionCommitMode,
  type SelectionCommitSelectOptions,
} from "@/components/ui/selection-commit"
import {
  getTodayInTimeZone,
  resolveCivilDateInTimeZone,
} from "@/lib/calendar-date-helpers"
import type {
  DatePickerFormValueFormat,
  DatePickerMode,
  DatePickerModeValueMap,
} from "@/lib/date-picker-helpers"
import {
  getWallDateTimeParts,
  isValidDate,
  resolveWallDateTime,
} from "@systheme/time/dst"
import { NOOP, type EdgeDirection } from "@/lib/runtime-primitives"

export type { DatePickerFormValueFormat }
export type DatePickerLocale = Partial<Locale> | string | undefined

export type AriaInvalidProp =
  boolean | "true" | "false" | "grammar" | "spelling" | undefined

export interface DatePickerBaseState {
  readonly surface: SysthemePopoverSurface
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
  ) => boolean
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
  readonly registerTriggerElement: (node: HTMLElement | null) => () => void
  readonly popupRef: RefObject<HTMLDivElement | null>
  readonly initialFocus: PickerInitialFocusFn
  readonly defaultNumberOfMonths:
    number | Readonly<Record<SysthemePopoverSurface, number>>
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
  createContext<SysthemePopoverSurface | null>(null)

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
      "Date picker compound components must be used within a SysthemeDatePicker or SysthemeDateRangePicker root.",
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
      "Date picker compound components must be used within a SysthemeDatePicker or SysthemeDateRangePicker root.",
    )
  }
  return actions
}

export function useDatePickerCalendarState(): DatePickerCalendarContextValue {
  const calendarState = use(DatePickerCalendarContext)
  if (calendarState === null) {
    throw new Error(
      "Date picker compound components must be used within a SysthemeDatePicker or SysthemeDateRangePicker root.",
    )
  }
  return calendarState
}

export function useDatePickerSurface(): SysthemePopoverSurface {
  const surface = use(DatePickerSurfaceContext)
  if (surface === null) {
    throw new Error(
      "Date picker compound components must be used within a SysthemeDatePicker or SysthemeDateRangePicker root.",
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
      "Date picker compound components must be used within a SysthemeDatePicker or SysthemeDateRangePicker root.",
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
  readonly surface: SysthemePopoverSurface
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
  ) => boolean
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

export function projectCivilDate(
  date: Date | undefined,
  fromTimeZone: string | undefined,
  toTimeZone: string | undefined,
): Date | undefined {
  if (!isValidDate(date) || fromTimeZone === toTimeZone) {
    return date
  }
  const parts = getWallDateTimeParts(date, fromTimeZone)
  if (parts === undefined) {
    return date
  }
  return resolveCivilDateInTimeZone(
    parts.year,
    parts.month,
    parts.day,
    toTimeZone,
  )
}

export function projectCivilDateRange(
  range: DateRange | undefined,
  fromTimeZone: string | undefined,
  toTimeZone: string | undefined,
): DateRange | undefined {
  if (range === undefined || fromTimeZone === toTimeZone) {
    return range
  }
  return {
    from: projectCivilDate(range.from, fromTimeZone, toTimeZone),
    to: projectCivilDate(range.to, fromTimeZone, toTimeZone),
  }
}

export function compareCivilDates(
  a: Date,
  b: Date,
  resolvedTimeZone: string | undefined,
): number | undefined {
  const partsA = getWallDateTimeParts(a, resolvedTimeZone)
  const partsB = getWallDateTimeParts(b, resolvedTimeZone)
  if (partsA === undefined || partsB === undefined) {
    return undefined
  }
  if (partsA.year !== partsB.year) {
    return partsA.year - partsB.year
  }
  if (partsA.month !== partsB.month) {
    return partsA.month - partsB.month
  }
  return partsA.day - partsB.day
}

export function isOrderedDateRange(
  value: DateRange | undefined,
  resolvedTimeZone: string | undefined,
): value is { readonly from: Date; readonly to: Date } {
  if (!isValidDate(value?.from) || !isValidDate(value?.to)) {
    return false
  }
  const cmp = compareCivilDates(value.from, value.to, resolvedTimeZone)
  return cmp !== undefined && cmp <= 0
}

export interface TriggerFocusRegistry {
  readonly focusTargetRef: RefObject<HTMLElement | null>
  readonly register: (node: HTMLElement | null) => () => void
}

function resolveConnectedElement(
  elements: ReadonlySet<HTMLElement>,
): HTMLElement | null {
  for (const candidate of elements) {
    if (candidate.isConnected !== false) {
      return candidate
    }
  }
  return null
}

export function createTriggerFocusRegistry(): TriggerFocusRegistry {
  const mounted = new Set<HTMLElement>()
  const focusTargetRef: { current: HTMLElement | null } = { current: null }

  const register = (node: HTMLElement | null): (() => void) => {
    if (node === null) {
      return NOOP
    }
    mounted.add(node)
    focusTargetRef.current = node
    let active = true
    return () => {
      if (!active) {
        return
      }
      active = false
      mounted.delete(node)
      if (
        focusTargetRef.current === node ||
        focusTargetRef.current?.isConnected === false
      ) {
        focusTargetRef.current = resolveConnectedElement(mounted)
      }
    }
  }

  return { focusTargetRef, register }
}

const MAX_MIDNIGHT_TIMEOUT_MS = 2_147_483_647
const FALLBACK_MIDNIGHT_DELAY_MS = 60_000

/**
 * Computes milliseconds from `nowMs` until the next civil midnight
 * (`00:00:00.000` of tomorrow) in `resolvedTimeZone`, accounting for leap
 * years, month/year boundaries, and DST spring-forward/fall-back transitions.
 */
export function computeMsUntilNextCivilMidnight(
  nowMs: number,
  resolvedTimeZone: string | undefined,
): number {
  const nowParts = getWallDateTimeParts(new Date(nowMs), resolvedTimeZone)
  if (nowParts === undefined) {
    return FALLBACK_MIDNIGHT_DELAY_MS
  }
  const tomorrowUtc = new Date(
    Date.UTC(nowParts.year, nowParts.month - 1, nowParts.day + 1),
  )
  const nextMidnight = resolveWallDateTime(
    {
      year: tomorrowUtc.getUTCFullYear(),
      month: tomorrowUtc.getUTCMonth() + 1,
      day: tomorrowUtc.getUTCDate(),
      hour: 0,
      minute: 0,
      second: 0,
      millisecond: 0,
    },
    { timeZone: resolvedTimeZone, disambiguation: "compatible" },
  )
  if (nextMidnight.epochMs === undefined) {
    return FALLBACK_MIDNIGHT_DELAY_MS
  }
  const rawDelay = nextMidnight.epochMs - nowMs
  if (!Number.isFinite(rawDelay) || rawDelay <= 0) {
    return FALLBACK_MIDNIGHT_DELAY_MS
  }
  return Math.min(rawDelay, MAX_MIDNIGHT_TIMEOUT_MS)
}

export interface CivilTodayStore {
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => Date
  readonly getServerSnapshot: () => Date
  readonly refresh: () => void
}

export function createCivilTodayStore(
  resolvedTimeZone: string | undefined,
): CivilTodayStore {
  let currentToday = getTodayInTimeZone(resolvedTimeZone)
  const listeners = new Set<() => void>()

  const refresh = () => {
    const fresh = getTodayInTimeZone(resolvedTimeZone)
    if (fresh.getTime() === currentToday.getTime()) {
      return
    }
    currentToday = fresh
    for (const listener of listeners) {
      listener()
    }
  }

  return {
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getSnapshot: () => currentToday,
    getServerSnapshot: () => currentToday,
    refresh,
  }
}

export interface CivilDayVisibilityDocument {
  readonly visibilityState: DocumentVisibilityState
  readonly addEventListener: (
    type: "visibilitychange",
    listener: () => void,
  ) => void
  readonly removeEventListener: (
    type: "visibilitychange",
    listener: () => void,
  ) => void
}

/**
 * Schedules recurring civil-midnight refresh timers in `resolvedTimeZone` and
 * re-synchronizes whenever the document returns to `"visible"`.
 */
export function subscribeCivilDayRefresh(
  resolvedTimeZone: string | undefined,
  onRefresh: () => void,
  targetDocument?: CivilDayVisibilityDocument | undefined,
): () => void {
  let active = true
  let timerId: ReturnType<typeof setTimeout> | undefined

  const scheduleNext = () => {
    if (!active) {
      return
    }
    if (timerId !== undefined) {
      clearTimeout(timerId)
    }
    const delayMs = computeMsUntilNextCivilMidnight(
      Date.now(),
      resolvedTimeZone,
    )
    timerId = setTimeout(() => {
      timerId = undefined
      if (!active) {
        return
      }
      onRefresh()
      scheduleNext()
    }, delayMs)
  }

  const handleVisibilityChange = () => {
    if (!active || targetDocument?.visibilityState !== "visible") {
      return
    }
    onRefresh()
    scheduleNext()
  }

  scheduleNext()
  targetDocument?.addEventListener("visibilitychange", handleVisibilityChange)

  return () => {
    active = false
    if (timerId !== undefined) {
      clearTimeout(timerId)
      timerId = undefined
    }
    targetDocument?.removeEventListener(
      "visibilitychange",
      handleVisibilityChange,
    )
  }
}

export function isMalformedDatePickerValue<TMode extends DatePickerMode>(
  mode: TMode,
  value: DatePickerModeValueMap[TMode],
  resolvedTimeZone: string | undefined,
): boolean {
  if (value === undefined) {
    return false
  }
  if (mode === "single") {
    return !isValidDate(value)
  }
  const range = value as DateRange
  if (range.from !== undefined && !isValidDate(range.from)) {
    return true
  }
  if (range.to !== undefined && !isValidDate(range.to)) {
    return true
  }
  if (range.from !== undefined && range.to !== undefined) {
    return !isOrderedDateRange(range, resolvedTimeZone)
  }
  return false
}
