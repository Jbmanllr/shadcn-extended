"use client"

import {
  createContext,
  Fragment,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  type AriaAttributes,
  type ReactNode,
} from "react"
import type { Time } from "@internationalized/date"
import { cn } from "cn"
import { useLocale } from "react-aria-components/I18nProvider"
import { ListBox, ListBoxItem } from "react-aria-components/ListBox"

import { TimeField } from "@/components/ui/shadcn-extended/time-field"
import {
  buildTimeWheelModel,
  compileTimeConstraint,
  createTimeRangePolicy,
  createWheelFormatters,
  isTimeAllowed,
  resolveTimeFormatOptions,
  timeFormatter,
  timeOptions,
  type TimeConstraint,
  type TimeInterval,
  type TimeRange,
  type TimeRangeDraft,
  type TimeRangePolicy,
  type TimeRangeRules,
  type TimeRules,
  type WheelColumnKind,
  type WheelOption,
} from "@/components/ui/shadcn-extended/time-picker-model"

export {
  createTimeRangePolicy,
  isTimeAllowed,
  resolveTimeFormatOptions,
  timeFormatter,
  type TimeInterval,
  type TimeRange,
  type TimeRangeDraft,
  type TimeRangePolicy,
  type TimeRangeRules,
  type TimeRules,
}

export interface TimeViewProps extends Pick<
  AriaAttributes,
  "aria-label" | "aria-labelledby" | "aria-describedby"
> {
  className?: string
  focusKey?: string
}

export interface TimeOptionsViewProps extends TimeViewProps {
  items?: readonly Time[]
}

export type TimeWheelViewProps = TimeViewProps

interface TimeControlProps extends AriaAttributes, TimeConstraint {
  value: Time | null
  onChange: (time: Time | null) => void
  focusKey?: string
  className?: string
  isDisabled?: boolean
  isReadOnly?: boolean
  isRequired?: boolean
  isInvalid?: boolean
}

interface TimeOptionsProps extends TimeControlProps {
  layout?: "grid" | "stack"
  items?: readonly Time[]
}

const WHEEL_SCROLL_SETTLE_MS = 120
const WHEEL_NAV_KEYS = new Set([
  "ArrowUp",
  "ArrowDown",
  "Home",
  "End",
  "PageUp",
  "PageDown",
])

/** Let the owning picker resolve every edit, including incomplete or invalid drafts. */
function TimeFieldControl({
  minValue,
  maxValue,
  isTimeUnavailable,
  minuteStep,
  allowedIntervals,
  isInvalid,
  ...props
}: TimeControlProps) {
  const rules: TimeConstraint = {
    minValue,
    maxValue,
    isTimeUnavailable,
    minuteStep,
    allowedIntervals,
  }
  return (
    <TimeField
      {...props}
      validationBehavior="aria"
      isInvalid={
        isInvalid || (props.value != null && !isTimeAllowed(props.value, rules))
      }
    />
  )
}

