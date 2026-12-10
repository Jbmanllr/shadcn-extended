"use client"

import {
  createContext,
  use,
  useMemo,
  type AriaAttributes,
  type ComponentType,
  type FocusEvent,
  type Ref,
} from "react"
import type { Popover as PopoverPrimitive } from "@base-ui/react/popover"

import type {
  PickerShellActionsHandle,
  PickerShellProps,
} from "@/components/ui/picker-shell"
import type {
  SelectionCommitMode,
  SelectionCommitOpenChangeDetails,
  SelectionCommitSelectOptions,
  StagedDismissPolicy,
} from "@/components/ui/selection-commit"
import type {
  TimePickerActionsContextValue,
  TimePickerConfigContextValue,
  TimePickerExternalEnterDetails,
  TimePickerRootBaseProps,
  TimePickerSelectOptions,
  TimeSlotDescriptor,
} from "@/components/ui/time-picker-base"
import { warnDevOnce, type EdgeDirection } from "@/lib/runtime-primitives"
import {
  formatTimeValue,
  resolveTimeParts,
  type TimeGranularity,
  type TimeValue,
} from "@systheme/time/format"
import type { ColumnGoal, TimeGrid } from "@systheme/time/grid"
import {
  normalizeTimeRangeValue,
  type CompleteTimeRange,
  type TimeRangeBound,
  type TimeRangeDurationPolicy,
  type TimeRangeGridSet,
  type TimeRangeParts,
  type TimeRangePickerLabels,
  type TimeRangeValue,
} from "@systheme/time/range"

export const NOOP = () => {}
export const warnedTimeRangeMisuse = new Set<string>()

export type { TimeRangeBound, TimeRangeDurationPolicy, TimeRangeParts }
export type TimeRangePickerActionsHandle = PickerShellActionsHandle
export type TimeRangeFormatDurationFn = (
  durationSeconds: number,
  granularity: TimeGranularity,
) => string

/** Descriptor passed to custom `Slots` and `List` **Time View** render callbacks inside a **Time Range** picker. */
export interface TimeRangeSlotDescriptor extends TimeSlotDescriptor {
  /** True when this **Time Slot** matches the active range start (`from`). */
  readonly isRangeStart: boolean
  /** True when this **Time Slot** falls strictly between `from` and `to`. */
  readonly isRangeMiddle: boolean
  /** True when this **Time Slot** matches the active range end (`to`). */
  readonly isRangeEnd: boolean
  /** True when this **Time Slot** falls on the next calendar day (`+1d`) in an overnight range or **Overnight Window**. */
  readonly isNextDay: boolean
  /** Computed duration in seconds from `from` to this slot when valid; otherwise `null`. */
  readonly durationSeconds: number | null
  /** Formatted duration label (e.g. `"1 h 30 min"`) when `durationSeconds` is non-null. */
  readonly durationLabel: string | null
}

export function maybeWarnStagedWithoutApply(
  cfg: Pick<TimeRangeStaticConfig, "dismissPolicy" | "componentName">,
  mode: SelectionCommitMode,
  hasBody: boolean,
  applyCount: number,
) {
  if (
    mode === "staged" &&
    cfg.dismissPolicy !== "commit" &&
    hasBody &&
    applyCount === 0
  ) {
    warnDevOnce(
      warnedTimeRangeMisuse,
      `${cfg.componentName}:staged-without-apply`,
      `[systheme] ${cfg.componentName} is running in commitMode="staged" without a mounted Apply button (and dismissPolicy !== "commit"). Mount ${cfg.componentName}Apply or switch dismissPolicy="commit".`,
    )
  }
}

export function formatBoundKey(raw: Parameters<typeof resolveTimeParts>[0]) {
  const parts = resolveTimeParts(raw)
  return parts !== null ? formatTimeValue(parts, "second") : undefined
}

export function useNormalizedTimeRange(value: TimeRangeValue | undefined) {
  const from = value?.from ?? null
  const to = value?.to ?? null
  return useMemo(() => normalizeTimeRangeValue({ from, to }), [from, to])
}

export interface ExternalPartialState {
  readonly baseFrom: string | null
  readonly baseTo: string | null
  readonly range: Exclude<TimeRangeValue, null>
}

