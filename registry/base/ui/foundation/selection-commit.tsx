"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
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

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect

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
 * Resolves the circular hook dependency between `useResponsiveOverlayController`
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
  const canClear = (canClearOption ?? true) && !isEmpty && isEmptyValid
  const canReset = !isEqual(value, resetValue) && isResetValid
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
    })

  const latestConfigRef = useRef({
    isControlled,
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
    const cfg = latestConfigRef.current
    cfg.isControlled = isControlled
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

  const updateDraftBuffer = useCallback((next: DraftBuffer<T>) => {
    draftBufferRef.current = next
    setDraftBuffer(next)
  }, [])

  const updateUncontrolledValue = useCallback((next: T) => {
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

      updateDraftBuffer(INACTIVE_DRAFT)
      if (!config.isEqual(nextValue, currentCommitted)) {
        if (!config.isControlled) {
          updateUncontrolledValue(nextValue)
        }
        config.onValueChange?.(nextValue)
      }
      if (shouldCloseOnImmediate) {
        closeExplicitly()
      }
    },
    [
      closeExplicitly,
      readCurrentSnapshot,
      updateDraftBuffer,
      updateUncontrolledValue,
    ],
  )

  const setCommittedValue = useCallback(
    (next: T | ((prev: T) => T)) => {
      updateDraftBuffer(INACTIVE_DRAFT)
      if (!latestConfigRef.current.isControlled) {
        const nextValue = isUpdater(next)
          ? next(uncontrolledValueRef.current)
          : next
        updateUncontrolledValue(nextValue)
      }
    },
    [updateDraftBuffer, updateUncontrolledValue],
  )

  const select = useCallback(
    (next: T | ((prev: T) => T)) => {
      applyValueTransition(next, latestConfigRef.current.closeOnImmediateSelect)
    },
    [applyValueTransition],
  )

  const commit = useCallback((): boolean => {
    const { config, snapshot } = readCurrentSnapshot()

    if (!snapshot.canCommit) {
      return false
    }
    if (snapshot.isDirty) {
      if (!config.isControlled) {
        updateUncontrolledValue(snapshot.value)
      }
      config.onValueChange?.(snapshot.value)
    }
    updateDraftBuffer(INACTIVE_DRAFT)
    if (config.closeOnCommit) {
      closeExplicitly()
    }
    return true
  }, [
    closeExplicitly,
    readCurrentSnapshot,
    updateDraftBuffer,
    updateUncontrolledValue,
  ])

  const clear = useCallback(() => {
    const { config, snapshot } = readCurrentSnapshot()
    if (!snapshot.canClear) {
      return
    }
    applyValueTransition(config.emptyValue, false)
  }, [applyValueTransition, readCurrentSnapshot])

  const reset = useCallback(() => {
    const { config, snapshot } = readCurrentSnapshot()
    if (!snapshot.canReset) {
      return
    }
    applyValueTransition(config.resolvedResetValue, false)
  }, [applyValueTransition, readCurrentSnapshot])

  const discard = useCallback(() => {
    updateDraftBuffer(INACTIVE_DRAFT)
  }, [updateDraftBuffer])

  const cancel = useCallback(() => {
    const { config, snapshot } = readCurrentSnapshot()

    if (snapshot.isDirty) {
      config.onCancel?.(snapshot.value)
    }
    updateDraftBuffer(INACTIVE_DRAFT)
    closeExplicitly()
  }, [closeExplicitly, readCurrentSnapshot, updateDraftBuffer])

  const handleOpenChange = useCallback<SelectionCommitOpenChangeHandler>(
    (nextOpen, details, notifyOpenChange) => {
      if (details.isCanceled) {
        return
      }

      if (nextOpen || explicitCloseRef.current) {
        notifyOpenChange?.(nextOpen, details)
        return
      }

      const { config, currentDraft, snapshot } = readCurrentSnapshot()

      if (snapshot.mode === "staged" && details.reason === "item-press") {
        details.cancel()
        return
      }

      if (
        snapshot.mode === "staged" &&
        config.dismissPolicy === "prevent" &&
        snapshot.isDirty &&
        PREVENTABLE_DISMISS_REASONS.has(details.reason)
      ) {
        details.cancel()
        config.onDirtyDismissAttempt?.(details)
        return
      }

      notifyOpenChange?.(nextOpen, details)
      if (details.isCanceled) {
        return
      }

      if (snapshot.mode === "immediate") {
        if (currentDraft.active) {
          updateDraftBuffer(INACTIVE_DRAFT)
        }
        return
      }

      if (config.dismissPolicy === "prevent") {
        if (snapshot.isDirty) {
          config.onCancel?.(snapshot.value, details)
        }
        updateDraftBuffer(INACTIVE_DRAFT)
        return
      }

      if (config.dismissPolicy === "commit") {
        if (snapshot.isDirty && snapshot.canCommit) {
          if (!config.isControlled) {
            updateUncontrolledValue(snapshot.value)
          }
          config.onValueChange?.(snapshot.value)
        } else if (snapshot.isDirty) {
          config.onCancel?.(snapshot.value, details)
        }
        updateDraftBuffer(INACTIVE_DRAFT)
        return
      }

      if (snapshot.isDirty) {
        config.onCancel?.(snapshot.value, details)
      }
      updateDraftBuffer(INACTIVE_DRAFT)
    },
    [readCurrentSnapshot, updateDraftBuffer, updateUncontrolledValue],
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

const SelectionCommitActionsContext =
  createContext<SelectionCommitActions | null>(null)

const SelectionCommitMetaContext = createContext<SelectionCommitMeta | null>(
  null,
)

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
      "useSelectionCommitMode must be used within a SelectionCommitProvider.",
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
