import {
  responsiveBreakpoints,
  responsiveConfig,
  type AdaptedSurface,
  type AdaptedSurfaceSpec,
  type AdaptedSurfaceWithEdge,
  type Breakpoint,
  type DefaultResponsiveInput,
  type DefaultResponsiveSurfaceSpec,
  type InputCapability,
  type NamedBreakpoint,
  type ResponsiveConfig,
} from "@/lib/responsive-config"
import {
  isDevEnvironment,
  isEdgeDirection,
  normalizeSurfaceKind,
  warnDevOnce,
  type EdgeDirection,
  type SurfaceKind,
} from "@/lib/runtime-primitives"

export {
  isDevEnvironment,
  isEdgeDirection,
  normalizeSurfaceKind,
  warnDevOnce,
  type AdaptedSurface,
  type AdaptedSurfaceSpec,
  type AdaptedSurfaceWithEdge,
  type Breakpoint,
  type DefaultResponsiveInput,
  type DefaultResponsiveSurfaceSpec,
  type EdgeDirection,
  type InputCapability,
  type NamedBreakpoint,
  type ResponsiveConfig,
  type SurfaceKind,
}

export type DrawerSwipeDirection = "down" | "up" | "left" | "right"

/**
 * Canonical Surface spec for a component's allowed Surface union `S`:
 * bare `"drawer"` / `"sheet"` (uses `defaultEdge`), explicit hyphenated
 * `"drawer-<edge>"` / `"sheet-<edge>"`, or a concrete Native Surface literal.
 */
export type ResponsiveSurfaceSpec<S extends string> = S extends AdaptedSurface
  ? S | `${S}-${EdgeDirection}`
  : S

export type ResponsiveSurfaceMap<
  S extends string,
  TBreakpoint extends string = Breakpoint,
> = Readonly<Partial<Record<TBreakpoint, ResponsiveSurfaceSpec<S> | undefined>>>

export type ResponsiveInput<
  S extends string,
  TBreakpoint extends string = Breakpoint,
> = TBreakpoint | ResponsiveSurfaceMap<S, TBreakpoint>

export type ResponsiveOverlayInput<
  Native extends string,
  TBreakpoint extends string = Breakpoint,
> = ResponsiveInput<Native | AdaptedSurface, TBreakpoint>

export type ResolvedSurfaceVariant<S extends string> = S extends
  "drawer" | `drawer-${EdgeDirection}`
  ? {
      readonly surface: "drawer"
      readonly edge: EdgeDirection
      readonly swipeDirection: DrawerSwipeDirection
    }
  : S extends "sheet" | `sheet-${EdgeDirection}`
    ? { readonly surface: "sheet"; readonly edge: EdgeDirection }
    : { readonly surface: S }

export type OverlayModalMode = boolean | "trap-focus"

export type ResponsiveModalProp<S extends string> =
  OverlayModalMode | Partial<Record<S, OverlayModalMode>>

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

export type BreakpointValueMap<
  TValue,
  TBreakpoint extends string = Breakpoint,
> = Readonly<Partial<Record<TBreakpoint, TValue | undefined>>>

export type CompiledTierTable<
  TBreakpoints extends Readonly<Record<string, string>> =
    typeof responsiveBreakpoints,
> = CompiledBreakpointTable<
  "base" | Extract<keyof TBreakpoints, string> | null,
  TBreakpoints
>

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
const CSS_COMPARABLE_LENGTH_PATTERN =
  /^\s*([+-]?(?:\d+\.?\d*|\.\d+))\s*(px|rem|em)\s*$/i
const DEFAULT_MEDIA_QUERY_ROOT_FONT_PX = 16

const warnedUnknownBreakpoints = /* @__PURE__ */ new Set<string>()
const warnedBreakpointOrder = /* @__PURE__ */ new Set<string>()
const warnedUnknownSurfaces = /* @__PURE__ */ new Set<string>()

