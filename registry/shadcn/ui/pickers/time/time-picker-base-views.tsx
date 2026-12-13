"use client"

import {
  createContext,
  memo,
  use,
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
  type ComponentProps,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
  type UIEvent,
} from "react"
import { flushSync } from "react-dom"
import { Field } from "@base-ui/react/field"
import { cn } from "cn"
import { ClockIcon } from "lucide-react"

import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { PickerFieldIsolation } from "@/components/ui/shadcn-extended/picker-form-field"
import {
  PickerShellTrigger,
  usePickerContainerActivation,
  usePickerContainerScope,
  usePickerExternalInputTriggerGuard,
  usePickerRootIdOwner,
  usePickerShellChrome,
} from "@/components/ui/shadcn-extended/picker-shell"
import {
  consumeActiveViewPointerDiscardTarget,
  isEditableEventTarget,
  preventPendingInputBlurOnViewMouseDown,
  shouldIgnorePickerKeyEvent,
  timeViewOptionRef,
  useTimePickerActions,
  useTimePickerCommitted,
  useTimePickerConfig,
  useTimePickerContainer,
  useTimePickerDisplay,
} from "@/components/ui/shadcn-extended/time-picker-base-core"
import {
  OVERFLOW_FADE_MASK_CLASS,
  syncScrollOverflowBatched,
  useIsActiveOption,
} from "@/components/ui/shadcn-extended/time-picker-base-items"
import {
  DEFAULT_OPTION_SELECTOR,
  computeCenterScrollTop,
  createActiveOptionStore,
  createCenteredOffsetTopFocusStrategy,
  createTypeaheadMatcher,
  handleRovingKeyDown,
  scheduleCenteredScrollBatch,
  syncScrollOverflowAttributes,
  type ActiveOptionStore,
} from "@/lib/picker-roving-navigation"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"
import {
  SECONDS_PER_DAY,
  SECONDS_PER_HOUR,
  SECONDS_PER_MINUTE,
  formatTimeValue,
  parseTimeInput,
  truncateTimeParts,
  type TimeParts,
  type TimeValue,
} from "@shadcn-extended/time/format"
import {
  disambiguateBare12HourParts,
  hasEnabledTime,
  nearestEnabledTime,
  resolveColumnPick,
  resolveTypedTime,
  stepEnabledTime,
  updateColumnGoal,
  type ColumnPick,
  type TimeColumnKind,
  type TimeGrid,
} from "@shadcn-extended/time/grid"

// ---------------------------------------------------------------------------
// Shared Styles & Constants
// ---------------------------------------------------------------------------

const CENTERED_COLUMN_FOCUS = createCenteredOffsetTopFocusStrategy<HTMLElement>(
  {
    behavior: "auto",
    syncOverflow: true,
  },
)

// ---------------------------------------------------------------------------
// Columns View (`TimePickerColumnsBase` / `TimePickerColumnBase`)
// ---------------------------------------------------------------------------

interface TimePickerColumnsGroupContextValue {
  readonly shiftColumn: (
    currentList: HTMLDivElement | null,
    delta: -1 | 1,
  ) => void
  readonly isFirstColumn: (type: TimeColumnKind) => boolean
}

const TimePickerColumnsGroupContext =
  createContext<TimePickerColumnsGroupContextValue | null>(null)

interface ColumnOptionItem {
  readonly key: string
  readonly label: string
  readonly pick: ColumnPick
  readonly disabled: boolean
  readonly nonexistent: boolean
}

function findFirstIndexAtLeast(
  sorted: readonly number[],
  target: number,
): number {
  let lo = 0
  let hi = sorted.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    const val = sorted[mid]
    if (val !== undefined && val < target) {
      lo = mid + 1
    } else {
      hi = mid
    }
  }
  return lo
}

function findLastIndexAtMost(
  sorted: readonly number[],
  target: number,
): number {
  let lo = 0
  let hi = sorted.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    const val = sorted[mid]
    if (val !== undefined && val <= target) {
      lo = mid + 1
    } else {
      hi = mid
    }
  }
  return lo - 1
}

function isColumnOptionNonexistent(
  grid: TimeGrid,
  isTimeNonexistent: ((parts: TimeParts) => boolean) | undefined,
  filter: {
    readonly period?: "am" | "pm" | undefined
    readonly hour?: number | undefined
    readonly minute?: number | undefined
    readonly second?: number | undefined
  },
): boolean {
  if (isTimeNonexistent === undefined) {
    return false
  }
  const hours =
    filter.hour !== undefined
      ? [filter.hour]
      : filter.period === "am"
        ? grid.hours.filter((h) => h < 12)
        : filter.period === "pm"
          ? grid.hours.filter((h) => h >= 12)
          : grid.hours
  const minutes = filter.minute !== undefined ? [filter.minute] : grid.minutes
  const seconds = filter.second !== undefined ? [filter.second] : grid.seconds

  const segments: ReadonlyArray<readonly [number, number]> = grid.isOvernight
    ? [
        [grid.minSeconds, SECONDS_PER_DAY - 1],
        [0, grid.maxSeconds],
      ]
    : [[grid.minSeconds, grid.maxSeconds]]

  const testMinuteBounds = (
    hour: number,
    minute: number,
    segStart: number,
    segEnd: number,
  ): "none" | "nonexistent" | "existent" => {
    const minuteStart = hour * SECONDS_PER_HOUR + minute * SECONDS_PER_MINUTE
    const minuteEnd = minuteStart + SECONDS_PER_MINUTE - 1
    if (minuteEnd < segStart || minuteStart > segEnd) {
      return "none"
    }
    const minS = Math.max(0, segStart - minuteStart)
    const maxS = Math.min(SECONDS_PER_MINUTE - 1, segEnd - minuteStart)
    const firstSecIdx = findFirstIndexAtLeast(seconds, minS)
    const lastSecIdx = findLastIndexAtMost(seconds, maxS)
    if (firstSecIdx > lastSecIdx) {
      return "none"
    }
    const firstSec = seconds[firstSecIdx]
    const lastSec = seconds[lastSecIdx]
    if (firstSec === undefined || lastSec === undefined) {
      return "none"
    }
    if (!isTimeNonexistent({ hour, minute, second: firstSec })) {
      return "existent"
    }
    if (
      lastSec !== firstSec &&
      !isTimeNonexistent({ hour, minute, second: lastSec })
    ) {
      return "existent"
    }
    return "nonexistent"
  }

  let sawAny = false
  for (const [segStart, segEnd] of segments) {
    const minH = Math.floor(segStart / SECONDS_PER_HOUR)
    const maxH = Math.floor(segEnd / SECONDS_PER_HOUR)
    const firstHourIdx = findFirstIndexAtLeast(hours, minH)
    const lastHourIdx = findLastIndexAtMost(hours, maxH)
    for (let hIdx = firstHourIdx; hIdx <= lastHourIdx; hIdx += 1) {
      const hour = hours[hIdx]
      if (hour === undefined) {
        continue
      }
      const hourStart = hour * SECONDS_PER_HOUR
      const hourEnd = hourStart + SECONDS_PER_HOUR - 1
      const minM = Math.floor(
        (Math.max(segStart, hourStart) - hourStart) / SECONDS_PER_MINUTE,
      )
      const maxM = Math.floor(
        (Math.min(segEnd, hourEnd) - hourStart) / SECONDS_PER_MINUTE,
      )
      let firstMinIdx = findFirstIndexAtLeast(minutes, minM)
      let lastMinIdx = findLastIndexAtMost(minutes, maxM)
      if (firstMinIdx > lastMinIdx) {
        continue
      }

      const firstMin = minutes[firstMinIdx]
      if (firstMin === undefined) {
        continue
      }
      let firstResult = testMinuteBounds(hour, firstMin, segStart, segEnd)
      if (firstResult === "none" && firstMinIdx < lastMinIdx) {
        firstMinIdx += 1
        const nextMin = minutes[firstMinIdx]
        if (nextMin !== undefined) {
          firstResult = testMinuteBounds(hour, nextMin, segStart, segEnd)
        }
      }
      if (firstResult === "existent") {
        return false
      }
      if (firstResult === "none") {
        continue
      }
      sawAny = true

      if (lastMinIdx > firstMinIdx) {
        const lastMin = minutes[lastMinIdx]
        if (lastMin !== undefined) {
          let lastResult = testMinuteBounds(hour, lastMin, segStart, segEnd)
          if (lastResult === "none" && lastMinIdx - 1 > firstMinIdx) {
            lastMinIdx -= 1
            const prevMin = minutes[lastMinIdx]
            if (prevMin !== undefined) {
              lastResult = testMinuteBounds(hour, prevMin, segStart, segEnd)
            }
          }
          if (lastResult === "existent") {
            return false
          }
        }
      }

      if (lastMinIdx - firstMinIdx >= 2) {
        const midMinIdx = (firstMinIdx + lastMinIdx) >>> 1
        const midMin = minutes[midMinIdx]
        if (
          midMin !== undefined &&
          testMinuteBounds(hour, midMin, segStart, segEnd) === "existent"
        ) {
          return false
        }
      }
    }
  }
  return sawAny
}

