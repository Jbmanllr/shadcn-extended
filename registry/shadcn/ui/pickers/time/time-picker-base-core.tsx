"use client"

import {
  createContext,
  use,
  useCallback,
  useMemo,
  useRef,
  useState,
  type AriaAttributes,
  type ComponentType,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
  type RefObject,
  type UIEvent,
} from "react"
import type { Popover as PopoverPrimitive } from "@base-ui/react/popover"

import {
  PickerFormField,
  PickerShell,
  PickerShellFamilyProvider,
  isAriaInvalidActive,
  makeSyntheticOpenDetails,
  usePickerContainerScope,
  usePickerFormField,
  usePickerShell,
  type PickerContainerKind,
  type PickerShellActionsHandle,
  type PickerShellFamilyConfig,
  type PickerShellOverlayRenderProps,
  type PickerShellProps,
} from "@/components/ui/shadcn-extended/picker-shell"
import {
  IMMEDIATE_COMMIT_DEFAULTS,
  type PendingInputController,
  type SelectionCommitInput,
  type SelectionCommitMode,
  type SelectionCommitOpenChangeDetails,
  type SelectionCommitSelectOptions,
  type SelectionCommitSurfaceKind,
  type StagedDismissPolicy,
} from "@/components/ui/shadcn-extended/selection-commit"
import { isEditableEventTarget } from "@/lib/dom-utils"
import { useIsomorphicLayoutEffect } from "@/lib/react-utils"
import { NOOP, type EdgeDirection } from "@/lib/runtime-primitives"
import {
  areFlatRecordsEqual,
  formatDisplayTime,
  formatTimeSegment,
  formatTimeValue,
  normalizeTimeLocaleCode,
  parseTimeValue,
  resolveLocaleTimeFormat,
  resolveTimeParts,
  resolveTimePickerLabels,
  truncateTimeParts,
  type TimeGranularity,
  type TimeHourCycle,
  type TimeIntlHourCycle,
  type TimeLocale,
  type TimeParts,
  type TimePeriod,
  type TimePeriodPosition,
  type TimePickerLabels,
  type TimeValue,
} from "@shadcn-extended/time/format"
import {
  createTimeGrid,
  firstEnabledTime,
  nearestEnabledTime,
  type ColumnGoal,
  type TimeDisabledPredicate,
  type TimeGrid,
} from "@shadcn-extended/time/grid"

export interface TimePickerScrollBodyProps {
  readonly className?: string | undefined
  readonly onScroll?: ((event: UIEvent<HTMLDivElement>) => void) | undefined
  readonly children?: ReactNode | undefined
}

export type TimePickerScrollBodyAdapter =
  ComponentType<TimePickerScrollBodyProps>

export function DefaultScrollBodyAdapter({
  children,
}: TimePickerScrollBodyProps) {
  return <>{children}</>
}

export { isEditableEventTarget }

const activeViewPointerDiscardEntries = new WeakMap<
  Document,
  { readonly target: Element; readonly cleanup: () => void }
>()

export function consumeActiveViewPointerDiscardTarget(
  target: Element | null,
): boolean {
  if (target === null) {
    return false
  }
  const doc = target.ownerDocument
  if (doc === null || doc === undefined) {
    return false
  }
  const active = activeViewPointerDiscardEntries.get(doc)
  if (active === undefined || active.target !== target) {
    return false
  }
  active.cleanup()
  return true
}

// A Surface Swap can detach the pressed option before the document gets pointerup.
export function timeViewOptionRef(node: HTMLElement | null) {
  if (node === null) return
  return () => {
    consumeActiveViewPointerDiscardTarget(node)
  }
}

export function preventPendingInputBlurOnViewMouseDown(
  event: {
    readonly defaultPrevented: boolean
    readonly button: number
    readonly currentTarget?: Element | null | undefined
    preventDefault: () => void
  },
  disabled: boolean,
  hasRegisteredPendingInputs: (() => boolean) | undefined,
): boolean {
  if (
    disabled ||
    event.defaultPrevented ||
    event.button !== 0 ||
    hasRegisteredPendingInputs?.() === false
  ) {
    return false
  }
  if (
    typeof document !== "undefined" &&
    isEditableEventTarget(document.activeElement)
  ) {
    event.preventDefault()
    const target = event.currentTarget
    const doc = target?.ownerDocument ?? document
    if (target != null && doc != null) {
      activeViewPointerDiscardEntries.get(doc)?.cleanup()
      const cleanup = () => {
        if (typeof doc.removeEventListener === "function") {
          doc.removeEventListener("mouseup", cleanup, true)
          doc.removeEventListener("pointerup", cleanup, true)
          doc.removeEventListener("pointercancel", cleanup, true)
        }
        if (activeViewPointerDiscardEntries.get(doc)?.cleanup === cleanup) {
          activeViewPointerDiscardEntries.delete(doc)
        }
      }
      activeViewPointerDiscardEntries.set(doc, { target, cleanup })
      if (typeof doc.addEventListener === "function") {
        doc.addEventListener("mouseup", cleanup, true)
        doc.addEventListener("pointerup", cleanup, true)
        doc.addEventListener("pointercancel", cleanup, true)
      }
    }
    return true
  }
  return false
}

export function shouldIgnorePickerKeyEvent(event: {
  readonly currentTarget: HTMLElement
  readonly target: EventTarget | null
}): boolean {
  if (
    event.target !== null &&
    typeof Node !== "undefined" &&
    event.target instanceof Node &&
    !event.currentTarget.contains(event.target)
  ) {
    return true
  }
  return isEditableEventTarget(event.target)
}

export function readCurrentWallTimeParts(
  getNow?: (() => TimeParts | TimeValue) | undefined,
): TimeParts {
  if (getNow !== undefined) {
    const raw = getNow()
    const resolved = resolveTimeParts(raw)
    if (resolved !== null) {
      return resolved
    }
  }
  const now = new Date()
  return {
    hour: now.getHours(),
    minute: now.getMinutes(),
    second: now.getSeconds(),
  }
}

export type TimePickerFormatFn = (value: TimeValue | TimeParts) => string

export interface TimePickerSegmentFormatFn {
  (segment: "period", value: TimePeriod): string
  (segment: "hour" | "minute" | "second", value: number): string
}

export type TimePickerResolveTypedWallTimeFn = (
  parts: TimeParts,
  rawText: string,
) => TimeParts | null | "reject"