function isKnownBreakpoint(
  tier: string,
  breakpoints: Readonly<Record<string, string>>,
): boolean {
  return tier === "base" || Object.hasOwn(breakpoints, tier)
}

function parseComparableBreakpointPx(raw: string): number | null {
  const match = CSS_COMPARABLE_LENGTH_PATTERN.exec(raw)
  if (match === null) {
    return null
  }
  const numericValue = Number(match[1])
  if (!Number.isFinite(numericValue)) {
    return null
  }
  const unit = match[2]?.toLowerCase()
  return unit === "px"
    ? numericValue
    : numericValue * DEFAULT_MEDIA_QUERY_ROOT_FONT_PX
}

function warnNonAscendingBreakpoints(
  breakpoints: Readonly<Record<string, string>>,
): void {
  let prevTier: string | null = null
  let prevRaw = ""
  let prevPx = Number.NEGATIVE_INFINITY

  for (const tier of Object.keys(breakpoints)) {
    const raw = breakpoints[tier]
    if (raw === undefined) {
      continue
    }
    const px = parseComparableBreakpointPx(raw)
    if (px === null) {
      continue
    }
    if (prevTier !== null && px <= prevPx) {
      const dedupeKey = `${prevTier}=${prevRaw}>=${tier}=${raw}`
      warnDevOnce(
        warnedBreakpointOrder,
        dedupeKey,
        `[systheme] Custom Breakpoints must be declared in strictly ascending order: "${prevTier}" (${prevRaw}) is not smaller than "${tier}" (${raw}).`,
        MAX_WARNED_UNKNOWN_BREAKPOINTS,
      )
    }
    prevTier = tier
    prevRaw = raw
    prevPx = px
  }
}

function describeInvalidEntry(entry: unknown): string {
  if (entry === null) {
    return "null"
  }
  if (typeof entry === "object") {
    if ("surface" in entry && typeof entry.surface === "string") {
      const edge =
        "edge" in entry && typeof entry.edge === "string"
          ? entry.edge
          : undefined
      return edge !== undefined
        ? `{ surface: "${entry.surface}", edge: "${edge}" }`
        : `{ surface: "${entry.surface}" }`
    }
    return Array.isArray(entry) ? "array" : "object"
  }
  return `${typeof entry} (${String(entry)})`
}

function emitInvalidEdgeWarning(
  field: "responsive" | "defaultResponsive" | "coarseSurface",
  tier: string | undefined,
  spec: string,
): void {
  const location = tier !== undefined ? ` at Breakpoint "${tier}"` : ""
  const dedupeKey = `edge:${field}:${tier ?? ""}:${spec}`
  warnDevOnce(
    warnedUnknownSurfaces,
    dedupeKey,
    `[systheme] Invalid Edge Direction in "${spec}"${location} in \`${field}\`. Expected one of: "bottom", "top", "left", "right".`,
    MAX_WARNED_UNKNOWN_BREAKPOINTS,
  )
}

function emitNonStringSurfaceWarning(tier: string, entry: unknown): void {
  const described = describeInvalidEntry(entry)
  const dedupeKey = `non-string:${tier}:${described}`
  warnDevOnce(
    warnedUnknownSurfaces,
    dedupeKey,
    `[systheme] Invalid Surface value ${described} at Breakpoint "${tier}". Expected a Surface string literal (e.g. "drawer", "sheet", "drawer-bottom", "sheet-left").`,
    MAX_WARNED_UNKNOWN_BREAKPOINTS,
  )
}

function emitUnknownSurfaceWarning(
  field: "responsive" | "defaultResponsive",
  tier: string,
  surface: string,
  nativeSurface: string,
): void {
  const validSurfaces =
    field === "defaultResponsive"
      ? ['"native"', '"drawer"', '"sheet"']
      : nativeSurface === "drawer" || nativeSurface === "sheet"
        ? ['"drawer"', '"sheet"']
        : [`"${nativeSurface}"`, '"drawer"', '"sheet"']
  const dedupeKey =
    field === "defaultResponsive"
      ? `${field}:${tier}:${surface}`
      : `${field}:${tier}:${surface}:${nativeSurface}`
  warnDevOnce(
    warnedUnknownSurfaces,
    dedupeKey,
    `[systheme] Unknown Surface "${surface}" at Breakpoint "${tier}" in \`${field}\`. Expected one of: ${validSurfaces.join(", ")}.`,
    MAX_WARNED_UNKNOWN_BREAKPOINTS,
  )
}

