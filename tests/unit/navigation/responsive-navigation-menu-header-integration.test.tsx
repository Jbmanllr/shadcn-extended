import { use } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import {
  ResponsiveNavigationMenu,
  ResponsiveNavigationMenuContent,
  ResponsiveNavigationMenuDrilldown,
  ResponsiveNavigationMenuItem,
  ResponsiveNavigationMenuLink,
  ResponsiveNavigationMenuList,
  ResponsiveNavigationMenuMobileTrigger,
  ResponsiveNavigationMenuTrigger,
} from "@/components/ui/responsive-navigation-menu"
import { ResponsiveNavigationMenuStaticContext } from "@/components/ui/responsive-navigation-menu-core"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import {
  NAV_INDICATOR_PSEUDO_CLASS,
  NAV_INDICATOR_TRIGGER_RESET_CLASS,
} from "@/hooks/use-nav-indicator"
import {
  BarRetractionLockContext,
  createBarRetractionLockController,
} from "@/lib/bar-retraction-lock-context"

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  md: "navigation-menu",
} as const

describe("ResponsiveNavigationMenu bar integration, landmarks & Nav Indicator SSR", () => {
  it("preserves standalone SSR markup unchanged outside BarRetractionLockContext and never demotes standalone labelled <nav>", () => {
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
        <ResponsiveNavigationMenu responsive={THREE_WAY_RESPONSIVE}>
          <ResponsiveNavigationMenuList>
            <ResponsiveNavigationMenuItem value="products">
              <ResponsiveNavigationMenuTrigger>
                Products
              </ResponsiveNavigationMenuTrigger>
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
        </ResponsiveNavigationMenu>
      </ResponsiveProvider>,
    )

    expect(html).toContain('<nav data-slot="navigation-menu"')
    expect(html).toContain('aria-label="Navigation"')
    expect(html).not.toContain('role="group"')
    expect(html).toContain('data-slot="navigation-menu-list"')
    expect(html).not.toContain("before:w-(--nav-indicator-w,0px)")
    expect(html).not.toContain("data-indicator-visible")
    expect(html).not.toContain("data-indicator-instant")

    const labelledStandaloneHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
        <ResponsiveNavigationMenu
          responsive={THREE_WAY_RESPONSIVE}
          aria-label="Main sections"
        >
          <ResponsiveNavigationMenuList>
            <ResponsiveNavigationMenuItem>
              <ResponsiveNavigationMenuLink href="#pricing">
                Pricing
              </ResponsiveNavigationMenuLink>
            </ResponsiveNavigationMenuItem>
          </ResponsiveNavigationMenuList>
        </ResponsiveNavigationMenu>
      </ResponsiveProvider>,
    )

    expect(labelledStandaloneHtml).toContain('<nav data-slot="navigation-menu"')
    expect(labelledStandaloneHtml).toContain('aria-label="Main sections"')
    expect(labelledStandaloneHtml).not.toContain('role="group"')
  })

  it("renders cleanly inside BarRetractionLockContext across fixed/absolute bars and adapted Surfaces without server-side lock mutation", () => {
    for (const positionMethod of ["fixed", "absolute"] as const) {
      for (const ssrBreakpoint of ["md", "sm", "base"] as const) {
        for (const Root of [
          ResponsiveNavigationMenu,
          ResponsiveNavigationMenuDrilldown,
        ]) {
          const controller = createBarRetractionLockController({
            positionMethod,
            popupSide: "bottom",
            orientation: "horizontal",
            insideNavigationLandmark: false,
          })

          const html = renderToString(
            <ResponsiveProvider
              ssrBreakpoint={ssrBreakpoint}
              ssrInputCapability="fine"
            >
              <BarRetractionLockContext value={controller}>
                <Root
                  responsive={THREE_WAY_RESPONSIVE}
                  defaultValue="products"
                  defaultOpen={true}
                >
                  <ResponsiveNavigationMenuMobileTrigger>
                    Open Menu
                  </ResponsiveNavigationMenuMobileTrigger>
                  <ResponsiveNavigationMenuList>
                    <ResponsiveNavigationMenuItem value="products">
                      <ResponsiveNavigationMenuTrigger>
                        Products
                      </ResponsiveNavigationMenuTrigger>
                      <ResponsiveNavigationMenuContent>
                        <ResponsiveNavigationMenuLink href="#analytics">
                          Analytics
                        </ResponsiveNavigationMenuLink>
                      </ResponsiveNavigationMenuContent>
                    </ResponsiveNavigationMenuItem>
                  </ResponsiveNavigationMenuList>
                </Root>
              </BarRetractionLockContext>
            </ResponsiveProvider>,
          )

          expect(controller.isLocked()).toBe(false)
          if (ssrBreakpoint === "md") {
            expect(html).toMatch(/<nav[^>]*data-slot="navigation-menu"/)
            expect(html).toContain('data-surface="navigation-menu"')
            expect(html).toContain('aria-label="Navigation"')
            expect(html).not.toContain('role="group"')
          } else {
            expect(html).toContain("Open Menu")
            expect(html).not.toContain('data-slot="navigation-menu"')
          }
        }
      }
    }
  })

  it("deduplicates root to <div> strictly when insideNavigationLandmark is true without explicit render, omits default aria-label, and applies role='group' only for explicit labels without explicit role", () => {
    const insideNavController = createBarRetractionLockController({
      positionMethod: "fixed",
      popupSide: "bottom",
      orientation: "horizontal",
      insideNavigationLandmark: true,
    })

    // 1. Default (no aria-label, no aria-labelledby, no render): generic <div>, no aria-label, no role
    const unlabelledHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
        <BarRetractionLockContext value={insideNavController}>
          <ResponsiveNavigationMenu responsive={THREE_WAY_RESPONSIVE}>
            <ResponsiveNavigationMenuList>
              <ResponsiveNavigationMenuItem>
                <ResponsiveNavigationMenuLink href="#home">
                  Home
                </ResponsiveNavigationMenuLink>
              </ResponsiveNavigationMenuItem>
            </ResponsiveNavigationMenuList>
          </ResponsiveNavigationMenu>
        </BarRetractionLockContext>
      </ResponsiveProvider>,
    )
    const unlabelledRoot = unlabelledHtml.match(
      /<(div|nav|section)[^>]*data-slot="navigation-menu"[^>]*>/,
    )
    expect(unlabelledRoot?.[1]).toBe("div")
    expect(unlabelledRoot?.[0]).not.toContain("aria-label=")
    expect(unlabelledRoot?.[0]).not.toContain("aria-labelledby=")
    expect(unlabelledRoot?.[0]).not.toContain("role=")

    // 2. Explicit aria-label without role -> role="group"
    const labelledHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
        <BarRetractionLockContext value={insideNavController}>
          <ResponsiveNavigationMenu
            responsive={THREE_WAY_RESPONSIVE}
            aria-label="Product sections"
          >
            <ResponsiveNavigationMenuList>
              <ResponsiveNavigationMenuItem>
                <ResponsiveNavigationMenuLink href="#home">
                  Home
                </ResponsiveNavigationMenuLink>
              </ResponsiveNavigationMenuItem>
            </ResponsiveNavigationMenuList>
          </ResponsiveNavigationMenu>
        </BarRetractionLockContext>
      </ResponsiveProvider>,
    )
    const labelledRoot = labelledHtml.match(
      /<(div|nav|section)[^>]*data-slot="navigation-menu"[^>]*>/,
    )
    expect(labelledRoot?.[1]).toBe("div")
    expect(labelledRoot?.[0]).toContain('role="group"')
    expect(labelledRoot?.[0]).toContain('aria-label="Product sections"')

    // 3. Explicit aria-labelledby without role -> role="group" and no aria-label
    const labelledByHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
        <BarRetractionLockContext value={insideNavController}>
          <ResponsiveNavigationMenu
            responsive={THREE_WAY_RESPONSIVE}
            aria-labelledby="nav-heading"
          >
            <ResponsiveNavigationMenuList>
              <ResponsiveNavigationMenuItem>
                <ResponsiveNavigationMenuLink href="#home">
                  Home
                </ResponsiveNavigationMenuLink>
              </ResponsiveNavigationMenuItem>
            </ResponsiveNavigationMenuList>
          </ResponsiveNavigationMenu>
        </BarRetractionLockContext>
      </ResponsiveProvider>,
    )
    const labelledByRoot = labelledByHtml.match(
      /<(div|nav|section)[^>]*data-slot="navigation-menu"[^>]*>/,
    )
    expect(labelledByRoot?.[1]).toBe("div")
    expect(labelledByRoot?.[0]).toContain('role="group"')
    expect(labelledByRoot?.[0]).toContain('aria-labelledby="nav-heading"')
    expect(labelledByRoot?.[0]).not.toContain("aria-label=")

    // 4. Explicit aria-label WITH explicit role -> preserves consumer role
    const explicitRoleHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
        <BarRetractionLockContext value={insideNavController}>
          <ResponsiveNavigationMenu
            responsive={THREE_WAY_RESPONSIVE}
            aria-label="Product sections"
            role="region"
          >
            <ResponsiveNavigationMenuList>
              <ResponsiveNavigationMenuItem>
                <ResponsiveNavigationMenuLink href="#home">
                  Home
                </ResponsiveNavigationMenuLink>
              </ResponsiveNavigationMenuItem>
            </ResponsiveNavigationMenuList>
          </ResponsiveNavigationMenu>
        </BarRetractionLockContext>
      </ResponsiveProvider>,
    )
    const explicitRoleRoot = explicitRoleHtml.match(
      /<(div|nav|section)[^>]*data-slot="navigation-menu"[^>]*>/,
    )
    expect(explicitRoleRoot?.[1]).toBe("div")
    expect(explicitRoleRoot?.[0]).toContain('role="region"')
    expect(explicitRoleRoot?.[0]).not.toContain('role="group"')

    // 5. Explicit render prop -> does NOT enter deduplicated <div> branch or inject role="group"
    const customRenderHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
        <BarRetractionLockContext value={insideNavController}>
          <ResponsiveNavigationMenu
            responsive={THREE_WAY_RESPONSIVE}
            render={<section />}
            aria-label="Product sections"
          >
            <ResponsiveNavigationMenuList>
              <ResponsiveNavigationMenuItem>
                <ResponsiveNavigationMenuLink href="#home">
                  Home
                </ResponsiveNavigationMenuLink>
              </ResponsiveNavigationMenuItem>
            </ResponsiveNavigationMenuList>
          </ResponsiveNavigationMenu>
        </BarRetractionLockContext>
      </ResponsiveProvider>,
    )
    const customRenderRoot = customRenderHtml.match(
      /<(div|nav|section)[^>]*data-slot="navigation-menu"[^>]*>/,
    )
    expect(customRenderRoot?.[1]).toBe("section")
    expect(customRenderRoot?.[0]).toContain('aria-label="Product sections"')
    expect(customRenderRoot?.[0]).not.toContain('role="group"')
  })

  it("propagates resolved orientation from BarRetractionLockContext through static context so ResponsiveNavigationMenuList switches to vertical column stretch layout", () => {
    function OrientationProbe() {
      const ctx = use(ResponsiveNavigationMenuStaticContext)
      return <span data-probe-orientation={ctx?.orientation ?? "none"} />
    }

    const verticalController = createBarRetractionLockController({
      positionMethod: "fixed",
      popupSide: "right",
      orientation: "vertical",
      insideNavigationLandmark: true,
    })

    const verticalHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
        <BarRetractionLockContext value={verticalController}>
          <ResponsiveNavigationMenu responsive={THREE_WAY_RESPONSIVE}>
            <OrientationProbe />
            <ResponsiveNavigationMenuList data-testid="vertical-list">
              <ResponsiveNavigationMenuItem>
                <ResponsiveNavigationMenuLink href="#home">
                  Home
                </ResponsiveNavigationMenuLink>
              </ResponsiveNavigationMenuItem>
            </ResponsiveNavigationMenuList>
          </ResponsiveNavigationMenu>
        </BarRetractionLockContext>
      </ResponsiveProvider>,
    )

    expect(verticalHtml).toContain('data-probe-orientation="vertical"')
    const verticalListTag =
      verticalHtml.match(/<ul[^>]*data-testid="vertical-list"[^>]*>/)?.[0] ?? ""
    expect(verticalListTag).toContain("flex-col")
    expect(verticalListTag).toContain("items-stretch")

    // Explicit orientation="horizontal" overrides enclosing vertical rail orientation
    const overrideHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
        <BarRetractionLockContext value={verticalController}>
          <ResponsiveNavigationMenu
            responsive={THREE_WAY_RESPONSIVE}
            orientation="horizontal"
          >
            <OrientationProbe />
            <ResponsiveNavigationMenuList data-testid="horizontal-override-list">
              <ResponsiveNavigationMenuItem>
                <ResponsiveNavigationMenuLink href="#home">
                  Home
                </ResponsiveNavigationMenuLink>
              </ResponsiveNavigationMenuItem>
            </ResponsiveNavigationMenuList>
          </ResponsiveNavigationMenu>
        </BarRetractionLockContext>
      </ResponsiveProvider>,
    )

    expect(overrideHtml).toContain('data-probe-orientation="horizontal"')
    const overrideListTag =
      overrideHtml.match(
        /<ul[^>]*data-testid="horizontal-override-list"[^>]*>/,
      )?.[0] ?? ""
    expect(overrideListTag).not.toContain("flex-col")
    expect(overrideListTag).not.toContain("items-stretch")
  })

  it("preserves explicit aria-current values when active is true on the Native Surface", () => {
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
        <ResponsiveNavigationMenu responsive={THREE_WAY_RESPONSIVE}>
          <ResponsiveNavigationMenuList>
            <ResponsiveNavigationMenuItem>
              <ResponsiveNavigationMenuLink
                href="#step-2"
                active
                aria-current="step"
              >
                Step 2
              </ResponsiveNavigationMenuLink>
            </ResponsiveNavigationMenuItem>
            <ResponsiveNavigationMenuItem>
              <ResponsiveNavigationMenuLink href="#home" active>
                Home
              </ResponsiveNavigationMenuLink>
            </ResponsiveNavigationMenuItem>
          </ResponsiveNavigationMenuList>
        </ResponsiveNavigationMenu>
      </ResponsiveProvider>,
    )

    expect(html).toContain('aria-current="step"')
    expect(html).toContain('aria-current="page"')
  })

  it("applies Nav Indicator classes only to top-level Native Surface lists, never to nested lists, Drawer, or Sheet, and never leaks indicator props to DOM", () => {
    const onIndicatorChange = () => {}

    const nativeHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
        <ResponsiveNavigationMenu responsive={THREE_WAY_RESPONSIVE}>
          <ResponsiveNavigationMenuList
            data-testid="top-list"
            indicator
            indicatorActivePolicy="rest"
            onIndicatorChange={onIndicatorChange}
          >
            <ResponsiveNavigationMenuItem value="products">
              <ResponsiveNavigationMenuTrigger>
                Products
              </ResponsiveNavigationMenuTrigger>
              <ResponsiveNavigationMenuContent>
                <ResponsiveNavigationMenuLink href="#analytics">
                  Analytics
                </ResponsiveNavigationMenuLink>
              </ResponsiveNavigationMenuContent>
            </ResponsiveNavigationMenuItem>
            <ResponsiveNavigationMenuItem value="nested-host">
              <ResponsiveNavigationMenu
                aria-label="Nested tools"
                responsive={THREE_WAY_RESPONSIVE}
              >
                <ResponsiveNavigationMenuList
                  data-testid="nested-list"
                  indicator
                  indicatorActivePolicy="rest"
                  onIndicatorChange={onIndicatorChange}
                >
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

    const topListMatch = nativeHtml.match(
      /<ul[^>]*data-testid="top-list"[^>]*>/,
    )
    const nestedListMatch = nativeHtml.match(
      /<ul[^>]*data-testid="nested-list"[^>]*>/,
    )

    expect(topListMatch).not.toBeNull()
    expect(nestedListMatch).not.toBeNull()

    const topListTag = (topListMatch?.[0] ?? "").replaceAll("&#x27;", "'")
    const nestedListTag = (nestedListMatch?.[0] ?? "").replaceAll("&#x27;", "'")

    for (const token of NAV_INDICATOR_PSEUDO_CLASS.split(" ")) {
      expect(topListTag).toContain(token)
    }
    for (const token of NAV_INDICATOR_TRIGGER_RESET_CLASS.split(" ")) {
      expect(topListTag).toContain(token)
    }

    expect(nestedListTag).not.toContain("before:w-(--nav-indicator-w,0px)")
    expect(nestedListTag).not.toContain(
      "**:data-[slot=navigation-menu-trigger]:hover:bg-transparent",
    )

    expect(nativeHtml).not.toMatch(/\bindicator(?:=|\s|>)/i)
    expect(nativeHtml).not.toMatch(/\bindicatoractivepolicy=/i)
    expect(nativeHtml).not.toMatch(/\bonindicatorchange=/i)
    expect(nativeHtml).not.toContain("data-indicator-visible")
    expect(nativeHtml).not.toContain("data-indicator-instant")
  })
})
