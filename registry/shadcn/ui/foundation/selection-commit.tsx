"use client"

import {
  createContext,
  use,
  useCallback,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type ReactNode,
} from "react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  scheduleDoubleAnimationFrame,
  useValueWhileOpen,
  useIsomorphicLayoutEffect,
} from "@/lib/react-utils"
import {
  NOOP,
  normalizeSurfaceKind,
  type EdgeDirection,
} from "@/lib/runtime-primitives"
import {
  areDateRangesEqual,
  areDatesEqual,
  areSetValuesEqual,
  areValuesEqual,
  createSelectionEquality,
  IMMEDIATE_COMMIT_DEFAULTS,
  isUpdater,
  resolveCommitMode,
  STAGED_ADAPTED_COMMIT_DEFAULTS,
  type DraftBuffer,
  type PendingInputController,
  type SelectionCommitActions,
  type SelectionCommitContextValue,
  type SelectionCommitInput,
  type SelectionCommitMeta,
  type SelectionCommitMode,
  type SelectionCommitOpenChangeDetails,
  type SelectionCommitSelectOptions,
  type SelectionCommitState,
  type SelectionCommitSurfaceKind,
  type SelectionDateRange,
  type StagedDismissPolicy,
} from "@/lib/selection-commit-core"

export {
  areDateRangesEqual,
  areDatesEqual,
  areSetValuesEqual,
  areValuesEqual,
  createSelectionEquality,
  IMMEDIATE_COMMIT_DEFAULTS,
  resolveCommitMode,
  STAGED_ADAPTED_COMMIT_DEFAULTS,
  type PendingInputController,
  type SelectionCommitContextValue,
  type SelectionCommitInput,
  type SelectionCommitMode,
  type SelectionCommitOpenChangeDetails,
  type SelectionCommitSelectOptions,
  type SelectionCommitState,
  type SelectionCommitSurfaceKind,
  type SelectionDateRange,
  type StagedDismissPolicy,
}

const INACTIVE_DRAFT: DraftBuffer<never> = Object.freeze({ active: false })

function subscribeNoop(): () => void {
  return NOOP
}

function getFalseSnapshot(): boolean {
  return false
}

interface PendingInputGuardListener {
  readonly callback: () => void
}

const PREVENTABLE_DISMISS_REASONS = new Set<string>([
  "outside-press",
  "swipe",
  "escape-key",
  "close-watcher",
])

export interface UseSelectionCommitOptions<T> {
  readonly value?: T | undefined
  readonly defaultValue?: T | undefined
  readonly resetValue?: T | undefined
  readonly isControlled?: boolean | undefined
  readonly emptyValue: T
  readonly onValueChange?: ((value: T) => boolean | void) | undefined
  readonly open?: boolean | undefined
  readonly isOpenControlled?: boolean | undefined
  readonly surface: string
  readonly edge?: EdgeDirection | undefined
  readonly commitMode?: SelectionCommitInput | undefined
  readonly defaultCommitMode?:
    | SelectionCommitMode
    | Readonly<Record<SelectionCommitSurfaceKind, SelectionCommitMode>>
    | undefined
  readonly dismissPolicy?: StagedDismissPolicy | undefined
  readonly isEqual?: ((a: T, b: T) => boolean) | undefined
  readonly isEmpty?: ((value: T) => boolean) | undefined
  readonly isDraftValid?: ((value: T) => boolean) | undefined
  readonly canClear?: boolean | undefined
  readonly closeOnCommit?: boolean | undefined
  readonly closeOnImmediateSelect?: boolean | undefined
  readonly requestClose?: (() => void) | undefined
  readonly onCancel?:
    ((draft: T, details?: SelectionCommitOpenChangeDetails) => void) | undefined
  readonly onDirtyDismissAttempt?:
    ((details: SelectionCommitOpenChangeDetails) => void) | undefined
}

export type SelectionCommitOpenChangeHandler = <
  TDetails extends SelectionCommitOpenChangeDetails,
>(
  nextOpen: boolean,
  details: TDetails,
  notifyOpenChange?: (nextOpen: boolean, details: TDetails) => void,
) => void

export interface UseSelectionCommitOpenChangeBridgeOptions<
  TDetails extends SelectionCommitOpenChangeDetails,
> {
  readonly onOpenChange?:
    ((open: boolean, details: TDetails) => void) | undefined
  readonly preventOpen?: boolean | undefined
  readonly onAfterOpenChange?:
    ((open: boolean, details: TDetails) => void) | undefined
}

export interface UseSelectionCommitOpenChangeBridgeResult<
  TDetails extends SelectionCommitOpenChangeDetails,
> {
  readonly onOverlayOpenChange: (open: boolean, details: TDetails) => void
  readonly bindCommitOpenChange: (
    handler: SelectionCommitOpenChangeHandler,
  ) => void
}

/**
 * Resolves the circular hook dependency between `useAdaptiveOverlay`
 * (which needs `onOpenChange` before returning `surface`/`edge`/`close`) and
 * `useSelectionCommit` (which needs `surface`/`edge`/`requestClose` before
 * returning `handleOpenChange`).
 */
export function useSelectionCommitOpenChangeBridge<
  TDetails extends SelectionCommitOpenChangeDetails,
