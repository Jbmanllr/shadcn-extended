import {
  responsiveBreakpoints,
  responsiveConfig,
  type Breakpoint,
  type DefaultResponsiveInput,
  type DefaultResponsiveSurfaceEntry,
  type EdgeDirection,
  type InputCapability,
  type NamedBreakpoint,
  type ResponsiveConfig,
} from "@/lib/responsive-config"

export type {
  Breakpoint,
  DefaultResponsiveInput,
  DefaultResponsiveSurfaceEntry,
  EdgeDirection,
  InputCapability,
  NamedBreakpoint,
  ResponsiveConfig,
}

export type DrawerSwipeDirection = "down" | "up" | "left" | "right"

export type SurfaceEntry<S extends string> = S extends "drawer" | "sheet"
  ? S | { readonly surface: S; readonly edge?: EdgeDirection }
  : S

export type ResponsiveSurfaceMap<
  S extends string,
  TBreakpoint extends string = Breakpoint,
> = Partial<Record<TBreakpoint, SurfaceEntry<S>>>

export type ResponsiveInput<
  S extends string,
  TBreakpoint extends string = Breakpoint,
> = TBreakpoint | ResponsiveSurfaceMap<S, TBreakpoint>

export type ResponsiveOverlayInput<
  Native extends string,
  TBreakpoint extends string = Breakpoint,
> = ResponsiveInput<Native | "drawer" | "sheet", TBreakpoint>

export type ResolvedSurfaceVariant<S extends string> = S extends "drawer"
  ? {
      readonly surface: "drawer"
      readonly edge: EdgeDirection
      readonly swipeDirection: DrawerSwipeDirection
    }
  : S extends "sheet"
    ? { readonly surface: "sheet"; readonly edge: EdgeDirection }
    : { readonly surface: S }

export type OverlayModalMode = boolean | "trap-focus"

export type ResponsiveModalProp<S extends string> =
  OverlayModalMode | Partial<Record<S, OverlayModalMode>>

export type ResponsiveShowCloseButton<S extends string = "drawer" | "sheet"> =
  boolean | Partial<Record<S, boolean>>

export function resolveOverlayShowCloseButton<S extends string>(
  showCloseButton: ResponsiveShowCloseButton<S> | undefined,
  surface: S,
): boolean {
  const defaultShow = surface !== "drawer"
  if (showCloseButton === undefined) {
    return defaultShow
  }
  if (typeof showCloseButton === "boolean") {
    return showCloseButton
  }
  return showCloseButton[surface] ?? defaultShow
}

export interface CompiledBreakpointTable<
  TValue,
  TBreakpoints extends Readonly<Record<string, string>> =
    typeof responsiveBreakpoints,
> {
  readonly table: Readonly<
    Record<"base" | Extract<keyof TBreakpoints, string>, TValue>
  >
  readonly transitions: readonly Extract<keyof TBreakpoints, string>[]
}

export type CompiledResponsiveTable<
  S extends string,
  TBreakpoints extends Readonly<Record<string, string>> =
    typeof responsiveBreakpoints,
> = CompiledBreakpointTable<ResolvedSurfaceVariant<S>, TBreakpoints>

const EDGE_TO_SWIPE_DIRECTION: Readonly<
  Record<EdgeDirection, DrawerSwipeDirection>
> = {
  bottom: "down",
  top: "up",
  left: "left",
  right: "right",
}

const MAX_CACHE_ENTRIES_PER_CONFIG = 512
const MAX_WARNED_UNKNOWN_BREAKPOINTS = 256

declare const process: { readonly env: { readonly NODE_ENV?: string } }

// Must read `process.env.NODE_ENV` directly (not behind `typeof process`) so
// production bundlers (Vite/Next/Webpack) statically fold it to `false` without
// requiring a global `process` polyfill.
export function isDevEnvironment(): boolean {
  try {
    return process.env.NODE_ENV !== "production"
  } catch {
    return false
  }
}

