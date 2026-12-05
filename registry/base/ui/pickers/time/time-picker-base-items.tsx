"use client"

import {
  Fragment,
  createContext,
  memo,
  use,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  type UIEvent,
} from "react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  usePickerContainerActivation,
  usePickerRootIdOwner,
} from "@/components/ui/picker-shell"
import {
  shouldIgnorePickerKeyEvent,
  useTimePickerActions,
  useTimePickerConfig,
  useTimePickerContainer,
  useTimePickerDisplay,
} from "@/components/ui/time-picker-base-core"
import {
  computeCenterScrollTop,
  createActiveOptionStore,
  createPlainFocusStrategy,
  ensureValidActiveOption,
  getRovingItems,
  handleRovingKeyDown,
  syncScrollOverflowAttributes,
  type ActiveOptionStore,
} from "@/lib/picker-roving-navigation"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"
import { normalizeSurfaceKind, warnDevOnce } from "@/lib/responsive-engine"
import {
  SECONDS_PER_DAY,
  enumerateGridTimes,
  formatTimeValue,
  isTimeEnabled,
  nearestEnabledTime,
  parseTimeValue,
  timePartsToSeconds,
  type TimeGrid,
  type TimeParts,
} from "@/lib/time-grid"

// ---------------------------------------------------------------------------
// Shared Constants, Warnings & Types
// ---------------------------------------------------------------------------

export const DEFAULT_TIME_VIEW_MAX_ITEMS = 1440
const TIME_VIEW_LARGE_ITEM_WARNING_THRESHOLD = 288

const warnedTimeViewLimits = new Set<string>()

export const OVERFLOW_FADE_MASK_CLASS =
  "[--tp-top-fade:0px] [--tp-bottom-fade:0px] data-[overflow-start]:[--tp-top-fade:var(--time-picker-fade-size)] data-[overflow-end]:[--tp-bottom-fade:var(--time-picker-fade-size)] data-[overflow-start]:[mask-image:linear-gradient(to_bottom,transparent_0px,black_var(--tp-top-fade),black_calc(100%-var(--tp-bottom-fade)),transparent_100%)] data-[overflow-end]:[mask-image:linear-gradient(to_bottom,transparent_0px,black_var(--tp-top-fade),black_calc(100%-var(--tp-bottom-fade)),transparent_100%)]"

const NOOP_UNSUB = () => {}
const EMPTY_STORE_SUB = () => NOOP_UNSUB

export function useIsActiveOption(
  store: ActiveOptionStore | undefined,
  id: string,
): boolean {
  const getSnapshot = useCallback(
    () => (store?.getActiveId() ?? null) === id,
    [id, store],
  )
  return useSyncExternalStore(
    store?.subscribe ?? EMPTY_STORE_SUB,
    getSnapshot,
    getSnapshot,
  )
}

export function useSyncScrollOverflowOnResize(
  getScroller: () => HTMLDivElement | null,
  count: number,
) {
  useEffect(() => {
    const scroller = getScroller()
    if (scroller === null) return
    syncScrollOverflowAttributes(scroller)
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(() => {
      syncScrollOverflowAttributes(scroller)
    })
    observer.observe(scroller)
    return () => {
      observer.disconnect()
    }
  }, [count, getScroller])
}

export interface CommonDecoratedItemProps {
  readonly value: string
  readonly label: string
  readonly disabled: boolean
  readonly selected: boolean
  readonly isNextDay: boolean
  readonly isNonexistent: boolean
  readonly isRangeStart: boolean
  readonly isRangeMiddle: boolean
  readonly isRangeEnd: boolean
  readonly nextDayLabel: string | undefined
  readonly nextDayAnnouncement: string | undefined
}

export function getCommonDecoratedProps(
  item: DecoratedGeneratedEntry,
): CommonDecoratedItemProps {
  const { entry, decoration } = item
  return {
    value: entry.value,
    label: entry.label,
    disabled: item.disabled,
    selected: item.selected,
    isNextDay: item.isNextDay,
    isNonexistent: entry.isNonexistent,
    isRangeStart: decoration?.isRangeStart === true,
    isRangeMiddle: decoration?.isRangeMiddle === true,
    isRangeEnd: decoration?.isRangeEnd === true,
    nextDayLabel: decoration?.nextDayLabel,
    nextDayAnnouncement: decoration?.nextDayAnnouncement,
  }
}

const RANGE_MIDDLE_SLOT_CLASS =
  "border border-primary/30 bg-primary/15 text-foreground hover:bg-primary/20 dark:bg-primary/25 dark:hover:bg-primary/30"

export function useInlinePanelRootId(container: string): string | undefined {
  const claimed = usePickerRootIdOwner(
    "panel-option",
    container === "inline" ? undefined : "",
  )
  return container === "inline" && claimed !== undefined && claimed.length > 0
    ? claimed
    : undefined
}

