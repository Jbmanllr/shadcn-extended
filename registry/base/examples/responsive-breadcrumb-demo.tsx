"use client"

import { useMemo, useState, type ComponentProps, type MouseEvent } from "react"

import { Button } from "@/components/ui/button"
import {
  ResponsiveBreadcrumb,
  ResponsiveBreadcrumbEllipsisTrigger,
  ResponsiveBreadcrumbItem,
  ResponsiveBreadcrumbItems,
  ResponsiveBreadcrumbLink,
  ResponsiveBreadcrumbList,
  ResponsiveBreadcrumbMenu,
  ResponsiveBreadcrumbMenuClose,
  ResponsiveBreadcrumbMenuContent,
  ResponsiveBreadcrumbMenuDescription,
  ResponsiveBreadcrumbMenuFooter,
  ResponsiveBreadcrumbMenuGroup,
  ResponsiveBreadcrumbMenuHeader,
  ResponsiveBreadcrumbMenuItem,
  ResponsiveBreadcrumbMenuLabel,
  ResponsiveBreadcrumbMenuSeparator,
  ResponsiveBreadcrumbMenuTitle,
  ResponsiveBreadcrumbMenuTrigger,
  ResponsiveBreadcrumbPage,
  ResponsiveBreadcrumbSeparator,
  type ResponsiveBreadcrumbSegment,
} from "@/components/ui/responsive-breadcrumb"

interface DemoRouterLinkProps extends ComponentProps<"a"> {
  readonly to: string
  readonly onNavigate?: ((destination: string) => void) | undefined
}

function DemoRouterLink({
  to,
  onNavigate,
  onClick,
  ...props
}: DemoRouterLinkProps) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    onClick?.(event)
    onNavigate?.(to)
  }

  return <a href={to} onClick={handleClick} {...props} />
}

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  md: "dropdown",
} as const

/**
 * Runnable demo showcasing manual 3-way `ResponsiveBreadcrumb` ellipsis and
 * inline segment menus alongside declarative Breakpoint-driven
 * `ResponsiveBreadcrumbItems` collapsing with router `<Link>` `render` parity.
 */
