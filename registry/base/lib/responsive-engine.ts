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

export interface CompiledResponsiveTable<
  S extends string,
  TBreakpoints extends Readonly<Record<string, string>> =
    typeof responsiveBreakpoints,
> {
  readonly table: Readonly<
    Record<
      "base" | Extract<keyof TBreakpoints, string>,
      ResolvedSurfaceVariant<S>
    >
  >
  readonly transitions: readonly Extract<keyof TBreakpoints, string>[]
}

const EDGE_TO_SWIPE_DIRECTION: Readonly<
  Record<EdgeDirection, DrawerSwipeDirection>
> = {
  bottom: "down",
  top: "up",
  left: "left",
  right: "right",
}

const MAX_CACHE_ENTRIES_PER_CONFIG = 512

type AnyCompiledTable = CompiledResponsiveTable<
  string,
  Readonly<Record<string, string>>
>

const compiledTableCache = new WeakMap<
  ResponsiveConfig<Readonly<Record<string, string>>>,
  Map<string, AnyCompiledTable>
>()

export type SurfaceKind = "native" | "drawer" | "sheet"

export function isEdgeDirection(value: unknown): value is EdgeDirection {
  return (
    value === "bottom" ||
    value === "top" ||
    value === "left" ||
    value === "right"
  )
}

/**
 * Normalizes any resolved Surface name (including concrete Native Surface
 * literals such as `"popover"`, `"dialog"`, `"combobox"`, `"select"`, or
 * `"bar"`) into the canonical 3-way surface kind (`"native" | "drawer" | "sheet"`).
 */
export function normalizeSurfaceKind(surface: string): SurfaceKind {
  if (surface === "drawer") {
    return "drawer"
  }
  if (surface === "sheet") {
    return "sheet"
  }
  return "native"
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

/**
 * Resolves an adapted `"drawer" | "sheet"` `SurfaceEntry` to a referentially
 * stable frozen `ResolvedSurfaceVariant` using `defaultEdge` when no explicit
 * edge is provided.
 */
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

export function toSheetSide(edge: EdgeDirection): EdgeDirection {
  return edge
}

interface NormalizedEntry {
  readonly surface: string
  readonly edge: EdgeDirection | undefined
}

function normalizeRawEntry(
  raw: unknown,
  nativeSurface: string,
): NormalizedEntry | undefined {
  if (raw === undefined) {
    return undefined
  }
  if (typeof raw === "string") {
    return {
      surface: raw === "native" ? nativeSurface : raw,
      edge: undefined,
    }
  }
  if (typeof raw === "object" && raw !== null && "surface" in raw) {
    const surfaceValue = raw.surface
    const edgeValue = "edge" in raw ? raw.edge : undefined
    if (typeof surfaceValue === "string") {
      return {
        surface: surfaceValue === "native" ? nativeSurface : surfaceValue,
        edge: isEdgeDirection(edgeValue) ? edgeValue : undefined,
      }
    }
  }
  return undefined
}

function createVariantKey(
  surface: string,
  edge: EdgeDirection | undefined,
): string {
  return edge === undefined ? surface : `${surface}:${edge}`
}

function createFrozenVariant(
  surface: string,
  explicitEdge: EdgeDirection | undefined,
  defaultEdge: ResponsiveConfig["defaultEdge"],
): { readonly key: string; readonly variant: ResolvedSurfaceVariant<string> } {
  if (surface === "drawer") {
    const edge = explicitEdge ?? defaultEdge.drawer
    return {
      key: createVariantKey("drawer", edge),
      variant: Object.freeze({
        surface: "drawer",
        edge,
        swipeDirection: toDrawerSwipeDirection(edge),
      }),
    }
  }
  if (surface === "sheet") {
    const edge = explicitEdge ?? defaultEdge.sheet
    return {
      key: createVariantKey("sheet", edge),
      variant: Object.freeze({
        surface: "sheet",
        edge,
      }),
    }
  }
  return {
    key: createVariantKey(surface, undefined),
    variant: Object.freeze({
      surface,
    }),
  }
}

function getOrCreateConfigCache(
  config: ResponsiveConfig<Readonly<Record<string, string>>>,
): Map<string, AnyCompiledTable> {
  let cache = compiledTableCache.get(config)
  if (!cache) {
    cache = new Map()
    compiledTableCache.set(config, cache)
  }
  return cache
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
  const namedTiers = Object.keys(config.breakpoints)
  const allTiers = ["base", ...namedTiers]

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

  const configCache = getOrCreateConfigCache(config)
  const cached = configCache.get(cacheKey)
  if (cached !== undefined) {
    return cached
  }

  const variantPool = new Map<string, ResolvedSurfaceVariant<string>>()
  const getPooledVariant = (
    surface: string,
    explicitEdge: EdgeDirection | undefined,
  ): ResolvedSurfaceVariant<string> => {
    const { key, variant } = createFrozenVariant(
      surface,
      explicitEdge,
      config.defaultEdge,
    )
    const existing = variantPool.get(key)
    if (existing !== undefined) {
      return existing
    }
    variantPool.set(key, variant)
    return variant
  }

  let current = getPooledVariant("drawer", config.defaultEdge.drawer)
  const table: Record<string, ResolvedSurfaceVariant<string>> = {}
  const transitions: string[] = []

  for (const tier of allTiers) {
    const entry = normalizedByTier.get(tier)
    const next =
      entry !== undefined
        ? getPooledVariant(entry.surface, entry.edge)
        : current

    if (tier !== "base" && next !== current) {
      transitions.push(tier)
    }

    table[tier] = next
    current = next
  }

  const compiled: AnyCompiledTable = Object.freeze({
    table: Object.freeze(table),
    transitions: Object.freeze(transitions),
  })

  if (configCache.size >= MAX_CACHE_ENTRIES_PER_CONFIG) {
    const oldestKey = configCache.keys().next().value
    if (oldestKey !== undefined) {
      configCache.delete(oldestKey)
    }
  }
  configCache.set(cacheKey, compiled)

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

/**
 * Resolves a Breakpoint tier's CSS length from `:root` `--breakpoint-<tier>`
 * custom properties (cached per `:root` inline style and stylesheet set on the
 * client, zero mutable state on the server) with fallback to `fallbackValue`.
 */
export function resolveBreakpointValue(
  tier: string,
  fallbackValue: string,
  rootStyle?: CSSStyleDeclaration | null,
): string {
  if (rootStyle !== undefined) {
    if (rootStyle !== null) {
      const cssValue = rootStyle.getPropertyValue(`--breakpoint-${tier}`).trim()
      if (cssValue.length > 0) {
        return cssValue
      }
    }
    return fallbackValue
  }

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

/**
 * Builds `(min-width: <length>)` transition media queries for a compiled
 * Breakpoint transition list using cached `:root` `--breakpoint-*` lookups.
 */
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
