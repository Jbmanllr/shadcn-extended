"use client"

import {
  useRef,
  useState,
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
} from "react"
import { LayersIcon, MenuIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  ResponsiveHeader,
  ResponsiveHeaderActions,
  ResponsiveHeaderBar,
  ResponsiveHeaderBrand,
  ResponsiveHeaderInset,
  ResponsiveHeaderProvider,
  useResponsiveHeaderScroll,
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

const HEADER_NAV_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  md: "navigation-menu",
} as const

const MORPH_DENSITY = {
  atTop: "md",
  scrolled: "sm",
} as const

interface PreviewSection {
  readonly id: string
  readonly badge: string
  readonly title: string
  readonly description: string
}

const PREVIEW_SECTIONS: readonly PreviewSection[] = [
  {
    id: "features",
    badge: "Header Chrome",
    title: "Zero-CLS double-layer morphing",
    description:
      "Transitions from a full-width transparent overlay bar to an inset translucent glass pill while keeping the outer header landmark free of transforms and backdrop filters.",
  },
  {
    id: "primitives",
    badge: "Retraction Lock",
    title: "DRY ResponsiveNavigationMenu composition",
    description:
      "Adapts to a Drawer or Sheet on narrow Breakpoints and automatically acquires a Retraction Lock with fixed popup anchoring whenever a menu is open.",
  },
  {
    id: "pricing",
    badge: "Header Density",
    title: "Opt-in proportional density tokens",
    description:
      "Switches cleanly from md at the top of the preview to sm once scrolled using local CSS tokens without transform scaling or layout shifts.",
  },
] as const

interface DemoPreviewLinkProps extends ComponentProps<"a"> {
  readonly sectionId: string
  readonly onSelectSection: (sectionId: string) => void
}

function DemoPreviewLink({
  sectionId,
  onSelectSection,
  onClick,
  ...props
}: DemoPreviewLinkProps) {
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

interface DemoRouteLinkProps {
  readonly sectionId: string
  readonly activeSection: string
  readonly onSelectSection: (sectionId: string) => void
  readonly children: ReactNode
}

function DemoRouteLink({
  sectionId,
  activeSection,
  onSelectSection,
  children,
}: DemoRouteLinkProps) {
  return (
    <ResponsiveNavigationMenuLink
      active={activeSection === sectionId}
      render={
        <DemoPreviewLink
          sectionId={sectionId}
          onSelectSection={onSelectSection}
        />
      }
    >
      {children}
    </ResponsiveNavigationMenuLink>
  )
}

function HeaderPreviewStatus({
  activeSection,
}: {
  readonly activeSection: string
}) {
  const scroll = useResponsiveHeaderScroll()

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant={scroll.scrolled ? "default" : "secondary"}>
          {scroll.scrolled ? "Scrolled" : "At top"}
        </Badge>
        <Badge variant="outline">Chrome: {scroll.chrome}</Badge>
        <Badge variant="outline">Fill: {scroll.fill}</Badge>
        {scroll.density !== undefined ? (
          <Badge variant="outline">Density: {scroll.density}</Badge>
        ) : null}
      </div>
      <span className="text-xs text-muted-foreground">
        Section:{" "}
        <span className="font-medium text-foreground">{activeSection}</span>
      </span>
    </div>
  )
}

