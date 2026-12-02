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
import { cn } from "cn"
import { format as formatDate } from "date-fns/format"
import { isSameMonth } from "date-fns/isSameMonth"
import { startOfDay } from "date-fns/startOfDay"
import { startOfMonth } from "date-fns/startOfMonth"
import { subMonths } from "date-fns/subMonths"
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "lucide-react"
import {
  TZDate,
  getDefaultClassNames,
  useDayPicker,
  type ChevronProps,
  type ClassNames,
  type CustomComponents,
  type DateRange,
  type DayButtonProps,
  type DropdownProps,
  type Locale,
  type PropsBase,
  type PropsRange,
  type PropsRangeRequired,
  type PropsSingle,
  type PropsSingleRequired,
  type RootProps,
  type WeekNumberProps,
} from "react-day-picker"

import { Button, buttonVariants } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  useIsomorphicLayoutEffect,
  useMergedRefs,
} from "@/components/ui/responsive-overlay"
import {
  ResponsivePickerFrame,
  ResponsivePickerHeader,
  ResponsivePickerScrollBody,
  useTouchSafeInitialFocus,
  type PickerInitialFocusFn,
} from "@/components/ui/responsive-picker-frame"
import {
  ResponsivePopover,
  ResponsivePopoverClose,
  ResponsivePopoverContent,
  ResponsivePopoverDescription,
  ResponsivePopoverHeader,
  ResponsivePopoverTitle,
  ResponsivePopoverTrigger,
  type ResponsivePopoverActions,
  type ResponsivePopoverChangeEventDetails,
  type ResponsivePopoverCloseProps,
  type ResponsivePopoverContentProps,
  type ResponsivePopoverDescriptionProps,
  type ResponsivePopoverDrawerProps,
  type ResponsivePopoverHeaderProps,
  type ResponsivePopoverSheetProps,
  type ResponsivePopoverSurface,
  type ResponsivePopoverTitleProps,
  type ResponsivePopoverTriggerProps,
} from "@/components/ui/responsive-popover"
import {
  IMMEDIATE_COMMIT_DEFAULTS,
  STAGED_ADAPTED_COMMIT_DEFAULTS,
  SelectionCommitApply,
  SelectionCommitCancel,
  SelectionCommitClear,
  SelectionCommitFooter,
  SelectionCommitProvider,
  SelectionCommitReset,
  areDateRangesEqual,
  areDatesEqual,
  useSelectionCommit,
  useSelectionCommitContext,
  type SelectionCommitActionButtonProps,
  type SelectionCommitFooterProps,
  type SelectionCommitInput,
  type SelectionCommitMode,
  type SelectionCommitOpenChangeDetails,
  type SelectionCommitSurfaceKind,
  type StagedDismissPolicy,
} from "@/components/ui/selection-commit"
import { useResponsiveSurface } from "@/hooks/use-responsive-surface"
import {
  normalizeSurfaceKind,
  type Breakpoint,
  type EdgeDirection,
  type ResponsiveModalProp,
  type ResponsiveOverlayInput,
} from "@/lib/responsive-engine"

export {
  IMMEDIATE_COMMIT_DEFAULTS,
  STAGED_ADAPTED_COMMIT_DEFAULTS,
  areDateRangesEqual,
  areDatesEqual,
}

export type DatePickerMode = "single" | "range"

export interface DatePickerModeValueMap {
  readonly single: Date | undefined
  readonly range: DateRange | undefined
}

export type ResponsiveNumberOfMonths =
  number | Partial<Record<ResponsivePopoverSurface, number>>

export const SINGLE_DATE_DEFAULT_MONTHS = 1

export const DATE_RANGE_DEFAULT_MONTHS: Readonly<
  Record<ResponsivePopoverSurface, number>
> = Object.freeze({
  popover: 2,
  drawer: 1,
  sheet: 1,
})

const DEFAULT_CALENDAR_CLASS_NAMES = getDefaultClassNames()

const FULL_DATE_FORMAT_OPTIONS: Intl.DateTimeFormatOptions = Object.freeze({
  dateStyle: "full",
})

function clampMonths(value: number): number {
  if (!Number.isFinite(value) || value < 1) {
    return 1
  }
  return Math.floor(value)
}

export function resolveNumberOfMonths(
  numberOfMonths: ResponsiveNumberOfMonths | undefined,
  surface: ResponsivePopoverSurface,
  defaults:
    | number
    | Readonly<
        Record<ResponsivePopoverSurface, number>
      > = SINGLE_DATE_DEFAULT_MONTHS,
): number {
  const fallback = typeof defaults === "number" ? defaults : defaults[surface]

  if (numberOfMonths === undefined) {
    return clampMonths(fallback)
  }
  if (typeof numberOfMonths === "number") {
    return clampMonths(numberOfMonths)
  }
  return clampMonths(numberOfMonths[surface] ?? fallback)
}

/**
 * Resolves start-of-day for "today" (or an explicit reference instant) in the
 * requested IANA `timeZone`, preserving `TZDate` so downstream `date-fns/*`
 * operations stay anchored in that zone.
 */
export function getTodayInTimeZone(
  timeZone?: string,
  referenceDate?: Date,
): Date {
  if (timeZone) {
    const zoned =
      referenceDate !== undefined
        ? new TZDate(referenceDate, timeZone)
        : TZDate.tz(timeZone)
    return startOfDay(zoned)
  }
  return startOfDay(
    referenceDate !== undefined
      ? new Date(referenceDate.getTime())
      : new Date(),
  )
}

export function resolveDatePresetMonth(
  value: Date | undefined,
): Date | undefined {
  if (value === undefined) {
    return undefined
  }
  return startOfMonth(value)
}

export interface ResolveDateRangePresetMonthOptions {
  readonly numberOfMonths?: number | undefined
  readonly today?: Date | undefined
}

