"use client"

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { createPortal } from "react-dom"
import { Tabs } from "@base-ui/react/tabs"
import { cn } from "cn"
import { format as formatDate } from "date-fns/format"
import { CalendarIcon, CheckIcon, ClockIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { useResponsiveOverlaySurface } from "@/components/ui/responsive-overlay"
import {
  ResponsivePickerFrame,
  ResponsivePickerHeader,
  ResponsivePickerScrollBody,
  useTouchSafeInitialFocus,
} from "@/components/ui/responsive-picker-frame"
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverDescription,
  ResponsivePopoverHeader,
  ResponsivePopoverTitle,
  ResponsivePopoverTrigger,
  type ResponsivePopoverChangeEventDetails,
  type ResponsivePopoverSurface,
} from "@/components/ui/responsive-popover"
import {
  IMMEDIATE_COMMIT_DEFAULTS,
  SelectionCommitApply,
  SelectionCommitCancel,
  SelectionCommitClear,
  SelectionCommitFooter,
  SelectionCommitProvider,
  STAGED_ADAPTED_COMMIT_DEFAULTS,
  useSelectionCommit,
  useSelectionCommitOpenChangeBridge,
  type SelectionCommitInput,
} from "@/components/ui/selection-commit"
import {
  normalizeSurfaceKind,
  type ResponsiveOverlayInput,
} from "@/lib/responsive-engine"

export type ProtoTimeValue = string | null
export type ProtoHourCycle = 12 | 24
export type ProtoSnapMode = "free" | "proximity" | "mandatory"
export type ProtoSwipeIgnoreMode = "y" | "none"
export type ProtoIntrinsicSizeMode =
  "matched" | "matched-padded-bug" | "mismatched" | "none"
export type ProtoBlurStrategy = "contract" | "naive-blur-only"
export type ProtoViewKind =
  | "columns"
  | "slots-1d"
  | "slots-2d"
  | "list"
  | "input-header"
  | "input-body"
  | "input-external"
export type ProtoDateTimeLayout =
  | "tabs-columns"
  | "tabs-slots"
  | "tabs-list"
  | "stacked-columns"
  | "stacked-input-presets"

export interface ProtoTimeParts {
  readonly hour: number
  readonly minute: number
}

const TYPEAHEAD_COLLATOR = new Intl.Collator(undefined, {
  usage: "search",
  sensitivity: "base",
})
const OVERFLOW_FADE_MASK_CLASS =
  "[--tp-top-fade:0px] [--tp-bottom-fade:0px] data-[overflow-start]:[--tp-top-fade:var(--time-picker-fade-size)] data-[overflow-end]:[--tp-bottom-fade:var(--time-picker-fade-size)] data-[overflow-start]:[mask-image:linear-gradient(to_bottom,transparent_0px,black_var(--tp-top-fade),black_calc(100%-var(--tp-bottom-fade)),transparent_100%)] data-[overflow-end]:[mask-image:linear-gradient(to_bottom,transparent_0px,black_var(--tp-top-fade),black_calc(100%-var(--tp-bottom-fade)),transparent_100%)]"
const DEFAULT_PRESETS = ["09:00", "12:00", "14:30", "18:00"].map((v) => ({
  label: v,
  value: v,
}))

function pad2(n: number) {
  return String(n).padStart(2, "0")
}

export function parseProtoTimeValue(
  raw: ProtoTimeValue,
): ProtoTimeParts | null {
  const m = raw ? /^(\d{2}):(\d{2})$/.exec(raw) : null
  if (!m) return null
  const hour = Number(m[1])
  const minute = Number(m[2])
  return hour <= 23 && minute <= 59 ? { hour, minute } : null
}

export function formatProtoTimeValue(p: ProtoTimeParts) {
  return `${pad2(p.hour)}:${pad2(p.minute)}`
}

export function formatProtoDisplayTime(
  value: ProtoTimeValue,
  hourCycle: ProtoHourCycle,
): string {
  const parts = parseProtoTimeValue(value)
  if (!parts) return ""
  if (hourCycle === 24) return formatProtoTimeValue(parts)
  const h12 = parts.hour % 12 || 12
  return `${pad2(h12)}:${pad2(parts.minute)} ${parts.hour >= 12 ? "PM" : "AM"}`
}

export function parseProtoTimeInput(
  raw: string,
  hourCycle: ProtoHourCycle,
): ProtoTimeValue {
  const normalized = raw
    .normalize("NFKC")
    .replace(/[\u00A0\u202F]/g, " ")
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0))
    .trim()
    .toLowerCase()
  if (!normalized) return null

  const pm = /^(am|pm)\s+(.+)$|^(.+?)\s*(am|pm)$/.exec(normalized)
  const period = pm ? ((pm[1] ?? pm[4]) as "am" | "pm") : null
  const body = pm ? (pm[2] ?? pm[3]).trim() : normalized

  const sep = /^(\d{1,2})[:.h](\d{1,2})$/.exec(body)
  let hour: number
  let minute: number
  if (sep) {
    hour = Number(sep[1])
    minute = Number(sep[2])
  } else if (/^\d{1,4}$/.test(body)) {
    const split = body.length <= 2 ? body.length : body.length === 3 ? 1 : 2
    hour = Number(body.slice(0, split))
    minute = split === body.length ? 0 : Number(body.slice(split))
  } else {
    return null
  }

  if (minute < 0 || minute > 59) return null
  if (period !== null) {
    if (hour < 1 || hour > 12) return null
    hour =
      period === "am" ? (hour === 12 ? 0 : hour) : hour === 12 ? 12 : hour + 12
  } else if (hour < 0 || hour > 23 || (hourCycle === 12 && hour > 23)) {
    return null
  }
  return formatProtoTimeValue({ hour, minute })
}

export function generateProtoTimeSlots(stepMinutes: number): readonly string[] {
  const step = Math.max(1, Math.min(60, Math.floor(stepMinutes)))
  return Array.from({ length: Math.ceil((24 * 60) / step) }, (_, i) => {
    const t = i * step
    return formatProtoTimeValue({ hour: Math.floor(t / 60), minute: t % 60 })
  })
}

const DEFAULT_SLOTS = generateProtoTimeSlots(30).slice(18, 30)

// DOM & Roving Navigation Helpers

interface ActiveIdStore {
  readonly get: () => string | null
  readonly set: (next: string | null) => void
  readonly subscribe: (listener: () => void) => () => void
}

function createActiveIdStore(initial: string | null = null): ActiveIdStore {
  let activeId = initial
  const listeners = new Set<() => void>()
  return {
    get: () => activeId,
    set: (next) => {
      if (Object.is(activeId, next)) return
      activeId = next
      for (const l of listeners) l()
    },
    subscribe: (l) => (listeners.add(l), () => void listeners.delete(l)),
  }
}

function useCommitCountAttr(ref: RefObject<HTMLElement | null>) {
  const countRef = useRef(0)
  useLayoutEffect(() => {
    countRef.current += 1
    ref.current?.setAttribute("data-render-count", String(countRef.current))
  })
}

function useOverflowSync(
  listRef: RefObject<HTMLDivElement | null>,
  selectedSelector: string | null,
  initialFocusRef?: RefObject<HTMLElement | null>,
) {
  useLayoutEffect(() => {
    const scroller = listRef.current
    if (scroller === null) return
    if (initialFocusRef) {
      initialFocusRef.current =
        scroller.querySelector<HTMLElement>('[role="option"][tabindex="0"]') ??
        scroller
    }
    if (selectedSelector !== null) {
      const el = scroller.querySelector<HTMLElement>(selectedSelector)
      if (el !== null) centerOptionInScroller(scroller, el, "auto")
    }
    syncScrollOverflowAttributes(scroller)
    const ro = new ResizeObserver(() => syncScrollOverflowAttributes(scroller))
    ro.observe(scroller)
    return () => ro.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount centering
  }, [])
}

function useTypeaheadRef() {
  const ref = useRef<{ buffer: string; timer: number | null }>({
    buffer: "",
    timer: null,
  })
  useEffect(() => {
    const state = ref.current
    return () => {
      if (state.timer !== null) window.clearTimeout(state.timer)
    }
  }, [])
  return ref
}