export interface TimePickerConfigContextValue {
  readonly id: string | undefined
  readonly granularity: TimeGranularity
  readonly hourCycle: TimeHourCycle
  readonly intlHourCycle: TimeIntlHourCycle
  readonly periodPosition: TimePeriodPosition
  readonly locale: TimeLocale | undefined
  readonly localeCode: string | undefined
  readonly labels: Readonly<Required<TimePickerLabels>>
  readonly grid: TimeGrid
  readonly firstEnabled: TimeParts | null
  readonly surface: string
  readonly edge: EdgeDirection | undefined
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly required: boolean
  readonly ariaInvalid: boolean
  readonly ariaLabel?: AriaAttributes["aria-label"]
  readonly ariaLabelledBy?: AriaAttributes["aria-labelledby"]
  readonly ariaDescribedBy?: AriaAttributes["aria-describedby"]
  readonly closeOnSelect: boolean
  readonly format: TimePickerFormatFn
  readonly formatSegment: TimePickerSegmentFormatFn
  readonly getNow: (() => TimeParts | TimeValue) | undefined
  readonly onInvalidInput: ((rawText: string) => void) | undefined
  readonly onResolveTypedWallTime?: TimePickerResolveTypedWallTimeFn | undefined
  readonly scrollBodyAdapter: TimePickerScrollBodyAdapter
  readonly componentName: string
  readonly hasLiveRegion: boolean
  readonly isTimeNonexistent?: ((parts: TimeParts) => boolean) | undefined
  readonly dataSlotPrefix?: string | undefined
  readonly bound?: "from" | "to" | undefined
  readonly incomplete?: boolean | undefined
  readonly inputTriggerId?: string | undefined
  readonly inputValidityMessage?: string | undefined
  readonly form?: string | undefined
  readonly canOwnInputValidity?: boolean | undefined
  readonly inputValidityOwner?: HTMLInputElement | null | undefined
}

export interface TimePickerExternalEnterDetails {
  readonly valid: boolean
  readonly applied: boolean
  readonly nextCanonical: TimeValue
  readonly event: KeyboardEvent<HTMLInputElement>
}

export interface TimePickerSelectOptions extends SelectionCommitSelectOptions {
  readonly suppressAnnouncement?: boolean | undefined
  readonly preserveColumnGoal?: boolean | undefined
  readonly preservePendingInputs?: boolean | undefined
}

export interface TimePickerSetOpenOptions {
  readonly triggerId?: string | undefined
}

export interface TimePickerActionsContextValue {
  readonly select: (
    next: TimeValue,
    options?: TimePickerSelectOptions,
  ) => boolean | void
  readonly setValue: (next: TimeValue) => void
  readonly commitExternalValue: (next: TimeValue) => boolean | void
  readonly now: () => void
  readonly clear: () => void
  readonly reset: () => void
  readonly commit: () => boolean
  readonly discard: () => void
  readonly cancel: () => void
  readonly setOpen: (
    nextOpen: boolean,
    options?: TimePickerSetOpenOptions,
  ) => void
  readonly requestClose: (dismissKey?: globalThis.KeyboardEvent) => void
  readonly announceValue: (value: TimeValue) => void
  readonly announceText: (text: string) => void
  readonly getColumnGoal: () => ColumnGoal | null
  readonly setColumnGoal: (goal: ColumnGoal | null) => void
  readonly resetColumnGoal: () => void
  readonly registerPendingInput: (
    controller: PendingInputController,
  ) => () => void
  readonly hasRegisteredPendingInputs?: (() => boolean) | undefined
  readonly flushPendingInputs: () => boolean
  readonly discardPendingInputs: () => void
  readonly registerFocusTarget: (
    role: "external-input" | "trigger" | "panel",
    element: HTMLElement | null,
  ) => () => void
  readonly syncProxyDomValue: (canonical: string) => void
  readonly syncInputValidity?: (() => void) | undefined
  readonly onConfirm?: (() => boolean) | undefined
  readonly onExternalEnter?:
    ((details: TimePickerExternalEnterDetails) => boolean) | undefined
  readonly onExternalBlur?:
    ((event: FocusEvent<HTMLInputElement>) => void) | undefined
  readonly registerInputElement?:
    ((element: HTMLInputElement | null) => () => void) | undefined
  readonly getOverlayDraftText?: ((key: string) => string | null) | undefined
  readonly setOverlayDraftText?:
    ((key: string, text: string | null) => void) | undefined
  readonly hasTriggerStore?: TimePickerStore<boolean> | undefined
}

export interface TimePickerCommittedContextValue {
  readonly committedValue: TimeValue
  readonly committedParts: TimeParts | null
  readonly open: boolean
}

export interface TimePickerDisplayContextValue {
  readonly displayValue: TimeValue
  readonly displayParts: TimeParts | null
  readonly isDirty: boolean
  readonly isEmpty: boolean
  readonly mode: SelectionCommitMode
  readonly canCommit: boolean
  readonly canClear: boolean
  readonly canReset: boolean
}

export const TimePickerConfigContext =
  createContext<TimePickerConfigContextValue | null>(null)

export const TimePickerActionsContext =
  createContext<TimePickerActionsContextValue | null>(null)

export const TimePickerCommittedContext =
  createContext<TimePickerCommittedContextValue | null>(null)

export const TimePickerDisplayContext =
  createContext<TimePickerDisplayContextValue | null>(null)

export const TimePickerContainerContext =
  createContext<PickerContainerKind>("external")

function useRequiredTimeContext<T>(ctx: React.Context<T | null>): T {
  const value = use(ctx)
  if (value === null) {
    throw new Error("TimePicker parts must be used within a TimePicker root.")
  }
  return value
}

export function useTimePickerConfig(): TimePickerConfigContextValue {
  return useRequiredTimeContext(TimePickerConfigContext)
}
export function useTimePickerActions(): TimePickerActionsContextValue {
  return useRequiredTimeContext(TimePickerActionsContext)
}
export function useTimePickerCommitted(): TimePickerCommittedContextValue {
  return useRequiredTimeContext(TimePickerCommittedContext)
}
export function useTimePickerDisplay(): TimePickerDisplayContextValue {
  return useRequiredTimeContext(TimePickerDisplayContext)
}

export function useLatestCallback<TArgs extends readonly unknown[], TResult>(
  fn: ((...args: TArgs) => TResult) | undefined,
): ((...args: TArgs) => TResult) | undefined {
  const ref = useRef(fn)
  useIsomorphicLayoutEffect(() => {
    ref.current = fn
  }, [fn])
  const hasFn = fn !== undefined
  return useMemo(
    () => (hasFn ? (...args: TArgs) => ref.current!(...args) : undefined),
    [hasFn],
  )
}

export function useTimePickerContainer(): PickerContainerKind {
  const container = use(TimePickerContainerContext)
  const scope = usePickerContainerScope()
  return container !== "external" ? container : scope.container
}

export type TimePickerActionsHandle = PickerShellActionsHandle

