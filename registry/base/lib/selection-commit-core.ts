import type { RefObject } from "react"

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
