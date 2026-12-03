import {
  responsiveBreakpoints,
  responsiveConfig,
  type Breakpoint,
  type ResponsiveConfig,
} from "@/lib/responsive-config"
import {
  compileBreakpointCascade,
  createBreakpointConfigCache,
  isDevEnvironment,
  warnUnknownResponsiveConfig,
  type CompiledBreakpointTable,
} from "@/lib/responsive-engine"

export type HeaderPreset =
  "solid" | "glass" | "morph-pill" | "floating-pill" | "minimal"

export type HeaderBehavior = "static" | "sticky" | "retractable"
export type HeaderFlow = "inline" | "overlay"
export type HeaderChrome = "full" | "contained" | "pill"
export type HeaderFill = "transparent" | "solid" | "glass"
export type HeaderBorder = "none" | "hairline"
export type HeaderShadow = "none" | "sm" | "md"
export type HeaderTopOffset = "none" | "sm" | "md"
export type HeaderDensity = "xs" | "sm" | "md" | "lg"

/**
 * Breakpoint-only input: accepts a flat value or a mobile-first Breakpoint map.
 * Used for `preset`, `behavior`, and `flow` so scroll-triggered position/flow
 * switches are unrepresentable at compile time.
 */
export type HeaderBreakpointValue<
  TValue,
  TBreakpoint extends string = Breakpoint,
> = TValue | Partial<Record<TBreakpoint, TValue>>

/**
 * Scroll-state and Scroll Landmark value map for visual axes (`chrome`, `fill`,
 * `border`, `shadow`, `topOffset`, `density`).
 */
export interface HeaderScrollAxisMap<
  TValue,
  TLandmarks extends string = string,
> {
  readonly atTop?: TValue | undefined
  readonly scrolled?: TValue | undefined
  readonly landmarks?: Readonly<Partial<Record<TLandmarks, TValue>>> | undefined
}

/**
 * Breakpoint x Scroll x Landmarks input for visual header axes.
 */
export type HeaderVisualAxisValue<
  TValue,
  TBreakpoint extends string = Breakpoint,
  TLandmarks extends string = string,
> =
  | TValue
  | HeaderScrollAxisMap<TValue, TLandmarks>
  | Partial<
      Record<TBreakpoint, TValue | HeaderScrollAxisMap<TValue, TLandmarks>>
    >

export interface HeaderAxisConfigInput<
  TBreakpoint extends string = Breakpoint,
  TLandmarks extends string = string,
> {
  readonly preset?: HeaderBreakpointValue<HeaderPreset, TBreakpoint> | undefined
  readonly behavior?:
    HeaderBreakpointValue<HeaderBehavior, TBreakpoint> | undefined
  readonly flow?: HeaderBreakpointValue<HeaderFlow, TBreakpoint> | undefined
  readonly chrome?:
    HeaderVisualAxisValue<HeaderChrome, TBreakpoint, TLandmarks> | undefined
  readonly fill?:
    HeaderVisualAxisValue<HeaderFill, TBreakpoint, TLandmarks> | undefined
  readonly border?:
    HeaderVisualAxisValue<HeaderBorder, TBreakpoint, TLandmarks> | undefined
  readonly shadow?:
    HeaderVisualAxisValue<HeaderShadow, TBreakpoint, TLandmarks> | undefined
  readonly topOffset?:
    HeaderVisualAxisValue<HeaderTopOffset, TBreakpoint, TLandmarks> | undefined
  readonly density?:
    HeaderVisualAxisValue<HeaderDensity, TBreakpoint, TLandmarks> | undefined
}

export interface ResolvedHeaderVisualAxes {
  readonly chrome: HeaderChrome
  readonly fill: HeaderFill
  readonly border: HeaderBorder
  readonly shadow: HeaderShadow
  readonly topOffset: HeaderTopOffset
  readonly density: HeaderDensity | undefined
}

export interface HeaderPresetDefinition {
  readonly behavior: HeaderBehavior
  readonly flow: HeaderFlow
  readonly atTop: ResolvedHeaderVisualAxes
  readonly scrolled: ResolvedHeaderVisualAxes
}

