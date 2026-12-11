import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { NavListDemo } from "../../../registry/shadcn/examples/navigation/nav-list-demo"

import {
  NavLink,
  NavList,
  NavSection,
  useNavListContext,
} from "@/components/ui/nav-list"
import {
  NavigationMenu,
  NavigationMenuList,
} from "@/components/ui/navigation-menu"
import { useDrilldown } from "@/hooks/use-drilldown"

interface RegistryManifest {
  readonly name: string
  readonly type: string
  readonly dependencies?: readonly string[]
  readonly registryDependencies?: readonly string[]
  readonly files?: ReadonlyArray<{
    readonly path: string
    readonly type: string
    readonly target?: string
  }>
  readonly categories?: readonly string[]
  readonly meta?: {
    readonly base?: string
    readonly tier?: number
  }
}

function readManifest(relativePath: string): RegistryManifest {
  const fullPath = resolve(process.cwd(), relativePath)
  return JSON.parse(readFileSync(fullPath, "utf8")) as RegistryManifest
}

function SharedNavItems() {
  return (
    <>
      <NavSection
        value="products"
        title="Products"
        description="Core analytics and SDKs"
      >
        <NavLink href="#analytics" active>
          Analytics
        </NavLink>
        <NavSection value="sdks" title="Developer SDKs">
          <NavLink href="#react-sdk">React SDK</NavLink>
          <NavLink href="#cli-tools">CLI Tools</NavLink>
        </NavSection>
      </NavSection>
      <NavLink href="#pricing">Pricing</NavLink>
    </>
  )
}

