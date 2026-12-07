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
  type Ref,
} from "react"
import type { Popover as PopoverPrimitive } from "@base-ui/react/popover"

import {
  PickerFormField,
  PickerShell,
  PickerShellFamilyProvider,
  canDelegatePartialValidity,
  isAriaInvalidActive,
  usePickerFormField,
  usePickerShell,
  type PickerShellActionsHandle,
  type PickerShellFamilyConfig,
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
  DefaultScrollBodyAdapter,
  TimePickerContainerContext,
  readCurrentWallTimeParts,
  useLatestCallback,
  useStabilizedFlatLabels,
  useTimeLocaleFormatting,
  useTimeOverlayOpenState,
  type TimePickerActionsContextValue,
  type TimePickerConfigContextValue,
  type TimePickerExternalEnterDetails,
  type TimePickerRootBaseProps,
  type TimePickerSelectOptions,
  type TimeSlotDescriptor,
} from "@/components/ui/time-picker-base"
import { useIsomorphicLayoutEffect } from "@/lib/react-utils"
import {
  isDevEnvironment,
  warnDevOnce,
  type EdgeDirection,
} from "@/lib/runtime-primitives"
import {
  formatTimeValue,
  resolveTimeParts,
  truncateTimeParts,
  type TimeGranularity,
  type TimeValue,
} from "@shadcn-extended/time/format"
import {
  nearestEnabledTime,
  type ColumnGoal,
  type TimeGrid,
} from "@shadcn-extended/time/grid"
import {
  areTimeRangesEqual,
  computeAppliedDurationRange,
  computeValidatedTimeRangeDuration,
  createTimeRangeGridSet,
  deriveTimeRangeToGrid,
  formatDuration,
  formatStickyShiftAnnouncement,
  isCompleteTimeRangeValid,
  isOvernightTimeRange,
  isTimeRangeEmpty,
  isTimeRangeHalf,
  normalizeTimeRangeValue,
  parseTimeRangeParts,
  resolveBoundRangeTransition,
  resolveExternalRangeEnterAction,
  resolveTimeRangePickerLabels,
  resolveTwoClickSlotTransition,
  type CompleteTimeRange,
  type TimeRangeBound,
  type TimeRangeDurationPolicy,
  type TimeRangeGridSet,
  type TimeRangeParts,
  type TimeRangePickerLabels,
  type TimeRangeValue,
} from "@shadcn-extended/time/range"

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

function maybeWarnStagedWithoutApply(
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
      `[shadcn-extended] ${cfg.componentName} is running in commitMode="staged" without a mounted Apply button (and dismissPolicy !== "commit"). Mount ${cfg.componentName}Apply or switch dismissPolicy="commit".`,
    )
  }
}

function formatBoundKey(raw: Parameters<typeof resolveTimeParts>[0]) {
  const parts = resolveTimeParts(raw)
  return parts !== null ? formatTimeValue(parts, "second") : undefined
}

function useNormalizedTimeRange(value: TimeRangeValue | undefined) {
  return useMemo(() => normalizeTimeRangeValue(value), [value])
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

type TimeRangeStaticConfig = Omit<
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
  readonly canOwnFromInputValidity: boolean
  readonly canOwnToInputValidity: boolean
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
  ) => void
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
}

const TimeRangePickerConfigContext =
  createContext<TimeRangePickerConfigContextValue | null>(null)
const TimeRangePickerCommittedContext =
  createContext<TimeRangePickerCommittedContextValue | null>(null)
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

export const useTimeRangeConfig = () =>
  useRequiredRangeContext(TimeRangePickerConfigContext)
export const useTimeRangeCommitted = () =>
  useRequiredRangeContext(TimeRangePickerCommittedContext)
export const useTimeRangeDisplay = () =>
  useRequiredRangeContext(TimeRangePickerDisplayContext)
export const useTimeRangeActions = () =>
  useRequiredRangeContext(TimeRangePickerActionsContext)