interface NormalizedScrollAxis<TValue> {
  readonly atTop: TValue | undefined
  readonly scrolled: TValue | undefined
  readonly landmarks: Readonly<Record<string, TValue>> | null
}

interface ExplicitVisualFlags {
  readonly shadow: boolean
  readonly topOffset: boolean
}

export interface CompiledHeaderLandmarkAxes {
  readonly chrome: Readonly<Record<string, HeaderChrome>> | null
  readonly fill: Readonly<Record<string, HeaderFill>> | null
  readonly border: Readonly<Record<string, HeaderBorder>> | null
  readonly shadow: Readonly<Record<string, HeaderShadow>> | null
  readonly topOffset: Readonly<Record<string, HeaderTopOffset>> | null
  readonly density: Readonly<Record<string, HeaderDensity>> | null
}

export interface CompiledHeaderTier {
  readonly preset: HeaderPreset
  readonly behavior: HeaderBehavior
  readonly flow: HeaderFlow
  readonly atTop: ResolvedHeaderVisualAxes
  readonly scrolled: ResolvedHeaderVisualAxes
  readonly trackHeightDensity: HeaderDensity | undefined
  readonly maxScrollTopOffset: HeaderTopOffset
  readonly tierUsesGlass: boolean
  readonly hasLandmarks: boolean
  readonly landmarkAxes: CompiledHeaderLandmarkAxes | null
  readonly atTopExplicit: ExplicitVisualFlags
  readonly scrolledExplicit: ExplicitVisualFlags
}

export type CompiledHeaderTable<
  TBreakpoints extends Readonly<Record<string, string>> =
    typeof responsiveBreakpoints,
> = CompiledBreakpointTable<CompiledHeaderTier, TBreakpoints>

export interface HeaderScrollPaddingOptions {
  readonly behavior: HeaderBehavior
  readonly trackHeightDensity: HeaderDensity | undefined
  readonly maxScrollTopOffset: HeaderTopOffset
  readonly safeAreaTop: boolean
}

export const HEADER_PRESET_DEFINITIONS: Readonly<
  Record<HeaderPreset, HeaderPresetDefinition>
> = Object.freeze({
  solid: Object.freeze({
    behavior: "sticky",
    flow: "inline",
    atTop: Object.freeze({
      chrome: "full",
      fill: "solid",
      border: "hairline",
      shadow: "none",
      topOffset: "none",
      density: undefined,
    }),
    scrolled: Object.freeze({
      chrome: "full",
      fill: "solid",
      border: "hairline",
      shadow: "sm",
      topOffset: "none",
      density: undefined,
    }),
  }),
  glass: Object.freeze({
    behavior: "sticky",
    flow: "inline",
    atTop: Object.freeze({
      chrome: "full",
      fill: "glass",
      border: "hairline",
      shadow: "none",
      topOffset: "none",
      density: undefined,
    }),
    scrolled: Object.freeze({
      chrome: "full",
      fill: "glass",
      border: "hairline",
      shadow: "sm",
      topOffset: "none",
      density: undefined,
    }),
  }),
  "morph-pill": Object.freeze({
    behavior: "sticky",
    flow: "overlay",
    atTop: Object.freeze({
      chrome: "full",
      fill: "transparent",
      border: "none",
      shadow: "none",
      topOffset: "none",
      density: undefined,
    }),
    scrolled: Object.freeze({
      chrome: "pill",
      fill: "glass",
      border: "hairline",
      shadow: "md",
      topOffset: "md",
      density: undefined,
    }),
  }),
  "floating-pill": Object.freeze({
    behavior: "sticky",
    flow: "overlay",
    atTop: Object.freeze({
      chrome: "pill",
      fill: "glass",
      border: "hairline",
      shadow: "sm",
      topOffset: "md",
      density: undefined,
    }),
    scrolled: Object.freeze({
      chrome: "pill",
      fill: "glass",
      border: "hairline",
      shadow: "md",
      topOffset: "md",
      density: undefined,
    }),
  }),
  minimal: Object.freeze({
    behavior: "retractable",
    flow: "inline",
    atTop: Object.freeze({
      chrome: "full",
      fill: "transparent",
      border: "none",
      shadow: "none",
      topOffset: "none",
      density: undefined,
    }),
    scrolled: Object.freeze({
      chrome: "full",
      fill: "solid",
      border: "hairline",
      shadow: "none",
      topOffset: "none",
      density: undefined,
    }),
  }),
})