function TimeOptions({
  value,
  onChange,
  layout = "grid",
  items,
  className,
  focusKey = "time",
  isDisabled,
  isReadOnly,
  isRequired,
  isInvalid,
  "aria-label": label = "Available times",
  minValue,
  maxValue,
  minuteStep,
  allowedIntervals,
  isTimeUnavailable,
  hourCycle,
  granularity,
  ...aria
}: TimeOptionsProps) {
  const { locale } = useLocale()
  const format = useMemo(
    () => timeFormatter({ hourCycle, granularity }, locale),
    [granularity, hourCycle, locale],
  )
  const rules: TimeConstraint = {
    minValue,
    maxValue,
    minuteStep,
    allowedIntervals,
    isTimeUnavailable,
    granularity,
  }
  const times = useMemo(
    () => items ?? timeOptions({ minValue, maxValue, granularity, minuteStep }),
    [granularity, items, maxValue, minValue, minuteStep],
  )
  return (
    <ListBox
      {...aria}
      aria-label={aria["aria-labelledby"] ? undefined : label}
      aria-invalid={isInvalid}
      aria-required={isRequired}
      aria-readonly={isReadOnly}
      layout={layout}
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={value ? [value.toString()] : []}
      onSelectionChange={(keys) => {
        if (isDisabled || isReadOnly || keys === "all") return
        const next = times.find((time) => keys.has(time.toString()))
        if (next) onChange(next)
      }}
      renderEmptyState={() => "No times available"}
      className={cn(
        "grid min-h-0 max-h-64 min-w-0 gap-1 overflow-y-auto overscroll-contain p-1 text-sm tabular-nums outline-none",
        layout === "grid"
          ? "grid-cols-[repeat(auto-fit,minmax(min(100%,5rem),1fr))]"
          : "grid-cols-1",
        className,
      )}
    >
      {times.map((time) => {
        const key = time.toString()
        const text = format(time)
        return (
          <ListBoxItem
            key={key}
            id={key}
            data-adaptive-focus={`${focusKey}-slot-${key}`}
            isDisabled={isDisabled || isReadOnly || !isTimeAllowed(time, rules)}
            textValue={text}
            className="flex min-h-11 cursor-default items-center justify-center rounded-md border border-input px-1 text-foreground outline-none select-none data-hovered:bg-accent data-hovered:text-accent-foreground data-focus-visible:ring-2 data-focus-visible:ring-ring data-disabled:opacity-50 aria-selected:border-primary aria-selected:bg-primary aria-selected:text-primary-foreground"
          >
            {text}
          </ListBoxItem>
        )
      })}
    </ListBox>
  )
}

function getWheelCenteredTop(list: HTMLElement, option: HTMLElement): number {
  return Math.max(
    0,
    option.offsetTop - (list.clientHeight - option.offsetHeight) / 2,
  )
}

function findNearestEnabledWheelOption(
  list: HTMLElement,
): { readonly key: string; readonly element: HTMLElement } | null {
  const centerY = list.scrollTop + list.clientHeight / 2
  const nodes = list.querySelectorAll<HTMLElement>('[role="option"]')
  let best: { readonly key: string; readonly element: HTMLElement } | null =
    null
  let bestDistance = Number.POSITIVE_INFINITY
  for (const node of nodes) {
    if (node.getAttribute("aria-disabled") === "true") continue
    const key = node.dataset.wheelKey
    if (!key) continue
    const itemCenter = node.offsetTop + node.offsetHeight / 2
    const distance = Math.abs(itemCenter - centerY)
    if (distance < bestDistance) {
      bestDistance = distance
      best = { key, element: node }
    }
  }
  return best
}

function subscribeWheelScrollSettle(
  list: HTMLElement,
  onSettle: () => void,
): {
  readonly clearUserScroll: () => void
  readonly unsubscribe: () => void
} {
  let timer: ReturnType<typeof setTimeout> | undefined
  let userScrolling = false
  let scrolledSinceInteract = false

  const clearPending = () => {
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
  }
  const clearUserScroll = () => {
    clearPending()
    userScrolling = false
    scrolledSinceInteract = false
  }
  const handleUserInteract = () => {
    userScrolling = true
    scrolledSinceInteract = false
  }
  const handlePointerRelease = () => {
    if (!scrolledSinceInteract) {
      clearUserScroll()
    }
  }
  const handleKeyDown = (event: KeyboardEvent) => {
    if (WHEEL_NAV_KEYS.has(event.key)) {
      clearUserScroll()
    }
  }
  const flushSettle = () => {
    clearPending()
    if (!userScrolling) return
    userScrolling = false
    scrolledSinceInteract = false
    onSettle()
  }
  const handleScroll = () => {
    if (!userScrolling) return
    scrolledSinceInteract = true
    clearPending()
    timer = setTimeout(flushSettle, WHEEL_SCROLL_SETTLE_MS)
  }

  list.addEventListener("pointerdown", handleUserInteract, { passive: true })
  list.addEventListener("pointerup", handlePointerRelease, { passive: true })
  list.addEventListener("pointercancel", handlePointerRelease, {
    passive: true,
  })
  list.addEventListener("touchstart", handleUserInteract, { passive: true })
  list.addEventListener("wheel", handleUserInteract, { passive: true })
  list.addEventListener("keydown", handleKeyDown)
  list.addEventListener("scroll", handleScroll, { passive: true })
  list.addEventListener("scrollend", flushSettle, { passive: true })

  return {
    clearUserScroll,
    unsubscribe: () => {
      clearUserScroll()
      list.removeEventListener("pointerdown", handleUserInteract)
      list.removeEventListener("pointerup", handlePointerRelease)
      list.removeEventListener("pointercancel", handlePointerRelease)
      list.removeEventListener("touchstart", handleUserInteract)
      list.removeEventListener("wheel", handleUserInteract)
      list.removeEventListener("keydown", handleKeyDown)
      list.removeEventListener("scroll", handleScroll)
      list.removeEventListener("scrollend", flushSettle)
    },
  }
}