function emitUnknownBreakpointWarning(
  field: "responsive" | "defaultResponsive" | "ssrBreakpoint" | "breakpointMap",
  tier: string,
  allTiers: readonly string[],
): void {
  const dedupeKey = `${field}:${tier}:${allTiers.join(",")}`
  const availableTiers = allTiers.map((t) => `"${t}"`).join(", ")
  warnDevOnce(
    warnedUnknownBreakpoints,
    dedupeKey,
    `[systheme] Unknown Breakpoint "${tier}" in \`${field}\`. Known Breakpoints: ${availableTiers}.`,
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
  if (input == null || typeof input !== "object") {
    return
  }
  for (const tier of Object.keys(input)) {
    if (input[tier] !== undefined && !isKnownBreakpoint(tier, breakpoints)) {
      emitUnknownBreakpointWarning(field, tier, allTiers)
    }
  }
}

export interface ResponsiveDiagnosticConfig {
  readonly breakpoints: Readonly<Record<string, string>>
  readonly defaultResponsive?: DefaultResponsiveInput<string> | undefined
  readonly ssrBreakpoint?: string | undefined
}

export function warnUnknownResponsiveConfig(
  config: ResponsiveDiagnosticConfig,
): void {
  if (!isDevEnvironment()) {
    return
  }
  warnNonAscendingBreakpoints(config.breakpoints)
  const allTiers = ["base", ...Object.keys(config.breakpoints)]
  if (config.defaultResponsive !== undefined) {
    warnUnknownBreakpointsInInput(
      config.defaultResponsive,
      config.breakpoints,
      allTiers,
      "defaultResponsive",
    )
    if (
      typeof config.defaultResponsive === "object" &&
      config.defaultResponsive !== null
    ) {
      const defaultMap: Readonly<Record<string, unknown>> =
        config.defaultResponsive
      for (const tier of allTiers) {
        const entry = Object.hasOwn(defaultMap, tier)
          ? defaultMap[tier]
          : undefined
        normalizeEntryForCompilation(entry, tier, "native", "defaultResponsive")
      }
    }
  }
  if (
    config.ssrBreakpoint !== undefined &&
    !isKnownBreakpoint(config.ssrBreakpoint, config.breakpoints)
  ) {
    emitUnknownBreakpointWarning(
      "ssrBreakpoint",
      config.ssrBreakpoint,
      allTiers,
    )
  }
}

export interface BreakpointConfigCache<
  TResult,
  TKey extends object = ResponsiveConfig<Readonly<Record<string, string>>>,
> {
  get(config: TKey, key: string): TResult | undefined
  set(config: TKey, key: string, value: TResult): void
}

export function createBreakpointConfigCache<
  TResult,
  TKey extends object = ResponsiveConfig<Readonly<Record<string, string>>>,
>(
  maxEntriesPerConfig = MAX_CACHE_ENTRIES_PER_CONFIG,
): BreakpointConfigCache<TResult, TKey> {
  const byConfig = new WeakMap<TKey, Map<string, TResult>>()

  function getMap(config: TKey): Map<string, TResult> {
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
  const table = Object.create(null) as Record<string, TValue>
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

const compiledTableCache = /* @__PURE__ */ createBreakpointConfigCache<
  AnyCompiledTable,
  Readonly<Record<string, string>>
>()

type AnyCompiledTierTable = CompiledBreakpointTable<
  string | null,
  Readonly<Record<string, string>>
>

const compiledTierTableCache = /* @__PURE__ */ createBreakpointConfigCache<
  AnyCompiledTierTable,
  Readonly<Record<string, string>>
>()

/**
 * Compiles and caches a frozen Breakpoint tier-name Resolution Cascade table
 * keyed by `(breakpoints, presentTiersKey)`.
 *
 * Omitted or `undefined` tiers inherit from the nearest lower present tier;
 * explicit `null` values count as present tiers so callers can intentionally
 * render empty from that Breakpoint upward; tiers below the lowest present
 * tier resolve to `null`.
 */
export function compileBreakpointTierTable<
  TBreakpoints extends Readonly<Record<string, string>> =
    typeof responsiveBreakpoints,
>(
  map: Readonly<Partial<Record<string, unknown>>>,
  breakpoints?: TBreakpoints,
): CompiledTierTable<TBreakpoints>
export function compileBreakpointTierTable(
  map: Readonly<Partial<Record<string, unknown>>>,
  breakpoints: Readonly<Record<string, string>> = responsiveBreakpoints,
): AnyCompiledTierTable {
  const allTiers = ["base", ...Object.keys(breakpoints)]

  if (isDevEnvironment()) {
    for (const tier of Object.keys(map)) {
      if (map[tier] !== undefined && !isKnownBreakpoint(tier, breakpoints)) {
        emitUnknownBreakpointWarning("breakpointMap", tier, allTiers)
      }
    }
  }

  let presentTiersKey = ""
  const presentSet = new Set<string>()
  for (const tier of allTiers) {
    if (Object.hasOwn(map, tier) && map[tier] !== undefined) {
      presentTiersKey += `|${tier}`
      presentSet.add(tier)
    }
  }

  const cached = compiledTierTableCache.get(breakpoints, presentTiersKey)
  if (cached !== undefined) {
    return cached
  }

  const compiled = compileBreakpointCascade<string | null>({
    allTiers,
    fallbackValue: null,
    getExplicitValue: (tier) => (presentSet.has(tier) ? tier : undefined),
    getValueKey: (value) => value ?? "\0null",
  })

  compiledTierTableCache.set(breakpoints, presentTiersKey, compiled)
  return compiled
}

export function resolveSurfaceEdge(
  surface: "drawer" | "sheet",
  edge: EdgeDirection | undefined,
  defaultEdge: ResponsiveConfig["defaultEdge"] = responsiveConfig.defaultEdge,
): EdgeDirection {
  return edge ?? (surface === "drawer" ? defaultEdge.drawer : defaultEdge.sheet)
}

interface ParsedAdaptedSurface {
  readonly surface: AdaptedSurface
  readonly edge: EdgeDirection | undefined
}

const BARE_DRAWER_ENTRY: ParsedAdaptedSurface = /* @__PURE__ */ Object.freeze({
  surface: "drawer",
  edge: undefined,
})

const BARE_SHEET_ENTRY: ParsedAdaptedSurface = /* @__PURE__ */ Object.freeze({
  surface: "sheet",
  edge: undefined,
})

const ADAPTED_SURFACE_LITERALS: Readonly<
  Record<
    AdaptedSurfaceWithEdge,
    { readonly surface: AdaptedSurface; readonly edge: EdgeDirection }
  >
> = /* @__PURE__ */ Object.freeze({
  "drawer-bottom": /* @__PURE__ */ Object.freeze({
    surface: "drawer",
    edge: "bottom",
  }),
  "drawer-top": /* @__PURE__ */ Object.freeze({
    surface: "drawer",
    edge: "top",
  }),
  "drawer-left": /* @__PURE__ */ Object.freeze({
    surface: "drawer",
    edge: "left",
  }),
  "drawer-right": /* @__PURE__ */ Object.freeze({
    surface: "drawer",
    edge: "right",
  }),
  "sheet-bottom": /* @__PURE__ */ Object.freeze({
    surface: "sheet",
    edge: "bottom",
  }),
  "sheet-top": /* @__PURE__ */ Object.freeze({
    surface: "sheet",
    edge: "top",
  }),
  "sheet-left": /* @__PURE__ */ Object.freeze({
    surface: "sheet",
    edge: "left",
  }),
  "sheet-right": /* @__PURE__ */ Object.freeze({
    surface: "sheet",
    edge: "right",
  }),
})

function isAdaptedSurfaceWithEdge(
  value: string,
): value is AdaptedSurfaceWithEdge {
  return Object.hasOwn(ADAPTED_SURFACE_LITERALS, value)
}

function parseAdaptedSurfaceLiteral(
  raw: string,
): ParsedAdaptedSurface | undefined {
  if (raw === "drawer") {
    return BARE_DRAWER_ENTRY
  }
  if (raw === "sheet") {
    return BARE_SHEET_ENTRY
  }
  if (isAdaptedSurfaceWithEdge(raw)) {
    return ADAPTED_SURFACE_LITERALS[raw]
  }
  return undefined
}

const ADAPTED_SURFACE_VARIANTS: Readonly<
  Record<
    `drawer:${EdgeDirection}` | `sheet:${EdgeDirection}`,
    ResolvedSurfaceVariant<AdaptedSurface>
  >
> = /* @__PURE__ */ Object.freeze({
  "drawer:bottom": /* @__PURE__ */ Object.freeze({
    surface: "drawer",
    edge: "bottom",
    swipeDirection: "down",
  } as const),
  "drawer:top": /* @__PURE__ */ Object.freeze({
    surface: "drawer",
    edge: "top",
    swipeDirection: "up",
  } as const),
  "drawer:left": /* @__PURE__ */ Object.freeze({
    surface: "drawer",
    edge: "left",
    swipeDirection: "left",
  } as const),
  "drawer:right": /* @__PURE__ */ Object.freeze({
    surface: "drawer",
    edge: "right",
    swipeDirection: "right",
  } as const),
  "sheet:bottom": /* @__PURE__ */ Object.freeze({
    surface: "sheet",
    edge: "bottom",
  } as const),
  "sheet:top": /* @__PURE__ */ Object.freeze({
    surface: "sheet",
    edge: "top",
  } as const),
  "sheet:left": /* @__PURE__ */ Object.freeze({
    surface: "sheet",
    edge: "left",
  } as const),
  "sheet:right": /* @__PURE__ */ Object.freeze({
    surface: "sheet",
    edge: "right",
  } as const),
})

export function resolveAdaptedSurfaceVariant(
  spec: AdaptedSurfaceSpec,
  defaultEdge: ResponsiveConfig["defaultEdge"] = responsiveConfig.defaultEdge,
): ResolvedSurfaceVariant<AdaptedSurface> {
  if (typeof spec === "string") {
    const parsed = parseAdaptedSurfaceLiteral(spec)
    if (parsed !== undefined) {
      return parsed.surface === "drawer"
        ? ADAPTED_SURFACE_VARIANTS[
            `drawer:${parsed.edge ?? defaultEdge.drawer}`
          ]
        : ADAPTED_SURFACE_VARIANTS[`sheet:${parsed.edge ?? defaultEdge.sheet}`]
    }
    if (isDevEnvironment()) {
      if (spec.startsWith("drawer-") || spec.startsWith("sheet-")) {
        emitInvalidEdgeWarning("coarseSurface", undefined, spec)
      } else {
        const dedupeKey = `coarseSurface:${spec}`
        warnDevOnce(
          warnedUnknownSurfaces,
          dedupeKey,
          `[systheme] Unknown adapted Surface "${spec}" in \`coarseSurface\`. Expected "drawer", "sheet", or a hyphenated Edge Direction literal (e.g. "drawer-bottom", "sheet-left"). Falling back to "drawer".`,
          MAX_WARNED_UNKNOWN_BREAKPOINTS,
        )
      }
    }
  } else if (isDevEnvironment()) {
    const described = describeInvalidEntry(spec)
    const dedupeKey = `non-string:coarseSurface:${described}`
    warnDevOnce(
      warnedUnknownSurfaces,
      dedupeKey,
      `[systheme] Invalid adapted Surface value ${described} in \`coarseSurface\`. Expected "drawer", "sheet", or a hyphenated Edge Direction literal (e.g. "drawer-bottom", "sheet-left"). Falling back to "drawer".`,
      MAX_WARNED_UNKNOWN_BREAKPOINTS,
    )
  }
  return ADAPTED_SURFACE_VARIANTS[`drawer:${defaultEdge.drawer}`]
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

function normalizeEntryForCompilation(
  raw: unknown,
  tier: string,
  nativeSurface: string,
  field: "responsive" | "defaultResponsive",
): NormalizedEntry | undefined {
  if (raw === undefined) {
    return undefined
  }
  if (typeof raw !== "string") {
    if (isDevEnvironment()) {
      emitNonStringSurfaceWarning(tier, raw)
    }
    return undefined
  }
  if (field === "defaultResponsive" && raw === "native") {
    return { surface: nativeSurface, edge: undefined }
  }
  if (field === "responsive" && raw === nativeSurface) {
    return { surface: nativeSurface, edge: undefined }
  }
  const adapted = parseAdaptedSurfaceLiteral(raw)
  if (adapted !== undefined) {
    return adapted
  }
  if (isDevEnvironment()) {
    if (raw.startsWith("drawer-") || raw.startsWith("sheet-")) {
      emitInvalidEdgeWarning(field, tier, raw)
    } else {
      emitUnknownSurfaceWarning(field, tier, raw, nativeSurface)
    }
  }
  return undefined
}

type AnyResponsiveInput =
  string | Readonly<Partial<Record<string, string | undefined>>>

/**
 * Shallow-compares two `ResponsiveInput` / `DefaultResponsiveInput` values
 * (breakpoint shorthand string or per-tier map) ignoring `undefined` and
 * non-string entries while comparing string surface specs with strict `===`.
 */
export function areResponsiveInputsEqual(
  a: AnyResponsiveInput | undefined,
  b: AnyResponsiveInput | undefined,
): boolean {
  if (Object.is(a, b)) {
    return true
  }
  if (
    a == null ||
    b == null ||
    typeof a !== "object" ||
    typeof b !== "object"
  ) {
    return false
  }
  const recordA: Readonly<Record<string, unknown>> = a
  const recordB: Readonly<Record<string, unknown>> = b
  let definedCountA = 0
  for (const key of Object.keys(recordA)) {
    const entryA = recordA[key]
    if (typeof entryA !== "string") {
      continue
    }
    definedCountA += 1
    const entryB = Object.hasOwn(recordB, key) ? recordB[key] : undefined
    if (typeof entryB !== "string" || entryA !== entryB) {
      return false
    }
  }
  let definedCountB = 0
  for (const key of Object.keys(recordB)) {
    if (typeof recordB[key] === "string") {
      definedCountB += 1
    }
  }
  return definedCountA === definedCountB
}

/**
 * Clones and freezes a `ResponsiveInput` / `DefaultResponsiveInput` map,
 * preserving string entries verbatim (so stabilized inputs compare equal to raw
 * inputs and invalid string literals still reach downstream validation),
 * emitting deduplicated dev warnings for non-string entries before stripping
 * them, and returning `undefined`, `null`, primitives, and string shorthands as-is.
 */
export function cloneAndFreezeResponsiveInput<
  TInput extends AnyResponsiveInput | undefined,
>(value: TInput): Readonly<TInput> {
  if (value == null || typeof value !== "object") {
    return value as Readonly<TInput>
  }
  const result = Object.create(null) as Record<string, string>
  const record: Readonly<Record<string, unknown>> = value
  for (const tier of Object.keys(record)) {
    const entry = record[tier]
    if (entry === undefined) {
      continue
    }
    if (typeof entry !== "string") {
      if (isDevEnvironment()) {
        emitNonStringSurfaceWarning(tier, entry)
      }
      continue
    }
    result[tier] = entry
  }
  return Object.freeze(result) as Readonly<TInput>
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

export interface CompileResponsiveTableConfig<
  TBreakpoints extends Readonly<Record<string, string>> =
    typeof responsiveBreakpoints,
> {
  readonly breakpoints: TBreakpoints
  readonly defaultEdge: ResponsiveConfig["defaultEdge"]
  readonly defaultResponsive?:
    | DefaultResponsiveInput<"base" | Extract<keyof TBreakpoints, string>>
    | undefined
  readonly ssrBreakpoint?:
    "base" | Extract<keyof TBreakpoints, string> | undefined
  readonly ssrInputCapability?: InputCapability | undefined
}

export function compileResponsiveTable<
  S extends string,
  TBreakpoints extends Readonly<Record<string, string>> =
    typeof responsiveBreakpoints,
>(
  input: ResponsiveInput<S, "base" | Extract<keyof TBreakpoints, string>>,
  nativeSurface: S,
  config?: CompileResponsiveTableConfig<TBreakpoints>,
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
  config?: CompileResponsiveTableConfig<TBreakpoints>,
): CompiledResponsiveTable<S | "drawer" | "sheet", TBreakpoints>
export function compileResponsiveTable(
  input: ResponsiveInput<string, string> | undefined,
  nativeSurface: string,
  config: CompileResponsiveTableConfig<
    Readonly<Record<string, string>>
  > = responsiveConfig,
): AnyCompiledTable {
  const effectiveInput =
    input === undefined
      ? (config.defaultResponsive ?? responsiveConfig.defaultResponsive)
      : input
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
  } else if (typeof effectiveInput === "object" && effectiveInput !== null) {
    const surfaceField =
      input === undefined ? "defaultResponsive" : "responsive"
    const inputRecord: Readonly<Record<string, unknown>> = effectiveInput
    for (const tier of allTiers) {
      const rawEntry = Object.hasOwn(inputRecord, tier)
        ? inputRecord[tier]
        : undefined
      const normalized = normalizeEntryForCompilation(
        rawEntry,
        tier,
        nativeSurface,
        surfaceField,
      )
      if (normalized !== undefined) {
        normalizedByTier.set(tier, normalized)
      }
    }
  }

  let cacheKey = `${nativeSurface}|e=${config.defaultEdge.drawer},${config.defaultEdge.sheet}`
  for (const tier of allTiers) {
    const entry = normalizedByTier.get(tier)
    if (entry !== undefined) {
      const effectiveEdge =
        entry.surface === "drawer"
          ? (entry.edge ?? config.defaultEdge.drawer)
          : entry.surface === "sheet"
            ? (entry.edge ?? config.defaultEdge.sheet)
            : ""
      cacheKey += `|${tier}=${entry.surface}:${effectiveEdge}`
    }
  }

  const cached = compiledTableCache.get(config.breakpoints, cacheKey)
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

  compiledTableCache.set(config.breakpoints, cacheKey, compiled)
  return compiled
}

export interface TransitionQuery {
  readonly tier: string
  readonly query: string
}

const EMPTY_TRANSITION_QUERIES: readonly TransitionQuery[] = Object.freeze([])

const ssrTransitionQueriesCache = /* @__PURE__ */ createBreakpointConfigCache<
  readonly TransitionQuery[],
  Readonly<Record<string, string>>
>()

interface RootBreakpointCacheEntry {
  readonly getComputedStyleFn: typeof window.getComputedStyle
  readonly inlineBreakpointsKey: string
  readonly rootClassName: string
  readonly styleSheetCount: number
  readonly rootStyle: CSSStyleDeclaration
  readonly values: Map<string, string>
  readonly transitionQueriesCache: BreakpointConfigCache<
    readonly TransitionQuery[],
    Readonly<Record<string, string>>
  >
}

let rootBreakpointCache: WeakMap<Element, RootBreakpointCacheEntry> | null =
  null

function extractInlineBreakpointSignatureFromCssText(cssText: string): string {
  if (!cssText.includes("--breakpoint-")) {
    return ""
  }
  const declarations: string[] = []
  for (const part of cssText.split(";")) {
    const colonIndex = part.indexOf(":")
    if (colonIndex === -1) {
      continue
    }
    const prop = part.slice(0, colonIndex).trim()
    if (!prop.startsWith("--breakpoint-")) {
      continue
    }
    const value = part.slice(colonIndex + 1).trim()
    declarations.push(`${prop}:${value}`)
  }
  if (declarations.length <= 1) {
    return declarations[0] ?? ""
  }
  declarations.sort()
  return declarations.join(";")
}

function getInlineBreakpointSignature(
  style: CSSStyleDeclaration | undefined,
  breakpoints: Readonly<Record<string, string>>,
): string {
  if (style == null) {
    return ""
  }
  if (
    typeof style.length === "number" &&
    typeof style.getPropertyValue === "function"
  ) {
    const declarations: string[] = []
    for (let i = 0; i < style.length; i += 1) {
      const prop = style[i]
      if (typeof prop === "string" && prop.startsWith("--breakpoint-")) {
        declarations.push(`${prop}:${style.getPropertyValue(prop).trim()}`)
      }
    }
    if (declarations.length <= 1) {
      return declarations[0] ?? ""
    }
    declarations.sort()
    return declarations.join(";")
  }
  if (typeof style.cssText === "string") {
    return extractInlineBreakpointSignatureFromCssText(style.cssText)
  }
  if (typeof style.getPropertyValue === "function") {
    const declarations: string[] = []
    for (const tier of Object.keys(breakpoints)) {
      const prop = `--breakpoint-${tier}`
      const value = style.getPropertyValue(prop).trim()
      if (value.length > 0) {
        declarations.push(`${prop}:${value}`)
      }
    }
    if (declarations.length <= 1) {
      return declarations[0] ?? ""
    }
    declarations.sort()
    return declarations.join(";")
  }
  return ""
}

function getRootBreakpointCacheEntry(
  breakpoints: Readonly<Record<string, string>>,
): RootBreakpointCacheEntry | null {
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
  const inlineBreakpointsKey = getInlineBreakpointSignature(
    rootEl.style,
    breakpoints,
  )
  const rootClassName =
    typeof rootEl.className === "string" ? rootEl.className : ""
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
    existing.inlineBreakpointsKey === inlineBreakpointsKey &&
    existing.rootClassName === rootClassName &&
    existing.styleSheetCount === styleSheetCount
  ) {
    return existing
  }

  const next: RootBreakpointCacheEntry = {
    getComputedStyleFn: window.getComputedStyle,
    inlineBreakpointsKey,
    rootClassName,
    styleSheetCount,
    rootStyle: window.getComputedStyle(rootEl),
    values: new Map(),
    transitionQueriesCache: createBreakpointConfigCache(),
  }
  rootBreakpointCache.set(rootEl, next)
  return next
}

function resolveBreakpointValue(
  tier: string,
  fallbackValue: string,
  cacheEntry: RootBreakpointCacheEntry | null,
): string {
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

  const cacheEntry = getRootBreakpointCacheEntry(breakpoints)
  const queryCache =
    cacheEntry !== null
      ? cacheEntry.transitionQueriesCache
      : ssrTransitionQueriesCache
  const transitionsKey = transitions.join("\0")
  const cached = queryCache.get(breakpoints, transitionsKey)
  if (cached !== undefined) {
    return cached
  }

  const queries = Object.freeze(
    transitions.map((tier) => {
      const fallbackValue =
        (Object.hasOwn(breakpoints, tier) ? breakpoints[tier] : undefined) ??
        "0px"
      const minWidth = resolveBreakpointValue(tier, fallbackValue, cacheEntry)
      return Object.freeze({
        tier,
        query: `(min-width: ${minWidth})`,
      })
    }),
  )

  queryCache.set(breakpoints, transitionsKey, queries)
  return queries
}