describe("NavList unit contracts", () => {
  it("declares exact manifest metadata and dependencies for nav-list", () => {
    const manifest = readManifest(
      "registry/shadcn/ui/navigation/nav-list.manifest.json",
    )

    expect(manifest.name).toBe("nav-list")
    expect(manifest.type).toBe("registry:ui")
    expect(manifest.meta).toEqual({ base: "base", tier: 1 })
    expect(manifest.categories).toEqual(["navigation", "overlay", "responsive"])
    expect(manifest.dependencies).toEqual(["cn"])
    expect(manifest.dependencies).not.toContain("lucide-react")
    expect(manifest.files).toEqual([
      {
        path: "registry/shadcn/ui/navigation/nav-list.tsx",
        type: "registry:ui",
        target: "@ui/nav-list.tsx",
      },
    ])
    expect(manifest.registryDependencies).toEqual(
      expect.arrayContaining([
        "accordion",
        "button",
        "drawer",
        "navigation-menu",
        "Jbmanllr/shadcn-extended/drilldown",
        "Jbmanllr/shadcn-extended/use-drilldown",
        "Jbmanllr/shadcn-extended/react-utils",
      ]),
    )
  })

  it("returns null from useNavListContext outside <NavList> and exposes active mode inside <NavList>", () => {
    let outsideCtx: ReturnType<typeof useNavListContext> | undefined
    let insideCtx: ReturnType<typeof useNavListContext> | undefined

    function ContextProbe({
      capture,
    }: {
      readonly capture: (value: ReturnType<typeof useNavListContext>) => void
    }) {
      capture(useNavListContext())
      return null
    }

    renderToString(
      <>
        <ContextProbe
          capture={(value) => {
            outsideCtx = value
          }}
        />
        <NavList mode="drilldown">
          <ContextProbe
            capture={(value) => {
              insideCtx = value
            }}
          />
        </NavList>
      </>,
    )

    expect(outsideCtx).toBeNull()
    expect(insideCtx?.mode).toBe("drilldown")
  })

  it("renders stock NavigationMenu primitives outside <NavList> with top-level NavigationMenuItem wrapping and bare section links", () => {
    const html = renderToString(
      <NavigationMenu aria-label="Unit desktop nav">
        <NavigationMenuList>
          <SharedNavItems />
        </NavigationMenuList>
      </NavigationMenu>,
    )

    // Top-level NavSection renders stock NavigationMenuItem + NavigationMenuTrigger
    expect(html).toContain('data-slot="navigation-menu-item"')
    expect(html).toContain('data-slot="navigation-menu-trigger"')
    expect(html).toContain("Products")
    // Top-level NavLink wraps in its own NavigationMenuItem + NavigationMenuLink
    expect(html).toContain('data-slot="navigation-menu-link"')
    expect(html).toContain('href="#pricing"')
    // Exactly 2 top-level navigation-menu-item elements (Products section + Pricing link)
    const itemMatches = html.match(/data-slot="navigation-menu-item"/g) ?? []
    expect(itemMatches).toHaveLength(2)
  })

  it("renders bare NavigationMenuLink inside a desktop NavSection without nested NavigationMenuItem", () => {
    const html = renderToString(
      <NavigationMenu value="products" aria-label="Open desktop nav">
        <NavigationMenuList>
          <SharedNavItems />
        </NavigationMenuList>
      </NavigationMenu>,
    )

    // Still only 2 top-level NavigationMenuItem elements; nested links/sections do not emit extra NavigationMenuItem
    const itemMatches = html.match(/data-slot="navigation-menu-item"/g) ?? []
    expect(itemMatches).toHaveLength(2)
  })

  it("is SSR-safe across accordion, drilldown, and nested-drawer modes", () => {
    const accordionHtml = renderToString(
      <NavList mode="accordion">
        <SharedNavItems />
      </NavList>,
    )
    expect(accordionHtml).toContain('data-slot="nav-list"')
    expect(accordionHtml).toContain('data-mode="accordion"')
    expect(accordionHtml).toContain('data-slot="accordion"')
    expect(accordionHtml).toContain('data-slot="accordion-trigger"')
    expect(accordionHtml).toContain("Products")
    expect(accordionHtml).toContain("Pricing")

    const drilldownHtml = renderToString(
      <NavList mode="drilldown">
        <SharedNavItems />
      </NavList>,
    )
    expect(drilldownHtml).toContain('data-slot="nav-list"')
    expect(drilldownHtml).toContain('data-mode="drilldown"')
    expect(drilldownHtml).toContain('data-slot="drilldown"')
    expect(drilldownHtml).toContain('data-drilldown-trigger-to="products"')
    expect(drilldownHtml).toContain("Pricing")
    // Nested links are hidden while root view is active
    expect(drilldownHtml).not.toContain("Analytics")
    expect(drilldownHtml).not.toContain("React SDK")

    const nestedDrawerHtml = renderToString(
      <NavList mode="nested-drawer">
        <SharedNavItems />
      </NavList>,
    )
    expect(nestedDrawerHtml).toContain('data-slot="nav-list"')
    expect(nestedDrawerHtml).toContain('data-mode="nested-drawer"')
    expect(nestedDrawerHtml).toContain('data-slot="drawer-trigger"')
    expect(nestedDrawerHtml).toContain("Products")
    expect(nestedDrawerHtml).toContain("Pricing")
  })

  it("renders nested drilldown views cleanly during SSR for depth 1 and depth 2 stacks", () => {
    function ControlledDrilldownHarness({
      stack,
    }: {
      readonly stack: readonly string[]
    }) {
      const drilldown = useDrilldown({ defaultView: "root", stack })
      return (
        <NavList mode="drilldown" drilldown={drilldown}>
          <SharedNavItems />
        </NavList>
      )
    }

    const depth1Html = renderToString(
      <ControlledDrilldownHarness stack={["root", "products"]} />,
    )
    expect(depth1Html).toContain('data-view="products"')
    expect(depth1Html).toContain("Analytics")
    expect(depth1Html).toContain('data-drilldown-trigger-to="sdks"')
    expect(depth1Html).not.toContain("Pricing")
    expect(depth1Html).not.toContain("React SDK")

    const depth2Html = renderToString(
      <ControlledDrilldownHarness stack={["root", "products", "sdks"]} />,
    )
    expect(depth2Html).toContain('data-view="sdks"')
    expect(depth2Html).toContain("React SDK")
    expect(depth2Html).toContain("CLI Tools")
    expect(depth2Html).not.toContain("Analytics")
    expect(depth2Html).not.toContain("Pricing")
  })

  it("supports button fallback without href and element/function render props in NavLink", () => {
    const html = renderToString(
      <NavList mode="accordion">
        <NavLink active>Action Item</NavLink>
        <NavLink href="#docs" render={<a data-custom="element" />}>
          Element Render
        </NavLink>
        <NavLink
          href="#api"
          active
          render={(props, state) => (
            <a
              {...props}
              data-custom="function"
              data-state-active={String(state.active)}
            />
          )}
        >
          Function Render
        </NavLink>
      </NavList>,
    )

    expect(html).toContain('data-slot="nav-link"')
    expect(html).toContain("<button")
    expect(html).toContain('aria-current="page"')
    expect(html).toContain('data-custom="element"')
    expect(html).toContain('data-custom="function"')
    expect(html).toContain('data-state-active="true"')
  })

  it("declares exact manifest dependencies for nav-list-demo and renders demo SSR cleanly", () => {
    const demoManifest = readManifest(
      "registry/shadcn/examples/navigation/nav-list-demo.manifest.json",
    )

    expect(demoManifest.name).toBe("nav-list-demo")
    expect(demoManifest.type).toBe("registry:component")
    expect(demoManifest.dependencies).toEqual([])
    expect(demoManifest.registryDependencies).toEqual(
      expect.arrayContaining([
        "badge",
        "button",
        "drawer",
        "navigation-menu",
        "toggle-group",
        "Jbmanllr/shadcn-extended/adaptive",
        "Jbmanllr/shadcn-extended/nav-list",
        "Jbmanllr/shadcn-extended/use-adaptive-overlay",
        "Jbmanllr/shadcn-extended/use-drilldown",
      ]),
    )

    const demoHtml = renderToString(<NavListDemo />)
    expect(demoHtml).toContain('aria-label="Nav list interactive demo"')
    expect(demoHtml).toContain("<h4")
    expect(demoHtml).toContain("Accordion")
    expect(demoHtml).toContain("Drilldown")
    expect(demoHtml).toContain("Nested Drawer")
  })
})
