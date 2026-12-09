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
  SysthemeNavigationMenu,
  SysthemeNavigationMenuContent,
  SysthemeNavigationMenuDescription,
  SysthemeNavigationMenuDrilldown,
  SysthemeNavigationMenuFooter,
  SysthemeNavigationMenuHeader,
  SysthemeNavigationMenuIndicator,
  SysthemeNavigationMenuItem,
  SysthemeNavigationMenuLink,
  SysthemeNavigationMenuList,
  SysthemeNavigationMenuMobileTrigger,
  SysthemeNavigationMenuPanel,
  SysthemeNavigationMenuPositioner,
  SysthemeNavigationMenuTitle,
  SysthemeNavigationMenuTrigger,
} from "@/components/ui/systheme-navigation-menu"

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
    <SysthemeNavigationMenuLink
      active={activeRoute === to}
      render={<DemoNavLink to={to} onNavigate={onNavigate} />}
    >
      {children}
    </SysthemeNavigationMenuLink>
  )
}

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  md: "navigation-menu",
} as const

export function SysthemeNavigationMenuDemo() {
  const [activeRoute, setActiveRoute] = useState("/pricing")

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <p className="text-xs font-medium text-muted-foreground">
          Accordion layout (Drawer on phones, Sheet on tablets, NavigationMenu
          on desktop)
        </p>
        <SysthemeNavigationMenu
          aria-label="Workspace"
          sheetSurface={sheetSurface}
          responsive={THREE_WAY_RESPONSIVE}
        >
          <SysthemeNavigationMenuMobileTrigger
            render={<Button variant="outline" size="sm" />}
          >
            <MenuIcon data-icon="inline-start" aria-hidden="true" />
            Accordion Menu
          </SysthemeNavigationMenuMobileTrigger>
          <SysthemeNavigationMenuPanel>
            <SysthemeNavigationMenuHeader>
              <SysthemeNavigationMenuTitle>
                Workspace Navigation
              </SysthemeNavigationMenuTitle>
              <SysthemeNavigationMenuDescription>
                Explore product areas, guides, and pricing.
              </SysthemeNavigationMenuDescription>
            </SysthemeNavigationMenuHeader>
            <SysthemeNavigationMenuList indicator>
              <SysthemeNavigationMenuItem value="products">
                <SysthemeNavigationMenuTrigger>
                  Products
                </SysthemeNavigationMenuTrigger>
                <SysthemeNavigationMenuIndicator />
                <SysthemeNavigationMenuContent>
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
                    <SysthemeNavigationMenu aria-label="Platform tools">
                      <SysthemeNavigationMenuList>
                        <SysthemeNavigationMenuItem value="sdk">
                          <SysthemeNavigationMenuTrigger>
                            Developer SDKs
                          </SysthemeNavigationMenuTrigger>
                          <SysthemeNavigationMenuContent>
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
                          </SysthemeNavigationMenuContent>
                        </SysthemeNavigationMenuItem>
                      </SysthemeNavigationMenuList>
                    </SysthemeNavigationMenu>
                  </div>
                </SysthemeNavigationMenuContent>
              </SysthemeNavigationMenuItem>
              <SysthemeNavigationMenuItem>
                <DemoMenuRouteLink
                  to="/pricing"
                  activeRoute={activeRoute}
                  onNavigate={setActiveRoute}
                >
                  Pricing
                </DemoMenuRouteLink>
              </SysthemeNavigationMenuItem>
            </SysthemeNavigationMenuList>
            <SysthemeNavigationMenuFooter>
              <Button variant="default" size="sm">
                Start Free Trial
              </Button>
            </SysthemeNavigationMenuFooter>
          </SysthemeNavigationMenuPanel>
          <SysthemeNavigationMenuPositioner align="start" sideOffset={8} />
        </SysthemeNavigationMenu>
      </div>

      <div className="flex flex-col gap-3">
        <p className="text-xs font-medium text-muted-foreground">
          Drilldown layout (nested Drawers on phones, single-portal drill-down
          on tablets)
        </p>
        <SysthemeNavigationMenuDrilldown
          aria-label="Catalog"
          sheetSurface={sheetSurface}
          responsive={THREE_WAY_RESPONSIVE}
        >
          <SysthemeNavigationMenuMobileTrigger
            render={<Button variant="outline" size="sm" />}
          >
            <MenuIcon data-icon="inline-start" aria-hidden="true" />
            Drilldown Menu
          </SysthemeNavigationMenuMobileTrigger>
          <SysthemeNavigationMenuPanel>
            <SysthemeNavigationMenuHeader>
              <SysthemeNavigationMenuTitle>
                Catalog Drilldown
              </SysthemeNavigationMenuTitle>
              <SysthemeNavigationMenuDescription>
                Multi-level nested navigation panels.
              </SysthemeNavigationMenuDescription>
            </SysthemeNavigationMenuHeader>
            <SysthemeNavigationMenuList>
              <SysthemeNavigationMenuItem value="resources">
                <SysthemeNavigationMenuTrigger>
                  Resources
                </SysthemeNavigationMenuTrigger>
                <SysthemeNavigationMenuContent>
                  <div className="flex w-full flex-col gap-2 p-2 md:w-80">
                    <DemoMenuRouteLink
                      to="/docs"
                      activeRoute={activeRoute}
                      onNavigate={setActiveRoute}
                    >
                      Documentation
                    </DemoMenuRouteLink>
                    <SysthemeNavigationMenuDrilldown aria-label="Component guides">
                      <SysthemeNavigationMenuList>
                        <SysthemeNavigationMenuItem value="components">
                          <SysthemeNavigationMenuTrigger>
                            Components
                          </SysthemeNavigationMenuTrigger>
                          <SysthemeNavigationMenuContent>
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
                          </SysthemeNavigationMenuContent>
                        </SysthemeNavigationMenuItem>
                      </SysthemeNavigationMenuList>
                    </SysthemeNavigationMenuDrilldown>
                  </div>
                </SysthemeNavigationMenuContent>
              </SysthemeNavigationMenuItem>
              <SysthemeNavigationMenuItem>
                <DemoMenuRouteLink
                  to="/changelog"
                  activeRoute={activeRoute}
                  onNavigate={setActiveRoute}
                >
                  Changelog
                </DemoMenuRouteLink>
              </SysthemeNavigationMenuItem>
            </SysthemeNavigationMenuList>
            <SysthemeNavigationMenuFooter>
              <Button variant="secondary" size="sm">
                Contact Sales
              </Button>
            </SysthemeNavigationMenuFooter>
          </SysthemeNavigationMenuPanel>
        </SysthemeNavigationMenuDrilldown>
      </div>

      <div className="flex flex-col gap-3">
        <p className="text-xs font-medium text-muted-foreground">
          Vertical orientation (stacked items on desktop with custom positioner
          viewport)
        </p>
        <SysthemeNavigationMenu
          aria-label="Vertical sections"
          orientation="vertical"
          sheetSurface={sheetSurface}
          responsive={THREE_WAY_RESPONSIVE}
          className="md:max-w-56"
        >
          <SysthemeNavigationMenuMobileTrigger
            render={<Button variant="outline" size="sm" />}
          >
            <MenuIcon data-icon="inline-start" aria-hidden="true" />
            Vertical Menu
          </SysthemeNavigationMenuMobileTrigger>
          <SysthemeNavigationMenuPanel>
            <SysthemeNavigationMenuList>
              <SysthemeNavigationMenuItem value="guides">
                <SysthemeNavigationMenuTrigger>
                  Guides
                </SysthemeNavigationMenuTrigger>
                <SysthemeNavigationMenuContent>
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
                </SysthemeNavigationMenuContent>
              </SysthemeNavigationMenuItem>
              <SysthemeNavigationMenuItem>
                <DemoMenuRouteLink
                  to="/guides/accessibility"
                  activeRoute={activeRoute}
                  onNavigate={setActiveRoute}
                >
                  Accessibility
                </DemoMenuRouteLink>
              </SysthemeNavigationMenuItem>
            </SysthemeNavigationMenuList>
          </SysthemeNavigationMenuPanel>
          <SysthemeNavigationMenuPositioner side="right" align="start" />
        </SysthemeNavigationMenu>
      </div>

      <p className="text-xs text-muted-foreground">
        Active route: <span className="font-medium">{activeRoute}</span>
      </p>
    </div>
  )
}
