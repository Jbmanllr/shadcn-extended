import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { ResponsiveNavigationMenuDemo } from "../../../registry/base/examples/navigation/responsive-navigation-menu-demo"

import {
  ResponsiveNavigationMenu,
  ResponsiveNavigationMenuContent,
  ResponsiveNavigationMenuDescription,
  ResponsiveNavigationMenuDrilldown,
  ResponsiveNavigationMenuFooter,
  ResponsiveNavigationMenuHeader,
  ResponsiveNavigationMenuIndicator,
  ResponsiveNavigationMenuItem,
  ResponsiveNavigationMenuLink,
  ResponsiveNavigationMenuList,
  ResponsiveNavigationMenuMobileTrigger,
  ResponsiveNavigationMenuPanel,
  ResponsiveNavigationMenuPositioner,
  ResponsiveNavigationMenuTitle,
  ResponsiveNavigationMenuTrigger,
} from "@/components/ui/responsive-navigation-menu"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  md: "navigation-menu",
} as const

describe("responsive-navigation-menu SSR (Node renderToString)", () => {
  it("renders Native Surface NavigationMenu cleanly at ssrBreakpoint md (hiding MobileTrigger and Panel helpers)", () => {
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
        <ResponsiveNavigationMenu responsive={THREE_WAY_RESPONSIVE}>
          <ResponsiveNavigationMenuMobileTrigger>
            Open Menu
          </ResponsiveNavigationMenuMobileTrigger>
          <ResponsiveNavigationMenuPanel>
            <ResponsiveNavigationMenuHeader>
              <ResponsiveNavigationMenuTitle>
                Site Nav
              </ResponsiveNavigationMenuTitle>
              <ResponsiveNavigationMenuDescription>
                Browse sections
              </ResponsiveNavigationMenuDescription>
            </ResponsiveNavigationMenuHeader>
            <ResponsiveNavigationMenuList>
              <ResponsiveNavigationMenuItem value="products">
                <ResponsiveNavigationMenuTrigger>
                  Products
                </ResponsiveNavigationMenuTrigger>
                <ResponsiveNavigationMenuIndicator />
                <ResponsiveNavigationMenuContent>
                  <ResponsiveNavigationMenuLink href="#analytics">
                    Analytics
                  </ResponsiveNavigationMenuLink>
                </ResponsiveNavigationMenuContent>
              </ResponsiveNavigationMenuItem>
              <ResponsiveNavigationMenuItem>
                <ResponsiveNavigationMenuLink href="#pricing" active>
                  Pricing
                </ResponsiveNavigationMenuLink>
              </ResponsiveNavigationMenuItem>
            </ResponsiveNavigationMenuList>
            <ResponsiveNavigationMenuFooter>
              <span>Footer Action</span>
            </ResponsiveNavigationMenuFooter>
          </ResponsiveNavigationMenuPanel>
        </ResponsiveNavigationMenu>
      </ResponsiveProvider>,
    )

    expect(html).toContain('data-slot="navigation-menu"')
    expect(html).not.toContain('aria-label="Navigation"')
    expect(html).toContain('data-slot="navigation-menu-indicator"')
    expect(html).toContain("Products")
    expect(html).toContain("Pricing")
    expect(html).toContain('aria-current="page"')
    expect(html).not.toContain("Open Menu")
    expect(html).not.toContain("Site Nav")
    expect(html).not.toContain("Footer Action")
  })

  it("propagates ResponsiveNavigationMenuItem disabled on Native Surface, forwards navProps, and preserves stock data-slot on MobileTrigger", () => {
    const nativeHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
        <ResponsiveNavigationMenu
          id="primary-nav"
          data-testid="root-nav"
          responsive={THREE_WAY_RESPONSIVE}
        >
          <ResponsiveNavigationMenuList>
            <ResponsiveNavigationMenuItem value="enterprise" disabled>
              <ResponsiveNavigationMenuTrigger>
                Enterprise
              </ResponsiveNavigationMenuTrigger>
              <ResponsiveNavigationMenuContent>
                <ResponsiveNavigationMenuLink href="#ent">
                  Plans
                </ResponsiveNavigationMenuLink>
              </ResponsiveNavigationMenuContent>
            </ResponsiveNavigationMenuItem>
            <ResponsiveNavigationMenuItem value="nested-host">
              <ResponsiveNavigationMenu
                aria-label="Nested tools"
                responsive={THREE_WAY_RESPONSIVE}
              >
                <ResponsiveNavigationMenuList>
                  <ResponsiveNavigationMenuItem>
                    <ResponsiveNavigationMenuLink href="#sdk">
                      SDK
                    </ResponsiveNavigationMenuLink>
                  </ResponsiveNavigationMenuItem>
                </ResponsiveNavigationMenuList>
              </ResponsiveNavigationMenu>
            </ResponsiveNavigationMenuItem>
          </ResponsiveNavigationMenuList>
        </ResponsiveNavigationMenu>
      </ResponsiveProvider>,
    )

    expect(nativeHtml).toContain('id="primary-nav"')
    expect(nativeHtml).toContain('data-testid="root-nav"')
    expect(nativeHtml).toMatch(
      /<button[^>]*data-disabled=""[^>]*aria-disabled="true"[^>]*data-slot="navigation-menu-trigger"[^>]*>Enterprise/,
    )
    expect(nativeHtml).toContain("group/navigation-menu")

    const drawerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base" ssrInputCapability="fine">
        <ResponsiveNavigationMenu responsive={THREE_WAY_RESPONSIVE}>
          <ResponsiveNavigationMenuMobileTrigger>
            Open Drawer
          </ResponsiveNavigationMenuMobileTrigger>
        </ResponsiveNavigationMenu>
      </ResponsiveProvider>,
    )
    expect(drawerHtml).toContain('data-slot="drawer-trigger"')
    expect(drawerHtml).toContain('data-navigation-menu-part="mobile-trigger"')
    expect(drawerHtml).not.toContain(
      'data-slot="responsive-navigation-menu-mobile-trigger"',
    )

    const sheetHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="sm" ssrInputCapability="fine">
        <ResponsiveNavigationMenu responsive={THREE_WAY_RESPONSIVE}>
          <ResponsiveNavigationMenuMobileTrigger>
            Open Sheet
          </ResponsiveNavigationMenuMobileTrigger>
        </ResponsiveNavigationMenu>
      </ResponsiveProvider>,
    )
    expect(sheetHtml).toContain('data-slot="sheet-trigger"')
    expect(sheetHtml).toContain('data-navigation-menu-part="mobile-trigger"')
  })

  it("renders adapted Drawer and Sheet SSR cleanly without NavigationMenu primitives for both Accordion and Drilldown roots", () => {
    for (const ssrBreakpoint of ["base", "sm"] as const) {
      for (const Root of [
        ResponsiveNavigationMenu,
        ResponsiveNavigationMenuDrilldown,
      ]) {
        const html = renderToString(
          <ResponsiveProvider
            ssrBreakpoint={ssrBreakpoint}
            ssrInputCapability="fine"
          >
            <Root responsive={THREE_WAY_RESPONSIVE}>
              <ResponsiveNavigationMenuMobileTrigger>
                Open Nav
              </ResponsiveNavigationMenuMobileTrigger>
              <ResponsiveNavigationMenuList>
                <ResponsiveNavigationMenuItem value="docs">
                  <ResponsiveNavigationMenuTrigger>
                    Docs
                  </ResponsiveNavigationMenuTrigger>
                  <ResponsiveNavigationMenuIndicator />
                  <ResponsiveNavigationMenuContent>
                    <ResponsiveNavigationMenuLink href="#start">
                      Quick Start
                    </ResponsiveNavigationMenuLink>
                  </ResponsiveNavigationMenuContent>
                </ResponsiveNavigationMenuItem>
                <ResponsiveNavigationMenuItem>
                  <ResponsiveNavigationMenuLink href="#blog">
                    Blog
                  </ResponsiveNavigationMenuLink>
                </ResponsiveNavigationMenuItem>
              </ResponsiveNavigationMenuList>
              <ResponsiveNavigationMenuPositioner />
            </Root>
          </ResponsiveProvider>,
        )

        expect(html).toContain("Open Nav")
        expect(html).not.toContain('data-slot="navigation-menu"')
        expect(html).not.toContain('data-slot="navigation-menu-list"')
        expect(html).not.toContain('data-slot="navigation-menu-indicator"')
      }
    }
  })

  it("renders ResponsiveNavigationMenuDemo cleanly via renderToString", () => {
    const html = renderToString(<ResponsiveNavigationMenuDemo />)
    expect(html).toContain("Products")
    expect(html).toContain("Pricing")
  })

  it("strips root-only props on nested NavigationMenu in Native Surface SSR while forwarding DOM props", () => {
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
        <ResponsiveNavigationMenu responsive={THREE_WAY_RESPONSIVE}>
          <ResponsiveNavigationMenuList>
            <ResponsiveNavigationMenuItem value="host">
              <ResponsiveNavigationMenu
                id="nested-nav-ssr"
                data-testid="nested-nav-ssr"
                aria-label="Nested tools"
                responsive={THREE_WAY_RESPONSIVE}
                open={true}
                defaultOpen={true}
                onOpenChange={() => {}}
                modal={false}
                align="end"
                drawerProps={{ showSwipeHandle: false }}
                sheetProps={{ disablePointerDismissal: true }}
              >
                <ResponsiveNavigationMenuList>
                  <ResponsiveNavigationMenuItem>
                    <ResponsiveNavigationMenuLink href="#sdk">
                      SDK
                    </ResponsiveNavigationMenuLink>
                  </ResponsiveNavigationMenuItem>
                </ResponsiveNavigationMenuList>
              </ResponsiveNavigationMenu>
            </ResponsiveNavigationMenuItem>
          </ResponsiveNavigationMenuList>
        </ResponsiveNavigationMenu>
      </ResponsiveProvider>,
    )

    expect(html).toContain('id="nested-nav-ssr"')
    expect(html).toContain('data-testid="nested-nav-ssr"')
    expect(html).not.toMatch(/\bresponsive=/)
    expect(html).not.toMatch(/\bopen(?:=|\s|>)/)
    expect(html).not.toMatch(/\bdefaultopen=/i)
    expect(html).not.toMatch(/\bmodal=/)
    expect(html).not.toMatch(/\balign=/)
    expect(html).not.toMatch(/\bdrawerprops=/i)
    expect(html).not.toMatch(/\bsheetprops=/i)
  })

  it("wires Root render, Trigger nativeButton, and Content keepMounted on Native Surface SSR", () => {
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
        <ResponsiveNavigationMenu
          responsive={THREE_WAY_RESPONSIVE}
          render={<section data-custom-root="ssr" />}
        >
          <ResponsiveNavigationMenuList>
            <ResponsiveNavigationMenuItem value="seo">
              <ResponsiveNavigationMenuTrigger
                nativeButton={false}
                render={<span data-custom-trigger="ssr" />}
              >
                SEO Guides
              </ResponsiveNavigationMenuTrigger>
              <ResponsiveNavigationMenuContent keepMounted>
                <ResponsiveNavigationMenuLink href="#seo-link">
                  Keep Mounted Link
                </ResponsiveNavigationMenuLink>
              </ResponsiveNavigationMenuContent>
            </ResponsiveNavigationMenuItem>
          </ResponsiveNavigationMenuList>
        </ResponsiveNavigationMenu>
      </ResponsiveProvider>,
    )

    expect(html).toMatch(
      /<section[^>]*data-custom-root="ssr"[^>]*data-slot="navigation-menu"/,
    )
    expect(html).toMatch(
      /<span[^>]*data-custom-trigger="ssr"[^>]*role="button"[^>]*tabindex="0"[^>]*>SEO Guides/,
    )
    expect(html).not.toMatch(/\bnativebutton=/i)
    expect(html).toContain("Keep Mounted Link")
  })

  it("applies resting active-link background reset on ResponsiveNavigationMenuList when indicatorActivePolicy='rest' and SSR-renders wrapped Panel Header/Footer/Positioner safely", () => {
    function CustomNavHeader() {
      return (
        <ResponsiveNavigationMenuHeader>
          <ResponsiveNavigationMenuTitle>
            Wrapped Title
          </ResponsiveNavigationMenuTitle>
          <ResponsiveNavigationMenuDescription>
            Wrapped Description
          </ResponsiveNavigationMenuDescription>
        </ResponsiveNavigationMenuHeader>
      )
    }

    function CustomNavFooter() {
      return (
        <ResponsiveNavigationMenuFooter>
          <span>Wrapped Footer</span>
        </ResponsiveNavigationMenuFooter>
      )
    }

    function CustomPositioner() {
      return <ResponsiveNavigationMenuPositioner align="end" />
    }

    const nativeHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
        <ResponsiveNavigationMenu responsive={THREE_WAY_RESPONSIVE}>
          <ResponsiveNavigationMenuPanel>
            <CustomNavHeader />
            <ResponsiveNavigationMenuList
              data-testid="rest-list"
              indicator
              indicatorActivePolicy="rest"
            >
              <ResponsiveNavigationMenuItem>
                <ResponsiveNavigationMenuLink href="#home" active>
                  Home
                </ResponsiveNavigationMenuLink>
              </ResponsiveNavigationMenuItem>
            </ResponsiveNavigationMenuList>
            <CustomNavFooter />
          </ResponsiveNavigationMenuPanel>
          <CustomPositioner />
        </ResponsiveNavigationMenu>
      </ResponsiveProvider>,
    )

    const restListTag =
      /<ul[^>]*data-testid="rest-list"[^>]*>/.exec(nativeHtml)?.[0] ?? ""
    expect(restListTag).toContain(
      "**:data-[slot=navigation-menu-link]:data-active:bg-transparent",
    )
    expect(nativeHtml).not.toContain("Wrapped Title")
    expect(nativeHtml).not.toContain("Wrapped Footer")

    // Adapted SSR with wrapped Header & Footer renders without error
    const adaptedHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="sm" ssrInputCapability="fine">
        <ResponsiveNavigationMenu responsive={THREE_WAY_RESPONSIVE} open>
          <ResponsiveNavigationMenuMobileTrigger>
            Open Wrapped
          </ResponsiveNavigationMenuMobileTrigger>
          <ResponsiveNavigationMenuPanel>
            <CustomNavHeader />
            <ResponsiveNavigationMenuList>
              <ResponsiveNavigationMenuItem>
                <ResponsiveNavigationMenuLink href="#home">
                  Home
                </ResponsiveNavigationMenuLink>
              </ResponsiveNavigationMenuItem>
            </ResponsiveNavigationMenuList>
            <CustomNavFooter />
          </ResponsiveNavigationMenuPanel>
        </ResponsiveNavigationMenu>
      </ResponsiveProvider>,
    )
    expect(adaptedHtml).toContain("Open Wrapped")
  })

  it("omits default aria-label on standalone <nav> with zero warnings and warns once in dev when explicit <nav> aria-label contains 'navigation'", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      const unlabelledHtml = renderToString(
        <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
          <ResponsiveNavigationMenu responsive={THREE_WAY_RESPONSIVE}>
            <ResponsiveNavigationMenuList>
              <ResponsiveNavigationMenuItem>
                <ResponsiveNavigationMenuLink href="#home">
                  Home
                </ResponsiveNavigationMenuLink>
              </ResponsiveNavigationMenuItem>
            </ResponsiveNavigationMenuList>
          </ResponsiveNavigationMenu>
        </ResponsiveProvider>,
      )
      expect(unlabelledHtml).not.toContain('aria-label="Navigation"')
      expect(warnSpy).not.toHaveBeenCalled()

      const whitespaceLabelHtml = renderToString(
        <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
          <ResponsiveNavigationMenu
            aria-label="   "
            responsive={THREE_WAY_RESPONSIVE}
          >
            <ResponsiveNavigationMenuList>
              <ResponsiveNavigationMenuItem>
                <ResponsiveNavigationMenuLink href="#home">
                  Home
                </ResponsiveNavigationMenuLink>
              </ResponsiveNavigationMenuItem>
            </ResponsiveNavigationMenuList>
          </ResponsiveNavigationMenu>
        </ResponsiveProvider>,
      )
      expect(whitespaceLabelHtml).not.toContain("aria-label=")
      expect(warnSpy).not.toHaveBeenCalled()

      const cleanLabelHtml = renderToString(
        <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
          <ResponsiveNavigationMenu
            aria-label="Primary"
            responsive={THREE_WAY_RESPONSIVE}
          >
            <ResponsiveNavigationMenuList>
              <ResponsiveNavigationMenuItem>
                <ResponsiveNavigationMenuLink href="#home">
                  Home
                </ResponsiveNavigationMenuLink>
              </ResponsiveNavigationMenuItem>
            </ResponsiveNavigationMenuList>
          </ResponsiveNavigationMenu>
        </ResponsiveProvider>,
      )
      expect(cleanLabelHtml).toContain('aria-label="Primary"')
      expect(warnSpy).not.toHaveBeenCalled()

      // Explicit redundant "navigation" word warns once per unique label in dev
      const redundantTree = (
        <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
          <ResponsiveNavigationMenu
            aria-label="Site navigation"
            responsive={THREE_WAY_RESPONSIVE}
          >
            <ResponsiveNavigationMenuList>
              <ResponsiveNavigationMenuItem>
                <ResponsiveNavigationMenuLink href="#home">
                  Home
                </ResponsiveNavigationMenuLink>
              </ResponsiveNavigationMenuItem>
            </ResponsiveNavigationMenuList>
          </ResponsiveNavigationMenu>
        </ResponsiveProvider>
      )
      renderToString(redundantTree)
      renderToString(redundantTree)
      expect(warnSpy).toHaveBeenCalledTimes(1)
      expect(String(warnSpy.mock.calls[0]?.[0])).toContain("Site navigation")
    } finally {
      warnSpy.mockRestore()
    }
  })
})
