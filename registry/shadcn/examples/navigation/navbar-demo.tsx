"use client"

import {
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
} from "react"
import {
  BellIcon,
  BookmarkIcon,
  CompassIcon,
  FolderKanbanIcon,
  HomeIcon,
  LayersIcon,
  MenuIcon,
  PanelBottomIcon,
  PlayIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  SparklesIcon,
  XIcon,
} from "lucide-react"

import { Adaptive } from "@/components/ui/adaptive"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import { NavLink, NavList, NavSection } from "@/components/ui/nav-list"
import {
  createNavbarHandle,
  Navbar,
  NavbarAccessory,
  NavbarActions,
  NavbarBadge,
  NavbarBrand,
  NavbarClose,
  NavbarContent,
  NavbarInset,
  NavbarItem,
  NavbarLabel,
  NavbarLayout,
  NavbarLink,
  NavbarList,
  NavbarNav,
  NavbarProvider,
  NavbarSeparator,
  NavbarTrigger,
  useNavbarDisclosure,
  useNavbarLayout,
  useNavbarScroll,
  type BarRailMode,
  type BarToggleableScrollBehavior,
} from "@/components/ui/navbar"
import {
  NavigationMenu,
  NavigationMenuList,
} from "@/components/ui/navigation-menu"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { useBarRetractionLock } from "@/lib/bar-retraction-lock-context"

export type NavbarDemoView = "top" | "bottom" | "on-demand" | "rail" | "dual"

export type NavbarDemoScenario = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11

export interface NavbarDemoProps {
  /** Initial top-level demo view when `defaultScenario` is omitted. Defaults to `"top"`. */
  readonly defaultView?: NavbarDemoView | undefined
  /** Optional initial canonical scenario (`1`–`11`) selecting both the view and preset. */
  readonly defaultScenario?: NavbarDemoScenario | undefined
}

const DEMO_VIEWS: readonly {
  readonly id: NavbarDemoView
  readonly label: string
  readonly defaultScenario: NavbarDemoScenario
  readonly scenarios: readonly {
    readonly id: NavbarDemoScenario
    readonly shortLabel: string
    readonly summary: string
  }[]
}[] = [
  {
    id: "top",
    label: "Top Bars",
    defaultScenario: 1,
    scenarios: [
      {
        id: 1,
        shortLabel: "1 · Morph Pill",
        summary:
          "Scroll the preview to watch the transparent header morph into a compact glass pill.",
      },
      {
        id: 2,
        shortLabel: "2 · SaaS Menu",
        summary:
          "Scroll down to retract the top bar; open the Platform menu to hold a Retraction Lock.",
      },
    ],
  },
  {
    id: "bottom",
    label: "Bottom Pills",
    defaultScenario: 5,
    scenarios: [
      {
        id: 3,
        shortLabel: "3 · Glass Pill",
        summary:
          "Floating glass bottom pill with 5 icon destinations, resting Nav Indicator, and badges.",
      },
      {
        id: 4,
        shortLabel: "4 · Reading Bar",
        summary:
          "Retractable bottom bar that slides away while scrolling down and hides when typing.",
      },
      {
        id: 5,
        shortLabel: "5 · Minimizable",
        summary:
          "Scroll down to collapse the bottom pill and mini-player into a compact floating bar.",
      },
    ],
  },
  {
    id: "on-demand",
    label: "On-Demand & Lateral",
    defaultScenario: 6,
    scenarios: [
      {
        id: 6,
        shortLabel: "6 · Toggleable",
        summary:
          "On-demand bottom overlay dock toggled via button, shortcut, or Escape.",
      },
      {
        id: 7,
        shortLabel: "7 · Lateral Pill",
        summary:
          "Floating right overlay pill that retracts on scroll and reappears at Scroll Landmarks.",
      },
    ],
  },
  {
    id: "rail",
    label: "Navigation Rails",
    defaultScenario: 8,
    scenarios: [
      {
        id: 8,
        shortLabel: "8 · Left Rail",
        summary:
          "Vertical Navigation Rail with icon, collapsed, and expanded width states.",
      },
      {
        id: 9,
        shortLabel: "9 · Bottom → Left",
        summary:
          "Single navigation tree adapting from a mobile bottom pill to a desktop left Navigation Rail.",
      },
      {
        id: 10,
        shortLabel: "10 · Bottom → Top",
        summary:
          "Single navigation tree adapting from a mobile bottom pill to a desktop top bar.",
      },
    ],
  },
  {
    id: "dual",
    label: "Dual Bars & Handle",
    defaultScenario: 11,
    scenarios: [
      {
        id: 11,
        shortLabel: "11 · Dual + Handle",
        summary:
          "Top header bar paired with a toggleable bottom dock controlled through a shared handle.",
      },
    ],
  },
] as const