const warnedUnknownBreakpoints = new Set<string>()

function isKnownBreakpoint(
  tier: string,
  breakpoints: Readonly<Record<string, string>>,
): boolean {
  return tier === "base" || Object.hasOwn(breakpoints, tier)
}

export function warnDevOnce(
  cache: Set<string>,
  key: string,
  message: string,
  maxEntries = MAX_WARNED_UNKNOWN_BREAKPOINTS,
): void {
  if (!isDevEnvironment() || cache.has(key)) {
    return
  }
  if (cache.size >= maxEntries) {
    const oldestKey = cache.keys().next().value
    if (oldestKey !== undefined) {
      cache.delete(oldestKey)
    }
  }
  cache.add(key)
  console.warn(message)
}

function emitUnknownBreakpointWarning(
  field: "responsive" | "defaultResponsive" | "ssrBreakpoint",
  tier: string,
  allTiers: readonly string[],
): void {
  const dedupeKey = `${field}:${tier}:${allTiers.join(",")}`
  const availableTiers = allTiers.map((t) => `"${t}"`).join(", ")
  warnDevOnce(
    warnedUnknownBreakpoints,
    dedupeKey,
    `[shadcn-extended] Unknown Breakpoint "${tier}" in \`${field}\`. Known Breakpoints: ${availableTiers}.`,
    MAX_WARNED_UNKNOWN_BREAKPOINTS,
  )
}

function warnUnknownBreakpointsInInput(
  input: ResponsiveInput<string, string> | DefaultResponsiveInput<string>,
  breakpoints: Readonly<Record<string, string>>,
  allTiers: readonly string[],
  field: "responsive" | "defaultResponsive",
): void {
  if (typeof input === "string") {
    if (!isKnownBreakpoint(input, breakpoints)) {
      emitUnknownBreakpointWarning(field, input, allTiers)
    }
    return
  }
  for (const tier of Object.keys(input)) {
    if (input[tier] !== undefined && !isKnownBreakpoint(tier, breakpoints)) {
      emitUnknownBreakpointWarning(field, tier, allTiers)
    }
  }
}

export function warnUnknownResponsiveConfig(
  config: ResponsiveConfig<Readonly<Record<string, string>>>,
): void {
  if (!isDevEnvironment()) {
    return
  }
  const allTiers = ["base", ...Object.keys(config.breakpoints)]
  warnUnknownBreakpointsInInput(
    config.defaultResponsive,
    config.breakpoints,
    allTiers,
    "defaultResponsive",
  )
  if (!isKnownBreakpoint(config.ssrBreakpoint, config.breakpoints)) {
    emitUnknownBreakpointWarning(
      "ssrBreakpoint",
      config.ssrBreakpoint,
      allTiers,
    )
  }
}

export interface BreakpointConfigCache<TResult> {
  get(
    config: ResponsiveConfig<Readonly<Record<string, string>>>,
    key: string,
  ): TResult | undefined
  set(
    config: ResponsiveConfig<Readonly<Record<string, string>>>,
    key: string,
    value: TResult,
  ): void
}

export function createBreakpointConfigCache<TResult>(
  maxEntriesPerConfig = MAX_CACHE_ENTRIES_PER_CONFIG,
): BreakpointConfigCache<TResult> {
  const byConfig = new WeakMap<
    ResponsiveConfig<Readonly<Record<string, string>>>,
    Map<string, TResult>
  >()

  function getMap(
    config: ResponsiveConfig<Readonly<Record<string, string>>>,
  ): Map<string, TResult> {
    let cache = byConfig.get(config)
    if (cache === undefined) {
      cache = new Map()
      byConfig.set(config, cache)
    }
    return cache
  }

  return {
    get(config, key) {
      return getMap(config).get(key)
    },
    set(config, key, value) {
      const cache = getMap(config)
      if (cache.size >= maxEntriesPerConfig) {
        const oldestKey = cache.keys().next().value
        if (oldestKey !== undefined) {
          cache.delete(oldestKey)
        }
      }
      cache.set(key, value)
    },
  }
}