export type TimePickerShellRenderProps<
  TDetails extends SelectionCommitOpenChangeDetails =
    PopoverPrimitive.Root.ChangeEventDetails,
> = Omit<PickerShellProps<TimeValue, TDetails>, "children"> & {
  readonly children: ReactNode
}

/** Shared root props inherited by `<TimePicker>`. */
export interface TimePickerRootBaseProps<
  TDetails extends SelectionCommitOpenChangeDetails =
    PopoverPrimitive.Root.ChangeEventDetails,
> {
  /** Base DOM identifier propagated to triggers and form-integrated inputs. */
  readonly id?: string | undefined
  /** Controlled canonical 24-hour **Wall Time** (`"HH:mm"` or `"HH:mm:ss"`, or `null`). */
  readonly value?: TimeValue | undefined
  /** Initial uncontrolled **Wall Time** value. */
  readonly defaultValue?: TimeValue | undefined
  /** Baseline **Wall Time** restored by **Reset**; falls back to `defaultValue ?? null` when omitted. */
  readonly resetValue?: TimeValue | undefined
  readonly isControlled?: boolean | undefined
  /** Callback fired when committed **Wall Time** changes; return `false` to cancel. */
  readonly onValueChange?: ((value: TimeValue) => boolean | void) | undefined
  /** Controlled overlay open state. */
  readonly open?: boolean | undefined
  /** Initial uncontrolled overlay open state. */
  readonly defaultOpen?: boolean | undefined
  /** Cancelable open-state change callback. */
  readonly onOpenChange?:
    ((open: boolean, details: TDetails) => void) | undefined
  /** Callback fired after open/close transitions complete. */
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  /** Imperative handle exposing `close()` and `unmount()` overlay actions. */
  readonly actionsRef?: RefObject<TimePickerActionsHandle | null> | undefined
  /** Popover modal behavior (`true`, `false`, or `"trap-focus"`). */
  readonly modal?: PopoverPrimitive.Root.Props["modal"]
  /** Controlled active trigger id when sharing one picker across multiple triggers. */
  readonly triggerId?: string | null | undefined
  /** Initial uncontrolled trigger id. */
  readonly defaultTriggerId?: string | null | undefined
  /** Finest selectable **Time Granularity** (`"hour"`, `"minute"`, or `"second"`). Defaults to `"minute"`. */
  readonly granularity?: TimeGranularity | undefined
  /** Display **Hour Cycle** (`12` or `24`); defaults to the resolved `locale` convention. */
  readonly hourCycle?: TimeHourCycle | undefined
  /** Hour step interval anchored at `00:00:00`. Defaults to `1`. */
  readonly hourStep?: number | undefined
  /** Minute step interval anchored at `00`. Defaults to `1`. */
  readonly minuteStep?: number | undefined
  /** Second step interval anchored at `00`. Defaults to `1`. */
  readonly secondStep?: number | undefined
  /** Inclusive lower **Wall Time** bound (`min > max` defines an **Overnight Window**). */
  readonly min?: TimeValue | TimeParts | undefined
  /** Inclusive upper **Wall Time** bound (`min > max` defines an **Overnight Window**). */
  readonly max?: TimeValue | TimeParts | undefined
  /** Predicate disabling individual **Wall Time** entries across every **Time View**. */
  readonly isTimeDisabled?: TimeDisabledPredicate | undefined
  /** BCP-47 locale tag or `{ code }` descriptor for **Hour Cycle** and `AM`/`PM` labels. */
  readonly locale?: TimeLocale | undefined
  /** Partial label and validation-message overrides. */
  readonly labels?: TimePickerLabels | undefined
  /** Custom display formatter receiving canonical `"HH:mm[:ss]"` and decomposed `TimeParts`. */
  readonly format?: ((value: string, parts: TimeParts) => string) | undefined
  /** **Selection Commit** policy (`"immediate" | "staged"` or per-Surface map). */
  readonly commitMode?: SelectionCommitInput | undefined
  readonly defaultCommitMode?:
    | SelectionCommitMode
    | Readonly<Record<SelectionCommitSurfaceKind, SelectionCommitMode>>
    | undefined
  /** Policy governing dirty **Staged Draft** dismissal (`"discard" | "commit" | "prevent"`). */
  readonly dismissPolicy?: StagedDismissPolicy | undefined
  /** Whether picking an item in `"immediate"` mode closes the overlay. Defaults to `true`. */
  readonly closeOnSelect?: boolean | undefined
  /** Whether confirming via `<Apply>` closes the overlay. Defaults to `true`. */
  readonly closeOnCommit?: boolean | undefined
  /** Fired when a dirty **Staged Draft** is discarded on cancel or dismissal. */
  readonly onCancel?:
    | ((draft: TimeValue, details?: SelectionCommitOpenChangeDetails) => void)
    | undefined
  /** Fired when `dismissPolicy="prevent"` blocks dismissal of a dirty **Staged Draft**. */
  readonly onDirtyDismissAttempt?:
    ((details: SelectionCommitOpenChangeDetails) => void) | undefined
  /** Callback fired when an edited `Input` **Time View** blurs or submits invalid text. */
  readonly onInvalidInput?: ((rawText: string) => void) | undefined
  readonly onResolveTypedWallTime?: TimePickerResolveTypedWallTimeFn | undefined
  /** Clock provider used by `<Now>` and dynamic presets. */
  readonly getNow?: (() => TimeParts | TimeValue) | undefined
  /** Custom `aria-live` announcement builder for committed selections. */
  readonly getSelectionAnnouncement?: ((value: TimeValue) => string) | undefined
  readonly enableLiveRegion?: boolean | undefined
  /** Form field name serialized from committed canonical **Wall Time**. */
  readonly name?: string | undefined
  /** Associates the committed-value proxy with an explicit `<form id>`. */
  readonly form?: string | undefined
  /** Ref attached to the committed-value hidden `<input>`. */
  readonly inputRef?: Ref<HTMLInputElement> | undefined
  /** Disables all triggers, inputs, and **Time Views**. */
  readonly disabled?: boolean | undefined
  /** Prevents selection edits while keeping triggers and inputs focusable. */
  readonly readOnly?: boolean | undefined
  /** Marks the field required for `<form>` validation and **Clear** availability. */
  readonly required?: boolean | undefined
  readonly "aria-label"?: AriaAttributes["aria-label"]
  readonly "aria-labelledby"?: AriaAttributes["aria-labelledby"]
  readonly "aria-describedby"?: AriaAttributes["aria-describedby"]
  readonly "aria-invalid"?: AriaAttributes["aria-invalid"]
  readonly surface?: string | undefined
  readonly edge?: EdgeDirection | undefined
  readonly renderOverlay?:
    ((props: PickerShellOverlayRenderProps<TDetails>) => ReactNode) | undefined
  readonly shellComponent?:
    ComponentType<TimePickerShellRenderProps<TDetails>> | undefined
  readonly scrollBodyAdapter?: TimePickerScrollBodyAdapter | undefined
  readonly componentName?: string | undefined
  readonly children?: ReactNode | undefined
}