>({
  onOpenChange,
  preventOpen = false,
  onAfterOpenChange,
}: UseSelectionCommitOpenChangeBridgeOptions<TDetails>): UseSelectionCommitOpenChangeBridgeResult<TDetails> {
  const commitOpenChangeRef = useRef<SelectionCommitOpenChangeHandler | null>(
    null,
  )
  const latestOptionsRef = useRef({
    onOpenChange,
    preventOpen,
    onAfterOpenChange,
  })

  useIsomorphicLayoutEffect(() => {
    const latest = latestOptionsRef.current
    latest.onOpenChange = onOpenChange
    latest.preventOpen = preventOpen
    latest.onAfterOpenChange = onAfterOpenChange
  })

  const onOverlayOpenChange = useCallback(
    (nextOpen: boolean, details: TDetails) => {
      if (details.isCanceled) {
        return
      }
      const {
        onOpenChange: notifyOpenChange,
        preventOpen: isOpenPrevented,
        onAfterOpenChange: afterOpenChange,
      } = latestOptionsRef.current
      if (nextOpen && isOpenPrevented) {
        details.cancel()
        return
      }
      if (commitOpenChangeRef.current !== null) {
        commitOpenChangeRef.current(nextOpen, details, notifyOpenChange)
      } else {
        notifyOpenChange?.(nextOpen, details)
      }
      if (!details.isCanceled) {
        afterOpenChange?.(nextOpen, details)
      }
    },
    [],
  )

  const bindCommitOpenChange = useCallback(
    (handler: SelectionCommitOpenChangeHandler) => {
      commitOpenChangeRef.current = handler
    },
    [],
  )

  return { onOverlayOpenChange, bindCommitOpenChange }
}

export interface SelectionCommitInputGuard {
  readonly subscribe: (onStoreChange: () => void) => () => void
  readonly getSnapshot: () => boolean
  readonly getServerSnapshot: () => boolean
  readonly hasRegisteredPendingInputs: () => boolean
}

export interface UseSelectionCommitResult<
  T,
> extends SelectionCommitContextValue<T> {
  readonly contextValue: SelectionCommitContextValue<T>
  readonly handleOpenChange: SelectionCommitOpenChangeHandler
  /**
   * Synchronizes the internal uncontrolled committed value and clears any
   * active Staged Draft without invoking `onValueChange` (e.g. for native
   * HTML `<form>` reset or external host picker synchronization).
   */
  readonly setCommittedValue: (next: T | ((prev: T) => T)) => void
  readonly registerPendingInput: (
    controller: PendingInputController,
  ) => () => void
  readonly flushPendingInputs: () => boolean
  readonly discardPendingInputs: () => void
  readonly hasDirtyPendingInputs: () => boolean
  readonly hasRegisteredPendingInputs: () => boolean
  readonly inputGuard: SelectionCommitInputGuard
}

interface DeriveCommitSnapshotInput<T> {
  readonly draft: DraftBuffer<T>
  readonly committed: T
  readonly emptyValue: T
  readonly resetValue: T
  readonly resolvedMode: SelectionCommitMode
  readonly isEqual: (a: T, b: T) => boolean
  readonly isEmptyProp: ((value: T) => boolean) | undefined
  readonly isDraftValid: ((value: T) => boolean) | undefined
  readonly canClearOption: boolean | undefined
}

function deriveCommitSnapshot<T>({
  draft,
  committed,
  emptyValue,
  resetValue,
  resolvedMode,
  isEqual,
  isEmptyProp,
  isDraftValid,
  canClearOption,
}: DeriveCommitSnapshotInput<T>) {
  const value: T = draft.active ? draft.value : committed
  const isDirty = draft.active && !isEqual(draft.value, committed)
  const isEmpty = isEmptyProp ? isEmptyProp(value) : isEqual(value, emptyValue)
  const canCommit = isDraftValid ? isDraftValid(value) : true
  const isEmptyValid = isDraftValid ? isDraftValid(emptyValue) : true
  const isResetValid = isDraftValid ? isDraftValid(resetValue) : true
  const isClearAllowed = (canClearOption ?? true) && isEmptyValid
  const canClear = isClearAllowed && !isEmpty
  const canReset = !isEqual(value, resetValue) && isResetValid
  const mode: SelectionCommitMode =
    draft.active && draft.staged && isDirty ? "staged" : resolvedMode

  return {
    value,
    isDirty,
    isEmpty,
    canCommit,
    canClear,
    isClearAllowed,
    canReset,
    mode,
  }
}

/**
 * Pure render-time derivation and event-handler Selection Commit engine.
 * - Derives `value`, `resetValue`, `isDirty`, `isEmpty`, `canCommit`, `canClear`,
 *   `canReset`, and the opening Selection Commit policy synchronously during render.
 *   A dirty staged edit also stays staged while settling a controlled dismissal.
 * - Transient immediate drafts (such as half-ranges) carry `staged: false` so
 *   they never trigger the latch or flash `SelectionCommitFooter`.
 * - Tracks private draft/uncontrolled mirrors strictly inside event handlers so
 *   `actions` and `handleOpenChange` stay referentially stable across Staged
 *   Draft edits (preventing action-only consumers like `SelectionCommitCancel`
 *   from re-rendering on every selection click).
 * - Handles `dismissPolicy` (`"discard"`, `"commit"`, `"prevent"`) and staged
 *   `item-press` cancellation inside `handleOpenChange`.
 */