export function toSlotDescriptor({
  entry,
  disabled,
  selected,
  isNextDay,
}: DecoratedGeneratedEntry): TimeSlotDescriptor {
  return {
    value: entry.value,
    parts: entry.parts,
    label: entry.label,
    disabled,
    selected,
    isNextDay,
  }
}

export function usePickTimeItem(
  store: ActiveOptionStore,
  disabled: boolean,
  readOnly: boolean,
  closeOnSelect: boolean,
  select: (value: string, opts: { readonly close: boolean }) => void,
  onCustomSelect: ((value: string) => void) | undefined,
) {
  return useCallback(
    (value: string, id: string) => {
      if (disabled || readOnly) return
      store.setActiveId(id)
      if (onCustomSelect !== undefined) onCustomSelect(value)
      else select(value, { close: closeOnSelect })
    },
    [closeOnSelect, disabled, onCustomSelect, readOnly, select, store],
  )
}

function getSlotSelector(
  slotPrefix: string,
  disabledBehavior: TimeSlotDisabledBehavior,
): string {
  if (disabledBehavior === "focusable") {
    return `[data-slot="${slotPrefix}-slot"][aria-pressed]:not(:disabled)`
  }
  return `[data-slot="${slotPrefix}-slot"][aria-pressed]:not(:disabled):not([aria-disabled="true"])`
}

const PLAIN_SLOT_FOCUS = createPlainFocusStrategy<HTMLElement>()

export interface TimeSlotDescriptor {
  readonly value: string
  readonly parts: TimeParts
  readonly label: string
  readonly disabled: boolean
  readonly selected: boolean
  readonly isNextDay: boolean
}

export interface TimeSlotRangeDecoration {
  readonly disabled?: boolean | undefined
  readonly selected?: boolean | undefined
  readonly ariaPressed?: boolean | undefined
  readonly isRangeStart?: boolean | undefined
  readonly isRangeMiddle?: boolean | undefined
  readonly isRangeEnd?: boolean | undefined
  readonly isNextDay?: boolean | undefined
  readonly secondaryLabel?: ReactNode | undefined
  readonly srOnlySuffix?: string | undefined
  readonly nextDayLabel?: string | undefined
  readonly nextDayAnnouncement?: string | undefined
}

export type TimeSlotDisabledBehavior = "disable" | "focusable" | "hide"
export type TimeListDisabledBehavior = "disable" | "hide"

interface GeneratedTimeEntries {
  readonly items: readonly {
    readonly value: string
    readonly parts: TimeParts
    readonly label: string
    readonly disabled: boolean
    readonly isNextDay: boolean
    readonly isNonexistent: boolean
  }[]
  readonly isCapped: boolean
  readonly effectiveMaxItems: number
}

interface DecoratedGeneratedEntry {
  readonly entry: GeneratedTimeEntries["items"][number]
  readonly decoration: TimeSlotRangeDecoration | undefined
  readonly disabled: boolean
  readonly selected: boolean
  readonly ariaPressed: boolean
  readonly isNextDay: boolean
}

export function decorateGeneratedEntries(
  items: GeneratedTimeEntries["items"],
  configDisabled: boolean,
  displayValue: string | null,
  decorateEntry:
    ((entry: TimeSlotDescriptor) => TimeSlotRangeDecoration) | undefined,
): readonly DecoratedGeneratedEntry[] {
  return items.map((entry) => {
    const baseDisabled = configDisabled || entry.disabled
    const baseSelected = displayValue === entry.value
    const decoration =
      decorateEntry !== undefined
        ? decorateEntry({
            value: entry.value,
            parts: entry.parts,
            label: entry.label,
            disabled: baseDisabled,
            selected: baseSelected,
            isNextDay: entry.isNextDay,
          })
        : undefined
    return {
      entry,
      decoration,
      disabled: baseDisabled || decoration?.disabled === true,
      selected: decoration?.selected ?? baseSelected,
      ariaPressed:
        decoration?.ariaPressed ?? decoration?.selected ?? baseSelected,
      isNextDay: decoration?.isNextDay ?? entry.isNextDay,
    }
  })
}

function resolveEffectiveMaxItems(maxItems: number | undefined): number {
  if (maxItems === Number.POSITIVE_INFINITY) return Number.POSITIVE_INFINITY
  if (maxItems === undefined || !Number.isFinite(maxItems))
    return DEFAULT_TIME_VIEW_MAX_ITEMS
  return Math.max(0, Math.floor(maxItems))
}

