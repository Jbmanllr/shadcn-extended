"use client"

import {
  createContext,
  createElement,
  use,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ComponentType,
  type ReactNode,
} from "react"

import { normalizeSurfaceKind } from "@/lib/responsive-engine"
import type { PickerInitialFocusTarget } from "@/lib/responsive-picker-focus"
import {
  areDateRangesEqual,
  areDatesEqual,
  areSetValuesEqual,
  isUpdater,
  type SelectionCommitActions,
  type SelectionCommitContextValue,
  type SelectionCommitMeta,
  type SelectionCommitMode,
  type SelectionCommitState,
  type SelectionCommitSurfaceKind,
  type SelectionDateRange,
  type StagedDismissPolicy,
} from "@/lib/selection-commit-core"

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect

/**
 * Constraint for typed filter state models. Uses `object` rather than
 * `Record<string, unknown>` so plain TypeScript `interface` filter models work
 * without requiring an artificial index signature.
 */
export type FilterRecord = object

export type ResponsiveFiltersSurface = "bar" | "drawer" | "sheet"

export {
  createFacetItems,
  flattenFacetVirtualRows,
  groupFacetOptions,
  isFacetItemCollection,
  isGroupedFacetItems,
  mergeFacetPages,
  type CreateFacetItemsOptions,
  type FacetGroup,
  type FacetHighlightDetails,
  type FacetHighlightReason,
  type FacetInputChangeDetails,
  type FacetInputChangeReason,
  type FacetItemCollection,
  type FacetOption,
  type FacetVirtualGroupRow,
  type FacetVirtualItemRow,
  type FacetVirtualModel,
  type FacetVirtualRow,
  type FlatFacetItemCollection,
  type GroupFacetOptionsConfig,
  type GroupedFacetItemCollection,
  type RawFacetGroup,
} from "@/lib/facet-items"

function readRecordField(record: object, key: PropertyKey): unknown {
  return Reflect.get(record, key)
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) {
    return false
  }
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

