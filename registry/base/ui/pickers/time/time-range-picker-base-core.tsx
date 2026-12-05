"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type FocusEvent,
  type ReactNode,
  type Ref,
} from "react"
import type { Popover as PopoverPrimitive } from "@base-ui/react/popover"

import {
  PickerFormField,
  PickerShell,
  usePickerFormField,
  usePickerShell,
  type PickerShellActionsHandle,
  type PickerShellProps,
} from "@/components/ui/picker-shell"
import {
  STAGED_ADAPTED_COMMIT_DEFAULTS,
  type SelectionCommitMode,
  type SelectionCommitOpenChangeDetails,
  type SelectionCommitSelectOptions,
  type StagedDismissPolicy,
} from "@/components/ui/selection-commit"
import {
  TimePickerContainerContext,
  readCurrentWallTimeParts,
  useStabilizedFlatLabels,
  useTimeLocaleFormatting,
  useTimeOverlayOpenState,
  type TimePickerActionsContextValue,
  type TimePickerExternalEnterDetails,
  type TimePickerFormatFn,
  type TimePickerRootBaseProps,
  type TimePickerScrollBodyAdapter,
  type TimePickerScrollBodyProps,
  type TimePickerSegmentFormatFn,
  type TimePickerSelectOptions,
  type TimePickerTriggerAdapter,
  type TimeSlotDescriptor,
} from "@/components/ui/time-picker-base"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"
import { warnDevOnce, type EdgeDirection } from "@/lib/responsive-engine"
import {
  areTimeRangesEqual,
  computeAppliedDurationRange,
  computeValidatedTimeRangeDuration,
  createTimeRangeGridSet,
  deriveTimeRangeToGrid,
  formatDuration,
  formatStickyShiftAnnouncement,
  formatTimeValue,
  isCompleteTimeRangeValid,
  isOvernightTimeRange,
  isTimeRangeEmpty,
  isTimeRangeHalf,
  nearestEnabledTime,
  normalizeTimeRangeValue,
  parseTimeRangeParts,
  resolveBoundRangeTransition,
  resolveExternalRangeEnterAction,
  resolveTimeParts,
  resolveTimeRangePickerLabels,
  resolveTwoClickSlotTransition,
  truncateTimeParts,
  type ColumnGoal,
  type CompleteTimeRange,
  type TimeGranularity,
  type TimeGrid,
  type TimeHourCycle,
  type TimeIntlHourCycle,
  type TimeLocale,
  type TimeParts,
  type TimePeriodPosition,
  type TimeRangeBound,
  type TimeRangeDurationPolicy,
  type TimeRangeGridSet,
  type TimeRangeParts,
  type TimeRangePickerLabels,
  type TimeRangeValue,
  type TimeValue,
} from "@/lib/time-grid"

export const NOOP = () => {}
export const warnedTimeRangeMisuse = new Set<string>()

export type { TimeRangeBound, TimeRangeDurationPolicy, TimeRangeParts }
export type TimeRangePickerActionsHandle = PickerShellActionsHandle
export type TimeRangeFormatDurationFn = (
  durationSeconds: number,
  granularity: TimeGranularity,
) => string

export interface TimeRangeSlotDescriptor extends TimeSlotDescriptor {
  readonly isRangeStart: boolean
  readonly isRangeMiddle: boolean
  readonly isRangeEnd: boolean
  readonly isNextDay: boolean
  readonly durationSeconds: number | null
  readonly durationLabel: string | null
}

function DefaultScrollBodyAdapter({ children }: TimePickerScrollBodyProps) {
  return <>{children}</>
}

export interface TimeRangePickerConfigContextValue extends TimeRangeGridSet {
  readonly id: string | undefined
  readonly granularity: TimeGranularity
  readonly hourCycle: TimeHourCycle
  readonly intlHourCycle: TimeIntlHourCycle
  readonly periodPosition: TimePeriodPosition
  readonly locale: TimeLocale | undefined
  readonly localeCode: string | undefined
  readonly labels: Readonly<Required<TimeRangePickerLabels>>
  readonly durationPolicy: TimeRangeDurationPolicy
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly required: boolean
  readonly ariaInvalid: boolean
  readonly closeOnSelect: boolean
  readonly dismissPolicy: StagedDismissPolicy
  readonly format: TimePickerFormatFn
  readonly formatSegment: TimePickerSegmentFormatFn
  readonly formatDuration: TimeRangeFormatDurationFn
  readonly getNow: (() => TimeParts | TimeValue) | undefined
  readonly getSelectionAnnouncement:
    ((value: TimeRangeValue) => string) | undefined
  readonly onInvalidInput: ((rawText: string) => void) | undefined
  readonly scrollBodyAdapter: TimePickerScrollBodyAdapter
  readonly triggerAdapter: TimePickerTriggerAdapter | undefined
  readonly componentName: string
  readonly surface: string
  readonly edge: EdgeDirection | undefined
  readonly hasLiveRegion: boolean
  readonly defaultFromTriggerId: string
  readonly defaultToTriggerId: string
}

type TimeRangeStaticConfig = Omit<
  TimeRangePickerConfigContextValue,
  | "surface"
  | "edge"
  | "hasLiveRegion"
  | "defaultFromTriggerId"
  | "defaultToTriggerId"
>

