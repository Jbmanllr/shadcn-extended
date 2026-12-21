import type {
  BarBehavior,
  BarBorder,
  BarBreakpointValue,
  BarChrome,
  BarDensity,
  BarEdgeOffset,
  BarFill,
  BarFlow,
  BarItemDisplay,
  BarKeyboardBehavior,
  BarLandmark,
  BarPreset,
  BarRailMode,
  BarScrollAxisMap,
  BarShadow,
  BarVisibility,
  BarVisualAxisValue,
  NavIndicatorActivePolicy,
  NavbarProviderProps,
} from "@/components/ui/shadcn-extended/navbar"
import type { Breakpoint, EdgeDirection } from "@/lib/responsive-config"

export type PlaygroundDockCorner =
  "bottom-right" | "top-right" | "bottom-left" | "top-left"

export type PlaygroundLandmark = "hero" | "pricing"
export type ScrollContainerChoice = "window" | "custom"
export type SectionId = "hero" | "features" | "pricing" | "footer"
export type SectionLinkIconId = "home" | "layers" | "credit-card" | "bell"
export type ContainerSizeChoice = "default" | "tall" | "narrow"
export type NavigationChoice =
  "links" | "responsive-menu" | "stock-menu" | "tooltips"
export type SiblingAccessoryChoice = "trailing" | "leading" | "above" | "below"
export type AccessoryChoice = "none" | SiblingAccessoryChoice | "rail-fab"

const SCENARIO_IDS = [
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "11",
  "12",
  "13",
  "14",
] as const

export type ScenarioId = (typeof SCENARIO_IDS)[number]

export type PlaygroundMode = "workbench" | "scenarios"
export type ResponsiveEdgeChoice = "static" | "bottom-left" | "bottom-top"
export type VisibilityRuleChoice =
  | "auto"
  | "reveal-scrolled"
  | "retract-pricing"
  | "directional"
  | "threshold-240"
export type WorkbenchThreshold = "compact"
export type PresetOr<T extends string> = "preset" | T
export type AutoOr<T extends string> = "auto" | T
export type DensityChoice = "neutral" | BarDensity
export type ScrollPhaseScope = "both" | "atTop" | "scrolled"

type WorkbenchVisual<T> =
  | BarVisualAxisValue<T, Breakpoint, WorkbenchThreshold, PlaygroundLandmark>
  | undefined

export interface SectionLinkDescriptor {
  readonly value: SectionId
  readonly label: string
  readonly icon: SectionLinkIconId
  readonly badgeCount?: number
  readonly badgeDot?: boolean
  readonly badgeSrLabel?: string
}

export const SECTION_LINKS: readonly SectionLinkDescriptor[] = [
  { value: "hero", label: "Overview", icon: "home" },
  { value: "features", label: "Architecture", icon: "layers" },
  {
    value: "pricing",
    label: "Pricing",
    icon: "credit-card",
    badgeCount: 3,
    badgeSrLabel: "3 pricing updates",
  },
  {
    value: "footer",
    label: "Runway",
    icon: "bell",
    badgeDot: true,
    badgeSrLabel: "Unread status notes",
  },
] as const

export interface PlaygroundDockCornerOptions {
  readonly dir?: "ltr" | "rtl"
}

export function getPlaygroundDockCorner(
  edge: EdgeDirection,
  options?: PlaygroundDockCornerOptions,
): PlaygroundDockCorner {
  const isRtl = options?.dir === "rtl"
  if (edge === "bottom") {
    return isRtl ? "top-left" : "top-right"
  }
  if (edge === "top") {
    return isRtl ? "bottom-left" : "bottom-right"
  }
  return edge === "right" ? "bottom-left" : "bottom-right"
}

export interface AxisOverrides {
  readonly behavior: PresetOr<BarBehavior>
  readonly flow: PresetOr<BarFlow>
  readonly chrome: PresetOr<BarChrome>
  readonly fill: PresetOr<BarFill>
  readonly border: PresetOr<BarBorder>
  readonly shadow: PresetOr<BarShadow>
  readonly edgeOffset: PresetOr<BarEdgeOffset>
}

export type AxisOverrideKey = keyof AxisOverrides

export interface WorkbenchConfig {
  readonly edge: EdgeDirection
  readonly responsiveEdge: ResponsiveEdgeChoice
  readonly preset: BarPreset
  readonly breakpointCascade: boolean
  readonly scrollPhaseScope: ScrollPhaseScope
  readonly overrides: AxisOverrides
  readonly pricingLandmarkShift: boolean
  readonly visibilityRule: VisibilityRuleChoice
  readonly itemDisplay: AutoOr<BarItemDisplay>
  readonly railMode: AutoOr<BarRailMode>
  readonly landmark: BarLandmark
  readonly keyboardBehavior: BarKeyboardBehavior
  readonly containerSize: ContainerSizeChoice
  readonly densityChoice: DensityChoice
  readonly scrollMorphDensity: boolean
  readonly scrollContainer: ScrollContainerChoice
  readonly accessoryChoice: AccessoryChoice
  readonly navigationKind: NavigationChoice
  readonly indicatorEnabled: boolean
  readonly customIndicator: boolean
  readonly activePolicy: AutoOr<NavIndicatorActivePolicy>
}

export const WORKBENCH_THRESHOLDS = {
  compact: { enter: 240, exit: 180 },
} as const

const SCROLL_MORPH_DENSITY = {
  atTop: "lg",
  scrolled: "sm",
} as const satisfies BarScrollAxisMap<
  BarDensity,
  WorkbenchThreshold,
  PlaygroundLandmark
>

const WORKBENCH_TOP_AUTO_ITEM_DISPLAY = {
  base: "icon",
  md: "icon-label",
} as const

