"use client"

import {
  Profiler,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type RefObject,
} from "react"
import {
  BellIcon,
  BookOpenIcon,
  CompassIcon,
  CreditCardIcon,
  LayersIcon,
  MenuIcon,
  MusicIcon,
  PlusIcon,
  SearchIcon,
  SparklesIcon,
  XIcon,
} from "lucide-react"
import { cn } from "cn"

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
  NavbarIndicator,
  NavbarInset,
  NavbarItem,
  NavbarLabel,
  NavbarLayout,
  NavbarLink,
  NavbarList,
  NavbarNav,
  NavbarProvider,
  NavbarSeparator,
  useNavbarLayout,
  useNavbarScroll,
  type BarLandmark,
  type NavIndicatorActivePolicy,
} from "@/components/ui/navbar"
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from "@/components/ui/navigation-menu"
import {
  ResponsiveNavigationMenu,
  ResponsiveNavigationMenuContent,
  ResponsiveNavigationMenuDescription,
  ResponsiveNavigationMenuFooter,
  ResponsiveNavigationMenuHeader,
  ResponsiveNavigationMenuItem,
  ResponsiveNavigationMenuLink,
  ResponsiveNavigationMenuList,
  ResponsiveNavigationMenuMobileTrigger,
  ResponsiveNavigationMenuPanel,
  ResponsiveNavigationMenuTitle,
  ResponsiveNavigationMenuTrigger,
} from "@/components/ui/responsive-navigation-menu"

import { PlaygroundControlDock } from "./navbar-playground-dock"
import {
  PlaygroundScenarioScene,
  SCENARIO_CATALOG,
} from "./navbar-playground-scenarios"
import {
  INITIAL_WORKBENCH_CONFIG,
  PlaygroundPageSections,
  SECTION_LINKS,
  WORKBENCH_THRESHOLDS,
  buildWorkbenchProviderProps,
  createDomRenderCounter,
  type AccessoryChoice,
  type AutoOr,
  type AxisOverrides,
  type ContainerSizeChoice,
  type NavigationChoice,
  type PlaygroundLandmark,
  type PlaygroundMode,
  type ScenarioId,
  type ScrollContainerChoice,
  type SectionId,
  type WorkbenchConfig,
  type WorkbenchThreshold,
} from "./navbar-playground-sections"

export interface NavbarPlaygroundProps {
  readonly onBackToShowcase: () => void
  readonly initialMode?: PlaygroundMode
  readonly initialScenarioId?: ScenarioId
}

const NAV_MENU_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  md: "navigation-menu",
} as const