const RESPONSIVE_NAV_MENU = {
  base: "drawer",
  md: "navigation-menu",
} as const

const MORPH_DENSITY = {
  atTop: "md",
  scrolled: "sm",
} as const

const RESPONSIVE_TOP_ITEM_DISPLAY = {
  base: "icon",
  sm: "icon-label",
} as const

const BOTTOM_TO_LEFT_EDGE = { base: "bottom", md: "left" } as const
const BOTTOM_TO_LEFT_PRESET = { base: "floating-pill", md: "rail" } as const
const BOTTOM_TO_LEFT_CHROME = { base: "pill", md: "full" } as const
const BOTTOM_TO_LEFT_FLOW = { base: "overlay", md: "inline" } as const

const BOTTOM_TO_TOP_EDGE = { base: "bottom", md: "top" } as const
const BOTTOM_TO_TOP_CHROME = { base: "pill", md: "full" } as const
const BOTTOM_TO_TOP_FLOW = { base: "overlay", md: "inline" } as const

const LATERAL_LANDMARK_VISIBILITY = {
  landmarks: {
    projects: "visible",
  },
} as const

const DEMO_SCROLL_RANGE = {
  start: 0,
  end: 240,
} as const

type TopDemoPreset = "minimal" | "glass" | "solid"
type ReadingKeyboardBehavior = "hide" | "lift"

interface PreviewSection {
  readonly id: string
  readonly badge: string
  readonly title: string
  readonly description: string
}

const PREVIEW_SECTIONS: readonly PreviewSection[] = [
  {
    id: "overview",
    badge: "4-Edge Engine",
    title: "Unified top, bottom, left, and right navigation",
    description:
      "Configures static or Breakpoint-mapped Edge Directions with compile-time effective-edge narrowing and zero-CLS double-layer backdrops.",
  },
  {
    id: "explore",
    badge: "Bar Item Display",
    title: "CSS-driven labels, badges, and 2D Nav Indicator",
    description:
      "Adapts NavbarLabel, NavbarBadge, and NavbarSeparator across icon, stacked, icon-label, railMode, and minimized states with zero scroll re-renders.",
  },
  {
    id: "projects",
    badge: "Safari 26 & WCAG 2.2",
    title: "Post-transition hidden layers and focus clearance",
    description:
      "Applies inert immediately and hidden after transform completion while reserving bottom inset and scroll-padding clearance.",
  },
  {
    id: "inbox",
    badge: "Dry Primitives",
    title: "Shared Retraction Lock and LIFO Escape unwinding",
    description:
      "Coordinates NavList popups, Drawers, Sheets, and detached createNavbarHandle() controls without circular coupling.",
  },
] as const

function isNavbarDemoView(value: unknown): value is NavbarDemoView {
  return (
    value === "top" ||
    value === "bottom" ||
    value === "on-demand" ||
    value === "rail" ||
    value === "dual"
  )
}

function isNavbarDemoScenario(value: unknown): value is NavbarDemoScenario {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 11
  )
}

function isRailMode(value: unknown): value is BarRailMode {
  return value === "icon" || value === "collapsed" || value === "expanded"
}

function isTopDemoPreset(value: unknown): value is TopDemoPreset {
  return value === "minimal" || value === "glass" || value === "solid"
}

function isReadingKeyboardBehavior(
  value: unknown,
): value is ReadingKeyboardBehavior {
  return value === "hide" || value === "lift"
}

function isToggleableScrollBehavior(
  value: unknown,
): value is BarToggleableScrollBehavior {
  return (
    value === "pinned" || value === "retractable" || value === "minimizable"
  )
}

function resolveViewForScenario(scenario: NavbarDemoScenario): NavbarDemoView {
  for (const view of DEMO_VIEWS) {
    if (view.scenarios.some((entry) => entry.id === scenario)) {
      return view.id
    }
  }
  return "top"
}

function resolveDefaultScenarioForView(
  view: NavbarDemoView,
): NavbarDemoScenario {
  const entry = DEMO_VIEWS.find((candidate) => candidate.id === view)
  return entry?.defaultScenario ?? 1
}

interface DemoSectionAnchorProps extends ComponentProps<"a"> {
  readonly sectionId: string
  readonly onSelectSection: (sectionId: string) => void
}

function DemoSectionAnchor({
  sectionId,
  onSelectSection,
  onClick,
  ...props
}: DemoSectionAnchorProps) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event)
    if (event.defaultPrevented) {
      return
    }
    event.preventDefault()
    onSelectSection(sectionId)
  }

  return <a href={`#${sectionId}`} onClick={handleClick} {...props} />
}