export interface TimeRangePickerHookState extends Omit<
  TimeRangePickerDisplayContextValue,
  | "partialBlurError"
  | "derivedToGrid"
  | "canOwnFromInputValidity"
  | "canOwnToInputValidity"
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

type TimeRangeLifecycleHooks = {
  readonly onBeforeOpen: (triggerId?: string) => void
  readonly onAfterClose: () => void
}

interface TimeRangePickerBaseInnerProps<
  TDetails extends SelectionCommitOpenChangeDetails,
> {
  readonly rootProps: TimeRangePickerRootBaseProps<TDetails>
  readonly staticConfig: TimeRangeStaticConfig
  readonly isControlled: boolean
  readonly normalizedDefaultValue: TimeRangeValue
  readonly activeBound: TimeRangeBound
  readonly defaultActiveBound: TimeRangeBound
  readonly setActiveBound: (bound: TimeRangeBound) => void
  readonly setOpenImperative: (nextOpen: boolean) => void
  readonly lifecycleHooksRef: React.RefObject<TimeRangeLifecycleHooks | null>
  readonly overlayDraftsRef: React.RefObject<Map<string, string>>
}

function TimeRangePickerBaseInner<
  TDetails extends SelectionCommitOpenChangeDetails,
>({
  rootProps,
  staticConfig,
  isControlled,
  normalizedDefaultValue,
  activeBound,
  defaultActiveBound,
  setActiveBound,
  setOpenImperative,
  lifecycleHooksRef,
  overlayDraftsRef,
}: TimeRangePickerBaseInnerProps<TDetails>) {
  const {
    onValueChange: onStrictValueChange,
    startName,
    endName,
    form,
    startInputRef,
    endInputRef,
    triggerId: controlledTriggerId,
    children,
  } = rootProps
  const shell = usePickerShell<TimeRangeValue>()
  const { commit } = shell
  const rootUid = useId()
  const defaultFromTriggerId = `${rootUid}-trigger-from`
  const defaultToTriggerId = `${rootUid}-trigger-to`
  const defaultFromInputTriggerId = `${rootUid}-input-trigger-from`
  const defaultToInputTriggerId = `${rootUid}-input-trigger-to`

  const [externalPartialState, setExternalPartialState] = useState<{
    readonly baseFrom: string | null
    readonly baseTo: string | null
    readonly range: Exclude<TimeRangeValue, null>
  } | null>(null)
  const externalPartialRef = useRef<TimeRangeValue>(null)
  const [partialBlurErrorState, setPartialBlurErrorState] = useState<{
    readonly baseFrom: string | null
    readonly baseTo: string | null
  } | null>(null)
  const [boundInputsVersion, setBoundInputsVersion] = useState(0)
  const [boundValidityOwnership, setBoundValidityOwnership] = useState<{
    readonly from: boolean
    readonly to: boolean
  }>({ from: false, to: false })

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
    boundInputs: {
      from: new Set<HTMLInputElement>(),
      to: new Set<HTMLInputElement>(),
    },
    focusTargets: {
      inputs: { from: null, to: null } as Record<
        TimeRangeBound,
        HTMLElement | null
      >,
      triggers: {
        from: null as HTMLElement | null,
        to: null as HTMLElement | null,
        shared: null as HTMLElement | null,
      },
      panel: null as HTMLElement | null,
    },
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
  const startFocusTargetRef = useRef<HTMLElement | null>(null)
  const endFocusTargetRef = useRef<HTMLElement | null>(null)
  const refreshFormTargetRef = useRef<() => void>(NOOP)

  const committedRange = useNormalizedTimeRange(commit.state.committedValue)
  const committedFrom = committedRange?.from ?? null
  const committedTo = committedRange?.to ?? null

  // Reconcile local partial state when controlled `value` (or committedRange)
  // changes externally so stale partial input / blur errors never shadow parent
  // updates or resurrect after ABA value transitions (zero `useEffect`).
  const [prevCommitted, setPrevCommitted] = useState<{
    readonly from: string | null
    readonly to: string | null
  }>(() => ({ from: committedFrom, to: committedTo }))

  if (
    prevCommitted.from !== committedFrom ||
    prevCommitted.to !== committedTo
  ) {
    setPrevCommitted({ from: committedFrom, to: committedTo })
    if (externalPartialState !== null) {
      setExternalPartialState(null)
    }
    if (partialBlurErrorState !== null) {
      setPartialBlurErrorState(null)
    }
  }

  const externalPartial: TimeRangeValue =
    externalPartialState !== null &&
    externalPartialState.baseFrom === committedFrom &&
    externalPartialState.baseTo === committedTo
      ? externalPartialState.range
      : null

  const draftOrCommitted = useNormalizedTimeRange(commit.state.value)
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
    (externalPartial !== null && effectiveRange !== null && !isComplete)
  const partialBlurError =
    partialBlurErrorState !== null &&
    partialBlurErrorState.baseFrom === committedFrom &&
    partialBlurErrorState.baseTo === committedTo &&
    isPartial
  const isFormPartial =
    isPartial && (commit.state.mode === "immediate" || externalPartial !== null)
  const derivedToGrid = useMemo(
    () => deriveTimeRangeToGrid(staticConfig.rules, displayParts?.from ?? null),
    [displayParts?.from, staticConfig.rules],
  )

  const resetColumnGoal = useCallback((bound?: TimeRangeBound) => {
    const goals = regsRef.current.columnGoals
    if (bound !== undefined) goals[bound] = null
    else goals.from = goals.to = null
  }, [])

  const latestSnapshot = {
    cfg: staticConfig,
    isControlled,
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
    externalPartialRef.current = externalPartial
  })

  const updateExternalPartial = useCallback((next: TimeRangeValue) => {
    const normalized = normalizeTimeRangeValue(next)
    externalPartialRef.current = normalized
    if (normalized === null) {
      setExternalPartialState(null)
      setPartialBlurErrorState(null)
      return
    }
    const committed = latestRef.current.committedRange
    setExternalPartialState({
      baseFrom: committed?.from ?? null,
      baseTo: committed?.to ?? null,
      range: normalized,
    })
  }, [])

  useEffect(() => {
    if (Boolean(startName) !== Boolean(endName)) {
      warnDevOnce(
        warnedTimeRangeMisuse,
        `${staticConfig.componentName}:partial-form-names`,
        `[shadcn-extended] ${staticConfig.componentName} received only one of startName/endName. Supply both startName and endName for dual form submission.`,
      )
    }
    maybeWarnStagedWithoutApply(
      staticConfig,
      commit.state.mode,
      regsRef.current.overlayBodyCount > 0 ||
        shell.meta.overlayContentCountRef.current === 0,
      regsRef.current.applyButtonCount,
    )
  }, [
    commit.state.mode,
    endName,
    shell.meta.overlayContentCountRef,
    startName,
    staticConfig,
  ])

  useIsomorphicLayoutEffect(() => {
    const startProxy = startProxyRef.current
    const endProxy = endProxyRef.current
    let canDelegateFrom = false
    for (const input of regsRef.current.boundInputs.from) {
      if (canDelegatePartialValidity(input, startProxy)) {
        canDelegateFrom = true
        break
      }
    }
    let canDelegateTo = false
    for (const input of regsRef.current.boundInputs.to) {
      if (canDelegatePartialValidity(input, endProxy)) {
        canDelegateTo = true
        break
      }
    }

    setBoundValidityOwnership((prev) =>
      prev.from === canDelegateFrom && prev.to === canDelegateTo
        ? prev
        : { from: canDelegateFrom, to: canDelegateTo },
    )

    const missingFrom = isFormPartial && effectiveRange?.from == null
    const missingTo =
      isFormPartial &&
      (effectiveRange?.to == null ||
        (effectiveRange?.from != null && !isComplete))
    const msg = staticConfig.labels.incompleteRangeError
    startProxy?.setCustomValidity(missingFrom && !canDelegateFrom ? msg : "")
    endProxy?.setCustomValidity(missingTo && !canDelegateTo ? msg : "")
  }, [
    boundInputsVersion,
    effectiveRange,
    form,
    isComplete,
    isFormPartial,
    staticConfig.disabled,
    staticConfig.labels.incompleteRangeError,
    staticConfig.readOnly,
  ])

  useIsomorphicLayoutEffect(() => {
    lifecycleHooksRef.current = {
      onBeforeOpen: (triggerId) => {
        shell.actions.flushPendingInputs()
        resetColumnGoal()
        if (triggerId !== undefined) regsRef.current.lastTriggerId = triggerId
        const matchedBound =
          triggerId === defaultFromTriggerId ||
          triggerId === defaultFromInputTriggerId
            ? "from"
            : triggerId === defaultToTriggerId ||
                triggerId === defaultToInputTriggerId
              ? "to"
              : triggerId !== undefined
                ? regsRef.current.triggers.get(triggerId)?.bound
                : undefined
        const currentPartial = externalPartialRef.current
        const current = currentPartial ?? latestRef.current.committedRange
        latestRef.current.setActiveBound(
          matchedBound ??
            (current?.from != null && current.to === null
              ? "to"
              : latestRef.current.defaultActiveBound),
        )
        if (currentPartial !== null)
          commit.actions.select(currentPartial, { close: false })
      },
      onAfterClose: () => {
        resetColumnGoal()
        regsRef.current.stickyDurationSeconds = null
        overlayDraftsRef.current.clear()
      },
    }
  }, [
    commit.actions,
    defaultFromInputTriggerId,
    defaultFromTriggerId,
    defaultToInputTriggerId,
    defaultToTriggerId,
    lifecycleHooksRef,
    overlayDraftsRef,
    resetColumnGoal,
    shell.actions,
  ])

  const syncProxies = useCallback((from: string, to: string) => {
    if (startProxyRef.current !== null) startProxyRef.current.value = from
    if (endProxyRef.current !== null) endProxyRef.current.value = to
  }, [])

  const actionsValue = useMemo<TimeRangePickerActionsContextValue>(() => {
    const isLocked = () =>
      latestRef.current.cfg.disabled || latestRef.current.cfg.readOnly
    const clearTransients = () => {
      resetColumnGoal()
      regsRef.current.stickyDurationSeconds = null
      overlayDraftsRef.current.clear()
    }
    const syncFocusTarget = () => {
      const t = regsRef.current.focusTargets
      startFocusTargetRef.current =
        t.inputs.from ??
        t.triggers.from ??
        t.triggers.shared ??
        t.panel ??
        t.inputs.to ??
        t.triggers.to
      endFocusTargetRef.current =
        t.inputs.to ??
        t.triggers.to ??
        t.triggers.shared ??
        t.panel ??
        t.inputs.from ??
        t.triggers.from
      refreshFormTargetRef.current()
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
      )
        updateExternalPartial(null)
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
        if (isLocked()) return
        const l = latestRef.current
        const norm = normalizeTimeRangeValue(next)
        resetColumnGoal()
        shell.actions.discardPendingInputs()
        if (norm === null || isCompleteTimeRangeValid(l.cfg.rules, norm))
          updateExternalPartial(null)
        const changed = !areTimeRangesEqual(norm, l.effectiveRange)
        commit.actions.select(norm, { close: options?.close ?? false })
        if (changed) shell.actions.announceValue(norm)
      },
      setValue: (next) => {
        if (isLocked()) return
        resetColumnGoal()
        commitExternal(next, false)
      },
      selectBound,
      setActiveBound: (bound) => latestRef.current.setActiveBound(bound),
      advanceToBound,
      applyDuration: (targetDur, options) => {
        if (isLocked()) return false
        const l = latestRef.current
        const { cfg } = l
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
        if (isLocked()) return
        const l = latestRef.current
        const res = resolveTwoClickSlotTransition({
          currentRange: l.effectiveRange,
          clickedValue,
          rules: l.cfg.rules,
          isRangeDisabled: l.cfg.isRangeDisabled,
        })
        if (!res.handled) return
        if (res.resetStickyDuration)
          regsRef.current.stickyDurationSeconds = null
        if (res.completed || res.nextRange === null) updateExternalPartial(null)
        commit.actions.select(res.nextRange, {
          close: res.completed ? l.cfg.closeOnSelect : false,
        })
      },
      now: (bound) => {
        if (isLocked()) return
        const l = latestRef.current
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
        if (isLocked()) return
        const l = latestRef.current
        clearTransients()
        const hadPartial = externalPartialRef.current !== null
        updateExternalPartial(null)
        commit.actions.clear()
        if (l.commitState.canClear || hadPartial)
          shell.actions.announceValue(null)
      },
      reset: () => {
        if (isLocked()) return
        const l = latestRef.current
        clearTransients()
        updateExternalPartial(null)
        const { canReset, resetValue } = l.commitState
        commit.actions.reset()
        if (canReset) shell.actions.announceValue(resetValue)
      },
      commit: () => {
        if (isLocked()) return false
        let committedValue: TimeRangeValue | undefined
        const ok = commit.actions.commit((nextValue) => {
          committedValue = nextValue
        })
        if (ok) {
          resetColumnGoal()
          overlayDraftsRef.current.clear()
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
        const t = regsRef.current.focusTargets
        if (role === "external-input") {
          const targetBound = bound ?? "from"
          t.inputs[targetBound] = el
          syncFocusTarget()
          return () => {
            if (t.inputs[targetBound] === el) {
              t.inputs[targetBound] = null
              syncFocusTarget()
            }
          }
        }
        if (role === "trigger") {
          const key = bound ?? "shared"
          t.triggers[key] = el
          syncFocusTarget()
          return () => {
            if (t.triggers[key] === el) {
              t.triggers[key] = null
              syncFocusTarget()
            }
          }
        }
        t.panel = el
        syncFocusTarget()
        return () => {
          if (t.panel === el) {
            t.panel = null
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
      registerBoundInputElement: (bound, container, el) => {
        if (el === null) return NOOP
        if (container === "external") {
          regsRef.current.externalInputs[bound] = el
        }
        regsRef.current.boundInputs[bound].add(el)
        setBoundInputsVersion((v) => v + 1)
        return () => {
          if (
            container === "external" &&
            regsRef.current.externalInputs[bound] === el
          ) {
            regsRef.current.externalInputs[bound] = null
          }
          if (regsRef.current.boundInputs[bound].delete(el)) {
            setBoundInputsVersion((v) => v + 1)
          }
        }
      },
      handleExternalEnter: (bound, details) => {
        if (!details.valid) return false
        const l = latestRef.current
        if (l.open && l.commitState.mode === "staged") {
          return true
        }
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
          if (!l.isControlled) {
            syncProxies("", "")
          }
          return true
        }
        if (!l.isControlled) {
          syncProxies(action.from, action.to)
        }
        return true
      },
      handleExternalBlur: (bound, event) => {
        const related = event.relatedTarget as Node | null
        const other =
          regsRef.current.externalInputs[bound === "from" ? "to" : "from"]
        if (related !== null && other?.contains(related)) return
        const committed = latestRef.current.committedRange
        const current =
          externalPartialRef.current ?? normalizeTimeRangeValue(committed)
        if (
          current !== null &&
          !isCompleteTimeRangeValid(latestRef.current.cfg.rules, current)
        ) {
          setPartialBlurErrorState({
            baseFrom: committed?.from ?? null,
            baseTo: committed?.to ?? null,
          })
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
        if (isDevEnvironment()) {
          queueMicrotask(() => {
            const l = latestRef.current
            maybeWarnStagedWithoutApply(
              l.cfg,
              l.commitState.mode,
              r.overlayBodyCount > 0,
              r.applyButtonCount,
            )
          })
        }
        return () => {
          r.overlayBodyCount = Math.max(0, r.overlayBodyCount - 1)
        }
      },
      registerTabsAdvanceHandler: (fn) => {
        const r = regsRef.current
        r.tabsAdvanceHandler = fn
        return () => {
          if (r.tabsAdvanceHandler === fn) r.tabsAdvanceHandler = null
        }
      },
      getOverlayDraftText: (key) => overlayDraftsRef.current.get(key) ?? null,
      setOverlayDraftText: (key, text) => {
        if (text === null) overlayDraftsRef.current.delete(key)
        else overlayDraftsRef.current.set(key, text)
      },
    }
  }, [
    commit.actions,
    overlayDraftsRef,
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
    fallbackElementRef: startFocusTargetRef,
    resetCommittedValue: shell.actions.setCommittedValue,
    discardPendingInputs: shell.actions.discardPendingInputs,
    onFormReset: ({ isControlled: controlled, initialDefaultValue }) => {
      resetColumnGoal()
      regsRef.current.stickyDurationSeconds = null
      overlayDraftsRef.current.clear()
      updateExternalPartial(null)
      if (controlled) commit.actions.discard()
      const target = controlled
        ? latestRef.current.committedRange
        : initialDefaultValue
      const ok = isCompleteTimeRangeValid(latestRef.current.cfg.rules, target)
      syncProxies(ok ? (target?.from ?? "") : "", ok ? (target?.to ?? "") : "")
    },
  })

  useIsomorphicLayoutEffect(() => {
    refreshFormTargetRef.current = formController.refreshFormTarget
  }, [formController.refreshFormTarget])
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
      defaultFromInputTriggerId,
      defaultToInputTriggerId,
    }),
    [
      defaultFromInputTriggerId,
      defaultFromTriggerId,
      defaultToInputTriggerId,
      defaultToTriggerId,
      shell.meta.hasLiveRegion,
      shell.state.edge,
      shell.state.surface,
      staticConfig,
    ],
  )

  const triggerRange = shell.state.open ? committedRange : effectiveRange
  const committedContextValue = useMemo<TimeRangePickerCommittedContextValue>(
    () => ({
      committedValue: committedRange,
      committedParts,
      triggerValue: triggerRange,
      open: shell.state.open,
      isPartial,
      partialBlurError,
    }),
    [
      committedParts,
      committedRange,
      isPartial,
      partialBlurError,
      shell.state.open,
      triggerRange,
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
      isFormPartial,
      canOwnFromInputValidity: boundValidityOwnership.from,
      canOwnToInputValidity: boundValidityOwnership.to,
    }),
    [
      activeBound,
      boundValidityOwnership.from,
      boundValidityOwnership.to,
      commit.state,
      committedParts,
      committedRange,
      derivedToGrid,
      displayParts,
      durationSeconds,
      effectiveRange,
      isComplete,
      isFormPartial,
      isOvernight,
      isPartial,
      partialBlurError,
      shell.state.open,
      staticConfig.disabled,
      staticConfig.readOnly,
      staticConfig.required,
    ],
  )

  const sharedFieldProps = {
    controller: formController,
    form,
    disabled: staticConfig.disabled,
    readOnly: staticConfig.readOnly,
    required: staticConfig.required,
  }

  const familyConfig = useMemo<PickerShellFamilyConfig>(
    () => ({
      slotPrefix: "time-range-picker",
      partAttrName: "data-time-range-picker-part",
      disabled: staticConfig.disabled,
      readOnly: staticConfig.readOnly,
      ariaInvalid: staticConfig.ariaInvalid,
      labels: staticConfig.labels,
      onApply: actionsValue.commit,
      onClear: actionsValue.clear,
      onReset: actionsValue.reset,
      onCancel: actionsValue.cancel,
      registerApplyButton: actionsValue.registerApplyButton,
      registerFocusTarget: actionsValue.registerFocusTarget,
      triggerAdapter: staticConfig.triggerAdapter,
    }),
    [actionsValue, staticConfig],
  )

  return (
    <PickerShellFamilyProvider family={familyConfig}>
      <TimeRangePickerConfigContext value={configValue}>
        <TimeRangePickerActionsContext value={actionsValue}>
          <TimeRangePickerCommittedContext value={committedContextValue}>
            <TimeRangePickerDisplayContext value={displayValue}>
              <TimePickerContainerContext value="external">
                {children}
                <PickerFormField
                  {...sharedFieldProps}
                  name={startName}
                  value={submittedComplete?.from ?? ""}
                  inheritFieldName={false}
                  proxyRef={startProxyRef}
                  inputRef={startInputRef}
                  hasPartialValidityNeed={isFormPartial}
                  focusTargetRef={startFocusTargetRef}
                  dataSlot="time-range-picker-field-from"
                />
                <PickerFormField
                  {...sharedFieldProps}
                  name={endName}
                  value={submittedComplete?.to ?? ""}
                  inheritFieldName={false}
                  proxyRef={endProxyRef}
                  inputRef={endInputRef}
                  hasPartialValidityNeed={isFormPartial}
                  focusTargetRef={endFocusTargetRef}
                  dataSlot="time-range-picker-field-to"
                />
              </TimePickerContainerContext>
            </TimeRangePickerDisplayContext>
          </TimeRangePickerCommittedContext>
        </TimeRangePickerActionsContext>
      </TimeRangePickerConfigContext>
    </PickerShellFamilyProvider>
  )
}

