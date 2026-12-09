"use client"

import {
  Children,
  createContext,
  createElement,
  isValidElement,
  use,
  useCallback,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"

import {
  useCachedStoreSelector,
  useIsomorphicLayoutEffect,
} from "@/lib/react-utils"
import { normalizeSurfaceKind } from "@/lib/runtime-primitives"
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

/**
 * Constraint for typed filter state models. Uses `object` rather than
 * `Record<string, unknown>` so plain TypeScript `interface` filter models work
 * without requiring an artificial index signature.
 */
export type FilterRecord = object

export type ResponsiveFiltersSurface = "bar" | "drawer" | "sheet"

export {
  createFacetItems,
  groupFacetOptions,
  type FacetGroup,
  type FacetItemCollection,
  type FacetOption,
} from "@/lib/facet-items"

function readRecordField(record: object, key: PropertyKey): unknown {
  return Reflect.get(record, key)
}

/**
 * Returns own enumerable string and symbol keys of `record` without throwing
 * on null-prototype objects.
 */
export function getEnumerableOwnKeys(record: object): PropertyKey[] {
  const keys: PropertyKey[] = Object.keys(record)
  const symbols = Object.getOwnPropertySymbols(record)
  for (const sym of symbols) {
    if (Object.prototype.propertyIsEnumerable.call(record, sym)) {
      keys.push(sym)
    }
  }
  return keys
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
  const keys = getEnumerableOwnKeys(value)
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

function isSimplePrimitive(value: unknown): boolean {
  if (typeof value === "string") {
    return value.trim().length > 0
  }
  return value === null || typeof value !== "object"
}

function markVisitedPair(
  visited: WeakMap<object, WeakSet<object>>,
  a: object,
  b: object,
): boolean {
  let paired = visited.get(a)
  if (paired !== undefined) {
    if (paired.has(b)) {
      return true
    }
    paired.add(b)
    return false
  }
  paired = new WeakSet<object>()
  paired.add(b)
  visited.set(a, paired)
  return false
}

function unmarkVisitedPair(
  visited: WeakMap<object, WeakSet<object>>,
  a: object,
  b: object,
): void {
  visited.get(a)?.delete(b)
}

function areSetsStructurallyEqual(
  a: ReadonlySet<unknown>,
  b: ReadonlySet<unknown>,
  visited: WeakMap<object, WeakSet<object>>,
): boolean {
  if (a.size !== b.size) {
    return false
  }
  const unmatchedA: unknown[] = []
  const matchedB = new Set<unknown>()
  for (const item of a) {
    if (b.has(item)) {
      matchedB.add(item)
    } else {
      unmatchedA.push(item)
    }
  }
  if (unmatchedA.length === 0) {
    return true
  }
  const remainingB: unknown[] = []
  for (const item of b) {
    if (!matchedB.has(item)) {
      remainingB.push(item)
    }
  }
  return areSetValuesEqual(unmatchedA, remainingB, (x, y) =>
    areFilterSliceValuesEqualInternal(x, y, visited),
  )
}

function areMapsStructurallyEqual(
  a: ReadonlyMap<unknown, unknown>,
  b: ReadonlyMap<unknown, unknown>,
  visited: WeakMap<object, WeakSet<object>>,
): boolean {
  if (a.size !== b.size) {
    return false
  }
  for (const [key, valA] of a) {
    if (!b.has(key)) {
      return false
    }
    if (!areFilterSliceValuesEqualInternal(valA, b.get(key), visited)) {
      return false
    }
  }
  return true
}

function areFilterSliceValuesEqualInternal(
  a: unknown,
  b: unknown,
  visited: WeakMap<object, WeakSet<object>> | null,
): boolean {
  if (Object.is(a, b)) {
    return true
  }
  if (typeof a === "string" && typeof b === "string") {
    return a.trim().length === 0 && b.trim().length === 0
  }
  if (a == null || b == null) {
    return false
  }
  if (a instanceof Date && b instanceof Date) {
    return areDatesEqual(a, b)
  }
  if (typeof a !== "object" || typeof b !== "object") {
    return false
  }
  if (isDateRangeLike(a) && isDateRangeLike(b)) {
    return areDateRangesEqual(a, b)
  }

  const nextVisited = visited ?? new WeakMap<object, WeakSet<object>>()
  if (markVisitedPair(nextVisited, a, b)) {
    return true
  }

  try {
    if (Array.isArray(a) && Array.isArray(b)) {
      if (a.length !== b.length) {
        return false
      }
      if (a.every(isSimplePrimitive) && b.every(isSimplePrimitive)) {
        return areSetValuesEqual(a, b)
      }
      return areSetValuesEqual(a, b, (x, y) =>
        areFilterSliceValuesEqualInternal(x, y, nextVisited),
      )
    }
    if (a instanceof Set && b instanceof Set) {
      return areSetsStructurallyEqual(a, b, nextVisited)
    }
    if (a instanceof Map && b instanceof Map) {
      return areMapsStructurallyEqual(a, b, nextVisited)
    }
    if (isPlainObject(a) && isPlainObject(b)) {
      const keysA = getEnumerableOwnKeys(a)
      const keysB = getEnumerableOwnKeys(b)
      for (const key of keysA) {
        if (
          !areFilterSliceValuesEqualInternal(
            readRecordField(a, key),
            readRecordField(b, key),
            nextVisited,
          )
        ) {
          return false
        }
      }
      for (const key of keysB) {
        if (
          !Object.hasOwn(a, key) &&
          !areFilterSliceValuesEqualInternal(
            undefined,
            readRecordField(b, key),
            nextVisited,
          )
        ) {
          return false
        }
      }
      return true
    }
    return false
  } finally {
    unmarkVisitedPair(nextVisited, a, b)
  }
}

/**
 * Compares two individual filter slice values across arrays (order-insensitive
 * multiset comparison: O(n) via Map frequency counting for primitive arrays,
 * O(n^2) worst-case for non-primitive / structural object multiset comparisons),
 * Sets, Maps, Dates, DateRanges, nested plain objects (cycle-safe, including
 * enumerable symbol keys), whitespace-only strings (aligned with
 * `countFilterSlice`), and scalars (`Object.is`).
 */
export function areFilterSliceValuesEqual(a: unknown, b: unknown): boolean {
  return areFilterSliceValuesEqualInternal(a, b, null)
}

/**
 * Filter record comparator across `k` own enumerable filter keys (including
 * enumerable symbol keys) and `n` total array items: O(k + n) for the default
 * Map frequency-counting primitive path, and O(n^2) worst-case for non-primitive
 * or structural object multiset comparisons. Order-insensitive for array slices
 * and timestamp-aware for `Date` / `DateRange` slices. Missing keys match keys
 * whose value is `undefined`.
 */
export function areFilterRecordsEqual<TFilters extends FilterRecord>(
  a: TFilters,
  b: TFilters,
): boolean {
  if (Object.is(a, b)) {
    return true
  }

  for (const key of getEnumerableOwnKeys(a)) {
    if (
      !areFilterSliceValuesEqual(
        readRecordField(a, key),
        readRecordField(b, key),
      )
    ) {
      return false
    }
  }

  for (const key of getEnumerableOwnKeys(b)) {
    if (
      !Object.hasOwn(a, key) &&
      !areFilterSliceValuesEqual(undefined, readRecordField(b, key))
    ) {
      return false
    }
  }

  return true
}

function countFilterSliceInternal(
  value: unknown,
  visited: WeakSet<object> | null,
): number {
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
    const nextVisited = visited ?? new WeakSet<object>()
    if (nextVisited.has(value)) {
      return 0
    }
    nextVisited.add(value)
    for (const key of getEnumerableOwnKeys(value)) {
      if (
        countFilterSliceInternal(readRecordField(value, key), nextVisited) > 0
      ) {
        return 1
      }
    }
    return 0
  }
  return 1
}

/**
 * Counts active selections in a single filter slice value.
 * Arrays return their length, Sets return their size, non-empty strings /
 * `true` booleans / finite numbers / valid Dates / non-empty DateRanges return
 * `1`, and empty/nullish values return `0`.
 */
export function countFilterSlice(value: unknown): number {
  return countFilterSliceInternal(value, null)
}

const EMPTY_SLICE_ARRAY: readonly never[] = Object.freeze([])
const EMPTY_SLICE_SET: ReadonlySet<never> = new Set()
const EMPTY_SLICE_DATE_RANGE: SelectionDateRange = Object.freeze({
  from: undefined,
  to: undefined,
})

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
    return EMPTY_SLICE_ARRAY
  }
  if (current instanceof Set) {
    return EMPTY_SLICE_SET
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
    return EMPTY_SLICE_DATE_RANGE
  }
  return undefined
}