function TimeWheelColumn({
  column,
  label,
  focusKey,
  options,
  selectedKey,
  isDisabled,
  isReadOnly,
  isInvalid,
  onPick,
}: {
  readonly column: WheelColumnKind
  readonly label: string
  readonly focusKey: string
  readonly options: readonly WheelOption[]
  readonly selectedKey: string | undefined
  readonly isDisabled?: boolean
  readonly isReadOnly?: boolean
  readonly isInvalid?: boolean
  readonly onPick: (key: string) => void
}) {
  const listRef = useRef<HTMLDivElement | null>(null)
  const clearUserScrollRef = useRef<() => void>(() => {})
  const hasPositionedRef = useRef(false)
  const prevOptionsLengthRef = useRef(options.length)

  const scrollToOption = useCallback(
    (option: HTMLElement, behavior: ScrollBehavior) => {
      const list = listRef.current
      if (!list || list.clientHeight <= 0) return false
      clearUserScrollRef.current()
      const targetTop = getWheelCenteredTop(list, option)
      if (Math.abs(list.scrollTop - targetTop) <= 1) return true
      if (typeof list.scrollTo === "function") {
        list.scrollTo({ top: targetTop, behavior })
      } else {
        list.scrollTop = targetTop
      }
      return true
    },
    [],
  )

  const syncSelected = useEffectEvent((behavior: ScrollBehavior) => {
    const list = listRef.current
    if (!list || !selectedKey) return false
    const escapedKey = selectedKey
      .replaceAll("\\", "\\\\")
      .replaceAll('"', '\\"')
    const option = list.querySelector<HTMLElement>(
      `[data-wheel-key="${escapedKey}"]`,
    )
    if (!option) return false
    return scrollToOption(option, behavior)
  })

  useEffect(() => {
    const cardinalityChanged = prevOptionsLengthRef.current !== options.length
    prevOptionsLengthRef.current = options.length
    if (!selectedKey) {
      hasPositionedRef.current = true
      return
    }
    const isInitial = !hasPositionedRef.current
    if (isInitial || cardinalityChanged) {
      if (syncSelected("instant")) {
        hasPositionedRef.current = true
      }
      return
    }
    // Defer post-mount selection centering by two frames so it runs after
    // React Aria's synchronous onFocus scrollTop restore and scrollIntoView rAF.
    // "auto" delegates smoothness to CSS scroll-smooth motion-reduce:scroll-auto.
    let innerFrameId: number | undefined
    const frameId = requestAnimationFrame(() => {
      innerFrameId = requestAnimationFrame(() => {
        syncSelected("auto")
      })
    })
    return () => {
      cancelAnimationFrame(frameId)
      if (innerFrameId !== undefined) cancelAnimationFrame(innerFrameId)
    }
  }, [selectedKey, options.length])

  const handleSettle = useEffectEvent(() => {
    const list = listRef.current
    if (!list || isDisabled || isReadOnly) return
    if (selectedKey && !hasPositionedRef.current) return
    const nearest = findNearestEnabledWheelOption(list)
    if (!nearest) return
    if (nearest.key !== selectedKey) {
      onPick(nearest.key)
      return
    }
    scrollToOption(nearest.element, "auto")
  })

  useEffect(() => {
    const list = listRef.current
    if (!list) return
    const { clearUserScroll, unsubscribe } = subscribeWheelScrollSettle(
      list,
      handleSettle,
    )
    clearUserScrollRef.current = clearUserScroll

    // React Aria ListBox populates option DOM nodes asynchronously via
    // CollectionBuilder; observe DOM insertion and first non-zero layout so
    // the initial selected row centers before paint without a scroll jump.
    let mutationObserver: MutationObserver | undefined
    let resizeObserver: ResizeObserver | undefined
    const disconnectObservers = () => {
      mutationObserver?.disconnect()
      resizeObserver?.disconnect()
    }
    const tryInitialPosition = () => {
      if (hasPositionedRef.current) {
        disconnectObservers()
        return
      }
      if (syncSelected("instant")) {
        hasPositionedRef.current = true
        disconnectObservers()
      }
    }

    tryInitialPosition()
    if (!hasPositionedRef.current) {
      if (typeof MutationObserver !== "undefined") {
        mutationObserver = new MutationObserver(tryInitialPosition)
        mutationObserver.observe(list, { childList: true })
      }
      if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver(tryInitialPosition)
        resizeObserver.observe(list)
      }
    }

    return () => {
      clearUserScrollRef.current = () => {}
      unsubscribe()
      disconnectObservers()
    }
  }, [])

  return (
    <ListBox
      ref={listRef}
      aria-label={label}
      data-slot="time-wheel-column"
      data-column={column}
      data-focus-key={focusKey}
      data-readonly={isReadOnly ? "" : undefined}
      data-invalid={isInvalid ? "" : undefined}
      data-base-ui-swipe-ignore="y"
      selectionMode="single"
      disallowEmptySelection
      orientation="vertical"
      selectedKeys={selectedKey ? [selectedKey] : []}
      onSelectionChange={(keys) => {
        if (isDisabled || isReadOnly || keys === "all") return
        const [first] = keys
        if (typeof first === "string") onPick(first)
      }}
      className={cn(
        "relative z-10 flex h-55 min-w-14 flex-col overflow-y-auto overscroll-contain scroll-smooth px-0.5 py-22 outline-none snap-y snap-mandatory motion-reduce:scroll-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        column === "period" && "min-w-16",
      )}
    >
      {options.map((option) => (
        <ListBoxItem
          key={option.key}
          id={option.key}
          data-wheel-key={option.key}
          data-adaptive-focus={`${focusKey}-wheel-${column}-${option.key}`}
          isDisabled={option.disabled}
          textValue={option.label}
          className={cn(
            "flex h-11 shrink-0 cursor-default items-center justify-center rounded-md px-2 text-base font-normal text-foreground/70 tabular-nums outline-none select-none transition-colors duration-150 motion-reduce:transition-none data-hovered:text-foreground data-focus-visible:ring-2 data-focus-visible:ring-ring data-focus-visible:ring-inset data-disabled:cursor-not-allowed data-disabled:opacity-25 aria-selected:font-semibold aria-selected:text-foreground",
            !option.disabled && "snap-center",
          )}
        >
          {option.label}
        </ListBoxItem>
      ))}
    </ListBox>
  )
}