function isTimeEmpty(value: TimeValue): boolean {
  return value === null || value === ""
}

export interface TimePickerStore<T> {
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => T
  readonly getServerSnapshot: () => T
}

/** Root-owned scalar state. Only the parts reading a snapshot subscribe to it. */
export function useTimePickerStore<T>(
  initial: T,
  delivery: "snapshot" | "live",
): TimePickerStore<T> & { readonly set: (next: T) => void } {
  const [store] = useState(() => {
    let current = initial
    const listeners = new Set<() => void>()
    return {
      subscribe(listener: () => void) {
        listeners.add(listener)
        return () => {
          listeners.delete(listener)
        }
      },
      getSnapshot: () => current,
      getServerSnapshot: () => initial,
      set(next: T) {
        if (current === next) return
        current = next
        // A snapshot fixes the recipients even when a listener unsubscribes another.
        for (const listener of delivery === "snapshot"
          ? [...listeners]
          : listeners) {
          listener()
        }
      },
    }
  })
  return store
}

export function useStabilizedFlatRecord<T extends object>(
  record: T | undefined,
): Readonly<T> | undefined {
  const [stabilized, setStabilized] = useState<Readonly<T> | undefined>(() =>
    record === undefined ? undefined : Object.freeze({ ...record }),
  )

  if (
    !areFlatRecordsEqual(
      stabilized as Readonly<Record<string, unknown>> | undefined,
      record as Readonly<Record<string, unknown>> | undefined,
    )
  ) {
    const next = record === undefined ? undefined : Object.freeze({ ...record })
    setStabilized(next)
    return next
  }

  return stabilized
}

export function useStabilizedFlatLabels<T extends object>(
  labels: T | undefined,
  resolve: (input: T | undefined) => Readonly<Required<T>>,
): Readonly<Required<T>> {
  const stabilized = useStabilizedFlatRecord(labels)
  return useMemo(
    () => resolve(stabilized as T | undefined),
    [resolve, stabilized],
  )
}

interface TimeOverlayLifecycle {
  readonly onBeforeOpen: (triggerId?: string) => void
  readonly onAfterClose: () => void
}

export type RegisterTimeOverlayLifecycle = (
  lifecycle: TimeOverlayLifecycle,
) => () => void

// The inputs live inside the shell, while the root coordinates open changes.
// Ranges also manage the active bound and register their own lifecycle.
export function useTimeInputLifecycle(
  registerLifecycle: RegisterTimeOverlayLifecycle,
  flushPendingInputs: () => boolean,
  resetColumnGoal: () => void,
) {
  useIsomorphicLayoutEffect(
    () =>
      registerLifecycle({
        onBeforeOpen() {
          flushPendingInputs()
          resetColumnGoal()
        },
        onAfterClose: resetColumnGoal,
      }),
    [registerLifecycle, flushPendingInputs, resetColumnGoal],
  )
}

export function useTimeOverlayOpenState<
  TDetails extends SelectionCommitOpenChangeDetails,
>({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  actionsRef,
  disabled,
  readOnly,
}: {
  readonly open: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    ((open: boolean, details: TDetails) => void) | undefined
  readonly actionsRef?: RefObject<TimePickerActionsHandle | null> | undefined
  readonly disabled: boolean
  readonly readOnly: boolean
}) {
  const isOpenControlled = openProp !== undefined
  const [internalOpen, setInternalOpen] = useState(defaultOpen)
  const open = isOpenControlled ? openProp : internalOpen
  const openRef = useRef(open)
  const prevOpenRef = useRef(open)
  const handledControlledOpenRef = useRef(false)
  const controlledOpenSeqRef = useRef(0)
  const internalActionsRef = useRef<TimePickerActionsHandle | null>(null)
  const effectiveActionsRef = actionsRef ?? internalActionsRef
  const lifecycleRef = useRef<TimeOverlayLifecycle | null>(null)
  const registerLifecycle = useCallback<RegisterTimeOverlayLifecycle>(
    (lifecycle) => {
      lifecycleRef.current = lifecycle
      return () => {
        if (lifecycleRef.current === lifecycle) lifecycleRef.current = null
      }
    },
    [],
  )
  const latestRef = useRef({
    onOpenChange,
    disabledOrReadOnly: disabled || readOnly,
  })
  useIsomorphicLayoutEffect(() => {
    latestRef.current = {
      onOpenChange,
      disabledOrReadOnly: disabled || readOnly,
    }
  })

  useIsomorphicLayoutEffect(() => {
    const prevOpen = prevOpenRef.current
    prevOpenRef.current = open
    openRef.current = open
    if (!isOpenControlled) {
      return
    }
    if (prevOpen === true && open === false) {
      handledControlledOpenRef.current = false
      lifecycleRef.current?.onAfterClose()
    } else if (prevOpen === false && open === true) {
      if (handledControlledOpenRef.current) {
        handledControlledOpenRef.current = false
      } else {
        lifecycleRef.current?.onBeforeOpen(undefined)
      }
    }
  }, [isOpenControlled, open])

  const handleOpenChange = useCallback(
    (nextOpen: boolean, details: TDetails) => {
      latestRef.current.onOpenChange?.(nextOpen, details)
      if (nextOpen && !details.isCanceled) {
        const trigger = (
          details as unknown as { readonly trigger?: { readonly id?: string } }
        ).trigger
        if (isOpenControlled) {
          handledControlledOpenRef.current = true
          const seq = ++controlledOpenSeqRef.current
          queueMicrotask(() => {
            if (controlledOpenSeqRef.current === seq && !openRef.current) {
              handledControlledOpenRef.current = false
            }
          })
        }
        lifecycleRef.current?.onBeforeOpen(
          typeof trigger?.id === "string" && trigger.id.length > 0
            ? trigger.id
            : undefined,
        )
      }
    },
    [isOpenControlled],
  )

  const handleAfterOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (!isOpenControlled) {
        openRef.current = nextOpen
        setInternalOpen(nextOpen)
        if (!nextOpen) {
          lifecycleRef.current?.onAfterClose()
        }
      }
    },
    [isOpenControlled],
  )

  const setOpenImperative = useCallback(
    (nextOpen: boolean, options?: TimePickerSetOpenOptions) => {
      if (nextOpen) {
        if (latestRef.current.disabledOrReadOnly || openRef.current) {
          return
        }
        const details = makeSyntheticOpenDetails<TDetails>()
        const triggerId = options?.triggerId
        if (typeof triggerId === "string" && triggerId.length > 0) {
          const triggerEl =
            typeof document !== "undefined"
              ? document.getElementById(triggerId)
              : null
          ;(
            details as unknown as {
              trigger?: Element | { readonly id: string } | undefined
            }
          ).trigger = triggerEl ?? { id: triggerId }
        }
        handleOpenChange(true, details)
        if (!details.isCanceled && !isOpenControlled) {
          openRef.current = true
          setInternalOpen(true)
        }
        return
      }
      if (!openRef.current) {
        return
      }
      if (effectiveActionsRef.current !== null) {
        effectiveActionsRef.current.close()
        return
      }
      const details = makeSyntheticOpenDetails<TDetails>()
      handleOpenChange(false, details)
      if (!details.isCanceled && !isOpenControlled) {
        openRef.current = false
        setInternalOpen(false)
        lifecycleRef.current?.onAfterClose()
      }
    },
    [effectiveActionsRef, handleOpenChange, isOpenControlled],
  )

  return {
    open,
    effectiveActionsRef,
    registerLifecycle,
    handleOpenChange,
    handleAfterOpenChange,
    setOpenImperative,
  }
}