export function useSelectionCommit<T>({
  value: valueProp,
  defaultValue,
  resetValue: resetValueProp,
  isControlled: isControlledProp,
  emptyValue,
  onValueChange,
  open,
  isOpenControlled = false,
  surface,
  edge,
  commitMode,
  defaultCommitMode = IMMEDIATE_COMMIT_DEFAULTS,
  dismissPolicy = "discard",
  isEqual = areValuesEqual,
  isEmpty: isEmptyProp,
  isDraftValid,
  canClear: canClearOption,
  closeOnCommit = true,
  closeOnImmediateSelect = false,
  requestClose,
  onCancel,
  onDirtyDismissAttempt,
}: UseSelectionCommitOptions<T>): UseSelectionCommitResult<T> {
  const isControlled = isControlledProp ?? valueProp !== undefined
  const initialUncontrolledValue: T =
    defaultValue !== undefined ? defaultValue : emptyValue
  const resolvedResetValue: T =
    resetValueProp !== undefined
      ? resetValueProp
      : defaultValue !== undefined
        ? defaultValue
        : emptyValue

  const [uncontrolledValue, setUncontrolledValue] = useState<T>(
    () => initialUncontrolledValue,
  )
  const [draftBuffer, setDraftBuffer] = useState<DraftBuffer<T>>(
    () => INACTIVE_DRAFT,
  )

  const uncontrolledValueRef = useRef<T>(initialUncontrolledValue)
  const draftBufferRef = useRef<DraftBuffer<T>>(INACTIVE_DRAFT)
  const explicitCloseRef = useRef(false)
  const transitionSeqRef = useRef(0)
  const commitGenRef = useRef(0)
  const prevOpenRef = useRef<boolean | undefined>(open)
  const pendingControlledCloseRef = useRef<{
    readonly details: SelectionCommitOpenChangeDetails
    readonly explicit: boolean
    cancel: () => void
  } | null>(null)
  const pendingInputsRef = useRef<Set<PendingInputController> | null>(null)
  const pendingInputListenersRef =
    useRef<Set<PendingInputGuardListener> | null>(null)

  const controlledCommittedValue: T =
    isControlled && valueProp !== undefined ? valueProp : emptyValue
  const committedValue: T = isControlled
    ? controlledCommittedValue
    : uncontrolledValue

  const activeSurface = normalizeSurfaceKind(surface)
  const resolvedMode = useValueWhileOpen(
    open === true,
    resolveCommitMode(commitMode, activeSurface, defaultCommitMode),
  )

  const { value, isDirty, isEmpty, canCommit, canClear, canReset, mode } =
    deriveCommitSnapshot({
      draft: draftBuffer,
      committed: committedValue,
      emptyValue,
      resetValue: resolvedResetValue,
      resolvedMode,
      isEqual,
      isEmptyProp,
      isDraftValid,
      canClearOption,
    })

  const latestConfigRef = useRef({
    isControlled,
    isOpenControlled,
    controlledCommittedValue,
    emptyValue,
    resolvedResetValue,
    resolvedMode,
    dismissPolicy,
    isEqual,
    isEmptyProp,
    isDraftValid,
    canClearOption,
    closeOnCommit,
    closeOnImmediateSelect,
    requestClose,
    onValueChange,
    onCancel,
    onDirtyDismissAttempt,
  })

  useIsomorphicLayoutEffect(() => {
    commitGenRef.current += 1
    const cfg = latestConfigRef.current
    cfg.isControlled = isControlled
    cfg.isOpenControlled = isOpenControlled
    cfg.controlledCommittedValue = controlledCommittedValue
    cfg.emptyValue = emptyValue
    cfg.resolvedResetValue = resolvedResetValue
    cfg.resolvedMode = resolvedMode
    cfg.dismissPolicy = dismissPolicy
    cfg.isEqual = isEqual
    cfg.isEmptyProp = isEmptyProp
    cfg.isDraftValid = isDraftValid
    cfg.canClearOption = canClearOption
    cfg.closeOnCommit = closeOnCommit
    cfg.closeOnImmediateSelect = closeOnImmediateSelect
    cfg.requestClose = requestClose
    cfg.onValueChange = onValueChange
    cfg.onCancel = onCancel
    cfg.onDirtyDismissAttempt = onDirtyDismissAttempt
  })

  const clearPendingControlledClose = useCallback(() => {
    const pending = pendingControlledCloseRef.current
    if (pending !== null) {
      pending.cancel()
      pendingControlledCloseRef.current = null
    }
  }, [])

  const schedulePendingControlledClose = useCallback(
    (details: SelectionCommitOpenChangeDetails, explicit: boolean) => {
      clearPendingControlledClose()
      const scheduledAtCommitGen = commitGenRef.current
      const record: {
        readonly details: SelectionCommitOpenChangeDetails
        readonly explicit: boolean
        cancel: () => void
      } = {
        details,
        explicit,
        cancel: NOOP,
      }
      pendingControlledCloseRef.current = record
      // If a render already committed with `open` still `true`, clear after
      // frame 1; otherwise wait two frames so React 19
      // `startTransition(() => setOpen(false))` yields never misclassify user
      // dismissals as external closes (falling back to `queueMicrotask` when
      // `requestAnimationFrame` is unavailable).
      record.cancel = scheduleDoubleAnimationFrame(
        () => {
          if (pendingControlledCloseRef.current === record) {
            pendingControlledCloseRef.current = null
          }
        },
        () => commitGenRef.current > scheduledAtCommitGen,
      )
      return record
    },
    [clearPendingControlledClose],
  )

  useIsomorphicLayoutEffect(
    () => () => {
      clearPendingControlledClose()
    },
    [clearPendingControlledClose],
  )

  const updateDraftBuffer = useCallback((next: DraftBuffer<T>) => {
    transitionSeqRef.current += 1
    draftBufferRef.current = next
    setDraftBuffer(next)
  }, [])

  const updateUncontrolledValue = useCallback((next: T) => {
    transitionSeqRef.current += 1
    uncontrolledValueRef.current = next
    setUncontrolledValue(next)
  }, [])

  const closeExplicitly = useCallback(() => {
    const close = latestConfigRef.current.requestClose
    if (close === undefined) {
      return
    }
    explicitCloseRef.current = true
    try {
      close()
    } finally {
      explicitCloseRef.current = false
    }
  }, [])

  const readCurrentSnapshot = useCallback(() => {
    const config = latestConfigRef.current
    const currentDraft = draftBufferRef.current
    const currentCommitted = config.isControlled
      ? config.controlledCommittedValue
      : uncontrolledValueRef.current
    return {
      config,
      currentDraft,
      currentCommitted,
      snapshot: deriveCommitSnapshot({
        draft: currentDraft,
        committed: currentCommitted,
        emptyValue: config.emptyValue,
        resetValue: config.resolvedResetValue,
        resolvedMode: config.resolvedMode,
        isEqual: config.isEqual,
        isEmptyProp: config.isEmptyProp,
        isDraftValid: config.isDraftValid,
        canClearOption: config.canClearOption,
      }),
    }
  }, [])

  const applyValueTransition = useCallback(
    (next: T | ((prev: T) => T), shouldCloseOnImmediate: boolean) => {
      clearPendingControlledClose()
      const { config, currentCommitted, snapshot } = readCurrentSnapshot()
      const nextValue = isUpdater(next) ? next(snapshot.value) : next

      if (snapshot.mode === "staged") {
        updateDraftBuffer(
          config.isEqual(nextValue, currentCommitted)
            ? INACTIVE_DRAFT
            : { active: true, value: nextValue, staged: true },
        )
        return
      }

      const nextValid = config.isDraftValid
        ? config.isDraftValid(nextValue)
        : true
      if (!nextValid) {
        updateDraftBuffer(
          config.isEqual(nextValue, currentCommitted)
            ? INACTIVE_DRAFT
            : { active: true, value: nextValue, staged: false },
        )
        return
      }

      if (!config.isEqual(nextValue, currentCommitted)) {
        const seq = ++transitionSeqRef.current
        const vetoResult = config.onValueChange?.(nextValue)
        if (vetoResult === false) {
          return
        }
        if (transitionSeqRef.current !== seq) {
          return
        }
        updateDraftBuffer(INACTIVE_DRAFT)
        if (!config.isControlled) {
          updateUncontrolledValue(nextValue)
        }
      } else {
        updateDraftBuffer(INACTIVE_DRAFT)
      }
      if (shouldCloseOnImmediate) {
        closeExplicitly()
      }
    },
    [
      clearPendingControlledClose,
      closeExplicitly,
      readCurrentSnapshot,
      updateDraftBuffer,
      updateUncontrolledValue,
    ],
  )

  const notifyPendingInputListeners = useCallback(() => {
    const listeners = pendingInputListenersRef.current
    if (listeners === null || listeners.size === 0) {
      return
    }
    for (const registration of [...listeners]) {
      if (listeners.has(registration)) {
        registration.callback()
      }
    }
  }, [])

  const subscribePendingInputs = useCallback((listener: () => void) => {
    let listeners = pendingInputListenersRef.current
    if (listeners === null) {
      listeners = new Set()
      pendingInputListenersRef.current = listeners
    }
    const registration: PendingInputGuardListener = { callback: listener }
    listeners.add(registration)
    let unsubscribed = false
    return () => {
      if (unsubscribed) {
        return
      }
      unsubscribed = true
      listeners.delete(registration)
    }
  }, [])

  const registerPendingInput = useCallback(
    (controller: PendingInputController) => {
      let registry = pendingInputsRef.current
      if (registry === null) {
        registry = new Set()
        pendingInputsRef.current = registry
      }
      const wasEmpty = registry.size === 0
      registry.add(controller)
      if (wasEmpty && registry.size > 0) {
        notifyPendingInputListeners()
      }
      return () => {
        if (registry.delete(controller) && registry.size === 0) {
          notifyPendingInputListeners()
        }
      }
    },
    [notifyPendingInputListeners],
  )

  const hasRegisteredPendingInputs = useCallback(
    () =>
      pendingInputsRef.current !== null && pendingInputsRef.current.size > 0,
    [],
  )

  const flushPendingInputs = useCallback((): boolean => {
    const registry = pendingInputsRef.current
    if (registry === null || registry.size === 0) {
      return true
    }
    let allValid = true
    for (const controller of [...registry]) {
      if (!controller.flushPendingInput()) {
        allValid = false
      }
    }
    return allValid
  }, [])

  const discardPendingInputs = useCallback(() => {
    const registry = pendingInputsRef.current
    if (registry === null || registry.size === 0) {
      return
    }
    for (const controller of [...registry]) {
      controller.discardPendingInput()
    }
  }, [])

  const hasDirtyPendingInputs = useCallback((): boolean => {
    const registry = pendingInputsRef.current
    if (registry === null || registry.size === 0) {
      return false
    }
    for (const controller of registry) {
      if (controller.hasDirtyPendingInput?.() === true) {
        return true
      }
    }
    return false
  }, [])

  const setCommittedValue = useCallback(
    (next: T | ((prev: T) => T)) => {
      clearPendingControlledClose()
      discardPendingInputs()
      updateDraftBuffer(INACTIVE_DRAFT)
      if (!latestConfigRef.current.isControlled) {
        const nextValue = isUpdater(next)
          ? next(uncontrolledValueRef.current)
          : next
        updateUncontrolledValue(nextValue)
      }
    },
    [
      clearPendingControlledClose,
      discardPendingInputs,
      updateDraftBuffer,
      updateUncontrolledValue,
    ],
  )

  const select = useCallback(
    (next: T | ((prev: T) => T), options?: SelectionCommitSelectOptions) => {
      const shouldClose =
        options?.close ?? latestConfigRef.current.closeOnImmediateSelect
      applyValueTransition(next, shouldClose)
    },
    [applyValueTransition],
  )

  const commit = useCallback(
    (onCommitted?: (value: T) => void): boolean => {
      clearPendingControlledClose()
      if (!flushPendingInputs()) {
        return false
      }
      const { config, snapshot } = readCurrentSnapshot()

      if (!snapshot.canCommit) {
        return false
      }
      if (snapshot.isDirty) {
        const seq = ++transitionSeqRef.current
        const vetoResult = config.onValueChange?.(snapshot.value)
        if (vetoResult === false) {
          return false
        }
        if (transitionSeqRef.current !== seq) {
          return true
        }
        if (!config.isControlled) {
          updateUncontrolledValue(snapshot.value)
        }
        if (typeof onCommitted === "function") {
          onCommitted(snapshot.value)
        }
      }
      updateDraftBuffer(INACTIVE_DRAFT)
      if (config.closeOnCommit) {
        closeExplicitly()
      }
      return true
    },
    [
      clearPendingControlledClose,
      closeExplicitly,
      flushPendingInputs,
      readCurrentSnapshot,
      updateDraftBuffer,
      updateUncontrolledValue,
    ],
  )

  const clear = useCallback(() => {
    const { config, snapshot } = readCurrentSnapshot()
    if (!snapshot.isClearAllowed) {
      return
    }
    if (!snapshot.canClear) {
      if (hasDirtyPendingInputs()) {
        clearPendingControlledClose()
        discardPendingInputs()
      }
      return
    }
    clearPendingControlledClose()
    discardPendingInputs()
    applyValueTransition(config.emptyValue, false)
  }, [
    applyValueTransition,
    clearPendingControlledClose,
    discardPendingInputs,
    hasDirtyPendingInputs,
    readCurrentSnapshot,
  ])

  const reset = useCallback(() => {
    clearPendingControlledClose()
    const { config, snapshot } = readCurrentSnapshot()
    if (!snapshot.canReset) {
      if (hasDirtyPendingInputs()) {
        discardPendingInputs()
      }
      return
    }
    discardPendingInputs()
    applyValueTransition(config.resolvedResetValue, false)
  }, [
    applyValueTransition,
    clearPendingControlledClose,
    discardPendingInputs,
    hasDirtyPendingInputs,
    readCurrentSnapshot,
  ])

  const discard = useCallback(() => {
    clearPendingControlledClose()
    discardPendingInputs()
    updateDraftBuffer(INACTIVE_DRAFT)
  }, [clearPendingControlledClose, discardPendingInputs, updateDraftBuffer])

  const cancel = useCallback(() => {
    clearPendingControlledClose()
    const { config, snapshot } = readCurrentSnapshot()

    discardPendingInputs()
    if (snapshot.isDirty) {
      config.onCancel?.(snapshot.value)
    }
    updateDraftBuffer(INACTIVE_DRAFT)
    closeExplicitly()
  }, [
    clearPendingControlledClose,
    closeExplicitly,
    discardPendingInputs,
    readCurrentSnapshot,
    updateDraftBuffer,
  ])

  const settleDismissal = useCallback(
    (details: SelectionCommitOpenChangeDetails) => {
      const { config, currentDraft, snapshot } = readCurrentSnapshot()

      if (snapshot.mode === "immediate") {
        if (currentDraft.active) {
          updateDraftBuffer(INACTIVE_DRAFT)
        }
        discardPendingInputs()
        return
      }

      if (config.dismissPolicy === "prevent") {
        if (snapshot.isDirty) {
          config.onCancel?.(snapshot.value, details)
        }
        updateDraftBuffer(INACTIVE_DRAFT)
        discardPendingInputs()
        return
      }

      if (config.dismissPolicy === "commit") {
        const flushed = flushPendingInputs()
        const postFlush = readCurrentSnapshot()
        if (
          flushed &&
          postFlush.snapshot.isDirty &&
          postFlush.snapshot.canCommit
        ) {
          const seq = ++transitionSeqRef.current
          const vetoResult = postFlush.config.onValueChange?.(
            postFlush.snapshot.value,
          )
          if (vetoResult === false) {
            discardPendingInputs()
          } else if (transitionSeqRef.current === seq) {
            if (!postFlush.config.isControlled) {
              updateUncontrolledValue(postFlush.snapshot.value)
            }
          }
        } else {
          if (postFlush.snapshot.isDirty) {
            postFlush.config.onCancel?.(postFlush.snapshot.value, details)
          }
          if (!flushed || !postFlush.snapshot.canCommit) {
            discardPendingInputs()
          }
        }
        updateDraftBuffer(INACTIVE_DRAFT)
        return
      }

      if (snapshot.isDirty) {
        config.onCancel?.(snapshot.value, details)
      }
      updateDraftBuffer(INACTIVE_DRAFT)
      discardPendingInputs()
    },
    [
      discardPendingInputs,
      flushPendingInputs,
      readCurrentSnapshot,
      updateDraftBuffer,
      updateUncontrolledValue,
    ],
  )

  useIsomorphicLayoutEffect(() => {
    const prevOpen = prevOpenRef.current
    prevOpenRef.current = open

    if (!isOpenControlled) {
      return
    }

    if (prevOpen === true && open === false) {
      const pending = pendingControlledCloseRef.current
      clearPendingControlledClose()
      if (pending !== null) {
        if (!pending.explicit) {
          settleDismissal(pending.details)
        }
        return
      }
      // External `open: true -> false` transition: silently discard draft &
      // pending inputs without emitting `onCancel`, `onValueChange`, or
      // `onDirtyDismissAttempt`.
      discardPendingInputs()
      if (draftBufferRef.current.active) {
        updateDraftBuffer(INACTIVE_DRAFT)
      }
    } else if (open === true) {
      clearPendingControlledClose()
    }
  }, [
    clearPendingControlledClose,
    discardPendingInputs,
    isOpenControlled,
    open,
    settleDismissal,
    updateDraftBuffer,
  ])

  const handleOpenChange = useCallback<SelectionCommitOpenChangeHandler>(
    (nextOpen, details, notifyOpenChange) => {
      if (details.isCanceled) {
        return
      }

      if (nextOpen) {
        clearPendingControlledClose()
        notifyOpenChange?.(nextOpen, details)
        return
      }

      if (explicitCloseRef.current) {
        if (latestConfigRef.current.isOpenControlled) {
          const scheduled = schedulePendingControlledClose(details, true)
          try {
            notifyOpenChange?.(nextOpen, details)
          } catch (error) {
            if (pendingControlledCloseRef.current === scheduled) {
              clearPendingControlledClose()
            }
            throw error
          }
          if (
            details.isCanceled &&
            pendingControlledCloseRef.current === scheduled
          ) {
            clearPendingControlledClose()
          }
          return
        }
        notifyOpenChange?.(nextOpen, details)
        return
      }

      const { config, snapshot } = readCurrentSnapshot()

      if (snapshot.mode === "staged" && details.reason === "item-press") {
        details.cancel()
        return
      }

      const hasDirtyInput = hasDirtyPendingInputs()

      if (
        config.dismissPolicy === "prevent" &&
        (PREVENTABLE_DISMISS_REASONS.has(details.reason) ||
          (details.reason === "none" && details.event?.type === "keydown")) &&
        ((snapshot.mode === "staged" && snapshot.isDirty) || hasDirtyInput)
      ) {
        details.cancel()
        config.onDirtyDismissAttempt?.(details)
        return
      }

      if (config.isOpenControlled) {
        const scheduled = schedulePendingControlledClose(details, false)
        try {
          notifyOpenChange?.(nextOpen, details)
        } catch (error) {
          if (pendingControlledCloseRef.current === scheduled) {
            clearPendingControlledClose()
          }
          throw error
        }
        if (
          details.isCanceled &&
          pendingControlledCloseRef.current === scheduled
        ) {
          clearPendingControlledClose()
        }
        return
      }

      notifyOpenChange?.(nextOpen, details)
      if (details.isCanceled) {
        return
      }

      settleDismissal(details)
    },
    [
      clearPendingControlledClose,
      hasDirtyPendingInputs,
      readCurrentSnapshot,
      schedulePendingControlledClose,
      settleDismissal,
    ],
  )

  const state = useMemo<SelectionCommitState<T>>(
    () => ({
      value,
      committedValue,
      resetValue: resolvedResetValue,
      mode,
      isDirty,
      isEmpty,
      canCommit,
      canClear,
      canReset,
    }),
    [
      canClear,
      canCommit,
      canReset,
      committedValue,
      isDirty,
      isEmpty,
      mode,
      resolvedResetValue,
      value,
    ],
  )

  const actions = useMemo<SelectionCommitActions<T>>(
    () => ({
      select,
      commit,
      clear,
      reset,
      discard,
      cancel,
    }),
    [cancel, clear, commit, discard, reset, select],
  )

  const meta = useMemo<SelectionCommitMeta>(
    () => ({
      activeSurface,
      edge,
    }),
    [activeSurface, edge],
  )

  const contextValue = useMemo<SelectionCommitContextValue<T>>(
    () => ({
      state,
      actions,
      meta,
    }),
    [actions, meta, state],
  )

  const inputGuard = useMemo<SelectionCommitInputGuard>(
    () => ({
      subscribe: subscribePendingInputs,
      getSnapshot: hasRegisteredPendingInputs,
      getServerSnapshot: getFalseSnapshot,
      hasRegisteredPendingInputs,
    }),
    [hasRegisteredPendingInputs, subscribePendingInputs],
  )

  return useMemo(
    () => ({
      state,
      actions,
      meta,
      contextValue,
      handleOpenChange,
      setCommittedValue,
      registerPendingInput,
      flushPendingInputs,
      discardPendingInputs,
      hasDirtyPendingInputs,
      hasRegisteredPendingInputs,
      inputGuard,
    }),
    [
      actions,
      contextValue,
      discardPendingInputs,
      flushPendingInputs,
      handleOpenChange,
      hasDirtyPendingInputs,
      hasRegisteredPendingInputs,
      inputGuard,
      meta,
      registerPendingInput,
      setCommittedValue,
      state,
    ],
  )
}