export interface PartialBlurErrorState {
  readonly baseFrom: string | null
  readonly baseTo: string | null
}

export interface BoundValidityOwnershipStore {
  readonly subscribe: (listener: () => void) => () => void
  readonly getFromOwnerSnapshot: () => HTMLInputElement | null
  readonly getToOwnerSnapshot: () => HTMLInputElement | null
  readonly set: (
    fromOwner: HTMLInputElement | null,
    toOwner: HTMLInputElement | null,
  ) => void
}

export function createBoundValidityOwnershipStore(): BoundValidityOwnershipStore {
  let fromOwner: HTMLInputElement | null = null
  let toOwner: HTMLInputElement | null = null
  const listeners = new Set<() => void>()
  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getFromOwnerSnapshot: () => fromOwner,
    getToOwnerSnapshot: () => toOwner,
    set(
      nextFromOwner: HTMLInputElement | null,
      nextToOwner: HTMLInputElement | null,
    ) {
      if (fromOwner === nextFromOwner && toOwner === nextToOwner) return
      fromOwner = nextFromOwner
      toOwner = nextToOwner
      for (const listener of [...listeners]) {
        listener()
      }
    },
  }
}

export interface TriggerPresenceStore {
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => boolean
  readonly setPresent: (present: boolean) => void
}

export function createTriggerPresenceStore(): TriggerPresenceStore {
  let present = false
  const listeners = new Set<() => void>()
  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getSnapshot: () => present,
    setPresent(nextPresent: boolean) {
      if (present === nextPresent) return
      present = nextPresent
      for (const listener of [...listeners]) {
        listener()
      }
    },
  }
}

export interface TimeRangePickerConfigContextValue
  extends
    TimeRangeGridSet,
    Omit<
      TimePickerConfigContextValue,
      | "labels"
      | "grid"
      | "firstEnabled"
      | "onResolveTypedWallTime"
      | "isTimeNonexistent"
      | "dataSlotPrefix"
      | "bound"
      | "incomplete"
      | "inputTriggerId"
      | "inputValidityMessage"
    > {
  readonly labels: Readonly<Required<TimeRangePickerLabels>>
  readonly ariaLabel: AriaAttributes["aria-label"]
  readonly ariaLabelledBy: AriaAttributes["aria-labelledby"]
  readonly ariaDescribedBy: AriaAttributes["aria-describedby"]
  readonly durationPolicy: TimeRangeDurationPolicy
  readonly dismissPolicy: StagedDismissPolicy
  readonly formatDuration: TimeRangeFormatDurationFn
  readonly getSelectionAnnouncement:
    ((value: TimeRangeValue) => string) | undefined
  readonly defaultFromTriggerId: string
  readonly defaultToTriggerId: string
  readonly defaultFromInputTriggerId: string
  readonly defaultToInputTriggerId: string
}

export type TimeRangeStaticConfig = Omit<
  TimeRangePickerConfigContextValue,
  | "surface"
  | "edge"
  | "hasLiveRegion"
  | "defaultFromTriggerId"
  | "defaultToTriggerId"
  | "defaultFromInputTriggerId"
  | "defaultToInputTriggerId"
>

export interface TimeRangePickerCommittedContextValue {
  readonly committedValue: TimeRangeValue
  readonly committedParts: TimeRangeParts | null
  readonly triggerValue: TimeRangeValue
  readonly open: boolean
  readonly isPartial: boolean
  readonly partialBlurError: boolean
}

export interface TimeRangePickerDisplayContextValue extends Omit<
  TimeRangePickerCommittedContextValue,
  "triggerValue"
> {
  readonly value: TimeRangeValue
  readonly parts: TimeRangeParts | null
  readonly activeBound: TimeRangeBound
  readonly durationSeconds: number | null
  readonly isOvernight: boolean
  readonly isComplete: boolean
  readonly isDirty: boolean
  readonly isEmpty: boolean
  readonly mode: SelectionCommitMode
  readonly canCommit: boolean
  readonly canClear: boolean
  readonly canReset: boolean
  readonly derivedToGrid: TimeGrid
  readonly isFormPartial: boolean
}