function NavbarLiveStatusStrip({
  scenario,
  activeSection,
  progressOutputRef,
}: {
  readonly scenario: NavbarDemoScenario
  readonly activeSection: string
  readonly progressOutputRef?: { current: HTMLSpanElement | null } | undefined
}) {
  const layout = useNavbarLayout()
  const disclosure = useNavbarDisclosure()
  const scroll = useNavbarScroll()

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-4 py-2 text-xs">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="secondary">Scenario #{scenario}</Badge>
        <Badge variant="outline">Edge: {layout.edge}</Badge>
        <Badge variant="outline">Chrome: {scroll.chrome}</Badge>
        <Badge variant="outline">Behavior: {layout.behavior}</Badge>
        {disclosure.toggleable ? (
          <Badge variant="outline">
            Disclosure: {disclosure.open ? "Open" : "Closed"}
          </Badge>
        ) : null}
        {progressOutputRef !== undefined ? (
          <Badge variant="outline">
            Progress: <span ref={progressOutputRef}>0%</span>
          </Badge>
        ) : null}
        {scroll.minimized ? <Badge>Minimized</Badge> : null}
        {scroll.retracted ? <Badge variant="outline">Retracted</Badge> : null}
      </div>
      <span className="text-muted-foreground">
        Active:{" "}
        <span className="font-medium text-foreground">{activeSection}</span>
      </span>
    </div>
  )
}

interface DemoSharedState {
  readonly scrollContainerRef: { current: HTMLDivElement | null }
  readonly activeSection: string
  readonly onSelectSection: (sectionId: string) => void
  readonly landmarkRef: { current: HTMLDivElement | null }
}

interface DemoDestinationSpec {
  readonly id: string
  readonly label: string
  readonly Icon: typeof HomeIcon
  readonly badgeDot?: boolean
  readonly badgeCount?: number
  readonly badgeSrLabel?: string
}

const DEMO_DESTINATIONS: readonly DemoDestinationSpec[] = [
  { id: "overview", label: "Home", Icon: HomeIcon },
  { id: "explore", label: "Explore", Icon: CompassIcon },
  {
    id: "projects",
    label: "Projects",
    Icon: FolderKanbanIcon,
    badgeDot: true,
    badgeSrLabel: "Updated projects",
  },
  {
    id: "inbox",
    label: "Inbox",
    Icon: BellIcon,
    badgeCount: 3,
    badgeSrLabel: "3 unread notifications",
  },
]

const FIFTH_DEMO_DESTINATION: DemoDestinationSpec = {
  id: "saved",
  label: "Saved",
  Icon: BookmarkIcon,
}

function DemoDestinationNav({
  shared,
  ariaLabel,
  showFifthItem = false,
}: {
  readonly shared: DemoSharedState
  readonly ariaLabel?: string
  readonly showFifthItem?: boolean
}) {
  const items = showFifthItem
    ? [...DEMO_DESTINATIONS, FIFTH_DEMO_DESTINATION]
    : DEMO_DESTINATIONS

  return (
    <NavbarNav aria-label={ariaLabel}>
      <NavbarList>
        {items.map((item) => (
          <NavbarItem key={item.id}>
            <NavbarLink
              active={shared.activeSection === item.id}
              render={
                <DemoSectionAnchor
                  sectionId={item.id}
                  onSelectSection={shared.onSelectSection}
                />
              }
            >
              <item.Icon aria-hidden="true" />
              <NavbarLabel>{item.label}</NavbarLabel>
              {item.badgeDot === true ? (
                <NavbarBadge dot srLabel={item.badgeSrLabel} />
              ) : null}
              {item.badgeCount !== undefined ? (
                <NavbarBadge
                  count={item.badgeCount}
                  srLabel={item.badgeSrLabel}
                />
              ) : null}
            </NavbarLink>
          </NavbarItem>
        ))}
      </NavbarList>
    </NavbarNav>
  )
}

interface DemoScenarioShellProps {
  readonly scenario: NavbarDemoScenario
  readonly shared: DemoSharedState
  readonly navbarAriaLabel?: string
  readonly navAriaLabel?: string
  readonly showFifthItem?: boolean
  readonly brand?: ReactNode
  readonly actions?: ReactNode
  readonly beforeContent?: ReactNode
  readonly afterContent?: ReactNode
  readonly headerSlot?: ReactNode
  readonly padTopForOverlay?: boolean
  readonly progressOutputRef?: { current: HTMLSpanElement | null } | undefined
  readonly children?: ReactNode
}

