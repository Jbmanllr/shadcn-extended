import fs from "node:fs"
import path from "node:path"
import { createRef, type ComponentProps, type ReactNode } from "react"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import { ResponsiveNavigationMenuDemo } from "../../../registry/base/examples/navigation/responsive-navigation-menu-demo"
import { assembleRegistryObject } from "../../../scripts/build-registry.mjs"
import { extractImportSpecifiers } from "../../../scripts/lib/registry-scan.mjs"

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

const ROOT_DIR = path.resolve(import.meta.dirname, "../../..")
const COMPONENT_PATHS = [
  path.join(
    ROOT_DIR,
    "registry/base/ui/navigation/responsive-navigation-menu-core.tsx",
  ),
  path.join(
    ROOT_DIR,
    "registry/base/ui/navigation/responsive-navigation-menu.tsx",
  ),
]
const DEMO_PATH = path.join(
  ROOT_DIR,
  "registry/base/examples/navigation/responsive-navigation-menu-demo.tsx",
)

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  md: "navigation-menu",
} as const

afterEach(() => {
  vi.resetModules()
  vi.doUnmock("@/components/ui/drawer")
  vi.doUnmock("@/components/ui/sheet")
  vi.doUnmock("@/components/ui/responsive-overlay")
})

describe("responsive-navigation-menu manifest & static invariants", () => {
  it("declares exact dependencies with zero use-input-capability, zero motion/react, subpath @base-ui/react/* imports, and zero useEffect", () => {
    const registry = assembleRegistryObject()
    const uiItem = registry.items.find(
      (item) => item.name === "responsive-navigation-menu",
    )
    const demoItem = registry.items.find(
      (item) => item.name === "responsive-navigation-menu-demo",
    )

    expect(uiItem).toBeDefined()
    expect(uiItem?.type).toBe("registry:ui")
    expect(uiItem?.meta).toEqual({ base: "base", tier: 3 })
    expect(uiItem?.dependencies).toEqual([
      "@base-ui/react",
      "cn",
      "lucide-react",
    ])
    expect(uiItem?.registryDependencies).toEqual([
      "navigation-menu",
      "accordion",
      "drawer",
      "sheet",
      "Jbmanllr/shadcn-extended/responsive-overlay",
      "Jbmanllr/shadcn-extended/responsive-action-sheet",
      "Jbmanllr/shadcn-extended/responsive-engine",
    ])

    expect(demoItem).toBeDefined()
    expect(demoItem?.type).toBe("registry:component")
    expect(demoItem?.meta).toEqual({ base: "base", tier: 3 })
    expect(demoItem?.registryDependencies).toContain(
      "Jbmanllr/shadcn-extended/responsive-navigation-menu",
    )

    const source = COMPONENT_PATHS.map((filePath) =>
      fs.readFileSync(filePath, "utf8"),
    ).join("\n")
    const specifiers = extractImportSpecifiers(source)

    expect(specifiers).not.toContain("@base-ui/react")
    expect(
      specifiers.some((spec) => spec.includes("use-input-capability")),
    ).toBe(false)
    expect(specifiers.some((spec) => spec.includes("motion"))).toBe(false)
    expect(source).not.toMatch(/\buseEffect\b/)

    const demoSource = fs.readFileSync(DEMO_PATH, "utf8")
    const demoSpecifiers = extractImportSpecifiers(demoSource)
    expect(demoSpecifiers).not.toContain("@base-ui/react")
    expect(demoSpecifiers.some((spec) => spec.includes("motion"))).toBe(false)
  })
})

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