export function isDateRangeLike(value: unknown): value is SelectionDateRange {
  if (!isPlainObject(value)) {
    return false
  }
  const keys = Object.keys(value)
  if (keys.length === 0) {
    return false
  }
  if (!keys.every((key) => key === "from" || key === "to")) {
    return false
  }
  const fromValue: unknown = "from" in value ? value.from : undefined
  const toValue: unknown = "to" in value ? value.to : undefined
  const validFrom = fromValue === undefined || fromValue instanceof Date
  const validTo = toValue === undefined || toValue instanceof Date
  return validFrom && validTo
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
    if (
      !areFilterSliceValuesEqual(
        readRecordField(a, key),
        readRecordField(b, key),
      )
    ) {
      return false
    }
  }

  for (const key of Object.keys(b)) {
    if (
      !Object.hasOwn(a, key) &&
      !areFilterSliceValuesEqual(undefined, readRecordField(b, key))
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

export function resolveSliceEmptyValue<T>(current: T, explicitEmpty: T): T
export function resolveSliceEmptyValue(
  current: unknown,
  explicitEmpty?: unknown,
): unknown
export function resolveSliceEmptyValue(
  current: unknown,
  explicitEmpty?: unknown,
): unknown {
  if (explicitEmpty !== undefined) {
    return explicitEmpty
  }
  if (Array.isArray(current)) {
    return []
  }
  if (current instanceof Set) {
    return new Set()
  }
  if (typeof current === "string") {
    return ""
  }
  if (typeof current === "boolean") {
    return false
  }
  if (current === null || current === undefined) {
    return current
  }
  if (isDateRangeLike(current)) {
    return { from: undefined, to: undefined }
  }
  return undefined
}

/**
 * Derives an empty filter record from a sample filter object without unsafe
 * type assertions. Preserves primitive/container types via
 * `resolveSliceEmptyValue` so clearing filters never produces `undefined` for
 * `string`, `boolean`, `Array`, `Set`, or `DateRange` fields. For filter models
 * with non-nullable numeric or custom slices, pass an explicit `emptyValue` to
 * `<ResponsiveFilters>`.
 */
export function deriveEmptyFilters(
  source: FilterRecord | undefined,
): Record<string, unknown> {
  if (source === undefined) {
    return {}
  }
  const next: Record<string, unknown> = {}
  for (const [key, entry] of Object.entries(source)) {
    next[key] = resolveSliceEmptyValue(entry)
  }
  return next
}

export interface CountActiveFiltersOptions {
  /**
   * - `"values"` (default): sums selected values across all facets (e.g. 2 statuses + 1 priority = 3).
   * - `"facets"`: counts distinct facets that have at least one active value (e.g. status + priority = 2).
   */
  readonly mode?: "values" | "facets" | undefined
}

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

export interface FilterSliceConstraint {
  readonly isValid: (value: unknown) => boolean
  readonly canClearEmpty: boolean
}

export interface ResponsiveFiltersState<
  TFilters extends FilterRecord = Record<string, unknown>,
> {
  readonly value: TFilters
  readonly committedValue: TFilters
  readonly resetValue: TFilters
  readonly mode: SelectionCommitMode
  readonly isDirty: boolean
  readonly isEmpty: boolean
  readonly canCommit: boolean
  readonly canClear: boolean
  readonly canReset: boolean
  readonly activeCount: number
  readonly committedActiveCount: number
  readonly surface: ResponsiveFiltersSurface
  readonly edge: SelectionCommitMeta["edge"]
  readonly open: boolean
  readonly activeFacet: string | null
}

export interface ResponsiveFiltersActions<
  TFilters extends FilterRecord = Record<string, unknown>,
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
  readonly discardFilter: <K extends keyof TFilters>(name: K) => void
  readonly commit: () => boolean
  readonly clearAll: () => void
  readonly resetAll: () => void
  readonly discardAll: () => void
  readonly cancel: () => void
  readonly openFacet: (name: string) => void
  readonly closeFacet: () => void
  readonly registerSliceConstraint: (
    name: string,
    constraint: FilterSliceConstraint,
  ) => () => void
}

export interface ResponsiveFiltersMeta<
  TFilters extends FilterRecord = Record<string, unknown>,
> {
  readonly HubFacetShell: HubFacetShellComponent
  readonly selectionCommit: SelectionCommitContextValue<TFilters>
  readonly hasHubState: boolean
  readonly emptyFilters: TFilters
  readonly resetFilters: TFilters
  readonly dismissPolicy: StagedDismissPolicy
}

export interface ResponsiveFiltersContextValue<
  TFilters extends FilterRecord = Record<string, unknown>,
> {
  readonly state: ResponsiveFiltersState<TFilters>
  readonly actions: ResponsiveFiltersActions<TFilters>
  readonly meta: ResponsiveFiltersMeta<TFilters>
}

export interface ResponsiveFiltersStore<
  TFilters extends FilterRecord = Record<string, unknown>,
> {
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => ResponsiveFiltersState<TFilters>
  readonly getServerSnapshot: () => ResponsiveFiltersState<TFilters>
  readonly setSnapshot: (next: ResponsiveFiltersState<TFilters>) => void
}

export function createResponsiveFiltersStore<
  TFilters extends FilterRecord = Record<string, unknown>,
>(
  initialState: ResponsiveFiltersState<TFilters>,
): ResponsiveFiltersStore<TFilters> {
  const serverSnapshot = initialState
  let snapshot = initialState
  const listeners = new Set<() => void>()

  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getSnapshot() {
      return snapshot
    },
    getServerSnapshot() {
      return serverSnapshot
    },
    setSnapshot(next) {
      if (Object.is(snapshot, next)) {
        return
      }
      snapshot = next
      for (const listener of [...listeners]) {
        if (listeners.has(listener)) {
          listener()
        }
      }
    },
  }
}

interface ResponsiveFiltersStaticMeta {
  readonly HubFacetShell: HubFacetShellComponent
  readonly hasHubState: boolean
  readonly emptyFilters: FilterRecord
  readonly resetFilters: FilterRecord
}

export const ResponsiveFiltersContext = createContext<
  | ResponsiveFiltersContextValue<FilterRecord>
  | ResponsiveFiltersContextValue<Record<string, unknown>>
  | null
>(null)

export const ResponsiveFiltersStoreContext = createContext<
  | ResponsiveFiltersStore<FilterRecord>
  | ResponsiveFiltersStore<Record<string, unknown>>
  | null
>(null)

export const ResponsiveFiltersActionsContext = createContext<
  | ResponsiveFiltersActions<FilterRecord>
  | ResponsiveFiltersActions<Record<string, unknown>>
  | null
>(null)

export const ResponsiveFiltersMetaContext = createContext<
  | ResponsiveFiltersMeta<FilterRecord>
  | ResponsiveFiltersMeta<Record<string, unknown>>
  | null
>(null)

interface ResponsiveFiltersStructuralState {
  readonly surface: ResponsiveFiltersSurface
  readonly edge: ResponsiveFiltersState["edge"]
  readonly open: boolean
  readonly activeFacet: string | null
}