function WorkbenchBarSurface({
  navigationKind,
  accessoryChoice,
  indicatorEnabled,
  activePolicy,
  customIndicator,
  containerSize,
  scrollProgressEnabled,
  landmark,
  activeSection,
  internalInputRef,
  onJumpToSection,
}: {
  readonly navigationKind: NavigationChoice
  readonly accessoryChoice: AccessoryChoice
  readonly indicatorEnabled: boolean
  readonly activePolicy: AutoOr<NavIndicatorActivePolicy>
  readonly customIndicator: boolean
  readonly containerSize: ContainerSizeChoice
  readonly scrollProgressEnabled: boolean
  readonly landmark: BarLandmark
  readonly activeSection: SectionId
  readonly internalInputRef: RefObject<HTMLInputElement | null>
  readonly onJumpToSection: (sectionId: SectionId) => void
}) {
  const layout = useNavbarLayout()
  const resolvedPolicy = activePolicy === "auto" ? undefined : activePolicy
  const navAriaLabel = landmark === "navigation" ? undefined : "Primary"

  const handleLinkClick =
    (sectionId: SectionId) => (event: MouseEvent<HTMLAnchorElement>) => {
      event.preventDefault()
      onJumpToSection(sectionId)
    }

  const showSiblingAccessory =
    accessoryChoice === "trailing" ||
    accessoryChoice === "leading" ||
    accessoryChoice === "above" ||
    accessoryChoice === "below"

  return (
    <>
      <NavbarContent
        data-testid="playground-navbar-content"
        className={cn(
          containerSize === "tall" &&
            layout.orientation === "horizontal" &&
            "min-h-20",
          containerSize === "narrow" &&
            layout.orientation === "horizontal" &&
            "max-w-3xl",
        )}
      >
        <NavbarBrand>
          <CompassIcon aria-hidden="true" />
          <NavbarLabel>shadcn-extended</NavbarLabel>
        </NavbarBrand>

        {accessoryChoice === "rail-fab" ? (
          <NavbarAccessory data-testid="playground-rail-accessory">
            <Button
              type="button"
              size="sm"
              onClick={() => onJumpToSection("pricing")}
            >
              <PlusIcon aria-hidden="true" data-icon="inline-start" />
              <NavbarLabel>Create</NavbarLabel>
            </Button>
          </NavbarAccessory>
        ) : null}

        {navigationKind === "links" ? (
          <NavbarNav
            aria-label={navAriaLabel}
            indicator={indicatorEnabled}
            indicatorActivePolicy={resolvedPolicy}
            indicatorSyncKey={activeSection}
          >
            {customIndicator ? <NavbarIndicator /> : null}
            <NavbarList>
              {SECTION_LINKS.map((item, idx) => (
                <NavbarItem key={item.value}>
                  <NavbarLink
                    href={`#${item.value}`}
                    active={activeSection === item.value}
                    onClick={handleLinkClick(item.value)}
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
                  {idx === 2 ? <NavbarSeparator /> : null}
                </NavbarItem>
              ))}
            </NavbarList>
          </NavbarNav>
        ) : null}

        {navigationKind === "tooltips" ? (
          <HybridTooltipProvider>
            <NavbarNav
              aria-label={navAriaLabel}
              indicator={indicatorEnabled}
              indicatorActivePolicy={resolvedPolicy}
              indicatorSyncKey={activeSection}
            >
              {customIndicator ? <NavbarIndicator /> : null}
              <NavbarList>
                {SECTION_LINKS.map((item) => (
                  <NavbarItem key={item.value}>
                    <HybridActionTooltip>
                      <HybridActionTooltipTrigger
                        render={
                          <NavbarLink
                            href={`#${item.value}`}
                            active={activeSection === item.value}
                            onClick={handleLinkClick(item.value)}
                          />
                        }
                      >
                        <item.Icon aria-hidden="true" />
                        <NavbarLabel>{item.label}</NavbarLabel>
                      </HybridActionTooltipTrigger>
                      <HybridTooltipContent side={layout.popupSide}>
                        {item.label}
                      </HybridTooltipContent>
                    </HybridActionTooltip>
                  </NavbarItem>
                ))}
              </NavbarList>
            </NavbarNav>
          </HybridTooltipProvider>
        ) : null}

        {navigationKind === "responsive-menu" ? (
          <ResponsiveNavigationMenu
            aria-label={navAriaLabel}
            responsive={NAV_MENU_RESPONSIVE}
          >
            <ResponsiveNavigationMenuMobileTrigger
              render={<Button type="button" variant="outline" size="sm" />}
            >
              <MenuIcon aria-hidden="true" data-icon="inline-start" />
              <NavbarLabel>Menu</NavbarLabel>
            </ResponsiveNavigationMenuMobileTrigger>
            <ResponsiveNavigationMenuPanel>
              <ResponsiveNavigationMenuHeader>
                <ResponsiveNavigationMenuTitle>
                  4-Edge Navigation Menu
                </ResponsiveNavigationMenuTitle>
                <ResponsiveNavigationMenuDescription>
                  Adapts across Drawer, Sheet, and NavigationMenu with automatic
                  Retraction Lock and inward popupSide ({layout.popupSide}).
                </ResponsiveNavigationMenuDescription>
              </ResponsiveNavigationMenuHeader>
              <ResponsiveNavigationMenuList
                indicator={indicatorEnabled}
                indicatorActivePolicy={resolvedPolicy}
              >
                <ResponsiveNavigationMenuItem value="sections">
                  <ResponsiveNavigationMenuTrigger>
                    <LayersIcon aria-hidden="true" />
                    <NavbarLabel>Sections</NavbarLabel>
                  </ResponsiveNavigationMenuTrigger>
                  <ResponsiveNavigationMenuContent>
                    <div className="grid w-72 gap-1 p-2">
                      <ResponsiveNavigationMenuLink
                        href="#hero"
                        active={activeSection === "hero"}
                        onClick={handleLinkClick("hero")}
                      >
                        <span className="flex flex-col gap-0.5">
                          <span className="font-medium">Hero Landmark</span>
                          <span className="text-xs text-muted-foreground">
                            4-edge shell entry and glass backdrop layer
                          </span>
                        </span>
                      </ResponsiveNavigationMenuLink>
                      <ResponsiveNavigationMenuLink
                        href="#features"
                        active={activeSection === "features"}
                        onClick={handleLinkClick("features")}
                      >
                        <span className="flex flex-col gap-0.5">
                          <span className="font-medium">Architecture</span>
                          <span className="text-xs text-muted-foreground">
                            Zero-CLS grid, split contexts, and Retraction Lock
                          </span>
                        </span>
                      </ResponsiveNavigationMenuLink>
                    </div>
                  </ResponsiveNavigationMenuContent>
                </ResponsiveNavigationMenuItem>
                <ResponsiveNavigationMenuItem>
                  <ResponsiveNavigationMenuLink
                    href="#pricing"
                    active={activeSection === "pricing"}
                    onClick={handleLinkClick("pricing")}
                  >
                    <CreditCardIcon aria-hidden="true" />
                    <NavbarLabel>Pricing</NavbarLabel>
                  </ResponsiveNavigationMenuLink>
                </ResponsiveNavigationMenuItem>
                <ResponsiveNavigationMenuItem>
                  <ResponsiveNavigationMenuLink
                    href="#footer"
                    active={activeSection === "footer"}
                    onClick={handleLinkClick("footer")}
                  >
                    <BellIcon aria-hidden="true" />
                    <NavbarLabel>Runway</NavbarLabel>
                  </ResponsiveNavigationMenuLink>
                </ResponsiveNavigationMenuItem>
              </ResponsiveNavigationMenuList>
              <ResponsiveNavigationMenuFooter>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => onJumpToSection("pricing")}
                >
                  Jump to Pricing
                </Button>
              </ResponsiveNavigationMenuFooter>
            </ResponsiveNavigationMenuPanel>
          </ResponsiveNavigationMenu>
        ) : null}

        {navigationKind === "stock-menu" ? (
          <NavigationMenu
            render={landmark === "navigation" ? <div /> : undefined}
            aria-label={navAriaLabel}
          >
            <NavigationMenuList>
              <NavigationMenuItem>
                <NavigationMenuTrigger>
                  <LayersIcon aria-hidden="true" />
                  <NavbarLabel>Sections</NavbarLabel>
                </NavigationMenuTrigger>
                <NavigationMenuContent>
                  <div className="grid w-64 gap-1 p-2">
                    <NavigationMenuLink
                      href="#hero"
                      onClick={handleLinkClick("hero")}
                    >
                      Overview
                    </NavigationMenuLink>
                    <NavigationMenuLink
                      href="#features"
                      onClick={handleLinkClick("features")}
                    >
                      Architecture
                    </NavigationMenuLink>
                  </div>
                </NavigationMenuContent>
              </NavigationMenuItem>
              <NavigationMenuItem>
                <NavigationMenuLink
                  href="#pricing"
                  onClick={handleLinkClick("pricing")}
                >
                  <NavbarLabel>Pricing</NavbarLabel>
                </NavigationMenuLink>
              </NavigationMenuItem>
            </NavigationMenuList>
          </NavigationMenu>
        ) : null}

        <NavbarActions>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onJumpToSection("features")}
          >
            <BookOpenIcon aria-hidden="true" data-icon="inline-start" />
            <NavbarLabel>Docs</NavbarLabel>
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => onJumpToSection("pricing")}
          >
            <SparklesIcon aria-hidden="true" data-icon="inline-start" />
            <NavbarLabel>Start</NavbarLabel>
          </Button>
          <NavbarClose aria-label="Close bar">
            <XIcon aria-hidden="true" />
          </NavbarClose>
        </NavbarActions>

        {scrollProgressEnabled && layout.orientation === "horizontal" ? (
          <div
            data-testid="playground-scroll-progress-track"
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-3 bottom-0 h-0.5 overflow-hidden rounded-full bg-border/40"
          >
            <div
              data-testid="playground-scroll-progress-bar"
              className="h-full w-[calc(var(--navbar-scroll-progress,0)*100%)] bg-primary"
            />
          </div>
        ) : null}
      </NavbarContent>

      {showSiblingAccessory ? (
        <NavbarAccessory
          placement={accessoryChoice}
          data-testid="playground-sibling-accessory"
        >
          {accessoryChoice === "above" ? (
            <div className="flex items-center gap-2">
              <MusicIcon
                aria-hidden="true"
                className="size-4 shrink-0 text-primary"
              />
              <span className="truncate text-xs font-medium text-foreground">
                Mini-Player · 04:12
              </span>
              <Input
                ref={internalInputRef}
                aria-label="Accessory quick filter"
                placeholder="Filter..."
                className="w-28"
              />
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <Input
                ref={internalInputRef}
                aria-label="Accessory quick filter"
                placeholder="Search..."
                className="w-28"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Jump to pricing"
                onClick={() => onJumpToSection("pricing")}
              >
                <SearchIcon aria-hidden="true" />
              </Button>
            </div>
          )}
        </NavbarAccessory>
      ) : null}
    </>
  )
}

