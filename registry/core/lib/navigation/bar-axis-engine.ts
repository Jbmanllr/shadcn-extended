import type {
  BarOrientation,
  BarPopupSide,
} from "@/lib/bar-retraction-lock-context"
import {
  responsiveBreakpoints,
  responsiveConfig,
  type Breakpoint,
  type EdgeDirection,
  type ResponsiveConfig,
} from "@/lib/responsive-config"
import {
  compileBreakpointCascade,
  createBreakpointConfigCache,
  warnUnknownResponsiveConfig,
  type CompiledBreakpointTable,
  type ResponsiveDiagnosticConfig,
} from "@/lib/responsive-engine"
import {
  isDevEnvironment,
  isEdgeDirection,
  warnDevOnce,
} from "@/lib/runtime-primitives"
import type { ScrollDirection } from "@/lib/scroll-state-store"

export type { BarOrientation, BarPopupSide }

const BAR_PRESET_VALUES = [
  "solid",
  "glass",
  "morph-pill",
  "floating-pill",
  "minimal",
  "rail",
] as const
const BAR_BEHAVIOR_VALUES = [
  "static",
  "pinned",
  "retractable",
  "minimizable",
  "toggleable",
] as const
const BAR_FLOW_VALUES = ["inline", "overlay"] as const
const BAR_CHROME_VALUES = ["full", "contained", "pill"] as const
const BAR_FILL_VALUES = ["transparent", "solid", "glass"] as const
const BAR_BORDER_VALUES = ["none", "hairline"] as const
const BAR_SHADOW_VALUES = ["none", "sm", "md"] as const
const BAR_EDGE_OFFSET_VALUES = ["none", "sm", "md"] as const
const BAR_DENSITY_VALUES = ["xs", "sm", "md", "lg"] as const
const BAR_ITEM_DISPLAY_VALUES = [
  "icon-label",
  "stacked",
  "icon",
  "label",
] as const
const BAR_RAIL_MODE_VALUES = ["icon", "collapsed", "expanded"] as const
const BAR_VISIBILITY_VALUES = [
  "visible",
  "retracted",
  "minimized",
  "auto",
] as const
const BAR_KEYBOARD_BEHAVIOR_VALUES = ["hide", "lift", "none"] as const
const BAR_SCROLL_BEHAVIOR_VALUES = [
  "pinned",
  "retractable",
  "minimizable",
] as const

export type BarPreset = (typeof BAR_PRESET_VALUES)[number]
export type BarBehavior = (typeof BAR_BEHAVIOR_VALUES)[number]
export type BarFlow = (typeof BAR_FLOW_VALUES)[number]
export type BarChrome = (typeof BAR_CHROME_VALUES)[number]
export type BarFill = (typeof BAR_FILL_VALUES)[number]
export type BarBorder = (typeof BAR_BORDER_VALUES)[number]
export type BarShadow = (typeof BAR_SHADOW_VALUES)[number]
export type BarEdgeOffset = (typeof BAR_EDGE_OFFSET_VALUES)[number]
export type BarDensity = (typeof BAR_DENSITY_VALUES)[number]
export type BarItemDisplay = (typeof BAR_ITEM_DISPLAY_VALUES)[number]
export type BarRailMode = (typeof BAR_RAIL_MODE_VALUES)[number]
export type BarVisibility = (typeof BAR_VISIBILITY_VALUES)[number]
export type BarKeyboardBehavior = (typeof BAR_KEYBOARD_BEHAVIOR_VALUES)[number]
export type BarLandmark = "navigation" | "banner" | "none"
export type BarToggleableScrollBehavior =
  (typeof BAR_SCROLL_BEHAVIOR_VALUES)[number]

export type BarSafeAreaConfig =
  boolean | Readonly<Partial<Record<EdgeDirection, boolean>>>

export type BarBreakpointValue<
  TValue,
  TBreakpoint extends string = Breakpoint,
> = TValue | Partial<Record<TBreakpoint, TValue>>

export interface BarScrollAxisMap<
  TValue,
  TThresholds extends string = string,
  TLandmarks extends string = string,
> {
  readonly atTop?: TValue | undefined
  readonly scrolled?: TValue | undefined
  readonly scrollingDown?: TValue | undefined
  readonly scrollingUp?: TValue | undefined
  readonly thresholds?:
    Readonly<Partial<Record<TThresholds, TValue>>> | undefined
  readonly landmarks?: Readonly<Partial<Record<TLandmarks, TValue>>> | undefined
}

export type BarVisualAxisValue<
  TValue,
  TBreakpoint extends string = Breakpoint,
  TThresholds extends string = string,
  TLandmarks extends string = string,
> =
  | TValue
  | BarScrollAxisMap<TValue, TThresholds, TLandmarks>
  | Partial<
      Record<
        TBreakpoint,
        TValue | BarScrollAxisMap<TValue, TThresholds, TLandmarks>
      >
    >

type IsStaticEdgeLiteral<T> = [T] extends [EdgeDirection]
  ? EdgeDirection extends T
    ? false
    : true
  : false

type PresetDefaultEdge<TPreset> = [TPreset] extends [undefined]
  ? "top"
  : [TPreset] extends ["rail"]
    ? "left"
    : [TPreset] extends [Exclude<BarPreset, "rail">]
      ? "top"
      : EdgeDirection

/**
 * Resolves the effective static **Edge Direction** for compile-time narrowing:
 * `edge ?? preset.defaultEdge ?? "top"`. Widens to `EdgeDirection` when either
 * `edge` or `preset` (with `edge` omitted) is a **Breakpoint** map or non-literal.
 */
export type EffectiveBarEdge<TEdge = undefined, TPreset = undefined> = [
  TEdge,
] extends [undefined]
  ? PresetDefaultEdge<TPreset>
  : IsStaticEdgeLiteral<TEdge> extends true
    ? Extract<TEdge, EdgeDirection>
    : EdgeDirection

type EffectiveBarFlowForConstraint<TFlow, TPreset> = [TFlow] extends ["overlay"]
  ? "overlay"
  : [TFlow] extends ["inline"]
    ? "inline"
    : [TFlow] extends [undefined]
      ? [TPreset] extends ["morph-pill" | "floating-pill"]
        ? "overlay"
        : [TPreset] extends ["solid" | "glass" | "minimal" | "rail" | undefined]
          ? "inline"
          : BarFlow
      : BarFlow

type BarBehaviorForEdge<
  TEffectiveEdge,
  TFlow = undefined,
  TPreset = undefined,
> = [TEffectiveEdge] extends ["top"]
  ? "static" | "pinned" | "retractable" | "toggleable"
  : [TEffectiveEdge] extends ["bottom"]
    ? "pinned" | "retractable" | "minimizable" | "toggleable"
    : [TEffectiveEdge] extends ["left" | "right"]
      ? EffectiveBarFlowForConstraint<TFlow, TPreset> extends "inline"
        ? "static" | "pinned" | "toggleable"
        : "static" | "pinned" | "retractable" | "toggleable"
      : BarBehavior

type BarFlowForEdge<TEffectiveEdge, TBehavior = undefined> = [
  TBehavior,
] extends ["toggleable"]
  ? "overlay"
  : [TEffectiveEdge] extends ["bottom"]
    ? "overlay"
    : BarFlow

type BarChromeForEdge<TEffectiveEdge> = [TEffectiveEdge] extends ["top"]
  ? BarChrome
  : [TEffectiveEdge] extends ["bottom" | "left" | "right"]
    ? "full" | "pill"
    : BarChrome

type BarVisibilityForEdge<TEffectiveEdge> = [TEffectiveEdge] extends ["bottom"]
  ? BarVisibility
  : [TEffectiveEdge] extends ["top" | "left" | "right"]
    ? "visible" | "retracted" | "auto"
    : BarVisibility

type BarRailModeForEdge<
  TEffectiveEdge,
  TBreakpoint extends string = Breakpoint,
> = [TEffectiveEdge] extends ["top" | "bottom"]
  ? never
  : BarBreakpointValue<BarRailMode, TBreakpoint>

type BarKeyboardBehaviorForEdge<TEffectiveEdge> = [TEffectiveEdge] extends [
  "top" | "left" | "right",
]
  ? never
  : BarKeyboardBehavior