export function useGeneratedTimeEntries({
  enabled,
  grid,
  format,
  isTimeNonexistent,
  includeDisabled,
  maxItems,
  componentName,
  viewName,
}: {
  readonly enabled: boolean
  readonly grid: TimeGrid
  readonly format: (parts: TimeParts) => string
  readonly isTimeNonexistent?: ((parts: TimeParts) => boolean) | undefined
  readonly includeDisabled: boolean
  readonly maxItems: number | undefined
  readonly componentName: string
  readonly viewName: "slots" | "list"
}): GeneratedTimeEntries {
  const effectiveMaxItems = resolveEffectiveMaxItems(maxItems)

  const generated = useMemo<GeneratedTimeEntries>(() => {
    if (!enabled) {
      return { items: [], isCapped: false, effectiveMaxItems }
    }
    const probeLimit = Number.isFinite(effectiveMaxItems)
      ? effectiveMaxItems + 1
      : undefined
    const raw = enumerateGridTimes(grid, {
      maxCount: probeLimit,
      includeDisabled,
    })
    const isCapped =
      Number.isFinite(effectiveMaxItems) && raw.length > effectiveMaxItems
    const sliced = isCapped ? raw.slice(0, effectiveMaxItems) : raw
    const items = sliced.map((entry) => ({
      value: entry.value,
      parts: entry.parts,
      label: format(entry.parts),
      disabled: entry.disabled,
      isNextDay: entry.isNextDay,
      isNonexistent:
        isTimeNonexistent !== undefined
          ? isTimeNonexistent(entry.parts)
          : false,
    }))
    return { items, isCapped, effectiveMaxItems }
  }, [
    effectiveMaxItems,
    enabled,
    format,
    grid,
    includeDisabled,
    isTimeNonexistent,
  ])

  useEffect(() => {
    if (!enabled) {
      return
    }
    if (generated.items.length > TIME_VIEW_LARGE_ITEM_WARNING_THRESHOLD) {
      warnDevOnce(
        warnedTimeViewLimits,
        `${componentName}:${viewName}:large-item-count`,
        `[shadcn-extended] ${componentName} ${viewName} generated ${generated.items.length} items (recommended <= ${TIME_VIEW_LARGE_ITEM_WARNING_THRESHOLD}). Increase minuteStep/secondStep or narrow min/max for large time ranges.`,
      )
    }
    if (generated.isCapped) {
      warnDevOnce(
        warnedTimeViewLimits,
        `${componentName}:${viewName}:max-items-capped`,
        `[shadcn-extended] ${componentName} ${viewName} exceeded maxItems (${generated.effectiveMaxItems}) and was capped. Pass an explicit maxItems prop to opt out or widen the step size.`,
      )
    }
  }, [
    componentName,
    enabled,
    generated.effectiveMaxItems,
    generated.isCapped,
    generated.items.length,
    viewName,
  ])

  return generated
}

function distanceToTargetSeconds(
  grid: TimeGrid,
  candidate: TimeParts,
  targetSec: number,
): number {
  const sec = timePartsToSeconds(candidate)
  if (!grid.isOvernight) {
    return Math.abs(sec - targetSec)
  }
  const linear = Math.abs(sec - targetSec)
  return Math.min(linear, SECONDS_PER_DAY - linear)
}

export function findNearestValueInCandidates(
  grid: TimeGrid,
  targetParts: TimeParts,
  candidates: readonly { readonly value: string; readonly parts: TimeParts }[],
): string | null {
  if (candidates.length === 0) {
    return null
  }
  const snapped = nearestEnabledTime(grid, targetParts)
  if (snapped !== null) {
    const snappedValue = formatTimeValue(snapped, grid.granularity)
    if (candidates.some((entry) => entry.value === snappedValue)) {
      return snappedValue
    }
  }
  const targetSec = timePartsToSeconds(targetParts)
  let best = candidates[0]!
  let bestDist = distanceToTargetSeconds(grid, best.parts, targetSec)
  for (let i = 1; i < candidates.length; i += 1) {
    const entry = candidates[i]!
    const dist = distanceToTargetSeconds(grid, entry.parts, targetSec)
    if (dist < bestDist) {
      best = entry
      bestDist = dist
    }
  }
  return best.value
}

// ---------------------------------------------------------------------------
// Slots View (`TimePickerSlotsBase` / `TimePickerSlotBase`)
// ---------------------------------------------------------------------------

interface TimePickerSlotsContextValue {
  readonly store: ActiveOptionStore
  readonly containerRef: RefObject<HTMLDivElement | null>
  readonly baseId: string
  readonly slotPrefix: string
  readonly disabledBehavior: TimeSlotDisabledBehavior
  readonly itemSelector: string
  readonly panelRootId: string | undefined
  readonly targetActiveValue: string | null
  readonly isGeneratedMode: boolean
  readonly decorateEntry:
    ((entry: TimeSlotDescriptor) => TimeSlotRangeDecoration) | undefined
  readonly onSelectSlot: ((value: string) => void) | undefined
}

const TimePickerSlotsContext =
  createContext<TimePickerSlotsContextValue | null>(null)