export function TimeRangePickerRootBase<
  TDetails extends SelectionCommitOpenChangeDetails =
    PopoverPrimitive.Root.ChangeEventDetails,
>(props: TimeRangePickerRootBaseProps<TDetails>) {
  const isControlled = props.isControlled ?? Object.hasOwn(props, "value")
  const {
    granularity = "minute",
    disabled = false,
    readOnly = false,
    required = false,
    durationPolicy = "free",
    dismissPolicy = "discard",
    closeOnSelect = true,
    defaultActiveBound = "from",
    formatDuration: formatDurationProp = formatDuration,
    scrollBodyAdapter = DefaultScrollBodyAdapter,
    componentName = "TimeRangePicker",
    onValueChange: onStrictValueChange,
  } = props
  const ariaInvalid = isAriaInvalidActive(props["aria-invalid"])

  const isBoundControlled = props.activeBound !== undefined
  const [internalBound, setInternalBound] =
    useState<TimeRangeBound>(defaultActiveBound)
  const activeBound = isBoundControlled ? props.activeBound! : internalBound
  const stableOnActiveBoundChange = useLatestCallback(props.onActiveBoundChange)
  const lifecycleHooksRef = useRef<TimeRangeLifecycleHooks | null>(null)
  const overlayDraftsRef = useRef<Map<string, string>>(new Map())

  const setActiveBound = useCallback(
    (nextBound: TimeRangeBound) => {
      if (!isBoundControlled) setInternalBound(nextBound)
      stableOnActiveBoundChange?.(nextBound)
    },
    [isBoundControlled, stableOnActiveBoundChange],
  )

  const openState = useTimeOverlayOpenState<TDetails>({
    open: props.open,
    defaultOpen: props.defaultOpen,
    onOpenChange: props.onOpenChange,
    actionsRef: props.actionsRef,
    disabled,
    readOnly,
    onBeforeOpen: (tid) => lifecycleHooksRef.current?.onBeforeOpen(tid),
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
  const minKey = formatBoundKey(props.min)
  const maxKey = formatBoundKey(props.max)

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

  const stableGetNow = useLatestCallback(props.getNow)
  const stableGetSelectionAnnouncement = useLatestCallback(
    props.getSelectionAnnouncement,
  )
  const stableOnInvalidInput = useLatestCallback(props.onInvalidInput)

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
      getNow: stableGetNow,
      getSelectionAnnouncement: stableGetSelectionAnnouncement,
      onInvalidInput: stableOnInvalidInput,
      scrollBodyAdapter,
      triggerAdapter: props.triggerAdapter,
      componentName,
      form: props.form,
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
      props.form,
      props.id,
      props.triggerAdapter,
      readOnly,
      required,
      scrollBodyAdapter,
      stabilizedLabels,
      stableGetNow,
      stableGetSelectionAnnouncement,
      stableOnInvalidInput,
    ],
  )

  const normalizedValue = useNormalizedTimeRange(props.value)
  const normalizedDefaultValue = useNormalizedTimeRange(
    props.defaultValue ?? null,
  )
  const normalizedResetValue = useNormalizedTimeRange(props.resetValue ?? null)
  const effectiveResetValue =
    props.resetValue !== undefined ? normalizedResetValue : undefined
  const isDraftValid = useCallback(
    (draft: TimeRangeValue): boolean => {
      const norm = normalizeTimeRangeValue(draft)
      return norm === null ? !required : isCompleteTimeRangeValid(rules, norm)
    },
    [required, rules],
  )
  const handleShellValueChange = useCallback(
    (next: TimeRangeValue) => {
      const norm = normalizeTimeRangeValue(next)
      if (norm === null) {
        if (!required) onStrictValueChange?.(null)
      } else if (isCompleteTimeRangeValid(rules, norm)) {
        onStrictValueChange?.({ from: norm.from, to: norm.to })
      }
    },
    [onStrictValueChange, required, rules],
  )

  const Shell = props.shellComponent ?? PickerShell
  return (
    <Shell
      id={props.id}
      surface={props.surface ?? "popover"}
      edge={props.edge}
      value={normalizedValue}
      defaultValue={normalizedDefaultValue}
      resetValue={effectiveResetValue}
      isControlled={isControlled}
      emptyValue={null}
      onValueChange={handleShellValueChange}
      open={openState.open}
      onOpenChange={openState.handleOpenChange}
      onOpenChangeComplete={props.onOpenChangeComplete}
      preventOpen={disabled || readOnly}
      onAfterOpenChange={openState.handleAfterOpenChange}
      actionsRef={openState.effectiveActionsRef}
      modal={props.modal}
      triggerId={props.triggerId}
      defaultTriggerId={props.defaultTriggerId}
      commitMode={props.commitMode}
      defaultCommitMode={
        props.defaultCommitMode ?? STAGED_ADAPTED_COMMIT_DEFAULTS
      }
      dismissPolicy={dismissPolicy}
      isEqual={areTimeRangesEqual}
      isEmpty={isTimeRangeEmpty}
      isDraftValid={isDraftValid}
      canClear={!required && !disabled && !readOnly}
      closeOnCommit={props.closeOnCommit ?? true}
      closeOnSelect={closeOnSelect}
      onCancel={props.onCancel}
      onDirtyDismissAttempt={props.onDirtyDismissAttempt}
      getSelectionAnnouncement={props.getSelectionAnnouncement}
      enableLiveRegion={
        (props.enableLiveRegion ?? false) || durationPolicy === "preserve"
      }
      liveRegionDataSlot="time-range-picker-live-region"
      renderOverlay={props.renderOverlay}
    >
      <TimeRangePickerBaseInner
        rootProps={props}
        staticConfig={staticConfig}
        isControlled={isControlled}
        normalizedDefaultValue={normalizedDefaultValue}
        activeBound={activeBound}
        defaultActiveBound={defaultActiveBound}
        setActiveBound={setActiveBound}
        setOpenImperative={openState.setOpenImperative}
        lifecycleHooksRef={lifecycleHooksRef}
        overlayDraftsRef={overlayDraftsRef}
      />
    </Shell>
  )
}