function isEditableTarget(target: EventTarget | null): boolean {
  let node: Element | null =
    target instanceof Element
      ? target
      : target instanceof Node
        ? target.parentElement
        : null
  while (node !== null) {
    if (
      node.tagName === "INPUT" ||
      node.tagName === "TEXTAREA" ||
      node.tagName === "SELECT" ||
      (node instanceof HTMLElement && node.isContentEditable) ||
      ["", "true", "plaintext-only"].includes(
        node.getAttribute("contenteditable") ?? "false",
      )
    ) {
      return true
    }
    node = node.parentElement
  }
  return false
}

function shouldIgnoreKeyEvent(event: KeyboardEvent<HTMLElement>): boolean {
  const t = event.target
  return (
    !(t instanceof Node) ||
    !event.currentTarget.contains(t) ||
    isEditableTarget(t)
  )
}

function syncScrollOverflowAttributes(scroller: HTMLElement | null): void {
  if (!scroller) return
  const max = scroller.scrollHeight - scroller.clientHeight
  scroller.toggleAttribute(
    "data-overflow-start",
    max > 1 && scroller.scrollTop > 1,
  )
  scroller.toggleAttribute(
    "data-overflow-end",
    max > 1 && scroller.scrollTop < max - 1,
  )
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  )
}

export function computeCenterScrollTop(
  scroller: HTMLElement,
  option: HTMLElement,
): number {
  const raw =
    option.offsetTop - scroller.clientHeight / 2 + option.offsetHeight / 2
  const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight)
  return Math.max(0, Math.min(maxScroll, raw))
}

function centerOptionInScroller(
  scroller: HTMLElement | null,
  option: HTMLElement | null,
  behaviorPreference: "smooth" | "auto",
): number {
  if (scroller === null || option === null) return 0
  const targetTop = computeCenterScrollTop(scroller, option)
  const behavior: ScrollBehavior = prefersReducedMotion()
    ? "auto"
    : behaviorPreference
  scroller.scrollTo({ top: targetTop, behavior })
  return targetTop
}

function resolveLinearNavIndex(
  key: string,
  index: number,
  length: number,
  pageStep: number,
): number | null {
  const deltas: Record<string, number> = {
    ArrowDown: Math.min(length - 1, index + 1),
    ArrowUp: Math.max(0, index - 1),
    Home: 0,
    End: length - 1,
    PageDown: Math.min(length - 1, index + pageStep),
    PageUp: Math.max(0, index - pageStep),
  }
  return Object.hasOwn(deltas, key) ? deltas[key] : null
}

function startsWithCollator(label: string, query: string): boolean {
  const q = query.normalize("NFC")
  if (q.length === 0) return true
  const l = label.normalize("NFC")
  return (
    l.length >= q.length &&
    TYPEAHEAD_COLLATOR.compare(l.slice(0, q.length), q) === 0
  )
}

export function computeNext2DSlotIndex(
  rects: readonly {
    readonly top: number
    readonly left: number
    readonly width: number
    readonly height: number
  }[],
  currentIndex: number,
  key: string,
): number {
  const count = rects.length
  if (count === 0 || currentIndex < 0 || currentIndex >= count) return -1
  if (key === "Home") return 0
  if (key === "End") return count - 1
  if (key === "ArrowRight") return Math.min(count - 1, currentIndex + 1)
  if (key === "ArrowLeft") return Math.max(0, currentIndex - 1)
  if (key !== "ArrowDown" && key !== "ArrowUp") return currentIndex

  const current = rects[currentIndex]
  const currentCenterX = current.left + current.width / 2
  const rowTolerance = Math.max(4, current.height * 0.4)
  const rows: number[][] = []
  for (let i = 0; i < count; i += 1) {
    const lastRow = rows.at(-1)
    if (
      lastRow !== undefined &&
      Math.abs(rects[lastRow[0]].top - rects[i].top) <= rowTolerance
    ) {
      lastRow.push(i)
    } else {
      rows.push([i])
    }
  }
  const rowIdx = rows.findIndex((row) => row.includes(currentIndex))
  if (rowIdx === -1) return currentIndex
  const nextRowIdx =
    key === "ArrowDown"
      ? Math.min(rows.length - 1, rowIdx + 1)
      : Math.max(0, rowIdx - 1)
  if (nextRowIdx === rowIdx) return currentIndex

  let bestIndex = rows[nextRowIdx][0]
  let bestDx = Number.POSITIVE_INFINITY
  for (const idx of rows[nextRowIdx]) {
    const dx = Math.abs(rects[idx].left + rects[idx].width / 2 - currentCenterX)
    if (dx < bestDx) {
      bestDx = dx
      bestIndex = idx
    }
  }
  return bestIndex
}

// View 1: ProtoTimeColumns

interface ColumnOptionItem {
  readonly key: string
  readonly label: string
  readonly numericValue: number
  readonly disabled: boolean
}

const PERIOD_ITEMS: readonly ColumnOptionItem[] = [
  { key: "am", label: "AM", numericValue: 0, disabled: false },
  { key: "pm", label: "PM", numericValue: 1, disabled: false },
]

function ProtoTimeColumnOption(p: {
  id: string
  item: ColumnOptionItem
  selected: boolean
  store: ActiveIdStore
  snapMode: ProtoSnapMode
  onClick: () => void
  onFocus: () => void
}) {
  const isActive =
    useSyncExternalStore(p.store.subscribe, p.store.get, p.store.get) === p.id
  return (
    <div
      id={p.id}
      role="option"
      data-slot="time-picker-option"
      data-option-key={p.item.key}
      aria-selected={p.selected}
      aria-disabled={p.item.disabled || undefined}
      data-selected={p.selected ? "" : undefined}
      data-highlighted={isActive ? "" : undefined}
      data-disabled={p.item.disabled ? "" : undefined}
      tabIndex={isActive && !p.item.disabled ? 0 : -1}
      onClick={p.item.disabled ? undefined : p.onClick}
      onFocus={p.onFocus}
      className={cn(
        "flex h-(--time-picker-option-height) min-w-14 shrink-0 cursor-default items-center justify-center rounded-md px-2 text-sm tabular-nums outline-none select-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-popover aria-disabled:pointer-events-none aria-disabled:opacity-40 aria-selected:bg-primary aria-selected:font-medium aria-selected:text-primary-foreground aria-selected:hover:bg-primary aria-selected:hover:text-primary-foreground",
        p.snapMode !== "free" && "snap-center",
      )}
    >
      {p.item.label}
    </div>
  )
}

