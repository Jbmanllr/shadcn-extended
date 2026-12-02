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
  type RefObject,
} from "react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import type { EdgeDirection } from "@/lib/responsive-engine"

export type SelectionCommitMode = "immediate" | "staged"

export type SelectionCommitSurfaceKind = "native" | "drawer" | "sheet"

export type SelectionCommitInput =
  | SelectionCommitMode
  | Partial<Record<SelectionCommitSurfaceKind, SelectionCommitMode>>

export type StagedDismissPolicy = "discard" | "commit" | "prevent"

export type DraftBuffer<T> =
  | { readonly active: false }
  | { readonly active: true; readonly value: T; readonly staged: boolean }

export interface SelectionCommitOpenChangeDetails {
  readonly reason: string
  readonly event?: Event | undefined
  cancel(): void
  readonly isCanceled: boolean
}

export interface SelectionCommitState<T = unknown> {
  readonly value: T
  readonly committedValue: T
  readonly mode: SelectionCommitMode
  readonly isDirty: boolean
  readonly isEmpty: boolean
  readonly canCommit: boolean
}

export interface SelectionCommitActions<T = unknown> {
  readonly select: (next: T | ((prev: T) => T)) => void
  readonly commit: () => boolean
  readonly clear: () => void
  readonly reset: () => void
  readonly cancel: () => void
}

export interface SelectionCommitMeta {
  readonly activeSurface: SelectionCommitSurfaceKind
  readonly edge: EdgeDirection | undefined
  readonly hasVirtualKeyboardProvider: boolean
  readonly dismissPolicy: StagedDismissPolicy
  readonly initialFocusRef: RefObject<HTMLElement | null>
  readonly popupRef: RefObject<HTMLElement | null>
}

export interface SelectionCommitContextValue<T = unknown> {
  readonly state: SelectionCommitState<T>
  readonly actions: SelectionCommitActions<T>
  readonly meta: SelectionCommitMeta
}

export interface SelectionDateRange {
  readonly from?: Date | undefined
  readonly to?: Date | undefined
}

export const IMMEDIATE_COMMIT_DEFAULTS: Readonly<
  Record<SelectionCommitSurfaceKind, SelectionCommitMode>
> = Object.freeze({
  native: "immediate",
  drawer: "immediate",
  sheet: "immediate",
})

export const STAGED_ADAPTED_COMMIT_DEFAULTS: Readonly<
  Record<SelectionCommitSurfaceKind, SelectionCommitMode>
> = Object.freeze({
  native: "immediate",
  drawer: "staged",
  sheet: "staged",
})

const INACTIVE_DRAFT: DraftBuffer<never> = Object.freeze({ active: false })

const PREVENTABLE_DISMISS_REASONS = new Set<string>([
  "outside-press",
  "swipe",
  "escape-key",
  "close-watcher",
])

function isUpdater<T>(next: T | ((prev: T) => T)): next is (prev: T) => T {
  return typeof next === "function"
}

/**
 * Normalizes concrete Native Surface literals (`"popover"`, `"dialog"`,
 * `"combobox"`, `"select"`, `"bar"`, etc.) to `"native"`, preserving `"drawer"`
 * and `"sheet"`.
 */
export function normalizeCommitSurface(
  surface: string,
): SelectionCommitSurfaceKind {
  if (surface === "drawer") {
    return "drawer"
  }
  if (surface === "sheet") {
    return "sheet"
  }
  return "native"
}

/**
 * Resolves a scalar or per-Surface `commitMode` against the active Surface and
 * component defaults in O(1) time.
 */
export function resolveCommitMode(
  commitMode: SelectionCommitInput | undefined,
  surface: string,
  defaults:
    | SelectionCommitMode
    | Readonly<
        Record<SelectionCommitSurfaceKind, SelectionCommitMode>
      > = IMMEDIATE_COMMIT_DEFAULTS,
): SelectionCommitMode {
  const normalizedSurface = normalizeCommitSurface(surface)
  const surfaceDefault =
    typeof defaults === "string" ? defaults : defaults[normalizedSurface]

  if (commitMode === undefined) {
    return surfaceDefault
  }
  if (typeof commitMode === "string") {
    return commitMode
  }
  return commitMode[normalizedSurface] ?? surfaceDefault
}