type BarScrollBehaviorForEdge<TEffectiveEdge> = [TEffectiveEdge] extends [
  "top" | "left" | "right",
]
  ? "pinned" | "retractable"
  : BarToggleableScrollBehavior

export interface BarAxisConfigInput<
  TBreakpoint extends string = Breakpoint,
  TThresholds extends string = string,
  TLandmarks extends string = string,
  TEdge extends BarBreakpointValue<EdgeDirection, TBreakpoint> | undefined =
    undefined,
  TPreset extends BarBreakpointValue<BarPreset, TBreakpoint> | undefined =
    undefined,
  TFlow extends BarBreakpointValue<BarFlow, TBreakpoint> | undefined =
    undefined,
  TBehavior extends BarBreakpointValue<BarBehavior, TBreakpoint> | undefined =
    undefined,
> {
  readonly edge?: TEdge
  readonly preset?: TPreset
  readonly behavior?:
    | ([TBehavior] extends [
        BarBreakpointValue<
          BarBehaviorForEdge<EffectiveBarEdge<TEdge, TPreset>, TFlow, TPreset>,
          TBreakpoint
        >,
      ]
        ? TBehavior
        : BarBreakpointValue<
            BarBehaviorForEdge<
              EffectiveBarEdge<TEdge, TPreset>,
              TFlow,
              TPreset
            >,
            TBreakpoint
          >)
    | undefined
  readonly flow?:
    | ([TFlow] extends [
        BarBreakpointValue<
          BarFlowForEdge<EffectiveBarEdge<TEdge, TPreset>, TBehavior>,
          TBreakpoint
        >,
      ]
        ? TFlow
        : BarBreakpointValue<
            BarFlowForEdge<EffectiveBarEdge<TEdge, TPreset>, TBehavior>,
            TBreakpoint
          >)
    | undefined
  readonly chrome?:
    | BarVisualAxisValue<
        BarChromeForEdge<EffectiveBarEdge<TEdge, TPreset>>,
        TBreakpoint,
        TThresholds,
        TLandmarks
      >
    | undefined
  readonly fill?:
    | BarVisualAxisValue<BarFill, TBreakpoint, TThresholds, TLandmarks>
    | undefined
  readonly border?:
    | BarVisualAxisValue<BarBorder, TBreakpoint, TThresholds, TLandmarks>
    | undefined
  readonly shadow?:
    | BarVisualAxisValue<BarShadow, TBreakpoint, TThresholds, TLandmarks>
    | undefined
  readonly edgeOffset?:
    | BarVisualAxisValue<BarEdgeOffset, TBreakpoint, TThresholds, TLandmarks>
    | undefined
  readonly density?:
    | BarVisualAxisValue<BarDensity, TBreakpoint, TThresholds, TLandmarks>
    | undefined
  readonly itemDisplay?:
    | BarVisualAxisValue<BarItemDisplay, TBreakpoint, TThresholds, TLandmarks>
    | undefined
  readonly visibility?:
    | BarVisualAxisValue<
        BarVisibilityForEdge<EffectiveBarEdge<TEdge, TPreset>>,
        TBreakpoint,
        TThresholds,
        TLandmarks
      >
    | undefined
  readonly railMode?:
    | BarRailModeForEdge<EffectiveBarEdge<TEdge, TPreset>, TBreakpoint>
    | undefined
  readonly scrollBehavior?:
    BarScrollBehaviorForEdge<EffectiveBarEdge<TEdge, TPreset>> | undefined
  readonly keyboardBehavior?:
    BarKeyboardBehaviorForEdge<EffectiveBarEdge<TEdge, TPreset>> | undefined
}

export type UntypedBarAxisConfigInput = BarAxisConfigInput<
  string,
  string,
  string,
  BarBreakpointValue<EdgeDirection, string> | undefined,
  BarBreakpointValue<BarPreset, string> | undefined,
  BarBreakpointValue<BarFlow, string> | undefined,
  BarBreakpointValue<BarBehavior, string> | undefined
>

interface VisualAxisValueMap {
  readonly chrome: BarChrome
  readonly fill: BarFill
  readonly border: BarBorder
  readonly shadow: BarShadow
  readonly edgeOffset: BarEdgeOffset
  readonly density: BarDensity
  readonly itemDisplay: BarItemDisplay
  readonly visibility: BarVisibility
}

type VisualAxisKey = keyof VisualAxisValueMap

const VISUAL_AXIS_KEYS: readonly VisualAxisKey[] = [
  "chrome",
  "fill",
  "border",
  "shadow",
  "edgeOffset",
  "density",
  "itemDisplay",
  "visibility",
]

const VISUAL_AXIS_VALID_VALUES: {
  readonly [K in VisualAxisKey]: readonly VisualAxisValueMap[K][]
} = Object.freeze({
  chrome: BAR_CHROME_VALUES,
  fill: BAR_FILL_VALUES,
  border: BAR_BORDER_VALUES,
  shadow: BAR_SHADOW_VALUES,
  edgeOffset: BAR_EDGE_OFFSET_VALUES,
  density: BAR_DENSITY_VALUES,
  itemDisplay: BAR_ITEM_DISPLAY_VALUES,
  visibility: BAR_VISIBILITY_VALUES,
})

interface ResolvedBarVisualAxes {
  readonly chrome: BarChrome
  readonly fill: BarFill
  readonly border: BarBorder
  readonly shadow: BarShadow
  readonly edgeOffset: BarEdgeOffset
  readonly density: BarDensity | undefined
  readonly itemDisplay: BarItemDisplay
  readonly visibility: BarVisibility
}

interface BarPresetVisualDefaults {
  readonly chrome: BarChrome
  readonly fill: BarFill
  readonly border: BarBorder
  readonly shadow: BarShadow
  readonly edgeOffset: BarEdgeOffset
  readonly density: BarDensity | undefined
}

interface BarPresetDefinition {
  readonly defaultEdge?: EdgeDirection | undefined
  readonly defaultRailMode?: BarRailMode | undefined
  readonly behavior: BarBehavior
  readonly flow: BarFlow
  readonly atTop: BarPresetVisualDefaults
  readonly scrolled: BarPresetVisualDefaults
}

interface NormalizedBarScrollAxis<TValue> {
  readonly atTop: TValue | undefined
  readonly scrolled: TValue | undefined
  readonly scrollingDown: TValue | undefined
  readonly scrollingUp: TValue | undefined
  readonly thresholds: Readonly<Record<string, TValue>> | null
  readonly landmarks: Readonly<Record<string, TValue>> | null
}

interface ExplicitBarVisualFlags {
  readonly shadow: boolean
  readonly edgeOffset: boolean
  readonly chrome: boolean
  readonly visibility: boolean
}

interface VisualAxisContainerMap<TValue extends string> {
  readonly byTier: ReadonlyMap<string, NormalizedBarScrollAxis<TValue>>
  readonly override: NormalizedBarScrollAxis<TValue> | undefined
  readonly directional: TValue | undefined
  readonly named: Readonly<Record<string, TValue>> | null
}

type VisualAxisContainerKind = keyof VisualAxisContainerMap<string>

type VisualAxisMap<TKind extends VisualAxisContainerKind> = {
  readonly [K in VisualAxisKey]: VisualAxisContainerMap<
    VisualAxisValueMap[K]
  >[TKind]
}

function mapVisualAxes<TKind extends VisualAxisContainerKind>(
  build: <K extends VisualAxisKey>(
    key: K,
  ) => VisualAxisContainerMap<VisualAxisValueMap[K]>[TKind],
): VisualAxisMap<TKind> {
  return {
    chrome: build("chrome"),
    fill: build("fill"),
    border: build("border"),
    shadow: build("shadow"),
    edgeOffset: build("edgeOffset"),
    density: build("density"),
    itemDisplay: build("itemDisplay"),
    visibility: build("visibility"),
  }
}

type CompiledBarNamedAxes = VisualAxisMap<"named">

type CompiledBarDirectionalAxes = VisualAxisMap<"directional">

type VisualAxisOverrides = VisualAxisMap<"override">

