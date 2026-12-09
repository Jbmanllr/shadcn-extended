import type { ReactNode } from "react"

export function isReadonlyArray(value: unknown): value is readonly unknown[] {
  return Array.isArray(value)
}

export function hasLabelProp(
  value: unknown,
): value is { readonly label: ReactNode } {
  return (
    typeof value === "object" &&
    value !== null &&
    "label" in value &&
    value.label != null
  )
}

function hasLabelKey(value: unknown): value is { readonly label: unknown } {
  return typeof value === "object" && value !== null && "label" in value
}

export function hasValueProp(
  value: unknown,
): value is { readonly value: unknown } {
  return typeof value === "object" && value !== null && "value" in value
}

export function isLabeledItemGroup<TItem = unknown>(
  entry: unknown,
): entry is { readonly items: readonly TItem[] } {
  return (
    typeof entry === "object" &&
    entry !== null &&
    "items" in entry &&
    Array.isArray(entry.items)
  )
}

export function flattenLabeledItems<TItem>(
  data: readonly (TItem | { readonly items: readonly TItem[] })[],
): readonly TItem[] {
  const flattened: TItem[] = []
  for (const entry of data) {
    if (isLabeledItemGroup<TItem>(entry)) {
      for (const item of entry.items) {
        flattened.push(item)
      }
    } else {
      flattened.push(entry)
    }
  }
  return flattened
}

export function serializePickerValue(value: unknown): string {
  if (value == null) {
    return ""
  }
  if (typeof value === "string") {
    return value
  }
  try {
    const serialized = JSON.stringify(value)
    return serialized !== undefined ? serialized : String(value)
  } catch {
    return String(value)
  }
}

export function stringifyPickerValue<Value = unknown>(
  item: Value | null | undefined,
  itemToStringValue?: ((itemValue: Value) => string) | undefined,
): string {
  if (itemToStringValue !== undefined && item != null) {
    return itemToStringValue(item) ?? ""
  }
  if (hasValueProp(item) && hasLabelKey(item)) {
    return serializePickerValue(item.value)
  }
  return serializePickerValue(item)
}

export function serializeCommittedPickerValues<Value = unknown>(
  value: Value | readonly Value[] | null | undefined,
  multiple: boolean,
  itemToStringValue?: ((itemValue: Value) => string) | undefined,
): readonly string[] {
  if (!multiple) {
    return [stringifyPickerValue(value as Value, itemToStringValue)]
  }
  if (!isReadonlyArray(value) || value.length === 0) {
    return []
  }
  return value.map((entry) =>
    stringifyPickerValue(entry as Value, itemToStringValue),
  )
}

export function isPickerOpenTriggerKey(key: string): boolean {
  return (
    key === "ArrowDown" || key === "ArrowUp" || key === "Enter" || key === " "
  )
}

export function createBlockedTriggerHandlers<
  TClickEvent extends { preventDefault: () => void },
  TKeyDownEvent extends { key: string; preventDefault: () => void },
>(
  isBlocked: boolean,
  onClick?: ((event: TClickEvent) => void) | undefined,
  onKeyDown?: ((event: TKeyDownEvent) => void) | undefined,
) {
  return {
    onClick: (event: TClickEvent) => {
      onClick?.(event)
      if (isBlocked) {
        event.preventDefault()
      }
    },
    onKeyDown: (event: TKeyDownEvent) => {
      onKeyDown?.(event)
      if (isBlocked && isPickerOpenTriggerKey(event.key)) {
        event.preventDefault()
      }
    },
  }
}
