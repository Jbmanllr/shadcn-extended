"use client"

import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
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
} from "@/components/ui/shadcn-extended/navbar"
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from "@/components/ui/navigation-menu"
import { NavLink, NavSection } from "@/components/ui/shadcn-extended/nav-list"

import {
  PlaygroundControlDock,
  type PlaygroundOskAdapter,
  type PlaygroundRenderCounters,
} from "./navbar/navbar-playground-dock"
import {
  createSectionLinkHandler,
  PlaygroundNavList,
  PlaygroundResponsiveNavMenu,
  PlaygroundTooltipNav,
} from "./navbar/navbar-playground-nav"
import { PlaygroundScenarioScene } from "./navbar/navbar-playground-scenarios"
import {
  InsetCommitProbe,
  NavbarCommitProbe,
  PlaygroundPageSections,
} from "./navbar/navbar-playground-sections"
import {
  WORKBENCH_THRESHOLDS,
  createDomRenderCounter,
  createInitialPlaygroundState,
  derivePlaygroundSession,
  hasSiblingAccessoryInput,
  reducePlaygroundState,
  type AccessoryChoice,
  type AutoOr,
  type ContainerSizeChoice,
  type NavigationChoice,
  type PlaygroundAction,
  type PlaygroundLandmark,
  type PlaygroundMode,
  type ScenarioId,
  type SectionId,
  type WorkbenchThreshold,
} from "./navbar/workbench-model"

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
  const handleLinkClick = createSectionLinkHandler(onJumpToSection)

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
            title="4-Edge Navigation"
            description={`Adapts across Drawer, Sheet, and stock NavigationMenu via Adaptive + NavList (popupSide: ${layout.popupSide}).`}
            footer={
              <Button
                type="button"
                size="sm"
                onClick={() => onJumpToSection("pricing")}
              >
                Jump to Pricing
              </Button>
            }
          >
            <NavSection
              value="sections"
              title="Sections"
              description="4-edge shell entry and architecture."
            >
              <NavLink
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
              </NavLink>
              <NavLink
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
              </NavLink>
            </NavSection>
            <NavLink
              href="#pricing"
              active={activeSection === "pricing"}
              onClick={handleLinkClick("pricing")}
            >
              <CreditCardIcon aria-hidden="true" />
              <NavbarLabel>Pricing</NavbarLabel>
            </NavLink>
            <NavLink
              href="#footer"
              active={activeSection === "footer"}
              onClick={handleLinkClick("footer")}
            >
              <BellIcon aria-hidden="true" />
              <NavbarLabel>Runway</NavbarLabel>
            </NavLink>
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

      {hasSiblingAccessoryInput(accessoryChoice) ? (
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
): PlaygroundOskAdapter {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (typeof window === "undefined") {
      return
    }
    const previousDescriptor = Object.getOwnPropertyDescriptor(
      window.navigator,
      "virtualKeyboard",
    )
    if (!open) {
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
  }, [open])

  const simulate = useCallback(
    (scope: "external" | "internal" | "closed") => {
      if (scope === "closed") {
        setOpen(false)
        return
      }
      if (scope === "external") {
        externalInputRef.current?.focus({ preventScroll: true })
        setOpen(true)
        return
      }
      if (!hasInternalAccessoryInput) {
        return
      }
      ensureInternalAccessory()
      setOpen(true)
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

  return useMemo(() => ({ open, simulate }), [open, simulate])
}

export function NavbarPlayground({
  onBackToShowcase,
  backLabel,
  dockToolbarSlot,
  initialMode = "workbench",
  initialScenarioId = "1",
}: NavbarPlaygroundProps) {
  const [state, rawDispatch] = useReducer(
    reducePlaygroundState,
    { initialMode, initialScenarioId },
    createInitialPlaygroundState,
  )

  const customContainerRef = useRef<HTMLDivElement | null>(null)
  const heroRef = useRef<HTMLElement | null>(null)
  const pricingRef = useRef<HTMLElement | null>(null)
  const heroBadgeRef = useRef<HTMLSpanElement | null>(null)
  const pricingBadgeRef = useRef<HTMLSpanElement | null>(null)
  const externalInputRef = useRef<HTMLInputElement | null>(null)
  const internalInputRef = useRef<HTMLInputElement | null>(null)

  const [navbarCounter] = useState(createDomRenderCounter)
  const [insetCounter] = useState(createDomRenderCounter)

  const counters = useMemo<PlaygroundRenderCounters>(
    () => ({
      navbar: navbarCounter,
      inset: insetCounter,
      reset: () => {
        navbarCounter.reset()
        insetCounter.reset()
      },
    }),
    [insetCounter, navbarCounter],
  )

  const dispatch = useCallback((action: PlaygroundAction) => {
    rawDispatch(action)
    if (action.type === "set-scroll-container") {
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0 })
      }
      if (customContainerRef.current !== null) {
        customContainerRef.current.scrollTop = 0
      }
    }
  }, [])

  const session = useMemo(() => derivePlaygroundSession(state), [state])

  const ensureInternalAccessory = useCallback(() => {
    rawDispatch({ type: "ensure-internal-accessory" })
  }, [])

  const osk = useVirtualKeyboardSimulator(
    externalInputRef,
    internalInputRef,
    ensureInternalAccessory,
    session.oskAccessory.available,
  )

  const handleJumpToSection = useCallback(
    (sectionId: SectionId) => {
      rawDispatch({ type: "set-active-section", sectionId })
      const element = document.getElementById(sectionId)
      if (element === null) {
        return
      }
      if (
        session.activeScrollContainer === "custom" &&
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
    [session.activeScrollContainer],
  )

  const landmarks = useMemo(() => ({ hero: heroRef, pricing: pricingRef }), [])
  const { config, compiled } = session
  const resolvedProps = compiled.providerProps

  const dockElement = (
    <PlaygroundControlDock
      session={session}
      dispatch={dispatch}
      osk={osk}
      counters={counters}
      onBackToShowcase={onBackToShowcase}
      backLabel={backLabel}
      dockToolbarSlot={dockToolbarSlot}
    />
  )

  if (session.mode === "scenarios") {
    return (
      <div
        data-testid="playground-root"
        data-playground-mode="scenarios"
        data-scenario-id={session.scenarioId}
        className="min-h-dvh w-full bg-background text-foreground"
      >
        <PlaygroundScenarioScene
          key={session.scenarioId}
          scenarioId={session.scenarioId}
          activeSection={session.activeSection}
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
              activeSection={session.activeSection}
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