/**
 * Derives an empty filter record from a sample filter object without unsafe
 * type assertions. Preserves primitive/container types via
 * `resolveSliceEmptyValue` so clearing filters never produces `undefined` for
 * `string`, `boolean`, `Array`, `Set`, or `DateRange` fields. For filter models
 * with non-nullable numeric or custom slices, pass an explicit `emptyValue` to
 * `<AdaptiveFilters>`.
 */
export function deriveEmptyFilters(
  source: FilterRecord | undefined,
): Record<PropertyKey, unknown> {
  if (source === undefined) {
    return {}
  }
  const next: Record<PropertyKey, unknown> = {}
  for (const key of getEnumerableOwnKeys(source)) {
    Reflect.set(next, key, resolveSliceEmptyValue(readRecordField(source, key)))
  }
  return next
}

const EMPTY_DERIVED_FILTERS: Record<PropertyKey, unknown> = Object.freeze({})

function findNullBaselineKey(
  key: PropertyKey,
  baselines: readonly (FilterRecord | undefined)[] | undefined,
): boolean {
  if (baselines === undefined) {
    return false
  }
  for (const baseline of baselines) {
    if (
      baseline !== undefined &&
      Object.hasOwn(baseline, key) &&
      readRecordField(baseline, key) === null
    ) {
      return true
    }
  }
  return false
}