export interface CompileBreakpointCascadeOptions<TValue> {
  readonly allTiers: readonly string[]
  readonly fallbackValue: TValue
  readonly getExplicitValue: (tier: string) => TValue | undefined
  readonly getValueKey: (value: TValue) => string
}

export function compileBreakpointCascade<TValue>({
  allTiers,
  fallbackValue,
  getExplicitValue,
  getValueKey,
}: CompileBreakpointCascadeOptions<TValue>): CompiledBreakpointTable<
  TValue,
  Readonly<Record<string, string>>
> {
  const pool = new Map<string, TValue>([
    [getValueKey(fallbackValue), fallbackValue],
  ])
  const getPooled = (value: TValue): TValue => {
    const key = getValueKey(value)
    const existing = pool.get(key)
    if (existing !== undefined) {
      return existing
    }
    pool.set(key, value)
    return value
  }

  let current = fallbackValue
  const table: Record<string, TValue> = {}
  const transitions: string[] = []

  for (const tier of allTiers) {
    const explicit = getExplicitValue(tier)
    const next = explicit !== undefined ? getPooled(explicit) : current

    if (tier !== "base" && next !== current) {
      transitions.push(tier)
    }

    table[tier] = next
    current = next
  }

  return Object.freeze({
    table: Object.freeze(table),
    transitions: Object.freeze(transitions),
  })
}

type AnyCompiledTable = CompiledResponsiveTable<
  string,
  Readonly<Record<string, string>>
>

const compiledTableCache = createBreakpointConfigCache<AnyCompiledTable>()

export type SurfaceKind = "native" | "drawer" | "sheet"

export function isEdgeDirection(value: unknown): value is EdgeDirection {
  return (
    value === "bottom" ||
    value === "top" ||
    value === "left" ||
    value === "right"
  )
}

export function normalizeSurfaceKind(surface: string): SurfaceKind {
  if (surface === "drawer") {
    return "drawer"
  }
  if (surface === "sheet") {
    return "sheet"
  }
  return "native"
}

export function resolveSurfaceEdge(
  surface: "drawer" | "sheet",
  edge: EdgeDirection | undefined,
  defaultEdge: ResponsiveConfig["defaultEdge"] = responsiveConfig.defaultEdge,
): EdgeDirection {
  return edge ?? (surface === "drawer" ? defaultEdge.drawer : defaultEdge.sheet)
}

const ADAPTED_SURFACE_VARIANTS: Readonly<
  Record<
    `drawer:${EdgeDirection}` | `sheet:${EdgeDirection}`,
    ResolvedSurfaceVariant<"drawer" | "sheet">
  >
> = Object.freeze({
  "drawer:bottom": Object.freeze({
    surface: "drawer",
    edge: "bottom",
    swipeDirection: "down",
  } as const),
  "drawer:top": Object.freeze({
    surface: "drawer",
    edge: "top",
    swipeDirection: "up",
  } as const),
  "drawer:left": Object.freeze({
    surface: "drawer",
    edge: "left",
    swipeDirection: "left",
  } as const),
  "drawer:right": Object.freeze({
    surface: "drawer",
    edge: "right",
    swipeDirection: "right",
  } as const),
  "sheet:bottom": Object.freeze({
    surface: "sheet",
    edge: "bottom",
  } as const),
  "sheet:top": Object.freeze({
    surface: "sheet",
    edge: "top",
  } as const),
  "sheet:left": Object.freeze({
    surface: "sheet",
    edge: "left",
  } as const),
  "sheet:right": Object.freeze({
    surface: "sheet",
    edge: "right",
  } as const),
})

