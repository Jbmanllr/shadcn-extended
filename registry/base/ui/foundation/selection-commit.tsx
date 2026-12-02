"use client"

import {
  createContext,
  use,
  useCallback,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  normalizeSurfaceKind,
  type EdgeDirection,
} from "@/lib/responsive-engine"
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
  type SelectionCommitActions,
  type SelectionCommitContextValue,
  type SelectionCommitInput,
  type SelectionCommitMeta,
  type SelectionCommitMode,
  type SelectionCommitOpenChangeDetails,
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
  type DraftBuffer,
  type SelectionCommitActions,
  type SelectionCommitContextValue,
  type SelectionCommitInput,
  type SelectionCommitMeta,
  type SelectionCommitMode,
  type SelectionCommitOpenChangeDetails,
  type SelectionCommitState,
  type SelectionCommitSurfaceKind,
  type SelectionDateRange,
  type StagedDismissPolicy,
}

const INACTIVE_DRAFT: DraftBuffer<never> = Object.freeze({ active: false })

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
  readonly onValueChange?: ((value: T) => void) | undefined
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
  readonly canReset?: boolean | undefined
  readonly closeOnCommit?: boolean | undefined
  readonly closeOnImmediateSelect?: boolean | undefined
  readonly requestClose?: (() => void) | undefined
  readonly onCancel?:
    ((draft: T, details?: SelectionCommitOpenChangeDetails) => void) | undefined
  readonly onDirtyDismissAttempt?:
    ((details: SelectionCommitOpenChangeDetails) => void) | undefined
}

export interface UseSelectionCommitResult<
  T,
> extends SelectionCommitContextValue<T> {
  readonly contextValue: SelectionCommitContextValue<T>
  readonly handleOpenChange: (
    nextOpen: boolean,
    details: SelectionCommitOpenChangeDetails,
  ) => void
  /**
   * Synchronizes the internal uncontrolled committed value and clears any
   * active Staged Draft without invoking `onValueChange` (e.g. for native
   * HTML `<form>` reset or external host picker synchronization).
   */
  readonly setCommittedValue: (next: T | ((prev: T) => T)) => void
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
  readonly canResetOption: boolean | undefined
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
  canResetOption,
}: DeriveCommitSnapshotInput<T>) {
  const value: T = draft.active ? draft.value : committed
  const isDirty = draft.active && !isEqual(draft.value, committed)
  const isEmpty = isEmptyProp ? isEmptyProp(value) : isEqual(value, emptyValue)
  const canCommit = isDraftValid ? isDraftValid(value) : true
  const isEmptyValid = isDraftValid ? isDraftValid(emptyValue) : true
  const isResetValid = isDraftValid ? isDraftValid(resetValue) : true
  const canClear = (canClearOption ?? true) && !isEmpty && isEmptyValid
  const canReset =
    (canResetOption ?? true) && !isEqual(value, resetValue) && isResetValid
  const mode: SelectionCommitMode =
    draft.active && draft.staged && isDirty ? "staged" : resolvedMode

  return { value, isDirty, isEmpty, canCommit, canClear, canReset, mode }
}