/**
 * Reconciles auto-derived empty filter values across renders without string
 * delimiter signatures or overwriting previously observed nullable (`null`)
 * slices when they transition to non-null values. Preserves object identity
 * when keys and derived empty values are unchanged.
 */
export function reconcileDerivedEmptyFilters(
  previous: Record<PropertyKey, unknown> | undefined,
  source: FilterRecord | undefined,
  baselines?: readonly (FilterRecord | undefined)[],
): Record<PropertyKey, unknown> {
  if (source === undefined) {
    if (previous !== undefined && getEnumerableOwnKeys(previous).length === 0) {
      return previous
    }
    return EMPTY_DERIVED_FILTERS
  }

  const keys = getEnumerableOwnKeys(source)
  const next: Record<PropertyKey, unknown> = {}
  const prevKeys =
    previous !== undefined ? getEnumerableOwnKeys(previous) : undefined
  let isIdentical = prevKeys !== undefined && prevKeys.length === keys.length

  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i]!
    const sample = readRecordField(source, key)
    const candidate = resolveSliceEmptyValue(sample)
    let resolvedEmpty: unknown

    if (previous !== undefined && Object.hasOwn(previous, key)) {
      const prevEmpty = readRecordField(previous, key)
      if (prevEmpty === null) {
        resolvedEmpty = null
      } else if (sample === null) {
        resolvedEmpty = null
      } else if (candidate !== undefined) {
        resolvedEmpty = candidate
      } else {
        resolvedEmpty = prevEmpty
      }
    } else if (sample !== null && findNullBaselineKey(key, baselines)) {
      resolvedEmpty = null
    } else {
      resolvedEmpty = candidate
    }

    Reflect.set(next, key, resolvedEmpty)

    if (
      isIdentical &&
      (!Object.is(prevKeys![i], key) ||
        !Object.is(readRecordField(previous!, key), resolvedEmpty))
    ) {
      isIdentical = false
    }
  }

  return isIdentical ? previous! : next
}