export function SlotNextDayBadge({
  isNextDay,
  nextDayLabel,
  nextDayAnnouncement,
}: {
  readonly isNextDay: boolean
  readonly nextDayLabel: string | undefined
  readonly nextDayAnnouncement: string | undefined
}) {
  if (!isNextDay || nextDayLabel === undefined) {
    return null
  }
  return (
    <>
      {" "}
      <span className="text-xs opacity-80" aria-hidden="true">
        {nextDayLabel}
      </span>
      {nextDayAnnouncement !== undefined ? (
        <span className="sr-only"> {nextDayAnnouncement}</span>
      ) : null}
    </>
  )
}

function blockFocusableDisabledKeyDown(
  isFocusableDisabled: boolean,
  event: { readonly key: string; preventDefault: () => void },
) {
  if (isFocusableDisabled && (event.key === "Enter" || event.key === " ")) {
    event.preventDefault()
  }
}

function blockFocusableDisabledKeyUp(
  isFocusableDisabled: boolean,
  event: { readonly key: string; preventDefault: () => void },
) {
  if (isFocusableDisabled && event.key === " ") {
    event.preventDefault()
  }
}

interface GeneratedTimeSlotButtonProps extends CommonDecoratedItemProps {
  readonly id: string
  readonly slotPrefix: string
  readonly bound: "from" | "to" | undefined
  readonly ariaPressed: boolean
  readonly srOnlySuffix: string | undefined
  readonly surface: string
  readonly disabledBehavior: TimeSlotDisabledBehavior
  readonly store: ActiveOptionStore
  readonly onPick: (value: string, id: string) => void
  readonly onFocusSlot: (id: string) => void
}

const GeneratedTimeSlotButton = memo(function GeneratedTimeSlotButton({
  id,
  slotPrefix,
  bound,
  value,
  label,
  disabled,
  selected,
  ariaPressed,
  isNextDay,
  isNonexistent,
  isRangeStart,
  isRangeMiddle,
  isRangeEnd,
  srOnlySuffix,
  nextDayLabel,
  nextDayAnnouncement,
  surface,
  disabledBehavior,
  store,
  onPick,
  onFocusSlot,
}: GeneratedTimeSlotButtonProps) {
  const isActive = useIsActiveOption(store, id)
  const isFocusableDisabled = disabled && disabledBehavior === "focusable"
  const isNativeDisabled = disabled && !isFocusableDisabled
  const canTab = isActive && (!disabled || isFocusableDisabled)
  const slotVariant =
    selected || isRangeStart || isRangeEnd
      ? "default"
      : isRangeMiddle
        ? "secondary"
        : "outline"

  return (
    <Button
      id={id}
      type="button"
      variant={slotVariant}
      disabled={isNativeDisabled}
      aria-disabled={isFocusableDisabled || isNonexistent ? true : undefined}
      tabIndex={canTab ? 0 : -1}
      aria-pressed={ariaPressed}
      data-slot={`${slotPrefix}-slot`}
      data-slot-value={value}
      data-surface={surface}
      data-bound={bound}
      data-selected={selected ? "" : undefined}
      data-highlighted={isActive ? "" : undefined}
      data-disabled={disabled ? "" : undefined}
      data-dst-nonexistent={isNonexistent ? "" : undefined}
      data-range-start={isRangeStart ? "" : undefined}
      data-range-middle={isRangeMiddle ? "" : undefined}
      data-range-end={isRangeEnd ? "" : undefined}
      data-next-day={isNextDay ? "" : undefined}
      onFocus={() => {
        if (!disabled || isFocusableDisabled) onFocusSlot(id)
      }}
      onKeyDown={(event) =>
        blockFocusableDisabledKeyDown(isFocusableDisabled, event)
      }
      onKeyUp={(event) =>
        blockFocusableDisabledKeyUp(isFocusableDisabled, event)
      }
      onClick={(event) => {
        if (disabled) {
          event.preventDefault()
          return
        }
        onPick(value, id)
      }}
      className={cn(
        "min-h-9 tabular-nums aria-disabled:cursor-not-allowed aria-disabled:opacity-50 any-pointer-coarse:min-h-11 data-[surface=drawer]:min-h-11 data-[surface=sheet]:min-h-11",
        isRangeMiddle && RANGE_MIDDLE_SLOT_CLASS,
      )}
    >
      {label}
      <SlotNextDayBadge
        isNextDay={isNextDay}
        nextDayLabel={nextDayLabel}
        nextDayAnnouncement={nextDayAnnouncement}
      />
      {srOnlySuffix !== undefined ? (
        <span className="sr-only"> ({srOnlySuffix})</span>
      ) : null}
    </Button>
  )
})

type SlotButtonClickEvent = Parameters<
  NonNullable<ComponentProps<typeof Button>["onClick"]>
>[0]
type SlotButtonFocusEvent = Parameters<
  NonNullable<ComponentProps<typeof Button>["onFocus"]>
>[0]
type SlotButtonKeyDownEvent = Parameters<
  NonNullable<ComponentProps<typeof Button>["onKeyDown"]>
