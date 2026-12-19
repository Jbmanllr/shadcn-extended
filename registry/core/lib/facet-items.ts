import type { ReactNode } from "react"

export interface FacetOption<TValue extends string = string> {
  readonly value: TValue
  readonly label: string
  readonly icon?: ReactNode | undefined
  readonly count?: number | undefined
  readonly disabled?: boolean | undefined
  readonly keywords?: readonly string[] | undefined
  readonly group?: string | undefined
}

export type FacetGroup<
  TItem extends FacetOption<string> = FacetOption<string>,
> = {
  /** Stable group identifier used as React key and for merging paginated groups. */
  readonly value: string
  /** Optional visible heading. Omit (`undefined`) for ungrouped sections. */
  readonly label?: ReactNode | undefined
  /** Leaf options belonging to this group. */
  readonly items: readonly TItem[]
}

const FACET_ITEM_COLLECTION_BRAND = Symbol.for(
  "shadcn-extended.facet-item-collection",
)

interface FacetItemCollectionBase<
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

export type FlatFacetItemCollection<
  TItem extends FacetOption<string> = FacetOption<string>,
  TValue extends string = TItem["value"],
> = FacetItemCollectionBase<TItem, TValue> & {
  readonly isGrouped: false
  readonly groups: null
}

export type GroupedFacetItemCollection<
  TItem extends FacetOption<string> = FacetOption<string>,
  TValue extends string = TItem["value"],
> = FacetItemCollectionBase<TItem, TValue> & {
  readonly isGrouped: true
  readonly groups: readonly FacetGroup<TItem>[]
}

export type FacetItemCollection<
  TItem extends FacetOption<string> = FacetOption<string>,
  TValue extends string = TItem["value"],
> =
  | FlatFacetItemCollection<TItem, TValue>
  | GroupedFacetItemCollection<TItem, TValue>

export interface CreateFacetItemsOptions<TRaw, TValue extends string = string> {
  readonly getValue: (item: TRaw) => TValue
  readonly getLabel: (item: TRaw) => string
  /**
   * Explicitly disambiguates flat vs. grouped input when domain records carry
   * both `value: string` and `items: Array`.
   * - `true`: treat input entries as `RawFacetGroup<TRaw>[]`.
   * - `false`: treat input entries as flat `TRaw[]`.
   * - `undefined` (default): auto-detect grouped input only when every entry
   *   satisfies the `RawFacetGroup` shape.
   */
  readonly grouped?: boolean | undefined
}

export type RawFacetGroup<TRaw> = {
  readonly value: string
  readonly label?: ReactNode | undefined
  readonly items: readonly TRaw[]
}

function isFacetGroupEntry(value: unknown): value is RawFacetGroup<unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    "value" in value &&
    typeof value.value === "string" &&
    "items" in value &&
    Array.isArray(value.items)
  )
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

export function isGroupedFacetItems<
  TItem extends FacetOption<string> = FacetOption<string>,
>(
  items:
    | readonly TItem[]
    | readonly FacetGroup<TItem>[]
    | readonly (TItem | FacetGroup<TItem>)[]
    | null
    | undefined,
): items is readonly FacetGroup<TItem>[] {
  return (
    Array.isArray(items) && items.length > 0 && items.every(isFacetGroupEntry)
  )
}

function normalizeFacetOption<TRaw, TValue extends string>(
  rawItem: TRaw,
  options?: CreateFacetItemsOptions<TRaw, TValue>,
): FacetOption<TValue> {
  if (options) {
    return {
      value: options.getValue(rawItem),
      label: options.getLabel(rawItem),
    }
  }
  return rawItem as unknown as FacetOption<TValue>
}

/**
 * Pre-indexes flat or grouped facet items into `Map` structures once in O(n)
 * for O(1) badge, label, and item lookups across triggers, lists, and hubs.
 * When duplicate option values appear, the first occurrence wins.
 */
export function createFacetItems<
  TItem extends FacetOption<TValue>,
  TValue extends string = string,
>(items: readonly FacetGroup<TItem>[]): FacetItemCollection<TItem, TValue>
export function createFacetItems<
  TItem extends FacetOption<TValue>,
  TValue extends string = string,