export function useTimeLocaleFormatting({
  locale: localeProp,
  hourCycle: hourCycleProp,
  granularity,
  format: formatProp,
}: {
  readonly locale: TimeLocale | undefined
  readonly hourCycle: TimeHourCycle | undefined
  readonly granularity: TimeGranularity
  readonly format: ((value: string, parts: TimeParts) => string) | undefined
}): {
  readonly locale: TimeLocale | undefined
  readonly localeCode: string | undefined
  readonly hourCycle: TimeHourCycle
  readonly intlHourCycle: TimeIntlHourCycle
  readonly periodPosition: TimePeriodPosition
  readonly format: TimePickerFormatFn
  readonly formatSegment: TimePickerSegmentFormatFn
} {
  const localeCode = normalizeTimeLocaleCode(localeProp)
  const locale: TimeLocale | undefined = localeCode
  const resolved = useMemo(
    () => resolveLocaleTimeFormat(locale, hourCycleProp),
    [hourCycleProp, locale],
  )
  const format = useCallback<TimePickerFormatFn>(
    (input) => {
      const parts = resolveTimeParts(input)
      if (parts === null) {
        return ""
      }
      return formatProp !== undefined
        ? formatProp(formatTimeValue(parts, granularity), parts)
        : formatDisplayTime(parts, {
            granularity,
            hourCycle: resolved.hourCycle,
            locale,
          })
    },
    [formatProp, granularity, locale, resolved.hourCycle],
  )
  const formatSegment = useCallback(
    (
      segment: "hour" | "minute" | "second" | "period",
      val: number | TimePeriod,
    ) =>
      segment === "period"
        ? formatTimeSegment("period", val as TimePeriod, {
            hourCycle: resolved.hourCycle,
            locale,
          })
        : formatTimeSegment(segment, val as number, {
            hourCycle: resolved.hourCycle,
            locale,
          }),
    [locale, resolved.hourCycle],
  ) as TimePickerSegmentFormatFn

  return useMemo(
    () => ({
      locale,
      localeCode,
      hourCycle: resolved.hourCycle,
      intlHourCycle: resolved.intlHourCycle,
      periodPosition: resolved.periodPosition,
      format,
      formatSegment,
    }),
    [
      format,
      formatSegment,
      locale,
      localeCode,
      resolved.hourCycle,
      resolved.intlHourCycle,
      resolved.periodPosition,
    ],
  )
}

type TimePickerStaticConfig = Omit<
  TimePickerConfigContextValue,
  | "surface"
  | "edge"
  | "hasLiveRegion"
  | "getNow"
  | "onInvalidInput"
  | "onResolveTypedWallTime"
>

interface TimePickerBaseInnerProps {
  readonly staticConfig: TimePickerStaticConfig
  readonly getNow: (() => TimeParts | TimeValue) | undefined
  readonly onInvalidInput: ((rawText: string) => void) | undefined
  readonly onResolveTypedWallTime: TimePickerResolveTypedWallTimeFn | undefined
  readonly isControlled: boolean
  readonly defaultValue: TimeValue
  readonly onValueChange: ((value: TimeValue) => boolean | void) | undefined
  readonly name: string | undefined
  readonly form: string | undefined
  readonly inputRef: Ref<HTMLInputElement> | undefined
  readonly setOpenImperative: (
    nextOpen: boolean,
    options?: TimePickerSetOpenOptions,
  ) => void
  readonly registerLifecycle: RegisterTimeOverlayLifecycle
  readonly overlayDraftsRef: RefObject<Map<string, string>>
  readonly shellVetoedRef: RefObject<boolean>
  readonly children: ReactNode | undefined
}