export function resolveAdaptedSurfaceVariant(
  entry: SurfaceEntry<"drawer" | "sheet">,
  defaultEdge: ResponsiveConfig["defaultEdge"] = responsiveConfig.defaultEdge,
): ResolvedSurfaceVariant<"drawer" | "sheet"> {
  if (typeof entry === "string") {
    return entry === "drawer"
      ? ADAPTED_SURFACE_VARIANTS[`drawer:${defaultEdge.drawer}`]
      : ADAPTED_SURFACE_VARIANTS[`sheet:${defaultEdge.sheet}`]
  }
  if (entry.surface === "drawer") {
    return ADAPTED_SURFACE_VARIANTS[
      `drawer:${entry.edge ?? defaultEdge.drawer}`
    ]
  }
  return ADAPTED_SURFACE_VARIANTS[`sheet:${entry.edge ?? defaultEdge.sheet}`]
}

export function toDrawerSwipeDirection(
  edge: EdgeDirection,
): DrawerSwipeDirection {
  return EDGE_TO_SWIPE_DIRECTION[edge]
}

export function getResolvedSurfaceEdge(
  variant: ResolvedSurfaceVariant<string> | null | undefined,
): EdgeDirection | undefined {
  if (variant == null) {
    return undefined
  }
  return "edge" in variant && isEdgeDirection(variant.edge)
    ? variant.edge
    : undefined
}

interface NormalizedEntry {
  readonly surface: string
  readonly edge: EdgeDirection | undefined
}

function extractRawEntry(raw: unknown): NormalizedEntry | undefined {
  if (raw === undefined) {
    return undefined
  }
  if (typeof raw === "string") {
    return { surface: raw, edge: undefined }
  }
  if (typeof raw === "object" && raw !== null && "surface" in raw) {
    const surfaceValue = raw.surface
    const edgeValue = "edge" in raw ? raw.edge : undefined
    if (typeof surfaceValue === "string") {
      return {
        surface: surfaceValue,
        edge: isEdgeDirection(edgeValue) ? edgeValue : undefined,
      }
    }
  }
  return undefined
}

function normalizeRawEntry(
  raw: unknown,
  nativeSurface: string,
): NormalizedEntry | undefined {
  const extracted = extractRawEntry(raw)
  if (extracted === undefined) {
    return undefined
  }
  return {
    surface: extracted.surface === "native" ? nativeSurface : extracted.surface,
    edge: extracted.edge,
  }
}

/**
 * Compares two responsive `SurfaceEntry` values semantically, equating string
 * shorthand (e.g. `"drawer"`) with an edge-less object entry (`{ surface: "drawer" }`).
 */
function areResponsiveEntriesEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) {
    return true
  }
  const entryA = extractRawEntry(a)
  const entryB = extractRawEntry(b)
  if (entryA === undefined || entryB === undefined) {
    return false
  }
  return entryA.surface === entryB.surface && entryA.edge === entryB.edge
}

type AnyResponsiveSurfaceEntry =
  | string
  | { readonly surface: string; readonly edge?: EdgeDirection | undefined }

type AnyResponsiveInput =
  string | Partial<Record<string, AnyResponsiveSurfaceEntry>>

/**
 * Shallow-compares two `ResponsiveInput` / `DefaultResponsiveInput` values
 * (breakpoint shorthand string or per-tier map) ignoring keys with `undefined`
 * values and equating `"drawer"` with `{ surface: "drawer" }`.
 */
export function areResponsiveInputsEqual(
  a: AnyResponsiveInput | undefined,
  b: AnyResponsiveInput | undefined,
): boolean {
  if (Object.is(a, b)) {
    return true
  }
  if (
    a === undefined ||
    b === undefined ||
    typeof a === "string" ||
    typeof b === "string"
  ) {
    return false
  }
  const recordA: Readonly<Record<string, unknown>> = a
  const recordB: Readonly<Record<string, unknown>> = b
  let definedCountA = 0
  for (const key of Object.keys(recordA)) {
    const entryA = recordA[key]
    if (entryA === undefined) {
      continue
    }
    definedCountA += 1
    if (!areResponsiveEntriesEqual(entryA, recordB[key])) {
      return false
    }
  }
  let definedCountB = 0
  for (const key of Object.keys(recordB)) {
    if (recordB[key] !== undefined) {
      definedCountB += 1
    }
  }
  return definedCountA === definedCountB
}