export const SelectionCommitContext =
  createContext<SelectionCommitContextValue | null>(null)

const SelectionCommitActionsContext =
  createContext<SelectionCommitActions | null>(null)

const SelectionCommitMetaContext = createContext<SelectionCommitMeta | null>(
  null,
)

export interface SelectionCommitFlags {
  readonly mode: SelectionCommitMode
  readonly canCommit: boolean
  readonly canClear: boolean
  readonly canReset: boolean
}

const SelectionCommitModeContext = createContext<SelectionCommitMode | null>(
  null,
)

const SelectionCommitFlagsContext = createContext<SelectionCommitFlags | null>(
  null,
)

const SelectionCommitInputGuardContext =
  createContext<SelectionCommitInputGuard | null>(null)

export interface SelectionCommitProviderProps<T = unknown> {
  readonly value: SelectionCommitContextValue<T>
  readonly inputGuard?: SelectionCommitInputGuard | undefined
  readonly children: ReactNode
}

export function SelectionCommitProvider<T = unknown>({
  value,
  inputGuard,
  children,
}: SelectionCommitProviderProps<T>) {
  const { mode, canCommit, canClear, canReset } = value.state
  const flags = useMemo<SelectionCommitFlags>(
    () => ({ mode, canCommit, canClear, canReset }),
    [canClear, canCommit, canReset, mode],
  )

  return (
    <SelectionCommitContext value={value as SelectionCommitContextValue}>
      <SelectionCommitActionsContext
        value={value.actions as SelectionCommitActions}
      >
        <SelectionCommitMetaContext value={value.meta}>
          <SelectionCommitModeContext value={mode}>
            <SelectionCommitFlagsContext value={flags}>
              <SelectionCommitInputGuardContext value={inputGuard ?? null}>
                {children}
              </SelectionCommitInputGuardContext>
            </SelectionCommitFlagsContext>
          </SelectionCommitModeContext>
        </SelectionCommitMetaContext>
      </SelectionCommitActionsContext>
    </SelectionCommitContext>
  )
}