/**
 * Computes the calendar month window to display when a date-range preset is
 * applied. On multi-month layouts (`numberOfMonths >= 2`), retroactive
 * same-month ranges align to `[M - 1, M]` via `subMonths(startOfMonth(to), 1)`
 * so recent history fills the left pane rather than exposing an empty future
 * month on the right.
 */
export function resolveDateRangePresetMonth(
  range: DateRange | undefined,
  options?: ResolveDateRangePresetMonthOptions,
): Date | undefined {
  if (range?.from === undefined) {
    return undefined
  }

  const numberOfMonths = options?.numberOfMonths ?? 1
  if (
    range.to !== undefined &&
    numberOfMonths >= 2 &&
    isSameMonth(range.from, range.to)
  ) {
    const referenceToday = options?.today ?? new Date()
    const targetMonthStart = startOfMonth(range.to)
    const todayMonthStart = startOfMonth(referenceToday)
    if (targetMonthStart.getTime() <= todayMonthStart.getTime()) {
      return subMonths(targetMonthStart, 1)
    }
  }

  return startOfMonth(range.from)
}

const MAX_FORMATTER_CACHE_SIZE = 64
const DATE_TIME_FORMAT_CACHE = new Map<string, Intl.DateTimeFormat>()
const FORMAT_OPTIONS_KEY_CACHE = new WeakMap<
  Intl.DateTimeFormatOptions,
  string
>()

function normalizeLocaleCode(
  locale: string | Partial<Locale> | undefined,
): string | undefined {
  if (typeof locale === "string") {
    return locale.length > 0 ? locale : undefined
  }
  return locale?.code && locale.code.length > 0 ? locale.code : undefined
}

function serializeFormatOptions(
  options: Intl.DateTimeFormatOptions | undefined,
): string {
  if (options === undefined) {
    return ""
  }
  const cached = FORMAT_OPTIONS_KEY_CACHE.get(options)
  if (cached !== undefined) {
    return cached
  }
  const entries = Object.entries(options).sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0,
  )
  const parts: string[] = []
  for (const [key, value] of entries) {
    if (value !== undefined) {
      parts.push(`${key}=${String(value)}`)
    }
  }
  const serialized = parts.join("&")
  FORMAT_OPTIONS_KEY_CACHE.set(options, serialized)
  return serialized
}

export function getCachedDateTimeFormat(
  locale?: string | Partial<Locale>,
  timeZone?: string,
  formatOptions?: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
  const localeCode = normalizeLocaleCode(locale)
  const optionsSuffix = serializeFormatOptions(formatOptions)
  const cacheKey = optionsSuffix
    ? `${localeCode ?? ""}|${timeZone ?? ""}|${optionsSuffix}`
    : `${localeCode ?? ""}|${timeZone ?? ""}`

  const cached = DATE_TIME_FORMAT_CACHE.get(cacheKey)
  if (cached !== undefined) {
    return cached
  }

  let resolvedOptions: Intl.DateTimeFormatOptions
  if (formatOptions !== undefined) {
    resolvedOptions =
      timeZone !== undefined && formatOptions.timeZone === undefined
        ? { ...formatOptions, timeZone }
        : formatOptions
  } else {
    resolvedOptions =
      timeZone !== undefined
        ? { dateStyle: "medium", timeZone }
        : { dateStyle: "medium" }
  }

  const formatter = new Intl.DateTimeFormat(localeCode, resolvedOptions)

  if (DATE_TIME_FORMAT_CACHE.size >= MAX_FORMATTER_CACHE_SIZE) {
    const oldestKey = DATE_TIME_FORMAT_CACHE.keys().next().value
    if (oldestKey !== undefined) {
      DATE_TIME_FORMAT_CACHE.delete(oldestKey)
    }
  }
  DATE_TIME_FORMAT_CACHE.set(cacheKey, formatter)

  return formatter
}

export interface DatePickerFormatOptions {
  readonly locale?: string | Partial<Locale> | undefined
  readonly timeZone?: string | undefined
  readonly formatOptions?: Intl.DateTimeFormatOptions | undefined
}

export function formatDateValue(
  date: Date,
  options?: DatePickerFormatOptions,
): string {
  const formatter = getCachedDateTimeFormat(
    options?.locale,
    options?.timeZone,
    options?.formatOptions,
  )
  return formatter.format(date)
}

export function formatDateRangeValue(
  range: DateRange,
  options?: DatePickerFormatOptions,
): string {
  if (range.from === undefined) {
    return ""
  }
  const formatter = getCachedDateTimeFormat(
    options?.locale,
    options?.timeZone,
    options?.formatOptions,
  )
  if (range.to === undefined) {
    return formatter.format(range.from)
  }
  return formatter.formatRange(range.from, range.to)
}

function isPresetResolver<TValue>(
  value: TValue | ((today: Date) => TValue),
): value is (today: Date) => TValue {
  return typeof value === "function"
}

function StableCalendarRoot({ className, rootRef, ...props }: RootProps) {
  return (
    <div data-slot="calendar" ref={rootRef} className={className} {...props} />
  )
}

function StableCalendarChevron({
  className,
  orientation,
  ...props
}: ChevronProps) {
  if (orientation === "left") {
    return <ChevronLeftIcon className={cn("size-4", className)} {...props} />
  }
  if (orientation === "right") {
    return <ChevronRightIcon className={cn("size-4", className)} {...props} />
  }
  return (
    <ChevronDownIcon
      className={cn("size-3.5 text-muted-foreground", className)}
      {...props}
    />
  )
}

/**
 * Hoisted `DayButton` override fixing upstream host `Calendar` defects without
 * forking: merges external `ref` with the internal focus ref (`shadcn-ui/ui#9401`),
 * reads `locale` from `useDayPicker()`, and omits `dark:hover:text-foreground`.
 */