interface CompiledBarTier {
  readonly edge: EdgeDirection
  readonly orientation: BarOrientation
  readonly popupSide: BarPopupSide
  readonly preset: BarPreset
  readonly behavior: BarBehavior
  readonly flow: BarFlow
  readonly railMode: BarRailMode | undefined
  readonly scrollBehavior: BarToggleableScrollBehavior
  readonly keyboardBehavior: BarKeyboardBehavior
  readonly atTop: ResolvedBarVisualAxes
  readonly scrolled: ResolvedBarVisualAxes
  readonly trackDensity: BarDensity | undefined
  readonly trackHeight: string
  readonly maxScrollEdgeOffset: BarEdgeOffset
  readonly tierUsesGlass: boolean
  readonly tierUsesDirection: boolean
  readonly scrollingDownAxes: CompiledBarDirectionalAxes | null
  readonly scrollingUpAxes: CompiledBarDirectionalAxes | null
  readonly thresholdAxes: CompiledBarNamedAxes | null
  readonly landmarkAxes: CompiledBarNamedAxes | null
  readonly atTopExplicit: ExplicitBarVisualFlags
  readonly scrolledExplicit: ExplicitBarVisualFlags
  readonly atTopRequestedEdgeOffset: BarEdgeOffset | undefined
  readonly scrolledRequestedEdgeOffset: BarEdgeOffset | undefined
}

type CompiledBarTable<
  TBreakpoints extends Readonly<Record<string, string>> =
    typeof responsiveBreakpoints,
> = CompiledBreakpointTable<CompiledBarTier, TBreakpoints>

interface BarScrollResolutionInput {
  readonly scrolled: boolean
  readonly direction: ScrollDirection
  readonly thresholds: Readonly<Record<string, boolean>>
  readonly passedLandmarks: readonly string[]
}

interface BarEdgeOffsetTokenOptions {
  readonly edge: EdgeDirection
  readonly behavior: BarBehavior
  readonly open: boolean
  readonly trackDensity: BarDensity | undefined
  readonly railMode: BarRailMode | undefined
  readonly maxScrollEdgeOffset: BarEdgeOffset
  readonly safeArea: boolean
}

const DEFAULT_PRESET_VISUALS: BarPresetVisualDefaults = Object.freeze({
  chrome: "full",
  fill: "solid",
  border: "hairline",
  shadow: "none",
  edgeOffset: "none",
  density: undefined,
})

function presetVisuals(
  overrides?: Partial<BarPresetVisualDefaults>,
): BarPresetVisualDefaults {
  return overrides === undefined
    ? DEFAULT_PRESET_VISUALS
    : Object.freeze({ ...DEFAULT_PRESET_VISUALS, ...overrides })
}

const BAR_PRESET_DEFINITIONS: Readonly<Record<BarPreset, BarPresetDefinition>> =
  Object.freeze({
    solid: Object.freeze({
      behavior: "pinned",
      flow: "inline",
      atTop: presetVisuals(),
      scrolled: presetVisuals({ shadow: "sm" }),
    }),
    glass: Object.freeze({
      behavior: "pinned",
      flow: "inline",
      atTop: presetVisuals({ fill: "glass" }),
      scrolled: presetVisuals({ fill: "glass", shadow: "sm" }),
    }),
    "morph-pill": Object.freeze({
      behavior: "pinned",
      flow: "overlay",
      atTop: presetVisuals({ fill: "transparent", border: "none" }),
      scrolled: presetVisuals({
        chrome: "pill",
        fill: "glass",
        shadow: "md",
        edgeOffset: "md",
      }),
    }),
    "floating-pill": Object.freeze({
      behavior: "pinned",
      flow: "overlay",
      atTop: presetVisuals({
        chrome: "pill",
        fill: "glass",
        shadow: "sm",
        edgeOffset: "md",
      }),
      scrolled: presetVisuals({
        chrome: "pill",
        fill: "glass",
        shadow: "md",
        edgeOffset: "md",
      }),
    }),
    minimal: Object.freeze({
      behavior: "retractable",
      flow: "inline",
      atTop: presetVisuals({ fill: "transparent", border: "none" }),
      scrolled: presetVisuals(),
    }),
    rail: Object.freeze({
      defaultEdge: "left",
      defaultRailMode: "collapsed",
      behavior: "pinned",
      flow: "inline",
      atTop: presetVisuals(),
      scrolled: presetVisuals(),
    }),
  })

const EDGE_ORIENTATION: Readonly<Record<EdgeDirection, BarOrientation>> =
  Object.freeze({
    top: "horizontal",
    bottom: "horizontal",
    left: "vertical",
    right: "vertical",
  })

const EDGE_POPUP_SIDE: Readonly<Record<EdgeDirection, BarPopupSide>> =
  Object.freeze({
    top: "bottom",
    bottom: "top",
    left: "right",
    right: "left",
  })

const EDGE_OFFSET_RANK: Readonly<Record<BarEdgeOffset, number>> = Object.freeze(
  {
    none: 0,
    sm: 1,
    md: 2,
  },
)

const TRACK_HEIGHT_MULTIPLIER: Readonly<Record<BarDensity, number>> =
  Object.freeze({
    xs: 11,
    sm: 12,
    md: 14,
    lg: 16,
  })

const RAIL_WIDTH_MULTIPLIER: Readonly<Record<BarRailMode, number>> =
  Object.freeze({
    icon: 16,
    collapsed: 20,
    expanded: 60,
  })

const EDGE_OFFSET_MULTIPLIER: Readonly<Record<BarEdgeOffset, number>> =
  Object.freeze({
    none: 0,
    sm: 2,
    md: 3,
  })

const warnedInvalidBarConfigs = new Set<string>()
const warnedUnknownBarBreakpoints = new Set<string>()
const warnedInvalidBarPresets = new Set<string>()

function getDefaultBarItemDisplay(
  edge: EdgeDirection,
  railMode: BarRailMode | undefined,
): BarItemDisplay {
  if (edge === "top") {
    return "icon-label"
  }
  if (edge === "bottom") {
    return "stacked"
  }
  if (railMode === "icon") {
    return "icon"
  }
  if (railMode === "expanded") {
    return "icon-label"
  }
  return "stacked"
}

export function getBarEdgeOffsetValue(edgeOffset: BarEdgeOffset): string {
  const multiplier = EDGE_OFFSET_MULTIPLIER[edgeOffset]
  return multiplier === 0
    ? "0px"
    : `calc(var(--spacing, 0.25rem) * ${multiplier})`
}

export function resolveBarSafeArea(
  safeArea: BarSafeAreaConfig | undefined,
  isWindowContainer: boolean,
  parentOffsets?: Readonly<Record<EdgeDirection, string>> | null,
): Readonly<Record<EdgeDirection, boolean>> {
  const defaultForEdge = (edge: EdgeDirection): boolean =>
    isWindowContainer &&
    !(parentOffsets != null && parentOffsets[edge] !== "0px")

  if (safeArea === undefined) {
    return Object.freeze({
      top: defaultForEdge("top"),
      bottom: defaultForEdge("bottom"),
      left: defaultForEdge("left"),
      right: defaultForEdge("right"),
    })
  }
  if (typeof safeArea === "boolean") {
    return Object.freeze({
      top: safeArea,
      bottom: safeArea,
      left: safeArea,
      right: safeArea,
    })
  }
  return Object.freeze({
    top: safeArea.top ?? defaultForEdge("top"),
    bottom: safeArea.bottom ?? defaultForEdge("bottom"),
    left: safeArea.left ?? defaultForEdge("left"),
    right: safeArea.right ?? defaultForEdge("right"),
  })
}

export function getBarEdgeOffsetToken({
  edge,
  behavior,
  open,
  trackDensity,
  railMode,
  maxScrollEdgeOffset,
  safeArea,
}: BarEdgeOffsetTokenOptions): string {
  if (behavior === "static" || (behavior === "toggleable" && !open)) {
    return "0px"
  }

  let sizeTerm: string
  if (edge === "left" || edge === "right") {
    const resolvedRailMode = railMode ?? "collapsed"
    const sizeMultiplier = RAIL_WIDTH_MULTIPLIER[resolvedRailMode]
    sizeTerm = `var(--navbar-rail-${resolvedRailMode}-width, calc(var(--spacing, 0.25rem) * ${sizeMultiplier}))`
  } else {
    const sizeMultiplier = TRACK_HEIGHT_MULTIPLIER[trackDensity ?? "md"]
    sizeTerm = `var(--spacing, 0.25rem) * ${sizeMultiplier}`
  }

  const offsetMultiplier = EDGE_OFFSET_MULTIPLIER[maxScrollEdgeOffset]
  const terms = [sizeTerm]

  if (offsetMultiplier > 0 && safeArea) {
    terms.push(
      `max(calc(var(--spacing, 0.25rem) * ${offsetMultiplier}), env(safe-area-inset-${edge}, 0px))`,
    )
  } else if (offsetMultiplier > 0) {
    terms.push(`var(--spacing, 0.25rem) * ${offsetMultiplier}`)
  } else if (safeArea) {
    terms.push(`env(safe-area-inset-${edge}, 0px)`)
  }

  return `calc(${terms.join(" + ")})`
}

