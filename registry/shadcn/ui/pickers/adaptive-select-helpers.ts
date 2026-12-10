"use client"

import { createElement, Fragment, type ReactNode } from "react"
import {
  isVerticalEdge,
  type OverlayDrawerOptions,
  type OverlayDrawerSnapPointsConfig,
  type OverlaySurfaceChangeEventDetails,
} from "@/lib/overlay-surface-contract"
import {
  flattenLabeledItems,
  hasLabelProp,
  hasValueProp,
  isReadonlyArray,
  serializePickerValue,
  stringifyPickerValue,
} from "@/lib/picker-value-utils"
import {
  isDevEnvironment,
  type EdgeDirection,
  type OverlayModalMode,
} from "@/lib/responsive-engine"

export type AdaptiveSelectSurface = "select" | "drawer" | "sheet"

export function toBooleanModal(mode: OverlayModalMode): boolean {
  return mode !== false
}

export function createSelectChangeEventDetails(
  reason: string,
): OverlaySurfaceChangeEventDetails {
  let canceled = false
  let propagationAllowed = false
  return {
    reason,
    event: new Event("close"),
    trigger: undefined,
    cancel() {
      canceled = true
    },
    allowPropagation() {
      propagationAllowed = true
    },
    preventUnmountOnClose() {},
    get isCanceled() {
      return canceled
    },
    get isPropagationAllowed() {
      return propagationAllowed
    },
  }
}

const EMPTY_DRAWER_SNAP_POINTS: OverlayDrawerSnapPointsConfig = Object.freeze(
  {},
)

export function resolveDrawerSnapPointsProps(
  drawerProps: OverlayDrawerOptions | undefined,
  surface: AdaptiveSelectSurface,
  edge: EdgeDirection | undefined,
): OverlayDrawerSnapPointsConfig {
  if (
    surface !== "drawer" ||
    drawerProps?.snapPoints == null ||
    drawerProps.snapPoints.length === 0 ||
    !isVerticalEdge(edge ?? "bottom")
  ) {
    return EMPTY_DRAWER_SNAP_POINTS
  }
  return {
    snapPoints: drawerProps.snapPoints,
    snapPoint: drawerProps.snapPoint,
    defaultSnapPoint: drawerProps.defaultSnapPoint,
    onSnapPointChange: drawerProps.onSnapPointChange,
    snapToSequentialPoints: drawerProps.snapToSequentialPoints,
  }
}

export const ADAPTIVE_SELECT_DEFAULT_MODAL: Readonly<
  Record<AdaptiveSelectSurface, OverlayModalMode>
> = Object.freeze({
  select: true,
  drawer: true,
  sheet: true,
})

export const EMPTY_MULTI_VALUE: readonly never[] = Object.freeze([])
const NEGATIVE_ZERO_KEY = Symbol("adaptive-select-negative-zero")
export const NOOP = () => {}
export const RETURN_FALSE = () => false
export const warnedSelectLabelKeys = new Set<string>()

export function isNodeWithinContainer(
  container: HTMLElement | null,
  target: EventTarget | null,
): boolean {
  if (container === null || target === null || typeof target !== "object") {
    return false
  }
  if (typeof Node !== "undefined" && !(target instanceof Node)) {
    return false
  }
  return container.contains(target as Node)
}

export function toSelectMapKey(value: unknown): unknown {
  return Object.is(value, -0) ? NEGATIVE_ZERO_KEY : value
}

export interface AdaptiveSelectOptionItem<Value = unknown> {
  readonly label: ReactNode
  readonly value: Value | null
}

export interface AdaptiveSelectOptionGroup<Value = unknown> {
  readonly value?: unknown
  readonly label?: ReactNode | undefined
  readonly items: readonly AdaptiveSelectOptionItem<Value>[]
}

export type AdaptiveSelectItems<Value = unknown> =
  | Readonly<Record<string, ReactNode>>
  | readonly AdaptiveSelectOptionItem<Value>[]
  | readonly AdaptiveSelectOptionGroup<Value>[]