type StableCalendarDayButtonProps = DayButtonProps & {
  readonly ref?: Ref<HTMLButtonElement> | undefined
}

function StableCalendarDayButton({
  className,
  day,
  modifiers,
  ref: externalRef,
  ...props
}: StableCalendarDayButtonProps) {
  const { dayPickerProps } = useDayPicker()
  const baseContext = use(DatePickerBaseContext)
  const locale = dayPickerProps.locale
  const isAdaptedWeekNumber =
    dayPickerProps.showWeekNumber === true &&
    baseContext !== null &&
    baseContext.state.surface !== "popover"

  const ref = useRef<HTMLButtonElement>(null)
  const mergedRef = useMergedRefs(ref, externalRef)

  useEffect(() => {
    if (modifiers.focused) {
      ref.current?.focus()
    }
  }, [modifiers.focused])

  return (
    <Button
      {...props}
      ref={mergedRef}
      variant="ghost"
      size="icon"
      data-day={day.date.toLocaleDateString(locale?.code)}
      data-selected-single={
        modifiers.selected &&
        !modifiers.range_start &&
        !modifiers.range_end &&
        !modifiers.range_middle
      }
      data-range-start={modifiers.range_start}
      data-range-end={modifiers.range_end}
      data-range-middle={modifiers.range_middle}
      className={cn(
        "relative isolate z-10 flex aspect-square size-auto w-full min-w-(--cell-size) flex-col gap-1 border-0 leading-none font-normal group-data-[focused=true]/day:relative group-data-[focused=true]/day:z-10 group-data-[focused=true]/day:border-ring group-data-[focused=true]/day:ring-3 group-data-[focused=true]/day:ring-ring/50 data-[range-end=true]:rounded-(--cell-radius) data-[range-end=true]:rounded-r-(--cell-radius) data-[range-end=true]:bg-primary data-[range-end=true]:text-primary-foreground data-[range-middle=true]:rounded-none data-[range-middle=true]:bg-muted data-[range-middle=true]:text-foreground data-[range-start=true]:rounded-(--cell-radius) data-[range-start=true]:rounded-l-(--cell-radius) data-[range-start=true]:bg-primary data-[range-start=true]:text-primary-foreground data-[selected-single=true]:bg-primary data-[selected-single=true]:text-primary-foreground [&>span]:text-xs [&>span]:opacity-70",
        isAdaptedWeekNumber && "aspect-auto min-h-11",
        className,
      )}
    />
  )
}

/** Renders a semantic `<th>` and strips DayPicker's `week` object from DOM props. */
function StableCalendarWeekNumber({
  week: _week,
  children,
  ...props
}: WeekNumberProps) {
  return (
    <th {...props}>
      <div className="flex size-(--cell-size) items-center justify-center text-center">
        {children}
      </div>
    </th>
  )
}

/** Stamps `data-base-ui-swipe-ignore` so touch dropdowns don't hijack Drawer swipes. */
function StableCalendarDropdown({
  options,
  className,
  ...selectProps
}: DropdownProps) {
  const { classNames, components } = useDayPicker()
  const selectedOption = options?.find(
    ({ value }) => value === selectProps.value,
  )
  const SelectComponent = components.Select
  const OptionComponent = components.Option
  const ChevronComponent = components.Chevron

  return (
    <span
      data-disabled={selectProps.disabled ? "" : undefined}
      data-base-ui-swipe-ignore=""
      className={classNames.dropdown_root}
    >
      <SelectComponent
        data-base-ui-swipe-ignore=""
        className={cn(classNames.dropdown, className)}
        {...selectProps}
      >
        {options?.map(({ value, label, disabled }) => (
          <OptionComponent key={value} value={value} disabled={disabled}>
            {label}
          </OptionComponent>
        ))}
      </SelectComponent>
      <span className={classNames.caption_label} aria-hidden="true">
        {selectedOption?.label}
        <ChevronComponent orientation="down" className={classNames.chevron} />
      </span>
    </span>
  )
}

export const STABLE_CALENDAR_COMPONENTS: Partial<CustomComponents> =
  Object.freeze({
    Root: StableCalendarRoot,
    Chevron: StableCalendarChevron,
    DayButton: StableCalendarDayButton,
    WeekNumber: StableCalendarWeekNumber,
    Dropdown: StableCalendarDropdown,
  })

export type DatePickerPresetsLayout = "auto" | "side" | "rail" | "wrap"
export type DatePickerResolvedPresetsLayout =
  "side" | "bottom" | "rail" | "wrap"
export type DatePickerPresetsPopoverPlacement = "side" | "bottom"

function resolveDatePickerPresetsLayout(
  layout: DatePickerPresetsLayout,
  popoverPlacement: DatePickerPresetsPopoverPlacement,
  surface: ResponsivePopoverSurface,
  edge: EdgeDirection | undefined,
): DatePickerResolvedPresetsLayout {
  if (layout !== "auto") {
    return layout
  }
  if (surface === "popover") {
    return popoverPlacement === "bottom" ? "bottom" : "side"
  }
  if (
    surface === "drawer" &&
    (edge === undefined || edge === "bottom" || edge === "top")
  ) {
    return "rail"
  }
  return "wrap"
}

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
  readonly applyPreset: (
    presetValue: TValue | ((today: Date) => TValue),
  ) => void
  readonly announce: (value: TValue) => void
  readonly announceCommitted: () => void
  readonly announceEmpty: () => void
  readonly announceReset: () => void
  readonly syncNumberOfMonths: (months: number) => void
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

const DatePickerPresetsLayoutContext =
  createContext<DatePickerResolvedPresetsLayout | null>(null)