>(items: readonly TItem[]): FacetItemCollection<TItem, TValue>
export function createFacetItems<
  TItem extends FacetOption<TValue>,
  TValue extends string = string,
>(
  items: readonly TItem[] | readonly FacetGroup<TItem>[],
): FacetItemCollection<TItem, TValue>
export function createFacetItems<TRaw, TValue extends string = string>(
  items: readonly RawFacetGroup<TRaw>[],
  options: CreateFacetItemsOptions<TRaw, TValue> & { readonly grouped: true },
): GroupedFacetItemCollection<FacetOption<TValue>, TValue>
export function createFacetItems<TRaw, TValue extends string = string>(
  items: readonly TRaw[],
  options: CreateFacetItemsOptions<TRaw, TValue> & { readonly grouped: false },
): FlatFacetItemCollection<FacetOption<TValue>, TValue>
export function createFacetItems<TRaw, TValue extends string = string>(
  items: readonly RawFacetGroup<TRaw>[],
  options: CreateFacetItemsOptions<TRaw, TValue>,
): FacetItemCollection<FacetOption<TValue>, TValue>
export function createFacetItems<TRaw, TValue extends string = string>(
  items: readonly TRaw[],
  options: CreateFacetItemsOptions<TRaw, TValue>,
): FacetItemCollection<FacetOption<TValue>, TValue>
export function createFacetItems<TRaw, TValue extends string = string>(
  items: readonly TRaw[] | readonly RawFacetGroup<TRaw>[],
  options: CreateFacetItemsOptions<TRaw, TValue>,
): FacetItemCollection<FacetOption<TValue>, TValue>
export function createFacetItems<TRaw, TValue extends string = string>(
  rawItems: readonly TRaw[] | readonly RawFacetGroup<TRaw>[],
  options?: CreateFacetItemsOptions<TRaw, TValue>,
): FacetItemCollection<FacetOption<TValue>, TValue> {
  const byValue = new Map<TValue, FacetOption<TValue>>()
  const labelByValue = new Map<TValue, string>()
  const normalizedItems: FacetOption<TValue>[] = []
  const values: TValue[] = []

  const indexLeaf = (rawItem: TRaw): FacetOption<TValue> | null => {
    const item = normalizeFacetOption(rawItem, options)
    if (byValue.has(item.value)) {
      return null
    }
    byValue.set(item.value, item)
    labelByValue.set(item.value, item.label)
    normalizedItems.push(item)
    values.push(item.value)
    return item
  }

  const buildCollectionBase = (): FacetItemCollectionBase<
    FacetOption<TValue>,
    TValue
  > => ({
    [FACET_ITEM_COLLECTION_BRAND]: true,
    items: Object.freeze(normalizedItems),
    values: Object.freeze(values),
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
  })

  const isGrouped =
    options?.grouped !== undefined
      ? options.grouped
      : rawItems.length > 0 && rawItems.every(isFacetGroupEntry)
  if (isGrouped) {
    const rawGroups = rawItems as readonly RawFacetGroup<TRaw>[]
    const normalizedGroups: FacetGroup<FacetOption<TValue>>[] = []

    for (const rawGroup of rawGroups) {
      const groupItems: FacetOption<TValue>[] = []
      for (const rawItem of rawGroup.items) {
        const indexed = indexLeaf(rawItem)
        if (indexed !== null) {
          groupItems.push(indexed)
        }
      }
      normalizedGroups.push(
        Object.freeze({
          value: rawGroup.value,
          label: rawGroup.label,
          items: Object.freeze(groupItems),
        }),
      )
    }

    const groupedCollection: GroupedFacetItemCollection<
      FacetOption<TValue>,
      TValue
    > = {
      ...buildCollectionBase(),
      isGrouped: true,
      groups: Object.freeze(normalizedGroups),
    }
    return Object.freeze(groupedCollection)
  }

  for (const rawItem of rawItems as readonly TRaw[]) {
    indexLeaf(rawItem)
  }

  const flatCollection: FlatFacetItemCollection<FacetOption<TValue>, TValue> = {
    ...buildCollectionBase(),
    isGrouped: false,
    groups: null,
  }
  return Object.freeze(flatCollection)
}

export interface GroupFacetOptionsConfig<
  TItem extends FacetOption<string> = FacetOption<string>,
