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
  SysthemeBreadcrumb,
  SysthemeBreadcrumbEllipsisTrigger,
  SysthemeBreadcrumbItem,
  SysthemeBreadcrumbItems,
  SysthemeBreadcrumbLink,
  SysthemeBreadcrumbList,
  SysthemeBreadcrumbMenu,
  SysthemeBreadcrumbMenuClose,
  SysthemeBreadcrumbMenuContent,
  SysthemeBreadcrumbMenuDescription,
  SysthemeBreadcrumbMenuFooter,
  SysthemeBreadcrumbMenuGroup,
  SysthemeBreadcrumbMenuHeader,
  SysthemeBreadcrumbMenuItem,
  SysthemeBreadcrumbMenuLabel,
  SysthemeBreadcrumbMenuSeparator,
  SysthemeBreadcrumbMenuTitle,
  SysthemeBreadcrumbMenuTrigger,
  SysthemeBreadcrumbPage,
  SysthemeBreadcrumbSeparator,
  type SysthemeBreadcrumbSegment,
} from "@/components/ui/systheme-breadcrumb"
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

export function SysthemeBreadcrumbDemo() {
  const [activePath, setActivePath] = useState(
    "/workspace/engineering/frontend/components",
  )

  const declarativeSegments = useMemo<readonly SysthemeBreadcrumbSegment[]>(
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

  const customSeparatorSegments = useMemo<readonly SysthemeBreadcrumbSegment[]>(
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
        <SysthemeBreadcrumb
          aria-label="Manual breadcrumb"
          responsive={THREE_WAY_RESPONSIVE}
          sheetSurface={actionSheetSheetSurface}
        >
          <SysthemeBreadcrumbList>
            <SysthemeBreadcrumbItem>
              <SysthemeBreadcrumbLink
                render={
                  <DemoRouterLink to="/home" onNavigate={setActivePath} />
                }
              >
                Home
              </SysthemeBreadcrumbLink>
            </SysthemeBreadcrumbItem>
            <SysthemeBreadcrumbSeparator />
            <SysthemeBreadcrumbItem>
              <SysthemeBreadcrumbMenu>
                <SysthemeBreadcrumbEllipsisTrigger />
                <SysthemeBreadcrumbMenuContent>
                  <SysthemeBreadcrumbMenuHeader>
                    <SysthemeBreadcrumbMenuTitle>
                      Parent sections
                    </SysthemeBreadcrumbMenuTitle>
                    <SysthemeBreadcrumbMenuDescription>
                      Jump to a parent path in the documentation tree.
                    </SysthemeBreadcrumbMenuDescription>
                  </SysthemeBreadcrumbMenuHeader>
                  <SysthemeBreadcrumbMenuGroup>
                    <SysthemeBreadcrumbMenuLabel>
                      Documentation
                    </SysthemeBreadcrumbMenuLabel>
                    <SysthemeBreadcrumbMenuItem
                      render={
                        <DemoRouterLink to="/docs" onNavigate={setActivePath} />
                      }
                    >
                      Documentation
                    </SysthemeBreadcrumbMenuItem>
                    <SysthemeBreadcrumbMenuItem
                      render={
                        <DemoRouterLink
                          to="/docs/themes"
                          onNavigate={setActivePath}
                        />
                      }
                    >
                      Themes
                    </SysthemeBreadcrumbMenuItem>
                  </SysthemeBreadcrumbMenuGroup>
                  <SysthemeBreadcrumbMenuSeparator />
                  <SysthemeBreadcrumbMenuFooter>
                    <SysthemeBreadcrumbMenuClose
                      render={<Button variant="outline" />}
                    >
                      Cancel
                    </SysthemeBreadcrumbMenuClose>
                  </SysthemeBreadcrumbMenuFooter>
                </SysthemeBreadcrumbMenuContent>
              </SysthemeBreadcrumbMenu>
            </SysthemeBreadcrumbItem>
            <SysthemeBreadcrumbSeparator />
            <SysthemeBreadcrumbItem>
              <SysthemeBreadcrumbMenu>
                <SysthemeBreadcrumbMenuTrigger
                  render={
                    <Button variant="ghost" size="xs" className="-mx-1" />
                  }
                >
                  Components
                </SysthemeBreadcrumbMenuTrigger>
                <SysthemeBreadcrumbMenuContent>
                  <SysthemeBreadcrumbMenuGroup>
                    <SysthemeBreadcrumbMenuItem
                      render={
                        <DemoRouterLink
                          to="/components/breadcrumb"
                          onNavigate={setActivePath}
                        />
                      }
                    >
                      Breadcrumb
                    </SysthemeBreadcrumbMenuItem>
                    <SysthemeBreadcrumbMenuItem
                      render={
                        <DemoRouterLink
                          to="/components/dropdown-menu"
                          onNavigate={setActivePath}
                        />
                      }
                    >
                      Dropdown Menu
                    </SysthemeBreadcrumbMenuItem>
                  </SysthemeBreadcrumbMenuGroup>
                </SysthemeBreadcrumbMenuContent>
              </SysthemeBreadcrumbMenu>
            </SysthemeBreadcrumbItem>
            <SysthemeBreadcrumbSeparator />
            <SysthemeBreadcrumbItem>
              <SysthemeBreadcrumbPage>
                <span className="block max-w-36 truncate sm:max-w-none">
                  Systheme Breadcrumb
                </span>
              </SysthemeBreadcrumbPage>
            </SysthemeBreadcrumbItem>
          </SysthemeBreadcrumbList>
        </SysthemeBreadcrumb>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium text-muted-foreground">
          Automatic Breakpoint collapsing (resize to fold middle items into an
          ellipsis menu)
        </p>
        <SysthemeBreadcrumb
          aria-label="Declarative breadcrumb"
          responsive={THREE_WAY_RESPONSIVE}
          sheetSurface={actionSheetSheetSurface}
        >
          <SysthemeBreadcrumbList>
            <SysthemeBreadcrumbItems items={declarativeSegments} />
          </SysthemeBreadcrumbList>
        </SysthemeBreadcrumb>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium text-muted-foreground">
          Custom separator &amp; disabled segment
        </p>
        <SysthemeBreadcrumb
          aria-label="Custom separator breadcrumb"
          responsive={THREE_WAY_RESPONSIVE}
          sheetSurface={actionSheetSheetSurface}
        >
          <SysthemeBreadcrumbList>
            <SysthemeBreadcrumbItems
              collapse={Infinity}
              separator="/"
              items={customSeparatorSegments}
            />
          </SysthemeBreadcrumbList>
        </SysthemeBreadcrumb>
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
        <SysthemeBreadcrumb
          aria-label="Hook-driven breadcrumb"
          responsive={THREE_WAY_RESPONSIVE}
          sheetSurface={actionSheetSheetSurface}
        >
          <SysthemeBreadcrumbList>
            {hookCollapse.head.map((item, index) => (
              <Fragment key={item.key}>
                {index > 0 ? <SysthemeBreadcrumbSeparator /> : null}
                <SysthemeBreadcrumbItem>
                  <SysthemeBreadcrumbLink
                    render={
                      <DemoRouterLink
                        to={item.path}
                        onNavigate={setActivePath}
                      />
                    }
                  >
                    {item.label}
                  </SysthemeBreadcrumbLink>
                </SysthemeBreadcrumbItem>
              </Fragment>
            ))}
            {hookCollapse.isCollapsed ? (
              <>
                <SysthemeBreadcrumbSeparator />
                <SysthemeBreadcrumbItem>
                  <SysthemeBreadcrumbMenu>
                    <SysthemeBreadcrumbEllipsisTrigger aria-label="Show collapsed infrastructure nodes" />
                    <SysthemeBreadcrumbMenuContent>
                      <SysthemeBreadcrumbMenuGroup>
                        {hookCollapse.collapsed.map((item) => (
                          <SysthemeBreadcrumbMenuItem
                            key={item.key}
                            render={
                              <DemoRouterLink
                                to={item.path}
                                onNavigate={setActivePath}
                              />
                            }
                          >
                            {item.label}
                          </SysthemeBreadcrumbMenuItem>
                        ))}
                      </SysthemeBreadcrumbMenuGroup>
                    </SysthemeBreadcrumbMenuContent>
                  </SysthemeBreadcrumbMenu>
                </SysthemeBreadcrumbItem>
              </>
            ) : null}
            {hookCollapse.tail.map((item, index) => {
              const isLast = index === hookCollapse.tail.length - 1
              return (
                <Fragment key={item.key}>
                  <SysthemeBreadcrumbSeparator />
                  <SysthemeBreadcrumbItem>
                    {isLast ? (
                      <SysthemeBreadcrumbPage>
                        {item.label}
                      </SysthemeBreadcrumbPage>
                    ) : (
                      <SysthemeBreadcrumbLink
                        render={
                          <DemoRouterLink
                            to={item.path}
                            onNavigate={setActivePath}
                          />
                        }
                      >
                        {item.label}
                      </SysthemeBreadcrumbLink>
                    )}
                  </SysthemeBreadcrumbItem>
                </Fragment>
              )
            })}
          </SysthemeBreadcrumbList>
        </SysthemeBreadcrumb>
      </div>

      <p className="text-xs text-muted-foreground">
        {`Active route: ${activePath}`}
      </p>
    </div>
  )
}
