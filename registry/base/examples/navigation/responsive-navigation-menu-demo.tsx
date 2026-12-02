"use client"

import {
  useState,
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
} from "react"
import { MenuIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  ResponsiveNavigationMenu,
  ResponsiveNavigationMenuContent,
  ResponsiveNavigationMenuDescription,
  ResponsiveNavigationMenuDrilldown,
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
    <ResponsiveNavigationMenuLink
      active={activeRoute === to}
      render={<DemoNavLink to={to} onNavigate={onNavigate} />}
    >
      {children}
    </ResponsiveNavigationMenuLink>
  )
}

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  md: "navigation-menu",
} as const

/**
 * Runnable demo showcasing `<ResponsiveNavigationMenu>` (Accordion) and
 * `<ResponsiveNavigationMenuDrilldown>` with top-level links, multi-level
 * nested mega-menus, and opt-in `Panel`/`Header`/`Footer` shells.
 */
export function ResponsiveNavigationMenuDemo() {
  const [activeRoute, setActiveRoute] = useState("/pricing")

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <p className="text-xs font-medium text-muted-foreground">
          Accordion root (Drawer &lt; sm, Sheet sm–md, NavigationMenu &gt;= md)
        </p>
        <ResponsiveNavigationMenu
          aria-label="Primary navigation"
          responsive={THREE_WAY_RESPONSIVE}
        >
          <ResponsiveNavigationMenuMobileTrigger
            render={<Button variant="outline" size="sm" />}
          >
            <MenuIcon data-icon="inline-start" aria-hidden="true" />
            Accordion Menu
          </ResponsiveNavigationMenuMobileTrigger>
          <ResponsiveNavigationMenuPanel>
            <ResponsiveNavigationMenuHeader>
              <ResponsiveNavigationMenuTitle>
                Workspace Navigation
              </ResponsiveNavigationMenuTitle>
              <ResponsiveNavigationMenuDescription>
                Explore product areas, guides, and pricing.
              </ResponsiveNavigationMenuDescription>
            </ResponsiveNavigationMenuHeader>
            <ResponsiveNavigationMenuList>
              <ResponsiveNavigationMenuItem value="products">
                <ResponsiveNavigationMenuTrigger>
                  Products
                </ResponsiveNavigationMenuTrigger>
                <ResponsiveNavigationMenuContent>
                  <div className="grid w-80 gap-2 p-2">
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
                    <ResponsiveNavigationMenu aria-label="Platform tools">
                      <ResponsiveNavigationMenuList>
                        <ResponsiveNavigationMenuItem value="sdk">
                          <ResponsiveNavigationMenuTrigger>
                            Developer SDKs
                          </ResponsiveNavigationMenuTrigger>
                          <ResponsiveNavigationMenuContent>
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
                          </ResponsiveNavigationMenuContent>
                        </ResponsiveNavigationMenuItem>
                      </ResponsiveNavigationMenuList>
                    </ResponsiveNavigationMenu>
                  </div>
                </ResponsiveNavigationMenuContent>
              </ResponsiveNavigationMenuItem>
              <ResponsiveNavigationMenuItem>
                <DemoMenuRouteLink
                  to="/pricing"
                  activeRoute={activeRoute}
                  onNavigate={setActiveRoute}
                >
                  Pricing
                </DemoMenuRouteLink>
              </ResponsiveNavigationMenuItem>
            </ResponsiveNavigationMenuList>
            <ResponsiveNavigationMenuFooter>
              <Button variant="default" size="sm">
                Start Free Trial
              </Button>
            </ResponsiveNavigationMenuFooter>
          </ResponsiveNavigationMenuPanel>
        </ResponsiveNavigationMenu>
      </div>

      <div className="flex flex-col gap-3">
        <p className="text-xs font-medium text-muted-foreground">
          Drilldown root (nested Drawers on Drawer, single-portal drill-down on
          Sheet)
        </p>
        <ResponsiveNavigationMenuDrilldown
          aria-label="Drilldown navigation"
          responsive={THREE_WAY_RESPONSIVE}
        >
          <ResponsiveNavigationMenuMobileTrigger
            render={<Button variant="outline" size="sm" />}
          >
            <MenuIcon data-icon="inline-start" aria-hidden="true" />
            Drilldown Menu
          </ResponsiveNavigationMenuMobileTrigger>
          <ResponsiveNavigationMenuPanel>
            <ResponsiveNavigationMenuHeader>
              <ResponsiveNavigationMenuTitle>
                Catalog Drilldown
              </ResponsiveNavigationMenuTitle>
              <ResponsiveNavigationMenuDescription>
                Multi-level nested navigation panels.
              </ResponsiveNavigationMenuDescription>
            </ResponsiveNavigationMenuHeader>
            <ResponsiveNavigationMenuList>
              <ResponsiveNavigationMenuItem value="resources">
                <ResponsiveNavigationMenuTrigger>
                  Resources
                </ResponsiveNavigationMenuTrigger>
                <ResponsiveNavigationMenuContent>
                  <div className="flex w-80 flex-col gap-2 p-2">
                    <DemoMenuRouteLink
                      to="/docs"
                      activeRoute={activeRoute}
                      onNavigate={setActiveRoute}
                    >
                      Documentation
                    </DemoMenuRouteLink>
                    <ResponsiveNavigationMenuDrilldown aria-label="Component guides">
                      <ResponsiveNavigationMenuList>
                        <ResponsiveNavigationMenuItem value="components">
                          <ResponsiveNavigationMenuTrigger>
                            Components
                          </ResponsiveNavigationMenuTrigger>
                          <ResponsiveNavigationMenuContent>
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
                          </ResponsiveNavigationMenuContent>
                        </ResponsiveNavigationMenuItem>
                      </ResponsiveNavigationMenuList>
                    </ResponsiveNavigationMenuDrilldown>
                  </div>
                </ResponsiveNavigationMenuContent>
              </ResponsiveNavigationMenuItem>
              <ResponsiveNavigationMenuItem>
                <DemoMenuRouteLink
                  to="/changelog"
                  activeRoute={activeRoute}
                  onNavigate={setActiveRoute}
                >
                  Changelog
                </DemoMenuRouteLink>
              </ResponsiveNavigationMenuItem>
            </ResponsiveNavigationMenuList>
            <ResponsiveNavigationMenuFooter>
              <Button variant="secondary" size="sm">
                Contact Sales
              </Button>
            </ResponsiveNavigationMenuFooter>
          </ResponsiveNavigationMenuPanel>
        </ResponsiveNavigationMenuDrilldown>
      </div>

      <p className="text-xs text-muted-foreground">
        Active route: <span className="font-medium">{activeRoute}</span>
      </p>
    </div>
  )
}