/**
 * Default scalar comparator using `Object.is`.
 */
export function areValuesEqual<T>(a: T, b: T): boolean {
  return Object.is(a, b)
}

/**
 * Length-first O(n) order-insensitive comparator for multi-select arrays.
 * Uses `Set` when no custom item predicate is supplied, or matched-index
 * comparison when a custom `isItemEqual` predicate is provided.
 */
export function areSetValuesEqual<T>(
  a: readonly T[],
  b: readonly T[],
  isItemEqual?: (x: T, y: T) => boolean,
): boolean {
  if (Object.is(a, b)) {
    return true
  }
  if (a.length !== b.length) {
    return false
  }
  if (a.length === 0) {
    return true
  }
  if (a.length === 1) {
    for (const firstA of a) {
      for (const firstB of b) {
        return isItemEqual
          ? isItemEqual(firstA, firstB)
          : Object.is(firstA, firstB)
      }
    }
  }

  if (isItemEqual === undefined) {
    const setA = new Set<T>(a)
    const setB = new Set<T>(b)
    if (setA.size !== setB.size) {
      return false
    }
    for (const item of setA) {
      if (!setB.has(item)) {
        return false
      }
    }
    return true
  }

  const matched = new Uint8Array(b.length)
  for (const itemA of a) {
    let found = false
    let j = 0
    for (const itemB of b) {
      if (matched[j] === 0 && isItemEqual(itemA, itemB)) {
        matched[j] = 1
        found = true
        break
      }
      j += 1
    }
    if (!found) {
      return false
    }
  }
  return true
}

/**
 * Timestamp comparator for `Date | undefined | null`.
 */
export function areDatesEqual(
  a: Date | undefined | null,
  b: Date | undefined | null,
): boolean {
  if (a === b) {
    return true
  }
  if (a == null || b == null) {
    return false
  }
  return Object.is(a.getTime(), b.getTime())
}

/**
 * Timestamp comparator for `{ from?: Date; to?: Date } | undefined | null`.
 */
export function areDateRangesEqual(
  a: SelectionDateRange | undefined | null,
  b: SelectionDateRange | undefined | null,
): boolean {
  if (a === b) {
    return true
  }
  if (a == null || b == null) {
    return false
  }
  return areDatesEqual(a.from, b.from) && areDatesEqual(a.to, b.to)
}

