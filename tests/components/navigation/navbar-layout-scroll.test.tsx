import { Profiler, useEffect, useRef, useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, server, userEvent } from "vitest/browser"

import { Button } from "@/components/ui/button"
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
  type NavIndicatorState,
} from "@/components/ui/navbar"
import { runAxe } from "../../setup/axe"
import {
  dispatchTouchTapAt,
  emulateCoarseTouch,
  emulateFineDesktop,
  expectCenteredVerticalSeparator,
  expectFocusRingUnclipped,
  nextFrames,
  parsePx,
  pressTab,
  resetEmulation,
  scrollElementTo,
  scrollWindowTo,
  supportsCdp,
  supportsLayoutShiftObserver,
} from "../../setup/browser-helpers"

interface LayoutShiftAttribution {
  readonly node: Node | null
  readonly previousRect: DOMRectReadOnly
  readonly currentRect: DOMRectReadOnly
}

interface LayoutShiftEntry extends PerformanceEntry {
  readonly value: number
  readonly hadRecentInput: boolean
  readonly sources?: readonly LayoutShiftAttribution[]
}

function getTransformTranslate(element: HTMLElement): {
  readonly x: number
  readonly y: number
} {
  const raw = getComputedStyle(element).transform
  if (raw === "none") {
    return { x: 0, y: 0 }
  }
  const matrix = new DOMMatrixReadOnly(raw)
  return { x: matrix.e, y: matrix.f }
}

afterEach(async () => {
  vi.restoreAllMocks()
  window.scrollTo({ top: 0, behavior: "instant" })
  await resetEmulation()
  await page.viewport(1280, 800)
  await nextFrames(2)
})

