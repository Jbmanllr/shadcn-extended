"use client"

import {
  createContext,
  memo,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type ComponentProps,
  type CSSProperties,
  type Ref,
  type RefObject,
} from "react"
import { cn } from "cn"
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "lucide-react"
import {
  DateLib,
  TZDate,
  defaultLocale,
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
  type RootProps,
  type WeekNumberProps,
} from "react-day-picker"

import { Button, buttonVariants } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  FULL_DATE_FORMAT_OPTIONS,
  formatDateValue,
  getCachedDateTimeFormat,
  getTodayInTimeZone,
  resolveCivilDateInTimeZone,
  startOfMonthInTimeZone,
} from "@/lib/calendar-date-helpers"
import {
  getWallDateTimeParts,
  isValidDate,
  normalizeTimeZone,
} from "@systheme/time/dst"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"

const DEFAULT_CALENDAR_CLASS_NAMES = getDefaultClassNames()
const DEFAULT_DROPDOWN_FUTURE_YEARS = 10
const DAY_DATA_FORMAT_OPTIONS: Intl.DateTimeFormatOptions = Object.freeze({})

interface CalendarDayButtonContextValue {
  readonly localeCode: string | undefined
  readonly timeZone: string | undefined
  readonly propsVersion: object
}

const DEFAULT_CALENDAR_DAY_BUTTON_CONTEXT: CalendarDayButtonContextValue =
  Object.freeze({
    localeCode: undefined,
    timeZone: undefined,
    propsVersion: Object.freeze({}),
  })

const CalendarDayButtonContext = createContext<CalendarDayButtonContextValue>(
  DEFAULT_CALENDAR_DAY_BUTTON_CONTEXT,
)

function buildCalendarDayButtonContext(
  localeCode: string | undefined,
  timeZone: string | undefined,
  ..._versionDeps: readonly unknown[]
): CalendarDayButtonContextValue {
  return {
    localeCode,
    timeZone,
    propsVersion: {},
  }
}

const VOLATILE_DAY_BUTTON_HANDLER_KEYS = new Set<string>([
  "onClick",
  "onBlur",
  "onFocus",
  "onKeyDown",
  "onMouseEnter",
  "onMouseLeave",
])

function areModifiersEqual(
  prev: DayButtonProps["modifiers"],
  next: DayButtonProps["modifiers"],
): boolean {
  if (prev === next) {
    return true
  }
  const prevKeys = Object.keys(prev)
  const nextKeys = Object.keys(next)
  if (prevKeys.length !== nextKeys.length) {
    return false
  }
  for (const key of prevKeys) {
    if (!Object.hasOwn(next, key) || prev[key] !== next[key]) {
      return false
    }
  }
  return true
}

function areFlatStylesEqual(
  prev: CSSProperties | undefined,
  next: CSSProperties | undefined,
): boolean {
  if (prev === next) {
    return true
  }
  if (prev === undefined || next === undefined) {
    return false
  }
  const prevRecord = prev as Record<string, unknown>
  const nextRecord = next as Record<string, unknown>
  const prevKeys = Object.keys(prevRecord)
  const nextKeys = Object.keys(nextRecord)
  if (prevKeys.length !== nextKeys.length) {
    return false
  }
  for (const key of prevKeys) {
    if (
      !Object.hasOwn(nextRecord, key) ||
      !Object.is(prevRecord[key], nextRecord[key])
    ) {
      return false
    }
  }
  return true
}