function handleOverflowScroll(event: UIEvent<HTMLDivElement>) {
  syncScrollOverflowAttributes(event.currentTarget)
}

interface TimeColumnOptionProps {
  readonly id: string
  readonly slotPrefix: string
  readonly optionKey: string
  readonly label: string
  readonly disabled: boolean
  readonly nonexistent: boolean
  readonly selected: boolean
  readonly store: ActiveOptionStore
  readonly hasRegisteredPendingInputs: (() => boolean) | undefined
  readonly onPick: (optionKey: string) => void
  readonly onFocusOption: (id: string) => void
}

const TimeColumnOption = memo(function TimeColumnOption({
  id,
  slotPrefix,
  optionKey,
  label,
  disabled,
  nonexistent,
  selected,
  store,
  hasRegisteredPendingInputs,
  onPick,
  onFocusOption,
}: TimeColumnOptionProps) {
  const isActive = useIsActiveOption(store, id)

  return (
    <div
      ref={timeViewOptionRef}
      id={id}
      role="option"
      data-slot={`${slotPrefix}-option`}
      data-option-key={optionKey}
      aria-selected={selected}
      aria-disabled={disabled || undefined}
      data-selected={selected ? "" : undefined}
      data-highlighted={isActive ? "" : undefined}
      data-disabled={disabled ? "" : undefined}
      data-dst-nonexistent={nonexistent ? "" : undefined}
      data-selection-commit-discard-input={disabled ? undefined : "pointer"}
      tabIndex={isActive && !disabled ? 0 : -1}
      onMouseDown={(event) => {
        preventPendingInputBlurOnViewMouseDown(
          event,
          disabled,
          hasRegisteredPendingInputs,
        )
      }}
      onClick={
        disabled
          ? undefined
          : (event) => {
              onFocusOption(id)
              onPick(optionKey)
              if (
                event.currentTarget.isConnected &&
                typeof document !== "undefined" &&
                isEditableEventTarget(document.activeElement)
              ) {
                event.currentTarget.focus({ preventScroll: true })
              }
            }
      }
      onFocus={() => {
        if (!disabled) {
          onFocusOption(id)
        }
      }}
      className="flex h-(--time-picker-option-height) min-w-14 shrink-0 snap-center cursor-default items-center justify-center rounded-md px-2 text-sm tabular-nums outline-none select-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-popover aria-disabled:pointer-events-none aria-disabled:opacity-40 aria-selected:bg-primary aria-selected:font-medium aria-selected:text-primary-foreground aria-selected:hover:bg-primary aria-selected:hover:text-primary-foreground @min-[0rem]/picker:min-w-0"
    >
      {label}
    </div>
  )
})

/** Props for a single scrollable column inside a `Columns` **Time View**. */
export interface TimePickerColumnBaseProps extends ComponentProps<"div"> {
  /** Column segment kind (`"hour"`, `"minute"`, `"second"`, or `"period"`). */
  readonly type: TimeColumnKind
  /** Optional custom column heading overriding `labels[type]`. */
  readonly label?: ReactNode | undefined
  /** Class name applied to the scrollable `listbox` element. */
  readonly listClassName?: string | undefined
}