function parseBarPreset(raw: unknown): BarPreset | undefined {
  if (typeof raw !== "string") {
    return undefined
  }
  const valid = parseAxisValue(raw, BAR_PRESET_VALUES)
  if (valid !== undefined) {
    return valid
  }
  warnDevOnce(
    warnedInvalidBarPresets,
    raw,
    `[shadcn-extended] Unknown Navbar preset "${raw}"; falling back to "solid".`,
  )
  return "solid"
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isScrollAxisMap(value: unknown): value is BarScrollAxisMap<unknown> {
  if (!isPlainRecord(value)) {
    return false
  }
  return (
    "atTop" in value ||
    "scrolled" in value ||
    "scrollingDown" in value ||
    "scrollingUp" in value ||
    "thresholds" in value ||
    "landmarks" in value
  )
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
    if (
      record[key] !== undefined &&
      key !== "base" &&
      !Object.hasOwn(breakpoints, key)
    ) {
      const available = allTiers.map((tier) => `"${tier}"`).join(", ")
      warnDevOnce(
        warnedUnknownBarBreakpoints,
        `${field}:${key}:${allTiers.join(",")}`,
        `[shadcn-extended] Unknown Breakpoint "${key}" in Navbar \`${field}\`. Known Breakpoints: ${available}.`,
      )
    }
  }
}

function resolveBreakpointAxis<TOut>(params: {
  readonly input: unknown
  readonly field: string
  readonly allTiers: readonly string[]
  readonly breakpoints: Readonly<Record<string, string>>
  readonly isFlat: (value: unknown) => boolean
  readonly parseEntry: (raw: unknown) => TOut | undefined
}): ReadonlyMap<string, TOut> {
  const { input, field, allTiers, breakpoints, isFlat, parseEntry } = params
  const result = new Map<string, TOut>()
  if (input === undefined) {
    return result
  }
  if (isFlat(input)) {
    const parsed = parseEntry(input)
    if (parsed !== undefined) {
      for (const tier of allTiers) {
        result.set(tier, parsed)
      }
    }
    return result
  }
  if (!isPlainRecord(input)) {
    return result
  }
  warnUnknownAxisBreakpoints(field, input, breakpoints, allTiers)
  let current: TOut | undefined
  for (const tier of allTiers) {
    const parsed = parseEntry(
      Object.hasOwn(input, tier) ? input[tier] : undefined,
    )
    if (parsed !== undefined) {
      current = parsed
    }
    if (current !== undefined) {
      result.set(tier, current)
    }
  }
  return result
}

function parseAxisValue<TValue extends string>(
  raw: unknown,
  validValues: readonly TValue[],
): TValue | undefined {
  if (typeof raw !== "string") {
    return undefined
  }
  for (const candidate of validValues) {
    if (candidate === raw) {
      return candidate
    }
  }
  return undefined
}

function resolveBreakpointScalar<TValue extends string>(
  input: BarBreakpointValue<TValue, string> | undefined,
  field: string,
  allTiers: readonly string[],
  breakpoints: Readonly<Record<string, string>>,
  parseEntry: (raw: unknown) => TValue | undefined,
): ReadonlyMap<string, TValue> {
  return resolveBreakpointAxis<TValue>({
    input,
    field,
    allTiers,
    breakpoints,
    isFlat: (value) => typeof value === "string",
    parseEntry,
  })
}

function parseNamedAxisRecord<TValue extends string>(
  raw: unknown,
  validValues: readonly TValue[],
): Readonly<Record<string, TValue>> | null {
  if (!isPlainRecord(raw)) {
    return null
  }
  let result: Record<string, TValue> | null = null
  for (const [name, value] of Object.entries(raw)) {
    const parsed = parseAxisValue(value, validValues)
    if (parsed !== undefined) {
      if (result === null) {
        result = {}
      }
      result[name] = parsed
    }
  }
  return result !== null ? Object.freeze(result) : null
}

function normalizeScrollAxisEntry<TValue extends string>(
  raw: unknown,
  validValues: readonly TValue[],
): NormalizedBarScrollAxis<TValue> | undefined {
  if (raw === undefined) {
    return undefined
  }
  if (typeof raw === "string") {
    const parsed = parseAxisValue(raw, validValues)
    if (parsed === undefined) {
      return undefined
    }
    return {
      atTop: parsed,
      scrolled: parsed,
      scrollingDown: undefined,
      scrollingUp: undefined,
      thresholds: null,
      landmarks: null,
    }
  }
  if (!isPlainRecord(raw)) {
    return undefined
  }
  const atTop = parseAxisValue(raw.atTop, validValues)
  const scrolled = parseAxisValue(raw.scrolled, validValues)
  const scrollingDown = parseAxisValue(raw.scrollingDown, validValues)
  const scrollingUp = parseAxisValue(raw.scrollingUp, validValues)
  const thresholds = parseNamedAxisRecord(raw.thresholds, validValues)
  const landmarks = parseNamedAxisRecord(raw.landmarks, validValues)
  if (
    atTop === undefined &&
    scrolled === undefined &&
    scrollingDown === undefined &&
    scrollingUp === undefined &&
    thresholds === null &&
    landmarks === null
  ) {
    return undefined
  }
  return {
    atTop,
    scrolled,
    scrollingDown,
    scrollingUp,
    thresholds,
    landmarks,
  }
}

function resolveBreakpointVisualAxis<TValue extends string>(
  input: unknown,
  field: string,
  allTiers: readonly string[],
  breakpoints: Readonly<Record<string, string>>,
  validValues: readonly TValue[],
): ReadonlyMap<string, NormalizedBarScrollAxis<TValue>> {
  return resolveBreakpointAxis<NormalizedBarScrollAxis<TValue>>({
    input,
    field,
    allTiers,
    breakpoints,
    isFlat: (value) => typeof value === "string" || isScrollAxisMap(value),
    parseEntry: (raw) => normalizeScrollAxisEntry(raw, validValues),
  })
}

function warnConfigMismatch(key: string, message: string): void {
  warnDevOnce(warnedInvalidBarConfigs, key, `[shadcn-extended] ${message}`)
}

function normalizeChromeForEdge(
  edge: EdgeDirection,
  chrome: BarChrome,
  isExplicit: boolean,
): BarChrome {
  if (edge !== "top" && chrome === "contained") {
    if (isExplicit) {
      warnConfigMismatch(
        `chrome:contained:${edge}`,
        `Navbar normalized \`chrome="contained"\` to \`"full"\` because \`chrome="contained"\` is supported only on \`edge="top"\` (received \`edge="${edge}"\`).`,
      )
    }
    return "full"
  }
  return chrome
}

function normalizeVisibilityForEdgeFlow(
  edge: EdgeDirection,
  behavior: BarBehavior,
  flow: BarFlow,
  visibility: BarVisibility,
  isExplicit: boolean,
): BarVisibility {
  if (visibility === "minimized" && edge !== "bottom") {
    if (isExplicit) {
      warnConfigMismatch(
        `visibility:minimized:${edge}`,
        `Navbar normalized \`visibility="minimized"\` to \`"visible"\` because \`"minimized"\` is exclusive to \`edge="bottom"\` (received \`edge="${edge}"\`).`,
      )
    }
    return "visible"
  }
  if (
    visibility === "retracted" &&
    (edge === "left" || edge === "right") &&
    flow === "inline"
  ) {
    if (isExplicit) {
      warnConfigMismatch(
        `visibility:retracted:${edge}:inline`,
        `Navbar normalized \`visibility="retracted"\` to \`"visible"\` because inline \`edge="${edge}"\` rails cannot retract without leaving an empty gutter. Use \`flow="overlay"\` for retractable lateral rails.`,
      )
    }
    return "visible"
  }
  if (
    visibility === "retracted" &&
    behavior === "static" &&
    flow === "inline"
  ) {
    if (isExplicit) {
      warnConfigMismatch(
        `visibility:retracted:static:inline:${edge}`,
        `Navbar normalized \`visibility="retracted"\` to \`"visible"\` because \`behavior="static"\` with \`flow="inline"\` cannot retract without leaving an empty inline track gap. Use \`flow="overlay"\` or \`behavior="retractable"\`.`,
      )
    }
    return "visible"
  }
  return visibility
}