function DayButtonFocusActivator({
  buttonRef,
}: {
  readonly buttonRef: RefObject<HTMLButtonElement | null>
}) {
  useEffect(() => {
    buttonRef.current?.focus()
  }, [buttonRef])
  return null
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
 * Hoisted memoized `DayButton` override fixing upstream host `Calendar` defects
 * without forking: merges external `ref` with the internal focus ref
 * (`shadcn-ui/ui#9401`), subscribes only to narrow `CalendarDayButtonContext`
 * (never `DayPicker`'s volatile context), formats `data-day` via cached
 * `Intl.DateTimeFormat`, mounts a focus effect strictly when `modifiers.focused`
 * is `true`, and omits `dark:hover:text-foreground`.
 */
type StableCalendarDayButtonProps = DayButtonProps & {
  readonly ref?: Ref<HTMLButtonElement> | undefined
}

function areCalendarDayButtonPropsEqual(
  prev: StableCalendarDayButtonProps,
  next: StableCalendarDayButtonProps,
): boolean {
  const prevRecord = prev as unknown as Record<string, unknown>
  const nextRecord = next as unknown as Record<string, unknown>
  const prevKeys = Object.keys(prevRecord)
  const nextKeys = Object.keys(nextRecord)
  if (prevKeys.length !== nextKeys.length) {
    return false
  }
  for (const key of prevKeys) {
    if (!Object.hasOwn(nextRecord, key)) {
      return false
    }
    if (VOLATILE_DAY_BUTTON_HANDLER_KEYS.has(key)) {
      if (Boolean(prevRecord[key]) !== Boolean(nextRecord[key])) {
        return false
      }
      continue
    }
    if (key === "day") {
      if (
        prev.day.isoDate !== next.day.isoDate ||
        prev.day.displayMonthId !== next.day.displayMonthId ||
        prev.day.outside !== next.day.outside ||
        !Object.is(prev.day.date.getTime(), next.day.date.getTime())
      ) {
        return false
      }
      continue
    }
    if (key === "modifiers") {
      if (!areModifiersEqual(prev.modifiers, next.modifiers)) {
        return false
      }
      continue
    }
    if (key === "style") {
      if (!areFlatStylesEqual(prev.style, next.style)) {
        return false
      }
      continue
    }
    if (!Object.is(prevRecord[key], nextRecord[key])) {
      return false
    }
  }
  return true
}

const StableCalendarDayButton = memo(function StableCalendarDayButton({
  className,
  day,
  modifiers,
  ref: externalRef,
  ...props
}: StableCalendarDayButtonProps) {
  const { localeCode, timeZone } = use(CalendarDayButtonContext)

  const ref = useRef<HTMLButtonElement>(null)
  const mergedRef = useMergedRefs(ref, externalRef)

  const dayTimeZone =
    timeZone ?? (day.date instanceof TZDate ? day.date.timeZone : undefined)
  const formattedDay = isValidDate(day.date)
    ? getCachedDateTimeFormat(
        localeCode,
        dayTimeZone,
        DAY_DATA_FORMAT_OPTIONS,
      ).format(day.date)
    : undefined

  return (
    <>
      <Button
        {...props}
        ref={mergedRef}
        variant="ghost"
        size="icon"
        data-day={formattedDay}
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
          className,
        )}
      />
      {modifiers.focused ? <DayButtonFocusActivator buttonRef={ref} /> : null}
    </>
  )
}, areCalendarDayButtonPropsEqual)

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
    // `react-day-picker` v10 types `CustomComponents["DayButton"]` as a plain
    // function returning `JSX.Element`, while rendering it via
    // `React.createElement(components.DayButton, ...)`, which supports `memo`.
    DayButton:
      StableCalendarDayButton as unknown as CustomComponents["DayButton"],
    WeekNumber: StableCalendarWeekNumber,
    Dropdown: StableCalendarDropdown,
  })

export type CalendarSurface = "popover" | "drawer" | "sheet"

export type ResponsiveCalendarNumberOfMonths =
  number | Partial<Record<CalendarSurface, number>>

export type DatePickerCalendarBaseProps = Omit<
  PropsBase,
  "mode" | "required" | "numberOfMonths" | "defaultMonth"
