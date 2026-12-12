import {
  ActivityIcon,
  BellIcon,
  LayersIcon,
  LayoutDashboardIcon,
  RocketIcon,
  SettingsIcon,
  ShieldCheckIcon,
  UserIcon,
} from "lucide-react"
import { lazy, Suspense, useId, useState } from "react"

import { Badge } from "@/components/ui/badge"
import {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  navigationMenuTriggerStyle,
} from "@/components/ui/navigation-menu"
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"
import { Separator } from "@/components/ui/separator"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarSeparator,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

import {
  ExtendedDemoCanvas,
  FamilySection,
  FamilyShowcaseCard,
} from "../family-section"

// Mount NavbarDemo starting on Scenario 5 (landmark="navigation", aria-label="Media destinations")
// so /families/navigation preserves a single page <header> landmark and avoids colliding with ShowcaseShell's "Primary" <nav>.
const LazyNavbarDemo = lazy(() =>
  import("../../../../../registry/shadcn/examples/navigation/navbar-demo").then(
    (mod) => ({ default: mod.NavbarDemo }),
  ),
)

function NavbarExtendedDemoFallback() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading Navbar demo"
      className="flex min-h-24 w-full items-center justify-center rounded-lg border border-dashed border-border bg-muted/20 p-4 text-xs text-muted-foreground"
    >
      Loading interactive demo…
    </div>
  )
}

function StockBreadcrumbDemo() {
  const [currentPage, setCurrentPage] = useState("Navigation")

  return (
    <div className="flex w-full flex-col items-center gap-3 text-center">
      <Breadcrumb aria-label="Stock breadcrumb demo">
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink
              href="#breadcrumb-workspace"
              onClick={(event) => {
                event.preventDefault()
                setCurrentPage("Workspace")
              }}
            >
              Workspace
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label="Show collapsed breadcrumb levels"
                  />
                }
              >
                <BreadcrumbEllipsis />
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-auto min-w-40" align="start">
                <DropdownMenuGroup>
                  <DropdownMenuItem
                    onClick={() => setCurrentPage("Design System")}
                  >
                    Design System
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setCurrentPage("Tokens")}>
                    Tokens
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => setCurrentPage("Primitives")}
                  >
                    Primitives
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink
              href="#breadcrumb-components"
              onClick={(event) => {
                event.preventDefault()
                setCurrentPage("Components")
              }}
            >
              Components
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{currentPage}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <Badge variant="outline">Active: {currentPage}</Badge>
    </div>
  )
}

const NAV_MENU_OVERVIEW_LINKS = [
  {
    title: "Introduction",
    summary: "Base UI primitives synced across 5 visual styles.",
  },
  {
    title: "Theming",
    summary: "Semantic OKLCH tokens with zero raw color overrides.",
  },
  {
    title: "Accessibility",
    summary: "Roving focus, keyboard dismissal, and WCAG AA contrast.",
  },
  {
    title: "CLI Workflow",
    summary: "Install stock or adaptive registry components on demand.",
  },
] as const

const NAV_MENU_FAMILY_LINKS = [
  { title: "Overlays", summary: "Dialogs, drawers, sheets, and popovers." },
  { title: "Menus", summary: "Context menus, dropdowns, and menubars." },
  { title: "Navigation", summary: "Navbars, breadcrumbs, sidebars, and tabs." },
  { title: "Layout", summary: "Cards, accordions, split panels, and scroll." },
] as const