/**
 * Pure render-time derivation and event-handler Selection Commit engine.
 * - Derives `value`, `resetValue`, `isDirty`, `isEmpty`, `canCommit`, `canClear`,
 *   `canReset`, and the Surface-swap latch
 *   (`draftBuffer.active && draftBuffer.staged && isDirty ? "staged" : resolvedMode`)
 *   synchronously during render with zero effects.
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
  surface,
  edge,
  commitMode,
  defaultCommitMode = IMMEDIATE_COMMIT_DEFAULTS,
  dismissPolicy = "discard",
  isEqual = areValuesEqual,
  isEmpty: isEmptyProp,
  isDraftValid,
  canClear: canClearOption,
  canReset: canResetOption,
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

  const controlledCommittedValue: T =
    isControlled && valueProp !== undefined ? valueProp : emptyValue
  const committedValue: T = isControlled
    ? controlledCommittedValue
    : uncontrolledValue

  const activeSurface = normalizeSurfaceKind(surface)
  const resolvedMode = resolveCommitMode(
    commitMode,
    activeSurface,
    defaultCommitMode,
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
      canResetOption,
    })

  const updateDraftBuffer = useCallback((next: DraftBuffer<T>) => {
    draftBufferRef.current = next
    setDraftBuffer(next)
  }, [])

  const updateUncontrolledValue = useCallback((next: T) => {
    uncontrolledValueRef.current = next
    setUncontrolledValue(next)
  }, [])

  const closeExplicitly = useCallback(() => {
    if (requestClose === undefined) {
      return
    }
    explicitCloseRef.current = true
    try {
      requestClose()
    } finally {
      explicitCloseRef.current = false
    }
  }, [requestClose])

  const readCurrentSnapshot = useCallback(() => {
    const currentDraft = draftBufferRef.current
    const currentCommitted = isControlled
      ? controlledCommittedValue
      : uncontrolledValueRef.current
    return {
      currentDraft,
      currentCommitted,
      snapshot: deriveCommitSnapshot({
        draft: currentDraft,
        committed: currentCommitted,
        emptyValue,
        resetValue: resolvedResetValue,
        resolvedMode,
        isEqual,
        isEmptyProp,
        isDraftValid,
        canClearOption,
        canResetOption,
      }),
    }
  }, [
    canClearOption,
    canResetOption,
    controlledCommittedValue,
    emptyValue,
    isControlled,
    isDraftValid,
    isEmptyProp,
    isEqual,
    resolvedMode,
    resolvedResetValue,
  ])

  const applyValueTransition = useCallback(
    (next: T | ((prev: T) => T), shouldCloseOnImmediate: boolean) => {
      const { currentCommitted, snapshot } = readCurrentSnapshot()
      const nextValue = isUpdater(next) ? next(snapshot.value) : next

      if (snapshot.mode === "staged") {
        updateDraftBuffer(
          isEqual(nextValue, currentCommitted)
            ? INACTIVE_DRAFT
            : { active: true, value: nextValue, staged: true },
        )
        return
      }

      const nextValid = isDraftValid ? isDraftValid(nextValue) : true
      if (!nextValid) {
        updateDraftBuffer(
          isEqual(nextValue, currentCommitted)
            ? INACTIVE_DRAFT
            : { active: true, value: nextValue, staged: false },
        )
        return
      }

      updateDraftBuffer(INACTIVE_DRAFT)
      if (!isEqual(nextValue, currentCommitted)) {
        if (!isControlled) {
          updateUncontrolledValue(nextValue)
        }
        onValueChange?.(nextValue)
      }
      if (shouldCloseOnImmediate) {
        closeExplicitly()
      }
    },
    [
      closeExplicitly,
      isControlled,
      isDraftValid,
      isEqual,
      onValueChange,
      readCurrentSnapshot,
      updateDraftBuffer,
      updateUncontrolledValue,
    ],
  )

  const setCommittedValue = useCallback(
    (next: T | ((prev: T) => T)) => {
      updateDraftBuffer(INACTIVE_DRAFT)
      if (!isControlled) {
        const nextValue = isUpdater(next)
          ? next(uncontrolledValueRef.current)
          : next
        updateUncontrolledValue(nextValue)
      }
    },
    [isControlled, updateDraftBuffer, updateUncontrolledValue],
  )

  const select = useCallback(
    (next: T | ((prev: T) => T)) => {
      applyValueTransition(next, closeOnImmediateSelect)
    },
    [applyValueTransition, closeOnImmediateSelect],
  )

  const commit = useCallback((): boolean => {
    const { snapshot } = readCurrentSnapshot()

    if (!snapshot.canCommit) {
      return false
    }
    if (snapshot.isDirty) {
      if (!isControlled) {
        updateUncontrolledValue(snapshot.value)
      }
      onValueChange?.(snapshot.value)
    }
    updateDraftBuffer(INACTIVE_DRAFT)
    if (closeOnCommit) {
      closeExplicitly()
    }
    return true
  }, [
    closeExplicitly,
    closeOnCommit,
    isControlled,
    onValueChange,
    readCurrentSnapshot,
    updateDraftBuffer,
    updateUncontrolledValue,
  ])

  const clear = useCallback(() => {
    const { snapshot } = readCurrentSnapshot()
    if (!snapshot.canClear) {
      return
    }
    applyValueTransition(emptyValue, false)
  }, [applyValueTransition, emptyValue, readCurrentSnapshot])

  const reset = useCallback(() => {
    const { snapshot } = readCurrentSnapshot()
    if (!snapshot.canReset) {
      return
    }
    applyValueTransition(resolvedResetValue, false)
  }, [applyValueTransition, readCurrentSnapshot, resolvedResetValue])

  const discard = useCallback(() => {
    updateDraftBuffer(INACTIVE_DRAFT)
  }, [updateDraftBuffer])

  const cancel = useCallback(() => {
    const { snapshot } = readCurrentSnapshot()

    if (snapshot.isDirty) {
      onCancel?.(snapshot.value)
    }
    updateDraftBuffer(INACTIVE_DRAFT)
    closeExplicitly()
  }, [closeExplicitly, onCancel, readCurrentSnapshot, updateDraftBuffer])

  const handleOpenChange = useCallback(
    (nextOpen: boolean, details: SelectionCommitOpenChangeDetails) => {
      if (nextOpen || explicitCloseRef.current) {
        return
      }

      const { currentDraft, snapshot } = readCurrentSnapshot()

      if (snapshot.mode === "staged" && details.reason === "item-press") {
        details.cancel()
        return
      }

      if (snapshot.mode === "immediate") {
        if (currentDraft.active) {
          updateDraftBuffer(INACTIVE_DRAFT)
        }
        return
      }

      if (dismissPolicy === "prevent") {
        if (
          snapshot.isDirty &&
          PREVENTABLE_DISMISS_REASONS.has(details.reason)
        ) {
          details.cancel()
          onDirtyDismissAttempt?.(details)
          return
        }
        if (snapshot.isDirty) {
          onCancel?.(snapshot.value, details)
        }
        updateDraftBuffer(INACTIVE_DRAFT)
        return
      }

      if (dismissPolicy === "commit") {
        if (snapshot.isDirty && snapshot.canCommit) {
          if (!isControlled) {
            updateUncontrolledValue(snapshot.value)
          }
          onValueChange?.(snapshot.value)
        } else if (snapshot.isDirty) {
          onCancel?.(snapshot.value, details)
        }
        updateDraftBuffer(INACTIVE_DRAFT)
        return
      }

      if (snapshot.isDirty) {
        onCancel?.(snapshot.value, details)
      }
      updateDraftBuffer(INACTIVE_DRAFT)
    },
    [
      dismissPolicy,
      isControlled,
      onCancel,
      onDirtyDismissAttempt,
      onValueChange,
      readCurrentSnapshot,
      updateDraftBuffer,
      updateUncontrolledValue,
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

  return {
    state,
    actions,
    meta,
    contextValue,
    handleOpenChange,
    setCommittedValue,
  }
}

export const SelectionCommitContext =
  createContext<SelectionCommitContextValue | null>(null)

export const SelectionCommitActionsContext =
  createContext<SelectionCommitActions | null>(null)

export const SelectionCommitMetaContext =
  createContext<SelectionCommitMeta | null>(null)

const SelectionCommitModeContext = createContext<SelectionCommitMode | null>(
  null,
)

export interface SelectionCommitProviderProps<T = unknown> {
  readonly value: SelectionCommitContextValue<T>
  readonly children: ReactNode
}

export function SelectionCommitProvider<T = unknown>({
  value,
  children,
}: SelectionCommitProviderProps<T>) {
  return (
    <SelectionCommitContext value={value as SelectionCommitContextValue}>
      <SelectionCommitActionsContext
        value={value.actions as SelectionCommitActions}
      >
        <SelectionCommitMetaContext value={value.meta}>
          <SelectionCommitModeContext value={value.state.mode}>
            {children}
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
      "SelectionCommitFooter must be used within a SelectionCommitProvider.",
    )
  }
  return context.state.mode
}

export interface SelectionCommitFooterProps extends ComponentProps<"div"> {
  readonly visibility?: "staged" | "always" | undefined
}

/**
 * Sticky Zone 3 footer for staged pickers.
 * - Defaults `visibility="staged"`, returning `null` in `"immediate"` mode.
 * - Renders `SelectionCommitClear` + `SelectionCommitApply` when given no children.
 * - Clears `max(env(safe-area-inset-bottom, 0px), var(--drawer-keyboard-inset, 0px))`
 *   on bottom Drawers and `env(safe-area-inset-bottom, 0px)` on Sheets.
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
        "flex shrink-0 items-center justify-end gap-2 border-t border-border bg-popover px-3 py-2.5",
        "data-[surface=drawer]:data-[edge=bottom]:pb-[calc(0.625rem+max(env(safe-area-inset-bottom,0px),var(--drawer-keyboard-inset,0px)))]",
        "data-[surface=sheet]:pb-[calc(0.625rem+env(safe-area-inset-bottom,0px))]",
        className,
      )}
      {...props}
    >
      {children ?? (
        <>
          <SelectionCommitClear className="mr-auto" />
          <SelectionCommitApply />
        </>
      )}
    </div>
  )
}

type ActionButtonClickEvent = Parameters<
  NonNullable<ComponentProps<typeof Button>["onClick"]>
>[0]

export interface SelectionCommitActionButtonProps extends Omit<
  ComponentProps<typeof Button>,
  "className"
> {
  readonly className?: string | undefined
}

const SELECTION_COMMIT_ACTION_BUTTON_CLASS =
  "any-pointer-coarse:min-h-11 any-pointer-coarse:px-4 data-[surface=drawer]:min-h-11 data-[surface=drawer]:px-4 data-[surface=sheet]:min-h-11 data-[surface=sheet]:px-4"

interface InternalSelectionCommitActionButtonProps extends SelectionCommitActionButtonProps {
  readonly slot: string
  readonly surface: SelectionCommitSurfaceKind
  readonly onAction: () => void
}

function SelectionCommitActionButton({
  slot,
  surface,
  onAction,
  type = "button",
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
      type={type}
      onClick={handleClick}
      className={cn(SELECTION_COMMIT_ACTION_BUTTON_CLASS, className)}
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
  const { state, actions, meta } = useSelectionCommitContext()

  return (
    <SelectionCommitActionButton
      slot="selection-commit-apply"
      surface={meta.activeSurface}
      variant={variant}
      disabled={disabledProp ?? !state.canCommit}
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
  const { state, actions, meta } = useSelectionCommitContext()

  return (
    <SelectionCommitActionButton
      slot="selection-commit-clear"
      surface={meta.activeSurface}
      variant={variant}
      disabled={disabledProp ?? !state.canClear}
      onAction={actions.clear}
      {...props}
    >
      {children}
    </SelectionCommitActionButton>
  )
}

export function SelectionCommitReset({
  variant = "ghost",
  disabled: disabledProp,
  children = "Reset",
  ...props
}: SelectionCommitActionButtonProps) {
  const { state, actions, meta } = useSelectionCommitContext()

  return (
    <SelectionCommitActionButton
      slot="selection-commit-reset"
      surface={meta.activeSurface}
      variant={variant}
      disabled={disabledProp ?? !state.canReset}
      onAction={actions.reset}
      {...props}
    >
      {children}
    </SelectionCommitActionButton>
  )
}

export function SelectionCommitCancel({
  variant = "outline",
  disabled = false,
  children = "Cancel",
  ...props
}: SelectionCommitActionButtonProps) {
  const actions = useSelectionCommitActions()
  const meta = useSelectionCommitMeta()

  return (
    <SelectionCommitActionButton
      slot="selection-commit-cancel"
      surface={meta.activeSurface}
      variant={variant}
      disabled={disabled}
      onAction={actions.cancel}
      {...props}
    >
      {children}
    </SelectionCommitActionButton>
  )
}
