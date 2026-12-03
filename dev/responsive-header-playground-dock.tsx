"use client"

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  type ReactNode,
  type RefObject,
} from "react"
import {
  ArrowLeftIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  RotateCcwIcon,
  SlidersHorizontalIcon,
} from "lucide-react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  useResponsiveHeaderLayout,
  useResponsiveHeaderScroll,
  type HeaderBehavior,
  type HeaderBorder,
  type HeaderChrome,
  type HeaderDensity,
  type HeaderFill,
  type HeaderFlow,
  type HeaderPreset,
  type HeaderScrollAxisMap,
  type HeaderShadow,
  type HeaderTopOffset,
  type HeaderVisualAxisValue,
  type NavIndicatorActivePolicy,
} from "@/components/ui/responsive-header"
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
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { Breakpoint } from "@/lib/responsive-config"

import type { ScrollContainerChoice } from "./responsive-header-playground-sections"

export type PresetOr<T extends string> = "preset" | T
export type DensityChoice = "neutral" | HeaderDensity
export type ContainerSizeChoice = "default" | "tall" | "narrow"
export type NavigationChoice = "links" | "menu"
export type ScrollPhaseScope = "both" | "atTop" | "scrolled"
export type PlaygroundLandmark = "hero" | "pricing"

export interface LabeledOption<TValue extends string> {
  readonly value: TValue
  readonly label: string
}

export interface AxisOverrides {
  readonly behavior: PresetOr<HeaderBehavior>
  readonly flow: PresetOr<HeaderFlow>
  readonly chrome: PresetOr<HeaderChrome>
  readonly fill: PresetOr<HeaderFill>
  readonly border: PresetOr<HeaderBorder>
  readonly shadow: PresetOr<HeaderShadow>
  readonly topOffset: PresetOr<HeaderTopOffset>
}

export interface PlaygroundConfig {
  readonly preset: HeaderPreset
  readonly breakpointCascade: boolean
  readonly scrollPhaseScope: ScrollPhaseScope
  readonly overrides: AxisOverrides
  readonly pricingLandmarkShift: boolean
  readonly containerSize: ContainerSizeChoice
  readonly densityChoice: DensityChoice
  readonly scrollMorphDensity: boolean
  readonly scrollContainer: ScrollContainerChoice
  readonly scrollProgressEnabled: boolean
  readonly navigationKind: NavigationChoice
  readonly indicatorEnabled: boolean
  readonly activePolicy: NavIndicatorActivePolicy
}

export interface DomRenderCounter {
  readonly bind: (element: HTMLSpanElement | null) => void
  readonly increment: () => void
  readonly reset: () => void
}