> {
  /**
   * Derives the group key for an option. Returning `undefined`, `null`, or a
   * blank string places the option in the ungrouped section.
   * Defaults to `(item) => item.group`.
   */
  readonly getGroup?: ((item: TItem) => string | null | undefined) | undefined
  /**
   * Optional label formatter for named groups. Defaults to the group key string.
   */
  readonly getGroupLabel?: ((groupValue: string) => ReactNode) | undefined
  /**
   * Stable `value` assigned to the ungrouped section. Defaults to `"__ungrouped__"`.
   */
  readonly ungroupedValue?: string | undefined
  /**
   * Optional visible heading for the ungrouped section. Defaults to `undefined`.
   */
  readonly ungroupedLabel?: ReactNode | undefined
}

const DEFAULT_UNGROUPED_VALUE = "__ungrouped__"

/**
 * Explicitly groups a flat array of facet options into `FacetGroup[]` in O(n),
 * preserving first-encounter group order and placing options without a group
 * into an optional ungrouped section (`label: undefined` by default).
 */
export function groupFacetOptions<
  TItem extends FacetOption<string> = FacetOption<string>,
>(
  items: readonly TItem[],
  options?: GroupFacetOptionsConfig<TItem>,
): readonly FacetGroup<TItem>[] {
  if (items.length === 0) {
    return Object.freeze([])
  }

  const getGroup = options?.getGroup
  const getGroupLabel = options?.getGroupLabel
  const ungroupedValue = options?.ungroupedValue ?? DEFAULT_UNGROUPED_VALUE
  const ungroupedLabel = options?.ungroupedLabel

  const groupBuckets = new Map<
    string,
    { label: ReactNode | undefined; items: TItem[] }
  >()

  for (const item of items) {
    const rawKey = getGroup ? getGroup(item) : item.group
    const isUngrouped = rawKey == null || rawKey.trim().length === 0
    const groupValue = isUngrouped ? ungroupedValue : rawKey

    let bucket = groupBuckets.get(groupValue)
    if (!bucket) {
      const label = isUngrouped
        ? ungroupedLabel
        : getGroupLabel
          ? getGroupLabel(groupValue)
          : groupValue
      bucket = { label, items: [] }
      groupBuckets.set(groupValue, bucket)
    }
    bucket.items.push(item)
  }

  const groups: FacetGroup<TItem>[] = []
  for (const [value, bucket] of groupBuckets) {
    groups.push(
      Object.freeze({
        value,
        label: bucket.label,
        items: Object.freeze(bucket.items),
      }),
    )
  }

  return Object.freeze(groups)
}

/**
 * Merges paginated facet pages in O(N) total time:
 * - Flat pages are concatenated with first-occurrence deduplication by option `value`.
 * - Grouped pages merge groups sharing the same `value` (preserving encounter order
 *   and first non-undefined label) while globally deduplicating leaf option `value`s.
 * - Mixed flat and grouped pages fold flat leaf options into an ungrouped bucket
 *   (`value: "__ungrouped__"`, `label: undefined`) with shared global deduplication.
 */
export function mergeFacetPages<
  TItem extends FacetOption<string> = FacetOption<string>,
>(
  pages: readonly (readonly FacetGroup<TItem>[])[],
): readonly FacetGroup<TItem>[]
export function mergeFacetPages<
  TItem extends FacetOption<string> = FacetOption<string>,
>(pages: readonly (readonly TItem[])[]): readonly TItem[]
export function mergeFacetPages<
  TItem extends FacetOption<string> = FacetOption<string>,
>(
  pages: readonly (readonly TItem[] | readonly FacetGroup<TItem>[])[],
): readonly TItem[] | readonly FacetGroup<TItem>[]
export function mergeFacetPages<
  TItem extends FacetOption<string> = FacetOption<string>,
