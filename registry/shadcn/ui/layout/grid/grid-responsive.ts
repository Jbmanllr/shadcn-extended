import {
  GRID_BREAKPOINTS,
  type GridBreakpointClasses,
  type GridResponsiveMode,
} from "@/components/ui/shadcn-extended/grid-breakpoints"

declare const process: { readonly env: { readonly NODE_ENV?: string } }

export type GridStartValue = number | "auto"

export interface ResolvedResponsive<T> {
  readonly base: T
  readonly tiers: Readonly<Record<string, T>>
  readonly tierKeys: readonly string[]
  readonly isResponsive: boolean
}

// Read `process.env.NODE_ENV` directly so production bundlers statically fold
// it to `false` without requiring a `process` polyfill.
function isDevEnvironment(): boolean {
  try {
    return process.env.NODE_ENV !== "production"
  } catch {
    return false
  }
}

export function warnGridDev(message: string): void {
  if (isDevEnvironment()) {
    console.warn(`[Grid] ${message}`)
  }
}

export function isFinitePositiveInt(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    Number.isInteger(value) &&
    value >= 1
  )
}

function normalizeRows(value: unknown, silent = false): number | undefined {
  if (value === undefined) {
    return undefined
  }
  if (isFinitePositiveInt(value)) {
    return value
  }
  if (!silent) {
    warnGridDev(
      `Invalid \`rows\` value (${String(value)}); expected a finite positive integer. Falling back to content-created rows.`,
    )
  }
  return undefined
}

function normalizeCount(
  value: unknown,
  silent: boolean,
  propName: "columns" | "colSpan" | "rowSpan",
): number {
  if (value === undefined) {
    return 1
  }
  if (isFinitePositiveInt(value)) {
    return value
  }
  if (!silent) {
    warnGridDev(
      `Invalid \`${propName}\` value (${String(value)}); expected a finite positive integer. Falling back to 1.`,
    )
  }
  return 1
}

function normalizeStart(
  value: unknown,
  silent: boolean,
  propName: "colStart" | "rowStart",
): GridStartValue {
  if (value === undefined || value === "auto") {
    return "auto"
  }
  if (isFinitePositiveInt(value)) {
    return value
  }
  if (!silent) {
    warnGridDev(
      `Invalid \`${propName}\` value (${String(value)}); expected a finite positive integer or "auto". Falling back to "auto".`,
    )
  }
  return "auto"
}

// The installed table defines the order. A standalone cell accepts keys
// from both modes, with shared names appearing once in container order.
const MODE_KEYS = {
  container: Object.keys(GRID_BREAKPOINTS.container),
  viewport: Object.keys(GRID_BREAKPOINTS.viewport),
}
const CELL_KEYS = [...new Set([...MODE_KEYS.container, ...MODE_KEYS.viewport])]

export function getModeBreakpointKeys(
  mode: GridResponsiveMode,
): readonly string[] {
  return MODE_KEYS[mode]
}

export function getBreakpointEntry(
  mode: GridResponsiveMode,
  tier: string,
): GridBreakpointClasses | undefined {
  const table: Readonly<Record<string, GridBreakpointClasses>> =
    GRID_BREAKPOINTS[mode]
  return Object.hasOwn(table, tier) ? table[tier] : undefined
}

function isPlainResponsiveMap(
  value: unknown,
): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export function resolveGridResponsiveMode(
  value: unknown,
  silent = false,
): GridResponsiveMode {
  if (value === undefined || value === "container") {
    return "container"
  }
  if (value === "viewport") {
    return "viewport"
  }
  if (!silent) {
    warnGridDev(
      `Invalid \`responsive\` mode (${String(value)}); expected "container" or "viewport". Falling back to "container".`,
    )
  }
  return "container"
}

function fixed<T>(base: T): ResolvedResponsive<T> {
  return { base, tiers: {}, tierKeys: [], isResponsive: false }
}

export const AUTO_START = fixed<GridStartValue>("auto")
export const UNIT_SPAN = fixed(1)