export function useSelectionCommitContext<
  T = unknown,
>(): SelectionCommitContextValue<T> {
  const context = use(SelectionCommitContext)
  if (context === null) {
    throw new Error(
      "useSelectionCommitContext must be used within a SelectionCommitProvider.",
    )
  }
  return context as SelectionCommitContextValue<T>
}

export function useSelectionCommitActions<
  T = unknown,
>(): SelectionCommitActions<T> {
  const actions = use(SelectionCommitActionsContext)
  if (actions !== null) {
    return actions as SelectionCommitActions<T>
  }
  const context = use(SelectionCommitContext)
  if (context === null) {
    throw new Error(
      "useSelectionCommitActions must be used within a SelectionCommitProvider.",
    )
  }
  return context.actions as SelectionCommitActions<T>
}

/**
 * Reads only the `meta` slice of `SelectionCommitContext`, avoiding re-renders
 * on Staged Draft value changes.
 */
export function useSelectionCommitMeta(): SelectionCommitMeta {
  const meta = use(SelectionCommitMetaContext)
  if (meta !== null) {
    return meta
  }
  const context = use(SelectionCommitContext)
  if (context === null) {
    throw new Error(
      "useSelectionCommitMeta must be used within a SelectionCommitProvider.",
    )
  }
  return context.meta
}