>(
  pages: readonly (readonly TItem[] | readonly FacetGroup<TItem>[])[],
): readonly TItem[] | readonly FacetGroup<TItem>[] {
  const firstNonEmptyPage = pages.find((page) => page.length > 0)
  if (!firstNonEmptyPage) {
    return Object.freeze([])
  }

  const seenValues = new Set<string>()
  const hasGroupedPage = pages.some(
    (page) => page.length > 0 && isGroupedFacetItems(page),
  )

  if (hasGroupedPage) {
    const groupMap = new Map<
      string,
      { label: ReactNode | undefined; items: TItem[] }
    >()

    for (const page of pages) {
      if (page.length === 0) {
        continue
      }
      if (isGroupedFacetItems(page)) {
        for (const group of page) {
          let bucket = groupMap.get(group.value)
          if (!bucket) {
            bucket = { label: group.label, items: [] }
            groupMap.set(group.value, bucket)
          } else if (bucket.label === undefined && group.label !== undefined) {
            bucket.label = group.label
          }

          for (const item of group.items) {
            if (seenValues.has(item.value)) {
              continue
            }
            seenValues.add(item.value)
            bucket.items.push(item)
          }
        }
        continue
      }

      for (const item of page as readonly TItem[]) {
        if (seenValues.has(item.value)) {
          continue
        }
        seenValues.add(item.value)
        let bucket = groupMap.get(DEFAULT_UNGROUPED_VALUE)
        if (!bucket) {
          bucket = { label: undefined, items: [] }
          groupMap.set(DEFAULT_UNGROUPED_VALUE, bucket)
        }
        bucket.items.push(item)
      }
    }

    const mergedGroups: FacetGroup<TItem>[] = []
    for (const [value, bucket] of groupMap) {
      mergedGroups.push(
        Object.freeze({
          value,
          label: bucket.label,
          items: Object.freeze(bucket.items),
        }),
      )
    }
    return Object.freeze(mergedGroups)
  }

  const mergedItems: TItem[] = []
  for (const page of pages) {
    if (page.length === 0) {
      continue
    }
    for (const item of page as readonly TItem[]) {
      if (seenValues.has(item.value)) {
        continue
      }
      seenValues.add(item.value)
      mergedItems.push(item)
    }
  }
  return Object.freeze(mergedItems)
}

export type FacetInputChangeReason =
  | "input-change"
  | "clear-button"
  | "escape"
  | "close-reset"
  | "programmatic"
  | "none"

export interface FacetInputChangeDetails {
  readonly reason: FacetInputChangeReason
  readonly event?: Event | undefined
}

export type FacetHighlightReason = "keyboard" | "pointer" | "none"

export interface FacetHighlightDetails {
  readonly reason: FacetHighlightReason
  /** Flat zero-based leaf index of the highlighted option, or `-1` when none. */
  readonly index: number
  readonly event?: Event | undefined
}

export interface FacetVirtualGroupRow {
  readonly kind: "group"
  /** Stable React key prefixed with `group:` to avoid colliding with item keys. */
  readonly key: string
  /** Zero-based row position inside `FacetVirtualModel.rows`. */
  readonly rowIndex: number
  /** Stable group identifier (`FacetGroup.value`). */
  readonly groupValue: string
  /** Visible heading (`FacetGroup.label`). */
  readonly label: ReactNode | undefined
  /** Number of leaf items in this group. */
  readonly itemCount: number
}

export interface FacetVirtualItemRow<
  TItem extends FacetOption<string> = FacetOption<string>,
> {
  readonly kind: "item"
  /** Stable React key prefixed with `item:` to avoid colliding with group keys. */
  readonly key: string
  /** Zero-based row position inside `FacetVirtualModel.rows`. */
  readonly rowIndex: number
  /** Zero-based flat leaf index matching `<Combobox.Item index={row.leafIndex}>`. */
  readonly leafIndex: number
  /** Leaf facet option. */
  readonly item: TItem
  /** Enclosing group identifier when flattened from grouped data, or `undefined` when flat. */
  readonly groupValue: string | undefined
}

export type FacetVirtualRow<
  TItem extends FacetOption<string> = FacetOption<string>,
> = FacetVirtualGroupRow | FacetVirtualItemRow<TItem>

export interface FacetVirtualModel<
  TItem extends FacetOption<string> = FacetOption<string>,
> {
  /** Ordered virtual rows (group headers interleaved with leaf options). */
  readonly rows: readonly FacetVirtualRow<TItem>[]
  /** Total number of leaf option rows (`leafCount === leafToRow.length`). */
  readonly leafCount: number
  /** O(1) lookup from `leafIndex` (0..leafCount-1) to `rowIndex` inside `rows`. */
  readonly leafToRow: readonly number[]
  /** Whether the flattened input was grouped. */
  readonly isGrouped: boolean
}

