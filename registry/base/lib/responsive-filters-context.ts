"use client"

import {
  createContext,
  use,
  useMemo,
  type ComponentType,
  type ReactNode,
  type RefObject,
} from "react"

import type { PickerInitialFocusTarget } from "@/components/ui/responsive-picker-frame"
import {
  areDateRangesEqual,
  areDatesEqual,
  areSetValuesEqual,
  normalizeCommitSurface,
  type SelectionCommitContextValue,
  type SelectionCommitMeta,
  type SelectionCommitMode,
  type SelectionCommitSurfaceKind,
  type SelectionDateRange,
  type StagedDismissPolicy,
} from "@/components/ui/selection-commit"

export type FilterRecord = Record<string, unknown>

export type ResponsiveFiltersSurface = "bar" | "drawer" | "sheet"

export interface FacetOption<TValue extends string = string> {
  readonly value: TValue
  readonly label: string
  readonly icon?: ReactNode | undefined
  readonly count?: number | undefined
  readonly disabled?: boolean | undefined
  readonly keywords?: readonly string[] | undefined
  readonly group?: string | undefined
}

const FACET_ITEM_COLLECTION_BRAND = Symbol.for(
  "shadcn-extended.facet-item-collection",
)

export interface FacetItemCollection<
  TItem extends FacetOption<string> = FacetOption<string>,
  TValue extends string = TItem["value"],
> {
  readonly [FACET_ITEM_COLLECTION_BRAND]: true
  readonly items: readonly TItem[]
  readonly values: readonly TValue[]
  readonly byValue: ReadonlyMap<TValue, TItem>
  readonly labelByValue: ReadonlyMap<TValue, string>
  readonly getItem: (value: TValue) => TItem | undefined
  readonly getLabel: (value: TValue) => string
  readonly has: (value: TValue) => boolean
  readonly size: number
}

export interface CreateFacetItemsOptions<TRaw, TValue extends string = string> {
  readonly getValue: (item: TRaw) => TValue
  readonly getLabel: (item: TRaw) => string
}

export function isFacetItemCollection<
  TItem extends FacetOption<string> = FacetOption<string>,
  TValue extends string = TItem["value"],
>(value: unknown): value is FacetItemCollection<TItem, TValue> {
  return (
    typeof value === "object" &&
    value !== null &&
    FACET_ITEM_COLLECTION_BRAND in value
  )
}

/**
 * Pre-indexes facet items into `Map` structures once in O(n) for O(1) badge,
 * label, and item lookups across trigger rendering and filter hubs.
 * When duplicate values appear, the first occurrence wins.
 */
export function createFacetItems<
  TItem extends FacetOption<TValue>,
  TValue extends string = string,
>(items: readonly TItem[]): FacetItemCollection<TItem, TValue>
export function createFacetItems<TRaw, TValue extends string = string>(
  items: readonly TRaw[],
  options: CreateFacetItemsOptions<TRaw, TValue>,
): FacetItemCollection<FacetOption<TValue>, TValue>
export function createFacetItems<TRaw, TValue extends string = string>(
  rawItems: readonly TRaw[],
  options?: CreateFacetItemsOptions<TRaw, TValue>,
): FacetItemCollection<FacetOption<TValue>, TValue> {
  const byValue = new Map<TValue, FacetOption<TValue>>()
  const labelByValue = new Map<TValue, string>()
  const normalizedItems: FacetOption<TValue>[] = []
  const values: TValue[] = []

  for (const rawItem of rawItems) {
    const item: FacetOption<TValue> = options
      ? {
          value: options.getValue(rawItem),
          label: options.getLabel(rawItem),
        }
      : (rawItem as unknown as FacetOption<TValue>)

    if (byValue.has(item.value)) {
      continue
    }

    byValue.set(item.value, item)
    labelByValue.set(item.value, item.label)
    normalizedItems.push(item)
    values.push(item.value)
  }

  return {
    [FACET_ITEM_COLLECTION_BRAND]: true,
    items: normalizedItems,
    values,
    byValue,
    labelByValue,
    getItem(value: TValue) {
      return byValue.get(value)
    },
    getLabel(value: TValue) {
      return labelByValue.get(value) ?? String(value)
    },
    has(value: TValue) {
      return byValue.has(value)
    },
    size: byValue.size,
  }
}