function resolveResponsiveProp<T, K extends string>(
  input: unknown,
  propName: K,
  mode: GridResponsiveMode | undefined,
  normalizeEntry: (raw: unknown, silent: boolean, propName: K) => T,
  silent: boolean,
): ResolvedResponsive<T> {
  if (!isPlainResponsiveMap(input))
    return fixed(normalizeEntry(input, silent, propName))

  const hasBase = Object.hasOwn(input, "base") && input.base !== undefined
  if (!hasBase && !silent) {
    warnGridDev(
      `Missing \`base\` in responsive \`${propName}\`; using fallback at base width.`,
    )
  }
  const base = normalizeEntry(
    hasBase ? input.base : undefined,
    silent,
    propName,
  )

  const keys = mode ? MODE_KEYS[mode] : CELL_KEYS

  if (!silent) {
    for (const key of Object.keys(input)) {
      if (key === "base" || input[key] === undefined) {
        continue
      }
      if (!keys.includes(key)) {
        const modeLabel = mode
          ? `\`responsive="${mode}"\``
          : "registered Grid breakpoints"
        warnGridDev(
          `Unknown or inactive breakpoint "${key}" in \`${propName}\` for ${modeLabel}; ignoring it.`,
        )
      }
    }
  }

  const tiers: Record<string, T> = {}
  const tierKeys: string[] = []
  for (const key of keys) {
    if (Object.hasOwn(input, key) && input[key] !== undefined) {
      tiers[key] = normalizeEntry(input[key], silent, propName)
      tierKeys.push(key)
    }
  }

  return {
    base,
    tiers,
    tierKeys,
    isResponsive: tierKeys.length > 0,
  }
}

export function resolveResponsiveColumns(
  value: unknown,
  mode: GridResponsiveMode,
  silent = false,
): ResolvedResponsive<number> {
  return resolveResponsiveProp(value, "columns", mode, normalizeCount, silent)
}

export function resolveResponsiveRows(
  value: unknown,
  mode: GridResponsiveMode,
  silent = false,
): ResolvedResponsive<number | undefined> {
  return resolveResponsiveProp(value, "rows", mode, normalizeRows, silent)
}

export function resolveResponsiveSpan(
  value: unknown,
  propName: "colSpan" | "rowSpan",
  mode?: GridResponsiveMode,
  silent = false,
): ResolvedResponsive<number> {
  if (value === undefined || value === 1) return UNIT_SPAN
  return resolveResponsiveProp(value, propName, mode, normalizeCount, silent)
}

export function resolveResponsiveStart(
  value: unknown,
  propName: "colStart" | "rowStart",
  mode?: GridResponsiveMode,
  silent = false,
): ResolvedResponsive<GridStartValue> {
  if (value === undefined || value === "auto") return AUTO_START
  return resolveResponsiveProp(value, propName, mode, normalizeStart, silent)
}

/** Advance one ordered tier, retaining the previous value for omitted keys. */
export function advanceCascade<T>(
  resolved: ResolvedResponsive<T>,
  tier: string,
  previous: T,
): T {
  return Object.hasOwn(resolved.tiers, tier) ? resolved.tiers[tier] : previous
}

/**
 * Applies the mobile-first Resolution Cascade for a resolved responsive value
 * at a given tier (`"base"` or a registered key in `orderedModeKeys`),
 * inheriting the nearest lower configured value for omitted tiers.
 */
export function resolveCascadeAtTier<T>(
  resolved: ResolvedResponsive<T>,
  tier: "base" | string,
  orderedModeKeys: readonly string[],
): T {
  let current = resolved.base
  if (tier === "base" || !resolved.isResponsive) {
    return current
  }
  for (let i = 0; i < orderedModeKeys.length; i += 1) {
    const key = orderedModeKeys[i]
    if (key === undefined) {
      continue
    }
    current = advanceCascade(resolved, key, current)
    if (key === tier) {
      return current
    }
  }
  return current
}