>[0]
type SlotButtonKeyUpEvent = Parameters<
  NonNullable<ComponentProps<typeof Button>["onKeyUp"]>
>[0]

export interface TimePickerSlotBaseProps extends Omit<
  ComponentProps<typeof Button>,
  "value" | "className"
> {
  readonly value: string
  readonly className?: string | undefined
}

export function TimePickerSlotBase({
  id: idProp,
  value,
  variant,
  disabled: disabledProp,
  focusableWhenDisabled: focusableWhenDisabledProp,
  tabIndex: tabIndexProp,
  onClick,
  onFocus,
  onKeyDown,
  onKeyUp,
  className,
  children,
  ...props
}: TimePickerSlotBaseProps) {
  const config = useTimePickerConfig()
  const actions = useTimePickerActions()
  const display = useTimePickerDisplay()
  const slotsCtx = use(TimePickerSlotsContext)
  const localId = useId()

  const parsed = useMemo(() => parseTimeValue(value), [value])
  const normalizedValue = useMemo(
    () =>
      parsed !== null ? formatTimeValue(parsed, config.grid.granularity) : null,
    [config.grid.granularity, parsed],
  )
  const isGridDisabled = useMemo(
    () => parsed === null || !isTimeEnabled(config.grid, parsed),
    [config.grid, parsed],
  )
  const isNonexistent =
    parsed !== null &&
    config.isTimeNonexistent !== undefined &&
    config.isTimeNonexistent(parsed)
  const isNextDay =
    parsed !== null &&
    config.grid.isOvernight &&
    timePartsToSeconds(parsed) <= config.grid.maxSeconds

  const baseDisabled = disabledProp ?? (config.disabled || isGridDisabled)
  const baseSelected =
    normalizedValue !== null && display.displayValue === normalizedValue
  const decoration =
    slotsCtx?.decorateEntry !== undefined &&
    parsed !== null &&
    normalizedValue !== null
      ? slotsCtx.decorateEntry({
          value: normalizedValue,
          parts: parsed,
          label: config.format(parsed),
          disabled: baseDisabled,
          selected: baseSelected,
          isNextDay,
        })
      : undefined
  const isDisabled = baseDisabled || decoration?.disabled === true
  const disabledBehavior = slotsCtx?.disabledBehavior ?? "disable"
  // Derived disabling never hides; only base-grid disabling respects "hide".
  const isHidden = disabledBehavior === "hide" && baseDisabled
  const isFocusableDisabled =
    focusableWhenDisabledProp ??
    (isDisabled && disabledBehavior === "focusable")

  const isSelected = decoration?.selected ?? baseSelected
  const isAriaPressed = decoration?.ariaPressed ?? isSelected
  const isRangeStart = decoration?.isRangeStart === true
  const isRangeMiddle = decoration?.isRangeMiddle === true
  const isRangeEnd = decoration?.isRangeEnd === true
  const effectiveNextDay = decoration?.isNextDay ?? isNextDay
  const slotPrefix =
    slotsCtx?.slotPrefix ?? config.dataSlotPrefix ?? "time-picker"

  const canonicalKey = normalizedValue ?? value
  const resolvedId =
    idProp ??
    (slotsCtx !== null &&
    slotsCtx.panelRootId !== undefined &&
    slotsCtx.targetActiveValue !== null &&
    canonicalKey === slotsCtx.targetActiveValue
      ? slotsCtx.panelRootId
      : slotsCtx !== null
        ? `${slotsCtx.baseId}-slot-${canonicalKey}`
        : localId)

  const store = slotsCtx?.store
  const slotsContainerRef = slotsCtx?.containerRef
  const slotsItemSelector = slotsCtx?.itemSelector
  const slotsDisabledBehavior = slotsCtx?.disabledBehavior
  const isActive = useIsActiveOption(store, resolvedId)

  useEffect(() => {
    if (
      store === undefined ||
      slotsContainerRef === undefined ||
      slotsItemSelector === undefined
    ) {
      return
    }
    if (isDisabled && !isFocusableDisabled) {
      ensureValidActiveOption(store, slotsContainerRef.current, resolvedId, {
        itemSelector: slotsItemSelector,
        disabledBehavior: "skip",
        reason: "disabled",
      })
    }
  }, [
    isDisabled,
    isFocusableDisabled,
    resolvedId,
    slotsContainerRef,
    slotsItemSelector,
    store,
  ])

  useEffect(() => {
    if (
      store === undefined ||
      slotsContainerRef === undefined ||
      slotsItemSelector === undefined
    ) {
      return
    }
    const containerEl = slotsContainerRef.current
    return () => {
      ensureValidActiveOption(store, containerEl, resolvedId, {
        itemSelector: slotsItemSelector,
        disabledBehavior:
          slotsDisabledBehavior === "focusable" ? "focusable" : "skip",
        reason: "unmount",
      })
    }
  }, [
    resolvedId,
    slotsContainerRef,
    slotsDisabledBehavior,
    slotsItemSelector,
    store,
  ])

  if (isHidden) {
    return null
  }

  const defaultLabel: ReactNode =
    children ?? (parsed !== null ? config.format(parsed) : value)

  const resolvedTabIndex =
    tabIndexProp ??
    (store !== undefined
      ? isActive && (!isDisabled || isFocusableDisabled)
        ? 0
        : -1
      : undefined)

  const handleFocus = (event: SlotButtonFocusEvent) => {
    onFocus?.(event)
    if (!event.defaultPrevented && (!isDisabled || isFocusableDisabled)) {
      store?.setActiveId(resolvedId)
    }
  }

  const handleKeyDown = (event: SlotButtonKeyDownEvent) => {
    onKeyDown?.(event)
    blockFocusableDisabledKeyDown(isFocusableDisabled, event)
  }

  const handleKeyUp = (event: SlotButtonKeyUpEvent) => {
    onKeyUp?.(event)
    blockFocusableDisabledKeyUp(isFocusableDisabled, event)
  }

  const handleClick = (event: SlotButtonClickEvent) => {
    if (isDisabled) {
      event.preventDefault()
      return
    }
    onClick?.(event)
    if (
      event.defaultPrevented ||
      config.disabled ||
      config.readOnly ||
      normalizedValue === null
    ) {
      return
    }
    store?.setActiveId(resolvedId)
    if (slotsCtx?.onSelectSlot !== undefined) {
      slotsCtx.onSelectSlot(normalizedValue)
    } else {
      actions.select(normalizedValue, { close: config.closeOnSelect })
    }
  }

  const isNativeDisabled = isDisabled && !isFocusableDisabled
  const defaultVariant =
    isSelected || isRangeStart || isRangeEnd
      ? "default"
      : isRangeMiddle
        ? "secondary"
        : "outline"

  return (
    <Button
      id={resolvedId}
      variant={variant ?? defaultVariant}
      disabled={isNativeDisabled}
      aria-disabled={isFocusableDisabled || isNonexistent ? true : undefined}
      tabIndex={resolvedTabIndex}
      aria-pressed={isAriaPressed}
      data-slot={`${slotPrefix}-slot`}
      data-slot-value={canonicalKey}
      data-surface={config.surface}
      data-bound={config.bound}
      data-selected={isSelected ? "" : undefined}
      data-highlighted={isActive ? "" : undefined}
      data-disabled={isDisabled ? "" : undefined}
      data-dst-nonexistent={isNonexistent ? "" : undefined}
      data-range-start={isRangeStart ? "" : undefined}
      data-range-middle={isRangeMiddle ? "" : undefined}
      data-range-end={isRangeEnd ? "" : undefined}
      data-next-day={effectiveNextDay ? "" : undefined}
      onFocus={handleFocus}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      onClick={handleClick}
      className={cn(
        "min-h-9 tabular-nums aria-disabled:cursor-not-allowed aria-disabled:opacity-50 any-pointer-coarse:min-h-11 data-[surface=drawer]:min-h-11 data-[surface=sheet]:min-h-11",
        isRangeMiddle && RANGE_MIDDLE_SLOT_CLASS,
        className,
      )}
      {...props}
    >
      {defaultLabel}
      {children === undefined ? (
        <>
          <SlotNextDayBadge
            isNextDay={effectiveNextDay}
            nextDayLabel={decoration?.nextDayLabel}
            nextDayAnnouncement={decoration?.nextDayAnnouncement}
          />
          {decoration?.srOnlySuffix !== undefined ? (
            <span className="sr-only"> ({decoration.srOnlySuffix})</span>
          ) : null}
        </>
      ) : null}
    </Button>
  )
}

