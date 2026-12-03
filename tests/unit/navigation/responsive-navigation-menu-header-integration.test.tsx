import { readFileSync } from "node:fs"
import { resolve } from "node:path"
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
  ResponsiveNavigationMenuPositioner,
  ResponsiveNavigationMenuTrigger,
} from "@/components/ui/responsive-navigation-menu"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import {
  NAV_INDICATOR_PSEUDO_CLASS,
  NAV_INDICATOR_TRIGGER_RESET_CLASS,
} from "@/hooks/use-nav-indicator"
import {
  HeaderRetractionLockContext,
  createHeaderRetractionLockController,
} from "@/lib/header-retraction-lock-context"

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  md: "navigation-menu",
} as const

describe("ResponsiveNavigationMenu header integration & Nav Indicator SSR", () => {
  it("preserves standalone SSR markup unchanged outside HeaderRetractionLockContext and without indicator", () => {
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

    expect(html).toContain('data-slot="navigation-menu"')
    expect(html).toContain('data-slot="navigation-menu-list"')
    expect(html).not.toContain("before:w-(--nav-indicator-w,0px)")
    expect(html).not.toContain("data-indicator-visible")
    expect(html).not.toContain("data-indicator-instant")
  })

  it("renders cleanly inside HeaderRetractionLockContext across fixed/absolute headers and adapted Surfaces without server-side lock mutation", () => {
    for (const positionMethod of ["fixed", "absolute"] as const) {
      for (const ssrBreakpoint of ["md", "sm", "base"] as const) {
        for (const Root of [
          ResponsiveNavigationMenu,
          ResponsiveNavigationMenuDrilldown,
        ]) {
          const controller = createHeaderRetractionLockController({
            positionMethod,
          })

          const html = renderToString(
            <ResponsiveProvider
              ssrBreakpoint={ssrBreakpoint}
              ssrInputCapability="fine"
            >
              <HeaderRetractionLockContext value={controller}>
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
              </HeaderRetractionLockContext>
            </ResponsiveProvider>,
          )

          expect(controller.isLocked()).toBe(false)
          if (ssrBreakpoint === "md") {
            expect(html).toContain('data-slot="navigation-menu"')
            expect(html).toContain('data-surface="navigation-menu"')
          } else {
            expect(html).toContain("Open Menu")
            expect(html).not.toContain('data-slot="navigation-menu"')
          }
        }
      }
    }
  })

  it("renders cleanly with explicit ResponsiveNavigationMenuPositioner inside a fixed HeaderRetractionLockContext", () => {
    const controller = createHeaderRetractionLockController({
      positionMethod: "fixed",
    })

    const inheritedHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
        <HeaderRetractionLockContext value={controller}>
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
            </ResponsiveNavigationMenuList>
            <ResponsiveNavigationMenuPositioner />
          </ResponsiveNavigationMenu>
        </HeaderRetractionLockContext>
      </ResponsiveProvider>,
    )

    const overrideHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
        <HeaderRetractionLockContext value={controller}>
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
            </ResponsiveNavigationMenuList>
            <ResponsiveNavigationMenuPositioner positionMethod="absolute" />
          </ResponsiveNavigationMenu>
        </HeaderRetractionLockContext>
      </ResponsiveProvider>,
    )

    expect(inheritedHtml).toContain('data-slot="navigation-menu"')
    expect(overrideHtml).toContain('data-slot="navigation-menu"')
    expect(controller.isLocked()).toBe(false)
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

    for (const ssrBreakpoint of ["base", "sm"] as const) {
      for (const Root of [
        ResponsiveNavigationMenu,
        ResponsiveNavigationMenuDrilldown,
      ]) {
        const adaptedHtml = renderToString(
          <ResponsiveProvider
            ssrBreakpoint={ssrBreakpoint}
            ssrInputCapability="fine"
          >
            <Root responsive={THREE_WAY_RESPONSIVE}>
              <ResponsiveNavigationMenuMobileTrigger>
                Open Nav
              </ResponsiveNavigationMenuMobileTrigger>
              <ResponsiveNavigationMenuList
                indicator
                indicatorActivePolicy="rest"
                onIndicatorChange={onIndicatorChange}
              >
                <ResponsiveNavigationMenuItem>
                  <ResponsiveNavigationMenuLink href="#pricing">
                    Pricing
                  </ResponsiveNavigationMenuLink>
                </ResponsiveNavigationMenuItem>
              </ResponsiveNavigationMenuList>
            </Root>
          </ResponsiveProvider>,
        )

        expect(adaptedHtml).not.toContain("before:w-(--nav-indicator-w,0px)")
        expect(adaptedHtml).not.toMatch(/\bindicator(?:=|\s|>)/i)
        expect(adaptedHtml).not.toMatch(/\bindicatoractivepolicy=/i)
        expect(adaptedHtml).not.toMatch(/\bonindicatorchange=/i)
      }
    }
  })

  it("declares only header-retraction-lock-context and use-nav-indicator as new manifest dependencies without coupling to header, scroll, or input-capability", () => {
    const manifestPath = resolve(
      process.cwd(),
      "registry/base/ui/navigation/responsive-navigation-menu.manifest.json",
    )
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
      readonly registryDependencies: readonly string[]
      readonly dependencies: readonly string[]
    }

    expect(manifest.registryDependencies).toContain(
      "Jbmanllr/shadcn-extended/header-retraction-lock-context",
    )
    expect(manifest.registryDependencies).toContain(
      "Jbmanllr/shadcn-extended/use-nav-indicator",
    )
    expect(manifest.registryDependencies).not.toContain(
      "Jbmanllr/shadcn-extended/responsive-header",
    )
    expect(manifest.registryDependencies).not.toContain(
      "Jbmanllr/shadcn-extended/use-scroll-state",
    )
    expect(manifest.registryDependencies).not.toContain(
      "Jbmanllr/shadcn-extended/use-input-capability",
    )
    expect(manifest.dependencies).toEqual([
      "@base-ui/react",
      "cn",
      "lucide-react",
    ])
  })
})
