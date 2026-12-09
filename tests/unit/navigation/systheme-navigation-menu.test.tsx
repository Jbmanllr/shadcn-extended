import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { createRef, isValidElement, type Ref } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { SysthemeNavigationMenuDemo } from "../../../registry/shadcn/examples/navigation/systheme-navigation-menu-demo"

import { Accordion } from "@/components/ui/accordion"
import {
  createDrilldownStore,
  DrilldownStoreContext,
} from "@/components/ui/responsive-drilldown"
import { OverlaySlotsProvider } from "@/components/ui/responsive-overlay"

import {
  SysthemeNavigationMenu,
  SysthemeNavigationMenuContent,
  SysthemeNavigationMenuDescription,
  SysthemeNavigationMenuDrilldown,
  SysthemeNavigationMenuFooter,
  SysthemeNavigationMenuHeader,
  SysthemeNavigationMenuIndicator,
  SysthemeNavigationMenuItem,
  SysthemeNavigationMenuLink,
  SysthemeNavigationMenuList,
  SysthemeNavigationMenuMobileTrigger,
  SysthemeNavigationMenuPanel,
  SysthemeNavigationMenuPositioner,
  SysthemeNavigationMenuTitle,
  SysthemeNavigationMenuTrigger,
} from "@/components/ui/systheme-navigation-menu"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  md: "navigation-menu",
} as const