export interface TimeRangePickerActionsContextValue extends Pick<
  TimePickerActionsContextValue,
  | "clear"
  | "reset"
  | "commit"
  | "discard"
  | "cancel"
  | "setOpen"
  | "requestClose"
  | "registerPendingInput"
  | "hasRegisteredPendingInputs"
  | "flushPendingInputs"
  | "discardPendingInputs"
> {
  readonly select: (
    next: TimeRangeValue,
    options?: SelectionCommitSelectOptions,
  ) => void
  readonly setValue: (next: TimeRangeValue) => void
  readonly selectBound: (
    bound: TimeRangeBound,
    next: TimeValue,
    options?: TimePickerSelectOptions & {
      readonly source?: "overlay" | "external" | "inline" | undefined
      readonly autoAdvance?: boolean | undefined
    },
  ) => boolean
  readonly setActiveBound: (bound: TimeRangeBound) => void
  readonly advanceToBound: (bound: TimeRangeBound) => void
  readonly applyDuration: (
    durationSeconds: number,
    options?: SelectionCommitSelectOptions,
  ) => boolean
  readonly handleTwoClickSlot: (slotValue: string) => void
  readonly now: (bound?: TimeRangeBound) => void
  readonly getColumnGoal: (bound: TimeRangeBound) => ColumnGoal | null
  readonly setColumnGoal: (
    bound: TimeRangeBound,
    goal: ColumnGoal | null,
  ) => void
  readonly resetColumnGoal: (bound?: TimeRangeBound) => void
  readonly registerFocusTarget: (
    role: "external-input" | "trigger" | "panel",
    element: HTMLElement | null,
    bound?: TimeRangeBound,
  ) => () => void
  readonly registerTriggerId: (
    triggerId: string,
    bound: TimeRangeBound | undefined,
    element: HTMLElement | null,
  ) => () => void
  readonly getLastTriggerElement: () => HTMLElement | null
  readonly registerBoundInputElement: (
    bound: TimeRangeBound,
    container: "external" | "inline",
    element: HTMLInputElement | null,
  ) => () => void
  readonly handleExternalEnter: (
    bound: TimeRangeBound,
    details: TimePickerExternalEnterDetails,
  ) => boolean
  readonly handleExternalBlur: (
    bound: TimeRangeBound,
    event: FocusEvent<HTMLInputElement>,
  ) => void
  readonly registerApplyButton: () => () => void
  readonly registerOverlayBody: () => () => void
  readonly registerTabsAdvanceHandler: (
    fn: ((bound: TimeRangeBound) => void) | null,
  ) => () => void
  readonly getOverlayDraftText: (key: string) => string | null
  readonly setOverlayDraftText: (key: string, text: string | null) => void
  readonly getLiveEffectiveRange: () => TimeRangeValue
  readonly syncBoundValidity: () => void
  readonly subscribeBoundValidity: (listener: () => void) => () => void
  readonly getFromValidityOwnerSnapshot: () => HTMLInputElement | null
  readonly getToValidityOwnerSnapshot: () => HTMLInputElement | null
  readonly subscribeTriggerPresence: (listener: () => void) => () => void
  readonly getTriggerPresenceSnapshot: () => boolean
}

export const TimeRangePickerConfigContext =
  createContext<TimeRangePickerConfigContextValue | null>(null)
export const TimeRangePickerCommittedContext =
  createContext<TimeRangePickerCommittedContextValue | null>(null)
export const TimeRangePickerDisplayContext =
  createContext<TimeRangePickerDisplayContextValue | null>(null)
export const TimeRangePickerActionsContext =
  createContext<TimeRangePickerActionsContextValue | null>(null)

export interface TimeRangeTabsContextValue {
  readonly isInsideTabs: boolean
  readonly registerTabPanel: (
    bound: TimeRangeBound,
    el: HTMLElement | null,
  ) => () => void
  readonly registerTabTrigger: (
    bound: TimeRangeBound,
    el: HTMLElement | null,
  ) => () => void
}

export const TimeRangeTabsContext = createContext<TimeRangeTabsContextValue>(
  Object.freeze({
    isInsideTabs: false,
    registerTabPanel: () => NOOP,
    registerTabTrigger: () => NOOP,
  }),
)
export const TimeRangeTabPanelBoundContext = createContext<
  TimeRangeBound | undefined
>(undefined)