const EMPTY_FLAT_VIRTUAL_MODEL: FacetVirtualModel<never> = Object.freeze({
  rows: Object.freeze([]),
  leafCount: 0,
  leafToRow: Object.freeze([]),
  isGrouped: false,
})

const EMPTY_GROUPED_VIRTUAL_MODEL: FacetVirtualModel<never> = Object.freeze({
  rows: Object.freeze([]),
  leafCount: 0,
  leafToRow: Object.freeze([]),
  isGrouped: true,
})

function hasVisibleGroupLabel(label: ReactNode | undefined): boolean {
  return label !== undefined && label !== null && label !== ""
}

/**
 * Flattens flat or grouped facet items (or a `FacetItemCollection`) into an
 * immutable `FacetVirtualModel` in O(N), omitting empty groups and unlabeled
 * ungrouped headers while preserving an exact O(1) `leafToRow` index map.
 */
function flattenFacetGroupRows<
  TItem extends FacetOption<string> = FacetOption<string>,
>(groups: readonly FacetGroup<TItem>[]): FacetVirtualModel<TItem> {
  if (groups.length === 0) {
    return EMPTY_GROUPED_VIRTUAL_MODEL
  }
  const rows: FacetVirtualRow<TItem>[] = []
  const leafToRow: number[] = []
  let leafIndex = 0
  for (const group of groups) {
    if (group.items.length === 0) {
      continue
    }

    if (hasVisibleGroupLabel(group.label)) {
      const groupRowIndex = rows.length
      rows.push(
        Object.freeze({
          kind: "group",
          key: `group:${group.value}`,
          rowIndex: groupRowIndex,
          groupValue: group.value,
          label: group.label,
          itemCount: group.items.length,
        }),
      )
    }

    for (const item of group.items) {
      const rowIndex = rows.length
      rows.push(
        Object.freeze({
          kind: "item",
          key: `item:${item.value}`,
          rowIndex,
          leafIndex,
          item,
          groupValue: group.value,
        }),
      )
      leafToRow.push(rowIndex)
      leafIndex += 1
    }
  }

  if (rows.length === 0) {
    return EMPTY_GROUPED_VIRTUAL_MODEL
  }

  return Object.freeze({
    rows: Object.freeze(rows),
    leafCount: leafIndex,
    leafToRow: Object.freeze(leafToRow),
    isGrouped: true,
  })
}

function flattenFacetItemRows<
  TItem extends FacetOption<string> = FacetOption<string>,
>(flatItems: readonly TItem[]): FacetVirtualModel<TItem> {
  if (flatItems.length === 0) {
    return EMPTY_FLAT_VIRTUAL_MODEL
  }
  const rows: FacetVirtualRow<TItem>[] = []
  const leafToRow: number[] = []
  let index = 0
  for (const item of flatItems) {
    rows.push(
      Object.freeze({
        kind: "item",
        key: `item:${item.value}`,
        rowIndex: index,
        leafIndex: index,
        item,
        groupValue: undefined,
      }),
    )
    leafToRow.push(index)
    index += 1
  }

  return Object.freeze({
    rows: Object.freeze(rows),
    leafCount: flatItems.length,
    leafToRow: Object.freeze(leafToRow),
    isGrouped: false,
  })
}

export function flattenFacetVirtualRows<
  TItem extends FacetOption<string> = FacetOption<string>,
>(
  source:
    | readonly TItem[]
    | readonly FacetGroup<TItem>[]
    | FacetItemCollection<TItem, string>,
): FacetVirtualModel<TItem> {
  if (isFacetItemCollection<TItem, string>(source)) {
    return source.isGrouped
      ? flattenFacetGroupRows(source.groups)
      : flattenFacetItemRows(source.items)
  }

  if (source.length === 0) {
    return EMPTY_FLAT_VIRTUAL_MODEL
  }

  return isGroupedFacetItems(source)
    ? flattenFacetGroupRows(source)
    : flattenFacetItemRows(source as readonly TItem[])
}