const ResponsiveFiltersStaticMetaContext =
  createContext<ResponsiveFiltersStaticMeta | null>(null)

const ResponsiveFiltersStructuralContext =
  createContext<ResponsiveFiltersStructuralState | null>(null)

const ResponsiveFiltersConstraintsContext = createContext<ReadonlyMap<
  string,
  FilterSliceConstraint
> | null>(null)

export interface ResponsiveFiltersProviderProps<
  TFilters extends FilterRecord = Record<string, unknown>,
> {
  readonly value: ResponsiveFiltersContextValue<TFilters>
  readonly store?: ResponsiveFiltersStore<TFilters> | undefined
  readonly sliceConstraints?:
    ReadonlyMap<string, FilterSliceConstraint> | undefined
  readonly children?: ReactNode | undefined
}

export function ResponsiveFiltersProvider<
  TFilters extends FilterRecord = Record<string, unknown>,
>({
  value,
  store: storeProp,
  sliceConstraints,
  children,
}: ResponsiveFiltersProviderProps<TFilters>) {
  const [internalStore] = useState<ResponsiveFiltersStore<TFilters>>(() =>
    createResponsiveFiltersStore(value.state),
  )
  const store = storeProp ?? internalStore

  useIsomorphicLayoutEffect(() => {
    store.setSnapshot(value.state)
  }, [store, value.state])

  const {
    setFilter,
    clearFilter,
    resetFilter,
    discardFilter,
    commit,
    clearAll,
    resetAll,
    discardAll,
    cancel,
    openFacet,
    closeFacet,
    registerSliceConstraint,
  } = value.actions

  const stableActions = useMemo<ResponsiveFiltersActions<TFilters>>(
    () => ({
      setFilter,
      clearFilter,
      resetFilter,
      discardFilter,
      commit,
      clearAll,
      resetAll,
      discardAll,
      cancel,
      openFacet,
      closeFacet,
      registerSliceConstraint,
    }),
    [
      cancel,
      clearAll,
      clearFilter,
      closeFacet,
      commit,
      discardAll,
      discardFilter,
      openFacet,
      registerSliceConstraint,
      resetAll,
      resetFilter,
      setFilter,
    ],
  )

  const { HubFacetShell, hasHubState, emptyFilters, resetFilters } = value.meta

  const staticMeta = useMemo<ResponsiveFiltersStaticMeta>(
    () => ({
      HubFacetShell,
      hasHubState,
      emptyFilters,
      resetFilters,
    }),
    [HubFacetShell, emptyFilters, hasHubState, resetFilters],
  )

  const {
    surface: currentSurface,
    edge: currentEdge,
    open: currentOpen,
    activeFacet: currentActiveFacet,
  } = value.state

  const structuralState = useMemo<ResponsiveFiltersStructuralState>(
    () => ({
      surface: currentSurface,
      edge: currentEdge,
      open: currentOpen,
      activeFacet: currentActiveFacet,
    }),
    [currentActiveFacet, currentEdge, currentOpen, currentSurface],
  )

  return createElement(
    ResponsiveFiltersContext,
    { value: value as unknown as ResponsiveFiltersContextValue<FilterRecord> },
    createElement(
      ResponsiveFiltersStoreContext,
      { value: store as unknown as ResponsiveFiltersStore<FilterRecord> },
      createElement(
        ResponsiveFiltersActionsContext,
        {
          value:
            stableActions as unknown as ResponsiveFiltersActions<FilterRecord>,
        },
        createElement(
          ResponsiveFiltersMetaContext,
          {
            value: value.meta as unknown as ResponsiveFiltersMeta<FilterRecord>,
          },
          createElement(
            ResponsiveFiltersStaticMetaContext,
            { value: staticMeta },
            createElement(
              ResponsiveFiltersStructuralContext,
              { value: structuralState },
              createElement(
                ResponsiveFiltersConstraintsContext,
                { value: sliceConstraints ?? null },
                children,
              ),
            ),
          ),
        ),
      ),
    ),
  )
}

export interface ResponsiveFilterSliceItemContextValue<
  TValue = unknown,
  TName extends string = string,
> {
  readonly name: TName
  readonly emptyValue?: TValue | undefined
  readonly hasEmptyValue?: boolean | undefined
}

export const ResponsiveFilterSliceItemContext =
  createContext<ResponsiveFilterSliceItemContextValue | null>(null)

export interface ResponsiveFilterSliceItemProviderProps<
  TValue = unknown,
  TName extends string = string,
> {
  readonly name: TName
  readonly emptyValue?: TValue | undefined
  readonly children?: ReactNode | undefined
}