function DemoScenarioShell({
  scenario,
  shared,
  navbarAriaLabel,
  navAriaLabel,
  showFifthItem,
  brand,
  actions,
  beforeContent,
  afterContent,
  headerSlot,
  padTopForOverlay,
  progressOutputRef,
  children,
}: DemoScenarioShellProps) {
  return (
    <NavbarLayout>
      <Navbar aria-label={navbarAriaLabel}>
        {beforeContent}
        <NavbarContent>
          {brand}
          {children ?? (
            <DemoDestinationNav
              shared={shared}
              ariaLabel={navAriaLabel}
              showFifthItem={showFifthItem}
            />
          )}
          {actions}
        </NavbarContent>
        {afterContent}
      </Navbar>
      <NavbarInset>
        <DemoScrollableFeed
          scenario={scenario}
          shared={shared}
          headerSlot={headerSlot}
          padTopForOverlay={padTopForOverlay}
          progressOutputRef={progressOutputRef}
        />
      </NavbarInset>
    </NavbarLayout>
  )
}

function DemoScrollableFeed({
  scenario,
  shared,
  headerSlot,
  padTopForOverlay = false,
  progressOutputRef,
}: {
  readonly scenario: NavbarDemoScenario
  readonly shared: DemoSharedState
  readonly headerSlot?: ReactNode
  readonly padTopForOverlay?: boolean
  readonly progressOutputRef?: { current: HTMLSpanElement | null } | undefined
}) {
  return (
    <div className="flex flex-col">
      {padTopForOverlay ? <div className="h-14 shrink-0" /> : null}
      <NavbarLiveStatusStrip
        scenario={scenario}
        activeSection={shared.activeSection}
        progressOutputRef={progressOutputRef}
      />
      {headerSlot !== undefined ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
          {headerSlot}
        </div>
      ) : null}
      <div className="flex flex-col gap-4 p-5 pb-80">
        {PREVIEW_SECTIONS.map((section, index) => (
          <div
            key={section.id}
            ref={index === 2 ? shared.landmarkRef : undefined}
            data-preview-section={section.id}
            className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <Badge variant="outline" className="w-fit">
                {section.badge}
              </Badge>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => shared.onSelectSection(section.id)}
              >
                Focus section
              </Button>
            </div>
            <p className="text-sm font-semibold text-foreground">
              {section.title}
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {section.description}
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}

function DemoResponsiveMenuContent({
  shared,
}: {
  readonly shared: DemoSharedState
}) {
  const restorePreview = useRef(false)
  const overlay = useAdaptiveOverlay({
    nativeSurface: "navigation-menu",
    responsive: RESPONSIVE_NAV_MENU,
    onOpenChange(open, details) {
      restorePreview.current = !open && details.reason === "destination-missing"
    },
    onOpenChangeComplete(open) {
      if (!open && restorePreview.current) {
        queueMicrotask(() =>
          shared.scrollContainerRef.current?.focus({ preventScroll: true }),
        )
      }
    },
  })
  const [desktopMenuValue, setDesktopMenuValue] = useState<string | null>(null)
  useBarRetractionLock(overlay.open || desktopMenuValue !== null)

  const navItems = (
    <>
      <NavSection
        value="platform"
        title={
          <span className="inline-flex items-center gap-1.5">
            <CompassIcon className="size-4 shrink-0" aria-hidden="true" />
            <NavbarLabel>Platform</NavbarLabel>
          </span>
        }
        contentClassName="md:w-64"
      >
        <NavLink
          active={shared.activeSection === "overview"}
          render={
            <DemoSectionAnchor
              sectionId="overview"
              onSelectSection={shared.onSelectSection}
            />
          }
        >
          <span className="flex flex-col gap-0.5">
            <span className="font-medium">Overview</span>
            <span className="text-xs text-muted-foreground">
              4-edge compile-time axis narrowing
            </span>
          </span>
        </NavLink>
        <NavLink
          active={shared.activeSection === "explore"}
          render={
            <DemoSectionAnchor
              sectionId="explore"
              onSelectSection={shared.onSelectSection}
            />
          }
        >
          <span className="flex flex-col gap-0.5">
            <span className="font-medium">Explore</span>
            <span className="text-xs text-muted-foreground">
              Bar Item Display &amp; 2D Nav Indicator
            </span>
          </span>
        </NavLink>
      </NavSection>
      <NavLink
        active={shared.activeSection === "projects"}
        render={
          <DemoSectionAnchor
            sectionId="projects"
            onSelectSection={shared.onSelectSection}
          />
        }
      >
        <NavbarLabel>Projects</NavbarLabel>
      </NavLink>
      <NavLink
        active={shared.activeSection === "inbox"}
        render={
          <DemoSectionAnchor
            sectionId="inbox"
            onSelectSection={shared.onSelectSection}
          />
        }
      >
        <NavbarLabel>Changelog</NavbarLabel>
      </NavLink>
    </>
  )

  return (
    <>
      <Adaptive
        overlay={overlay}
        base={
          <Drawer
            {...overlay.root}
            swipeDirection={overlay.drawerSwipeDirection}
            showSwipeHandle
          >
            <DrawerTrigger
              {...overlay.trigger}
              render={<Button variant="outline" size="sm" />}
            >
              <MenuIcon data-icon="inline-start" aria-hidden="true" />
              <NavbarLabel>Menu</NavbarLabel>
            </DrawerTrigger>
            <DrawerContent {...overlay.content}>
              <DrawerHeader>
                <DrawerTitle>Product Navigation</DrawerTitle>
                <DrawerDescription>
                  Holds a 4-edge Retraction Lock across NavigationMenu and
                  Drawer Surfaces.
                </DrawerDescription>
              </DrawerHeader>
              <div className="p-4 pt-2">
                <NavList mode="accordion" onNavigate={overlay.close}>
                  {navItems}
                </NavList>
              </div>
            </DrawerContent>
          </Drawer>
        }
        md={null}
      />
      <Adaptive
        md={
          <NavigationMenu
            aria-label="Product sections"
            value={desktopMenuValue}
            onValueChange={(nextValue) => {
              setDesktopMenuValue(
                typeof nextValue === "string" && nextValue.length > 0
                  ? nextValue
                  : null,
              )
            }}
          >
            <NavigationMenuList>{navItems}</NavigationMenuList>
          </NavigationMenu>
        }
      />
    </>
  )
}

export function NavbarDemo({
  defaultView = "top",
  defaultScenario,
}: NavbarDemoProps = {}) {
  const initialScenario: NavbarDemoScenario =
    defaultScenario ?? resolveDefaultScenarioForView(defaultView)
  const initialView: NavbarDemoView =
    defaultScenario !== undefined
      ? resolveViewForScenario(defaultScenario)
      : defaultView

  const [activeView, setActiveView] = useState<NavbarDemoView>(initialView)
  const [scenario, setScenario] = useState<NavbarDemoScenario>(initialScenario)
  const [railMode, setRailMode] = useState<BarRailMode>("collapsed")
  const [topPreset, setTopPreset] = useState<TopDemoPreset>("minimal")
  const [readingKeyboardBehavior, setReadingKeyboardBehavior] =
    useState<ReadingKeyboardBehavior>("hide")
  const [toggleScrollBehavior, setToggleScrollBehavior] =
    useState<BarToggleableScrollBehavior>("pinned")
  const [activeSection, setActiveSection] = useState("overview")

  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const landmarkRef = useRef<HTMLDivElement>(null)
  const progressOutputRef = useRef<HTMLSpanElement>(null)
  const dualBottomHandle = useMemo(() => createNavbarHandle(), [])

  const handleScrollProgress = (metrics: { readonly progress: number }) => {
    if (progressOutputRef.current !== null) {
      progressOutputRef.current.textContent = `${Math.round(metrics.progress * 100)}%`
    }
  }

  const landmarksMap = useMemo(
    () => ({
      projects: landmarkRef,
    }),
    [],
  )

  const resetPreviewScroll = () => {
    const el = scrollContainerRef.current
    if (el !== null) {
      el.scrollTo({ top: 0 })
    }
  }

  const handleSelectView = (nextView: NavbarDemoView) => {
    setActiveView(nextView)
    setScenario(resolveDefaultScenarioForView(nextView))
    resetPreviewScroll()
  }

  const handleSelectScenario = (nextScenario: NavbarDemoScenario) => {
    setScenario(nextScenario)
    setActiveView(resolveViewForScenario(nextScenario))
    resetPreviewScroll()
  }

  const handleSelectSection = (sectionId: string) => {
    setActiveSection(sectionId)
    const container = scrollContainerRef.current
    if (container === null) {
      return
    }
    if (sectionId === "overview") {
      container.scrollTo({ top: 0, behavior: "smooth" })
      return
    }
    const target = container.querySelector<HTMLElement>(
      `[data-preview-section="${sectionId}"]`,
    )
    if (target !== null) {
      container.scrollTo({
        top: Math.max(0, target.offsetTop - 64),
        behavior: "smooth",
      })
    }
  }

  const shared: DemoSharedState = {
    scrollContainerRef,
    activeSection,
    onSelectSection: handleSelectSection,
    landmarkRef,
  }

  const activeViewMeta =
    DEMO_VIEWS.find((entry) => entry.id === activeView) ?? DEMO_VIEWS[0]
  const activeScenarioMeta =
    activeViewMeta.scenarios.find((entry) => entry.id === scenario) ??
    activeViewMeta.scenarios[0]

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ToggleGroup
          aria-label="Navbar demo view"
          variant="outline"
          size="sm"
          className="max-w-full flex-wrap"
          value={[activeView]}
          onValueChange={(values) => {
            const candidate = values[0]
            if (isNavbarDemoView(candidate)) {
              handleSelectView(candidate)
            }
          }}
        >
          {DEMO_VIEWS.map((view) => (
            <ToggleGroupItem key={view.id} value={view.id}>
              {view.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        {activeViewMeta.scenarios.length > 1 ? (
          <ToggleGroup
            aria-label="Scenario preset"
            variant="outline"
            size="sm"
            className="max-w-full flex-wrap"
            value={[String(scenario)]}
            onValueChange={(values) => {
              const parsed = Number(values[0])
              if (isNavbarDemoScenario(parsed)) {
                handleSelectScenario(parsed)
              }
            }}
          >
            {activeViewMeta.scenarios.map((entry) => (
              <ToggleGroupItem key={entry.id} value={String(entry.id)}>
                {entry.shortLabel}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        ) : null}
      </div>

      <p className="text-xs text-muted-foreground">
        {activeScenarioMeta.summary}
      </p>

      <div
        ref={scrollContainerRef}
        role="region"
        tabIndex={0}
        aria-label="Navbar scroll preview"
        className="relative h-96 overflow-y-auto rounded-xl border border-border bg-background focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        {scenario === 1 ? (
          <NavbarProvider
            container={scrollContainerRef}
            preset="morph-pill"
            flow="overlay"
            landmark="banner"
            density={MORPH_DENSITY}
            itemDisplay={RESPONSIVE_TOP_ITEM_DISPLAY}
            landmarks={landmarksMap}
            range={DEMO_SCROLL_RANGE}
            onScrollProgress={handleScrollProgress}
          >
            <DemoScenarioShell
              scenario={1}
              shared={shared}
              navAriaLabel="Primary"
              padTopForOverlay
              progressOutputRef={progressOutputRef}
              brand={
                <NavbarBrand>
                  <LayersIcon aria-hidden="true" />
                  <NavbarLabel>Acme</NavbarLabel>
                </NavbarBrand>
              }
              actions={
                <NavbarActions>
                  <NavbarSeparator />
                  <Button
                    size="sm"
                    onClick={() => handleSelectSection("projects")}
                  >
                    Start
                  </Button>
                </NavbarActions>
              }
            />
          </NavbarProvider>
        ) : null}

        {scenario === 2 ? (
          <NavbarProvider
            container={scrollContainerRef}
            edge="top"
            preset={topPreset}
            behavior="retractable"
            landmark="banner"
          >
            <DemoScenarioShell
              scenario={2}
              shared={shared}
              headerSlot={
                <>
                  <span className="text-xs text-muted-foreground">
                    Top BarPreset (minimal, glass, solid):
                  </span>
                  <ToggleGroup
                    aria-label="Top bar preset"
                    variant="outline"
                    size="sm"
                    className="max-w-full flex-wrap"
                    value={[topPreset]}
                    onValueChange={(values) => {
                      const next = values[0]
                      if (isTopDemoPreset(next)) {
                        setTopPreset(next)
                      }
                    }}
                  >
                    <ToggleGroupItem value="minimal">Minimal</ToggleGroupItem>
                    <ToggleGroupItem value="glass">Glass</ToggleGroupItem>
                    <ToggleGroupItem value="solid">Solid</ToggleGroupItem>
                  </ToggleGroup>
                </>
              }
              brand={
                <NavbarBrand>
                  <LayersIcon aria-hidden="true" />
                  <span>Acme Docs</span>
                </NavbarBrand>
              }
              actions={
                <NavbarActions>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleSelectSection("inbox")}
                  >
                    Deploy
                  </Button>
                </NavbarActions>
              }
            >
              <DemoResponsiveMenuContent shared={shared} />
            </DemoScenarioShell>
          </NavbarProvider>
        ) : null}

        {scenario === 3 ? (
          <NavbarProvider
            container={scrollContainerRef}
            edge="bottom"
            preset="floating-pill"
            itemDisplay="icon"
            landmark="navigation"
          >
            <DemoScenarioShell
              scenario={3}
              shared={shared}
              navbarAriaLabel="App destinations"
              showFifthItem
            />
          </NavbarProvider>
        ) : null}

        {scenario === 4 ? (
          <NavbarProvider
            container={scrollContainerRef}
            edge="bottom"
            behavior="retractable"
            chrome="pill"
            fill="glass"
            edgeOffset="sm"
            keyboardBehavior={readingKeyboardBehavior}
            landmark="navigation"
          >
            <DemoScenarioShell
              scenario={4}
              shared={shared}
              navbarAriaLabel="Reading destinations"
              headerSlot={
                <>
                  <span className="text-xs text-muted-foreground">
                    Virtual-keyboard behavior on mobile inputs:
                  </span>
                  <ToggleGroup
                    aria-label="Bottom keyboard behavior"
                    variant="outline"
                    size="sm"
                    className="max-w-full flex-wrap"
                    value={[readingKeyboardBehavior]}
                    onValueChange={(values) => {
                      const next = values[0]
                      if (isReadingKeyboardBehavior(next)) {
                        setReadingKeyboardBehavior(next)
                      }
                    }}
                  >
                    <ToggleGroupItem value="hide">Hide</ToggleGroupItem>
                    <ToggleGroupItem value="lift">Lift</ToggleGroupItem>
                  </ToggleGroup>
                </>
              }
            />
          </NavbarProvider>
        ) : null}

        {scenario === 5 ? (
          <NavbarProvider
            container={scrollContainerRef}
            edge="bottom"
            preset="floating-pill"
            behavior="minimizable"
            landmark="navigation"
          >
            <DemoScenarioShell
              scenario={5}
              shared={shared}
              navbarAriaLabel="Media destinations"
              beforeContent={
                <NavbarAccessory placement="above">
                  <PlayIcon aria-hidden="true" />
                  <span className="truncate text-xs font-medium">
                    Design Systems Ep. 26
                  </span>
                </NavbarAccessory>
              }
              afterContent={
                <NavbarAccessory placement="trailing">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Quick search"
                    onClick={() => handleSelectSection("explore")}
                  >
                    <SearchIcon aria-hidden="true" />
                  </Button>
                </NavbarAccessory>
              }
              actions={
                <NavbarActions>
                  <NavbarSeparator />
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Settings"
                    onClick={() => handleSelectSection("overview")}
                  >
                    <SettingsIcon aria-hidden="true" />
                  </Button>
                </NavbarActions>
              }
            />
          </NavbarProvider>
        ) : null}

        {scenario === 6 ? (
          <NavbarProvider
            container={scrollContainerRef}
            edge="bottom"
            preset="floating-pill"
            behavior="toggleable"
            scrollBehavior={toggleScrollBehavior}
            defaultOpen={false}
            shortcut="mod+shift+k"
            landmark="navigation"
          >
            <DemoScenarioShell
              scenario={6}
              shared={shared}
              navbarAriaLabel="On-demand workspace dock"
              headerSlot={
                <>
                  <ToggleGroup
                    aria-label="Toggleable scroll behavior"
                    variant="outline"
                    size="sm"
                    className="max-w-full flex-wrap"
                    value={[toggleScrollBehavior]}
                    onValueChange={(values) => {
                      const next = values[0]
                      if (isToggleableScrollBehavior(next)) {
                        setToggleScrollBehavior(next)
                      }
                    }}
                  >
                    <ToggleGroupItem value="pinned">Pinned</ToggleGroupItem>
                    <ToggleGroupItem value="retractable">
                      Retractable
                    </ToggleGroupItem>
                    <ToggleGroupItem value="minimizable">
                      Minimizable
                    </ToggleGroupItem>
                  </ToggleGroup>
                  <NavbarTrigger
                    render={<Button variant="outline" size="sm" />}
                  >
                    <PanelBottomIcon
                      data-icon="inline-start"
                      aria-hidden="true"
                    />
                    Toggle Bottom Dock
                  </NavbarTrigger>
                </>
              }
              actions={
                <NavbarActions>
                  <NavbarSeparator />
                  <NavbarClose aria-label="Close dock">
                    <XIcon aria-hidden="true" />
                  </NavbarClose>
                </NavbarActions>
              }
            />
          </NavbarProvider>
        ) : null}

        {scenario === 7 ? (
          <NavbarProvider
            container={scrollContainerRef}
            edge="right"
            flow="overlay"
            chrome="pill"
            fill="glass"
            edgeOffset="sm"
            behavior="retractable"
            landmarks={landmarksMap}
            visibility={LATERAL_LANDMARK_VISIBILITY}
            landmark="navigation"
          >
            <DemoScenarioShell
              scenario={7}
              shared={shared}
              navbarAriaLabel="Floating tools"
            />
          </NavbarProvider>
        ) : null}

        {scenario === 8 ? (
          <NavbarProvider
            container={scrollContainerRef}
            preset="rail"
            railMode={railMode}
            landmark="navigation"
          >
            <DemoScenarioShell
              scenario={8}
              shared={shared}
              navbarAriaLabel="Workspace rail"
              brand={
                <NavbarBrand>
                  <LayersIcon aria-hidden="true" />
                  <NavbarLabel>Acme</NavbarLabel>
                </NavbarBrand>
              }
              actions={
                <NavbarActions>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Settings"
                    onClick={() => handleSelectSection("overview")}
                  >
                    <SettingsIcon aria-hidden="true" />
                  </Button>
                </NavbarActions>
              }
              headerSlot={
                <>
                  <span className="text-xs text-muted-foreground">
                    Navigation Rail width &amp; Bar Item Display:
                  </span>
                  <ToggleGroup
                    aria-label="Navigation rail mode"
                    variant="outline"
                    size="sm"
                    className="max-w-full flex-wrap"
                    value={[railMode]}
                    onValueChange={(values) => {
                      const next = values[0]
                      if (isRailMode(next)) {
                        setRailMode(next)
                      }
                    }}
                  >
                    <ToggleGroupItem value="icon">Icon</ToggleGroupItem>
                    <ToggleGroupItem value="collapsed">
                      Collapsed
                    </ToggleGroupItem>
                    <ToggleGroupItem value="expanded">Expanded</ToggleGroupItem>
                  </ToggleGroup>
                </>
              }
            >
              <NavbarAccessory>
                <Button
                  size="sm"
                  aria-label="Create item"
                  onClick={() => handleSelectSection("projects")}
                >
                  <PlusIcon data-icon="inline-start" aria-hidden="true" />
                  <NavbarLabel>Create</NavbarLabel>
                </Button>
              </NavbarAccessory>
              <NavbarSeparator />
              <DemoDestinationNav shared={shared} />
              <NavbarSeparator />
            </DemoScenarioShell>
          </NavbarProvider>
        ) : null}

        {scenario === 9 ? (
          <NavbarProvider
            container={scrollContainerRef}
            edge={BOTTOM_TO_LEFT_EDGE}
            preset={BOTTOM_TO_LEFT_PRESET}
            chrome={BOTTOM_TO_LEFT_CHROME}
            flow={BOTTOM_TO_LEFT_FLOW}
            landmark="navigation"
          >
            <DemoScenarioShell
              scenario={9}
              shared={shared}
              navbarAriaLabel="Adaptive workspace"
              brand={
                <NavbarBrand>
                  <SparklesIcon aria-hidden="true" />
                  <NavbarLabel>Studio</NavbarLabel>
                </NavbarBrand>
              }
              afterContent={
                <NavbarAccessory placement="trailing">
                  <Button
                    size="icon-sm"
                    aria-label="New project"
                    onClick={() => handleSelectSection("projects")}
                  >
                    <PlusIcon aria-hidden="true" />
                  </Button>
                </NavbarAccessory>
              }
            />
          </NavbarProvider>
        ) : null}

        {scenario === 10 ? (
          <NavbarProvider
            container={scrollContainerRef}
            edge={BOTTOM_TO_TOP_EDGE}
            chrome={BOTTOM_TO_TOP_CHROME}
            flow={BOTTOM_TO_TOP_FLOW}
            landmark="navigation"
          >
            <DemoScenarioShell
              scenario={10}
              shared={shared}
              navbarAriaLabel="Primary"
              brand={
                <NavbarBrand>
                  <LayersIcon aria-hidden="true" />
                  <NavbarLabel>Acme</NavbarLabel>
                </NavbarBrand>
              }
            />
          </NavbarProvider>
        ) : null}

        {scenario === 11 ? (
          <NavbarProvider
            container={scrollContainerRef}
            edge="top"
            preset="solid"
            landmark="banner"
          >
            <Navbar>
              <NavbarContent>
                <NavbarBrand>
                  <LayersIcon aria-hidden="true" />
                  <span>Acme Cloud</span>
                </NavbarBrand>
                <DemoResponsiveMenuContent shared={shared} />
                <NavbarActions>
                  <NavbarTrigger
                    handle={dualBottomHandle}
                    render={<Button variant="outline" size="sm" />}
                  >
                    <PanelBottomIcon
                      data-icon="inline-start"
                      aria-hidden="true"
                    />
                    Dock
                  </NavbarTrigger>
                </NavbarActions>
              </NavbarContent>
            </Navbar>
            <NavbarProvider
              container={scrollContainerRef}
              edge="bottom"
              preset="floating-pill"
              behavior="toggleable"
              defaultOpen={true}
              handle={dualBottomHandle}
              landmark="navigation"
            >
              <DemoScenarioShell
                scenario={11}
                shared={shared}
                navbarAriaLabel="Secondary dock"
                actions={
                  <NavbarActions>
                    <NavbarSeparator />
                    <NavbarClose aria-label="Close secondary dock">
                      <XIcon aria-hidden="true" />
                    </NavbarClose>
                  </NavbarActions>
                }
              />
            </NavbarProvider>
          </NavbarProvider>
        ) : null}
      </div>
    </div>
  )
}
