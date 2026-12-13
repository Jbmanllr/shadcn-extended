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
} from "@/components/ui/shadcn-extended/picker-shell"
import {
  isEditableEventTarget,
  preventPendingInputBlurOnViewMouseDown,
  shouldIgnorePickerKeyEvent,
  timeViewOptionRef,
  useTimePickerActions,
  useTimePickerConfig,
  useTimePickerContainer,
  useTimePickerDisplay,
} from "@/components/ui/shadcn-extended/time-picker-base-core"
import { isRtlElement } from "@/lib/dom-utils"
import {
  createActiveOptionStore,
  createPlainFocusStrategy,
  ensureValidActiveOption,
  getRovingItems,
  handleRovingKeyDown,
  scheduleCenteredScrollBatch,
  syncScrollOverflowAttributes,
  type ActiveOptionStore,
} from "@/lib/picker-roving-navigation"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"
import { normalizeSurfaceKind, warnDevOnce } from "@/lib/runtime-primitives"
import {
  SECONDS_PER_DAY,
  formatTimeValue,
  parseTimeValue,
  timePartsToSeconds,
  type TimeParts,
} from "@shadcn-extended/time/format"
import {
  enumerateGridTimes,
  isTimeEnabled,
  nearestEnabledTime,
  type TimeGrid,
} from "@shadcn-extended/time/grid"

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

export function syncScrollOverflowBatched(scroller: HTMLElement): () => void {
  return scheduleCenteredScrollBatch(scroller, { syncOverflow: true })
}

function handleSlotsOverflowScroll(event: UIEvent<HTMLDivElement>) {
  syncScrollOverflowAttributes(event.currentTarget)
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

export function useInlinePanelRootId(container: string): string | undefined {
  return usePickerRootIdOwner("panel-option", undefined, container === "inline")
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

/** Descriptor passed to custom `Slots` and `List` **Time View** render callbacks. */
export interface TimeSlotDescriptor {
  /** Canonical 24-hour **Wall Time** (`"HH:mm"` or `"HH:mm:ss"`). */
  readonly value: string
  /** Decomposed 24-hour `TimeParts`. */
  readonly parts: TimeParts
  /** Display-formatted label respecting **Hour Cycle** and `locale`. */
  readonly label: string
  /** Whether the **Time Slot** is disabled by bounds or `isTimeDisabled`. */
  readonly disabled: boolean
  /** Whether the **Time Slot** matches the active selection. */
  readonly selected: boolean
  /** Whether the **Time Slot** falls in the post-midnight segment of an **Overnight Window**. */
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

/** Policy governing disabled **Time Slots** (`"disable"`, `"focusable"`, or `"hide"`). */
export type TimeSlotDisabledBehavior = "disable" | "focusable" | "hide"
/** Policy governing disabled entries in a `List` **Time View** (`"disable"` or `"hide"`). */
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
  readonly panelRootTargetValue: string | null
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
  className = "text-xs opacity-80",
}: {
  readonly isNextDay: boolean
  readonly nextDayLabel: string | undefined
  readonly nextDayAnnouncement: string | undefined
  readonly className?: string | undefined
}) {
  if (!isNextDay || nextDayLabel === undefined) {
    return null
  }
  return (
    <>
      {" "}
      <span className={className} aria-hidden="true">
        {nextDayLabel}
      </span>
      {nextDayAnnouncement !== undefined ? (
        <span className="sr-only"> {nextDayAnnouncement}</span>
      ) : null}
    </>
  )
}

type TimeSlotButtonViewProps = Omit<
  ComponentProps<typeof Button>,
  "value" | "className" | "disabled"
> &
  Omit<CommonDecoratedItemProps, "label"> & {
    readonly slotPrefix: string
    readonly surface: string
    readonly bound: "from" | "to" | undefined
    readonly isActive: boolean
    readonly isFocusableDisabled: boolean
    readonly ariaPressed: boolean
    readonly srOnlySuffix?: string | undefined
    readonly showBadges?: boolean | undefined
    readonly className?: string | undefined
  }

function TimeSlotButtonView({
  slotPrefix,
  value,
  surface,
  bound,
  selected,
  isActive,
  disabled,
  isFocusableDisabled,
  isNonexistent,
  isRangeStart,
  isRangeMiddle,
  isRangeEnd,
  isNextDay,
  ariaPressed,
  nextDayLabel,
  nextDayAnnouncement,
  srOnlySuffix,
  showBadges = true,
  variant,
  size = "lg",
  className,
  children,
  ...props
}: TimeSlotButtonViewProps) {
  const defaultVariant =
    selected || isRangeStart || isRangeEnd
      ? "default"
      : isRangeMiddle
        ? "secondary"
        : "outline"

  return (
    <Button
      variant={variant ?? defaultVariant}
      size={size}
      disabled={disabled && !isFocusableDisabled}
      aria-disabled={isFocusableDisabled || isNonexistent ? true : undefined}
      aria-pressed={ariaPressed}
      data-slot={`${slotPrefix}-slot`}
      data-slot-value={value}
      data-adaptive-focus={`${slotPrefix}-slot-${bound ?? "time"}-${value}`}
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
      data-selection-commit-discard-input={disabled ? undefined : "pointer"}
      className={cn(
        "min-h-(--picker-target) tabular-nums aria-disabled:cursor-not-allowed aria-disabled:opacity-50 any-pointer-coarse:min-h-11 data-[surface=drawer]:min-h-11 data-[surface=sheet]:min-h-11",
        isRangeMiddle &&
          "border-primary/25 bg-primary/15 text-foreground hover:bg-primary/20",
        className,
      )}
      {...props}
    >
      {children}
      {showBadges ? (
        <>
          {isNextDay && nextDayLabel !== undefined ? (
            <SlotNextDayBadge
              isNextDay={isNextDay}
              nextDayLabel={nextDayLabel}
              nextDayAnnouncement={nextDayAnnouncement}
            />
          ) : null}
          {srOnlySuffix !== undefined ? (
            <span className="sr-only"> ({srOnlySuffix})</span>
          ) : null}
        </>
      ) : null}
    </Button>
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
  readonly hasRegisteredPendingInputs: (() => boolean) | undefined
  readonly onPick: (value: string, id: string) => void
  readonly onFocusSlot: (id: string) => void
}

const GeneratedTimeSlotButton = memo(function GeneratedTimeSlotButton({
  id,
  label,
  disabledBehavior,
  store,
  hasRegisteredPendingInputs,
  onPick,
  onFocusSlot,
  ...slotProps
}: GeneratedTimeSlotButtonProps) {
  const { value, disabled } = slotProps
  const isActive = useIsActiveOption(store, id)
  const isFocusableDisabled = disabled && disabledBehavior === "focusable"

  return (
    <TimeSlotButtonView
      {...slotProps}
      ref={timeViewOptionRef}
      id={id}
      type="button"
      isActive={isActive}
      isFocusableDisabled={isFocusableDisabled}
      tabIndex={isActive && (!disabled || isFocusableDisabled) ? 0 : -1}
      onMouseDown={(event) => {
        preventPendingInputBlurOnViewMouseDown(
          event,
          disabled,
          hasRegisteredPendingInputs,
        )
      }}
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
        if (
          event.currentTarget.isConnected &&
          typeof document !== "undefined" &&
          isEditableEventTarget(document.activeElement)
        ) {
          event.currentTarget.focus({ preventScroll: true })
        }
      }}
    >
      {label}
    </TimeSlotButtonView>
  )
})