function WheelSeparator() {
  return (
    <span
      aria-hidden="true"
      className="relative z-10 text-base font-medium text-muted-foreground select-none"
    >
      :
    </span>
  )
}

function TimeWheel({
  value,
  onChange,
  className,
  focusKey = "time",
  isDisabled,
  isReadOnly,
  isRequired,
  isInvalid,
  "aria-label": label = "Time wheel",
  minValue,
  maxValue,
  minuteStep,
  allowedIntervals,
  isTimeUnavailable,
  hourCycle,
  granularity,
  ...aria
}: TimeControlProps) {
  const { locale } = useLocale()
  const formatters = useMemo(
    () => createWheelFormatters(hourCycle, locale),
    [hourCycle, locale],
  )
  const compiled = useMemo(
    () =>
      compileTimeConstraint({
        minValue,
        maxValue,
        minuteStep,
        allowedIntervals,
        isTimeUnavailable,
        granularity,
      }),
    [
      allowedIntervals,
      granularity,
      isTimeUnavailable,
      maxValue,
      minValue,
      minuteStep,
    ],
  )
  const locked = Boolean(isDisabled || isReadOnly)
  const model = useMemo(
    () =>
      buildTimeWheelModel({
        value,
        compiled,
        formatters,
        locked,
      }),
    [compiled, formatters, locked, value],
  )

  const handlePick = useCallback(
    (column: WheelColumnKind, key: string) => {
      const next = model.resolvePick(column, key)
      if (next && (!value || next.compare(value) !== 0)) {
        onChange(next)
      }
    },
    [model, onChange, value],
  )

  return (
    <div
      {...aria}
      role="group"
      aria-label={aria["aria-labelledby"] ? undefined : label}
      data-slot="time-wheel"
      data-disabled={isDisabled ? "" : undefined}
      data-readonly={isReadOnly ? "" : undefined}
      data-invalid={isInvalid ? "" : undefined}
      data-required={isRequired ? "" : undefined}
      data-base-ui-swipe-ignore="y"
      className={cn(
        "relative inline-flex w-full items-center justify-center rounded-lg border border-input bg-background px-2 select-none data-invalid:border-destructive",
        className,
      )}
    >
      <div
        aria-hidden="true"
        data-slot="time-wheel-highlight"
        className="pointer-events-none absolute inset-x-1.5 top-1/2 h-11 -translate-y-1/2 rounded-md bg-accent/70 ring-1 ring-border/60"
      />
      <div className="flex w-full items-center justify-center gap-0.5 [mask-image:linear-gradient(to_bottom,transparent_0%,black_28%,black_72%,transparent_100%)]">
        {model.columns.map((spec) => (
          <Fragment key={spec.column}>
            {spec.separatorBefore && <WheelSeparator />}
            <TimeWheelColumn
              column={spec.column}
              label={spec.label}
              focusKey={focusKey}
              options={spec.options}
              selectedKey={spec.selectedKey}
              isDisabled={isDisabled}
              isReadOnly={isReadOnly}
              isInvalid={isInvalid}
              onPick={(key) => handlePick(spec.column, key)}
            />
          </Fragment>
        ))}
      </div>
    </div>
  )
}