const WORKBENCH_BOTTOM_AUTO_ITEM_DISPLAY = {
  base: "icon",
  sm: "stacked",
} as const

const DEFAULT_OVERRIDES: AxisOverrides = {
  behavior: "preset",
  flow: "preset",
  chrome: "preset",
  fill: "preset",
  border: "preset",
  shadow: "preset",
  edgeOffset: "preset",
}

export const INITIAL_WORKBENCH_CONFIG: WorkbenchConfig = {
  edge: "top",
  responsiveEdge: "static",
  preset: "morph-pill",
  breakpointCascade: false,
  scrollPhaseScope: "both",
  overrides: DEFAULT_OVERRIDES,
  pricingLandmarkShift: false,
  visibilityRule: "auto",
  itemDisplay: "auto",
  railMode: "auto",
  landmark: "navigation",
  keyboardBehavior: "hide",
  containerSize: "default",
  densityChoice: "neutral",
  scrollMorphDensity: false,
  scrollContainer: "window",
  accessoryChoice: "none",
  navigationKind: "links",
  indicatorEnabled: true,
  customIndicator: false,
  activePolicy: "auto",
}

const PRESET_DEFAULT_BEHAVIOR: Readonly<Record<BarPreset, BarBehavior>> = {
  solid: "pinned",
  glass: "pinned",
  "morph-pill": "pinned",
  "floating-pill": "pinned",
  minimal: "retractable",
  rail: "pinned",
}

const PRESET_DEFAULT_FLOW: Readonly<Record<BarPreset, BarFlow>> = {
  solid: "inline",
  glass: "inline",
  "morph-pill": "overlay",
  "floating-pill": "overlay",
  minimal: "inline",
  rail: "inline",
}

function isLateralEdge(edge: EdgeDirection): boolean {
  return edge === "left" || edge === "right"
}

function isInsetChrome(chrome: BarChrome): boolean {
  return chrome === "pill" || chrome === "contained"
}

function resolveTierPhaseChrome(
  preset: BarPreset,
  phase: "atTop" | "scrolled",
  rawChrome: PresetOr<BarChrome>,
  scope: ScrollPhaseScope,
): BarChrome {
  if (rawChrome !== "preset" && (scope === "both" || scope === phase)) {
    return rawChrome
  }
  if (preset === "floating-pill") {
    return "pill"
  }
  if (preset === "morph-pill") {
    return phase === "scrolled" ? "pill" : "full"
  }
  return "full"
}

type TierEdgeOffsetValue =
  | BarEdgeOffset
  | BarScrollAxisMap<BarEdgeOffset, WorkbenchThreshold, PlaygroundLandmark>

function buildTierEdgeOffset(
  preset: BarPreset,
  rawChrome: PresetOr<BarChrome>,
  scope: ScrollPhaseScope,
  edgeOffset: PresetOr<BarEdgeOffset>,
): {
  readonly supported: boolean
  readonly value: TierEdgeOffsetValue | undefined
} {
  const canAtTop =
    (scope === "both" || scope === "atTop") &&
    isInsetChrome(resolveTierPhaseChrome(preset, "atTop", rawChrome, scope))
  const canScrolled =
    (scope === "both" || scope === "scrolled") &&
    isInsetChrome(resolveTierPhaseChrome(preset, "scrolled", rawChrome, scope))
  const supported = canAtTop || canScrolled
  if (!supported || edgeOffset === "preset") {
    return { supported, value: undefined }
  }
  if (scope === "atTop") {
    return { supported, value: { atTop: edgeOffset } }
  }
  if (scope === "scrolled") {
    return { supported, value: { scrolled: edgeOffset } }
  }
  if (canAtTop && canScrolled) {
    return { supported, value: edgeOffset }
  }
  return {
    supported,
    value: canScrolled
      ? { atTop: "none", scrolled: edgeOffset }
      : { atTop: edgeOffset, scrolled: "none" },
  }
}

function sameTierEdgeOffset(
  a: TierEdgeOffsetValue | undefined,
  b: TierEdgeOffsetValue | undefined,
): boolean {
  if (a === b) {
    return true
  }
  if (typeof a === "object" && typeof b === "object") {
    return a.atTop === b.atTop && a.scrolled === b.scrolled
  }
  return false
}

function resolveWorkbenchEdgeOffset(params: {
  readonly preset: BarPreset
  readonly breakpointCascade: boolean
  readonly rawChrome: PresetOr<BarChrome>
  readonly scrollPhaseScope: ScrollPhaseScope
  readonly edgeOffset: PresetOr<BarEdgeOffset>
}): {
  readonly supported: boolean
  readonly value: WorkbenchVisual<BarEdgeOffset>
} {
  const md = buildTierEdgeOffset(
    params.preset,
    params.rawChrome,
    params.scrollPhaseScope,
    params.edgeOffset,
  )
  if (!params.breakpointCascade) {
    return md
  }
  const base = buildTierEdgeOffset(
    "solid",
    params.rawChrome,
    params.scrollPhaseScope,
    params.edgeOffset,
  )
  const supported = base.supported || md.supported
  if (!supported || params.edgeOffset === "preset") {
    return { supported, value: undefined }
  }
  if (base.supported && md.supported) {
    if (sameTierEdgeOffset(base.value, md.value)) {
      return { supported, value: md.value }
    }
    return {
      supported,
      value: {
        ...(base.value !== undefined ? { base: base.value } : {}),
        ...(md.value !== undefined ? { md: md.value } : {}),
      },
    }
  }
  if (md.supported && md.value !== undefined) {
    return { supported, value: { md: md.value } }
  }
  return {
    supported,
    value:
      base.value !== undefined ? { base: base.value, md: "none" } : undefined,
  }
}

