import type { ReactNode } from "react"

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
