import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page } from "vitest/browser"

import { Button } from "@/components/ui/button"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { NavbarDemo } from "../../../../registry/base/examples/navigation/navbar-demo"
import { NavbarPlayground } from "../../../../dev/navbar-playground"
import {
  Navbar,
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
  type BarDensity,
  type BarRailMode,
} from "@/components/ui/navbar"
import {
  emulateCoarseTouch,
  emulateFineDesktop,
  expectFocusRingUnclipped,
  nextFrames,
  parsePx,
  resetEmulation,
} from "../../../setup/browser-helpers"

const OVERFLOW_LINKS = [
  { id: "overview", label: "Overview" },
  { id: "architecture", label: "Architecture" },
  { id: "components", label: "Components" },
  { id: "primitives", label: "Primitives" },
  { id: "changelog", label: "Changelog" },
  { id: "enterprise", label: "Enterprise" },
] as const

async function scrollHorizontalTo(
  el: HTMLElement,
  left: number,
  frames = 3,
): Promise<void> {
  el.scrollLeft = left
  el.dispatchEvent(new Event("scroll"))
  await nextFrames(frames)
}

afterEach(async () => {
  vi.restoreAllMocks()
  window.scrollTo({ top: 0, behavior: "instant" })
  await resetEmulation()
  await page.viewport(1280, 800)
  await nextFrames(2)
})

