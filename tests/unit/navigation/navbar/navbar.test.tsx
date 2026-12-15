import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import { Button } from "@/components/ui/button"
import {
  Navbar,
  NavbarAccessory,
  NavbarActions,
  NavbarBrand,
  NavbarClose,
  NavbarContent,
  NavbarIndicator,
  NavbarInset,
  NavbarItem,
  NavbarLabel,
  NavbarLayout,
  NavbarLink,
  NavbarList,
  NavbarNav,
  NavbarProvider,
  NavbarTrigger,
  useNavbarActions,
  useNavbarDisclosure,
  useNavbarLayout,
  useNavbarScroll,
  type NavbarCloseState,
  type NavbarTriggerState,
} from "@/components/ui/shadcn-extended/navbar"
import {
  NavigationMenu,
  NavigationMenuItem,
  NavigationMenuList,
  NavigationMenuTrigger,
} from "@/components/ui/navigation-menu"
import { ResponsiveProvider } from "@/components/ui/shadcn-extended/responsive-provider"
import { useBarRetractionLockContext } from "@/lib/bar-retraction-lock-context"

afterEach(() => {
  vi.restoreAllMocks()
})

describe("Navbar deterministic Node SSR, landmarks, contexts, and parts", () => {
  it("renders all 4 edges with derived orientation, data attributes, and zero hardcoded aria-label='Navigation'", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    const topHtml = renderToString(
      <Navbar edge="top" aria-label="Primary">
        <NavbarContent>
          <NavbarBrand>Acme</NavbarBrand>
          <NavbarNav>
            <NavbarList>
              <NavbarItem>
                <NavbarLink href="/home" active>
                  <NavbarLabel>Home</NavbarLabel>
                </NavbarLink>
              </NavbarItem>
            </NavbarList>
          </NavbarNav>
          <NavbarActions>
            <Button size="sm">Sign in</Button>
          </NavbarActions>
        </NavbarContent>
      </Navbar>,
    )

    expect(topHtml).toContain("<nav ")
    expect(topHtml).toContain('data-slot="navbar"')
    expect(topHtml).toContain('data-edge="top"')
    expect(topHtml).toContain('data-orientation="horizontal"')
    expect(topHtml).toContain('data-item-display="icon-label"')
    expect(topHtml).toContain('aria-label="Primary"')
    expect(topHtml).not.toContain('aria-label="Navigation"')
    // NavbarNav deduplicates to <div> inside landmark="navigation"
    expect(topHtml).toMatch(/<div [^>]*data-slot="navbar-nav"/)
    expect(topHtml).toContain('data-active=""')
    expect(topHtml).toContain('aria-current="page"')
    expect(warnSpy).not.toHaveBeenCalled()

    const bottomHtml = renderToString(
      <Navbar edge="bottom" preset="floating-pill" aria-label="Mobile tabs">
        <NavbarContent>
          <NavbarNav>
            <NavbarList>
              <NavbarItem>
                <NavbarLink href="/feed" active>
                  <svg aria-hidden="true" />
                  <NavbarLabel>Feed</NavbarLabel>
                </NavbarLink>
              </NavbarItem>
            </NavbarList>
          </NavbarNav>
        </NavbarContent>
      </Navbar>,
    )
    expect(bottomHtml).toContain('data-edge="bottom"')
    expect(bottomHtml).toContain('data-flow="overlay"')
    expect(bottomHtml).toContain('data-chrome="pill"')
    expect(bottomHtml).toContain('data-item-display="stacked"')

    const railHtml = renderToString(
      <NavbarProvider preset="rail" railMode="expanded">
        <NavbarLayout>
          <Navbar aria-label="Workspace">
            <NavbarContent>
              <NavbarNav>
                <NavbarList>
                  <NavbarItem>
                    <NavbarLink href="/projects">
                      <NavbarLabel>Projects</NavbarLabel>
                    </NavbarLink>
                  </NavbarItem>
                </NavbarList>
              </NavbarNav>
            </NavbarContent>
          </Navbar>
          <NavbarInset>
            <main>Body</main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )
    expect(railHtml).toContain('data-edge="left"')
    expect(railHtml).toContain('data-orientation="vertical"')
    expect(railHtml).toContain('data-rail-mode="expanded"')
    expect(railHtml).toContain('data-item-display="icon-label"')
    expect(railHtml).toContain('data-slot="navbar-layout"')
    expect(railHtml).toContain('data-slot="navbar-inset"')

    const rightHtml = renderToString(
      <Navbar edge="right" flow="overlay" chrome="pill" aria-label="Shortcuts">
        <NavbarContent>
          <NavbarNav>
            <NavbarList>
              <NavbarItem>
                <NavbarLink href="#top">
                  <NavbarLabel>Top</NavbarLabel>
                </NavbarLink>
              </NavbarItem>
            </NavbarList>
          </NavbarNav>
        </NavbarContent>
      </Navbar>,
    )
    expect(rightHtml).toContain('data-edge="right"')
    expect(rightHtml).toContain('data-orientation="vertical"')
    expect(rightHtml).toContain('data-rail-mode="icon"')
    expect(rightHtml).toContain('data-item-display="icon"')
  })

  it("handles static landmarks (navigation, banner, none), <nav> deduplication, role='group', and zero warnings during Node SSR", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    // 1. landmark="banner" -> <header> + NavbarNav renders <nav> (NOT role="group")
    const bannerHtml = renderToString(
      <Navbar landmark="banner">
        <NavbarContent>
          <NavbarNav aria-label="Primary">
            <NavbarList>
              <NavbarItem>
                <NavbarLink href="/">Home</NavbarLink>
              </NavbarItem>
            </NavbarList>
          </NavbarNav>
        </NavbarContent>
      </Navbar>,
    )
    expect(bannerHtml).toContain("<header ")
    expect(bannerHtml).toMatch(/<nav [^>]*data-slot="navbar-nav"/)
    expect(bannerHtml).not.toContain('role="group"')
    expect(warnSpy).not.toHaveBeenCalled()

    // 2. landmark="none" -> <div> + NavbarNav renders <nav>
    const noneHtml = renderToString(
      <Navbar landmark="none">
        <NavbarContent>
          <NavbarNav aria-label="Sections">
            <NavbarList>
              <NavbarItem>
                <NavbarLink href="/">Home</NavbarLink>
              </NavbarItem>
            </NavbarList>
          </NavbarNav>
        </NavbarContent>
      </Navbar>,
    )
    expect(noneHtml).toMatch(/<div [^>]*data-slot="navbar"/)
    expect(noneHtml).toMatch(/<nav [^>]*data-slot="navbar-nav"/)
    expect(warnSpy).not.toHaveBeenCalled()

    // 3. landmark="navigation" + NavbarNav with explicit aria-label applies role="group" on deduplicated <div>
    const dedupLabelHtml = renderToString(
      <Navbar landmark="navigation" aria-label="Main">
        <NavbarContent>
          <NavbarNav aria-label="Primary links">
            <NavbarList>
              <NavbarItem>
                <NavbarLink href="/">Home</NavbarLink>
              </NavbarItem>
            </NavbarList>
          </NavbarNav>
        </NavbarContent>
      </Navbar>,
    )
    expect(dedupLabelHtml).toMatch(/<div [^>]*data-slot="navbar-nav"/)
    expect(dedupLabelHtml).toContain('aria-label="Primary links"')
    expect(dedupLabelHtml).toContain('role="group"')

    // 4. landmark="navigation" + NavbarNav without aria-label does NOT add role="group"
    const dedupNoLabelHtml = renderToString(
      <Navbar landmark="navigation" aria-label="Main">
        <NavbarContent>
          <NavbarNav>
            <NavbarList>
              <NavbarItem>
                <NavbarLink href="/">Home</NavbarLink>
              </NavbarItem>
            </NavbarList>
          </NavbarNav>
        </NavbarContent>
      </Navbar>,
    )
    expect(dedupNoLabelHtml).toMatch(/<div [^>]*data-slot="navbar-nav"/)
    expect(dedupNoLabelHtml).not.toContain('role="group"')

    // 4b. F22: explicit semantic render={<nav />} or function-form <nav> inside landmark="navigation"
    // must NOT be overridden with role="group"; explicit roleless <div /> still gets role="group",
    // and explicit role props always win.
    const explicitNavRenderHtml = renderToString(
      <Navbar landmark="navigation" aria-label="Main">
        <NavbarContent>
          <NavbarNav render={<nav />} aria-label="Products">
            <NavbarList>
              <NavbarItem>
                <NavbarLink href="/products">Products</NavbarLink>
              </NavbarItem>
            </NavbarList>
          </NavbarNav>
        </NavbarContent>
      </Navbar>,
    )
    const explicitNavTag =
      /<nav [^>]*data-slot="navbar-nav"[^>]*>/.exec(
        explicitNavRenderHtml,
      )?.[0] ?? ""
    expect(explicitNavTag).toContain('aria-label="Products"')
    expect(explicitNavTag).not.toContain('role="group"')

    const fnNavRenderHtml = renderToString(
      <Navbar landmark="navigation" aria-label="Main">
        <NavbarContent>
          <NavbarNav
            render={(props) => <nav {...props} />}
            aria-label="Catalog"
          >
            <NavbarList />
          </NavbarNav>
        </NavbarContent>
      </Navbar>,
    )
    const fnNavTag =
      /<nav [^>]*data-slot="navbar-nav"[^>]*>/.exec(fnNavRenderHtml)?.[0] ?? ""
    expect(fnNavTag).toContain('aria-label="Catalog"')
    expect(fnNavTag).not.toContain('role="group"')

    const explicitDivRenderHtml = renderToString(
      <Navbar landmark="navigation" aria-label="Main">
        <NavbarContent>
          <NavbarNav render={<div />} aria-label="Secondary">
            <NavbarList />
          </NavbarNav>
        </NavbarContent>
      </Navbar>,
    )
    const explicitDivTag =
      /<div [^>]*data-slot="navbar-nav"[^>]*>/.exec(
        explicitDivRenderHtml,
      )?.[0] ?? ""
    expect(explicitDivTag).toContain('role="group"')
    expect(explicitDivTag).toContain('aria-label="Secondary"')

    const explicitRoleRenderHtml = renderToString(
      <Navbar landmark="navigation" aria-label="Main">
        <NavbarContent>
          <NavbarNav render={<div role="region" />} aria-label="Section">
            <NavbarList />
          </NavbarNav>
        </NavbarContent>
      </Navbar>,
    )
    const explicitRoleTag =
      /<div [^>]*data-slot="navbar-nav"[^>]*>/.exec(
        explicitRoleRenderHtml,
      )?.[0] ?? ""
    expect(explicitRoleTag).toContain('role="region"')
    expect(explicitRoleTag).not.toContain('role="group"')

    // 5. Dev warnings run in client-mounted effects, so Node SSR renderToString stays strictly pure with zero warnings
    renderToString(
      <Navbar landmark="navigation">
        <NavbarContent>Content</NavbarContent>
      </Navbar>,
    )
    renderToString(
      <Navbar landmark="navigation" aria-label="Primary Navigation">
        <NavbarContent>Content</NavbarContent>
      </Navbar>,
    )
    renderToString(
      <Navbar landmark="banner">
        <NavbarContent>
          <NavbarNav aria-label="Main navigation">
            <NavbarList />
          </NavbarNav>
        </NavbarContent>
      </Navbar>,
    )
    expect(warnSpy).not.toHaveBeenCalled()
  })

  it("emits zero SSR warnings for nested Navbar ignored config props and isolates BarRetractionLockContext to Navbar subtree", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    function InsideProbe() {
      const lock = useBarRetractionLockContext()
      const layout = useNavbarLayout()
      const disclosure = useNavbarDisclosure()
      const actions = useNavbarActions()
      const scroll = useNavbarScroll()
      return (
        <span
          data-probe="inside"
          data-lock={String(lock !== null)}
          data-popup-side={lock?.popupSide ?? "none"}
          data-lock-orientation={lock?.orientation ?? "none"}
          data-inside-nav={String(lock?.insideNavigationLandmark ?? false)}
          data-pos={lock?.positionMethod ?? "none"}
          data-open={String(disclosure.open)}
          data-has-reveal={String(typeof actions.reveal === "function")}
          data-layout-edge={layout.edge}
          data-scroll-chrome={scroll.chrome}
        />
      )
    }

    function OutsideProbe() {
      const lock = useBarRetractionLockContext()
      return <span data-probe="outside" data-lock={String(lock !== null)} />
    }

    const html = renderToString(
      <NavbarProvider edge="left" preset="rail">
        <NavbarLayout>
          <Navbar aria-label="Rail" preset="glass">
            <NavbarContent>
              <InsideProbe />
            </NavbarContent>
          </Navbar>
          <NavbarInset>
            <OutsideProbe />
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )

    expect(warnSpy).not.toHaveBeenCalled()
    expect(html).toContain(
      'data-probe="inside" data-lock="true" data-popup-side="right" data-lock-orientation="vertical" data-inside-nav="true" data-pos="fixed" data-open="true" data-has-reveal="true" data-layout-edge="left" data-scroll-chrome="full"',
    )
    expect(html).toContain('data-probe="outside" data-lock="false"')
  })

  it("starts initial hidden mounts directly with inert on Navbar and hidden on NavbarContent (never hidden on outer track)", () => {
    const html = renderToString(
      <Navbar
        edge="right"
        flow="overlay"
        chrome="pill"
        visibility={{ atTop: "retracted", scrolled: "visible" }}
        aria-label="Floating rail"
      >
        <NavbarContent>
          <NavbarBrand>Logo</NavbarBrand>
        </NavbarContent>
      </Navbar>,
    )

    // Outer track has inert="" and data-hidden="", but NOT the HTML hidden attribute
    const navTagMatch = /<nav [^>]+>/.exec(html)
    expect(navTagMatch).not.toBeNull()
    expect(navTagMatch?.[0]).toContain("inert")
    expect(navTagMatch?.[0]).toContain('data-hidden=""')
    expect(navTagMatch?.[0]).not.toMatch(/ hidden=""/)

    // Inner NavbarContent starts with hidden="" attribute directly on SSR
    const contentTagMatch = /<div [^>]*data-slot="navbar-content"[^>]*>/.exec(
      html,
    )
    expect(contentTagMatch).not.toBeNull()
    expect(contentTagMatch?.[0]).toMatch(/ hidden=""/)
  })

  it("supports forced-colors highlights, itemDisplay with stock Button/NavigationMenu, custom NavbarIndicator, Separator fn className, dual-bar standalone Navbar inside NavbarInset, and Context-preserving useRender parity", () => {
    const html = renderToString(
      <Navbar aria-label="Primary" itemDisplay="label">
        <NavbarContent>
          <NavbarBrand render={<a href="/" data-custom="brand" />}>
            Brand
          </NavbarBrand>
          <NavbarNav>
            <NavbarList>
              <NavbarItem>
                <NavbarLink
                  href="/docs"
                  active
                  render={(props, state) => (
                    <a {...props} data-render-active={String(state.active)} />
                  )}
                >
                  <svg aria-hidden="true" />
                  <NavbarLabel>Docs</NavbarLabel>
                </NavbarLink>
              </NavbarItem>
              <NavbarItem>
                <NavbarLink href="/search" aria-label="Search">
                  <svg aria-hidden="true" />
                </NavbarLink>
              </NavbarItem>
            </NavbarList>
            <NavbarIndicator
              render={(props, state) => (
                <span {...props} data-custom-reason={state.reason} />
              )}
            />
          </NavbarNav>
          <NavbarActions>
            <Button size="sm">
              <svg aria-hidden="true" />
              <NavbarLabel>Action</NavbarLabel>
            </Button>
            <NavigationMenu>
              <NavigationMenuList>
                <NavigationMenuItem>
                  <NavigationMenuTrigger>
                    <svg aria-hidden="true" />
                    <NavbarLabel>Products</NavbarLabel>
                  </NavigationMenuTrigger>
                </NavigationMenuItem>
              </NavigationMenuList>
            </NavigationMenu>
          </NavbarActions>
        </NavbarContent>
      </Navbar>,
    )

    expect(html).toContain('data-custom="brand"')
    expect(html).toContain('data-render-active="true"')
    expect(html).toContain('data-custom-reason="idle"')
    expect(html).toContain('data-slot="navbar-label"')
    expect(html).toContain("forced-colors:bg-[Highlight]")
    expect(html).toContain("forced-colors:text-[HighlightText]")

    // Standalone `<Navbar edge="bottom">` inside `<NavbarInset>` spawns its own nested provider
    const dualBarHtml = renderToString(
      <NavbarProvider edge="top">
        <NavbarLayout>
          <Navbar aria-label="Top">
            <NavbarContent>
              <NavbarBrand>Top</NavbarBrand>
            </NavbarContent>
          </Navbar>
          <NavbarInset>
            <Navbar edge="bottom" preset="floating-pill" aria-label="Bottom">
              <NavbarContent>
                <NavbarBrand>Bottom</NavbarBrand>
              </NavbarContent>
            </Navbar>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )
    expect(dualBarHtml).toContain('data-edge="top"')
    expect(dualBarHtml).toContain('data-edge="bottom"')

    // Custom `render` on `NavbarContent` & `NavbarNav` preserves Context Providers so `<NavbarIndicator>` never throws
    const customRenderNavHtml = renderToString(
      <Navbar aria-label="Custom Render">
        <NavbarContent render={(props) => <div {...props} data-c="1" />}>
          <NavbarNav render={(props) => <div {...props} data-n="1" />}>
            <NavbarList>
              <NavbarItem>
                <NavbarLink href="#a">A</NavbarLink>
              </NavbarItem>
            </NavbarList>
            <NavbarIndicator />
          </NavbarNav>
        </NavbarContent>
      </Navbar>,
    )
    expect(customRenderNavHtml).toContain('data-c="1"')
    expect(customRenderNavHtml).toContain('data-n="1"')
    expect(customRenderNavHtml).toContain('data-slot="navbar-indicator"')
  })

  it("merges 4-edge --navbar-offset-* tokens across nested NavbarProviders and resolves ssrBreakpoint deterministically", () => {
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="md">
        <NavbarProvider edge="top" preset="solid">
          <Navbar aria-label="Top bar">
            <NavbarContent>Top</NavbarContent>
          </Navbar>
          <NavbarProvider edge={{ base: "bottom", md: "left" }} preset="rail">
            <NavbarLayout>
              <Navbar aria-label="Side rail">
                <NavbarContent>Rail</NavbarContent>
              </Navbar>
              <NavbarInset>
                <main>Content</main>
              </NavbarInset>
            </NavbarLayout>
          </NavbarProvider>
        </NavbarProvider>
      </ResponsiveProvider>,
    )

    // At ssrBreakpoint="md", inner provider resolves to edge="left", and NavbarInset emits BOTH --navbar-offset-top AND --navbar-offset-left
    expect(html).toContain("--navbar-offset-top:")
    expect(html).toContain("--navbar-offset-left:")
    expect(html).toContain('data-edge="left"')
  })

  it("enforces effective-edge compile-time JSX narrowing on Navbar and NavbarProvider", () => {
    // Valid: preset="rail" with omitted edge accepts railMode="expanded"
    const validRail = (
      <Navbar preset="rail" railMode="expanded" aria-label="Rail" />
    )
    expect(renderToString(validRail)).toContain('data-rail-mode="expanded"')

    // Valid: Breakpoint-mappable preset widens cleanly
    const validResponsivePreset = (
      <Navbar
        preset={{ base: "floating-pill", md: "rail" }}
        railMode="collapsed"
        aria-label="Adaptive"
      />
    )
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="md">
        {validResponsivePreset}
      </ResponsiveProvider>,
    )
    expect(html).toContain('data-edge="left"')
    expect(html).toContain('data-rail-mode="collapsed"')

    // Invalid static JSX combinations fail typechecking
    const invalidJsxChecks = (
      <>
        {/* @ts-expect-error railMode forbidden on effective top edge */}
        <Navbar edge="top" railMode="expanded" aria-label="Bad top" />
        {/* @ts-expect-error flow="inline" forbidden on bottom edge */}
        <Navbar edge="bottom" flow="inline" aria-label="Bad bottom" />
        {/* @ts-expect-error behavior="minimizable" forbidden on top edge */}
        <Navbar edge="top" behavior="minimizable" aria-label="Bad top min" />
        {/* @ts-expect-error chrome="contained" forbidden on left edge */}
        <Navbar edge="left" chrome="contained" aria-label="Bad left chrome" />
      </>
    )
  })

  it("uses physical pl-/pr- classes for --navbar-safe-area-left/right so RTL layouts never invert notch safe-area insets", () => {
    const topFullHtml = renderToString(
      <Navbar edge="top" chrome="full" safeArea aria-label="Top safe">
        <NavbarContent>Top</NavbarContent>
      </Navbar>,
    )
    expect(topFullHtml).toContain(
      "pl-[max(var(--navbar-px,calc(var(--spacing)*4)),var(--navbar-safe-area-left,0px))]",
    )
    expect(topFullHtml).toContain(
      "pr-[max(var(--navbar-px,calc(var(--spacing)*4)),var(--navbar-safe-area-right,0px))]",
    )
    expect(topFullHtml).not.toMatch(
      /p[se]-\[[^\]]*--navbar-safe-area-(left|right)/,
    )

    const leftRailHtml = renderToString(
      <NavbarProvider edge="left" flow="inline" chrome="full" safeArea>
        <NavbarLayout>
          <Navbar aria-label="Left safe">
            <NavbarContent>Left</NavbarContent>
            <NavbarAccessory placement="trailing">Acc</NavbarAccessory>
          </Navbar>
          <NavbarInset>Main</NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )
    expect(leftRailHtml).toContain(
      "pl-[calc(var(--spacing)*2+var(--navbar-safe-area-left,0px))] pr-2",
    )
    expect(leftRailHtml).not.toMatch(
      /p[se]-\[[^\]]*--navbar-safe-area-(left|right)/,
    )

    const rightRailHtml = renderToString(
      <NavbarProvider edge="right" flow="inline" chrome="full" safeArea>
        <NavbarLayout>
          <Navbar aria-label="Right safe">
            <NavbarContent>Right</NavbarContent>
            <NavbarAccessory placement="trailing">Acc</NavbarAccessory>
          </Navbar>
          <NavbarInset>Main</NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )
    expect(rightRailHtml).toContain(
      "pr-[calc(var(--spacing)*2+var(--navbar-safe-area-right,0px))] pl-2",
    )
    expect(rightRailHtml).not.toMatch(
      /p[se]-\[[^\]]*--navbar-safe-area-(left|right)/,
    )
  })

  it("keeps NavbarActions free of density slot-reach overrides that crush icon buttons, fills vertical overlay chrome='full' rail height, and scopes Firefox max-w fallback to bottom bars", () => {
    const densityTopHtml = renderToString(
      <Navbar edge="top" density="md" aria-label="Primary">
        <NavbarContent>
          <NavbarBrand>Acme</NavbarBrand>
          <NavbarNav>
            <NavbarList>
              <NavbarItem>
                <NavbarLink href="/home" active>
                  <NavbarLabel>Home</NavbarLabel>
                </NavbarLink>
              </NavbarItem>
            </NavbarList>
          </NavbarNav>
          <NavbarActions>
            <Button variant="ghost" size="icon-sm" aria-label="Settings">
              <svg aria-hidden="true" />
            </Button>
          </NavbarActions>
        </NavbarContent>
      </Navbar>,
    )

    const actionsTag =
      /<div [^>]*data-slot="navbar-actions"[^>]*>/.exec(densityTopHtml)?.[0] ??
      ""
    const brandTag =
      /<div [^>]*data-slot="navbar-brand"[^>]*>/.exec(densityTopHtml)?.[0] ?? ""
    const itemTag =
      /<li [^>]*data-slot="navbar-item"[^>]*>/.exec(densityTopHtml)?.[0] ?? ""

    // Zero destructive slot-reach overrides on NavbarActions
    expect(actionsTag).not.toContain("**:data-[slot=button]")
    expect(actionsTag).not.toContain("group-data-[density]/navbar:[&_svg")
    expect(actionsTag).not.toContain("[&amp;_[data-slot=navbar-label]]")
    expect(brandTag).not.toContain("[&amp;_[data-slot=navbar-label]]")

    // Firefox max-w fallback must NOT clamp non-bottom slots unconditionally at max-w-96
    expect(brandTag).not.toMatch(
      /(?:^|[\s"])not-supports-\[interpolate-size:allow-keywords\]:max-w-96/,
    )
    expect(actionsTag).not.toMatch(
      /(?:^|[\s"])not-supports-\[interpolate-size:allow-keywords\]:max-w-96/,
    )
    expect(itemTag).not.toMatch(
      /(?:^|[\s"])not-supports-\[interpolate-size:allow-keywords\]:max-w-96/,
    )

    // Vertical overlay chrome="full" spans viewport height via grid-rows-[auto_minmax(0,1fr)_auto] content-stretch
    const fullOverlayRailHtml = renderToString(
      <Navbar
        edge="left"
        flow="overlay"
        chrome="full"
        aria-label="Full overlay rail"
      >
        <NavbarContent>
          <NavbarBrand>Acme</NavbarBrand>
        </NavbarContent>
      </Navbar>,
    )
    const fullRailNavTag =
      /<nav [^>]*data-slot="navbar"[^>]*>/.exec(fullOverlayRailHtml)?.[0] ?? ""
    expect(fullRailNavTag).toContain("grid-rows-[auto_minmax(0,1fr)_auto]")
    expect(fullRailNavTag).toContain("content-stretch")
    expect(fullRailNavTag).not.toContain("content-center")

    // Vertical overlay chrome="pill" keeps content-center
    const pillOverlayRailHtml = renderToString(
      <Navbar
        edge="left"
        flow="overlay"
        chrome="pill"
        aria-label="Pill overlay rail"
      >
        <NavbarContent>
          <NavbarBrand>Acme</NavbarBrand>
        </NavbarContent>
      </Navbar>,
    )
    const pillRailNavTag =
      /<nav [^>]*data-slot="navbar"[^>]*>/.exec(pillOverlayRailHtml)?.[0] ?? ""
    expect(pillRailNavTag).toContain("content-center")
    expect(pillRailNavTag).not.toContain("content-stretch")
  })

  it("evaluates function-form style on NavbarTrigger and NavbarClose with { open, toggleable } across default and custom render paths", () => {
    const receivedTriggerStates: Array<NavbarTriggerState> = []
    const receivedCloseStates: Array<NavbarCloseState> = []

    const html = renderToString(
      <NavbarProvider edge="top" behavior="toggleable" defaultOpen>
        <Navbar aria-label="Style callback nav">
          <NavbarContent>
            <NavbarActions>
              <NavbarTrigger
                data-testid="default-style-trigger"
                style={(state) => {
                  receivedTriggerStates.push(state)
                  return { opacity: state.open && state.toggleable ? 0.9 : 0.4 }
                }}
              >
                Open nav
              </NavbarTrigger>
              <NavbarClose
                data-testid="default-style-close"
                style={(state) => {
                  receivedCloseStates.push(state)
                  return { opacity: state.open && state.toggleable ? 0.8 : 0.3 }
                }}
              >
                Close nav
              </NavbarClose>
              <NavbarTrigger
                data-testid="custom-style-trigger"
                render={<button />}
                style={(state) => {
                  receivedTriggerStates.push(state)
                  return { opacity: state.open && state.toggleable ? 0.7 : 0.2 }
                }}
              >
                Custom trigger
              </NavbarTrigger>
              <NavbarClose
                data-testid="custom-style-close"
                render={<button />}
                style={(state) => {
                  receivedCloseStates.push(state)
                  return { opacity: state.open && state.toggleable ? 0.6 : 0.1 }
                }}
              >
                Custom close
              </NavbarClose>
            </NavbarActions>
          </NavbarContent>
        </Navbar>
      </NavbarProvider>,
    )

    expect(receivedTriggerStates).toEqual([
      { open: true, toggleable: true },
      { open: true, toggleable: true },
    ])
    expect(receivedCloseStates).toEqual([
      { open: true, toggleable: true },
      { open: true, toggleable: true },
    ])

    expect(
      /<button [^>]*data-testid="default-style-trigger"[^>]*>/.exec(
        html,
      )?.[0] ?? "",
    ).toContain("opacity:0.9")
    expect(
      /<button [^>]*data-testid="default-style-close"[^>]*>/.exec(html)?.[0] ??
        "",
    ).toContain("opacity:0.8")
    expect(
      /<button [^>]*data-testid="custom-style-trigger"[^>]*>/.exec(html)?.[0] ??
        "",
    ).toContain("opacity:0.7")
    expect(
      /<button [^>]*data-testid="custom-style-close"[^>]*>/.exec(html)?.[0] ??
        "",
    ).toContain("opacity:0.6")
  })

  it("splits Navbar config props from DOM props in both standalone and nested modes without leaking config attributes onto the landmark", () => {
    const standaloneHtml = renderToString(
      <Navbar
        id="primary-bar"
        aria-label="Primary"
        data-custom="keep-me"
        className="tracking-tight"
        edge="top"
        preset="glass"
        behavior="toggleable"
        flow="overlay"
        defaultOpen
        scrollThreshold={24}
        retractionLocked
        closeOnEscape={false}
        syncDocumentScrollPadding={false}
      >
        <NavbarContent>
          <NavbarBrand>Acme</NavbarBrand>
        </NavbarContent>
      </Navbar>,
    )
    const standaloneTag =
      /<nav [^>]*data-slot="navbar"[^>]*>/.exec(standaloneHtml)?.[0] ?? ""
    expect(standaloneTag).toContain('id="primary-bar"')
    expect(standaloneTag).toContain('aria-label="Primary"')
    expect(standaloneTag).toContain('data-custom="keep-me"')
    expect(standaloneTag).toContain("tracking-tight")
    expect(standaloneTag).toContain('data-preset="glass"')
    expect(standaloneTag).toContain('data-locked=""')
    expect(standaloneTag).not.toMatch(
      /\s(?:scrollThreshold|retractionLocked|closeOnEscape|syncDocumentScrollPadding|defaultOpen|preset|edge)=/i,
    )

    const nestedHtml = renderToString(
      <NavbarProvider edge="left" preset="rail">
        <Navbar
          id="nested-bar"
          aria-label="Workspace"
          data-custom="nested-dom"
          preset="glass"
          scrollThreshold={40}
          closeOnEscape={false}
        >
          <NavbarContent>
            <NavbarBrand>Rail</NavbarBrand>
          </NavbarContent>
        </Navbar>
      </NavbarProvider>,
    )
    const nestedTag =
      /<nav [^>]*data-slot="navbar"[^>]*>/.exec(nestedHtml)?.[0] ?? ""
    expect(nestedTag).toContain('id="nested-bar"')
    expect(nestedTag).toContain('data-custom="nested-dom"')
    expect(nestedTag).toContain('data-preset="rail"')
    expect(nestedTag).not.toMatch(
      /\s(?:scrollThreshold|closeOnEscape|preset)=/i,
    )
  })
})