function useSelectionCommitMode(): SelectionCommitMode {
  const mode = use(SelectionCommitModeContext)
  if (mode !== null) {
    return mode
  }
  const context = use(SelectionCommitContext)
  if (context === null) {
    throw new Error(
      "useSelectionCommitMode must be used within a SelectionCommitProvider.",
    )
  }
  return context.state.mode
}

/**
 * Reads only the memoized boolean/mode flags slice (`{ mode, canCommit, canClear, canReset }`),
 * avoiding footer button re-renders on Staged Draft edits when flags stay unchanged.
 */
export function useSelectionCommitFlags(): SelectionCommitFlags {
  const flags = use(SelectionCommitFlagsContext)
  if (flags !== null) {
    return flags
  }
  const context = use(SelectionCommitContext)
  if (context === null) {
    throw new Error(
      "useSelectionCommitFlags must be used within a SelectionCommitProvider.",
    )
  }
  return {
    mode: context.state.mode,
    canCommit: context.state.canCommit,
    canClear: context.state.canClear,
    canReset: context.state.canReset,
  }
}

export interface SelectionCommitFooterProps extends ComponentProps<"div"> {
  readonly visibility?: "staged" | "always" | undefined
}

/**
 * Sticky Zone 3 footer for staged pickers.
 * - Defaults `visibility="staged"`, returning `null` in `"immediate"` mode.
 * - Renders `SelectionCommitClear` + `SelectionCommitApply` when given no children.
 * - Carries design padding only (`px-3 py-2.5`); the enclosing overlay
 *   container owns bottom safe-area and `--drawer-keyboard-inset` clearance
 *   underneath.
 */