describe("Navbar overflow & collapsed rail", () => {
  it("contains edge='top' overflow at 390x844 with unclipped focus rings and aligned Nav Indicator", async () => {
    await emulateFineDesktop(1280, 800)

    function TopOverflowHarness({
      density,
      customIndicator = false,
      activeId = "enterprise",
    }: {
      readonly density?: BarDensity
      readonly customIndicator?: boolean
      readonly activeId?: string
    }) {
      return (
        <NavbarProvider
          edge="top"
          preset="solid"
          density={density}
          landmark="banner"
          safeArea={false}
        >
          <NavbarLayout>
            <Navbar data-testid="top-navbar">
              <NavbarContent data-testid="top-content">
                <NavbarBrand data-testid="top-brand">
                  <span>Acme</span>
                </NavbarBrand>
                <NavbarNav
                  data-testid="top-nav"
                  aria-label="Primary"
                  indicatorActivePolicy="rest"
                >
                  {customIndicator ? (
                    <NavbarIndicator data-testid="top-custom-indicator" />
                  ) : null}
                  <NavbarList data-testid="top-list">
                    {OVERFLOW_LINKS.map((item) => (
                      <NavbarItem key={item.id} data-testid={`item-${item.id}`}>
                        <NavbarLink
                          data-testid={`link-${item.id}`}
                          href={`#${item.id}`}
                          active={activeId === item.id}
                          onClick={(event) => event.preventDefault()}
                        >
                          <NavbarLabel>{item.label}</NavbarLabel>
                        </NavbarLink>
                      </NavbarItem>
                    ))}
                  </NavbarList>
                </NavbarNav>
                <NavbarActions data-testid="top-actions">
                  <Button type="button" size="sm" data-testid="top-cta">
                    Start
                  </Button>
                </NavbarActions>
              </NavbarContent>
            </Navbar>
            <NavbarInset>
              <main className="p-6">
                <h1>Top overflow harness</h1>
              </main>
            </NavbarInset>
          </NavbarLayout>
        </NavbarProvider>
      )
    }

    const { rerender } = await render(<TopOverflowHarness />)
    await nextFrames(3)

    const listEl = page.getByTestId("top-list").element() as HTMLElement
    const navEl = page.getByTestId("top-nav").element() as HTMLElement
    const brandEl = page.getByTestId("top-brand").element() as HTMLElement
    const actionsEl = page.getByTestId("top-actions").element() as HTMLElement
    const ctaEl = page.getByTestId("top-cta").element() as HTMLElement
    const firstLink = page.getByTestId("link-overview").element() as HTMLElement
    const lastLink = page
      .getByTestId("link-enterprise")
      .element() as HTMLElement

    // Desktop 1280x800: plenty of room -> zero spurious horizontal scroll
    expect(listEl.scrollWidth).toBeLessThanOrEqual(listEl.clientWidth + 1)

    // Narrow mobile 390x844: links overflow horizontally inside NavbarList without document overflow or CTA overlap
    await page.viewport(390, 844)
    await nextFrames(3)

    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      window.innerWidth,
    )
    expect(getComputedStyle(listEl).overflowX).toBe("auto")
    expect(listEl.scrollWidth).toBeGreaterThan(listEl.clientWidth + 20)

    const brandRect = brandEl.getBoundingClientRect()
    const navRect = navEl.getBoundingClientRect()
    const listRect = listEl.getBoundingClientRect()
    const actionsRect = actionsEl.getBoundingClientRect()
    const ctaRect = ctaEl.getBoundingClientRect()

    // NavbarNav and NavbarList stay strictly clear of Brand and Actions
    expect(brandRect.right).toBeLessThanOrEqual(navRect.left + 1)
    expect(navRect.right).toBeLessThanOrEqual(actionsRect.left + 1)
    expect(listRect.right).toBeLessThanOrEqual(actionsRect.left + 1)

    // Hit-testing the CTA button proves no link paints over NavbarActions
    const hitAtCta = document.elementFromPoint(
      ctaRect.left + ctaRect.width / 2,
      ctaRect.top + ctaRect.height / 2,
    )
    expect(ctaEl.contains(hitAtCta)).toBe(true)

    // First link reachable at scrollLeft=0 with unclipped focus ring on all 4 edges
    await scrollHorizontalTo(listEl, 0)
    firstLink.focus()
    await nextFrames(2)
    const firstRect = firstLink.getBoundingClientRect()
    expect(firstRect.left).toBeGreaterThanOrEqual(listRect.left)
    expect(firstRect.right).toBeLessThanOrEqual(listRect.right)
    expectFocusRingUnclipped(firstLink, 3)

    // Last link reachable after scrolling horizontally with unclipped focus ring on all 4 edges
    const maxScrollLeft = listEl.scrollWidth - listEl.clientWidth
    await scrollHorizontalTo(listEl, maxScrollLeft)
    lastLink.focus()
    await nextFrames(2)
    const lastRect = lastLink.getBoundingClientRect()
    expect(lastRect.left).toBeGreaterThanOrEqual(listRect.left)
    expect(lastRect.right).toBeLessThanOrEqual(listRect.right)
    expectFocusRingUnclipped(lastLink, 3)

    // Default ::before Nav Indicator CSS vars stay aligned with the active scrolled last link
    await expect
      .poll(() => listEl.hasAttribute("data-indicator-visible"))
      .toBe(true)
    const listStyle = getComputedStyle(listEl)
    const indicatorX = parsePx(listStyle.getPropertyValue("--nav-indicator-x"))
    const indicatorY = parsePx(listStyle.getPropertyValue("--nav-indicator-y"))
    const indicatorW = parsePx(listStyle.getPropertyValue("--nav-indicator-w"))
    const expectedX =
      lastRect.left - listRect.left - listEl.clientLeft + listEl.scrollLeft
    const expectedY =
      lastRect.top - listRect.top - listEl.clientTop + listEl.scrollTop
    expect(Math.abs(indicatorX - expectedX)).toBeLessThanOrEqual(1.5)
    expect(Math.abs(indicatorY - expectedY)).toBeLessThanOrEqual(1.5)
    expect(Math.abs(indicatorW - lastRect.width)).toBeLessThanOrEqual(1.5)

    // Custom NavbarIndicator also tracks horizontal scroll cleanly
    await rerender(<TopOverflowHarness customIndicator activeId="enterprise" />)
    await nextFrames(3)
    const customIndicator = page
      .getByTestId("top-custom-indicator")
      .element() as HTMLElement
    await scrollHorizontalTo(listEl, listEl.scrollWidth - listEl.clientWidth)
    await expect
      .poll(() => customIndicator.hasAttribute("data-visible"))
      .toBe(true)
    const scrolledLastRect = lastLink.getBoundingClientRect()
    const customIndRect = customIndicator.getBoundingClientRect()
    expect(
      Math.abs(customIndRect.left - scrolledLastRect.left),
    ).toBeLessThanOrEqual(1.5)
    expect(
      Math.abs(customIndRect.width - scrolledLastRect.width),
    ).toBeLessThanOrEqual(1.5)

    // Compact densities (xs, sm) maintain >= 44px vertical coarse hit-area clearance with no vertical scroll
    await emulateCoarseTouch(390, 844)
    for (const compactDensity of ["sm", "xs"] as const) {
      await rerender(<TopOverflowHarness density={compactDensity} />)
      await nextFrames(3)
      await scrollHorizontalTo(listEl, 0)
      firstLink.focus()
      await nextFrames(2)
      expect(
        Math.round(listEl.getBoundingClientRect().height),
      ).toBeGreaterThanOrEqual(44)
      expect(listEl.scrollHeight).toBeLessThanOrEqual(listEl.clientHeight + 1)
      expectFocusRingUnclipped(firstLink, 3)
    }
  })

  it("keeps edge='bottom' NavbarList non-scrollable horizontally", async () => {
    await page.viewport(390, 844)
    await nextFrames(2)

    await render(
      <NavbarProvider
        edge="bottom"
        preset="floating-pill"
        landmark="navigation"
        safeArea={false}
      >
        <NavbarLayout>
          <Navbar aria-label="Bottom tabs">
            <NavbarContent>
              <NavbarNav>
                <NavbarList data-testid="bottom-list">
                  {OVERFLOW_LINKS.slice(0, 4).map((item, idx) => (
                    <NavbarItem key={item.id}>
                      <NavbarLink
                        href={`#${item.id}`}
                        active={idx === 0}
                        onClick={(event) => event.preventDefault()}
                      >
                        <NavbarLabel>{item.label}</NavbarLabel>
                      </NavbarLink>
                    </NavbarItem>
                  ))}
                </NavbarList>
              </NavbarNav>
            </NavbarContent>
          </Navbar>
          <NavbarInset>
            <main className="p-6">
              <h1>Bottom guard</h1>
            </main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )
    await nextFrames(3)

    const bottomList = page.getByTestId("bottom-list").element() as HTMLElement
    const overflowX = getComputedStyle(bottomList).overflowX
    expect(overflowX).not.toBe("auto")
    expect(overflowX).not.toBe("scroll")
  })

  it("holds inline railMode='collapsed' Navigation Rail at <= 82px with a multi-word NavbarBrand while keeping stacked NavbarLink labels visible", async () => {
    function CollapsedRailHarness({
      railMode = "collapsed",
    }: {
      readonly railMode?: BarRailMode
    }) {
      return (
        <NavbarProvider
          preset="rail"
          flow="inline"
          railMode={railMode}
          landmark="navigation"
          safeArea={false}
        >
          <NavbarLayout>
            <Navbar data-testid="rail-navbar" aria-label="Workspace">
              <NavbarContent data-testid="rail-content">
                <NavbarBrand data-testid="rail-brand">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 16 16"
                    className="size-4 shrink-0"
                  />
                  <NavbarLabel data-testid="rail-brand-label">
                    M3 Adaptive Workspace
                  </NavbarLabel>
                </NavbarBrand>
                <NavbarNav>
                  <NavbarList>
                    {OVERFLOW_LINKS.slice(0, 4).map((item, idx) => (
                      <NavbarItem key={item.id}>
                        <NavbarLink
                          data-testid={`rail-link-${item.id}`}
                          href={`#${item.id}`}
                          active={idx === 0}
                          onClick={(event) => event.preventDefault()}
                        >
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 16 16"
                            className="size-4 shrink-0"
                          />
                          <NavbarLabel data-testid={`rail-label-${item.id}`}>
                            {item.label}
                          </NavbarLabel>
                        </NavbarLink>
                      </NavbarItem>
                    ))}
                  </NavbarList>
                </NavbarNav>
              </NavbarContent>
            </Navbar>
            <NavbarInset>
              <main className="p-6">
                <h1>Collapsed rail workspace</h1>
              </main>
            </NavbarInset>
          </NavbarLayout>
        </NavbarProvider>
      )
    }

    const { rerender } = await render(<CollapsedRailHarness />)

    for (const [width, height] of [
      [1280, 800],
      [390, 844],
    ] as const) {
      await page.viewport(width, height)
      await nextFrames(3)

      const navbarEl = page.getByTestId("rail-navbar").element() as HTMLElement
      const contentEl = page
        .getByTestId("rail-content")
        .element() as HTMLElement
      const brandEl = page.getByTestId("rail-brand").element() as HTMLElement
      const brandLabelEl = page
        .getByTestId("rail-brand-label")
        .element() as HTMLElement
      const navLinkLabelEl = page
        .getByTestId("rail-label-overview")
        .element() as HTMLElement

      // Inline collapsed rail stays <= 82px (80px track width)
      const navbarRect = navbarEl.getBoundingClientRect()
      const contentRect = contentEl.getBoundingClientRect()
      const brandRect = brandEl.getBoundingClientRect()
      expect(navbarRect.width).toBeLessThanOrEqual(82)
      expect(contentRect.width).toBeLessThanOrEqual(82)
      expect(brandRect.right).toBeLessThanOrEqual(navbarRect.right + 1)
      expect(brandRect.left).toBeGreaterThanOrEqual(navbarRect.left - 1)

      // Brand label is screen-reader-only in collapsed mode (<= 1px visual box)
      expect(brandLabelEl.getBoundingClientRect().width).toBeLessThanOrEqual(1)

      // M3 stacked destination labels inside NavbarLink remain visibly rendered!
      const navLabelRect = navLinkLabelEl.getBoundingClientRect()
      expect(navLabelRect.width).toBeGreaterThan(20)
      expect(navLabelRect.height).toBeGreaterThan(8)
    }

    // Switching to railMode="expanded" restores visible brand label at 240px width
    await page.viewport(1280, 800)
    await rerender(<CollapsedRailHarness railMode="expanded" />)
    await nextFrames(3)

    const navbarEl = page.getByTestId("rail-navbar").element() as HTMLElement
    const brandLabelEl = page
      .getByTestId("rail-brand-label")
      .element() as HTMLElement
    expect(Math.round(navbarEl.getBoundingClientRect().width)).toBe(240)
    expect(brandLabelEl.getBoundingClientRect().width).toBeGreaterThan(40)
  })

  it("renders NavbarDemo Scenario #1 cleanly at 390x844 with responsive itemDisplay and zero link/CTA overlap", async () => {
    await page.viewport(390, 844)
    await nextFrames(2)

    await render(
      <ResponsiveProvider>
        <main className="p-4">
          <h1>Navbar Demo</h1>
          <NavbarDemo defaultScenario={1} />
        </main>
      </ResponsiveProvider>,
    )
    await nextFrames(3)

    const previewRegion = page
      .getByRole("region", { name: "Navbar scroll preview" })
      .element() as HTMLElement
    expect(previewRegion.scrollWidth).toBeLessThanOrEqual(
      previewRegion.clientWidth + 1,
    )

    const navbarEl = document.querySelector<HTMLElement>(
      '[data-slot="navbar"]',
    )!
    const brandEl = navbarEl.querySelector<HTMLElement>(
      '[data-slot="navbar-brand"]',
    )!
    const listEl = navbarEl.querySelector<HTMLElement>(
      '[data-slot="navbar-list"]',
    )!
    const actionsEl = navbarEl.querySelector<HTMLElement>(
      '[data-slot="navbar-actions"]',
    )!
    const links = Array.from(
      listEl.querySelectorAll<HTMLElement>('[data-slot="navbar-link"]'),
    )

    expect(navbarEl.getAttribute("data-item-display")).toBe("icon")
    expect(links).toHaveLength(4)
    expect(listEl.scrollWidth).toBeLessThanOrEqual(listEl.clientWidth + 1)

    const brandRect = brandEl.getBoundingClientRect()
    const actionsRect = actionsEl.getBoundingClientRect()
    for (let i = 0; i < links.length; i += 1) {
      const linkRect = links[i]!.getBoundingClientRect()
      expect(linkRect.left).toBeGreaterThanOrEqual(brandRect.right - 1)
      expect(linkRect.right).toBeLessThanOrEqual(actionsRect.left + 1)
      if (i > 0) {
        const prevRect = links[i - 1]!.getBoundingClientRect()
        expect(prevRect.right).toBeLessThanOrEqual(linkRect.left + 1)
      }
    }

    await page.viewport(1280, 800)
    await nextFrames(3)
    expect(navbarEl.getAttribute("data-item-display")).toBe("icon-label")
  })

  it("renders Playground Workbench and Scenarios #5, #8, #9, #11 without overflow or dock overlap", async () => {
    const assertNoHorizontalLinkOverlap = (container: HTMLElement) => {
      const links = Array.from(
        container.querySelectorAll<HTMLElement>('[data-slot="navbar-link"]'),
      )
      expect(links.length).toBeGreaterThanOrEqual(4)
      const contentEl = container.querySelector<HTMLElement>(
        '[data-slot="navbar-content"]',
      )!
      const contentRect = contentEl.getBoundingClientRect()
      for (let i = 0; i < links.length; i += 1) {
        const rect = links[i]!.getBoundingClientRect()
        expect(rect.left).toBeGreaterThanOrEqual(contentRect.left - 1)
        expect(rect.right).toBeLessThanOrEqual(contentRect.right + 1)
        if (i > 0) {
          const prevRect = links[i - 1]!.getBoundingClientRect()
          expect(prevRect.right).toBeLessThanOrEqual(rect.left + 1)
        }
      }
    }

    // 1. Workbench at 390x844
    await page.viewport(390, 844)
    await nextFrames(2)
    const { rerender } = await render(
      <ResponsiveProvider>
        <NavbarPlayground onBackToShowcase={() => {}} />
      </ResponsiveProvider>,
    )
    await nextFrames(3)

    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      window.innerWidth,
    )
    const wbNavbar = page
      .getByTestId("playground-navbar")
      .element() as HTMLElement
    const wbBrand = wbNavbar.querySelector<HTMLElement>(
      '[data-slot="navbar-brand"]',
    )!
    const wbNav = wbNavbar.querySelector<HTMLElement>(
      '[data-slot="navbar-nav"]',
    )!
    const wbActions = wbNavbar.querySelector<HTMLElement>(
      '[data-slot="navbar-actions"]',
    )!
    expect(wbBrand.getBoundingClientRect().right).toBeLessThanOrEqual(
      wbNav.getBoundingClientRect().left + 1,
    )
    expect(wbNav.getBoundingClientRect().right).toBeLessThanOrEqual(
      wbActions.getBoundingClientRect().left + 1,
    )
    assertNoHorizontalLinkOverlap(wbNavbar)

    // 2. Scenario #5 (bottom minimizable + accessories) at 390x844
    await rerender(
      <ResponsiveProvider>
        <NavbarPlayground
          key="s5"
          initialMode="scenarios"
          initialScenarioId="5"
          onBackToShowcase={() => {}}
        />
      </ResponsiveProvider>,
    )
    await nextFrames(3)

    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      window.innerWidth,
    )
    const s5Navbar = page
      .getByTestId("playground-navbar")
      .element() as HTMLElement
    assertNoHorizontalLinkOverlap(s5Navbar)

    // 3. Scenario #8 (collapsed left Navigation Rail) at 390x844 and 1280x800
    await rerender(
      <ResponsiveProvider>
        <NavbarPlayground
          key="s8"
          initialMode="scenarios"
          initialScenarioId="8"
          onBackToShowcase={() => {}}
        />
      </ResponsiveProvider>,
    )
    for (const [w, h] of [
      [390, 844],
      [1280, 800],
    ] as const) {
      await page.viewport(w, h)
      await nextFrames(3)
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
        window.innerWidth,
      )
      const s8Navbar = page
        .getByTestId("playground-navbar")
        .element() as HTMLElement
      const s8Rect = s8Navbar.getBoundingClientRect()
      expect(s8Rect.width).toBeLessThanOrEqual(82)
      const s8Brand = s8Navbar.querySelector<HTMLElement>(
        '[data-slot="navbar-brand"]',
      )!
      const s8Accessory = s8Navbar.querySelector<HTMLElement>(
        '[data-slot="navbar-accessory"]',
      )!
      const s8Actions = s8Navbar.querySelector<HTMLElement>(
        '[data-slot="navbar-actions"]',
      )!
      expect(s8Brand.getBoundingClientRect().right).toBeLessThanOrEqual(
        s8Rect.right + 1,
      )
      expect(s8Accessory.getBoundingClientRect().right).toBeLessThanOrEqual(
        s8Rect.right + 1,
      )
      expect(s8Actions.getBoundingClientRect().right).toBeLessThanOrEqual(
        s8Rect.right + 1,
      )
      const s8LinkLabel = s8Navbar.querySelector<HTMLElement>(
        '[data-slot="navbar-link"] [data-slot="navbar-label"]',
      )!
      expect(s8LinkLabel.getBoundingClientRect().width).toBeGreaterThan(20)
    }

    // 4. Scenario #9 (single-tree bottom <-> left) at 390x844 and 1280x800
    await page.viewport(390, 844)
    await rerender(
      <ResponsiveProvider>
        <NavbarPlayground
          key="s9"
          initialMode="scenarios"
          initialScenarioId="9"
          onBackToShowcase={() => {}}
        />
      </ResponsiveProvider>,
    )
    await nextFrames(3)

    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      window.innerWidth,
    )
    const s9MobileNavbar = page
      .getByTestId("playground-navbar")
      .element() as HTMLElement
    assertNoHorizontalLinkOverlap(s9MobileNavbar)
    const s9Accessory = s9MobileNavbar.querySelector<HTMLElement>(
      '[data-slot="navbar-accessory"]',
    )!
    expect(s9Accessory.getBoundingClientRect().right).toBeLessThanOrEqual(
      window.innerWidth + 1,
    )

    await page.viewport(1280, 800)
    await nextFrames(3)
    const s9DesktopRect = s9MobileNavbar.getBoundingClientRect()
    expect(s9DesktopRect.width).toBeLessThanOrEqual(82)
    expect(s9Accessory.getBoundingClientRect().right).toBeLessThanOrEqual(
      s9DesktopRect.right + 1,
    )
    const s9LinkLabel = s9MobileNavbar.querySelector<HTMLElement>(
      '[data-slot="navbar-link"] [data-slot="navbar-label"]',
    )!
    expect(s9LinkLabel.getBoundingClientRect().width).toBeGreaterThan(20)

    // 5. Scenario #11 (dual top + bottom bars + top-right control dock) at 390x844
    await page.viewport(390, 844)
    await rerender(
      <ResponsiveProvider>
        <NavbarPlayground
          key="s11"
          initialMode="scenarios"
          initialScenarioId="11"
          onBackToShowcase={() => {}}
        />
      </ResponsiveProvider>,
    )
    await nextFrames(3)

    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      window.innerWidth,
    )

    // Collapse the dock to verify the collapsed top-right bar clears the top navbar
    await page.getByRole("button", { name: "Hide Controls" }).click()
    await nextFrames(2)

    const s11TopNavbar = page
      .getByTestId("scenario-dual-top-navbar")
      .element() as HTMLElement
    const s11BottomNavbar = page
      .getByTestId("scenario-dual-bottom-navbar")
      .element() as HTMLElement
    const s11Trigger = page
      .getByTestId("scenario-dual-cross-trigger")
      .element() as HTMLElement
    const s11Dock = page
      .getByTestId("playground-control-dock")
      .element() as HTMLElement

    const topNavRect = s11TopNavbar.getBoundingClientRect()
    const dockRect = s11Dock.getBoundingClientRect()
    expect(dockRect.top).toBeGreaterThanOrEqual(topNavRect.bottom - 1)

    const triggerRect = s11Trigger.getBoundingClientRect()
    const hitAtTrigger = document.elementFromPoint(
      triggerRect.left + triggerRect.width / 2,
      triggerRect.top + triggerRect.height / 2,
    )
    expect(s11Trigger.contains(hitAtTrigger)).toBe(true)

    assertNoHorizontalLinkOverlap(s11BottomNavbar)
  })

  it("preserves square host <Button size='icon-sm'> inside density NavbarActions and spans full viewport height on vertical overlay chrome='full' Navigation Rails", async () => {
    await emulateFineDesktop(1280, 800)

    const { unmount } = await render(
      <>
        <Navbar edge="top" density="md" aria-label="Density bar">
          <NavbarContent>
            <NavbarBrand>Acme</NavbarBrand>
            <NavbarActions>
              <Button
                variant="ghost"
                size="icon-sm"
                data-testid="density-icon-btn"
                aria-label="Settings"
              >
                <svg width="16" height="16" aria-hidden="true" />
              </Button>
            </NavbarActions>
          </NavbarContent>
        </Navbar>

        <Navbar
          edge="left"
          flow="overlay"
          chrome="full"
          aria-label="Overlay full rail"
        >
          <NavbarContent data-testid="overlay-full-rail-content">
            <NavbarBrand>Rail</NavbarBrand>
          </NavbarContent>
        </Navbar>
      </>,
    )
    await nextFrames(3)

    // Square stock <Button size="icon-sm"> stays 28x28 with 0 horizontal padding under density="md"
    const iconBtn = page
      .getByTestId("density-icon-btn")
      .element() as HTMLElement
    const btnRect = iconBtn.getBoundingClientRect()
    const btnStyle = getComputedStyle(iconBtn)
    expect(Math.round(btnRect.width)).toBe(28)
    expect(Math.round(btnRect.height)).toBe(28)
    expect(parsePx(btnStyle.paddingLeft)).toBe(0)
    expect(parsePx(btnStyle.paddingRight)).toBe(0)

    // Vertical overlay chrome="full" spans the viewport height instead of collapsing to content height
    const railContent = page
      .getByTestId("overlay-full-rail-content")
      .element() as HTMLElement
    expect(Math.round(railContent.getBoundingClientRect().height)).toBe(
      window.innerHeight,
    )

    await unmount()
  })
})