export interface TimeRangePickerDisplayContextValue {
  readonly value: TimeRangeValue
  readonly parts: TimeRangeParts | null
  readonly committedValue: TimeRangeValue
  readonly committedParts: TimeRangeParts | null
  readonly open: boolean
  readonly activeBound: TimeRangeBound
  readonly durationSeconds: number | null
  readonly isOvernight: boolean
  readonly isComplete: boolean
  readonly isPartial: boolean
  readonly partialBlurError: boolean
  readonly isDirty: boolean
  readonly isEmpty: boolean
  readonly mode: SelectionCommitMode
  readonly canCommit: boolean
  readonly canClear: boolean
  readonly canReset: boolean
  readonly derivedToGrid: TimeGrid
}

export interface TimeRangePickerActionsContextValue {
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
  ) => void
  readonly setActiveBound: (bound: TimeRangeBound) => void
  readonly advanceToBound: (bound: TimeRangeBound) => void
  readonly applyDuration: (
    durationSeconds: number,
    options?: SelectionCommitSelectOptions,
  ) => boolean
  readonly handleTwoClickSlot: (slotValue: string) => void
  readonly now: (bound?: TimeRangeBound) => void
  readonly clear: () => void
  readonly reset: () => void
  readonly commit: () => boolean
  readonly discard: () => void
  readonly cancel: () => void
  readonly setOpen: (nextOpen: boolean) => void
  readonly requestClose: () => void
  readonly getColumnGoal: (bound: TimeRangeBound) => ColumnGoal | null
  readonly setColumnGoal: (
    bound: TimeRangeBound,
    goal: ColumnGoal | null,
  ) => void
  readonly resetColumnGoal: (bound?: TimeRangeBound) => void
  readonly registerPendingInput: TimePickerActionsContextValue["registerPendingInput"]
  readonly flushPendingInputs: () => boolean
  readonly discardPendingInputs: () => void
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
  readonly registerExternalInputElement: (
    bound: TimeRangeBound,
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
}

const TimeRangePickerConfigContext =
  createContext<TimeRangePickerConfigContextValue | null>(null)
const TimeRangePickerDisplayContext =
  createContext<TimeRangePickerDisplayContextValue | null>(null)
const TimeRangePickerActionsContext =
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

export function useTimeRangeConfig(): TimeRangePickerConfigContextValue {
  return useRequiredRangeContext(TimeRangePickerConfigContext)
}
export function useTimeRangeDisplay(): TimeRangePickerDisplayContextValue {
  return useRequiredRangeContext(TimeRangePickerDisplayContext)
}
export function useTimeRangeActions(): TimeRangePickerActionsContextValue {
  return useRequiredRangeContext(TimeRangePickerActionsContext)
}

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

export interface UseTimeRangePickerResult {
  readonly state: TimeRangePickerHookState
  readonly actions: TimeRangePickerHookActions
  readonly meta: TimeRangePickerHookMeta
}