function ProtoTimeColumn(p: {
  columnId: string
  label: string
  items: readonly ColumnOptionItem[]
  selectedKey: string | null
  surface: ResponsivePopoverSurface
  snapMode: ProtoSnapMode
  snapSpacerPadding: boolean
  scrollBehavior: "smooth" | "auto"
  fadeEnabled: boolean
  isPeriodColumn?: boolean
  onPick: (item: ColumnOptionItem) => void
  onConfirm?: (() => void) | undefined
  onClose?: (() => void) | undefined
  onShiftColumn: (delta: -1 | 1) => void
  registerListRef: (el: HTMLDivElement | null) => void
  nestedPortalHost?: HTMLElement | null | undefined
}) {
  const { items, selectedKey, onPick, registerListRef } = p
  const baseId = useId()
  const labelId = `${baseId}-label`
  const columnRef = useRef<HTMLDivElement | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)
  const typeaheadRef = useTypeaheadRef()
  useCommitCountAttr(columnRef)

  const firstEnabledKey = useMemo(
    () => items.find((i) => !i.disabled)?.key ?? null,
    [items],
  )
  const targetActiveKey =
    selectedKey !== null &&
    items.some((i) => i.key === selectedKey && !i.disabled)
      ? selectedKey
      : firstEnabledKey

  const store = useMemo(
    () =>
      createActiveIdStore(
        targetActiveKey !== null ? `${baseId}-opt-${targetActiveKey}` : null,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- stable per column instance
    [baseId],
  )

  useEffect(() => {
    store.set(
      targetActiveKey !== null ? `${baseId}-opt-${targetActiveKey}` : null,
    )
  }, [baseId, store, targetActiveKey])

  const setCombinedRef = useCallback(
    (node: HTMLDivElement | null) => {
      listRef.current = node
      registerListRef(node)
    },
    [registerListRef],
  )

  useOverflowSync(
    listRef,
    selectedKey !== null ? `[data-option-key="${selectedKey}"]` : null,
  )

  const focusAndPickItem = useCallback(
    (item: ColumnOptionItem) => {
      store.set(`${baseId}-opt-${item.key}`)
      const scroller = listRef.current
      const el = scroller?.querySelector<HTMLElement>(
        `[data-option-key="${item.key}"]`,
      )
      el?.focus({ preventScroll: true })
      centerOptionInScroller(scroller, el ?? null, p.scrollBehavior)
      syncScrollOverflowAttributes(scroller)
      onPick(item)
    },
    [baseId, onPick, p.scrollBehavior, store],
  )

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (shouldIgnoreKeyEvent(event)) return
    if (event.altKey && event.key === "ArrowUp") {
      event.preventDefault()
      p.onClose?.()
      return
    }
    const enabled = items.filter((i) => !i.disabled)
    if (enabled.length === 0) return

    const activeIdx = enabled.findIndex(
      (i) => `${baseId}-opt-${i.key}` === store.get(),
    )
    const safeIdx = activeIdx >= 0 ? activeIdx : 0

    const linearNext = resolveLinearNavIndex(
      event.key,
      safeIdx,
      enabled.length,
      5,
    )
    if (linearNext !== null) {
      event.preventDefault()
      focusAndPickItem(enabled[linearNext])
      return
    }
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault()
      p.onShiftColumn(event.key === "ArrowRight" ? 1 : -1)
      return
    }
    if (event.key === " ") {
      event.preventDefault()
      focusAndPickItem(enabled[safeIdx])
      return
    }
    if (event.key === "Enter") {
      event.preventDefault()
      onPick(enabled[safeIdx])
      p.onConfirm?.()
      return
    }
    if (
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.key.length !== 1
    ) {
      return
    }

    if (p.isPeriodColumn) {
      const match = enabled.find((i) => startsWithCollator(i.label, event.key))
      if (match) {
        event.preventDefault()
        focusAndPickItem(match)
      }
      return
    }

    if (/^\d$/.test(event.key)) {
      event.preventDefault()
      const state = typeaheadRef.current
      if (state.timer !== null) window.clearTimeout(state.timer)
      const nextBuf = (state.buffer + event.key).slice(-2)
      state.buffer = nextBuf
      state.timer = window.setTimeout(() => {
        state.buffer = ""
        state.timer = null
      }, 700)
      const matchQuery = (q: string) =>
        enabled.find((i) => i.label === q.padStart(2, "0")) ??
        enabled.find((i) => i.label.startsWith(q)) ??
        enabled.find((i) => String(i.numericValue) === q)
      const direct = matchQuery(nextBuf)
      const matched = direct ?? matchQuery(event.key)
      if (matched) {
        if (direct === undefined) state.buffer = event.key
        focusAndPickItem(matched)
      }
    }
  }

  return (
    <div
      ref={columnRef}
      data-slot="time-picker-column"
      data-column={p.columnId}
      className="flex flex-col items-center gap-1"
    >
      <span
        id={labelId}
        data-slot="time-picker-column-label"
        className="text-xs font-medium text-muted-foreground select-none"
      >
        {p.label}
      </span>
      <div
        ref={setCombinedRef}
        role="listbox"
        aria-labelledby={labelId}
        data-slot="time-picker-column-list"
        data-column-list={p.columnId}
        data-surface={p.surface}
        data-snap-mode={p.snapMode}
        tabIndex={firstEnabledKey === null ? 0 : -1}
        onKeyDown={handleKeyDown}
        onScroll={(event) => syncScrollOverflowAttributes(event.currentTarget)}
        className={cn(
          "relative flex h-[calc(var(--time-picker-rows)*var(--time-picker-option-height))] flex-col gap-0.5 overflow-y-auto overscroll-contain touch-pan-y px-2 py-1 outline-none",
          OVERFLOW_FADE_MASK_CLASS,
          !p.fadeEnabled && "[--time-picker-fade-size:0px]",
          p.snapMode === "proximity" &&
            "snap-y snap-proximity motion-reduce:snap-none",
          p.snapMode === "mandatory" &&
            "snap-y snap-mandatory motion-reduce:snap-none",
          p.snapSpacerPadding &&
            "[--tp-snap-pad:calc((var(--time-picker-rows)-1)*var(--time-picker-option-height)/2)] py-(--tp-snap-pad)",
        )}
      >
        {items.map((item) => {
          const optionId = `${baseId}-opt-${item.key}`
          return (
            <ProtoTimeColumnOption
              key={item.key}
              id={optionId}
              item={item}
              selected={selectedKey === item.key}
              store={store}
              snapMode={p.snapMode}
              onFocus={() => store.set(optionId)}
              onClick={() => focusAndPickItem(item)}
            />
          )
        })}
        {p.nestedPortalHost &&
          createPortal(
            <div data-slot="nested-portal-child">
              <button type="button" data-testid="nested-portal-button">
                Portal btn
              </button>
              <input
                type="text"
                aria-label="Nested portal input"
                data-testid="nested-portal-input"
              />
            </div>,
            p.nestedPortalHost,
          )}
      </div>
    </div>
  )
}

export interface ProtoTimeColumnsProps {
  readonly value: ProtoTimeValue
  readonly onSelect: (next: ProtoTimeValue) => void
  readonly onConfirm?: (() => void) | undefined
  readonly onClose?: (() => void) | undefined
  readonly surface: ResponsivePopoverSurface
  readonly hourCycle?: ProtoHourCycle
  readonly minuteStep?: number
  readonly disabledHours?: readonly number[]
  readonly snapMode?: ProtoSnapMode
  readonly snapSpacerPadding?: boolean
  readonly swipeIgnore?: ProtoSwipeIgnoreMode
  readonly fadeEnabled?: boolean
  readonly scrollBehavior?: "smooth" | "auto"
  readonly firstColumnFocusRef?: RefObject<HTMLElement | null> | undefined
  readonly nestedPortalHost?: HTMLElement | null | undefined
}