function isDateRangeLike(value: unknown): value is SelectionDateRange {
  if (typeof value !== "object" || value === null || value instanceof Date) {
    return false
  }
  if (Array.isArray(value) || value instanceof Set || value instanceof Map) {
    return false
  }
  const hasFrom = "from" in value
  const hasTo = "to" in value
  if (!hasFrom && !hasTo) {
    return false
  }
  const candidate = value as { readonly from?: unknown; readonly to?: unknown }
  const validFrom =
    candidate.from === undefined || candidate.from instanceof Date
  const validTo = candidate.to === undefined || candidate.to instanceof Date
  return validFrom && validTo
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) {
    return false
  }
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

/**
 * Compares two individual filter slice values across arrays (order-insensitive
 * O(n) Set comparison), Sets, Dates, DateRanges, plain shallow objects, and
 * scalars (`Object.is`).
 */
export function areFilterSliceValuesEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) {
    return true
  }
  if (a == null || b == null) {
    return false
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    return areSetValuesEqual(a, b)
  }
  if (a instanceof Set && b instanceof Set) {
    if (a.size !== b.size) {
      return false
    }
    for (const item of a) {
      if (!b.has(item)) {
        return false
      }
    }
    return true
  }
  if (a instanceof Date && b instanceof Date) {
    return areDatesEqual(a, b)
  }
  if (isDateRangeLike(a) && isDateRangeLike(b)) {
    return areDateRangesEqual(a, b)
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const keysA = Object.keys(a)
    const keysB = Object.keys(b)
    for (const key of keysA) {
      if (!Object.is(a[key], b[key])) {
        return false
      }
    }
    for (const key of keysB) {
      if (!Object.hasOwn(a, key) && b[key] !== undefined) {
        return false
      }
    }
    return true
  }
  return false
}

/**
 * O(k + n) filter record comparator across `k` filter keys and `n` total array
 * items. Order-insensitive for array slices and timestamp-aware for `Date` /
 * `DateRange` slices. Missing keys match keys whose value is `undefined`.
 */
export function areFilterRecordsEqual<TFilters extends FilterRecord>(
  a: TFilters,
  b: TFilters,
): boolean {
  if (Object.is(a, b)) {
    return true
  }

  for (const key of Object.keys(a)) {
    if (!areFilterSliceValuesEqual(a[key], b[key])) {
      return false
    }
  }

  for (const key of Object.keys(b)) {
    if (
      !Object.hasOwn(a, key) &&
      !areFilterSliceValuesEqual(undefined, b[key])
    ) {
      return false
    }
  }

  return true
}

/**
 * Counts active selections in a single filter slice value.
 * Arrays return their length, Sets return their size, non-empty strings /
 * `true` booleans / finite numbers / valid Dates / non-empty DateRanges return
 * `1`, and empty/nullish values return `0`.
 */
export function countFilterSlice(value: unknown): number {
  if (value === null || value === undefined) {
    return 0
  }
  if (Array.isArray(value)) {
    return value.length
  }
  if (value instanceof Set) {
    return value.size
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? 0 : 1
  }
  if (typeof value === "string") {
    return value.trim().length > 0 ? 1 : 0
  }
  if (typeof value === "boolean") {
    return value ? 1 : 0
  }
  if (typeof value === "number") {
    return Number.isNaN(value) ? 0 : 1
  }
  if (isDateRangeLike(value)) {
    const hasFrom =
      value.from instanceof Date && !Number.isNaN(value.from.getTime())
    const hasTo = value.to instanceof Date && !Number.isNaN(value.to.getTime())
    return hasFrom || hasTo ? 1 : 0
  }
  if (isPlainObject(value)) {
    for (const entry of Object.values(value)) {
      if (countFilterSlice(entry) > 0) {
        return 1
      }
    }
    return 0
  }
  return 1
}

export function isFilterSliceEmpty(value: unknown): boolean {
  return countFilterSlice(value) === 0
}

export interface CountActiveFiltersOptions {
  /**
   * - `"values"` (default): sums selected values across all facets (e.g. 2 statuses + 1 priority = 3).
   * - `"facets"`: counts distinct facets that have at least one active value (e.g. status + priority = 2).
   */
  readonly mode?: "values" | "facets" | undefined
}

/**
 * Counts active filters across a filter record in O(k) time.
 */
export function countActiveFilters<TFilters extends FilterRecord>(
  filters: TFilters,
  options?: CountActiveFiltersOptions,
): number {
  const mode = options?.mode ?? "values"
  let total = 0

  for (const value of Object.values(filters)) {
    const count = countFilterSlice(value)
    if (count > 0) {
      total += mode === "facets" ? 1 : count
    }
  }

  return total
}