export function TimePickerColumnBase({
  type,
  label,
  className,
  listClassName,
  ...props
}: TimePickerColumnBaseProps) {
  const config = useTimePickerConfig()
  const actions = useTimePickerActions()
  const display = useTimePickerDisplay()
  const container = useTimePickerContainer()
  const { isContainerVisible } = usePickerContainerScope()
  const group = use(TimePickerColumnsGroupContext)

  const baseId = useId()
  const labelId = `${baseId}-label`
  const listRef = useRef<HTMLDivElement | null>(null)
  const prevSelectedKeyRef = useRef<string | null | undefined>(undefined)
  const directClickKeyRef = useRef<string | null>(null)

  const isVisibleColumn =
    type === "hour" ||
    (type === "minute" && config.granularity !== "hour") ||
    (type === "second" && config.granularity === "second") ||
    (type === "period" && config.hourCycle === 12)

  const claimPanelRootId =
    isVisibleColumn &&
    container === "inline" &&
    (group?.isFirstColumn(type) ?? false)
  const panelRootId = usePickerRootIdOwner(
    "panel-option",
    undefined,
    claimPanelRootId,
  )

  const displayParts = display.displayParts
  const displayPartsRef = useRef(displayParts)
  useIsomorphicLayoutEffect(() => {
    displayPartsRef.current = displayParts
  }, [displayParts])

  const displayHour = displayParts?.hour ?? null
  const displayMinute = displayParts?.minute ?? null
  const optionFilterHour =
    type === "minute" || type === "second" ? displayHour : null
  const optionFilterMinute = type === "second" ? displayMinute : null
  const optionFilterPeriod: "am" | "pm" | null =
    type === "hour" && config.hourCycle === 12
      ? displayHour !== null
        ? displayHour >= 12
          ? "pm"
          : "am"
        : config.firstEnabled !== null && config.firstEnabled.hour >= 12
          ? "pm"
          : "am"
      : null

  const {
    grid,
    hourCycle,
    formatSegment,
    isTimeNonexistent,
    disabled: isRootDisabled,
  } = config

  const options = useMemo<readonly ColumnOptionItem[]>(() => {
    if (!isVisibleColumn) {
      return []
    }

    if (type === "hour") {
      if (hourCycle === 24) {
        return grid.hours.map((hour) => {
          const gridDisabled = !hasEnabledTime(grid, { hour })
          const disabled = isRootDisabled || gridDisabled
          return {
            key: String(hour),
            label: formatSegment("hour", hour),
            pick: { column: "hour", value: hour } as const,
            disabled,
            nonexistent:
              gridDisabled &&
              isColumnOptionNonexistent(grid, isTimeNonexistent, { hour }),
          }
        })
      }
      const activePeriod = optionFilterPeriod ?? "am"
      return grid.hours
        .filter((hour) => (activePeriod === "pm" ? hour >= 12 : hour < 12))
        .map((hour) => {
          const gridDisabled = !hasEnabledTime(grid, { hour })
          const disabled = isRootDisabled || gridDisabled
          return {
            key: String(hour),
            label: formatSegment("hour", hour),
            pick: { column: "hour", value: hour } as const,
            disabled,
            nonexistent:
              gridDisabled &&
              isColumnOptionNonexistent(grid, isTimeNonexistent, { hour }),
          }
        })
    }

    if (type === "minute") {
      const useHourFilter =
        optionFilterHour !== null &&
        hasEnabledTime(grid, { hour: optionFilterHour })
      return grid.minutes.map((minute) => {
        const filter =
          useHourFilter && optionFilterHour !== null
            ? { hour: optionFilterHour, minute }
            : { minute }
        const gridDisabled = !hasEnabledTime(grid, filter)
        const disabled = isRootDisabled || gridDisabled
        return {
          key: String(minute),
          label: formatSegment("minute", minute),
          pick: { column: "minute", value: minute } as const,
          disabled,
          nonexistent:
            gridDisabled &&
            isColumnOptionNonexistent(grid, isTimeNonexistent, filter),
        }
      })
    }

    if (type === "second") {
      const useHourMinuteFilter =
        optionFilterHour !== null &&
        optionFilterMinute !== null &&
        hasEnabledTime(grid, {
          hour: optionFilterHour,
          minute: optionFilterMinute,
        })
      const useHourFilter =
        !useHourMinuteFilter &&
        optionFilterHour !== null &&
        hasEnabledTime(grid, { hour: optionFilterHour })
      return grid.seconds.map((second) => {
        const filter =
          useHourMinuteFilter &&
          optionFilterHour !== null &&
          optionFilterMinute !== null
            ? {
                hour: optionFilterHour,
                minute: optionFilterMinute,
                second,
              }
            : useHourFilter && optionFilterHour !== null
              ? { hour: optionFilterHour, second }
              : { second }
        const gridDisabled = !hasEnabledTime(grid, filter)
        const disabled = isRootDisabled || gridDisabled
        return {
          key: String(second),
          label: formatSegment("second", second),
          pick: { column: "second", value: second } as const,
          disabled,
          nonexistent:
            gridDisabled &&
            isColumnOptionNonexistent(grid, isTimeNonexistent, filter),
        }
      })
    }

    return (["am", "pm"] as const).map((period) => {
      const gridDisabled = !hasEnabledTime(grid, { period })
      const disabled = isRootDisabled || gridDisabled
      return {
        key: period,
        label: formatSegment("period", period),
        pick: { column: "period", value: period } as const,
        disabled,
        nonexistent:
          gridDisabled &&
          isColumnOptionNonexistent(grid, isTimeNonexistent, { period }),
      }
    })
  }, [
    formatSegment,
    grid,
    hourCycle,
    isRootDisabled,
    isTimeNonexistent,
    isVisibleColumn,
    optionFilterHour,
    optionFilterMinute,
    optionFilterPeriod,
    type,
  ])

  const selectedKey = useMemo<string | null>(() => {
    if (displayParts === null || !isVisibleColumn) {
      return null
    }
    const candidate =
      type === "hour"
        ? String(displayParts.hour)
        : type === "minute"
          ? String(displayParts.minute)
          : type === "second"
            ? String(displayParts.second)
            : displayParts.hour >= 12
              ? "pm"
              : "am"
    return options.some((opt) => opt.key === candidate) ? candidate : null
  }, [displayParts, isVisibleColumn, options, type])

  const firstEnabledOption = useMemo(
    () => options.find((opt) => !opt.disabled) ?? null,
    [options],
  )
  const hasEnabledOptions = firstEnabledOption !== null

  const targetActiveKey = useMemo<string | null>(() => {
    if (!hasEnabledOptions) {
      return null
    }
    if (
      selectedKey !== null &&
      options.some((opt) => opt.key === selectedKey && !opt.disabled)
    ) {
      return selectedKey
    }
    if (displayParts !== null) {
      const snapped = nearestEnabledTime(config.grid, displayParts)
      if (snapped !== null) {
        const snappedKey =
          type === "hour"
            ? String(snapped.hour)
            : type === "minute"
              ? String(snapped.minute)
              : type === "second"
                ? String(snapped.second)
                : snapped.hour >= 12
                  ? "pm"
                  : "am"
        if (options.some((opt) => opt.key === snappedKey && !opt.disabled)) {
          return snappedKey
        }
      }
    }
    return firstEnabledOption.key
  }, [
    config.grid,
    displayParts,
    firstEnabledOption,
    hasEnabledOptions,
    options,
    selectedKey,
    type,
  ])

  const resolveOptionId = useCallback(
    (key: string): string => {
      if (panelRootId !== undefined && key === targetActiveKey) {
        return panelRootId
      }
      return `${baseId}-opt-${key}`
    },
    [baseId, panelRootId, targetActiveKey],
  )

  const targetActiveId =
    targetActiveKey !== null ? resolveOptionId(targetActiveKey) : null

  const [store] = useState<ActiveOptionStore>(() =>
    createActiveOptionStore(targetActiveId),
  )

  const typeahead = useMemo(
    () =>
      createTypeaheadMatcher({
        mode: type === "period" ? "period" : "numeric",
        locale: config.localeCode,
      }),
    [config.localeCode, type],
  )

  useIsomorphicLayoutEffect(() => {
    store.setActiveId(targetActiveId)
  }, [store, targetActiveId])

  const centerTargetOption = useCallback(() => {
    const scroller = listRef.current
    if (scroller === null) {
      return
    }
    const keyToCenter = selectedKey ?? targetActiveKey
    return scheduleCenteredScrollBatch(scroller, {
      getTarget: () =>
        keyToCenter !== null
          ? scroller.querySelector<HTMLElement>(
              `[data-option-key="${keyToCenter}"]`,
            )
          : null,
      syncOverflow: true,
    })
  }, [selectedKey, targetActiveKey])

  usePickerContainerActivation(centerTargetOption, listRef, {
    onResize: syncScrollOverflowBatched,
    contentKey: options.length,
  })

  useIsomorphicLayoutEffect(() => {
    const prevSelectedKey = prevSelectedKeyRef.current
    prevSelectedKeyRef.current = selectedKey
    const clickedKey = directClickKeyRef.current
    directClickKeyRef.current = null

    if (
      prevSelectedKey === undefined ||
      !isContainerVisible ||
      !isVisibleColumn ||
      selectedKey === null ||
      selectedKey === prevSelectedKey ||
      clickedKey === selectedKey
    ) {
      return
    }
    const scroller = listRef.current
    if (scroller === null) {
      return
    }
    return scheduleCenteredScrollBatch(scroller, {
      getTarget: () =>
        scroller.querySelector<HTMLElement>(
          `[data-option-key="${selectedKey}"]`,
        ),
      syncOverflow: true,
    })
  }, [isContainerVisible, isVisibleColumn, selectedKey])

  const optionsByKey = useMemo(() => {
    const map = new Map<string, ColumnOptionItem>()
    for (const opt of options) {
      map.set(opt.key, opt)
    }
    return map
  }, [options])

  const optionsByKeyRef = useRef(optionsByKey)
  useIsomorphicLayoutEffect(() => {
    optionsByKeyRef.current = optionsByKey
  }, [optionsByKey])

  const commitPick = useCallback(
    (
      item: ColumnOptionItem,
      pickOptions?: { readonly suppressAnnouncement?: boolean | undefined },
    ): boolean => {
      if (config.disabled || config.readOnly || item.disabled) {
        return false
      }
      const currentGoal = actions.getColumnGoal()
      const resolved = resolveColumnPick(
        config.grid,
        displayPartsRef.current,
        item.pick,
        currentGoal,
      )
      if (resolved === null) {
        return false
      }
      const formatted = formatTimeValue(resolved, config.grid.granularity)
      const applied =
        actions.select(formatted, {
          close: false,
          preserveColumnGoal: true,
          suppressAnnouncement: pickOptions?.suppressAnnouncement,
        }) !== false
      if (applied) {
        actions.setColumnGoal(
          updateColumnGoal(currentGoal, item.pick, resolved),
        )
      }
      return applied
    },
    [actions, config.disabled, config.grid, config.readOnly],
  )

  const handleOptionClick = useCallback(
    (optionKey: string) => {
      const option = optionsByKeyRef.current.get(optionKey)
      if (option !== undefined) {
        directClickKeyRef.current = optionKey
        commitPick(option, { suppressAnnouncement: false })
        queueMicrotask(() => {
          if (directClickKeyRef.current === optionKey) {
            directClickKeyRef.current = null
          }
        })
      }
    },
    [commitPick],
  )

  const handleOptionFocus = useCallback(
    (optionId: string) => {
      store.setActiveId(optionId)
    },
    [store],
  )

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (shouldIgnorePickerKeyEvent(event)) {
      return
    }
    if (event.altKey && event.key === "ArrowUp") {
      event.preventDefault()
      actions.requestClose(event.nativeEvent)
      return
    }
    if (config.disabled) {
      return
    }

    handleRovingKeyDown<HTMLElement>(event, {
      container: listRef.current,
      store,
      mode: "linear",
      itemSelector: DEFAULT_OPTION_SELECTOR,
      loop: false,
      pageStep: 5,
      dir: "ltr",
      horizontalKeys: "callback",
      onHorizontalNavigate: (delta) => {
        group?.shiftColumn(listRef.current, delta)
      },
      typeahead,
      fallbackToStoreActiveId: true,
      focusItem: CENTERED_COLUMN_FOCUS,
      activateOnEnter: true,
      activateOnSpace: true,
      onMove: (item) => {
        const key = item.getAttribute("data-option-key")
        if (key === null) {
          return
        }
        const option = optionsByKey.get(key)
        if (option !== undefined) {
          commitPick(option, { suppressAnnouncement: true })
        }
      },
      onActivate: (item, _index, key) => {
        let applied = true
        const optionKey = item.getAttribute("data-option-key")
        if (optionKey !== null) {
          const option = optionsByKey.get(optionKey)
          if (option !== undefined) {
            applied = commitPick(option, { suppressAnnouncement: false })
          }
        }
        if (
          applied &&
          key === "Enter" &&
          !config.disabled &&
          !config.readOnly
        ) {
          if (actions.onConfirm?.() === true) {
            return
          }
          if (display.mode === "staged") {
            actions.commit()
          } else if (container === "overlay") {
            actions.requestClose()
          }
        }
      },
    })
  }

  if (!isVisibleColumn) {
    return null
  }

  const resolvedLabel: ReactNode =
    label ??
    (type === "hour"
      ? config.labels.hour
      : type === "minute"
        ? config.labels.minute
        : type === "second"
          ? config.labels.second
          : config.labels.period)

  const slotPrefix = config.dataSlotPrefix ?? "time-picker"

  return (
    <div
      data-slot={`${slotPrefix}-column`}
      data-column={type}
      className={cn(
        "flex max-h-full min-h-0 min-w-0 flex-[var(--picker-column-flex,0_1_auto)] flex-col items-center gap-1.5",
        className,
      )}
      {...props}
    >
      <span
        id={labelId}
        data-slot={`${slotPrefix}-column-label`}
        className="shrink-0 text-xs font-medium text-muted-foreground select-none"
      >
        {resolvedLabel}
      </span>
      <div
        ref={listRef}
        role="listbox"
        aria-labelledby={labelId}
        aria-disabled={config.disabled ? "true" : undefined}
        aria-readonly={config.readOnly ? "true" : undefined}
        data-slot={`${slotPrefix}-column-list`}
        data-column={type}
        data-disabled={config.disabled ? "" : undefined}
        data-readonly={config.readOnly ? "" : undefined}
        tabIndex={hasEnabledOptions || config.disabled ? -1 : 0}
        onScroll={handleOverflowScroll}
        onKeyDown={handleKeyDown}
        className={cn(
          "relative flex max-h-[calc(var(--time-picker-option-height)*var(--time-picker-rows,5))] min-h-0 w-full flex-1 touch-pan-y flex-col gap-0.5 overflow-y-auto overscroll-contain px-(--picker-column-inset,--spacing(2)) py-1.5 outline-none",
          "[scroll-snap-type:var(--time-picker-scroll-snap,none)] motion-reduce:[--time-picker-scroll-snap:none] motion-reduce:snap-none",
          OVERFLOW_FADE_MASK_CLASS,
          listClassName,
        )}
      >
        {options.map((item) => (
          <TimeColumnOption
            key={item.key}
            id={resolveOptionId(item.key)}
            slotPrefix={slotPrefix}
            optionKey={item.key}
            label={item.label}
            disabled={item.disabled}
            nonexistent={item.nonexistent}
            selected={selectedKey === item.key}
            store={store}
            hasRegisteredPendingInputs={actions.hasRegisteredPendingInputs}
            onPick={handleOptionClick}
            onFocusOption={handleOptionFocus}
          />
        ))}
      </div>
    </div>
  )
}

