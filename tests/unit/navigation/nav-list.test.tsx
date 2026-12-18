// @vitest-environment jsdom
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import {
  act,
  use,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactElement,
} from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { NavListDemo } from "../../../registry/shadcn/examples/navigation/nav-list-demo"
import { createTestRoot } from "../../setup/react-client"

import {
  NavLink,
  NavList,
  NavSection,
  useNavListContext,
  useNavListOverflow,
  useNavListSession,
} from "@/components/ui/shadcn-extended/nav-list"
import { NativeNavSessionContext } from "@/components/ui/shadcn-extended/nav-entries"
import {
  NavigationMenu,
  NavigationMenuList,
} from "@/components/ui/navigation-menu"
import { useDrilldown } from "@/hooks/use-drilldown"
import { RetainedBranch } from "@/lib/react-utils"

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
    expect(manifest.dependencies).toEqual(["@base-ui/react", "cn"])
    expect(manifest.dependencies).not.toContain("lucide-react")
    expect(manifest.files).toEqual([
      {
        path: "registry/shadcn/ui/navigation/nav-list.tsx",
        type: "registry:ui",
        target: "@ui/shadcn-extended/nav-list.tsx",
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

    expect(html).toContain('data-slot="navigation-menu-item"')
    expect(html).toContain('data-slot="navigation-menu-trigger"')
    expect(html).toContain("Products")
    expect(html).toContain('data-slot="navigation-menu-link"')
    expect(html).toContain('href="#pricing"')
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
      ]),
    )

    const demoHtml = renderToString(<NavListDemo />)
    expect(demoHtml).toContain('aria-label="Nav list interactive demo"')
    expect(demoHtml).toContain("<h4")
    expect(demoHtml).toContain("Accordion")
    expect(demoHtml).toContain("Drilldown")
    expect(demoHtml).toContain("Nested Drawer")
  })

  it("merges style, className, refs, attributes, and non-focus event handlers for element-form NavLink render props", () => {
    const root = createTestRoot()
    const navLinkRef: { current: HTMLAnchorElement | null } = { current: null }
    const elementRef: { current: HTMLAnchorElement | null } = { current: null }
    const callOrder: string[] = []
    const onNavigate = vi.fn(() => {
      callOrder.push("navigate")
    })

    root.render(
      <NavList mode="accordion" onNavigate={onNavigate}>
        <NavLink
          ref={navLinkRef}
          href="#docs"
          active
          className="tracking-wide"
          style={{ color: "rgb(255, 0, 0)", paddingLeft: "12px" }}
          data-nav-origin="link"
          aria-describedby="nav-hint"
          onClick={(event) => {
            event.preventDefault()
            callOrder.push("nav-click")
          }}
          onKeyDown={() => {
            callOrder.push("nav-keydown")
          }}
          onKeyUp={() => {
            callOrder.push("nav-keyup")
          }}
          render={
            <a
              ref={elementRef}
              data-custom="element"
              className="italic"
              style={{ color: "rgb(0, 0, 255)", fontWeight: 700 }}
              onClick={() => {
                callOrder.push("element-click")
              }}
              onKeyDown={() => {
                callOrder.push("element-keydown")
              }}
              onKeyUp={() => {
                callOrder.push("element-keyup")
              }}
            />
          }
        >
          Docs
        </NavLink>
        <NavLink
          href="#pricing"
          render={<a data-bare="true" onClick={() => callOrder.push("bare")} />}
        >
          Pricing
        </NavLink>
      </NavList>,
    )

    const anchor = root.container.querySelector<HTMLAnchorElement>(
      'a[data-custom="element"]',
    )
    expect(anchor).not.toBeNull()
    expect(navLinkRef.current).toBe(anchor)
    expect(elementRef.current).toBe(anchor)
    expect(anchor!.getAttribute("data-slot")).toBe("nav-link")
    expect(anchor!.hasAttribute("data-active")).toBe(true)
    expect(anchor!.getAttribute("aria-current")).toBe("page")
    expect(anchor!.getAttribute("data-nav-origin")).toBe("link")
    expect(anchor!.getAttribute("aria-describedby")).toBe("nav-hint")
    expect(anchor!.getAttribute("href")).toBe("#docs")
    expect(anchor!.className).toContain("tracking-wide")
    expect(anchor!.className).toContain("italic")
    expect(anchor!.style.paddingLeft).toBe("12px")
    expect(anchor!.style.color).toBe("rgb(0, 0, 255)")
    expect(anchor!.style.fontWeight).toBe("700")

    act(() => {
      anchor!.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      )
      anchor!.dispatchEvent(
        new KeyboardEvent("keyup", { key: "Enter", bubbles: true }),
      )
      anchor!.dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true }),
      )
    })

    expect(callOrder).toEqual([
      "element-keydown",
      "nav-keydown",
      "element-keyup",
      "nav-keyup",
      "element-click",
      "nav-click",
    ])
    expect(onNavigate).not.toHaveBeenCalled()

    const bareAnchor = root.container.querySelector<HTMLAnchorElement>(
      'a[data-bare="true"]',
    )
    expect(bareAnchor).not.toBeNull()
    act(() => {
      bareAnchor!.dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true }),
      )
    })
    expect(onNavigate).toHaveBeenCalledTimes(1)
    expect(callOrder.slice(-2)).toEqual(["bare", "navigate"])
  })

  it("delivers live session updates to a retained overflow NavList across RetainedBranch", () => {
    const root = createTestRoot()
    const visit = vi.fn()
    const focus = vi.fn()
    const region = vi.fn()
    const close = vi.fn()

    function RetainedOverflowHarness({
      path,
      retained,
    }: {
      readonly path: readonly string[]
      readonly retained: boolean
    }) {
      const overlay = useMemo(
        () => ({
          open: true,
          session: { phase: "live" as const },
          close,
          content: { ref: () => {} },
          hoverCardContent: { ref: () => {} },
          root: { onOpenChangeComplete: () => {} },
        }),
        [],
      )
      const overflow = useMemo(() => ({ path, visit, focus, region }), [path])
      const drawer = useNavListOverflow(overlay, overflow, "accordion")
      const liveElement = (
        <NavList {...drawer.list}>
          <NavSection value="products" title="Products">
            <NavLink href="#overview">Overview</NavLink>
            <NavSection value="tools" title="Tools">
              <NavLink href="#sdk" render={<a data-sdk-link="true" />}>
                SDK
              </NavLink>
            </NavSection>
          </NavSection>
        </NavList>
      )
      const [held, setHeld] = useState<{
        readonly path: readonly string[]
        readonly element: ReactElement
      }>(() => ({ path, element: liveElement }))
      if (!retained && held.path !== path) {
        setHeld({ path, element: liveElement })
      }
      return (
        <RetainedBranch value={retained}>
          {retained ? held.element : liveElement}
        </RetainedBranch>
      )
    }

    root.render(
      <RetainedOverflowHarness path={["products"]} retained={false} />,
    )

    const getButton = (name: string) =>
      Array.from(
        root.container.querySelectorAll<HTMLButtonElement>("button"),
      ).find((button) => button.textContent?.trim() === name)

    expect(getButton("Products")?.getAttribute("aria-expanded")).toBe("true")
    expect(getButton("Tools")?.getAttribute("aria-expanded")).toBe("false")

    // Freeze the NavList element under RetainedBranch and advance the overflow path
    root.render(
      <RetainedOverflowHarness path={["products", "tools"]} retained />,
    )

    expect(getButton("Products")?.getAttribute("aria-expanded")).toBe("true")
    expect(getButton("Tools")?.getAttribute("aria-expanded")).toBe("true")
    const sdkLink = root.container.querySelector<HTMLAnchorElement>(
      'a[data-sdk-link="true"]',
    )
    expect(sdkLink).not.toBeNull()
    act(() => {
      sdkLink!.focus()
    })
    expect(focus).toHaveBeenCalledWith(sdkLink, ["products", "tools"])

    // Collapse the nested Tools section while still retained to prove live callback wiring
    act(() => {
      getButton("Tools")?.click()
    })
    expect(visit).toHaveBeenCalledWith(["products"])
  })

  it("attaches ref to the inner element for wrapper function-form render and respects preventBaseUIHandler", () => {
    const root = createTestRoot()
    const navLinkRef: { current: HTMLAnchorElement | null } = { current: null }
    const onNavigate = vi.fn()
    const callOrder: string[] = []

    root.render(
      <NavList mode="accordion" onNavigate={onNavigate}>
        <NavLink
          ref={navLinkRef}
          href="#wrapped"
          active
          render={(props, state) => (
            <div data-wrapper="true" data-state-active={String(state.active)}>
              <a {...props} data-inner-link="true" />
            </div>
          )}
        >
          Wrapped
        </NavLink>
        <NavLink
          href="#vetoed"
          onClick={() => {
            callOrder.push("nav-click")
          }}
          render={
            <a
              data-vetoed="true"
              onClick={(event) => {
                callOrder.push("element-click")
                if (
                  "preventBaseUIHandler" in event &&
                  typeof event.preventBaseUIHandler === "function"
                ) {
                  event.preventBaseUIHandler()
                }
              }}
            />
          }
        >
          Vetoed
        </NavLink>
      </NavList>,
    )

    const wrapper = root.container.querySelector<HTMLDivElement>(
      'div[data-wrapper="true"]',
    )
    const innerLink = root.container.querySelector<HTMLAnchorElement>(
      'a[data-inner-link="true"]',
    )
    expect(wrapper).not.toBeNull()
    expect(innerLink).not.toBeNull()
    expect(navLinkRef.current).toBe(innerLink)
    expect(navLinkRef.current).not.toBe(wrapper)
    expect(innerLink!.getAttribute("data-slot")).toBe("nav-link")
    expect(innerLink!.hasAttribute("data-active")).toBe(true)
    expect(innerLink!.getAttribute("aria-current")).toBe("page")

    const vetoedLink = root.container.querySelector<HTMLAnchorElement>(
      'a[data-vetoed="true"]',
    )
    expect(vetoedLink).not.toBeNull()
    act(() => {
      vetoedLink!.dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true }),
      )
    })
    expect(callOrder).toEqual(["element-click"])
    expect(onNavigate).not.toHaveBeenCalled()
  })

  it("derives data-adaptive-focus from render.props.to, render.props.href, and id when href is omitted", () => {
    const root = createTestRoot()
    function RouterLink({
      to,
      ...rest
    }: { readonly to: string } & React.ComponentProps<"a">) {
      return <a href={to} {...rest} />
    }

    function OverflowSessionHarness() {
      const overlay = useMemo(
        () => ({
          open: true,
          session: { phase: "live" as const },
          close: () => {},
          content: { ref: () => {} },
          hoverCardContent: { ref: () => {} },
          root: { onOpenChangeComplete: () => {} },
        }),
        [],
      )
      const overflow = useMemo(
        () => ({
          path: ["docs"] as readonly string[],
          visit: () => {},
          focus: () => {},
          region: () => {},
        }),
        [],
      )
      const drawer = useNavListOverflow(overlay, overflow, "accordion")
      return (
        <NavList {...drawer.list}>
          <NavSection value="docs" title="Docs">
            <NavLink render={<RouterLink to="/docs/api" />}>API</NavLink>
            <NavLink render={<a href="/docs/guides" />}>Guides</NavLink>
            <NavLink id="docs-changelog">Changelog</NavLink>
          </NavSection>
        </NavList>
      )
    }

    root.render(<OverflowSessionHarness />)

    const apiLink = root.container.querySelector<HTMLAnchorElement>(
      'a[href="/docs/api"]',
    )
    const guidesLink = root.container.querySelector<HTMLAnchorElement>(
      'a[href="/docs/guides"]',
    )
    const changelogButton =
      root.container.querySelector<HTMLButtonElement>("#docs-changelog")

    expect(apiLink?.getAttribute("data-adaptive-focus")).toBe(
      JSON.stringify(["docs", "/docs/api"]),
    )
    expect(guidesLink?.getAttribute("data-adaptive-focus")).toBe(
      JSON.stringify(["docs", "/docs/guides"]),
    )
    expect(changelogButton?.getAttribute("data-adaptive-focus")).toBe(
      JSON.stringify(["docs", "docs-changelog"]),
    )
  })

  it("keeps NativeNavSessionContext and NavSessionContext values referentially stable across unrelated parent re-renders", () => {
    const root = createTestRoot()
    const capturedNativeSessions: unknown[] = []
    const capturedNativeValues: unknown[] = []
    const capturedNavSessions: unknown[] = []
    const capturedTriggerSessions: unknown[] = []

    function NativeSessionProbe() {
      const nativeSession = use(NativeNavSessionContext)
      useLayoutEffect(() => {
        capturedNativeSessions.push(nativeSession)
      })
      return null
    }

    const stableTriggerRef = { current: null }
    const stableTrigger = { ref: () => {} }
    const stableContent = { ref: () => {} }
    const stableHoverCardContent = { ref: () => {} }
    const stableRoot = { onOpenChangeComplete: () => {} }
    const stableOverlay = {
      open: false,
      session: { id: 1, phase: "ended" as const },
      close: () => {},
      content: stableContent,
      hoverCardContent: stableHoverCardContent,
      root: stableRoot,
      activeTriggerId: null,
      isHoverPreview: false,
      confirmIntent: () => {},
      trigger: stableTrigger,
      triggerRef: stableTriggerRef,
      getNativeRootProps: () => ({ onOpenChange: () => {} }),
    }
    const items = (
      <>
        <NativeSessionProbe />
        <NavLink href="#home">Home</NavLink>
      </>
    )

    function SessionStabilityHarness({ tick }: { readonly tick: number }) {
      void tick
      const nav = useNavListSession(stableOverlay, items, { entry: "sections" })
      const nativeSessionValue = nav.nativeItems.props.value
      const inner = nav.nativeItems.props.children as ReactElement<{
        readonly value: unknown
      }>
      const triggersValue = nav.triggers?.props.value
      const nativeValue = inner.props.value
      useLayoutEffect(() => {
        capturedNativeValues.push(nativeSessionValue)
        capturedNavSessions.push(nativeValue)
        capturedTriggerSessions.push(triggersValue)
      })
      return (
        <NavigationMenu>
          <NavigationMenuList>{nav.nativeItems}</NavigationMenuList>
        </NavigationMenu>
      )
    }

    root.render(<SessionStabilityHarness tick={0} />)
    root.render(<SessionStabilityHarness tick={1} />)
    expect(capturedNativeSessions).toHaveLength(1)
    expect(capturedNativeValues).toHaveLength(2)
    expect(capturedNativeValues[1]).toBe(capturedNativeValues[0])
    expect(capturedNavSessions).toHaveLength(2)
    expect(capturedNavSessions[1]).toBe(capturedNavSessions[0])
    expect(capturedTriggerSessions).toHaveLength(2)
    expect(capturedTriggerSessions[1]).toBe(capturedTriggerSessions[0])
  })
})