describe("responsive-navigation-menu adapted surface contracts (inline overlay harness)", () => {
  async function loadWithInlineOverlayShells() {
    vi.resetModules()
    const capturedDrawerActionsRefs: Array<unknown> = []
    const capturedSheetActionsRefs: Array<unknown> = []

    const actualDrawer = await vi.importActual<
      typeof import("@/components/ui/drawer")
    >("@/components/ui/drawer")
    const actualSheet = await vi.importActual<
      typeof import("@/components/ui/sheet")
    >("@/components/ui/sheet")

    vi.doMock("@/components/ui/drawer", () => ({
      ...actualDrawer,
      Drawer: ({
        actionsRef,
        children,
      }: ComponentProps<typeof actualDrawer.Drawer>) => {
        capturedDrawerActionsRefs.push(actionsRef)
        return (
          <div data-mock-drawer="">
            {typeof children === "function"
              ? children({ payload: undefined })
              : children}
          </div>
        )
      },
      DrawerTrigger: ({
        children,
        ...props
      }: ComponentProps<typeof actualDrawer.DrawerTrigger>) => (
        <button
          data-slot="drawer-trigger"
          {...(props as ComponentProps<"button">)}
        >
          {children}
        </button>
      ),
      DrawerClose: ({
        children,
        ...props
      }: ComponentProps<typeof actualDrawer.DrawerClose>) => (
        <button
          data-slot="drawer-close"
          {...(props as ComponentProps<"button">)}
        >
          {children}
        </button>
      ),
      DrawerTitle: ({
        children,
        ...props
      }: ComponentProps<typeof actualDrawer.DrawerTitle>) => (
        <h2 data-slot="drawer-title" {...(props as ComponentProps<"h2">)}>
          {children}
        </h2>
      ),
    }))

    vi.doMock("@/components/ui/sheet", () => ({
      ...actualSheet,
      Sheet: ({
        actionsRef,
        children,
      }: ComponentProps<typeof actualSheet.Sheet>) => {
        capturedSheetActionsRefs.push(actionsRef)
        return (
          <div data-mock-sheet="">
            {typeof children === "function"
              ? children({ payload: undefined })
              : children}
          </div>
        )
      },
      SheetTrigger: ({
        children,
        ...props
      }: ComponentProps<typeof actualSheet.SheetTrigger>) => (
        <button
          data-slot="sheet-trigger"
          {...(props as ComponentProps<"button">)}
        >
          {children}
        </button>
      ),
    }))

    // Load responsive-overlay AFTER mocking drawer/sheet so ResponsiveAdaptedOverlayRoot
    // binds to the mocked host Drawer and Sheet roots.
    const actualOverlay = await import("@/components/ui/responsive-overlay")

    vi.doMock("@/components/ui/responsive-overlay", () => ({
      ...actualOverlay,
      ResponsiveDrawerContentShell: ({
        children,
        className,
        "aria-label": ariaLabel,
        "aria-labelledby": ariaLabelledBy,
      }: {
        readonly children?: ReactNode
        readonly className?: string
        readonly "aria-label"?: string
        readonly "aria-labelledby"?: string
      }) => (
        <div
          data-mock-drawer-shell=""
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          className={className}
        >
          {children}
        </div>
      ),
      ResponsiveSheetContentShell: ({
        children,
        className,
        "aria-label": ariaLabel,
        "aria-labelledby": ariaLabelledBy,
      }: {
        readonly children?: ReactNode
        readonly className?: string
        readonly "aria-label"?: string
        readonly "aria-labelledby"?: string
      }) => (
        <div
          data-mock-sheet-shell=""
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          className={className}
        >
          {children}
        </div>
      ),
    }))

    const navMod = await import("@/components/ui/responsive-navigation-menu")
    const providerMod = await import("@/components/ui/responsive-provider")
    return {
      navMod,
      providerMod,
      capturedDrawerActionsRefs,
      capturedSheetActionsRefs,
    }
  }

  it("wires consumer actionsRef to Drawer and Sheet, forwards navProps once across multiple Lists, preserves Accordion data-disabled, and applies consumer padding overrides", async () => {
    const {
      navMod,
      providerMod,
      capturedDrawerActionsRefs,
      capturedSheetActionsRefs,
    } = await loadWithInlineOverlayShells()

    const drawerActionsRef = createRef<{
      unmount: () => void
      close: () => void
    }>()
    const accordionDrawerHtml = renderToString(
      <providerMod.ResponsiveProvider ssrBreakpoint="base">
        <navMod.ResponsiveNavigationMenu
          id="mobile-nav"
          data-testid="adapted-nav"
          actionsRef={drawerActionsRef}
          responsive={THREE_WAY_RESPONSIVE}
          open
          value="products"
        >
          <navMod.ResponsiveNavigationMenuPanel>
            <navMod.ResponsiveNavigationMenuList>
              <navMod.ResponsiveNavigationMenuItem value="products">
                <navMod.ResponsiveNavigationMenuTrigger>
                  Products
                </navMod.ResponsiveNavigationMenuTrigger>
                <navMod.ResponsiveNavigationMenuContent className="px-6 pb-8">
                  <navMod.ResponsiveNavigationMenuLink href="#analytics">
                    Analytics
                  </navMod.ResponsiveNavigationMenuLink>
                </navMod.ResponsiveNavigationMenuContent>
              </navMod.ResponsiveNavigationMenuItem>
              <navMod.ResponsiveNavigationMenuItem value="locked" disabled>
                <navMod.ResponsiveNavigationMenuTrigger>
                  Locked Section
                </navMod.ResponsiveNavigationMenuTrigger>
                <navMod.ResponsiveNavigationMenuContent>
                  <p>Hidden</p>
                </navMod.ResponsiveNavigationMenuContent>
              </navMod.ResponsiveNavigationMenuItem>
            </navMod.ResponsiveNavigationMenuList>
            <navMod.ResponsiveNavigationMenuList>
              <navMod.ResponsiveNavigationMenuItem>
                <navMod.ResponsiveNavigationMenuLink href="#pricing">
                  Pricing
                </navMod.ResponsiveNavigationMenuLink>
              </navMod.ResponsiveNavigationMenuItem>
            </navMod.ResponsiveNavigationMenuList>
          </navMod.ResponsiveNavigationMenuPanel>
        </navMod.ResponsiveNavigationMenu>
      </providerMod.ResponsiveProvider>,
    )

    // Consumer actionsRef passed straight to Drawer root
    expect(capturedDrawerActionsRefs[0]).toBe(drawerActionsRef)

    // Single <nav> landmark rendered even with two Lists, carrying forwarded navProps
    expect(accordionDrawerHtml.match(/<nav\b/g)?.length).toBe(1)
    expect(accordionDrawerHtml).toContain('id="mobile-nav"')
    expect(accordionDrawerHtml).toContain('data-testid="adapted-nav"')

    // AccordionItem disabled propagates to AccordionTrigger with native disabled + data-disabled styling
    const lockedTriggerMatch = accordionDrawerHtml.match(
      /<button[^>]*>Locked Section/,
    )
    expect(lockedTriggerMatch?.[0]).toContain('data-slot="accordion-trigger"')
    expect(lockedTriggerMatch?.[0]).toContain('disabled=""')
    expect(lockedTriggerMatch?.[0]).toContain('data-disabled=""')
    expect(lockedTriggerMatch?.[0]).toContain(
      "data-disabled:pointer-events-none",
    )
    expect(lockedTriggerMatch?.[0]).toContain("data-disabled:opacity-50")

    // cn() puts default padding BEFORE className so consumer px-6 pb-8 overrides px-2 pb-2
    expect(accordionDrawerHtml).toContain("px-6 pb-8")
    expect(accordionDrawerHtml).not.toMatch(/class="[^"]*px-2[^"]*px-6/)

    // Adapted inContent links enforce 44px touch height (min-h-11)
    expect(accordionDrawerHtml).toMatch(
      /<a[^>]*data-slot="responsive-navigation-menu-link"[^>]*min-h-11[^>]*>Analytics/,
    )

    // Sheet root also receives consumer actionsRef
    const sheetActionsRef = createRef<{
      unmount: () => void
      close: () => void
    }>()
    renderToString(
      <providerMod.ResponsiveProvider ssrBreakpoint="sm">
        <navMod.ResponsiveNavigationMenu
          actionsRef={sheetActionsRef}
          responsive={THREE_WAY_RESPONSIVE}
          open
        >
          <navMod.ResponsiveNavigationMenuList>
            <navMod.ResponsiveNavigationMenuItem>
              <navMod.ResponsiveNavigationMenuLink href="#home">
                Home
              </navMod.ResponsiveNavigationMenuLink>
            </navMod.ResponsiveNavigationMenuItem>
          </navMod.ResponsiveNavigationMenuList>
        </navMod.ResponsiveNavigationMenu>
      </providerMod.ResponsiveProvider>,
    )
    expect(capturedSheetActionsRefs[0]).toBe(sheetActionsRef)
  })

  it("propagates ResponsiveNavigationMenuItem disabled to Drawer Drilldown and Sheet Drilldown triggers and preserves cn() padding override order", async () => {
    const { navMod, providerMod } = await loadWithInlineOverlayShells()

    const drawerDrilldownHtml = renderToString(
      <providerMod.ResponsiveProvider ssrBreakpoint="base">
        <navMod.ResponsiveNavigationMenuDrilldown
          responsive={THREE_WAY_RESPONSIVE}
          open
          value="open-sec"
        >
          <navMod.ResponsiveNavigationMenuList>
            <navMod.ResponsiveNavigationMenuItem value="open-sec">
              <navMod.ResponsiveNavigationMenuTrigger>
                Open Section
              </navMod.ResponsiveNavigationMenuTrigger>
              <navMod.ResponsiveNavigationMenuContent
                data-testid="padded-drilldown-content"
                className="p-6"
              >
                <navMod.ResponsiveNavigationMenuLink href="#item">
                  Item
                </navMod.ResponsiveNavigationMenuLink>
              </navMod.ResponsiveNavigationMenuContent>
            </navMod.ResponsiveNavigationMenuItem>
            <navMod.ResponsiveNavigationMenuItem value="disabled-sec" disabled>
              <navMod.ResponsiveNavigationMenuTrigger>
                Disabled Drawer Section
              </navMod.ResponsiveNavigationMenuTrigger>
              <navMod.ResponsiveNavigationMenuContent>
                <p>Blocked</p>
              </navMod.ResponsiveNavigationMenuContent>
            </navMod.ResponsiveNavigationMenuItem>
          </navMod.ResponsiveNavigationMenuList>
        </navMod.ResponsiveNavigationMenuDrilldown>
      </providerMod.ResponsiveProvider>,
    )

    // Drawer drilldown trigger preserves stock data-slot="drawer-trigger" and gets disabled + data-disabled
    expect(drawerDrilldownHtml).toMatch(
      /<button[^>]*data-slot="drawer-trigger"[^>]*disabled=""[^>]*data-navigation-menu-part="trigger"[^>]*data-disabled=""[^>]*>.*Disabled Drawer Section/,
    )
    // Drilldown content cn() allows consumer p-6 to override default p-2
    const paddedContentMatch = drawerDrilldownHtml.match(
      /<div[^>]*data-testid="padded-drilldown-content"[^>]*>/,
    )
    expect(paddedContentMatch?.[0]).toContain("p-6")
    expect(paddedContentMatch?.[0]).not.toMatch(/\bp-2\b/)

    const sheetDrilldownHtml = renderToString(
      <providerMod.ResponsiveProvider ssrBreakpoint="sm">
        <navMod.ResponsiveNavigationMenuDrilldown
          responsive={THREE_WAY_RESPONSIVE}
          open
        >
          <navMod.ResponsiveNavigationMenuList>
            <navMod.ResponsiveNavigationMenuItem
              value="disabled-sheet"
              disabled
            >
              <navMod.ResponsiveNavigationMenuTrigger>
                Disabled Sheet Section
              </navMod.ResponsiveNavigationMenuTrigger>
              <navMod.ResponsiveNavigationMenuContent>
                <p>Blocked</p>
              </navMod.ResponsiveNavigationMenuContent>
            </navMod.ResponsiveNavigationMenuItem>
          </navMod.ResponsiveNavigationMenuList>
        </navMod.ResponsiveNavigationMenuDrilldown>
      </providerMod.ResponsiveProvider>,
    )

    expect(sheetDrilldownHtml).toMatch(
      /<button[^>]*disabled=""[^>]*data-slot="responsive-navigation-menu-trigger"[^>]*data-surface="sheet"[^>]*data-disabled=""[^>]*>.*Disabled Sheet Section/,
    )
  })
})