export const MISSING_SELECT_LABEL_WARNING =
  "[systheme] AdaptiveSelectValue: Received a primitive value without `items`, `itemToStringLabel`, or `children`. Pass `items` (Record or `{ value, label }[]`), `itemToStringLabel`, or `children` so closed and SSR triggers render human-readable labels deterministically without DOM registration."

export function normalizeSelectValue<Value>(
  raw: Value | readonly Value[] | null | undefined,
  multiple: boolean,
): Value | readonly Value[] | null {
  return raw ?? (multiple ? EMPTY_MULTI_VALUE : null)
}

function stringifySelectLabel<Value = unknown>(
  item: Value | null | undefined,
  itemToStringLabel?: ((itemValue: Value) => string) | undefined,
): string {
  if (itemToStringLabel !== undefined && item != null) {
    return itemToStringLabel(item) ?? ""
  }
  if (hasLabelProp(item)) {
    return String(item.label)
  }
  if (hasValueProp(item)) {
    return String(item.value)
  }
  return serializePickerValue(item)
}

export function matchSelectAutofillValue<Value>(
  nextText: string,
  items: AdaptiveSelectItems<Value> | undefined,
  itemToStringValue?: ((itemValue: Value) => string) | undefined,
  itemToStringLabel?: ((itemValue: Value) => string) | undefined,
): Value | undefined {
  if (items === undefined) {
    return undefined
  }
  const needle = nextText.toLowerCase()
  if (!isReadonlyArray(items)) {
    for (const key of Object.keys(items)) {
      const label = items[key]
      if (
        key.toLowerCase() === needle ||
        (typeof label === "string" && label.toLowerCase() === needle)
      ) {
        return key as Value
      }
    }
    return undefined
  }

  for (const item of flattenLabeledItems(items)) {
    if (item == null || item.value == null) {
      continue
    }
    const val = item.value as Value
    const serialized = stringifyPickerValue(val, itemToStringValue)
    const stringifiedLabel = stringifySelectLabel(val, itemToStringLabel)
    if (
      serialized.toLowerCase() === needle ||
      stringifiedLabel.toLowerCase() === needle ||
      (typeof item.label === "string" && item.label.toLowerCase() === needle)
    ) {
      return val
    }
  }
  return undefined
}

function isPrimitiveValue(value: unknown): boolean {
  return (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  )
}

export function hasSelectValue<Value = unknown>(
  value: Value | readonly Value[] | null | undefined,
  multiple: boolean | undefined,
  itemToStringValue?: ((itemValue: Value) => string) | undefined,
  hasEmptyStringItemLabel?: boolean | undefined,
): boolean {
  if (value == null) {
    return false
  }
  if (multiple && isReadonlyArray(value)) {
    return value.length > 0
  }
  if (stringifyPickerValue(value as Value, itemToStringValue) !== "") {
    return true
  }
  return hasEmptyStringItemLabel === true
}

export function hasEmptyStringSelectItemLabel(
  items: AdaptiveSelectItems | undefined,
  itemsIndex?: ReadonlyMap<unknown, ReactNode> | undefined,
): boolean {
  if (itemsIndex !== undefined) {
    return itemsIndex.has("")
  }
  if (items == null) {
    return false
  }
  if (!isReadonlyArray(items)) {
    return Object.hasOwn(items, "") && items[""] != null
  }
  const flat = flattenLabeledItems(items)
  for (const item of flat) {
    if (item != null && item.value === "" && item.label != null) {
      return true
    }
  }
  return false
}