export function ProtoTimeColumns(props: ProtoTimeColumnsProps) {
  const { value, onSelect, surface } = props
  const hourCycle = props.hourCycle ?? 12
  const minuteStep = props.minuteStep ?? 5
  const disabledHours = props.disabledHours
  const snapMode = props.snapMode ?? "free"
  const scrollBehavior = props.scrollBehavior ?? "smooth"
  const parts = parseProtoTimeValue(value)
  const columnRefs = useRef<(HTMLDivElement | null)[]>([])

  const hourItems = useMemo<readonly ColumnOptionItem[]>(() => {
    const disabledSet = new Set(disabledHours ?? [])
    const offset = parts !== null && parts.hour >= 12 ? 12 : 0
    return Array.from({ length: hourCycle === 24 ? 24 : 12 }, (_, idx) => {
      const val = hourCycle === 24 ? idx : idx === 0 ? 12 : idx
      const h24 = hourCycle === 24 ? val : (val % 12) + offset
      return {
        key: pad2(val),
        label: pad2(val),
        numericValue: val,
        disabled: disabledSet.has(h24),
      }
    })
  }, [disabledHours, hourCycle, parts])

  const minuteItems = useMemo<readonly ColumnOptionItem[]>(() => {
    const step = Math.max(1, minuteStep)
    return Array.from({ length: Math.ceil(60 / step) }, (_, i) => {
      const m = i * step
      return { key: pad2(m), label: pad2(m), numericValue: m, disabled: false }
    })
  }, [minuteStep])

  const selectedHourKey =
    parts === null
      ? null
      : hourCycle === 24
        ? pad2(parts.hour)
        : pad2(parts.hour % 12 === 0 ? 12 : parts.hour % 12)
  const columns = [
    {
      id: "hour",
      label: "Hour",
      items: hourItems,
      selectedKey: selectedHourKey,
      isPeriod: false,
      onPick: (item: ColumnOptionItem) => {
        const nextHour =
          hourCycle === 12
            ? (item.numericValue % 12) +
              (parts !== null && parts.hour >= 12 ? 12 : 0)
            : item.numericValue
        onSelect(
          formatProtoTimeValue({ hour: nextHour, minute: parts?.minute ?? 0 }),
        )
      },
    },
    {
      id: "minute",
      label: "Min",
      items: minuteItems,
      selectedKey: parts !== null ? pad2(parts.minute) : null,
      isPeriod: false,
      onPick: (item: ColumnOptionItem) =>
        onSelect(
          formatProtoTimeValue({
            hour: parts?.hour ?? 0,
            minute: item.numericValue,
          }),
        ),
    },
    ...(hourCycle === 12
      ? [
          {
            id: "period",
            label: "AM/PM",
            items: PERIOD_ITEMS,
            selectedKey:
              parts !== null ? (parts.hour >= 12 ? "pm" : "am") : null,
            isPeriod: true,
            onPick: (item: ColumnOptionItem) => {
              const h12 = (parts?.hour ?? 0) % 12
              onSelect(
                formatProtoTimeValue({
                  hour: item.key === "pm" ? h12 + 12 : h12,
                  minute: parts?.minute ?? 0,
                }),
              )
            },
          },
        ]
      : []),
  ]

  const shiftColumn = useCallback(
    (fromIndex: number, delta: -1 | 1) => {
      const nextIndex = fromIndex + delta
      if (nextIndex < 0 || nextIndex >= columns.length) return
      const nextList = columnRefs.current[nextIndex]
      const targetOption =
        nextList?.querySelector<HTMLElement>('[role="option"][tabindex="0"]') ??
        nextList?.querySelector<HTMLElement>(
          '[role="option"]:not([aria-disabled="true"])',
        )
      targetOption?.focus({ preventScroll: true })
      if (nextList && targetOption) {
        centerOptionInScroller(nextList, targetOption, scrollBehavior)
      }
    },
    [columns.length, scrollBehavior],
  )

  return (
    <div
      role="group"
      aria-label="Time columns"
      dir="ltr"
      data-slot="time-picker-columns"
      data-surface={surface}
      data-base-ui-swipe-ignore={
        (props.swipeIgnore ?? "y") === "y" ? "y" : undefined
      }
      className={cn(
        "flex items-start justify-center gap-2 px-3 py-2 [--time-picker-fade-size:var(--time-picker-option-height)] [--time-picker-option-height:2rem] [--time-picker-rows:5] any-pointer-coarse:[--time-picker-option-height:2.75rem] data-[surface=drawer]:[--time-picker-option-height:2.75rem] data-[surface=sheet]:[--time-picker-option-height:2.75rem]",
      )}
    >
      {columns.map((col, idx) => (
        <ProtoTimeColumn
          key={col.id}
          columnId={col.id}
          label={col.label}
          items={col.items}
          selectedKey={col.selectedKey}
          surface={surface}
          snapMode={snapMode}
          snapSpacerPadding={props.snapSpacerPadding ?? false}
          scrollBehavior={scrollBehavior}
          fadeEnabled={props.fadeEnabled ?? true}
          isPeriodColumn={col.isPeriod}
          onPick={col.onPick}
          onConfirm={props.onConfirm}
          onClose={props.onClose}
          onShiftColumn={(delta) => shiftColumn(idx, delta)}
          nestedPortalHost={idx === 0 ? props.nestedPortalHost : undefined}
          registerListRef={(el) => {
            columnRefs.current[idx] = el
            if (idx === 0 && props.firstColumnFocusRef) {
              props.firstColumnFocusRef.current =
                el?.querySelector<HTMLElement>(
                  '[role="option"][tabindex="0"]',
                ) ?? el
            }
          }}
        />
      ))}
    </div>
  )
}

// View 2: ProtoTimeSlots

export function ProtoTimeSlots(p: {
  value: ProtoTimeValue
  onSelect: (next: ProtoTimeValue) => void
  surface: ResponsivePopoverSurface
  gridClassName: string
  slots: readonly string[]
  disabledSlots?: readonly string[]
  hourCycle?: ProtoHourCycle
  firstSlotFocusRef?: RefObject<HTMLElement | null> | undefined
}) {
  const { value, onSelect, surface, gridClassName, slots, firstSlotFocusRef } =
    p
  const hourCycle = p.hourCycle ?? 24
  const containerRef = useRef<HTMLDivElement | null>(null)
  const disabledSet = useMemo(
    () => new Set(p.disabledSlots ?? []),
    [p.disabledSlots],
  )
  const [activeSlot, setActiveSlot] = useState<string | null>(() =>
    value !== null && slots.includes(value)
      ? value
      : (slots.find((s) => !disabledSet.has(s)) ?? slots[0] ?? null),
  )

  useEffect(() => {
    if (firstSlotFocusRef) {
      firstSlotFocusRef.current =
        containerRef.current?.querySelector<HTMLElement>(
          '[data-slot="time-picker-slot"][tabindex="0"]',
        ) ?? null
    }
  }, [activeSlot, firstSlotFocusRef])

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (shouldIgnoreKeyEvent(event)) return
    if (
      !"ArrowRight,ArrowLeft,ArrowDown,ArrowUp,Home,End".includes(event.key) ||
      event.key.length < 3
    ) {
      return
    }
    const container = containerRef.current
    if (container === null) return
    const buttons = Array.from(
      container.querySelectorAll<HTMLButtonElement>(
        '[data-slot="time-picker-slot"]:not(:disabled)',
      ),
    )
    const currentIndex = buttons.findIndex((b) => b === document.activeElement)
    if (currentIndex === -1) return
    const nextIdx = computeNext2DSlotIndex(
      buttons.map((b) => b.getBoundingClientRect()),
      currentIndex,
      event.key,
    )
    if (nextIdx >= 0 && nextIdx < buttons.length) {
      event.preventDefault()
      const nextBtn = buttons[nextIdx]
      const nextVal = nextBtn.getAttribute("data-slot-value")
      if (nextVal !== null) setActiveSlot(nextVal)
      nextBtn.focus()
    }
  }

  const isAdapted = surface !== "popover"
  return (
    <div
      ref={containerRef}
      role="group"
      aria-label="Available time slots"
      data-slot="time-picker-slots"
      data-surface={surface}
      onKeyDown={handleKeyDown}
      className={cn("grid gap-1.5 px-3 py-2 tabular-nums", gridClassName)}
    >
      {slots.map((slot) => {
        const isDisabled = disabledSet.has(slot)
        const isSelected = value === slot
        return (
          <Button
            key={slot}
            type="button"
            variant={isSelected ? "default" : "outline"}
            data-slot="time-picker-slot"
            data-slot-value={slot}
            data-surface={surface}
            aria-pressed={isSelected}
            disabled={isDisabled}
            tabIndex={activeSlot === slot && !isDisabled ? 0 : -1}
            onFocus={() => setActiveSlot(slot)}
            onClick={() => {
              setActiveSlot(slot)
              onSelect(slot)
            }}
            className={cn(
              "min-h-9 any-pointer-coarse:min-h-11",
              isAdapted && "min-h-11",
            )}
          >
            {formatProtoDisplayTime(slot, hourCycle)}
          </Button>
        )
      })}
    </div>
  )
}

// View 3: ProtoTimeList

function ProtoTimeListOption(p: {
  id: string
  slot: string
  label: string
  selected: boolean
  paddedBug: boolean
  intrinsicClass: string | undefined
  store: ActiveIdStore
  onFocus: () => void
  onClick: () => void
}) {
  const isActive =
    useSyncExternalStore(p.store.subscribe, p.store.get, p.store.get) === p.id
  return (
    <div
      id={p.id}
      role="option"
      data-slot="time-picker-list-item"
      data-list-value={p.slot}
      aria-selected={p.selected}
      data-selected={p.selected ? "" : undefined}
      data-highlighted={isActive ? "" : undefined}
      tabIndex={isActive ? 0 : -1}
      onFocus={p.onFocus}
      onClick={p.onClick}
      className={cn(
        "relative flex min-h-(--tp-row-h) w-full shrink-0 cursor-default items-center rounded-md pr-9 pl-3 text-sm tabular-nums outline-none select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-popover hover:bg-accent hover:text-accent-foreground aria-selected:bg-accent aria-selected:font-medium aria-selected:text-accent-foreground",
        p.paddedBug ? "py-1.5" : "py-0",
        p.intrinsicClass,
      )}
    >
      <span>{p.label}</span>
      {p.selected && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-3 flex size-4 items-center justify-center"
        >
          <CheckIcon className="size-4" />
        </span>
      )}
    </div>
  )
}