/** Props for the `Columns` **Time View** container. */
export type TimePickerColumnsBaseProps = ComponentProps<"div">

export function TimePickerColumnsBase({
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  className,
  children,
  ref,
  ...props
}: TimePickerColumnsBaseProps) {
  const config = useTimePickerConfig()
  const actions = useTimePickerActions()
  const groupRef = useRef<HTMLDivElement | null>(null)
  const mergedRef = useMergedRefs(groupRef, ref)

  usePickerContainerActivation(actions.resetColumnGoal)

  const defaultColumns = useMemo<readonly TimeColumnKind[]>(() => {
    const core: TimeColumnKind[] = ["hour"]
    if (config.granularity !== "hour") {
      core.push("minute")
    }
    if (config.granularity === "second") {
      core.push("second")
    }
    if (config.hourCycle === 12) {
      if (config.periodPosition === "start") {
        return ["period", ...core]
      }
      return [...core, "period"]
    }
    return core
  }, [config.granularity, config.hourCycle, config.periodPosition])

  const firstDefaultColumn = defaultColumns[0] ?? "hour"

  const slotPrefix = config.dataSlotPrefix ?? "time-picker"

  const shiftColumn = useCallback(
    (currentList: HTMLDivElement | null, delta: -1 | 1) => {
      const groupEl = groupRef.current
      if (groupEl === null || currentList === null) {
        return
      }
      const lists = Array.from(
        groupEl.querySelectorAll<HTMLDivElement>(
          `[data-slot="${slotPrefix}-column-list"]`,
        ),
      )
      const currentIdx = lists.indexOf(currentList)
      if (currentIdx === -1) {
        return
      }
      const nextIdx = currentIdx + delta
      if (nextIdx < 0 || nextIdx >= lists.length) {
        return
      }
      const targetList = lists[nextIdx]
      if (targetList === undefined) {
        return
      }
      const targetOption =
        targetList.querySelector<HTMLElement>(
          '[role="option"][tabindex="0"]',
        ) ?? targetList.querySelector<HTMLElement>(DEFAULT_OPTION_SELECTOR)
      if (targetOption !== null) {
        targetOption.focus({ preventScroll: true })
        const top = computeCenterScrollTop(targetList, targetOption)
        targetList.scrollTo({ top, behavior: "auto" })
        syncScrollOverflowAttributes(targetList)
      } else {
        targetList.focus({ preventScroll: true })
      }
    },
    [slotPrefix],
  )

  const isFirstColumn = useCallback(
    (type: TimeColumnKind) => type === firstDefaultColumn,
    [firstDefaultColumn],
  )

  const groupContext = useMemo<TimePickerColumnsGroupContextValue>(
    () => ({ shiftColumn, isFirstColumn }),
    [isFirstColumn, shiftColumn],
  )

  const resolvedAriaLabel =
    ariaLabelProp ??
    (ariaLabelledByProp === undefined ? config.labels.columns : undefined)

  return (
    <TimePickerColumnsGroupContext value={groupContext}>
      <div
        ref={mergedRef}
        role="group"
        dir="ltr"
        data-slot={`${slotPrefix}-columns`}
        data-surface={config.surface}
        data-bound={config.bound}
        data-disabled={config.disabled ? "" : undefined}
        data-base-ui-swipe-ignore="y"
        aria-disabled={config.disabled ? "true" : undefined}
        aria-label={resolvedAriaLabel}
        aria-labelledby={ariaLabelledByProp}
        className={cn(
          "flex min-h-0 justify-center gap-2 overflow-hidden px-(--picker-inset,--spacing(3)) py-(--picker-column-block,--spacing(2)) [:where(&)]:[align-items:var(--picker-column-align,flex-start)]",
          "[--time-picker-option-height:var(--picker-target,2rem)] [--time-picker-fade-size:calc(var(--time-picker-option-height)*0.85)]",
          "@min-[0rem]/picker:[--picker-column-flex:1_1_0%] @min-[0rem]/picker:[--picker-column-align:stretch] @min-[0rem]/picker:[--picker-column-inset:--spacing(1)]",
          "[@media(max-height:24rem)]:@min-[0rem]/picker:[--picker-column-block:--spacing(1)] [@media(max-height:24rem)]:@min-[0rem]/picker:[--time-picker-fade-size:--spacing(1)]",
          "any-pointer-coarse:[--time-picker-option-height:2.75rem]",
          "data-[surface=drawer]:min-h-0 data-[surface=drawer]:flex-1 data-[surface=drawer]:[--time-picker-option-height:2.75rem] data-[surface=sheet]:min-h-0 data-[surface=sheet]:[--time-picker-option-height:2.75rem]",
          className,
        )}
        {...props}
      >
        {children ??
          defaultColumns.map((columnType) => (
            <TimePickerColumnBase key={columnType} type={columnType} />
          ))}
      </div>
    </TimePickerColumnsGroupContext>
  )
}

