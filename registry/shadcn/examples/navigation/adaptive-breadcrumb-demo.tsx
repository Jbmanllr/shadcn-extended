"use client"

import {
  Fragment,
  useMemo,
  useState,
  type ComponentProps,
  type MouseEvent,
} from "react"

import { actionSheetSheetSurface } from "@/components/ui/action-sheet-sheet-surface"
import { Button } from "@/components/ui/button"
import {
  AdaptiveBreadcrumb,
  AdaptiveBreadcrumbEllipsisTrigger,
  AdaptiveBreadcrumbItem,
  AdaptiveBreadcrumbItems,
  AdaptiveBreadcrumbLink,
  AdaptiveBreadcrumbList,
  AdaptiveBreadcrumbMenu,
  AdaptiveBreadcrumbMenuClose,
  AdaptiveBreadcrumbMenuContent,
  AdaptiveBreadcrumbMenuDescription,
  AdaptiveBreadcrumbMenuFooter,
  AdaptiveBreadcrumbMenuGroup,
  AdaptiveBreadcrumbMenuHeader,
  AdaptiveBreadcrumbMenuItem,
  AdaptiveBreadcrumbMenuLabel,
  AdaptiveBreadcrumbMenuSeparator,
  AdaptiveBreadcrumbMenuTitle,
  AdaptiveBreadcrumbMenuTrigger,
  AdaptiveBreadcrumbPage,
  AdaptiveBreadcrumbSeparator,
  type AdaptiveBreadcrumbSegment,
} from "@/components/ui/adaptive-breadcrumb"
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