export interface HubFacetShellProps {
  /** Unique filter key matching a slice inside the enclosing ResponsiveFilters hub. */
  readonly name: string
  /** Display title shown on the mobile hub row and nested sub-panel header. */
  readonly title: ReactNode
  /** Optional leading icon rendered alongside the facet title inside the mobile hub. */
  readonly icon?: ReactNode | undefined
  /** Live active selection count (derived from hub draft state). */
  readonly activeCount: number
  /** Optional summary preview rendered on the mobile hub facet row. */
  readonly summary?: ReactNode | undefined
  /** Whether this facet slice currently has a clearable selection. */
  readonly canClear?: boolean | undefined
  /** Clears only this facet slice within the hub's Staged Draft (or live state). */
  readonly onClear?: (() => void) | undefined
  /** Focus target (search input or listbox) for touch-safe initialFocus on sub-panel open. */
  readonly initialFocusTargetRef?: PickerInitialFocusTarget | undefined
  /** Facet selection body rendered inside the nested Drawer or Sheet drill-down panel. */
  readonly children: ReactNode
}

export type HubFacetShellComponent = ComponentType<HubFacetShellProps>

export interface ResponsiveFiltersState<
  TFilters extends FilterRecord = FilterRecord,
> {
  readonly value: TFilters
  readonly committedValue: TFilters
  readonly mode: SelectionCommitMode
  readonly isDirty: boolean
  readonly isEmpty: boolean
  readonly canCommit: boolean
  readonly activeCount: number
  readonly committedActiveCount: number
  readonly surface: ResponsiveFiltersSurface
  readonly edge: SelectionCommitMeta["edge"]
  readonly open: boolean
  readonly activeFacet: string | null
}

export interface ResponsiveFiltersActions<
  TFilters extends FilterRecord = FilterRecord,
> {
  readonly setFilter: <K extends keyof TFilters>(
    name: K,
    next: TFilters[K] | ((prev: TFilters[K]) => TFilters[K]),
  ) => void
  readonly clearFilter: <K extends keyof TFilters>(
    name: K,
    emptyValue?: TFilters[K],
  ) => void
  readonly resetFilter: <K extends keyof TFilters>(name: K) => void
  readonly commit: () => boolean
  readonly clearAll: () => void
  readonly resetAll: () => void
  readonly cancel: () => void
  readonly openFacet: (name: string) => void
  readonly closeFacet: () => void
}

export interface ResponsiveFiltersMeta<
  TFilters extends FilterRecord = FilterRecord,
> {
  readonly HubFacetShell: HubFacetShellComponent
  readonly selectionCommit: SelectionCommitContextValue<TFilters>
  readonly hasHubState: boolean
  readonly emptyFilters: TFilters
  readonly dismissPolicy: StagedDismissPolicy
}

export interface ResponsiveFiltersContextValue<
  TFilters extends FilterRecord = FilterRecord,
> {
  readonly state: ResponsiveFiltersState<TFilters>
  readonly actions: ResponsiveFiltersActions<TFilters>
  readonly meta: ResponsiveFiltersMeta<TFilters>
}

export const ResponsiveFiltersContext =
  createContext<ResponsiveFiltersContextValue | null>(null)

export interface CreateFilterSliceAdapterOptions<TValue> {
  readonly emptyValue: TValue
  readonly isEqual?: ((a: TValue, b: TValue) => boolean) | undefined
  readonly isEmpty?: ((value: TValue) => boolean) | undefined
  readonly isDraftValid?: ((value: TValue) => boolean) | undefined
  readonly activeSurface?: SelectionCommitSurfaceKind | undefined
  readonly initialFocusRef?: RefObject<HTMLElement | null> | undefined
  readonly popupRef?: RefObject<HTMLElement | null> | undefined
}

function isUpdater<T>(next: T | ((prev: T) => T)): next is (prev: T) => T {
  return typeof next === "function"
}

/**
 * Pure adapter binding a single filter key `K` of a `ResponsiveFilters` hub
 * into a standard `SelectionCommitContextValue<TFilters[K]>`, allowing
 * `ResponsiveFacetedFilter` and custom `<ResponsiveFiltersItem>` facets to
 * share the hub's atomic Staged Draft via React 19 context DI.
 */
