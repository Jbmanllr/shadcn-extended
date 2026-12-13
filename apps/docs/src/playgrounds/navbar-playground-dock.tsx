"use client"

import {
  useCallback,
  useId,
  useMemo,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react"
import {
  ArrowLeftIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  KeyboardIcon,
  RotateCcwIcon,
  SlidersHorizontalIcon,
} from "lucide-react"
import { cn } from "cn"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  useNavbarDisclosure,
  useNavbarLayout,
  useNavbarScroll,
  type BarBehavior,
  type BarBorder,
  type BarChrome,
  type BarEdgeOffset,
  type BarFill,
  type BarFlow,
  type BarItemDisplay,
  type BarKeyboardBehavior,
  type BarLandmark,
  type BarPreset,
  type BarRailMode,
  type BarShadow,
  type NavIndicatorActivePolicy,
} from "@/components/ui/shadcn-extended/navbar"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Toggle } from "@/components/ui/toggle"
import type { EdgeDirection } from "@/lib/responsive-config"

import {
  getPlaygroundDockCorner,
  type AccessoryChoice,
  type AutoOr,
  type AxisOverrides,
  type ContainerSizeChoice,
  type DensityChoice,
  type DomRenderCounter,
  type NavigationChoice,
  type PlaygroundLandmark,
  type PlaygroundMode,
  type PresetOr,
  type ResponsiveEdgeChoice,
  type ScenarioCatalogEntry,
  type ScenarioId,
  type ScrollContainerChoice,
  type ScrollPhaseScope,
  type VisibilityRuleChoice,
  type WorkbenchConfig,
  type WorkbenchThreshold,
} from "./navbar-playground-sections"
import { OptionGroup, type OptionGroupItem } from "./option-group"

function literalOptions<const TValue extends string>(
  values: readonly TValue[],
): readonly OptionGroupItem<TValue>[] {
  return values.map((value) => ({ value, label: value }))
}

function presetOptions<const TValue extends string>(
  values: readonly TValue[],
): readonly OptionGroupItem<PresetOr<TValue>>[] {
  return [
    { value: "preset", label: "Preset default" },
    ...literalOptions(values),
  ]
}

const MODE_OPTIONS: readonly OptionGroupItem<PlaygroundMode>[] = [
  { value: "workbench", label: "4-Edge Workbench" },
  { value: "scenarios", label: "14 Scenarios" },
]
const EDGE_OPTIONS: readonly OptionGroupItem<EdgeDirection>[] = literalOptions([
  "top",
  "bottom",
  "left",
  "right",
])
const RESPONSIVE_EDGE_OPTIONS: readonly OptionGroupItem<ResponsiveEdgeChoice>[] =
  [
    { value: "static", label: "Static" },
    { value: "bottom-left", label: "bottom <-> left" },
    { value: "bottom-top", label: "bottom <-> top" },
  ]
const PRESET_OPTIONS: readonly OptionGroupItem<BarPreset>[] = literalOptions([
  "solid",
  "glass",
  "morph-pill",
  "floating-pill",
  "minimal",
  "rail",
])
const BEHAVIOR_OPTIONS: readonly OptionGroupItem<PresetOr<BarBehavior>>[] =
  presetOptions([
    "static",
    "pinned",
    "retractable",
    "minimizable",
    "toggleable",
  ])
const FLOW_OPTIONS: readonly OptionGroupItem<PresetOr<BarFlow>>[] =
  presetOptions(["inline", "overlay"])
const CHROME_OPTIONS: readonly OptionGroupItem<PresetOr<BarChrome>>[] =
  presetOptions(["full", "contained", "pill"])
const FILL_OPTIONS: readonly OptionGroupItem<PresetOr<BarFill>>[] =
  presetOptions(["transparent", "solid", "glass"])
const BORDER_OPTIONS: readonly OptionGroupItem<PresetOr<BarBorder>>[] =
  presetOptions(["none", "hairline"])
const SHADOW_OPTIONS: readonly OptionGroupItem<PresetOr<BarShadow>>[] =
  presetOptions(["none", "sm", "md"])
