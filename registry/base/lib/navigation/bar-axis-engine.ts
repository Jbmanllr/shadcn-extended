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
  isDevEnvironment,
  warnDevOnce,
  warnUnknownResponsiveConfig,
  type CompiledBreakpointTable,
} from "@/lib/responsive-engine"

export type BarPreset =
  "solid" | "glass" | "morph-pill" | "floating-pill" | "minimal" | "rail"

export type BarBehavior =
  "static" | "pinned" | "retractable" | "minimizable" | "toggleable"

export type BarFlow = "inline" | "overlay"
export type BarChrome = "full" | "contained" | "pill"
export type BarFill = "transparent" | "solid" | "glass"
export type BarBorder = "none" | "hairline"
export type BarShadow = "none" | "sm" | "md"
export type BarEdgeOffset = "none" | "sm" | "md"
export type BarDensity = "xs" | "sm" | "md" | "lg"
export type BarItemDisplay = "icon-label" | "stacked" | "icon" | "label"
export type BarRailMode = "icon" | "collapsed" | "expanded"
export type BarVisibility = "visible" | "retracted" | "minimized" | "auto"
export type BarLandmark = "navigation" | "banner" | "none"
export type BarKeyboardBehavior = "hide" | "lift" | "none"
export type BarToggleableScrollBehavior =
  "pinned" | "retractable" | "minimizable"
export type BarOrientation = "horizontal" | "vertical"
export type BarPopupSide = "top" | "bottom" | "left" | "right"
export type BarScrollDirection = "idle" | "up" | "down"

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

export type BarBehaviorForEdge<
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

export type BarFlowForEdge<TEffectiveEdge, TBehavior = undefined> = [
  TBehavior,
] extends ["toggleable"]
  ? "overlay"
  : [TEffectiveEdge] extends ["bottom"]
    ? "overlay"
    : BarFlow

export type BarChromeForEdge<TEffectiveEdge> = [TEffectiveEdge] extends ["top"]
  ? BarChrome
  : [TEffectiveEdge] extends ["bottom" | "left" | "right"]
    ? "full" | "pill"
    : BarChrome

export type BarVisibilityForEdge<TEffectiveEdge> = [TEffectiveEdge] extends [
  "bottom",
]
  ? BarVisibility
  : [TEffectiveEdge] extends ["top" | "left" | "right"]
    ? "visible" | "retracted" | "auto"
    : BarVisibility

export type BarRailModeForEdge<
  TEffectiveEdge,
  TBreakpoint extends string = Breakpoint,
> = [TEffectiveEdge] extends ["top" | "bottom"]
  ? never
  : BarBreakpointValue<BarRailMode, TBreakpoint>

export type BarKeyboardBehaviorForEdge<TEffectiveEdge> = [
  TEffectiveEdge,
] extends ["top" | "left" | "right"]
  ? never
  : BarKeyboardBehavior

export type BarScrollBehaviorForEdge<TEffectiveEdge> = [
  TEffectiveEdge,
] extends ["top" | "left" | "right"]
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

export interface UntypedBarAxisConfigInput {
  readonly edge?: BarBreakpointValue<EdgeDirection, string> | undefined
  readonly preset?: BarBreakpointValue<BarPreset, string> | undefined
  readonly behavior?: BarBreakpointValue<BarBehavior, string> | undefined
  readonly flow?: BarBreakpointValue<BarFlow, string> | undefined
  readonly chrome?:
    BarVisualAxisValue<BarChrome, string, string, string> | undefined
  readonly fill?:
    BarVisualAxisValue<BarFill, string, string, string> | undefined
  readonly border?:
    BarVisualAxisValue<BarBorder, string, string, string> | undefined
  readonly shadow?:
    BarVisualAxisValue<BarShadow, string, string, string> | undefined
  readonly edgeOffset?:
    BarVisualAxisValue<BarEdgeOffset, string, string, string> | undefined
  readonly density?:
    BarVisualAxisValue<BarDensity, string, string, string> | undefined
  readonly itemDisplay?:
    BarVisualAxisValue<BarItemDisplay, string, string, string> | undefined
  readonly visibility?:
    BarVisualAxisValue<BarVisibility, string, string, string> | undefined
  readonly railMode?: BarBreakpointValue<BarRailMode, string> | undefined
  readonly scrollBehavior?: BarToggleableScrollBehavior | undefined
  readonly keyboardBehavior?: BarKeyboardBehavior | undefined
}

export interface ResolvedBarVisualAxes {
  readonly chrome: BarChrome
  readonly fill: BarFill
  readonly border: BarBorder
  readonly shadow: BarShadow
  readonly edgeOffset: BarEdgeOffset
  readonly density: BarDensity | undefined
  readonly itemDisplay: BarItemDisplay
  readonly visibility: BarVisibility
}

export interface BarPresetVisualDefaults {
  readonly chrome: BarChrome
  readonly fill: BarFill
  readonly border: BarBorder
  readonly shadow: BarShadow
  readonly edgeOffset: BarEdgeOffset
  readonly density: BarDensity | undefined
}

