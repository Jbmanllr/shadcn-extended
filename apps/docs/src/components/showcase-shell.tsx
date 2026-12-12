import { cn } from "cn"
import { ExternalLinkIcon, MenuIcon, XIcon } from "lucide-react"
import { type ReactNode, useState, useRef } from "react"
import { Link } from "react-router"

import { useBreakpointValue } from "@/hooks/use-responsive-surface"
import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  Navbar,
  NavbarActions,
  NavbarBadge,
  NavbarBrand,
  NavbarContent,
  NavbarInset,
  NavbarItem,
  NavbarLabel,
  NavbarLayout,
  NavbarLink,
  NavbarList,
  NavbarNav,
  NavbarProvider,
} from "@/components/ui/navbar"

import { FAMILY_ORDER } from "../families/taxonomy"
import { UNIFIED_COUNTS } from "../families/unified-catalog"
import { recipes } from "../lib/catalog/recipes"
import { SiteSearchTrigger } from "./site-search"
import { StyleSwitcher } from "./style-switcher"
import { ThemeToggle } from "./theme-toggle"

export type ShowcaseNavRoute =
  "home" | "components" | "recipes" | "families" | "docs" | "playgrounds"

export const SHOWCASE_GITHUB_URL = "https://github.com/Jbmanllr/shadcn-extended"

interface ShowcaseNavItem {
  readonly id: ShowcaseNavRoute
  readonly label: string
  readonly to: string
  readonly badgeCount?: number | undefined
}

const SHOWCASE_NAV_ITEMS: readonly ShowcaseNavItem[] = [
  { id: "home", label: "Showcase", to: "/" },
  {
    id: "components",
    label: "Components",
    to: "/components",
    badgeCount: UNIFIED_COUNTS.total,
  },
  {
    id: "recipes",
    label: "Recipes",
    to: "/recipes",
    badgeCount: recipes.length,
  },
  {
    id: "families",
    label: "Families",
    to: "/families",
    badgeCount: FAMILY_ORDER.length,
  },
  { id: "docs", label: "Docs", to: "/docs" },
  { id: "playgrounds", label: "Playgrounds", to: "/playgrounds" },
] as const

export interface ShowcaseShellProps {
  readonly activeNav: ShowcaseNavRoute
  readonly children?: ReactNode | undefined
  readonly className?: string | undefined
  readonly mainClassName?: string | undefined
}

function GitHubIcon({
  className,
}: {
  readonly className?: string | undefined
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
    </svg>
  )
}