export function hasSiblingAccessoryInput(
  choice: AccessoryChoice,
): choice is SiblingAccessoryChoice {
  return (
    choice === "trailing" ||
    choice === "leading" ||
    choice === "above" ||
    choice === "below"
  )
}

function buildVisualAxisProp<TValue extends string>(
  value: PresetOr<TValue>,
  scope: ScrollPhaseScope,
  landmarks?: Readonly<Partial<Record<PlaygroundLandmark, TValue>>>,
): WorkbenchVisual<TValue> {
  const landmarkPart = landmarks ? { landmarks } : {}
  if (value === "preset") {
    return landmarks ? { landmarks } : undefined
  }
  if (scope === "both" && !landmarks) {
    return value
  }
  if (scope === "atTop") {
    return { atTop: value, ...landmarkPart }
  }
  if (scope === "scrolled") {
    return { scrolled: value, ...landmarkPart }
  }
  return { atTop: value, scrolled: value, ...landmarkPart }
}

function resolveVisibilityRule(
  rule: VisibilityRuleChoice,
): WorkbenchVisual<BarVisibility> {
  if (rule === "reveal-scrolled") {
    return { atTop: "retracted", scrolled: "visible" }
  }
  if (rule === "retract-pricing") {
    return { landmarks: { hero: "visible", pricing: "retracted" } }
  }
  if (rule === "directional") {
    return { scrollingDown: "retracted", scrollingUp: "visible" }
  }
  if (rule === "threshold-240") {
    return { atTop: "visible", thresholds: { compact: "retracted" } }
  }
  return undefined
}

export interface ControlAvailability {
  readonly disabled: boolean
  readonly reason: string | null
}

export interface SelectControlAvailability<
  TValue extends string,
> extends ControlAvailability {
  readonly disabledOptions: Readonly<Partial<Record<TValue, string>>>
  readonly suppressedSelectionReason: string | null
}

export interface WorkbenchControlAvailability {
  readonly edge: ControlAvailability
  readonly pricingLandmarkShift: ControlAvailability
  readonly behavior: SelectControlAvailability<PresetOr<BarBehavior>>
  readonly flow: SelectControlAvailability<PresetOr<BarFlow>>
  readonly chrome: SelectControlAvailability<PresetOr<BarChrome>>
  readonly edgeOffset: SelectControlAvailability<PresetOr<BarEdgeOffset>>
  readonly railMode: ControlAvailability
  readonly visibilityRule: ControlAvailability
  readonly keyboardBehavior: ControlAvailability
  readonly densityChoice: ControlAvailability
  readonly containerSize: ControlAvailability
  readonly indicatorEnabled: ControlAvailability
  readonly customIndicator: ControlAvailability
  readonly activePolicy: ControlAvailability
}

export interface CompiledWorkbenchProps {
  readonly edge: BarBreakpointValue<EdgeDirection, Breakpoint>
  readonly preset: BarBreakpointValue<BarPreset, Breakpoint>
  readonly behavior: BarBehavior | undefined
  readonly flow: BarBreakpointValue<BarFlow, Breakpoint> | undefined
  readonly chrome: WorkbenchVisual<BarChrome>
  readonly fill: WorkbenchVisual<BarFill>
  readonly border: WorkbenchVisual<BarBorder>
  readonly shadow: WorkbenchVisual<BarShadow>
  readonly edgeOffset: WorkbenchVisual<BarEdgeOffset>
  readonly density: WorkbenchVisual<BarDensity>
  readonly itemDisplay: WorkbenchVisual<BarItemDisplay>
  readonly railMode: BarRailMode | undefined
  readonly visibility: WorkbenchVisual<BarVisibility>
  readonly landmark: BarLandmark
  readonly keyboardBehavior: BarKeyboardBehavior | undefined
}

export interface CompiledWorkbench {
  readonly providerProps: CompiledWorkbenchProps
  readonly controls: WorkbenchControlAvailability
}

const ENABLED_CONTROL: ControlAvailability = Object.freeze({
  disabled: false,
  reason: null,
})

function disabledControl(reason: string): ControlAvailability {
  return { disabled: true, reason }
}

function disabledSelectControl<TValue extends string>(
  reason: string,
  suppressed: boolean,
  disabledOptions: Readonly<Partial<Record<TValue, string>>>,
): SelectControlAvailability<TValue> {
  return {
    disabled: true,
    reason,
    disabledOptions,
    suppressedSelectionReason: suppressed ? reason : null,
  }
}

function enabledSelectControl<TValue extends string>(
  disabledOptions: Readonly<Partial<Record<TValue, string>>>,
  suppressedSelectionReason: string | null = null,
): SelectControlAvailability<TValue> {
  return {
    disabled: false,
    reason: null,
    disabledOptions,
    suppressedSelectionReason,
  }
}

function buildSharedControls(config: WorkbenchConfig): {
  readonly densityChoice: ControlAvailability
  readonly indicatorEnabled: ControlAvailability
  readonly customIndicator: ControlAvailability
  readonly activePolicy: ControlAvailability
} {
  const densityChoice = config.scrollMorphDensity
    ? disabledControl(
        "Overridden by Scroll-morph density (lg atTop -> sm scrolled).",
      )
    : ENABLED_CONTROL

  const supportsNavIndicator =
    config.navigationKind === "links" || config.navigationKind === "tooltips"
  const indicatorEnabled = supportsNavIndicator
    ? ENABLED_CONTROL
    : disabledControl(
        "2D Nav Indicator applies only to NavbarNav Links and Stock Tooltips.",
      )
  const indicatorChildDisabledReason = !supportsNavIndicator
    ? indicatorEnabled.reason
    : !config.indicatorEnabled
      ? "Enable 2D Nav Indicator to configure this option."
      : null
  const indicatorChildControl =
    indicatorChildDisabledReason !== null
      ? disabledControl(indicatorChildDisabledReason)
      : ENABLED_CONTROL

  return {
    densityChoice,
    indicatorEnabled,
    customIndicator: indicatorChildControl,
    activePolicy: indicatorChildControl,
  }
}