export function ResponsiveHeaderDemo() {
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const [activeSection, setActiveSection] = useState("overview")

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
    const section = container.querySelector<HTMLElement>(
      `[data-preview-section="${sectionId}"]`,
    )
    if (section !== null) {
      const scrollPaddingTop = Number.parseFloat(
        getComputedStyle(section).scrollMarginTop || "0",
      )
      container.scrollTo({
        top: Math.max(
          0,
          section.offsetTop -
            (Number.isFinite(scrollPaddingTop) ? scrollPaddingTop : 0),
        ),
        behavior: "smooth",
      })
    }
  }

  return (
    <ResponsiveHeaderProvider
      container={scrollContainerRef}
      preset="morph-pill"
      flow="overlay"
      density={MORPH_DENSITY}
    >
      <div className="flex flex-col gap-3">
        <HeaderPreviewStatus activeSection={activeSection} />

        <div
          ref={scrollContainerRef}
          role="region"
          tabIndex={0}
          aria-label="Responsive header scroll preview"
          className="relative h-80 overflow-y-auto rounded-xl border border-border bg-background focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <ResponsiveHeader>
            <ResponsiveHeaderBar>
              <ResponsiveHeaderBrand>
                <LayersIcon aria-hidden="true" />
                <span>Acme</span>
              </ResponsiveHeaderBrand>

              <ResponsiveNavigationMenu
                aria-label="Header preview navigation"
                responsive={HEADER_NAV_RESPONSIVE}
              >
                <ResponsiveNavigationMenuMobileTrigger
                  render={<Button variant="outline" size="sm" />}
                >
                  <MenuIcon data-icon="inline-start" aria-hidden="true" />
                  Menu
                </ResponsiveNavigationMenuMobileTrigger>
                <ResponsiveNavigationMenuPanel>
                  <ResponsiveNavigationMenuHeader>
                    <ResponsiveNavigationMenuTitle>
                      Workspace Navigation
                    </ResponsiveNavigationMenuTitle>
                    <ResponsiveNavigationMenuDescription>
                      Adapts across Drawer, Sheet, and NavigationMenu Surfaces
                      with automatic Retraction Lock.
                    </ResponsiveNavigationMenuDescription>
                  </ResponsiveNavigationMenuHeader>
                  <ResponsiveNavigationMenuList indicator>
                    <ResponsiveNavigationMenuItem value="platform">
                      <ResponsiveNavigationMenuTrigger>
                        Platform
                      </ResponsiveNavigationMenuTrigger>
                      <ResponsiveNavigationMenuContent>
                        <div className="grid w-72 gap-2 p-2">
                          <DemoRouteLink
                            sectionId="overview"
                            activeSection={activeSection}
                            onSelectSection={handleSelectSection}
                          >
                            <span className="flex flex-col gap-0.5">
                              <span className="font-medium">Overview</span>
                              <span className="text-xs text-muted-foreground">
                                Overlay hero flow and morph-pill chrome
                              </span>
                            </span>
                          </DemoRouteLink>
                          <DemoRouteLink
                            sectionId="primitives"
                            activeSection={activeSection}
                            onSelectSection={handleSelectSection}
                          >
                            <span className="flex flex-col gap-0.5">
                              <span className="font-medium">Primitives</span>
                              <span className="text-xs text-muted-foreground">
                                Retraction Lock and fixed popup anchoring
                              </span>
                            </span>
                          </DemoRouteLink>
                        </div>
                      </ResponsiveNavigationMenuContent>
                    </ResponsiveNavigationMenuItem>
                    <ResponsiveNavigationMenuItem>
                      <DemoRouteLink
                        sectionId="features"
                        activeSection={activeSection}
                        onSelectSection={handleSelectSection}
                      >
                        Features
                      </DemoRouteLink>
                    </ResponsiveNavigationMenuItem>
                    <ResponsiveNavigationMenuItem>
                      <DemoRouteLink
                        sectionId="pricing"
                        activeSection={activeSection}
                        onSelectSection={handleSelectSection}
                      >
                        Pricing
                      </DemoRouteLink>
                    </ResponsiveNavigationMenuItem>
                  </ResponsiveNavigationMenuList>
                  <ResponsiveNavigationMenuFooter>
                    <Button
                      size="sm"
                      onClick={() => handleSelectSection("pricing")}
                    >
                      Get Started
                    </Button>
                  </ResponsiveNavigationMenuFooter>
                </ResponsiveNavigationMenuPanel>
              </ResponsiveNavigationMenu>

              <ResponsiveHeaderActions>
                <Button
                  size="sm"
                  onClick={() => handleSelectSection("pricing")}
                >
                  Start
                </Button>
              </ResponsiveHeaderActions>
            </ResponsiveHeaderBar>
          </ResponsiveHeader>

          <ResponsiveHeaderInset className="flex flex-col">
            <div
              data-preview-section="overview"
              className="flex flex-col gap-2 border-b border-border bg-muted/50 px-6 pt-20 pb-8"
            >
              <Badge variant="secondary" className="w-fit">
                Overlay Header Flow
              </Badge>
              <p className="text-base font-semibold tracking-tight text-foreground">
                Scroll this preview to morph the header
              </p>
              <p className="max-w-lg text-sm text-muted-foreground">
                Starts edge-to-edge and transparent over the hero, then morphs
                into a floating translucent glass pill with sm Header Density
                and a native Nav Indicator.
              </p>
            </div>

            <div className="flex flex-col gap-4 p-6">
              {PREVIEW_SECTIONS.map((section) => (
                <div
                  key={section.id}
                  data-preview-section={section.id}
                  className="flex flex-col gap-1.5 rounded-lg border border-border bg-card p-4"
                >
                  <Badge variant="outline" className="w-fit">
                    {section.badge}
                  </Badge>
                  <p className="text-sm font-medium text-foreground">
                    {section.title}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {section.description}
                  </p>
                </div>
              ))}
            </div>
          </ResponsiveHeaderInset>
        </div>
      </div>
    </ResponsiveHeaderProvider>
  )
}