export function SelectionCommitFooter({
  visibility = "staged",
  className,
  children,
  ...props
}: SelectionCommitFooterProps) {
  const mode = useSelectionCommitMode()
  const meta = useSelectionCommitMeta()

  if (visibility === "staged" && mode === "immediate") {
    return null
  }

  return (
    <div
      data-slot="selection-commit-footer"
      data-picker-zone="footer"
      data-surface={meta.activeSurface}
      data-edge={meta.edge}
      data-mode={mode}
      className={cn(
        "flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border px-3 py-2.5",
        className,
      )}
      {...props}
    >
      {children ?? (
        <>
          <SelectionCommitClear className="me-auto" />
          <SelectionCommitApply />
        </>
      )}
    </div>
  )
}

type ActionButtonClickEvent = Parameters<
  NonNullable<ComponentProps<typeof Button>["onClick"]>
>[0]

type ActionButtonMouseDownEvent = Parameters<
  NonNullable<ComponentProps<typeof Button>["onMouseDown"]>
>[0]

export interface SelectionCommitActionButtonProps extends Omit<
  ComponentProps<typeof Button>,
  "className"
> {
  readonly className?: string | undefined
}

const SELECTION_COMMIT_ACTION_BUTTON_CLASS =
  "[--selection-commit-action-min:auto] any-pointer-coarse:[--selection-commit-action-min:2.75rem] data-[surface=drawer]:[--selection-commit-action-min:2.75rem] data-[surface=sheet]:[--selection-commit-action-min:2.75rem] [:where(&)]:min-h-(--selection-commit-action-min) [:where(&)]:min-w-(--selection-commit-action-min)"