export function compileWorkbench(config: WorkbenchConfig): CompiledWorkbench {
  const preset: BarBreakpointValue<BarPreset, Breakpoint> =
    config.breakpointCascade
      ? { base: "solid", md: config.preset }
      : config.preset
  const density: WorkbenchVisual<BarDensity> = config.scrollMorphDensity
    ? SCROLL_MORPH_DENSITY
    : config.densityChoice !== "neutral"
      ? config.densityChoice
      : undefined
  const itemDisplay =
    config.itemDisplay === "auto" ? undefined : config.itemDisplay
  const sharedControls = buildSharedControls(config)

  if (
    config.responsiveEdge === "bottom-left" ||
    config.responsiveEdge === "bottom-top"
  ) {
    const targetDesktopEdge =
      config.responsiveEdge === "bottom-left" ? "left" : "top"
    const behaviorReason =
      "Managed by preset during single-tree responsive edge transitions."
    const flowReason =
      "Fixed to overlay (base) -> inline (md) in single-tree responsive edge mode."
    const chromeReason =
      "Fixed to pill (base) -> full (md) in single-tree responsive edge mode."
    const edgeOffsetReason =
      "Managed by responsive chrome in single-tree responsive edge mode."
    const railModeControl =
      targetDesktopEdge === "left"
        ? ENABLED_CONTROL
        : disabledControl(
            "Navigation Rail railMode applies only to left or right Edge Directions (including bottom <-> left).",
          )

    return {
      providerProps: {
        edge: { base: "bottom", md: targetDesktopEdge },
        preset,
        behavior: undefined,
        flow: { base: "overlay", md: "inline" },
        chrome: { base: "pill", md: "full" },
        fill: buildVisualAxisProp(
          config.overrides.fill,
          config.scrollPhaseScope,
        ),
        border: buildVisualAxisProp(
          config.overrides.border,
          config.scrollPhaseScope,
        ),
        shadow: buildVisualAxisProp(
          config.overrides.shadow,
          config.scrollPhaseScope,
        ),
        edgeOffset: undefined,
        density,
        itemDisplay,
        railMode:
          !railModeControl.disabled && config.railMode !== "auto"
            ? config.railMode
            : undefined,
        visibility: undefined,
        landmark: config.landmark,
        keyboardBehavior: undefined,
      },
      controls: {
        edge: disabledControl(
          "Locked while a single-tree responsive edge transition is active.",
        ),
        pricingLandmarkShift: disabledControl(
          "Scroll Landmark shift applies only to static Edge Directions.",
        ),
        behavior: disabledSelectControl(
          behaviorReason,
          config.overrides.behavior !== "preset",
          {},
        ),
        flow: disabledSelectControl(
          flowReason,
          config.overrides.flow !== "preset",
          {},
        ),
        chrome: disabledSelectControl(
          chromeReason,
          config.overrides.chrome !== "preset",
          {},
        ),
        edgeOffset: disabledSelectControl(
          edgeOffsetReason,
          config.overrides.edgeOffset !== "preset",
          {},
        ),
        railMode: railModeControl,
        visibilityRule: disabledControl(
          "Declarative visibility rules apply only to static Edge Directions.",
        ),
        keyboardBehavior: disabledControl(
          "Bottom keyboardBehavior applies only to a static bottom Edge Direction.",
        ),
        containerSize: ENABLED_CONTROL,
        ...sharedControls,
      },
    }
  }

  const edge = config.edge
  const isLateral = isLateralEdge(edge)
  const ov = config.overrides

  const behaviorDisabledOptions: Partial<
    Record<PresetOr<BarBehavior>, string>
  > =
    edge === "bottom"
      ? {
          static:
            "Static Bar Behavior is unavailable on the bottom Edge Direction.",
        }
      : {
          minimizable:
            "Minimizable Bar Behavior applies only to the bottom Edge Direction.",
        }
  const behaviorSuppressedReason =
    ov.behavior === "preset"
      ? null
      : (behaviorDisabledOptions[ov.behavior] ?? null)
  const behavior: BarBehavior | undefined =
    ov.behavior === "preset" || behaviorSuppressedReason !== null
      ? undefined
      : ov.behavior

  const activePresets: readonly BarPreset[] = config.breakpointCascade
    ? ["solid", config.preset]
    : [config.preset]
  const effectiveBehavior = behavior ?? PRESET_DEFAULT_BEHAVIOR[config.preset]
  const hasRetractableTier = activePresets.some(
    (tierPreset) =>
      (behavior ?? PRESET_DEFAULT_BEHAVIOR[tierPreset]) === "retractable",
  )
  const hasInlineDefaultTier = activePresets.some(
    (tierPreset) => PRESET_DEFAULT_FLOW[tierPreset] === "inline",
  )

  const rawVisibility = resolveVisibilityRule(config.visibilityRule)
  let flowLockedReason: string | null = null
  let flow: BarFlow | undefined = ov.flow === "preset" ? undefined : ov.flow

  if (edge === "bottom") {
    flowLockedReason = "Bottom Edge Direction always uses overlay Bar Flow."
    flow = flow === "inline" ? undefined : flow
  } else if (effectiveBehavior === "toggleable") {
    flowLockedReason = "Toggleable Bar Behavior requires overlay Bar Flow."
    flow = flow === "inline" ? undefined : flow
  } else if (isLateral && hasRetractableTier) {
    flowLockedReason = "Retractable lateral rails require overlay Bar Flow."
    flow = "overlay"
  } else if (isLateral && rawVisibility !== undefined) {
    flowLockedReason =
      "Declarative retraction on lateral rails requires overlay Bar Flow."
    if (flow === "inline" || (flow === undefined && hasInlineDefaultTier)) {
      flow = "overlay"
    }
  }

  const flowControl: SelectControlAvailability<PresetOr<BarFlow>> =
    flowLockedReason !== null
      ? disabledSelectControl(flowLockedReason, ov.flow === "inline", {
          inline: flowLockedReason,
        })
      : enabledSelectControl({})

  const hasStaticInlineTier = activePresets.some((tierPreset) => {
    const tierBehavior = behavior ?? PRESET_DEFAULT_BEHAVIOR[tierPreset]
    const tierFlow: BarFlow =
      flow ??
      (edge === "bottom" || tierBehavior === "toggleable"
        ? "overlay"
        : PRESET_DEFAULT_FLOW[tierPreset])
    return tierBehavior === "static" && tierFlow === "inline"
  })

  const visibilityRuleControl: ControlAvailability = hasStaticInlineTier
    ? disabledControl(
        "Declarative retraction is unavailable for static inline Bar Flow.",
      )
    : ENABLED_CONTROL
  const visibility = visibilityRuleControl.disabled ? undefined : rawVisibility

  const chromeDisabledOptions: Partial<Record<PresetOr<BarChrome>, string>> =
    edge !== "top"
      ? {
          contained:
            "Contained Bar Chrome applies only to the top Edge Direction.",
        }
      : {}
  const chromeSuppressedReason =
    ov.chrome === "preset" ? null : (chromeDisabledOptions[ov.chrome] ?? null)
  const rawChrome: PresetOr<BarChrome> =
    chromeSuppressedReason !== null ? "preset" : ov.chrome

  const resolvedEdgeOffset = resolveWorkbenchEdgeOffset({
    preset: config.preset,
    breakpointCascade: config.breakpointCascade,
    rawChrome,
    scrollPhaseScope: config.scrollPhaseScope,
    edgeOffset: ov.edgeOffset,
  })
  const edgeOffsetDisabledReason = resolvedEdgeOffset.supported
    ? null
    : "Edge Offset requires pill or contained Bar Chrome (full chrome spans edge-to-edge)."
  const edgeOffsetControl: SelectControlAvailability<PresetOr<BarEdgeOffset>> =
    edgeOffsetDisabledReason !== null
      ? disabledSelectControl(
          edgeOffsetDisabledReason,
          ov.edgeOffset !== "preset",
          {},
        )
      : enabledSelectControl({})

  const railModeControl = isLateral
    ? ENABLED_CONTROL
    : disabledControl(
        "Navigation Rail railMode applies only to left or right Edge Directions (including bottom <-> left).",
      )
  const keyboardBehaviorControl =
    edge === "bottom"
      ? ENABLED_CONTROL
      : disabledControl(
          "Bottom keyboardBehavior applies only to the bottom Edge Direction.",
        )
  const containerSizeControl = isLateral
    ? disabledControl(
        "Tall and narrow container dimensions apply only to horizontal Edge Directions.",
      )
    : ENABLED_CONTROL

  return {
    providerProps: {
      edge,
      preset,
      behavior,
      flow,
      chrome: buildVisualAxisProp(
        rawChrome,
        config.scrollPhaseScope,
        config.pricingLandmarkShift && edge === "top"
          ? { pricing: "contained" }
          : undefined,
      ),
      fill: buildVisualAxisProp(
        ov.fill,
        config.scrollPhaseScope,
        config.pricingLandmarkShift ? { pricing: "solid" } : undefined,
      ),
      border: buildVisualAxisProp(ov.border, config.scrollPhaseScope),
      shadow: buildVisualAxisProp(ov.shadow, config.scrollPhaseScope),
      edgeOffset: resolvedEdgeOffset.value,
      density,
      itemDisplay:
        itemDisplay ??
        (edge === "top"
          ? WORKBENCH_TOP_AUTO_ITEM_DISPLAY
          : edge === "bottom"
            ? WORKBENCH_BOTTOM_AUTO_ITEM_DISPLAY
            : undefined),
      railMode:
        !railModeControl.disabled && config.railMode !== "auto"
          ? config.railMode
          : undefined,
      visibility,
      landmark: config.landmark,
      keyboardBehavior: !keyboardBehaviorControl.disabled
        ? config.keyboardBehavior
        : undefined,
    },
    controls: {
      edge: ENABLED_CONTROL,
      pricingLandmarkShift: ENABLED_CONTROL,
      behavior: enabledSelectControl(
        behaviorDisabledOptions,
        behaviorSuppressedReason,
      ),
      flow: flowControl,
      chrome: enabledSelectControl(
        chromeDisabledOptions,
        chromeSuppressedReason,
      ),
      edgeOffset: edgeOffsetControl,
      railMode: railModeControl,
      visibilityRule: visibilityRuleControl,
      keyboardBehavior: keyboardBehaviorControl,
      containerSize: containerSizeControl,
      ...sharedControls,
    },
  }
}