export interface CountActiveFiltersOptions {
  /**
   * - `"values"` (default): sums selected values across all facets (e.g. 2 statuses + 1 priority = 3).
   * - `"facets"`: counts distinct facets that have at least one active value (e.g. status + priority = 2).
   */
  readonly mode?: "values" | "facets" | undefined
  /**
   * Optional configured empty baseline. Any own slice whose value equals the
   * matching own slice in `emptyValue` (via `areFilterSliceValuesEqual`)
   * contributes `0` active filters.
   */
  readonly emptyValue?: FilterRecord | undefined
}

export function countActiveFilters<TFilters extends FilterRecord>(
  filters: TFilters,
  options?: CountActiveFiltersOptions,
): number {
  const mode = options?.mode ?? "values"
  const emptyValue = options?.emptyValue
  let total = 0

  for (const key of getEnumerableOwnKeys(filters)) {
    const sliceValue = readRecordField(filters, key)
    if (
      emptyValue !== undefined &&
      Object.hasOwn(emptyValue, key) &&
      areFilterSliceValuesEqual(sliceValue, readRecordField(emptyValue, key))
    ) {
      continue
    }
    const count = countFilterSlice(sliceValue)
    if (count > 0) {
      total += mode === "facets" ? 1 : count
    }
  }

  return total
}

export type HubInitialFocusTarget =
  RefObject<HTMLElement | null> | (() => HTMLElement | null)

export type HubInteractionType = "mouse" | "touch" | "pen" | "keyboard" | ""

export type HubInitialFocus =
  | boolean
  | RefObject<HTMLElement | null>
  | ((
      interactionType: HubInteractionType,
    ) => boolean | HTMLElement | null | void)

export type HubFacetContentRenderProps = HTMLAttributes<HTMLElement> & {
  ref?: Ref<HTMLElement> | undefined
}

export type HubFacetContentRenderState = {
  readonly open: boolean
  readonly transitionStatus: "starting" | "ending" | undefined
}

export type HubFacetContentRender =
  | ReactElement
  | ((
      props: HubFacetContentRenderProps,
      state: HubFacetContentRenderState,
    ) => ReactElement<unknown>)

export interface HubFacetShellProps {
  /** Unique filter key matching a slice inside the enclosing AdaptiveFilters hub. */
  readonly name: string
  /** Display title shown on the mobile hub row and nested sub-panel header. */
  readonly title: ReactNode
  /** Optional leading icon rendered alongside the facet title inside the mobile hub. */
  readonly icon?: ReactNode | undefined
  /** Live active selection count (derived from hub draft state). */
  readonly activeCount: number
  /** Optional summary preview rendered on the mobile hub facet row. */
  readonly summary?: ReactNode | undefined
  /** Whether this facet is disabled inside the hub (prevents opening sub-panel). */
  readonly disabled?: boolean | undefined
  /** Whether this facet slice currently has a clearable selection. */
  readonly canClear?: boolean | undefined
  /** Clears only this facet slice within the hub's Staged Draft (or live state). */
  readonly onClear?: (() => void) | undefined
  /** Focus target (search input or listbox) for touch-safe initialFocus on sub-panel open. */
  readonly initialFocusTargetRef?: HubInitialFocusTarget | undefined
  /** Explicit caller-supplied initialFocus override forwarded from sub-panel content. */
  readonly initialFocus?: HubInitialFocus | undefined
  /** Forwarded ref to the mounted sub-panel content root. */
  readonly contentRef?: Ref<HTMLDivElement> | undefined
  /** Forwarded className merged onto the sub-panel content root. */
  readonly contentClassName?: string | undefined
  /** Forwarded innerClassName for Drawer sub-panel content shells. */
  readonly contentInnerClassName?: string | undefined
  /** Explicit aria-label forwarded from sub-panel content. */
  readonly contentAriaLabel?: string | undefined
  /** Explicit aria-labelledby forwarded from sub-panel content. */
  readonly contentAriaLabelledBy?: string | undefined
  /** Optional Base UI `render` prop forwarded onto the sub-panel content root. */
  readonly contentRender?: HubFacetContentRender | undefined
  /** Extra HTML attributes forwarded onto the sub-panel content root. */
  readonly contentProps?:
    | Omit<
        HTMLAttributes<HTMLDivElement>,
        "children" | "className" | "aria-label" | "aria-labelledby"
      >
    | undefined
  /** Facet selection body rendered inside the nested Drawer or Sheet drill-down panel. */
  readonly children: ReactNode
}

