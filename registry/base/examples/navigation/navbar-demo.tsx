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

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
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
  useNavbarLayout,
  useNavbarScroll,
  type BarRailMode,
} from "@/components/ui/navbar"
import {
  ResponsiveNavigationMenu,
  ResponsiveNavigationMenuContent,
  ResponsiveNavigationMenuDescription,
  ResponsiveNavigationMenuHeader,
  ResponsiveNavigationMenuItem,
  ResponsiveNavigationMenuLink,
  ResponsiveNavigationMenuList,
  ResponsiveNavigationMenuMobileTrigger,
  ResponsiveNavigationMenuPanel,
  ResponsiveNavigationMenuTitle,
  ResponsiveNavigationMenuTrigger,
} from "@/components/ui/responsive-navigation-menu"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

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
          "Hero overlay morph-pill with Scroll Landmarks and opt-in Bar Density",
      },
      {
        id: 2,
        shortLabel: "2 · SaaS Menu",
        summary:
          "Retractable top bar composing ResponsiveNavigationMenu with Retraction Lock",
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
          "iOS 26 floating-pill with 5 icon items, resting Nav Indicator, and NavbarBadge",
      },
      {
        id: 4,
        shortLabel: "4 · Reading Bar",
        summary:
          "Retractable bottom bar with Safari 26 hiding and virtual-keyboard hide",
      },
      {
        id: 5,
        shortLabel: "5 · Minimizable",
        summary:
          "Minimizable iOS 26 bottom pill with inline mini-player and trailing NavbarAccessory",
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
          "On-demand toggleable overlay bar with NavbarTrigger, NavbarClose, and Escape",
      },
      {
        id: 7,
        shortLabel: "7 · Lateral Pill",
        summary:
          "Floating right overlay pill retracted by scroll and Scroll Landmarks",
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
          "Anchored vertical Navigation Rail with inner FAB NavbarAccessory and scrollable list",
      },
      {
        id: 9,
        shortLabel: "9 · Bottom → Left",
        summary:
          "Material 3 single-tree adaptive transition from mobile bottom pill to left rail",
      },
      {
        id: 10,
        shortLabel: "10 · Bottom → Top",
        summary:
          "Single-tree adaptive transition from mobile bottom pill to desktop top bar",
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
          "Top masthead + toggleable bottom dock sharing merged offset tokens via createNavbarHandle()",
      },
    ],
  },
] as const

const THREE_WAY_MENU = {
  base: "drawer",
  sm: "sheet",
  md: "navigation-menu",
} as const

const MORPH_DENSITY = {
  atTop: "md",
  scrolled: "sm",
} as const

const BOTTOM_TO_LEFT_EDGE = { base: "bottom", md: "left" } as const
const BOTTOM_TO_LEFT_PRESET = { base: "floating-pill", md: "rail" } as const
const BOTTOM_TO_LEFT_CHROME = { base: "pill", md: "full" } as const
const BOTTOM_TO_LEFT_FLOW = { base: "overlay", md: "inline" } as const

