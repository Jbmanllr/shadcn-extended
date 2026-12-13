import { NavigationMenu as NavigationMenuPrimitive } from "@base-ui/react/navigation-menu"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  Navbar,
  NavbarContent,
  NavbarInset,
  NavbarLabel,
  NavbarLayout,
  NavbarProvider,
} from "@/components/ui/shadcn-extended/navbar"
import {
  NavLink,
  NavList,
  NavSection,
  type NavListMode,
} from "@/components/ui/shadcn-extended/nav-list"
import {
  NavigationMenu,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuPositioner,
  NavigationMenuTrigger,
} from "@/components/ui/navigation-menu"
import { ResponsiveProvider } from "@/components/ui/shadcn-extended/responsive-provider"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { useBarRetractionLockContext } from "@/lib/bar-retraction-lock-context"

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  md: "navigation-menu",
} as const

function NavbarAdaptiveNavMenu({
  mode = "accordion",
  ariaLabel,
  listTestId,
}: {
  readonly mode?: NavListMode
  readonly ariaLabel?: string
  readonly listTestId?: string
}) {
  const barCtx = useBarRetractionLockContext()
  const overlay = useAdaptiveOverlay({
    nativeSurface: "navigation-menu",
    responsive: THREE_WAY_RESPONSIVE,
  })
  const orientation = barCtx?.orientation ?? "horizontal"
  const insideNav = barCtx?.insideNavigationLandmark ?? false

  const items = (
    <>
      <NavSection value="products" title={<NavbarLabel>Products</NavbarLabel>}>
        <NavLink href="#analytics">Analytics</NavLink>
      </NavSection>
      <NavLink href="#pricing">
        <NavbarLabel>Pricing</NavbarLabel>
      </NavLink>
    </>
  )

  return (
    <Adaptive
      overlay={overlay}
      base={
        <Drawer {...overlay.root} swipeDirection={overlay.drawerSwipeDirection}>
          <DrawerTrigger
            {...overlay.trigger}
            render={<Button variant="outline" size="sm" />}
          >
            Open Menu
          </DrawerTrigger>
          <DrawerContent {...overlay.content}>
            <DrawerHeader>
              <DrawerTitle>Navigation</DrawerTitle>
            </DrawerHeader>
            <NavList mode={mode} onNavigate={overlay.close}>
              {items}
            </NavList>
          </DrawerContent>
        </Drawer>
      }
      sm={
        <Sheet {...overlay.root}>
          <SheetTrigger
            {...overlay.trigger}
            render={<Button variant="outline" size="sm" />}
          >
            Open Menu
          </SheetTrigger>
          <SheetContent {...overlay.content} side={overlay.edge ?? "right"}>
            <SheetHeader>
              <SheetTitle>Navigation</SheetTitle>
            </SheetHeader>
            <NavList mode={mode} onNavigate={overlay.close}>
              {items}
            </NavList>
          </SheetContent>
        </Sheet>
      }
      md={
        <NavigationMenuPrimitive.Root
          data-slot="navigation-menu"
          orientation={orientation}
          render={insideNav ? <div /> : undefined}
          role={insideNav && ariaLabel !== undefined ? "group" : undefined}
          aria-label={ariaLabel}
        >
          <NavigationMenuList
            data-testid={listTestId}
            className={
              orientation === "vertical" ? "flex-col items-stretch" : undefined
            }
          >
            {items}
          </NavigationMenuList>
          <NavigationMenuPositioner
            positionMethod={barCtx?.positionMethod ?? "absolute"}
            side={barCtx?.popupSide ?? "bottom"}
          />
        </NavigationMenuPrimitive.Root>
      }
    />
  )
}

describe("Navbar × NavList & stock NavigationMenu SSR integration", () => {
  it("propagates 4-edge orientation from real Navbar to stock NavigationMenu + NavList across Native Surface and adapted Surfaces", () => {
    const edges = ["top", "bottom", "left", "right"] as const

    for (const edge of edges) {
      for (const mode of ["accordion", "drilldown"] as const) {
        const desktopHtml = renderToString(
          <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
            <NavbarProvider edge={edge} landmark="navigation">
              <NavbarLayout>
                <Navbar aria-label={`Primary ${edge}`}>
                  <NavbarContent>
                    <NavbarAdaptiveNavMenu
                      mode={mode}
                      listTestId={`list-${edge}`}
                    />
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
                  <NavbarAdaptiveNavMenu mode={mode} />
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
            <NavbarAdaptiveNavMenu />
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
            <NavbarAdaptiveNavMenu ariaLabel="Product sections" />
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
              <NavbarAdaptiveNavMenu ariaLabel="Site sections" />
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