/**
 * Supplies enclosing `<ResponsiveFiltersItem>` slice identity (`name`,
 * `emptyValue`) to descendant `useResponsiveFilterSlice()` callers so they do
 * not need to repeat `name` and `emptyValue` twice.
 */
export function ResponsiveFilterSliceItemProvider<
  TValue = unknown,
  TName extends string = string,
>({
  name,
  emptyValue,
  children,
}: ResponsiveFilterSliceItemProviderProps<TValue, TName>) {
  const hasEmptyValue = emptyValue !== undefined
  const contextValue = useMemo<
    ResponsiveFilterSliceItemContextValue<TValue, TName>
  >(
    () => ({
      name,
      emptyValue,
      hasEmptyValue,
    }),
    [emptyValue, hasEmptyValue, name],
  )

  return createElement(
    ResponsiveFilterSliceItemContext,
    { value: contextValue },
    children,
  )
}

export interface UseResponsiveFilterSliceOptions<TValue> {
  readonly emptyValue?: TValue | undefined
  readonly isEqual?: ((a: TValue, b: TValue) => boolean) | undefined
  readonly isEmpty?: ((value: TValue) => boolean) | undefined
  readonly isDraftValid?: ((value: TValue) => boolean) | undefined
  readonly activeSurface?: SelectionCommitSurfaceKind | undefined
}

interface BuildFilterSliceStateInput<TValue> {
  readonly rawValue: unknown
  readonly rawCommittedValue: unknown
  readonly hasResetKey: boolean
  readonly rawResetValue: unknown
  readonly emptyValue: TValue
  readonly mode: SelectionCommitMode
  readonly hubCanCommit: boolean
  readonly isEqual: (a: TValue, b: TValue) => boolean
  readonly isEmptyProp: ((value: TValue) => boolean) | undefined
  readonly isDraftValid: ((value: TValue) => boolean) | undefined
  readonly registeredConstraint: FilterSliceConstraint | undefined
}

function buildFilterSliceState<TValue>({
  rawValue,
  rawCommittedValue,
  hasResetKey,
  rawResetValue,
  emptyValue,
  mode,
  hubCanCommit,
  isEqual,
  isEmptyProp,
  isDraftValid,
  registeredConstraint,
}: BuildFilterSliceStateInput<TValue>): SelectionCommitState<TValue> {
  const value = (rawValue === undefined ? emptyValue : rawValue) as TValue
  const committedValue = (
    rawCommittedValue === undefined ? emptyValue : rawCommittedValue
  ) as TValue
  const resetValue = (
    hasResetKey && rawResetValue !== undefined ? rawResetValue : emptyValue
  ) as TValue
  const isDirty = !isEqual(value, committedValue)
  const isEmpty = isEmptyProp ? isEmptyProp(value) : isEqual(value, emptyValue)
  const isSliceValid = (candidate: TValue): boolean => {
    if (isDraftValid !== undefined && !isDraftValid(candidate)) {
      return false
    }
    if (
      registeredConstraint !== undefined &&
      !registeredConstraint.isValid(candidate)
    ) {
      return false
    }
    return true
  }
  const canCommit =
    isDraftValid !== undefined
      ? isSliceValid(value)
      : registeredConstraint !== undefined
        ? registeredConstraint.isValid(value) && hubCanCommit
        : hubCanCommit
  const canClearEmpty =
    isSliceValid(emptyValue) &&
    (registeredConstraint === undefined || registeredConstraint.canClearEmpty)
  const canClear = !isEmpty && canClearEmpty
  const canReset = !isEqual(value, resetValue) && isSliceValid(resetValue)

  return {
    value,
    committedValue,
    resetValue,
    mode,
    isDirty,
    isEmpty,
    canCommit,
    canClear,
    canReset,
  }
}

export function useResponsiveFilters<
  TFilters extends FilterRecord = Record<string, unknown>,
>(): ResponsiveFiltersContextValue<TFilters> {
  const hub = use(ResponsiveFiltersContext)
  if (hub === null) {
    throw new Error(
      "useResponsiveFilters must be used within a ResponsiveFilters hub.",
    )
  }
  return hub as unknown as ResponsiveFiltersContextValue<TFilters>
}

export function useResponsiveFiltersActions<
  TFilters extends FilterRecord = Record<string, unknown>,
>(): ResponsiveFiltersActions<TFilters> {
  const actions = use(ResponsiveFiltersActionsContext)
  if (actions === null) {
    throw new Error(
      "useResponsiveFiltersActions must be used within a ResponsiveFilters hub.",
    )
  }
  return actions as unknown as ResponsiveFiltersActions<TFilters>
}