export function ProtoTimeList(p: {
  value: ProtoTimeValue
  onSelect: (next: ProtoTimeValue) => void
  surface: ResponsivePopoverSurface
  stepMinutes?: number
  hourCycle?: ProtoHourCycle
  intrinsicSizeMode?: ProtoIntrinsicSizeMode
  fadeEnabled?: boolean
  firstOptionFocusRef?: RefObject<HTMLElement | null> | undefined
}) {
  const { value, onSelect, surface, firstOptionFocusRef } = p
  const stepMinutes = p.stepMinutes ?? 15
  const hourCycle = p.hourCycle ?? 24
  const intrinsicSizeMode = p.intrinsicSizeMode ?? "matched"
  const fadeEnabled = p.fadeEnabled ?? true
  const baseId = useId()
  const listRef = useRef<HTMLDivElement | null>(null)
  const typeaheadRef = useTypeaheadRef()
  useCommitCountAttr(listRef)

  const slots = useMemo(
    () => generateProtoTimeSlots(stepMinutes),
    [stepMinutes],
  )
  const initialActive =
    value !== null && slots.includes(value) ? value : (slots[0] ?? null)
  const store = useMemo(
    () =>
      createActiveIdStore(
        initialActive !== null ? `${baseId}-${initialActive}` : null,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- stable per mount
    [baseId],
  )

  useOverflowSync(
    listRef,
    value !== null ? `[data-list-value="${value}"]` : null,
    firstOptionFocusRef,
  )

  const isAdapted = surface !== "popover"
  const focusSlot = useCallback(
    (slot: string) => {
      store.set(`${baseId}-${slot}`)
      const scroller = listRef.current
      const el = scroller?.querySelector<HTMLElement>(
        `[data-list-value="${slot}"]`,
      )
      el?.focus({ preventScroll: true })
      centerOptionInScroller(scroller, el ?? null, "auto")
      syncScrollOverflowAttributes(scroller)
    },
    [baseId, store],
  )

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (shouldIgnoreKeyEvent(event)) return
    const currentIdx = Math.max(
      0,
      slots.findIndex((s) => `${baseId}-${s}` === store.get()),
    )
    if (event.key === " " && typeaheadRef.current.buffer.length > 0) {
      event.preventDefault()
      typeaheadRef.current.buffer += " "
      return
    }
    const linearNext = resolveLinearNavIndex(
      event.key,
      currentIdx,
      slots.length,
      10,
    )
    if (linearNext !== null) {
      event.preventDefault()
      focusSlot(slots[linearNext])
      return
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault()
      const picked = slots[currentIdx]
      if (picked !== undefined) onSelect(picked)
      return
    }
    if (
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.key.length !== 1
    ) {
      return
    }
    event.preventDefault()
    const state = typeaheadRef.current
    if (state.timer !== null) window.clearTimeout(state.timer)
    state.buffer += event.key
    state.timer = window.setTimeout(() => {
      state.buffer = ""
      state.timer = null
    }, 500)
    const match = slots.find((slot) =>
      startsWithCollator(formatProtoDisplayTime(slot, hourCycle), state.buffer),
    )
    if (match !== undefined) focusSlot(match)
  }

  const intrinsicClass =
    intrinsicSizeMode === "none"
      ? undefined
      : intrinsicSizeMode === "mismatched"
        ? "[content-visibility:auto] [contain-intrinsic-size:auto_2rem]"
        : "[content-visibility:auto] [contain-intrinsic-size:auto_var(--tp-row-h)]"

  return (
    <div
      ref={listRef}
      role="listbox"
      aria-label="Time options"
      data-slot="time-picker-list"
      data-surface={surface}
      onKeyDown={handleKeyDown}
      onScroll={(event) => syncScrollOverflowAttributes(event.currentTarget)}
      className={cn(
        "relative flex max-h-60 flex-col gap-0.5 overflow-y-auto overscroll-contain px-2 py-1 outline-none",
        "[--tp-row-h:2.25rem] data-[surface=popover]:any-pointer-coarse:[--tp-row-h:2.75rem] [--time-picker-fade-size:var(--tp-row-h)]",
        isAdapted && "max-h-72 [--tp-row-h:3rem]",
        OVERFLOW_FADE_MASK_CLASS,
        !fadeEnabled && "[--time-picker-fade-size:0px]",
      )}
    >
      {slots.map((slot) => (
        <ProtoTimeListOption
          key={slot}
          id={`${baseId}-${slot}`}
          slot={slot}
          label={formatProtoDisplayTime(slot, hourCycle)}
          selected={value === slot}
          paddedBug={intrinsicSizeMode === "matched-padded-bug"}
          intrinsicClass={intrinsicClass}
          store={store}
          onFocus={() => store.set(`${baseId}-${slot}`)}
          onClick={() => {
            store.set(`${baseId}-${slot}`)
            onSelect(slot)
          }}
        />
      ))}
    </div>
  )
}

// View 4: ProtoTimeInput + ProtoTimePresets

export interface ProtoInputController {
  readonly flushPendingInput: () => {
    readonly valid: boolean
    readonly value: ProtoTimeValue
  }
  readonly discardPendingInput: () => void
  readonly suppressNextBlurFlush: () => void
}