function PlaygroundLandmarkBadgeSync({
  heroBadgeRef,
  pricingBadgeRef,
}: {
  readonly heroBadgeRef: RefObject<HTMLSpanElement | null>
  readonly pricingBadgeRef: RefObject<HTMLSpanElement | null>
}) {
  const scroll = useNavbarScroll<WorkbenchThreshold, PlaygroundLandmark>()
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

  return null
}

function useVirtualKeyboardSimulator(
  externalInputRef: RefObject<HTMLInputElement | null>,
  internalInputRef: RefObject<HTMLInputElement | null>,
  ensureInternalAccessory: () => void,
) {
  const [simulatedOskOpen, setSimulatedOskOpen] = useState(false)

  useEffect(() => {
    if (typeof window === "undefined") {
      return
    }
    const nav = window.navigator as Navigator & {
      virtualKeyboard?: unknown
    }
    const previousDescriptor = Object.getOwnPropertyDescriptor(
      nav,
      "virtualKeyboard",
    )
    if (!simulatedOskOpen) {
      return
    }
    Object.defineProperty(nav, "virtualKeyboard", {
      configurable: true,
      value: { boundingRect: { height: 280 } },
    })
    window.dispatchEvent(new Event("resize"))

    return () => {
      if (previousDescriptor !== undefined) {
        Object.defineProperty(nav, "virtualKeyboard", previousDescriptor)
      } else {
        delete nav.virtualKeyboard
      }
      window.dispatchEvent(new Event("resize"))
    }
  }, [simulatedOskOpen])

  const triggerSimulateOsk = useCallback(
    (scope: "external" | "internal" | "closed") => {
      if (scope === "closed") {
        setSimulatedOskOpen(false)
        return
      }
      if (scope === "external") {
        externalInputRef.current?.focus({ preventScroll: true })
        setSimulatedOskOpen(true)
        return
      }
      ensureInternalAccessory()
      setSimulatedOskOpen(true)
      queueMicrotask(() => {
        internalInputRef.current?.focus({ preventScroll: true })
      })
    },
    [ensureInternalAccessory, externalInputRef, internalInputRef],
  )

  return { simulatedOskOpen, triggerSimulateOsk }
}

