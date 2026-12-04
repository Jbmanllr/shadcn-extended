"use client"

import {
  Profiler,
  useState,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from "react"
import {
  BellIcon,
  BookmarkIcon,
  CompassIcon,
  FolderIcon,
  MenuIcon,
  MusicIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  SparklesIcon,
  UsersIcon,
  XIcon,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  HybridActionTooltip,
  HybridActionTooltipTrigger,
  HybridTooltipContent,
  HybridTooltipProvider,
} from "@/components/ui/hybrid-tooltip"
import { Input } from "@/components/ui/input"
import {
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
  createNavbarHandle,
  type BarBehavior,
  type BarBreakpointValue,
  type BarFlow,
  type BarPreset,
  type BarRailMode,
  type NavbarHandle,
  type NavbarProviderProps,
} from "@/components/ui/navbar"
import {
  ResponsiveNavigationMenu,
  ResponsiveNavigationMenuContent,
  ResponsiveNavigationMenuItem,
  ResponsiveNavigationMenuLink,
  ResponsiveNavigationMenuList,
  ResponsiveNavigationMenuMobileTrigger,
  ResponsiveNavigationMenuPanel,
  ResponsiveNavigationMenuTrigger,
} from "@/components/ui/responsive-navigation-menu"
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { Breakpoint, EdgeDirection } from "@/lib/responsive-config"
import type { ScrollLandmarkInput } from "@/hooks/use-scroll-state"

import {
  PlaygroundPageSections,
  SECTION_LINKS,
  type DomRenderCounter,
  type PlaygroundLandmark,
  type ScenarioCatalogEntry,
  type ScenarioId,
  type ScrollContainerChoice,
  type SectionId,
} from "./navbar-playground-sections"

const RAW_SCENARIO_LINES = [
  "1|top · morph-pill|1 · Hero marketing morph-pill|Full-width transparent top bar morphing into a glass pill on scroll with Scroll Landmarks and Bar Density.",
  "2|top · retractable|2 · SaaS / Docs top bar + ResponsiveNavigationMenu|Retractable top banner composing ResponsiveNavigationMenu with automatic Retraction Lock and fixed popups.",
  "3|bottom · floating-pill|3 · iOS 26 Liquid Glass mobile floating pill|5 icon-only accessible bottom links with resting 2D Nav Indicator, NavbarBadge counters/dots, and 44px targets.",
  "4|bottom · retractable|4 · Retractable mobile reading bottom bar|Slides off-screen on downward scroll with Safari 26 inert + post-transition hidden and keyboardBehavior='hide'.",
  "5|bottom · minimizable|5 · Minimizable iOS 26 bottom pill + NavbarAccessory|Compacts to the active-item pill (never inert) while collapsing an above mini-player inline beside a trailing search button.",
  "6|bottom · toggleable|6 · On-demand toggleable bar|Toggleable overlay bar with NavbarTrigger, NavbarClose, opt-in shortcut, LIFO Escape, and triggerRef restoration.",
  "7|right · overlay pill|7 · Floating lateral rail retracted by landmarks|Right-edge floating pill rail retracting along the lateral edge via Scroll Landmarks and directional visibility.",
  "8|left · rail|8 · Anchored vertical Navigation Rail|Inline left Navigation Rail (icon / collapsed / expanded) with inner FAB NavbarAccessory, scrollable list, and HybridActionTooltip.",
  "9|base:bottom -> md:left|9 · Material 3 single-tree bottom <-> left|Single-tree Breakpoint transition from mobile bottom floating pill to desktop left Navigation Rail with zero unmount.",
  "10|base:bottom -> md:top|10 · Single-tree adaptive bottom <-> top|Single-tree Breakpoint transition from mobile bottom pill to desktop top bar with static landmark='navigation'.",
  "11|dual · createNavbarHandle|11 · Dual Navbar + cross-bar createNavbarHandle()|Nested top masthead and toggleable bottom bar merging --navbar-offset-* tokens with cross-bar createNavbarHandle() trigger.",
  "12|Sidebar + bottom Navbar|12 · Stock Sidebar desktop + mobile bottom Navbar|Host stock Sidebar at md+ paired with a 4-item mobile bottom Navbar (md:hidden) and single <main> SidebarInset.",
  "13|Sidebar + More Sheet|13 · Stock Sidebar + bottom 'More' Sheet trigger|5th mobile NavbarLink opens stock Sidebar Sheet (z-50 > z-40) via useSidebar().setOpenMobile(true) with retractionLocked.",
  "14|SidebarTrigger + NavbarTrigger|14 · Stock Sidebar + mobile NavbarTrigger toggleable|Desktop SidebarTrigger (Cmd/Ctrl+B preserved) paired with mobile handle-wired NavbarTrigger controlling a toggleable bottom bar.",
] as const

export const SCENARIO_CATALOG: readonly ScenarioCatalogEntry[] =
  RAW_SCENARIO_LINES.map((line) => {
    const [id = "1", badge = "", title = "", summary = ""] = line.split("|")
    return { id: id as ScenarioId, badge, title, summary }
  })

const RAIL_EXTRA_ITEMS = [
  { id: "saved", label: "Saved", Icon: BookmarkIcon },
  { id: "projects", label: "Projects", Icon: FolderIcon },
  { id: "team", label: "Team", Icon: UsersIcon },
  { id: "settings", label: "Settings", Icon: SettingsIcon },
] as const

type ScenarioProviderConfig = Omit<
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

interface SimpleScenarioSpec {
  readonly providerProps: ScenarioProviderConfig
  readonly ariaLabel?: string
  readonly brandLabel?: string
  readonly actionLabel?: string
  readonly includeFifthItem?: boolean
  readonly includeSeparator?: boolean
  readonly composeFab?: boolean
  readonly mediaAccessories?: boolean
}

const SIMPLE_SCENARIO_CONFIGS: Readonly<
  Partial<Record<ScenarioId, SimpleScenarioSpec>>
> = {
  "1": {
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
  "3": {
    providerProps: {
      edge: "bottom",
      preset: "floating-pill",
      itemDisplay: "icon",
      landmark: "navigation",
    },
    ariaLabel: "Primary",
    includeFifthItem: true,
  },
  "4": {
    providerProps: {
      edge: "bottom",
      preset: "glass",
      behavior: "retractable",
      keyboardBehavior: "hide",
      landmark: "navigation",
    },
    ariaLabel: "Reading",
  },
  "5": {
    providerProps: {
      edge: "bottom",
      preset: "floating-pill",
      behavior: "minimizable",
      landmark: "navigation",
    },
    ariaLabel: "Media",
    includeSeparator: true,
    mediaAccessories: true,
  },
  "7": {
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
  "9": {
    providerProps: {
      edge: { base: "bottom", md: "left" },
      chrome: { base: "pill", md: "full" },
      flow: { base: "overlay", md: "inline" },
      landmark: "navigation",
    },
    ariaLabel: "Adaptive workspace",
    brandLabel: "M3 Adaptive",
    composeFab: true,
  },
  "10": {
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
}

function ScenarioNavList({
  activeSection,
  includeFifthItem = false,
  includeSeparator = false,
  extraEndItem,
  onJumpToSection,
}: {
  readonly activeSection: SectionId
  readonly includeFifthItem?: boolean
  readonly includeSeparator?: boolean
  readonly extraEndItem?: ReactNode
  readonly onJumpToSection: (sectionId: SectionId) => void
}) {
  const onLink = (id: SectionId) => (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    onJumpToSection(id)
  }

  return (
    <NavbarList>
      {SECTION_LINKS.map((item, idx) => (
        <NavbarItem key={item.value}>
          <NavbarLink
            href={`#${item.value}`}
            active={activeSection === item.value}
            onClick={onLink(item.value)}
          >
            <item.Icon aria-hidden="true" />
            <NavbarLabel>{item.label}</NavbarLabel>
            {item.badgeCount !== undefined ? (
              <NavbarBadge
                count={item.badgeCount}
                srLabel={item.badgeSrLabel}
              />
            ) : null}
            {item.badgeDot === true ? (
              <NavbarBadge dot srLabel={item.badgeSrLabel} />
            ) : null}
          </NavbarLink>
          {includeSeparator && idx === 2 ? <NavbarSeparator /> : null}
        </NavbarItem>
      ))}
      {includeFifthItem ? (
        <NavbarItem>
          <NavbarLink href="#hero" onClick={onLink("hero")}>
            <BookmarkIcon aria-hidden="true" />
            <NavbarLabel>Saved</NavbarLabel>
          </NavbarLink>
        </NavbarItem>
      ) : null}
      {extraEndItem}
    </NavbarList>
  )
}

function AppStockSidebar({
  activeSection,
  onJumpToSection,
}: {
  readonly activeSection: SectionId
  readonly onJumpToSection: (sectionId: SectionId) => void
}) {
  return (
    <Sidebar>
      <nav aria-label="Workspace" className="flex size-full flex-col">
        <SidebarHeader>
          <div className="flex items-center gap-2 px-2 py-1.5 text-sm font-semibold">
            <CompassIcon aria-hidden="true" className="size-4 text-primary" />
            <span>shadcn-extended</span>
          </div>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Workspace</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {SECTION_LINKS.map((item) => (
                  <SidebarMenuItem key={item.value}>
                    <SidebarMenuButton
                      type="button"
                      isActive={activeSection === item.value}
                      onClick={() => onJumpToSection(item.value)}
                    >
                      <item.Icon aria-hidden="true" />
                      <span>{item.label}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
      </nav>
    </Sidebar>
  )
}

function StockSidebarCompositionBody({
  variant,
  mobileHandle,
  scene,
  renderInset,
}: {
  readonly variant: "12" | "13" | "14"
  readonly mobileHandle: NavbarHandle
  readonly scene: ScenarioCommonProps
  readonly renderInset: (extra?: {
    readonly asMain?: boolean
    readonly headerSlot?: ReactNode
  }) => ReactNode
}) {
  const { activeSection, landmarks, navbarCounter, dockSlot, onJumpToSection } =
    scene
  const { openMobile, setOpenMobile } = useSidebar()
  const isToggleable = variant === "14"
  const isMoreSheet = variant === "13"
  const testId = isToggleable
    ? "scenario-sidebar-toggleable-navbar"
    : isMoreSheet
      ? "scenario-sidebar-more-navbar"
      : "scenario-sidebar-bottom-navbar"

  return (
    <SidebarInset>
      <NavbarProvider
        edge="bottom"
        preset="floating-pill"
        behavior={
          isToggleable ? "toggleable" : isMoreSheet ? "retractable" : undefined
        }
        defaultOpen={isToggleable ? false : undefined}
        handle={isToggleable ? mobileHandle : undefined}
        retractionLocked={isMoreSheet ? openMobile : false}
        landmark="navigation"
        landmarks={landmarks}
      >
        <Profiler id="playground-navbar" onRender={navbarCounter.increment}>
          <Navbar
            aria-label={isToggleable ? "Mobile menu" : "Mobile tabs"}
            className={isToggleable ? undefined : "md:hidden"}
            data-testid={testId}
          >
            <NavbarContent>
              <NavbarNav>
                <ScenarioNavList
                  activeSection={activeSection}
                  onJumpToSection={onJumpToSection}
                  extraEndItem={
                    isMoreSheet ? (
                      <NavbarItem>
                        <NavbarLink
                          render={<button type="button" />}
                          data-testid="scenario-more-sheet-button"
                          onClick={() => setOpenMobile(true)}
                        >
                          <MenuIcon aria-hidden="true" />
                          <NavbarLabel>More</NavbarLabel>
                        </NavbarLink>
                      </NavbarItem>
                    ) : undefined
                  }
                />
              </NavbarNav>
              {isToggleable ? (
                <NavbarActions>
                  <NavbarClose aria-label="Close mobile menu">
                    <XIcon aria-hidden="true" />
                  </NavbarClose>
                </NavbarActions>
              ) : null}
            </NavbarContent>
          </Navbar>
        </Profiler>
        {renderInset({
          asMain: false,
          headerSlot: isToggleable ? (
            <div className="flex flex-wrap items-center gap-2">
              <SidebarTrigger
                className="hidden md:inline-flex"
                data-testid="scenario-desktop-sidebar-trigger"
              />
              <NavbarTrigger
                handle={mobileHandle}
                className="md:hidden"
                data-testid="scenario-mobile-navbar-trigger"
                render={<Button type="button" variant="outline" size="sm" />}
              >
                <MenuIcon aria-hidden="true" data-icon="inline-start" />
                Mobile Nav
              </NavbarTrigger>
              <Badge variant="outline">
                Desktop SidebarTrigger (Cmd/Ctrl+B) · Mobile NavbarTrigger
              </Badge>
            </div>
          ) : undefined,
        })}
        {dockSlot}
      </NavbarProvider>
    </SidebarInset>
  )
}

export interface ScenarioCommonProps {
  readonly scenarioId: ScenarioId
  readonly activeSection: SectionId
  readonly scrollContainer: ScrollContainerChoice
  readonly landmarks: Readonly<Record<PlaygroundLandmark, ScrollLandmarkInput>>
  readonly heroRef: RefObject<HTMLElement | null>
  readonly pricingRef: RefObject<HTMLElement | null>
  readonly externalInputRef: RefObject<HTMLInputElement | null>
  readonly internalInputRef: RefObject<HTMLInputElement | null>
  readonly navbarCounter: DomRenderCounter
  readonly insetCounter: DomRenderCounter
  readonly dockSlot: ReactNode
  readonly onJumpToSection: (sectionId: SectionId) => void
}

export function PlaygroundScenarioScene(props: ScenarioCommonProps) {
  const {
    scenarioId,
    activeSection,
    landmarks,
    internalInputRef,
    navbarCounter,
    insetCounter,
    dockSlot,
    onJumpToSection,
  } = props
  const [railMode, setRailMode] = useState<BarRailMode>("collapsed")
  const [toggleEdge, setToggleEdge] = useState<EdgeDirection>("bottom")
  const [dualBottomHandle] = useState(createNavbarHandle)
  const [sidebarMobileHandle] = useState(createNavbarHandle)

  const entry =
    SCENARIO_CATALOG.find((item) => item.id === scenarioId) ??
    SCENARIO_CATALOG[0]

  const renderInset = (extra?: {
    readonly asMain?: boolean
    readonly showAmbientTrigger?: boolean
    readonly headerSlot?: ReactNode
  }) => (
    <Profiler id="playground-navbar-inset" onRender={insetCounter.increment}>
      <NavbarInset data-testid="playground-inset">
        <PlaygroundPageSections
          asMain={extra?.asMain ?? true}
          title={entry?.title}
          subtitle={entry?.summary}
          headerSlot={extra?.headerSlot}
          showAmbientTrigger={extra?.showAmbientTrigger ?? false}
          heroRef={props.heroRef}
          pricingRef={props.pricingRef}
          externalInputRef={props.externalInputRef}
          scrollContainer={props.scrollContainer}
          onJumpToSection={onJumpToSection}
        />
      </NavbarInset>
    </Profiler>
  )

  const renderShell = (options: {
    readonly providerProps: ScenarioProviderConfig
    readonly ariaLabel?: string
    readonly content: ReactNode
    readonly accessories?: ReactNode
    readonly showAmbientTrigger?: boolean
    readonly headerSlot?: ReactNode
  }) => (
    <NavbarProvider {...options.providerProps} landmarks={landmarks}>
      <NavbarLayout>
        <Profiler id="playground-navbar" onRender={navbarCounter.increment}>
          <Navbar
            aria-label={options.ariaLabel}
            data-testid="playground-navbar"
          >
            <NavbarContent>{options.content}</NavbarContent>
            {options.accessories}
          </Navbar>
        </Profiler>
        {renderInset({
          showAmbientTrigger: options.showAmbientTrigger,
          headerSlot: options.headerSlot,
        })}
      </NavbarLayout>
      {dockSlot}
    </NavbarProvider>
  )

  const simple = SIMPLE_SCENARIO_CONFIGS[scenarioId]
  if (simple !== undefined) {
    const navAria =
      simple.providerProps.landmark === "banner" ? "Primary" : undefined
    return renderShell({
      providerProps: simple.providerProps,
      ariaLabel: simple.ariaLabel,
      content: (
        <>
          {simple.brandLabel !== undefined ? (
            <NavbarBrand>
              <CompassIcon aria-hidden="true" />
              <NavbarLabel>{simple.brandLabel}</NavbarLabel>
            </NavbarBrand>
          ) : null}
          <NavbarNav aria-label={navAria}>
            <ScenarioNavList
              activeSection={activeSection}
              includeFifthItem={simple.includeFifthItem}
              includeSeparator={simple.includeSeparator}
              onJumpToSection={onJumpToSection}
            />
          </NavbarNav>
          {simple.actionLabel !== undefined ? (
            <NavbarActions>
              <Button
                type="button"
                size="sm"
                onClick={() => onJumpToSection("pricing")}
              >
                <SparklesIcon aria-hidden="true" data-icon="inline-start" />
                <NavbarLabel>{simple.actionLabel}</NavbarLabel>
              </Button>
            </NavbarActions>
          ) : null}
        </>
      ),
      accessories: simple.composeFab ? (
        <NavbarAccessory placement="trailing">
          <Button
            type="button"
            size="sm"
            onClick={() => onJumpToSection("pricing")}
          >
            <PlusIcon aria-hidden="true" data-icon="inline-start" />
            <NavbarLabel>Compose</NavbarLabel>
          </Button>
        </NavbarAccessory>
      ) : simple.mediaAccessories ? (
        <>
          <NavbarAccessory placement="above">
            <div className="flex items-center gap-2">
              <MusicIcon
                aria-hidden="true"
                className="size-4 shrink-0 text-primary"
              />
              <span className="truncate text-xs font-medium">
                Now Playing · Liquid Glass
              </span>
            </div>
          </NavbarAccessory>
          <NavbarAccessory placement="trailing">
            <div className="flex items-center gap-1">
              <Input
                ref={internalInputRef}
                aria-label="Media search"
                placeholder="Search..."
                className="w-24"
              />
              <SearchIcon aria-hidden="true" className="size-4" />
            </div>
          </NavbarAccessory>
        </>
      ) : undefined,
    })
  }

  if (scenarioId === "2") {
    return renderShell({
      providerProps: {
        edge: "top",
        preset: "solid",
        behavior: "retractable",
        landmark: "banner",
      },
      content: (
        <>
          <NavbarBrand>
            <CompassIcon aria-hidden="true" />
            <NavbarLabel>Docs</NavbarLabel>
          </NavbarBrand>
          <ResponsiveNavigationMenu
            aria-label="Primary"
            responsive={{ base: "drawer", sm: "sheet", md: "navigation-menu" }}
          >
            <ResponsiveNavigationMenuMobileTrigger
              render={<Button type="button" variant="outline" size="sm" />}
            >
              <MenuIcon aria-hidden="true" data-icon="inline-start" />
              <NavbarLabel>Menu</NavbarLabel>
            </ResponsiveNavigationMenuMobileTrigger>
            <ResponsiveNavigationMenuPanel>
              <ResponsiveNavigationMenuList indicator>
                <ResponsiveNavigationMenuItem value="guides">
                  <ResponsiveNavigationMenuTrigger>
                    <NavbarLabel>Guides</NavbarLabel>
                  </ResponsiveNavigationMenuTrigger>
                  <ResponsiveNavigationMenuContent>
                    <div className="grid w-64 gap-1 p-2">
                      <ResponsiveNavigationMenuLink href="#hero">
                        Quickstart
                      </ResponsiveNavigationMenuLink>
                      <ResponsiveNavigationMenuLink href="#features">
                        4-Edge Architecture
                      </ResponsiveNavigationMenuLink>
                    </div>
                  </ResponsiveNavigationMenuContent>
                </ResponsiveNavigationMenuItem>
                <ResponsiveNavigationMenuItem>
                  <ResponsiveNavigationMenuLink href="#pricing">
                    <NavbarLabel>Pricing</NavbarLabel>
                  </ResponsiveNavigationMenuLink>
                </ResponsiveNavigationMenuItem>
              </ResponsiveNavigationMenuList>
            </ResponsiveNavigationMenuPanel>
          </ResponsiveNavigationMenu>
        </>
      ),
    })
  }

  if (scenarioId === "6") {
    return renderShell({
      providerProps: {
        edge: toggleEdge,
        preset: "floating-pill",
        behavior: "toggleable",
        defaultOpen: false,
        shortcut: "mod+j",
        landmark: "navigation",
      },
      ariaLabel: "On-demand",
      showAmbientTrigger: true,
      headerSlot: (
        <ToggleGroup
          variant="outline"
          size="sm"
          aria-label="Toggleable edge"
          value={[toggleEdge]}
          onValueChange={(next) => {
            const v = next[0] as EdgeDirection | undefined
            if (v !== undefined) {
              setToggleEdge(v)
            }
          }}
        >
          {(["top", "bottom", "left", "right"] as const).map((edge) => (
            <ToggleGroupItem key={edge} value={edge}>
              {edge}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      ),
      content: (
        <>
          <NavbarNav>
            <ScenarioNavList
              activeSection={activeSection}
              onJumpToSection={onJumpToSection}
            />
          </NavbarNav>
          <NavbarActions>
            <NavbarClose aria-label="Close bar">
              <XIcon aria-hidden="true" />
            </NavbarClose>
          </NavbarActions>
        </>
      ),
    })
  }

  if (scenarioId === "8") {
    return renderShell({
      providerProps: {
        preset: "rail",
        flow: "inline",
        railMode,
        landmark: "navigation",
      },
      ariaLabel: "Workspace",
      headerSlot: (
        <ToggleGroup
          variant="outline"
          size="sm"
          aria-label="Scenario railMode"
          value={[railMode]}
          onValueChange={(next) => {
            const v = next[0] as BarRailMode | undefined
            if (v !== undefined) {
              setRailMode(v)
            }
          }}
        >
          {(["icon", "collapsed", "expanded"] as const).map((m) => (
            <ToggleGroupItem key={m} value={m}>
              {m}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      ),
      content: (
        <>
          <NavbarBrand>
            <CompassIcon aria-hidden="true" />
            <NavbarLabel>Workspace</NavbarLabel>
          </NavbarBrand>
          <NavbarAccessory>
            <Button
              type="button"
              size="sm"
              onClick={() => onJumpToSection("pricing")}
            >
              <PlusIcon aria-hidden="true" data-icon="inline-start" />
              <NavbarLabel>New</NavbarLabel>
            </Button>
          </NavbarAccessory>
          <HybridTooltipProvider>
            <NavbarNav>
              <NavbarList>
                {SECTION_LINKS.map((item) => (
                  <NavbarItem key={item.value}>
                    <HybridActionTooltip>
                      <HybridActionTooltipTrigger
                        render={
                          <NavbarLink
                            href={`#${item.value}`}
                            active={activeSection === item.value}
                            onClick={(e) => {
                              e.preventDefault()
                              onJumpToSection(item.value)
                            }}
                          />
                        }
                      >
                        <item.Icon aria-hidden="true" />
                        <NavbarLabel>{item.label}</NavbarLabel>
                      </HybridActionTooltipTrigger>
                      <HybridTooltipContent side="right">
                        {item.label}
                      </HybridTooltipContent>
                    </HybridActionTooltip>
                  </NavbarItem>
                ))}
                {RAIL_EXTRA_ITEMS.map((extra) => (
                  <NavbarItem key={extra.id}>
                    <NavbarLink href="#hero">
                      <extra.Icon aria-hidden="true" />
                      <NavbarLabel>{extra.label}</NavbarLabel>
                    </NavbarLink>
                  </NavbarItem>
                ))}
              </NavbarList>
            </NavbarNav>
          </HybridTooltipProvider>
          <NavbarActions>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onJumpToSection("footer")}
            >
              <BellIcon aria-hidden="true" data-icon="inline-start" />
              <NavbarLabel>Alerts</NavbarLabel>
            </Button>
          </NavbarActions>
        </>
      ),
    })
  }

  if (scenarioId === "11") {
    return (
      <NavbarProvider
        edge="top"
        preset="solid"
        itemDisplay={{ base: "icon", md: "icon-label" }}
        landmark="banner"
        landmarks={landmarks}
      >
        <Navbar data-testid="scenario-dual-top-navbar">
          <NavbarContent>
            <NavbarBrand>
              <CompassIcon aria-hidden="true" />
              <NavbarLabel>shadcn-extended</NavbarLabel>
            </NavbarBrand>
            <NavbarTrigger
              handle={dualBottomHandle}
              data-testid="scenario-dual-cross-trigger"
              render={<Button type="button" variant="outline" size="sm" />}
            >
              <MenuIcon aria-hidden="true" data-icon="inline-start" />
              Quick Dock
            </NavbarTrigger>
            <NavbarNav aria-label="Primary">
              <ScenarioNavList
                activeSection={activeSection}
                onJumpToSection={onJumpToSection}
              />
            </NavbarNav>
          </NavbarContent>
        </Navbar>

        <NavbarProvider
          edge="bottom"
          preset="floating-pill"
          behavior="toggleable"
          defaultOpen
          handle={dualBottomHandle}
          landmark="navigation"
          landmarks={landmarks}
        >
          <NavbarLayout>
            <Profiler id="playground-navbar" onRender={navbarCounter.increment}>
              <Navbar
                aria-label="Quick dock"
                data-testid="scenario-dual-bottom-navbar"
              >
                <NavbarContent>
                  <NavbarNav>
                    <ScenarioNavList
                      activeSection={activeSection}
                      onJumpToSection={onJumpToSection}
                    />
                  </NavbarNav>
                  <NavbarActions>
                    <NavbarClose aria-label="Close quick dock">
                      <XIcon aria-hidden="true" />
                    </NavbarClose>
                  </NavbarActions>
                </NavbarContent>
              </Navbar>
            </Profiler>
            {renderInset({
              headerSlot: (
                <Badge variant="outline">
                  Merged --navbar-offset-top + --navbar-offset-bottom
                </Badge>
              ),
            })}
          </NavbarLayout>
          {dockSlot}
        </NavbarProvider>
      </NavbarProvider>
    )
  }

  // Scenarios 12, 13, 14: Read-only stock Sidebar compositions
  const sidebarVariant =
    scenarioId === "13" || scenarioId === "14" ? scenarioId : "12"
  return (
    <SidebarProvider>
      <AppStockSidebar
        activeSection={activeSection}
        onJumpToSection={onJumpToSection}
      />
      <StockSidebarCompositionBody
        variant={sidebarVariant}
        mobileHandle={sidebarMobileHandle}
        scene={props}
        renderInset={renderInset}
      />
    </SidebarProvider>
  )
}