export function ResponsiveBreadcrumbDemo() {
  const [activePath, setActivePath] = useState(
    "/workspace/engineering/frontend/components",
  )

  const declarativeSegments = useMemo<readonly ResponsiveBreadcrumbSegment[]>(
    () => [
      {
        key: "home",
        label: "Home",
        render: <DemoRouterLink to="/home" onNavigate={setActivePath} />,
      },
      {
        key: "workspace",
        label: "Workspace",
        render: <DemoRouterLink to="/workspace" onNavigate={setActivePath} />,
      },
      {
        key: "engineering",
        label: "Engineering",
        render: (
          <DemoRouterLink
            to="/workspace/engineering"
            onNavigate={setActivePath}
          />
        ),
      },
      {
        key: "frontend",
        label: "Frontend",
        render: (
          <DemoRouterLink
            to="/workspace/engineering/frontend"
            onNavigate={setActivePath}
          />
        ),
      },
      {
        key: "components",
        label: "Components",
        href: "/workspace/engineering/frontend/components",
      },
    ],
    [],
  )

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium text-muted-foreground">
          Manual ellipsis &amp; segment menu (Drawer &lt; sm, Sheet sm–md,
          Dropdown &gt;= md)
        </p>
        <ResponsiveBreadcrumb
          aria-label="Manual breadcrumb"
          responsive={THREE_WAY_RESPONSIVE}
        >
          <ResponsiveBreadcrumbList>
            <ResponsiveBreadcrumbItem>
              <ResponsiveBreadcrumbLink
                render={
                  <DemoRouterLink to="/home" onNavigate={setActivePath} />
                }
              >
                Home
              </ResponsiveBreadcrumbLink>
            </ResponsiveBreadcrumbItem>
            <ResponsiveBreadcrumbSeparator />
            <ResponsiveBreadcrumbItem>
              <ResponsiveBreadcrumbMenu>
                <ResponsiveBreadcrumbEllipsisTrigger />
                <ResponsiveBreadcrumbMenuContent>
                  <ResponsiveBreadcrumbMenuHeader>
                    <ResponsiveBreadcrumbMenuTitle>
                      Parent sections
                    </ResponsiveBreadcrumbMenuTitle>
                    <ResponsiveBreadcrumbMenuDescription>
                      Jump to a parent path in the documentation tree.
                    </ResponsiveBreadcrumbMenuDescription>
                  </ResponsiveBreadcrumbMenuHeader>
                  <ResponsiveBreadcrumbMenuGroup>
                    <ResponsiveBreadcrumbMenuLabel>
                      Documentation
                    </ResponsiveBreadcrumbMenuLabel>
                    <ResponsiveBreadcrumbMenuItem
                      render={
                        <DemoRouterLink to="/docs" onNavigate={setActivePath} />
                      }
                    >
                      Documentation
                    </ResponsiveBreadcrumbMenuItem>
                    <ResponsiveBreadcrumbMenuItem
                      render={
                        <DemoRouterLink
                          to="/docs/themes"
                          onNavigate={setActivePath}
                        />
                      }
                    >
                      Themes
                    </ResponsiveBreadcrumbMenuItem>
                  </ResponsiveBreadcrumbMenuGroup>
                  <ResponsiveBreadcrumbMenuSeparator />
                  <ResponsiveBreadcrumbMenuFooter>
                    <ResponsiveBreadcrumbMenuClose
                      render={<Button variant="outline" />}
                    >
                      Cancel
                    </ResponsiveBreadcrumbMenuClose>
                  </ResponsiveBreadcrumbMenuFooter>
                </ResponsiveBreadcrumbMenuContent>
              </ResponsiveBreadcrumbMenu>
            </ResponsiveBreadcrumbItem>
            <ResponsiveBreadcrumbSeparator />
            <ResponsiveBreadcrumbItem>
              <ResponsiveBreadcrumbMenu>
                <ResponsiveBreadcrumbMenuTrigger
                  render={<Button variant="ghost" size="sm" />}
                >
                  Components
                </ResponsiveBreadcrumbMenuTrigger>
                <ResponsiveBreadcrumbMenuContent>
                  <ResponsiveBreadcrumbMenuGroup>
                    <ResponsiveBreadcrumbMenuItem
                      render={
                        <DemoRouterLink
                          to="/components/breadcrumb"
                          onNavigate={setActivePath}
                        />
                      }
                    >
                      Breadcrumb
                    </ResponsiveBreadcrumbMenuItem>
                    <ResponsiveBreadcrumbMenuItem
                      render={
                        <DemoRouterLink
                          to="/components/dropdown-menu"
                          onNavigate={setActivePath}
                        />
                      }
                    >
                      Dropdown Menu
                    </ResponsiveBreadcrumbMenuItem>
                  </ResponsiveBreadcrumbMenuGroup>
                </ResponsiveBreadcrumbMenuContent>
              </ResponsiveBreadcrumbMenu>
            </ResponsiveBreadcrumbItem>
            <ResponsiveBreadcrumbSeparator />
            <ResponsiveBreadcrumbItem>
              <ResponsiveBreadcrumbPage>
                <span className="block max-w-36 truncate sm:max-w-none">
                  Responsive Breadcrumb
                </span>
              </ResponsiveBreadcrumbPage>
            </ResponsiveBreadcrumbItem>
          </ResponsiveBreadcrumbList>
        </ResponsiveBreadcrumb>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium text-muted-foreground">
          Declarative Breakpoint-driven collapsing (base: 2, sm: 3, lg:
          Infinity)
        </p>
        <ResponsiveBreadcrumb
          aria-label="Declarative breadcrumb"
          responsive={THREE_WAY_RESPONSIVE}
        >
          <ResponsiveBreadcrumbList>
            <ResponsiveBreadcrumbItems items={declarativeSegments} />
          </ResponsiveBreadcrumbList>
        </ResponsiveBreadcrumb>
      </div>

      <p
        data-testid="active-breadcrumb-path"
        className="text-xs text-muted-foreground"
      >
        {`Active route: ${activePath}`}
      </p>
    </div>
  )
}