type TimeViewBound = "start" | "end"

interface TimeViewBinding extends TimeConstraint {
  readonly value: Time | null
  readonly onChange: (time: Time | null, finish?: boolean) => void
  readonly resetKey: number
  readonly isDisabled?: boolean
  readonly isReadOnly?: boolean
  readonly isRequired?: boolean
  readonly isInvalid?: boolean
  readonly focusKey?: string
  readonly "aria-label"?: string
  readonly finishOnOptionSelect?: boolean
}

export type TimeViewBindings =
  | { readonly kind: "single"; readonly binding: TimeViewBinding }
  | {
      readonly kind: "range"
      readonly start: TimeViewBinding
      readonly end: TimeViewBinding
    }

const TimeViewContext = createContext<TimeViewBindings | null>(null)

export function TimeViewProvider({
  bindings,
  children,
}: {
  readonly bindings: TimeViewBindings
  readonly children: ReactNode
}) {
  return <TimeViewContext value={bindings}>{children}</TimeViewContext>
}

export function useTimeViewBinding({
  rules,
  allowedIntervals,
  isTimeUnavailable,
  value,
  onChange,
  resetKey,
  isDisabled,
  isReadOnly,
  isRequired,
  isInvalid,
  focusKey,
  "aria-label": ariaLabel,
  finishOnOptionSelect = true,
}: {
  readonly rules: TimeRules
  readonly allowedIntervals?: readonly TimeInterval[]
  readonly isTimeUnavailable?: (time: Time) => boolean
  readonly value: Time | null
  readonly onChange: (time: Time | null, finish: boolean) => void
  readonly resetKey: number
  readonly isDisabled?: boolean
  readonly isReadOnly?: boolean
  readonly isRequired?: boolean
  readonly isInvalid?: boolean
  readonly focusKey?: string
  readonly "aria-label"?: string
  readonly finishOnOptionSelect?: boolean
}): TimeViewBinding {
  const { minValue, maxValue, minuteStep, granularity, hourCycle } = rules
  const effectiveUnavailable =
    isTimeUnavailable !== undefined
      ? isTimeUnavailable
      : rules.isTimeUnavailable
  const handleChange = useCallback(
    (time: Time | null, finish = false) => {
      if (time && value && time.compare(value) === 0) return
      onChange(time, finish)
    },
    [onChange, value],
  )
  return useMemo<TimeViewBinding>(
    () => ({
      minValue,
      maxValue,
      minuteStep,
      granularity,
      hourCycle,
      allowedIntervals,
      isTimeUnavailable: effectiveUnavailable,
      value,
      onChange: handleChange,
      resetKey,
      isDisabled,
      isReadOnly,
      isRequired,
      isInvalid,
      focusKey,
      "aria-label": ariaLabel,
      finishOnOptionSelect,
    }),
    [
      allowedIntervals,
      ariaLabel,
      effectiveUnavailable,
      finishOnOptionSelect,
      focusKey,
      granularity,
      handleChange,
      hourCycle,
      isDisabled,
      isInvalid,
      isReadOnly,
      isRequired,
      maxValue,
      minValue,
      minuteStep,
      resetKey,
      value,
    ],
  )
}