const TOP_OFFSET_RANK: Readonly<Record<HeaderTopOffset, number>> =
  Object.freeze({
    none: 0,
    sm: 1,
    md: 2,
  })

const TRACK_HEIGHT_MULTIPLIER: Readonly<Record<HeaderDensity, number>> =
  Object.freeze({
    xs: 11,
    sm: 12,
    md: 14,
    lg: 16,
  })

const TOP_OFFSET_MULTIPLIER: Readonly<Record<HeaderTopOffset, number>> =
  Object.freeze({
    none: 0,
    sm: 2,
    md: 3,
  })

const MAX_WARNED_ENTRIES = 256
const warnedInvalidTopOffsets = new Set<string>()
const warnedUnknownHeaderBreakpoints = new Set<string>()

function warnOnce(cache: Set<string>, key: string, message: string): void {
  if (!isDevEnvironment() || cache.has(key)) {
    return
  }
  if (cache.size >= MAX_WARNED_ENTRIES) {
    const oldest = cache.keys().next().value
    if (oldest !== undefined) {
      cache.delete(oldest)
    }
  }
  cache.add(key)
  console.warn(message)
}

function warnClampedFullChromeTopOffset(topOffset: HeaderTopOffset): void {
  warnOnce(
    warnedInvalidTopOffsets,
    `full:${topOffset}`,
    `[shadcn-extended] ResponsiveHeader clamped \`topOffset="${topOffset}"\` to \`"none"\` because \`chrome="full"\` spans edge-to-edge without a top gap.`,
  )
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isScrollAxisMap(
  value: unknown,
): value is HeaderScrollAxisMap<unknown> {
  if (!isPlainRecord(value)) {
    return false
  }
  return "atTop" in value || "scrolled" in value || "landmarks" in value
}

function isKnownTier(
  tier: string,
  breakpoints: Readonly<Record<string, string>>,
): boolean {
  return tier === "base" || Object.hasOwn(breakpoints, tier)
}

function warnUnknownAxisBreakpoints(
  field: string,
  record: Record<string, unknown>,
  breakpoints: Readonly<Record<string, string>>,
  allTiers: readonly string[],
): void {
  if (!isDevEnvironment()) {
    return
  }
  for (const key of Object.keys(record)) {
    if (record[key] !== undefined && !isKnownTier(key, breakpoints)) {
      const available = allTiers.map((tier) => `"${tier}"`).join(", ")
      warnOnce(
        warnedUnknownHeaderBreakpoints,
        `${field}:${key}:${allTiers.join(",")}`,
        `[shadcn-extended] Unknown Breakpoint "${key}" in ResponsiveHeader \`${field}\`. Known Breakpoints: ${available}.`,
      )
    }
  }
}

function resolveBreakpointScalar<TValue extends string>(
  input: HeaderBreakpointValue<TValue, string> | undefined,
  field: string,
  allTiers: readonly string[],
  breakpoints: Readonly<Record<string, string>>,
): ReadonlyMap<string, TValue> {
  const result = new Map<string, TValue>()
  if (input === undefined) {
    return result
  }
  if (typeof input === "string") {
    for (const tier of allTiers) {
      result.set(tier, input)
    }
    return result
  }
  if (!isPlainRecord(input)) {
    return result
  }
  warnUnknownAxisBreakpoints(field, input, breakpoints, allTiers)
  let current: TValue | undefined
  for (const tier of allTiers) {
    const raw = input[tier]
    if (typeof raw === "string") {
      current = raw as TValue
    }
    if (current !== undefined) {
      result.set(tier, current)
    }
  }
  return result
}

function normalizeScrollAxisEntry<TValue extends string>(
  raw: unknown,
): NormalizedScrollAxis<TValue> | undefined {
  if (raw === undefined) {
    return undefined
  }
  if (typeof raw === "string") {
    return {
      atTop: raw as TValue,
      scrolled: raw as TValue,
      landmarks: null,
    }
  }
  if (!isPlainRecord(raw)) {
    return undefined
  }
  const atTop =
    typeof raw.atTop === "string" ? (raw.atTop as TValue) : undefined
  const scrolled =
    typeof raw.scrolled === "string" ? (raw.scrolled as TValue) : undefined
  let landmarks: Record<string, TValue> | null = null
  if (isPlainRecord(raw.landmarks)) {
    for (const [name, value] of Object.entries(raw.landmarks)) {
      if (typeof value === "string") {
        if (landmarks === null) {
          landmarks = {}
        }
        landmarks[name] = value as TValue
      }
    }
  }
  if (atTop === undefined && scrolled === undefined && landmarks === null) {
    return undefined
  }
  return {
    atTop,
    scrolled,
    landmarks: landmarks !== null ? Object.freeze(landmarks) : null,
  }
}

function resolveBreakpointVisualAxis<TValue extends string>(
  input: HeaderVisualAxisValue<TValue, string, string> | undefined,
  field: string,
  allTiers: readonly string[],
  breakpoints: Readonly<Record<string, string>>,
): ReadonlyMap<string, NormalizedScrollAxis<TValue>> {
  const result = new Map<string, NormalizedScrollAxis<TValue>>()
  if (input === undefined) {
    return result
  }
  if (typeof input === "string" || isScrollAxisMap(input)) {
    const normalized = normalizeScrollAxisEntry<TValue>(input)
    if (normalized !== undefined) {
      for (const tier of allTiers) {
        result.set(tier, normalized)
      }
    }
    return result
  }
  if (!isPlainRecord(input)) {
    return result
  }
  warnUnknownAxisBreakpoints(field, input, breakpoints, allTiers)
  let current: NormalizedScrollAxis<TValue> | undefined
  for (const tier of allTiers) {
    const normalized = normalizeScrollAxisEntry<TValue>(input[tier])
    if (normalized !== undefined) {
      current = normalized
    }
    if (current !== undefined) {
      result.set(tier, current)
    }
  }
  return result
}

function normalizeVisualState(params: {
  readonly chrome: HeaderChrome
  readonly fill: HeaderFill
  readonly border: HeaderBorder
  readonly shadow: HeaderShadow
  readonly topOffset: HeaderTopOffset | undefined
  readonly density: HeaderDensity | undefined
  readonly hasExplicitShadow: boolean
  readonly hasExplicitTopOffset: boolean
}): ResolvedHeaderVisualAxes {
  const {
    chrome,
    fill,
    border,
    density,
    hasExplicitShadow,
    hasExplicitTopOffset,
  } = params

  // Anti-impossible-state guard 1: topOffset normalization & chrome="full" clamp.
  let topOffset: HeaderTopOffset
  if (hasExplicitTopOffset && params.topOffset !== undefined) {
    if (chrome === "full" && params.topOffset !== "none") {
      warnClampedFullChromeTopOffset(params.topOffset)
      topOffset = "none"
    } else {
      topOffset = params.topOffset
    }
  } else {
    topOffset = chrome === "pill" ? "md" : "none"
  }

  // Anti-impossible-state guard 2: cancel preset-inherited shadow on transparent fill.
  const shadow: HeaderShadow =
    fill === "transparent" && !hasExplicitShadow ? "none" : params.shadow

  return Object.freeze({
    chrome,
    fill,
    border,
    shadow,
    topOffset,
    density,
  })
}

function maxTopOffset(a: HeaderTopOffset, b: HeaderTopOffset): HeaderTopOffset {
  return TOP_OFFSET_RANK[b] > TOP_OFFSET_RANK[a] ? b : a
}

function serializeLandmarkMap(
  map: Readonly<Record<string, string>> | null,
): string {
  if (map === null) {
    return ""
  }
  const keys = Object.keys(map).sort()
  return keys.map((key) => `${key}:${map[key]}`).join(",")
}

function serializeVisualAxes(axes: ResolvedHeaderVisualAxes): string {
  return `${axes.chrome}/${axes.fill}/${axes.border}/${axes.shadow}/${axes.topOffset}/${axes.density ?? ""}`
}

function serializeCompiledTier(tier: CompiledHeaderTier): string {
  const landmarkPart =
    tier.landmarkAxes === null
      ? ""
      : [
          serializeLandmarkMap(tier.landmarkAxes.chrome),
          serializeLandmarkMap(tier.landmarkAxes.fill),
          serializeLandmarkMap(tier.landmarkAxes.border),
          serializeLandmarkMap(tier.landmarkAxes.shadow),
          serializeLandmarkMap(tier.landmarkAxes.topOffset),
          serializeLandmarkMap(tier.landmarkAxes.density),
        ].join(";")

  return [
    tier.preset,
    tier.behavior,
    tier.flow,
    serializeVisualAxes(tier.atTop),
    serializeVisualAxes(tier.scrolled),
    tier.tierUsesGlass ? "1" : "0",
    tier.maxScrollTopOffset,
    tier.atTopExplicit.shadow ? "1" : "0",
    tier.atTopExplicit.topOffset ? "1" : "0",
    tier.scrolledExplicit.shadow ? "1" : "0",
    tier.scrolledExplicit.topOffset ? "1" : "0",
    landmarkPart,
  ].join("|")
}

function serializeNormalizedAxis<TValue extends string>(
  axis: NormalizedScrollAxis<TValue> | undefined,
): string {
  if (axis === undefined) {
    return ""
  }
  return `${axis.atTop ?? ""}/${axis.scrolled ?? ""}/${serializeLandmarkMap(axis.landmarks)}`
}

type AnyCompiledHeaderTable = CompiledHeaderTable<
  Readonly<Record<string, string>>
>

const compiledHeaderTableCache =
  createBreakpointConfigCache<AnyCompiledHeaderTable>()

function buildCompiledTier(params: {
  readonly preset: HeaderPreset
  readonly behaviorOverride: HeaderBehavior | undefined
  readonly flowOverride: HeaderFlow | undefined
  readonly chromeOverride: NormalizedScrollAxis<HeaderChrome> | undefined
  readonly fillOverride: NormalizedScrollAxis<HeaderFill> | undefined
  readonly borderOverride: NormalizedScrollAxis<HeaderBorder> | undefined
  readonly shadowOverride: NormalizedScrollAxis<HeaderShadow> | undefined
  readonly topOffsetOverride: NormalizedScrollAxis<HeaderTopOffset> | undefined
  readonly densityOverride: NormalizedScrollAxis<HeaderDensity> | undefined
}): CompiledHeaderTier {
  const baseDef = HEADER_PRESET_DEFINITIONS[params.preset]
  const behavior = params.behaviorOverride ?? baseDef.behavior
  const flow = params.flowOverride ?? baseDef.flow

  const atTopExplicit: ExplicitVisualFlags = Object.freeze({
    shadow: params.shadowOverride?.atTop !== undefined,
    topOffset: params.topOffsetOverride?.atTop !== undefined,
  })
  const scrolledExplicit: ExplicitVisualFlags = Object.freeze({
    shadow: params.shadowOverride?.scrolled !== undefined,
    topOffset: params.topOffsetOverride?.scrolled !== undefined,
  })

  const atTop = normalizeVisualState({
    chrome: params.chromeOverride?.atTop ?? baseDef.atTop.chrome,
    fill: params.fillOverride?.atTop ?? baseDef.atTop.fill,
    border: params.borderOverride?.atTop ?? baseDef.atTop.border,
    shadow: params.shadowOverride?.atTop ?? baseDef.atTop.shadow,
    topOffset: params.topOffsetOverride?.atTop,
    density: params.densityOverride?.atTop ?? baseDef.atTop.density,
    hasExplicitShadow: atTopExplicit.shadow,
    hasExplicitTopOffset: atTopExplicit.topOffset,
  })

  const scrolled = normalizeVisualState({
    chrome: params.chromeOverride?.scrolled ?? baseDef.scrolled.chrome,
    fill: params.fillOverride?.scrolled ?? baseDef.scrolled.fill,
    border: params.borderOverride?.scrolled ?? baseDef.scrolled.border,
    shadow: params.shadowOverride?.scrolled ?? baseDef.scrolled.shadow,
    topOffset: params.topOffsetOverride?.scrolled,
    density: params.densityOverride?.scrolled ?? baseDef.scrolled.density,
    hasExplicitShadow: scrolledExplicit.shadow,
    hasExplicitTopOffset: scrolledExplicit.topOffset,
  })

  const landmarkChrome = params.chromeOverride?.landmarks ?? null
  const landmarkFill = params.fillOverride?.landmarks ?? null
  const landmarkBorder = params.borderOverride?.landmarks ?? null
  const landmarkShadow = params.shadowOverride?.landmarks ?? null
  const landmarkTopOffset = params.topOffsetOverride?.landmarks ?? null
  const landmarkDensity = params.densityOverride?.landmarks ?? null

  const hasLandmarks =
    landmarkChrome !== null ||
    landmarkFill !== null ||
    landmarkBorder !== null ||
    landmarkShadow !== null ||
    landmarkTopOffset !== null ||
    landmarkDensity !== null

  const landmarkAxes: CompiledHeaderLandmarkAxes | null = hasLandmarks
    ? Object.freeze({
        chrome: landmarkChrome,
        fill: landmarkFill,
        border: landmarkBorder,
        shadow: landmarkShadow,
        topOffset: landmarkTopOffset,
        density: landmarkDensity,
      })
    : null

  let tierUsesGlass = atTop.fill === "glass" || scrolled.fill === "glass"
  if (!tierUsesGlass && landmarkFill !== null) {
    for (const value of Object.values(landmarkFill)) {
      if (value === "glass") {
        tierUsesGlass = true
        break
      }
    }
  }

  let maxScrollOffset = maxTopOffset(atTop.topOffset, scrolled.topOffset)
  if (landmarkChrome !== null) {
    for (const chromeVal of Object.values(landmarkChrome)) {
      if (chromeVal === "pill") {
        maxScrollOffset = maxTopOffset(maxScrollOffset, "md")
      }
    }
  }
  if (landmarkTopOffset !== null) {
    for (const offsetVal of Object.values(landmarkTopOffset)) {
      maxScrollOffset = maxTopOffset(maxScrollOffset, offsetVal)
    }
  }

  return Object.freeze({
    preset: params.preset,
    behavior,
    flow,
    atTop,
    scrolled,
    trackHeightDensity: atTop.density,
    maxScrollTopOffset: maxScrollOffset,
    tierUsesGlass,
    hasLandmarks,
    landmarkAxes,
    atTopExplicit,
    scrolledExplicit,
  })
}

/**
 * Compiles all Breakpoint x Scroll x Landmarks header axis inputs into a single
 * frozen Breakpoint cascade table reusing `compileBreakpointCascade` and
 * `createBreakpointConfigCache` verbatim.
 *
 * When no Breakpoint map is passed (or all tiers resolve identically),
 * `compiled.transitions` is empty (`[]`), guaranteeing zero `matchMedia`
 * listeners when consumed via `useCompiledBreakpointValue`.
 */
export function compileResponsiveHeaderTable<
  TBreakpoints extends Readonly<Record<string, string>> =
    typeof responsiveBreakpoints,
  TLandmarks extends string = string,
>(
  input: HeaderAxisConfigInput<
    "base" | Extract<keyof TBreakpoints, string>,
    TLandmarks
  >,
  config?: ResponsiveConfig<TBreakpoints>,
): CompiledHeaderTable<TBreakpoints>
export function compileResponsiveHeaderTable(
  input: HeaderAxisConfigInput<string, string>,
  config: ResponsiveConfig<Readonly<Record<string, string>>> = responsiveConfig,
): AnyCompiledHeaderTable {
  const genericConfig = config
  const allTiers = ["base", ...Object.keys(genericConfig.breakpoints)]

  if (isDevEnvironment()) {
    warnUnknownResponsiveConfig(genericConfig)
  }

  const presetByTier = resolveBreakpointScalar<HeaderPreset>(
    input.preset as HeaderBreakpointValue<HeaderPreset, string> | undefined,
    "preset",
    allTiers,
    genericConfig.breakpoints,
  )
  const behaviorByTier = resolveBreakpointScalar<HeaderBehavior>(
    input.behavior as HeaderBreakpointValue<HeaderBehavior, string> | undefined,
    "behavior",
    allTiers,
    genericConfig.breakpoints,
  )
  const flowByTier = resolveBreakpointScalar<HeaderFlow>(
    input.flow as HeaderBreakpointValue<HeaderFlow, string> | undefined,
    "flow",
    allTiers,
    genericConfig.breakpoints,
  )
  const chromeByTier = resolveBreakpointVisualAxis<HeaderChrome>(
    input.chrome as
      HeaderVisualAxisValue<HeaderChrome, string, string> | undefined,
    "chrome",
    allTiers,
    genericConfig.breakpoints,
  )
  const fillByTier = resolveBreakpointVisualAxis<HeaderFill>(
    input.fill as HeaderVisualAxisValue<HeaderFill, string, string> | undefined,
    "fill",
    allTiers,
    genericConfig.breakpoints,
  )
  const borderByTier = resolveBreakpointVisualAxis<HeaderBorder>(
    input.border as
      HeaderVisualAxisValue<HeaderBorder, string, string> | undefined,
    "border",
    allTiers,
    genericConfig.breakpoints,
  )
  const shadowByTier = resolveBreakpointVisualAxis<HeaderShadow>(
    input.shadow as
      HeaderVisualAxisValue<HeaderShadow, string, string> | undefined,
    "shadow",
    allTiers,
    genericConfig.breakpoints,
  )
  const topOffsetByTier = resolveBreakpointVisualAxis<HeaderTopOffset>(
    input.topOffset as
      HeaderVisualAxisValue<HeaderTopOffset, string, string> | undefined,
    "topOffset",
    allTiers,
    genericConfig.breakpoints,
  )
  const densityByTier = resolveBreakpointVisualAxis<HeaderDensity>(
    input.density as
      HeaderVisualAxisValue<HeaderDensity, string, string> | undefined,
    "density",
    allTiers,
    genericConfig.breakpoints,
  )

  let cacheKey = ""
  for (const tier of allTiers) {
    cacheKey +=
      `${tier}=` +
      `${presetByTier.get(tier) ?? "solid"},` +
      `${behaviorByTier.get(tier) ?? ""},` +
      `${flowByTier.get(tier) ?? ""},` +
      `${serializeNormalizedAxis(chromeByTier.get(tier))},` +
      `${serializeNormalizedAxis(fillByTier.get(tier))},` +
      `${serializeNormalizedAxis(borderByTier.get(tier))},` +
      `${serializeNormalizedAxis(shadowByTier.get(tier))},` +
      `${serializeNormalizedAxis(topOffsetByTier.get(tier))},` +
      `${serializeNormalizedAxis(densityByTier.get(tier))};`
  }

  const cached = compiledHeaderTableCache.get(genericConfig, cacheKey)
  if (cached !== undefined) {
    return cached
  }

  const buildForTier = (tier: string): CompiledHeaderTier =>
    buildCompiledTier({
      preset: presetByTier.get(tier) ?? "solid",
      behaviorOverride: behaviorByTier.get(tier),
      flowOverride: flowByTier.get(tier),
      chromeOverride: chromeByTier.get(tier),
      fillOverride: fillByTier.get(tier),
      borderOverride: borderByTier.get(tier),
      shadowOverride: shadowByTier.get(tier),
      topOffsetOverride: topOffsetByTier.get(tier),
      densityOverride: densityByTier.get(tier),
    })

  const baseTier = buildForTier("base")

  const compiled = compileBreakpointCascade<CompiledHeaderTier>({
    allTiers,
    fallbackValue: baseTier,
    getExplicitValue: (tier) =>
      tier === "base" ? baseTier : buildForTier(tier),
    getValueKey: serializeCompiledTier,
  })

  compiledHeaderTableCache.set(genericConfig, cacheKey, compiled)
  return compiled
}

function findLowestPassedLandmarkValue<TValue>(
  map: Readonly<Record<string, TValue>> | null,
  passedLandmarks: readonly string[],
): TValue | undefined {
  if (map === null) {
    return undefined
  }
  for (let i = passedLandmarks.length - 1; i >= 0; i -= 1) {
    const landmark = passedLandmarks[i]
    if (landmark !== undefined && Object.hasOwn(map, landmark)) {
      const matched = map[landmark]
      if (matched !== undefined) {
        return matched
      }
    }
  }
  return undefined
}

/**
 * O(1) scroll and Scroll Landmark visual axis resolution.
 * Scans `passedLandmarks` in reverse declaration order (lowest passed landmark
 * wins) per axis before falling back to `scrolled ? tier.scrolled : tier.atTop`,
 * then enforces anti-impossible-state guards.
 */
export function resolveHeaderVisualAxes(
  tier: CompiledHeaderTier,
  scrolled: boolean,
  passedLandmarks: readonly string[],
): ResolvedHeaderVisualAxes {
  const baseState = scrolled ? tier.scrolled : tier.atTop
  if (
    !tier.hasLandmarks ||
    tier.landmarkAxes === null ||
    passedLandmarks.length === 0
  ) {
    return baseState
  }

  const axes = tier.landmarkAxes
  const landmarkChrome = findLowestPassedLandmarkValue(
    axes.chrome,
    passedLandmarks,
  )
  const landmarkFill = findLowestPassedLandmarkValue(axes.fill, passedLandmarks)
  const landmarkBorder = findLowestPassedLandmarkValue(
    axes.border,
    passedLandmarks,
  )
  const landmarkShadow = findLowestPassedLandmarkValue(
    axes.shadow,
    passedLandmarks,
  )
  const landmarkTopOffset = findLowestPassedLandmarkValue(
    axes.topOffset,
    passedLandmarks,
  )
  const landmarkDensity = findLowestPassedLandmarkValue(
    axes.density,
    passedLandmarks,
  )

  if (
    landmarkChrome === undefined &&
    landmarkFill === undefined &&
    landmarkBorder === undefined &&
    landmarkShadow === undefined &&
    landmarkTopOffset === undefined &&
    landmarkDensity === undefined
  ) {
    return baseState
  }

  const baseExplicit = scrolled ? tier.scrolledExplicit : tier.atTopExplicit
  const hasExplicitShadow = landmarkShadow !== undefined || baseExplicit.shadow
  const hasExplicitTopOffset =
    landmarkTopOffset !== undefined || baseExplicit.topOffset

  return normalizeVisualState({
    chrome: landmarkChrome ?? baseState.chrome,
    fill: landmarkFill ?? baseState.fill,
    border: landmarkBorder ?? baseState.border,
    shadow: landmarkShadow ?? baseState.shadow,
    topOffset:
      landmarkTopOffset ??
      (baseExplicit.topOffset ? baseState.topOffset : undefined),
    density: landmarkDensity ?? baseState.density,
    hasExplicitShadow,
    hasExplicitTopOffset,
  })
}

/**
 * Returns the canonical Tailwind v4 `--spacing`-based track height expression
 * for a given opt-in Header Density (defaulting to `"md"` / 14 spacing units).
 */
export function getHeaderTrackHeight(
  density: HeaderDensity | undefined,
): string {
  const multiplier = TRACK_HEIGHT_MULTIPLIER[density ?? "md"]
  return `calc(var(--spacing) * ${multiplier})`
}

/**
 * Returns the canonical Tailwind v4 `--spacing`-based vertical top offset
 * expression for a given `HeaderTopOffset`.
 */
export function getHeaderTopOffsetValue(topOffset: HeaderTopOffset): string {
  const multiplier = TOP_OFFSET_MULTIPLIER[topOffset]
  return multiplier === 0 ? "0px" : `calc(var(--spacing) * ${multiplier})`
}

/**
 * Computes the local `--header-scroll-padding-top` CSS length expression from
 * scroll-invariant header layout metadata (without mutating `<html>`).
 */
export function getHeaderScrollPaddingTop({
  behavior,
  trackHeightDensity,
  maxScrollTopOffset,
  safeAreaTop,
}: HeaderScrollPaddingOptions): string {
  if (behavior === "static") {
    return "0px"
  }

  const heightMultiplier = TRACK_HEIGHT_MULTIPLIER[trackHeightDensity ?? "md"]
  const offsetMultiplier = TOP_OFFSET_MULTIPLIER[maxScrollTopOffset]
  const terms = [`var(--spacing) * ${heightMultiplier}`]

  if (offsetMultiplier > 0) {
    terms.push(`var(--spacing) * ${offsetMultiplier}`)
  }
  if (safeAreaTop) {
    terms.push("env(safe-area-inset-top, 0px)")
  }

  return `calc(${terms.join(" + ")})`
}