export function ShowcaseShell({
  activeNav,
  children,
  className,
  mainClassName,
}: ShowcaseShellProps) {
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
  const desktop = useBreakpointValue({ base: false, lg: true })
  const currentLink = useRef<HTMLAnchorElement>(null)
  if (desktop && mobileDrawerOpen) setMobileDrawerOpen(false)

  return (
    <div
      className={cn("min-h-screen bg-background text-foreground", className)}
    >
      <NavbarProvider
        edge="top"
        landmark="banner"
        behavior="pinned"
        flow="inline"
        chrome="contained"
        fill="glass"
        border="hairline"
        shadow="sm"
        edgeOffset="sm"
        retractionLocked={mobileDrawerOpen}
      >
        <NavbarLayout>
          <Navbar className="px-3 pt-2 sm:px-6">
            <NavbarContent
              data-docs-host-chrome="true"
              className="docs-preview-surface px-3 sm:px-4"
            >
              <NavbarBrand>
                <Link
                  to="/"
                  className="flex shrink-0 items-center gap-2 rounded-md text-sm font-semibold tracking-tight text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
                >
                  <span
                    aria-hidden="true"
                    className="inline-flex size-6 items-center justify-center rounded-md bg-primary font-mono text-[11px] font-bold text-primary-foreground"
                  >
                    sy
                  </span>
                  <span className="truncate">Systheme</span>
                </Link>
              </NavbarBrand>

              <NavbarNav
                aria-label="Primary"
                indicatorSyncKey={activeNav}
                className="hidden lg:flex"
              >
                <NavbarList>
                  {SHOWCASE_NAV_ITEMS.map((item) => {
                    const isActive = activeNav === item.id
                    return (
                      <NavbarItem key={item.id}>
                        <NavbarLink
                          active={isActive}
                          ref={isActive ? currentLink : undefined}
                          render={<Link to={item.to} />}
                          className="px-1.5 xl:px-2"
                        >
                          <NavbarLabel>{item.label}</NavbarLabel>
                          {item.badgeCount !== undefined && (
                            <NavbarBadge
                              variant="secondary"
                              className="hidden 2xl:inline-flex"
                            >
                              {item.badgeCount}
                            </NavbarBadge>
                          )}
                        </NavbarLink>
                      </NavbarItem>
                    )
                  })}
                </NavbarList>
              </NavbarNav>

              <NavbarActions className="gap-1.5 sm:gap-2">
                <SiteSearchTrigger compact />
                <StyleSwitcher className="hidden sm:inline-flex" />
                <ThemeToggle />
                <a
                  href={SHOWCASE_GITHUB_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="GitHub repository"
                  title="GitHub repository"
                  className="hidden size-8 items-center justify-center rounded-lg border border-border bg-background/80 text-muted-foreground transition-[transform,background-color,color] duration-150 outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/60 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:transform-none lg:inline-flex [@media(hover:hover)_and_(pointer:fine)]:hover:bg-accent [@media(hover:hover)_and_(pointer:fine)]:hover:text-foreground"
                >
                  <GitHubIcon className="size-4" />
                </a>

                <Drawer
                  open={mobileDrawerOpen}
                  onOpenChange={setMobileDrawerOpen}
                  showSwipeHandle
                >
                  <DrawerTrigger
                    render={
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-sm"
                        aria-label="Open navigation menu"
                        data-slot="mobile-nav-trigger"
                        className="transition-transform duration-150 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:transform-none lg:hidden"
                      />
                    }
                  >
                    <MenuIcon aria-hidden="true" className="size-4" />
                  </DrawerTrigger>
                  <DrawerContent finalFocus={desktop ? currentLink : undefined}>
                    <DrawerHeader className="flex flex-row items-center justify-between border-b border-border px-4 py-3 text-left">
                      <div>
                        <DrawerTitle>Systheme</DrawerTitle>
                        <DrawerDescription>
                          Adaptive Base UI Registry
                        </DrawerDescription>
                      </div>
                      <DrawerClose
                        render={
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label="Close navigation menu"
                          />
                        }
                      >
                        <XIcon aria-hidden="true" className="size-4" />
                      </DrawerClose>
                    </DrawerHeader>

                    <div className="flex min-h-0 flex-col gap-4 overflow-auto overscroll-contain p-4">
                      <nav aria-label="Mobile" className="flex flex-col gap-1">
                        {SHOWCASE_NAV_ITEMS.map((item) => {
                          const isActive = activeNav === item.id
                          return (
                            <Link
                              key={item.id}
                              to={item.to}
                              aria-current={isActive ? "page" : undefined}
                              onClick={() => setMobileDrawerOpen(false)}
                              className={cn(
                                "flex min-h-11 items-center justify-between rounded-lg px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                                isActive
                                  ? "bg-accent text-accent-foreground"
                                  : "text-foreground hover:bg-muted",
                              )}
                            >
                              <span>{item.label}</span>
                              {item.badgeCount !== undefined && (
                                <span className="rounded-sm bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground/80">
                                  {item.badgeCount}
                                </span>
                              )}
                            </Link>
                          )
                        })}
                        <a
                          href={SHOWCASE_GITHUB_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex min-h-11 items-center justify-between rounded-lg px-3 text-sm font-medium text-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60"
                        >
                          <span className="inline-flex items-center gap-2">
                            <GitHubIcon className="size-4" />
                            <span>GitHub</span>
                          </span>
                          <ExternalLinkIcon
                            aria-hidden="true"
                            className="size-3.5 text-muted-foreground"
                          />
                        </a>
                      </nav>

                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
                        <span className="text-xs font-medium text-muted-foreground">
                          Base UI Style
                        </span>
                        <StyleSwitcher />
                      </div>
                    </div>
                  </DrawerContent>
                </Drawer>
              </NavbarActions>
            </NavbarContent>
          </Navbar>

          <NavbarInset>
            <main id="main-content" className={cn("min-w-0", mainClassName)}>
              {children}
            </main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>
    </div>
  )
}