function normalizeBarVisualState(params: {
  readonly edge: EdgeDirection
  readonly behavior: BarBehavior
  readonly flow: BarFlow
  readonly railMode: BarRailMode | undefined
  readonly chrome: BarChrome
  readonly fill: BarFill
  readonly border: BarBorder
  readonly shadow: BarShadow
  readonly edgeOffset: BarEdgeOffset | undefined
  readonly density: BarDensity | undefined
  readonly itemDisplay: BarItemDisplay | undefined
  readonly visibility: BarVisibility
  readonly hasExplicitChrome: boolean
  readonly hasExplicitShadow: boolean
  readonly hasExplicitEdgeOffset: boolean
  readonly hasExplicitVisibility: boolean
}): ResolvedBarVisualAxes {
  const {
    edge,
    behavior,
    flow,
    railMode,
    fill,
    border,
    density,
    hasExplicitChrome,
    hasExplicitShadow,
    hasExplicitEdgeOffset,
    hasExplicitVisibility,
  } = params

  const chrome = normalizeChromeForEdge(edge, params.chrome, hasExplicitChrome)

  let edgeOffset: BarEdgeOffset
  if (hasExplicitEdgeOffset && params.edgeOffset !== undefined) {
    if (chrome === "full" && params.edgeOffset !== "none") {
      warnConfigMismatch(
        `edgeOffset:full:${params.edgeOffset}`,
        `Navbar clamped \`edgeOffset="${params.edgeOffset}"\` to \`"none"\` because \`chrome="full"\` spans edge-to-edge without an inset gap.`,
      )
      edgeOffset = "none"
    } else {
      edgeOffset = params.edgeOffset
    }
  } else {
    edgeOffset = chrome === "pill" ? "md" : "none"
  }

  const shadow: BarShadow =
    fill === "transparent" && !hasExplicitShadow ? "none" : params.shadow

  const itemDisplay =
    params.itemDisplay ?? getDefaultBarItemDisplay(edge, railMode)

  const visibility = normalizeVisibilityForEdgeFlow(
    edge,
    behavior,
    flow,
    params.visibility,
    hasExplicitVisibility,
  )

  return Object.freeze({
    chrome,
    fill,
    border,
    shadow,
    edgeOffset,
    density,
    itemDisplay,
    visibility,
  })
}

function maxEdgeOffset(a: BarEdgeOffset, b: BarEdgeOffset): BarEdgeOffset {
  return EDGE_OFFSET_RANK[b] > EDGE_OFFSET_RANK[a] ? b : a
}

interface ChromeOffsetPair {
  readonly chrome: BarChrome | undefined
  readonly edgeOffset: BarEdgeOffset | undefined
}

function collectNamedChromeOffsetPairs(
  chromeMap: Readonly<Record<string, BarChrome>> | null | undefined,
  offsetMap: Readonly<Record<string, BarEdgeOffset>> | null | undefined,
): readonly ChromeOffsetPair[] {
  const pairs: ChromeOffsetPair[] = [
    { chrome: undefined, edgeOffset: undefined },
  ]
  if (!chromeMap && !offsetMap) {
    return pairs
  }
  const seen = new Set<string>(["|"])
  const add = (
    chrome: BarChrome | undefined,
    edgeOffset: BarEdgeOffset | undefined,
  ): void => {
    const key = `${chrome ?? ""}|${edgeOffset ?? ""}`
    if (!seen.has(key)) {
      seen.add(key)
      pairs.push({ chrome, edgeOffset })
    }
  }

  const chromeOnly = new Set<BarChrome>()
  const allChromes = new Set<BarChrome>()
  const offsetOnly = new Set<BarEdgeOffset>()
  const allOffsets = new Set<BarEdgeOffset>()

  if (chromeMap) {
    for (const key of Object.keys(chromeMap)) {
      const chrome = chromeMap[key]
      if (chrome === undefined) continue
      allChromes.add(chrome)
      if (offsetMap && Object.hasOwn(offsetMap, key)) {
        add(chrome, offsetMap[key])
      } else {
        chromeOnly.add(chrome)
      }
    }
  }
  if (offsetMap) {
    for (const key of Object.keys(offsetMap)) {
      const offset = offsetMap[key]
      if (offset === undefined) continue
      allOffsets.add(offset)
      if (!chromeMap || !Object.hasOwn(chromeMap, key)) {
        offsetOnly.add(offset)
      }
    }
  }

  for (const chrome of chromeOnly) {
    add(chrome, undefined)
    for (const offset of allOffsets) {
      add(chrome, offset)
    }
  }
  for (const offset of offsetOnly) {
    add(undefined, offset)
    for (const chrome of allChromes) {
      add(chrome, offset)
    }
  }
  return pairs
}

function applyChromeOffsetLayer(
  states: readonly ChromeOffsetPair[],
  layer: readonly ChromeOffsetPair[],
): readonly ChromeOffsetPair[] {
  if (layer.length === 1) {
    return states
  }
  const next: ChromeOffsetPair[] = []
  const seen = new Set<string>()
  for (const base of states) {
    for (const override of layer) {
      const chrome = override.chrome ?? base.chrome
      const edgeOffset = override.edgeOffset ?? base.edgeOffset
      const key = `${chrome ?? ""}|${edgeOffset ?? ""}`
      if (!seen.has(key)) {
        seen.add(key)
        next.push({ chrome, edgeOffset })
      }
    }
  }
  return next
}

function computeMaxScrollEdgeOffset(params: {
  readonly edge: EdgeDirection
  readonly atTopChrome: BarChrome
  readonly scrolledChrome: BarChrome
  readonly atTopRequestedEdgeOffset: BarEdgeOffset | undefined
  readonly scrolledRequestedEdgeOffset: BarEdgeOffset | undefined
  readonly scrollingDownAxes: CompiledBarDirectionalAxes | null
  readonly scrollingUpAxes: CompiledBarDirectionalAxes | null
  readonly thresholdAxes: CompiledBarNamedAxes | null
  readonly landmarkAxes: CompiledBarNamedAxes | null
}): BarEdgeOffset {
  const {
    edge,
    atTopChrome,
    scrolledChrome,
    atTopRequestedEdgeOffset,
    scrolledRequestedEdgeOffset,
    scrollingDownAxes,
    scrollingUpAxes,
    thresholdAxes,
    landmarkAxes,
  } = params
  const directionLayer: ChromeOffsetPair[] = [
    { chrome: undefined, edgeOffset: undefined },
  ]
  if (
    scrollingDownAxes &&
    (scrollingDownAxes.chrome !== undefined ||
      scrollingDownAxes.edgeOffset !== undefined)
  ) {
    directionLayer.push({
      chrome: scrollingDownAxes.chrome,
      edgeOffset: scrollingDownAxes.edgeOffset,
    })
  }
  if (
    scrollingUpAxes &&
    (scrollingUpAxes.chrome !== undefined ||
      scrollingUpAxes.edgeOffset !== undefined)
  ) {
    directionLayer.push({
      chrome: scrollingUpAxes.chrome,
      edgeOffset: scrollingUpAxes.edgeOffset,
    })
  }

  let states: readonly ChromeOffsetPair[] = [
    { chrome: atTopChrome, edgeOffset: atTopRequestedEdgeOffset },
    { chrome: scrolledChrome, edgeOffset: scrolledRequestedEdgeOffset },
  ]
  states = applyChromeOffsetLayer(states, directionLayer)
  states = applyChromeOffsetLayer(
    states,
    collectNamedChromeOffsetPairs(
      thresholdAxes?.chrome,
      thresholdAxes?.edgeOffset,
    ),
  )
  states = applyChromeOffsetLayer(
    states,
    collectNamedChromeOffsetPairs(
      landmarkAxes?.chrome,
      landmarkAxes?.edgeOffset,
    ),
  )

  let maxOffset: BarEdgeOffset = "none"
  for (const state of states) {
    const effectiveChrome = normalizeChromeForEdge(
      edge,
      state.chrome ?? "full",
      false,
    )
    const effectiveOffset: BarEdgeOffset =
      effectiveChrome === "full"
        ? "none"
        : (state.edgeOffset ?? (effectiveChrome === "pill" ? "md" : "none"))
    maxOffset = maxEdgeOffset(maxOffset, effectiveOffset)
    if (maxOffset === "md") {
      return "md"
    }
  }
  return maxOffset
}

