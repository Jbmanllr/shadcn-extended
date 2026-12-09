"use client"

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from "react"
import {
  BellIcon,
  BookOpenIcon,
  CompassIcon,
  CreditCardIcon,
  LayersIcon,
  MusicIcon,
  PlusIcon,
  SearchIcon,
  SparklesIcon,
  XIcon,
} from "lucide-react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Navbar,
  NavbarAccessory,
  NavbarActions,
  NavbarBrand,
  NavbarClose,
  NavbarContent,
  NavbarIndicator,
  NavbarInset,
  NavbarLabel,
  NavbarLayout,
  NavbarNav,
  NavbarProvider,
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
  AdaptiveNavigationMenuContent,
  AdaptiveNavigationMenuDescription,
  AdaptiveNavigationMenuFooter,
  AdaptiveNavigationMenuHeader,
  AdaptiveNavigationMenuItem,
  AdaptiveNavigationMenuLink,
  AdaptiveNavigationMenuTitle,
  AdaptiveNavigationMenuTrigger,
} from "@/components/ui/adaptive-navigation-menu"

import { PlaygroundControlDock } from "./navbar-playground-dock"
import {
  PlaygroundNavList,
  PlaygroundResponsiveNavMenu,
  PlaygroundTooltipNav,
} from "./navbar-playground-nav"
import {
  PlaygroundScenarioScene,
  SCENARIO_CATALOG,
  scenarioHasInternalAccessoryInput,
} from "./navbar-playground-scenarios"
import {
  INITIAL_WORKBENCH_CONFIG,
  InsetCommitProbe,
  NavbarCommitProbe,
  PlaygroundPageSections,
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
  readonly backLabel?: string
  readonly dockToolbarSlot?: ReactNode
  readonly initialMode?: PlaygroundMode
  readonly initialScenarioId?: ScenarioId
}