export function useResponsiveFiltersMeta<
  TFilters extends FilterRecord = Record<string, unknown>,
>(): ResponsiveFiltersMeta<TFilters> {
  const meta = use(ResponsiveFiltersMetaContext)
  if (meta === null) {
    throw new Error(
      "useResponsiveFiltersMeta must be used within a ResponsiveFilters hub.",
    )
  }
  return meta as unknown as ResponsiveFiltersMeta<TFilters>
}

export function useOptionalResponsiveFiltersMeta<
  TFilters extends FilterRecord = Record<string, unknown>,
>(): ResponsiveFiltersMeta<TFilters> | null {
  const meta = use(ResponsiveFiltersMetaContext)
  return meta !== null
    ? (meta as unknown as ResponsiveFiltersMeta<TFilters>)
    : null
}

type SelectorCache<TState, TSelected> =
  | { readonly initialized: false }
  | {
      readonly initialized: true
      readonly state: TState
      readonly selected: TSelected
    }

function createCachedSelector<TState, TSelected>(
  getState: () => TState,
  selector: (state: TState) => TSelected,
  isEqual: (a: TSelected, b: TSelected) => boolean,
): () => TSelected {
  let cache: SelectorCache<TState, TSelected> = { initialized: false }

  return () => {
    const nextState = getState()
    if (cache.initialized && Object.is(cache.state, nextState)) {
      return cache.selected
    }
    const nextSelected = selector(nextState)
    if (cache.initialized && isEqual(cache.selected, nextSelected)) {
      cache = {
        initialized: true,
        state: nextState,
        selected: cache.selected,
      }
      return cache.selected
    }
    cache = {
      initialized: true,
      state: nextState,
      selected: nextSelected,
    }
    return nextSelected
  }
}

function noop(): void {}

function noopSubscribe(): () => void {
  return noop
}

function getNullSnapshot(): null {
  return null
}

function applyStructuralStateOverride<TFilters extends FilterRecord>(
  raw: ResponsiveFiltersState<TFilters>,
  structural: ResponsiveFiltersStructuralState | null,
): ResponsiveFiltersState<TFilters> {
  if (
    structural !== null &&
    (raw.surface !== structural.surface ||
      raw.edge !== structural.edge ||
      raw.open !== structural.open ||
      raw.activeFacet !== structural.activeFacet)
  ) {
    return {
      ...raw,
      surface: structural.surface,
      edge: structural.edge,
      open: structural.open,
      activeFacet: structural.activeFacet,
    }
  }
  return raw
}

function useResponsiveFiltersSelectorInternal<
  TFilters extends FilterRecord,
  TSelected,
>(
  selector: (state: ResponsiveFiltersState<TFilters>) => TSelected,
  isEqual: (a: TSelected, b: TSelected) => boolean,
  required: true,
): TSelected
function useResponsiveFiltersSelectorInternal<
  TFilters extends FilterRecord,
  TSelected,
>(
  selector: (state: ResponsiveFiltersState<TFilters>) => TSelected,
  isEqual: (a: TSelected, b: TSelected) => boolean,
  required: false,
): TSelected | null
function useResponsiveFiltersSelectorInternal<
  TFilters extends FilterRecord,
  TSelected,
>(
  selector: (state: ResponsiveFiltersState<TFilters>) => TSelected,
  isEqual: (a: TSelected, b: TSelected) => boolean,
  required: boolean,
): TSelected | null {
  const store = use(ResponsiveFiltersStoreContext)
  const structural = use(ResponsiveFiltersStructuralContext)

  const { getClientSnapshot, getServerSnapshot } = useMemo(() => {
    if (store === null) {
      return {
        getClientSnapshot: getNullSnapshot,
        getServerSnapshot: getNullSnapshot,
      }
    }
    return {
      getClientSnapshot: createCachedSelector(
        () =>
          applyStructuralStateOverride(
            store.getSnapshot() as ResponsiveFiltersState<TFilters>,
            structural,
          ),
        selector,
        isEqual,
      ),
      getServerSnapshot: createCachedSelector(
        () =>
          applyStructuralStateOverride(
            store.getServerSnapshot() as ResponsiveFiltersState<TFilters>,
            structural,
          ),
        selector,
        isEqual,
      ),
    }
  }, [isEqual, selector, store, structural])

  const selectedFromStore = useSyncExternalStore(
    store !== null ? store.subscribe : noopSubscribe,
    getClientSnapshot,
    getServerSnapshot,
  )

  if (store !== null) {
    return selectedFromStore as TSelected
  }

  if (required) {
    throw new Error(
      "useResponsiveFiltersSelector must be used within a ResponsiveFilters hub.",
    )
  }
  return null
}