function serializeNamedMap(
  map: Readonly<Record<string, string>> | null,
): string {
  if (map === null) {
    return ""
  }
  const keys = Object.keys(map).sort()
  return keys.map((key) => `${JSON.stringify(key)}=${map[key]}`).join("\0")
}

function serializeDirectionalAxes(
  axes: CompiledBarDirectionalAxes | null,
): string {
  if (axes === null) {
    return ""
  }
  return VISUAL_AXIS_KEYS.map((key) => axes[key] ?? "").join("\0")
}

function serializeNamedAxes(axes: CompiledBarNamedAxes | null): string {
  if (axes === null) {
    return ""
  }
  return VISUAL_AXIS_KEYS.map((key) => serializeNamedMap(axes[key])).join(
    "\x1e",
  )
}

function serializeVisualAxes(axes: ResolvedBarVisualAxes): string {
  return VISUAL_AXIS_KEYS.map((key) => axes[key] ?? "").join("\0")
}

function serializeExplicitFlags(flags: ExplicitBarVisualFlags): string {
  return `${flags.chrome ? "1" : "0"}${flags.shadow ? "1" : "0"}${flags.edgeOffset ? "1" : "0"}${flags.visibility ? "1" : "0"}`
}

function serializeCompiledTier(tier: CompiledBarTier): string {
  return [
    tier.edge,
    tier.preset,
    tier.behavior,
    tier.flow,
    tier.railMode ?? "",
    tier.scrollBehavior,
    tier.keyboardBehavior,
    serializeVisualAxes(tier.atTop),
    serializeVisualAxes(tier.scrolled),
    serializeExplicitFlags(tier.atTopExplicit),
    serializeExplicitFlags(tier.scrolledExplicit),
    tier.atTopRequestedEdgeOffset ?? "",
    tier.scrolledRequestedEdgeOffset ?? "",
    tier.tierUsesGlass ? "1" : "0",
    tier.tierUsesDirection ? "1" : "0",
    tier.maxScrollEdgeOffset,
    serializeDirectionalAxes(tier.scrollingDownAxes),
    serializeDirectionalAxes(tier.scrollingUpAxes),
    serializeNamedAxes(tier.thresholdAxes),
    serializeNamedAxes(tier.landmarkAxes),
  ].join("\x1d")
}

function serializeNormalizedAxis<TValue extends string>(
  axis: NormalizedBarScrollAxis<TValue> | undefined,
): string {
  if (axis === undefined) {
    return ""
  }
  return [
    axis.atTop ?? "",
    axis.scrolled ?? "",
    axis.scrollingDown ?? "",
    axis.scrollingUp ?? "",
    serializeNamedMap(axis.thresholds),
    serializeNamedMap(axis.landmarks),
  ].join("\x1f")
}

function extractDirectionalAxes(
  visual: VisualAxisOverrides,
  field: "scrollingDown" | "scrollingUp",
): CompiledBarDirectionalAxes | null {
  const axes = Object.freeze(
    mapVisualAxes<"directional">((key) => visual[key]?.[field]),
  )
  return VISUAL_AXIS_KEYS.some((key) => axes[key] !== undefined) ? axes : null
}

function extractNamedAxes(
  visual: VisualAxisOverrides,
  field: "thresholds" | "landmarks",
): CompiledBarNamedAxes | null {
  const axes = Object.freeze(
    mapVisualAxes<"named">((key) => visual[key]?.[field] ?? null),
  )
  return VISUAL_AXIS_KEYS.some((key) => axes[key] !== null) ? axes : null
}

type AnyCompiledBarTable = CompiledBarTable<Readonly<Record<string, string>>>

const compiledBarTableCache = /*#__PURE__*/ createBreakpointConfigCache<
  AnyCompiledBarTable,
  Readonly<Record<string, string>>
>()

