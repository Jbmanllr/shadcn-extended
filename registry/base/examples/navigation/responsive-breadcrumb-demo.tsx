"use client"

import {
  Fragment,
  useMemo,
  useState,
  type ComponentProps,
  type MouseEvent,
} from "react"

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
import { useResponsiveBreadcrumbCollapse } from "@/hooks/use-responsive-breadcrumb-collapse"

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
    onClick?.(event)
    if (event.defaultPrevented) {
      return
    }
    event.preventDefault()
    onNavigate?.(to)
  }

  return <a href={to} onClick={handleClick} {...props} />
}

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  md: "dropdown",
} as const

const HOOK_COLLAPSE = {
  base: 2,
  sm: 3,
  lg: Infinity,
} as const

const HOOK_NODES = [
  { key: "org", label: "Acme", path: "/acme" },
  { key: "cloud", label: "Cloud", path: "/acme/cloud" },
  { key: "clusters", label: "Clusters", path: "/acme/cloud/clusters" },
  { key: "prod", label: "us-east-1", path: "/acme/cloud/clusters/us-east-1" },
] as const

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

  const customSeparatorSegments = useMemo<
    readonly ResponsiveBreadcrumbSegment[]
  >(
    () => [
      {
        key: "root",
        label: "Workspace",
        render: <DemoRouterLink to="/workspace" onNavigate={setActivePath} />,
      },
      {
        key: "billing",
        label: "Billing (Restricted)",
        disabled: true,
      },
      {
        key: "tokens",
        label: "API Tokens",
        href: "/workspace/tokens",
      },
    ],
    [],
  )

  const hookCollapse = useResponsiveBreadcrumbCollapse(
    HOOK_NODES,
    HOOK_COLLAPSE,
  )

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium text-muted-foreground">
          Manual ellipsis &amp; segment menu (Drawer on phones, Sheet on
          tablets, Dropdown on desktop)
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
                  render={
                    <Button variant="ghost" size="xs" className="-mx-1" />
                  }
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
          Automatic Breakpoint collapsing (resize to fold middle items into an
          ellipsis menu)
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

      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium text-muted-foreground">
          Custom separator &amp; disabled segment
        </p>
        <ResponsiveBreadcrumb
          aria-label="Custom separator breadcrumb"
          responsive={THREE_WAY_RESPONSIVE}
        >
          <ResponsiveBreadcrumbList>
            <ResponsiveBreadcrumbItems
              collapse={Infinity}
              separator="/"
              items={customSeparatorSegments}
            />
          </ResponsiveBreadcrumbList>
        </ResponsiveBreadcrumb>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs font-medium text-muted-foreground">
            Direct hook (<code>useResponsiveBreadcrumbCollapse</code> —{" "}
            {hookCollapse.isCollapsed
              ? `${hookCollapse.collapsed.length} collapsed`
              : "expanded"}
            )
          </p>
        </div>
        <ResponsiveBreadcrumb
          aria-label="Hook-driven breadcrumb"
          responsive={THREE_WAY_RESPONSIVE}
        >
          <ResponsiveBreadcrumbList>
            {hookCollapse.head.map((item, index) => (
              <Fragment key={item.key}>
                {index > 0 ? <ResponsiveBreadcrumbSeparator /> : null}
                <ResponsiveBreadcrumbItem>
                  <ResponsiveBreadcrumbLink
                    render={
                      <DemoRouterLink
                        to={item.path}
                        onNavigate={setActivePath}
                      />
                    }
                  >
                    {item.label}
                  </ResponsiveBreadcrumbLink>
                </ResponsiveBreadcrumbItem>
              </Fragment>
            ))}
            {hookCollapse.isCollapsed ? (
              <>
                <ResponsiveBreadcrumbSeparator />
                <ResponsiveBreadcrumbItem>
                  <ResponsiveBreadcrumbMenu>
                    <ResponsiveBreadcrumbEllipsisTrigger aria-label="Show collapsed infrastructure nodes" />
                    <ResponsiveBreadcrumbMenuContent>
                      <ResponsiveBreadcrumbMenuGroup>
                        {hookCollapse.collapsed.map((item) => (
                          <ResponsiveBreadcrumbMenuItem
                            key={item.key}
                            render={
                              <DemoRouterLink
                                to={item.path}
                                onNavigate={setActivePath}
                              />
                            }
                          >
                            {item.label}
                          </ResponsiveBreadcrumbMenuItem>
                        ))}
                      </ResponsiveBreadcrumbMenuGroup>
                    </ResponsiveBreadcrumbMenuContent>
                  </ResponsiveBreadcrumbMenu>
                </ResponsiveBreadcrumbItem>
              </>
            ) : null}
            {hookCollapse.tail.map((item, index) => {
              const isLast = index === hookCollapse.tail.length - 1
              return (
                <Fragment key={item.key}>
                  <ResponsiveBreadcrumbSeparator />
                  <ResponsiveBreadcrumbItem>
                    {isLast ? (
                      <ResponsiveBreadcrumbPage>
                        {item.label}
                      </ResponsiveBreadcrumbPage>
                    ) : (
                      <ResponsiveBreadcrumbLink
                        render={
                          <DemoRouterLink
                            to={item.path}
                            onNavigate={setActivePath}
                          />
                        }
                      >
                        {item.label}
                      </ResponsiveBreadcrumbLink>
                    )}
                  </ResponsiveBreadcrumbItem>
                </Fragment>
              )
            })}
          </ResponsiveBreadcrumbList>
        </ResponsiveBreadcrumb>
      </div>

      <p className="text-xs text-muted-foreground">
        {`Active route: ${activePath}`}
      </p>
    </div>
  )
}
