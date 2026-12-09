import type { TimeParts } from "../format.js"

/**
 * Sentinel predicate marking an arithmetically empty / all-disabled `TimeGrid`
 * so `grid.ts` queries short-circuit in O(1) without scanning the clock window
 * while keeping `grid.isTimeDisabled(parts, value) === true`.
 */
export const ALL_DISABLED_TIME_PREDICATE = (
  _parts: TimeParts,
  _value: string,
): boolean => true