interface DatePickerAnnouncementState {
  readonly text: string
  readonly seq: number
}

const INITIAL_ANNOUNCEMENT: DatePickerAnnouncementState = Object.freeze({
  text: "",
  seq: 0,
})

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
    context: { readonly numberOfMonths: number; readonly today: Date },
  ) => Date | undefined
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
  open: openProp,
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

  const resolved = useResponsiveSurface(responsive, "popover")
  const surface: ResponsivePopoverSurface = resolved.surface
  const edge: EdgeDirection | undefined =
    "edge" in resolved ? resolved.edge : undefined

  const isOpenControlled = openProp !== undefined
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen)
  const open = isOpenControlled ? openProp : uncontrolledOpen

  const todayAnchor = getTodayInTimeZone(timeZone, today)
  const resolvedTodayTime = todayAnchor.getTime()
  const resolvedToday = useMemo(
    () =>
      timeZone
        ? new TZDate(resolvedTodayTime, timeZone)
        : new Date(resolvedTodayTime),
    [resolvedTodayTime, timeZone],
  )

  const monthPropTime = monthProp?.getTime()
  const controlledMonth = useMemo(() => {
    if (monthPropTime === undefined) {
      return undefined
    }
    return startOfMonth(
      timeZone ? new TZDate(monthPropTime, timeZone) : new Date(monthPropTime),
    )
  }, [monthPropTime, timeZone])

  const rawInitialValue = isControlled ? value : defaultValue
  const initialValue: TValue =
    rawInitialValue !== undefined ? rawInitialValue : emptyValue

  const [uncontrolledMonth, setUncontrolledMonth] = useState<Date>(() => {
    if (defaultMonth !== undefined) {
      return startOfMonth(defaultMonth)
    }
    const seedDate = getInitialMonthDate(initialValue)
    if (seedDate !== undefined) {
      return startOfMonth(seedDate)
    }
    return startOfMonth(todayAnchor)
  })
  const month = controlledMonth ?? uncontrolledMonth

  const [announcement, setAnnouncement] =
    useState<DatePickerAnnouncementState>(INITIAL_ANNOUNCEMENT)

  const popupRef = useRef<HTMLDivElement | null>(null)
  const popoverActionsRef = useRef<ResponsivePopoverActions | null>(null)
  const effectiveActionsRef = actionsRef ?? popoverActionsRef
  const numberOfMonthsRef = useRef<number>(
    resolveNumberOfMonths(undefined, surface, defaultNumberOfMonths),
  )

  const announce = useCallback(
    (nextValue: TValue) => {
      if (getSelectionAnnouncement === undefined) {
        return
      }
      const nextText = getSelectionAnnouncement(nextValue)
      setAnnouncement((prev) => ({
        text: nextText,
        seq: prev.seq + 1,
      }))
    },
    [getSelectionAnnouncement],
  )

  const handleMonthChange = useCallback(
    (nextMonth: Date) => {
      const normalized = startOfMonth(nextMonth)
      if (controlledMonth === undefined) {
        setUncontrolledMonth(normalized)
      }
      onMonthChange?.(normalized)
    },
    [controlledMonth, onMonthChange],
  )

  const requestClose = useCallback(() => {
    if (effectiveActionsRef.current !== null) {
      effectiveActionsRef.current.close()
      return
    }
    if (!isOpenControlled) {
      setUncontrolledOpen(false)
    }
  }, [effectiveActionsRef, isOpenControlled])

  const handleCommitValueChange = useCallback(
    (nextValue: TValue) => {
      onValueChange?.(nextValue)
      announce(nextValue)
    },
    [announce, onValueChange],
  )

  const committedValueRef = useRef<TValue>(initialValue)
  const initialResetValue: TValue =
    resetValue !== undefined
      ? resetValue
      : defaultValue !== undefined
        ? defaultValue
        : emptyValue
  const resetValueRef = useRef<TValue>(initialResetValue)

  const handleSelectionCancel = useCallback(
    (draft: TValue, details?: SelectionCommitOpenChangeDetails) => {
      onCancel?.(draft, details)
      // Announce external dirty dismissals (Escape / outside-press); button-triggered
      // Cancel announces directly in `DatePickerCancelBase` so non-dirty cancels also announce.
      if (details !== undefined) {
        announce(committedValueRef.current)
      }
    },
    [announce, onCancel],
  )

  const commit = useSelectionCommit<TValue>({
    value,
    defaultValue,
    resetValue,
    isControlled,
    emptyValue,
    onValueChange: handleCommitValueChange,
    surface,
    edge,
    commitMode,
    defaultCommitMode,
    dismissPolicy,
    isEqual,
    isEmpty,
    isDraftValid,
    canClear: required ? false : undefined,
    closeOnCommit: true,
    closeOnImmediateSelect: closeOnSelect,
    requestClose,
    onCancel: handleSelectionCancel,
    onDirtyDismissAttempt,
  })

  useIsomorphicLayoutEffect(() => {
    committedValueRef.current = commit.state.committedValue
    resetValueRef.current = commit.state.resetValue
  }, [commit.state.committedValue, commit.state.resetValue])

  const getCalendarInitialFocusTarget = useCallback((): HTMLElement | null => {
    const popup = popupRef.current
    if (!popup) {
      return null
    }
    return popup.querySelector<HTMLElement>(
      '[data-slot="calendar"] button[tabindex="0"]',
    )
  }, [])

  const initialFocus = useTouchSafeInitialFocus(
    getCalendarInitialFocusTarget,
    popupRef,
  )

  const applyPreset = useCallback(
    (presetValue: TValue | ((today: Date) => TValue)) => {
      const clickToday = getTodayInTimeZone(timeZone, today)
      const nextValue = isPresetResolver(presetValue)
        ? presetValue(clickToday)
        : presetValue

      commit.actions.select(nextValue)
      if (commit.state.mode === "staged") {
        announce(nextValue)
      }

      const alignedMonth = resolvePresetMonth(nextValue, {
        numberOfMonths: numberOfMonthsRef.current,
        today: clickToday,
      })
      if (alignedMonth !== undefined) {
        handleMonthChange(alignedMonth)
      }
    },
    [
      announce,
      commit.actions,
      commit.state.mode,
      handleMonthChange,
      resolvePresetMonth,
      timeZone,
      today,
    ],
  )

  const { handleOpenChange: handleCommitOpenChange } = commit

  const handlePopoverOpenChange = useCallback(
    (nextOpen: boolean, details: ResponsivePopoverChangeEventDetails) => {
      onOpenChange?.(nextOpen, details)
      if (details.isCanceled) {
        return
      }
      handleCommitOpenChange(nextOpen, details)
      if (details.isCanceled) {
        return
      }
      if (!isOpenControlled) {
        setUncontrolledOpen(nextOpen)
      }
    },
    [handleCommitOpenChange, isOpenControlled, onOpenChange],
  )

  const baseState = useMemo<DatePickerBaseState>(
    () => ({
      surface,
      edge,
      open,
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
      open,
      required,
      resolvedToday,
      surface,
      timeZone,
      today,
    ],
  )

  const syncNumberOfMonths = useCallback((months: number) => {
    numberOfMonthsRef.current = months
  }, [])

  const announceCommitted = useCallback(() => {
    announce(committedValueRef.current)
  }, [announce])

  const announceEmpty = useCallback(() => {
    announce(emptyValue)
  }, [announce, emptyValue])

  const announceReset = useCallback(() => {
    announce(resetValueRef.current)
  }, [announce])

  const baseActions = useMemo<DatePickerBaseActions<TValue>>(
    () => ({
      setMonth: handleMonthChange,
      applyPreset,
      announce,
      announceCommitted,
      announceEmpty,
      announceReset,
      syncNumberOfMonths,
      close: requestClose,
    }),
    [
      announce,
      announceCommitted,
      announceEmpty,
      announceReset,
      applyPreset,
      handleMonthChange,
      requestClose,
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
    [defaultNumberOfMonths, emptyValue, initialFocus, isEqual, mode],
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
    <SelectionCommitProvider value={commit.contextValue}>
      <DatePickerBaseContext
        value={baseContextValue as AnyDatePickerBaseContextValue}
      >
        <ResponsivePopover
          responsive={responsive}
          open={open}
          onOpenChange={handlePopoverOpenChange}
          onOpenChangeComplete={onOpenChangeComplete}
          actionsRef={effectiveActionsRef}
          modal={modal}
          drawerProps={drawerProps}
          sheetProps={sheetProps}
        >
          {children}
        </ResponsivePopover>
        {getSelectionAnnouncement !== undefined ? (
          <div
            data-slot="date-picker-live-region"
            data-announcement-seq={announcement.seq}
            role="status"
            aria-live="polite"
            aria-atomic="true"
            className="sr-only"
          >
            <span key={announcement.seq}>{announcement.text}</span>
          </div>
        ) : null}
      </DatePickerBaseContext>
    </SelectionCommitProvider>
  )
}

export interface DatePickerTriggerBaseProps extends ResponsivePopoverTriggerProps {
  readonly mode?: DatePickerMode | undefined
}

export function DatePickerTriggerBase({
  mode,
  ...props
}: DatePickerTriggerBaseProps) {
  const { meta } = useDatePickerBase(mode)

  return (
    <ResponsivePopoverTrigger
      {...(meta.mode === "range"
        ? { "data-date-range-picker-trigger": "" }
        : { "data-date-picker-trigger": "" })}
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
  const commit = useSelectionCommitContext<DatePickerModeValueMap[TMode]>()
  const committed = commit.state.committedValue

  let content: ReactNode
  let isPlaceholder = false

  if (typeof children === "function") {
    content = children(committed)
  } else if (children !== undefined) {
    content = children
  } else if (hasValue(committed)) {
    content =
      format !== undefined
        ? format(committed)
        : defaultFormat(committed, {
            locale: state.locale,
            timeZone: state.timeZone,
            formatOptions,
          })
  } else {
    content = placeholder ?? null
    isPlaceholder = true
  }

  return (
    <span
      data-slot={dataSlot}
      data-placeholder={isPlaceholder ? "" : undefined}
      className={cn(
        "truncate",
        isPlaceholder && !state.open && "text-muted-foreground",
        className,
      )}
      {...props}
    >
      {content}
    </span>
  )
}

export interface DatePickerContentBaseProps extends ResponsivePopoverContentProps {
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
  const { state, meta } = useDatePickerBase(mode)
  const pickerSurface = normalizeSurfaceKind(state.surface)
  const mergedPopupRef = useMergedRefs(meta.popupRef, ref)

  return (
    <ResponsivePopoverContent
      ref={mergedPopupRef}
      {...(meta.mode === "range"
        ? { "data-date-range-picker-content": "" }
        : { "data-date-picker-content": "" })}
      align={align}
      sideOffset={sideOffset}
      initialFocus={initialFocus ?? meta.initialFocus}
      className={cn(
        state.surface === "popover" ? "w-auto p-0" : "p-0",
        className,
      )}
      innerClassName={cn("data-[edge=bottom]:pb-0", innerClassName)}
      {...props}
    >
      <ResponsivePickerFrame
        surface={pickerSurface}
        edge={state.edge}
        className="data-[surface=native]:has-[>[data-presets-layout=side]]:grid data-[surface=native]:has-[>[data-presets-layout=side]]:grid-cols-[auto_1fr]"
      >
        {children}
      </ResponsivePickerFrame>
    </ResponsivePopoverContent>
  )
}

export type DatePickerHeaderBaseProps = ResponsivePopoverHeaderProps

export function DatePickerHeaderBase({
  className,
  ...props
}: DatePickerHeaderBaseProps) {
  const { state } = useDatePickerBase()

  return (
    <ResponsivePickerHeader
      data-slot="date-picker-header"
      className="col-span-full"
    >
      <ResponsivePopoverHeader
        className={cn(
          state.surface === "popover" && "border-b border-border px-3 py-2.5",
          className,
        )}
        {...props}
      />
    </ResponsivePickerHeader>
  )
}

export interface DatePickerTitleBaseProps extends ResponsivePopoverTitleProps {
  readonly mode?: DatePickerMode | undefined
}

export function DatePickerTitleBase({
  mode,
  ...props
}: DatePickerTitleBaseProps) {
  const { meta } = useDatePickerBase(mode)

  return (
    <ResponsivePopoverTitle
      {...(meta.mode === "range"
        ? { "data-date-range-picker-title": "" }
        : { "data-date-picker-title": "" })}
      {...props}
    />
  )
}

export interface DatePickerDescriptionBaseProps extends ResponsivePopoverDescriptionProps {
  readonly mode?: DatePickerMode | undefined
}

export function DatePickerDescriptionBase({
  mode,
  ...props
}: DatePickerDescriptionBaseProps) {
  const { meta } = useDatePickerBase(mode)

  return (
    <ResponsivePopoverDescription
      {...(meta.mode === "range"
        ? { "data-date-range-picker-description": "" }
        : { "data-date-picker-description": "" })}
      {...props}
    />
  )
}

export interface DatePickerCloseBaseProps extends ResponsivePopoverCloseProps {
  readonly mode?: DatePickerMode | undefined
}

export function DatePickerCloseBase({
  mode,
  ...props
}: DatePickerCloseBaseProps) {
  const { meta } = useDatePickerBase(mode)

  return (
    <ResponsivePopoverClose
      {...(meta.mode === "range"
        ? { "data-date-range-picker-close": "" }
        : { "data-date-picker-close": "" })}
      {...props}
    />
  )
}

export interface DatePickerPresetsBaseProps extends ComponentProps<"div"> {
  readonly layout?: DatePickerPresetsLayout | undefined
  readonly popoverPlacement?: DatePickerPresetsPopoverPlacement | undefined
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
  const { state } = useDatePickerBase()
  const resolvedLayout = resolveDatePickerPresetsLayout(
    layout,
    popoverPlacement,
    state.surface,
    state.edge,
  )

  return (
    <DatePickerPresetsLayoutContext value={resolvedLayout}>
      <div
        data-slot="date-picker-presets"
        data-surface={state.surface}
        data-presets-layout={resolvedLayout}
        data-base-ui-swipe-ignore={resolvedLayout === "rail" ? "x" : undefined}
        role={role}
        aria-label={ariaLabel ?? (ariaLabelledBy ? undefined : "Date presets")}
        aria-labelledby={ariaLabelledBy}
        className={cn(
          "shrink-0",
          resolvedLayout === "side" &&
            "flex min-w-36 flex-col gap-1 border-r border-border p-2",
          resolvedLayout === "bottom" &&
            "order-2 flex flex-wrap items-center gap-1.5 border-t border-border p-2",
          resolvedLayout === "rail" &&
            "flex flex-nowrap items-center gap-1.5 overflow-x-auto border-b border-border px-3 py-2",
          resolvedLayout === "wrap" &&
            "flex flex-wrap items-center gap-1.5 border-b border-border px-3 py-2",
          className,
        )}
        {...props}
      >
        {children}
      </div>
    </DatePickerPresetsLayoutContext>
  )
}

type PresetButtonClickEvent = Parameters<
  NonNullable<ComponentProps<typeof Button>["onClick"]>
>[0]

export interface DatePickerPresetBaseProps<TValue> extends Omit<
  ComponentProps<typeof Button>,
  "value" | "className"
> {
  readonly value: TValue | ((today: Date) => TValue)
  readonly className?: string | undefined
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
  type = "button",
  onClick,
  className,
  ...props
}: DatePickerModePresetBaseProps<TMode>) {
  type TValue = DatePickerModeValueMap[TMode]

  const { state, actions, meta } = useDatePickerBase(mode)
  const commit = useSelectionCommitContext<TValue>()
  const resolvedLayout = use(DatePickerPresetsLayoutContext)

  const resolvedPresetValue = isPresetResolver(value)
    ? value(state.resolvedToday)
    : value
  const isActive = meta.isValueEqual(resolvedPresetValue, commit.state.value)
  const isAdapted = state.surface !== "popover"

  let resolvedVariant = variant
  if (resolvedVariant === undefined) {
    if (isActive) {
      resolvedVariant = "secondary"
    } else if (resolvedLayout === "side") {
      resolvedVariant = "ghost"
    } else {
      resolvedVariant = "outline"
    }
  }
  const resolvedSize = size ?? (isAdapted ? "default" : "sm")

  const handleClick = (event: PresetButtonClickEvent) => {
    onClick?.(event)
    if (!event.defaultPrevented) {
      actions.applyPreset(value)
    }
  }

  return (
    <Button
      data-slot="date-picker-preset"
      data-surface={state.surface}
      data-active={isActive ? "true" : undefined}
      type={type}
      variant={resolvedVariant}
      size={resolvedSize}
      aria-current={isActive ? "true" : undefined}
      onClick={handleClick}
      className={cn(
        resolvedLayout === "side" && "w-full justify-start",
        resolvedLayout === "rail" && "shrink-0",
        "any-pointer-coarse:min-h-11",
        isAdapted && "min-h-11 px-3",
        className,
      )}
      {...props}
    />
  )
}

export type DatePickerCalendarBaseProps = Omit<
  PropsBase,
  "mode" | "required" | "numberOfMonths" | "defaultMonth"
> & {
  readonly numberOfMonths?: ResponsiveNumberOfMonths | undefined
  readonly buttonVariant?: ComponentProps<typeof Button>["variant"] | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

export type DatePickerCalendarSelectionProps =
  | {
      readonly mode: "single"
      readonly required: boolean
      readonly selected: Date | undefined
      readonly onSelect: (next: Date | undefined) => void
    }
  | {
      readonly mode: "range"
      readonly required: boolean
      readonly selected: DateRange | undefined
      readonly onSelect: (next: DateRange | undefined) => void
      readonly excludeDisabled?: PropsRange["excludeDisabled"]
      readonly resetOnSelect?: PropsRange["resetOnSelect"]
      readonly min?: PropsRange["min"]
      readonly max?: PropsRange["max"]
    }

export interface DatePickerCalendarAdapterProps extends DatePickerCalendarBaseProps {
  readonly selection: DatePickerCalendarSelectionProps
  readonly wrapperRef?: Ref<HTMLDivElement> | undefined
}

function buildCalendarSelectionProps(
  selection: DatePickerCalendarSelectionProps,
): PropsSingle | PropsSingleRequired | PropsRange | PropsRangeRequired {
  if (selection.mode === "single") {
    const onSelect = (next: Date | undefined) => {
      selection.onSelect(next)
    }
    return selection.required
      ? {
          mode: "single",
          required: true,
          selected: selection.selected,
          onSelect,
        }
      : {
          mode: "single",
          required: false,
          selected: selection.selected,
          onSelect,
        }
  }

  const rangeShared = {
    selected: selection.selected,
    onSelect: (next: DateRange | undefined) => {
      selection.onSelect(next)
    },
    excludeDisabled: selection.excludeDisabled,
    resetOnSelect: selection.resetOnSelect,
    min: selection.min,
    max: selection.max,
  }

  return selection.required
    ? { mode: "range", required: true, ...rangeShared }
    : { mode: "range", required: false, ...rangeShared }
}

/**
 * Zero-fork adapter around unmodified host `Calendar` (`react-day-picker` v10):
 * - Merges module-level hoisted `STABLE_CALENDAR_COMPONENTS` under consumer
 *   `components` overrides (preventing DOM remounts, restoring `ref`-backed
 *   keyboard navigation, and adding `data-base-ui-swipe-ignore` on dropdowns).
 * - Composes full base stock classes + `getDefaultClassNames()[key]` via `cn`
 *   on every overridden `classNames` key (`root`, `nav`, `button_previous`,
 *   `button_next`, `caption_label`, `dropdown`, `dropdown_root`) without
 *   stripping stock positioning or `buttonVariants`.
 * - Applies responsive `--cell-size` (`44px` on Drawer/Sheet and coarse
 *   Popover, clamped 8-column width + `min-h-11` with `showWeekNumber`),
 *   `fixedWeeks`, `bg-transparent`, and lifted `month` / `numberOfMonths`.
 */
export function DatePickerCalendarAdapter({
  selection,
  className,
  classNames,
  components,
  captionLayout = "label",
  buttonVariant = "ghost",
  numberOfMonths: numberOfMonthsProp,
  fixedWeeks: fixedWeeksProp,
  month: monthProp,
  onMonthChange: onMonthChangeProp,
  locale: localeProp,
  timeZone: timeZoneProp,
  today: todayProp,
  dateLib: dateLibProp,
  showWeekNumber,
  ref,
  wrapperRef,
  ...props
}: DatePickerCalendarAdapterProps) {
  const { state, actions, meta } = useDatePickerBase()
  const isAdapted = state.surface !== "popover"
  const resolvedLocale = localeProp ?? state.locale
  const resolvedTimeZone = timeZoneProp ?? state.timeZone
  const resolvedMonths = resolveNumberOfMonths(
    numberOfMonthsProp,
    state.surface,
    meta.defaultNumberOfMonths,
  )

  const { setMonth, syncNumberOfMonths } = actions
  const mergedWrapperRef = useMergedRefs(wrapperRef, ref)

  useIsomorphicLayoutEffect(() => {
    syncNumberOfMonths(resolvedMonths)
  }, [resolvedMonths, syncNumberOfMonths])

  const mergedComponents = useMemo<Partial<CustomComponents>>(
    () =>
      components !== undefined
        ? { ...STABLE_CALENDAR_COMPONENTS, ...components }
        : STABLE_CALENDAR_COMPONENTS,
    [components],
  )

  const mergedClassNames = useMemo<Partial<ClassNames>>(() => {
    const baseOverrides: Partial<ClassNames> = {
      root: cn(
        "w-fit",
        isAdapted && "mx-auto w-full max-w-sm",
        DEFAULT_CALENDAR_CLASS_NAMES.root,
        classNames?.root,
      ),
      nav: cn(
        "pointer-events-none absolute inset-x-0 top-0 flex w-full items-center justify-between gap-1",
        DEFAULT_CALENDAR_CLASS_NAMES.nav,
        classNames?.nav,
      ),
      button_previous: cn(
        buttonVariants({ variant: buttonVariant, size: "icon" }),
        "pointer-events-auto size-(--cell-size) select-none aria-disabled:opacity-50",
        DEFAULT_CALENDAR_CLASS_NAMES.button_previous,
        classNames?.button_previous,
      ),
      button_next: cn(
        buttonVariants({ variant: buttonVariant, size: "icon" }),
        "pointer-events-auto size-(--cell-size) select-none aria-disabled:opacity-50",
        DEFAULT_CALENDAR_CLASS_NAMES.button_next,
        classNames?.button_next,
      ),
      caption_label: cn(
        "font-medium select-none",
        captionLayout === "label"
          ? "text-sm"
          : "flex items-center gap-1 rounded-(--cell-radius) text-sm",
        isAdapted && "flex h-(--cell-size) items-center",
        DEFAULT_CALENDAR_CLASS_NAMES.caption_label,
        classNames?.caption_label,
      ),
      dropdown_root: cn(
        "relative rounded-(--cell-radius)",
        DEFAULT_CALENDAR_CLASS_NAMES.dropdown_root,
        classNames?.dropdown_root,
      ),
      dropdown: cn(
        "absolute inset-0 bg-popover opacity-0 any-pointer-coarse:text-base",
        DEFAULT_CALENDAR_CLASS_NAMES.dropdown,
        classNames?.dropdown,
      ),
      day_button: cn(
        DEFAULT_CALENDAR_CLASS_NAMES.day_button,
        classNames?.day_button,
      ),
    }

    if (isAdapted && showWeekNumber === true) {
      baseOverrides.day = cn(
        "group/day relative aspect-auto h-full w-full rounded-(--cell-radius) p-0 text-center select-none [&:last-child[data-selected=true]_button]:rounded-r-(--cell-radius) [&:nth-child(2)[data-selected=true]_button]:rounded-l-(--cell-radius)",
        DEFAULT_CALENDAR_CLASS_NAMES.day,
        classNames?.day,
      )
    }

    return {
      ...classNames,
      ...baseOverrides,
    }
  }, [buttonVariant, captionLayout, classNames, isAdapted, showWeekNumber])

  const handleMonthChange = useCallback(
    (nextMonth: Date) => {
      setMonth(nextMonth)
      onMonthChangeProp?.(nextMonth)
    },
    [onMonthChangeProp, setMonth],
  )

  const mergedDateLib = useMemo<PropsBase["dateLib"]>(() => {
    if (dateLibProp?.format !== undefined) {
      return dateLibProp
    }
    return {
      ...dateLibProp,
      // `react-day-picker` v10's default English `labelDayButton` formats via
      // `dateLib.format(date, "PPPP")`, emitting ordinal days ("15th") that
      // fail WCAG 2.5.3 `label-content-name-mismatch` against visible "15".
      // Formatting `"PPPP"` with cardinal `Intl.DateTimeFormat` keeps v10's
      // `"Today"`/`"selected"` modifier announcements, locale translations, and
      // explicit consumer `labels` completely unmodified.
      format: (date, formatStr, options) => {
        if (formatStr === "PPPP") {
          return formatDateValue(date, {
            locale: options?.locale ?? resolvedLocale,
            timeZone: resolvedTimeZone,
            formatOptions: FULL_DATE_FORMAT_OPTIONS,
          })
        }
        return formatDate(date, formatStr, options)
      },
    }
  }, [dateLibProp, resolvedLocale, resolvedTimeZone])

  const sharedCalendarProps = {
    captionLayout,
    buttonVariant,
    numberOfMonths: resolvedMonths,
    fixedWeeks: fixedWeeksProp ?? isAdapted,
    month: monthProp ?? state.month,
    onMonthChange: handleMonthChange,
    locale: resolvedLocale,
    timeZone: resolvedTimeZone,
    today: todayProp ?? state.today,
    dateLib: mergedDateLib,
    showWeekNumber,
    classNames: mergedClassNames,
    components: mergedComponents,
    ...props,
  }

  let surfaceCalendarClass: string
  if (!isAdapted) {
    surfaceCalendarClass = "any-pointer-coarse:[--cell-size:--spacing(11)]"
  } else if (showWeekNumber) {
    surfaceCalendarClass =
      "bg-transparent [--cell-size:clamp(2.5rem,calc((100vw-3rem)/8),2.75rem)]"
  } else {
    surfaceCalendarClass = "bg-transparent [--cell-size:--spacing(11)]"
  }
  const calendarClassName = cn(surfaceCalendarClass, className)

  const selectionProps = buildCalendarSelectionProps(selection)

  return (
    <ResponsivePickerScrollBody
      ref={mergedWrapperRef}
      data-slot="date-picker-calendar"
      data-surface={state.surface}
      className={isAdapted ? "px-2 py-2" : "order-1"}
    >
      <Calendar
        {...sharedCalendarProps}
        {...selectionProps}
        className={calendarClassName}
      />
    </ResponsivePickerScrollBody>
  )
}

export type DatePickerFooterBaseProps = SelectionCommitFooterProps

export type DatePickerActionBaseProps = SelectionCommitActionButtonProps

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

  return <SelectionCommitApply onClick={handleClick} {...props} />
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
    if (
      !event.defaultPrevented &&
      commit.state.mode === "staged" &&
      commit.state.canClear
    ) {
      actions.announceEmpty()
    }
  }

  return (
    <SelectionCommitClear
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
    if (
      !event.defaultPrevented &&
      commit.state.mode === "staged" &&
      commit.state.canReset
    ) {
      actions.announceReset()
    }
  }

  return <SelectionCommitReset onClick={handleClick} {...props} />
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

  return <SelectionCommitCancel onClick={handleClick} {...props} />
}

const DEFAULT_DATE_PICKER_FOOTER_ACTIONS = (
  <>
    <DatePickerClearBase className="mr-auto" />
    <DatePickerApplyBase />
  </>
)

export function DatePickerFooterBase({
  className,
  children,
  ...props
}: DatePickerFooterBaseProps) {
  return (
    <SelectionCommitFooter
      className={cn("order-3 col-span-full", className)}
      {...props}
    >
      {children ?? DEFAULT_DATE_PICKER_FOOTER_ACTIONS}
    </SelectionCommitFooter>
  )
}