type SlotButtonClickEvent = Parameters<
  NonNullable<ComponentProps<typeof Button>["onClick"]>
>[0]
type SlotButtonMouseDownEvent = Parameters<
  NonNullable<ComponentProps<typeof Button>["onMouseDown"]>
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

/** Props for a single **Time Slot** button inside a `Slots` **Time View**. */
export interface TimePickerSlotBaseProps extends Omit<
  ComponentProps<typeof Button>,
  "value" | "className"
> {
  /** Canonical 24-hour **Wall Time** represented by this **Time Slot**. */
  readonly value: string
  readonly className?: string | undefined
}

export function TimePickerSlotBase({
  id: idProp,
  ref,
  value,
  variant,
  size = "lg",
  disabled: disabledProp,
  focusableWhenDisabled: focusableWhenDisabledProp,
  tabIndex: tabIndexProp,
  onClick,
  onMouseDown,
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
  const mergedRef = useMergedRefs(timeViewOptionRef, ref)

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

  const baseDisabled =
    Boolean(disabledProp) || config.disabled || isGridDisabled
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
    isDisabled &&
    (focusableWhenDisabledProp ?? disabledBehavior === "focusable")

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
    slotsCtx.panelRootTargetValue !== null &&
    canonicalKey === slotsCtx.panelRootTargetValue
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

  const handleMouseDown = (event: SlotButtonMouseDownEvent) => {
    onMouseDown?.(event)
    preventPendingInputBlurOnViewMouseDown(
      event,
      isDisabled,
      actions.hasRegisteredPendingInputs,
    )
  }

  const handleClick = (event: SlotButtonClickEvent) => {
    if (isDisabled || isGridDisabled) {
      event.preventDefault()
      return
    }
    onClick?.(event)
    if (
      event.defaultPrevented ||
      config.disabled ||
      config.readOnly ||
      isGridDisabled ||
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
    if (
      event.currentTarget.isConnected &&
      typeof document !== "undefined" &&
      isEditableEventTarget(document.activeElement)
    ) {
      event.currentTarget.focus({ preventScroll: true })
    }
  }

  return (
    <TimeSlotButtonView
      ref={mergedRef}
      id={resolvedId}
      variant={variant}
      size={size}
      slotPrefix={slotPrefix}
      value={canonicalKey}
      surface={config.surface}
      bound={config.bound}
      selected={isSelected}
      isActive={isActive}
      disabled={isDisabled}
      isFocusableDisabled={isFocusableDisabled}
      isNonexistent={isNonexistent}
      isRangeStart={isRangeStart}
      isRangeMiddle={isRangeMiddle}
      isRangeEnd={isRangeEnd}
      isNextDay={effectiveNextDay}
      ariaPressed={isAriaPressed}
      nextDayLabel={decoration?.nextDayLabel}
      nextDayAnnouncement={decoration?.nextDayAnnouncement}
      srOnlySuffix={decoration?.srOnlySuffix}
      showBadges={children === undefined}
      tabIndex={resolvedTabIndex}
      onMouseDown={handleMouseDown}
      onFocus={handleFocus}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      onClick={handleClick}
      className={className}
      {...props}
    >
      {defaultLabel}
    </TimeSlotButtonView>
  )
}

function resolveGeneratedSlotTargetValue(
  decoratedItems: readonly DecoratedGeneratedEntry[],
  grid: TimeGrid,
  displayValue: string | null,
  displayParts: TimeParts | null,
  disabledBehavior: TimeSlotDisabledBehavior,
): string | null {
  const candidates = decoratedItems.filter(
    (item) => !item.disabled || disabledBehavior === "focusable",
  )
  if (candidates.length === 0) {
    return null
  }
  const pressed = candidates.find((item) => item.ariaPressed)
  if (pressed !== undefined) {
    return pressed.entry.value
  }
  if (displayValue !== null) {
    const exact = candidates.find((item) => item.entry.value === displayValue)
    if (exact !== undefined) {
      return exact.entry.value
    }
  }
  if (displayParts !== null) {
    const nearestVal = findNearestValueInCandidates(
      grid,
      displayParts,
      candidates.map((item) => item.entry),
    )
    if (nearestVal !== null) {
      return nearestVal
    }
  }
  return candidates[0]?.entry.value ?? null
}

/** Props for the `Slots` grid **Time View**. */
export interface TimePickerSlotsBaseProps extends Omit<
  ComponentProps<"div">,
  "children"
> {
  /** Policy for disabled **Time Slots** (`"disable"`, `"focusable"`, or `"hide"`). Defaults to `"disable"`. */
  readonly disabledBehavior?: TimeSlotDisabledBehavior | undefined
  /** Maximum number of generated **Time Slots** before capping. */
  readonly maxItems?: number | undefined
  readonly decorateEntry?:
    ((entry: TimeSlotDescriptor) => TimeSlotRangeDecoration) | undefined
  readonly onSelectSlot?: ((value: string) => void) | undefined
  /** Optional explicit `<Slot>` children or `(slot) => ReactNode` generator callback. */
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
  const isDefaultGenerated = children === undefined
  const isGeneratedMode = isDefaultGenerated || typeof children === "function"
  const itemSelector = getSlotSelector(slotPrefix, disabledBehavior)
  const [domPanelRootValue, setDomPanelRootValue] = useState<string | null>(
    null,
  )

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

  const generatedTargetValue = useMemo<string | null>(
    () =>
      isDefaultGenerated
        ? resolveGeneratedSlotTargetValue(
            decoratedItems,
            config.grid,
            display.displayValue,
            display.displayParts,
            disabledBehavior,
          )
        : null,
    [
      config.grid,
      decoratedItems,
      disabledBehavior,
      display.displayParts,
      display.displayValue,
      isDefaultGenerated,
    ],
  )

  const panelRootTargetValue = isDefaultGenerated
    ? generatedTargetValue
    : domPanelRootValue
  const targetActiveValue = panelRootTargetValue
  const panelRootId = usePickerRootIdOwner(
    "panel-option",
    undefined,
    container === "inline" && panelRootTargetValue !== null,
  )

  const resolveSlotId = useCallback(
    (slotValue: string): string => {
      if (panelRootId !== undefined && slotValue === panelRootTargetValue) {
        return panelRootId
      }
      return `${baseId}-slot-${slotValue}`
    },
    [baseId, panelRootId, panelRootTargetValue],
  )

  const targetActiveId =
    isDefaultGenerated && generatedTargetValue !== null
      ? resolveSlotId(generatedTargetValue)
      : null

  const [store] = useState<ActiveOptionStore>(() =>
    createActiveOptionStore(targetActiveId),
  )

  useIsomorphicLayoutEffect(() => {
    if (isDefaultGenerated) {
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
      if (domPanelRootValue !== null) {
        setDomPanelRootValue(null)
      }
      return
    }

    const resolveDomActiveItem = (): HTMLElement | undefined => {
      const selectedItem = items.find(
        (item) => item.getAttribute("aria-pressed") === "true",
      )
      if (selectedItem !== undefined) {
        return selectedItem
      }
      if (display.displayValue !== null) {
        const exactItem = items.find(
          (item) =>
            item.getAttribute("data-slot-value") === display.displayValue,
        )
        if (exactItem !== undefined) {
          return exactItem
        }
      }
      if (display.displayParts !== null) {
        const parsedCandidates: {
          readonly value: string
          readonly parts: TimeParts
          readonly item: HTMLElement
        }[] = []
        for (const item of items) {
          const raw = item.getAttribute("data-slot-value")
          const parsed = raw !== null ? parseTimeValue(raw) : null
          if (raw !== null && parsed !== null) {
            parsedCandidates.push({ value: raw, parts: parsed, item })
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
          return nearestItem.item
        }
      }
      const currentId = store.getActiveId()
      if (currentId !== null) {
        const currentItem = items.find((item) => item.id === currentId)
        if (currentItem !== undefined) {
          return currentItem
        }
      }
      return items[0]
    }

    const activeItem = resolveDomActiveItem()
    store.setActiveId(activeItem?.id ?? null)

    if (container === "inline") {
      const generatedPrefix = `${baseId}-slot-`
      const isAssignable = (el: HTMLElement) =>
        el.id.startsWith(generatedPrefix) ||
        (panelRootId !== undefined && el.id === panelRootId)
      const rootCandidate =
        activeItem !== undefined && isAssignable(activeItem)
          ? activeItem
          : items.find(isAssignable)
      const nextDomTarget =
        rootCandidate?.getAttribute("data-slot-value") ?? null
      if (nextDomTarget !== domPanelRootValue) {
        setDomPanelRootValue(nextDomTarget)
      }
    } else if (domPanelRootValue !== null) {
      setDomPanelRootValue(null)
    }
  }, [
    baseId,
    children,
    config.grid,
    container,
    decoratedItems,
    disabledBehavior,
    display.displayParts,
    display.displayValue,
    domPanelRootValue,
    isDefaultGenerated,
    itemSelector,
    panelRootId,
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

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event)
    if (event.defaultPrevented || shouldIgnorePickerKeyEvent(event)) {
      return
    }
    if (event.altKey && event.key === "ArrowUp") {
      event.preventDefault()
      actions.requestClose(event.nativeEvent)
      return
    }
    const groupEl = groupRef.current
    const dir = isRtlElement(groupEl) ? "rtl" : "ltr"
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
  }

  const slotsContextValue = useMemo<TimePickerSlotsContextValue>(
    () => ({
      store,
      containerRef: groupRef,
      baseId,
      slotPrefix,
      disabledBehavior,
      itemSelector,
      panelRootId,
      panelRootTargetValue,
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
      panelRootTargetValue,
      slotPrefix,
      store,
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
    return scheduleCenteredScrollBatch(scroller, {
      getTarget: () =>
        groupEl.querySelector<HTMLElement>('[aria-pressed="true"]') ??
        (targetActiveValue !== null
          ? groupEl.querySelector<HTMLElement>(
              `[data-slot-value="${targetActiveValue}"]`,
            )
          : null),
      onlyIfScrollable: true,
      syncOverflow: true,
    })
  }, [getSlotsScroller, targetActiveValue])

  usePickerContainerActivation(scrollSelectedSlotIntoView, groupRef, {
    getElement: getSlotsScroller,
    onResize: syncScrollOverflowBatched,
    contentKey: decoratedItems.length,
  })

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
              hasRegisteredPendingInputs={actions.hasRegisteredPendingInputs}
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
        onScroll={!isAdapted ? handleSlotsOverflowScroll : undefined}
        onKeyDown={handleKeyDown}
        className={cn(
          "grid flex-[var(--picker-grid-flex,0_1_auto)] grid-cols-(--picker-grid,repeat(var(--picker-columns,1),minmax(0,1fr))) content-start gap-(--picker-gap,--spacing(1.5)) px-(--picker-inset,--spacing(3)) py-2 tabular-nums",
          "@min-[0rem]/picker:[--picker-columns:2] @min-[16rem]/picker:[--picker-columns:3] @min-[21.5rem]/picker:[--picker-columns:4]",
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
        onScroll={handleSlotsOverflowScroll}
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