export function useResponsiveFiltersSelector<
  TFilters extends FilterRecord = Record<string, unknown>,
  TSelected = unknown,
>(
  selector: (state: ResponsiveFiltersState<TFilters>) => TSelected,
  isEqual: (a: TSelected, b: TSelected) => boolean = Object.is,
): TSelected {
  return useResponsiveFiltersSelectorInternal(selector, isEqual, true)
}

export function useOptionalResponsiveFiltersSelector<
  TFilters extends FilterRecord = Record<string, unknown>,
  TSelected = unknown,
>(
  selector: (state: ResponsiveFiltersState<TFilters>) => TSelected,
  isEqual: (a: TSelected, b: TSelected) => boolean = Object.is,
): TSelected | null {
  return useResponsiveFiltersSelectorInternal(selector, isEqual, false)
}

interface FilterSliceStoreSnapshot {
  readonly rawValue: unknown
  readonly rawCommittedValue: unknown
  readonly hasResetKey: boolean
  readonly rawResetValue: unknown
  readonly mode: SelectionCommitMode
  readonly canCommit: boolean
  readonly surface: ResponsiveFiltersSurface
  readonly edge: SelectionCommitMeta["edge"]
}

function areSliceStoreSnapshotsEqual(
  a: FilterSliceStoreSnapshot | null,
  b: FilterSliceStoreSnapshot | null,
): boolean {
  if (Object.is(a, b)) {
    return true
  }
  if (a === null || b === null) {
    return false
  }
  return (
    Object.is(a.rawValue, b.rawValue) &&
    Object.is(a.rawCommittedValue, b.rawCommittedValue) &&
    a.hasResetKey === b.hasResetKey &&
    Object.is(a.rawResetValue, b.rawResetValue) &&
    a.mode === b.mode &&
    a.canCommit === b.canCommit &&
    a.surface === b.surface &&
    a.edge === b.edge
  )
}

function projectSliceStoreSnapshot(
  state: ResponsiveFiltersState<FilterRecord>,
  resolvedName: PropertyKey,
  hasCustomDraftValidator: boolean,
): FilterSliceStoreSnapshot {
  const hasResetKey = Object.hasOwn(state.resetValue, resolvedName)
  return {
    rawValue: readRecordField(state.value, resolvedName),
    rawCommittedValue: readRecordField(state.committedValue, resolvedName),
    hasResetKey,
    rawResetValue: hasResetKey
      ? readRecordField(state.resetValue, resolvedName)
      : undefined,
    mode: state.mode,
    canCommit: hasCustomDraftValidator ? true : state.canCommit,
    surface: state.surface,
    edge: state.edge,
  }
}

