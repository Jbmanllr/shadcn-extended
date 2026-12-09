"use client"

import {
  memo,
  useEffect,
  type ComponentType,
  type ReactNode,
  type RefObject,
} from "react"
import {
  ArrowUpIcon,
  BellIcon,
  CreditCardIcon,
  HomeIcon,
  KeyboardIcon,
  LayersIcon,
  MenuIcon,
  SparklesIcon,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  NavbarTrigger,
  useNavbarDisclosure,
  useNavbarLayout,
  useNavbarScroll,
  type BarBehavior,
  type BarBorder,
  type BarBreakpointValue,
  type BarChrome,
  type BarDensity,
  type BarEdgeOffset,
  type BarFill,
  type BarFlow,
  type BarItemDisplay,
  type BarKeyboardBehavior,
  type BarLandmark,
  type BarPreset,
  type BarRailMode,
  type BarScrollAxisMap,
  type BarShadow,
  type BarVisibility,
  type BarVisualAxisValue,
  type NavIndicatorActivePolicy,
} from "@/components/ui/navbar"
import { Separator } from "@/components/ui/separator"
import type { Breakpoint, EdgeDirection } from "@/lib/responsive-config"

export type PlaygroundDockCorner =
  "bottom-right" | "top-right" | "bottom-left" | "top-left"
export type PlaygroundLandmark = "hero" | "pricing"
export type ScrollContainerChoice = "window" | "custom"
export type SectionId = "hero" | "features" | "pricing" | "footer"
export type ContainerSizeChoice = "default" | "tall" | "narrow"
export type NavigationChoice =
  "links" | "responsive-menu" | "stock-menu" | "tooltips"
export type AccessoryChoice =
  "none" | "trailing" | "leading" | "above" | "below" | "rail-fab"

export type ScenarioId =
  | "1"
  | "2"
  | "3"
  | "4"
  | "5"
  | "6"
  | "7"
  | "8"
  | "9"
  | "10"
  | "11"
  | "12"
  | "13"
  | "14"

export interface ScenarioCatalogEntry {
  readonly id: ScenarioId
  readonly title: string
  readonly summary: string
  readonly badge: string
}

export interface PlaygroundDockCornerOptions {
  readonly dir?: "ltr" | "rtl"
  readonly flow?: BarFlow
  readonly isCustomScrollContainer?: boolean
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
  const mirrorsInRtl =
    (options?.flow ?? "inline") === "inline" ||
    options?.isCustomScrollContainer === true
  const physicalEdge =
    isRtl && mirrorsInRtl ? (edge === "left" ? "right" : "left") : edge
  return physicalEdge === "right" ? "bottom-left" : "bottom-right"
}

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

export interface AxisOverrides {
  readonly behavior: PresetOr<BarBehavior>
  readonly flow: PresetOr<BarFlow>
  readonly chrome: PresetOr<BarChrome>
  readonly fill: PresetOr<BarFill>
  readonly border: PresetOr<BarBorder>
  readonly shadow: PresetOr<BarShadow>
  readonly edgeOffset: PresetOr<BarEdgeOffset>
}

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