export function useTimeRangePicker(): UseTimeRangePickerResult {
  const config = useTimeRangeConfig()
  const display = useTimeRangeDisplay()
  const actions = useTimeRangeActions()

  const state = useMemo<TimeRangePickerHookState>(() => {
    const {
      partialBlurError,
      derivedToGrid: _derivedToGrid,
      ...publicDisplay
    } = display
    return {
      ...publicDisplay,
      surface: config.surface,
      edge: config.edge,
      disabled: config.disabled,
      readOnly: config.readOnly,
      required: config.required,
      invalid: config.ariaInvalid || partialBlurError,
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
> {
  readonly value?: TimeRangeValue | undefined
  readonly defaultValue?: TimeRangeValue | undefined
  readonly resetValue?: TimeRangeValue | undefined
  readonly onValueChange?:
    ((value: CompleteTimeRange | null) => void) | undefined
  readonly activeBound?: TimeRangeBound | undefined
  readonly defaultActiveBound?: TimeRangeBound | undefined
  readonly onActiveBoundChange?: ((bound: TimeRangeBound) => void) | undefined
  readonly minDurationSeconds?: number | undefined
  readonly maxDurationSeconds?: number | undefined
  readonly allowOvernight?: boolean | undefined
  readonly durationPolicy?: TimeRangeDurationPolicy | undefined
  readonly labels?: TimeRangePickerLabels | undefined
  readonly formatDuration?: TimeRangeFormatDurationFn | undefined
  readonly onCancel?:
    | ((
        draft: TimeRangeValue,
        details?: SelectionCommitOpenChangeDetails,
      ) => void)
    | undefined
  readonly getSelectionAnnouncement?:
    ((value: TimeRangeValue) => string) | undefined
  readonly startName?: string | undefined
  readonly endName?: string | undefined
  readonly startInputRef?: Ref<HTMLInputElement> | undefined
  readonly endInputRef?: Ref<HTMLInputElement> | undefined
  readonly shellComponent?:
    ComponentType<TimeRangePickerShellRenderProps<TDetails>> | undefined
}

interface TimeRangePickerBaseInnerProps {
  readonly staticConfig: TimeRangeStaticConfig
  readonly isControlled: boolean
  readonly normalizedDefaultValue: TimeRangeValue
  readonly onStrictValueChange:
    ((value: CompleteTimeRange | null) => void) | undefined
  readonly activeBound: TimeRangeBound
  readonly defaultActiveBound: TimeRangeBound
  readonly setActiveBound: (bound: TimeRangeBound) => void
  readonly startName: string | undefined
  readonly endName: string | undefined
  readonly form: string | undefined
  readonly startInputRef: Ref<HTMLInputElement> | undefined
  readonly endInputRef: Ref<HTMLInputElement> | undefined
  readonly controlledTriggerId: string | null | undefined
  readonly setOpenImperative: (nextOpen: boolean) => void
  readonly bindLifecycleHooks: (hooks: {
    readonly onBeforeOpen: (triggerId?: string) => void
    readonly onAfterClose: () => void
  }) => void
  readonly children: ReactNode | undefined
}

function TimeRangePickerBaseInner({
  staticConfig,
  isControlled,
  normalizedDefaultValue,
  onStrictValueChange,
  activeBound,
  defaultActiveBound,
  setActiveBound,
  startName,
  endName,
  form,
  startInputRef,
  endInputRef,
  controlledTriggerId,
  setOpenImperative,
  bindLifecycleHooks,
  children,
}: TimeRangePickerBaseInnerProps) {
  const shell = usePickerShell<TimeRangeValue>()
  const { commit } = shell
  const rootUid = useId()
  const defaultFromTriggerId = `${rootUid}-trigger-from`
  const defaultToTriggerId = `${rootUid}-trigger-to`

  const [externalPartial, setExternalPartial] = useState<TimeRangeValue>(null)
  const externalPartialRef = useRef<TimeRangeValue>(null)
  const [partialBlurError, setPartialBlurError] = useState(false)
  const [overlayBodyMounted, setOverlayBodyMounted] = useState(false)

  const regsRef = useRef({
    stickyDurationSeconds: null as number | null,
    columnGoals: { from: null, to: null } as Record<
      TimeRangeBound,
      ColumnGoal | null
    >,
    externalInputs: { from: null, to: null } as Record<
      TimeRangeBound,
      HTMLInputElement | null
    >,
    focusTargets: {
      "external-input": null,
      trigger: null,
      panel: null,
    } as Record<"external-input" | "trigger" | "panel", HTMLElement | null>,
    triggers: new Map<
      string,
      {
        readonly bound: TimeRangeBound | undefined
        readonly element: HTMLElement
      }
    >(),
    lastTriggerId: null as string | null,
    applyButtonCount: 0,
    overlayBodyCount: 0,
    tabsAdvanceHandler: null as ((bound: TimeRangeBound) => void) | null,
  })
  const startProxyRef = useRef<HTMLInputElement | null>(null)
  const endProxyRef = useRef<HTMLInputElement | null>(null)
  const focusTargetRef = useRef<HTMLElement | null>(null)

  const committedRange = normalizeTimeRangeValue(commit.state.committedValue)
  const draftOrCommitted = normalizeTimeRangeValue(commit.state.value)
  const effectiveRange: TimeRangeValue = shell.state.open
    ? draftOrCommitted
    : commit.state.isDirty
      ? draftOrCommitted
      : (externalPartial ?? committedRange)

  const displayParts = useMemo(
    () => parseTimeRangeParts(effectiveRange),
    [effectiveRange],
  )
  const committedParts = useMemo(
    () => parseTimeRangeParts(committedRange),
    [committedRange],
  )
  const durationSeconds = useMemo(
    () =>
      displayParts?.from != null && displayParts.to != null
        ? computeValidatedTimeRangeDuration(
            staticConfig.rules,
            displayParts.from,
            displayParts.to,
            false,
          )
        : null,
    [displayParts, staticConfig.rules],
  )
  const isOvernight =
    displayParts?.from != null &&
    displayParts.to != null &&
    isOvernightTimeRange(displayParts.from, displayParts.to)
  const isComplete = useMemo(
    () => isCompleteTimeRangeValid(staticConfig.rules, effectiveRange),
    [effectiveRange, staticConfig.rules],
  )
  const isPartial =
    isTimeRangeHalf(effectiveRange) ||
    (externalPartial !== null &&
      effectiveRange !== null &&
      !isCompleteTimeRangeValid(staticConfig.rules, effectiveRange))
  const derivedToGrid = useMemo(
    () => deriveTimeRangeToGrid(staticConfig.rules, displayParts?.from ?? null),
    [displayParts?.from, staticConfig.rules],
  )

  const updateExternalPartial = useCallback((next: TimeRangeValue) => {
    const normalized = normalizeTimeRangeValue(next)
    externalPartialRef.current = normalized
    setExternalPartial(normalized)
    if (normalized === null) {
      setPartialBlurError(false)
    }
  }, [])

  const resetColumnGoal = useCallback((bound?: TimeRangeBound) => {
    if (bound !== undefined) {
      regsRef.current.columnGoals[bound] = null
      return
    }
    regsRef.current.columnGoals.from = null
    regsRef.current.columnGoals.to = null
  }, [])

  const latestSnapshot = {
    cfg: staticConfig,
    derivedToGrid,
    onStrictValueChange,
    effectiveRange,
    committedRange,
    activeBound,
    defaultActiveBound,
    open: shell.state.open,
    commitState: commit.state,
    controlledTriggerId,
    setOpenImperative,
    setActiveBound,
  }
  const latestRef = useRef(latestSnapshot)
  useIsomorphicLayoutEffect(() => {
    latestRef.current = latestSnapshot
  })

  useEffect(() => {
    const hasStart = Boolean(startName)
    const hasEnd = Boolean(endName)
    if (hasStart !== hasEnd) {
      warnDevOnce(
        warnedTimeRangeMisuse,
        `${staticConfig.componentName}:partial-form-names`,
        `[shadcn-extended] ${staticConfig.componentName} received only one of startName/endName. Supply both startName and endName for dual form submission.`,
      )
    }
    if (
      commit.state.mode === "staged" &&
      staticConfig.dismissPolicy !== "commit" &&
      (overlayBodyMounted || !shell.state.hasOverlayContent) &&
      regsRef.current.applyButtonCount === 0
    ) {
      warnDevOnce(
        warnedTimeRangeMisuse,
        `${staticConfig.componentName}:staged-without-apply`,
        `[shadcn-extended] ${staticConfig.componentName} is running in commitMode="staged" without a mounted Apply button (and dismissPolicy !== "commit"). Mount ${staticConfig.componentName}Apply or switch dismissPolicy="commit".`,
      )
    }
  }, [
    commit.state.mode,
    endName,
    overlayBodyMounted,
    shell.state.hasOverlayContent,
    startName,
    staticConfig.componentName,
    staticConfig.dismissPolicy,
  ])

  useIsomorphicLayoutEffect(() => {
    const hasStartInput = regsRef.current.externalInputs.from !== null
    const hasEndInput = regsRef.current.externalInputs.to !== null
    const missingFrom =
      isPartial && (effectiveRange === null || effectiveRange.from === null)
    const missingTo =
      isPartial &&
      (effectiveRange === null || effectiveRange.to === null || !isComplete)
    startProxyRef.current?.setCustomValidity(
      missingFrom && !hasStartInput
        ? staticConfig.labels.incompleteRangeError
        : "",
    )
    endProxyRef.current?.setCustomValidity(
      missingTo && !hasEndInput ? staticConfig.labels.incompleteRangeError : "",
    )
  }, [
    effectiveRange,
    isComplete,
    isPartial,
    staticConfig.labels.incompleteRangeError,
  ])

  useIsomorphicLayoutEffect(() => {
    bindLifecycleHooks({
      onBeforeOpen: (triggerId) => {
        shell.actions.flushPendingInputs()
        resetColumnGoal()
        if (triggerId !== undefined) {
          regsRef.current.lastTriggerId = triggerId
        }
        const matchedBound =
          triggerId === defaultFromTriggerId
            ? "from"
            : triggerId === defaultToTriggerId
              ? "to"
              : triggerId !== undefined
                ? regsRef.current.triggers.get(triggerId)?.bound
                : undefined
        const currentPartial = externalPartialRef.current
        const current = currentPartial ?? latestRef.current.committedRange

        if (matchedBound !== undefined) {
          latestRef.current.setActiveBound(matchedBound)
        } else if (current?.from != null && current.to === null) {
          latestRef.current.setActiveBound("to")
        } else {
          latestRef.current.setActiveBound(latestRef.current.defaultActiveBound)
        }
        if (currentPartial !== null) {
          commit.actions.select(currentPartial, { close: false })
        }
      },
      onAfterClose: () => {
        resetColumnGoal()
        regsRef.current.stickyDurationSeconds = null
      },
    })
  }, [
    bindLifecycleHooks,
    commit.actions,
    defaultFromTriggerId,
    defaultToTriggerId,
    resetColumnGoal,
    shell.actions,
  ])

  const syncProxies = useCallback((from: string, to: string) => {
    if (startProxyRef.current !== null) startProxyRef.current.value = from
    if (endProxyRef.current !== null) endProxyRef.current.value = to
  }, [])

  const actionsValue = useMemo<TimeRangePickerActionsContextValue>(() => {
    const clearTransients = () => {
      resetColumnGoal()
      regsRef.current.stickyDurationSeconds = null
    }
    const syncFocusTarget = () => {
      const t = regsRef.current.focusTargets
      focusTargetRef.current = t["external-input"] ?? t.trigger ?? t.panel
    }
    const announceStickyShift = (nextRange: CompleteTimeRange) => {
      const { cfg } = latestRef.current
      if (cfg.getSelectionAnnouncement !== undefined) {
        shell.actions.announceValue(nextRange)
        return
      }
      shell.actions.announceText(
        formatStickyShiftAnnouncement({
          nextRange,
          rules: cfg.rules,
          granularity: cfg.granularity,
          format: cfg.format,
          formatDuration: cfg.formatDuration,
          rangeSeparator: cfg.labels.rangeSeparator,
          nextDayAnnouncement: cfg.labels.nextDayAnnouncement,
        }),
      )
    }
    const commitExternal = (
      nextRange: TimeRangeValue,
      wasStickyShift: boolean,
    ) => {
      const l = latestRef.current
      const norm = normalizeTimeRangeValue(nextRange)
      const strictNext: CompleteTimeRange | null =
        norm === null
          ? null
          : isCompleteTimeRangeValid(l.cfg.rules, norm)
            ? { from: norm.from, to: norm.to }
            : null
      if (norm !== null && strictNext === null) {
        updateExternalPartial(norm)
        return
      }
      if (strictNext === null && l.cfg.required) return
      updateExternalPartial(null)
      const changed = !areTimeRangesEqual(strictNext, l.committedRange)
      shell.actions.setCommittedValue(strictNext)
      if (changed) {
        l.onStrictValueChange?.(strictNext)
        if (wasStickyShift && strictNext !== null)
          announceStickyShift(strictNext)
        else if (!wasStickyShift) shell.actions.announceValue(strictNext)
      }
    }
    const advanceToBound = (bound: TimeRangeBound) => {
      if (regsRef.current.tabsAdvanceHandler !== null) {
        regsRef.current.tabsAdvanceHandler(bound)
        return
      }
      latestRef.current.setActiveBound(bound)
    }
    const selectBound: TimeRangePickerActionsContextValue["selectBound"] = (
      bound,
      next,
      options,
    ) => {
      const l = latestRef.current
      const { cfg } = l
      if (cfg.disabled || cfg.readOnly) return
      if (options?.preserveColumnGoal !== true) resetColumnGoal(bound)
      const source = options?.source ?? (l.open ? "overlay" : "inline")
      if (source !== "external") shell.actions.discardPendingInputs()

      const res = resolveBoundRangeTransition({
        currentRange: l.effectiveRange,
        bound,
        next,
        rules: cfg.rules,
        durationPolicy: cfg.durationPolicy,
        stickyDurationSeconds: regsRef.current.stickyDurationSeconds,
        granularity: cfg.granularity,
        source,
      })
      regsRef.current.stickyDurationSeconds = res.nextStickyDurationSeconds

      if (source === "external" && !l.open) {
        commitExternal(res.nextRange, res.wasStickyShift)
        return
      }
      if (
        res.nextRange === null ||
        isCompleteTimeRangeValid(cfg.rules, res.nextRange)
      ) {
        updateExternalPartial(null)
      }
      const changed = !areTimeRangesEqual(res.nextRange, l.effectiveRange)
      commit.actions.select(res.nextRange, {
        close: bound === "from" ? false : (options?.close ?? false),
      })
      if (
        res.wasStickyShift &&
        res.nextRange?.from != null &&
        res.nextRange.to != null
      ) {
        announceStickyShift({ from: res.nextRange.from, to: res.nextRange.to })
      } else if (changed && options?.suppressAnnouncement !== true) {
        shell.actions.announceValue(res.nextRange)
      }
      if (
        bound === "from" &&
        options?.autoAdvance === true &&
        res.nextRange?.from != null &&
        (res.nextRange.to === null || res.clearedToByInvalidation)
      ) {
        advanceToBound("to")
      }
    }

    return {
      select: (next, options) => {
        const l = latestRef.current
        if (l.cfg.disabled || l.cfg.readOnly) return
        const norm = normalizeTimeRangeValue(next)
        resetColumnGoal()
        shell.actions.discardPendingInputs()
        if (norm === null || isCompleteTimeRangeValid(l.cfg.rules, norm)) {
          updateExternalPartial(null)
        }
        const changed = !areTimeRangesEqual(norm, l.effectiveRange)
        commit.actions.select(norm, { close: options?.close ?? false })
        if (changed) shell.actions.announceValue(norm)
      },
      setValue: (next) => {
        if (latestRef.current.cfg.disabled || latestRef.current.cfg.readOnly)
          return
        resetColumnGoal()
        commitExternal(next, false)
      },
      selectBound,
      setActiveBound: (bound) => latestRef.current.setActiveBound(bound),
      advanceToBound,
      applyDuration: (targetDur, options) => {
        const l = latestRef.current
        const { cfg } = l
        if (cfg.disabled || cfg.readOnly) return false
        const nextRange = computeAppliedDurationRange({
          currentRange: l.effectiveRange,
          durationSeconds: targetDur,
          rules: cfg.rules,
          granularity: cfg.granularity,
        })
        if (nextRange === null) return false
        regsRef.current.stickyDurationSeconds = targetDur
        resetColumnGoal()
        shell.actions.discardPendingInputs()
        updateExternalPartial(null)
        if (
          !l.open &&
          !l.commitState.isDirty &&
          l.commitState.mode === "immediate"
        ) {
          commitExternal(nextRange, false)
          return true
        }
        commit.actions.select(nextRange, {
          close: options?.close ?? cfg.closeOnSelect,
        })
        shell.actions.announceValue(nextRange)
        return true
      },
      handleTwoClickSlot: (clickedValue) => {
        const l = latestRef.current
        if (l.cfg.disabled || l.cfg.readOnly) return
        const res = resolveTwoClickSlotTransition({
          currentRange: l.effectiveRange,
          clickedValue,
          rules: l.cfg.rules,
          isRangeDisabled: l.cfg.isRangeDisabled,
        })
        if (!res.handled) return
        if (res.resetStickyDuration) {
          regsRef.current.stickyDurationSeconds = null
        }
        if (res.completed || res.nextRange === null) {
          updateExternalPartial(null)
        }
        commit.actions.select(res.nextRange, {
          close: res.completed ? l.cfg.closeOnSelect : false,
        })
      },
      now: (bound) => {
        const l = latestRef.current
        if (l.cfg.disabled || l.cfg.readOnly) return
        const targetBound = bound ?? l.activeBound
        const targetGrid =
          targetBound === "to" ? l.derivedToGrid : l.cfg.fromGrid
        const snapped = nearestEnabledTime(
          targetGrid,
          truncateTimeParts(
            readCurrentWallTimeParts(l.cfg.getNow),
            targetGrid.granularity,
          ),
        )
        if (snapped !== null) {
          selectBound(
            targetBound,
            formatTimeValue(snapped, targetGrid.granularity),
            { close: false, autoAdvance: false },
          )
        }
      },
      clear: () => {
        const l = latestRef.current
        if (l.cfg.disabled || l.cfg.readOnly) return
        clearTransients()
        const hadPartial = externalPartialRef.current !== null
        updateExternalPartial(null)
        commit.actions.clear()
        if (l.commitState.canClear || hadPartial)
          shell.actions.announceValue(null)
      },
      reset: () => {
        const l = latestRef.current
        if (l.cfg.disabled || l.cfg.readOnly) return
        clearTransients()
        updateExternalPartial(null)
        const { canReset, resetValue } = l.commitState
        commit.actions.reset()
        if (canReset) shell.actions.announceValue(resetValue)
      },
      commit: () => {
        const l = latestRef.current
        if (l.cfg.disabled || l.cfg.readOnly) return false
        let committedValue: TimeRangeValue | undefined
        const ok = commit.actions.commit((nextValue) => {
          committedValue = nextValue
        })
        if (ok) {
          resetColumnGoal()
          updateExternalPartial(null)
          if (committedValue !== undefined)
            shell.actions.announceValue(committedValue)
        }
        return ok
      },
      discard: () => {
        clearTransients()
        commit.actions.discard()
      },
      cancel: () => {
        clearTransients()
        commit.actions.cancel()
      },
      setOpen: (nextOpen) => latestRef.current.setOpenImperative(nextOpen),
      requestClose: shell.actions.requestClose,
      getColumnGoal: (bound) => regsRef.current.columnGoals[bound],
      setColumnGoal: (bound, goal) => {
        regsRef.current.columnGoals[bound] = goal
      },
      resetColumnGoal,
      registerPendingInput: shell.actions.registerPendingInput,
      flushPendingInputs: shell.actions.flushPendingInputs,
      discardPendingInputs: shell.actions.discardPendingInputs,
      registerFocusTarget: (role, el, bound) => {
        if (el === null) return NOOP
        const targets = regsRef.current.focusTargets
        if (
          role !== "external-input" ||
          bound !== "to" ||
          targets["external-input"] === null
        ) {
          targets[role] = el
          syncFocusTarget()
        }
        return () => {
          if (targets[role] === el) {
            targets[role] = null
            syncFocusTarget()
          }
        }
      },
      registerTriggerId: (triggerId, bound, el) => {
        if (el === null) return NOOP
        const map = regsRef.current.triggers
        map.set(triggerId, { bound, element: el })
        return () => {
          if (map.get(triggerId)?.element === el) map.delete(triggerId)
        }
      },
      getLastTriggerElement: () => {
        const controlled = latestRef.current.controlledTriggerId
        const id =
          controlled !== undefined ? controlled : regsRef.current.lastTriggerId
        return id === null
          ? null
          : (regsRef.current.triggers.get(id)?.element ??
              (typeof document !== "undefined"
                ? document.getElementById(id)
                : null))
      },
      registerExternalInputElement: (bound, el) => {
        regsRef.current.externalInputs[bound] = el
        return () => {
          if (regsRef.current.externalInputs[bound] === el) {
            regsRef.current.externalInputs[bound] = null
          }
        }
      },
      handleExternalEnter: (bound, details) => {
        if (!details.valid) return false
        const l = latestRef.current
        const action = resolveExternalRangeEnterAction({
          bound,
          nextCanonical: details.nextCanonical,
          currentRange:
            externalPartialRef.current ?? l.effectiveRange ?? l.committedRange,
          rules: l.cfg.rules,
        })
        if (action.kind === "focus-other") {
          const other = regsRef.current.externalInputs[action.otherBound]
          if (other !== null) {
            details.event.preventDefault()
            other.focus()
            return true
          }
          syncProxies("", "")
          return true
        }
        syncProxies(action.from, action.to)
        return true
      },
      handleExternalBlur: (bound, event) => {
        const related = event.relatedTarget as Node | null
        const other =
          regsRef.current.externalInputs[bound === "from" ? "to" : "from"]
        if (related !== null && other?.contains(related)) return
        const current =
          externalPartialRef.current ??
          normalizeTimeRangeValue(latestRef.current.committedRange)
        if (
          current !== null &&
          !isCompleteTimeRangeValid(latestRef.current.cfg.rules, current)
        ) {
          setPartialBlurError(true)
        }
      },
      registerApplyButton: () => {
        const r = regsRef.current
        r.applyButtonCount += 1
        return () => {
          r.applyButtonCount = Math.max(0, r.applyButtonCount - 1)
        }
      },
      registerOverlayBody: () => {
        const r = regsRef.current
        r.overlayBodyCount += 1
        setOverlayBodyMounted(true)
        return () => {
          r.overlayBodyCount = Math.max(0, r.overlayBodyCount - 1)
          if (r.overlayBodyCount === 0) setOverlayBodyMounted(false)
        }
      },
      registerTabsAdvanceHandler: (fn) => {
        const r = regsRef.current
        r.tabsAdvanceHandler = fn
        return () => {
          if (r.tabsAdvanceHandler === fn) r.tabsAdvanceHandler = null
        }
      },
    }
  }, [
    commit.actions,
    resetColumnGoal,
    shell.actions,
    syncProxies,
    updateExternalPartial,
  ])

  const formController = usePickerFormField<TimeRangeValue>({
    form,
    isControlled,
    defaultValue: normalizedDefaultValue,
    emptyValue: null,
    fallbackElementRef: focusTargetRef,
    resetCommittedValue: shell.actions.setCommittedValue,
    discardPendingInputs: shell.actions.discardPendingInputs,
    onFormReset: ({ isControlled: controlled, initialDefaultValue }) => {
      resetColumnGoal()
      regsRef.current.stickyDurationSeconds = null
      updateExternalPartial(null)
      if (controlled) commit.actions.discard()
      const target = controlled
        ? latestRef.current.committedRange
        : initialDefaultValue
      const complete = isCompleteTimeRangeValid(
        latestRef.current.cfg.rules,
        target,
      )
        ? target
        : null
      syncProxies(complete?.from ?? "", complete?.to ?? "")
    },
  })

  const mergedStartProxyRef = useMergedRefs(startProxyRef, startInputRef)
  const mergedEndProxyRef = useMergedRefs(endProxyRef, endInputRef)
  const submittedComplete =
    externalPartial === null &&
    isCompleteTimeRangeValid(staticConfig.rules, committedRange)
      ? committedRange
      : null

  const configValue = useMemo<TimeRangePickerConfigContextValue>(
    () => ({
      ...staticConfig,
      surface: shell.state.surface,
      edge: shell.state.edge,
      hasLiveRegion: shell.meta.hasLiveRegion,
      defaultFromTriggerId,
      defaultToTriggerId,
    }),
    [
      defaultFromTriggerId,
      defaultToTriggerId,
      shell.meta.hasLiveRegion,
      shell.state.edge,
      shell.state.surface,
      staticConfig,
    ],
  )

  const displayValue = useMemo<TimeRangePickerDisplayContextValue>(
    () => ({
      value: effectiveRange,
      parts: displayParts,
      committedValue: committedRange,
      committedParts,
      open: shell.state.open,
      activeBound,
      durationSeconds,
      isOvernight,
      isComplete,
      isPartial,
      partialBlurError,
      isDirty: commit.state.isDirty,
      isEmpty: effectiveRange === null,
      mode: commit.state.mode,
      canCommit: commit.state.canCommit,
      canClear:
        commit.state.canClear ||
        (!staticConfig.required &&
          !staticConfig.disabled &&
          !staticConfig.readOnly &&
          isPartial),
      canReset: commit.state.canReset,
      derivedToGrid,
    }),
    [
      activeBound,
      commit.state,
      committedParts,
      committedRange,
      derivedToGrid,
      displayParts,
      durationSeconds,
      effectiveRange,
      isComplete,
      isOvernight,
      isPartial,
      partialBlurError,
      shell.state.open,
      staticConfig.disabled,
      staticConfig.readOnly,
      staticConfig.required,
    ],
  )

  return (
    <TimeRangePickerConfigContext value={configValue}>
      <TimeRangePickerActionsContext value={actionsValue}>
        <TimeRangePickerDisplayContext value={displayValue}>
          <TimePickerContainerContext value="external">
            {children}
            <PickerFormField
              controller={formController}
              name={startName}
              form={form}
              value={submittedComplete?.from ?? ""}
              disabled={staticConfig.disabled}
              readOnly={staticConfig.readOnly}
              required={staticConfig.required}
              inputRef={mergedStartProxyRef}
              focusTargetRef={focusTargetRef}
              dataSlot="time-range-picker-field-from"
            />
            <PickerFormField
              controller={formController}
              name={endName}
              form={form}
              value={submittedComplete?.to ?? ""}
              disabled={staticConfig.disabled}
              readOnly={staticConfig.readOnly}
              required={staticConfig.required}
              inputRef={mergedEndProxyRef}
              focusTargetRef={focusTargetRef}
              dataSlot="time-range-picker-field-to"
            />
          </TimePickerContainerContext>
        </TimeRangePickerDisplayContext>
      </TimeRangePickerActionsContext>
    </TimeRangePickerConfigContext>
  )
}

export function TimeRangePickerRootBase<
  TDetails extends SelectionCommitOpenChangeDetails =
    PopoverPrimitive.Root.ChangeEventDetails,
>(props: TimeRangePickerRootBaseProps<TDetails>) {
  const isControlled = props.isControlled ?? Object.hasOwn(props, "value")
  const granularity = props.granularity ?? "minute"
  const disabled = props.disabled ?? false
  const readOnly = props.readOnly ?? false
  const required = props.required ?? false
  const ariaInvalid =
    props["aria-invalid"] === true || props["aria-invalid"] === "true"
  const durationPolicy = props.durationPolicy ?? "free"
  const dismissPolicy = props.dismissPolicy ?? "discard"
  const closeOnSelect = props.closeOnSelect ?? true
  const defaultActiveBound = props.defaultActiveBound ?? "from"
  const formatDurationProp = props.formatDuration ?? formatDuration
  const scrollBodyAdapter = props.scrollBodyAdapter ?? DefaultScrollBodyAdapter
  const componentName = props.componentName ?? "TimeRangePicker"

  const isBoundControlled = props.activeBound !== undefined
  const [internalBound, setInternalBound] =
    useState<TimeRangeBound>(defaultActiveBound)
  const activeBound = isBoundControlled ? props.activeBound! : internalBound
  const onActiveBoundChangeRef = useRef(props.onActiveBoundChange)
  const lifecycleHooksRef = useRef<{
    readonly onBeforeOpen: (triggerId?: string) => void
    readonly onAfterClose: () => void
  } | null>(null)

  useIsomorphicLayoutEffect(() => {
    onActiveBoundChangeRef.current = props.onActiveBoundChange
  }, [props.onActiveBoundChange])

  const setActiveBound = useCallback(
    (nextBound: TimeRangeBound) => {
      if (!isBoundControlled) setInternalBound(nextBound)
      onActiveBoundChangeRef.current?.(nextBound)
    },
    [isBoundControlled],
  )
  const bindLifecycleHooks = useCallback(
    (hooks: {
      readonly onBeforeOpen: (triggerId?: string) => void
      readonly onAfterClose: () => void
    }) => {
      lifecycleHooksRef.current = hooks
    },
    [],
  )

  const openState = useTimeOverlayOpenState<TDetails>({
    open: props.open,
    defaultOpen: props.defaultOpen,
    onOpenChange: props.onOpenChange,
    actionsRef: props.actionsRef,
    disabled,
    readOnly,
    onBeforeOpen: (triggerId) =>
      lifecycleHooksRef.current?.onBeforeOpen(triggerId),
    onAfterClose: () => lifecycleHooksRef.current?.onAfterClose(),
  })

  const fmt = useTimeLocaleFormatting({
    locale: props.locale,
    hourCycle: props.hourCycle,
    granularity,
    format: props.format,
  })

  const stabilizedLabels = useStabilizedFlatLabels(
    props.labels,
    resolveTimeRangePickerLabels,
  )

  const resolvedMin = resolveTimeParts(props.min)
  const resolvedMax = resolveTimeParts(props.max)
  const minKey =
    resolvedMin !== null ? formatTimeValue(resolvedMin, "second") : undefined
  const maxKey =
    resolvedMax !== null ? formatTimeValue(resolvedMax, "second") : undefined

  const gridSet = useMemo(
    () =>
      createTimeRangeGridSet({
        granularity,
        hourStep: props.hourStep,
        minuteStep: props.minuteStep,
        secondStep: props.secondStep,
        minKey,
        maxKey,
        isTimeDisabled: props.isTimeDisabled,
        minDurationSeconds: props.minDurationSeconds,
        maxDurationSeconds: props.maxDurationSeconds,
        allowOvernight: props.allowOvernight,
      }),
    [
      granularity,
      maxKey,
      minKey,
      props.allowOvernight,
      props.hourStep,
      props.isTimeDisabled,
      props.maxDurationSeconds,
      props.minDurationSeconds,
      props.minuteStep,
      props.secondStep,
    ],
  )
  const { rules } = gridSet

  const staticConfig = useMemo<TimeRangeStaticConfig>(
    () => ({
      id: props.id,
      granularity,
      ...fmt,
      labels: stabilizedLabels,
      ...gridSet,
      durationPolicy,
      disabled,
      readOnly,
      required,
      ariaInvalid,
      closeOnSelect,
      dismissPolicy,
      formatDuration: formatDurationProp,
      getNow: props.getNow,
      getSelectionAnnouncement: props.getSelectionAnnouncement,
      onInvalidInput: props.onInvalidInput,
      scrollBodyAdapter,
      triggerAdapter: props.triggerAdapter,
      componentName,
    }),
    [
      ariaInvalid,
      closeOnSelect,
      componentName,
      disabled,
      dismissPolicy,
      durationPolicy,
      fmt,
      formatDurationProp,
      granularity,
      gridSet,
      props.getNow,
      props.getSelectionAnnouncement,
      props.id,
      props.onInvalidInput,
      props.triggerAdapter,
      readOnly,
      required,
      scrollBodyAdapter,
      stabilizedLabels,
    ],
  )

  const normalizedValue = useMemo(
    () => normalizeTimeRangeValue(props.value),
    [props.value],
  )
  const normalizedDefaultValue = normalizeTimeRangeValue(
    props.defaultValue ?? null,
  )
  const normalizedResetValue =
    props.resetValue !== undefined
      ? normalizeTimeRangeValue(props.resetValue)
      : undefined
  const isDraftValid = useCallback(
    (draft: TimeRangeValue): boolean => {
      const norm = normalizeTimeRangeValue(draft)
      return norm === null ? !required : isCompleteTimeRangeValid(rules, norm)
    },
    [required, rules],
  )
  const onStrictValueChange = props.onValueChange
  const handleShellValueChange = useCallback(
    (next: TimeRangeValue) => {
      const norm = normalizeTimeRangeValue(next)
      if (norm === null) {
        if (!required) onStrictValueChange?.(null)
        return
      }
      if (isCompleteTimeRangeValid(rules, norm)) {
        onStrictValueChange?.({ from: norm.from, to: norm.to })
      }
    },
    [onStrictValueChange, required, rules],
  )

  const shellProps: TimeRangePickerShellRenderProps<TDetails> = {
    id: props.id,
    surface: props.surface ?? "popover",
    edge: props.edge,
    value: normalizedValue,
    defaultValue: normalizedDefaultValue,
    resetValue: normalizedResetValue,
    isControlled,
    emptyValue: null,
    onValueChange: handleShellValueChange,
    open: openState.open,
    onOpenChange: openState.handleOpenChange,
    onOpenChangeComplete: props.onOpenChangeComplete,
    preventOpen: disabled || readOnly,
    onAfterOpenChange: openState.handleAfterOpenChange,
    actionsRef: openState.effectiveActionsRef,
    modal: props.modal,
    triggerId: props.triggerId,
    defaultTriggerId: props.defaultTriggerId,
    commitMode: props.commitMode,
    defaultCommitMode:
      props.defaultCommitMode ?? STAGED_ADAPTED_COMMIT_DEFAULTS,
    dismissPolicy,
    isEqual: areTimeRangesEqual,
    isEmpty: isTimeRangeEmpty,
    isDraftValid,
    canClear: !required && !disabled && !readOnly,
    closeOnCommit: props.closeOnCommit ?? true,
    closeOnSelect,
    onCancel: props.onCancel,
    onDirtyDismissAttempt: props.onDirtyDismissAttempt,
    getSelectionAnnouncement: props.getSelectionAnnouncement,
    enableLiveRegion:
      (props.enableLiveRegion ?? false) || durationPolicy === "preserve",
    liveRegionDataSlot: "time-range-picker-live-region",
    renderOverlay: props.renderOverlay,
    children: (
      <TimeRangePickerBaseInner
        staticConfig={staticConfig}
        isControlled={isControlled}
        normalizedDefaultValue={normalizedDefaultValue}
        onStrictValueChange={props.onValueChange}
        activeBound={activeBound}
        defaultActiveBound={defaultActiveBound}
        setActiveBound={setActiveBound}
        startName={props.startName}
        endName={props.endName}
        form={props.form}
        startInputRef={props.startInputRef}
        endInputRef={props.endInputRef}
        controlledTriggerId={props.triggerId}
        setOpenImperative={openState.setOpenImperative}
        bindLifecycleHooks={bindLifecycleHooks}
      >
        {props.children}
      </TimeRangePickerBaseInner>
    ),
  }

  if (props.shellComponent !== undefined) {
    const ShellComponent = props.shellComponent
    return <ShellComponent {...shellProps} />
  }

  return <PickerShell<TimeRangeValue, TDetails> {...shellProps} />
}