export type ScenarioProviderConfig = Omit<
  NavbarProviderProps<
    Breakpoint,
    string,
    PlaygroundLandmark,
    BarBreakpointValue<EdgeDirection, Breakpoint> | undefined,
    BarBreakpointValue<BarPreset, Breakpoint> | undefined,
    BarBreakpointValue<BarFlow, Breakpoint> | undefined,
    BarBreakpointValue<BarBehavior, Breakpoint> | undefined
  >,
  "children" | "landmarks"
>

export type DeclarativeScenarioAccessory = "compose-fab" | "media-search"

export interface DeclarativeScenarioSpec {
  readonly providerProps: ScenarioProviderConfig
  readonly ariaLabel?: string
  readonly brandLabel?: string
  readonly actionLabel?: string
  readonly includeFifthItem?: boolean
  readonly includeSeparator?: boolean
  readonly accessory?: DeclarativeScenarioAccessory
}

export type CustomScenarioSceneKey =
  | "docs-responsive-nav"
  | "toggleable-edge-switcher"
  | "anchored-rail-modes"
  | "dual-cross-bar-handle"
  | "stock-sidebar-bottom"
  | "stock-sidebar-more-sheet"
  | "stock-sidebar-toggleable"

interface ScenarioDescriptorBase {
  readonly id: ScenarioId
  readonly badge: string
  readonly title: string
  readonly shortLabel: string
  readonly summary: string
  readonly hasInternalAccessoryInput: boolean
}