> & {
  readonly numberOfMonths?: ResponsiveCalendarNumberOfMonths | undefined
  readonly buttonVariant?: ComponentProps<typeof Button>["variant"] | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

export type CalendarAdapterSelectionProps =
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

export interface CalendarAdapterProps extends Omit<
  DatePickerCalendarBaseProps,
  "numberOfMonths" | "ref"
> {
  readonly selection: CalendarAdapterSelectionProps
  /** Renders compact uniform `44 px` adapted mobile cells (`aspect-auto h-(--cell-size) min-h-11`) when `true`; preserves `aspect-square` on **Native Surface** when `false`. */
  readonly adapted?: boolean | undefined
  /** Resolved number of months to display (defaults to `1`). */
  readonly numberOfMonths?: number | undefined
  /** Optional pre-resolved start-of-day anchor in `timeZone` for dropdown `defaultEndMonth`. */
  readonly resolvedToday?: Date | undefined
}

function resolveDateLibLocale(
  raw:
    | Partial<Locale>
    | Pick<Locale, "localize" | "formatLong" | "options">
    | undefined,
): Locale | undefined {
  if (raw === undefined) {
    return undefined
  }
  return { ...defaultLocale, ...raw }
}

function sanitizeDateForTimeZone(
  date: Date | undefined,
  resolvedTimeZone: string | undefined,
): Date | undefined {
  if (!isValidDate(date)) {
    return undefined
  }
  return resolvedTimeZone !== undefined
    ? new TZDate(date.getTime(), resolvedTimeZone)
    : date
}

/**
 * Props-driven zero-fork adapter around unmodified host `Calendar`
 * (`react-day-picker` v10), shared across date and datetime picker families
 * without reading external picker context or rendering scroll chrome:
 * - Merges module-level hoisted `STABLE_CALENDAR_COMPONENTS` under consumer
 *   `components` overrides (preventing DOM remounts, restoring `ref`-backed
 *   keyboard navigation, and adding `data-base-ui-swipe-ignore` on dropdowns).
 * - Composes full base stock classes + `getDefaultClassNames()[key]` via `cn`
 *   on every overridden `classNames` key (`root`, `nav`, `button_previous`,
 *   `button_next`, `caption_label`, `dropdown`, `day`, `day_button`, plus
 *   `dropdown_root` only when consumers explicitly supply it so stock
 *   `Calendar` preset styling survives untouched) without stripping stock
 *   positioning or `buttonVariants`.
 * - Standardizes uniform `44 px` adapted mobile cells (`aspect-auto
 *   h-(--cell-size) min-h-11` on `day_button` and `showWeekNumber`-branched
 *   left selection border-radius on `day`) while preserving `aspect-square` on
 *   **Native Surface** `Popover`.
 * - Guards `timeZone`, `month`, `today`, `startMonth`, `endMonth`, and
 *   `selected` via `normalizeTimeZone` / `isValidDate` and computes timezone-
 *   aware `defaultEndMonth` bounds for year dropdowns.
 */
export const CalendarAdapter = memo(function CalendarAdapter({
  selection,
  adapted = false,
  className,
  classNames,
  components,
  captionLayout = "label",
  buttonVariant = "ghost",
  numberOfMonths = 1,
  fixedWeeks: fixedWeeksProp,
  month: monthProp,
  onMonthChange: onMonthChangeProp,
  locale,
  timeZone: timeZoneProp,
  today: todayProp,
  resolvedToday: resolvedTodayProp,
  startMonth: startMonthProp,
  endMonth: endMonthProp,
  dateLib: dateLibProp,
  showWeekNumber,
  ...props
}: CalendarAdapterProps) {
  const resolvedTimeZone = normalizeTimeZone(timeZoneProp)
  const todayEpochMs = isValidDate(todayProp) ? todayProp.getTime() : undefined
  const monthEpochMs = isValidDate(monthProp) ? monthProp.getTime() : undefined
  const startMonthEpochMs = isValidDate(startMonthProp)
    ? startMonthProp.getTime()
    : undefined
  const endMonthEpochMs = isValidDate(endMonthProp)
    ? endMonthProp.getTime()
    : undefined

  const validToday = useMemo(
    () => (todayEpochMs !== undefined ? new Date(todayEpochMs) : undefined),
    [todayEpochMs],
  )
  const validMonth = useMemo(
    () =>
      monthEpochMs !== undefined
        ? startOfMonthInTimeZone(new Date(monthEpochMs), resolvedTimeZone)
        : undefined,
    [monthEpochMs, resolvedTimeZone],
  )
  const validStartMonth = useMemo(
    () =>
      startMonthEpochMs !== undefined
        ? sanitizeDateForTimeZone(new Date(startMonthEpochMs), resolvedTimeZone)
        : undefined,
    [resolvedTimeZone, startMonthEpochMs],
  )
  const validEndMonth = useMemo(
    () =>
      endMonthEpochMs !== undefined
        ? sanitizeDateForTimeZone(new Date(endMonthEpochMs), resolvedTimeZone)
        : undefined,
    [endMonthEpochMs, resolvedTimeZone],
  )

  const mergedComponents = useMemo<Partial<CustomComponents>>(
    () =>
      components !== undefined
        ? { ...STABLE_CALENDAR_COMPONENTS, ...components }
        : STABLE_CALENDAR_COMPONENTS,
    [components],
  )

  const mergedClassNames = useMemo<Partial<ClassNames>>(() => {
    const { dropdown_root: consumerDropdownRoot, ...restClassNames } =
      classNames ?? {}

    const baseOverrides: Partial<ClassNames> = {
      root: cn(
        "w-fit",
        adapted && "mx-auto w-full max-w-sm",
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
        adapted && "flex h-(--cell-size) items-center",
        DEFAULT_CALENDAR_CLASS_NAMES.caption_label,
        classNames?.caption_label,
      ),
      ...(consumerDropdownRoot !== undefined
        ? {
            dropdown_root: cn(
              "relative rounded-(--cell-radius)",
              DEFAULT_CALENDAR_CLASS_NAMES.dropdown_root,
              consumerDropdownRoot,
            ),
          }
        : {}),
      dropdown: cn(
        "absolute inset-0 bg-popover opacity-0 any-pointer-coarse:text-base",
        DEFAULT_CALENDAR_CLASS_NAMES.dropdown,
        classNames?.dropdown,
      ),
      day: cn(
        "group/day relative h-full w-full rounded-(--cell-radius) p-0 text-center select-none [&:last-child[data-selected=true]_button]:rounded-r-(--cell-radius)",
        adapted ? "aspect-auto" : "aspect-square",
        showWeekNumber === true
          ? "[&:nth-child(2)[data-selected=true]_button]:rounded-l-(--cell-radius)"
          : "[&:first-child[data-selected=true]_button]:rounded-l-(--cell-radius)",
        DEFAULT_CALENDAR_CLASS_NAMES.day,
        classNames?.day,
      ),
      day_button: cn(
        DEFAULT_CALENDAR_CLASS_NAMES.day_button,
        adapted && "aspect-auto h-(--cell-size) min-h-11",
        classNames?.day_button,
      ),
      today: cn(
        "rounded-(--cell-radius) bg-muted text-foreground data-[outside=true]:text-foreground data-[selected=true]:rounded-none",
        DEFAULT_CALENDAR_CLASS_NAMES.today,
        classNames?.today,
      ),
    }

    return {
      ...restClassNames,
      ...baseOverrides,
    }
  }, [adapted, buttonVariant, captionLayout, classNames, showWeekNumber])

  const onMonthChangeRef = useRef(onMonthChangeProp)
  const resolvedTimeZoneRef = useRef(resolvedTimeZone)
  useIsomorphicLayoutEffect(() => {
    onMonthChangeRef.current = onMonthChangeProp
    resolvedTimeZoneRef.current = resolvedTimeZone
  }, [onMonthChangeProp, resolvedTimeZone])

  const handleMonthChange = useCallback((nextMonth: Date) => {
    const callback = onMonthChangeRef.current
    if (callback === undefined) {
      return
    }
    const normalized = startOfMonthInTimeZone(
      nextMonth,
      resolvedTimeZoneRef.current,
    )
    if (normalized !== undefined) {
      callback(normalized)
    }
  }, [])

  const mergedDateLib = useMemo<PropsBase["dateLib"]>(() => {
    if (dateLibProp?.format !== undefined) {
      return dateLibProp
    }
    const baseLocale = resolveDateLibLocale(locale)
    const baseDateLib = new DateLib({
      ...(baseLocale !== undefined ? { locale: baseLocale } : {}),
      ...(resolvedTimeZone !== undefined ? { timeZone: resolvedTimeZone } : {}),
    })
    let cachedOptions: Parameters<DateLib["format"]>[2]
    let cachedDateLib = baseDateLib
    return {
      ...dateLibProp,
      // `react-day-picker` v10's default English `labelDayButton` formats via
      // `dateLib.format(date, "PPPP")`, emitting ordinal days ("15th") that
      // fail WCAG 2.5.3 `label-content-name-mismatch` against visible "15".
      // Formatting `"PPPP"` with cardinal `Intl.DateTimeFormat` keeps v10's
      // `"Today"`/`"selected"` modifier announcements, locale translations, and
      // explicit consumer `labels` completely unmodified.
      format: (date, formatStr, options) => {
        if (!isValidDate(date)) {
          return ""
        }
        if (formatStr === "PPPP") {
          return formatDateValue(date, {
            locale: options?.locale ?? locale,
            timeZone: resolvedTimeZone,
            formatOptions: FULL_DATE_FORMAT_OPTIONS,
          })
        }
        if (options === undefined) {
          return baseDateLib.format(date, formatStr)
        }
        if (options !== cachedOptions) {
          cachedOptions = options
          const { locale: optionLocale, ...restOptions } = options
          const effectiveLocale = resolveDateLibLocale(optionLocale ?? locale)
          cachedDateLib = new DateLib({
            ...restOptions,
            ...(effectiveLocale !== undefined
              ? { locale: effectiveLocale }
              : {}),
            ...(resolvedTimeZone !== undefined
              ? { timeZone: resolvedTimeZone }
              : {}),
          })
        }
        return cachedDateLib.format(date, formatStr)
      },
    }
  }, [dateLibProp, locale, resolvedTimeZone])

  const hasYearDropdown =
    captionLayout === "dropdown" || captionLayout === "dropdown-years"
  const effectiveToday = isValidDate(resolvedTodayProp)
    ? resolvedTodayProp
    : getTodayInTimeZone(resolvedTimeZone, validToday)
  const anchorYear =
    getWallDateTimeParts(effectiveToday, resolvedTimeZone)?.year ??
    effectiveToday.getFullYear()
  const startMonthYear =
    validStartMonth !== undefined
      ? getWallDateTimeParts(validStartMonth, resolvedTimeZone)?.year
      : undefined

  const defaultEndMonth = useMemo(() => {
    if (!hasYearDropdown || validEndMonth !== undefined) {
      return undefined
    }
    const endYear = Math.max(
      anchorYear + DEFAULT_DROPDOWN_FUTURE_YEARS,
      startMonthYear ?? anchorYear + DEFAULT_DROPDOWN_FUTURE_YEARS,
    )
    return resolveCivilDateInTimeZone(endYear, 12, 1, resolvedTimeZone)
  }, [
    anchorYear,
    hasYearDropdown,
    resolvedTimeZone,
    startMonthYear,
    validEndMonth,
  ])

  const sharedCalendarProps = {
    captionLayout,
    buttonVariant,
    numberOfMonths,
    fixedWeeks: fixedWeeksProp ?? true,
    month: validMonth,
    onMonthChange: handleMonthChange,
    locale,
    timeZone: resolvedTimeZone,
    today: validToday,
    startMonth: validStartMonth,
    endMonth: validEndMonth ?? defaultEndMonth,
    dateLib: mergedDateLib,
    showWeekNumber,
    classNames: mergedClassNames,
    components: mergedComponents,
    ...props,
  }

  let surfaceCalendarClass: string
  if (!adapted) {
    surfaceCalendarClass =
      "bg-transparent any-pointer-coarse:[--cell-size:--spacing(11)]"
  } else if (showWeekNumber) {
    surfaceCalendarClass =
      "bg-transparent [--cell-size:clamp(2.5rem,calc((100vw-3rem)/8),2.75rem)]"
  } else {
    surfaceCalendarClass =
      "bg-transparent [--cell-size:clamp(2.25rem,calc((100vw-2.5rem)/7),2.75rem)]"
  }
  const calendarClassName = cn(surfaceCalendarClass, className)

  const selectionOnSelectRef = useRef(selection.onSelect)
  useIsomorphicLayoutEffect(() => {
    selectionOnSelectRef.current = selection.onSelect
  }, [selection.onSelect])

  const handleSingleSelect = useCallback((next: Date | undefined) => {
    ;(selectionOnSelectRef.current as (value: Date | undefined) => void)(next)
  }, [])
  const handleRangeSelect = useCallback((next: DateRange | undefined) => {
    ;(selectionOnSelectRef.current as (value: DateRange | undefined) => void)(
      next,
    )
  }, [])

  const selectionMode = selection.mode
  const selectionRequired = selection.required
  const singleSelectedEpochMs =
    selection.mode === "single" && isValidDate(selection.selected)
      ? selection.selected.getTime()
      : undefined
  const rangeFromEpochMs =
    selection.mode === "range" && isValidDate(selection.selected?.from)
      ? selection.selected.from.getTime()
      : undefined
  const rangeToEpochMs =
    selection.mode === "range" && isValidDate(selection.selected?.to)
      ? selection.selected.to.getTime()
      : undefined
  const rangeExcludeDisabled =
    selection.mode === "range" ? selection.excludeDisabled : undefined
  const rangeResetOnSelect =
    selection.mode === "range" ? selection.resetOnSelect : undefined
  const rangeMin = selection.mode === "range" ? selection.min : undefined
  const rangeMax = selection.mode === "range" ? selection.max : undefined

  const selectedSingle = useMemo(
    () =>
      selectionMode === "single" && singleSelectedEpochMs !== undefined
        ? sanitizeDateForTimeZone(
            new Date(singleSelectedEpochMs),
            resolvedTimeZone,
          )
        : undefined,
    [resolvedTimeZone, selectionMode, singleSelectedEpochMs],
  )

  const selectedRange = useMemo<DateRange | undefined>(() => {
    if (selectionMode !== "range") {
      return undefined
    }
    const from =
      rangeFromEpochMs !== undefined
        ? sanitizeDateForTimeZone(new Date(rangeFromEpochMs), resolvedTimeZone)
        : undefined
    const to =
      rangeToEpochMs !== undefined
        ? sanitizeDateForTimeZone(new Date(rangeToEpochMs), resolvedTimeZone)
        : undefined
    return from !== undefined || to !== undefined ? { from, to } : undefined
  }, [rangeFromEpochMs, rangeToEpochMs, resolvedTimeZone, selectionMode])

  const localeCode = locale?.code
  const resolvedEndMonth = validEndMonth ?? defaultEndMonth
  const dayButtonContextValue = useMemo<CalendarDayButtonContextValue>(
    () =>
      buildCalendarDayButtonContext(
        localeCode,
        resolvedTimeZone,
        selectionMode,
        selectionRequired,
        singleSelectedEpochMs,
        rangeFromEpochMs,
        rangeToEpochMs,
        rangeExcludeDisabled,
        rangeResetOnSelect,
        rangeMin,
        rangeMax,
        validMonth,
        validStartMonth,
        resolvedEndMonth,
        validToday,
        numberOfMonths,
        fixedWeeksProp,
        mergedDateLib,
        props.disabled,
        props.hidden,
        props.modifiers,
        props.onDayClick,
        props.onDayKeyDown,
        props.onDayFocus,
        props.onDayBlur,
        props.onDayMouseEnter,
        props.onDayMouseLeave,
        props.dir,
        props.disableNavigation,
        props.hideNavigation,
        props.showOutsideDays,
        props.labels,
        props.formatters,
        props.weekStartsOn,
        props.ISOWeek,
        props.broadcastCalendar,
        props.reverseMonths,
      ),
    [
      fixedWeeksProp,
      localeCode,
      mergedDateLib,
      numberOfMonths,
      props.ISOWeek,
      props.broadcastCalendar,
      props.dir,
      props.disableNavigation,
      props.disabled,
      props.formatters,
      props.hidden,
      props.hideNavigation,
      props.labels,
      props.modifiers,
      props.onDayBlur,
      props.onDayClick,
      props.onDayFocus,
      props.onDayKeyDown,
      props.onDayMouseEnter,
      props.onDayMouseLeave,
      props.reverseMonths,
      props.showOutsideDays,
      props.weekStartsOn,
      rangeExcludeDisabled,
      rangeFromEpochMs,
      rangeMax,
      rangeMin,
      rangeResetOnSelect,
      rangeToEpochMs,
      resolvedEndMonth,
      resolvedTimeZone,
      selectionMode,
      selectionRequired,
      singleSelectedEpochMs,
      validMonth,
      validStartMonth,
      validToday,
    ],
  )

  const calendarElement =
    selectionMode === "single" ? (
      selectionRequired ? (
        <Calendar
          {...sharedCalendarProps}
          mode="single"
          required
          selected={selectedSingle}
          onSelect={handleSingleSelect}
          className={calendarClassName}
        />
      ) : (
        <Calendar
          {...sharedCalendarProps}
          mode="single"
          required={false}
          selected={selectedSingle}
          onSelect={handleSingleSelect}
          className={calendarClassName}
        />
      )
    ) : selectionRequired ? (
      <Calendar
        {...sharedCalendarProps}
        mode="range"
        required
        selected={selectedRange}
        onSelect={handleRangeSelect}
        excludeDisabled={rangeExcludeDisabled}
        resetOnSelect={rangeResetOnSelect}
        min={rangeMin}
        max={rangeMax}
        className={calendarClassName}
      />
    ) : (
      <Calendar
        {...sharedCalendarProps}
        mode="range"
        required={false}
        selected={selectedRange}
        onSelect={handleRangeSelect}
        excludeDisabled={rangeExcludeDisabled}
        resetOnSelect={rangeResetOnSelect}
        min={rangeMin}
        max={rangeMax}
        className={calendarClassName}
      />
    )

  return (
    <CalendarDayButtonContext value={dayButtonContextValue}>
      {calendarElement}
    </CalendarDayButtonContext>
  )
})
