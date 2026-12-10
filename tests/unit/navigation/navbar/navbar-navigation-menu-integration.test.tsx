import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import {
  Navbar,
  NavbarContent,
  NavbarInset,
  NavbarLabel,
  NavbarLayout,
  NavbarProvider,
} from "@/components/ui/navbar"
import {
  NavigationMenu,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from "@/components/ui/navigation-menu"
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  AdaptiveNavigationMenu,
  AdaptiveNavigationMenuContent,
  AdaptiveNavigationMenuDrilldown,
  AdaptiveNavigationMenuItem,
  AdaptiveNavigationMenuLink,
  AdaptiveNavigationMenuList,
  AdaptiveNavigationMenuMobileTrigger,
  AdaptiveNavigationMenuPositioner,
  AdaptiveNavigationMenuTrigger,
} from "@/components/ui/adaptive-navigation-menu"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  md: "navigation-menu",
} as const

describe("Navbar × AdaptiveNavigationMenu & stock NavigationMenu SSR integration", () => {
  it("propagates 4-edge orientation from real Navbar to AdaptiveNavigationMenu and AdaptiveNavigationMenuList across Native Surface and adapted Surfaces", () => {
    const edges = ["top", "bottom", "left", "right"] as const

    for (const edge of edges) {
      for (const Root of [
        AdaptiveNavigationMenu,
        AdaptiveNavigationMenuDrilldown,
      ]) {
        const desktopHtml = renderToString(
          <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
            <NavbarProvider edge={edge} landmark="navigation">
              <NavbarLayout>
                <Navbar aria-label={`Primary ${edge}`}>
                  <NavbarContent>
                    <Root
                      responsive={THREE_WAY_RESPONSIVE}
                      sheetSurface={sheetSurface}
                    >
                      <AdaptiveNavigationMenuMobileTrigger>
                        Menu
                      </AdaptiveNavigationMenuMobileTrigger>
                      <AdaptiveNavigationMenuList
                        data-testid={`list-${edge}`}
                        indicator
                      >
                        <AdaptiveNavigationMenuItem value="products">
                          <AdaptiveNavigationMenuTrigger>
                            <NavbarLabel>Products</NavbarLabel>
                          </AdaptiveNavigationMenuTrigger>
                          <AdaptiveNavigationMenuContent>
                            <AdaptiveNavigationMenuLink href="#analytics">
                              Analytics
                            </AdaptiveNavigationMenuLink>
                          </AdaptiveNavigationMenuContent>
                        </AdaptiveNavigationMenuItem>
                      </AdaptiveNavigationMenuList>
                      <AdaptiveNavigationMenuPositioner />
                    </Root>
                  </NavbarContent>
                </Navbar>
                <NavbarInset>
                  <main>Content</main>
                </NavbarInset>
              </NavbarLayout>
            </NavbarProvider>
          </ResponsiveProvider>,
        )

        const expectedVertical = edge === "left" || edge === "right"
        const listTag =
          desktopHtml.match(
            new RegExp(`<ul[^>]*data-testid="list-${edge}"[^>]*>`),
          )?.[0] ?? ""
        expect(listTag).not.toBe("")

        if (expectedVertical) {
          expect(desktopHtml).toContain('data-orientation="vertical"')
          expect(listTag).toContain("flex-col")
          expect(listTag).toContain("items-stretch")
        } else {
          expect(desktopHtml).toContain('data-orientation="horizontal"')
          expect(listTag).not.toContain("flex-col")
          expect(listTag).not.toContain("items-stretch")
        }

        // Adapted Drawer & Sheet SSR inside Navbar
        for (const bp of ["base", "sm"] as const) {
          const adaptedHtml = renderToString(
            <ResponsiveProvider ssrBreakpoint={bp} ssrInputCapability="coarse">
              <Navbar edge={edge} aria-label={`Mobile ${edge}`}>
                <NavbarContent>
                  <Root
                    responsive={THREE_WAY_RESPONSIVE}
                    sheetSurface={sheetSurface}
                  >
                    <AdaptiveNavigationMenuMobileTrigger>
                      Open Menu
                    </AdaptiveNavigationMenuMobileTrigger>
                    <AdaptiveNavigationMenuList>
                      <AdaptiveNavigationMenuItem>
                        <AdaptiveNavigationMenuLink href="#home">
                          Home
                        </AdaptiveNavigationMenuLink>
                      </AdaptiveNavigationMenuItem>
                    </AdaptiveNavigationMenuList>
                  </Root>
                </NavbarContent>
              </Navbar>
            </ResponsiveProvider>,
          )

          expect(adaptedHtml).toContain("Open Menu")
          expect(adaptedHtml).not.toContain('data-slot="navigation-menu"')
        }
      }
    }
  })

  it("deduplicates nested <nav> inside Navbar landmark='navigation' with strict role='group' discipline while keeping <nav> inside landmark='banner' and 'none'", () => {
    // 1. Inside landmark="navigation": unlabelled menu -> deduplicated <div>, zero <nav> nesting, zero role="group"
    const unlabelledInsideNav = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
        <Navbar landmark="navigation" aria-label="Primary">
          <NavbarContent>
            <AdaptiveNavigationMenu
              responsive={THREE_WAY_RESPONSIVE}
              sheetSurface={sheetSurface}
            >
              <AdaptiveNavigationMenuList>
                <AdaptiveNavigationMenuItem>
                  <AdaptiveNavigationMenuLink href="#home">
                    Home
                  </AdaptiveNavigationMenuLink>
                </AdaptiveNavigationMenuItem>
              </AdaptiveNavigationMenuList>
            </AdaptiveNavigationMenu>
          </NavbarContent>
        </Navbar>
      </ResponsiveProvider>,
    )

    expect(unlabelledInsideNav.match(/<nav\b/g)).toHaveLength(1)
    const unlabelledMenuRoot =
      unlabelledInsideNav.match(
        /<(div|nav|section)[^>]*data-slot="navigation-menu"[^>]*>/,
      ) ?? []
    expect(unlabelledMenuRoot[1]).toBe("div")
    expect(unlabelledMenuRoot[0]).not.toContain("aria-label=")
    expect(unlabelledMenuRoot[0]).not.toContain("role=")

    // 2. Inside landmark="navigation": labelled menu -> deduplicated <div role="group" aria-label="...">
    const labelledInsideNav = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
        <Navbar landmark="navigation" aria-label="Primary">
          <NavbarContent>
            <AdaptiveNavigationMenu
              responsive={THREE_WAY_RESPONSIVE}
              sheetSurface={sheetSurface}
              aria-label="Product sections"
            >
              <AdaptiveNavigationMenuList>
                <AdaptiveNavigationMenuItem>
                  <AdaptiveNavigationMenuLink href="#home">
                    Home
                  </AdaptiveNavigationMenuLink>
                </AdaptiveNavigationMenuItem>
              </AdaptiveNavigationMenuList>
            </AdaptiveNavigationMenu>
          </NavbarContent>
        </Navbar>
      </ResponsiveProvider>,
    )

    expect(labelledInsideNav.match(/<nav\b/g)).toHaveLength(1)
    const labelledMenuRoot =
      labelledInsideNav.match(
        /<(div|nav|section)[^>]*data-slot="navigation-menu"[^>]*>/,
      ) ?? []
    expect(labelledMenuRoot[1]).toBe("div")
    expect(labelledMenuRoot[0]).toContain('role="group"')
    expect(labelledMenuRoot[0]).toContain('aria-label="Product sections"')

    // 3. Inside landmark="banner" and landmark="none": menu remains semantic <nav> without role="group"
    for (const landmark of ["banner", "none"] as const) {
      const html = renderToString(
        <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
          <Navbar landmark={landmark}>
            <NavbarContent>
              <AdaptiveNavigationMenu
                responsive={THREE_WAY_RESPONSIVE}
                sheetSurface={sheetSurface}
                aria-label="Site sections"
              >
                <AdaptiveNavigationMenuList>
                  <AdaptiveNavigationMenuItem>
                    <AdaptiveNavigationMenuLink href="#docs">
                      Docs
                    </AdaptiveNavigationMenuLink>
                  </AdaptiveNavigationMenuItem>
                </AdaptiveNavigationMenuList>
              </AdaptiveNavigationMenu>
            </NavbarContent>
          </Navbar>
        </ResponsiveProvider>,
      )

      expect(html.match(/<nav\b/g)).toHaveLength(1)
      const menuRoot =
        html.match(/<(div|nav)[^>]*data-slot="navigation-menu"[^>]*>/) ?? []
      expect(menuRoot[1]).toBe("nav")
      expect(menuRoot[0]).toContain('aria-label="Site sections"')
      expect(menuRoot[0]).not.toContain('role="group"')
    }
  })

  it("composes stock NavigationMenu and NavbarLabel cleanly inside Navbar without nested <nav> landmarks", () => {
    const bannerHtml = renderToString(
      <Navbar landmark="banner" itemDisplay="label">
        <NavbarContent>
          <NavigationMenu aria-label="Main">
            <NavigationMenuList>
              <NavigationMenuItem>
                <NavigationMenuTrigger>
                  <svg aria-hidden="true" />
                  <NavbarLabel>Platform</NavbarLabel>
                </NavigationMenuTrigger>
              </NavigationMenuItem>
              <NavigationMenuItem>
                <NavigationMenuLink href="#docs">
                  <svg aria-hidden="true" />
                  <NavbarLabel>Docs</NavbarLabel>
                </NavigationMenuLink>
              </NavigationMenuItem>
            </NavigationMenuList>
          </NavigationMenu>
        </NavbarContent>
      </Navbar>,
    )

    expect(bannerHtml).toContain("<header")
    expect(bannerHtml.match(/<nav\b/g)).toHaveLength(1)
    expect(bannerHtml).toContain('data-item-display="label"')
    expect(bannerHtml).toContain('data-slot="navbar-label"')

    const deduplicatedStockHtml = renderToString(
      <Navbar landmark="navigation" aria-label="Primary" itemDisplay="icon">
        <NavbarContent>
          <NavigationMenu render={<div />}>
            <NavigationMenuList>
              <NavigationMenuItem>
                <NavigationMenuLink href="#docs">
                  <svg aria-hidden="true" />
                  <NavbarLabel>Docs</NavbarLabel>
                </NavigationMenuLink>
              </NavigationMenuItem>
            </NavigationMenuList>
          </NavigationMenu>
        </NavbarContent>
      </Navbar>,
    )

    expect(deduplicatedStockHtml.match(/<nav\b/g)).toHaveLength(1)
    expect(deduplicatedStockHtml).toContain('data-item-display="icon"')
    expect(deduplicatedStockHtml).toContain(
      "group-data-[item-display=icon]/navbar:sr-only",
    )
  })
})