export function createDomRenderCounter(): DomRenderCounter {
  let count = 0
  let node: HTMLSpanElement | null = null
  const sync = () => {
    if (node !== null) {
      node.textContent = String(count)
    }
  }
  return Object.freeze({
    bind(element: HTMLSpanElement | null) {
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

function labeled<const T extends readonly string[]>(
  values: T,
): readonly LabeledOption<T[number]>[] {
  return values.map((value) => ({ value, label: value }))
}

function presetOr<const T extends readonly string[]>(
  values: T,
): readonly LabeledOption<PresetOr<T[number]>>[] {
  return [{ value: "preset", label: "Preset default" }, ...labeled(values)]
}

const PRESET_OPTIONS = labeled([
  "solid",
  "glass",
  "morph-pill",
  "floating-pill",
  "minimal",
] as const satisfies readonly HeaderPreset[])
const BEHAVIOR_OPTIONS = presetOr([
  "static",
  "sticky",
  "retractable",
] as const satisfies readonly HeaderBehavior[])
const FLOW_OPTIONS = presetOr([
  "inline",
  "overlay",
] as const satisfies readonly HeaderFlow[])
const CHROME_OPTIONS = presetOr([
  "full",
  "contained",
  "pill",
] as const satisfies readonly HeaderChrome[])
const FILL_OPTIONS = presetOr([
  "transparent",
  "solid",
  "glass",
] as const satisfies readonly HeaderFill[])
const BORDER_OPTIONS = presetOr([
  "none",
  "hairline",
] as const satisfies readonly HeaderBorder[])
const SHADOW_OPTIONS = presetOr([
  "none",
  "sm",
  "md",
] as const satisfies readonly HeaderShadow[])
const TOP_OFFSET_OPTIONS = presetOr([
  "none",
  "sm",
  "md",
] as const satisfies readonly HeaderTopOffset[])
const DENSITY_OPTIONS = labeled([
  "neutral",
  "xs",
  "sm",
  "md",
  "lg",
] as const satisfies readonly DensityChoice[])
const ACTIVE_POLICY_OPTIONS = labeled([
  "separate",
  "rest",
  "none",
] as const satisfies readonly NavIndicatorActivePolicy[])

const SCROLL_PHASE_OPTIONS: readonly LabeledOption<ScrollPhaseScope>[] = [
  { value: "both", label: "Both" },
  { value: "atTop", label: "At Top" },
  { value: "scrolled", label: "Scrolled" },
]
const CONTAINER_SIZE_OPTIONS: readonly LabeledOption<ContainerSizeChoice>[] = [
  { value: "default", label: "Default" },
  { value: "tall", label: "Tall (h-24)" },
  { value: "narrow", label: "Narrow (max-w-3xl)" },
]
const SCROLL_CONTAINER_OPTIONS: readonly LabeledOption<ScrollContainerChoice>[] =
  [
    { value: "window", label: "Window" },
    { value: "custom", label: "Custom Container" },
  ]
const NAVIGATION_OPTIONS: readonly LabeledOption<NavigationChoice>[] = [
  { value: "links", label: "Simple Links" },
  { value: "menu", label: "ResponsiveNavigationMenu" },
]

export const SCROLL_MORPH_DENSITY = {
  atTop: "lg",
  scrolled: "sm",
} as const satisfies HeaderScrollAxisMap<HeaderDensity, PlaygroundLandmark>

export const DEFAULT_OVERRIDES: AxisOverrides = {
  behavior: "preset",
  flow: "preset",
  chrome: "preset",
  fill: "preset",
  border: "preset",
  shadow: "preset",
  topOffset: "preset",
}

export const INITIAL_CONFIG: PlaygroundConfig = {
  preset: "morph-pill",
  breakpointCascade: false,
  scrollPhaseScope: "both",
  overrides: DEFAULT_OVERRIDES,
  pricingLandmarkShift: false,
  containerSize: "default",
  densityChoice: "neutral",
  scrollMorphDensity: false,
  scrollContainer: "window",
  scrollProgressEnabled: true,
  navigationKind: "links",
  indicatorEnabled: true,
  activePolicy: "separate",
}

function isOptionValue<TValue extends string>(
  value: string | null,
  options: readonly LabeledOption<TValue>[],
): value is TValue {
  return value !== null && options.some((option) => option.value === value)
}

export function buildVisualAxisProp<TValue extends string>(
  value: PresetOr<TValue>,
  scope: ScrollPhaseScope,
  landmarkOverrides?: Readonly<Partial<Record<PlaygroundLandmark, TValue>>>,
): HeaderVisualAxisValue<TValue, Breakpoint, PlaygroundLandmark> | undefined {
  const landmarks =
    landmarkOverrides !== undefined && Object.keys(landmarkOverrides).length > 0
      ? landmarkOverrides
      : undefined

  if (value === "preset") {
    return landmarks ? { landmarks } : undefined
  }
  if (scope === "both" && !landmarks) {
    return value
  }
  const landmarkPart = landmarks ? { landmarks } : {}
  if (scope === "atTop") {
    return { atTop: value, ...landmarkPart }
  }
  if (scope === "scrolled") {
    return { scrolled: value, ...landmarkPart }
  }
  return { atTop: value, scrolled: value, ...landmarkPart }
}

function PlaygroundAxisSelect<TValue extends string>({
  label,
  value,
  options,
  onChange,
}: {
  readonly label: string
  readonly value: TValue
  readonly options: readonly LabeledOption<TValue>[]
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
          if (isOptionValue(next, options)) {
            onChange(next)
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

function PlaygroundOptionGroup<TValue extends string>({
  ariaLabel,
  value,
  options,
  disabled = false,
  wrap = false,
  onChange,
}: {
  readonly ariaLabel: string
  readonly value: TValue
  readonly options: readonly LabeledOption<TValue>[]
  readonly disabled?: boolean
  readonly wrap?: boolean
  readonly onChange: (next: TValue) => void
}) {
  return (
    <ToggleGroup
      variant="outline"
      size="sm"
      spacing={wrap ? 1 : 0}
      aria-label={ariaLabel}
      disabled={disabled}
      className={cn(wrap && "flex-wrap")}
      value={[value]}
      onValueChange={(next) => {
        const picked = next[0] ?? null
        if (isOptionValue(picked, options)) {
          onChange(picked)
        }
      }}
    >
      {options.map((opt) => (
        <ToggleGroupItem key={opt.value} value={opt.value}>
          {opt.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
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
              className="shrink-0 font-medium text-foreground"
            >
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function PlaygroundInspector({
  heroBadgeRef,
  pricingBadgeRef,
  headerCounter,
  insetCounter,
  onResetCounters,
}: {
  readonly heroBadgeRef: RefObject<HTMLSpanElement | null>
  readonly pricingBadgeRef: RefObject<HTMLSpanElement | null>
  readonly headerCounter: DomRenderCounter
  readonly insetCounter: DomRenderCounter
  readonly onResetCounters: () => void
}) {
  const layout = useResponsiveHeaderLayout()
  const scroll = useResponsiveHeaderScroll<string, PlaygroundLandmark>()

  const heroPhase = scroll.landmarks.hero ?? "upcoming"
  const pricingPhase = scroll.landmarks.pricing ?? "upcoming"

  useEffect(() => {
    if (heroBadgeRef.current !== null) {
      heroBadgeRef.current.textContent = heroPhase
    }
    if (pricingBadgeRef.current !== null) {
      pricingBadgeRef.current.textContent = pricingPhase
    }
  }, [heroBadgeRef, heroPhase, pricingBadgeRef, pricingPhase])

  const setHeaderCountRef = useCallback(
    (element: HTMLSpanElement | null) => {
      headerCounter.bind(element)
    },
    [headerCounter],
  )
  const setInsetCountRef = useCallback(
    (element: HTMLSpanElement | null) => {
      insetCounter.bind(element)
    },
    [insetCounter],
  )

  const formatPresence = (present: boolean) =>
    present ? '"" (present)' : "absent"

  const scrollRows = [
    {
      key: "scrolled",
      value: String(scroll.scrolled),
      testId: "inspector-scrolled",
    },
    {
      key: "retracted",
      value: String(scroll.retracted),
      testId: "inspector-retracted",
    },
    {
      key: "direction",
      value: scroll.direction,
      testId: "inspector-direction",
    },
    {
      key: "activeLandmark",
      value: scroll.activeLandmark ?? "null",
      testId: "inspector-active-landmark",
    },
    {
      key: "passedLandmarks",
      value:
        scroll.passedLandmarks.length > 0
          ? scroll.passedLandmarks.join(", ")
          : "none",
      testId: "inspector-passed-landmarks",
      fullSpan: true,
    },
    { key: "hero", value: heroPhase },
    { key: "pricing", value: pricingPhase },
  ]

  const dataAttrs = [
    { key: "data-preset", value: scroll.preset },
    { key: "data-behavior", value: layout.behavior },
    { key: "data-flow", value: layout.flow },
    { key: "data-chrome", value: scroll.chrome },
    { key: "data-fill", value: scroll.fill },
    { key: "data-border", value: scroll.border },
    { key: "data-shadow", value: scroll.shadow },
    { key: "data-top-offset", value: scroll.topOffset },
    { key: "data-density", value: scroll.density ?? "absent" },
    { key: "data-scrolled", value: formatPresence(scroll.scrolled) },
    { key: "data-retracted", value: formatPresence(scroll.retracted) },
    { key: "data-locked", value: formatPresence(scroll.locked) },
    { key: "data-landmark", value: scroll.activeLandmark ?? "absent" },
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
          <div className="text-xs text-muted-foreground">
            ResponsiveHeader renders
          </div>
          <div className="font-mono text-sm font-semibold text-foreground">
            <span
              ref={setHeaderCountRef}
              data-testid="playground-header-render-count"
            >
              0
            </span>
          </div>
        </div>
        <div className="rounded-md border border-border bg-card px-2.5 py-1.5">
          <div className="text-xs text-muted-foreground">
            ResponsiveHeaderInset renders
          </div>
          <div className="font-mono text-sm font-semibold text-foreground">
            <span
              ref={setInsetCountRef}
              data-testid="playground-inset-render-count"
            >
              0
            </span>
          </div>
        </div>
      </div>

      <InspectorDefinitionGrid
        title="Discrete Scroll State"
        rows={scrollRows}
      />
      <Separator />
      <InspectorDefinitionGrid
        title="Active <header> data-* Attributes"
        rows={dataAttrs}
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
  readonly config: PlaygroundConfig
  readonly dockOpen: boolean
  readonly onToggleDock: () => void
  readonly onUpdateConfig: (patch: Partial<PlaygroundConfig>) => void
  readonly onUpdateOverride: <TKey extends keyof AxisOverrides>(
    key: TKey,
    value: AxisOverrides[TKey],
  ) => void
  readonly onResetOverrides: () => void
  readonly onScrollContainerChange: (next: ScrollContainerChoice) => void
  readonly onBackToShowcase: () => void
  readonly heroBadgeRef: RefObject<HTMLSpanElement | null>
  readonly pricingBadgeRef: RefObject<HTMLSpanElement | null>
  readonly headerCounter: DomRenderCounter
  readonly insetCounter: DomRenderCounter
  readonly onResetCounters: () => void
}

export function PlaygroundControlDock({
  config,
  dockOpen,
  onToggleDock,
  onUpdateConfig,
  onUpdateOverride,
  onResetOverrides,
  onScrollContainerChange,
  onBackToShowcase,
  heroBadgeRef,
  pricingBadgeRef,
  headerCounter,
  insetCounter,
  onResetCounters,
}: PlaygroundControlDockProps) {
  const dockPanelId = useId()

  return (
    <aside
      aria-label="Playground controls"
      className="fixed right-4 bottom-4 z-50 flex max-w-[calc(100vw-2rem)] flex-col items-end gap-2"
    >
      {dockOpen ? (
        <section
          id={dockPanelId}
          aria-labelledby="playground-dock-heading"
          className="flex max-h-[min(72dvh,38rem)] w-full flex-col overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-lg sm:w-104"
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
                Header Playground Controls
              </h2>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={onResetOverrides}
            >
              Reset Overrides
            </Button>
          </div>

          <div className="flex flex-col gap-4 overflow-y-auto p-4">
            <PlaygroundInspector
              heroBadgeRef={heroBadgeRef}
              pricingBadgeRef={pricingBadgeRef}
              headerCounter={headerCounter}
              insetCounter={insetCounter}
              onResetCounters={onResetCounters}
            />

            <Separator />

            <DockSection title="Preset">
              <PlaygroundOptionGroup
                ariaLabel="Header preset"
                value={config.preset}
                options={PRESET_OPTIONS}
                wrap
                onChange={(preset) => onUpdateConfig({ preset })}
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
                  Breakpoint cascade (solid &lt; md)
                </Toggle>
                <Toggle
                  variant="outline"
                  size="sm"
                  pressed={config.pricingLandmarkShift}
                  onPressedChange={(pricingLandmarkShift) =>
                    onUpdateConfig({ pricingLandmarkShift })
                  }
                >
                  Pricing Scroll Landmark shift
                </Toggle>
              </div>
            </DockSection>

            <Separator />

            <DockSection title="Breakpoint × Scroll Overrides">
              <PlaygroundOptionGroup
                ariaLabel="Visual override scroll scope"
                value={config.scrollPhaseScope}
                options={SCROLL_PHASE_OPTIONS}
                onChange={(scrollPhaseScope) =>
                  onUpdateConfig({ scrollPhaseScope })
                }
              />
              <div className="grid grid-cols-2 gap-2">
                <PlaygroundAxisSelect
                  label="Header Behavior"
                  value={config.overrides.behavior}
                  options={BEHAVIOR_OPTIONS}
                  onChange={(value) => onUpdateOverride("behavior", value)}
                />
                <PlaygroundAxisSelect
                  label="Header Flow"
                  value={config.overrides.flow}
                  options={FLOW_OPTIONS}
                  onChange={(value) => onUpdateOverride("flow", value)}
                />
                <PlaygroundAxisSelect
                  label="Header Chrome"
                  value={config.overrides.chrome}
                  options={CHROME_OPTIONS}
                  onChange={(value) => onUpdateOverride("chrome", value)}
                />
                <PlaygroundAxisSelect
                  label="Header Fill"
                  value={config.overrides.fill}
                  options={FILL_OPTIONS}
                  onChange={(value) => onUpdateOverride("fill", value)}
                />
                <PlaygroundAxisSelect
                  label="Border"
                  value={config.overrides.border}
                  options={BORDER_OPTIONS}
                  onChange={(value) => onUpdateOverride("border", value)}
                />
                <PlaygroundAxisSelect
                  label="Shadow"
                  value={config.overrides.shadow}
                  options={SHADOW_OPTIONS}
                  onChange={(value) => onUpdateOverride("shadow", value)}
                />
                <PlaygroundAxisSelect
                  label="Top Offset"
                  value={config.overrides.topOffset}
                  options={TOP_OFFSET_OPTIONS}
                  onChange={(value) => onUpdateOverride("topOffset", value)}
                />
              </div>
            </DockSection>

            <Separator />

            <DockSection title="Container Size vs Header Density">
              <PlaygroundOptionGroup
                ariaLabel="Header container dimensions"
                value={config.containerSize}
                options={CONTAINER_SIZE_OPTIONS}
                onChange={(containerSize) => onUpdateConfig({ containerSize })}
              />
              <PlaygroundOptionGroup
                ariaLabel="Header Density"
                value={config.densityChoice}
                options={DENSITY_OPTIONS}
                disabled={config.scrollMorphDensity}
                onChange={(densityChoice) => onUpdateConfig({ densityChoice })}
              />
              <Toggle
                variant="outline"
                size="sm"
                pressed={config.scrollMorphDensity}
                onPressedChange={(scrollMorphDensity) =>
                  onUpdateConfig({ scrollMorphDensity })
                }
              >
                Scroll-morph density (atTop: lg → scrolled: sm)
              </Toggle>
            </DockSection>

            <Separator />

            <DockSection title="Scroll Container & Progress">
              <PlaygroundOptionGroup
                ariaLabel="Scroll container"
                value={config.scrollContainer}
                options={SCROLL_CONTAINER_OPTIONS}
                onChange={onScrollContainerChange}
              />
              <Toggle
                variant="outline"
                size="sm"
                pressed={config.scrollProgressEnabled}
                onPressedChange={(scrollProgressEnabled) =>
                  onUpdateConfig({ scrollProgressEnabled })
                }
              >
                Opt-in --header-scroll-progress bar (scrollCssVars)
              </Toggle>
            </DockSection>

            <Separator />

            <DockSection title="Navigation & Nav Indicator">
              <PlaygroundOptionGroup
                ariaLabel="Navigation component"
                value={config.navigationKind}
                options={NAVIGATION_OPTIONS}
                onChange={(navigationKind) =>
                  onUpdateConfig({ navigationKind })
                }
              />
              <div className="flex flex-wrap items-center gap-2">
                <Toggle
                  variant="outline"
                  size="sm"
                  pressed={config.indicatorEnabled}
                  onPressedChange={(indicatorEnabled) =>
                    onUpdateConfig({ indicatorEnabled })
                  }
                >
                  Nav Indicator
                </Toggle>
                <PlaygroundOptionGroup
                  ariaLabel="Nav Indicator activePolicy"
                  value={config.activePolicy}
                  options={ACTIVE_POLICY_OPTIONS}
                  disabled={!config.indicatorEnabled}
                  onChange={(activePolicy) => onUpdateConfig({ activePolicy })}
                />
              </div>
            </DockSection>
          </div>
        </section>
      ) : null}

      <div className="flex items-center gap-2 rounded-xl border border-border bg-popover/95 p-1.5 shadow-md backdrop-blur-sm">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onBackToShowcase}
        >
          <ArrowLeftIcon aria-hidden="true" data-icon="inline-start" />
          Back to Showcase
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          aria-expanded={dockOpen}
          aria-controls={dockPanelId}
          onClick={onToggleDock}
        >
          {dockOpen ? (
            <ChevronDownIcon aria-hidden="true" data-icon="inline-start" />
          ) : (
            <ChevronUpIcon aria-hidden="true" data-icon="inline-start" />
          )}
          {dockOpen ? "Hide Controls" : "Show Controls"}
        </Button>
      </div>
    </aside>
  )
}
