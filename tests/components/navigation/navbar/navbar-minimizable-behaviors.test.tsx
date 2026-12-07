import { Profiler, StrictMode, useEffect, useRef, useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Button } from "@/components/ui/button"
import { useVirtualKeyboard } from "@/hooks/use-virtual-keyboard"
import {
  Navbar,
  NavbarAccessory,
  NavbarActions,
  NavbarBadge,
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
  NavbarSeparator,
  useNavbarActions,
  useNavbarScroll,
  type BarKeyboardBehavior,
  type NavIndicatorState,
} from "@/components/ui/navbar"
import { runAxe } from "../../../setup/axe"
import {
  getTransformTranslate,
  nextFrames,
  pressTab,
  resetEmulation,
  scrollWindowTo,
} from "../../../setup/browser-helpers"

afterEach(async () => {
  vi.restoreAllMocks()
  window.scrollTo({ top: 0, behavior: "instant" })
  await resetEmulation()
  await page.viewport(1280, 800)
  await nextFrames(2)
})

describe("Navbar Minimizable & Keyboard Behaviors", () => {
  it("supports minimizable (iOS 26) defaults, pure CSS :has() + :first-child fallback, per-slot minimizeBehavior, compaction, indicator sync, and expand() override", async () => {
    await page.viewport(390, 844)
    await nextFrames(2)

    const indicatorStates: NavIndicatorState[] = []

    function MinimizableSelectionHarness({
      activeIndex,
      itemDisplay = "stacked",
      brandBehavior = "auto",
      actionsBehavior = "auto",
      declarativeMinimized = false,
    }: {
      readonly activeIndex: 0 | 1 | 2 | null
      readonly itemDisplay?: "icon-label" | "stacked" | "icon" | "label"
      readonly brandBehavior?: "auto" | "keep" | "hide"
      readonly actionsBehavior?: "auto" | "keep" | "hide"
      readonly declarativeMinimized?: boolean
    }) {
      function ExpandTrigger() {
        const actions = useNavbarActions()
        return (
          <Button
            type="button"
            data-testid="imperative-expand"
            size="sm"
            onClick={() => actions.expand()}
          >
            Expand
          </Button>
        )
      }

      return (
        <NavbarProvider
          edge="bottom"
          preset="floating-pill"
          behavior="minimizable"
          itemDisplay={itemDisplay}
          visibility={
            declarativeMinimized
              ? { atTop: "visible", scrolled: "minimized" }
              : undefined
          }
          safeArea={false}
        >
          <NavbarLayout>
            <Navbar data-testid="min-nav" aria-label="Primary tabs">
              <NavbarContent data-testid="min-content">
                <NavbarBrand
                  data-testid="min-brand"
                  minimizeBehavior={brandBehavior}
                >
                  Acme
                </NavbarBrand>
                <NavbarSeparator data-testid="min-sep" />
                <NavbarNav
                  onIndicatorChange={(state) => {
                    indicatorStates.push(state)
                  }}
                >
                  <NavbarList data-testid="min-list">
                    <NavbarItem data-testid="item-0">
                      <NavbarLink
                        data-testid="link-0"
                        href="#feed"
                        active={activeIndex === 0}
                        onClick={(event) => event.preventDefault()}
                      >
                        <svg aria-hidden="true" viewBox="0 0 16 16" />
                        <NavbarLabel data-testid="label-0">Feed</NavbarLabel>
                        <NavbarBadge data-testid="badge-0" count={5} />
                      </NavbarLink>
                    </NavbarItem>
                    <NavbarItem data-testid="item-1">
                      <NavbarLink
                        data-testid="link-1"
                        href="#explore"
                        active={activeIndex === 1}
                        onClick={(event) => event.preventDefault()}
                      >
                        <svg aria-hidden="true" viewBox="0 0 16 16" />
                        <NavbarLabel data-testid="label-1">Explore</NavbarLabel>
                      </NavbarLink>
                    </NavbarItem>
                    <NavbarItem data-testid="item-2">
                      <a
                        data-slot="navbar-link"
                        data-testid="link-2"
                        href="#library"
                        aria-current={activeIndex === 2 ? "page" : undefined}
                        onClick={(event) => event.preventDefault()}
                      >
                        <svg aria-hidden="true" viewBox="0 0 16 16" />
                        <NavbarLabel data-testid="label-2">Library</NavbarLabel>
                      </a>
                    </NavbarItem>
                  </NavbarList>
                  <NavbarIndicator data-testid="min-indicator" />
                </NavbarNav>
                <NavbarActions
                  data-testid="min-actions"
                  minimizeBehavior={actionsBehavior}
                >
                  <Button size="icon-sm" variant="outline" aria-label="Add">
                    +
                  </Button>
                </NavbarActions>
              </NavbarContent>
            </Navbar>
            <NavbarInset>
              <main style={{ height: 2600, padding: 16 }}>
                <div style={{ position: "sticky", top: 12, zIndex: 50 }}>
                  <ExpandTrigger />
                </div>
                <h1>Minimizable feed</h1>
              </main>
            </NavbarInset>
          </NavbarLayout>
        </NavbarProvider>
      )
    }

    const { rerender } = await render(
      <MinimizableSelectionHarness activeIndex={1} />,
    )
    await nextFrames(3)

    const nav = page.getByTestId("min-nav").element() as HTMLElement
    const content = page.getByTestId("min-content").element() as HTMLElement
    const expandedWidth = content.getBoundingClientRect().width
    expect(expandedWidth).toBeGreaterThan(280)

    // 1. iOS 26 defaults: scrolling below threshold (64px) does NOT minimize
    await scrollWindowTo(48)
    expect(nav.hasAttribute("data-minimized")).toBe(false)

    // Scrolling past threshold (64px) + hideDelta (16px) minimizes into compact pill without ever applying inert or hidden
    await scrollWindowTo(120)
    await scrollWindowTo(220)
    await expect
      .element(page.getByTestId("min-nav"))
      .toHaveAttribute("data-minimized", "")
    expect(nav.hasAttribute("inert")).toBe(false)
    expect(content.hasAttribute("hidden")).toBe(false)

    // Wait for width transition to compact
    await expect
      .poll(() => content.getBoundingClientRect().width)
      .toBeLessThan(140)

    // Active item (item-1 via data-active) stays visible; item-0, item-2, brand, actions, separator hide; indicator hides
    expect(
      getComputedStyle(page.getByTestId("item-1").element()).display,
    ).not.toBe("none")
    expect(getComputedStyle(page.getByTestId("item-0").element()).display).toBe(
      "none",
    )
    expect(getComputedStyle(page.getByTestId("item-2").element()).display).toBe(
      "none",
    )
    expect(
      getComputedStyle(page.getByTestId("min-brand").element()).display,
    ).toBe("none")
    expect(
      getComputedStyle(page.getByTestId("min-actions").element()).display,
    ).toBe("none")
    expect(
      getComputedStyle(page.getByTestId("min-sep").element()).display,
    ).toBe("none")
    expect(
      page.getByTestId("min-indicator").element().hasAttribute("data-visible"),
    ).toBe(false)
    // Stacked label compacts to sr-only (1x1px) when minimized
    expect(
      Math.round(
        page.getByTestId("label-1").element().getBoundingClientRect().width,
      ),
    ).toBeLessThanOrEqual(2)

    // 2. CSS :has([aria-current="page"]) without data-active selects item-2
    await rerender(<MinimizableSelectionHarness activeIndex={2} />)
    await nextFrames(2)
    expect(
      getComputedStyle(page.getByTestId("item-2").element()).display,
    ).not.toBe("none")
    expect(getComputedStyle(page.getByTestId("item-0").element()).display).toBe(
      "none",
    )
    expect(getComputedStyle(page.getByTestId("item-1").element()).display).toBe(
      "none",
    )

    // 3. Automatic :first-child fallback when NO item is active keeps item-0 visible so pill is never empty, + corner-anchored NavbarBadge
    await rerender(
      <MinimizableSelectionHarness
        activeIndex={null}
        itemDisplay="label"
        brandBehavior="keep"
        actionsBehavior="keep"
      />,
    )
    await nextFrames(2)
    expect(
      getComputedStyle(page.getByTestId("item-0").element()).display,
    ).not.toBe("none")
    expect(getComputedStyle(page.getByTestId("item-1").element()).display).toBe(
      "none",
    )
    expect(getComputedStyle(page.getByTestId("item-2").element()).display).toBe(
      "none",
    )
    // itemDisplay="label" preserves visible text label in minimized pill
    expect(
      page.getByTestId("label-0").element().getBoundingClientRect().width,
    ).toBeGreaterThan(20)
    // NavbarBadge switches to absolute corner positioning in minimized state
    expect(
      getComputedStyle(page.getByTestId("badge-0").element()).position,
    ).toBe("absolute")
    // minimizeBehavior="keep" keeps brand and actions visible
    expect(
      getComputedStyle(page.getByTestId("min-brand").element()).display,
    ).not.toBe("none")
    expect(
      getComputedStyle(page.getByTestId("min-actions").element()).display,
    ).not.toBe("none")

    // 4. Scroll up by >= showDelta (10px) re-expands and triggers instant indicator sync
    indicatorStates.length = 0
    await rerender(<MinimizableSelectionHarness activeIndex={1} />)
    await nextFrames(2)
    await scrollWindowTo(190)
    await expect
      .element(page.getByTestId("min-nav"))
      .not.toHaveAttribute("data-minimized")
    expect(
      indicatorStates.some((state) => state.visible && state.instant),
    ).toBe(true)

    // 5. Declarative visibility="minimized" + actions.expand() transient manual override clears on next scroll direction change
    await rerender(
      <MinimizableSelectionHarness
        activeIndex={1}
        declarativeMinimized={true}
      />,
    )
    await nextFrames(2)
    expect(nav.hasAttribute("data-minimized")).toBe(true)

    await userEvent.click(page.getByTestId("imperative-expand"))
    await expect
      .element(page.getByTestId("min-nav"))
      .not.toHaveAttribute("data-minimized")

    // Next discrete scroll direction transition clears manual override
    await scrollWindowTo(260)
    await expect
      .element(page.getByTestId("min-nav"))
      .toHaveAttribute("data-minimized", "")

    const minAxe = await runAxe(document.body)
    expect(minAxe.violations).toEqual([])
  })

  it("expands on real click without navigating or locking future scroll minimization, never intercepts sibling NavbarAccessory, and expands immediately on keyboard Tab", async () => {
    await page.viewport(390, 844)
    window.location.hash = "#initial-route"
    await nextFrames(2)

    let navClickCount = 0
    let accessoryClickCount = 0

    function TapAndTabHarness() {
      return (
        <div>
          <button type="button" data-testid="before-min-bar">
            Before bottom bar
          </button>
          <NavbarProvider
            edge="bottom"
            preset="floating-pill"
            behavior="minimizable"
            minimize={{
              threshold: 40,
              revealAtTop: 16,
              hideDelta: 12,
              showDelta: 10,
              minVelocity: 0,
            }}
            safeArea={false}
          >
            <NavbarLayout>
              <Navbar data-testid="tap-nav" aria-label="App tabs">
                <NavbarContent data-testid="tap-content">
                  <NavbarNav>
                    <NavbarList>
                      <NavbarItem>
                        <NavbarLink
                          data-testid="tab-home"
                          href="#home-route"
                          onClick={(event) => {
                            event.preventDefault()
                            navClickCount += 1
                          }}
                        >
                          <svg aria-hidden="true" viewBox="0 0 16 16" />
                          <NavbarLabel>Home</NavbarLabel>
                        </NavbarLink>
                      </NavbarItem>
                      <NavbarItem>
                        <NavbarLink
                          data-testid="tab-active"
                          href="#active-route"
                          active
                          onClick={(event) => {
                            event.preventDefault()
                            navClickCount += 1
                          }}
                        >
                          <svg aria-hidden="true" viewBox="0 0 16 16" />
                          <NavbarLabel>Search</NavbarLabel>
                        </NavbarLink>
                      </NavbarItem>
                    </NavbarList>
                  </NavbarNav>
                </NavbarContent>
                <NavbarAccessory placement="trailing" data-testid="sibling-acc">
                  <Button
                    type="button"
                    size="icon-sm"
                    data-testid="acc-btn"
                    aria-label="Quick compose"
                    onClick={() => {
                      accessoryClickCount += 1
                    }}
                  >
                    +
                  </Button>
                </NavbarAccessory>
              </Navbar>
              <NavbarInset>
                <main style={{ height: 2600 }}>
                  <h1>Tap-to-expand test</h1>
                </main>
              </NavbarInset>
            </NavbarLayout>
          </NavbarProvider>
        </div>
      )
    }

    await render(<TapAndTabHarness />)
    await nextFrames(3)

    const nav = page.getByTestId("tap-nav").element() as HTMLElement

    // Scroll down to minimize
    await scrollWindowTo(120)
    await scrollWindowTo(240)
    await expect
      .element(page.getByTestId("tap-nav"))
      .toHaveAttribute("data-minimized", "")

    // 1. Clicking sibling NavbarAccessory while minimized fires immediately and does NOT expand or get intercepted
    await userEvent.click(page.getByTestId("acc-btn"))
    expect(accessoryClickCount).toBe(1)
    expect(nav.hasAttribute("data-minimized")).toBe(true)

    // 2. Real click on minimized active NavbarLink expands the bar WITHOUT firing link navigation or route hash change, and WITHOUT locking hasFocusWithin
    await userEvent.click(page.getByTestId("tab-active"))
    await expect
      .element(page.getByTestId("tap-nav"))
      .not.toHaveAttribute("data-minimized")
    expect(navClickCount).toBe(0)
    expect(window.location.hash).toBe("#initial-route")
    expect(nav.hasAttribute("data-locked")).toBe(false)

    // 3. Subsequent downward scroll cleanly re-minimizes (proving pointer tap left zero stale Retraction Lock!)
    await scrollWindowTo(340)
    await scrollWindowTo(460)
    await expect
      .element(page.getByTestId("tap-nav"))
      .toHaveAttribute("data-minimized", "")

    // 4. Keyboard Tab focus entry into minimized pill engages :focus-visible hasFocusWithin lock and expands immediately
    const beforeBtn = page
      .getByTestId("before-min-bar")
      .element() as HTMLButtonElement
    beforeBtn.focus()
    await pressTab()
    await expect
      .poll(() => document.activeElement?.getAttribute("data-testid"))
      .toBe("tab-active")
    await expect
      .element(page.getByTestId("tap-nav"))
      .toHaveAttribute("data-locked", "")
    await expect
      .element(page.getByTestId("tap-nav"))
      .not.toHaveAttribute("data-minimized")
    expect(
      getComputedStyle(page.getByTestId("tab-home").element()).display,
    ).not.toBe("none")

    // Clicking an expanded link navigates normally
    await userEvent.click(page.getByTestId("tab-home"))
    expect(navClickCount).toBe(1)
    window.location.hash = ""
  })

  it("positions 4-edge dual-scope NavbarAccessory slots (above -> inline collapse, bottom <-> left order-first, >=16px inputs, Safari 26 hiding, and inner rail FAB)", async () => {
    await page.viewport(390, 844)
    await nextFrames(2)

    let miniPlayerUnmounts = 0

    function StatefulMiniPlayer() {
      const [playing, setPlaying] = useState(false)
      useEffect(() => {
        return () => {
          miniPlayerUnmounts += 1
        }
      }, [])
      return (
        <button
          type="button"
          data-testid="mini-player-btn"
          data-playing={String(playing)}
          onClick={() => setPlaying((p) => !p)}
        >
          Now Playing
        </button>
      )
    }

    function BottomAccessoryScene({
      visibility,
      aboveBehavior = "auto",
      trailingBehavior = "auto",
    }: {
      readonly visibility: "visible" | "minimized"
      readonly aboveBehavior?: "auto" | "keep" | "hide"
      readonly trailingBehavior?: "auto" | "keep" | "hide"
    }) {
      return (
        <NavbarProvider
          edge="bottom"
          preset="floating-pill"
          visibility={visibility}
          safeArea={false}
        >
          <NavbarLayout>
            <Navbar data-testid="acc-nav" aria-label="Media player">
              <NavbarContent data-testid="acc-content">
                <NavbarNav>
                  <NavbarList>
                    <NavbarItem>
                      <NavbarLink href="#listen" active>
                        <svg aria-hidden="true" viewBox="0 0 16 16" />
                        <NavbarLabel>Listen</NavbarLabel>
                      </NavbarLink>
                    </NavbarItem>
                    <NavbarItem>
                      <NavbarLink href="#browse">
                        <svg aria-hidden="true" viewBox="0 0 16 16" />
                        <NavbarLabel>Browse</NavbarLabel>
                      </NavbarLink>
                    </NavbarItem>
                  </NavbarList>
                </NavbarNav>
              </NavbarContent>
              <NavbarAccessory
                placement="above"
                minimizeBehavior={aboveBehavior}
                data-testid="acc-above"
              >
                <StatefulMiniPlayer />
              </NavbarAccessory>
              <NavbarAccessory
                placement="trailing"
                minimizeBehavior={trailingBehavior}
                data-testid="acc-trailing"
              >
                <input
                  data-testid="acc-input"
                  aria-label="Filter songs"
                  className="w-20 text-xs"
                />
              </NavbarAccessory>
            </Navbar>
            <NavbarInset>
              <main style={{ height: 1200 }}>
                <h1>Music</h1>
              </main>
            </NavbarInset>
          </NavbarLayout>
        </NavbarProvider>
      )
    }

    // 1. Bottom 3-part layout: [NavbarContent pill] + [above Mini-player] + [trailing Search] -> collapses inline [Pill] [Mini-player] [Search] when minimized with 0 unmounts
    const { rerender } = await render(
      <BottomAccessoryScene visibility="visible" />,
    )

    await nextFrames(3)

    const contentEl = page.getByTestId("acc-content").element() as HTMLElement
    const aboveEl = page.getByTestId("acc-above").element() as HTMLElement
    const trailingEl = page.getByTestId("acc-trailing").element() as HTMLElement
    const accInput = page.getByTestId("acc-input").element() as HTMLInputElement

    // Enforces >= 16px input text sizing even when consumer passes text-xs
    expect(
      Number.parseFloat(getComputedStyle(accInput).fontSize),
    ).toBeGreaterThanOrEqual(16)

    // Expanded: above sits stacked above content; trailing sits detached (~8px) to the right of content
    expect(aboveEl.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      contentEl.getBoundingClientRect().top + 1,
    )
    const detachedGap =
      trailingEl.getBoundingClientRect().left -
      contentEl.getBoundingClientRect().right
    expect(detachedGap).toBeGreaterThanOrEqual(6)
    expect(detachedGap).toBeLessThanOrEqual(12)

    await userEvent.click(page.getByTestId("mini-player-btn"))
    expect(
      page
        .getByTestId("mini-player-btn")
        .element()
        .getAttribute("data-playing"),
    ).toBe("true")

    // Minimize -> above collapses inline beside pill: [Pill] -> [Mini-player] -> [Search] in one horizontal row with zero unmount
    await rerender(<BottomAccessoryScene visibility="minimized" />)

    await expect
      .poll(() => {
        const pillRect = contentEl.getBoundingClientRect()
        const miniRect = aboveEl.getBoundingClientRect()
        return miniRect.left >= pillRect.right + 4
      })
      .toBe(true)

    const pillRect = contentEl.getBoundingClientRect()
    const miniRect = aboveEl.getBoundingClientRect()
    const trailRect = trailingEl.getBoundingClientRect()
    expect(miniPlayerUnmounts).toBe(0)
    expect(
      page
        .getByTestId("mini-player-btn")
        .element()
        .getAttribute("data-playing"),
    ).toBe("true")
    expect(
      Math.abs(
        pillRect.top +
          pillRect.height / 2 -
          (miniRect.top + miniRect.height / 2),
      ),
    ).toBeLessThanOrEqual(4)
    expect(trailRect.left).toBeGreaterThanOrEqual(miniRect.right + 4)

    // minimizeBehavior="keep" keeps above stacked; minimizeBehavior="hide" hides trailing
    await rerender(
      <BottomAccessoryScene
        visibility="minimized"
        aboveBehavior="keep"
        trailingBehavior="hide"
      />,
    )
    await nextFrames(3)
    expect(aboveEl.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      contentEl.getBoundingClientRect().top + 1,
    )
    expect(getComputedStyle(trailingEl).display).toBe("none")

    // 2. Single-tree bottom <-> left transition repositions sibling NavbarAccessory to top of vertical rail via CSS order-first (0 unmounts)
    await rerender(
      <NavbarProvider
        edge={{ base: "bottom", md: "left" }}
        preset={{ base: "floating-pill", md: "rail" }}
        safeArea={false}
      >
        <NavbarLayout>
          <Navbar data-testid="m3-nav" aria-label="Workspace">
            <NavbarContent data-testid="m3-content">
              <NavbarBrand>Acme</NavbarBrand>
              <NavbarNav>
                <NavbarList>
                  <NavbarItem>
                    <NavbarLink href="#inbox" active>
                      <svg aria-hidden="true" viewBox="0 0 16 16" />
                      <NavbarLabel>Inbox</NavbarLabel>
                    </NavbarLink>
                  </NavbarItem>
                </NavbarList>
              </NavbarNav>
            </NavbarContent>
            <NavbarAccessory data-testid="m3-acc">
              <StatefulMiniPlayer />
            </NavbarAccessory>
          </Navbar>
          <NavbarInset>
            <main style={{ height: 900 }}>
              <h1>Adaptive M3</h1>
            </main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )
    await nextFrames(2)
    miniPlayerUnmounts = 0
    const initialM3Acc = page.getByTestId("m3-acc").element() as HTMLElement

    await page.viewport(1024, 768)
    await expect
      .element(page.getByTestId("m3-nav"))
      .toHaveAttribute("data-edge", "left")
    await nextFrames(3)

    const m3Content = page.getByTestId("m3-content").element() as HTMLElement
    expect(miniPlayerUnmounts).toBe(0)
    expect(page.getByTestId("m3-acc").element()).toBe(initialM3Acc)
    expect(getComputedStyle(initialM3Acc).order).toBe("-9999")
    expect(initialM3Acc.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      m3Content.getBoundingClientRect().top + 1,
    )

    function InnerRailScene({
      railMode,
    }: {
      readonly railMode: "collapsed" | "expanded"
    }) {
      return (
        <NavbarProvider
          edge="left"
          preset="rail"
          railMode={railMode}
          safeArea={false}
        >
          <NavbarLayout>
            <Navbar data-testid="rail-nav" aria-label="Mail rail">
              <NavbarContent data-testid="rail-content">
                <NavbarBrand data-testid="rail-brand">
                  {railMode === "expanded" ? "Mail" : "M"}
                </NavbarBrand>
                <NavbarAccessory
                  data-testid="inner-fab"
                  render={(props, state) => (
                    <div {...props}>
                      <Button
                        type="button"
                        size={state.railMode === "expanded" ? "sm" : "icon"}
                        className={
                          state.railMode === "expanded" ? "w-full" : ""
                        }
                        aria-label="Compose message"
                      >
                        +
                        {state.railMode === "expanded" ? (
                          <span>Compose</span>
                        ) : null}
                      </Button>
                    </div>
                  )}
                />
                <NavbarNav data-testid="rail-nav-slot">
                  <NavbarList>
                    <NavbarItem>
                      <NavbarLink href="#inbox" active>
                        <svg aria-hidden="true" viewBox="0 0 16 16" />
                        <NavbarLabel>Inbox</NavbarLabel>
                      </NavbarLink>
                    </NavbarItem>
                  </NavbarList>
                </NavbarNav>
              </NavbarContent>
            </Navbar>
            <NavbarInset>
              <main>
                <h1>Inbox</h1>
              </main>
            </NavbarInset>
          </NavbarLayout>
        </NavbarProvider>
      )
    }

    // 3. Inner Navigation Rail NavbarAccessory (between NavbarBrand and NavbarNav): zero double backdrop, morphs circular FAB <-> Extended FAB via state.railMode
    await rerender(<InnerRailScene railMode="collapsed" />)
    await nextFrames(3)

    const innerFab = page.getByTestId("inner-fab").element() as HTMLElement
    const railBrand = page.getByTestId("rail-brand").element() as HTMLElement
    const railNavSlot = page
      .getByTestId("rail-nav-slot")
      .element() as HTMLElement

    expect(innerFab.getAttribute("data-scope")).toBe("content")
    expect(innerFab.getAttribute("data-rail-mode")).toBe("collapsed")
    expect(innerFab.querySelector('[data-slot="navbar-backdrop"]')).toBeNull()
    expect(railBrand.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      innerFab.getBoundingClientRect().top + 1,
    )
    expect(innerFab.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      railNavSlot.getBoundingClientRect().top + 1,
    )
    const collapsedFabWidth = innerFab.getBoundingClientRect().width

    await rerender(<InnerRailScene railMode="expanded" />)
    await nextFrames(3)
    expect(innerFab.getAttribute("data-rail-mode")).toBe("expanded")
    expect(innerFab.getBoundingClientRect().width).toBeGreaterThan(
      collapsedFabWidth + 80,
    )

    // 4. Right overlay rail with above FAB accessory + Safari 26 post-transition hidden
    await rerender(
      <NavbarProvider
        edge="right"
        flow="overlay"
        chrome="pill"
        visibility="retracted"
        safeArea={false}
      >
        <Navbar data-testid="right-acc-nav" aria-label="Floating rail">
          <NavbarContent data-testid="right-acc-content">
            <NavbarBrand>R</NavbarBrand>
          </NavbarContent>
          <NavbarAccessory placement="above" data-testid="right-acc-above">
            <Button type="button" size="icon-sm" aria-label="Quick add">
              +
            </Button>
          </NavbarAccessory>
        </Navbar>
      </NavbarProvider>,
    )
    const rightAccAbove = page
      .getByTestId("right-acc-above")
      .element() as HTMLElement
    expect(rightAccAbove.hasAttribute("inert")).toBe(true)
    await expect.poll(() => rightAccAbove.hasAttribute("hidden")).toBe(true)

    await rerender(<InnerRailScene railMode="expanded" />)
    await nextFrames(2)
    const railAxe = await runAxe(document.body)
    expect(railAxe.violations).toEqual([])
  })

  it("handles bottom keyboardBehavior (none, passive zero-re-render lift + safe-area cancellation, external hide, and internal-input auto-lift)", async () => {
    await page.viewport(390, 844)
    await nextFrames(2)

    const listeners = new Map<string, Set<EventListener>>()
    const fakeVisualViewport = {
      width: window.innerWidth,
      height: window.innerHeight,
      offsetTop: 0,
      scale: 1,
      addEventListener(type: string, listener: EventListener) {
        let set = listeners.get(type)
        if (!set) {
          set = new Set()
          listeners.set(type, set)
        }
        set.add(listener)
      },
      removeEventListener(type: string, listener: EventListener) {
        listeners.get(type)?.delete(listener)
      },
    }

    const emitVisualViewportResize = (insetPx: number) => {
      fakeVisualViewport.width = window.innerWidth
      fakeVisualViewport.height = window.innerHeight - insetPx
      for (const listener of listeners.get("resize") ?? []) {
        listener(new Event("resize"))
      }
    }

    const originalVV = Object.getOwnPropertyDescriptor(window, "visualViewport")
    Object.defineProperty(window, "visualViewport", {
      configurable: true,
      get: () => fakeVisualViewport,
    })

    try {
      // 1. keyboardBehavior="none" attaches ZERO visualViewport listeners
      const { rerender, unmount } = await render(
        <Navbar
          edge="bottom"
          preset="floating-pill"
          keyboardBehavior="none"
          data-testid="kb-nav"
          aria-label="Bottom tabs"
        >
          <NavbarContent data-testid="kb-content">
            <NavbarBrand>Tabs</NavbarBrand>
          </NavbarContent>
        </Navbar>,
      )
      await nextFrames(2)
      expect(listeners.get("resize")?.size ?? 0).toBe(0)
      expect(listeners.get("scroll")?.size ?? 0).toBe(0)

      // 2. keyboardBehavior="lift": passive zero-re-render DOM writes (--navbar-keyboard-inset + data-keyboard-open), lifts content & sibling accessory, zeroes --navbar-safe-area-bottom in full & pill chromes
      let liftRenders = 0
      await rerender(
        <Profiler
          id="kb-lift-profiler"
          onRender={() => {
            liftRenders += 1
          }}
        >
          <Navbar
            edge="bottom"
            chrome="full"
            keyboardBehavior="lift"
            safeArea={true}
            data-testid="kb-nav"
            aria-label="Lift bar"
          >
            <NavbarContent data-testid="kb-content">
              <NavbarBrand>Full Lift</NavbarBrand>
            </NavbarContent>
            <NavbarAccessory placement="above" data-testid="kb-acc">
              <span>Toolbar</span>
            </NavbarAccessory>
          </Navbar>
        </Profiler>,
      )
      await nextFrames(2)
      const rendersBeforeLift = liftRenders

      const liftNav = page.getByTestId("kb-nav").element() as HTMLElement
      const liftContent = page
        .getByTestId("kb-content")
        .element() as HTMLElement
      const liftAcc = page.getByTestId("kb-acc").element() as HTMLElement

      emitVisualViewportResize(280)

      expect(liftNav.style.getPropertyValue("--navbar-keyboard-inset")).toBe(
        "280px",
      )
      expect(liftNav.hasAttribute("data-keyboard-open")).toBe(true)
      // Zeroes --navbar-safe-area-bottom while lifted (eliminating 34px iOS double padding) and disables transition lag
      expect(
        getComputedStyle(liftNav)
          .getPropertyValue("--navbar-safe-area-bottom")
          .trim(),
      ).toBe("0px")
      expect(getComputedStyle(liftContent).transitionProperty).toBe("none")
      expect(Math.round(getTransformTranslate(liftContent).y)).toBe(-280)
      expect(Math.round(getTransformTranslate(liftAcc).y)).toBe(-280)
      expect(liftRenders).toBe(rendersBeforeLift)

      emitVisualViewportResize(0)
      expect(liftNav.hasAttribute("data-keyboard-open")).toBe(false)

      // 3. keyboardBehavior="hide" (default): internal input auto-lifts while staying visible; external input hides (superseding retractionLocked!)
      await rerender(
        <div>
          <input
            data-testid="external-input"
            aria-label="Message body"
            type="text"
          />
          <NavbarProvider
            edge="bottom"
            preset="floating-pill"
            retractionLocked={true}
          >
            <Navbar data-testid="kb-nav" aria-label="Chat tabs">
              <NavbarContent data-testid="kb-content">
                <NavbarNav>
                  <NavbarList>
                    <NavbarItem>
                      <NavbarLink href="#chat" active>
                        <NavbarLabel>Chat</NavbarLabel>
                      </NavbarLink>
                    </NavbarItem>
                  </NavbarList>
                </NavbarNav>
                <NavbarActions>
                  <input
                    data-testid="internal-bar-input"
                    aria-label="Bar filter"
                    type="text"
                  />
                </NavbarActions>
              </NavbarContent>
              <NavbarAccessory placement="trailing" data-testid="kb-acc">
                <input
                  data-testid="internal-acc-input"
                  aria-label="Accessory search"
                  type="search"
                />
              </NavbarAccessory>
            </Navbar>
          </NavbarProvider>
        </div>,
      )
      await nextFrames(2)

      const hideNav = page.getByTestId("kb-nav").element() as HTMLElement
      const hideContent = page
        .getByTestId("kb-content")
        .element() as HTMLElement
      const hideAcc = page.getByTestId("kb-acc").element() as HTMLElement

      // 3a. Viewport shrink WITHOUT focused editable input does NOT hide
      emitVisualViewportResize(280)
      await nextFrames(2)
      expect(hideNav.hasAttribute("inert")).toBe(false)
      expect(hideContent.hasAttribute("hidden")).toBe(false)
      emitVisualViewportResize(0)

      // 3b. Focusing internal input inside sibling NavbarAccessory keeps bar visible AND temporarily tracks in lift mode!
      const internalAccInput = page
        .getByTestId("internal-acc-input")
        .element() as HTMLInputElement
      internalAccInput.focus()
      await nextFrames(2)
      emitVisualViewportResize(260)
      await nextFrames(2)

      expect(hideNav.hasAttribute("inert")).toBe(false)
      expect(hideContent.hasAttribute("hidden")).toBe(false)
      expect(hideNav.hasAttribute("data-keyboard-open")).toBe(true)
      expect(hideNav.style.getPropertyValue("--navbar-keyboard-inset")).toBe(
        "260px",
      )
      // Pill edgeOffset ("md" = 12px) + 260px keyboard lift = -272px, with safe-area bottom zeroed to 0px
      expect(Math.round(getTransformTranslate(hideContent).y)).toBe(-272)
      expect(
        getComputedStyle(hideNav)
          .getPropertyValue("--navbar-safe-area-bottom")
          .trim(),
      ).toBe("0px")

      // 3c. Moving focus to external editable input outside Navbar & NavbarAccessory immediately engages inert + post-transition hidden (superseding retractionLocked=true!)
      const externalInput = page
        .getByTestId("external-input")
        .element() as HTMLInputElement
      externalInput.focus()
      await expect.poll(() => hideNav.hasAttribute("inert")).toBe(true)
      expect(hideAcc.hasAttribute("inert")).toBe(true)
      await expect.poll(() => hideContent.hasAttribute("hidden")).toBe(true)
      await expect.poll(() => hideAcc.hasAttribute("hidden")).toBe(true)
      expect(getComputedStyle(hideContent).display).toBe("none")
      expect(getComputedStyle(hideAcc).display).toBe("none")

      // 3d. Closing OSK restores NavbarContent and NavbarAccessory cleanly
      emitVisualViewportResize(0)
      await expect.poll(() => !hideContent.hasAttribute("hidden")).toBe(true)
      await expect.poll(() => !hideAcc.hasAttribute("hidden")).toBe(true)
      expect(hideNav.hasAttribute("inert")).toBe(false)

      await unmount()

      // 4. React <StrictMode> mount -> cleanup -> remount preserves useVirtualKeyboard tracking
      function StrictModeKeyboardProbe() {
        const ref = useRef<HTMLDivElement | null>(null)
        const { keyboardOpen } = useVirtualKeyboard({
          targetRef: ref,
          cssVarName: "--navbar-keyboard-inset",
          subscribeKeyboardOpen: true,
        })
        return (
          <div
            ref={ref}
            data-testid="strict-vk-probe"
            data-subscribed-open={String(keyboardOpen)}
          />
        )
      }

      const { unmount: unmountStrict } = await render(
        <StrictMode>
          <StrictModeKeyboardProbe />
        </StrictMode>,
      )
      await nextFrames(2)

      const strictProbe = page
        .getByTestId("strict-vk-probe")
        .element() as HTMLElement
      expect(
        strictProbe.style.getPropertyValue("--navbar-keyboard-inset"),
      ).toBe("0px")
      expect(strictProbe.getAttribute("data-subscribed-open")).toBe("false")

      emitVisualViewportResize(280)
      await expect
        .element(page.getByTestId("strict-vk-probe"))
        .toHaveAttribute("data-subscribed-open", "true")
      expect(
        strictProbe.style.getPropertyValue("--navbar-keyboard-inset"),
      ).toBe("280px")
      expect(strictProbe.hasAttribute("data-keyboard-open")).toBe(true)

      emitVisualViewportResize(0)
      await expect
        .element(page.getByTestId("strict-vk-probe"))
        .toHaveAttribute("data-subscribed-open", "false")
      expect(
        strictProbe.style.getPropertyValue("--navbar-keyboard-inset"),
      ).toBe("0px")
      expect(strictProbe.hasAttribute("data-keyboard-open")).toBe(false)

      await unmountStrict()
    } finally {
      if (originalVV) {
        Object.defineProperty(window, "visualViewport", originalVV)
      }
    }
  })

  it("avoids provider re-renders on page focus/blur while OSK is closed, reads activeElement when OSK opens, and clears scope across hide -> lift -> hide toggles", async () => {
    await page.viewport(390, 844)
    await nextFrames(2)

    const listeners = new Map<string, Set<EventListener>>()
    const fakeVisualViewport = {
      width: window.innerWidth,
      height: window.innerHeight,
      offsetTop: 0,
      scale: 1,
      addEventListener(type: string, listener: EventListener) {
        let set = listeners.get(type)
        if (!set) {
          set = new Set()
          listeners.set(type, set)
        }
        set.add(listener)
      },
      removeEventListener(type: string, listener: EventListener) {
        listeners.get(type)?.delete(listener)
      },
    }

    const emitVisualViewportResize = (insetPx: number) => {
      fakeVisualViewport.width = window.innerWidth
      fakeVisualViewport.height = window.innerHeight - insetPx
      for (const listener of listeners.get("resize") ?? []) {
        listener(new Event("resize"))
      }
    }

    const originalVV = Object.getOwnPropertyDescriptor(window, "visualViewport")
    Object.defineProperty(window, "visualViewport", {
      configurable: true,
      get: () => fakeVisualViewport,
    })

    try {
      let providerRenders = 0
      const observedHiddenOnReenter: boolean[] = []
      let recordReenterHidden = false

      function HiddenRenderProbe() {
        const scroll = useNavbarScroll()
        if (recordReenterHidden) {
          observedHiddenOnReenter.push(scroll.hidden)
        }
        return null
      }

      function FocusIsolationHarness({
        keyboardBehavior,
      }: {
        readonly keyboardBehavior: BarKeyboardBehavior
      }) {
        return (
          <div>
            <input
              data-testid="idle-external-input"
              aria-label="Page search"
              type="text"
            />
            <button type="button" data-testid="idle-non-editable-btn">
              Neutral button
            </button>
            <Profiler
              id="kb-hide-idle-profiler"
              onRender={() => {
                providerRenders += 1
              }}
            >
              <NavbarProvider
                edge="bottom"
                preset="floating-pill"
                keyboardBehavior={keyboardBehavior}
              >
                <Navbar data-testid="idle-kb-nav" aria-label="Bottom tabs">
                  <HiddenRenderProbe />
                  <NavbarContent data-testid="idle-kb-content">
                    <NavbarBrand>Tabs</NavbarBrand>
                    <NavbarActions>
                      <input
                        data-testid="idle-internal-input"
                        aria-label="Filter tabs"
                        type="text"
                      />
                    </NavbarActions>
                  </NavbarContent>
                </Navbar>
              </NavbarProvider>
            </Profiler>
          </div>
        )
      }

      const { rerender, unmount } = await render(
        <FocusIsolationHarness keyboardBehavior="hide" />,
      )
      await nextFrames(3)

      const externalInput = page
        .getByTestId("idle-external-input")
        .element() as HTMLInputElement
      const internalInput = page
        .getByTestId("idle-internal-input")
        .element() as HTMLInputElement
      const neutralBtn = page
        .getByTestId("idle-non-editable-btn")
        .element() as HTMLButtonElement
      const kbNav = page.getByTestId("idle-kb-nav").element() as HTMLElement
      const kbContent = page
        .getByTestId("idle-kb-content")
        .element() as HTMLElement

      // 1. OSK closed: focusing & blurring external inputs triggers ZERO provider re-renders
      const rendersBeforeIdleFocus = providerRenders
      externalInput.focus()
      await nextFrames(2)
      externalInput.blur()
      await nextFrames(2)
      externalInput.focus()
      await nextFrames(2)
      expect(providerRenders).toBe(rendersBeforeIdleFocus)
      expect(kbNav.hasAttribute("inert")).toBe(false)

      // 2. Opening OSK while external input is already focused immediately reads document.activeElement and hides
      emitVisualViewportResize(280)
      await expect.poll(() => kbNav.hasAttribute("inert")).toBe(true)
      await expect.poll(() => kbContent.hasAttribute("hidden")).toBe(true)

      // 3. Toggle "hide" -> "lift", blur to non-editable button, then toggle back to "hide" with OSK still open:
      // must NEVER leak stale "external" focus scope for even 1 frame
      await rerender(<FocusIsolationHarness keyboardBehavior="lift" />)
      await nextFrames(2)
      expect(kbNav.hasAttribute("inert")).toBe(false)

      neutralBtn.focus()
      await nextFrames(2)

      recordReenterHidden = true
      await rerender(<FocusIsolationHarness keyboardBehavior="hide" />)
      await nextFrames(2)
      recordReenterHidden = false

      expect(observedHiddenOnReenter.length).toBeGreaterThan(0)
      expect(observedHiddenOnReenter).not.toContain(true)
      expect(kbNav.hasAttribute("inert")).toBe(false)
      expect(kbContent.hasAttribute("hidden")).toBe(false)

      // Internal input focus while OSK open still auto-lifts cleanly
      internalInput.focus()
      await nextFrames(2)
      expect(kbNav.hasAttribute("inert")).toBe(false)
      expect(kbNav.hasAttribute("data-keyboard-open")).toBe(true)
      expect(kbNav.style.getPropertyValue("--navbar-keyboard-inset")).toBe(
        "280px",
      )

      emitVisualViewportResize(0)
      await unmount()
    } finally {
      if (originalVV) {
        Object.defineProperty(window, "visualViewport", originalVV)
      }
    }
  })
})