function useFilterSliceInternal<TValue>(
  name: PropertyKey | undefined,
  options: UseResponsiveFilterSliceOptions<TValue> | undefined,
  required: true,
): SelectionCommitContextValue<TValue>
function useFilterSliceInternal<TValue>(
  name: PropertyKey | undefined,
  options: UseResponsiveFilterSliceOptions<TValue> | undefined,
  required: false,
): SelectionCommitContextValue<TValue> | null
function useFilterSliceInternal<TValue>(
  name: PropertyKey | undefined,
  options: UseResponsiveFilterSliceOptions<TValue> | undefined,
  required: boolean,
): SelectionCommitContextValue<TValue> | null {
  const store = use(ResponsiveFiltersStoreContext)
  const storeActions = use(ResponsiveFiltersActionsContext)
  const staticMeta = use(ResponsiveFiltersStaticMetaContext)
  const structural = use(ResponsiveFiltersStructuralContext)
  const sliceConstraints = use(ResponsiveFiltersConstraintsContext)
  const itemContext = use(ResponsiveFilterSliceItemContext)

  const resolvedName: PropertyKey | undefined =
    name !== undefined ? name : itemContext?.name

  const hasCustomDraftValidator = options?.isDraftValid !== undefined

  const { getClientSnapshot, getServerSnapshot } = useMemo(() => {
    if (store === null || resolvedName === undefined) {
      return {
        getClientSnapshot: getNullSnapshot,
        getServerSnapshot: getNullSnapshot,
      }
    }
    const selectSlice = (state: ResponsiveFiltersState<FilterRecord>) =>
      projectSliceStoreSnapshot(state, resolvedName, hasCustomDraftValidator)
    return {
      getClientSnapshot: createCachedSelector<
        ResponsiveFiltersState<FilterRecord>,
        FilterSliceStoreSnapshot
      >(() => store.getSnapshot(), selectSlice, areSliceStoreSnapshotsEqual),
      getServerSnapshot: createCachedSelector<
        ResponsiveFiltersState<FilterRecord>,
        FilterSliceStoreSnapshot
      >(
        () => store.getServerSnapshot(),
        selectSlice,
        areSliceStoreSnapshotsEqual,
      ),
    }
  }, [hasCustomDraftValidator, resolvedName, store])

  const storeSnapshot = useSyncExternalStore(
    store !== null && resolvedName !== undefined
      ? store.subscribe
      : noopSubscribe,
    getClientSnapshot,
    getServerSnapshot,
  )

  const hasHub = store !== null
  const isAvailable =
    hasHub && resolvedName !== undefined && storeSnapshot !== null

  const rawValue = isAvailable ? storeSnapshot.rawValue : undefined
  const rawCommittedValue = isAvailable
    ? storeSnapshot.rawCommittedValue
    : undefined
  const hasResetKey = isAvailable ? storeSnapshot.hasResetKey : false
  const rawResetValue = isAvailable ? storeSnapshot.rawResetValue : undefined
  const mode: SelectionCommitMode = isAvailable
    ? storeSnapshot.mode
    : "immediate"
  const hubCanCommit = isAvailable ? storeSnapshot.canCommit : true
  const surface: ResponsiveFiltersSurface = isAvailable
    ? (structural?.surface ?? storeSnapshot.surface)
    : "bar"
  let edge: SelectionCommitMeta["edge"]
  if (isAvailable) {
    edge = structural !== null ? structural.edge : storeSnapshot.edge
  }

  const resolvedActions = isAvailable
    ? (storeActions as unknown as ResponsiveFiltersActions<
        Record<PropertyKey, unknown>
      > | null)
    : null
  const setFilter = resolvedActions?.setFilter
  const clearFilter = resolvedActions?.clearFilter
  const resetFilter = resolvedActions?.resetFilter
  const discardFilter = resolvedActions?.discardFilter
  const commit = resolvedActions?.commit
  const cancel = resolvedActions?.cancel

  const emptyFiltersSource = isAvailable
    ? (staticMeta?.emptyFilters ?? null)
    : null
  const hasExplicitOptionEmpty =
    options !== undefined && "emptyValue" in options
  const matchesItemContext =
    isAvailable && itemContext !== null && itemContext.name === resolvedName
  const itemHasEmptyValue =
    matchesItemContext &&
    (itemContext.hasEmptyValue ?? itemContext.emptyValue !== undefined)

  let resolvedEmptyValue: unknown
  if (isAvailable) {
    if (hasExplicitOptionEmpty) {
      resolvedEmptyValue = options.emptyValue
    } else if (itemHasEmptyValue) {
      resolvedEmptyValue = itemContext.emptyValue
    } else if (
      emptyFiltersSource !== null &&
      Object.hasOwn(emptyFiltersSource, resolvedName)
    ) {
      resolvedEmptyValue = readRecordField(emptyFiltersSource, resolvedName)
    } else {
      resolvedEmptyValue = resolveSliceEmptyValue(
        rawCommittedValue !== undefined ? rawCommittedValue : rawValue,
      )
    }
  }

  const isEqual = options?.isEqual ?? areFilterSliceValuesEqual
  const isEmptyProp = options?.isEmpty
  const isDraftValid = options?.isDraftValid
  const activeSurfaceOption = options?.activeSurface
  const registeredConstraint =
    isAvailable && typeof resolvedName === "string"
      ? sliceConstraints?.get(resolvedName)
      : undefined

  const sliceState = useMemo<SelectionCommitState<TValue> | null>(() => {
    if (!isAvailable) {
      return null
    }
    return buildFilterSliceState({
      rawValue,
      rawCommittedValue,
      hasResetKey,
      rawResetValue,
      emptyValue: resolvedEmptyValue as TValue,
      mode,
      hubCanCommit,
      isEqual,
      isEmptyProp,
      isDraftValid,
      registeredConstraint,
    })
  }, [
    hasResetKey,
    hubCanCommit,
    isAvailable,
    isDraftValid,
    isEmptyProp,
    isEqual,
    mode,
    rawCommittedValue,
    rawResetValue,
    rawValue,
    registeredConstraint,
    resolvedEmptyValue,
  ])

  const sliceActions = useMemo<SelectionCommitActions<TValue> | null>(() => {
    if (
      !isAvailable ||
      setFilter === undefined ||
      clearFilter === undefined ||
      resetFilter === undefined ||
      discardFilter === undefined ||
      commit === undefined ||
      cancel === undefined
    ) {
      return null
    }
    return {
      select(next) {
        setFilter(resolvedName, (prevRaw) => {
          const prev = (
            prevRaw === undefined ? resolvedEmptyValue : prevRaw
          ) as TValue
          return isUpdater(next) ? next(prev) : next
        })
      },
      commit() {
        return commit()
      },
      clear() {
        clearFilter(resolvedName, resolvedEmptyValue)
      },
      reset() {
        resetFilter(resolvedName)
      },
      discard() {
        discardFilter(resolvedName)
      },
      cancel() {
        cancel()
      },
    }
  }, [
    cancel,
    clearFilter,
    commit,
    discardFilter,
    isAvailable,
    resetFilter,
    resolvedEmptyValue,
    resolvedName,
    setFilter,
  ])

  const sliceMeta = useMemo<SelectionCommitMeta | null>(() => {
    if (!isAvailable) {
      return null
    }
    return {
      activeSurface: activeSurfaceOption ?? normalizeSurfaceKind(surface),
      edge,
    }
  }, [activeSurfaceOption, edge, isAvailable, surface])

  const contextValue =
    useMemo<SelectionCommitContextValue<TValue> | null>(() => {
      if (sliceState === null || sliceActions === null || sliceMeta === null) {
        return null
      }
      return {
        state: sliceState,
        actions: sliceActions,
        meta: sliceMeta,
      }
    }, [sliceActions, sliceMeta, sliceState])

  if (!hasHub) {
    if (required) {
      throw new Error(
        "useResponsiveFilterSlice must be used within a ResponsiveFilters hub.",
      )
    }
    return null
  }

  if (resolvedName === undefined) {
    if (required) {
      throw new Error(
        "useResponsiveFilterSlice() without a slice name must be used within a <ResponsiveFiltersItem> (ResponsiveFilterSliceItemContext).",
      )
    }
    return null
  }

  if (contextValue === null && required) {
    throw new Error(
      "useResponsiveFilterSlice could not bind to an active ResponsiveFilters hub.",
    )
  }

  return contextValue
}

