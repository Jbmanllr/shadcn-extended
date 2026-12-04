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
import { CheckIcon } from "lucide-react"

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
  DEFAULT_OPTION_SELECTOR,
  computeCenterScrollTop,
  createActiveOptionStore,
  createCenteredOffsetTopFocusStrategy,
  createPlainFocusStrategy,
  createTypeaheadMatcher,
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

const OVERFLOW_FADE_MASK_CLASS =
  "[--tp-top-fade:0px] [--tp-bottom-fade:0px] data-[overflow-start]:[--tp-top-fade:var(--time-picker-fade-size)] data-[overflow-end]:[--tp-bottom-fade:var(--time-picker-fade-size)] data-[overflow-start]:[mask-image:linear-gradient(to_bottom,transparent_0px,black_var(--tp-top-fade),black_calc(100%-var(--tp-bottom-fade)),transparent_100%)] data-[overflow-end]:[mask-image:linear-gradient(to_bottom,transparent_0px,black_var(--tp-top-fade),black_calc(100%-var(--tp-bottom-fade)),transparent_100%)]"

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
const CENTERED_LIST_FOCUS = createCenteredOffsetTopFocusStrategy<HTMLElement>({
  behavior: "auto",
  syncOverflow: true,
})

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

function decorateGeneratedEntries(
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
  if (maxItems === undefined) {
    return DEFAULT_TIME_VIEW_MAX_ITEMS
  }
  if (maxItems === Number.POSITIVE_INFINITY) {
    return Number.POSITIVE_INFINITY
  }
  if (!Number.isFinite(maxItems)) {
    return DEFAULT_TIME_VIEW_MAX_ITEMS
  }
  return Math.max(0, Math.floor(maxItems))
}