function WorkbenchBarSurface({
  navigationKind,
  accessoryChoice,
  indicatorEnabled,
  activePolicy,
  customIndicator,
  containerSize,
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
        <NavbarBrand
          className={layout.edge === "bottom" ? "hidden sm:flex" : undefined}
        >
          <CompassIcon aria-hidden="true" />
          <NavbarLabel>Systheme</NavbarLabel>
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
            <PlaygroundNavList
              activeSection={activeSection}
              includeSeparator
              onJumpToSection={onJumpToSection}
            />
          </NavbarNav>
        ) : null}

        {navigationKind === "tooltips" ? (
          <PlaygroundTooltipNav
            activeSection={activeSection}
            tooltipSide={layout.popupSide}
            ariaLabel={navAriaLabel}
            indicator={indicatorEnabled}
            indicatorActivePolicy={resolvedPolicy}
            indicatorSyncKey={activeSection}
            customIndicator={customIndicator}
            onJumpToSection={onJumpToSection}
          />
        ) : null}

        {navigationKind === "responsive-menu" ? (
          <PlaygroundResponsiveNavMenu
            ariaLabel={navAriaLabel}
            indicator={indicatorEnabled}
            indicatorActivePolicy={resolvedPolicy}
            header={
              <AdaptiveNavigationMenuHeader>
                <AdaptiveNavigationMenuTitle>
                  4-Edge Navigation Menu
                </AdaptiveNavigationMenuTitle>
                <AdaptiveNavigationMenuDescription>
                  Adapts across Drawer, Sheet, and NavigationMenu with automatic
                  Retraction Lock and inward popupSide ({layout.popupSide}).
                </AdaptiveNavigationMenuDescription>
              </AdaptiveNavigationMenuHeader>
            }
            footer={
              <AdaptiveNavigationMenuFooter>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => onJumpToSection("pricing")}
                >
                  Jump to Pricing
                </Button>
              </AdaptiveNavigationMenuFooter>
            }
          >
            <AdaptiveNavigationMenuItem value="sections">
              <AdaptiveNavigationMenuTrigger>
                <LayersIcon aria-hidden="true" />
                <NavbarLabel>Sections</NavbarLabel>
              </AdaptiveNavigationMenuTrigger>
              <AdaptiveNavigationMenuContent>
                <div className="grid w-full gap-1 p-2 md:w-72">
                  <AdaptiveNavigationMenuLink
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
                  </AdaptiveNavigationMenuLink>
                  <AdaptiveNavigationMenuLink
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
                  </AdaptiveNavigationMenuLink>
                </div>
              </AdaptiveNavigationMenuContent>
            </AdaptiveNavigationMenuItem>
            <AdaptiveNavigationMenuItem>
              <AdaptiveNavigationMenuLink
                href="#pricing"
                active={activeSection === "pricing"}
                onClick={handleLinkClick("pricing")}
              >
                <CreditCardIcon aria-hidden="true" />
                <NavbarLabel>Pricing</NavbarLabel>
              </AdaptiveNavigationMenuLink>
            </AdaptiveNavigationMenuItem>
            <AdaptiveNavigationMenuItem>
              <AdaptiveNavigationMenuLink
                href="#footer"
                active={activeSection === "footer"}
                onClick={handleLinkClick("footer")}
              >
                <BellIcon aria-hidden="true" />
                <NavbarLabel>Runway</NavbarLabel>
              </AdaptiveNavigationMenuLink>
            </AdaptiveNavigationMenuItem>
          </PlaygroundResponsiveNavMenu>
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

        <NavbarActions
          className={
            layout.edge === "bottom"
              ? "hidden group-data-[behavior=toggleable]/navbar:flex sm:flex"
              : undefined
          }
        >
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className={
              layout.edge === "bottom" ? "hidden sm:inline-flex" : undefined
            }
            onClick={() => onJumpToSection("features")}
          >
            <BookOpenIcon aria-hidden="true" data-icon="inline-start" />
            <NavbarLabel>Docs</NavbarLabel>
          </Button>
          <Button
            type="button"
            size="sm"
            className={
              layout.edge === "bottom" ? "hidden sm:inline-flex" : undefined
            }
            onClick={() => onJumpToSection("pricing")}
          >
            <SparklesIcon aria-hidden="true" data-icon="inline-start" />
            <NavbarLabel>Start</NavbarLabel>
          </Button>
          <NavbarClose aria-label="Close bar">
            <XIcon aria-hidden="true" />
          </NavbarClose>
        </NavbarActions>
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
                placeholder="Filter…"
                className="w-28"
              />
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <Input
                ref={internalInputRef}
                aria-label="Accessory quick filter"
                placeholder="Search…"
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
  hasInternalAccessoryInput: boolean,
) {
  const [simulatedOskOpen, setSimulatedOskOpen] = useState(false)

  useEffect(() => {
    if (typeof window === "undefined") {
      return
    }
    const previousDescriptor = Object.getOwnPropertyDescriptor(
      window.navigator,
      "virtualKeyboard",
    )
    if (!simulatedOskOpen) {
      return
    }
    Object.defineProperty(window.navigator, "virtualKeyboard", {
      configurable: true,
      value: { boundingRect: { height: 280 } },
    })
    window.dispatchEvent(new Event("resize"))

    return () => {
      if (previousDescriptor !== undefined) {
        Object.defineProperty(
          window.navigator,
          "virtualKeyboard",
          previousDescriptor,
        )
      } else {
        Reflect.deleteProperty(window.navigator, "virtualKeyboard")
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
      if (!hasInternalAccessoryInput) {
        return
      }
      ensureInternalAccessory()
      setSimulatedOskOpen(true)
      queueMicrotask(() => {
        internalInputRef.current?.focus({ preventScroll: true })
      })
    },
    [
      ensureInternalAccessory,
      externalInputRef,
      hasInternalAccessoryInput,
      internalInputRef,
    ],
  )

  return { simulatedOskOpen, triggerSimulateOsk }
}

export function NavbarPlayground({
  onBackToShowcase,
  backLabel,
  dockToolbarSlot,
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

  const hasInternalAccessoryInput =
    mode === "workbench" || scenarioHasInternalAccessoryInput(scenarioId)

  const { simulatedOskOpen, triggerSimulateOsk } = useVirtualKeyboardSimulator(
    externalInputRef,
    internalInputRef,
    ensureInternalAccessory,
    hasInternalAccessoryInput,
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
      hasInternalAccessoryInput={hasInternalAccessoryInput}
      onSimulateOsk={triggerSimulateOsk}
      onBackToShowcase={onBackToShowcase}
      backLabel={backLabel}
      dockToolbarSlot={dockToolbarSlot}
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
          ? "h-dvh overflow-x-clip overflow-y-auto"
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
      >
        <NavbarLayout>
          <Navbar
            data-testid="playground-navbar"
            aria-label={
              resolvedProps.landmark === "navigation" ? "Primary" : undefined
            }
          >
            <NavbarCommitProbe counter={navbarCounter} />
            <WorkbenchBarSurface
              navigationKind={config.navigationKind}
              accessoryChoice={config.accessoryChoice}
              indicatorEnabled={config.indicatorEnabled}
              activePolicy={config.activePolicy}
              customIndicator={config.customIndicator}
              containerSize={config.containerSize}
              landmark={resolvedProps.landmark}
              activeSection={activeSection}
              internalInputRef={internalInputRef}
              onJumpToSection={handleJumpToSection}
            />
          </Navbar>

          <NavbarInset data-testid="playground-inset">
            <InsetCommitProbe counter={insetCounter} />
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