/**
 * Clones and deeply freezes a `ResponsiveInput` / `DefaultResponsiveInput` map,
 * normalizing edge-less object entries (`{ surface: "drawer" }`) to their
 * canonical string form while returning `undefined` and string shorthands as-is.
 */
export function cloneAndFreezeResponsiveInput<
  TInput extends AnyResponsiveInput | undefined,
>(value: TInput): TInput {
  if (value === undefined || typeof value === "string") {
    return value
  }
  const result: Record<string, unknown> = {}
  const record: Readonly<Record<string, unknown>> = value
  for (const tier of Object.keys(record)) {
    const entry = record[tier]
    if (entry === undefined) {
      continue
    }
    const extracted = extractRawEntry(entry)
    if (extracted === undefined) {
      continue
    }
    result[tier] =
      extracted.edge !== undefined
        ? Object.freeze({
            surface: extracted.surface,
            edge: extracted.edge,
          })
        : extracted.surface
  }
  return Object.freeze(result) as TInput
}

function getVariantKey(variant: ResolvedSurfaceVariant<string>): string {
  const edge = getResolvedSurfaceEdge(variant)
  return edge !== undefined ? `${variant.surface}:${edge}` : variant.surface
}

function resolveFrozenVariant(
  surface: string,
  explicitEdge: EdgeDirection | undefined,
  defaultEdge: ResponsiveConfig["defaultEdge"],
): ResolvedSurfaceVariant<string> {
  if (surface === "drawer") {
    return ADAPTED_SURFACE_VARIANTS[
      `drawer:${explicitEdge ?? defaultEdge.drawer}`
    ]
  }
  if (surface === "sheet") {
    return ADAPTED_SURFACE_VARIANTS[
      `sheet:${explicitEdge ?? defaultEdge.sheet}`
    ]
  }
  return Object.freeze({ surface })
}

export function compileResponsiveTable<
  S extends string,
  TBreakpoints extends Readonly<Record<string, string>> =
    typeof responsiveBreakpoints,
>(
  input: ResponsiveInput<S, "base" | Extract<keyof TBreakpoints, string>>,
  nativeSurface: S,
  config?: ResponsiveConfig<TBreakpoints>,
): CompiledResponsiveTable<S | "drawer", TBreakpoints>
export function compileResponsiveTable<
  S extends string,
  TBreakpoints extends Readonly<Record<string, string>> =
    typeof responsiveBreakpoints,
>(
  input:
    | ResponsiveInput<S, "base" | Extract<keyof TBreakpoints, string>>
    | undefined,
  nativeSurface: S,
  config?: ResponsiveConfig<TBreakpoints>,
): CompiledResponsiveTable<S | "drawer" | "sheet", TBreakpoints>
export function compileResponsiveTable(
  input: ResponsiveInput<string, string> | undefined,
  nativeSurface: string,
  config: ResponsiveConfig<Readonly<Record<string, string>>> = responsiveConfig,
): AnyCompiledTable {
  const effectiveInput = input === undefined ? config.defaultResponsive : input
  const allTiers = ["base", ...Object.keys(config.breakpoints)]

  if (isDevEnvironment()) {
    warnUnknownResponsiveConfig(config)
    if (input !== undefined) {
      warnUnknownBreakpointsInInput(
        input,
        config.breakpoints,
        allTiers,
        "responsive",
      )
    }
  }

  const normalizedByTier = new Map<string, NormalizedEntry>()
  if (typeof effectiveInput === "string") {
    normalizedByTier.set(effectiveInput, {
      surface: nativeSurface,
      edge: undefined,
    })
  } else {
    for (const tier of allTiers) {
      const normalized = normalizeRawEntry(effectiveInput[tier], nativeSurface)
      if (normalized !== undefined) {
        normalizedByTier.set(tier, normalized)
      }
    }
  }

  let cacheKey = nativeSurface
  for (const tier of allTiers) {
    const entry = normalizedByTier.get(tier)
    if (entry !== undefined) {
      cacheKey += `|${tier}=${entry.surface}:${entry.edge ?? ""}`
    }
  }

  const cached = compiledTableCache.get(config, cacheKey)
  if (cached !== undefined) {
    return cached
  }

  const compiled = compileBreakpointCascade<ResolvedSurfaceVariant<string>>({
    allTiers,
    fallbackValue:
      ADAPTED_SURFACE_VARIANTS[`drawer:${config.defaultEdge.drawer}`],
    getExplicitValue: (tier) => {
      const entry = normalizedByTier.get(tier)
      return entry !== undefined
        ? resolveFrozenVariant(entry.surface, entry.edge, config.defaultEdge)
        : undefined
    },
    getValueKey: getVariantKey,
  })

  compiledTableCache.set(config, cacheKey, compiled)
  return compiled
}

