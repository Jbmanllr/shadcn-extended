"use client"

import {
  createContext,
  use,
  useCallback,
  useMemo,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import type { Locale, Matcher } from "react-day-picker"

import {
  deserializeMatcherSignature,
  serializeMatcherSignature,
  type AmbiguousOccurrence,
  type DateTimeDraft,
  type DateTimeDstState,
  type DateTimeFormValueFormat,
  type DateTimePickerLabels,
  type DateTimeSelectionDraft,
} from "@/components/ui/date-time-picker-base-core"
import {
  usePickerContainerScope,
  type PickerContainerKind,
} from "@/components/ui/picker-shell"
import type {
  PendingInputController,
  SelectionCommitMode,
  SelectionCommitSelectOptions,
} from "@/components/ui/selection-commit"
import type {
  TimePickerFormatFn,
  TimePickerScrollBodyAdapter,
  TimePickerScrollBodyProps,
  TimePickerSegmentFormatFn,
  TimePickerSelectOptions,
  TimePickerTriggerAdapter,
} from "@/components/ui/time-picker-base"
import type {
  DstDisambiguation,
  WallDateParts,
} from "@shadcn-extended/time/dst"
import type { EdgeDirection } from "@/lib/runtime-primitives"
import type {
  TimeGranularity,
  TimeHourCycle,
  TimeIntlHourCycle,
  TimeParts,
  TimePeriodPosition,
  TimeValue,
} from "@shadcn-extended/time/format"
import type {
  ColumnGoal,
  TimeDisabledPredicate,
} from "@shadcn-extended/time/grid"

// ---------------------------------------------------------------------------
// Split Contexts & `useDateTimePicker()`
// ---------------------------------------------------------------------------

export type DateTimePickerScrollBodyProps = TimePickerScrollBodyProps
export type DateTimePickerScrollBodyAdapter = TimePickerScrollBodyAdapter
export type DateTimePickerTriggerAdapter = TimePickerTriggerAdapter

export function useStabilizedMatcher(
  matcher: Matcher | Matcher[] | undefined,
): Matcher | Matcher[] | undefined {
  const signature = serializeMatcherSignature(matcher)
  const fallback = signature === null ? matcher : undefined
  return useMemo(
    () =>
      signature === null ? fallback : deserializeMatcherSignature(signature),
    [fallback, signature],
  )
}

export type DateTimePickerFormatFn = (
  value: Date,
  formatOptions?: Intl.DateTimeFormatOptions,
) => string

export interface DateTimePickerBooleanStore {
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => boolean
  readonly getServerSnapshot: () => boolean
}

export interface DateTimePickerConfigContextValue {
  readonly id: string | undefined
  readonly granularity: TimeGranularity
  readonly hourCycle: TimeHourCycle
  readonly intlHourCycle: TimeIntlHourCycle
  readonly periodPosition: TimePeriodPosition
  readonly locale: Partial<Locale> | string | undefined
  readonly localeCode: string | undefined
  readonly timeZone: string | undefined
  readonly today: Date | undefined
  readonly resolvedToday: Date
  readonly labels: Readonly<Required<DateTimePickerLabels>>
  readonly dstDisambiguation: DstDisambiguation
  readonly defaultTime: TimeValue | undefined
  readonly minDateTime: Date | undefined
  readonly maxDateTime: Date | undefined
  readonly minTime: TimeValue | TimeParts | undefined
  readonly maxTime: TimeValue | TimeParts | undefined
  readonly isTimeDisabled: TimeDisabledPredicate | undefined
  readonly disabledDates: Matcher | Matcher[] | undefined
  readonly rootDisabledDates: Matcher | Matcher[] | undefined
  readonly hourStep: number | undefined
  readonly minuteStep: number | undefined
  readonly secondStep: number | undefined
  readonly surface: string
  readonly edge: EdgeDirection | undefined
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
  readonly hasLiveRegion: boolean
  readonly validityOwnershipStore: DateTimePickerBooleanStore
  readonly hasTriggerStore: DateTimePickerBooleanStore
}

export interface DateTimePickerSelectOptions extends SelectionCommitSelectOptions {
  readonly suppressAnnouncement?: boolean | undefined
  readonly preserveColumnGoal?: boolean | undefined
}

export interface DateTimePickerActionsContextValue {
  readonly selectDate: (
    clickedDate: Date | undefined,
    container?: PickerContainerKind,
  ) => void
  readonly selectTime: (
    nextTime: TimeValue,
    options?: TimePickerSelectOptions & {
      readonly container?: PickerContainerKind | undefined
    },
  ) => void
  readonly select: (
    next: Date | undefined,
    options?: DateTimePickerSelectOptions,
  ) => void
  readonly selectPreset: (
    next: Date | undefined,
    options?: { readonly container?: PickerContainerKind | undefined },
  ) => void
  readonly setValue: (next: Date | undefined) => void
  readonly setAmbiguousOccurrence: (occurrence: AmbiguousOccurrence) => void
  readonly setMonth: (nextMonth: Date) => void
  readonly now: () => void
  readonly clear: () => void
  readonly reset: () => void
  readonly commit: () => boolean
  readonly discard: () => void
  readonly cancel: () => void
  readonly setOpen: (nextOpen: boolean) => void
  readonly requestClose: () => void
  readonly announceValue: (value: Date | undefined) => void
  readonly announceText: (text: string) => void
  readonly getColumnGoal: () => ColumnGoal | null
  readonly setColumnGoal: (goal: ColumnGoal | null) => void
  readonly resetColumnGoal: () => void
  readonly registerPendingInput: (
    controller: PendingInputController,
  ) => () => void
  readonly flushPendingInputs: () => boolean
  readonly discardPendingInputs: () => void
  readonly registerFocusTarget: (
    role: "trigger" | "panel",
    element: HTMLElement | null,
  ) => () => void
  readonly registerVisibleTimeInput: (
    element: HTMLInputElement | null,
    container: PickerContainerKind,
  ) => () => void
  readonly setCalendarDisabled: (
    id: string,
    matcher: Matcher | Matcher[] | undefined,
  ) => void
  readonly unregisterCalendarDisabled: (id: string) => void
  readonly registerApplyButton: () => () => void
  readonly isDateTimeAllowed: (date: Date) => boolean
}

export interface DateTimePickerCommittedContextValue {
  readonly committedValue: Date | undefined
  readonly committedDraft: DateTimeDraft
  readonly open: boolean
  readonly month: Date
}

export interface DateTimePickerDisplayContextValue {
  readonly displayValue: Date | undefined
  readonly displayDraft: DateTimeDraft
  readonly isPartial: boolean
  readonly partialSelection: DateTimeSelectionDraft
  readonly dst: DateTimeDstState
  readonly isDirty: boolean
  readonly isEmpty: boolean
  readonly mode: SelectionCommitMode
  readonly canCommit: boolean
  readonly canClear: boolean
  readonly canReset: boolean
}

export const DateTimePickerConfigContext =
  createContext<DateTimePickerConfigContextValue | null>(null)

export const DateTimePickerActionsContext =
  createContext<DateTimePickerActionsContextValue | null>(null)

export const DateTimePickerCommittedContext =
  createContext<DateTimePickerCommittedContextValue | null>(null)

export const DateTimePickerDisplayContext =
  createContext<DateTimePickerDisplayContextValue | null>(null)

export const DateTimePickerPartialContext = createContext<boolean>(false)

export const DateTimePickerSelectedDayContext =
  createContext<WallDateParts | null>(null)

export const DateTimePickerContainerContext =
  createContext<PickerContainerKind>("external")

export function useDateTimePickerConfig(): DateTimePickerConfigContextValue {
  const ctx = use(DateTimePickerConfigContext)
  if (ctx === null) {
    throw new Error(
      "DateTimePicker parts must be used within a DateTimePicker root.",
    )
  }
  return ctx
}

export function useDateTimePickerActions(): DateTimePickerActionsContextValue {
  const ctx = use(DateTimePickerActionsContext)
  if (ctx === null) {
    throw new Error(
      "DateTimePicker parts must be used within a DateTimePicker root.",
    )
  }
  return ctx
}

export function useDateTimePickerCommitted(): DateTimePickerCommittedContextValue {
  const ctx = use(DateTimePickerCommittedContext)
  if (ctx === null) {
    throw new Error(
      "DateTimePicker parts must be used within a DateTimePicker root.",
    )
  }
  return ctx
}

export function useDateTimePickerDisplay(): DateTimePickerDisplayContextValue {
  const ctx = use(DateTimePickerDisplayContext)
  if (ctx === null) {
    throw new Error(
      "DateTimePicker parts must be used within a DateTimePicker root.",
    )
  }
  return ctx
}

export function useDateTimePickerPartial(): boolean {
  return use(DateTimePickerPartialContext)
}

export function useDateTimePickerSelectedDay(): WallDateParts | null {
  return use(DateTimePickerSelectedDayContext)
}

export function useDateTimePickerContainer(): PickerContainerKind {
  const container = use(DateTimePickerContainerContext)
  const scope = usePickerContainerScope()
  return container !== "external" ? container : scope.container
}

/** Active state snapshot returned by `useDateTimePicker()`, including **Partial Selection** and **DST Disambiguation** diagnostics. */
export interface DateTimePickerHookState {
  readonly value: Date | undefined
  readonly committedValue: Date | undefined
  readonly draft: DateTimeSelectionDraft
  readonly ymd: WallDateParts | null
  readonly wallTime: TimeParts | null
  readonly isPartial: boolean
  readonly dst: DateTimeDstState
  readonly open: boolean
  readonly month: Date
  readonly surface: string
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

/** Imperative actions returned by `useDateTimePicker()`. */
export interface DateTimePickerHookActions {
  readonly select: (
    next: Date | undefined,
    options?: SelectionCommitSelectOptions,
  ) => void
  readonly setValue: (next: Date | undefined) => void
  readonly setAmbiguousOccurrence: (occurrence: AmbiguousOccurrence) => void
  readonly setMonth: (nextMonth: Date) => void
  readonly now: () => void
  readonly clear: () => void
  readonly reset: () => void
  readonly commit: () => boolean
  readonly discard: () => void
  readonly cancel: () => void
  readonly setOpen: (nextOpen: boolean) => void
}

/** Configuration metadata returned by `useDateTimePicker()`. */
export interface DateTimePickerHookMeta {
  readonly id: string | undefined
  readonly timeZone: string | undefined
  readonly granularity: TimeGranularity
  readonly hourCycle: TimeHourCycle
  readonly periodPosition: TimePeriodPosition
  readonly dstDisambiguation: DstDisambiguation
  readonly format: DateTimePickerFormatFn
}

/** Return shape of `useDateTimePicker()`. */
export interface UseDateTimePickerResult {
  readonly state: DateTimePickerHookState
  readonly actions: DateTimePickerHookActions
  readonly meta: DateTimePickerHookMeta
}

/** Reads combined date-time state, **Partial Selection**, **DST Disambiguation** status, and actions. */
export function useDateTimePicker(): UseDateTimePickerResult {
  const config = useDateTimePickerConfig()
  const actions = useDateTimePickerActions()
  const committed = useDateTimePickerCommitted()
  const display = useDateTimePickerDisplay()

  const state = useMemo<DateTimePickerHookState>(
    () => ({
      value: display.displayValue,
      committedValue: committed.committedValue,
      draft: display.partialSelection,
      ymd: display.displayDraft.ymd,
      wallTime: display.displayDraft.wallTime,
      isPartial: display.isPartial,
      dst: display.dst,
      open: committed.open,
      month: committed.month,
      surface: config.surface,
      edge: config.edge,
      mode: display.mode,
      isDirty: display.isDirty,
      isEmpty: display.isEmpty,
      canCommit: display.canCommit,
      canClear: display.canClear,
      canReset: display.canReset,
      disabled: config.disabled,
      readOnly: config.readOnly,
      required: config.required,
      invalid: config.ariaInvalid,
    }),
    [
      committed.committedValue,
      committed.month,
      committed.open,
      config.ariaInvalid,
      config.disabled,
      config.edge,
      config.readOnly,
      config.required,
      config.surface,
      display.canClear,
      display.canCommit,
      display.canReset,
      display.displayDraft.wallTime,
      display.displayDraft.ymd,
      display.displayValue,
      display.dst,
      display.isDirty,
      display.isEmpty,
      display.isPartial,
      display.mode,
      display.partialSelection,
    ],
  )

  const publicSelect = useCallback(
    (next: Date | undefined, options?: SelectionCommitSelectOptions) => {
      actions.select(next, { close: options?.close ?? false })
    },
    [actions],
  )

  const hookActions = useMemo<DateTimePickerHookActions>(
    () => ({
      select: publicSelect,
      setValue: actions.setValue,
      setAmbiguousOccurrence: actions.setAmbiguousOccurrence,
      setMonth: actions.setMonth,
      now: actions.now,
      clear: actions.clear,
      reset: actions.reset,
      commit: actions.commit,
      discard: actions.discard,
      cancel: actions.cancel,
      setOpen: actions.setOpen,
    }),
    [actions, publicSelect],
  )

  const meta = useMemo<DateTimePickerHookMeta>(
    () => ({
      id: config.id,
      timeZone: config.timeZone,
      granularity: config.granularity,
      hourCycle: config.hourCycle,
      periodPosition: config.periodPosition,
      dstDisambiguation: config.dstDisambiguation,
      format: config.format,
    }),
    [
      config.dstDisambiguation,
      config.format,
      config.granularity,
      config.hourCycle,
      config.id,
      config.periodPosition,
      config.timeZone,
    ],
  )

  return useMemo<UseDateTimePickerResult>(
    () => ({ state, actions: hookActions, meta }),
    [hookActions, meta, state],
  )
}

export interface IntentMemory {
  readonly epochMs: number
  readonly timeZone: string | undefined
  readonly ymd: WallDateParts
  readonly wallTime: TimeParts
  readonly occurrencePreference: AmbiguousOccurrence | null
}

export type DateTimePickerStaticConfig = Omit<
  DateTimePickerConfigContextValue,
  | "surface"
  | "edge"
  | "hasLiveRegion"
  | "getNow"
  | "onInvalidInput"
  | "rootDisabledDates"
  | "validityOwnershipStore"
  | "hasTriggerStore"
>

export interface DateTimePickerBaseInnerProps {
  readonly staticConfig: DateTimePickerStaticConfig
  readonly getNow: (() => Date) | undefined
  readonly onInvalidInput: ((rawText: string) => void) | undefined
  readonly month: Date
  readonly defaultMonth: Date | undefined
  readonly setMonth: (nextMonth: Date) => void
  readonly isControlled: boolean
  readonly defaultValueDraft: DateTimeDraft
  readonly onValueChange:
    ((value: Date | undefined) => boolean | void) | undefined
  readonly valueChangeVetoedRef: RefObject<boolean>
  readonly name: string | undefined
  readonly form: string | undefined
  readonly inputRef: Ref<HTMLInputElement> | undefined
  readonly onDaySelect: ((ymd: WallDateParts) => void) | undefined
  readonly onApplyCountChange: ((count: number) => void) | undefined
  readonly setOpenImperative: (nextOpen: boolean) => void
  readonly setIntentMemory: (next: IntentMemory | null) => void
  readonly bindFlushOnOpen: (fn: () => boolean) => void
  readonly bindResetColumnGoal: (fn: () => void) => void
  readonly children: ReactNode | undefined
}