export type HubFacetShellComponent = ComponentType<HubFacetShellProps>

export interface FilterSliceConstraint {
  readonly isValid: (value: unknown) => boolean
  readonly canClearEmpty: boolean
}

export interface ExtractedFilterSliceConstraint {
  readonly name: string
  readonly signature: string
  readonly constraint: FilterSliceConstraint
}

export type FilterSliceConstraintExtractor = (
  props: Record<string, unknown>,
) => ExtractedFilterSliceConstraint | null

/**
 * Symbol protocol allowing decoupled facet components (such as
 * `AdaptiveFacetedFilter`) to expose declarative `minSelection`/`maxSelection`
 * constraints for closed-hub awareness without introducing a circular module
 * dependency on `AdaptiveFilters`.
 */
export const FILTER_SLICE_CONSTRAINT_EXTRACTOR = Symbol.for(
  "systheme.filter-slice-constraint-extractor",
)

/**
 * Symbol protocol marking a filter hub boundary (such as
 * `ResponsiveFiltersProvider` or `AdaptiveFilters`) so declarative constraint
 * extraction stops before descending into nested filter hubs.
 */
export const FILTER_HUB_BOUNDARY = Symbol.for("systheme.filter-hub-boundary")

function readComponentSymbol(type: unknown, symbol: symbol): unknown {
  let current: unknown = type
  for (let depth = 0; depth < 8; depth += 1) {
    if (
      current === null ||
      (typeof current !== "function" && typeof current !== "object")
    ) {
      return undefined
    }
    const direct = Reflect.get(current as object, symbol) as unknown
    if (direct !== undefined) {
      return direct
    }
    const nextType = Reflect.get(current as object, "type") as unknown
    if (nextType !== undefined && nextType !== current) {
      current = nextType
      continue
    }
    const nextRender = Reflect.get(current as object, "render") as unknown
    if (nextRender !== undefined && nextRender !== current) {
      current = nextRender
      continue
    }
    return undefined
  }
  return undefined
}

function getConstraintExtractor(
  type: unknown,
): FilterSliceConstraintExtractor | null {
  const extractor = readComponentSymbol(type, FILTER_SLICE_CONSTRAINT_EXTRACTOR)
  return typeof extractor === "function"
    ? (extractor as FilterSliceConstraintExtractor)
    : null
}

function isFilterHubBoundary(type: unknown): boolean {
  return readComponentSymbol(type, FILTER_HUB_BOUNDARY) === true
}

export interface DeclarativeSliceConstraintsResult {
  readonly signature: string
  readonly constraints: ReadonlyMap<string, FilterSliceConstraint>
}

