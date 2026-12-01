import fs from "node:fs"
import path from "node:path"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { ResponsiveNavigationMenuDemo } from "../../registry/base/examples/responsive-navigation-menu-demo"
import { assembleRegistryObject } from "../../scripts/build-registry.mjs"
import { extractImportSpecifiers } from "../../scripts/lib/registry-scan.mjs"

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

const ROOT_DIR = path.resolve(import.meta.dirname, "../..")
const COMPONENT_PATH = path.join(
  ROOT_DIR,
  "registry/base/ui/responsive-navigation-menu.tsx",
)
const DEMO_PATH = path.join(
  ROOT_DIR,
  "registry/base/examples/responsive-navigation-menu-demo.tsx",
)

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  md: "navigation-menu",
} as const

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
      "button",
      "Jbmanllr/shadcn-extended/responsive-overlay",
      "Jbmanllr/shadcn-extended/responsive-action-sheet",
    ])

    expect(demoItem).toBeDefined()
    expect(demoItem?.type).toBe("registry:component")
    expect(demoItem?.meta).toEqual({ base: "base", tier: 3 })
    expect(demoItem?.registryDependencies).toContain(
      "Jbmanllr/shadcn-extended/responsive-navigation-menu",
    )

    const source = fs.readFileSync(COMPONENT_PATH, "utf8")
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
    expect(html).toContain('data-slot="navigation-menu-indicator"')
    expect(html).toContain("Products")
    expect(html).toContain("Pricing")
    expect(html).toContain('aria-current="page"')
    expect(html).not.toContain("Open Menu")
    expect(html).not.toContain("Site Nav")
    expect(html).not.toContain("Footer Action")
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