function isSameWallTime(a: TimeParts, b: TimeParts): boolean {
  return a.hour === b.hour && a.minute === b.minute && a.second === b.second
}

function resolveSteppedWallTime(
  grid: TimeGrid,
  baseParts: TimeParts | null,
  direction: 1 | -1,
  onResolveTypedWallTime:
    | ((parts: TimeParts, rawText: string) => TimeParts | null | "reject")
    | undefined,
): TimeParts | null {
  const firstCandidate = stepEnabledTime(grid, baseParts, direction)
  if (firstCandidate === null) {
    return null
  }
  if (onResolveTypedWallTime === undefined) {
    return firstCandidate
  }
  const maxAttempts =
    grid.hours.length * grid.minutes.length * grid.seconds.length + 1
  let candidate: TimeParts | null = firstCandidate
  for (
    let attempt = 0;
    attempt < maxAttempts && candidate !== null;
    attempt += 1
  ) {
    const rawCandidate = formatTimeValue(candidate, grid.granularity)
    const customResult = onResolveTypedWallTime(candidate, rawCandidate)
    if (customResult !== "reject") {
      return customResult ?? candidate
    }
    const nextCandidate = stepEnabledTime(grid, candidate, direction)
    if (nextCandidate === null || isSameWallTime(nextCandidate, candidate)) {
      return null
    }
    candidate = nextCandidate
  }
  return null
}

// ---------------------------------------------------------------------------
// Input View (`TimePickerInputBase`)
// ---------------------------------------------------------------------------

/**
 * Engages `<PickerFieldIsolation>` only when an enclosing Base UI `<Field.Root>`
 * is active. Outside `<Field.Root>`, two disabled probe controls receive
 * distinct `useId()` values and render `children` directly with zero mount-time
 * `setState` commits and exact SSR/mount `id` association. Inside any
 * `<Field.Root>`, both probes share the enclosing `LabelableProvider`'s
 * `controlId`, isolating the inner `<InputGroupInput>` from outer `name`,
 * `disabled`, dirty/filled, and validation registration.
 */
