import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import {
  act,
  createRef,
  isValidElement,
  type ReactElement,
  type Ref,
} from "react"
import { createRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { SysthemeNavigationMenuDemo } from "../../../registry/shadcn/examples/navigation/systheme-navigation-menu-demo"

import { Accordion } from "@/components/ui/accordion"
import {
  createDrilldownStore,
  DrilldownProvider,
  DrilldownStoreContext,
  useOptionalDrilldownStore,
  type DrilldownStore,
} from "@/components/ui/responsive-drilldown"
import { sheetSurface } from "@/components/ui/sheet-surface"
import { NavigationOverlaySlotsProvider } from "@/components/ui/systheme-navigation-menu-core"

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
  type SysthemeNavigationMenuDrilldownProps,
  type SysthemeNavigationMenuProps,
} from "@/components/ui/systheme-navigation-menu"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  md: "navigation-menu",
} as const

class FakeNavElement {
  readonly nodeType: number
  readonly tagName: string
  readonly namespaceURI = "http://www.w3.org/1999/xhtml"
  readonly ownerDocument: unknown
  readonly style: Record<string, string> = {}
  readonly attributes = new Map<string, string>()
  parentNode: FakeNavElement | null = null
  readonly childNodes: FakeNavElement[] = []
  nodeValue: string | null = null

  constructor(tagName: string, ownerDocument: unknown, nodeType = 1) {
    this.tagName = tagName.toUpperCase()
    this.ownerDocument = ownerDocument
    this.nodeType = nodeType
  }

  get firstChild(): FakeNavElement | null {
    return this.childNodes[0] ?? null
  }

  get isConnected(): boolean {
    return true
  }

  get textContent(): string {
    if (this.nodeType === 3) {
      return this.nodeValue ?? ""
    }
    return this.childNodes.map((child) => child.textContent).join("")
  }

  set textContent(value: string) {
    this.childNodes.length = 0
    if (value.length > 0) {
      const textNode = new FakeNavElement("#text", this.ownerDocument, 3)
      textNode.nodeValue = value
      textNode.parentNode = this
      this.childNodes.push(textNode)
    }
  }

  appendChild(child: FakeNavElement): FakeNavElement {
    child.parentNode = this
    this.childNodes.push(child)
    return child
  }

  insertBefore(
    child: FakeNavElement,
    refNode: FakeNavElement | null,
  ): FakeNavElement {
    child.parentNode = this
    const idx = refNode ? this.childNodes.indexOf(refNode) : -1
    if (idx >= 0) {
      this.childNodes.splice(idx, 0, child)
    } else {
      this.childNodes.push(child)
    }
    return child
  }

  removeChild(child: FakeNavElement): FakeNavElement {
    const idx = this.childNodes.indexOf(child)
    if (idx >= 0) {
      this.childNodes.splice(idx, 1)
    }
    child.parentNode = null
    return child
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, String(value))
  }

  setAttributeNS(_ns: string | null, name: string, value: string): void {
    this.attributes.set(name, String(value))
  }

  removeAttribute(name: string): void {
    this.attributes.delete(name)
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null
  }

  hasAttribute(name: string): boolean {
    return this.attributes.has(name)
  }

  closest(): null {
    return null
  }

  querySelector(): null {
    return null
  }

  querySelectorAll(): FakeNavElement[] {
    return []
  }

  contains(other: unknown): boolean {
    if (other === this) {
      return true
    }
    return this.childNodes.some((child) => child.contains(other))
  }

  focus(): void {}
  addEventListener(): void {}
  removeEventListener(): void {}
}