export function hasNullSelectItemLabel(
  items: AdaptiveSelectItems | undefined,
  itemsIndex?: ReadonlyMap<unknown, ReactNode> | undefined,
): boolean {
  if (itemsIndex !== undefined) {
    return itemsIndex.has(null) || itemsIndex.has(undefined)
  }
  if (items == null) {
    return false
  }
  if (!isReadonlyArray(items)) {
    return Object.hasOwn(items, "null") && items.null != null
  }
  const flat = flattenLabeledItems(items)
  for (const item of flat) {
    if (item != null && item.value == null && item.label != null) {
      return true
    }
  }
  return false
}

/**
 * Pre-indexes flat or grouped `items` in `O(N)` into a `Map<value, label>` for
 * `O(1)` single-value lookups (`O(K)` for `K` selected values in `multiple`
 * mode). Returns `undefined` when `items` is absent or a plain `Record` (which
 * already supports `O(1)` `Object.hasOwn` lookups).
 */
export function buildSelectItemsIndex(
  items: AdaptiveSelectItems | undefined,
): ReadonlyMap<unknown, ReactNode> | undefined {
  if (!isReadonlyArray(items)) {
    return undefined
  }
  const map = new Map<unknown, ReactNode>()
  const flat = flattenLabeledItems(items)
  for (const item of flat) {
    if (item != null && item.label != null) {
      const key = toSelectMapKey(item.value)
      if (!map.has(key)) {
        map.set(key, item.label)
      }
    }
  }
  return map
}

export function shouldWarnMissingSelectLabelSource<Value = unknown>(options: {
  readonly value: Value | readonly Value[] | null | undefined
  readonly multiple?: boolean | undefined
  readonly items?: AdaptiveSelectItems | undefined
  readonly itemToStringLabel?: ((itemValue: Value) => string) | undefined
  readonly children?: ReactNode | ((value: unknown) => ReactNode) | undefined
}): boolean {
  if (
    options.children !== undefined ||
    options.items !== undefined ||
    options.itemToStringLabel !== undefined
  ) {
    return false
  }
  if (options.multiple && isReadonlyArray(options.value)) {
    return options.value.some(isPrimitiveValue)
  }
  return isPrimitiveValue(options.value)
}

export interface ResolveSelectValueLabelOptions<Value = unknown> {
  readonly value: Value | readonly Value[] | null | undefined
  readonly multiple?: boolean | undefined
  readonly items?: AdaptiveSelectItems | undefined
  readonly itemsIndex?: ReadonlyMap<unknown, ReactNode> | undefined
  readonly itemToStringLabel?: ((itemValue: Value) => string) | undefined
  readonly itemToStringValue?: ((itemValue: Value) => string) | undefined
  readonly isItemEqualToValue?:
    ((itemValue: Value, value: Value) => boolean) | undefined
  readonly placeholder?: ReactNode | undefined
  readonly children?: ReactNode | ((value: unknown) => ReactNode) | undefined
  readonly warn?: boolean | undefined
}

function resolveSingleSelectLabel<Value>(
  itemValue: Value | null | undefined,
  items: AdaptiveSelectItems | undefined,
  itemsIndex: ReadonlyMap<unknown, ReactNode> | undefined,
  itemToStringLabel: ((v: Value) => string) | undefined,
  itemToStringValue: ((v: Value) => string) | undefined,
  isItemEqualToValue: ((a: Value, b: Value) => boolean) | undefined,
): ReactNode {
  if (itemToStringLabel !== undefined && itemValue != null) {
    return itemToStringLabel(itemValue)
  }

  if (hasLabelProp(itemValue)) {
    return itemValue.label
  }

  if (items !== undefined && !isReadonlyArray(items)) {
    const key =
      itemValue == null
        ? String(itemValue)
        : itemToStringValue !== undefined
          ? itemToStringValue(itemValue)
          : hasValueProp(itemValue)
            ? String(itemValue.value)
            : String(itemValue)
    if (Object.hasOwn(items, key)) {
      const label = items[key]
      if (label != null) {
        return label
      }
    }
    return stringifySelectLabel(itemValue, itemToStringLabel)
  }

  const effectiveIndex = itemsIndex ?? buildSelectItemsIndex(items)
  if (effectiveIndex !== undefined) {
    const itemKey = toSelectMapKey(itemValue)
    if (effectiveIndex.has(itemKey)) {
      return effectiveIndex.get(itemKey)
    }
    if (hasValueProp(itemValue)) {
      const valueKey = toSelectMapKey(itemValue.value)
      if (effectiveIndex.has(valueKey)) {
        return effectiveIndex.get(valueKey)
      }
    }
    if (
      isItemEqualToValue !== undefined &&
      itemValue != null &&
      isReadonlyArray(items)
    ) {
      const flat = flattenLabeledItems(items)
      for (const candidate of flat) {
        if (
          candidate != null &&
          candidate.label != null &&
          candidate.value != null &&
          isItemEqualToValue(candidate.value as Value, itemValue)
        ) {
          return candidate.label
        }
      }
    }
  }

  return stringifySelectLabel(itemValue, itemToStringLabel)
}