function useGeneratedTimeEntries(options: {
  readonly enabled: boolean
  readonly grid: TimeGrid
  readonly format: (parts: TimeParts) => string
  readonly isTimeNonexistent?: ((parts: TimeParts) => boolean) | undefined
  readonly includeDisabled: boolean
  readonly maxItems: number | undefined
  readonly componentName: string
  readonly viewName: "slots" | "list"
}): GeneratedTimeEntries {
  const {
    enabled,
    grid,
    format,
    isTimeNonexistent,
    includeDisabled,
    maxItems,
    componentName,
    viewName,
  } = options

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

function findNearestValueInCandidates(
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

function SlotNextDayBadge({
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

interface GeneratedTimeSlotButtonProps {
  readonly id: string
  readonly slotPrefix: string
  readonly bound: "from" | "to" | undefined
  readonly item: DecoratedGeneratedEntry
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
  item,
  surface,
  disabledBehavior,
  store,
  onPick,
  onFocusSlot,
}: GeneratedTimeSlotButtonProps) {
  const { entry, decoration, disabled, selected, ariaPressed, isNextDay } = item
  const { value, label, isNonexistent } = entry
  const activeId = useSyncExternalStore(
    store.subscribe,
    store.getActiveId,
    store.getActiveId,
  )
  const isActive = activeId === id
  const isFocusableDisabled = disabled && disabledBehavior === "focusable"
  const isNativeDisabled = disabled && !isFocusableDisabled
  const canTab = isActive && (!disabled || isFocusableDisabled)
  const isRangeStart = decoration?.isRangeStart === true
  const isRangeMiddle = decoration?.isRangeMiddle === true
  const isRangeEnd = decoration?.isRangeEnd === true
  const variant =
    selected || isRangeStart || isRangeEnd
      ? "default"
      : isRangeMiddle
        ? "secondary"
        : "outline"

  return (
    <Button
      id={id}
      type="button"
      variant={variant}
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
        if (!disabled || isFocusableDisabled) {
          onFocusSlot(id)
        }
      }}
      onKeyDown={(event) => {
        if (
          isFocusableDisabled &&
          (event.key === "Enter" || event.key === " ")
        ) {
          event.preventDefault()
        }
      }}
      onKeyUp={(event) => {
        if (isFocusableDisabled && event.key === " ") {
          event.preventDefault()
        }
      }}
      onClick={(event) => {
        if (disabled) {
          event.preventDefault()
          return
        }
        onPick(value, id)
      }}
      className="min-h-9 tabular-nums aria-disabled:cursor-not-allowed aria-disabled:opacity-50 any-pointer-coarse:min-h-11 data-[surface=drawer]:min-h-11 data-[surface=sheet]:min-h-11"
    >
      {label}
      <SlotNextDayBadge
        isNextDay={isNextDay}
        nextDayLabel={decoration?.nextDayLabel}
        nextDayAnnouncement={decoration?.nextDayAnnouncement}
      />
      {decoration?.srOnlySuffix !== undefined ? (
        <span className="sr-only"> ({decoration.srOnlySuffix})</span>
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
  const activeId = useSyncExternalStore(
    store?.subscribe ?? (() => () => {}),
    store?.getActiveId ?? (() => null),
    store?.getActiveId ?? (() => null),
  )
  const isActive = store !== undefined && activeId === resolvedId

  useEffect(() => {
    if (store === undefined || slotsCtx === null) {
      return
    }
    if (isDisabled && !isFocusableDisabled) {
      ensureValidActiveOption(
        store,
        slotsCtx.containerRef.current,
        resolvedId,
        {
          itemSelector: slotsCtx.itemSelector,
          disabledBehavior: "skip",
          reason: "disabled",
        },
      )
    }
  }, [isDisabled, isFocusableDisabled, resolvedId, slotsCtx, store])

  useEffect(() => {
    if (store === undefined || slotsCtx === null) {
      return
    }
    return () => {
      ensureValidActiveOption(
        store,
        slotsCtx.containerRef.current,
        resolvedId,
        {
          itemSelector: slotsCtx.itemSelector,
          disabledBehavior:
            slotsCtx.disabledBehavior === "focusable" ? "focusable" : "skip",
          reason: "unmount",
        },
      )
    }
  }, [resolvedId, slotsCtx, store])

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
    if (isFocusableDisabled && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault()
    }
  }

  const handleKeyUp = (event: SlotButtonKeyUpEvent) => {
    onKeyUp?.(event)
    if (isFocusableDisabled && event.key === " ") {
      event.preventDefault()
    }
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

  const claimedRootId = usePickerRootIdOwner(
    "panel-option",
    container === "inline" ? undefined : "",
  )
  const panelRootId =
    container === "inline" &&
    claimedRootId !== undefined &&
    claimedRootId.length > 0
      ? claimedRootId
      : undefined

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

  const handleGeneratedPick = useCallback(
    (slotValue: string, slotId: string) => {
      if (config.disabled || config.readOnly) {
        return
      }
      store.setActiveId(slotId)
      if (onSelectSlot !== undefined) {
        onSelectSlot(slotValue)
      } else {
        actions.select(slotValue, { close: config.closeOnSelect })
      }
    },
    [
      actions,
      config.closeOnSelect,
      config.disabled,
      config.readOnly,
      onSelectSlot,
      store,
    ],
  )

  const handleGeneratedFocus = useCallback(
    (slotId: string) => {
      store.setActiveId(slotId)
    },
    [store],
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

  const resolvedAriaLabel =
    ariaLabelProp ??
    (ariaLabelledByProp === undefined ? config.labels.slots : undefined)

  const renderedChildren: ReactNode =
    typeof children === "function"
      ? decoratedItems.map(({ entry, disabled, selected, isNextDay }) => {
          const descriptor: TimeSlotDescriptor = {
            value: entry.value,
            parts: entry.parts,
            label: entry.label,
            disabled,
            selected,
            isNextDay,
          }
          return <Fragment key={entry.value}>{children(descriptor)}</Fragment>
        })
      : children !== undefined
        ? children
        : decoratedItems.map((item) => (
            <GeneratedTimeSlotButton
              key={item.entry.value}
              id={resolveSlotId(item.entry.value)}
              slotPrefix={slotPrefix}
              bound={config.bound}
              item={item}
              surface={config.surface}
              disabledBehavior={disabledBehavior}
              store={store}
              onPick={handleGeneratedPick}
              onFocusSlot={handleGeneratedFocus}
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
        onKeyDown={handleKeyDown}
        className={cn(
          "grid grid-cols-1 gap-1.5 px-3 py-2 tabular-nums",
          !isAdapted &&
            container === "overlay" &&
            "max-h-60 overflow-y-auto overscroll-contain px-3",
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
    return <ScrollBody>{slotsGrid}</ScrollBody>
  }

  return slotsGrid
}

// ---------------------------------------------------------------------------
// List View (`TimePickerListBase`)
// ---------------------------------------------------------------------------

interface TimeListOptionProps {
  readonly id: string
  readonly slotPrefix: string
  readonly bound: "from" | "to" | undefined
  readonly item: DecoratedGeneratedEntry
  readonly customContent: ReactNode | undefined
  readonly store: ActiveOptionStore
  readonly onPick: (value: string, id: string) => void
  readonly onFocusOption: (id: string) => void
}

const TimeListOption = memo(function TimeListOption({
  id,
  slotPrefix,
  bound,
  item,
  customContent,
  store,
  onPick,
  onFocusOption,
}: TimeListOptionProps) {
  const { entry, decoration, disabled, selected, isNextDay } = item
  const { value, label, isNonexistent } = entry
  const activeId = useSyncExternalStore(
    store.subscribe,
    store.getActiveId,
    store.getActiveId,
  )
  const isActive = activeId === id

  return (
    <div
      id={id}
      role="option"
      data-slot={`${slotPrefix}-list-item`}
      data-list-value={value}
      data-select-label={label}
      data-bound={bound}
      aria-selected={selected}
      aria-disabled={disabled || undefined}
      data-selected={selected ? "" : undefined}
      data-highlighted={isActive ? "" : undefined}
      data-disabled={disabled ? "" : undefined}
      data-dst-nonexistent={isNonexistent ? "" : undefined}
      data-range-start={decoration?.isRangeStart ? "" : undefined}
      data-range-middle={decoration?.isRangeMiddle ? "" : undefined}
      data-range-end={decoration?.isRangeEnd ? "" : undefined}
      data-next-day={isNextDay ? "" : undefined}
      tabIndex={isActive && !disabled ? 0 : -1}
      onFocus={() => {
        if (!disabled) {
          onFocusOption(id)
        }
      }}
      onClick={
        disabled
          ? undefined
          : () => {
              onFocusOption(id)
              onPick(value, id)
            }
      }
      className="relative flex min-h-[var(--time-picker-list-row-height,var(--_tp-row-h))] w-full shrink-0 cursor-default items-center gap-2 rounded-md py-0 pr-9 pl-3 text-sm whitespace-nowrap tabular-nums outline-none select-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-popover aria-disabled:pointer-events-none aria-disabled:opacity-40 aria-selected:bg-accent aria-selected:font-medium aria-selected:text-accent-foreground"
    >
      {customContent !== undefined ? (
        <span className="flex min-w-0 flex-1 items-center gap-2 whitespace-nowrap [&>*:not(:first-child)]:min-w-0 [&>*:not(:first-child)]:truncate">
          {customContent}
        </span>
      ) : (
        <span className="flex min-w-0 flex-1 items-center gap-1.5 whitespace-nowrap">
          <span className="shrink-0">{label}</span>
          {decoration?.secondaryLabel !== undefined ? (
            <span className="min-w-0 truncate text-muted-foreground">
              {decoration.secondaryLabel}
            </span>
          ) : null}
          <SlotNextDayBadge
            isNextDay={isNextDay}
            nextDayLabel={decoration?.nextDayLabel}
            nextDayAnnouncement={decoration?.nextDayAnnouncement}
          />
        </span>
      )}
      {selected ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-3 flex size-4 items-center justify-center"
        >
          <CheckIcon aria-hidden="true" className="size-4" />
        </span>
      ) : null}
    </div>
  )
})

export interface TimePickerListBaseProps extends Omit<
  ComponentProps<"div">,
  "children"
> {
  readonly disabledBehavior?: TimeListDisabledBehavior | undefined
  readonly maxItems?: number | undefined
  readonly decorateEntry?:
    ((entry: TimeSlotDescriptor) => TimeSlotRangeDecoration) | undefined
  readonly onSelectOption?: ((value: string) => void) | undefined
  readonly children?: ((slot: TimeSlotDescriptor) => ReactNode) | undefined
}

export function TimePickerListBase({
  disabledBehavior = "disable",
  maxItems,
  decorateEntry,
  onSelectOption,
  "aria-label": ariaLabelProp,
  "aria-labelledby": ariaLabelledByProp,
  onScroll,
  onKeyDown,
  className,
  children,
  ref,
  ...props
}: TimePickerListBaseProps) {
  const config = useTimePickerConfig()
  const actions = useTimePickerActions()
  const display = useTimePickerDisplay()
  const container = useTimePickerContainer()

  const baseId = useId()
  const listRef = useRef<HTMLDivElement | null>(null)
  const mergedRef = useMergedRefs(listRef, ref)
  const isAdapted = normalizeSurfaceKind(config.surface) !== "native"
  const slotPrefix = config.dataSlotPrefix ?? "time-picker"

  const claimedRootId = usePickerRootIdOwner(
    "panel-option",
    container === "inline" ? undefined : "",
  )
  const panelRootId =
    container === "inline" &&
    claimedRootId !== undefined &&
    claimedRootId.length > 0
      ? claimedRootId
      : undefined

  const { items } = useGeneratedTimeEntries({
    enabled: true,
    grid: config.grid,
    format: config.format,
    isTimeNonexistent: config.isTimeNonexistent,
    includeDisabled: disabledBehavior !== "hide",
    maxItems,
    componentName: config.componentName,
    viewName: "list",
  })

  const decoratedListItems = useMemo(
    () =>
      decorateGeneratedEntries(
        items,
        config.disabled,
        display.displayValue,
        decorateEntry,
      ),
    [config.disabled, decorateEntry, display.displayValue, items],
  )

  const enabledItems = useMemo(
    () =>
      decoratedListItems
        .filter((item) => !item.disabled)
        .map((item) => item.entry),
    [decoratedListItems],
  )
  const hasEnabledOptions = enabledItems.length > 0

  const targetActiveValue = useMemo<string | null>(() => {
    if (!hasEnabledOptions) {
      return null
    }
    if (
      display.displayValue !== null &&
      enabledItems.some((item) => item.value === display.displayValue)
    ) {
      return display.displayValue
    }
    if (display.displayParts !== null) {
      return findNearestValueInCandidates(
        config.grid,
        display.displayParts,
        enabledItems,
      )
    }
    return enabledItems[0]?.value ?? null
  }, [
    config.grid,
    display.displayParts,
    display.displayValue,
    enabledItems,
    hasEnabledOptions,
  ])

  const resolveOptionId = useCallback(
    (optionValue: string): string => {
      if (panelRootId !== undefined && optionValue === targetActiveValue) {
        return panelRootId
      }
      return `${baseId}-opt-${optionValue}`
    },
    [baseId, panelRootId, targetActiveValue],
  )

  const targetActiveId =
    targetActiveValue !== null ? resolveOptionId(targetActiveValue) : null

  const [store] = useState<ActiveOptionStore>(() =>
    createActiveOptionStore(targetActiveId),
  )

  const typeahead = useMemo(
    () =>
      createTypeaheadMatcher({
        mode: "text",
        locale: config.localeCode,
        timeoutMs: 500,
      }),
    [config.localeCode],
  )

  useIsomorphicLayoutEffect(() => {
    store.setActiveId(targetActiveId)
  }, [store, targetActiveId])

  const centerTargetOption = useCallback(() => {
    const scroller = listRef.current
    if (scroller === null) {
      return
    }
    const valueToCenter =
      display.displayValue !== null &&
      items.some((item) => item.value === display.displayValue)
        ? display.displayValue
        : targetActiveValue
    if (valueToCenter !== null) {
      const targetEl = scroller.querySelector<HTMLElement>(
        `[data-list-value="${valueToCenter}"]`,
      )
      if (targetEl !== null) {
        const top = computeCenterScrollTop(scroller, targetEl)
        scroller.scrollTo({ top, behavior: "auto" })
      }
    }
    syncScrollOverflowAttributes(scroller)
  }, [display.displayValue, items, targetActiveValue])

  usePickerContainerActivation(centerTargetOption)

  useEffect(() => {
    const scroller = listRef.current
    if (scroller === null) {
      return
    }
    syncScrollOverflowAttributes(scroller)
    if (typeof ResizeObserver === "undefined") {
      return
    }
    const observer = new ResizeObserver(() => {
      syncScrollOverflowAttributes(scroller)
    })
    observer.observe(scroller)
    return () => {
      observer.disconnect()
    }
  }, [items.length])

  const selectOption = useCallback(
    (optionValue: string, optionId: string) => {
      if (config.disabled || config.readOnly) {
        return
      }
      store.setActiveId(optionId)
      if (onSelectOption !== undefined) {
        onSelectOption(optionValue)
      } else {
        actions.select(optionValue, { close: config.closeOnSelect })
      }
    },
    [
      actions,
      config.closeOnSelect,
      config.disabled,
      config.readOnly,
      onSelectOption,
      store,
    ],
  )

  const handleOptionFocus = useCallback(
    (optionId: string) => {
      store.setActiveId(optionId)
    },
    [store],
  )

  const handleScroll = useCallback(
    (event: UIEvent<HTMLDivElement>) => {
      onScroll?.(event)
      syncScrollOverflowAttributes(event.currentTarget)
    },
    [onScroll],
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

      handleRovingKeyDown<HTMLElement>(event, {
        container: listRef.current,
        store,
        mode: "linear",
        itemSelector: DEFAULT_OPTION_SELECTOR,
        loop: false,
        pageStep: 10,
        horizontalKeys: "ignore",
        typeahead,
        fallbackToStoreActiveId: true,
        focusItem: CENTERED_LIST_FOCUS,
        activateOnEnter: true,
        activateOnSpace: true,
        onActivate: (item) => {
          const pickedValue = item.getAttribute("data-list-value")
          if (pickedValue !== null) {
            selectOption(pickedValue, item.id)
          }
        },
      })
    },
    [actions, onKeyDown, selectOption, store, typeahead],
  )

  const resolvedAriaLabel =
    ariaLabelProp ??
    (ariaLabelledByProp === undefined ? config.labels.list : undefined)

  const listNode = (
    <div
      ref={mergedRef}
      role="listbox"
      aria-label={resolvedAriaLabel}
      aria-labelledby={ariaLabelledByProp}
      aria-readonly={config.readOnly ? "true" : undefined}
      data-slot={`${slotPrefix}-list`}
      data-surface={config.surface}
      data-bound={config.bound}
      data-readonly={config.readOnly ? "" : undefined}
      data-disabled={config.disabled ? "" : undefined}
      tabIndex={hasEnabledOptions ? -1 : 0}
      onScroll={handleScroll}
      onKeyDown={handleKeyDown}
      className={cn(
        "relative flex flex-col gap-0.5 overflow-y-auto overscroll-contain px-2 py-1 outline-none",
        isAdapted
          ? "min-h-0 flex-1 [--_tp-row-h:3rem] data-[surface=drawer]:max-h-72"
          : "max-h-60 [--_tp-row-h:2.25rem] any-pointer-coarse:[--_tp-row-h:2.75rem]",
        "[--time-picker-fade-size:calc(var(--time-picker-list-row-height,var(--_tp-row-h))*0.75)]",
        OVERFLOW_FADE_MASK_CLASS,
        className,
      )}
      {...props}
    >
      {decoratedListItems.map((item) => {
        const { entry, disabled, selected, isNextDay } = item
        const customContent =
          children !== undefined
            ? children({
                value: entry.value,
                parts: entry.parts,
                label: entry.label,
                disabled,
                selected,
                isNextDay,
              })
            : undefined
        return (
          <TimeListOption
            key={entry.value}
            id={resolveOptionId(entry.value)}
            slotPrefix={slotPrefix}
            bound={config.bound}
            item={item}
            customContent={customContent}
            store={store}
            onPick={selectOption}
            onFocusOption={handleOptionFocus}
          />
        )
      })}
    </div>
  )

  if (isAdapted) {
    const ScrollBody = config.scrollBodyAdapter
    return (
      <ScrollBody className="flex flex-col overflow-hidden">
        {listNode}
      </ScrollBody>
    )
  }

  return listNode
}