function installFakeNavDom() {
  ;(
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true

  const fakeDoc = {
    nodeType: 9,
    activeElement: null,
    createElement(tag: string) {
      return new FakeNavElement(tag, fakeDoc, 1)
    },
    createElementNS(_ns: string, tag: string) {
      return new FakeNavElement(tag, fakeDoc, 1)
    },
    createTextNode(text: string) {
      const node = new FakeNavElement("#text", fakeDoc, 3)
      node.nodeValue = text
      return node
    },
    createComment(text: string) {
      const node = new FakeNavElement("#comment", fakeDoc, 8)
      node.nodeValue = text
      return node
    },
    addEventListener() {},
    removeEventListener() {},
  }
  const fakeWin = {
    document: fakeDoc,
    Node: FakeNavElement,
    Element: FakeNavElement,
    HTMLElement: FakeNavElement,
    HTMLButtonElement: FakeNavElement,
    HTMLIFrameElement: class {},
    matchMedia: () => ({
      matches: false,
      media: "",
      addEventListener() {},
      removeEventListener() {},
      removeListener() {},
    }),
    addEventListener() {},
    removeEventListener() {},
  }
  ;(fakeDoc as { defaultView?: unknown }).defaultView = fakeWin

  vi.stubGlobal("window", fakeWin)
  vi.stubGlobal("document", fakeDoc)
  vi.stubGlobal("Node", FakeNavElement)
  vi.stubGlobal("Element", FakeNavElement)
  vi.stubGlobal("HTMLElement", FakeNavElement)

  const rootEl = new FakeNavElement("div", fakeDoc, 1)
  return {
    rootEl,
    cleanup() {
      vi.unstubAllGlobals()
      ;(
        globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
      ).IS_REACT_ACT_ENVIRONMENT = undefined
    },
  }
}

function findFakeBySlot(
  node: FakeNavElement,
  slot: string,
): FakeNavElement | null {
  if (node.getAttribute("data-slot") === slot) {
    return node
  }
  for (const child of node.childNodes) {
    const found = findFakeBySlot(child, slot)
    if (found !== null) {
      return found
    }
  }
  return null
}

describe("systheme-navigation-menu SSR (Node renderToString)", () => {
  it("renders Native Surface NavigationMenu cleanly at ssrBreakpoint md (hiding MobileTrigger and Panel helpers)", () => {
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
        <SysthemeNavigationMenu
          sheetSurface={sheetSurface}
          responsive={THREE_WAY_RESPONSIVE}
        >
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
          sheetSurface={sheetSurface}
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
                sheetSurface={sheetSurface}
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
        <SysthemeNavigationMenu
          sheetSurface={sheetSurface}
          responsive={THREE_WAY_RESPONSIVE}
        >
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
        <SysthemeNavigationMenu
          sheetSurface={sheetSurface}
          responsive={THREE_WAY_RESPONSIVE}
        >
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
            <Root sheetSurface={sheetSurface} responsive={THREE_WAY_RESPONSIVE}>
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
        <SysthemeNavigationMenu
          sheetSurface={sheetSurface}
          responsive={THREE_WAY_RESPONSIVE}
        >
          <SysthemeNavigationMenuList>
            <SysthemeNavigationMenuItem value="host">
              <SysthemeNavigationMenu
                id="nested-nav-ssr"
                data-testid="nested-nav-ssr"
                aria-label="Nested tools"
                sheetSurface={sheetSurface}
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
        <SysthemeNavigationMenu
          sheetSurface={sheetSurface}
          responsive={THREE_WAY_RESPONSIVE}
        >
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
          sheetSurface={sheetSurface}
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
        <SysthemeNavigationMenu
          sheetSurface={sheetSurface}
          responsive={THREE_WAY_RESPONSIVE}
        >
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
        <SysthemeNavigationMenu
          sheetSurface={sheetSurface}
          responsive={THREE_WAY_RESPONSIVE}
          open
        >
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
          <SysthemeNavigationMenu
            sheetSurface={sheetSurface}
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
      expect(unlabelledHtml).not.toContain('aria-label="Navigation"')
      expect(warnSpy).not.toHaveBeenCalled()

      const whitespaceLabelHtml = renderToString(
        <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
          <SysthemeNavigationMenu
            aria-label="   "
            sheetSurface={sheetSurface}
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
            sheetSurface={sheetSurface}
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
            sheetSurface={sheetSurface}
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

  it("decouples manifest and source files completely from responsive-overlay, sheet, responsive-action-sheet, and separator", () => {
    const navDir = resolve(process.cwd(), "registry/shadcn/ui/navigation")
    const manifest = JSON.parse(
      readFileSync(
        resolve(navDir, "systheme-navigation-menu.manifest.json"),
        "utf8",
      ),
    ) as { readonly registryDependencies: readonly string[] }

    expect(manifest.registryDependencies).toContain(
      "Jbmanllr/systheme/drawer-surface",
    )
    expect(manifest.registryDependencies).toContain(
      "Jbmanllr/systheme/use-adaptive-overlay",
    )
    expect(manifest.registryDependencies).toContain(
      "Jbmanllr/systheme/overlay-surface-contract",
    )
    expect(manifest.registryDependencies).toContain(
      "Jbmanllr/systheme/responsive-drilldown",
    )
    expect(manifest.registryDependencies).toContain(
      "Jbmanllr/systheme/react-utils",
    )
    expect(manifest.registryDependencies).not.toContain(
      "Jbmanllr/systheme/responsive-overlay",
    )
    expect(manifest.registryDependencies).not.toContain("sheet")
    expect(manifest.registryDependencies).not.toContain(
      "Jbmanllr/systheme/sheet-surface",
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
            spec.includes("responsive-overlay") ||
            spec.includes("sheet-surface") ||
            spec.endsWith("/sheet") ||
            spec.includes("responsive-action-sheet") ||
            spec.endsWith("/separator"),
        ),
        fileName,
      ).toEqual([])
    }
  })

  it("enforces compile-time sheetSurface narrowing and runtime fallback to drawer when sheetSurface is omitted", () => {
    const validDefaultProps: SysthemeNavigationMenuProps = {
      responsive: { base: "drawer", md: "navigation-menu" },
    }
    const validOptInProps: SysthemeNavigationMenuProps = {
      sheetSurface,
      responsive: THREE_WAY_RESPONSIVE,
      sheetProps: { disablePointerDismissal: true },
    }
    const validDrilldownOptInProps: SysthemeNavigationMenuDrilldownProps = {
      sheetSurface,
      responsive: THREE_WAY_RESPONSIVE,
      sheetProps: { disablePointerDismissal: true },
    }
    // @ts-expect-error "sheet" in responsive requires opt-in sheetSurface
    const invalidSheetResponsive: SysthemeNavigationMenuProps = {
      responsive: { base: "drawer", sm: "sheet", md: "navigation-menu" },
    }
    // @ts-expect-error sheetProps requires opt-in sheetSurface
    const invalidSheetProps: SysthemeNavigationMenuProps = {
      responsive: { base: "drawer", md: "navigation-menu" },
      sheetProps: { disablePointerDismissal: true },
    }
    // @ts-expect-error "sheet-left" in Drilldown responsive requires opt-in sheetSurface
    const invalidDrilldownSheet: SysthemeNavigationMenuDrilldownProps = {
      responsive: { base: "sheet-left", md: "navigation-menu" },
    }
    expect([
      validDefaultProps,
      validOptInProps,
      validDrilldownOptInProps,
      invalidSheetResponsive,
      invalidSheetProps,
      invalidDrilldownSheet,
    ]).toBeDefined()

    const fallbackHtml = renderToString(
      <ResponsiveProvider
        ssrBreakpoint="sm"
        defaultResponsive={{ base: "sheet", sm: "sheet", md: "sheet" }}
      >
        <SysthemeNavigationMenu>
          <SysthemeNavigationMenuMobileTrigger>
            Fallback Trigger
          </SysthemeNavigationMenuMobileTrigger>
        </SysthemeNavigationMenu>
      </ResponsiveProvider>,
    )
    expect(fallbackHtml).toContain('data-slot="drawer-trigger"')
    expect(fallbackHtml).toContain('data-surface="drawer"')
    expect(fallbackHtml).not.toContain('data-surface="sheet"')
  })

  it("derives Sheet Header close clearance from NavigationOverlaySlotsProvider", () => {
    const withCloseHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="sm" ssrInputCapability="fine">
        <SysthemeNavigationMenu
          sheetSurface={sheetSurface}
          responsive={THREE_WAY_RESPONSIVE}
        >
          <NavigationOverlaySlotsProvider showCloseButton={true}>
            <SysthemeNavigationMenuHeader data-testid="nav-hdr">
              <SysthemeNavigationMenuTitle>Menu</SysthemeNavigationMenuTitle>
            </SysthemeNavigationMenuHeader>
          </NavigationOverlaySlotsProvider>
        </SysthemeNavigationMenu>
      </ResponsiveProvider>,
    )
    expect(withCloseHtml).toContain('data-has-close=""')
    expect(withCloseHtml).toMatch(/class="[^"]*\bpe-12\b[^"]*"/)

    const withoutCloseHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="sm" ssrInputCapability="fine">
        <SysthemeNavigationMenu
          sheetSurface={sheetSurface}
          responsive={THREE_WAY_RESPONSIVE}
        >
          <NavigationOverlaySlotsProvider showCloseButton={false}>
            <SysthemeNavigationMenuHeader data-testid="nav-hdr">
              <SysthemeNavigationMenuTitle>Menu</SysthemeNavigationMenuTitle>
            </SysthemeNavigationMenuHeader>
          </NavigationOverlaySlotsProvider>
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
        <SysthemeNavigationMenuDrilldown
          sheetSurface={sheetSurface}
          responsive={THREE_WAY_RESPONSIVE}
        >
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
        <SysthemeNavigationMenu
          sheetSurface={sheetSurface}
          responsive={THREE_WAY_RESPONSIVE}
        >
          <NavigationOverlaySlotsProvider showCloseButton={true}>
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
          </NavigationOverlaySlotsProvider>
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
        <SysthemeNavigationMenu
          sheetSurface={sheetSurface}
          responsive={THREE_WAY_RESPONSIVE}
        >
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
        <SysthemeNavigationMenu
          sheetSurface={sheetSurface}
          responsive={THREE_WAY_RESPONSIVE}
        >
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
          <IsolatedNav
            sheetSurface={sheetSurface}
            responsive={THREE_WAY_RESPONSIVE}
          >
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
        <SysthemeNavigationMenu
          sheetSurface={sheetSurface}
          responsive={THREE_WAY_RESPONSIVE}
        >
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

  it("gates Sheet Drilldown sub-panel LTR/RTL slide transforms under motion-safe so RTL never overrides reduced-motion cascade (Neon F8 / #2)", async () => {
    const env = installFakeNavDom()
    const root = createRoot(env.rootEl as unknown as HTMLElement)
    try {
      await act(async () => {
        root.render(
          <ResponsiveProvider ssrBreakpoint="sm" ssrInputCapability="fine">
            <SysthemeNavigationMenuDrilldown
              open
              sheetSurface={sheetSurface}
              responsive={{ base: "sheet" }}
            >
              <DrilldownProvider initialSectionId="docs">
                <SysthemeNavigationMenuItem value="docs">
                  <SysthemeNavigationMenuTrigger>
                    Docs
                  </SysthemeNavigationMenuTrigger>
                  <SysthemeNavigationMenuContent>
                    <SysthemeNavigationMenuLink href="#guide">
                      Guide
                    </SysthemeNavigationMenuLink>
                  </SysthemeNavigationMenuContent>
                </SysthemeNavigationMenuItem>
              </DrilldownProvider>
            </SysthemeNavigationMenuDrilldown>
          </ResponsiveProvider>,
        )
      })

      const panel = findFakeBySlot(
        env.rootEl,
        "systheme-navigation-menu-drilldown-panel",
      )
      expect(panel).not.toBeNull()
      const panelTokens = (panel!.getAttribute("class") ?? "")
        .split(/\s+/)
        .filter(Boolean)
      expect(panelTokens).toContain("motion-safe:starting:translate-x-2")
      expect(panelTokens).toContain("motion-safe:rtl:starting:-translate-x-2")
      expect(panelTokens).toContain("motion-reduce:transition-none")
      expect(panelTokens).not.toContain("starting:translate-x-2")
      expect(panelTokens).not.toContain("rtl:starting:-translate-x-2")
      expect(panelTokens).not.toContain("motion-reduce:starting:translate-x-0")
    } finally {
      await act(async () => {
        root.unmount()
      })
      env.cleanup()
    }
  })

  it("resolves showCloseButton consistently across OverlaySlotsProvider, ResponsiveDrawerContentShell, ResponsiveSheetContentShell, and body clearance (Neon F3)", () => {
    const inspectPanel = (
      surface: "drawer" | "sheet",
      showCloseButton?:
        boolean | { readonly drawer?: boolean; readonly sheet?: boolean },
    ) => {
      let providerShowClose: boolean | undefined
      let shellShowClose: boolean | undefined
      let bodyClassName: string | undefined

      function InspectPanel() {
        const panelEl = SysthemeNavigationMenuPanel({
          showCloseButton,
          children: (
            <SysthemeNavigationMenuList>
              <SysthemeNavigationMenuItem>
                <SysthemeNavigationMenuLink href="#docs">
                  Docs
                </SysthemeNavigationMenuLink>
              </SysthemeNavigationMenuItem>
            </SysthemeNavigationMenuList>
          ),
        }) as ReactElement<{
          readonly children?: ReactElement
        }>
        // SysthemeNavigationMenuPanel delegates to NavigationOverlayShell (a function component)
        const shellOuter = (
          panelEl.type as (props: Record<string, unknown>) => ReactElement<{
            readonly children: ReactElement<{
              readonly showCloseButton?: boolean
              readonly children: ReactElement<{
                readonly showCloseButton?: boolean
                readonly children: readonly ReactElement<{
                  readonly className?: string
                  readonly children?: readonly ReactElement<{
                    readonly className?: string
                  }>[]
                }>[]
              }>
            }>
          }>
        )(panelEl.props as Record<string, unknown>)
        // SysthemeNavigationMenuPanelPresenceContext -> OverlaySlotsProvider -> Shell -> [leading, body, trailing]
        const slotsProvider = shellOuter.props.children
        providerShowClose = slotsProvider.props.showCloseButton
        const contentShell = slotsProvider.props.children
        shellShowClose = contentShell.props.showCloseButton
        const shellChildren = contentShell.props.children
        if (Array.isArray(shellChildren)) {
          bodyClassName = shellChildren[1]?.props.className
        } else {
          const fragmentChildren = (
            shellChildren as unknown as ReactElement<{
              readonly children: readonly ReactElement<{
                readonly className?: string
              }>[]
            }>
          ).props.children
          bodyClassName = fragmentChildren[1]?.props.className
        }
        return null
      }

      renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <SysthemeNavigationMenu
            open
            sheetSurface={sheetSurface}
            responsive={{ base: surface }}
          >
            <InspectPanel />
          </SysthemeNavigationMenu>
        </ResponsiveProvider>,
      )

      return { providerShowClose, shellShowClose, bodyClassName }
    }

    // Drawer default: false on both provider & shell, no top clearance
    const drawerDefault = inspectPanel("drawer")
    expect(drawerDefault.providerShowClose).toBe(false)
    expect(drawerDefault.shellShowClose).toBe(false)
    expect(drawerDefault.bodyClassName ?? "").not.toContain("pt-12")

    // Drawer explicit true: true on both provider & shell, top clearance applied
    const drawerExplicitTrue = inspectPanel("drawer", true)
    expect(drawerExplicitTrue.providerShowClose).toBe(true)
    expect(drawerExplicitTrue.shellShowClose).toBe(true)
    expect(drawerExplicitTrue.bodyClassName).toContain("pt-12")

    // Sheet default: true on both provider & shell, top clearance applied
    const sheetDefault = inspectPanel("sheet")
    expect(sheetDefault.providerShowClose).toBe(true)
    expect(sheetDefault.shellShowClose).toBe(true)
    expect(sheetDefault.bodyClassName).toContain("pt-12")

    // Sheet explicit false: false on both provider & shell, no top clearance
    const sheetExplicitFalse = inspectPanel("sheet", false)
    expect(sheetExplicitFalse.providerShowClose).toBe(false)
    expect(sheetExplicitFalse.shellShowClose).toBe(false)
    expect(sheetExplicitFalse.bodyClassName ?? "").not.toContain("pt-12")

    // Per-surface map override
    const mapDrawer = inspectPanel("drawer", { drawer: true, sheet: false })
    expect(mapDrawer.providerShowClose).toBe(true)
    expect(mapDrawer.shellShowClose).toBe(true)
    expect(mapDrawer.bodyClassName).toContain("pt-12")

    const mapSheet = inspectPanel("sheet", { drawer: true, sheet: false })
    expect(mapSheet.providerShowClose).toBe(false)
    expect(mapSheet.shellShowClose).toBe(false)
    expect(mapSheet.bodyClassName ?? "").not.toContain("pt-12")
  })

  it("merges root className onto adapted navBody and preserves aria-label/aria-labelledby on function-rendered landmarks while omitting them on roleless divs (F20)", () => {
    const inspectAdaptedNavBody = (options: {
      readonly surface: "drawer" | "sheet"
      readonly className?: string
      readonly ariaLabel?: string
      readonly ariaLabelledBy?: string
      readonly render?: React.ComponentProps<
        typeof SysthemeNavigationMenu
      >["render"]
    }) => {
      let capturedNavBody:
        | ReactElement<{
            readonly className?: string
            readonly "aria-label"?: string
            readonly "aria-labelledby"?: string
            readonly role?: string
          }>
        | undefined

      function InspectNavBody() {
        const panelEl = SysthemeNavigationMenuPanel({
          children: (
            <SysthemeNavigationMenuList>
              <SysthemeNavigationMenuItem>
                <SysthemeNavigationMenuLink href="#docs">
                  Docs
                </SysthemeNavigationMenuLink>
              </SysthemeNavigationMenuItem>
            </SysthemeNavigationMenuList>
          ),
        }) as ReactElement
        const shellOuter = (
          panelEl.type as (props: Record<string, unknown>) => ReactElement<{
            readonly children: ReactElement<{
              readonly children: ReactElement<{
                readonly children:
                  | readonly ReactElement<{
                      readonly children?: ReactElement
                    }>[]
                  | ReactElement<{
                      readonly children: readonly ReactElement<{
                        readonly children?: ReactElement
                      }>[]
                    }>
              }>
            }>
          }>
        )(panelEl.props as Record<string, unknown>)
        const contentShell = shellOuter.props.children.props.children
        const shellChildren = contentShell.props.children
        const bodyEl = Array.isArray(shellChildren)
          ? shellChildren[1]
          : (
              shellChildren as ReactElement<{
                readonly children: readonly ReactElement<{
                  readonly children?: ReactElement
                }>[]
              }>
            ).props.children[1]
        capturedNavBody = bodyEl?.props.children as typeof capturedNavBody
        return null
      }

      renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <SysthemeNavigationMenu
            open
            sheetSurface={sheetSurface}
            responsive={{ base: options.surface }}
            className={options.className}
            aria-label={options.ariaLabel}
            aria-labelledby={options.ariaLabelledBy}
            render={options.render}
          >
            <InspectNavBody />
          </SysthemeNavigationMenu>
        </ResponsiveProvider>,
      )

      return capturedNavBody
    }

    // 1. Root className + function-rendered <nav> across both Drawer and Sheet
    for (const surface of ["drawer", "sheet"] as const) {
      let renderCallCount = 0
      const renderFn = (props: React.HTMLAttributes<HTMLElement>) => {
        renderCallCount += 1
        return <nav {...props} />
      }
      const navBody = inspectAdaptedNavBody({
        surface,
        className: "custom-root-nav gap-4",
        ariaLabel: "Products",
        render: renderFn,
      })
      expect(navBody?.type).toBe("nav")
      expect(navBody?.props.className).toContain("flex w-full flex-col")
      expect(navBody?.props.className).toContain("custom-root-nav")
      expect(navBody?.props.className).toContain("gap-4")
      expect(navBody?.props["aria-label"]).toBe("Products")
      expect(renderCallCount).toBe(1)
    }

    // 2. Function-rendered roleless <div> merges root className and strips aria-label (no aria-prohibited-attr)
    const fnDivBody = inspectAdaptedNavBody({
      surface: "drawer",
      className: "custom-div-nav",
      ariaLabel: "Products",
      render: (props) => <div {...props} />,
    })
    expect(fnDivBody?.type).toBe("div")
    expect(fnDivBody?.props.className).toContain("custom-div-nav")
    expect(fnDivBody?.props["aria-label"]).toBeUndefined()

    // 3. Function-rendered <div role="region"> preserves aria-labelledby
    const fnRegionBody = inspectAdaptedNavBody({
      surface: "sheet",
      ariaLabelledBy: "nav-heading",
      render: (props) => <div role="region" {...props} />,
    })
    expect(fnRegionBody?.type).toBe("div")
    expect(fnRegionBody?.props.role).toBe("region")
    expect(fnRegionBody?.props["aria-labelledby"]).toBe("nav-heading")

    // 4. Element-form roleless <div /> still omits aria-label while merging root className
    const elDivBody = inspectAdaptedNavBody({
      surface: "drawer",
      className: "el-div-nav",
      ariaLabel: "Products",
      render: <div />,
    })
    expect(elDivBody?.type).toBe("div")
    expect(elDivBody?.props.className).toContain("el-div-nav")
    expect(elDivBody?.props["aria-label"]).toBeUndefined()
  })

  it("preserves nested Accordion expanded section when a controlled parent declines closure and resets once parent open transitions true -> false (F5)", async () => {
    const env = installFakeNavDom()

    let nestedHasOpenSection: boolean | undefined
    let capturedLinkClick:
      | ((event: {
          readonly defaultPrevented: boolean
          readonly button: number
          readonly metaKey: boolean
          readonly ctrlKey: boolean
          readonly shiftKey: boolean
          readonly altKey: boolean
          readonly nativeEvent: Event
        }) => void)
      | undefined
    const parentOpenChanges: boolean[] = []

    function Harness({
      parentOpen,
    }: {
      readonly parentOpen?: boolean | undefined
    }) {
      return (
        <ResponsiveProvider ssrBreakpoint="base">
          <SysthemeNavigationMenu
            open={parentOpen}
            defaultOpen={parentOpen === undefined ? true : undefined}
            onOpenChange={(next) => {
              parentOpenChanges.push(next)
            }}
            responsive={{ base: "drawer" }}
          >
            <SysthemeNavigationMenu
              defaultValue="sdks"
              render={(props, state) => {
                nestedHasOpenSection = state.open
                return <div {...props} />
              }}
            >
              <SysthemeNavigationMenuLink
                href="#react-sdk"
                render={(props) => {
                  capturedLinkClick = props.onClick as typeof capturedLinkClick
                  return <a {...props} />
                }}
              >
                React SDK
              </SysthemeNavigationMenuLink>
            </SysthemeNavigationMenu>
          </SysthemeNavigationMenu>
        </ResponsiveProvider>
      )
    }

    const root = createRoot(env.rootEl as unknown as HTMLElement)
    try {
      // 1. Controlled parent open={true} declines closure without calling cancel()
      await act(async () => {
        root.render(<Harness parentOpen={true} />)
      })
      expect(nestedHasOpenSection).toBe(true)
      expect(typeof capturedLinkClick).toBe("function")

      await act(async () => {
        capturedLinkClick!({
          defaultPrevented: false,
          button: 0,
          metaKey: false,
          ctrlKey: false,
          shiftKey: false,
          altKey: false,
          nativeEvent: {} as Event,
        })
      })
      expect(parentOpenChanges).toEqual([false])
      // Parent stayed open={true} -> nested Accordion section MUST remain expanded
      expect(nestedHasOpenSection).toBe(true)

      // 2. Parent actually transitions open: true -> false -> nested section resets cleanly
      await act(async () => {
        root.render(<Harness parentOpen={false} />)
      })
      expect(nestedHasOpenSection).toBe(false)
    } finally {
      await act(async () => {
        root.unmount()
      })
      env.cleanup()
    }
  })

  it("reconciles nested Sheet drill-down stack against controlled section value across ignored clicks, ignored Back, programmatic open/switch/close, and parent close (F4)", async () => {
    const env = installFakeNavDom()
    let capturedStore: DrilldownStore | null = null
    let capturedComponentsClick:
      | ((event: {
          readonly defaultPrevented: boolean
          readonly currentTarget: { readonly textContent: string }
          readonly nativeEvent: Event
          readonly preventDefault: () => void
          readonly stopPropagation: () => void
        }) => void)
      | undefined
    const nestedRequests: Array<{
      readonly value: string | null
      readonly reason: string
    }> = []

    function StoreProbe() {
      capturedStore = useOptionalDrilldownStore()
      return null
    }

    function ControlledNestedHarness({
      parentOpen = true,
      nestedValue,
      componentsDisabled = false,
    }: {
      readonly parentOpen?: boolean
      readonly nestedValue: string | null
      readonly componentsDisabled?: boolean
    }) {
      return (
        <ResponsiveProvider ssrBreakpoint="sm" ssrInputCapability="fine">
          <SysthemeNavigationMenuDrilldown
            open={parentOpen}
            sheetSurface={sheetSurface}
            responsive={{ base: "sheet" }}
          >
            <DrilldownProvider initialSectionId="resources">
              <StoreProbe />
              <SysthemeNavigationMenuItem value="resources">
                <SysthemeNavigationMenuTrigger>
                  Resources
                </SysthemeNavigationMenuTrigger>
                <SysthemeNavigationMenuContent>
                  <SysthemeNavigationMenuDrilldown
                    aria-label="Nested guides"
                    value={nestedValue}
                    onValueChange={(next, details) => {
                      nestedRequests.push({
                        value: next,
                        reason: details.reason,
                      })
                    }}
                  >
                    <SysthemeNavigationMenuList>
                      {/* Intentionally place "patterns" before "components" to test reverse-order sibling switches */}
                      <SysthemeNavigationMenuItem value="patterns">
                        <SysthemeNavigationMenuTrigger>
                          Patterns
                        </SysthemeNavigationMenuTrigger>
                        <SysthemeNavigationMenuContent>
                          <SysthemeNavigationMenuLink href="#cards">
                            Cards
                          </SysthemeNavigationMenuLink>
                        </SysthemeNavigationMenuContent>
                      </SysthemeNavigationMenuItem>
                      <SysthemeNavigationMenuItem
                        value="components"
                        disabled={componentsDisabled}
                      >
                        <SysthemeNavigationMenuTrigger
                          render={(props) => {
                            capturedComponentsClick =
                              props.onClick as typeof capturedComponentsClick
                            return <button type="button" {...props} />
                          }}
                        >
                          Components
                        </SysthemeNavigationMenuTrigger>
                        <SysthemeNavigationMenuContent>
                          <SysthemeNavigationMenuLink href="#overlays">
                            Overlays
                          </SysthemeNavigationMenuLink>
                        </SysthemeNavigationMenuContent>
                      </SysthemeNavigationMenuItem>
                    </SysthemeNavigationMenuList>
                  </SysthemeNavigationMenuDrilldown>
                </SysthemeNavigationMenuContent>
              </SysthemeNavigationMenuItem>
            </DrilldownProvider>
          </SysthemeNavigationMenuDrilldown>
        </ResponsiveProvider>
      )
    }

    const root = createRoot(env.rootEl as unknown as HTMLElement)
    try {
      // 1. Controlled value={null}: clicking "Components" notifies owner without pushing if ignored
      await act(async () => {
        root.render(<ControlledNestedHarness nestedValue={null} />)
      })
      expect(capturedStore).not.toBeNull()
      expect(capturedStore!.getSnapshot().depth).toBe(1)
      expect(typeof capturedComponentsClick).toBe("function")

      await act(async () => {
        capturedComponentsClick!({
          defaultPrevented: false,
          currentTarget: { textContent: "Components" },
          nativeEvent: {} as Event,
          preventDefault: () => {},
          stopPropagation: () => {},
        })
      })
      expect(nestedRequests).toEqual([
        { value: "components", reason: "trigger-press" },
      ])
      expect(capturedStore!.getSnapshot().depth).toBe(1)
      expect(env.rootEl.textContent).not.toContain("Overlays")

      // 2. Programmatic controlled value="components" pushes the nested panel
      await act(async () => {
        root.render(<ControlledNestedHarness nestedValue="components" />)
      })
      expect(capturedStore!.getSnapshot().depth).toBe(2)
      expect(capturedStore!.getSnapshot().activeId).toMatch(/::components$/)
      expect(env.rootEl.textContent).toContain("Overlays")

      // 3. Ignored Back request (owner keeps value="components" without calling cancel())
      // MUST NOT remove the active panel from drilldownStore
      await act(async () => {
        capturedStore!.actions.pop()
      })
      expect(nestedRequests).toEqual([
        { value: "components", reason: "trigger-press" },
        { value: null, reason: "close-press" },
      ])
      expect(capturedStore!.getSnapshot().depth).toBe(2)
      expect(capturedStore!.getSnapshot().activeId).toMatch(/::components$/)
      expect(env.rootEl.textContent).toContain("Overlays")

      // 4. Programmatic sibling switch "components" -> "patterns" (earlier sibling in JSX)
      // removes "components" cleanly BEFORE pushing "patterns"
      await act(async () => {
        root.render(<ControlledNestedHarness nestedValue="patterns" />)
      })
      expect(capturedStore!.getSnapshot().depth).toBe(2)
      expect(capturedStore!.getSnapshot().activeId).toMatch(/::patterns$/)
      expect(env.rootEl.textContent).toContain("Cards")
      expect(env.rootEl.textContent).not.toContain("Overlays")

      // 5. Controlled close (value -> null) removes the nested entry cleanly
      await act(async () => {
        root.render(<ControlledNestedHarness nestedValue={null} />)
      })
      expect(capturedStore!.getSnapshot().depth).toBe(1)
      expect(capturedStore!.getSnapshot().activeId).toBe("resources")
      expect(env.rootEl.textContent).not.toContain("Cards")

      // 6. Disabling or closing parent while controlled value="components" removes nested entry
      await act(async () => {
        root.render(<ControlledNestedHarness nestedValue="components" />)
      })
      expect(capturedStore!.getSnapshot().depth).toBe(2)
      await act(async () => {
        root.render(
          <ControlledNestedHarness
            nestedValue="components"
            componentsDisabled={true}
          />,
        )
      })
      expect(capturedStore!.getSnapshot().depth).toBe(1)

      await act(async () => {
        root.render(<ControlledNestedHarness nestedValue="components" />)
      })
      expect(capturedStore!.getSnapshot().depth).toBe(2)
      await act(async () => {
        root.render(
          <ControlledNestedHarness
            parentOpen={false}
            nestedValue="components"
          />,
        )
      })
      expect(capturedStore!.getSnapshot().depth).toBe(1)
    } finally {
      await act(async () => {
        root.unmount()
      })
      env.cleanup()
    }
  })
})
