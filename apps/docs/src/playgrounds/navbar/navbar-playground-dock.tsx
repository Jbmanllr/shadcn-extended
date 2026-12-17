"use client"

import {
  useCallback,
  useId,
  useMemo,
  useState,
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

import { OptionGroup, type OptionGroupItem } from "../option-group"
import {
  SCENARIO_CATALOG,
  getPlaygroundDockCorner,
  type AccessoryChoice,
  type AutoOr,
  type ContainerSizeChoice,
  type ControlAvailability,
  type DensityChoice,
  type DomRenderCounter,
  type NavigationChoice,
  type PlaygroundAction,
  type PlaygroundLandmark,
  type PlaygroundMode,
  type PlaygroundSessionSnapshot,
  type PresetOr,
  type ResponsiveEdgeChoice,
  type ScrollContainerChoice,
  type ScrollPhaseScope,
  type SelectControlAvailability,
  type VisibilityRuleChoice,
  type WorkbenchThreshold,
} from "./workbench-model"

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

const SCENARIO_OPTIONS = SCENARIO_CATALOG.map((item) => ({
  value: item.id,
  label: item.title,
}))

function PlaygroundAxisSelect<TValue extends string>({
  label,
  value,
  options,
  availability,
  onChange,
}: {
  readonly label: string
  readonly value: TValue
  readonly options: readonly OptionGroupItem<TValue>[]
  readonly availability?:
    ControlAvailability | SelectControlAvailability<TValue>
  readonly onChange: (next: TValue) => void
}) {
  const items = useMemo(
    () => Object.fromEntries(options.map((opt) => [opt.value, opt.label])),
    [options],
  )
  const disabled = availability?.disabled ?? false
  const disabledOptions =
    availability !== undefined && "disabledOptions" in availability
      ? availability.disabledOptions
      : undefined
  const triggerTitle =
    availability?.reason ??
    (availability !== undefined && "suppressedSelectionReason" in availability
      ? availability.suppressedSelectionReason
      : null) ??
    undefined

  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <Select
        value={value}
        items={items}
        disabled={disabled}
        onValueChange={(next) => {
          const matched = options.find((opt) => opt.value === next)
          if (
            matched !== undefined &&
            disabledOptions?.[matched.value] === undefined
          ) {
            onChange(matched.value)
          }
        }}
      >
        <SelectTrigger
          size="sm"
          aria-label={label}
          title={triggerTitle}
          className="w-full"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {options.map((opt) => {
              const optionReason = disabledOptions?.[opt.value]
              return (
                <SelectItem
                  key={opt.value}
                  value={opt.value}
                  disabled={optionReason !== undefined}
                  title={optionReason}
                >
                  {opt.label}
                </SelectItem>
              )
            })}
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

export interface PlaygroundRenderCounters {
  readonly navbar: DomRenderCounter
  readonly inset: DomRenderCounter
  readonly reset: () => void
}

function NavbarLiveInspector({
  counters,
}: {
  readonly counters: PlaygroundRenderCounters
}) {
  const layout = useNavbarLayout()
  const disclosure = useNavbarDisclosure()
  const scroll = useNavbarScroll<WorkbenchThreshold, PlaygroundLandmark>()
  const bindNavbar = useCallback(
    (node: HTMLSpanElement | null) => counters.navbar.bind(node),
    [counters.navbar],
  )
  const bindInset = useCallback(
    (node: HTMLSpanElement | null) => counters.inset.bind(node),
    [counters.inset],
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
          onClick={counters.reset}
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

export interface PlaygroundOskAdapter {
  readonly open: boolean
  readonly simulate: (scope: "external" | "internal" | "closed") => void
}

export interface PlaygroundControlDockProps {
  readonly session: PlaygroundSessionSnapshot
  readonly dispatch: (action: PlaygroundAction) => void
  readonly osk: PlaygroundOskAdapter
  readonly counters: PlaygroundRenderCounters
  readonly onBackToShowcase: () => void
  readonly backLabel?: string
  readonly dockToolbarSlot?: ReactNode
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
  session,
  dispatch,
  osk,
  counters,
  onBackToShowcase,
  backLabel = "Back to Showcase",
  dockToolbarSlot,
}: PlaygroundControlDockProps) {
  const [dockOpen, setDockOpen] = useState(true)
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

  const { mode, scenarioId, activeScenario, config, compiled, oskAccessory } =
    session
  const { controls } = compiled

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
                onClick={() => dispatch({ type: "reset-workbench" })}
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
              onValueChange={(nextMode) =>
                dispatch({ type: "set-mode", mode: nextMode })
              }
            />
            <NavbarLiveInspector counters={counters} />
            <Separator />

            <DockSection title="Virtual Keyboard Simulator (280px)">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant={osk.open ? "default" : "outline"}>
                  <KeyboardIcon aria-hidden="true" data-icon="inline-start" />
                  OSK: {osk.open ? "280px open" : "closed"}
                </Badge>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => osk.simulate("external")}
                >
                  External Input + OSK
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={!oskAccessory.available}
                  title={oskAccessory.unavailableTooltip ?? undefined}
                  onClick={() => osk.simulate("internal")}
                >
                  Accessory Input + OSK
                </Button>
                {osk.open ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="xs"
                    onClick={() => osk.simulate("closed")}
                  >
                    Close OSK
                  </Button>
                ) : null}
              </div>
              {oskAccessory.unavailableNotice !== null ? (
                <p
                  data-testid="keyboard-accessory-unavailable"
                  className="text-xs text-muted-foreground"
                >
                  {oskAccessory.unavailableNotice}
                </p>
              ) : null}
            </DockSection>
            <Separator />

            {mode === "scenarios" ? (
              <DockSection title="14 Canonical Real-World Scenarios">
                <PlaygroundAxisSelect
                  label="Real-World Scenario"
                  value={scenarioId}
                  options={SCENARIO_OPTIONS}
                  onChange={(nextScenarioId) =>
                    dispatch({
                      type: "select-scenario",
                      scenarioId: nextScenarioId,
                    })
                  }
                />
                <div className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="secondary">{activeScenario.badge}</Badge>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-xs"
                        aria-label="Previous scenario"
                        onClick={() =>
                          dispatch({ type: "step-scenario", delta: -1 })
                        }
                      >
                        <ChevronLeftIcon aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-xs"
                        aria-label="Next scenario"
                        onClick={() =>
                          dispatch({ type: "step-scenario", delta: 1 })
                        }
                      >
                        <ChevronRightIcon aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                  <div className="text-xs font-medium text-foreground">
                    {activeScenario.title}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {activeScenario.summary}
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
                    disabled={controls.edge.disabled}
                    onValueChange={(edge) =>
                      dispatch({ type: "update-config", patch: { edge } })
                    }
                  />
                  <OptionGroup
                    ariaLabel="Responsive edge transition"
                    value={config.responsiveEdge}
                    options={RESPONSIVE_EDGE_OPTIONS}
                    wrap
                    onValueChange={(responsiveEdge) =>
                      dispatch({
                        type: "update-config",
                        patch: { responsiveEdge },
                      })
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
                      dispatch({ type: "select-preset", preset })
                    }
                  />
                  <div className="flex flex-wrap gap-2">
                    <Toggle
                      variant="outline"
                      size="sm"
                      pressed={config.breakpointCascade}
                      onPressedChange={(breakpointCascade) =>
                        dispatch({
                          type: "update-config",
                          patch: { breakpointCascade },
                        })
                      }
                    >
                      Cascade (solid &lt; md)
                    </Toggle>
                    <Toggle
                      variant="outline"
                      size="sm"
                      pressed={config.pricingLandmarkShift}
                      disabled={controls.pricingLandmarkShift.disabled}
                      title={controls.pricingLandmarkShift.reason ?? undefined}
                      onPressedChange={(pricingLandmarkShift) =>
                        dispatch({
                          type: "update-config",
                          patch: { pricingLandmarkShift },
                        })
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
                      dispatch({
                        type: "update-config",
                        patch: { scrollPhaseScope },
                      })
                    }
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <PlaygroundAxisSelect
                      label="Bar Behavior"
                      value={config.overrides.behavior}
                      options={BEHAVIOR_OPTIONS}
                      availability={controls.behavior}
                      onChange={(value) =>
                        dispatch({
                          type: "update-override",
                          key: "behavior",
                          value,
                        })
                      }
                    />
                    <PlaygroundAxisSelect
                      label="Bar Flow"
                      value={config.overrides.flow}
                      options={FLOW_OPTIONS}
                      availability={controls.flow}
                      onChange={(value) =>
                        dispatch({
                          type: "update-override",
                          key: "flow",
                          value,
                        })
                      }
                    />
                    <PlaygroundAxisSelect
                      label="Bar Chrome"
                      value={config.overrides.chrome}
                      options={CHROME_OPTIONS}
                      availability={controls.chrome}
                      onChange={(value) =>
                        dispatch({
                          type: "update-override",
                          key: "chrome",
                          value,
                        })
                      }
                    />
                    <PlaygroundAxisSelect
                      label="Bar Fill"
                      value={config.overrides.fill}
                      options={FILL_OPTIONS}
                      onChange={(value) =>
                        dispatch({
                          type: "update-override",
                          key: "fill",
                          value,
                        })
                      }
                    />
                    <PlaygroundAxisSelect
                      label="Border"
                      value={config.overrides.border}
                      options={BORDER_OPTIONS}
                      onChange={(value) =>
                        dispatch({
                          type: "update-override",
                          key: "border",
                          value,
                        })
                      }
                    />
                    <PlaygroundAxisSelect
                      label="Shadow"
                      value={config.overrides.shadow}
                      options={SHADOW_OPTIONS}
                      onChange={(value) =>
                        dispatch({
                          type: "update-override",
                          key: "shadow",
                          value,
                        })
                      }
                    />
                    <PlaygroundAxisSelect
                      label="Edge Offset"
                      value={config.overrides.edgeOffset}
                      options={EDGE_OFFSET_OPTIONS}
                      availability={controls.edgeOffset}
                      onChange={(value) =>
                        dispatch({
                          type: "update-override",
                          key: "edgeOffset",
                          value,
                        })
                      }
                    />
                    <PlaygroundAxisSelect
                      label="Bar Item Display"
                      value={config.itemDisplay}
                      options={ITEM_DISPLAY_OPTIONS}
                      onChange={(itemDisplay) =>
                        dispatch({
                          type: "update-config",
                          patch: { itemDisplay },
                        })
                      }
                    />
                    <PlaygroundAxisSelect
                      label="Navigation Rail railMode"
                      value={config.railMode}
                      options={RAIL_MODE_OPTIONS}
                      availability={controls.railMode}
                      onChange={(railMode) =>
                        dispatch({
                          type: "update-config",
                          patch: { railMode },
                        })
                      }
                    />
                    <PlaygroundAxisSelect
                      label="Static landmark"
                      value={config.landmark}
                      options={LANDMARK_OPTIONS}
                      onChange={(landmark) =>
                        dispatch({
                          type: "update-config",
                          patch: { landmark },
                        })
                      }
                    />
                    <PlaygroundAxisSelect
                      label="Visibility rule"
                      value={config.visibilityRule}
                      options={VISIBILITY_OPTIONS}
                      availability={controls.visibilityRule}
                      onChange={(visibilityRule) =>
                        dispatch({
                          type: "update-config",
                          patch: { visibilityRule },
                        })
                      }
                    />
                    <PlaygroundAxisSelect
                      label="Bottom keyboardBehavior"
                      value={config.keyboardBehavior}
                      options={KEYBOARD_OPTIONS}
                      availability={controls.keyboardBehavior}
                      onChange={(keyboardBehavior) =>
                        dispatch({
                          type: "update-config",
                          patch: { keyboardBehavior },
                        })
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
                    disabled={controls.densityChoice.disabled}
                    onValueChange={(densityChoice) =>
                      dispatch({
                        type: "update-config",
                        patch: { densityChoice },
                      })
                    }
                  />
                  <div className="flex flex-wrap gap-2">
                    <Toggle
                      variant="outline"
                      size="sm"
                      pressed={config.scrollMorphDensity}
                      onPressedChange={(scrollMorphDensity) =>
                        dispatch({
                          type: "update-config",
                          patch: { scrollMorphDensity },
                        })
                      }
                    >
                      Scroll-morph density
                    </Toggle>
                    <OptionGroup
                      ariaLabel="Container dimensions"
                      value={config.containerSize}
                      options={CONTAINER_SIZE_OPTIONS}
                      disabled={controls.containerSize.disabled}
                      onValueChange={(containerSize) =>
                        dispatch({
                          type: "update-config",
                          patch: { containerSize },
                        })
                      }
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <PlaygroundAxisSelect
                      label="NavbarAccessory placement"
                      value={config.accessoryChoice}
                      options={ACCESSORY_OPTIONS}
                      onChange={(accessoryChoice) =>
                        dispatch({
                          type: "update-config",
                          patch: { accessoryChoice },
                        })
                      }
                    />
                    <PlaygroundAxisSelect
                      label="Navigation menu type"
                      value={config.navigationKind}
                      options={NAVIGATION_OPTIONS}
                      onChange={(navigationKind) =>
                        dispatch({
                          type: "update-config",
                          patch: { navigationKind },
                        })
                      }
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Toggle
                      variant="outline"
                      size="sm"
                      pressed={config.indicatorEnabled}
                      disabled={controls.indicatorEnabled.disabled}
                      title={controls.indicatorEnabled.reason ?? undefined}
                      onPressedChange={(indicatorEnabled) =>
                        dispatch({
                          type: "update-config",
                          patch: { indicatorEnabled },
                        })
                      }
                    >
                      2D Nav Indicator
                    </Toggle>
                    <Toggle
                      variant="outline"
                      size="sm"
                      pressed={config.customIndicator}
                      disabled={controls.customIndicator.disabled}
                      title={controls.customIndicator.reason ?? undefined}
                      onPressedChange={(customIndicator) =>
                        dispatch({
                          type: "update-config",
                          patch: { customIndicator },
                        })
                      }
                    >
                      Custom Indicator
                    </Toggle>
                    <OptionGroup
                      ariaLabel="Nav Indicator activePolicy"
                      value={config.activePolicy}
                      options={ACTIVE_POLICY_OPTIONS}
                      disabled={controls.activePolicy.disabled}
                      onValueChange={(activePolicy) =>
                        dispatch({
                          type: "update-config",
                          patch: { activePolicy },
                        })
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
                    onValueChange={(scrollContainer) =>
                      dispatch({
                        type: "set-scroll-container",
                        scrollContainer,
                      })
                    }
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
          onClick={() => setDockOpen((open) => !open)}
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
