"use client"

import {
  useState,
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
} from "react"
import { MenuIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  AdaptiveNavigationMenu,
  AdaptiveNavigationMenuContent,
  AdaptiveNavigationMenuDescription,
  AdaptiveNavigationMenuDrilldown,
  AdaptiveNavigationMenuFooter,
  AdaptiveNavigationMenuHeader,
  AdaptiveNavigationMenuIndicator,
  AdaptiveNavigationMenuItem,
  AdaptiveNavigationMenuLink,
  AdaptiveNavigationMenuList,
  AdaptiveNavigationMenuMobileTrigger,
  AdaptiveNavigationMenuPanel,
  AdaptiveNavigationMenuPositioner,
  AdaptiveNavigationMenuTitle,
  AdaptiveNavigationMenuTrigger,
} from "@/components/ui/adaptive-navigation-menu"

interface DemoNavLinkProps extends ComponentProps<"a"> {
  readonly to: string
  readonly onNavigate: (destination: string) => void
}

function DemoNavLink({ to, onNavigate, onClick, ...props }: DemoNavLinkProps) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event)
    if (event.defaultPrevented) {
      return
    }
    event.preventDefault()
    onNavigate(to)
  }

  return <a href={to} onClick={handleClick} {...props} />
}

interface DemoMenuRouteLinkProps {
  readonly to: string
  readonly activeRoute: string
  readonly onNavigate: (destination: string) => void
  readonly children: ReactNode
}

function DemoMenuRouteLink({
  to,
  activeRoute,
  onNavigate,
  children,
}: DemoMenuRouteLinkProps) {
  return (
    <AdaptiveNavigationMenuLink
      active={activeRoute === to}
      render={<DemoNavLink to={to} onNavigate={onNavigate} />}
    >
      {children}
    </AdaptiveNavigationMenuLink>
  )
}

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  md: "navigation-menu",
} as const

