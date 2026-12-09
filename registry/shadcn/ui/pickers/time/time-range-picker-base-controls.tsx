"use client"

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type FocusEvent,
  type SetStateAction,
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
  type PickerShellFamilyConfig,
} from "@/components/ui/picker-shell"
import {
  STAGED_ADAPTED_COMMIT_DEFAULTS,
  type SelectionCommitOpenChangeDetails,
} from "@/components/ui/selection-commit"
import {
  DefaultScrollBodyAdapter,
  TimePickerContainerContext,
  readCurrentWallTimeParts,
  useLatestCallback,
  useStabilizedFlatLabels,
  useTimeLocaleFormatting,
  useTimeOverlayOpenState,
  type TimePickerSetOpenOptions,
} from "@/components/ui/time-picker-base"
import {
  NOOP,
  TimeRangePickerActionsContext,
  TimeRangePickerCommittedContext,
  TimeRangePickerConfigContext,
  TimeRangePickerDisplayContext,
  createBoundValidityOwnershipStore,
  createTriggerPresenceStore,
  formatBoundKey,
  maybeWarnStagedWithoutApply,
  useNormalizedTimeRange,
  warnedTimeRangeMisuse,
  type ExternalPartialState,
  type PartialBlurErrorState,
  type TimeRangeBound,
  type TimeRangePickerActionsContextValue,
  type TimeRangePickerCommittedContextValue,
  type TimeRangePickerConfigContextValue,
  type TimeRangePickerDisplayContextValue,
  type TimeRangePickerRootBaseProps,
  type TimeRangeStaticConfig,
} from "@/components/ui/time-range-picker-base-core"
import { useIsomorphicLayoutEffect } from "@/lib/react-utils"
import { isDevEnvironment, warnDevOnce } from "@/lib/runtime-primitives"
import { formatTimeValue, truncateTimeParts } from "@systheme/time/format"
import { nearestEnabledTime, type ColumnGoal } from "@systheme/time/grid"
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
  resolveTimeRangePickerLabels,
  resolveTwoClickSlotTransition,
  type CompleteTimeRange,
  type TimeRangeValue,
} from "@systheme/time/range"

function pickSurvivingFocusTarget(
  set: ReadonlySet<HTMLElement>,
): HTMLElement | null {
  let latest: HTMLElement | null = null
  for (const el of set) {
    if (el.isConnected !== false) {
      latest = el
    }
  }
  return latest
}

