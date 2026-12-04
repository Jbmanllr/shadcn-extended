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
import { startOfMonth } from "date-fns/startOfMonth"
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
  FULL_DATE_FORMAT_OPTIONS,
  formatDateValue,
  getTodayInTimeZone,
  isPresetResolver,
  resolveNumberOfMonths,
  type DatePickerFormatOptions,
  type DatePickerMode,
  type DatePickerModeValueMap,
  type DatePickerPresetsLayout,
  type DatePickerPresetsPopoverPlacement,
  type ResponsiveNumberOfMonths,
} from "@/lib/date-picker-helpers"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"
import type {
  Breakpoint,
  EdgeDirection,
  ResponsiveModalProp,
  ResponsiveOverlayInput,
} from "@/lib/responsive-engine"

const DEFAULT_CALENDAR_CLASS_NAMES = getDefaultClassNames()
const DEFAULT_DROPDOWN_FUTURE_YEARS = 10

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
  const locale = dayPickerProps.locale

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
  readonly announceClear: () => void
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
  readonly numberOfMonthsRef: RefObject<number>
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
    context: { readonly numberOfMonths: number; readonly today: Date },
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
    mode: SelectionCommitMode
    isDirty: boolean
    committedValue: TValue
    resetValue: TValue
  }>({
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
  ])

  const announce = shell.actions.announceValue

  const applyPreset = useCallback(
    (presetValue: TValue | ((today: Date) => TValue)) => {
      const clickToday = getTodayInTimeZone(timeZone, today)
      const nextValue = isPresetResolver(presetValue)
        ? presetValue(clickToday)
        : presetValue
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

      const alignedMonth = resolvePresetMonth(nextValue, {
        numberOfMonths: numberOfMonthsRef.current,
        today: clickToday,
      })
      if (alignedMonth !== undefined) {
        onMonthChange(alignedMonth)
      }
    },
    [
      announce,
      commit.actions,
      isDraftValid,
      isEqual,
      numberOfMonthsRef,
      onMonthChange,
      resolvePresetMonth,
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
    (months: number) => {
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

  // Lift uncontrolled month state above `ResponsivePickerShell` so it survives
  // live Breakpoint Surface swaps (`popover <-> drawer <-> sheet`).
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

  const numberOfMonthsRef = useRef<number>(
    resolveNumberOfMonths(undefined, "popover", defaultNumberOfMonths),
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
        timeZone={timeZone}
        today={today}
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
  const { meta } = useDatePickerBase(mode)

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
  useDatePickerBase()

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
  useDatePickerBase()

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
      type={type}
      variant={variant}
      size={size}
      onClick={onClick}
      className={className}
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
  startMonth: startMonthProp,
  endMonth: endMonthProp,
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
        isAdapted && showWeekNumber === true && "aspect-auto min-h-11",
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

  const hasYearDropdown =
    captionLayout === "dropdown" || captionLayout === "dropdown-years"
  const effectiveToday =
    todayProp !== undefined || timeZoneProp !== undefined
      ? getTodayInTimeZone(resolvedTimeZone, todayProp ?? state.today)
      : state.resolvedToday
  const anchorYear = effectiveToday.getFullYear()
  const startMonthYear = startMonthProp?.getFullYear()

  const defaultEndMonth = useMemo(() => {
    if (!hasYearDropdown || endMonthProp !== undefined) {
      return undefined
    }
    const endYear = Math.max(
      anchorYear + DEFAULT_DROPDOWN_FUTURE_YEARS,
      startMonthYear ?? anchorYear + DEFAULT_DROPDOWN_FUTURE_YEARS,
    )
    return resolvedTimeZone
      ? new TZDate(endYear, 11, 1, resolvedTimeZone)
      : new Date(endYear, 11, 1)
  }, [
    anchorYear,
    endMonthProp,
    hasYearDropdown,
    resolvedTimeZone,
    startMonthYear,
  ])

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
    startMonth: startMonthProp,
    endMonth: endMonthProp ?? defaultEndMonth,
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
    <PickerFooter className={className} {...props}>
      {children ?? DEFAULT_DATE_PICKER_FOOTER_ACTIONS}
    </PickerFooter>
  )
}