export function AdaptiveNavigationMenuDemo() {
  const [activeRoute, setActiveRoute] = useState("/pricing")

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <p className="text-xs font-medium text-muted-foreground">
          Accordion layout (Drawer on phones, Sheet on tablets, NavigationMenu
          on desktop)
        </p>
        <AdaptiveNavigationMenu
          aria-label="Workspace"
          sheetSurface={sheetSurface}
          responsive={THREE_WAY_RESPONSIVE}
        >
          <AdaptiveNavigationMenuMobileTrigger
            render={<Button variant="outline" size="sm" />}
          >
            <MenuIcon data-icon="inline-start" aria-hidden="true" />
            Accordion Menu
          </AdaptiveNavigationMenuMobileTrigger>
          <AdaptiveNavigationMenuPanel>
            <AdaptiveNavigationMenuHeader>
              <AdaptiveNavigationMenuTitle>
                Workspace Navigation
              </AdaptiveNavigationMenuTitle>
              <AdaptiveNavigationMenuDescription>
                Explore product areas, guides, and pricing.
              </AdaptiveNavigationMenuDescription>
            </AdaptiveNavigationMenuHeader>
            <AdaptiveNavigationMenuList indicator>
              <AdaptiveNavigationMenuItem value="products">
                <AdaptiveNavigationMenuTrigger>
                  Products
                </AdaptiveNavigationMenuTrigger>
                <AdaptiveNavigationMenuIndicator />
                <AdaptiveNavigationMenuContent>
                  <div className="grid w-full gap-2 p-2 md:w-80">
                    <DemoMenuRouteLink
                      to="/products/analytics"
                      activeRoute={activeRoute}
                      onNavigate={setActiveRoute}
                    >
                      <span className="flex flex-col gap-0.5">
                        <span className="font-medium">Analytics</span>
                        <span className="text-xs text-muted-foreground">
                          Real-time funnels and cohort metrics
                        </span>
                      </span>
                    </DemoMenuRouteLink>
                    <AdaptiveNavigationMenu aria-label="Platform tools">
                      <AdaptiveNavigationMenuList>
                        <AdaptiveNavigationMenuItem value="sdk">
                          <AdaptiveNavigationMenuTrigger>
                            Developer SDKs
                          </AdaptiveNavigationMenuTrigger>
                          <AdaptiveNavigationMenuContent>
                            <div className="flex flex-col gap-1 p-1">
                              <DemoMenuRouteLink
                                to="/products/sdk/react"
                                activeRoute={activeRoute}
                                onNavigate={setActiveRoute}
                              >
                                React SDK
                              </DemoMenuRouteLink>
                              <DemoMenuRouteLink
                                to="/products/sdk/cli"
                                activeRoute={activeRoute}
                                onNavigate={setActiveRoute}
                              >
                                CLI Tools
                              </DemoMenuRouteLink>
                            </div>
                          </AdaptiveNavigationMenuContent>
                        </AdaptiveNavigationMenuItem>
                      </AdaptiveNavigationMenuList>
                    </AdaptiveNavigationMenu>
                  </div>
                </AdaptiveNavigationMenuContent>
              </AdaptiveNavigationMenuItem>
              <AdaptiveNavigationMenuItem>
                <DemoMenuRouteLink
                  to="/pricing"
                  activeRoute={activeRoute}
                  onNavigate={setActiveRoute}
                >
                  Pricing
                </DemoMenuRouteLink>
              </AdaptiveNavigationMenuItem>
            </AdaptiveNavigationMenuList>
            <AdaptiveNavigationMenuFooter>
              <Button variant="default" size="sm">
                Start Free Trial
              </Button>
            </AdaptiveNavigationMenuFooter>
          </AdaptiveNavigationMenuPanel>
          <AdaptiveNavigationMenuPositioner align="start" sideOffset={8} />
        </AdaptiveNavigationMenu>
      </div>

      <div className="flex flex-col gap-3">
        <p className="text-xs font-medium text-muted-foreground">
          Drilldown layout (nested Drawers on phones, single-portal drill-down
          on tablets)
        </p>
        <AdaptiveNavigationMenuDrilldown
          aria-label="Catalog"
          sheetSurface={sheetSurface}
          responsive={THREE_WAY_RESPONSIVE}
        >
          <AdaptiveNavigationMenuMobileTrigger
            render={<Button variant="outline" size="sm" />}
          >
            <MenuIcon data-icon="inline-start" aria-hidden="true" />
            Drilldown Menu
          </AdaptiveNavigationMenuMobileTrigger>
          <AdaptiveNavigationMenuPanel>
            <AdaptiveNavigationMenuHeader>
              <AdaptiveNavigationMenuTitle>
                Catalog Drilldown
              </AdaptiveNavigationMenuTitle>
              <AdaptiveNavigationMenuDescription>
                Multi-level nested navigation panels.
              </AdaptiveNavigationMenuDescription>
            </AdaptiveNavigationMenuHeader>
            <AdaptiveNavigationMenuList>
              <AdaptiveNavigationMenuItem value="resources">
                <AdaptiveNavigationMenuTrigger>
                  Resources
                </AdaptiveNavigationMenuTrigger>
                <AdaptiveNavigationMenuContent>
                  <div className="flex w-full flex-col gap-2 p-2 md:w-80">
                    <DemoMenuRouteLink
                      to="/docs"
                      activeRoute={activeRoute}
                      onNavigate={setActiveRoute}
                    >
                      Documentation
                    </DemoMenuRouteLink>
                    <AdaptiveNavigationMenuDrilldown aria-label="Component guides">
                      <AdaptiveNavigationMenuList>
                        <AdaptiveNavigationMenuItem value="components">
                          <AdaptiveNavigationMenuTrigger>
                            Components
                          </AdaptiveNavigationMenuTrigger>
                          <AdaptiveNavigationMenuContent>
                            <div className="flex flex-col gap-1 p-1">
                              <DemoMenuRouteLink
                                to="/docs/components/overlays"
                                activeRoute={activeRoute}
                                onNavigate={setActiveRoute}
                              >
                                Overlays
                              </DemoMenuRouteLink>
                              <DemoMenuRouteLink
                                to="/docs/components/navigation"
                                activeRoute={activeRoute}
                                onNavigate={setActiveRoute}
                              >
                                Navigation
                              </DemoMenuRouteLink>
                            </div>
                          </AdaptiveNavigationMenuContent>
                        </AdaptiveNavigationMenuItem>
                      </AdaptiveNavigationMenuList>
                    </AdaptiveNavigationMenuDrilldown>
                  </div>
                </AdaptiveNavigationMenuContent>
              </AdaptiveNavigationMenuItem>
              <AdaptiveNavigationMenuItem>
                <DemoMenuRouteLink
                  to="/changelog"
                  activeRoute={activeRoute}
                  onNavigate={setActiveRoute}
                >
                  Changelog
                </DemoMenuRouteLink>
              </AdaptiveNavigationMenuItem>
            </AdaptiveNavigationMenuList>
            <AdaptiveNavigationMenuFooter>
              <Button variant="secondary" size="sm">
                Contact Sales
              </Button>
            </AdaptiveNavigationMenuFooter>
          </AdaptiveNavigationMenuPanel>
        </AdaptiveNavigationMenuDrilldown>
      </div>

      <div className="flex flex-col gap-3">
        <p className="text-xs font-medium text-muted-foreground">
          Vertical orientation (stacked items on desktop with custom positioner
          viewport)
        </p>
        <AdaptiveNavigationMenu
          aria-label="Vertical sections"
          orientation="vertical"
          sheetSurface={sheetSurface}
          responsive={THREE_WAY_RESPONSIVE}
          className="md:max-w-56"
        >
          <AdaptiveNavigationMenuMobileTrigger
            render={<Button variant="outline" size="sm" />}
          >
            <MenuIcon data-icon="inline-start" aria-hidden="true" />
            Vertical Menu
          </AdaptiveNavigationMenuMobileTrigger>
          <AdaptiveNavigationMenuPanel>
            <AdaptiveNavigationMenuList>
              <AdaptiveNavigationMenuItem value="guides">
                <AdaptiveNavigationMenuTrigger>
                  Guides
                </AdaptiveNavigationMenuTrigger>
                <AdaptiveNavigationMenuContent>
                  <div className="flex w-full flex-col gap-1 p-2 md:w-64">
                    <DemoMenuRouteLink
                      to="/guides/getting-started"
                      activeRoute={activeRoute}
                      onNavigate={setActiveRoute}
                    >
                      Getting Started
                    </DemoMenuRouteLink>
                    <DemoMenuRouteLink
                      to="/guides/theming"
                      activeRoute={activeRoute}
                      onNavigate={setActiveRoute}
                    >
                      Theming
                    </DemoMenuRouteLink>
                  </div>
                </AdaptiveNavigationMenuContent>
              </AdaptiveNavigationMenuItem>
              <AdaptiveNavigationMenuItem>
                <DemoMenuRouteLink
                  to="/guides/accessibility"
                  activeRoute={activeRoute}
                  onNavigate={setActiveRoute}
                >
                  Accessibility
                </DemoMenuRouteLink>
              </AdaptiveNavigationMenuItem>
            </AdaptiveNavigationMenuList>
          </AdaptiveNavigationMenuPanel>
          <AdaptiveNavigationMenuPositioner side="right" align="start" />
        </AdaptiveNavigationMenu>
      </div>

      <p className="text-xs text-muted-foreground">
        Active route: <span className="font-medium">{activeRoute}</span>
      </p>
    </div>
  )
}