function buildCompiledBarTier(params: {
  readonly edgeOverride: EdgeDirection | undefined
  readonly preset: BarPreset
  readonly behaviorOverride: BarBehavior | undefined
  readonly flowOverride: BarFlow | undefined
  readonly railModeOverride: BarRailMode | undefined
  readonly scrollBehaviorOverride: BarToggleableScrollBehavior | undefined
  readonly keyboardBehaviorOverride: BarKeyboardBehavior | undefined
  readonly hasAnyBottomTier: boolean
  readonly hasAnyBottomToggleableTier: boolean
  readonly hasAnyLateralTier: boolean
  readonly hasAnyToggleableTier: boolean
  readonly visual: VisualAxisOverrides
}): CompiledBarTier {
  const baseDef = BAR_PRESET_DEFINITIONS[params.preset]
  const edge: EdgeDirection =
    params.edgeOverride ?? baseDef.defaultEdge ?? "top"
  const orientation = EDGE_ORIENTATION[edge]
  const popupSide = EDGE_POPUP_SIDE[edge]

  let behavior = params.behaviorOverride ?? baseDef.behavior
  const hasExplicitBehavior = params.behaviorOverride !== undefined
  let flow = params.flowOverride ?? baseDef.flow
  const hasExplicitFlow = params.flowOverride !== undefined

  if (edge === "bottom" && flow === "inline") {
    if (hasExplicitFlow) {
      warnConfigMismatch(
        "flow:bottom:inline",
        'Navbar normalized `flow="inline"` to `"overlay"` because `edge="bottom"` always uses overlay flow.',
      )
    }
    flow = "overlay"
  }
  if (behavior === "toggleable" && flow === "inline") {
    if (hasExplicitFlow) {
      warnConfigMismatch(
        "flow:toggleable:inline",
        'Navbar normalized `flow="inline"` to `"overlay"` because `behavior="toggleable"` requires overlay flow.',
      )
    }
    flow = "overlay"
  }

  if (edge === "bottom" && behavior === "static") {
    if (hasExplicitBehavior) {
      warnConfigMismatch(
        "behavior:bottom:static",
        'Navbar normalized `behavior="static"` to `"pinned"` because `edge="bottom"` cannot be static.',
      )
    }
    behavior = "pinned"
  }
  if (behavior === "minimizable" && edge !== "bottom") {
    if (hasExplicitBehavior) {
      warnConfigMismatch(
        `behavior:minimizable:${edge}`,
        `Navbar normalized \`behavior="minimizable"\` to \`"pinned"\` because \`"minimizable"\` is exclusive to \`edge="bottom"\` (received \`edge="${edge}"\`).`,
      )
    }
    behavior = "pinned"
  }
  if (
    behavior === "retractable" &&
    (edge === "left" || edge === "right") &&
    flow === "inline"
  ) {
    if (hasExplicitBehavior) {
      warnConfigMismatch(
        `behavior:retractable:${edge}:inline`,
        `Navbar normalized \`behavior="retractable"\` to \`"pinned"\` because inline \`edge="${edge}"\` rails cannot retract without leaving an empty gutter. Use \`flow="overlay"\` for retractable lateral rails.`,
      )
    }
    behavior = "pinned"
  }

  const parsedScrollBehavior = params.scrollBehaviorOverride
  let scrollBehavior: BarToggleableScrollBehavior = "pinned"
  if (parsedScrollBehavior !== undefined) {
    if (behavior !== "toggleable") {
      if (!params.hasAnyToggleableTier) {
        warnConfigMismatch(
          `scrollBehavior:non-toggleable:${behavior}`,
          `Navbar ignored \`scrollBehavior="${parsedScrollBehavior}"\` because \`scrollBehavior\` applies only when \`behavior="toggleable"\`.`,
        )
      }
    } else if (parsedScrollBehavior === "minimizable" && edge !== "bottom") {
      if (!params.hasAnyBottomToggleableTier) {
        warnConfigMismatch(
          `scrollBehavior:minimizable:${edge}`,
          `Navbar normalized \`scrollBehavior="minimizable"\` to \`"pinned"\` because \`"minimizable"\` is exclusive to \`edge="bottom"\`.`,
        )
      }
    } else {
      scrollBehavior = parsedScrollBehavior
    }
  }

  const parsedKeyboardBehavior = params.keyboardBehaviorOverride
  let keyboardBehavior: BarKeyboardBehavior = "none"
  if (edge === "bottom") {
    keyboardBehavior = parsedKeyboardBehavior ?? "hide"
  } else if (parsedKeyboardBehavior !== undefined && !params.hasAnyBottomTier) {
    warnConfigMismatch(
      `keyboardBehavior:non-bottom:${edge}:${parsedKeyboardBehavior}`,
      `Navbar ignored \`keyboardBehavior="${parsedKeyboardBehavior}"\` because virtual-keyboard behavior applies only on \`edge="bottom"\` (received \`edge="${edge}"\`).`,
    )
  }

  const { visual } = params
  const rawAtTopChrome = visual.chrome?.atTop ?? baseDef.atTop.chrome
  const normalizedAtTopChrome = normalizeChromeForEdge(
    edge,
    rawAtTopChrome,
    false,
  )

  const railMode: BarRailMode | undefined =
    edge === "left" || edge === "right"
      ? (params.railModeOverride ??
        (normalizedAtTopChrome === "pill"
          ? "icon"
          : (baseDef.defaultRailMode ?? "collapsed")))
      : undefined
  if (
    railMode === undefined &&
    params.railModeOverride !== undefined &&
    !params.hasAnyLateralTier
  ) {
    warnConfigMismatch(
      `railMode:non-lateral:${edge}:${params.railModeOverride}`,
      `Navbar ignored \`railMode="${params.railModeOverride}"\` because \`railMode\` applies only on \`edge="left"\` or \`"right"\` (received \`edge="${edge}"\`).`,
    )
  }

  const resolvePhase = (
    phase: "atTop" | "scrolled",
  ): {
    readonly state: ResolvedBarVisualAxes
    readonly explicit: ExplicitBarVisualFlags
    readonly requestedEdgeOffset: BarEdgeOffset | undefined
  } => {
    const presetDefaults = baseDef[phase]
    const requestedEdgeOffset = visual.edgeOffset?.[phase]
    const explicit: ExplicitBarVisualFlags = Object.freeze({
      chrome: visual.chrome?.[phase] !== undefined,
      shadow: visual.shadow?.[phase] !== undefined,
      edgeOffset: requestedEdgeOffset !== undefined,
      visibility: visual.visibility?.[phase] !== undefined,
    })
    const state = normalizeBarVisualState({
      edge,
      behavior,
      flow,
      railMode,
      chrome: visual.chrome?.[phase] ?? presetDefaults.chrome,
      fill: visual.fill?.[phase] ?? presetDefaults.fill,
      border: visual.border?.[phase] ?? presetDefaults.border,
      shadow: visual.shadow?.[phase] ?? presetDefaults.shadow,
      edgeOffset: requestedEdgeOffset,
      density: visual.density?.[phase] ?? presetDefaults.density,
      itemDisplay: visual.itemDisplay?.[phase],
      visibility: visual.visibility?.[phase] ?? "auto",
      hasExplicitChrome: explicit.chrome,
      hasExplicitShadow: explicit.shadow,
      hasExplicitEdgeOffset: explicit.edgeOffset,
      hasExplicitVisibility: explicit.visibility,
    })
    return { state, explicit, requestedEdgeOffset }
  }

  const {
    state: atTop,
    explicit: atTopExplicit,
    requestedEdgeOffset: atTopRequestedEdgeOffset,
  } = resolvePhase("atTop")
  const {
    state: scrolled,
    explicit: scrolledExplicit,
    requestedEdgeOffset: scrolledRequestedEdgeOffset,
  } = resolvePhase("scrolled")

  const scrollingDownAxes = extractDirectionalAxes(visual, "scrollingDown")
  const scrollingUpAxes = extractDirectionalAxes(visual, "scrollingUp")
  const thresholdAxes = extractNamedAxes(visual, "thresholds")
  const landmarkAxes = extractNamedAxes(visual, "landmarks")

  const tierUsesDirection =
    scrollingDownAxes !== null || scrollingUpAxes !== null

  const tierUsesGlass =
    atTop.fill === "glass" ||
    scrolled.fill === "glass" ||
    scrollingDownAxes?.fill === "glass" ||
    scrollingUpAxes?.fill === "glass" ||
    (thresholdAxes?.fill !== null &&
      thresholdAxes?.fill !== undefined &&
      Object.values(thresholdAxes.fill).includes("glass")) ||
    (landmarkAxes?.fill !== null &&
      landmarkAxes?.fill !== undefined &&
      Object.values(landmarkAxes.fill).includes("glass"))

  const maxScrollOffset = computeMaxScrollEdgeOffset({
    edge,
    atTopChrome: atTop.chrome,
    scrolledChrome: scrolled.chrome,
    atTopRequestedEdgeOffset,
    scrolledRequestedEdgeOffset,
    scrollingDownAxes,
    scrollingUpAxes,
    thresholdAxes,
    landmarkAxes,
  })

  const trackHeight = `calc(var(--spacing, 0.25rem) * ${TRACK_HEIGHT_MULTIPLIER[atTop.density ?? "md"]})`

  return Object.freeze({
    edge,
    orientation,
    popupSide,
    preset: params.preset,
    behavior,
    flow,
    railMode,
    scrollBehavior,
    keyboardBehavior,
    atTop,
    scrolled,
    trackDensity: atTop.density,
    trackHeight,
    maxScrollEdgeOffset: maxScrollOffset,
    tierUsesGlass,
    tierUsesDirection,
    scrollingDownAxes,
    scrollingUpAxes,
    thresholdAxes,
    landmarkAxes,
    atTopExplicit,
    scrolledExplicit,
    atTopRequestedEdgeOffset,
    scrolledRequestedEdgeOffset,
  })
}

/**
 * Compiles 4-edge Breakpoint x Scroll x Threshold x Direction x Landmark inputs
 * into a frozen Breakpoint cascade table reusing `compileBreakpointCascade` and
 * `createBreakpointConfigCache`.
 */
export function compileBarTable<
  TBreakpoints extends Readonly<Record<string, string>> =
    typeof responsiveBreakpoints,