function useRequiredRangeContext<T>(ctx: React.Context<T | null>): T {
  const val = use(ctx)
  if (val === null) {
    throw new Error(
      "TimeRangePicker parts must be used within a TimeRangePicker root.",
    )
  }
  return val
}

export const useTimeRangeConfig = () =>
  useRequiredRangeContext(TimeRangePickerConfigContext)
export const useTimeRangeCommitted = () =>
  useRequiredRangeContext(TimeRangePickerCommittedContext)
export const useTimeRangeDisplay = () =>
  useRequiredRangeContext(TimeRangePickerDisplayContext)
export const useTimeRangeActions = () =>
  useRequiredRangeContext(TimeRangePickerActionsContext)

/** Active state snapshot returned by `useTimeRangePicker()`. */
export interface TimeRangePickerHookState extends Omit<
  TimeRangePickerDisplayContextValue,
  "partialBlurError" | "derivedToGrid"
> {
  readonly surface: string
  readonly edge: EdgeDirection | undefined
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly required: boolean
  readonly invalid: boolean
}

/** Imperative actions returned by `useTimeRangePicker()`. */
export type TimeRangePickerHookActions = Pick<
  TimeRangePickerActionsContextValue,
  | "setValue"
  | "setActiveBound"
  | "applyDuration"
  | "now"
  | "clear"
  | "reset"
  | "commit"
  | "discard"
  | "cancel"
  | "setOpen"
> & {
  readonly select: (
    next: TimeRangeValue,
    options?: SelectionCommitSelectOptions,
  ) => void
  readonly selectBound: (
    bound: TimeRangeBound,
    next: TimeValue,
    options?: SelectionCommitSelectOptions,
  ) => void
}

/** Configuration metadata returned by `useTimeRangePicker()`. */
export type TimeRangePickerHookMeta = Pick<
  TimeRangePickerConfigContextValue,
  | "id"
  | "granularity"
  | "hourCycle"
  | "periodPosition"
  | "format"
  | "formatDuration"
  | "allowOvernight"
  | "durationPolicy"
  | "minDurationSeconds"
  | "maxDurationSeconds"
>

/** Return shape of `useTimeRangePicker()`. */
export interface UseTimeRangePickerResult {
  readonly state: TimeRangePickerHookState
  readonly actions: TimeRangePickerHookActions
  readonly meta: TimeRangePickerHookMeta
}

/** Reads **Time Range**, **Partial Selection**, **Sticky Duration**, and formatting metadata inside a range picker root. */
export function useTimeRangePicker(): UseTimeRangePickerResult {
  const config = useTimeRangeConfig()
  const display = useTimeRangeDisplay()
  const actions = useTimeRangeActions()
  const state = useMemo<TimeRangePickerHookState>(() => {
    const { partialBlurError, derivedToGrid: _, ...rest } = display
    const { surface, edge, disabled, readOnly, required, ariaInvalid } = config
    return {
      ...rest,
      surface,
      edge,
      disabled,
      readOnly,
      required,
      invalid: ariaInvalid || partialBlurError,
    }
  }, [config, display])
  const hookActions = useMemo<TimeRangePickerHookActions>(
    () => ({
      select: (next, opts) =>
        actions.select(next, { close: opts?.close ?? false }),
      selectBound: (bound, next, opts) =>
        actions.selectBound(bound, next, {
          close: opts?.close ?? false,
          autoAdvance: false,
        }),
      setValue: actions.setValue,
      setActiveBound: actions.setActiveBound,
      applyDuration: actions.applyDuration,
      now: actions.now,
      clear: actions.clear,
      reset: actions.reset,
      commit: actions.commit,
      discard: actions.discard,
      cancel: actions.cancel,
      setOpen: actions.setOpen,
    }),
    [actions],
  )
  const meta = useMemo<TimeRangePickerHookMeta>(
    () => ({
      id: config.id,
      granularity: config.granularity,
      hourCycle: config.hourCycle,
      periodPosition: config.periodPosition,
      format: config.format,
      formatDuration: config.formatDuration,
      allowOvernight: config.allowOvernight,
      durationPolicy: config.durationPolicy,
      minDurationSeconds: config.minDurationSeconds,
      maxDurationSeconds: config.maxDurationSeconds,
    }),
    [config],
  )
  return useMemo(
    () => ({ state, actions: hookActions, meta }),
    [hookActions, meta, state],
  )
}