export function extractDeclarativeSliceConstraints(
  children: ReactNode,
): DeclarativeSliceConstraintsResult {
  const constraints = new Map<string, FilterSliceConstraint>()
  const signatureEntries: [string, string][] = []

  const visit = (node: ReactNode): void => {
    Children.forEach(node, (child) => {
      if (!isValidElement(child)) {
        return
      }
      if (isFilterHubBoundary(child.type)) {
        return
      }
      const props = child.props as Record<string, unknown> | null
      const extractor = getConstraintExtractor(child.type)
      if (extractor !== null && props !== null) {
        const extracted = extractor(props)
        if (extracted !== null) {
          constraints.set(extracted.name, extracted.constraint)
          signatureEntries.push([extracted.name, extracted.signature])
        }
      }
      if (
        props !== null &&
        "children" in props &&
        props.children !== undefined
      ) {
        const nested = props.children
        if (typeof nested !== "function") {
          visit(nested as ReactNode)
        }
      }
    })
  }

  visit(children)
  return {
    signature:
      signatureEntries.length === 0 ? "" : JSON.stringify(signatureEntries),
    constraints,
  }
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
  readonly clearCommittedFilter?:
    | (<K extends keyof TFilters>(name: K, emptyValue?: TFilters[K]) => void)
    | undefined
  readonly resetFilter: <K extends keyof TFilters>(name: K) => void
  readonly discardFilter: <K extends keyof TFilters>(name: K) => void
  readonly commit: (onCommitted?: (value: TFilters) => void) => boolean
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

export const ResponsiveFiltersContext =
  createContext<ResponsiveFiltersContextValue<FilterRecord> | null>(null)

const ResponsiveFiltersStoreContext =
  createContext<ResponsiveFiltersStore<FilterRecord> | null>(null)

const ResponsiveFiltersActionsContext =
  createContext<ResponsiveFiltersActions<FilterRecord> | null>(null)

const ResponsiveFiltersMetaContext =
  createContext<ResponsiveFiltersMeta<FilterRecord> | null>(null)

interface ResponsiveFiltersStructuralState {
  readonly surface: ResponsiveFiltersSurface
  readonly edge: ResponsiveFiltersState["edge"]
  readonly open: boolean
}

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
  const [internalStore] = useState<ResponsiveFiltersStore<TFilters>>(
    () => storeProp ?? createResponsiveFiltersStore(value.state),
  )
  const store = storeProp ?? internalStore

  useIsomorphicLayoutEffect(() => {
    store.setSnapshot(value.state)
  }, [store, value.state])

  const {
    surface: currentSurface,
    edge: currentEdge,
    open: currentOpen,
  } = value.state

  const structuralState = useMemo<ResponsiveFiltersStructuralState>(
    () => ({
      surface: currentSurface,
      edge: currentEdge,
      open: currentOpen,
    }),
    [currentEdge, currentOpen, currentSurface],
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
            value.actions as unknown as ResponsiveFiltersActions<FilterRecord>,
        },
        createElement(
          ResponsiveFiltersMetaContext,
          { value: value.meta },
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
  )
}

Object.defineProperty(ResponsiveFiltersProvider, FILTER_HUB_BOUNDARY, {
  value: true,
})

interface ResponsiveFilterSliceItemContextValue<
  TValue = unknown,
  TName extends string = string,
> {
  readonly name: TName
  readonly emptyValue?: TValue | undefined
  readonly hasEmptyValue?: boolean | undefined
}

const ResponsiveFilterSliceItemContext =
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
 * Supplies enclosing `<AdaptiveFiltersItem>` slice identity (`name`,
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
  const canCommit = isSliceValid(value) && hubCanCommit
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
      "useResponsiveFilters must be used within an AdaptiveFilters hub.",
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
      "useResponsiveFiltersActions must be used within an AdaptiveFilters hub.",
    )
  }
  return actions as unknown as ResponsiveFiltersActions<TFilters>
}

export function useHasResponsiveFiltersHub(): boolean {
  return use(ResponsiveFiltersStoreContext) !== null
}

export function useResponsiveFiltersMeta<
  TFilters extends FilterRecord = Record<string, unknown>,
>(): ResponsiveFiltersMeta<TFilters> {
  const meta = use(ResponsiveFiltersMetaContext)
  if (meta === null) {
    throw new Error(
      "useResponsiveFiltersMeta must be used within an AdaptiveFilters hub.",
    )
  }
  return meta as ResponsiveFiltersMeta<TFilters>
}

export function useOptionalResponsiveFiltersMeta<
  TFilters extends FilterRecord = Record<string, unknown>,
>(): ResponsiveFiltersMeta<TFilters> | null {
  const meta = use(ResponsiveFiltersMetaContext)
  return meta as ResponsiveFiltersMeta<TFilters> | null
}

function applyStructuralStateOverride<TFilters extends FilterRecord>(
  raw: ResponsiveFiltersState<TFilters>,
  structural: ResponsiveFiltersStructuralState | null,
): ResponsiveFiltersState<TFilters> {
  if (
    structural !== null &&
    (raw.surface !== structural.surface ||
      raw.edge !== structural.edge ||
      raw.open !== structural.open)
  ) {
    return {
      ...raw,
      surface: structural.surface,
      edge: structural.edge,
      open: structural.open,
    }
  }
  return raw
}