export type ScenarioDescriptor =
  | (ScenarioDescriptorBase & {
      readonly kind: "declarative"
      readonly spec: DeclarativeScenarioSpec
    })
  | (ScenarioDescriptorBase & {
      readonly kind: "scene"
      readonly sceneKey: CustomScenarioSceneKey
    })

const SCENARIO_BY_ID: Readonly<Record<ScenarioId, ScenarioDescriptor>> = {
  "1": {
    id: "1",
    badge: "top · morph-pill",
    title: "1 · Hero marketing morph-pill",
    shortLabel: "Hero morph-pill",
    summary:
      "Full-width transparent top bar morphing into a glass pill on scroll with Scroll Landmarks and Bar Density.",
    hasInternalAccessoryInput: false,
    kind: "declarative",
    spec: {
      providerProps: {
        preset: "morph-pill",
        flow: "overlay",
        landmark: "banner",
        density: "md",
        itemDisplay: { base: "icon", sm: "icon-label" },
      },
      brandLabel: "shadcn-extended",
      actionLabel: "Get Started",
    },
  },
  "2": {
    id: "2",
    badge: "top · retractable",
    title: "2 · SaaS / Docs top bar + NavList",
    shortLabel: "Docs + NavList",
    summary:
      "Retractable top banner composing NavList, stock NavigationMenu, and Adaptive with Retraction Lock.",
    hasInternalAccessoryInput: false,
    kind: "scene",
    sceneKey: "docs-responsive-nav",
  },
  "3": {
    id: "3",
    badge: "bottom · floating-pill",
    title: "3 · iOS 26 Liquid Glass mobile floating pill",
    shortLabel: "Floating pill",
    summary:
      "5 icon-only accessible bottom links with resting 2D Nav Indicator, NavbarBadge counters/dots, and 44px targets.",
    hasInternalAccessoryInput: false,
    kind: "declarative",
    spec: {
      providerProps: {
        edge: "bottom",
        preset: "floating-pill",
        itemDisplay: "icon",
        landmark: "navigation",
      },
      ariaLabel: "Primary",
      includeFifthItem: true,
    },
  },
  "4": {
    id: "4",
    badge: "bottom · retractable",
    title: "4 · Retractable mobile reading bottom bar",
    shortLabel: "Reading bottom bar",
    summary:
      "Slides off-screen on downward scroll with Safari 26 inert + post-transition hidden and keyboardBehavior='hide'.",
    hasInternalAccessoryInput: false,
    kind: "declarative",
    spec: {
      providerProps: {
        edge: "bottom",
        preset: "glass",
        behavior: "retractable",
        keyboardBehavior: "hide",
        landmark: "navigation",
      },
      ariaLabel: "Reading",
    },
  },
  "5": {
    id: "5",
    badge: "bottom · minimizable",
    title: "5 · Minimizable iOS 26 bottom pill + NavbarAccessory",
    shortLabel: "Media",
    summary:
      "Compacts to the active-item pill (never inert) while collapsing an above mini-player inline beside a trailing search button.",
    hasInternalAccessoryInput: true,
    kind: "declarative",
    spec: {
      providerProps: {
        edge: "bottom",
        preset: "floating-pill",
        behavior: "minimizable",
        itemDisplay: { base: "icon", sm: "stacked" },
        landmark: "navigation",
      },
      ariaLabel: "Media",
      includeSeparator: true,
      accessory: "media-search",
    },
  },
  "6": {
    id: "6",
    badge: "bottom · toggleable",
    title: "6 · On-demand toggleable bar",
    shortLabel: "Toggleable bar",
    summary:
      "Toggleable overlay bar with NavbarTrigger, NavbarClose, opt-in shortcut, LIFO Escape, and triggerRef restoration.",
    hasInternalAccessoryInput: false,
    kind: "scene",
    sceneKey: "toggleable-edge-switcher",
  },
  "7": {
    id: "7",
    badge: "right · overlay pill",
    title: "7 · Floating lateral rail retracted by landmarks",
    shortLabel: "Floating lateral rail",
    summary:
      "Right-edge floating pill rail retracting along the lateral edge via Scroll Landmarks and directional visibility.",
    hasInternalAccessoryInput: false,
    kind: "declarative",
    spec: {
      providerProps: {
        edge: "right",
        preset: "floating-pill",
        flow: "overlay",
        chrome: "pill",
        behavior: "retractable",
        visibility: {
          landmarks: { pricing: "retracted" },
          scrollingDown: "retracted",
          scrollingUp: "visible",
        },
        landmark: "navigation",
      },
      ariaLabel: "Lateral shortcuts",
    },
  },
  "8": {
    id: "8",
    badge: "left · rail",
    title: "8 · Anchored vertical Navigation Rail",
    shortLabel: "Navigation Rail",
    summary:
      "Inline left Navigation Rail (icon / collapsed / expanded) with inner FAB NavbarAccessory, scrollable list, and stock Tooltips.",
    hasInternalAccessoryInput: false,
    kind: "scene",
    sceneKey: "anchored-rail-modes",
  },
  "9": {
    id: "9",
    badge: "base:bottom -> md:left",
    title: "9 · Material 3 single-tree bottom <-> left",
    shortLabel: "Single-tree bottom <-> left",
    summary:
      "Single-tree Breakpoint transition from mobile bottom floating pill to desktop left Navigation Rail with zero unmount.",
    hasInternalAccessoryInput: false,
    kind: "declarative",
    spec: {
      providerProps: {
        edge: { base: "bottom", md: "left" },
        chrome: { base: "pill", md: "full" },
        flow: { base: "overlay", md: "inline" },
        itemDisplay: { base: "icon", sm: "stacked" },
        landmark: "navigation",
      },
      ariaLabel: "Adaptive workspace",
      brandLabel: "M3 Adaptive",
      accessory: "compose-fab",
    },
  },
  "10": {
    id: "10",
    badge: "base:bottom -> md:top",
    title: "10 · Single-tree adaptive bottom <-> top",
    shortLabel: "Single-tree bottom <-> top",
    summary:
      "Single-tree Breakpoint transition from mobile bottom pill to desktop top bar with static landmark='navigation'.",
    hasInternalAccessoryInput: false,
    kind: "declarative",
    spec: {
      providerProps: {
        edge: { base: "bottom", md: "top" },
        chrome: { base: "pill", md: "full" },
        flow: { base: "overlay", md: "inline" },
        landmark: "navigation",
      },
      ariaLabel: "Adaptive site",
      brandLabel: "shadcn-extended",
      actionLabel: "Dashboard",
    },
  },
  "11": {
    id: "11",
    badge: "dual · createNavbarHandle",
    title: "11 · Dual Navbar + cross-bar createNavbarHandle()",
    shortLabel: "Dual Navbar",
    summary:
      "Nested top masthead and toggleable bottom bar merging --navbar-offset-* tokens with cross-bar createNavbarHandle() trigger.",
    hasInternalAccessoryInput: false,
    kind: "scene",
    sceneKey: "dual-cross-bar-handle",
  },
  "12": {
    id: "12",
    badge: "Sidebar + bottom Navbar",
    title: "12 · Stock Sidebar desktop + mobile bottom Navbar",
    shortLabel: "Sidebar + bottom bar",
    summary:
      "Host stock Sidebar at md+ paired with a 4-item mobile bottom Navbar (md:hidden) and single <main> SidebarInset.",
    hasInternalAccessoryInput: false,
    kind: "scene",
    sceneKey: "stock-sidebar-bottom",
  },
  "13": {
    id: "13",
    badge: "Sidebar + More Sheet",
    title: "13 · Stock Sidebar + bottom 'More' Sheet trigger",
    shortLabel: "Sidebar + More Sheet",
    summary:
      "5th mobile NavbarLink opens stock Sidebar Sheet (z-50 > z-40) via useSidebar().setOpenMobile(true) with retractionLocked.",
    hasInternalAccessoryInput: false,
    kind: "scene",
    sceneKey: "stock-sidebar-more-sheet",
  },
  "14": {
    id: "14",
    badge: "SidebarTrigger + NavbarTrigger",
    title: "14 · Stock Sidebar + mobile NavbarTrigger toggleable",
    shortLabel: "Sidebar + NavbarTrigger",
    summary:
      "Desktop SidebarTrigger (Cmd/Ctrl+B preserved) paired with mobile handle-wired NavbarTrigger controlling a toggleable bottom bar.",
    hasInternalAccessoryInput: false,
    kind: "scene",
    sceneKey: "stock-sidebar-toggleable",
  },
}