export function createFilterSliceAdapter<
  TFilters extends FilterRecord,
  K extends keyof TFilters,
>(
  hub: ResponsiveFiltersContextValue<TFilters>,
  name: K,
  options: CreateFilterSliceAdapterOptions<TFilters[K]>,
): SelectionCommitContextValue<TFilters[K]> {
  const {
    emptyValue,
    isEqual = areFilterSliceValuesEqual,
    isEmpty: isEmptyProp,
    isDraftValid,
    activeSurface,
    initialFocusRef,
    popupRef,
  } = options

  const rawValue = hub.state.value[name]
  const rawCommittedValue = hub.state.committedValue[name]

  const value: TFilters[K] = rawValue === undefined ? emptyValue : rawValue
  const committedValue: TFilters[K] =
    rawCommittedValue === undefined ? emptyValue : rawCommittedValue

  const isDirty = !isEqual(value, committedValue)
  const isEmpty = isEmptyProp ? isEmptyProp(value) : isEqual(value, emptyValue)
  const canCommit = isDraftValid ? isDraftValid(value) : hub.state.canCommit

  return {
    state: {
      value,
      committedValue,
      mode: hub.state.mode,
      isDirty,
      isEmpty,
      canCommit,
    },
    actions: {
      select(next) {
        hub.actions.setFilter(name, (prevRaw) => {
          const prev = prevRaw === undefined ? emptyValue : prevRaw
          return isUpdater(next) ? next(prev) : next
        })
      },
      commit() {
        return hub.actions.commit()
      },
      clear() {
        hub.actions.clearFilter(name, emptyValue)
      },
      reset() {
        hub.actions.resetFilter(name)
      },
      cancel() {
        hub.actions.cancel()
      },
    },
    meta: {
      activeSurface: activeSurface ?? normalizeCommitSurface(hub.state.surface),
      edge: hub.state.edge,
      hasVirtualKeyboardProvider:
        hub.meta.selectionCommit.meta.hasVirtualKeyboardProvider,
      dismissPolicy: hub.meta.dismissPolicy,
      initialFocusRef:
        initialFocusRef ?? hub.meta.selectionCommit.meta.initialFocusRef,
      popupRef: popupRef ?? hub.meta.selectionCommit.meta.popupRef,
    },
  }
}

/**
 * Reads the enclosing `ResponsiveFilters` hub context (throwing when absent).
 */
export function useResponsiveFilters<
  TFilters extends FilterRecord = FilterRecord,
>(): ResponsiveFiltersContextValue<TFilters> {
  const hub = use(ResponsiveFiltersContext)
  if (hub === null) {
    throw new Error(
      "useResponsiveFilters must be used within a ResponsiveFilters hub.",
    )
  }
  return hub as unknown as ResponsiveFiltersContextValue<TFilters>
}

/**
 * Nullable reader for `ResponsiveFiltersContext` used by dual-mode facets such
 * as `ResponsiveFacetedFilter` to detect standalone vs hub composition.
 */
export function useOptionalResponsiveFilters<
  TFilters extends FilterRecord = FilterRecord,
>(): ResponsiveFiltersContextValue<TFilters> | null {
  return use(
    ResponsiveFiltersContext,
  ) as unknown as ResponsiveFiltersContextValue<TFilters> | null
}

/**
 * Binds a named slice of the enclosing `ResponsiveFilters` hub into a
 * `SelectionCommitContextValue<TFilters[K]>` for custom facets inside
 * `<ResponsiveFiltersItem>`.
 */
export function useResponsiveFilterSlice<
  TFilters extends FilterRecord,
  K extends keyof TFilters,
>(
  name: K,
  options: CreateFilterSliceAdapterOptions<TFilters[K]>,
): SelectionCommitContextValue<TFilters[K]> {
  const hub = useResponsiveFilters<TFilters>()
  const {
    emptyValue,
    isEqual,
    isEmpty,
    isDraftValid,
    activeSurface,
    initialFocusRef,
    popupRef,
  } = options

  return useMemo(
    () =>
      createFilterSliceAdapter(hub, name, {
        emptyValue,
        isEqual,
        isEmpty,
        isDraftValid,
        activeSurface,
        initialFocusRef,
        popupRef,
      }),
    [
      activeSurface,
      emptyValue,
      hub,
      initialFocusRef,
      isDraftValid,
      isEmpty,
      isEqual,
      name,
      popupRef,
    ],
  )
}