export function AdaptiveBreadcrumbDemo() {
  const [activePath, setActivePath] = useState(
    "/workspace/engineering/frontend/components",
  )

  const declarativeSegments = useMemo<readonly AdaptiveBreadcrumbSegment[]>(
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

  const customSeparatorSegments = useMemo<readonly AdaptiveBreadcrumbSegment[]>(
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
        <AdaptiveBreadcrumb
          aria-label="Manual breadcrumb"
          responsive={THREE_WAY_RESPONSIVE}
          sheetSurface={actionSheetSheetSurface}
        >
          <AdaptiveBreadcrumbList>
            <AdaptiveBreadcrumbItem>
              <AdaptiveBreadcrumbLink
                render={
                  <DemoRouterLink to="/home" onNavigate={setActivePath} />
                }
              >
                Home
              </AdaptiveBreadcrumbLink>
            </AdaptiveBreadcrumbItem>
            <AdaptiveBreadcrumbSeparator />
            <AdaptiveBreadcrumbItem>
              <AdaptiveBreadcrumbMenu>
                <AdaptiveBreadcrumbEllipsisTrigger />
                <AdaptiveBreadcrumbMenuContent>
                  <AdaptiveBreadcrumbMenuHeader>
                    <AdaptiveBreadcrumbMenuTitle>
                      Parent sections
                    </AdaptiveBreadcrumbMenuTitle>
                    <AdaptiveBreadcrumbMenuDescription>
                      Jump to a parent path in the documentation tree.
                    </AdaptiveBreadcrumbMenuDescription>
                  </AdaptiveBreadcrumbMenuHeader>
                  <AdaptiveBreadcrumbMenuGroup>
                    <AdaptiveBreadcrumbMenuLabel>
                      Documentation
                    </AdaptiveBreadcrumbMenuLabel>
                    <AdaptiveBreadcrumbMenuItem
                      render={
                        <DemoRouterLink to="/docs" onNavigate={setActivePath} />
                      }
                    >
                      Documentation
                    </AdaptiveBreadcrumbMenuItem>
                    <AdaptiveBreadcrumbMenuItem
                      render={
                        <DemoRouterLink
                          to="/docs/themes"
                          onNavigate={setActivePath}
                        />
                      }
                    >
                      Themes
                    </AdaptiveBreadcrumbMenuItem>
                  </AdaptiveBreadcrumbMenuGroup>
                  <AdaptiveBreadcrumbMenuSeparator />
                  <AdaptiveBreadcrumbMenuFooter>
                    <AdaptiveBreadcrumbMenuClose
                      render={<Button variant="outline" />}
                    >
                      Cancel
                    </AdaptiveBreadcrumbMenuClose>
                  </AdaptiveBreadcrumbMenuFooter>
                </AdaptiveBreadcrumbMenuContent>
              </AdaptiveBreadcrumbMenu>
            </AdaptiveBreadcrumbItem>
            <AdaptiveBreadcrumbSeparator />
            <AdaptiveBreadcrumbItem>
              <AdaptiveBreadcrumbMenu>
                <AdaptiveBreadcrumbMenuTrigger
                  render={
                    <Button variant="ghost" size="xs" className="-mx-1" />
                  }
                >
                  Components
                </AdaptiveBreadcrumbMenuTrigger>
                <AdaptiveBreadcrumbMenuContent>
                  <AdaptiveBreadcrumbMenuGroup>
                    <AdaptiveBreadcrumbMenuItem
                      render={
                        <DemoRouterLink
                          to="/components/breadcrumb"
                          onNavigate={setActivePath}
                        />
                      }
                    >
                      Breadcrumb
                    </AdaptiveBreadcrumbMenuItem>
                    <AdaptiveBreadcrumbMenuItem
                      render={
                        <DemoRouterLink
                          to="/components/dropdown-menu"
                          onNavigate={setActivePath}
                        />
                      }
                    >
                      Dropdown Menu
                    </AdaptiveBreadcrumbMenuItem>
                  </AdaptiveBreadcrumbMenuGroup>
                </AdaptiveBreadcrumbMenuContent>
              </AdaptiveBreadcrumbMenu>
            </AdaptiveBreadcrumbItem>
            <AdaptiveBreadcrumbSeparator />
            <AdaptiveBreadcrumbItem>
              <AdaptiveBreadcrumbPage>
                <span className="block max-w-36 truncate sm:max-w-none">
                  Adaptive Breadcrumb
                </span>
              </AdaptiveBreadcrumbPage>
            </AdaptiveBreadcrumbItem>
          </AdaptiveBreadcrumbList>
        </AdaptiveBreadcrumb>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium text-muted-foreground">
          Automatic Breakpoint collapsing (resize to fold middle items into an
          ellipsis menu)
        </p>
        <AdaptiveBreadcrumb
          aria-label="Declarative breadcrumb"
          responsive={THREE_WAY_RESPONSIVE}
          sheetSurface={actionSheetSheetSurface}
        >
          <AdaptiveBreadcrumbList>
            <AdaptiveBreadcrumbItems items={declarativeSegments} />
          </AdaptiveBreadcrumbList>
        </AdaptiveBreadcrumb>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium text-muted-foreground">
          Custom separator &amp; disabled segment
        </p>
        <AdaptiveBreadcrumb
          aria-label="Custom separator breadcrumb"
          responsive={THREE_WAY_RESPONSIVE}
          sheetSurface={actionSheetSheetSurface}
        >
          <AdaptiveBreadcrumbList>
            <AdaptiveBreadcrumbItems
              collapse={Infinity}
              separator="/"
              items={customSeparatorSegments}
            />
          </AdaptiveBreadcrumbList>
        </AdaptiveBreadcrumb>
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
        <AdaptiveBreadcrumb
          aria-label="Hook-driven breadcrumb"
          responsive={THREE_WAY_RESPONSIVE}
          sheetSurface={actionSheetSheetSurface}
        >
          <AdaptiveBreadcrumbList>
            {hookCollapse.head.map((item, index) => (
              <Fragment key={item.key}>
                {index > 0 ? <AdaptiveBreadcrumbSeparator /> : null}
                <AdaptiveBreadcrumbItem>
                  <AdaptiveBreadcrumbLink
                    render={
                      <DemoRouterLink
                        to={item.path}
                        onNavigate={setActivePath}
                      />
                    }
                  >
                    {item.label}
                  </AdaptiveBreadcrumbLink>
                </AdaptiveBreadcrumbItem>
              </Fragment>
            ))}
            {hookCollapse.isCollapsed ? (
              <>
                <AdaptiveBreadcrumbSeparator />
                <AdaptiveBreadcrumbItem>
                  <AdaptiveBreadcrumbMenu>
                    <AdaptiveBreadcrumbEllipsisTrigger aria-label="Show collapsed infrastructure nodes" />
                    <AdaptiveBreadcrumbMenuContent>
                      <AdaptiveBreadcrumbMenuGroup>
                        {hookCollapse.collapsed.map((item) => (
                          <AdaptiveBreadcrumbMenuItem
                            key={item.key}
                            render={
                              <DemoRouterLink
                                to={item.path}
                                onNavigate={setActivePath}
                              />
                            }
                          >
                            {item.label}
                          </AdaptiveBreadcrumbMenuItem>
                        ))}
                      </AdaptiveBreadcrumbMenuGroup>
                    </AdaptiveBreadcrumbMenuContent>
                  </AdaptiveBreadcrumbMenu>
                </AdaptiveBreadcrumbItem>
              </>
            ) : null}
            {hookCollapse.tail.map((item, index) => {
              const isLast = index === hookCollapse.tail.length - 1
              return (
                <Fragment key={item.key}>
                  <AdaptiveBreadcrumbSeparator />
                  <AdaptiveBreadcrumbItem>
                    {isLast ? (
                      <AdaptiveBreadcrumbPage>
                        {item.label}
                      </AdaptiveBreadcrumbPage>
                    ) : (
                      <AdaptiveBreadcrumbLink
                        render={
                          <DemoRouterLink
                            to={item.path}
                            onNavigate={setActivePath}
                          />
                        }
                      >
                        {item.label}
                      </AdaptiveBreadcrumbLink>
                    )}
                  </AdaptiveBreadcrumbItem>
                </Fragment>
              )
            })}
          </AdaptiveBreadcrumbList>
        </AdaptiveBreadcrumb>
      </div>

      <p className="text-xs text-muted-foreground">
        {`Active route: ${activePath}`}
      </p>
    </div>
  )
}
