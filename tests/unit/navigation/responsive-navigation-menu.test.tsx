import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { createRef, isValidElement, type Ref } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { ResponsiveNavigationMenuDemo } from "../../../registry/shadcn/examples/navigation/responsive-navigation-menu-demo"

import { Accordion } from "@/components/ui/accordion"
import {
  createDrilldownStore,
  DrilldownStoreContext,
} from "@/components/ui/responsive-drilldown"
import { OverlaySlotsProvider } from "@/components/ui/responsive-overlay"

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
    // Nested NavigationMenuPrimitive.Root renders <div>, so explicit aria-label requires role="group" (no axe aria-prohibited-attr)
    expect(html).toMatch(
      /<div[^>]*id="nested-nav-ssr"[^>]*role="group"[^>]*aria-label="Nested tools"|<div[^>]*role="group"[^>]*aria-label="Nested tools"[^>]*id="nested-nav-ssr"/,
    )
    expect(html).not.toMatch(/\bresponsive=/)
    expect(html).not.toMatch(/\bopen(?:=|\s|>)/)
    expect(html).not.toMatch(/\bdefaultopen=/i)
    expect(html).not.toMatch(/\bmodal=/)
    expect(html).not.toMatch(/\balign=/)
    expect(html).not.toMatch(/\bdrawerprops=/i)
    expect(html).not.toMatch(/\bsheetprops=/i)

    // Whitespace aria-label omits aria-label & role="group"; custom render={<nav />} omits role="group"
    const edgeNestedHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
        <ResponsiveNavigationMenu responsive={THREE_WAY_RESPONSIVE}>
          <ResponsiveNavigationMenuList>
            <ResponsiveNavigationMenuItem value="host">
              <ResponsiveNavigationMenu id="ws-nested" aria-label="   ">
                <ResponsiveNavigationMenuList>
                  <ResponsiveNavigationMenuItem>
                    <ResponsiveNavigationMenuLink href="#a">
                      A
                    </ResponsiveNavigationMenuLink>
                  </ResponsiveNavigationMenuItem>
                </ResponsiveNavigationMenuList>
              </ResponsiveNavigationMenu>
              <ResponsiveNavigationMenu
                id="nav-render-nested"
                aria-label="Custom tools"
                render={<nav />}
              >
                <ResponsiveNavigationMenuList>
                  <ResponsiveNavigationMenuItem>
                    <ResponsiveNavigationMenuLink href="#b">
                      B
                    </ResponsiveNavigationMenuLink>
                  </ResponsiveNavigationMenuItem>
                </ResponsiveNavigationMenuList>
              </ResponsiveNavigationMenu>
            </ResponsiveNavigationMenuItem>
          </ResponsiveNavigationMenuList>
        </ResponsiveNavigationMenu>
      </ResponsiveProvider>,
    )
    const wsTag = /<div[^>]*id="ws-nested"[^>]*>/.exec(edgeNestedHtml)?.[0]
    expect(wsTag).toBeDefined()
    expect(wsTag).not.toContain("aria-label=")
    expect(wsTag).not.toContain('role="group"')
    const navRenderTag = /<nav[^>]*id="nav-render-nested"[^>]*>/.exec(
      edgeNestedHtml,
    )?.[0]
    expect(navRenderTag).toBeDefined()
    expect(navRenderTag).toContain('aria-label="Custom tools"')
    expect(navRenderTag).not.toContain('role="group"')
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

      // Explicit redundant "navigation" word does NOT warn during SSR render (deferred to useEffect on client mount)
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
      expect(warnSpy).not.toHaveBeenCalled()
    } finally {
      warnSpy.mockRestore()
    }
  })

  it("decouples manifest and source files completely from responsive-action-sheet and separator", () => {
    const navDir = resolve(process.cwd(), "registry/shadcn/ui/navigation")
    const manifest = JSON.parse(
      readFileSync(
        resolve(navDir, "responsive-navigation-menu.manifest.json"),
        "utf8",
      ),
    ) as { readonly registryDependencies: readonly string[] }

    expect(manifest.registryDependencies).toContain(
      "Jbmanllr/shadcn-extended/responsive-drilldown",
    )
    expect(manifest.registryDependencies).toContain(
      "Jbmanllr/shadcn-extended/react-utils",
    )
    expect(manifest.registryDependencies).not.toContain(
      "Jbmanllr/shadcn-extended/responsive-action-sheet",
    )
    expect(manifest.registryDependencies).not.toContain("separator")

    const importSpecifierRe = /\bfrom\s+["']([^"']+)["']/g
    for (const fileName of [
      "responsive-navigation-menu.tsx",
      "responsive-navigation-menu-core.tsx",
      "responsive-navigation-menu-parts.tsx",
    ]) {
      const source = readFileSync(resolve(navDir, fileName), "utf8")
      const specifiers = [...source.matchAll(importSpecifierRe)].map(
        (match) => match[1] ?? "",
      )
      expect(
        specifiers.filter(
          (spec) =>
            spec.includes("responsive-action-sheet") ||
            spec.endsWith("/separator"),
        ),
        fileName,
      ).toEqual([])
    }
  })

  it("derives Sheet Header close clearance from shared OverlaySlotsProvider", () => {
    const withCloseHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="sm" ssrInputCapability="fine">
        <ResponsiveNavigationMenu responsive={THREE_WAY_RESPONSIVE}>
          <OverlaySlotsProvider showCloseButton={true}>
            <ResponsiveNavigationMenuHeader data-testid="nav-hdr">
              <ResponsiveNavigationMenuTitle>
                Menu
              </ResponsiveNavigationMenuTitle>
            </ResponsiveNavigationMenuHeader>
          </OverlaySlotsProvider>
        </ResponsiveNavigationMenu>
      </ResponsiveProvider>,
    )
    expect(withCloseHtml).toContain('data-has-close=""')
    expect(withCloseHtml).toMatch(/class="[^"]*\bpe-12\b[^"]*"/)

    const withoutCloseHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="sm" ssrInputCapability="fine">
        <ResponsiveNavigationMenu responsive={THREE_WAY_RESPONSIVE}>
          <OverlaySlotsProvider showCloseButton={false}>
            <ResponsiveNavigationMenuHeader data-testid="nav-hdr">
              <ResponsiveNavigationMenuTitle>
                Menu
              </ResponsiveNavigationMenuTitle>
            </ResponsiveNavigationMenuHeader>
          </OverlaySlotsProvider>
        </ResponsiveNavigationMenu>
      </ResponsiveProvider>,
    )
    expect(withoutCloseHtml).not.toContain("data-has-close")
    expect(withoutCloseHtml).not.toMatch(/\bpe-12\b/)
  })

  it("reads DrilldownStore per-item slice on Sheet without sibling cross-talk and throws standard provider error outside root", () => {
    const store = createDrilldownStore({ initialSectionId: "docs" })
    const sheetHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="sm" ssrInputCapability="fine">
        <ResponsiveNavigationMenuDrilldown responsive={THREE_WAY_RESPONSIVE}>
          <DrilldownStoreContext value={store}>
            <ResponsiveNavigationMenuItem value="docs">
              <ResponsiveNavigationMenuTrigger>
                Docs
              </ResponsiveNavigationMenuTrigger>
            </ResponsiveNavigationMenuItem>
            <ResponsiveNavigationMenuItem value="guides">
              <ResponsiveNavigationMenuTrigger>
                Guides
              </ResponsiveNavigationMenuTrigger>
            </ResponsiveNavigationMenuItem>
          </DrilldownStoreContext>
        </ResponsiveNavigationMenuDrilldown>
      </ResponsiveProvider>,
    )

    expect(sheetHtml).toMatch(
      /<button[^>]*aria-expanded="true"[^>]*>.*?Docs<\/span>/,
    )
    expect(sheetHtml).toMatch(
      /<button[^>]*aria-expanded="false"[^>]*>.*?Guides<\/span>/,
    )
    expect(sheetHtml).toMatch(
      /<svg[^>]*class="[^"]*\bms-auto\b[^"]*\brtl:rotate-180\b[^"]*"/,
    )

    expect(() =>
      renderToString(
        <ResponsiveNavigationMenuTrigger>
          Orphan
        </ResponsiveNavigationMenuTrigger>,
      ),
    ).toThrow(
      "ResponsiveNavigationMenuTrigger must be used within ResponsiveNavigationMenu or ResponsiveNavigationMenuDrilldown.",
    )
  })

  it("avoids duplicate useSyncedRenderElementId inside ResponsiveNavigationMenuTitle while preserving explicit and custom render IDs", () => {
    const partsSource = readFileSync(
      resolve(
        process.cwd(),
        "registry/shadcn/ui/navigation/responsive-navigation-menu-parts.tsx",
      ),
      "utf8",
    )
    expect(partsSource).not.toContain("useSyncedRenderElementId")

    const sheetTitlesHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="sm" ssrInputCapability="fine">
        <ResponsiveNavigationMenu responsive={THREE_WAY_RESPONSIVE}>
          <OverlaySlotsProvider showCloseButton={true}>
            <ResponsiveNavigationMenuHeader>
              <ResponsiveNavigationMenuTitle id="explicit-nav-title">
                Explicit
              </ResponsiveNavigationMenuTitle>
              <ResponsiveNavigationMenuTitle
                render={<h4 id="elem-nav-title" />}
              >
                Element
              </ResponsiveNavigationMenuTitle>
              <ResponsiveNavigationMenuTitle
                render={(props) => <h4 {...props} id="fn-nav-title" />}
              >
                Function
              </ResponsiveNavigationMenuTitle>
            </ResponsiveNavigationMenuHeader>
          </OverlaySlotsProvider>
        </ResponsiveNavigationMenu>
      </ResponsiveProvider>,
    )
    expect(sheetTitlesHtml).toContain('id="explicit-nav-title"')
    expect(sheetTitlesHtml).toContain('id="elem-nav-title"')
    expect(sheetTitlesHtml).toContain('id="fn-nav-title"')
  })

  it("inherits stock ghost buttonVariants horizontal padding on adapted links without p-2 or px-3 overrides while keeping multi-line vertical breathing room and font-normal inside content", () => {
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="sm" ssrInputCapability="fine">
        <ResponsiveNavigationMenu responsive={THREE_WAY_RESPONSIVE}>
          <ResponsiveNavigationMenuLink id="top-link" href="#pricing">
            Pricing
          </ResponsiveNavigationMenuLink>
          <Accordion defaultValue={["docs"]}>
            <ResponsiveNavigationMenuItem value="docs">
              <ResponsiveNavigationMenuContent>
                <ResponsiveNavigationMenuLink id="nested-link" href="#start">
                  Quick Start
                </ResponsiveNavigationMenuLink>
              </ResponsiveNavigationMenuContent>
            </ResponsiveNavigationMenuItem>
          </Accordion>
        </ResponsiveNavigationMenu>
      </ResponsiveProvider>,
    )

    const topLinkTag = html.match(/<a[^>]*id="top-link"[^>]*>/)?.[0] ?? ""
    const nestedLinkTag = html.match(/<a[^>]*id="nested-link"[^>]*>/)?.[0] ?? ""

    expect(topLinkTag).toContain("px-2.5")
    expect(topLinkTag).toContain("py-2")
    expect(topLinkTag).toContain("h-auto")
    expect(topLinkTag).toContain("min-h-11")
    expect(topLinkTag).not.toMatch(/(?:^|[\s"])(?:p-2|px-3)(?=$|[\s"])/)
    expect(topLinkTag).not.toContain("font-normal")

    expect(nestedLinkTag).toContain("px-2.5")
    expect(nestedLinkTag).toContain("py-2")
    expect(nestedLinkTag).toContain("font-normal")
    expect(nestedLinkTag).not.toMatch(/(?:^|[\s"])(?:p-2|px-3)(?=$|[\s"])/)
  })

  it("preserves Base UI function-form className on ResponsiveNavigationMenuIndicator and ResponsiveNavigationMenuPositioner without cn() silent drop", async () => {
    const indicatorStates: boolean[] = []
    // eslint-disable-next-line shadcn/require-static-classes -- testing Base UI function-form className parity
    const indicatorClassName = (state: { readonly open: boolean }) => {
      indicatorStates.push(state.open)
      return state.open ? "opacity-100" : "opacity-25"
    }
    const indicatorHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
        <ResponsiveNavigationMenu responsive={THREE_WAY_RESPONSIVE}>
          <ResponsiveNavigationMenuList>
            <ResponsiveNavigationMenuItem value="products">
              <ResponsiveNavigationMenuTrigger>
                Products
                <ResponsiveNavigationMenuIndicator
                  className={indicatorClassName}
                />
                <ResponsiveNavigationMenuIndicator
                  render={<em data-indicator-el="" className="tracking-wide" />}
                  className={indicatorClassName}
                />
                <ResponsiveNavigationMenuIndicator className="italic" />
              </ResponsiveNavigationMenuTrigger>
              <ResponsiveNavigationMenuContent>
                <ResponsiveNavigationMenuLink href="#analytics">
                  Analytics
                </ResponsiveNavigationMenuLink>
              </ResponsiveNavigationMenuContent>
            </ResponsiveNavigationMenuItem>
          </ResponsiveNavigationMenuList>
        </ResponsiveNavigationMenu>
      </ResponsiveProvider>,
    )
    expect(indicatorStates).toEqual([false, false])
    expect(indicatorHtml).toContain("opacity-25")
    expect(indicatorHtml).toContain('data-slot="navigation-menu-indicator"')
    expect(indicatorHtml).toMatch(
      /<em[^>]*data-indicator-el=""[^>]*class="[^"]*\bopacity-25\b[^"]*\btracking-wide\b[^"]*"/,
    )
    expect(indicatorHtml).toMatch(
      /<span[^>]*data-slot="navigation-menu-indicator"[^>]*class="[^"]*\bitalic\b[^"]*"/,
    )

    const renderedPositioners: string[] = []
    const capturedPositionerRefs: Array<Ref<HTMLElement> | undefined> = []
    vi.resetModules()
    vi.doMock("@/components/ui/navigation-menu", async (importOriginal) => {
      const actual =
        await importOriginal<typeof import("@/components/ui/navigation-menu")>()
      return {
        ...actual,
        NavigationMenuPositioner: (
          props: React.ComponentProps<typeof actual.NavigationMenuPositioner>,
        ) => {
          const posProps = {
            className:
              typeof props.className === "string" ? props.className : "",
            ...(props.ref !== undefined ? { ref: props.ref } : {}),
          }
          const element =
            typeof props.render === "function" ? (
              props.render(posProps, {
                open: true,
                side: "bottom",
                align: "start",
                anchorHidden: false,
                instant: false,
              })
            ) : (
              <div {...posProps} />
            )
          capturedPositionerRefs.push(
            isValidElement<{ readonly ref?: Ref<HTMLElement> | undefined }>(
              element,
            )
              ? element.props.ref
              : undefined,
          )
          renderedPositioners.push(renderToString(element))
          return null
        },
      }
    })
    try {
      const { ResponsiveProvider: IsolatedProvider } =
        await import("@/components/ui/responsive-provider")
      const {
        ResponsiveNavigationMenu: IsolatedNav,
        ResponsiveNavigationMenuPositioner: IsolatedPositioner,
      } = await import("@/components/ui/responsive-navigation-menu")
      const positionerRef = createRef<HTMLDivElement>()
      const positionerElementRef = createRef<HTMLElement>()
      renderToString(
        <IsolatedProvider ssrBreakpoint="md" ssrInputCapability="fine">
          <IsolatedNav responsive={THREE_WAY_RESPONSIVE}>
            <IsolatedPositioner
              className={(state) =>
                state.open && state.side === "bottom" ? "pos-fn-open" : ""
              }
            />
            <IsolatedPositioner
              ref={positionerRef}
              render={
                <section ref={positionerElementRef} className="tracking-wide" />
              }
              className={(state) => (state.open ? "italic" : "")}
            />
            <IsolatedPositioner
              render={(renderProps, state) => (
                <article {...renderProps} data-pos-align={state.align} />
              )}
              className={(state) => (state.open ? "underline" : "")}
            />
          </IsolatedNav>
        </IsolatedProvider>,
      )
      expect(
        renderedPositioners.some((out) => out.includes("pos-fn-open")),
      ).toBe(true)
      const sectionPositionerIdx = renderedPositioners.findIndex((out) =>
        out.includes("<section"),
      )
      expect(sectionPositionerIdx).toBeGreaterThanOrEqual(0)
      expect(renderedPositioners[sectionPositionerIdx]).toContain("italic")
      expect(renderedPositioners[sectionPositionerIdx]).toContain(
        "tracking-wide",
      )
      const capturedRef = capturedPositionerRefs[sectionPositionerIdx]
      expect(typeof capturedRef).toBe("function")
      const fakePositioner = { tagName: "SECTION" } as unknown as HTMLDivElement
      if (typeof capturedRef === "function") {
        capturedRef(fakePositioner)
      }
      expect(positionerElementRef.current).toBe(fakePositioner)
      expect(positionerRef.current).toBe(fakePositioner)
      if (typeof capturedRef === "function") {
        capturedRef(null)
      }
      expect(positionerElementRef.current).toBeNull()
      expect(positionerRef.current).toBeNull()
      expect(
        renderedPositioners.some(
          (out) =>
            out.includes("<article") &&
            out.includes("underline") &&
            out.includes('data-pos-align="start"'),
        ),
      ).toBe(true)
    } finally {
      vi.doUnmock("@/components/ui/navigation-menu")
      vi.resetModules()
    }
  })

  it("aligns nested NativeNavigationMenuList start-aligned (justify-start) while keeping top-level NavigationMenuList centered", () => {
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
        <ResponsiveNavigationMenu responsive={THREE_WAY_RESPONSIVE}>
          <ResponsiveNavigationMenuList data-testid="top-native-list">
            <ResponsiveNavigationMenuItem value="products">
              <ResponsiveNavigationMenuTrigger>
                Products
              </ResponsiveNavigationMenuTrigger>
              <ResponsiveNavigationMenuContent keepMounted>
                <ResponsiveNavigationMenu aria-label="Platform tools">
                  <ResponsiveNavigationMenuList data-testid="nested-native-list">
                    <ResponsiveNavigationMenuItem value="sdk">
                      <ResponsiveNavigationMenuTrigger>
                        Developer SDKs
                      </ResponsiveNavigationMenuTrigger>
                    </ResponsiveNavigationMenuItem>
                  </ResponsiveNavigationMenuList>
                </ResponsiveNavigationMenu>
              </ResponsiveNavigationMenuContent>
            </ResponsiveNavigationMenuItem>
          </ResponsiveNavigationMenuList>
        </ResponsiveNavigationMenu>
      </ResponsiveProvider>,
    )

    const topListTag =
      /<ul[^>]*data-testid="top-native-list"[^>]*>/.exec(html)?.[0] ?? ""
    const nestedListTag =
      /<ul[^>]*data-testid="nested-native-list"[^>]*>/.exec(html)?.[0] ?? ""

    expect(topListTag).toContain("justify-center")
    expect(topListTag).not.toContain("justify-start")
    expect(nestedListTag).toContain("justify-start")
    expect(nestedListTag).not.toContain("justify-center")
  })
})