export type TimeRangePickerShellRenderProps<
  TDetails extends SelectionCommitOpenChangeDetails =
    PopoverPrimitive.Root.ChangeEventDetails,
> = PickerShellProps<TimeRangeValue, TDetails>

/** Shared root props inherited by `<TimeRangePicker>` and `<AdaptiveTimeRangePicker>`. */
export interface TimeRangePickerRootBaseProps<
  TDetails extends SelectionCommitOpenChangeDetails =
    PopoverPrimitive.Root.ChangeEventDetails,
> extends Omit<
  TimePickerRootBaseProps<TDetails>,
  | "value"
  | "defaultValue"
  | "resetValue"
  | "onValueChange"
  | "labels"
  | "onCancel"
  | "getSelectionAnnouncement"
  | "name"
  | "inputRef"
  | "shellComponent"
  | "onResolveTypedWallTime"
> {
  /** Controlled **Time Range** (`{ from, to }` or `null`); **Partial Selection** stays internal until completed. */
  readonly value?: TimeRangeValue | undefined
  /** Initial uncontrolled **Time Range** value. */
  readonly defaultValue?: TimeRangeValue | undefined
  /** Baseline **Time Range** restored by **Reset**; falls back to `defaultValue ?? null` when omitted. */
  readonly resetValue?: TimeRangeValue | undefined
  /** Callback fired when a complete **Time Range** (or `null`) commits; return `false` to cancel. */
  readonly onValueChange?:
    ((value: CompleteTimeRange | null) => boolean | void) | undefined
  /** Controlled active bound (`"from"` or `"to"`) inside `Tabs` or bound-aware **Time Views**. */
  readonly activeBound?: TimeRangeBound | undefined
  /** Initial uncontrolled active bound (`"from"` default). */
  readonly defaultActiveBound?: TimeRangeBound | undefined
  /** Callback fired when the active bound switches between `"from"` and `"to"`. */
  readonly onActiveBoundChange?: ((bound: TimeRangeBound) => void) | undefined
  /** Minimum valid duration in seconds between `from` and `to`. Defaults to `1` (`0` allows equal bounds). */
  readonly minDurationSeconds?: number | undefined
  /** Maximum valid duration in seconds between `from` and `to`. */
  readonly maxDurationSeconds?: number | undefined
  /** Allows ranges where `from > to` to cross midnight (`+1d`); implied automatically by an **Overnight Window** (`min > max`). */
  readonly allowOvernight?: boolean | undefined
  /** **Sticky Duration** policy (`"free"` default or `"preserve"` to shift `to` alongside `from`). */
  readonly durationPolicy?: TimeRangeDurationPolicy | undefined
  /** Partial label, announcement, and validation-message overrides. */
  readonly labels?: TimeRangePickerLabels | undefined
  /** Custom duration formatter (e.g. `"1 h 30 min"`). */
  readonly formatDuration?: TimeRangeFormatDurationFn | undefined
  /** Fired when a dirty **Staged Draft** is discarded on cancel or dismissal. */
  readonly onCancel?:
    | ((
        draft: TimeRangeValue,
        details?: SelectionCommitOpenChangeDetails,
      ) => void)
    | undefined
  /** Custom `aria-live` announcement builder for committed **Time Ranges**. */
  readonly getSelectionAnnouncement?:
    ((value: TimeRangeValue) => string) | undefined
  /** Form field name for the committed `from` **Wall Time**. */
  readonly startName?: string | undefined
  /** Form field name for the committed `to` **Wall Time**. */
  readonly endName?: string | undefined
  /** Ref attached to the `from` hidden `<input>`. */
  readonly startInputRef?: Ref<HTMLInputElement> | undefined
  /** Ref attached to the `to` hidden `<input>`. */
  readonly endInputRef?: Ref<HTMLInputElement> | undefined
  readonly "aria-label"?: AriaAttributes["aria-label"]
  readonly "aria-labelledby"?: AriaAttributes["aria-labelledby"]
  readonly "aria-describedby"?: AriaAttributes["aria-describedby"]
  readonly shellComponent?:
    ComponentType<TimeRangePickerShellRenderProps<TDetails>> | undefined
}