export interface TransitionQuery {
  readonly tier: string
  readonly query: string
}

const EMPTY_TRANSITION_QUERIES: readonly TransitionQuery[] = Object.freeze([])

interface RootBreakpointCacheEntry {
  readonly getComputedStyleFn: typeof window.getComputedStyle
  readonly inlineCssText: string
  readonly styleSheetCount: number
  readonly rootStyle: CSSStyleDeclaration
  readonly values: Map<string, string>
}

let rootBreakpointCache: WeakMap<Element, RootBreakpointCacheEntry> | null =
  null

function getRootBreakpointCacheEntry(): RootBreakpointCacheEntry | null {
  if (
    typeof window === "undefined" ||
    typeof document === "undefined" ||
    typeof window.getComputedStyle !== "function"
  ) {
    return null
  }
  const rootEl = document.documentElement
  if (rootEl == null) {
    return null
  }
  const inlineCssText =
    typeof rootEl.style?.cssText === "string" ? rootEl.style.cssText : ""
  const styleSheetCount =
    typeof document.styleSheets?.length === "number"
      ? document.styleSheets.length
      : 0

  if (rootBreakpointCache === null) {
    rootBreakpointCache = new WeakMap()
  }

  const existing = rootBreakpointCache.get(rootEl)
  if (
    existing !== undefined &&
    existing.getComputedStyleFn === window.getComputedStyle &&
    existing.inlineCssText === inlineCssText &&
    existing.styleSheetCount === styleSheetCount
  ) {
    return existing
  }

  const next: RootBreakpointCacheEntry = {
    getComputedStyleFn: window.getComputedStyle,
    inlineCssText,
    styleSheetCount,
    rootStyle: window.getComputedStyle(rootEl),
    values: new Map(),
  }
  rootBreakpointCache.set(rootEl, next)
  return next
}

function resolveBreakpointValue(tier: string, fallbackValue: string): string {
  const cacheEntry = getRootBreakpointCacheEntry()
  if (cacheEntry === null) {
    return fallbackValue
  }

  let cached = cacheEntry.values.get(tier)
  if (cached === undefined) {
    cached = cacheEntry.rootStyle
      .getPropertyValue(`--breakpoint-${tier}`)
      .trim()
    cacheEntry.values.set(tier, cached)
  }

  return cached.length > 0 ? cached : fallbackValue
}

export function buildTransitionQueries(
  transitions: readonly string[],
  breakpoints: Readonly<Record<string, string>>,
): readonly TransitionQuery[] {
  if (transitions.length === 0) {
    return EMPTY_TRANSITION_QUERIES
  }

  return transitions.map((tier) => {
    const fallbackValue = breakpoints[tier] ?? "0px"
    const minWidth = resolveBreakpointValue(tier, fallbackValue)
    return {
      tier,
      query: `(min-width: ${minWidth})`,
    }
  })
}
