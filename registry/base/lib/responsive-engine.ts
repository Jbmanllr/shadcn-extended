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
    const surfaceValue = (raw as { readonly surface: unknown }).surface
    const edgeValue = (raw as { readonly edge?: unknown }).edge
    if (typeof surfaceValue === "string") {
      return {
        surface: surfaceValue === "native" ? nativeSurface : surfaceValue,
        edge:
          edgeValue === "bottom" ||
          edgeValue === "top" ||
          edgeValue === "left" ||
          edgeValue === "right"
            ? edgeValue
            : undefined,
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
  input:
    | ResponsiveInput<S, "base" | Extract<keyof TBreakpoints, string>>
    | undefined,
  nativeSurface: S,
  config?: ResponsiveConfig<TBreakpoints>,
): CompiledResponsiveTable<S | "drawer", TBreakpoints>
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
    const rawMap = effectiveInput as Readonly<Record<string, unknown>>
    for (const tier of allTiers) {
      const normalized = normalizeRawEntry(rawMap[tier], nativeSurface)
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