export function NavbarPlayground({
  onBackToShowcase,
  initialMode = "workbench",
  initialScenarioId = "1",
}: NavbarPlaygroundProps) {
  const [mode, setMode] = useState<PlaygroundMode>(initialMode)
  const [scenarioId, setScenarioId] = useState<ScenarioId>(initialScenarioId)
  const [dockOpen, setDockOpen] = useState(true)
  const [config, setConfig] = useState<WorkbenchConfig>(
    INITIAL_WORKBENCH_CONFIG,
  )
  const [activeSection, setActiveSection] = useState<SectionId>("hero")

  const customContainerRef = useRef<HTMLDivElement | null>(null)
  const heroRef = useRef<HTMLElement | null>(null)
  const pricingRef = useRef<HTMLElement | null>(null)
  const heroBadgeRef = useRef<HTMLSpanElement | null>(null)
  const pricingBadgeRef = useRef<HTMLSpanElement | null>(null)
  const externalInputRef = useRef<HTMLInputElement | null>(null)
  const internalInputRef = useRef<HTMLInputElement | null>(null)

  const [navbarCounter] = useState(createDomRenderCounter)
  const [insetCounter] = useState(createDomRenderCounter)

  const handleResetCounters = useCallback(() => {
    navbarCounter.reset()
    insetCounter.reset()
  }, [insetCounter, navbarCounter])

  const handleUpdateConfig = useCallback((patch: Partial<WorkbenchConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }))
  }, [])

  const handleUpdateOverride = useCallback(
    <TKey extends keyof AxisOverrides>(
      key: TKey,
      value: AxisOverrides[TKey],
    ) => {
      setConfig((prev) => ({
        ...prev,
        overrides: { ...prev.overrides, [key]: value },
      }))
    },
    [],
  )

  const handleResetOverrides = useCallback(() => {
    setConfig((prev) => ({
      ...INITIAL_WORKBENCH_CONFIG,
      scrollContainer: prev.scrollContainer,
    }))
  }, [])

  const handleScrollContainerChange = useCallback(
    (scrollContainer: ScrollContainerChoice) => {
      setConfig((prev) => ({ ...prev, scrollContainer }))
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0 })
      }
      if (customContainerRef.current !== null) {
        customContainerRef.current.scrollTop = 0
      }
    },
    [],
  )

  const ensureInternalAccessory = useCallback(() => {
    setConfig((prev) =>
      prev.accessoryChoice === "none" || prev.accessoryChoice === "rail-fab"
        ? { ...prev, accessoryChoice: "trailing" }
        : prev,
    )
  }, [])

  const { simulatedOskOpen, triggerSimulateOsk } = useVirtualKeyboardSimulator(
    externalInputRef,
    internalInputRef,
    ensureInternalAccessory,
  )

  const activeScrollContainer: ScrollContainerChoice =
    mode === "workbench" ? config.scrollContainer : "window"

  const handleJumpToSection = useCallback(
    (sectionId: SectionId) => {
      setActiveSection(sectionId)
      const element = document.getElementById(sectionId)
      if (element === null) {
        return
      }
      if (
        activeScrollContainer === "custom" &&
        customContainerRef.current !== null
      ) {
        const containerEl = customContainerRef.current
        const offsetTop =
          element.getBoundingClientRect().top -
          containerEl.getBoundingClientRect().top +
          containerEl.scrollTop
        containerEl.scrollTo({
          top: Math.max(0, offsetTop),
          behavior: "smooth",
        })
        return
      }
      element.scrollIntoView({ behavior: "smooth", block: "start" })
    },
    [activeScrollContainer],
  )

  const landmarks = useMemo(() => ({ hero: heroRef, pricing: pricingRef }), [])
  const resolvedProps = useMemo(
    () => buildWorkbenchProviderProps(config),
    [config],
  )

  const dockElement = (
    <PlaygroundControlDock
      mode={mode}
      onModeChange={setMode}
      scenarioCatalog={SCENARIO_CATALOG}
      scenarioId={scenarioId}
      onScenarioChange={setScenarioId}
      config={config}
      dockOpen={dockOpen}
      onToggleDock={() => setDockOpen((open) => !open)}
      onUpdateConfig={handleUpdateConfig}
      onUpdateOverride={handleUpdateOverride}
      onResetOverrides={handleResetOverrides}
      onScrollContainerChange={handleScrollContainerChange}
      simulatedOskOpen={simulatedOskOpen}
      onSimulateOsk={triggerSimulateOsk}
      onBackToShowcase={onBackToShowcase}
      navbarCounter={navbarCounter}
      insetCounter={insetCounter}
      onResetCounters={handleResetCounters}
    />
  )

  if (mode === "scenarios") {
    return (
      <div
        data-testid="playground-root"
        data-playground-mode="scenarios"
        data-scenario-id={scenarioId}
        className="min-h-dvh w-full bg-background text-foreground"
      >
        <PlaygroundScenarioScene
          key={scenarioId}
          scenarioId={scenarioId}
          activeSection={activeSection}
          scrollContainer="window"
          landmarks={landmarks}
          heroRef={heroRef}
          pricingRef={pricingRef}
          externalInputRef={externalInputRef}
          internalInputRef={internalInputRef}
          navbarCounter={navbarCounter}
          insetCounter={insetCounter}
          dockSlot={dockElement}
          onJumpToSection={handleJumpToSection}
        />
      </div>
    )
  }

  return (
    <div
      ref={customContainerRef}
      data-testid="playground-root"
      data-playground-mode="workbench"
      data-scroll-container={config.scrollContainer}
      className={cn(
        "w-full bg-background text-foreground",
        config.scrollContainer === "custom"
          ? "h-dvh overflow-y-auto"
          : "min-h-dvh",
      )}
    >
      <NavbarProvider
        edge={resolvedProps.edge}
        preset={resolvedProps.preset}
        behavior={resolvedProps.behavior}
        flow={resolvedProps.flow}
        chrome={resolvedProps.chrome}
        fill={resolvedProps.fill}
        border={resolvedProps.border}
        shadow={resolvedProps.shadow}
        edgeOffset={resolvedProps.edgeOffset}
        density={resolvedProps.density}
        itemDisplay={resolvedProps.itemDisplay}
        railMode={resolvedProps.railMode}
        visibility={resolvedProps.visibility}
        landmark={resolvedProps.landmark}
        keyboardBehavior={resolvedProps.keyboardBehavior}
        container={
          config.scrollContainer === "custom" ? customContainerRef : undefined
        }
        thresholds={WORKBENCH_THRESHOLDS}
        landmarks={landmarks}
        trackDirection
        scrollCssVars={config.scrollProgressEnabled}
      >
        <NavbarLayout>
          <Profiler id="playground-navbar" onRender={navbarCounter.increment}>
            <Navbar
              data-testid="playground-navbar"
              aria-label={
                resolvedProps.landmark === "navigation" ? "Primary" : undefined
              }
            >
              <WorkbenchBarSurface
                navigationKind={config.navigationKind}
                accessoryChoice={config.accessoryChoice}
                indicatorEnabled={config.indicatorEnabled}
                activePolicy={config.activePolicy}
                customIndicator={config.customIndicator}
                containerSize={config.containerSize}
                scrollProgressEnabled={config.scrollProgressEnabled}
                landmark={resolvedProps.landmark}
                activeSection={activeSection}
                internalInputRef={internalInputRef}
                onJumpToSection={handleJumpToSection}
              />
            </Navbar>
          </Profiler>

          <Profiler
            id="playground-navbar-inset"
            onRender={insetCounter.increment}
          >
            <NavbarInset data-testid="playground-inset">
              <PlaygroundPageSections
                showAmbientTrigger={resolvedProps.behavior === "toggleable"}
                heroRef={heroRef}
                pricingRef={pricingRef}
                heroBadgeRef={heroBadgeRef}
                pricingBadgeRef={pricingBadgeRef}
                externalInputRef={externalInputRef}
                scrollContainer={config.scrollContainer}
                onJumpToSection={handleJumpToSection}
              />
            </NavbarInset>
          </Profiler>
        </NavbarLayout>

        <PlaygroundLandmarkBadgeSync
          heroBadgeRef={heroBadgeRef}
          pricingBadgeRef={pricingBadgeRef}
        />

        {dockElement}
      </NavbarProvider>
    </div>
  )
}