>(
  input: UntypedBarAxisConfigInput,
  config?: Pick<ResponsiveConfig<TBreakpoints>, "breakpoints"> &
    Pick<ResponsiveDiagnosticConfig, "defaultResponsive" | "ssrBreakpoint">,
): CompiledBarTable<TBreakpoints>
export function compileBarTable(
  input: UntypedBarAxisConfigInput,
  config: Pick<
    ResponsiveConfig<Readonly<Record<string, string>>>,
    "breakpoints"
  > &
    Pick<
      ResponsiveDiagnosticConfig,
      "defaultResponsive" | "ssrBreakpoint"
    > = responsiveConfig,
): AnyCompiledBarTable {
  const allTiers = ["base", ...Object.keys(config.breakpoints)]

  if (isDevEnvironment()) {
    warnUnknownResponsiveConfig(config)
  }

  const edgeByTier = resolveBreakpointScalar(
    input.edge,
    "edge",
    allTiers,
    config.breakpoints,
    (raw) => (isEdgeDirection(raw) ? raw : undefined),
  )
  const presetByTier = resolveBreakpointScalar(
    input.preset,
    "preset",
    allTiers,
    config.breakpoints,
    parseBarPreset,
  )
  const behaviorByTier = resolveBreakpointScalar(
    input.behavior,
    "behavior",
    allTiers,
    config.breakpoints,
    (raw) => parseAxisValue(raw, BAR_BEHAVIOR_VALUES),
  )
  const flowByTier = resolveBreakpointScalar(
    input.flow,
    "flow",
    allTiers,
    config.breakpoints,
    (raw) => parseAxisValue(raw, BAR_FLOW_VALUES),
  )
  const railModeByTier = resolveBreakpointScalar(
    input.railMode,
    "railMode",
    allTiers,
    config.breakpoints,
    (raw) => parseAxisValue(raw, BAR_RAIL_MODE_VALUES),
  )
  const visualByTier = mapVisualAxes<"byTier">((key) =>
    resolveBreakpointVisualAxis(
      input[key],
      key,
      allTiers,
      config.breakpoints,
      VISUAL_AXIS_VALID_VALUES[key],
    ),
  )

  const rawScrollBehavior: unknown = input.scrollBehavior
  const validatedScrollBehavior = parseAxisValue(
    rawScrollBehavior,
    BAR_SCROLL_BEHAVIOR_VALUES,
  )
  if (
    rawScrollBehavior !== undefined &&
    validatedScrollBehavior === undefined
  ) {
    warnConfigMismatch(
      `scrollBehavior:invalid:${String(rawScrollBehavior)}`,
      `Navbar ignored unknown \`scrollBehavior="${String(rawScrollBehavior)}"\`; falling back to \`"pinned"\`.`,
    )
  }

  const rawKeyboardBehavior: unknown = input.keyboardBehavior
  const validatedKeyboardBehavior = parseAxisValue(
    rawKeyboardBehavior,
    BAR_KEYBOARD_BEHAVIOR_VALUES,
  )
  if (
    rawKeyboardBehavior !== undefined &&
    validatedKeyboardBehavior === undefined
  ) {
    warnConfigMismatch(
      `keyboardBehavior:invalid:${String(rawKeyboardBehavior)}`,
      `Navbar ignored unknown \`keyboardBehavior="${String(rawKeyboardBehavior)}"\`.`,
    )
  }

  const cacheParts = [
    validatedScrollBehavior ?? "",
    validatedKeyboardBehavior ?? "",
  ]
  let hasAnyBottomTier = false
  let hasAnyBottomToggleableTier = false
  let hasAnyLateralTier = false
  let hasAnyToggleableTier = false
  for (const tier of allTiers) {
    const tierPreset = presetByTier.get(tier) ?? "solid"
    const effectiveTierEdge =
      edgeByTier.get(tier) ??
      BAR_PRESET_DEFINITIONS[tierPreset].defaultEdge ??
      "top"
    if (effectiveTierEdge === "bottom") {
      hasAnyBottomTier = true
    } else if (effectiveTierEdge === "left" || effectiveTierEdge === "right") {
      hasAnyLateralTier = true
    }
    const effectiveTierBehavior =
      behaviorByTier.get(tier) ?? BAR_PRESET_DEFINITIONS[tierPreset].behavior
    if (effectiveTierBehavior === "toggleable") {
      hasAnyToggleableTier = true
      if (effectiveTierEdge === "bottom") {
        hasAnyBottomToggleableTier = true
      }
    }
    cacheParts.push(
      [
        JSON.stringify(tier),
        edgeByTier.get(tier) ?? "",
        tierPreset,
        behaviorByTier.get(tier) ?? "",
        flowByTier.get(tier) ?? "",
        railModeByTier.get(tier) ?? "",
        ...VISUAL_AXIS_KEYS.map((key) =>
          serializeNormalizedAxis(visualByTier[key].get(tier)),
        ),
      ].join("\x1d"),
    )
  }
  const cacheKey = cacheParts.join("\x1c")

  const cached = compiledBarTableCache.get(config.breakpoints, cacheKey)
  if (cached !== undefined) {
    return cached
  }

  const buildForTier = (tier: string): CompiledBarTier =>
    buildCompiledBarTier({
      edgeOverride: edgeByTier.get(tier),
      preset: presetByTier.get(tier) ?? "solid",
      behaviorOverride: behaviorByTier.get(tier),
      flowOverride: flowByTier.get(tier),
      railModeOverride: railModeByTier.get(tier),
      scrollBehaviorOverride: validatedScrollBehavior,
      keyboardBehaviorOverride: validatedKeyboardBehavior,
      hasAnyBottomTier,
      hasAnyBottomToggleableTier,
      hasAnyLateralTier,
      hasAnyToggleableTier,
      visual: mapVisualAxes<"override">((key) => visualByTier[key].get(tier)),
    })

  const baseTier = buildForTier("base")

  const compiled = compileBreakpointCascade<CompiledBarTier>({
    allTiers,
    fallbackValue: baseTier,
    getExplicitValue: (tier) =>
      tier === "base" ? baseTier : buildForTier(tier),
    getValueKey: serializeCompiledTier,
  })

  compiledBarTableCache.set(config.breakpoints, cacheKey, compiled)
  return compiled
}

function findLastPassedLandmarkValue<TValue>(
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

function findLastPassedThresholdValue<TValue>(
  map: Readonly<Record<string, TValue>> | null,
  thresholds: Readonly<Record<string, boolean>>,
): TValue | undefined {
  if (map === null) {
    return undefined
  }
  const declaredKeys = Object.keys(thresholds)
  for (let i = declaredKeys.length - 1; i >= 0; i -= 1) {
    const key = declaredKeys[i]
    if (
      key !== undefined &&
      thresholds[key] === true &&
      Object.hasOwn(map, key)
    ) {
      const matched = map[key]
      if (matched !== undefined) {
        return matched
      }
    }
  }
  return undefined
}

function pickAxisValue<TValue>(
  landmarkMap: Readonly<Record<string, TValue>> | null | undefined,
  thresholdMap: Readonly<Record<string, TValue>> | null | undefined,
  directionValue: TValue | undefined,
  passedLandmarks: readonly string[],
  thresholds: Readonly<Record<string, boolean>>,
): TValue | undefined {
  if (landmarkMap != null && passedLandmarks.length > 0) {
    const fromLandmark = findLastPassedLandmarkValue(
      landmarkMap,
      passedLandmarks,
    )
    if (fromLandmark !== undefined) {
      return fromLandmark
    }
  }
  if (thresholdMap != null) {
    const fromThreshold = findLastPassedThresholdValue(thresholdMap, thresholds)
    if (fromThreshold !== undefined) {
      return fromThreshold
    }
  }
  return directionValue
}

/**
 * Deterministic visual & visibility axis resolution with strict precedence:
 * `landmarks -> thresholds -> scrollingDown/Up -> scrolled -> atTop`.
 */
export function resolveBarVisualAxes(
  tier: CompiledBarTier,
  scroll: BarScrollResolutionInput,
): ResolvedBarVisualAxes {
  const baseState = scroll.scrolled ? tier.scrolled : tier.atTop
  const directionAxes =
    scroll.direction === "down"
      ? tier.scrollingDownAxes
      : scroll.direction === "up"
        ? tier.scrollingUpAxes
        : null

  const activeLandmarks =
    scroll.passedLandmarks.length > 0 ? tier.landmarkAxes : null
  const activeThresholds = tier.thresholdAxes

  if (
    activeLandmarks === null &&
    activeThresholds === null &&
    directionAxes === null
  ) {
    return baseState
  }

  let hasOverride = false
  const overrides = mapVisualAxes<"directional">((key) => {
    const picked = pickAxisValue(
      activeLandmarks?.[key],
      activeThresholds?.[key],
      directionAxes?.[key],
      scroll.passedLandmarks,
      scroll.thresholds,
    )
    if (picked !== undefined) {
      hasOverride = true
    }
    return picked
  })

  if (!hasOverride) {
    return baseState
  }

  const baseExplicit = scroll.scrolled
    ? tier.scrolledExplicit
    : tier.atTopExplicit
  const baseRequestedEdgeOffset = scroll.scrolled
    ? tier.scrolledRequestedEdgeOffset
    : tier.atTopRequestedEdgeOffset

  return normalizeBarVisualState({
    edge: tier.edge,
    behavior: tier.behavior,
    flow: tier.flow,
    railMode: tier.railMode,
    chrome: overrides.chrome ?? baseState.chrome,
    fill: overrides.fill ?? baseState.fill,
    border: overrides.border ?? baseState.border,
    shadow: overrides.shadow ?? baseState.shadow,
    edgeOffset: overrides.edgeOffset ?? baseRequestedEdgeOffset,
    density: overrides.density ?? baseState.density,
    itemDisplay: overrides.itemDisplay ?? baseState.itemDisplay,
    visibility: overrides.visibility ?? baseState.visibility,
    hasExplicitChrome: overrides.chrome !== undefined || baseExplicit.chrome,
    hasExplicitShadow: overrides.shadow !== undefined || baseExplicit.shadow,
    hasExplicitEdgeOffset:
      overrides.edgeOffset !== undefined || baseExplicit.edgeOffset,
    hasExplicitVisibility:
      overrides.visibility !== undefined || baseExplicit.visibility,
  })
}