export function ProtoTimeInput(p: {
  value: ProtoTimeValue
  hourCycle?: ProtoHourCycle
  placement: "external" | "overlay"
  blurStrategy?: ProtoBlurStrategy
  inputCoarseFontFix?: boolean
  onCommitParsed: (next: ProtoTimeValue) => void
  onInvalidInput?: ((rawText: string) => void) | undefined
  onBlurEvent?:
    ((info: { relatedTargetTag: string | null }) => void) | undefined
  onOpenOverlay?: (() => void) | undefined
  inputRef?: RefObject<HTMLInputElement | null> | undefined
  controllerRef?: RefObject<ProtoInputController | null> | undefined
  triggerSlot?: ReactNode
}) {
  const {
    value,
    placement,
    onCommitParsed,
    onInvalidInput,
    inputRef,
    controllerRef,
  } = p
  const hourCycle = p.hourCycle ?? 24
  const blurStrategy = p.blurStrategy ?? "contract"
  const inputCoarseFontFix = p.inputCoarseFontFix ?? true
  const internalInputRef = useRef<HTMLInputElement | null>(null)
  const suppressBlurRef = useRef(false)
  const [editText, setEditText] = useState<string | null>(null)
  const [invalid, setInvalid] = useState(false)
  const displayedText =
    editText !== null ? editText : formatProtoDisplayTime(value, hourCycle)

  const setMergedInputRef = useCallback(
    (node: HTMLInputElement | null) => {
      internalInputRef.current = node
      if (inputRef) inputRef.current = node
    },
    [inputRef],
  )

  const discardPendingInput = useCallback(() => {
    suppressBlurRef.current = false
    setEditText(null)
    setInvalid(false)
    internalInputRef.current?.setCustomValidity("")
  }, [])

  const suppressNextBlurFlush = useCallback(() => {
    suppressBlurRef.current = true
  }, [])

  const flushPendingInput = useCallback((): {
    readonly valid: boolean
    readonly value: ProtoTimeValue
  } => {
    if (editText === null) return { valid: true, value }
    const trimmed = editText.trim()
    if (trimmed.length === 0) {
      discardPendingInput()
      onCommitParsed(null)
      return { valid: true, value: null }
    }
    const parsed = parseProtoTimeInput(trimmed, hourCycle)
    if (parsed === null) {
      setInvalid(true)
      internalInputRef.current?.setCustomValidity("Invalid time")
      onInvalidInput?.(editText)
      return { valid: false, value }
    }
    discardPendingInput()
    onCommitParsed(parsed)
    return { valid: true, value: parsed }
  }, [
    discardPendingInput,
    editText,
    hourCycle,
    onCommitParsed,
    onInvalidInput,
    value,
  ])

  useLayoutEffect(() => {
    if (controllerRef) {
      controllerRef.current = {
        flushPendingInput,
        discardPendingInput,
        suppressNextBlurFlush,
      }
    }
  }, [
    controllerRef,
    discardPendingInput,
    flushPendingInput,
    suppressNextBlurFlush,
  ])

  const handleBlur = (event: FocusEvent<HTMLInputElement>) => {
    const related = event.relatedTarget as HTMLElement | null
    p.onBlurEvent?.({ relatedTargetTag: related?.tagName ?? null })
    const suppressed = suppressBlurRef.current
    suppressBlurRef.current = false
    if (
      blurStrategy === "contract" &&
      (suppressed || related?.closest("[data-time-picker-discard-input]"))
    ) {
      return
    }
    flushPendingInput()
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.altKey && event.key === "ArrowDown") {
      event.preventDefault()
      flushPendingInput()
      p.onOpenOverlay?.()
    } else if (event.key === "Enter") {
      if (placement === "overlay") event.preventDefault()
      flushPendingInput()
    } else if (event.key === "Escape" && editText !== null) {
      event.stopPropagation()
      discardPendingInput()
    }
  }

  return (
    <div
      data-slot="time-picker-input-wrap"
      data-base-ui-swipe-ignore=""
      className={cn(
        "tabular-nums",
        inputCoarseFontFix && "any-pointer-coarse:[&_input]:text-base",
      )}
    >
      <InputGroup
        data-slot="time-picker-input"
        data-base-ui-swipe-ignore=""
        data-invalid={invalid ? "" : undefined}
        className="any-pointer-coarse:h-11"
      >
        <InputGroupInput
          ref={setMergedInputRef}
          type="text"
          inputMode={hourCycle === 24 ? "numeric" : "text"}
          autoComplete="off"
          spellCheck={false}
          aria-label="Time input"
          aria-invalid={invalid || undefined}
          aria-keyshortcuts="Alt+ArrowDown"
          data-base-ui-swipe-ignore=""
          placeholder={hourCycle === 24 ? "HH:mm" : "hh:mm AM"}
          value={displayedText}
          onChange={(event) => {
            setEditText(event.target.value)
            if (invalid) {
              setInvalid(false)
              event.target.setCustomValidity("")
            }
          }}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
        />
        {placement === "external" && p.triggerSlot && (
          <InputGroupAddon align="inline-end">{p.triggerSlot}</InputGroupAddon>
        )}
      </InputGroup>
    </div>
  )
}

export function ProtoTimePresets(p: {
  presets: readonly { readonly label: string; readonly value: string }[]
  value: ProtoTimeValue
  surface: ResponsivePopoverSurface
  onSelect: (next: string) => void
}) {
  const isAdapted = p.surface !== "popover"
  return (
    <div
      role="group"
      aria-label="Time presets"
      data-slot="time-picker-presets"
      data-surface={p.surface}
      data-base-ui-swipe-ignore={isAdapted ? "x" : undefined}
      className={cn(
        "flex gap-1.5 px-3 py-2 tabular-nums",
        isAdapted
          ? "flex-nowrap overflow-x-auto overscroll-x-contain"
          : "flex-wrap",
      )}
    >
      {p.presets.map((preset) => (
        <Button
          key={preset.value}
          type="button"
          variant={p.value === preset.value ? "default" : "outline"}
          size={isAdapted ? "default" : "sm"}
          data-slot="time-picker-preset"
          data-preset-value={preset.value}
          aria-current={p.value === preset.value ? "true" : undefined}
          onClick={() => p.onSelect(preset.value)}
          className={cn(
            "shrink-0 any-pointer-coarse:min-h-11",
            isAdapted && "min-h-11",
          )}
        >
          {preset.label}
        </Button>
      ))}
    </div>
  )
}

// Composite Harness 1: TimePickerPrototypeHarness

export interface TimePickerPrototypeHarnessProps {
  readonly responsive?: ResponsiveOverlayInput<"popover">
  readonly view: ProtoViewKind
  readonly defaultValue?: ProtoTimeValue
  readonly defaultOpen?: boolean
  readonly hourCycle?: ProtoHourCycle
  readonly minuteStep?: number
  readonly disabledHours?: readonly number[]
  readonly snapMode?: ProtoSnapMode
  readonly snapSpacerPadding?: boolean
  readonly swipeIgnore?: ProtoSwipeIgnoreMode
  readonly fadeEnabled?: boolean
  readonly scrollBehavior?: "smooth" | "auto"
  readonly listStepMinutes?: number
  readonly intrinsicSizeMode?: ProtoIntrinsicSizeMode
  readonly blurStrategy?: ProtoBlurStrategy
  readonly simulateNoBlurOnApply?: boolean
  readonly inputCoarseFontFix?: boolean
  readonly commitMode?: SelectionCommitInput
  readonly showSwipeHandle?: boolean
  readonly withNestedPortal?: boolean
  readonly onValueChange?: ((value: ProtoTimeValue) => void) | undefined
  readonly onInvalidInput?: ((rawText: string) => void) | undefined
  readonly onBlurEvent?:
    ((info: { relatedTargetTag: string | null }) => void) | undefined
}