export const SCENARIO_CATALOG: readonly ScenarioDescriptor[] = SCENARIO_IDS.map(
  (id) => SCENARIO_BY_ID[id],
)

const ACCESSORY_INPUT_SCENARIOS: readonly ScenarioDescriptor[] =
  SCENARIO_CATALOG.filter((entry) => entry.hasInternalAccessoryInput)

export function getScenarioById(scenarioId: ScenarioId): ScenarioDescriptor {
  return SCENARIO_BY_ID[scenarioId]
}

export function stepScenarioId(current: ScenarioId, delta: -1 | 1): ScenarioId {
  const index = SCENARIO_IDS.indexOf(current)
  const nextIndex = (index + delta + SCENARIO_IDS.length) % SCENARIO_IDS.length
  return SCENARIO_IDS[nextIndex] ?? "1"
}

export function scenarioHasInternalAccessoryInput(
  scenarioId: ScenarioId,
): boolean {
  return SCENARIO_BY_ID[scenarioId].hasInternalAccessoryInput
}

export interface OskAccessoryAvailability {
  readonly available: boolean
  readonly unavailableTooltip: string | null
  readonly unavailableNotice: string | null
}

export function getOskAccessoryAvailability(
  mode: PlaygroundMode,
  scenarioId: ScenarioId,
): OskAccessoryAvailability {
  if (mode === "workbench") {
    return {
      available: true,
      unavailableTooltip: null,
      unavailableNotice: null,
    }
  }
  if (scenarioHasInternalAccessoryInput(scenarioId)) {
    return {
      available: true,
      unavailableTooltip: null,
      unavailableNotice: null,
    }
  }
  const eligibleDetailed = ACCESSORY_INPUT_SCENARIOS.map(
    (entry) => `Scenario ${entry.id} (${entry.shortLabel})`,
  ).join(", ")
  const eligibleShort = ACCESSORY_INPUT_SCENARIOS.map(
    (entry) => `Scenario ${entry.id}`,
  ).join(", ")
  return {
    available: false,
    unavailableTooltip:
      eligibleDetailed.length > 0
        ? `This scenario has no navbar accessory input. Switch to Workbench or ${eligibleDetailed}.`
        : "This scenario has no navbar accessory input. Switch to Workbench.",
    unavailableNotice:
      eligibleShort.length > 0
        ? `No accessory input in this fixed scenario (available in Workbench and ${eligibleShort}).`
        : "No accessory input in this fixed scenario (available in Workbench).",
  }
}

