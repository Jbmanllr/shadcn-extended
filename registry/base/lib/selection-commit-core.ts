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

export interface SelectionCommitSelectOptions {
  readonly close?: boolean | undefined
}

export interface PendingInputController {
  readonly flushPendingInput: () => boolean
  readonly discardPendingInput: () => void
  readonly hasDirtyPendingInput?: (() => boolean) | undefined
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