function TimePickerPrototypeInner(
  p: Omit<
    TimePickerPrototypeHarnessProps,
    "responsive" | "defaultOpen" | "showSwipeHandle"
  > & {
    open: boolean
    setOpen: (next: boolean) => void
    bindCommitOpenChange: ReturnType<
      typeof useSelectionCommitOpenChangeBridge<ResponsivePopoverChangeEventDetails>
    >["bindCommitOpenChange"]
  },
) {
  const { view, open, setOpen, bindCommitOpenChange } = p
  const hourCycle = p.hourCycle ?? 12
  const blurStrategy = p.blurStrategy ?? "contract"
  const { resolved } = useResponsiveOverlaySurface<ResponsivePopoverSurface>()
  const surface = resolved.surface
  const edge = resolved.surface === "popover" ? undefined : resolved.edge
  const frameSurface = normalizeSurfaceKind(surface)

  const popupRef = useRef<HTMLDivElement | null>(null)
  const initialTargetRef = useRef<HTMLElement | null>(null)
  const inputControllerRef = useRef<ProtoInputController | null>(null)
  const [portalHost, setPortalHost] = useState<HTMLDivElement | null>(null)

  const commit = useSelectionCommit<ProtoTimeValue>({
    defaultValue: p.defaultValue ?? "09:00",
    emptyValue: null,
    onValueChange: p.onValueChange,
    surface,
    edge,
    commitMode: p.commitMode,
    defaultCommitMode:
      view === "columns"
        ? STAGED_ADAPTED_COMMIT_DEFAULTS
        : IMMEDIATE_COMMIT_DEFAULTS,
    closeOnImmediateSelect: false,
    requestClose: () => setOpen(false),
  })

  useLayoutEffect(() => {
    bindCommitOpenChange(commit.handleOpenChange)
  }, [bindCommitOpenChange, commit.handleOpenChange])

  const initialFocus = useTouchSafeInitialFocus(initialTargetRef, popupRef)

  const selectValue = (next: ProtoTimeValue, closeIfImmediate: boolean) => {
    inputControllerRef.current?.discardPendingInput()
    commit.actions.select(next)
    if (closeIfImmediate && commit.state.mode === "immediate") setOpen(false)
  }

  const sharedInputProps = {
    hourCycle,
    blurStrategy,
    inputCoarseFontFix: p.inputCoarseFontFix ?? true,
    onCommitParsed: (next: ProtoTimeValue) => commit.actions.select(next),
    onInvalidInput: p.onInvalidInput,
    onBlurEvent: p.onBlurEvent,
    controllerRef: inputControllerRef,
  }

  const triggerElement =
    view === "input-external" ? (
      <div className="w-64">
        <ProtoTimeInput
          {...sharedInputProps}
          value={commit.state.committedValue}
          placement="external"
          onOpenOverlay={() => setOpen(true)}
          triggerSlot={
            <ResponsivePopoverTrigger
              render={
                <InputGroupButton
                  size="icon-sm"
                  aria-label="Open time picker"
                  data-slot="time-picker-input-trigger"
                  className="any-pointer-coarse:size-11"
                />
              }
            >
              <ClockIcon aria-hidden="true" className="size-4" />
            </ResponsivePopoverTrigger>
          }
        />
      </div>
    ) : (
      <ResponsivePopoverTrigger
        render={<Button variant="outline" data-testid="proto-trigger" />}
      >
        <ClockIcon aria-hidden="true" className="size-4" />
        <span data-slot="time-picker-value">
          {commit.state.committedValue !== null
            ? formatProtoDisplayTime(commit.state.committedValue, hourCycle)
            : "Pick time"}
        </span>
      </ResponsivePopoverTrigger>
    )

  return (
    <SelectionCommitProvider value={commit.contextValue}>
      <div className="flex flex-col gap-2">
        {triggerElement}
        <output
          data-slot="proto-committed"
          className="text-xs text-muted-foreground"
        >
          {commit.state.committedValue ?? "empty"}
        </output>
        <output
          data-slot="proto-draft"
          className="text-xs text-muted-foreground"
        >
          {commit.state.value ?? "empty"}
        </output>
        <div ref={setPortalHost} data-slot="proto-portal-host" />
      </div>

      <ResponsivePopoverContent
        ref={popupRef}
        initialFocus={initialFocus}
        className={cn(surface === "popover" && "w-auto")}
      >
        <ResponsivePickerFrame surface={frameSurface} edge={edge}>
          <ResponsivePickerHeader>
            <ResponsivePopoverHeader>
              <ResponsivePopoverTitle>Select time</ResponsivePopoverTitle>
              <ResponsivePopoverDescription>
                Surface: {surface} ({edge ?? "anchored"})
              </ResponsivePopoverDescription>
            </ResponsivePopoverHeader>
            {view === "input-header" && (
              <div className="px-3 pt-2 pb-1">
                <ProtoTimeInput
                  {...sharedInputProps}
                  value={commit.state.value}
                  placement="overlay"
                  inputRef={
                    initialTargetRef as RefObject<HTMLInputElement | null>
                  }
                />
              </div>
            )}
          </ResponsivePickerHeader>

          {(view === "columns" ||
            view === "input-header" ||
            view === "input-external") && (
            <div className="flex min-h-0 flex-1 flex-col">
              <ProtoTimeColumns
                value={commit.state.value}
                onSelect={(next) => selectValue(next, false)}
                onConfirm={() => {
                  if (commit.state.mode === "staged") commit.actions.commit()
                  else setOpen(false)
                }}
                onClose={() => setOpen(false)}
                surface={surface}
                hourCycle={hourCycle}
                minuteStep={p.minuteStep ?? 5}
                disabledHours={p.disabledHours}
                snapMode={p.snapMode ?? "free"}
                snapSpacerPadding={p.snapSpacerPadding ?? false}
                swipeIgnore={p.swipeIgnore ?? "y"}
                fadeEnabled={p.fadeEnabled ?? true}
                scrollBehavior={p.scrollBehavior ?? "smooth"}
                nestedPortalHost={
                  p.withNestedPortal && open ? portalHost : null
                }
                firstColumnFocusRef={
                  view === "columns" || view === "input-external"
                    ? initialTargetRef
                    : undefined
                }
              />
              {view === "input-header" && (
                <ProtoTimePresets
                  presets={DEFAULT_PRESETS}
                  value={commit.state.value}
                  surface={surface}
                  onSelect={(next) => selectValue(next, false)}
                />
              )}
            </div>
          )}

          {view === "input-body" && (
            <ResponsivePickerScrollBody>
              <div className="flex flex-col gap-3 px-3 py-3">
                <ProtoTimeInput
                  {...sharedInputProps}
                  value={commit.state.value}
                  placement="overlay"
                  inputRef={
                    initialTargetRef as RefObject<HTMLInputElement | null>
                  }
                />
                <ProtoTimePresets
                  presets={DEFAULT_PRESETS}
                  value={commit.state.value}
                  surface={surface}
                  onSelect={(next) => selectValue(next, true)}
                />
              </div>
            </ResponsivePickerScrollBody>
          )}

          {(view === "slots-1d" || view === "slots-2d") && (
            <ResponsivePickerScrollBody>
              <ProtoTimeSlots
                value={commit.state.value}
                onSelect={(next) => selectValue(next, true)}
                surface={surface}
                gridClassName={
                  view === "slots-1d" ? "grid-cols-1" : "grid-cols-3"
                }
                slots={DEFAULT_SLOTS}
                disabledSlots={["10:30"]}
                hourCycle={hourCycle}
                firstSlotFocusRef={initialTargetRef}
              />
            </ResponsivePickerScrollBody>
          )}

          {view === "list" && (
            <ResponsivePickerScrollBody>
              <ProtoTimeList
                value={commit.state.value}
                onSelect={(next) => selectValue(next, true)}
                surface={surface}
                stepMinutes={p.listStepMinutes ?? 15}
                hourCycle={hourCycle}
                intrinsicSizeMode={p.intrinsicSizeMode ?? "matched"}
                fadeEnabled={p.fadeEnabled ?? true}
                firstOptionFocusRef={initialTargetRef}
              />
            </ResponsivePickerScrollBody>
          )}

          <SelectionCommitFooter
            visibility={
              view === "input-header" || view === "input-body"
                ? "always"
                : "staged"
            }
          >
            <SelectionCommitClear
              className="mr-auto"
              data-time-picker-discard-input=""
              onPointerDown={() =>
                inputControllerRef.current?.suppressNextBlurFlush()
              }
              onClick={(e) => {
                e.preventDefault()
                inputControllerRef.current?.discardPendingInput()
                commit.actions.clear()
              }}
            />
            <SelectionCommitCancel
              data-time-picker-discard-input=""
              onPointerDown={() =>
                inputControllerRef.current?.suppressNextBlurFlush()
              }
              onClick={(e) => {
                e.preventDefault()
                inputControllerRef.current?.discardPendingInput()
                commit.actions.cancel()
              }}
            />
            <SelectionCommitApply
              onMouseDown={
                p.simulateNoBlurOnApply ? (e) => e.preventDefault() : undefined
              }
              onClick={(e) => {
                e.preventDefault()
                if (blurStrategy === "contract") {
                  const flushed =
                    inputControllerRef.current?.flushPendingInput()
                  if (flushed && !flushed.valid) return
                }
                commit.actions.commit()
              }}
            />
          </SelectionCommitFooter>
        </ResponsivePickerFrame>
      </ResponsivePopoverContent>
    </SelectionCommitProvider>
  )
}

function ProtoPopoverShell(p: {
  responsive?: ResponsiveOverlayInput<"popover"> | undefined
  defaultOpen?: boolean | undefined
  showSwipeHandle?: boolean | undefined
  children: (api: {
    open: boolean
    setOpen: (next: boolean) => void
    bindCommitOpenChange: ReturnType<
      typeof useSelectionCommitOpenChangeBridge<ResponsivePopoverChangeEventDetails>
    >["bindCommitOpenChange"]
  }) => ReactNode
}) {
  const [open, setOpen] = useState(p.defaultOpen ?? false)
  const { onOverlayOpenChange, bindCommitOpenChange } =
    useSelectionCommitOpenChangeBridge<ResponsivePopoverChangeEventDetails>({
      onOpenChange: (nextOpen) => setOpen(nextOpen),
    })

  return (
    <div className="p-4">
      <ResponsivePopover
        responsive={p.responsive ?? { base: "drawer", lg: "popover" }}
        open={open}
        onOpenChange={onOverlayOpenChange}
        drawerProps={{ showSwipeHandle: p.showSwipeHandle ?? true }}
      >
        {p.children({ open, setOpen, bindCommitOpenChange })}
      </ResponsivePopover>
    </div>
  )
}

