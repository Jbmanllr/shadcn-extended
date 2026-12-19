"use client"

import { useMemo, useState, type ReactNode, type RefObject } from "react"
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
import { Input } from "@/components/ui/input"
import {
  Navbar,
  NavbarAccessory,
  NavbarActions,
  NavbarBrand,
  NavbarClose,
  NavbarContent,
  NavbarInset,
  NavbarItem,
  NavbarLabel,
  NavbarLayout,
  NavbarLink,
  NavbarNav,
  NavbarProvider,
  NavbarTrigger,
  createNavbarHandle,
  type BarRailMode,
  type NavbarHandle,
} from "@/components/ui/shadcn-extended/navbar"
import { NavLink, NavSection } from "@/components/ui/shadcn-extended/nav-list"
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
import type { EdgeDirection } from "@/lib/responsive-config"
import type { ScrollLandmarkInput } from "@/hooks/use-scroll-state"

import { OptionGroup, type OptionGroupItem } from "../option-group"
import {
  PlaygroundNavList,
  PlaygroundResponsiveNavMenu,
  PlaygroundTooltipNav,
  SectionLinkIcon,
} from "./navbar-playground-nav"
import {
  InsetCommitProbe,
  NavbarCommitProbe,
  PlaygroundPageSections,
} from "./navbar-playground-sections"
import {
  SECTION_LINKS,
  getScenarioById,
  type DeclarativeScenarioAccessory,
  type DomRenderCounter,
  type PlaygroundLandmark,
  type ScenarioId,
  type ScenarioProviderConfig,
  type ScrollContainerChoice,
  type SectionId,
} from "./workbench-model"

const TOGGLE_EDGE_OPTIONS: readonly OptionGroupItem<EdgeDirection>[] = [
  { value: "top", label: "top" },
  { value: "bottom", label: "bottom" },
  { value: "left", label: "left" },
  { value: "right", label: "right" },
]

const SCENARIO_RAIL_MODE_OPTIONS: readonly OptionGroupItem<BarRailMode>[] = [
  { value: "icon", label: "icon" },
  { value: "collapsed", label: "collapsed" },
  { value: "expanded", label: "expanded" },
]

const SCENARIO_11_HEADER_SLOT = (
  <Badge variant="outline">
    Merged --navbar-offset-top + --navbar-offset-bottom
  </Badge>
)

const RAIL_EXTRA_ITEMS = [
  { id: "saved", label: "Saved", Icon: BookmarkIcon },
  { id: "projects", label: "Projects", Icon: FolderIcon },
  { id: "team", label: "Team", Icon: UsersIcon },
  { id: "settings", label: "Settings", Icon: SettingsIcon },
] as const