function StockNavigationMenuDemo() {
  const [selectedItem, setSelectedItem] = useState("Introduction")

  return (
    <div className="flex w-full flex-col items-center gap-3 text-center">
      <NavigationMenu
        aria-label="Stock navigation menu demo"
        className="max-w-full"
      >
        <NavigationMenuList className="flex-wrap">
          <NavigationMenuItem>
            <NavigationMenuTrigger>Overview</NavigationMenuTrigger>
            <NavigationMenuContent>
              <div className="grid w-64 gap-1 p-1 sm:w-80 sm:grid-cols-2">
                {NAV_MENU_OVERVIEW_LINKS.map((item) => (
                  <NavigationMenuLink
                    key={item.title}
                    href={`#nav-menu-${item.title.toLowerCase().replace(/\s+/g, "-")}`}
                    active={selectedItem === item.title}
                    onClick={(event) => {
                      event.preventDefault()
                      setSelectedItem(item.title)
                    }}
                    className="flex-col items-start gap-0.5 text-left"
                  >
                    <span className="text-sm font-medium text-foreground">
                      {item.title}
                    </span>
                    <span className="text-xs leading-snug text-muted-foreground">
                      {item.summary}
                    </span>
                  </NavigationMenuLink>
                ))}
              </div>
            </NavigationMenuContent>
          </NavigationMenuItem>

          <NavigationMenuItem>
            <NavigationMenuTrigger>Families</NavigationMenuTrigger>
            <NavigationMenuContent>
              <div className="grid w-64 gap-1 p-1 sm:w-80 sm:grid-cols-2">
                {NAV_MENU_FAMILY_LINKS.map((item) => (
                  <NavigationMenuLink
                    key={item.title}
                    href={`#nav-menu-${item.title.toLowerCase()}`}
                    active={selectedItem === item.title}
                    onClick={(event) => {
                      event.preventDefault()
                      setSelectedItem(item.title)
                    }}
                    className="flex-col items-start gap-0.5 text-left"
                  >
                    <span className="text-sm font-medium text-foreground">
                      {item.title}
                    </span>
                    <span className="text-xs leading-snug text-muted-foreground">
                      {item.summary}
                    </span>
                  </NavigationMenuLink>
                ))}
              </div>
            </NavigationMenuContent>
          </NavigationMenuItem>

          <NavigationMenuItem>
            <NavigationMenuLink
              href="#nav-menu-changelog"
              active={selectedItem === "Changelog"}
              onClick={(event) => {
                event.preventDefault()
                setSelectedItem("Changelog")
              }}
              className={navigationMenuTriggerStyle()}
            >
              Changelog
            </NavigationMenuLink>
          </NavigationMenuItem>
        </NavigationMenuList>
      </NavigationMenu>

      <Badge variant="outline">Destination: {selectedItem}</Badge>
    </div>
  )
}

const TOTAL_PAGES = 6

function getVisiblePages(currentPage: number): readonly number[] {
  if (currentPage <= 2) {
    return [1, 2, 3]
  }
  if (currentPage >= TOTAL_PAGES - 1) {
    return [TOTAL_PAGES - 2, TOTAL_PAGES - 1, TOTAL_PAGES]
  }
  return [currentPage - 1, currentPage, currentPage + 1]
}

function StockPaginationDemo() {
  const [page, setPage] = useState(2)
  const visiblePages = getVisiblePages(page)
  const showStartEllipsis = visiblePages[0]! > 1
  const showEndEllipsis = visiblePages[visiblePages.length - 1]! < TOTAL_PAGES

  const goToPage = (nextPage: number) => {
    setPage(Math.min(TOTAL_PAGES, Math.max(1, nextPage)))
  }

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-muted-foreground">
        <Badge variant="secondary">
          Page {page} of {TOTAL_PAGES}
        </Badge>
        <span>
          Showing items {(page - 1) * 10 + 1}–{page * 10} of {TOTAL_PAGES * 10}
        </span>
      </div>

      <Pagination aria-label="Stock pagination demo">
        <PaginationContent className="flex-wrap justify-center">
          <PaginationItem>
            <PaginationPrevious
              href={`#pagination-page-${Math.max(1, page - 1)}`}
              aria-disabled={page === 1 ? true : undefined}
              className={
                page === 1 ? "pointer-events-none opacity-50" : undefined
              }
              onClick={(event) => {
                event.preventDefault()
                goToPage(page - 1)
              }}
            />
          </PaginationItem>

          {showStartEllipsis ? (
            <>
              <PaginationItem>
                <PaginationLink
                  href="#pagination-page-1"
                  isActive={page === 1}
                  onClick={(event) => {
                    event.preventDefault()
                    goToPage(1)
                  }}
                >
                  1
                </PaginationLink>
              </PaginationItem>
              {visiblePages[0]! > 2 ? (
                <PaginationItem>
                  <PaginationEllipsis />
                </PaginationItem>
              ) : null}
            </>
          ) : null}

          {visiblePages.map((pageNumber) => (
            <PaginationItem key={pageNumber}>
              <PaginationLink
                href={`#pagination-page-${pageNumber}`}
                isActive={page === pageNumber}
                onClick={(event) => {
                  event.preventDefault()
                  goToPage(pageNumber)
                }}
              >
                {pageNumber}
              </PaginationLink>
            </PaginationItem>
          ))}

          {showEndEllipsis ? (
            <>
              {visiblePages[visiblePages.length - 1]! < TOTAL_PAGES - 1 ? (
                <PaginationItem>
                  <PaginationEllipsis />
                </PaginationItem>
              ) : null}
              <PaginationItem>
                <PaginationLink
                  href={`#pagination-page-${TOTAL_PAGES}`}
                  isActive={page === TOTAL_PAGES}
                  onClick={(event) => {
                    event.preventDefault()
                    goToPage(TOTAL_PAGES)
                  }}
                >
                  {TOTAL_PAGES}
                </PaginationLink>
              </PaginationItem>
            </>
          ) : null}

          <PaginationItem>
            <PaginationNext
              href={`#pagination-page-${Math.min(TOTAL_PAGES, page + 1)}`}
              aria-disabled={page === TOTAL_PAGES ? true : undefined}
              className={
                page === TOTAL_PAGES
                  ? "pointer-events-none opacity-50"
                  : undefined
              }
              onClick={(event) => {
                event.preventDefault()
                goToPage(page + 1)
              }}
            />
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  )
}