function useBoundTimeView(bound?: TimeViewBound): TimeViewBinding {
  const bindings = use(TimeViewContext)
  if (!bindings) {
    throw new Error("Time view parts require an owning time picker.")
  }
  if (bindings.kind === "single") {
    return bindings.binding
  }
  return bound === "end" ? bindings.end : bindings.start
}

export function TimeViewField({
  bound,
  ...props
}: TimeViewProps & { readonly bound?: TimeViewBound }) {
  const {
    resetKey,
    finishOnOptionSelect: _finish,
    onChange,
    ...control
  } = useBoundTimeView(bound)
  const handleChange = useCallback(
    (time: Time | null) => onChange(time, false),
    [onChange],
  )
  return (
    <TimeFieldControl
      key={resetKey}
      {...control}
      {...props}
      onChange={handleChange}
    />
  )
}

function TimeViewOptions({
  bound,
  layout,
  ...props
}: TimeOptionsViewProps & {
  readonly bound?: TimeViewBound
  readonly layout: "grid" | "stack"
}) {
  const { resetKey, finishOnOptionSelect, onChange, ...control } =
    useBoundTimeView(bound)
  const handleChange = useCallback(
    (time: Time | null) => onChange(time, Boolean(finishOnOptionSelect)),
    [finishOnOptionSelect, onChange],
  )
  return (
    <TimeOptions
      key={resetKey}
      {...control}
      {...props}
      layout={layout}
      onChange={handleChange}
    />
  )
}

export function TimeViewSlots(
  props: TimeOptionsViewProps & { readonly bound?: TimeViewBound },
) {
  return <TimeViewOptions {...props} layout="grid" />
}

export function TimeViewList(
  props: TimeOptionsViewProps & { readonly bound?: TimeViewBound },
) {
  return <TimeViewOptions {...props} layout="stack" />
}

export function TimeViewWheel({
  bound,
  ...props
}: TimeWheelViewProps & { readonly bound?: TimeViewBound }) {
  const {
    resetKey,
    finishOnOptionSelect: _finish,
    onChange,
    ...control
  } = useBoundTimeView(bound)
  const handleChange = useCallback(
    (time: Time | null) => onChange(time, false),
    [onChange],
  )
  return (
    <TimeWheel key={resetKey} {...control} {...props} onChange={handleChange} />
  )
}
