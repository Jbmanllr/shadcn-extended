import { Profiler, StrictMode, useRef, useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Button } from "@/components/ui/button"
import {
  Navbar,
  NavbarAccessory,
  NavbarActions,
  NavbarBrand,
  NavbarContent,
  NavbarInset,
  NavbarItem,
  NavbarLabel,
  NavbarLayout,
  NavbarLink,
  NavbarList,
  NavbarNav,
  NavbarProvider,
  useNavbarActions,
} from "@/components/ui/navbar"
import { useBarRetractionLock } from "@/lib/bar-retraction-lock-context"
import { runAxe } from "../../../setup/axe"
import {
  emulateFineDesktop,
  emulateReducedMotion,
  getTransformTranslate,
  nextFrames,
  pressTab,
  resetEmulation,
  scrollElementTo,
  scrollWindowTo,
  waitMs,
} from "../../../setup/browser-helpers"

afterEach(async () => {
  vi.restoreAllMocks()
  window.scrollTo({ top: 0, behavior: "instant" })
  await resetEmulation()
  await page.viewport(1280, 800)
  await nextFrames(2)
})

describe("Navbar Scroll Behaviors", () => {
  it("supports 4-edge retractable behavior with zero layout/inset scroll re-renders", async () => {
    await emulateFineDesktop(1280, 800)

    let layoutRenderCount = 0
    let insetRenderCount = 0

    // 1. Top inline retractable: preserves track height while hiding inner NavbarContent, zero scroll re-renders on NavbarLayout & NavbarInset
    const { rerender } = await render(
      <NavbarProvider
        edge="top"
        flow="inline"
        behavior="retractable"
        retract={{
          threshold: 40,
          revealAtTop: 16,
          hideDelta: 12,
          showDelta: 10,
          minVelocity: 0,
        }}
      >
        <NavbarLayout
          data-testid="layout"
          render={(props) => {
            layoutRenderCount += 1
            return <div {...props} />
          }}
        >
          <Navbar data-testid="navbar" aria-label="Primary">
            <NavbarContent data-testid="content">
              <NavbarBrand>Acme</NavbarBrand>
              <NavbarNav>
                <NavbarList>
                  <NavbarItem>
                    <NavbarLink href="#section-a" active>
                      <NavbarLabel>Overview</NavbarLabel>
                    </NavbarLink>
                  </NavbarItem>
                </NavbarList>
              </NavbarNav>
            </NavbarContent>
          </Navbar>
          <Profiler
            id="navbar-inset"
            onRender={() => {
              insetRenderCount += 1
            }}
          >
            <NavbarInset data-testid="inset">
              <main style={{ height: 2400 }}>
                <h1>Scrollable content</h1>
              </main>
            </NavbarInset>
          </Profiler>
        </NavbarLayout>
      </NavbarProvider>,
    )

    await nextFrames(3)
    const initialLayoutRenders = layoutRenderCount
    const initialInsetRenders = insetRenderCount

    const topNav = page.getByTestId("navbar").element() as HTMLElement
    const topContent = page.getByTestId("content").element() as HTMLElement
    const initialTrackHeight = Math.round(topNav.getBoundingClientRect().height)
    expect(initialTrackHeight).toBe(56)

    // Scroll down in steps past threshold + hideDelta
    await scrollWindowTo(100)
    await scrollWindowTo(240)
    await scrollWindowTo(380)

    await expect
      .element(page.getByTestId("navbar"))
      .toHaveAttribute("data-retracted", "")
    expect(topNav.hasAttribute("inert")).toBe(true)
    expect(topNav.hasAttribute("hidden")).toBe(false)

    // Post-transition hidden commits on NavbarContent (display: none), never on outer Navbar track
    await expect.poll(() => topContent.hasAttribute("hidden")).toBe(true)
    expect(getComputedStyle(topContent).display).toBe("none")
    expect(Math.round(topNav.getBoundingClientRect().height)).toBe(
      initialTrackHeight,
    )

    // Scroll back up to reveal
    await scrollWindowTo(260)
    await scrollWindowTo(160)
    await expect
      .element(page.getByTestId("navbar"))
      .not.toHaveAttribute("data-retracted")
    await expect.poll(() => topContent.hasAttribute("hidden")).toBe(false)
    expect(topNav.hasAttribute("inert")).toBe(false)

    // Zero scroll re-renders on NavbarLayout & NavbarInset
    expect(layoutRenderCount).toBe(initialLayoutRenders)
    expect(insetRenderCount).toBe(initialInsetRenders)

    // 2. Bottom overlay retractable: slides downward off-screen and commits post-transition hidden
    await scrollWindowTo(0)
    await rerender(
      <NavbarProvider
        edge="bottom"
        preset="floating-pill"
        behavior="retractable"
        retract={{
          threshold: 40,
          revealAtTop: 16,
          hideDelta: 12,
          showDelta: 10,
          minVelocity: 0,
        }}
      >
        <NavbarLayout>
          <Navbar data-testid="navbar" aria-label="Bottom tabs">
            <NavbarContent data-testid="content">
              <NavbarNav>
                <NavbarList>
                  <NavbarItem>
                    <NavbarLink href="#feed" active>
                      <NavbarLabel>Feed</NavbarLabel>
                    </NavbarLink>
                  </NavbarItem>
                </NavbarList>
              </NavbarNav>
            </NavbarContent>
          </Navbar>
          <NavbarInset>
            <main style={{ height: 2400 }}>
              <h1>Bottom retractable</h1>
            </main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )

    await nextFrames(3)
    const bottomContent = page.getByTestId("content").element() as HTMLElement
    expect(Math.round(bottomContent.getBoundingClientRect().height)).toBe(56)

    await scrollWindowTo(120)
    await scrollWindowTo(280)
    await expect
      .element(page.getByTestId("navbar"))
      .toHaveAttribute("data-retracted", "")
    await expect.poll(() => bottomContent.hasAttribute("hidden")).toBe(true)

    await scrollWindowTo(140)
    await expect
      .element(page.getByTestId("navbar"))
      .not.toHaveAttribute("data-retracted")
    await expect.poll(() => bottomContent.hasAttribute("hidden")).toBe(false)

    // 3. Left & Right flow="overlay" retractable rails (pill & full): preserve non-zero width, retract outward, reveal on scroll up
    for (const edge of ["left", "right"] as const) {
      await scrollWindowTo(0)
      await rerender(
        <NavbarProvider
          edge={edge}
          flow="overlay"
          chrome="pill"
          behavior="retractable"
          retract={{
            threshold: 40,
            revealAtTop: 16,
            hideDelta: 12,
            showDelta: 10,
            minVelocity: 0,
          }}
        >
          <NavbarLayout>
            <Navbar data-testid="navbar" aria-label={`${edge} overlay rail`}>
              <NavbarContent data-testid="content">
                <NavbarNav>
                  <NavbarList>
                    <NavbarItem>
                      <NavbarLink href="#home" active>
                        <NavbarLabel>Home</NavbarLabel>
                      </NavbarLink>
                    </NavbarItem>
                  </NavbarList>
                </NavbarNav>
              </NavbarContent>
            </Navbar>
            <NavbarInset>
              <main style={{ height: 2400 }}>
                <h1>{edge} overlay rail</h1>
              </main>
            </NavbarInset>
          </NavbarLayout>
        </NavbarProvider>,
      )

      await nextFrames(3)
      const sideNav = page.getByTestId("navbar").element() as HTMLElement
      const sideContent = page.getByTestId("content").element() as HTMLElement
      expect(sideNav.getAttribute("data-edge")).toBe(edge)
      expect(sideNav.getAttribute("data-flow")).toBe("overlay")
      expect(sideNav.getAttribute("data-orientation")).toBe("vertical")
      await expect
        .poll(() => Math.round(sideContent.getBoundingClientRect().width))
        .toBeGreaterThanOrEqual(60)

      await scrollWindowTo(120)
      await scrollWindowTo(280)
      await expect
        .element(page.getByTestId("navbar"))
        .toHaveAttribute("data-retracted", "")
      expect(sideNav.hasAttribute("inert")).toBe(true)
      await expect.poll(() => sideContent.hasAttribute("hidden")).toBe(true)
      expect(getComputedStyle(sideContent).display).toBe("none")

      // Scroll up reveals
      await scrollWindowTo(160)
      await expect
        .element(page.getByTestId("navbar"))
        .not.toHaveAttribute("data-retracted")
      await expect.poll(() => sideContent.hasAttribute("hidden")).toBe(false)
      expect(getComputedStyle(sideContent).display).not.toBe("none")
    }
  })

  it("evaluates declarative visibility precedence across direction, thresholds, and landmarks", async () => {
    await emulateFineDesktop(1280, 800)

    function VisibilityHarness() {
      const containerRef = useRef<HTMLDivElement | null>(null)
      const heroRef = useRef<HTMLElement | null>(null)
      const footerRef = useRef<HTMLElement | null>(null)

      function RevealButton() {
        const actions = useNavbarActions()
        return (
          <Button
            type="button"
            data-testid="manual-reveal"
            size="sm"
            onClick={() => actions.reveal()}
          >
            Reveal
          </Button>
        )
      }

      return (
        <div
          ref={containerRef}
          data-testid="scroll-container"
          style={{ height: 420, overflowY: "auto", position: "relative" }}
        >
          <NavbarProvider
            edge="bottom"
            preset="floating-pill"
            container={containerRef}
            scrollThreshold={20}
            thresholds={{
              mid: 220,
              deep: 520,
            }}
            landmarks={{
              hero: heroRef,
              footer: footerRef,
            }}
            visibility={{
              atTop: "visible",
              scrolled: "visible",
              scrollingDown: "minimized",
              scrollingUp: "visible",
              thresholds: {
                mid: "visible",
                deep: "retracted",
              },
              landmarks: {
                footer: "visible",
              },
            }}
          >
            <NavbarLayout>
              <Navbar data-testid="navbar" aria-label="Article bar">
                <NavbarContent data-testid="content">
                  <NavbarNav>
                    <NavbarList>
                      <NavbarItem>
                        <NavbarLink href="#top" active>
                          <NavbarLabel>Article</NavbarLabel>
                        </NavbarLink>
                      </NavbarItem>
                    </NavbarList>
                  </NavbarNav>
                </NavbarContent>
              </Navbar>
              <NavbarInset>
                <main>
                  <div style={{ position: "sticky", top: 8, zIndex: 50 }}>
                    <RevealButton />
                  </div>
                  <section
                    ref={heroRef}
                    style={{ height: 260, paddingTop: 40 }}
                  >
                    <h1>Hero</h1>
                  </section>
                  <section style={{ height: 900 }}>
                    <h2>Body</h2>
                  </section>
                  <section ref={footerRef} style={{ height: 500 }}>
                    <h2>Footer</h2>
                  </section>
                  <div style={{ height: 600 }} />
                </main>
              </NavbarInset>
            </NavbarLayout>
          </NavbarProvider>
        </div>
      )
    }

    await render(<VisibilityHarness />)
    await nextFrames(4)

    const container = page
      .getByTestId("scroll-container")
      .element() as HTMLElement
    const navbar = page.getByTestId("navbar").element() as HTMLElement
    const content = page.getByTestId("content").element() as HTMLElement

    // 1. At top -> visible
    expect(navbar.getAttribute("data-visibility")).toBe("visible")
    expect(navbar.hasAttribute("data-minimized")).toBe(false)
    expect(navbar.hasAttribute("data-retracted")).toBe(false)

    // 2. Scroll down past scrollThreshold (20) but before mid (220) -> scrollingDown: "minimized" (never inert or hidden!)
    await scrollElementTo(container, 80)
    await scrollElementTo(container, 140)
    await expect
      .element(page.getByTestId("navbar"))
      .toHaveAttribute("data-visibility", "minimized")
    expect(navbar.hasAttribute("data-minimized")).toBe(true)
    expect(navbar.hasAttribute("inert")).toBe(false)
    expect(content.hasAttribute("hidden")).toBe(false)

    // 3. Scroll up slightly (still scrolled, before mid) -> scrollingUp: "visible"
    await scrollElementTo(container, 100)
    await expect
      .element(page.getByTestId("navbar"))
      .toHaveAttribute("data-visibility", "visible")
    expect(navbar.hasAttribute("data-minimized")).toBe(false)

    // 4. Scroll down past `mid` (220) -> threshold `mid: "visible"` beats `scrollingDown: "minimized"`
    await scrollElementTo(container, 300)
    await expect
      .element(page.getByTestId("navbar"))
      .toHaveAttribute("data-visibility", "visible")
    expect(navbar.hasAttribute("data-minimized")).toBe(false)

    // 5. Scroll down past `deep` (520) -> last passed threshold `deep: "retracted"` beats `mid` and direction
    await scrollElementTo(container, 620)
    await expect
      .element(page.getByTestId("navbar"))
      .toHaveAttribute("data-visibility", "retracted")
    expect(navbar.hasAttribute("data-retracted")).toBe(true)
    expect(navbar.hasAttribute("inert")).toBe(true)

    // 6. Imperative `actions.reveal()` temporarily overrides declarative retraction...
    await userEvent.click(page.getByTestId("manual-reveal"))
    await expect
      .element(page.getByTestId("navbar"))
      .not.toHaveAttribute("data-retracted")
    expect(navbar.hasAttribute("inert")).toBe(false)

    // ...and clears automatically on the next discrete scroll transition (scrolling up changes direction)
    await scrollElementTo(container, 560)
    await expect
      .element(page.getByTestId("navbar"))
      .toHaveAttribute("data-retracted", "")

    // 7. Scroll through and past `footer` Scroll Landmark (footer top = 1160, height 500 -> bottom = 1660) -> landmark `footer: "visible"` beats `deep: "retracted"`!
    await scrollElementTo(container, 1300, 4)
    await scrollElementTo(container, 1750, 6)
    await expect
      .element(page.getByTestId("navbar"))
      .toHaveAttribute("data-landmark", "footer")
    await expect
      .element(page.getByTestId("navbar"))
      .toHaveAttribute("data-visibility", "visible")
    expect(navbar.hasAttribute("data-retracted")).toBe(false)
    expect(navbar.hasAttribute("inert")).toBe(false)
  })

  it("enforces keyboard-aware hasFocusWithin Retraction Lock and context lock", async () => {
    await emulateFineDesktop(1280, 800)

    function FocusLockHarness() {
      const [showDynamicLink, setShowDynamicLink] = useState(true)
      const [menuOpen, setMenuOpen] = useState(false)

      function ChildLockHolder({ active }: { readonly active: boolean }) {
        useBarRetractionLock(active)
        return null
      }

      return (
        <div>
          <button type="button" data-testid="before-navbar">
            Before navbar
          </button>
          <NavbarProvider
            edge="top"
            behavior="retractable"
            retract={{
              threshold: 40,
              revealAtTop: 16,
              hideDelta: 12,
              showDelta: 10,
              minVelocity: 0,
            }}
          >
            <NavbarLayout>
              <Navbar data-testid="navbar" aria-label="Primary">
                <NavbarContent data-testid="content">
                  <ChildLockHolder active={menuOpen} />
                  <NavbarBrand>Acme</NavbarBrand>
                  <NavbarNav>
                    <NavbarList>
                      <NavbarItem>
                        <NavbarLink
                          data-testid="first-link"
                          href="#first"
                          onClick={(event) => event.preventDefault()}
                        >
                          <NavbarLabel>First</NavbarLabel>
                        </NavbarLink>
                      </NavbarItem>
                      {showDynamicLink ? (
                        <NavbarItem>
                          <NavbarLink
                            data-testid="dynamic-link"
                            href="#dynamic"
                            onClick={(event) => event.preventDefault()}
                          >
                            <NavbarLabel>Dynamic</NavbarLabel>
                          </NavbarLink>
                        </NavbarItem>
                      ) : null}
                    </NavbarList>
                  </NavbarNav>
                  <NavbarActions>
                    <input
                      data-testid="search-input"
                      aria-label="Search"
                      type="text"
                      className="h-8 w-32 rounded border border-input bg-background px-2 text-sm"
                    />
                  </NavbarActions>
                </NavbarContent>
              </Navbar>
              <NavbarInset>
                <main style={{ height: 2400, paddingTop: 24 }}>
                  <button
                    type="button"
                    data-testid="outside-before"
                    onClick={() => setShowDynamicLink(false)}
                  >
                    Remove dynamic link
                  </button>
                  <button
                    type="button"
                    data-testid="toggle-context-lock"
                    onClick={() => setMenuOpen((prev) => !prev)}
                  >
                    Toggle context lock
                  </button>
                </main>
              </NavbarInset>
            </NavbarLayout>
          </NavbarProvider>
        </div>
      )
    }

    await render(<FocusLockHarness />)
    await nextFrames(3)

    const navbar = page.getByTestId("navbar").element() as HTMLElement

    // 1. Pointer click on NavbarLink must NOT engage stale hasFocusWithin lock -> scrolling down still retracts
    await userEvent.click(page.getByTestId("first-link"))
    await nextFrames(2)
    expect(navbar.hasAttribute("data-locked")).toBe(false)

    await scrollWindowTo(120)
    await scrollWindowTo(280)
    await expect
      .element(page.getByTestId("navbar"))
      .toHaveAttribute("data-retracted", "")

    // Return to top
    await scrollWindowTo(0)
    await expect
      .element(page.getByTestId("navbar"))
      .not.toHaveAttribute("data-retracted")

    // 2. Keyboard Tab focus into NavbarLink engages hasFocusWithin Retraction Lock
    const beforeNavbarBtn = page
      .getByTestId("before-navbar")
      .element() as HTMLButtonElement
    beforeNavbarBtn.focus()
    await pressTab()
    await expect
      .poll(() => document.activeElement?.getAttribute("data-testid"))
      .toBe("first-link")
    await expect
      .element(page.getByTestId("navbar"))
      .toHaveAttribute("data-locked", "")

    // Scrolling down while keyboard-focused MUST NOT retract
    await scrollWindowTo(120)
    await scrollWindowTo(280)
    await scrollWindowTo(420)
    expect(navbar.hasAttribute("data-retracted")).toBe(false)
    expect(navbar.hasAttribute("inert")).toBe(false)

    // 3. Move keyboard focus to dynamic link, then remove dynamic link from DOM -> MutationObserver releases lock
    await pressTab()
    await expect
      .poll(() => document.activeElement?.getAttribute("data-testid"))
      .toBe("dynamic-link")
    expect(navbar.hasAttribute("data-locked")).toBe(true)

    const removeBtn = page
      .getByTestId("outside-before")
      .element() as HTMLButtonElement
    // Dispatch synthetic click without moving focus via pointer so MutationObserver handles the removed activeElement
    removeBtn.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    await expect
      .element(page.getByTestId("navbar"))
      .not.toHaveAttribute("data-locked")

    // Now scrolling down retracts cleanly
    await scrollWindowTo(540)
    await scrollWindowTo(700)
    await expect
      .element(page.getByTestId("navbar"))
      .toHaveAttribute("data-retracted", "")

    // Return to top
    await scrollWindowTo(0)
    await expect
      .element(page.getByTestId("navbar"))
      .not.toHaveAttribute("data-retracted")

    // 4. Clicking an editable <input> inside Navbar DOES engage hasFocusWithin lock
    await userEvent.click(page.getByTestId("search-input"))
    await expect
      .element(page.getByTestId("navbar"))
      .toHaveAttribute("data-locked", "")
    await scrollWindowTo(160)
    await scrollWindowTo(320)
    expect(navbar.hasAttribute("data-retracted")).toBe(false)

    // Blurring to outside button releases focus lock
    await userEvent.click(page.getByTestId("outside-before"))
    await expect
      .element(page.getByTestId("navbar"))
      .not.toHaveAttribute("data-locked")

    // 5. BarRetractionLockContext lock prevents retraction and releases when turned off
    await scrollWindowTo(0)
    await userEvent.click(page.getByTestId("toggle-context-lock"))
    await expect
      .element(page.getByTestId("navbar"))
      .toHaveAttribute("data-locked", "")
    await scrollWindowTo(160)
    await scrollWindowTo(340)
    expect(navbar.hasAttribute("data-retracted")).toBe(false)

    await userEvent.click(page.getByTestId("toggle-context-lock"))
    await expect
      .element(page.getByTestId("navbar"))
      .not.toHaveAttribute("data-locked")
    await scrollWindowTo(520)
    await expect
      .element(page.getByTestId("navbar"))
      .toHaveAttribute("data-retracted", "")
  })

  it("executes the complete Safari 26 hiding lifecycle and reduced-motion path", async () => {
    await emulateFineDesktop(1280, 800)

    function LifecycleHarness({
      initialHidden,
    }: {
      readonly initialHidden: boolean
    }) {
      const [shouldHide, setShouldHide] = useState(initialHidden)
      return (
        <div>
          <button
            type="button"
            data-testid="toggle-hide"
            onClick={() => setShouldHide((prev) => !prev)}
          >
            Toggle hide
          </button>
          <NavbarProvider
            edge="right"
            flow="overlay"
            chrome="pill"
            visibility={shouldHide ? "retracted" : "visible"}
          >
            <Navbar data-testid="navbar" aria-label="Floating rail">
              <NavbarContent data-testid="content">
                <NavbarNav>
                  <NavbarList>
                    <NavbarItem>
                      <NavbarLink href="#section" active>
                        <NavbarLabel>Section</NavbarLabel>
                      </NavbarLink>
                    </NavbarItem>
                  </NavbarList>
                </NavbarNav>
              </NavbarContent>
            </Navbar>
          </NavbarProvider>
        </div>
      )
    }

    // 1. Initial hidden mount starts directly with inert on Navbar + hidden (display: none) on NavbarContent, zero starting/ending style
    const { unmount } = await render(<LifecycleHarness initialHidden={true} />)
    await nextFrames(2)

    const initialNav = page.getByTestId("navbar").element() as HTMLElement
    const initialContent = page.getByTestId("content").element() as HTMLElement
    expect(initialNav.hasAttribute("inert")).toBe(true)
    expect(initialNav.hasAttribute("hidden")).toBe(false)
    expect(initialContent.hasAttribute("hidden")).toBe(true)
    expect(getComputedStyle(initialContent).display).toBe("none")
    expect(initialContent.hasAttribute("data-starting-style")).toBe(false)
    expect(initialContent.hasAttribute("data-ending-style")).toBe(false)

    // 2. Re-entry from hidden removes hidden, flashes data-starting-style synchronously / on initial commit, and clears data-starting-style on the next animation frame
    let sawStartingStyle = false
    const startingObserver = new MutationObserver(() => {
      if (initialContent.hasAttribute("data-starting-style")) {
        sawStartingStyle = true
      }
    })
    startingObserver.observe(initialContent, {
      attributes: true,
      attributeFilter: ["data-starting-style"],
    })

    await userEvent.click(page.getByTestId("toggle-hide"))
    await expect.poll(() => !initialContent.hasAttribute("hidden")).toBe(true)
    expect(initialNav.hasAttribute("inert")).toBe(false)
    await expect
      .poll(() => !initialContent.hasAttribute("data-starting-style"))
      .toBe(true)
    startingObserver.disconnect()
    expect(sawStartingStyle).toBe(true)
    expect(getComputedStyle(initialContent).display).not.toBe("none")

    // Wait for resting transform before triggering exit
    await expect
      .poll(() => Math.abs(getTransformTranslate(initialContent).x))
      .toBeLessThan(30)

    // 3. Exit sets inert + data-ending-style immediately while still visible, then commits post-transition hidden on NavbarContent (never on outer Navbar)
    await userEvent.click(page.getByTestId("toggle-hide"))
    expect(initialNav.hasAttribute("inert")).toBe(true)
    expect(initialNav.hasAttribute("hidden")).toBe(false)
    expect(initialContent.hasAttribute("data-ending-style")).toBe(true)
    expect(initialContent.hasAttribute("hidden")).toBe(false)

    await expect.poll(() => initialContent.hasAttribute("hidden")).toBe(true)
    expect(initialContent.hasAttribute("data-ending-style")).toBe(false)
    expect(initialNav.hasAttribute("hidden")).toBe(false)
    expect(getComputedStyle(initialContent).display).toBe("none")

    // 4. Clean re-entry timer cancellation: re-enter mid-exit while data-ending-style is active -> stays visible even past fallback timeout (~500ms)
    await userEvent.click(page.getByTestId("toggle-hide"))
    await expect.poll(() => !initialContent.hasAttribute("hidden")).toBe(true)
    await nextFrames(3)

    // Start exit (data-ending-style active)
    await userEvent.click(page.getByTestId("toggle-hide"))
    expect(initialContent.hasAttribute("data-ending-style")).toBe(true)
    expect(initialContent.hasAttribute("hidden")).toBe(false)

    // Immediately re-enter before transitionend / fallback fires
    await userEvent.click(page.getByTestId("toggle-hide"))
    expect(initialNav.hasAttribute("inert")).toBe(false)
    expect(initialContent.hasAttribute("data-ending-style")).toBe(false)
    expect(initialContent.hasAttribute("hidden")).toBe(false)

    // Wait past the ~380ms computed-style fallback window -> must STILL be visible (stale timer cancelled!)
    await waitMs(480)
    expect(initialContent.hasAttribute("hidden")).toBe(false)
    expect(getComputedStyle(initialContent).display).not.toBe("none")

    await unmount()

    // 5. Immediate transitions under prefers-reduced-motion: reduce (CDP media emulation on Chromium)
    if (await emulateReducedMotion("reduce")) {
      expect(
        window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      ).toBe(true)

      await render(<LifecycleHarness initialHidden={false} />)
      await nextFrames(2)

      const reducedNav = page.getByTestId("navbar").element() as HTMLElement
      const reducedContent = page
        .getByTestId("content")
        .element() as HTMLElement
      expect(reducedContent.hasAttribute("hidden")).toBe(false)

      // Hide under reduced motion -> immediately commits hidden with zero ending-style delay
      await userEvent.click(page.getByTestId("toggle-hide"))
      expect(reducedNav.hasAttribute("inert")).toBe(true)
      expect(reducedContent.hasAttribute("hidden")).toBe(true)
      expect(reducedContent.hasAttribute("data-ending-style")).toBe(false)
      expect(getComputedStyle(reducedContent).display).toBe("none")

      // Re-enter under reduced motion -> immediately removes hidden with zero starting-style delay
      await userEvent.click(page.getByTestId("toggle-hide"))
      expect(reducedNav.hasAttribute("inert")).toBe(false)
      expect(reducedContent.hasAttribute("hidden")).toBe(false)
      expect(reducedContent.hasAttribute("data-starting-style")).toBe(false)
      expect(getComputedStyle(reducedContent).display).not.toBe("none")
    }
  })

  it("passes axe-core audits across visible, retracted, navigation, and banner landmarks", async () => {
    await emulateFineDesktop(1280, 800)

    const { rerender } = await render(
      <NavbarProvider edge="top" landmark="navigation" visibility="visible">
        <NavbarLayout>
          <Navbar data-testid="navbar" aria-label="Primary">
            <NavbarContent data-testid="content">
              <NavbarBrand>Acme</NavbarBrand>
              <NavbarNav aria-label="Main sections">
                <NavbarList>
                  <NavbarItem>
                    <NavbarLink href="#overview" active>
                      <NavbarLabel>Overview</NavbarLabel>
                    </NavbarLink>
                  </NavbarItem>
                  <NavbarItem>
                    <NavbarLink href="#docs">
                      <NavbarLabel>Docs</NavbarLabel>
                    </NavbarLink>
                  </NavbarItem>
                </NavbarList>
              </NavbarNav>
              <NavbarActions>
                <Button size="sm">Get started</Button>
              </NavbarActions>
            </NavbarContent>
          </Navbar>
          <NavbarInset>
            <main>
              <h1>Dashboard</h1>
              <p>Accessible page content.</p>
            </main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )

    await nextFrames(3)

    // Deduplicated NavbarNav with explicit aria-label carries role="group" (no axe aria-prohibited-attr violation)
    const navSlot = document.querySelector<HTMLElement>(
      '[data-slot="navbar-nav"]',
    )
    expect(navSlot?.tagName).toBe("DIV")
    expect(navSlot?.getAttribute("role")).toBe("group")

    const visibleResults = await runAxe(document.body)
    expect(visibleResults.violations).toEqual([])

    // Retracted state (inert + post-transition hidden) also passes axe-core cleanly
    await rerender(
      <NavbarProvider edge="top" landmark="navigation" visibility="retracted">
        <NavbarLayout>
          <Navbar data-testid="navbar" aria-label="Primary">
            <NavbarContent data-testid="content">
              <NavbarBrand>Acme</NavbarBrand>
              <NavbarNav aria-label="Main sections">
                <NavbarList>
                  <NavbarItem>
                    <NavbarLink href="#overview" active>
                      <NavbarLabel>Overview</NavbarLabel>
                    </NavbarLink>
                  </NavbarItem>
                </NavbarList>
              </NavbarNav>
            </NavbarContent>
          </Navbar>
          <NavbarInset>
            <main>
              <h1>Dashboard</h1>
              <p>Accessible page content.</p>
            </main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )

    const contentEl = page.getByTestId("content").element() as HTMLElement
    await expect.poll(() => contentEl.hasAttribute("hidden")).toBe(true)

    const retractedResults = await runAxe(document.body)
    expect(retractedResults.violations).toEqual([])

    // landmark="banner" renders <header> + <nav> inside NavbarNav with zero axe violations
    await rerender(
      <NavbarProvider edge="top" landmark="banner" preset="morph-pill">
        <NavbarLayout>
          <Navbar data-testid="navbar">
            <NavbarContent data-testid="content">
              <NavbarBrand>Acme</NavbarBrand>
              <NavbarNav aria-label="Primary">
                <NavbarList>
                  <NavbarItem>
                    <NavbarLink href="#overview" active>
                      <NavbarLabel>Overview</NavbarLabel>
                    </NavbarLink>
                  </NavbarItem>
                </NavbarList>
              </NavbarNav>
            </NavbarContent>
          </Navbar>
          <NavbarInset>
            <main>
              <h1>Marketing</h1>
              <p>Banner landmark content.</p>
            </main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )

    await nextFrames(3)
    const bannerNav = page.getByTestId("navbar").element() as HTMLElement
    expect(bannerNav.tagName).toBe("HEADER")
    expect(document.querySelector('[data-slot="navbar-nav"]')?.tagName).toBe(
      "NAV",
    )

    const bannerResults = await runAxe(document.body)
    expect(bannerResults.violations).toEqual([])
  })

  it("insulates NavbarNav and in-content NavbarAccessory from unrelated scroll, direction, threshold, landmark, chrome, fill, and density transitions", async () => {
    await emulateFineDesktop(1280, 800)

    let navRenders = 0
    let inContentAccessoryRenders = 0

    function ScrollIsolationHarness() {
      const containerRef = useRef<HTMLDivElement | null>(null)
      const landmarkRef = useRef<HTMLDivElement | null>(null)
      return (
        <div
          ref={containerRef}
          data-testid="iso-scroll"
          style={{ height: 360, overflowY: "auto", position: "relative" }}
        >
          <NavbarProvider
            edge="top"
            preset="morph-pill"
            flow="overlay"
            container={containerRef}
            trackDirection
            thresholds={{ mid: 140 }}
            landmarks={{ hero: landmarkRef }}
            density={{ atTop: "md", scrolled: "sm" }}
            chrome={{ atTop: "full", scrolled: "pill" }}
            fill={{ atTop: "transparent", scrolled: "glass" }}
            safeArea={false}
          >
            <NavbarLayout>
              <Navbar data-testid="iso-navbar" aria-label="Isolated nav">
                <NavbarContent data-testid="iso-content">
                  <NavbarBrand>Acme</NavbarBrand>
                  <Profiler
                    id="iso-in-content-accessory"
                    onRender={() => {
                      inContentAccessoryRenders += 1
                    }}
                  >
                    <NavbarAccessory data-testid="iso-accessory">
                      <span>Quick</span>
                    </NavbarAccessory>
                  </Profiler>
                  <Profiler
                    id="iso-navbar-nav"
                    onRender={() => {
                      navRenders += 1
                    }}
                  >
                    <NavbarNav data-testid="iso-nav">
                      <NavbarList>
                        <NavbarItem>
                          <NavbarLink href="#overview" active>
                            <NavbarLabel>Overview</NavbarLabel>
                          </NavbarLink>
                        </NavbarItem>
                        <NavbarItem>
                          <NavbarLink href="#docs">
                            <NavbarLabel>Docs</NavbarLabel>
                          </NavbarLink>
                        </NavbarItem>
                      </NavbarList>
                    </NavbarNav>
                  </Profiler>
                </NavbarContent>
              </Navbar>
              <NavbarInset>
                <main>
                  <div ref={landmarkRef} style={{ height: 180 }}>
                    <h1>Hero</h1>
                  </div>
                  <div style={{ height: 1200 }} />
                </main>
              </NavbarInset>
            </NavbarLayout>
          </NavbarProvider>
        </div>
      )
    }

    await render(<ScrollIsolationHarness />)
    await nextFrames(3)

    const container = page.getByTestId("iso-scroll").element() as HTMLElement
    const navRendersBefore = navRenders
    const accessoryRendersBefore = inContentAccessoryRenders

    // Trigger scrolled, direction=down, threshold=mid, landmark=passed, chrome/fill/density changes, then direction=up, then back to top
    await scrollElementTo(container, 80, 3)
    await scrollElementTo(container, 260, 4)
    await expect
      .element(page.getByTestId("iso-navbar"))
      .toHaveAttribute("data-scrolled", "")
    await expect
      .element(page.getByTestId("iso-navbar"))
      .toHaveAttribute("data-chrome", "pill")
    await expect
      .element(page.getByTestId("iso-navbar"))
      .toHaveAttribute("data-density", "sm")

    await scrollElementTo(container, 180, 3)
    await scrollElementTo(container, 0, 3)
    await expect
      .element(page.getByTestId("iso-navbar"))
      .not.toHaveAttribute("data-scrolled")

    const navDelta = navRenders - navRendersBefore
    const accessoryDelta = inContentAccessoryRenders - accessoryRendersBefore
    expect(
      { navDelta, accessoryDelta },
      `Measured unrelated-scroll commits: NavbarNav=${navDelta}, in-content NavbarAccessory=${accessoryDelta}`,
    ).toEqual({
      navDelta: 0,
      accessoryDelta: 0,
    })
  })

  it("fires all four effect-guarded dev warnings once on client mount (StrictMode-safe)", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    // 1. Missing accessible name on landmark="navigation"
    const { unmount: u1 } = await render(
      <StrictMode>
        <Navbar landmark="navigation">
          <NavbarContent>Unnamed</NavbarContent>
        </Navbar>
      </StrictMode>,
    )
    await nextFrames(1)
    expect(
      warnSpy.mock.calls.filter((call) =>
        String(call[0]).includes('landmark="navigation"'),
      ),
    ).toHaveLength(1)
    await u1()

    // 2. Redundant "navigation" word in Navbar aria-label
    const { unmount: u2 } = await render(
      <StrictMode>
        <Navbar landmark="navigation" aria-label="Primary Navigation">
          <NavbarContent>Redundant</NavbarContent>
        </Navbar>
      </StrictMode>,
    )
    await nextFrames(1)
    expect(
      warnSpy.mock.calls.filter(
        (call) =>
          String(call[0]).includes("<Navbar>") &&
          String(call[0]).includes('redundant word "navigation"'),
      ),
    ).toHaveLength(1)
    await u2()

    // 3. Redundant "navigation" word on <nav>-rendering NavbarNav
    const { unmount: u3 } = await render(
      <StrictMode>
        <Navbar landmark="banner">
          <NavbarContent>
            <NavbarNav aria-label="Main navigation">
              <NavbarList />
            </NavbarNav>
          </NavbarContent>
        </Navbar>
      </StrictMode>,
    )
    await nextFrames(1)
    expect(
      warnSpy.mock.calls.filter(
        (call) =>
          String(call[0]).includes("<NavbarNav>") &&
          String(call[0]).includes('redundant word "navigation"'),
      ),
    ).toHaveLength(1)
    await u3()

    // 4. Nested Navbar ignored config props inside NavbarProvider
    const { unmount: u4 } = await render(
      <StrictMode>
        <NavbarProvider edge="left" preset="rail">
          <Navbar aria-label="Rail" preset="glass">
            <NavbarContent>Nested</NavbarContent>
          </Navbar>
        </NavbarProvider>
      </StrictMode>,
    )
    await nextFrames(1)
    expect(
      warnSpy.mock.calls.filter((call) =>
        String(call[0]).includes("ignored config prop(s) (preset)"),
      ),
    ).toHaveLength(1)
    await u4()

    // 5. Simultaneous open and defaultOpen on toggleable Navbar
    const { unmount: u5 } = await render(
      <StrictMode>
        <Navbar
          edge="top"
          behavior="toggleable"
          open={false}
          defaultOpen={true}
          aria-label="Dual open"
        >
          <NavbarContent>Dual</NavbarContent>
        </Navbar>
      </StrictMode>,
    )
    await nextFrames(1)
    expect(
      warnSpy.mock.calls.filter((call) =>
        String(call[0]).includes("received both `open` and `defaultOpen`"),
      ),
    ).toHaveLength(1)
    await u5()
  })
})