interface SidebarDemoSection {
  readonly id: string
  readonly label: string
  readonly status: string
  readonly summary: string
  readonly badge?: string
  readonly Icon: typeof LayoutDashboardIcon
  readonly metrics: readonly {
    readonly label: string
    readonly value: string
  }[]
}

const SIDEBAR_DEMO_SECTIONS: readonly [
  SidebarDemoSection,
  ...SidebarDemoSection[],
] = [
  {
    id: "overview",
    label: "Overview",
    status: "Healthy",
    summary:
      "Production services, edge routing latency, and design-system builds are operating within nominal bounds.",
    Icon: LayoutDashboardIcon,
    metrics: [
      { label: "Active primitives", value: "63 stock · 18 extended" },
      { label: "Visual styles", value: "Nova · Vega · Maia · Lyra · Mira" },
    ],
  },
  {
    id: "deployments",
    label: "Deployments",
    status: "3 live",
    summary:
      "Preview environments stay isolated with immutable static builds and automated accessibility gates.",
    badge: "3",
    Icon: RocketIcon,
    metrics: [
      { label: "Latest build", value: "Static prerender passed" },
      { label: "Edge target", value: "Cloudflare Workers Assets" },
    ],
  },
  {
    id: "analytics",
    label: "Analytics",
    status: "99.98%",
    summary:
      "Zero cumulative layout shift across style transitions and responsive viewport breakpoints.",
    Icon: ActivityIcon,
    metrics: [
      { label: "Style switch CLS", value: "0.000" },
      { label: "Mobile overflow", value: "0px @ 390px" },
    ],
  },
  {
    id: "settings",
    label: "Settings",
    status: "Synced",
    summary:
      "Workspace presets, package manager defaults, and read-only stock primitives stay synchronized.",
    Icon: SettingsIcon,
    metrics: [
      { label: "Base runtime", value: "@base-ui/react 1.9.0" },
      { label: "CLI pin", value: "shadcn 4.23.1" },
    ],
  },
]