function TimePickerBaseInner({
  staticConfig,
  getNow,
  onInvalidInput,
  onResolveTypedWallTime,
  isControlled,
  defaultValue,
  onValueChange,
  name,
  form,
  inputRef,
  setOpenImperative,
  registerLifecycle,
  overlayDraftsRef,
  shellVetoedRef,
  children,
}: TimePickerBaseInnerProps) {
  const {
    disabled,
    readOnly,
    required,
    ariaInvalid,
    labels,
    grid,
    firstEnabled,
    closeOnSelect,
  } = staticConfig
  const shell = usePickerShell<TimeValue>()
  const { commit } = shell

  const columnGoalRef = useRef<ColumnGoal | null>(null)
  const proxyInputRef = useRef<HTMLInputElement | null>(null)
  const focusTargetsRef = useRef<{
    "external-input": HTMLElement | null
    trigger: HTMLElement | null
    panel: HTMLElement | null
  }>({
    "external-input": null,
    trigger: null,
    panel: null,
  })
  const focusTargetRef = useRef<HTMLElement | null>(null)
  const mountedTriggersRef = useRef<Set<HTMLElement>>(new Set())
  const hasTriggerStore = useTimePickerStore(false, "snapshot")
  const refreshFormTargetRef = useRef<() => void>(NOOP)

  const syncResolvedFocusTarget = useCallback(() => {
    const targets = focusTargetsRef.current
    focusTargetRef.current =
      targets["external-input"] ?? targets.trigger ?? targets.panel
    refreshFormTargetRef.current()
  }, [])

  const registerFocusTarget = useCallback(
    (
      role: "external-input" | "trigger" | "panel",
      element: HTMLElement | null,
    ) => {
      if (element === null) {
        return NOOP
      }
      focusTargetsRef.current[role] = element
      if (role === "trigger") {
        mountedTriggersRef.current.add(element)
        hasTriggerStore.set(true)
      }
      syncResolvedFocusTarget()
      return () => {
        if (role === "trigger") {
          mountedTriggersRef.current.delete(element)
          hasTriggerStore.set(mountedTriggersRef.current.size > 0)
        }
        if (focusTargetsRef.current[role] === element) {
          focusTargetsRef.current[role] =
            role === "trigger"
              ? (mountedTriggersRef.current.values().next().value ?? null)
              : null
          syncResolvedFocusTarget()
        }
      }
    },
    [syncResolvedFocusTarget, hasTriggerStore],
  )

  const getOverlayDraftText = useCallback(
    (key: string) => overlayDraftsRef.current.get(key) ?? null,
    [overlayDraftsRef],
  )
  const setOverlayDraftText = useCallback(
    (key: string, text: string | null) => {
      if (text === null) overlayDraftsRef.current.delete(key)
      else overlayDraftsRef.current.set(key, text)
    },
    [overlayDraftsRef],
  )
  const resetColumnGoal = useCallback(() => {
    columnGoalRef.current = null
    overlayDraftsRef.current.clear()
  }, [overlayDraftsRef])

  const getColumnGoal = useCallback(() => columnGoalRef.current, [])

  const setColumnGoal = useCallback((goal: ColumnGoal | null) => {
    columnGoalRef.current = goal
  }, [])

  const syncProxyDomValue = useCallback((canonical: string) => {
    const latest = latestRef.current
    if (latest.isControlled || (latest.open && latest.mode === "staged")) {
      return
    }
    if (proxyInputRef.current !== null) {
      proxyInputRef.current.value = canonical
    }
  }, [])

  const liveCommittedValueRef = useRef<TimeValue>(commit.state.committedValue)
  const latestRef = useRef({
    disabled,
    readOnly,
    required,
    grid,
    getNow,
    onValueChange,
    isControlled,
    open: shell.state.open,
    committedValue: commit.state.committedValue,
    displayValue: commit.state.value,
    resetValue: commit.state.resetValue,
    canClear: commit.state.canClear,
    canReset: commit.state.canReset,
    canCommit: commit.state.canCommit,
    isDirty: commit.state.isDirty,
    mode: commit.state.mode,
    closeOnSelect,
    setOpenImperative,
  })

  useIsomorphicLayoutEffect(() => {
    liveCommittedValueRef.current = commit.state.committedValue
    Object.assign(latestRef.current, {
      disabled,
      readOnly,
      required,
      grid,
      getNow,
      onValueChange,
      isControlled,
      open: shell.state.open,
      committedValue: commit.state.committedValue,
      displayValue: commit.state.value,
      resetValue: commit.state.resetValue,
      canClear: commit.state.canClear,
      canReset: commit.state.canReset,
      canCommit: commit.state.canCommit,
      isDirty: commit.state.isDirty,
      mode: commit.state.mode,
      closeOnSelect,
      setOpenImperative,
    })
  })

  const stableGetNow = useLatestCallback(getNow)
  const stableOnInvalidInput = useLatestCallback(onInvalidInput)
  const stableOnResolveTypedWallTime = useLatestCallback(onResolveTypedWallTime)

  useTimeInputLifecycle(
    registerLifecycle,
    shell.actions.flushPendingInputs,
    resetColumnGoal,
  )

  const select = useCallback(
    (next: TimeValue, options?: TimePickerSelectOptions): boolean => {
      const latest = latestRef.current
      if (latest.disabled || latest.readOnly) {
        return false
      }
      if (options?.preserveColumnGoal !== true) {
        columnGoalRef.current = null
      }
      if (options?.preservePendingInputs !== true) {
        shell.actions.discardPendingInputs()
        overlayDraftsRef.current.clear()
      }
      const changed = !Object.is(next, latest.displayValue)
      shellVetoedRef.current = false
      commit.actions.select(next, {
        close: options?.close ?? false,
      })
      if (shellVetoedRef.current) {
        return false
      }
      if (changed && options?.suppressAnnouncement !== true) {
        shell.actions.announceValue(next)
      }
      return true
    },
    [commit.actions, overlayDraftsRef, shell.actions, shellVetoedRef],
  )

  const externalCommitSeqRef = useRef(0)

  const commitExternalValue = useCallback(
    (next: TimeValue): boolean => {
      const latest = latestRef.current
      if (latest.disabled || latest.readOnly) {
        return false
      }
      if (next === null && latest.required) {
        return false
      }
      if (next !== null && parseTimeValue(next) === null) {
        return false
      }
      const changed = !Object.is(next, liveCommittedValueRef.current)
      if (changed) {
        const seq = ++externalCommitSeqRef.current
        const vetoResult = latest.onValueChange?.(next)
        if (vetoResult === false) {
          return false
        }
        if (externalCommitSeqRef.current !== seq) {
          return true
        }
      }
      columnGoalRef.current = null
      shell.actions.setCommittedValue(next)
      if (!latest.isControlled) {
        liveCommittedValueRef.current = next
      }
      if (changed) {
        shell.actions.announceValue(next)
      }
      return true
    },
    [shell.actions],
  )

  const setValue = useCallback(
    (next: TimeValue) => {
      commitExternalValue(next)
    },
    [commitExternalValue],
  )

  const now = useCallback(() => {
    const latest = latestRef.current
    if (latest.disabled || latest.readOnly) {
      return
    }
    const rawParts = readCurrentWallTimeParts(latest.getNow)
    const truncated = truncateTimeParts(rawParts, latest.grid.granularity)
    const snapped = nearestEnabledTime(latest.grid, truncated)
    if (snapped === null) {
      return
    }
    const formatted = formatTimeValue(snapped, latest.grid.granularity)
    select(formatted, { close: false })
  }, [select])

  const clear = useCallback(() => {
    const latest = latestRef.current
    if (latest.disabled || latest.readOnly) {
      return
    }
    const willClear = latest.canClear
    shellVetoedRef.current = false
    commit.actions.clear()
    if (shellVetoedRef.current) {
      return
    }
    columnGoalRef.current = null
    overlayDraftsRef.current.clear()
    if (willClear) {
      shell.actions.announceValue(null)
    }
  }, [commit.actions, overlayDraftsRef, shell.actions, shellVetoedRef])

  const reset = useCallback(() => {
    const latest = latestRef.current
    if (latest.disabled || latest.readOnly) {
      return
    }
    const willReset = latest.canReset
    const target = latest.resetValue
    shellVetoedRef.current = false
    commit.actions.reset()
    if (shellVetoedRef.current) {
      return
    }
    columnGoalRef.current = null
    overlayDraftsRef.current.clear()
    if (willReset) {
      shell.actions.announceValue(target)
    }
  }, [commit.actions, overlayDraftsRef, shell.actions, shellVetoedRef])

  const commitAction = useCallback((): boolean => {
    const latest = latestRef.current
    if (latest.disabled || latest.readOnly) {
      return false
    }
    return commit.actions.commit((committedValue) => {
      columnGoalRef.current = null
      overlayDraftsRef.current.clear()
      shell.actions.announceValue(committedValue)
    })
  }, [commit.actions, overlayDraftsRef, shell.actions])

  const discard = useCallback(() => {
    columnGoalRef.current = null
    overlayDraftsRef.current.clear()
    commit.actions.discard()
  }, [commit.actions, overlayDraftsRef])

  const cancel = useCallback(() => {
    columnGoalRef.current = null
    overlayDraftsRef.current.clear()
    commit.actions.cancel()
  }, [commit.actions, overlayDraftsRef])

  const setOpen = useCallback(
    (nextOpen: boolean, options?: TimePickerSetOpenOptions) => {
      latestRef.current.setOpenImperative(nextOpen, options)
    },
    [],
  )

  const formController = usePickerFormField<TimeValue>({
    form,
    isControlled,
    defaultValue,
    emptyValue: null,
    fallbackElementRef: focusTargetRef,
    resetCommittedValue: shell.actions.setCommittedValue,
    discardPendingInputs: shell.actions.discardPendingInputs,
    onFormReset: ({ isControlled: controlled, initialDefaultValue }) => {
      const latest = latestRef.current
      columnGoalRef.current = null
      if (controlled) {
        commit.actions.discard()
        if (proxyInputRef.current !== null) {
          proxyInputRef.current.value = latest.committedValue ?? ""
        }
        return
      }
      if (proxyInputRef.current !== null) {
        proxyInputRef.current.value = initialDefaultValue ?? ""
      }
    },
  })

  useIsomorphicLayoutEffect(() => {
    refreshFormTargetRef.current = formController.refreshFormTarget
  }, [formController.refreshFormTarget])

  const configValue = useMemo<TimePickerConfigContextValue>(
    () => ({
      ...staticConfig,
      surface: shell.state.surface,
      edge: shell.state.edge,
      getNow: stableGetNow,
      onInvalidInput: stableOnInvalidInput,
      onResolveTypedWallTime: stableOnResolveTypedWallTime,
      hasLiveRegion: shell.meta.hasLiveRegion,
    }),
    [
      shell.meta.hasLiveRegion,
      shell.state.edge,
      shell.state.surface,
      stableGetNow,
      stableOnInvalidInput,
      stableOnResolveTypedWallTime,
      staticConfig,
    ],
  )

  const familyConfig = useMemo<PickerShellFamilyConfig>(
    () => ({
      slotPrefix: "time-picker",
      partAttrName: "data-time-picker-part",
      disabled,
      readOnly,
      ariaInvalid,
      labels,
      nowDisabled: firstEnabled === null,
      onApply: commitAction,
      onClear: clear,
      onReset: reset,
      onCancel: cancel,
      onNow: now,
      registerFocusTarget,
    }),
    [
      ariaInvalid,
      cancel,
      clear,
      commitAction,
      disabled,
      firstEnabled,
      labels,
      now,
      readOnly,
      registerFocusTarget,
      reset,
    ],
  )

  const actionsValue = useMemo<TimePickerActionsContextValue>(
    () => ({
      select,
      setValue,
      commitExternalValue,
      now,
      clear,
      reset,
      commit: commitAction,
      discard,
      cancel,
      setOpen,
      requestClose: shell.actions.requestClose,
      announceValue: shell.actions.announceValue,
      announceText: shell.actions.announceText,
      getColumnGoal,
      setColumnGoal,
      resetColumnGoal,
      registerPendingInput: shell.actions.registerPendingInput,
      hasRegisteredPendingInputs: shell.actions.hasRegisteredPendingInputs,
      flushPendingInputs: shell.actions.flushPendingInputs,
      discardPendingInputs: shell.actions.discardPendingInputs,
      registerFocusTarget,
      syncProxyDomValue,
      getOverlayDraftText,
      setOverlayDraftText,
      hasTriggerStore,
    }),
    [
      cancel,
      clear,
      commitAction,
      commitExternalValue,
      discard,
      getColumnGoal,
      getOverlayDraftText,
      now,
      registerFocusTarget,
      reset,
      resetColumnGoal,
      select,
      setColumnGoal,
      setOpen,
      setOverlayDraftText,
      setValue,
      shell.actions.announceText,
      shell.actions.announceValue,
      shell.actions.discardPendingInputs,
      shell.actions.flushPendingInputs,
      shell.actions.hasRegisteredPendingInputs,
      shell.actions.registerPendingInput,
      shell.actions.requestClose,
      syncProxyDomValue,
      hasTriggerStore,
    ],
  )

  const committedParts = useMemo(
    () => parseTimeValue(commit.state.committedValue),
    [commit.state.committedValue],
  )

  const committedValue = useMemo<TimePickerCommittedContextValue>(
    () => ({
      committedValue: commit.state.committedValue,
      committedParts,
      open: shell.state.open,
    }),
    [commit.state.committedValue, committedParts, shell.state.open],
  )

  const displayParts = useMemo(
    () => parseTimeValue(commit.state.value),
    [commit.state.value],
  )

  const displayValue = useMemo<TimePickerDisplayContextValue>(
    () => ({
      displayValue: commit.state.value,
      displayParts,
      isDirty: commit.state.isDirty,
      isEmpty: commit.state.isEmpty,
      mode: commit.state.mode,
      canCommit: commit.state.canCommit,
      canClear: commit.state.canClear,
      canReset: commit.state.canReset,
    }),
    [
      commit.state.canClear,
      commit.state.canCommit,
      commit.state.canReset,
      commit.state.isDirty,
      commit.state.isEmpty,
      commit.state.mode,
      commit.state.value,
      displayParts,
    ],
  )

  return (
    <PickerShellFamilyProvider family={familyConfig}>
      <TimePickerConfigContext value={configValue}>
        <TimePickerActionsContext value={actionsValue}>
          <TimePickerCommittedContext value={committedValue}>
            <TimePickerDisplayContext value={displayValue}>
              <TimePickerContainerContext value="external">
                {children}
                <PickerFormField
                  controller={formController}
                  name={name}
                  form={form}
                  value={commit.state.committedValue ?? ""}
                  disabled={disabled}
                  readOnly={readOnly}
                  required={required}
                  inheritFieldName
                  proxyRef={proxyInputRef}
                  inputRef={inputRef}
                  focusTargetRef={focusTargetRef}
                  dataSlot="time-picker-field"
                />
              </TimePickerContainerContext>
            </TimePickerDisplayContext>
          </TimePickerCommittedContext>
        </TimePickerActionsContext>
      </TimePickerConfigContext>
    </PickerShellFamilyProvider>
  )
}

