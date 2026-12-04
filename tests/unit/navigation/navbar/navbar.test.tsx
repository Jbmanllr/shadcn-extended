import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import { Button } from "@/components/ui/button"
import {
  Navbar,
  NavbarAccessory,
  NavbarActions,
  NavbarBrand,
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
  useNavbarActions,
  useNavbarDisclosure,
  useNavbarLayout,
  useNavbarScroll,
} from "@/components/ui/navbar"
import {
  NavigationMenu,
  NavigationMenuItem,
  NavigationMenuList,
  NavigationMenuTrigger,
} from "@/components/ui/navigation-menu"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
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

  it("handles static landmarks (navigation, banner, none), <nav> deduplication, role='group', and dev warnings", () => {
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

    // 5. Missing accessible name on landmark="navigation" warns once in dev
    renderToString(
      <Navbar landmark="navigation">
        <NavbarContent>Content</NavbarContent>
      </Navbar>,
    )
    expect(warnSpy).toHaveBeenCalledTimes(1)

    // 6. Redundant "navigation" word in aria-label warns once in dev
    renderToString(
      <Navbar landmark="navigation" aria-label="Primary Navigation">
        <NavbarContent>Content</NavbarContent>
      </Navbar>,
    )
    expect(warnSpy).toHaveBeenCalledTimes(2)

    // 7. Redundant "navigation" word on <nav>-rendering NavbarNav warns once in dev
    renderToString(
      <Navbar landmark="banner">
        <NavbarContent>
          <NavbarNav aria-label="Main navigation">
            <NavbarList />
          </NavbarNav>
        </NavbarContent>
      </Navbar>,
    )
    expect(warnSpy).toHaveBeenCalledTimes(3)
  })

  it("warns once when nested Navbar passes ignored config props and isolates BarRetractionLockContext to Navbar subtree", () => {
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

    expect(warnSpy).toHaveBeenCalledTimes(1)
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
    expect(validRail).toBeDefined()

    // Valid: Breakpoint-mappable preset widens cleanly
    const validResponsivePreset = (
      <Navbar
        preset={{ base: "floating-pill", md: "rail" }}
        railMode="collapsed"
        aria-label="Adaptive"
      />
    )
    expect(validResponsivePreset).toBeDefined()

    // Invalid static JSX combinations fail typechecking
    const invalidJsxChecks = () => (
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
    expect(typeof invalidJsxChecks).toBe("function")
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
})
