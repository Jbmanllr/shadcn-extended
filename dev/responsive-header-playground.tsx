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
import { CompassIcon, MenuIcon } from "lucide-react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  ResponsiveHeader,
  ResponsiveHeaderActions,
  ResponsiveHeaderBar,
  ResponsiveHeaderBrand,
  ResponsiveHeaderInset,
  ResponsiveHeaderNav,
  ResponsiveHeaderNavItem,
  ResponsiveHeaderNavLink,
  ResponsiveHeaderNavList,
  ResponsiveHeaderProvider,
  useResponsiveHeaderScroll,
  type HeaderBorder,
  type HeaderBreakpointValue,
  type HeaderChrome,
  type HeaderDensity,
  type HeaderFill,
  type HeaderPreset,
  type HeaderShadow,
  type HeaderTopOffset,
  type HeaderVisualAxisValue,
  type NavIndicatorActivePolicy,
} from "@/components/ui/responsive-header"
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
import type { Breakpoint } from "@/lib/responsive-config"

import {
  DEFAULT_OVERRIDES,
  INITIAL_CONFIG,
  PlaygroundControlDock,
  SCROLL_MORPH_DENSITY,
  buildVisualAxisProp,
  createDomRenderCounter,
  type AxisOverrides,
  type ContainerSizeChoice,
  type NavigationChoice,
  type PlaygroundConfig,
  type PlaygroundLandmark,
} from "./responsive-header-playground-dock"
import {
  PlaygroundPageSections,
  SECTION_LINKS,
  type ScrollContainerChoice,
  type SectionId,
} from "./responsive-header-playground-sections"

export interface ResponsiveHeaderPlaygroundProps {
  readonly onBackToShowcase: () => void
}

const NAV_MENU_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  md: "navigation-menu",
} as const

function PlaygroundHeaderContent({
  navigationKind,
  indicatorEnabled,
  activePolicy,
  containerSize,
  scrollProgressEnabled,
  activeSection,
  onJumpToSection,
}: {
  readonly navigationKind: NavigationChoice
  readonly indicatorEnabled: boolean
  readonly activePolicy: NavIndicatorActivePolicy
  readonly containerSize: ContainerSizeChoice
  readonly scrollProgressEnabled: boolean
  readonly activeSection: SectionId
  readonly onJumpToSection: (sectionId: SectionId) => void
}) {
  const handleLinkClick =
    (sectionId: SectionId) => (event: MouseEvent<HTMLAnchorElement>) => {
      event.preventDefault()
      onJumpToSection(sectionId)
    }

  return (
    <ResponsiveHeaderBar
      data-testid="playground-header-bar"
      className={cn(
        containerSize === "tall" && "h-24",
        containerSize === "narrow" && "max-w-3xl",
      )}
    >
      <ResponsiveHeaderBrand>
        <CompassIcon aria-hidden="true" className="text-primary" />
        <span className="tracking-tight">shadcn-extended</span>
      </ResponsiveHeaderBrand>

      {navigationKind === "links" ? (
        <ResponsiveHeaderNav
          aria-label="Primary navigation"
          indicator={indicatorEnabled}
          indicatorActivePolicy={activePolicy}
          indicatorSyncKey={activeSection}
        >
          <ResponsiveHeaderNavList>
            {SECTION_LINKS.map((item) => (
              <ResponsiveHeaderNavItem key={item.value}>
                <ResponsiveHeaderNavLink
                  href={`#${item.value}`}
                  active={activeSection === item.value}
                  onClick={handleLinkClick(item.value)}
                >
                  {item.label}
                </ResponsiveHeaderNavLink>
              </ResponsiveHeaderNavItem>
            ))}
          </ResponsiveHeaderNavList>
        </ResponsiveHeaderNav>
      ) : (
        <ResponsiveNavigationMenu
          aria-label="Primary navigation"
          responsive={NAV_MENU_RESPONSIVE}
        >
          <ResponsiveNavigationMenuMobileTrigger
            render={<Button type="button" variant="outline" size="sm" />}
          >
            <MenuIcon aria-hidden="true" data-icon="inline-start" />
            Menu
          </ResponsiveNavigationMenuMobileTrigger>
          <ResponsiveNavigationMenuPanel>
            <ResponsiveNavigationMenuHeader>
              <ResponsiveNavigationMenuTitle>
                Playground Navigation
              </ResponsiveNavigationMenuTitle>
              <ResponsiveNavigationMenuDescription>
                Adapts to Drawer below sm, Sheet at sm, and NavigationMenu at
                md+ with automatic Retraction Lock.
              </ResponsiveNavigationMenuDescription>
            </ResponsiveNavigationMenuHeader>
            <ResponsiveNavigationMenuList
              indicator={indicatorEnabled}
              indicatorActivePolicy={activePolicy}
            >
              <ResponsiveNavigationMenuItem value="sections">
                <ResponsiveNavigationMenuTrigger>
                  Sections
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
                          Overlay header entry and glass contrast backdrop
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
                          Zero-CLS shell, local density tokens, and locks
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
                  Pricing
                </ResponsiveNavigationMenuLink>
              </ResponsiveNavigationMenuItem>
              <ResponsiveNavigationMenuItem>
                <ResponsiveNavigationMenuLink
                  href="#footer"
                  active={activeSection === "footer"}
                  onClick={handleLinkClick("footer")}
                >
                  Footer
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
      )}

      <ResponsiveHeaderActions>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => onJumpToSection("features")}
        >
          Docs
        </Button>
        <Button
          type="button"
          size="sm"
          onClick={() => onJumpToSection("pricing")}
        >
          Get Started
        </Button>
      </ResponsiveHeaderActions>

      {scrollProgressEnabled ? (
        <div
          data-testid="playground-scroll-progress-track"
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-3 bottom-0 h-0.5 overflow-hidden rounded-full bg-border/40"
        >
          <div
            data-testid="playground-scroll-progress-bar"
            className="h-full w-[calc(var(--header-scroll-progress,0)*100%)] bg-primary"
          />
        </div>
      ) : null}
    </ResponsiveHeaderBar>
  )
}