export function TimePickerRootBase<
  TDetails extends SelectionCommitOpenChangeDetails =
    PopoverPrimitive.Root.ChangeEventDetails,
>(props: TimePickerRootBaseProps<TDetails>) {
  const isControlled = props.isControlled ?? Object.hasOwn(props, "value")
  const {
    id,
    value,
    defaultValue = null,
    resetValue,
    onValueChange,
    open: openProp,
    defaultOpen = false,
    onOpenChange,
    onOpenChangeComplete,
    actionsRef,
    modal,
    triggerId,
    defaultTriggerId,
    granularity = "minute",
    hourCycle: hourCycleProp,
    hourStep,
    minuteStep,
    secondStep,
    min,
    max,
    isTimeDisabled,
    locale: localeProp,
    labels: labelsProp,
    format: formatProp,
    commitMode,
    defaultCommitMode = IMMEDIATE_COMMIT_DEFAULTS,
    dismissPolicy = "discard",
    closeOnSelect = true,
    closeOnCommit = true,
    onCancel,
    onDirtyDismissAttempt,
    onInvalidInput,
    onResolveTypedWallTime,
    getNow,
    getSelectionAnnouncement,
    enableLiveRegion = false,
    name,
    form,
    inputRef,
    disabled = false,
    readOnly = false,
    required = false,
    "aria-label": ariaLabel,
    "aria-labelledby": ariaLabelledBy,
    "aria-describedby": ariaDescribedBy,
    "aria-invalid": ariaInvalidProp,
    surface = "popover",
    edge,
    renderOverlay,
    shellComponent,
    scrollBodyAdapter = DefaultScrollBodyAdapter,
    componentName = "TimePicker",
    children,
  } = props

  const ariaInvalid = isAriaInvalidActive(ariaInvalidProp)
  const overlayDraftsRef = useRef<Map<string, string>>(new Map())
  const shellVetoedRef = useRef(false)
  const stableOnValueChange = useLatestCallback(onValueChange)
  const handleShellValueChange = useCallback(
    (next: TimeValue): boolean | void => {
      const result = stableOnValueChange?.(next)
      if (result === false) {
        shellVetoedRef.current = true
        return false
      }
      return result
    },
    [stableOnValueChange],
  )

  const openState = useTimeOverlayOpenState<TDetails>({
    open: openProp,
    defaultOpen,
    onOpenChange,
    actionsRef,
    disabled,
    readOnly,
  })

  const fmt = useTimeLocaleFormatting({
    locale: localeProp,
    hourCycle: hourCycleProp,
    granularity,
    format: formatProp,
  })

  const stabilizedLabels = useStabilizedFlatLabels(
    labelsProp,
    resolveTimePickerLabels,
  )

  const resolvedMinParts = resolveTimeParts(min)
  const resolvedMaxParts = resolveTimeParts(max)
  const minKey =
    resolvedMinParts !== null
      ? formatTimeValue(resolvedMinParts, "second")
      : undefined
  const maxKey =
    resolvedMaxParts !== null
      ? formatTimeValue(resolvedMaxParts, "second")
      : undefined

  const grid = useMemo(
    () =>
      createTimeGrid({
        granularity,
        hourStep,
        minuteStep,
        secondStep,
        min: minKey,
        max: maxKey,
        isTimeDisabled,
      }),
    [
      granularity,
      hourStep,
      isTimeDisabled,
      maxKey,
      minKey,
      minuteStep,
      secondStep,
    ],
  )

  const firstEnabled = useMemo(() => firstEnabledTime(grid), [grid])

  const isDraftValid = useCallback(
    (draft: TimeValue): boolean => {
      if (draft === null || draft === "") {
        return !required
      }
      return parseTimeValue(draft) !== null
    },
    [required],
  )

  const staticConfig = useMemo<TimePickerStaticConfig>(
    () => ({
      id,
      granularity,
      hourCycle: fmt.hourCycle,
      intlHourCycle: fmt.intlHourCycle,
      periodPosition: fmt.periodPosition,
      locale: fmt.locale,
      localeCode: fmt.localeCode,
      labels: stabilizedLabels,
      grid,
      firstEnabled,
      disabled,
      readOnly,
      required,
      ariaInvalid,
      ariaLabel,
      ariaLabelledBy,
      ariaDescribedBy,
      closeOnSelect,
      format: fmt.format,
      formatSegment: fmt.formatSegment,
      scrollBodyAdapter,
      componentName,
      form,
    }),
    [
      ariaDescribedBy,
      ariaInvalid,
      ariaLabel,
      ariaLabelledBy,
      closeOnSelect,
      componentName,
      disabled,
      firstEnabled,
      fmt,
      form,
      granularity,
      grid,
      id,
      readOnly,
      required,
      scrollBodyAdapter,
      stabilizedLabels,
    ],
  )

  const innerTree = (
    <TimePickerBaseInner
      staticConfig={staticConfig}
      getNow={getNow}
      onInvalidInput={onInvalidInput}
      onResolveTypedWallTime={onResolveTypedWallTime}
      isControlled={isControlled}
      defaultValue={defaultValue}
      onValueChange={onValueChange}
      name={name}
      form={form}
      inputRef={inputRef}
      setOpenImperative={openState.setOpenImperative}
      registerLifecycle={openState.registerLifecycle}
      overlayDraftsRef={overlayDraftsRef}
      shellVetoedRef={shellVetoedRef}
    >
      {children}
    </TimePickerBaseInner>
  )

  const shellProps: TimePickerShellRenderProps<TDetails> = {
    id,
    surface,
    edge,
    value,
    defaultValue,
    resetValue,
    isControlled,
    emptyValue: null,
    onValueChange: handleShellValueChange,
    open: openState.open,
    onOpenChange: openState.handleOpenChange,
    onOpenChangeComplete,
    preventOpen: disabled || readOnly,
    onAfterOpenChange: openState.handleAfterOpenChange,
    actionsRef: openState.effectiveActionsRef,
    modal,
    triggerId,
    defaultTriggerId,
    commitMode,
    defaultCommitMode,
    dismissPolicy,
    isEmpty: isTimeEmpty,
    isDraftValid,
    canClear: !required && !disabled && !readOnly,
    closeOnCommit,
    closeOnSelect,
    onCancel,
    onDirtyDismissAttempt,
    getSelectionAnnouncement,
    enableLiveRegion,
    liveRegionDataSlot: "time-picker-live-region",
    renderOverlay,
    children: innerTree,
  }

  if (shellComponent !== undefined) {
    const ShellComponent = shellComponent
    return <ShellComponent {...shellProps} />
  }

  return <PickerShell<TimeValue, TDetails> {...shellProps} />
}