interface InternalSelectionCommitActionButtonProps extends SelectionCommitActionButtonProps {
  readonly slot: string
  readonly surface: SelectionCommitSurfaceKind
  readonly onAction: () => void
  readonly discardInputAttr?: "" | undefined
}

function SelectionCommitActionButton({
  slot,
  surface,
  onAction,
  discardInputAttr,
  onClick,
  className,
  ...props
}: InternalSelectionCommitActionButtonProps) {
  const handleClick = (event: ActionButtonClickEvent) => {
    onClick?.(event)
    if (!event.defaultPrevented) {
      onAction()
    }
  }

  return (
    <Button
      data-slot={slot}
      data-surface={surface}
      data-selection-commit-discard-input={discardInputAttr}
      onClick={handleClick}
      className={cn(SELECTION_COMMIT_ACTION_BUTTON_CLASS, className)}
      {...props}
    />
  )
}

function SelectionCommitDiscardActionButton({
  onMouseDown,
  ...props
}: Omit<InternalSelectionCommitActionButtonProps, "discardInputAttr">) {
  const inputGuard = use(SelectionCommitInputGuardContext)
  const hasPendingInputRegistrations = useSyncExternalStore(
    inputGuard !== null ? inputGuard.subscribe : subscribeNoop,
    inputGuard !== null ? inputGuard.getSnapshot : getFalseSnapshot,
    inputGuard !== null ? inputGuard.getServerSnapshot : getFalseSnapshot,
  )

  const handleMouseDown = (event: ActionButtonMouseDownEvent) => {
    onMouseDown?.(event)
    if (
      !event.defaultPrevented &&
      event.button === 0 &&
      inputGuard?.hasRegisteredPendingInputs()
    ) {
      event.preventDefault()
    }
  }

  return (
    <SelectionCommitActionButton
      discardInputAttr={hasPendingInputRegistrations ? "" : undefined}
      onMouseDown={handleMouseDown}
      {...props}
    />
  )
}

export function SelectionCommitApply({
  variant = "default",
  disabled: disabledProp,
  children = "Apply",
  ...props
}: SelectionCommitActionButtonProps) {
  const flags = useSelectionCommitFlags()
  const actions = useSelectionCommitActions()
  const meta = useSelectionCommitMeta()

  if (flags.mode === "immediate") {
    return null
  }

  return (
    <SelectionCommitActionButton
      slot="selection-commit-apply"
      surface={meta.activeSurface}
      variant={variant}
      disabled={disabledProp ?? !flags.canCommit}
      onAction={actions.commit}
      {...props}
    >
      {children}
    </SelectionCommitActionButton>
  )
}

export function SelectionCommitClear({
  variant = "ghost",
  disabled: disabledProp,
  children = "Clear",
  ...props
}: SelectionCommitActionButtonProps) {
  const flags = useSelectionCommitFlags()
  const actions = useSelectionCommitActions()
  const meta = useSelectionCommitMeta()

  return (
    <SelectionCommitDiscardActionButton
      slot="selection-commit-clear"
      surface={meta.activeSurface}
      variant={variant}
      disabled={disabledProp ?? !flags.canClear}
      onAction={actions.clear}
      {...props}
    >
      {children}
    </SelectionCommitDiscardActionButton>
  )
}

export function SelectionCommitReset({
  variant = "ghost",
  disabled: disabledProp,
  children = "Reset",
  ...props
}: SelectionCommitActionButtonProps) {
  const flags = useSelectionCommitFlags()
  const actions = useSelectionCommitActions()
  const meta = useSelectionCommitMeta()

  return (
    <SelectionCommitDiscardActionButton
      slot="selection-commit-reset"
      surface={meta.activeSurface}
      variant={variant}
      disabled={disabledProp ?? !flags.canReset}
      onAction={actions.reset}
      {...props}
    >
      {children}
    </SelectionCommitDiscardActionButton>
  )
}

export function SelectionCommitCancel({
  variant = "outline",
  disabled = false,
  children = "Cancel",
  ...props
}: SelectionCommitActionButtonProps) {
  const mode = useSelectionCommitMode()
  const actions = useSelectionCommitActions()
  const meta = useSelectionCommitMeta()

  if (mode === "immediate") {
    return null
  }

  return (
    <SelectionCommitDiscardActionButton
      slot="selection-commit-cancel"
      surface={meta.activeSurface}
      variant={variant}
      disabled={disabled}
      onAction={actions.cancel}
      {...props}
    >
      {children}
    </SelectionCommitDiscardActionButton>
  )
}