function isEligibleRangeValidityInput(
  input: HTMLInputElement,
  proxy: HTMLInputElement | null,
): boolean {
  return (
    canDelegatePartialValidity(input, proxy) &&
    input.closest("[hidden], [inert]") === null
  )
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
  readonly setOpenImperative: (
    nextOpen: boolean,
    options?: TimePickerSetOpenOptions,
  ) => void
  readonly isDraftValid: (draft: TimeRangeValue) => boolean
  readonly lifecycleHooksRef: React.RefObject<TimeRangeLifecycleHooks | null>
  readonly overlayDraftsRef: React.RefObject<Map<string, string>>
  readonly shellVetoedRef: React.RefObject<boolean>
  readonly stickyDurationSecondsRef: React.RefObject<number | null>
  readonly externalPartialState: ExternalPartialState | null
  readonly setExternalPartialState: Dispatch<
    SetStateAction<ExternalPartialState | null>
  >
  readonly externalPartialRef: React.RefObject<TimeRangeValue>
  readonly partialBlurErrorState: PartialBlurErrorState | null
  readonly setPartialBlurErrorState: Dispatch<
    SetStateAction<PartialBlurErrorState | null>
  >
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
  isDraftValid,
  lifecycleHooksRef,
  overlayDraftsRef,
  shellVetoedRef,
  stickyDurationSecondsRef,
  externalPartialState,
  setExternalPartialState,
  externalPartialRef,
  partialBlurErrorState,
  setPartialBlurErrorState,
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

  const [boundValidityStore] = useState(createBoundValidityOwnershipStore)
  const [triggerPresenceStore] = useState(createTriggerPresenceStore)

  const regsRef = useRef({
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
      inputs: {
        from: new Set<HTMLElement>(),
        to: new Set<HTMLElement>(),
      },
      triggers: {
        from: new Set<HTMLElement>(),
        to: new Set<HTMLElement>(),
        shared: new Set<HTMLElement>(),
      },
      panels: new Set<HTMLElement>(),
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

  const hasStaleExternalPartial =
    externalPartialState !== null &&
    (externalPartialState.baseFrom !== committedFrom ||
      externalPartialState.baseTo !== committedTo)
  const hasStalePartialBlurError =
    partialBlurErrorState !== null &&
    (partialBlurErrorState.baseFrom !== committedFrom ||
      partialBlurErrorState.baseTo !== committedTo)

  if (
    prevCommitted.from !== committedFrom ||
    prevCommitted.to !== committedTo ||
    hasStaleExternalPartial ||
    hasStalePartialBlurError
  ) {
    if (
      prevCommitted.from !== committedFrom ||
      prevCommitted.to !== committedTo
    ) {
      setPrevCommitted({ from: committedFrom, to: committedTo })
    }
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
    isComplete,
    isFormPartial,
    activeBound,
    defaultActiveBound,
    open: shell.state.open,
    hasLiveRegion: shell.meta.hasLiveRegion,
    commitState: commit.state,
    controlledTriggerId,
    setOpenImperative,
    setActiveBound,
    isDraftValid,
  }
  const latestRef = useRef(latestSnapshot)
  const liveCommittedRangeRef = useRef<TimeRangeValue>(committedRange)
  const liveEffectiveRangeRef = useRef<TimeRangeValue>(effectiveRange)
  const externalCommitSeqRef = useRef(0)
  useIsomorphicLayoutEffect(() => {
    latestRef.current = latestSnapshot
    liveCommittedRangeRef.current = committedRange
    liveEffectiveRangeRef.current = effectiveRange
    externalPartialRef.current = externalPartial
  })

  const updateExternalPartial = useCallback(
    (next: TimeRangeValue) => {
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
    },
    [externalPartialRef, setExternalPartialState, setPartialBlurErrorState],
  )

  useEffect(() => {
    if (Boolean(startName) !== Boolean(endName)) {
      warnDevOnce(
        warnedTimeRangeMisuse,
        `${staticConfig.componentName}:partial-form-names`,
        `[systheme] ${staticConfig.componentName} received only one of startName/endName. Supply both startName and endName for dual form submission.`,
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

  const syncBoundValidity = useCallback(() => {
    const startProxy = startProxyRef.current
    const endProxy = endProxyRef.current
    let fromOwner: HTMLInputElement | null = null
    for (const input of regsRef.current.boundInputs.from) {
      if (isEligibleRangeValidityInput(input, startProxy)) {
        fromOwner = input
        break
      }
    }
    let toOwner: HTMLInputElement | null = null
    for (const input of regsRef.current.boundInputs.to) {
      if (isEligibleRangeValidityInput(input, endProxy)) {
        toOwner = input
        break
      }
    }

    boundValidityStore.set(fromOwner, toOwner)

    const {
      effectiveRange: range,
      isComplete: complete,
      isFormPartial: formPartial,
      cfg,
    } = latestRef.current
    const missingFrom = formPartial && range?.from == null
    const missingTo =
      formPartial && (range?.to == null || (range?.from != null && !complete))
    const msg = cfg.labels.incompleteRangeError
    startProxy?.setCustomValidity(missingFrom && fromOwner === null ? msg : "")
    endProxy?.setCustomValidity(missingTo && toOwner === null ? msg : "")
  }, [boundValidityStore])

  const handleStartProxyRef = useCallback(
    (node: HTMLInputElement | null) => {
      startProxyRef.current = node
      syncBoundValidity()
    },
    [syncBoundValidity],
  )
  const handleEndProxyRef = useCallback(
    (node: HTMLInputElement | null) => {
      endProxyRef.current = node
      syncBoundValidity()
    },
    [syncBoundValidity],
  )

  useIsomorphicLayoutEffect(() => {
    syncBoundValidity()
  }, [
    activeBound,
    effectiveRange,
    form,
    isComplete,
    isFormPartial,
    shell.state.open,
    staticConfig.disabled,
    staticConfig.labels.incompleteRangeError,
    staticConfig.readOnly,
    syncBoundValidity,
  ])

  useIsomorphicLayoutEffect(() => {
    lifecycleHooksRef.current = {
      onBeforeOpen: (triggerId) => {
        const prePartial = externalPartialRef.current
        if (latestRef.current.open && prePartial !== null) {
          liveEffectiveRangeRef.current = prePartial
          commit.actions.select(prePartial, { close: false })
        }
        shell.actions.flushPendingInputs()
        resetColumnGoal()
        if (shell.meta.overlayContentCountRef.current > 0) {
          setPartialBlurErrorState(null)
        }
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
        if (!latestRef.current.open && currentPartial !== null) {
          liveEffectiveRangeRef.current = currentPartial
          commit.actions.select(currentPartial, { close: false })
        }
        const current =
          currentPartial ??
          liveEffectiveRangeRef.current ??
          latestRef.current.committedRange
        latestRef.current.setActiveBound(
          matchedBound ??
            (current?.from != null && current.to === null
              ? "to"
              : latestRef.current.defaultActiveBound),
        )
      },
      onAfterClose: () => {
        resetColumnGoal()
        stickyDurationSecondsRef.current = null
        overlayDraftsRef.current.clear()
      },
    }
  }, [
    commit.actions,
    defaultFromInputTriggerId,
    defaultFromTriggerId,
    defaultToInputTriggerId,
    defaultToTriggerId,
    externalPartialRef,
    lifecycleHooksRef,
    overlayDraftsRef,
    resetColumnGoal,
    setPartialBlurErrorState,
    shell.actions,
    shell.meta.overlayContentCountRef,
    stickyDurationSecondsRef,
  ])

  const syncProxies = useCallback((from: string, to: string) => {
    if (startProxyRef.current !== null) startProxyRef.current.value = from
    if (endProxyRef.current !== null) endProxyRef.current.value = to
  }, [])

  const announceRange = useCallback(
    (nextRange: TimeRangeValue) => {
      const { cfg, hasLiveRegion } = latestRef.current
      if (cfg.getSelectionAnnouncement !== undefined) {
        shell.actions.announceValue(nextRange)
        return
      }
      if (!hasLiveRegion) {
        return
      }
      const norm = normalizeTimeRangeValue(nextRange)
      if (norm === null) {
        shell.actions.announceText("")
        return
      }
      if (norm.from !== null && norm.to !== null) {
        shell.actions.announceText(
          formatStickyShiftAnnouncement({
            nextRange: { from: norm.from, to: norm.to },
            rules: cfg.rules,
            granularity: cfg.granularity,
            format: cfg.format,
            formatDuration: cfg.formatDuration,
            rangeSeparator: cfg.labels.rangeSeparator,
            nextDayAnnouncement: cfg.labels.nextDayAnnouncement,
          }),
        )
        return
      }
      if (norm.from !== null) {
        shell.actions.announceText(
          `${cfg.labels.start}: ${cfg.format(norm.from)}`,
        )
        return
      }
      if (norm.to !== null) {
        shell.actions.announceText(`${cfg.labels.end}: ${cfg.format(norm.to)}`)
      }
    },
    [shell.actions],
  )

  const actionsValue = useMemo<TimeRangePickerActionsContextValue>(() => {
    const isLocked = () =>
      latestRef.current.cfg.disabled || latestRef.current.cfg.readOnly
    const clearTransients = () => {
      resetColumnGoal()
      stickyDurationSecondsRef.current = null
      overlayDraftsRef.current.clear()
    }
    const syncFocusTarget = () => {
      const t = regsRef.current.focusTargets
      const fromInput = pickSurvivingFocusTarget(t.inputs.from)
      const toInput = pickSurvivingFocusTarget(t.inputs.to)
      const fromTrigger = pickSurvivingFocusTarget(t.triggers.from)
      const toTrigger = pickSurvivingFocusTarget(t.triggers.to)
      const sharedTrigger = pickSurvivingFocusTarget(t.triggers.shared)
      const panel = pickSurvivingFocusTarget(t.panels)
      startFocusTargetRef.current =
        fromInput ??
        fromTrigger ??
        sharedTrigger ??
        panel ??
        toInput ??
        toTrigger
      endFocusTargetRef.current =
        toInput ??
        toTrigger ??
        sharedTrigger ??
        panel ??
        fromInput ??
        fromTrigger
      refreshFormTargetRef.current()
    }
    const commitExternal = (nextRange: TimeRangeValue): boolean => {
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
        liveEffectiveRangeRef.current = norm
        return true
      }
      if (strictNext === null && l.cfg.required) return false
      const changed = !areTimeRangesEqual(
        strictNext,
        liveCommittedRangeRef.current,
      )
      if (changed) {
        const seq = ++externalCommitSeqRef.current
        const vetoResult = l.onStrictValueChange?.(strictNext)
        if (vetoResult === false) {
          return false
        }
        if (externalCommitSeqRef.current !== seq) {
          return true
        }
      }
      updateExternalPartial(null)
      shell.actions.setCommittedValue(strictNext)
      if (!l.isControlled) {
        liveCommittedRangeRef.current = strictNext
        liveEffectiveRangeRef.current = strictNext
      }
      if (changed) {
        announceRange(strictNext)
      }
      return true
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
      if (cfg.disabled || cfg.readOnly) return false
      if (options?.preserveColumnGoal !== true) resetColumnGoal(bound)
      const source = options?.source ?? (l.open ? "overlay" : "inline")
      if (source !== "external" && options?.preservePendingInputs !== true) {
        shell.actions.discardPendingInputs()
      }

      const currentRange = liveEffectiveRangeRef.current
      const res = resolveBoundRangeTransition({
        currentRange,
        bound,
        next,
        rules: cfg.rules,
        durationPolicy: cfg.durationPolicy,
        stickyDurationSeconds: stickyDurationSecondsRef.current,
        granularity: cfg.granularity,
        source,
      })

      if (source === "external" && !l.open) {
        const applied = commitExternal(res.nextRange)
        if (applied) {
          stickyDurationSecondsRef.current = res.nextStickyDurationSeconds
        }
        return applied
      }
      const changed = !areTimeRangesEqual(res.nextRange, currentRange)
      shellVetoedRef.current = false
      commit.actions.select(res.nextRange, {
        close: bound === "from" ? false : (options?.close ?? false),
      })
      if (shellVetoedRef.current) return false
      stickyDurationSecondsRef.current = res.nextStickyDurationSeconds
      liveEffectiveRangeRef.current = res.nextRange
      if (
        res.nextRange === null ||
        isCompleteTimeRangeValid(cfg.rules, res.nextRange)
      )
        updateExternalPartial(null)
      if (
        (res.wasStickyShift &&
          res.nextRange?.from != null &&
          res.nextRange.to != null) ||
        (changed && options?.suppressAnnouncement !== true)
      ) {
        announceRange(res.nextRange)
      }
      if (
        bound === "from" &&
        options?.autoAdvance === true &&
        res.nextRange?.from != null &&
        (res.nextRange.to === null || res.clearedToByInvalidation)
      ) {
        advanceToBound("to")
      }
      return true
    }

    return {
      select: (next, options) => {
        if (isLocked()) return
        const l = latestRef.current
        const norm = normalizeTimeRangeValue(next)
        resetColumnGoal()
        shell.actions.discardPendingInputs()
        overlayDraftsRef.current.clear()
        const changed = !areTimeRangesEqual(norm, liveEffectiveRangeRef.current)
        shellVetoedRef.current = false
        commit.actions.select(norm, { close: options?.close ?? false })
        if (shellVetoedRef.current) return
        stickyDurationSecondsRef.current = null
        liveEffectiveRangeRef.current = norm
        if (norm === null || isCompleteTimeRangeValid(l.cfg.rules, norm))
          updateExternalPartial(null)
        if (changed) announceRange(norm)
      },
      setValue: (next) => {
        if (isLocked()) return
        resetColumnGoal()
        if (commitExternal(next)) {
          stickyDurationSecondsRef.current = null
        }
      },
      selectBound,
      setActiveBound: (bound) => latestRef.current.setActiveBound(bound),
      advanceToBound,
      applyDuration: (targetDur, options) => {
        if (isLocked()) return false
        const l = latestRef.current
        const { cfg } = l
        const nextRange = computeAppliedDurationRange({
          currentRange: liveEffectiveRangeRef.current,
          durationSeconds: targetDur,
          rules: cfg.rules,
          granularity: cfg.granularity,
        })
        if (nextRange === null) return false
        resetColumnGoal()
        shell.actions.discardPendingInputs()
        overlayDraftsRef.current.clear()
        if (
          !l.open &&
          !l.commitState.isDirty &&
          l.commitState.mode === "immediate"
        ) {
          const applied = commitExternal(nextRange)
          if (applied) {
            stickyDurationSecondsRef.current = targetDur
          }
          return applied
        }
        shellVetoedRef.current = false
        commit.actions.select(nextRange, {
          close: options?.close ?? cfg.closeOnSelect,
        })
        if (shellVetoedRef.current) return false
        stickyDurationSecondsRef.current = targetDur
        liveEffectiveRangeRef.current = nextRange
        updateExternalPartial(null)
        announceRange(nextRange)
        return true
      },
      handleTwoClickSlot: (clickedValue) => {
        if (isLocked()) return
        const l = latestRef.current
        const res = resolveTwoClickSlotTransition({
          currentRange: liveEffectiveRangeRef.current,
          clickedValue,
          rules: l.cfg.rules,
          isRangeDisabled: l.cfg.isRangeDisabled,
        })
        if (!res.handled) return
        resetColumnGoal()
        shell.actions.discardPendingInputs()
        overlayDraftsRef.current.clear()
        const changed = !areTimeRangesEqual(
          res.nextRange,
          liveEffectiveRangeRef.current,
        )
        shellVetoedRef.current = false
        commit.actions.select(res.nextRange, {
          close: res.completed ? l.cfg.closeOnSelect : false,
        })
        if (shellVetoedRef.current) return
        if (res.resetStickyDuration) stickyDurationSecondsRef.current = null
        liveEffectiveRangeRef.current = res.nextRange
        if (res.completed || res.nextRange === null) updateExternalPartial(null)
        if (changed) announceRange(res.nextRange)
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
        const hadPartial = externalPartialRef.current !== null
        shellVetoedRef.current = false
        commit.actions.clear()
        if (shellVetoedRef.current) return
        clearTransients()
        updateExternalPartial(null)
        liveEffectiveRangeRef.current = null
        if (l.commitState.canClear || hadPartial) announceRange(null)
      },
      reset: () => {
        if (isLocked()) return
        const l = latestRef.current
        const { canReset, resetValue } = l.commitState
        const hadPartial = externalPartialRef.current !== null
        if (!canReset && !hadPartial) return
        if (!canReset && !l.isDraftValid(resetValue)) return
        shellVetoedRef.current = false
        if (canReset) {
          commit.actions.reset()
          if (shellVetoedRef.current) return
        } else {
          shell.actions.discardPendingInputs()
        }
        clearTransients()
        updateExternalPartial(null)
        liveEffectiveRangeRef.current = resetValue
        announceRange(resetValue)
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
          if (committedValue !== undefined) {
            liveEffectiveRangeRef.current = committedValue
            announceRange(committedValue)
          }
        }
        return ok
      },
      discard: () => {
        clearTransients()
        commit.actions.discard()
        liveEffectiveRangeRef.current = latestRef.current.committedRange
      },
      cancel: () => {
        clearTransients()
        commit.actions.cancel()
        liveEffectiveRangeRef.current = latestRef.current.committedRange
      },
      setOpen: (nextOpen, options) =>
        latestRef.current.setOpenImperative(nextOpen, options),
      requestClose: shell.actions.requestClose,
      getColumnGoal: (bound) => regsRef.current.columnGoals[bound],
      setColumnGoal: (bound, goal) => {
        regsRef.current.columnGoals[bound] = goal
      },
      resetColumnGoal,
      registerPendingInput: shell.actions.registerPendingInput,
      hasRegisteredPendingInputs: shell.actions.hasRegisteredPendingInputs,
      flushPendingInputs: shell.actions.flushPendingInputs,
      discardPendingInputs: shell.actions.discardPendingInputs,
      registerFocusTarget: (role, el, bound) => {
        if (el === null) return NOOP
        const t = regsRef.current.focusTargets
        if (role === "external-input") {
          const targetBound = bound ?? "from"
          t.inputs[targetBound].add(el)
          syncFocusTarget()
          return () => {
            if (t.inputs[targetBound].delete(el)) {
              syncFocusTarget()
            }
          }
        }
        if (role === "trigger") {
          const key = bound ?? "shared"
          t.triggers[key].add(el)
          syncFocusTarget()
          return () => {
            if (t.triggers[key].delete(el)) {
              syncFocusTarget()
            }
          }
        }
        t.panels.add(el)
        syncFocusTarget()
        return () => {
          if (t.panels.delete(el)) {
            syncFocusTarget()
          }
        }
      },
      registerTriggerId: (triggerId, bound, el) => {
        if (el === null) return NOOP
        const map = regsRef.current.triggers
        map.set(triggerId, { bound, element: el })
        triggerPresenceStore.setPresent(map.size > 0)
        return () => {
          if (map.get(triggerId)?.element === el) {
            map.delete(triggerId)
            triggerPresenceStore.setPresent(map.size > 0)
          }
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
        syncBoundValidity()
        return () => {
          if (
            container === "external" &&
            regsRef.current.externalInputs[bound] === el
          ) {
            regsRef.current.externalInputs[bound] = null
          }
          if (regsRef.current.boundInputs[bound].delete(el)) {
            syncBoundValidity()
          }
        }
      },
      handleExternalEnter: (bound, details) => {
        if (!details.valid) return false
        const l = latestRef.current
        if (l.open && l.commitState.mode === "staged") {
          return true
        }
        const syncCommittedProxies = () => {
          if (l.isControlled) return
          if (externalPartialRef.current !== null) {
            syncProxies("", "")
            return
          }
          const committed = liveCommittedRangeRef.current
          const complete =
            committed !== null &&
            isCompleteTimeRangeValid(l.cfg.rules, committed)
              ? committed
              : null
          syncProxies(complete?.from ?? "", complete?.to ?? "")
        }
        if (!details.applied) {
          syncCommittedProxies()
          return true
        }
        const partial = externalPartialRef.current
        if (partial !== null) {
          const otherBound: TimeRangeBound | null =
            bound === "from" && partial.to === null
              ? "to"
              : bound === "to" && partial.from === null
                ? "from"
                : null
          if (otherBound !== null) {
            const other = regsRef.current.externalInputs[otherBound]
            if (other !== null) {
              details.event.preventDefault()
              other.focus()
              return true
            }
          }
          if (!l.isControlled) {
            syncProxies("", "")
          }
          return true
        }
        syncCommittedProxies()
        return true
      },
      handleExternalBlur: (bound, event: FocusEvent<HTMLInputElement>) => {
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
      getLiveEffectiveRange: () => liveEffectiveRangeRef.current,
      syncBoundValidity,
      subscribeBoundValidity: boundValidityStore.subscribe,
      getFromValidityOwnerSnapshot: boundValidityStore.getFromOwnerSnapshot,
      getToValidityOwnerSnapshot: boundValidityStore.getToOwnerSnapshot,
      subscribeTriggerPresence: triggerPresenceStore.subscribe,
      getTriggerPresenceSnapshot: triggerPresenceStore.getSnapshot,
    }
  }, [
    announceRange,
    boundValidityStore,
    commit.actions,
    externalPartialRef,
    overlayDraftsRef,
    resetColumnGoal,
    setPartialBlurErrorState,
    shell.actions,
    shellVetoedRef,
    stickyDurationSecondsRef,
    syncBoundValidity,
    syncProxies,
    triggerPresenceStore,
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
      stickyDurationSecondsRef.current = null
      overlayDraftsRef.current.clear()
      updateExternalPartial(null)
      if (controlled) commit.actions.discard()
      const target = controlled
        ? latestRef.current.committedRange
        : initialDefaultValue
      const ok = isCompleteTimeRangeValid(latestRef.current.cfg.rules, target)
      liveEffectiveRangeRef.current = ok ? target : null
      syncProxies(ok ? (target?.from ?? "") : "", ok ? (target?.to ?? "") : "")
      announceRange(ok ? target : null)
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

  const triggerRange = shell.state.open
    ? committedRange
    : commit.state.mode === "staged"
      ? (externalPartial ?? committedRange)
      : effectiveRange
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
      canReset:
        commit.state.canReset ||
        (externalPartial !== null &&
          !staticConfig.disabled &&
          !staticConfig.readOnly &&
          isDraftValid(commit.state.resetValue)),
      derivedToGrid,
      isFormPartial,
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
      externalPartial,
      isComplete,
      isDraftValid,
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
                  proxyRef={handleStartProxyRef}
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
                  proxyRef={handleEndProxyRef}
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
    "aria-label": ariaLabel,
    "aria-labelledby": ariaLabelledBy,
    "aria-describedby": ariaDescribedBy,
  } = props
  const ariaInvalid = isAriaInvalidActive(props["aria-invalid"])

  const isBoundControlled = props.activeBound !== undefined
  const [internalBound, setInternalBound] =
    useState<TimeRangeBound>(defaultActiveBound)
  const activeBound = isBoundControlled ? props.activeBound! : internalBound
  const stableOnActiveBoundChange = useLatestCallback(props.onActiveBoundChange)
  const lifecycleHooksRef = useRef<TimeRangeLifecycleHooks | null>(null)
  const overlayDraftsRef = useRef<Map<string, string>>(new Map())
  const stickyDurationSecondsRef = useRef<number | null>(null)
  const [externalPartialState, setExternalPartialState] =
    useState<ExternalPartialState | null>(null)
  const externalPartialRef = useRef<TimeRangeValue>(null)
  const [partialBlurErrorState, setPartialBlurErrorState] =
    useState<PartialBlurErrorState | null>(null)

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
      ariaLabel,
      ariaLabelledBy,
      ariaDescribedBy,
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
      ariaDescribedBy,
      ariaInvalid,
      ariaLabel,
      ariaLabelledBy,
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
  const stableOnStrictValueChange = useLatestCallback(onStrictValueChange)
  const shellVetoedRef = useRef(false)
  const handleShellValueChange = useCallback(
    (next: TimeRangeValue): boolean | void => {
      const norm = normalizeTimeRangeValue(next)
      if (norm === null) {
        if (required) return false
        const result = stableOnStrictValueChange?.(null)
        if (result === false) {
          shellVetoedRef.current = true
          return false
        }
        return result
      }
      if (isCompleteTimeRangeValid(rules, norm)) {
        const result = stableOnStrictValueChange?.({
          from: norm.from,
          to: norm.to,
        })
        if (result === false) {
          shellVetoedRef.current = true
          return false
        }
        return result
      }
      return false
    },
    [required, rules, stableOnStrictValueChange],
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
        isDraftValid={isDraftValid}
        lifecycleHooksRef={lifecycleHooksRef}
        overlayDraftsRef={overlayDraftsRef}
        shellVetoedRef={shellVetoedRef}
        stickyDurationSecondsRef={stickyDurationSecondsRef}
        externalPartialState={externalPartialState}
        setExternalPartialState={setExternalPartialState}
        externalPartialRef={externalPartialRef}
        partialBlurErrorState={partialBlurErrorState}
        setPartialBlurErrorState={setPartialBlurErrorState}
      />
    </Shell>
  )
}
