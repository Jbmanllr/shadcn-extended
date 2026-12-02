import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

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
    expect(html).toContain('aria-label="Navigation"')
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
})