function ConditionalPickerFieldIsolation({
  children,
}: {
  readonly children: ReactNode
}) {
  return (
    <Field.Control
      disabled
      render={(firstProps, firstState) => (
        <Field.Control
          disabled
          render={(secondProps) => {
            const firstInputProps = firstProps as ComponentProps<"input">
            const hasOuterField =
              (firstInputProps.id !== undefined &&
                firstInputProps.id === secondProps.id) ||
              firstInputProps.name !== undefined ||
              firstInputProps["aria-labelledby"] !== undefined ||
              firstState.valid !== null
            return hasOuterField ? (
              <PickerFieldIsolation>{children}</PickerFieldIsolation>
            ) : (
              <>{children}</>
            )
          }}
        />
      )}
    />
  )
}

/** Props for the `Input` **Time View** supporting tolerant localized parsing and arrow stepping. */
export interface TimePickerInputBaseProps extends Omit<
  ComponentProps<"input">,
  "type" | "value" | "defaultValue" | "name" | "onChange" | "ref"
> {
  readonly ref?: Ref<HTMLInputElement> | undefined
  /** Class name applied to the outer `InputGroup` wrapper. */
  readonly containerClassName?: string | undefined
  /** Custom trailing overlay trigger element inside the input group, or `null` to omit. */
  readonly trigger?: ReactNode | null | undefined
  /** Optional native `change` event listener invoked before internal edit state updates. */
  readonly onChange?:
    ((event: ChangeEvent<HTMLInputElement>) => void) | undefined
}