/**
 * Stateless label resolver mirroring Base UI `Select.Value`'s exact 7-tier
 * precedence without DOM registration or `keepMounted`:
 * 1. `children` render function
 * 2. static `children`
 * 3. `placeholder` (unless `{ value: null }` / `"null"` exists in `items`)
 * 4. `itemToStringLabel`
 * 5. `value.label`
 * 6. `Map`-indexed `items` array or `Object.hasOwn` `Record` (joining `multiple` with `", "`)
 * 7. serialized value fallback
 */
export function resolveSelectValueLabel<Value = unknown>({
  value,
  multiple = false,
  items,
  itemsIndex,
  itemToStringLabel,
  itemToStringValue,
  isItemEqualToValue,
  placeholder,
  children,
  warn = true,
}: ResolveSelectValueLabelOptions<Value>): ReactNode {
  if (
    warn &&
    isDevEnvironment() &&
    shouldWarnMissingSelectLabelSource({
      value,
      multiple,
      items,
      itemToStringLabel,
      children,
    })
  ) {
    console.warn(MISSING_SELECT_LABEL_WARNING)
  }

  if (typeof children === "function") {
    return children(value)
  }

  if (children != null) {
    return children
  }

  const hasSelected = hasSelectValue(
    value,
    multiple,
    itemToStringValue,
    hasEmptyStringSelectItemLabel(items, itemsIndex),
  )
  if (
    !hasSelected &&
    placeholder != null &&
    (multiple || !hasNullSelectItemLabel(items, itemsIndex))
  ) {
    return placeholder
  }

  if (multiple && isReadonlyArray(value)) {
    if (value.length === 0) {
      return ""
    }
    const effectiveIndex = itemsIndex ?? buildSelectItemsIndex(items)
    const resolved = value.map((entry) =>
      resolveSingleSelectLabel(
        entry,
        items,
        effectiveIndex,
        itemToStringLabel,
        itemToStringValue,
        isItemEqualToValue,
      ),
    )
    if (resolved.every((entry) => typeof entry === "string")) {
      return resolved.join(", ")
    }
    const nodes: ReactNode[] = []
    for (let i = 0; i < resolved.length; i += 1) {
      if (i > 0) {
        nodes.push(", ")
      }
      nodes.push(createElement(Fragment, { key: i }, resolved[i]))
    }
    return nodes
  }

  return resolveSingleSelectLabel(
    value as Value | null | undefined,
    items,
    itemsIndex,
    itemToStringLabel,
    itemToStringValue,
    isItemEqualToValue,
  )
}

export function itemsMatch<Value>(
  a: Value,
  b: Value,
  isItemEqualToValue?:
    ((itemValue: Value, value: Value) => boolean) | undefined,
): boolean {
  if (isItemEqualToValue !== undefined) {
    if (a == null || b == null) {
      return Object.is(a, b)
    }
    return isItemEqualToValue(a, b)
  }
  return Object.is(a, b)
}