/**
 * Binds a named slice of the enclosing `ResponsiveFilters` hub into a
 * `SelectionCommitContextValue<TFilters[K]>` for custom facets inside
 * `<ResponsiveFiltersItem>`.
 * - May be called with an explicit `name` and optional `options`, or with zero
 *   arguments / `options`-only inside `<ResponsiveFiltersItem>` to inherit
 *   `name` and `emptyValue` from `ResponsiveFilterSliceItemContext`.
 * - Subscribes via `ResponsiveFiltersStoreContext` when inside
 *   `<ResponsiveFiltersProvider>`, avoiding O(N) sibling re-renders when
 *   unrelated facets change.
 */
export function useResponsiveFilterSlice<
  TFilters extends FilterRecord,
  K extends keyof TFilters,
>(
  name: K,
  options?: UseResponsiveFilterSliceOptions<TFilters[K]>,
): SelectionCommitContextValue<TFilters[K]>
export function useResponsiveFilterSlice<TValue = unknown>(
  options?: UseResponsiveFilterSliceOptions<TValue>,
): SelectionCommitContextValue<TValue>
export function useResponsiveFilterSlice<TValue = unknown>(
  nameOrOptions?: PropertyKey | UseResponsiveFilterSliceOptions<TValue>,
  maybeOptions?: UseResponsiveFilterSliceOptions<TValue>,
): SelectionCommitContextValue<TValue> {
  const isNameArg =
    typeof nameOrOptions === "string" ||
    typeof nameOrOptions === "number" ||
    typeof nameOrOptions === "symbol"
  const name = isNameArg ? nameOrOptions : undefined
  const options = isNameArg ? maybeOptions : nameOrOptions

  return useFilterSliceInternal<TValue>(name, options, true)
}

/**
 * Nullable variant of `useResponsiveFilterSlice` for dual-mode facets (such as
 * `ResponsiveFacetedFilter`) that render either standalone or inside a
 * `ResponsiveFilters` hub without subscribing to unrelated sibling slices.
 */
export function useOptionalResponsiveFilterSlice<
  TFilters extends FilterRecord = Record<string, unknown>,
  K extends keyof TFilters = keyof TFilters,
>(
  name: K | undefined,
  options?: UseResponsiveFilterSliceOptions<TFilters[K]>,
): SelectionCommitContextValue<TFilters[K]> | null {
  return useFilterSliceInternal<TFilters[K]>(name, options, false)
}