export function TimePickerInputBase({
  id: idProp,
  form: formProp,
  inputMode: inputModeProp,
  placeholder: placeholderProp,
  disabled: disabledProp,
  readOnly: readOnlyProp,
  required: requiredProp,
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  "aria-invalid": ariaInvalidProp,
  "aria-required": ariaRequiredProp,
  className,
  containerClassName,
  trigger,
  onChange,
  onBlur,
  onKeyDown,
  ref,
  ...props
}: TimePickerInputBaseProps) {
  const config = useTimePickerConfig()
  const actions = useTimePickerActions()
  const committed = useTimePickerCommitted()
  const display = useTimePickerDisplay()
  const container = useTimePickerContainer()

  const isExternal = container === "external"
  const generatedId = useId()
  const claimedExternalId = usePickerRootIdOwner(
    "external-input",
    idProp,
    isExternal && config.bound !== "to",
  )
  const resolvedId = isExternal
    ? (idProp ?? claimedExternalId ?? generatedId)
    : (idProp ?? generatedId)

  const showExternalTrigger = usePickerExternalInputTriggerGuard({
    componentName: config.componentName,
    enabled: isExternal && trigger !== null,
  })
  const overlayContentStore = usePickerShellChrome().meta.overlayContentStore
  const hasOverlayContent = useSyncExternalStore(
    overlayContentStore.subscribe,
    overlayContentStore.getSnapshot,
    overlayContentStore.getServerSnapshot,
  )
  const canOpenOverlay = isExternal && hasOverlayContent && !committed.open

  const overlayDraftKey =
    container === "overlay" || (!isExternal && committed.open)
      ? (config.bound ?? "default")
      : null
  const inputElRef = useRef<HTMLInputElement | null>(null)
  const [editText, setEditText] = useState<string | null>(() =>
    overlayDraftKey !== null
      ? (actions.getOverlayDraftText?.(overlayDraftKey) ?? null)
      : null,
  )
  // A validated error travels with its raw text. Replaying a validation
  // callback on mount would report the same rejected input twice.
  const [restoredError] = useState(() =>
    overlayDraftKey !== null && editText !== null
      ? (actions.getOverlayDraftText?.(`${overlayDraftKey}:error`) ?? null)
      : null,
  )
  const [localInvalid, setLocalInvalid] = useState(restoredError !== null)
  const editTextRef = useRef<string | null>(editText)
  const localInvalidRef = useRef(localInvalid)
  const lastFlushedInvalidRef = useRef<string | null>(
    localInvalid ? editText : null,
  )

  useIsomorphicLayoutEffect(() => {
    if (restoredError !== null && localInvalidRef.current)
      inputElRef.current?.setCustomValidity(restoredError)
  }, [restoredError])

  const activeValue: TimeValue = isExternal
    ? committed.committedValue
    : display.displayValue
  const activeParts = isExternal
    ? committed.committedParts
    : display.displayParts
  const formattedValue = activeValue !== null ? config.format(activeValue) : ""
  const displayedText = editText !== null ? editText : formattedValue

  const isDisabled = disabledProp ?? config.disabled
  const isReadOnly = readOnlyProp ?? config.readOnly
  const isRequired = requiredProp ?? config.required
  const isInvalid =
    localInvalid ||
    ariaInvalidProp === true ||
    ariaInvalidProp === "true" ||
    config.ariaInvalid

  const latestRef = useRef({
    isExternal,
    overlayDraftKey,
    isDisabled,
    isReadOnly,
    isRequired,
    open: committed.open,
    activeValue,
    activeParts,
    mode: display.mode,
    config,
    actions,
  })

  useIsomorphicLayoutEffect(() => {
    const latest = latestRef.current
    latest.isExternal = isExternal
    latest.overlayDraftKey = overlayDraftKey
    latest.isDisabled = isDisabled
    latest.isReadOnly = isReadOnly
    latest.isRequired = isRequired
    latest.open = committed.open
    latest.activeValue = activeValue
    latest.activeParts = activeParts
    latest.mode = display.mode
    latest.config = config
    latest.actions = actions
  })

  const saveDraft = useCallback((text: string | null, error: string | null) => {
    const { overlayDraftKey: key, actions: latest } = latestRef.current
    if (key === null) return
    latest.setOverlayDraftText?.(key, text)
    latest.setOverlayDraftText?.(`${key}:error`, error)
  }, [])

  const clearEditState = useCallback(() => {
    editTextRef.current = null
    localInvalidRef.current = false
    lastFlushedInvalidRef.current = null
    saveDraft(null, null)
    setEditText(null)
    setLocalInvalid(false)
    const { config: latestConfig } = latestRef.current
    const inputEl = inputElRef.current
    const ownsValidity =
      latestConfig.inputValidityOwner !== undefined
        ? inputEl !== null && latestConfig.inputValidityOwner === inputEl
        : latestConfig.canOwnInputValidity !== false
    inputEl?.setCustomValidity(
      ownsValidity ? (latestConfig.inputValidityMessage ?? "") : "",
    )
  }, [saveDraft])

  const applyValidValue = useCallback((nextCanonical: TimeValue): boolean => {
    const latest = latestRef.current
    if (latest.isExternal && !latest.open) {
      return latest.actions.commitExternalValue(nextCanonical) !== false
    }
    return (
      latest.actions.select(nextCanonical, {
        close: false,
        preservePendingInputs: true,
      }) !== false
    )
  }, [])

  const markInvalid = useCallback(
    (rawText: string, message: string) => {
      localInvalidRef.current = true
      saveDraft(rawText, message)
      setLocalInvalid(true)
      inputElRef.current?.setCustomValidity(message)
      if (lastFlushedInvalidRef.current !== rawText) {
        lastFlushedInvalidRef.current = rawText
        latestRef.current.config.onInvalidInput?.(rawText)
      }
    },
    [saveDraft],
  )

  const evaluateAndFlush = useCallback((): {
    readonly valid: boolean
    readonly nextCanonical: TimeValue
    readonly mutated: boolean
    readonly applied: boolean
  } => {
    const latest = latestRef.current
    const currentEdit = editTextRef.current
    if (currentEdit === null) {
      return {
        valid: !localInvalidRef.current,
        nextCanonical: latest.activeValue,
        mutated: false,
        applied: true,
      }
    }
    const trimmed = currentEdit.trim()
    if (trimmed.length === 0) {
      if (latest.isRequired) {
        markInvalid(currentEdit, latest.config.labels.requiredError)
        return {
          valid: false,
          nextCanonical: latest.activeValue,
          mutated: false,
          applied: false,
        }
      }
      clearEditState()
      const applied = applyValidValue(null)
      return { valid: true, nextCanonical: null, mutated: applied, applied }
    }

    let resolved: TimeParts | null = null
    if (latest.config.onResolveTypedWallTime !== undefined) {
      const parsedRaw = parseTimeInput(trimmed, {
        locale: latest.config.locale,
        hourCycle: latest.config.hourCycle,
      })
      if (parsedRaw !== null) {
        const truncated = truncateTimeParts(
          parsedRaw.parts,
          latest.config.grid.granularity,
        )
        let candidate: TimeParts | null = truncated
        const bareIntlHourCycle =
          latest.config.intlHourCycle === "h11" ? "h11" : "h12"
        const minBareHour = bareIntlHourCycle === "h11" ? 0 : 1
        if (
          parsedRaw.explicitPeriod === null &&
          latest.config.hourCycle === 12 &&
          truncated.hour >= minBareHour &&
          truncated.hour <= 12
        ) {
          candidate = disambiguateBare12HourParts(truncated, {
            grid: latest.config.grid,
            referenceTime: latest.activeParts,
            intlHourCycle: bareIntlHourCycle,
          })
        }
        if (candidate !== null) {
          const customResult = latest.config.onResolveTypedWallTime(
            candidate,
            currentEdit,
          )
          if (customResult === "reject") {
            markInvalid(currentEdit, latest.config.labels.invalidTimeError)
            return {
              valid: false,
              nextCanonical: latest.activeValue,
              mutated: false,
              applied: false,
            }
          }
          if (customResult !== null) {
            resolved = customResult
          }
        }
      }
    }
    if (resolved === null) {
      resolved = resolveTypedTime(trimmed, {
        grid: latest.config.grid,
        hourCycle: latest.config.hourCycle,
        locale: latest.config.locale,
        referenceTime: latest.activeParts,
      })
    }
    if (resolved === null) {
      markInvalid(currentEdit, latest.config.labels.invalidTimeError)
      return {
        valid: false,
        nextCanonical: latest.activeValue,
        mutated: false,
        applied: false,
      }
    }

    const nextCanonical = formatTimeValue(
      resolved,
      latest.config.grid.granularity,
    )
    clearEditState()
    const applied = applyValidValue(nextCanonical)
    return { valid: true, nextCanonical, mutated: applied, applied }
  }, [applyValidValue, clearEditState, markInvalid])

  const flushPendingInput = useCallback(
    (): boolean => evaluateAndFlush().valid,
    [evaluateAndFlush],
  )

  const hasDirtyPendingInput = useCallback(
    (): boolean => editTextRef.current !== null,
    [],
  )

  const pendingController = useMemo(
    () => ({
      flushPendingInput,
      discardPendingInput: clearEditState,
      hasDirtyPendingInput,
    }),
    [clearEditState, flushPendingInput, hasDirtyPendingInput],
  )

  useIsomorphicLayoutEffect(() => {
    return actions.registerPendingInput(pendingController)
  }, [actions, pendingController])

  const resolvedForm =
    container !== "overlay" ? (formProp ?? config.form) : formProp

  useIsomorphicLayoutEffect(() => {
    actions.syncInputValidity?.()
  }, [actions, isDisabled, isReadOnly, resolvedForm])

  useIsomorphicLayoutEffect(() => {
    const inputEl = inputElRef.current
    if (
      inputEl === null ||
      editTextRef.current !== null ||
      localInvalidRef.current
    ) {
      return
    }
    const ownsValidity =
      config.inputValidityOwner !== undefined
        ? config.inputValidityOwner === inputEl
        : config.canOwnInputValidity !== false
    inputEl.setCustomValidity(
      ownsValidity ? (config.inputValidityMessage ?? "") : "",
    )
  }, [
    config.canOwnInputValidity,
    config.inputValidityMessage,
    config.inputValidityOwner,
    isDisabled,
    isReadOnly,
    resolvedForm,
  ])

  const fallbackAriaLabel =
    ariaLabelProp === undefined && ariaLabelledByProp === undefined
      ? config.labels.input
      : undefined
  const resolvedAriaLabel = ariaLabelProp ?? fallbackAriaLabel

  useIsomorphicLayoutEffect(() => {
    const inputEl = inputElRef.current
    if (inputEl === null || !isExternal) {
      return
    }
    const syncAriaLabel = () => {
      const currentInput = inputElRef.current
      if (currentInput === null) {
        return
      }
      if (ariaLabelProp !== undefined) {
        if (currentInput.getAttribute("aria-label") !== ariaLabelProp) {
          currentInput.setAttribute("aria-label", ariaLabelProp)
        }
        return
      }
      if (ariaLabelledByProp !== undefined) {
        return
      }
      const labels = currentInput.labels
      const hasAssociated =
        labels != null &&
        Array.from(labels).some(
          (label) => (label.textContent ?? "").trim().length > 0,
        )
      if (hasAssociated) {
        if (currentInput.hasAttribute("aria-label")) {
          currentInput.removeAttribute("aria-label")
        }
      } else if (
        fallbackAriaLabel !== undefined &&
        currentInput.getAttribute("aria-label") !== fallbackAriaLabel
      ) {
        currentInput.setAttribute("aria-label", fallbackAriaLabel)
      }
    }

    syncAriaLabel()
    if (
      ariaLabelProp === undefined &&
      ariaLabelledByProp === undefined &&
      inputEl.id !== resolvedId
    ) {
      let active = true
      queueMicrotask(() => {
        if (active) {
          syncAriaLabel()
        }
      })
      return () => {
        active = false
      }
    }
  }, [
    ariaLabelProp,
    ariaLabelledByProp,
    fallbackAriaLabel,
    isExternal,
    resolvedId,
  ])

  const registerExternalFocusRef = useCallback(
    (node: HTMLInputElement | null) => {
      inputElRef.current = node
      const cleanups: (() => void)[] = []
      if (actions.registerInputElement !== undefined) {
        cleanups.push(actions.registerInputElement(node))
      }
      if (isExternal) {
        cleanups.push(actions.registerFocusTarget("external-input", node))
      }
      if (cleanups.length === 0) {
        return
      }
      return () => {
        for (const cleanup of cleanups) {
          cleanup()
        }
      }
    },
    [actions, isExternal],
  )

  const mergedInputRef = useMergedRefs(registerExternalFocusRef, ref)

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    onChange?.(event)
    if (event.defaultPrevented || isDisabled || isReadOnly) {
      return
    }
    const nextText = event.target.value
    editTextRef.current = nextText
    saveDraft(nextText, null)
    setEditText(nextText)
    if (localInvalidRef.current || lastFlushedInvalidRef.current !== null) {
      localInvalidRef.current = false
      lastFlushedInvalidRef.current = null
      setLocalInvalid(false)
      event.target.setCustomValidity("")
    }
  }

  const handleBlur = (event: FocusEvent<HTMLInputElement>) => {
    onBlur?.(event)
    if (event.defaultPrevented || isDisabled || isReadOnly) {
      return
    }
    const related = event.relatedTarget as Element | null
    const discardTarget = related?.closest(
      "[data-selection-commit-discard-input]",
    )
    if (discardTarget != null) {
      const discardMode = discardTarget.getAttribute(
        "data-selection-commit-discard-input",
      )
      if (
        discardMode !== "pointer" ||
        consumeActiveViewPointerDiscardTarget(discardTarget)
      ) {
        return
      }
    }
    flushPendingInput()
    if (isExternal) {
      actions.onExternalBlur?.(event)
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(event)
    if (
      event.defaultPrevented ||
      event.nativeEvent.isComposing ||
      event.keyCode === 229
    ) {
      return
    }

    if (event.altKey && event.key === "ArrowDown") {
      if (!canOpenOverlay) {
        return
      }
      event.preventDefault()
      if (!isDisabled && !isReadOnly) {
        actions.setOpen(true, { triggerId: config.inputTriggerId })
      }
      return
    }

    if (event.altKey && event.key === "ArrowUp") {
      if (committed.open) {
        event.preventDefault()
        actions.requestClose(event.nativeEvent)
      }
      return
    }

    if (
      isExternal &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      (event.key === "ArrowUp" || event.key === "ArrowDown")
    ) {
      if (isDisabled || isReadOnly) {
        return
      }
      event.preventDefault()
      const currentEdit = editTextRef.current
      const typedBase =
        currentEdit !== null && currentEdit.trim().length > 0
          ? resolveTypedTime(currentEdit.trim(), {
              grid: config.grid,
              hourCycle: config.hourCycle,
              locale: config.locale,
              referenceTime: activeParts,
            })
          : null
      const baseParts = typedBase ?? activeParts
      const stepped = resolveSteppedWallTime(
        config.grid,
        baseParts,
        event.key === "ArrowUp" ? 1 : -1,
        config.onResolveTypedWallTime,
      )
      if (stepped !== null) {
        const nextCanonical = formatTimeValue(stepped, config.grid.granularity)
        clearEditState()
        const applied = applyValidValue(nextCanonical)
        if (applied && !committed.open) {
          actions.syncProxyDomValue(nextCanonical)
        }
      }
      return
    }

    if (event.key === "Enter") {
      if (isDisabled || isReadOnly) {
        if (!isExternal) {
          event.preventDefault()
        }
        return
      }
      if (isExternal) {
        let flushResult: {
          readonly valid: boolean
          readonly nextCanonical: TimeValue
          readonly mutated: boolean
          readonly applied: boolean
        } = {
          valid: true,
          nextCanonical: activeValue,
          mutated: false,
          applied: true,
        }
        const needsSyncFlush =
          editTextRef.current !== null && inputElRef.current?.form != null
        if (needsSyncFlush) {
          flushSync(() => {
            flushResult = evaluateAndFlush()
          })
        } else {
          flushResult = evaluateAndFlush()
        }
        if (
          actions.onExternalEnter?.({
            valid: flushResult.valid,
            applied: flushResult.applied,
            nextCanonical: flushResult.nextCanonical,
            event,
          }) === true
        ) {
          return
        }
        if (flushResult.valid && flushResult.applied && !committed.open) {
          actions.syncProxyDomValue(flushResult.nextCanonical ?? "")
        }
        return
      }
      event.preventDefault()
      const result = evaluateAndFlush()
      if (result.valid && result.applied) {
        if (actions.onConfirm?.() === true) {
          return
        }
        if (container === "overlay") {
          if (display.mode === "staged") {
            actions.commit()
          } else {
            actions.requestClose()
          }
        }
      }
      return
    }

    if (event.key === "Escape" && editTextRef.current !== null) {
      event.stopPropagation()
      clearEditState()
    }
  }

  const defaultPlaceholder =
    config.granularity === "second"
      ? config.hourCycle === 24
        ? "HH:mm:ss"
        : "hh:mm:ss AM"
      : config.hourCycle === 24
        ? "HH:mm"
        : "hh:mm AM"

  const slotPrefix = config.dataSlotPrefix ?? "time-picker"

  return (
    <InputGroup
      data-slot={`${slotPrefix}-input`}
      data-container={container}
      data-bound={config.bound}
      data-incomplete={config.incomplete ? "" : undefined}
      data-base-ui-swipe-ignore=""
      data-invalid={isInvalid ? "" : undefined}
      data-readonly={isReadOnly ? "" : undefined}
      data-disabled={isDisabled ? "" : undefined}
      className={cn(
        "min-h-(--picker-target) any-pointer-coarse:h-auto any-pointer-coarse:min-h-11",
        containerClassName,
      )}
    >
      <ConditionalPickerFieldIsolation>
        <InputGroupInput
          ref={mergedInputRef}
          id={resolvedId}
          form={resolvedForm}
          type="text"
          inputMode={
            inputModeProp ?? (config.hourCycle === 24 ? "numeric" : "text")
          }
          autoComplete="off"
          spellCheck={false}
          placeholder={placeholderProp ?? defaultPlaceholder}
          value={displayedText}
          disabled={isDisabled}
          readOnly={isReadOnly}
          data-bound={config.bound}
          data-incomplete={config.incomplete ? "" : undefined}
          data-required={isRequired ? "" : undefined}
          aria-label={resolvedAriaLabel}
          aria-labelledby={ariaLabelledByProp}
          aria-invalid={isInvalid ? "true" : undefined}
          aria-required={ariaRequiredProp ?? (isRequired ? true : undefined)}
          aria-keyshortcuts={canOpenOverlay ? "Alt+ArrowDown" : undefined}
          onChange={handleChange}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          className={cn(
            "min-h-(--picker-target) tabular-nums any-pointer-coarse:text-base",
            className,
          )}
          {...props}
        />
      </ConditionalPickerFieldIsolation>
      {showExternalTrigger ? (
        <InputGroupAddon align="inline-end" className="any-pointer-coarse:py-0">
          {trigger !== undefined ? (
            trigger
          ) : (
            <PickerShellTrigger
              id={config.inputTriggerId}
              data-slot={`${slotPrefix}-input-trigger`}
              data-bound={config.bound}
              aria-haspopup="dialog"
              aria-label={config.labels.openPicker}
              disabled={isDisabled || isReadOnly}
              render={
                <InputGroupButton
                  size="icon-xs"
                  variant="ghost"
                  className="any-pointer-coarse:size-11"
                />
              }
            >
              <ClockIcon aria-hidden="true" />
            </PickerShellTrigger>
          )}
        </InputGroupAddon>
      ) : null}
    </InputGroup>
  )
}