export interface BarPresetDefinition {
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

export interface CompiledBarNamedAxes {
  readonly chrome: Readonly<Record<string, BarChrome>> | null
  readonly fill: Readonly<Record<string, BarFill>> | null
  readonly border: Readonly<Record<string, BarBorder>> | null
  readonly shadow: Readonly<Record<string, BarShadow>> | null
  readonly edgeOffset: Readonly<Record<string, BarEdgeOffset>> | null
  readonly density: Readonly<Record<string, BarDensity>> | null
  readonly itemDisplay: Readonly<Record<string, BarItemDisplay>> | null
  readonly visibility: Readonly<Record<string, BarVisibility>> | null
}

export interface CompiledBarDirectionalAxes {
  readonly chrome: BarChrome | undefined
  readonly fill: BarFill | undefined
  readonly border: BarBorder | undefined
  readonly shadow: BarShadow | undefined
  readonly edgeOffset: BarEdgeOffset | undefined
  readonly density: BarDensity | undefined
  readonly itemDisplay: BarItemDisplay | undefined
  readonly visibility: BarVisibility | undefined
}

export interface CompiledBarTier {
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
  readonly maxScrollEdgeOffset: BarEdgeOffset
  readonly tierUsesGlass: boolean
  readonly tierUsesDirection: boolean
  readonly hasThresholds: boolean
  readonly hasLandmarks: boolean
  readonly scrollingDownAxes: CompiledBarDirectionalAxes | null
  readonly scrollingUpAxes: CompiledBarDirectionalAxes | null
  readonly thresholdAxes: CompiledBarNamedAxes | null
  readonly landmarkAxes: CompiledBarNamedAxes | null
  readonly atTopExplicit: ExplicitBarVisualFlags
  readonly scrolledExplicit: ExplicitBarVisualFlags
}

export type CompiledBarTable<
  TBreakpoints extends Readonly<Record<string, string>> =
    typeof responsiveBreakpoints,
> = CompiledBreakpointTable<CompiledBarTier, TBreakpoints>

export interface BarScrollResolutionInput {
  readonly scrolled: boolean
  readonly direction: BarScrollDirection
  readonly thresholds: Readonly<Record<string, boolean>>
  readonly passedLandmarks: readonly string[]
}

export interface BarEdgeOffsetTokenOptions {
  readonly edge: EdgeDirection
  readonly behavior: BarBehavior
  readonly open: boolean
  readonly trackDensity: BarDensity | undefined
  readonly railMode: BarRailMode | undefined
  readonly maxScrollEdgeOffset: BarEdgeOffset
  readonly safeArea: boolean
}

export const BAR_PRESET_DEFINITIONS: Readonly<
  Record<BarPreset, BarPresetDefinition>
> = Object.freeze({
  solid: Object.freeze({
    behavior: "pinned",
    flow: "inline",
    atTop: Object.freeze({
      chrome: "full",
      fill: "solid",
      border: "hairline",
      shadow: "none",
      edgeOffset: "none",
      density: undefined,
    }),
    scrolled: Object.freeze({
      chrome: "full",
      fill: "solid",
      border: "hairline",
      shadow: "sm",
      edgeOffset: "none",
      density: undefined,
    }),
  }),
  glass: Object.freeze({
    behavior: "pinned",
    flow: "inline",
    atTop: Object.freeze({
      chrome: "full",
      fill: "glass",
      border: "hairline",
      shadow: "none",
      edgeOffset: "none",
      density: undefined,
    }),
    scrolled: Object.freeze({
      chrome: "full",
      fill: "glass",
      border: "hairline",
      shadow: "sm",
      edgeOffset: "none",
      density: undefined,
    }),
  }),
  "morph-pill": Object.freeze({
    behavior: "pinned",
    flow: "overlay",
    atTop: Object.freeze({
      chrome: "full",
      fill: "transparent",
      border: "none",
      shadow: "none",
      edgeOffset: "none",
      density: undefined,
    }),
    scrolled: Object.freeze({
      chrome: "pill",
      fill: "glass",
      border: "hairline",
      shadow: "md",
      edgeOffset: "md",
      density: undefined,
    }),
  }),
  "floating-pill": Object.freeze({
    behavior: "pinned",
    flow: "overlay",
    atTop: Object.freeze({
      chrome: "pill",
      fill: "glass",
      border: "hairline",
      shadow: "sm",
      edgeOffset: "md",
      density: undefined,
    }),
    scrolled: Object.freeze({
      chrome: "pill",
      fill: "glass",
      border: "hairline",
      shadow: "md",
      edgeOffset: "md",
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
      edgeOffset: "none",
      density: undefined,
    }),
    scrolled: Object.freeze({
      chrome: "full",
      fill: "solid",
      border: "hairline",
      shadow: "none",
      edgeOffset: "none",
      density: undefined,
    }),
  }),
  rail: Object.freeze({
    defaultEdge: "left",
    defaultRailMode: "collapsed",
    behavior: "pinned",
    flow: "inline",
    atTop: Object.freeze({
      chrome: "full",
      fill: "solid",
      border: "hairline",
      shadow: "none",
      edgeOffset: "none",
      density: undefined,
    }),
    scrolled: Object.freeze({
      chrome: "full",
      fill: "solid",
      border: "hairline",
      shadow: "none",
      edgeOffset: "none",
      density: undefined,
    }),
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

const EDGE_VALUES = new Set<EdgeDirection>(["top", "bottom", "left", "right"])
const BAR_BEHAVIOR_VALUES = new Set<BarBehavior>([
  "static",
  "pinned",
  "retractable",
  "minimizable",
  "toggleable",
])
const BAR_FLOW_VALUES = new Set<BarFlow>(["inline", "overlay"])
const BAR_CHROME_VALUES = new Set<BarChrome>(["full", "contained", "pill"])
const BAR_FILL_VALUES = new Set<BarFill>(["transparent", "solid", "glass"])
const BAR_BORDER_VALUES = new Set<BarBorder>(["none", "hairline"])
const BAR_SHADOW_VALUES = new Set<BarShadow>(["none", "sm", "md"])
const BAR_EDGE_OFFSET_VALUES = new Set<BarEdgeOffset>(["none", "sm", "md"])
const BAR_DENSITY_VALUES = new Set<BarDensity>(["xs", "sm", "md", "lg"])
const BAR_ITEM_DISPLAY_VALUES = new Set<BarItemDisplay>([
  "icon-label",
  "stacked",
  "icon",
  "label",
])
const BAR_RAIL_MODE_VALUES = new Set<BarRailMode>([
  "icon",
  "collapsed",
  "expanded",
])
const BAR_VISIBILITY_VALUES = new Set<BarVisibility>([
  "visible",
  "retracted",
  "minimized",
  "auto",
])
const BAR_KEYBOARD_BEHAVIOR_VALUES = new Set<BarKeyboardBehavior>([
  "hide",
  "lift",
  "none",
])

const warnedInvalidBarConfigs = new Set<string>()
const warnedUnknownBarBreakpoints = new Set<string>()
const warnedInvalidBarPresets = new Set<string>()

export function getBarOrientation(edge: EdgeDirection): BarOrientation {
  return EDGE_ORIENTATION[edge]
}

export function getBarPopupSide(edge: EdgeDirection): BarPopupSide {
  return EDGE_POPUP_SIDE[edge]
}

export function getDefaultBarItemDisplay(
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

export function getBarTrackSize(
  edge: EdgeDirection,
  density: BarDensity | undefined,
  railMode: BarRailMode | undefined,
): string {
  if (edge === "left" || edge === "right") {
    const multiplier = RAIL_WIDTH_MULTIPLIER[railMode ?? "collapsed"]
    return `calc(var(--spacing) * ${multiplier})`
  }
  const multiplier = TRACK_HEIGHT_MULTIPLIER[density ?? "md"]
  return `calc(var(--spacing) * ${multiplier})`
}

export function getBarEdgeOffsetValue(edgeOffset: BarEdgeOffset): string {
  const multiplier = EDGE_OFFSET_MULTIPLIER[edgeOffset]
  return multiplier === 0 ? "0px" : `calc(var(--spacing) * ${multiplier})`
}

export function resolveBarSafeArea(
  safeArea: BarSafeAreaConfig | undefined,
  isWindowContainer: boolean,
): Readonly<Record<EdgeDirection, boolean>> {
  const fallback = isWindowContainer
  if (safeArea === undefined) {
    return Object.freeze({
      top: fallback,
      bottom: fallback,
      left: fallback,
      right: fallback,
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
    top: safeArea.top ?? fallback,
    bottom: safeArea.bottom ?? fallback,
    left: safeArea.left ?? fallback,
    right: safeArea.right ?? fallback,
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
    sizeTerm = `var(--navbar-rail-${resolvedRailMode}-width, calc(var(--spacing) * ${sizeMultiplier}))`
  } else {
    const sizeMultiplier = TRACK_HEIGHT_MULTIPLIER[trackDensity ?? "md"]
    sizeTerm = `var(--spacing) * ${sizeMultiplier}`
  }

  const offsetMultiplier = EDGE_OFFSET_MULTIPLIER[maxScrollEdgeOffset]
  const terms = [sizeTerm]

  if (offsetMultiplier > 0 && safeArea) {
    terms.push(
      `max(calc(var(--spacing) * ${offsetMultiplier}), env(safe-area-inset-${edge}, 0px))`,
    )
  } else if (offsetMultiplier > 0) {
    terms.push(`var(--spacing) * ${offsetMultiplier}`)
  } else if (safeArea) {
    terms.push(`env(safe-area-inset-${edge}, 0px)`)
  }

  return `calc(${terms.join(" + ")})`
}

function resolveValidBarPreset(preset: BarPreset): BarPreset {
  if (Object.hasOwn(BAR_PRESET_DEFINITIONS, preset)) {
    return preset
  }
  warnDevOnce(
    warnedInvalidBarPresets,
    String(preset),
    `[shadcn-extended] Unknown Navbar preset "${String(preset)}"; falling back to "solid".`,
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
    const parsed = parseEntry(input[tier])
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
  validValues?: ReadonlySet<TValue>,
): TValue | undefined {
  if (typeof raw !== "string") {
    return undefined
  }
  if (validValues !== undefined && !validValues.has(raw as TValue)) {
    return undefined
  }
  return raw as TValue
}

function resolveBreakpointScalar<TValue extends string>(
  input: BarBreakpointValue<TValue, string> | undefined,
  field: string,
  allTiers: readonly string[],
  breakpoints: Readonly<Record<string, string>>,
  validValues?: ReadonlySet<TValue>,
): ReadonlyMap<string, TValue> {
  return resolveBreakpointAxis<TValue>({
    input,
    field,
    allTiers,
    breakpoints,
    isFlat: (value) => typeof value === "string",
    parseEntry: (raw) => parseAxisValue(raw, validValues),
  })
}

function parseNamedAxisRecord<TValue extends string>(
  raw: unknown,
  validValues: ReadonlySet<TValue>,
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
  validValues: ReadonlySet<TValue>,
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
  input: BarVisualAxisValue<TValue, string, string, string> | undefined,
  field: string,
  allTiers: readonly string[],
  breakpoints: Readonly<Record<string, string>>,
  validValues: ReadonlySet<TValue>,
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
  return visibility
}

function normalizeBarVisualState(params: {
  readonly edge: EdgeDirection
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

function serializeNamedMap(
  map: Readonly<Record<string, string>> | null,
): string {
  if (map === null) {
    return ""
  }
  const keys = Object.keys(map).sort()
  return keys.map((key) => `${key}:${map[key]}`).join(",")
}

function serializeDirectionalAxes(
  axes: CompiledBarDirectionalAxes | null,
): string {
  if (axes === null) {
    return ""
  }
  return [
    axes.chrome ?? "",
    axes.fill ?? "",
    axes.border ?? "",
    axes.shadow ?? "",
    axes.edgeOffset ?? "",
    axes.density ?? "",
    axes.itemDisplay ?? "",
    axes.visibility ?? "",
  ].join("/")
}

function serializeNamedAxes(axes: CompiledBarNamedAxes | null): string {
  if (axes === null) {
    return ""
  }
  return [
    serializeNamedMap(axes.chrome),
    serializeNamedMap(axes.fill),
    serializeNamedMap(axes.border),
    serializeNamedMap(axes.shadow),
    serializeNamedMap(axes.edgeOffset),
    serializeNamedMap(axes.density),
    serializeNamedMap(axes.itemDisplay),
    serializeNamedMap(axes.visibility),
  ].join(";")
}

function serializeVisualAxes(axes: ResolvedBarVisualAxes): string {
  return `${axes.chrome}/${axes.fill}/${axes.border}/${axes.shadow}/${axes.edgeOffset}/${axes.density ?? ""}/${axes.itemDisplay}/${axes.visibility}`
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
    tier.tierUsesGlass ? "1" : "0",
    tier.tierUsesDirection ? "1" : "0",
    tier.maxScrollEdgeOffset,
    serializeDirectionalAxes(tier.scrollingDownAxes),
    serializeDirectionalAxes(tier.scrollingUpAxes),
    serializeNamedAxes(tier.thresholdAxes),
    serializeNamedAxes(tier.landmarkAxes),
  ].join("|")
}

function serializeNormalizedAxis<TValue extends string>(
  axis: NormalizedBarScrollAxis<TValue> | undefined,
): string {
  if (axis === undefined) {
    return ""
  }
  return `${axis.atTop ?? ""}/${axis.scrolled ?? ""}/${axis.scrollingDown ?? ""}/${axis.scrollingUp ?? ""}/${serializeNamedMap(axis.thresholds)}/${serializeNamedMap(axis.landmarks)}`
}

function hasAnyDirectionalAxis(axes: CompiledBarDirectionalAxes): boolean {
  return (
    axes.chrome !== undefined ||
    axes.fill !== undefined ||
    axes.border !== undefined ||
    axes.shadow !== undefined ||
    axes.edgeOffset !== undefined ||
    axes.density !== undefined ||
    axes.itemDisplay !== undefined ||
    axes.visibility !== undefined
  )
}

function hasAnyNamedAxis(axes: CompiledBarNamedAxes): boolean {
  return (
    axes.chrome !== null ||
    axes.fill !== null ||
    axes.border !== null ||
    axes.shadow !== null ||
    axes.edgeOffset !== null ||
    axes.density !== null ||
    axes.itemDisplay !== null ||
    axes.visibility !== null
  )
}

type AnyCompiledBarTable = CompiledBarTable<Readonly<Record<string, string>>>

const compiledBarTableCache = createBreakpointConfigCache<AnyCompiledBarTable>()

function buildCompiledBarTier(params: {
  readonly edgeOverride: EdgeDirection | undefined
  readonly preset: BarPreset
  readonly behaviorOverride: BarBehavior | undefined
  readonly flowOverride: BarFlow | undefined
  readonly railModeOverride: BarRailMode | undefined
  readonly scrollBehaviorOverride: BarToggleableScrollBehavior | undefined
  readonly keyboardBehaviorOverride: BarKeyboardBehavior | undefined
  readonly hasAnyBottomTier: boolean
  readonly hasAnyToggleableTier: boolean
  readonly chromeOverride: NormalizedBarScrollAxis<BarChrome> | undefined
  readonly fillOverride: NormalizedBarScrollAxis<BarFill> | undefined
  readonly borderOverride: NormalizedBarScrollAxis<BarBorder> | undefined
  readonly shadowOverride: NormalizedBarScrollAxis<BarShadow> | undefined
  readonly edgeOffsetOverride:
    NormalizedBarScrollAxis<BarEdgeOffset> | undefined
  readonly densityOverride: NormalizedBarScrollAxis<BarDensity> | undefined
  readonly itemDisplayOverride:
    NormalizedBarScrollAxis<BarItemDisplay> | undefined
  readonly visibilityOverride:
    NormalizedBarScrollAxis<BarVisibility> | undefined
}): CompiledBarTier {
  const resolvedPreset = resolveValidBarPreset(params.preset)
  const baseDef = BAR_PRESET_DEFINITIONS[resolvedPreset]
  const edge: EdgeDirection =
    params.edgeOverride ?? baseDef.defaultEdge ?? "top"
  const orientation = getBarOrientation(edge)
  const popupSide = getBarPopupSide(edge)

  let behavior = params.behaviorOverride ?? baseDef.behavior
  const hasExplicitBehavior = params.behaviorOverride !== undefined
  let flow = params.flowOverride ?? baseDef.flow
  const hasExplicitFlow = params.flowOverride !== undefined

  // Normalize flow first (bottom & toggleable force overlay)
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

  // Normalize behavior against edge & flow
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

  // Normalize scrollBehavior (only meaningful when behavior === "toggleable")
  let scrollBehavior: BarToggleableScrollBehavior = "pinned"
  if (params.scrollBehaviorOverride !== undefined) {
    if (behavior !== "toggleable") {
      if (!params.hasAnyToggleableTier) {
        warnConfigMismatch(
          `scrollBehavior:non-toggleable:${behavior}`,
          `Navbar ignored \`scrollBehavior="${params.scrollBehaviorOverride}"\` because \`scrollBehavior\` applies only when \`behavior="toggleable"\`.`,
        )
      }
    } else if (
      params.scrollBehaviorOverride === "minimizable" &&
      edge !== "bottom"
    ) {
      warnConfigMismatch(
        `scrollBehavior:minimizable:${edge}`,
        `Navbar normalized \`scrollBehavior="minimizable"\` to \`"pinned"\` because \`"minimizable"\` is exclusive to \`edge="bottom"\`.`,
      )
    } else {
      scrollBehavior = params.scrollBehaviorOverride
    }
  }

  let keyboardBehavior: BarKeyboardBehavior = "none"
  if (edge === "bottom") {
    keyboardBehavior =
      parseAxisValue(
        params.keyboardBehaviorOverride,
        BAR_KEYBOARD_BEHAVIOR_VALUES,
      ) ?? "hide"
  } else if (
    params.keyboardBehaviorOverride !== undefined &&
    !params.hasAnyBottomTier
  ) {
    warnConfigMismatch(
      `keyboardBehavior:non-bottom:${edge}:${params.keyboardBehaviorOverride}`,
      `Navbar ignored \`keyboardBehavior="${params.keyboardBehaviorOverride}"\` because virtual-keyboard behavior applies only on \`edge="bottom"\` (received \`edge="${edge}"\`).`,
    )
  }

  const rawAtTopChrome = params.chromeOverride?.atTop ?? baseDef.atTop.chrome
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

  const atTopExplicit: ExplicitBarVisualFlags = Object.freeze({
    chrome: params.chromeOverride?.atTop !== undefined,
    shadow: params.shadowOverride?.atTop !== undefined,
    edgeOffset: params.edgeOffsetOverride?.atTop !== undefined,
    visibility: params.visibilityOverride?.atTop !== undefined,
  })
  const scrolledExplicit: ExplicitBarVisualFlags = Object.freeze({
    chrome: params.chromeOverride?.scrolled !== undefined,
    shadow: params.shadowOverride?.scrolled !== undefined,
    edgeOffset: params.edgeOffsetOverride?.scrolled !== undefined,
    visibility: params.visibilityOverride?.scrolled !== undefined,
  })

  const atTop = normalizeBarVisualState({
    edge,
    flow,
    railMode,
    chrome: params.chromeOverride?.atTop ?? baseDef.atTop.chrome,
    fill: params.fillOverride?.atTop ?? baseDef.atTop.fill,
    border: params.borderOverride?.atTop ?? baseDef.atTop.border,
    shadow: params.shadowOverride?.atTop ?? baseDef.atTop.shadow,
    edgeOffset: params.edgeOffsetOverride?.atTop,
    density: params.densityOverride?.atTop ?? baseDef.atTop.density,
    itemDisplay: params.itemDisplayOverride?.atTop,
    visibility: params.visibilityOverride?.atTop ?? "auto",
    hasExplicitChrome: atTopExplicit.chrome,
    hasExplicitShadow: atTopExplicit.shadow,
    hasExplicitEdgeOffset: atTopExplicit.edgeOffset,
    hasExplicitVisibility: atTopExplicit.visibility,
  })

  const scrolled = normalizeBarVisualState({
    edge,
    flow,
    railMode,
    chrome: params.chromeOverride?.scrolled ?? baseDef.scrolled.chrome,
    fill: params.fillOverride?.scrolled ?? baseDef.scrolled.fill,
    border: params.borderOverride?.scrolled ?? baseDef.scrolled.border,
    shadow: params.shadowOverride?.scrolled ?? baseDef.scrolled.shadow,
    edgeOffset: params.edgeOffsetOverride?.scrolled,
    density: params.densityOverride?.scrolled ?? baseDef.scrolled.density,
    itemDisplay: params.itemDisplayOverride?.scrolled,
    visibility: params.visibilityOverride?.scrolled ?? "auto",
    hasExplicitChrome: scrolledExplicit.chrome,
    hasExplicitShadow: scrolledExplicit.shadow,
    hasExplicitEdgeOffset: scrolledExplicit.edgeOffset,
    hasExplicitVisibility: scrolledExplicit.visibility,
  })

  const rawScrollingDown: CompiledBarDirectionalAxes = Object.freeze({
    chrome: params.chromeOverride?.scrollingDown,
    fill: params.fillOverride?.scrollingDown,
    border: params.borderOverride?.scrollingDown,
    shadow: params.shadowOverride?.scrollingDown,
    edgeOffset: params.edgeOffsetOverride?.scrollingDown,
    density: params.densityOverride?.scrollingDown,
    itemDisplay: params.itemDisplayOverride?.scrollingDown,
    visibility: params.visibilityOverride?.scrollingDown,
  })
  const scrollingDownAxes = hasAnyDirectionalAxis(rawScrollingDown)
    ? rawScrollingDown
    : null

  const rawScrollingUp: CompiledBarDirectionalAxes = Object.freeze({
    chrome: params.chromeOverride?.scrollingUp,
    fill: params.fillOverride?.scrollingUp,
    border: params.borderOverride?.scrollingUp,
    shadow: params.shadowOverride?.scrollingUp,
    edgeOffset: params.edgeOffsetOverride?.scrollingUp,
    density: params.densityOverride?.scrollingUp,
    itemDisplay: params.itemDisplayOverride?.scrollingUp,
    visibility: params.visibilityOverride?.scrollingUp,
  })
  const scrollingUpAxes = hasAnyDirectionalAxis(rawScrollingUp)
    ? rawScrollingUp
    : null

  const rawThresholdAxes: CompiledBarNamedAxes = Object.freeze({
    chrome: params.chromeOverride?.thresholds ?? null,
    fill: params.fillOverride?.thresholds ?? null,
    border: params.borderOverride?.thresholds ?? null,
    shadow: params.shadowOverride?.thresholds ?? null,
    edgeOffset: params.edgeOffsetOverride?.thresholds ?? null,
    density: params.densityOverride?.thresholds ?? null,
    itemDisplay: params.itemDisplayOverride?.thresholds ?? null,
    visibility: params.visibilityOverride?.thresholds ?? null,
  })
  const hasThresholds = hasAnyNamedAxis(rawThresholdAxes)
  const thresholdAxes = hasThresholds ? rawThresholdAxes : null

  const rawLandmarkAxes: CompiledBarNamedAxes = Object.freeze({
    chrome: params.chromeOverride?.landmarks ?? null,
    fill: params.fillOverride?.landmarks ?? null,
    border: params.borderOverride?.landmarks ?? null,
    shadow: params.shadowOverride?.landmarks ?? null,
    edgeOffset: params.edgeOffsetOverride?.landmarks ?? null,
    density: params.densityOverride?.landmarks ?? null,
    itemDisplay: params.itemDisplayOverride?.landmarks ?? null,
    visibility: params.visibilityOverride?.landmarks ?? null,
  })
  const hasLandmarks = hasAnyNamedAxis(rawLandmarkAxes)
  const landmarkAxes = hasLandmarks ? rawLandmarkAxes : null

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

  let maxScrollOffset = maxEdgeOffset(atTop.edgeOffset, scrolled.edgeOffset)
  const inspectChromeForMaxOffset = (value: BarChrome | undefined): void => {
    if (value === "pill") {
      maxScrollOffset = maxEdgeOffset(maxScrollOffset, "md")
    }
  }
  const inspectOffsetForMaxOffset = (
    value: BarEdgeOffset | undefined,
  ): void => {
    if (value !== undefined) {
      maxScrollOffset = maxEdgeOffset(maxScrollOffset, value)
    }
  }

  inspectChromeForMaxOffset(scrollingDownAxes?.chrome)
  inspectChromeForMaxOffset(scrollingUpAxes?.chrome)
  inspectOffsetForMaxOffset(scrollingDownAxes?.edgeOffset)
  inspectOffsetForMaxOffset(scrollingUpAxes?.edgeOffset)

  for (const namedAxes of [thresholdAxes, landmarkAxes]) {
    if (namedAxes?.chrome) {
      for (const value of Object.values(namedAxes.chrome)) {
        inspectChromeForMaxOffset(value)
      }
    }
    if (namedAxes?.edgeOffset) {
      for (const value of Object.values(namedAxes.edgeOffset)) {
        inspectOffsetForMaxOffset(value)
      }
    }
  }

  return Object.freeze({
    edge,
    orientation,
    popupSide,
    preset: resolvedPreset,
    behavior,
    flow,
    railMode,
    scrollBehavior,
    keyboardBehavior,
    atTop,
    scrolled,
    trackDensity: atTop.density,
    maxScrollEdgeOffset: maxScrollOffset,
    tierUsesGlass,
    tierUsesDirection,
    hasThresholds,
    hasLandmarks,
    scrollingDownAxes,
    scrollingUpAxes,
    thresholdAxes,
    landmarkAxes,
    atTopExplicit,
    scrolledExplicit,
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
  config?: ResponsiveConfig<TBreakpoints>,
): CompiledBarTable<TBreakpoints>
export function compileBarTable(
  input: UntypedBarAxisConfigInput,
  config: ResponsiveConfig<Readonly<Record<string, string>>> = responsiveConfig,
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
    EDGE_VALUES,
  )
  const presetByTier = resolveBreakpointScalar(
    input.preset,
    "preset",
    allTiers,
    config.breakpoints,
  )
  const behaviorByTier = resolveBreakpointScalar(
    input.behavior,
    "behavior",
    allTiers,
    config.breakpoints,
    BAR_BEHAVIOR_VALUES,
  )
  const flowByTier = resolveBreakpointScalar(
    input.flow,
    "flow",
    allTiers,
    config.breakpoints,
    BAR_FLOW_VALUES,
  )
  const railModeByTier = resolveBreakpointScalar(
    input.railMode,
    "railMode",
    allTiers,
    config.breakpoints,
    BAR_RAIL_MODE_VALUES,
  )
  const chromeByTier = resolveBreakpointVisualAxis(
    input.chrome,
    "chrome",
    allTiers,
    config.breakpoints,
    BAR_CHROME_VALUES,
  )
  const fillByTier = resolveBreakpointVisualAxis(
    input.fill,
    "fill",
    allTiers,
    config.breakpoints,
    BAR_FILL_VALUES,
  )
  const borderByTier = resolveBreakpointVisualAxis(
    input.border,
    "border",
    allTiers,
    config.breakpoints,
    BAR_BORDER_VALUES,
  )
  const shadowByTier = resolveBreakpointVisualAxis(
    input.shadow,
    "shadow",
    allTiers,
    config.breakpoints,
    BAR_SHADOW_VALUES,
  )
  const edgeOffsetByTier = resolveBreakpointVisualAxis(
    input.edgeOffset,
    "edgeOffset",
    allTiers,
    config.breakpoints,
    BAR_EDGE_OFFSET_VALUES,
  )
  const densityByTier = resolveBreakpointVisualAxis(
    input.density,
    "density",
    allTiers,
    config.breakpoints,
    BAR_DENSITY_VALUES,
  )
  const itemDisplayByTier = resolveBreakpointVisualAxis(
    input.itemDisplay,
    "itemDisplay",
    allTiers,
    config.breakpoints,
    BAR_ITEM_DISPLAY_VALUES,
  )
  const visibilityByTier = resolveBreakpointVisualAxis(
    input.visibility,
    "visibility",
    allTiers,
    config.breakpoints,
    BAR_VISIBILITY_VALUES,
  )

  let cacheKey = `sb=${input.scrollBehavior ?? ""};kb=${input.keyboardBehavior ?? ""};`
  let hasAnyBottomTier = false
  let hasAnyToggleableTier = false
  for (const tier of allTiers) {
    const tierPreset = resolveValidBarPreset(presetByTier.get(tier) ?? "solid")
    const effectiveTierEdge =
      edgeByTier.get(tier) ??
      BAR_PRESET_DEFINITIONS[tierPreset].defaultEdge ??
      "top"
    if (effectiveTierEdge === "bottom") {
      hasAnyBottomTier = true
    }
    const effectiveTierBehavior =
      behaviorByTier.get(tier) ?? BAR_PRESET_DEFINITIONS[tierPreset].behavior
    if (effectiveTierBehavior === "toggleable") {
      hasAnyToggleableTier = true
    }
    cacheKey +=
      `${tier}=` +
      `${edgeByTier.get(tier) ?? ""},` +
      `${presetByTier.get(tier) ?? "solid"},` +
      `${behaviorByTier.get(tier) ?? ""},` +
      `${flowByTier.get(tier) ?? ""},` +
      `${railModeByTier.get(tier) ?? ""},` +
      `${serializeNormalizedAxis(chromeByTier.get(tier))},` +
      `${serializeNormalizedAxis(fillByTier.get(tier))},` +
      `${serializeNormalizedAxis(borderByTier.get(tier))},` +
      `${serializeNormalizedAxis(shadowByTier.get(tier))},` +
      `${serializeNormalizedAxis(edgeOffsetByTier.get(tier))},` +
      `${serializeNormalizedAxis(densityByTier.get(tier))},` +
      `${serializeNormalizedAxis(itemDisplayByTier.get(tier))},` +
      `${serializeNormalizedAxis(visibilityByTier.get(tier))};`
  }

  const cached = compiledBarTableCache.get(config, cacheKey)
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
      scrollBehaviorOverride: input.scrollBehavior,
      keyboardBehaviorOverride: input.keyboardBehavior,
      hasAnyBottomTier,
      hasAnyToggleableTier,
      chromeOverride: chromeByTier.get(tier),
      fillOverride: fillByTier.get(tier),
      borderOverride: borderByTier.get(tier),
      shadowOverride: shadowByTier.get(tier),
      edgeOffsetOverride: edgeOffsetByTier.get(tier),
      densityOverride: densityByTier.get(tier),
      itemDisplayOverride: itemDisplayByTier.get(tier),
      visibilityOverride: visibilityByTier.get(tier),
    })

  const baseTier = buildForTier("base")

  const compiled = compileBreakpointCascade<CompiledBarTier>({
    allTiers,
    fallbackValue: baseTier,
    getExplicitValue: (tier) =>
      tier === "base" ? baseTier : buildForTier(tier),
    getValueKey: serializeCompiledTier,
  })

  compiledBarTableCache.set(config, cacheKey, compiled)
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

  const checkLandmarks =
    tier.hasLandmarks &&
    tier.landmarkAxes !== null &&
    scroll.passedLandmarks.length > 0
  const checkThresholds = tier.hasThresholds && tier.thresholdAxes !== null

  if (!checkLandmarks && !checkThresholds && directionAxes === null) {
    return baseState
  }

  const pickAxis = <TKey extends keyof CompiledBarNamedAxes>(
    key: TKey,
  ): NonNullable<CompiledBarDirectionalAxes[TKey]> | undefined => {
    if (checkLandmarks && tier.landmarkAxes !== null) {
      const fromLandmark = findLastPassedLandmarkValue(
        tier.landmarkAxes[key] as Readonly<Record<string, unknown>> | null,
        scroll.passedLandmarks,
      )
      if (fromLandmark !== undefined) {
        return fromLandmark as NonNullable<CompiledBarDirectionalAxes[TKey]>
      }
    }
    if (checkThresholds && tier.thresholdAxes !== null) {
      const fromThreshold = findLastPassedThresholdValue(
        tier.thresholdAxes[key] as Readonly<Record<string, unknown>> | null,
        scroll.thresholds,
      )
      if (fromThreshold !== undefined) {
        return fromThreshold as NonNullable<CompiledBarDirectionalAxes[TKey]>
      }
    }
    if (directionAxes !== null) {
      const fromDirection = directionAxes[key]
      if (fromDirection !== undefined) {
        return fromDirection as NonNullable<CompiledBarDirectionalAxes[TKey]>
      }
    }
    return undefined
  }

  const overrideChrome = pickAxis("chrome")
  const overrideFill = pickAxis("fill")
  const overrideBorder = pickAxis("border")
  const overrideShadow = pickAxis("shadow")
  const overrideEdgeOffset = pickAxis("edgeOffset")
  const overrideDensity = pickAxis("density")
  const overrideItemDisplay = pickAxis("itemDisplay")
  const overrideVisibility = pickAxis("visibility")

  if (
    overrideChrome === undefined &&
    overrideFill === undefined &&
    overrideBorder === undefined &&
    overrideShadow === undefined &&
    overrideEdgeOffset === undefined &&
    overrideDensity === undefined &&
    overrideItemDisplay === undefined &&
    overrideVisibility === undefined
  ) {
    return baseState
  }

  const baseExplicit = scroll.scrolled
    ? tier.scrolledExplicit
    : tier.atTopExplicit

  return normalizeBarVisualState({
    edge: tier.edge,
    flow: tier.flow,
    railMode: tier.railMode,
    chrome: overrideChrome ?? baseState.chrome,
    fill: overrideFill ?? baseState.fill,
    border: overrideBorder ?? baseState.border,
    shadow: overrideShadow ?? baseState.shadow,
    edgeOffset:
      overrideEdgeOffset ??
      (baseExplicit.edgeOffset ? baseState.edgeOffset : undefined),
    density: overrideDensity ?? baseState.density,
    itemDisplay: overrideItemDisplay ?? baseState.itemDisplay,
    visibility: overrideVisibility ?? baseState.visibility,
    hasExplicitChrome: overrideChrome !== undefined || baseExplicit.chrome,
    hasExplicitShadow: overrideShadow !== undefined || baseExplicit.shadow,
    hasExplicitEdgeOffset:
      overrideEdgeOffset !== undefined || baseExplicit.edgeOffset,
    hasExplicitVisibility:
      overrideVisibility !== undefined || baseExplicit.visibility,
  })
}
