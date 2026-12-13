import {
  normalizeSurfaceKind,
  type EdgeDirection,
  type SurfaceKind,
} from "@/lib/runtime-primitives"

export type SelectionCommitMode = "immediate" | "staged"

export type SelectionCommitSurfaceKind = SurfaceKind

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
  readonly resetValue: T
  readonly mode: SelectionCommitMode
  readonly isDirty: boolean
  readonly isEmpty: boolean
  readonly canCommit: boolean
  readonly canClear: boolean
  readonly canReset: boolean
}

interface SelectionCommitPolicy<T> {
  readonly emptyValue: T
  readonly resetValue: T
  readonly resolvedMode: SelectionCommitMode
  readonly isEqual: (a: T, b: T) => boolean
  readonly isEmpty: ((value: T) => boolean) | undefined
  readonly isDraftValid: ((value: T) => boolean) | undefined
  readonly canClear: boolean | undefined
}

export function deriveCommitSnapshot<T>(
  {
    emptyValue,
    resetValue,
    resolvedMode,
    isEqual,
    isEmpty: isEmptyProp,
    isDraftValid,
    canClear: canClearOption,
  }: SelectionCommitPolicy<T>,
  committed: T,
  draft: DraftBuffer<T>,
) {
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

export interface SelectionCommitSelectOptions {
  readonly close?: boolean | undefined
}

export interface PendingInputController {
  readonly flushPendingInput: () => boolean
  readonly discardPendingInput: () => void
  readonly hasDirtyPendingInput?: (() => boolean) | undefined
}

export interface SelectionCommitInputGuard {
  readonly subscribe: (onStoreChange: () => void) => () => void
  readonly getSnapshot: () => boolean
  readonly getServerSnapshot: () => boolean
  readonly hasRegisteredPendingInputs: () => boolean
}

export interface PendingInputRegistry {
  readonly registerPendingInput: (
    controller: PendingInputController,
  ) => () => void
  readonly flushPendingInputs: () => boolean
  readonly discardPendingInputs: () => void
  readonly hasDirtyPendingInputs: () => boolean
  readonly hasRegisteredPendingInputs: () => boolean
  readonly inputGuard: SelectionCommitInputGuard
}

/** A single selection root owns the inputs. Only the discard controls need presence updates. */
export function createPendingInputRegistry(): PendingInputRegistry {
  let inputs: Map<PendingInputController, () => void> | undefined
  let listeners: Set<{ readonly callback: () => void }> | undefined

  function notifyPresenceChange() {
    if (!listeners?.size) return
    // Each subscription has its own identity, even for the same callback.
    for (const entry of [...listeners]) {
      if (listeners.has(entry)) entry.callback()
    }
  }

  function hasRegisteredPendingInputs() {
    return Boolean(inputs?.size)
  }

  return {
    registerPendingInput(controller) {
      const registry = (inputs ??= new Map())
      const existing = registry.get(controller)
      if (existing) return existing
      const release = () => {
        // A previous mount of this controller cannot unregister its replacement.
        if (registry.get(controller) !== release) return
        registry.delete(controller)
        if (registry.size === 0) notifyPresenceChange()
      }
      registry.set(controller, release)
      if (registry.size === 1) notifyPresenceChange()
      return release
    },
    flushPendingInputs() {
      if (!inputs?.size) return true
      // Every input present at the start must flush, even if a sibling fails or unmounts.
      let valid = true
      for (const controller of [...inputs.keys()]) {
        if (!controller.flushPendingInput()) valid = false
      }
      return valid
    },
    discardPendingInputs() {
      if (!inputs?.size) return
      for (const controller of [...inputs.keys()])
        controller.discardPendingInput()
    },
    hasDirtyPendingInputs() {
      if (!inputs?.size) return false
      for (const controller of inputs.keys()) {
        if (controller.hasDirtyPendingInput?.() === true) return true
      }
      return false
    },
    hasRegisteredPendingInputs,
    inputGuard: {
      subscribe(callback) {
        const subscriptions = (listeners ??= new Set())
        const entry = { callback }
        subscriptions.add(entry)
        return () => {
          subscriptions.delete(entry)
        }
      },
      getSnapshot: hasRegisteredPendingInputs,
      getServerSnapshot: () => false,
      hasRegisteredPendingInputs,
    },
  }
}

export interface SelectionCommitActions<T = unknown> {
  readonly select: (
    next: T | ((prev: T) => T),
    options?: SelectionCommitSelectOptions,
  ) => void
  readonly commit: (onCommitted?: (value: T) => void) => boolean
  readonly clear: () => void
  readonly reset: () => void
  readonly discard: () => void
  readonly cancel: () => void
}

export interface SelectionCommitMeta {
  readonly activeSurface: SelectionCommitSurfaceKind
  readonly edge: EdgeDirection | undefined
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

export function isUpdater<T>(
  next: T | ((prev: T) => T),
): next is (prev: T) => T {
  return typeof next === "function"
}

export function resolveCommitMode(
  commitMode: SelectionCommitInput | undefined,
  surface: string,
  defaults:
    | SelectionCommitMode
    | Readonly<
        Record<SelectionCommitSurfaceKind, SelectionCommitMode>
      > = IMMEDIATE_COMMIT_DEFAULTS,
): SelectionCommitMode {
  const normalizedSurface = normalizeSurfaceKind(surface)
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

export function areValuesEqual<T>(a: T, b: T): boolean {
  return Object.is(a, b)
}

export function createSelectionEquality<TValue>(
  multiple: boolean,
  isItemEqualToValue?: ((item: unknown, value: unknown) => boolean) | undefined,
): (a: TValue, b: TValue) => boolean {
  return (a, b) => {
    if (multiple && Array.isArray(a) && Array.isArray(b)) {
      return areSetValuesEqual(a, b, isItemEqualToValue)
    }
    if (isItemEqualToValue !== undefined && a != null && b != null) {
      return isItemEqualToValue(a, b)
    }
    return areValuesEqual(a, b)
  }
}

function areSameValueZero<T>(a: T, b: T): boolean {
  return a === b || (Number.isNaN(a) && Number.isNaN(b))
}

/**
 * Length-first order-insensitive multiset comparator for multi-select arrays.
 * Runs in O(n) time via `Map` frequency counting (SameValueZero) when no custom
 * item predicate is supplied, or O(n²) worst-case matched-index search when a
 * custom `isItemEqual` predicate is provided.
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
          : areSameValueZero(firstA, firstB)
      }
    }
  }

  if (isItemEqual === undefined) {
    const counts = new Map<T, number>()
    for (const item of a) {
      counts.set(item, (counts.get(item) ?? 0) + 1)
    }
    for (const item of b) {
      const remaining = counts.get(item)
      if (remaining === undefined || remaining === 0) {
        return false
      }
      if (remaining === 1) {
        counts.delete(item)
      } else {
        counts.set(item, remaining - 1)
      }
    }
    return counts.size === 0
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