describe("systheme-navigation-menu SSR (Node renderToString)", () => {
  it("renders Native Surface NavigationMenu cleanly at ssrBreakpoint md (hiding MobileTrigger and Panel helpers)", () => {
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
        <SysthemeNavigationMenu responsive={THREE_WAY_RESPONSIVE}>
          <SysthemeNavigationMenuMobileTrigger>
            Open Menu
          </SysthemeNavigationMenuMobileTrigger>
          <SysthemeNavigationMenuPanel>
            <SysthemeNavigationMenuHeader>
              <SysthemeNavigationMenuTitle>
                Site Nav
              </SysthemeNavigationMenuTitle>
              <SysthemeNavigationMenuDescription>
                Browse sections
              </SysthemeNavigationMenuDescription>
            </SysthemeNavigationMenuHeader>
            <SysthemeNavigationMenuList>
              <SysthemeNavigationMenuItem value="products">
                <SysthemeNavigationMenuTrigger>
                  Products
                </SysthemeNavigationMenuTrigger>
                <SysthemeNavigationMenuIndicator />
                <SysthemeNavigationMenuContent>
                  <SysthemeNavigationMenuLink href="#analytics">
                    Analytics
                  </SysthemeNavigationMenuLink>
                </SysthemeNavigationMenuContent>
              </SysthemeNavigationMenuItem>
              <SysthemeNavigationMenuItem>
                <SysthemeNavigationMenuLink href="#pricing" active>
                  Pricing
                </SysthemeNavigationMenuLink>
              </SysthemeNavigationMenuItem>
            </SysthemeNavigationMenuList>
            <SysthemeNavigationMenuFooter>
              <span>Footer Action</span>
            </SysthemeNavigationMenuFooter>
          </SysthemeNavigationMenuPanel>
        </SysthemeNavigationMenu>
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

  it("propagates SysthemeNavigationMenuItem disabled on Native Surface, forwards navProps, and preserves stock data-slot on MobileTrigger", () => {
    const nativeHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
        <SysthemeNavigationMenu
          id="primary-nav"
          data-testid="root-nav"
          responsive={THREE_WAY_RESPONSIVE}
        >
          <SysthemeNavigationMenuList>
            <SysthemeNavigationMenuItem value="enterprise" disabled>
              <SysthemeNavigationMenuTrigger>
                Enterprise
              </SysthemeNavigationMenuTrigger>
              <SysthemeNavigationMenuContent>
                <SysthemeNavigationMenuLink href="#ent">
                  Plans
                </SysthemeNavigationMenuLink>
              </SysthemeNavigationMenuContent>
            </SysthemeNavigationMenuItem>
            <SysthemeNavigationMenuItem value="nested-host">
              <SysthemeNavigationMenu
                aria-label="Nested tools"
                responsive={THREE_WAY_RESPONSIVE}
              >
                <SysthemeNavigationMenuList>
                  <SysthemeNavigationMenuItem>
                    <SysthemeNavigationMenuLink href="#sdk">
                      SDK
                    </SysthemeNavigationMenuLink>
                  </SysthemeNavigationMenuItem>
                </SysthemeNavigationMenuList>
              </SysthemeNavigationMenu>
            </SysthemeNavigationMenuItem>
          </SysthemeNavigationMenuList>
        </SysthemeNavigationMenu>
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
        <SysthemeNavigationMenu responsive={THREE_WAY_RESPONSIVE}>
          <SysthemeNavigationMenuMobileTrigger>
            Open Drawer
          </SysthemeNavigationMenuMobileTrigger>
        </SysthemeNavigationMenu>
      </ResponsiveProvider>,
    )
    expect(drawerHtml).toContain('data-slot="drawer-trigger"')
    expect(drawerHtml).toContain('data-navigation-menu-part="mobile-trigger"')
    expect(drawerHtml).not.toContain(
      'data-slot="systheme-navigation-menu-mobile-trigger"',
    )

    const sheetHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="sm" ssrInputCapability="fine">
        <SysthemeNavigationMenu responsive={THREE_WAY_RESPONSIVE}>
          <SysthemeNavigationMenuMobileTrigger>
            Open Sheet
          </SysthemeNavigationMenuMobileTrigger>
        </SysthemeNavigationMenu>
      </ResponsiveProvider>,
    )
    expect(sheetHtml).toContain('data-slot="sheet-trigger"')
    expect(sheetHtml).toContain('data-navigation-menu-part="mobile-trigger"')
  })

  it("renders adapted Drawer and Sheet SSR cleanly without NavigationMenu primitives for both Accordion and Drilldown roots", () => {
    for (const ssrBreakpoint of ["base", "sm"] as const) {
      for (const Root of [
        SysthemeNavigationMenu,
        SysthemeNavigationMenuDrilldown,
      ]) {
        const html = renderToString(
          <ResponsiveProvider
            ssrBreakpoint={ssrBreakpoint}
            ssrInputCapability="fine"
          >
            <Root responsive={THREE_WAY_RESPONSIVE}>
              <SysthemeNavigationMenuMobileTrigger>
                Open Nav
              </SysthemeNavigationMenuMobileTrigger>
              <SysthemeNavigationMenuList>
                <SysthemeNavigationMenuItem value="docs">
                  <SysthemeNavigationMenuTrigger>
                    Docs
                  </SysthemeNavigationMenuTrigger>
                  <SysthemeNavigationMenuIndicator />
                  <SysthemeNavigationMenuContent>
                    <SysthemeNavigationMenuLink href="#start">
                      Quick Start
                    </SysthemeNavigationMenuLink>
                  </SysthemeNavigationMenuContent>
                </SysthemeNavigationMenuItem>
                <SysthemeNavigationMenuItem>
                  <SysthemeNavigationMenuLink href="#blog">
                    Blog
                  </SysthemeNavigationMenuLink>
                </SysthemeNavigationMenuItem>
              </SysthemeNavigationMenuList>
              <SysthemeNavigationMenuPositioner />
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

  it("renders SysthemeNavigationMenuDemo cleanly via renderToString", () => {
    const html = renderToString(<SysthemeNavigationMenuDemo />)
    expect(html).toContain("Products")
    expect(html).toContain("Pricing")
  })

  it("strips root-only props on nested NavigationMenu in Native Surface SSR while forwarding DOM props", () => {
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
        <SysthemeNavigationMenu responsive={THREE_WAY_RESPONSIVE}>
          <SysthemeNavigationMenuList>
            <SysthemeNavigationMenuItem value="host">
              <SysthemeNavigationMenu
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
                <SysthemeNavigationMenuList>
                  <SysthemeNavigationMenuItem>
                    <SysthemeNavigationMenuLink href="#sdk">
                      SDK
                    </SysthemeNavigationMenuLink>
                  </SysthemeNavigationMenuItem>
                </SysthemeNavigationMenuList>
              </SysthemeNavigationMenu>
            </SysthemeNavigationMenuItem>
          </SysthemeNavigationMenuList>
        </SysthemeNavigationMenu>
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
        <SysthemeNavigationMenu responsive={THREE_WAY_RESPONSIVE}>
          <SysthemeNavigationMenuList>
            <SysthemeNavigationMenuItem value="host">
              <SysthemeNavigationMenu id="ws-nested" aria-label="   ">
                <SysthemeNavigationMenuList>
                  <SysthemeNavigationMenuItem>
                    <SysthemeNavigationMenuLink href="#a">
                      A
                    </SysthemeNavigationMenuLink>
                  </SysthemeNavigationMenuItem>
                </SysthemeNavigationMenuList>
              </SysthemeNavigationMenu>
              <SysthemeNavigationMenu
                id="nav-render-nested"
                aria-label="Custom tools"
                render={<nav />}
              >
                <SysthemeNavigationMenuList>
                  <SysthemeNavigationMenuItem>
                    <SysthemeNavigationMenuLink href="#b">
                      B
                    </SysthemeNavigationMenuLink>
                  </SysthemeNavigationMenuItem>
                </SysthemeNavigationMenuList>
              </SysthemeNavigationMenu>
            </SysthemeNavigationMenuItem>
          </SysthemeNavigationMenuList>
        </SysthemeNavigationMenu>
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
        <SysthemeNavigationMenu
          responsive={THREE_WAY_RESPONSIVE}
          render={<section data-custom-root="ssr" />}
        >
          <SysthemeNavigationMenuList>
            <SysthemeNavigationMenuItem value="seo">
              <SysthemeNavigationMenuTrigger
                nativeButton={false}
                render={<span data-custom-trigger="ssr" />}
              >
                SEO Guides
              </SysthemeNavigationMenuTrigger>
              <SysthemeNavigationMenuContent keepMounted>
                <SysthemeNavigationMenuLink href="#seo-link">
                  Keep Mounted Link
                </SysthemeNavigationMenuLink>
              </SysthemeNavigationMenuContent>
            </SysthemeNavigationMenuItem>
          </SysthemeNavigationMenuList>
        </SysthemeNavigationMenu>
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

  it("applies resting active-link background reset on SysthemeNavigationMenuList when indicatorActivePolicy='rest' and SSR-renders wrapped Panel Header/Footer/Positioner safely", () => {
    function CustomNavHeader() {
      return (
        <SysthemeNavigationMenuHeader>
          <SysthemeNavigationMenuTitle>
            Wrapped Title
          </SysthemeNavigationMenuTitle>
          <SysthemeNavigationMenuDescription>
            Wrapped Description
          </SysthemeNavigationMenuDescription>
        </SysthemeNavigationMenuHeader>
      )
    }

    function CustomNavFooter() {
      return (
        <SysthemeNavigationMenuFooter>
          <span>Wrapped Footer</span>
        </SysthemeNavigationMenuFooter>
      )
    }

    function CustomPositioner() {
      return <SysthemeNavigationMenuPositioner align="end" />
    }

    const nativeHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
        <SysthemeNavigationMenu responsive={THREE_WAY_RESPONSIVE}>
          <SysthemeNavigationMenuPanel>
            <CustomNavHeader />
            <SysthemeNavigationMenuList
              data-testid="rest-list"
              indicator
              indicatorActivePolicy="rest"
            >
              <SysthemeNavigationMenuItem>
                <SysthemeNavigationMenuLink href="#home" active>
                  Home
                </SysthemeNavigationMenuLink>
              </SysthemeNavigationMenuItem>
            </SysthemeNavigationMenuList>
            <CustomNavFooter />
          </SysthemeNavigationMenuPanel>
          <CustomPositioner />
        </SysthemeNavigationMenu>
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
        <SysthemeNavigationMenu responsive={THREE_WAY_RESPONSIVE} open>
          <SysthemeNavigationMenuMobileTrigger>
            Open Wrapped
          </SysthemeNavigationMenuMobileTrigger>
          <SysthemeNavigationMenuPanel>
            <CustomNavHeader />
            <SysthemeNavigationMenuList>
              <SysthemeNavigationMenuItem>
                <SysthemeNavigationMenuLink href="#home">
                  Home
                </SysthemeNavigationMenuLink>
              </SysthemeNavigationMenuItem>
            </SysthemeNavigationMenuList>
            <CustomNavFooter />
          </SysthemeNavigationMenuPanel>
        </SysthemeNavigationMenu>
      </ResponsiveProvider>,
    )
    expect(adaptedHtml).toContain("Open Wrapped")
  })

  it("omits default aria-label on standalone <nav> with zero warnings and warns once in dev when explicit <nav> aria-label contains 'navigation'", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      const unlabelledHtml = renderToString(
        <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
          <SysthemeNavigationMenu responsive={THREE_WAY_RESPONSIVE}>
            <SysthemeNavigationMenuList>
              <SysthemeNavigationMenuItem>
                <SysthemeNavigationMenuLink href="#home">
                  Home
                </SysthemeNavigationMenuLink>
              </SysthemeNavigationMenuItem>
            </SysthemeNavigationMenuList>
          </SysthemeNavigationMenu>
        </ResponsiveProvider>,
      )
      expect(unlabelledHtml).not.toContain('aria-label="Navigation"')
      expect(warnSpy).not.toHaveBeenCalled()

      const whitespaceLabelHtml = renderToString(
        <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
          <SysthemeNavigationMenu
            aria-label="   "
            responsive={THREE_WAY_RESPONSIVE}
          >
            <SysthemeNavigationMenuList>
              <SysthemeNavigationMenuItem>
                <SysthemeNavigationMenuLink href="#home">
                  Home
                </SysthemeNavigationMenuLink>
              </SysthemeNavigationMenuItem>
            </SysthemeNavigationMenuList>
          </SysthemeNavigationMenu>
        </ResponsiveProvider>,
      )
      expect(whitespaceLabelHtml).not.toContain("aria-label=")
      expect(warnSpy).not.toHaveBeenCalled()

      const cleanLabelHtml = renderToString(
        <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
          <SysthemeNavigationMenu
            aria-label="Primary"
            responsive={THREE_WAY_RESPONSIVE}
          >
            <SysthemeNavigationMenuList>
              <SysthemeNavigationMenuItem>
                <SysthemeNavigationMenuLink href="#home">
                  Home
                </SysthemeNavigationMenuLink>
              </SysthemeNavigationMenuItem>
            </SysthemeNavigationMenuList>
          </SysthemeNavigationMenu>
        </ResponsiveProvider>,
      )
      expect(cleanLabelHtml).toContain('aria-label="Primary"')
      expect(warnSpy).not.toHaveBeenCalled()

      // Explicit redundant "navigation" word does NOT warn during SSR render (deferred to useEffect on client mount)
      const redundantTree = (
        <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
          <SysthemeNavigationMenu
            aria-label="Site navigation"
            responsive={THREE_WAY_RESPONSIVE}
          >
            <SysthemeNavigationMenuList>
              <SysthemeNavigationMenuItem>
                <SysthemeNavigationMenuLink href="#home">
                  Home
                </SysthemeNavigationMenuLink>
              </SysthemeNavigationMenuItem>
            </SysthemeNavigationMenuList>
          </SysthemeNavigationMenu>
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
        resolve(navDir, "systheme-navigation-menu.manifest.json"),
        "utf8",
      ),
    ) as { readonly registryDependencies: readonly string[] }

    expect(manifest.registryDependencies).toContain(
      "Jbmanllr/systheme/responsive-drilldown",
    )
    expect(manifest.registryDependencies).toContain(
      "Jbmanllr/systheme/react-utils",
    )
    expect(manifest.registryDependencies).not.toContain(
      "Jbmanllr/systheme/responsive-action-sheet",
    )
    expect(manifest.registryDependencies).not.toContain("separator")

    const importSpecifierRe = /\bfrom\s+["']([^"']+)["']/g
    for (const fileName of [
      "systheme-navigation-menu.tsx",
      "systheme-navigation-menu-core.tsx",
      "systheme-navigation-menu-parts.tsx",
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
        <SysthemeNavigationMenu responsive={THREE_WAY_RESPONSIVE}>
          <OverlaySlotsProvider showCloseButton={true}>
            <SysthemeNavigationMenuHeader data-testid="nav-hdr">
              <SysthemeNavigationMenuTitle>Menu</SysthemeNavigationMenuTitle>
            </SysthemeNavigationMenuHeader>
          </OverlaySlotsProvider>
        </SysthemeNavigationMenu>
      </ResponsiveProvider>,
    )
    expect(withCloseHtml).toContain('data-has-close=""')
    expect(withCloseHtml).toMatch(/class="[^"]*\bpe-12\b[^"]*"/)

    const withoutCloseHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="sm" ssrInputCapability="fine">
        <SysthemeNavigationMenu responsive={THREE_WAY_RESPONSIVE}>
          <OverlaySlotsProvider showCloseButton={false}>
            <SysthemeNavigationMenuHeader data-testid="nav-hdr">
              <SysthemeNavigationMenuTitle>Menu</SysthemeNavigationMenuTitle>
            </SysthemeNavigationMenuHeader>
          </OverlaySlotsProvider>
        </SysthemeNavigationMenu>
      </ResponsiveProvider>,
    )
    expect(withoutCloseHtml).not.toContain("data-has-close")
    expect(withoutCloseHtml).not.toMatch(/\bpe-12\b/)
  })

  it("reads DrilldownStore per-item slice on Sheet without sibling cross-talk and throws standard provider error outside root", () => {
    const store = createDrilldownStore({ initialSectionId: "docs" })
    const sheetHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="sm" ssrInputCapability="fine">
        <SysthemeNavigationMenuDrilldown responsive={THREE_WAY_RESPONSIVE}>
          <DrilldownStoreContext value={store}>
            <SysthemeNavigationMenuItem value="docs">
              <SysthemeNavigationMenuTrigger>
                Docs
              </SysthemeNavigationMenuTrigger>
            </SysthemeNavigationMenuItem>
            <SysthemeNavigationMenuItem value="guides">
              <SysthemeNavigationMenuTrigger>
                Guides
              </SysthemeNavigationMenuTrigger>
            </SysthemeNavigationMenuItem>
          </DrilldownStoreContext>
        </SysthemeNavigationMenuDrilldown>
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
        <SysthemeNavigationMenuTrigger>Orphan</SysthemeNavigationMenuTrigger>,
      ),
    ).toThrow(
      "SysthemeNavigationMenuTrigger must be used within SysthemeNavigationMenu or SysthemeNavigationMenuDrilldown.",
    )
  })

  it("avoids duplicate useSyncedRenderElementId inside SysthemeNavigationMenuTitle while preserving explicit and custom render IDs", () => {
    const partsSource = readFileSync(
      resolve(
        process.cwd(),
        "registry/shadcn/ui/navigation/systheme-navigation-menu-parts.tsx",
      ),
      "utf8",
    )
    expect(partsSource).not.toContain("useSyncedRenderElementId")

    const sheetTitlesHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="sm" ssrInputCapability="fine">
        <SysthemeNavigationMenu responsive={THREE_WAY_RESPONSIVE}>
          <OverlaySlotsProvider showCloseButton={true}>
            <SysthemeNavigationMenuHeader>
              <SysthemeNavigationMenuTitle id="explicit-nav-title">
                Explicit
              </SysthemeNavigationMenuTitle>
              <SysthemeNavigationMenuTitle render={<h4 id="elem-nav-title" />}>
                Element
              </SysthemeNavigationMenuTitle>
              <SysthemeNavigationMenuTitle
                render={(props) => <h4 {...props} id="fn-nav-title" />}
              >
                Function
              </SysthemeNavigationMenuTitle>
            </SysthemeNavigationMenuHeader>
          </OverlaySlotsProvider>
        </SysthemeNavigationMenu>
      </ResponsiveProvider>,
    )
    expect(sheetTitlesHtml).toContain('id="explicit-nav-title"')
    expect(sheetTitlesHtml).toContain('id="elem-nav-title"')
    expect(sheetTitlesHtml).toContain('id="fn-nav-title"')
  })

  it("inherits stock ghost buttonVariants horizontal padding on adapted links without p-2 or px-3 overrides while keeping multi-line vertical breathing room and font-normal inside content", () => {
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="sm" ssrInputCapability="fine">
        <SysthemeNavigationMenu responsive={THREE_WAY_RESPONSIVE}>
          <SysthemeNavigationMenuLink id="top-link" href="#pricing">
            Pricing
          </SysthemeNavigationMenuLink>
          <Accordion defaultValue={["docs"]}>
            <SysthemeNavigationMenuItem value="docs">
              <SysthemeNavigationMenuContent>
                <SysthemeNavigationMenuLink id="nested-link" href="#start">
                  Quick Start
                </SysthemeNavigationMenuLink>
              </SysthemeNavigationMenuContent>
            </SysthemeNavigationMenuItem>
          </Accordion>
        </SysthemeNavigationMenu>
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

  it("preserves Base UI function-form className on SysthemeNavigationMenuIndicator and SysthemeNavigationMenuPositioner without cn() silent drop", async () => {
    const indicatorStates: boolean[] = []
    // eslint-disable-next-line shadcn/require-static-classes -- testing Base UI function-form className parity
    const indicatorClassName = (state: { readonly open: boolean }) => {
      indicatorStates.push(state.open)
      return state.open ? "opacity-100" : "opacity-25"
    }
    const indicatorHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
        <SysthemeNavigationMenu responsive={THREE_WAY_RESPONSIVE}>
          <SysthemeNavigationMenuList>
            <SysthemeNavigationMenuItem value="products">
              <SysthemeNavigationMenuTrigger>
                Products
                <SysthemeNavigationMenuIndicator
                  className={indicatorClassName}
                />
                <SysthemeNavigationMenuIndicator
                  render={<em data-indicator-el="" className="tracking-wide" />}
                  className={indicatorClassName}
                />
                <SysthemeNavigationMenuIndicator className="italic" />
              </SysthemeNavigationMenuTrigger>
              <SysthemeNavigationMenuContent>
                <SysthemeNavigationMenuLink href="#analytics">
                  Analytics
                </SysthemeNavigationMenuLink>
              </SysthemeNavigationMenuContent>
            </SysthemeNavigationMenuItem>
          </SysthemeNavigationMenuList>
        </SysthemeNavigationMenu>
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
        SysthemeNavigationMenu: IsolatedNav,
        SysthemeNavigationMenuPositioner: IsolatedPositioner,
      } = await import("@/components/ui/systheme-navigation-menu")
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
        <SysthemeNavigationMenu responsive={THREE_WAY_RESPONSIVE}>
          <SysthemeNavigationMenuList data-testid="top-native-list">
            <SysthemeNavigationMenuItem value="products">
              <SysthemeNavigationMenuTrigger>
                Products
              </SysthemeNavigationMenuTrigger>
              <SysthemeNavigationMenuContent keepMounted>
                <SysthemeNavigationMenu aria-label="Platform tools">
                  <SysthemeNavigationMenuList data-testid="nested-native-list">
                    <SysthemeNavigationMenuItem value="sdk">
                      <SysthemeNavigationMenuTrigger>
                        Developer SDKs
                      </SysthemeNavigationMenuTrigger>
                    </SysthemeNavigationMenuItem>
                  </SysthemeNavigationMenuList>
                </SysthemeNavigationMenu>
              </SysthemeNavigationMenuContent>
            </SysthemeNavigationMenuItem>
          </SysthemeNavigationMenuList>
        </SysthemeNavigationMenu>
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