function PlaygroundLandmarkBadgeSync({
  heroBadgeRef,
  pricingBadgeRef,
}: {
  readonly heroBadgeRef: RefObject<HTMLSpanElement | null>
  readonly pricingBadgeRef: RefObject<HTMLSpanElement | null>
}) {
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

  return null
}

export function ResponsiveHeaderPlayground({
  onBackToShowcase,
}: ResponsiveHeaderPlaygroundProps) {
  const [dockOpen, setDockOpen] = useState(true)
  const [config, setConfig] = useState<PlaygroundConfig>(INITIAL_CONFIG)
  const [activeSection, setActiveSection] = useState<SectionId>("hero")

  const customContainerRef = useRef<HTMLDivElement | null>(null)
  const heroRef = useRef<HTMLElement | null>(null)
  const pricingRef = useRef<HTMLElement | null>(null)
  const heroBadgeRef = useRef<HTMLSpanElement | null>(null)
  const pricingBadgeRef = useRef<HTMLSpanElement | null>(null)

  const [headerCounter] = useState(createDomRenderCounter)
  const [insetCounter] = useState(createDomRenderCounter)

  const handleResetCounters = useCallback(() => {
    headerCounter.reset()
    insetCounter.reset()
  }, [headerCounter, insetCounter])

  const handleUpdateConfig = useCallback((patch: Partial<PlaygroundConfig>) => {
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
      ...prev,
      breakpointCascade: false,
      scrollPhaseScope: "both",
      overrides: DEFAULT_OVERRIDES,
      pricingLandmarkShift: false,
      containerSize: "default",
      densityChoice: "neutral",
      scrollMorphDensity: false,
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

  const handleJumpToSection = useCallback(
    (sectionId: SectionId) => {
      setActiveSection(sectionId)
      const element = document.getElementById(sectionId)
      if (element === null) {
        return
      }
      if (
        config.scrollContainer === "custom" &&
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
    [config.scrollContainer],
  )

  const landmarks = useMemo(() => ({ hero: heroRef, pricing: pricingRef }), [])

  const resolvedProps = useMemo(() => {
    const preset: HeaderBreakpointValue<HeaderPreset, Breakpoint> =
      config.breakpointCascade
        ? { base: "solid", md: config.preset }
        : config.preset
    const scope = config.scrollPhaseScope
    const ov = config.overrides
    let density:
      | HeaderVisualAxisValue<HeaderDensity, Breakpoint, PlaygroundLandmark>
      | undefined
    if (config.scrollMorphDensity) {
      density = SCROLL_MORPH_DENSITY
    } else if (config.densityChoice !== "neutral") {
      density = config.densityChoice
    }
    return {
      preset,
      behavior: ov.behavior === "preset" ? undefined : ov.behavior,
      flow: ov.flow === "preset" ? undefined : ov.flow,
      chrome: buildVisualAxisProp<HeaderChrome>(
        ov.chrome,
        scope,
        config.pricingLandmarkShift ? { pricing: "contained" } : undefined,
      ),
      fill: buildVisualAxisProp<HeaderFill>(
        ov.fill,
        scope,
        config.pricingLandmarkShift ? { pricing: "solid" } : undefined,
      ),
      border: buildVisualAxisProp<HeaderBorder>(ov.border, scope),
      shadow: buildVisualAxisProp<HeaderShadow>(ov.shadow, scope),
      topOffset: buildVisualAxisProp<HeaderTopOffset>(ov.topOffset, scope),
      density,
    }
  }, [config])

  return (
    <div
      ref={customContainerRef}
      data-testid="playground-root"
      data-scroll-container={config.scrollContainer}
      className={cn(
        "w-full bg-background text-foreground",
        config.scrollContainer === "custom"
          ? "h-dvh overflow-y-auto"
          : "min-h-dvh",
      )}
    >
      <ResponsiveHeaderProvider<Breakpoint, string, PlaygroundLandmark>
        preset={resolvedProps.preset}
        behavior={resolvedProps.behavior}
        flow={resolvedProps.flow}
        chrome={resolvedProps.chrome}
        fill={resolvedProps.fill}
        border={resolvedProps.border}
        shadow={resolvedProps.shadow}
        topOffset={resolvedProps.topOffset}
        density={resolvedProps.density}
        container={
          config.scrollContainer === "custom" ? customContainerRef : undefined
        }
        landmarks={landmarks}
        trackDirection
        scrollCssVars={config.scrollProgressEnabled}
      >
        <Profiler
          id="playground-responsive-header"
          onRender={headerCounter.increment}
        >
          <ResponsiveHeader data-testid="playground-header">
            <PlaygroundHeaderContent
              navigationKind={config.navigationKind}
              indicatorEnabled={config.indicatorEnabled}
              activePolicy={config.activePolicy}
              containerSize={config.containerSize}
              scrollProgressEnabled={config.scrollProgressEnabled}
              activeSection={activeSection}
              onJumpToSection={handleJumpToSection}
            />
          </ResponsiveHeader>
        </Profiler>

        <Profiler
          id="playground-responsive-header-inset"
          onRender={insetCounter.increment}
        >
          <ResponsiveHeaderInset data-testid="playground-inset">
            <PlaygroundPageSections
              heroRef={heroRef}
              pricingRef={pricingRef}
              heroBadgeRef={heroBadgeRef}
              pricingBadgeRef={pricingBadgeRef}
              scrollContainer={config.scrollContainer}
              onJumpToSection={handleJumpToSection}
            />
          </ResponsiveHeaderInset>
        </Profiler>

        <PlaygroundLandmarkBadgeSync
          heroBadgeRef={heroBadgeRef}
          pricingBadgeRef={pricingBadgeRef}
        />

        <PlaygroundControlDock
          config={config}
          dockOpen={dockOpen}
          onToggleDock={() => setDockOpen((open) => !open)}
          onUpdateConfig={handleUpdateConfig}
          onUpdateOverride={handleUpdateOverride}
          onResetOverrides={handleResetOverrides}
          onScrollContainerChange={handleScrollContainerChange}
          onBackToShowcase={onBackToShowcase}
          headerCounter={headerCounter}
          insetCounter={insetCounter}
          onResetCounters={handleResetCounters}
        />
      </ResponsiveHeaderProvider>
    </div>
  )
}