export const DEFAULT_OVERRIDES: AxisOverrides = {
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

export function buildWorkbenchProviderProps(
  config: WorkbenchConfig,
): CompiledWorkbenchProps {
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

  if (
    config.responsiveEdge === "bottom-left" ||
    config.responsiveEdge === "bottom-top"
  ) {
    const targetDesktopEdge =
      config.responsiveEdge === "bottom-left" ? "left" : "top"
    return {
      edge: { base: "bottom", md: targetDesktopEdge },
      preset,
      behavior: undefined,
      flow: { base: "overlay", md: "inline" },
      chrome: { base: "pill", md: "full" },
      fill: buildVisualAxisProp(config.overrides.fill, config.scrollPhaseScope),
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
        targetDesktopEdge === "left" && config.railMode !== "auto"
          ? config.railMode
          : undefined,
      visibility: undefined,
      landmark: config.landmark,
      keyboardBehavior: undefined,
    }
  }

  const edge = config.edge
  const isLateral = edge === "left" || edge === "right"
  const ov = config.overrides

  let behavior = ov.behavior === "preset" ? undefined : ov.behavior
  if (
    (behavior === "minimizable" && edge !== "bottom") ||
    (behavior === "static" && edge === "bottom")
  ) {
    behavior = undefined
  }

  let flow = ov.flow === "preset" ? undefined : ov.flow
  if (edge === "bottom" || behavior === "toggleable") {
    flow = flow === "inline" ? undefined : flow
  }
  if (isLateral && behavior === "retractable") {
    flow = "overlay"
  }

  const rawChrome: PresetOr<BarChrome> =
    ov.chrome === "contained" && edge !== "top" ? "preset" : ov.chrome
  const effectiveUsesInsetChrome =
    rawChrome === "pill" ||
    rawChrome === "contained" ||
    (rawChrome === "preset" &&
      (config.preset === "morph-pill" || config.preset === "floating-pill"))
  const visibility = resolveVisibilityRule(config.visibilityRule)
  if (
    visibility !== undefined &&
    isLateral &&
    flow !== "overlay" &&
    config.preset !== "morph-pill" &&
    config.preset !== "floating-pill"
  ) {
    flow = "overlay"
  }

  return {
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
    edgeOffset: buildVisualAxisProp(
      effectiveUsesInsetChrome ? ov.edgeOffset : "preset",
      config.scrollPhaseScope,
    ),
    density,
    itemDisplay:
      itemDisplay ??
      (edge === "top"
        ? WORKBENCH_TOP_AUTO_ITEM_DISPLAY
        : edge === "bottom"
          ? WORKBENCH_BOTTOM_AUTO_ITEM_DISPLAY
          : undefined),
    railMode:
      isLateral && config.railMode !== "auto" ? config.railMode : undefined,
    visibility,
    landmark: config.landmark,
    keyboardBehavior: edge === "bottom" ? config.keyboardBehavior : undefined,
  }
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

/**
 * Production-safe commit counter for the `<Navbar>` subtree. Subscribes to the
 * same split Navbar contexts as `<Navbar>` so counts increment identically in
 * dev, test, and production builds (where React strips `<Profiler onRender>`).
 */
export const NavbarCommitProbe = memo(function NavbarCommitProbe({
  counter,
}: {
  readonly counter: DomRenderCounter
}) {
  useNavbarLayout()
  useNavbarDisclosure()
  useNavbarScroll()

  useEffect(() => {
    counter.increment()
  })

  return null
})

/**
 * Production-safe commit counter for the `<NavbarInset>` subtree. Subscribes
 * exclusively to `useNavbarLayout()` (mirroring `<NavbarInset>`) so scroll
 * transitions keep the inset render count flat while layout changes increment it.
 */
export const InsetCommitProbe = memo(function InsetCommitProbe({
  counter,
}: {
  readonly counter: DomRenderCounter
}) {
  useNavbarLayout()

  useEffect(() => {
    counter.increment()
  })

  return null
})

export interface SectionLinkItem {
  readonly value: SectionId
  readonly label: string
  readonly Icon: ComponentType<{
    readonly "aria-hidden"?: boolean | "true" | "false"
  }>
  readonly badgeCount?: number
  readonly badgeDot?: boolean
  readonly badgeSrLabel?: string
}

export const SECTION_LINKS: readonly SectionLinkItem[] = [
  { value: "hero", label: "Overview", Icon: HomeIcon },
  { value: "features", label: "Architecture", Icon: LayersIcon },
  {
    value: "pricing",
    label: "Pricing",
    Icon: CreditCardIcon,
    badgeCount: 3,
    badgeSrLabel: "3 pricing updates",
  },
  {
    value: "footer",
    label: "Runway",
    Icon: BellIcon,
    badgeDot: true,
    badgeSrLabel: "Unread status notes",
  },
]

const HERO_HIGHLIGHTS = [
  {
    title: "4-Edge Zero-CLS Grid",
    description:
      "Constant DOM order (Navbar then NavbarInset) across top, bottom, left, and right edges.",
  },
  {
    title: "Split Context Isolation",
    description:
      "Layout, disclosure, actions, and discrete scroll contexts keep NavbarInset at zero scroll re-renders.",
  },
  {
    title: "Safari 26 & WCAG 2.4.11",
    description:
      "Post-transition hidden detaches off-screen glass backdrops while active-edge scroll-padding clears focus.",
  },
] as const

const FEATURE_CARDS = [
  {
    title: "6 Presets × Orthogonal Axes",
    tag: "Resolution Cascade",
    body: "Combine solid, glass, morph-pill, floating-pill, minimal, and rail presets with Breakpoint maps, Scroll Landmarks, thresholds, and directional visibility.",
  },
  {
    title: "Minimizable iOS 26 Pills",
    tag: "CSS :has()",
    body: "Bottom bars compact to the active item with first-child fallback, tap-to-expand without navigation reload, and inline NavbarAccessory collapse.",
  },
  {
    title: "Detached Handles & Dual Bars",
    tag: "createNavbarHandle()",
    body: "Cross-bar triggers stay mounted across SSR and hydration with zero scroll re-renders while nested providers merge --navbar-offset-* tokens.",
  },
  {
    title: "Zero-Coupling Stock Sidebar",
    tag: "Capability Isolated",
    body: "Pairs unmodified read-only stock Sidebar on desktop with mobile bottom pills, More Sheet triggers, or toggleable bars.",
  },
] as const

const PRICING_TIERS = [
  {
    name: "Leaf Primitives",
    price: "0 deps",
    cadence: "standalone",
    summary: "Capability-isolated bar hooks and contexts.",
    highlights: [
      "use-virtual-keyboard passive CSS vars",
      "use-scroll-state bound reveal() & retract()",
      "2D use-nav-indicator & LIFO Escape queue",
    ],
  },
  {
    name: "Unified Navbar",
    price: "4 edges",
    cadence: "single tree",
    summary: "Top mastheads, bottom pills, toggleable bars, and rails.",
    highlights: [
      "Single-tree bottom <-> left & bottom <-> top",
      "NavbarLabel, NavbarBadge, NavbarSeparator",
      "Automatic <nav> landmark deduplication",
    ],
  },
  {
    name: "Full Compositions",
    price: "14 scenes",
    cadence: "verified",
    summary: "Direct composition with menus, tooltips, and stock Sidebar.",
    highlights: [
      "SysthemeNavigationMenu Retraction Lock",
      "HybridActionTooltip along layout.popupSide",
      "3 zero-coupling stock Sidebar patterns",
    ],
  },
] as const

export interface PlaygroundPageSectionsProps {
  readonly asMain?: boolean
  readonly title?: string
  readonly subtitle?: string
  readonly headerSlot?: ReactNode
  readonly showAmbientTrigger?: boolean
  readonly heroRef?: RefObject<HTMLElement | null>
  readonly pricingRef?: RefObject<HTMLElement | null>
  readonly heroBadgeRef?: RefObject<HTMLSpanElement | null>
  readonly pricingBadgeRef?: RefObject<HTMLSpanElement | null>
  readonly externalInputRef?: RefObject<HTMLInputElement | null>
  readonly scrollContainer: ScrollContainerChoice
  readonly onJumpToSection: (sectionId: SectionId) => void
}

export const PlaygroundPageSections = memo(function PlaygroundPageSections({
  asMain = true,
  title = "Unified 4-Edge Navbar Playground",
  subtitle = "Exercise all four Edge Directions, single-tree Breakpoint transitions, 6 presets, minimizable & toggleable lifecycles, Navigation Rails, virtual-keyboard behavior, and all 14 canonical scenarios.",
  headerSlot,
  showAmbientTrigger = false,
  heroRef,
  pricingRef,
  heroBadgeRef,
  pricingBadgeRef,
  externalInputRef,
  scrollContainer,
  onJumpToSection,
}: PlaygroundPageSectionsProps) {
  const sectionsContent = (
    <>
      <section
        ref={heroRef}
        id="hero"
        aria-labelledby="playground-hero-heading"
        className="relative flex min-h-144 flex-col justify-center border-b border-border bg-muted/40 px-6 pt-24 pb-20"
      >
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
          {headerSlot}
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">Scroll Landmark: hero</Badge>
            {heroBadgeRef !== undefined ? (
              <Badge variant="outline">
                Phase:{" "}
                <span
                  ref={heroBadgeRef}
                  data-testid="playground-hero-landmark-phase"
                >
                  visible
                </span>
              </Badge>
            ) : null}
            <Badge variant="outline">
              Container:{" "}
              {scrollContainer === "window"
                ? "window"
                : "overflow-y: auto container"}
            </Badge>
          </div>

          <div className="flex max-w-3xl flex-col gap-3">
            <h1
              id="playground-hero-heading"
              className="wrap-break-word text-3xl font-semibold tracking-tight text-foreground sm:text-5xl"
            >
              {title}
            </h1>
            <p className="text-base text-muted-foreground sm:text-lg">
              {subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" onClick={() => onJumpToSection("features")}>
              <SparklesIcon aria-hidden="true" data-icon="inline-start" />
              Explore Architecture
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => onJumpToSection("pricing")}
            >
              Jump to Pricing Landmark
            </Button>
            {showAmbientTrigger ? (
              <NavbarTrigger
                data-testid="playground-ambient-trigger"
                render={<Button type="button" variant="secondary" />}
              >
                <MenuIcon aria-hidden="true" data-icon="inline-start" />
                Toggle Navigation Bar
              </NavbarTrigger>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-4 pt-4 sm:grid-cols-3">
            {HERO_HIGHLIGHTS.map((item) => (
              <Card key={item.title}>
                <CardHeader>
                  <CardTitle>
                    <h2>{item.title}</h2>
                  </CardTitle>
                  <CardDescription>{item.description}</CardDescription>
                </CardHeader>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section
        id="features"
        aria-labelledby="playground-features-heading"
        className="scroll-mt-(--navbar-offset-top,0px) border-b border-border px-6 py-24"
      >
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-8">
          <div className="flex max-w-2xl flex-col gap-2">
            <Badge variant="outline" className="w-fit">
              Architecture & Keyboard Bench
            </Badge>
            <h2
              id="playground-features-heading"
              className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
            >
              Orthogonal 4-edge axes & virtual-keyboard test bench
            </h2>
            <p className="text-sm text-muted-foreground">
              Focus the external input below or use the Virtual Keyboard
              Simulator in the control dock to observe bottom keyboardBehavior
              (hide vs lift) and WCAG 2.2 SC 2.4.11 focus clearance.
            </p>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>
                <h3 className="flex items-center gap-2">
                  <KeyboardIcon aria-hidden="true" className="size-4" />
                  External Editable Field (Virtual Keyboard Target)
                </h3>
              </CardTitle>
              <CardDescription>
                Focusing this external input while an on-screen keyboard is open
                hides a bottom Navbar under keyboardBehavior=&quot;hide&quot; or
                lifts it under keyboardBehavior=&quot;lift&quot;.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex max-w-md flex-col gap-2">
                <Input
                  ref={externalInputRef}
                  data-testid="playground-external-input"
                  aria-label="External page note"
                  placeholder="Type a note to test bottom keyboardBehavior…"
                />
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {FEATURE_CARDS.map((card) => (
              <Card key={card.title}>
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle>
                      <h3>{card.title}</h3>
                    </CardTitle>
                    <Badge variant="secondary">{card.tag}</Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">{card.body}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section
        ref={pricingRef}
        id="pricing"
        aria-labelledby="playground-pricing-heading"
        className="min-h-144 scroll-mt-(--navbar-offset-top,0px) border-b border-border bg-muted/30 px-6 py-24"
      >
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-8">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">Scroll Landmark: pricing</Badge>
              {pricingBadgeRef !== undefined ? (
                <Badge variant="outline">
                  Phase:{" "}
                  <span
                    ref={pricingBadgeRef}
                    data-testid="playground-pricing-landmark-phase"
                  >
                    upcoming
                  </span>
                </Badge>
              ) : null}
            </div>
            <h2
              id="playground-pricing-heading"
              className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
            >
              Pricing Scroll Landmark Section
            </h2>
            <p className="max-w-2xl text-sm text-muted-foreground">
              Scroll past this section to trigger Scroll Landmark chrome/fill
              morphing and declarative visibility transitions.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {PRICING_TIERS.map((tier) => (
              <Card key={tier.name} className="justify-between">
                <CardHeader>
                  <CardTitle>
                    <h3>{tier.name}</h3>
                  </CardTitle>
                  <CardDescription>{tier.summary}</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-col gap-4">
                    <div className="flex items-baseline gap-1">
                      <span className="text-2xl font-semibold text-foreground">
                        {tier.price}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        / {tier.cadence}
                      </span>
                    </div>
                    <ul className="flex flex-col gap-2 text-xs text-muted-foreground">
                      {tier.highlights.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <LayersIcon
                            aria-hidden="true"
                            className="mt-0.5 size-3.5 shrink-0 text-primary"
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>
    </>
  )

  const runwayContent = (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold text-foreground">
            End of Scroll Runway
          </h2>
          <p className="max-w-xl text-sm text-muted-foreground">
            Extra vertical runway ensures Scroll Landmarks reach the passed
            phase and verifies bottom clearance (--navbar-offset-bottom).
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onJumpToSection("hero")}
        >
          <ArrowUpIcon aria-hidden="true" data-icon="inline-start" />
          Back to Top
        </Button>
      </div>
      <Separator />
      <p className="text-xs text-muted-foreground">
        Systheme · Base UI Unified 4-Edge Navbar Playground
      </p>
    </div>
  )

  if (!asMain) {
    return (
      <div className="w-full">
        {sectionsContent}
        <section
          id="footer"
          aria-label="Scroll runway"
          className="min-h-dvh scroll-mt-(--navbar-offset-top,0px) bg-card px-6 py-20"
        >
          {runwayContent}
        </section>
      </div>
    )
  }

  return (
    <>
      <main className="w-full">{sectionsContent}</main>
      <footer
        id="footer"
        className="min-h-dvh scroll-mt-(--navbar-offset-top,0px) bg-card px-6 py-20"
      >
        {runwayContent}
      </footer>
    </>
  )
})
