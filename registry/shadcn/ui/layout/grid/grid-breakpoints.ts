import {
  normalizeColumns,
  normalizeRows,
  normalizeSpan,
  normalizeStart,
  type GridStartValue,
} from "@/components/ui/shadcn-extended/grid-types"

/**
 * Scalar/base track and placement resolution helpers.
 * Expanded in subsequent slices to handle Tailwind v4 container and viewport
 * responsive object maps without changing existing callers.
 */
export function resolveScalarColumns(value: unknown, silent = false): number {
  return normalizeColumns(value, silent)
}

export function resolveScalarRows(
  value: unknown,
  silent = false,
): number | undefined {
  return normalizeRows(value, silent)
}

export function resolveScalarSpan(
  value: unknown,
  propName: "colSpan" | "rowSpan",
  silent = false,
): number {
  return normalizeSpan(value, propName, silent)
}

export function resolveScalarStart(
  value: unknown,
  propName: "colStart" | "rowStart",
  silent = false,
): GridStartValue {
  return normalizeStart(value, propName, silent)
}