const EDGE_OFFSET_OPTIONS: readonly OptionGroupItem<PresetOr<BarEdgeOffset>>[] =
  presetOptions(["none", "sm", "md"])
const ITEM_DISPLAY_OPTIONS: readonly OptionGroupItem<AutoOr<BarItemDisplay>>[] =
  [
    { value: "auto", label: "Derived default" },
    ...literalOptions(["icon-label", "stacked", "icon", "label"]),
  ]
const RAIL_MODE_OPTIONS: readonly OptionGroupItem<AutoOr<BarRailMode>>[] = [
  { value: "auto", label: "Derived default" },
  { value: "icon", label: "icon (64px)" },
  { value: "collapsed", label: "collapsed (80px)" },
  { value: "expanded", label: "expanded (240px)" },
]
const LANDMARK_OPTIONS: readonly OptionGroupItem<BarLandmark>[] =
  literalOptions(["navigation", "banner", "none"])
const VISIBILITY_OPTIONS: readonly OptionGroupItem<VisibilityRuleChoice>[] = [
  { value: "auto", label: "Auto (behavior)" },
  { value: "reveal-scrolled", label: "Reveal on scroll" },
  { value: "retract-pricing", label: "Retract at pricing" },
  { value: "directional", label: "Directional (up/down)" },
  { value: "threshold-240", label: "Threshold 240px" },
]
const KEYBOARD_OPTIONS: readonly OptionGroupItem<BarKeyboardBehavior>[] =
  literalOptions(["hide", "lift", "none"])
const DENSITY_OPTIONS: readonly OptionGroupItem<DensityChoice>[] =
  literalOptions(["neutral", "xs", "sm", "md", "lg"])
const SCROLL_PHASE_OPTIONS: readonly OptionGroupItem<ScrollPhaseScope>[] = [
  { value: "both", label: "Both" },
  { value: "atTop", label: "At Top" },
  { value: "scrolled", label: "Scrolled" },
]
const CONTAINER_SIZE_OPTIONS: readonly OptionGroupItem<ContainerSizeChoice>[] =
  [
    { value: "default", label: "Default" },
    { value: "tall", label: "Tall" },
    { value: "narrow", label: "Narrow" },
  ]
const ACCESSORY_OPTIONS: readonly OptionGroupItem<AccessoryChoice>[] = [
  { value: "none", label: "None" },
  ...literalOptions(["trailing", "leading", "above", "below"]),
  { value: "rail-fab", label: "Rail FAB (inner)" },
]
const NAVIGATION_OPTIONS: readonly OptionGroupItem<NavigationChoice>[] = [
  { value: "links", label: "NavbarNav Links" },
  { value: "responsive-menu", label: "Adaptive NavList" },
  { value: "stock-menu", label: "Stock Menu" },
  { value: "tooltips", label: "Stock Tooltips" },
]
const ACTIVE_POLICY_OPTIONS: readonly OptionGroupItem<
  AutoOr<NavIndicatorActivePolicy>
>[] = [
  { value: "auto", label: "Auto" },
  ...literalOptions(["separate", "rest", "none"]),
]
const SCROLL_CONTAINER_OPTIONS: readonly OptionGroupItem<ScrollContainerChoice>[] =
  [
    { value: "window", label: "Window" },
    { value: "custom", label: "Custom Container" },
  ]

function PlaygroundAxisSelect<TValue extends string>({
  label,
  value,
  options,
  onChange,
}: {
  readonly label: string
  readonly value: TValue
  readonly options: readonly OptionGroupItem<TValue>[]
  readonly onChange: (next: TValue) => void
}) {
  const items = useMemo(
    () => Object.fromEntries(options.map((opt) => [opt.value, opt.label])),
    [options],
  )
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <Select
        value={value}
        items={items}
        onValueChange={(next) => {
          const matched = options.find((opt) => opt.value === next)
          if (matched !== undefined) {
            onChange(matched.value)
          }
        }}
      >
        <SelectTrigger size="sm" aria-label={label} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {options.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  )
}