export function useResponsiveFiltersSelector<
  TFilters extends FilterRecord = Record<string, unknown>,
  TSelected = unknown,
>(
  selector: (state: ResponsiveFiltersState<TFilters>) => TSelected,
  isEqual: (a: TSelected, b: TSelected) => boolean = Object.is,
): TSelected {
  const store = use(ResponsiveFiltersStoreContext)
  const structural = use(ResponsiveFiltersStructuralContext)

  if (store === null) {
    throw new Error(
      "useResponsiveFiltersSelector must be used within an AdaptiveFilters hub.",
    )
  }

  const selectWithStructural = useCallback(
    (raw: ResponsiveFiltersState<FilterRecord>) =>
      selector(
        applyStructuralStateOverride(
          raw as ResponsiveFiltersState<TFilters>,
          structural,
        ),
      ),
    [selector, structural],
  )

  return useCachedStoreSelector(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
    selectWithStructural,
    isEqual,
  )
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
  a: FilterSliceStoreSnapshot,
  b: FilterSliceStoreSnapshot,
): boolean {
  if (Object.is(a, b)) {
    return true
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
    canCommit: state.canCommit,
    surface: state.surface,
    edge: state.edge,
  }
}

/**
 * Binds a named slice of the enclosing `AdaptiveFilters` hub into a
 * `SelectionCommitContextValue<TFilters[K]>` for custom facets inside
 * `<AdaptiveFiltersItem>`.
 * - May be called with an explicit `name` and optional `options`, or with zero
 *   arguments / `options`-only inside `<AdaptiveFiltersItem>` to inherit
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

  const store = use(ResponsiveFiltersStoreContext)
  const storeActions = use(ResponsiveFiltersActionsContext)
  const hubMeta = use(ResponsiveFiltersMetaContext)
  const structural = use(ResponsiveFiltersStructuralContext)
  const sliceConstraints = use(ResponsiveFiltersConstraintsContext)
  const itemContext = use(ResponsiveFilterSliceItemContext)

  if (store === null || storeActions === null || hubMeta === null) {
    throw new Error(
      "useResponsiveFilterSlice must be used within an AdaptiveFilters hub.",
    )
  }

  const resolvedName: PropertyKey | undefined =
    name !== undefined ? name : itemContext?.name

  if (resolvedName === undefined) {
    throw new Error(
      "useResponsiveFilterSlice() without a slice name must be used within an <AdaptiveFiltersItem> (ResponsiveFilterSliceItemContext).",
    )
  }

  const selectSlice = useCallback(
    (state: ResponsiveFiltersState<FilterRecord>) =>
      projectSliceStoreSnapshot(state, resolvedName),
    [resolvedName],
  )

  const storeSnapshot = useCachedStoreSelector(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
    selectSlice,
    areSliceStoreSnapshotsEqual,
  )

  const {
    rawValue,
    rawCommittedValue,
    hasResetKey,
    rawResetValue,
    mode,
    canCommit: hubCanCommit,
  } = storeSnapshot
  const surface: ResponsiveFiltersSurface =
    structural?.surface ?? storeSnapshot.surface
  const edge: SelectionCommitMeta["edge"] =
    structural !== null ? structural.edge : storeSnapshot.edge

  const resolvedActions = storeActions as unknown as ResponsiveFiltersActions<
    Record<PropertyKey, unknown>
  >
  const { setFilter, clearFilter, resetFilter, discardFilter, commit, cancel } =
    resolvedActions

  const emptyFiltersSource = hubMeta.emptyFilters
  const hasExplicitOptionEmpty =
    options !== undefined && "emptyValue" in options
  const matchesItemContext =
    itemContext !== null && itemContext.name === resolvedName
  const itemHasEmptyValue =
    matchesItemContext &&
    (itemContext.hasEmptyValue ?? itemContext.emptyValue !== undefined)

  let resolvedEmptyValue: unknown
  if (hasExplicitOptionEmpty) {
    resolvedEmptyValue = options.emptyValue
  } else if (itemHasEmptyValue) {
    resolvedEmptyValue = itemContext.emptyValue
  } else if (Object.hasOwn(emptyFiltersSource, resolvedName)) {
    resolvedEmptyValue = readRecordField(emptyFiltersSource, resolvedName)
  } else {
    resolvedEmptyValue = resolveSliceEmptyValue(
      rawCommittedValue !== undefined ? rawCommittedValue : rawValue,
    )
  }

  const isEqual = options?.isEqual ?? areFilterSliceValuesEqual
  const isEmptyProp = options?.isEmpty
  const isDraftValid = options?.isDraftValid
  const activeSurfaceOption = options?.activeSurface
  const registeredConstraint =
    typeof resolvedName === "string"
      ? sliceConstraints?.get(resolvedName)
      : undefined

  const isDraftValidRef = useRef(isDraftValid)
  const registeredConstraintRef = useRef(registeredConstraint)

  useIsomorphicLayoutEffect(() => {
    isDraftValidRef.current = isDraftValid
    registeredConstraintRef.current = registeredConstraint
  }, [isDraftValid, registeredConstraint])

  const sliceState = useMemo<SelectionCommitState<TValue>>(
    () =>
      buildFilterSliceState({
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
      }),
    [
      hasResetKey,
      hubCanCommit,
      isDraftValid,
      isEmptyProp,
      isEqual,
      mode,
      rawCommittedValue,
      rawResetValue,
      rawValue,
      registeredConstraint,
      resolvedEmptyValue,
    ],
  )

  const sliceActions = useMemo<SelectionCommitActions<TValue>>(() => {
    const isLiveSliceValid = (candidate: TValue): boolean => {
      if (
        isDraftValidRef.current !== undefined &&
        !isDraftValidRef.current(candidate)
      ) {
        return false
      }
      if (
        registeredConstraintRef.current !== undefined &&
        !registeredConstraintRef.current.isValid(candidate)
      ) {
        return false
      }
      return true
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
      commit(onCommitted) {
        const liveState = store.getSnapshot()
        const liveRawValue = readRecordField(liveState.value, resolvedName)
        const liveValue = (
          liveRawValue === undefined ? resolvedEmptyValue : liveRawValue
        ) as TValue
        if (!isLiveSliceValid(liveValue)) {
          return false
        }
        if (onCommitted === undefined) {
          return commit()
        }
        return commit((committedRecord) => {
          const committedRaw = readRecordField(committedRecord, resolvedName)
          const committedSlice = (
            committedRaw === undefined ? resolvedEmptyValue : committedRaw
          ) as TValue
          onCommitted(committedSlice)
        })
      },
      clear() {
        const candidateEmpty = resolvedEmptyValue as TValue
        if (
          !isLiveSliceValid(candidateEmpty) ||
          (registeredConstraintRef.current !== undefined &&
            !registeredConstraintRef.current.canClearEmpty)
        ) {
          return
        }
        clearFilter(resolvedName, resolvedEmptyValue)
      },
      reset() {
        const liveState = store.getSnapshot()
        const liveHasResetKey = Object.hasOwn(
          liveState.resetValue,
          resolvedName,
        )
        const liveRawResetValue = liveHasResetKey
          ? readRecordField(liveState.resetValue, resolvedName)
          : undefined
        const liveResetValue = (
          liveHasResetKey && liveRawResetValue !== undefined
            ? liveRawResetValue
            : resolvedEmptyValue
        ) as TValue
        if (!isLiveSliceValid(liveResetValue)) {
          return
        }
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
    resetFilter,
    resolvedEmptyValue,
    resolvedName,
    setFilter,
    store,
  ])

  const sliceMeta = useMemo<SelectionCommitMeta>(
    () => ({
      activeSurface: activeSurfaceOption ?? normalizeSurfaceKind(surface),
      edge,
    }),
    [activeSurfaceOption, edge, surface],
  )

  return useMemo<SelectionCommitContextValue<TValue>>(
    () => ({
      state: sliceState,
      actions: sliceActions,
      meta: sliceMeta,
    }),
    [sliceActions, sliceMeta, sliceState],
  )
}