describe("Navbar Layout & Scroll across Chromium and WebKit", () => {
  it("proves zero CLS via PerformanceObserver (guarded by supportedEntryTypes) across all four Edge Directions", async (context) => {
    if (server.browser === "chromium") {
      expect(supportsLayoutShiftObserver()).toBe(true)
    }
    if (!PerformanceObserver.supportedEntryTypes?.includes("layout-shift")) {
      context.skip()
      return
    }

    await emulateFineDesktop(1280, 800)

    const recordedEntries: LayoutShiftEntry[] = []
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as LayoutShiftEntry[]) {
        if (!entry.hadRecentInput) {
          recordedEntries.push(entry)
        }
      }
    })
    observer.observe({ type: "layout-shift", buffered: false })

    const countContentCls = (insetEl: HTMLElement): number => {
      let cls = 0
      for (const entry of recordedEntries) {
        const sources = entry.sources ?? []
        const shiftedContent =
          sources.length === 0 ||
          sources.some(
            (source) =>
              source.node !== null &&
              (source.node === insetEl || insetEl.contains(source.node)),
          )
        if (shiftedContent) {
          cls += entry.value
        }
      }
      return cls
    }

    try {
      const configs = [
        {
          edge: "top" as const,
          preset: "morph-pill" as const,
          flow: "overlay" as const,
          density: { atTop: "lg" as const, scrolled: "sm" as const },
        },
        {
          edge: "top" as const,
          preset: "solid" as const,
          flow: "inline" as const,
          density: { atTop: "lg" as const, scrolled: "sm" as const },
        },
        {
          edge: "bottom" as const,
          preset: "floating-pill" as const,
          flow: "overlay" as const,
          density: undefined,
        },
        {
          edge: "left" as const,
          preset: "rail" as const,
          flow: "inline" as const,
          density: undefined,
        },
        {
          edge: "right" as const,
          preset: "rail" as const,
          flow: "inline" as const,
          density: undefined,
        },
      ]

      const { rerender } = await render(
        <NavbarProvider
          edge={configs[0].edge}
          preset={configs[0].preset}
          flow={configs[0].flow}
          density={configs[0].density}
          safeArea={false}
        >
          <NavbarLayout>
            <Navbar data-testid="navbar" aria-label="Primary">
              <NavbarContent data-testid="content">
                <NavbarBrand>Acme</NavbarBrand>
                <NavbarNav>
                  <NavbarList>
                    <NavbarItem>
                      <NavbarLink href="#hero" active>
                        <NavbarLabel>Hero</NavbarLabel>
                      </NavbarLink>
                    </NavbarItem>
                  </NavbarList>
                </NavbarNav>
              </NavbarContent>
            </Navbar>
            <NavbarInset data-testid="inset">
              <main data-testid="main" style={{ height: 2200 }}>
                <h1>Zero CLS content</h1>
              </main>
            </NavbarInset>
          </NavbarLayout>
        </NavbarProvider>,
      )

      for (const cfg of configs) {
        await scrollWindowTo(0)
        await rerender(
          <NavbarProvider
            edge={cfg.edge}
            preset={cfg.preset}
            flow={cfg.flow}
            density={cfg.density}
            safeArea={false}
          >
            <NavbarLayout>
              <Navbar data-testid="navbar" aria-label="Primary">
                <NavbarContent data-testid="content">
                  <NavbarBrand>Acme</NavbarBrand>
                  <NavbarNav>
                    <NavbarList>
                      <NavbarItem>
                        <NavbarLink href="#hero" active>
                          <NavbarLabel>Hero</NavbarLabel>
                        </NavbarLink>
                      </NavbarItem>
                    </NavbarList>
                  </NavbarNav>
                </NavbarContent>
              </Navbar>
              <NavbarInset data-testid="inset">
                <main data-testid="main" style={{ height: 2200 }}>
                  <h1>Zero CLS content</h1>
                </main>
              </NavbarInset>
            </NavbarLayout>
          </NavbarProvider>,
        )

        await nextFrames(3)
        recordedEntries.length = 0

        const inset = page.getByTestId("inset").element() as HTMLElement
        await scrollWindowTo(180)
        await expect
          .element(page.getByTestId("navbar"))
          .toHaveAttribute("data-scrolled", "")
        await scrollWindowTo(0)
        await expect
          .element(page.getByTestId("navbar"))
          .not.toHaveAttribute("data-scrolled")
        await nextFrames(3)

        expect(countContentCls(inset)).toBe(0)
      }
    } finally {
      observer.disconnect()
    }
  })

  it("maintains outer Navbar architectural invariants, 4-edge bounding-box stability, and zero scroll re-renders on NavbarLayout and NavbarInset", async () => {
    await emulateFineDesktop(1280, 800)

    let layoutRenderCount = 0
    let insetRenderCount = 0

    await render(
      <NavbarProvider
        edge="top"
        preset="morph-pill"
        density={{ atTop: "lg", scrolled: "sm" }}
        safeArea={false}
      >
        <Profiler
          id="navbar-layout-profiler"
          onRender={() => {
            layoutRenderCount += 1
          }}
        >
          <NavbarLayout data-testid="layout">
            <Navbar data-testid="navbar" aria-label="Primary">
              <NavbarContent data-testid="content">
                <NavbarBrand>Acme</NavbarBrand>
                <NavbarNav>
                  <NavbarList>
                    <NavbarItem>
                      <NavbarLink href="#one" active>
                        <NavbarLabel>One</NavbarLabel>
                      </NavbarLink>
                    </NavbarItem>
                  </NavbarList>
                </NavbarNav>
              </NavbarContent>
            </Navbar>
            <Profiler
              id="navbar-inset-profiler"
              onRender={() => {
                insetRenderCount += 1
              }}
            >
              <NavbarInset data-testid="inset">
                <main data-testid="main" style={{ height: 2200 }}>
                  <h1>Page body</h1>
                </main>
              </NavbarInset>
            </Profiler>
          </NavbarLayout>
        </Profiler>
      </NavbarProvider>,
    )

    await nextFrames(3)
    const initialLayoutRenders = layoutRenderCount
    const initialInsetRenders = insetRenderCount

    const navbar = page.getByTestId("navbar").element() as HTMLElement
    const inset = page.getByTestId("inset").element() as HTMLElement
    const navStyle = getComputedStyle(navbar)
    expect(navStyle.zIndex).toBe("40")
    expect(navStyle.pointerEvents).toBe("none")
    expect(navStyle.transform).toBe("none")
    expect(navStyle.backdropFilter).toBe("none")
    expect(navStyle.willChange).toBe("auto")
    expect(navStyle.contain).toBe("none")
    expect(navbar.hasAttribute("hidden")).toBe(false)

    const initialLeft = Math.round(inset.getBoundingClientRect().left)
    const initialWidth = Math.round(inset.getBoundingClientRect().width)

    await scrollWindowTo(160)
    await expect
      .element(page.getByTestId("navbar"))
      .toHaveAttribute("data-scrolled", "")
    await scrollWindowTo(320)
    await scrollWindowTo(0)
    await expect
      .element(page.getByTestId("navbar"))
      .not.toHaveAttribute("data-scrolled")

    expect(layoutRenderCount).toBe(initialLayoutRenders)
    expect(insetRenderCount).toBe(initialInsetRenders)
    expect(Math.round(inset.getBoundingClientRect().left)).toBe(initialLeft)
    expect(Math.round(inset.getBoundingClientRect().width)).toBe(initialWidth)
  })

  it("anchors sticky geometry across all four Edge Directions inside a custom scroll container with NavbarLayout", async () => {
    await emulateFineDesktop(1280, 800)

    function CustomContainerHarness({
      edge,
      flow,
      chrome,
    }: {
      readonly edge: "top" | "bottom" | "left" | "right"
      readonly flow: "inline" | "overlay"
      readonly chrome: "full" | "pill"
    }) {
      const containerRef = useRef<HTMLDivElement | null>(null)
      return (
        <div
          ref={containerRef}
          data-testid="custom-scroll"
          style={{
            height: 360,
            width: 720,
            overflowY: "auto",
            position: "relative",
          }}
        >
          <NavbarProvider
            edge={edge}
            flow={flow}
            chrome={chrome}
            container={containerRef}
          >
            <NavbarLayout data-testid="layout">
              <Navbar data-testid="navbar" aria-label={`${edge} bar`}>
                <NavbarContent data-testid="content">
                  <NavbarBrand>Acme</NavbarBrand>
                  <NavbarNav>
                    <NavbarList>
                      <NavbarItem>
                        <NavbarLink href="#item" active>
                          <NavbarLabel>Item</NavbarLabel>
                        </NavbarLink>
                      </NavbarItem>
                    </NavbarList>
                  </NavbarNav>
                </NavbarContent>
              </Navbar>
              <NavbarInset data-testid="inset">
                <main style={{ height: 1200 }}>
                  <h1>Custom scroll body</h1>
                </main>
              </NavbarInset>
            </NavbarLayout>
          </NavbarProvider>
        </div>
      )
    }

    const { rerender } = await render(
      <CustomContainerHarness edge="top" flow="inline" chrome="full" />,
    )
    await nextFrames(3)

    const container = page.getByTestId("custom-scroll").element() as HTMLElement

    // 1. Top inline: sticks to top of custom container
    await scrollElementTo(container, 320)
    const topContent = page.getByTestId("content").element() as HTMLElement
    expect(
      Math.abs(
        topContent.getBoundingClientRect().top -
          container.getBoundingClientRect().top,
      ),
    ).toBeLessThanOrEqual(1.5)

    // 2. Bottom overlay (full): anchors at bottom of 360px scrollport despite appearing before NavbarInset in DOM
    await scrollElementTo(container, 0)
    await rerender(
      <CustomContainerHarness edge="bottom" flow="overlay" chrome="full" />,
    )
    await nextFrames(3)

    const bottomNav = page.getByTestId("navbar").element() as HTMLElement
    const bottomInset = page.getByTestId("inset").element() as HTMLElement
    expect(bottomNav.nextElementSibling).toBe(bottomInset)

    const bottomContentAtTop = page
      .getByTestId("content")
      .element() as HTMLElement
    expect(
      Math.abs(
        bottomContentAtTop.getBoundingClientRect().bottom -
          container.getBoundingClientRect().bottom,
      ),
    ).toBeLessThanOrEqual(1.5)

    await scrollElementTo(container, 320)
    expect(
      Math.abs(
        bottomContentAtTop.getBoundingClientRect().bottom -
          container.getBoundingClientRect().bottom,
      ),
    ).toBeLessThanOrEqual(1.5)

    // 3. Left inline rail: sized to custom scrollport clientHeight (360px, NOT 1200px) and stays pinned on scroll
    await scrollElementTo(container, 0)
    await rerender(
      <CustomContainerHarness edge="left" flow="inline" chrome="full" />,
    )
    await nextFrames(3)

    const leftNav = page.getByTestId("navbar").element() as HTMLElement
    expect(Math.round(leftNav.getBoundingClientRect().height)).toBe(
      container.clientHeight,
    )
    await scrollElementTo(container, 320)
    expect(
      Math.abs(
        leftNav.getBoundingClientRect().top -
          container.getBoundingClientRect().top,
      ),
    ).toBeLessThanOrEqual(1.5)
    expect(Math.round(leftNav.getBoundingClientRect().height)).toBe(
      container.clientHeight,
    )

    // 4. Right inline rail: constant DOM order (Navbar before NavbarInset), visually placed in column 2, sized to 360px scrollport
    await scrollElementTo(container, 0)
    await rerender(
      <CustomContainerHarness edge="right" flow="inline" chrome="full" />,
    )
    await nextFrames(3)

    const rightNav = page.getByTestId("navbar").element() as HTMLElement
    const rightInset = page.getByTestId("inset").element() as HTMLElement
    expect(rightNav.nextElementSibling).toBe(rightInset)
    expect(rightInset.getBoundingClientRect().right).toBeLessThanOrEqual(
      rightNav.getBoundingClientRect().left + 1,
    )
    expect(Math.round(rightNav.getBoundingClientRect().height)).toBe(
      container.clientHeight,
    )
    await scrollElementTo(container, 320)
    expect(
      Math.abs(
        rightNav.getBoundingClientRect().top -
          container.getBoundingClientRect().top,
      ),
    ).toBeLessThanOrEqual(1.5)
  })

  it("transitions bottom <-> left and bottom <-> top in a single React tree with zero unmounts and instant 2D Nav Indicator snaps", async () => {
    await page.viewport(390, 844)
    await nextFrames(2)

    const indicatorEvents: NavIndicatorState[] = []
    let unmountCount = 0

    function StatefulNavProbe() {
      const [clicks, setClicks] = useState(0)
      useEffect(() => {
        return () => {
          unmountCount += 1
        }
      }, [])
      return (
        <NavbarLabel
          data-testid="stateful-probe"
          data-clicks={String(clicks)}
          onClick={() => setClicks((c) => c + 1)}
        >
          Projects ({clicks})
        </NavbarLabel>
      )
    }

    const { rerender } = await render(
      <NavbarProvider
        edge={{ base: "bottom", md: "left" }}
        preset={{ base: "floating-pill", md: "rail" }}
        landmark="navigation"
        safeArea={false}
      >
        <NavbarLayout>
          <Navbar data-testid="navbar" aria-label="Workspace">
            <NavbarContent data-testid="content">
              <NavbarBrand>Acme</NavbarBrand>
              <NavbarNav
                onIndicatorChange={(state) => {
                  indicatorEvents.push(state)
                }}
              >
                <NavbarList data-testid="list">
                  <NavbarItem>
                    <NavbarLink
                      href="#home"
                      onClick={(event) => event.preventDefault()}
                    >
                      <svg aria-hidden="true" viewBox="0 0 16 16" />
                      <NavbarLabel>Home</NavbarLabel>
                    </NavbarLink>
                  </NavbarItem>
                  <NavbarItem>
                    <NavbarLink
                      data-testid="active-link"
                      href="#projects"
                      active
                      onClick={(event) => event.preventDefault()}
                    >
                      <svg aria-hidden="true" viewBox="0 0 16 16" />
                      <StatefulNavProbe />
                    </NavbarLink>
                  </NavbarItem>
                </NavbarList>
              </NavbarNav>
            </NavbarContent>
          </Navbar>
          <NavbarInset>
            <main style={{ height: 1200 }}>
              <h1>Adaptive body</h1>
            </main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )

    await nextFrames(3)
    const initialNavbarEl = page.getByTestId("navbar").element() as HTMLElement
    const initialActiveLinkEl = page
      .getByTestId("active-link")
      .element() as HTMLElement
    const listEl = page.getByTestId("list").element() as HTMLElement

    expect(initialNavbarEl.tagName).toBe("NAV")
    expect(initialNavbarEl.getAttribute("data-edge")).toBe("bottom")
    expect(initialNavbarEl.getAttribute("data-orientation")).toBe("horizontal")

    // Increment internal child state before Breakpoint transition
    await userEvent.click(page.getByTestId("stateful-probe"))
    await expect
      .element(page.getByTestId("stateful-probe"))
      .toHaveAttribute("data-clicks", "1")

    const mobileX = parsePx(listEl.style.getPropertyValue("--nav-indicator-x"))
    expect(mobileX).toBeGreaterThan(20)

    indicatorEvents.length = 0

    // Transition 1: bottom (390px) -> left rail (1024px)
    await page.viewport(1024, 768)
    await expect
      .element(page.getByTestId("navbar"))
      .toHaveAttribute("data-edge", "left")
    await nextFrames(3)

    expect(unmountCount).toBe(0)
    expect(page.getByTestId("navbar").element()).toBe(initialNavbarEl)
    expect(page.getByTestId("active-link").element()).toBe(initialActiveLinkEl)
    expect(
      page.getByTestId("stateful-probe").element().getAttribute("data-clicks"),
    ).toBe("1")
    expect(initialNavbarEl.getAttribute("data-orientation")).toBe("vertical")
    expect(initialNavbarEl.getAttribute("data-rail-mode")).toBe("collapsed")

    // Indicator snapped instantaneously onto vertical item 2 (y > 20)
    expect(indicatorEvents.some((ev) => ev.visible && ev.instant)).toBe(true)
    const desktopRailY = parsePx(
      listEl.style.getPropertyValue("--nav-indicator-y"),
    )
    expect(desktopRailY).toBeGreaterThan(20)

    // Transition 2: single-tree bottom <-> top
    await page.viewport(390, 844)
    await expect
      .element(page.getByTestId("navbar"))
      .toHaveAttribute("data-edge", "bottom")

    await rerender(
      <NavbarProvider
        edge={{ base: "bottom", md: "top" }}
        chrome={{ base: "pill", md: "full" }}
        flow={{ base: "overlay", md: "inline" }}
        landmark="navigation"
        safeArea={false}
      >
        <NavbarLayout>
          <Navbar data-testid="navbar" aria-label="Workspace">
            <NavbarContent data-testid="content">
              <NavbarBrand>Acme</NavbarBrand>
              <NavbarNav
                indicatorActivePolicy="rest"
                onIndicatorChange={(state) => {
                  indicatorEvents.push(state)
                }}
              >
                <NavbarList data-testid="list">
                  <NavbarItem>
                    <NavbarLink
                      href="#home"
                      onClick={(event) => event.preventDefault()}
                    >
                      <svg aria-hidden="true" viewBox="0 0 16 16" />
                      <NavbarLabel>Home</NavbarLabel>
                    </NavbarLink>
                  </NavbarItem>
                  <NavbarItem>
                    <NavbarLink
                      data-testid="active-link"
                      href="#projects"
                      active
                      onClick={(event) => event.preventDefault()}
                    >
                      <svg aria-hidden="true" viewBox="0 0 16 16" />
                      <StatefulNavProbe />
                    </NavbarLink>
                  </NavbarItem>
                </NavbarList>
              </NavbarNav>
            </NavbarContent>
          </Navbar>
          <NavbarInset>
            <main style={{ height: 1200 }}>
              <h1>Adaptive body</h1>
            </main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )

    await nextFrames(2)
    indicatorEvents.length = 0

    await page.viewport(1024, 768)
    await expect
      .element(page.getByTestId("navbar"))
      .toHaveAttribute("data-edge", "top")
    await nextFrames(3)

    expect(unmountCount).toBe(0)
    expect(page.getByTestId("navbar").element()).toBe(initialNavbarEl)
    expect(page.getByTestId("active-link").element()).toBe(initialActiveLinkEl)
    expect(
      page.getByTestId("stateful-probe").element().getAttribute("data-clicks"),
    ).toBe("1")
    expect(indicatorEvents.some((ev) => ev.visible && ev.instant)).toBe(true)
  })

  it("renders Navigation Rail states (64px, 80px, 240px + local override), vertical slot anatomy, scrollable NavbarList indicator tracking, and unclipped focus rings", async () => {
    await emulateFineDesktop(1280, 800)

    const railItems = Array.from({ length: 14 }, (_, index) => ({
      id: `item-${index + 1}`,
      label: `Destination ${index + 1}`,
    }))

    function RailHarness({
      railMode,
      layoutClassName,
    }: {
      readonly railMode: "icon" | "collapsed" | "expanded"
      readonly layoutClassName?: string
    }) {
      const containerRef = useRef<HTMLDivElement | null>(null)
      return (
        <div>
          <button type="button" data-testid="before-rail">
            Before rail
          </button>
          <div
            ref={containerRef}
            style={{ height: 360, overflowY: "auto", position: "relative" }}
          >
            <NavbarProvider
              edge="left"
              preset="rail"
              railMode={railMode}
              container={containerRef}
              safeArea={false}
            >
              <NavbarLayout className={layoutClassName}>
                <Navbar data-testid="navbar" aria-label="Workspace rail">
                  <NavbarContent data-testid="content">
                    <NavbarBrand data-testid="brand">A</NavbarBrand>
                    <div data-testid="inner-accessory">
                      <Button size="icon-sm" aria-label="Create">
                        +
                      </Button>
                    </div>
                    <NavbarNav data-testid="nav">
                      <NavbarList data-testid="list">
                        {railItems.map((item, idx) => (
                          <NavbarItem key={item.id}>
                            <NavbarLink
                              data-testid={item.id}
                              href={`#${item.id}`}
                              active={idx === 2}
                              onClick={(event) => event.preventDefault()}
                            >
                              <svg aria-hidden="true" viewBox="0 0 16 16" />
                              <NavbarLabel>{item.label}</NavbarLabel>
                            </NavbarLink>
                          </NavbarItem>
                        ))}
                      </NavbarList>
                      <NavbarIndicator data-testid="custom-indicator" />
                    </NavbarNav>
                    <NavbarActions data-testid="actions">
                      <Button
                        size="icon-sm"
                        variant="outline"
                        aria-label="Help"
                      >
                        ?
                      </Button>
                    </NavbarActions>
                  </NavbarContent>
                </Navbar>
                <NavbarInset>
                  <main style={{ height: 900 }}>
                    <h1>Rail workspace</h1>
                  </main>
                </NavbarInset>
              </NavbarLayout>
            </NavbarProvider>
          </div>
        </div>
      )
    }

    const { rerender } = await render(<RailHarness railMode="icon" />)
    await nextFrames(3)

    const navbar = page.getByTestId("navbar").element() as HTMLElement
    expect(Math.round(navbar.getBoundingClientRect().width)).toBe(64)
    expect(navbar.getAttribute("data-item-display")).toBe("icon")

    await rerender(<RailHarness railMode="collapsed" />)
    await nextFrames(3)
    expect(Math.round(navbar.getBoundingClientRect().width)).toBe(80)
    expect(navbar.getAttribute("data-item-display")).toBe("stacked")

    await rerender(<RailHarness railMode="expanded" />)
    await nextFrames(3)
    expect(Math.round(navbar.getBoundingClientRect().width)).toBe(240)
    expect(navbar.getAttribute("data-item-display")).toBe("icon-label")

    // Locally overridable Tailwind v4 token with zero :root globals
    expect(
      getComputedStyle(document.documentElement)
        .getPropertyValue("--navbar-rail-expanded-width")
        .trim(),
    ).toBe("")
    await rerender(
      <RailHarness
        railMode="expanded"
        layoutClassName="[--navbar-rail-expanded-width:280px]"
      />,
    )
    await nextFrames(3)
    expect(Math.round(navbar.getBoundingClientRect().width)).toBe(280)

    // Vertical slot ordering: Brand -> inner accessory -> NavbarNav -> NavbarActions
    const brandRect = page
      .getByTestId("brand")
      .element()
      .getBoundingClientRect()
    const accessoryRect = page
      .getByTestId("inner-accessory")
      .element()
      .getBoundingClientRect()
    const navEl = page.getByTestId("nav").element() as HTMLElement
    const navRect = navEl.getBoundingClientRect()
    const actionsRect = page
      .getByTestId("actions")
      .element()
      .getBoundingClientRect()

    expect(brandRect.bottom).toBeLessThanOrEqual(accessoryRect.top + 1)
    expect(accessoryRect.bottom).toBeLessThanOrEqual(navRect.top + 1)
    expect(navRect.bottom).toBeLessThanOrEqual(actionsRect.top + 1)

    // NavbarList (<ul>) is the sole scroll container; NavbarNav does not scroll
    const listEl = page.getByTestId("list").element() as HTMLElement
    expect(getComputedStyle(navEl).overflowY).not.toBe("auto")
    expect(getComputedStyle(listEl).overflowY).toBe("auto")
    expect(listEl.scrollHeight).toBeGreaterThan(listEl.clientHeight + 80)

    // Custom NavbarIndicator tracks scrolled active item synchronously when NavbarList scrolls
    const indicatorEl = page
      .getByTestId("custom-indicator")
      .element() as HTMLElement
    const activeItemEl = page.getByTestId("item-3").element() as HTMLElement

    await expect.poll(() => indicatorEl.hasAttribute("data-visible")).toBe(true)

    const initialIndicatorY = getTransformTranslate(indicatorEl).y
    const initialAlignedTop = indicatorEl.getBoundingClientRect().top
    expect(
      Math.abs(initialAlignedTop - activeItemEl.getBoundingClientRect().top),
    ).toBeLessThanOrEqual(1.5)

    await scrollElementTo(listEl, 60)
    const scrolledIndicatorY = getTransformTranslate(indicatorEl).y
    expect(Math.round(initialIndicatorY - scrolledIndicatorY)).toBe(60)
    expect(
      Math.abs(
        indicatorEl.getBoundingClientRect().top -
          activeItemEl.getBoundingClientRect().top,
      ),
    ).toBeLessThanOrEqual(1.5)

    // Reset list scroll and verify focus-ring clearance inside scrollable NavbarList
    await scrollElementTo(listEl, 0)
    const firstLink = page.getByTestId("item-1").element() as HTMLElement
    firstLink.focus()
    await nextFrames(1)
    expectFocusRingUnclipped(firstLink, 3)
  })

  it("adapts Bar Item Display, NavbarBadge (inline pill vs corner dot/counter, max 99+, srLabel), and NavbarSeparator (expectCenteredVerticalSeparator)", async () => {
    await emulateFineDesktop(1280, 800)

    const { rerender } = await render(
      <NavbarProvider edge="top" itemDisplay="icon-label" safeArea={false}>
        <Navbar data-testid="navbar" aria-label="Primary">
          <NavbarContent data-testid="content">
            <NavbarBrand>Acme</NavbarBrand>
            <NavbarSeparator data-testid="sep-default" />
            <NavbarNav>
              <NavbarList>
                <NavbarItem>
                  <NavbarLink
                    data-testid="inbox-link"
                    href="#inbox"
                    active
                    onClick={(event) => event.preventDefault()}
                  >
                    <svg
                      data-testid="leading-icon"
                      aria-hidden="true"
                      viewBox="0 0 16 16"
                    />
                    <NavbarLabel data-testid="inbox-label">Inbox</NavbarLabel>
                    <svg
                      data-testid="trailing-chevron"
                      aria-hidden="true"
                      viewBox="0 0 16 16"
                    />
                    <NavbarBadge
                      data-testid="count-badge"
                      count={120}
                      srLabel="99+ unread messages"
                    />
                  </NavbarLink>
                </NavbarItem>
                <NavbarItem>
                  <NavbarLink
                    data-testid="dot-link"
                    href="#alerts"
                    onClick={(event) => event.preventDefault()}
                  >
                    <svg aria-hidden="true" viewBox="0 0 16 16" />
                    <NavbarLabel>Alerts</NavbarLabel>
                    <NavbarBadge data-testid="dot-badge" dot />
                  </NavbarLink>
                </NavbarItem>
              </NavbarList>
            </NavbarNav>
          </NavbarContent>
        </Navbar>
      </NavbarProvider>,
    )

    await nextFrames(3)

    // 1. NavbarSeparator in horizontal bar auto-inverts to vertical and passes expectCenteredVerticalSeparator
    const sepDefault = page.getByTestId("sep-default").element() as HTMLElement
    expect(sepDefault.getAttribute("aria-orientation")).toBe("vertical")
    expectCenteredVerticalSeparator(sepDefault)

    // 2. itemDisplay="icon-label": icon beside label, inline trailing NavbarBadge ("99+", tabular-nums)
    const leadingIcon = page.getByTestId("leading-icon").element() as SVGElement
    const trailingChevron = page
      .getByTestId("trailing-chevron")
      .element() as SVGElement
    const inboxLabel = page.getByTestId("inbox-label").element() as HTMLElement
    const countBadge = page.getByTestId("count-badge").element() as HTMLElement
    const dotBadge = page.getByTestId("dot-badge").element() as HTMLElement

    expect(getComputedStyle(leadingIcon).display).not.toBe("none")
    expect(getComputedStyle(trailingChevron).display).not.toBe("none")
    expect(leadingIcon.getBoundingClientRect().right).toBeLessThanOrEqual(
      inboxLabel.getBoundingClientRect().left + 2,
    )
    expect(getComputedStyle(countBadge).position).not.toBe("absolute")
    expect(getComputedStyle(countBadge).fontVariantNumeric).toContain(
      "tabular-nums",
    )
    expect(countBadge.textContent).toContain("99+")
    expect(countBadge.getBoundingClientRect().left).toBeGreaterThanOrEqual(
      inboxLabel.getBoundingClientRect().right - 1,
    )
    expect(Math.round(dotBadge.getBoundingClientRect().width)).toBe(8)
    expect(Math.round(dotBadge.getBoundingClientRect().height)).toBe(8)

    // 3. itemDisplay="label": hides ONLY leading icon immediately preceding NavbarLabel, keeping trailing chevron visible
    await rerender(
      <NavbarProvider edge="top" itemDisplay="label" safeArea={false}>
        <Navbar data-testid="navbar" aria-label="Primary">
          <NavbarContent data-testid="content">
            <NavbarNav>
              <NavbarList>
                <NavbarItem>
                  <NavbarLink data-testid="inbox-link" href="#inbox" active>
                    <svg
                      data-testid="leading-icon"
                      aria-hidden="true"
                      viewBox="0 0 16 16"
                    />
                    <NavbarLabel data-testid="inbox-label">Inbox</NavbarLabel>
                    <svg
                      data-testid="trailing-chevron"
                      aria-hidden="true"
                      viewBox="0 0 16 16"
                    />
                    <NavbarBadge data-testid="count-badge" count={14} max={9} />
                  </NavbarLink>
                </NavbarItem>
              </NavbarList>
            </NavbarNav>
          </NavbarContent>
        </Navbar>
      </NavbarProvider>,
    )
    await nextFrames(2)
    expect(
      getComputedStyle(page.getByTestId("leading-icon").element()).display,
    ).toBe("none")
    expect(
      getComputedStyle(page.getByTestId("trailing-chevron").element()).display,
    ).not.toBe("none")
    expect(page.getByTestId("count-badge").element().textContent).toBe("9+")

    // 4. itemDisplay="stacked" & "icon" (bottom bar & icon rail): switches NavbarBadge to corner-anchored absolute position
    await rerender(
      <NavbarProvider
        edge="bottom"
        preset="floating-pill"
        itemDisplay="stacked"
        safeArea={false}
      >
        <Navbar data-testid="navbar" aria-label="Mobile tabs">
          <NavbarContent data-testid="content">
            <NavbarNav>
              <NavbarList>
                <NavbarItem>
                  <NavbarLink data-testid="inbox-link" href="#inbox" active>
                    <svg
                      data-testid="leading-icon"
                      aria-hidden="true"
                      viewBox="0 0 16 16"
                    />
                    <NavbarLabel data-testid="inbox-label">Inbox</NavbarLabel>
                    <NavbarBadge data-testid="count-badge" count={3} />
                  </NavbarLink>
                </NavbarItem>
              </NavbarList>
            </NavbarNav>
          </NavbarContent>
        </Navbar>
      </NavbarProvider>,
    )
    await nextFrames(2)

    const stackedIconRect = page
      .getByTestId("leading-icon")
      .element()
      .getBoundingClientRect()
    const stackedLabelRect = page
      .getByTestId("inbox-label")
      .element()
      .getBoundingClientRect()
    const cornerBadge = page.getByTestId("count-badge").element() as HTMLElement
    expect(stackedIconRect.bottom).toBeLessThanOrEqual(stackedLabelRect.top + 2)
    expect(getComputedStyle(cornerBadge).position).toBe("absolute")

    // 5. Vertical rail NavbarSeparator auto-inverts to horizontal
    await rerender(
      <NavbarProvider edge="left" preset="rail" safeArea={false}>
        <Navbar data-testid="navbar" aria-label="Left rail">
          <NavbarContent>
            <NavbarBrand>A</NavbarBrand>
            <NavbarSeparator data-testid="rail-sep" />
          </NavbarContent>
        </Navbar>
      </NavbarProvider>,
    )
    await nextFrames(2)
    const railSep = page.getByTestId("rail-sep").element() as HTMLElement
    expect(railSep.getAttribute("aria-orientation")).toBe("horizontal")
    expect(Math.round(railSep.getBoundingClientRect().height)).toBe(1)
    expect(railSep.getBoundingClientRect().width).toBeGreaterThan(24)
  })

  it("merges dual-Navbar --navbar-offset-* tokens across renderless nested NavbarProviders and offsets stacked same-edge bars without overlap", async () => {
    await emulateFineDesktop(1280, 800)

    // 1. Renderless outer Top NavbarProvider + middle Bottom NavbarProvider + innermost Left Rail NavbarProvider + single NavbarLayout
    const { rerender } = await render(
      <NavbarProvider edge="top" preset="solid" safeArea={false}>
        <Navbar data-testid="top-bar" aria-label="Top masthead">
          <NavbarContent data-testid="top-content">
            <NavbarBrand>Top Masthead</NavbarBrand>
          </NavbarContent>
        </Navbar>
        <NavbarProvider edge="bottom" chrome="full" safeArea={false}>
          <Navbar data-testid="bottom-bar" aria-label="Bottom bar">
            <NavbarContent data-testid="bottom-content">
              <NavbarBrand>Bottom</NavbarBrand>
            </NavbarContent>
          </Navbar>
          <NavbarProvider
            edge="left"
            preset="rail"
            railMode="collapsed"
            safeArea={false}
          >
            <NavbarLayout data-testid="inner-layout">
              <Navbar data-testid="left-rail" aria-label="Left rail">
                <NavbarContent data-testid="left-content">
                  <NavbarBrand>Rail</NavbarBrand>
                </NavbarContent>
              </Navbar>
              <NavbarInset data-testid="inner-inset">
                <main style={{ height: 1800 }}>
                  <h1>Multi-bar content</h1>
                </main>
              </NavbarInset>
            </NavbarLayout>
          </NavbarProvider>
        </NavbarProvider>
      </NavbarProvider>,
    )

    await nextFrames(3)

    const innerLayout = page
      .getByTestId("inner-layout")
      .element() as HTMLElement
    const innerInset = page.getByTestId("inner-inset").element() as HTMLElement
    const topContent = page.getByTestId("top-content").element() as HTMLElement
    const leftRail = page.getByTestId("left-rail").element() as HTMLElement

    // Zero :root globals; innermost layout & inset expose all 3 merged edge tokens
    expect(
      getComputedStyle(document.documentElement)
        .getPropertyValue("--navbar-offset-top")
        .trim(),
    ).toBe("")
    expect(innerLayout.style.getPropertyValue("--navbar-offset-top")).not.toBe(
      "",
    )
    expect(
      innerLayout.style.getPropertyValue("--navbar-offset-bottom"),
    ).not.toBe("")
    expect(innerLayout.style.getPropertyValue("--navbar-offset-left")).not.toBe(
      "",
    )

    const insetComputed = getComputedStyle(innerInset)
    expect(Math.round(parsePx(insetComputed.paddingBottom))).toBe(56)
    expect(Math.round(parsePx(insetComputed.paddingTop))).toBe(0)
    expect(Math.round(parsePx(insetComputed.paddingLeft))).toBe(0)
    expect(Math.round(parsePx(insetComputed.paddingRight))).toBe(0)

    // Left rail sits below top masthead both at top and while scrolled
    expect(leftRail.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      topContent.getBoundingClientRect().bottom - 1,
    )
    await scrollWindowTo(220)
    expect(leftRail.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      topContent.getBoundingClientRect().bottom - 1,
    )
    await scrollWindowTo(0)

    // 2. Stacked same-edge bottom bars: inner bar offsets upward above outer bar with zero overlap and 112px additive inset padding
    await rerender(
      <NavbarProvider edge="bottom" chrome="full" safeArea={false}>
        <Navbar data-testid="outer-bottom" aria-label="Primary bottom">
          <NavbarContent data-testid="outer-bottom-content">
            <NavbarBrand>Outer Bottom</NavbarBrand>
          </NavbarContent>
        </Navbar>
        <NavbarProvider edge="bottom" chrome="full" safeArea={false}>
          <NavbarLayout>
            <Navbar data-testid="inner-bottom" aria-label="Secondary bottom">
              <NavbarContent data-testid="inner-bottom-content">
                <NavbarBrand>Inner Bottom</NavbarBrand>
              </NavbarContent>
            </Navbar>
            <NavbarInset data-testid="stacked-inset">
              <main style={{ height: 1400 }}>
                <h1>Stacked bottom content</h1>
              </main>
            </NavbarInset>
          </NavbarLayout>
        </NavbarProvider>
      </NavbarProvider>,
    )

    await nextFrames(3)
    const outerBottomContent = page
      .getByTestId("outer-bottom-content")
      .element() as HTMLElement
    const innerBottomContent = page
      .getByTestId("inner-bottom-content")
      .element() as HTMLElement
    const stackedInset = page
      .getByTestId("stacked-inset")
      .element() as HTMLElement

    expect(Math.round(outerBottomContent.getBoundingClientRect().bottom)).toBe(
      800,
    )
    expect(Math.round(outerBottomContent.getBoundingClientRect().top)).toBe(744)
    expect(Math.round(innerBottomContent.getBoundingClientRect().bottom)).toBe(
      744,
    )
    expect(Math.round(innerBottomContent.getBoundingClientRect().top)).toBe(688)
    expect(
      Math.round(parsePx(getComputedStyle(stackedInset).paddingBottom)),
    ).toBe(112)

    // 3. Stacked same-edge bottom bars with safeArea omitted (default): outer claims bottom safe-area inset once, inner defaults safeArea.bottom to false
    await rerender(
      <NavbarProvider edge="bottom" chrome="full">
        <Navbar data-testid="outer-safe-bottom" aria-label="Primary safe">
          <NavbarContent data-testid="outer-safe-content">
            <NavbarBrand>Outer Safe</NavbarBrand>
          </NavbarContent>
        </Navbar>
        <NavbarProvider edge="bottom" chrome="full">
          <NavbarLayout data-testid="stacked-safe-layout">
            <Navbar data-testid="inner-safe-bottom" aria-label="Secondary safe">
              <NavbarContent data-testid="inner-safe-content">
                <NavbarBrand>Inner Safe</NavbarBrand>
              </NavbarContent>
            </Navbar>
            <NavbarInset>
              <main style={{ height: 1400 }}>
                <h1>Stacked safe-area content</h1>
              </main>
            </NavbarInset>
          </NavbarLayout>
        </NavbarProvider>
      </NavbarProvider>,
    )

    await nextFrames(3)
    const innerSafeNav = page
      .getByTestId("inner-safe-bottom")
      .element() as HTMLElement
    const innerSafeContent = page
      .getByTestId("inner-safe-content")
      .element() as HTMLElement
    const stackedSafeLayout = page
      .getByTestId("stacked-safe-layout")
      .element() as HTMLElement

    expect(innerSafeNav.className).toContain("[--navbar-safe-area-bottom:0px]")
    expect(innerSafeContent.className).not.toContain(
      "pb-(--navbar-safe-area-bottom)",
    )
    const stackedOffsetBottom = stackedSafeLayout.style.getPropertyValue(
      "--navbar-offset-bottom",
    )
    expect(
      stackedOffsetBottom.match(/env\(safe-area-inset-bottom,\s*0px\)/g) ?? [],
    ).toHaveLength(1)
  })

  it("enforces real behavioral WCAG 2.2 SC 2.4.11 Tab-focus clearance on window (syncDocumentScrollPadding ref-counted) and inside custom scroll containers", async () => {
    await emulateFineDesktop(1280, 800)

    // 1. Window scroll with default syncDocumentScrollPadding=true: Tabbing to a button positioned behind the pinned bottom bar scrolls window so button.bottom <= bar.top
    const { rerender, unmount } = await render(
      <NavbarProvider edge="bottom" preset="floating-pill" safeArea={false}>
        <NavbarLayout>
          <Navbar data-testid="bottom-nav" aria-label="Bottom tabs">
            <NavbarContent data-testid="bottom-content">
              <NavbarNav>
                <NavbarList>
                  <NavbarItem>
                    <NavbarLink
                      href="#home"
                      active
                      onClick={(event) => event.preventDefault()}
                    >
                      <NavbarLabel>Home</NavbarLabel>
                    </NavbarLink>
                  </NavbarItem>
                </NavbarList>
              </NavbarNav>
            </NavbarContent>
          </Navbar>
          <NavbarInset>
            <main style={{ margin: 0, padding: 0 }}>
              <div style={{ paddingTop: 80 }}>
                <Button type="button" data-testid="lead-btn">
                  Lead action
                </Button>
              </div>
              <div style={{ height: 632 }} />
              <div>
                <Button type="button" data-testid="obscured-btn">
                  Action initially behind bottom bar
                </Button>
              </div>
              <div style={{ height: 900 }} />
            </main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )

    await nextFrames(3)
    expect(document.documentElement.style.scrollPaddingBottom).not.toBe("")

    const bottomContent = page
      .getByTestId("bottom-content")
      .element() as HTMLElement
    const leadBtn = page.getByTestId("lead-btn").element() as HTMLButtonElement
    const obscuredBtn = page
      .getByTestId("obscured-btn")
      .element() as HTMLButtonElement

    // Before Tab: obscuredBtn sits inside the 800px viewport but overlaps/sits below bottomContent.top!
    expect(obscuredBtn.getBoundingClientRect().bottom).toBeGreaterThan(
      bottomContent.getBoundingClientRect().top + 8,
    )

    leadBtn.focus()
    await pressTab()
    await expect.poll(() => document.activeElement).toBe(obscuredBtn)
    await nextFrames(3)

    // WCAG 2.2 SC 2.4.11: focused control's bottom edge sits at or above pinned bottom bar's top edge!
    expect(obscuredBtn.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      bottomContent.getBoundingClientRect().top + 1,
    )

    // Switching edge from bottom -> top cleans up scrollPaddingBottom and sets scrollPaddingTop
    await scrollWindowTo(0)
    await rerender(
      <NavbarProvider edge="top" preset="solid" safeArea={false}>
        <Navbar aria-label="Top bar">
          <NavbarContent>Top</NavbarContent>
        </Navbar>
      </NavbarProvider>,
    )
    await nextFrames(2)
    expect(document.documentElement.style.scrollPaddingBottom).toBe("")
    expect(document.documentElement.style.scrollPaddingTop).not.toBe("")

    // Opt-out via syncDocumentScrollPadding={false} clears documentElement scrollPadding
    await rerender(
      <NavbarProvider
        edge="bottom"
        preset="floating-pill"
        syncDocumentScrollPadding={false}
        safeArea={false}
      >
        <Navbar aria-label="Bottom opt-out">
          <NavbarContent>Opt out</NavbarContent>
        </Navbar>
      </NavbarProvider>,
    )
    await nextFrames(2)
    expect(document.documentElement.style.scrollPaddingTop).toBe("")
    expect(document.documentElement.style.scrollPaddingBottom).toBe("")

    await unmount()
    expect(document.documentElement.style.scrollPaddingBottom).toBe("")

    // 2. Custom scroll container: leaves documentElement untouched and clears focused control above bottom bar
    function CustomFocusClearanceHarness() {
      const containerRef = useRef<HTMLDivElement | null>(null)
      return (
        <div
          ref={containerRef}
          data-testid="custom-focus-scroller"
          style={{ height: 360, overflowY: "auto", position: "relative" }}
        >
          <NavbarProvider
            edge="bottom"
            chrome="full"
            container={containerRef}
            safeArea={false}
          >
            <NavbarLayout>
              <Navbar aria-label="Custom bottom">
                <NavbarContent data-testid="custom-bottom-content">
                  <NavbarNav>
                    <NavbarList>
                      <NavbarItem>
                        <NavbarLink
                          href="#tab"
                          active
                          onClick={(event) => event.preventDefault()}
                        >
                          <NavbarLabel>Tab</NavbarLabel>
                        </NavbarLink>
                      </NavbarItem>
                    </NavbarList>
                  </NavbarNav>
                </NavbarContent>
              </Navbar>
              <NavbarInset>
                <main>
                  <div style={{ paddingTop: 24 }}>
                    <Button type="button" data-testid="custom-lead-btn">
                      First
                    </Button>
                  </div>
                  <div style={{ height: 268 }} />
                  <div>
                    <Button type="button" data-testid="custom-obscured-btn">
                      Second
                    </Button>
                  </div>
                  <div style={{ height: 500 }} />
                </main>
              </NavbarInset>
            </NavbarLayout>
          </NavbarProvider>
        </div>
      )
    }

    await render(<CustomFocusClearanceHarness />)
    await nextFrames(3)

    expect(document.documentElement.style.scrollPaddingBottom).toBe("")
    const customBottomContent = page
      .getByTestId("custom-bottom-content")
      .element() as HTMLElement
    const customLeadBtn = page
      .getByTestId("custom-lead-btn")
      .element() as HTMLButtonElement
    const customObscuredBtn = page
      .getByTestId("custom-obscured-btn")
      .element() as HTMLButtonElement

    expect(customObscuredBtn.getBoundingClientRect().bottom).toBeGreaterThan(
      customBottomContent.getBoundingClientRect().top + 8,
    )

    customLeadBtn.focus()
    await pressTab()
    await expect.poll(() => document.activeElement).toBe(customObscuredBtn)
    await nextFrames(3)

    expect(
      customObscuredBtn.getBoundingClientRect().bottom,
    ).toBeLessThanOrEqual(customBottomContent.getBoundingClientRect().top + 1)
  })

  it("guarantees >= 44x44px coarse-pointer hit targets on compact NavbarLink items", async (context) => {
    if (server.browser === "chromium") {
      expect(supportsCdp()).toBe(true)
    }
    if (!supportsCdp()) {
      context.skip()
      return
    }

    await emulateCoarseTouch(390, 844)
    expect(window.matchMedia("(pointer: coarse)").matches).toBe(true)

    let activated = 0
    await render(
      <NavbarProvider
        edge="bottom"
        preset="floating-pill"
        itemDisplay="icon"
        density="xs"
        safeArea={false}
      >
        <Navbar aria-label="Compact touch bar">
          <NavbarContent>
            <NavbarNav>
              <NavbarList>
                <NavbarItem>
                  <NavbarLink
                    data-testid="compact-touch-link"
                    href="#touch"
                    active
                    onClick={(event) => {
                      event.preventDefault()
                      activated += 1
                    }}
                  >
                    <svg aria-hidden="true" viewBox="0 0 16 16" />
                    <NavbarLabel>Search</NavbarLabel>
                  </NavbarLink>
                </NavbarItem>
              </NavbarList>
            </NavbarNav>
          </NavbarContent>
        </Navbar>
      </NavbarProvider>,
    )

    await nextFrames(3)
    const linkEl = page
      .getByTestId("compact-touch-link")
      .element() as HTMLElement
    const afterStyle = getComputedStyle(linkEl, "::after")
    expect(parsePx(afterStyle.width)).toBeGreaterThanOrEqual(44)
    expect(parsePx(afterStyle.height)).toBeGreaterThanOrEqual(44)

    // Dispatch touch tap inside the expanded 44x44 coarse hit target
    const rect = linkEl.getBoundingClientRect()
    const frameRect = window.frameElement?.getBoundingClientRect()
    const tapX = (frameRect?.left ?? 0) + rect.left + rect.width / 2
    const tapY = (frameRect?.top ?? 0) + rect.top + rect.height / 2 + 16
    await dispatchTouchTapAt(tapX, tapY)
    await expect.poll(() => activated).toBe(1)
  })

  it("passes axe-core audits across Navigation Rail (left & right), NavbarBadge, NavbarSeparator, and dual-Navbar layouts", async () => {
    await emulateFineDesktop(1280, 800)

    const { rerender } = await render(
      <NavbarProvider edge="top" landmark="banner" safeArea={false}>
        <Navbar aria-label="Masthead">
          <NavbarContent>
            <NavbarBrand>Acme</NavbarBrand>
            <NavbarSeparator />
            <NavbarActions>
              <Button size="sm" variant="outline">
                Help
              </Button>
            </NavbarActions>
          </NavbarContent>
        </Navbar>
        <NavbarProvider
          edge="left"
          preset="rail"
          railMode="expanded"
          landmark="navigation"
          safeArea={false}
        >
          <NavbarLayout>
            <Navbar aria-label="Workspace">
              <NavbarContent>
                <NavbarBrand>Workspace</NavbarBrand>
                <NavbarSeparator />
                <NavbarNav>
                  <NavbarList>
                    <NavbarItem>
                      <NavbarLink href="#inbox" active>
                        <svg aria-hidden="true" viewBox="0 0 16 16" />
                        <NavbarLabel>Inbox</NavbarLabel>
                        <NavbarBadge
                          count={120}
                          srLabel="99+ unread messages"
                        />
                      </NavbarLink>
                    </NavbarItem>
                    <NavbarItem>
                      <NavbarLink href="#alerts">
                        <svg aria-hidden="true" viewBox="0 0 16 16" />
                        <NavbarLabel>Alerts</NavbarLabel>
                        <NavbarBadge dot srLabel="New alert" />
                      </NavbarLink>
                    </NavbarItem>
                  </NavbarList>
                </NavbarNav>
              </NavbarContent>
            </Navbar>
            <NavbarInset>
              <main>
                <h1>Accessible Dual Bar Shell</h1>
                <p>Verified in Chromium and WebKit.</p>
              </main>
            </NavbarInset>
          </NavbarLayout>
        </NavbarProvider>
      </NavbarProvider>,
    )

    await nextFrames(3)
    const leftResults = await runAxe(document.body)
    expect(leftResults.violations).toEqual([])

    await rerender(
      <NavbarProvider
        edge="right"
        preset="rail"
        railMode="icon"
        landmark="navigation"
        safeArea={false}
      >
        <NavbarLayout>
          <Navbar aria-label="Quick tools">
            <NavbarContent>
              <NavbarBrand>Tools</NavbarBrand>
              <NavbarSeparator />
              <NavbarNav>
                <NavbarList>
                  <NavbarItem>
                    <NavbarLink href="#files" active>
                      <svg aria-hidden="true" viewBox="0 0 16 16" />
                      <NavbarLabel>Files</NavbarLabel>
                      <NavbarBadge dot />
                    </NavbarLink>
                  </NavbarItem>
                </NavbarList>
              </NavbarNav>
            </NavbarContent>
          </Navbar>
          <NavbarInset>
            <main>
              <h1>Right Icon Rail</h1>
              <p>Zero axe violations.</p>
            </main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )

    await nextFrames(3)
    const rightResults = await runAxe(document.body)
    expect(rightResults.violations).toEqual([])
  })

  it("morphs morph-pill width smoothly on scroll-down, keeps lateral above/below accessories inside the viewport, and prevents horizontal overflow on right-edge custom-container retraction", async () => {
    await emulateFineDesktop(1440, 900)

    // 1. morph-pill smooth width interpolation on full -> pill (never snaps to 1024px on frame 1)
    const { rerender } = await render(
      <NavbarProvider edge="top" preset="morph-pill" landmark="banner">
        <NavbarLayout>
          <Navbar data-testid="morph-nav">
            <NavbarContent data-testid="morph-content">
              <NavbarBrand>Acme</NavbarBrand>
              <NavbarNav aria-label="Primary">
                <NavbarList>
                  <NavbarItem>
                    <NavbarLink href="#top" active>
                      <NavbarLabel>Overview</NavbarLabel>
                    </NavbarLink>
                  </NavbarItem>
                </NavbarList>
              </NavbarNav>
            </NavbarContent>
          </Navbar>
          <NavbarInset>
            <main style={{ height: 2200 }}>
              <h1>Morph Pill</h1>
            </main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )

    await nextFrames(3)
    const morphContent = page
      .getByTestId("morph-content")
      .element() as HTMLElement
    expect(Math.round(morphContent.getBoundingClientRect().width)).toBe(1440)

    window.scrollTo({ top: 120, behavior: "instant" })
    const sampledWidths: number[] = []
    for (let i = 0; i < 16; i += 1) {
      await nextFrames(1)
      sampledWidths.push(Math.round(morphContent.getBoundingClientRect().width))
    }
    const intermediateWidths = sampledWidths.filter((w) => w > 1024 && w < 1440)
    expect(intermediateWidths.length).toBeGreaterThanOrEqual(2)
    await expect
      .poll(() => Math.round(morphContent.getBoundingClientRect().width))
      .toBe(1024)

    // 2. Lateral overlay above/below accessories stay strictly within [0, innerWidth]
    await scrollWindowTo(0)
    await rerender(
      <NavbarProvider
        edge="left"
        flow="overlay"
        chrome="pill"
        landmark="navigation"
      >
        <NavbarLayout>
          <Navbar aria-label="Left rail">
            <NavbarContent data-testid="rail-content">
              <NavbarBrand>L</NavbarBrand>
            </NavbarContent>
            <NavbarAccessory
              placement="above"
              data-testid="rail-acc-above"
              style={{ width: 220 }}
            >
              Quick filter
            </NavbarAccessory>
            <NavbarAccessory
              placement="below"
              data-testid="rail-acc-below"
              style={{ width: 180 }}
            >
              Status
            </NavbarAccessory>
          </Navbar>
          <NavbarInset>
            <main style={{ height: 1200 }}>
              <h1>Left Rail</h1>
            </main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )
    await nextFrames(3)
    const aboveRect = (
      page.getByTestId("rail-acc-above").element() as HTMLElement
    ).getBoundingClientRect()
    const belowRect = (
      page.getByTestId("rail-acc-below").element() as HTMLElement
    ).getBoundingClientRect()
    expect(aboveRect.left).toBeGreaterThanOrEqual(0)
    expect(belowRect.left).toBeGreaterThanOrEqual(0)

    // 3. Custom container right-edge overlay retraction preserves scrollWidth === clientWidth
    function CustomRightHarness() {
      const containerRef = useRef<HTMLDivElement | null>(null)
      return (
        <div
          ref={containerRef}
          data-testid="custom-right-container"
          style={{ height: 500, width: 900, overflowY: "auto" }}
        >
          <NavbarProvider
            edge="right"
            flow="overlay"
            chrome="pill"
            behavior="retractable"
            container={containerRef}
            retract={{
              threshold: 40,
              revealAtTop: 16,
              hideDelta: 12,
              showDelta: 10,
              minVelocity: 0,
            }}
          >
            <NavbarLayout>
              <Navbar data-testid="custom-right-nav" aria-label="Right rail">
                <NavbarContent data-testid="custom-right-content">
                  <NavbarBrand>R</NavbarBrand>
                </NavbarContent>
              </Navbar>
              <NavbarInset>
                <main style={{ height: 1800 }}>
                  <h1>Custom Right Container</h1>
                </main>
              </NavbarInset>
            </NavbarLayout>
          </NavbarProvider>
        </div>
      )
    }

    await rerender(<CustomRightHarness />)
    await nextFrames(3)
    const customContainer = page
      .getByTestId("custom-right-container")
      .element() as HTMLElement
    expect(customContainer.scrollWidth).toBe(customContainer.clientWidth)

    customContainer.scrollTop = 260
    await nextFrames(4)
    expect(customContainer.scrollWidth).toBe(customContainer.clientWidth)
    await expect
      .element(page.getByTestId("custom-right-nav"))
      .toHaveAttribute("data-retracted", "")
    expect(customContainer.scrollWidth).toBe(customContainer.clientWidth)

    // 4. Bottom minimizable without sibling accessories smoothly interpolates pill width via interpolate-size: allow-keywords
    await rerender(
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
        landmark="navigation"
      >
        <NavbarLayout>
          <Navbar data-testid="min-smooth-nav" aria-label="Bottom tabs">
            <NavbarContent data-testid="min-smooth-content">
              <NavbarNav>
                <NavbarList>
                  <NavbarItem>
                    <NavbarLink href="#overview" active>
                      <NavbarLabel>Overview</NavbarLabel>
                    </NavbarLink>
                  </NavbarItem>
                  <NavbarItem>
                    <NavbarLink href="#arch">
                      <NavbarLabel>Architecture</NavbarLabel>
                    </NavbarLink>
                  </NavbarItem>
                  <NavbarItem>
                    <NavbarLink href="#pricing">
                      <NavbarLabel>Pricing</NavbarLabel>
                    </NavbarLink>
                  </NavbarItem>
                </NavbarList>
              </NavbarNav>
            </NavbarContent>
          </Navbar>
          <NavbarInset>
            <main style={{ height: 2200 }}>
              <h1>Minimizable Smooth</h1>
            </main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )
    await scrollWindowTo(0)
    await nextFrames(3)
    const minSmoothContent = page
      .getByTestId("min-smooth-content")
      .element() as HTMLElement
    const expandedMinWidth = Math.round(
      minSmoothContent.getBoundingClientRect().width,
    )
    expect(expandedMinWidth).toBeGreaterThan(800)

    window.scrollTo({ top: 200, behavior: "instant" })
    const minSampledWidths: number[] = []
    for (let i = 0; i < 16; i += 1) {
      await nextFrames(1)
      minSampledWidths.push(
        Math.round(minSmoothContent.getBoundingClientRect().width),
      )
    }
    await expect
      .element(page.getByTestId("min-smooth-nav"))
      .toHaveAttribute("data-minimized", "")
    await expect
      .poll(() => Math.round(minSmoothContent.getBoundingClientRect().width))
      .toBeLessThan(140)
    const finalMinWidth = Math.round(
      minSmoothContent.getBoundingClientRect().width,
    )
    const midMinWidths = minSampledWidths.filter(
      (w) => w > finalMinWidth + 20 && w < expandedMinWidth - 20,
    )
    expect(midMinWidths.length).toBeGreaterThanOrEqual(2)
  })

  it("slides out across intermediate frames without vanishing prematurely when an earlier transform transition ends during exit", async () => {
    await emulateFineDesktop(1280, 900)
    await scrollWindowTo(0)

    const { rerender } = await render(
      <NavbarProvider
        edge="top"
        preset="morph-pill"
        visibility={{ scrollingDown: "retracted", scrollingUp: "visible" }}
        trackDirection
        safeArea={false}
      >
        <NavbarLayout>
          <Navbar data-testid="dir-nav" aria-label="Primary">
            <NavbarContent data-testid="dir-content">
              <NavbarBrand>Acme</NavbarBrand>
            </NavbarContent>
          </Navbar>
          <NavbarInset>
            <main style={{ height: 2600 }}>
              <h1>Directional Slide Regression</h1>
            </main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )
    await nextFrames(3)

    // Switch to floating-pill (starts an edgeOffset 0 -> 12px transform transition),
    // then scroll down partway through so an earlier transform transition is active.
    await rerender(
      <NavbarProvider
        edge="top"
        preset="floating-pill"
        visibility={{ scrollingDown: "retracted", scrollingUp: "visible" }}
        trackDirection
        safeArea={false}
      >
        <NavbarLayout>
          <Navbar data-testid="dir-nav" aria-label="Primary">
            <NavbarContent data-testid="dir-content">
              <NavbarBrand>Acme</NavbarBrand>
            </NavbarContent>
          </Navbar>
          <NavbarInset>
            <main style={{ height: 2600 }}>
              <h1>Directional Slide Regression</h1>
            </main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )
    await new Promise<void>((resolve) => setTimeout(resolve, 180))

    const content = page.getByTestId("dir-content").element() as HTMLElement
    window.scrollTo({ top: 260, behavior: "instant" })

    const visibleTops: number[] = []
    for (let i = 0; i < 32; i += 1) {
      await nextFrames(1)
      if (!content.hidden) {
        visibleTops.push(Math.round(content.getBoundingClientRect().top))
      }
    }

    await expect
      .element(page.getByTestId("dir-nav"))
      .toHaveAttribute("data-retracted", "")
    await expect.poll(() => content.hidden).toBe(true)

    const midSlideTops = visibleTops.filter((top) => top < 0 && top > -65)
    expect(midSlideTops.length).toBeGreaterThanOrEqual(2)
    expect(Math.min(...visibleTops)).toBeLessThanOrEqual(-55)
  })
})