const BOTTOM_TO_TOP_EDGE = { base: "bottom", md: "top" } as const
const BOTTOM_TO_TOP_CHROME = { base: "pill", md: "full" } as const
const BOTTOM_TO_TOP_FLOW = { base: "overlay", md: "inline" } as const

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
      "Coordinates ResponsiveNavigationMenu popups, Drawers, Sheets, and detached createNavbarHandle() controls without circular coupling.",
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
}: {
  readonly scenario: NavbarDemoScenario
  readonly activeSection: string
}) {
  const layout = useNavbarLayout()
  const scroll = useNavbarScroll()

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-4 py-2 text-xs">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="secondary">Scenario #{scenario}</Badge>
        <Badge variant="outline">Edge: {layout.edge}</Badge>
        <Badge variant="outline">Chrome: {scroll.chrome}</Badge>
        <Badge variant="outline">Behavior: {layout.behavior}</Badge>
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

function DemoDestinationItems({
  activeSection,
  onSelectSection,
  showFifthItem = false,
}: {
  readonly activeSection: string
  readonly onSelectSection: (sectionId: string) => void
  readonly showFifthItem?: boolean
}) {
  return (
    <>
      <NavbarItem>
        <NavbarLink
          active={activeSection === "overview"}
          render={
            <DemoSectionAnchor
              sectionId="overview"
              onSelectSection={onSelectSection}
            />
          }
        >
          <HomeIcon aria-hidden="true" />
          <NavbarLabel>Home</NavbarLabel>
        </NavbarLink>
      </NavbarItem>
      <NavbarItem>
        <NavbarLink
          active={activeSection === "explore"}
          render={
            <DemoSectionAnchor
              sectionId="explore"
              onSelectSection={onSelectSection}
            />
          }
        >
          <CompassIcon aria-hidden="true" />
          <NavbarLabel>Explore</NavbarLabel>
        </NavbarLink>
      </NavbarItem>
      <NavbarItem>
        <NavbarLink
          active={activeSection === "projects"}
          render={
            <DemoSectionAnchor
              sectionId="projects"
              onSelectSection={onSelectSection}
            />
          }
        >
          <FolderKanbanIcon aria-hidden="true" />
          <NavbarLabel>Projects</NavbarLabel>
          <NavbarBadge dot srLabel="Updated projects" />
        </NavbarLink>
      </NavbarItem>
      <NavbarItem>
        <NavbarLink
          active={activeSection === "inbox"}
          render={
            <DemoSectionAnchor
              sectionId="inbox"
              onSelectSection={onSelectSection}
            />
          }
        >
          <BellIcon aria-hidden="true" />
          <NavbarLabel>Inbox</NavbarLabel>
          <NavbarBadge count={3} srLabel="3 unread notifications" />
        </NavbarLink>
      </NavbarItem>
      {showFifthItem ? (
        <NavbarItem>
          <NavbarLink
            active={activeSection === "saved"}
            render={
              <DemoSectionAnchor
                sectionId="saved"
                onSelectSection={onSelectSection}
              />
            }
          >
            <BookmarkIcon aria-hidden="true" />
            <NavbarLabel>Saved</NavbarLabel>
          </NavbarLink>
        </NavbarItem>
      ) : null}
    </>
  )
}

function DemoScrollableFeed({
  scenario,
  activeSection,
  onSelectSection,
  landmarkRef,
  headerSlot,
  padTopForOverlay = false,
}: {
  readonly scenario: NavbarDemoScenario
  readonly activeSection: string
  readonly onSelectSection: (sectionId: string) => void
  readonly landmarkRef: { current: HTMLDivElement | null }
  readonly headerSlot?: ReactNode
  readonly padTopForOverlay?: boolean
}) {
  return (
    <div className="flex flex-col">
      {padTopForOverlay ? <div className="h-14 shrink-0" /> : null}
      <NavbarLiveStatusStrip
        scenario={scenario}
        activeSection={activeSection}
      />
      {headerSlot !== undefined ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
          {headerSlot}
        </div>
      ) : null}
      <div className="flex flex-col gap-4 p-5">
        {PREVIEW_SECTIONS.map((section, index) => (
          <div
            key={section.id}
            ref={index === 2 ? landmarkRef : undefined}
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
                onClick={() => onSelectSection(section.id)}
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
  activeSection,
  onSelectSection,
}: {
  readonly activeSection: string
  readonly onSelectSection: (sectionId: string) => void
}) {
  return (
    <ResponsiveNavigationMenu
      aria-label="Product sections"
      responsive={THREE_WAY_MENU}
    >
      <ResponsiveNavigationMenuMobileTrigger
        render={<Button variant="outline" size="sm" />}
      >
        <MenuIcon data-icon="inline-start" aria-hidden="true" />
        <NavbarLabel>Menu</NavbarLabel>
      </ResponsiveNavigationMenuMobileTrigger>
      <ResponsiveNavigationMenuPanel>
        <ResponsiveNavigationMenuHeader>
          <ResponsiveNavigationMenuTitle>
            Product Navigation
          </ResponsiveNavigationMenuTitle>
          <ResponsiveNavigationMenuDescription>
            Holds a 4-edge Retraction Lock across NavigationMenu, Drawer, and
            Sheet Surfaces.
          </ResponsiveNavigationMenuDescription>
        </ResponsiveNavigationMenuHeader>
        <ResponsiveNavigationMenuList indicator>
          <ResponsiveNavigationMenuItem value="platform">
            <ResponsiveNavigationMenuTrigger>
              <CompassIcon aria-hidden="true" />
              <NavbarLabel>Platform</NavbarLabel>
            </ResponsiveNavigationMenuTrigger>
            <ResponsiveNavigationMenuContent>
              <div className="grid w-64 gap-1.5 p-2">
                <ResponsiveNavigationMenuLink
                  active={activeSection === "overview"}
                  render={
                    <DemoSectionAnchor
                      sectionId="overview"
                      onSelectSection={onSelectSection}
                    />
                  }
                >
                  <span className="flex flex-col gap-0.5">
                    <span className="font-medium">Overview</span>
                    <span className="text-xs text-muted-foreground">
                      4-edge compile-time axis narrowing
                    </span>
                  </span>
                </ResponsiveNavigationMenuLink>
                <ResponsiveNavigationMenuLink
                  active={activeSection === "explore"}
                  render={
                    <DemoSectionAnchor
                      sectionId="explore"
                      onSelectSection={onSelectSection}
                    />
                  }
                >
                  <span className="flex flex-col gap-0.5">
                    <span className="font-medium">Explore</span>
                    <span className="text-xs text-muted-foreground">
                      Bar Item Display &amp; 2D Nav Indicator
                    </span>
                  </span>
                </ResponsiveNavigationMenuLink>
              </div>
            </ResponsiveNavigationMenuContent>
          </ResponsiveNavigationMenuItem>
          <ResponsiveNavigationMenuItem>
            <ResponsiveNavigationMenuLink
              active={activeSection === "projects"}
              render={
                <DemoSectionAnchor
                  sectionId="projects"
                  onSelectSection={onSelectSection}
                />
              }
            >
              <NavbarLabel>Projects</NavbarLabel>
            </ResponsiveNavigationMenuLink>
          </ResponsiveNavigationMenuItem>
          <ResponsiveNavigationMenuItem>
            <ResponsiveNavigationMenuLink
              active={activeSection === "inbox"}
              render={
                <DemoSectionAnchor
                  sectionId="inbox"
                  onSelectSection={onSelectSection}
                />
              }
            >
              <NavbarLabel>Changelog</NavbarLabel>
            </ResponsiveNavigationMenuLink>
          </ResponsiveNavigationMenuItem>
        </ResponsiveNavigationMenuList>
      </ResponsiveNavigationMenuPanel>
    </ResponsiveNavigationMenu>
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
  const [activeSection, setActiveSection] = useState("overview")

  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const landmarkRef = useRef<HTMLDivElement>(null)
  const dualBottomHandle = useMemo(() => createNavbarHandle(), [])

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
            landmarks={landmarksMap}
          >
            <NavbarLayout>
              <Navbar>
                <NavbarContent>
                  <NavbarBrand>
                    <LayersIcon aria-hidden="true" />
                    <span>Acme</span>
                  </NavbarBrand>
                  <NavbarNav aria-label="Primary">
                    <NavbarList>
                      <DemoDestinationItems
                        activeSection={activeSection}
                        onSelectSection={handleSelectSection}
                      />
                    </NavbarList>
                  </NavbarNav>
                  <NavbarActions>
                    <NavbarSeparator />
                    <Button
                      size="sm"
                      onClick={() => handleSelectSection("projects")}
                    >
                      Start
                    </Button>
                  </NavbarActions>
                </NavbarContent>
              </Navbar>
              <NavbarInset>
                <DemoScrollableFeed
                  scenario={1}
                  activeSection={activeSection}
                  onSelectSection={handleSelectSection}
                  landmarkRef={landmarkRef}
                  padTopForOverlay
                />
              </NavbarInset>
            </NavbarLayout>
          </NavbarProvider>
        ) : null}

        {scenario === 2 ? (
          <NavbarProvider
            container={scrollContainerRef}
            edge="top"
            behavior="retractable"
            landmark="banner"
          >
            <NavbarLayout>
              <Navbar>
                <NavbarContent>
                  <NavbarBrand>
                    <LayersIcon aria-hidden="true" />
                    <span>Acme Docs</span>
                  </NavbarBrand>
                  <DemoResponsiveMenuContent
                    activeSection={activeSection}
                    onSelectSection={handleSelectSection}
                  />
                  <NavbarActions>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleSelectSection("inbox")}
                    >
                      Deploy
                    </Button>
                  </NavbarActions>
                </NavbarContent>
              </Navbar>
              <NavbarInset>
                <DemoScrollableFeed
                  scenario={2}
                  activeSection={activeSection}
                  onSelectSection={handleSelectSection}
                  landmarkRef={landmarkRef}
                />
              </NavbarInset>
            </NavbarLayout>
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
            <NavbarLayout>
              <Navbar aria-label="App destinations">
                <NavbarContent>
                  <NavbarNav>
                    <NavbarList>
                      <DemoDestinationItems
                        activeSection={activeSection}
                        onSelectSection={handleSelectSection}
                        showFifthItem
                      />
                    </NavbarList>
                  </NavbarNav>
                </NavbarContent>
              </Navbar>
              <NavbarInset>
                <DemoScrollableFeed
                  scenario={3}
                  activeSection={activeSection}
                  onSelectSection={handleSelectSection}
                  landmarkRef={landmarkRef}
                />
              </NavbarInset>
            </NavbarLayout>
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
            keyboardBehavior="hide"
            landmark="navigation"
          >
            <NavbarLayout>
              <Navbar aria-label="Reading destinations">
                <NavbarContent>
                  <NavbarNav>
                    <NavbarList>
                      <DemoDestinationItems
                        activeSection={activeSection}
                        onSelectSection={handleSelectSection}
                      />
                    </NavbarList>
                  </NavbarNav>
                </NavbarContent>
              </Navbar>
              <NavbarInset>
                <DemoScrollableFeed
                  scenario={4}
                  activeSection={activeSection}
                  onSelectSection={handleSelectSection}
                  landmarkRef={landmarkRef}
                />
              </NavbarInset>
            </NavbarLayout>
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
            <NavbarLayout>
              <Navbar aria-label="Media destinations">
                <NavbarAccessory placement="above">
                  <PlayIcon aria-hidden="true" />
                  <span className="truncate text-xs font-medium">
                    Design Systems Ep. 26
                  </span>
                </NavbarAccessory>
                <NavbarContent>
                  <NavbarNav>
                    <NavbarList>
                      <DemoDestinationItems
                        activeSection={activeSection}
                        onSelectSection={handleSelectSection}
                      />
                    </NavbarList>
                  </NavbarNav>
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
                </NavbarContent>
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
              </Navbar>
              <NavbarInset>
                <DemoScrollableFeed
                  scenario={5}
                  activeSection={activeSection}
                  onSelectSection={handleSelectSection}
                  landmarkRef={landmarkRef}
                />
              </NavbarInset>
            </NavbarLayout>
          </NavbarProvider>
        ) : null}

        {scenario === 6 ? (
          <NavbarProvider
            container={scrollContainerRef}
            edge="bottom"
            preset="floating-pill"
            behavior="toggleable"
            defaultOpen={false}
            shortcut="mod+shift+k"
            landmark="navigation"
          >
            <NavbarLayout>
              <Navbar aria-label="On-demand workspace dock">
                <NavbarContent>
                  <NavbarNav>
                    <NavbarList>
                      <DemoDestinationItems
                        activeSection={activeSection}
                        onSelectSection={handleSelectSection}
                      />
                    </NavbarList>
                  </NavbarNav>
                  <NavbarActions>
                    <NavbarSeparator />
                    <NavbarClose aria-label="Close dock">
                      <XIcon aria-hidden="true" />
                    </NavbarClose>
                  </NavbarActions>
                </NavbarContent>
              </Navbar>
              <NavbarInset>
                <DemoScrollableFeed
                  scenario={6}
                  activeSection={activeSection}
                  onSelectSection={handleSelectSection}
                  landmarkRef={landmarkRef}
                  headerSlot={
                    <>
                      <span className="text-xs text-muted-foreground">
                        Toggle the overlay dock with the trigger or Escape:
                      </span>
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
                />
              </NavbarInset>
            </NavbarLayout>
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
            landmark="navigation"
          >
            <NavbarLayout>
              <Navbar aria-label="Floating tools">
                <NavbarContent>
                  <NavbarNav>
                    <NavbarList>
                      <DemoDestinationItems
                        activeSection={activeSection}
                        onSelectSection={handleSelectSection}
                      />
                    </NavbarList>
                  </NavbarNav>
                </NavbarContent>
              </Navbar>
              <NavbarInset>
                <DemoScrollableFeed
                  scenario={7}
                  activeSection={activeSection}
                  onSelectSection={handleSelectSection}
                  landmarkRef={landmarkRef}
                />
              </NavbarInset>
            </NavbarLayout>
          </NavbarProvider>
        ) : null}

        {scenario === 8 ? (
          <NavbarProvider
            container={scrollContainerRef}
            preset="rail"
            railMode={railMode}
            landmark="navigation"
          >
            <NavbarLayout>
              <Navbar aria-label="Workspace rail">
                <NavbarContent>
                  <NavbarBrand>
                    <LayersIcon aria-hidden="true" />
                    <NavbarLabel>Acme</NavbarLabel>
                  </NavbarBrand>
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
                  <NavbarNav>
                    <NavbarList>
                      <DemoDestinationItems
                        activeSection={activeSection}
                        onSelectSection={handleSelectSection}
                      />
                    </NavbarList>
                  </NavbarNav>
                  <NavbarSeparator />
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
                </NavbarContent>
              </Navbar>
              <NavbarInset>
                <DemoScrollableFeed
                  scenario={8}
                  activeSection={activeSection}
                  onSelectSection={handleSelectSection}
                  landmarkRef={landmarkRef}
                  headerSlot={
                    <>
                      <span className="text-xs text-muted-foreground">
                        Navigation Rail width &amp; Bar Item Display:
                      </span>
                      <ToggleGroup
                        aria-label="Navigation rail mode"
                        variant="outline"
                        size="sm"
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
                        <ToggleGroupItem value="expanded">
                          Expanded
                        </ToggleGroupItem>
                      </ToggleGroup>
                    </>
                  }
                />
              </NavbarInset>
            </NavbarLayout>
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
            <NavbarLayout>
              <Navbar aria-label="Adaptive workspace">
                <NavbarContent>
                  <NavbarBrand>
                    <SparklesIcon aria-hidden="true" />
                    <NavbarLabel>Studio</NavbarLabel>
                  </NavbarBrand>
                  <NavbarNav>
                    <NavbarList>
                      <DemoDestinationItems
                        activeSection={activeSection}
                        onSelectSection={handleSelectSection}
                      />
                    </NavbarList>
                  </NavbarNav>
                </NavbarContent>
                <NavbarAccessory placement="trailing">
                  <Button
                    size="icon-sm"
                    aria-label="New project"
                    onClick={() => handleSelectSection("projects")}
                  >
                    <PlusIcon aria-hidden="true" />
                  </Button>
                </NavbarAccessory>
              </Navbar>
              <NavbarInset>
                <DemoScrollableFeed
                  scenario={9}
                  activeSection={activeSection}
                  onSelectSection={handleSelectSection}
                  landmarkRef={landmarkRef}
                />
              </NavbarInset>
            </NavbarLayout>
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
            <NavbarLayout>
              <Navbar aria-label="Primary">
                <NavbarContent>
                  <NavbarBrand>
                    <LayersIcon aria-hidden="true" />
                    <NavbarLabel>Acme</NavbarLabel>
                  </NavbarBrand>
                  <NavbarNav>
                    <NavbarList>
                      <DemoDestinationItems
                        activeSection={activeSection}
                        onSelectSection={handleSelectSection}
                      />
                    </NavbarList>
                  </NavbarNav>
                </NavbarContent>
              </Navbar>
              <NavbarInset>
                <DemoScrollableFeed
                  scenario={10}
                  activeSection={activeSection}
                  onSelectSection={handleSelectSection}
                  landmarkRef={landmarkRef}
                />
              </NavbarInset>
            </NavbarLayout>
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
                <DemoResponsiveMenuContent
                  activeSection={activeSection}
                  onSelectSection={handleSelectSection}
                />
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
              <NavbarLayout>
                <Navbar aria-label="Secondary dock">
                  <NavbarContent>
                    <NavbarNav>
                      <NavbarList>
                        <DemoDestinationItems
                          activeSection={activeSection}
                          onSelectSection={handleSelectSection}
                        />
                      </NavbarList>
                    </NavbarNav>
                    <NavbarActions>
                      <NavbarSeparator />
                      <NavbarClose aria-label="Close secondary dock">
                        <XIcon aria-hidden="true" />
                      </NavbarClose>
                    </NavbarActions>
                  </NavbarContent>
                </Navbar>
                <NavbarInset>
                  <DemoScrollableFeed
                    scenario={11}
                    activeSection={activeSection}
                    onSelectSection={handleSelectSection}
                    landmarkRef={landmarkRef}
                  />
                </NavbarInset>
              </NavbarLayout>
            </NavbarProvider>
          </NavbarProvider>
        ) : null}
      </div>
    </div>
  )
}