export interface TimePickerSlotsBaseProps extends Omit<
  ComponentProps<"div">,
  "children"
> {
  readonly disabledBehavior?: TimeSlotDisabledBehavior | undefined
  readonly maxItems?: number | undefined
  readonly decorateEntry?:
    ((entry: TimeSlotDescriptor) => TimeSlotRangeDecoration) | undefined
  readonly onSelectSlot?: ((value: string) => void) | undefined
  readonly children?:
    ReactNode | ((slot: TimeSlotDescriptor) => ReactNode) | undefined
}

export function TimePickerSlotsBase({
  disabledBehavior = "disable",
  maxItems,
  decorateEntry,
  onSelectSlot,
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  onKeyDown,
  className,
  children,
  ref,
  ...props
}: TimePickerSlotsBaseProps) {
  const config = useTimePickerConfig()
  const actions = useTimePickerActions()
  const display = useTimePickerDisplay()
  const container = useTimePickerContainer()

  const baseId = useId()
  const groupRef = useRef<HTMLDivElement | null>(null)
  const mergedRef = useMergedRefs(groupRef, ref)
  const slotPrefix = config.dataSlotPrefix ?? "time-picker"

  const isAdapted = normalizeSurfaceKind(config.surface) !== "native"
  const isGeneratedMode =
    children === undefined || typeof children === "function"
  const itemSelector = getSlotSelector(slotPrefix, disabledBehavior)
  const panelRootId = useInlinePanelRootId(container)

  const { items: generatedItems } = useGeneratedTimeEntries({
    enabled: isGeneratedMode,
    grid: config.grid,
    format: config.format,
    isTimeNonexistent: config.isTimeNonexistent,
    includeDisabled: disabledBehavior !== "hide",
    maxItems,
    componentName: config.componentName,
    viewName: "slots",
  })

  const decoratedItems = useMemo(
    () =>
      isGeneratedMode
        ? decorateGeneratedEntries(
            generatedItems,
            config.disabled,
            display.displayValue,
            decorateEntry,
          )
        : [],
    [
      config.disabled,
      decorateEntry,
      display.displayValue,
      generatedItems,
      isGeneratedMode,
    ],
  )

  const targetActiveValue = useMemo<string | null>(() => {
    if (!isGeneratedMode) {
      return null
    }
    const focusableItems = decoratedItems
      .filter((item) => !item.disabled || disabledBehavior === "focusable")
      .map((item) => item.entry)
    if (focusableItems.length === 0) {
      return null
    }
    const pressedItem = decoratedItems.find(
      (item) =>
        item.ariaPressed &&
        (!item.disabled || disabledBehavior === "focusable"),
    )
    if (pressedItem !== undefined) {
      return pressedItem.entry.value
    }
    if (
      display.displayValue !== null &&
      focusableItems.some((item) => item.value === display.displayValue)
    ) {
      return display.displayValue
    }
    if (display.displayParts !== null) {
      return findNearestValueInCandidates(
        config.grid,
        display.displayParts,
        focusableItems,
      )
    }
    return focusableItems[0]?.value ?? null
  }, [
    config.grid,
    decoratedItems,
    disabledBehavior,
    display.displayParts,
    display.displayValue,
    isGeneratedMode,
  ])

  const resolveSlotId = useCallback(
    (slotValue: string): string => {
      if (panelRootId !== undefined && slotValue === targetActiveValue) {
        return panelRootId
      }
      return `${baseId}-slot-${slotValue}`
    },
    [baseId, panelRootId, targetActiveValue],
  )

  const targetActiveId =
    targetActiveValue !== null ? resolveSlotId(targetActiveValue) : null

  const [store] = useState<ActiveOptionStore>(() =>
    createActiveOptionStore(targetActiveId),
  )

  useIsomorphicLayoutEffect(() => {
    if (isGeneratedMode) {
      store.setActiveId(targetActiveId)
      return
    }
    const groupEl = groupRef.current
    if (groupEl === null) {
      return
    }
    const items = getRovingItems<HTMLElement>(groupEl, itemSelector)
    if (items.length === 0) {
      store.setActiveId(null)
      return
    }
    const selectedItem = items.find(
      (item) => item.getAttribute("aria-pressed") === "true",
    )
    if (selectedItem !== undefined) {
      store.setActiveId(selectedItem.id)
      return
    }
    if (display.displayParts !== null) {
      const parsedCandidates: {
        readonly value: string
        readonly parts: TimeParts
        readonly id: string
      }[] = []
      for (const item of items) {
        const raw = item.getAttribute("data-slot-value")
        const parsed = raw !== null ? parseTimeValue(raw) : null
        if (raw !== null && parsed !== null) {
          parsedCandidates.push({ value: raw, parts: parsed, id: item.id })
        }
      }
      const nearestVal = findNearestValueInCandidates(
        config.grid,
        display.displayParts,
        parsedCandidates,
      )
      const nearestItem =
        nearestVal !== null
          ? parsedCandidates.find((entry) => entry.value === nearestVal)
          : undefined
      if (nearestItem !== undefined) {
        store.setActiveId(nearestItem.id)
        return
      }
    }
    const currentId = store.getActiveId()
    if (currentId !== null && items.some((item) => item.id === currentId)) {
      return
    }
    store.setActiveId(items[0]?.id ?? null)
  }, [
    config.grid,
    disabledBehavior,
    display.displayParts,
    display.displayValue,
    isGeneratedMode,
    itemSelector,
    store,
    targetActiveId,
  ])

  const handleGeneratedPick = usePickTimeItem(
    store,
    config.disabled,
    config.readOnly,
    config.closeOnSelect,
    actions.select,
    onSelectSlot,
  )

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      onKeyDown?.(event)
      if (event.defaultPrevented || shouldIgnorePickerKeyEvent(event)) {
        return
      }
      if (event.altKey && event.key === "ArrowUp") {
        event.preventDefault()
        actions.requestClose()
        return
      }
      const groupEl = groupRef.current
      const dir =
        groupEl !== null &&
        typeof getComputedStyle === "function" &&
        getComputedStyle(groupEl).direction === "rtl"
          ? "rtl"
          : "ltr"
      handleRovingKeyDown<HTMLElement>(event, {
        container: groupEl,
        store,
        mode: "grid",
        itemSelector,
        loop: false,
        dir,
        fallbackToStoreActiveId: true,
        focusItem: PLAIN_SLOT_FOCUS,
        activateOnEnter: false,
        activateOnSpace: false,
      })
    },
    [actions, itemSelector, onKeyDown, store],
  )

  const slotsContextValue = useMemo<TimePickerSlotsContextValue>(
    () => ({
      store,
      containerRef: groupRef,
      baseId,
      slotPrefix,
      disabledBehavior,
      itemSelector,
      panelRootId,
      targetActiveValue,
      isGeneratedMode,
      decorateEntry,
      onSelectSlot,
    }),
    [
      baseId,
      decorateEntry,
      disabledBehavior,
      isGeneratedMode,
      itemSelector,
      onSelectSlot,
      panelRootId,
      slotPrefix,
      store,
      targetActiveValue,
    ],
  )

  const getSlotsScroller = useCallback(() => {
    const groupEl = groupRef.current
    if (groupEl === null) return null
    return isAdapted && groupEl.parentElement !== null
      ? (groupEl.parentElement as HTMLDivElement)
      : groupEl
  }, [isAdapted])

  const scrollSelectedSlotIntoView = useCallback(() => {
    const groupEl = groupRef.current
    const scroller = getSlotsScroller()
    if (groupEl === null || scroller === null) return
    const targetEl =
      groupEl.querySelector<HTMLElement>('[aria-pressed="true"]') ??
      (targetActiveValue !== null
        ? groupEl.querySelector<HTMLElement>(
            `[data-slot-value="${targetActiveValue}"]`,
          )
        : null)
    if (targetEl !== null && scroller.scrollHeight > scroller.clientHeight) {
      scroller.scrollTo({
        top: computeCenterScrollTop(scroller, targetEl),
        behavior: "auto",
      })
    }
    syncScrollOverflowAttributes(scroller)
  }, [getSlotsScroller, targetActiveValue])

  usePickerContainerActivation(scrollSelectedSlotIntoView, groupRef)
  useSyncScrollOverflowOnResize(getSlotsScroller, decoratedItems.length)

  const handleSlotsScroll = useCallback((event: UIEvent<HTMLDivElement>) => {
    syncScrollOverflowAttributes(event.currentTarget)
  }, [])

  const resolvedAriaLabel =
    ariaLabelProp ??
    (ariaLabelledByProp === undefined ? config.labels.slots : undefined)

  const renderedChildren: ReactNode =
    typeof children === "function"
      ? decoratedItems.map((item) => (
          <Fragment key={item.entry.value}>
            {children(toSlotDescriptor(item))}
          </Fragment>
        ))
      : children !== undefined
        ? children
        : decoratedItems.map((item) => (
            <GeneratedTimeSlotButton
              key={item.entry.value}
              id={resolveSlotId(item.entry.value)}
              slotPrefix={slotPrefix}
              bound={config.bound}
              ariaPressed={item.ariaPressed}
              srOnlySuffix={item.decoration?.srOnlySuffix}
              surface={config.surface}
              disabledBehavior={disabledBehavior}
              store={store}
              onPick={handleGeneratedPick}
              onFocusSlot={store.setActiveId}
              {...getCommonDecoratedProps(item)}
            />
          ))

  const slotsGrid = (
    <TimePickerSlotsContext value={slotsContextValue}>
      <div
        ref={mergedRef}
        role="group"
        data-slot={`${slotPrefix}-slots`}
        data-surface={config.surface}
        data-bound={config.bound}
        data-container={container}
        data-readonly={config.readOnly ? "" : undefined}
        data-disabled={config.disabled ? "" : undefined}
        aria-label={resolvedAriaLabel}
        aria-labelledby={ariaLabelledByProp}
        onScroll={!isAdapted ? handleSlotsScroll : undefined}
        onKeyDown={handleKeyDown}
        className={cn(
          "grid grid-cols-1 gap-1.5 px-3 py-2 tabular-nums",
          !isAdapted &&
            container === "overlay" && [
              "max-h-60 overflow-y-auto overscroll-contain px-3 [--time-picker-fade-size:1.75rem]",
              OVERFLOW_FADE_MASK_CLASS,
            ],
          className,
        )}
        {...props}
      >
        {renderedChildren}
      </div>
    </TimePickerSlotsContext>
  )

  if (isAdapted) {
    const ScrollBody = config.scrollBodyAdapter
    return (
      <ScrollBody
        onScroll={handleSlotsScroll}
        className={cn(
          "[--time-picker-fade-size:2rem]",
          OVERFLOW_FADE_MASK_CLASS,
        )}
      >
        {slotsGrid}
      </ScrollBody>
    )
  }

  return slotsGrid
}