function InspectorDefinitionGrid({
  title,
  rows,
}: {
  readonly title: string
  readonly rows: readonly {
    readonly key: string
    readonly value: string
    readonly testId?: string
    readonly fullSpan?: boolean
  }[]
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="text-xs font-medium text-muted-foreground">{title}</div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-xs">
        {rows.map((row) => (
          <div
            key={row.key}
            className={cn(
              "flex justify-between gap-1",
              row.fullSpan && "col-span-2",
            )}
          >
            <dt className="truncate text-muted-foreground">{row.key}</dt>
            <dd
              data-testid={row.testId}
              className="truncate font-medium text-foreground"
            >
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function NavbarLiveInspector({
  navbarCounter,
  insetCounter,
  onResetCounters,
}: {
  readonly navbarCounter: DomRenderCounter
  readonly insetCounter: DomRenderCounter
  readonly onResetCounters: () => void
}) {
  const layout = useNavbarLayout()
  const disclosure = useNavbarDisclosure()
  const scroll = useNavbarScroll<WorkbenchThreshold, PlaygroundLandmark>()
  const bindNavbar = useCallback(
    (n: HTMLSpanElement | null) => navbarCounter.bind(n),
    [navbarCounter],
  )
  const bindInset = useCallback(
    (n: HTMLSpanElement | null) => insetCounter.bind(n),
    [insetCounter],
  )

  const offsetRows = (["top", "bottom", "left", "right"] as const).map(
    (edge) => ({
      key: `--navbar-offset-${edge}`,
      value: layout.offsets[edge],
      testId: `inspector-offset-${edge}`,
      fullSpan: true,
    }),
  )
  const stateRows = [
    { key: "edge", value: layout.edge, testId: "inspector-edge" },
    { key: "orientation", value: layout.orientation },
    { key: "popupSide", value: layout.popupSide },
    { key: "behavior", value: layout.behavior },
    { key: "flow", value: layout.flow },
    { key: "railMode", value: layout.railMode ?? "absent" },
    { key: "open", value: String(disclosure.open) },
    { key: "scrolled", value: String(scroll.scrolled) },
    { key: "retracted", value: String(scroll.retracted) },
    { key: "minimized", value: String(scroll.minimized) },
    { key: "hidden", value: String(scroll.hidden) },
    { key: "locked", value: String(scroll.locked) },
    { key: "direction", value: scroll.direction },
    { key: "itemDisplay", value: scroll.itemDisplay },
  ]

  return (
    <div
      data-testid="playground-inspector"
      className="flex flex-col gap-3 rounded-lg border border-border bg-muted/40 p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold tracking-wide text-foreground uppercase">
          Live Inspector
        </h3>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={onResetCounters}
        >
          <RotateCcwIcon aria-hidden="true" data-icon="inline-start" />
          Reset Counts
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-md border border-border bg-card px-2.5 py-1.5">
          <div className="text-xs text-muted-foreground">Navbar renders</div>
          <div className="font-mono text-sm font-semibold text-foreground">
            <span ref={bindNavbar} data-testid="playground-navbar-render-count">
              0
            </span>
          </div>
        </div>
        <div className="rounded-md border border-border bg-card px-2.5 py-1.5">
          <div className="text-xs text-muted-foreground">
            NavbarInset renders
          </div>
          <div className="font-mono text-sm font-semibold text-foreground">
            <span ref={bindInset} data-testid="playground-inset-render-count">
              0
            </span>
          </div>
        </div>
      </div>
      <InspectorDefinitionGrid
        title="Active --navbar-offset-* Tokens"
        rows={offsetRows}
      />
      <Separator />
      <InspectorDefinitionGrid
        title="Resolved Layout, Disclosure & Scroll State"
        rows={stateRows}
      />
    </div>
  )
}

function DockSection({
  title,
  children,
}: {
  readonly title: string
  readonly children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {title}
      </h3>
      {children}
    </div>
  )
}

export interface PlaygroundControlDockProps {
  readonly mode: PlaygroundMode
  readonly onModeChange: (mode: PlaygroundMode) => void
  readonly scenarioCatalog: readonly ScenarioCatalogEntry[]
  readonly scenarioId: ScenarioId
  readonly onScenarioChange: (scenarioId: ScenarioId) => void
  readonly config: WorkbenchConfig
  readonly dockOpen: boolean
  readonly onToggleDock: () => void
  readonly onUpdateConfig: (patch: Partial<WorkbenchConfig>) => void
  readonly onUpdateOverride: <TKey extends keyof AxisOverrides>(
    key: TKey,
    value: AxisOverrides[TKey],
  ) => void
  readonly onResetOverrides: () => void
  readonly onScrollContainerChange: (next: ScrollContainerChoice) => void
  readonly simulatedOskOpen: boolean
  readonly hasInternalAccessoryInput: boolean
  readonly onSimulateOsk: (scope: "external" | "internal" | "closed") => void
  readonly onBackToShowcase: () => void
  readonly backLabel?: string
  readonly dockToolbarSlot?: ReactNode
  readonly navbarCounter: DomRenderCounter
  readonly insetCounter: DomRenderCounter
  readonly onResetCounters: () => void
}

function getDocumentDirectionSnapshot(): "ltr" | "rtl" {
  if (typeof document === "undefined") {
    return "ltr"
  }
  const attr =
    document.body?.getAttribute("dir") ??
    document.documentElement.getAttribute("dir")
  if (attr === "rtl") {
    return "rtl"
  }
  if (attr === "ltr") {
    return "ltr"
  }
  if (typeof window !== "undefined") {
    return window.getComputedStyle(document.documentElement).direction === "rtl"
      ? "rtl"
      : "ltr"
  }
  return "ltr"
}

function getDocumentDirectionServerSnapshot(): "ltr" | "rtl" {
  return "ltr"
}

function subscribeDocumentDirection(onStoreChange: () => void): () => void {
  if (
    typeof document === "undefined" ||
    typeof MutationObserver === "undefined"
  ) {
    return () => {}
  }
  const observer = new MutationObserver(onStoreChange)
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["dir"],
  })
  if (document.body !== null) {
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ["dir"],
    })
  }
  return () => {
    observer.disconnect()
  }
}

export function PlaygroundControlDock({
  mode,
  onModeChange,
  scenarioCatalog,
  scenarioId,
  onScenarioChange,
  config,
  dockOpen,
  onToggleDock,
  onUpdateConfig,
  onUpdateOverride,
  onResetOverrides,
  onScrollContainerChange,
  simulatedOskOpen,
  hasInternalAccessoryInput,
  onSimulateOsk,
  onBackToShowcase,
  backLabel = "Back to Showcase",
  dockToolbarSlot,
  navbarCounter,
  insetCounter,
  onResetCounters,
}: PlaygroundControlDockProps) {
  const dockPanelId = useId()
  const layout = useNavbarLayout()
  const dir = useSyncExternalStore(
    subscribeDocumentDirection,
    getDocumentDirectionSnapshot,
    getDocumentDirectionServerSnapshot,
  )
  const corner = getPlaygroundDockCorner(layout.edge, {
    dir,
    flow: layout.flow,
    isCustomScrollContainer: layout.isCustomScrollContainer,
  })
  const scenarioOptions = useMemo(
    () =>
      scenarioCatalog.map((item) => ({ value: item.id, label: item.title })),
    [scenarioCatalog],
  )
  const scenarioIndex = scenarioCatalog.findIndex((s) => s.id === scenarioId)
  const activeScenario = scenarioCatalog[scenarioIndex] ?? scenarioCatalog[0]

  const stepScenario = (delta: -1 | 1) => {
    const nextIdx =
      (scenarioIndex + delta + scenarioCatalog.length) % scenarioCatalog.length
    const nextScenario = scenarioCatalog[nextIdx]
    if (nextScenario !== undefined) {
      onScenarioChange(nextScenario.id)
    }
  }

  const renderOverrideSelect = <TKey extends keyof AxisOverrides>(
    key: TKey,
    label: string,
    options: readonly OptionGroupItem<AxisOverrides[TKey]>[],
  ) => (
    <PlaygroundAxisSelect
      key={key}
      label={label}
      value={config.overrides[key]}
      options={options}
      onChange={(next) => onUpdateOverride(key, next)}
    />
  )

  return (
    <aside
      aria-label="Playground controls"
      data-testid="playground-control-dock"
      data-dock-corner={corner}
      data-active-edge={layout.edge}
      style={
        {
          "--navbar-offset-top": layout.offsets.top,
        } as CSSProperties
      }
      className={cn(
        "fixed z-50 flex max-w-[calc(100vw-2rem)] gap-2",
        corner === "bottom-right" && "right-4 bottom-4 flex-col items-end",
        corner === "top-right" &&
          "top-[calc(1rem+var(--navbar-offset-top,0px))] right-4 flex-col-reverse items-end",
        corner === "bottom-left" && "bottom-4 left-4 flex-col items-start",
        corner === "top-left" &&
          "top-[calc(1rem+var(--navbar-offset-top,0px))] left-4 flex-col-reverse items-start",
      )}
    >
      {dockOpen ? (
        <section
          id={dockPanelId}
          aria-labelledby="playground-dock-heading"
          className="flex max-h-[min(72dvh,38rem)] w-full flex-col overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-lg sm:w-108"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <div className="flex items-center gap-2">
              <SlidersHorizontalIcon
                aria-hidden="true"
                className="size-4 text-muted-foreground"
              />
              <h2
                id="playground-dock-heading"
                className="text-sm font-semibold text-foreground"
              >
                Navbar Playground
              </h2>
              <Badge variant="outline">Dock: {corner}</Badge>
            </div>
            {mode === "workbench" ? (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={onResetOverrides}
              >
                Reset
              </Button>
            ) : null}
          </div>

          <div className="flex flex-col gap-4 overflow-y-auto p-4">
            <OptionGroup
              ariaLabel="Playground mode"
              value={mode}
              options={MODE_OPTIONS}
              onValueChange={onModeChange}
            />
            <NavbarLiveInspector
              navbarCounter={navbarCounter}
              insetCounter={insetCounter}
              onResetCounters={onResetCounters}
            />
            <Separator />

            <DockSection title="Virtual Keyboard Simulator (280px)">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant={simulatedOskOpen ? "default" : "outline"}>
                  <KeyboardIcon aria-hidden="true" data-icon="inline-start" />
                  OSK: {simulatedOskOpen ? "280px open" : "closed"}
                </Badge>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => onSimulateOsk("external")}
                >
                  External Input + OSK
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={!hasInternalAccessoryInput}
                  title={
                    hasInternalAccessoryInput
                      ? undefined
                      : "This scenario has no navbar accessory input. Switch to Workbench or Scenario 5 (Media)."
                  }
                  onClick={() => onSimulateOsk("internal")}
                >
                  Accessory Input + OSK
                </Button>
                {simulatedOskOpen ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="xs"
                    onClick={() => onSimulateOsk("closed")}
                  >
                    Close OSK
                  </Button>
                ) : null}
              </div>
              {!hasInternalAccessoryInput ? (
                <p
                  data-testid="osk-accessory-unavailable"
                  className="text-xs text-muted-foreground"
                >
                  No accessory input in this fixed scenario (available in
                  Workbench and Scenario 5).
                </p>
              ) : null}
            </DockSection>
            <Separator />

            {mode === "scenarios" ? (
              <DockSection title="14 Canonical Real-World Scenarios">
                <PlaygroundAxisSelect
                  label="Real-World Scenario"
                  value={scenarioId}
                  options={scenarioOptions}
                  onChange={onScenarioChange}
                />
                <div className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="secondary">{activeScenario?.badge}</Badge>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-xs"
                        aria-label="Previous scenario"
                        onClick={() => stepScenario(-1)}
                      >
                        <ChevronLeftIcon aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-xs"
                        aria-label="Next scenario"
                        onClick={() => stepScenario(1)}
                      >
                        <ChevronRightIcon aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                  <div className="text-xs font-medium text-foreground">
                    {activeScenario?.title}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {activeScenario?.summary}
                  </p>
                </div>
              </DockSection>
            ) : (
              <>
                <DockSection title="Edge Direction & Single-Tree Transitions">
                  <OptionGroup
                    ariaLabel="Edge Direction"
                    value={config.edge}
                    options={EDGE_OPTIONS}
                    disabled={config.responsiveEdge !== "static"}
                    onValueChange={(edge) => onUpdateConfig({ edge })}
                  />
                  <OptionGroup
                    ariaLabel="Responsive edge transition"
                    value={config.responsiveEdge}
                    options={RESPONSIVE_EDGE_OPTIONS}
                    wrap
                    onValueChange={(responsiveEdge) =>
                      onUpdateConfig({ responsiveEdge })
                    }
                  />
                </DockSection>
                <Separator />

                <DockSection title="6 Presets & Cascade">
                  <OptionGroup
                    ariaLabel="Bar preset"
                    value={config.preset}
                    options={PRESET_OPTIONS}
                    wrap
                    onValueChange={(preset) =>
                      onUpdateConfig(
                        preset === "rail" &&
                          config.edge !== "left" &&
                          config.edge !== "right"
                          ? { preset, edge: "left", responsiveEdge: "static" }
                          : { preset },
                      )
                    }
                  />
                  <div className="flex flex-wrap gap-2">
                    <Toggle
                      variant="outline"
                      size="sm"
                      pressed={config.breakpointCascade}
                      onPressedChange={(breakpointCascade) =>
                        onUpdateConfig({ breakpointCascade })
                      }
                    >
                      Cascade (solid &lt; md)
                    </Toggle>
                    <Toggle
                      variant="outline"
                      size="sm"
                      pressed={config.pricingLandmarkShift}
                      onPressedChange={(pricingLandmarkShift) =>
                        onUpdateConfig({ pricingLandmarkShift })
                      }
                    >
                      Pricing Landmark shift
                    </Toggle>
                  </div>
                </DockSection>
                <Separator />

                <DockSection title="Orthogonal Axes & Visibility">
                  <OptionGroup
                    ariaLabel="Visual override scroll scope"
                    value={config.scrollPhaseScope}
                    options={SCROLL_PHASE_OPTIONS}
                    onValueChange={(scrollPhaseScope) =>
                      onUpdateConfig({ scrollPhaseScope })
                    }
                  />
                  <div className="grid grid-cols-2 gap-2">
                    {renderOverrideSelect(
                      "behavior",
                      "Bar Behavior",
                      BEHAVIOR_OPTIONS,
                    )}
                    {renderOverrideSelect("flow", "Bar Flow", FLOW_OPTIONS)}
                    {renderOverrideSelect(
                      "chrome",
                      "Bar Chrome",
                      CHROME_OPTIONS,
                    )}
                    {renderOverrideSelect("fill", "Bar Fill", FILL_OPTIONS)}
                    {renderOverrideSelect("border", "Border", BORDER_OPTIONS)}
                    {renderOverrideSelect("shadow", "Shadow", SHADOW_OPTIONS)}
                    {renderOverrideSelect(
                      "edgeOffset",
                      "Edge Offset",
                      EDGE_OFFSET_OPTIONS,
                    )}
                    <PlaygroundAxisSelect
                      label="Bar Item Display"
                      value={config.itemDisplay}
                      options={ITEM_DISPLAY_OPTIONS}
                      onChange={(itemDisplay) =>
                        onUpdateConfig({ itemDisplay })
                      }
                    />
                    <PlaygroundAxisSelect
                      label="Navigation Rail railMode"
                      value={config.railMode}
                      options={RAIL_MODE_OPTIONS}
                      onChange={(railMode) => onUpdateConfig({ railMode })}
                    />
                    <PlaygroundAxisSelect
                      label="Static landmark"
                      value={config.landmark}
                      options={LANDMARK_OPTIONS}
                      onChange={(landmark) => onUpdateConfig({ landmark })}
                    />
                    <PlaygroundAxisSelect
                      label="Visibility rule"
                      value={config.visibilityRule}
                      options={VISIBILITY_OPTIONS}
                      onChange={(visibilityRule) =>
                        onUpdateConfig({ visibilityRule })
                      }
                    />
                    <PlaygroundAxisSelect
                      label="Bottom keyboardBehavior"
                      value={config.keyboardBehavior}
                      options={KEYBOARD_OPTIONS}
                      onChange={(keyboardBehavior) =>
                        onUpdateConfig({ keyboardBehavior })
                      }
                    />
                  </div>
                </DockSection>
                <Separator />

                <DockSection title="Bar Density, Accessory & Navigation">
                  <OptionGroup
                    ariaLabel="Bar Density"
                    value={config.densityChoice}
                    options={DENSITY_OPTIONS}
                    disabled={config.scrollMorphDensity}
                    onValueChange={(densityChoice) =>
                      onUpdateConfig({ densityChoice })
                    }
                  />
                  <div className="flex flex-wrap gap-2">
                    <Toggle
                      variant="outline"
                      size="sm"
                      pressed={config.scrollMorphDensity}
                      onPressedChange={(scrollMorphDensity) =>
                        onUpdateConfig({ scrollMorphDensity })
                      }
                    >
                      Scroll-morph density
                    </Toggle>
                    <OptionGroup
                      ariaLabel="Container dimensions"
                      value={config.containerSize}
                      options={CONTAINER_SIZE_OPTIONS}
                      onValueChange={(containerSize) =>
                        onUpdateConfig({ containerSize })
                      }
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <PlaygroundAxisSelect
                      label="NavbarAccessory placement"
                      value={config.accessoryChoice}
                      options={ACCESSORY_OPTIONS}
                      onChange={(accessoryChoice) =>
                        onUpdateConfig({ accessoryChoice })
                      }
                    />
                    <PlaygroundAxisSelect
                      label="Navigation menu type"
                      value={config.navigationKind}
                      options={NAVIGATION_OPTIONS}
                      onChange={(navigationKind) =>
                        onUpdateConfig({ navigationKind })
                      }
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Toggle
                      variant="outline"
                      size="sm"
                      pressed={config.indicatorEnabled}
                      onPressedChange={(indicatorEnabled) =>
                        onUpdateConfig({ indicatorEnabled })
                      }
                    >
                      2D Nav Indicator
                    </Toggle>
                    <Toggle
                      variant="outline"
                      size="sm"
                      pressed={config.customIndicator}
                      disabled={!config.indicatorEnabled}
                      onPressedChange={(customIndicator) =>
                        onUpdateConfig({ customIndicator })
                      }
                    >
                      Custom Indicator
                    </Toggle>
                    <OptionGroup
                      ariaLabel="Nav Indicator activePolicy"
                      value={config.activePolicy}
                      options={ACTIVE_POLICY_OPTIONS}
                      disabled={!config.indicatorEnabled}
                      onValueChange={(activePolicy) =>
                        onUpdateConfig({ activePolicy })
                      }
                    />
                  </div>
                </DockSection>
                <Separator />

                <DockSection title="Scroll Container">
                  <OptionGroup
                    ariaLabel="Scroll container"
                    value={config.scrollContainer}
                    options={SCROLL_CONTAINER_OPTIONS}
                    onValueChange={onScrollContainerChange}
                  />
                </DockSection>
              </>
            )}
          </div>
        </section>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-popover/95 p-1.5 shadow-md backdrop-blur-sm">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onBackToShowcase}
        >
          <ArrowLeftIcon aria-hidden="true" data-icon="inline-start" />
          {backLabel}
        </Button>
        {dockToolbarSlot}
        <Button
          type="button"
          variant={dockOpen ? "secondary" : "default"}
          size="sm"
          aria-expanded={dockOpen}
          aria-controls={dockOpen ? dockPanelId : undefined}
          onClick={onToggleDock}
        >
          {dockOpen ? (
            <>
              <ChevronDownIcon aria-hidden="true" data-icon="inline-start" />
              Hide Controls
            </>
          ) : (
            <>
              <ChevronUpIcon aria-hidden="true" data-icon="inline-start" />
              Show Controls
            </>
          )}
        </Button>
      </div>
    </aside>
  )
}