function StockSidebarDemoContent() {
  const { open, openMobile, isMobile } = useSidebar()
  const [activeId, setActiveId] = useState<string>(SIDEBAR_DEMO_SECTIONS[0].id)
  const sidebarVisible = isMobile ? !openMobile : open
  const activeSection =
    SIDEBAR_DEMO_SECTIONS.find((section) => section.id === activeId) ??
    SIDEBAR_DEMO_SECTIONS[0]

  return (
    <>
      {sidebarVisible ? (
        <Sidebar
          collapsible="none"
          className="w-36 shrink-0 border-e border-sidebar-border sm:w-52"
        >
          <SidebarHeader>
            <div className="flex items-center gap-2 px-2 py-1">
              <LayersIcon aria-hidden="true" className="size-4 shrink-0" />
              <span className="truncate text-sm font-semibold">
                Acme Studio
              </span>
            </div>
          </SidebarHeader>
          <SidebarSeparator />
          <SidebarContent>
            <nav
              aria-label="Stock sidebar navigation demo"
              className="flex min-h-0 flex-1 flex-col"
            >
              <SidebarGroup>
                <SidebarGroupLabel>Workspace</SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    {SIDEBAR_DEMO_SECTIONS.map((section) => (
                      <SidebarMenuItem key={section.id}>
                        <SidebarMenuButton
                          type="button"
                          isActive={activeId === section.id}
                          onClick={() => setActiveId(section.id)}
                        >
                          <section.Icon aria-hidden="true" />
                          <span>{section.label}</span>
                        </SidebarMenuButton>
                        {section.badge !== undefined ? (
                          <SidebarMenuBadge>{section.badge}</SidebarMenuBadge>
                        ) : null}
                      </SidebarMenuItem>
                    ))}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            </nav>
          </SidebarContent>
          <SidebarSeparator />
          <SidebarFooter>
            <div className="flex items-center justify-between gap-2 px-2 py-1 text-xs text-sidebar-foreground/80">
              <span className="truncate">Base UI 1.9</span>
              <Badge variant="outline">Live</Badge>
            </div>
          </SidebarFooter>
        </Sidebar>
      ) : null}

      {/* Bounded non-landmark content pane avoids nesting stock SidebarInset's <main> inside ShowcaseShell's <main>. */}
      <div
        data-slot="sidebar-preview-pane"
        className="relative flex min-w-0 flex-1 flex-col bg-background"
      >
        <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <SidebarTrigger />
            <Separator orientation="vertical" className="my-1" />
            <h4 className="truncate text-sm font-medium text-foreground">
              {activeSection.label}
            </h4>
          </div>
          <Badge variant="secondary">{activeSection.status}</Badge>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
          <p className="text-sm text-muted-foreground">
            {activeSection.summary}
          </p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {activeSection.metrics.map((metric) => (
              <div
                key={metric.label}
                className="flex min-w-0 flex-col gap-0.5 rounded-lg border border-border bg-card p-3"
              >
                <span className="truncate text-xs text-muted-foreground">
                  {metric.label}
                </span>
                <span className="truncate text-sm font-semibold tabular-nums text-foreground">
                  {metric.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  )
}

function StockSidebarDemo() {
  return (
    <div className="relative h-[360px] w-full overflow-hidden rounded-lg border border-border bg-background">
      <SidebarProvider className="h-full min-h-0">
        <StockSidebarDemoContent />
      </SidebarProvider>
    </div>
  )
}

function isReleaseCadence(
  value: string | undefined,
): value is "weekly" | "instant" {
  return value === "weekly" || value === "instant"
}

function StockTabsDemo() {
  const displayNameId = useId()
  const emailId = useId()
  const twoFactorId = useId()
  const [displayName, setDisplayName] = useState("Grace Hopper")
  const [email, setEmail] = useState("grace@acme.dev")
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(true)
  const [releaseDigest, setReleaseDigest] = useState<"weekly" | "instant">(
    "weekly",
  )

  return (
    <Tabs defaultValue="account" className="w-full max-w-xl">
      <TabsList>
        <TabsTrigger value="account">
          <UserIcon aria-hidden="true" />
          Account
        </TabsTrigger>
        <TabsTrigger value="security">
          <ShieldCheckIcon aria-hidden="true" />
          Security
        </TabsTrigger>
        <TabsTrigger value="notifications">
          <BellIcon aria-hidden="true" />
          Alerts
        </TabsTrigger>
      </TabsList>

      <TabsContent value="account">
        <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4">
          <div className="flex flex-col gap-0.5">
            <h4 className="text-sm font-semibold text-foreground">
              Account profile
            </h4>
            <p className="text-xs text-muted-foreground">
              Manage the name and address associated with your workspace.
            </p>
          </div>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor={displayNameId}>Display name</FieldLabel>
              <Input
                id={displayNameId}
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor={emailId}>Workspace email</FieldLabel>
              <Input
                id={emailId}
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </Field>
          </FieldGroup>
        </div>
      </TabsContent>

      <TabsContent value="security">
        <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-col gap-0.5">
              <h4 className="text-sm font-semibold text-foreground">
                Two-factor verification
              </h4>
              <p className="text-xs text-muted-foreground">
                Require a passkey or authenticator code on new sessions.
              </p>
            </div>
            <Badge variant={twoFactorEnabled ? "default" : "outline"}>
              {twoFactorEnabled ? "Enabled" : "Disabled"}
            </Badge>
          </div>
          <FieldGroup>
            <Field orientation="horizontal">
              <FieldLabel htmlFor={twoFactorId}>
                Require passkey on sign-in
              </FieldLabel>
              <Switch
                id={twoFactorId}
                checked={twoFactorEnabled}
                onCheckedChange={setTwoFactorEnabled}
              />
            </Field>
          </FieldGroup>
        </div>
      </TabsContent>

      <TabsContent value="notifications">
        <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-col gap-0.5">
              <h4 className="text-sm font-semibold text-foreground">
                Release notifications
              </h4>
              <p className="text-xs text-muted-foreground">
                Choose how quickly component registry updates reach{" "}
                <span className="font-mono">{email}</span>.
              </p>
            </div>
            <Badge variant="secondary">Cadence: {releaseDigest}</Badge>
          </div>
          <ToggleGroup
            aria-label="Release notification cadence"
            variant="outline"
            size="sm"
            value={[releaseDigest]}
            onValueChange={(values) => {
              const next = values[0]
              if (isReleaseCadence(next)) {
                setReleaseDigest(next)
              }
            }}
          >
            <ToggleGroupItem value="weekly">Weekly digest</ToggleGroupItem>
            <ToggleGroupItem value="instant">Instant releases</ToggleGroupItem>
          </ToggleGroup>
        </div>
      </TabsContent>
    </Tabs>
  )
}

export default function NavigationFamilyPage() {
  return (
    <div className="flex min-w-0 flex-col gap-8">
      <FamilySection
        id="extended"
        title="Extended Components"
        count={7}
        layout="stack"
        description="Resize navigation bars and breadcrumb trails to move links into overflow. Explore standalone entries, whole-site navigation, action bars and scroll progress."
      >
        <FamilyShowcaseCard slug="navbar" fullWidth>
          <div
            data-extended-demo="navbar-demo"
            className="docs-preview-surface flex w-full min-w-0 flex-col items-stretch"
          >
            <Suspense fallback={<NavbarExtendedDemoFallback />}>
              <LazyNavbarDemo defaultScenario={5} />
            </Suspense>
          </div>
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="action-bar" fullWidth>
          <ExtendedDemoCanvas
            name="action-bar"
            className="flex-col items-stretch"
          />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="breadcrumb-overflow-list" fullWidth>
          <ExtendedDemoCanvas name="breadcrumb-overflow-list" />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="nav-entries" fullWidth>
          <ExtendedDemoCanvas name="nav-entries" />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="navigation-menu-overflow-list" fullWidth>
          <ExtendedDemoCanvas name="navigation-menu-overflow-list" />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="nav-list" fullWidth>
          <ExtendedDemoCanvas
            name="nav-list"
            className="flex-col items-stretch"
          />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="scroll-progress" fullWidth>
          <ExtendedDemoCanvas
            name="scroll-progress"
            className="flex-col items-stretch"
          />
        </FamilyShowcaseCard>
      </FamilySection>

      <FamilySection
        id="stock"
        title="Stock shadcn/ui Components"
        count={5}
        description="Official @shadcn Base UI navigation primitives rendered live with globally unique landmark names and bounded sidebar layout."
      >
        <FamilyShowcaseCard slug="breadcrumb">
          <StockBreadcrumbDemo />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="navigation-menu">
          <StockNavigationMenuDemo />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="pagination" fullWidth>
          <StockPaginationDemo />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="sidebar" fullWidth>
          <StockSidebarDemo />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="tabs" fullWidth>
          <StockTabsDemo />
        </FamilyShowcaseCard>
      </FamilySection>
    </div>
  )
}