export interface UseSelectionCommitOptions<T> {
  readonly value?: T | undefined
  readonly defaultValue?: T | undefined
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
  readonly closeOnCommit?: boolean | undefined
  readonly closeOnImmediateSelect?: boolean | undefined
  readonly requestClose?: (() => void) | undefined
  readonly onCancel?:
    ((draft: T, details?: SelectionCommitOpenChangeDetails) => void) | undefined
  readonly onDirtyDismissAttempt?:
    ((details: SelectionCommitOpenChangeDetails) => void) | undefined
  readonly initialFocusRef?: RefObject<HTMLElement | null> | undefined
  readonly popupRef?: RefObject<HTMLElement | null> | undefined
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

function deriveCommitSnapshot<T>(
  draft: DraftBuffer<T>,
  committed: T,
  resolvedMode: SelectionCommitMode,
  isEqual: (a: T, b: T) => boolean,
  isDraftValid: ((value: T) => boolean) | undefined,
) {
  const value: T = draft.active ? draft.value : committed
  const isDirty = draft.active && !isEqual(draft.value, committed)
  const canCommit = isDraftValid ? isDraftValid(value) : true
  const mode: SelectionCommitMode =
    draft.active && draft.staged && isDirty ? "staged" : resolvedMode

  return { value, isDirty, canCommit, mode }
}

/**
 * Pure render-time derivation and event-handler Selection Commit engine.
 * - Derives `value`, `isDirty`, `isEmpty`, `canCommit`, and the Surface-swap
 *   latch (`draftBuffer.active && draftBuffer.staged && isDirty ? "staged" : resolvedMode`)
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
  closeOnCommit = true,
  closeOnImmediateSelect = false,
  requestClose,
  onCancel,
  onDirtyDismissAttempt,
  initialFocusRef: initialFocusRefProp,
  popupRef: popupRefProp,
}: UseSelectionCommitOptions<T>): UseSelectionCommitResult<T> {
  const isControlled = isControlledProp ?? valueProp !== undefined
  const initialUncontrolledValue: T =
    defaultValue !== undefined ? defaultValue : emptyValue

  const [uncontrolledValue, setUncontrolledValue] = useState<T>(
    () => initialUncontrolledValue,
  )
  const [draftBuffer, setDraftBuffer] = useState<DraftBuffer<T>>(
    () => INACTIVE_DRAFT,
  )

  const uncontrolledValueRef = useRef<T>(initialUncontrolledValue)
  const draftBufferRef = useRef<DraftBuffer<T>>(INACTIVE_DRAFT)
  const internalInitialFocusRef = useRef<HTMLElement | null>(null)
  const internalPopupRef = useRef<HTMLElement | null>(null)
  const explicitCloseRef = useRef(false)

  const initialFocusRef = initialFocusRefProp ?? internalInitialFocusRef
  const popupRef = popupRefProp ?? internalPopupRef

  const controlledCommittedValue: T =
    isControlled && valueProp !== undefined ? valueProp : emptyValue
  const committedValue: T = isControlled
    ? controlledCommittedValue
    : uncontrolledValue

  const activeSurface = normalizeCommitSurface(surface)
  const resolvedMode = resolveCommitMode(
    commitMode,
    activeSurface,
    defaultCommitMode,
  )

  const { value, isDirty, canCommit, mode } = deriveCommitSnapshot(
    draftBuffer,
    committedValue,
    resolvedMode,
    isEqual,
    isDraftValid,
  )
  const isEmpty = isEmptyProp ? isEmptyProp(value) : isEqual(value, emptyValue)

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
      const currentDraft = draftBufferRef.current
      const currentCommitted = isControlled
        ? controlledCommittedValue
        : uncontrolledValueRef.current
      const snapshot = deriveCommitSnapshot(
        currentDraft,
        currentCommitted,
        resolvedMode,
        isEqual,
        isDraftValid,
      )

      if (snapshot.mode === "staged") {
        const nextValue = isUpdater(next) ? next(snapshot.value) : next
        updateDraftBuffer(
          isEqual(nextValue, currentCommitted)
            ? INACTIVE_DRAFT
            : {
                active: true,
                value: nextValue,
                staged: true,
              },
        )
        return
      }

      const nextValue = isUpdater(next) ? next(snapshot.value) : next
      const nextValid = isDraftValid ? isDraftValid(nextValue) : true

      if (!nextValid) {
        updateDraftBuffer(
          isEqual(nextValue, currentCommitted)
            ? INACTIVE_DRAFT
            : {
                active: true,
                value: nextValue,
                staged: false,
              },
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
      if (closeOnImmediateSelect) {
        closeExplicitly()
      }
    },
    [
      closeExplicitly,
      closeOnImmediateSelect,
      controlledCommittedValue,
      isControlled,
      isDraftValid,
      isEqual,
      onValueChange,
      resolvedMode,
      updateDraftBuffer,
      updateUncontrolledValue,
    ],
  )

  const commit = useCallback((): boolean => {
    const currentDraft = draftBufferRef.current
    const currentCommitted = isControlled
      ? controlledCommittedValue
      : uncontrolledValueRef.current
    const snapshot = deriveCommitSnapshot(
      currentDraft,
      currentCommitted,
      resolvedMode,
      isEqual,
      isDraftValid,
    )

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
    controlledCommittedValue,
    isControlled,
    isDraftValid,
    isEqual,
    onValueChange,
    resolvedMode,
    updateDraftBuffer,
    updateUncontrolledValue,
  ])

  const clear = useCallback(() => {
    const currentDraft = draftBufferRef.current
    const currentCommitted = isControlled
      ? controlledCommittedValue
      : uncontrolledValueRef.current
    const snapshot = deriveCommitSnapshot(
      currentDraft,
      currentCommitted,
      resolvedMode,
      isEqual,
      isDraftValid,
    )

    if (snapshot.mode === "staged") {
      updateDraftBuffer(
        isEqual(emptyValue, currentCommitted)
          ? INACTIVE_DRAFT
          : {
              active: true,
              value: emptyValue,
              staged: true,
            },
      )
      return
    }

    const emptyValid = isDraftValid ? isDraftValid(emptyValue) : true
    if (!emptyValid) {
      updateDraftBuffer(
        isEqual(emptyValue, currentCommitted)
          ? INACTIVE_DRAFT
          : {
              active: true,
              value: emptyValue,
              staged: false,
            },
      )
      return
    }

    updateDraftBuffer(INACTIVE_DRAFT)
    if (!isEqual(emptyValue, currentCommitted)) {
      if (!isControlled) {
        updateUncontrolledValue(emptyValue)
      }
      onValueChange?.(emptyValue)
    }
  }, [
    controlledCommittedValue,
    emptyValue,
    isControlled,
    isDraftValid,
    isEqual,
    onValueChange,
    resolvedMode,
    updateDraftBuffer,
    updateUncontrolledValue,
  ])

  const reset = useCallback(() => {
    updateDraftBuffer(INACTIVE_DRAFT)
  }, [updateDraftBuffer])

  const cancel = useCallback(() => {
    const currentDraft = draftBufferRef.current
    const currentCommitted = isControlled
      ? controlledCommittedValue
      : uncontrolledValueRef.current
    const snapshot = deriveCommitSnapshot(
      currentDraft,
      currentCommitted,
      resolvedMode,
      isEqual,
      isDraftValid,
    )

    if (snapshot.isDirty) {
      onCancel?.(snapshot.value)
    }
    updateDraftBuffer(INACTIVE_DRAFT)
    closeExplicitly()
  }, [
    closeExplicitly,
    controlledCommittedValue,
    isControlled,
    isDraftValid,
    isEqual,
    onCancel,
    resolvedMode,
    updateDraftBuffer,
  ])

  const handleOpenChange = useCallback(
    (nextOpen: boolean, details: SelectionCommitOpenChangeDetails) => {
      if (nextOpen) {
        return
      }
      if (explicitCloseRef.current) {
        return
      }

      const currentDraft = draftBufferRef.current
      const currentCommitted = isControlled
        ? controlledCommittedValue
        : uncontrolledValueRef.current
      const snapshot = deriveCommitSnapshot(
        currentDraft,
        currentCommitted,
        resolvedMode,
        isEqual,
        isDraftValid,
      )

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
      controlledCommittedValue,
      dismissPolicy,
      isControlled,
      isDraftValid,
      isEqual,
      onCancel,
      onDirtyDismissAttempt,
      onValueChange,
      resolvedMode,
      updateDraftBuffer,
      updateUncontrolledValue,
    ],
  )

  const state = useMemo<SelectionCommitState<T>>(
    () => ({
      value,
      committedValue,
      mode,
      isDirty,
      isEmpty,
      canCommit,
    }),
    [canCommit, committedValue, isDirty, isEmpty, mode, value],
  )

  const actions = useMemo<SelectionCommitActions<T>>(
    () => ({
      select,
      commit,
      clear,
      reset,
      cancel,
    }),
    [cancel, clear, commit, reset, select],
  )

  const meta = useMemo<SelectionCommitMeta>(
    () => ({
      activeSurface,
      edge,
      hasVirtualKeyboardProvider: activeSurface === "drawer",
      dismissPolicy,
      initialFocusRef,
      popupRef,
    }),
    [activeSurface, dismissPolicy, edge, initialFocusRef, popupRef],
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

export function useOptionalSelectionCommitContext<
  T = unknown,
>(): SelectionCommitContextValue<T> | null {
  return use(SelectionCommitContext) as SelectionCommitContextValue<T> | null
}

/**
 * Reads only the stable `actions` slice of `SelectionCommitContext`, avoiding
 * re-renders on Staged Draft value changes for action-only consumers (such as
 * `SelectionCommitCancel`).
 */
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
      disabled={disabledProp ?? state.isEmpty}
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
      disabled={disabledProp ?? !state.isDirty}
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