function renderDeclarativeAccessory(
  accessory: DeclarativeScenarioAccessory | undefined,
  internalInputRef: RefObject<HTMLInputElement | null>,
  onJumpToSection: (sectionId: SectionId) => void,
): ReactNode {
  if (accessory === undefined) {
    return undefined
  }
  switch (accessory) {
    case "compose-fab":
      return (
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
      )
    case "media-search":
      return (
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
                placeholder="Search…"
                className="w-20 sm:w-24"
              />
              <SearchIcon aria-hidden="true" className="size-4" />
            </div>
          </NavbarAccessory>
        </>
      )
    default: {
      const _exhaustive: never = accessory
      return _exhaustive
    }
  }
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
                      <SectionLinkIcon icon={item.icon} />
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
  readonly variant: "bottom" | "more-sheet" | "toggleable"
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
  const isToggleable = variant === "toggleable"
  const isMoreSheet = variant === "more-sheet"
  const testId = isToggleable
    ? "scenario-sidebar-toggleable-navbar"
    : isMoreSheet
      ? "scenario-sidebar-more-navbar"
      : "scenario-sidebar-bottom-navbar"

  const headerSlot = useMemo(
    () =>
      isToggleable ? (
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
    [isToggleable, mobileHandle],
  )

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
        <Navbar
          aria-label={isToggleable ? "Mobile menu" : "Mobile tabs"}
          className={isToggleable ? undefined : "md:hidden"}
          data-testid={testId}
        >
          <NavbarCommitProbe counter={navbarCounter} />
          <NavbarContent>
            <NavbarNav>
              <PlaygroundNavList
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
        {renderInset({
          asMain: false,
          headerSlot,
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

interface ScenarioShellOptions {
  readonly providerProps: ScenarioProviderConfig
  readonly ariaLabel?: string
  readonly content: ReactNode
  readonly accessories?: ReactNode
  readonly showAmbientTrigger?: boolean
  readonly headerSlot?: ReactNode
}

function Scenario6Scene({
  activeSection,
  onJumpToSection,
  renderShell,
}: {
  readonly activeSection: SectionId
  readonly onJumpToSection: (sectionId: SectionId) => void
  readonly renderShell: (options: ScenarioShellOptions) => ReactNode
}) {
  const [toggleEdge, setToggleEdge] = useState<EdgeDirection>("bottom")
  const headerSlot = useMemo(
    () => (
      <OptionGroup
        ariaLabel="Toggleable edge"
        value={toggleEdge}
        options={TOGGLE_EDGE_OPTIONS}
        onValueChange={setToggleEdge}
      />
    ),
    [toggleEdge],
  )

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
    headerSlot,
    content: (
      <>
        <NavbarNav>
          <PlaygroundNavList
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

function Scenario8Scene({
  activeSection,
  onJumpToSection,
  renderShell,
}: {
  readonly activeSection: SectionId
  readonly onJumpToSection: (sectionId: SectionId) => void
  readonly renderShell: (options: ScenarioShellOptions) => ReactNode
}) {
  const [railMode, setRailMode] = useState<BarRailMode>("collapsed")
  const headerSlot = useMemo(
    () => (
      <OptionGroup
        ariaLabel="Scenario railMode"
        value={railMode}
        options={SCENARIO_RAIL_MODE_OPTIONS}
        onValueChange={setRailMode}
      />
    ),
    [railMode],
  )

  return renderShell({
    providerProps: {
      preset: "rail",
      flow: "inline",
      railMode,
      landmark: "navigation",
    },
    ariaLabel: "Workspace",
    headerSlot,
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
        <PlaygroundTooltipNav
          activeSection={activeSection}
          tooltipSide="right"
          onJumpToSection={onJumpToSection}
          extraItems={RAIL_EXTRA_ITEMS.map((extra) => (
            <NavbarItem key={extra.id}>
              <NavbarLink href="#hero">
                <extra.Icon aria-hidden="true" />
                <NavbarLabel>{extra.label}</NavbarLabel>
              </NavbarLink>
            </NavbarItem>
          ))}
        />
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
  const [dualBottomHandle] = useState(createNavbarHandle)
  const [sidebarMobileHandle] = useState(createNavbarHandle)

  const scenario = getScenarioById(scenarioId)

  const renderInset = (extra?: {
    readonly asMain?: boolean
    readonly showAmbientTrigger?: boolean
    readonly headerSlot?: ReactNode
  }) => (
    <NavbarInset data-testid="playground-inset">
      <InsetCommitProbe counter={insetCounter} />
      <PlaygroundPageSections
        asMain={extra?.asMain ?? true}
        title={scenario.title}
        subtitle={scenario.summary}
        headerSlot={extra?.headerSlot}
        showAmbientTrigger={extra?.showAmbientTrigger ?? false}
        heroRef={props.heroRef}
        pricingRef={props.pricingRef}
        externalInputRef={props.externalInputRef}
        scrollContainer={props.scrollContainer}
        onJumpToSection={onJumpToSection}
      />
    </NavbarInset>
  )

  const renderShell = (options: ScenarioShellOptions) => (
    <NavbarProvider {...options.providerProps} landmarks={landmarks}>
      <NavbarLayout>
        <Navbar aria-label={options.ariaLabel} data-testid="playground-navbar">
          <NavbarCommitProbe counter={navbarCounter} />
          <NavbarContent>{options.content}</NavbarContent>
          {options.accessories}
        </Navbar>
        {renderInset({
          showAmbientTrigger: options.showAmbientTrigger,
          headerSlot: options.headerSlot,
        })}
      </NavbarLayout>
      {dockSlot}
    </NavbarProvider>
  )

  if (scenario.kind === "declarative") {
    const { spec } = scenario
    const navAria =
      spec.providerProps.landmark === "banner" ? "Primary" : undefined
    return renderShell({
      providerProps: spec.providerProps,
      ariaLabel: spec.ariaLabel,
      content: (
        <>
          {spec.brandLabel !== undefined ? (
            <NavbarBrand>
              <CompassIcon aria-hidden="true" />
              <NavbarLabel>{spec.brandLabel}</NavbarLabel>
            </NavbarBrand>
          ) : null}
          <NavbarNav aria-label={navAria}>
            <PlaygroundNavList
              activeSection={activeSection}
              includeFifthItem={spec.includeFifthItem}
              includeSeparator={spec.includeSeparator}
              onJumpToSection={onJumpToSection}
            />
          </NavbarNav>
          {spec.actionLabel !== undefined ? (
            <NavbarActions>
              <Button
                type="button"
                size="sm"
                onClick={() => onJumpToSection("pricing")}
              >
                <SparklesIcon aria-hidden="true" data-icon="inline-start" />
                <NavbarLabel>{spec.actionLabel}</NavbarLabel>
              </Button>
            </NavbarActions>
          ) : null}
        </>
      ),
      accessories: renderDeclarativeAccessory(
        spec.accessory,
        internalInputRef,
        onJumpToSection,
      ),
    })
  }

  switch (scenario.sceneKey) {
    case "docs-responsive-nav":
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
            <PlaygroundResponsiveNavMenu ariaLabel="Primary" title="Docs">
              <NavSection
                value="guides"
                title="Guides"
                description="Quickstart and 4-edge architecture."
              >
                <NavLink href="#hero">Quickstart</NavLink>
                <NavLink href="#features">4-Edge Architecture</NavLink>
              </NavSection>
              <NavLink href="#pricing">
                <NavbarLabel>Pricing</NavbarLabel>
              </NavLink>
            </PlaygroundResponsiveNavMenu>
          </>
        ),
      })

    case "toggleable-edge-switcher":
      return (
        <Scenario6Scene
          activeSection={activeSection}
          onJumpToSection={onJumpToSection}
          renderShell={renderShell}
        />
      )

    case "anchored-rail-modes":
      return (
        <Scenario8Scene
          activeSection={activeSection}
          onJumpToSection={onJumpToSection}
          renderShell={renderShell}
        />
      )

    case "dual-cross-bar-handle":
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
                <PlaygroundNavList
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
            itemDisplay={{ base: "icon", sm: "stacked" }}
            defaultOpen
            handle={dualBottomHandle}
            landmark="navigation"
            landmarks={landmarks}
          >
            <NavbarLayout>
              <Navbar
                aria-label="Quick dock"
                data-testid="scenario-dual-bottom-navbar"
              >
                <NavbarCommitProbe counter={navbarCounter} />
                <NavbarContent>
                  <NavbarNav>
                    <PlaygroundNavList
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
              {renderInset({
                headerSlot: SCENARIO_11_HEADER_SLOT,
              })}
            </NavbarLayout>
            {dockSlot}
          </NavbarProvider>
        </NavbarProvider>
      )

    case "stock-sidebar-bottom":
    case "stock-sidebar-more-sheet":
    case "stock-sidebar-toggleable": {
      const variant =
        scenario.sceneKey === "stock-sidebar-more-sheet"
          ? "more-sheet"
          : scenario.sceneKey === "stock-sidebar-toggleable"
            ? "toggleable"
            : "bottom"
      return (
        <SidebarProvider>
          <AppStockSidebar
            activeSection={activeSection}
            onJumpToSection={onJumpToSection}
          />
          <StockSidebarCompositionBody
            variant={variant}
            mobileHandle={sidebarMobileHandle}
            scene={props}
            renderInset={renderInset}
          />
        </SidebarProvider>
      )
    }

    default: {
      const _exhaustive: never = scenario.sceneKey
      return _exhaustive
    }
  }
}