export type AxisOverrideUpdate = {
  readonly [K in AxisOverrideKey]: {
    readonly type: "update-override"
    readonly key: K
    readonly value: AxisOverrides[K]
  }
}[AxisOverrideKey]

export type WorkbenchConfigPatch = Partial<
  Omit<WorkbenchConfig, "overrides" | "preset" | "scrollContainer">
>

export type PlaygroundAction =
  | { readonly type: "set-mode"; readonly mode: PlaygroundMode }
  | { readonly type: "select-scenario"; readonly scenarioId: ScenarioId }
  | { readonly type: "step-scenario"; readonly delta: -1 | 1 }
  | { readonly type: "select-preset"; readonly preset: BarPreset }
  | { readonly type: "update-config"; readonly patch: WorkbenchConfigPatch }
  | AxisOverrideUpdate
  | { readonly type: "reset-workbench" }
  | {
      readonly type: "set-scroll-container"
      readonly scrollContainer: ScrollContainerChoice
    }
  | { readonly type: "ensure-internal-accessory" }
  | { readonly type: "set-active-section"; readonly sectionId: SectionId }

export interface PlaygroundState {
  readonly mode: PlaygroundMode
  readonly scenarioId: ScenarioId
  readonly config: WorkbenchConfig
  readonly activeSection: SectionId
}

export function createInitialPlaygroundState(options?: {
  readonly initialMode?: PlaygroundMode
  readonly initialScenarioId?: ScenarioId
}): PlaygroundState {
  return {
    mode: options?.initialMode ?? "workbench",
    scenarioId: options?.initialScenarioId ?? "1",
    config: INITIAL_WORKBENCH_CONFIG,
    activeSection: "hero",
  }
}

export function reducePlaygroundState(
  state: PlaygroundState,
  action: PlaygroundAction,
): PlaygroundState {
  switch (action.type) {
    case "set-mode":
      return state.mode === action.mode
        ? state
        : { ...state, mode: action.mode }
    case "select-scenario":
      return state.scenarioId === action.scenarioId
        ? state
        : { ...state, scenarioId: action.scenarioId }
    case "step-scenario":
      return {
        ...state,
        scenarioId: stepScenarioId(state.scenarioId, action.delta),
      }
    case "select-preset": {
      const needsLateralStatic =
        action.preset === "rail" &&
        (state.config.responsiveEdge !== "static" ||
          !isLateralEdge(state.config.edge))
      const nextConfig: WorkbenchConfig = needsLateralStatic
        ? {
            ...state.config,
            preset: action.preset,
            edge: "left",
            responsiveEdge: "static",
          }
        : { ...state.config, preset: action.preset }
      return { ...state, config: nextConfig }
    }
    case "update-config":
      return {
        ...state,
        config: { ...state.config, ...action.patch },
      }
    case "update-override":
      if (state.config.overrides[action.key] === action.value) {
        return state
      }
      return {
        ...state,
        config: {
          ...state.config,
          overrides: {
            ...state.config.overrides,
            [action.key]: action.value,
          },
        },
      }
    case "reset-workbench":
      return {
        ...state,
        config: {
          ...INITIAL_WORKBENCH_CONFIG,
          scrollContainer: state.config.scrollContainer,
        },
      }
    case "set-scroll-container":
      return state.config.scrollContainer === action.scrollContainer
        ? state
        : {
            ...state,
            config: {
              ...state.config,
              scrollContainer: action.scrollContainer,
            },
          }
    case "ensure-internal-accessory":
      if (hasSiblingAccessoryInput(state.config.accessoryChoice)) {
        return state
      }
      return {
        ...state,
        config: { ...state.config, accessoryChoice: "trailing" },
      }
    case "set-active-section":
      return state.activeSection === action.sectionId
        ? state
        : { ...state, activeSection: action.sectionId }
    default: {
      const _exhaustive: never = action
      return _exhaustive
    }
  }
}

export interface PlaygroundSessionSnapshot {
  readonly mode: PlaygroundMode
  readonly scenarioId: ScenarioId
  readonly activeScenario: ScenarioDescriptor
  readonly config: WorkbenchConfig
  readonly activeSection: SectionId
  readonly activeScrollContainer: ScrollContainerChoice
  readonly compiled: CompiledWorkbench
  readonly oskAccessory: OskAccessoryAvailability
}

export function derivePlaygroundSession(
  state: PlaygroundState,
): PlaygroundSessionSnapshot {
  return {
    mode: state.mode,
    scenarioId: state.scenarioId,
    activeScenario: getScenarioById(state.scenarioId),
    config: state.config,
    activeSection: state.activeSection,
    activeScrollContainer:
      state.mode === "workbench" ? state.config.scrollContainer : "window",
    compiled: compileWorkbench(state.config),
    oskAccessory: getOskAccessoryAvailability(state.mode, state.scenarioId),
  }
}

export interface DomTextTarget {
  textContent: string | null
}

export interface DomRenderCounter {
  readonly bind: (element: DomTextTarget | null) => void
  readonly increment: () => void
  readonly reset: () => void
}

export function createDomRenderCounter(): DomRenderCounter {
  let count = 0
  let node: DomTextTarget | null = null
  const sync = () => {
    if (node !== null) {
      node.textContent = String(count)
    }
  }
  return Object.freeze({
    bind(element: DomTextTarget | null) {
      node = element
      sync()
    },
    increment() {
      count += 1
      sync()
    },
    reset() {
      count = 0
      sync()
    },
  })
}