export function TimePickerPrototypeHarness({
  responsive,
  defaultOpen,
  showSwipeHandle,
  ...rest
}: TimePickerPrototypeHarnessProps) {
  return (
    <ProtoPopoverShell
      responsive={responsive}
      defaultOpen={defaultOpen}
      showSwipeHandle={showSwipeHandle}
    >
      {(api) => <TimePickerPrototypeInner {...rest} {...api} />}
    </ProtoPopoverShell>
  )
}

function StableCalendarRoot({
  className,
  rootRef,
  ...props
}: ComponentProps<"div"> & {
  readonly rootRef?: Ref<HTMLDivElement> | undefined
}) {
  return (
    <div
      data-slot="calendar"
      ref={rootRef}
      className={cn(className)}
      {...props}
    />
  )
}

const STABLE_CALENDAR_COMPONENTS = { Root: StableCalendarRoot }
const CARDINAL_DATE_LIB = {
  format: (date: Date, fmt: string) =>
    fmt === "PPPP"
      ? new Intl.DateTimeFormat("en-US", {
          weekday: "long",
          month: "long",
          day: "numeric",
          year: "numeric",
        }).format(date)
      : formatDate(date, fmt),
}

const DATETIME_TAB_CLASS =
  "flex min-h-11 items-center justify-center gap-1.5 rounded-md px-3 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring aria-selected:bg-background aria-selected:text-foreground aria-selected:shadow-xs"

function DateTimeMobilePrototypeInner({
  layout,
  stableCalendarRoot = true,
  setOpen,
  bindCommitOpenChange,
}: {
  readonly layout: ProtoDateTimeLayout
  readonly stableCalendarRoot?: boolean
  readonly setOpen: (next: boolean) => void
  readonly bindCommitOpenChange: ReturnType<
    typeof useSelectionCommitOpenChangeBridge<ResponsivePopoverChangeEventDetails>
  >["bindCommitOpenChange"]
}) {
  const { resolved } = useResponsiveOverlaySurface<ResponsivePopoverSurface>()
  const surface = resolved.surface
  const edge = resolved.surface === "popover" ? undefined : resolved.edge
  const frameSurface = normalizeSurfaceKind(surface)
  const [activeTab, setActiveTab] = useState<"date" | "time">("date")
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(
    () => new Date(2026, 6, 15),
  )
  const commit = useSelectionCommit<ProtoTimeValue>({
    defaultValue: "09:30",
    emptyValue: null,
    surface,
    edge,
    commitMode: "staged",
    requestClose: () => setOpen(false),
  })
  useLayoutEffect(() => {
    bindCommitOpenChange(commit.handleOpenChange)
  }, [bindCommitOpenChange, commit.handleOpenChange])

  const dateSummary = selectedDate
    ? selectedDate.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      })
    : "Pick date"
  const timeSummary = commit.state.value ?? "Pick time"
  const commonTime = {
    value: commit.state.value,
    onSelect: commit.actions.select,
    surface,
  }
  const calendarNode = (
    <Calendar
      mode="single"
      selected={selectedDate}
      onSelect={setSelectedDate}
      defaultMonth={new Date(2026, 6, 1)}
      fixedWeeks
      components={stableCalendarRoot ? STABLE_CALENDAR_COMPONENTS : undefined}
      dateLib={stableCalendarRoot ? CARDINAL_DATE_LIB : undefined}
      className="mx-auto w-full max-w-sm [--cell-size:--spacing(11)]"
    />
  )
  const timeViewNode =
    layout === "tabs-columns" || layout === "stacked-columns" ? (
      <ProtoTimeColumns {...commonTime} hourCycle={12} />
    ) : layout === "tabs-slots" ? (
      <ProtoTimeSlots
        {...commonTime}
        gridClassName="grid-cols-3"
        slots={DEFAULT_SLOTS}
        hourCycle={24}
      />
    ) : layout === "tabs-list" ? (
      <ProtoTimeList {...commonTime} stepMinutes={30} hourCycle={24} />
    ) : (
      <>
        <ProtoTimeInput
          value={commit.state.value}
          hourCycle={24}
          placement="overlay"
          onCommitParsed={commit.actions.select}
        />
        <ProtoTimePresets presets={DEFAULT_PRESETS} {...commonTime} />
      </>
    )

  return (
    <SelectionCommitProvider value={commit.contextValue}>
      <ResponsivePopoverTrigger
        render={<Button variant="outline" data-testid="datetime-trigger" />}
      >
        <CalendarIcon aria-hidden="true" className="size-4" />
        <span>
          {dateSummary} · {timeSummary}
        </span>
      </ResponsivePopoverTrigger>
      <ResponsivePopoverContent>
        <ResponsivePickerFrame surface={frameSurface} edge={edge}>
          <ResponsivePickerHeader>
            <ResponsivePopoverHeader>
              <ResponsivePopoverTitle>Schedule event</ResponsivePopoverTitle>
              <ResponsivePopoverDescription>
                {dateSummary} at {timeSummary}
              </ResponsivePopoverDescription>
            </ResponsivePopoverHeader>
          </ResponsivePickerHeader>
          {layout.startsWith("tabs-") ? (
            <Tabs.Root
              value={activeTab}
              onValueChange={(v) => setActiveTab(v as "date" | "time")}
              className="flex min-h-0 flex-1 flex-col"
            >
              <Tabs.List
                data-slot="datetime-tabs-list"
                className="mx-4 mt-2 grid shrink-0 grid-cols-2 gap-1 rounded-lg bg-muted p-1"
              >
                <Tabs.Tab
                  value="date"
                  data-slot="datetime-tab-date"
                  className={DATETIME_TAB_CLASS}
                >
                  <CalendarIcon aria-hidden="true" className="size-4" />
                  <span>{dateSummary}</span>
                </Tabs.Tab>
                <Tabs.Tab
                  value="time"
                  data-slot="datetime-tab-time"
                  className={DATETIME_TAB_CLASS}
                >
                  <ClockIcon aria-hidden="true" className="size-4" />
                  <span>{timeSummary}</span>
                </Tabs.Tab>
              </Tabs.List>
              <ResponsivePickerScrollBody data-slot="datetime-scroll-body">
                <Tabs.Panel
                  value="date"
                  keepMounted
                  data-slot="datetime-panel-date"
                  className="py-2 data-[hidden]:hidden"
                >
                  {calendarNode}
                </Tabs.Panel>
                <Tabs.Panel
                  value="time"
                  keepMounted
                  data-slot="datetime-panel-time"
                  className="py-2 data-[hidden]:hidden"
                >
                  {timeViewNode}
                </Tabs.Panel>
              </ResponsivePickerScrollBody>
            </Tabs.Root>
          ) : (
            <ResponsivePickerScrollBody data-slot="datetime-scroll-body">
              <div className="flex flex-col gap-2 py-2">
                {calendarNode}
                <div
                  data-slot="datetime-stacked-time"
                  className={cn(
                    "border-t border-border pt-2",
                    layout === "stacked-input-presets" &&
                      "flex flex-col gap-2 px-4",
                  )}
                >
                  {timeViewNode}
                </div>
              </div>
            </ResponsivePickerScrollBody>
          )}
          <SelectionCommitFooter>
            <SelectionCommitClear className="mr-auto" />
            <SelectionCommitCancel />
            <SelectionCommitApply />
          </SelectionCommitFooter>
        </ResponsivePickerFrame>
      </ResponsivePopoverContent>
    </SelectionCommitProvider>
  )
}

export function DateTimeMobilePrototypeHarness(p: {
  readonly layout: ProtoDateTimeLayout
  readonly defaultOpen?: boolean
  readonly stableCalendarRoot?: boolean
  readonly responsive?: ResponsiveOverlayInput<"popover">
}) {
  return (
    <ProtoPopoverShell
      responsive={p.responsive}
      defaultOpen={p.defaultOpen ?? true}
    >
      {(api) => (
        <DateTimeMobilePrototypeInner
          layout={p.layout}
          stableCalendarRoot={p.stableCalendarRoot ?? true}
          {...api}
        />
      )}
    </ProtoPopoverShell>
  )
}
